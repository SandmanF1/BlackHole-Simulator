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

//! Estado puro del simulador, máquina de fases y serialización canónica + SHA-256
//! (port exacto de `src/physics/state.js`).

use sha2::{Digest, Sha256};

use crate::checks::{PhysicsError, PhysicsResult};
use crate::rng::stream_state;

/// Fases válidas del simulador (`boot` → `flying` → `captured`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Phase {
    Boot,
    Flying,
    Captured,
}

impl Phase {
    pub const fn as_str(self) -> &'static str {
        match self {
            Phase::Boot => "boot",
            Phase::Flying => "flying",
            Phase::Captured => "captured",
        }
    }

    pub fn from_str_checked(s: &str) -> Option<Self> {
        match s {
            "boot" => Some(Phase::Boot),
            "flying" => Some(Phase::Flying),
            "captured" => Some(Phase::Captured),
            _ => None,
        }
    }
}

pub fn is_known_phase(phase: &str) -> bool {
    Phase::from_str_checked(phase).is_some()
}

/// Comandos de transición de fase.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PhaseCommand {
    Start,
    Capture,
}

/// Estado canónico del simulador (dato puro inmutable).
#[derive(Debug, Clone, PartialEq)]
pub struct SimState {
    pub seed: u32,
    pub rng_state: u32,
    pub tick: u64,
    pub sim_time: f64,
    pub phase: Phase,
    pub ship: [f64; 6],
    pub capture_tick: Option<u64>,
}

fn assert_ship_vec(ship: &[f64; 6]) -> PhysicsResult<()> {
    for (i, &c) in ship.iter().enumerate() {
        if !c.is_finite() {
            return Err(PhysicsError::new(format!(
                "ship[{i}] debe ser un número finito, recibido: {c}"
            )));
        }
    }
    Ok(())
}

pub fn assert_state(state: &SimState) -> PhysicsResult<()> {
    if !state.sim_time.is_finite() || state.sim_time < 0.0 {
        return Err(PhysicsError::new(format!(
            "simTime debe ser finito y >= 0, recibido: {}",
            state.sim_time
        )));
    }
    assert_ship_vec(&state.ship)
}

/// Crea el estado inicial en fase `Boot` con `rng_state = stream_state(seed, "sim")`.
pub fn create_state(seed: u32, ship: [f64; 6]) -> PhysicsResult<SimState> {
    assert_ship_vec(&ship)?;
    Ok(SimState {
        seed,
        rng_state: stream_state(seed, "sim")?,
        tick: 0,
        sim_time: 0.0,
        phase: Phase::Boot,
        ship,
        capture_tick: None,
    })
}

/// Transición pura de fase: `Boot --Start--> Flying --Capture--> Captured`; inaplicable => clon idéntico.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn transition(state: &SimState, command: PhaseCommand) -> PhysicsResult<SimState> {
    assert_state(state)?;
    let next_phase = match (state.phase, command) {
        (Phase::Boot, PhaseCommand::Start) => Phase::Flying,
        (Phase::Flying, PhaseCommand::Capture) => Phase::Captured,
        _ => return Ok(state.clone()),
    };
    let mut next = state.clone();
    next.phase = next_phase;
    Ok(next)
}

/// Formatea un `f64` finito en representación JSON canónica (`-0.0 -> "0"`, enteros sin `.0`).
pub fn canonical_f64(value: f64, path: &str) -> PhysicsResult<String> {
    if value.is_nan() {
        return Err(PhysicsError::new(format!("NaN en {path}")));
    }
    if !value.is_finite() {
        return Err(PhysicsError::new(format!("Infinity en {path}")));
    }
    let v = if value == 0.0 { 0.0 } else { value };
    // Si es entero exacto dentro del rango seguro de representación entera, sin ".0".
    if v.fract() == 0.0 && v.abs() < 9_007_199_254_740_992.0 {
        return Ok(format!("{}", v as i64));
    }
    Ok(format!("{v}"))
}

/// Serialización canónica con claves ordenadas alfabéticamente (compatible con `state.js`).
pub fn canonical_state(state: &SimState) -> PhysicsResult<String> {
    assert_state(state)?;
    let mut parts: Vec<String> = Vec::with_capacity(7);
    if let Some(ct) = state.capture_tick {
        parts.push(format!("\"captureTick\":{ct}"));
    }
    parts.push(format!("\"phase\":\"{}\"", state.phase.as_str()));
    parts.push(format!("\"rngState\":{}", state.rng_state));
    parts.push(format!("\"seed\":{}", state.seed));

    let mut ship_parts = Vec::with_capacity(6);
    for (i, &c) in state.ship.iter().enumerate() {
        ship_parts.push(canonical_f64(c, &format!("$.ship[{i}]"))?);
    }
    parts.push(format!("\"ship\":[{}]", ship_parts.join(",")));
    parts.push(format!(
        "\"simTime\":{}",
        canonical_f64(state.sim_time, "$.simTime")?
    ));
    parts.push(format!("\"tick\":{}", state.tick));
    Ok(format!("{{{}}}", parts.join(",")))
}

/// SHA-256 hexadecimal en minúsculas de un string canónico.
pub fn canonical_hash(canonical: &str) -> String {
    let digest = Sha256::digest(canonical.as_bytes());
    let mut hex = String::with_capacity(64);
    for b in digest {
        use core::fmt::Write;
        let _ = write!(&mut hex, "{b:02x}");
    }
    hex
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::DEFAULT_SEED;

    #[test]
    fn phase_transitions_and_canonical_hash() {
        let s0 = create_state(DEFAULT_SEED, [10.0, 0.0, 0.0, 0.0, 0.3, 0.0]).unwrap();
        assert_eq!(s0.phase, Phase::Boot);
        assert!(is_known_phase("boot"));
        assert!(!is_known_phase("unknown"));

        // Capture desde Boot es no-op.
        let s_noop = transition(&s0, PhaseCommand::Capture).unwrap();
        assert_eq!(s_noop, s0);

        let s1 = transition(&s0, PhaseCommand::Start).unwrap();
        assert_eq!(s1.phase, Phase::Flying);
        let s2 = transition(&s1, PhaseCommand::Capture).unwrap();
        assert_eq!(s2.phase, Phase::Captured);

        let c1 = canonical_state(&s2).unwrap();
        let c2 = canonical_state(&s2).unwrap();
        assert_eq!(c1, c2);
        assert_eq!(canonical_hash(&c1), canonical_hash(&c2));
        assert_eq!(canonical_hash(&c1).len(), 64);
    }
}
