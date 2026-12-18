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

//! Integrador adaptativo Dormand–Prince RK45 (5º orden con estimación embebida de 4º orden)
//! y trazador geodésico Kerr 3D para resolver anillos de fotones $n \ge 2$ cerca de $b_{\text{crit}}$ (R5.2).
//!
//! 100% puro `f64` y `wasm32`-safe.

use core::f64::consts::PI;

use crate::checks::{PhysicsError, PhysicsResult};
use crate::kerr::{a_of, horizon_r};
use crate::kerr3d::{kerr3d_mino_rhs, CarterConstants, Kerr3DState};

/// Opciones de control de error del paso adaptativo RK45.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rk45Opts {
    pub rtol: f64,
    pub atol: f64,
    pub h_min: f64,
    pub h_max: f64,
    pub max_steps: usize,
}

impl Default for Rk45Opts {
    fn default() -> Self {
        Self {
            rtol: 1e-10,
            atol: 1e-12,
            h_min: 1e-9,
            h_max: 0.05,
            max_steps: 50_000,
        }
    }
}

/// Resultado de un intento de paso RK45 (Dormand–Prince).
#[derive(Debug, Clone, Copy)]
pub struct Rk45Step<const N: usize> {
    pub state: [f64; N],
    pub err_norm: f64,
    pub h_next: f64,
    pub accepted: bool,
}

/// Un paso Dormand–Prince RK45(4) con estimación de error escalado.
pub fn rk45_step<const N: usize, F>(
    y: [f64; N],
    h: f64,
    rtol: f64,
    atol: f64,
    mut f: F,
) -> PhysicsResult<Rk45Step<N>>
where
    F: FnMut(&[f64; N]) -> PhysicsResult<[f64; N]>,
{
    // Coeficientes estándar de Dormand–Prince (1980).
    const A21: f64 = 1.0 / 5.0;
    const A31: f64 = 3.0 / 40.0;
    const A32: f64 = 9.0 / 40.0;
    const A41: f64 = 44.0 / 45.0;
    const A42: f64 = -56.0 / 15.0;
    const A43: f64 = 32.0 / 9.0;
    const A51: f64 = 19372.0 / 6561.0;
    const A52: f64 = -25360.0 / 2187.0;
    const A53: f64 = 64448.0 / 6561.0;
    const A54: f64 = -212.0 / 729.0;
    const A61: f64 = 9017.0 / 3168.0;
    const A62: f64 = -355.0 / 33.0;
    const A63: f64 = 46732.0 / 5247.0;
    const A64: f64 = 49.0 / 176.0;
    const A65: f64 = -5103.0 / 18656.0;

    // 5º orden (y_next)
    const B1: f64 = 35.0 / 384.0;
    const B3: f64 = 500.0 / 1113.0;
    const B4: f64 = 125.0 / 192.0;
    const B5: f64 = -2187.0 / 6784.0;
    const B6: f64 = 11.0 / 84.0;

    // Diferencia (5º - 4º orden) para estimación de error
    const E1: f64 = 71.0 / 57600.0;
    const E3: f64 = -71.0 / 16695.0;
    const E4: f64 = 71.0 / 1920.0;
    const E5: f64 = -17253.0 / 339200.0;
    const E6: f64 = 22.0 / 525.0;
    const E7: f64 = -1.0 / 40.0;

    let k1 = f(&y)?;
    let mut yt = [0.0; N];

    for i in 0..N {
        yt[i] = y[i] + h * A21 * k1[i];
    }
    let k2 = f(&yt)?;

    for i in 0..N {
        yt[i] = y[i] + h * (A31 * k1[i] + A32 * k2[i]);
    }
    let k3 = f(&yt)?;

    for i in 0..N {
        yt[i] = y[i] + h * (A41 * k1[i] + A42 * k2[i] + A43 * k3[i]);
    }
    let k4 = f(&yt)?;

    for i in 0..N {
        yt[i] = y[i] + h * (A51 * k1[i] + A52 * k2[i] + A53 * k3[i] + A54 * k4[i]);
    }
    let k5 = f(&yt)?;

    for i in 0..N {
        yt[i] = y[i] + h * (A61 * k1[i] + A62 * k2[i] + A63 * k3[i] + A64 * k4[i] + A65 * k5[i]);
    }
    let k6 = f(&yt)?;

    let mut y_next = [0.0; N];
    for i in 0..N {
        y_next[i] = y[i] + h * (B1 * k1[i] + B3 * k3[i] + B4 * k4[i] + B5 * k5[i] + B6 * k6[i]);
        if !y_next[i].is_finite() {
            return Err(PhysicsError::new(format!("rk45: componente {i} no finito")));
        }
    }
    let k7 = f(&y_next)?;

    let mut sum_sq = 0.0;
    for i in 0..N {
        let err = h
            * (E1 * k1[i] + E3 * k3[i] + E4 * k4[i] + E5 * k5[i] + E6 * k6[i] + E7 * k7[i]);
        let scale = atol + rtol * y[i].abs().max(y_next[i].abs());
        let ratio = err / scale;
        sum_sq += ratio * ratio;
    }
    let err_norm = (sum_sq / (N as f64)).sqrt();
    let accepted = err_norm <= 1.0;

    let factor = if err_norm == 0.0 {
        5.0
    } else {
        (0.9 * err_norm.powf(-0.2)).clamp(0.2, 5.0)
    };
    let h_next = h * factor;

    Ok(Rk45Step {
        state: y_next,
        err_norm,
        h_next,
        accepted,
    })
}

