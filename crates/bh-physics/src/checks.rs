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

//! Aserciones compartidas de dominio físico (port exacto de `src/physics/checks.js`).
//!
//! Módulo puro, fail-fast y `wasm32`-safe.

use core::fmt;

/// Error de validación de dominio o invariante física en `bh-physics`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PhysicsError(pub String);

impl PhysicsError {
    pub fn new(msg: impl Into<String>) -> Self {
        Self(msg.into())
    }
}

impl fmt::Display for PhysicsError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for PhysicsError {}

/// Tipo `Result` estándar para validaciones y operaciones fallibles de física.
pub type PhysicsResult<T> = Result<T, PhysicsError>;

/// Valida que un escalar `f64` representa un entero `uint32` en `[0, 2^32 - 1]`.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn assert_uint32(value: f64, name: &str) -> PhysicsResult<u32> {
    if !value.is_finite() || value.fract() != 0.0 || value < 0.0 || value > f64::from(u32::MAX) {
        return Err(PhysicsError::new(format!(
            "{name} debe ser un entero uint32, recibido: {value}"
        )));
    }
    Ok(value as u32)
}

/// Valida que la masa geométrica `M` sea finita y estrictamente positiva (`> 0`).
pub fn assert_positive_m(m: f64) -> PhysicsResult<f64> {
    if !(m.is_finite() && m > 0.0) {
        return Err(PhysicsError::new(format!(
            "M debe ser finita y > 0, recibido: {m}"
        )));
    }
    Ok(m)
}

/// Valida que `value` sea un número finito (ni `NaN` ni `±Infinity`).
pub fn assert_finite(value: f64, name: &str) -> PhysicsResult<f64> {
    if !value.is_finite() {
        return Err(PhysicsError::new(format!(
            "{name} debe ser un número finito, recibido: {value}"
        )));
    }
    Ok(value)
}

/// Valida que un slice tenga longitud 3 y todas sus componentes sean finitas.
pub fn assert_vec3(name: &str, v: &[f64]) -> PhysicsResult<[f64; 3]> {
    if v.len() != 3 {
        return Err(PhysicsError::new(format!(
            "{name}: se esperaba vec3, recibido longitud {}",
            v.len()
        )));
    }
    for (i, &c) in v.iter().enumerate() {
        if !c.is_finite() {
            return Err(PhysicsError::new(format!(
                "{name}: componente {i} no finito: {c}"
            )));
        }
    }
    Ok([v[0], v[1], v[2]])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uint32_accepts_bounds_and_rejects_invalid() {
        for v in [0.0, 1.0, 42.0, f64::from(u32::MAX), 123_456_789.0] {
            assert_eq!(assert_uint32(v, "campo").unwrap(), v as u32);
        }
        for v in [-1.0, 1.5, f64::NAN, f64::INFINITY, f64::NEG_INFINITY, 4_294_967_296.0] {
            let err = assert_uint32(v, "campo").unwrap_err();
            assert!(err.0.contains("campo debe ser un entero uint32, recibido:"));
        }
    }

    #[test]
    fn positive_m_domain() {
        for v in [1e-300, 0.5, 1.0, 2.0, 1e300] {
            assert_eq!(assert_positive_m(v).unwrap(), v);
        }
        for v in [0.0, -1.0, -1e-300, f64::NAN, f64::INFINITY] {
            let err = assert_positive_m(v).unwrap_err();
            assert!(err.0.contains("M debe ser finita y > 0, recibido:"));
        }
    }

    #[test]
    fn finite_domain() {
        for v in [-1e300, -0.5, 0.0, 0.5, 1e300] {
            assert_eq!(assert_finite(v, "r").unwrap(), v);
        }
        for v in [f64::NAN, f64::INFINITY, f64::NEG_INFINITY] {
            let err = assert_finite(v, "r").unwrap_err();
            assert!(err.0.contains("r debe ser un número finito, recibido:"));
        }
    }

    #[test]
    fn vec3_domain() {
        assert_eq!(assert_vec3("r", &[1.0, 2.0, 3.0]).unwrap(), [1.0, 2.0, 3.0]);
        assert!(assert_vec3("r", &[1.0, 0.0]).unwrap_err().0.contains("se esperaba vec3"));
        let err = assert_vec3("dir", &[0.0, f64::NAN, 2.0]).unwrap_err();
        assert!(err.0.contains("dir: componente 1 no finito:"));
    }
}
