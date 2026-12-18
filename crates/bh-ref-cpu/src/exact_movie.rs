//! Motor offline en CPU (`f64` + `rayon`) para el modo **Prerenderizado**:
//! - Perfil **Exacto**: geodésicas nulas 3D exactas en Kerr (Boyer–Lindquist + Carter + RK45 `f64`),
//!   proyección por tétrada ZAMO, caída geodésica de Cunningham (`r_+ < r < r_ISCO`) con factor `g`
//!   covariante exacto incluyendo `k_r u^r`, integral de Planck en `f64` sin LUT, radiación de retorno
//!   por geodésica curva RK45 y soporte directo de volúmenes GRMHD (`.bhvol`) con transferencia
//!   radiativa invariante. Cero ruido procedural y cero rayos euclídeos.
//! - Perfil **Cinematográfico**: trazador volumétrico 3D artístico con morfología vertical de doble
//!   capa (`H_core` + corona `H_env`), turbulencia filamentosa anisotrópica + remolinos 3D,
//!   auto-sombreado radial determinista con efecto *powder* y bloom óptico HDR lineal.

use std::f64::consts::{PI, TAU};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, OnceLock};

use bh_grmhd::f16::f16_bits_to_f32 as f16_to_f32;
use bh_grmhd::{generate_fishbone_moncrief, BhVolVolume, FishboneMoncriefParams};
use bh_physics::config::RENDER_FOCAL;
use bh_physics::kerr::{
    a_of, covariant_disk_g_kerr, disk_g_factor_kerr, horizon_r, isco_pro, nt_flux_kerr,
};
use bh_physics::kerr3d::{init_null_ray_from_tetrad, kerr3d_mino_rhs, kerr_metric_bl};
use bh_physics::rk45::rk45_step;
use bh_physics::spectrum::planck_band_rgb;
use rayon::prelude::*;

/// Perfil de prerenderizado offline.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PrerenderMode {
    /// Rigor físico máximo: cero ruido procedural ni aproximaciones euclídeas.
    Exact,
    /// Render volumétrico 3D artístico con doble capa, filamentos, auto-sombreado y bloom HDR.
    Cinematic,
}

/// Fuente de materia física para el perfil `Prerenderizado → Exacto`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExactSource {
    /// Disco ecuatorial delgado Novikov–Thorne / Page–Thorne + caída de Cunningham.
    NovikovThorne,
    /// Integración covariante directa de un volumen GRMHD (`.bhvol`).
    GrmhdVolume,
}

/// Configuración del renderizador offline en `f64`.
#[derive(Debug, Clone)]
pub struct ExactMovieConfig {
    pub mode: PrerenderMode,
    pub exact_source: ExactSource,
    /// Habilita radiación de retorno mediante segunda geodésica curva RK45 en `Exacto → Novikov–Thorne`.
    pub returning_radiation: bool,
    /// Volumen `.bhvol` activo para `Exacto → Volumen GRMHD`.
    pub grmhd_volume: Option<Arc<BhVolVolume>>,
    /// Emisión sincrotrón óptica delgada (`true`) vs térmica Planck (`false`) en `Exacto → GRMHD`.
    pub grmhd_synchrotron: bool,
    pub width: u32,
    pub height: u32,
    pub mass: f64,
    pub spin: f64,
    /// Distancia del observador $r_0$ en unidades geométricas $M$.
    pub cam_r0: f64,
    /// Inclinación polar del observador $\theta_0 \in (0, \pi)$ en radianes ($\pi/2$ = ecuador).
    pub cam_theta0: f64,
    /// Azimut inicial del observador $\phi_0$ en radianes.
    pub cam_phi0: f64,
    /// Barrido azimutal de cámara a lo largo de la secuencia (radianes).
    pub cam_orbit_sweep_rad: f64,
    pub disk_enabled: bool,
    pub disk_in: f64,
    pub disk_out: f64,
    pub disk_temp_peak_k: f64,
    pub disk_gain: f64,
    /// Relación de aspecto vertical del núcleo `H_core/R` (perfil `Cinematográfico`).
    pub disk_aspect_h_r: f64,
    /// Densidad óptica del medio (perfil `Cinematográfico` y `GRMHD`).
    pub gas_opacity: f64,
    /// Albedo de dispersión volumétrica (perfil `Cinematográfico`).
    pub scatter_albedo: f64,
    /// Anisotropía Henyey–Greenstein `g_HG` (perfil `Cinematográfico`).
    pub hg_anisotropy: f64,
    /// Rebotes de dispersión indirecta en perfil `Cinematográfico` (`0..=8`).
    pub path_bounces: u32,
    /// Intensidad de corrimiento Doppler en `Cinematográfico` (`0.0..=1.0`, default `0.30`; `Exacto` siempre usa `1.0`).
    pub doppler_strength: f64,
    /// Estilo espectral (`0` = Planck científico, `1` = Medio texturizado, `2` = Falso color EHT).
    pub gas_style: u8,
    /// Bloom óptico HDR lineal antes de AgX (`0.0` en `Exacto`, `~0.18` en `Cinematográfico`).
    pub bloom_strength: f64,
    /// Matiz de la Vía Láctea (`0` = Neutro, `1` = Verdoso, `2` = Violáceo).
    pub sky_tint: u8,
    /// Tiempo geométrico inicial $t_0$ [M].
    pub t_start_m: f64,
    /// Tiempo geométrico final $t_1$ [M].
    pub t_end_m: f64,
    /// Número de frames a renderizar (`1` = snapshot único).
    pub num_frames: usize,
    /// Muestras quasi-Monte Carlo R2 por píxel (`1..=64`).
    pub spp: u32,
    /// Tolerancia relativa del integrador adaptativo RK45 (`1e-6`..`1e-9`).
    pub rtol: f64,
    /// Máximo de pasos RK45 por rayo.
    pub max_steps: usize,
    /// Exposición lineal efectiva (`exposure * 2^exposure_ev`).
    pub exposure: f64,
    /// Operador de tonemapping (`0` = ACES, `1` = AgX).
    pub tonemap: u8,
    /// Contraste de post-proceso (`0.5..=1.8`, default `1.0`).
    pub contrast: f64,
    /// Saturación de post-proceso (`0.0..=2.0`, default `1.0`).
    pub saturation: f64,
    /// Incluir cielo estelar y banda galáctica J2000 en `f64`.
    pub include_sky: bool,
    /// Denoiser À-Trous opcional (`false` por defecto).
    pub ffx_denoise: bool,
    /// Nitidez RCAS (`0.0` por defecto).
    pub ffx_rcas: f64,
}

impl Default for ExactMovieConfig {
    fn default() -> Self {
        Self {
            mode: PrerenderMode::Exact,
            exact_source: ExactSource::NovikovThorne,
            returning_radiation: false,
            grmhd_volume: None,
            grmhd_synchrotron: false,
            width: 640,
            height: 360,
            mass: 1.0,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 85.0_f64.to_radians(),
            cam_phi0: 0.0,
            cam_orbit_sweep_rad: 0.0,
            disk_enabled: true,
            disk_in: 2.32,
            disk_out: 24.0,
            disk_temp_peak_k: 8_500.0,
            disk_gain: 1.25,
            disk_aspect_h_r: 0.028,
            gas_opacity: 0.70,
            scatter_albedo: 0.20,
            hg_anisotropy: 0.45,
            path_bounces: 0,
            doppler_strength: 0.30,
            gas_style: 1,
            bloom_strength: 0.10,
            sky_tint: 0,
            t_start_m: 0.0,
            t_end_m: 200.0,
            num_frames: 24,
            spp: 4,
            rtol: 1e-6,
            max_steps: 2_400,
            exposure: 1.15,
            tonemap: 1,
            contrast: 1.0,
            saturation: 1.0,
            include_sky: true,
            ffx_denoise: false,
            ffx_rcas: 0.0,
        }
    }
}

/// Datos físicos exactos en `f64` registrados en un píxel de un fotograma prerenderizado.
#[derive(Debug, Clone, Copy, Default)]
pub struct ExactPixelData {
    pub captured: bool,
    /// Radio de Boyer–Lindquist del cruce principal con el disco (`0.0` si no cruza).
    pub r_hit: f64,
    /// Azimut de Boyer–Lindquist $\phi$ del cruce principal [rad].
    pub phi_hit: f64,
    /// Retardo coordenado de vuelo del fotón $\Delta t$ [M].
    pub t_flight: f64,
    /// Parámetro de impacto efectivo $b$ [M].
    pub b_impact: f64,
    /// Factor exacto de corrimiento Doppler + gravitacional de Kerr $g = \nu_{\text{obs}}/\nu_{\text{em}}$.
    pub g_factor: f64,
    /// Temperatura emitida local $T_{\text{em}}$ [K].
    pub t_em_k: f64,
    /// Temperatura observada $T_{\text{obs}} = g\,T_{\text{em}}$ [K].
    pub t_obs_k: f64,
    /// Intensidad bolométrica observada acumulada $I_{\text{obs}}$.
    pub i_bol: f64,
    /// Número total de cruces ecuatoriales (≥2 indica anillos de fotones).
    pub n_crossings: u32,
    /// Radiancia lineal HDR exacta (sin tonemapping).
    pub hdr_rgb: [f64; 3],
}

/// Un fotograma completo de una secuencia prerenderizada (`f64`).
#[derive(Debug, Clone)]
pub struct ExactFrame {
    pub index: usize,
    pub t_sim_m: f64,
    pub cam_phi0: f64,
    pub width: u32,
    pub height: u32,
    pub pixels: Vec<ExactPixelData>,
    pub rgba8: Vec<u8>,
}

impl ExactFrame {
    /// Consulta los datos físicos `f64` en coordenadas normalizadas de pantalla `(u, v) ∈ [0, 1]²`.
    pub fn sample_uv(&self, u: f64, v: f64) -> ExactPixelData {
        if self.width == 0 || self.height == 0 || self.pixels.is_empty() {
            return ExactPixelData::default();
        }
        let x = ((u.clamp(0.0, 1.0) * f64::from(self.width - 1)).round() as u32).min(self.width - 1);
        let y =
            ((v.clamp(0.0, 1.0) * f64::from(self.height - 1)).round() as u32).min(self.height - 1);
        self.pixels[(y * self.width + x) as usize]
    }

    /// Fracción de píxeles capturados por el horizonte de sucesos.
    pub fn shadow_fraction(&self) -> f64 {
        if self.pixels.is_empty() {
            return 0.0;
        }
        let cap = self.pixels.iter().filter(|p| p.captured).count();
        cap as f64 / self.pixels.len() as f64
    }

    /// Regenera `rgba8` directamente desde `hdr_rgb` lineal sin volver a trazar rayos.
    pub fn retonemap(
        &mut self,
        exposure: f64,
        tonemap: u8,
        contrast: f64,
        saturation: f64,
        bloom_strength: f64,
        rcas: f64,
    ) {
        if self.width == 0 || self.height == 0 || self.pixels.is_empty() {
            return;
        }
        let mut hdr_buf: Vec<[f64; 3]> = self.pixels.iter().map(|p| p.hdr_rgb).collect();
        if bloom_strength > 1e-3 {
            apply_hdr_optical_bloom_f64(&mut hdr_buf, self.width, self.height, bloom_strength);
        }
        let exp = exposure.clamp(0.01, 64.0);
        let mapped: Vec<[u8; 4]> = hdr_buf
            .par_iter()
            .map(|rgb| tonemap_hdr_to_srgb8(*rgb, exp, tonemap, contrast, saturation))
            .collect();
        let mut rgba8 = Vec::with_capacity(mapped.len() * 4);
        for px in &mapped {
            rgba8.extend_from_slice(px);
        }
        self.rgba8 = if rcas > 1e-3 {
            ffx_rcas_srgb8(&rgba8, self.width, self.height, rcas)
        } else {
            rgba8
        };
    }

