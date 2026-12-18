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

//! Formato binario compacto `.bhvol` (cabecera `#[repr(C)]` de 64 bytes + vóxeles `Rgba16Float`).
//!
//! 100% agnóstico a plataforma (`wasm32`-safe): lectura y escritura en memoria sobre `&[u8]`.

use bytemuck::{Pod, Zeroable};

/// Magic bytes del formato de volumen `.bhvol`.
pub const BHVOL_MAGIC: [u8; 8] = *b"BHVOL001";

/// Versión actual del formato `.bhvol`.
// Hecho por Favián M. Ramírez E. - 201810309
pub const BHVOL_VERSION: u32 = 1;

/// Tipo de malla esférica-logarítmica en Boyer–Lindquist.
pub const GRID_SPHERICAL_LOG_BL: u32 = 0;

/// Tipo de malla esférica-logarítmica en Kerr–Schild.
pub const GRID_SPHERICAL_LOG_KS: u32 = 1;

/// Bandera: física GRMHD ideal (conductividad infinita).
pub const FLAG_IDEAL_GRMHD: u32 = 1 << 0;

/// Bandera: régimen no radiativo (sin enfriamiento radiativo acoplado).
pub const FLAG_NON_RADIATIVE: u32 = 1 << 1;

/// Bandera: snapshot analítico Fishbone–Moncrief (fixture determinista).
pub const FLAG_SYNTHETIC_FM: u32 = 1 << 2;

/// Régimen físico: GRMHD ideal / no radiativo (snapshot externo HARM3D/Athena++/BHAC).
pub const REGIME_IDEAL_NON_RADIATIVE: u32 = 0;

/// Régimen físico: toro Fishbone–Moncrief magnetizado (GRMHD ideal / no radiativo).
pub const REGIME_FISHBONE_MONCRIEF: u32 = 1;

/// Cabecera binaria de 64 bytes para un snapshot volumétrico `.bhvol`.
///
/// Layout `#[repr(C)]` idéntico al esperado por `tools/hdf5_to_bhvol.py`.
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct BhVolHeader {
    pub magic: [u8; 8],
    pub version: u32,
    pub grid_type: u32,
    pub flags: u32,
    /// Dimensiones `[nr, ntheta, nphi]` (X = r logarítmico, Y = θ ∈ [0,π], Z = φ ∈ [0,2π]).
    pub dims: [u32; 3],
    /// Espín adimensional de Kerr `a* ∈ (-1, 1)`.
    pub spin_a: f32,
    /// Radio mínimo de la malla esférica-logarítmica (`r_g = GM/c²`).
    pub r_min: f32,
    /// Radio máximo de la malla esférica-logarítmica (`r_g`).
    pub r_max: f32,
    /// Índice adiabático de la ecuación de estado `Γ` (p. ej. `4/3` o `5/3`).
    pub eos_gamma: f32,
    /// Diagnóstico máximo `max |∇·B|` normalizado sobre la malla.
    pub div_b_max: f32,
    /// Escala de densidad física (unidades de código / normalización).
    pub rho_scale: f32,
    /// Temperatura pico de referencia en Kelvin para emisión térmica Planck.
    pub temp_scale_k: f32,
    /// Código de régimen físico para etiqueta obligatoria en UI.
    pub regime_code: u32,
}

impl BhVolHeader {
    /// Crea una cabecera válida por defecto con las dimensiones indicadas.
    pub fn new(dims: [u32; 3]) -> Self {
        Self {
            magic: BHVOL_MAGIC,
            version: BHVOL_VERSION,
            grid_type: GRID_SPHERICAL_LOG_BL,
            flags: FLAG_IDEAL_GRMHD | FLAG_NON_RADIATIVE,
            dims,
            spin_a: 0.0,
            r_min: 2.0,
            r_max: 32.0,
            eos_gamma: 4.0 / 3.0,
            div_b_max: 0.0,
            rho_scale: 1.0,
            temp_scale_k: 12_000.0,
            regime_code: REGIME_IDEAL_NON_RADIATIVE,
        }
    }

    /// Número total de vóxeles `nr * ntheta * nphi`.
    pub fn voxel_count(&self) -> Option<usize> {
        let nr = self.dims[0] as usize;
        let nt = self.dims[1] as usize;
        let np = self.dims[2] as usize;
        nr.checked_mul(nt)?.checked_mul(np)
    }

    /// Validación fail-fast de todos los dominios físicos y estructurales.
    pub fn validate(&self) -> Result<(), String> {
        if self.magic != BHVOL_MAGIC {
            return Err("BhVolHeader: magic bytes inválidos".into());
        }
        if self.version != BHVOL_VERSION {
            return Err(format!("BhVolHeader: versión no soportada {}", self.version));
        }
        if self.dims[0] == 0 || self.dims[1] == 0 || self.dims[2] == 0 {
            return Err(format!("BhVolHeader: dimensiones nulas {:?}", self.dims));
        }
        if !self.spin_a.is_finite() || self.spin_a.abs() >= 1.0 {
            return Err(format!("BhVolHeader: spin_a fuera de (-1,1): {}", self.spin_a));
        }
        if !self.r_min.is_finite() || !self.r_max.is_finite() || self.r_min <= 0.0 || self.r_max <= self.r_min {
            return Err(format!(
                "BhVolHeader: rango radial inválido [{}, {}]",
                self.r_min, self.r_max
            ));
        }
        if !self.eos_gamma.is_finite() || self.eos_gamma <= 1.0 {
            return Err(format!("BhVolHeader: eos_gamma inválido {}", self.eos_gamma));
        }
        if !self.div_b_max.is_finite() || self.div_b_max < 0.0 {
            return Err(format!("BhVolHeader: div_b_max inválido {}", self.div_b_max));
        }
        if !self.temp_scale_k.is_finite() || self.temp_scale_k <= 0.0 {
            return Err(format!("BhVolHeader: temp_scale_k inválido {}", self.temp_scale_k));
        }
        Ok(())
    }

