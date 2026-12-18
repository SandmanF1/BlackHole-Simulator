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

//! Ajustes de simulación y visualización validados y persistibles en JSON
//! (evolución de `settings` en `wasm/frontend/src/lib.rs`).

use bh_physics::config::{
    DISK_GAIN, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, DISPLAY_MASS_SUN, HDR_BLOOM_THRESHOLD,
    HDR_EXPOSURE, KERR_A_STAR, KERR_A_STAR_MAX, NEBULA_STRENGTH, QUALITY_PRESETS, QualityPreset,
    STAR_BG_DENSITY, STAR_BG_GAIN, STAR_DENSITY,
};
use bh_physics::kerr;
use bh_physics::units::geom_to_seconds;
use serde::{Deserialize, Serialize};

pub const SETTINGS_VERSION: u32 = 1;
pub const TIME_SPEED_MAX_M_PER_S: f64 = 2000.0;
pub const TIME_SPEED_DEFAULT_M_PER_S: f64 = 50.0;
pub const TIME_SPEED_PRESETS: &[(f64, &str)] = &[
    (0.0, "0"),
    (10.0, "10 M/s"),
    (50.0, "50 M/s"),
    (250.0, "250 M/s"),
    (1000.0, "1000 M/s"),
];

/// Modo de evolución dinámica del disco de acreción.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum DiskEvolutionMode {
    /// Disco analítico Page–Thorne/NT con cizalladura diferencial dual-phase y hotspots.
    #[default]
    KinematicAnalytic,
    /// Volumen 3D/4D `.bhvol` (GRMHD ideal / no radiativo con interpolación advectada).
    Grmhd4D,
    /// Solver hidrodinámico compresible 2D en tiempo real vía Compute Shader WGSL.
    LiveFluid2D,
    /// Modo prerenderizado en CPU `f64` (perfiles Exacto covariante y Cinematográfico 3D).
    ExactOffline,
}

impl DiskEvolutionMode {
    pub const ALL: [Self; 4] = [
        Self::KinematicAnalytic,
        Self::Grmhd4D,
        Self::LiveFluid2D,
        Self::ExactOffline,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Self::KinematicAnalytic => "Analítico",
            Self::Grmhd4D => "GRMHD",
            Self::LiveFluid2D => "Fluido 2D",
            Self::ExactOffline => "Prerenderizado",
        }
    }

    pub fn regime_label(self) -> &'static str {
        match self {
            Self::KinematicAnalytic => "Disco analítico Novikov–Thorne con advección Kerr",
            Self::Grmhd4D => "Volumen GRMHD 3D/4D (.bhvol)",
            Self::LiveFluid2D => "Hidrodinámica compresible 2D (α-viscosidad, Kerr)",
            Self::ExactOffline => "Prerenderizado offline en CPU f64 (Kerr 3D RK45)",
        }
    }
}

/// Perfil del modo Prerenderizado: rigor físico estricto vs render volumétrico artístico.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum PrerenderProfile {
    /// Rigor físico máximo: cero ruido procedural ni rayos euclídeos.
    #[default]
    Exact,
    /// Render volumétrico 3D artístico con filamentos, corona, auto-sombreado y bloom HDR.
    Cinematic,
}

impl PrerenderProfile {
    pub const ALL: [Self; 2] = [Self::Exact, Self::Cinematic];

    pub fn label(self) -> &'static str {
        match self {
            Self::Exact => "Exacto",
            Self::Cinematic => "Cinematográfico",
        }
    }
}

/// Fuente de materia física para el perfil `Prerenderizado → Exacto`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum ExactMatterSource {
    /// Disco ecuatorial delgado Novikov–Thorne / Page–Thorne + caída geodésica de Cunningham.
    #[default]
    NovikovThorne,
    /// Integración covariante directa de un volumen GRMHD (`.bhvol`).
    GrmhdVolume,
}

// Hecho por Favián M. Ramírez E. - 201810309
impl ExactMatterSource {
    pub const ALL: [Self; 2] = [Self::NovikovThorne, Self::GrmhdVolume];

    pub fn label(self) -> &'static str {
        match self {
            Self::NovikovThorne => "Disco Novikov–Thorne",
            Self::GrmhdVolume => "Volumen GRMHD (.bhvol)",
        }
    }
}

