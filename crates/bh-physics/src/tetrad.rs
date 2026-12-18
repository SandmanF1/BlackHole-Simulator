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

//! Marco / tétrada ortonormal completa del observador relativista y nave (R5.3):
//! - Observador ZAMO (Zero-Angular-Momentum Observer) exacto en Kerr Boyer–Lindquist.
//! - Boost de Lorentz a marco comóvil con 3-velocidad local $\mathbf{v}_{\text{loc}}$ ($|\mathbf{v}_{\text{loc}}| < 1$):
//!   aberración relativista y factor Doppler exacto $g = (k_\mu u^\mu_{\text{obs}}) / (k_\nu u^\nu_{\text{em}})$.
//! - Tensor de marea (ecuación de desviación geodésica $D^2 \xi^a / d\tau^2 = -R^a{}_{0b0} \xi^b$).
//!
//! 100% puro `f64` y `wasm32`-safe.

use crate::checks::{assert_positive_m, PhysicsError, PhysicsResult};
use crate::kerr::{a_of, horizon_r};
use crate::kerr3d::kerr_metric_bl;
use crate::vec::{v_dot, v_len, Vec3};

/// Tétrada ortonormal ZAMO en coordenadas de Boyer–Lindquist $(t, r, \theta, \phi)$.
/// Cada vector $e_{(a)}^\mu$ satisface $g_{\mu\nu} e_{(a)}^\mu e_{(b)}^\nu = \eta_{ab} = \mathrm{diag}(-1, 1, 1, 1)$.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ZamoTetrad {
    pub lapse: f64,
    pub omega: f64,
    pub e_t: [f64; 4],
    pub e_r: [f64; 4],
    pub e_theta: [f64; 4],
    pub e_phi: [f64; 4],
}

/// Construye la tétrada ortonormal ZAMO exacta en Kerr Boyer–Lindquist en $(r, \theta)$.
pub fn zamo_tetrad(r: f64, theta: f64, a_star: f64, m: f64) -> PhysicsResult<ZamoTetrad> {
    assert_positive_m(m)?;
    let a = a_of(a_star, m)?;
    let r_h = horizon_r(a_star, m)?;
    if !r.is_finite() || r <= r_h {
        return Err(PhysicsError::new(format!(
            "zamo_tetrad: r debe ser > r_+ = {r_h}, recibido {r}"
        )));
    }
    if !theta.is_finite() || theta <= 1e-6 || theta >= core::f64::consts::PI - 1e-6 {
        return Err(PhysicsError::new(format!(
            "zamo_tetrad: theta fuera de (0, π): {theta}"
        )));
    }

    let r2 = r * r;
    let a2 = a * a;
    let sin_t = theta.sin();
    let cos_t = theta.cos();
    let sin2 = sin_t * sin_t;
    let sigma = r2 + a2 * cos_t * cos_t;
    let delta = r2 - 2.0 * m * r + a2;
    let big_a = (r2 + a2) * (r2 + a2) - a2 * delta * sin2;

    let lapse = (sigma * delta / big_a).sqrt();
    let omega = (2.0 * m * a * r) / big_a;

    let e_t = [1.0 / lapse, 0.0, 0.0, omega / lapse];
    let e_r = [0.0, (delta / sigma).sqrt(), 0.0, 0.0];
    let e_theta = [0.0, 0.0, 1.0 / sigma.sqrt(), 0.0];
    let e_phi = [0.0, 0.0, 0.0, (sigma / big_a).sqrt() / sin_t];

    Ok(ZamoTetrad {
        lapse,
        omega,
        e_t,
        e_r,
        e_theta,
        e_phi,
    })
}

/// Producto interno con la métrica de Kerr $g_{\mu\nu} u^\mu v^\nu$.
pub fn metric_inner(u: [f64; 4], v: [f64; 4], r: f64, theta: f64, a: f64, m: f64) -> f64 {
    let g = kerr_metric_bl(r, theta, a, m);
    g.g_tt * u[0] * v[0]
        + g.g_tphi * (u[0] * v[3] + u[3] * v[0])
        + g.g_rr * u[1] * v[1]
        + g.g_thth * u[2] * v[2]
        + g.g_phiphi * u[3] * v[3]
}

/// 4-velocidad en coordenadas BL de un observador con 3-velocidad local $\mathbf{v}_{\text{loc}} = (v_{\hat r}, v_{\hat\theta}, v_{\hat\phi})$
/// medida en el marco ZAMO ($|\mathbf{v}_{\text{loc}}| < 1$).
pub fn observer_four_velocity(tetrad: &ZamoTetrad, v_loc: Vec3) -> PhysicsResult<[f64; 4]> {
    let v2 = v_dot(v_loc, v_loc);
    if !v2.is_finite() || v2 >= 1.0 {
        return Err(PhysicsError::new(format!(
            "observer_four_velocity: |v_loc|² = {v2} debe ser < 1"
        )));
    }
    let gamma = 1.0 / (1.0 - v2).sqrt();
    let mut u = [0.0; 4];
    for mu in 0..4 {
        u[mu] = gamma
            * (tetrad.e_t[mu]
                + v_loc[0] * tetrad.e_r[mu]
                + v_loc[1] * tetrad.e_theta[mu]
                + v_loc[2] * tetrad.e_phi[mu]);
    }
    Ok(u)
}

