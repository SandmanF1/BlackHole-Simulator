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

//! Aplicación nativa interactiva (`winit 0.30` + `wgpu 30` + `egui-wgpu 0.38` + `egui-winit 0.38`).
//!
//! Conecta `bh-physics` + `bh-render` + `bh-frontend-core` con ventana interactiva,
//! panel científico en vivo, persistencia local de ajustes/keybindings y captura PNG.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc;
use std::sync::Arc;
use std::time::{Duration, Instant};

use bh_frontend_core::input::InputState;
use bh_frontend_core::keymap::{EdgeAction, Keymap};
use bh_frontend_core::presets::{
    builtin_astrophysical_presets, AstrophysicalProfile, PresetCamera, UserProfileStore,
};
use bh_frontend_core::settings::{
    format_geom_time_physical, CaptureResolution, DiskEvolutionMode, ExactMatterSource,
    FluidInitialState, GalacticTint, GasVisualStyle, GrmhdEmissionModel, PrerenderProfile,
    Settings, StarBackgroundMode, TonemapMode, TIME_SPEED_MAX_M_PER_S, TIME_SPEED_PRESETS,
};
use bh_grmhd::{generate_grmhd_preset_sequence, BhVolSequence, GrmhdPreset};
use bh_physics::config::{
    B_CRIT, CAM_WORLD_UP, DEFAULT_SEED, DT_SIM, KERR_A_STAR_MAX, M, MAX_TICKS_PER_FRAME,
    ORBIT_PRESETS, QUALITY_PRESETS, RENDER_FOCAL, RS, SPIN_PRESETS, STRETCH_GAIN,
};
use bh_physics::kerr::{
    horizon_r as kerr_horizon_r, isco_pro as kerr_isco_pro,
    photon_sphere_r_pro as kerr_photon_sphere_r,
};
use bh_physics::ship::ShipSpawnOpts;
use bh_physics::sim::{
    advance_accumulator, capture_flash_level, create_sim, step_sim, telemetry, Accumulator,
    FrameInput, Sim, SimOpts,
};
use bh_physics::state::{Phase, PhaseCommand};
use bh_physics::units::{geom_to_km, MASS_PRESETS};
use bh_ref_cpu::exact_movie::{
    bake_exact_sequence, ExactMovieConfig, ExactMovieSequence, ExactPixelData, ExactSource,
    PrerenderMode,
};
use bh_render::camera::{
    create_camera, look_at, project_to_screen, update_camera, CameraInput, CameraMode, CameraState,
};
use bh_render::pipeline::Renderer;
use bh_render::uniforms::{BrightUniforms, ComposeUniforms, SceneUniforms};
use winit::application::ApplicationHandler;
use winit::dpi::PhysicalSize;
use winit::event::{ElementState, MouseButton, WindowEvent};
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop};
use winit::keyboard::{KeyCode, PhysicalKey};
use winit::window::{Window, WindowId};

use crate::probe::write_png;

fn config_dir() -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))?;
    Some(base.join("blackhole-sim"))
}

fn load_settings() -> Settings {
    let Some(dir) = config_dir() else {
        return Settings::default();
    };
    std::fs::read_to_string(dir.join("settings.json"))
        .ok()
        .and_then(|raw| Settings::from_json(&raw).ok())
        .unwrap_or_default()
}

fn save_settings(settings: &Settings) {
    if let (Some(dir), Ok(json)) = (config_dir(), settings.to_json()) {
        let _ = std::fs::create_dir_all(&dir);
        let _ = std::fs::write(dir.join("settings.json"), json);
    }
}

/// Devuelve una ruta libre siguiendo autonumeración correlativa (`nombre_001.ext`, ...).
pub fn next_available_path(base_path: &Path) -> PathBuf {
    if !base_path.exists() {
        return base_path.to_path_buf();
    }
    let parent = base_path.parent().unwrap_or_else(|| Path::new(""));
    let stem = base_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("archivo");
    let ext = base_path.extension().and_then(|s| s.to_str());
    let mut idx: u64 = 1;
    loop {
        let name = match ext {
            Some(e) => format!("{stem}_{idx:03}.{e}"),
            None => format!("{stem}_{idx:03}"),
        };
        let candidate = parent.join(name);
        if !candidate.exists() {
            return candidate;
        }
        idx += 1;
    }
}

fn capture_resolution_selector(ui: &mut egui::Ui, value: &mut CaptureResolution) {
    ui.horizontal_wrapped(|ui| {
        ui.label("Captura:");
        for r in CaptureResolution::ALL {
            if ui.selectable_label(*value == r, r.label()).clicked() {
                *value = r;
            }
        }
    });
}

fn load_keymap() -> Keymap {
    let Some(dir) = config_dir() else {
        return Keymap::default();
    };
    std::fs::read_to_string(dir.join("keymap.json"))
        .ok()
        .and_then(|raw| Keymap::from_json(&raw).ok())
        .unwrap_or_default()
}

fn save_keymap(keymap: &Keymap) {
    if let (Some(dir), Ok(json)) = (config_dir(), keymap.to_json()) {
        let _ = std::fs::create_dir_all(&dir);
        let _ = std::fs::write(dir.join("keymap.json"), json);
    }
}

fn load_user_profiles() -> UserProfileStore {
    let Some(dir) = config_dir() else {
        return UserProfileStore::default();
    };
    let mut store = std::fs::read_to_string(dir.join("profiles.json"))
        .ok()
        .and_then(|raw| UserProfileStore::from_json(&raw).ok())
        .unwrap_or_default();
    let presets_dir = dir.join("presets");
    if let Ok(entries) = std::fs::read_dir(&presets_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("json") {
                if let Ok(raw) = std::fs::read_to_string(&path) {
                    if let Ok(prof) = serde_json::from_str::<AstrophysicalProfile>(&raw) {
                        if prof.is_physically_allowed() && prof.settings.validate().is_ok() {
                            store.upsert(prof);
                        }
                    }
                }
            }
        }
    }
    store
}

fn save_user_profiles(store: &UserProfileStore) {
    if let (Some(dir), Ok(json)) = (config_dir(), store.to_json()) {
        let _ = std::fs::create_dir_all(&dir);
        let _ = std::fs::write(dir.join("profiles.json"), json);
        let presets_dir = dir.join("presets");
        let _ = std::fs::create_dir_all(&presets_dir);
        for prof in &store.profiles {
            if let Ok(p_json) = serde_json::to_string_pretty(prof) {
                let _ = std::fs::write(presets_dir.join(format!("{}.json", prof.id)), p_json);
            }
        }
    }
}

fn keycode_to_dom(code: KeyCode) -> Option<&'static str> {
    Some(match code {
        KeyCode::KeyW => "KeyW",
        KeyCode::KeyS => "KeyS",
        KeyCode::KeyA => "KeyA",
        KeyCode::KeyD => "KeyD",
        KeyCode::KeyX => "KeyX",
        KeyCode::Space => "Space",
        KeyCode::ShiftLeft => "ShiftLeft",
        KeyCode::ShiftRight => "ShiftRight",
        KeyCode::ArrowUp => "ArrowUp",
        KeyCode::ArrowDown => "ArrowDown",
        KeyCode::ArrowLeft => "ArrowLeft",
        KeyCode::ArrowRight => "ArrowRight",
        KeyCode::KeyC => "KeyC",
        KeyCode::KeyP => "KeyP",
        KeyCode::Enter => "Enter",
        KeyCode::KeyR => "KeyR",
        KeyCode::Digit1 => "Digit1",
        KeyCode::Digit2 => "Digit2",
        KeyCode::Digit3 => "Digit3",
        KeyCode::Digit4 => "Digit4",
        KeyCode::KeyM => "KeyM",
        KeyCode::KeyF => "KeyF",
        KeyCode::KeyO => "KeyO",
        KeyCode::KeyL => "KeyL",
        KeyCode::KeyG => "KeyG",
        KeyCode::KeyE => "KeyE",
        KeyCode::F1 => "F1",
        _ => return None,
    })
}

struct GpuWindowState {
    window: Arc<Window>,
    surface: wgpu::Surface<'static>,
    device: wgpu::Device,
    queue: wgpu::Queue,
    surface_config: wgpu::SurfaceConfiguration,
    renderer: Renderer,
    egui_ctx: egui::Context,
    egui_state: egui_winit::State,
    egui_renderer: egui_wgpu::Renderer,
    adapter_name: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum PanelTab {
    Simulacion,
    Graficos,
    Fisica,
    Presets,
}

// Hecho por Favián M. Ramírez E. - 201810309
struct InteractiveApp {
    gpu: Option<GpuWindowState>,
    sim: Sim,
    acc: Accumulator,
    camera: CameraState,
    settings: Settings,
    keymap: Keymap,
    input: InputState,
    paused: bool,
    panel_open: bool,
    panel_tab: PanelTab,
    help_open: bool,
    mouse_drag: bool,
    last_cursor: Option<(f64, f64)>,
    cursor_px: [f64; 2],
    visual_time: f64,
    capture_flash_frames: u32,
    last_frame: Instant,
    fps_smooth: f64,
    frame_ms_smooth: f64,
    status_msg: String,
    request_screenshot: bool,
    grmhd_preset: GrmhdPreset,
    grmhd_seq: Option<BhVolSequence>,
    grmhd_loaded_pair: Option<(usize, usize)>,
    grmhd_loop: bool,
    grmhd_path_input: String,
    fluid_inject_angle: f32,
    fluid_inject_pending: bool,
    fluid_inject_held: bool,
    fluid_reset_pending: bool,
    fluid_time_m: f64,
    fluid_preevolve_remaining_m: f64,
    builtin_presets: Vec<AstrophysicalProfile>,
    user_profiles: UserProfileStore,
    new_profile_name: String,
    active_profile_id: String,
    auto_exposure_ev_smooth: f64,
    probe_placing: bool,
    probe_screen_uv: Option<[f32; 2]>,
    probe_popup_open: bool,
    prev_cam_pos: [f64; 3],
    prev_cam_basis: [f64; 9],
    // Modo prerenderizado CPU f64 (perfiles Exacto y Cinematográfico, secuencias y sondas)
    exact_cfg: ExactMovieConfig,
    exact_seq: Option<ExactMovieSequence>,
    exact_tex: Option<egui::TextureHandle>,
    exact_tex_frame_idx: Option<usize>,
    exact_tex_post_key: Option<(u64, u8, u64, u64, u64, u64)>,
    exact_rendered_sig: Option<u64>,
    exact_play_frame: usize,
    exact_playing: bool,
    exact_play_fps: f32,
    exact_play_accum: f64,
    exact_show_baked: bool,
    exact_baking: bool,
    exact_progress_done: Arc<AtomicUsize>,
    exact_progress_pixels: Arc<AtomicUsize>,
    exact_progress_total: usize,
    exact_progress_pixels_total: usize,
    exact_cancel: Arc<AtomicBool>,
    exact_rx: Option<mpsc::Receiver<ExactMovieSequence>>,
    exact_export_rx: Option<mpsc::Receiver<ExactMovieSequence>>,
    exact_export_progress_done: Arc<AtomicUsize>,
    exact_export_progress_pixels: Arc<AtomicUsize>,
    exact_export_progress_total: usize,
    exact_export_progress_pixels_total: usize,
    exact_export_cancel: Arc<AtomicBool>,
    exact_export_base_path: Option<PathBuf>,
    exact_export_dims: (u32, u32),
    exact_saved_probes: Vec<(usize, f64, [f32; 2], ExactPixelData)>,
}

impl InteractiveApp {
    fn new() -> Self {
        let mut sim = create_sim(DEFAULT_SEED, SimOpts::default()).expect("sim inicial");
        sim = step_sim(
            &sim,
            &FrameInput {
                phase_command: Some(PhaseCommand::Start),
                ..FrameInput::default()
            },
        )
        .expect("transición start");

        // Cámara inicial a distancia prudencial (36 M), centrada con margen y a 5° sobre el ecuador,
        // mirando hacia -Y (encuadre frontal del Centro Galáctico / Sgr A* y Great Rift).
        let mut camera = CameraState::default();
        let elev = 5.0_f64.to_radians();
        let dist = 36.0_f64;
        let init_pos = [0.0, dist * elev.cos(), dist * elev.sin()];
        if let Ok(basis) = look_at(init_pos, [0.0, 0.0, 0.0], CAM_WORLD_UP) {
            camera.pos = init_pos;
            camera.basis = basis;
        }

        let mut settings = load_settings();
        settings.ensure_safe_observer_scale(dist);

        Self {
            gpu: None,
            sim,
            acc: Accumulator::default(),
            camera,
            settings,
            keymap: load_keymap(),
            input: InputState::default(),
            paused: false,
            panel_open: true,
            panel_tab: PanelTab::Simulacion,
            help_open: false,
            mouse_drag: false,
            last_cursor: None,
            cursor_px: [0.0, 0.0],
            visual_time: 0.0,
            capture_flash_frames: 0,
            last_frame: Instant::now(),
            fps_smooth: 60.0,
            frame_ms_smooth: 16.6,
            status_msg: String::new(),
            request_screenshot: false,
            grmhd_preset: GrmhdPreset::EquilibriumFm,
            grmhd_seq: None,
            grmhd_loaded_pair: None,
            grmhd_loop: true,
            grmhd_path_input: String::new(),
            fluid_inject_angle: 0.0,
            fluid_inject_pending: false,
            fluid_inject_held: false,
            fluid_reset_pending: true,
            fluid_time_m: 0.0,
            fluid_preevolve_remaining_m: 0.0,
            builtin_presets: builtin_astrophysical_presets(),
            user_profiles: load_user_profiles(),
            new_profile_name: String::new(),
            active_profile_id: "schwarzschild_canonico".to_string(),
            auto_exposure_ev_smooth: 0.0,
            probe_placing: false,
            probe_screen_uv: None,
            probe_popup_open: false,
            prev_cam_pos: camera.pos,
            prev_cam_basis: camera.basis,
            exact_cfg: ExactMovieConfig::default(),
            exact_seq: None,
            exact_tex: None,
            exact_tex_frame_idx: None,
            exact_tex_post_key: None,
            exact_rendered_sig: None,
            exact_play_frame: 0,
            exact_playing: true,
            exact_play_fps: 12.0,
            exact_play_accum: 0.0,
            exact_show_baked: false,
            exact_baking: false,
            exact_progress_done: Arc::new(AtomicUsize::new(0)),
            exact_progress_pixels: Arc::new(AtomicUsize::new(0)),
            exact_progress_total: 0,
            exact_progress_pixels_total: 0,
            exact_cancel: Arc::new(AtomicBool::new(false)),
            exact_rx: None,
            exact_export_rx: None,
            exact_export_progress_done: Arc::new(AtomicUsize::new(0)),
            exact_export_progress_pixels: Arc::new(AtomicUsize::new(0)),
            exact_export_progress_total: 0,
            exact_export_progress_pixels_total: 0,
            exact_export_cancel: Arc::new(AtomicBool::new(false)),
            exact_export_base_path: None,
            exact_export_dims: (0, 0),
            exact_saved_probes: Vec::new(),
        }
    }

    fn apply_astrophysical_profile(&mut self, profile: &AstrophysicalProfile) {
        if let Some(ref reason) = profile.rejected_reason {
            self.status_msg = format!("[!] {}: {reason}", profile.name);
            return;
        }
        self.settings = profile.settings.clone();
        self.settings.advanced.ref_mass_sun = self.settings.mass_sun;
        self.active_profile_id = profile.id.clone();

        // Posicionar cámara libre según (distance_m, inclination_deg, azimuth_deg)
        let pos = profile.camera.position();
        if let Ok(basis) = look_at(pos, [0.0, 0.0, 0.0], CAM_WORLD_UP) {
            self.camera.mode = CameraMode::Free;
            self.camera.pos = pos;
            self.camera.basis = basis;
            self.camera.aim_x = 0.0;
            self.camera.aim_y = 0.0;
        }

        // Gestionar requisito GRMHD con degradación explícita si falta el .bhvol externo
        if self.settings.evolution_mode == DiskEvolutionMode::Grmhd4D {
            match profile.grmhd_hint.as_deref() {
                Some("sane_t800") => self.load_grmhd_preset(GrmhdPreset::MriSaneT800),
                Some("mad_t1500") => self.load_grmhd_preset(GrmhdPreset::MriMadT1500),
                Some(path) if !path.is_empty() => {
                    if std::path::Path::new(path).exists() {
                        self.load_bhvol_from_path(path);
                    } else {
                        self.settings.evolution_mode = DiskEvolutionMode::KinematicAnalytic;
                        self.settings.grmhd_enabled = false;
                        self.status_msg = format!(
                            "[!] Preset '{}' degradado a disco analítico: snapshot '{}' no encontrado",
                            profile.name, path
                        );
                        save_settings(&self.settings);
                        return;
                    }
                }
                _ => self.load_grmhd_preset(GrmhdPreset::EquilibriumFm),
            }
        } else if self.settings.evolution_mode == DiskEvolutionMode::LiveFluid2D {
            self.fluid_reset_pending = true;
        }
        save_settings(&self.settings);
        self.status_msg = format!("Perfil aplicado: {}", profile.name);
    }

    fn current_preset_camera(&self) -> PresetCamera {
        let [x, y, z] = self.camera.pos;
        let d = (x * x + y * y + z * z).sqrt().max(8.0);
        let inc = (z / d).clamp(-1.0, 1.0).acos().to_degrees();
        let az = x.atan2(y).to_degrees();
        PresetCamera {
            distance_m: d,
            inclination_deg: inc,
            azimuth_deg: az,
        }
    }

    fn ensure_grmhd_sequence(&mut self) {
        if self.grmhd_seq.is_none() {
            match generate_grmhd_preset_sequence(self.grmhd_preset) {
                Ok(seq) => {
                    self.grmhd_seq = Some(seq);
                    self.grmhd_loaded_pair = None;
                }
                Err(e) => {
                    self.status_msg = format!("Error preset GRMHD: {e}");
                }
            }
        }
    }

