//! Presets astrofísicos integrados y perfiles personalizados de usuario (JSON, `wasm32`-safe).
//!
//! Cada perfil encapsula agujero negro + disco + emisión + cámara/inclinación + calidad
//! como datos puros en `bh-frontend-core`, con degradación explícita si un preset GRMHD
//! referencia un snapshot `.bhvol` no disponible y exclusión explícita del régimen
//! super-extremal (`|a*| > 1`) por la Hipótesis de Censura Cósmica Débil.

use serde::{Deserialize, Serialize};

use crate::settings::{
    AdvancedParams, DiskEvolutionMode, GasVisualStyle, GrmhdEmissionModel, Settings,
    StarBackgroundMode,
};

fn default_preset_category() -> String {
    "Laboratorio & Métrica".to_string()
}

/// Configuración de cámara orbital para un preset astrofísico.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct PresetCamera {
    /// Distancia radial al agujero negro en unidades geométricas `M`.
    pub distance_m: f64,
    /// Inclinación polar respecto al eje de espín `z` en grados (`5°` = polar, `90°` = ecuatorial).
    pub inclination_deg: f64,
    /// Azimut inicial en grados.
    pub azimuth_deg: f64,
}

impl Default for PresetCamera {
    fn default() -> Self {
        Self {
            distance_m: 42.0,
            inclination_deg: 83.9,
            azimuth_deg: 0.0,
        }
    }
}

impl PresetCamera {
    /// Convierte `(distance_m, inclination_deg, azimuth_deg)` a coordenadas cartesianas `[x, y, z]`.
    pub fn position(&self) -> [f64; 3] {
        let d = self.distance_m.clamp(8.0, 120.0);
        let inc = self.inclination_deg.clamp(5.0, 175.0).to_radians();
        let az = self.azimuth_deg.to_radians();
        let sin_i = inc.sin();
        [d * sin_i * az.sin(), d * sin_i * az.cos(), d * inc.cos()]
    }
}

/// Perfil astrofísico completo (integrado o personalizado por el usuario).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AstrophysicalProfile {
    pub id: String,
    pub name: String,
    #[serde(default = "default_preset_category")]
    pub category: String,
    pub description: String,
    /// Si `Some(...)`, el preset es físicamente inválido (p. ej. Super-Extremal `|a*| > 1`)
    /// y la UI muestra el mensaje científico explicativo sin corromper la métrica.
    #[serde(default)]
    pub rejected_reason: Option<String>,
    /// Sugerencia de volumen GRMHD (`"sane_t800"`, `"mad_t1500"` o ruta externa `.bhvol`).
    #[serde(default)]
    pub grmhd_hint: Option<String>,
    pub settings: Settings,
    pub camera: PresetCamera,
}

impl AstrophysicalProfile {
    pub fn is_physically_allowed(&self) -> bool {
        self.rejected_reason.is_none()
    }
}

/// Colección persistible de perfiles personalizados del usuario (JSON).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct UserProfileStore {
    pub profiles: Vec<AstrophysicalProfile>,
}

impl UserProfileStore {
    pub fn to_json(&self) -> Result<String, String> {
        serde_json::to_string_pretty(self).map_err(|e| format!("profiles serialize: {e}"))
    }

    pub fn from_json(raw: &str) -> Result<Self, String> {
        let store: Self =
            serde_json::from_str(raw).map_err(|e| format!("profiles JSON inválido: {e}"))?;
        for p in &store.profiles {
            if p.is_physically_allowed() {
                p.settings.validate()?;
            }
        }
        Ok(store)
    }

    pub fn upsert(&mut self, profile: AstrophysicalProfile) {
        if let Some(existing) = self.profiles.iter_mut().find(|p| p.id == profile.id) {
            *existing = profile;
        } else {
            self.profiles.push(profile);
        }
    }

    pub fn remove_by_id(&mut self, id: &str) -> bool {
        let before = self.profiles.len();
        self.profiles.retain(|p| p.id != id);
        self.profiles.len() != before
    }
}

