// Configuración global: TODAS las constantes (física, balance, render, HUD) — regla A4; unidades geométricas G=c=1, M default 1 → r_s = 2.

// --- Física (Schwarzschild estático): contrato M=1 INAMOVIBLE (B6/T6.3a) ---
export const M = 1;                    // masa del agujero negro (unidades geométricas) — INAMOVIBLE
export const RS = 2 * M;               // radio de Schwarzschild
export const PHOTON_SPHERE = 3 * M;    // esfera de fotones (1.5 r_s), inestable
export const ISCO = 6 * M;             // última órbita circular estable (3 r_s)
export const B_CRIT = Math.sqrt(27) * M; // parámetro de impacto crítico de captura
export const KERR_A_STAR_MAX = 0.999;    // tope de a* (evita el límite extremal numérico), T20.1
export const KERR_EQ_TOL = 1e-9;         // tolerancia relativa de planitud ecuatorial (D1), T20.2
export const KERR_A_STAR = 0.0;          // spin adimensional por defecto (Schwarzschild), T20.3

// --- Simulación ---
export const DT_SIM = 1 / 120;         // timestep fijo de simulación (s)
export const MAX_TICKS_PER_FRAME = 8;  // tope de ticks por frame (acumulador)

// --- Balance de vuelo ---
export const SHIP_SPAWN_R = 10 * M;    // radio de spawn por defecto de createShip (T2.1)
export const FUEL_MAX_KG = 500;        // combustible máximo
export const FUEL_BURN_RATE = 1;       // consumo por segundo de empuje máximo
export const THRUST_MAX = 0.5;         // empuje propio máximo de propulsores (acel. en marco de reposo, T14.7)
export const SHIP_COORD_T_FLOOR = 1e-6; // floor de f = 1−2M/r: por debajo el reloj coordinado se congela
                                        // y el empuje no se boostea (regularización de horizonte, T14.7)
export const TIDAL_WARN_R = 6 * RS;    // radio donde arranca el warning de marea
export const TIDAL_DESTROY_R = 1.2 * RS; // radio de destrucción estructural
export const HULL_DAMAGE_RATE = 1;     // daño estructural por segundo a warning = 1

// --- Presets de órbita (T5.1): escenarios de teclas 1–4 ---
export const ORBIT_PRESETS = Object.freeze([
  Object.freeze({ name: 'CIRCULAR 5rs', opts: Object.freeze({ r: 5 * RS, e: 0 }) }),
  Object.freeze({ name: 'ELÍPTICA e=0.5', opts: Object.freeze({ r: 10 * M, e: 0.5 }) }),
  Object.freeze({ name: 'HIPERBÓLICA e=2', opts: Object.freeze({ r: 10 * M, e: 2 }) }),
  Object.freeze({ name: 'CAÍDA RADIAL 20rs', opts: Object.freeze({ r: 40 * M, atRest: true }) }),
]);