    fn load_grmhd_preset(&mut self, preset: GrmhdPreset) {
        self.grmhd_preset = preset;
        match generate_grmhd_preset_sequence(preset) {
            Ok(seq) => {
                if let Some(first) = seq.frames.first() {
                    self.settings.spin = f64::from(first.header.spin_a).clamp(0.0, KERR_A_STAR_MAX);
                }
                self.status_msg = format!("Cargado preset GRMHD: {} ({} frames)", preset.label(), seq.len());
                self.grmhd_seq = Some(seq);
                self.grmhd_loaded_pair = None;
            }
            Err(e) => {
                self.status_msg = format!("Error generando preset: {e}");
            }
        }
    }

    fn load_bhvol_from_path(&mut self, path_str: &str) {
        let trimmed = path_str.trim();
        if trimmed.is_empty() {
            self.status_msg = "Indica una ruta a un archivo .bhvol".to_string();
            return;
        }
        match std::fs::read(trimmed) {
            Ok(bytes) => match BhVolSequence::from_bytes(&bytes, trimmed) {
                Ok(seq) => {
                    if let Some(first) = seq.frames.first() {
                        self.settings.spin =
                            f64::from(first.header.spin_a).clamp(0.0, KERR_A_STAR_MAX);
                    }
                    self.status_msg = format!("Cargado .bhvol: {} ({} frames)", trimmed, seq.len());
                    self.grmhd_seq = Some(seq);
                    self.grmhd_loaded_pair = None;
                    self.settings.evolution_mode = DiskEvolutionMode::Grmhd4D;
                    self.settings.grmhd_enabled = true;
                }
                Err(e) => self.status_msg = format!("Error parseando .bhvol: {e}"),
            },
            Err(e) => self.status_msg = format!("No se pudo leer '{trimmed}': {e}"),
        }
    }

    fn exact_post_params(&self) -> (f64, u8, f64, f64, f64, f64) {
        let adv = &self.settings.advanced;
        let exposure_eff = (adv.exposure * 2.0_f64.powf(adv.exposure_ev)).clamp(0.01, 64.0);
        let tonemap = if adv.tonemap.as_shader_id() > 0.5 {
            1_u8
        } else {
            0_u8
        };
        (
            exposure_eff,
            tonemap,
            adv.contrast,
            adv.saturation,
            adv.bloom_strength,
            adv.ffx_rcas_sharpness,
        )
    }

    fn exact_post_key(&self) -> (u64, u8, u64, u64, u64, u64) {
        let (exp, tm, con, sat, bl, rcas) = self.exact_post_params();
        (
            exp.to_bits(),
            tm,
            con.to_bits(),
            sat.to_bits(),
            bl.to_bits(),
            rcas.to_bits(),
        )
    }

    fn current_prerender_sig(&self) -> u64 {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        let (p, _) = self.effective_cam_pos();
        let adv = &self.settings.advanced;
        (adv.prerender_profile as u8).hash(&mut h);
        (adv.exact_matter_source as u8).hash(&mut h);
        (adv.grmhd_emission as u8).hash(&mut h);
        (self.grmhd_preset as u8).hash(&mut h);
        self.settings.spin.to_bits().hash(&mut h);
        self.settings.mass_sun.to_bits().hash(&mut h);
        adv.ref_mass_sun.to_bits().hash(&mut h);
        adv.temp_mass_coupling.hash(&mut h);
        for v in p {
            v.to_bits().hash(&mut h);
        }
        adv.disk_enabled.hash(&mut h);
        adv.disk_in.to_bits().hash(&mut h);
        adv.disk_out.to_bits().hash(&mut h);
        adv.disk_temp.to_bits().hash(&mut h);
        adv.disk_gain.to_bits().hash(&mut h);
        (self.settings.gas_style as u8).hash(&mut h);
        adv.galactic_tint.as_id().hash(&mut h);
        self.exact_cfg.width.hash(&mut h);
        self.exact_cfg.height.hash(&mut h);
        self.exact_cfg.spp.hash(&mut h);
        self.exact_cfg.rtol.to_bits().hash(&mut h);
        self.exact_cfg.returning_radiation.hash(&mut h);
        self.exact_cfg.include_sky.hash(&mut h);
        self.exact_cfg.num_frames.hash(&mut h);
        self.exact_cfg.t_end_m.to_bits().hash(&mut h);
        self.exact_cfg.cam_orbit_sweep_rad.to_bits().hash(&mut h);
        if adv.prerender_profile == PrerenderProfile::Cinematic {
            adv.cinematic_path_bounces.hash(&mut h);
            self.exact_cfg.disk_aspect_h_r.to_bits().hash(&mut h);
            self.exact_cfg.gas_opacity.to_bits().hash(&mut h);
            self.exact_cfg.scatter_albedo.to_bits().hash(&mut h);
            self.exact_cfg.hg_anisotropy.to_bits().hash(&mut h);
        }
        h.finish()
    }

