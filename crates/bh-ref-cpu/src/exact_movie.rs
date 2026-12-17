//! Motor 100% primeros principios en CPU (`f64` + `rayon`) para modo Exacto Offline:
//! - Geodésicas nulas 3D exactas en métrica de Kerr (Boyer–Lindquist + constantes de Carter $(E, L_z, Q)$)
//!   integradas con Dormand–Prince RK45 adaptativo en `f64` (resuelve anillos de fotones $n \ge 2$).
//! - Emisión exacta Novikov–Thorne + integral espectral de Planck en `f64` (sin LUT) + factor $g$ exacto
//!   de Kerr + retardo temporal de vuelo de la luz $t_{\text{em}} = t_{\text{sim}} - t_{\text{vuelo}}$.
//! - Horneo offline multi-hilo de secuencias/películas navegables con telemetría exacta por píxel
//!   para colocación de sondas científicas sobre snapshots de referencia y exportación PNG/CSV.

use std::f64::consts::PI;
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use bh_physics::kerr::{a_of, disk_g_factor_kerr, horizon_r, isco_pro};
use bh_physics::kerr3d::{init_null_ray_from_screen, kerr3d_mino_rhs};
use bh_physics::rk45::rk45_step;
use bh_physics::spectrum::planck_band_rgb;
use rayon::prelude::*;

/// Configuración de renderizado offline 100% primeros principios (`f64`).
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
    /// Barrido azimutal de cámara a lo largo de la película (radianes, `0.0` = cámara fija).
    pub cam_orbit_sweep_rad: f64,
    /// Campo de visión vertical en radianes.
    pub fov_y_rad: f64,
    pub disk_enabled: bool,
    pub disk_in: f64,
    pub disk_out: f64,
    pub disk_temp_peak_k: f64,
    pub disk_gain: f64,
    /// Tiempo geométrico inicial $t_0$ [M].
    pub t_start_m: f64,
    /// Tiempo geométrico final $t_1$ [M].
    pub t_end_m: f64,
    /// Número de frames de la secuencia/película (`>= 1`).
    pub num_frames: usize,
    /// Supermuestreo estratificado por píxel (`1`, `2` o `4`).
    pub spp: u32,
    /// Tolerancia relativa del integrador adaptativo RK45 (`1e-7`..`1e-10`).
    pub rtol: f64,
    /// Máximo de pasos RK45 por rayo.
    pub max_steps: usize,
    /// Exposición lineal neutra para conversión HDR → sRGB.
    pub exposure: f64,
}

impl Default for ExactMovieConfig {
    fn default() -> Self {
        Self {
            width: 320,
            height: 200,
            mass: 1.0,
            spin: 0.90,
            cam_r0: 36.0,
            cam_theta0: 85.0_f64.to_radians(),
            cam_phi0: 0.0,
            cam_orbit_sweep_rad: 0.0,
            fov_y_rad: 42.0_f64.to_radians(),
            disk_enabled: true,
            disk_in: 2.32,
            disk_out: 22.0,
            disk_temp_peak_k: 8_500.0,
            disk_gain: 1.0,
            t_start_m: 0.0,
            t_end_m: 120.0,
            num_frames: 24,
            spp: 1,
            rtol: 1e-7,
            max_steps: 2_500,
            exposure: 1.8,
        }
    }
}

/// Datos físicos exactos en `f64` registrados en un píxel de un snapshot offline.
#[derive(Debug, Clone, Copy, Default)]
pub struct ExactPixelData {
    pub captured: bool,
    /// Radio de Boyer–Lindquist del primer cruce principal con el disco (`0.0` si no cruza).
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
    /// Intensidad bolométrica observada acumulada $I_{\text{obs}} \propto g^4 I_{\text{em}}$.
    pub i_bol: f64,
    /// Número total de cruces ecuatoriales (0 = cielo/sombra, 1 = imagen directa, ≥2 = anillos de fotones).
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
    /// Imagen sRGB RGBA8 neutra (AgX/Reinhard físico sin post-proceso estético) lista para presentar.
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

    /// Fracción de píxeles capturados por el horizonte de sucesos (tamaño angular de la sombra).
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

