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

//! Núcleo analítico Kerr en Boyer–Lindquist (plano ecuatorial) — port exacto de `src/physics/kerr.js`.
//!
//! Unidades geométricas `G = c = 1`, `a* ∈ [0, KERR_A_STAR_MAX]`, `a = a*·M`.
//! En `a* = 0` reduce a Schwarzschild (`r_h = 2M`, `r_ph = 3M`, `ISCO = 6M`, `ω = 0`).

use core::f64::consts::PI;

use crate::checks::{assert_positive_m, PhysicsError, PhysicsResult};
use crate::config::{KERR_A_STAR_MAX, NT_FLUX_SIMPSON_N};

fn assert_a_star(a_star: f64) -> PhysicsResult<f64> {
    if !(a_star.is_finite() && (0.0..=KERR_A_STAR_MAX).contains(&a_star)) {
        return Err(PhysicsError::new(format!(
            "a* debe ser finito en [0, {KERR_A_STAR_MAX}], recibido: {a_star}"
        )));
    }
    Ok(a_star)
}

fn assert_positive_r(r: f64) -> PhysicsResult<f64> {
    if !(r.is_finite() && r > 0.0) {
        return Err(PhysicsError::new(format!(
            "r debe ser finito y > 0, recibido: {r}"
        )));
    }
    Ok(r)
}

/// `a = a* · M` (parámetro de giro geométrico).
pub fn a_of(a_star: f64, m: f64) -> PhysicsResult<f64> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    Ok(a_star * m)
}

/// Horizonte exterior: `r_h = M + sqrt(M² - a²)`. Para `a* = 0`, exacto `2M`.
pub fn horizon_r(a_star: f64, m: f64) -> PhysicsResult<f64> {
    let a = a_of(a_star, m)?;
    Ok(m + (m * m - a * a).sqrt())
}

/// Esfera de fotones ecuatorial prograda: `r = 2M (1 + cos((2/3) arccos(-a*)))`.
pub fn photon_sphere_r_pro(a_star: f64, m: f64) -> PhysicsResult<f64> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    Ok(2.0 * m * (1.0 + ((2.0 / 3.0) * (-a_star).acos()).cos()))
}

/// Esfera de fotones ecuatorial retrógrada: `r = 2M (1 + cos((2/3) arccos(+a*)))`.
pub fn photon_sphere_r_retro(a_star: f64, m: f64) -> PhysicsResult<f64> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    Ok(2.0 * m * (1.0 + ((2.0 / 3.0) * a_star.acos()).cos()))
}

fn bardeen_z(a_star: f64, m: f64) -> PhysicsResult<(f64, f64)> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    let s2 = a_star * a_star;
    let z1 = 1.0 + (1.0 - s2).cbrt() * ((1.0 + a_star).cbrt() + (1.0 - a_star).cbrt());
    let z2 = (z1 * z1 + 3.0 * s2).sqrt();
    Ok((z1, z2))
}

/// ISCO progrado (Bardeen 1972). `a* = 0 => 6M`.
pub fn isco_pro(a_star: f64, m: f64) -> PhysicsResult<f64> {
    let (z1, z2) = bardeen_z(a_star, m)?;
    Ok(m * (3.0 + z2 - ((3.0 - z1) * (3.0 + z1 + 2.0 * z2)).sqrt()))
}

/// ISCO retrógrado (Bardeen 1972). `a* = 0 => 6M`.
pub fn isco_retro(a_star: f64, m: f64) -> PhysicsResult<f64> {
    let (z1, z2) = bardeen_z(a_star, m)?;
    Ok(m * (3.0 + z2 + ((3.0 - z1) * (3.0 + z1 + 2.0 * z2)).sqrt()))
}

/// Ergosfera: `r_E = M + sqrt(M² - a² cos²θ)`.
pub fn ergosphere_r(a_star: f64, m: f64, cos_theta: f64) -> PhysicsResult<f64> {
    let a = a_of(a_star, m)?;
    if !(cos_theta.is_finite() && (-1.0..=1.0).contains(&cos_theta)) {
        return Err(PhysicsError::new(format!(
            "cosTheta debe ser finito en [-1, 1], recibido: {cos_theta}"
        )));
    }
    Ok(m + (m * m - a * a * cos_theta * cos_theta).sqrt())
}

/// Velocidad de arrastre de marcos en el ecuador: `ω = 2Ma / (r³ + a²r + 2Ma²)`.
pub fn frame_drag_omega(r: f64, a_star: f64, m: f64) -> PhysicsResult<f64> {
    let a = a_of(a_star, m)?;
    assert_positive_r(r)?;
    Ok(2.0 * m * a / (r * r * r + a * a * r + 2.0 * m * a * a))
}

