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

//! Constantes físicas, de simulación, render, disco, audio, cámara y CODATA
//! (port exacto de `src/physics/config.js`).

use core::f64::consts::PI;

// --- Agujero negro (unidades geométricas G = c = 1) ---
pub const M: f64 = 1.0;
pub const RS: f64 = 2.0 * M;
pub const PHOTON_SPHERE: f64 = 3.0 * M;
pub const ISCO: f64 = 6.0 * M;
/// Parámetro de impacto crítico `√27 * M` (bit-exacto con `Math.sqrt(27) * M`).
pub const B_CRIT: f64 = 5.196_152_422_706_632 * M;
pub const KERR_A_STAR_MAX: f64 = 0.999;
pub const KERR_EQ_TOL: f64 = 1e-9;
pub const KERR_A_STAR: f64 = 0.0;

/// Presets de rotación (espín adimensional `a* = a / M`) para el panel interactivo.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SpinPreset {
    pub id: &'static str,
    pub label: &'static str,
    pub a_star: f64,
}

pub const SPIN_PRESETS: &[SpinPreset] = &[
    SpinPreset {
        id: "schw",
        label: "0.0",
        a_star: 0.0,
    },
    SpinPreset {
        id: "mod",
        label: "0.5",
        a_star: 0.5,
    },
    SpinPreset {
        id: "high",
        label: "0.9",
        a_star: 0.9,
    },
    SpinPreset {
        id: "fast",
        label: "0.98",
        a_star: 0.98,
    },
    SpinPreset {
        id: "thorne",
        label: "0.998",
        a_star: 0.998,
    },
];

// --- Simulación ---
pub const DT_SIM: f64 = 1.0 / 120.0;
pub const MAX_TICKS_PER_FRAME: u32 = 8;

// --- Nave ---
pub const SHIP_SPAWN_R: f64 = 10.0 * M;
pub const FUEL_MAX_KG: f64 = 500.0;
pub const FUEL_BURN_RATE: f64 = 1.0;
pub const THRUST_MAX: f64 = 0.5;
pub const SHIP_COORD_T_FLOOR: f64 = 1e-6;

// --- Marea y casco ---
pub const TIDAL_WARN_R: f64 = 6.0 * RS;
pub const TIDAL_DESTROY_R: f64 = 1.2 * RS;
pub const HULL_DAMAGE_RATE: f64 = 1.0;

/// Preset de órbita inicial de la nave (teclas 1–4).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct OrbitPreset {
    pub name: &'static str,
    pub r: f64,
    pub e: Option<f64>,
    pub at_rest: bool,
}

pub const ORBIT_PRESETS: &[OrbitPreset] = &[
    OrbitPreset {
        name: "CIRCULAR 5rs",
        r: 5.0 * RS,
        e: Some(0.0),
        at_rest: false,
    },
    OrbitPreset {
        name: "ELÍPTICA e=0.5",
        r: 10.0 * M,
        e: Some(0.5),
        at_rest: false,
    },
    OrbitPreset {
        name: "HIPERBÓLICA e=2",
        r: 10.0 * M,
        e: Some(2.0),
        at_rest: false,
    },
    OrbitPreset {
        name: "CAÍDA RADIAL 20rs",
        r: 40.0 * M,
        e: None,
        at_rest: true,
    },
];

// --- Render y disco de acreción ---
pub const RENDER_STEPS: u32 = 384;
pub const RENDER_STEPS_CAP: u32 = 512;
pub const PROBE_CAP: u32 = 100_000;
pub const RENDER_FOCAL: f64 = 1.5;
pub const RENDER_DT_COEFF: f64 = 0.04;
pub const RENDER_DT_MIN: f64 = 0.01;
pub const RENDER_DT_MAX: f64 = 0.5;
pub const RENDER_ESCAPE_R: f64 = 45.0 * M;
pub const RENDER_DPR_CAP: f64 = 2.0;

