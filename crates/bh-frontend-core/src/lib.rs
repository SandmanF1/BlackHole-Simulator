//! Estado puro de UI, cámara, keymap y presets (evolución de `wasm/frontend`).
//!
//! Agnóstico a plataforma: sin DOM, `std::fs`, `std::thread` ni relojes de OS.
//! Compila a nativo y `wasm32-unknown-unknown`.

use bh_physics::MetricHeader;
use serde::{Deserialize, Serialize};

/// Estado mínimo de configuración de vista (stub R0).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct FrontendConfig {
    pub spin: f32,
    pub mass: f32,
}

impl Default for FrontendConfig {
    fn default() -> Self {
        let m = MetricHeader::default();
        Self {
            spin: m.spin,
            mass: m.mass,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_config_roundtrips_json() {
        let cfg = FrontendConfig::default();
        let json = serde_json::to_string(&cfg).expect("serialize");
        let back: FrontendConfig = serde_json::from_str(&json).expect("deserialize");
        assert_eq!(cfg, back);
    }
}
