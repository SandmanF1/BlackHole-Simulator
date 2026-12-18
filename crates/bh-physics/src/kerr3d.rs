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

//! Geodésicas exactas 3D en métrica de Kerr en coordenadas de Boyer–Lindquist $(t, r, \theta, \phi)$
//! con constantes de Carter $(E, L_z, Q)$ y tiempo de Mino $d\tilde{\lambda} = d\lambda / \Sigma$ (R5.1).
//!
//! 100% puro `f64` y `wasm32`-safe. Elimina la aproximación legacy D1 para cualquier inclinación $\theta_0$
//! y cualquier espín $a_* \in [0, \text{KERR\_A\_STAR\_MAX}]$.

use crate::checks::{assert_positive_m, PhysicsError, PhysicsResult};
use crate::kerr::{a_of, horizon_r};
use crate::tetrad::zamo_tetrad;

/// Constantes de movimiento de Carter $(E, L_z, Q)$ y masa en reposo $\mu \in \{0, 1\}$.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CarterConstants {
    /// Energía específica en el infinito $E = -p_t$.
    pub e: f64,
    /// Momento angular axial $L_z = p_\phi$.
    pub lz: f64,
    /// Constante de Carter $Q = p_\theta^2 + \cos^2\theta [a^2(\mu^2 - E^2) + L_z^2 / \sin^2\theta]$.
    pub q: f64,
    /// Masa en reposo: `0.0` para fotones (geodésica nula), `1.0` para partículas/nave (temporal).
    pub mu: f64,
}

/// Estado completo de una geodésica Kerr 3D en tiempo de Mino:
/// `[t, r, theta, phi, r_dot, theta_dot]` donde las derivadas son respecto a $\tilde{\lambda}$.
pub type Kerr3DState = [f64; 6];

/// Componentes no nulas de la métrica de Kerr en Boyer–Lindquist en $(r, \theta)$.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct KerrMetricBL {
    pub sigma: f64,
    pub delta: f64,
    pub g_tt: f64,
    pub g_tphi: f64,
    pub g_rr: f64,
    pub g_thth: f64,
    pub g_phiphi: f64,
}

/// Evalúa la métrica de Kerr en Boyer–Lindquist en $(r, \theta)$.
pub fn kerr_metric_bl(r: f64, theta: f64, a: f64, m: f64) -> KerrMetricBL {
    let r2 = r * r;
    let a2 = a * a;
    let sin_t = theta.sin();
    let cos_t = theta.cos();
    let sin2 = sin_t * sin_t;
    let cos2 = cos_t * cos_t;
    let sigma = r2 + a2 * cos2;
    let delta = r2 - 2.0 * m * r + a2;
    let g_tt = -(1.0 - (2.0 * m * r) / sigma);
    let g_tphi = -(2.0 * m * a * r * sin2) / sigma;
    let g_rr = sigma / delta;
    let g_thth = sigma;
    let g_phiphi = (r2 + a2 + (2.0 * m * a2 * r * sin2) / sigma) * sin2;
    KerrMetricBL {
        sigma,
        delta,
        g_tt,
        g_tphi,
        g_rr,
        g_thth,
        g_phiphi,
    }
}

/// Potencial radial exacto $R(r)$ en Boyer–Lindquist: $(dr/d\tilde{\lambda})^2 = R(r)$.
#[inline]
pub fn radial_potential_r(r: f64, c: &CarterConstants, a: f64, m: f64) -> f64 {
    let r2 = r * r;
    let a2 = a * a;
    let delta = r2 - 2.0 * m * r + a2;
    let p = (r2 + a2) * c.e - a * c.lz;
    let k = (c.lz - a * c.e).powi(2) + c.q;
    p * p - delta * (c.mu * c.mu * r2 + k)
}

/// Derivada exacta $R'(r) = dR/dr$. En tiempo de Mino: $d^2 r / d\tilde{\lambda}^2 = \frac{1}{2} R'(r)$.
#[inline]
pub fn radial_potential_dr(r: f64, c: &CarterConstants, a: f64, m: f64) -> f64 {
    let r2 = r * r;
    let a2 = a * a;
    let delta = r2 - 2.0 * m * r + a2;
    let p = (r2 + a2) * c.e - a * c.lz;
    let mu2 = c.mu * c.mu;
    let k = (c.lz - a * c.e).powi(2) + c.q;
    4.0 * r * c.e * p - 2.0 * (r - m) * (mu2 * r2 + k) - 2.0 * mu2 * r * delta
}