// --- Render ---
export const RENDER_STEPS = 384;       // pasos de raymarching por píxel (budget; camino ~24: incluye el swing por encima del BH para la imagen superior del disco)
export const RENDER_STEPS_CAP = 512;   // tope del loop GLSL (bound compile-time)
export const PROBE_CAP = 100000;       // tope de ?probe=N (B9): drivea el loop de ticks; sin tope, ?probe=1e9 cuelga el gate hasta timeout
export const RENDER_FOCAL = 1.5;       // focal de cámara (unidades NDC-y; FOV vertical ≈ 67°)
export const RENDER_DT_COEFF = 0.04;    // paso adaptativo del fotón (T14.2): dt = clamp(COEFF·r, MIN, MAX)
export const RENDER_DT_MIN = 0.01;
export const RENDER_DT_MAX = 0.5;
export const RENDER_ESCAPE_R = 45 * M; // radio de escape de la máscara de sombra (T14.1: ≥ disco exterior 24M para no cortar el rayo antes del swing/arcos)
export const RENDER_DPR_CAP = 2;       // tope de devicePixelRatio
export const DISK_INNER_R = 3 * RS;    // disco de acreción: radio interior
export const DISK_OUTER_R = 12 * RS;   // disco de acreción: radio exterior
export const DISK_T_PEAK = 6500;      // T efectiva (K) en el pico del perfil NT (r = 49/36 rIn), T14.4
export const DISK_GAIN = 0.85;        // escala de intensidad del disco (I_obs = g^4 I_em), T14.4
export const DISK_H_SCALE = 0.3;      // semi-grosor del slab en rIn (M); flaring H ∝ sqrt(r/rIn), T15.2a
export const DISK_KAPPA = 3.0;        // opacidad por unidad de longitud del volumen (α = κ·ρ·ds), T15.2a
export const DISK_VOL_SAMPLES = 6;    // sub-muestras del segmento dentro del slab, T15.2a
export const DISK_TEMP_NODE = Math.sqrt(3 / 5);   // nodos Gauss–Legendre 3 puntos (±) del elemento radial, T16.3
export const DISK_TEMP_W_EDGE = 5 / 18;           // pesos Gauss–Legendre 3 normalizados (Σ=1), T16.3
export const DISK_TEMP_W_MID = 4 / 9;             // (idéntico límite puntual que el disco previo)
export const NT_FLUX_SIMPSON_N = 1024;            // intervalos Simpson compuestos de la cuadratura NT (T21.1c-i; convergencia ≤3.3e-9 rel en el anillo x∈[6,24])
export const NT_LUT_N = 65;                       // nodos de la LUT del perfil NT en el anillo fijo x∈[6,24]M (T21.1c-ii-a; interp lineal ≤4.4e-3·F_pico)
export const CLOUD_FREQ = 0.7;                    // frecuencia base del campo de nubes (celdas/unidad), T17.1
export const CLOUD_WARP = 0.7;                    // amplitud del domain-warp, T17.1
export const CLOUD_LO = 0.35;                     // umbral inferior del smoothstep de contraste, T17.1
export const CLOUD_HI = 0.7;                      // umbral superior del smoothstep de contraste, T17.1
export const CLOUD_RHO_FLOOR = 0.15;              // fracción mínima de gas en voids (opacidad residual), T17.2
export const CLOUD_EMIT_NORM = 1.85;              // compensación de luminancia media por ρ_cloud (1/0.54), T17.2
export const DISK_ADV_RC = 49 / 36;               // radio de referencia de la advección (pico NT) en unidades de rIn, T17.3
export const DISK_ADV_WCAP = Math.PI;             // cota suave de la fase diferencial (radianes), T17.3
export const HOTSPOT_N = 5;                       // número de hotspots orbitantes, T19.1
export const HOTSPOT_AMP = 0.85;                  // amplitud aditiva recortada del campo (T19.1)
export const HOTSPOT_SIGMA = 1.1;                 // radio gaussiano base de una mancha (unidades mundo), T19.1
export const HOTSPOT_SEED = 17.3;                 // semilla de parámetros por mancha (hash13), T19.1
export const DOPPLER_SIGMA = 0.06;                // desviación estándar Doppler en ln T (anchura espectral local, T19.3)
export const DISK_ZMAX = DISK_H_SCALE * Math.sqrt(DISK_OUTER_R / DISK_INNER_R) * 3.5; // cota |z| del slab: dens(3.5·H(rOut)) ~ 2e-11, T15.2a
// T15.9: grumos discretos en rejilla hash co-rotante del disco (emisión delgada).
export const PARTICLE_SCALE = 2.5;    // densidad de rejilla en el marco co-rotante q (celdas/M); T15.9b rejilla fina
export const PARTICLE_OCC = 0.06;     // ocupación por celda (escasa)
export const PARTICLE_RADIUS = 0.42;  // radio de mota en celdas (<0.5 ⇒ soporte compacto); T15.9b
export const PARTICLE_AMP = 0.8;      // intensidad aditiva respecto a los filamentos (motas, no placas); T15.9b
export const STAR_DENSITY = 14;        // rejilla del campo estelar por unidad de dirección (T3.4)
export const STAR_VIS_MIN = 0.62;      // umbral de visibilidad: 38% de celdas con estrella (T15.4)
export const STAR_SIZE_MIN = 0.022;    // radio angular mínimo en unidades de celda (T15.4)
export const STAR_SIZE_MAX = 0.09;     // radio angular máximo en unidades de celda (T15.4)
export const STAR_AMP_MIN = 0.3;       // piso de amplitud para estrellas tenues (T15.4)
export const AA_SUPERSAMPLE_DEFAULT = 1; // factor SS del FBO de escena por defecto: gate-safe (T15.5b)
export const AA_SUPERSAMPLE_MAX = 2;     // tope del preset de calidad 2×2 (T15.5b)

// --- Presets de calidad + masa de display (T22.2b) ---
// Calidad: budget de pasos de raymarching + factor SS. 'media' == default vigente
// del gate (RENDER_STEPS pasos, SSAA 1) — bit-idéntico al baseline.
export const QUALITY_PRESETS = Object.freeze([
  Object.freeze({ id: 'baja', label: 'Baja', steps: RENDER_STEPS / 2, aa: AA_SUPERSAMPLE_DEFAULT }),
  Object.freeze({ id: 'media', label: 'Media', steps: RENDER_STEPS, aa: AA_SUPERSAMPLE_DEFAULT }),
  Object.freeze({ id: 'alta', label: 'Alta', steps: RENDER_STEPS_CAP, aa: AA_SUPERSAMPLE_MAX }),
]);

// Masa de display en M☉ para el selector (T22.6): la física usa unidades
// geométricas M=1 inamovible; esto sólo escala el texto km/s del HUD. Los
// presets de masa viven en units.js (MASS_PRESETS, fuente canónica con distKpc).
export const DISPLAY_MASS_SUN = 1;       // masa de display por defecto (M☉): contrato HUD vigente

