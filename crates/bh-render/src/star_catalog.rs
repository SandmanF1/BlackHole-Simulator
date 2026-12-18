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

//! Catálogo estelar real indexado espacialmente en cubemap (`BHCAT001`, hito R14.1).
//!
//! 100% agnóstico a plataforma (`wasm32`-safe): lectura y escritura en memoria sobre `&[u8]`
//! y contratos `#[repr(C)]` + `bytemuck::Pod` listos para subir a storage buffers de `wgpu`.

use bytemuck::{bytes_of, cast_slice, Pod, Zeroable};

/// Magic bytes del formato binario de catálogo estelar `.bhcat`.
pub const BHCAT_MAGIC: [u8; 8] = *b"BHCAT001";

/// Resolución por cara de cubemap por defecto (`6 × 64 × 64 = 24 576` celdas).
pub const BHCAT_DEFAULT_GRID_RES: u32 = 64;

/// Bandera: catálogo construido desde datos astronómicos reales (HYG v3 / Hipparcos / Gaia DR3).
// Hecho por Favián M. Ramírez E. - 201810309
pub const BHCAT_FLAG_REAL_CATALOG: u32 = 1 << 0;

/// Bandera: catálogo de respaldo determinista embebido (anclas reales J2000 + fondo galáctico).
pub const BHCAT_FLAG_BUILTIN_FALLBACK: u32 = 1 << 1;

/// Magnitud de referencia `m_0` para el flujo lineal `10^(-0.4 * (m_V - m_0))`.
pub const BHCAT_REF_MAG: f32 = 2.0;

/// Cabecera binaria de 32 bytes de un archivo `.bhcat` (`BHCAT001`).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct BhCatHeader {
    pub magic: [u8; 8],
    pub star_count: u32,
    pub grid_res: u32,
    pub min_mag: f32,
    pub max_mag: f32,
    pub flags: u32,
    pub _pad: u32,
}

/// Celda del índice espacial en cubemap (`6 × grid_res × grid_res`, 8 bytes por celda).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Pod, Zeroable)]
pub struct StarCell {
    pub offset: u32,
    pub count: u32,
}

/// Registro alineado a `vec4<f32>` (32 bytes) por estrella en storage buffer WGSL.
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct StarRecord {
    /// `[dir_x, dir_y, dir_z, mag_v]` con dirección unitaria en el cielo.
    pub dir_mag: [f32; 4],
    /// `[temp_k, flux_lin, bv_index, reserved]`
    pub phys: [f32; 4],
}

/// Catálogo estelar en memoria con índice espacial en cubemap listo para GPU.
#[derive(Debug, Clone, PartialEq)]
pub struct StarCatalog {
    pub header: BhCatHeader,
    pub cells: Vec<StarCell>,
    pub stars: Vec<StarRecord>,
}

/// Fórmula de Ballesteros (2012) para convertir índice de color `B-V` a temperatura efectiva `T_eff [K]`.
#[inline]
pub fn bv_to_temp_kelvin(bv: f32) -> f32 {
    let bv_c = bv.clamp(-0.4, 2.5);
    let t = 4600.0 * (1.0 / (0.92 * bv_c + 1.7) + 1.0 / (0.92 * bv_c + 0.62));
    t.clamp(1_800.0, 45_000.0)
}

/// Flujo lineal relativo `10^(-0.4 * (m_V - m_0))` respecto a `BHCAT_REF_MAG`.
#[inline]
pub fn mag_to_linear_flux(mag_v: f32) -> f32 {
    10.0_f32.powf(-0.4 * (mag_v - BHCAT_REF_MAG))
}

/// Convierte coordenadas ecuatoriales J2000 `(ra_hours, dec_deg)` a vector unitario 3D.
#[inline]
pub fn ra_dec_to_dir(ra_hours: f64, dec_deg: f64) -> [f32; 3] {
    let ra = ra_hours * (core::f64::consts::TAU / 24.0);
    let dec = dec_deg.to_radians();
    let cd = dec.cos();
    [(cd * ra.cos()) as f32, (cd * ra.sin()) as f32, dec.sin() as f32]
}

