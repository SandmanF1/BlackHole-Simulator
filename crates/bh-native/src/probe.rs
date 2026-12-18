//! Sonda headless `wgpu` para paridad visual contra la baseline 780×580
//! (`frac ≈ 0.0401`, borde `[324, 455]`, disco `0.5380`, spin ratio `3.58`) y exportación PNG.

use std::fs::File;
use std::io::BufWriter;
use std::path::Path;
use std::sync::mpsc;
use std::time::Instant;

use bh_physics::config::{AA_SUPERSAMPLE_DEFAULT, B_CRIT, CAM_POS, CAM_WORLD_UP, M, RENDER_FOCAL};
use bh_physics::kerr::horizon_r as kerr_horizon_r;
use bh_physics::vec::{v_cross, v_dot, v_len, v_norm_or_zero};
use bh_render::camera::look_at;
use bh_render::pipeline::{
    create_offscreen_target, encode_readback, encode_readback_3d, half_to_f32, strip_row_padding,
    ReadbackBuffer, Renderer,
};
use bh_render::fluid3d::{dt_for_dims, FLUID3D_R_XY, FLUID3D_R_Z};
use bh_render::uniforms::SceneUniforms;

/// Métricas de un frame renderizado (paridad exacta con `publishMask` de `src/frontend/main.js`).
#[derive(Debug, Clone, Copy)]
pub struct FrameMetrics {
    pub width: u32,
    pub height: u32,
    pub bg_max: f64,
    pub disk_frac: f64,
    pub disk_contrast: f64,
    pub black_frac: f64,
    pub black_cx: f64,
    pub black_cy: f64,
    pub shadow_left: i32,
    pub shadow_right: i32,
}

/// Resultado completo de la batería de sondas baseline (default + disco + spin 0.999).
#[derive(Debug, Clone)]
pub struct ProbeReport {
    pub adapter_name: String,
    pub backend: String,
    pub baseline: FrameMetrics,
    pub disk: FrameMetrics,
    pub spin: FrameMetrics,
    pub spin_l: i32,
    pub spin_r: i32,
    pub spin_ratio: f64,
}

pub struct HeadlessGpu {
    pub adapter_name: String,
    pub backend: String,
    pub device: wgpu::Device,
    pub queue: wgpu::Queue,
}

/// Inicializa un dispositivo `wgpu` headless (Vulkan nativo por defecto; fallback software si se solicita o falla hardware).
pub fn init_headless_gpu(force_software: bool) -> Result<HeadlessGpu, String> {
    let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
    let adapter = if force_software {
        pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::LowPower,
            force_fallback_adapter: true,
            ..wgpu::RequestAdapterOptions::default()
        }))
        .map_err(|e| format!("Sin adaptador fallback software: {e}"))?
    } else {
        match pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance,
            force_fallback_adapter: false,
            ..wgpu::RequestAdapterOptions::default()
        })) {
            Ok(a) => a,
            Err(_) => pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::LowPower,
                force_fallback_adapter: true,
                ..wgpu::RequestAdapterOptions::default()
            }))
            .map_err(|e| format!("Sin adaptador GPU ni fallback software: {e}"))?,
        }
    };

    let info = adapter.get_info();
    let (device, queue) = pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor {
        label: Some("bh-headless-device"),
        required_features: wgpu::Features::empty(),
        required_limits: wgpu::Limits::default(),
        memory_hints: wgpu::MemoryHints::default(),
        experimental_features: wgpu::ExperimentalFeatures::disabled(),
        trace: wgpu::Trace::Off,
    }))
    .map_err(|e| format!("request_device falló: {e}"))?;

    Ok(HeadlessGpu {
        adapter_name: info.name,
        backend: format!("{:?}", info.backend),
        device,
        queue,
    })
}

fn map_readback_sync(device: &wgpu::Device, rb: &ReadbackBuffer) -> Result<Vec<u8>, String> {
    let slice = rb.buffer.slice(..);
    let (tx, rx) = mpsc::channel();
    slice.map_async(wgpu::MapMode::Read, move |res| {
        let _ = tx.send(res);
    });
    device
        .poll(wgpu::PollType::wait_indefinitely())
        .map_err(|e| format!("device.poll falló: {e}"))?;
    rx.recv()
        .map_err(|e| format!("map_async channel error: {e}"))?
        .map_err(|e| format!("map_async falló: {e}"))?;
    let data = slice
        .get_mapped_range()
        .map_err(|e| format!("get_mapped_range falló: {e}"))?;
    let out = strip_row_padding(
        &data,
        rb.width,
        rb.height,
        rb.bytes_per_texel,
        rb.bytes_per_row,
    );
    drop(data);
    rb.buffer.unmap();
    Ok(out)
}

fn render_and_measure(
    gpu: &HeadlessGpu,
    renderer: &Renderer,
    width: u32,
    height: u32,
    uniforms: &SceneUniforms,
    disk_view: bool,
) -> Result<(FrameMetrics, Vec<u8>), String> {
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-probe-out",
    );

    let mut encoder = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-probe-encoder"),
        });
    renderer.render_to_view(&gpu.queue, &mut encoder, &out_view, uniforms);

    let img_rb = encode_readback(&gpu.device, &mut encoder, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let mask_rb = encode_readback(&gpu.device, &mut encoder, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(encoder.finish()));

    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let mask_bytes = map_readback_sync(&gpu.device, &mask_rb)?;

    // Métricas RGB8 (paridad con publishMask de src/frontend/main.js).
    let n = (width * height) as f64;
    let mut bg_max: u8 = 0;
    let mut lit: u32 = 0;
    let mut hist = [0u32; 256];
    for px in img.as_chunks::<4>().0 {
        let m = px[0].max(px[1]).max(px[2]);
        if m > bg_max {
            bg_max = m;
        }
        if disk_view && m > 8 {
            lit += 1;
            hist[m as usize] += 1;
        }
    }

    let disk_frac = if disk_view { f64::from(lit) / n } else { 0.0 };
    let disk_contrast = if disk_view && lit > 0 {
        let half = lit >> 1;
        let top = lit - (lit / 100).max(1);
        let mut acc = 0u32;
        let mut p50 = 0u32;
        let mut p99 = 0u32;
        for (v, &cnt) in hist.iter().enumerate().skip(1) {
            acc += cnt;
            if p50 == 0 && acc > half {
                p50 = v as u32;
            }
            if acc > top {
                p99 = v as u32;
                break;
            }
        }
        f64::from(p99.saturating_sub(p50)) / 255.0
    } else {
        0.0
    };

    // Máscara de sombra: alpha half-float del target de escena (< 0.5 => capturado).
    let mw = sw as usize;
    let mh = sh as usize;
    let mn = (mw * mh) as f64;
    let is_shadow = |x: usize, y: usize| -> bool {
        // Convención bottom-up igual que publishMask (WebGPU top-down -> invertimos y para cy).
        let row = mh - 1 - y;
        let off = (row * mw + x) * 8 + 6; // canal alpha = 4º u16 = offset +6 bytes
        let h = u16::from_le_bytes([mask_bytes[off], mask_bytes[off + 1]]);
        half_to_f32(h) < 0.5
    };

    let mut shadow: u64 = 0;
    let mut cx: f64 = 0.0;
    let mut cy: f64 = 0.0;
    for y in 0..mh {
        for x in 0..mw {
            if is_shadow(x, y) {
                shadow += 1;
                cx += x as f64;
                cy += y as f64;
            }
        }
    }
    let black_frac = (shadow as f64) / mn;
    let black_cx = if shadow == 0 {
        0.0
    } else {
        (cx / (shadow as f64) / (mw as f64)) * 2.0 - 1.0
    };
    let black_cy = if shadow == 0 {
        0.0
    } else {
        (cy / (shadow as f64) / (mh as f64)) * 2.0 - 1.0
    };

    let py = mh >> 1;
    let mut shadow_left: i32 = -1;
    let mut shadow_right: i32 = -1;
    for x in 0..mw {
        if is_shadow(x, py) {
            if shadow_left == -1 {
                shadow_left = x as i32;
            }
            shadow_right = x as i32;
        }
    }

    Ok((
        FrameMetrics {
            width,
            height,
            bg_max: f64::from(bg_max) / 255.0,
            disk_frac,
            disk_contrast,
            black_frac,
            black_cx,
            black_cy,
            shadow_left,
            shadow_right,
        },
        img,
    ))
}

/// Exporta un buffer RGBA8 contiguo a archivo PNG.
pub fn write_png(path: &Path, width: u32, height: u32, rgba: &[u8]) -> Result<(), String> {
    let file = File::create(path).map_err(|e| format!("No se pudo crear {}: {e}", path.display()))?;
    let writer = BufWriter::new(file);
    let mut encoder = png::Encoder::new(writer, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut png_writer = encoder
        .write_header()
        .map_err(|e| format!("PNG header error: {e}"))?;
    png_writer
        .write_image_data(rgba)
        .map_err(|e| format!("PNG write error: {e}"))?;
    Ok(())
}

/// Ejecuta la batería completa de paridad visual (baseline, disco y spin 0.999).
pub fn run_probe_suite(
    width: u32,
    height: u32,
    force_software: bool,
    png_out: Option<&Path>,
) -> Result<ProbeReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        AA_SUPERSAMPLE_DEFAULT,
    );

    // Run 1: Baseline Schwarzschild (a*=0, campos=[26,0,5], disk_view=0)
    let u_base = SceneUniforms::default_for_resolution(width, height);
    let (baseline, base_rgba) =
        render_and_measure(&gpu, &renderer, width, height, &u_base, false)?;
    if let Some(path) = png_out {
        write_png(path, width, height, &base_rgba)?;
    }

    // Run 2: Disco (disk_view=1, a*=0, campos=[26,0,5])
    let mut u_disk = u_base;
    u_disk.u_disk_view = 1.0;
    let (disk, _) = render_and_measure(&gpu, &renderer, width, height, &u_disk, true)?;

    // Run 3: Spin ecuatorial (a*=0.999, disk_view=1, campos=[26,0,0], uHorizonR = r_h(a*))
    let mut u_spin = u_base;
    let spin_pos = [26.0_f64, 0.0, 0.0];
    let spin_basis = look_at(spin_pos, [0.0, 0.0, 0.0], CAM_WORLD_UP)
        .map_err(|e| format!("look_at spin: {e}"))?;
    let spin_horizon = kerr_horizon_r(0.999, M).map_err(|e| format!("kerr_horizon_r: {e}"))?;
    u_spin.u_cam_pos = [26.0, 0.0, 0.0];
    u_spin.u_cam_basis = SceneUniforms::pack_basis(&spin_basis);
    u_spin.u_horizon_r = spin_horizon as f32;
    u_spin.u_disk_view = 1.0;
    u_spin.u_spin = 0.999;
    let (spin, _) = render_and_measure(&gpu, &renderer, width, height, &u_spin, true)?;

    let center_x = (width / 2) as i32;
    let spin_l = (center_x - spin.shadow_left).abs();
    let spin_r = (spin.shadow_right - center_x).abs();
    let mn = spin_l.min(spin_r);
    let mx = spin_l.max(spin_r);
    let spin_ratio = if mn > 0 {
        f64::from(mx) / f64::from(mn)
    } else {
        0.0
    };

    Ok(ProbeReport {
        adapter_name: gpu.adapter_name,
        backend: gpu.backend,
        baseline,
        disk,
        spin,
        spin_l,
        spin_r,
        spin_ratio,
    })
}

