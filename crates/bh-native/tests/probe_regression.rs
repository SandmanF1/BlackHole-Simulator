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

//! Prueba de regresión headless de la sonda visual (R2.3):
//! verifica paridad exacta contra el viewport baseline Brave 780×441 (`frac≈0.0401`, `[324, 455]`,
//! disco `0.5380`, spin ratio `3.58`) y contra 780×580 nativo.

use bh_native::probe::{
    assert_probe_contract, init_headless_gpu, probe_beaming_parity, probe_grmhd_4d_sequence,
    probe_grmhd_volume, probe_kerr_stability, probe_kinematic_evolution, probe_live_fluid_2d,
    run_probe_suite,
};
use bh_physics::config::RENDER_STEPS;
use bh_render::pipeline::{create_offscreen_target, encode_readback, strip_row_padding, Renderer};
use bh_render::uniforms::{BrightUniforms, ComposeUniforms, SceneUniforms};

#[test]
fn headless_probe_matches_visual_baseline_and_780x580() {
    // 1. Viewport exacto de Brave --window-size=780,580 (canvas 780×441):
    let r_brave = run_probe_suite(780, 441, false, None)
        .expect("wgpu headless debe renderizar 780x441");
    assert_probe_contract(&r_brave).expect("contrato 780x441");
    assert!(
        (r_brave.baseline.black_frac - 0.0401).abs() < 0.002,
        "frac 780x441={:.4} != 0.0401",
        r_brave.baseline.black_frac
    );
    assert!(
        (r_brave.baseline.shadow_left - 324).abs() <= 1
            && (r_brave.baseline.shadow_right - 455).abs() <= 1,
        "borde 780x441=[{},{}] != [324,455]",
        r_brave.baseline.shadow_left,
        r_brave.baseline.shadow_right
    );
    assert!(
        (r_brave.disk.disk_frac - 0.5380).abs() < 0.015,
        "disco 780x441={:.4} != 0.5380",
        r_brave.disk.disk_frac
    );
    assert!(
        (0.040..=0.090).contains(&r_brave.spin.disk_frac),
        "spin disk_frac 780x441={:.4} fuera de [0.040, 0.090]",
        r_brave.spin.disk_frac
    );
    assert!(
        (r_brave.spin_ratio - 3.58).abs() < 0.30,
        "spin ratio 780x441={:.2} != 3.58",
        r_brave.spin_ratio
    );

    // 2. Resolución completa 780×580 nativa:
    let r_full = run_probe_suite(780, 580, false, None)
        .expect("wgpu headless debe renderizar 780x580");
    assert_probe_contract(&r_full).expect("contrato 780x580");
}

#[test]
fn kerr_high_spin_low_quality_has_zero_nan_or_inf_in_scene() {
    let low_steps = (RENDER_STEPS / 2) as i32; // Calidad: Baja (192 pasos)
    for (w, h) in [(780, 580), (1280, 720)] {
        for spin in [0.98_f64, 0.998_f64] {
            let dump = if w == 1280 && (spin - 0.98).abs() < 1e-6 {
                std::env::var_os("BH_DUMP_KERR_PNG").map(std::path::PathBuf::from)
            } else {
                None
            };
            let rep = probe_kerr_stability(w, h, spin, low_steps, false, dump.as_deref())
                .expect("probe_kerr_stability debe renderizar");
            assert_eq!(
                rep.scene_non_finite_pixels, 0,
                "{w}x{h} spin={spin} steps={low_steps}: detectados {} píxeles NaN/Inf en scene.wgsl",
                rep.scene_non_finite_pixels
            );
            assert!(
                rep.max_hdr_channel <= 65000.0,
                "{w}x{h} spin={spin}: canal HDR {} desborda rango seguro f16",
                rep.max_hdr_channel
            );
            assert!(
                rep.upper_arc_lit_pixels > 500,
                "{w}x{h} spin={spin} steps={low_steps}: arco superior anómalamente oscuro ({} px iluminados)",
                rep.upper_arc_lit_pixels
            );
        }
    }
}

