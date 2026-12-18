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

//! Generador analítico determinista de toro magnetizado Fishbone–Moncrief (1976)
//! en métrica de Kerr (Boyer–Lindquist) con campo magnético solenoidal (`∇·B ≈ 0`).
//!
//! Produce un volumen `.bhvol` autocontenido para validación científica y render 3D
//! sin requerir snapshots HDF5 externos ni librerías C.

use crate::f16::f32_to_f16_bits;
use crate::format::{
    BhVolHeader, BhVolVolume, FLAG_IDEAL_GRMHD, FLAG_NON_RADIATIVE, FLAG_SYNTHETIC_FM,
    GRID_SPHERICAL_LOG_BL, REGIME_FISHBONE_MONCRIEF,
};

/// Parámetros físicos del toro Fishbone–Moncrief (unidades geométricas `G = c = M = 1`).
#[derive(Debug, Clone, Copy)]
pub struct FishboneMoncriefParams {
    /// Espín adimensional `a* ∈ (-1, 1)`.
    pub spin_a: f64,
    /// Radio interior del toro `r_in` (en `r_g`).
    pub r_in: f64,
    /// Radio de máxima presión `r_max_p` (en `r_g`, > `r_in`).
    pub r_max_p: f64,
    /// Índice adiabático `Γ` (típicamente `4/3`).
    pub eos_gamma: f64,
    /// Temperatura pico física de referencia (Kelvin) para emisión térmica Planck.
    pub temp_scale_k: f64,
    /// Dimensiones de la malla `[nr, ntheta, nphi]`.
    pub dims: [u32; 3],
    /// Límites radiales de la malla esférica-logarítmica `[r_min, r_max]`.
    pub r_bounds: [f64; 2],
}

impl Default for FishboneMoncriefParams {
    fn default() -> Self {
        Self {
            spin_a: 0.9,
            r_in: 6.0,
            r_max_p: 9.5,
            eos_gamma: 4.0 / 3.0,
            temp_scale_k: 9_500.0,
            dims: [48, 32, 32],
            r_bounds: [1.5, 36.0],
        }
    }
}

/// Momento angular específico constante `l = -u_φ / u_t` en el máximo de presión `r_max_p`
/// (órbita circular Kepleriana Kerr en el ecuador, donde ∇p = 0).
fn fm_specific_ang_mom(r: f64, a: f64) -> f64 {
    let sr = r.sqrt();
    let r2 = r * r;
    let a2 = a * a;
    let omega_k = 1.0 / (r * sr + a);
    let g_tt = -(1.0 - 2.0 / r);
    let g_tphi = -2.0 * a / r;
    let g_phiphi = r2 + a2 + 2.0 * a2 / r;
    let u_t_contra = 1.0
        / (-(g_tt + 2.0 * g_tphi * omega_k + g_phiphi * omega_k * omega_k))
            .max(1e-9)
            .sqrt();
    let u_t = (g_tt + g_tphi * omega_k) * u_t_contra;
    let u_phi = (g_tphi + g_phiphi * omega_k) * u_t_contra;
    (-u_phi / u_t).abs()
}

/// Potencial relativista exacto `ln(-u_t)` y velocidad angular `Ω = u^φ / u^t`
/// para un toro en equilibrio hidrostático de momento angular específico constante
/// `l = -u_φ / u_t` en métrica de Kerr (Boyer–Lindquist).
fn torus_potential_and_omega(r: f64, theta: f64, a: f64, l: f64) -> Option<(f64, f64)> {
    let sth = theta.sin();
    let s2 = sth * sth;
    if s2 < 1e-6 {
        return None;
    }
    let c2 = 1.0 - s2;
    let r2 = r * r;
    let a2 = a * a;
    let sigma = r2 + a2 * c2;
    let delta = r2 - 2.0 * r + a2;
    if delta <= 1e-6 {
        return None;
    }
    let g_tt = -(1.0 - 2.0 * r / sigma);
    let g_tphi = -2.0 * a * r * s2 / sigma;
    let g_phiphi = (r2 + a2 + 2.0 * a2 * r * s2 / sigma) * s2;
    let denom = g_phiphi + 2.0 * l * g_tphi + l * l * g_tt;
    if denom <= 1e-9 {
        return None;
    }
    let minus_ut = ((delta * s2) / denom).sqrt();
    if !minus_ut.is_finite() || minus_ut <= 0.0 {
        return None;
    }
    let omega_denom = g_phiphi + l * g_tphi;
    let omega = if omega_denom.abs() > 1e-9 {
        -(g_tphi + l * g_tt) / omega_denom
    } else {
        0.0
    };
    Some((minus_ut.ln(), omega))
}

