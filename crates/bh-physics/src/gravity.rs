// BlackHole Simulator — Relativistic black hole and accretion disk simulator
// Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1)
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

//! Campo gravitatorio y geodésicas (fotones y nave) en Schwarzschild + Kerr ecuatorial
//! (port exacto de `src/physics/gravity.js`, unidades geométricas `G = c = 1`).

use crate::checks::{assert_positive_m, assert_vec3, PhysicsError, PhysicsResult};
use crate::config::{KERR_EQ_TOL, SHIP_COORD_T_FLOOR};
use crate::integrator::step_array;
use crate::kerr::{a_of, horizon_r as kerr_horizon_r};
use crate::vec::{v_cross, v_dot, v_len, v_norm, Vec3};

/// Opciones de trazado de rayo fotónico (`trace_photon_ray` / `trace_photon_ray_kerr`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RayTraceOpts {
    pub dt: f64,
    pub max_steps: usize,
    pub horizon_r: Option<f64>,
    pub escape_r: Option<f64>,
    pub record_samples: bool,
}

impl Default for RayTraceOpts {
    fn default() -> Self {
        Self {
            dt: 0.01,
            max_steps: 200_000,
            horizon_r: None,
            escape_r: None,
            record_samples: false,
        }
    }
}

/// Resultado de trazar un rayo fotónico.
#[derive(Debug, Clone, PartialEq)]
pub struct PhotonRayResult {
    pub captured: bool,
    pub escaped: bool,
    pub min_r: f64,
    pub steps: usize,
    pub samples: Vec<Vec3>,
}

/// Opciones de `deflect_angle`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct DeflectOpts {
    pub dt: Option<f64>,
    pub max_steps: usize,
    pub escape_k: f64,
}

impl Default for DeflectOpts {
    fn default() -> Self {
        Self {
            dt: None,
            max_steps: 400_000,
            escape_k: 8.0,
        }
    }
}

/// Resultado de un paso de propagación de nave (`propagate_ship`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ShipStepResult {
    pub state: [f64; 7],
    pub captured: bool,
}

// --- Geodésica de fotones (null, exacta en Schwarzschild) ---

pub fn photon_accel(r: Vec3, dir: Vec3, m: f64) -> PhysicsResult<Vec3> {
    assert_vec3("r", &r)?;
    assert_vec3("dir", &dir)?;
    assert_positive_m(m)?;
    let r2 = v_dot(r, r);
    if r2 == 0.0 {
        return Err(PhysicsError::new(
            "photonAccel: r = 0 (singularidad, fuera del dominio)",
        ));
    }
    let c = v_cross(r, dir);
    let b2 = v_dot(c, c);
    let r5 = r2 * r2 * r2.sqrt();
    let k = (-3.0 * m * b2) / r5;
    Ok([r[0] * k, r[1] * k, r[2] * k])
}

/// Versión con `b²` congelado (sin recalcular el producto cruz en cada paso RK4).
pub fn photon_accel_b2(r: Vec3, b2: f64, m: f64) -> PhysicsResult<Vec3> {
    assert_vec3("r", &r)?;
    assert_positive_m(m)?;
    let r2 = v_dot(r, r);
    if r2 == 0.0 {
        return Err(PhysicsError::new(
            "photonAccelB2: r = 0 (singularidad, fuera del dominio)",
        ));
    }
    let r5 = r2 * r2 * r2.sqrt();
    let k = (-3.0 * m * b2) / r5;
    Ok([r[0] * k, r[1] * k, r[2] * k])
}