/// Borde analítico exacto de la sombra Schwarzschild en la fila central (port de `tools/shadow-edge.mjs`).
pub fn analytical_shadow_edge(width: u32, height: u32) -> (f64, f64) {
    let w = f64::from(width);
    let h = f64::from(height);
    let basis = look_at(CAM_POS, [0.0, 0.0, 0.0], CAM_WORLD_UP).expect("CAM_POS válido");
    let right = [basis[0], basis[1], basis[2]];
    let fwd = [basis[6], basis[7], basis[8]];
    let r_obs = v_len(CAM_POS);
    let b_crit2 = B_CRIT * B_CRIT;
    let b_edge2 = b_crit2 / (1.0 + (2.0 * M * b_crit2) / (r_obs * r_obs * r_obs));

    let b2_of_pixel = |k: f64| -> f64 {
        let ndc_x = ((k + 0.5) / w) * 2.0 - 1.0;
        let sx = ndc_x * (w / h);
        let v = v_norm_or_zero([
            right[0] * sx + fwd[0] * RENDER_FOCAL,
            right[1] * sx + fwd[1] * RENDER_FOCAL,
            right[2] * sx + fwd[2] * RENDER_FOCAL,
        ]);
        let c = v_cross(CAM_POS, v);
        v_dot(c, c)
    };

    // Bisección lado izquierdo [0, w/2]
    let mut lo = 0.0;
    let mut hi = w * 0.5;
    for _ in 0..64 {
        let mid = 0.5 * (lo + hi);
        if b2_of_pixel(mid) < b_edge2 {
            hi = mid;
        } else {
            lo = mid;
        }
    }
    let left = 0.5 * (lo + hi);

    // Bisección lado derecho [w/2, w - 1]
    let mut lo = w * 0.5;
    let mut hi = w - 1.0;
    for _ in 0..64 {
        let mid = 0.5 * (lo + hi);
        if b2_of_pixel(mid) < b_edge2 {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    let right_edge = 0.5 * (lo + hi);
    (left, right_edge)
}

/// Resultado de benchmark headless de N frames del pipeline completo HDR de 5 pasadas.
#[derive(Debug, Clone)]
pub struct BenchReport {
    pub adapter_name: String,
    pub backend: String,
    pub width: u32,
    pub height: u32,
    pub frames: u32,
    pub total_ms: f64,
    pub avg_ms: f64,
    pub fps: f64,
}

/// Ejecuta `frames` frames consecutivos del pipeline HDR completo (con warmup previo) y mide FPS/ms reales.
pub fn run_benchmark(
    width: u32,
    height: u32,
    frames: u32,
    force_software: bool,
) -> Result<BenchReport, String> {
    run_benchmark_mode(width, height, frames, 0, force_software)
}

/// Benchmark headless para cualquiera de los 3 modos (`0` = analítico, `1` = GRMHD 4D, `2` = Fluido 2D).
pub fn run_benchmark_mode(
    width: u32,
    height: u32,
    frames: u32,
    mode: u32,
    force_software: bool,
) -> Result<BenchReport, String> {
    let frames = frames.max(1);
    let gpu = init_headless_gpu(force_software)?;
    let bench_aa = if mode == 4 {
        bh_physics::config::QUALITY_PRESETS[2].aa
    } else {
        AA_SUPERSAMPLE_DEFAULT
    };
    let mut renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        bench_aa,
    );
    let hdr = renderer.grmhd_header();
    let (_tex, view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-bench-out",
    );
    let mut uniforms = SceneUniforms::default_for_resolution(width, height);
    uniforms.u_grmhd_enabled = if mode <= 2 { mode as f32 } else { 0.0 };
    uniforms.u_grmhd_params = [hdr.r_min, hdr.r_max, hdr.temp_scale_k, 1.1];
    if mode == 1 {
        uniforms.u_spin = hdr.spin_a;
        uniforms.u_horizon_r = kerr_horizon_r(f64::from(hdr.spin_a), M)
            .map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
    } else if mode == 3 || mode == 4 {
        uniforms.u_spin = 0.95;
        uniforms.u_horizon_r =
            kerr_horizon_r(0.95, M).map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
        uniforms.u_jet_params = [1.0, 6.0, 0.16, 1.4];
        if mode == 4 {
            uniforms.u_steps = bh_physics::config::QUALITY_PRESETS[2].steps as i32;
        }
    } else if mode == 5 {
        // Analítico → Texturizado con disco exterior amplio (73 M).
        uniforms.u_grmhd_blend[2] = 1.0;
        uniforms.u_disk_out = 73.0;
    } else if mode == 6 {
        // Fluido 3D: Nube turbulenta, 128×48, 2 pasos/frame.
        uniforms.u_grmhd_enabled = 3.0;
        uniforms.u_grmhd_params = [FLUID3D_R_XY, FLUID3D_R_Z, 0.0, 0.45];
        uniforms.u_grmhd_blend[2] = 0.0;
        uniforms.u_spin = 0.7;
        uniforms.u_horizon_r = kerr_horizon_r(0.7, M).map_err(|e| format!("kerr_horizon_r: {e}"))?
            as f32;
        renderer
            .fluid3d_mut()
            .reset(&gpu.device, &gpu.queue, 0, 0.7, 5.0 / 3.0);
        renderer.fluid3d_mut().pack(&gpu.device, &gpu.queue);
    }

    // Warmup (2 frames) para estabilizar caches y pipelines en GPU.
    let dt3d = dt_for_dims(renderer.fluid3d().dims());
    for _ in 0..2 {
        if mode == 2 {
            renderer
                .fluid2d()
                .step(&gpu.device, &gpu.queue, 0.2, 0.0, 0.5, 0.06, 0.35, true, None);
        } else if mode == 6 {
            renderer.fluid3d_mut().step(
                &gpu.device,
                &gpu.queue,
                dt3d,
                0.7,
                0.35,
                5.0 / 3.0,
            );
            renderer.fluid3d_mut().pack(&gpu.device, &gpu.queue);
        }
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
        renderer.render_to_view(&gpu.queue, &mut enc, &view, &uniforms);
        gpu.queue.submit(Some(enc.finish()));
    }
    gpu.device
        .poll(wgpu::PollType::wait_indefinitely())
        .map_err(|e| format!("warmup poll error: {e}"))?;

    let t0 = Instant::now();
    for i in 0..frames {
        uniforms.u_time = (i as f32) * 0.2;
        if mode == 1 {
            uniforms.u_grmhd_blend = [((i as f32) * 0.05).fract(), 12.0, 0.0, 0.0];
        } else if mode == 2 {
            renderer.fluid2d().step(
                &gpu.device,
                &gpu.queue,
                0.2,
                (i as f32) * 0.2,
                0.5,
                0.06,
                0.35,
                true,
                None,
            );
        } else if mode == 6 {
            for _ in 0..2 {
                renderer.fluid3d_mut().step(
                    &gpu.device,
                    &gpu.queue,
                    dt3d,
                    0.7,
                    0.35,
                    5.0 / 3.0,
                );
            }
            renderer.fluid3d_mut().pack(&gpu.device, &gpu.queue);
        }
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
        renderer.render_to_view(&gpu.queue, &mut enc, &view, &uniforms);
        gpu.queue.submit(Some(enc.finish()));
    }
    gpu.device
        .poll(wgpu::PollType::wait_indefinitely())
        .map_err(|e| format!("bench poll error: {e}"))?;
    let total_ms = t0.elapsed().as_secs_f64() * 1000.0;
    let avg_ms = total_ms / f64::from(frames);
    let fps = if avg_ms > 0.0 { 1000.0 / avg_ms } else { 0.0 };

    Ok(BenchReport {
        adapter_name: gpu.adapter_name,
        backend: gpu.backend,
        width,
        height,
        frames,
        total_ms,
        avg_ms,
        fps,
    })
}

/// Resultado de diagnóstico de estabilidad numérica en el target HDR y compose final.
#[derive(Debug, Clone, Copy)]
pub struct StabilityReport {
    pub scene_non_finite_pixels: usize,
    pub upper_arc_lit_pixels: usize,
    pub max_hdr_channel: f32,
}

/// Renderiza un frame con `(spin, steps)` y verifica ausencia de NaN/Inf y continuidad del arco superior.
pub fn probe_kerr_stability(
    width: u32,
    height: u32,
    spin: f64,
    steps: i32,
    force_software: bool,
    png_out: Option<&Path>,
) -> Result<StabilityReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        AA_SUPERSAMPLE_DEFAULT,
    );
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = spin as f32;
    u.u_steps = steps;
    u.u_horizon_r = if spin > 0.0 {
        kerr_horizon_r(spin, M).map_err(|e| format!("kerr_horizon_r: {e}"))? as f32
    } else {
        bh_physics::config::RS as f32
    };

    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-stab-out",
    );
    let mut encoder = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-stab-enc"),
        });
    renderer.render_to_view(&gpu.queue, &mut encoder, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut encoder, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let scene_rb = encode_readback(&gpu.device, &mut encoder, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(encoder.finish()));

    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let hdr = map_readback_sync(&gpu.device, &scene_rb)?;
    if let Some(path) = png_out {
        write_png(path, width, height, &img)?;
    }

    let mut scene_non_finite_pixels = 0usize;
    let mut max_hdr_channel = 0.0_f32;
    for px in hdr.as_chunks::<8>().0 {
        let mut bad = false;
        for c in 0..4 {
            let h = u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]);
            let v = half_to_f32(h);
            if !v.is_finite() {
                bad = true;
            } else if c < 3 && v > max_hdr_channel {
                max_hdr_channel = v;
            }
        }
        if bad {
            scene_non_finite_pixels += 1;
        }
    }

    // Arco superior del disco (mitad superior del frame, banda central horizontal).
    let w = width as usize;
    let h = height as usize;
    let mut upper_arc_lit_pixels = 0usize;
    for y in (h / 6)..(h / 2) {
        for x in (w / 4)..(3 * w / 4) {
            let off = (y * w + x) * 4;
            let m = img[off].max(img[off + 1]).max(img[off + 2]);
            if m > 16 {
                upper_arc_lit_pixels += 1;
            }
        }
    }

    Ok(StabilityReport {
        scene_non_finite_pixels,
        upper_arc_lit_pixels,
        max_hdr_channel,
    })
}

