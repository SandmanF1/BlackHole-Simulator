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
    a_of, covariant_disk_g_kerr, horizon_r, isco_pro, nt_flux_kerr,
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
    /// Rebotes de dispersión indirecta en perfil `Cinematográfico` (`0..=8`, default `0`).
    pub path_bounces: u32,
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
            gas_style: 1,
            bloom_strength: 0.14,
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

const WORLEY3D_N: usize = 64;
const WORLEY3D_MASK: usize = WORLEY3D_N - 1;
const WORLEY_CELLS: i32 = 8;
static WORLEY3D_TABLE: OnceLock<Vec<f32>> = OnceLock::new();

#[inline]
fn worley3_table() -> &'static [f32] {
    WORLEY3D_TABLE.get_or_init(|| {
        let mut pts = vec![[0.0_f64; 3]; (WORLEY_CELLS * WORLEY_CELLS * WORLEY_CELLS) as usize];
        for cz in 0..WORLEY_CELLS {
            for cy in 0..WORLEY_CELLS {
                for cx in 0..WORLEY_CELLS {
                    let idx = ((cz * WORLEY_CELLS + cy) * WORLEY_CELLS + cx) as usize;
                    pts[idx] = [
                        f64::from(cx) + hash3_f64(cx + 17, cy - 31, cz + 53),
                        f64::from(cy) + hash3_f64(cx - 41, cy + 23, cz - 19),
                        f64::from(cz) + hash3_f64(cx + 67, cy + 11, cz + 79),
                    ];
                }
            }
        }
        let scale = f64::from(WORLEY_CELLS) / (WORLEY3D_N as f64);
        let mut out = Vec::with_capacity(WORLEY3D_N * WORLEY3D_N * WORLEY3D_N);
        for z in 0..WORLEY3D_N {
            let pz = (z as f64 + 0.5) * scale;
            let cz0 = pz.floor() as i32;
            for y in 0..WORLEY3D_N {
                let py = (y as f64 + 0.5) * scale;
                let cy0 = py.floor() as i32;
                for x in 0..WORLEY3D_N {
                    let px = (x as f64 + 0.5) * scale;
                    let cx0 = px.floor() as i32;
                    let mut min_d2 = 10.0_f64;
                    for dz in -1..=1 {
                        let nz = (cz0 + dz).rem_euclid(WORLEY_CELLS);
                        let oz = f64::from((cz0 + dz) - nz);
                        for dy in -1..=1 {
                            let ny = (cy0 + dy).rem_euclid(WORLEY_CELLS);
                            let oy = f64::from((cy0 + dy) - ny);
                            for dx in -1..=1 {
                                let nx = (cx0 + dx).rem_euclid(WORLEY_CELLS);
                                let ox = f64::from((cx0 + dx) - nx);
                                let p = pts[((nz * WORLEY_CELLS + ny) * WORLEY_CELLS + nx) as usize];
                                let ddx = px - (p[0] + ox);
                                let ddy = py - (p[1] + oy);
                                let ddz = pz - (p[2] + oz);
                                let d2 = ddx * ddx + ddy * ddy + ddz * ddz;
                                if d2 < min_d2 {
                                    min_d2 = d2;
                                }
                            }
                        }
                    }
                    let w_inv = (1.0 - min_d2.sqrt()).clamp(0.0, 1.0);
                    out.push(w_inv as f32);
                }
            }
        }
        out
    })
}