/// Traza un rayo fotónico en Schwarzschild hasta captura, escape o `max_steps`.
pub fn trace_photon_ray(
    state0: Vec3,
    dir: Vec3,
    m: f64,
    opts: RayTraceOpts,
) -> PhysicsResult<PhotonRayResult> {
    assert_vec3("state0", &state0)?;
    assert_vec3("dir", &dir)?;
    assert_positive_m(m)?;

    let dt = opts.dt;
    let max_steps = opts.max_steps;
    let horizon_r = opts.horizon_r.unwrap_or(2.0 * m);
    if !dt.is_finite() || dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "dt debe ser finito y > 0, recibido: {dt}"
        )));
    }
    if max_steps == 0 {
        return Err(PhysicsError::new(
            "maxSteps debe ser entero > 0, recibido: 0",
        ));
    }
    if !horizon_r.is_finite() || horizon_r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "horizonR debe ser finito y > 0, recibido: {horizon_r}"
        )));
    }

    let d0 = v_norm(dir)?;
    let r0_len = v_len(state0);
    if r0_len == 0.0 {
        return Err(PhysicsError::new("tracePhotonRay: state0 = 0"));
    }
    if r0_len <= horizon_r {
        return Err(PhysicsError::new(
            "tracePhotonRay: el rayo inicia dentro del horizonte",
        ));
    }
    let r_esc = opts.escape_r.unwrap_or(20.0 * r0_len);
    if !r_esc.is_finite() || r_esc <= r0_len {
        return Err(PhysicsError::new(format!(
            "escapeR debe ser finito y > |state0|, recibido: {r_esc}"
        )));
    }

    let c0 = v_cross(state0, d0);
    let b2 = v_dot(c0, c0);

    let mut s = [state0[0], state0[1], state0[2], d0[0], d0[1], d0[2]];
    let mut min_r = r0_len;
    let mut steps = 0usize;
    let mut captured = false;
    let mut escaped = false;
    let mut samples = Vec::new();

    while steps < max_steps {
        s = step_array(s, dt, |st| {
            let a = photon_accel_b2([st[0], st[1], st[2]], b2, m)?;
            Ok([st[3], st[4], st[5], a[0], a[1], a[2]])
        })?;
        steps += 1;
        let rl = (s[0] * s[0] + s[1] * s[1] + s[2] * s[2]).sqrt();
        if rl < min_r {
            min_r = rl;
        }
        if opts.record_samples {
            samples.push([s[0], s[1], s[2]]);
        }
        if rl <= horizon_r {
            captured = true;
            break;
        }
        let v_rad = (s[3] * s[0] + s[4] * s[1] + s[5] * s[2]) / rl;
        if rl > r_esc && v_rad > 0.0 {
            escaped = true;
            break;
        }
    }

    Ok(PhotonRayResult {
        captured,
        escaped,
        min_r,
        steps,
        samples,
    })
}

// --- Kerr ecuatorial: geodésica nula exacta con arrastre de marcos ---

pub fn photon_state_kerr(
    r: f64,
    phi: f64,
    rdot: f64,
    lam: f64,
    a_star: f64,
    m: f64,
) -> PhysicsResult<[f64; 3]> {
    let a = a_of(a_star, m)?;
    if !r.is_finite() || r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "r debe ser finito y > 0, recibido: {r}"
        )));
    }
    if !phi.is_finite() {
        return Err(PhysicsError::new(format!(
            "phi debe ser finito, recibido: {phi}"
        )));
    }
    if !rdot.is_finite() {
        return Err(PhysicsError::new(format!(
            "rdot debe ser finito, recibido: {rdot}"
        )));
    }
    if !lam.is_finite() {
        return Err(PhysicsError::new(format!(
            "lambda debe ser finito, recibido: {lam}"
        )));
    }
    let r2 = r * r;
    let delta = r2 - 2.0 * m * r + a * a;
    if delta <= 0.0 {
        return Err(PhysicsError::new(format!(
            "photonStateKerr: Δ ≤ 0 en r={r} (dentro del horizonte)"
        )));
    }
    let lam_a = lam - a;
    let p = r2 + a * a - a * lam;
    let r3 = p * p - delta * lam_a * lam_a;
    let rp = 4.0 * r * p - 2.0 * (r - m) * lam_a * lam_a;
    let r4 = r2 * r2;
    let phid = (lam - (2.0 * m * lam_a) / r) / delta;
    let rdd = rp / (2.0 * r4) - (2.0 * r3) / (r4 * r);
    Ok([rdot, phid, rdd])
}

