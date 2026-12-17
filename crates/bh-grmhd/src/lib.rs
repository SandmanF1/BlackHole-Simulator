//! Pipeline GRMHD offline y formato binario compacto `.bhvol` (hito R7).
//!
//! El lector en memoria de `.bhvol` es agnóstico a plataforma (`wasm32`-safe);
//! la ingesta HDF5 (Athena++/BHAC/HARM3D) se añadirá bajo feature nativa en R7.

use bytemuck::{Pod, Zeroable};

/// Magic bytes del formato de volumen `.bhvol`.
pub const BHVOL_MAGIC: [u8; 8] = *b"BHVOL001";

/// Cabecera binaria preliminar de un snapshot volumétrico `.bhvol`.
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Pod, Zeroable)]
pub struct BhVolHeader {
    pub magic: [u8; 8],
    pub version: u32,
    pub flags: u32,
    pub dims: [u32; 3],
    pub _pad: u32,
}

impl BhVolHeader {
    pub fn new(dims: [u32; 3]) -> Self {
        Self {
            magic: BHVOL_MAGIC,
            version: 1,
            flags: 0,
            dims,
            _pad: 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn header_has_expected_magic() {
        let h = BhVolHeader::new([64, 32, 32]);
        assert_eq!(h.magic, BHVOL_MAGIC);
        assert_eq!(h.version, 1);
    }
}