#[test]
fn grmhd_3d_torus_renders_without_nan_and_preserves_shadow() {
    let dump = std::env::var_os("BH_DUMP_GRMHD_PNG").map(std::path::PathBuf::from);
    let rep = probe_grmhd_volume(640, 480, false, dump.as_deref())
        .expect("probe_grmhd_volume debe renderizar toro Fishbone–Moncrief 3D");
    assert_eq!(rep.scene_non_finite_pixels, 0, "NaN/Inf detectados en ray-marching GRMHD");
    assert!(
        rep.div_b_max < 1e-12,
        "diagnóstico ∇·B del toro GRMHD debe ser ~0: {}",
        rep.div_b_max
    );
    assert!(
        rep.lit_pixels > 5000,
        "emisión volumétrica GRMHD demasiado baja: {} px iluminados",
        rep.lit_pixels
    );
    assert!(
        rep.lit_pixels < (rep.total_pixels * 3) / 4,
        "saturación/niebla uniforme detectada en modo GRMHD: {}/{} px iluminados",
        rep.lit_pixels,
        rep.total_pixels
    );
    assert!(
        rep.dark_sky_frac > 0.30,
        "fondo oscuro de cielo perdido al activar GRMHD: dark_sky_frac={:.4}",
        rep.dark_sky_frac
    );
    assert!(
        (0.02..=0.12).contains(&rep.black_frac),
        "sombra en modo GRMHD fuera de rango: black_frac={:.4}",
        rep.black_frac
    );
    assert!(rep.regime_label.contains("GRMHD ideal / no radiativo"));
}

#[test]
fn grmhd_and_analytic_disk_share_doppler_beaming_orientation() {
    let (cx_analytic, cx_grmhd) = probe_beaming_parity(480, 360, 0.9, false)
        .expect("probe_beaming_parity debe renderizar ambos modos");
    assert!(
        cx_analytic.abs() > 0.02 && cx_grmhd.abs() > 0.02,
        "asimetría Doppler demasiado débil: cx_analytic={cx_analytic:.4}, cx_grmhd={cx_grmhd:.4}"
    );
    assert!(
        cx_analytic * cx_grmhd > 0.0,
        "orientación de beaming Doppler invertida entre disco analítico ({cx_analytic:.4}) y GRMHD ({cx_grmhd:.4})"
    );
}

#[test]
fn kinematic_analytic_disk_evolves_over_time_without_altering_shadow() {
    let rep = probe_kinematic_evolution(480, 360, 0.5, 35.0, false)
        .expect("probe_kinematic_evolution debe renderizar");
    assert_eq!(rep.non_finite_pixels, 0, "NaN/Inf detectados en evolución cinemática");
    assert!(
        (rep.black_frac_t1 - rep.black_frac_t0).abs() < 0.002,
        "la sombra cambió al evolucionar el disco: t0={:.4}, t1={:.4}",
        rep.black_frac_t0,
        rep.black_frac_t1
    );
    assert!(
        rep.rgb_diff_rms > 1.0,
        "el disco no muestra evolución temporal significativa: rms={:.3}",
        rep.rgb_diff_rms
    );
}

#[test]
fn grmhd_4d_sequence_interpolates_across_frame_boundary_cleanly() {
    let rep = probe_grmhd_4d_sequence(480, 360, false)
        .expect("probe_grmhd_4d_sequence debe renderizar sin errores");
    assert_eq!(rep.non_finite_pixels, 0, "NaN/Inf detectados en secuencia GRMHD 4D");
    assert!(
        rep.dark_sky_frac > 0.30,
        "fondo de cielo oscuro perdido en GRMHD 4D: dark_sky_frac={:.4}",
        rep.dark_sky_frac
    );
    assert!(
        (0.02..=0.12).contains(&rep.black_frac),
        "sombra fuera de rango en GRMHD 4D: black_frac={:.4}",
        rep.black_frac
    );
    assert!(
        rep.rgb_diff_rms > 0.5,
        "secuencia GRMHD 4D no evolucionó entre frames: rms={:.3}",
        rep.rgb_diff_rms
    );
}