/// Potencial polar exacto $\Theta(\theta)$: $(d\theta/d\tilde{\lambda})^2 = \Theta(\theta)$.
#[inline]
pub fn polar_potential_theta(theta: f64, c: &CarterConstants, a: f64) -> f64 {
    let sin_t = theta.sin();
    let cos_t = theta.cos();
    let sin2 = sin_t * sin_t;
    let cos2 = cos_t * cos_t;
    let lz_term = if c.lz == 0.0 {
        0.0
    } else {
        (c.lz * c.lz) / sin2.max(1e-30)
    };
    c.q - cos2 * (a * a * (c.mu * c.mu - c.e * c.e) + lz_term)
}

/// Derivada exacta $\frac{1}{2}\Theta'(\theta) = d^2\theta / d\tilde{\lambda}^2$.
#[inline]
pub fn polar_accel_mino(theta: f64, c: &CarterConstants, a: f64) -> f64 {
    let sin_t = theta.sin();
    let cos_t = theta.cos();
    let a2_term = cos_t * sin_t * a * a * (c.mu * c.mu - c.e * c.e);
    let lz_term = if c.lz == 0.0 {
        0.0
    } else {
        // Preservar signo de sin(theta) y acotar cerca de polos para evitar explosiones 1/1e-30 en etapas RK45
        let sin_safe = if sin_t.abs() < 1e-4 {
            if sin_t < 0.0 { -1e-4 } else { 1e-4 }
        } else {
            sin_t
        };
        (cos_t * c.lz * c.lz) / (sin_safe * sin_safe * sin_safe)
    };
    a2_term + lz_term
}

/// Sistema ODE de primer orden exacto en tiempo de Mino:
/// `state = [t, r, theta, phi, r_dot, theta_dot]` → `[dt, dr, dtheta, dphi, r_ddot, theta_ddot]`.
pub fn kerr3d_mino_rhs(
    state: &Kerr3DState,
    c: &CarterConstants,
    a: f64,
    m: f64,
) -> PhysicsResult<Kerr3DState> {
    let r = state[1];
    let theta = state[2];
    let r_dot = state[4];
    let th_dot = state[5];

    if !r.is_finite() || r <= 0.0 {
        return Err(PhysicsError::new(format!("kerr3d: r inválido ({r})")));
    }
    let r2 = r * r;
    let a2 = a * a;
    let delta = r2 - 2.0 * m * r + a2;
    if delta <= 0.0 {
        return Err(PhysicsError::new(format!(
            "kerr3d: Δ ≤ 0 en r={r} (dentro del horizonte)"
        )));
    }

    let sin_t = theta.sin();
    let sin2 = sin_t * sin_t;
    let p = (r2 + a2) * c.e - a * c.lz;

    let dt = ((r2 + a2) * p) / delta + a * (c.lz - a * c.e * sin2);
    let dphi = (a * p) / delta + if c.lz == 0.0 { 0.0 } else { c.lz / sin2.max(1e-8) } - a * c.e;
    let r_ddot = 0.5 * radial_potential_dr(r, c, a, m);
    let th_ddot = polar_accel_mino(theta, c, a);

    Ok([dt, r_dot, th_dot, dphi, r_ddot, th_ddot])
}

/// Evalúa el invariante de norma $g_{\mu\nu} k^\mu k^\nu$ (0 para nulas, -1 para temporales)
/// convirtiendo derivadas de tiempo de Mino a parámetro afín ($k^\mu = (dx^\mu/d\tilde{\lambda}) / \Sigma$).
pub fn metric_norm_invariant(
    state: &Kerr3DState,
    c: &CarterConstants,
    a: f64,
    m: f64,
) -> PhysicsResult<f64> {
    let rhs = kerr3d_mino_rhs(state, c, a, m)?;
    let g = kerr_metric_bl(state[1], state[2], a, m);
    let inv_s = 1.0 / g.sigma;
    let kt = rhs[0] * inv_s;
    let kr = rhs[1] * inv_s;
    let kth = rhs[2] * inv_s;
    let kphi = rhs[3] * inv_s;
    Ok(g.g_tt * kt * kt
        + 2.0 * g.g_tphi * kt * kphi
        + g.g_rr * kr * kr
        + g.g_thth * kth * kth
        + g.g_phiphi * kphi * kphi)
}