    fn build_exact_config(&mut self) -> ExactMovieConfig {
        if self.settings.advanced.prerender_profile == PrerenderProfile::Exact
            && self.settings.gas_style == GasVisualStyle::CinematicGargantua
        {
            self.settings.gas_style = GasVisualStyle::ScientificPlanck;
        }
        let (p, _) = self.effective_cam_pos();
        let r0 = (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt().max(6.0);
        let theta0 = (p[2] / r0)
            .clamp(-0.999, 0.999)
            .acos()
            .clamp(0.05, std::f64::consts::PI - 0.05);
        let phi0 = p[1].atan2(p[0]);
        let temp_scale = if self.settings.advanced.temp_mass_coupling {
            (10.0 / self.settings.mass_sun.max(1.0))
                .powf(0.25)
                .clamp(0.35, 2.5)
        } else {
            1.0
        };
        let (exposure_eff, tonemap, contrast, saturation, bloom_strength, rcas) =
            self.exact_post_params();
        let mut cfg = self.exact_cfg.clone();
        cfg.mode = match self.settings.advanced.prerender_profile {
            PrerenderProfile::Exact => PrerenderMode::Exact,
            PrerenderProfile::Cinematic => PrerenderMode::Cinematic,
        };
        cfg.exact_source = match self.settings.advanced.exact_matter_source {
            ExactMatterSource::NovikovThorne => ExactSource::NovikovThorne,
            ExactMatterSource::GrmhdVolume => ExactSource::GrmhdVolume,
        };
        cfg.grmhd_synchrotron =
            self.settings.advanced.grmhd_emission == GrmhdEmissionModel::ThermalSynchrotron;
        if cfg.mode == PrerenderMode::Exact && cfg.exact_source == ExactSource::GrmhdVolume {
            self.ensure_grmhd_sequence();
            cfg.grmhd_volume = self
                .grmhd_seq
                .as_ref()
                .and_then(|s| s.frames.first())
                .map(|v| Arc::new(v.clone()));
        } else {
            cfg.grmhd_volume = None;
        }
        cfg.mass = M;
        cfg.spin = self.settings.spin;
        cfg.cam_r0 = r0;
        cfg.cam_theta0 = theta0;
        cfg.cam_phi0 = phi0;
        cfg.disk_enabled = self.settings.advanced.disk_enabled;
        cfg.disk_in = self.settings.advanced.disk_in;
        cfg.disk_out = self.settings.advanced.disk_out;
        cfg.disk_temp_peak_k = self.settings.advanced.disk_temp * temp_scale;
        cfg.disk_gain = self.settings.advanced.disk_gain;
        cfg.exposure = exposure_eff;
        cfg.tonemap = tonemap;
        cfg.contrast = contrast;
        cfg.saturation = saturation;
        cfg.bloom_strength = bloom_strength;
        cfg.path_bounces = if cfg.mode == PrerenderMode::Cinematic {
            self.settings.advanced.cinematic_path_bounces.min(8)
        } else {
            0
        };
        cfg.gas_style = if cfg.mode == PrerenderMode::Exact
            && self.settings.gas_style == GasVisualStyle::CinematicGargantua
        {
            0
        } else {
            self.settings.gas_style.as_shader_id() as u8
        };
        cfg.sky_tint = self.settings.advanced.galactic_tint.as_id();
        cfg.ffx_denoise = self.settings.advanced.ffx_denoise;
        cfg.ffx_rcas = rcas;
        cfg
    }

    fn start_exact_bake(&mut self) {
        if self.exact_baking {
            return;
        }
        let cfg = self.build_exact_config();
        self.exact_rendered_sig = Some(self.current_prerender_sig());

        let total = cfg.num_frames.max(1);
        let pixels_per_frame = (cfg.width.max(16) as usize) * (cfg.height.max(16) as usize);
        let pixels_total = total * pixels_per_frame;
        let prog = Arc::new(AtomicUsize::new(0));
        let prog_pixels = Arc::new(AtomicUsize::new(0));
        let cancel = Arc::new(AtomicBool::new(false));
        let (tx, rx) = mpsc::channel();
        self.exact_progress_done = Arc::clone(&prog);
        self.exact_progress_pixels = Arc::clone(&prog_pixels);
        self.exact_progress_total = total;
        self.exact_progress_pixels_total = pixels_total;
        self.exact_cancel = Arc::clone(&cancel);
        self.exact_rx = Some(rx);
        self.exact_baking = true;
        let profile_lbl = self.settings.advanced.prerender_profile.label();
        self.status_msg = format!(
            "Renderizando {profile_lbl} ({}×{}, {total} frames, {} spp)...",
            cfg.width, cfg.height, cfg.spp
        );

        std::thread::spawn(move || {
            let seq = bake_exact_sequence(&cfg, &prog, &prog_pixels, &cancel);
            let _ = tx.send(seq);
        });
    }

    fn request_exact_png_export(&mut self) {
        if self.exact_export_rx.is_some() {
            self.status_msg = "Exportación PNG en curso...".to_string();
            return;
        }
        let active_meta = self
            .exact_seq
            .as_ref()
            .and_then(|s| s.frames.get(self.exact_play_frame))
            .map(|f| (f.index, f.t_sim_m, f.cam_phi0, f.width, f.height));
        let (base_w, base_h) = active_meta
            .map(|(_, _, _, w, h)| (w, h))
            .unwrap_or((self.exact_cfg.width.max(1), self.exact_cfg.height.max(1)));
        let (cap_w, cap_h) = self.settings.capture_resolution.resolve(base_w, base_h);
        let cap_w = cap_w.max(1);
        let cap_h = cap_h.max(1);

        if let Some((idx, _, _, fw, fh)) = active_meta {
            if fw == cap_w && fh == cap_h {
                let mut frame = match self.exact_seq.as_ref().and_then(|s| s.frames.get(self.exact_play_frame)) {
                    Some(f) => f.clone(),
                    None => return,
                };
                let (exp, tm, con, sat, bl, rcas) = self.exact_post_params();
                frame.retonemap(exp, tm, con, sat, bl, rcas);
                let base_path = PathBuf::from(format!("exact_f64_frame_{idx:03}.png"));
                let path = next_available_path(&base_path);
                match frame.save_png(&path) {
                    Ok(()) => {
                        self.status_msg = format!(
                            "Guardado: {} ({}×{})",
                            path.display(),
                            frame.width,
                            frame.height
                        );
                    }
                    Err(e) => self.status_msg = format!("Error PNG exacto: {e}"),
                }
                return;
            }
        }

        let seq_cam = self
            .exact_seq
            .as_ref()
            .map(|s| (s.config.cam_r0, s.config.cam_theta0));
        let mut cfg = self.build_exact_config();
        if let Some((_, t_sim, cam_phi, _, _)) = active_meta {
            if let Some((cam_r0, cam_theta0)) = seq_cam {
                cfg.cam_r0 = cam_r0;
                cfg.cam_theta0 = cam_theta0;
            }
            cfg.cam_phi0 = cam_phi;
            cfg.t_start_m = t_sim;
        } else {
            cfg.t_start_m = self.visual_time;
        }
        cfg.width = cap_w;
        cfg.height = cap_h;
        cfg.num_frames = 1;
        cfg.t_end_m = cfg.t_start_m;
        cfg.cam_orbit_sweep_rad = 0.0;

        let base_path = PathBuf::from(format!(
            "exact_f64_frame_{:03}.png",
            active_meta.map_or(0, |(idx, _, _, _, _)| idx)
        ));
        let pixels_total = (cap_w as usize) * (cap_h as usize);
        let prog = Arc::new(AtomicUsize::new(0));
        let prog_pixels = Arc::new(AtomicUsize::new(0));
        let cancel = Arc::new(AtomicBool::new(false));
        let (tx, rx) = mpsc::channel();
        self.exact_export_progress_done = Arc::clone(&prog);
        self.exact_export_progress_pixels = Arc::clone(&prog_pixels);
        self.exact_export_progress_total = 1;
        self.exact_export_progress_pixels_total = pixels_total;
        self.exact_export_cancel = Arc::clone(&cancel);
        self.exact_export_base_path = Some(base_path);
        self.exact_export_dims = (cap_w, cap_h);
        self.exact_export_rx = Some(rx);
        self.status_msg = format!("Exportando PNG {cap_w}×{cap_h}...");

        std::thread::spawn(move || {
            let seq = bake_exact_sequence(&cfg, &prog, &prog_pixels, &cancel);
            let _ = tx.send(seq);
        });
    }

    fn reset_orbit(&mut self, preset_idx: usize) {
        let preset = &ORBIT_PRESETS[preset_idx.min(ORBIT_PRESETS.len() - 1)];
        let opts = SimOpts {
            spawn: ShipSpawnOpts {
                r: preset.r,
                e: preset.e.unwrap_or(0.0),
                at_rest: preset.at_rest,
                ..ShipSpawnOpts::default()
            },
            ..SimOpts::default()
        };
        if let Ok(s0) = create_sim(DEFAULT_SEED, opts) {
            if let Ok(s1) = step_sim(
                &s0,
                &FrameInput {
                    phase_command: Some(PhaseCommand::Start),
                    ..FrameInput::default()
                },
            ) {
                self.sim = s1;
                self.acc = Accumulator::default();
                self.capture_flash_frames = 0;
                self.status_msg = format!("Órbita: {}", preset.name);
            }
        }
    }

    /// Posición de cámara en unidades adimensionales de `M` para el shader (`u_m = 1.0` siempre),
    /// manteniendo al observador estático en distancia física cuando cambia `mass_sun`.
    /// Devuelve `(cam_pos_shader, horizon_reached_observer)`.
    fn effective_cam_pos(&self) -> ([f64; 3], bool) {
        let ratio = self.settings.mass_ratio();
        let r_plus = kerr_horizon_r(self.settings.spin, M).unwrap_or(RS);
        let raw = [
            self.camera.pos[0] / ratio,
            self.camera.pos[1] / ratio,
            self.camera.pos[2] / ratio,
        ];
        let r_raw = (raw[0] * raw[0] + raw[1] * raw[1] + raw[2] * raw[2]).sqrt().max(1e-6);
        let min_r = 1.15 * r_plus;
        if r_raw < min_r {
            let s = min_r / r_raw;
            ([raw[0] * s, raw[1] * s, raw[2] * s], true)
        } else {
            (raw, false)
        }
    }

    fn build_uniforms(&self, width: u32, height: u32) -> SceneUniforms {
        let mut u = SceneUniforms::default_for_resolution(width, height);
        let (cam_eff, _) = self.effective_cam_pos();
        u.u_cam_pos = [cam_eff[0] as f32, cam_eff[1] as f32, cam_eff[2] as f32];
        u.u_cam_basis = SceneUniforms::pack_basis(&self.camera.basis);
        let preset = self
            .settings
            .quality_preset()
            .unwrap_or(&QUALITY_PRESETS[1]);
        u.u_steps = preset.steps as i32;
        let adv = &self.settings.advanced;
        // Invariancia de escala de Kerr: u_m = 1.0 siempre en shader y solvers
        u.u_m = M as f32;
        u.u_spin = self.settings.spin as f32;
        u.u_horizon_r = if self.settings.spin > 0.0 {
            kerr_horizon_r(self.settings.spin, M).unwrap_or(RS) as f32
        } else {
            RS as f32
        };
        u.u_lens = if self.settings.lens { 1.0 } else { 0.0 };
        u.u_grav = if self.settings.grav { 1.0 } else { 0.0 };
        u.u_disk_view = if self.settings.disk_view { 1.0 } else { 0.0 };
        u.u_disk_in = adv.disk_in as f32;
        u.u_disk_out = adv.disk_out.max(adv.disk_in + 1.0) as f32;
        // Escalado térmico físico opcional T_eff ∝ M^(-1/4) (Shakura–Sunyaev)
        let temp_scale = if adv.temp_mass_coupling {
            (10.0 / self.settings.mass_sun.max(1.0)).powf(0.25).clamp(0.35, 2.5)
        } else {
            1.0
        };
        u.u_disk_temp = (adv.disk_temp * temp_scale) as f32;
        u.u_disk_gain = if adv.disk_enabled {
            adv.disk_gain as f32
        } else {
            0.0
        };
        u.u_star_density = adv.star_density as f32;
        u.u_star_bg_density = adv.star_bg_density as f32;
        u.u_star_bg_gain = adv.star_bg_gain as f32;
        u.u_nebula = adv.nebula as f32;
        let star_grid_res = self
            .gpu
            .as_ref()
            .map_or(64.0, |g| g.renderer.star_catalog_header().grid_res as f32);
        u.u_star_catalog = [
            if adv.star_background == StarBackgroundMode::RealCatalog {
                1.0
            } else {
                0.0
            },
            star_grid_res,
            adv.star_exposure.clamp(0.2, 4.0) as f32,
            if adv.galactic_band {
                adv.galactic_band_intensity.clamp(0.0, 1.0) as f32
            } else {
                0.0
            },
        ];
        u.u_jet_params = [
            if adv.jet_enabled { 1.0 } else { 0.0 },
            adv.jet_lorentz_gamma.clamp(1.5, 15.0) as f32,
            adv.jet_opening_angle.clamp(0.06, 0.35) as f32,
            adv.jet_power_scale.clamp(0.1, 4.0) as f32,
        ];
        u.u_jet_extra = [
            adv.jet_spectral_alpha.clamp(0.4, 1.2) as f32,
            f32::from(adv.galactic_tint.as_id()),
            0.0,
            0.0,
        ];
        u.u_grmhd_enabled = match self.settings.evolution_mode {
            DiskEvolutionMode::KinematicAnalytic | DiskEvolutionMode::ExactOffline => 0.0,
            DiskEvolutionMode::Grmhd4D => 1.0,
            DiskEvolutionMode::LiveFluid2D => 2.0,
        };
        if let Some(gpu) = self.gpu.as_ref() {
            let hdr = gpu.renderer.grmhd_header();
            let op = adv.gas_opacity.clamp(0.05, 2.5) as f32;
            if self.settings.evolution_mode == DiskEvolutionMode::LiveFluid2D {
                let r_plus_geom = kerr_horizon_r(self.settings.spin, 1.0).unwrap_or(2.0);
                let r_min_grid = (1.05 * r_plus_geom).max(1.10);
                let r_max_grid = adv.disk_out.clamp(12.0, 42.0);
                let r_inner_cut = if adv.disk_in > 6.2 {
                    adv.disk_in.min(r_max_grid - 2.0)
                } else {
                    r_min_grid
                };
                u.u_grmhd_params = [
                    r_min_grid as f32,
                    r_max_grid as f32,
                    r_inner_cut as f32,
                    op,
                ];
            } else {
                let op_param = if self.settings.evolution_mode == DiskEvolutionMode::Grmhd4D {
                    1.1 * op
                } else {
                    op
                };
                u.u_grmhd_params = [
                    hdr.r_min,
                    hdr.r_max,
                    hdr.temp_scale_k * (temp_scale as f32),
                    op_param,
                ];
            }
        }
        u.u_grmhd_blend[2] = self.settings.gas_style.as_shader_id();
        u.u_grmhd_blend[3] = if self.settings.evolution_mode == DiskEvolutionMode::Grmhd4D {
            adv.grmhd_emission.as_shader_id()
        } else {
            let base_hr = adv.disk_aspect_h_r.clamp(0.008, 0.20);
            let eff_hr = if self.settings.evolution_mode == DiskEvolutionMode::LiveFluid2D
                && adv.fluid_init == FluidInitialState::SupernovaFallback
            {
                // Colapso vertical físico: remanente nebular 3D (H/R ~ 0.36) -> disco delgado (base_hr)
                let collapse = (-self.fluid_time_m / 450.0).exp();
                base_hr + (0.36 - base_hr).max(0.0) * collapse
            } else {
                base_hr
            };
            eff_hr.clamp(0.008, 0.55) as f32
        };
        if self.settings.evolution_mode == DiskEvolutionMode::Grmhd4D {
            if let Some(seq) = self.grmhd_seq.as_ref() {
                let (_, _, alpha, dt_frame) = seq.sample_pair(self.visual_time, self.grmhd_loop);
                u.u_grmhd_blend[0] = alpha;
                u.u_grmhd_blend[1] = dt_frame;
            }
        }
        u.u_time = self.visual_time as f32;
        if self.sim.state.phase == Phase::Captured {
            let lvl = capture_flash_level(self.capture_flash_frames);
            u.u_redshift = lvl as f32;
            u.u_stretch = (lvl * STRETCH_GAIN) as f32;
        }
        u
    }

    fn step_simulation(&mut self, dt: f64) {
        let frame = self.input.take_frame(&self.keymap);

        if frame.has_edge(EdgeAction::Pause) {
            self.paused = !self.paused;
        }
        if frame.has_edge(EdgeAction::PanelToggle) {
            self.panel_open = !self.panel_open;
        }
        if frame.has_edge(EdgeAction::LensToggle) {
            self.settings.lens = !self.settings.lens;
            save_settings(&self.settings);
        }
        if frame.has_edge(EdgeAction::GravToggle) {
            self.settings.grav = !self.settings.grav;
            save_settings(&self.settings);
        }
        if frame.has_edge(EdgeAction::Restart) || frame.has_edge(EdgeAction::Preset1) {
            self.reset_orbit(0);
        } else if frame.has_edge(EdgeAction::Preset2) {
            self.reset_orbit(1);
        } else if frame.has_edge(EdgeAction::Preset3) {
            self.reset_orbit(2);
        } else if frame.has_edge(EdgeAction::Preset4) {
            self.reset_orbit(3);
        }

        if !self.paused {
            self.visual_time += dt * self.settings.time_speed_m_per_s;
            if let Ok(step) = advance_accumulator(self.acc, dt, MAX_TICKS_PER_FRAME) {
                self.acc.carry = step.carry;
                let ship_cmd = if self.camera.mode == CameraMode::Ship {
                    frame.to_ship_commands()
                } else {
                    bh_physics::ship::ThrustCommands::default()
                };
                let input = FrameInput {
                    commands: ship_cmd,
                    dt: DT_SIM,
                    phase_command: None,
                    orient: None,
                };
                for _ in 0..step.ticks {
                    if let Ok(next) = step_sim(&self.sim, &input) {
                        self.sim = next;
                    }
                }
            }
            if self.sim.state.phase == Phase::Captured {
                self.capture_flash_frames = self.capture_flash_frames.saturating_add(1);
            }
        }

        let cam_input = CameraInput {
            thrust_forward: frame.thrust_forward,
            thrust_left: frame.thrust_left,
            thrust_up: frame.thrust_up,
            mouse_dx: frame.mouse_dx,
            mouse_dy: frame.mouse_dy,
            cam_yaw: frame.cam_yaw,
            cam_pitch: frame.cam_pitch,
            camera_toggle: frame.has_edge(EdgeAction::CameraToggle),
        };
        if let Ok(next_cam) = update_camera(
            &self.camera,
            &cam_input,
            self.sim.ship.pos,
            self.sim.state.phase,
            dt,
        ) {
            self.camera = next_cam;
        }
    }

    fn render_frame(&mut self) {
        let now = Instant::now();
        let dt = (now - self.last_frame).as_secs_f64().clamp(0.0, 0.1);
        self.last_frame = now;
        let ms = dt * 1000.0;
        self.frame_ms_smooth = self.frame_ms_smooth * 0.9 + ms * 0.1;
        if self.frame_ms_smooth > 0.0 {
            self.fps_smooth = 1000.0 / self.frame_ms_smooth;
        }

        // Mientras se renderiza en CPU f64, pausar simulación y pasos GPU/compute
        if !self.exact_baking {
            self.step_simulation(dt);

            if self.settings.evolution_mode == DiskEvolutionMode::Grmhd4D {
                self.ensure_grmhd_sequence();
                if let (Some(seq), Some(gpu)) = (self.grmhd_seq.as_ref(), self.gpu.as_mut()) {
                    let (idx_a, idx_b, _, _) = seq.sample_pair(self.visual_time, self.grmhd_loop);
                    if self.grmhd_loaded_pair != Some((idx_a, idx_b)) {
                        gpu.renderer.upload_grmhd_pair(
                            &gpu.device,
                            &gpu.queue,
                            &seq.frames[idx_a],
                            &seq.frames[idx_b],
                        );
                        self.grmhd_loaded_pair = Some((idx_a, idx_b));
                    }
                }
            }

            if self.settings.evolution_mode == DiskEvolutionMode::LiveFluid2D {
                if let Some(gpu) = self.gpu.as_ref() {
                    let r_plus_geom = kerr_horizon_r(self.settings.spin, 1.0).unwrap_or(2.0);
                    let r_min_grid = ((1.05 * r_plus_geom).max(1.10)) as f32;
                    let r_max_grid = self.settings.advanced.disk_out.clamp(12.0, 42.0) as f32;
                    if self.fluid_reset_pending {
                        let is_sn = self.settings.advanced.fluid_init
                            == FluidInitialState::SupernovaFallback;
                        gpu.renderer.fluid2d().reset_with_range(
                            &gpu.queue,
                            r_min_grid,
                            r_max_grid,
                            is_sn,
                        );
                        self.fluid_reset_pending = false;
                        self.fluid_time_m = 0.0;
                        self.fluid_preevolve_remaining_m = 0.0;
                    }
                    let dt_geom = if self.fluid_preevolve_remaining_m > 0.0 {
                        let step_m = self.fluid_preevolve_remaining_m.min(
                            f64::from(bh_render::fluid2d::FLUID2D_MAX_SUBSTEPS)
                                * f64::from(bh_render::fluid2d::FLUID2D_DT_SUB),
                        );
                        self.fluid_preevolve_remaining_m =
                            (self.fluid_preevolve_remaining_m - step_m).max(0.0);
                        step_m as f32
                    } else if self.paused {
                        0.0
                    } else {
                        (dt * self.settings.time_speed_m_per_s) as f32
                    };
                    let inject = if self.fluid_inject_pending || self.fluid_inject_held {
                        let continuous = self.fluid_inject_held && !self.fluid_inject_pending;
                        self.fluid_inject_pending = false;
                        self.fluid_inject_angle = (self.fluid_inject_angle
                            + if continuous { 0.18 } else { 1.37 })
                            % std::f32::consts::TAU;
                        let r_inj = self.settings.advanced.fluid_inject_r.clamp(4.5, 26.0) as f32;
                        let amp = if continuous { 0.65 } else { 2.2 };
                        Some([r_inj, self.fluid_inject_angle, amp])
                    } else {
                        None
                    };
                    let max_frame_m = f64::from(bh_render::fluid2d::FLUID2D_MAX_SUBSTEPS)
                        * f64::from(bh_render::fluid2d::FLUID2D_DT_SUB);
                    if dt_geom > 1e-6 || inject.is_some() {
                        gpu.renderer.fluid2d().step_with_range(
                            &gpu.device,
                            &gpu.queue,
                            r_min_grid,
                            r_max_grid,
                            dt_geom,
                            self.fluid_time_m as f32,
                            self.settings.spin as f32,
                            self.settings.advanced.fluid_alpha_visc as f32,
                            self.settings.advanced.fluid_mdot as f32,
                            self.settings.advanced.fluid_clumpy_inflow,
                            inject,
                        );
                        self.fluid_time_m += f64::from(dt_geom).min(max_frame_m);
                    }
                }
            }
        }

        // Sondear si terminó el render CPU f64 en segundo plano
        if let Some(rx) = self.exact_rx.as_ref() {
            if let Ok(seq) = rx.try_recv() {
                let n = seq.frames.len();
                self.exact_seq = Some(seq);
                self.exact_tex_frame_idx = None;
                self.exact_tex_post_key = None;
                self.exact_play_frame = 0;
                self.exact_play_accum = 0.0;
                self.exact_show_baked = n > 0;
                self.exact_baking = false;
                self.exact_rx = None;
                self.status_msg = format!("Renderizado listo ({n} frames). Clic derecho para sonda f64.");
            }
        }
        // Sondear exportación PNG asíncrona en alta resolución (sin tocar la vista previa)
        let export_result = self
            .exact_export_rx
            .as_ref()
            .and_then(|rx| rx.try_recv().ok());
        if let Some(seq) = export_result {
            let cancelled = self.exact_export_cancel.load(Ordering::Relaxed);
            let base = self
                .exact_export_base_path
                .take()
                .unwrap_or_else(|| PathBuf::from("exact_f64_frame_000.png"));
            self.exact_export_rx = None;
            if cancelled || seq.frames.is_empty() {
                self.status_msg = "Exportación PNG cancelada".to_string();
            } else {
                let frame = &seq.frames[0];
                let path = next_available_path(&base);
                match frame.save_png(&path) {
                    Ok(()) => {
                        self.status_msg = format!(
                            "Guardado: {} ({}×{})",
                            path.display(),
                            frame.width,
                            frame.height
                        );
                    }
                    Err(e) => self.status_msg = format!("Error PNG exacto: {e}"),
                }
            }
        }
        // Avanzar reproducción de secuencia prerenderizada f64 si está activa
        if self.settings.evolution_mode == DiskEvolutionMode::ExactOffline
            && self.exact_show_baked
            && self.exact_playing
        {
            if let Some(seq) = self.exact_seq.as_ref() {
                if seq.frames.len() > 1 {
                    self.exact_play_accum += dt * f64::from(self.exact_play_fps.max(1.0));
                    let adv = self.exact_play_accum.floor() as usize;
                    if adv > 0 {
                        self.exact_play_accum -= adv as f64;
                        self.exact_play_frame = (self.exact_play_frame + adv) % seq.frames.len();
                    }
                }
            }
        }

        let Some(gpu) = self.gpu.as_ref() else {
            return;
        };
        let width = gpu.surface_config.width;
        let height = gpu.surface_config.height;
        if width == 0 || height == 0 {
            return;
        }

        let uniforms = self.build_uniforms(width, height);
        let grmhd_hdr = gpu.renderer.grmhd_header();
        let tel = telemetry(&self.sim).ok();
        let adapter_name = gpu.adapter_name.clone();
        let fps = self.fps_smooth;
        let frame_ms = self.frame_ms_smooth;
        let cam_mode = self.camera.mode;
        let mut settings = self.settings.clone();
        let mut paused = self.paused;
        let mut panel_open = self.panel_open;
        let mut help_open = self.help_open;
        let mut reset_req: Option<usize> = None;
        let mut toggle_cam_mode = false;
        let mut screenshot_req = false;
        let mut export_telemetry_req = false;
        let mut reset_keymap_req = false;
        let (cam_eff_pos, horizon_reached_obs) = self.effective_cam_pos();
        let mut cam_snapshot = self.camera;
        cam_snapshot.pos = cam_eff_pos;
        let cam_moved = (0..3).any(|i| (self.camera.pos[i] - self.prev_cam_pos[i]).abs() > 1e-6)
            || (0..9).any(|i| (self.camera.basis[i] - self.prev_cam_basis[i]).abs() > 1e-6);
        self.prev_cam_pos = self.camera.pos;
        self.prev_cam_basis = self.camera.basis;
        let mut reset_sim_time_req = false;
        let mut preset_req: Option<GrmhdPreset> = None;
        let mut load_bhvol_req = false;
        let mut fluid_inject_req = false;
        let mut fluid_inject_held = false;
        let mut fluid_reset_req = false;
        let mut fluid_preevolve_req = false;
        let mut panel_tab = self.panel_tab;
        let mut apply_profile_req: Option<AstrophysicalProfile> = None;
        let mut save_user_profile_req = false;
        let mut delete_user_profile_id: Option<String> = None;
        let mut new_profile_name = self.new_profile_name.clone();
        let builtin_presets = self.builtin_presets.clone();
        let user_profiles_list = self.user_profiles.profiles.clone();
        let active_profile_id = self.active_profile_id.clone();
        let fluid_time_m = self.fluid_time_m;
        let fluid_preevolve_rem = self.fluid_preevolve_remaining_m;
        let mut sim_time_m = self.visual_time;
        let mut grmhd_loop = self.grmhd_loop;
        let mut grmhd_path_input = self.grmhd_path_input.clone();
        let active_preset = self.grmhd_preset;
        let seq_info = self.grmhd_seq.as_ref().map(|s| {
            let (ia, ib, alpha, _) = s.sample_pair(sim_time_m, grmhd_loop);
            (s.label.clone(), s.len(), s.duration_m(), ia, ib, alpha)
        });
        let mut probe_placing = self.probe_placing;
        let mut probe_screen_uv = self.probe_screen_uv;
        let mut probe_popup_open = self.probe_popup_open;
        let status_msg = self.status_msg.clone();
        let mut exact_cfg = self.exact_cfg.clone();
        let mut exact_play_frame = self.exact_play_frame;
        let mut exact_playing = self.exact_playing;
        let mut exact_play_fps = self.exact_play_fps;
        let mut exact_show_baked = self.exact_show_baked;
        let exact_baking = self.exact_baking;
        let exact_export_active = self.exact_export_rx.is_some();
        let exact_export_done = self.exact_export_progress_done.load(Ordering::Relaxed);
        let exact_export_pixels_done = self.exact_export_progress_pixels.load(Ordering::Relaxed);
        let exact_export_total = self.exact_export_progress_total;
        let exact_export_pixels_total = self.exact_export_progress_pixels_total;
        let exact_export_dims = self.exact_export_dims;
        let exact_done = self.exact_progress_done.load(Ordering::Relaxed);
        let exact_pixels_done = self.exact_progress_pixels.load(Ordering::Relaxed);
        let exact_total = self.exact_progress_total;
        let exact_pixels_total = self.exact_progress_pixels_total;
        let exact_frame_count = self.exact_seq.as_ref().map_or(0, |s| s.frames.len());
        let exact_frame_meta = self.exact_seq.as_ref().and_then(|s| {
            let f = s.frames.get(exact_play_frame)?;
            Some((f.index, f.t_sim_m, f.width, f.height, f.shadow_fraction()))
        });
        let exact_probe_sample: Option<ExactPixelData> =
            if settings.evolution_mode == DiskEvolutionMode::ExactOffline && exact_show_baked {
                probe_screen_uv.and_then(|uv| {
                    let f = self.exact_seq.as_ref()?.frames.get(exact_play_frame)?;
                    Some(f.sample_uv(f64::from(uv[0]), f64::from(uv[1])))
                })
            } else {
                None
            };
        let exact_saved_count = self.exact_saved_probes.len();
        let mut exact_start_bake_req = false;
        let mut exact_cancel_bake_req = false;
        let mut exact_export_png_req = false;
        let mut exact_export_cancel_req = false;
        let mut exact_export_csv_req = false;
        let mut exact_save_probe_req = false;
        let mut exact_clear_probes_req = false;

        let exact_params_dirty =
            exact_frame_count > 0 && self.exact_rendered_sig != Some(self.current_prerender_sig());
        let exact_post_params = self.exact_post_params();
        let exact_post_key = self.exact_post_key();

        // Actualizar textura egui del fotograma prerenderizado cuando cambia el frame o el post-proceso HDR
        let show_exact_frame = settings.evolution_mode == DiskEvolutionMode::ExactOffline
            && exact_show_baked
            && exact_frame_count > 0;
        let gpu = self.gpu.as_mut().expect("gpu inicializado");
        if show_exact_frame
            && (self.exact_tex_frame_idx != Some(exact_play_frame)
                || self.exact_tex_post_key != Some(exact_post_key))
        {
            if let Some(f) = self
                .exact_seq
                .as_mut()
                .and_then(|s| s.frames.get_mut(exact_play_frame))
            {
                let (exp, tm, con, sat, bl, rcas) = exact_post_params;
                f.retonemap(exp, tm, con, sat, bl, rcas);
                let img = egui::ColorImage::from_rgba_unmultiplied(
                    [f.width as usize, f.height as usize],
                    &f.rgba8,
                );
                let handle = gpu.egui_ctx.load_texture(
                    "exact-offline-frame",
                    img,
                    egui::TextureOptions::LINEAR,
                );
                self.exact_tex = Some(handle);
                self.exact_tex_frame_idx = Some(exact_play_frame);
                self.exact_tex_post_key = Some(exact_post_key);
            }
        }
        let exact_tex_id = if show_exact_frame {
            self.exact_tex.as_ref().map(|t| t.id())
        } else {
            None
        };
        let preset_aa = settings.quality_preset().map_or(1, |p| p.aa);
        gpu.renderer.resize_scaled(
            &gpu.device,
            width,
            height,
            settings.advanced.render_scale as f32,
            preset_aa,
        );

        let frame = match gpu.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(f)
            | wgpu::CurrentSurfaceTexture::Suboptimal(f) => f,
            wgpu::CurrentSurfaceTexture::Lost | wgpu::CurrentSurfaceTexture::Outdated => {
                gpu.surface.configure(&gpu.device, &gpu.surface_config);
                return;
            }
            wgpu::CurrentSurfaceTexture::Timeout
            | wgpu::CurrentSurfaceTexture::Occluded
            | wgpu::CurrentSurfaceTexture::Validation => return,
        };
        let view = frame
            .texture
            .create_view(&wgpu::TextureViewDescriptor::default());

        let raw_input = gpu.egui_state.take_egui_input(&gpu.window);
        let full_output = gpu.egui_ctx.run_ui(raw_input, |ui| {
            let ctx = ui.ctx();
            if ctx.input(|i| i.key_pressed(egui::Key::F2)) {
                help_open = !help_open;
            }
            if let Some(tid) = exact_tex_id {
                let bg = ctx.layer_painter(egui::LayerId::background());
                let rect = egui::Rect::from_min_size(
                    egui::pos2(0.0, 0.0),
                    egui::vec2(width as f32, height as f32),
                );
                bg.image(
                    tid,
                    rect,
                    egui::Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0)),
                    egui::Color32::WHITE,
                );
            }
            if settings.overlays || (show_exact_frame && probe_popup_open) {
                draw_overlays(
                    ctx,
                    &cam_snapshot,
                    width as f32,
                    height as f32,
                    settings.spin,
                    settings.mass_sun,
                    settings.advanced.disk_in,
                    settings.advanced.disk_out,
                    settings.advanced.disk_temp,
                    probe_screen_uv,
                    &mut probe_popup_open,
                    !show_exact_frame && settings.overlays,
                    exact_probe_sample,
                    &mut exact_save_probe_req,
                );
            }
            // HUD superior limpio estilo videojuego (1–2 filas sin recuadro estorboso, configurable)
            egui::Area::new(egui::Id::unique("hud-top"))
                .fixed_pos(egui::pos2(12.0, 10.0))
                .interactable(false)
                .show(ctx, |ui| {
                    egui::Frame::NONE.show(ui, |ui| {
                        let hud_font = egui::FontId::monospace(12.5);
                        let hud_color = egui::Color32::from_rgba_unmultiplied(232, 240, 250, 235);
                        let dim_color = egui::Color32::from_rgba_unmultiplied(165, 195, 225, 220);
                        let km_str = |r_m: f64| -> String {
                            match geom_to_km(r_m, settings.mass_sun) {
                                Ok(km) if km >= 1e6 => format!("{km:.2e} km"),
                                Ok(km) => format!("{km:.1} km"),
                                Err(_) => String::new(),
                            }
                        };

                        let mut row1: Vec<String> = Vec::new();
                        if settings.advanced.hud_show_fps {
                            row1.push(format!("{fps:.0} FPS ({frame_ms:.1} ms)"));
                        }
                        if settings.advanced.hud_show_metric {
                            let rp = kerr_horizon_r(settings.spin, M).unwrap_or(RS);
                            let rph = kerr_photon_sphere_r(settings.spin, M).unwrap_or(3.0 * M);
                            let risco = kerr_isco_pro(settings.spin, M).unwrap_or(6.0 * M);
                            row1.push(format!(
                                "a*={:.3} | r+={rp:.2}M ({}) | r_ph={rph:.2}M | ISCO={risco:.2}M",
                                settings.spin,
                                km_str(rp),
                            ));
                        }
                        if settings.advanced.hud_show_time {
                            row1.push(format!(
                                "t={sim_time_m:.1}M ({})",
                                format_geom_time_physical(sim_time_m, settings.mass_sun)
                            ));
                        }
                        if !row1.is_empty() {
                            ui.label(
                                egui::RichText::new(row1.join("   |   "))
                                    .font(hud_font.clone())
                                    .color(hud_color),
                            );
                        }

                        let mut row2: Vec<String> = Vec::new();
                        if settings.advanced.hud_show_camera {
                            let r_cam = (cam_snapshot.pos[0].powi(2)
                                + cam_snapshot.pos[1].powi(2)
                                + cam_snapshot.pos[2].powi(2))
                            .sqrt();
                            let elev_deg =
                                (cam_snapshot.pos[2] / r_cam.max(1e-6)).clamp(-1.0, 1.0).asin().to_degrees();
                            row2.push(format!(
                                "Cam r={r_cam:.1}M ({}) elev={elev_deg:+.1}°",
                                km_str(r_cam)
                            ));
                        }
                        if horizon_reached_obs {
                            row2.push("[!] Horizonte alcanza al observador (distancia acotada a 1.15 r+)".to_string());
                        }
                        if cam_mode == CameraMode::Ship {
                            if let Some(t) = tel {
                                row2.push(format!(
                                    "Nave r={:.2} r_s | v={:.3}c | z={:.3} | dτ/dt={:.3} | fuel={:.1} kg | {}",
                                    t.r / RS,
                                    t.v,
                                    t.z_grav,
                                    t.dilation,
                                    t.fuel,
                                    t.phase.as_str()
                                ));
                            }
                        }
                        if probe_placing {
                            row2.push("[Sonda activa: clic izquierdo en el visor para colocar]".to_string());
                        }
                        if !row2.is_empty() {
                            ui.label(
                                egui::RichText::new(row2.join("   |   "))
                                    .font(hud_font)
                                    .color(dim_color),
                            );
                        }
                    });
                });

            if exact_baking {
                egui::Window::new("Renderizando (CPU f64)")
                    .anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0])
                    .collapsible(false)
                    .resizable(false)
                    .show(ctx, |ui| {
                        let frac = if exact_pixels_total > 0 {
                            (exact_pixels_done as f32 / exact_pixels_total as f32).clamp(0.0, 1.0)
                        } else if exact_total > 0 {
                            (exact_done as f32 / exact_total as f32).clamp(0.0, 1.0)
                        } else {
                            0.0
                        };
                        let pct = frac * 100.0;
                        let frame_now = if exact_total > 0 {
                            (exact_done + 1).min(exact_total)
                        } else {
                            0
                        };
                        ui.label("Render en tiempo real pausado durante el cálculo CPU.");
                        ui.add(
                            egui::ProgressBar::new(frac)
                                .text(format!("Frame {frame_now} / {exact_total} · {pct:.1}%")),
                        );
                        if ui.button("Cancelar").clicked() {
                            exact_cancel_bake_req = true;
                        }
                    });
            }
            if exact_export_active {
                egui::Window::new("Exportando PNG (CPU f64)")
                    .anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0])
                    .collapsible(false)
                    .resizable(false)
                    .show(ctx, |ui| {
                        let frac = if exact_export_pixels_total > 0 {
                            (exact_export_pixels_done as f32
                                / exact_export_pixels_total as f32)
                                .clamp(0.0, 1.0)
                        } else if exact_export_total > 0 {
                            (exact_export_done as f32 / exact_export_total as f32)
                                .clamp(0.0, 1.0)
                        } else {
                            0.0
                        };
                        let pct = frac * 100.0;
                        ui.label(format!(
                            "Exportando PNG {}×{} · {:.1}%",
                            exact_export_dims.0, exact_export_dims.1, pct
                        ));
                        ui.add(egui::ProgressBar::new(frac).text(format!("{pct:.1}%")));
                        ui.label("Render en tiempo real pausado durante el cálculo CPU.");
                        if ui.button("Cancelar").clicked() {
                            exact_export_cancel_req = true;
                        }
                    });
            }
            if panel_open {
                egui::Window::new("BlackHole Simulator")
                    .anchor(egui::Align2::RIGHT_TOP, [-12.0, 12.0])
                    .resizable(true)
                    .default_width(300.0)
                    .show(ctx, |ui| {
                        ui.horizontal(|ui| {
                            if ui
                                .selectable_label(panel_tab == PanelTab::Simulacion, "Simulación")
                                .clicked()
                            {
                                panel_tab = PanelTab::Simulacion;
                            }
                            if ui
                                .selectable_label(panel_tab == PanelTab::Graficos, "Gráficos")
                                .clicked()
                            {
                                panel_tab = PanelTab::Graficos;
                            }
                            if ui
                                .selectable_label(panel_tab == PanelTab::Fisica, "Física")
                                .clicked()
                            {
                                panel_tab = PanelTab::Fisica;
                            }
                            if ui
                                .selectable_label(panel_tab == PanelTab::Presets, "Presets")
                                .clicked()
                            {
                                panel_tab = PanelTab::Presets;
                            }
                            if ui.button("Ayuda").clicked() {
                                help_open = !help_open;
                            }
                        });
                        ui.separator();

                        if panel_tab == PanelTab::Presets {
                            ui.strong("Presets astrofísicos integrados");
                            if let Some(active) = builtin_presets
                                .iter()
                                .find(|p| p.id == active_profile_id)
                            {
                                ui.small(format!("Activo: {} — {}", active.name, active.description));
                            }
                            egui::ScrollArea::vertical().max_height(310.0).show(ui, |ui| {
                                for cat in [
                                    "Clases Observacionales & Jets",
                                    "Objetos Reales (EHT / Rayos X)",
                                    "Laboratorio & Métrica",
                                ] {
                                    let items: Vec<&AstrophysicalProfile> = builtin_presets
                                        .iter()
                                        .filter(|p| p.category == cat)
                                        .collect();
                                    if items.is_empty() {
                                        continue;
                                    }
                                    ui.add_space(4.0);
                                    ui.strong(cat);
                                    for p in items {
                                        let selected = active_profile_id == p.id;
                                        let label = if p.is_physically_allowed() {
                                            p.name.as_str()
                                        } else {
                                            "[X] Super-Extremal (|a*| > 1)"
                                        };
                                        if ui.selectable_label(selected, label).clicked() {
                                            apply_profile_req = Some(p.clone());
                                        }
                                        ui.small(&p.description);
                                        ui.add_space(2.0);
                                    }
                                }
                            });
                            ui.separator();
                            ui.strong("Perfiles personalizados (JSON)");
                            ui.horizontal(|ui| {
                                ui.add(
                                    egui::TextEdit::singleline(&mut new_profile_name)
                                        .hint_text("Nombre del perfil...")
                                        .desired_width(140.0),
                                );
                                if ui.button("Guardar").clicked() {
                                    save_user_profile_req = true;
                                }
                            });
                            for up in &user_profiles_list {
                                ui.horizontal(|ui| {
                                    if ui
                                        .selectable_label(active_profile_id == up.id, &up.name)
                                        .clicked()
                                    {
                                        apply_profile_req = Some(up.clone());
                                    }
                                    if ui.small_button("x").clicked() {
                                        delete_user_profile_id = Some(up.id.clone());
                                    }
                                });
                            }
                            if !status_msg.is_empty() {
                                ui.separator();
                                ui.small(&status_msg);
                            }
                        } else if panel_tab == PanelTab::Graficos {
                            egui::ScrollArea::vertical().max_height(540.0).show(ui, |ui| {
                                let is_exact_baked = settings.evolution_mode
                                    == DiskEvolutionMode::ExactOffline
                                    && exact_show_baked;

                                // 1. Objeto: Cielo y Vía Láctea (solo en tiempo real)
                                if !is_exact_baked {
                                    ui.strong("1. Cielo y Vía Láctea");
                                    ui.horizontal_wrapped(|ui| {
                                        ui.label("Fondo:");
                                        for sb in StarBackgroundMode::ALL {
                                            if ui
                                                .selectable_label(
                                                    settings.advanced.star_background == sb,
                                                    sb.label(),
                                                )
                                                .clicked()
                                            {
                                                settings.advanced.star_background = sb;
                                            }
                                        }
                                    });
                                    if settings.advanced.star_background
                                        == StarBackgroundMode::RealCatalog
                                    {
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.star_exposure,
                                                0.2..=4.0,
                                            )
                                            .text("Exposición estelar"),
                                        );
                                        ui.checkbox(
                                            &mut settings.advanced.galactic_band,
                                            "Banda galáctica (Vía Láctea)",
                                        );
                                        if settings.advanced.galactic_band {
                                            ui.add(
                                                egui::Slider::new(
                                                    &mut settings.advanced.galactic_band_intensity,
                                                    0.0..=1.0,
                                                )
                                                .text("Intensidad Vía Láctea"),
                                            );
                                            ui.horizontal(|ui| {
                                                ui.label("Matiz Vía Láctea:");
                                                for gt in GalacticTint::ALL {
                                                    if ui
                                                        .selectable_label(
                                                            settings.advanced.galactic_tint == gt,
                                                            gt.label(),
                                                        )
                                                        .clicked()
                                                    {
                                                        settings.advanced.galactic_tint = gt;
                                                    }
                                                }
                                            });
                                        }
                                    } else {
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.star_density,
                                                0.0..=160.0,
                                            )
                                            .text("Densidad estrellas"),
                                        );
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.star_bg_density,
                                                0.0..=300.0,
                                            )
                                            .text("Estrellas de fondo"),
                                        );
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.star_bg_gain,
                                                0.0..=2.0,
                                            )
                                            .text("Brillo fondo"),
                                        );
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.nebula,
                                                0.0..=1.5,
                                            )
                                            .text("Nebulosa"),
                                        );
                                    }

                                    ui.separator();
                                    // 2. Objeto: Agujero Negro y Raymarching GPU
                                    ui.strong("2. Agujero Negro (Render GPU)");
                                    ui.horizontal(|ui| {
                                        ui.checkbox(&mut settings.lens, "Lente GR [L]");
                                        ui.checkbox(&mut settings.grav, "Gravedad GR [G]");
                                    });
                                    ui.horizontal(|ui| {
                                        ui.label("Calidad:");
                                        for p in QUALITY_PRESETS {
                                            if ui
                                                .selectable_label(settings.quality == p.id, p.label)
                                                .clicked()
                                            {
                                                settings.quality = p.id.to_string();
                                            }
                                        }
                                    });
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.render_scale,
                                            0.50..=1.00,
                                        )
                                        .step_by(0.05)
                                        .text("Escala interna"),
                                    );

                                    ui.separator();
                                    // 3. Objeto: Disco de Acreción
                                    ui.strong("3. Disco de Acreción");
                                    ui.horizontal(|ui| {
                                        ui.checkbox(
                                            &mut settings.advanced.disk_enabled,
                                            "Mostrar disco",
                                        );
                                        if settings.advanced.disk_enabled {
                                            ui.checkbox(&mut settings.disk_view, "Solo disco");
                                        }
                                    });
                                    if settings.advanced.disk_enabled {
                                        ui.horizontal_wrapped(|ui| {
                                            ui.label("Estilo:");
                                            for st in GasVisualStyle::ALL {
                                                if ui
                                                    .selectable_label(
                                                        settings.gas_style == st,
                                                        st.label(),
                                                    )
                                                    .clicked()
                                                {
                                                    settings.gas_style = st;
                                                }
                                            }
                                        });
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.disk_gain,
                                                0.2..=4.0,
                                            )
                                            .text("Brillo / ganancia disco"),
                                        );
                                        if settings.evolution_mode == DiskEvolutionMode::LiveFluid2D
                                            || settings.evolution_mode == DiskEvolutionMode::Grmhd4D
                                            || settings.gas_style
                                                == GasVisualStyle::CinematicGargantua
                                        {
                                            ui.add(
                                                egui::Slider::new(
                                                    &mut settings.advanced.gas_opacity,
                                                    0.05..=2.0,
                                                )
                                                .text("Opacidad del gas"),
                                            );
                                        }
                                    }

                                    ui.separator();
                                    // 4. AMD FidelityFX™ Ray Denoiser & RCAS
                                    ui.strong("4. AMD FidelityFX (Ray Denoiser + RCAS)");
                                    ui.checkbox(
                                        &mut settings.advanced.ffx_denoise,
                                        "AMD FFX Denoiser",
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.ffx_rcas_sharpness,
                                            0.0..=1.0,
                                        )
                                        .text("AMD FFX RCAS Nitidez"),
                                    );

                                    ui.separator();
                                    // 5. Post-proceso HDR (neutro / sin efectos estéticos por defecto)
                                    ui.strong("5. Post-proceso (Neutro por defecto)");
                                    ui.horizontal(|ui| {
                                        ui.label("Tonemapping:");
                                        for tm in TonemapMode::ALL {
                                            if ui
                                                .selectable_label(
                                                    settings.advanced.tonemap == tm,
                                                    tm.label(),
                                                )
                                                .clicked()
                                            {
                                                settings.advanced.tonemap = tm;
                                            }
                                        }
                                    });
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.exposure_ev,
                                            -4.5..=3.5,
                                        )
                                        .text("Exposición [EV]"),
                                    );
                                    ui.checkbox(
                                        &mut settings.advanced.auto_exposure,
                                        "Auto-exposición logarítmica",
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.contrast,
                                            0.6..=1.6,
                                        )
                                        .text("Contraste"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.saturation,
                                            0.0..=1.8,
                                        )
                                        .text("Saturación"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.bloom_strength,
                                            0.0..=1.5,
                                        )
                                        .text("Bloom estético (0 = neutro)"),
                                    );
                                    if settings.advanced.bloom_strength > 0.001 {
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.bloom_threshold,
                                                0.2..=3.0,
                                            )
                                            .text("Umbral bloom"),
                                        );
                                    }
                                    if ui.button("Restaurar neutro científico").clicked() {
                                        settings.advanced.exposure_ev = 0.0;
                                        settings.advanced.auto_exposure = false;
                                        settings.advanced.contrast = 1.0;
                                        settings.advanced.saturation = 1.0;
                                        settings.advanced.bloom_strength = 0.0;
                                        settings.gas_style = GasVisualStyle::ScientificPlanck;
                                    }
                                } else {
                                    ui.strong("Post-proceso HDR (en vivo)");
                                    ui.horizontal_wrapped(|ui| {
                                        ui.label("Tonemapping:");
                                        for tm in TonemapMode::ALL {
                                            if ui
                                                .selectable_label(
                                                    settings.advanced.tonemap == tm,
                                                    tm.label(),
                                                )
                                                .clicked()
                                            {
                                                settings.advanced.tonemap = tm;
                                            }
                                        }
                                    });
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.exposure_ev,
                                            -4.5..=3.5,
                                        )
                                        .text("Exposición [EV]"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.contrast,
                                            0.6..=1.6,
                                        )
                                        .text("Contraste"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.saturation,
                                            0.0..=1.8,
                                        )
                                        .text("Saturación"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.bloom_strength,
                                            0.0..=1.5,
                                        )
                                        .text("Bloom"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.ffx_rcas_sharpness,
                                            0.0..=1.0,
                                        )
                                        .text("RCAS Nitidez"),
                                    );
                                    if settings.advanced.prerender_profile
                                        == PrerenderProfile::Cinematic
                                    {
                                        ui.checkbox(
                                            &mut settings.advanced.ffx_denoise,
                                            "AMD FFX Denoiser",
                                        );
                                    }
                                    if ui.button("Restaurar neutro").clicked() {
                                        settings.advanced.exposure_ev = 0.0;
                                        settings.advanced.contrast = 1.0;
                                        settings.advanced.saturation = 1.0;
                                        settings.advanced.bloom_strength = 0.0;
                                        settings.advanced.ffx_rcas_sharpness = 0.0;
                                    }
                                }

                                ui.separator();
                                ui.strong("Telemetría superior (HUD)");
                                ui.horizontal_wrapped(|ui| {
                                    ui.checkbox(&mut settings.advanced.hud_show_fps, "FPS/ms");
                                    ui.checkbox(
                                        &mut settings.advanced.hud_show_metric,
                                        "Métrica Kerr",
                                    );
                                    ui.checkbox(&mut settings.advanced.hud_show_time, "Tiempo");
                                    ui.checkbox(&mut settings.advanced.hud_show_camera, "Cámara");
                                });
                                ui.small(format!("GPU: {adapter_name}"));
                            });
                        } else if panel_tab == PanelTab::Fisica {
                            egui::ScrollArea::vertical().max_height(540.0).show(ui, |ui| {
                                ui.strong("Acoplamiento físico");
                                if ui
                                    .checkbox(
                                        &mut settings.advanced.coupled_physics,
                                        "Acoplar parámetros",
                                    )
                                    .changed()
                                    && settings.advanced.coupled_physics
                                {
                                    settings.sync_coupled_physics();
                                }

                                ui.separator();
                                ui.strong("Métrica del Agujero Negro (Kerr / Schwarzschild)");
                                let mut phys_changed = false;
                                if ui
                                    .add(
                                        egui::Slider::new(&mut settings.spin, 0.0..=KERR_A_STAR_MAX)
                                            .text("Spin Kerr a*"),
                                    )
                                    .changed()
                                {
                                    phys_changed = true;
                                }
                                if ui
                                    .add(
                                        egui::Slider::new(&mut settings.mass_sun, 1.0..=1.0e10)
                                            .logarithmic(true)
                                            .text("Masa [M_sol]"),
                                    )
                                    .changed()
                                {
                                    phys_changed = true;
                                }
                                if ui.button("Reencuadrar observador").clicked() {
                                    settings.advanced.ref_mass_sun = settings.mass_sun;
                                }
                                if ui
                                    .checkbox(
                                        &mut settings.advanced.temp_mass_coupling,
                                        "Acoplar T_eff ~ M^(-1/4)",
                                    )
                                    .changed()
                                {
                                    phys_changed = true;
                                }
                                if phys_changed {
                                    settings.sync_coupled_physics();
                                }
                                let r_plus_now = kerr_horizon_r(settings.spin, 1.0).unwrap_or(2.0);
                                let r_isco_now = kerr_isco_pro(settings.spin, 1.0).unwrap_or(6.0);
                                let eta_now = settings.radiative_efficiency();
                                ui.small(format!(
                                    "Derivados: r+ = {r_plus_now:.3} M · ISCO = {r_isco_now:.3} M · η = {:.1}%",
                                    eta_now * 100.0
                                ));

                                if settings.advanced.disk_enabled {
                                    ui.separator();
                                    ui.strong("Disco de acreción");
                                    if settings.advanced.coupled_physics {
                                        ui.small(format!(
                                            "Acoplados: r_in = {:.2} M · T_pico = {:.0} K",
                                            settings.advanced.disk_in, settings.advanced.disk_temp
                                        ));
                                    } else {
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.disk_in,
                                                1.2..=12.0,
                                            )
                                            .text("Radio interior [M]"),
                                        );
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.disk_temp,
                                                2200.0..=28000.0,
                                            )
                                            .text("T_pico disco [K]"),
                                        );
                                    }
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.disk_out,
                                            10.0..=80.0,
                                        )
                                        .text("Radio ext. [M]"),
                                    );
                                    if settings.evolution_mode == DiskEvolutionMode::LiveFluid2D {
                                        ui.add(
                                            egui::Slider::new(
                                                &mut settings.advanced.disk_aspect_h_r,
                                                0.008..=0.20,
                                            )
                                            .text("Espesor disco H/R"),
                                        );
                                    }
                                }

                                // Solo mostrar jets si el modo los soporta (no en ExactOffline)
                                if settings.evolution_mode != DiskEvolutionMode::ExactOffline {
                                    ui.separator();
                                    ui.strong("Jets relativistas (Blandford–Znajek)");
                                    if settings.spin < 0.02 && settings.advanced.coupled_physics {
                                        ui.small("Potencia BZ = 0 en Schwarzschild (sube a* > 0.02).");
                                    } else {
                                        ui.checkbox(
                                            &mut settings.advanced.jet_enabled,
                                            "Activar jets BZ",
                                        );
                                        if settings.advanced.jet_enabled {
                                            ui.add(
                                                egui::Slider::new(
                                                    &mut settings.advanced.jet_lorentz_gamma,
                                                    1.5..=15.0,
                                                )
                                                .text("Factor Lorentz Γ"),
                                            );
                                            ui.add(
                                                egui::Slider::new(
                                                    &mut settings.advanced.jet_power_scale,
                                                    0.1..=4.0,
                                                )
                                                .text("Potencia jet"),
                                            );
                                            ui.add(
                                                egui::Slider::new(
                                                    &mut settings.advanced.jet_opening_angle,
                                                    0.06..=0.35,
                                                )
                                                .text("Apertura [rad]"),
                                            );
                                            ui.add(
                                                egui::Slider::new(
                                                    &mut settings.advanced.jet_spectral_alpha,
                                                    0.4..=1.2,
                                                )
                                                .text("Índice espectral α"),
                                            );
                                        }
                                    }
                                }
                            });
                        } else {
                        // Pestaña Simulación: solo controles pertinentes al modo activo
                        ui.horizontal(|ui| {
                            ui.label("Spin:");
                            for sp in SPIN_PRESETS {
                                if ui
                                    .selectable_label(
                                        (settings.spin - sp.a_star).abs() < 5e-4,
                                        sp.label,
                                    )
                                    .clicked()
                                {
                                    settings.spin = sp.a_star;
                                    settings.sync_coupled_physics();
                                }
                            }
                        });
                        if ui
                            .add(
                                egui::Slider::new(&mut settings.spin, 0.0..=KERR_A_STAR_MAX)
                                    .text("Spin Kerr a*"),
                            )
                            .changed()
                        {
                            settings.sync_coupled_physics();
                        }
                        ui.horizontal(|ui| {
                            ui.label("Masa:");
                            for m in MASS_PRESETS {
                                if ui
                                    .selectable_label(
                                        (settings.mass_sun - m.m_solar).abs() < 1e-3,
                                        m.id,
                                    )
                                    .clicked()
                                {
                                    settings.mass_sun = m.m_solar;
                                    settings.advanced.ref_mass_sun = m.m_solar;
                                    settings.sync_coupled_physics();
                                }
                            }
                        });
                        ui.horizontal(|ui| {
                            ui.checkbox(&mut settings.overlays, "Overlays");
                            let probe_lbl = if probe_placing {
                                "Clic en visor..."
                            } else {
                                "Colocar sonda"
                            };
                            if ui.selectable_label(probe_placing, probe_lbl).clicked() {
                                probe_placing = !probe_placing;
                                if probe_placing {
                                    settings.overlays = true;
                                }
                            }
                            if probe_screen_uv.is_some() && ui.small_button("Quitar").clicked() {
                                probe_screen_uv = None;
                                probe_popup_open = false;
                            }
                        });
                        ui.checkbox(&mut paused, "Pausa [P]");

                        ui.separator();
                        ui.strong("Modo");
                        ui.horizontal_wrapped(|ui| {
                            for mode in DiskEvolutionMode::ALL {
                                if ui
                                    .selectable_label(settings.evolution_mode == mode, mode.label())
                                    .clicked()
                                {
                                    settings.evolution_mode = mode;
                                    settings.grmhd_enabled = mode == DiskEvolutionMode::Grmhd4D;
                                }
                            }
                        });
                        if settings.evolution_mode != DiskEvolutionMode::ExactOffline {
                            ui.horizontal_wrapped(|ui| {
                                ui.label("Estilo:");
                                for st in GasVisualStyle::ALL {
                                    if ui
                                        .selectable_label(settings.gas_style == st, st.label())
                                        .clicked()
                                    {
                                        settings.gas_style = st;
                                    }
                                }
                            });
                        }
                        if settings.evolution_mode == DiskEvolutionMode::Grmhd4D {
                            ui.horizontal_wrapped(|ui| {
                                ui.label("Preset GRMHD:");
                                for pr in GrmhdPreset::ALL {
                                    if ui
                                        .selectable_label(active_preset == pr, pr.label())
                                        .clicked()
                                    {
                                        preset_req = Some(pr);
                                    }
                                }
                            });
                            ui.horizontal_wrapped(|ui| {
                                ui.label("Emisión GRMHD:");
                                for em in GrmhdEmissionModel::ALL {
                                    if ui
                                        .selectable_label(
                                            settings.advanced.grmhd_emission == em,
                                            em.label(),
                                        )
                                        .clicked()
                                    {
                                        settings.advanced.grmhd_emission = em;
                                    }
                                }
                            });
                            if let Some((ref lbl, n_frames, dur_m, ia, ib, alpha)) = seq_info {
                                ui.small(lbl);
                                ui.horizontal(|ui| {
                                    ui.checkbox(&mut grmhd_loop, "Bucle");
                                    ui.small(format!(
                                        "Frame {ia}→{ib} (α={alpha:.2}, {n_frames} frames)"
                                    ));
                                });
                                let mut scrub = (sim_time_m as f32).rem_euclid(dur_m.max(1.0));
                                if ui
                                    .add(
                                        egui::Slider::new(&mut scrub, 0.0..=dur_m.max(1.0))
                                            .text("Timeline [M]"),
                                    )
                                    .changed()
                                {
                                    sim_time_m = f64::from(scrub);
                                }
                            } else {
                                ui.small(format!("Snapshot: {}", grmhd_hdr.regime_label()));
                            }
                            ui.small(format!(
                                "Malla {:?} · a*={:.2} · Γ={:.2} · max|div B|={:.1e}",
                                grmhd_hdr.dims,
                                grmhd_hdr.spin_a,
                                grmhd_hdr.eos_gamma,
                                grmhd_hdr.div_b_max
                            ));
                            ui.horizontal(|ui| {
                                ui.add(
                                    egui::TextEdit::singleline(&mut grmhd_path_input)
                                        .hint_text("ruta/al/snapshot.bhvol")
                                        .desired_width(150.0),
                                );
                                if ui.button("Cargar .bhvol").clicked() {
                                    load_bhvol_req = true;
                                }
                            });
                        }
                        if settings.evolution_mode == DiskEvolutionMode::LiveFluid2D {
                            ui.horizontal_wrapped(|ui| {
                                ui.label("Origen:");
                                for init_mode in FluidInitialState::ALL {
                                    if ui
                                        .selectable_label(
                                            settings.advanced.fluid_init == init_mode,
                                            init_mode.label(),
                                        )
                                        .clicked()
                                    {
                                        settings.advanced.fluid_init = init_mode;
                                        fluid_reset_req = true;
                                    }
                                }
                            });
                            ui.add(
                                egui::Slider::new(&mut settings.advanced.fluid_alpha_visc, 0.005..=0.25)
                                    .text("Viscosidad α (Shakura–Sunyaev)"),
                            );
                            ui.add(
                                egui::Slider::new(&mut settings.advanced.fluid_mdot, 0.0..=2.0)
                                    .text("Tasa de acreción M_dot"),
                            );
                            ui.add(
                                egui::Slider::new(&mut settings.advanced.fluid_inject_r, 4.5..=26.0)
                                    .text("Radio de inyección [M]"),
                            );
                            ui.add(
                                egui::Slider::new(&mut settings.advanced.gas_opacity, 0.05..=2.0)
                                    .text("Opacidad del gas"),
                            );
                            ui.checkbox(
                                &mut settings.advanced.fluid_clumpy_inflow,
                                "Flujo externo grumoso",
                            );
                            ui.horizontal_wrapped(|ui| {
                                let inj_resp = ui.button("Inyectar materia (mantener)");
                                if inj_resp.clicked() {
                                    fluid_inject_req = true;
                                }
                                if inj_resp.is_pointer_button_down_on() {
                                    fluid_inject_held = true;
                                }
                                if ui.button("Avanzar +2000 M").clicked() {
                                    fluid_preevolve_req = true;
                                }
                                let reset_lbl = if settings.advanced.fluid_init
                                    == FluidInitialState::SupernovaFallback
                                {
                                    "Reiniciar Supernova"
                                } else {
                                    "Reiniciar disco 2D"
                                };
                                if ui.button(reset_lbl).clicked() {
                                    fluid_reset_req = true;
                                }
                            });
                            let phase_note = if settings.advanced.fluid_init
                                == FluidInitialState::SupernovaFallback
                            {
                                if fluid_time_m < 150.0 {
                                    " · Fase: Remanente nebular (fallback inicial)"
                                } else if fluid_time_m < 700.0 {
                                    " · Fase: Circularización y choques"
                                } else {
                                    " · Fase: Disco de acreción formado"
                                }
                            } else {
                                ""
                            };
                            ui.small(format!(
                                "t_fluido = {:.1} M ({}){}{}",
                                fluid_time_m,
                                format_geom_time_physical(fluid_time_m, settings.mass_sun),
                                phase_note,
                                if fluid_preevolve_rem > 0.5 {
                                    format!(" · avanzando ({fluid_preevolve_rem:.0} M rest.)")
                                } else {
                                    String::new()
                                }
                            ));
                        }
                        if settings.evolution_mode == DiskEvolutionMode::ExactOffline {
                            ui.separator();
                            ui.strong("Prerenderizado");
                            ui.horizontal_wrapped(|ui| {
                                ui.label("Perfil:");
                                for prof in PrerenderProfile::ALL {
                                    if ui
                                        .selectable_label(
                                            settings.advanced.prerender_profile == prof,
                                            prof.label(),
                                        )
                                        .clicked()
                                    {
                                        settings.advanced.prerender_profile = prof;
                                    }
                                }
                            });
                            let is_exact_profile =
                                settings.advanced.prerender_profile == PrerenderProfile::Exact;
                            if is_exact_profile {
                                ui.horizontal_wrapped(|ui| {
                                    ui.label("Fuente física:");
                                    for src in ExactMatterSource::ALL {
                                        if ui
                                            .selectable_label(
                                                settings.advanced.exact_matter_source == src,
                                                src.label(),
                                            )
                                            .clicked()
                                        {
                                            settings.advanced.exact_matter_source = src;
                                        }
                                    }
                                });
                                if settings.advanced.exact_matter_source
                                    == ExactMatterSource::NovikovThorne
                                {
                                    ui.checkbox(
                                        &mut exact_cfg.returning_radiation,
                                        "Radiación de retorno",
                                    );
                                } else {
                                    ui.horizontal_wrapped(|ui| {
                                        ui.label("Emisión:");
                                        for em in GrmhdEmissionModel::ALL {
                                            if ui
                                                .selectable_label(
                                                    settings.advanced.grmhd_emission == em,
                                                    em.label(),
                                                )
                                                .clicked()
                                            {
                                                settings.advanced.grmhd_emission = em;
                                            }
                                        }
                                    });
                                    ui.horizontal_wrapped(|ui| {
                                        ui.label("Volumen:");
                                        for pr in GrmhdPreset::ALL {
                                            if ui
                                                .selectable_label(active_preset == pr, pr.label())
                                                .clicked()
                                            {
                                                preset_req = Some(pr);
                                            }
                                        }
                                    });
                                }
                            }
                            ui.horizontal_wrapped(|ui| {
                                ui.label("Res:");
                                for &(rw, rh, lbl) in &[
                                    (320_u32, 180_u32, "320p"),
                                    (640, 360, "360p"),
                                    (960, 540, "540p"),
                                    (1280, 720, "720p"),
                                    (1920, 1080, "1080p"),
                                    (2560, 1440, "1440p"),
                                    (3840, 2160, "4K"),
                                ] {
                                    if ui
                                        .selectable_label(
                                            exact_cfg.width == rw && exact_cfg.height == rh,
                                            lbl,
                                        )
                                        .clicked()
                                    {
                                        exact_cfg.width = rw;
                                        exact_cfg.height = rh;
                                    }
                                }
                            });
                            if is_exact_profile {
                                if settings.gas_style == GasVisualStyle::CinematicGargantua {
                                    settings.gas_style = GasVisualStyle::ScientificPlanck;
                                }
                                ui.horizontal_wrapped(|ui| {
                                    ui.label("Estilo:");
                                    for st in [
                                        GasVisualStyle::ScientificPlanck,
                                        GasVisualStyle::EhtFalseColor,
                                    ] {
                                        if ui
                                            .selectable_label(settings.gas_style == st, st.label())
                                            .clicked()
                                        {
                                            settings.gas_style = st;
                                        }
                                    }
                                });
                            } else {
                                ui.horizontal_wrapped(|ui| {
                                    ui.label("Estilo:");
                                    for st in GasVisualStyle::ALL {
                                        if ui
                                            .selectable_label(settings.gas_style == st, st.label())
                                            .clicked()
                                        {
                                            settings.gas_style = st;
                                        }
                                    }
                                });
                                ui.add(
                                    egui::Slider::new(
                                        &mut settings.advanced.cinematic_path_bounces,
                                        0..=8,
                                    )
                                    .text("Rebotes"),
                                );
                            }
                            ui.add(
                                egui::Slider::new(&mut exact_cfg.spp, 1..=64)
                                    .logarithmic(true)
                                    .text("SPP"),
                            );
                            ui.horizontal(|ui| {
                                ui.label("RK45:");
                                for &(tol, lbl) in &[(1e-6, "1e-6"), (1e-7, "1e-7"), (1e-8, "1e-8")] {
                                    if ui
                                        .selectable_label((exact_cfg.rtol - tol).abs() < tol * 0.1, lbl)
                                        .clicked()
                                    {
                                        exact_cfg.rtol = tol;
                                    }
                                }
                                ui.checkbox(&mut exact_cfg.include_sky, "Cielo f64");
                            });
                            ui.horizontal(|ui| {
                                ui.label("Frames:");
                                let mut n_frames_u32 = exact_cfg.num_frames as u32;
                                if ui
                                    .add(
                                        egui::DragValue::new(&mut n_frames_u32)
                                            .range(1..=10_000)
                                            .speed(1.0),
                                    )
                                    .changed()
                                {
                                    exact_cfg.num_frames = n_frames_u32 as usize;
                                }
                                for &(nf, lbl) in &[(1usize, "1"), (24, "24"), (60, "60"), (120, "120"), (240, "240")] {
                                    if ui.selectable_label(exact_cfg.num_frames == nf, lbl).clicked() {
                                        exact_cfg.num_frames = nf;
                                    }
                                }
                            });
                            ui.add(
                                egui::Slider::new(&mut exact_cfg.t_end_m, 0.0..=5000.0)
                                    .text("Duración [M]"),
                            );
                            let mut sweep_deg = exact_cfg.cam_orbit_sweep_rad.to_degrees();
                            ui.horizontal(|ui| {
                                if ui
                                    .add(egui::Slider::new(&mut sweep_deg, 0.0..=360.0).text("Órbita [°]"))
                                    .changed()
                                {
                                    exact_cfg.cam_orbit_sweep_rad = sweep_deg.to_radians();
                                }
                                if ui.small_button("360°").clicked() {
                                    exact_cfg.cam_orbit_sweep_rad = std::f64::consts::TAU;
                                }
                            });
                            if !is_exact_profile {
                                ui.collapsing("Parámetros de render", |ui| {
                                    ui.add(
                                        egui::Slider::new(
                                            &mut settings.advanced.bloom_strength,
                                            0.0..=0.80,
                                        )
                                        .text("Bloom HDR"),
                                    );
                                    ui.add(
                                        egui::Slider::new(&mut exact_cfg.disk_aspect_h_r, 0.015..=0.16)
                                            .text("Espesor H/R"),
                                    );
                                    ui.add(
                                        egui::Slider::new(&mut exact_cfg.gas_opacity, 0.2..=3.0)
                                            .text("Opacidad"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut exact_cfg.scatter_albedo,
                                            0.0..=0.90,
                                        )
                                        .text("Albedo"),
                                    );
                                    ui.add(
                                        egui::Slider::new(
                                            &mut exact_cfg.hg_anisotropy,
                                            -0.3..=0.85,
                                        )
                                        .text("Anisotropía"),
                                    );
                                });
                            }
                            ui.horizontal_wrapped(|ui| {
                                if exact_baking {
                                    if ui.button("Cancelar").clicked() {
                                        exact_cancel_bake_req = true;
                                    }
                                    let pct = if exact_pixels_total > 0 {
                                        (exact_pixels_done as f32 / exact_pixels_total as f32)
                                            .clamp(0.0, 1.0)
                                            * 100.0
                                    } else {
                                        0.0
                                    };
                                    let frame_now = if exact_total > 0 {
                                        (exact_done + 1).min(exact_total)
                                    } else {
                                        0
                                    };
                                    ui.label(format!(
                                        "Renderizando {frame_now}/{exact_total} ({pct:.1}%)..."
                                    ));
                                } else {
                                    if ui.button("Renderizar").clicked() {
                                        exact_start_bake_req = true;
                                    }
                                    if exact_params_dirty {
                                        ui.small("Parámetros modificados");
                                    }
                                }
                            });
                            if exact_frame_count > 0 {
                                ui.separator();
                                ui.horizontal_wrapped(|ui| {
                                    ui.checkbox(&mut exact_show_baked, "Ver render");
                                    if exact_frame_count > 1 {
                                        if ui
                                            .button(if exact_playing { "Pausa" } else { "Reproducir" })
                                            .clicked()
                                        {
                                            exact_playing = !exact_playing;
                                        }
                                        ui.add(
                                            egui::Slider::new(&mut exact_play_fps, 2.0..=60.0)
                                                .text("FPS"),
                                        );
                                    }
                                });
                                if exact_frame_count > 1 {
                                    let mut idx = exact_play_frame;
                                    if ui
                                        .add(
                                            egui::Slider::new(&mut idx, 0..=(exact_frame_count - 1))
                                                .text("Frame"),
                                        )
                                        .changed()
                                    {
                                        exact_play_frame = idx;
                                        exact_playing = false;
                                    }
                                }
                                if let Some((fi, t_m, fw, fh, sh)) = exact_frame_meta {
                                    ui.small(format!(
                                        "Frame {}/{} · t={t_m:.1} M · {fw}×{fh} · sombra={:.2}%",
                                        fi + 1,
                                        exact_frame_count,
                                        sh * 100.0
                                    ));
                                }
                                ui.horizontal_wrapped(|ui| {
                                    if ui.button("Exportar PNG").clicked() {
                                        exact_export_png_req = true;
                                    }
                                    if ui.button("Exportar CSV").clicked() {
                                        exact_export_csv_req = true;
                                    }
                                    if exact_saved_count > 0
                                        && ui
                                            .button(format!("Limpiar sondas ({exact_saved_count})"))
                                            .clicked()
                                    {
                                        exact_clear_probes_req = true;
                                    }
                                });
                            }
                        } else {
                            ui.add(
                                egui::Slider::new(
                                    &mut settings.time_speed_m_per_s,
                                    0.0..=TIME_SPEED_MAX_M_PER_S,
                                )
                                .logarithmic(true)
                                .text("Velocidad [M/s]"),
                            );
                            ui.horizontal(|ui| {
                                for &(spd, lbl) in TIME_SPEED_PRESETS {
                                    if ui
                                        .selectable_label(
                                            (settings.time_speed_m_per_s - spd).abs() < 1e-3,
                                            lbl,
                                        )
                                        .clicked()
                                    {
                                        settings.time_speed_m_per_s = spd;
                                    }
                                }
                                if ui.button("t=0").clicked() {
                                    reset_sim_time_req = true;
                                }
                            });
                            ui.small(format!(
                                "t_sim = {:.1} M ({}) · 1 M = {}",
                                sim_time_m,
                                format_geom_time_physical(sim_time_m, settings.mass_sun),
                                format_geom_time_physical(1.0, settings.mass_sun),
                            ));
                        }

                        ui.separator();
                        ui.horizontal(|ui| {
                            if ui
                                .button(match cam_mode {
                                    CameraMode::Free => "Cámara: Libre [C]",
                                    CameraMode::Ship => "Cámara: Nave [C]",
                                })
                                .clicked()
                            {
                                toggle_cam_mode = true;
                            }
                            if ui.button("Captura PNG").clicked() {
                                screenshot_req = true;
                            }
                            if ui.button("Exportar CSV/JSON").clicked() {
                                export_telemetry_req = true;
                            }
                        });
                        capture_resolution_selector(ui, &mut settings.capture_resolution);

                        ui.separator();
                        ui.label("Presets orbitales [1–4]:");
                        for (i, p) in ORBIT_PRESETS.iter().enumerate() {
                            if ui.button(format!("[{}] {}", i + 1, p.name)).clicked() {
                                reset_req = Some(i);
                            }
                        }

                        ui.separator();
                        ui.collapsing("Controles [F1 panel]", |ui| {
                            ui.label("WASD / Espacio / X: mover o propulsar");
                            ui.label("Arrastrar ratón / Flechas: rotar cámara");
                            ui.label("C: cámara libre/nave · P: pausa · R: reiniciar");
                            if ui.button("Restaurar keybindings").clicked() {
                                reset_keymap_req = true;
                            }
                        });

                        if !status_msg.is_empty() {
                            ui.separator();
                            ui.label(&status_msg);
                        }
                        if ui.button("Ocultar panel [F1]").clicked() {
                            panel_open = false;
                        }
                        } // fin pestaña Básico
                    });
            }

            show_help_window(ctx, &mut help_open);
        });

        gpu.egui_state
            .handle_platform_output(&gpu.window, full_output.platform_output);

        let screen_descriptor = egui_wgpu::ScreenDescriptor {
            size_in_pixels: [width, height],
            pixels_per_point: gpu.window.scale_factor() as f32,
        };
        let tris = gpu
            .egui_ctx
            .tessellate(full_output.shapes, full_output.pixels_per_point);

        let mut encoder = gpu
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-interactive-encoder"),
            });

        // 1. Escena relativista HDR (5 pasadas → swapchain)
        let target_auto_ev = if settings.advanced.auto_exposure {
            let cam_r = (self.camera.pos[0].powi(2)
                + self.camera.pos[1].powi(2)
                + self.camera.pos[2].powi(2))
            .sqrt()
            .max(6.0);
            let beam_comp = -0.35 * settings.spin;
            let dist_comp = 0.25 * (cam_r / 42.0).ln();
            let gain_comp = -0.5 * (settings.advanced.disk_gain.max(0.2) / 1.6).ln();
            (beam_comp + dist_comp + gain_comp).clamp(-1.8, 1.8)
        } else {
            0.0
        };
        let alpha_ev = (1.0 - (-dt / 0.6).exp()).clamp(0.0, 1.0);
        self.auto_exposure_ev_smooth += (target_auto_ev - self.auto_exposure_ev_smooth) * alpha_ev;
        let total_ev = settings.advanced.exposure_ev + self.auto_exposure_ev_smooth;

        let bright_u = BrightUniforms {
            u_threshold: settings.advanced.bloom_threshold as f32,
            ..BrightUniforms::default()
        };
        let mut compose_u = ComposeUniforms::for_scene_size(width, height, preset_aa);
        compose_u.u_exposure = (settings.advanced.exposure * 2.0_f64.powf(total_ev)) as f32;
        compose_u.u_strength = settings.advanced.bloom_strength as f32;
        compose_u.u_tonemap = settings.advanced.tonemap.as_shader_id();
        compose_u.u_contrast = settings.advanced.contrast.clamp(0.5, 1.8) as f32;
        compose_u.u_saturation = settings.advanced.saturation.clamp(0.0, 2.0) as f32;
        compose_u.u_rcas_sharpness = settings.advanced.ffx_rcas_sharpness.clamp(0.0, 1.0) as f32;
        let sim_advancing = !paused && settings.time_speed_m_per_s > 0.0;
        compose_u.u_ffx_denoise = if settings.advanced.ffx_denoise {
            // Resetear uTemporalAlpha = 0.0 (valor 1.0) ante cualquier movimiento de cámara o avance de t_sim
            if cam_moved || self.mouse_drag || sim_advancing {
                1.0
            } else {
                2.0
            }
        } else {
            0.0
        };
        let skip_gpu_scene = show_exact_frame || exact_baking || exact_export_active;
        if !skip_gpu_scene {
            gpu.renderer.render_to_view_with_post(
                &gpu.queue,
                &mut encoder,
                &view,
                &uniforms,
                bright_u,
                compose_u,
            );
        }

        // 2. Capa UI egui-wgpu encima (si show_exact_frame o exact_baking, limpia swapchain y evita render GPU detrás)
        for (id, deltas) in &full_output.textures_delta.set {
            for delta in deltas {
                gpu.egui_renderer
                    .update_texture(&gpu.device, &gpu.queue, *id, delta);
            }
        }
        let extra_cmds = gpu.egui_renderer.update_buffers(
            &gpu.device,
            &gpu.queue,
            &mut encoder,
            &tris,
            &screen_descriptor,
        );
        {
            let load_op = if skip_gpu_scene {
                wgpu::LoadOp::Clear(wgpu::Color {
                    r: 0.025,
                    g: 0.030,
                    b: 0.040,
                    a: 1.0,
                })
            } else {
                wgpu::LoadOp::Load
            };
            let pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("bh-egui-pass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: load_op,
                        store: wgpu::StoreOp::Store,
                    },
                    depth_slice: None,
                })],
                depth_stencil_attachment: None,
                timestamp_writes: None,
                occlusion_query_set: None,
                multiview_mask: None,
            });
            gpu.egui_renderer
                .render(&mut pass.forget_lifetime(), &tris, &screen_descriptor);
        }
        for id in &full_output.textures_delta.free {
            gpu.egui_renderer.free_texture(id);
        }

        let mut cmds = extra_cmds;
        cmds.push(encoder.finish());
        gpu.queue.submit(cmds);
        gpu.queue.present(frame);

        // Sincronizar cambios de UI al estado
        if settings.advanced.coupled_physics {
            settings.sync_coupled_physics();
        }
        if settings != self.settings {
            self.settings = settings;
            save_settings(&self.settings);
        }
        self.exact_cfg = exact_cfg;
        self.exact_play_frame = exact_play_frame;
        self.exact_playing = exact_playing;
        self.exact_play_fps = exact_play_fps;
        self.exact_show_baked = exact_show_baked;
        if exact_start_bake_req {
            self.start_exact_bake();
        }
        if exact_cancel_bake_req {
            self.exact_cancel.store(true, Ordering::Relaxed);
            self.status_msg = "Cancelando renderizado...".to_string();
        }
        if exact_export_cancel_req {
            self.exact_export_cancel.store(true, Ordering::Relaxed);
            self.status_msg = "Cancelando exportación PNG...".to_string();
        }
        let screenshot_or_req = screenshot_req || self.request_screenshot;
        self.request_screenshot = false;
        let want_exact_export = exact_export_png_req
            || (screenshot_or_req
                && self.settings.evolution_mode == DiskEvolutionMode::ExactOffline);
        if want_exact_export {
            self.request_exact_png_export();
        }
        if exact_export_csv_req {
            if let Some(f) = self
                .exact_seq
                .as_ref()
                .and_then(|s| s.frames.get(self.exact_play_frame))
            {
                let base = PathBuf::from(format!("exact_f64_frame_{:03}.csv", f.index));
                let path = next_available_path(&base);
                match f.save_telemetry_csv(&path, 2) {
                    Ok(()) => self.status_msg = format!("CSV exacto guardado: {}", path.display()),
                    Err(e) => self.status_msg = format!("Error CSV exacto: {e}"),
                }
            }
        }
        if exact_save_probe_req {
            if let (Some(uv), Some(sample), Some(f)) = (
                probe_screen_uv,
                exact_probe_sample,
                self.exact_seq
                    .as_ref()
                    .and_then(|s| s.frames.get(self.exact_play_frame)),
            ) {
                self.exact_saved_probes.push((f.index, f.t_sim_m, uv, sample));
                self.status_msg = format!(
                    "Sonda exacta #{} guardada (frame {}, r={:.2} M, g={:.3})",
                    self.exact_saved_probes.len(),
                    f.index + 1,
                    sample.r_hit,
                    sample.g_factor
                );
            }
        }
        if exact_clear_probes_req {
            self.exact_saved_probes.clear();
            self.status_msg = "Puntos de sonda limpiados".to_string();
        }
        self.paused = paused;
        self.panel_open = panel_open;
        self.help_open = help_open;
        if toggle_cam_mode {
            let next_mode = match self.camera.mode {
                CameraMode::Free => CameraMode::Ship,
                CameraMode::Ship => CameraMode::Free,
            };
            if let Ok(cam) = create_camera(next_mode, self.camera.pos) {
                self.camera = cam;
            }
        }
        if let Some(idx) = reset_req {
            self.reset_orbit(idx);
        }
        self.panel_tab = panel_tab;
        self.probe_placing = probe_placing;
        self.probe_screen_uv = probe_screen_uv;
        self.probe_popup_open = probe_popup_open;
        self.new_profile_name = new_profile_name;
        if let Some(prof) = apply_profile_req {
            self.apply_astrophysical_profile(&prof);
        }
        if save_user_profile_req {
            let trimmed = self.new_profile_name.trim().to_string();
            let name = if trimmed.is_empty() {
                format!("Perfil a*={:.2}", self.settings.spin)
            } else {
                trimmed
            };
            let id = format!(
                "user_{}",
                name.to_lowercase()
                    .chars()
                    .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
                    .collect::<String>()
            );
            let prof = AstrophysicalProfile {
                id: id.clone(),
                name: name.clone(),
                category: "Personalizado".into(),
                description: format!(
                    "a*={:.3} · M={:.2e} M_sun · {:?}",
                    self.settings.spin, self.settings.mass_sun, self.settings.evolution_mode
                ),
                rejected_reason: None,
                grmhd_hint: if self.settings.evolution_mode == DiskEvolutionMode::Grmhd4D
                    && !self.grmhd_path_input.trim().is_empty()
                {
                    Some(self.grmhd_path_input.trim().to_string())
                } else {
                    None
                },
                settings: self.settings.clone(),
                camera: self.current_preset_camera(),
            };
            self.user_profiles.upsert(prof);
            save_user_profiles(&self.user_profiles);
            self.active_profile_id = id;
            self.new_profile_name.clear();
            self.status_msg = format!("Perfil personalizado guardado: '{name}'");
        }
        if let Some(del_id) = delete_user_profile_id {
            if self.user_profiles.remove_by_id(&del_id) {
                save_user_profiles(&self.user_profiles);
                self.status_msg = "Perfil personalizado eliminado".to_string();
            }
        }
        self.visual_time = sim_time_m;
        self.grmhd_loop = grmhd_loop;
        self.grmhd_path_input = grmhd_path_input;
        self.fluid_inject_held = fluid_inject_held;
        if fluid_inject_req {
            self.fluid_inject_pending = true;
            self.status_msg = format!(
                "Nube de gas inyectada en r = {:.1} M",
                self.settings.advanced.fluid_inject_r
            );
        }
        if fluid_preevolve_req {
            self.fluid_preevolve_remaining_m += 2000.0;
            self.status_msg = "Avanzando solver 2D +2000 M (CFL seguro)...".to_string();
        }
        if fluid_reset_req {
            self.fluid_reset_pending = true;
            self.status_msg = "Disco hidrodinámico 2D reiniciado".to_string();
        }
        if let Some(pr) = preset_req {
            self.load_grmhd_preset(pr);
        }
        if load_bhvol_req {
            let p = self.grmhd_path_input.clone();
            self.load_bhvol_from_path(&p);
        }
        if reset_sim_time_req {
            self.visual_time = 0.0;
        }
        if reset_keymap_req {
            self.keymap = Keymap::default();
            save_keymap(&self.keymap);
            self.status_msg = "Keybindings restaurados".into();
        }
        if screenshot_or_req && self.settings.evolution_mode != DiskEvolutionMode::ExactOffline {
            self.save_screenshot_offscreen(width, height, &uniforms, bright_u, compose_u);
        }
        if export_telemetry_req {
            self.export_telemetry_files(tel.as_ref());
        }
    }

    fn export_telemetry_files(&mut self, tel: Option<&bh_physics::sim::Telemetry>) {
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        let spin = self.settings.spin;
        let r_plus = kerr_horizon_r(spin, M).unwrap_or(RS);
        let r_ph = kerr_photon_sphere_r(spin, M).unwrap_or(3.0 * M);
        let r_isco = kerr_isco_pro(spin, M).unwrap_or(6.0 * M);
        let (r_rs, v_c, z_g, dil, fuel, phase) = if let Some(t) = tel {
            (t.r / RS, t.v, t.z_grav, t.dilation, t.fuel, t.phase.as_str())
        } else {
            (0.0, 0.0, 0.0, 1.0, 0.0, "unknown")
        };
        let json = serde_json::json!({
            "timestamp_unix_s": ts,
            "t_sim_m": self.visual_time,
            "t_fluid_m": self.fluid_time_m,
            "spin_a_star": spin,
            "mass_solar": self.settings.mass_sun,
            "r_plus_m": r_plus,
            "r_ph_pro_m": r_ph,
            "r_isco_pro_m": r_isco,
            "b_crit_m": B_CRIT * M,
            "evolution_mode": format!("{:?}", self.settings.evolution_mode),
            "gas_style": format!("{:?}", self.settings.gas_style),
            "fps": self.fps_smooth,
            "frame_ms": self.frame_ms_smooth,
            "ship": {
                "r_over_rs": r_rs,
                "v_over_c": v_c,
                "z_grav": z_g,
                "dtau_over_dt": dil,
                "fuel_kg": fuel,
                "phase": phase,
            }
        });
        let csv = format!(
            "timestamp_unix_s,t_sim_m,t_fluid_m,spin_a_star,mass_solar,r_plus_m,r_ph_pro_m,r_isco_pro_m,b_crit_m,r_over_rs,v_over_c,z_grav,dtau_over_dt,fuel_kg,phase,fps,frame_ms\n\
             {ts},{:.4},{:.4},{:.6},{:.3e},{:.6},{:.6},{:.6},{:.6},{:.6},{:.6},{:.6},{:.6},{:.3},{phase},{:.2},{:.3}\n",
            self.visual_time,
            self.fluid_time_m,
            spin,
            self.settings.mass_sun,
            r_plus,
            r_ph,
            r_isco,
            B_CRIT * M,
            r_rs,
            v_c,
            z_g,
            dil,
            fuel,
            self.fps_smooth,
            self.frame_ms_smooth,
        );
        let json_path = next_available_path(Path::new(&format!("telemetry-{ts}.json")));
        let csv_path = next_available_path(Path::new(&format!("telemetry-{ts}.csv")));
        match (
            std::fs::write(&json_path, serde_json::to_string_pretty(&json).unwrap_or_default()),
            std::fs::write(&csv_path, csv),
        ) {
            (Ok(()), Ok(())) => {
                self.status_msg = format!(
                    "Telemetría exportada: {} y {}",
                    json_path.display(),
                    csv_path.display()
                );
            }
            (Err(e), _) | (_, Err(e)) => {
                self.status_msg = format!("Error exportando telemetría: {e}");
            }
        }
    }

    fn save_screenshot_offscreen(
        &mut self,
        width: u32,
        height: u32,
        uniforms: &SceneUniforms,
        bright_u: BrightUniforms,
        compose_u: ComposeUniforms,
    ) {
        let (cap_w, cap_h) = self.settings.capture_resolution.resolve(width, height);
        let result = {
            let Some(gpu) = self.gpu.as_mut() else {
                return;
            };
            let mut cap_uniforms = *uniforms;
            cap_uniforms.u_resolution = [cap_w as f32, cap_h as f32];
            gpu.renderer.capture_frame_rgba8(
                &gpu.device,
                &gpu.queue,
                cap_w,
                cap_h,
                &cap_uniforms,
                bright_u,
                compose_u,
            )
        };
        match result {
            Ok(frame) => {
                let path = next_available_path(Path::new("blackhole-shot.png"));
                match write_png(&path, frame.width, frame.height, &frame.rgba8) {
                    Ok(()) => {
                        self.status_msg = format!(
                            "Guardado: {} ({}×{})",
                            path.display(),
                            frame.width,
                            frame.height
                        );
                    }
                    Err(e) => self.status_msg = format!("Error PNG: {e}"),
                }
            }
            Err(e) => self.status_msg = format!("Error captura PNG: {e}"),
        }
    }
}