#[test]
fn live_fluid_2d_200_steps_is_cfl_stable_and_renders_cleanly() {
    let dump = std::env::var_os("BH_DUMP_FLUID2D_PNG").map(std::path::PathBuf::from);
    let rep = probe_live_fluid_2d(640, 480, 200, false, dump.as_deref())
        .expect("probe_live_fluid_2d debe ejecutar 200 pasos y renderizar");
    assert!(rep.steps_executed >= 200);
    assert_eq!(rep.fluid_non_finite_cells, 0, "NaN/Inf en malla 256x256 del solver 2D");
    assert_eq!(rep.scene_non_finite_pixels, 0, "NaN/Inf en render de LiveFluid2D");
    assert!(
        rep.max_sigma <= 8.0 && rep.max_sigma > 0.05,
        "explosión CFL o colapso de densidad en Fluid2D: max_sigma={}",
        rep.max_sigma
    );
    assert!(
        rep.mass_final > rep.mass_initial * 0.25 && rep.mass_final < rep.mass_initial * 2.5,
        "masa fuera de banda física tras 200 pasos: M0={:.1}, M1={:.1}",
        rep.mass_initial,
        rep.mass_final
    );
    assert!(
        rep.dark_sky_frac > 0.30,
        "cielo oscuro perdido en LiveFluid2D: dark_sky_frac={:.4}",
        rep.dark_sky_frac
    );
    assert!(
        (0.02..=0.12).contains(&rep.black_frac),
        "sombra fuera de rango en LiveFluid2D: black_frac={:.4}",
        rep.black_frac
    );
    assert!(
        rep.lit_pixels > 5000,
        "emisión demasiado baja en LiveFluid2D: {} px",
        rep.lit_pixels
    );
    assert!(
        rep.azimuthal_contrast > 0.12,
        "el disco 2D colapsó a una nube uniforme: azimuthal_contrast={:.4}",
        rep.azimuthal_contrast
    );
    assert!(
        rep.beaming_cx < -0.04,
        "asimetría Doppler demasiado débil o invertida en a*=0.90: beaming_cx={:.4}",
        rep.beaming_cx
    );
}

#[test]
fn grmhd_4d_synchrotron_renders_without_nan_and_preserves_shadow() {
    let rep = bh_native::probe::probe_grmhd_synchrotron(400, 300, false)
        .expect("sonda sincrotrón GRMHD headless");
    assert_eq!(
        rep.scene_non_finite_pixels, 0,
        "NaN/Inf detectados en emisión sincrotrón GRMHD"
    );
    assert!(
        rep.dark_sky_frac > 0.35,
        "cielo oscuro perdido en sincrotrón GRMHD: dark_sky_frac={:.4}",
        rep.dark_sky_frac
    );
    assert!(
        (0.02..=0.12).contains(&rep.black_frac),
        "sombra fuera de rango en sincrotrón GRMHD: black_frac={:.4}",
        rep.black_frac
    );
    assert!(
        rep.lit_pixels > 500,
        "emisión sincrotrón demasiado baja: {} px",
        rep.lit_pixels
    );
}

#[test]
fn live_fluid_2d_supernova_fallback_evolves_without_nan_and_forms_accretion() {
    let (inner_m0, inner_m1, fluid_nf, scene_nf, dark_sky, black_frac) =
        bh_native::probe::probe_live_fluid_2d_supernova(400, 300, 200, false)
            .expect("sonda LiveFluid2D Supernova fallback");
    assert_eq!(fluid_nf, 0, "celdas NaN/Inf en Supernova fallback");
    assert_eq!(scene_nf, 0, "píxeles NaN/Inf en render Supernova fallback");
    assert!(
        inner_m0 < 60.0,
        "la cavidad central inicial debería estar despejada (sin disco preformado): inner_m0={inner_m0:.2}"
    );
    assert!(
        inner_m1 > inner_m0 * 1.15,
        "el gas de fallback debe caer hacia el interior: inner_m0={inner_m0:.2}, inner_m1={inner_m1:.2}"
    );
    assert!(
        dark_sky > 0.25,
        "cielo oscuro perdido en Supernova fallback: dark_sky={dark_sky:.4}"
    );
    assert!(
        (0.02..=0.12).contains(&black_frac),
        "sombra fuera de rango en Supernova fallback: black_frac={black_frac:.4}"
    );
}