/// Presets integrados de volumen GRMHD 4D (equilibrio FM y estados post-MRI sintéticos t≈800–1500 M).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum GrmhdPreset {
    /// Toro Fishbone–Moncrief en equilibrio hidrostático (t = 0 M).
    #[default]
    EquilibriumFm,
    /// Demo sintética multi-frame estilo SANE post-MRI (t ≈ 800 M, a* = 0.90).
    MriSaneT800,
    /// Demo sintética multi-frame estilo MAD post-MRI (t ≈ 1500 M, a* = 0.94).
    MriMadT1500,
}

impl GrmhdPreset {
    pub const ALL: [Self; 3] = [Self::EquilibriumFm, Self::MriSaneT800, Self::MriMadT1500];

    pub fn label(self) -> &'static str {
        match self {
            Self::EquilibriumFm => "Toro FM (t=0 M)",
            Self::MriSaneT800 => "SANE post-MRI (t≈800 M)",
            Self::MriMadT1500 => "MAD post-MRI (t≈1500 M)",
        }
    }

    pub fn disclaimer(self) -> &'static str {
        match self {
            Self::EquilibriumFm => {
                "Demo sintética multi-frame (Fishbone–Moncrief) — no evolución MRI real"
            }
            Self::MriSaneT800 => {
                "Demo sintética multi-frame (SANE t≈800 M) — no evolución MRI real"
            }
            Self::MriMadT1500 => {
                "Demo sintética multi-frame (MAD t≈1500 M) — no evolución MRI real"
            }
        }
    }
}

/// Genera una secuencia determinista 4D de larga duración (`16 frames × 200 M = 3200 M`, malla `48×32×32`)
/// para observar tanto la formación MRI como el régimen estacionario turbulento durante `> 2000 M`.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn generate_grmhd_preset_sequence(
    preset: GrmhdPreset,
) -> Result<crate::sequence::BhVolSequence, String> {
    let (spin_a, r_in, r_max_p, temp_k, t0_m, turb_base, turb_peak, mad_erupt) = match preset {
        // Evoluciona desde toro FM casi laminar (t=0) hasta disco turbulento formado (t=1000..3200 M)
        GrmhdPreset::EquilibriumFm => (0.90, 6.0, 9.5, 9_500.0, 0.0_f32, 0.14_f64, 0.62_f64, 0.08_f64),
        // SANE ya saturado en MRI: t = 800..4000 M (3200 M de ventana)
        GrmhdPreset::MriSaneT800 => (0.90, 5.2, 8.8, 11_000.0, 800.0_f32, 0.55_f64, 0.68_f64, 0.18_f64),
        // MAD saturado con ciclos de erupciones de flujo magnético: t = 1500..4700 M (3200 M de ventana)
        GrmhdPreset::MriMadT1500 => (0.94, 4.4, 8.0, 12_500.0, 1500.0_f32, 0.65_f64, 0.78_f64, 0.50_f64),
    };
    let n_frames = 16usize;
    let dt_m = 200.0_f32;
    let mut frames = Vec::with_capacity(n_frames);
    let mut times_m = Vec::with_capacity(n_frames);
    for f in 0..n_frames {
        let u_prog = f as f64 / (n_frames - 1) as f64;
        // Crecimiento sigmoidal suave de turbulencia MRI hasta saturación en t ~ 1000 M
        let mri_sat = (u_prog * 2.4).min(1.0);
        let turb_amp = turb_base + (turb_peak - turb_base) * mri_sat * mri_sat * (3.0 - 2.0 * mri_sat);
        // Dos ciclos completos de fase azimutal + modulación de erupciones a lo largo de 3200 M
        let phase = f as f64 / n_frames as f64 * (2.0 * core::f64::consts::TAU);
        let erupt_t = mad_erupt * (0.45 + 0.55 * (u_prog * 3.0 * core::f64::consts::TAU).sin().abs());
        let params = FishboneMoncriefParams {
            spin_a,
            r_in,
            r_max_p,
            eos_gamma: 4.0 / 3.0,
            temp_scale_k: temp_k,
            dims: [48, 32, 32],
            r_bounds: [1.5, 36.0],
        };
        frames.push(generate_fishbone_moncrief_phase(
            params, phase, turb_amp, erupt_t,
        )?);
        times_m.push(t0_m + f as f32 * dt_m);
    }
    crate::sequence::BhVolSequence::new(frames, times_m, preset.disclaimer(), true)
}