/// Reporte de sonda headless del volumen 3D GRMHD `.bhvol` (R7.2/R7.3).
#[derive(Debug, Clone)]
pub struct GrmhdProbeReport {
    pub scene_non_finite_pixels: usize,
    pub lit_pixels: usize,
    pub total_pixels: usize,
    pub dark_sky_frac: f64,
    pub black_frac: f64,
    pub div_b_max: f32,
    pub regime_label: &'static str,
}

/// Simula la secuencia en vivo de `app.rs` (arrancar en modo analítico, renderizar un frame,
/// activar el toggle GRMHD 3D en vivo, renderizar el siguiente frame) y valida ausencia de
/// NaN/Inf, fondo oscuro de cielo, sombra del horizonte y emisión volumétrica acotada.
pub fn probe_grmhd_volume(
    width: u32,
    height: u32,
    force_software: bool,
    out_png: Option<&Path>,
) -> Result<GrmhdProbeReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let hdr = renderer.grmhd_header();

    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-grmhd-out",
    );

    // Frame 1: modo analítico por defecto (igual que arranque de app.rs)
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = hdr.spin_a;
    u.u_horizon_r = kerr_horizon_r(f64::from(hdr.spin_a), M)
        .map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
    u.u_grmhd_enabled = 0.0;
    {
        let mut enc1 = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-grmhd-analytic-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc1, &out_view, &u);
        gpu.queue.submit(Some(enc1.finish()));
    }

    // Frame 2: activar toggle GRMHD en vivo sobre el mismo Renderer
    u.u_grmhd_enabled = 1.0;
    u.u_grmhd_params = [hdr.r_min, hdr.r_max, hdr.temp_scale_k, 1.1];
    let mut encoder = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-grmhd-enc"),
        });
    renderer.render_to_view(&gpu.queue, &mut encoder, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut encoder, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let scene_rb = encode_readback(&gpu.device, &mut encoder, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(encoder.finish()));

    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let hdr_raw = map_readback_sync(&gpu.device, &scene_rb)?;
    if let Some(path) = out_png {
        write_png(path, width, height, &img)?;
    }

    let mut scene_non_finite_pixels = 0usize;
    let mut captured_px = 0usize;
    let total_pixels = (width as usize) * (height as usize);
    for px in hdr_raw.as_chunks::<8>().0 {
        let mut bad = false;
        let mut alpha = 1.0_f32;
        for c in 0..4 {
            let bits = u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]);
            let v = half_to_f32(bits);
            if !v.is_finite() {
                bad = true;
            } else if c == 3 {
                alpha = v;
            }
        }
        if bad {
            scene_non_finite_pixels += 1;
        }
        if alpha < 0.5 {
            captured_px += 1;
        }
    }

    let mut lit_pixels = 0usize;
    let mut dark_sky_px = 0usize;
    for px in img.as_chunks::<4>().0 {
        let m = px[0].max(px[1]).max(px[2]);
        if m > 20 {
            lit_pixels += 1;
        }
        if m < 25 {
            dark_sky_px += 1;
        }
    }

    Ok(GrmhdProbeReport {
        scene_non_finite_pixels,
        lit_pixels,
        total_pixels,
        dark_sky_frac: dark_sky_px as f64 / total_pixels.max(1) as f64,
        black_frac: captured_px as f64 / total_pixels.max(1) as f64,
        div_b_max: hdr.div_b_max,
        regime_label: hdr.regime_label(),
    })
}

/// Centroide horizontal de luminosidad (`< 0` = lado izquierdo más brillante, `> 0` = derecho)
/// para verificar paridad de beaming Doppler entre disco analítico y GRMHD (R7.4).
pub fn probe_beaming_parity(
    width: u32,
    height: u32,
    spin: f64,
    force_software: bool,
) -> Result<(f64, f64), String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let hdr = renderer.grmhd_header();
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-beam-out",
    );

    let render_cx = |grmhd: bool| -> Result<f64, String> {
        let mut u = SceneUniforms::default_for_resolution(width, height);
        u.u_spin = spin as f32;
        u.u_horizon_r = kerr_horizon_r(spin, M)
            .map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
        u.u_grmhd_enabled = if grmhd { 1.0 } else { 0.0 };
        u.u_grmhd_params = [hdr.r_min, hdr.r_max, hdr.temp_scale_k, 1.1];
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-beam-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
        let rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
        gpu.queue.submit(Some(enc.finish()));
        let img = map_readback_sync(&gpu.device, &rb)?;

        let mut sum_w = 0.0_f64;
        let mut sum_xw = 0.0_f64;
        let w_f = f64::from(width);
        for (idx, px) in img.as_chunks::<4>().0.iter().enumerate() {
            let x = (idx % width as usize) as f64;
            let lum = 0.2126 * f64::from(px[0])
                + 0.7152 * f64::from(px[1])
                + 0.0722 * f64::from(px[2]);
            let ndc_x = ((x + 0.5) / w_f) * 2.0 - 1.0;
            sum_w += lum;
            sum_xw += ndc_x * lum;
        }
        Ok(if sum_w > 0.0 { sum_xw / sum_w } else { 0.0 })
    };

    let cx_analytic = render_cx(false)?;
    let cx_grmhd = render_cx(true)?;
    Ok((cx_analytic, cx_grmhd))
}

/// Reporte de evolución cinemática temporal del disco analítico entre `t=0` y `t=dt_m` (R7.5).
#[derive(Debug, Clone)]
pub struct KinematicEvolutionReport {
    pub rgb_diff_rms: f64,
    pub black_frac_t0: f64,
    pub black_frac_t1: f64,
    pub non_finite_pixels: usize,
}

/// Renderiza dos frames separados por `dt_m > 0` en modo `KinematicAnalytic` y verifica
/// evolución real del disco sin alterar la sombra ni producir NaN/Inf.
pub fn probe_kinematic_evolution(
    width: u32,
    height: u32,
    spin: f64,
    dt_m: f32,
    force_software: bool,
) -> Result<KinematicEvolutionReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-kin-out",
    );

    let render_at = |t_m: f32| -> Result<(Vec<u8>, usize, f64), String> {
        let mut u = SceneUniforms::default_for_resolution(width, height);
        u.u_spin = spin as f32;
        u.u_horizon_r = if spin > 0.0 {
            kerr_horizon_r(spin, M).map_err(|e| format!("kerr_horizon_r: {e}"))? as f32
        } else {
            bh_physics::config::RS as f32
        };
        u.u_time = t_m;
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-kin-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
        let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
        let (scene_tex, sw, sh) = renderer.scene_texture();
        let hdr_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
        gpu.queue.submit(Some(enc.finish()));
        let img = map_readback_sync(&gpu.device, &img_rb)?;
        let hdr = map_readback_sync(&gpu.device, &hdr_rb)?;

        let mut non_finite = 0usize;
        let mut captured = 0usize;
        for px in hdr.as_chunks::<8>().0 {
            let mut bad = false;
            let mut alpha = 1.0_f32;
            for c in 0..4 {
                let v = half_to_f32(u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]));
                if !v.is_finite() {
                    bad = true;
                } else if c == 3 {
                    alpha = v;
                }
            }
            if bad {
                non_finite += 1;
            }
            if alpha < 0.5 {
                captured += 1;
            }
        }
        let bf = captured as f64 / ((width as usize) * (height as usize)).max(1) as f64;
        Ok((img, non_finite, bf))
    };

    let (img0, nf0, bf0) = render_at(0.0)?;
    let (img1, nf1, bf1) = render_at(dt_m)?;
    let mut sum_sq = 0.0_f64;
    let n = img0.len() / 4;
    for (p0, p1) in img0.as_chunks::<4>().0.iter().zip(img1.as_chunks::<4>().0.iter()) {
        for c in 0..3 {
            let d = f64::from(p1[c]) - f64::from(p0[c]);
            sum_sq += d * d;
        }
    }
    let rms = (sum_sq / (n.max(1) * 3) as f64).sqrt();
    Ok(KinematicEvolutionReport {
        rgb_diff_rms: rms,
        black_frac_t0: bf0,
        black_frac_t1: bf1,
        non_finite_pixels: nf0 + nf1,
    })
}

/// Reporte de regresión 4D GRMHD cruzando frontera de frames con interpolación advectada (R7.6).
#[derive(Debug, Clone)]
pub struct Grmhd4DProbeReport {
    pub non_finite_pixels: usize,
    pub dark_sky_frac: f64,
    pub black_frac: f64,
    pub rgb_diff_rms: f64,
}