/// Traza un rayo fotónico en Kerr ecuatorial. Para `a* == 0` delega bit-idénticamente en `trace_photon_ray`.
pub fn trace_photon_ray_kerr(
    state0: Vec3,
    dir: Vec3,
    m: f64,
    a_star: f64,
    opts: RayTraceOpts,
) -> PhysicsResult<PhotonRayResult> {
    assert_vec3("state0", &state0)?;
    assert_vec3("dir", &dir)?;
    let a = a_of(a_star, m)?;

    let h_r = match opts.horizon_r {
        Some(h) => h,
        None => kerr_horizon_r(a_star, m)?,
    };
    if !opts.dt.is_finite() || opts.dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "dt debe ser finito y > 0, recibido: {}",
            opts.dt
        )));
    }
    if opts.max_steps == 0 {
        return Err(PhysicsError::new(
            "maxSteps debe ser entero > 0, recibido: 0",
        ));
    }
    if !h_r.is_finite() || h_r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "horizonR debe ser finito y > 0, recibido: {h_r}"
        )));
    }
    if a_star == 0.0 {
        return trace_photon_ray(
            state0,
            dir,
            m,
            RayTraceOpts {
                horizon_r: Some(h_r),
                ..opts
            },
        );
    }

    let eq_tol = KERR_EQ_TOL * v_len(state0).max(1.0);
    if state0[2].abs() > eq_tol || dir[2].abs() > eq_tol {
        return Err(PhysicsError::new(
            "tracePhotonRayKerr: entrada fuera del plano ecuatorial (D1: usar rama Schwarzschild + uSpin)",
        ));
    }
    let d0 = v_norm([dir[0], dir[1], 0.0])?;
    let r0 = (state0[0] * state0[0] + state0[1] * state0[1]).sqrt();
    if r0 == 0.0 {
        return Err(PhysicsError::new("tracePhotonRayKerr: state0 = 0"));
    }
    if r0 <= h_r {
        return Err(PhysicsError::new(
            "tracePhotonRayKerr: el rayo inicia dentro del horizonte",
        ));
    }
    let r_esc = opts.escape_r.unwrap_or(20.0 * r0);
    if !r_esc.is_finite() || r_esc <= r0 {
        return Err(PhysicsError::new(format!(
            "escapeR debe ser finito y > |state0|, recibido: {r_esc}"
        )));
    }

    let lam = state0[0] * d0[1] - state0[1] * d0[0];
    let delta0 = r0 * r0 - 2.0 * m * r0 + a * a;
    let lam_a0 = lam - a;
    let p0 = r0 * r0 + a * a - a * lam;
    let r30 = p0 * p0 - delta0 * lam_a0 * lam_a0;
    if r30 < 0.0 {
        return Err(PhysicsError::new(format!(
            "tracePhotonRayKerr: R̃(r0) < 0 — el rayo con λ={lam} no alcanza r0={r0} (dominio)"
        )));
    }
    let radial = state0[0] * d0[0] + state0[1] * d0[1];
    if radial == 0.0 {
        return Err(PhysicsError::new(
            "tracePhotonRayKerr: dirección puramente tangencial — sin geodésica nula en r0 (dominio)",
        ));
    }
    let sign_rad = if radial > 0.0 { 1.0 } else { -1.0 };
    let v0 = sign_rad * r30.sqrt() / (r0 * r0);
    let phi0 = state0[1].atan2(state0[0]);

    let mut s = [r0, phi0, v0];
    let mut min_r = r0;
    let mut steps = 0usize;
    let mut captured = false;
    let mut escaped = false;
    let mut samples = Vec::new();

    while steps < opts.max_steps {
        s = step_array(s, opts.dt, |st| {
            let rr = st[0];
            if rr * rr - 2.0 * m * rr + a * a <= 0.0 {
                return Ok([st[2], 0.0, 0.0]);
            }
            photon_state_kerr(rr, st[1], st[2], lam, a_star, m)
        })?;
        steps += 1;
        let [r, phi, rdot] = s;
        if r < min_r {
            min_r = r;
        }
        if opts.record_samples {
            samples.push([r * phi.cos(), r * phi.sin(), 0.0]);
        }
        if r <= h_r {
            captured = true;
            break;
        }
        if r > r_esc && rdot > 0.0 {
            escaped = true;
            break;
        }
    }

    Ok(PhotonRayResult {
        captured,
        escaped,
        min_r,
        steps,
        samples,
    })
}

