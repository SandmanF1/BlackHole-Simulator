//! Presets astrofísicos integrados y perfiles personalizados de usuario (JSON, `wasm32`-safe).
//!
//! Cada perfil encapsula agujero negro + disco + emisión + cámara/inclinación + calidad
//! como datos puros en `bh-frontend-core`, con degradación explícita si un preset GRMHD
//! referencia un snapshot `.bhvol` no disponible y exclusión explícita del régimen
//! super-extremal (`|a*| > 1`) por la Hipótesis de Censura Cósmica Débil.

use serde::{Deserialize, Serialize};

use crate::settings::{AdvancedParams, DiskEvolutionMode, GasVisualStyle, Settings};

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
        description: "a* = 0.000, 10 M☉, r_s = 2 M, ISCO = 6 M, θ₀ = 75°. Referencia analítica exacta.".into(),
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
        description: "M = 21.2 M☉, a* = +0.950, inclinación θ₀ = 27°, disco delgado caliente en evolución 2D.".into(),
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
        name: "Sgr A* (RIAF / SANE)".into(),
        description: "M = 4.3×10⁶ M☉, a* = +0.500, θ₀ = 30°. Usa demo SANE 4D si no hay .bhvol externo.".into(),
        rejected_reason: None,
        grmhd_hint: Some("sane_t800".into()),
        settings: Settings {
            spin: 0.50,
            mass_sun: 4.3e6,
            grmhd_enabled: true,
            evolution_mode: DiskEvolutionMode::Grmhd4D,
            gas_style: GasVisualStyle::ScientificPlanck,
            time_speed_m_per_s: 100.0,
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
        name: "M87* (EHT / MAD)".into(),
        description: "M = 6.5×10⁹ M☉, a* = +0.900, θ₀ = 17° (EHT). Usa demo MAD 4D si no hay .bhvol externo.".into(),
        rejected_reason: None,
        grmhd_hint: Some("mad_t1500".into()),
        settings: Settings {
            spin: 0.90,
            mass_sun: 6.5e9,
            grmhd_enabled: true,
            evolution_mode: DiskEvolutionMode::Grmhd4D,
            gas_style: GasVisualStyle::EhtFalseColor,
            time_speed_m_per_s: 150.0,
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
        description: "a* = +0.940, θ₀ = 88°, disco estrecho y alta precisión enfocados en r_ph y b_crit.".into(),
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
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builtin_presets_are_valid_and_super_extremal_is_rejected() {
        let presets = builtin_astrophysical_presets();
        assert_eq!(presets.len(), 9);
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