/// Simula: modo analítico → activar `Grmhd4D` (preset SANE post-MRI multi-frame) →
/// avanzar `t_sim` cruzando frontera de frame (`idx 0→1` a `idx 1→2`) con `upload_grmhd_pair`.
pub fn probe_grmhd_4d_sequence(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<Grmhd4DProbeReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let mut renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let seq = bh_grmhd::generate_grmhd_preset_sequence(bh_grmhd::GrmhdPreset::MriSaneT800)?;
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-grmhd4d-out",
    );

    // 1) Frame analítico inicial
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = seq.frames[0].header.spin_a;
    u.u_horizon_r = kerr_horizon_r(f64::from(u.u_spin), M)
        .map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
    {
        let mut enc0 = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-4d-analytic"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc0, &out_view, &u);
        gpu.queue.submit(Some(enc0.finish()));
    }

    // 2) Render en t = 4.0 M (par 0 -> 1) y t = 18.0 M (cruzando frontera al par 1 -> 2)
    let mut loaded: Option<(usize, usize)> = None;
    let mut render_4d = |t_m: f64| -> Result<(Vec<u8>, usize, f64, f64), String> {
        let (ia, ib, alpha, dt_f) = seq.sample_pair(t_m, true);
        if loaded != Some((ia, ib)) {
            renderer.upload_grmhd_pair(&gpu.device, &gpu.queue, &seq.frames[ia], &seq.frames[ib]);
            loaded = Some((ia, ib));
        }
        let hdr = renderer.grmhd_header();
        u.u_grmhd_enabled = 1.0;
        u.u_grmhd_params = [hdr.r_min, hdr.r_max, hdr.temp_scale_k, 1.1];
        u.u_grmhd_blend = [alpha, dt_f, 0.0, 0.0];
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-4d-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
        let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
        let (scene_tex, sw, sh) = renderer.scene_texture();
        let hdr_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
        gpu.queue.submit(Some(enc.finish()));
        let img = map_readback_sync(&gpu.device, &img_rb)?;
        let hdr_raw = map_readback_sync(&gpu.device, &hdr_rb)?;

        let mut nf = 0usize;
        let mut cap = 0usize;
        for px in hdr_raw.as_chunks::<8>().0 {
            let mut bad = false;
            let mut a = 1.0_f32;
            for c in 0..4 {
                let v = half_to_f32(u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]));
                if !v.is_finite() {
                    bad = true;
                } else if c == 3 {
                    a = v;
                }
            }
            if bad {
                nf += 1;
            }
            if a < 0.5 {
                cap += 1;
            }
        }
        let total = (width as usize) * (height as usize);
        let dark = img
            .as_chunks::<4>()
            .0
            .iter()
            .filter(|px| px[0].max(px[1]).max(px[2]) < 25)
            .count();
        Ok((
            img,
            nf,
            dark as f64 / total.max(1) as f64,
            cap as f64 / total.max(1) as f64,
        ))
    };

    let (img_a, nf_a, _, _) = render_4d(100.0)?;
    let (img_b, nf_b, dark_b, bf_b) = render_4d(300.0)?;
    let mut sum_sq = 0.0_f64;
    for (p0, p1) in img_a.as_chunks::<4>().0.iter().zip(img_b.as_chunks::<4>().0.iter()) {
        for c in 0..3 {
            let d = f64::from(p1[c]) - f64::from(p0[c]);
            sum_sq += d * d;
        }
    }
    let rms = (sum_sq / ((img_a.len() / 4).max(1) * 3) as f64).sqrt();
    Ok(Grmhd4DProbeReport {
        non_finite_pixels: nf_a + nf_b,
        dark_sky_frac: dark_b,
        black_frac: bf_b,
        rgb_diff_rms: rms,
    })
}

#[derive(Debug, Clone, Copy)]
pub struct Fluid3DProbeReport {
    pub steps_executed: u32,
    pub fluid_time_m: f64,
    pub fluid_non_finite_cells: usize,
    pub scene_non_finite_pixels: usize,
    pub mass_initial: f64,
    pub mass_final: f64,
    pub mass_inner_final: f64,
    pub state_diff_l1: f64,
    pub dark_sky_frac: f64,
    pub black_frac: f64,
    pub lit_pixels: usize,
    pub horizontal_std_px: f64,
    pub vertical_std_px: f64,
    pub horizontal_ratio: f64,
    pub center_shadow_mean: f64,
    pub center_shadow_max: u8,
    pub left_lum: f64,
    pub right_lum: f64,
}

/// Sonda headless para `LiveFluid3D` (`Nube turbulenta`): inicializa en GPU, avanza `total_steps`
/// pasos SSP-RK2, verifica estabilidad/evolución del estado y renderiza el volumen.
pub fn probe_live_fluid3d(
    width: u32,
    height: u32,
    total_steps: u32,
    force_software: bool,
    out_png: Option<&Path>,
) -> Result<Fluid3DProbeReport, String> {
    probe_live_fluid3d_scenario(width, height, total_steps, 0, force_software, out_png)
}

/// Sonda headless para `LiveFluid3D` con escenario seleccionable (`0`=Nube, `1`=Colisión, `2`=Toro).
pub fn probe_live_fluid3d_scenario(
    width: u32,
    height: u32,
    total_steps: u32,
    scenario: u32,
    force_software: bool,
    out_png: Option<&Path>,
) -> Result<Fluid3DProbeReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let mut renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let spin = 0.7_f32;
    let gamma = 5.0_f32 / 3.0;
    let cooling = 0.35_f32;
    renderer
        .fluid3d_mut()
        .reset(&gpu.device, &gpu.queue, scenario.min(2), spin, gamma);

    let read_state = |renderer: &Renderer| -> Result<(Vec<f32>, f64, f64, usize), String> {
        let [nx, ny, nz] = renderer.fluid3d().dims();
        let (tex_a, tex_b) = renderer.fluid3d().current_state_textures();
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-fluid3d-rb"),
            });
        let rb_a = encode_readback_3d(&gpu.device, &mut enc, tex_a, nx, ny, nz, 16);
        let rb_b = encode_readback_3d(&gpu.device, &mut enc, tex_b, nx, ny, nz, 16);
        gpu.queue.submit(Some(enc.finish()));
        let raw_a = map_readback_sync(&gpu.device, &rb_a)?;
        let raw_b = map_readback_sync(&gpu.device, &rb_b)?;
        let cells = (nx as usize) * (ny as usize) * (nz as usize);
        let mut flat = Vec::with_capacity(cells * 8);
        let mut nf = 0usize;
        let dx = f64::from(2.0 * FLUID3D_R_XY / nx as f32);
        let dy = f64::from(2.0 * FLUID3D_R_XY / ny as f32);
        let dz = f64::from(2.0 * FLUID3D_R_Z / nz as f32);
        let cell_vol = dx * dy * dz;
        let mut mass = 0.0_f64;
        let mut mass_inner = 0.0_f64;
        let r_xy = f64::from(FLUID3D_R_XY);
        let r_z = f64::from(FLUID3D_R_Z);
        let mut idx = 0usize;
        for iz in 0..nz as usize {
            let z = ((iz as f64 + 0.5) / nz as f64 * 2.0 - 1.0) * r_z;
            for iy in 0..ny as usize {
                let y = ((iy as f64 + 0.5) / ny as f64 * 2.0 - 1.0) * r_xy;
                for ix in 0..nx as usize {
                    let x = ((ix as f64 + 0.5) / nx as f64 * 2.0 - 1.0) * r_xy;
                    let mut v = [0.0_f32; 8];
                    for c in 0..4 {
                        let off = idx * 16 + c * 4;
                        let va = f32::from_le_bytes([
                            raw_a[off],
                            raw_a[off + 1],
                            raw_a[off + 2],
                            raw_a[off + 3],
                        ]);
                        let vb = f32::from_le_bytes([
                            raw_b[off],
                            raw_b[off + 1],
                            raw_b[off + 2],
                            raw_b[off + 3],
                        ]);
                        v[c] = va;
                        v[c + 4] = vb;
                        if !va.is_finite() || !vb.is_finite() {
                            nf += 1;
                        }
                    }
                    let rho = f64::from(v[0]);
                    if rho.is_finite() {
                        mass += rho * cell_vol;
                        let rr = (x * x + y * y + z * z).sqrt();
                        if rr < 22.0 {
                            mass_inner += rho * cell_vol;
                        }
                    }
                    flat.extend_from_slice(&v);
                    idx += 1;
                }
            }
        }
        Ok((flat, mass, mass_inner, nf))
    };

    let (state0, mass_initial, _, nf0) = read_state(&renderer)?;
    let dt = dt_for_dims(renderer.fluid3d().dims());
    for _ in 0..total_steps {
        renderer
            .fluid3d_mut()
            .step(&gpu.device, &gpu.queue, dt, spin, cooling, gamma);
    }
    let (state1, mass_final, mass_inner_final, nf1) = read_state(&renderer)?;
    let state_diff_l1: f64 = state0
        .iter()
        .zip(state1.iter())
        .map(|(a, b)| (f64::from(*a) - f64::from(*b)).abs())
        .sum();
    renderer.fluid3d_mut().pack(&gpu.device, &gpu.queue);

    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-fluid3d-scene-out",
    );
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = spin;
    u.u_horizon_r = kerr_horizon_r(f64::from(spin), M)
        .map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
    u.u_grmhd_enabled = 3.0;
    u.u_grmhd_params = [FLUID3D_R_XY, FLUID3D_R_Z, 0.0, 0.45];
    u.u_grmhd_blend[2] = 0.0;
    let elev = 9.0_f64.to_radians();
    let cam_dist = 36.0_f64;
    let cam_pos = [0.0, cam_dist * elev.cos(), cam_dist * elev.sin()];
    let basis = look_at(cam_pos, [0.0, 0.0, 0.0], CAM_WORLD_UP)
        .map_err(|e| format!("look_at fluid3d: {e}"))?;
    u.u_cam_pos = [cam_pos[0] as f32, cam_pos[1] as f32, cam_pos[2] as f32];
    u.u_cam_basis = SceneUniforms::pack_basis(&basis);

    let mut enc = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-fluid3d-scene-enc"),
        });
    renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let hdr_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(enc.finish()));
    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let hdr_raw = map_readback_sync(&gpu.device, &hdr_rb)?;
    if let Some(path) = out_png {
        write_png(path, width, height, &img)?;
    }

    let mut scene_nf = 0usize;
    let mut cap = 0usize;
    for px in hdr_raw.as_chunks::<8>().0 {
        let mut bad = false;
        let mut alpha = 1.0_f32;
        for c in 0..4 {
            let v = half_to_f32(u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]));
            if !v.is_finite() {
                bad = true;
            } else if c == 3 {
                alpha = v;
            }
        }
        if bad {
            scene_nf += 1;
        }
        if alpha < 0.5 {
            cap += 1;
        }
    }
    let total = (width as usize) * (height as usize);
    let mut lit = 0usize;
    let mut dark = 0usize;
    let mut sum_w = 0.0_f64;
    let mut sum_xw = 0.0_f64;
    let mut sum_yw = 0.0_f64;
    let mut lit_pts = Vec::new();
    let mut left_lum = 0.0_f64;
    let mut right_lum = 0.0_f64;
    let cxp = width as f64 * 0.5;
    let cyp = height as f64 * 0.5;
    let center_radius = (height as f64 * 0.05).max(8.0);
    let mut center_mean = 0.0_f64;
    let mut center_max = 0u8;
    let mut center_n = 0usize;
    for (idx, px) in img.as_chunks::<4>().0.iter().enumerate() {
        let m = px[0].max(px[1]).max(px[2]);
        let lum = 0.2126 * f64::from(px[0])
            + 0.7152 * f64::from(px[1])
            + 0.0722 * f64::from(px[2]);
        let x = (idx % width as usize) as f64;
        let y = (idx / width as usize) as f64;
        if x < cxp {
            left_lum += lum;
        } else {
            right_lum += lum;
        }
        if (x - cxp).powi(2) + (y - cyp).powi(2) <= center_radius * center_radius {
            center_mean += f64::from(m);
            center_max = center_max.max(m);
            center_n += 1;
        }
        if m > 20 {
            lit += 1;
            sum_w += lum;
            sum_xw += x * lum;
            sum_yw += y * lum;
            lit_pts.push((x, y, lum));
        }
        if m < 25 {
            dark += 1;
        }
    }
    center_mean /= center_n.max(1) as f64;
    let cx = if sum_w > 0.0 { sum_xw / sum_w } else { width as f64 * 0.5 };
    let cy = if sum_w > 0.0 { sum_yw / sum_w } else { height as f64 * 0.5 };
    let mut var_x = 0.0_f64;
    let mut var_y = 0.0_f64;
    for (x, y, lum) in lit_pts {
        var_x += lum * (x - cx) * (x - cx);
        var_y += lum * (y - cy) * (y - cy);
    }
    let std_x = if sum_w > 0.0 { (var_x / sum_w).sqrt() } else { 0.0 };
    let std_y = if sum_w > 0.0 { (var_y / sum_w).sqrt() } else { 0.0 };
    Ok(Fluid3DProbeReport {
        steps_executed: total_steps,
        fluid_time_m: f64::from(dt) * f64::from(total_steps),
        fluid_non_finite_cells: nf0 + nf1,
        scene_non_finite_pixels: scene_nf,
        mass_initial,
        mass_final,
        mass_inner_final,
        state_diff_l1,
        dark_sky_frac: dark as f64 / total.max(1) as f64,
        black_frac: cap as f64 / total.max(1) as f64,
        lit_pixels: lit,
        horizontal_std_px: std_x,
        vertical_std_px: std_y,
        horizontal_ratio: if std_y > 1e-6 { std_x / std_y } else { 0.0 },
        center_shadow_mean: center_mean,
        center_shadow_max: center_max,
        left_lum,
        right_lum,
    })
}

