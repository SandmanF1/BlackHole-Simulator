// Configuración global: TODAS las constantes (física, balance, render, HUD). Regla A4.
// Unidades geométricas G = c = 1; masa del BH M (default 1 -> r_s = 2).

// --- Física (Schwarzschild estático) ---
// CONTRATO M=1 INAMOVIBLE (B6/T6.3a): toda la simulación, el display y el
// oráculo asumen M = 1. Las constantes de display se DERIVAN de M (no son
// literales), y los módulos puros son M-paramétricos (reciben M por
// argumento). Cambiar M exige: (1) re-derivar/ajustar estas constantes,
// (2) revisar las anclas físicas de AGENTS.md, (3) re-ejecutar el oráculo
// (tests/oracle.mjs) — los umbrales 2/3/6 están pineados en
// tests/config_units.test.mjs y romperán el build si divergen.
export const M = 1;                    // masa del agujero negro (unidades geométricas) — INAMOVIBLE
export const RS = 2 * M;               // radio de Schwarzschild
export const PHOTON_SPHERE = 3 * M;    // esfera de fotones (1.5 r_s), inestable
export const ISCO = 6 * M;             // última órbita circular estable (3 r_s)
export const B_CRIT = Math.sqrt(27) * M; // parámetro de impacto crítico de captura

// --- Simulación ---
export const DT_SIM = 1 / 120;         // timestep fijo de simulación (s)
export const MAX_TICKS_PER_FRAME = 8;  // tope de ticks por frame (acumulador)

// --- Balance de vuelo ---
export const SHIP_SPAWN_R = 10 * M;    // radio de spawn por defecto de createShip (T2.1)
export const FUEL_MAX_KG = 500;        // combustible máximo
export const FUEL_BURN_RATE = 1;       // consumo por segundo de empuje máximo
export const THRUST_MAX = 0.5;         // aceleración máxima de propulsores (geométricas/s²)
export const TIDAL_WARN_R = 6 * RS;    // radio donde arranca el warning de marea
export const TIDAL_DESTROY_R = 1.2 * RS; // radio de destrucción estructural
export const HULL_DAMAGE_RATE = 1;     // daño estructural por segundo a warning = 1

// --- Presets de órbita (T5.1): escenarios de teclas 1–4 ---
// {name, opts} — opts se pasan tal cual a createSim/createShip: r = periastro
// (unidades geométricas, M = 1), e = excentricidad; atRest = spawn en reposo
// (caída radial L=0; exige e = 0). Tabla congelada; los nombres los muestra
// el HUD al aplicar el preset.
export const ORBIT_PRESETS = Object.freeze([
  Object.freeze({ name: 'CIRCULAR 5rs', opts: Object.freeze({ r: 5 * RS, e: 0 }) }),
  Object.freeze({ name: 'ELÍPTICA e=0.5', opts: Object.freeze({ r: 10 * M, e: 0.5 }) }),
  Object.freeze({ name: 'HIPERBÓLICA e=2', opts: Object.freeze({ r: 10 * M, e: 2 }) }),
  Object.freeze({ name: 'CAÍDA RADIAL 20rs', opts: Object.freeze({ r: 40 * M, atRest: true }) }),
]);

// --- Render ---
// BUDGET DE RENDER (T6.5): por píxel el raymarching cuesta ≤ RENDER_STEPS
// iteraciones (bound compile-time RENDER_STEPS_CAP; &steps acotado por
// hooks.js). Resolución: frameSize clampea el DPR a RENDER_DPR_CAP (mínimos
// 1 px). Costo por frame ∝ W·H·steps; el gate browser mide 780×443 @ 384.
export const RENDER_STEPS = 384;       // pasos de raymarching por píxel (budget; camino ~24: incluye el swing por encima del BH para la imagen superior del disco)
export const RENDER_STEPS_CAP = 512;   // tope del loop GLSL (bound compile-time)
export const PROBE_CAP = 100000;       // tope de ?probe=N (B9): drivea el loop de ticks; sin tope, ?probe=1e9 cuelga el gate hasta timeout
export const RENDER_FOCAL = 1.5;       // focal de cámara (unidades NDC-y; FOV vertical ≈ 67°)
export const RENDER_DT = 0.0625;       // paso de integración del fotón (parámetro λ; error leapfrog ~ dt·camino)
export const RENDER_ESCAPE_R = 12 * M; // radio de escape de la máscara de sombra
export const RENDER_DPR_CAP = 2;       // tope de devicePixelRatio
export const DISK_INNER_R = 3 * RS;    // disco de acreción: radio interior
export const DISK_OUTER_R = 12 * RS;   // disco de acreción: radio exterior
export const BEAMING_STRENGTH = 0.6;   // intensidad del beaming doppler (uniform)
export const STAR_DENSITY = 14;        // rejilla del campo estelar por unidad de dirección (T3.4)

