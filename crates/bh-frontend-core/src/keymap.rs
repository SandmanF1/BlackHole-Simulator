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

//! Gestión de keybindings tipada, validación, detección de conflictos, remapeo y persistencia JSON
//! (evolución de `wasm/frontend/src/lib.rs`, 100% `wasm32`-safe).

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

pub const KEYMAP_VERSION: u32 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AxisName {
    ThrustForward,
    ThrustLeft,
    ThrustUp,
    CamYaw,
    CamPitch,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct AxisBinding {
    pub axis: AxisName,
    pub sign: i8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EdgeAction {
    CameraToggle,
    Pause,
    Confirm,
    Restart,
    Preset1,
    Preset2,
    Preset3,
    Preset4,
    MuteToggle,
    PhysicsToggle,
    OverlayToggle,
    LensToggle,
    GravToggle,
    ExportToggle,
    PanelToggle,
}

/// Mapa de controles persistible en JSON.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Keymap {
    pub version: u32,
    pub axes: BTreeMap<String, AxisBinding>,
    pub edges: BTreeMap<String, EdgeAction>,
    pub brake: String,
}

impl Default for Keymap {
    fn default() -> Self {
        let mut axes = BTreeMap::new();
        for (code, axis, sign) in [
            ("KeyW", AxisName::ThrustForward, 1),
            ("KeyS", AxisName::ThrustForward, -1),
            ("KeyA", AxisName::ThrustLeft, 1),
            ("KeyD", AxisName::ThrustLeft, -1),
            ("Space", AxisName::ThrustUp, 1),
            ("KeyX", AxisName::ThrustUp, -1),
            ("ArrowRight", AxisName::CamYaw, 1),
            ("ArrowLeft", AxisName::CamYaw, -1),
            ("ArrowUp", AxisName::CamPitch, -1),
            ("ArrowDown", AxisName::CamPitch, 1),
        ] {
            axes.insert(code.to_string(), AxisBinding { axis, sign });
        }

        let mut edges = BTreeMap::new();
        for (code, action) in [
            ("KeyC", EdgeAction::CameraToggle),
            ("KeyP", EdgeAction::Pause),
            ("Enter", EdgeAction::Confirm),
            ("KeyR", EdgeAction::Restart),
            ("Digit1", EdgeAction::Preset1),
            ("Digit2", EdgeAction::Preset2),
            ("Digit3", EdgeAction::Preset3),
            ("Digit4", EdgeAction::Preset4),
            ("KeyM", EdgeAction::MuteToggle),
            ("KeyF", EdgeAction::PhysicsToggle),
            ("KeyO", EdgeAction::OverlayToggle),
            ("KeyL", EdgeAction::LensToggle),
            ("KeyG", EdgeAction::GravToggle),
            ("KeyE", EdgeAction::ExportToggle),
            ("F1", EdgeAction::PanelToggle),
        ] {
            edges.insert(code.to_string(), action);
        }

        Self {
            version: KEYMAP_VERSION,
            axes,
            edges,
            brake: "ShiftLeft".to_string(),
        }
    }
}

impl Keymap {
    pub fn validate(&self) -> Result<(), String> {
        if self.version != KEYMAP_VERSION {
            return Err(format!(
                "keymap versión inválida: {} (esperada {KEYMAP_VERSION})",
                self.version
            ));
        }
        if self.brake.trim().is_empty() {
            return Err("keymap.brake no puede estar vacío".into());
        }
        for (code, b) in &self.axes {
            if code.trim().is_empty() {
                return Err("keymap.axes contiene código vacío".into());
            }
            if b.sign != 1 && b.sign != -1 {
                return Err(format!("signo inválido {} para eje '{code}'", b.sign));
            }
        }
        for code in self.edges.keys() {
            if code.trim().is_empty() {
                return Err("keymap.edges contiene código vacío".into());
            }
        }
        Ok(())
    }

    /// Devuelve códigos de tecla asignados a más de una función (eje/edge/brake).
    pub fn conflicts(&self) -> Vec<String> {
        let mut seen = BTreeSet::new();
        let mut dup = BTreeSet::new();
        for code in self.axes.keys() {
            if !seen.insert(code.as_str()) {
                dup.insert(code.clone());
            }
        }
        for code in self.edges.keys() {
            if !seen.insert(code.as_str()) {
                dup.insert(code.clone());
            }
        }
        if !seen.insert(self.brake.as_str()) {
            dup.insert(self.brake.clone());
        }
        dup.into_iter().collect()
    }

    /// Remapea una acción edge a un nuevo código de tecla, limpiando la asignación previa.
    pub fn remap_edge(&mut self, action: EdgeAction, new_code: &str) -> Result<(), String> {
        if new_code.trim().is_empty() {
            return Err("new_code no puede estar vacío".into());
        }
        self.edges.retain(|_, a| *a != action);
        self.edges.insert(new_code.to_string(), action);
        self.validate()
    }

    /// Etiqueta legible para mostrar un código de tecla en la UI.
    pub fn key_label(code: &str) -> String {
        if let Some(rest) = code.strip_prefix("Key") {
            return rest.to_string();
        }
        if let Some(rest) = code.strip_prefix("Digit") {
            return rest.to_string();
        }
        match code {
            "Space" => "Espacio".into(),
            "ShiftLeft" | "ShiftRight" => "Shift".into(),
            "ArrowUp" => "↑".into(),
            "ArrowDown" => "↓".into(),
            "ArrowLeft" => "←".into(),
            "ArrowRight" => "→".into(),
            other => other.to_string(),
        }
    }

    pub fn to_json(&self) -> Result<String, String> {
        self.validate()?;
        serde_json::to_string_pretty(self).map_err(|e| format!("keymap serialize: {e}"))
    }

    pub fn from_json(raw: &str) -> Result<Self, String> {
        let map: Self =
            serde_json::from_str(raw).map_err(|e| format!("keymap JSON inválido: {e}"))?;
        map.validate()?;
        Ok(map)
    }
}

#[cfg(test)]
// Hecho por Favián M. Ramírez E. - 201810309
mod tests {
    use super::*;

    #[test]
    fn default_keymap_is_valid_conflict_free_and_roundtrips() {
        let km = Keymap::default();
        km.validate().unwrap();
        assert!(km.conflicts().is_empty());

        let json = km.to_json().unwrap();
        let back = Keymap::from_json(&json).unwrap();
        assert_eq!(km, back);
    }

    #[test]
    fn remap_and_conflict_detection() {
        let mut km = Keymap::default();
        km.remap_edge(EdgeAction::Pause, "KeyW").unwrap();
        assert_eq!(km.conflicts(), vec!["KeyW".to_string()]);
        assert_eq!(Keymap::key_label("KeyW"), "W");
        assert_eq!(Keymap::key_label("Space"), "Espacio");
    }
}
