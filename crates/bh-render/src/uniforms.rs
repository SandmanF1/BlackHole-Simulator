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

//! Contratos binarios `#[repr(C)]` de uniform buffers WGSL para `assets/shaders/*.wgsl`.
//!
//! Todos los offsets y tamaños emparejan exactamente el layout WGSL uniform address space
//! de `src/render/uniforms.js` (verificado por tests con `core::mem::offset_of!`).

use bh_physics::config::{
    AA_SUPERSAMPLE_DEFAULT, CAM_POS, DISK_GAIN, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK,
    HDR_BLOOM_KNEE, HDR_BLOOM_STRENGTH, HDR_BLOOM_THRESHOLD, HDR_EXPOSURE, KERR_A_STAR, M,
    NEBULA_STRENGTH, RENDER_ESCAPE_R, RENDER_FOCAL, RENDER_STEPS, RS, STAR_BG_DENSITY,
    STAR_BG_GAIN, STAR_DENSITY,
};
use bytemuck::{Pod, Zeroable};

use crate::camera::look_at;

/// Uniforms de la pasada principal (`assets/shaders/scene.wgsl`, 240 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct SceneUniforms {
    pub u_cam_pos: [f32; 3],
    pub _pad0: f32,
    /// `mat3x3<f32>` en WGSL uniform space: 3 columnas alineadas a 16 bytes (`[x, y, z, 0]`).
    pub u_cam_basis: [[f32; 4]; 3],
    pub u_m: f32,
    pub u_horizon_r: f32,
    pub u_focal: f32,
    pub u_escape_r: f32,
    pub u_steps: i32,
    pub _pad1: i32,
    pub u_resolution: [f32; 2],
    pub u_star_density: f32,
    pub u_star_bg_density: f32,
    pub u_star_bg_gain: f32,
    pub u_nebula: f32,
    pub u_redshift: f32,
    pub u_stretch: f32,
    pub u_disk_in: f32,
    pub u_disk_out: f32,
    pub u_disk_view: f32,
    pub u_disk_temp: f32,
    pub u_disk_gain: f32,
    pub u_time: f32,
    pub u_lens: f32,
    pub u_grav: f32,
    pub u_spin: f32,
    /// `0.0` = disco analítico Page–Thorne, `1.0` = volumen 3D/4D GRMHD, `2.0` = fluido 2D vivo.
    pub u_grmhd_enabled: f32,
    /// `[r_min, r_max, temp_scale_k, opacity_gain]` del volumen GRMHD activo.
    pub u_grmhd_params: [f32; 4],
    /// `[alpha ∈ [0,1], dt_frame_m, gas_style_id, aspect_hr_or_synch]`
    pub u_grmhd_blend: [f32; 4],
    /// `[catalog_enabled > 0.5, grid_res, star_exposure, galactic_band_intensity ∈ [0, 1]]` (R14.2)
    pub u_star_catalog: [f32; 4],
    /// `[jet_enabled > 0.5, lorentz_gamma, opening_angle_rad, power_scale]` (R15.1)
    pub u_jet_params: [f32; 4],
    /// `[spectral_alpha, 0.0, 0.0, 0.0]` (R15.1)
    pub u_jet_extra: [f32; 4],
}

impl SceneUniforms {
    /// Empaqueta una base column-major de 9 `f64` (`[right, up, fwd]`) al layout `mat3x3<f32>` WGSL.
    #[inline]
    pub fn pack_basis(basis: &[f64; 9]) -> [[f32; 4]; 3] {
        [
            [basis[0] as f32, basis[1] as f32, basis[2] as f32, 0.0],
            [basis[3] as f32, basis[4] as f32, basis[5] as f32, 0.0],
            [basis[6] as f32, basis[7] as f32, basis[8] as f32, 0.0],
        ]
    }