/// Reporte de estabilidad CFL y render del solver hidrodinámico 2D en GPU (R7.7).
#[derive(Debug, Clone)]
pub struct Fluid2DProbeReport {
    pub steps_executed: u32,
    pub mass_initial: f64,
    pub mass_final: f64,
    pub max_sigma: f32,
    pub azimuthal_contrast: f64,
    pub beaming_cx: f64,
    pub fluid_non_finite_cells: usize,
    pub scene_non_finite_pixels: usize,
    pub dark_sky_frac: f64,
    pub black_frac: f64,
    pub lit_pixels: usize,
}

/// Ejecuta `total_steps` pasos del Compute Shader 2D en GPU (con inyección de nube de gas a mitad),
/// verifica estabilidad CFL / 0 NaN / conservación acotada de masa y renderiza el disco resultante.
pub fn probe_live_fluid_2d(
    width: u32,
    height: u32,
    total_steps: u32,
    force_software: bool,
    out_png: Option<&Path>,
) -> Result<Fluid2DProbeReport, String> {
    use bh_render::fluid2d::{FLUID2D_DIM, FLUID2D_DT_SUB};

    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );

    let read_fluid_stats = || -> Result<(f64, f32, f64, usize), String> {
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-fluid2d-rb"),
            });
        let rb = encode_readback(
            &gpu.device,
            &mut enc,
            renderer.fluid2d().texture(),
            FLUID2D_DIM,
            FLUID2D_DIM,
            8,
        );
        gpu.queue.submit(Some(enc.finish()));
        let raw = map_readback_sync(&gpu.device, &rb)?;
        let n = FLUID2D_DIM as usize;
        let mut mass = 0.0_f64;
        let mut max_sig = 0.0_f32;
        let mut nf = 0usize;
        let mut sig_grid = vec![0.0_f64; n * n];
        for (idx, px) in raw.as_chunks::<8>().0.iter().enumerate() {
            let mut bad = false;
            let sig = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
            for c in 0..4 {
                let v = half_to_f32(u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]));
                if !v.is_finite() {
                    bad = true;
                }
            }
            if bad {
                nf += 1;
            } else {
                mass += f64::from(sig);
                if idx < sig_grid.len() {
                    sig_grid[idx] = f64::from(sig);
                }
                if sig > max_sig {
                    max_sig = sig;
                }
            }
        }
        // Contraste azimutal promedio (std / mean) en anillos activos ir ∈ [40..160]
        let mut contrast_sum = 0.0_f64;
        let mut rings = 0usize;
        for ir in 40..160.min(n) {
            let mut mean = 0.0_f64;
            for ip in 0..n {
                mean += sig_grid[ip * n + ir];
            }
            mean /= n as f64;
            if mean > 1e-3 {
                let mut var = 0.0_f64;
                for ip in 0..n {
                    let d = sig_grid[ip * n + ir] - mean;
                    var += d * d;
                }
                contrast_sum += (var / n as f64).sqrt() / mean;
                rings += 1;
            }
        }
        let az_contrast = if rings > 0 { contrast_sum / rings as f64 } else { 0.0 };
        Ok((mass, max_sig, az_contrast, nf))
    };

    let (mass_initial, _, _, nf0) = read_fluid_stats()?;
    let batches = total_steps.div_ceil(16);
    for b in 0..batches {
        let inject = if b == batches / 2 {
            Some([11.5_f32, 0.8_f32, 2.0_f32])
        } else {
            None
        };
        renderer.fluid2d().step(
            &gpu.device,
            &gpu.queue,
            16.0 * FLUID2D_DT_SUB,
            (b as f32) * 16.0 * FLUID2D_DT_SUB,
            0.90,
            0.06,
            0.35,
            true,
            inject,
        );
    }
    let (mass_final, max_sigma, azimuthal_contrast, nf1) = read_fluid_stats()?;

    // Renderizar disco resultante con scene.wgsl en modo LiveFluid2D (u_grmhd_enabled = 2.0, a*=0.90)
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-fluid2d-scene-out",
    );
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = 0.90;
    u.u_horizon_r = kerr_horizon_r(0.90, M).map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
    u.u_grmhd_enabled = 2.0;
    u.u_grmhd_params[3] = 0.45; // opacidad realista por defecto
    u.u_grmhd_blend[3] = 0.025; // disco delgado H/R = 0.025
    if let Ok(style_str) = std::env::var("BH_FLUID2D_STYLE") {
        if let Ok(sid) = style_str.parse::<f32>() {
            u.u_grmhd_blend[2] = sid;
        }
    }

    let mut enc = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-fluid2d-scene-enc"),
        });
    renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let hdr_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(enc.finish()));

    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let hdr_raw = map_readback_sync(&gpu.device, &hdr_rb)?;
    if let Some(path) = out_png {
        write_png(path, width, height, &img)?;
    }

    let mut scene_nf = 0usize;
    let mut cap = 0usize;
    for px in hdr_raw.as_chunks::<8>().0 {
        let mut bad = false;
        let mut a = 1.0_f32;
        for c in 0..4 {
            let v = half_to_f32(u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]));
            if !v.is_finite() {
                bad = true;
            } else if c == 3 {
                a = v;
            }
        }
        if bad {
            scene_nf += 1;
        }
        if a < 0.5 {
            cap += 1;
        }
    }
    let total = (width as usize) * (height as usize);
    let mut lit = 0usize;
    let mut dark = 0usize;
    let mut sum_w = 0.0_f64;
    let mut sum_xw = 0.0_f64;
    let w_f = f64::from(width);
    for (idx, px) in img.as_chunks::<4>().0.iter().enumerate() {
        let m = px[0].max(px[1]).max(px[2]);
        if m > 20 {
            lit += 1;
        }
        if m < 25 {
            dark += 1;
        }
        let lum = 0.2126 * f64::from(px[0])
            + 0.7152 * f64::from(px[1])
            + 0.0722 * f64::from(px[2]);
        let x = (idx % width as usize) as f64;
        let ndc_x = ((x + 0.5) / w_f) * 2.0 - 1.0;
        sum_w += lum;
        sum_xw += ndc_x * lum;
    }
    let beaming_cx = if sum_w > 0.0 { sum_xw / sum_w } else { 0.0 };

    Ok(Fluid2DProbeReport {
        steps_executed: batches * 16,
        mass_initial,
        mass_final,
        max_sigma,
        azimuthal_contrast,
        beaming_cx,
        fluid_non_finite_cells: nf0 + nf1,
        scene_non_finite_pixels: scene_nf,
        dark_sky_frac: dark as f64 / total.max(1) as f64,
        black_frac: cap as f64 / total.max(1) as f64,
        lit_pixels: lit,
    })
}

/// Sonda headless para emisión sincrotrón térmica relativista en modo `Grmhd4D` (R12).
pub fn probe_grmhd_synchrotron(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<GrmhdProbeReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let hdr = renderer.grmhd_header();
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-grmhd-synch-out",
    );
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = hdr.spin_a;
    u.u_horizon_r = kerr_horizon_r(f64::from(hdr.spin_a), M)
        .map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
    u.u_grmhd_enabled = 1.0;
    u.u_grmhd_params = [hdr.r_min, hdr.r_max, hdr.temp_scale_k, 1.1];
    u.u_grmhd_blend = [0.0, 12.0, 0.0, 1.0];

    let mut encoder = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-grmhd-synch-enc"),
        });
    renderer.render_to_view(&gpu.queue, &mut encoder, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut encoder, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let scene_rb = encode_readback(&gpu.device, &mut encoder, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(encoder.finish()));

    let img_bytes = map_readback_sync(&gpu.device, &img_rb)?;
    let scene_bytes = map_readback_sync(&gpu.device, &scene_rb)?;

    let mut non_finite = 0usize;
    let mut black_count = 0usize;
    let total = (sw as usize) * (sh as usize);
    for px in scene_bytes.as_chunks::<8>().0 {
        let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
        let g = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
        let b = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
        let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
        if !r.is_finite() || !g.is_finite() || !b.is_finite() || !a.is_finite() {
            non_finite += 1;
        }
        if a < 0.5 {
            black_count += 1;
        }
    }
    let mut lit_pixels = 0usize;
    let mut dark_sky = 0usize;
    for px in img_bytes.as_chunks::<4>().0 {
        let mx = px[0].max(px[1]).max(px[2]);
        if mx > 18 {
            lit_pixels += 1;
        }
        if mx < 28 {
            dark_sky += 1;
        }
    }
    Ok(GrmhdProbeReport {
        scene_non_finite_pixels: non_finite,
        lit_pixels,
        total_pixels: total,
        dark_sky_frac: (dark_sky as f64) / (total.max(1) as f64),
        black_frac: (black_count as f64) / (total.max(1) as f64),
        div_b_max: hdr.div_b_max,
        regime_label: hdr.regime_label(),
    })
}

