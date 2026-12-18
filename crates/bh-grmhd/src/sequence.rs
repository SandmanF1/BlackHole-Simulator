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

//! Secuencias temporales 4D `.bhvol` (`BHVOL002`) retrocompatibles con `.bhvol` de 1 frame (`BHVOL001`).
//!
//! 100% agnóstico a plataforma (`wasm32`-safe): serialización y muestreo temporal sobre `&[u8]`.

use bytemuck::{Pod, Zeroable};

use crate::format::{BhVolVolume, BHVOL_MAGIC};

/// Magic bytes para secuencias multi-frame `.bhvol` 4D.
pub const BHVOL_SEQ_MAGIC: [u8; 8] = *b"BHVOL002";

/// Cabecera de 32 bytes de una secuencia 4D `.bhvol`.
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct BhVolSeqHeader {
    pub magic: [u8; 8],
    pub version: u32,
    pub frame_count: u32,
    pub dt_geom: f32,
    pub t_start_m: f32,
    pub flags: u32,
    pub _pad: u32,
}

/// Secuencia ordenada de snapshots 3D `.bhvol` con tiempos geométricos `t_m`.
#[derive(Debug, Clone)]
// Hecho por Favián M. Ramírez E. - 201810309
pub struct BhVolSequence {
    pub frames: Vec<BhVolVolume>,
    pub times_m: Vec<f32>,
    pub dt_geom: f32,
    pub label: String,
    pub is_synthetic_demo: bool,
}

impl BhVolSequence {
    /// Crea una secuencia a partir de frames y tiempos validados.
    pub fn new(
        frames: Vec<BhVolVolume>,
        times_m: Vec<f32>,
        label: impl Into<String>,
        is_synthetic_demo: bool,
    ) -> Result<Self, String> {
        if frames.is_empty() || frames.len() != times_m.len() {
            return Err("BhVolSequence: frames vacíos o desalineados con times_m".into());
        }
        let dt_geom = if times_m.len() >= 2 {
            (times_m[1] - times_m[0]).max(1e-3)
        } else {
            10.0
        };
        Ok(Self {
            frames,
            times_m,
            dt_geom,
            label: label.into(),
            is_synthetic_demo,
        })
    }

    /// Envuelve un volumen `.bhvol` de 1 solo frame en una secuencia retrocompatible.
    pub fn from_single(vol: BhVolVolume, label: impl Into<String>) -> Self {
        let is_synth = (vol.header.flags & crate::format::FLAG_SYNTHETIC_FM) != 0;
        Self {
            frames: vec![vol],
            times_m: vec![0.0],
            dt_geom: 10.0,
            label: label.into(),
            is_synthetic_demo: is_synth,
        }
    }

    /// Número de frames en la secuencia.
    pub fn len(&self) -> usize {
        self.frames.len()
    }

    pub fn is_empty(&self) -> bool {
        self.frames.is_empty()
    }

    /// Duración total de la secuencia en tiempo geométrico `M`.
    pub fn duration_m(&self) -> f32 {
        if self.frames.len() <= 1 {
            self.dt_geom
        } else {
            self.dt_geom * self.frames.len() as f32
        }
    }

    /// Devuelve `(idx_a, idx_b, alpha, dt_frame)` para interpolar en `t_sim_m`.
    pub fn sample_pair(&self, t_sim_m: f64, looping: bool) -> (usize, usize, f32, f32) {
        let n = self.frames.len();
        if n <= 1 {
            return (0, 0, 0.0, self.dt_geom);
        }
        let dt = f64::from(self.dt_geom.max(1e-3));
        let pos = if looping {
            let period = dt * n as f64;
            let wrapped = t_sim_m.rem_euclid(period);
            wrapped / dt
        } else {
            (t_sim_m / dt).clamp(0.0, (n - 1) as f64)
        };
        let idx_a = (pos.floor() as usize).min(n - 1);
        let idx_b = if looping {
            (idx_a + 1) % n
        } else {
            (idx_a + 1).min(n - 1)
        };
        let alpha = (pos - pos.floor()).clamp(0.0, 1.0) as f32;
        (idx_a, idx_b, alpha, self.dt_geom)
    }