    /// Crea uniforms por defecto de escena para una resolución `(width, height)`.
    pub fn default_for_resolution(width: u32, height: u32) -> Self {
        let basis = look_at(CAM_POS, [0.0, 0.0, 0.0], bh_physics::config::CAM_WORLD_UP)
            .expect("CAM_POS por defecto nunca es colineal con CAM_WORLD_UP");
        Self {
            u_cam_pos: [CAM_POS[0] as f32, CAM_POS[1] as f32, CAM_POS[2] as f32],
            _pad0: 0.0,
            u_cam_basis: Self::pack_basis(&basis),
            u_m: M as f32,
            u_horizon_r: RS as f32,
            u_focal: RENDER_FOCAL as f32,
            u_escape_r: RENDER_ESCAPE_R as f32,
            u_steps: RENDER_STEPS as i32,
            _pad1: 0,
            u_resolution: [width as f32, height as f32],
            u_star_density: STAR_DENSITY as f32,
            u_star_bg_density: STAR_BG_DENSITY as f32,
            u_star_bg_gain: STAR_BG_GAIN as f32,
            u_nebula: NEBULA_STRENGTH as f32,
            u_redshift: 0.0,
            u_stretch: 0.0,
            u_disk_in: DISK_INNER_R as f32,
            u_disk_out: DISK_OUTER_R as f32,
            u_disk_view: 0.0,
            u_disk_temp: DISK_T_PEAK as f32,
            u_disk_gain: DISK_GAIN as f32,
            u_time: 0.0,
            u_lens: 1.0,
            u_grav: 1.0,
            u_spin: KERR_A_STAR as f32,
            u_grmhd_enabled: 0.0,
            u_grmhd_params: [1.5, 36.0, 9_500.0, 1.1],
            u_grmhd_blend: [0.0, 12.0, 0.0, 0.0],
            u_star_catalog: [0.0, 64.0, 1.0, 0.0],
            u_jet_params: [0.0, 6.0, 0.16, 1.0],
            u_jet_extra: [0.7, 0.0, 0.0, 0.0],
        }
    }
}

/// Uniforms de extracción de bloom (`assets/shaders/bright.wgsl`, 16 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct BrightUniforms {
    pub u_threshold: f32,
    pub u_knee: f32,
    pub _pad: [f32; 2],
}

impl Default for BrightUniforms {
    fn default() -> Self {
        Self {
            u_threshold: HDR_BLOOM_THRESHOLD as f32,
            u_knee: HDR_BLOOM_KNEE as f32,
            _pad: [0.0; 2],
        }
    }
}

/// Uniforms de pirámide Dual-Kawase (`assets/shaders/blur.wgsl`, 16 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct BlurUniforms {
    pub u_step: [f32; 2],
    /// `0.0` = downsample, `1.0` = upsample aditivo.
    pub u_mode: f32,
    /// Peso del nivel en upsample aditivo.
    pub u_weight: f32,
}

impl BlurUniforms {
    pub fn new(dx: f32, dy: f32) -> Self {
        Self {
            u_step: [dx, dy],
            u_mode: 0.0,
            u_weight: 1.0,
        }
    }

    pub fn downsample(dx: f32, dy: f32) -> Self {
        Self {
            u_step: [dx, dy],
            u_mode: 0.0,
            u_weight: 1.0,
        }
    }

    pub fn upsample(dx: f32, dy: f32, weight: f32) -> Self {
        Self {
            u_step: [dx, dy],
            u_mode: 1.0,
            u_weight: weight,
        }
    }
}

/// Uniforms del denoiser espacio-temporal AMD FidelityFX™ (`assets/shaders/ffx_denoise.wgsl`, 16 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct FfxDenoiseUniforms {
    pub u_texel: [f32; 2],
    /// `0.0` = passthrough exacto, `1.0` = AMD FFX Denoiser activo.
    pub u_enable: f32,
    /// Factor de acumulación temporal (`0.0` si cámara en movimiento, `~0.18` en reposo).
    pub u_temporal_alpha: f32,
}

// Hecho por Favián M. Ramírez E. - 201810309
impl Default for FfxDenoiseUniforms {
    fn default() -> Self {
        Self {
            u_texel: [1.0 / 780.0, 1.0 / 580.0],
            u_enable: 0.0,
            u_temporal_alpha: 0.0,
        }
    }
}

/// Uniforms de composición AgX/ACES + bloom + SSAA + AMD FFX RCAS (`assets/shaders/compose.wgsl`, 48 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct ComposeUniforms {
    pub u_strength: f32,
    pub u_exposure: f32,
    pub u_scene_texel: [f32; 2],
    pub u_aa: f32,
    /// `0.0` = ACES, `1.0` = AgX.
    pub u_tonemap: f32,
    /// Contraste post-tonemap (`1.0` = neutro).
    pub u_contrast: f32,
    /// Saturación post-tonemap (`1.0` = neutro).
    pub u_saturation: f32,
    /// Nitidez AMD FidelityFX™ RCAS (`0.0` = off, `0.0..=1.0`).
    pub u_rcas_sharpness: f32,
    /// `1.0` si el denoiser AMD FFX está activo en el pipeline.
    pub u_ffx_denoise: f32,
    pub _pad: [f32; 2],
}