    /// Exporta el fotograma a PNG RGBA8.
    pub fn save_png(&self, path: &Path) -> Result<(), String> {
        let file = File::create(path).map_err(|e| format!("crear PNG {}: {e}", path.display()))?;
        let w = BufWriter::new(file);
        let mut encoder = png::Encoder::new(w, self.width, self.height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder
            .write_header()
            .map_err(|e| format!("header PNG: {e}"))?;
        writer
            .write_image_data(&self.rgba8)
            .map_err(|e| format!("escribir PNG: {e}"))
    }

    /// Exporta un mapa CSV con los datos físicos `f64` (submuestreado cada `stride` px).
    pub fn save_telemetry_csv(&self, path: &Path, stride: u32) -> Result<(), String> {
        let s = stride.max(1);
        let file = File::create(path).map_err(|e| format!("crear CSV {}: {e}", path.display()))?;
        let mut w = BufWriter::new(file);
        writeln!(
            w,
            "x,y,captured,r_hit_m,phi_hit_rad,t_flight_m,b_impact_m,g_factor,t_em_k,t_obs_k,i_bol,n_crossings"
        )
        .map_err(|e| format!("escribir CSV: {e}"))?;
        for y in (0..self.height).step_by(s as usize) {
            for x in (0..self.width).step_by(s as usize) {
                let p = self.pixels[(y * self.width + x) as usize];
                writeln!(
                    w,
                    "{},{},{},{:.8},{:.8},{:.6},{:.8},{:.8},{:.3},{:.3},{:.6e},{}",
                    x,
                    y,
                    u8::from(p.captured),
                    p.r_hit,
                    p.phi_hit,
                    p.t_flight,
                    p.b_impact,
                    p.g_factor,
                    p.t_em_k,
                    p.t_obs_k,
                    p.i_bol,
                    p.n_crossings
                )
                .map_err(|e| format!("escribir CSV: {e}"))?;
            }
        }
        Ok(())
    }
}

/// Secuencia prerenderizada completa en `f64`.
#[derive(Debug, Clone)]
pub struct ExactMovieSequence {
    pub config: ExactMovieConfig,
    pub frames: Vec<ExactFrame>,
}

// --- Utilidades matemáticas y PRNG determinista ---

#[inline]
fn smoothstep_f64(edge0: f64, edge1: f64, x: f64) -> f64 {
    let t = ((x - edge0) / (edge1 - edge0).max(1e-12)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[inline]
fn hash3_f64(ix: i32, iy: i32, iz: i32) -> f64 {
    let mut n = (ix as u64)
        .wrapping_mul(374_761_393)
        .wrapping_add((iy as u64).wrapping_mul(668_265_263))
        .wrapping_add((iz as u64).wrapping_mul(2_147_483_647));
    n = (n ^ (n >> 13)).wrapping_mul(1_274_126_177);
    n ^= n >> 16;
    (n & 0x00FF_FFFF) as f64 / 16_777_216.0
}

fn vnoise3_f64(x: f64, y: f64, z: f64) -> f64 {
    let ix = x.floor() as i32;
    let iy = y.floor() as i32;
    let iz = z.floor() as i32;
    let fx = x - f64::from(ix);
    let fy = y - f64::from(iy);
    let fz = z - f64::from(iz);
    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uy = fy * fy * (3.0 - 2.0 * fy);
    let uz = fz * fz * (3.0 - 2.0 * fz);

    let c000 = hash3_f64(ix, iy, iz);
    let c100 = hash3_f64(ix + 1, iy, iz);
    let c010 = hash3_f64(ix, iy + 1, iz);
    let c110 = hash3_f64(ix + 1, iy + 1, iz);
    let c001 = hash3_f64(ix, iy, iz + 1);
    let c101 = hash3_f64(ix + 1, iy, iz + 1);
    let c011 = hash3_f64(ix, iy + 1, iz + 1);
    let c111 = hash3_f64(ix + 1, iy + 1, iz + 1);

    let x00 = c000 + (c100 - c000) * ux;
    let x10 = c010 + (c110 - c010) * ux;
    let x01 = c001 + (c101 - c001) * ux;
    let x11 = c011 + (c111 - c011) * ux;
    let y0 = x00 + (x10 - x00) * uy;
    let y1 = x01 + (x11 - x01) * uy;
    y0 + (y1 - y0) * uz
}

fn fbm3_f64(x: f64, y: f64, z: f64) -> f64 {
    let mut sum = 0.0;
    let mut amp = 0.50;
    let mut freq = 1.0;
    let mut norm = 0.0;
    for _ in 0..6 {
        sum += amp * vnoise3_f64(x * freq, y * freq, z * freq);
        norm += amp;
        freq *= 2.05;
        amp *= 0.50;
    }
    sum / norm
}

/// Generador determinista PCG para muestreo reproducible.
#[derive(Clone, Copy)]
pub struct McRng(u64);

impl McRng {
    pub fn new(seed: u64) -> Self {
        let mut s = seed ^ 0x9E37_79B9_7F4A_7C15;
        s = (s ^ (s >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        s = (s ^ (s >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        Self(s ^ (s >> 31))
    }

    #[inline]
    fn next_f64(&mut self) -> f64 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        let x = ((self.0 >> 18) ^ self.0) >> 27;
        let rot = (self.0 >> 59) as u32;
        let v = (x as u32).rotate_right(rot);
        f64::from(v) * (1.0 / 4_294_967_296.0)
    }
}

#[inline]
fn omega_kerr_exact(r: f64, a_star: f64, m: f64) -> f64 {
    let rm = (r / m.max(1e-6)).max(1.05);
    1.0 / (m.max(1e-6) * (rm * rm.sqrt() + a_star))
}

#[inline]
fn apply_eht_palette(i_dir: f64) -> [f64; 3] {
    let lum = (1.0 + 4.5 * i_dir.max(0.0)).ln() / 3.4;
    let x = lum.clamp(0.0, 1.0);
    let eht = [
        (2.0 * x).clamp(0.0, 1.0),
        (2.0 * x - 0.5).clamp(0.0, 1.0),
        (2.0 * x - 1.0).clamp(0.0, 1.0),
    ];
    let sc = 0.4 + 2.2 * lum;
    [eht[0] * sc, eht[1] * sc, eht[2] * sc]
}

// ============================================================================
// PERFIL 1: PRERENDERIZADO → EXACTO (COVARIANTE PURO, CERO RUIDO PROCEDURAL)
// ============================================================================

/// Tabla radial precalculada del flujo exacto Page–Thorne `nt_flux_kerr(r, a*, M)` normalizada al pico.
struct ExactNtFluxTable {
    r_isco: f64,
    r_out: f64,
    peak_flux: f64,
    samples: Vec<f64>,
}

impl ExactNtFluxTable {
    fn build(a_star: f64, m: f64, r_out: f64) -> Self {
        let r_isco = isco_pro(a_star, m).unwrap_or(6.0 * m);
        let r_hi = r_out.max(r_isco + 2.0 * m);
        let n = 128usize;
        let mut raw = Vec::with_capacity(n);
        let mut peak = 1e-18_f64;
        let log_span = (r_hi / r_isco).ln().max(1e-4);
        for i in 0..n {
            let frac = i as f64 / (n - 1) as f64;
            let r = r_isco * (frac * log_span).exp();
            let f = nt_flux_kerr(r, a_star, m).unwrap_or(0.0).max(0.0);
            if f > peak {
                peak = f;
            }
            raw.push(f);
        }
        let samples = raw.into_iter().map(|v| v / peak).collect();
        Self {
            r_isco,
            r_out: r_hi,
            peak_flux: peak,
            samples,
        }
    }

    #[inline]
    fn eval_norm(&self, r: f64) -> f64 {
        if r <= self.r_isco || r > self.r_out || self.peak_flux <= 0.0 {
            return 0.0;
        }
        let log_span = (self.r_out / self.r_isco).ln().max(1e-4);
        let t = ((r / self.r_isco).ln() / log_span).clamp(0.0, 1.0);
        let fidx = t * ((self.samples.len() - 1) as f64);
        let i0 = (fidx.floor() as usize).min(self.samples.len() - 2);
        let frac = fidx - (i0 as f64);
        self.samples[i0] * (1.0 - frac) + self.samples[i0 + 1] * frac
    }
}

/// Muestreo trilineal en `f64` de un volumen `.bhvol` en coordenadas esféricas-logarítmicas `(r, θ, φ)`.
fn sample_bhvol_trilinear(vol: &BhVolVolume, r: f64, theta: f64, phi: f64) -> Option<[f64; 4]> {
    let hdr = &vol.header;
    let r_min = f64::from(hdr.r_min);
    let r_max = f64::from(hdr.r_max);
    if r < r_min || r > r_max {
        return None;
    }
    let nr = hdr.dims[0] as usize;
    let nt = hdr.dims[1] as usize;
    let np = hdr.dims[2] as usize;
    if nr < 2 || nt < 2 || np < 2 {
        return None;
    }
    let u = ((r / r_min).ln() / (r_max / r_min).ln().max(1e-6)).clamp(0.0, 1.0) * ((nr - 1) as f64);
    let v = (theta.clamp(0.0, PI) / PI) * ((nt - 1) as f64);
    let w = (phi.rem_euclid(TAU) / TAU) * (np as f64);

    let ir0 = (u.floor() as usize).min(nr - 2);
    let it0 = (v.floor() as usize).min(nt - 2);
    let ip0 = (w.floor() as usize) % np;
    let ip1 = (ip0 + 1) % np;
    let fu = u - (ir0 as f64);
    let fv = v - (it0 as f64);
    let fw = w - w.floor();

    let read_vox = |ir: usize, it: usize, ip: usize| -> [f64; 4] {
        let idx = (ip * nt + it) * nr + ir;
        let q = vol.voxels_rgba16f[idx];
        [
            f64::from(f16_to_f32(q[0])),
            f64::from(f16_to_f32(q[1])),
            f64::from(f16_to_f32(q[2])),
            f64::from(f16_to_f32(q[3])),
        ]
    };

    let mut out = [0.0_f64; 4];
    for dz in 0..2 {
        let ip = if dz == 0 { ip0 } else { ip1 };
        let wz = if dz == 0 { 1.0 - fw } else { fw };
        for dy in 0..2 {
            let it = it0 + dy;
            let wy = if dy == 0 { 1.0 - fv } else { fv };
            for dx in 0..2 {
                let ir = ir0 + dx;
                let wx = if dx == 0 { 1.0 - fu } else { fu };
                let wt = wx * wy * wz;
                let vox = read_vox(ir, it, ip);
                for c in 0..4 {
                    out[c] += vox[c] * wt;
                }
            }
        }
    }
    Some(out)
}

/// Evalúa radiación de retorno gravitacional mediante geodésicas curvas RK45 lanzadas desde
/// el plano ecuatorial (cuadratura hemisférica con albedo ≤ 1, cos θ, 1/π, g_ret⁴ y oclusión).
fn eval_returning_radiation_kerr(
    r_em: f64,
    phi_em: f64,
    a_star: f64,
    m: f64,
    r_plus: f64,
    r_out: f64,
    nt_table: &ExactNtFluxTable,
) -> f64 {
    let a = a_of(a_star, m).unwrap_or(0.0);
    let r_cap = r_plus * 1.02;
    let r_esc = (r_out * 1.5).max(36.0 * m);
    let r_start = r_em.max(r_plus * 1.12);
    let theta_start = (PI * 0.5) - 0.015;
    // Albedo físico de dispersión electrónica en disco delgado (≤ 1.0)
    const ALBEDO: f64 = 0.50;
    // Ángulo sólido subtendido por el disco interno desde r_em (escala geométrica natural ~ (r_isco/r)^2)
    let ratio_in = (nt_table.r_isco / r_start).min(1.0);
    let omega_sub = (2.0 * PI * ratio_in * ratio_in).min(PI);

    // 4 direcciones deterministas sobre el hemisferio superior apuntando hacia el disco interno / esfera de fotones
    const DIRS: [(f64, f64, f64); 4] = [
        (-0.35, 0.35, 1.15),
        (0.35, 0.35, 1.15),
        (-0.20, 0.72, 1.15),
        (0.20, 0.72, 1.15),
    ];
    let d_omega = omega_sub / (DIRS.len() as f64);
    let mut flux_acc = 0.0_f64;

    for &(dx, dy, dz) in &DIRS {
        let dir_norm = (dx * dx + dy * dy + dz * dz).sqrt();
        // Coseno respecto a la normal ecuatorial del disco (eje vertical dy)
        let cos_theta = (dy.abs() / dir_norm).clamp(0.0, 1.0);
        let Ok((mut y, c, _)) =
            init_null_ray_from_tetrad(r_start, theta_start, phi_em, dx, dy, dz, a_star, m)
        else {
            continue;
        };
        let lambda = c.lz / c.e;
        let Ok(g_rec) = covariant_disk_g_kerr(r_start, a_star, m, lambda, y[4]) else {
            continue;
        };
        if !g_rec.is_finite() || g_rec <= 1e-4 {
            continue;
        }
        let mut h = (0.25 / (r_start * r_start).max(4.0)).clamp(1e-5, 0.02);
        for _ in 0..320 {
            let r_now = y[1].max(1.5);
            let h_max = (0.45 * m / (r_now * r_now)).clamp(1e-5, 0.05);
            h = h.min(h_max);
            let Ok(st) = rk45_step(y, h, 1e-6, 1e-8, |s| kerr3d_mino_rhs(s, &c, a, m)) else {
                break;
            };
            if !st.accepted {
                h = st.h_next.clamp(1e-8, h_max);
                continue;
            }
            let y_prev = y;
            y = st.state;
            h = st.h_next.clamp(1e-8, h_max);
            // Oclusión por horizonte o escape al infinito
            if y[1] <= r_cap || (y[1] >= r_esc && y[4] > 0.0) {
                break;
            }
            // Primer cruce con el plano ecuatorial del disco (oclusión por el propio disco)
            if y_prev[2].cos() * y[2].cos() <= 0.0 {
                let r_ret = 0.5 * (y_prev[1] + y[1]);
                let r_dot_ret = 0.5 * (y_prev[4] + y[4]);
                if r_ret >= nt_table.r_isco && r_ret <= r_out {
                    if let Ok(g_em) = covariant_disk_g_kerr(r_ret, a_star, m, lambda, r_dot_ret) {
                        if g_em.is_finite() && g_em > 1e-4 {
                            // Factor de corrimiento exacto entre emisor (r_ret) y receptor (r_em)
                            let g_ret = (g_em / g_rec).clamp(0.05, 3.0);
                            let g_ret4 = g_ret * g_ret * g_ret * g_ret;
                            let f_ret = nt_table.eval_norm(r_ret);
                            let contrib = (ALBEDO / PI) * cos_theta * g_ret4 * f_ret * d_omega;
                            if contrib.is_finite() && contrib > 0.0 {
                                flux_acc += contrib;
                            }
                        }
                    }
                }
                break;
            }
        }
    }
    flux_acc
}

/// Trazado covariante exacto en `f64` (`PrerenderMode::Exact`): cero ruido procedural y cero rayos euclídeos.
fn trace_exact_covariant_ray(
    ndc_x: f64,
    ndc_y: f64,
    cam_phi0: f64,
    cfg: &ExactMovieConfig,
    nt_table: &ExactNtFluxTable,
    grmhd_vol: Option<&BhVolVolume>,
) -> ExactPixelData {
    let m = cfg.mass.max(1e-6);
    let a_star = cfg.spin.clamp(0.0, 0.998);
    let a = a_of(a_star, m).unwrap_or(0.0);
    let r_plus = horizon_r(a_star, m).unwrap_or(2.0 * m);
    let r_isco = isco_pro(a_star, m).unwrap_or(6.0 * m);
    let r_out = cfg.disk_out.max(r_isco + 2.0 * m);
    let r_cap = r_plus * 1.015;
    let r_esc = (cfg.cam_r0 * 1.45).max(52.0 * m);

    let (mut y, c, b_impact) = match init_null_ray_from_tetrad(
        cfg.cam_r0,
        cfg.cam_theta0,
        cam_phi0,
        ndc_x,
        ndc_y,
        RENDER_FOCAL,
        a_star,
        m,
    ) {
        Ok(v) => v,
        Err(_) => {
            return ExactPixelData {
                captured: true,
                ..ExactPixelData::default()
            };
        }
    };

    let mut h = (0.35 / (cfg.cam_r0 * cfg.cam_r0).max(4.0)).clamp(1e-5, 0.02);
    let h_min = 1e-8;
    let rtol = cfg.rtol.clamp(1e-10, 1e-5);
    let atol = rtol * 1e-2;
    let mut hdr = [0.0_f64; 3];
    let mut trans = 1.0_f64;
    let mut out = ExactPixelData {
        b_impact,
        ..ExactPixelData::default()
    };

    for _ in 0..cfg.max_steps {
        let r_now = y[1].max(1.5);
        let near_pole = y[2] < 0.08 || y[2] > PI - 0.08;
        let max_dr = if near_pole {
            0.15 * m
        } else if r_now <= r_out * 1.15 {
            0.35 * m
        } else {
            1.8 * m
        };
        let h_max = (max_dr / (r_now * r_now)).clamp(1e-5, 0.05);
        h = h.min(h_max);
        let h_used = h;

        let step_res = match rk45_step(y, h, rtol, atol, |st| kerr3d_mino_rhs(st, &c, a, m)) {
            Ok(s) => s,
            Err(_) => {
                out.captured = true;
                break;
            }
        };
        if !step_res.accepted {
            h = step_res.h_next.clamp(h_min, h_max);
            if h <= h_min * 1.01 {
                out.captured = true;
                break;
            }
            continue;
        }
        let y_prev = y;
        y = step_res.state;
        h = step_res.h_next.clamp(h_min, h_max);

        let mut crossed_pole = false;
        if y[2] < 1e-4 {
            y[2] = (2e-4 - y[2]).clamp(1e-4, PI - 1e-4);
            y[5] = y[5].abs();
            y[3] += PI;
            crossed_pole = true;
        } else if y[2] > PI - 1e-4 {
            y[2] = (2.0 * (PI - 1e-4) - y[2]).clamp(1e-4, PI - 1e-4);
            y[5] = -y[5].abs();
            y[3] += PI;
            crossed_pole = true;
        }

        if cfg.disk_enabled && trans > 1e-4 && !crossed_pole {
            match cfg.exact_source {
                ExactSource::NovikovThorne => {
                    // Localización precisa del cruce ecuatorial z = 0 (cos θ cambia de signo)
                    let c0 = y_prev[2].cos();
                    let c1 = y[2].cos();
                    if c0 * c1 <= 0.0 {
                        // Refinamiento por bisección de 1 paso RK45 sobre el cruce exacto θ = π/2
                        let f_lin = (c0.abs() / (c0 - c1).abs().max(1e-15)).clamp(0.0, 1.0);
                        let y_hit = if let Ok(mid) =
                            rk45_step(y_prev, h_used * f_lin, rtol, atol, |st| {
                                kerr3d_mino_rhs(st, &c, a, m)
                            }) {
                            mid.state
                        } else {
                            let mut lin = [0.0; 6];
                            for k in 0..6 {
                                lin[k] = y_prev[k] + f_lin * (y[k] - y_prev[k]);
                            }
                            lin
                        };
                        let r_hit = y_hit[1];
                        let phi_hit = y_hit[3];
                        let r_dot_hit = y_hit[4];
                        let t_flight = y_hit[0].abs();

                        if r_hit > r_plus * 1.03 && r_hit <= r_out {
                            out.n_crossings += 1;
                            let lambda = c.lz / c.e;
                            // Factor g covariante exacto con término radial k_r u^r (Cunningham en r_+ < r < r_ISCO)
                            if let Ok(g_raw) =
                                covariant_disk_g_kerr(r_hit, a_star, m, lambda, r_dot_hit)
                            {
                                let g = g_raw.clamp(0.02, 5.0);
                                let f_nt = if r_hit >= r_isco {
                                    nt_table.eval_norm(r_hit)
                                } else {
                                    // Emisión suave y puramente axisimétrica en la región de caída balística
                                    let plunge_t = ((r_hit - r_plus * 1.03)
                                        / (r_isco - r_plus * 1.03).max(1e-4))
                                    .clamp(0.0, 1.0);
                                    0.06 * plunge_t * plunge_t
                                };
                                let ret_flux = if cfg.returning_radiation && out.n_crossings == 1 {
                                    eval_returning_radiation_kerr(
                                        r_hit, phi_hit, a_star, m, r_plus, r_out, nt_table,
                                    )
                                } else {
                                    0.0
                                };
                                let f_tot = (f_nt + ret_flux).max(0.0);
                                if f_tot > 1e-6 {
                                    let t_em = (cfg.disk_temp_peak_k * f_tot.powf(0.25))
                                        .clamp(500.0, 50_000.0);
                                    let t_obs = (g * t_em).clamp(300.0, 1.0e7);
                                    let g4 = g * g * g * g;
                                    let i_obs = g4 * f_tot * cfg.disk_gain * 0.45;
                                    let rgb_emit = if cfg.gas_style == 2 {
                                        apply_eht_palette(i_obs)
                                    } else {
                                        let p = planck_band_rgb(t_obs, 24);
                                        [
                                            p[0].max(0.0) * i_obs,
                                            p[1].max(0.0) * i_obs,
                                            p[2].max(0.0) * i_obs,
                                        ]
                                    };
                                    // Disco ópticamente delgado en la región de caída y semi-opaco en NT
                                    // para resolver limpiamente anillos de fotones n >= 1, 2
                                    let alpha_surf = if r_hit >= r_isco { 0.88 } else { 0.35 };
                                    let w = trans * alpha_surf;
                                    hdr[0] += w * rgb_emit[0];
                                    hdr[1] += w * rgb_emit[1];
                                    hdr[2] += w * rgb_emit[2];
                                    trans *= 1.0 - alpha_surf;

                                    if out.n_crossings == 1 {
                                        out.r_hit = r_hit;
                                        out.phi_hit = phi_hit.rem_euclid(TAU);
                                        out.t_flight = t_flight;
                                        out.g_factor = g;
                                        out.t_em_k = t_em;
                                        out.t_obs_k = t_obs;
                                    }
                                    out.i_bol += w * i_obs;
                                }
                            }
                        }
                    }
                }
                ExactSource::GrmhdVolume => {
                    if let Some(vol) = grmhd_vol {
                        let r_mid = 0.5 * (y_prev[1] + y[1]);
                        let th_mid = 0.5 * (y_prev[2] + y[2]);
                        let phi_mid = 0.5 * (y_prev[3] + y[3]);
                        if let Some(vox) = sample_bhvol_trilinear(vol, r_mid, th_mid, phi_mid) {
                            let rho = vox[0].max(0.0);
                            if rho > 1e-4 {
                                let temp_n = vox[1].max(0.0);
                                let omega = vox[2];
                                let b_mag = vox[3].max(0.0);

                                // Longitud propia covariante dℓ_prop = (-k_μ u^μ) Σ dλ̃
                                let g_met = kerr_metric_bl(r_mid, th_mid, a, m);
                                let norm_u = -(g_met.g_tt
                                    + 2.0 * g_met.g_tphi * omega
                                    + g_met.g_phiphi * omega * omega);
                                let u_t = if norm_u > 1e-6 {
                                    1.0 / norm_u.sqrt()
                                } else {
                                    1.0
                                };
                                let u_phi = omega * u_t;
                                let neg_k_dot_u = (u_t - (c.lz / c.e) * u_phi).max(0.15);
                                let g = (1.0 / neg_k_dot_u).clamp(0.08, 4.5);
                                let dl_prop = (neg_k_dot_u * g_met.sigma * h_used).min(3.0 * m);

                                // Transferencia radiativa invariante: d(I_ν/ν³)/dλ = j_ν/ν² - (ν α_ν)(I_ν/ν³)
                                if cfg.grmhd_synchrotron {
                                    let theta_e = (0.25 + 3.6 * temp_n).max(0.12);
                                    let bf = b_mag.max(0.02);
                                    let x_f = (1.2 / (g * bf * theta_e * theta_e).max(1e-3))
                                        .clamp(0.02, 40.0);
                                    let kern = (-1.8899 * x_f.cbrt()).exp()
                                        * (1.0 + 0.45 / x_f.sqrt());
                                    let g3 = g * g * g;
                                    let j_obs = g3 * rho * bf * bf * theta_e * theta_e * kern
                                        * cfg.disk_gain
                                        * 2.2;
                                    let warm = [
                                        1.0,
                                        0.28 + 0.58 * (1.0 / (0.35 + x_f)).clamp(0.0, 1.0),
                                        0.06 + 0.62 * (1.0 / (0.35 + x_f)).clamp(0.0, 1.0),
                                    ];
                                    let alpha_nu = (rho * (0.20 + 0.65 * bf))
                                        / (theta_e * theta_e * g).max(0.10);
                                    let d_tau = (alpha_nu * cfg.gas_opacity * 0.25 * dl_prop).min(3.0);
                                    hdr[0] += trans * warm[0] * j_obs * dl_prop;
                                    hdr[1] += trans * warm[1] * j_obs * dl_prop;
                                    hdr[2] += trans * warm[2] * j_obs * dl_prop;
                                    trans *= (-d_tau).exp();
                                    out.i_bol += trans * j_obs * dl_prop;
                                } else {
                                    let t_em = (temp_n * f64::from(vol.header.temp_scale_k))
                                        .clamp(400.0, 50_000.0);
                                    let t_obs = (g * t_em).clamp(300.0, 1.0e7);
                                    let g4 = g * g * g * g;
                                    let j_obs = g4 * rho * (0.45 + 0.85 * b_mag) * cfg.disk_gain;
                                    let rgb_em = if cfg.gas_style == 2 {
                                        apply_eht_palette(j_obs)
                                    } else {
                                        let p = planck_band_rgb(t_obs, 20);
                                        [p[0] * j_obs, p[1] * j_obs, p[2] * j_obs]
                                    };
                                    let d_tau = (rho * cfg.gas_opacity * dl_prop).min(6.0);
                                    let step_t = (-d_tau).exp();
                                    let w = trans * (1.0 - step_t);
                                    hdr[0] += w * rgb_em[0];
                                    hdr[1] += w * rgb_em[1];
                                    hdr[2] += w * rgb_em[2];
                                    trans *= step_t;
                                    out.i_bol += w * j_obs;
                                    if out.n_crossings == 0 && d_tau > 0.02 {
                                        out.r_hit = r_mid;
                                        out.phi_hit = phi_mid.rem_euclid(TAU);
                                        out.t_flight = y[0].abs();
                                        out.g_factor = g;
                                        out.t_em_k = t_em;
                                        out.t_obs_k = t_obs;
                                        out.n_crossings = 1;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if y[1] <= r_cap {
            out.captured = true;
            break;
        }
        if y[1] >= r_esc && y[4] > 0.0 {
            if cfg.include_sky && trans > 1e-3 {
                let sky_dir = asymptotic_sky_dir(&y, &c, a, m);
                let sky = sample_exact_sky_f64(sky_dir, cfg.sky_tint);
                hdr[0] += trans * sky[0];
                hdr[1] += trans * sky[1];
                hdr[2] += trans * sky[2];
            }
            break;
        }
    }

    out.hdr_rgb = hdr;
    out
}

// ============================================================================
// PERFIL 2: PRERENDERIZADO → CINEMATOGRÁFICO (VOLUMEN 3D DOBLE CAPA + RELIEVE)
// ============================================================================

const PLANCK_LUT_N: usize = 1024;
const PLANCK_LUT_T_MIN: f64 = 300.0;
const PLANCK_LUT_T_MAX: f64 = 1.0e6;

static PLANCK_LUT: OnceLock<Vec<[f64; 3]>> = OnceLock::new();

#[inline]
fn planck_lut_rgb(temp_k: f64) -> [f64; 3] {
    let table = PLANCK_LUT.get_or_init(|| {
        let ln_min = PLANCK_LUT_T_MIN.ln();
        let ln_span = PLANCK_LUT_T_MAX.ln() - ln_min;
        let mut out = Vec::with_capacity(PLANCK_LUT_N);
        for i in 0..PLANCK_LUT_N {
            let u = i as f64 / (PLANCK_LUT_N - 1) as f64;
            let t = (ln_min + u * ln_span).exp();
            let c = planck_band_rgb(t, 24);
            out.push([c[0].max(0.0), c[1].max(0.0), c[2].max(0.0)]);
        }
        out
    });
    let t_clamped = temp_k.clamp(PLANCK_LUT_T_MIN, PLANCK_LUT_T_MAX);
    let ln_min = PLANCK_LUT_T_MIN.ln();
    let ln_span = PLANCK_LUT_T_MAX.ln() - ln_min;
    let fidx = ((t_clamped.ln() - ln_min) / ln_span).clamp(0.0, 1.0) * ((PLANCK_LUT_N - 1) as f64);
    let i0 = (fidx.floor() as usize).min(PLANCK_LUT_N - 2);
    let frac = fidx - (i0 as f64);
    let a = table[i0];
    let b = table[i0 + 1];
    [
        a[0] + (b[0] - a[0]) * frac,
        a[1] + (b[1] - a[1]) * frac,
        a[2] + (b[2] - a[2]) * frac,
    ]
}

const NOISE3D_N: usize = 128;
const NOISE3D_MASK: usize = NOISE3D_N - 1;
static NOISE3D_TABLE: OnceLock<Vec<f32>> = OnceLock::new();

#[inline]
fn noise3_table() -> &'static [f32] {
    NOISE3D_TABLE.get_or_init(|| {
        let mut v = Vec::with_capacity(NOISE3D_N * NOISE3D_N * NOISE3D_N);
        for z in 0..NOISE3D_N {
            for y in 0..NOISE3D_N {
                for x in 0..NOISE3D_N {
                    v.push(hash3_f64(x as i32, y as i32, z as i32) as f32);
                }
            }
        }
        v
    })
}

#[inline]
fn noise3_lut(x: f64, y: f64, z: f64) -> f64 {
    let tab = noise3_table();
    let xf = x as f32;
    let yf = y as f32;
    let zf = z as f32;
    let xi = xf.floor();
    let yi = yf.floor();
    let zi = zf.floor();
    let fx = xf - xi;
    let fy = yf - yi;
    let fz = zf - zi;
    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uy = fy * fy * (3.0 - 2.0 * fy);
    let uz = fz * fz * (3.0 - 2.0 * fz);

    let x0 = (xi as i32).rem_euclid(NOISE3D_N as i32) as usize;
    let y0 = (yi as i32).rem_euclid(NOISE3D_N as i32) as usize;
    let z0 = (zi as i32).rem_euclid(NOISE3D_N as i32) as usize;
    let x1 = (x0 + 1) & NOISE3D_MASK;
    let y1 = (y0 + 1) & NOISE3D_MASK;
    let z1 = (z0 + 1) & NOISE3D_MASK;

    let z0_off = z0 << 14;
    let z1_off = z1 << 14;
    let y0_off = y0 << 7;
    let y1_off = y1 << 7;

    let c000 = tab[z0_off | y0_off | x0];
    let c100 = tab[z0_off | y0_off | x1];
    let c010 = tab[z0_off | y1_off | x0];
    let c110 = tab[z0_off | y1_off | x1];
    let c001 = tab[z1_off | y0_off | x0];
    let c101 = tab[z1_off | y0_off | x1];
    let c011 = tab[z1_off | y1_off | x0];
    let c111 = tab[z1_off | y1_off | x1];

    let x00 = c000 + (c100 - c000) * ux;
    let x10 = c010 + (c110 - c010) * ux;
    let x01 = c001 + (c101 - c001) * ux;
    let x11 = c011 + (c111 - c011) * ux;
    let xy0 = x00 + (x10 - x00) * uy;
    let xy1 = x01 + (x11 - x01) * uy;
    f64::from(xy0 + (xy1 - xy0) * uz)
}

#[inline]
fn fbm3_cine(x: f64, y: f64, z: f64, octaves: usize) -> f64 {
    let mut sum = 0.0_f64;
    let mut amp = 0.5_f64;
    let mut norm = 0.0_f64;
    let (mut px, mut py, mut pz) = (x, y, z);
    for _ in 0..octaves {
        sum += amp * noise3_lut(px, py, pz);
        norm += amp;
        let nx = 0.80 * px - 0.60 * py;
        let ny = 0.60 * px + 0.80 * py;
        px = nx * 2.04 + 13.7;
        py = ny * 2.04 - 9.2;
        pz = pz * 2.04 + 5.1;
        amp *= 0.5;
    }
    sum / norm.max(1e-6)
}

#[inline]
fn ridged_fbm3_cine(x: f64, y: f64, z: f64, octaves: usize) -> f64 {
    let mut sum = 0.0_f64;
    let mut amp = 0.55_f64;
    let mut norm = 0.0_f64;
    let (mut px, mut py, mut pz) = (x, y, z);
    for _ in 0..octaves {
        let n = noise3_lut(px, py, pz);
        let r = 1.0 - (2.0 * n - 1.0).abs();
        sum += amp * r * r;
        norm += amp;
        let nx = 0.80 * px - 0.60 * py;
        let ny = 0.60 * px + 0.80 * py;
        px = nx * 2.12 - 7.3;
        py = ny * 2.12 + 11.4;
        pz = pz * 2.18 + 3.9;
        amp *= 0.48;
    }
    sum / norm.max(1e-6)
}

#[inline]
fn cinematic_nt_profile(r: f64, r_in: f64) -> f64 {
    if r <= r_in {
        return 0.0;
    }
    let u = (r_in / r).clamp(0.0, 1.0);
    let shape_peak = (36.0_f64 / 49.0).powi(3) * (1.0 / 7.0);
    let nt = (u * u * u * (1.0 - u.sqrt())) / shape_peak;
    (nt + 0.14 * u.powf(1.85)).max(0.0)
}

#[inline]
fn disk_core_height(r: f64, r_in: f64, r_out: f64, aspect_h_r: f64, m: f64) -> f64 {
    let r_norm = ((r - r_in) / (r_out - r_in).max(1.0)).clamp(0.0, 1.0);
    let inner_taper = smoothstep_f64(0.0, 0.12, r_norm);
    let outer_taper = 1.0 - 0.68 * smoothstep_f64(0.45, 1.0, r_norm);
    let base_h = aspect_h_r * r * (0.35 + 0.65 * inner_taper) * outer_taper;
    base_h.max(0.08 * m)
}

#[derive(Clone, Copy)]
struct MediumSample {
    sigma_t: f64,
    sigma_s: f64,
    emit_scale: f64,
    t_em_k: f64,
}

/// Muestreo rápido de densidad (envolvente + 2 octavas sobre la tabla `f32`, sin domain warping)
/// para taps de auto-sombreado radial y early-out.
#[allow(clippy::too_many_arguments)]
fn sample_disk_density_coarse(
    r_cyl: f64,
    z: f64,
    phi: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> f64 {
    let r_min_plunge = r_plus * 1.06;
    if r_cyl < r_min_plunge || r_cyl > r_out * 1.24 {
        return 0.0;
    }
    let h_core = disk_core_height(r_cyl.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, cfg.mass);
    let h_env = h_core * 2.5;
    if z.abs() > 3.0 * h_env {
        return 0.0;
    }
    let r_norm = ((r_cyl - r_in) / (r_out - r_in).max(1.0)).clamp(0.0, 1.0);
    let outer_fade = 1.0 - smoothstep_f64(0.55, 1.0, r_norm);
    if outer_fade <= 1e-3 {
        return 0.0;
    }
    let z_u = z / h_core;
    let z_e = z / h_env;
    let vert = (-0.5 * z_u * z_u).exp() + 0.24 * (-0.5 * z_e * z_e).exp();
    if vert < 1e-3 {
        return 0.0;
    }
    let ln_r = (r_cyl / r_in.max(1.0)).max(0.65).ln();
    let n = fbm3_cine(phi.cos() * 2.1, phi.sin() * 2.1, ln_r * 4.5 + z_u * 0.7, 2);
    let plunge = if r_cyl < r_in {
        smoothstep_f64(r_min_plunge, r_in, r_cyl) * 0.42
    } else {
        1.0
    };
    cfg.gas_opacity * vert * outer_fade * plunge * (0.25 + 1.45 * n * n)
}

/// Medio volumétrico 3D de doble capa para `Prerenderizado → Cinematográfico`:
/// - Núcleo ecuatorial delgado `H_core` + corona turbulenta contenida `H_env = 2.5 * H_core`.
/// - Filamentos anisotrópicos cizallados con canales oscuros reales + remolinos 3D globulares.
#[allow(clippy::too_many_arguments)]
fn sample_cinematic_medium_f64(
    r_cyl: f64,
    z: f64,
    phi: f64,
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> MediumSample {
    let zero = MediumSample {
        sigma_t: 0.0,
        sigma_s: 0.0,
        emit_scale: 0.0,
        t_em_k: 0.0,
    };
    let r_min_plunge = r_plus * 1.06;
    if r_cyl < r_min_plunge || r_cyl > r_out * 1.24 {
        return zero;
    }

    let h_core = disk_core_height(r_cyl.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, cfg.mass);
    let h_env = h_core * 2.5;
    if z.abs() > 3.0 * h_env {
        return zero;
    }

    let om = omega_kerr_exact(r_cyl.max(r_in), cfg.spin, cfg.mass);
    let ln_r = (r_cyl / r_in.max(1.0)).max(0.65).ln();
    let lt_twist = 1.0 + 0.72 * cfg.spin.abs() * (-2.0 * ln_r.max(0.0)).exp();
    let spiral_twist = 5.2 * ln_r * lt_twist;

    let phi_edge = phi - om * t_em * 0.65;
    let edge_turb = fbm3_cine(
        phi_edge.cos() * 2.1 + 4.7,
        phi_edge.sin() * 2.1 - 3.3,
        ln_r * 1.4,
        3,
    );
    let edge_fine = noise3_lut(
        phi_edge.cos() * 5.4 - 8.1,
        phi_edge.sin() * 5.4 + 6.2,
        ln_r * 3.0,
    );
    let r_out_local = r_out * (0.76 + 0.48 * (0.68 * edge_turb + 0.32 * edge_fine));
    if r_cyl > r_out_local {
        return zero;
    }

    let r_norm = ((r_cyl - r_in) / (r_out_local - r_in).max(1.0)).clamp(0.0, 1.0);
    let outer_fade = 1.0 - smoothstep_f64(0.55, 1.0, r_norm);
    if outer_fade <= 1e-3 {
        return zero;
    }

    // Ondulación 3D del plano medio z_midplane(r, φ) + perfil vertical de doble capa (núcleo + corona contenida)
    let z_mid = h_core
        * 0.80
        * (fbm3_cine(
            phi_edge.cos() * 2.3 + 1.9,
            phi_edge.sin() * 2.3 - 5.2,
            ln_r * 3.0,
            3,
        ) - 0.5);
    let z_rel = z - z_mid;
    let z_core_u = z_rel / h_core;
    let z_env_u = z_rel / h_env;
    let vert_core = (-0.5 * z_core_u * z_core_u).exp();
    let corona_z_mod = fbm3_cine(
        phi_edge.cos() * 3.2 - 4.1,
        phi_edge.sin() * 3.2 + 6.5,
        z_core_u * 1.45 + ln_r * 2.6,
        3,
    );
    let vert_corona = (-0.5 * z_env_u * z_env_u).exp() * smoothstep_f64(0.42, 0.86, corona_z_mod);
    let vert = (vert_core + 0.26 * vert_corona).clamp(0.0, 1.25);
    if vert * outer_fade < 1e-3 {
        return zero;
    }

    // Fase única para fotogramas estáticos (num_frames <= 1); dual-phase flow map en animaciones
    let eval_aniso = |u_ph: f64, cyc: f64| -> (f64, f64, f64) {
        let phi_adv = phi - om * (u_ph - 0.5) * 220.0 + spiral_twist;
        let r_aniso = ln_r.max(0.0) * 10.5;
        let ax = phi_adv.cos() * 1.45;
        let ay = phi_adv.sin() * 1.45;
        let az = z_core_u * 1.35 + cyc * 3.17;

        let w1x = fbm3_cine(ax * 1.2 + 3.7, ay * 1.2 - 6.1, r_aniso * 0.22 + az * 0.45, 3) - 0.5;
        let w1y = fbm3_cine(ax * 1.2 - 8.4, ay * 1.2 + 4.9, r_aniso * 0.22 - az * 0.45, 3) - 0.5;
        let w2r = fbm3_cine((ax - 0.65 * w1y) * 2.0, (ay + 0.65 * w1x) * 2.0, r_aniso * 0.45 + 5.2, 2) - 0.5;

        let qx = ax + 0.52 * w1x;
        let qy = ay + 0.52 * w1y;
        let qr = r_aniso + 1.95 * w2r;
        // Filamentos ridged nítidos + 2 octavas de alta frecuencia radial para abrir canales oscuros
        let ridge_base = ridged_fbm3_cine(qx * 1.15, qy * 1.15, qr * 0.90 + az * 0.50, 5);
        let ridge_fine = ridged_fbm3_cine(qx * 2.3 + 4.2, qy * 2.3 - 3.8, qr * 1.85 + az * 0.75, 2);
        let ridge = (0.68 * ridge_base + 0.32 * ridge_fine).clamp(0.0, 1.0);
        // Ruptura transversal: remolinos 3D globulares
        let billow_raw = fbm3_cine(qx * 2.6 + 9.1, qy * 2.6 - 4.7, qr * 0.65 + az * 1.55, 3);
        let billow = (1.0 - (2.0 * billow_raw - 1.0).abs()).powf(1.65);
        let dust_cloud = fbm3_cine(qx * 1.6 - 7.3, qy * 1.6 + 11.2, qr * 0.72 + az * 0.9, 3);
        (ridge, billow, dust_cloud)
    };

    let (ridge_main, billow, dust_n) = if cfg.num_frames <= 1 {
        eval_aniso(0.5, 0.0)
    } else {
        let t_n = t_em / 220.0;
        let u0 = t_n.rem_euclid(1.0);
        let u1 = (t_n + 0.5).rem_euclid(1.0);
        let w0 = 1.0 - (2.0 * u0 - 1.0).abs();
        let w1 = 1.0 - w0;
        let c0 = t_n.floor();
        let c1 = (t_n + 0.5).floor();
        let (rm0, bl0, d0) = eval_aniso(u0, c0);
        let (rm1, bl1, d1) = eval_aniso(u1, c1);
        (w0 * rm0 + w1 * rm1, w0 * bl0 + w1 * bl1, w0 * d0 + w1 * d1)
    };

    let phi_orb = phi - om * t_em;
    let arm1 = 0.5 + 0.5 * (2.0 * phi_orb + 5.6 * ln_r.max(0.0) * lt_twist).sin();
    let arm2 = 0.5 + 0.5 * (3.0 * phi_orb + 9.6 * ln_r.max(0.0) * lt_twist).sin();
    let arms = 0.38 + 0.92 * (0.62 * arm1 + 0.38 * arm2);

    // Umbral y exponente endurecidos para canales oscuros nítidos entre hebras
    let ridge_sharp = smoothstep_f64(0.28, 0.88, ridge_main);
    let strand = (0.68 * ridge_sharp + 0.32 * billow).clamp(0.0, 1.0);
    let intermittent = 0.02 + 2.85 * strand.powf(2.9) + 0.55 * billow.powf(2.8);
    let dust_zone = smoothstep_f64(0.14, 0.38, r_norm) * (1.0 - smoothstep_f64(0.76, 0.98, r_norm));
    let condensed_dust = dust_zone * smoothstep_f64(0.52, 0.80, dust_n) * 0.72;

    let plunge_factor = if r_cyl < r_in {
        smoothstep_f64(r_min_plunge, r_in, r_cyl) * 0.42
    } else {
        1.0
    };

    let f_nt = cinematic_nt_profile(r_cyl.max(r_in * 1.001), r_in) * plunge_factor;
    let temp_fil_mod = 0.62 + 0.62 * strand;
    let t_em_k = (cfg.disk_temp_peak_k * f_nt.powf(0.25) * temp_fil_mod * (1.0 - 0.22 * condensed_dust))
        .clamp(800.0, 48_000.0);

    let rho_base = vert * outer_fade * plunge_factor * intermittent * arms;
    // Mayor contraste de absorción en filamentos densos y venas frontales
    let sigma_t = cfg.gas_opacity * (rho_base * 1.05 + 0.85 * vert * outer_fade * condensed_dust);
    let sigma_s = sigma_t * cfg.scatter_albedo.clamp(0.0, 0.92);
    let emit_scale = f_nt * vert * outer_fade * intermittent * arms * (1.0 - 0.52 * condensed_dust);

    MediumSample {
        sigma_t,
        sigma_s,
        emit_scale,
        t_em_k,
    }
}

/// Auto-sombreado radial determinista (3 taps rápidos sobre `sample_disk_density_coarse`)
/// con efecto *powder* para esculpir crestas y siluetas frontales contra el núcleo brillante.
#[allow(clippy::too_many_arguments)]
fn eval_radial_self_shadow(
    sp: [f64; 3],
    r_cyl: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> f64 {
    let r_peak = (49.0 / 36.0) * r_in;
    if r_cyl <= r_peak * 1.05 {
        return 1.0;
    }
    let inv_r = 1.0 / r_cyl.max(1e-6);
    let target = [sp[0] * inv_r * r_peak, sp[1] * inv_r * r_peak, 0.0];
    let dx = target[0] - sp[0];
    let dy = target[1] - sp[1];
    let dz = target[2] - sp[2];
    let total_d = (dx * dx + dy * dy + dz * dz).sqrt().min(4.5 * cfg.mass);
    let step_d = total_d / 3.0;
    let mut tau = 0.0;
    for k in 1..=3 {
        let f = (k as f64) * 0.28;
        let sx = sp[0] + dx * f;
        let sy = sp[1] + dy * f;
        let sz = sp[2] + dz * f;
        let sr = (sx * sx + sy * sy).sqrt();
        let sphi = sy.atan2(sx);
        tau += sample_disk_density_coarse(sr, sz, sphi, r_plus, r_in, r_out, cfg) * step_d;
    }
    let beer = (-tau * 1.25).exp();
    let powder = 1.0 - (-2.2 * tau.max(0.12)).exp();
    (0.18 + 1.32 * beer * (0.40 + 0.60 * powder)).clamp(0.15, 1.55)
}

#[inline]
fn henyey_greenstein_phase(cos_theta: f64, g: f64) -> f64 {
    let g2 = g * g;
    let denom = (1.0 + g2 - 2.0 * g * cos_theta).max(1e-6);
    (1.0 - g2) / (4.0 * PI * denom * denom.sqrt())
}

fn sample_hg_direction(dir_in: [f64; 3], g: f64, u1: f64, u2: f64) -> [f64; 3] {
    let cos_theta = if g.abs() < 1e-4 {
        1.0 - 2.0 * u1
    } else {
        let sq = (1.0 - g * g) / (1.0 - g + 2.0 * g * u1).max(1e-6);
        ((1.0 + g * g - sq * sq) / (2.0 * g)).clamp(-1.0, 1.0)
    };
    let sin_theta = (1.0 - cos_theta * cos_theta).max(0.0).sqrt();
    let phi = TAU * u2;

    let up = if dir_in[2].abs() < 0.9 {
        [0.0, 0.0, 1.0]
    } else {
        [1.0, 0.0, 0.0]
    };
    let mut t1 = [
        up[1] * dir_in[2] - up[2] * dir_in[1],
        up[2] * dir_in[0] - up[0] * dir_in[2],
        up[0] * dir_in[1] - up[1] * dir_in[0],
    ];
    let l1 = (t1[0] * t1[0] + t1[1] * t1[1] + t1[2] * t1[2]).sqrt().max(1e-9);
    t1[0] /= l1;
    t1[1] /= l1;
    t1[2] /= l1;
    let t2 = [
        dir_in[1] * t1[2] - dir_in[2] * t1[1],
        dir_in[2] * t1[0] - dir_in[0] * t1[2],
        dir_in[0] * t1[1] - dir_in[1] * t1[0],
    ];

    let cp = phi.cos() * sin_theta;
    let sp = phi.sin() * sin_theta;
    [
        t1[0] * cp + t2[0] * sp + dir_in[0] * cos_theta,
        t1[1] * cp + t2[1] * sp + dir_in[1] * cos_theta,
        t1[2] * cp + t2[2] * sp + dir_in[2] * cos_theta,
    ]
}

#[allow(clippy::too_many_arguments)]
fn eval_cinematic_indirect_bounces(
    start_pos: [f64; 3],
    start_dir: [f64; 3],
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
    rng: &mut McRng,
) -> [f64; 3] {
    let max_bounces = cfg.path_bounces.clamp(1, 8);
    let mut acc = [0.0_f64; 3];
    let mut throughput = 1.0_f64;
    let mut pos = start_pos;
    let mut dir = start_dir;

    for _ in 0..max_bounces {
        dir = sample_hg_direction(dir, cfg.hg_anisotropy, rng.next_f64(), rng.next_f64());
        let step_len = (0.5 + 1.4 * rng.next_f64()) * cfg.mass;
        pos[0] += dir[0] * step_len;
        pos[1] += dir[1] * step_len;
        pos[2] += dir[2] * step_len;

        let r_cyl = (pos[0] * pos[0] + pos[1] * pos[1]).sqrt();
        if r_cyl < r_plus * 1.05 || r_cyl > r_out * 1.25 {
            break;
        }
        let phi = pos[1].atan2(pos[0]);
        let med = sample_cinematic_medium_f64(r_cyl, pos[2], phi, t_em, r_plus, r_in, r_out, cfg);
        if med.sigma_t <= 1e-4 {
            break;
        }
        if med.emit_scale > 1e-4 {
            let em_rgb = planck_lut_rgb(med.t_em_k);
            let phase = henyey_greenstein_phase(0.25, cfg.hg_anisotropy);
            let w_em = throughput
                * med.emit_scale
                * cfg.disk_gain
                * phase
                * 2.2
                * (1.0 - (-med.sigma_t * step_len).exp());
            acc[0] += w_em * em_rgb[0];
            acc[1] += w_em * em_rgb[1];
            acc[2] += w_em * em_rgb[2];
        }
        let p_survive = (cfg.scatter_albedo * (-0.35 * med.sigma_t * step_len).exp()).clamp(0.05, 0.85);
        if rng.next_f64() > p_survive {
            break;
        }
        throughput = (throughput * cfg.scatter_albedo / p_survive).min(2.0);
    }
    acc
}

fn trace_cinematic_volumetric_ray(
    ndc_x: f64,
    ndc_y: f64,
    t_sim_m: f64,
    cam_phi0: f64,
    cfg: &ExactMovieConfig,
    rng: &mut McRng,
) -> ExactPixelData {
    let m = cfg.mass.max(1e-6);
    let a_star = cfg.spin.clamp(0.0, 0.998);
    let a = a_of(a_star, m).unwrap_or(0.0);
    let r_plus = horizon_r(a_star, m).unwrap_or(2.0 * m);
    let r_isco = isco_pro(a_star, m).unwrap_or(6.0 * m);
    let r_in = cfg.disk_in.max(r_isco.min(r_plus * 1.05));
    let r_out = cfg.disk_out.max(r_in + 2.0);
    let r_cap = r_plus * 1.015;
    let r_esc = (cfg.cam_r0 * 1.45).max(52.0 * m);

    let (mut y, c, b_impact) = match init_null_ray_from_tetrad(
        cfg.cam_r0,
        cfg.cam_theta0,
        cam_phi0,
        ndc_x,
        ndc_y,
        RENDER_FOCAL,
        a_star,
        m,
    ) {
        Ok(v) => v,
        Err(_) => {
            return ExactPixelData {
                captured: true,
                ..ExactPixelData::default()
            };
        }
    };

    let mut h = (0.35 / (cfg.cam_r0 * cfg.cam_r0).max(4.0)).clamp(1e-5, 0.02);
    let h_min = 1e-8;
    let rtol = cfg.rtol.clamp(1e-10, 1e-5);
    let atol = rtol * 1e-2;
    let mut hdr = [0.0_f64; 3];
    let mut trans = 1.0_f64;
    let mut out = ExactPixelData {
        b_impact,
        ..ExactPixelData::default()
    };

    for _ in 0..cfg.max_steps {
        let r_now = y[1].max(1.5);
        let near_pole = y[2] < 0.08 || y[2] > PI - 0.08;
        let max_dr = if near_pole {
            0.15 * m
        } else if r_now <= r_out * 1.25 {
            0.45 * m
        } else {
            1.8 * m
        };
        let h_max = (max_dr / (r_now * r_now)).clamp(1e-5, 0.05);
        h = h.min(h_max);

        let step_res = match rk45_step(y, h, rtol, atol, |st| kerr3d_mino_rhs(st, &c, a, m)) {
            Ok(s) => s,
            Err(_) => {
                out.captured = true;
                break;
            }
        };
        if !step_res.accepted {
            h = step_res.h_next.clamp(h_min, h_max);
            if h <= h_min * 1.01 {
                out.captured = true;
                break;
            }
            continue;
        }
        let y_prev = y;
        y = step_res.state;
        h = step_res.h_next.clamp(h_min, h_max);

        let mut crossed_pole = false;
        if y[2] < 1e-4 {
            y[2] = (2e-4 - y[2]).clamp(1e-4, PI - 1e-4);
            y[5] = y[5].abs();
            y[3] += PI;
            crossed_pole = true;
        } else if y[2] > PI - 1e-4 {
            y[2] = (2.0 * (PI - 1e-4) - y[2]).clamp(1e-4, PI - 1e-4);
            y[5] = -y[5].abs();
            y[3] += PI;
            crossed_pole = true;
        }

        if cfg.disk_enabled && trans > 1e-3 && !crossed_pole {
            let r_mid = 0.5 * (y_prev[1] + y[1]);
            let th_mid = 0.5 * (y_prev[2] + y[2]);
            let z_prev = y_prev[1] * y_prev[2].cos();
            let z_curr = y[1] * y[2].cos();
            let r_cyl_mid = r_mid * th_mid.sin();
            let h_core = disk_core_height(r_cyl_mid.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, m);
            let h_env = h_core * 2.5;
            let crossed_eq = z_prev * z_curr <= 0.0;
            let z_min_abs = z_prev.abs().min(z_curr.abs());
            let in_env = (crossed_eq || z_min_abs < 3.0 * h_env)
                && r_mid >= r_plus * 1.04
                && r_mid <= r_out * 1.24;

            if in_env {
                let p0 = [
                    y_prev[1] * y_prev[2].sin() * y_prev[3].cos(),
                    y_prev[1] * y_prev[2].sin() * y_prev[3].sin(),
                    z_prev,
                ];
                let p1 = [
                    y[1] * y[2].sin() * y[3].cos(),
                    y[1] * y[2].sin() * y[3].sin(),
                    z_curr,
                ];
                let seg = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
                let seg_len = (seg[0] * seg[0] + seg[1] * seg[1] + seg[2] * seg[2]).sqrt();

                if seg_len > 1e-6 {
                    let ray_dir = [seg[0] / seg_len, seg[1] / seg_len, seg[2] / seg_len];
                    // Paso adaptativo coherente: 1..=4 en núcleo (< 2 H_core) y 1..=2 en corona tenue
                    let n_sub = if crossed_eq || z_min_abs < 2.0 * h_core {
                        ((seg_len / (0.28 * h_core).max(0.05)).ceil() as usize).clamp(1, 4)
                    } else {
                        ((seg_len / (0.85 * h_core).max(0.12)).ceil() as usize).clamp(1, 2)
                    };
                    let ds = seg_len / (n_sub as f64);
                    let doppler_k = cfg.doppler_strength.clamp(0.0, 1.0);

                    for sub in 0..n_sub {
                        if trans <= 1e-3 {
                            break;
                        }
                        let frac = (sub as f64 + rng.next_f64()) / (n_sub as f64);
                        let sp = [
                            p0[0] + frac * seg[0],
                            p0[1] + frac * seg[1],
                            p0[2] + frac * seg[2],
                        ];
                        let sr_cyl = (sp[0] * sp[0] + sp[1] * sp[1]).sqrt();
                        let sphi = sp[1].atan2(sp[0]);
                        let t_flight = (y_prev[0] + frac * (y[0] - y_prev[0])).abs();
                        let t_em = t_sim_m - t_flight;

                        let med = sample_cinematic_medium_f64(
                            sr_cyl, sp[2], sphi, t_em, r_plus, r_in, r_out, cfg,
                        );
                        if med.sigma_t > 1e-3 || med.emit_scale > 1e-3 {
                            let lambda = c.lz / c.e;
                            let g = disk_g_factor_kerr(sr_cyl.max(r_in * 1.001), a_star, m, lambda)
                                .unwrap_or(0.5)
                                .clamp(0.05, 4.5);
                            let g_eff = (1.0 + (g - 1.0) * doppler_k).clamp(0.15, 4.5);
                            let g4 = g_eff * g_eff * g_eff * g_eff;
                            let t_obs = (g_eff * med.t_em_k).clamp(300.0, 1.0e6);
                            let shadow_mod = if med.emit_scale > 1e-3 {
                                eval_radial_self_shadow(sp, sr_cyl, r_plus, r_in, r_out, cfg)
                            } else {
                                1.0
                            };
                            let i_dir = g4 * med.emit_scale * shadow_mod * cfg.disk_gain * 1.45;
                            let rgb_em = if cfg.gas_style == 2 {
                                apply_eht_palette(i_dir)
                            } else {
                                let p = planck_lut_rgb(t_obs);
                                [p[0] * i_dir, p[1] * i_dir, p[2] * i_dir]
                            };
                            let d_tau = (med.sigma_t * ds).clamp(0.0, 6.0);
                            let step_trans = (-d_tau).exp();
                            let w_emit = trans * (1.0 - step_trans) / med.sigma_t.max(0.25);

                            hdr[0] += w_emit * rgb_em[0];
                            hdr[1] += w_emit * rgb_em[1];
                            hdr[2] += w_emit * rgb_em[2];

                            if cfg.path_bounces >= 1 && cfg.scatter_albedo > 1e-3 && med.sigma_s > 1e-3 {
                                let p_scat = (1.0 - (-med.sigma_s * ds).exp()).clamp(0.0, 0.85);
                                if rng.next_f64() < p_scat {
                                    let indirect = eval_cinematic_indirect_bounces(
                                        sp, ray_dir, t_em, r_plus, r_in, r_out, cfg, rng,
                                    );
                                    let w_sc = trans * g4.min(3.0) * 0.22;
                                    hdr[0] += w_sc * indirect[0];
                                    hdr[1] += w_sc * indirect[1];
                                    hdr[2] += w_sc * indirect[2];
                                }
                            }

                            out.i_bol += w_emit * i_dir;
                            if out.n_crossings == 0 && d_tau > 0.02 {
                                out.r_hit = sr_cyl;
                                out.phi_hit = sphi.rem_euclid(TAU);
                                out.t_flight = t_flight;
                                out.g_factor = g;
                                out.t_em_k = med.t_em_k;
                                out.t_obs_k = t_obs;
                            }
                            trans *= step_trans;
                        }
                    }
                    if crossed_eq && r_cyl_mid >= r_plus * 1.05 && r_cyl_mid <= r_out * 1.25 {
                        out.n_crossings += 1;
                    }
                }
            }
        }

        if y[1] <= r_cap {
            out.captured = true;
            break;
        }
        if y[1] >= r_esc && y[4] > 0.0 {
            if cfg.include_sky && trans > 1e-3 {
                let sky_dir = asymptotic_sky_dir(&y, &c, a, m);
                let sky = sample_exact_sky_f64(sky_dir, cfg.sky_tint);
                hdr[0] += trans * sky[0];
                hdr[1] += trans * sky[1];
                hdr[2] += trans * sky[2];
            }
            break;
        }
    }

    out.hdr_rgb = hdr;
    out
}

// ============================================================================
// CIELO J2000, TONEMAPPING AgX, BLOOM ÓPTICO HDR Y POST-PROCESO
// ============================================================================

fn asymptotic_sky_dir(
    y: &[f64; 6],
    c: &bh_physics::kerr3d::CarterConstants,
    a: f64,
    m: f64,
) -> [f64; 3] {
    if let Ok(rhs) = kerr3d_mino_rhs(y, c, a, m) {
        let dr = rhs[1];
        let dth = rhs[2];
        let dph = rhs[3];
        let r_e = y[1];
        let st = y[2].sin();
        let ct = y[2].cos();
        let sp = y[3].sin();
        let cp = y[3].cos();
        [
            dr * st * cp + r_e * dth * ct * cp - r_e * st * sp * dph,
            dr * st * sp + r_e * dth * ct * sp + r_e * st * cp * dph,
            dr * ct - r_e * dth * st,
        ]
    } else {
        [y[2].sin() * y[3].cos(), y[2].sin() * y[3].sin(), y[2].cos()]
    }
}

/// Cielo estelar determinista en `f64` + banda galáctica J2000 con matiz seleccionable (`0=Neutro`, `1=Verdoso`, `2=Violáceo`).
fn sample_exact_sky_f64(dir: [f64; 3], sky_tint: u8) -> [f64; 3] {
    let len = (dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2]).sqrt().max(1e-12);
    let d = [dir[0] / len, dir[1] / len, dir[2] / len];

    let g_pole = [-0.867_666, -0.198_076, 0.455_984];
    let g_center = [-0.054_876, -0.873_437, -0.483_835];
    let g_east = [0.494_109, -0.444_830, 0.746_982];

    let b_sin = (d[0] * g_pole[0] + d[1] * g_pole[1] + d[2] * g_pole[2]).clamp(-1.0, 1.0);
    let gx = d[0] * g_center[0] + d[1] * g_center[1] + d[2] * g_center[2];
    let gy = d[0] * g_east[0] + d[1] * g_east[1] + d[2] * g_east[2];
    let b2 = b_sin * b_sin;

    let mut rgb = [0.0_f64; 3];
    let band_env = (-44.0 * b2).exp() + 0.18 * (-10.0 * b2).exp();
    if band_env > 0.005 {
        let n_cloud = fbm3_f64(gx * 4.5 + 3.1, gy * 4.5 - 2.7, b_sin * 9.0);
        let n_dust = fbm3_f64(gx * 6.0 - 7.3, gy * 6.0 + 4.1, b_sin * 12.0);
        let ridge = 1.0 - (2.0 * n_dust - 1.0).abs();
        let dust_tau = (ridge.powf(1.8) - 0.30).max(0.0) * 8.0 * (-80.0 * b2).exp();
        let bulge = (-16.0 * b2).exp() * gx.max(0.0).powf(2.8);
        let lum = (0.016 * band_env + 0.048 * bulge) * (0.25 + 1.15 * n_cloud);
        let tint = match sky_tint {
            1 => [0.68, 1.05, 0.88],
            2 => [0.84, 0.72, 1.14],
            _ => [0.96, 0.86, 0.78],
        };
        rgb[0] += lum * tint[0] * (-dust_tau * 0.75).exp();
        rgb[1] += lum * tint[1] * (-dust_tau * 1.18).exp();
        rgb[2] += lum * tint[2] * (-dust_tau * 1.75).exp();
    }

    for &(scale, thresh, gain) in &[(130.0_f64, 0.986_f64, 1.8_f64), (260.0, 0.990, 0.75)] {
        let p = [d[0] * scale, d[1] * scale, d[2] * scale];
        let ix = p[0].floor() as i32;
        let iy = p[1].floor() as i32;
        let iz = p[2].floor() as i32;
        let h = hash3_f64(ix, iy, iz);
        if h > thresh {
            let ox = hash3_f64(ix + 17, iy - 31, iz + 7);
            let oy = hash3_f64(ix - 23, iy + 11, iz - 19);
            let oz = hash3_f64(ix + 41, iy + 5, iz + 29);
            let fx = p[0] - f64::from(ix) - ox;
            let fy = p[1] - f64::from(iy) - oy;
            let fz = p[2] - f64::from(iz) - oz;
            let dist2 = fx * fx + fy * fy + fz * fz;
            if dist2 < 0.045 {
                let psf = (-dist2 / 0.0055).exp();
                let u_mag = (h - thresh) / (1.0 - thresh);
                let temp_k = 3_400.0 + 18_000.0 * hash3_f64(ix + 73, iy + 19, iz - 43).powi(2);
                let scol = planck_band_rgb(temp_k, 12);
                let flux = gain * (0.3 + 2.5 * u_mag * u_mag) * psf;
                rgb[0] += scol[0] * flux;
                rgb[1] += scol[1] * flux;
                rgb[2] += scol[2] * flux;
            }
        }
    }
    rgb
}

fn agx_f64(val_in: [f64; 3]) -> [f64; 3] {
    let r = val_in[0].max(1e-10);
    let g = val_in[1].max(1e-10);
    let b = val_in[2].max(1e-10);

    let mut v = [
        0.842_479_062_253_094 * r + 0.078_433_599_999_999_2 * g + 0.079_223_745_147_764_3 * b,
        0.042_328_242_261_012_3 * r + 0.878_468_636_469_772 * g + 0.079_166_127_460_543_4 * b,
        0.042_375_654_905_705_1 * r + 0.078_433_6 * g + 0.879_142_973_793_104 * b,
    ];
    let min_ev = -12.47393;
    let max_ev = 4.026069;
    for c in &mut v {
        let lv = ((*c).max(1e-10).log2().clamp(min_ev, max_ev) - min_ev) / (max_ev - min_ev);
        let x2 = lv * lv;
        let x4 = x2 * x2;
        *c = 15.5 * x4 * x2 - 40.14 * x4 * lv + 31.96 * x4 - 6.868 * x2 * lv
            + 0.4298 * x2
            + 0.1191 * lv
            - 0.00232;
    }
    [
        (1.196_879_005_120_17 * v[0] - 0.098_020_881_140_136_8 * v[1]
            - 0.099_029_744_079_720_5 * v[2])
            .clamp(0.0, 1.0),
        (-0.052_896_851_757_456_2 * v[0] + 1.151_903_129_904_17 * v[1]
            - 0.098_961_176_844_843_3 * v[2])
            .clamp(0.0, 1.0),
        (-0.052_971_635_514_443_8 * v[0] - 0.098_043_450_117_124_1 * v[1]
            + 1.151_073_672_641_16 * v[2])
            .clamp(0.0, 1.0),
    ]
}

#[inline]
fn aces_f64(x: [f64; 3]) -> [f64; 3] {
    let mut out = [0.0_f64; 3];
    for c in 0..3 {
        let v = x[c].max(0.0);
        out[c] = ((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)).clamp(0.0, 1.0);
    }
    out
}

#[inline]
fn tonemap_hdr_to_srgb8(
    rgb: [f64; 3],
    exposure: f64,
    tonemap: u8,
    contrast: f64,
    saturation: f64,
) -> [u8; 4] {
    let exposed = [
        rgb[0].max(0.0) * exposure,
        rgb[1].max(0.0) * exposure,
        rgb[2].max(0.0) * exposure,
    ];
    let mapped = if tonemap == 0 {
        aces_f64(exposed)
    } else {
        agx_f64(exposed)
    };
    let con = if contrast <= 0.01 {
        1.0
    } else {
        contrast.clamp(0.5, 1.8)
    };
    let sat = if saturation < 0.0 {
        1.0
    } else {
        saturation.clamp(0.0, 2.0)
    };
    let c0 = [
        ((mapped[0] - 0.5) * con + 0.5).clamp(0.0, 1.0),
        ((mapped[1] - 0.5) * con + 0.5).clamp(0.0, 1.0),
        ((mapped[2] - 0.5) * con + 0.5).clamp(0.0, 1.0),
    ];
    let luma = 0.2126 * c0[0] + 0.7152 * c0[1] + 0.0722 * c0[2];
    let fin = [
        (luma + (c0[0] - luma) * sat).clamp(0.0, 1.0),
        (luma + (c0[1] - luma) * sat).clamp(0.0, 1.0),
        (luma + (c0[2] - luma) * sat).clamp(0.0, 1.0),
    ];
    [
        (fin[0] * 255.0).round() as u8,
        (fin[1] * 255.0).round() as u8,
        (fin[2] * 255.0).round() as u8,
        255,
    ]
}

fn ffx_atrous_denoise_hdr(pixels: &[ExactPixelData], w: u32, h: u32) -> Vec<[f64; 3]> {
    let n = (w * h) as usize;
    let wi = w as i32;
    let hi = h as i32;
    let mut cur: Vec<[f64; 3]> = pixels.iter().map(|p| p.hdr_rgb).collect();

    const K5: [f64; 5] = [1.0 / 16.0, 1.0 / 4.0, 3.0 / 8.0, 1.0 / 4.0, 1.0 / 16.0];
    let mut next = vec![[0.0_f64; 3]; n];
    next.par_iter_mut().enumerate().for_each(|(idx, out_c)| {
        let x = (idx as i32) % wi;
        let y = (idx as i32) / wi;
        let p0 = pixels[idx];
        let c0 = cur[idx];
        if p0.n_crossings != 1 || p0.captured {
            *out_c = c0;
            return;
        }
        let l0 = (0.2126 * c0[0] + 0.7152 * c0[1] + 0.0722 * c0[2]).max(1e-4);
        let mut acc = [0.0_f64; 3];
        let mut w_sum = 0.0_f64;
        for ky in -2..=2 {
            let ny = y + ky;
            if ny < 0 || ny >= hi {
                continue;
            }
            let wy = K5[(ky + 2) as usize];
            for kx in -2..=2 {
                let nx = x + kx;
                if nx < 0 || nx >= wi {
                    continue;
                }
                let nidx = (ny * wi + nx) as usize;
                let pn = pixels[nidx];
                if pn.captured != p0.captured || (pn.n_crossings == 0) != (p0.n_crossings == 0) {
                    continue;
                }
                let cn = cur[nidx];
                let ln = (0.2126 * cn[0] + 0.7152 * cn[1] + 0.0722 * cn[2]).max(1e-4);
                let dl = (l0 - ln).abs() / (0.45 * l0 + 0.12);
                let dr = (p0.r_hit - pn.r_hit).abs() / (0.18 * p0.r_hit.max(1.0));
                let w_edge = (-dl * dl - 0.5 * dr * dr).exp();
                let w_tot = K5[(kx + 2) as usize] * wy * w_edge;
                acc[0] += cn[0] * w_tot;
                acc[1] += cn[1] * w_tot;
                acc[2] += cn[2] * w_tot;
                w_sum += w_tot;
            }
        }
        if w_sum > 1e-6 {
            let inv = 1.0 / w_sum;
            *out_c = [acc[0] * inv, acc[1] * inv, acc[2] * inv];
        } else {
            *out_c = c0;
        }
    });
    std::mem::swap(&mut cur, &mut next);
    cur
}

/// Nitidez adaptativa RCAS en `f64` con anti-ringing estricto dentro de `[mn, mx]`.
pub fn ffx_rcas_srgb8(src: &[u8], w: u32, h: u32, sharpness: f64) -> Vec<u8> {
    let s = sharpness.clamp(0.0, 1.0);
    if s <= 1e-3 || w < 3 || h < 3 {
        return src.to_vec();
    }
    let wi = w as usize;
    let hi = h as usize;
    let mut dst = src.to_vec();
    let get = |x: usize, y: usize| -> [f64; 3] {
        let i = (y * wi + x) * 4;
        [
            f64::from(src[i]) / 255.0,
            f64::from(src[i + 1]) / 255.0,
            f64::from(src[i + 2]) / 255.0,
        ]
    };
    for y in 1..(hi - 1) {
        for x in 1..(wi - 1) {
            let e = get(x, y);
            let b = get(x, y - 1);
            let d = get(x - 1, y);
            let f = get(x + 1, y);
            let hh = get(x, y + 1);

            let mut out_rgb = [0.0_f64; 3];
            for c in 0..3 {
                let mn = b[c].min(d[c]).min(f[c]).min(hh[c]).min(e[c]);
                let mx = b[c].max(d[c]).max(f[c]).max(hh[c]).max(e[c]);
                let hit_min = mn / (4.0 * mx + 1e-5);
                let hit_max = (1.0 - mx) / (4.0 * (1.0 - mn) + 1e-5);
                let lobe = (-hit_min.min(hit_max)).clamp(-0.1875, 0.0) * s;
                let norm = 1.0 / (1.0 + 4.0 * lobe);
                out_rgb[c] = ((e[c] + lobe * (b[c] + d[c] + f[c] + hh[c])) * norm).clamp(mn, mx);
            }
            let i = (y * wi + x) * 4;
            dst[i] = (out_rgb[0] * 255.0).round() as u8;
            dst[i + 1] = (out_rgb[1] * 255.0).round() as u8;
            dst[i + 2] = (out_rgb[2] * 255.0).round() as u8;
        }
    }
    dst
}

fn apply_hdr_optical_bloom_f64(hdr: &mut [[f64; 3]], w: u32, h: u32, strength: f64) {
    let s = strength.clamp(0.0, 1.5);
    if s <= 1e-3 || w < 4 || h < 4 {
        return;
    }
    let wi = w as usize;
    let hi = h as usize;
    let n = wi * hi;
    let threshold = 1.35_f64;
    let knee = 0.40_f64;

    let mut bright = vec![[0.0_f64; 3]; n];
    for i in 0..n {
        let c = hdr[i];
        let lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]).max(0.0);
        let soft = ((lum - threshold + knee).clamp(0.0, 2.0 * knee)).powi(2) / (4.0 * knee + 1e-6);
        let contrib = (lum - threshold).max(soft) / lum.max(1e-5);
        if contrib > 0.0 {
            bright[i] = [c[0] * contrib, c[1] * contrib, c[2] * contrib];
        }
    }

    let mut bloom_acc = vec![[0.0_f64; 3]; n];
    let mut tmp = vec![[0.0_f64; 3]; n];
    let mut pass = vec![[0.0_f64; 3]; n];
    let scale_px = (w.max(h) as f64 / 640.0).max(0.5);
    for &(rad_base, weight) in &[(2.5_f64, 0.50_f64), (7.0, 0.32), (16.0, 0.18)] {
        let sigma = (rad_base * scale_px).clamp(1.0, 24.0);
        let r = (sigma * 2.5).ceil() as isize;
        let mut kernel = Vec::with_capacity((2 * r + 1) as usize);
        let mut ksum = 0.0;
        for k in -r..=r {
            let v = (-0.5 * (k as f64 / sigma).powi(2)).exp();
            kernel.push(v);
            ksum += v;
        }
        for v in &mut kernel {
            *v /= ksum;
        }
        tmp.par_chunks_mut(wi).enumerate().for_each(|(y, row_out)| {
            let row_in = &bright[y * wi..(y + 1) * wi];
            for (x, out) in row_out.iter_mut().enumerate() {
                let mut acc = [0.0_f64; 3];
                for (ki, &kw) in kernel.iter().enumerate() {
                    let nx = (x as isize + ki as isize - r).clamp(0, wi as isize - 1) as usize;
                    let c = row_in[nx];
                    acc[0] += c[0] * kw;
                    acc[1] += c[1] * kw;
                    acc[2] += c[2] * kw;
                }
                *out = acc;
            }
        });
        pass.par_chunks_mut(wi).enumerate().for_each(|(y, row_out)| {
            for (x, out) in row_out.iter_mut().enumerate() {
                let mut acc = [0.0_f64; 3];
                for (ki, &kw) in kernel.iter().enumerate() {
                    let ny = (y as isize + ki as isize - r).clamp(0, hi as isize - 1) as usize;
                    let c = tmp[ny * wi + x];
                    acc[0] += c[0] * kw;
                    acc[1] += c[1] * kw;
                    acc[2] += c[2] * kw;
                }
                *out = acc;
            }
        });
        for i in 0..n {
            bloom_acc[i][0] += pass[i][0] * weight;
            bloom_acc[i][1] += pass[i][1] * weight;
            bloom_acc[i][2] += pass[i][2] * weight;
        }
    }

    for i in 0..n {
        hdr[i][0] += bloom_acc[i][0] * s;
        hdr[i][1] += bloom_acc[i][1] * s;
        hdr[i][2] += bloom_acc[i][2] * s;
    }
}

/// Renderiza un fotograma prerenderizado en `f64` en paralelo con `rayon` (muestreo QMC R2).
pub fn render_exact_frame(
    index: usize,
    t_sim_m: f64,
    cam_phi0: f64,
    cfg: &ExactMovieConfig,
) -> ExactFrame {
    render_exact_frame_tracked(index, t_sim_m, cam_phi0, cfg, None)
}

/// Igual que `render_exact_frame`, incrementando `pixels_done` por píxel completado.
fn render_exact_frame_tracked(
    index: usize,
    t_sim_m: f64,
    cam_phi0: f64,
    cfg: &ExactMovieConfig,
    pixels_done: Option<&AtomicUsize>,
) -> ExactFrame {
    let w = cfg.width.max(16);
    let h = cfg.height.max(16);
    let aspect = f64::from(w) / f64::from(h);
    let spp = cfg.spp.clamp(1, 64);

    let nt_table = ExactNtFluxTable::build(cfg.spin.clamp(0.0, 0.998), cfg.mass.max(1e-6), cfg.disk_out);
    let fallback_vol = if cfg.mode == PrerenderMode::Exact
        && cfg.exact_source == ExactSource::GrmhdVolume
        && cfg.grmhd_volume.is_none()
    {
        generate_fishbone_moncrief(FishboneMoncriefParams {
            spin_a: cfg.spin,
            ..FishboneMoncriefParams::default()
        })
        .ok()
    } else {
        None
    };
    let grmhd_ref = cfg.grmhd_volume.as_deref().or(fallback_vol.as_ref());

    const R2_A1: f64 = 0.754_877_666_246_692_7;
    const R2_A2: f64 = 0.569_840_290_998_053_2;

    let mut pixels = vec![ExactPixelData::default(); (w * h) as usize];
    pixels
        .par_chunks_mut(w as usize)
        .enumerate()
        .for_each(|(py_u, row)| {
            let py = py_u as u32;
            for (px_u, slot) in row.iter_mut().enumerate() {
                let px = px_u as u32;
                let base_seed = ((index as u64).wrapping_mul(1_000_003))
                    ^ (u64::from(px).wrapping_mul(73_856_093))
                    ^ (u64::from(py).wrapping_mul(19_349_663));
                let mut rng = McRng::new(base_seed);
                let cp_x = rng.next_f64();
                let cp_y = rng.next_f64();

                let mut acc = ExactPixelData::default();
                let mut hdr = [0.0_f64; 3];
                let mut captured_votes = 0_u32;

                for s in 0..spp {
                    let (ox, oy) = if spp == 1 {
                        (0.5, 0.5)
                    } else {
                        let fs = (s + 1) as f64;
                        ((cp_x + fs * R2_A1).fract(), (cp_y + fs * R2_A2).fract())
                    };
                    let ndc_x = (((f64::from(px) + ox) / f64::from(w)) * 2.0 - 1.0) * aspect;
                    let ndc_y = 1.0 - ((f64::from(py) + oy) / f64::from(h)) * 2.0;
                    let sample = match cfg.mode {
                        PrerenderMode::Exact => trace_exact_covariant_ray(
                            ndc_x, ndc_y, cam_phi0, cfg, &nt_table, grmhd_ref,
                        ),
                        PrerenderMode::Cinematic => {
                            trace_cinematic_volumetric_ray(ndc_x, ndc_y, t_sim_m, cam_phi0, cfg, &mut rng)
                        }
                    };
                    if s == 0 {
                        acc = sample;
                    } else if acc.n_crossings == 0 && sample.n_crossings > 0 {
                        acc.r_hit = sample.r_hit;
                        acc.phi_hit = sample.phi_hit;
                        acc.t_flight = sample.t_flight;
                        acc.g_factor = sample.g_factor;
                        acc.t_em_k = sample.t_em_k;
                        acc.t_obs_k = sample.t_obs_k;
                        acc.n_crossings = sample.n_crossings;
                    }
                    if sample.captured {
                        captured_votes += 1;
                    }
                    hdr[0] += sample.hdr_rgb[0];
                    hdr[1] += sample.hdr_rgb[1];
                    hdr[2] += sample.hdr_rgb[2];
                    acc.i_bol += sample.i_bol;
                }
                let inv = 1.0 / f64::from(spp);
                acc.hdr_rgb = [hdr[0] * inv, hdr[1] * inv, hdr[2] * inv];
                acc.i_bol *= inv;
                acc.captured = captured_votes * 2 >= spp;
                *slot = acc;
            }
            if let Some(counter) = pixels_done {
                counter.fetch_add(w as usize, Ordering::Relaxed);
            }
        });

    let mut hdr_final: Vec<[f64; 3]> = if cfg.ffx_denoise && spp < 8 && cfg.mode == PrerenderMode::Cinematic {
        ffx_atrous_denoise_hdr(&pixels, w, h)
    } else {
        pixels.iter().map(|p| p.hdr_rgb).collect()
    };
    if cfg.bloom_strength > 1e-3 {
        apply_hdr_optical_bloom_f64(&mut hdr_final, w, h, cfg.bloom_strength);
    }

    let mut rgba8 = Vec::with_capacity((w * h * 4) as usize);
    let exp = cfg.exposure.clamp(0.01, 64.0);
    for rgb in &hdr_final {
        rgba8.extend_from_slice(&tonemap_hdr_to_srgb8(
            *rgb,
            exp,
            cfg.tonemap,
            cfg.contrast,
            cfg.saturation,
        ));
    }
    let rgba8 = if cfg.ffx_rcas > 1e-3 {
        ffx_rcas_srgb8(&rgba8, w, h, cfg.ffx_rcas)
    } else {
        rgba8
    };

    ExactFrame {
        index,
        t_sim_m,
        cam_phi0,
        width: w,
        height: h,
        pixels,
        rgba8,
    }
}

/// Renderiza una secuencia completa de fotogramas `f64` con soporte de progreso y cancelación.
pub fn bake_exact_sequence(
    cfg: &ExactMovieConfig,
    progress_done: &AtomicUsize,
    progress_pixels: &AtomicUsize,
    cancel_flag: &AtomicBool,
) -> ExactMovieSequence {
    let n = cfg.num_frames.max(1);
    let mut frames = Vec::with_capacity(n);
    for i in 0..n {
        if cancel_flag.load(Ordering::Relaxed) {
            break;
        }
        let frac = if n <= 1 {
            0.0
        } else {
            i as f64 / (n - 1) as f64
        };
        let t_sim = cfg.t_start_m + frac * (cfg.t_end_m - cfg.t_start_m);
        let phi0 = cfg.cam_phi0 + frac * cfg.cam_orbit_sweep_rad;
        let frame = render_exact_frame_tracked(i, t_sim, phi0, cfg, Some(progress_pixels));
        frames.push(frame);
        progress_done.store(i + 1, Ordering::Relaxed);
    }
    ExactMovieSequence {
        config: cfg.clone(),
        frames,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_novikov_thorne_axisymmetric_no_bar_and_doppler() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Exact,
            exact_source: ExactSource::NovikovThorne,
            width: 120,
            height: 68,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 84.0_f64.to_radians(),
            spp: 1,
            rtol: 1e-6,
            max_steps: 2_200,
            ..ExactMovieConfig::default()
        };
        let f_phi0 = render_exact_frame(0, 0.0, 0.0, &cfg);
        let f_phi1 = render_exact_frame(0, 0.0, 1.2, &cfg);

        let shadow = f_phi0.shadow_fraction();
        assert!(shadow > 0.005 && shadow < 0.08, "shadow={shadow:.4}");
        assert!(f_phi0
            .pixels
            .iter()
            .all(|p| p.hdr_rgb.iter().all(|v| v.is_finite()) && p.g_factor.is_finite()));

        // Ausencia total de modulación procedural: el disco NT en equilibrio es estrictamente axisimétrico
        // (dos ángulos azimutales de cámara distintos dan la misma radiancia en los píxeles del disco).
        let mut max_az_rel_diff = 0.0_f64;
        for (a, b) in f_phi0.pixels.iter().zip(f_phi1.pixels.iter()) {
            if a.n_crossings >= 1 && b.n_crossings >= 1 && !a.captured && !b.captured {
                let rel = (a.i_bol - b.i_bol).abs() / (1.0 + a.i_bol.abs());
                max_az_rel_diff = max_az_rel_diff.max(rel);
            }
        }
        assert!(
            max_az_rel_diff < 1e-4,
            "modulación procedural espuria detectada en Exacto NT: max_az_rel_diff={max_az_rel_diff:.3e}"
        );

        // Continuidad sin barra polar en x = W/2 (comparando vecinos inmediatos del mismo orden de imagen)
        let cx = (cfg.width / 2) as usize;
        for y in 8..(cfg.height as usize - 8) {
            let pc = f_phi0.pixels[y * cfg.width as usize + cx];
            let pl = f_phi0.pixels[y * cfg.width as usize + cx - 2];
            let pr = f_phi0.pixels[y * cfg.width as usize + cx + 2];
            let lc = pc.hdr_rgb[0] + pc.hdr_rgb[1] + pc.hdr_rgb[2];
            let ln = 0.5
                * ((pl.hdr_rgb[0] + pl.hdr_rgb[1] + pl.hdr_rgb[2])
                    + (pr.hdr_rgb[0] + pr.hdr_rgb[1] + pr.hdr_rgb[2]));
            if !pc.captured
                && pc.n_crossings >= 1
                && pl.n_crossings == pc.n_crossings
                && pr.n_crossings == pc.n_crossings
                && ln > 0.15
            {
                assert!(lc / ln < 1.35, "pico polar en y={y}: ratio={:.2}", lc / ln);
            }
        }

        // Asimetría Doppler clara (lado izquierdo g > 1 mucho más brillante que el derecho)
        let mut left_flux = 0.0;
        let mut right_flux = 0.0;
        for y in 0..cfg.height as usize {
            for x in 0..cfg.width as usize {
                let p = f_phi0.pixels[y * cfg.width as usize + x];
                if p.n_crossings >= 1 {
                    let l = p.hdr_rgb[0] + p.hdr_rgb[1] + p.hdr_rgb[2];
                    if x < (cfg.width as usize) / 2 {
                        left_flux += l;
                    } else {
                        right_flux += l;
                    }
                }
            }
        }
        assert!(
            left_flux > right_flux * 1.4,
            "asimetría Doppler insuficiente: left={left_flux:.3}, right={right_flux:.3}"
        );
    }

    #[test]
    fn exact_grmhd_covariant_integrates_cleanly_and_preserves_shadow() {
        let vol = Arc::new(
            generate_fishbone_moncrief(FishboneMoncriefParams {
                spin_a: 0.90,
                ..FishboneMoncriefParams::default()
            })
            .expect("generate_fishbone_moncrief debe suceder"),
        );
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Exact,
            exact_source: ExactSource::GrmhdVolume,
            grmhd_volume: Some(vol),
            width: 64,
            height: 36,
            spin: 0.90,
            cam_r0: 32.0,
            cam_theta0: 82.0_f64.to_radians(),
            spp: 1,
            rtol: 1e-6,
            max_steps: 1_800,
            ..ExactMovieConfig::default()
        };
        let frame = render_exact_frame(0, 0.0, 0.0, &cfg);
        let shadow = frame.shadow_fraction();
        assert!(shadow > 0.005 && shadow < 0.12, "shadow GRMHD={shadow:.4}");
        assert!(frame
            .pixels
            .iter()
            .all(|p| p.hdr_rgb.iter().all(|v| v.is_finite())));
        let lit_pixels = frame
            .pixels
            .iter()
            .filter(|p| p.hdr_rgb[0] + p.hdr_rgb[1] + p.hdr_rgb[2] > 0.05)
            .count();
        assert!(lit_pixels > 20, "emisión GRMHD covariante vacía: {lit_pixels}");
    }

    #[test]
    fn cinematic_double_layer_has_3d_z_variation_and_coronal_density() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            spin: 0.90,
            disk_in: 2.32,
            disk_out: 24.0,
            disk_aspect_h_r: 0.030,
            ..ExactMovieConfig::default()
        };
        let r_plus = horizon_r(cfg.spin, cfg.mass).unwrap();
        let r_test = 10.0;
        let h_core = disk_core_height(r_test, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);

        // Verificar densidad coronal no nula por encima de 1.5 * H_core
        let mut max_corona_sigma = 0.0_f64;
        for k in 0..24 {
            let phi = (k as f64 / 24.0) * TAU;
            let s = sample_cinematic_medium_f64(
                r_test,
                2.0 * h_core,
                phi,
                0.0,
                r_plus,
                cfg.disk_in,
                cfg.disk_out,
                &cfg,
            );
            max_corona_sigma = max_corona_sigma.max(s.sigma_t);
        }
        assert!(
            max_corona_sigma > 1e-3,
            "densidad coronal nula por encima de 1.5*H_core: {max_corona_sigma:.5}"
        );

        // Verificar variación 3D real en z (asimetría respecto a +z vs -z no reducible a una gaussiana única)
        let mut max_z_asym = 0.0_f64;
        for k in 0..16 {
            let phi = (k as f64 / 16.0) * TAU;
            let sp = sample_cinematic_medium_f64(
                r_test,
                0.8 * h_core,
                phi,
                0.0,
                r_plus,
                cfg.disk_in,
                cfg.disk_out,
                &cfg,
            );
            let sm = sample_cinematic_medium_f64(
                r_test,
                -0.8 * h_core,
                phi,
                0.0,
                r_plus,
                cfg.disk_in,
                cfg.disk_out,
                &cfg,
            );
            max_z_asym = max_z_asym.max((sp.sigma_t - sm.sigma_t).abs());
        }
        assert!(
            max_z_asym > 1e-2,
            "falta variación 3D real en z (perfil demasiado simétrico/plano): {max_z_asym:.5}"
        );
    }

    #[test]
    fn bake_sequence_tracks_completed_pixels_and_frames() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            width: 16,
            height: 16,
            num_frames: 2,
            spp: 1,
            path_bounces: 0,
            include_sky: false,
            max_steps: 400,
            ..ExactMovieConfig::default()
        };
        let frames_done = AtomicUsize::new(0);
        let pixels_done = AtomicUsize::new(0);
        let cancel = AtomicBool::new(false);
        let seq = bake_exact_sequence(&cfg, &frames_done, &pixels_done, &cancel);
        assert_eq!(seq.frames.len(), 2);
        assert_eq!(frames_done.load(Ordering::Relaxed), 2);
        assert_eq!(pixels_done.load(Ordering::Relaxed), 2 * 16 * 16);
    }

    #[test]
    fn ffx_rcas_has_zero_overshoot_on_high_contrast_edge() {
        let w = 8_u32;
        let h = 8_u32;
        let mut src = vec![0_u8; (w * h * 4) as usize];
        for y in 0..h {
            for x in 0..w {
                let v = if x >= 4 { 240_u8 } else { 15_u8 };
                let i = ((y * w + x) * 4) as usize;
                src[i] = v;
                src[i + 1] = v;
                src[i + 2] = v;
                src[i + 3] = 255;
            }
        }
        let out = ffx_rcas_srgb8(&src, w, h, 0.5);
        for y in 1..(h - 1) {
            for x in 1..(w - 1) {
                let mut mn = 255_u8;
                let mut mx = 0_u8;
                for (dx, dy) in [(0_i32, 0_i32), (0, -1), (-1, 0), (1, 0), (0, 1)] {
                    let ni = (((y as i32 + dy) as u32 * w + (x as i32 + dx) as u32) * 4) as usize;
                    mn = mn.min(src[ni]);
                    mx = mx.max(src[ni]);
                }
                let i = ((y * w + x) * 4) as usize;
                assert!(
                    out[i] >= mn && out[i] <= mx,
                    "RCAS overshoot en ({x},{y}): {} fuera de [{mn}, {mx}]",
                    out[i]
                );
            }
        }
    }

    #[test]
    fn exact_nt_doppler_dynamic_range_radial_falloff_and_retonemap() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Exact,
            exact_source: ExactSource::NovikovThorne,
            returning_radiation: false,
            width: 160,
            height: 90,
            spin: 0.35,
            cam_r0: 36.0,
            cam_theta0: 84.0_f64.to_radians(),
            disk_out: 40.0,
            spp: 1,
            rtol: 1e-6,
            max_steps: 2_200,
            include_sky: false,
            ..ExactMovieConfig::default()
        };
        let mut frame = render_exact_frame(0, 0.0, 0.0, &cfg);

        // (a) Ratio Doppler HDR fuerte (> 10:1) entre ala izquierda (acercándose) y ala derecha (alejándose),
        // excluyendo el meridiano central (λ ≈ 0) donde el corrimiento Doppler tangencial es nulo.
        let cx = (cfg.width as usize) / 2;
        let wing_margin = (cfg.width as usize) / 10;
        let mut left_peak = 0.0_f64;
        let mut right_peak = 0.0_f64;
        // (b) Caída radial monotónica en bins radiales del ala que se acerca (r >= 9 M -> 36 M)
        let bins = [(9.0, 13.0), (15.0, 20.0), (22.0, 28.0), (30.0, 38.0)];
        let mut bin_sum = [0.0_f64; 4];
        let mut bin_cnt = [0usize; 4];

        for y in 0..cfg.height as usize {
            for x in 0..cfg.width as usize {
                let p = frame.pixels[y * cfg.width as usize + x];
                if p.n_crossings == 1 && !p.captured && p.r_hit >= 5.0 {
                    let lum = 0.2126 * p.hdr_rgb[0] + 0.7152 * p.hdr_rgb[1] + 0.0722 * p.hdr_rgb[2];
                    if x + wing_margin < cx {
                        left_peak = left_peak.max(lum);
                        for (bi, &(r0, r1)) in bins.iter().enumerate() {
                            if p.r_hit >= r0 && p.r_hit <= r1 {
                                bin_sum[bi] += lum;
                                bin_cnt[bi] += 1;
                            }
                        }
                    } else if x > cx + wing_margin {
                        right_peak = right_peak.max(lum);
                    }
                }
            }
        }
        assert!(
            left_peak > right_peak * 10.0 && right_peak > 1e-4,
            "ratio Doppler HDR insuficiente en NT (a*=0.35, elev=6°): left_peak={left_peak:.4}, right_peak={right_peak:.4}"
        );

        let mut bin_avg = [0.0_f64; 4];
        for bi in 0..4 {
            assert!(bin_cnt[bi] > 0, "bin radial {bi} sin muestras");
            bin_avg[bi] = bin_sum[bi] / bin_cnt[bi] as f64;
        }
        for bi in 0..3 {
            assert!(
                bin_avg[bi] > bin_avg[bi + 1],
                "caída radial no monotónica entre bin {bi} ({:.4}) y bin {} ({:.4})",
                bin_avg[bi],
                bi + 1,
                bin_avg[bi + 1]
            );
        }

        // Verificar retonemap en vivo sin alterar hdr_rgb
        let hdr_before = frame.pixels[0].hdr_rgb;
        frame.retonemap(0.4, 1, 1.0, 1.0, 0.0, 0.0);
        let sum_dark: u64 = frame.rgba8.iter().step_by(4).map(|&v| u64::from(v)).sum();
        frame.retonemap(3.2, 0, 1.15, 1.2, 0.15, 0.25);
        let sum_bright: u64 = frame.rgba8.iter().step_by(4).map(|&v| u64::from(v)).sum();
        assert!(
            sum_bright > sum_dark,
            "retonemap debe responder a cambios de exposición: bright={sum_bright} <= dark={sum_dark}"
        );
        assert_eq!(frame.pixels[0].hdr_rgb, hdr_before);
    }

    #[test]
    fn exact_nt_returning_radiation_is_bounded_and_finite_in_outer_disk() {
        let base = ExactMovieConfig {
            mode: PrerenderMode::Exact,
            exact_source: ExactSource::NovikovThorne,
            returning_radiation: false,
            width: 96,
            height: 54,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 84.0_f64.to_radians(),
            disk_out: 40.0,
            spp: 1,
            rtol: 1e-6,
            max_steps: 2_200,
            include_sky: false,
            ..ExactMovieConfig::default()
        };
        let mut with_ret = base.clone();
        with_ret.returning_radiation = true;

        let f_dir = render_exact_frame(0, 0.0, 0.0, &base);
        let f_ret = render_exact_frame(0, 0.0, 0.0, &with_ret);

        let mut outer_checked = 0usize;
        for (pd, pr) in f_dir.pixels.iter().zip(f_ret.pixels.iter()) {
            assert!(
                pr.hdr_rgb.iter().all(|v| v.is_finite() && *v >= 0.0),
                "NaN/Inf o negativo con radiación de retorno: {:?}",
                pr.hdr_rgb
            );
            if pd.n_crossings == 1 && !pd.captured && pd.r_hit >= 16.0 {
                let l_dir = 0.2126 * pd.hdr_rgb[0] + 0.7152 * pd.hdr_rgb[1] + 0.0722 * pd.hdr_rgb[2];
                let l_ret = 0.2126 * pr.hdr_rgb[0] + 0.7152 * pr.hdr_rgb[1] + 0.0722 * pr.hdr_rgb[2];
                let delta = (l_ret - l_dir).max(0.0);
                assert!(
                    delta <= l_dir + 1e-6,
                    "radiación de retorno supera la emisión directa en disco exterior (r={:.2}): delta={delta:.4}, direct={l_dir:.4}",
                    pd.r_hit
                );
                outer_checked += 1;
            }
        }
        assert!(outer_checked > 20, "muy pocos píxeles en disco exterior: {outer_checked}");
    }

    #[test]
    fn cinematic_lut_and_3d_noise_table_render_cleanly_and_doppler_varies() {
        // Paridad de la LUT 1D de Planck contra planck_band_rgb en todo el rango logarítmico
        for &temp in &[500.0, 2_500.0, 8_500.0, 35_000.0, 250_000.0] {
            let exact = planck_band_rgb(temp, 24);
            let lut = planck_lut_rgb(temp);
            for c in 0..3 {
                let err = (lut[c] - exact[c].max(0.0)).abs();
                assert!(
                    err < 5e-3,
                    "error LUT Planck excesivo en T={temp} K canal {c}: err={err:.4}"
                );
            }
        }

        let base = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            width: 80,
            height: 45,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 84.0_f64.to_radians(),
            num_frames: 1,
            spp: 1,
            rtol: 1e-6,
            max_steps: 1_800,
            include_sky: false,
            doppler_strength: 0.0,
            ..ExactMovieConfig::default()
        };
        let mut full_doppler = base.clone();
        full_doppler.doppler_strength = 1.0;

        let f0 = render_exact_frame(0, 0.0, 0.0, &base);
        let f1 = render_exact_frame(0, 0.0, 0.0, &full_doppler);

        assert!(f0.shadow_fraction() > 0.005 && f0.shadow_fraction() < 0.08);
        assert!(f1.shadow_fraction() > 0.005 && f1.shadow_fraction() < 0.08);

        let side_ratio = |f: &ExactFrame| -> f64 {
            let mut l_sum = 0.0_f64;
            let mut r_sum = 0.0_f64;
            for y in 0..f.height as usize {
                for x in 0..f.width as usize {
                    let p = f.pixels[y * f.width as usize + x];
                    assert!(p.hdr_rgb.iter().all(|v| v.is_finite() && *v >= 0.0));
                    let lum = 0.2126 * p.hdr_rgb[0] + 0.7152 * p.hdr_rgb[1] + 0.0722 * p.hdr_rgb[2];
                    if x < (f.width as usize) / 2 {
                        l_sum += lum;
                    } else {
                        r_sum += lum;
                    }
                }
            }
            l_sum / r_sum.max(1e-6)
        };
        let r0 = side_ratio(&f0);
        let r1 = side_ratio(&f1);
        assert!(
            r1 > r0 * 1.8,
            "doppler_strength debe modular la asimetría en Cinematográfico: r(0.0)={r0:.3}, r(1.0)={r1:.3}"
        );
    }

    #[test]
    fn exact_ignores_doppler_strength_and_uses_exact_planck() {
        let mut c0 = ExactMovieConfig {
            mode: PrerenderMode::Exact,
            exact_source: ExactSource::NovikovThorne,
            width: 48,
            height: 28,
            spin: 0.85,
            cam_r0: 36.0,
            cam_theta0: 84.0_f64.to_radians(),
            spp: 1,
            rtol: 1e-6,
            max_steps: 1_800,
            include_sky: false,
            doppler_strength: 0.0,
            ..ExactMovieConfig::default()
        };
        let f0 = render_exact_frame(0, 0.0, 0.0, &c0);
        c0.doppler_strength = 1.0;
        let f1 = render_exact_frame(0, 0.0, 0.0, &c0);
        for (a, b) in f0.pixels.iter().zip(f1.pixels.iter()) {
            assert_eq!(a.hdr_rgb, b.hdr_rgb, "Exacto no debe depender de doppler_strength");
        }
    }

    #[test]
    #[ignore]
    fn bench_cinematic_640x360_4spp() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            width: 640,
            height: 360,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 85.0_f64.to_radians(),
            num_frames: 1,
            spp: 4,
            rtol: 1e-6,
            include_sky: true,
            ..ExactMovieConfig::default()
        };
        // Calentar tablas OnceLock (LUT Planck + ruido 3D 128^3)
        let _ = planck_lut_rgb(8_500.0);
        let _ = noise3_table();
        let t0 = std::time::Instant::now();
        let frame = render_exact_frame(0, 0.0, 0.0, &cfg);
        let dt = t0.elapsed();
        eprintln!(
            "BENCH Cinematográfico 640x360 4 SPP: {:.3} s (shadow={:.4})",
            dt.as_secs_f64(),
            frame.shadow_fraction()
        );
    }
}