/// Frecuencia kepleriana de Kerr (prograda, ecuador): `Ω = √M / (r^(3/2) + a√M)`.
pub fn disk_omega_kerr(r: f64, a_star: f64, m: f64) -> PhysicsResult<f64> {
    let a = a_of(a_star, m)?;
    assert_positive_r(r)?;
    Ok(m.sqrt() / (r * r.sqrt() + a * m.sqrt()))
}

#[inline]
fn disk_radial_factor(x: f64, a_star: f64) -> f64 {
    let xh = x.sqrt();
    x * xh - 3.0 * xh + 2.0 * a_star
}

/// `u^t = dt/dτ` de la órbita circular ecuatorial prograda de Kerr.
pub fn disk_utau_kerr(r: f64, a_star: f64, m: f64) -> PhysicsResult<f64> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    assert_positive_r(r)?;
    let x = r / m;
    let d = disk_radial_factor(x, a_star);
    if !d.is_finite() || d <= 0.0 {
        return Err(PhysicsError::new(format!(
            "diskUtauKerr: D ≤ 0 en r={r} (a*={a_star}) — órbita circular sin interpretación"
        )));
    }
    let xh = x.sqrt();
    Ok((x * xh + a_star) / (xh * xh.sqrt() * d.sqrt()))
}

/// Factor relativista completo del emisor hacia observador estático en el infinito.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn disk_g_factor_kerr(r: f64, a_star: f64, m: f64, b: f64) -> PhysicsResult<f64> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    assert_positive_r(r)?;
    if !b.is_finite() {
        return Err(PhysicsError::new(format!(
            "b debe ser finito, recibido: {b}"
        )));
    }
    let x = r / m;
    let d = disk_radial_factor(x, a_star);
    if !d.is_finite() || d <= 0.0 {
        return Err(PhysicsError::new(format!(
            "diskGFactorKerr: D ≤ 0 en r={r} (a*={a_star}) — órbita circular sin interpretación"
        )));
    }
    let xh = x.sqrt();
    Ok((xh * xh.sqrt() * d.sqrt()) / (x * xh + a_star - b / m))
}

#[inline]
fn nt_k(x: f64, a_star: f64) -> f64 {
    let xh = x.sqrt();
    let c = disk_radial_factor(x, a_star) / (x * xh);
    let fc = 1.0 - 2.0 * a_star / (x * xh) + (a_star * a_star) / (x * x);
    let g = 1.0 - 2.0 / x + a_star / (x * xh);
    let cs = c.sqrt();
    g / cs - (xh * fc / cs) / (x * xh + a_star)
}

#[inline]
fn nt_d_lambda(x: f64, a_star: f64) -> f64 {
    let xh = x.sqrt();
    let x2 = x * x;
    let x52 = x2 * xh;
    let c = disk_radial_factor(x, a_star) / (x * xh);
    let fc = 1.0 - 2.0 * a_star / (x * xh) + (a_star * a_star) / x2;
    let fc_p = 3.0 * a_star / x52 - 2.0 * (a_star * a_star) / (x2 * x);
    let c_p = 3.0 / x2 - 3.0 * a_star / x52;
    let cs = c.sqrt();
    fc / (2.0 * xh * cs) + (xh * fc_p) / cs - (xh * fc * c_p) / (2.0 * c * cs)
}

/// Energía específica `E_ISCO` y momento angular específico `L_ISCO` de la órbita circular prógrada en el ISCO.
pub fn isco_energy_angmom(a_star: f64, m: f64) -> PhysicsResult<(f64, f64)> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    let x = isco_pro(a_star, m)? / m;
    let xh = x.sqrt();
    let d = disk_radial_factor(x, a_star);
    if !d.is_finite() || d <= 0.0 {
        return Err(PhysicsError::new(format!(
            "isco_energy_angmom: D <= 0 en x_ISCO={x} (a*={a_star})"
        )));
    }
    let denom = xh * xh.sqrt() * d.sqrt();
    let e_isco = (x * xh - 2.0 * xh + a_star) / denom;
    let l_isco = m * (x * x - 2.0 * a_star * xh + a_star * a_star) / denom;
    Ok((e_isco, l_isco))
}

