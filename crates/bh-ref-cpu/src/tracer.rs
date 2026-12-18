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

//! Trazador de rayos de referencia en CPU (`f64` puro + `rayon`) y exportador *golden*
//! (PNG tonemappeado ACES + binario HDR `f32`) con métricas $L_2 / L_\infty$.

use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;

use bh_physics::config::{
    CAM_POS, CAM_WORLD_UP, DISK_GAIN, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, HDR_EXPOSURE, M,
    RENDER_DT_COEFF, RENDER_DT_MAX, RENDER_DT_MIN, RENDER_ESCAPE_R, RENDER_FOCAL, RS,
};
use bh_physics::gravity::photon_accel_b2;
use bh_physics::integrator::step_array;
use bh_physics::kerr::{disk_g_factor_kerr, horizon_r as kerr_horizon_r};
use bh_physics::spectrum::planck_band_rgb;
use bh_physics::vec::{v_cross, v_dot, v_len, v_norm_or_zero, v_sub, Vec3};
use rayon::prelude::*;

/// Configuración de renderizado de referencia `f64`.
#[derive(Debug, Clone, Copy)]
pub struct RefRenderConfig {
    pub width: u32,
    pub height: u32,
    pub cam_pos: Vec3,
    pub cam_target: Vec3,
    pub world_up: Vec3,
    pub focal: f64,
    pub mass: f64,
    pub spin: f64,
    pub max_steps: usize,
    pub escape_r: f64,
    pub disk_in: f64,
    pub disk_out: f64,
    pub disk_temp: f64,
    pub disk_gain: f64,
    pub exposure: f64,
}

impl RefRenderConfig {
    pub fn default_for_size(width: u32, height: u32) -> Self {
        Self {
            width,
            height,
            cam_pos: CAM_POS,
            cam_target: [0.0, 0.0, 0.0],
            world_up: CAM_WORLD_UP,
            focal: RENDER_FOCAL,
            mass: M,
            spin: 0.0,
            max_steps: 512,
            escape_r: RENDER_ESCAPE_R,
            disk_in: DISK_INNER_R,
            disk_out: DISK_OUTER_R,
            disk_temp: DISK_T_PEAK,
            disk_gain: DISK_GAIN,
            exposure: HDR_EXPOSURE,
        }
    }
}

/// Resultado de trazado de un píxel en `f64`.
#[derive(Debug, Clone, Copy)]
pub struct PixelSample {
    pub captured: bool,
    pub escaped: bool,
    pub min_r: f64,
    pub steps: usize,
    pub disk_crossings: u32,
    pub hdr_rgb: [f64; 3],
}

/// Métricas de sombra equivalentes a `bh-native --probe`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ShadowMetrics {
    pub black_frac: f64,
    pub black_cx: f64,
    pub black_cy: f64,
    pub shadow_left: i32,
    pub shadow_right: i32,
}

/// Métricas de comparación de imágenes ($L_2$ RMSE, $L_\infty$ error máximo, MAE).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ImageDiffMetrics {
    pub l2_rmse: f64,
    pub l_inf_max: f64,
    pub mean_abs_err: f64,
    pub pixel_count: usize,
}

/// Imagen *golden* producida por `bh-ref-cpu` en `f64`.
#[derive(Debug, Clone)]
pub struct RefImage {
    pub width: u32,
    pub height: u32,
    pub pixels: Vec<PixelSample>,
}

fn look_at_basis(pos: Vec3, target: Vec3, up: Vec3) -> (Vec3, Vec3, Vec3) {
    let fwd = v_norm_or_zero(v_sub(target, pos));
    let right = v_norm_or_zero(v_cross(fwd, up));
    let upv = v_cross(right, fwd);
    (right, upv, fwd)
}

#[inline]
fn aces_f64(x: f64) -> f64 {
    let v = x.max(0.0);
    ((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)).clamp(0.0, 1.0)
}