#[test]
fn star_catalog_lens_renders_without_nan_and_preserves_shadow() {
    let (nf, lit, dark_sky, black_frac) =
        bh_native::probe::probe_star_catalog_lens(640, 480, false)
            .expect("sonda catálogo estelar real BHCAT001");
    assert_eq!(nf, 0, "NaN/Inf detectados en catálogo estelar BHCAT001");
    assert!(
        lit > 100,
        "demasiado pocas estrellas visibles en catálogo real: {lit} px"
    );
    assert!(
        dark_sky > 0.50,
        "el fondo estelar no conserva cielo oscuro: dark_sky={dark_sky:.4}"
    );
    assert!(
        (0.02..=0.10).contains(&black_frac),
        "sombra fuera de rango con catálogo estelar: black_frac={black_frac:.4}"
    );
}

#[test]
fn galactic_band_rotates_with_world_sky_and_avoids_hdr_washout() {
    let rep = bh_native::probe::probe_galactic_band_invariance_and_hdr(400, 300, false)
        .expect("sonda banda galáctica J2000 y calibración HDR");
    assert_eq!(rep.non_finite_pixels, 0, "NaN/Inf en banda galáctica");
    // Invarianza celeste: al rotar la cámara 75° en yaw con Lente=false, la banda difusa se desplaza
    assert!(
        rep.yaw_shift_rms > 0.0001,
        "la banda galáctica permaneció casi estática al rotar la cámara: yaw_shift_rms={:.6}",
        rep.yaw_shift_rms
    );
    // Anti-lavado HDR + brillo sRGB tenue con Exposición estelar = 2.0 e Intensidad Vía Láctea = 0.25
    assert!(
        rep.mean_hdr_lum < 0.03,
        "luminancia media HDR demasiado alta (cielo lavado): mean_hdr_lum={:.4}",
        rep.mean_hdr_lum
    );
    assert!(
        rep.mean_srgb_bg < 0.12,
        "brillo sRGB medio del fondo galáctico demasiado alto: mean_srgb_bg={:.4}",
        rep.mean_srgb_bg
    );
    assert!(
        rep.above_bloom_frac < 0.02,
        "la banda difusa disparó bloom masivo: above_bloom_frac={:.4}",
        rep.above_bloom_frac
    );
    assert!(
        rep.dark_sky_frac > 0.85,
        "el fondo espacial no se mantiene oscuro: dark_sky_frac={:.4}",
        rep.dark_sky_frac
    );
    assert!(
        rep.lit_star_pixels > 60,
        "contraste de estrellas perdido sobre la banda galáctica: {} px",
        rep.lit_star_pixels
    );
}

#[test]
fn relativistic_jet_beaming_dominates_polar_view_and_vanishes_at_zero_spin() {
    let rep = bh_native::probe::probe_jet_beaming_lateral_vs_polar(400, 300, false)
        .expect("sonda jet relativista Blandford-Znajek");
    assert_eq!(rep.non_finite_pixels, 0, "NaN/Inf detectados en módulo de jets");
    assert!(
        rep.lateral_flux > 10.0,
        "el jet lateral (θ₀=60°, a*=0.95) debe ser visible: lateral_flux={:.3}",
        rep.lateral_flux
    );
    assert!(
        rep.polar_flux > rep.lateral_flux * 2.5,
        "el beaming Doppler polar (θ₀=5°, Blázar) debe superar ampliamente al lateral: polar={:.2}, lateral={:.2}",
        rep.polar_flux,
        rep.lateral_flux
    );
    assert!(
        rep.zero_spin_flux < 1e-2,
        "en Schwarzschild (a*=0) la potencia Blandford-Znajek debe ser 0: zero_spin_flux={:.4}",
        rep.zero_spin_flux
    );
}