#[inline]
fn worley3_lut(x: f64, y: f64, z: f64) -> f64 {
    let tab = worley3_table();
    let xf = (x * 8.0) as f32;
    let yf = (y * 8.0) as f32;
    let zf = (z * 8.0) as f32;
    let xi = xf.floor();
    let yi = yf.floor();
    let zi = zf.floor();
    let fx = xf - xi;
    let fy = yf - yi;
    let fz = zf - zi;
    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uy = fy * fy * (3.0 - 2.0 * fy);
    let uz = fz * fz * (3.0 - 2.0 * fz);

    let x0 = (xi as i32).rem_euclid(WORLEY3D_N as i32) as usize;
    let y0 = (yi as i32).rem_euclid(WORLEY3D_N as i32) as usize;
    let z0 = (zi as i32).rem_euclid(WORLEY3D_N as i32) as usize;
    let x1 = (x0 + 1) & WORLEY3D_MASK;
    let y1 = (y0 + 1) & WORLEY3D_MASK;
    let z1 = (z0 + 1) & WORLEY3D_MASK;

    let z0_off = z0 << 12;
    let z1_off = z1 << 12;
    let y0_off = y0 << 6;
    let y1_off = y1 << 6;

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

/// Escalas verticales de los estratos físicos en `Cinematográfico`:
/// `(H_core, H_cloud, H_halo)` en unidades de `M`.
#[inline]
fn disk_layer_heights(r: f64, r_in: f64, r_out: f64, aspect_h_r: f64, m: f64) -> (f64, f64, f64) {
    let r_norm = ((r - r_in) / (r_out - r_in).max(1.0)).clamp(0.0, 1.0);
    let inner_taper = smoothstep_f64(0.0, 0.14, r_norm);
    let outer_taper = 1.0 - 0.52 * smoothstep_f64(0.48, 1.0, r_norm);
    let user_scale = (aspect_h_r / 0.028).clamp(0.55, 2.2);
    // Disco delgado astrofísico:
    let h_core = ((0.011 + 0.008 * inner_taper) * r * outer_taper * user_scale)
        .clamp(0.05 * m, 0.32 * m);
    let h_cloud = ((0.016 + 0.014 * inner_taper) * r * (0.35 + 0.65 * outer_taper) * user_scale)
        .clamp(0.10 * m, 1.05 * m);
    let h_halo = ((0.026 + 0.018 * smoothstep_f64(0.0, 0.55, r_norm)) * r * outer_taper * user_scale)
        .clamp(0.14 * m, 0.85 * m);
    (h_core, h_cloud, h_halo)
}

/// Estado compartido del campo maestro de fluido `f_macro` (misma advección, torsión y warp 3D).
#[derive(Clone, Copy)]
struct SharedFluidMacro {
    f_macro: f64,
    outer_fade: f64,
    r_norm: f64,
    plunge_factor: f64,
    z_rel: f64,
    qx: f64,
    qy: f64,
    qr: f64,
    h_core: f64,
    h_cloud: f64,
    h_halo: f64,
    /// Densidad de cúmulos volumétricos (billow puffs) advectados por la espiral de Kerr `[0, 1]`.
    clump_density: f64,
    /// Oclusión de huecos entre cúmulos (`1` en hueco translúcido, `0` en núcleo denso).
    clump_occ: f64,
    /// Campo de macro-cúmulos `[0, 1]` usado para abultar la altura vertical local en `r > 10 M`.
    puff_macro: f64,
}

const CINE_T_CYCLE: f64 = 200.0;
const CINE_CYCLE_MOD: f64 = 8.0;
const CINE_SINGLE_PHASE_AMP_M: f64 = 2.0;
/// Extinción cromática por polvo astrofísico en `Cinematográfico` (`R`, `G`, `B`).
const CINE_EXT_RGB: [f64; 3] = [0.55, 1.28, 2.45];
/// Enrojecimiento suave de la transmisión a lo largo del rayo de cámara (`gas_style == 1`).
const CINE_DUST_TRANS_RGB: [f64; 3] = [0.82, 1.04, 1.32];

/// Cúmulos volumétricos 3D tipo billow puff (`1 - worley_f1`) en 3 escalas (macro 2.5..4.0 M,
/// media 0.8..1.5 M y volutas finas 0.25..0.45 M), evaluados en coordenadas espirales advectadas
/// con domain warp 3D suave. Devuelve `(puff_density, gap, macro_puff)`.
#[allow(clippy::too_many_arguments)]
fn eval_cinematic_billows(
    px: f64,
    py: f64,
    pz: f64,
    mass: f64,
    cyc: f64,
) -> (f64, f64, f64) {
    let m = mass.max(1e-6);
    let seed = cyc.rem_euclid(CINE_CYCLE_MOD) * 3.17;

    // Domain warp 3D suave (~5.2 M) en las mismas coordenadas advectadas.
    let ws = 5.2 * m;
    let wx = noise3_lut(px / ws + 7.1 + seed * 0.23, py / ws - 3.4, pz / ws + 1.9) - 0.5;
    let wy = noise3_lut(px / ws - 5.3, py / ws + 8.2 - seed * 0.17, pz / ws - 6.7) - 0.5;
    let wz = noise3_lut(px / ws + 2.3, py / ws + 4.9, pz / ws + 9.1 + seed * 0.31) - 0.5;
    let amp = 1.15 * m;
    let qx = px + wx * amp;
    let qy = py + wy * amp;
    let qz = pz + wz * amp;
    // Escala vertical ajustada al disco delgado (0.42 M), sin estiramiento radial artificial.
    let qz_thin = qz / (0.42 * m);

    // 3 escalas físicas isotrópicas en x,y (M): macro 2.8, media 0.95, fina 0.28.
    let s_macro = 2.80 * m;
    let s_med = 0.95 * m;
    let s_fine = 0.28 * m;
    let macro_raw = worley3_lut(
        qx / s_macro + 1.7 + seed * 0.37,
        qy / s_macro - 2.9 - seed * 0.11,
        qz_thin + 4.3,
    );
    let med_raw = worley3_lut(
        qx / s_med - 6.1 + seed * 0.13,
        qy / s_med + 3.8,
        qz_thin - 5.4 - seed * 0.29,
    );
    let fine_raw = worley3_lut(
        qx / s_fine + 9.7 - seed * 0.19,
        qy / s_fine + 7.2,
        qz_thin - 8.6,
    );
    let base_cloud = smoothstep_f64(0.24, 0.82, 0.58 * macro_raw + 0.42 * med_raw);
    let fbm_detail = fbm3_cine(
        qx / (0.42 * m),
        qy / (0.42 * m),
        qz_thin,
        3,
    );
    let erode_detail = (0.55 * (1.0 - fine_raw) + 0.45 * fbm_detail).clamp(0.0, 1.0);
    let erode_amt = 0.48 * erode_detail;
    let denom = (1.0 - erode_amt).max(0.08);
    let puff_density = ((base_cloud - erode_amt) / denom)
        .clamp(0.0, 1.0)
        .powf(1.35);
    let gap = (1.0 - (0.58 * macro_raw + 0.42 * med_raw)).clamp(0.0, 1.0);
    let macro_puff = smoothstep_f64(0.22, 0.88, macro_raw);
    (puff_density, gap, macro_puff)
}

#[allow(clippy::too_many_arguments)]
fn eval_shared_fluid_macro(
    r_cyl: f64,
    z: f64,
    phi: f64,
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> Option<SharedFluidMacro> {
    let r_min_plunge = r_plus * 1.05;
    if r_cyl < r_min_plunge || r_cyl > r_out * 1.28 {
        return None;
    }
    let (h_core, h_cloud, h_halo) =
        disk_layer_heights(r_cyl.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, cfg.mass);
    if z.abs() > 3.0 * h_halo {
        return None;
    }

    let om = omega_kerr_exact(r_cyl.max(r_in), cfg.spin, cfg.mass);
    let ln_r = (r_cyl / r_in.max(1.0)).max(0.65).ln();
    let lt_twist = 1.0 + 0.70 * cfg.spin.abs() * (-2.0 * ln_r.max(0.0)).exp();
    let spiral_twist = 5.0 * ln_r * lt_twist;

    // Advección diferencial y torsión compartidas con tiempo envuelto en ciclo corto acotado.
    let eval_macro_phase = |t_phase: f64, cyc: f64| -> (f64, f64, f64, f64, f64, f64, f64, f64) {
        let phi_adv = phi - om * t_phase + spiral_twist;
        let r_aniso = ln_r.max(0.0) * 9.5;
        let ax_s = phi_adv.cos() * 1.45;
        let ay_s = phi_adv.sin() * 1.45;
        let az_s = (z / h_cloud) * 0.85 + cyc * 3.17;
        // Transición radial de cizalladura: interior (<12M) fuertemente azimutal/kepleriano;
        // exterior (>12M) progresivamente isotrópico en cartesianas 3D (nubes esponjosas).
        let r_iso = smoothstep_f64(10.0 * cfg.mass, 18.0 * cfg.mass, r_cyl);
        let iso_scale = 3.6 * cfg.mass;
        let iso_z_scale = 1.8 * cfg.mass;
        let ax_i = r_cyl * phi_adv.cos() / iso_scale;
        let ay_i = r_cyl * phi_adv.sin() / iso_scale;
        let az_i = z / iso_z_scale + cyc * 1.7;
        let ax = ax_s * (1.0 - r_iso) + ax_i * r_iso;
        let ay = ay_s * (1.0 - r_iso) + ay_i * r_iso;
        let az = az_s * (1.0 - r_iso) + az_i * r_iso;
        let ar = r_aniso * (1.0 - r_iso) + (r_cyl / iso_scale) * 1.6 * r_iso;

        // Domain warp 3D macro compartido con NOISE3D_TABLE 128³
        let wx = fbm3_cine(ax * 1.1 + 3.7, ay * 1.1 - 6.1, ar * 0.20 + az * 0.35, 2) - 0.5;
        let wy = fbm3_cine(ax * 1.1 - 8.4, ay * 1.1 + 4.9, ar * 0.20 - az * 0.35, 2) - 0.5;
        let wr = fbm3_cine(ax * 1.4 + 5.2, ay * 1.4 - 2.9, ar * 0.30 + az * 0.30, 2) - 0.5;
        let wz = fbm3_cine(ax * 1.3 - 4.1, ay * 1.3 + 7.3, ar * 0.24 + cyc * 1.7, 2) - 0.5;

        let qx = ax + 0.52 * wx;
        let qy = ay + 0.52 * wy;
        let qr = ar + 1.85 * wr;

        let arm_p = 0.5 + 0.5 * (2.0 * (phi - om * t_phase) + 5.2 * ln_r.max(0.0) * lt_twist + 1.4 * wr).sin();
        let arm_s = 0.5 + 0.5 * (3.0 * (phi - om * t_phase) + 8.6 * ln_r.max(0.0) * lt_twist - 1.1 * wx).sin();
        let arms = 0.62 * arm_p + 0.38 * arm_s;
        let macro_n = 0.52 * fbm3_cine(qx * 1.05, qy * 1.05, qr * 0.42 + az * 0.35, 2)
            + 0.48 * worley3_lut(qx * 0.24, qy * 0.24, qr * 0.14 + az * 0.12);
        let arms_weight = 0.45 * (1.0 - 0.75 * r_iso);
        let f_mac = (arms_weight * arms + (1.0 - arms_weight) * macro_n).clamp(0.0, 1.0);
        // Cúmulos 3D con torsión de marea moderada (los filamentos finos conservan spiral_twist).
        let phi_cloud = phi - om * t_phase + 1.45 * ln_r * lt_twist;
        let adv_x = r_cyl * phi_cloud.cos();
        let adv_y = r_cyl * phi_cloud.sin();
        let (clump_density, clump_occ, puff_macro) =
            eval_cinematic_billows(adv_x, adv_y, z, cfg.mass, cyc);
        (f_mac, qx, qy, qr, wz, clump_density, clump_occ, puff_macro)
    };

    let (f_macro, qx, qy, qr, wz, clump_density, clump_occ, puff_macro) = if cfg.num_frames <= 1 {
        let u_small = t_em.rem_euclid(CINE_T_CYCLE) / CINE_T_CYCLE;
        let t_phase = (u_small - 0.5) * CINE_SINGLE_PHASE_AMP_M;
        let cyc = (t_em / CINE_T_CYCLE).floor().rem_euclid(CINE_CYCLE_MOD);
        eval_macro_phase(t_phase, cyc)
    } else {
        let t_n = t_em / CINE_T_CYCLE;
        let u0 = t_em.rem_euclid(CINE_T_CYCLE) / CINE_T_CYCLE;
        let u1 = (u0 + 0.5).rem_euclid(1.0);
        let w0 = 1.0 - (2.0 * u0 - 1.0).abs();
        let w1 = 1.0 - w0;
        let tp0 = (u0 - 0.5) * CINE_T_CYCLE;
        let tp1 = (u1 - 0.5) * CINE_T_CYCLE;
        let c0 = t_n.floor().rem_euclid(CINE_CYCLE_MOD);
        let c1 = (t_n + 0.5).floor().rem_euclid(CINE_CYCLE_MOD);
        let a = eval_macro_phase(tp0, c0);
        let b = eval_macro_phase(tp1, c1);
        (
            w0 * a.0 + w1 * b.0,
            w0 * a.1 + w1 * b.1,
            w0 * a.2 + w1 * b.2,
            w0 * a.3 + w1 * b.3,
            w0 * a.4 + w1 * b.4,
            w0 * a.5 + w1 * b.5,
            w0 * a.6 + w1 * b.6,
            w0 * a.7 + w1 * b.7,
        )
    };

    // Borde exterior perturbado por el mismo campo fluido (extensión orgánica de los brazos)
    let r_out_local = r_out * (0.82 + 0.36 * f_macro);
    if r_cyl > r_out_local {
        return None;
    }
    let r_norm = ((r_cyl - r_in) / (r_out_local - r_in).max(1.0)).clamp(0.0, 1.0);
    let outer_fade = (1.0 - smoothstep_f64(0.45, 1.0, r_norm)).powf(1.5);
    if outer_fade <= 1e-4 {
        return None;
    }
    let plunge_factor = if r_cyl < r_in {
        smoothstep_f64(r_min_plunge, r_in, r_cyl).powi(2) * 0.35
    } else {
        1.0
    };
    let z_mid = h_cloud * 0.28 * wz;
    let z_rel = z - z_mid;

    Some(SharedFluidMacro {
        f_macro,
        outer_fade,
        r_norm,
        plunge_factor,
        z_rel,
        qx,
        qy,
        qr,
        h_core,
        h_cloud,
        h_halo,
        clump_density,
        clump_occ,
        puff_macro,
    })
}

/// Densidad coarse de los cúmulos billow (macro/medio/fino) para la marcha de 6 pasos de
/// auto-sombreado direccional hacia el anillo caliente interior.
#[allow(clippy::too_many_arguments)]
fn sample_cinematic_density_coarse(
    r_cyl: f64,
    z: f64,
    phi: f64,
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> f64 {
    let Some(m) = eval_shared_fluid_macro(r_cyl, z, phi, t_em, r_plus, r_in, r_out, cfg) else {
        return 0.0;
    };
    let r_turb = smoothstep_f64(r_in + 1.0 * cfg.mass, r_in + 14.0 * cfg.mass, r_cyl);
    let outer_env = (1.0 - smoothstep_f64(0.40, 1.0, m.r_norm)).powf(1.85);
    let edge_thin = 0.28 + 0.72 * m.outer_fade;
    let h_cloud_local = m.h_cloud
        * (1.0 + r_turb * ((0.80 + 0.38 * m.puff_macro) - 1.0))
        * edge_thin;
    let z_cloud_rel = m.z_rel - m.h_cloud * 0.30 * (m.puff_macro - 0.5) * r_turb;
    let v_core = (-0.5 * (m.z_rel / (0.88 * m.h_core)).powi(2)).exp();
    let z_norm_c = z_cloud_rel.abs() / (h_cloud_local * 1.45).max(1e-4);
    let v_cloud = (1.0 - smoothstep_f64(0.16, 1.0, z_norm_c)).powf(1.35);
    let turb_blend = 0.45 + 0.55 * r_turb;
    let cloud_density_raw = (m.clump_density * turb_blend).clamp(0.0, 1.0);
    let cloud_density = (cloud_density_raw * outer_env.powf(0.45)).clamp(0.0, 1.0);
    let cloud_local = (cloud_density * v_cloud).clamp(0.0, 1.0);
    let cloud_body = 2.15 * cloud_local.powf(1.15);
    let cloud_knot = 5.5
        * cloud_local.powf(1.35)
        * smoothstep_f64(0.55, 0.72, m.f_macro);
    let cloud_s = cloud_body + cloud_knot;
    let core_s = 1.50 * v_core * ((m.f_macro - 0.24) / 0.76).clamp(0.0, 1.0);
    let mut sigma = cfg.gas_opacity * outer_env * m.plunge_factor * (core_s + cloud_s);
    if m.f_macro <= 0.55 {
        sigma = sigma.min(2.40);
    }
    sigma
}

#[derive(Clone, Copy, Default)]
struct CinematicLayerSample {
    /// Campo maestro compartido `f_macro ∈ [0, 1]` (coherencia espacial entre estratos).
    #[cfg_attr(not(test), allow(dead_code))]
    f_macro: f64,
    /// Densidad fina normalizada de nubes/crestas `[0, 1]` (para derivada direccional).
    cloud_density: f64,
    /// Factor de oclusión de grietas (*crevice AO*, `[0, 1]`) derivado gratis de la erosión Nubis.
    detail_occ: f64,
    /// Auto-emisión térmica concentrada en el núcleo caliente y espinas filamentosas.
    emit_core: f64,
    t_core_k: f64,
    /// Peso de luz iluminada/sombreada sobre nubes densas y crestas más frías.
    lit_weight: f64,
    t_cloud_k: f64,
    /// Emisión tenue del halo exterior.
    emit_halo: f64,
    t_halo_k: f64,
    /// Extinción estratificada total (`0.0` en vacío exterior, piso continuo en núcleo ecuatorial, `2.8..4.5` en nudos).
    sigma_t: f64,
}

/// Fluido único coherente estratificado para `Prerenderizado → Cinematográfico`:
/// - Piso continuo de plasma denso en el núcleo ecuatorial (`H_core`, `r_in..r_in+10 M`) para que
///   los arcos lenseados superior e inferior nunca desaparezcan ni queden transparentes en ningún azimut.
/// - Erosión multi-escala tipo Nubis (`eval_cinematic_detail`) en nubes, crestas y lóbulos exteriores.
#[allow(clippy::too_many_arguments)]
fn sample_cinematic_layers(
    r_cyl: f64,
    z: f64,
    phi: f64,
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> CinematicLayerSample {
    let zero = CinematicLayerSample::default();
    let Some(m) = eval_shared_fluid_macro(r_cyl, z, phi, t_em, r_plus, r_in, r_out, cfg) else {
        return zero;
    };

    let f_nt = cinematic_nt_profile(r_cyl.max(r_in * 1.001), r_in) * m.plunge_factor;
    let t_nt_k = (cfg.disk_temp_peak_k * f_nt.powf(0.25)).clamp(500.0, 50_000.0);

    // Variante limpia para `Planck científico` (0) o `Falso color EHT` (2)
    if cfg.gas_style != 1 {
        let v_core = (-0.5 * (m.z_rel / m.h_core).powi(2)).exp();
        let v_halo = (-0.5 * (m.z_rel / m.h_halo).powi(2)).exp() * 0.08;
        let sigma_t = cfg.gas_opacity * 1.85 * v_core * m.outer_fade * m.plunge_factor;
        return CinematicLayerSample {
            f_macro: m.f_macro,
            cloud_density: 0.0,
            detail_occ: 0.0,
            emit_core: f_nt * v_core * m.outer_fade * 1.35,
            t_core_k: t_nt_k,
            lit_weight: 0.0,
            t_cloud_k: t_nt_k,
            emit_halo: f_nt * v_halo * m.outer_fade * 0.30,
            t_halo_k: (t_nt_k * 0.78).clamp(500.0, 48_000.0),
            sigma_t,
        };
    }

    // Perfil térmico continuo de todo el disco (sin corte radial en 11 M).
    let t_mid_k = (cfg.disk_temp_peak_k * f_nt.powf(0.25)).clamp(1200.0, 45_000.0);
    let r_turb = smoothstep_f64(r_in + 1.0 * cfg.mass, r_in + 14.0 * cfg.mass, r_cyl);
    let outer_env = (1.0 - smoothstep_f64(0.40, 1.0, m.r_norm)).powf(1.85);

    // Altura local abultada por macro-cúmulos billow (más turbulencia/grumos hacia afuera).
    let edge_thin = 0.28 + 0.72 * m.outer_fade;
    let height_bulge = 1.0 + r_turb * ((0.80 + 0.38 * m.puff_macro) - 1.0);
    let z_cloud_rel = m.z_rel - m.h_cloud * 0.30 * (m.puff_macro - 0.5) * r_turb;
    let h_cloud_local = m.h_cloud * height_bulge * edge_thin;
    let z_halo_rel = m.z_rel - m.h_halo * 0.18 * (m.puff_macro - 0.5) * r_turb;
    let h_halo_local = m.h_halo
        * (1.0 + r_turb * ((0.80 + 0.38 * m.puff_macro) - 1.0))
        * edge_thin;
    let v_halo = (-0.5 * (z_halo_rel / h_halo_local.max(1e-4)).powi(2)).exp();
    let v_core = (-0.5 * (m.z_rel / (0.88 * m.h_core)).powi(2)).exp();
    let z_norm = z_cloud_rel.abs() / (h_cloud_local * 1.45).max(1e-4);
    let v_cloud = (1.0 - smoothstep_f64(0.16, 1.0, z_norm)).powf(1.35);

    // Piso suave del plano medio interior (sin borde circular visible).
    let inner_weight = 1.0 - r_turb;
    let core_floor = v_core * 0.22 * inner_weight * m.plunge_factor;

    // Turbulencia continua desde r_in hasta r_out con anisotropía de cizalladura suave.
    let turb_blend = 0.45 + 0.55 * r_turb;
    let cloud_density_raw = (m.clump_density * turb_blend).clamp(0.0, 1.0);
    let cloud_density = (cloud_density_raw * outer_env.powf(0.45)).clamp(0.0, 1.0);
    let detail_occ = (0.62 * m.clump_occ + 0.38 * (1.0 - m.clump_density)).clamp(0.0, 1.0);
    if core_floor < 0.010 && cloud_density < 0.020 {
        return zero;
    }

    // Estrato filamentoso MRI/turbulento continuo.
    let z_cu = m.z_rel / m.h_core;
    let ridge_fine = ridged_fbm3_cine(m.qx * 1.35, m.qy * 1.35, m.qr * 1.15 + z_cu * 0.45, 5);
    let ridge_micro = ridged_fbm3_cine(m.qx * 3.1 + 4.7, m.qy * 3.1 - 3.3, m.qr * 2.6 + z_cu * 0.75, 2);
    let ridge_tot = (0.68 * ridge_fine + 0.32 * ridge_micro).clamp(0.0, 1.0);
    let core_arm =
        (0.42 + 0.18 * inner_weight + 0.40 * smoothstep_f64(0.36, 0.80, m.f_macro))
            .clamp(0.0, 1.0);
    let strand = smoothstep_f64(0.24, 0.90, 0.74 * ridge_tot + 0.26 * core_arm);
    let fil_emit = 0.06 * inner_weight + 4.20 * strand.powf(3.2);

    let sigma_halo = 0.03 * v_halo * (0.35 + 0.65 * m.clump_density) * (0.40 + 0.60 * r_turb);
    let sigma_core = (1.65 * v_core * core_arm * (0.60 + 0.40 * strand) + 1.50 * core_floor)
        .clamp(0.0, 3.2);

    // Cuerpo nuboso opaco + nudos súper-densos en brazos altos, con disolución orgánica exterior.
    let cloud_local = (cloud_density * v_cloud).clamp(0.0, 1.0);
    let sigma_cloud_body = 2.15 * cloud_local.powf(1.15);
    let sigma_cloud_knot = 5.5
        * cloud_local.powf(1.35)
        * smoothstep_f64(0.55, 0.72, m.f_macro);
    let sigma_cloud = sigma_cloud_body + sigma_cloud_knot;

    let op_scale = (cfg.gas_opacity / 0.70).clamp(0.05, 4.5);
    let mut sigma_t = op_scale
        * outer_env
        * m.plunge_factor
        * (sigma_halo + sigma_core + sigma_cloud);
    // Invariante de coherencia: picos > 2.50 solo en brazos altos f_macro > 0.55.
    if m.f_macro <= 0.55 {
        sigma_t = sigma_t.min(2.40);
    }

    // Estratificación térmica vertical: T decrece con |z|/H y con la sobredensidad turbulenta.
    let cool_z = 1.0
        - 0.42
            * smoothstep_f64(
                0.15,
                1.15,
                m.z_rel.abs() / h_cloud_local.max(1e-4),
            );
    let cool_clump = 1.0 - 0.36 * cloud_density;
    let t_local_k = (t_mid_k * cool_z * cool_clump).clamp(1100.0, 40_000.0);

    // Emisión térmica continua en todo el radio (plano medio caliente, capas altas frías).
    let plane_gate = (-0.5 * (m.z_rel / (0.72 * m.h_core)).powi(2)).exp();
    let crevice_gap = smoothstep_f64(0.25, 0.85, m.clump_occ);
    let deep_crevice = plane_gate * (0.35 + 0.65 * crevice_gap);
    let cloud_suppress = (1.0 - 0.55 * cloud_density).clamp(0.25, 1.0);
    let core_emit_local = (0.16 * core_floor
        + 1.25 * core_arm * fil_emit * cloud_suppress
        + 0.55 * deep_crevice * core_arm)
        * 1.65;
    let thermal_mod = (cool_z * cool_clump).clamp(0.08, 1.0);
    let emit_core = f_nt * v_core * outer_env * core_emit_local * thermal_mod.powi(4);
    let t_core_k = t_local_k;

    // Dispersión iluminada acoplada a la opacidad y atenuada continuamente con f_nt y enfriamiento.
    let dust_albedo = 0.85 * (-1.65 * cloud_density).exp() + 0.06;
    let cool_surface = (0.45 + 0.55 * (cool_z * cool_clump)).clamp(0.25, 1.0);
    let lit_weight = f_nt * outer_env * cool_surface
        * (0.14 * v_core * core_arm
            + dust_albedo * (sigma_cloud / op_scale.max(0.1)).powf(0.65));
    let t_cloud_k = (5000.0 * (0.92 + 0.16 * (1.0 - cloud_density))).clamp(4600.0, 5400.0);
    let emit_halo = 0.0_f64;
    let t_halo_k = 4600.0_f64;

    CinematicLayerSample {
        f_macro: m.f_macro,
        cloud_density,
        detail_occ,
        emit_core,
        t_core_k,
        lit_weight,
        t_cloud_k,
        emit_halo,
        t_halo_k,
        sigma_t,
    }
}

#[inline]
fn henyey_greenstein_phase(cos_theta: f64, g: f64) -> f64 {
    let g2 = g * g;
    let denom = (1.0 + g2 - 2.0 * g * cos_theta).max(1e-6);
    (1.0 - g2) / (4.0 * PI * denom * denom.sqrt())
}

/// Función de fase Henyey–Greenstein de doble lóbulo (`0.72 * hg(g) + 0.28 * hg(-0.30 * g)`).
#[inline]
fn henyey_greenstein_dual(cos_theta: f64, g_fwd: f64) -> f64 {
    let gf = g_fwd.clamp(0.05, 0.88);
    0.72 * henyey_greenstein_phase(cos_theta, gf)
        + 0.28 * henyey_greenstein_phase(cos_theta, -0.30 * gf)
}

/// Auto-sombreado direccional multi-cúmulo (6 pasos progresivos `0.10..2.50 M`) hacia el anillo
/// caliente interior `(r_peak, 0)`. Transmisión Beer–Lambert de doble octava
/// `T_light = 0.72 exp(-tau) + 0.28 exp(-0.22 tau)` multiplicada por un término *powder* suave
/// `0.35 + 0.65 (1 - exp(-1.8 tau_local))` para conservar bordes iluminados sin apagar interiores.
#[allow(clippy::too_many_arguments)]
fn eval_cinematic_shadow_4step(
    sp: [f64; 3],
    ray_dir: [f64; 3],
    r_cyl: f64,
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> (f64, f64, [f64; 3], [f64; 3]) {
    let r_peak = (49.0 / 36.0) * r_in;
    let inv_r = 1.0 / r_cyl.max(1e-6);
    let h_core_target =
        disk_layer_heights(r_peak.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, cfg.mass).0;
    let target_z = if sp[2].abs() < 1e-4 {
        0.0
    } else {
        sp[2].signum() * h_core_target * 1.6
    };
    let target = [sp[0] * inv_r * r_peak, sp[1] * inv_r * r_peak, target_z];
    let dx = target[0] - sp[0];
    let dy = target[1] - sp[1];
    let dz = target[2] - sp[2];
    let dist_to_core = (dx * dx + dy * dy + dz * dz).sqrt().max(1e-4);
    let l_dir = [dx / dist_to_core, dy / dist_to_core, dz / dist_to_core];

    const SHADOW_STEPS: [f64; 6] = [0.10, 0.28, 0.62, 1.20, 2.05, 3.10];
    let mut tau_light = 0.0_f64;
    let mut prev_d = 0.0_f64;
    for &d_nom in &SHADOW_STEPS {
        let d = d_nom * cfg.mass;
        if d > dist_to_core {
            break;
        }
        let step_w = d - prev_d;
        prev_d = d;
        let sx = sp[0] + l_dir[0] * d;
        let sy = sp[1] + l_dir[1] * d;
        let sz = sp[2] + l_dir[2] * d;
        let sr = (sx * sx + sy * sy).sqrt();
        let sphi = sy.atan2(sx);
        tau_light +=
            sample_cinematic_density_coarse(sr, sz, sphi, t_em, r_plus, r_in, r_out, cfg) * step_w;
    }

    // Profundidad óptica local para el término powder suave.
    let phi_local = sp[1].atan2(sp[0]);
    let local_sigma =
        sample_cinematic_density_coarse(r_cyl, sp[2], phi_local, t_em, r_plus, r_in, r_out, cfg);
    let tau_local = local_sigma * 0.55 * cfg.mass;
    let powder = (0.35 + 0.65 * (1.0 - (-1.8 * tau_local).exp())).clamp(0.0, 1.0);

    let cos_theta = (ray_dir[0] * l_dir[0] + ray_dir[1] * l_dir[1] + ray_dir[2] * l_dir[2])
        .clamp(-1.0, 1.0);
    let g_fwd = cfg.hg_anisotropy.clamp(0.05, 0.85);
    let core_irrad =
        1.0 / (1.0 + 0.045 * (dist_to_core / r_in.max(2.0)).powi(2));

    // Transmisión espectral cromática por polvo astrofísico (EXT_RGB):
    // octava directa dominante + fuga multi-scattering cálida muy contenida.
    let tau_eff = tau_light * 0.55;
    let t_rgb = if cfg.path_bounces == 0 {
        [
            0.94 * (-tau_eff * CINE_EXT_RGB[0]).exp()
                + 0.06 * (-0.28 * tau_eff * CINE_EXT_RGB[0]).exp(),
            0.94 * (-tau_eff * CINE_EXT_RGB[1]).exp()
                + 0.06 * (-0.28 * tau_eff * CINE_EXT_RGB[1]).exp(),
            0.94 * (-tau_eff * CINE_EXT_RGB[2]).exp()
                + 0.06 * (-0.28 * tau_eff * CINE_EXT_RGB[2]).exp(),
        ]
    } else {
        // Sin 2ª octava falsa: la iluminación indirecta vendrá 100% de rebotes reales.
        [
            (-tau_eff * CINE_EXT_RGB[0]).exp(),
            (-tau_eff * CINE_EXT_RGB[1]).exp(),
            (-tau_eff * CINE_EXT_RGB[2]).exp(),
        ]
    };
    let shadow_t0 =
        (0.2126 * t_rgb[0] + 0.7152 * t_rgb[1] + 0.0722 * t_rgb[2]).clamp(0.0, 1.0);
    let p_dual = (henyey_greenstein_dual(cos_theta, g_fwd) * 4.0 * PI).clamp(0.15, 4.0);
    let scatter_phase = p_dual * powder;

    let albedo_scale = 0.45 + 0.95 * cfg.scatter_albedo.clamp(0.0, 0.90);
    (shadow_t0, scatter_phase * core_irrad * albedo_scale, l_dir, t_rgb)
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

/// Dispersión múltiple volumétrica real (`path_bounces > 0`) dentro del disco delgado de
/// `Cinematográfico`: free-flight ray-marching con objetivo óptico, dispersión HG, emisión
/// directa + NEE hacia el anillo caliente y throughput cromático cálido por polvo.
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
    let albedo = cfg.scatter_albedo.clamp(0.0, 0.90);
    let dust_tint = [1.0_f64, 0.76, 0.48];
    let eff_alb = (0.35 + 0.55 * albedo).clamp(0.25, 0.88);
    let mut acc = [0.0_f64; 3];
    let mut throughput = [1.0_f64; 3];
    let mut pos = start_pos;
    let mut dir = start_dir;

    for b in 0..max_bounces {
        dir = sample_hg_direction(
            dir,
            cfg.hg_anisotropy * 0.85,
            rng.next_f64(),
            rng.next_f64(),
        );
        let tau_target = -rng.next_f64().clamp(1e-6, 0.999_999).ln();
        let mut tau_acc = 0.0_f64;
        let mut hit = false;
        let mut hit_pos = pos;
        let mut hit_cyl = 0.0_f64;
        let mut hit_lay = CinematicLayerSample::default();

        // Free-flight ray-marching (hasta 8 pasos adaptativos 0.18..0.55 M).
        for _ in 0..8 {
            let r_cur = (pos[0] * pos[0] + pos[1] * pos[1]).sqrt();
            let (_, _, h_halo_cur) = disk_layer_heights(
                r_cur.max(r_in),
                r_in,
                r_out,
                cfg.disk_aspect_h_r,
                cfg.mass,
            );
            let zr = pos[2].abs() / h_halo_cur.max(1e-4);
            let ds_b = (0.18 + 0.37 * (zr / 2.0).clamp(0.0, 1.0)) * cfg.mass;
            pos[0] += dir[0] * ds_b;
            pos[1] += dir[1] * ds_b;
            pos[2] += dir[2] * ds_b;
            let r_cyl = (pos[0] * pos[0] + pos[1] * pos[1]).sqrt();
            if r_cyl < r_plus * 1.05 || r_cyl > r_out * 1.25 {
                break;
            }
            let (_, _, h_halo_new) = disk_layer_heights(
                r_cyl.max(r_in),
                r_in,
                r_out,
                cfg.disk_aspect_h_r,
                cfg.mass,
            );
            if pos[2].abs() > 2.5 * h_halo_new {
                break;
            }
            let phi = pos[1].atan2(pos[0]);
            let sigma_coarse = sample_cinematic_density_coarse(
                r_cyl, pos[2], phi, t_em, r_plus, r_in, r_out, cfg,
            );
            if sigma_coarse > 1e-5 {
                tau_acc += sigma_coarse * ds_b;
                if tau_acc >= tau_target {
                    hit = true;
                    hit_pos = pos;
                    hit_cyl = r_cyl;
                    hit_lay = sample_cinematic_layers(
                        r_cyl, pos[2], phi, t_em, r_plus, r_in, r_out, cfg,
                    );
                    break;
                }
            }
        }
        if !hit {
            break;
        }

        // Emisión directa del plasma en el vértice de colisión.
        if hit_lay.emit_core > 1e-4 {
            let em_rgb = planck_lut_rgb(hit_lay.t_core_k);
            for c in 0..3 {
                acc[c] += throughput[c] * em_rgb[c] * hit_lay.emit_core * cfg.disk_gain;
            }
        }
        // Next-Event Estimation hacia el anillo caliente.
        if hit_lay.lit_weight > 1e-5 && hit_lay.sigma_t > 1e-4 {
            let (_st_nee, oz_nee, l_dir_nee, t_rgb_nee) = eval_cinematic_shadow_4step(
                hit_pos, dir, hit_cyl, t_em, r_plus, r_in, r_out, cfg,
            );
            let _ = l_dir_nee;
            let p_nee = planck_lut_rgb(4700.0);
            for c in 0..3 {
                acc[c] += throughput[c]
                    * p_nee[c]
                    * hit_lay.lit_weight
                    * t_rgb_nee[c]
                    * oz_nee
                    * cfg.disk_gain
                    * 1.65;
            }
        }

        // Throughput espectral cálido (subsurface scattering cobrizo/ámbar por polvo).
        for c in 0..3 {
            throughput[c] *= eff_alb * dust_tint[c];
        }
        pos = hit_pos;
        if b >= 2 {
            let p_survive = throughput[0]
                .max(throughput[1])
                .max(throughput[2])
                .clamp(0.15, 0.85);
            if rng.next_f64() > p_survive {
                break;
            }
            for t in &mut throughput {
                *t /= p_survive;
            }
        }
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
    let mut trans_rgb = [1.0_f64; 3];
    let mut indirect_launches = 0u32;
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
            let r_min_seg = y_prev[1].min(y[1]);
            let r_max_seg = y_prev[1].max(y[1]);
            let r_mid = 0.5 * (y_prev[1] + y[1]);
            let z_prev = y_prev[1] * y_prev[2].cos();
            let z_curr = y[1] * y[2].cos();
            let (h_core_env, _h_cloud_env, h_halo_env) =
                disk_layer_heights(r_mid.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, m);
            let slab_z = 3.0 * h_halo_env;
            let crossed_eq = z_prev * z_curr <= 0.0;
            let z_min_abs = z_prev.abs().min(z_curr.abs());
            // Cruce ecuatorial garantizado incluso en pasos largos/empinados alrededor del horizonte
            let in_env = (crossed_eq || z_min_abs < slab_z)
                && r_max_seg >= r_plus * 1.04
                && r_min_seg <= r_out * 1.30;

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
                    // Recortar el segmento al tramo exacto dentro de ±3.0 * H_halo
                    let (t_enter, t_exit) = if seg[2].abs() > 1e-7 {
                        let ta = (-slab_z - p0[2]) / seg[2];
                        let tb = (slab_z - p0[2]) / seg[2];
                        let f0 = ta.min(tb).clamp(0.0, 1.0);
                        let f1 = ta.max(tb).clamp(0.0, 1.0);
                        (f0 * seg_len, f1 * seg_len)
                    } else {
                        (0.0, seg_len)
                    };

                    if t_exit > t_enter + 1e-6 {
                        let span = t_exit - t_enter;
                        let init_jit = rng.next_f64() * (0.042 * m).min(span);
                        let mut t_walk = t_enter + init_jit;

                        while t_walk < t_exit && trans > 1e-3 {
                            let frac = (t_walk / seg_len).clamp(0.0, 1.0);
                            let sp = [
                                p0[0] + frac * seg[0],
                                p0[1] + frac * seg[1],
                                p0[2] + frac * seg[2],
                            ];
                            let sr_cyl = (sp[0] * sp[0] + sp[1] * sp[1]).sqrt();
                            let sphi = sp[1].atan2(sp[0]);
                            let t_flight = (y_prev[0] + frac * (y[0] - y_prev[0])).abs();
                            let t_em = t_sim_m - t_flight;
                            let r_dot = y_prev[4] + frac * (y[4] - y_prev[4]);

                            let lay = sample_cinematic_layers(
                                sr_cyl, sp[2], sphi, t_em, r_plus, r_in, r_out, cfg,
                            );
                            let emit_tot = lay.emit_core + lay.lit_weight + lay.emit_halo;

                            // Paso adaptativo superficial:
                            // - Empty-space skipping largo en vacío (acotado cerca de z=0 para no saltar el núcleo)
                            // - Paso fino (0.036..0.046 M) en la piel visible (trans > 0.25)
                            // - Paso mayor (0.11..0.14 M) en el interior profundo (trans <= 0.25)
                            if lay.sigma_t <= 1e-5 && emit_tot <= 1e-5 {
                                let ds_skip = if sp[2].abs() < 2.5 * h_core_env {
                                    0.10 * m
                                } else {
                                    0.36 * m
                                };
                                t_walk += ds_skip;
                                continue;
                            }
                            let ds_nom = if trans > 0.25 {
                                if sr_cyl < r_in + 10.0 * m {
                                    0.038 * m
                                } else {
                                    0.048 * m
                                }
                            } else {
                                0.12 * m
                            };
                            let ds = ds_nom.min(t_exit - t_walk).max(1e-4);
                            t_walk += ds;

                            // Factor g covariante completo de Kerr (sin atenuación Doppler, incluyendo k_r u^r)
                            let lambda = c.lz / c.e;
                            let g = covariant_disk_g_kerr(
                                sr_cyl.max(r_plus * 1.04),
                                a_star,
                                m,
                                lambda,
                                r_dot,
                            )
                            .unwrap_or(0.5)
                            .clamp(0.03, 5.0);
                            let g4 = g * g * g * g;

                            // Auto-sombreado espectral 6 pasos + micro-sombreado direccional (eps=0.035 M)
                            let (lit_mod, t_rgb_light, crevice_warm) =
                                if lay.sigma_t > 0.05 && lay.lit_weight > 1e-5 {
                                    let (_st0, oz_lit, l_dir, t_rgb) =
                                        eval_cinematic_shadow_4step(
                                            sp, ray_dir, sr_cyl, t_em, r_plus, r_in, r_out, cfg,
                                        );
                                    let micro_mod = if lay.sigma_t > 0.15 && trans > 0.08 {
                                        let eps = 0.035 * m;
                                        let sp_e = [
                                            sp[0] + l_dir[0] * eps,
                                            sp[1] + l_dir[1] * eps,
                                            sp[2] + l_dir[2] * eps,
                                        ];
                                        let r_e = (sp_e[0] * sp_e[0] + sp_e[1] * sp_e[1]).sqrt();
                                        let phi_e = sp_e[1].atan2(sp_e[0]);
                                        let lay_e = sample_cinematic_layers(
                                            r_e, sp_e[2], phi_e, t_em, r_plus, r_in, r_out, cfg,
                                        );
                                        let deriv = ((lay_e.cloud_density - lay.cloud_density)
                                            / eps)
                                            .clamp(-0.6, 1.6);
                                        let micro_shade =
                                            (1.0 - 1.15 * deriv).clamp(0.08, 1.45);
                                        let crevice_ao =
                                            (1.0 - 0.78 * lay.detail_occ).clamp(0.15, 1.0);
                                        micro_shade * crevice_ao
                                    } else {
                                        1.0
                                    };
                                    // Extinción cálida adicional en grietas profundas (marrón oscuro, no gris).
                                    let cw = [
                                        (-0.42 * lay.detail_occ * CINE_EXT_RGB[0]).exp(),
                                        (-0.42 * lay.detail_occ * CINE_EXT_RGB[1]).exp(),
                                        (-0.42 * lay.detail_occ * CINE_EXT_RGB[2]).exp(),
                                    ];
                                    (oz_lit * micro_mod, t_rgb, cw)
                                } else {
                                    (0.0, [1.0_f64; 3], [1.0_f64; 3])
                                };

                            let j_core = g4 * lay.emit_core * cfg.disk_gain;
                            let rim = (1.0 - lay.cloud_density).clamp(0.0, 1.0).powf(1.5)
                                * lay.cloud_density
                                * 4.0;
                            let j_lit = g4
                                * lay.lit_weight
                                * lit_mod
                                * cfg.disk_gain
                                * 2.40
                                * (1.0 + 0.85 * rim);
                            let j_halo = g4 * lay.emit_halo * cfg.disk_gain;
                            let j_tot = j_core + j_lit + j_halo;

                            let rgb_em = if cfg.gas_style == 2 {
                                apply_eht_palette(j_tot)
                            } else {
                                let mut rgb = [0.0_f64; 3];
                                if j_core > 1e-6 {
                                    let p = planck_lut_rgb((g * lay.t_core_k).clamp(300.0, 1.0e6));
                                    rgb[0] += p[0] * j_core;
                                    rgb[1] += p[1] * j_core;
                                    rgb[2] += p[2] * j_core;
                                }
                                if j_lit > 1e-6 {
                                    let p = planck_lut_rgb((g * lay.t_cloud_k).clamp(300.0, 1.0e6));
                                    rgb[0] += p[0] * j_lit * t_rgb_light[0] * crevice_warm[0];
                                    rgb[1] += p[1] * j_lit * t_rgb_light[1] * crevice_warm[1];
                                    rgb[2] += p[2] * j_lit * t_rgb_light[2] * crevice_warm[2];
                                }
                                if j_halo > 1e-6 {
                                    let p = planck_lut_rgb((g * lay.t_halo_k).clamp(300.0, 1.0e6));
                                    rgb[0] += p[0] * j_halo;
                                    rgb[1] += p[1] * j_halo;
                                    rgb[2] += p[2] * j_halo;
                                }
                                rgb
                            };

                            // Transferencia radiativa emisión + absorción (front-to-back, estable en d_tau -> 0)
                            let d_tau = (lay.sigma_t * ds).clamp(0.0, 8.0);
                            let step_trans = (-d_tau).exp();
                            let integ_ds = if d_tau > 1e-4 {
                                (1.0 - step_trans) / lay.sigma_t
                            } else {
                                ds * (1.0 - 0.5 * d_tau)
                            };
                            let w_emit = trans * integ_ds;
                            hdr[0] += trans_rgb[0] * integ_ds * rgb_em[0];
                            hdr[1] += trans_rgb[1] * integ_ds * rgb_em[1];
                            hdr[2] += trans_rgb[2] * integ_ds * rgb_em[2];

                            if cfg.path_bounces >= 1
                                && cfg.scatter_albedo > 1e-3
                                && lay.sigma_t > 0.05
                                && indirect_launches < 2
                            {
                                let p_launch = (1.0 - step_trans).clamp(0.0, 0.65);
                                if p_launch > 1e-4 && rng.next_f64() < p_launch {
                                    indirect_launches += 1;
                                    let indirect = eval_cinematic_indirect_bounces(
                                        sp, ray_dir, t_em, r_plus, r_in, r_out, cfg, rng,
                                    );
                                    let weight_base = (1.0 - step_trans)
                                        * g4.min(4.0)
                                        * (0.45 + 0.85 * cfg.scatter_albedo)
                                        / p_launch.max(0.15);
                                    hdr[0] += trans_rgb[0] * weight_base * indirect[0];
                                    hdr[1] += trans_rgb[1] * weight_base * indirect[1];
                                    hdr[2] += trans_rgb[2] * weight_base * indirect[2];
                                }
                            }

                            out.i_bol += w_emit * j_tot;
                            if out.n_crossings == 0 && (d_tau > 0.015 || j_core * ds > 0.015) {
                                out.r_hit = sr_cyl;
                                out.phi_hit = sphi.rem_euclid(TAU);
                                out.t_flight = t_flight;
                                out.g_factor = g;
                                out.t_em_k = lay.t_core_k;
                                out.t_obs_k = (g * lay.t_core_k).clamp(300.0, 1.0e6);
                            }
                            trans *= step_trans;
                            if cfg.gas_style == 1 {
                                trans_rgb[0] *= (-d_tau * CINE_DUST_TRANS_RGB[0]).exp();
                                trans_rgb[1] *= (-d_tau * CINE_DUST_TRANS_RGB[1]).exp();
                                trans_rgb[2] *= (-d_tau * CINE_DUST_TRANS_RGB[2]).exp();
                            } else {
                                trans_rgb[0] *= step_trans;
                                trans_rgb[1] *= step_trans;
                                trans_rgb[2] *= step_trans;
                            }
                        }
                    }
                    if crossed_eq && r_max_seg >= r_plus * 1.05 && r_min_seg <= r_out * 1.25 {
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
                hdr[0] += trans_rgb[0] * sky[0];
                hdr[1] += trans_rgb[1] * sky[1];
                hdr[2] += trans_rgb[2] * sky[2];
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
    let max_ev = 5.50;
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
    let threshold = 1.25_f64;
    let knee = 0.45_f64;

    // 1. Extracción de picos HDR para bloom estrecho/medio + fuente lineal para veiling flare amplio
    let mut mip = vec![[0.0_f64; 3]; n];
    for i in 0..n {
        let c = hdr[i];
        let lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]).max(0.0);
        let soft = ((lum - threshold + knee).clamp(0.0, 2.0 * knee)).powi(2) / (4.0 * knee + 1e-6);
        let contrib = (lum - threshold).max(soft) / lum.max(1e-5);
        if contrib > 0.0 {
            mip[i] = [c[0] * contrib, c[1] * contrib, c[2] * contrib];
        }
    }

    // 2. Pirámide separable multi-escala de 5 niveles (bloom estrecho/medio + veiling flare amplio)
    const K9: [f64; 9] = [
        0.0162, 0.0540, 0.1216, 0.1945, 0.2274, 0.1945, 0.1216, 0.0540, 0.0162,
    ];
    let blur_sep = |src: &[[f64; 3]], mw: usize, mh: usize| -> Vec<[f64; 3]> {
        let mut tmp = vec![[0.0_f64; 3]; mw * mh];
        let mut dst = vec![[0.0_f64; 3]; mw * mh];
        tmp.par_chunks_mut(mw).enumerate().for_each(|(y, row_out)| {
            let row_in = &src[y * mw..(y + 1) * mw];
            for (x, out) in row_out.iter_mut().enumerate() {
                let mut acc = [0.0_f64; 3];
                for (ki, &kw) in K9.iter().enumerate() {
                    let nx = (x as isize + ki as isize - 4).clamp(0, mw as isize - 1) as usize;
                    let c = row_in[nx];
                    acc[0] += c[0] * kw;
                    acc[1] += c[1] * kw;
                    acc[2] += c[2] * kw;
                }
                *out = acc;
            }
        });
        dst.par_chunks_mut(mw).enumerate().for_each(|(y, row_out)| {
            for (x, out) in row_out.iter_mut().enumerate() {
                let mut acc = [0.0_f64; 3];
                for (ki, &kw) in K9.iter().enumerate() {
                    let ny = (y as isize + ki as isize - 4).clamp(0, mh as isize - 1) as usize;
                    let c = tmp[ny * mw + x];
                    acc[0] += c[0] * kw;
                    acc[1] += c[1] * kw;
                    acc[2] += c[2] * kw;
                }
                *out = acc;
            }
        });
        dst
    };

    let downsample_2x = |src: &[[f64; 3]], sw: usize, sh: usize| -> (Vec<[f64; 3]>, usize, usize) {
        let dw = (sw / 2).max(1);
        let dh = (sh / 2).max(1);
        let mut out = vec![[0.0_f64; 3]; dw * dh];
        for y in 0..dh {
            let sy0 = (y * 2).min(sh - 1);
            let sy1 = (y * 2 + 1).min(sh - 1);
            for x in 0..dw {
                let sx0 = (x * 2).min(sw - 1);
                let sx1 = (x * 2 + 1).min(sw - 1);
                let a = src[sy0 * sw + sx0];
                let b = src[sy0 * sw + sx1];
                let c = src[sy1 * sw + sx0];
                let d = src[sy1 * sw + sx1];
                out[y * dw + x] = [
                    0.25 * (a[0] + b[0] + c[0] + d[0]),
                    0.25 * (a[1] + b[1] + c[1] + d[1]),
                    0.25 * (a[2] + b[2] + c[2] + d[2]),
                ];
            }
        }
        (out, dw, dh)
    };

    // Pesos de 5 niveles: niveles 0-2 = bloom estrecho/medio, niveles 3-4 = veiling flare óptico amplio
    const LEVEL_WEIGHTS: [f64; 5] = [0.34, 0.26, 0.18, 0.13, 0.09];
    let mut mips: Vec<(Vec<[f64; 3]>, usize, usize)> = Vec::with_capacity(5);
    let (mut cur, mut cw, mut ch) = (mip, wi, hi);
    for lvl in 0..5 {
        let blurred = blur_sep(&cur, cw, ch);
        mips.push((blurred.clone(), cw, ch));
        if lvl < 4 && cw > 4 && ch > 4 {
            let (next, nw, nh) = downsample_2x(&blurred, cw, ch);
            cur = next;
            cw = nw;
            ch = nh;
        } else {
            break;
        }
    }

    hdr.par_chunks_mut(wi).enumerate().for_each(|(y, row)| {
        let v = (y as f64 + 0.5) / (hi as f64);
        for (x, px) in row.iter_mut().enumerate() {
            let u = (x as f64 + 0.5) / (wi as f64);
            let mut acc = [0.0_f64; 3];
            for (lvl, (buf, mw, mh)) in mips.iter().enumerate() {
                let weight = LEVEL_WEIGHTS[lvl];
                let fx = (u * (*mw as f64) - 0.5).clamp(0.0, (*mw as f64) - 1.0);
                let fy = (v * (*mh as f64) - 0.5).clamp(0.0, (*mh as f64) - 1.0);
                let x0 = fx.floor() as usize;
                let y0 = fy.floor() as usize;
                let x1 = (x0 + 1).min(mw - 1);
                let y1 = (y0 + 1).min(mh - 1);
                let tx = fx - (x0 as f64);
                let ty = fy - (y0 as f64);
                let c00 = buf[y0 * mw + x0];
                let c10 = buf[y0 * mw + x1];
                let c01 = buf[y1 * mw + x0];
                let c11 = buf[y1 * mw + x1];
                for c in 0..3 {
                    let top = c00[c] + (c10[c] - c00[c]) * tx;
                    let bot = c01[c] + (c11[c] - c01[c]) * tx;
                    acc[c] += (top + (bot - top) * ty) * weight;
                }
            }
            px[0] += acc[0] * s;
            px[1] += acc[1] * s;
            px[2] += acc[2] * s;
        }
    });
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
    fn cinematic_three_layers_void_veins_and_filament_contrast() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            spin: 0.90,
            disk_in: 2.32,
            disk_out: 24.0,
            disk_aspect_h_r: 0.028,
            gas_style: 1,
            ..ExactMovieConfig::default()
        };
        let r_plus = horizon_r(cfg.spin, cfg.mass).unwrap();

        // (a) Estratificación real de densidad (vacío == 0, gas fino intermedio, picos densos > 2.5)
        // y (c) coherencia espacial con el mismo campo maestro f_macro
        let mut total = 0usize;
        let mut void_cnt = 0usize;
        let mut tenuous_cnt = 0usize;
        let mut dense_cnt = 0usize;
        let mut max_sigma = 0.0_f64;
        let mut knot_pos: Option<(f64, f64, f64)> = None;

        for ir in 0..8 {
            let r = 5.5 + (ir as f64) * 1.9;
            let (_, hc, hh) =
                disk_layer_heights(r, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);
            for iz in -4..=4 {
                let z = (iz as f64 / 4.0) * 1.5 * hh;
                for k in 0..16 {
                    let phi = (k as f64 / 16.0) * TAU;
                    let s = sample_cinematic_layers(
                        r, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
                    );
                    total += 1;
                    if s.sigma_t == 0.0 {
                        void_cnt += 1;
                    } else if s.sigma_t <= 0.50 {
                        tenuous_cnt += 1;
                    } else if s.sigma_t > 2.50 {
                        dense_cnt += 1;
                        // Coherencia espacial: todo pico denso pertenece a un brazo alto de f_macro
                        assert!(
                            s.f_macro > 0.55,
                            "pico denso desacoplado de f_macro: sigma_t={:.2}, f_macro={:.3}",
                            s.sigma_t,
                            s.f_macro
                        );
                        if s.sigma_t > max_sigma && z.abs() < hc {
                            knot_pos = Some((r, z, phi));
                        }
                    }
                    max_sigma = max_sigma.max(s.sigma_t);
                }
            }
        }
        let void_frac = void_cnt as f64 / total.max(1) as f64;
        assert!(
            void_frac >= 0.25,
            "falta vacío real en brechas entre brazos: void_frac={void_frac:.3}"
        );
        assert!(
            tenuous_cnt > 30,
            "falta estrato de gas fino intermedio: tenuous_cnt={tenuous_cnt}"
        );
        assert!(
            dense_cnt > 5 && max_sigma > 2.5,
            "faltan picos densos > 2.5: dense_cnt={dense_cnt}, max_sigma={max_sigma:.3}"
        );

        // (b) Auto-sombreado direccional atenúa de forma medible detrás de un nudo denso
        let (kr, kz, kphi) = knot_pos.expect("debe existir al menos un nudo denso en el volumen");
        let behind_r = kr + 1.1;
        let sp_behind = [behind_r * kphi.cos(), behind_r * kphi.sin(), kz];
        let ray_dir = [-kphi.cos(), -kphi.sin(), 0.0];
        let (shadow_t, _, _, _) = eval_cinematic_shadow_4step(
            sp_behind,
            ray_dir,
            behind_r,
            0.0,
            r_plus,
            cfg.disk_in,
            cfg.disk_out,
            &cfg,
        );
        assert!(
            shadow_t < 0.75,
            "auto-sombreado direccional insuficiente detrás de nudo denso (r={kr:.2}): shadow_t={shadow_t:.3}"
        );

        // (c2) Contraste filamentoso en núcleo + asimetría 3D en z
        let r_test = 6.0;
        let (_, h_cloud, _) =
            disk_layer_heights(r_test, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);
        let mut min_core = f64::INFINITY;
        let mut max_core = 0.0_f64;
        let mut max_z_asym = 0.0_f64;
        for k in 0..32 {
            let phi = (k as f64 / 32.0) * TAU;
            let sc = sample_cinematic_layers(
                r_test, 0.0, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
            );
            min_core = min_core.min(sc.emit_core);
            max_core = max_core.max(sc.emit_core);

            let sp = sample_cinematic_layers(
                r_test,
                0.7 * h_cloud,
                phi,
                0.0,
                r_plus,
                cfg.disk_in,
                cfg.disk_out,
                &cfg,
            );
            let sm = sample_cinematic_layers(
                r_test,
                -0.7 * h_cloud,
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
            max_core > min_core * 5.0 && max_core > 0.05,
            "contraste filamentoso insuficiente en núcleo: min={min_core:.4}, max={max_core:.4}"
        );
        assert!(
            max_z_asym > 1e-2,
            "falta variación 3D en z: max_z_asym={max_z_asym:.5}"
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
    fn cinematic_full_doppler_beaming_and_spectral_shift() {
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

        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            width: 128,
            height: 72,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 84.0_f64.to_radians(),
            num_frames: 1,
            spp: 1,
            rtol: 1e-6,
            max_steps: 2_000,
            include_sky: false,
            gas_style: 1,
            ..ExactMovieConfig::default()
        };
        let frame = render_exact_frame(0, 0.0, 0.0, &cfg);
        assert!(frame.shadow_fraction() > 0.005 && frame.shadow_fraction() < 0.08);

        let cx = (cfg.width as usize) / 2;
        let wing_margin = (cfg.width as usize) / 10;
        let mut left_peak = 0.0_f64;
        let mut right_peak = 0.0_f64;
        let mut left_r = 0.0_f64;
        let mut left_b = 0.0_f64;
        let mut right_r = 0.0_f64;
        let mut right_b = 0.0_f64;

        for y in 0..cfg.height as usize {
            for x in 0..cfg.width as usize {
                let p = frame.pixels[y * cfg.width as usize + x];
                assert!(
                    p.hdr_rgb.iter().all(|v| v.is_finite() && *v >= 0.0),
                    "NaN/Inf o negativo en Cinematográfico: {:?}",
                    p.hdr_rgb
                );
                let lum = 0.2126 * p.hdr_rgb[0] + 0.7152 * p.hdr_rgb[1] + 0.0722 * p.hdr_rgb[2];
                if x + wing_margin < cx {
                    left_peak = left_peak.max(lum);
                    left_r += p.hdr_rgb[0];
                    left_b += p.hdr_rgb[2];
                } else if x > cx + wing_margin {
                    right_peak = right_peak.max(lum);
                    right_r += p.hdr_rgb[0];
                    right_b += p.hdr_rgb[2];
                }
            }
        }
        assert!(
            left_peak > right_peak * 10.0 && right_peak > 1e-4,
            "ratio Doppler completo insuficiente en Cinematográfico: left_peak={left_peak:.4}, right_peak={right_peak:.4}"
        );
        let left_br = left_b / left_r.max(1e-6);
        let right_br = right_b / right_r.max(1e-6);
        assert!(
            left_br > right_br * 1.3,
            "desplazamiento espectral Doppler (azul/rojo) insuficiente: left_b/r={left_br:.3}, right_b/r={right_br:.3}"
        );
    }

    #[test]
    fn cinematic_path_bounces_changes_hdr_without_affecting_exact() {
        let mut c0 = ExactMovieConfig {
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
            gas_style: 1,
            path_bounces: 0,
            scatter_albedo: 0.45,
            ..ExactMovieConfig::default()
        };
        let f0 = render_exact_frame(0, 0.0, 0.0, &c0);
        c0.path_bounces = 2;
        let f2 = render_exact_frame(0, 0.0, 0.0, &c0);
        c0.path_bounces = 4;
        let f4 = render_exact_frame(0, 0.0, 0.0, &c0);

        let mut max_diff = 0.0_f64;
        let mut changed_px = 0usize;
        let mut mean_diff_4 = 0.0_f64;
        for (a, b) in f0.pixels.iter().zip(f2.pixels.iter()) {
            assert!(
                b.hdr_rgb.iter().all(|v| v.is_finite() && *v >= 0.0),
                "NaN/Inf o negativo con path_bounces=2: {:?}",
                b.hdr_rgb
            );
            let d = (a.hdr_rgb[0] - b.hdr_rgb[0]).abs()
                + (a.hdr_rgb[1] - b.hdr_rgb[1]).abs()
                + (a.hdr_rgb[2] - b.hdr_rgb[2]).abs();
            if d > 1e-4 {
                changed_px += 1;
            }
            max_diff = max_diff.max(d);
        }
        assert!(
            changed_px > 25 && max_diff > 5e-3,
            "path_bounces=2 debe producir cambios medibles en Cinematográfico: changed_px={changed_px}, max_diff={max_diff:.5}"
        );
        for (a, b) in f0.pixels.iter().zip(f4.pixels.iter()) {
            assert!(
                b.hdr_rgb.iter().all(|v| v.is_finite() && *v >= 0.0),
                "NaN/Inf o negativo con path_bounces=4: {:?}",
                b.hdr_rgb
            );
            let la = 0.2126 * a.hdr_rgb[0] + 0.7152 * a.hdr_rgb[1] + 0.0722 * a.hdr_rgb[2];
            let lb = 0.2126 * b.hdr_rgb[0] + 0.7152 * b.hdr_rgb[1] + 0.0722 * b.hdr_rgb[2];
            mean_diff_4 += (lb - la).abs();
        }
        mean_diff_4 /= f0.pixels.len().max(1) as f64;
        assert!(
            mean_diff_4 > 8e-5,
            "path_bounces=4 debe producir diferencia clara de luminancia indirecta: mean_diff={mean_diff_4:.6}"
        );

        // Opacidad real de cúmulos exteriores: transmisión media baja dentro de nubes densas.
        let r_plus_b = horizon_r(c0.spin, c0.mass).unwrap();
        let mut trans_sum = 0.0_f64;
        let mut n_clump = 0usize;
        for ir in 0..8 {
            let r = 12.0 + ir as f64 * 1.4;
            for k in 0..16 {
                let phi = k as f64 / 16.0 * TAU;
                let lay = sample_cinematic_layers(
                    r, 0.0, phi, 0.0, r_plus_b, c0.disk_in, c0.disk_out, &c0,
                );
                if lay.cloud_density > 0.10 {
                    let tau_path = lay.sigma_t * 1.20 * c0.mass;
                    trans_sum += (-tau_path).exp();
                    n_clump += 1;
                }
            }
        }
        let opaque_clumps = trans_sum / n_clump.max(1) as f64;
        assert!(
            n_clump >= 8 && opaque_clumps < 0.45,
            "cúmulos exteriores demasiado transparentes: n={n_clump}, opaque_clumps(trans_mean)={opaque_clumps:.3}"
        );

        // Verificar que Exacto no se ve afectado por path_bounces
        let mut e0 = ExactMovieConfig {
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
            path_bounces: 0,
            ..ExactMovieConfig::default()
        };
        let ef0 = render_exact_frame(0, 0.0, 0.0, &e0);
        e0.path_bounces = 2;
        let ef2 = render_exact_frame(0, 0.0, 0.0, &e0);
        for (a, b) in ef0.pixels.iter().zip(ef2.pixels.iter()) {
            assert_eq!(a.hdr_rgb, b.hdr_rgb, "Exacto no debe cambiar con path_bounces");
        }
    }

    #[test]
    fn cinematic_rear_lensed_arcs_persist_across_all_azimuths_and_albedos() {
        for &(albedo, hg) in &[(0.23_f64, 0.45_f64), (0.63_f64, 0.70_f64)] {
            let cfg = ExactMovieConfig {
                mode: PrerenderMode::Cinematic,
                width: 96,
                height: 54,
                spin: 0.33,
                cam_r0: 25.7,
                cam_theta0: (90.0 - 9.8_f64).to_radians(),
                disk_in: isco_pro(0.33, 1.0).unwrap_or(4.9),
                disk_out: 24.0,
                num_frames: 1,
                spp: 1,
                rtol: 1e-6,
                max_steps: 2_000,
                include_sky: false,
                gas_style: 1,
                scatter_albedo: albedo,
                hg_anisotropy: hg,
                path_bounces: 0,
                ..ExactMovieConfig::default()
            };
            let cx = (cfg.width as usize) / 2;
            let cy = (cfg.height as usize) / 2;
            for &az_deg in &[0.0_f64, 90.0, 180.0, 270.0] {
                let frame = render_exact_frame(0, 0.0, az_deg.to_radians(), &cfg);
                assert!(frame.pixels.iter().all(|p| p.hdr_rgb.iter().all(|v| v.is_finite())));
                // Banda central vertical encima y debajo de la sombra: arcos lenseados superior e inferior
                let mut upper_arc_peak = 0.0_f64;
                let mut lower_arc_peak = 0.0_f64;
                let mut upper_arc_lit = 0usize;
                let mut lower_arc_lit = 0usize;
                for y in 2..(cfg.height as usize - 2) {
                    for x in (cx - 6)..=(cx + 6) {
                        let p = frame.pixels[y * cfg.width as usize + x];
                        if p.captured {
                            continue;
                        }
                        let lum = 0.2126 * p.hdr_rgb[0] + 0.7152 * p.hdr_rgb[1] + 0.0722 * p.hdr_rgb[2];
                        if y < cy - 4 {
                            upper_arc_peak = upper_arc_peak.max(lum);
                            if lum > 0.03 {
                                upper_arc_lit += 1;
                            }
                        } else if y > cy + 4 {
                            lower_arc_peak = lower_arc_peak.max(lum);
                            if lum > 0.03 {
                                lower_arc_lit += 1;
                            }
                        }
                    }
                }
                assert!(
                    upper_arc_peak > 0.06 && upper_arc_lit >= 6,
                    "arco superior desaparecido en az={az_deg}° (albedo={albedo}, hg={hg}): peak={upper_arc_peak:.4}, lit={upper_arc_lit}"
                );
                assert!(
                    lower_arc_peak > 0.05 && lower_arc_lit >= 5,
                    "arco inferior desaparecido en az={az_deg}° (albedo={albedo}, hg={hg}): peak={lower_arc_peak:.4}, lit={lower_arc_lit}"
                );
            }
        }
    }

    #[test]
    fn cinematic_nubis_microdetail_and_directional_derivative_shading() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            spin: 0.90,
            disk_in: 2.32,
            disk_out: 24.0,
            gas_style: 1,
            ..ExactMovieConfig::default()
        };
        let r_plus = horizon_r(cfg.spin, cfg.mass).unwrap();

        // Variación fina a escala Δr = 0.04 M + oclusión de grietas + derivada direccional
        let mut max_fine_delta = 0.0_f64;
        let mut min_micro_mod = 1.0_f64;
        for k in 0..24 {
            let phi = (k as f64 / 24.0) * TAU;
            let r0 = 9.0;
            let (_, hc, _) =
                disk_layer_heights(r0, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);
            let z = 0.55 * hc;
            let s0 = sample_cinematic_layers(r0, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
            let s1 = sample_cinematic_layers(
                r0 + 0.04, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
            );
            max_fine_delta = max_fine_delta.max((s1.sigma_t - s0.sigma_t).abs());
            if s0.sigma_t > 0.15 {
                let deriv = ((s1.cloud_density - s0.cloud_density) / 0.04).clamp(-0.6, 1.6);
                let micro_shade = (1.0 - 0.75 * deriv).clamp(0.20, 1.0);
                let crevice_ao = (1.0 - 0.55 * s0.detail_occ).clamp(0.35, 1.0);
                min_micro_mod = min_micro_mod.min(micro_shade * crevice_ao);
            }
        }
        assert!(
            max_fine_delta > 0.02,
            "falta variación fina Nubis a escala Δr = 0.04 M: max_fine_delta={max_fine_delta:.5}"
        );
        assert!(
            min_micro_mod < 0.85,
            "micro-sombreado por derivada/crevice AO no atenúa lo suficiente: min_micro_mod={min_micro_mod:.3}"
        );
    }

    #[test]
    fn cinematic_nubis_eroded_cloud_contrast_and_outer_emission_suppression() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            spin: 0.90,
            disk_in: 2.32,
            disk_out: 24.0,
            disk_aspect_h_r: 0.028,
            gas_style: 1,
            ..ExactMovieConfig::default()
        };
        let r_plus = horizon_r(cfg.spin, cfg.mass).unwrap();

        // Núcleo interior continuo (r_ISCO..r_ISCO+8 M): piso sólido para arcos traseros 360°
        let mut inner_emit_min = f64::INFINITY;
        let mut inner_sigma_min = f64::INFINITY;
        for k in 0..7 {
            let r = cfg.disk_in + 0.8 + k as f64 * 1.05;
            for ip in 0..32 {
                let phi = ip as f64 / 32.0 * TAU;
                let s = sample_cinematic_layers(
                    r, 0.0, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
                );
                inner_emit_min = inner_emit_min.min(s.emit_core);
                inner_sigma_min = inner_sigma_min.min(s.sigma_t);
            }
        }
        assert!(
            inner_emit_min > 0.02 && inner_sigma_min > 0.5,
            "piso continuo del núcleo interior insuficiente: emit_min={inner_emit_min:.4}, sigma_min={inner_sigma_min:.4}"
        );

        // Nubes exteriores: erosión Nubis de alto contraste y sin auto-emisión exterior uniforme
        let mut outer_density = Vec::new();
        for ir in 0..10 {
            let r = 12.0 + ir as f64 * 0.9;
            let (_, hc, hh) =
                disk_layer_heights(r, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);
            for iz in -4..=4 {
                let z = iz as f64 * 0.35 * hh.max(hc);
                for k in 0..16 {
                    let phi = k as f64 / 16.0 * TAU;
                    let s = sample_cinematic_layers(
                        r, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
                    );
                    outer_density.push(s.cloud_density);
                }
            }
        }
        outer_density.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let q = |f: f64| -> f64 {
            let i = ((outer_density.len() - 1) as f64 * f).round() as usize;
            outer_density[i.min(outer_density.len() - 1)]
        };
        let p90 = q(0.90);
        let p25 = q(0.25);
        let zero_frac = outer_density.iter().filter(|&&v| v < 1.0e-3).count() as f64
            / outer_density.len().max(1) as f64;
        let max_d = *outer_density.last().unwrap_or(&0.0);
        assert!(
            p90 > 0.35 && p90 > p25 * 3.0 + 0.05,
            "contraste de crestas/valles Nubis insuficiente: p90={p90:.4}, p25={p25:.4}, max={max_d:.4}, zero_frac={zero_frac:.3}, n={}",
            outer_density.len()
        );
        assert!(
            zero_frac > 0.25,
            "faltan valles/grietas oscuras reales en nubes exteriores: zero_frac={zero_frac:.3}"
        );
        // Emisión media del plano medio continua y monótona desde el interior al exterior.
        let mean_plane_emit = |r: f64| -> f64 {
            let n = 16usize;
            let mut sum = 0.0_f64;
            for k in 0..n {
                let phi = k as f64 / n as f64 * TAU;
                let s = sample_cinematic_layers(
                    r, 0.0, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
                );
                sum += s.emit_core;
            }
            sum / n as f64
        };
        let mean_range = |r0: f64, r1: f64, steps: usize| -> f64 {
            let mut sum = 0.0_f64;
            for i in 0..steps {
                let r = r0 + (r1 - r0) * i as f64 / (steps.max(2) - 1) as f64;
                sum += mean_plane_emit(r);
            }
            sum / steps.max(1) as f64
        };
        let e_inner = mean_range(cfg.disk_in + 2.0, cfg.disk_in + 5.0, 4);
        let e_mid = mean_range(11.0, 15.0, 4);
        let e_outer = mean_range(18.0, 22.0, 4);
        assert!(
            e_inner > e_mid && e_mid > e_outer && e_outer > 0.0,
            "emisión del plano medio no decae monótonamente: inner={e_inner:.5e}, mid={e_mid:.5e}, outer={e_outer:.5e}"
        );
        let mut r_scan = cfg.disk_in + 2.0;
        let mut prev_emit = mean_plane_emit(r_scan);
        while r_scan + 2.0 <= 22.0 {
            r_scan += 2.0;
            let next_emit = mean_plane_emit(r_scan);
            let hi = prev_emit.max(next_emit).max(1e-12);
            let lo = prev_emit.min(next_emit).max(1e-12);
            assert!(
                hi / lo < 10.0,
                "salto radial brusco >10x en 2 M alrededor de r={r_scan:.1}: {prev_emit:.5e} -> {next_emit:.5e}"
            );
            prev_emit = next_emit;
        }

        // Contraste térmico y óptico entre plano medio caliente y cúmulos elevados.
        let mut mid_emit_sum = 0.0_f64;
        let mut elev_emit_sum = 0.0_f64;
        let mut mid_temp_sum = 0.0_f64;
        let mut elev_temp_sum = 0.0_f64;
        let mut n_vert = 0usize;
        for &r in &[12.0_f64, 13.5, 15.0, 16.5, 18.0] {
            let (_, hc, _) =
                disk_layer_heights(r, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);
            for k in 0..16 {
                let phi = k as f64 / 16.0 * TAU;
                let sm = sample_cinematic_layers(
                    r, 0.0, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
                );
                let se = sample_cinematic_layers(
                    r,
                    0.7 * hc,
                    phi,
                    0.0,
                    r_plus,
                    cfg.disk_in,
                    cfg.disk_out,
                    &cfg,
                );
                mid_emit_sum += sm.emit_core;
                elev_emit_sum += se.emit_core;
                mid_temp_sum += sm.t_core_k;
                elev_temp_sum += se.t_core_k;
                n_vert += 1;
            }
        }
        let nf = n_vert.max(1) as f64;
        let mid_emit_mean = mid_emit_sum / nf;
        let elev_emit_mean = elev_emit_sum / nf;
        let mid_temp_mean = mid_temp_sum / nf;
        let elev_temp_mean = elev_temp_sum / nf;
        assert!(
            mid_emit_mean > elev_emit_mean * 1.15 && mid_temp_mean > elev_temp_mean * 1.02,
            "sin contraste vertical térmico/óptico: emit_mid={mid_emit_mean:.5e}, emit_elev={elev_emit_mean:.5e}, T_mid={mid_temp_mean:.1}, T_elev={elev_temp_mean:.1}"
        );

        // Render de verificación: 0 NaN/Inf y sombra preservada en Cinematográfico
        let rcfg = ExactMovieConfig {
            width: 96,
            height: 54,
            num_frames: 1,
            spp: 1,
            max_steps: 1_800,
            include_sky: false,
            ..cfg
        };
        let frame = render_exact_frame(0, 0.0, 0.0, &rcfg);
        assert!(frame
            .pixels
            .iter()
            .all(|p| p.hdr_rgb.iter().all(|v| v.is_finite() && *v >= 0.0)));
        let shadow = frame.shadow_fraction();
        assert!(
            (0.01..0.20).contains(&shadow),
            "sombra fuera de rango en Cinematográfico: {shadow:.4}"
        );
    }

    #[test]
    fn cinematic_clumps_bounded_time_scale_invariant_and_isotropic_3d() {
        let cfg = ExactMovieConfig {
            mode: PrerenderMode::Cinematic,
            spin: 0.90,
            disk_in: 2.32,
            disk_out: 24.0,
            disk_aspect_h_r: 0.028,
            gas_style: 1,
            num_frames: 1,
            ..ExactMovieConfig::default()
        };
        let r_plus = horizon_r(cfg.spin, cfg.mass).unwrap();

        // (a) Invarianza de escala de textura t=0 M vs t=80 000 M (ciclo acotado, sin sobreenrollamiento)
        let mut max_rel = 0.0_f64;
        let mut fine_delta_t0 = 0.0_f64;
        let mut fine_delta_t8 = 0.0_f64;
        for ir in 0..8 {
            let r = 5.5 + ir as f64 * 1.6;
            let (_, hc, _) = disk_layer_heights(r, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);
            for iz in -2..=2 {
                let z = iz as f64 * 0.35 * hc;
                for k in 0..12 {
                    let phi = (k as f64 / 12.0) * TAU;
                    let s0 = sample_cinematic_layers(r, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
                    let s8 = sample_cinematic_layers(r, z, phi, 80_000.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
                    let denom = 1.0 + s0.sigma_t.abs();
                    max_rel = max_rel.max((s0.sigma_t - s8.sigma_t).abs() / denom);
                    let s0r = sample_cinematic_layers(r + 0.04, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
                    let s8r = sample_cinematic_layers(r + 0.04, z, phi, 80_000.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
                    fine_delta_t0 = fine_delta_t0.max((s0r.cloud_density - s0.cloud_density).abs());
                    fine_delta_t8 = fine_delta_t8.max((s8r.cloud_density - s8.cloud_density).abs());
                }
            }
        }
        assert!(max_rel < 1e-9, "la textura a t=80 000 M difiere de t=0: max_rel={max_rel:.3e}");
        assert!(
            fine_delta_t0 > 0.02 && fine_delta_t8 > 0.02,
            "el detalle fino Δr=0.04 se colapsa a t alto: t0={fine_delta_t0:.4}, t80000={fine_delta_t8:.4}"
        );
        assert!(
            (fine_delta_t8 - fine_delta_t0).abs() < 1e-9,
            "el detalle fino debe conservarse idéntico en el ciclo: t0={fine_delta_t0:.4}, t80000={fine_delta_t8:.4}"
        );

        // (b) Variación isotrópica real de grumos en Δr = 0.08 M, Δφ y Δz
        let mut max_dr = 0.0_f64;
        let mut max_dphi = 0.0_f64;
        let mut max_dz = 0.0_f64;
        let mut max_clump_var = 0.0_f64;
        for ir in 0..10 {
            let r = 5.5 + ir as f64 * 1.35;
            let (_, hc, _) = disk_layer_heights(r, cfg.disk_in, cfg.disk_out, cfg.disk_aspect_h_r, cfg.mass);
            for iz in -3..=3 {
                let z = iz as f64 * 0.28 * hc;
                for k in 0..16 {
                    let phi = (k as f64 / 16.0) * TAU;
                    let s = sample_cinematic_layers(r, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
                    let sr = sample_cinematic_layers(r + 0.08, z, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
                    let sp = sample_cinematic_layers(
                        r, z, phi + 0.08 / r, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg,
                    );
                    let sz = sample_cinematic_layers(r, z + 0.08, phi, 0.0, r_plus, cfg.disk_in, cfg.disk_out, &cfg);
                    max_dr = max_dr.max((sr.cloud_density - s.cloud_density).abs());
                    max_dphi = max_dphi.max((sp.cloud_density - s.cloud_density).abs());
                    max_dz = max_dz.max((sz.cloud_density - s.cloud_density).abs());
                    max_clump_var = max_clump_var.max((sr.sigma_t - s.sigma_t).abs());
                }
            }
        }
        assert!(
            max_dr > 0.03 && max_dphi > 0.03 && max_dz > 0.03,
            "variación isotrópica insuficiente de grumos: Δr={max_dr:.4}, Δφ={max_dphi:.4}, Δz={max_dz:.4}"
        );
        assert!(
            max_clump_var > 0.05,
            "los grumos isotrópicos no modulan la densidad óptica total: max_clump_var={max_clump_var:.4}"
        );
    }

    #[test]
    #[ignore]
    fn bench_cinematic_640x360_4spp() {
        let mut cfg = ExactMovieConfig {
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
            path_bounces: 0,
            ..ExactMovieConfig::default()
        };
        // Calentar tablas OnceLock (LUT Planck + ruido 3D 128^3 + Worley 64^3)
        let _ = planck_lut_rgb(8_500.0);
        let _ = noise3_table();
        let _ = worley3_table();
        let t0 = std::time::Instant::now();
        let f0 = render_exact_frame(0, 0.0, 0.0, &cfg);
        let dt0 = t0.elapsed();
        cfg.path_bounces = 2;
        let t2 = std::time::Instant::now();
        let f2 = render_exact_frame(0, 0.0, 0.0, &cfg);
        let dt2 = t2.elapsed();
        eprintln!(
            "BENCH Cinematográfico 640x360 4 SPP: Rebotes=0 -> {:.3} s (shadow={:.4}) | Rebotes=2 -> {:.3} s (shadow={:.4})",
            dt0.as_secs_f64(),
            f0.shadow_fraction(),
            dt2.as_secs_f64(),
            f2.shadow_fraction(),
        );
    }
}
