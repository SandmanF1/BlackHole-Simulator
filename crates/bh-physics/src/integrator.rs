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

//! Integrador RK4 de paso fijo puro en `f64` (port exacto de `src/physics/integrator.js`).

use crate::checks::{PhysicsError, PhysicsResult};

fn assert_finite_slice(arr: &[f64], name: &str) -> PhysicsResult<()> {
    for (i, &v) in arr.iter().enumerate() {
        if !v.is_finite() {
            return Err(PhysicsError::new(format!("{name}[{i}] no es finito: {v}")));
        }
    }
    Ok(())
}

/// Un paso RK4 sobre un arreglo de tamaño fijo `N` (sin alocaciones en heap).
/// `y' = y + (dt / 6) * (k1 + 2*k2 + 2*k3 + k4)`.
// Hecho por Favián M. Ramírez E. - 201810309
pub fn step_array<const N: usize, F>(
    state: [f64; N],
    dt: f64,
    mut deriv: F,
) -> PhysicsResult<[f64; N]>
where
    F: FnMut(&[f64; N]) -> PhysicsResult<[f64; N]>,
{
    if !dt.is_finite() || dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "dt debe ser finito y > 0, recibido: {dt}"
        )));
    }
    assert_finite_slice(&state, "state")?;

    let k1 = deriv(&state)?;
    assert_finite_slice(&k1, "k1")?;

    let half = dt / 2.0;
    let mut y2 = [0.0; N];
    for i in 0..N {
        y2[i] = state[i] + half * k1[i];
    }
    let k2 = deriv(&y2)?;
    assert_finite_slice(&k2, "k2")?;

    for i in 0..N {
        y2[i] = state[i] + half * k2[i];
    }
    let k3 = deriv(&y2)?;
    assert_finite_slice(&k3, "k3")?;

    let mut y4 = [0.0; N];
    for i in 0..N {
        y4[i] = state[i] + dt * k3[i];
    }
    let k4 = deriv(&y4)?;
    assert_finite_slice(&k4, "k4")?;

    let mut out = [0.0; N];
    let dt6 = dt / 6.0;
    for i in 0..N {
        out[i] = state[i] + dt6 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]);
    }
    assert_finite_slice(&out, "resultado")?;
    Ok(out)
}

/// Un paso RK4 genérico sobre slices (`Vec<f64>`).
pub fn step<F>(state: &[f64], dt: f64, mut deriv: F) -> PhysicsResult<Vec<f64>>
where
    F: FnMut(&[f64]) -> PhysicsResult<Vec<f64>>,
{
    if !dt.is_finite() || dt <= 0.0 {
        return Err(PhysicsError::new(format!(
            "dt debe ser finito y > 0, recibido: {dt}"
        )));
    }
    assert_finite_slice(state, "state")?;
    let n = state.len();

    let k1 = deriv(state)?;
    if k1.len() != n {
        return Err(PhysicsError::new("k1 longitud inconsistente"));
    }
    assert_finite_slice(&k1, "k1")?;

    let half = dt / 2.0;
    let mut y2 = vec![0.0; n];
    for i in 0..n {
        y2[i] = state[i] + half * k1[i];
    }
    let k2 = deriv(&y2)?;
    if k2.len() != n {
        return Err(PhysicsError::new("k2 longitud inconsistente"));
    }
    assert_finite_slice(&k2, "k2")?;

    for i in 0..n {
        y2[i] = state[i] + half * k2[i];
    }
    let k3 = deriv(&y2)?;
    if k3.len() != n {
        return Err(PhysicsError::new("k3 longitud inconsistente"));
    }
    assert_finite_slice(&k3, "k3")?;

    let mut y4 = vec![0.0; n];
    for i in 0..n {
        y4[i] = state[i] + dt * k3[i];
    }
    let k4 = deriv(&y4)?;
    if k4.len() != n {
        return Err(PhysicsError::new("k4 longitud inconsistente"));
    }
    assert_finite_slice(&k4, "k4")?;

    let mut out = vec![0.0; n];
    let dt6 = dt / 6.0;
    for i in 0..n {
        out[i] = state[i] + dt6 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]);
    }
    assert_finite_slice(&out, "resultado")?;
    Ok(out)
}

/// Integra `n_steps` pasos encadenados de RK4 sin mutar la entrada.
pub fn integrate<F>(state: &[f64], n_steps: usize, dt: f64, mut deriv: F) -> PhysicsResult<Vec<f64>>
where
    F: FnMut(&[f64]) -> PhysicsResult<Vec<f64>>,
{
    let mut y = state.to_vec();
    for _ in 0..n_steps {
        y = step(&y, dt, &mut deriv)?;
    }
    Ok(y)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rk4_fourth_order_convergence_on_harmonic_oscillator() {
        // y'' = -y, y(0) = 1, y'(0) = 0 => y(T) = cos(T).
        let t_end = 2.0;
        let run = |n: usize| {
            let dt = t_end / (n as f64);
            let y = integrate(&[1.0, 0.0], n, dt, |s| Ok(vec![s[1], -s[0]])).unwrap();
            (y[0] - t_end.cos()).abs()
        };
        let e1 = run(40);
        let e2 = run(80);
        assert!(e1 > 0.0 && e2 > 0.0);
        let ratio = e1 / e2;
        assert!(ratio > 15.0 && ratio < 17.0, "orden RK4 esperado ~16, obtenido {ratio}");
    }

    #[test]
    fn rk4_rejects_invalid_dt_and_non_finite() {
        assert!(step(&[1.0], 0.0, |_| Ok(vec![0.0])).is_err());
        assert!(step(&[1.0], -0.1, |_| Ok(vec![0.0])).is_err());
        assert!(step(&[f64::NAN], 0.1, |_| Ok(vec![0.0])).is_err());
        assert!(step(&[1.0], 0.1, |_| Ok(vec![f64::INFINITY])).is_err());
    }
}