#[test]
fn mass_scale_increases_angular_shadow_size_without_nan() {
    let (bf1, bf2, nf) = bh_native::probe::probe_mass_scale_shadow(400, 300, false)
        .expect("sonda mass_scale");
    assert_eq!(nf, 0, "NaN/Inf al variar mass_scale");
    assert!(
        bf2 > bf1 * 2.5,
        "mass_scale=2.0 debe agrandar claramente la sombra angular: bf(1.0)={bf1:.4}, bf(2.0)={bf2:.4}"
    );
}

#[test]
// Hecho por Favián M. Ramírez E. - 201810309
fn live_fluid_2d_plunging_region_reaches_horizon_without_nan() {
    let (plunge_mass, fluid_nf, scene_nf, black_frac) =
        bh_native::probe::probe_live_fluid_2d_plunging_region(400, 300, false)
            .expect("sonda plunging region LiveFluid2D");
    assert_eq!(fluid_nf, 0, "celdas NaN/Inf en plunging region LiveFluid2D");
    assert_eq!(scene_nf, 0, "píxeles NaN/Inf en render plunging region");
    assert!(
        plunge_mass > 20.0,
        "debe existir densidad física real entre r_ISCO y r_+: plunge_mass={plunge_mass:.2}"
    );
    assert!(
        (0.02..=0.12).contains(&black_frac),
        "sombra fuera de rango en plunging region: black_frac={black_frac:.4}"
    );
}

#[test]
fn thorne_limit_kinematic_analytic_is_stable_and_avoids_white_clip() {
    let (non_finite, black_frac, white_clip_frac) =
        bh_native::probe::probe_thorne_limit_kinematic_analytic(400, 300, false)
            .expect("sonda límite de Thorne a*=0.998");
    assert_eq!(non_finite, 0, "NaN/Inf detectados en límite de Thorne a*=0.998");
    assert!(
        black_frac > 0.005 && black_frac < 0.15,
        "sombra fuera de rango en a*=0.998: black_frac={black_frac:.4}"
    );
    assert!(
        white_clip_frac < 0.15,
        "recorte excesivo a blanco sólido en a*=0.998: white_clip_frac={white_clip_frac:.4}"
    );
}


#[test]
fn analytic_textured_disk_out_73_keeps_full_body_without_hollow_rings() {
    let rep = bh_native::probe::probe_analytic_textured_disk_coverage(400, 240, false)
        .expect("sonda GPU Analítico → Texturizado con disk_out=73 M");
    assert_eq!(
        rep.non_finite_pixels, 0,
        "NaN/Inf detectados en Analítico → Texturizado (disk_out=73 M)"
    );
    assert!(
        rep.planck_coverage > 0.03 && rep.textured_coverage > 0.03,
        "cobertura de disco demasiado baja: Planck={:.4}, Texturizado={:.4}",
        rep.planck_coverage,
        rep.textured_coverage
    );
    assert!(
        rep.overlap_ratio > 0.80,
        "Texturizado pierde el cuerpo continuo de Planck: overlap={:.3} (Planck={:.4}, Tex={:.4})",
        rep.overlap_ratio,
        rep.planck_coverage,
        rep.textured_coverage
    );
    assert!(
        rep.min_ring_ratio > 0.70,
        "anillos huecos en Analítico → Texturizado: min_ring_ratio={:.3}",
        rep.min_ring_ratio
    );
    assert!(
        rep.textured_mean_lum > rep.planck_mean_lum * 0.35
            && rep.textured_mean_lum < rep.planck_mean_lum * 4.0,
        "emisión media Texturizado fuera de rango comparable a Planck: Planck={:.4}, Tex={:.4}",
        rep.planck_mean_lum,
        rep.textured_mean_lum
    );
    assert!(
        rep.textured_outer_contrast > 5.0 && rep.textured_dark_valley_frac > 0.20,
        "contraste de relieve insuficiente en Analítico → Texturizado: p90/p20={:.2}, valles_oscuros={:.3}",
        rep.textured_outer_contrast,
        rep.textured_dark_valley_frac
    );
    assert_eq!(
        rep.textured_view_non_finite, 0,
        "NaN/Inf detectados en vista normal Analítico → Texturizado"
    );
    assert!(
        (0.01..=0.14).contains(&rep.textured_shadow_black_frac),
        "sombra fuera de rango en Analítico → Texturizado: black_frac={:.4}",
        rep.textured_shadow_black_frac
    );
}