/// Emisión analítica del disco en cruce ecuatorial (`f64` puro, Novikov–Thorne + Planck + `g⁴`).
fn disk_crossing_emit(
    hit_pos: Vec3,
    hz: f64,
    cfg: &RefRenderConfig,
) -> [f64; 3] {
    let r = (hit_pos[0] * hit_pos[0] + hit_pos[1] * hit_pos[1]).sqrt();
    if r < cfg.disk_in || r > cfg.disk_out {
        return [0.0, 0.0, 0.0];
    }
    let b = -hz;
    let g = disk_g_factor_kerr(r, cfg.spin, cfg.mass, b)
        .unwrap_or(0.0)
        .clamp(0.0, 10.0);
    let shape_peak = (36.0_f64 / 49.0).powi(3) * (1.0 / 7.0);
    let ratio = (cfg.disk_in / r).clamp(0.0, 1.0);
    let shape = ratio.powi(3) * (1.0 - ratio.sqrt());
    let temp = cfg.disk_temp * (shape / shape_peak).max(0.0).powf(0.25);
    let t_obs = (g * temp).max(200.0);
    let hue = planck_band_rgb(t_obs, 64);
    let intensity = g.powi(4) * (shape / shape_peak) * cfg.disk_gain;
    [hue[0] * intensity, hue[1] * intensity, hue[2] * intensity]
}

fn trace_pixel(
    x: u32,
    y: u32,
    cfg: &RefRenderConfig,
    basis: &(Vec3, Vec3, Vec3),
    horizon_r: f64,
) -> PixelSample {
    let w = f64::from(cfg.width);
    let h = f64::from(cfg.height);
    let aspect = w / h;
    let ndc_x = (((f64::from(x) + 0.5) / w) * 2.0 - 1.0) * aspect;
    let ndc_y = 1.0 - ((f64::from(y) + 0.5) / h) * 2.0;

    let (right, up, fwd) = *basis;
    let vel0 = v_norm_or_zero([
        right[0] * ndc_x + up[0] * ndc_y + fwd[0] * cfg.focal,
        right[1] * ndc_x + up[1] * ndc_y + fwd[1] * cfg.focal,
        right[2] * ndc_x + up[2] * ndc_y + fwd[2] * cfg.focal,
    ]);

    let cv = v_cross(cfg.cam_pos, vel0);
    let b2 = v_dot(cv, cv);
    let hz = cv[2];

    let mut s = [
        cfg.cam_pos[0],
        cfg.cam_pos[1],
        cfg.cam_pos[2],
        vel0[0],
        vel0[1],
        vel0[2],
    ];
    let mut min_r = v_len(cfg.cam_pos);
    let mut steps = 0usize;
    let mut captured = false;
    let mut escaped = false;
    let mut disk_crossings = 0u32;
    let mut hdr_rgb = [0.0_f64; 3];
    let mut trans = 1.0_f64;

    while steps < cfg.max_steps {
        let p_prev = [s[0], s[1], s[2]];
        let r = v_len(p_prev);
        if r < horizon_r {
            captured = true;
            break;
        }
        let v_prev = [s[3], s[4], s[5]];
        if r > cfg.escape_r && v_dot(p_prev, v_prev) > 0.0 {
            escaped = true;
            break;
        }

        let dt = (RENDER_DT_COEFF * r).clamp(RENDER_DT_MIN, RENDER_DT_MAX);
        let Ok(next) = step_array(s, dt, |st| {
            let a = photon_accel_b2([st[0], st[1], st[2]], b2, cfg.mass)?;
            Ok([st[3], st[4], st[5], a[0], a[1], a[2]])
        }) else {
            captured = true;
            break;
        };
        s = next;
        steps += 1;

        let p_now = [s[0], s[1], s[2]];
        let r_now = v_len(p_now);
        if r_now < min_r {
            min_r = r_now;
        }

        // Cruce del plano ecuatorial z = 0 para disco delgado analítico de referencia.
        if (p_prev[2] > 0.0 && p_now[2] <= 0.0) || (p_prev[2] < 0.0 && p_now[2] >= 0.0) {
            let dz = p_now[2] - p_prev[2];
            if dz.abs() > 1e-15 {
                let t = (-p_prev[2] / dz).clamp(0.0, 1.0);
                let hit = [
                    p_prev[0] + t * (p_now[0] - p_prev[0]),
                    p_prev[1] + t * (p_now[1] - p_prev[1]),
                    0.0,
                ];
                let em = disk_crossing_emit(hit, hz, cfg);
                if em[0] + em[1] + em[2] > 0.0 {
                    disk_crossings += 1;
                    hdr_rgb[0] += em[0] * trans;
                    hdr_rgb[1] += em[1] * trans;
                    hdr_rgb[2] += em[2] * trans;
                    trans *= 0.25;
                }
            }
        }
    }

    PixelSample {
        captured,
        escaped,
        min_r,
        steps,
        disk_crossings,
        hdr_rgb,
    }
}

