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

//! Suite de validación numérica de referencia (R4.2):
//! - Orden de convergencia RK4 ($\Delta\lambda \to \Delta\lambda/2 \to \Delta\lambda/4$).
//! - Deriva de condición nula $g_{\mu\nu}k^\mu k^\nu = 0$ ($C = \dot{r}^2 - \tilde{R}/r^4$).
//! - Deriva de constantes de movimiento $(E, L_z, Q)$ en geodésicas nulas y temporales.
//! - Precisión en fronteras críticas ($r_+$, $r_{\text{ph}}$, $b_{\text{crit}}$).

use bh_physics::config::{M, RS};
use bh_physics::gravity::{
    photon_accel_b2, photon_state_kerr, propagate_ship, ship_ang_mom, ship_circular_l, ship_energy,
};
use bh_physics::integrator::step_array;
use bh_physics::kerr::{a_of, horizon_r as kerr_horizon_r};
use bh_physics::vec::{v_cross, v_dot, v_len, Vec3};

/// Resultado de un estudio de convergencia de paso $\Delta\lambda \to \Delta\lambda/2 \to \Delta\lambda/4$.
#[derive(Debug, Clone, Copy)]
pub struct ConvergenceReport {
    pub err_coarse: f64,
    pub err_mid: f64,
    pub err_fine: f64,
    pub order_1: f64,
    pub order_2: f64,
}

/// Resultado de deriva máxima de condición nula en Kerr ecuatorial ($C = \dot{r}^2 - \tilde{R}/r^4$).
#[derive(Debug, Clone, Copy)]
pub struct NullDriftReport {
    pub a_star: f64,
    pub steps: usize,
    pub max_abs_null_residual: f64,
    pub min_r: f64,
}

/// Resultado de deriva relativa de constantes $(E, L_z, Q)$ en geodésica temporal inclinada.
#[derive(Debug, Clone, Copy)]
pub struct ConstantsDriftReport {
    pub steps: usize,
    pub max_rel_e: f64,
    pub max_rel_lz: f64,
    pub max_rel_q: f64,
}

fn ray_from_b(r0: f64, b: f64) -> (Vec3, Vec3) {
    let u0 = 1.0 / r0;
    let du = (1.0 / (b * b) - u0 * u0 + 2.0 * M * u0 * u0 * u0).sqrt();
    ([r0, 0.0, 0.0], [-b * du, b / r0, 0.0])
}