#[test]
fn offscreen_capture_super_resolution_preserves_renderer_state_and_shadow() {
    let gpu = init_headless_gpu(false).expect("gpu headless para captura offscreen");
    let aa = 1u32;
    let formats = [
        wgpu::TextureFormat::Rgba8Unorm,
        wgpu::TextureFormat::Bgra8Unorm,
        wgpu::TextureFormat::Rgba16Float,
    ];
    for format in formats {
        let mut renderer = Renderer::new(&gpu.device, &gpu.queue, format, 320, 180, aa);
        renderer.resize_scaled(&gpu.device, 320, 180, 0.75, aa);
        assert_eq!(renderer.size(), (320, 180));
        assert_eq!(renderer.scene_size(), (240, 135));

        let uniforms = SceneUniforms::default_for_resolution(320, 180);
        let cap = renderer
            .capture_frame_rgba8(
                &gpu.device,
                &gpu.queue,
                640,
                360,
                &uniforms,
                BrightUniforms::default(),
                ComposeUniforms::for_scene_size(640, 360, aa),
            )
            .unwrap_or_else(|e| panic!("captura offscreen 640x360 en {format:?}: {e}"));
        assert_eq!((cap.width, cap.height), (640, 360));
        assert_eq!(cap.rgba8.len(), 640 * 360 * 4);

        // Sombra central oscura y disco/cielo visible en la imagen capturada.
        let mut center_dark = 0u32;
        let mut lit = 0u32;
        for y in 140..220 {
            for x in 280..360 {
                let off = (y * 640 + x) * 4;
                let max_c = cap.rgba8[off]
                    .max(cap.rgba8[off + 1])
                    .max(cap.rgba8[off + 2]);
                if max_c < 24 {
                    center_dark += 1;
                }
            }
        }
        for px in cap.rgba8.as_chunks::<4>().0 {
            let max_c = px[0].max(px[1]).max(px[2]);
            if max_c > 40 {
                lit += 1;
            }
        }
        assert!(
            center_dark > 2000,
            "{format:?}: sombra central no preservada en captura: {center_dark} px oscuros"
        );
        assert!(
            lit > 1000,
            "{format:?}: disco/cielo no visible en captura: {lit} px iluminados"
        );

        // El renderer vuelve a su tamaño/escala interactivos y renderiza otro frame sin errores.
        assert_eq!(renderer.size(), (320, 180));
        assert_eq!(renderer.scene_size(), (240, 135));
        let (_tex, view) = create_offscreen_target(
            &gpu.device,
            320,
            180,
            format,
            "bh-capture-post-check",
        );
        let mut enc = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-capture-post-enc"),
            });
        renderer.render_to_view(&gpu.queue, &mut enc, &view, &uniforms);
        gpu.queue.submit(Some(enc.finish()));
        gpu.device
            .poll(wgpu::PollType::wait_indefinitely())
            .expect("poll tras frame posterior a captura");
    }
}

fn readback_rgba8(
    device: &wgpu::Device,
    queue: &wgpu::Queue,
    texture: &wgpu::Texture,
    width: u32,
    height: u32,
) -> Vec<u8> {
    let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
        label: Some("bh-srgb-parity-readback"),
    });
    let rb = encode_readback(device, &mut enc, texture, width, height, 4);
    queue.submit(Some(enc.finish()));
    let slice = rb.buffer.slice(..);
    let (tx, rx) = std::sync::mpsc::channel();
    slice.map_async(wgpu::MapMode::Read, move |res| {
        let _ = tx.send(res);
    });
    device
        .poll(wgpu::PollType::wait_indefinitely())
        .expect("poll readback");
    rx.recv().expect("map channel").expect("map async");
    let data = slice.get_mapped_range().expect("mapped range");
    let out = strip_row_padding(&data, width, height, 4, rb.bytes_per_row);
    drop(data);
    rb.buffer.unmap();
    out
}