/// Sonda headless para evolución `LiveFluid2D` partiendo de remanente nebular de Supernova (fallback).
/// Verifica que la cavidad central inicial (`r < 8 M`) está despejada, que tras `total_steps`
/// pasos CFL el gas cae y acreta hacia el interior sin `NaN/Inf`, y que el render conserva sombra.
pub fn probe_live_fluid_2d_supernova(
    width: u32,
    height: u32,
    total_steps: u32,
    force_software: bool,
) -> Result<(f64, f64, usize, usize, f64, f64), String> {
    use bh_render::fluid2d::{FLUID2D_DIM, FLUID2D_DT_SUB};

    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    renderer.fluid2d().reset_supernova(&gpu.queue);

    let read_inner_and_nf = || -> Result<(f64, usize), String> {
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
        let rb = encode_readback(
            &gpu.device,
            &mut enc,
            renderer.fluid2d().texture(),
            FLUID2D_DIM,
            FLUID2D_DIM,
            8,
        );
        gpu.queue.submit(Some(enc.finish()));
        let raw = map_readback_sync(&gpu.device, &rb)?;
        let n = FLUID2D_DIM as usize;
        let mut inner_mass = 0.0_f64;
        let mut nf = 0usize;
        // ir < 96 corresponde aprox. a r < 7.0 M (dentro de la cavidad inicial r_cav ~ 9.8 M)
        for (idx, px) in raw.as_chunks::<8>().0.iter().enumerate() {
            let sig = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
            let t = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
            let vr = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
            let dvp = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
            if !sig.is_finite() || !t.is_finite() || !vr.is_finite() || !dvp.is_finite() {
                nf += 1;
            } else if (idx % n) < 96 {
                inner_mass += f64::from(sig.max(0.0));
            }
        }
        Ok((inner_mass, nf))
    };

    let (inner_m0, nf0) = read_inner_and_nf()?;
    let chunks = (total_steps / 20).max(1);
    for c in 0..chunks {
        let dt_chunk = 20.0 * FLUID2D_DT_SUB;
        renderer.fluid2d().step(
            &gpu.device,
            &gpu.queue,
            dt_chunk,
            (c as f32) * dt_chunk,
            0.90,
            0.06,
            0.35,
            true,
            None,
        );
    }
    let (inner_m1, nf1) = read_inner_and_nf()?;

    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-fluid2d-sn-out",
    );
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = 0.90;
    u.u_horizon_r = kerr_horizon_r(0.90, M).map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
    u.u_grmhd_enabled = 2.0;
    u.u_grmhd_blend = [0.0, 0.0, 0.0, 0.28];
    let mut enc = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
    renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let scene_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(enc.finish()));
    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let hdr = map_readback_sync(&gpu.device, &scene_rb)?;

    let mut scene_nf = 0usize;
    let mut cap = 0usize;
    let total = (sw as usize) * (sh as usize);
    for px in hdr.as_chunks::<8>().0 {
        let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
        let g = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
        let b = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
        let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
        if !r.is_finite() || !g.is_finite() || !b.is_finite() || !a.is_finite() {
            scene_nf += 1;
        }
        if a < 0.5 {
            cap += 1;
        }
    }
    let dark = img
        .as_chunks::<4>()
        .0
        .iter()
        .filter(|px| px[0].max(px[1]).max(px[2]) < 28)
        .count();
    Ok((
        inner_m0,
        inner_m1,
        nf0 + nf1,
        scene_nf,
        dark as f64 / total.max(1) as f64,
        cap as f64 / total.max(1) as f64,
    ))
}

/// Sonda headless del catálogo estelar real (`BHCAT001`) con disco apagado para verificar
/// estrellas visibles, lente gravitacional sin `NaN/Inf`, cielo oscuro y conservación de sombra (R14.2).
pub fn probe_star_catalog_lens(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<(usize, usize, f64, f64), String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let cat_hdr = renderer.star_catalog_header();
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-starcat-out",
    );
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_disk_gain = 0.0;
    u.u_star_catalog = [1.0, cat_hdr.grid_res as f32, 1.5, 1.0];

    let mut enc = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-starcat-enc"),
        });
    renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let scene_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(enc.finish()));

    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let hdr = map_readback_sync(&gpu.device, &scene_rb)?;

    let mut nf = 0usize;
    let mut cap = 0usize;
    let total = (sw as usize) * (sh as usize);
    for px in hdr.as_chunks::<8>().0 {
        let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
        let g = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
        let b = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
        let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
        if !r.is_finite() || !g.is_finite() || !b.is_finite() || !a.is_finite() {
            nf += 1;
        }
        if a < 0.5 {
            cap += 1;
        }
    }
    let mut lit = 0usize;
    let mut dark = 0usize;
    for px in img.as_chunks::<4>().0 {
        let mx = px[0].max(px[1]).max(px[2]);
        if mx > 35 {
            lit += 1;
        }
        if mx < 28 {
            dark += 1;
        }
    }
    Ok((
        nf,
        lit,
        dark as f64 / total.max(1) as f64,
        cap as f64 / total.max(1) as f64,
    ))
}

/// Reporte de regresión de invarianza celeste y calibración HDR de la banda galáctica (R14.2-fix).
#[derive(Debug, Clone)]
pub struct GalacticBandProbeReport {
    pub non_finite_pixels: usize,
    /// Diferencia RMS de luminancia lineal HDR entre yaw=0° y yaw=75° con Lente=false.
    pub yaw_shift_rms: f64,
    /// Luminancia lineal HDR media del fondo (yaw=0°, Exposición estelar=2.0).
    pub mean_hdr_lum: f64,
    /// Fracción de píxeles HDR por encima del umbral de bloom (0.85) — solo estrellas puntuales.
    pub above_bloom_frac: f64,
    /// Píxeles de estrellas brillantes visibles en la imagen final.
    pub lit_star_pixels: usize,
    /// Fracción de cielo oscuro (`max(RGB) < 40`) en la imagen final.
    pub dark_sky_frac: f64,
    /// Brillo sRGB medio del fondo (`[0, 1]`) con intensidad Vía Láctea por defecto (`0.25`).
    pub mean_srgb_bg: f64,
}

/// Verifica con `Lente = false`, `Banda galáctica = true` y `Exposición estelar = 2.0`:
/// (1) que al rotar la cámara en yaw 75° la banda galáctica se desplaza en pantalla (anclada al mundo J2000);
/// (2) que la radiancia HDR media permanece oscura sin disparar bloom masivo ni lavar las estrellas.
pub fn probe_galactic_band_invariance_and_hdr(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<GalacticBandProbeReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let cat_hdr = renderer.star_catalog_header();
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-galband-out",
    );

    let render_at_yaw = |yaw_rad: f64| -> Result<(Vec<f32>, Vec<u8>, usize), String> {
        let r_cam = 25.0_f64;
        let cam_pos = [r_cam * yaw_rad.sin(), -r_cam * yaw_rad.cos(), 2.5];
        let basis = look_at(cam_pos, [0.0, 0.0, 0.0], bh_physics::config::CAM_WORLD_UP)
            .map_err(|e| format!("look_at: {e}"))?;
        let mut u = SceneUniforms::default_for_resolution(width, height);
        u.u_cam_pos = [cam_pos[0] as f32, cam_pos[1] as f32, cam_pos[2] as f32];
        u.u_cam_basis = SceneUniforms::pack_basis(&basis);
        u.u_lens = 0.0;
        u.u_disk_gain = 0.0;
        // Exposición estelar = 2.0 (estrellas), Intensidad Vía Láctea = 0.55 (por defecto independiente)
        u.u_star_catalog = [1.0, cat_hdr.grid_res as f32, 2.0, 0.55];

        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-galband-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
        let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
        let (scene_tex, sw, sh) = renderer.scene_texture();
        let scene_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
        gpu.queue.submit(Some(enc.finish()));

        let img = map_readback_sync(&gpu.device, &img_rb)?;
        let hdr = map_readback_sync(&gpu.device, &scene_rb)?;
        let mut lums = Vec::with_capacity((sw as usize) * (sh as usize));
        let mut nf = 0usize;
        for px in hdr.as_chunks::<8>().0 {
            let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
            let g = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
            let b = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
            let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
            if !r.is_finite() || !g.is_finite() || !b.is_finite() || !a.is_finite() {
                nf += 1;
                lums.push(0.0);
            } else {
                lums.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
            }
        }
        Ok((lums, img, nf))
    };

    let (lum_a, img_a, nf_a) = render_at_yaw(0.0)?;
    let (lum_b, _img_b, nf_b) = render_at_yaw(75.0_f64.to_radians())?;

    let n = lum_a.len().max(1);
    let mut diff_sq = 0.0_f64;
    let mut sum_lum = 0.0_f64;
    let mut above_bloom = 0usize;
    for (&la, &lb) in lum_a.iter().zip(lum_b.iter()) {
        // Recortar picos de estrellas puntuales (<= 0.01) para medir el desplazamiento de la banda difusa
        let da = f64::from(la.min(0.01));
        let db = f64::from(lb.min(0.01));
        diff_sq += (da - db) * (da - db);
        sum_lum += f64::from(la);
        if la > 0.85 {
            above_bloom += 1;
        }
    }
    let mut lit_stars = 0usize;
    let mut dark_sky = 0usize;
    let mut sum_srgb_bg = 0.0_f64;
    let mut bg_count = 0usize;
    for px in img_a.as_chunks::<4>().0 {
        let mx = px[0].max(px[1]).max(px[2]);
        if mx > 55 {
            lit_stars += 1;
        } else {
            sum_srgb_bg += (0.2126 * f64::from(px[0])
                + 0.7152 * f64::from(px[1])
                + 0.0722 * f64::from(px[2]))
                / 255.0;
            bg_count += 1;
        }
        if mx < 45 {
            dark_sky += 1;
        }
    }

    Ok(GalacticBandProbeReport {
        non_finite_pixels: nf_a + nf_b,
        yaw_shift_rms: (diff_sq / n as f64).sqrt(),
        mean_hdr_lum: sum_lum / n as f64,
        above_bloom_frac: above_bloom as f64 / n as f64,
        lit_star_pixels: lit_stars,
        dark_sky_frac: dark_sky as f64 / n as f64,
        mean_srgb_bg: sum_srgb_bg / bg_count.max(1) as f64,
    })
}