impl ComposeUniforms {
    pub fn for_scene_size(scene_w: u32, scene_h: u32, aa: u32) -> Self {
        Self {
            u_strength: HDR_BLOOM_STRENGTH as f32,
            u_exposure: HDR_EXPOSURE as f32,
            u_scene_texel: [1.0 / (scene_w.max(1) as f32), 1.0 / (scene_h.max(1) as f32)],
            u_aa: aa as f32,
            u_tonemap: 0.0,
            u_contrast: 1.0,
            u_saturation: 1.0,
            u_rcas_sharpness: 0.0,
            u_ffx_denoise: 0.0,
            _pad: [0.0; 2],
        }
    }
}

impl Default for ComposeUniforms {
    fn default() -> Self {
        Self::for_scene_size(780, 580, AA_SUPERSAMPLE_DEFAULT)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::mem::{offset_of, size_of};

    #[test]
    fn scene_uniforms_match_wgsl_layout_exactly() {
        assert_eq!(size_of::<SceneUniforms>(), 240);
        assert_eq!(offset_of!(SceneUniforms, u_cam_pos), 0);
        assert_eq!(offset_of!(SceneUniforms, u_cam_basis), 16);
        assert_eq!(offset_of!(SceneUniforms, u_m), 64);
        assert_eq!(offset_of!(SceneUniforms, u_horizon_r), 68);
        assert_eq!(offset_of!(SceneUniforms, u_focal), 72);
        assert_eq!(offset_of!(SceneUniforms, u_escape_r), 76);
        assert_eq!(offset_of!(SceneUniforms, u_steps), 80);
        assert_eq!(offset_of!(SceneUniforms, u_resolution), 88);
        assert_eq!(offset_of!(SceneUniforms, u_star_density), 96);
        assert_eq!(offset_of!(SceneUniforms, u_star_bg_density), 100);
        assert_eq!(offset_of!(SceneUniforms, u_star_bg_gain), 104);
        assert_eq!(offset_of!(SceneUniforms, u_nebula), 108);
        assert_eq!(offset_of!(SceneUniforms, u_redshift), 112);
        assert_eq!(offset_of!(SceneUniforms, u_stretch), 116);
        assert_eq!(offset_of!(SceneUniforms, u_disk_in), 120);
        assert_eq!(offset_of!(SceneUniforms, u_disk_out), 124);
        assert_eq!(offset_of!(SceneUniforms, u_disk_view), 128);
        assert_eq!(offset_of!(SceneUniforms, u_disk_temp), 132);
        assert_eq!(offset_of!(SceneUniforms, u_disk_gain), 136);
        assert_eq!(offset_of!(SceneUniforms, u_time), 140);
        assert_eq!(offset_of!(SceneUniforms, u_lens), 144);
        assert_eq!(offset_of!(SceneUniforms, u_grav), 148);
        assert_eq!(offset_of!(SceneUniforms, u_spin), 152);
        assert_eq!(offset_of!(SceneUniforms, u_grmhd_enabled), 156);
        assert_eq!(offset_of!(SceneUniforms, u_grmhd_params), 160);
        assert_eq!(offset_of!(SceneUniforms, u_grmhd_blend), 176);
        assert_eq!(offset_of!(SceneUniforms, u_star_catalog), 192);
        assert_eq!(offset_of!(SceneUniforms, u_jet_params), 208);
        assert_eq!(offset_of!(SceneUniforms, u_jet_extra), 224);
    }

    #[test]
    fn post_uniforms_match_wgsl_layout_exactly() {
        assert_eq!(size_of::<BrightUniforms>(), 16);
        assert_eq!(offset_of!(BrightUniforms, u_threshold), 0);
        assert_eq!(offset_of!(BrightUniforms, u_knee), 4);

        assert_eq!(size_of::<BlurUniforms>(), 16);
        assert_eq!(offset_of!(BlurUniforms, u_step), 0);

        assert_eq!(size_of::<FfxDenoiseUniforms>(), 16);
        assert_eq!(size_of::<ComposeUniforms>(), 48);
        assert_eq!(offset_of!(ComposeUniforms, u_strength), 0);
        assert_eq!(offset_of!(ComposeUniforms, u_exposure), 4);
        assert_eq!(offset_of!(ComposeUniforms, u_scene_texel), 8);
        assert_eq!(offset_of!(ComposeUniforms, u_aa), 16);
        assert_eq!(offset_of!(ComposeUniforms, u_tonemap), 20);
        assert_eq!(offset_of!(ComposeUniforms, u_contrast), 24);
        assert_eq!(offset_of!(ComposeUniforms, u_saturation), 28);
        assert_eq!(offset_of!(ComposeUniforms, u_rcas_sharpness), 32);
        assert_eq!(offset_of!(ComposeUniforms, u_ffx_denoise), 36);
    }
}
