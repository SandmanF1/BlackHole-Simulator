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

//! Estado y dinámica de la nave (port exacto de `src/physics/ship.js`).

use core::f64::consts::PI;

use crate::checks::{assert_finite, assert_positive_m, PhysicsError, PhysicsResult};
use crate::config::{
    FUEL_BURN_RATE, FUEL_MAX_KG, HULL_DAMAGE_RATE, M, RS, SHIP_SPAWN_R, THRUST_MAX,
    TIDAL_DESTROY_R, TIDAL_WARN_R,
};
use crate::gravity::propagate_ship;
use crate::observables::{tidal_warning, TidalOpts};
use crate::rng::{rng_next, stream_state};
use crate::vec::Vec3;

pub type Mat3 = [[f64; 3]; 3];

pub const IDENTITY_ORIENT: Mat3 = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

#[inline]
fn rot_x(v: Vec3, i: f64) -> Vec3 {
    let c = i.cos();
    let s = i.sin();
    [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]
}

/// Opciones de spawn orbital de la nave (`create_ship`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ShipSpawnOpts {
    pub r: f64,
    pub e: f64,
    pub inclination: f64,
    pub at_rest: bool,
}

impl Default for ShipSpawnOpts {
    fn default() -> Self {
        Self {
            r: SHIP_SPAWN_R,
            e: 0.0,
            inclination: 0.0,
            at_rest: false,
        }
    }
}

/// Telemetría congelada de la última señal emitida en captura o destrucción.
#[derive(Debug, Clone, Copy, PartialEq)]
// Hecho por Favián M. Ramírez E. - 201810309
pub struct LastSignal {
    pub pos: Vec3,
    pub r: f64,
    pub time: f64,
}

/// Estado completo de la nave (dato puro).
#[derive(Debug, Clone, PartialEq)]
pub struct Ship {
    pub pos: Vec3,
    pub vel: Vec3,
    pub orient: Mat3,
    pub fuel: f64,
    pub thrust: f64,
    pub alive: bool,
    pub time: f64,
    pub coord_time: f64,
    pub last_signal: Option<LastSignal>,
    pub damage: f64,
}

/// Comandos de propulsión por tick (convención ROS REP-103: ejes en `[-1, 1]`, `brake` en `[0, 1]`).
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct ThrustCommands {
    pub thrust_forward: f64,
    pub thrust_left: f64,
    pub thrust_up: f64,
    pub brake: f64,
}

/// Opciones de casco/captura/mareas para `step_ship`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct HullOpts {
    pub horizon_r: Option<f64>,
    pub tidal: bool,
    pub warn_r: f64,
    pub destroy_r: f64,
}

impl Default for HullOpts {
    fn default() -> Self {
        Self {
            horizon_r: Some(RS),
            tidal: false,
            warn_r: TIDAL_WARN_R,
            destroy_r: TIDAL_DESTROY_R,
        }
    }
}

pub fn validate_hull_opts(opts: HullOpts) -> PhysicsResult<HullOpts> {
    if let Some(hr) = opts.horizon_r {
        if !hr.is_finite() || hr <= 0.0 {
            return Err(PhysicsError::new(format!(
                "horizonR debe ser finito y > 0 o null, recibido: {hr}"
            )));
        }
    }
    if opts.tidal {
        if !opts.warn_r.is_finite() || opts.warn_r <= 0.0 {
            return Err(PhysicsError::new(format!(
                "warnR debe ser finito y > 0, recibido: {}",
                opts.warn_r
            )));
        }
        if !opts.destroy_r.is_finite() || opts.destroy_r <= 0.0 {
            return Err(PhysicsError::new(format!(
                "destroyR debe ser finito y > 0, recibido: {}",
                opts.destroy_r
            )));
        }
        if opts.destroy_r >= opts.warn_r {
            return Err(PhysicsError::new(format!(
                "opts de marea exigen destroyR < warnR, recibido destroyR = {}, warnR = {}",
                opts.destroy_r, opts.warn_r
            )));
        }
    }
    Ok(opts)
}

pub fn assert_orient(orient: &Mat3) -> PhysicsResult<()> {
    for (i, row) in orient.iter().enumerate() {
        for (j, &val) in row.iter().enumerate() {
            if !val.is_finite() {
                return Err(PhysicsError::new(format!(
                    "orient[{i}][{j}] no es finito: {val}"
                )));
            }
        }
    }
    Ok(())
}