/// Cuadri-velocidad contravariante ecuatorial `u^μ = [u^t, u^r, 0, u^φ]` del gas del disco en Kerr:
/// - Para `r >= r_ISCO`: órbita circular prógrada exacta (`u^r = 0`).
/// - Para `r_+ < r < r_ISCO`: caída geodésica balística exacta de Cunningham (1975) conservando `(E_ISCO, L_ISCO)` con `u^r < 0`.
pub fn disk_four_velocity_kerr(r: f64, a_star: f64, m: f64) -> PhysicsResult<[f64; 4]> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    assert_positive_r(r)?;
    let r_h = horizon_r(a_star, m)?;
    if r <= r_h {
        return Err(PhysicsError::new(format!(
            "disk_four_velocity_kerr: r={r} debe ser > r_+={r_h}"
        )));
    }
    let r_ms = isco_pro(a_star, m)?;
    if r >= r_ms {
        let x = r / m;
        let xh = x.sqrt();
        let d = disk_radial_factor(x, a_star);
        if !d.is_finite() || d <= 0.0 {
            return Err(PhysicsError::new(format!(
                "disk_four_velocity_kerr: D <= 0 en r={r}"
            )));
        }
        let denom = xh * xh.sqrt() * d.sqrt();
        let u_t = (x * xh + a_star) / denom;
        let u_phi = 1.0 / (m * denom);
        Ok([u_t, 0.0, 0.0, u_phi])
    } else {
        let (e_ms, l_ms) = isco_energy_angmom(a_star, m)?;
        let a = a_star * m;
        let r2 = r * r;
        let a2 = a * a;
        let delta = r2 - 2.0 * m * r + a2;
        let p = (r2 + a2) * e_ms - a * l_ms;
        let l_minus_ae = l_ms - a * e_ms;
        let u_t = ((r2 + a2) * p / delta + a * l_minus_ae) / r2;
        let u_phi = (a * p / delta + l_minus_ae) / r2;
        let ur2 = (p * p - delta * (r2 + l_minus_ae * l_minus_ae)) / (r2 * r2);
        let u_r = -ur2.max(0.0).sqrt();
        Ok([u_t, u_r, 0.0, u_phi])
    }
}

/// Factor de corrimiento covariante exacto `g = (-k_μ u_obs^μ) / (-k_μ u_em^μ)` en el plano ecuatorial de Kerr,
/// incluyendo el término radial `k_r u^r` en la *plunging region* (`r_+ < r < r_ISCO`).
/// `r_dot_back` es `dr/dλ̃` del rayo trazado hacia atrás desde el observador (con `E = 1`, `L_z = lambda`).
pub fn covariant_disk_g_kerr(
    r: f64,
    a_star: f64,
    m: f64,
    lambda: f64,
    r_dot_back: f64,
) -> PhysicsResult<f64> {
    let u = disk_four_velocity_kerr(r, a_star, m)?;
    let a = a_star * m;
    let delta = r * r - 2.0 * m * r + a * a;
    if delta <= 0.0 {
        return Err(PhysicsError::new(format!(
            "covariant_disk_g_kerr: Δ <= 0 en r={r}"
        )));
    }
    // Fotón físico hacia el observador: k_t = -1, k_φ = λ, k_r = -r_dot_back / Δ
    // => -k_μ u^μ = u^t - λ u^φ + (r_dot_back / Δ) u^r
    let denom = u[0] - lambda * u[3] + (r_dot_back / delta) * u[1];
    if !denom.is_finite() || denom <= 1e-9 {
        return Err(PhysicsError::new(format!(
            "covariant_disk_g_kerr: denominador no positivo ({denom}) en r={r}"
        )));
    }
    Ok(1.0 / denom)
}