/// Deflexión total de un rayo en régimen débil (`acos(d0 · v_end)`).
pub fn deflect_angle(r0: Vec3, dir: Vec3, m: f64, opts: DeflectOpts) -> PhysicsResult<f64> {
    assert_vec3("r0", &r0)?;
    assert_vec3("dir", &dir)?;
    assert_positive_m(m)?;
    let d0 = v_norm(dir)?;
    let r0_len = v_len(r0);
    if r0_len == 0.0 {
        return Err(PhysicsError::new("deflectAngle: r0 = 0"));
    }
    let c0 = v_cross(r0, d0);
    let b2 = v_dot(c0, c0);
    let b = b2.sqrt();
    let dt = opts.dt.unwrap_or(b / 16.0);
    if !dt.is_finite() || dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "dt debe ser finito y > 0, recibido: {dt}"
        )));
    }
    let mut s = [r0[0], r0[1], r0[2], d0[0], d0[1], d0[2]];
    let r_escape = opts.escape_k * r0_len;
    let mut steps = 0usize;
    while steps < opts.max_steps {
        s = step_array(s, dt, |st| {
            let a = photon_accel_b2([st[0], st[1], st[2]], b2, m)?;
            Ok([st[3], st[4], st[5], a[0], a[1], a[2]])
        })?;
        steps += 1;
        let rl = (s[0] * s[0] + s[1] * s[1] + s[2] * s[2]).sqrt();
        if rl < 1e-9 {
            return Err(PhysicsError::new(
                "deflectAngle: el rayo cayó al centro (b < b_crit, fuera del régimen débil)",
            ));
        }
        if rl > r_escape {
            break;
        }
    }
    let v_end = v_norm([s[3], s[4], s[5]])?;
    let cos_a = v_dot(d0, v_end).clamp(-1.0, 1.0);
    Ok(cos_a.acos())
}

// --- Geodésica temporal de la nave ---

pub fn ship_accel(r: Vec3, v: Vec3, l: f64, m: f64) -> PhysicsResult<Vec3> {
    assert_vec3("r", &r)?;
    assert_vec3("v", &v)?;
    assert_positive_m(m)?;
    if !l.is_finite() {
        return Err(PhysicsError::new(format!(
            "L debe ser finito, recibido: {l}"
        )));
    }
    let r2 = v_dot(r, r);
    if r2 == 0.0 {
        return Err(PhysicsError::new(
            "shipAccel: r = 0 (singularidad, fuera del dominio)",
        ));
    }
    let r_len = r2.sqrt();
    let w2 = (l / r2) * (l / r2);
    let a_rad = -(m / r2 + 3.0 * m * w2);
    let k = a_rad / r_len;
    Ok([r[0] * k, r[1] * k, r[2] * k])
}

/// Momento angular específico `L = |r × v|` con hipotenusa escalada anti-overflow.
pub fn ship_ang_mom(r: Vec3, v: Vec3) -> PhysicsResult<f64> {
    assert_vec3("r", &r)?;
    assert_vec3("v", &v)?;
    let c = v_cross(r, v);
    let m = c[0].abs().max(c[1].abs()).max(c[2].abs());
    if m == 0.0 {
        return Ok(0.0);
    }
    let c0 = c[0] / m;
    let c1 = c[1] / m;
    let c2 = c[2] / m;
    Ok(m * (c0 * c0 + c1 * c1 + c2 * c2).sqrt())
}

