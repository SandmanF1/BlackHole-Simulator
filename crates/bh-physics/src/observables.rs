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

//! Observables gravitacionales en Schwarzschild (port exacto de `src/physics/observables.js`).
//!
//! Módulo puro (`G = c = 1`): redshift, dilatación estática, mareas y dominios orbitales.

use crate::checks::{assert_finite, assert_positive_m, PhysicsError, PhysicsResult};
use crate::config::{HUD_Z_CLAMP, TIDAL_DESTROY_R, TIDAL_WARN_R};

fn assert_radius(r: f64, name: &str) -> PhysicsResult<f64> {
    assert_finite(r, name)?;
    if r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "{name} debe ser finito y > 0, recibido: {r}"
        )));
    }
    Ok(r)
}

// Hecho por Favián M. Ramírez E. - 201810309
fn assert_non_negative_radius(r: f64, name: &str) -> PhysicsResult<f64> {
    assert_finite(r, name)?;
    if r < 0.0 {
        return Err(PhysicsError::new(format!(
            "{name} no puede ser negativa, recibido: {r}"
        )));
    }
    Ok(r)
}

fn assert_circular_domain(r: f64, m: f64, name: &str) -> PhysicsResult<()> {
    assert_positive_m(m)?;
    assert_radius(r, name)?;
    if r <= 3.0 * m {
        return Err(PhysicsError::new(format!(
            "{name}: órbitas circulares exigen r > 3M = {} (esfera de fotones), recibido r = {r}",
            3.0 * m
        )));
    }
    Ok(())
}

/// Redshift gravitacional `z = 1/√(1 - r_s/r) - 1`, clampeado a `HUD_Z_CLAMP`.
pub fn grav_redshift(r: f64, m: f64) -> PhysicsResult<f64> {
    assert_radius(r, "r")?;
    assert_positive_m(m)?;
    let rs = 2.0 * m;
    if r <= rs {
        return Ok(HUD_Z_CLAMP);
    }
    let z = 1.0 / (1.0 - rs / r).sqrt() - 1.0;
    Ok(z.min(HUD_Z_CLAMP))
}

/// Dilatación temporal estática `dτ/dt = √(1 - r_s/r)` (dominio `r ≥ r_s`).
pub fn time_dilation(r: f64, m: f64) -> PhysicsResult<f64> {
    assert_radius(r, "r")?;
    assert_positive_m(m)?;
    let rs = 2.0 * m;
    if r < rs {
        return Err(PhysicsError::new(format!(
            "timeDilation: dominio estático exige r ≥ r_s = {rs}, recibido r = {r}"
        )));
    }
    Ok((1.0 - rs / r).sqrt())
}

/// Magnitud de marea (gradiente de espaguetización): `2M / r³`.
pub fn tidal_magnitude(r: f64, m: f64) -> PhysicsResult<f64> {
    assert_radius(r, "r")?;
    assert_positive_m(m)?;
    Ok((2.0 * m) / (r * r * r))
}

/// Opciones de umbrales de marea para `tidal_warning`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TidalOpts {
    pub warn_r: f64,
    pub destroy_r: f64,
}

impl Default for TidalOpts {
    fn default() -> Self {
        Self {
            warn_r: TIDAL_WARN_R,
            destroy_r: TIDAL_DESTROY_R,
        }
    }
}

/// Warning progresivo de marea en `[0, 1]`, lineal en `tidal_magnitude` entre `destroy_r` y `warn_r`.
pub fn tidal_warning(r: f64, m: f64, opts: TidalOpts) -> PhysicsResult<f64> {
    assert_non_negative_radius(r, "r")?;
    assert_positive_m(m)?;
    if !opts.warn_r.is_finite() || opts.warn_r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "warnR debe ser finito y > 0, recibido: {}",
            opts.warn_r
        )));
    }
    if !opts.destroy_r.is_finite() || opts.destroy_r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "destroyR debe ser finito y > 0, recibido: {}",
            opts.destroy_r
        )));
    }
    if opts.destroy_r >= opts.warn_r {
        return Err(PhysicsError::new(format!(
            "umbrales de marea exigen destroyR < warnR, recibido destroyR = {}, warnR = {}",
            opts.destroy_r, opts.warn_r
        )));
    }
    if r >= opts.warn_r {
        return Ok(0.0);
    }
    if r <= opts.destroy_r {
        return Ok(1.0);
    }
    let t_warn = tidal_magnitude(opts.warn_r, m)?;
    let t_dest = tidal_magnitude(opts.destroy_r, m)?;
    Ok((tidal_magnitude(r, m)? - t_warn) / (t_dest - t_warn))
}

