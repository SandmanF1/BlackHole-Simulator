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
}
