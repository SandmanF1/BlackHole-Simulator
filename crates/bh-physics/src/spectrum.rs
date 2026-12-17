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
pub fn planck_band_rgb(temp_k: f64, n: usize) -> [f64; 3] {
    let rgb = xyz_to_linear_srgb(planck_band_xyz(temp_k, n));
    let m = rgb[0].max(rgb[1]).max(rgb[2]).max(1e-12);
    [rgb[0] / m, rgb[1] / m, rgb[2] / m]
}

#[cfg(test)]
mod tests {
    use super::*;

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
