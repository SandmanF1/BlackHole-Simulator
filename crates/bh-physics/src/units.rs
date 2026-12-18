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

//! Conversión de unidades geométricas (`G = c = 1`) ↔ display
//! (port exacto de `src/physics/units.js`).

use crate::checks::{assert_finite, PhysicsError, PhysicsResult};
use crate::config::{
    DISK_T_PEAK, DISK_T_REF_MASS_SUN, GEO_KM_PER_SOLAR_MASS, GEO_S_PER_SOLAR_MASS, KPC_KM,
    UAS_PER_RAD,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Dimension {
    Length,
    Time,
}

fn unit_dimension(unit: &str) -> Option<Dimension> {
    match unit {
        "geom" | "km" => Some(Dimension::Length),
        "geot" | "s" => Some(Dimension::Time),
        _ => None,
    }
}

fn assert_mass(mass_sun: f64) -> PhysicsResult<f64> {
    assert_finite(mass_sun, "massSun")?;
    if mass_sun <= 0.0 {
        return Err(PhysicsError::new(format!(
            "massSun debe ser > 0, recibido: {mass_sun}"
        )));
    }
    Ok(mass_sun)
}

/// Factor geométrico → km para una masa dada en masas solares.
pub fn km_per_geom_unit(mass_sun: f64) -> PhysicsResult<f64> {
    assert_mass(mass_sun)?;
    Ok(mass_sun * GEO_KM_PER_SOLAR_MASS)
}

/// Factor geométrico → segundos para una masa dada en masas solares.
pub fn seconds_per_geom_unit(mass_sun: f64) -> PhysicsResult<f64> {
    assert_mass(mass_sun)?;
    Ok(mass_sun * GEO_S_PER_SOLAR_MASS)
}

pub fn geom_to_km(r: f64, mass_sun: f64) -> PhysicsResult<f64> {
    assert_finite(r, "r")?;
    Ok(r * km_per_geom_unit(mass_sun)?)
}

// Hecho por Favián M. Ramírez E. - 201810309
pub fn km_to_geom(km: f64, mass_sun: f64) -> PhysicsResult<f64> {
    assert_finite(km, "km")?;
    Ok(km / km_per_geom_unit(mass_sun)?)
}

pub fn geom_to_seconds(t: f64, mass_sun: f64) -> PhysicsResult<f64> {
    assert_finite(t, "t")?;
    Ok(t * seconds_per_geom_unit(mass_sun)?)
}

pub fn seconds_to_geom(s: f64, mass_sun: f64) -> PhysicsResult<f64> {
    assert_finite(s, "s")?;
    Ok(s / seconds_per_geom_unit(mass_sun)?)
}

/// Conversión genérica por nombre de unidad (`"geom"`, `"km"`, `"geot"`, `"s"`).
/// Fail-fast ante unidades desconocidas o dimensiones incompatibles.
pub fn convert(value: f64, from: &str, to: &str, mass_sun: f64) -> PhysicsResult<f64> {
    assert_finite(value, "value")?;
    let dim_from = unit_dimension(from)
        .ok_or_else(|| PhysicsError::new(format!("unidad de origen desconocida: {from}")))?;
    let dim_to = unit_dimension(to)
        .ok_or_else(|| PhysicsError::new(format!("unidad de destino desconocida: {to}")))?;
    if dim_from != dim_to {
        return Err(PhysicsError::new(format!(
            "dimensiones incompatibles: {from} ({dim_from:?}) -> {to} ({dim_to:?})"
        )));
    }
    if from == to {
        return Ok(value);
    }
    match dim_from {
        Dimension::Length => {
            if from == "geom" {
                geom_to_km(value, mass_sun)
            } else {
                km_to_geom(value, mass_sun)
            }
        }
        Dimension::Time => {
            if from == "geot" {
                geom_to_seconds(value, mass_sun)
            } else {
                seconds_to_geom(value, mass_sun)
            }
        }
    }
}

/// Conversor de escala de pantalla: píxeles por unidad geométrica.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PixelScale {
    px_per_unit: f64,
}

impl PixelScale {
    pub fn to_px(&self, x: f64) -> PhysicsResult<f64> {
        assert_finite(x, "x")?;
        Ok(x * self.px_per_unit)
    }

    pub fn from_px(&self, px: f64) -> PhysicsResult<f64> {
        assert_finite(px, "px")?;
        Ok(px / self.px_per_unit)
    }
}

/// Construye un `PixelScale` validando `px_per_unit > 0` y finito.
pub fn make_pixel_scale(px_per_unit: f64) -> PhysicsResult<PixelScale> {
    assert_finite(px_per_unit, "pxPerUnit")?;
    if px_per_unit <= 0.0 {
        return Err(PhysicsError::new(format!(
            "pxPerUnit debe ser > 0, recibido: {px_per_unit}"
        )));
    }
    Ok(PixelScale { px_per_unit })
}

/// Preset de masa solo de display (el contrato interno `M = 1` no cambia).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct MassPreset {
    pub id: &'static str,
    pub label: &'static str,
    pub m_solar: f64,
    pub dist_kpc: f64,
}