fn luma_mean_and_p50(rgba: &[u8]) -> (f64, f64) {
    let mut vals: Vec<f64> = rgba
        .as_chunks::<4>()
        .0
        .iter()
        .map(|px| {
            let r = f64::from(px[0]) / 255.0;
            let g = f64::from(px[1]) / 255.0;
            let b = f64::from(px[2]) / 255.0;
            0.2126 * r + 0.7152 * g + 0.0722 * b
        })
        .collect();
    let mean = vals.iter().sum::<f64>() / vals.len().max(1) as f64;
    vals.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let p50 = vals.get(vals.len() / 2).copied().unwrap_or(0.0);
    (mean, p50)
}

#[test]
fn capture_srgb_parity_matches_viewport_luminance_and_2x_resolution() {
    let gpu = init_headless_gpu(false).expect("gpu headless para paridad sRGB");
    let format = wgpu::TextureFormat::Bgra8UnormSrgb;
    let aa = 1u32;
    let base_w = 320u32;
    let base_h = 180u32;
    let mut renderer = Renderer::new(&gpu.device, &gpu.queue, format, base_w, base_h, aa);
    let uniforms = SceneUniforms::default_for_resolution(base_w, base_h);
    let bright = BrightUniforms::default();
    let mut compose = ComposeUniforms::for_scene_size(base_w, base_h, aa);
    compose.u_exposure = 1.6;
    compose.u_tonemap = 1.0;
    compose.u_contrast = 1.1;
    compose.u_saturation = 1.1;
    compose.u_strength = 0.15;
    compose.u_rcas_sharpness = 0.5;

    // Ruta normal del viewport hacia un target Bgra8UnormSrgb.
    let (tex, view) = create_offscreen_target(
        &gpu.device,
        base_w,
        base_h,
        format,
        "bh-srgb-parity-normal",
    );
    let mut enc = gpu
        .device
        .create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-srgb-parity-enc"),
        });
    renderer.render_to_view_with_post(
        &gpu.queue,
        &mut enc,
        &view,
        &uniforms,
        bright,
        compose,
    );
    gpu.queue.submit(Some(enc.finish()));
    let mut normal = readback_rgba8(&gpu.device, &gpu.queue, &tex, base_w, base_h);
    for px in normal.as_chunks_mut::<4>().0 {
        px.swap(0, 2);
    }

    // Ruta de captura offscreen a la misma resolución.
    let cap_base = renderer
        .capture_frame_rgba8(
            &gpu.device,
            &gpu.queue,
            base_w,
            base_h,
            &uniforms,
            bright,
            compose,
        )
        .expect("captura base sRGB");
    assert_eq!((cap_base.width, cap_base.height), (base_w, base_h));
    assert_eq!(cap_base.rgba8.len(), (base_w * base_h * 4) as usize);

    let (mean_n, p50_n) = luma_mean_and_p50(&normal);
    let (mean_c, p50_c) = luma_mean_and_p50(&cap_base.rgba8);
    assert!(
        (mean_n - mean_c).abs() < 0.02,
        "luminancia media viewport vs captura: normal={mean_n:.4} captura={mean_c:.4}"
    );
    assert!(
        (p50_n - p50_c).abs() < 0.02,
        "percentil 50 viewport vs captura: normal={p50_n:.4} captura={p50_c:.4}"
    );

    // Captura a 2x resolución mantiene la luminancia media.
    let cap_2x = renderer
        .capture_frame_rgba8(
            &gpu.device,
            &gpu.queue,
            base_w * 2,
            base_h * 2,
            &uniforms,
            bright,
            compose,
        )
        .expect("captura 2x sRGB");
    assert_eq!((cap_2x.width, cap_2x.height), (base_w * 2, base_h * 2));
    let (mean_2x, _) = luma_mean_and_p50(&cap_2x.rgba8);
    assert!(
        (mean_c - mean_2x).abs() < 0.03,
        "luminancia media base vs 2x: base={mean_c:.4} 2x={mean_2x:.4}"
    );
}