/// Renderiza una imagen de referencia `f64` en paralelo por filas usando `rayon`.
pub fn render_reference_cpu(cfg: &RefRenderConfig) -> RefImage {
    let basis = look_at_basis(cfg.cam_pos, cfg.cam_target, cfg.world_up);
    let horizon_r = if cfg.spin > 0.0 {
        kerr_horizon_r(cfg.spin, cfg.mass).unwrap_or(RS * cfg.mass)
    } else {
        2.0 * cfg.mass
    };
    let w = cfg.width;
    let h = cfg.height;

    let rows: Vec<Vec<PixelSample>> = (0..h)
        .into_par_iter()
        .map(|y| {
            let mut row = Vec::with_capacity(w as usize);
            for x in 0..w {
                row.push(trace_pixel(x, y, cfg, &basis, horizon_r));
            }
            row
        })
        .collect();

    let mut pixels = Vec::with_capacity((w * h) as usize);
    for row in rows {
        pixels.extend(row);
    }
    RefImage {
        width: w,
        height: h,
        pixels,
    }
}

impl RefImage {
    /// Calcula métricas de sombra (`black_frac`, centroide, borde en fila central).
    pub fn shadow_metrics(&self) -> ShadowMetrics {
        let w = self.width as usize;
        let h = self.height as usize;
        let n = (w * h) as f64;
        let mut shadow: u64 = 0;
        let mut cx = 0.0;
        let mut cy = 0.0;
        for y in 0..h {
            for x in 0..w {
                if self.pixels[y * w + x].captured {
                    shadow += 1;
                    cx += x as f64;
                    cy += (h - 1 - y) as f64; // misma convención bottom-up que probe
                }
            }
        }
        let black_frac = (shadow as f64) / n;
        let black_cx = if shadow == 0 {
            0.0
        } else {
            (cx / (shadow as f64) / (w as f64)) * 2.0 - 1.0
        };
        let black_cy = if shadow == 0 {
            0.0
        } else {
            (cy / (shadow as f64) / (h as f64)) * 2.0 - 1.0
        };

        let py = h / 2;
        let mut shadow_left = -1i32;
        let mut shadow_right = -1i32;
        for x in 0..w {
            if self.pixels[py * w + x].captured {
                if shadow_left == -1 {
                    shadow_left = x as i32;
                }
                shadow_right = x as i32;
            }
        }
        ShadowMetrics {
            black_frac,
            black_cx,
            black_cy,
            shadow_left,
            shadow_right,
        }
    }

    /// Convierte el framebuffer HDR `f64` a RGBA8 tonemappeado (ACES).
    pub fn to_tonemapped_rgba8(&self, exposure: f64) -> Vec<u8> {
        let mut out = Vec::with_capacity(self.pixels.len() * 4);
        for px in &self.pixels {
            let r = (aces_f64(px.hdr_rgb[0] * exposure) * 255.0).round() as u8;
            let g = (aces_f64(px.hdr_rgb[1] * exposure) * 255.0).round() as u8;
            let b = (aces_f64(px.hdr_rgb[2] * exposure) * 255.0).round() as u8;
            out.extend_from_slice(&[r, g, b, 255]);
        }
        out
    }

