//! Ajustes de simulación y visualización validados y persistibles en JSON
//! (evolución de `settings` en `wasm/frontend/src/lib.rs`).

use bh_physics::config::{
    DISPLAY_MASS_SUN, KERR_A_STAR, KERR_A_STAR_MAX, QUALITY_PRESETS, QualityPreset,
};
use serde::{Deserialize, Serialize};

pub const SETTINGS_VERSION: u32 = 1;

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
        Ok(())
    }

    pub fn quality_preset(&self) -> Option<&'static QualityPreset> {
        QUALITY_PRESETS.iter().find(|p| p.id == self.quality)
    }

    pub fn to_json(&self) -> Result<String, String> {
        self.validate()?;
        serde_json::to_string_pretty(self).map_err(|e| format!("settings serialize: {e}"))
    }

    pub fn from_json(raw: &str) -> Result<Self, String> {
        let s: Self =
            serde_json::from_str(raw).map_err(|e| format!("settings JSON inválido: {e}"))?;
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
    }
}