/// Construye un estado inicial nulo 3D exacto en $(r_0, \theta_0, \phi_0)$ para un fotón
/// dado por parámetros de impacto en el cielo del observador $(\alpha, \beta)$ (Bardeen 1973):
/// - $\lambda = L_z/E = -\alpha \sin\theta_0$
/// - $Q/E^2 = \beta^2 + \cos^2\theta_0 (\alpha^2 - a^2)$
///
/// Con `E = 1`, `r_dot < 0` (entrante desde $r_0$), y signo de `theta_dot` según $\beta$.
pub fn init_null_ray_from_screen(
    r0: f64,
    theta0: f64,
    phi0: f64,
    alpha: f64,
    beta: f64,
    a_star: f64,
    m: f64,
) -> PhysicsResult<(Kerr3DState, CarterConstants)> {
    assert_positive_m(m)?;
    let a = a_of(a_star, m)?;
    let r_h = horizon_r(a_star, m)?;
    if !r0.is_finite() || r0 <= r_h {
        return Err(PhysicsError::new(format!(
            "r0 debe ser > r_+ = {r_h}, recibido {r0}"
        )));
    }
    if !theta0.is_finite() || theta0 <= 1e-6 || theta0 >= core::f64::consts::PI - 1e-6 {
        return Err(PhysicsError::new(format!(
            "theta0 fuera de (0, π): {theta0}"
        )));
    }
    let sin_t = theta0.sin();
    let cos_t = theta0.cos();
    let lz = -alpha * sin_t;
    let q = beta * beta + cos_t * cos_t * (alpha * alpha - a * a);
    let c = CarterConstants {
        e: 1.0,
        lz,
        q,
        mu: 0.0,
    };
    let r_pot = radial_potential_r(r0, &c, a, m);
    let th_pot = polar_potential_theta(theta0, &c, a);
    if r_pot < 0.0 {
        return Err(PhysicsError::new(format!(
            "R(r0) < 0 ({r_pot}) para (alpha={alpha}, beta={beta}) en r0={r0}"
        )));
    }
    if th_pot < -1e-12 {
        return Err(PhysicsError::new(format!(
            "Θ(theta0) < 0 ({th_pot}) para (alpha={alpha}, beta={beta})"
        )));
    }
    let r_dot0 = -r_pot.sqrt();
    let th_dot0 = if beta >= 0.0 {
        -th_pot.max(0.0).sqrt()
    } else {
        th_pot.max(0.0).sqrt()
    };
    Ok(([0.0, r0, theta0, phi0, r_dot0, th_dot0], c))
}

/// Construye un estado inicial nulo 3D exacto a distancia finita `(r0, theta0, phi0)`
/// proyectando una dirección de píxel normalizada `(ndc_x, ndc_y, focal)` a través de la
/// tétrada ortonormal local ZAMO (`bh_physics::tetrad::zamo_tetrad`).
///
/// Garantiza `g_{μν} k^μ k^ν = 0` y `R(r0) >= 0` en el 100% del viewport (sin esquinas negras
/// aunque el FOV sea amplio o la relación de aspecto sea 16:9 / 21:9).
/// Devuelve `(state, carter, b_eff)`.
#[allow(clippy::too_many_arguments)]
pub fn init_null_ray_from_tetrad(
    r0: f64,
    theta0: f64,
    phi0: f64,
    ndc_x: f64,
    ndc_y: f64,
    focal: f64,
    a_star: f64,
    m: f64,
) -> PhysicsResult<(Kerr3DState, CarterConstants, f64)> {
    assert_positive_m(m)?;
    let a = a_of(a_star, m)?;
    let tet = zamo_tetrad(r0, theta0, a_star, m)?;
    let g = kerr_metric_bl(r0, theta0, a, m);

    let norm = (ndc_x * ndc_x + ndc_y * ndc_y + focal * focal)
        .sqrt()
        .max(1e-12);
    // Dirección unitaria local en el marco ZAMO:
    // -e_r apunta al agujero negro, -e_theta apunta hacia arriba (+ndc_y),
    // -e_phi corresponde a +ndc_x para que el lado que se acerca (+L_z, g > 1) quede a la izquierda.
    let n_r = -focal / norm;
    let n_th = -ndc_y / norm;
    let n_ph = -ndc_x / norm;

    // 4-vector nulo exacto k^μ = e_(t)^μ + n_r e_(r)^μ + n_θ e_(θ)^μ + n_φ e_(φ)^μ
    let k_t = tet.e_t[0];
    let k_r = n_r * tet.e_r[1];
    let k_th = n_th * tet.e_theta[2];
    let k_ph = tet.e_t[3] + n_ph * tet.e_phi[3];

    // Momentos covariantes y constantes exactas de Carter normalizadas a E = 1
    let p_t = g.g_tt * k_t + g.g_tphi * k_ph;
    let e_raw = (-p_t).max(1e-12);
    let p_phi = g.g_tphi * k_t + g.g_phiphi * k_ph;
    let p_th = g.g_thth * k_th;

    let lz = p_phi / e_raw;
    let p_th_n = p_th / e_raw;
    let sin_t = theta0.sin();
    let cos_t = theta0.cos();
    let q = p_th_n * p_th_n
        + cos_t * cos_t * ((lz * lz) / (sin_t * sin_t).max(1e-12) - a * a);
    let c = CarterConstants {
        e: 1.0,
        lz,
        q,
        mu: 0.0,
    };

    // Derivadas iniciales en tiempo de Mino (dr/dλ̃ = Σ k^r / E, dθ/dλ̃ = Σ k^θ / E)
    let r_dot0 = g.sigma * k_r / e_raw;
    let th_dot0 = g.sigma * k_th / e_raw;
    let b_eff = (lz * lz + q.max(0.0)).sqrt();

    Ok(([0.0, r0, theta0, phi0, r_dot0, th_dot0], c, b_eff))
}

