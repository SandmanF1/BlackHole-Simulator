//! Motor de renderizado `wgpu` + WGSL (5 pasadas HDR + texturas 3D).
//!
//! Agnóstico a plataforma: sin `winit` ni `std::fs`; acepta cualquier
//! `wgpu::Device`/`Queue`/`Surface` (Vulkan nativo o WebGPU).

pub mod camera;
pub mod fluid2d;
pub mod pipeline;
pub mod star_catalog;
pub mod uniforms;

pub use bh_physics::MetricHeader;
pub use wgpu;

/// Fuentes WGSL compartidas como única fuente de verdad desde `assets/shaders/`.
pub mod shaders {
    pub const SCENE_WGSL: &str = include_str!("../../../assets/shaders/scene.wgsl");
    pub const BRIGHT_WGSL: &str = include_str!("../../../assets/shaders/bright.wgsl");
    pub const BLUR_WGSL: &str = include_str!("../../../assets/shaders/blur.wgsl");
    pub const COMPOSE_WGSL: &str = include_str!("../../../assets/shaders/compose.wgsl");
    pub const FLUID2D_STEP_WGSL: &str = include_str!("../../../assets/shaders/fluid2d_step.wgsl");
}

/// Devuelve los 5 shaders WGSL embebidos (4 pasadas render + 1 compute shader fluido 2D).
pub fn shader_sources() -> [&'static str; 5] {
    [
        shaders::SCENE_WGSL,
        shaders::BRIGHT_WGSL,
        shaders::BLUR_WGSL,
        shaders::COMPOSE_WGSL,
        shaders::FLUID2D_STEP_WGSL,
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
