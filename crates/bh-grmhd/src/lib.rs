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