/// Conversión de Boyer–Lindquist $(r, \theta, \phi)$ a cartesianas esferoidales oblatas $(x, y, z)$.
#[inline]
// Hecho por Favián M. Ramírez E. - 201810309
pub fn bl_to_cartesian(r: f64, theta: f64, phi: f64, a: f64) -> [f64; 3] {
    let rho = (r * r + a * a).sqrt();
    let sin_t = theta.sin();
    [rho * sin_t * phi.cos(), rho * sin_t * phi.sin(), r * theta.cos()]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::M;
    use crate::integrator::step_array;

    #[test]
    fn null_condition_g_mu_nu_k_mu_k_nu_is_zero_in_3d_for_all_spins() {
        let theta0 = 1.2; // fuera del plano ecuatorial (≈ 68.7°)
        for a_star in [0.0, 0.5, 0.9, 0.998] {
            let a = a_of(a_star, M).unwrap();
            let (mut st, c) =
                init_null_ray_from_screen(30.0, theta0, 0.0, 4.5, 3.2, a_star, M).unwrap();
            let norm0 = metric_norm_invariant(&st, &c, a, M).unwrap();
            assert!(
                norm0.abs() < 1e-13,
                "a*={a_star}: g_uv k^u k^v inicial = {norm0:.3e}"
            );

            // Integrar 1000 pasos RK4 en tiempo de Mino (d_mino = 2e-5 => d_λ ≈ 0.018 en r=30)
            // y verificar conservación estricta de g_uv k^u k^v = 0 a < 1e-11.
            let mut max_norm = norm0.abs();
            let d_mino = 2e-5;
            for _ in 0..1000 {
                st = step_array(st, d_mino, |s| kerr3d_mino_rhs(s, &c, a, M)).unwrap();
                let n = metric_norm_invariant(&st, &c, a, M).unwrap().abs();
                if n > max_norm {
                    max_norm = n;
                }
            }
            assert!(
                max_norm < 1e-11,
                "a*={a_star}: deriva 3D g_uv k^u k^v = {max_norm:.3e}"
            );
        }
    }

    #[test]
    fn a_zero_matches_schwarzschild_symmetry_out_of_equator() {
        // En a*=0, la trayectoria de (+alpha, beta) y (-alpha, beta) debe tener r(λ) idéntico.
        let (mut sp, cp) = init_null_ray_from_screen(25.0, 1.1, 0.0, 5.8, 2.0, 0.0, M).unwrap();
        let (mut sm, cm) = init_null_ray_from_screen(25.0, 1.1, 0.0, -5.8, 2.0, 0.0, M).unwrap();
        for _ in 0..400 {
            sp = step_array(sp, 1e-4, |s| kerr3d_mino_rhs(s, &cp, 0.0, M)).unwrap();
            sm = step_array(sm, 1e-4, |s| kerr3d_mino_rhs(s, &cm, 0.0, M)).unwrap();
        }
        assert!((sp[1] - sm[1]).abs() < 1e-12);
        assert!((sp[2] - sm[2]).abs() < 1e-12);
    }

    #[test]
    fn kerr_high_spin_breaks_prograde_retrograde_symmetry_out_of_equator() {
        // En a*=0.95 y θ0=1.2 (fuera del ecuador), +alpha y -alpha divergen en r mínimo.
        let a = a_of(0.95, M).unwrap();
        let (mut sp, cp) = init_null_ray_from_screen(25.0, 1.2, 0.0, 4.0, 1.5, 0.95, M).unwrap();
        let (mut sm, cm) = init_null_ray_from_screen(25.0, 1.2, 0.0, -4.0, 1.5, 0.95, M).unwrap();
        for _ in 0..1400 {
            sp = step_array(sp, 1e-4, |s| kerr3d_mino_rhs(s, &cp, a, M)).unwrap();
            sm = step_array(sm, 1e-4, |s| kerr3d_mino_rhs(s, &cm, a, M)).unwrap();
        }
        assert!(
            (sp[1] - sm[1]).abs() > 0.1,
            "Kerr 3D debe mostrar asimetría fuera del ecuador: r+={} r-={}",
            sp[1],
            sm[1]
        );
    }
}
