//! Stub `wasm32-unknown-unknown` que verifica en CI que `bh-physics`,
//! `bh-render` y `bh-frontend-core` nunca rompen compatibilidad WASM.

use bh_frontend_core::FrontendConfig;
use bh_physics::MetricHeader;
use bh_render::shader_sources;

/// Verifica en tiempo de compilación y ejecución que los 3 crates núcleo
/// son accesibles y libres de dependencias de OS.
pub fn wasm_bridge_smoke() -> (MetricHeader, FrontendConfig, usize) {
    (
        MetricHeader::default(),
        FrontendConfig::default(),
        shader_sources().len(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wasm_bridge_smoke_links_core_crates() {
        let (metric, cfg, n_shaders) = wasm_bridge_smoke();
        assert_eq!(metric.mass, cfg.mass);
        assert_eq!(n_shaders, 4);
    }
}