    /// Etiqueta explícita de régimen y límites del modelo físico.
    pub fn regime_label(&self) -> &'static str {
        match self.regime_code {
            REGIME_FISHBONE_MONCRIEF => {
                "Toro Fishbone–Moncrief (GRMHD ideal / no radiativo, emisión térmica Planck)"
            }
            _ => "Snapshot GRMHD ideal / no radiativo (emisión térmica Planck)",
        }
    }
}

/// Volumen 3D `.bhvol` en memoria, listo para subir a `wgpu::TextureFormat::Rgba16Float`.
///
/// Canales por vóxel `[u16; 4]` (IEEE-754 `f16`):
/// - `R`: densidad normalizada `ρ / ρ_max ∈ [0, 1]`
/// - `G`: temperatura normalizada `T / T_scale ∈ [0, 1]`
/// - `B`: velocidad angular orbital `Ω(r, θ)` (`u^φ / u^t`)
/// - `A`: magnitud del campo magnético normalizada `|B| / |B|_max ∈ [0, 1]`
#[derive(Debug, Clone)]
pub struct BhVolVolume {
    pub header: BhVolHeader,
    pub voxels_rgba16f: Vec<[u16; 4]>,
}

impl BhVolVolume {
    /// Construye un volumen validando cabecera y longitud exacta de vóxeles.
    pub fn new(header: BhVolHeader, voxels_rgba16f: Vec<[u16; 4]>) -> Result<Self, String> {
        header.validate()?;
        let expected = header
            .voxel_count()
            .ok_or_else(|| "BhVolVolume: overflow en dimensiones".to_string())?;
        if voxels_rgba16f.len() != expected {
            return Err(format!(
                "BhVolVolume: se esperaban {expected} vóxeles, recibidos {}",
                voxels_rgba16f.len()
            ));
        }
        Ok(Self {
            header,
            voxels_rgba16f,
        })
    }

    /// Serializa cabecera + vóxeles a bytes contiguos (formato `.bhvol`).
    pub fn to_bytes(&self) -> Vec<u8> {
        let header_bytes = bytemuck::bytes_of(&self.header);
        let voxel_bytes: &[u8] = bytemuck::cast_slice(&self.voxels_rgba16f);
        let mut out = Vec::with_capacity(header_bytes.len() + voxel_bytes.len());
        out.extend_from_slice(header_bytes);
        out.extend_from_slice(voxel_bytes);
        out
    }

    /// Deserializa y valida un volumen `.bhvol` desde memoria (`wasm32`-safe).
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, String> {
        let hdr_size = core::mem::size_of::<BhVolHeader>();
        if bytes.len() < hdr_size {
            return Err(format!(
                "BhVolVolume::from_bytes: archivo truncado ({} < {hdr_size} bytes)",
                bytes.len()
            ));
        }
        let header: BhVolHeader = bytemuck::pod_read_unaligned(&bytes[..hdr_size]);
        header.validate()?;
        let expected = header
            .voxel_count()
            .ok_or_else(|| "BhVolVolume: overflow en dimensiones".to_string())?;
        let payload = &bytes[hdr_size..];
        let expected_bytes = expected
            .checked_mul(8)
            .ok_or_else(|| "BhVolVolume: overflow en tamaño de payload".to_string())?;
        if payload.len() != expected_bytes {
            return Err(format!(
                "BhVolVolume::from_bytes: payload de {} bytes != {expected_bytes} esperados",
                payload.len()
            ));
        }
        let mut voxels = Vec::with_capacity(expected);
        for chunk in payload.as_chunks::<8>().0 {
            let r = u16::from_le_bytes([chunk[0], chunk[1]]);
            let g = u16::from_le_bytes([chunk[2], chunk[3]]);
            let b = u16::from_le_bytes([chunk[4], chunk[5]]);
            let a = u16::from_le_bytes([chunk[6], chunk[7]]);
            voxels.push([r, g, b, a]);
        }
        Ok(Self {
            header,
            voxels_rgba16f: voxels,
        })
    }

    /// Bytes crudos de los vóxeles `Rgba16Float` (8 bytes por vóxel) para `wgpu::Queue::write_texture`.
    pub fn raw_voxel_bytes(&self) -> &[u8] {
        bytemuck::cast_slice(&self.voxels_rgba16f)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn header_size_is_64_bytes_and_roundtrips() {
        assert_eq!(core::mem::size_of::<BhVolHeader>(), 64);
        let h = BhVolHeader::new([4, 3, 2]);
        let vox = vec![[0u16, 15360, 0, 0]; 24];
        let vol = BhVolVolume::new(h, vox).unwrap();
        let raw = vol.to_bytes();
        assert_eq!(raw.len(), 64 + 24 * 8);
        let back = BhVolVolume::from_bytes(&raw).unwrap();
        assert_eq!(back.header, vol.header);
        assert_eq!(back.voxels_rgba16f, vol.voxels_rgba16f);
    }
}
