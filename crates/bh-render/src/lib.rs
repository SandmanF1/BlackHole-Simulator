//! Motor de renderizado `wgpu` + WGSL (5 pasadas HDR + texturas 3D).
//!
//! Agnóstico a plataforma: sin `winit` ni `std::fs`; acepta cualquier
//! `wgpu::Device`/`Queue`/`Surface` (Vulkan nativo o WebGPU).

pub mod camera;
pub mod fluid2d;
pub mod fluid3d;
pub mod pipeline;
pub mod star_catalog;
pub mod uniforms;

pub use bh_physics::MetricHeader;
pub use wgpu;

/// Fuentes WGSL compartidas como única fuente de verdad desde `assets/shaders/`.
pub mod shaders {
    pub const SCENE_WGSL: &str = include_str!("../../../assets/shaders/scene.wgsl");
    pub const FFX_DENOISE_WGSL: &str = include_str!("../../../assets/shaders/ffx_denoise.wgsl");
    pub const BRIGHT_WGSL: &str = include_str!("../../../assets/shaders/bright.wgsl");
    pub const BLUR_WGSL: &str = include_str!("../../../assets/shaders/blur.wgsl");
    pub const COMPOSE_WGSL: &str = include_str!("../../../assets/shaders/compose.wgsl");
    pub const FLUID2D_STEP_WGSL: &str = include_str!("../../../assets/shaders/fluid2d_step.wgsl");
    pub const FLUID3D_WGSL: &str = include_str!("../../../assets/shaders/fluid3d.wgsl");
}

/// Devuelve los 7 shaders WGSL embebidos (5 pasadas render incluyendo AMD FFX Denoiser + compute fluidos 2D/3D).
pub fn shader_sources() -> [&'static str; 7] {
    [
        shaders::SCENE_WGSL,
        shaders::FFX_DENOISE_WGSL,
        shaders::BRIGHT_WGSL,
        shaders::BLUR_WGSL,
        shaders::COMPOSE_WGSL,
        shaders::FLUID2D_STEP_WGSL,
        shaders::FLUID3D_WGSL,
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_wgsl_shaders_are_non_empty() {
        for src in shader_sources() {
            assert!(!src.trim().is_empty());
        }
    }
}
