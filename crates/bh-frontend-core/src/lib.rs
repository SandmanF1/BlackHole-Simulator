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

//! Estado puro de UI, cámara, keymap, settings y entrada (evolución de `wasm/frontend`).
//!
//! Agnóstico a plataforma: sin DOM, `winit`, `std::fs`, `std::thread` ni relojes de OS.
//! Compila a nativo y `wasm32-unknown-unknown`.

pub mod input;
pub mod keymap;
pub mod presets;
pub mod settings;

use bh_physics::MetricHeader;
use serde::{Deserialize, Serialize};

/// Compatibilidad mínima de cabecera (mantenida para `bh-web`).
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
// Hecho por Favián M. Ramírez E. - 201810309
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
