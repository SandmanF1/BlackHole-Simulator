//! Motor de referencia offline en CPU (`f64` + `rayon`).
//!
//! Solo nativo: validación numérica, convergencia de paso y generación de
//! imágenes *golden* (hito R4).

use bh_physics::MetricHeader;
use rayon::prelude::*;

/// Evaluación paralela de verificación del entorno `rayon` (stub R0).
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
