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

//! Estado de entrada (teclado + ratón) y generación pura de `ControlFrame`
//! para nave y cámara (evolución de `input` en `wasm/frontend/src/lib.rs`).

use std::collections::BTreeSet;

use bh_physics::ship::ThrustCommands;

use crate::keymap::{AxisName, EdgeAction, Keymap};

/// Frame de control consolidado para un tick (nave + cámara + acciones edge).
#[derive(Debug, Clone, Default, PartialEq)]
// Hecho por Favián M. Ramírez E. - 201810309
pub struct ControlFrame {
    pub thrust_forward: f64,
    pub thrust_left: f64,
    pub thrust_up: f64,
    pub brake: f64,
    pub cam_yaw: f64,
    pub cam_pitch: f64,
    pub mouse_dx: f64,
    pub mouse_dy: f64,
    pub edges: Vec<EdgeAction>,
}

impl ControlFrame {
    pub fn has_edge(&self, action: EdgeAction) -> bool {
        self.edges.contains(&action)
    }

    pub fn to_ship_commands(&self) -> ThrustCommands {
        ThrustCommands {
            thrust_forward: self.thrust_forward.clamp(-1.0, 1.0),
            thrust_left: self.thrust_left.clamp(-1.0, 1.0),
            thrust_up: self.thrust_up.clamp(-1.0, 1.0),
            brake: self.brake.clamp(0.0, 1.0),
        }
    }
}

/// Acumulador de estado de entrada agnóstico a plataforma (sin DOM ni `winit`).
#[derive(Debug, Clone, Default)]
pub struct InputState {
    held: BTreeSet<String>,
    pending_edges: Vec<EdgeAction>,
    mouse_dx: f64,
    mouse_dy: f64,
}

impl InputState {
    pub fn key_down(&mut self, code: &str, keymap: &Keymap) {
        let newly_pressed = self.held.insert(code.to_string());
        if newly_pressed {
            if let Some(&action) = keymap.edges.get(code) {
                self.pending_edges.push(action);
            }
        }
    }

    pub fn key_up(&mut self, code: &str) {
        self.held.remove(code);
    }

    pub fn add_mouse_delta(&mut self, dx: f64, dy: f64) {
        if dx.is_finite() {
            self.mouse_dx += dx;
        }
        if dy.is_finite() {
            self.mouse_dy += dy;
        }
    }

    pub fn clear_all(&mut self) {
        self.held.clear();
        self.pending_edges.clear();
        self.mouse_dx = 0.0;
        self.mouse_dy = 0.0;
    }

    /// Consume los deltas de ratón y edges pendientes y construye el `ControlFrame` del frame.
    pub fn take_frame(&mut self, keymap: &Keymap) -> ControlFrame {
        let mut frame = ControlFrame {
            mouse_dx: self.mouse_dx,
            mouse_dy: self.mouse_dy,
            edges: core::mem::take(&mut self.pending_edges),
            ..ControlFrame::default()
        };
        self.mouse_dx = 0.0;
        self.mouse_dy = 0.0;

        for code in &self.held {
            if let Some(binding) = keymap.axes.get(code) {
                let s = f64::from(binding.sign);
                match binding.axis {
                    AxisName::ThrustForward => frame.thrust_forward += s,
                    AxisName::ThrustLeft => frame.thrust_left += s,
                    AxisName::ThrustUp => frame.thrust_up += s,
                    AxisName::CamYaw => frame.cam_yaw += s,
                    AxisName::CamPitch => frame.cam_pitch += s,
                }
            }
            if code == &keymap.brake {
                frame.brake = 1.0;
            }
        }
        frame.thrust_forward = frame.thrust_forward.clamp(-1.0, 1.0);
        frame.thrust_left = frame.thrust_left.clamp(-1.0, 1.0);
        frame.thrust_up = frame.thrust_up.clamp(-1.0, 1.0);
        frame.cam_yaw = frame.cam_yaw.clamp(-1.0, 1.0);
        frame.cam_pitch = frame.cam_pitch.clamp(-1.0, 1.0);
        frame
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_axes_edges_and_mouse_deltas() {
        let km = Keymap::default();
        let mut inp = InputState::default();

        inp.key_down("KeyW", &km);
        inp.key_down("KeyC", &km);
        inp.key_down("KeyC", &km); // repetición no debe duplicar edge
        inp.add_mouse_delta(12.5, -4.0);

        let f1 = inp.take_frame(&km);
        assert_eq!(f1.thrust_forward, 1.0);
        assert_eq!(f1.edges, vec![EdgeAction::CameraToggle]);
        assert_eq!(f1.mouse_dx, 12.5);
        assert_eq!(f1.mouse_dy, -4.0);

        // Siguiente frame: W sigue mantenida, pero mouse y edge se consumieron.
        let f2 = inp.take_frame(&km);
        assert_eq!(f2.thrust_forward, 1.0);
        assert!(f2.edges.is_empty());
        assert_eq!(f2.mouse_dx, 0.0);

        // Teclas opuestas se cancelan.
        inp.key_down("KeyS", &km);
        let f3 = inp.take_frame(&km);
        assert_eq!(f3.thrust_forward, 0.0);
    }
}
