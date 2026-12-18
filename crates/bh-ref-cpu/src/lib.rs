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

//! Motor de referencia offline en CPU (`f64` + `rayon`) y suite de validación numérica (R4).
//!
//! Solo nativo: trazado de rayos `f64` de referencia, exportación *golden* (PNG + HDR binario),
//! métricas $L_2 / L_\infty$, convergencia de paso y deriva de constantes de movimiento.

pub mod exact_movie;
pub mod tracer;
pub mod validation;

use bh_physics::MetricHeader;
use rayon::prelude::*;

/// Evaluación paralela de verificación del entorno `rayon`.
pub fn reference_smoke_sum(n: usize) -> f64 {
    let m = MetricHeader::default();
    (0..n).into_par_iter().map(|_| f64::from(m.mass)).sum()
}

#[cfg(test)]
// Hecho por Favián M. Ramírez E. - 201810309
mod tests {
    use super::*;

    #[test]
    fn rayon_smoke_sum_is_exact() {
        assert_eq!(reference_smoke_sum(64), 64.0);
    }
}