fn default_time_speed() -> f64 {
    TIME_SPEED_DEFAULT_M_PER_S
}

/// Formatea un intervalo en segundos físicos a una cadena legible (`ms`, `s`, `min`, `h`, `d`).
pub fn format_physical_duration(seconds: f64) -> String {
    let s = seconds.abs();
    if !s.is_finite() {
        return "—".to_string();
    }
    if s < 1.0 {
        format!("{:.2} ms", s * 1e3)
    } else if s < 60.0 {
        format!("{s:.2} s")
    } else if s < 3600.0 {
        format!("{:.2} min", s / 60.0)
    } else if s < 86_400.0 {
        format!("{:.2} h", s / 3600.0)
    } else {
        format!("{:.2} d", s / 86_400.0)
    }
}

/// Convierte tiempo geométrico `t_m` (en unidades de `M = GM/c³`) a duración física legible.
pub fn format_geom_time_physical(t_m: f64, mass_sun: f64) -> String {
    match geom_to_seconds(t_m, mass_sun) {
        Ok(secs) => format_physical_duration(secs),
        Err(_) => "—".to_string(),
    }
}

/// Resolución de captura/exportación PNG (incluye super-resolución offscreen).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum CaptureResolution {
    /// Resolución actual de la ventana (GPU) o del frame renderizado (`Prerenderizado`).
    #[default]
    Current,
    P1080,
    P1440,
    Uhd4K,
    Uhd8K,
}

impl CaptureResolution {
    pub const ALL: [Self; 5] = [
        Self::Current,
        Self::P1080,
        Self::P1440,
        Self::Uhd4K,
        Self::Uhd8K,
    ];

    pub fn resolve(self, current_w: u32, current_h: u32) -> (u32, u32) {
        match self {
            Self::Current => (current_w, current_h),
            Self::P1080 => (1920, 1080),
            Self::P1440 => (2560, 1440),
            Self::Uhd4K => (3840, 2160),
            Self::Uhd8K => (7680, 4320),
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Current => "Actual",
            Self::P1080 => "1080p",
            Self::P1440 => "1440p",
            Self::Uhd4K => "4K",
            Self::Uhd8K => "8K",
        }
    }
}

/// Estilo de visualización espectral del gas/disco (separación explícita ciencia / arte).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum GasVisualStyle {
    /// Modo científico por defecto: cuerpo negro de Planck exacto (`T_obs = g T_em`, `I_obs = g⁴ I_em`).
    #[default]
    ScientificPlanck,
    /// Preset artístico opcional con medio heterogéneo filamentoso y polvo condensado.
    CinematicGargantua,
    /// Mapa científico en falso color estilo EHT (`afmhot`) sobre intensidad bolométrica logarítmica.
    EhtFalseColor,
}

impl GasVisualStyle {
    pub const ALL: [Self; 3] = [
        Self::ScientificPlanck,
        Self::CinematicGargantua,
        Self::EhtFalseColor,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Self::ScientificPlanck => "Planck",
            Self::CinematicGargantua => "Texturizado",
            Self::EhtFalseColor => "EHT",
        }
    }

    pub fn as_shader_id(self) -> f32 {
        match self {
            Self::ScientificPlanck => 0.0,
            Self::CinematicGargantua => 1.0,
            Self::EhtFalseColor => 2.0,
        }
    }
}

/// Curva de tonemapping HDR en la pasada de composición (`compose.wgsl`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum TonemapMode {
    /// AgX (por defecto): evita viraje a cian en picos azules de alto beaming y preserva hebras tenues.
    #[default]
    AgX,
    /// ACES Filmic.
    Aces,
}

impl TonemapMode {
    pub const ALL: [Self; 2] = [Self::AgX, Self::Aces];

    pub fn label(self) -> &'static str {
        match self {
            Self::AgX => "AgX (HDR)",
            Self::Aces => "ACES",
        }
    }

    pub fn as_shader_id(self) -> f32 {
        match self {
            Self::Aces => 0.0,
            Self::AgX => 1.0,
        }
    }
}

