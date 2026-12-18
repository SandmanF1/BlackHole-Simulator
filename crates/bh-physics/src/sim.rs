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

//! Simulación de vuelo: composición pura del tick con orden canónico de fases
//! (port exacto de `src/physics/sim.js`).

use crate::checks::{PhysicsError, PhysicsResult};
use crate::config::{CAPTURE_FLASH_TICKS, DT_SIM, M, MAX_TICKS_PER_FRAME, RS};
use crate::gravity::{ship_ang_mom, ship_energy};
use crate::observables::{grav_redshift, tidal_magnitude, time_dilation};
use crate::ship::{
    assert_orient, create_ship, ship_consumed_event, step_ship, validate_hull_opts, HullOpts, Mat3,
    Ship, ShipSpawnOpts, ThrustCommands,
};
use crate::state::{create_state, transition, Phase, PhaseCommand, SimState};

/// Opciones combinadas para `create_sim` (spawn + casco/mareas).
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct SimOpts {
    pub spawn: ShipSpawnOpts,
    pub hull: HullOpts,
}

/// Observables mínimos del tick.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SimObs {
    pub r: f64,
}

/// Estado completo del simulador.
#[derive(Debug, Clone, PartialEq)]
pub struct Sim {
    pub state: SimState,
    pub ship: Ship,
    pub obs: SimObs,
    pub events: Vec<&'static str>,
    pub hull_opts: HullOpts,
}

/// Entrada de un tick de `step_sim`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FrameInput {
    pub commands: ThrustCommands,
    pub dt: f64,
    pub phase_command: Option<PhaseCommand>,
    pub orient: Option<Mat3>,
}

impl Default for FrameInput {
    fn default() -> Self {
        Self {
            commands: ThrustCommands::default(),
            dt: DT_SIM,
            phase_command: None,
            orient: None,
        }
    }
}

/// Telemetría proyectada para HUD/render.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Telemetry {
    pub r: f64,
    pub v: f64,
    pub z_grav: f64,
    pub dilation: f64,
    pub tidal: f64,
    pub fuel: f64,
    pub phase: Phase,
    pub mission_time: f64,
    pub proper_time: f64,
    pub l: f64,
    pub energy: f64,
}

/// DTO de solo lectura del último tick.
#[derive(Debug, Clone, PartialEq)]
pub struct SimSnapshot {
    pub seed: u32,
    pub tick: u64,
    pub sim_time: f64,
    pub phase: Phase,
    pub ship: Ship,
    pub r: f64,
    pub events: Vec<&'static str>,
    pub telemetry: Telemetry,
    pub capture_tick: i64,
}

/// Crea el simulador inicial en fase `Boot`.
pub fn create_sim(seed: u32, opts: SimOpts) -> PhysicsResult<Sim> {
    let ship = create_ship(seed, opts.spawn)?;
    let hull_opts = validate_hull_opts(opts.hull)?;
    let ship_vec = [
        ship.pos[0],
        ship.pos[1],
        ship.pos[2],
        ship.vel[0],
        ship.vel[1],
        ship.vel[2],
    ];
    let state = create_state(seed, ship_vec)?;
    let r = (ship.pos[0] * ship.pos[0] + ship.pos[1] * ship.pos[1] + ship.pos[2] * ship.pos[2])
        .sqrt();
    Ok(Sim {
        state,
        ship,
        obs: SimObs { r },
        events: Vec::new(),
        hull_opts,
    })
}