/// Aberración relativista y factor Doppler de un fotón con dirección unitaria $\hat{\mathbf{n}}$
/// en el marco ZAMO visto por un observador con 3-velocidad $\mathbf{v}_{\text{loc}}$.
/// Devuelve `(aberrated_dir, doppler_factor)` donde `doppler_factor = ν_obs / ν_zamo = γ (1 - v · n̂)`.
pub fn relativistic_aberration_and_doppler(
    dir_zamo: Vec3,
    v_loc: Vec3,
) -> PhysicsResult<(Vec3, f64)> {
    let v2 = v_dot(v_loc, v_loc);
    if !v2.is_finite() || v2 >= 1.0 {
        return Err(PhysicsError::new(format!(
            "aberration: |v_loc|² = {v2} debe ser < 1"
        )));
    }
    let n_len = v_len(dir_zamo);
    if !n_len.is_finite() || n_len <= 0.0 {
        return Err(PhysicsError::new("aberration: dirección nula"));
    }
    let n = [dir_zamo[0] / n_len, dir_zamo[1] / n_len, dir_zamo[2] / n_len];
    let gamma = 1.0 / (1.0 - v2).sqrt();
    let vn = v_dot(v_loc, n);
    let doppler = gamma * (1.0 - vn);
    let denom = gamma * (1.0 - vn);
    let k = if v2 > 1e-18 {
        ((gamma - 1.0) / v2) * vn - gamma
    } else {
        -1.0
    };
    let n_prime = [
        (n[0] + k * v_loc[0]) / denom,
        (n[1] + k * v_loc[1]) / denom,
        (n[2] + k * v_loc[2]) / denom,
    ];
    Ok((n_prime, doppler))
}

/// Tensor de marea en marco ortonormal de caída libre (ecuación de desviación geodésica
/// $D^2 \xi^a / d\tau^2 = -K^a{}_b \xi^b$, donde $K_{ab} = R_{a0b0}$).
/// En vacío (Schwarzschild/Kerr) es simétrico y de traza nula ($\mathrm{Tr}(K) = 0$):
/// radial de estiramiento $-2M/r^3$ y transversales de compresión $+M/r^3$.
pub fn tidal_tensor_eigenvalues(r: f64, m: f64) -> PhysicsResult<[f64; 3]> {
    assert_positive_m(m)?;
    if !r.is_finite() || r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "tidal_tensor: r debe ser finito y > 0, recibido {r}"
        )));
    }
    let r3 = r * r * r;
    Ok([-2.0 * m / r3, m / r3, m / r3])
}

/// Aceleración de desviación geodésica $a_{\text{tidal}} = -K \cdot \xi$ sobre un vector de separación $\xi$.
pub fn geodesic_deviation_accel(xi: Vec3, r: f64, m: f64) -> PhysicsResult<Vec3> {
    let eig = tidal_tensor_eigenvalues(r, m)?;
    Ok([-eig[0] * xi[0], -eig[1] * xi[1], -eig[2] * xi[2]])
}

#[cfg(test)]
// Hecho por Favián M. Ramírez E. - 201810309
mod tests {
    use super::*;
    use crate::config::M;

    #[test]
    fn zamo_tetrad_is_orthonormal_to_machine_precision() {
        for a_star in [0.0, 0.5, 0.95] {
            let a = a_of(a_star, M).unwrap();
            let r = 8.0 * M;
            let th = 1.1;
            let z = zamo_tetrad(r, th, a_star, M).unwrap();
            let basis = [z.e_t, z.e_r, z.e_theta, z.e_phi];
            let eta = [-1.0, 1.0, 1.0, 1.0];
            for i in 0..4 {
                for j in 0..4 {
                    let ip = metric_inner(basis[i], basis[j], r, th, a, M);
                    let expected = if i == j { eta[i] } else { 0.0 };
                    assert!(
                        (ip - expected).abs() < 1e-13,
                        "a*={a_star} ({i},{j}): g(e_i,e_j)={ip} != {expected}"
                    );
                }
            }
            // 4-velocidad comóvil con v_loc=(0.2, -0.1, 0.4) satisface g(u, u) = -1.
            let u = observer_four_velocity(&z, [0.2, -0.1, 0.4]).unwrap();
            let u_norm = metric_inner(u, u, r, th, a, M);
            assert!((u_norm + 1.0).abs() < 1e-13, "g(u,u)={u_norm}");
        }
    }

    #[test]
    fn aberration_preserves_unit_norm_and_tidal_tensor_is_traceless() {
        let (dir_p, doppler) =
            relativistic_aberration_and_doppler([0.6, 0.8, 0.0], [0.5, 0.0, 0.0]).unwrap();
        assert!((v_len(dir_p) - 1.0).abs() < 1e-13);
        assert!(doppler > 0.0 && doppler.is_finite());

        let eig = tidal_tensor_eigenvalues(10.0, M).unwrap();
        assert!((eig[0] + eig[1] + eig[2]).abs() < 1e-15);
        assert!(eig[0] < 0.0 && eig[1] > 0.0 && eig[2] > 0.0);
    }
}