/// Modelo de emisión radiativa para volúmenes GRMHD 3D/4D.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum GrmhdEmissionModel {
    /// Emisión térmica de cuerpo negro de Planck (`T_obs = g T_em`, `I_obs = g⁴ I_em`).
    #[default]
    ThermalPlanck,
    /// Emisión sincrotrón térmica relativista ópticamente delgada (`j_ν(n_e, T_e, |B|)`, estilo EHT).
    ThermalSynchrotron,
}

impl GrmhdEmissionModel {
    pub const ALL: [Self; 2] = [Self::ThermalPlanck, Self::ThermalSynchrotron];

    pub fn label(self) -> &'static str {
        match self {
            Self::ThermalPlanck => "Planck térmico",
            Self::ThermalSynchrotron => "Sincrotrón térmico (EHT)",
        }
    }

    pub fn as_shader_id(self) -> f32 {
        match self {
            Self::ThermalPlanck => 0.0,
            Self::ThermalSynchrotron => 1.0,
        }
    }
}

/// Condición inicial para el solver hidrodinámico 2D (`LiveFluid2D`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum FluidInitialState {
    /// Remanente irregular de supernova / nebulosa de gas y polvo con cavidad central y fallback sub-kepleriano.
    #[default]
    SupernovaFallback,
    /// Disco kepleriano pre-formado con perturbaciones espirales m=1,2,3,5.
    KeplerianDisk,
}

impl FluidInitialState {
    pub const ALL: [Self; 2] = [Self::SupernovaFallback, Self::KeplerianDisk];

    pub fn label(self) -> &'static str {
        match self {
            Self::SupernovaFallback => "Supernova / Nebulosa",
            Self::KeplerianDisk => "Disco Kepleriano",
        }
    }
}

/// Modo de fondo estelar.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum StarBackgroundMode {
    /// Catálogo astronómico real indexado en cubemap (`.bhcat` / anclas J2000 + Vía Láctea).
    #[default]
    RealCatalog,
    /// Fondo estelar procedural.
    Procedural,
}

impl StarBackgroundMode {
    pub const ALL: [Self; 2] = [Self::RealCatalog, Self::Procedural];

    pub fn label(self) -> &'static str {
        match self {
            Self::RealCatalog => "Catálogo real (.bhcat)",
            Self::Procedural => "Procedural",
        }
    }
}

/// Matiz/gama opcional de la banda galáctica (Vía Láctea) para contrastarla del disco.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum GalacticTint {
    #[default]
    Neutral,
    Greenish,
    Violet,
}

impl GalacticTint {
    pub const ALL: [Self; 3] = [Self::Neutral, Self::Greenish, Self::Violet];

    pub fn label(self) -> &'static str {
        match self {
            Self::Neutral => "Neutro",
            Self::Greenish => "Verdoso",
            Self::Violet => "Violáceo",
        }
    }

    pub fn as_id(self) -> u8 {
        match self {
            Self::Neutral => 0,
            Self::Greenish => 1,
            Self::Violet => 2,
        }
    }
}

