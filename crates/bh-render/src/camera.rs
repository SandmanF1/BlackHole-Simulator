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

//! Cámara dinámica pura (port exacto de `src/render/camera.js`).
//!
//! Sin dependencias de plataforma (`wasm32`-safe).

use bh_physics::checks::{assert_vec3, PhysicsError, PhysicsResult};
use bh_physics::config::{
    CAM_AIM_PITCH_MAX, CAM_DAMP, CAM_FOLLOW_DIST, CAM_KEY_RATE, CAM_MOUSE_SENS, CAM_MOVE_SPEED,
    CAM_POS, CAM_WORLD_UP,
};
use bh_physics::state::Phase;
use bh_physics::vec::{v_add, v_cross, v_dot, v_norm_or_zero, v_scale, v_sub, Vec3};

#[inline]
fn nz(x: f64) -> f64 {
    if x == 0.0 {
        0.0
    } else {
        x
    }
}

#[inline]
fn col(basis: &[f64; 9], i: usize) -> Vec3 {
    [basis[i * 3], basis[i * 3 + 1], basis[i * 3 + 2]]
}

/// Modo de cámara: persecución de nave (`Ship`) o cámara libre (`Free`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CameraMode {
    Ship,
    Free,
}

/// Estado puro de la cámara.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CameraState {
    pub mode: CameraMode,
    pub pos: Vec3,
    /// Base ortonormal column-major `[right(3), up(3), fwd(3)]`.
    pub basis: [f64; 9],
    pub aim_x: f64,
    pub aim_y: f64,
}

/// Proyección mundo → pantalla en coordenadas normalizadas `[0, 1]`.
#[derive(Debug, Clone, Copy, PartialEq)]
// Hecho por Favián M. Ramírez E. - 201810309
pub struct ScreenProj {
    pub u: f64,
    pub v: f64,
    pub front: bool,
}

/// Entradas de control de cámara para un frame.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct CameraInput {
    pub thrust_forward: f64,
    pub thrust_left: f64,
    pub thrust_up: f64,
    pub mouse_dx: f64,
    pub mouse_dy: f64,
    pub cam_yaw: f64,
    pub cam_pitch: f64,
    pub camera_toggle: bool,
}

/// Base `lookAt` column-major mirando de `pos` hacia `target` con vector `up`.
pub fn look_at(pos: Vec3, target: Vec3, up: Vec3) -> PhysicsResult<[f64; 9]> {
    assert_vec3("lookAt: pos", &pos)?;
    assert_vec3("lookAt: target", &target)?;
    assert_vec3("lookAt: up", &up)?;
    let fwd = v_norm_or_zero(v_sub(target, pos));
    let right = v_norm_or_zero(v_cross(fwd, up));
    if v_dot(right, right) == 0.0 || !right[0].is_finite() {
        return Err(PhysicsError::new(
            "lookAt: cámara paralela al up (base degenerada)",
        ));
    }
    let upv = v_cross(right, fwd);
    Ok([
        nz(right[0]),
        nz(right[1]),
        nz(right[2]),
        nz(upv[0]),
        nz(upv[1]),
        nz(upv[2]),
        nz(fwd[0]),
        nz(fwd[1]),
        nz(fwd[2]),
    ])
}

/// Proyección mundo → pantalla (inversa exacta de la convención del shader `scene.wgsl`).
pub fn project_to_screen(
    pos: Vec3,
    cam_pos: Vec3,
    basis: &[f64; 9],
    focal: f64,
    aspect: f64,
) -> PhysicsResult<ScreenProj> {
    assert_vec3("projectToScreen: pos", &pos)?;
    assert_vec3("projectToScreen: camPos", &cam_pos)?;
    for (i, &b) in basis.iter().enumerate() {
        if !b.is_finite() {
            return Err(PhysicsError::new(format!(
                "projectToScreen: basis[{i}] no finito: {b}"
            )));
        }
    }
    if !focal.is_finite() || focal <= 0.0 {
        return Err(PhysicsError::new(format!(
            "projectToScreen: focal debe ser finito > 0, recibido: {focal}"
        )));
    }
    if !aspect.is_finite() || aspect <= 0.0 {
        return Err(PhysicsError::new(format!(
            "projectToScreen: aspect debe ser finito > 0, recibido: {aspect}"
        )));
    }
    let right = col(basis, 0);
    let up = col(basis, 1);
    let fwd = col(basis, 2);
    let d = v_sub(pos, cam_pos);
    let cx = v_dot(d, right);
    let cy = v_dot(d, up);
    let cz = v_dot(d, fwd);
    if !cz.is_finite() || cz <= 0.0 {
        return Ok(ScreenProj {
            u: 0.0,
            v: 0.0,
            front: false,
        });
    }
    let nx = focal * cx / cz;
    let ny = focal * cy / cz;
    Ok(ScreenProj {
        u: 0.5 + nx / (2.0 * aspect),
        v: 0.5 - ny / 2.0,
        front: true,
    })
}

fn rot_axis(v: Vec3, k: Vec3, a: f64) -> Vec3 {
    let c = a.cos();
    let s = a.sin();
    let kxv = v_cross(k, v);
    let kdv = v_dot(k, v);
    v_add(v_add(v_scale(v, c), v_scale(kxv, s)), v_scale(k, kdv * (1.0 - c)))
}

