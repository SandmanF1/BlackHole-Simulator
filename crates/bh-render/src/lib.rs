//! Motor de renderizado `wgpu` + WGSL (5 pasadas HDR + texturas 3D).
//!
//! Agnóstico a plataforma: sin `winit` ni `std::fs`; acepta cualquier
//! `wgpu::Device`/`Queue`/`Surface` (Vulkan nativo o WebGPU).
//! El pipeline completo llega en el hito R2.

pub use bh_physics::MetricHeader;

/// Fuentes WGSL compartidas como única fuente de verdad desde `assets/shaders/`.
pub mod shaders {
    pub const SCENE_WGSL: &str = include_str!("../../../assets/shaders/scene.wgsl");
    pub const BRIGHT_WGSL: &str = include_str!("../../../assets/shaders/bright.wgsl");
    pub const BLUR_WGSL: &str = include_str!("../../../assets/shaders/blur.wgsl");
    pub const COMPOSE_WGSL: &str = include_str!("../../../assets/shaders/compose.wgsl");
}

/// Verifica que un módulo WGSL es aceptado por el backend de render (stub R0).
pub fn shader_sources() -> [&'static str; 4] {
    [
        shaders::SCENE_WGSL,
        shaders::BRIGHT_WGSL,
        shaders::BLUR_WGSL,
        shaders::COMPOSE_WGSL,
    ]
}

/// Re-exporta `wgpu` para que consumidores compartan exactamente la misma versión.
pub use wgpu;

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