/// Mide el orden de convergencia RK4 sobre una geodésica nula en Schwarzschild ($b = 6.5M$).
pub fn photon_convergence_study() -> ConvergenceReport {
    let (pos0, dir0) = ray_from_b(15.0, 6.5 * M);
    let c0 = v_cross(pos0, dir0);
    let b2 = v_dot(c0, c0);
    let lambda_total = 20.0;

    let run = |dt: f64| -> Vec3 {
        let n = (lambda_total / dt).round() as usize;
        let mut s = [pos0[0], pos0[1], pos0[2], dir0[0], dir0[1], dir0[2]];
        for _ in 0..n {
            s = step_array(s, dt, |st| {
                let a = photon_accel_b2([st[0], st[1], st[2]], b2, M)?;
                Ok([st[3], st[4], st[5], a[0], a[1], a[2]])
            })
            .unwrap();
        }
        [s[0], s[1], s[2]]
    };

    let p_ref = run(0.0125);
    let p_c = run(0.2);
    let p_m = run(0.1);
    let p_f = run(0.05);

    let dist = |a: Vec3, b: Vec3| v_len([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
    let err_coarse = dist(p_c, p_ref);
    let err_mid = dist(p_m, p_ref);
    let err_fine = dist(p_f, p_ref);
    let order_1 = (err_coarse / err_mid).log2();
    let order_2 = (err_mid / err_fine).log2();

    ConvergenceReport {
        err_coarse,
        err_mid,
        err_fine,
        order_1,
        order_2,
    }
}

/// Mide la deriva máxima de la condición nula $C = \dot{r}^2 - \tilde{R}(r)/r^4$ en Kerr ecuatorial.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn kerr_null_condition_drift(a_star: f64, lam: f64, r0: f64, dt: f64, steps: usize) -> NullDriftReport {
    let a = a_of(a_star, M).unwrap();
    let r_h = kerr_horizon_r(a_star, M).unwrap();
    let eval_r3 = |r: f64| -> f64 {
        let r2 = r * r;
        let dl = r2 - 2.0 * M * r + a * a;
        let la = lam - a;
        let p = r2 + a * a - a * lam;
        p * p - dl * la * la
    };
    let r30 = eval_r3(r0);
    let v0 = -(r30.max(0.0).sqrt()) / (r0 * r0);
    let mut s = [r0, 0.0_f64, v0];
    let mut max_abs_null_residual = 0.0_f64;
    let mut min_r = r0;
    let mut executed = 0usize;

    for _ in 0..steps {
        s = step_array(s, dt, |st| {
            let rr = st[0];
            if rr * rr - 2.0 * M * rr + a * a <= 0.0 {
                return Ok([st[2], 0.0, 0.0]);
            }
            photon_state_kerr(rr, st[1], st[2], lam, a_star, M)
        })
        .unwrap();
        executed += 1;
        let r = s[0];
        if r < min_r {
            min_r = r;
        }
        if r <= r_h * 1.05 {
            break;
        }
        let residual = (s[2] * s[2] - eval_r3(r) / (r * r * r * r)).abs();
        if residual > max_abs_null_residual {
            max_abs_null_residual = residual;
        }
    }

    NullDriftReport {
        a_star,
        steps: executed,
        max_abs_null_residual,
        min_r,
    }
}

/// Mide la deriva relativa de $(E, L_z, Q = L^2 - L_z^2)$ en una órbita temporal circular inclinada ($i = \pi/4$).
pub fn inclined_orbit_constants_drift(dt: f64, steps: usize) -> ConstantsDriftReport {
    let r0 = 10.0 * M;
    let l_tot = ship_circular_l(r0, M).unwrap();
    let v_tan = l_tot / r0;
    let inc = core::f64::consts::FRAC_PI_4;
    let mut s = [r0, 0.0, 0.0, 0.0, v_tan * inc.cos(), v_tan * inc.sin(), 0.0];

    let p0 = [s[0], s[1], s[2]];
    let v0 = [s[3], s[4], s[5]];
    let l0 = ship_ang_mom(p0, v0).unwrap();
    let e0 = ship_energy(p0, v0, l0, M).unwrap();
    let lz0 = v_cross(p0, v0)[2];
    let q0 = l0 * l0 - lz0 * lz0;

    let mut max_rel_e = 0.0_f64;
    let mut max_rel_lz = 0.0_f64;
    let mut max_rel_q = 0.0_f64;

    for _ in 0..steps {
        let out = propagate_ship(&s, dt, None, M, Some(RS)).unwrap();
        assert!(!out.captured);
        s = out.state;
        let p = [s[0], s[1], s[2]];
        let v = [s[3], s[4], s[5]];
        let l = ship_ang_mom(p, v).unwrap();
        let e = ship_energy(p, v, l, M).unwrap();
        let lz = v_cross(p, v)[2];
        let q = l * l - lz * lz;

        max_rel_e = max_rel_e.max((e - e0).abs() / e0.abs());
        max_rel_lz = max_rel_lz.max((lz - lz0).abs() / lz0.abs());
        max_rel_q = max_rel_q.max((q - q0).abs() / q0.abs());
    }

    ConstantsDriftReport {
        steps,
        max_rel_e,
        max_rel_lz,
        max_rel_q,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use bh_physics::config::{B_CRIT, PHOTON_SPHERE};
    use bh_physics::gravity::{trace_photon_ray, RayTraceOpts};
    use bh_physics::kerr::{photon_sphere_r_pro, photon_sphere_r_retro};

    #[test]
    fn rk4_fourth_order_convergence_on_null_geodesic() {
        let rep = photon_convergence_study();
        println!(
            "R4.2 convergence: coarse={:.3e} mid={:.3e} fine={:.3e} order1={:.3} order2={:.3}",
            rep.err_coarse, rep.err_mid, rep.err_fine, rep.order_1, rep.order_2
        );
        assert!(
            rep.order_1 > 3.8 && rep.order_1 < 4.3,
            "orden_1 RK4 inesperado: {:.3} (errs: {:.3e} -> {:.3e})",
            rep.order_1,
            rep.err_coarse,
            rep.err_mid
        );
        assert!(
            rep.order_2 > 3.8 && rep.order_2 < 4.3,
            "orden_2 RK4 inesperado: {:.3} (errs: {:.3e} -> {:.3e})",
            rep.order_2,
            rep.err_mid,
            rep.err_fine
        );
    }

    #[test]
    fn kerr_null_condition_and_constants_drift_are_bounded() {
        for a_star in [0.0, 0.5, 0.9, 0.99] {
            let rep = kerr_null_condition_drift(a_star, 7.0, 20.0, 0.01, 4000);
            println!(
                "R4.2 null_drift a*={:.2}: max_C={:.3e} min_r={:.4} steps={}",
                a_star, rep.max_abs_null_residual, rep.min_r, rep.steps
            );
            assert!(
                rep.max_abs_null_residual < 1e-8,
                "a*={a_star}: deriva condición nula {:.3e} > 1e-8",
                rep.max_abs_null_residual
            );
        }

        let orb = inclined_orbit_constants_drift(1e-3, 2000);
        println!(
            "R4.2 orbit_drift (i=pi/4, 2000 steps): dE={:.3e} dLz={:.3e} dQ={:.3e}",
            orb.max_rel_e, orb.max_rel_lz, orb.max_rel_q
        );
        assert!(orb.max_rel_e < 1e-10, "deriva E={:.3e}", orb.max_rel_e);
        assert!(orb.max_rel_lz < 1e-10, "deriva Lz={:.3e}", orb.max_rel_lz);
        assert!(orb.max_rel_q < 1e-10, "deriva Q={:.3e}", orb.max_rel_q);
    }

    #[test]
    fn critical_boundaries_bcrit_rph_and_rplus() {
        let opts = RayTraceOpts {
            dt: 0.005,
            max_steps: 400_000,
            ..RayTraceOpts::default()
        };
        let (p_in, d_in) = ray_from_b(15.0, B_CRIT * (1.0 - 1e-5));
        let r_in = trace_photon_ray(p_in, d_in, M, opts).unwrap();
        assert!(r_in.captured && !r_in.escaped);

        let (p_out, d_out) = ray_from_b(15.0, B_CRIT * (1.0 + 1e-5));
        let r_out = trace_photon_ray(p_out, d_out, M, opts).unwrap();
        assert!(r_out.escaped && !r_out.captured);
        assert!(
            (r_out.min_r - PHOTON_SPHERE).abs() < 0.05,
            "rayo rasante debe acercarse a r_ph=3M, min_r={}",
            r_out.min_r
        );

        // Ordenamiento estricto r_+ < r_ph_pro < r_ph_retro para todo a* > 0.
        for a_star in [0.1, 0.5, 0.9, 0.998] {
            let rp = kerr_horizon_r(a_star, M).unwrap();
            let rph_pro = photon_sphere_r_pro(a_star, M).unwrap();
            let rph_retro = photon_sphere_r_retro(a_star, M).unwrap();
            assert!(rp < rph_pro && rph_pro < rph_retro);
        }
    }
}