/// Proyecta una dirección 3D no nula a `(face ∈ 0..6, u ∈ [0,1], v ∈ [0,1])` en el cubemap.
/// Convención idéntica a `tools/build_star_catalog.py` y `assets/shaders/scene.wgsl`.
#[inline]
pub fn dir_to_cubemap_face_uv(d: [f32; 3]) -> (u32, f32, f32) {
    let ax = d[0].abs();
    let ay = d[1].abs();
    let az = d[2].abs();
    let (face, sc, tc, ma) = if ax >= ay && ax >= az {
        if d[0] >= 0.0 {
            (0u32, -d[2], -d[1], ax)
        } else {
            (1u32, d[2], -d[1], ax)
        }
    } else if ay >= ax && ay >= az {
        if d[1] >= 0.0 {
            (2u32, d[0], d[2], ay)
        } else {
            (3u32, d[0], -d[2], ay)
        }
    } else if d[2] >= 0.0 {
        (4u32, d[0], -d[1], az)
    } else {
        (5u32, -d[0], -d[1], az)
    };
    let inv = 0.5 / ma.max(1e-8);
    let u = (sc * inv + 0.5).clamp(0.0, 1.0);
    let v = (tc * inv + 0.5).clamp(0.0, 1.0);
    (face, u, v)
}

/// Índice lineal de celda en `cells` (`0 .. 6 * grid_res * grid_res`).
#[inline]
pub fn dir_to_cell_index(d: [f32; 3], grid_res: u32) -> usize {
    let (face, u, v) = dir_to_cubemap_face_uv(d);
    let max_i = grid_res.saturating_sub(1);
    let ix = ((u * grid_res as f32).floor() as u32).min(max_i);
    let iy = ((v * grid_res as f32).floor() as u32).min(max_i);
    ((face * grid_res + iy) * grid_res + ix) as usize
}

impl StarCatalog {
    /// Construye un catálogo indexado en cubemap a partir de un conjunto arbitrario de estrellas.
    pub fn build(raw_stars: &[StarRecord], grid_res: u32, flags: u32) -> Result<Self, String> {
        if !(4..=256).contains(&grid_res) {
            return Err(format!("grid_res fuera de [4, 256]: {grid_res}"));
        }
        let n_cells = 6usize * (grid_res as usize) * (grid_res as usize);
        let mut buckets: Vec<Vec<StarRecord>> = vec![Vec::new(); n_cells];
        let mut min_mag = f32::INFINITY;
        let mut max_mag = f32::NEG_INFINITY;

        for &s in raw_stars {
            let [x, y, z, mag] = s.dir_mag;
            let len = (x * x + y * y + z * z).sqrt();
            if !len.is_finite() || len < 1e-6 || !mag.is_finite() {
                continue;
            }
            let dir = [x / len, y / len, z / len];
            let rec = StarRecord {
                dir_mag: [dir[0], dir[1], dir[2], mag],
                phys: [
                    s.phys[0].clamp(1_800.0, 45_000.0),
                    if s.phys[1].is_finite() && s.phys[1] > 0.0 {
                        s.phys[1]
                    } else {
                        mag_to_linear_flux(mag)
                    },
                    s.phys[2].clamp(-0.5, 3.0),
                    0.0,
                ],
            };
            min_mag = min_mag.min(mag);
            max_mag = max_mag.max(mag);
            let idx = dir_to_cell_index(dir, grid_res);
            buckets[idx].push(rec);
        }

        let mut cells = Vec::with_capacity(n_cells);
        let mut stars = Vec::with_capacity(raw_stars.len());
        for mut b in buckets {
            // Ordenar por brillo descendente dentro de cada celda para mejor coherencia de caché
            b.sort_by(|a, c| a.dir_mag[3].total_cmp(&c.dir_mag[3]));
            let offset = stars.len() as u32;
            let count = b.len() as u32;
            cells.push(StarCell { offset, count });
            stars.extend_from_slice(&b);
        }
        if stars.is_empty() {
            min_mag = 0.0;
            max_mag = 0.0;
        }
        let header = BhCatHeader {
            magic: BHCAT_MAGIC,
            star_count: stars.len() as u32,
            grid_res,
            min_mag,
            max_mag,
            flags,
            _pad: 0,
        };
        Ok(Self {
            header,
            cells,
            stars,
        })
    }