/// Energía específica `Ẽ` (constante del movimiento sin empuje).
pub fn ship_energy(r: Vec3, v: Vec3, l: f64, m: f64) -> PhysicsResult<f64> {
    assert_vec3("r", &r)?;
    assert_vec3("v", &v)?;
    assert_positive_m(m)?;
    let r2 = v_dot(r, r);
    if r2 == 0.0 {
        return Err(PhysicsError::new(
            "shipEnergy: r = 0 (singularidad, fuera del dominio)",
        ));
    }
    let r_len = r2.sqrt();
    let v_rad = v_dot(r, v) / r_len;
    let f = 1.0 - (2.0 * m) / r_len;
    let lr = l / r_len;
    let e2 = v_rad * v_rad + f * (1.0 + lr * lr);
    if e2 < 0.0 {
        return Err(PhysicsError::new(
            "shipEnergy: Ẽ² < 0 (fuera del dominio físico)",
        ));
    }
    Ok(e2.sqrt())
}

/// Transformación del empuje propio `T` (marco de reposo) al ODE coordenado `d²x/dτ²`.
pub fn ship_thrust_boost(r: Vec3, v: Vec3, thrust: Vec3, m: f64) -> PhysicsResult<Vec3> {
    assert_vec3("r", &r)?;
    assert_vec3("v", &v)?;
    assert_vec3("T", &thrust)?;
    assert_positive_m(m)?;
    let r_len = v_len(r);
    if r_len == 0.0 {
        return Err(PhysicsError::new(
            "shipThrustBoost: r = 0 (singularidad, fuera del dominio)",
        ));
    }
    let f = 1.0 - (2.0 * m) / r_len;
    if f <= SHIP_COORD_T_FLOOR {
        return Ok(thrust);
    }
    let l = ship_ang_mom(r, v)?;
    let e = ship_energy(r, v, l, m)?;
    let rhat = [r[0] / r_len, r[1] / r_len, r[2] / r_len];
    let v_rad = v_dot(rhat, v);
    let v_tan = [
        v[0] - v_rad * rhat[0],
        v[1] - v_rad * rhat[1],
        v[2] - v_rad * rhat[2],
    ];
    let v_tan_len = v_len(v_tan);
    let w_rad = v_rad / e;
    let sqrt_f = f.sqrt();
    let w_tan_k = (sqrt_f * v_tan_len) / e;
    let w_len = (w_rad * w_rad + w_tan_k * w_tan_k).sqrt();
    let a = if w_len == 0.0 {
        thrust
    } else {
        let gw = e / sqrt_f;
        let tx = if v_tan_len > 0.0 { 1.0 / v_tan_len } else { 0.0 };
        let inv = 1.0 / w_len;
        let what = [
            (w_rad * rhat[0] + w_tan_k * v_tan[0] * tx) * inv,
            (w_rad * rhat[1] + w_tan_k * v_tan[1] * tx) * inv,
            (w_rad * rhat[2] + w_tan_k * v_tan[2] * tx) * inv,
        ];
        let ndotw = thrust[0] * what[0] + thrust[1] * what[1] + thrust[2] * what[2];
        let k = (gw - 1.0) * ndotw;
        [
            thrust[0] + k * what[0],
            thrust[1] + k * what[1],
            thrust[2] + k * what[2],
        ]
    };
    let a_rad = v_dot(a, rhat);
    Ok([
        sqrt_f * a_rad * rhat[0] + (a[0] - a_rad * rhat[0]),
        sqrt_f * a_rad * rhat[1] + (a[1] - a_rad * rhat[1]),
        sqrt_f * a_rad * rhat[2] + (a[2] - a_rad * rhat[2]),
    ])
}