// --- Fondo estelar + nebula (T5.2 → T15.1: negro real, sin parallax) ---
export const STAR_BG_DENSITY = 7;      // rejilla de la segunda capa estelar (más espaciada que STAR_DENSITY)
export const STAR_BG_GAIN = 0.6;       // atenuación lineal de la segunda capa
export const NEBULA_STRENGTH = 0.0;    // apagada por defecto (T15.1/B3: sin fondo azul); GLSL reservado para banda galáctica futura

// --- HDR + bloom + ACES (T14.8) ---
export const HDR_BLOOM_THRESHOLD = 0.9;  // extracción de bloom: solo picos (T17.5: 0.75 difuminaba el detalle del disco)
export const HDR_BLOOM_KNEE = 0.35;      // rodilla suave de la extracción (smoothstep)
export const HDR_BLOOM_STRENGTH = 0.4;   // adición del bloom en el compose (suprimido dentro de la sombra por la alpha; T17.5: 0.55→0.4)
export const HDR_BLOOM_SCALE = 2;        // downsample de bright/blur (resolución media)
export const HDR_BLOOM_SIGMA = 2.2;      // sigma gaussiana del blur (texels de la resolución media)
export const HDR_EXPOSURE = 2.0;         // exposición previa a ACES (ACA(0)=0: la sombra sigue siendo negro puro)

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
export const CAM_POS = Object.freeze([26 * M, 0, 5 * M]); // T14.6: r_obs = √701 M ≈ 26.48, elevación 10.89° (disco completo + arcos + asimetría Doppler)
export const CAM_WORLD_UP = Object.freeze([0, 0, 1]); // eje polar (el plano ecuatorial es z=0)

// --- Cámara dinámica (T4.7) ---
export const CAM_FOLLOW_DIST = 3 * M;   // chase: distancia radial detrás de la nave
export const CAM_DAMP = 4;              // amortiguación exponencial del chase (1/s)
export const CAM_MOVE_SPEED = 2;        // traslación de la cámara libre (unidades/s)
export const CAM_MOUSE_SENS = 0.0025;   // rotación por delta de ratón (rad/px)
export const CAM_KEY_RATE = 600;        // teclas de cámara: px-equivalente/s a deflexión plena (T11.2a)
export const CAM_AIM_PITCH_MAX = 1.55;  // rad: tope de pitch del orbit-aim en modo ship (~88.8°) (T15.8b)
// Hook &cam=ship (T4.7): dt grande para converger el chase.
export const CAM_PROBE_SETTLE_DT = 10;

// --- HUD ---
export const HUD_Z_CLAMP = 1e4;        // clamp máximo del redshift (nunca Infinity)
export const HUD_UPDATE_HZ = 20;       // frecuencia de actualización del HUD

// --- Semilla ---
export const DEFAULT_SEED = 0x414C4F4E; // "ALON" en ASCII; semilla por defecto del sim

// --- Conversión geométricas ↔ display (CODATA; consumidas por units.js) ---
export const GEO_KM_PER_SOLAR_MASS = 1.4766250385;   // GM_sun/c² en km
export const GEO_S_PER_SOLAR_MASS = 4.925490947e-6;  // GM_sun/c³ en s
export const UAS_PER_RAD = 2.06264806247e11;         // µas por radián (206264.806247″ × 1e6), T15.3
export const KPC_KM = 3.0856775814913673e16;         // km por kpc, T15.3
export const DISK_T_REF_MASS_SUN = 10;               // masa de ancla para T ∝ M^-1/4 (display Eddington), T15.3

// --- Constantes espectrales CODATA 2018 (cuerpo negro / Planck, T16.1) ---
export const H_PLANCK = 6.62607015e-34;              // J·s
export const C_LIGHT = 2.99792458e8;                 // m/s
export const K_BOLTZ = 1.380649e-23;                 // J/K

// --- Banda visible y cuadratura Planck-GLSL (T16.2) ---
export const VIS_BAND_MIN_NM = 380;                  // banda visible (frontera azul), cmf CIE
export const VIS_BAND_MAX_NM = 780;                  // banda visible (frontera roja), cmf CIE
export const PLANCK_QUAD_N = 32;                     // intervalos Simpson de la cuadratura GLSL (calibrada: err máx 5.6e-3 vs referencia N=400, T∈[500,30000] K)
export const PLANCK_T_FLOOR = 200;                   // K: piso de T_obs (guard numérico; mismo piso que el planckRGB anterior)
export const PLANCK_X_CLAMP = 80;                    // clamp de hc/λkT: float32-safe (exp(80) < 3.4e38); sin clamp para T ≥ 468 K a 380 nm
export const PLANCK_NORM_FLOOR = 1e-30;              // piso de normalización de hue (anti 0/0; el clamp x garantiza xyz > 0)