impl ApplicationHandler for InteractiveApp {
    fn resumed(&mut self, event_loop: &ActiveEventLoop) {
        if self.gpu.is_some() {
            return;
        }
        let attrs = Window::default_attributes()
            .with_title("BlackHole Simulator — Simulador Relativista (Rust/wgpu)")
            .with_inner_size(PhysicalSize::new(1280u32, 720u32));
        let window = Arc::new(
            event_loop
                .create_window(attrs)
                .expect("no se pudo crear la ventana winit"),
        );
        let size = window.inner_size();
        let width = size.width.max(1);
        let height = size.height.max(1);

        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let surface = instance
            .create_surface(window.clone())
            .expect("create_surface falló");
        let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance,
            compatible_surface: Some(&surface),
            ..wgpu::RequestAdapterOptions::default()
        }))
        .expect("sin adaptador wgpu compatible con superficie");
        let adapter_name = adapter.get_info().name;
        let (device, queue) = pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("bh-interactive-device"),
            required_features: wgpu::Features::empty(),
            required_limits: wgpu::Limits::default(),
            memory_hints: wgpu::MemoryHints::default(),
            experimental_features: wgpu::ExperimentalFeatures::disabled(),
            trace: wgpu::Trace::Off,
        }))
        .expect("request_device falló");

        let caps = surface.get_capabilities(&adapter);
        let format = caps
            .formats
            .iter()
            .copied()
            .find(|f| {
                matches!(
                    f,
                    wgpu::TextureFormat::Bgra8UnormSrgb | wgpu::TextureFormat::Rgba8UnormSrgb
                )
            })
            .or_else(|| {
                caps.formats.iter().copied().find(|f| {
                    matches!(
                        f,
                        wgpu::TextureFormat::Bgra8Unorm | wgpu::TextureFormat::Rgba8Unorm
                    )
                })
            })
            .unwrap_or(caps.formats[0]);
        let surface_config = wgpu::SurfaceConfiguration {
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            format,
            width,
            height,
            present_mode: wgpu::PresentMode::AutoVsync,
            alpha_mode: caps.alpha_modes[0],
            color_space: wgpu::SurfaceColorSpace::default(),
            view_formats: vec![],
            desired_maximum_frame_latency: 2,
        };
        surface.configure(&device, &surface_config);

        let aa = self.settings.quality_preset().map_or(1, |p| p.aa);
        let mut renderer = Renderer::new(&device, &queue, format, width, height, aa);
        if let Ok(bytes) = std::fs::read("assets/catalog/stars_hyg.bhcat") {
            if let Ok(cat) = bh_render::star_catalog::StarCatalog::from_bytes(&bytes) {
                renderer.upload_star_catalog(&device, &queue, &cat);
            }
        }
        let egui_ctx = egui::Context::default();
        // Estética oscura limpia y moderna para paneles científicos
        let mut visuals = egui::Visuals::dark();
        visuals.window_fill = egui::Color32::from_rgba_unmultiplied(12, 15, 22, 228);
        visuals.panel_fill = egui::Color32::from_rgba_unmultiplied(12, 15, 22, 228);
        visuals.window_stroke = egui::Stroke::new(1.0, egui::Color32::from_rgb(46, 58, 82));
        visuals.selection.bg_fill = egui::Color32::from_rgb(38, 108, 168);
        egui_ctx.set_visuals(visuals);
        let egui_state = egui_winit::State::new(
            egui_ctx.clone(),
            egui::ViewportId::ROOT,
            &window,
            Some(window.scale_factor() as f32),
            None,
            None,
        );
        let egui_renderer = egui_wgpu::Renderer::new(
            &device,
            format,
            egui_wgpu::RendererOptions::default(),
        );

        self.gpu = Some(GpuWindowState {
            window,
            surface,
            device,
            queue,
            surface_config,
            renderer,
            egui_ctx,
            egui_state,
            egui_renderer,
            adapter_name,
        });
    }

    fn window_event(
        &mut self,
        event_loop: &ActiveEventLoop,
        _window_id: WindowId,
        event: WindowEvent,
    ) {
        let mut consumed_by_ui = false;
        if let Some(gpu) = self.gpu.as_mut() {
            let resp = gpu.egui_state.on_window_event(&gpu.window, &event);
            consumed_by_ui = resp.consumed;
        }

        match event {
            WindowEvent::CloseRequested => event_loop.exit(),
            WindowEvent::Resized(new_size) => {
                if let Some(gpu) = self.gpu.as_mut() {
                    if new_size.width > 0 && new_size.height > 0 {
                        gpu.surface_config.width = new_size.width;
                        gpu.surface_config.height = new_size.height;
                        gpu.surface.configure(&gpu.device, &gpu.surface_config);
                    }
                }
            }
            WindowEvent::KeyboardInput { event, .. } if !consumed_by_ui => {
                if let PhysicalKey::Code(code) = event.physical_key {
                    if let Some(dom) = keycode_to_dom(code) {
                        match event.state {
                            ElementState::Pressed => self.input.key_down(dom, &self.keymap),
                            ElementState::Released => self.input.key_up(dom),
                        }
                    }
                }
            }
            WindowEvent::MouseInput {
                state,
                button: MouseButton::Left,
                ..
            } if !consumed_by_ui => {
                if state == ElementState::Pressed && self.probe_placing {
                    if let Some(gpu) = self.gpu.as_ref() {
                        let w = f64::from(gpu.surface_config.width.max(1));
                        let h = f64::from(gpu.surface_config.height.max(1));
                        self.probe_screen_uv = Some([
                            (self.cursor_px[0] / w).clamp(0.0, 1.0) as f32,
                            (self.cursor_px[1] / h).clamp(0.0, 1.0) as f32,
                        ]);
                        self.probe_popup_open = true;
                        self.probe_placing = false;
                        self.settings.overlays = true;
                    }
                } else {
                    self.mouse_drag = state == ElementState::Pressed;
                    if !self.mouse_drag {
                        self.last_cursor = None;
                    }
                }
            }
            WindowEvent::MouseInput {
                state: ElementState::Pressed,
                button: MouseButton::Right,
                ..
            } if !consumed_by_ui => {
                if let Some(gpu) = self.gpu.as_ref() {
                    let w = f64::from(gpu.surface_config.width.max(1));
                    let h = f64::from(gpu.surface_config.height.max(1));
                    self.probe_screen_uv = Some([
                        (self.cursor_px[0] / w).clamp(0.0, 1.0) as f32,
                        (self.cursor_px[1] / h).clamp(0.0, 1.0) as f32,
                    ]);
                    self.probe_popup_open = true;
                    self.settings.overlays = true;
                }
            }
            WindowEvent::CursorMoved { position, .. } => {
                self.cursor_px = [position.x, position.y];
                if self.mouse_drag && !consumed_by_ui {
                    if let Some((lx, ly)) = self.last_cursor {
                        let dx = position.x - lx;
                        let dy = position.y - ly;
                        if self.settings.evolution_mode == DiskEvolutionMode::ExactOffline
                            && self.exact_show_baked
                        {
                            // Navegación interactiva sobre la secuencia prerenderizada arrastrando el ratón
                            if let Some(seq) = self.exact_seq.as_ref() {
                                let n = seq.frames.len();
                                if n > 1 && dx.abs() > 3.0 {
                                    self.exact_playing = false;
                                    let step = if dx > 0.0 { 1isize } else { -1isize };
                                    self.exact_play_frame =
                                        ((self.exact_play_frame as isize + step).rem_euclid(n as isize)) as usize;
                                    self.last_cursor = Some((position.x, position.y));
                                }
                            }
                        } else {
                            self.input.add_mouse_delta(dx, dy);
                            self.last_cursor = Some((position.x, position.y));
                        }
                    } else {
                        self.last_cursor = Some((position.x, position.y));
                    }
                }
            }
            WindowEvent::RedrawRequested => {
                self.render_frame();
            }
            _ => {}
        }
    }

    fn about_to_wait(&mut self, event_loop: &ActiveEventLoop) {
        if self.exact_baking {
            // Limitar refresco UI a ~10 Hz durante el renderizado CPU para ceder 100% CPU/GPU a rayon
            event_loop.set_control_flow(ControlFlow::WaitUntil(
                Instant::now() + Duration::from_millis(100),
            ));
        } else {
            event_loop.set_control_flow(ControlFlow::Poll);
        }
        if let Some(gpu) = self.gpu.as_ref() {
            gpu.window.request_redraw();
        }
    }
}