    /// Serializa a formato `BHVOL002` (o `BHVOL001` si solo tiene 1 frame).
    pub fn to_bytes(&self) -> Vec<u8> {
        if self.frames.len() == 1 {
            return self.frames[0].to_bytes();
        }
        let hdr = BhVolSeqHeader {
            magic: BHVOL_SEQ_MAGIC,
            version: 1,
            frame_count: self.frames.len() as u32,
            dt_geom: self.dt_geom,
            t_start_m: self.times_m[0],
            flags: if self.is_synthetic_demo { 1 } else { 0 },
            _pad: 0,
        };
        let mut out = Vec::new();
        out.extend_from_slice(bytemuck::bytes_of(&hdr));
        let encoded: Vec<Vec<u8>> = self.frames.iter().map(BhVolVolume::to_bytes).collect();
        for (i, buf) in encoded.iter().enumerate() {
            out.extend_from_slice(&self.times_m[i].to_le_bytes());
            out.extend_from_slice(&(buf.len() as u32).to_le_bytes());
        }
        for buf in encoded {
            out.extend_from_slice(&buf);
        }
        out
    }

    /// Deserializa automáticamente un archivo `.bhvol` de 1 frame (`BHVOL001`) o 4D (`BHVOL002`).
    pub fn from_bytes(bytes: &[u8], label: impl Into<String>) -> Result<Self, String> {
        if bytes.len() < 8 {
            return Err("BhVolSequence::from_bytes: archivo demasiado corto".into());
        }
        let label_s = label.into();
        if bytes[..8] == BHVOL_MAGIC {
            let vol = BhVolVolume::from_bytes(bytes)?;
            return Ok(Self::from_single(vol, label_s));
        }
        if bytes[..8] != BHVOL_SEQ_MAGIC {
            return Err("BhVolSequence::from_bytes: magic bytes desconocidos (esperado BHVOL001 o BHVOL002)".into());
        }
        let hdr_sz = core::mem::size_of::<BhVolSeqHeader>();
        if bytes.len() < hdr_sz {
            return Err("BhVolSequence::from_bytes: cabecera BHVOL002 truncada".into());
        }
        let hdr: BhVolSeqHeader = bytemuck::pod_read_unaligned(&bytes[..hdr_sz]);
        let count = hdr.frame_count as usize;
        if count == 0 {
            return Err("BhVolSequence::from_bytes: frame_count == 0".into());
        }
        let toc_bytes = count
            .checked_mul(8)
            .ok_or_else(|| "BhVolSequence: overflow en TOC".to_string())?;
        let mut cursor = hdr_sz + toc_bytes;
        if bytes.len() < cursor {
            return Err("BhVolSequence::from_bytes: tabla de frames truncada".into());
        }
        let mut times_m = Vec::with_capacity(count);
        let mut lens = Vec::with_capacity(count);
        for i in 0..count {
            let off = hdr_sz + i * 8;
            let t = f32::from_le_bytes(bytes[off..off + 4].try_into().unwrap());
            let l = u32::from_le_bytes(bytes[off + 4..off + 8].try_into().unwrap()) as usize;
            times_m.push(t);
            lens.push(l);
        }
        let mut frames = Vec::with_capacity(count);
        for l in lens {
            if cursor + l > bytes.len() {
                return Err("BhVolSequence::from_bytes: frame truncado".into());
            }
            frames.push(BhVolVolume::from_bytes(&bytes[cursor..cursor + l])?);
            cursor += l;
        }
        Ok(Self {
            frames,
            times_m,
            dt_geom: hdr.dt_geom.max(1e-3),
            label: label_s,
            is_synthetic_demo: (hdr.flags & 1) != 0,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::torus::{generate_fishbone_moncrief, FishboneMoncriefParams};

    #[test]
    fn bhvol_sequence_roundtrips_single_and_multi_frame() {
        let mut p = FishboneMoncriefParams::default();
        p.dims = [16, 12, 12];
        let v0 = generate_fishbone_moncrief(p).unwrap();
        let v1 = v0.clone();

        // Retrocompatibilidad BHVOL001
        let single_bytes = v0.to_bytes();
        let seq1 = BhVolSequence::from_bytes(&single_bytes, "single").unwrap();
        assert_eq!(seq1.len(), 1);

        // Multi-frame BHVOL002
        let seq2 = BhVolSequence::new(vec![v0, v1], vec![0.0, 12.5], "multi", true).unwrap();
        let raw = seq2.to_bytes();
        assert_eq!(&raw[..8], &BHVOL_SEQ_MAGIC);
        let back = BhVolSequence::from_bytes(&raw, "multi").unwrap();
        assert_eq!(back.len(), 2);
        assert!((back.dt_geom - 12.5).abs() < 1e-5);
        let (a, b, alpha, _) = back.sample_pair(18.75, true);
        assert_eq!((a, b), (1, 0));
        assert!((alpha - 0.5).abs() < 1e-5);
    }
}