pub const DISK_INNER_R: f64 = 3.0 * RS;
pub const DISK_OUTER_R: f64 = 12.0 * RS;
pub const DISK_T_PEAK: f64 = 6500.0;
pub const DISK_GAIN: f64 = 0.85;
pub const DISK_H_SCALE: f64 = 0.3;
pub const DISK_KAPPA: f64 = 3.0;
pub const DISK_VOL_SAMPLES: u32 = 6;
/// `√(3/5)` bit-exacto con `Math.sqrt(3 / 5)`.
pub const DISK_TEMP_NODE: f64 = 0.774_596_669_241_483_4;
pub const DISK_TEMP_W_EDGE: f64 = 5.0 / 18.0;
pub const DISK_TEMP_W_MID: f64 = 4.0 / 9.0;
pub const NT_FLUX_SIMPSON_N: usize = 1024;
pub const NT_LUT_N: usize = 65;

pub const CLOUD_FREQ: f64 = 0.7;
pub const CLOUD_WARP: f64 = 0.7;
pub const CLOUD_LO: f64 = 0.35;
pub const CLOUD_HI: f64 = 0.7;
pub const CLOUD_RHO_FLOOR: f64 = 0.15;
pub const CLOUD_EMIT_NORM: f64 = 1.85;
pub const DISK_ADV_RC: f64 = 49.0 / 36.0;
pub const DISK_ADV_WCAP: f64 = PI;

pub const HOTSPOT_N: usize = 5;
pub const HOTSPOT_AMP: f64 = 0.85;
pub const HOTSPOT_SIGMA: f64 = 1.1;
pub const HOTSPOT_SEED: f64 = 17.3;
pub const DOPPLER_SIGMA: f64 = 0.06;
/// `DISK_H_SCALE * sqrt(DISK_OUTER_R / DISK_INNER_R) * 3.5` = `0.3 * 2.0 * 3.5`.
pub const DISK_ZMAX: f64 = 2.1;

// Hecho por Favián M. Ramírez E. - 201810309
pub const PARTICLE_SCALE: f64 = 2.5;
pub const PARTICLE_OCC: f64 = 0.06;
pub const PARTICLE_RADIUS: f64 = 0.42;
pub const PARTICLE_AMP: f64 = 0.8;

pub const STAR_DENSITY: f64 = 14.0;
pub const STAR_VIS_MIN: f64 = 0.62;
pub const STAR_SIZE_MIN: f64 = 0.022;
pub const STAR_SIZE_MAX: f64 = 0.09;
pub const STAR_AMP_MIN: f64 = 0.3;

pub const AA_SUPERSAMPLE_DEFAULT: u32 = 1;
pub const AA_SUPERSAMPLE_MAX: u32 = 2;

/// Preset de calidad gráfica (pasos de raymarching + supersampling).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct QualityPreset {
    pub id: &'static str,
    pub label: &'static str,
    pub steps: u32,
    pub aa: u32,
}

pub const QUALITY_PRESETS: &[QualityPreset] = &[
    QualityPreset {
        id: "baja",
        label: "Baja",
        steps: RENDER_STEPS / 2,
        aa: AA_SUPERSAMPLE_DEFAULT,
    },
    QualityPreset {
        id: "media",
        label: "Media",
        steps: RENDER_STEPS,
        aa: AA_SUPERSAMPLE_DEFAULT,
    },
    QualityPreset {
        id: "alta",
        label: "Alta",
        steps: RENDER_STEPS_CAP,
        aa: AA_SUPERSAMPLE_MAX,
    },
];

pub const DISPLAY_MASS_SUN: f64 = 1.0;

pub const STAR_BG_DENSITY: f64 = 7.0;
pub const STAR_BG_GAIN: f64 = 0.6;
pub const NEBULA_STRENGTH: f64 = 0.0;

// --- Post-proceso HDR ---
pub const HDR_BLOOM_THRESHOLD: f64 = 0.9;
pub const HDR_BLOOM_KNEE: f64 = 0.35;
pub const HDR_BLOOM_STRENGTH: f64 = 0.4;
pub const HDR_BLOOM_SCALE: u32 = 2;
pub const HDR_BLOOM_SIGMA: f64 = 2.2;
pub const HDR_EXPOSURE: f64 = 2.0;

// --- Captura y espaguetización ---
pub const CAPTURE_FLASH_TICKS: u32 = 240;
pub const FLASH_CAP: u32 = 10 * CAPTURE_FLASH_TICKS;
pub const STRETCH_GAIN: f64 = 0.5;