// --- Fondo no lensado + nebula (T5.2) ---
export const STAR_BG_DENSITY = 7;      // rejilla de la capa no lensada (más espaciada que STAR_DENSITY)
export const STAR_BG_GAIN = 0.6;       // atenuación lineal de la capa no lensada
export const STAR_BG_DEPTH = 200;      // profundidad del sky sphere: celdas desplazadas por camPos/depth (parallax)
export const NEBULA_STRENGTH = 0.045;  // intensidad lineal de la nebula (sutil; no toca la máscara de sombra)

// --- Efectos de captura (T5.3) ---
export const CAPTURE_FLASH_TICKS = 240; // decaimiento del flash en frames renderizados (2 s a 120 Hz)
export const FLASH_CAP = 10 * CAPTURE_FLASH_TICKS; // tope de ?flash=K (B9): simetría de contrato — captureFlashLevel ya satura el nivel a [0,1]
export const STRETCH_GAIN = 0.5;        // ganancia del warp radial de espaguetización (T5.3b)

// --- Audio procedural (T5.4) ---
export const AUDIO_DRONE_FREQ = 38;    // Hz del oscilador del drone grave
export const AUDIO_FILTER_HZ = 220;    // cutoff del lowpass del drone
export const AUDIO_DRONE_GAIN = 200;   // escala marea -> gain del drone (clamp [0,1])
export const AUDIO_WARN_TIDAL = 5e-2;  // umbral de marea del beep de warning
export const AUDIO_BEEP_HZ = 880;      // frecuencia del beep de warning
export const AUDIO_BEEP_GAIN = 0.2;    // pico del envelope del beep
export const AUDIO_BEEP_S = 0.12;      // duración del beep en segundos

// --- Cámara (T3.3a estática; T3.5 inclinada al plano ecuatorial) ---
export const CAM_POS = Object.freeze([8 * M, 0, 6 * M]); // r_obs = 10 M (triángulo 6-8-10), elevación 36.87°
export const CAM_WORLD_UP = Object.freeze([0, 0, 1]); // eje polar (el plano ecuatorial es z=0)

// --- Cámara dinámica (T4.7) ---
export const CAM_FOLLOW_DIST = 3 * M;   // chase: distancia radial detrás de la nave
export const CAM_DAMP = 4;              // amortiguación exponencial del chase (1/s)
export const CAM_MOVE_SPEED = 2;        // traslación de la cámara libre (unidades/s)
export const CAM_MOUSE_SENS = 0.0025;   // rotación por delta de ratón (rad/px)
// Hook de verificación visual `&cam=ship` (solo modo sonda): dt grande para
// converger el chase (factor de amortiguación 1-exp(-CAM_DAMP·dt) ≈ 1).
export const CAM_PROBE_SETTLE_DT = 10;

// --- HUD ---
export const HUD_Z_CLAMP = 1e4;        // clamp máximo del redshift (nunca Infinity)
export const HUD_UPDATE_HZ = 20;       // frecuencia de actualización del HUD

// --- Semilla ---
export const DEFAULT_SEED = 0x414C4F4E; // "ALON" en ASCII; semilla por defecto del sim

// --- Conversión geométricas ↔ display (CODATA; consumidas por units.js) ---
export const GEO_KM_PER_SOLAR_MASS = 1.4766250385;   // GM_sun/c² en km
export const GEO_S_PER_SOLAR_MASS = 4.925490947e-6;  // GM_sun/c³ en s