/// Parámetros avanzados editables en vivo (materia/disco, fluido 2D, cielo y post-proceso HDR).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct AdvancedParams {
    pub disk_in: f64,
    pub disk_out: f64,
    pub disk_temp: f64,
    pub disk_gain: f64,
    pub star_density: f64,
    pub star_bg_density: f64,
    pub star_bg_gain: f64,
    pub nebula: f64,
    pub exposure: f64,
    pub exposure_ev: f64,
    pub auto_exposure: bool,
    pub tonemap: TonemapMode,
    /// Contraste de post-proceso (`0.6`–`1.6`, default `1.0`).
    pub contrast: f64,
    /// Saturación cromática (`0.0`–`1.8`, default `1.0`).
    pub saturation: f64,
    pub bloom_strength: f64,
    pub bloom_threshold: f64,
    pub fluid_alpha_visc: f64,
    pub fluid_mdot: f64,
    pub fluid_inject_r: f64,
    pub fluid_clumpy_inflow: bool,
    pub disk_aspect_h_r: f64,
    pub gas_opacity: f64,
    /// Escala interna de renderizado (`0.50`–`1.00`) para modo Interactivo vs Científico.
    pub render_scale: f64,
    /// Modelo de emisión radiativa en modo `Grmhd4D` (Planck térmico vs sincrotrón térmico).
    pub grmhd_emission: GrmhdEmissionModel,
    /// Condición inicial de `LiveFluid2D` (Supernova/Nebulosa fallback vs Disco Kepleriano).
    pub fluid_init: FluidInitialState,
    /// Fondo estelar: catálogo real `.bhcat` vs procedural.
    pub star_background: StarBackgroundMode,
    /// Exposición/ganancia del catálogo estelar real (`0.2`–`4.0`).
    pub star_exposure: f64,
    /// Banda galáctica difusa de la Vía Láctea en modo catálogo real.
    pub galactic_band: bool,
    /// Intensidad independiente de la banda galáctica difusa (`0.0`–`1.0`, default `0.25`).
    pub galactic_band_intensity: f64,
    /// Matiz opcional de la Vía Láctea (`Neutro` / `Verdoso` / `Violáceo`).
    pub galactic_tint: GalacticTint,
    /// Masa de referencia del observador `[M_sol]` (se actualiza solo al cambiar preset de masa
    /// o pulsar "Reencuadrar observador"). El shader mantiene `u_m = 1.0` y escala `cam_pos / (mass_sun / ref_mass_sun)`.
    pub ref_mass_sun: f64,
    /// Acoplamiento térmico físico `T_eff ~ M^(-1/4)` al cambiar de régimen de masa.
    pub temp_mass_coupling: bool,
    /// Permite apagar el disco para observar lente gravitacional pura y anillos de Einstein.
    pub disk_enabled: bool,
    /// Jet relativista bipolar Blandford–Znajek.
    pub jet_enabled: bool,
    /// Factor de Lorentz del jet `Γ ∈ [1.5, 15.0]`.
    pub jet_lorentz_gamma: f64,
    /// Ángulo de apertura del jet en radianes (`0.06..0.35`).
    pub jet_opening_angle: f64,
    /// Escala de potencia del jet (`0.1..4.0`).
    pub jet_power_scale: f64,
    /// Índice espectral sincrotrón del jet `α ∈ [0.4, 1.2]`.
    pub jet_spectral_alpha: f64,
    /// Acoplamiento físico estricto entre parámetros interdependientes (`a* -> r_ISCO, η, T_peak, jet BZ`).
    pub coupled_physics: bool,
    /// AMD FidelityFX™ Spatio-Temporal Ray Denoiser (À-Trous Wavelet + YCoCg Variance Clipping).
    pub ffx_denoise: bool,
    /// AMD FidelityFX™ RCAS (Robust Contrast-Adaptive Sharpening, `0.0..=1.0`).
    pub ffx_rcas_sharpness: f64,
    /// Perfil activo en modo `Prerenderizado` (`Exacto` vs `Cinematográfico`).
    pub prerender_profile: PrerenderProfile,
    /// Fuente de materia física en `Prerenderizado → Exacto`.
    pub exact_matter_source: ExactMatterSource,
    /// Campo retenido por compatibilidad de deserialización (`settings.json` previos).
    pub cinematic_doppler_strength: f64,
    /// Número de rebotes de dispersión indirecta en `Prerenderizado → Cinematográfico` (`0..=8`, default `0`).
    pub cinematic_path_bounces: u32,
    /// Toggles individuales de telemetría en la barra superior (HUD).
    pub hud_show_fps: bool,
    pub hud_show_metric: bool,
    pub hud_show_time: bool,
    pub hud_show_camera: bool,
}