fn show_help_window(ctx: &egui::Context, open: &mut bool) {
    if !*open {
        return;
    }
    egui::Window::new("Ayuda de controles")
        .open(open)
        .anchor(egui::Align2::CENTER_CENTER, [0.0, 0.0])
        .collapsible(true)
        .resizable(true)
        .default_width(460.0)
        .default_height(540.0)
        .show(ctx, |ui| {
            egui::ScrollArea::vertical().max_height(500.0).show(ui, |ui| {
                ui.strong("Simulación");
                ui.label("- Modo: Analítico (disco delgado con advección Kerr), GRMHD (.bhvol 3D/4D), Fluido 2D (solver hidrodinámico) o Prerenderizado (render CPU f64).");
                ui.label("- Estilo: Planck (cuerpo negro), Texturizado (textura volumétrica sobre color Planck) o EHT (mapa de falso color bolométrico).");
                ui.label("- Velocidad [M/s], presets de velocidad, t=0, Pausa [P], Overlays [O], Colocar sonda (clic derecho en el visor) y Quitar.");
                ui.label("- Captura PNG: selector Captura (Actual, 1080p, 1440p, 4K, 8K) para capturar/super-resolución offscreen en todos los modos; guarda con autonumeración _001, _002... sin sobrescribir.");
                ui.label("- En GRMHD: preset, emisión (Planck o sincrotrón térmico), bucle, timeline, carga .bhvol y parámetros de malla.");
                ui.label("- En Fluido 2D: origen (supernova o disco kepleriano), viscosidad, tasa de acreción, radio de inyección, opacidad, flujo grumoso, inyectar, avanzar y reiniciar.");
                ui.add_space(6.0);
                ui.strong("Prerenderizado");
                ui.label("- Perfil Exacto: geodésicas nulas Kerr RK45 f64, disco Novikov–Thorne o volumen GRMHD, radiación de retorno opcional.");
                ui.label("- Perfil Cinematográfico: volumen 3D con nubes y grumos isotrópicos, auto-sombreado, dispersión opcional y bloom HDR.");
                ui.label("- Resolución, SPP, RK45, Cielo f64, Frames, Duración [M] y Órbita [°] definen el horneado.");
                ui.label("- Estilo, Rebotes, Espesor H/R, Opacidad, Albedo, Anisotropía y Bloom ajustan el aspecto del render.");
                ui.label("- Renderizar inicia el cálculo; Cancelar lo detiene; Ver render, Reproducir, Pausa, FPS y Frame revisan la secuencia.");
                ui.label("- Exportar PNG/CSV guardan imagen y telemetría con autonumeración; si la resolución elegida difiere del frame actual, la exportación PNG se calcula en segundo plano sin alterar la vista previa. Limpiar sondas elimina puntos guardados.");
                ui.add_space(6.0);
                ui.strong("Gráficos");
                ui.label("- Fondo estelar: catálogo real (.bhcat) o procedural; Exposición estelar, Banda galáctica, Intensidad Vía Láctea y Matiz.");
                ui.label("- Agujero negro: Lente GR [L], Gravedad GR [G], Calidad y Escala interna.");
                ui.label("- Disco: Mostrar disco, Solo disco, Estilo, Brillo / ganancia y Opacidad del gas.");
                ui.label("- AMD FFX: Denoiser (À-Trous temporal) y RCAS Nitidez; Post-proceso HDR: tonemapping, exposición EV, contraste, saturación y bloom.");
                ui.label("- Telemetría superior (HUD): FPS/ms, Métrica Kerr, Tiempo y Cámara.");
                ui.add_space(6.0);
                ui.strong("Física");
                ui.label("- Acoplamiento físico: enlaza parámetros interdependientes (a*, r_ISCO, eficiencia, T_pico y jet BZ).");
                ui.label("- Métrica: Spin Kerr a* y Masa [M_sol]; Reencuadrar observador y acoplamiento térmico T_eff ~ M^(-1/4).");
                ui.label("- Disco: Radio interior [M], T_pico [K], Radio ext. [M] y Espesor H/R (Fluido 2D).");
                ui.label("- Jets relativistas: activar, factor de Lorentz Γ, potencia, apertura y índice espectral α.");
                ui.add_space(6.0);
                ui.strong("Presets");
                ui.label("- Perfiles astrofísicos integrados agrupados por categoría; el activo se muestra al inicio.");
                ui.label("- Perfiles personalizados: escribir un nombre, Guardar y aplicar con clic o eliminar con x.");
                ui.add_space(6.0);
                ui.strong("Cámara / Navegación");
                ui.label("- Arrastrar ratón izquierdo: orbitar la cámara libre o navegar fotogramas en una secuencia prerenderizada.");
                ui.label("- Clic derecho en el visor: fijar sonda de parámetros locales (o exactos f64 en Prerenderizado).");
                ui.label("- Teclas: C cambia cámara, P pausa, R reinicia, 1–4 presets, L lente, G gravedad, O overlays, F1 panel, F2 esta ayuda.");
                ui.label("- Nave: W/S/A/D propulsión, Espacio/X vertical, flechas yaw/pitch, Shift freno. En cámara libre las flechas también orientan.");
                ui.add_space(6.0);
                ui.strong("Acerca de");
                ui.label("BlackHole Simulator — Simulador relativista de agujeros negros y discos de acreción.");
                ui.label("Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1) <favianramirez2@hotmail.com>.");
                ui.label("Licencia: GNU General Public License v3.0 o posterior (GPL-3.0-or-later).");
                ui.label("Este programa se entrega SIN GARANTÍA; ni siquiera la garantía implícita de COMERCIABILIDAD o IDONEIDAD PARA UN PROPÓSITO PARTICULAR. Consulta LICENSE o <https://www.gnu.org/licenses/>.");
            });
        });
}