/// Un tick canónico del simulador (orden: comandos → física → observables → eventos → compactar).
pub fn step_sim(sim: &Sim, frame: &FrameInput) -> PhysicsResult<Sim> {
    if !frame.dt.is_finite() || frame.dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "frame.dt debe ser finito y > 0, recibido: {}",
            frame.dt
        )));
    }
    if let Some(cmd) = frame.phase_command {
        if cmd != PhaseCommand::Start {
            return Err(PhysicsError::new(
                "frame.phaseCommand solo admite None o Start (la captura la dispara la física)",
            ));
        }
    }
    if let Some(ref o) = frame.orient {
        assert_orient(o)?;
    }

    // 1. Comandos de fase.
    let mut state = if let Some(cmd) = frame.phase_command {
        transition(&sim.state, cmd)?
    } else {
        sim.state.clone()
    };

    // 2. Física nave (solo en Flying).
    let flying = state.phase == Phase::Flying;
    let ship = if flying {
        step_ship(
            &sim.ship,
            frame.dt,
            &frame.commands,
            M,
            sim.hull_opts,
            frame.orient.as_ref(),
        )?
    } else {
        sim.ship.clone()
    };

    // 3. Observables.
    let r = (ship.pos[0] * ship.pos[0] + ship.pos[1] * ship.pos[1] + ship.pos[2] * ship.pos[2])
        .sqrt();
    let obs = SimObs { r };

    // 4. Eventos (1× por vida).
    let events = match ship_consumed_event(&sim.ship, &ship) {
        Some(ev) => vec![ev],
        None => Vec::new(),
    };

    // 5. Compactar: el tick de muerte NO avanza tick/simTime.
    let ship_vec = [
        ship.pos[0],
        ship.pos[1],
        ship.pos[2],
        ship.vel[0],
        ship.vel[1],
        ship.vel[2],
    ];
    if !ship.alive && state.phase != Phase::Captured {
        state.ship = ship_vec;
        state.capture_tick = Some(state.tick);
        state = transition(&state, PhaseCommand::Capture)?;
    } else if flying {
        state.ship = ship_vec;
        state.tick += 1;
        state.sim_time += frame.dt;
    }

    Ok(Sim {
        state,
        ship,
        obs,
        events,
        hull_opts: sim.hull_opts,
    })
}

/// Telemetría pura del estado actual.
pub fn telemetry(sim: &Sim) -> PhysicsResult<Telemetry> {
    let r = sim.obs.r;
    let v = (sim.ship.vel[0] * sim.ship.vel[0]
        + sim.ship.vel[1] * sim.ship.vel[1]
        + sim.ship.vel[2] * sim.ship.vel[2])
        .sqrt();
    let dilation = if r >= RS { time_dilation(r, M)? } else { 0.0 };
    let l = ship_ang_mom(sim.ship.pos, sim.ship.vel)?;
    let energy = ship_energy(sim.ship.pos, sim.ship.vel, l, M)?;
    Ok(Telemetry {
        r,
        v,
        z_grav: grav_redshift(r, M)?,
        dilation,
        tidal: tidal_magnitude(r, M)?,
        fuel: sim.ship.fuel,
        phase: sim.state.phase,
        mission_time: sim.ship.coord_time,
        proper_time: sim.ship.time,
        l,
        energy,
    })
}

/// Snapshot completo de solo lectura del último tick.
pub fn sim_snapshot(sim: &Sim) -> PhysicsResult<SimSnapshot> {
    Ok(SimSnapshot {
        seed: sim.state.seed,
        tick: sim.state.tick,
        sim_time: sim.state.sim_time,
        phase: sim.state.phase,
        ship: sim.ship.clone(),
        r: sim.obs.r,
        events: sim.events.clone(),
        telemetry: telemetry(sim)?,
        capture_tick: sim.state.capture_tick.map_or(-1, |t| t as i64),
    })
}

/// Nivel del flash de captura: decaimiento lineal `1 -> 0` en `CAPTURE_FLASH_TICKS` frames.
pub fn capture_flash_level(frames: u32) -> f64 {
    (1.0 - f64::from(frames) / f64::from(CAPTURE_FLASH_TICKS)).clamp(0.0, 1.0)
}

// --- Acumulador de timestep fijo ---

const TICK_TOL: f64 = 1e-9;

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Accumulator {
    pub carry: f64,
}

#[derive(Debug, Clone, Copy, PartialEq)]
// Hecho por Favián M. Ramírez E. - 201810309
pub struct AccumulatorStep {
    pub ticks: u32,
    pub carry: f64,
}

pub fn advance_accumulator(
    state: Accumulator,
    elapsed: f64,
    max_ticks: u32,
) -> PhysicsResult<AccumulatorStep> {
    if !state.carry.is_finite() {
        return Err(PhysicsError::new(format!(
            "advanceAccumulator: estado inválido carry={}",
            state.carry
        )));
    }
    if max_ticks < 1 {
        return Err(PhysicsError::new(format!(
            "advanceAccumulator: maxTicks debe ser entero >= 1 (recibido: {max_ticks})"
        )));
    }
    let e = if elapsed.is_finite() && elapsed > 0.0 {
        elapsed
    } else {
        0.0
    };
    let total = state.carry + e;
    let exact = total / DT_SIM;
    let ticks = ((exact + TICK_TOL).floor() as u32).min(max_ticks);
    let carry = if exact + TICK_TOL > f64::from(max_ticks) {
        0.0
    } else {
        (total - f64::from(ticks) * DT_SIM).max(0.0)
    };
    Ok(AccumulatorStep { ticks, carry })
}

pub fn default_max_ticks() -> u32 {
    MAX_TICKS_PER_FRAME
}