pub const MASS_PRESETS: &[MassPreset] = &[
    MassPreset {
        id: "stellar10",
        label: "10 M☉ estelar",
        m_solar: 10.0,
        dist_kpc: 2.4,
    },
    MassPreset {
        id: "sgra",
        label: "Sgr A* 4.3e6 M☉",
        m_solar: 4.3e6,
        dist_kpc: 8.28,
    },
    MassPreset {
        id: "m87",
        label: "M87* 6.5e9 M☉",
        m_solar: 6.5e9,
        dist_kpc: 1.68e4,
    },
];

/// Radio de Schwarzschild en km para la masa dada (`r_s = 2·GM/c²`).
pub fn rs_km(mass_sun: f64) -> PhysicsResult<f64> {
    assert_mass(mass_sun)?;
    Ok(2.0 * km_per_geom_unit(mass_sun)?)
}

/// Temperatura efectiva del disco bajo `T ∝ M^(-1/4)` anclada a `DISK_T_PEAK` en `DISK_T_REF_MASS_SUN`.
pub fn disk_temp_k(mass_sun: f64) -> PhysicsResult<f64> {
    assert_mass(mass_sun)?;
    Ok(DISK_T_PEAK * (DISK_T_REF_MASS_SUN / mass_sun).powf(0.25))
}

/// Diámetro angular de la sombra en µas: `∅ = √27 · r_s` a `dist_kpc`.
pub fn shadow_diam_uas(mass_sun: f64, dist_kpc: f64) -> PhysicsResult<f64> {
    assert_mass(mass_sun)?;
    assert_finite(dist_kpc, "distKpc")?;
    if dist_kpc <= 0.0 {
        return Err(PhysicsError::new(format!(
            "distKpc debe ser > 0, recibido: {dist_kpc}"
        )));
    }
    let diam_km = 27.0_f64.sqrt() * rs_km(mass_sun)?;
    Ok((diam_km / (dist_kpc * KPC_KM)) * UAS_PER_RAD)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_conversions_without_drift() {
        let mass = 4.3e6;
        for x in [0.5, 1.0, 2.0, 3.0, 27.0, 1000.0] {
            assert!((km_to_geom(geom_to_km(x, mass).unwrap(), mass).unwrap() - x).abs() < 1e-9);
            assert!(
                (seconds_to_geom(geom_to_seconds(x, mass).unwrap(), mass).unwrap() - x).abs()
                    < 1e-9
            );
            assert!(
                (convert(convert(x, "geom", "km", mass).unwrap(), "km", "geom", mass).unwrap() - x)
                    .abs()
                    < 1e-9
            );
            assert!(
                (convert(convert(x, "geot", "s", mass).unwrap(), "s", "geot", mass).unwrap() - x)
                    .abs()
                    < 1e-9
            );
        }

        let scale = make_pixel_scale(64.0).unwrap();
        assert_eq!(scale.to_px(scale.from_px(123.5).unwrap()).unwrap(), 123.5);
    }

    #[test]
    fn physical_display_anchors() {
        assert_eq!(MASS_PRESETS.len(), 3);
        for p in MASS_PRESETS {
            assert!(p.m_solar > 0.0 && p.dist_kpc > 0.0);
        }
        assert!((rs_km(1.0).unwrap() - 2.953_250_077).abs() < 1e-6);
        assert_eq!(disk_temp_k(10.0).unwrap(), DISK_T_PEAK);
        assert!((disk_temp_k(4.3e6).unwrap() - 253.8).abs() < 0.5);
        assert!((disk_temp_k(6.5e9).unwrap() - 40.7).abs() < 0.5);

        let u_sgra = shadow_diam_uas(4.3e6, 8.28).unwrap();
        assert!(u_sgra > 45.0 && u_sgra < 60.0);
        let u_m87 = shadow_diam_uas(6.5e9, 1.68e4).unwrap();
        assert!(u_m87 > 35.0 && u_m87 < 48.0);
        assert!(u_sgra > shadow_diam_uas(10.0, 8.28).unwrap());
    }

    #[test]
    fn fail_fast_errors() {
        assert!(convert(1.0, "geom", "parsec", 1.0).unwrap_err().0.contains("desconocida"));
        assert!(convert(1.0, "lightyear", "km", 1.0).unwrap_err().0.contains("desconocida"));
        assert!(convert(1.0, "geom", "s", 1.0).unwrap_err().0.contains("incompatibles"));
        assert!(geom_to_km(f64::NAN, 1.0).unwrap_err().0.contains("finito"));
        assert!(geom_to_km(1.0, 0.0).unwrap_err().0.contains("massSun"));
        assert!(make_pixel_scale(-3.0).unwrap_err().0.contains("> 0"));
        assert!(shadow_diam_uas(10.0, 0.0).unwrap_err().0.contains("> 0"));
        assert!(shadow_diam_uas(10.0, f64::NAN).unwrap_err().0.contains("finito"));
        assert!(rs_km(-1.0).unwrap_err().0.contains("massSun"));
    }
}
