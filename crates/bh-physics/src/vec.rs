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

//! Álgebra vectorial 3D pura en `f64` (port exacto de `src/physics/vec.js`).
//!
//! Dos convenciones de normalización preservadas explícitamente:
//! - `v_norm`: fail-fast (`Err`) en vector nulo o norma no finita (física/gravedad).
//! - `v_norm_or_zero`: devuelve `[0.0, 0.0, 0.0]` sin `NaN` ni error (cámara/render).

use crate::checks::{PhysicsError, PhysicsResult};

/// Vector tridimensional en coordenadas cartesianas (`f64`).
pub type Vec3 = [f64; 3];

#[inline]
pub fn v_sub(a: Vec3, b: Vec3) -> Vec3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

#[inline]
pub fn v_add(a: Vec3, b: Vec3) -> Vec3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

#[inline]
// Hecho por Favián M. Ramírez E. - 201810309
pub fn v_scale(a: Vec3, s: f64) -> Vec3 {
    [a[0] * s, a[1] * s, a[2] * s]
}

#[inline]
pub fn v_dot(a: Vec3, b: Vec3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

#[inline]
pub fn v_cross(a: Vec3, b: Vec3) -> Vec3 {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

#[inline]
pub fn v_len(a: Vec3) -> f64 {
    v_dot(a, a).sqrt()
}

/// Normalización fail-fast: error si la norma no es finita o es cero.
#[inline]
pub fn v_norm(a: Vec3) -> PhysicsResult<Vec3> {
    let l = v_len(a);
    if !l.is_finite() {
        return Err(PhysicsError::new("vNorm: norma no finita"));
    }
    if l <= 0.0 {
        return Err(PhysicsError::new("vNorm sobre vector nulo"));
    }
    Ok([a[0] / l, a[1] / l, a[2] / l])
}

/// Normalización con guarda de cero: vector nulo o no finito → `[0.0, 0.0, 0.0]`.
#[inline]
pub fn v_norm_or_zero(a: Vec3) -> Vec3 {
    let l = v_len(a);
    if !l.is_finite() || l <= 0.0 {
        return [0.0, 0.0, 0.0];
    }
    [a[0] / l, a[1] / l, a[2] / l]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn basic_operations_match_js() {
        let a = [1.0, 2.0, 3.0];
        let b = [4.0, 5.0, 6.0];
        assert_eq!(v_sub(b, a), [3.0, 3.0, 3.0]);
        assert_eq!(v_add(a, b), [5.0, 7.0, 9.0]);
        assert_eq!(v_scale(a, 2.0), [2.0, 4.0, 6.0]);
        assert_eq!(v_dot(a, b), 32.0);
        assert_eq!(v_cross(a, b), [-3.0, 6.0, -3.0]);
        assert!((v_len([3.0, 4.0, 0.0]) - 5.0).abs() < 1e-15);
        assert_eq!(v_sub([0.0, 0.0, 0.0], [1.0, -2.0, 3.0]), [-1.0, 2.0, -3.0]);
    }

    #[test]
    fn normalization_conventions() {
        assert!(v_norm([0.0, 0.0, 0.0]).unwrap_err().0.contains("vector nulo"));
        assert!(v_norm([f64::NAN, 0.0, 0.0]).unwrap_err().0.contains("norma no finita"));
        assert!(v_norm([f64::INFINITY, 0.0, 0.0]).unwrap_err().0.contains("norma no finita"));

        let n = v_norm([0.0, 0.0, -5.0]).unwrap();
        assert_eq!(n, [0.0, 0.0, -1.0]);
        assert!((v_len(n) - 1.0).abs() < 1e-15);

        assert_eq!(v_norm_or_zero([0.0, 0.0, 0.0]), [0.0, 0.0, 0.0]);
        assert_eq!(v_norm_or_zero([-0.0, -0.0, -0.0]), [0.0, 0.0, 0.0]);
        assert_eq!(v_norm_or_zero([f64::NAN, 1.0, 0.0]), [0.0, 0.0, 0.0]);
        let v = [1.0, 2.0, 2.0];
        assert_eq!(v_norm_or_zero(v), v_norm(v).unwrap());
    }

    #[test]
    fn algebraic_identities() {
        let cases = [
            ([1.0, 0.0, 0.0], [0.0, 1.0, 0.0]),
            ([3.0, -4.0, 2.0], [0.5, 2.0, -1.0]),
            ([-7.0, 0.0, 0.0], [0.0, 0.0, 11.0]),
            ([1e6, -1e-6, 3.0], [2.0, 2.0, 2.0]),
        ];
        for (a, b) in cases {
            let ab = v_cross(a, b);
            let ba = v_cross(b, a);
            let tol = 1e-9 * v_len(ab) + 1e-12;
            for i in 0..3 {
                assert!((ab[i] + ba[i]).abs() < tol);
            }
            assert!(v_dot(ab, a).abs() < tol);
            assert!(v_dot(ab, b).abs() < tol);
            assert!((v_len(a).powi(2) - v_dot(a, a)).abs() < 1e-9 * v_dot(a, a) + 1e-12);

            let c = v_add(a, b);
            assert!((v_dot(a, v_cross(b, c)) - v_dot(b, v_cross(c, a))).abs() < 1e-6);
            assert!((v_dot(b, v_cross(c, a)) - v_dot(c, v_cross(a, b))).abs() < 1e-6);

            let lhs = v_cross(a, v_add(b, c));
            let rhs = v_add(v_cross(a, b), v_cross(a, c));
            for i in 0..3 {
                assert!((lhs[i] - rhs[i]).abs() < 1e-9);
            }
        }
    }
}