/// Flujo radial Novikov–Thorne / Page–Thorne (`Ṁ₀ = 1`, `G = c = 1`, Simpson compuesto `NT_FLUX_SIMPSON_N`).
pub fn nt_flux_kerr(r: f64, a_star: f64, m: f64) -> PhysicsResult<f64> {
    assert_a_star(a_star)?;
    assert_positive_m(m)?;
    assert_positive_r(r)?;
    let x = r / m;
    let x_ms = isco_pro(a_star, m)? / m;
    if x < x_ms {
        return Err(PhysicsError::new(format!(
            "ntFluxKerr: r={r} < ISCO (a*={a_star}) — región de plunging sin disco NT"
        )));
    }
    let k = nt_k(x, a_star);
    if !k.is_finite() || k <= 0.0 {
        return Err(PhysicsError::new(format!(
            "ntFluxKerr: K ≤ 0 en x={x} (a*={a_star}) — órbita circular sin interpretación"
        )));
    }
    let n = NT_FLUX_SIMPSON_N;
    let h = (x - x_ms) / (n as f64);
    let mut acc = nt_k(x_ms, a_star) * nt_d_lambda(x_ms, a_star);
    for i in 1..n {
        let xi = x_ms + (i as f64) * h;
        let w = if (i & 1) == 1 { 4.0 } else { 2.0 };
        acc += w * nt_k(xi, a_star) * nt_d_lambda(xi, a_star);
    }
    acc += nt_k(x, a_star) * nt_d_lambda(x, a_star);
    let integral = (h / 3.0) * acc;
    let xh = x.sqrt();
    let om_inv = x * xh + a_star;
    let d_om_dx = -1.5 * xh / (om_inv * om_inv);
    let flux = -(d_om_dx * integral) / (4.0 * PI * x * k * k) / (m * m);
    Ok(if flux == 0.0 { 0.0 } else { flux })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{ISCO, M, PHOTON_SPHERE, RS};

    #[test]
    fn schwarzschild_limit_is_exact() {
        assert_eq!(horizon_r(0.0, M).unwrap(), RS);
        assert!((photon_sphere_r_pro(0.0, M).unwrap() - PHOTON_SPHERE).abs() < 1e-14);
        assert!((photon_sphere_r_retro(0.0, M).unwrap() - PHOTON_SPHERE).abs() < 1e-14);
        assert_eq!(isco_pro(0.0, M).unwrap(), ISCO);
        assert_eq!(isco_retro(0.0, M).unwrap(), ISCO);
        assert_eq!(frame_drag_omega(10.0, 0.0, M).unwrap(), 0.0);
        assert_eq!(ergosphere_r(0.9, M, 0.0).unwrap(), RS);
    }

    #[test]
    fn kerr_monotonicity_and_zero_torque_nt_flux() {
        assert!(horizon_r(0.9, M).unwrap() < horizon_r(0.5, M).unwrap());
        assert!(isco_pro(0.9, M).unwrap() < isco_pro(0.5, M).unwrap());
        assert!(isco_retro(0.9, M).unwrap() > isco_retro(0.5, M).unwrap());

        let r_ms = isco_pro(0.5, M).unwrap();
        assert_eq!(nt_flux_kerr(r_ms, 0.5, M).unwrap(), 0.0);
        assert!(nt_flux_kerr(r_ms * 1.5, 0.5, M).unwrap() > 0.0);
        assert!(nt_flux_kerr(r_ms - 1e-3, 0.5, M).is_err());

        // Dominios inválidos
        assert!(horizon_r(-0.1, M).is_err());
        assert!(horizon_r(1.0, M).is_err());
        assert!(ergosphere_r(0.5, M, 1.5).is_err());
    }

    #[test]
    fn cunningham_plunging_conserves_norm_and_continuity() {
        use crate::kerr3d::kerr_metric_bl;
        for &a_star in &[0.0_f64, 0.5, 0.9, 0.98] {
            let r_h = horizon_r(a_star, M).unwrap();
            let r_ms = isco_pro(a_star, M).unwrap();
            let a = a_star * M;

            // Continuidad exacta en r = r_ISCO
            let u_out = disk_four_velocity_kerr(r_ms, a_star, M).unwrap();
            let u_in = disk_four_velocity_kerr(r_ms - 1e-6, a_star, M).unwrap();
            assert!((u_out[0] - u_in[0]).abs() < 1e-3, "u^t discontinuo en ISCO para a*={a_star}");
            assert!((u_out[3] - u_in[3]).abs() < 1e-3, "u^φ discontinuo en ISCO para a*={a_star}");
            assert!(u_in[1] <= 0.0, "u^r debe ser <= 0 en plunging region");

            // Normalización u_μ u^μ = -1 a precisión de máquina en toda la región de caída y disco
            for &frac in &[0.15, 0.5, 0.85, 1.0, 1.5, 3.0] {
                let r = if frac < 1.0 {
                    r_h + frac * (r_ms - r_h)
                } else {
                    r_ms * frac
                };
                let u = disk_four_velocity_kerr(r, a_star, M).unwrap();
                let g_met = kerr_metric_bl(r, core::f64::consts::FRAC_PI_2, a, M);
                let norm = g_met.g_tt * u[0] * u[0]
                    + 2.0 * g_met.g_tphi * u[0] * u[3]
                    + g_met.g_rr * u[1] * u[1]
                    + g_met.g_phiphi * u[3] * u[3];
                assert!(
                    (norm + 1.0).abs() < 1e-11,
                    "u_μ u^μ = {norm} != -1 en a*={a_star}, r={r:.4}"
                );
                let g_fac = covariant_disk_g_kerr(r, a_star, M, 0.0, -r * r * 0.5).unwrap();
                assert!(
                    g_fac.is_finite() && g_fac > 0.0 && g_fac < 5.0,
                    "g inválido ({g_fac}) en a*={a_star}, r={r:.4}"
                );
            }
        }
    }
}