/// Dibuja Overlays detallados (`r+`, `r_ph`, `ISCO`, contorno `b_crit`, eje de espín `J`
/// y sonda interactiva con popup ocultable de parámetros locales — o exactos `f64` en modo Offline).
#[allow(clippy::too_many_arguments)]
fn draw_overlays(
    ctx: &egui::Context,
    cam: &CameraState,
    width: f32,
    height: f32,
    spin: f64,
    mass_sun: f64,
    disk_in: f64,
    disk_out: f64,
    disk_temp: f64,
    probe_uv: Option<[f32; 2]>,
    probe_popup_open: &mut bool,
    draw_geometric_rings: bool,
    exact_probe: Option<ExactPixelData>,
    exact_save_probe_req: &mut bool,
) {
    let painter = ctx.layer_painter(egui::LayerId::background());
    let aspect = f64::from(width) / f64::from(height.max(1.0));
    let m_eff = M;
    let r_plus = kerr_horizon_r(spin, m_eff).unwrap_or(RS);
    let r_ph = kerr_photon_sphere_r(spin, m_eff).unwrap_or(3.0 * M);
    let r_isco = kerr_isco_pro(spin, m_eff).unwrap_or(6.0 * M);
    let b_crit = B_CRIT * M;

    let km_fmt = |r_m: f64| -> String {
        match geom_to_km(r_m, mass_sun) {
            Ok(km) if km >= 1e6 => format!("{:.2e} km", km),
            Ok(km) => format!("{km:.1} km"),
            Err(_) => String::new(),
        }
    };

    let right = [cam.basis[0], cam.basis[1], cam.basis[2]];
    let up = [cam.basis[3], cam.basis[4], cam.basis[5]];
    let fwd = [cam.basis[6], cam.basis[7], cam.basis[8]];

    if draw_geometric_rings {
    let draw_eq_ring = |radius: f64, color: egui::Color32, label: String| {
        let segs = 96usize;
        let mut pts = Vec::with_capacity(segs + 1);
        for k in 0..=segs {
            let phi = (k as f64 / segs as f64) * std::f64::consts::TAU;
            let p3 = [radius * phi.cos(), radius * phi.sin(), 0.0];
            if let Ok(proj) = project_to_screen(p3, cam.pos, &cam.basis, RENDER_FOCAL, aspect) {
                if proj.front {
                    pts.push(egui::pos2(proj.u as f32 * width, proj.v as f32 * height));
                }
            }
        }
        if pts.len() >= 2 {
            painter.add(egui::Shape::line(pts.clone(), egui::Stroke::new(1.4, color)));
            if let Some(&anchor) = pts.first() {
                painter.text(
                    anchor + egui::vec2(6.0, -4.0),
                    egui::Align2::LEFT_BOTTOM,
                    label,
                    egui::FontId::proportional(11.5),
                    color,
                );
            }
        }
    };

    draw_eq_ring(
        r_plus,
        egui::Color32::from_rgb(255, 95, 70),
        format!("r+ = {:.2} M ({})", r_plus / m_eff, km_fmt(r_plus)),
    );
    draw_eq_ring(
        r_ph,
        egui::Color32::from_rgb(80, 220, 255),
        format!("r_ph = {:.2} M", r_ph / m_eff),
    );
    draw_eq_ring(
        r_isco,
        egui::Color32::from_rgb(90, 235, 145),
        format!("ISCO = {:.2} M ({})", r_isco / m_eff, km_fmt(r_isco)),
    );

    // Eje de espín J cuando a* > 0
    if spin > 1e-4 {
        let z_tip = 9.0 * m_eff;
        if let (Ok(p0), Ok(p1)) = (
            project_to_screen([0.0, 0.0, -z_tip], cam.pos, &cam.basis, RENDER_FOCAL, aspect),
            project_to_screen([0.0, 0.0, z_tip], cam.pos, &cam.basis, RENDER_FOCAL, aspect),
        ) {
            if p0.front && p1.front {
                let a = egui::pos2(p0.u as f32 * width, p0.v as f32 * height);
                let b = egui::pos2(p1.u as f32 * width, p1.v as f32 * height);
                let axis_col = egui::Color32::from_rgba_unmultiplied(150, 200, 255, 180);
                painter.line_segment([a, b], egui::Stroke::new(1.2, axis_col));
                painter.text(
                    b + egui::vec2(6.0, -4.0),
                    egui::Align2::LEFT_BOTTOM,
                    format!("Eje J (a*={spin:.3})"),
                    egui::FontId::proportional(11.5),
                    axis_col,
                );
            }
        }
    }

    // Contorno analítico de sombra en el plano perpendicular a la visual (radio aparente b_crit)
    let segs = 96usize;
    let mut shadow_pts = Vec::with_capacity(segs + 1);
    for k in 0..=segs {
        let th = (k as f64 / segs as f64) * std::f64::consts::TAU;
        let cx = b_crit * th.cos();
        let cy = b_crit * th.sin();
        let p3 = [
            right[0] * cx + up[0] * cy,
            right[1] * cx + up[1] * cy,
            right[2] * cx + up[2] * cy,
        ];
        if let Ok(proj) = project_to_screen(p3, cam.pos, &cam.basis, RENDER_FOCAL, aspect) {
            if proj.front {
                shadow_pts.push(egui::pos2(proj.u as f32 * width, proj.v as f32 * height));
            }
        }
    }
    let gold = egui::Color32::from_rgb(255, 210, 90);
    if shadow_pts.len() >= 2 {
        painter.add(egui::Shape::line(
            shadow_pts.clone(),
            egui::Stroke::new(1.4, gold),
        ));
        if let Some(&top) = shadow_pts.get(segs / 4) {
            painter.text(
                top + egui::vec2(6.0, -4.0),
                egui::Align2::LEFT_BOTTOM,
                format!("Sombra b_crit = {:.2} M", b_crit / m_eff),
                egui::FontId::proportional(11.5),
                gold,
            );
        }
    }
    } // fin draw_geometric_rings

    // Sonda interactiva: cruz en pantalla + popup ocultable con parámetros locales
    if let Some([u_px, v_px]) = probe_uv {
        let sx = u_px * width;
        let sy = v_px * height;
        let center = egui::pos2(sx, sy);
        let cyan = egui::Color32::from_rgb(90, 235, 255);
        painter.circle_stroke(center, 7.0, egui::Stroke::new(1.6, cyan));
        painter.line_segment(
            [center - egui::vec2(12.0, 0.0), center + egui::vec2(12.0, 0.0)],
            egui::Stroke::new(1.2, cyan),
        );
        painter.line_segment(
            [center - egui::vec2(0.0, 12.0), center + egui::vec2(0.0, 12.0)],
            egui::Stroke::new(1.2, cyan),
        );

        // Reconstruir rayo en mundo y calcular intersección con el plano ecuatorial z = 0 (o impacto mínimo b)
        let ndc_x = (f64::from(u_px) * 2.0 - 1.0) * aspect;
        let ndc_y = 1.0 - f64::from(v_px) * 2.0;
        let mut rd = [
            right[0] * ndc_x + up[0] * ndc_y + fwd[0] * RENDER_FOCAL,
            right[1] * ndc_x + up[1] * ndc_y + fwd[1] * RENDER_FOCAL,
            right[2] * ndc_x + up[2] * ndc_y + fwd[2] * RENDER_FOCAL,
        ];
        let rlen = (rd[0] * rd[0] + rd[1] * rd[1] + rd[2] * rd[2]).sqrt().max(1e-9);
        rd[0] /= rlen;
        rd[1] /= rlen;
        rd[2] /= rlen;

        // Parámetro de impacto b = |pos x rd| y radio ecuatorial si el rayo cruza z = 0 hacia adelante
        let cx = cam.pos[1] * rd[2] - cam.pos[2] * rd[1];
        let cy = cam.pos[2] * rd[0] - cam.pos[0] * rd[2];
        let cz = cam.pos[0] * rd[1] - cam.pos[1] * rd[0];
        let b_impact = (cx * cx + cy * cy + cz * cz).sqrt();

        let (r_local, hit_eq) = if rd[2].abs() > 1e-4 {
            let t_eq = -cam.pos[2] / rd[2];
            if t_eq > 0.0 && t_eq < 250.0 {
                let hx = cam.pos[0] + t_eq * rd[0];
                let hy = cam.pos[1] + t_eq * rd[1];
                ((hx * hx + hy * hy).sqrt(), true)
            } else {
                (b_impact, false)
            }
        } else {
            (b_impact, false)
        };

        let r_m = r_local / m_eff;
        let zone = if b_impact < b_crit {
            "Sombra / Horizonte (b < b_crit)"
        } else if r_local < r_plus {
            "Interior del horizonte (r < r+)"
        } else if r_local < r_isco {
            "Plunging region (r+ < r < ISCO)"
        } else if r_m >= disk_in && r_m <= disk_out && hit_eq {
            "Disco de acreción"
        } else {
            "Espacio exterior"
        };

        let omega_kerr = 1.0 / (r_m.max(1.05).powf(1.5) + spin);
        let v_kep = (r_m * omega_kerr).clamp(0.0, 0.999);
        let v_esc = (2.0 / r_m.max(2.01)).sqrt().min(1.0);
        let g_grav = (1.0 - 2.0 / r_m.max(2.001)).max(0.0).sqrt();
        let t_nt = if r_m > disk_in {
            let spk = (36.0_f64 / 49.0).powi(3) / 7.0;
            let sh = (disk_in / r_m).powi(3) * (1.0 - (disk_in / r_m).min(1.0).sqrt());
            disk_temp * (sh.max(0.0) / spk).powf(0.25)
        } else {
            0.0
        };

        if *probe_popup_open {
            let px = (sx + 16.0).min((width - 270.0).max(8.0));
            let py = (sy + 16.0).min((height - 210.0).max(8.0));
            let title = if exact_probe.is_some() {
                "Sonda local (Exacta f64)"
            } else {
                "Sonda local"
            };
            egui::Window::new(title)
                .fixed_pos(egui::pos2(px, py))
                .collapsible(false)
                .resizable(false)
                .open(probe_popup_open)
                .show(ctx, |ui| {
                    if let Some(ep) = exact_probe {
                        let estado = if ep.captured {
                            "Capturado por horizonte de sucesos"
                        } else if ep.n_crossings >= 2 {
                            "Anillo de fotones (múltiples cruces)"
                        } else if ep.n_crossings == 1 {
                            "Disco de acreción (imagen directa)"
                        } else {
                            "Espacio exterior (rayo escapa)"
                        };
                        ui.strong(estado);
                        ui.label(format!("Impacto b = {:.4} M", ep.b_impact));
                        if ep.n_crossings >= 1 {
                            ui.label(format!(
                                "r_hit = {:.4} M ({})",
                                ep.r_hit,
                                km_fmt(ep.r_hit * m_eff)
                            ));
                            ui.label(format!(
                                "φ_hit = {:.1}° · t_vuelo = {:.2} M",
                                ep.phi_hit.to_degrees(),
                                ep.t_flight
                            ));
                            ui.label(format!("Factor g (Kerr) = {:.4}", ep.g_factor));
                            ui.label(format!(
                                "T_em = {:.0} K → T_obs = {:.0} K",
                                ep.t_em_k, ep.t_obs_k
                            ));
                            ui.label(format!(
                                "I_obs = {:.3e} · Cruces n = {}",
                                ep.i_bol, ep.n_crossings
                            ));
                        }
                        if ui.button("Guardar lectura de sonda").clicked() {
                            *exact_save_probe_req = true;
                        }
                    } else {
                        ui.strong(zone);
                        ui.label(format!("r = {r_m:.2} M ({})", km_fmt(r_local)));
                        ui.label(format!("Impacto b = {:.2} M", b_impact / m_eff));
                        ui.label(format!("v_Kep = {v_kep:.3} c | v_esc = {v_esc:.3} c"));
                        ui.label(format!("Omega_Kerr = {omega_kerr:.4} /M"));
                        ui.label(format!("Dilatación dτ/dt = {g_grav:.4}"));
                        if t_nt > 100.0 {
                            ui.label(format!("T_NT(r) ~ {t_nt:.0} K"));
                        }
                    }
                });
        }
    }
}