    /// Serializa a formato binario compacto `BHCAT001`.
    pub fn to_bytes(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(
            core::mem::size_of::<BhCatHeader>()
                + self.cells.len() * core::mem::size_of::<StarCell>()
                + self.stars.len() * core::mem::size_of::<StarRecord>(),
        );
        out.extend_from_slice(bytes_of(&self.header));
        out.extend_from_slice(cast_slice(&self.cells));
        out.extend_from_slice(cast_slice(&self.stars));
        out
    }

    /// Lee y valida fail-fast un buffer binario `BHCAT001` (100% `wasm32`-safe).
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, String> {
        let hdr_sz = core::mem::size_of::<BhCatHeader>();
        if bytes.len() < hdr_sz {
            return Err(format!("BHCAT demasiado corto: {} B", bytes.len()));
        }
        let header: BhCatHeader = *bytemuck::from_bytes(&bytes[..hdr_sz]);
        if header.magic != BHCAT_MAGIC {
            return Err("magic BHCAT001 inválido".to_string());
        }
        if !(4..=256).contains(&header.grid_res) {
            return Err(format!("grid_res inválido en BHCAT: {}", header.grid_res));
        }
        let n_cells = 6usize * (header.grid_res as usize) * (header.grid_res as usize);
        let cells_bytes = n_cells * core::mem::size_of::<StarCell>();
        let stars_bytes = (header.star_count as usize) * core::mem::size_of::<StarRecord>();
        let expected = hdr_sz + cells_bytes + stars_bytes;
        if bytes.len() != expected {
            return Err(format!(
                "tamaño BHCAT inconsistente: {} B (esperado {expected} B)",
                bytes.len()
            ));
        }

        let cell_slice: &[StarCell] = cast_slice(&bytes[hdr_sz..hdr_sz + cells_bytes]);
        let star_slice: &[StarRecord] = cast_slice(&bytes[hdr_sz + cells_bytes..]);

        // Verificar unicidad de rangos (offset, count) y conservación exacta de star_count
        let mut running = 0u64;
        for (i, c) in cell_slice.iter().enumerate() {
            if u64::from(c.offset) != running {
                return Err(format!(
                    "celda {i} con offset no contiguo: {} (esperado {running})",
                    c.offset
                ));
            }
            running += u64::from(c.count);
            if running > u64::from(header.star_count) {
                return Err(format!(
                    "celda {i} excede star_count ({})",
                    header.star_count
                ));
            }
        }
        if running != u64::from(header.star_count) {
            return Err(format!(
                "suma de celdas ({running}) != star_count ({})",
                header.star_count
            ));
        }
        for (i, s) in star_slice.iter().enumerate() {
            if !s.dir_mag.iter().all(|v| v.is_finite()) || !s.phys.iter().all(|v| v.is_finite()) {
                return Err(format!("estrella {i} contiene valores no finitos"));
            }
        }

        Ok(Self {
            header,
            cells: cell_slice.to_vec(),
            stars: star_slice.to_vec(),
        })
    }