/// Genera un volumen `.bhvol` determinista del toro Fishbone–Moncrief magnetizado
/// con diagnóstico explícito de `max |∇·B|`.
pub fn generate_fishbone_moncrief(params: FishboneMoncriefParams) -> Result<BhVolVolume, String> {
    generate_fishbone_moncrief_phase(params, 0.0, 0.18, 0.0)
}

fn generate_fishbone_moncrief_phase(
    params: FishboneMoncriefParams,
    phase_t: f64,
    turb_amp: f64,
    mad_erupt: f64,
) -> Result<BhVolVolume, String> {
    let [nr, nt, np] = params.dims;
    let (nr_u, nt_u, np_u) = (nr as usize, nt as usize, np as usize);
    let [r_min, r_max] = params.r_bounds;
    if nr < 4 || nt < 4 || np < 4 {
        return Err("generate_fishbone_moncrief: dims debe ser al menos [4,4,4]".into());
    }
    if r_min <= 0.0 || r_max <= r_min {
        return Err("generate_fishbone_moncrief: r_bounds inválidos".into());
    }

    let a = params.spin_a.clamp(-0.998, 0.998);
    let l_const = fm_specific_ang_mom(params.r_max_p, a);
    let (ln_ut_in, _) = torus_potential_and_omega(params.r_in, core::f64::consts::FRAC_PI_2, a, l_const)
        .ok_or_else(|| "r_in fuera del dominio exterior al horizonte".to_string())?;
    if ln_ut_in >= 0.0 {
        return Err(format!(
            "generate_fishbone_moncrief: toro no ligado (ln(-u_t_in)={ln_ut_in:.5} >= 0); \
             acerca r_max_p a r_in para obtener una superficie equipotencial cerrada"
        ));
    }

    let ln_r_min = r_min.ln();
    let ln_r_max = r_max.ln();
    let d_ln_r = (ln_r_max - ln_r_min) / (nr_u - 1) as f64;
    let d_th = core::f64::consts::PI / (nt_u - 1) as f64;

    // 1) Calcular densidad axisimétrica ρ(r, θ) y velocidad angular Ω(r, θ)
    let mut rho_2d = vec![0.0_f64; nr_u * nt_u];
    let mut temp_2d = vec![0.0_f64; nr_u * nt_u];
    let mut omega_2d = vec![0.0_f64; nr_u * nt_u];
    let mut rho_max = 0.0_f64;
    let mut temp_max = 0.0_f64;

    let inv_gm1 = 1.0 / (params.eos_gamma - 1.0);
    for it in 0..nt_u {
        let theta = (it as f64 + 0.5) / nt_u as f64 * core::f64::consts::PI;
        for ir in 0..nr_u {
            let r = (ln_r_min + (ir as f64 + 0.5) / nr_u as f64 * (ln_r_max - ln_r_min)).exp();
            let idx = ir + it * nr_u;
            omega_2d[idx] = 1.0 / (r * r.sqrt() + a);
            if r >= params.r_in {
                if let Some((ln_ut, omega)) = torus_potential_and_omega(r, theta, a, l_const) {
                    let h = (ln_ut_in - ln_ut).exp();
                    if h > 1.0 {
                        let temp = (h - 1.0) / params.eos_gamma;
                        let rho = temp.powf(inv_gm1);
                        if rho.is_finite() && rho > 0.0 {
                            rho_2d[idx] = rho;
                            temp_2d[idx] = temp;
                            omega_2d[idx] = omega;
                            if rho > rho_max {
                                rho_max = rho;
                            }
                            if temp > temp_max {
                                temp_max = temp;
                            }
                        }
                    }
                }
            }
        }
    }
    if rho_max <= 0.0 {
        return Err("generate_fishbone_moncrief: densidad máxima nula".into());
    }

    // 2) Potencial vectorial solenoidal A_φ = max(ρ/ρ_max - 0.2, 0) en nodos (r, θ)
    //    y flujo magnético (√-g B^r, √-g B^θ) con diferencias finitas centradas => ∇·B = 0
    let mut a_phi = vec![0.0_f64; nr_u * nt_u];
    for i in 0..a_phi.len() {
        a_phi[i] = (rho_2d[i] / rho_max - 0.2).max(0.0);
    }

    let mut f_r = vec![0.0_f64; nr_u * nt_u]; // √-g B^r = ∂_θ A_φ
    let mut f_th = vec![0.0_f64; nr_u * nt_u]; // √-g B^θ = -∂_{ln r} A_φ / r
    let mut b_mag_2d = vec![0.0_f64; nr_u * nt_u];
    let mut b_max = 0.0_f64;

    for it in 1..(nt_u - 1) {
        let theta = (it as f64 + 0.5) / nt_u as f64 * core::f64::consts::PI;
        let sth = theta.sin().max(1e-4);
        for ir in 1..(nr_u - 1) {
            let r = (ln_r_min + (ir as f64 + 0.5) / nr_u as f64 * (ln_r_max - ln_r_min)).exp();
            let idx = ir + it * nr_u;
            let da_dth = (a_phi[ir + (it + 1) * nr_u] - a_phi[ir + (it - 1) * nr_u]) / (2.0 * d_th);
            let da_dlnr = (a_phi[(ir + 1) + it * nr_u] - a_phi[(ir - 1) + it * nr_u]) / (2.0 * d_ln_r);
            // En coordenadas (ln r, θ): ∂_{ln r}(f_r) + ∂_θ(f_th) = ∂_{ln r}∂_θ A_φ - ∂_θ∂_{ln r} A_φ ≡ 0
            f_r[idx] = da_dth;
            f_th[idx] = -da_dlnr;
            let sqrt_g = (r * r * sth).max(1e-6);
            let bmag = ((f_r[idx] / sqrt_g).powi(2) + (f_th[idx] / (r * sqrt_g)).powi(2)).sqrt();
            b_mag_2d[idx] = bmag;
            if bmag > b_max {
                b_max = bmag;
            }
        }
    }

    // Diagnóstico discreto de |∇·B| normalizado
    let mut div_b_max = 0.0_f64;
    let flux_norm = f_r
        .iter()
        .chain(f_th.iter())
        .fold(0.0_f64, |acc, &v| acc.max(v.abs()))
        .max(1e-12);
    for it in 2..(nt_u - 2) {
        for ir in 2..(nr_u - 2) {
            let dfr = (f_r[(ir + 1) + it * nr_u] - f_r[(ir - 1) + it * nr_u]) / (2.0 * d_ln_r);
            let dfth = (f_th[ir + (it + 1) * nr_u] - f_th[ir + (it - 1) * nr_u]) / (2.0 * d_th);
            let div = (dfr + dfth).abs() / flux_norm;
            if div > div_b_max {
                div_b_max = div;
            }
        }
    }

    // 3) Empaquetar vóxeles 3D (x = r, y = θ, z = φ) con perturbación espiral MRI suave (m=2)
    let mut voxels = vec![[0u16; 4]; nr_u * nt_u * np_u];
    for ip in 0..np_u {
        let phi = (ip as f64 + 0.5) / np_u as f64 * core::f64::consts::TAU;
        for it in 0..nt_u {
            for ir in 0..nr_u {
                let idx2 = ir + it * nr_u;
                let idx3 = ir + it * nr_u + ip * nr_u * nt_u;
                // Fronteras radiales y polares estrictamente en vacío para evitar fugas ClampToEdge
                if ir == 0 || ir == nr_u - 1 || it == 0 || it == nt_u - 1 {
                    voxels[idx3] = [0, 0, 0, 0];
                    continue;
                }
                let r = (ln_r_min + (ir as f64 + 0.5) / nr_u as f64 * (ln_r_max - ln_r_min)).exp();
                let ln_r = r.ln();
                let mri = 1.0
                    + turb_amp
                        * (0.55 * (2.0 * phi - 3.4 * ln_r + phase_t).sin()
                            + 0.30 * (3.0 * phi - 6.2 * ln_r + 2.0 * phase_t).cos()
                            + 0.15 * (5.0 * phi - 9.5 * ln_r - phase_t).sin());
                // En régimen MAD, erupciones de flujo magnético excavan cavidades de baja densidad y alto |B|
                let erupt = if mad_erupt > 0.0 {
                    let lobe = (phi - 1.4 * ln_r + phase_t).cos();
                    let bubble = (lobe - 0.55).max(0.0) * mad_erupt;
                    (1.0 - 1.4 * bubble).clamp(0.12, 1.0)
                } else {
                    1.0
                };
                let rho_n = ((rho_2d[idx2] / rho_max) * mri.max(0.05) * erupt).clamp(0.0, 1.0) as f32;
                let temp_boost = 1.0 + 0.35 * (1.0 - erupt) + 0.15 * turb_amp * (2.0 * phi - 4.0 * ln_r + phase_t).cos().max(0.0);
                let temp_n = if temp_max > 0.0 {
                    ((temp_2d[idx2] / temp_max) * temp_boost).clamp(0.0, 1.0) as f32
                } else {
                    0.0
                };
                let omega = omega_2d[idx2] as f32;
                let b_n = if b_max > 0.0 {
                    ((b_mag_2d[idx2] / b_max) * (1.0 + 0.8 * (1.0 - erupt))).clamp(0.0, 1.0) as f32
                } else {
                    0.0
                };
                voxels[idx3] = [
                    f32_to_f16_bits(rho_n),
                    f32_to_f16_bits(temp_n),
                    f32_to_f16_bits(omega),
                    f32_to_f16_bits(b_n),
                ];
            }
        }
    }

    let header = BhVolHeader {
        magic: crate::format::BHVOL_MAGIC,
        version: crate::format::BHVOL_VERSION,
        grid_type: GRID_SPHERICAL_LOG_BL,
        flags: FLAG_IDEAL_GRMHD | FLAG_NON_RADIATIVE | FLAG_SYNTHETIC_FM,
        dims: params.dims,
        spin_a: a as f32,
        r_min: r_min as f32,
        r_max: r_max as f32,
        eos_gamma: params.eos_gamma as f32,
        div_b_max: div_b_max as f32,
        rho_scale: rho_max as f32,
        temp_scale_k: params.temp_scale_k as f32,
        regime_code: REGIME_FISHBONE_MONCRIEF,
    };

    BhVolVolume::new(header, voxels)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::f16::f16_bits_to_f32;

    #[test]
    fn fishbone_moncrief_torus_is_solenoidal_and_deterministic() {
        let p = FishboneMoncriefParams::default();
        let v1 = generate_fishbone_moncrief(p).unwrap();
        let v2 = generate_fishbone_moncrief(p).unwrap();
        assert_eq!(v1.to_bytes(), v2.to_bytes(), "fixture GRMHD debe ser determinista");
        assert!(
            v1.header.div_b_max < 1e-12,
            "∇·B discreto debe ser ~0 por construcción, obtenido {}",
            v1.header.div_b_max
        );
        let max_rho = v1
            .voxels_rgba16f
            .iter()
            .map(|px| f16_bits_to_f32(px[0]))
            .fold(0.0_f32, f32::max);
        assert!(max_rho > 0.8, "el toro debe contener masa significativa: {max_rho}");
    }
}