fn assert_commands(cmd: &ThrustCommands) -> PhysicsResult<()> {
    for (name, val, lo) in [
        ("thrustForward", cmd.thrust_forward, -1.0),
        ("thrustLeft", cmd.thrust_left, -1.0),
        ("thrustUp", cmd.thrust_up, -1.0),
        ("brake", cmd.brake, 0.0),
    ] {
        if !val.is_finite() || val < lo || val > 1.0 {
            return Err(PhysicsError::new(format!(
                "{name} debe ser un nivel finito en [{lo},1], recibido: {val}"
            )));
        }
    }
    Ok(())
}

fn assert_ship_state(ship: &Ship) -> PhysicsResult<()> {
    for (i, &c) in ship.pos.iter().enumerate() {
        if !c.is_finite() {
            return Err(PhysicsError::new(format!("ship.pos[{i}] no es finito: {c}")));
        }
    }
    for (i, &c) in ship.vel.iter().enumerate() {
        if !c.is_finite() {
            return Err(PhysicsError::new(format!("ship.vel[{i}] no es finito: {c}")));
        }
    }
    if !ship.fuel.is_finite() || ship.fuel < 0.0 {
        return Err(PhysicsError::new(format!(
            "ship.fuel debe ser finito y >= 0, recibido: {}",
            ship.fuel
        )));
    }
    if !ship.time.is_finite() || ship.time < 0.0 {
        return Err(PhysicsError::new(format!(
            "ship.time debe ser finito y >= 0, recibido: {}",
            ship.time
        )));
    }
    if !ship.coord_time.is_finite() || ship.coord_time < 0.0 {
        return Err(PhysicsError::new(format!(
            "ship.coordTime debe ser finito y >= 0, recibido: {}",
            ship.coord_time
        )));
    }
    if !ship.damage.is_finite() || ship.damage < 0.0 || ship.damage > 1.0 {
        return Err(PhysicsError::new(format!(
            "ship.damage debe ser finito en [0,1], recibido: {}",
            ship.damage
        )));
    }
    assert_orient(&ship.orient)
}

/// Crea la nave en órbita (periastro `r`, excentricidad `e`, inclinación `i`); determinista por semilla.
pub fn create_ship(seed: u32, opts: ShipSpawnOpts) -> PhysicsResult<Ship> {
    assert_finite(opts.r, "r")?;
    assert_finite(opts.e, "e")?;
    assert_finite(opts.inclination, "inclination")?;
    if opts.r <= 0.0 {
        return Err(PhysicsError::new(format!(
            "r debe ser > 0, recibido: {}",
            opts.r
        )));
    }
    if opts.e < 0.0 {
        return Err(PhysicsError::new(format!(
            "e debe ser >= 0, recibido: {}",
            opts.e
        )));
    }
    if opts.inclination < 0.0 || opts.inclination > PI {
        return Err(PhysicsError::new(format!(
            "inclination debe estar en [0, π], recibido: {}",
            opts.inclination
        )));
    }
    if opts.at_rest && opts.e != 0.0 {
        return Err(PhysicsError::new(format!(
            "opts.atRest (caída radial L=0) exige e = 0, recibido e = {}",
            opts.e
        )));
    }

    let u = rng_next(stream_state(seed, "ship")?).value;
    let phi0 = 2.0 * PI * u;
    let radial = [phi0.cos(), phi0.sin(), 0.0];
    let vel_eq = if opts.at_rest {
        [0.0, 0.0, 0.0]
    } else {
        let tangential = [-phi0.sin(), phi0.cos(), 0.0];
        let p = opts.r * (1.0 + opts.e);
        let denom = p - M * (3.0 + opts.e * opts.e);
        if denom <= 0.0 {
            return Err(PhysicsError::new(format!(
                "spawn sin geodésica: p = {p} debe ser > M(3+e²) = {} (L² <= 0)",
                M * (3.0 + opts.e * opts.e)
            )));
        }
        let l2 = (p * p * M) / denom;
        let v_tan = l2.sqrt() / opts.r;
        [v_tan * tangential[0], v_tan * tangential[1], 0.0]
    };

    let pos = rot_x([opts.r * radial[0], opts.r * radial[1], 0.0], opts.inclination);
    let vel = rot_x(vel_eq, opts.inclination);

    Ok(Ship {
        pos,
        vel,
        orient: IDENTITY_ORIENT,
        fuel: FUEL_MAX_KG,
        thrust: 0.0,
        alive: true,
        time: 0.0,
        coord_time: 0.0,
        last_signal: None,
        damage: 0.0,
    })
}

