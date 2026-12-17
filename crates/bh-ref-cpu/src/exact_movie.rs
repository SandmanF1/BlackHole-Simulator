//! Motor 100% primeros principios en CPU (`f64` + `rayon`) para modo **Exacto**:
//! - Geodésicas nulas 3D exactas en métrica de Kerr (Boyer–Lindquist + constantes de Carter $(E, L_z, Q)$)
//!   integradas con Dormand–Prince RK45 adaptativo en `f64` (resuelve imagen directa, arco lenseado y anillos de fotones $n \ge 2$).
//! - Path-tracing volumétrico Monte Carlo (QMC R2 + función de fase Henyey–Greenstein + Next-Event Estimation
//!   con rayos de sombra + rebotes múltiples configurables `path_bounces = 1..=8`) sobre un disco 3D turbulento
//!   con materia condensada, polvo opaco retroiluminado, cizalladura diferencial Kerr y *plunging region*.
//! - Emisión exacta Novikov–Thorne + integral espectral de Planck en `f64` (sin LUT) + factor $g$ exacto de Kerr
//!   + retardo temporal de vuelo de la luz $t_{\text{em}} = t_{\text{sim}} - t_{\text{vuelo}}$ + cielo estelar lenseado + AgX `f64`.
//! - Horneo offline multi-hilo de secuencias/películas navegables con telemetría exacta por píxel para sondas científicas.

use std::f64::consts::{PI, TAU};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use bh_physics::config::RENDER_FOCAL;
use bh_physics::kerr::{a_of, disk_g_factor_kerr, horizon_r, isco_pro};
use bh_physics::kerr3d::{init_null_ray_from_tetrad, kerr3d_mino_rhs};
use bh_physics::rk45::rk45_step;
use bh_physics::spectrum::planck_band_rgb;
use rayon::prelude::*;

/// Configuración completa del path-tracer volumétrico exacto (`f64`).
#[derive(Debug, Clone)]
pub struct ExactMovieConfig {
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
    /// Barrido azimutal de cámara a lo largo de la secuencia (radianes; `2π` permite navegar 360°).
    pub cam_orbit_sweep_rad: f64,
    pub disk_enabled: bool,
    pub disk_in: f64,
    pub disk_out: f64,
    pub disk_temp_peak_k: f64,
    pub disk_gain: f64,
    /// Relación de aspecto vertical del disco `H/R` (`0.02..0.15`, default `0.065`).
    pub disk_aspect_h_r: f64,
    /// Densidad óptica / opacidad del medio (`0.2..3.0`, default `1.2`).
    pub gas_opacity: f64,
    /// Albedo de dispersión volumétrica (`0.0..0.9`, default `0.55`).
    pub scatter_albedo: f64,
    /// Anisotropía Henyey–Greenstein `g_HG ∈ [-0.5, 0.85]` (default `0.45`, dispersión hacia adelante).
    pub hg_anisotropy: f64,
    /// Número de pasos/rebotes de path-tracing volumétrico (`0` = transferencia geodésica pura, `1..=8` = experimental).
    pub path_bounces: u32,
    /// Estilo espectral del gas (`0` = Planck científico, `1` = Medio texturizado, `2` = Falso color EHT).
    pub gas_style: u8,
    /// Halación / bloom óptico físico en espacio HDR lineal antes de AgX (`0.0..=1.0`, default `0.18`).
    pub bloom_strength: f64,
    /// Matiz opcional de la Vía Láctea (`0` = Neutro J2000, `1` = Verdoso, `2` = Violáceo).
    pub sky_tint: u8,
    /// Tiempo geométrico inicial $t_0$ [M].
    pub t_start_m: f64,
    /// Tiempo geométrico final $t_1$ [M].
    pub t_end_m: f64,
    /// Número de frames a generar (`1` = snapshot único, hasta `600` o más).
    pub num_frames: usize,
    /// Muestras quasi-Monte Carlo por píxel (`1..=64`, default `4`).
    pub spp: u32,
    /// Tolerancia relativa del integrador adaptativo RK45 (`1e-6`..`1e-9`).
    pub rtol: f64,
    /// Máximo de pasos RK45 por rayo.
    pub max_steps: usize,
    /// Exposición lineal para tonemapping AgX `f64`.
    pub exposure: f64,
    /// Incluir fondo estelar y banda galáctica lenseada en `f64`.
    pub include_sky: bool,
    /// Activar denoiser AMD FFX À-Trous Wavelet guiado por AOVs `f64` (Ray Reconstruction).
    pub ffx_denoise: bool,
    /// Nitidez AMD FFX RCAS (`0.0..=1.0`, default `0.35`).
    pub ffx_rcas: f64,
}

impl Default for ExactMovieConfig {
    fn default() -> Self {
        Self {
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
            gas_style: 0,
            bloom_strength: 0.18,
            sky_tint: 0,
            t_start_m: 0.0,
            t_end_m: 200.0,
            num_frames: 24,
            spp: 4,
            rtol: 1e-6,
            max_steps: 2_400,
            exposure: 1.8,
            include_sky: true,
            ffx_denoise: false,
            ffx_rcas: 0.0,
        }
    }
}

/// Datos físicos exactos en `f64` registrados en un píxel de un snapshot offline.
#[derive(Debug, Clone, Copy, Default)]
pub struct ExactPixelData {
    pub captured: bool,
    /// Radio de Boyer–Lindquist del cruce principal con el disco (`0.0` si no cruza).
    pub r_hit: f64,
    /// Azimut de Boyer–Lindquist $\phi$ del cruce principal [rad].
    pub phi_hit: f64,
    /// Retardo coordenado de vuelo del fotón $\Delta t$ [M].
    pub t_flight: f64,
    /// Parámetro de impacto efectivo $b = \sqrt{\alpha^2 + \beta^2}$ [M].
    pub b_impact: f64,
    /// Factor exacto de corrimiento Doppler + gravitacional de Kerr $g = \nu_{\text{obs}}/\nu_{\text{em}}$.
    pub g_factor: f64,
    /// Temperatura emitida local en el marco comóvil del disco $T_{\text{em}}$ [K].
    pub t_em_k: f64,
    /// Temperatura observada $T_{\text{obs}} = g\,T_{\text{em}}$ [K].
    pub t_obs_k: f64,
    /// Intensidad bolométrica observada acumulada $I_{\text{obs}}$.
    pub i_bol: f64,
    /// Número total de pasos/cruces de medio ecuatorial (≥2 indica anillos de fotones).
    pub n_crossings: u32,
    /// Radiancia lineal HDR exacta (sin tonemapping).
    pub hdr_rgb: [f64; 3],
}