/// Resultado de trazar una geodésica nula 3D de Kerr con RK45 adaptativo.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Kerr3DRayTrace {
    pub captured: bool,
    pub escaped: bool,
    pub min_r: f64,
    pub steps: usize,
    pub rejected_steps: usize,
    /// Número de cruces del plano ecuatorial $\theta = \pi/2$ (anillo $n$: $n = \text{crossings} - 1$).
    pub equatorial_crossings: u32,
    /// Número de semivueltas azimutales $|\Delta\phi| / \pi$.
    pub half_orbits: f64,
    pub final_state: Kerr3DState,
}

/// Normaliza $\theta \in (0, \pi)$ si un paso cruza el polo ($\theta < 0$ o $\theta > \pi$).
fn reflect_pole(state: &mut Kerr3DState) {
    if state[2] < 0.0 {
        state[2] = -state[2];
        state[3] += PI;
        state[5] = -state[5];
    } else if state[2] > PI {
        state[2] = 2.0 * PI - state[2];
        state[3] += PI;
        state[5] = -state[5];
    }
}

/// Traza una geodésica nula 3D de Kerr en tiempo de Mino con paso adaptativo RK45,
/// resolviendo anillos de fotones $n \ge 2$ cerca de $b_{\text{crit}}$ y manejando polos y $r_+$.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn trace_kerr3d_null_rk45(
    initial: Kerr3DState,
    c: &CarterConstants,
    a_star: f64,
    m: f64,
    escape_r: f64,
    opts: Rk45Opts,
) -> PhysicsResult<Kerr3DRayTrace> {
    let a = a_of(a_star, m)?;
    let r_h = horizon_r(a_star, m)?;
    let r_capture = r_h * (1.0 + 1e-4);

    let mut s = initial;
    let phi0 = initial[3];
    let mut h = 1e-3_f64.clamp(opts.h_min, opts.h_max);
    let mut min_r = s[1];
    let mut steps = 0usize;
    let mut rejected_steps = 0usize;
    let mut equatorial_crossings = 0u32;
    let mut captured = false;
    let mut escaped = false;

    while steps < opts.max_steps {
        if s[1] <= r_capture {
            captured = true;
            break;
        }
        if s[1] > escape_r && s[4] > 0.0 {
            escaped = true;
            break;
        }

        let attempt = rk45_step(s, h, opts.rtol, opts.atol, |st| {
            let mut safe = *st;
            if safe[1] <= r_h {
                return Err(PhysicsError::new("horizonte alcanzado en etapa RK45"));
            }
            reflect_pole(&mut safe);
            kerr3d_mino_rhs(&safe, c, a, m)
        });

        match attempt {
            Ok(step_out) if step_out.accepted => {
                let prev_th = s[2];
                let mut next = step_out.state;
                reflect_pole(&mut next);

                // Conteo de cruces ecuatoriales θ = π/2.
                let half_pi = core::f64::consts::FRAC_PI_2;
                if (prev_th < half_pi && next[2] >= half_pi)
                    || (prev_th > half_pi && next[2] <= half_pi)
                {
                    equatorial_crossings += 1;
                }

                s = next;
                steps += 1;
                if s[1] < min_r {
                    min_r = s[1];
                }
                h = step_out.h_next.clamp(opts.h_min, opts.h_max);
            }
            Ok(step_out) => {
                rejected_steps += 1;
                h = step_out.h_next.clamp(opts.h_min, opts.h_max);
                if h <= opts.h_min {
                    // Si el paso ya está en h_min cerca del horizonte, asumir captura.
                    if s[1] < r_h * 1.05 {
                        captured = true;
                        break;
                    }
                    // Avanzar con h_min para evitar bucle infinito.
                    s = step_out.state;
                    reflect_pole(&mut s);
                    steps += 1;
                }
            }
            Err(_) => {
                // Etapa cruzó r_h: reducir paso si es posible, o marcar captura.
                if h > opts.h_min * 4.0 {
                    h *= 0.25;
                    rejected_steps += 1;
                } else {
                    captured = true;
                    break;
                }
            }
        }
    }

    let half_orbits = (s[3] - phi0).abs() / PI;
    Ok(Kerr3DRayTrace {
        captured,
        escaped,
        min_r,
        steps,
        rejected_steps,
        equatorial_crossings,
        half_orbits,
        final_state: s,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{B_CRIT, M};
    use crate::kerr3d::init_null_ray_from_screen;

    #[test]
    fn rk45_resolves_n_ge_2_photon_ring_near_bcrit() {
        // Fotón rasante fuera de b_crit (Schwarzschild a*=0) en θ0 = 1.2 (inclinado):
        // debe dar >= 2 semivueltas (anillo de fotones n >= 2) y escapar con precisión.
        let alpha = B_CRIT * (1.0 + 1e-5);
        let (st0, c) = init_null_ray_from_screen(30.0, 1.2, 0.0, alpha, 0.0, 0.0, M).unwrap();
        let tr = trace_kerr3d_null_rk45(st0, &c, 0.0, M, 40.0, Rk45Opts::default()).unwrap();
        assert!(tr.escaped && !tr.captured, "rayo rasante debe escapar");
        assert!(
            tr.half_orbits >= 2.0,
            "esperado anillo n>=2 (>=2 semivueltas), obtenido {:.2} semivueltas",
            tr.half_orbits
        );
        assert!(
            tr.equatorial_crossings >= 2,
            "esperado >=2 cruces ecuatoriales, obtenido {}",
            tr.equatorial_crossings
        );
        assert!((tr.min_r - 3.0 * M).abs() < 0.05, "min_r={}", tr.min_r);
    }

    #[test]
    fn rk45_handles_polar_ray_and_kerr_horizon_cleanly() {
        // Rayo polar puro (alpha = 0, Lz = 0, beta = 6.0) en Kerr a*=0.9: pasa sobre el polo sin NaN.
        let (st0, c) = init_null_ray_from_screen(25.0, 1.3, 0.0, 0.0, 6.0, 0.9, M).unwrap();
        let tr = trace_kerr3d_null_rk45(st0, &c, 0.9, M, 35.0, Rk45Opts::default()).unwrap();
        assert!(tr.escaped && !tr.captured);
        assert!(tr.final_state.iter().all(|v| v.is_finite()));

        // Rayo entrante directo dentro de la sombra de Kerr a*=0.98: capturado limpiamente en r_+.
        let (st_cap, c_cap) =
            init_null_ray_from_screen(25.0, 1.2, 0.0, 0.5, 0.5, 0.98, M).unwrap();
        let tr_cap =
            trace_kerr3d_null_rk45(st_cap, &c_cap, 0.98, M, 35.0, Rk45Opts::default()).unwrap();
        assert!(tr_cap.captured && !tr_cap.escaped);
        assert!(tr_cap.final_state.iter().all(|v| v.is_finite()));
    }
}