/// Propagación RK4 de la nave. Acepta slice de longitud 6 o 7; devuelve siempre estado de 7 elementos (`t` en índice 6).
pub fn propagate_ship(
    state: &[f64],
    dt: f64,
    thrust_accel: Option<Vec3>,
    m: f64,
    horizon_r: Option<f64>,
) -> PhysicsResult<ShipStepResult> {
    if state.len() != 6 && state.len() != 7 {
        return Err(PhysicsError::new(
            "propagateShip: state debe ser [x, y, z, vx, vy, vz] o [x, y, z, vx, vy, vz, t]",
        ));
    }
    for (i, &c) in state.iter().enumerate() {
        if !c.is_finite() {
            return Err(PhysicsError::new(format!(
                "propagateShip: state[{i}] no es finito: {c}"
            )));
        }
    }
    assert_positive_m(m)?;
    if !dt.is_finite() || dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "dt debe ser finito y > 0, recibido: {dt}"
        )));
    }
    let thrust = match thrust_accel {
        Some(t) => {
            assert_vec3("thrustAccel", &t)?;
            t
        }
        None => [0.0, 0.0, 0.0],
    };
    if let Some(hr) = horizon_r {
        if !hr.is_finite() || hr <= 0.0 {
            return Err(PhysicsError::new(format!(
                "horizonR debe ser finito y > 0 o null, recibido: {hr}"
            )));
        }
    }

    let t0 = if state.len() == 7 { state[6] } else { 0.0 };
    let state7 = [
        state[0], state[1], state[2], state[3], state[4], state[5], t0,
    ];

    let s = step_array(state7, dt, |st| {
        let r = [st[0], st[1], st[2]];
        let v = [st[3], st[4], st[5]];
        let ls = ship_ang_mom(r, v)?;
        let a = ship_accel(r, v, ls, m)?;
        let tb = ship_thrust_boost(r, v, thrust, m)?;
        let r_len = v_len(r);
        let f = 1.0 - (2.0 * m) / r_len;
        let clock = if f > SHIP_COORD_T_FLOOR {
            ship_energy(r, v, ls, m)? / f
        } else {
            0.0
        };
        Ok([
            v[0],
            v[1],
            v[2],
            a[0] + tb[0],
            a[1] + tb[1],
            a[2] + tb[2],
            clock,
        ])
    })?;

    let captured = match horizon_r {
        Some(hr) => {
            let rl = (s[0] * s[0] + s[1] * s[1] + s[2] * s[2]).sqrt();
            rl <= hr
        }
        None => false,
    };

    Ok(ShipStepResult { state: s, captured })
}

/// Momento angular de órbita circular temporal: `L_circ² = M·r²/(r - 3M)`, requiere `r > 3M`.
pub fn ship_circular_l(radius: f64, m: f64) -> PhysicsResult<f64> {
    assert_positive_m(m)?;
    if !radius.is_finite() || radius <= 0.0 {
        return Err(PhysicsError::new(format!(
            "radius debe ser finito y > 0, recibido: {radius}"
        )));
    }
    if radius <= 3.0 * m {
        return Err(PhysicsError::new(format!(
            "shipCircularL: órbitas circulares temporales exigen r > 3M (esfera de fotones), recibido r = {radius}"
        )));
    }
    Ok(((m * radius * radius) / (radius - 3.0 * m)).sqrt())
}