/// Lanza la aplicación nativa interactiva (`winit` + `wgpu` + `egui-wgpu`).
pub fn run_interactive() -> Result<(), String> {
    let event_loop = EventLoop::new().map_err(|e| format!("EventLoop::new falló: {e}"))?;
    let mut app = InteractiveApp::new();
    event_loop
        .run_app(&mut app)
        .map_err(|e| format!("run_app falló: {e}"))
}

#[cfg(test)]
mod tests {
    use super::next_available_path;
    use std::fs::File;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn next_available_path_autonumbers_without_overwrite() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_nanos());
        let dir = std::env::temp_dir().join(format!(
            "bh-capture-test-{}-{nanos}",
            std::process::id()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let base = dir.join("foto.png");

        assert_eq!(next_available_path(&base), base);
        File::create(&base).unwrap();
        assert_eq!(
            next_available_path(&base),
            dir.join("foto_001.png")
        );
        File::create(dir.join("foto_001.png")).unwrap();
        File::create(dir.join("foto_002.png")).unwrap();
        let third = next_available_path(&base);
        assert_eq!(third, dir.join("foto_003.png"));
        assert_eq!(third.parent(), Some(dir.as_path()));
        assert_eq!(third.extension().and_then(|e| e.to_str()), Some("png"));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn egui_default_fonts_are_embedded() {
        let defs = egui::FontDefinitions::default();
        assert!(
            !defs.font_data.is_empty(),
            "egui::FontDefinitions::default().font_data está vacío — falta feature default_fonts en egui"
        );
        let prop = defs
            .families
            .get(&egui::FontFamily::Proportional)
            .expect("familia Proportional");
        assert!(
            !prop.is_empty(),
            "la familia Proportional de egui no tiene fuentes registradas"
        );
    }
}
