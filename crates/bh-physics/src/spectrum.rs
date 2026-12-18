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

//! Referencia física de color de cuerpo negro por banda visible
//! (port exacto de `src/physics/spectrum.js`).

use crate::config::{C_LIGHT, H_PLANCK, K_BOLTZ, VIS_BAND_MAX_NM, VIS_BAND_MIN_NM};

/// Matriz XYZ → sRGB lineal (D65 estándar).
pub const SRGB_MATRIX_D65: [[f64; 3]; 3] = [
    [3.240_454_2, -1.537_138_5, -0.498_531_4],
    [-0.969_266_0, 1.876_010_8, 0.041_556_0],
    [0.055_643_4, -0.204_025_9, 1.057_225_2],
];

/// Radiancia espectral de Planck `B_λ(T)` en `[W·sr⁻¹·m⁻³]` con `lambda_nm` en nm.
pub fn planck_spectral_radiance(lambda_nm: f64, temp_k: f64) -> f64 {
    let l = lambda_nm * 1e-9;
    let x = (H_PLANCK * C_LIGHT) / (l * K_BOLTZ * temp_k.max(1.0));
    (2.0 * H_PLANCK * C_LIGHT * C_LIGHT) / (l * l * l * l * l) / (x.min(700.0).exp() - 1.0)
}

#[inline]
fn wg(x: f64, mu: f64, s1: f64, s2: f64) -> f64 {
    let s = if x < mu { s1 } else { s2 };
    let t = (x - mu) / s;
    (-0.5 * t * t).exp()
}

/// Funciones de matching CIE 1931 (aproximación Wyman et al. 2013), `λ` en nm.
pub fn cie_x(lambda_nm: f64) -> f64 {
    1.056 * wg(lambda_nm, 599.8, 37.9, 31.0) + 0.362 * wg(lambda_nm, 442.0, 16.0, 26.7)
        - 0.065 * wg(lambda_nm, 501.1, 20.4, 26.2)
}

pub fn cie_y(lambda_nm: f64) -> f64 {
    0.821 * wg(lambda_nm, 568.8, 46.9, 40.5) + 0.286 * wg(lambda_nm, 530.9, 16.3, 31.1)
}

pub fn cie_z(lambda_nm: f64) -> f64 {
    1.217 * wg(lambda_nm, 437.0, 11.8, 36.0) + 0.681 * wg(lambda_nm, 459.0, 26.0, 13.8)
}

/// `XYZ = ∫ B_λ(T)·cmf(λ) dλ` sobre la banda visible (Simpson compuesto, `n` par).
pub fn planck_band_xyz(temp_k: f64, n: usize) -> [f64; 3] {
    let a = VIS_BAND_MIN_NM;
    let b = VIS_BAND_MAX_NM;
    let step = (b - a) / (n as f64);
    let mut x_acc = 0.0;
    let mut y_acc = 0.0;
    let mut z_acc = 0.0;
    for i in 0..=n {
        let l = a + (i as f64) * step;
        let w = if i == 0 || i == n {
            1.0
        } else if i % 2 == 1 {
            4.0
        } else {
            2.0
        };
        let rad = planck_spectral_radiance(l, temp_k);
        x_acc += w * rad * cie_x(l);
        y_acc += w * rad * cie_y(l);
        z_acc += w * rad * cie_z(l);
    }
    let s = step / 3.0;
    [x_acc * s, y_acc * s, z_acc * s]
}

/// Conversión XYZ → sRGB lineal (D65).
pub fn xyz_to_linear_srgb(xyz: [f64; 3]) -> [f64; 3] {
    let [x, y, z] = xyz;
    let m = &SRGB_MATRIX_D65;
    [
        m[0][0] * x + m[0][1] * y + m[0][2] * z,
        m[1][0] * x + m[1][1] * y + m[1][2] * z,
        m[2][0] * x + m[2][1] * y + m[2][2] * z,
    ]
}

/// sRGB lineal normalizado por el máximo (hue puro; default `n = 400`).
// Hecho por Favián M. Ramírez E. - 201810309
pub fn planck_band_rgb(temp_k: f64, n: usize) -> [f64; 3] {
    let rgb = xyz_to_linear_srgb(planck_band_xyz(temp_k, n));
    let m = rgb[0].max(rgb[1]).max(rgb[2]).max(1e-12);
    [rgb[0] / m, rgb[1] / m, rgb[2] / m]
}

