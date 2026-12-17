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
mod tests {
    use super::*;

    #[test]
    fn rayon_smoke_sum_is_exact() {
        assert_eq!(reference_smoke_sum(64), 64.0);
    }
}