/// Tiempo propio de caída radial desde reposo (solución cicloidal analítica).
// Hecho por Favián M. Ramírez E. - 201810309
pub fn free_fall_tau(r0: f64, r: f64, m: f64) -> PhysicsResult<f64> {
    assert_positive_m(m)?;
    if !r0.is_finite() || r0 <= 0.0 {
        return Err(PhysicsError::new(format!(
            "r0 debe ser finito y > 0, recibido: {r0}"
        )));
    }
    if !r.is_finite() || r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "r debe ser finito y > 0, recibido: {r}"
        )));
    }
    if r > r0 {
        return Err(PhysicsError::new(format!(
            "freeFallTau: r = {r} > r0 = {r0} (la caída parte del reposo en r0)"
        )));
    }
    let eta = ((2.0 * r) / r0 - 1.0).clamp(-1.0, 1.0).acos();
    Ok(((r0 * r0 * r0) / (8.0 * m)).sqrt() * (eta + eta.sin()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{B_CRIT, M, PHOTON_SPHERE, RS};

    fn ray_from_b(r0: f64, b: f64) -> (Vec3, Vec3) {
        let u0 = 1.0 / r0;
        let du = (1.0 / (b * b) - u0 * u0 + 2.0 * M * u0 * u0 * u0).sqrt();
        ([r0, 0.0, 0.0], [-b * du, b / r0, 0.0])
    }

    #[test]
    fn corner_horizon_and_photon_sphere_domain() {
        let at_horizon = [RS, 0.0, 0.0, 0.0, 0.0, 0.0];
        let out = propagate_ship(&at_horizon, 1e-3, None, M, Some(RS)).unwrap();
        assert!(out.captured);
        assert!(out.state.iter().all(|c| c.is_finite()));

        assert!(ship_circular_l(PHOTON_SPHERE, M).is_err());
        assert!(ship_circular_l(PHOTON_SPHERE - 1e-9, M).is_err());
        let l = ship_circular_l(PHOTON_SPHERE + 1e-6, M).unwrap();
        assert!(l.is_finite() && l > 0.0);
    }

    #[test]
    fn corner_bcrit_and_kerr_a0_parity() {
        let (pos, dir) = ray_from_b(10.0, B_CRIT);
        let opts = RayTraceOpts {
            dt: 0.01,
            max_steps: 400_000,
            ..RayTraceOpts::default()
        };
        let a = trace_photon_ray(pos, dir, M, opts).unwrap();
        let b = trace_photon_ray_kerr(pos, dir, M, 0.0, opts).unwrap();
        assert_eq!(a, b);
        assert_ne!(a.captured, a.escaped);
        assert!((a.min_r - PHOTON_SPHERE).abs() < 0.01);
    }

    #[test]
    fn circular_orbit_conserves_l_and_e() {
        let r0 = 10.0;
        let l0 = ship_circular_l(r0, M).unwrap();
        let mut s = [r0, 0.0, 0.0, 0.0, l0 / r0, 0.0, 0.0];
        let e0 = ship_energy([s[0], s[1], s[2]], [s[3], s[4], s[5]], l0, M).unwrap();
        for _ in 0..1000 {
            let out = propagate_ship(&s, 1e-3, None, M, Some(RS)).unwrap();
            assert!(!out.captured);
            s = out.state;
        }
        let p1 = [s[0], s[1], s[2]];
        let v1 = [s[3], s[4], s[5]];
        let l1 = ship_ang_mom(p1, v1).unwrap();
        let e1 = ship_energy(p1, v1, l1, M).unwrap();
        assert!((l1 - l0).abs() / l0 < 1e-10);
        assert!((e1 - e0).abs() / e0 < 1e-10);
    }

    #[test]
    fn kerr_prograde_vs_retrograde_asymmetry() {
        // En Kerr con a*=0.9, un fotón con b=4.0 entrante: progrado (+y) puede escapar/acercarse diferente que retrógrado (-y).
        let opts = RayTraceOpts {
            dt: 0.01,
            max_steps: 200_000,
            ..RayTraceOpts::default()
        };
        let pro = trace_photon_ray_kerr([15.0, 0.0, 0.0], [-1.0, 0.28, 0.0], M, 0.9, opts).unwrap();
        let retro = trace_photon_ray_kerr([15.0, 0.0, 0.0], [-1.0, -0.28, 0.0], M, 0.9, opts).unwrap();
        assert_ne!(pro.captured, retro.captured);
    }
}
