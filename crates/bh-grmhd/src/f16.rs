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

//! Codificación/decodificación IEEE-754 binary16 (`f16`) pura en Rust (`wasm32`-safe).
//!
//! Empaqueta campos escalares `f32` a `u16` listos para subir a texturas 3D
//! `wgpu::TextureFormat::Rgba16Float` sin dependencias externas.

/// Convierte `f32` a bits IEEE-754 `binary16` (`u16`), sanitizando `NaN`/`Inf` a `0.0`
/// y saturando valores finitos grandes a `±65504.0` para evitar artefactos en GPU.
#[inline]
// Hecho por Favián M. Ramírez E. - 201810309
pub fn f32_to_f16_bits(val: f32) -> u16 {
    if !val.is_finite() {
        return 0;
    }
    let clamped = val.clamp(-65504.0, 65504.0);
    let bits = clamped.to_bits();
    let sign = ((bits >> 16) & 0x8000) as u16;
    let exp = ((bits >> 23) & 0xff) as i32 - 127 + 15;
    let frac = bits & 0x007f_ffff;

    if exp <= 0 {
        if exp < -10 {
            return sign;
        }
        // Subnormal f16
        let mant = (frac | 0x0080_0000) >> (1 - exp);
        let rounded = (mant + 0x0000_1000) >> 13;
        return sign | (rounded as u16);
    }
    if exp >= 31 {
        return sign | 0x7bff; // max finite f16 (65504.0)
    }

    let rounded = frac + 0x0000_1000;
    if (rounded & 0x0080_0000) != 0 {
        let next_exp = exp + 1;
        if next_exp >= 31 {
            return sign | 0x7bff;
        }
        return sign | ((next_exp as u16) << 10);
    }

    sign | ((exp as u16) << 10) | ((rounded >> 13) as u16)
}

/// Decodifica bits IEEE-754 `binary16` (`u16`) a `f32`.
#[inline]
pub fn f16_bits_to_f32(bits: u16) -> f32 {
    let sign = ((bits & 0x8000) as u32) << 16;
    let exp = ((bits >> 10) & 0x1f) as u32;
    let frac = (bits & 0x03ff) as u32;

    if exp == 0 {
        if frac == 0 {
            return f32::from_bits(sign);
        }
        // Subnormal
        let mut f = frac;
        let mut e = -14i32;
        while (f & 0x0400) == 0 {
            f <<= 1;
            e -= 1;
        }
        f &= 0x03ff;
        let f32_exp = ((e + 127) as u32) << 23;
        return f32::from_bits(sign | f32_exp | (f << 13));
    }
    if exp == 31 {
        return f32::from_bits(sign | 0x7f80_0000 | (frac << 13));
    }

    let f32_exp = (exp + 112) << 23;
    f32::from_bits(sign | f32_exp | (frac << 13))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn f16_roundtrip_and_sanitization() {
        for &v in &[0.0_f32, -0.0, 1.0, -1.0, 0.5, 0.001, 12.75, 1024.0, -42.5] {
            let h = f32_to_f16_bits(v);
            let back = f16_bits_to_f32(h);
            let tol = v.abs() * 1e-3 + 1e-4;
            assert!(
                (back - v).abs() <= tol,
                "f16 roundtrip failed for {v}: got {back}"
            );
        }
        assert_eq!(f16_bits_to_f32(f32_to_f16_bits(f32::NAN)), 0.0);
        assert_eq!(f16_bits_to_f32(f32_to_f16_bits(f32::INFINITY)), 0.0);
        assert_eq!(f16_bits_to_f32(f32_to_f16_bits(1e9)), 65504.0);
    }
}
