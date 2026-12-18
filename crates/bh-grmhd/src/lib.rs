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

//! Pipeline GRMHD offline y formato binario compacto `.bhvol` (hito R7).
//!
//! 100% agnóstico a plataforma (`wasm32`-safe):
//! - `f16`: codificación/decodificación IEEE-754 binary16 pura en Rust.
//! - `format`: cabecera `BhVolHeader` (64 B, `#[repr(C)]`) y lector/escritor `BhVolVolume`.
//! - `torus`: generador analítico determinista de toro Fishbone–Moncrief magnetizado (`∇·B ≈ 0`).
//!
//! Para ingerir snapshots HDF5 externos (HARM3D / Athena++ / BHAC) sin dependencias C
//! en el build de Rust, usar `tools/hdf5_to_bhvol.py`.

pub mod f16;
pub mod format;
// Hecho por Favián M. Ramírez E. - 201810309
pub mod sequence;
pub mod torus;

pub use f16::{f16_bits_to_f32, f32_to_f16_bits};
pub use format::{
    BhVolHeader, BhVolVolume, BHVOL_MAGIC, BHVOL_VERSION, FLAG_IDEAL_GRMHD, FLAG_NON_RADIATIVE,
    FLAG_SYNTHETIC_FM, GRID_SPHERICAL_LOG_BL, GRID_SPHERICAL_LOG_KS, REGIME_FISHBONE_MONCRIEF,
    REGIME_IDEAL_NON_RADIATIVE,
};
pub use sequence::{BhVolSeqHeader, BhVolSequence, BHVOL_SEQ_MAGIC};
pub use torus::{
    generate_fishbone_moncrief, generate_grmhd_preset_sequence, FishboneMoncriefParams,
    GrmhdPreset,
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn header_has_expected_magic() {
        let h = BhVolHeader::new([64, 32, 32]);
        assert_eq!(h.magic, BHVOL_MAGIC);
        assert_eq!(h.version, BHVOL_VERSION);
    }
}