    /// Exporta el framebuffer HDR en formato binario compacto `"BHHDR001"` + `width, height` + `RGBA f32`.
    pub fn write_hdr_bin(&self, path: &Path) -> Result<(), String> {
        let file = File::create(path).map_err(|e| format!("create {}: {e}", path.display()))?;
        let mut w = BufWriter::new(file);
        w.write_all(b"BHHDR001")
            .and_then(|_| w.write_all(&self.width.to_le_bytes()))
            .and_then(|_| w.write_all(&self.height.to_le_bytes()))
            .map_err(|e| format!("header write: {e}"))?;
        for px in &self.pixels {
            let a = if px.captured { 0.0_f32 } else { 1.0_f32 };
            for c in [
                px.hdr_rgb[0] as f32,
                px.hdr_rgb[1] as f32,
                px.hdr_rgb[2] as f32,
                a,
            ] {
                w.write_all(&c.to_le_bytes())
                    .map_err(|e| format!("pixel write: {e}"))?;
            }
        }
        Ok(())
    }

    /// Exporta la imagen tonemappeada ACES a PNG RGBA8.
    pub fn write_png(&self, path: &Path, exposure: f64) -> Result<(), String> {
        let rgba = self.to_tonemapped_rgba8(exposure);
        let file = File::create(path).map_err(|e| format!("create {}: {e}", path.display()))?;
        let writer = BufWriter::new(file);
        let mut encoder = png::Encoder::new(writer, self.width, self.height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut png_writer = encoder
            .write_header()
            .map_err(|e| format!("PNG header: {e}"))?;
        png_writer
            .write_image_data(&rgba)
            .map_err(|e| format!("PNG data: {e}"))?;
        Ok(())
    }
}

/// Calcula error $L_2$ (RMSE), $L_\infty$ (máximo absoluto) y MAE normalizados en `[0, 1]` entre dos buffers RGBA8.
pub fn compare_rgba8(ref_rgba: &[u8], test_rgba: &[u8]) -> Result<ImageDiffMetrics, String> {
    if ref_rgba.len() != test_rgba.len() || !ref_rgba.len().is_multiple_of(4) {
        return Err(format!(
            "tamaños incompatibles: ref={} test={}",
            ref_rgba.len(),
            test_rgba.len()
        ));
    }
    let pixel_count = ref_rgba.len() / 4;
    if pixel_count == 0 {
        return Ok(ImageDiffMetrics {
            l2_rmse: 0.0,
            l_inf_max: 0.0,
            mean_abs_err: 0.0,
            pixel_count: 0,
        });
    }
    let mut sum_sq = 0.0_f64;
    let mut sum_abs = 0.0_f64;
    let mut max_abs = 0.0_f64;
    let channels = (pixel_count * 3) as f64;
    for (r_px, t_px) in ref_rgba
        .as_chunks::<4>()
        .0
        .iter()
        .zip(test_rgba.as_chunks::<4>().0.iter())
    {
        for c in 0..3 {
            let d = (f64::from(r_px[c]) - f64::from(t_px[c])).abs() / 255.0;
            sum_sq += d * d;
            sum_abs += d;
            if d > max_abs {
                max_abs = d;
            }
        }
    }
    Ok(ImageDiffMetrics {
        l2_rmse: (sum_sq / channels).sqrt(),
        l_inf_max: max_abs,
        mean_abs_err: sum_abs / channels,
        pixel_count,
    })
}

#[cfg(test)]
// Hecho por Favián M. Ramírez E. - 201810309
mod tests {
    use super::*;

    #[test]
    fn cpu_f64_reference_matches_schwarzschild_shadow_baseline() {
        // Resolución reducida proporcional a 780x441 (195x110) para test rápido en debug (<0.5s).
        let cfg = RefRenderConfig::default_for_size(195, 110);
        let img = render_reference_cpu(&cfg);
        let m = img.shadow_metrics();
        assert!(
            (m.black_frac - 0.0401).abs() < 0.005,
            "black_frac CPU f64={:.4} fuera de 0.0401 ±0.005",
            m.black_frac
        );
        assert!(m.black_cx.abs() < 0.03 && m.black_cy.abs() < 0.03);
        let rgba = img.to_tonemapped_rgba8(cfg.exposure);
        let diff = compare_rgba8(&rgba, &rgba).unwrap();
        assert_eq!(diff.l2_rmse, 0.0);
        assert_eq!(diff.l_inf_max, 0.0);
    }
}