/// Tamaño de la tabla LUT espectral de Planck (1024 muestras `Rgba32Float` = 16 KB en caché L1).
pub const PLANCK_LUT_SIZE: usize = 1024;
/// Temperatura mínima de la LUT logarítmica (K), cubriendo Doppler extremo $g \ll 1$.
pub const PLANCK_LUT_T_MIN: f64 = 300.0;
/// Temperatura máxima de la LUT logarítmica (K), cubriendo Doppler extremo $g \gg 1$.
pub const PLANCK_LUT_T_MAX: f64 = 1e7;

/// Precalcula la LUT espectral de Planck en `f64` (400 intervalos Simpson) sobre eje logarítmico
/// $\ln(T) \in [\ln(300), \ln(10^7)]$, separando cromaticidad normalizada de la intensidad
/// ($I_{\text{obs}} = g^4 I_{\text{em}}$ se aplica analíticamente en el shader).
pub fn build_planck_lut_rgba32f() -> Vec<[f32; 4]> {
    let ln_min = PLANCK_LUT_T_MIN.ln();
    let ln_max = PLANCK_LUT_T_MAX.ln();
    let denom = (PLANCK_LUT_SIZE - 1) as f64;
    let mut lut = Vec::with_capacity(PLANCK_LUT_SIZE);
    for i in 0..PLANCK_LUT_SIZE {
        let u = (i as f64) / denom;
        let t = (ln_min + u * (ln_max - ln_min)).exp();
        let rgb = planck_band_rgb(t, 400);
        lut.push([rgb[0] as f32, rgb[1] as f32, rgb[2] as f32, 1.0]);
    }
    lut
}

/// Interpolación lineal manual sobre la LUT `Rgba32Float` en eje $\ln(T)$
/// (idéntica a `textureLoad` + `mix` en WGSL sin depender de `FLOAT32_FILTERABLE`).
pub fn sample_planck_lut(lut: &[[f32; 4]], temp_k: f64) -> [f64; 3] {
    let n = lut.len();
    let t = temp_k.clamp(PLANCK_LUT_T_MIN, PLANCK_LUT_T_MAX);
    let ln_min = PLANCK_LUT_T_MIN.ln();
    let ln_max = PLANCK_LUT_T_MAX.ln();
    let u = ((t.ln() - ln_min) / (ln_max - ln_min)).clamp(0.0, 1.0);
    let pos = u * ((n - 1) as f64);
    let i0 = (pos.floor() as usize).min(n - 1);
    let i1 = (i0 + 1).min(n - 1);
    let frac = pos - (i0 as f64);
    let c0 = lut[i0];
    let c1 = lut[i1];
    [
        f64::from(c0[0]) + (f64::from(c1[0]) - f64::from(c0[0])) * frac,
        f64::from(c0[1]) + (f64::from(c1[1]) - f64::from(c0[1])) * frac,
        f64::from(c0[2]) + (f64::from(c1[2]) - f64::from(c0[2])) * frac,
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn planck_lut_error_is_below_1e3_across_full_log_range() {
        let lut = build_planck_lut_rgba32f();
        assert_eq!(lut.len(), PLANCK_LUT_SIZE);
        let ln_min = PLANCK_LUT_T_MIN.ln();
        let ln_max = PLANCK_LUT_T_MAX.ln();
        let mut max_err = 0.0_f64;
        // 200 puntos intermedios (desplazados medio paso respecto a los nodos de la LUT).
        for i in 0..200 {
            let u = (i as f64 + 0.37) / 200.0;
            let t = (ln_min + u * (ln_max - ln_min)).exp();
            let exact = planck_band_rgb(t, 400);
            let approx = sample_planck_lut(&lut, t);
            for c in 0..3 {
                let err = (approx[c] - exact[c]).abs();
                if err > max_err {
                    max_err = err;
                }
            }
        }
        assert!(
            max_err < 1e-3,
            "error máximo LUT Planck={max_err:.3e} >= 1e-3 en [300 K, 1e7 K]"
        );
    }

    #[test]
    fn planck_color_trends_physically_red_to_blue() {
        let cold = planck_band_rgb(2000.0, 400);
        let solar = planck_band_rgb(6500.0, 400);
        let hot = planck_band_rgb(25000.0, 400);

        for rgb in [cold, solar, hot] {
            for c in rgb {
                assert!(c.is_finite());
            }
            let max_c = rgb[0].max(rgb[1]).max(rgb[2]);
            assert!((max_c - 1.0).abs() < 1e-12);
        }
        // Frío: rojo domina sobre azul.
        assert!(cold[0] > cold[2]);
        // Caliente: azul domina sobre rojo.
        assert!(hot[2] > hot[0]);
        // 6500K (D65): aproximadamente blanco.
        assert!((solar[0] - solar[1]).abs() < 0.15 && (solar[1] - solar[2]).abs() < 0.15);
    }
}