/// Reporte de regresión GPU para jets relativistas Blandford–Znajek (R15.1).
#[derive(Debug, Clone)]
pub struct JetProbeReport {
    pub non_finite_pixels: usize,
    /// Flujo lineal HDR integrado del jet en vista lateral (θ₀ = 60°).
    pub lateral_flux: f64,
    /// Flujo lineal HDR integrado del jet en vista casi polar (θ₀ = 5°, efecto Blázar).
    pub polar_flux: f64,
    /// Flujo lineal HDR del jet cuando a* = 0 (debe ser 0 por Blandford–Znajek).
    pub zero_spin_flux: f64,
}

/// Compara el brillo del jet relativista en vista lateral (θ₀ = 60°) vs polar (θ₀ = 5°),
/// verificando el aumento de flujo por beaming Doppler δ^(3+α), 0 NaN/Inf y apagado natural en a* = 0.
pub fn probe_jet_beaming_lateral_vs_polar(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<JetProbeReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let (_out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-jet-out",
    );

    let render_jet = |incl_deg: f64, spin: f64| -> Result<(f64, usize), String> {
        let theta = incl_deg.to_radians();
        let r_cam = 26.0_f64;
        let cam_pos = [0.0, -r_cam * theta.sin(), r_cam * theta.cos()];
        let up_vec = if incl_deg < 10.0 {
            [0.0, 1.0, 0.0]
        } else {
            bh_physics::config::CAM_WORLD_UP
        };
        let basis = look_at(cam_pos, [0.0, 0.0, 0.0], up_vec)
            .map_err(|e| format!("look_at jet: {e}"))?;
        let mut u = SceneUniforms::default_for_resolution(width, height);
        u.u_cam_pos = [cam_pos[0] as f32, cam_pos[1] as f32, cam_pos[2] as f32];
        u.u_cam_basis = SceneUniforms::pack_basis(&basis);
        u.u_spin = spin as f32;
        u.u_horizon_r = kerr_horizon_r(spin, M).map_err(|e| format!("kerr_horizon_r: {e}"))? as f32;
        u.u_disk_gain = 0.0;
        u.u_star_density = 0.0;
        u.u_star_bg_gain = 0.0;
        u.u_nebula = 0.0;
        u.u_jet_params = [1.0, 6.0, 0.16, 1.2];
        u.u_jet_extra = [0.7, 0.0, 0.0, 0.0];

        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-jet-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
        let (scene_tex, sw, sh) = renderer.scene_texture();
        let scene_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
        gpu.queue.submit(Some(enc.finish()));
        let hdr = map_readback_sync(&gpu.device, &scene_rb)?;

        let mut nf = 0usize;
        let mut flux = 0.0_f64;
        for px in hdr.as_chunks::<8>().0 {
            let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
            let g = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
            let b = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
            let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
            if !r.is_finite() || !g.is_finite() || !b.is_finite() || !a.is_finite() {
                nf += 1;
            } else {
                flux += f64::from(0.2126 * r + 0.7152 * g + 0.0722 * b);
            }
        }
        Ok((flux, nf))
    };

    let (lateral_flux, nf_lat) = render_jet(60.0, 0.95)?;
    let (polar_flux, nf_pol) = render_jet(5.0, 0.95)?;
    let (zero_spin_flux, nf_z) = render_jet(60.0, 0.0)?;

    Ok(JetProbeReport {
        non_finite_pixels: nf_lat + nf_pol + nf_z,
        lateral_flux,
        polar_flux,
        zero_spin_flux,
    })
}

/// Sonda headless que verifica que escalar la masa (`mass_scale`: 1.0 → 2.0) con cámara fija
/// aumenta claramente `black_frac` (tamaño angular de la sombra) sin `NaN/Inf`.
pub fn probe_mass_scale_shadow(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<(f64, f64, usize), String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let (_out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-mscale-out",
    );

    let measure_bf = |mass_ratio: f64| -> Result<(f64, usize), String> {
        // Invariancia de escala de Kerr: u_m = 1.0 siempre; duplicar mass_sun respecto a ref_mass_sun
        // con observador estático en distancia física divide u_cam_pos por mass_ratio.
        let mut u = SceneUniforms::default_for_resolution(width, height);
        u.u_m = M as f32;
        u.u_horizon_r = (2.0 * M) as f32;
        let r_inv = (1.0 / mass_ratio) as f32;
        u.u_cam_pos = [
            u.u_cam_pos[0] * r_inv,
            u.u_cam_pos[1] * r_inv,
            u.u_cam_pos[2] * r_inv,
        ];
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
        renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
        let (scene_tex, sw, sh) = renderer.scene_texture();
        let scene_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
        gpu.queue.submit(Some(enc.finish()));
        let hdr = map_readback_sync(&gpu.device, &scene_rb)?;
        let mut cap = 0usize;
        let mut nf = 0usize;
        let total = (sw as usize) * (sh as usize);
        for px in hdr.as_chunks::<8>().0 {
            let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
            let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
            if !r.is_finite() || !a.is_finite() {
                nf += 1;
            }
            if a < 0.5 {
                cap += 1;
            }
        }
        Ok((cap as f64 / total.max(1) as f64, nf))
    };

    let (bf1, nf1) = measure_bf(1.0)?;
    let (bf2, nf2) = measure_bf(2.0)?;
    Ok((bf1, bf2, nf1 + nf2))
}

/// Sonda headless de `LiveFluid2D` con `a* = 0.90` y malla dinámica `r_min = 1.05 * r_+ ≈ 1.51 M`
/// hasta `r_max = 28 M`: verifica 200 pasos CFL sin NaN/explosión y densidad física real
/// dentro de la plunging region (`r_min < r < r_ISCO ≈ 2.32 M`).
pub fn probe_live_fluid_2d_plunging_region(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<(f64, usize, usize, f64), String> {
    use bh_render::fluid2d::{FLUID2D_DIM, FLUID2D_DT_SUB};

    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let spin = 0.90_f64;
    let r_plus = kerr_horizon_r(spin, 1.0).map_err(|e| format!("kerr_horizon_r: {e}"))?;
    let r_min_grid = (1.05 * r_plus) as f32;
    let r_max_grid = 28.0_f32;
    let r_isco = bh_physics::kerr::isco_pro(spin, 1.0).map_err(|e| format!("isco_pro: {e}"))? as f32;
    renderer
        .fluid2d()
        .reset_with_range(&gpu.queue, r_min_grid, r_max_grid, false);

    for c in 0..10u32 {
        let dt_chunk = 20.0 * FLUID2D_DT_SUB;
        renderer.fluid2d().step_with_range(
            &gpu.device,
            &gpu.queue,
            r_min_grid,
            r_max_grid,
            dt_chunk,
            (c as f32) * dt_chunk,
            spin as f32,
            0.06,
            0.35,
            true,
            None,
        );
    }

    let mut enc = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
    let rb = encode_readback(
        &gpu.device,
        &mut enc,
        renderer.fluid2d().texture(),
        FLUID2D_DIM,
        FLUID2D_DIM,
        8,
    );
    gpu.queue.submit(Some(enc.finish()));
    let raw = map_readback_sync(&gpu.device, &rb)?;
    let n = FLUID2D_DIM as usize;
    let ln_span = (r_max_grid / r_min_grid).ln();
    let mut plunge_mass = 0.0_f64;
    let mut fluid_nf = 0usize;
    for (idx, px) in raw.as_chunks::<8>().0.iter().enumerate() {
        let sig = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
        let t = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
        let vr = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
        let dvp = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
        if !sig.is_finite() || !t.is_finite() || !vr.is_finite() || !dvp.is_finite() {
            fluid_nf += 1;
            continue;
        }
        let ir = idx % n;
        let u = (ir as f32 + 0.5) / n as f32;
        let r = r_min_grid * (u * ln_span).exp();
        if r > r_min_grid * 1.05 && r < r_isco {
            plunge_mass += f64::from(sig.max(0.0));
        }
    }

    let (_out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-plunge-out",
    );
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = spin as f32;
    u.u_horizon_r = r_plus as f32;
    u.u_grmhd_enabled = 2.0;
    u.u_grmhd_params = [r_min_grid, r_max_grid, r_min_grid, 0.45];
    u.u_grmhd_blend = [0.0, 0.0, 0.0, 0.025];
    let mut enc2 = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
    renderer.render_to_view(&gpu.queue, &mut enc2, &out_view, &u);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let scene_rb = encode_readback(&gpu.device, &mut enc2, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(enc2.finish()));
    let hdr = map_readback_sync(&gpu.device, &scene_rb)?;
    let mut scene_nf = 0usize;
    let mut cap = 0usize;
    let total = (sw as usize) * (sh as usize);
    for px in hdr.as_chunks::<8>().0 {
        let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
        let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
        if !r.is_finite() || !a.is_finite() {
            scene_nf += 1;
        }
        if a < 0.5 {
            cap += 1;
        }
    }
    Ok((plunge_mass, fluid_nf, scene_nf, cap as f64 / total.max(1) as f64))
}

/// Valida el reporte contra el contrato de `tools/browser-check.sh` para cualquier resolución.
pub fn assert_probe_contract(report: &ProbeReport) -> Result<(), String> {
    let b = &report.baseline;
    if !(0.02..=0.10).contains(&b.black_frac) {
        return Err(format!(
            "baseline black_frac={:.4} fuera de [0.02, 0.10]",
            b.black_frac
        ));
    }
    if b.black_cx.abs() > 0.02 || b.black_cy.abs() > 0.02 {
        return Err(format!(
            "baseline centroide descentrado ({:.4}, {:.4})",
            b.black_cx, b.black_cy
        ));
    }
    let (exp_l, exp_r) = analytical_shadow_edge(b.width, b.height);
    if (f64::from(b.shadow_left) - exp_l).abs() > 3.0
        || (f64::from(b.shadow_right) - exp_r).abs() > 3.0
    {
        return Err(format!(
            "baseline borde [{}, {}] fuera de analítico [{:.1}, {:.1}] ±3 px",
            b.shadow_left, b.shadow_right, exp_l, exp_r
        ));
    }
    if !(0.20..=1.0).contains(&b.bg_max) {
        return Err(format!("baseline bg_max={:.4} fuera de [0.20, 1.0]", b.bg_max));
    }
    if !(0.35..=0.75).contains(&report.disk.disk_frac) {
        return Err(format!(
            "disk_frac={:.4} fuera de [0.35, 0.75]",
            report.disk.disk_frac
        ));
    }
    if !(0.025..=0.060).contains(&report.spin.black_frac) {
        return Err(format!(
            "spin black_frac={:.4} fuera de [0.025, 0.060] (sombra Kerr 3D)",
            report.spin.black_frac
        ));
    }
    if !(0.040..=0.120).contains(&report.spin.disk_frac) {
        return Err(format!(
            "spin disk_frac={:.4} fuera de [0.040, 0.120] (disco Kerr 3D)",
            report.spin.disk_frac
        ));
    }
    if report.spin.black_cy.abs() > 0.02 {
        return Err(format!(
            "spin cy={:.4} con sesgo vertical > 0.02",
            report.spin.black_cy
        ));
    }
    let hw0 = f64::from((b.shadow_right - b.shadow_left) / 2);
    let mn = f64::from(report.spin_l.min(report.spin_r));
    let mx = f64::from(report.spin_l.max(report.spin_r));
    if !(2.5..=5.0).contains(&report.spin_ratio) {
        return Err(format!(
            "spin ratio={:.2} fuera de [2.5, 5.0] (L={}, R={})",
            report.spin_ratio, report.spin_l, report.spin_r
        ));
    }
    if !(0.30..=0.55).contains(&(mn / hw0)) || !(1.15..=1.70).contains(&(mx / hw0)) {
        return Err(format!(
            "bandas de asimetría spin fuera de rango: mn/hw0={:.2}, mx/hw0={:.2}",
            mn / hw0,
            mx / hw0
        ));
    }
    Ok(())
}

/// Regresión GPU cerca del límite de Thorne (`a* = 0.998`) en `KinematicAnalytic`:
/// devuelve `(non_finite_pixels, black_frac, white_clip_frac)`.
pub fn probe_thorne_limit_kinematic_analytic(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<(usize, f64, f64), String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let (out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-thorne-out",
    );

    let spin = 0.998_f64;
    let r_plus = kerr_horizon_r(spin, M).map_err(|e| format!("kerr_horizon_r: {e}"))?;
    let r_isco = bh_physics::kerr::isco_pro(spin, M).map_err(|e| format!("isco_pro: {e}"))?;
    let mut u = SceneUniforms::default_for_resolution(width, height);
    u.u_spin = spin as f32;
    u.u_horizon_r = r_plus as f32;
    u.u_disk_in = r_isco as f32;
    u.u_disk_out = 26.0;
    u.u_time = 120.0;
    u.u_grmhd_blend[2] = 1.0; // Medio texturizado
    u.u_grmhd_blend[3] = 0.025; // H/R aislado (sin colapso de SupernovaFallback)

    let mut enc = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-thorne-enc"),
        });
    renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
    let img_rb = encode_readback(&gpu.device, &mut enc, &out_tex, width, height, 4);
    let (scene_tex, sw, sh) = renderer.scene_texture();
    let hdr_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
    gpu.queue.submit(Some(enc.finish()));
    let img = map_readback_sync(&gpu.device, &img_rb)?;
    let hdr = map_readback_sync(&gpu.device, &hdr_rb)?;

    let mut non_finite = 0usize;
    let mut captured = 0usize;
    for px in hdr.as_chunks::<8>().0 {
        let mut bad = false;
        let mut alpha = 1.0_f32;
        for c in 0..4 {
            let v = half_to_f32(u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]));
            if !v.is_finite() {
                bad = true;
            } else if c == 3 {
                alpha = v;
            }
        }
        if bad {
            non_finite += 1;
        }
        if alpha < 0.5 {
            captured += 1;
        }
    }
    let total = ((width as usize) * (height as usize)).max(1) as f64;
    let black_frac = captured as f64 / total;

    let mut white_clipped = 0usize;
    for px in img.as_chunks::<4>().0 {
        if px[0] >= 252 && px[1] >= 252 && px[2] >= 252 {
            white_clipped += 1;
        }
    }
    let white_clip_frac = white_clipped as f64 / total;
    Ok((non_finite, black_frac, white_clip_frac))
}