/// Un fotograma completo de una película / snapshot offline exacto (`f64`).
#[derive(Debug, Clone)]
pub struct ExactFrame {
    pub index: usize,
    pub t_sim_m: f64,
    pub cam_phi0: f64,
    pub width: u32,
    pub height: u32,
    /// Datos físicos por píxel (`width * height`, row-major).
    pub pixels: Vec<ExactPixelData>,
    /// Imagen sRGB RGBA8 con tonemapping AgX `f64` lista para presentar.
    pub rgba8: Vec<u8>,
}

impl ExactFrame {
    /// Consulta los datos físicos exactos `f64` en coordenadas normalizadas de pantalla `(u, v) ∈ [0, 1]²`.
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

    /// Exporta un mapa CSV con los datos físicos `f64` de la imagen (submuestreado cada `stride` px).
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

/// Secuencia / película offline completa horneada con path-tracing volumétrico `f64`.
#[derive(Debug, Clone)]
pub struct ExactMovieSequence {
    pub config: ExactMovieConfig,
    pub frames: Vec<ExactFrame>,
}

// --- Utilidades matemáticas y ruido 3D determinista en f64 ---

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

/// fBM tridimensional de 6 octavas para turbulencia multi-escala orgánica.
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

/// Multifractal *ridged* de 6 octavas (`(1 - |2n - 1|)²`) para hebras y filamentos estrechos de plasma.
fn ridged_fbm3_f64(x: f64, y: f64, z: f64) -> f64 {
    let mut sum = 0.0;
    let mut amp = 0.52;
    let mut freq = 1.0;
    let mut weight = 1.0;
    let mut norm = 0.0;
    for _ in 0..6 {
        let n = vnoise3_f64(x * freq, y * freq, z * freq);
        let mut r = 1.0 - (2.0 * n - 1.0).abs();
        r = r * r * weight;
        weight = (r * 1.65).clamp(0.15, 1.0);
        sum += amp * r;
        norm += amp;
        freq *= 2.08;
        amp *= 0.50;
    }
    (sum / norm).clamp(0.0, 1.0)
}

/// Generador rápido determinista PCG-like para path-tracing Monte Carlo reproducible por píxel/muestra.
#[derive(Clone, Copy)]
pub struct McRng(u64);

impl McRng {
    fn new(seed: u64) -> Self {
        let mut s = seed ^ 0x9E37_79B9_7F4A_7C15;
        s = (s ^ (s >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        s = (s ^ (s >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        Self(s ^ (s >> 31))
    }

    #[inline]
    fn next_f64(&mut self) -> f64 {
        self.0 = self.0.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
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

/// Perfil radial físico Novikov–Thorne + cola térmica extendida para que el disco exterior
/// conserve emisión infrarroja/ámbar realista (y polvo retroiluminado) hasta `r_out`.
#[inline]
fn nt_flux_profile(r: f64, r_in: f64) -> f64 {
    if r <= r_in {
        return 0.0;
    }
    let u = (r_in / r).clamp(0.0, 1.0);
    let shape_peak = (36.0_f64 / 49.0).powi(3) * (1.0 / 7.0);
    let nt = (u * u * u * (1.0 - u.sqrt())) / shape_peak;
    // Combinación física: núcleo NT exacto + caída suave r^(-2.1) en zona media-exterior irradiada
    (nt + 0.14 * u.powf(1.85)).max(0.0)
}

/// Escala vertical física `H(r)` del disco 3D que se adelgaza en ISCO y en el borde exterior `r_out`.
#[inline]
fn disk_scale_height(r: f64, r_in: f64, r_out: f64, aspect_h_r: f64, m: f64) -> f64 {
    let r_norm = ((r - r_in) / (r_out - r_in).max(1.0)).clamp(0.0, 1.0);
    let inner_taper = smoothstep_f64(0.0, 0.12, r_norm);
    let outer_taper = 1.0 - 0.72 * smoothstep_f64(0.45, 1.0, r_norm);
    let base_h = aspect_h_r * r * (0.35 + 0.65 * inner_taper) * outer_taper;
    base_h.max(0.08 * m)
}

/// Propiedades físicas locales del medio 3D en `(r, z, phi, t_em)`:
/// densidad de plasma/polvo `sigma_t` (extinción), `sigma_s` (dispersión), `emit_scale` y `t_em_k`.
#[derive(Clone, Copy)]
struct MediumSample {
    sigma_t: f64,
    sigma_s: f64,
    emit_scale: f64,
    t_em_k: f64,
}

#[allow(clippy::too_many_arguments)]
fn sample_disk_medium_f64(
    r_cyl: f64,
    z: f64,
    phi: f64,
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
) -> MediumSample {
    let r_min_plunge = r_plus * 1.06;
    if r_cyl < r_min_plunge || r_cyl > r_out * 1.28 {
        return MediumSample {
            sigma_t: 0.0,
            sigma_s: 0.0,
            emit_scale: 0.0,
            t_em_k: 0.0,
        };
    }

    let h_base = disk_scale_height(r_cyl.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, cfg.mass);
    if z.abs() > 5.2 * h_base {
        return MediumSample {
            sigma_t: 0.0,
            sigma_s: 0.0,
            emit_scale: 0.0,
            t_em_k: 0.0,
        };
    }

    // Coordenadas log-polares espirales con cizalladura diferencial Kerr y arrastre Lense–Thirring
    let om = omega_kerr_exact(r_cyl.max(r_in), cfg.spin, cfg.mass);
    let ln_r = (r_cyl / r_in.max(1.0)).max(0.65).ln();
    let lt_twist = 1.0 + 0.72 * cfg.spin.abs() * (-2.0 * ln_r.max(0.0)).exp();
    let spiral_twist = 4.8 * ln_r * lt_twist;

    // Borde exterior deshilachado en lenguas de plasma (±25% de variación en r_out_local(φ))
    let phi_edge = phi - om * t_em * 0.65;
    let edge_turb = fbm3_f64(
        phi_edge.cos() * 2.1 + 4.7,
        phi_edge.sin() * 2.1 - 3.3,
        ln_r * 1.4,
    );
    let edge_fine = vnoise3_f64(
        phi_edge.cos() * 5.4 - 8.1,
        phi_edge.sin() * 5.4 + 6.2,
        ln_r * 3.0,
    );
    let r_out_local = if cfg.gas_style == 1 {
        r_out * (0.76 + 0.48 * (0.68 * edge_turb + 0.32 * edge_fine))
    } else {
        r_out * (0.90 + 0.20 * edge_turb)
    };
    if r_cyl > r_out_local {
        return MediumSample {
            sigma_t: 0.0,
            sigma_s: 0.0,
            emit_scale: 0.0,
            t_em_k: 0.0,
        };
    }

    let r_norm = ((r_cyl - r_in) / (r_out_local - r_in).max(1.0)).clamp(0.0, 1.0);
    let outer_fade = 1.0 - smoothstep_f64(0.55, 1.0, r_norm);
    if outer_fade <= 1e-4 {
        return MediumSample {
            sigma_t: 0.0,
            sigma_s: 0.0,
            emit_scale: 0.0,
            t_em_k: 0.0,
        };
    }

    // Ondulación 3D de la superficie media y espesor local variable (adiós platillo liso)
    let warp_z = if cfg.gas_style == 1 {
        fbm3_f64(
            phi_edge.cos() * 2.4 + 1.9,
            phi_edge.sin() * 2.4 - 5.2,
            ln_r * 3.2,
        ) - 0.5
    } else {
        0.0
    };
    let turb_h = if cfg.gas_style == 1 {
        vnoise3_f64(
            phi_edge.cos() * 3.5 - 2.3,
            phi_edge.sin() * 3.5 + 7.4,
            ln_r * 4.5,
        )
    } else {
        0.5
    };
    let h_local = h_base * (0.55 + 0.90 * turb_h);
    let z_eff = z + h_base * 0.45 * warp_z;
    let vert = (-0.5 * (z_eff / h_local).powi(2)).exp();
    if vert < 1e-3 {
        return MediumSample {
            sigma_t: 0.0,
            sigma_s: 0.0,
            emit_scale: 0.0,
            t_em_k: 0.0,
        };
    }

    // Dual-phase flow map en f64 para cizalladura diferencial continua sin estiramiento infinito
    let t_cycle = 220.0;
    let t_n = t_em / t_cycle;
    let u0 = t_n.rem_euclid(1.0);
    let u1 = (t_n + 0.5).rem_euclid(1.0);
    let w0 = 1.0 - (2.0 * u0 - 1.0).abs();
    let w1 = 1.0 - w0;
    let c0 = t_n.floor();
    let c1 = (t_n + 0.5).floor();

    // Turbulencia filamentosa fuertemente anisotrópica en coordenadas espirales (alta frec. en ln_r, baja en φ)
    // con doble domain-warping orgánico para trenzar y bifurcar las hebras.
    let eval_aniso = |u_ph: f64, cyc: f64| -> (f64, f64, f64) {
        let phi_adv = phi - om * (u_ph - 0.5) * t_cycle + spiral_twist;
        // Coordenadas sin costura en φ (cos/sin) pero fuertemente estiradas en ln_r (anisotropía ~6:1)
        let r_aniso = ln_r.max(0.0) * 8.5;
        let ax = phi_adv.cos() * 1.45;
        let ay = phi_adv.sin() * 1.45;
        let az = (z_eff / h_local) * 0.95 + cyc * 3.17;

        // 1er domain-warp suave (ondulación de gran escala)
        let w1x = fbm3_f64(ax * 1.2 + 3.7, ay * 1.2 - 6.1, r_aniso * 0.25 + az * 0.4) - 0.5;
        let w1y = fbm3_f64(ax * 1.2 - 8.4, ay * 1.2 + 4.9, r_aniso * 0.25 - az * 0.4) - 0.5;
        // 2º domain-warp (trenzamiento fino de filamentos)
        let w2x = fbm3_f64((ax + 0.75 * w1x) * 2.2, (ay + 0.75 * w1y) * 2.2, r_aniso * 0.55 + az) - 0.5;
        let w2r = fbm3_f64((ax - 0.65 * w1y) * 2.0, (ay + 0.65 * w1x) * 2.0, r_aniso * 0.45 + 5.2) - 0.5;

        // Filamentos ridged multifractal con alta frecuencia radial -> decenas de hebras concéntricas trenzadas
        let qx = ax + 0.55 * w1x + 0.35 * w2x;
        let qy = ay + 0.55 * w1y - 0.35 * w2x;
        let qr = r_aniso + 1.85 * w2r;
        let ridge_main = ridged_fbm3_f64(qx * 1.15, qy * 1.15, qr * 0.85 + az * 0.35);
        let ridge_fine = ridged_fbm3_f64(qx * 2.3 + 9.1, qy * 2.3 - 4.7, qr * 1.75 + az * 0.5);
        let dust_cloud = fbm3_f64(qx * 1.6 - 7.3, qy * 1.6 + 11.2, qr * 0.65 + az * 0.6);
        (ridge_main, ridge_fine, dust_cloud)
    };

    let (rm0, rf0, d0) = eval_aniso(u0, c0);
    let (rm1, rf1, d1) = eval_aniso(u1, c1);
    let ridge_main = w0 * rm0 + w1 * rm1;
    let ridge_fine = w0 * rf0 + w1 * rf1;
    let dust_n = w0 * d0 + w1 * d1;

    // Brazos espirales de marea Kerr
    let phi_orb = phi - om * t_em;
    let arm1 = 0.5 + 0.5 * (2.0 * phi_orb + 5.4 * ln_r.max(0.0) * lt_twist).sin();
    let arm2 = 0.5 + 0.5 * (3.0 * phi_orb + 9.2 * ln_r.max(0.0) * lt_twist).sin();
    let arms = 0.45 + 0.85 * (0.62 * arm1 + 0.38 * arm2);

    // Estilo de gas:
    // - gas_style == 0 (Planck científico): disco térmico limpio y suave con estructura espiral moderada.
    // - gas_style == 1 (Medio texturizado): distribución intermitente tipo MRI sin piso cremoso,
    //   con hebras incandescentes nítidas y brechas oscuras semitransparentes (contraste >= 15:1).
    // - gas_style == 2 (Falso color EHT): perfil limpio mapeado a paleta afmhot.
    let (plasma_mod, filament_hot, condensed_dust) = if cfg.gas_style == 1 {
        let strand = (0.62 * ridge_main + 0.38 * ridge_fine).clamp(0.0, 1.0);
        // Distribución intermitente/log-normal: piso bajo (~0.04) en brechas y picos > 2.2 en hebras densas
        let intermittent = 0.04 + 2.45 * strand.powf(2.6) + 0.55 * ridge_fine.powf(3.2);
        let dust_zone = smoothstep_f64(0.18, 0.42, r_norm) * (1.0 - smoothstep_f64(0.75, 0.98, r_norm));
        let cd = dust_zone * smoothstep_f64(0.58, 0.84, dust_n) * 0.45;
        (intermittent * arms, strand, cd)
    } else {
        let gentle = 0.72 + 0.52 * (0.55 * ridge_main + 0.45 * arms);
        (gentle, 0.55 * ridge_main + 0.45 * 0.5, 0.0)
    };

    // Región de caída libre (plunging region: r_+ < r < r_in)
    let plunge_factor = if r_cyl < r_in {
        smoothstep_f64(r_min_plunge, r_in, r_cyl) * 0.42
    } else {
        1.0
    };

    let f_nt = nt_flux_profile(r_cyl.max(r_in * 1.001), r_in) * plunge_factor;
    // Contraste térmico filamentoso físico: hebras densas calientes (blanco-dorado) y brechas frías (ámbar-rojo)
    let temp_fil_mod = if cfg.gas_style == 1 {
        0.68 + 0.55 * filament_hot
    } else {
        0.92 + 0.16 * filament_hot
    };
    let t_em_k = (cfg.disk_temp_peak_k * f_nt.powf(0.25) * temp_fil_mod * (1.0 - 0.18 * condensed_dust))
        .clamp(800.0, 48_000.0);

    // Coeficiente de extinción volumétrica y emisividad calibrada
    let rho_base = vert * outer_fade * plunge_factor * plasma_mod;
    let sigma_t = cfg.gas_opacity * (rho_base * 0.82 + 0.50 * vert * outer_fade * condensed_dust);
    let sigma_s = sigma_t * cfg.scatter_albedo.clamp(0.0, 0.92);
    let emit_scale = f_nt * vert * outer_fade * plasma_mod * (1.0 - 0.40 * condensed_dust);

    MediumSample {
        sigma_t,
        sigma_s,
        emit_scale,
        t_em_k,
    }
}

/// Función de fase anisotrópica Henyey–Greenstein $p_{\text{HG}}(\cos\theta; g)$.
#[inline]
fn henyey_greenstein_phase(cos_theta: f64, g: f64) -> f64 {
    let g2 = g * g;
    let denom = (1.0 + g2 - 2.0 * g * cos_theta).max(1e-6);
    (1.0 - g2) / (4.0 * PI * denom * denom.sqrt())
}

/// Muestrea una dirección dispersada según la función de fase Henyey–Greenstein respecto a `dir_in`.
fn sample_hg_direction(dir_in: [f64; 3], g: f64, u1: f64, u2: f64) -> [f64; 3] {
    let cos_theta = if g.abs() < 1e-4 {
        1.0 - 2.0 * u1
    } else {
        let sq = (1.0 - g * g) / (1.0 - g + 2.0 * g * u1).max(1e-6);
        ((1.0 + g * g - sq * sq) / (2.0 * g)).clamp(-1.0, 1.0)
    };
    let sin_theta = (1.0 - cos_theta * cos_theta).max(0.0).sqrt();
    let phi = TAU * u2;

    // Base ortonormal alrededor de dir_in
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

/// Iluminación directa (Next-Event Estimation con rayo de sombra volumétrico) desde el anillo interno
/// incandescente del disco hacia un punto de dispersión `pos`, evaluada en espacio 3D del disco.
#[allow(clippy::too_many_arguments)]
fn eval_nee_inner_ring(
    pos: [f64; 3],
    ray_dir: [f64; 3],
    t_em: f64,
    r_plus: f64,
    r_in: f64,
    r_out: f64,
    cfg: &ExactMovieConfig,
    rng: &mut McRng,
) -> [f64; 3] {
    // Muestrear un punto en el anillo de emisión máxima r_peak = (49/36) * r_in
    let r_peak = (49.0 / 36.0) * r_in;
    let phi_l = TAU * rng.next_f64();
    let light_pos = [r_peak * phi_l.cos(), r_peak * phi_l.sin(), 0.0];
    let dx = light_pos[0] - pos[0];
    let dy = light_pos[1] - pos[1];
    let dz = light_pos[2] - pos[2];
    let dist2 = dx * dx + dy * dy + dz * dz;
    let dist = dist2.sqrt().max(0.5 * cfg.mass);
    let l_dir = [dx / dist, dy / dist, dz / dist];

    // Rayo de sombra volumétrico (4 pasos estratificados) para auto-sombreado y siluetas de polvo
    let mut tau_shadow = 0.0;
    let n_sh = 4;
    let step_sh = dist / (n_sh as f64);
    for k in 0..n_sh {
        let f = (k as f64 + rng.next_f64()) / (n_sh as f64);
        let sx = pos[0] + f * dx;
        let sy = pos[1] + f * dy;
        let sz = pos[2] + f * dz;
        let sr = (sx * sx + sy * sy).sqrt();
        // Oclusión por la sombra del horizonte
        if sr * sr + sz * sz < (r_plus * 1.15).powi(2) {
            return [0.0, 0.0, 0.0];
        }
        let sphi = sy.atan2(sx);
        let sm = sample_disk_medium_f64(sr, sz, sphi, t_em, r_plus, r_in, r_out, cfg);
        tau_shadow += sm.sigma_t * step_sh;
        if tau_shadow > 8.0 {
            return [0.0, 0.0, 0.0];
        }
    }

    let cos_th = (ray_dir[0] * l_dir[0] + ray_dir[1] * l_dir[1] + ray_dir[2] * l_dir[2]).clamp(-1.0, 1.0);
    let phase = henyey_greenstein_phase(cos_th, cfg.hg_anisotropy);
    let atten = (-tau_shadow).exp() / (1.0 + 0.06 * dist2);
    let ring_col = planck_band_rgb(cfg.disk_temp_peak_k * 0.95, 16);
    let scale = 1.45 * cfg.disk_gain * phase * atten;
    [ring_col[0] * scale, ring_col[1] * scale, ring_col[2] * scale]
}

/// Traza rebotes indirectos volumétricos (`1..=path_bounces`) desde un evento de dispersión en el disco.
#[allow(clippy::too_many_arguments)]
fn trace_indirect_bounces(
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

    for bounce in 0..max_bounces {
        // NEE hacia el anillo interno incandescente en cada vértice del camino
        let nee = eval_nee_inner_ring(pos, dir, t_em, r_plus, r_in, r_out, cfg, rng);
        acc[0] += throughput * nee[0];
        acc[1] += throughput * nee[1];
        acc[2] += throughput * nee[2];

        if bounce + 1 >= max_bounces {
            break;
        }
        // Dispersión estocástica Henyey–Greenstein + avance por el medio 3D
        dir = sample_hg_direction(dir, cfg.hg_anisotropy, rng.next_f64(), rng.next_f64());
        let step_len = (0.6 + 1.8 * rng.next_f64()) * cfg.mass;
        pos[0] += dir[0] * step_len;
        pos[1] += dir[1] * step_len;
        pos[2] += dir[2] * step_len;

        let r_cyl = (pos[0] * pos[0] + pos[1] * pos[1]).sqrt();
        if r_cyl < r_plus * 1.05 || r_cyl > r_out {
            break;
        }
        let phi = pos[1].atan2(pos[0]);
        let med = sample_disk_medium_f64(r_cyl, pos[2], phi, t_em, r_plus, r_in, r_out, cfg);
        if med.sigma_t <= 1e-4 {
            break;
        }
        // Emisión térmica local recogida por el rebote indirecto
        if med.emit_scale > 1e-4 {
            let em_rgb = planck_band_rgb(med.t_em_k, 16);
            let w_em = throughput * med.emit_scale * cfg.disk_gain * (1.0 - (-med.sigma_t * step_len).exp());
            acc[0] += w_em * em_rgb[0];
            acc[1] += w_em * em_rgb[1];
            acc[2] += w_em * em_rgb[2];
        }
        // Ruleta rusa física por albedo
        let p_survive = (cfg.scatter_albedo * (-0.35 * med.sigma_t * step_len).exp()).clamp(0.05, 0.85);
        if rng.next_f64() > p_survive {
            break;
        }
        throughput *= cfg.scatter_albedo / p_survive;
        throughput = throughput.min(2.5);
    }

    acc
}

/// Cielo estelar determinista en `f64` + banda galáctica J2000 con matiz seleccionable (`0=Neutro`, `1=Verdoso`, `2=Violáceo`).
fn sample_exact_sky_f64(dir: [f64; 3], sky_tint: u8) -> [f64; 3] {
    let len = (dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2]).sqrt().max(1e-12);
    let d = [dir[0] / len, dir[1] / len, dir[2] / len];

    // Plano galáctico J2000 (idéntico al catálogo .bhcat)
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
            1 => [0.68, 1.05, 0.88], // Verdoso / Esmeralda (contraste frío con disco dorado)
            2 => [0.84, 0.72, 1.14], // Violáceo / Índigo
            _ => [0.96, 0.86, 0.78], // Neutro J2000
        };
        rgb[0] += lum * tint[0] * (-dust_tau * 0.75).exp();
        rgb[1] += lum * tint[1] * (-dust_tau * 1.18).exp();
        rgb[2] += lum * tint[2] * (-dust_tau * 1.75).exp();
    }

    // Estrellas puntuales en 2 escalas (Planck OBAFGKM)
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

/// Traza un rayo nulo 3D exacto en Kerr Boyer–Lindquist con RK45 adaptativo en `f64`
/// inicializado desde la tétrada ortonormal local del observador (`ndc_x`, `ndc_y`, `RENDER_FOCAL`),
/// + path-tracing volumétrico multi-rebote (emisión Planck exacta + NEE + Henyey–Greenstein).
pub fn trace_exact_kerr_ray(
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
        // En tiempo de Mino dr/dλ̃ ~ r²: acotar h_max por r² y reducir cerca de los polos
        // evita saltos gigantes y cuerdas falsas sobre θ = 0 / π.
        let r_now = y[1].max(1.5);
        let near_pole = y[2] < 0.08 || y[2] > PI - 0.08;
        let max_dr = if near_pole {
            0.15 * m
        } else if r_now <= r_out * 1.15 {
            0.40 * m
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

        // Continuación esférica exacta al cruzar los polos (θ -> 0 o π)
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

        // Integración volumétrica 3D + path-tracing multi-rebote en la región del disco
        if cfg.disk_enabled && trans > 1e-3 && !crossed_pole {
            let r_mid = 0.5 * (y_prev[1] + y[1]);
            let th_mid = 0.5 * (y_prev[2] + y[2]);
            let z_prev = y_prev[1] * y_prev[2].cos();
            let z_curr = y[1] * y[2].cos();
            let r_cyl_mid = r_mid * th_mid.sin();
            let h_env = disk_scale_height(r_cyl_mid.max(r_in), r_in, r_out, cfg.disk_aspect_h_r, m);
            let crossed_eq = z_prev * z_curr <= 0.0;
            let in_env = (crossed_eq || z_prev.abs().min(z_curr.abs()) < 5.0 * h_env)
                && r_mid >= r_plus * 1.04
                && r_mid <= r_out * 1.28;

            if in_env {
                // Posiciones cartesianas de Boyer–Lindquist en los extremos del segmento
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
                    // Sub-muestreo adaptativo al espesor del disco (4..8 en núcleo para resolver filamentos finos)
                    let n_sub = if cfg.gas_style == 1 {
                        ((seg_len / h_env.max(0.08)).ceil() as usize).clamp(4, 8)
                    } else if seg_len > 1.2 * h_env {
                        4
                    } else {
                        2
                    };
                    let ds = seg_len / (n_sub as f64);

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

                        let med = sample_disk_medium_f64(
                            sr_cyl, sp[2], sphi, t_em, r_plus, r_in, r_out, cfg,
                        );
                        if med.sigma_t > 1e-4 || med.emit_scale > 1e-4 {
                            let lambda = c.lz / c.e;
                            // Orden correcto de argumentos: disk_g_factor_kerr(r, a_star, m, b = lambda)
                            let g = disk_g_factor_kerr(sr_cyl.max(r_in * 1.001), a_star, m, lambda)
                                .unwrap_or(0.5)
                                .clamp(0.05, 4.5);
                            let g4 = g * g * g * g;
                            let t_obs = (g * med.t_em_k).clamp(300.0, 1.0e7);

                            // 1) Emisión térmica directa (integral exacta de Planck en f64, 0 LUT) o paleta EHT
                            let i_dir = g4 * med.emit_scale * cfg.disk_gain * 1.65;
                            let rgb_em = if cfg.gas_style == 2 {
                                let lum = (1.0 + 4.5 * i_dir.max(0.0)).ln() / 3.4;
                                let x = lum.clamp(0.0, 1.0);
                                let eht = [
                                    (2.0 * x).clamp(0.0, 1.0),
                                    (2.0 * x - 0.5).clamp(0.0, 1.0),
                                    (2.0 * x - 1.0).clamp(0.0, 1.0),
                                ];
                                let sc = (0.4 + 2.2 * lum) / i_dir.max(1e-4);
                                [eht[0] * sc, eht[1] * sc, eht[2] * sc]
                            } else {
                                planck_band_rgb(t_obs, 20)
                            };
                            let d_tau = (med.sigma_t * ds).clamp(0.0, 6.0);
                            let step_trans = (-d_tau).exp();
                            let w_emit = trans * (1.0 - step_trans) / med.sigma_t.max(0.25);

                            hdr[0] += w_emit * rgb_em[0] * i_dir;
                            hdr[1] += w_emit * rgb_em[1] * i_dir;
                            hdr[2] += w_emit * rgb_em[2] * i_dir;

                            // 2) Path-tracing volumétrico multi-rebote opcional (path_bounces >= 1)
                            if cfg.path_bounces >= 1 && cfg.scatter_albedo > 1e-3 && med.sigma_s > 1e-3 {
                                let p_scat = (1.0 - (-med.sigma_s * ds).exp()).clamp(0.0, 0.85);
                                if rng.next_f64() < p_scat {
                                    let indirect = trace_indirect_bounces(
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
                    if crossed_eq && r_cyl_mid >= r_plus * 1.05 && r_cyl_mid <= r_out {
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
            // Rayo escapa al infinito: calcular dirección asintótica exacta del vector tangente k^i
            // (NO la posición esférica en r_esc, que producía escalonamiento radial del cielo).
            if cfg.include_sky && trans > 1e-3 {
                let sky_dir = if let Ok(rhs) = kerr3d_mino_rhs(&y, &c, a, m) {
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
                };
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

/// Curva fílmica AgX en `f64` (preserva cromaticidad Planck en altos brillos g⁴ sin recorte artificial).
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
fn agx_hdr_to_srgb8(rgb: [f64; 3], exposure: f64) -> [u8; 4] {
    // AgX (polinomio agxContrastApprox) ya produce valores codificados en espacio display sRGB [0..1]:
    // aplicar gamma pow(1/2.4) encima causaba doble gamma y blanqueaba la Vía Láctea.
    let mapped = agx_f64([
        rgb[0].max(0.0) * exposure,
        rgb[1].max(0.0) * exposure,
        rgb[2].max(0.0) * exposure,
    ]);
    [
        (mapped[0].clamp(0.0, 1.0) * 255.0).round() as u8,
        (mapped[1].clamp(0.0, 1.0) * 255.0).round() as u8,
        (mapped[2].clamp(0.0, 1.0) * 255.0).round() as u8,
        255,
    ]
}

/// Denoiser AMD FidelityFX™ estilo À-Trous Wavelet (3 pasadas: paso 1, 2, 4 px) guiado por AOVs `f64`
/// (`captured`, `r_hit`, `n_crossings`) + supresión de fireflies para reconstrucción de rayos Monte Carlo.
fn ffx_atrous_denoise_hdr(pixels: &[ExactPixelData], w: u32, h: u32) -> Vec<[f64; 3]> {
    let n = (w * h) as usize;
    let wi = w as i32;
    let hi = h as i32;
    let mut cur: Vec<[f64; 3]> = pixels.iter().map(|p| p.hdr_rgb).collect();

    // Paso 0: supresión suave de fireflies (recorte al percentil local 3×3 en disco)
    let mut clamped = cur.clone();
    for y in 0..hi {
        for x in 0..wi {
            let idx = (y * wi + x) as usize;
            if pixels[idx].n_crossings == 0 {
                continue; // Preservar estrellas puntuales y cielo intactos
            }
            let mut sum_l = 0.0;
            let mut cnt = 0.0;
            for dy in -1..=1 {
                for dx in -1..=1 {
                    let nx = (x + dx).clamp(0, wi - 1);
                    let ny = (y + dy).clamp(0, hi - 1);
                    let c = cur[(ny * wi + nx) as usize];
                    sum_l += 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
                    cnt += 1.0;
                }
            }
            let mean_l = (sum_l / cnt).max(0.05);
            let c0 = cur[idx];
            let l0 = 0.2126 * c0[0] + 0.7152 * c0[1] + 0.0722 * c0[2];
            let cap = mean_l * 3.5;
            if l0 > cap && l0 > 1e-6 {
                let s = cap / l0;
                clamped[idx] = [c0[0] * s, c0[1] * s, c0[2] * s];
            }
        }
    }
    cur = clamped;

    // 1 pasada fina À-Trous Wavelet (paso 1) con edge-stopping estricto que preserva anillo de fotones (n>=2)
    const K5: [f64; 5] = [1.0 / 16.0, 1.0 / 4.0, 3.0 / 8.0, 1.0 / 4.0, 1.0 / 16.0];
    let mut next = vec![[0.0_f64; 3]; n];
    {
        let step = 1_i32;
        next.par_iter_mut().enumerate().for_each(|(idx, out_c)| {
            let x = (idx as i32) % wi;
            let y = (idx as i32) / wi;
            let p0 = pixels[idx];
            let c0 = cur[idx];
            // Preservar intactos cielo estelar, sombra pura y anillos de fotones (n >= 2)
            if p0.n_crossings != 1 || p0.captured {
                *out_c = c0;
                return;
            }
            let l0 = (0.2126 * c0[0] + 0.7152 * c0[1] + 0.0722 * c0[2]).max(1e-4);
            let mut acc = [0.0_f64; 3];
            let mut w_sum = 0.0_f64;
            for ky in -2..=2 {
                let ny = y + ky * step;
                if ny < 0 || ny >= hi {
                    continue;
                }
                let wy = K5[(ky + 2) as usize];
                for kx in -2..=2 {
                    let nx = x + kx * step;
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
                    // Pesos edge-stopping por luminancia relativa y radio físico r_hit (AOV)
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
    }
    cur
}

/// AMD FidelityFX™ RCAS (Robust Contrast-Adaptive Sharpening) en `f64` sobre imagen display [0..1].
/// Usa límites anti-ringing estrictos con denominador positivo `min(hit_min, hit_max)` (cero overshoot fuera de `[mn, mx]`).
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
                // Lóbulo RCAS corregido: denominador positivo y cota más conservadora min(hit_min, hit_max)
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

/// Halación / bloom óptico físico multi-escala en espacio lineal HDR `f64` (antes de AgX):
/// extrae solo altas luces por encima de `threshold` y aplica 3 escalas gaussianas separables
/// para que el núcleo incandescente y el anillo de fotones irradien sobre los filamentos oscuros.
fn apply_hdr_optical_bloom_f64(hdr: &mut [[f64; 3]], w: u32, h: u32, strength: f64) {
    let s = strength.clamp(0.0, 1.5);
    if s <= 1e-3 || w < 4 || h < 4 {
        return;
    }
    let wi = w as usize;
    let hi = h as usize;
    let n = wi * hi;
    let threshold = 0.85_f64;
    let knee = 0.35_f64;

    // 1. Extracción suave de altas luces en espacio lineal HDR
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

    // 2. Tres escalas gaussianas separables (núcleo estrecho + halo medio + halación amplia)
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
        // Pasada horizontal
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
        // Pasada vertical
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

/// Renderiza un único fotograma exacto `f64` en paralelo con `rayon` usando muestreo QMC R2.
pub fn render_exact_frame(
    index: usize,
    t_sim_m: f64,
    cam_phi0: f64,
    cfg: &ExactMovieConfig,
) -> ExactFrame {
    let w = cfg.width.max(16);
    let h = cfg.height.max(16);
    let aspect = f64::from(w) / f64::from(h);
    let spp = cfg.spp.clamp(1, 64);

    // Constantes quasi-Monte Carlo R2 (Roberts 2018) para anti-aliasing y varianza mínima
    const R2_A1: f64 = 0.754_877_666_246_692_7;
    const R2_A2: f64 = 0.569_840_290_998_053_2;

    let pixels: Vec<ExactPixelData> = (0..(w * h) as usize)
        .into_par_iter()
        .map(|idx| {
            let px = (idx as u32) % w;
            let py = (idx as u32) / w;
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
                let sample =
                    trace_exact_kerr_ray(ndc_x, ndc_y, t_sim_m, cam_phi0, cfg, &mut rng);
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
            acc
        })
        .collect();

    let mut hdr_final: Vec<[f64; 3]> = if cfg.ffx_denoise && spp < 8 {
        ffx_atrous_denoise_hdr(&pixels, w, h)
    } else {
        pixels.iter().map(|p| p.hdr_rgb).collect()
    };
    if cfg.bloom_strength > 1e-3 {
        apply_hdr_optical_bloom_f64(&mut hdr_final, w, h, cfg.bloom_strength);
    }

    let mut rgba8 = Vec::with_capacity((w * h * 4) as usize);
    for rgb in &hdr_final {
        rgba8.extend_from_slice(&agx_hdr_to_srgb8(*rgb, cfg.exposure));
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

/// Hornea una película / secuencia completa de snapshots exactos `f64` con soporte de progreso y cancelación.
pub fn bake_exact_sequence(
    cfg: &ExactMovieConfig,
    progress_done: &AtomicUsize,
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
        let frame = render_exact_frame(i, t_sim, phi0, cfg);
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
    fn exact_kerr_rk45_frame_renders_shadow_photon_ring_and_finite_telemetry() {
        let cfg = ExactMovieConfig {
            width: 48,
            height: 32,
            spin: 0.90,
            cam_r0: 30.0,
            cam_theta0: 82.0_f64.to_radians(),
            num_frames: 2,
            spp: 2,
            path_bounces: 3,
            t_start_m: 0.0,
            t_end_m: 40.0,
            rtol: 1e-6,
            max_steps: 1_500,
            ..ExactMovieConfig::default()
        };
        let prog = AtomicUsize::new(0);
        let cancel = AtomicBool::new(false);
        let seq = bake_exact_sequence(&cfg, &prog, &cancel);
        assert_eq!(seq.frames.len(), 2);
        assert_eq!(prog.load(Ordering::Relaxed), 2);
        let f0 = &seq.frames[0];
        let shadow = f0.shadow_fraction();
        assert!(shadow > 0.01 && shadow < 0.35, "shadow_frac={shadow}");
        let disk_hits = f0.pixels.iter().filter(|p| p.n_crossings >= 1).count();
        assert!(disk_hits > 20, "expected exact disk hits, got {disk_hits}");
        assert!(f0
            .pixels
            .iter()
            .all(|p| p.hdr_rgb.iter().all(|v| v.is_finite()) && p.g_factor.is_finite()));
        // Verificar evolución temporal entre t=0 y t=40M
        let diff: f64 = f0
            .pixels
            .iter()
            .zip(seq.frames[1].pixels.iter())
            .map(|(a, b)| (a.hdr_rgb[0] - b.hdr_rgb[0]).abs())
            .sum();
        assert!(diff > 1e-4, "expected temporal evolution in exact movie");
    }

    #[test]
    fn exact_kerr_16x9_has_physical_shadow_and_no_polar_white_bar() {
        let cfg = ExactMovieConfig {
            width: 80,
            height: 45,
            spin: 0.25,
            cam_r0: 36.0,
            cam_theta0: 81.0_f64.to_radians(),
            spp: 1,
            path_bounces: 2,
            rtol: 1e-6,
            max_steps: 2_000,
            ..ExactMovieConfig::default()
        };
        let frame = render_exact_frame(0, 0.0, 0.0, &cfg);
        let shadow = frame.shadow_fraction();
        assert!(
            shadow > 0.005 && shadow < 0.08,
            "sombra 16:9 a r0=36M fuera de rango físico: {shadow:.4}"
        );
        // Ninguna esquina debe quedar capturada (proyección por tétrada garantiza R(r0) >= 0)
        for (x, y) in [(0, 0), (79, 0), (0, 44), (79, 44)] {
            let p = frame.pixels[(y * 80 + x) as usize];
            assert!(
                !p.captured,
                "esquina ({x},{y}) capturada erróneamente por proyección asintótica"
            );
        }
        // Columna meridional alpha = 0 (ndc_x = 0) vs vecinas (±0.03) sin barra blanca espuria
        let mut max_ratio = 0.0_f64;
        for iy in 4..41 {
            let ndc_y = 1.0 - ((f64::from(iy) + 0.5) / 45.0) * 2.0;
            let mut rng0 = McRng::new(100 + iy as u64);
            let mut rng_l = McRng::new(200 + iy as u64);
            let mut rng_r = McRng::new(300 + iy as u64);
            let c0 = trace_exact_kerr_ray(0.0, ndc_y, 0.0, 0.0, &cfg, &mut rng0);
            let cl = trace_exact_kerr_ray(-0.03, ndc_y, 0.0, 0.0, &cfg, &mut rng_l);
            let cr = trace_exact_kerr_ray(0.03, ndc_y, 0.0, 0.0, &cfg, &mut rng_r);
            let l0 = c0.hdr_rgb[0] + c0.hdr_rgb[1] + c0.hdr_rgb[2];
            let l_nbr = 0.5
                * ((cl.hdr_rgb[0] + cl.hdr_rgb[1] + cl.hdr_rgb[2])
                    + (cr.hdr_rgb[0] + cr.hdr_rgb[1] + cr.hdr_rgb[2]));
            if l_nbr > 0.05 {
                max_ratio = max_ratio.max(l0 / l_nbr);
            }
            assert!(
                l0.is_finite() && l0 < 200.0,
                "radiancia explosiva en columna meridional y={iy}: {l0}"
            );
        }
        assert!(
            max_ratio < 3.5,
            "pico blanco anómalo en columna meridional alpha=0: ratio={max_ratio:.2}"
        );
    }

    #[test]
    fn exact_meridian_continuity_has_no_vertical_white_bar() {
        let cfg = ExactMovieConfig {
            width: 160,
            height: 90,
            spin: 0.41,
            cam_r0: 36.0,
            cam_theta0: 86.0_f64.to_radians(),
            cam_phi0: 0.0,
            spp: 1,
            path_bounces: 0,
            gas_style: 0,
            bloom_strength: 0.18,
            sky_tint: 0,
            rtol: 1e-6,
            max_steps: 2_400,
            ..ExactMovieConfig::default()
        };
        let frame = render_exact_frame(0, 0.0, 0.0, &cfg);
        let cx = (cfg.width / 2) as usize;
        // Verificar bandas horizontales atravesando x = W/2 en disco lenseado superior e inferior
        let mut checked_rows = 0usize;
        for y in 10..(cfg.height as usize - 10) {
            let p_c = frame.pixels[y * cfg.width as usize + cx];
            let p_l = frame.pixels[y * cfg.width as usize + cx - 6];
            let p_r = frame.pixels[y * cfg.width as usize + cx + 6];
            let lc = p_c.hdr_rgb[0] + p_c.hdr_rgb[1] + p_c.hdr_rgb[2];
            let l_nbr = 0.5
                * ((p_l.hdr_rgb[0] + p_l.hdr_rgb[1] + p_l.hdr_rgb[2])
                    + (p_r.hdr_rgb[0] + p_r.hdr_rgb[1] + p_r.hdr_rgb[2]));
            if !p_c.captured && p_c.n_crossings >= 1 && l_nbr > 0.15 {
                checked_rows += 1;
                let ratio = lc / l_nbr;
                assert!(
                    ratio < 1.35,
                    "pico blanco vertical en meridiano central y={y}: lc={lc:.4}, l_nbr={l_nbr:.4}, ratio={ratio:.2}"
                );
            }
        }
        assert!(
            checked_rows >= 4,
            "se esperaban filas activas de disco en el meridiano central, encontradas {checked_rows}"
        );
    }

    #[test]
    fn exact_pure_geodesic_planck_and_textured_show_doppler_asymmetry() {
        for gas_style in [0_u8, 1_u8] {
            let cfg = ExactMovieConfig {
                width: 80,
                height: 45,
                spin: 0.90,
                cam_r0: 36.0,
                cam_theta0: 85.0_f64.to_radians(),
                spp: 1,
                path_bounces: 0,
                gas_style,
                rtol: 1e-6,
                max_steps: 2_000,
                ..ExactMovieConfig::default()
            };
            let frame = render_exact_frame(0, 0.0, 0.0, &cfg);
            let shadow = frame.shadow_fraction();
            assert!(
                shadow > 0.005 && shadow < 0.08,
                "gas_style={gas_style}: shadow={shadow:.4}"
            );
            assert!(frame
                .pixels
                .iter()
                .all(|p| p.hdr_rgb.iter().all(|v| v.is_finite())));
            // Asimetría Doppler g^4: la mitad izquierda (+L_z, g > 1) debe ser claramente más brillante que la derecha
            let mut left_flux = 0.0_f64;
            let mut right_flux = 0.0_f64;
            for y in 0..cfg.height as usize {
                for x in 0..cfg.width as usize {
                    let p = frame.pixels[y * cfg.width as usize + x];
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
                "gas_style={gas_style}: falta asimetría Doppler g^4 (left={left_flux:.3}, right={right_flux:.3})"
            );
        }
    }

    #[test]
    fn exact_textured_disk_has_high_filament_contrast_and_hdr_bloom() {
        let cfg = ExactMovieConfig {
            width: 120,
            height: 68,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 82.0_f64.to_radians(),
            spp: 1,
            path_bounces: 0,
            gas_style: 1,
            bloom_strength: 0.18,
            sky_tint: 1,
            rtol: 1e-6,
            max_steps: 2_200,
            ..ExactMovieConfig::default()
        };
        let frame = render_exact_frame(0, 0.0, 0.0, &cfg);
        let shadow = frame.shadow_fraction();
        assert!(
            shadow > 0.005 && shadow < 0.08,
            "shadow_fraction fuera de rango: {shadow:.4}"
        );
        assert!(frame
            .pixels
            .iter()
            .all(|p| p.hdr_rgb.iter().all(|v| v.is_finite())));

        // Contraste filamentoso local en el disco (no debe colapsar a gas homogéneo cremoso)
        let mut disk_lums: Vec<f64> = frame
            .pixels
            .iter()
            .filter(|p| p.n_crossings >= 1 && !p.captured)
            .map(|p| 0.2126 * p.hdr_rgb[0] + 0.7152 * p.hdr_rgb[1] + 0.0722 * p.hdr_rgb[2])
            .filter(|&l| l > 1e-4)
            .collect();
        assert!(disk_lums.len() > 80, "muy pocos píxeles de disco: {}", disk_lums.len());
        disk_lums.sort_by(|a, b| a.total_cmp(b));
        let p20 = disk_lums[disk_lums.len() / 5];
        let p90 = disk_lums[(disk_lums.len() * 9) / 10];
        let contrast_ratio = p90 / p20.max(1e-6);
        assert!(
            contrast_ratio > 6.0,
            "contraste filamentoso demasiado plano en Medio texturizado: p90/p20 = {contrast_ratio:.2}"
        );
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
}