impl Default for AdvancedParams {
    fn default() -> Self {
        Self {
            disk_in: DISK_INNER_R,
            disk_out: DISK_OUTER_R,
            disk_temp: DISK_T_PEAK,
            disk_gain: DISK_GAIN,
            star_density: STAR_DENSITY,
            star_bg_density: STAR_BG_DENSITY,
            star_bg_gain: STAR_BG_GAIN,
            nebula: NEBULA_STRENGTH,
            exposure: HDR_EXPOSURE,
            exposure_ev: 0.0,
            auto_exposure: false,
            tonemap: TonemapMode::AgX,
            contrast: 1.0,
            saturation: 1.0,
            // Neutro por defecto: sin bloom estético ni tintes artificiales
            bloom_strength: 0.0,
            bloom_threshold: HDR_BLOOM_THRESHOLD,
            fluid_alpha_visc: 0.06,
            fluid_mdot: 0.35,
            fluid_inject_r: 12.0,
            fluid_clumpy_inflow: true,
            disk_aspect_h_r: 0.025,
            gas_opacity: 0.45,
            render_scale: 1.0,
            grmhd_emission: GrmhdEmissionModel::ThermalPlanck,
            fluid_init: FluidInitialState::SupernovaFallback,
            star_background: StarBackgroundMode::RealCatalog,
            star_exposure: 1.25,
            galactic_band: true,
            galactic_band_intensity: 0.55,
            galactic_tint: GalacticTint::Neutral,
            ref_mass_sun: DISPLAY_MASS_SUN,
            temp_mass_coupling: true,
            disk_enabled: true,
            jet_enabled: false,
            jet_lorentz_gamma: 6.0,
            jet_opening_angle: 0.16,
            jet_power_scale: 1.0,
            jet_spectral_alpha: 0.7,
            coupled_physics: true,
            ffx_denoise: false,
            ffx_rcas_sharpness: 0.0,
            prerender_profile: PrerenderProfile::Exact,
            exact_matter_source: ExactMatterSource::NovikovThorne,
            cinematic_doppler_strength: 1.0,
            cinematic_path_bounces: 0,
            hud_show_fps: true,
            hud_show_metric: true,
            hud_show_time: true,
            hud_show_camera: true,
        }
    }
}

/// Ajustes de usuario (modo científico por defecto: Schwarzschild `a*=0`, lente y GR activos).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Settings {
    pub version: u32,
    pub spin: f64,
    pub mass_sun: f64,
    pub quality: String,
    pub lens: bool,
    pub grav: bool,
    pub disk_view: bool,
    #[serde(default)]
    pub grmhd_enabled: bool,
    #[serde(default)]
    pub evolution_mode: DiskEvolutionMode,
    #[serde(default)]
    pub gas_style: GasVisualStyle,
    #[serde(default)]
    pub capture_resolution: CaptureResolution,
    #[serde(default = "default_time_speed")]
    pub time_speed_m_per_s: f64,
    #[serde(default)]
    pub advanced: AdvancedParams,
    pub overlays: bool,
    pub muted: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            version: SETTINGS_VERSION,
            spin: KERR_A_STAR,
            mass_sun: DISPLAY_MASS_SUN,
            quality: "media".to_string(),
            lens: true,
            grav: true,
            disk_view: false,
            grmhd_enabled: false,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::ScientificPlanck,
            capture_resolution: CaptureResolution::Current,
            time_speed_m_per_s: TIME_SPEED_DEFAULT_M_PER_S,
            advanced: AdvancedParams::default(),
            overlays: false,
            muted: false,
        }
    }
}

impl Settings {
    pub fn validate(&self) -> Result<(), String> {
        if self.version != SETTINGS_VERSION {
            return Err(format!(
                "settings versión inválida: {} (esperada {SETTINGS_VERSION})",
                self.version
            ));
        }
        if !self.spin.is_finite() || !(0.0..=KERR_A_STAR_MAX).contains(&self.spin) {
            return Err(format!(
                "settings.spin fuera de [0, {KERR_A_STAR_MAX}]: {}",
                self.spin
            ));
        }
        if !self.mass_sun.is_finite() || self.mass_sun <= 0.0 {
            return Err(format!(
                "settings.mass_sun debe ser finito > 0: {}",
                self.mass_sun
            ));
        }
        if self.quality_preset().is_none() {
            return Err(format!("settings.quality desconocido: '{}'", self.quality));
        }
        if !self.time_speed_m_per_s.is_finite()
            || !(0.0..=TIME_SPEED_MAX_M_PER_S).contains(&self.time_speed_m_per_s)
        {
            return Err(format!(
                "settings.time_speed_m_per_s fuera de [0, {TIME_SPEED_MAX_M_PER_S}]: {}",
                self.time_speed_m_per_s
            ));
        }
        if !self.advanced.render_scale.is_finite()
            || !(0.5..=1.0).contains(&self.advanced.render_scale)
        {
            return Err(format!(
                "settings.advanced.render_scale fuera de [0.5, 1.0]: {}",
                self.advanced.render_scale
            ));
        }
        if !self.advanced.ref_mass_sun.is_finite() || self.advanced.ref_mass_sun <= 0.0 {
            return Err(format!(
                "settings.advanced.ref_mass_sun debe ser finito > 0: {}",
                self.advanced.ref_mass_sun
            ));
        }
        Ok(())
    }