/// Reporte de cobertura GPU del disco analítico `Texturizado` frente a `Planck` con `disk_out = 73 M`.
#[derive(Debug, Clone, Copy)]
pub struct TexturedDiskCoverageReport {
    pub non_finite_pixels: usize,
    /// Fracción de píxeles con emisión de disco en modo Planck.
    pub planck_coverage: f64,
    /// Fracción de píxeles con emisión de disco en modo Texturizado.
    pub textured_coverage: f64,
    /// Intersección de cobertura (`texturizado ∧ Planck`) sobre la cobertura Planck.
    pub overlap_ratio: f64,
    /// Peor cobertura relativa Texturizado/Planck en anillos radiales de pantalla con disco Planck.
    pub min_ring_ratio: f64,
    /// Luminancia HDR media del disco (modo Planck).
    pub planck_mean_lum: f64,
    /// Luminancia HDR media del disco (modo Texturizado).
    pub textured_mean_lum: f64,
}

/// Renderiza `Analítico → Texturizado` (`styleId=1`) y `Planck` (`styleId=0`) con `disk_out = 73 M`,
/// midiendo cobertura, intersección, anillos radiales y ausencia de NaN/Inf en el target HDR.
pub fn probe_analytic_textured_disk_coverage(
    width: u32,
    height: u32,
    force_software: bool,
) -> Result<TexturedDiskCoverageReport, String> {
    let gpu = init_headless_gpu(force_software)?;
    let renderer = Renderer::new(
        &gpu.device,
        &gpu.queue,
        wgpu::TextureFormat::Rgba8Unorm,
        width,
        height,
        1,
    );
    let (_out_tex, out_view) = create_offscreen_target(
        &gpu.device,
        width,
        height,
        wgpu::TextureFormat::Rgba8Unorm,
        "bh-textured-disk-out",
    );
    let spin = 0.90_f64;
    let render_style = |style: f32| -> Result<(Vec<f32>, usize), String> {
        let mut u = SceneUniforms::default_for_resolution(width, height);
        u.u_spin = spin as f32;
        u.u_horizon_r = kerr_horizon_r(spin, M).map_err(|e| format!("kerr_horizon_r: {e}"))?
            as f32;
        u.u_disk_in = 3.0;
        u.u_disk_out = 73.0;
        u.u_time = 0.0;
        u.u_disk_view = 1.0;
        u.u_grmhd_enabled = 0.0;
        u.u_grmhd_blend[2] = style;
        u.u_grmhd_blend[3] = 0.0;
        u.u_grmhd_params = [3.0, 73.0, 9_500.0, 1.0];
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-textured-disk-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc, &out_view, &u);
        let (scene_tex, sw, sh) = renderer.scene_texture();
        let scene_rb = encode_readback(&gpu.device, &mut enc, scene_tex, sw, sh, 8);
        gpu.queue.submit(Some(enc.finish()));
        let hdr = map_readback_sync(&gpu.device, &scene_rb)?;
        let mut lums = Vec::with_capacity((sw as usize) * (sh as usize));
        let mut nf = 0usize;
        for px in hdr.as_chunks::<8>().0 {
            let r = half_to_f32(u16::from_le_bytes([px[0], px[1]]));
            let g = half_to_f32(u16::from_le_bytes([px[2], px[3]]));
            let b = half_to_f32(u16::from_le_bytes([px[4], px[5]]));
            let a = half_to_f32(u16::from_le_bytes([px[6], px[7]]));
            if !r.is_finite() || !g.is_finite() || !b.is_finite() || !a.is_finite() {
                nf += 1;
                lums.push(0.0);
            } else {
                lums.push((0.2126 * r + 0.7152 * g + 0.0722 * b).max(0.0));
            }
        }
        Ok((lums, nf))
    };

    let (lum_planck, nf_p) = render_style(0.0)?;
    let (lum_tex, nf_t) = render_style(1.0)?;
    let n = lum_planck.len().min(lum_tex.len());
    let tw = width as usize;
    let cx = 0.5 * f64::from(width);
    let cy = 0.5 * f64::from(height);
    let rmax = 0.5 * (f64::from(width).powi(2) + f64::from(height).powi(2)).sqrt();
    const THRESH: f32 = 1.0e-4;
    const RINGS: usize = 6;
    let mut lit_p = 0usize;
    let mut lit_t = 0usize;
    let mut both = 0usize;
    let mut ring_p = [0usize; RINGS];
    let mut ring_t = [0usize; RINGS];
    let mut sum_p = 0.0_f64;
    let mut sum_t = 0.0_f64;
    for i in 0..n {
        let lp = lum_planck[i];
        let lt = lum_tex[i];
        let p_lit = lp > THRESH;
        let t_lit = lt > THRESH;
        if p_lit {
            lit_p += 1;
            sum_p += f64::from(lp);
        }
        if t_lit {
            lit_t += 1;
            sum_t += f64::from(lt);
        }
        if p_lit && t_lit {
            both += 1;
        }
        let x = (i % tw) as f64 + 0.5;
        let y = (i / tw) as f64 + 0.5;
        let rr = ((x - cx).powi(2) + (y - cy).powi(2)).sqrt() / rmax.max(1e-6);
        let bin = ((rr * RINGS as f64).floor() as usize).min(RINGS - 1);
        if p_lit {
            ring_p[bin] += 1;
        }
        if t_lit {
            ring_t[bin] += 1;
        }
    }
    let total = n.max(1) as f64;
    let mut min_ring_ratio = 1.0_f64;
    for b in 0..RINGS {
        if ring_p[b] >= 8 {
            min_ring_ratio = min_ring_ratio.min(ring_t[b] as f64 / ring_p[b] as f64);
        }
    }
    Ok(TexturedDiskCoverageReport {
        non_finite_pixels: nf_p + nf_t,
        planck_coverage: lit_p as f64 / total,
        textured_coverage: lit_t as f64 / total,
        overlap_ratio: if lit_p > 0 {
            both as f64 / lit_p as f64
        } else {
            0.0
        },
        min_ring_ratio,
        planck_mean_lum: sum_p / lit_p.max(1) as f64,
        textured_mean_lum: sum_t / lit_t.max(1) as f64,
    })
}