pub fn is_inside_horizon(r: f64, m: f64) -> PhysicsResult<bool> {
    assert_non_negative_radius(r, "r")?;
    assert_positive_m(m)?;
    Ok(r < 2.0 * m)
}

pub fn is_inside_photon_sphere(r: f64, m: f64) -> PhysicsResult<bool> {
    assert_non_negative_radius(r, "r")?;
    assert_positive_m(m)?;
    Ok(r < 3.0 * m)
}

/// Velocidad de escape local medida por observador estático: `v_esc = √(r_s/r)`.
pub fn escape_speed_local(r: f64, m: f64) -> PhysicsResult<f64> {
    assert_radius(r, "r")?;
    assert_positive_m(m)?;
    Ok(((2.0 * m) / r).sqrt())
}

/// Momento angular específico de órbita circular: `L_circ = √(M r² / (r - 3M))`.
pub fn circ_ang_mom(r: f64, m: f64) -> PhysicsResult<f64> {
    assert_circular_domain(r, m, "r")?;
    Ok(((m * r * r) / (r - 3.0 * m)).sqrt())
}

/// Energía específica de órbita circular: `Ẽ_circ = (r - 2M) / √(r (r - 3M))`.
pub fn circ_energy(r: f64, m: f64) -> PhysicsResult<f64> {
    assert_circular_domain(r, m, "r")?;
    Ok((r - 2.0 * m) / (r * (r - 3.0 * m)).sqrt())
}

/// Velocidad local medida por observador estático en `r` dada `Ẽ`: `v_loc = √(1 - f/Ẽ²)`.
pub fn local_speed(e: f64, r: f64, m: f64) -> PhysicsResult<f64> {
    assert_radius(r, "r")?;
    assert_positive_m(m)?;
    if !e.is_finite() || e <= 0.0 {
        return Err(PhysicsError::new(format!(
            "localSpeed: Ẽ debe ser finito > 0, recibido: {e}"
        )));
    }
    if r <= 2.0 * m {
        return Err(PhysicsError::new(format!(
            "localSpeed: observador estático exige r > r_s = {}, recibido r = {r}",
            2.0 * m
        )));
    }
    let f = 1.0 - (2.0 * m) / r;
    let e2 = e * e;
    if e2 <= f {
        return Err(PhysicsError::new(format!(
            "localSpeed: Ẽ² ≤ f (trayectoria evanescente en r), recibido Ẽ = {e}, f = {f}"
        )));
    }
    Ok((1.0 - f / e2).sqrt())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{ISCO, M, RS};

    #[test]
    fn physical_anchors_and_domains() {
        assert_eq!(grav_redshift(RS, M).unwrap(), HUD_Z_CLAMP);
        assert!(grav_redshift(10.0, M).unwrap() > 0.0);
        assert_eq!(time_dilation(RS, M).unwrap(), 0.0);
        assert!(time_dilation(RS - 1e-6, M).is_err());

        // Anclas circulares: E(4M) = 1, E(6M) = sqrt(8/9), L(6M) = 2*sqrt(3)*M
        assert!((circ_energy(4.0 * M, M).unwrap() - 1.0).abs() < 1e-14);
        assert!((circ_energy(ISCO, M).unwrap() - (8.0_f64 / 9.0).sqrt()).abs() < 1e-14);
        assert!((circ_ang_mom(ISCO, M).unwrap() - 2.0 * 3.0_f64.sqrt() * M).abs() < 1e-14);

        assert_eq!(tidal_warning(100.0, M, TidalOpts::default()).unwrap(), 0.0);
        assert_eq!(tidal_warning(RS, M, TidalOpts::default()).unwrap(), 1.0);
        assert!(is_inside_horizon(1.9, M).unwrap());
        assert!(!is_inside_horizon(RS, M).unwrap());
        assert!(is_inside_photon_sphere(2.9, M).unwrap());
        assert!((escape_speed_local(RS, M).unwrap() - 1.0).abs() < 1e-15);
    }
}