// --- Audio ---
pub const AUDIO_DRONE_FREQ: f64 = 38.0;
pub const AUDIO_FILTER_HZ: f64 = 220.0;
pub const AUDIO_DRONE_GAIN: f64 = 200.0;
pub const AUDIO_WARN_TIDAL: f64 = 5e-2;
pub const AUDIO_BEEP_HZ: f64 = 880.0;
pub const AUDIO_BEEP_GAIN: f64 = 0.2;
pub const AUDIO_BEEP_S: f64 = 0.12;

// --- Cámara ---
pub const CAM_POS: [f64; 3] = [26.0 * M, 0.0, 5.0 * M];
pub const CAM_WORLD_UP: [f64; 3] = [0.0, 0.0, 1.0];
pub const CAM_FOLLOW_DIST: f64 = 3.0 * M;
pub const CAM_DAMP: f64 = 4.0;
pub const CAM_MOVE_SPEED: f64 = 2.0;
pub const CAM_MOUSE_SENS: f64 = 0.0025;
pub const CAM_KEY_RATE: f64 = 600.0;
pub const CAM_AIM_PITCH_MAX: f64 = 1.55;
pub const CAM_PROBE_SETTLE_DT: f64 = 10.0;

// --- HUD ---
pub const HUD_Z_CLAMP: f64 = 1e4;
pub const HUD_UPDATE_HZ: f64 = 20.0;

// --- Semilla por defecto ("ALON" en ASCII) ---
pub const DEFAULT_SEED: u32 = 0x414C_4F4E;

// --- Conversión geométrica / CODATA ---
pub const GEO_KM_PER_SOLAR_MASS: f64 = 1.476_625_038_5;
pub const GEO_S_PER_SOLAR_MASS: f64 = 4.925_490_947e-6;
pub const UAS_PER_RAD: f64 = 2.062_648_062_47e11;
pub const KPC_KM: f64 = 3.085_677_581_491_367e16;
pub const DISK_T_REF_MASS_SUN: f64 = 10.0;

pub const H_PLANCK: f64 = 6.626_070_15e-34;
pub const C_LIGHT: f64 = 2.997_924_58e8;
pub const K_BOLTZ: f64 = 1.380_649e-23;

pub const VIS_BAND_MIN_NM: f64 = 380.0;
pub const VIS_BAND_MAX_NM: f64 = 780.0;
pub const PLANCK_QUAD_N: usize = 32;
pub const PLANCK_T_FLOOR: f64 = 200.0;
pub const PLANCK_X_CLAMP: f64 = 80.0;
pub const PLANCK_NORM_FLOOR: f64 = 1e-30;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn schwarzschild_anchors_are_pinned() {
        assert_eq!(M, 1.0);
        assert_eq!(RS, 2.0);
        assert_eq!(PHOTON_SPHERE, 3.0);
        assert_eq!(ISCO, 6.0);
        assert_eq!(B_CRIT.to_bits(), (27.0_f64.sqrt() * M).to_bits());
        assert_eq!(DISK_TEMP_NODE.to_bits(), (3.0_f64 / 5.0).sqrt().to_bits());
        assert!((DISK_ZMAX - DISK_H_SCALE * (DISK_OUTER_R / DISK_INNER_R).sqrt() * 3.5).abs() < 1e-15);
        assert_eq!(DT_SIM, 1.0 / 120.0);
    }

    #[test]
    fn render_and_disk_domains() {
        assert!(RENDER_DT_COEFF > 0.0);
        assert!(RENDER_DT_MIN > 0.0 && RENDER_DT_MIN <= RENDER_DT_MAX);
        assert!(DISK_T_PEAK > 0.0 && DISK_T_PEAK.is_finite());
        assert!(DISK_GAIN > 0.0 && DISK_GAIN <= 1.0);
        assert!(CAM_KEY_RATE.is_finite() && CAM_KEY_RATE > 0.0);
        assert_eq!(AA_SUPERSAMPLE_DEFAULT, 1);
        assert_eq!(AA_SUPERSAMPLE_MAX, 2);
        assert!(PARTICLE_SCALE > 0.0 && PARTICLE_SCALE < 10.0);
        assert!(PARTICLE_OCC > 0.0 && PARTICLE_OCC < 1.0);
        assert!(PARTICLE_RADIUS > 0.0 && PARTICLE_RADIUS < 0.5);
        assert!(PARTICLE_AMP > 0.0);
        assert_eq!(ORBIT_PRESETS.len(), 4);
        assert_eq!(QUALITY_PRESETS.len(), 3);
    }
}