/// Aceleración de empuje en coordenadas mundo para un frame de comandos.
pub fn ship_thrust_accel(
    commands: &ThrustCommands,
    orient: &Mat3,
    v: Vec3,
) -> PhysicsResult<Vec3> {
    assert_commands(commands)?;
    assert_orient(orient)?;
    for (i, &c) in v.iter().enumerate() {
        if !c.is_finite() {
            return Err(PhysicsError::new(format!("v[{i}] no es finito: {c}")));
        }
    }
    let mut a = [0.0, 0.0, 0.0];
    let levels = [commands.thrust_forward, commands.thrust_left, commands.thrust_up];
    for (j, &lv) in levels.iter().enumerate() {
        let k = THRUST_MAX * lv;
        a[0] += k * orient[0][j];
        a[1] += k * orient[1][j];
        a[2] += k * orient[2][j];
    }
    if commands.brake > 0.0 {
        let speed = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
        if speed > 0.0 {
            let k = (THRUST_MAX * commands.brake) / speed;
            a[0] -= k * v[0];
            a[1] -= k * v[1];
            a[2] -= k * v[2];
        }
    }
    Ok(a)
}

/// Un tick de la nave: RK4 + empuje + combustible + captura/daño de mareas.
pub fn step_ship(
    ship: &Ship,
    dt: f64,
    commands: &ThrustCommands,
    m: f64,
    opts: HullOpts,
    orient_override: Option<&Mat3>,
) -> PhysicsResult<Ship> {
    assert_ship_state(ship)?;
    assert_positive_m(m)?;
    if !dt.is_finite() || dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "dt debe ser finito y > 0, recibido: {dt}"
        )));
    }
    validate_hull_opts(opts)?;

    if !ship.alive {
        return Ok(ship.clone());
    }

    let orient = orient_override.unwrap_or(&ship.orient);
    let a = if ship.fuel > 0.0 {
        ship_thrust_accel(commands, orient, ship.vel)?
    } else {
        [0.0, 0.0, 0.0]
    };

    let state6 = [
        ship.pos[0],
        ship.pos[1],
        ship.pos[2],
        ship.vel[0],
        ship.vel[1],
        ship.vel[2],
    ];
    let out = propagate_ship(&state6, dt, Some(a), m, opts.horizon_r)?;
    let a_mag = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt() / THRUST_MAX;
    let fuel = (ship.fuel - FUEL_BURN_RATE * a_mag * dt).max(0.0);
    let time = ship.time + dt;
    let coord_time = ship.coord_time + out.state[6];
    let pos = [out.state[0], out.state[1], out.state[2]];
    let vel = [out.state[3], out.state[4], out.state[5]];
    let r_new = (pos[0] * pos[0] + pos[1] * pos[1] + pos[2] * pos[2]).sqrt();

    let mut damage = ship.damage;
    let mut last_signal = ship.last_signal;
    let mut alive = true;

    if opts.tidal {
        let w = tidal_warning(
            r_new,
            m,
            TidalOpts {
                warn_r: opts.warn_r,
                destroy_r: opts.destroy_r,
            },
        )?;
        if r_new < opts.destroy_r || damage + HULL_DAMAGE_RATE * w * dt >= 1.0 {
            alive = false;
            damage = 1.0;
            if last_signal.is_none() {
                last_signal = Some(LastSignal {
                    pos,
                    r: r_new,
                    time,
                });
            }
        } else {
            damage += HULL_DAMAGE_RATE * w * dt;
        }
    }

    if alive && out.captured {
        return Ok(Ship {
            pos,
            vel,
            orient: ship.orient,
            fuel,
            thrust: a_mag,
            alive: false,
            time,
            coord_time,
            last_signal: Some(LastSignal {
                pos,
                r: r_new,
                time,
            }),
            damage,
        });
    }

    Ok(Ship {
        pos,
        vel,
        orient: ship.orient,
        fuel,
        thrust: a_mag,
        alive,
        time,
        coord_time,
        last_signal,
        damage,
    })
}

/// Evento de captura `"ship_consumed"` (solo transición `alive: true -> false`, 1× por vida).
pub fn ship_consumed_event(prev: &Ship, next: &Ship) -> Option<&'static str> {
    if prev.alive && !next.alive {
        Some("ship_consumed")
    } else {
        None
    }
}
