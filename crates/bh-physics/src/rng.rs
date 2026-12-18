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

//! PRNG `mulberry32` puro y determinista con paridad bit-a-bit respecto a `src/physics/rng.js`.
//!
//! Estado `u32` explícito; aritmética entera modular de 32 bits (`wrapping_add`, `wrapping_mul`)
//! equivalente bit-a-bit a `| 0`, `Math.imul` y `>>> 0` de JavaScript.

use crate::checks::{PhysicsError, PhysicsResult};

/// Resultado de un paso del PRNG: valor generado y siguiente estado `u32`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct RngStep<T> {
    pub value: T,
    pub state: u32,
}

/// Un paso de `mulberry32`. Devuelve `value` en `[0.0, 1.0)` y el siguiente `state: u32`.
#[inline]
pub fn rng_next(state: u32) -> RngStep<f64> {
    let a = state.wrapping_add(0x6d2b_79f5);
    let mut t = (a ^ (a >> 15)).wrapping_mul(1 | a);
    t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
    let value = f64::from(t ^ (t >> 14)) / 4_294_967_296.0;
    RngStep { value, state: a }
}

/// Entero uniforme en `[0, max_exclusive)`. Fail-fast si `max_exclusive == 0`.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn rand_int(state: u32, max_exclusive: usize) -> PhysicsResult<RngStep<usize>> {
    if max_exclusive == 0 {
        return Err(PhysicsError::new(
            "maxExclusive debe ser entero > 0, recibido: 0",
        ));
    }
    let step = rng_next(state);
    let value = (step.value * (max_exclusive as f64)).floor() as usize;
    Ok(RngStep {
        value,
        state: step.state,
    })
}

/// Elemento arbitrario de un slice no vacío. Fail-fast si está vacío.
pub fn pick<T>(state: u32, arr: &[T]) -> PhysicsResult<RngStep<&T>> {
    if arr.is_empty() {
        return Err(PhysicsError::new("pick requiere un array no vacío"));
    }
    let step = rand_int(state, arr.len())?;
    Ok(RngStep {
        value: &arr[step.value],
        state: step.state,
    })
}

/// Mezcla final de 32 bits (`splitmix32`) para derivar streams aislados.
#[inline]
fn mix32(z: u32) -> u32 {
    let mut z = z.wrapping_add(0x9e37_79b9);
    z = (z ^ (z >> 16)).wrapping_mul(0x85eb_ca6b);
    z = (z ^ (z >> 13)).wrapping_mul(0xc2b2_ae35);
    z ^ (z >> 16)
}

/// Estado inicial aislado por subsistema: `u32` derivado de `(seed, name)` vía FNV-1a (UTF-16) + `mix32`.
pub fn stream_state(seed: u32, name: &str) -> PhysicsResult<u32> {
    if name.is_empty() {
        return Err(PhysicsError::new(
            "name debe ser string no vacío, recibido: ",
        ));
    }
    let mut h: u32 = 0x811c_9dc5; // FNV-1a 32-bit offset basis
    for unit in name.encode_utf16() {
        h ^= u32::from(unit);
        h = h.wrapping_mul(0x0100_0193);
    }
    Ok(mix32(seed ^ h))
}

/// Semilla derivada determinista para reinicios y barridos: `rng_next(stream_state(seed, purpose)).state`.
pub fn derive_seed(seed: u32, purpose: &str) -> PhysicsResult<u32> {
    Ok(rng_next(stream_state(seed, purpose)?).state)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::DEFAULT_SEED;

    #[test]
    fn bit_exact_parity_with_js_reference() {
        // Anclas exactas extraídas de src/physics/rng.js en Node.
        let r1 = rng_next(12_345);
        assert_eq!(r1.state, 1_831_578_158);
        assert_eq!(r1.value.to_bits(), 0.9797282677609473_f64.to_bits());

        let r2 = rng_next(DEFAULT_SEED);
        assert_eq!(r2.state, 2_927_085_891);
        assert_eq!(r2.value.to_bits(), 0.13994138734415174_f64.to_bits());

        assert_eq!(stream_state(DEFAULT_SEED, "photons").unwrap(), 8_533_176);
        assert_eq!(derive_seed(DEFAULT_SEED, "sweep-geo-0").unwrap(), 655_024_768);
        assert_eq!(derive_seed(DEFAULT_SEED, "sweep-geo-99").unwrap(), 3_845_026_822);
        assert_eq!(derive_seed(DEFAULT_SEED, "sweep-input-0").unwrap(), 1_383_114_951);
        assert_eq!(derive_seed(DEFAULT_SEED, "sweep-input-99").unwrap(), 3_763_168_487);
        assert_eq!(derive_seed(12_345, "restart").unwrap(), 4_159_147_125);
    }

    #[test]
    fn determinism_divergence_and_coverage() {
        let (mut s1, mut s2) = (12_345u32, 12_345u32);
        for _ in 0..1000 {
            let a = rng_next(s1);
            let b = rng_next(s2);
            assert_eq!(a.value.to_bits(), b.value.to_bits());
            assert_eq!(a.state, b.state);
            s1 = a.state;
            s2 = b.state;
        }

        let (mut x, mut y, mut diffs) = (1u32, 2u32, 0usize);
        for _ in 0..10 {
            let a = rng_next(x);
            let b = rng_next(y);
            if a.value != b.value {
                diffs += 1;
            }
            x = a.state;
            y = b.state;
        }
        assert_eq!(diffs, 10);

        let mut s = 0xDEAD_BEEFu32;
        let (mut min, mut max) = (1.0_f64, 0.0_f64);
        for _ in 0..5000 {
            let r = rng_next(s);
            assert!(r.value.is_finite() && (0.0..1.0).contains(&r.value));
            min = min.min(r.value);
            max = max.max(r.value);
            s = r.state;
        }
        assert!(min < 0.2 && max > 0.8);
    }

    #[test]
    fn rand_int_pick_and_stream_validation() {
        let ri = rand_int(777, 6).unwrap();
        assert!(ri.value < 6);
        assert!(rand_int(1, 0).is_err());

        let arr = ["a", "b", "c"];
        let p1 = pick(42, &arr).unwrap();
        let p2 = pick(42, &arr).unwrap();
        assert_eq!(p1.value, p2.value);
        assert!(arr.contains(p1.value));
        assert!(pick::<&str>(1, &[]).is_err());

        let stars = stream_state(DEFAULT_SEED, "stars").unwrap();
        let jitter = stream_state(DEFAULT_SEED, "jitter").unwrap();
        let other = stream_state(DEFAULT_SEED + 1, "stars").unwrap();
        assert_ne!(stars, jitter);
        assert_ne!(stars, other);
        assert_ne!(stars, DEFAULT_SEED);
        assert!(stream_state(DEFAULT_SEED, "").is_err());
        assert!(derive_seed(1, "").is_err());
    }
}