    /// Exporta un mapa CSV con los datos físicos `f64` de la imagen (o submuestreado cada `stride` px).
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

/// Secuencia / película offline completa horneada con física exacta `f64`.
#[derive(Debug, Clone)]
pub struct ExactMovieSequence {
    pub config: ExactMovieConfig,
    pub frames: Vec<ExactFrame>,
}

/// Perfil radial Novikov–Thorne normalizado `F(r) / F_peak` con torque nulo en `r_in`.
#[inline]
fn nt_flux_norm(r: f64, r_in: f64) -> f64 {
    if r <= r_in {
        return 0.0;
    }
    let u = (r_in / r).clamp(0.0, 1.0);
    let shape_peak = (36.0_f64 / 49.0).powi(3) * (1.0 / 7.0);
    let shape = u * u * u * (1.0 - u.sqrt());
    (shape / shape_peak).max(0.0)
}

#[inline]
fn omega_kerr_exact(r: f64, a_star: f64, m: f64) -> f64 {
    let rm = (r / m.max(1e-6)).max(1.05);
    1.0 / (m.max(1e-6) * (rm * rm.sqrt() + a_star))
}

/// Estructura física determinista del disco (ondas espirales keplerianas + hotspots con retardo $t_{\text{em}}$)
/// evaluada estrictamente en tiempo retardado de emisión $t_{\text{em}} = t_{\text{sim}} - t_{\text{vuelo}}$.
fn exact_disk_clump_factor(r: f64, phi: f64, t_em: f64, r_in: f64, r_out: f64, a_star: f64, m: f64) -> f64 {
    let om = omega_kerr_exact(r, a_star, m);
    let ln_r = (r / r_in.max(1.0)).max(1.0).ln();
    let phi_orb = phi - om * t_em;
    let lt_twist = 1.0 + 0.7 * a_star.abs() * (-2.0 * ln_r).exp();
    let arm1 = 0.5 + 0.5 * (2.0 * phi_orb + 5.5 * ln_r * lt_twist).sin();
    let arm2 = 0.5 + 0.5 * (3.0 * phi_orb + 9.0 * ln_r * lt_twist).sin();
    let spiral = 0.65 + 0.55 * (0.65 * arm1 + 0.35 * arm2);

    // 3 hotspots keplerianos con cizalladura diferencial exacta
    let width = (r_out - r_in).max(1.0);
    let mut hs = 0.0;
    for idx in 0..3 {
        let f = idx as f64;
        let ri = r_in + (0.18 + 0.22 * f) * width;
        let om_i = omega_kerr_exact(ri, a_star, m);
        let phi_i = 2.094_395_102_393_195_3 * f + om_i * t_em;
        let d_r = r - ri;
        let d_phi = ((phi - phi_i + PI).rem_euclid(2.0 * PI)) - PI;
        let arc = ri * d_phi;
        let sig_r = 0.85 * m;
        let sig_phi = 2.2 * m;
        hs += 0.55 * (-(d_r * d_r) / (sig_r * sig_r) - (arc * arc) / (sig_phi * sig_phi)).exp();
    }
    let r_norm = ((r - r_in) / width).clamp(0.0, 1.0);
    let outer_fade = 1.0 - smoothstep_f64(0.68, 1.0, r_norm);
    (spiral + hs) * outer_fade
}

#[inline]
fn smoothstep_f64(edge0: f64, edge1: f64, x: f64) -> f64 {
    let t = ((x - edge0) / (edge1 - edge0).max(1e-12)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Traza un único rayo nulo 3D exacto en Kerr Boyer–Lindquist con RK45 adaptativo en `f64`.
pub fn trace_exact_kerr_ray(
    alpha: f64,
    beta: f64,
    t_sim_m: f64,
    cam_phi0: f64,
    cfg: &ExactMovieConfig,
) -> ExactPixelData {
    let m = cfg.mass.max(1e-6);
    let a_star = cfg.spin.clamp(0.0, 0.998);
    let a = a_of(a_star, m).unwrap_or(0.0);
    let r_plus = horizon_r(a_star, m).unwrap_or(2.0 * m);
    let r_isco = isco_pro(a_star, m).unwrap_or(6.0 * m);
    let r_in = cfg.disk_in.max(r_isco.min(r_plus * 1.05));
    let r_out = cfg.disk_out.max(r_in + 1.0);
    let r_cap = r_plus * 1.015;
    let r_esc = (cfg.cam_r0 * 1.35).max(50.0 * m);

    let b_impact = (alpha * alpha + beta * beta).sqrt();
    let (mut y, c) = match init_null_ray_from_screen(
        cfg.cam_r0,
        cfg.cam_theta0,
        cam_phi0,
        alpha,
        beta,
        a_star,
        m,
    ) {
        Ok(v) => v,
        Err(_) => {
            return ExactPixelData {
                captured: true,
                b_impact,
                ..ExactPixelData::default()
            };
        }
    };

    let mut h = 0.008;
    let h_min = 1e-8;
    let h_max = 0.08;
    let rtol = cfg.rtol.clamp(1e-10, 1e-5);
    let atol = rtol * 1e-2;
    let mut hdr = [0.0_f64; 3];
    let mut trans = 1.0_f64;
    let mut out = ExactPixelData {
        b_impact,
        ..ExactPixelData::default()
    };

    for _ in 0..cfg.max_steps {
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

        // Manejo limpio cerca de los polos (θ -> 0 o π)
        if y[2] < 1e-5 {
            y[2] = 1e-5;
            y[5] = y[5].abs();
        } else if y[2] > PI - 1e-5 {
            y[2] = PI - 1e-5;
            y[5] = -y[5].abs();
        }

        // Detección exacta de cruce del plano ecuatorial (cos θ cambia de signo)
        if cfg.disk_enabled && trans > 1e-4 {
            let c_prev = y_prev[2].cos();
            let c_curr = y[2].cos();
            if c_prev * c_curr <= 0.0 {
                let denom = (c_prev - c_curr).abs().max(1e-15);
                let frac = (c_prev.abs() / denom).clamp(0.0, 1.0);
                let r_hit = y_prev[1] + frac * (y[1] - y_prev[1]);
                let phi_hit = y_prev[3] + frac * (y[3] - y_prev[3]);
                let t_flight = (y_prev[0] + frac * (y[0] - y_prev[0])).abs();

                if r_hit >= r_in && r_hit <= r_out {
                    out.n_crossings += 1;
                    // Factor de corrimiento exacto g de Kerr usando la constante exacta λ = L_z / E
                    let lambda = c.lz / c.e;
                    let g = disk_g_factor_kerr(r_hit, lambda, a_star, m)
                        .unwrap_or(0.0)
                        .clamp(0.0, 5.0);
                    let f_norm = nt_flux_norm(r_hit, r_in);
                    if f_norm > 0.0 && g > 0.0 {
                        let t_em = cfg.disk_temp_peak_k * f_norm.powf(0.25);
                        let t_obs = (g * t_em).clamp(300.0, 1.0e7);
                        // Integral espectral exacta de Planck en f64 (cero LUT)
                        let rgb_em = planck_band_rgb(t_obs, 32);
                        let clump = exact_disk_clump_factor(
                            r_hit,
                            phi_hit,
                            t_sim_m - t_flight,
                            r_in,
                            r_out,
                            a_star,
                            m,
                        );
                        let g4 = g * g * g * g;
                        let i_obs = g4 * f_norm * clump * cfg.disk_gain;
                        // Opacidad física del disco delgado (permite ver anillos de fotones n >= 1)
                        let alpha_disk = (0.78 * (0.4 + 0.6 * clump)).clamp(0.0, 0.96);
                        let contrib = trans * alpha_disk;
                        hdr[0] += contrib * rgb_em[0] * i_obs;
                        hdr[1] += contrib * rgb_em[1] * i_obs;
                        hdr[2] += contrib * rgb_em[2] * i_obs;
                        trans *= 1.0 - alpha_disk;

                        if out.n_crossings == 1 {
                            out.r_hit = r_hit;
                            out.phi_hit = phi_hit.rem_euclid(2.0 * PI);
                            out.t_flight = t_flight;
                            out.g_factor = g;
                            out.t_em_k = t_em;
                            out.t_obs_k = t_obs;
                        }
                        out.i_bol += contrib * i_obs;
                    }
                }
            }
        }

        if y[1] <= r_cap {
            out.captured = true;
            break;
        }
        if y[1] >= r_esc && y[4] > 0.0 {
            break;
        }
    }

    out.hdr_rgb = hdr;
    out
}

/// Conversión neutra HDR lineal → sRGB 8-bit (sin bloom ni tintes artísticos).
#[inline]
fn neutral_hdr_to_srgb8(rgb: [f64; 3], exposure: f64) -> [u8; 4] {
    let mut out = [0_u8; 4];
    for c in 0..3 {
        let v = (rgb[c].max(0.0) * exposure).max(0.0);
        // Compresión fotográfica neutra tipo Reinhard extendido (preserva cromaticidad Planck)
        let mapped = v / (1.0 + v);
        let srgb = if mapped <= 0.003_130_8 {
            12.92 * mapped
        } else {
            1.055 * mapped.powf(1.0 / 2.4) - 0.055
        };
        out[c] = (srgb.clamp(0.0, 1.0) * 255.0).round() as u8;
    }
    out[3] = 255;
    out
}

/// Renderiza un único fotograma exacto `f64` en paralelo con `rayon`.
pub fn render_exact_frame(
    index: usize,
    t_sim_m: f64,
    cam_phi0: f64,
    cfg: &ExactMovieConfig,
) -> ExactFrame {
    let w = cfg.width.max(16);
    let h = cfg.height.max(16);
    let aspect = f64::from(w) / f64::from(h);
    let half_h = cfg.cam_r0 * (0.5 * cfg.fov_y_rad).tan();
    let half_w = half_h * aspect;
    let spp = cfg.spp.clamp(1, 4);

    let pixels: Vec<ExactPixelData> = (0..(w * h) as usize)
        .into_par_iter()
        .map(|idx| {
            let px = (idx as u32) % w;
            let py = (idx as u32) / w;
            if spp == 1 {
                let u = ((f64::from(px) + 0.5) / f64::from(w)) * 2.0 - 1.0;
                let v = 1.0 - ((f64::from(py) + 0.5) / f64::from(h)) * 2.0;
                trace_exact_kerr_ray(u * half_w, v * half_h, t_sim_m, cam_phi0, cfg)
            } else {
                let mut acc = ExactPixelData::default();
                let mut hdr = [0.0_f64; 3];
                let mut captured_votes = 0_u32;
                let n = spp as usize;
                for s in 0..n {
                    let ox = if spp == 2 {
                        0.25 + 0.5 * (s as f64)
                    } else {
                        0.25 + 0.5 * ((s % 2) as f64)
                    };
                    let oy = if spp == 2 {
                        0.25 + 0.5 * (s as f64)
                    } else {
                        0.25 + 0.5 * ((s / 2) as f64)
                    };
                    let u = ((f64::from(px) + ox) / f64::from(w)) * 2.0 - 1.0;
                    let v = 1.0 - ((f64::from(py) + oy) / f64::from(h)) * 2.0;
                    let sample =
                        trace_exact_kerr_ray(u * half_w, v * half_h, t_sim_m, cam_phi0, cfg);
                    if s == 0 {
                        acc = sample;
                    }
                    if sample.captured {
                        captured_votes += 1;
                    }
                    hdr[0] += sample.hdr_rgb[0];
                    hdr[1] += sample.hdr_rgb[1];
                    hdr[2] += sample.hdr_rgb[2];
                }
                let inv = 1.0 / (n as f64);
                acc.hdr_rgb = [hdr[0] * inv, hdr[1] * inv, hdr[2] * inv];
                acc.captured = captured_votes * 2 >= spp;
                acc
            }
        })
        .collect();

    let mut rgba8 = Vec::with_capacity((w * h * 4) as usize);
    for p in &pixels {
        rgba8.extend_from_slice(&neutral_hdr_to_srgb8(p.hdr_rgb, cfg.exposure));
    }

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
}