/// Devuelve los 9 presets astrofísicos integrados (datos puros, `wasm32`-safe).
pub fn builtin_astrophysical_presets() -> Vec<AstrophysicalProfile> {
    vec![
        // 1. Schwarzschild Canónico
        AstrophysicalProfile {
        id: "schwarzschild_canonico".into(),
        name: "Schwarzschild Canónico".into(),
        category: "Laboratorio & Métrica".into(),
        description: "a* = 0.000, 10 M_sol, r_s = 2 M, ISCO = 6 M, θ0 = 75°. Referencia analítica exacta.".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings::default(),
        camera: PresetCamera {
            distance_m: 42.0,
            inclination_deg: 75.0,
            azimuth_deg: 0.0,
        },
        },
        // 2. Límite de Thorne (a* = 0.998)
        AstrophysicalProfile {
        id: "limite_thorne".into(),
        name: "Límite de Thorne (a* = 0.998)".into(),
        category: "Laboratorio & Métrica".into(),
        description: "Tope físico de espín por captura de fotones retrógrados (Thorne 1974). Disco delgado vivo.".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.998,
            mass_sun: 10.0,
            evolution_mode: DiskEvolutionMode::LiveFluid2D,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 80.0,
            advanced: AdvancedParams {
                disk_in: 2.0,
                disk_aspect_h_r: 0.022,
                gas_opacity: 0.55,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 34.0,
            inclination_deg: 82.0,
            azimuth_deg: 0.0,
        },
        },
        // 3. Kerr Retrógrado (disco contrarrotante, ISCO extendido ~8.7 M)
        AstrophysicalProfile {
        id: "kerr_retrogrado".into(),
        name: "Kerr Retrógrado (ISCO ≈ 8.7 M)".into(),
        category: "Laboratorio & Métrica".into(),
        description: "Disco contrarrotante con borde interior en el ISCO retrógrado (~8.7 M para a*=0.90) y overlays activos.".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.90,
            mass_sun: 10.0,
            overlays: true,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::ScientificPlanck,
            advanced: AdvancedParams {
                disk_in: 8.7,
                disk_out: 28.0,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 46.0,
            inclination_deg: 76.0,
            azimuth_deg: 0.0,
        },
        },
        // 4. Kerr Extremal (sombra en D máxima + medio texturizado)
        AstrophysicalProfile {
        id: "kerr_extremal".into(),
        name: "Kerr Extremal (Medio texturizado)".into(),
        category: "Laboratorio & Métrica".into(),
        description: "a* = 0.998 con sombra en 'D' pronunciada y plasma texturizado multi-escala (Planck intacto).".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.998,
            mass_sun: 1.0e8,
            evolution_mode: DiskEvolutionMode::LiveFluid2D,
            gas_style: GasVisualStyle::CinematicGargantua,
            time_speed_m_per_s: 120.0,
            advanced: AdvancedParams {
                disk_aspect_h_r: 0.025,
                gas_opacity: 0.65,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 32.0,
            inclination_deg: 85.0,
            azimuth_deg: 0.0,
        },
        },
        // 5. Super-Extremal (excluido por Censura Cósmica Débil)
        AstrophysicalProfile {
        id: "super_extremal".into(),
        name: "Super-Extremal (|a*| > 1 · Prohibido)".into(),
        category: "Laboratorio & Métrica".into(),
        description: "Régimen sin horizonte de eventos (singularidad desnuda). Excluido por rigor físico.".into(),
        rejected_reason: Some(
            "Excluido por la Hipótesis de Censura Cósmica Débil (Penrose 1969): para |a*| > 1 \
             la ecuación Δ = r² - 2Mr + a² = 0 no tiene raíces reales, eliminando el horizonte de eventos \
             y exponiendo una singularidad desnuda en anillo. La simulación permanece en el dominio físico |a*| ≤ 0.998."
                .into(),
        ),
        grmhd_hint: None,
        settings: Settings::default(),
        camera: PresetCamera::default(),
        },
        // 6. Binaria X Estelar (Cygnus X-1)
        AstrophysicalProfile {
        id: "binaria_x_estelar".into(),
        name: "Binaria X Estelar (Cygnus X-1)".into(),
        category: "Objetos Reales (EHT / Rayos X)".into(),
        description: "M = 21.2 M_sol, a* = +0.950, inclinación θ0 = 27°, disco delgado caliente en evolución 2D.".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.95,
            mass_sun: 21.2,
            evolution_mode: DiskEvolutionMode::LiveFluid2D,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 250.0,
            advanced: AdvancedParams {
                disk_temp: 18_000.0,
                disk_aspect_h_r: 0.018,
                gas_opacity: 0.50,
                fluid_alpha_visc: 0.08,
                fluid_mdot: 0.55,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 36.0,
            inclination_deg: 27.0,
            azimuth_deg: 0.0,
        },
        },
        // 7. Sgr A* (RIAF / SANE)
        AstrophysicalProfile {
        id: "sgr_a_star".into(),
        name: "Sgr A* (Supermasivo inactivo · RIAF/SANE)".into(),
        category: "Objetos Reales (EHT / Rayos X)".into(),
        description: "M = 4.3×10^6 M_sol, a* = +0.500, θ0 = 30°, sincrotrón ópticamente delgado sin jet. Demo SANE 4D si falta .bhvol.".into(),
        rejected_reason: None,
        grmhd_hint: Some("sane_t800".into()),
        settings: Settings {
            spin: 0.50,
            mass_sun: 4.3e6,
            grmhd_enabled: true,
            evolution_mode: DiskEvolutionMode::Grmhd4D,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 100.0,
            advanced: AdvancedParams {
                grmhd_emission: GrmhdEmissionModel::ThermalSynchrotron,
                jet_enabled: false,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 38.0,
            inclination_deg: 30.0,
            azimuth_deg: 0.0,
        },
        },
        // 8. M87* (EHT / MAD)
        AstrophysicalProfile {
        id: "m87_star".into(),
        name: "M87* (Supermasivo EHT · MAD + Jet)".into(),
        category: "Objetos Reales (EHT / Rayos X)".into(),
        description: "M = 6.5×10^9 M_sol, a* = +0.900, θ0 = 17° (EHT): sincrotrón MAD + jet moderado (Γ = 3.5). Demo si falta .bhvol.".into(),
        rejected_reason: None,
        grmhd_hint: Some("mad_t1500".into()),
        settings: Settings {
            spin: 0.90,
            mass_sun: 6.5e9,
            grmhd_enabled: true,
            evolution_mode: DiskEvolutionMode::Grmhd4D,
            gas_style: GasVisualStyle::EhtFalseColor,
            time_speed_m_per_s: 150.0,
            advanced: AdvancedParams {
                grmhd_emission: GrmhdEmissionModel::ThermalSynchrotron,
                jet_enabled: true,
                jet_lorentz_gamma: 3.5,
                jet_opening_angle: 0.16,
                jet_power_scale: 0.9,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 40.0,
            inclination_deg: 17.0,
            azimuth_deg: 0.0,
        },
        },
        // 9. Anillos de fotones (laboratorio)
        AstrophysicalProfile {
        id: "anillos_fotones".into(),
        name: "Anillos de Fotones (laboratorio)".into(),
        category: "Laboratorio & Métrica".into(),
        description: "a* = +0.940, θ0 = 88°, disco estrecho y alta precisión enfocados en r_ph y b_crit.".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.94,
            mass_sun: 4.3e6,
            quality: "alta".into(),
            overlays: true,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 10.0,
            advanced: AdvancedParams {
                disk_out: 13.5,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 24.0,
            inclination_deg: 88.0,
            azimuth_deg: 0.0,
        },
        },
        // 10. Sin disco (lente gravitacional pura / agujero negro errante)
        AstrophysicalProfile {
        id: "sin_disco_lente_pura".into(),
        name: "Sin Disco (Lente Gravitacional Pura)".into(),
        category: "Clases Observacionales & Jets".into(),
        description: "Agujero negro aislado (disco apagado, catálogo real .bhcat activo): sombra pura y anillos de Einstein.".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.0,
            mass_sun: 10.0,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 0.0,
            advanced: AdvancedParams {
                disk_enabled: false,
                jet_enabled: false,
                star_background: StarBackgroundMode::RealCatalog,
                star_exposure: 1.5,
                galactic_band: true,
                galactic_band_intensity: 0.65,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 25.0,
            inclination_deg: 72.0,
            azimuth_deg: 185.0,
        },
        },
        // 11. Cuásar (QSO / AGN)
        AstrophysicalProfile {
        id: "cuasar_qso".into(),
        name: "Cuásar (QSO / AGN)".into(),
        category: "Clases Observacionales & Jets".into(),
        description: "10^9 M_sol, a* = +0.950, θ0 = 55°: disco interno muy caliente y jet bipolar colimado (Γ = 6.0).".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.95,
            mass_sun: 1.0e9,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 35.0,
            advanced: AdvancedParams {
                disk_enabled: true,
                disk_temp: 14_500.0,
                disk_gain: 1.45,
                jet_enabled: true,
                jet_lorentz_gamma: 6.0,
                jet_opening_angle: 0.15,
                jet_power_scale: 1.4,
                jet_spectral_alpha: 0.7,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 34.0,
            inclination_deg: 55.0,
            azimuth_deg: 0.0,
        },
        },
        // 12. Blázar (tipo 3C 273 / OJ 287)
        AstrophysicalProfile {
        id: "blazar_3c273".into(),
        name: "Blázar (tipo 3C 273 / OJ 287)".into(),
        category: "Clases Observacionales & Jets".into(),
        description: "5×10^8 M_sol, a* = +0.980, θ0 = 5°: jet relativista extremo (Γ = 12) apuntando a cámara con contrajet suprimido.".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.98,
            mass_sun: 5.0e8,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 40.0,
            advanced: AdvancedParams {
                disk_enabled: true,
                disk_temp: 13_000.0,
                jet_enabled: true,
                jet_lorentz_gamma: 12.0,
                jet_opening_angle: 0.14,
                jet_power_scale: 1.6,
                jet_spectral_alpha: 0.75,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 32.0,
            inclination_deg: 5.0,
            azimuth_deg: 0.0,
        },
        },
        // 13. Microcuásar (tipo GRS 1915+105)
        AstrophysicalProfile {
        id: "microcuasar_grs1915".into(),
        name: "Microcuásar (GRS 1915+105)".into(),
        category: "Clases Observacionales & Jets".into(),
        description: "12 M_sol, a* = +0.950, θ0 = 65°: disco delgado de evolución rápida y jet fino colimado (Γ = 3.0).".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.95,
            mass_sun: 12.0,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 250.0,
            advanced: AdvancedParams {
                disk_enabled: true,
                disk_temp: 15_000.0,
                jet_enabled: true,
                jet_lorentz_gamma: 3.0,
                jet_opening_angle: 0.10,
                jet_power_scale: 1.15,
                jet_spectral_alpha: 0.65,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 30.0,
            inclination_deg: 65.0,
            azimuth_deg: 0.0,
        },
        },
        // 14. Disco Megamáser (tipo NGC 4258)
        AstrophysicalProfile {
        id: "megamaser_ngc4258".into(),
        name: "Disco Megamáser (NGC 4258)".into(),
        category: "Clases Observacionales & Jets".into(),
        description: "3.9×10^7 M_sol, a* = +0.700, θ0 = 86°: disco molecular delgado de canto en falso color radio/microondas (22 GHz).".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.70,
            mass_sun: 3.9e7,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::EhtFalseColor,
            time_speed_m_per_s: 15.0,
            advanced: AdvancedParams {
                disk_enabled: true,
                disk_out: 20.0,
                disk_temp: 4_800.0,
                jet_enabled: false,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 36.0,
            inclination_deg: 86.0,
            azimuth_deg: 0.0,
        },
        },
        // 15. Objetos Herbig–Haro (morfología bipolar tipo HH 34 / HH 211)
        AstrophysicalProfile {
        id: "herbig_haro_hh34".into(),
        name: "Objeto Herbig–Haro (HH 34 / HH 211)".into(),
        category: "Clases Observacionales & Jets".into(),
        description: "Morfología bipolar colimada tipo HH 34 / HH 211: disco frío denso en polvo (3200 K) + jets bipolares simétricos con nudos de choque (Γ = 1.6, θ0 = 80°; análogo protoestelar escalado en unidades gravitacionales).".into(),
        rejected_reason: None,
        grmhd_hint: None,
        settings: Settings {
            spin: 0.65,
            mass_sun: 1.5,
            evolution_mode: DiskEvolutionMode::KinematicAnalytic,
            gas_style: GasVisualStyle::CinematicGargantua,
            time_speed_m_per_s: 25.0,
            advanced: AdvancedParams {
                coupled_physics: false,
                disk_enabled: true,
                disk_in: 4.0,
                disk_out: 24.0,
                disk_temp: 3_200.0,
                disk_gain: 0.85,
                gas_opacity: 0.95,
                jet_enabled: true,
                jet_lorentz_gamma: 1.6,
                jet_opening_angle: 0.11,
                jet_power_scale: 1.55,
                jet_spectral_alpha: 0.55,
                ..AdvancedParams::default()
            },
            ..Settings::default()
        },
        camera: PresetCamera {
            distance_m: 38.0,
            inclination_deg: 80.0,
            azimuth_deg: 0.0,
        },
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builtin_presets_are_valid_and_super_extremal_is_rejected() {
        let presets = builtin_astrophysical_presets();
        assert_eq!(presets.len(), 15);
        for req_id in [
            "sin_disco_lente_pura",
            "cuasar_qso",
            "blazar_3c273",
            "microcuasar_grs1915",
            "megamaser_ngc4258",
            "herbig_haro_hh34",
        ] {
            assert!(
                presets.iter().any(|p| p.id == req_id),
                "falta preset requerido R15.2: {req_id}"
            );
        }
        let mut saw_super = false;
        for p in &presets {
            if p.id == "super_extremal" {
                saw_super = true;
                assert!(!p.is_physically_allowed());
                assert!(p
                    .rejected_reason
                    .as_deref()
                    .unwrap()
                    .contains("Censura Cósmica"));
            } else {
                assert!(p.is_physically_allowed(), "preset {} debe ser válido", p.id);
                p.settings
                    .validate()
                    .unwrap_or_else(|e| panic!("preset {} inválido: {e}", p.id));
                let pos = p.camera.position();
                assert!(pos.iter().all(|v| v.is_finite()));
            }
        }
        assert!(saw_super);
    }

    #[test]
    fn user_profile_store_roundtrips_json() {
        let mut store = UserProfileStore::default();
        let p = builtin_astrophysical_presets().remove(0);
        store.upsert(p.clone());
        let json = store.to_json().unwrap();
        let back = UserProfileStore::from_json(&json).unwrap();
        assert_eq!(back, store);
        assert!(store.remove_by_id(&p.id));
        assert!(store.profiles.is_empty());
    }
}