    /// Relación de masa física `mass_sun / ref_mass_sun` usada para escalar la cámara estática
    /// manteniendo `u_m = 1.0` exacto en el shader (invariancia de escala de Kerr).
    pub fn mass_ratio(&self) -> f64 {
        (self.mass_sun / self.advanced.ref_mass_sun.max(1e-6)).clamp(0.02, 100.0)
    }

    /// Garantiza un arranque seguro de cámara sincronizando `ref_mass_sun = mass_sun` si faltaba,
    /// era inválido (`<= 0`) o dejaría la distancia efectiva inicial fuera de `[12 M, 150 M]`.
    pub fn ensure_safe_observer_scale(&mut self, nominal_cam_r: f64) {
        let ref_m = self.advanced.ref_mass_sun;
        if !ref_m.is_finite() || ref_m <= 0.0 {
            self.advanced.ref_mass_sun = self.mass_sun;
            return;
        }
        let ratio = self.mass_sun / ref_m;
        let r_eff = nominal_cam_r / ratio;
        if !r_eff.is_finite() || !(12.0..=150.0).contains(&r_eff) {
            self.advanced.ref_mass_sun = self.mass_sun;
        }
    }

    pub fn quality_preset(&self) -> Option<&'static QualityPreset> {
        QUALITY_PRESETS.iter().find(|p| p.id == self.quality)
    }

    /// Eficiencia radiativa Novikov–Thorne `η(a*) = 1 - E_ISCO(a*)` para disco delgado prógrado.
    pub fn radiative_efficiency(&self) -> f64 {
        let r_isco = kerr::isco_pro(self.spin, 1.0).unwrap_or(6.0);
        // Energía específica en ISCO prógrado: E_ISCO = sqrt(1 - 2 / (3 r_ISCO)) (exacta en Kerr)
        let e_isco = (1.0_f64 - 2.0 / (3.0 * r_isco)).max(0.0).sqrt();
        (1.0 - e_isco).clamp(0.057, 0.422)
    }

    /// Sincroniza automáticamente parámetros físicos interdependientes cuando `coupled_physics` está activo:
    /// - `a*` acopla `disk_in = r_ISCO(a*)` (o `1.05 r_+` en `LiveFluid2D`) y asegura `disk_out > disk_in + 4 M`.
    /// - `a*` y `M` acoplan la temperatura pico física `T_eff ∝ (η(a*)/η(0))^(1/4) · (M/M_ref)^(-1/4)`.
    /// - En Schwarzschild (`a* < 0.02`), la potencia Blandford–Znajek es estrictamente nula (`jet_enabled = false`).
    pub fn sync_coupled_physics(&mut self) {
        if !self.advanced.coupled_physics {
            return;
        }
        let r_isco = kerr::isco_pro(self.spin, 1.0).unwrap_or(6.0);
        let r_plus = kerr::horizon_r(self.spin, 1.0).unwrap_or(2.0);
        if self.evolution_mode == DiskEvolutionMode::LiveFluid2D {
            self.advanced.disk_in = (1.05 * r_plus).max(1.1);
        } else {
            self.advanced.disk_in = r_isco;
        }
        if self.advanced.disk_out < self.advanced.disk_in + 4.0 {
            self.advanced.disk_out = self.advanced.disk_in + 4.0;
        }
        let eta_0 = 1.0 - (8.0_f64 / 9.0).sqrt(); // 0.05719 en Schwarzschild
        let eta_ratio = (self.radiative_efficiency() / eta_0).max(0.5);
        let mass_factor = if self.advanced.temp_mass_coupling {
            // Escalado físico suavizado T_eff ∝ (M / 10 M_sun)^(-1/4) acotado al rango visible/UV del motor
            (10.0 / self.mass_sun.max(1.0)).powf(0.12).clamp(0.55, 2.2)
        } else {
            1.0
        };
        self.advanced.disk_temp =
            (DISK_T_PEAK * eta_ratio.powf(0.25) * mass_factor).clamp(2_200.0, 28_000.0);
        if self.spin < 0.02 {
            self.advanced.jet_enabled = false;
        }
    }

    pub fn to_json(&self) -> Result<String, String> {
        self.validate()?;
        serde_json::to_string_pretty(self).map_err(|e| format!("settings serialize: {e}"))
    }

    pub fn from_json(raw: &str) -> Result<Self, String> {
        let mut s: Self =
            serde_json::from_str(raw).map_err(|e| format!("settings JSON inválido: {e}"))?;
        s.ensure_safe_observer_scale(36.0);
        s.validate()?;
        Ok(s)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_default_and_validation() {
        let mut s = Settings::default();
        s.validate().unwrap();
        assert_eq!(s.quality_preset().unwrap().id, "media");

        let json = s.to_json().unwrap();
        assert_eq!(Settings::from_json(&json).unwrap(), s);

        s.spin = 1.0;
        assert!(s.validate().is_err());
        s.spin = 0.5;
        s.quality = "ultra".into();
        assert!(s.validate().is_err());

        s.quality = "media".into();
        s.time_speed_m_per_s = -1.0;
        assert!(s.validate().is_err());
        s.time_speed_m_per_s = 100.0;
        s.evolution_mode = DiskEvolutionMode::Grmhd4D;
        s.validate().unwrap();
        assert!(format_geom_time_physical(100.0, 4.3e6).contains("min"));
    }

    #[test]
    fn legacy_settings_without_ref_mass_sun_migrates_safely() {
        for mass in [4.15e6_f64, 6.5e9_f64] {
            let legacy_json = format!(
                r#"{{
                    "version": 1,
                    "spin": 0.9,
                    "mass_sun": {mass},
                    "quality": "media",
                    "lens": true,
                    "grav": true,
                    "disk_view": false,
                    "overlays": false,
                    "muted": false,
                    "advanced": {{}}
                }}"#
            );
            let s = Settings::from_json(&legacy_json).expect("legacy JSON válido");
            assert!(
                (s.advanced.ref_mass_sun - mass).abs() < 1e-6,
                "ref_mass_sun debe sincronizarse con mass_sun={mass}, obtenido {}",
                s.advanced.ref_mass_sun
            );
            assert!((s.mass_ratio() - 1.0).abs() < 1e-9);
        }
    }

    #[test]
    fn capture_resolution_resolve_labels_and_serde() {
        assert_eq!(CaptureResolution::Current.resolve(1280, 720), (1280, 720));
        assert_eq!(CaptureResolution::P1080.resolve(640, 360), (1920, 1080));
        assert_eq!(CaptureResolution::P1440.resolve(640, 360), (2560, 1440));
        assert_eq!(CaptureResolution::Uhd4K.resolve(640, 360), (3840, 2160));
        assert_eq!(CaptureResolution::Uhd8K.resolve(640, 360), (7680, 4320));
        assert_eq!(CaptureResolution::Current.label(), "Actual");
        assert_eq!(CaptureResolution::P1080.label(), "1080p");
        assert_eq!(CaptureResolution::P1440.label(), "1440p");
        assert_eq!(CaptureResolution::Uhd4K.label(), "4K");
        assert_eq!(CaptureResolution::Uhd8K.label(), "8K");

        for r in CaptureResolution::ALL {
            let json = serde_json::to_string(&r).unwrap();
            let back: CaptureResolution = serde_json::from_str(&json).unwrap();
            assert_eq!(back, r);
        }

        let mut s = Settings::default();
        s.capture_resolution = CaptureResolution::Uhd4K;
        let json = s.to_json().unwrap();
        let back = Settings::from_json(&json).unwrap();
        assert_eq!(back.capture_resolution, CaptureResolution::Uhd4K);

        let legacy_json = r#"{
            "version": 1,
            "spin": 0.9,
            "mass_sun": 10.0,
            "quality": "media",
            "lens": true,
            "grav": true,
            "disk_view": false,
            "overlays": false,
            "muted": false,
            "advanced": {}
        }"#;
        let legacy = Settings::from_json(legacy_json).unwrap();
        assert_eq!(legacy.capture_resolution, CaptureResolution::Current);
    }
}