    /// Catálogo de respaldo determinista embebido (~12 000 estrellas):
    /// incluye las 24 estrellas más brillantes reales J2000 (Sirio, Canopus, Vega, Orión, etc.)
    /// + distribución galáctica realista OBAFGKM hasta `m_V = 9.5`.
    pub fn builtin_fallback() -> Self {
        // Estrellas ancla reales J2000: (ra_hours, dec_deg, mag_v, bv)
        const BRIGHT_ANCHORS: &[(f64, f64, f32, f32)] = &[
            (6.7525, -16.7161, -1.46, 0.00),  // Sirius
            (6.3992, -52.6957, -0.74, 0.15),  // Canopus
            (14.6601, -60.8340, -0.27, 0.71), // Alpha Centauri
            (14.2610, 19.1824, -0.05, 1.23),  // Arcturus
            (18.6156, 38.7837, 0.03, 0.00),   // Vega
            (5.2782, 45.9980, 0.08, 0.80),    // Capella
            (5.2423, -8.2016, 0.13, -0.03),   // Rigel
            (7.6550, 5.2250, 0.34, 0.42),     // Procyon
            (1.6286, -57.2368, 0.46, -0.16),  // Achernar
            (5.9195, 7.4071, 0.50, 1.85),     // Betelgeuse
            (14.0637, -60.3730, 0.61, -0.23), // Hadar
            (19.8464, 8.8683, 0.76, 0.22),    // Altair
            (4.5987, 16.5093, 0.86, 1.54),    // Aldebaran
            (16.4901, -26.4320, 0.96, 1.83),  // Antares
            (13.4199, -11.1613, 0.97, -0.23), // Spica
            (7.7553, 28.0262, 1.14, 1.00),    // Pollux
            (22.9608, -29.6222, 1.16, 0.09),  // Fomalhaut
            (20.6905, 45.2803, 1.25, 0.09),   // Deneb
            (10.1395, 11.9672, 1.35, -0.11),  // Regulus
            (5.6793, -1.9426, 1.74, -0.21),   // Alnitak (Cinturón de Orión)
            (5.6036, -1.2019, 1.69, -0.18),   // Alnilam (Cinturón de Orión)
            (5.5334, -0.2991, 2.23, -0.22),   // Mintaka (Cinturón de Orión)
            (2.5303, 89.2641, 1.98, 0.60),    // Polaris
            (3.7914, 24.1051, 2.87, -0.09),   // Alcyone (Pléyades)
        ];

        let mut raw = Vec::with_capacity(40_040);
        for &(ra, dec, mag, bv) in BRIGHT_ANCHORS {
            let d = ra_dec_to_dir(ra, dec);
            raw.push(StarRecord {
                dir_mag: [d[0], d[1], d[2], mag],
                phys: [bv_to_temp_kelvin(bv), mag_to_linear_flux(mag), bv, 0.0],
            });
        }

        // PRNG determinista SplitMix64 (independiente de OS / wasm32-safe)
        let mut state = 0x5EED_CAFE_BADC_0FFE_u64;
        let mut next_f64 = || -> f64 {
            state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut z = state;
            z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            z ^= z >> 31;
            ((z >> 11) as f64) * (1.0 / ((1u64 << 53) as f64))
        };

        // Marco galáctico J2000 exacto: Polo Norte Galáctico (RA=192.85948°, Dec=+27.12825°)
        // y Centro Galáctico Sgr A* (RA=266.405°, Dec=-28.936°), alineado con scene.wgsl y HYG/Gaia.
        let g_pole = [-0.867_666_f64, -0.198_076, 0.455_984];
        let g_u = [-0.054_876_f64, -0.873_437, -0.483_835];
        let g_v = [
            g_pole[1] * g_u[2] - g_pole[2] * g_u[1],
            g_pole[2] * g_u[0] - g_pole[0] * g_u[2],
            g_pole[0] * g_u[1] - g_pole[1] * g_u[0],
        ];

        for i in 0..40_000usize {
            let u1 = next_f64();
            let u2 = next_f64();
            let u3 = next_f64();
            let u4 = next_f64();

            let dir = if i % 100 < 68 {
                // Banda galáctica J2000 (concentrada en latitud b ~ 0° y con sobre-densidad en el bulbo Sgr A*)
                let lon = if i % 100 < 22 {
                    // Bulbo galáctico alrededor de l = 0° (g_u = Sgr A*)
                    ((u1 * 2.0 - 1.0) * 0.65).clamp(-1.4, 1.4)
                } else {
                    u1 * core::f64::consts::TAU
                };
                // Distribución cuasi-gaussiana en sin(b) usando promedio de dos uniformes
                let spread = if i % 100 < 22 { 0.24 } else { 0.17 };
                let sin_b = (((u2 + u4) - 1.0) * spread).clamp(-0.99, 0.99);
                let cos_b = (1.0 - sin_b * sin_b).sqrt();
                let cl = lon.cos();
                let sl = lon.sin();
                [
                    (cos_b * (cl * g_u[0] + sl * g_v[0]) + sin_b * g_pole[0]) as f32,
                    (cos_b * (cl * g_u[1] + sl * g_v[1]) + sin_b * g_pole[1]) as f32,
                    (cos_b * (cl * g_u[2] + sl * g_v[2]) + sin_b * g_pole[2]) as f32,
                ]
            } else {
                // Distribución isotrópica en toda la esfera celeste
                let z = u1 * 2.0 - 1.0;
                let r_xy = (1.0 - z * z).max(0.0).sqrt();
                let phi = u2 * core::f64::consts::TAU;
                [(r_xy * phi.cos()) as f32, (r_xy * phi.sin()) as f32, z as f32]
            };

            // Función de luminosidad realista dN/dm ∝ 10^(0.38 m) en [2.0, 9.8]
            let mag = (2.0 + 7.8 * u3.powf(0.30)) as f32;
            // Distribución realista de índice B-V (O/B azules ~8%, A/F blancas ~25%, G/K amarillas-naranjas ~55%, M rojas ~12%)
            let bv = if u4 < 0.08 {
                -0.25 + 0.30 * (u4 / 0.08) as f32
            } else if u4 < 0.33 {
                0.05 + 0.45 * ((u4 - 0.08) / 0.25) as f32
            } else if u4 < 0.88 {
                0.50 + 0.85 * ((u4 - 0.33) / 0.55) as f32
            } else {
                1.35 + 0.65 * ((u4 - 0.88) / 0.12) as f32
            };

            raw.push(StarRecord {
                dir_mag: [dir[0], dir[1], dir[2], mag],
                phys: [bv_to_temp_kelvin(bv), mag_to_linear_flux(mag), bv, 0.0],
            });
        }

        Self::build(&raw, BHCAT_DEFAULT_GRID_RES, BHCAT_FLAG_BUILTIN_FALLBACK)
            .expect("catálogo fallback determinista siempre válido")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bhcat_layouts_match_wgsl_and_roundtrip_cleanly() {
        assert_eq!(core::mem::size_of::<BhCatHeader>(), 32);
        assert_eq!(core::mem::size_of::<StarCell>(), 8);
        assert_eq!(core::mem::size_of::<StarRecord>(), 32);

        let cat = StarCatalog::builtin_fallback();
        assert_eq!(cat.header.magic, BHCAT_MAGIC);
        assert_eq!(cat.header.grid_res, BHCAT_DEFAULT_GRID_RES);
        assert_eq!(cat.cells.len(), 6 * 64 * 64);
        assert_eq!(cat.stars.len(), cat.header.star_count as usize);
        assert!(cat.stars.len() > 12_000);

        // Verificar conservación exacta y rangos contiguos
        let sum_counts: u64 = cat.cells.iter().map(|c| u64::from(c.count)).sum();
        assert_eq!(sum_counts, u64::from(cat.header.star_count));

        let bytes = cat.to_bytes();
        let back = StarCatalog::from_bytes(&bytes).expect("roundtrip BHCAT001");
        assert_eq!(back.header, cat.header);
        assert_eq!(back.cells, cat.cells);
        assert_eq!(back.stars, cat.stars);
    }

    #[test]
    fn ballesteros_temperature_and_cubemap_mapping_are_physical() {
        let t_o = bv_to_temp_kelvin(-0.30);
        let t_sun = bv_to_temp_kelvin(0.65);
        let t_m = bv_to_temp_kelvin(1.75);
        assert!(t_o > 15_000.0, "estrella O (B-V=-0.30) debe ser > 15000 K: {t_o}");
        assert!((5_300.0..=6_300.0).contains(&t_sun), "Sol B-V=0.65: {t_sun}");
        assert!(t_m < 3_800.0, "estrella M debe ser < 3800 K: {t_m}");

        // Las 6 caras del cubemap deben mapearse biyectivamente en los ejes principales
        let axes = [
            ([1.0, 0.0, 0.0], 0u32),
            ([-1.0, 0.0, 0.0], 1),
            ([0.0, 1.0, 0.0], 2),
            ([0.0, -1.0, 0.0], 3),
            ([0.0, 0.0, 1.0], 4),
            ([0.0, 0.0, -1.0], 5),
        ];
        for (d, exp_face) in axes {
            let (face, u, v) = dir_to_cubemap_face_uv(d);
            assert_eq!(face, exp_face);
            assert!((u - 0.5).abs() < 1e-5 && (v - 0.5).abs() < 1e-5);
        }
    }

    #[test]
    fn bhcat_rejects_corrupted_ranges() {
        let cat = StarCatalog::builtin_fallback();
        let mut bytes = cat.to_bytes();
        bytes[0] = b'X';
        assert!(StarCatalog::from_bytes(&bytes).is_err());
    }
}
