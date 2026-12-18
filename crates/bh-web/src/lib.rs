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

//! Puente binario mínimo `wasm32-unknown-unknown` (hito R8.1).
//!
//! Expone contratos `#[repr(C)]` + ABI C mínima sobre `bh-physics`, `bh-render`,
//! `bh-frontend-core` y `bh-grmhd` sin dependencias de OS/DOM para permitir
//! integración directa con la rama Web (`master`) o cualquier host WebGPU.

use bh_frontend_core::FrontendConfig;
use bh_grmhd::{BhVolHeader, BhVolSequence};
use bh_physics::config::{B_CRIT, M};
use bh_physics::kerr::{horizon_r, isco_pro, photon_sphere_r_pro};
use bh_physics::MetricHeader;
use bh_render::shader_sources;
use bh_render::uniforms::SceneUniforms;
use bytemuck::{Pod, Zeroable};

/// Resumen binario `#[repr(C)]` de radios característicos Kerr/Schwarzschild (32 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct WebMetricSummary {
    pub spin_a: f32,
    pub mass_geom: f32,
    pub r_plus: f32,
    pub r_ph_pro: f32,
    pub r_isco_pro: f32,
    pub b_crit: f32,
    pub _pad: [f32; 2],
}

/// Calcula radios característicos Kerr/Schwarzschild en `f64` y los empaqueta a `#[repr(C)]`.
pub fn metric_summary(spin_a: f64, m: f64) -> WebMetricSummary {
    let a = spin_a.clamp(0.0, 0.998);
    let r_plus = horizon_r(a, m).unwrap_or(2.0 * m);
    let r_ph = photon_sphere_r_pro(a, m).unwrap_or(3.0 * m);
    let r_isco = isco_pro(a, m).unwrap_or(6.0 * m);
    WebMetricSummary {
        spin_a: a as f32,
        mass_geom: m as f32,
        r_plus: r_plus as f32,
        r_ph_pro: r_ph as f32,
        r_isco_pro: r_isco as f32,
        b_crit: (B_CRIT * m) as f32,
        _pad: [0.0; 2],
    }
}

/// Serializa `SceneUniforms` (240 bytes exactos) listo para escribir en `GPUBuffer` de WebGPU.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn scene_uniforms_bytes(width: u32, height: u32, spin_a: f32, time_m: f32) -> [u8; 240] {
    let mut u = SceneUniforms::default_for_resolution(width.max(1), height.max(1));
    let a = f64::from(spin_a.clamp(0.0, 0.998));
    u.u_spin = a as f32;
    u.u_horizon_r = horizon_r(a, M).unwrap_or(2.0 * M) as f32;
    u.u_time = time_m;
    let mut out = [0u8; 240];
    out.copy_from_slice(bytemuck::bytes_of(&u));
    out
}

/// Valida un archivo `.bhvol` (1 frame `BHVOL001` o 4D `BHVOL002`) en memoria lineal WASM.
pub fn validate_bhvol_bytes(bytes: &[u8]) -> Result<BhVolHeader, String> {
    let seq = BhVolSequence::from_bytes(bytes, "wasm-upload")?;
    Ok(seq.frames[0].header)
}

/// Verifica en tiempo de compilación y ejecución que los crates núcleo
/// son accesibles y libres de dependencias de OS.
pub fn wasm_bridge_smoke() -> (MetricHeader, FrontendConfig, usize) {
    (
        MetricHeader::default(),
        FrontendConfig::default(),
        shader_sources().len(),
    )
}

/// ABI C mínima exportable a `wasm32`: número de shaders WGSL embebidos.
#[no_mangle]
pub extern "C" fn bh_web_shader_count() -> u32 {
    shader_sources().len() as u32
}

/// ABI C mínima exportable a `wasm32`: tamaño en bytes de `SceneUniforms`.
#[no_mangle]
pub extern "C" fn bh_web_scene_uniforms_size() -> u32 {
    core::mem::size_of::<SceneUniforms>() as u32
}

/// ABI C mínima exportable a `wasm32`: radio del horizonte `r_+(a*, M=1)`.
#[no_mangle]
pub extern "C" fn bh_web_kerr_horizon_r(spin_a: f64) -> f64 {
    horizon_r(spin_a.clamp(0.0, 0.998), M).unwrap_or(2.0 * M)
}

/// ABI C mínima exportable a `wasm32`: radio del ISCO prógrado `r_ISCO(a*, M=1)`.
#[no_mangle]
pub extern "C" fn bh_web_kerr_isco_r(spin_a: f64) -> f64 {
    isco_pro(spin_a.clamp(0.0, 0.998), M).unwrap_or(6.0 * M)
}

/// ABI C mínima exportable a `wasm32`: radio de la esfera de fotones prógrada `r_ph(a*, M=1)`.
#[no_mangle]
pub extern "C" fn bh_web_kerr_photon_r(spin_a: f64) -> f64 {
    photon_sphere_r_pro(spin_a.clamp(0.0, 0.998), M).unwrap_or(3.0 * M)
}

/// ABI C mínima exportable a `wasm32`: parámetro de impacto crítico Schwarzschild `b_crit = 3√3 M`.
#[no_mangle]
pub extern "C" fn bh_web_b_crit() -> f64 {
    B_CRIT * M
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wasm_bridge_smoke_links_core_crates() {
        let (metric, cfg, n_shaders) = wasm_bridge_smoke();
        assert_eq!(metric.mass, cfg.mass);
        assert_eq!(n_shaders, 6);
        assert_eq!(bh_web_shader_count(), 6);
        assert_eq!(bh_web_scene_uniforms_size(), 240);
    }

    #[test]
    fn binary_metric_summary_and_uniforms_roundtrip() {
        assert_eq!(core::mem::size_of::<WebMetricSummary>(), 32);
        let s0 = metric_summary(0.0, M);
        assert!((s0.r_plus - 2.0).abs() < 1e-5);
        assert!((s0.r_ph_pro - 3.0).abs() < 1e-5);
        assert!((s0.r_isco_pro - 6.0).abs() < 1e-5);

        let s9 = metric_summary(0.9, M);
        assert!(s9.r_plus < 1.5 && s9.r_isco_pro < 2.5);

        let bytes = scene_uniforms_bytes(1280, 720, 0.9, 10.0);
        assert_eq!(bytes.len(), 240);
        let back: SceneUniforms = *bytemuck::from_bytes(&bytes);
        assert!((back.u_spin - 0.9).abs() < 1e-6);
        assert!((back.u_time - 10.0).abs() < 1e-6);
    }
}