fn rotate_basis(basis: &[f64; 9], dx: f64, dy: f64) -> [f64; 9] {
    let right = col(basis, 0);
    let up = col(basis, 1);
    let fwd = col(basis, 2);
    let yaw = -dx * CAM_MOUSE_SENS;
    let pitch = -dy * CAM_MOUSE_SENS;
    let mut f = rot_axis(fwd, up, yaw);
    f = rot_axis(f, right, pitch);
    let mut u = rot_axis(up, up, yaw);
    u = rot_axis(u, right, pitch);
    let right2 = v_norm_or_zero(v_cross(f, u));
    let up2 = v_cross(right2, f);
    [
        nz(right2[0]),
        nz(right2[1]),
        nz(right2[2]),
        nz(up2[0]),
        nz(up2[1]),
        nz(up2[2]),
        nz(f[0]),
        nz(f[1]),
        nz(f[2]),
    ]
}

/// Estado inicial de cámara mirando al origen `[0, 0, 0]`.
pub fn create_camera(mode: CameraMode, pos: Vec3) -> PhysicsResult<CameraState> {
    assert_vec3("createCamera: pos", &pos)?;
    Ok(CameraState {
        mode,
        pos,
        basis: look_at(pos, [0.0, 0.0, 0.0], CAM_WORLD_UP)?,
        aim_x: 0.0,
        aim_y: 0.0,
    })
}

impl Default for CameraState {
    fn default() -> Self {
        create_camera(CameraMode::Free, CAM_POS).expect("cámara por defecto válida")
    }
}

/// Avanza la cámara un paso `dt >= 0` dados los inputs y la posición/fase de la nave.
pub fn update_camera(
    state: &CameraState,
    input: &CameraInput,
    ship_pos: Vec3,
    phase: Phase,
    dt: f64,
) -> PhysicsResult<CameraState> {
    assert_vec3("updateCamera: state.pos", &state.pos)?;
    assert_vec3("updateCamera: ship_pos", &ship_pos)?;
    if !dt.is_finite() || dt < 0.0 {
        return Err(PhysicsError::new(format!(
            "updateCamera: dt debe ser finito ≥ 0, recibido: {dt}"
        )));
    }

    let mut mode = state.mode;
    if input.camera_toggle && phase == Phase::Flying {
        mode = match mode {
            CameraMode::Ship => CameraMode::Free,
            CameraMode::Free => CameraMode::Ship,
        };
    }

    if mode == CameraMode::Ship {
        let r = v_dot(ship_pos, ship_pos).sqrt();
        if r == 0.0 {
            return Err(PhysicsError::new(
                "updateCamera: ship.pos en el origen (chase degenerado)",
            ));
        }
        let radial = v_scale(ship_pos, 1.0 / r);
        let target = v_sub(ship_pos, v_scale(radial, CAM_FOLLOW_DIST));
        let k = 1.0 - (-CAM_DAMP * dt).exp();
        let pos = v_add(state.pos, v_scale(v_sub(target, state.pos), k));
        let aim_x = state.aim_x + input.mouse_dx + input.cam_yaw * CAM_KEY_RATE * dt;
        let lim = CAM_AIM_PITCH_MAX / CAM_MOUSE_SENS;
        let aim_y = (state.aim_y + input.mouse_dy + input.cam_pitch * CAM_KEY_RATE * dt)
            .clamp(-lim, lim);
        let basis = rotate_basis(&look_at(pos, ship_pos, CAM_WORLD_UP)?, aim_x, aim_y);
        return Ok(CameraState {
            mode,
            pos,
            basis,
            aim_x,
            aim_y,
        });
    }

    let dx = input.mouse_dx + input.cam_yaw * CAM_KEY_RATE * dt;
    let dy = input.mouse_dy + input.cam_pitch * CAM_KEY_RATE * dt;
    let basis = rotate_basis(&state.basis, dx, dy);
    let right = col(&basis, 0);
    let up = col(&basis, 1);
    let fwd = col(&basis, 2);
    let step = CAM_MOVE_SPEED * dt;
    let delta = v_add(
        v_add(
            v_scale(fwd, input.thrust_forward * step),
            v_scale(right, input.thrust_left * step),
        ),
        v_scale(up, input.thrust_up * step),
    );
    let pos = v_add(state.pos, delta);
    Ok(CameraState {
        mode,
        pos,
        basis,
        aim_x: state.aim_x,
        aim_y: state.aim_y,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn look_at_and_project_center() {
        let cam = create_camera(CameraMode::Free, CAM_POS).unwrap();
        let proj = project_to_screen([0.0, 0.0, 0.0], cam.pos, &cam.basis, 1.5, 780.0 / 580.0)
            .unwrap();
        assert!(proj.front);
        assert!((proj.u - 0.5).abs() < 1e-12);
        assert!((proj.v - 0.5).abs() < 1e-12);
    }

    #[test]
    fn camera_mode_toggle_only_in_flying() {
        let cam = create_camera(CameraMode::Free, CAM_POS).unwrap();
        let inp = CameraInput {
            camera_toggle: true,
            ..CameraInput::default()
        };
        let boot_cam = update_camera(&cam, &inp, [10.0, 0.0, 0.0], Phase::Boot, 0.016).unwrap();
        assert_eq!(boot_cam.mode, CameraMode::Free);

        let fly_cam = update_camera(&cam, &inp, [10.0, 0.0, 0.0], Phase::Flying, 0.016).unwrap();
        assert_eq!(fly_cam.mode, CameraMode::Ship);
    }
}
