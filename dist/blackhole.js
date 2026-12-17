// dist/blackhole.js — generado por tools/bundle.mjs (T4.5). NO editar.
// Entrada: frontend/main.js — 28 módulo(s), orden topológico (dependientes primero).
(function () {
  var __modules = Object.create(null);
  var __cache = Object.create(null);
  function __req(id) {
    if (Object.prototype.hasOwnProperty.call(__cache, id)) return __cache[id];
    var factory = __modules[id];
    if (typeof factory !== "function") throw new Error("bundle: modulo no definido: " + id);
    var mod = Object.create(null);
    __cache[id] = mod;
    factory(__req, mod);
    return mod;
  }
  __modules["physics/config.js"] = function (__req, __exports) {
    "use strict";
    // Configuración global: TODAS las constantes (física, balance, render, HUD) — regla A4; unidades geométricas G=c=1, M default 1 → r_s = 2.

    // --- Física (Schwarzschild estático): contrato M=1 INAMOVIBLE (B6/T6.3a) ---
    const M = 1;                    // masa del agujero negro (unidades geométricas) — INAMOVIBLE
    const RS = 2 * M;               // radio de Schwarzschild
    const PHOTON_SPHERE = 3 * M;    // esfera de fotones (1.5 r_s), inestable
    const ISCO = 6 * M;             // última órbita circular estable (3 r_s)
    const B_CRIT = Math.sqrt(27) * M; // parámetro de impacto crítico de captura
    const KERR_A_STAR_MAX = 0.999;    // tope de a* (evita el límite extremal numérico), T20.1
    const KERR_EQ_TOL = 1e-9;         // tolerancia relativa de planitud ecuatorial (D1), T20.2
    const KERR_A_STAR = 0.0;          // spin adimensional por defecto (Schwarzschild), T20.3

    // --- Simulación ---
    const DT_SIM = 1 / 120;         // timestep fijo de simulación (s)
    const MAX_TICKS_PER_FRAME = 8;  // tope de ticks por frame (acumulador)

    // --- Balance de vuelo ---
    const SHIP_SPAWN_R = 10 * M;    // radio de spawn por defecto de createShip (T2.1)
    const FUEL_MAX_KG = 500;        // combustible máximo
    const FUEL_BURN_RATE = 1;       // consumo por segundo de empuje máximo
    const THRUST_MAX = 0.5;         // empuje propio máximo de propulsores (acel. en marco de reposo, T14.7)
    const SHIP_COORD_T_FLOOR = 1e-6; // floor de f = 1−2M/r: por debajo el reloj coordinado se congela
                                            // y el empuje no se boostea (regularización de horizonte, T14.7)
    const TIDAL_WARN_R = 6 * RS;    // radio donde arranca el warning de marea
    const TIDAL_DESTROY_R = 1.2 * RS; // radio de destrucción estructural
    const HULL_DAMAGE_RATE = 1;     // daño estructural por segundo a warning = 1

    // --- Presets de órbita (T5.1): escenarios de teclas 1–4 ---
    const ORBIT_PRESETS = Object.freeze([
      Object.freeze({ name: 'CIRCULAR 5rs', opts: Object.freeze({ r: 5 * RS, e: 0 }) }),
      Object.freeze({ name: 'ELÍPTICA e=0.5', opts: Object.freeze({ r: 10 * M, e: 0.5 }) }),
      Object.freeze({ name: 'HIPERBÓLICA e=2', opts: Object.freeze({ r: 10 * M, e: 2 }) }),
      Object.freeze({ name: 'CAÍDA RADIAL 20rs', opts: Object.freeze({ r: 40 * M, atRest: true }) }),
    ]);

    // --- Render ---
    const RENDER_STEPS = 384;       // pasos de raymarching por píxel (budget; camino ~24: incluye el swing por encima del BH para la imagen superior del disco)
    const RENDER_STEPS_CAP = 512;   // tope del loop GLSL (bound compile-time)
    const PROBE_CAP = 100000;       // tope de ?probe=N (B9): drivea el loop de ticks; sin tope, ?probe=1e9 cuelga el gate hasta timeout
    const RENDER_FOCAL = 1.5;       // focal de cámara (unidades NDC-y; FOV vertical ≈ 67°)
    const RENDER_DT_COEFF = 0.04;    // paso adaptativo del fotón (T14.2): dt = clamp(COEFF·r, MIN, MAX)
    const RENDER_DT_MIN = 0.01;
    const RENDER_DT_MAX = 0.5;
    const RENDER_ESCAPE_R = 45 * M; // radio de escape de la máscara de sombra (T14.1: ≥ disco exterior 24M para no cortar el rayo antes del swing/arcos)
    const RENDER_DPR_CAP = 2;       // tope de devicePixelRatio
    const DISK_INNER_R = 3 * RS;    // disco de acreción: radio interior
    const DISK_OUTER_R = 12 * RS;   // disco de acreción: radio exterior
    const DISK_T_PEAK = 6500;      // T efectiva (K) en el pico del perfil NT (r = 49/36 rIn), T14.4
    const DISK_GAIN = 0.85;        // escala de intensidad del disco (I_obs = g^4 I_em), T14.4
    const DISK_H_SCALE = 0.3;      // semi-grosor del slab en rIn (M); flaring H ∝ sqrt(r/rIn), T15.2a
    const DISK_KAPPA = 3.0;        // opacidad por unidad de longitud del volumen (α = κ·ρ·ds), T15.2a
    const DISK_VOL_SAMPLES = 6;    // sub-muestras del segmento dentro del slab, T15.2a
    const DISK_TEMP_NODE = Math.sqrt(3 / 5);   // nodos Gauss–Legendre 3 puntos (±) del elemento radial, T16.3
    const DISK_TEMP_W_EDGE = 5 / 18;           // pesos Gauss–Legendre 3 normalizados (Σ=1), T16.3
    const DISK_TEMP_W_MID = 4 / 9;             // (idéntico límite puntual que el disco previo)
    const NT_FLUX_SIMPSON_N = 1024;            // intervalos Simpson compuestos de la cuadratura NT (T21.1c-i; convergencia ≤3.3e-9 rel en el anillo x∈[6,24])
    const NT_LUT_N = 65;                       // nodos de la LUT del perfil NT en el anillo fijo x∈[6,24]M (T21.1c-ii-a; interp lineal ≤4.4e-3·F_pico)
    const CLOUD_FREQ = 0.7;                    // frecuencia base del campo de nubes (celdas/unidad), T17.1
    const CLOUD_WARP = 0.7;                    // amplitud del domain-warp, T17.1
    const CLOUD_LO = 0.35;                     // umbral inferior del smoothstep de contraste, T17.1
    const CLOUD_HI = 0.7;                      // umbral superior del smoothstep de contraste, T17.1
    const CLOUD_RHO_FLOOR = 0.15;              // fracción mínima de gas en voids (opacidad residual), T17.2
    const CLOUD_EMIT_NORM = 1.85;              // compensación de luminancia media por ρ_cloud (1/0.54), T17.2
    const DISK_ADV_RC = 49 / 36;               // radio de referencia de la advección (pico NT) en unidades de rIn, T17.3
    const DISK_ADV_WCAP = Math.PI;             // cota suave de la fase diferencial (radianes), T17.3
    const HOTSPOT_N = 5;                       // número de hotspots orbitantes, T19.1
    const HOTSPOT_AMP = 0.85;                  // amplitud aditiva recortada del campo (T19.1)
    const HOTSPOT_SIGMA = 1.1;                 // radio gaussiano base de una mancha (unidades mundo), T19.1
    const HOTSPOT_SEED = 17.3;                 // semilla de parámetros por mancha (hash13), T19.1
    const DOPPLER_SIGMA = 0.06;                // desviación estándar Doppler en ln T (anchura espectral local, T19.3)
    const DISK_ZMAX = DISK_H_SCALE * Math.sqrt(DISK_OUTER_R / DISK_INNER_R) * 3.5; // cota |z| del slab: dens(3.5·H(rOut)) ~ 2e-11, T15.2a
    // T15.9: grumos discretos en rejilla hash co-rotante del disco (emisión delgada).
    const PARTICLE_SCALE = 2.5;    // densidad de rejilla en el marco co-rotante q (celdas/M); T15.9b rejilla fina
    const PARTICLE_OCC = 0.06;     // ocupación por celda (escasa)
    const PARTICLE_RADIUS = 0.42;  // radio de mota en celdas (<0.5 ⇒ soporte compacto); T15.9b
    const PARTICLE_AMP = 0.8;      // intensidad aditiva respecto a los filamentos (motas, no placas); T15.9b
    const STAR_DENSITY = 14;        // rejilla del campo estelar por unidad de dirección (T3.4)
    const STAR_VIS_MIN = 0.62;      // umbral de visibilidad: 38% de celdas con estrella (T15.4)
    const STAR_SIZE_MIN = 0.022;    // radio angular mínimo en unidades de celda (T15.4)
    const STAR_SIZE_MAX = 0.09;     // radio angular máximo en unidades de celda (T15.4)
    const STAR_AMP_MIN = 0.3;       // piso de amplitud para estrellas tenues (T15.4)
    const AA_SUPERSAMPLE_DEFAULT = 1; // factor SS del FBO de escena por defecto: gate-safe (T15.5b)
    const AA_SUPERSAMPLE_MAX = 2;     // tope del preset de calidad 2×2 (T15.5b)

    // --- Presets de calidad + masa de display (T22.2b) ---
    // Calidad: budget de pasos de raymarching + factor SS. 'media' == default vigente
    // del gate (RENDER_STEPS pasos, SSAA 1) — bit-idéntico al baseline.
    const QUALITY_PRESETS = Object.freeze([
      Object.freeze({ id: 'baja', label: 'Baja', steps: RENDER_STEPS / 2, aa: AA_SUPERSAMPLE_DEFAULT }),
      Object.freeze({ id: 'media', label: 'Media', steps: RENDER_STEPS, aa: AA_SUPERSAMPLE_DEFAULT }),
      Object.freeze({ id: 'alta', label: 'Alta', steps: RENDER_STEPS_CAP, aa: AA_SUPERSAMPLE_MAX }),
    ]);

    // Masa de display en M☉ para el selector (T22.6): la física usa unidades
    // geométricas M=1 inamovible; esto sólo escala el texto km/s del HUD. Los
    // presets de masa viven en units.js (MASS_PRESETS, fuente canónica con distKpc).
    const DISPLAY_MASS_SUN = 1;       // masa de display por defecto (M☉): contrato HUD vigente

    // --- Fondo estelar + nebula (T5.2 → T15.1: negro real, sin parallax) ---
    const STAR_BG_DENSITY = 7;      // rejilla de la segunda capa estelar (más espaciada que STAR_DENSITY)
    const STAR_BG_GAIN = 0.6;       // atenuación lineal de la segunda capa
    const NEBULA_STRENGTH = 0.0;    // apagada por defecto (T15.1/B3: sin fondo azul); GLSL reservado para banda galáctica futura

    // --- HDR + bloom + ACES (T14.8) ---
    const HDR_BLOOM_THRESHOLD = 0.9;  // extracción de bloom: solo picos (T17.5: 0.75 difuminaba el detalle del disco)
    const HDR_BLOOM_KNEE = 0.35;      // rodilla suave de la extracción (smoothstep)
    const HDR_BLOOM_STRENGTH = 0.4;   // adición del bloom en el compose (suprimido dentro de la sombra por la alpha; T17.5: 0.55→0.4)
    const HDR_BLOOM_SCALE = 2;        // downsample de bright/blur (resolución media)
    const HDR_BLOOM_SIGMA = 2.2;      // sigma gaussiana del blur (texels de la resolución media)
    const HDR_EXPOSURE = 2.0;         // exposición previa a ACES (ACA(0)=0: la sombra sigue siendo negro puro)

    // --- Efectos de captura (T5.3) ---
    const CAPTURE_FLASH_TICKS = 240; // decaimiento del flash en frames renderizados (2 s a 120 Hz)
    const FLASH_CAP = 10 * CAPTURE_FLASH_TICKS; // tope de ?flash=K (B9): simetría de contrato — captureFlashLevel ya satura el nivel a [0,1]
    const STRETCH_GAIN = 0.5;        // ganancia del warp radial de espaguetización (T5.3b)

    // --- Audio procedural (T5.4) ---
    const AUDIO_DRONE_FREQ = 38;    // Hz del oscilador del drone grave
    const AUDIO_FILTER_HZ = 220;    // cutoff del lowpass del drone
    const AUDIO_DRONE_GAIN = 200;   // escala marea -> gain del drone (clamp [0,1])
    const AUDIO_WARN_TIDAL = 5e-2;  // umbral de marea del beep de warning
    const AUDIO_BEEP_HZ = 880;      // frecuencia del beep de warning
    const AUDIO_BEEP_GAIN = 0.2;    // pico del envelope del beep
    const AUDIO_BEEP_S = 0.12;      // duración del beep en segundos

    // --- Cámara (T3.3a estática; T3.5 inclinada al plano ecuatorial) ---
    const CAM_POS = Object.freeze([26 * M, 0, 5 * M]); // T14.6: r_obs = √701 M ≈ 26.48, elevación 10.89° (disco completo + arcos + asimetría Doppler)
    const CAM_WORLD_UP = Object.freeze([0, 0, 1]); // eje polar (el plano ecuatorial es z=0)

    // --- Cámara dinámica (T4.7) ---
    const CAM_FOLLOW_DIST = 3 * M;   // chase: distancia radial detrás de la nave
    const CAM_DAMP = 4;              // amortiguación exponencial del chase (1/s)
    const CAM_MOVE_SPEED = 2;        // traslación de la cámara libre (unidades/s)
    const CAM_MOUSE_SENS = 0.0025;   // rotación por delta de ratón (rad/px)
    const CAM_KEY_RATE = 600;        // teclas de cámara: px-equivalente/s a deflexión plena (T11.2a)
    const CAM_AIM_PITCH_MAX = 1.55;  // rad: tope de pitch del orbit-aim en modo ship (~88.8°) (T15.8b)
    // Hook &cam=ship (T4.7): dt grande para converger el chase.
    const CAM_PROBE_SETTLE_DT = 10;

    // --- HUD ---
    const HUD_Z_CLAMP = 1e4;        // clamp máximo del redshift (nunca Infinity)
    const HUD_UPDATE_HZ = 20;       // frecuencia de actualización del HUD

    // --- Semilla ---
    const DEFAULT_SEED = 0x414C4F4E; // "ALON" en ASCII; semilla por defecto del sim

    // --- Conversión geométricas ↔ display (CODATA; consumidas por units.js) ---
    const GEO_KM_PER_SOLAR_MASS = 1.4766250385;   // GM_sun/c² en km
    const GEO_S_PER_SOLAR_MASS = 4.925490947e-6;  // GM_sun/c³ en s
    const UAS_PER_RAD = 2.06264806247e11;         // µas por radián (206264.806247″ × 1e6), T15.3
    const KPC_KM = 3.0856775814913673e16;         // km por kpc, T15.3
    const DISK_T_REF_MASS_SUN = 10;               // masa de ancla para T ∝ M^-1/4 (display Eddington), T15.3

    // --- Constantes espectrales CODATA 2018 (cuerpo negro / Planck, T16.1) ---
    const H_PLANCK = 6.62607015e-34;              // J·s
    const C_LIGHT = 2.99792458e8;                 // m/s
    const K_BOLTZ = 1.380649e-23;                 // J/K

    // --- Banda visible y cuadratura Planck-GLSL (T16.2) ---
    const VIS_BAND_MIN_NM = 380;                  // banda visible (frontera azul), cmf CIE
    const VIS_BAND_MAX_NM = 780;                  // banda visible (frontera roja), cmf CIE
    const PLANCK_QUAD_N = 32;                     // intervalos Simpson de la cuadratura GLSL (calibrada: err máx 5.6e-3 vs referencia N=400, T∈[500,30000] K)
    const PLANCK_T_FLOOR = 200;                   // K: piso de T_obs (guard numérico; mismo piso que el planckRGB anterior)
    const PLANCK_X_CLAMP = 80;                    // clamp de hc/λkT: float32-safe (exp(80) < 3.4e38); sin clamp para T ≥ 468 K a 380 nm
    const PLANCK_NORM_FLOOR = 1e-30;              // piso de normalización de hue (anti 0/0; el clamp x garantiza xyz > 0)

    __exports["M"] = M;
    __exports["RS"] = RS;
    __exports["PHOTON_SPHERE"] = PHOTON_SPHERE;
    __exports["ISCO"] = ISCO;
    __exports["B_CRIT"] = B_CRIT;
    __exports["KERR_A_STAR_MAX"] = KERR_A_STAR_MAX;
    __exports["KERR_EQ_TOL"] = KERR_EQ_TOL;
    __exports["KERR_A_STAR"] = KERR_A_STAR;
    __exports["DT_SIM"] = DT_SIM;
    __exports["MAX_TICKS_PER_FRAME"] = MAX_TICKS_PER_FRAME;
    __exports["SHIP_SPAWN_R"] = SHIP_SPAWN_R;
    __exports["FUEL_MAX_KG"] = FUEL_MAX_KG;
    __exports["FUEL_BURN_RATE"] = FUEL_BURN_RATE;
    __exports["THRUST_MAX"] = THRUST_MAX;
    __exports["SHIP_COORD_T_FLOOR"] = SHIP_COORD_T_FLOOR;
    __exports["TIDAL_WARN_R"] = TIDAL_WARN_R;
    __exports["TIDAL_DESTROY_R"] = TIDAL_DESTROY_R;
    __exports["HULL_DAMAGE_RATE"] = HULL_DAMAGE_RATE;
    __exports["ORBIT_PRESETS"] = ORBIT_PRESETS;
    __exports["RENDER_STEPS"] = RENDER_STEPS;
    __exports["RENDER_STEPS_CAP"] = RENDER_STEPS_CAP;
    __exports["PROBE_CAP"] = PROBE_CAP;
    __exports["RENDER_FOCAL"] = RENDER_FOCAL;
    __exports["RENDER_DT_COEFF"] = RENDER_DT_COEFF;
    __exports["RENDER_DT_MIN"] = RENDER_DT_MIN;
    __exports["RENDER_DT_MAX"] = RENDER_DT_MAX;
    __exports["RENDER_ESCAPE_R"] = RENDER_ESCAPE_R;
    __exports["RENDER_DPR_CAP"] = RENDER_DPR_CAP;
    __exports["DISK_INNER_R"] = DISK_INNER_R;
    __exports["DISK_OUTER_R"] = DISK_OUTER_R;
    __exports["DISK_T_PEAK"] = DISK_T_PEAK;
    __exports["DISK_GAIN"] = DISK_GAIN;
    __exports["DISK_H_SCALE"] = DISK_H_SCALE;
    __exports["DISK_KAPPA"] = DISK_KAPPA;
    __exports["DISK_VOL_SAMPLES"] = DISK_VOL_SAMPLES;
    __exports["DISK_TEMP_NODE"] = DISK_TEMP_NODE;
    __exports["DISK_TEMP_W_EDGE"] = DISK_TEMP_W_EDGE;
    __exports["DISK_TEMP_W_MID"] = DISK_TEMP_W_MID;
    __exports["NT_FLUX_SIMPSON_N"] = NT_FLUX_SIMPSON_N;
    __exports["NT_LUT_N"] = NT_LUT_N;
    __exports["CLOUD_FREQ"] = CLOUD_FREQ;
    __exports["CLOUD_WARP"] = CLOUD_WARP;
    __exports["CLOUD_LO"] = CLOUD_LO;
    __exports["CLOUD_HI"] = CLOUD_HI;
    __exports["CLOUD_RHO_FLOOR"] = CLOUD_RHO_FLOOR;
    __exports["CLOUD_EMIT_NORM"] = CLOUD_EMIT_NORM;
    __exports["DISK_ADV_RC"] = DISK_ADV_RC;
    __exports["DISK_ADV_WCAP"] = DISK_ADV_WCAP;
    __exports["HOTSPOT_N"] = HOTSPOT_N;
    __exports["HOTSPOT_AMP"] = HOTSPOT_AMP;
    __exports["HOTSPOT_SIGMA"] = HOTSPOT_SIGMA;
    __exports["HOTSPOT_SEED"] = HOTSPOT_SEED;
    __exports["DOPPLER_SIGMA"] = DOPPLER_SIGMA;
    __exports["DISK_ZMAX"] = DISK_ZMAX;
    __exports["PARTICLE_SCALE"] = PARTICLE_SCALE;
    __exports["PARTICLE_OCC"] = PARTICLE_OCC;
    __exports["PARTICLE_RADIUS"] = PARTICLE_RADIUS;
    __exports["PARTICLE_AMP"] = PARTICLE_AMP;
    __exports["STAR_DENSITY"] = STAR_DENSITY;
    __exports["STAR_VIS_MIN"] = STAR_VIS_MIN;
    __exports["STAR_SIZE_MIN"] = STAR_SIZE_MIN;
    __exports["STAR_SIZE_MAX"] = STAR_SIZE_MAX;
    __exports["STAR_AMP_MIN"] = STAR_AMP_MIN;
    __exports["AA_SUPERSAMPLE_DEFAULT"] = AA_SUPERSAMPLE_DEFAULT;
    __exports["AA_SUPERSAMPLE_MAX"] = AA_SUPERSAMPLE_MAX;
    __exports["QUALITY_PRESETS"] = QUALITY_PRESETS;
    __exports["DISPLAY_MASS_SUN"] = DISPLAY_MASS_SUN;
    __exports["STAR_BG_DENSITY"] = STAR_BG_DENSITY;
    __exports["STAR_BG_GAIN"] = STAR_BG_GAIN;
    __exports["NEBULA_STRENGTH"] = NEBULA_STRENGTH;
    __exports["HDR_BLOOM_THRESHOLD"] = HDR_BLOOM_THRESHOLD;
    __exports["HDR_BLOOM_KNEE"] = HDR_BLOOM_KNEE;
    __exports["HDR_BLOOM_STRENGTH"] = HDR_BLOOM_STRENGTH;
    __exports["HDR_BLOOM_SCALE"] = HDR_BLOOM_SCALE;
    __exports["HDR_BLOOM_SIGMA"] = HDR_BLOOM_SIGMA;
    __exports["HDR_EXPOSURE"] = HDR_EXPOSURE;
    __exports["CAPTURE_FLASH_TICKS"] = CAPTURE_FLASH_TICKS;
    __exports["FLASH_CAP"] = FLASH_CAP;
    __exports["STRETCH_GAIN"] = STRETCH_GAIN;
    __exports["AUDIO_DRONE_FREQ"] = AUDIO_DRONE_FREQ;
    __exports["AUDIO_FILTER_HZ"] = AUDIO_FILTER_HZ;
    __exports["AUDIO_DRONE_GAIN"] = AUDIO_DRONE_GAIN;
    __exports["AUDIO_WARN_TIDAL"] = AUDIO_WARN_TIDAL;
    __exports["AUDIO_BEEP_HZ"] = AUDIO_BEEP_HZ;
    __exports["AUDIO_BEEP_GAIN"] = AUDIO_BEEP_GAIN;
    __exports["AUDIO_BEEP_S"] = AUDIO_BEEP_S;
    __exports["CAM_POS"] = CAM_POS;
    __exports["CAM_WORLD_UP"] = CAM_WORLD_UP;
    __exports["CAM_FOLLOW_DIST"] = CAM_FOLLOW_DIST;
    __exports["CAM_DAMP"] = CAM_DAMP;
    __exports["CAM_MOVE_SPEED"] = CAM_MOVE_SPEED;
    __exports["CAM_MOUSE_SENS"] = CAM_MOUSE_SENS;
    __exports["CAM_KEY_RATE"] = CAM_KEY_RATE;
    __exports["CAM_AIM_PITCH_MAX"] = CAM_AIM_PITCH_MAX;
    __exports["CAM_PROBE_SETTLE_DT"] = CAM_PROBE_SETTLE_DT;
    __exports["HUD_Z_CLAMP"] = HUD_Z_CLAMP;
    __exports["HUD_UPDATE_HZ"] = HUD_UPDATE_HZ;
    __exports["DEFAULT_SEED"] = DEFAULT_SEED;
    __exports["GEO_KM_PER_SOLAR_MASS"] = GEO_KM_PER_SOLAR_MASS;
    __exports["GEO_S_PER_SOLAR_MASS"] = GEO_S_PER_SOLAR_MASS;
    __exports["UAS_PER_RAD"] = UAS_PER_RAD;
    __exports["KPC_KM"] = KPC_KM;
    __exports["DISK_T_REF_MASS_SUN"] = DISK_T_REF_MASS_SUN;
    __exports["H_PLANCK"] = H_PLANCK;
    __exports["C_LIGHT"] = C_LIGHT;
    __exports["K_BOLTZ"] = K_BOLTZ;
    __exports["VIS_BAND_MIN_NM"] = VIS_BAND_MIN_NM;
    __exports["VIS_BAND_MAX_NM"] = VIS_BAND_MAX_NM;
    __exports["PLANCK_QUAD_N"] = PLANCK_QUAD_N;
    __exports["PLANCK_T_FLOOR"] = PLANCK_T_FLOOR;
    __exports["PLANCK_X_CLAMP"] = PLANCK_X_CLAMP;
    __exports["PLANCK_NORM_FLOOR"] = PLANCK_NORM_FLOOR;
  };
  __modules["physics/checks.js"] = function (__req, __exports) {
    "use strict";
    // Aserciones compartidas (B4/T6.2c): módulo PURO (A1), contrato único de validación; formato estándar de mensajes.

    const UINT32_MAX = 0xFFFFFFFF;

    // value es un entero en [0, 2^32−1].
    function assertUint32(value, name) {
      if (!Number.isInteger(value) || value < 0 || value > UINT32_MAX) {
        throw new Error(`${name} debe ser un entero uint32, recibido: ${String(value)}`);
      }
    }

    // M es finita y > 0 (masa geométrica).
    function assertPositiveM(M) {
      if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
        throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
      }
    }

    // value es un número finito.
    function assertFinite(value, name) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`${name} debe ser un número finito, recibido: ${String(value)}`);
      }
    }

    // v es un array de 3 números finitos; orden (name, v) = convención mayoritaria (camera/render).
    function assertVec3(name, v) {
      if (!Array.isArray(v) || v.length !== 3) {
        throw new Error(`${name}: se esperaba vec3, recibido: ${String(v)}`);
      }
      for (let i = 0; i < 3; i += 1) {
        if (!(typeof v[i] === 'number' && Number.isFinite(v[i]))) {
          throw new Error(`${name}: componente ${i} no finito: ${String(v[i])}`);
        }
      }
    }
    __exports["assertUint32"] = assertUint32;
    __exports["assertPositiveM"] = assertPositiveM;
    __exports["assertFinite"] = assertFinite;
    __exports["assertVec3"] = assertVec3;
  };
  __modules["physics/rng.js"] = function (__req, __exports) {
    "use strict";
    // PRNG mulberry32 puro y determinista (A3): estado uint32 explícito; RNG externo prohibido en lógica.

    const {assertUint32} = __req('physics/checks.js');

    // Un paso de mulberry32. Equivalente funcional del generador closure estándar.
    function rngNext(state) {
      assertUint32(state, 'state');
      let a = (state | 0) + 0x6d2b79f5 | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      return { value, state: a >>> 0 };
    }

    // Entero en [0, maxExclusive).
    function randInt(state, maxExclusive) {
      if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new Error(`maxExclusive debe ser entero > 0, recibido: ${String(maxExclusive)}`);
      }
      const { value, state: next } = rngNext(state);
      return { value: Math.floor(value * maxExclusive), state: next };
    }

    // Elemento arbitrario de un array no vacío.
    function pick(state, arr) {
      if (!Array.isArray(arr) || arr.length === 0) {
        throw new Error('pick requiere un array no vacío');
      }
      const { value, state: next } = randInt(state, arr.length);
      return { value: arr[value], state: next };
    }

    // Mezcla final de 32 bits (splitmix32) para derivar streams.
    function mix32(z) {
      z = (z + 0x9e3779b9) >>> 0;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
      return (z ^ (z >>> 16)) >>> 0;
    }

    // Estado inicial aislado por subsistema: uint32 derivado de (semilla global, nombre); streams no colisionantes.
    function streamState(seed, name) {
      assertUint32(seed, 'seed');
      if (typeof name !== 'string' || name.length === 0) {
        throw new Error(`name debe ser string no vacío, recibido: ${String(name)}`);
      }
      let h = 0x811c9dc5; // FNV-1a
      for (let i = 0; i < name.length; i++) {
        h ^= name.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return mix32((seed ^ h) >>> 0);
    }

    // Semilla derivada para reinicios (T4.8): mulberry32 sobre el stream nombrado; misma (seed, purpose) => misma semilla.
    function deriveSeed(seed, purpose) {
      return rngNext(streamState(seed, purpose)).state;
    }

    __exports["rngNext"] = rngNext;
    __exports["randInt"] = randInt;
    __exports["pick"] = pick;
    __exports["streamState"] = streamState;
    __exports["deriveSeed"] = deriveSeed;
  };
  __modules["physics/state.js"] = function (__req, __exports) {
    "use strict";
    // Estado del simulador como dato puro (T1.9) — capa pura (A1); createState/transition devuelven objetos congelados; comando inaplicable = no-op.
    const {streamState} = __req('physics/rng.js');
    const {assertUint32} = __req('physics/checks.js');

    const PHASE_BOOT = 'boot';
    const PHASE_FLYING = 'flying';
    const PHASE_CAPTURED = 'captured';
    const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED]);

    // Predicado de fase conocida (B1/T6.2a): fuente única de verdad; el Set nunca se exporta (inmutabilidad real).
    function isKnownPhase(phase) {
      return PHASES.has(phase);
    }

    // Máquina de estados: boot --start--> flying --capture--> captured; capture lo dispara la física (T2.3), nunca la entrada.
    const TRANSITIONS = new Map([
      ['start', { from: PHASE_BOOT, to: PHASE_FLYING }],
      ['capture', { from: PHASE_FLYING, to: PHASE_CAPTURED }],
    ]);

    // Vector de nave: 6 números finitos [x, y, z, vx, vy, vz] (la forma que consume propagateShip).
    function assertShip(ship) {
      if (!Array.isArray(ship) || ship.length !== 6) {
        throw new Error(`ship debe ser un array de 6 números, recibido: ${String(ship)}`);
      }
      for (let i = 0; i < 6; i++) {
        if (typeof ship[i] !== 'number' || !Number.isFinite(ship[i])) {
          throw new Error(`ship[${i}] debe ser un número finito, recibido: ${String(ship[i])}`);
        }
      }
    }

    // Validación completa del estado (la usan transition y canonicalState); claves extra de futuras fases admitidas.
    function assertState(state) {
      if (state === null || typeof state !== 'object' || Array.isArray(state)) {
        throw new Error(`state debe ser un objeto, recibido: ${String(state)}`);
      }
      assertUint32(state.seed, 'seed');
      assertUint32(state.rngState, 'rngState');
      if (!Number.isInteger(state.tick) || state.tick < 0) {
        throw new Error(`tick debe ser un entero >= 0, recibido: ${String(state.tick)}`);
      }
      if (typeof state.simTime !== 'number' || !Number.isFinite(state.simTime) || state.simTime < 0) {
        throw new Error(`simTime debe ser finito y >= 0, recibido: ${String(state.simTime)}`);
      }
      if (!PHASES.has(state.phase)) {
        throw new Error(`phase desconocida: ${String(state.phase)} (válidas: boot, flying, captured)`);
      }
      assertShip(state.ship);
    }

    // Estado inicial en fase boot; rngState derivado de la semilla vía streamState (A3); ship se copia.
    function createState(seed, ship) {
      assertUint32(seed, 'seed');
      assertShip(ship);
      return Object.freeze({
        seed,
        rngState: streamState(seed, 'sim'),
        tick: 0,
        simTime: 0,
        phase: PHASE_BOOT,
        ship: Object.freeze(ship.slice()),
      });
    }

    // Transición de fase pura: comando inexistente o inaplicable => no-op (identidad estricta del objeto).
    function transition(state, command) {
      assertState(state);
      const t = TRANSITIONS.get(command);
      if (t === undefined || state.phase !== t.from) return state;
      return Object.freeze({ ...state, phase: t.to });
    }

    // Serialización canónica recursiva: claves ordenadas, números exactos, -0 -> 0; NaN/Infinity y no serializables abortan.
    function canonicalize(value, path) {
      if (value === null || typeof value === 'boolean' || typeof value === 'string') {
        return JSON.stringify(value);
      }
      if (typeof value === 'number') {
        if (Number.isNaN(value)) throw new Error(`NaN en ${path}`);
        if (!Number.isFinite(value)) throw new Error(`Infinity en ${path}`);
        return JSON.stringify(Object.is(value, -0) ? 0 : value);
      }
      if (Array.isArray(value)) {
        return `[${value.map((v, i) => canonicalize(v, `${path}[${i}]`)).join(',')}]`;
      }
      if (typeof value === 'object') {
        const keys = Object.keys(value).sort();
        return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k], `${path}.${k}`)}`).join(',')}}`;
      }
      throw new Error(`tipo no serializable (${typeof value}) en ${path}`);
    }

    // String canónico del estado completo: valida la forma antes de serializar (estado corrupto aborta).
    function canonicalState(state) {
      assertState(state);
      return canonicalize(state, '$');
    }
    __exports["PHASE_BOOT"] = PHASE_BOOT;
    __exports["PHASE_FLYING"] = PHASE_FLYING;
    __exports["PHASE_CAPTURED"] = PHASE_CAPTURED;
    __exports["isKnownPhase"] = isKnownPhase;
    __exports["createState"] = createState;
    __exports["transition"] = transition;
    __exports["canonicalState"] = canonicalState;
  };
  __modules["physics/integrator.js"] = function (__req, __exports) {
    "use strict";
    // Integrador RK4 de paso fijo (capa pura A1); validación fail-fast.

    function assertFiniteArray(arr, name) {
      if (!Array.isArray(arr)) throw new Error(`${name} debe ser un array`);
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          throw new Error(`${name}[${i}] no es finito: ${String(v)}`);
        }
      }
    }

    // Un paso RK4: y' = y + dt/6 (k1 + 2k2 + 2k3 + k4). Devuelve array nuevo; no muta la entrada.
    function step(state, dt, deriv) {
      if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) {
        throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      assertFiniteArray(state, 'state');
      if (typeof deriv !== 'function') throw new Error('deriv debe ser una función');

      const n = state.length;
      const k1 = deriv(state);
      assertFiniteArray(k1, 'k1');
      const y2 = new Array(n);
      const half = dt / 2;
      for (let i = 0; i < n; i++) y2[i] = state[i] + half * k1[i];
      const k2 = deriv(y2);
      assertFiniteArray(k2, 'k2');
      for (let i = 0; i < n; i++) y2[i] = state[i] + half * k2[i];
      const k3 = deriv(y2);
      assertFiniteArray(k3, 'k3');
      const y4 = new Array(n);
      for (let i = 0; i < n; i++) y4[i] = state[i] + dt * k3[i];
      const k4 = deriv(y4);
      assertFiniteArray(k4, 'k4');

      const out = new Array(n);
      for (let i = 0; i < n; i++) {
        out[i] = state[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      }
      assertFiniteArray(out, 'resultado');
      return out;
    }

    // Integrate n pasos encadenados; devuelve el estado final (entrada inmutable).
    function integrate(state, nSteps, dt, deriv) {
      if (!Number.isInteger(nSteps) || nSteps < 0) {
        throw new Error(`nSteps debe ser entero >= 0, recibido: ${String(nSteps)}`);
      }
      let y = state.slice();
      for (let i = 0; i < nSteps; i++) y = step(y, dt, deriv);
      return y;
    }

    __exports["step"] = step;
    __exports["integrate"] = integrate;
  };
  __modules["physics/kerr.js"] = function (__req, __exports) {
    "use strict";
    // Núcleo analítico Kerr (Boyer–Lindquist, plano ecuatorial) — capa pura (A1), unidades geométricas G=c=1.
    // Spin adimensional a* ∈ [0, KERR_A_STAR_MAX]; a = a*·M. a* = 0 reduce bit-idéntico a
    // Schwarzschild: r_h = 2M, r_ph = 3M (±tolerancia fp de cos), ISCO = 6M, ω = 0.
    const {assertPositiveM} = __req('physics/checks.js');
    const {KERR_A_STAR_MAX, NT_FLUX_SIMPSON_N} = __req('physics/config.js');

    // Valida a* en su dominio [0, KERR_A_STAR_MAX]; lanza si no es finito o excede el tope.
    function assertAStar(aStar) {
      if (!(typeof aStar === 'number' && Number.isFinite(aStar) && aStar >= 0 && aStar <= KERR_A_STAR_MAX)) {
        throw new Error(`a* debe ser finito en [0, ${KERR_A_STAR_MAX}], recibido: ${String(aStar)}`);
      }
    }

    // a = a*·M (radio de giro geométrico); valida dominio de a* y M.
    function aOf(aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      return aStar * M;
    }

    // Horizonte exterior (BL): r_h = M + sqrt(M² − a²). a*=0 ⇒ 2M exacto.
    function horizonR(aStar, M) {
      const a = aOf(aStar, M);
      return M + Math.sqrt(M * M - a * a);
    }

    // Esfera de fotones ecuatorial prograda (co-rotante): r = 2M{1 + cos[(2/3)arccos(−a*)]}.
    // a*=0 ⇒ 3M (±1e-15 por fp de cos); a*→1 ⇒ M. Decrece monótonamente con el spin.
    function photonSphereRPro(aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      return 2 * M * (1 + Math.cos((2 / 3) * Math.acos(-aStar)));
    }

    // Esfera de fotones ecuatorial retrógrada: r = 2M{1 + cos[(2/3)arccos(+a*)]}.
    // a*=0 ⇒ 3M; a*→1 ⇒ 4M. Crece monótonamente con el spin.
    function photonSphereRRetro(aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      return 2 * M * (1 + Math.cos((2 / 3) * Math.acos(aStar)));
    }

    // ISCO progrado (Bardeen 1972): a*=0 ⇒ 6M exacto; a*→1 ⇒ M. Decrece con el spin.
    function iscoPro(aStar, M) {
      const { z1, z2 } = bardeenZ(aStar, M);
      return M * (3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2)));
    }

    // ISCO retrógrado (Bardeen 1972): a*=0 ⇒ 6M exacto; a*→1 ⇒ 9M. Crece con el spin.
    function iscoRetro(aStar, M) {
      const { z1, z2 } = bardeenZ(aStar, M);
      return M * (3 + z2 + Math.sqrt((3 - z1) * (3 + z1 + 2 * z2)));
    }

    // Coeficientes de Bardeen: Z1 = 1 + (1−a*²)^{1/3}[(1+a*)^{1/3}+(1−a*)^{1/3}],
    // Z2 = sqrt(Z1² + 3a*²). Privado; ancla interna de iscoPro/iscoRetro.
    function bardeenZ(aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      const s2 = aStar * aStar;
      const z1 = 1 + Math.cbrt(1 - s2) * (Math.cbrt(1 + aStar) + Math.cbrt(1 - aStar));
      const z2 = Math.sqrt(z1 * z1 + 3 * s2);
      return { z1, z2 };
    }

    // Ergosfera (límite estático): r_E = M + sqrt(M² − a²cos²θ). En el ecuador (cosθ=0)
    // vale 2M para todo spin (la forma 3D no se visualiza; límite etiquetado, D1).
    function ergosphereR(aStar, M, cosTheta) {
      const a = aOf(aStar, M);
      if (!(typeof cosTheta === 'number' && Number.isFinite(cosTheta) && cosTheta >= -1 && cosTheta <= 1)) {
        throw new Error(`cosTheta debe ser finito en [-1, 1], recibido: ${String(cosTheta)}`);
      }
      return M + Math.sqrt(M * M - a * a * cosTheta * cosTheta);
    }

    // Velocidad de arrastre de marcos en el ecuador: ω = 2Ma / (r³ + a²r + 2Ma²).
    // a*=0 ⇒ 0 exacto; decrece estrictamente con r (denominador creciente).
    function frameDragOmega(r, aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
      }
      const a = aStar * M;
      return 2 * M * a / (r * r * r + a * a * r + 2 * M * a * a);
    }

    // --- Disco de acreción: cinemática de órbitas circulares ecuatoriales (T21.1a) ---

    // Ω kepleriana de Kerr (prograda, ecuador): Ω = √M/(r^{3/2} + a√M), a = a*·M.
    // a*=0 ⇒ √M/r^{3/2} exacto (Schwarzschild); estrictamente decreciente en r.
    function diskOmegaKerr(r, aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
      }
      const a = aStar * M;
      return Math.sqrt(M) / (r * Math.sqrt(r) + a * Math.sqrt(M));
    }

    // Factor radial D(x, a*) = x^{3/2} − 3x^{1/2} + 2a* bajo la raíz de u^t y g
    // (x = r/M adimensional). Compartido para que u^t y g sean bit-coherentes.
    function diskRadialFactor(x, aStar) {
      const xh = Math.sqrt(x);
      return x * xh - 3 * xh + 2 * aStar;
    }

    // u^t = dt/dτ de la órbita circular ecuatorial prograda de Kerr. Con x = r/M y
    // D = diskRadialFactor: u^t = (x^{3/2}+a*)/(x^{3/4}·√D) — adimensional.
    // Dominio: D > 0 (fuera del radio donde la raíz se anula; en el anillo del disco
    // siempre se cumple). a*=0 ⇒ √(r/(r−3M)) (Schwarzschild, ±fp). Diverge hacia
    // adelante al disminuir r hasta D→0.
    function diskUtauKerr(r, aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
      }
      const x = r / M;
      const D = diskRadialFactor(x, aStar);
      if (!(D > 0)) {
        throw new Error(`diskUtauKerr: D ≤ 0 en r=${String(r)} (a*=${String(aStar)}) — órbita circular sin interpretación`);
      }
      const xh = Math.sqrt(x);
      return (x * xh + aStar) / (xh * Math.sqrt(xh) * Math.sqrt(D));
    }

    // Factor relativista completo del emisor (Doppler + gravitatorio) hacia un
    // observador estático en el infinito: g = 1/(u^t·(1 − Ω·b)), b el parámetro de
    // impacto del fotón (longitud). Forma cerrada: g = x^{3/4}·√D/(x^{3/2}+a*−b/M).
    // a*=0 ⇒ √(1−3M/r)/(1−Ω_Schw·b) — la cerrada de diskEmit (±fp). Dominio: D > 0;
    // el denominador x^{3/2}+a*−b/M puede anularse o volverse negativo (polo / lado
    // recesivo): la función devuelve el ratio crudo sin clamp — el shader clampea.
    function diskGFactorKerr(r, aStar, M, b) {
      assertAStar(aStar);
      assertPositiveM(M);
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
      }
      if (!(typeof b === 'number' && Number.isFinite(b))) {
        throw new Error(`b debe ser finito, recibido: ${String(b)}`);
      }
      const x = r / M;
      const D = diskRadialFactor(x, aStar);
      if (!(D > 0)) {
        throw new Error(`diskGFactorKerr: D ≤ 0 en r=${String(r)} (a*=${String(aStar)}) — órbita circular sin interpretación`);
      }
      const xh = Math.sqrt(x);
      return (xh * Math.sqrt(xh) * Math.sqrt(D)) / (x * xh + aStar - b / M);
    }

    // --- NT/Page–Thorne: perfil radial de flujo del disco (T21.1c-i) ---

    // K(x) = Ẽ − Ω·Λ de la órbita circular ecuatorial prograda (adimensional, M=1):
    // Ẽ = 𝒢/√𝒞, Ω = 1/(x^{3/2}+a*), Λ = √x·𝔉/√𝒞, con 𝒞 = D/x^{3/2} (D =
    // diskRadialFactor — bit-coherente con u^t/g), 𝒢 = 1−2/x+a*x^{−3/2} y
    // 𝔉 = 1−2a*x^{−3/2}+a*²x^{−2} (NT Les Houches 1973 §5.4). Privado.
    function ntK(x, aStar) {
      const xh = Math.sqrt(x);
      const C = diskRadialFactor(x, aStar) / (x * xh);
      const Fc = 1 - 2 * aStar / (x * xh) + (aStar * aStar) / (x * x);
      const G = 1 - 2 / x + aStar / (x * xh);
      const cS = Math.sqrt(C);
      return G / cS - (xh * Fc / cS) / (x * xh + aStar);
    }

    // dΛ/dx exacto de Λ = √x·𝔉/√𝒞: Λ′ = 𝔉/(2√x√𝒞) + √x·𝔉′/√𝒞 − √x·𝔉𝒞′/(2𝒞^{3/2}),
    // con 𝔉′ = 3a*x^{−5/2}−2a*²x^{−3} y 𝒞′ = 3x^{−2}−3a*x^{−5/2}. Privado.
    function ntDLambda(x, aStar) {
      const xh = Math.sqrt(x);
      const x2 = x * x;
      const x52 = x2 * xh;
      const C = diskRadialFactor(x, aStar) / (x * xh);
      const Fc = 1 - 2 * aStar / (x * xh) + (aStar * aStar) / x2;
      const FcP = 3 * aStar / x52 - 2 * (aStar * aStar) / (x2 * x);
      const CP = 3 / x2 - 3 * aStar / x52;
      const cS = Math.sqrt(C);
      return Fc / (2 * xh * cS) + (xh * FcP) / cS - (xh * Fc * CP) / (2 * C * cS);
    }

    // Flujo radial NT/Page–Thorne (Ṁ₀=1, unidades geométricas G=c=1):
    // F(r) = −(1/(4πr))·(dΩ/dr)·I(r)/K(r)² con I(r) = ∫_{r_ms}^{r} K(u)·(dΛ/du) du
    // y K/Λ de ntK/ntDLambda (adimensional M=1; escala general F ~ 1/M²). Simpson
    // compuesto con NT_FLUX_SIMPSON_N intervalos fijos en x′ = r′/M (determinista;
    // convergencia ≤3.3e-9 rel en el anillo x∈[6,24] vs scipy — T21.1c-i). Equivale
    // a la forma P&T 1974 / NT 5.6.14 F = (3Ṁ₀/8πr²)(M/r)·𝒬/(√𝒞ℬ); 𝒬 sin forma
    // cerrada (cuadratura). F(r_ms) = 0 exacto (zero-torque); asintótico 3/(8πx³)
    // por cara (Newtoniano). Dominio: r ≥ r_ms(a*) — dentro del ISCO hay plunging
    // (sin disco NT): lanza. Devuelve el flujo crudo sin normalizar (Ṁ₀=1).
    function ntFluxKerr(r, aStar, M) {
      assertAStar(aStar);
      assertPositiveM(M);
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
      }
      const x = r / M;
      const xMs = iscoPro(aStar, M) / M;
      if (x < xMs) {
        throw new Error(`ntFluxKerr: r=${String(r)} < ISCO (a*=${String(aStar)}) — región de plunging sin disco NT`);
      }
      const K = ntK(x, aStar);
      if (!(K > 0)) {
        throw new Error(`ntFluxKerr: K ≤ 0 en x=${String(x)} (a*=${String(aStar)}) — órbita circular sin interpretación`);
      }
      const N = NT_FLUX_SIMPSON_N;
      const h = (x - xMs) / N;
      let acc = ntK(xMs, aStar) * ntDLambda(xMs, aStar);
      for (let i = 1; i < N; i++) {
        const xi = xMs + i * h;
        acc += ((i & 1) === 1 ? 4 : 2) * ntK(xi, aStar) * ntDLambda(xi, aStar);
      }
      acc += ntK(x, aStar) * ntDLambda(x, aStar);
      const I = (h / 3) * acc;
      const xh = Math.sqrt(x);
      const omInv = x * xh + aStar;              // Ω_dim^{-1} = x^{3/2}+a*
      const dOmdx = -1.5 * xh / (omInv * omInv); // dΩ/dx de Ω = 1/(x^{3/2}+a*)
      const F = -(dOmdx * I) / (4 * Math.PI * x * K * K) / (M * M);
      return F === 0 ? 0 : F; // zero-torque en ISCO: +0 canónico (I = −0 allí)
    }


    __exports["aOf"] = aOf;
    __exports["horizonR"] = horizonR;
    __exports["photonSphereRPro"] = photonSphereRPro;
    __exports["photonSphereRRetro"] = photonSphereRRetro;
    __exports["iscoPro"] = iscoPro;
    __exports["iscoRetro"] = iscoRetro;
    __exports["ergosphereR"] = ergosphereR;
    __exports["frameDragOmega"] = frameDragOmega;
    __exports["diskOmegaKerr"] = diskOmegaKerr;
    __exports["diskUtauKerr"] = diskUtauKerr;
    __exports["diskGFactorKerr"] = diskGFactorKerr;
    __exports["ntFluxKerr"] = ntFluxKerr;
  };
  __modules["physics/vec.js"] = function (__req, __exports) {
    "use strict";
    // Álgebra vectorial 3D (B5/T6.2d): módulo PURO (A1), fuente única de verdad; vNorm fail-fast, vNormOrZero guarda a [0,0,0].
    function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
    function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
    function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function vCross(a, b) {
      return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ];
    }
    function vLen(a) { return Math.sqrt(vDot(a, a)); }

    // Normalización con fail-fast: lanza si la norma no es finita o es cero (contrato de la cabecera).
    function vNorm(a) {
      const l = vLen(a);
      if (!Number.isFinite(l)) throw new Error('vNorm: norma no finita');
      if (!(l > 0)) throw new Error('vNorm sobre vector nulo');
      return [a[0] / l, a[1] / l, a[2] / l];
    }

    // Normalización con guarda de cero: vector nulo → [0,0,0] (sin NaN, sin throw).
    function vNormOrZero(a) {
      const l = vLen(a);
      if (!(l > 0)) return [0, 0, 0];
      return [a[0] / l, a[1] / l, a[2] / l];
    }
    __exports["vSub"] = vSub;
    __exports["vAdd"] = vAdd;
    __exports["vScale"] = vScale;
    __exports["vDot"] = vDot;
    __exports["vCross"] = vCross;
    __exports["vLen"] = vLen;
    __exports["vNorm"] = vNorm;
    __exports["vNormOrZero"] = vNormOrZero;
  };
  __modules["physics/gravity.js"] = function (__req, __exports) {
    "use strict";
    // Campo gravitatorio y geodésicas (fotones y nave) en Schwarzschild — capa pura (A1), unidades geométricas G=c=1.
    const {step} = __req('physics/integrator.js');
    const {assertVec3, assertPositiveM} = __req('physics/checks.js');
    const {SHIP_COORD_T_FLOOR, KERR_EQ_TOL} = __req('physics/config.js');
    const {aOf, horizonR: kerrHorizonR} = __req('physics/kerr.js');
    const {vDot, vCross, vLen, vNorm} = __req('physics/vec.js');


    // --- Geodésica de fotones (null, exacta en Schwarzschild) ---
    function photonAccel(r, dir, M) {
      assertVec3('r', r);
      assertVec3('dir', dir);
      assertPositiveM(M);
      const r2 = vDot(r, r);
      if (r2 === 0) throw new Error('photonAccel: r = 0 (singularidad, fuera del dominio)');
      const b2 = vDot(vCross(r, dir), vCross(r, dir));
      const r5 = r2 * r2 * Math.sqrt(r2);
      const k = (-3 * M * b2) / r5;
      return [r[0] * k, r[1] * k, r[2] * k];
    }

    // b² congelado: misma fórmula sin recalcular el cross (la integración lo fija una sola vez).
    function photonAccelB2(r, b2, M) {
      assertVec3('r', r);
      assertPositiveM(M);
      const r2 = vDot(r, r);
      if (r2 === 0) throw new Error('photonAccelB2: r = 0 (singularidad, fuera del dominio)');
      const r5 = r2 * r2 * Math.sqrt(r2);
      const k = (-3 * M * b2) / r5;
      return [r[0] * k, r[1] * k, r[2] * k];
    }

    // --- Traza de un rayo fotón (captura / escape / maxSteps) ---
    function tracePhotonRay(state0, dir, M, opts = {}) {
      assertVec3('state0', state0);
      assertVec3('dir', dir);
      assertPositiveM(M);
      const {
        dt = 0.01,
        maxSteps = 200000,
        horizonR = 2 * M,
        escapeR = null,
        recordSamples = false,
      } = opts;
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
        throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      if (!Number.isInteger(maxSteps) || maxSteps <= 0) {
        throw new Error(`maxSteps debe ser entero > 0, recibido: ${String(maxSteps)}`);
      }
      if (!(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
        throw new Error(`horizonR debe ser finito y > 0, recibido: ${String(horizonR)}`);
      }
      const d0 = vNorm(dir);
      const r0Len = vLen(state0);
      if (r0Len === 0) throw new Error('tracePhotonRay: state0 = 0');
      if (r0Len <= horizonR) throw new Error('tracePhotonRay: el rayo inicia dentro del horizonte');
      const rEsc = escapeR === null ? 20 * r0Len : escapeR;
      if (!(typeof rEsc === 'number' && Number.isFinite(rEsc) && rEsc > r0Len)) {
        throw new Error(`escapeR debe ser finito y > |state0|, recibido: ${String(escapeR)}`);
      }
      const b2 = vDot(vCross(state0, d0), vCross(state0, d0));
      const deriv = (s) => {
        const a = photonAccelB2([s[0], s[1], s[2]], b2, M);
        return [s[3], s[4], s[5], a[0], a[1], a[2]];
      };
      let s = [state0[0], state0[1], state0[2], d0[0], d0[1], d0[2]];
      let minR = r0Len;
      let steps = 0;
      let captured = false;
      let escaped = false;
      const samples = recordSamples ? [] : null;
      while (steps < maxSteps) {
        s = step(s, dt, deriv);
        steps++;
        const rl = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
        if (rl < minR) minR = rl;
        if (recordSamples) samples.push([s[0], s[1], s[2]]);
        if (rl <= horizonR) { captured = true; break; }
        const vRad = (s[3] * s[0] + s[4] * s[1] + s[5] * s[2]) / rl;
        if (rl > rEsc && vRad > 0) { escaped = true; break; }
      }
      return { captured, escaped, minR, steps, samples: samples === null ? [] : samples };
    }

    // --- Kerr ecuatorial (T20.2): geodésica nula exacta con arrastre de marcos ---

    // Geodésica nula ecuatorial exacta en Kerr (BL, E=1, Carter Q=0). Sistema de
    // primer orden en (r, φ, ṙ) con constantes congeladas λ = L/E y C = ṙ² − R̃/r⁴:
    //   Δ = r² − 2Mr + a²,  P = r² + a² − aλ,  R̃ = P² − Δ(λ−a)²
    //   φ̇ = [λ + (2M/r)(a−λ)]/Δ,  r̈ = R̃'/(2r⁴) − 2R̃/r⁵,  R̃' = 4rP − 2(r−M)(λ−a)²
    // a* = 0: Δ = r², P = r², R̃ = r⁴ − λ²r², φ̇ = λ/r², r̈ = λ²/r³ − 3Mλ²/r⁴ —
    // geodésica de Schwarzschild; la rama canónica se traza con tracePhotonRay
    // (tracePhotonRayKerr delega bit-idénticamente cuando a* = 0).
    // Fuera del plano ecuatorial: aproximación etiquetada D1 — tracePhotonRayKerr
    // exige entrada ecuatorial (|z|, |v_z| ≤ KERR_EQ_TOL·max(1,|r0|)); el render 3D
    // usa la rama Schwarzschild + uSpin (T20.3), no esta función.
    function photonStateKerr(r, phi, rdot, lam, aStar, M) {
      const a = aOf(aStar, M); // valida a* ∈ [0, KERR_A_STAR_MAX] y M > 0
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
      }
      if (!(typeof phi === 'number' && Number.isFinite(phi))) {
        throw new Error(`phi debe ser finito, recibido: ${String(phi)}`);
      }
      if (!(typeof rdot === 'number' && Number.isFinite(rdot))) {
        throw new Error(`rdot debe ser finito, recibido: ${String(rdot)}`);
      }
      if (!(typeof lam === 'number' && Number.isFinite(lam))) {
        throw new Error(`lambda debe ser finito, recibido: ${String(lam)}`);
      }
      const r2 = r * r;
      const delta = r2 - 2 * M * r + a * a;
      if (delta <= 0) throw new Error(`photonStateKerr: Δ ≤ 0 en r=${r} (dentro del horizonte)`);
      const lamA = lam - a;
      const P = r2 + a * a - a * lam;
      const R3 = P * P - delta * lamA * lamA;
      const Rp = 4 * r * P - 2 * (r - M) * lamA * lamA;
      const r4 = r2 * r2;
      // φ̇ = [λ + (2M/r)(a−λ)]/Δ (solución algebraica del par Killing (E, L)).
      const phid = (lam - (2 * M * lamA) / r) / delta;
      // r̈ = R̃'/(2r⁴) − 2R̃/r⁵ (derivada de la primera integral ṙ² = R̃/r⁴).
      const rdd = Rp / (2 * r4) - (2 * R3) / (r4 * r);
      return [rdot, phid, rdd];
    }

    // Traza de un rayo fotón en Kerr ecuatorial (T20.2). Contrato:
    // - a* = 0 ⇒ delegación bit-idéntica en tracePhotonRay (rama Schwarzschild).
    // - a* > 0 ⇒ RK4 de paso fijo sobre (r, φ, ṙ) con λ y la condición nula
    //   v0² = R̃(r0)/r0⁴ exactos en el inicio (C = ṙ² − R̃/r⁴ conservado por la
    //   dinámica; verificado en tests). Captura: r ≤ r_h(a*); escape: r > escapeR
    //   con ṙ > 0. Entrada: state0/dir en el plano ecuatorial (|z|,|v_z| ≤ tolerancia).
    function tracePhotonRayKerr(state0, dir, M, aStar, opts = {}) {
      assertVec3('state0', state0);
      assertVec3('dir', dir);
      aOf(aStar, M); // valida dominio de a* y M
      const {
        dt = 0.01,
        maxSteps = 200000,
        horizonR = null,
        escapeR = null,
        recordSamples = false,
      } = opts;
      const hR = horizonR === null ? kerrHorizonR(aStar, M) : horizonR;
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
        throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      if (!Number.isInteger(maxSteps) || maxSteps <= 0) {
        throw new Error(`maxSteps debe ser entero > 0, recibido: ${String(maxSteps)}`);
      }
      if (!(typeof hR === 'number' && Number.isFinite(hR) && hR > 0)) {
        throw new Error(`horizonR debe ser finito y > 0, recibido: ${String(hR)}`);
      }
      if (aStar === 0) {
        return tracePhotonRay(state0, dir, M, { ...opts, horizonR: hR });
      }
      // Entrada ecuatorial (D1): z y v_z deben ser ≤ tolerancia.
      const eqTol = KERR_EQ_TOL * Math.max(1, vLen(state0));
      if (Math.abs(state0[2]) > eqTol || Math.abs(dir[2]) > eqTol) {
        throw new Error('tracePhotonRayKerr: entrada fuera del plano ecuatorial (D1: usar rama Schwarzschild + uSpin)');
      }
      const d0 = vNorm([dir[0], dir[1], 0]);
      const r0 = Math.sqrt(state0[0] * state0[0] + state0[1] * state0[1]);
      if (r0 === 0) throw new Error('tracePhotonRayKerr: state0 = 0');
      if (r0 <= hR) throw new Error('tracePhotonRayKerr: el rayo inicia dentro del horizonte');
      const rEsc = escapeR === null ? 20 * r0 : escapeR;
      if (!(typeof rEsc === 'number' && Number.isFinite(rEsc) && rEsc > r0)) {
        throw new Error(`escapeR debe ser finito y > |state0|, recibido: ${String(escapeR)}`);
      }
      const a = aOf(aStar, M);
      const lam = state0[0] * d0[1] - state0[1] * d0[0]; // λ = (r×d̂)·ẑ (E = 1)
      // Condición nula exacta en el inicio: ṙ0² = R̃(r0)/r0⁴; el signo lo fija la
      // proyección radial de la dirección (entrante/saliente).
      const delta0 = r0 * r0 - 2 * M * r0 + a * a;
      const lamA0 = lam - a;
      const P0 = r0 * r0 + a * a - a * lam;
      const R30 = P0 * P0 - delta0 * lamA0 * lamA0;
      if (R30 < 0) {
        throw new Error(`tracePhotonRayKerr: R̃(r0) < 0 — el rayo con λ=${lam} no alcanza r0=${r0} (dominio)`);
      }
      const radial = state0[0] * d0[0] + state0[1] * d0[1];
      if (radial === 0) {
        throw new Error('tracePhotonRayKerr: dirección puramente tangencial — sin geodésica nula en r0 (dominio)');
      }
      const v0 = Math.sign(radial) * Math.sqrt(R30) / (r0 * r0);
      const phi0 = Math.atan2(state0[1], state0[0]);
      const deriv = (s) => {
        // Etapa RK4 dentro del horizonte (Δ ≤ 0): el desenlace (captura) ya está
        // decidido; campo acotado para no contaminar el paso final con 1/Δ → ∞.
        const rr = s[0];
        if (rr * rr - 2 * M * rr + a * a <= 0) return [s[2], 0, 0];
        return photonStateKerr(rr, s[1], s[2], lam, aStar, M);
      };
      let s = [r0, phi0, v0];
      let minR = r0;
      let steps = 0;
      let captured = false;
      let escaped = false;
      const samples = recordSamples ? [] : null;
      while (steps < maxSteps) {
        s = step(s, dt, deriv);
        steps++;
        const [r, phi, rdot] = s;
        if (r < minR) minR = r;
        if (recordSamples) samples.push([r * Math.cos(phi), r * Math.sin(phi), 0]);
        if (r <= hR) { captured = true; break; }
        if (r > rEsc && rdot > 0) { escaped = true; break; }
      }
      return { captured, escaped, minR, steps, samples: samples === null ? [] : samples };
    }

    // --- Deflexión total de un rayo (régimen débil) ---
    function deflectAngle(r0, dir, M, opts = {}) {
      assertVec3('r0', r0);
      assertVec3('dir', dir);
      const d0 = vNorm(dir);
      const r0Len = vLen(r0);
      if (r0Len === 0) throw new Error('deflectAngle: r0 = 0');
      const b2 = vDot(vCross(r0, d0), vCross(r0, d0));
      const b = Math.sqrt(b2);
      const { dt = b / 16, maxSteps = 400000, escapeK = 8 } = opts;
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
        throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      // Derivada del sistema de 1er orden [r, v] -> [v, a(r; b2 congelado)].
      const deriv = (s) => {
        const a = photonAccelB2([s[0], s[1], s[2]], b2, M);
        return [s[3], s[4], s[5], a[0], a[1], a[2]];
      };
      let s = [r0[0], r0[1], r0[2], d0[0], d0[1], d0[2]];
      const rEscape = escapeK * r0Len;
      let steps = 0;
      while (steps < maxSteps) {
        s = step(s, dt, deriv);
        steps++;
        const rl = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
        if (rl < 1e-9) throw new Error('deflectAngle: el rayo cayó al centro (b < b_crit, fuera del régimen débil)');
        if (rl > rEscape) break; // escapó: deflexión prácticamente completa
      }
      const vEnd = vNorm([s[3], s[4], s[5]]);
      // Ángulo entre d0 y vEnd (deflexión total del rayo).
      const cosA = Math.max(-1, Math.min(1, vDot(d0, vEnd)));
      return Math.acos(cosA);
    }

    // --- Geodésica temporal de la nave (ecuación exacta, plano ecuatorial) ---
    function shipAccel(r, v, L, M) {
      assertVec3('r', r);
      assertVec3('v', v);
      assertPositiveM(M);
      if (!(typeof L === 'number' && Number.isFinite(L))) {
        throw new Error(`L debe ser finito, recibido: ${String(L)}`);
      }
      const r2 = vDot(r, r);
      if (r2 === 0) throw new Error('shipAccel: r = 0 (singularidad, fuera del dominio)');
      const rLen = Math.sqrt(r2);
      // Forma 3M(L/r²)² (equivalente a 3ML²/r⁴): evita desborde de L² en r extremos (T14.7).
      const w2 = (L / r2) * (L / r2);
      const aRad = -(M / r2 + 3 * M * w2);
      const k = aRad / rLen;
      return [r[0] * k, r[1] * k, r[2] * k];
    }

    // Momento angular específico L = |r⃗×v⃗| recalculado del estado (conservado sin empuje).
    // Hipotenusa escalada por el componente máximo: idéntica a vLen(c), sin desborde en r·v
    // extremos (T14.7: empuje sostenido puede llevar r·v más allá de 1e308).
    function shipAngMom(r, v) {
      assertVec3('r', r);
      assertVec3('v', v);
      const c = vCross(r, v);
      const m = Math.max(Math.abs(c[0]), Math.abs(c[1]), Math.abs(c[2]));
      if (m === 0) return 0;
      return m * Math.sqrt((c[0] / m) * (c[0] / m) + (c[1] / m) * (c[1] / m) + (c[2] / m) * (c[2] / m));
    }

    // Energía específica Ẽ (constante del movimiento sin empuje; forma radial).
    function shipEnergy(r, v, L, M) {
      assertVec3('r', r);
      assertVec3('v', v);
      assertPositiveM(M);
      const r2 = vDot(r, r);
      if (r2 === 0) throw new Error('shipEnergy: r = 0 (singularidad, fuera del dominio)');
      const rLen = Math.sqrt(r2);
      const vRad = vDot(r, v) / rLen; // ṙ (componente radial de la velocidad)
      const f = 1 - (2 * M) / rLen;
      // Forma (L/r)² (equivalente a L²/r²): evita desborde de L² en r extremos (T14.7).
      const Lr = L / rLen;
      const e2 = vRad * vRad + f * (1 + Lr * Lr);
      if (e2 < 0) throw new Error('shipEnergy: Ẽ² < 0 (fuera del dominio físico)');
      return Math.sqrt(e2);
    }

    // --- Empuje como 4-aceleración (T14.7) ---
    // Empuje propio (vector espacial en el marco de reposo de la nave) -> contribución al ODE
    // coordenado d²x⃗/dτ². Boost lorentz al marco estático local: A⃗ = T + (γ_w−1)(T·ŵ)ŵ con
    // γ_w = Ẽ/√f (factor de Lorentz local U^t̂) y ŵ el UNITARIO de la velocidad estática local
    // w⃗ = (v_r/Ẽ)r̂ + (√f|v⃗_t|/Ẽ)ŝ. Conversión ortonormal→cartesiana del modelo: radial ×√f,
    // tangencial tal cual (métrica espacial f⁻¹dr² + r²dΩ²). A·U = 0 exacto por construcción.
    // Regularización de frontera: f ≤ SHIP_COORD_T_FLOOR (no hay marco estático) => T sin boostear.
    function shipThrustBoost(r, v, T, M) {
      assertVec3('r', r);
      assertVec3('v', v);
      assertVec3('T', T);
      assertPositiveM(M);
      const rLen = vLen(r);
      if (rLen === 0) throw new Error('shipThrustBoost: r = 0 (singularidad, fuera del dominio)');
      const f = 1 - (2 * M) / rLen;
      if (f <= SHIP_COORD_T_FLOOR) return [T[0], T[1], T[2]];
      const L = shipAngMom(r, v);
      const E = shipEnergy(r, v, L, M); // en este dominio Ẽ² ≥ f > 0 (no lanza)
      const rhat = [r[0] / rLen, r[1] / rLen, r[2] / rLen];
      const vRad = vDot(rhat, v);
      const vTan = [v[0] - vRad * rhat[0], v[1] - vRad * rhat[1], v[2] - vRad * rhat[2]];
      const vTanLen = vLen(vTan);
      const wRad = vRad / E;
      const wTanK = (Math.sqrt(f) * vTanLen) / E;
      const wLen = Math.sqrt(wRad * wRad + wTanK * wTanK);
      let A;
      if (wLen === 0) {
        A = [T[0], T[1], T[2]]; // en reposo γ_w = 1: sin corrección de boost
      } else {
        const gw = E / Math.sqrt(f);
        const tx = vTanLen > 0 ? 1 / vTanLen : 0;
        const inv = 1 / wLen; // ŵ unitario: dirección de la velocidad estática local
        const what = [
          (wRad * rhat[0] + wTanK * vTan[0] * tx) * inv,
          (wRad * rhat[1] + wTanK * vTan[1] * tx) * inv,
          (wRad * rhat[2] + wTanK * vTan[2] * tx) * inv,
        ];
        const ndotw = T[0] * what[0] + T[1] * what[1] + T[2] * what[2];
        const k = (gw - 1) * ndotw;
        A = [T[0] + k * what[0], T[1] + k * what[1], T[2] + k * what[2]];
      }
      const aRad = vDot(A, rhat);
      return [
        Math.sqrt(f) * aRad * rhat[0] + (A[0] - aRad * rhat[0]),
        Math.sqrt(f) * aRad * rhat[1] + (A[1] - aRad * rhat[1]),
        Math.sqrt(f) * aRad * rhat[2] + (A[2] - aRad * rhat[2]),
      ];
    }

    // --- Propagación RK4 de la nave ---
    // state: [x, y, z, vx, vy, vz] o [x, y, z, vx, vy, vz, t] (t = tiempo coordenado de
    // Schwarzschild; ausente => 0). La salida SIEMPRE trae t en la posición 6. thrustAccel es
    // el empuje propio en el marco de reposo (lo boostea shipThrustBoost por etapa). L se
    // recalcula por etapa RK4 (con empuje no se conserva). El reloj coordinado integra
    // dt/dτ = Ẽ/f y se congela bajo f ≤ SHIP_COORD_T_FLOOR (divergencia en el horizonte).
    function propagateShip(state, dt, thrustAccel, M, opts = {}) {
      if (!Array.isArray(state) || (state.length !== 6 && state.length !== 7)) {
        throw new Error('propagateShip: state debe ser [x, y, z, vx, vy, vz] o [x, y, z, vx, vy, vz, t]');
      }
      for (let i = 0; i < state.length; i++) {
        if (typeof state[i] !== 'number' || !Number.isFinite(state[i])) {
          throw new Error(`propagateShip: state[${i}] no es finito: ${String(state[i])}`);
        }
      }
      assertPositiveM(M);
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
        throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      let thrust = [0, 0, 0];
      if (thrustAccel !== undefined && thrustAccel !== null) {
        assertVec3('thrustAccel', thrustAccel);
        thrust = thrustAccel;
      }
      const { horizonR = null } = opts;
      if (horizonR !== null && !(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
        throw new Error(`horizonR debe ser finito y > 0 o null, recibido: ${String(horizonR)}`);
      }
      const t0 = state.length === 7 ? state[6] : 0;
      const state7 = [state[0], state[1], state[2], state[3], state[4], state[5], t0];
      const deriv = (s) => {
        const r = [s[0], s[1], s[2]];
        const v = [s[3], s[4], s[5]];
        const Ls = shipAngMom(r, v); // L por etapa (T14.7: ya no se congela)
        const a = shipAccel(r, v, Ls, M);
        const Tb = shipThrustBoost(r, v, thrust, M);
        const rLen = vLen(r);
        const f = 1 - (2 * M) / rLen;
        const clock = f > SHIP_COORD_T_FLOOR ? shipEnergy(r, v, Ls, M) / f : 0;
        return [v[0], v[1], v[2], a[0] + Tb[0], a[1] + Tb[1], a[2] + Tb[2], clock];
      };
      const s = step(state7, dt, deriv);
      const out = { state: s, captured: false };
      if (horizonR !== null) {
        const rl = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
        if (rl <= horizonR) out.captured = true;
      }
      return out;
    }
    // --- Anclas orbitales (T1.7) ---

    // Momento angular de órbita circular temporal: L_circ² = M·r²/(r−3M), r > 3M.
    function shipCircularL(radius, M) {
      assertPositiveM(M);
      if (!(typeof radius === 'number' && Number.isFinite(radius) && radius > 0)) {
        throw new Error(`radius debe ser finito y > 0, recibido: ${String(radius)}`);
      }
      if (radius <= 3 * M) {
        throw new Error(`shipCircularL: órbitas circulares temporales exigen r > 3M (esfera de fotones), recibido r = ${radius}`);
      }
      return Math.sqrt((M * radius * radius) / (radius - 3 * M));
    }

    // Tiempo propio de caída radial desde reposo (cicloidal cerrada; referencia analítica).
    function freeFallTau(r0, r, M) {
      assertPositiveM(M);
      if (!(typeof r0 === 'number' && Number.isFinite(r0) && r0 > 0)) {
        throw new Error(`r0 debe ser finito y > 0, recibido: ${String(r0)}`);
      }
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
      }
      if (r > r0) {
        throw new Error(`freeFallTau: r = ${r} > r0 = ${r0} (la caída parte del reposo en r0)`);
      }
      const eta = Math.acos(Math.max(-1, Math.min(1, (2 * r) / r0 - 1)));
      return Math.sqrt((r0 * r0 * r0) / (8 * M)) * (eta + Math.sin(eta));
    }

    __exports["photonAccel"] = photonAccel;
    __exports["photonAccelB2"] = photonAccelB2;
    __exports["tracePhotonRay"] = tracePhotonRay;
    __exports["photonStateKerr"] = photonStateKerr;
    __exports["tracePhotonRayKerr"] = tracePhotonRayKerr;
    __exports["deflectAngle"] = deflectAngle;
    __exports["shipAccel"] = shipAccel;
    __exports["shipAngMom"] = shipAngMom;
    __exports["shipEnergy"] = shipEnergy;
    __exports["shipThrustBoost"] = shipThrustBoost;
    __exports["propagateShip"] = propagateShip;
    __exports["shipCircularL"] = shipCircularL;
    __exports["freeFallTau"] = freeFallTau;
  };
  __modules["physics/observables.js"] = function (__req, __exports) {
    "use strict";
    // Observables gravitacionales (T1.8): redshift, dilatación estática, mareas y dominios — función pura (A1), G=c=1.
    const {HUD_Z_CLAMP, TIDAL_WARN_R, TIDAL_DESTROY_R} = __req('physics/config.js');
    const {assertFinite, assertPositiveM} = __req('physics/checks.js');

    // Predicados de dominio locales (fuera del alcance B4): message propio
    // (`finito y > 0` / `no puede ser negativa`) sobre el finite compartido.
    function assertRadius(r, name) {
      assertFinite(r, name);
      if (r <= 0) throw new Error(`${name} debe ser finito y > 0, recibido: ${String(r)}`);
    }

    // Dominio de los predicados de dominio: r ≥ 0 (r = 0 admisible: dentro de todo).
    function assertNonNegativeRadius(r, name) {
      assertFinite(r, name);
      if (r < 0) throw new Error(`${name} no puede ser negativa, recibido: ${String(r)}`);
    }

    // Redshift gravitacional z de una emisora estática en r observada en el infinito: z = 1/√(1−r_s/r) − 1.
    function gravRedshift(r, M) {
      assertRadius(r, 'r');
      assertPositiveM(M);
      const rs = 2 * M;
      if (r <= rs) return HUD_Z_CLAMP;
      const z = 1 / Math.sqrt(1 - rs / r) - 1;
      return Math.min(z, HUD_Z_CLAMP);
    }

    // Dilatación temporal estática dτ/dt = √(1−r_s/r) (exacta; dominio estático r ≥ r_s).
    function timeDilation(r, M) {
      assertRadius(r, 'r');
      assertPositiveM(M);
      const rs = 2 * M;
      if (r < rs) {
        throw new Error(`timeDilation: dominio estático exige r ≥ r_s = ${rs}, recibido r = ${r}`);
      }
      return Math.sqrt(1 - rs / r);
    }

    // Magnitud de referencia de la marea (gradient de espaguetización): 2M/r³.
    function tidalMagnitude(r, M) {
      assertRadius(r, 'r');
      assertPositiveM(M);
      return (2 * M) / (r * r * r);
    }

    // Warning progresivo de marea (T2.4) ∈ [0,1]: lineal en la magnitud de marea entre destroyR y warnR.
    function tidalWarning(r, M, opts = {}) {
      assertNonNegativeRadius(r, 'r');
      assertPositiveM(M);
      if (opts === null || typeof opts !== 'object') {
        throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
      }
      const { warnR = TIDAL_WARN_R, destroyR = TIDAL_DESTROY_R } = opts;
      for (const [name, value] of [['warnR', warnR], ['destroyR', destroyR]]) {
        if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
          throw new Error(`${name} debe ser finito y > 0, recibido: ${String(value)}`);
        }
      }
      if (destroyR >= warnR) {
        throw new Error(`umbrales de marea exigen destroyR < warnR, recibido destroyR = ${destroyR}, warnR = ${warnR}`);
      }
      if (r >= warnR) return 0;
      if (r <= destroyR) return 1;
      const tWarn = tidalMagnitude(warnR, M);
      const tDest = tidalMagnitude(destroyR, M);
      return (tidalMagnitude(r, M) - tWarn) / (tDest - tWarn);
    }

    // Verdadero si r está estrictamente dentro del horizonte de sucesos (r < r_s = 2M).
    function isInsideHorizon(r, M) {
      assertNonNegativeRadius(r, 'r');
      assertPositiveM(M);
      return r < 2 * M;
    }

    // Verdadero si r está estrictamente dentro de la esfera de fotones (r < 3M).
    function isInsidePhotonSphere(r, M) {
      assertNonNegativeRadius(r, 'r');
      assertPositiveM(M);
      return r < 3 * M;
    }

    // Dominio de órbitas circulares: r > 3M (esfera de fotones). Dentro no existen circulares.
    function assertCircularDomain(r, M, name) {
      assertPositiveM(M);
      assertRadius(r, name);
      if (r <= 3 * M) {
        throw new Error(`${name}: órbitas circulares exigen r > 3M = ${3 * M} (esfera de fotones), recibido r = ${r}`);
      }
    }

    // Velocidad de escape local medida por observador estático: v_esc = √(r_s/r) (exacta en
    // Schwarzschild; ≥ 1 en el horizonte = no escapable).
    function escapeSpeedLocal(r, M) {
      assertRadius(r, 'r');
      assertPositiveM(M);
      return Math.sqrt((2 * M) / r);
    }

    // Momento angular específico de una circular: L_circ = √(M r²/(r−3M)). Ancla: L_circ(6M) = 2√3 M.
    function circAngMom(r, M) {
      assertCircularDomain(r, M, 'r');
      return Math.sqrt((M * r * r) / (r - 3 * M));
    }

    // Energía específica de una circular: Ẽ_circ = (r−2M)/√(r(r−3M)).
    // Anclas: Ẽ(4M) = 1 (marginalmente ligada), Ẽ(6M) = 2√2/3 = √(8/9) (ISCO); Ẽ > 1 para 3M < r < 4M.
    function circEnergy(r, M) {
      assertCircularDomain(r, M, 'r');
      return (r - 2 * M) / Math.sqrt(r * (r - 3 * M));
    }

    // Velocidad local de un observador estático en r dada Ẽ: v_loc = √(1 − f/Ẽ²) (exacta).
    // Dominio: r > 2M (observador estático existe fuera del horizonte) y Ẽ² > f (órbita no evanescente).
    function localSpeed(E, r, M) {
      assertRadius(r, 'r');
      assertPositiveM(M);
      if (!(typeof E === 'number' && Number.isFinite(E) && E > 0)) {
        throw new Error(`localSpeed: Ẽ debe ser finito > 0, recibido: ${String(E)}`);
      }
      if (r <= 2 * M) {
        throw new Error(`localSpeed: observador estático exige r > r_s = ${2 * M}, recibido r = ${r}`);
      }
      const f = 1 - (2 * M) / r;
      const e2 = E * E;
      if (e2 <= f) {
        throw new Error(`localSpeed: Ẽ² ≤ f (trayectoria evanescente en r), recibido Ẽ = ${E}, f = ${f}`);
      }
      return Math.sqrt(1 - f / e2);
    }
    __exports["gravRedshift"] = gravRedshift;
    __exports["timeDilation"] = timeDilation;
    __exports["tidalMagnitude"] = tidalMagnitude;
    __exports["tidalWarning"] = tidalWarning;
    __exports["isInsideHorizon"] = isInsideHorizon;
    __exports["isInsidePhotonSphere"] = isInsidePhotonSphere;
    __exports["escapeSpeedLocal"] = escapeSpeedLocal;
    __exports["circAngMom"] = circAngMom;
    __exports["circEnergy"] = circEnergy;
    __exports["localSpeed"] = localSpeed;
  };
  __modules["physics/ship.js"] = function (__req, __exports) {
    "use strict";
    // Estado de la nave: objeto dato puro + dinámica (capa pura A1); spawn con forma unificada de Darwin.
    const {M, RS, FUEL_MAX_KG, THRUST_MAX, FUEL_BURN_RATE, SHIP_SPAWN_R, HULL_DAMAGE_RATE, TIDAL_WARN_R, TIDAL_DESTROY_R} = __req('physics/config.js');
    const {rngNext, streamState} = __req('physics/rng.js');
    const {propagateShip} = __req('physics/gravity.js');
    const {tidalWarning} = __req('physics/observables.js');
    const {assertUint32, assertPositiveM, assertFinite} = __req('physics/checks.js');

    // Orientación inicial: identidad 3x3 (la rota la capa de actitud, T4.x).
    const IDENTITY_ORIENT = Object.freeze([
      Object.freeze([1, 0, 0]),
      Object.freeze([0, 1, 0]),
      Object.freeze([0, 0, 1]),
    ]);

    // Rotación alrededor del eje x por el ángulo i (inclinación del plano orbital).
    function rotX(v, i) {
      const c = Math.cos(i);
      const s = Math.sin(i);
      return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
    }

    // Crea la nave en órbita (periastro r, excentricidad e, inclinación i); determinista por semilla.
    function createShip(seed, opts = {}) {
      assertUint32(seed, 'seed');
      if (opts === null || typeof opts !== 'object') {
        throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
      }
      const { r = SHIP_SPAWN_R, e = 0, inclination = 0, atRest = false } = opts;
      assertFinite(r, 'r');
      assertFinite(e, 'e');
      assertFinite(inclination, 'inclination');
      if (r <= 0) throw new Error(`r debe ser > 0, recibido: ${r}`);
      if (e < 0) throw new Error(`e debe ser >= 0, recibido: ${e}`);
      if (inclination < 0 || inclination > Math.PI) {
        throw new Error(`inclination debe estar en [0, π], recibido: ${inclination}`);
      }
      if (typeof atRest !== 'boolean') {
        throw new Error(`opts.atRest debe ser booleano, recibido: ${String(atRest)}`);
      }
      if (atRest && e !== 0) {
        throw new Error(`opts.atRest (caída radial L=0) exige e = 0, recibido e = ${e}`);
      }
      // Fase azimutal del spawn: primer valor del stream 'ship' de la semilla.
      const { value: u } = rngNext(streamState(seed, 'ship'));
      const phi0 = 2 * Math.PI * u;
      const radial = [Math.cos(phi0), Math.sin(phi0), 0];
      let vel;
      if (atRest) {
        // Caída radial: spawn en reposo (L = 0; trayectoria cicloidal de freeFallTau).
        vel = [0, 0, 0];
      } else {
        const tangential = [-Math.sin(phi0), Math.cos(phi0), 0]; // sentido antihorario
        // Dominio de Darwin: p > M(3+e²) ⇔ L² > 0. En e=0 equivale a r > 3M.
        const p = r * (1 + e);
        const denom = p - M * (3 + e * e);
        if (denom <= 0) {
          throw new Error(`spawn sin geodésica: p = ${p} debe ser > M(3+e²) = ${M * (3 + e * e)} (L² <= 0)`);
        }
        const L2 = (p * p * M) / denom;
        const vTan = Math.sqrt(L2) / r; // en el periastro ṙ = 0: toda la velocidad es tangencial
        vel = [vTan * tangential[0], vTan * tangential[1], 0];
      }
      const pos = rotX([r * radial[0], r * radial[1], 0], inclination);
      vel = rotX(vel, inclination);
      return Object.freeze({
        pos: Object.freeze(pos),
        vel: Object.freeze(vel),
        orient: IDENTITY_ORIENT,
        fuel: FUEL_MAX_KG,
        thrust: 0,
        alive: true,
        time: 0, // tiempo propio acumulado τ (segundos de paso RK4; la integración es en τ)
        coordTime: 0, // tiempo coordenado de Schwarzschild t (dt/dτ = Ẽ/f, T14.7)
        lastSignal: null, // telemetría de la última señal; se rellena en la captura (T2.3)
        damage: 0, // daño estructural acumulado por mareas ∈ [0,1] (T2.4)
      });
    }
    // --- Propulsores: convención de eje corporal (ROS REP-103) ---
    const THRUST_AXES = ['thrustForward', 'thrustLeft', 'thrustUp', 'brake'];

    function assertCommands(commands) {
      if (commands === null || typeof commands !== 'object' || Array.isArray(commands)) {
        throw new Error(`commands debe ser un objeto, recibido: ${String(commands)}`);
      }
      for (const key of Object.keys(commands)) {
        if (!THRUST_AXES.includes(key)) {
          throw new Error(`comando desconocido: ${key} (válidos: ${THRUST_AXES.join(', ')})`);
        }
        const lv = commands[key];
        // T15.8a: ejes de empuje firmados [-1,1] (retro-empuje); brake sigue [0,1].
        const lo = key === 'brake' ? 0 : -1;
        if (typeof lv !== 'number' || !Number.isFinite(lv) || lv < lo || lv > 1) {
          throw new Error(`${key} debe ser un nivel finito en [${lo},1], recibido: ${String(lv)}`);
        }
      }
    }

    function assertOrient(orient) {
      if (!Array.isArray(orient) || orient.length !== 3) {
        throw new Error(`orient debe ser una matriz 3x3, recibido: ${String(orient)}`);
      }
      for (let i = 0; i < 3; i++) {
        if (!Array.isArray(orient[i]) || orient[i].length !== 3) {
          throw new Error(`orient[${i}] debe ser un vector de 3 números`);
        }
        for (let j = 0; j < 3; j++) {
          if (typeof orient[i][j] !== 'number' || !Number.isFinite(orient[i][j])) {
            throw new Error(`orient[${i}][${j}] no es finito: ${String(orient[i][j])}`);
          }
        }
      }
    }

    function assertShipState(ship) {
      if (ship === null || typeof ship !== 'object') {
        throw new Error(`ship debe ser un objeto, recibido: ${String(ship)}`);
      }
      for (const key of ['pos', 'vel']) {
        const v = ship[key];
        if (!Array.isArray(v) || v.length !== 3) {
          throw new Error(`ship.${key} debe ser un vector de 3 números`);
        }
        for (let i = 0; i < 3; i++) {
          if (typeof v[i] !== 'number' || !Number.isFinite(v[i])) {
            throw new Error(`ship.${key}[${i}] no es finito: ${String(v[i])}`);
          }
        }
      }
      if (typeof ship.fuel !== 'number' || !Number.isFinite(ship.fuel) || ship.fuel < 0) {
        throw new Error(`ship.fuel debe ser finito y >= 0, recibido: ${String(ship.fuel)}`);
      }
      if (typeof ship.alive !== 'boolean') {
        throw new Error(`ship.alive debe ser booleano, recibido: ${String(ship.alive)}`);
      }
      if (typeof ship.time !== 'number' || !Number.isFinite(ship.time) || ship.time < 0) {
        throw new Error(`ship.time debe ser finito y >= 0, recibido: ${String(ship.time)}`);
      }
      if (typeof ship.coordTime !== 'number' || !Number.isFinite(ship.coordTime) || ship.coordTime < 0) {
        throw new Error(`ship.coordTime debe ser finito y >= 0, recibido: ${String(ship.coordTime)}`);
      }
      if (typeof ship.damage !== 'number' || !Number.isFinite(ship.damage) || ship.damage < 0 || ship.damage > 1) {
        throw new Error(`ship.damage debe ser finito en [0,1], recibido: ${String(ship.damage)}`);
      }
      if (ship.lastSignal !== null) {
        const ls = ship.lastSignal;
        if (ls === null || typeof ls !== 'object' || !Array.isArray(ls.pos) || ls.pos.length !== 3) {
          throw new Error(`ship.lastSignal debe ser null o {pos: vec3, r, time}`);
        }
        for (let i = 0; i < 3; i++) {
          if (typeof ls.pos[i] !== 'number' || !Number.isFinite(ls.pos[i])) {
            throw new Error(`ship.lastSignal.pos[${i}] no es finito: ${String(ls.pos[i])}`);
          }
        }
        if (typeof ls.r !== 'number' || !Number.isFinite(ls.r) || ls.r < 0) {
          throw new Error(`ship.lastSignal.r debe ser finito y >= 0, recibido: ${String(ls.r)}`);
        }
        if (typeof ls.time !== 'number' || !Number.isFinite(ls.time) || ls.time < 0) {
          throw new Error(`ship.lastSignal.time debe ser finito y >= 0, recibido: ${String(ls.time)}`);
        }
      }
      assertOrient(ship.orient);
    }

    // Columna j de la matriz de orientación (dirección mundo del eje j local).
    function orientColumn(orient, j) {
      return [orient[0][j], orient[1][j], orient[2][j]];
    }

    // Aceleración de empuje en coordenadas del mundo para un frame de comandos.
    // Superposición lineal de los 3 ejes + brake (−nivel·THRUST_MAX·v̂, congelada en v
    // durante el tick; sin dirección si |v| = 0). PURE: no toca combustible.
    function shipThrustAccel(commands, orient, v) {
      assertCommands(commands);
      assertOrient(orient);
      if (!Array.isArray(v) || v.length !== 3) {
        throw new Error(`v debe ser un vector de 3 números`);
      }
      for (let i = 0; i < 3; i++) {
        if (typeof v[i] !== 'number' || !Number.isFinite(v[i])) {
          throw new Error(`v[${i}] no es finito: ${String(v[i])}`);
        }
      }
      const a = [0, 0, 0];
      const levels = [commands.thrustForward ?? 0, commands.thrustLeft ?? 0, commands.thrustUp ?? 0];
      for (let j = 0; j < 3; j++) {
        const col = orientColumn(orient, j);
        const k = THRUST_MAX * levels[j];
        a[0] += k * col[0];
        a[1] += k * col[1];
        a[2] += k * col[2];
      }
      const brake = commands.brake ?? 0;
      if (brake > 0) {
        const speed = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
        if (speed > 0) {
          const k = (THRUST_MAX * brake) / speed;
          a[0] -= k * v[0];
          a[1] -= k * v[1];
          a[2] -= k * v[2];
        }
      }
      return a;
    }

    // --- Un tick de la nave: RK4 + empuje del frame + combustible + captura/daño de mareas ---
    // orientOverride (T15.8b): base de empuje alternativa (p. ej. la mirada de la cámara);
    // null => usa ship.orient (camino por defecto intacto).
    function stepShip(ship, dt, commands, M, opts = {}, orientOverride = null) {
      assertShipState(ship);
      assertPositiveM(M);
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
        throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      if (opts === null || typeof opts !== 'object') {
        throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
      }
      const { horizonR = RS, tidal = false, warnR = TIDAL_WARN_R, destroyR = TIDAL_DESTROY_R } = opts;
      if (horizonR !== null && !(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
        throw new Error(`horizonR debe ser finito y > 0 o null, recibido: ${String(horizonR)}`);
      }
      if (typeof tidal !== 'boolean') {
        throw new Error(`opts.tidal debe ser booleano, recibido: ${String(tidal)}`);
      }
      if (tidal) {
        for (const [name, value] of [['warnR', warnR], ['destroyR', destroyR]]) {
          if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
            throw new Error(`opts.${name} debe ser finito y > 0, recibido: ${String(value)}`);
          }
        }
        if (destroyR >= warnR) {
          throw new Error(`opts de marea exigen destroyR < warnR, recibido destroyR = ${destroyR}, warnR = ${warnR}`);
        }
      }
      // Nave muerta: no-op de identidad (la última señal se preserva intacta).
      if (ship.alive !== true) return ship;
      const orient = orientOverride === null ? ship.orient : orientOverride;
      const a = ship.fuel > 0 ? shipThrustAccel(commands, orient, ship.vel) : [0, 0, 0];
      const out = propagateShip(
        [ship.pos[0], ship.pos[1], ship.pos[2], ship.vel[0], ship.vel[1], ship.vel[2]],
        dt,
        a,
        M,
        { horizonR },
      );
      const aMag = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) / THRUST_MAX;
      const fuel = Math.max(0, ship.fuel - FUEL_BURN_RATE * aMag * dt);
      const time = ship.time + dt;
      const coordTime = ship.coordTime + out.state[6]; // dt/dτ = Ẽ/f acumulado (T14.7)
      const pos = Object.freeze([out.state[0], out.state[1], out.state[2]]);
      const vel = Object.freeze([out.state[3], out.state[4], out.state[5]]);
      const rNew = Math.hypot(pos[0], pos[1], pos[2]);
      let { damage } = ship;
      let lastSignal = ship.lastSignal;
      let alive = true;
      if (tidal) {
        const w = tidalWarning(rNew, M, { warnR, destroyR });
        if (rNew < destroyR || damage + HULL_DAMAGE_RATE * w * dt >= 1) {
          alive = false;
          damage = 1;
          if (lastSignal === null) lastSignal = Object.freeze({ pos, r: rNew, time });
        } else {
          damage += HULL_DAMAGE_RATE * w * dt;
        }
      }
      if (alive && out.captured) {
        return Object.freeze({
          ...ship,
          pos,
          vel,
          fuel,
          thrust: aMag,
          time,
          coordTime,
          damage,
          alive: false,
          lastSignal: Object.freeze({ pos, r: rNew, time }),
        });
      }
      return Object.freeze({ ...ship, pos, vel, fuel, thrust: aMag, time, coordTime, damage, alive, lastSignal });
    }

    // Evento de captura ship_consumed (solo transición alive true->false; 1x por vida).
    function shipConsumedEvent(prev, next) {
      if (prev === next) return null;
      return prev.alive === true && next.alive === false ? 'ship_consumed' : null;
    }

    __exports["createShip"] = createShip;
    __exports["shipThrustAccel"] = shipThrustAccel;
    __exports["stepShip"] = stepShip;
    __exports["shipConsumedEvent"] = shipConsumedEvent;
  };
  __modules["physics/sim.js"] = function (__req, __exports) {
    "use strict";
    // Simulación de vuelo (T2.5): composición PURA del tick con orden canónico de fases.
    const {M, DT_SIM, RS, TIDAL_WARN_R, TIDAL_DESTROY_R, MAX_TICKS_PER_FRAME, CAPTURE_FLASH_TICKS} = __req('physics/config.js');
    const {createState, transition, PHASE_FLYING, PHASE_CAPTURED, isKnownPhase} = __req('physics/state.js');
    const {createShip, stepShip, shipConsumedEvent} = __req('physics/ship.js');
    const {shipAngMom, shipEnergy} = __req('physics/gravity.js');
    const {gravRedshift, timeDilation, tidalMagnitude} = __req('physics/observables.js');

    const EMPTY_EVENTS = Object.freeze([]);

    function assertSimShape(sim, where) {
      if (sim === null || typeof sim !== 'object' || Array.isArray(sim)) {
        throw new Error(`${where}: sim debe ser un objeto, recibido: ${String(sim)}`);
      }
      if (sim.state === null || typeof sim.state !== 'object') {
        throw new Error(`${where}: sim.state debe ser un objeto`);
      }
      if (!isKnownPhase(sim.state.phase)) {
        throw new Error(`${where}: sim.state.phase desconocida: ${String(sim.state.phase)}`);
      }
      if (sim.ship === null || typeof sim.ship !== 'object') {
        throw new Error(`${where}: sim.ship debe ser un objeto`);
      }
      if (sim.hullOpts === null || typeof sim.hullOpts !== 'object') {
        throw new Error(`${where}: sim.hullOpts debe ser un objeto`);
      }
    }

    // Opciones de casco para stepShip (captura + mareas, T2.3/T2.4): se validan una sola vez en createSim.
    function resolveHullOpts(opts) {
      const { horizonR = RS, tidal = false, warnR = TIDAL_WARN_R, destroyR = TIDAL_DESTROY_R } = opts;
      if (horizonR !== null && !(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
        throw new Error(`horizonR debe ser finito y > 0 o null, recibido: ${String(horizonR)}`);
      }
      if (typeof tidal !== 'boolean') {
        throw new Error(`tidal debe ser booleano, recibido: ${String(tidal)}`);
      }
      if (tidal) {
        for (const [name, value] of [['warnR', warnR], ['destroyR', destroyR]]) {
          if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
            throw new Error(`${name} debe ser finito y > 0, recibido: ${String(value)}`);
          }
        }
        if (destroyR >= warnR) {
          throw new Error(`opts de marea exigen destroyR < warnR, recibido destroyR = ${destroyR}, warnR = ${warnR}`);
        }
      }
      return Object.freeze({ horizonR, tidal, warnR, destroyR });
    }

    // Valida la forma contenedora del frame; los NIVELES los valida shipThrustAccel cuando la física corre.
    function resolveFrame(frame) {
      if (frame === null || typeof frame !== 'object' || Array.isArray(frame)) {
        throw new Error(`frame debe ser un objeto, recibido: ${String(frame)}`);
      }
      const { commands = {}, dt = DT_SIM, phaseCommand = null, orient = null } = frame;
      if (commands === null || typeof commands !== 'object' || Array.isArray(commands)) {
        throw new Error(`frame.commands debe ser un objeto, recibido: ${String(commands)}`);
      }
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
        throw new Error(`frame.dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      if (phaseCommand !== null && phaseCommand !== 'start') {
        throw new Error(`frame.phaseCommand solo admite null o 'start' (la captura la dispara la física), recibido: ${String(phaseCommand)}`);
      }
      // T15.8b: orient opcional (mat3 3x3 finita) = base de empuje externa (mirada de cámara).
      if (orient !== null) {
        if (!Array.isArray(orient) || orient.length !== 3) {
          throw new Error(`frame.orient debe ser una matriz 3x3 o null, recibido: ${String(orient)}`);
        }
        for (let i = 0; i < 3; i++) {
          if (!Array.isArray(orient[i]) || orient[i].length !== 3) {
            throw new Error(`frame.orient[${i}] debe ser un vector de 3 números`);
          }
          for (let j = 0; j < 3; j++) {
            if (typeof orient[i][j] !== 'number' || !Number.isFinite(orient[i][j])) {
              throw new Error(`frame.orient[${i}][${j}] no es finito: ${String(orient[i][j])}`);
            }
          }
        }
      }
      return { commands, dt, phaseCommand, orient };
    }

    // Sim inicial: nave spawn + estado en fase boot + observables/eventos vacíos.
    function createSim(seed, opts = {}) {
      if (opts === null || typeof opts !== 'object' || Array.isArray(opts)) {
        throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
      }
      const ship = createShip(seed, opts); // valida seed y parámetros de spawn
      const hullOpts = resolveHullOpts(opts);
      const state = createState(seed, [...ship.pos, ...ship.vel]); // fase boot
      const obs = Object.freeze({ r: Math.hypot(ship.pos[0], ship.pos[1], ship.pos[2]) });
      return Object.freeze({ state, ship, obs, events: EMPTY_EVENTS, hullOpts });
    }

    // Un tick canónico: devuelve un sim NUEVO congelado; frame {commands?, dt?, phaseCommand?, orient?} opcionales.
    function stepSim(sim, frame = {}) {
      assertSimShape(sim, 'stepSim');
      const { commands, dt, phaseCommand, orient } = resolveFrame(frame);

      // 1. COMANDOS: transición de fase ('start': boot -> flying; no-op en cualquier otra).
      let state = sim.state;
      if (phaseCommand !== null) {
        state = transition(state, phaseCommand);
      }

      // 2. FÍSICA NAVE: solo en fase 'flying'. En boot/captured la nave se conserva.
      const flying = state.phase === PHASE_FLYING;
      const ship = flying ? stepShip(sim.ship, dt, commands, M, sim.hullOpts, orient) : sim.ship;

      // 3. OBSERVABLES: magnitudes derivadas del tick (mínimas en T2.5; T2.6 las amplía).
      const obs = Object.freeze({ r: Math.hypot(ship.pos[0], ship.pos[1], ship.pos[2]) });

      // 4. EVENTOS: cola derivada de la transición de la nave (shipConsumedEvent), ANTES de compactar (1x por vida).
      const consumed = shipConsumedEvent(sim.ship, ship);
      const events = consumed === null ? EMPTY_EVENTS : Object.freeze([consumed]);

      // 5. COMPACTAR: sincroniza state.ship, materializa fase/contadores; el tick de muerte NO avanza tick/simTime (convención del oráculo).
      const shipVec = Object.freeze([...ship.pos, ...ship.vel]);
      if (!ship.alive && state.phase !== PHASE_CAPTURED) {
        // captureTick: tick de la transición (una sola vez); lo consumen el flash (T5.3a) y el HUD (T5.3c).
        state = transition({ ...state, ship: shipVec, captureTick: state.tick }, 'capture');
      } else if (flying) {
        state = Object.freeze({
          ...state,
          ship: shipVec,
          tick: state.tick + 1,
          simTime: state.simTime + dt,
        });
      }

      return Object.freeze({ state, ship, obs, events, hullOpts: sim.hullOpts });
    }

    // Telemetría pura (T2.6): proyección serializable y congelada del sim para HUD/render.
    function telemetry(sim) {
      assertSimShape(sim, 'telemetry');
      const r = sim.obs.r;
      const v = Math.hypot(sim.ship.vel[0], sim.ship.vel[1], sim.ship.vel[2]);
      const dilation = r >= RS ? timeDilation(r, M) : 0;
      // Constantes del movimiento (T12.3b): L y Ẽ recalculadas del estado; en on-shell
      // (salida del integrador) Ẽ² = ṙ²+f(1+L²/r²) vale también dentro del horizonte.
      const L = shipAngMom(sim.ship.pos, sim.ship.vel);
      const energy = shipEnergy(sim.ship.pos, sim.ship.vel, L, M);
      return Object.freeze({
        r,
        v,
        z_grav: gravRedshift(r, M),
        dilation,
        tidal: tidalMagnitude(r, M),
        fuel: sim.ship.fuel,
        phase: sim.state.phase,
        missionTime: sim.ship.coordTime, // tiempo coordenado t (dt/dτ = Ẽ/f); properTime = τ (T14.7)
        properTime: sim.ship.time,
        L,
        energy,
      });
    }

    // DTO de solo lectura para render/HUD/telemetría (T3.6/T2.6): composición congelada del último tick.
    function simSnapshot(sim) {
      assertSimShape(sim, 'simSnapshot');
      return Object.freeze({
        seed: sim.state.seed,
        tick: sim.state.tick,
        simTime: sim.state.simTime,
        phase: sim.state.phase,
        ship: sim.ship,
        r: sim.obs.r,
        events: sim.events,
        telemetry: telemetry(sim),
        // captureTick: tick de la captura (-1 = nunca; sentinel entero canonical-safe). El estado final viaja congelado.
        captureTick: sim.state.captureTick === undefined ? -1 : sim.state.captureTick,
      });
    }

    // Nivel del flash de captura (T5.3a): decaimiento lineal 1 -> 0 en CAPTURE_FLASH_TICKS frames, clamp [0,1].
    function captureFlashLevel(frames) {
      if (!Number.isInteger(frames) || frames < 0) {
        throw new Error(`captureFlashLevel: frames debe ser entero >= 0, recibido: ${String(frames)}`);
      }
      const level = 1 - frames / CAPTURE_FLASH_TICKS;
      return level < 0 ? 0 : level > 1 ? 1 : level;
    }

    // --- Acumulador de timestep fijo (T4.2, capa pura): frame pacing (A2); advanceAccumulator es PURO ---
    const TICK_TOL = 1e-9;

    function createAccumulator() {
      return Object.freeze({ carry: 0 });
    }

    function advanceAccumulator(state, elapsed, maxTicks = MAX_TICKS_PER_FRAME) {
      if (state === null || typeof state !== 'object' || !Number.isFinite(state.carry)) {
        throw new Error(`advanceAccumulator: estado inválido: ${String(state)}`);
      }
      if (!Number.isInteger(maxTicks) || maxTicks < 1) {
        throw new RangeError(`advanceAccumulator: maxTicks debe ser entero >= 1 (recibido: ${String(maxTicks)})`);
      }
      const e = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
      const total = state.carry + e;
      const exact = total / DT_SIM;
      const ticks = Math.min(Math.floor(exact + TICK_TOL), maxTicks);
      const carry = exact + TICK_TOL > maxTicks ? 0 : Math.max(0, total - ticks * DT_SIM);
      return Object.freeze({ ticks, carry });
    }
    __exports["createSim"] = createSim;
    __exports["stepSim"] = stepSim;
    __exports["telemetry"] = telemetry;
    __exports["simSnapshot"] = simSnapshot;
    __exports["captureFlashLevel"] = captureFlashLevel;
    __exports["createAccumulator"] = createAccumulator;
    __exports["advanceAccumulator"] = advanceAccumulator;
  };
  __modules["render/uniforms.js"] = function (__req, __exports) {
    "use strict";
    // Layout de uniform buffers WGSL (W2.2): módulo puro sin DOM/GPU.
    // Tipos con tamaño/alineación del uniform address space WGSL y struct canónico.

    function assertObject(value, name) {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${name}: se esperaba objeto, recibido: ${String(value)}`);
      }
    }

    // Tipos de uniform con tamaño/alineación del uniform address space WGSL.
    const UNIFORM_TYPES = Object.freeze({
      f1: Object.freeze({ wgsl: 'f32', size: 4, align: 4 }),
      i1: Object.freeze({ wgsl: 'i32', size: 4, align: 4 }),
      v2: Object.freeze({ wgsl: 'vec2<f32>', size: 8, align: 8 }),
      v3: Object.freeze({ wgsl: 'vec3<f32>', size: 12, align: 16 }),
      v4: Object.freeze({ wgsl: 'vec4<f32>', size: 16, align: 16 }),
      m3: Object.freeze({ wgsl: 'mat3x3<f32>', size: 48, align: 16 }),
      m4: Object.freeze({ wgsl: 'mat4x4<f32>', size: 64, align: 16 }),
    });

    const alignUp = (value, align) => Math.ceil(value / align) * align;

    // Layout determinista de un struct uniform WGSL: offsets, tamaño total (múltiplo
    // de la máxima alineación, mínimo 16 por el struct) y declaración WGSL.
    function uniformLayout(spec) {
      assertObject(spec, 'uniformLayout: spec');
      const fields = Object.create(null);
      let offset = 0;
      let maxAlign = 16;
      for (const [name, type] of Object.entries(spec)) {
        if (!Object.hasOwn(UNIFORM_TYPES, type)) {
          throw new Error(`uniformLayout: tipo desconocido '${type}' para '${name}' (esperados: ${Object.keys(UNIFORM_TYPES).join('|')})`);
        }
        const meta = UNIFORM_TYPES[type];
        offset = alignUp(offset, meta.align);
        fields[name] = Object.freeze({ type, offset, size: meta.size, align: meta.align });
        offset += meta.size;
        if (meta.align > maxAlign) maxAlign = meta.align;
      }
      const size = Math.max(16, alignUp(offset, maxAlign));
      return Object.freeze({
        size,
        fields: Object.freeze(fields),
        struct(name) {
          const body = Object.entries(fields)
            .map(([field, meta]) => `  ${field}: ${UNIFORM_TYPES[meta.type].wgsl},`)
            .join('\n');
          return `struct ${name} {\n${body}\n}`;
        },
      });
    }


    __exports["UNIFORM_TYPES"] = UNIFORM_TYPES;
    __exports["alignUp"] = alignUp;
    __exports["uniformLayout"] = uniformLayout;
  };
  __modules["render/gpu.js"] = function (__req, __exports) {
    "use strict";
    // Primitivas WebGPU (W2.1): única capa que toca navigator.gpu/canvas context.
    // Sin lógica de juego; shaders WGSL llegan como texto. Validación fail-fast de
    // dominios y layouts de uniform buffer compatibles con uniform address space WGSL.

    const GPU_USAGE = {
      // GPUTextureUsage / GPUBufferUsage (valores WebGPU; difieren para COPY/MAP).
      TEXTURE_COPY_SRC: 0x01,
      TEXTURE_COPY_DST: 0x02,
      TEXTURE_BINDING: 0x04,
      RENDER_ATTACHMENT: 0x10,
      BUFFER_COPY_SRC: 0x04,
      BUFFER_COPY_DST: 0x08,
      UNIFORM: 0x40,
      MAP_READ: 0x01,
    };
    const MAP_READ = 0x01;

    function assertObject(value, name) {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${name}: se esperaba objeto, recibido: ${String(value)}`);
      }
    }

    const {uniformLayout} = __req('render/uniforms.js');

    // Contexto WebGPU desde un canvas: adapter -> device -> configure del swapchain.
    async function createGPUContext(canvas) {
      if (canvas === null || typeof canvas !== 'object') {
        throw new Error(`createGPUContext: canvas debe ser un objeto, recibido: ${String(canvas)}`);
      }
      if (typeof canvas.getContext !== 'function') {
        throw new Error('createGPUContext: canvas sin método getContext');
      }
      if (typeof navigator === 'undefined' || navigator.gpu === undefined || navigator.gpu === null) {
        throw new Error('createGPUContext: WebGPU no disponible (navigator.gpu ausente)');
      }
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter === null || adapter === undefined) {
        throw new Error('createGPUContext: adaptador WebGPU no disponible');
      }
      const device = await adapter.requestDevice();
      if (device === null || typeof device !== 'object') {
        throw new Error('createGPUContext: device WebGPU no disponible');
      }
      const context = canvas.getContext('webgpu');
      if (context === null || typeof context !== 'object') {
        throw new Error('createGPUContext: contexto WebGPU no disponible');
      }
      const format = navigator.gpu.getPreferredCanvasFormat();
      if (typeof format !== 'string' || format.length === 0) {
        throw new Error(`createGPUContext: formato de canvas inválido: ${String(format)}`);
      }
      // COPY_SRC permite readback de sonda/captura desde la textura del canvas.
      context.configure({ device, format, alphaMode: 'opaque', usage: GPU_USAGE.RENDER_ATTACHMENT | GPU_USAGE.TEXTURE_COPY_SRC });
      return Object.freeze({ canvas, adapter, device, context, format });
    }

    // Compila un shader module y falla con el diagnóstico WGSL si hay errores.
    async function createShaderModule(device, code, label = 'shader') {
      assertObject(device, 'createShaderModule: device');
      if (typeof device.createShaderModule !== 'function') {
        throw new Error('createShaderModule: device sin createShaderModule');
      }
      if (typeof code !== 'string' || code.length === 0) {
        throw new Error(`createShaderModule: código WGSL vacío para '${label}'`);
      }
      const module = device.createShaderModule({ label, code });
      if (module === null || typeof module !== 'object') {
        throw new Error(`createShaderModule: módulo WGSL inválido para '${label}'`);
      }
      if (typeof module.getCompilationInfo === 'function') {
        const info = await module.getCompilationInfo();
        const messages = info && Array.isArray(info.messages) ? info.messages : [];
        const errors = messages.filter((m) => m.type === 'error');
        if (errors.length > 0) {
          const log = errors.map((m) => `${m.lineNum}:${m.linePos} ${m.message}`).join(' | ');
          throw new Error(`createShaderModule: compilación WGSL fallida en '${label}' — ${log}`);
        }
      }
      return module;
    }

    // Pipeline de render full-screen (triangle-list, sin vertex buffer).
    async function createRenderProgram(gpu, code, opts = {}) {
      assertObject(gpu, 'createRenderProgram: gpu');
      assertObject(gpu.device, 'createRenderProgram: gpu.device');
      if (typeof gpu.device.createRenderPipeline !== 'function') {
        throw new Error('createRenderProgram: device sin createRenderPipeline');
      }
      if (opts === null || typeof opts !== 'object' || Array.isArray(opts)) {
        throw new Error('createRenderProgram: opts debe ser un objeto');
      }
      const label = opts.label === undefined ? 'render' : String(opts.label);
      const vertexEntry = opts.vertexEntry === undefined ? 'vs' : opts.vertexEntry;
      const fragmentEntry = opts.fragmentEntry === undefined ? 'fs' : opts.fragmentEntry;
      const format = opts.format === undefined ? 'rgba16float' : opts.format;
      if (typeof vertexEntry !== 'string' || vertexEntry.length === 0) {
        throw new Error(`createRenderProgram: vertexEntry inválido en '${label}'`);
      }
      if (typeof fragmentEntry !== 'string' || fragmentEntry.length === 0) {
        throw new Error(`createRenderProgram: fragmentEntry inválido en '${label}'`);
      }
      if (typeof format !== 'string' || format.length === 0) {
        throw new Error(`createRenderProgram: format inválido en '${label}'`);
      }
      const module = await createShaderModule(gpu.device, code, label);
      const descriptor = {
        label,
        layout: 'auto',
        vertex: { module, entryPoint: vertexEntry },
        fragment: { module, entryPoint: fragmentEntry, targets: [{ format }] },
        primitive: { topology: 'triangle-list' },
      };
      const pipeline = gpu.device.createRenderPipeline(descriptor);
      if (pipeline === null || typeof pipeline !== 'object') {
        throw new Error(`createRenderProgram: pipeline inválido en '${label}'`);
      }
      return Object.freeze({ label, module, pipeline });
    }

    // Pipeline de uniforms: buffer único con layout WGSL, set() tipado fail-fast
    // (NaN/Infinity rechazados) y flush() que sube los datos con queue.writeBuffer.
    function uniformPipeline(gpu, program, spec) {
      assertObject(gpu, 'uniformPipeline: gpu');
      assertObject(gpu.device, 'uniformPipeline: gpu.device');
      if (typeof gpu.device.createBuffer !== 'function') {
        throw new Error('uniformPipeline: device sin createBuffer');
      }
      if (program === null || typeof program !== 'object' || program.pipeline === undefined) {
        throw new Error(`uniformPipeline: programa inválido, recibido: ${String(program)}`);
      }
      const layout = uniformLayout(spec);
      const buffer = gpu.device.createBuffer({
        label: 'uniforms',
        size: layout.size,
        usage: GPU_USAGE.UNIFORM | GPU_USAGE.BUFFER_COPY_DST,
      });
      if (buffer === null || typeof buffer !== 'object') {
        throw new Error('uniformPipeline: buffer de uniforms inválido');
      }
      const data = new ArrayBuffer(layout.size);
      const f32 = new Float32Array(data);
      const i32 = new Int32Array(data);
      const names = Object.freeze(Object.keys(layout.fields));
      let dirty = true;

      function writeField(name, value) {
        const meta = layout.fields[name];
        const byteOffset = meta.offset;
        const index = byteOffset / 4;
        switch (meta.type) {
          case 'f1':
            if (typeof value !== 'number' || !Number.isFinite(value)) {
              throw new Error(`uniform '${name}' (f1): se esperaba número finito, recibido: ${String(value)}`);
            }
            f32[index] = value;
            break;
          case 'i1':
            if (typeof value !== 'number' || !Number.isInteger(value)) {
              throw new Error(`uniform '${name}' (i1): se esperaba entero, recibido: ${String(value)}`);
            }
            i32[index] = value;
            break;
          case 'v2':
          case 'v3':
          case 'v4':
          case 'm3':
          case 'm4': {
            const expected = meta.type === 'v2' ? 2 : meta.type === 'v3' ? 3 : meta.type === 'v4' ? 4 : meta.type === 'm3' ? 9 : 16;
            if (!Array.isArray(value) && !(value instanceof Float32Array)) {
              throw new Error(`uniform '${name}' (${meta.type}): se esperaba array, recibido: ${String(value)}`);
            }
            if (value.length !== expected) {
              throw new Error(`uniform '${name}' (${meta.type}): se esperaban ${expected} componentes, recibidos ${value.length}`);
            }
            for (let i = 0; i < value.length; i += 1) {
              if (!(typeof value[i] === 'number' && Number.isFinite(value[i]))) {
                throw new Error(`uniform '${name}' (${meta.type}): componente ${i} no finito: ${String(value[i])}`);
              }
            }
            if (meta.type === 'm3') {
              // mat3x3<f32>: 3 columnas vec3 con stride 16 bytes (4 floats) en uniform.
              for (let c = 0; c < 3; c += 1) {
                f32[index + c * 4] = value[c * 3];
                f32[index + c * 4 + 1] = value[c * 3 + 1];
                f32[index + c * 4 + 2] = value[c * 3 + 2];
                f32[index + c * 4 + 3] = 0;
              }
            } else {
              for (let i = 0; i < value.length; i += 1) f32[index + i] = value[i];
            }
            break;
          }
          default:
            throw new Error(`uniformPipeline: tipo no soportado '${meta.type}'`);
        }
      }

      function set(name, value) {
        if (!Object.hasOwn(layout.fields, name)) {
          throw new Error(`uniformPipeline: uniform '${name}' no declarado en la spec`);
        }
        writeField(name, value);
        dirty = true;
      }

      function use() { /* WebGPU: el pipeline se liga en el render pass */ }

      function flush() {
        if (!dirty) return;
        if (typeof gpu.device.queue?.writeBuffer !== 'function') {
          throw new Error('uniformPipeline: device.queue sin writeBuffer');
        }
        gpu.device.queue.writeBuffer(buffer, 0, data, 0, layout.size);
        dirty = false;
      }

      function bindGroup(groupIndex = 0, entries = null) {
        const layoutGroup = program.pipeline.getBindGroupLayout(groupIndex);
        const bindings = entries === null
          ? [{ binding: 0, resource: { buffer } }]
          : entries;
        return gpu.device.createBindGroup({
          label: 'uniform-bind-group',
          layout: layoutGroup,
          entries: bindings,
        });
      }

      return Object.freeze({
        names, set, use, flush, bindGroup, buffer, layout,
        get raw() { return f32.slice(); },
        rawBytes() { return data.slice(0); },
      });
    }

    // Crea un bind group para un pipeline auto-layout.
    function createBindGroup(gpu, program, entries) {
      assertObject(gpu, 'createBindGroup: gpu');
      assertObject(gpu.device, 'createBindGroup: gpu.device');
      if (program === null || typeof program !== 'object' || program.pipeline === undefined) {
        throw new Error('createBindGroup: programa inválido');
      }
      if (!Array.isArray(entries) || entries.length === 0) {
        throw new Error('createBindGroup: entries debe ser un array no vacío');
      }
      const layout = program.pipeline.getBindGroupLayout(0);
      return gpu.device.createBindGroup({ label: 'bind-group', layout, entries });
    }

    function assertTargetSize(width, height) {
      if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
        throw new Error(`target: dimensiones inválidas (${String(width)}×${String(height)})`);
      }
    }

    // Render target offscreen (textura + vista); HDR rgba16float por defecto.
    function createRenderTarget(gpu, width, height, format = 'rgba16float', label = 'render-target') {
      assertObject(gpu, 'createRenderTarget: gpu');
      assertObject(gpu.device, 'createRenderTarget: gpu.device');
      if (typeof gpu.device.createTexture !== 'function') {
        throw new Error('createRenderTarget: device sin createTexture');
      }
      assertTargetSize(width, height);
      if (typeof format !== 'string' || format.length === 0) {
        throw new Error(`createRenderTarget: format inválido: ${String(format)}`);
      }
      const texture = gpu.device.createTexture({
        label,
        size: { width, height, depthOrArrayLayers: 1 },
        format,
        usage: GPU_USAGE.TEXTURE_BINDING | GPU_USAGE.RENDER_ATTACHMENT | GPU_USAGE.TEXTURE_COPY_SRC,
      });
      const view = texture.createView();
      return { texture, view, width, height, format };
    }

    function destroyRenderTarget(target) {
      if (target && target.texture && typeof target.texture.destroy === 'function') {
        target.texture.destroy();
      }
    }

    function createLinearSampler(device) {
      assertObject(device, 'createLinearSampler: device');
      if (typeof device.createSampler !== 'function') {
        throw new Error('createLinearSampler: device sin createSampler');
      }
      return device.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
        addressModeU: 'clamp-to-edge',
        addressModeV: 'clamp-to-edge',
      });
    }

    // Render pass full-screen con clear a negro; devuelve el GPURenderPassEncoder.
    function beginFullscreenPass(encoder, view) {
      assertObject(encoder, 'beginFullscreenPass: encoder');
      if (view === null || typeof view !== 'object') {
        throw new Error('beginFullscreenPass: view de render target inválida');
      }
      return encoder.beginRenderPass({
        colorAttachments: [{
          view,
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: 'clear',
          storeOp: 'store',
        }],
      });
    }

    // Decodifica half-float IEEE 754 (16 bits) a número JS.
    function halfToFloat(h) {
      const sign = (h & 0x8000) === 0 ? 1 : -1;
      const exp = (h >> 10) & 0x1f;
      const frac = h & 0x03ff;
      if (exp === 0) return sign * (frac / 1024) * 2 ** (-14);
      if (exp === 31) return frac === 0 ? sign * Infinity : Number.NaN;
      return sign * (1 + frac / 1024) * 2 ** (exp - 15);
    }

    // Readback de una textura a memoria CPU (bytesPerRow alineado a 256).
    async function readTexture(gpu, texture, width, height, format) {
      assertObject(gpu, 'readTexture: gpu');
      assertObject(gpu.device, 'readTexture: gpu.device');
      if (texture === null || typeof texture !== 'object') {
        throw new Error('readTexture: textura inválida');
      }
      assertTargetSize(width, height);
      if (format !== 'rgba16float' && format !== 'rgba8unorm' && format !== 'bgra8unorm') {
        throw new Error(`readTexture: format no soportado '${String(format)}'`);
      }
      const bytesPerTexel = format === 'rgba16float' ? 8 : 4;
      const bytesPerRow = Math.ceil((width * bytesPerTexel) / 256) * 256;
      const size = bytesPerRow * height;
      const buffer = gpu.device.createBuffer({
        label: 'readback',
        size,
        usage: GPU_USAGE.BUFFER_COPY_DST | GPU_USAGE.MAP_READ,
      });
      const encoder = gpu.device.createCommandEncoder({ label: 'readback' });
      encoder.copyTextureToBuffer(
        { texture },
        { buffer, bytesPerRow, rowsPerImage: height },
        { width, height, depthOrArrayLayers: 1 },
      );
      if (typeof gpu.device.queue?.submit !== 'function') {
        throw new Error('readTexture: device.queue sin submit');
      }
      gpu.device.queue.submit([encoder.finish()]);
      if (typeof buffer.mapAsync !== 'function') {
        throw new Error('readTexture: buffer sin mapAsync');
      }
      await buffer.mapAsync(MAP_READ);
      const mapped = new Uint8Array(buffer.getMappedRange());
      const data = mapped.slice();
      buffer.unmap();
      if (typeof buffer.destroy === 'function') buffer.destroy();
      return Object.freeze({ data, bytesPerRow, width, height, format });
    }

    __exports["createGPUContext"] = createGPUContext;
    __exports["createShaderModule"] = createShaderModule;
    __exports["createRenderProgram"] = createRenderProgram;
    __exports["uniformPipeline"] = uniformPipeline;
    __exports["createBindGroup"] = createBindGroup;
    __exports["createRenderTarget"] = createRenderTarget;
    __exports["destroyRenderTarget"] = destroyRenderTarget;
    __exports["createLinearSampler"] = createLinearSampler;
    __exports["beginFullscreenPass"] = beginFullscreenPass;
    __exports["halfToFloat"] = halfToFloat;
    __exports["readTexture"] = readTexture;
  };
  __modules["physics/spectrum.js"] = function (__req, __exports) {
    "use strict";
    // Referencia física de color de cuerpo negro por banda visible (T16.1): integra B_λ(T)
    // contra las funciones de matching CIE (aprox. Wyman et al. 2013) → XYZ → sRGB lineal.
    // Módulo puro (A1/A3); ancla numérica de la versión GLSL barata (shaders.js, T16.2).
    const {H_PLANCK, C_LIGHT, K_BOLTZ, VIS_BAND_MIN_NM, VIS_BAND_MAX_NM} = __req('physics/config.js');

    // B_λ(T) [W·sr⁻¹·m⁻³]; λ entrada en nm (práctica), exp clampeado contra desborda.
    function planckSpectralRadiance(lambdaNm, T) {
      const l = lambdaNm * 1e-9;
      const x = (H_PLANCK * C_LIGHT) / (l * K_BOLTZ * Math.max(T, 1));
      return (2 * H_PLANCK * C_LIGHT * C_LIGHT) / (l * l * l * l * l) / (Math.exp(Math.min(x, 700)) - 1);
    }

    // Gaussiana troceada de Wyman et al. (2013): σ distinto a izquierda/derecha de μ.
    function wg(x, mu, s1, s2) {
      const s = x < mu ? s1 : s2;
      const t = (x - mu) / s;
      return Math.exp(-0.5 * t * t);
    }

    // Funciones de matching CIE 1931 (aprox. Wyman), λ en nm.
    function cieX(lambdaNm) {
      return 1.056 * wg(lambdaNm, 599.8, 37.9, 31.0)
        + 0.362 * wg(lambdaNm, 442.0, 16.0, 26.7)
        - 0.065 * wg(lambdaNm, 501.1, 20.4, 26.2);
    }
    function cieY(lambdaNm) {
      return 0.821 * wg(lambdaNm, 568.8, 46.9, 40.5)
        + 0.286 * wg(lambdaNm, 530.9, 16.3, 31.1);
    }
    function cieZ(lambdaNm) {
      return 1.217 * wg(lambdaNm, 437.0, 11.8, 36.0)
        + 0.681 * wg(lambdaNm, 459.0, 26.0, 13.8);
    }

    // XYZ = ∫ B_λ(T)·cmf(λ) dλ sobre la banda visible (Simpson, N intervalo par). Ancla de T16.1.
    function planckBandXYZ(T, N = 400) {
      const a = VIS_BAND_MIN_NM;
      const b = VIS_BAND_MAX_NM;
      const step = (b - a) / N;
      let X = 0;
      let Y = 0;
      let Z = 0;
      for (let i = 0; i <= N; i += 1) {
        const l = a + i * step;
        const w = i === 0 || i === N ? 1 : (i % 2 ? 4 : 2);
        const B = planckSpectralRadiance(l, T);
        X += w * B * cieX(l);
        Y += w * B * cieY(l);
        Z += w * B * cieZ(l);
      }
      const s = step / 3;
      return [X * s, Y * s, Z * s];
    }

    // Matriz XYZ → sRGB lineal (D65 estándar); fuente única consumida también por
    // la generación GLSL de shaders.js (T16.2).
    const SRGB_MATRIX_D65 = Object.freeze([
      Object.freeze([3.2404542, -1.5371385, -0.4985314]),
      Object.freeze([-0.9692660, 1.8760108, 0.0415560]),
      Object.freeze([0.0556434, -0.2040259, 1.0572252]),
    ]);

    // XYZ → sRGB lineal.
    function xyzToLinearSRGB(xyz) {
      const X = xyz[0];
      const Y = xyz[1];
      const Z = xyz[2];
      const m = SRGB_MATRIX_D65;
      return [
        m[0][0] * X + m[0][1] * Y + m[0][2] * Z,
        m[1][0] * X + m[1][1] * Y + m[1][2] * Z,
        m[2][0] * X + m[2][1] * Y + m[2][2] * Z,
      ];
    }

    // sRGB lineal normalizado por el máximo (contrato de hue; la intensidad se escala fuera).
    function planckBandRGB(T, N = 400) {
      const rgb = xyzToLinearSRGB(planckBandXYZ(T, N));
      const m = Math.max(rgb[0], rgb[1], rgb[2], 1e-12);
      return [rgb[0] / m, rgb[1] / m, rgb[2] / m];
    }
    __exports["planckSpectralRadiance"] = planckSpectralRadiance;
    __exports["cieX"] = cieX;
    __exports["cieY"] = cieY;
    __exports["cieZ"] = cieZ;
    __exports["planckBandXYZ"] = planckBandXYZ;
    __exports["SRGB_MATRIX_D65"] = SRGB_MATRIX_D65;
    __exports["xyzToLinearSRGB"] = xyzToLinearSRGB;
    __exports["planckBandRGB"] = planckBandRGB;
  };
  __modules["render/render.js"] = function (__req, __exports) {
    "use strict";
    // Composición de escena (T3.6): render por frame desde snapshot de solo lectura; cero estado de juego (A1), sin DOM.

    const {M, RS, RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_ESCAPE_R, RENDER_DPR_CAP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, DISK_GAIN, STAR_BG_DENSITY, STAR_BG_GAIN, NEBULA_STRENGTH, CAM_POS, CAM_WORLD_UP, KERR_A_STAR, KERR_A_STAR_MAX} = __req('physics/config.js');
    const {assertVec3} = __req('physics/checks.js');
    const {vSub, vCross, vNormOrZero} = __req('physics/vec.js');
    const {horizonR: kerrHorizonR} = __req('physics/kerr.js');
    // uRedshift/uStretch llegan por view (nivel de captura, T5.3b): estado de frame, no constantes de escena.

    // Spec de uniforms de la escena (fuente única con el pipeline).
    const SCENE_UNIFORMS = Object.freeze({
      uCamPos: 'v3',
      uCamBasis: 'm3',
      uM: 'f1',
      uHorizonR: 'f1',
      uFocal: 'f1',
      uEscapeR: 'f1',
      uSteps: 'i1',
      uResolution: 'v2',
      uStarDensity: 'f1',
      uStarBgDensity: 'f1',
      uStarBgGain: 'f1',
      uNebula: 'f1',
      uRedshift: 'f1',
      uStretch: 'f1',
      uDiskIn: 'f1',
      uDiskOut: 'f1',
      uDiskView: 'f1',
      uDiskTemp: 'f1',
      uDiskGain: 'f1',
      uTime: 'f1',
      uLens: 'f1',
      uGrav: 'f1',
      uSpin: 'f1', // spin adimensional a* de Kerr (T20.3): 0 = Schwarzschild (rama explícita)
    });

    // Base de cámara column-major (right | up | forward; REP-103: forward hacia el objetivo).
    function cameraBasis(camPos, worldUp = CAM_WORLD_UP) {
      assertVec3('cameraBasis: camPos', camPos);
      assertVec3('cameraBasis: worldUp', worldUp);
      const fwd = vNormOrZero(vSub([0, 0, 0], camPos)); // objetivo = origen
      const right = vNormOrZero(vCross(fwd, worldUp));
      if (!Number.isFinite(right[0]) || (right[0] === 0 && right[1] === 0 && right[2] === 0)) {
        throw new Error('cameraBasis: cámara paralela al worldUp (base degenerada)');
      }
      const up = vCross(right, fwd);
      // Canonicalización -0 -> 0 (convención del oráculo) en los cross products.
      const nz = (x) => (x === 0 ? 0 : x);
      return Object.freeze([
        nz(right[0]), nz(right[1]), nz(right[2]),
        nz(up[0]), nz(up[1]), nz(up[2]),
        nz(fwd[0]), nz(fwd[1]), nz(fwd[2]),
      ]);
    }

    // Posición de cámara según modo: 'ship' = nave del snapshot; 'free' = cámara libre. Solo lectura.
    function cameraFromSnapshot(snapshot, mode = 'free', freePos = CAM_POS) {
      if (snapshot === null || typeof snapshot !== 'object') {
        throw new Error(`cameraFromSnapshot: snapshot inválido, recibido: ${String(snapshot)}`);
      }
      if (mode === 'ship') {
        const ship = snapshot.ship;
        if (ship === null || typeof ship !== 'object' || ship.pos === undefined) {
          throw new Error('cameraFromSnapshot: modo ship exige snapshot.ship.pos');
        }
        return ship.pos;
      }
      if (mode !== 'free') {
        throw new Error(`cameraFromSnapshot: modo desconocido '${String(mode)}' (esperados: ship|free)`);
      }
      return freePos;
    }

    // Resolución de frame en píxeles de dispositivo: CSS x DPR con tope (RENDER_DPR_CAP); enteros >= 1.
    function frameSize(cssWidth, cssHeight, dpr) {
      for (const [name, v] of [['cssWidth', cssWidth], ['cssHeight', cssHeight], ['dpr', dpr]]) {
        if (!(typeof v === 'number' && Number.isFinite(v) && v > 0)) {
          throw new Error(`frameSize: ${name} debe ser finito y > 0, recibido: ${String(v)}`);
        }
      }
      const scale = Math.min(dpr, RENDER_DPR_CAP);
      const width = Math.max(1, Math.round(cssWidth * scale));
      const height = Math.max(1, Math.round(cssHeight * scale));
      return Object.freeze({ width, height });
    }

    // Dibuja un frame de la escena: arma los uniforms de escena vía pipeline; steps clampeado a [1, RENDER_STEPS_CAP].
    function drawFrame(pipeline, view) {
      if (pipeline === null || typeof pipeline !== 'object'
          || typeof pipeline.use !== 'function' || typeof pipeline.set !== 'function') {
        throw new Error('drawFrame: pipeline inválido (use uniformPipeline de gpu.js)');
      }
      if (view === null || typeof view !== 'object') {
        throw new Error(`drawFrame: view inválido, recibido: ${String(view)}`);
      }
      const { camPos, width, height } = view;
      assertVec3('drawFrame: camPos', camPos);
      let basis = null;
      if (view.basis !== undefined) {
        if (!Array.isArray(view.basis) || view.basis.length !== 9) {
          throw new Error('drawFrame: view.basis debe ser mat3 (9 componentes)');
        }
        for (let i = 0; i < 9; i += 1) {
          if (!(typeof view.basis[i] === 'number' && Number.isFinite(view.basis[i]))) {
            throw new Error(`drawFrame: view.basis[${i}] no finito: ${String(view.basis[i])}`);
          }
        }
        basis = view.basis;
      }
      if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
        throw new Error(`drawFrame: resolution inválida (${String(width)}×${String(height)})`);
      }
      const stepsRaw = view.steps === undefined ? RENDER_STEPS : view.steps;
      if (!Number.isInteger(stepsRaw) || stepsRaw < 1) {
        throw new Error(`drawFrame: steps inválido: ${String(stepsRaw)}`);
      }
      const steps = Math.min(stepsRaw, RENDER_STEPS_CAP);
      const diskView = view.diskView === undefined ? 0 : view.diskView;
      if (diskView !== 0 && diskView !== 1) {
        throw new Error(`drawFrame: diskView debe ser 0 o 1, recibido: ${String(diskView)}`);
      }
      // Nivel de captura (T5.3b): [0,1]; default 0 (vuelo normal, baseline intacto).
      const redshift = view.redshift === undefined ? 0 : view.redshift;
      if (!(typeof redshift === 'number' && Number.isFinite(redshift) && redshift >= 0 && redshift <= 1)) {
        throw new Error(`drawFrame: redshift debe ser número en [0,1], recibido: ${String(redshift)}`);
      }
      const stretch = view.stretch === undefined ? 0 : view.stretch;
      if (!(typeof stretch === 'number' && Number.isFinite(stretch) && stretch >= 0 && stretch <= 1)) {
        throw new Error(`drawFrame: stretch debe ser número en [0,1], recibido: ${String(stretch)}`);
      }
      // Tiempo de escena (T11.3): finito ≥ 0; default 0 (patrón de disco estático).
      const time = view.time === undefined ? 0 : view.time;
      if (!(typeof time === 'number' && Number.isFinite(time) && time >= 0)) {
        throw new Error(`drawFrame: time debe ser finito ≥ 0, recibido: ${String(time)}`);
      }
      // Modos de comparación (T15.6b): 0/1 estrictos; default 1 = comportamiento
      // canónico (cielo lensado + gravedad GR). Ramas del shader; la física pura no cambia.
      const lens = view.lens === undefined ? 1 : view.lens;
      if (lens !== 0 && lens !== 1) {
        throw new Error(`drawFrame: lens debe ser 0 o 1, recibido: ${String(lens)}`);
      }
      const grav = view.grav === undefined ? 1 : view.grav;
      if (grav !== 0 && grav !== 1) {
        throw new Error(`drawFrame: grav debe ser 0 o 1, recibido: ${String(grav)}`);
      }
      // Spin de Kerr (T20.3): a* ∈ [0, KERR_A_STAR_MAX]; default KERR_A_STAR (0 = Schwarzschild).
      // a*=0 ⇒ rama explícita (uHorizonR = RS): bit-idéntico al baseline.
      const spin = view.spin === undefined ? KERR_A_STAR : view.spin;
      if (!(typeof spin === 'number' && Number.isFinite(spin) && spin >= 0 && spin <= KERR_A_STAR_MAX)) {
        throw new Error(`drawFrame: spin debe ser finito en [0, ${KERR_A_STAR_MAX}], recibido: ${String(spin)}`);
      }
      const horizonR = spin === 0 ? RS : kerrHorizonR(spin, M);
      // T20.4b: el anillo de render es fijo [DISK_INNER_R, DISK_OUTER_R] para todo spin.
      // ISCO_pro(a*)→M en a*→1 habría anclado el pico NT (49/36)·rIn dentro de la sombra y
      // enfriado el anillo visible a ~1.2–1.8 kK (cola Wien ⇒ emisión visible ≈ 0). El spin
      // actúa sobre la geodésica (sombra/lente/Doppler); ISCO_pro queda como referencia física.
      const diskIn = DISK_INNER_R;

      pipeline.use();
      pipeline.set('uCamPos', camPos);
      pipeline.set('uCamBasis', basis === null ? cameraBasis(camPos) : basis);
      pipeline.set('uM', M);
      pipeline.set('uHorizonR', horizonR); // r_h(a*) (T20.3); a*=0 ⇒ RS exacto
      pipeline.set('uFocal', RENDER_FOCAL);
      pipeline.set('uEscapeR', RENDER_ESCAPE_R);
      pipeline.set('uSteps', steps);
      pipeline.set('uResolution', [width, height]);
      pipeline.set('uStarDensity', STAR_DENSITY);
      // Fondo estelar + nebula (T5.2 → T15.1): densidad/ganancia de las dos capas; nebula apagada por defecto.
      pipeline.set('uStarBgDensity', STAR_BG_DENSITY);
      pipeline.set('uStarBgGain', STAR_BG_GAIN);
      pipeline.set('uNebula', NEBULA_STRENGTH);
      pipeline.set('uRedshift', redshift);
      pipeline.set('uStretch', stretch);
      pipeline.set('uDiskIn', diskIn); // anillo de render fijo DISK_INNER_R (T20.4b)
      pipeline.set('uDiskOut', DISK_OUTER_R);
      pipeline.set('uDiskView', diskView);
      pipeline.set('uDiskTemp', DISK_T_PEAK);
      pipeline.set('uDiskGain', DISK_GAIN);
      // Tiempo de escena (T11.3): advección del disco; 0 = patrón estático.
      pipeline.set('uTime', time);
      // Modos de comparación (T15.6b): cielo lensado/rectilíneo y GR/Newton.
      pipeline.set('uLens', lens);
      pipeline.set('uGrav', grav);
      // Spin de Kerr (T20.3): a* despachado al shader (rama gravitomagnética uSpin>0).
      pipeline.set('uSpin', spin);
    }

    __exports["SCENE_UNIFORMS"] = SCENE_UNIFORMS;
    __exports["cameraBasis"] = cameraBasis;
    __exports["cameraFromSnapshot"] = cameraFromSnapshot;
    __exports["frameSize"] = frameSize;
    __exports["drawFrame"] = drawFrame;
  };
  __modules["render/wgsl.js"] = function (__req, __exports) {
    "use strict";
    // Fuentes WGSL canónicas de la escena y post-proceso (W2.2) + constructores de
    // struct uniform desde el layout de gpu.js. Módulo puro: WGSL como texto.
    const {STAR_VIS_MIN: STAR_MIN, STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_AMP_MIN, PARTICLE_SCALE, PARTICLE_OCC, PARTICLE_RADIUS, PARTICLE_AMP, VIS_BAND_MIN_NM, VIS_BAND_MAX_NM, PLANCK_QUAD_N, PLANCK_T_FLOOR, PLANCK_X_CLAMP, PLANCK_NORM_FLOOR, DISK_TEMP_NODE, DISK_TEMP_W_EDGE, DISK_TEMP_W_MID, CLOUD_FREQ, CLOUD_WARP, CLOUD_LO, CLOUD_HI, CLOUD_RHO_FLOOR, CLOUD_EMIT_NORM, DISK_ADV_RC, DISK_ADV_WCAP, HOTSPOT_N, HOTSPOT_AMP, HOTSPOT_SIGMA, HOTSPOT_SEED, DOPPLER_SIGMA, H_PLANCK, C_LIGHT, K_BOLTZ, RENDER_DT_COEFF, RENDER_DT_MIN, RENDER_DT_MAX, DISK_ZMAX, DISK_VOL_SAMPLES, DISK_H_SCALE, DISK_KAPPA, HDR_BLOOM_SIGMA} = __req('physics/config.js');
    const {cieX, cieY, cieZ, SRGB_MATRIX_D65} = __req('physics/spectrum.js');
    const {uniformLayout} = __req('render/uniforms.js');
    const {SCENE_UNIFORMS} = __req('render/render.js');

    const HASH_WGSL = `
    fn hash13(p_in: vec3<f32>) -> f32 {
      var p = fract(p_in * 0.1031);
      p += dot(p, p.zyx + vec3<f32>(31.32));
      return fract((p.x + p.y) * p.z);
    }
    `;

    const STAR_WGSL = `
    fn starLayer(dir: vec3<f32>, density: f32) -> vec3<f32> {
      let p = dir * density;
      let cell = floor(p);
      let f = p - cell;
      let sp = vec3<f32>(hash13(cell + vec3<f32>(11.0)), hash13(cell + vec3<f32>(27.0)), hash13(cell + vec3<f32>(43.0)));
      let d = length(f - sp);
      let vis = hash13(cell + vec3<f32>(3.0));
      let on = step(${STAR_MIN.toFixed(3)}, vis);
      let u = (vis - ${STAR_MIN.toFixed(3)}) / ${(1 - STAR_MIN).toFixed(3)};
      let rad = ${STAR_SIZE_MAX.toFixed(4)} - (${STAR_SIZE_MAX.toFixed(4)} - ${STAR_SIZE_MIN.toFixed(4)}) * u;
      let core = 1.0 - smoothstep(0.0, rad, d);
      var tint = mix(vec3<f32>(1.00, 0.55, 0.35), vec3<f32>(1.00, 0.78, 0.55), smoothstep(0.00, 0.25, u));
      tint = mix(tint, vec3<f32>(1.00, 0.95, 0.85), smoothstep(0.25, 0.50, u));
      tint = mix(tint, vec3<f32>(0.88, 0.93, 1.00), smoothstep(0.50, 0.75, u));
      tint = mix(tint, vec3<f32>(0.72, 0.82, 1.00), smoothstep(0.75, 1.00, u));
      let amp = ${STAR_AMP_MIN.toFixed(3)} + ${(1 - STAR_AMP_MIN).toFixed(3)} * u;
      return on * core * core * tint * amp;
    }
    `;

    const NEBULA_WGSL = `
    fn nebula(dir: vec3<f32>) -> vec3<f32> {
      var amp = 1.0;
      var freq = 2.0;
      var norm = 0.0;
      var acc = vec3<f32>(0.0);
      for (var i: i32 = 0; i < 3; i = i + 1) {
        let p = dir * freq;
        let c = floor(p);
        let f0 = p - c;
        let f = f0 * f0 * (3.0 - 2.0 * f0);
        let n000 = hash13(c + vec3<f32>(0.0, 0.0, 0.0) + vec3<f32>(71.0));
        let n100 = hash13(c + vec3<f32>(1.0, 0.0, 0.0) + vec3<f32>(71.0));
        let n010 = hash13(c + vec3<f32>(0.0, 1.0, 0.0) + vec3<f32>(71.0));
        let n110 = hash13(c + vec3<f32>(1.0, 1.0, 0.0) + vec3<f32>(71.0));
        let n001 = hash13(c + vec3<f32>(0.0, 0.0, 1.0) + vec3<f32>(71.0));
        let n101 = hash13(c + vec3<f32>(1.0, 0.0, 1.0) + vec3<f32>(71.0));
        let n011 = hash13(c + vec3<f32>(0.0, 1.0, 1.0) + vec3<f32>(71.0));
        let n111 = hash13(c + vec3<f32>(1.0, 1.0, 1.0) + vec3<f32>(71.0));
        let n = mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
                    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
        let tint = mix(vec3<f32>(0.30, 0.40, 0.85), vec3<f32>(0.75, 0.35, 0.70), n);
        acc += amp * n * tint;
        norm += amp;
        amp *= 0.5;
        freq *= 2.0;
      }
      return acc / norm;
    }
    `;

    const CAPTURE_WGSL = `
    fn stretchNdc(ndc_in: vec2<f32>, stretch: f32) -> vec2<f32> {
      let m = length(ndc_in);
      return ndc_in * (1.0 + stretch * 0.8 * (1.0 - min(m, 1.0)));
    }

    fn redshiftDisk(em: vec3<f32>, redshift: f32) -> vec3<f32> {
      return em * mix(vec3<f32>(1.0), vec3<f32>(1.0, 0.15, 0.08), redshift);
    }
    `;

    const PLANCK_C1_PER_NM = 2 * H_PLANCK * C_LIGHT * C_LIGHT * 1e36;
    const PLANCK_C2_NM_K = (H_PLANCK * C_LIGHT) / K_BOLTZ * 1e9;

    const PLANCK_QUAD = (() => {
      const N = PLANCK_QUAD_N;
      const step = (VIS_BAND_MAX_NM - VIS_BAND_MIN_NM) / N;
      const c2l = [];
      const K = [[], [], []];
      const cmfs = [cieX, cieY, cieZ];
      for (let i = 0; i <= N; i += 1) {
        const l = VIS_BAND_MIN_NM + i * step;
        const w = (i === 0 || i === N ? 1 : (i % 2 ? 4 : 2)) * step / 3;
        c2l.push(PLANCK_C2_NM_K / l);
        for (let c = 0; c < 3; c += 1) K[c].push(w * cmfs[c](l) * PLANCK_C1_PER_NM / l ** 5);
      }
      return Object.freeze({
        c2l: Object.freeze(c2l),
        K: Object.freeze(K.map((row) => Object.freeze(row))),
      });
    })();

    const wgslNum = (v) => v.toExponential(9);
    const DOPPLER_EM = Math.exp(-DOPPLER_SIGMA).toFixed(6);
    const DOPPLER_EP = Math.exp(DOPPLER_SIGMA).toFixed(6);

    const PLANCK_BAND_WGSL = (() => {
      const N = PLANCK_QUAD_N;
      const c2lRows = [];
      for (let i = 0; i <= N; i += 4) c2lRows.push('  ' + PLANCK_QUAD.c2l.slice(i, i + 4).map(wgslNum).join(', '));
      const klRows = [];
      for (let i = 0; i <= N; i += 1) {
        klRows.push(`  ${wgslNum(PLANCK_QUAD.K[0][i])}, ${wgslNum(PLANCK_QUAD.K[1][i])}, ${wgslNum(PLANCK_QUAD.K[2][i])},`);
      }
      const m = SRGB_MATRIX_D65;
      return `var<private> C2L: array<f32, ${N + 1}> = array<f32, ${N + 1}>(
    ${c2lRows.join(',\n')}
    );
    var<private> KL: array<f32, ${3 * (N + 1)}> = array<f32, ${3 * (N + 1)}>(
    ${klRows.join('\n')}
    );
    fn planckBand(T: f32) -> vec3<f32> {
      let t = max(T, ${PLANCK_T_FLOOR.toFixed(1)});
      let invT = 1.0 / t;
      var xyz = vec3<f32>(0.0);
      for (var i: i32 = 0; i <= ${N}; i = i + 1) {
        let x = min(C2L[i] * invT, ${PLANCK_X_CLAMP.toFixed(1)});
        let b = 1.0 / (exp(x) - 1.0);
        xyz += vec3<f32>(KL[i * 3], KL[i * 3 + 1], KL[i * 3 + 2]) * b;
      }
      let srgb = vec3<f32>(
        ${wgslNum(m[0][0])} * xyz.x + ${wgslNum(m[0][1])} * xyz.y + ${wgslNum(m[0][2])} * xyz.z,
        ${wgslNum(m[1][0])} * xyz.x + ${wgslNum(m[1][1])} * xyz.y + ${wgslNum(m[1][2])} * xyz.z,
        ${wgslNum(m[2][0])} * xyz.x + ${wgslNum(m[2][1])} * xyz.y + ${wgslNum(m[2][2])} * xyz.z);
      return srgb / max(max(srgb.r, max(srgb.g, srgb.b)), ${wgslNum(PLANCK_NORM_FLOOR)});
    }
    `;
    })();

    const DISK_WGSL = `
    fn vnoise2(p_in: vec2<f32>) -> f32 {
      let c = floor(p_in);
      let f0 = p_in - c;
      let f = f0 * f0 * (3.0 - 2.0 * f0);
      let a = hash13(vec3<f32>(c, 3.0));
      let b = hash13(vec3<f32>(c + vec2<f32>(1.0, 0.0), 3.0));
      let d = hash13(vec3<f32>(c + vec2<f32>(0.0, 1.0), 3.0));
      let e = hash13(vec3<f32>(c + vec2<f32>(1.0, 1.0), 3.0));
      return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
    }

    fn fbm2(p_in: vec2<f32>) -> f32 {
      var amp = 0.5;
      var sum = 0.0;
      var norm = 0.0;
      var p = p_in;
      for (var i: i32 = 0; i < 3; i = i + 1) {
        sum += amp * vnoise2(p);
        norm += amp;
        p = p * 2.03 + vec2<f32>(17.1);
        amp *= 0.5;
      }
      return sum / norm;
    }

    fn vnoise3(p_in: vec3<f32>) -> f32 {
      let c = floor(p_in);
      let f0 = p_in - c;
      let f = f0 * f0 * (3.0 - 2.0 * f0);
      let n0 = mix(mix(hash13(c), hash13(c + vec3<f32>(1.0, 0.0, 0.0)), f.x),
                   mix(hash13(c + vec3<f32>(0.0, 1.0, 0.0)), hash13(c + vec3<f32>(1.0, 1.0, 0.0)), f.x), f.y);
      let n1 = mix(mix(hash13(c + vec3<f32>(0.0, 0.0, 1.0)), hash13(c + vec3<f32>(1.0, 0.0, 1.0)), f.x),
                   mix(hash13(c + vec3<f32>(0.0, 1.0, 1.0)), hash13(c + vec3<f32>(1.0, 1.0, 1.0)), f.x), f.y);
      return mix(n0, n1, f.z);
    }

    fn swirl3(p: vec3<f32>) -> f32 {
      return (vnoise3(p) + 0.5 * vnoise3(p * 2.03 + vec3<f32>(17.1))) / 1.5;
    }

    fn cloudDensity(qz: vec3<f32>) -> f32 {
      let wq = qz * ${CLOUD_FREQ.toFixed(2)};
      let warp = vec3<f32>(
        vnoise3(wq + vec3<f32>(31.7)) - 0.5,
        vnoise3(wq + vec3<f32>(57.3)) - 0.5,
        vnoise3(wq.zyx * 1.31 + vec3<f32>(91.1)) - 0.5);
      var pw = wq + ${CLOUD_WARP.toFixed(2)} * warp;
      var sum = 0.0;
      var amp = 1.0;
      var norm = 0.0;
      for (var o: i32 = 0; o < 3; o = o + 1) {
        let n = vnoise3(pw);
        let ridge = 1.0 - abs(2.0 * n - 1.0);
        sum += amp * ridge * ridge;
        norm += amp;
        pw = pw * 2.07 + vec3<f32>(13.5);
        amp *= 0.5;
      }
      return smoothstep(${CLOUD_LO.toFixed(2)}, ${CLOUD_HI.toFixed(2)}, sum / norm);
    }

    fn cloudOpacity(rho: f32) -> f32 {
      return ${CLOUD_RHO_FLOOR.toFixed(2)} + (1.0 - ${CLOUD_RHO_FLOOR.toFixed(2)}) * rho;
    }

    fn diskAdvPhase(r: f32, rIn: f32, time: f32) -> f32 {
      let rc = ${DISK_ADV_RC.toFixed(6)} * rIn;
      let rigid = 6.0 * pow(rc, -1.5) * time;
      let diff = 6.0 * (pow(r, -1.5) - pow(rc, -1.5)) * time;
      return rigid + ${DISK_ADV_WCAP.toFixed(6)} * tanh(diff / ${DISK_ADV_WCAP.toFixed(6)});
    }

    fn diskCloudRho(p: vec3<f32>, rIn: f32, rOut: f32, time: f32) -> f32 {
      let r = length(p.xy);
      if (r < rIn || r > rOut) { return 0.0; }
      let ang = diskAdvPhase(r, rIn, time);
      let ca = cos(ang);
      let sa = sin(ang);
      let q = vec2<f32>(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
      return cloudDensity(vec3<f32>(q, p.z));
    }

    fn hotspotField(p: vec3<f32>, rIn: f32, rOut: f32, time: f32) -> f32 {
      let r = length(p.xy);
      if (r < rIn || r > rOut) { return 0.0; }
      let width = rOut - rIn;
      var sum = 0.0;
      for (var i: i32 = 0; i < ${HOTSPOT_N}; i = i + 1) {
        let fi = f32(i);
        let h0 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 1.7));
        let h1 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 5.3));
        let h2 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 9.1));
        let h3 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 3.9));
        let ri = mix(rIn + 0.10 * width, rOut - 0.10 * width, h0);
        let ph = 6.2831853 * h1;
        let amp = ${HOTSPOT_AMP.toFixed(2)} * (0.45 + 0.55 * h2);
        let sig = ${HOTSPOT_SIGMA.toFixed(2)} * (0.7 + 0.6 * h3);
        let ang = ph + diskAdvPhase(ri, rIn, time);
        let c = ri * vec2<f32>(cos(ang), sin(ang));
        let d = p.xy - c;
        sum += amp * exp(-dot(d, d) / (sig * sig));
      }
      return min(sum, ${HOTSPOT_AMP.toFixed(2)});
    }

    ${PLANCK_BAND_WGSL}
    fn slabDensity(z: f32, r: f32, rIn: f32, hScale: f32) -> f32 {
      let H = hScale * sqrt(max(r / rIn, 1.0));
      let x = z / H;
      return exp(-2.0 * x * x);
    }

    var<private> GN3: array<f32, 3> = array<f32, 3>(${(-DISK_TEMP_NODE).toFixed(9)}, 0.0, ${DISK_TEMP_NODE.toFixed(9)});
    var<private> GW3: array<f32, 3> = array<f32, 3>(${DISK_TEMP_W_EDGE.toFixed(9)}, ${DISK_TEMP_W_MID.toFixed(9)}, ${DISK_TEMP_W_EDGE.toFixed(9)});

    fn diskEmit(p: vec3<f32>, vel: vec3<f32>, hz: f32, m: f32, rIn: f32, rOut: f32, time: f32, tPeak: f32, gain: f32, ds: f32, rho: f32, hs: f32) -> vec3<f32> {
      let r = length(p.xy);
      if (r < rIn || r > rOut) { return vec3<f32>(0.0); }
      var g = 0.0;
      if (U.uSpin == 0.0) {
        let f = 1.0 - 2.0 * m / r;
        let rhat = p / max(length(p), 1e-6);
        let vr = dot(vel, rhat);
        let vt = hz / r;
        let E2 = max(vr * vr + f * vt * vt, 1e-12);
        let b = -hz / sqrt(E2);
        let Om = sqrt(m / (r * r * r));
        g = sqrt(max(1.0 - 3.0 * m / r, 0.0)) / max(1.0 - Om * b, 0.2);
      }
      if (U.uSpin != 0.0) {
        let aK = U.uSpin;
        let x = r / m;
        let xh = sqrt(x);
        let D = x * xh - 3.0 * xh + 2.0 * aK;
        let b = -hz;
        g = xh * sqrt(xh) * sqrt(max(D, 0.0)) / max(x * xh + aK - b / m, 0.2);
      }
      let shapePeak = pow(36.0 / 49.0, 3.0) * (1.0 / 7.0);
      let ea = max(r - 0.5 * ds, rIn);
      let eb = min(r + 0.5 * ds, rOut);
      let emid = 0.5 * (ea + eb);
      let ehalf = 0.5 * (eb - ea);
      var emT = vec3<f32>(0.0);
      for (var q: i32 = 0; q < 3; q = q + 1) {
        let rq = emid + GN3[q] * ehalf;
        let shapeQ = pow(rIn / rq, 3.0) * (1.0 - sqrt(rIn / rq));
        let tempQ = tPeak * pow(shapeQ / shapePeak, 0.25);
        let Tb = g * tempQ;
        emT += GW3[q] * (shapeQ / shapePeak) *
          0.5 * (planckBand(Tb * ${DOPPLER_EM}) + planckBand(Tb * ${DOPPLER_EP}));
      }
      let ang = diskAdvPhase(r, rIn, time);
      let ca = cos(ang);
      let sa = sin(ang);
      let q = vec2<f32>(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
      let pq = q * ${PARTICLE_SCALE.toFixed(2)};
      let cell = floor(pq);
      var pk = 0.0;
      for (var k: i32 = 0; k < 9; k = k + 1) {
        let c = cell + vec2<f32>(f32(k % 3) - 1.0, f32(k / 3) - 1.0);
        let occ = step(hash13(vec3<f32>(c, 11.3)), ${PARTICLE_OCC.toFixed(3)});
        let off = vec2<f32>(hash13(vec3<f32>(c, 47.13)), hash13(vec3<f32>(c, 83.77)));
        pk += occ * (1.0 - smoothstep(0.0, ${PARTICLE_RADIUS.toFixed(2)}, length(pq - (c + off))));
      }
      let swirl = swirl3(vec3<f32>(q * 0.35, p.z * 0.45));
      let fine = fbm2(q * 1.6 + vec2<f32>(4.7) + vec2<f32>(p.z * 0.9, -p.z * 0.6));
      let fil = smoothstep(0.25, 0.75, 0.6 * swirl + 0.4 * fine);
      let phi = atan2(p.y, p.x);
      let spir = 0.5 + 0.5 * sin(2.0 * phi - 2.0 * diskAdvPhase(r, rIn, time) + 5.0 * log(r));
      let bands = 0.85 + 0.15 * sin(3.0 * log(r) + 2.5 * swirl);
      let turb = (0.35 + 1.15 * fil) * bands * (0.72 + 0.56 * spir);
      let t = (r - rIn) / (rOut - rIn);
      let outer = 1.0 - smoothstep(0.72, 1.0, t);
      let I = g * g * g * g * (turb * cloudOpacity(rho) * ${CLOUD_EMIT_NORM.toFixed(2)} + ${PARTICLE_AMP.toFixed(2)} * pk + hs) * outer * gain;
      let em = emT * I;
      return em;
    }
    `;

    const NULL_ACCEL_WGSL = `
    fn nullAccel(p: vec3<f32>, h2: f32) -> vec3<f32> {
      let r2 = dot(p, p);
      let r5 = r2 * r2 * sqrt(r2);
      var acc = vec3<f32>(0.0);
      if (U.uGrav > 0.5) { acc = -3.0 * U.uM * h2 * p / r5; }
      else { acc = -U.uM * p / (r2 * sqrt(r2)); }
      return acc;
    }

    fn kerrRdd(ri: f32, lam: f32, a: f32) -> f32 {
      if (ri <= 0.0) { return 0.0; }
      let ri2 = ri * ri;
      let dl = ri2 - 2.0 * U.uM * ri + a * a;
      if (dl <= 0.0) { return 0.0; }
      let la = lam - a;
      let P = ri2 + a * a - a * lam;
      let R3 = P * P - dl * la * la;
      let Rp = 4.0 * ri * P - 2.0 * (ri - U.uM) * la * la;
      let ri4 = ri2 * ri2;
      return Rp / (2.0 * ri4) - 2.0 * R3 / (ri4 * ri);
    }

    fn kerrPhid(ri: f32, lam: f32, a: f32) -> f32 {
      if (ri <= 0.0) { return 0.0; }
      let ri2 = ri * ri;
      let dl = ri2 - 2.0 * U.uM * ri + a * a;
      if (dl <= 0.0) { return 0.0; }
      return (lam - 2.0 * U.uM * (lam - a) / ri) / dl;
    }
    `;

    const SCENE_FS_WGSL = `
    @vertex fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4<f32> {
      var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
      return vec4<f32>(p[vi], 0.0, 1.0);
    }

    @fragment fn fs(@builtin(position) frag: vec4<f32>) -> @location(0) vec4<f32> {
      var ndc = vec2<f32>(
        (frag.x / U.uResolution.x) * 2.0 - 1.0,
        1.0 - (frag.y / U.uResolution.y) * 2.0);
      ndc.x *= U.uResolution.x / U.uResolution.y;
      ndc = stretchNdc(ndc, U.uStretch);
      var vel = normalize(U.uCamBasis * vec3<f32>(ndc, U.uFocal));
      let vel0 = vel;
      var pos = U.uCamPos;
      let cv = cross(pos, vel);
      let h2 = dot(cv, cv);
      let lam = cv.z;
      var kRi = 0.0;
      var kPhi = 0.0;
      var kRdot = 0.0;
      var kZ = 0.0;
      var kZdot = 0.0;
      if (U.uSpin > 0.0) {
        kRi = length(pos.xy);
        kPhi = atan2(pos.y, pos.x);
        kZ = pos.z;
        kZdot = vel.z;
        if (kRi > 0.0) {
          let aK = U.uSpin * U.uM;
          let dl0 = kRi * kRi - 2.0 * U.uM * kRi + aK * aK;
          let la0 = lam - aK;
          let P0 = kRi * kRi + aK * aK - aK * lam;
          let R30 = P0 * P0 - dl0 * la0 * la0;
          let rad0 = dot(pos.xy, vel.xy);
          kRdot = select(1.0, -1.0, rad0 < 0.0) * sqrt(max(R30, 0.0)) / (kRi * kRi);
        }
      }
      var captured = 0.0;
      var diskAcc = vec3<f32>(0.0);
      var trans = 1.0;
      var sPrev = 0.0;
      let glFrag = vec2<f32>(frag.x, U.uResolution.y - frag.y);
      for (var i: i32 = 0; i < 512; i = i + 1) {
        if (i >= U.uSteps) { break; }
        let r = length(pos);
        if (r < U.uHorizonR) { captured = 1.0; break; }
        if (r > U.uEscapeR && dot(pos, vel) > 0.0) { break; }
        let dt = clamp(${RENDER_DT_COEFF.toFixed(9)} * r, ${RENDER_DT_MIN.toFixed(9)}, ${RENDER_DT_MAX.toFixed(9)});
        let pPrev = pos;
        let pz = pos.z;
        if (U.uSpin > 0.0) {
          let aK = U.uSpin * U.uM;
          let ri0 = kRi;
          let w = kRdot;
          let f1 = kerrRdd(ri0, lam, aK);
          let r2 = ri0 + 0.5 * dt * w;
          let f2 = kerrRdd(r2, lam, aK);
          let w2 = w + 0.5 * dt * f1;
          let r3 = ri0 + 0.5 * dt * w2;
          let f3 = kerrRdd(r3, lam, aK);
          let w3 = w + 0.5 * dt * f2;
          let r4 = ri0 + dt * w3;
          let f4 = kerrRdd(r4, lam, aK);
          let w4 = w + dt * f3;
          kPhi += (dt / 6.0) * (kerrPhid(ri0, lam, aK) + 2.0 * kerrPhid(r2, lam, aK)
            + 2.0 * kerrPhid(r3, lam, aK) + kerrPhid(r4, lam, aK));
          kRi = max(ri0 + (dt / 6.0) * (w + 2.0 * w2 + 2.0 * w3 + w4), 0.0);
          kRdot = w + (dt / 6.0) * (f1 + 2.0 * f2 + 2.0 * f3 + f4);
          kZ += kZdot * dt;
          let pf = kerrPhid(kRi, lam, aK);
          pos = vec3<f32>(kRi * cos(kPhi), kRi * sin(kPhi), kZ);
          vel = vec3<f32>(
            kRdot * cos(kPhi) - kRi * pf * sin(kPhi),
            kRdot * sin(kPhi) + kRi * pf * cos(kPhi),
            kZdot);
        } else {
          let a1 = nullAccel(pos, h2);
          let v2 = vel + 0.5 * dt * a1;
          let a2 = nullAccel(pos + 0.5 * dt * vel, h2);
          let v3 = vel + 0.5 * dt * a2;
          let a3 = nullAccel(pos + 0.5 * dt * v2, h2);
          let v4 = vel + dt * a3;
          let a4 = nullAccel(pos + dt * v3, h2);
          pos = pos + (dt / 6.0) * (vel + 2.0 * v2 + 2.0 * v3 + v4);
          vel = vel + (dt / 6.0) * (a1 + 2.0 * a2 + 2.0 * a3 + a4);
        }
        sPrev += length(pos - pPrev);
        if (min(pz, pos.z) < ${DISK_ZMAX.toFixed(4)} && max(pz, pos.z) > ${(-DISK_ZMAX).toFixed(4)} && trans > 0.001) {
          let segLen = length(pos - pPrev);
          let ds = segLen / ${DISK_VOL_SAMPLES}.0;
          let jit = hash13(vec3<f32>(glFrag, 7.7));
          for (var j: i32 = 0; j < ${DISK_VOL_SAMPLES}; j = j + 1) {
            let frac = (f32(j) + jit) / ${DISK_VOL_SAMPLES}.0;
            let sp = mix(pPrev, pos, frac);
            let hr = length(sp.xy);
            if (hr < U.uDiskIn || hr > U.uDiskOut) { continue; }
            let dens = slabDensity(sp.z, hr, U.uDiskIn, ${DISK_H_SCALE.toFixed(2)});
            if (dens < 0.02) { continue; }
            let rho = diskCloudRho(sp, U.uDiskIn, U.uDiskOut, U.uTime);
            let tRet = U.uTime - (sPrev + frac * segLen);
            let hs = hotspotField(sp, U.uDiskIn, U.uDiskOut, tRet);
            let em = diskEmit(sp, vel, cv.z, U.uM, U.uDiskIn, U.uDiskOut, U.uTime, U.uDiskTemp, U.uDiskGain, ds, rho, hs);
            let w = ${DISK_KAPPA.toFixed(1)} * dens * cloudOpacity(rho) * ds;
            diskAcc += em * w * trans;
            trans *= exp(-w);
          }
        }
      }
      var color = vec3<f32>(0.0);
      if (U.uDiskView > 0.5) {
        color = select(diskAcc, vec3<f32>(0.0), captured > 0.5);
      } else if (captured > 0.5) {
        color = diskAcc;
      } else {
        let skyDir = select(normalize(vel0), normalize(vel), U.uLens > 0.5);
        let sky = starLayer(skyDir, U.uStarDensity)
          + starLayer(skyDir, U.uStarBgDensity) * U.uStarBgGain
          + nebula(skyDir) * U.uNebula;
        color = sky * trans + redshiftDisk(diskAcc, U.uRedshift);
      }
      return vec4<f32>(color, select(1.0, 0.0, captured > 0.5));
    }
    `;

    function buildSceneWGSL() {
      const layout = uniformLayout(SCENE_UNIFORMS);
      return `${layout.struct('SceneUniforms')}
    @group(0) @binding(0) var<uniform> U: SceneUniforms;
    ${HASH_WGSL}
    ${STAR_WGSL}
    ${NEBULA_WGSL}
    ${CAPTURE_WGSL}
    ${DISK_WGSL}
    ${NULL_ACCEL_WGSL}
    ${SCENE_FS_WGSL}`;
    }

    const POST_VS_WGSL = `
    struct PostVSOut {
      @builtin(position) pos: vec4<f32>,
      @location(0) uv: vec2<f32>,
    };

    @vertex fn vs(@builtin(vertex_index) vi: u32) -> PostVSOut {
      var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
      let xy = p[vi];
      var out: PostVSOut;
      out.pos = vec4<f32>(xy, 0.0, 1.0);
      out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
      return out;
    }
    `;

    const BRIGHT_SPEC = Object.freeze({ uThreshold: 'f1', uKnee: 'f1' });
    const BLUR_SPEC = Object.freeze({ uStep: 'v2' });
    const COMPOSE_SPEC = Object.freeze({
      uStrength: 'f1', uExposure: 'f1', uSceneTexel: 'v2', uAA: 'f1',
    });

    const BLUR_WEIGHTS = (() => {
      const s2 = 2 * HDR_BLOOM_SIGMA * HDR_BLOOM_SIGMA;
      const w = [];
      let sum = 0;
      for (let k = 0; k <= 4; k += 1) {
        const v = Math.exp(-(k * k) / s2);
        w.push(v);
        sum += k === 0 ? v : 2 * v;
      }
      return w.map((v) => (v / sum).toFixed(7));
    })();

    function buildBrightWGSL() {
      const layout = uniformLayout(BRIGHT_SPEC);
      return `${layout.struct('BrightUniforms')}
    @group(0) @binding(0) var<uniform> B: BrightUniforms;
    @group(0) @binding(1) var uScene: texture_2d<f32>;
    @group(0) @binding(2) var uSamp: sampler;
    ${POST_VS_WGSL}
    @fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
      let c = textureSample(uScene, uSamp, in.uv).rgb;
      let br = max(c.r, max(c.g, c.b));
      let w = smoothstep(B.uThreshold, B.uThreshold + B.uKnee, br);
      return vec4<f32>(c * w, 1.0);
    }
    `;
    }

    function buildBlurWGSL() {
      const layout = uniformLayout(BLUR_SPEC);
      return `${layout.struct('BlurUniforms')}
    @group(0) @binding(0) var<uniform> B: BlurUniforms;
    @group(0) @binding(1) var uScene: texture_2d<f32>;
    @group(0) @binding(2) var uSamp: sampler;
    ${POST_VS_WGSL}
    @fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
      var c = textureSample(uScene, uSamp, in.uv).rgb * ${BLUR_WEIGHTS[0]};
      c += (textureSample(uScene, uSamp, in.uv + B.uStep).rgb + textureSample(uScene, uSamp, in.uv - B.uStep).rgb) * ${BLUR_WEIGHTS[1]};
      c += (textureSample(uScene, uSamp, in.uv + 2.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 2.0 * B.uStep).rgb) * ${BLUR_WEIGHTS[2]};
      c += (textureSample(uScene, uSamp, in.uv + 3.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 3.0 * B.uStep).rgb) * ${BLUR_WEIGHTS[3]};
      c += (textureSample(uScene, uSamp, in.uv + 4.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 4.0 * B.uStep).rgb) * ${BLUR_WEIGHTS[4]};
      return vec4<f32>(c, 1.0);
    }
    `;
    }

    function buildComposeWGSL() {
      const layout = uniformLayout(COMPOSE_SPEC);
      return `${layout.struct('ComposeUniforms')}
    @group(0) @binding(0) var<uniform> C: ComposeUniforms;
    @group(0) @binding(1) var uScene: texture_2d<f32>;
    @group(0) @binding(2) var uBloom: texture_2d<f32>;
    @group(0) @binding(3) var uSamp: sampler;
    ${POST_VS_WGSL}
    fn aces(x: vec3<f32>) -> vec3<f32> {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));
    }
    @fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
      let scene = textureSample(uScene, uSamp, in.uv);
      let bloom = textureSample(uBloom, uSamp, in.uv).rgb;
      var sc = scene.rgb;
      var sa = scene.a;
      if (C.uAA > 1.5) {
        let o = C.uSceneTexel * 0.5;
        let s00 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, -o.y));
        let s10 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, -o.y));
        let s01 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, o.y));
        let s11 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, o.y));
        sc = 0.25 * (s00.rgb + s10.rgb + s01.rgb + s11.rgb);
        sa = 0.25 * (s00.a + s10.a + s01.a + s11.a);
      }
      let hdr = sc + C.uStrength * bloom * sa;
      let c = aces(hdr * C.uExposure);
      let d = fract(52.9829189 * fract(0.06711056 * in.pos.x + 0.00583715 * in.pos.y));
      return vec4<f32>(c + (d - 0.5) * (0.5 / 255.0), 1.0);
    }
    `;
    }

    __exports["HASH_WGSL"] = HASH_WGSL;
    __exports["STAR_WGSL"] = STAR_WGSL;
    __exports["NEBULA_WGSL"] = NEBULA_WGSL;
    __exports["CAPTURE_WGSL"] = CAPTURE_WGSL;
    __exports["DISK_WGSL"] = DISK_WGSL;
    __exports["NULL_ACCEL_WGSL"] = NULL_ACCEL_WGSL;
    __exports["SCENE_FS_WGSL"] = SCENE_FS_WGSL;
    __exports["buildSceneWGSL"] = buildSceneWGSL;
    __exports["POST_VS_WGSL"] = POST_VS_WGSL;
    __exports["BRIGHT_SPEC"] = BRIGHT_SPEC;
    __exports["BLUR_SPEC"] = BLUR_SPEC;
    __exports["COMPOSE_SPEC"] = COMPOSE_SPEC;
    __exports["buildBrightWGSL"] = buildBrightWGSL;
    __exports["buildBlurWGSL"] = buildBlurWGSL;
    __exports["buildComposeWGSL"] = buildComposeWGSL;
  };
  __modules["render/camera.js"] = function (__req, __exports) {
    "use strict";
    // Cámara dinámica pura (T4.7a): estado congelado {mode, pos, basis}; updateCamera -> estado nuevo. Capa pura (A1).
    const {CAM_POS, CAM_WORLD_UP, CAM_FOLLOW_DIST, CAM_DAMP, CAM_MOVE_SPEED, CAM_MOUSE_SENS, CAM_KEY_RATE, CAM_AIM_PITCH_MAX} = __req('physics/config.js');
    const {PHASE_FLYING} = __req('physics/state.js');
    const {assertVec3} = __req('physics/checks.js');
    const {vSub, vAdd, vScale, vCross, vDot, vNormOrZero} = __req('physics/vec.js');

    const MODES = new Set(['ship', 'free']);

    // Canonicalización -0 -> 0 (convención del oráculo) en products/cross con componentes nulos.
    const nz = (x) => (x === 0 ? 0 : x);

    // Base lookAt column-major: mira de pos hacia target con mundo up. Aborta si pos||up.
    function lookAt(pos, target, up = CAM_WORLD_UP) {
      assertVec3('lookAt: pos', pos);
      assertVec3('lookAt: target', target);
      assertVec3('lookAt: up', up);
      const fwd = vNormOrZero(vSub(target, pos));
      const right = vNormOrZero(vCross(fwd, up));
      if (vDot(right, right) === 0 || !Number.isFinite(right[0])) {
        throw new Error('lookAt: cámara paralela al up (base degenerada)');
      }
      const upv = vCross(right, fwd);
      return Object.freeze([
        nz(right[0]), nz(right[1]), nz(right[2]),
        nz(upv[0]), nz(upv[1]), nz(upv[2]),
        nz(fwd[0]), nz(fwd[1]), nz(fwd[2]),
      ]);
    }

    // Proyección mundo→pantalla (T12.2a): misma convención que fsMain — el shader mapea
    // vel ∝ right·ndc.x + up·ndc.y + fwd·focal con ndc.x ya escalado por aspect; la
    // inversa exacta da u,v ∈ [0,1] (0,0 = esquina sup-izq) y front = cz > 0.
    function projectToScreen(pos, camPos, basis, focal, aspect) {
      assertVec3('projectToScreen: pos', pos);
      assertVec3('projectToScreen: camPos', camPos);
      if (!Array.isArray(basis) || basis.length !== 9) {
        throw new Error('projectToScreen: basis debe ser mat3 (9 componentes)');
      }
      for (let i = 0; i < 9; i += 1) {
        if (!(typeof basis[i] === 'number' && Number.isFinite(basis[i]))) {
          throw new Error(`projectToScreen: basis[${i}] no finito: ${String(basis[i])}`);
        }
      }
      if (!(typeof focal === 'number' && Number.isFinite(focal) && focal > 0)) {
        throw new Error(`projectToScreen: focal debe ser finito > 0, recibido: ${String(focal)}`);
      }
      if (!(typeof aspect === 'number' && Number.isFinite(aspect) && aspect > 0)) {
        throw new Error(`projectToScreen: aspect debe ser finito > 0, recibido: ${String(aspect)}`);
      }
      const right = col(basis, 0);
      const up = col(basis, 1);
      const fwd = col(basis, 2);
      const d = vSub(pos, camPos);
      const cx = vDot(d, right);
      const cy = vDot(d, up);
      const cz = vDot(d, fwd);
      if (!(cz > 0)) return Object.freeze({ u: 0, v: 0, front: false });
      const nx = focal * cx / cz; // ndc.x escalado por aspect (convención del shader)
      const ny = focal * cy / cz;
      return Object.freeze({
        u: 0.5 + nx / (2 * aspect),
        v: 0.5 - ny / 2,
        front: true,
      });
    }

    // Columna i de la base (right=0, up=1, fwd=2).
    const col = (basis, i) => [basis[i * 3], basis[i * 3 + 1], basis[i * 3 + 2]];

    // Rotación de Rodrigues de v alrededor del eje unitario k por angulo a.
    function rotAxis(v, k, a) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const kxv = vCross(k, v);
      const kdv = vDot(k, v);
      return vAdd(vAdd(vScale(v, c), vScale(kxv, s)), vScale(k, kdv * (1 - c)));
    }

    // Rota la base por yaw (alrededor del up) y pitch (alrededor del right) con re-ortogonalización.
    function rotateBasis(basis, dx, dy) {
      const right = col(basis, 0);
      const up = col(basis, 1);
      const fwd = col(basis, 2);
      const yaw = -dx * CAM_MOUSE_SENS;   // +dx => fwd gira hacia +right
      const pitch = -dy * CAM_MOUSE_SENS; // +dy => fwd gira hacia -up (abajo); el
                                          // eje es right = fwd×up, cuyo signo invierte
      let f = rotAxis(fwd, up, yaw);
      f = rotAxis(f, right, pitch);
      let u = rotAxis(up, up, yaw);
      u = rotAxis(u, right, pitch);
      const right2 = vNormOrZero(vCross(f, u));
      const up2 = vCross(right2, f);
      return Object.freeze([
        nz(right2[0]), nz(right2[1]), nz(right2[2]),
        nz(up2[0]), nz(up2[1]), nz(up2[2]),
        nz(f[0]), nz(f[1]), nz(f[2]),
      ]);
    }

    // Estado inicial congelado. mode ∈ {ship, free}; pos default CAM_POS.
    // aimX/aimY: offset de puntería del orbit-aim en modo ship (px-equivalente, T15.8b).
    function createCamera(mode = 'free', pos = CAM_POS) {
      if (!MODES.has(mode)) {
        throw new Error(`createCamera: modo desconocido '${String(mode)}' (esperados: ship|free)`);
      }
      assertVec3('createCamera: pos', pos);
      return Object.freeze({
        mode,
        pos: Object.freeze([...pos]),
        basis: lookAt(pos, [0, 0, 0]),
        aimX: 0,
        aimY: 0,
      });
    }

    // Paso de cámara: frame de input, snapshot de solo lectura y dt >= 0; devuelve estado nuevo congelado.
    function updateCamera(state, frame, snapshot, dt) {
      if (state === null || typeof state !== 'object' || !MODES.has(state.mode)) {
        throw new Error(`updateCamera: state inválido, recibido: ${String(state)}`);
      }
      assertVec3('updateCamera: state.pos', state.pos);
      if (!Array.isArray(state.basis) || state.basis.length !== 9) {
        throw new Error('updateCamera: state.basis debe ser mat3 (9 componentes)');
      }
      if (frame === null || typeof frame !== 'object') {
        throw new Error(`updateCamera: frame inválido (use buildFrame), recibido: ${String(frame)}`);
      }
      for (const key of ['thrustForward', 'thrustLeft', 'thrustUp', 'mouseDX', 'mouseDY',
        'camYaw', 'camPitch']) {
        if (!(typeof frame[key] === 'number' && Number.isFinite(frame[key]))) {
          throw new Error(`updateCamera: frame.${key} no finito: ${String(frame[key])}`);
        }
      }
      if (typeof frame.cameraToggle !== 'boolean') {
        throw new Error(`updateCamera: frame.cameraToggle debe ser booleano, recibido: ${String(frame.cameraToggle)}`);
      }
      if (snapshot === null || typeof snapshot !== 'object'
          || snapshot.ship === null || typeof snapshot.ship !== 'object') {
        throw new Error(`updateCamera: snapshot inválido (use simSnapshot), recibido: ${String(snapshot)}`);
      }
      assertVec3('updateCamera: snapshot.ship.pos', snapshot.ship.pos);
      if (typeof snapshot.phase !== 'string') {
        throw new Error(`updateCamera: snapshot.phase inválido: ${String(snapshot.phase)}`);
      }
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt >= 0)) {
        throw new Error(`updateCamera: dt debe ser finito ≥ 0, recibido: ${String(dt)}`);
      }

      // Conmutación de modo: sólo en fase flying (fuera es no-op explícito).
      let mode = state.mode;
      if (frame.cameraToggle && snapshot.phase === PHASE_FLYING) {
        mode = mode === 'ship' ? 'free' : 'ship';
      }

      if (mode === 'ship') {
        // Chase radial: objetivo por detrás de la nave (alejándose del origen).
        const shipPos = snapshot.ship.pos;
        const r = Math.sqrt(vDot(shipPos, shipPos));
        if (r === 0) {
          throw new Error('updateCamera: ship.pos en el origen (chase degenerado)');
        }
        const radial = vScale(shipPos, 1 / r);
        const target = vSub(shipPos, vScale(radial, CAM_FOLLOW_DIST));
        const k = 1 - Math.exp(-CAM_DAMP * dt); // amortiguación exponencial
        const pos = vAdd(state.pos, vScale(vSub(target, state.pos), k));
        // Orbit-aim (T15.8b): ratón/flechas acumulan un offset de puntería (mismo espacio
        // px-equivalente que free); la base es lookAt rotado por el aim, pitch acotado.
        const aimX = state.aimX + frame.mouseDX + frame.camYaw * CAM_KEY_RATE * dt;
        let aimY = state.aimY + frame.mouseDY + frame.camPitch * CAM_KEY_RATE * dt;
        const lim = CAM_AIM_PITCH_MAX / CAM_MOUSE_SENS;
        if (aimY > lim) aimY = lim;
        else if (aimY < -lim) aimY = -lim;
        const basis = rotateBasis(lookAt(pos, shipPos), aimX, aimY);
        return Object.freeze({ mode, pos: Object.freeze(pos), basis, aimX, aimY });
      }

      // Modo libre: rotación por ratón (independiente de dt) + flechas (T11.2a/b:
      // camYaw/camPitch integran como px-equivalente·dt en el mismo espacio de
      // deltas) + traslación ∝ dt.
      const dx = frame.mouseDX + frame.camYaw * CAM_KEY_RATE * dt;
      const dy = frame.mouseDY + frame.camPitch * CAM_KEY_RATE * dt;
      const basis = rotateBasis(state.basis, dx, dy);
      const right = col(basis, 0);
      const up = col(basis, 1);
      const fwd = col(basis, 2);
      const step = CAM_MOVE_SPEED * dt;
      const delta = vAdd(
        vAdd(vScale(fwd, frame.thrustForward * step), vScale(right, frame.thrustLeft * step)),
        vScale(up, frame.thrustUp * step),
      );
      const pos = vAdd(state.pos, delta);
      return Object.freeze({ mode, pos: Object.freeze(pos), basis, aimX: state.aimX, aimY: state.aimY });
    }

    __exports["lookAt"] = lookAt;
    __exports["projectToScreen"] = projectToScreen;
    __exports["createCamera"] = createCamera;
    __exports["updateCamera"] = updateCamera;
  };
  __modules["physics/units.js"] = function (__req, __exports) {
    "use strict";
    // Conversión de unidades geométricas (G=c=1) ↔ display: ÚNICA fuente de conversión del proyecto; contrato de superficie B7/T6.3b pineado por tests.
    const {GEO_KM_PER_SOLAR_MASS, GEO_S_PER_SOLAR_MASS, UAS_PER_RAD, KPC_KM, DISK_T_PEAK, DISK_T_REF_MASS_SUN} = __req('physics/config.js');
    const {assertFinite} = __req('physics/checks.js');

    // Dimensiones soportadas y su unidad base geométrica.
    const DIMENSIONS = {
      geom: 'length',
      km: 'length',
      geot: 'time',
      s: 'time',
    };

    function assertMass(massSun) {
      assertFinite(massSun, 'massSun');
      if (massSun <= 0) throw new Error(`massSun debe ser > 0, recibido: ${massSun}`);
    }

    // Factor geométrico -> km para una masa dada (en masas solares).
    function kmPerGeomUnit(massSun = 1) {
      assertMass(massSun);
      return massSun * GEO_KM_PER_SOLAR_MASS;
    }

    // Factor geométrico -> segundos para una masa dada (en masas solares).
    function secondsPerGeomUnit(massSun = 1) {
      assertMass(massSun);
      return massSun * GEO_S_PER_SOLAR_MASS;
    }

    function geomToKm(r, massSun = 1) {
      assertFinite(r, 'r');
      return r * kmPerGeomUnit(massSun);
    }

    function kmToGeom(km, massSun = 1) {
      assertFinite(km, 'km');
      return km / kmPerGeomUnit(massSun);
    }

    function geomToSeconds(t, massSun = 1) {
      assertFinite(t, 't');
      return t * secondsPerGeomUnit(massSun);
    }

    function secondsToGeom(s, massSun = 1) {
      assertFinite(s, 's');
      return s / secondsPerGeomUnit(massSun);
    }

    // Conversión genérica por nombre de unidad. Fail-fast ante unidades o dimensiones desconocidas.
    function convert(value, from, to, massSun = 1) {
      assertFinite(value, 'value');
      const dimFrom = DIMENSIONS[from];
      const dimTo = DIMENSIONS[to];
      if (!dimFrom) throw new Error(`unidad de origen desconocida: ${String(from)}`);
      if (!dimTo) throw new Error(`unidad de destino desconocida: ${String(to)}`);
      if (dimFrom !== dimTo) {
        throw new Error(`dimensiones incompatibles: ${from} (${dimFrom}) -> ${to} (${dimTo})`);
      }
      if (from === to) return value;
      if (dimFrom === 'length') return from === 'geom' ? geomToKm(value, massSun) : kmToGeom(value, massSun);
      return from === 'geot' ? geomToSeconds(value, massSun) : secondsToGeom(value, massSun);
    }

    // Escala de pantalla: px por unidad geométrica. Devuelve conversores con validación.
    function makePixelScale(pxPerUnit) {
      assertFinite(pxPerUnit, 'pxPerUnit');
      if (pxPerUnit <= 0) throw new Error(`pxPerUnit debe ser > 0, recibido: ${pxPerUnit}`);
      return {
        toPx: (x) => {
          assertFinite(x, 'x');
          return x * pxPerUnit;
        },
        fromPx: (px) => {
          assertFinite(px, 'px');
          return px / pxPerUnit;
        },
      };
    }

    // Presets de masa SOLO de display (T15.3): el contrato interno M=1 no cambia; aquí
    // sólo metadata física para unidades visibles. Distancias de literatura: Sgr A*
    // 8.28 kpc (GRAVITY), M87* 16.8 Mpc (EHT), estelar de 10 M☉ ~2.4 kpc.
    const MASS_PRESETS = Object.freeze([
      Object.freeze({ id: 'stellar10', label: '10 M☉ estelar', mSolar: 10, distKpc: 2.4 }),
      Object.freeze({ id: 'sgra', label: 'Sgr A* 4.3e6 M☉', mSolar: 4.3e6, distKpc: 8.28 }),
      Object.freeze({ id: 'm87', label: 'M87* 6.5e9 M☉', mSolar: 6.5e9, distKpc: 1.68e4 }),
    ]);

    // Radio de Schwarzschild en km para la masa dada (r_s = 2·GM/c²).
    function rsKm(massSun = 1) {
      assertMass(massSun);
      return 2 * kmPerGeomUnit(massSun);
    }

    // T efectiva del disco bajo T ∝ M^-1/4 (régimen Eddington) anclada al pico NT
    // visual (DISK_T_PEAK) en DISK_T_REF_MASS_SUN.
    function diskTempK(massSun) {
      assertMass(massSun);
      return DISK_T_PEAK * (DISK_T_REF_MASS_SUN / massSun) ** 0.25;
    }

    // Diámetro angular de la sombra en µas: ∅ = √27·r_s (Schwarzschild) a distKpc.
    // Ancla física: Sgr A* ≈ 53 µas (EHT mide 48.7±7), M87* ≈ 40 µas.
    function shadowDiamUas(massSun, distKpc) {
      assertMass(massSun);
      assertFinite(distKpc, 'distKpc');
      if (distKpc <= 0) throw new Error(`distKpc debe ser > 0, recibido: ${distKpc}`);
      const diamKm = Math.sqrt(27) * rsKm(massSun);
      return (diamKm / (distKpc * KPC_KM)) * UAS_PER_RAD;
    }

    __exports["kmPerGeomUnit"] = kmPerGeomUnit;
    __exports["secondsPerGeomUnit"] = secondsPerGeomUnit;
    __exports["geomToKm"] = geomToKm;
    __exports["kmToGeom"] = kmToGeom;
    __exports["geomToSeconds"] = geomToSeconds;
    __exports["secondsToGeom"] = secondsToGeom;
    __exports["convert"] = convert;
    __exports["makePixelScale"] = makePixelScale;
    __exports["MASS_PRESETS"] = MASS_PRESETS;
    __exports["rsKm"] = rsKm;
    __exports["diskTempK"] = diskTempK;
    __exports["shadowDiamUas"] = shadowDiamUas;
  };
  __modules["frontend/wasm_bytes.js"] = function (__req, __exports) {
    "use strict";
    // Generado por tools/build-wasm.sh + tools/embed-wasm.mjs. NO editar.
    const FRONTEND_WASM_B64 = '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mICAgAAgBkEAIAhBAWoQmICAgAAMAwtB9OvAgABBMkGo7MCAABCHgICAAAALQbjswIAAQShB4OzAgAAQh4CAgAAAC0GErsCAAEEoQfDswIAAEIeAgIAAAAsgAkHAAGokgICAgAALFAACQCAARQ0AIAAgARCegICAAAsLEAAgASAAQQhBGBCjgICAAAsWAAJAIABBf0YNACAAIAEQhoCAgAALC08BA38gACgCCCEBIAAoAgQiAiEDAkADQCABRQ0BIAMoAgAgA0EEaigCABCGgICAACABQX9qIQEgA0EMaiEDDAALCyAAKAIAIAIQoYCAgAALEAAgACABQQRBDBCjgICAAAsQACAAIAFBBEEEEKOAgIAAC28BAX8jgICAgABBEGsiBCSAgICAAAJAAkAgAA0AQQAhACAEQQxqIQMMAQsgBCACNgIMIAAgA2whACAEQQhqIQMLIAMgADYCAAJAIAQoAgwiAEUNACABIAAgBCgCCBCkgoCAAAsgBEEQaiSAgICAAAsQACAAIAFBCEEIEKOAgIAACxYAAkAgAUUNACAAIAFBARCFgICAAAsLEAAgACABQQRBCBCjgICAAAsQACAAIAFBBEEQEKOAgIAAC1QBAn8gACgCDCAAKAIEIgFrQQxuIQICQANAIAJFDQEgASgCACABQQRqKAIAEIaAgIAAIAJBf2ohAiABQQxqIQEMAAsLIAAoAgggACgCABChgICAAAtgAQF/AkACQAJAIAAoAgAiACgCAA4CAAECCyAAKAIIIgFFDQEgACgCBCABQQEQhYCAgAAMAQsgAC0ABEEDRw0AIAAoAggiASABKAIMEYCAgIAAgICAgAALIAAQqoCAgAALDgAgAEEUQQQQhYCAgAALXwIBfwF+I4CAgIAAQSBrIgMkgICAgAAgAyABNgIIIAMgADYCDCADQYKAgIAArUIghiIEIANBDGqthDcDGCADIAQgA0EIaq2ENwMQQZKowIAAIANBEGogAhDLgYCAAAALuQEBA38jgICAgABBkCBrIgIkgICAgAACQAJAIAEgAUEBdmsiAyABQarYKCABQarYKEkbIgQgAyAESxsiA0HWAkkNACACQQhqIANBBEEMEIqAgIAAIAJBADYCGCACIAIoAgwiAzYCFCACIAIoAggiBDYCECAAIAEgAyAEIAFBwQBJEK2AgIAAIAJBEGoQoICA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QQN0aiEJIBQgBiAHWUEDdGohFAwACwsgGCEUAkADQCAUIBJBeGoiEikDACIGIAlBeGoiCSkDACIHIAYgB1UbNwMAIBIgBiAHU0EDdGohEiAJIAYgB1lBA3RqIgkgDkYNASAUQXhqIRQgEiACRw0ACwsgCSEOIAIhFAsgEiAUayIJRQ0AIA4gFCAJ/AoAAAsgE0EBdEEBciEJIBchDgwACwsLzgEBBn8CQCADQQhJDQAgACAAIANBA3YiA0EwbCIEaiAAIANB1ABsIgVqIAMQsoCAgAAhACABIAEgBGogASAFaiADELKAgIAAIQEgAiACIARqIAIgBWogAxCygICAACECCwJAIABBBGooAgAiAyAAQQhqKAIAIgQgAUEEaigCACIFIAFBCGooAgAiBhCzgICAACIHIAMgBCACQQRqKAIAIgggAkEIaigCACIJELOAgIAARw0AIAIgASAHIAUgBiAIIAkQs4CAgABzGyEACyAACyMAIAAgAiABIAMgASADSRsQiIOAgAAiAiABIANrIAIbQR92C9wBAQZ/AkAgA0EISQ0AIAAgACADQQN2IgNBBHQiBGogACADQRxsIgVqIAMQtICAgAAhACABIAEgBGogASAFaiADELSAgIAAIQEgAiACIARqIAIgBWogAxC0gICAACECCwJAIAAoAgAiA0EEaigCACIEIANBCGooAgAiAyABKAIAIgVBBGooAgAiBiAFQQhqKAIAIgcQtYCAgAAiCCAEIAMgAigCACIFQQRqKAIAIgkgBUEIaigCACIFELWAgIAARw0AIAIgASAIIAYgByAJIAUQtYCAgABzGyEACyAACxAAIAAgASACIAMQs4CAgAALjQECAn8DfgJAIANBCEkNACAAIAAgA0EDdiIDQQV0IgRqIAAgA0E4bCIFaiADELaAgIAAIQAgASABIARqIAEgBWogAxC2gICAACEBIAIgAiAEaiACIAVqIAMQtoCAgAAhAgsgACACIAEgACkDACIGIAEpAwAiB1MiAyAHIAIpAwAiCFNzGyADIAYgCFNzGwvEAQEEfwJAIAFBBGooAgAiAiABQQhqKAIAIgMgAUF4aigCACABQXxqKAIAELOAgIAARQ0AIAFBbGohBCABKAIAIQUCQAJAA0AgBCIBQRxqIAFBEGooAgA2AgAgAUEUaiABQQhqIgQpAgA3AgAgBCAARg0BIAFBdGohBCACIAMgASgCACABQQRqKAIAELOAgIAADQALIAFBFGohBAwBCyABQRRqIQQLIAFBCGogBTYCACAEQXxqIAM2AgAgBEF4aiACNgIACwuPAQEFfwJAIAEoAgAiAkEEaiIDKAIAIAJBCGoiBCgCACABQXxqIgUoAgAiAUEEaigCACABQQhqKAIAELWAgIAARQ0AAkADQCAFIgZBBGogATYCACAGIABGDQEgAygCACAEKAIAIAZBfGoiBSgCACIBQQRqKAIAIAFBCGooAgAQs4CAgAANAAsLIAYgAjYCAAsLUgMBfgF/AX4CQCABKQMAIgIgAUF4aiIDKQMAIgRZDQACQANAIAMiAUEIaiAENwMAIAEgAEYNASACIAFBeGoiAykDACIEUw0ACwsgASACNwMACwv1AgEIfyAAQRBqKAIAIABBFGooAgAgAEEEaigCACAAQQhqKAIAELOAgIAAIQIgAEEkQRggAEEoaigCACAAQSxqKAIAIABBHGooAgAgAEEgaigCABCzgICAACIDG2ohBCAAQRhBJCADG2ohAyADIAAgAkEBc0EMbGoiBSAEIARBBGooAgAgBEEIaigCACAAIAJBDGxqIgBBBGooAgAgAEEIaigCABCzgICAACIGGyADQQRqKAIAIANBCGooAgAgBUEEaigCACAFQQhqKAIAELOAgIAAIgcbIgJBBGooAgAgAkEIaigCACAAIAQgBSAHGyAGGyIIQQRqKAIAIAhBCGooAgAQs4CAgAAhCSABIAQgACAGGyIAKAIINgIIIAEgACkCADcCACABIAIgCCAJGyIAKAIINgIUIAEgACkCADcCDCABIAggAiAJGyIAKAIINgIgIAEgACkCADcCGCABIAUgAyAHGyIAKQIANwIkIAEgACgCCDYCLAv8AgEJfyAAKAIEIgJBBGooAgAgAkEIaigCACAAKAIAIgJBBGooAgAgAkEIaigCABC1gICAACEDIABBDEEIIAAoAgwiAkEEaigCACACQQhqKAIAIAAoAggiAkEEaigCACACQQhqKAIAELWAgIAAIgQbaiECIABBCEEMIAQbaiEEIAQgACADQQFzQQJ0aiIFIAIgAigCACIGQQRqKAIAIAZBCGooAgAgACADQQJ0aiIHKAIAIgBBBGooAgAgAEEIaigCABC1gICAACIDGyAEKAIAIghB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QANAIAZBCGogBkEgahDQgICAACAGKAIIQQFHDQEgDiARIAggBigCDCIKGyIJIAsgCSALSxtqIQwgDyAKQQxsIg1qIQogECANaiEJIAIgDWohDQNAIAxFDQEgCiAJKAIINgIIIAogCSkCADcCACANIAoQt4CAgAAgDEF/aiEMIApBDGohCiAJQQxqIQkMAAsLCyACIAEgABC+gICAAAsgBkEwaiSAgICAAAseACAAIAEgAiADIAFBAXJnQQF0QT5zQQAQx4CAgAALuxABDX8jgICAgABBIGsiBiSAgICAACACQXxqIQcCQAJAAkADQAJAAkACQAJAIAFBIUkNACAEDQEgACABIAIgA0EBEK+AgIAADAcLIAFBAkkNBiADIAFBEGpJDQQgAUEBdiEIIAFBD0sNAQJAIAFBB00NACAAIAIQu4CAgAAgACAIQQJ0IglqIAIgCWoQu4CAgABBBCEKDAYLIAIgACgCADYCACACIAhBAnQiCWogACAJaigCADYCAEEBIQoMBQsgACABQQN2IglBHGxqIQsgACAJQQR0aiEMAkAgAUHAAEkNACAAIAwgCyAJELSAgIAAIQ0MAgsgACENIAAoAgAiCUEEaigCACIKIAlBCGooAgAiCSAMKAIAIghBBGooAgAiDiAIQQhqKAIAIg8QtYCAgAAiECAKIAkgCygCACIIQQRqKAIAIhEgCEEIaigCACIIELWAgIAARw0BIAsgDCAQIA4gDyARIAgQtYCAgABzGyENDAELIAAgAiACIAFBAnRqIgkQv4CAgAAgACAIQQJ0IgtqIAIgC2ogCUEgahC/gICAAEEIIQoMAwsgBEF/aiEEIAYgDSgCACIJNgIMIA0gAGtBAnYhEQJAAkAgBUUNACAFKAIAIgtBBGooAgAgC0EIaigCACAJQQRqKAIAIAlBCGooAgAQtYCAgABFDQELIAMgAUkNAiACIAFBAnQiEmohC0EAIQwgACEJIBEhEANAIABBACAQQX1qIgogCiAQSxtBAnRqIQ8CQANAIAkgD08NASACIAtBfGogCSgCACIKQQRqKAIAIApBCGooAgAgDSgCACIIQQRqKAIAIAhBCGooAgAQtYCAgAAiCBsgDEECdGogCjYCACACIAtBeGogCUEEaigCACIKQQRqKAIAIApBCGooAgAgDSgCACIOQQRqKAIAIA5BCGooAgAQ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DAULIABBAToAAUEAIQEMBQsgAkEVNgIUIAAgAyACQRRqENyAgIAANgIEDAMLIAFBADoABCAEQf8BcUEiRg0BIAJBETYCFCADIAJBFGoQ3ICAgAAhASAAQQE6AAAgACABNgIEDAQLIAJBCDYCFCADIAJBFGoQ3ICAgAAhASAAQQE6AAAgACABNgIEDAMLIABBgAI7AQAMAgtBASEBCyAAIAE6AAALIAJBIGokgICAgAALggEBBX8gASgCFCICIAEoAhAiAyACIANLGyEEIAEoAgwhBQJAA0ACQCAEIAJHDQAgAEEAOgABDAILAkAgBSACai0AACIGQXdqIgNBF0sNAEEBIAN0QZOAgARxRQ0AIAEgAkEBaiICNgIUDAELCyAAIAY6AAIgAEEBOgABCyAAQQA6AAALRgEBfyOAgICAAEEQayICJICAgIAAIAJBCGogAEEMahDEgoCAACABIAIoAgggAigCDBC1goCAACEAIAJBEGokgICAgAAgAAvaGAIHfwN+I4CAgIAAQdABayICJICAgIAAIAJBqAFqIAEQ24CAgAACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAIAItAKgBQQFHDQAgAigCrAEhAQwBCwJAIAItAKkBQQFHDQAgAi0AqgEiA0EiRg0GIANBLUYNBSADQdsARg0HIANB5gBGDQQgA0HuAEYNAiADQfQARg0DIANB+wBGDQggA0FQakH/AXFBCkkNCSACQQo2AjggASABIAJBOGoQ3ICAgAAQ3oCAgAAhASAAQf8BOgAAIAAgATYCBAwZCyACQQU2AjggASACQThqENyAgIAAIQELIABB/wE6AAAgACABNgIEDBcLIAEgASgCFEEBajYCFCABQYyKwoAAQQMQ34CAgAAiAUUNByAAQf8BOgAAIAAgATYCBAwWCyABIAEoAhRBAWo2AhQCQCABQY+KwoAAQQMQ34CAgAAiAUUNACAAQf8BOgAAIAAgATYCBAwWCyACQYECOwEADBELIAEgASgCFEEBajYCFAJAIAFBkorCgABBBBDfgICAACIBRQ0AIABB/wE6AAAgACABNgIEDBULIAJBATsBAAwQCyABIAEoAhRBAWo2AhQgAkEYaiABQQAQ4ICAgAAgAikDGEJ/UQ0SIAIgAkEYahDhgICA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gICAgAACQAJAAkADQAJAIAINAEEAIQIMBAsgA0EMaiAAEMyBgIAAIAMtAAwNAiADLQANQQFHDQECQCADLQAOIAEtAABHDQAgAUEBaiEBIAJBf2ohAgwBCwsgA0EJNgIUIAAgA0EUahDNgYCAACECDAILIANBBTYCFCAAIANBFGoQzYGAgAAhAgwBCyADKAIQIQILIANBIGokgICAgAAgAgubBAMFfwF+AX8jgICAgABBIGsiAySAgICAACADQQhqIAEQzIGAgAACQAJAAkACQAJAIAMtAAhBAUcNACADKAIMIQQMAQsCQCADLQAJQQFHDQAgAy0ACiIFQf8BcUEwRw0DAkAgASgCFCIEIAEoAhBPDQAgASgCDCAEai0AAEFQakH/AXFBCkkNAwsgACABIAJCABDOgYCAAAwECyADQQU2AhAgASADQRBqEM2BgIAAIQQLIABCfzcDACAAIAQ2AggMAgsgA0ENNgIQIAEgA0EQahDcgICAACEEIABCfzcDACAAIAQ2AggMAQsCQCAFQU9qQf8BcUEJSQ0AIANBDTYCECABIANBEGoQzYGAgAAhBCAAQn83AwAgACAENgIIDAELIAEoAhQiBCABKAIQIgYgBCAGSxshByAFQVBqrUL/AYMhCCABKAIMIQkDQAJAAkAgByAERg0AIAkgBGotAABBUGoiBUH/AXEiBkEKSQ0BCyAAIAEgAiAIEM6BgIAADAILAkACQCAIQpmz5syZs+bMGVQNACAIQpmz5syZs+bMGVINASAGQQVLDQELIAEgBEEBaiIENgIUIAhCCn4gBa1C/wGDfCEIDAELCyADQRBqIAEgAiAIENSBgIAAAkACQCADKAIQQQFHDQAgACADKAIUNgIIQn8hCAwBCyAAIAMrAxg5AwhCACEICyAAIAg3AwALIANBIGokgICAgAALvQEDAX8BfgF8I4CAgIAAQTBrIgIkgICAgAACQAJAAkACQCABKAIADgMAAQIAC0J/IQMCQCABKwMIIgS9QgGGQv////////9vVg0AIAIgBDkDEEICIQMLIAIgAzcDCCACQQA6ABggACACQQhqIAJBGGoQt4KAgAAMAgsgAEIANwMIIABBAjoAACAAIAEpAwg3AxAMAQsgAEECOgAAIAAgASkDCCIDNwMQIAAgA0I/iDcDCAsgAkEwaiSAgICAAAulBAEGfyOAgICAAEEQayIDJICAgIAAAkACQAJAAkACQAJAAkADQCABKAIIIQQgARDOgoCAACABKAIIIgUgASgCBCIGRg0CIAUgBk8NAwJAIAEoAgAiByAFai0AACIIQdwARg0AIAhBIkYNAiABIAVBAWo2AgggA0EQNgIEIAAgASADQQRqEM+CgIAADAgLIAUgBEkNBCACIAcgBGogBSAEaxDwgICAACABIAVBAWo2AgggASACENCCgIAAIgVFDQALIABBAjYCACAAIAU2AgQMBgsCQCACKAIIRQ0AIAUgBEkNBCACIAcgBGogBSAEaxDwgICAAEEBIQQgASAFQQFqNgIIIANBBGogASACKAIEIAIoAggQ5IKAgAACQAJAIAMoAgQiAQ0AQQIhBCADKAIIIQEMAQsgACADKAIINgIICyAAIAQ2AgAgACABNgIEDAYLIAUgBEkNBCABIAVBAWo2AgggA0EEaiABIAcgBGogBSAEaxDkgoCAAAJAAkAgAygCBCIBDQBBAiEFIAMoAgghAQwBCyAAIAMoAgg2AghBACEFCyAAIAU2AgAgACABNgIEDAULIANBBDYCBCAAIAEgA0EEahDPgoCAAAwECyAFIAZB/IfCgAAQzICAgAAACyAEIAUgBkGsiMKAABDPgICAAAALIAQgBSAGQYyIwoAAEM+AgIAAAAsgBCAFIAZBnIjCgAAQz4CAgAAACyADQRBqJICAgIAAC1EBAX8CQCAAKAIIIgIgACgCAEcNACAAENiBgIAACyAAIAJBAWo2AgggACgCBCACQRhsaiIAIAEpAwA3AwAgACABKQMINwMIIAAgASkDEDcDEAu+AQEBfyOAgICAAEEgayICJICAgIAAIAJBDGogASgCACIBENuAgIAAAkACQAJAIAItAAxBAUcNACACKAIQIQEMAQsCQCACLQANQQFHDQACQCACLQAOQTpGDQAgAkEGNgIUIAEgAkEUahDcgICAACEBDAILIAEgASgCFEEBajYCFCAAIAEQ3YCAgAAMAgsgAkEDNgIUIAEgAkEUahDcgICAACEBCyAAQf8BOgAAIAAgATYCBAsgAkEgaiSAgICAAAvmDgMDfwF+DH8jgICAgABBgAJrIgQkgICAgAACQAJAAkACQAJAIAEoAgAiBUUNACAEQdAAaiAFIAEoAgQgAigCBCIGIAIoAggQg4CAgAAgBEHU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CyAEQYACaiSAgICAAAsYAAJAIAAtAABB/wFGDQAgABDogICAAAsLzAMBB38jgICAgABBEGsiASSAgICAAEEAIQIgACgCCEEAIAAoAgAiAxshBCADQQBHIQUgACgCBCEGIAMhAAJAAkADQAJAIAQNACAFQQFxRQ0DIAINAgNAAkAgBg0AIAMhAkEAIQMMBAsgBkF/aiEGIAMoApgDIQMMAAsLAkACQCAFQQFxRQ0AIAINAQJAA0AgBkUNASAGQX9qIQYgAygCmAMhAwwACwtBACEGQQAhACADIQIMAQtBsIzCgAAQ2ICAgAAACyAEQX9qIQQCQAJAAkADQCAGIAIvAZIDSQ0BIAFBBGogAiAAELiCgIAAIAEoAgQiAkUNAiABKAIMIQYgASgCCCEADAALCwJAIAANACAGQQFqIQAgAiEHDAILIAIgBkECdGpBnANqIQMDQCADKAIAIgdBmANqIQMgAEF/aiIADQALQQAhAAwBC0GkicKAABDYgICAAAALIAIgBkEMbGoiAygCjAIgA0GQAmooAgAQhoCAgAAgAiAGQRhsahDogICAAEEBIQVBACEDIAAhBkEAIQAgByECDAALCwNAIAFBBGogAiADELiCgIAAIAEoAgQiAkUNASABKAIIIQMMAAsLIAFBEGokgICAgAALQwACQAJAAkACQCAALQAADgUBAQECAwALIABBBGoQ54CAgAALDwsgACgCBCAAKAIIEIaAgIAADwsgAEEEahDpgICAAAsaACAAELmCgIAAIAAoAgAgACgCBBCXgYCAAAvfBQMBfwF+An8jgICAgABBkAFrIgIkgICAgAACQAJAAkACQAJAAkACQCABLQAADgYAAQIDBAUACyAAQQA6AAAMBQsgAEEBOgAAIAAgAS0AAToAAQwECwJAAkACQCABKAIIDgMAAQIACyAAQgA3AwggAEECOgAAIAAgASkDEDcDEAwFCyAAQQI6AAAgACABKQMQIgM3AxAgACADQj+INwMIDAQLIAAgASsDEBDrgICAAAwDCyAAIAEoAgggASgCDBDsgICAAAwCCyAAIAFBBGoQ7YCAgAAMAQsgAkEANgIkIAJBADYCHCACQX82AhAgASgCCCEEIAIgASgCDEEAIAEoAgQiARs2AkwgAiAENgJIIAIgATYCRCACQQA2AkAgAiABQQBHIgU2AjwgAiAENgI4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+K7AgABBAhCNgYCAABCPgICAACAAIAIoAgggAigCDBCSgICAACAFIQMgACgCAEF/Rg0ADAILCyAAQX82AgALIAJBEGokgICAgAALqQIBAX9BCEGQARCFgYCAACIBQn83A4gBIAFBCDYChAEgAUHUssCAADYCgAEgAUEENgJ8IAFB4bXAgAA2AnggAUIBNwNwIAFBCDYCbCABQdSywIAANgJoIAFBBTYCZCABQdy1wIAANgJgIAFCfzcDWCABQQo2AlQgAUHKssCAADYCUCABQQQ2AkwgAUHYtcCAADYCSCABQgE3A0AgAUEKNgI8IAFByrLAgAA2AjggAUEENgI0IAFB1LXAgAA2AjAgAUJ/NwMoIAFBDTYCJCABQb2ywIAANgIgIAFBBDYCHCABQdC1wIAANgIYIAFCATcDECABQQ02AgwgAUG9ssCAADYCCCABQQQ2AgQgAUHMtcCAADYCACAAQQY2AgggACABNgIEIABBBjYCAAu3CwMGfwF+AX8jgICAgABB4ABrIgMkgICAgAACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAIAEgAkHctcCAAEEFEJGBgIAADQAgASACQay2wIAAQQkQkYGAgAANASABIAJBtbbAgABBChCRgYCAAA0CIAEgAkG/tsCAAEELEJGBgIAADQMgASACQcq2wIAAQQwQkYGAgAANBCABIAJB1rbAgABBBxCRgYCAAA0FIAEgAkHdtsCAAEEIEJGBgIAADQYgASACQeW2wIAAQQUQkYGAgAANByABIAJB6rbAgABBBhCRgYCAAA0IIAEgAkHwtsCAAEEDEJGBgIAADQkgASACQfO2wIAAQQkQkYGAgAANCiABIAJB/LbAgABBBxCRgYCAAA0LIAEgAkGDt8CAAEEJEJGBgIAADQwgASACQYy3wIAAQQkQkYGAgAANDSABIAJBlbfAgABBChCRgYCAAA0OIANBIGpBn7fAgABBAyABIAIQkoGAgAAgAygCICIERQ0PIAMoAiRBAUcNDyAELQAAQb9/akH/AXFBGUsNDyAAIARBARCTgICAAAwQCyAAQYe4wIAAQQcQk4CAgAAMDwsgAEH8t8CAAEELEJOAgIAADA4LIABB8bfAgABBCxCTgICAAAwNCyAAQei3wIAAQQkQk4CAgAAMDAsgAEHft8CAAEEJEJOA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AQwBCyABIANBAWo2AgAgASADQQN0aiIBKAIMIQMgASgCCCEBCyAAIAM2AgQgACABNgIAC7vNAQIDfwN+I4CAgIAAQeADayIBJICAgIAAIAFBADYCCCABQoCAgICAATcCAEEIQfAEEIWBgIAAIQIgAUEANgKMAyABQQA2AoQDIAFB+ABqQfiuwIAAQQIQk4CAgAAgAUHIA2pBwMDAgABBDhDsgICAAAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAIAEtAMgDQf8BRg0AIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQYW8wIAAQQUQk4CAgAAgAUHIA2pBzsDAgABBDxDsgICAACABLQDIA0H/AUYNASABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHcucCAAEEEEJOAgIAAIAFByANqQbmxwIAAQQQQ7ICAgAAgAS0AyANB/wFGDQIgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB07DAgABBBBCTgICAACABQcgDakHMtcCAAEEEEOyAgIAAIAEtAMgDQf8BRg0DIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANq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IAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakGFvMCAAEEFEJOAgIAAIAFByANqQfnBwIAAQQ0Q7ICAgAAgAS0AyANB/wFGDRUgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB3LnAgABBBBCTgICAACABQcgDakG5scCAAEEEEOyAgIAAIAEtAMgDQf8BRg0WIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQdOwwIAAQQQQk4CAgAAgAUHIA2pB3LXAgABBBRDsgICAACABLQDIA0H/AUYNFyABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakG5scCAAEEEEJOAgIAAIAFByANqQdSywIAAQQgQ7ICAgAAgAS0AyANB/wFGDRggASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB2LHAgABBBBCTgICAACABQgE3A9gDIAFCADcD0AMgAUECOgDIAyABQbADaiABQYQDaiABQfgAaiABQcgDahDlgICAACABQbADahDmgICAACABIAEoAowDIgM2AtADIAEgASkChAM3AE4gASADNgBWIAFBADYCjAMgAUEANgKEAyABQfgAakH4rsCAAEECEJOAgIAAIAFByANqQZjCwIAAQQsQ7ICAgAAgAS0AyANB/wFGDRkgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpBhbzAgABBBRCTgICAACABQcgDakGjwsCAAEEMEOyAgIAAIAEtAMgDQf8BRg0aIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQdy5wIAAQQQQk4CAgAAgAUHIA2pBubHAgABBBBDsgICAACABLQDIA0H/AUYNGyABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHTsMCAAEEEEJOAgIAAIAFByANqQeG1wIAAQQQQ7ICAgAAgAS0AyANB/wFGDRwgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpBubHAgABBBBCTgICAACABQcgDakHUssCAAEEIEOyAgIAAIAEtAMgDQf8BRg0dIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQdixwIAAQQQQk4CAgAAgAUJ/NwPYAyABQgE3A9ADIAFBAjoAyAMgAUGwA2ogAUGEA2ogAUH4AGogAUHIA2oQ5YCAgAAgAUGwA2oQ5oCAgAAgASABKAKMAyIDNgLQAyABIAEpAoQDNwBdIAEgAzYAZSABQQA2AvwCIAFBADYC9AIgAUH4AGpB+K7AgABBAhCTgICAACABQcgDakGSuMCAAEEFEOyAgIAAIAEtAMgDQf8BRg0eIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFB9AJqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQYW8wIAAQQUQk4CAgAAgAUHIA2pBwMLAgABBBRDsgICAACABLQDIA0H/AUYNHyABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQfQCaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHcucCAAEEEEJOAgIAAIAFByANqQZK4wIAAQQUQ7ICAgAAgAS0AyANB/wFGDSAgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUH0AmogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUGEA2pBxcLAgABBBRCTgICAAEEIQTAQhYGAgAAhAyABQcgDakGstsCAAEEJEOyAgIAAIAEtAMgDQf8BRg0hIAEgASkD2AM3A4gBIAEgASkD0AM3A4ABIAEgASkDyAM3A3ggAUHIA2pBtbbAgABBChDsgICAACABLQDIA0H/AUYNIiABIAEpA9gDIgQ3A8ADIAEgASkD0AMiBTcDuAMgASABKQPIAyIGNwOwAyADIAEpA4gBNwMQIAMgASkDgAE3AwggAyABKQN4NwMAIAMgBjcDGCADIAU3AyAgAyAENwMoIAFBAjYC1AMgASADNgLQAyABQQI2AswDIAFBBDoAyAMgAUGwA2ogAUH0AmogAUGEA2ogAUHIA2oQ5YCAgAAgAUGwA2oQ5oCAgAAgASABKAL8AiIDNgLQAyABIAEpAvQCNwBsIAEgAzYAdCABQQA2AowDIAFBADYChAMgAUH4AGpB+K7AgABBAhCTgICAACABQcgDakHcwsCAAEELEOyAgIAAIAEtAMgDQf8BRg0jIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQYW8wIAAQQUQk4CAgAAgAUHIA2pB58LAgABBFRDsgICAACABLQDIA0H/AUYNJCABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHcucCAAEEEEJOAgIAAIAFByANqQbmxwIAAQQQQ7ICAgAAgAS0AyANB/wFGDSUgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB07DAgABBBBCTgICAACABQcgDakH8tsCAAEEHEOyAgIAAIAEtAMgDQf8BRg0mIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQbmxwIAAQQQQk4CAgAAgAUHIA2pB4rLAgABBCBDsgICAACABLQDIA0H/AUYNJyABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHYscCAAEEEEJOAgIAAIAFCfzcD2AMgAUIBNwPQAyABQQI6AMgDIAFBsANqIAFBhANqIAFB+ABqIAFByANqEOWAgIAAIAFBsANqEOaAgIAAIAEgASgCjAMiAzYC0AMgASABKQKEAzcAlgEgASADNgCeASABQQA2AowDIAFBADYChAMgAUH4AGpB+K7AgABBAhCTgICAACABQcgDakGMw8CAAEENEOyAgIAAIAEtAMgDQf8BRg0oIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQYW8wIAAQQUQk4CAgAAgAUHIA2pBmcPAgABBFBDsgICAACABLQDIA0H/AUYNKSABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHcucCAAEEEEJOAgIAAIAFByANqQbmxwIAAQQQQ7ICAgAAgAS0AyANB/wFGDSogASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB07DAgABBBBCTgICAACABQcgDakGDt8CAAEEJEOyAgIAAIAEtAMgDQf8BRg0rIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQbmxwIAAQQQQk4CAgAAgAUHIA2pB4rLAgABBCBDsgICAACABLQDIA0H/AUYNLCABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHYscCAAEEEEJOAgIAAIAFCATcD2AMgAUIANwPQAyABQQI6AMgDIAFBsANqIAFBhANqIAFB+ABqIAFByANqEOWAgIAAIAFBsANqEOaAgIAAIAEgASgCjAMiAzYC0AMgASABKQKEAzcApQEgASADNgCtASABQQA2AowDIAFBADYChAMgAUH4AGpB+K7AgABBAhCTgICAACABQcgDakHAw8CAAEENEOyAgIAAIAEtAMgDQf8BRg0tIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQYW8wIAAQQUQk4CAgAAgAUHIA2pBzcPAgABBHRDsgICAACABLQDIA0H/AUYNLiABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHcucCAAEEEEJOAgIAAIAFByANqQbmxwIAAQQQQ7ICAgAAgAS0AyANB/wFGDS8gASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB07DAgABBBBCTgICAACABQcgDakGMt8CAAEEJEOyAgIAAIAEtAMgDQf8BRg0wIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQbmxwIAAQQQQk4CAgAAgAUHIA2pB3LLAgABBBhDsgICAACABLQDIA0H/AUYNMSABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHYscCAAEEEEJOAgIAAIAFCfzcD2AMgAUIBNwPQAyABQQI6AMgDIAFBsANqIAFBhANqIAFB+ABqIAFByANqEOWAgIAAIAFBsANqEOaAgIAAIAEgASgCjAMiAzYC0AMgASABKQKEAzcAtAEgASADNgC8ASABQQA2AowDIAFBADYChAMgAUH4AGpB+K7AgABBAhCTgICAACABQcgDakH8w8CAAEEOEOyAgIAAIAEtAMgDQf8BRg0yIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQYW8wIAAQQUQk4CAgAAgAUHIA2pBisTAgABBGxDsgICAACABLQDIA0H/AUYNMyABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHcucCAAEEEEJOAgIAAIAFByANqQbmxwIAAQQQQ7ICAgAAgAS0AyANB/wFGDTQgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB07DAgABBBBCTgICAACABQcgDakGVt8CAAEEKEOyAgIAAIAEtAMgDQf8BRg01IAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQbmxwIAAQQQQk4CAgAAgAUHIA2pB3LLAgABBBhDsgICAACABLQDIA0H/AUYNNiABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHYscCAAEEEEJOAgIAAIAFCATcD2AMgAUIANwPQAyABQQI6AMgDIAFBsANqIAFBhANqIAFB+ABqIAFByANqEOWAgIAAIAFBsANqEOaAgIAAIAEgASgCjAMiAzYC0AMgASABKQKEAzcAwwEgASADNgDLASABQQA2AowDIAFBADYChAMgAUH4AGpB+K7AgABBAhCTgICAACABQcgDakG4xMCAAEENEOyAgIAAIAEtAMgDQf8BRg03IAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQYW8wIAAQQUQk4CAgAAgAUHIA2pBxcTAgABBHBDsgICAACABLQDIA0H/AUYNOCABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHcucCAAEEEEJOAgIAAIAFByANqQeHEwIAAQQQQ7ICAgAAgAS0AyANB/wFGDTkgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB07DAgABBBBCTgICAACABQcgDakHlxMCAAEEEEOyAgIAAIAEtAMgDQf8BRg06IAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQfC5wIAAQQYQk4CAgAAgAUHIA2pB6cTAgABBDBDsgICAACABLQDIA0H/AUYNOyABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABIAEoAowDIgM2ArgDIAEgASkChAM3ANIBIAEgAzYA2gEgAUEANgKMAyABQQA2AoQDIAFB+ABqQfiuwIAAQQIQk4CAgAAgAUHIA2pBiMXAgABBBRDsgICAACABLQDIA0H/AUYNPCABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakGFvMCAAEEFEJOAgIAAIAFByANqQY3FwIAAQQUQ7ICAgAAgAS0AyANB/wFGDT0gASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGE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ucCAAEEGEJOAgIAAIAFByANqQfLHwIAAQQcQ7ICAgAAgAS0AyANB/wFGDV4gASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgASABKAKMAyIDNgK4AyABIAEpAoQDNwC7AiABIAM2AMMCIAFBADYCjAMgAUEANgKEAyABQfgAakH4rsCAAEECEJOAgIAAIAFByANqQYzIwIAAQQQQ7ICAgAAgAS0AyANB/wFGDV8gASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpBhbzAgABBBRCTgICAACABQcgDakGQyMCAAEEPEOyAgIAAIAEtAMgDQf8BRg1gIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQdy5wIAAQQQQk4CAgAAgAUHIA2pB4cTAgABBBBDsgICAACABLQDIA0H/AUYNYSABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQYQDaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHTsMCAAEEEEJOAgIAAIAFByANqQZ/IwIAAQQQQ7ICAgAAgAS0AyANB/wFGDWIgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGEA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB8LnAgABBBhCTgICAACABQcgDakGjyMCAAEEKEOyAgIAAIAEtAMgDQf8BRg1jIAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBhANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAEgASgCjAMiAzYCuAMgASABKQKEAzcAygIgASADNgDSAiABQQA2AowDIAFBADYChAMgAUH4AGpB+K7AgABBAhCTgICAACABQcgDakHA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QbADahDlgICAACABQcgDahDmgICAACABIAEoAqgDIgM2ArgDIAEgASkCoAM3AIcDIAEgAzYAjwMgAUEANgKoAyABQQA2AqADIAFB+ABqQfiuwIAAQQIQk4CAgAAgAUHIA2pBtMrAgABBBhDsgICAACABLQDIA0H/AUYNeCABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQaADaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakGFvMCAAEEFEJOAgIAAIAFByANqQbrKwIAAQQ8Q7ICAgAAgAS0AyANB/wFGDXkgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGgA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUH4AGpB3LnAgABBBBCTgICAACABQcgDakHhxMCAAEEEEOyAgIAAIAEtAMgDQf8BRg16IAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBoANqIAFB+ABqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFB+ABqQdOwwIAAQQQQk4CAgAAgAUHIA2pBycrAgABBBBDsgICAACABLQDIA0H/AUYNeyABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQaADaiABQfgAaiABQbADahDlgICAACABQcgDahDmgICAACABQfgAakHwucCAAEEGEJOAgIAAIAFByANqQc3KwIAAQQwQ7ICAgAAgAS0AyANB/wFGDXwgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGgA2ogAUH4AGogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgASABKAKoAyIDNgK4AyABIAEpAqADNwB7IAEgAzYAgwEgAUEANgKcAyABQQA2ApQDIAFBoANqQfiuwIAAQQIQk4CAgAAgAUHIA2pBobXAgABBBRDsgICAACABLQDIA0H/AUYNfSABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQZQDaiABQaADaiABQbADahDlgICAACABQcgDahDmgICAACABQaADakGFvMCAAEEFEJOAgIAAIAFByANqQezKwIAAQRAQ7ICAgAAgAS0AyANB/wFGDX4gASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGUA2ogAUGgA2ogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUGgA2pB3LnAgABBBBCTgICAACABQcgDakHhxMCAAEEEEOyAgIAAIAEtAMgDQf8BRg1/IAEgASkD2AM3A8ADIAEgASkD0AM3A7gDIAEgASkDyAM3A7ADIAFByANqIAFBlANqIAFBoANqIAFBsANqEOWAgIAAIAFByANqEOaAgIAAIAFBoANqQdOwwIAAQQQQk4CAgAAgAUHIA2pB/MrAgABBAhDsgICAACABLQDIA0H/AUYNgAEgASABKQPYAzcDwAMgASABKQPQAzcDuAMgASABKQPIAzcDsAMgAUHIA2ogAUGUA2ogAUGgA2ogAUGwA2oQ5YCAgAAgAUHIA2oQ5oCAgAAgAUGgA2pB8LnAgABBBhCTgICAACABQcgDakH+ysCAAEELEOyAgIAAIAEtAMgDQf8BRg2BASABIAEpA9gDNwPAAyABIAEpA9ADNwO4AyABIAEpA8gDNwOwAyABQcgDaiABQZQDaiABQaADaiABQbADahDlgICAACABQcgDahDmgICAACABIAEoApwDIgM2AqgDIAEgASkClAM3ALMDIAEgAzYAuwMgAkEFOgAAIAIgASkADzcAASACIAEpABY3AAggAkEFOgAYIAIgASkAHjcAGSACIAEpACU3ACAgAkEFOgAwIAJBBToASCACIAEpAC03ADEgAiABKQA0NwA4IAIgASkAPDcASSACIAEpAEM3AFAgAkEFOgBgIAIgASkAUjcAaCACIAEpAEs3AGEgAkEFOgB4IAIgASkAYTcAgAEgAiABKQBaNwB5IAJBBToAkAEgAiABKQBwNwCYASACIAEpAGk3AJEBIAJBBToAqAEgAiABKQCaATcAsAEgAiABKQCTATcAqQEgAkEFOgDAASACIAEpAKkBNwDIASACIAEpAKIBNwDBASACQQU6ANgBIAIgASkAuAE3AOABIAIgASkAsQE3ANkBIAJBBToA8AEgAiABKQDHATcA+AEgAiABKQDAATcA8QEgAkEFOgCIAiACIAEpANYBNwCQAiACIAEpAM8BNwCJAiACQQU6AKACIAIgASkA5QE3AKgCIAIgASkA3gE3AKECIAJBBToAuAIgAiABKQD0ATcAwAIgAiABKQDtATcAuQIgAkEFOgDQAiACIAEpAIMCNwDYAiACIAEpAPwBNwDRAiACQQU6AOgCIAIgASkAkgI3APACIAIgASkAiwI3AOkCIAJBBToAgAMgAiABKQChAjcAiAMgAiABKQCaAjcAgQMgAkEFOgCYAyACIAEpALACNwCgAyACIAEpAKkCNwCZAyACQQU6ALADIAIgASkAvwI3ALgDIAIgASkAuAI3ALEDIAJBBToAyAMgAiABKQDOAjcA0AMgAiABKQDHAjcAyQMgAkEFOgDgAyACIAEpAN0CNwDoAyACIAEpANYCNwDhAyACQQU6APgDIAIgASkA7AI3AIAEIAIgASkA5QI3APkDIAJBBToAkAQgAiABKQD7AjcAmAQgAiABKQD0AjcAkQQgAkEFOgCoBCACIAEpAIsDNwCwBCACIAEpAIQDNwCpBCACQQU6AMAEIAIgASkAfzcAyAQgAiABKQB4NwDBBCACQQU6ANgEIAIgASkAtwM3AOAEIAIgASkAsAM3ANkEAkAgASgCACABKAIIIgNrQRlLDQAgASADQRpBCEEYEP+AgIAAIAEoAgghAwsgASgCBCADQRhsaiACQfAE/AoAACABIANBGmo2AghBGiACEJeBgIAAIAAgASgCCDYCCCAAIAEpAgA3AgAgAUHgA2okgICAgAAPCyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDAwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGwwMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBsMDAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDAwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGwwMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB4MDAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQeDAwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHgwMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB4MDAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQeDAwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGIwcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBiMHAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQYjBwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGIwcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBiMHAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbTBwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEG0wcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBtMHAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbTBwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEG0wcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB4MHAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQeDBwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHgwcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB4MHAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQeDBwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGIwsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBiMLAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQYjCwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGIwsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBiMLAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDCwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGwwsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBsMLAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDCwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGwwsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBzMLAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQczCwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHMwsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBzMLAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQczCwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEH8wsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB/MLAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfzCwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEH8wsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB/MLAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDDwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGww8CAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBsMPAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDDwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGww8CAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB7MPAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQezDwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHsw8CAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB7MPAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQezDwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGoxMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBqMTAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQajEwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGoxMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBqMTAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfjEwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEH4xMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB+MTAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfjEwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEH4xMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBmMXAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQZjFwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGYxcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBmMXAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQZjFwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHIxcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABByMXAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQcjFwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHIxcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABByMXAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQezFwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHsxcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB7MXAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQezFwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHsxcCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBrMbAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQazGwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGsxsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBrMbAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQazGwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHwxsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB8MbAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfDGwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHwxsCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB8MbAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbTHwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEG0x8CAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBtMfAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbTHwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEG0x8CAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB/MfAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfzHwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEH8x8CAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB/MfAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfzHwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGwyMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBsMjAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDIwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGwyMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBsMjAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfDIwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHwyMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB8MjAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQfDIwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHwyMCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBsMnAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDJwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGwycCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBsMnAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQbDJwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHoycCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB6MnAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQejJwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEHoycCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABB6MnAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQaTKwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyABQbADakGs6sCAAEGkysCAABCHgYCAAAALIAEgASgCzAM2ArADQbzqwIAAQSsgAUGwA2pBrOrAgABBpMrAgAAQh4GAgAAACyABIAEoAswDNgKwA0G86sCAAEErIAFBsANqQazqwIAAQaTKwIAAEIeBgIAAAAsgASABKALMAzYCsANBvOrAgABBKyAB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k4CAgAAgAkGoAWpEzczMzMzM7D8Q64CAgAAgAi0AqAFB/wFGDQkgAiACKQO4ATcDoAEgAiACKQOwATcDmAEgAiACKQOoATcDkAEgAkGoAWogAkGAAWogAkEwaiACQZABahDlgICAACACQagBahDmgICAACACQTBqQYW8wIAAQQUQk4CAgAAgAkGoAWpBs8/AgABBAxDsgICAACACLQCoAUH/AUYNCiACIAIpA7gBNwOgASACIAIpA7ABNwOYASACIAIpA6gBNwOQASACQagBaiACQYABaiACQTBqIAJBkAFqEOWAgIAAIAJBqAFqEOaAgIAAIAIgAigCiAEiBDYCmAEgAiACKQKAATcAGyACIAQ2ACMgAkEANgKIASACQQA2AoABIAJBMGpBgb/AgABBBRCTgICAACACQagBakRWDi2yne/vPxDrgICAACACLQCoAUH/AUYNCyACIAIpA7gBNwOgASACIAIpA7ABNwOYASACIAIpA6gBNwOQASACQagBaiACQYABaiACQTBqIAJBkAFqEOWAgIAAIAJBqAFqEOaAgIAAIAJBMGpBhbzAgABBBRCTgICAACACQagBakG2z8CAAEEQEOyAgIAAIAItAKgBQf8BRg0MIAIgAikDuAE3A6ABIAIgAikDsAE3A5gBIAIgAikDqAE3A5ABIAJBqAFqIAJBgAFqIAJBMGogAkGQAWoQ5YCAgAAgAkGoAWoQ5oCAgAAgAiACKAKIASIENgKYASACIAIpAoABNwAzIAIgBDYAOyACQQA2AnwgAkEANgJ0IAJBgAFqQYG/wIAAQQUQk4CAgAAgAkGoAWogAxDrgICAACACLQCoAUH/AUYNDSACIAIpA7gBNwOgASACIAIpA7ABNwOYASACIAIpA6gBNwOQASACQagBaiACQfQAaiACQYABaiACQZABahDlgICAACACQagBahDmgICAACACQYABakGFvMCAAEEFEJOAgIAAIAJBqAFqIAIoAgQiBCACKAIIEOyAgIAAIAItAKgBQf8BRg0OIAIgAikDuAE3A6ABIAIgAikDsAE3A5gBIAIgAikDqAE3A5ABIAJBqAFqIAJB9ABqIAJBgAFqIAJBkAFqEOWAgIAAIAJBqAFqEOaAgIAAIAIgAigCfCIFNgKIASACIAIpAnQ3AJMBIAIgBTYAmwEgAUEFOgAAIAEgAikAVTcAASABIAIpAFw3AAggAUEFOgAYIAEgAikAZDcAGSABIAIpAGs3ACAgAUEFOgAwIAFBBToASCABIAIpABg3ADEgASACKQAfNwA4IAEgAikAMDcASSABIAIpADc3AFAgAUEFOgBgIAEgAikAlwE3AGggASACKQCQATcAYSACQQU2ArQBIAIgATYCsAEgAkEFNgKsASACQQQ6AKgBIAJBkAFqIAJBDGogAkHIAGogAkGoAWoQ5YCAgAAgAkGQAWoQ5oCAgAAgACACKAIUNgIMIAAgAikCDDcCBCAAQQU6AAAgAigCACAEEIaAgIAAIAJBwAFqJICAgIAADwsgAiACKAKsATYCkAFBvOrAgABBKyACQZABakGs6sCAAEG8zsCAABCHgYCAAAALIAIgAigCrAE2ApABQbzqwIAAQSsgAkGQAWpBrOrAgABBvM7AgAAQh4GAgAAACyACIAIoAqwBNgKQAUG86sCAAEErIAJBkAFqQazqwIAAQbzOwIAAEIeBgIAAAAsgAiACKAKsATYCkAFBvOrAgABBKyACQZABakGs6sCAAEG8zsCAABCHgYCAAAALIAIgAigCrAE2ApABQbzqwIAAQSsgAkGQAWpBrOrAgABBvM7AgAAQh4GAgAAACyACIAIoAqwBNgKQAUG86sCAAEErIAJBkAFqQazqwIAAQbzOwIAAEIeBgIAAAAsgAiACKAKsATYCkAFBvOrAgABBKyACQZABakGs6sCAAEG8zsCAABCHgYCAAAALIAIgAigCrAE2ApABQbzqwIAAQSsgAkGQAWpBrOrAgABBvM7AgAAQh4GAgAAACyACIAIoAqwBNgKQAUG86sCAAEErIAJBkAFqQazqwIAAQbzOwIAAEIeBgIAAAAsgAiACKAKsATYCkAFBvOrAgABBKyACQZABakGs6sCAAEG8zsCAABCHgYCAAAALIAIgAigCrAE2ApABQbzqwIAAQSsgAkGQAWpBrOrAgABBvM7AgAAQh4GAgAAACyACIAIoAqwBNgKQAUG86sCAAEErIAJBkAFqQazqwIAAQbzOwIAAEIeBgIAAAAsgAiACKAKsATYCkAFBvOrAgABBKyACQZABakGs6sCAAEG8zsCAABCHgYCAAAALIAIgAigCrAE2ApABQbzqwIAAQSsgAkGQAWpBrOrAgABBvM7AgAAQh4GAgAAACyACIAIoAqwBNgKQAUG86sCAAEErIAJBkAFqQazqwIAAQbzOwIAAEIeBgIAAAAulAgEBfyOAgICAAEEwayICJICAgIAAIAIgATkDCAJAAkACQCABRAAAAAAAAAAAYQ0AAkACQCABmUQAADQm9WsMQ2NFDQAgASABnaFEAAAAAAAAAABhDQELIAJBADYCGCACQoCAgIAQNwIQIAJB+O3AgAA2AiAgAkKggICABjcCJCACIAJBEGo2AhwgAkEIaiACQRxqEKeBgIAADQIgACACKAIYNgIIIAAgAikCEDcCAAwDCyACIAH8BjcDECACQYeAgIAANgIgIAIgAkEQajYCHCAAQbOPwIAAIAJBHGoQlIGAgAAMAgsgAEHAg8GAAEEBEJOAgIAADAELQYCtwoAAQTcgAkEvakGQ7sCAAEG4rcKAABCHgYCAAAALIAJBMGokgICAgAALzwcBBX8jgICAgABB4ABrIgIkgICAgAAgAkEoaiABQcbPwIAAQQ0QmIGAgAACQAJAAkACQAJAAkACQCACKAIoIgNBf0YNACAAIAIpAiw3AwggACADNgIEIABB/wE6AAAMAQsgAS0AAEEFRw0BIAJBADYCGCACQoCAgIDAADcCECACQQA2AiQgAkKAgICAgAE3AhwgASgCBCIEIAEoAggiBUGOuMCAAEEEQeTPwIAAEKSBgIAAIgEtAABBBUcNAiABKAIIIQMgAiABKAIMQQAgASgCBCIBGzYCSCACIAM2AkQgAiABNgJAIAJBADYCPCACIAFBAEciBjYCOCACIAM2AjQgAiABNgIwIAJBADYCLCACIAY2AigCQANAIAJBKGoQ/oCAgAAiAUUNASACQcwAaiABQQRqKAIAIAFBCGooAgAQ1ICAgAAgAkEENgJcIAJBjrjAgAA2AlggAkEQaiACQRxqIAJBzABqQY64wIAAQQQQg4GAgAAMAAsLIAQgBUGSuMCAAEEFQYTQwIAAEKSBgIAAIgMtAABBBEcNAyADKAIMQRhsIQEgAygCCCEDAkADQCABRQ0BIAJBCGogAxCPgICAACACKAIIIgZFDQYgAkEoaiAGIAIoAgwQk4CAgAAgAkEFNgI4IAJBkrjAgAA2AjQgAkEQaiACQRxqIAJBKGpBkrjAgABBBRCDgYCAACABQWhqIQEgA0EYaiEDDAALCyAEIAVBl7jAgABBBUGk0MCAABCkgYCAACIBLQAAQQVHDQUgASgCCCEDIAIgASgCDEEAIAEoAgQiARs2AkggAiADNgJEIAIgATYCQCACQQA2AjwgAiABQQBHIgY2AjggAiADNgI0IAIgATYCMCACQQA2AiwgAiAGNgIoAkADQCACQShqEP6AgIAAIgFFDQEgAkHMAGogAUEEaigCACABQQhqKAIAENSAgIAAIAJBBTYCXCACQZe4wIAANgJYIAJBEGogAkEcaiACQcwAakGXuMCAAEEFEIOBgIAADAALCyAAQQQ6AAAgAiACKQIcNwArIAAgAikAKDcAASACIAIoAiQ2ADMgACACKQAvNwAIIAIoAhghAyACKAIUIgYhAQJAA0AgA0UNASABKAIAIAFBBGooAgAQhoCAgAAgA0F/aiEDIAFBFGohAQwACwsgAigCECAGQQRBFBCjgICAAAsgAkHgAGokgICAgAAPC0HUz8CAABDYgICAAAALQfTPwIAAENiAgIAAAAtBlNDAgAAQ2ICAgAAAC0HE0MCAABDYgICAAAALQbTQwIAAENiAgIAAAAsqAAJAIAAgASACIAMQgYCAgAAiAw0AQeDtwIAAQRYgBBCJgICAAAALIAMLnxkEAn8BfAJ+A38jgICAgABB4AFrIgUkgICAgAAgBSADNgI0IAUgAjYCMAJAAkACQAJAIAEtAABBBUcNACAFQegAaiABKAIEIgIgASgCCCIGQZy4wIAAQQcQgYCAgAAQkICAgAAgBSgCaEUNASAFKQNwQgFSDQEgBUEHNgJkIAVBqM3AgAA2AmAgBUEHNgJcIAVBhr3AgAA2AlggBUEHNgJUIAVBqLPAgAA2AlAgBUEENgJMIAVBlLPAgAA2AkggBUEHNgJEIAVB0L3AgAA2AkAgBUEHNgI8IAVBnLjAgAA2AjggBSABKAIMQQAgAhs2AogBIAUgBjYChAEgBSACNgKAASAFQQA2AnwgBSACQQBHIgE2AnggBSAGNgJ0IAUgAjYCcCAFQQA2AmwgBSABNgJoA0AgBUHoAGoQ/oCAgAAiAUUNAyAFIAE2AtQBIAVBOGpBBiABKAIEIAEoAggQmYGAgAANAAsgBUGEgICAADYCxAEgBUGFgICAADYCvAEgBSAFQdQBajYCwAEgBSAFQTBqNgK4ASAAQa+swIAAIAVBuAFqEJSBgIAADAMLIAVBOGogARCcgYCAACAFQYaAgIAANgJ0IAVBhYCAgAA2AmwgBSAFQThqNgJwIAUgBUEwajYCaCAAQZmJwIAAIAVB6ABqEJSBgIAAIAUoAjggBSgCPBCGgICAAAwCCyAFQThqIAIgBkGcuMCAAEEHEIGAgIAAIgFBmM7AgAAgARsQnIGAgAAgBUGGgICAADYCdCAFQYWAgIAANgJsIAUgBUE4ajYCcCAFIAVBMGo2AmggAEHujcCAACAFQegAahCUgYCAACAFKAI4IAUoAjwQhoCAgAAMAQsgBUHwAGogBUE4akEw/AoAACAFQoCAgIDgADcCaAJAA0AgBUEoaiAFQegAakEGEJWBgIAAIAUoAigiAUUNASAFKAIsIQMgBSABNgLUASAFIAM2AtgBIAIgBiABIAMQgICAgAANAAsgBUGFgICAADYCxAEgBUGFgICAADYCvAEgBSAFQdQBajYCwAEgBSAFQTBqNgK4ASAAQf2qwIAAIAVBuAFqEJSBgIAADAELIAVBIGogAiAGQdC9wIAAQQdBwNXAgAAQpIGAgAAQj4CAgAACQAJAAkACQAJAIAUoAiAiAUEBIAEbIgMgBSgCJEEAIAEbIgFB+LvAgABBDRCmgYCAAEUNACADIAFBsLzAgABBBBCmgYCAAA0BCyAFQegAaiAEQae0wIAAQQcQjYGAgAAQgoGAgAAgBSAFKwNwRCuHFtnO9+8/IAUoAmgbOQOgASAFQegAaiACIAZBlLPAgABBBEHQ1cCAABCkgYCAABCCgYCAAAJAIAUoAmgNACAFQdQBaiACIAZBlLPAgABBBEGYs8CAABCkgYCAABCcgYCAACAFQYaAgIAANgJ8IAVBiYCAgAA2AnQgBUGFgICAADYCbCAFIAVB1AFqNgJ4IAUgBUGgAWo2AnAgBSAFQTBqNgJoIAVBuAFqQQRyQd+LwIAAIAVB6ABqEJSBgIAAIAUoAtQBIAUoAtgBEIaAgIAAIAUoArwBIQEgACAFKwPAATkCBCAAIAE2AgAMBQsCQAJAIAUrA3AiB70iCEL///////////8AgyIJQn98Qv////////8HVCAIQgBTIgpxIAlCgICAgICAgPj/AFFyIAlCgICAgICAgPj/AFVyIAlCgICAgICAgHh8QoCAgICAgIDw/wBUIApxcg0AIAcgBSsDoAFkRQ0BCyAFQbgBaiACIAZBlLPAgABBBEHY1sCAABCkgYCAABCcgYCAACAFQYaAgIAANgJ8IAVBiYCAgAA2AnQgBUGFgICAADYCbCAFIAVBuAFqNgJ4IAUgBUGgAWo2AnAgBSAFQTBqNgJoIABB34vAgAAgBUHoAGoQlIGAgAAgBSgCuAEgBSgCvAEQhoCAgAAMBQsgAyABQfi7wIAAQQ0QkYGAgAAhAQJAIAdEAAAAAAAAAABhDQAgAQ0CCyAFQegAaiACIAZBqLPAgABBB0Hg1cCAABCkgYCAABCCgYCAAAJAIAUoAmgNACAFQdQBaiACIAZBqLPAgABBB0Gws8CAABCkgYCAABCcgYCAACAFQYaAgIAANgJ0IAVBhYCAgAA2AmwgBSAFQdQBajYCcCAFIAVBMGo2AmggBUG4AWpBBHJBx4zAgAAgBUHoAGoQlIGAgAAgBSgC1AEgBSgC2AEQhoCAgAAgBSgCvAEhASAAIAUrA8ABOQIEIAAgATYCAAwFCwJAIAUrA3C9IglCf3xC/////////wdUIAlC////////////AINCgICAgICAgHh8QoCAgICAgIDw/wBUIAlCf1Vxcg0AIAVBuAFqIAIgBkGos8CAAEEHQbjWwIAAEKSBgIAAEJyBgIAAIAVBhoCAgAA2AnQgBUGFgICAADYCbCAFIAVBuAFqNgJwIAUgBUEwajYCaCAAQceMwIAAIAVB6ABqEJSBgIAAIAUoArgBIAUoArwBEIaAgIAADAULIAVBqAFqIAQQjIGAgAAgBUEYaiACIAZBhr3AgABBB0Hw1cCAABCkgYCAABCPgICAAEEAIQEgBSgCHEEAIAUoAhgiBBshCiAFKAKwASILQQxsIQMgBEEBIAQbIQwgBSgCrAEhBAJAA0AgAyABRg0BIAQgAUEMaiIBakF0aiAMIAoQqIGAgABFDQALAkAgAiAGQajNwIAAQQdBkNbAgAAQpIGAgAAiAS0AAEEFRw0AIAFBBGohAgwECyAFQYWAgIAANgK8ASAFIAVBMGo2ArgBIAVB6ABqQe+jwIAAIAVBuAFqEJSBgIAAIAUoAmwhAiAFKAJoIgFBf0YNAyAAIAUoAnA2AgggACACNgIEIAAgATYCAAwECyAFQdQBaiACIAZBhr3AgABBB0GA1sCAABCkgYCAABCcgYCAACAFQbgBaiAEIAtB3NTAgABBARCIgICAACAFQYaAgIAANgJ8IAVBhoCAgAA2AnQgBUGFgICAADYCbCAFIAVBuAFqNgJ4IAUgBUHUAWo2AnAgBSAFQTBqNgJoIABBtanAgAAgBUHoAGoQlIGAgAAgBSgCuAEgBSgCvAEQhoCAgAAgBSgC1AEgBSgC2AEQhoCAgAAMAwsgBUG4AWogAiAGQdC9wIAAQQdB6NbAgAAQpIGAgAAQnIGAgAAgBUGGgICAADYCdCAFQYWAgIAANgJsIAUgBUG4AWo2AnAgBSAFQTBqNgJoIABBt6bAgAAgBUHoAGoQlIGAgAAgBSgCuAEgBSgCvAEQhoCAgAAMAwsgBUG4AWogAiAGQZSzwIAAQQRByNbAgAAQpIGAgAAQnIGAgAAgBUGGgICAADYCdCAFQYWAgIAANgJsIAUgBUG4AWo2AnAgBSAFQTBqNgJoIABBtI3AgAAgBUHoAGoQlIGAgAAgBSgCuAEgBSgCvAEQhoCAgAAMAgsgAkEEaigCACEDIAUgAigCCEEAIAIoAgAiARs2AogBIAUgAzYChAEgBSABNgKAASAFQQA2AnwgBSABQQBHIgY2AnggBSADNgJ0IAUgATYCcCAFQQA2AmwgBSAGNgJoAkADQCAFQRBqIAVB6ABqEO6AgIAAAkACQCAFKAIQIgFFDQAgBSgCFCEDIAUgATYCtAFBoNbAgABBAyABKAIEIAEoAggQmYGAgAANASAFQYSAgIAANgLEASAFQYWAgIAANgK8ASAFIAVBtAFqNgLAASAFIAVBMGo2ArgBIABBuqXAgAAgBUG4AWoQlIGAgAAMBAsgBUEINgKEASAFQYDJwIAANgKAASAFQQQ2AnwgBUGdtcCAADYCeCAFQQQ2AnQgBUGZtcCAADYCcCAFQoCAgIAwNwJoA0AgBUEIaiAFQegAakEDEJWBgIAAIAUoAggiAUUNAyAFKAIMIQMgBSABNgLUASAFIAM2AtgBIAIoAgAgAkEEaigCACABIAMQgICAgAANAAsgBUGFgICAADYCxAEgBUGFgICAADYCvAEgBSAFQdQBajYCwAEgBSAFQTBqNgK4ASAAQZSCwIAAIAVBuAFqEJSBgIAADAMLIAMtAABBAUYNAAsgBUHUAWogAxCcgYCAACAFQYaAgIAANgLMASAFQYSAgIAANgLEASAFQYWAgIAANgK8ASAFIAVB1AFqNgLIASAFIAVBtAFqNgLAASAFIAVBMGo2ArgBIABBpYrAgAAgBUG4AWoQlIGAgAAgBSgC1AEgBSgC2AEQhoCAgAAMAQsgAEF/NgIAIAVBqAFqEKCAgIAADAELIAVBqAFqEKCAgIAACyAFQeABaiSAgICAAAsTACAAIAEgAiADEJGBgIAAQQFzC04CAn8BfCABKAIIIgJBgICAAXEhAyAAKwMAIQQCQCACQYCAgIABcQ0AIAEgBCADQQBHEKCCgIAADwsgASAEIANBAEcgAS8BDhCfgoCAAAspAQF/QQAhAwJAIAAoAgggAkcNACAAKAIEIAEgAhCIg4CAAEUhAwsgAwuyAgEDfyOAgICAAEHAAGsiAiSAgICAACACQQhqIAEQj4CAgAACQAJAAkACQCACKAIIIgNFDQAgAigCDCIEDQELIAJBIGogARCcgYCAACACQYaAgIAANgI8IAIgAkEgajYCOCACQRRqQauHwIAAIAJBOGoQlIGAgAAgAigCICACKAIkEIaAgIAAIAIoAhwhBCACKAIYIQMgAigCFCIBQX9GDQAgACAENgIMIAAgAzYCCCAAIAE2AgQgAEH/AToAAAwBCyACQSBqIAMgBBDsgICAACACLQAgQf8BRg0BIAAgAikDMDcDECAAIAIpAyg3AwggACACKQMgNwMACyACQcAAaiSAgICAAA8LIAIgAigCJDYCFEG86sCAAEErIAJBFGpBrOrAgABBqNrAgAAQh4GAgAAAC5sCAQJ/I4CAgIAAQaABayICJICAgIAAIAEoAgghAyACQQhqQQBBgAH8CwAgAkEANgKIASACIAE2AgQCQAJAAkAgA0GAgIAEcQ0AIAIgAkEEajYCjAEgACACQYwBahDsgoCAACIBRQ0BIAEQpYKAgABBASEBDAILIAJBADoAnAEgAkICNwKUASACQayLwoAANgKQASACIAJBBGo2AowBIAAgAkGMAWoQ6IKAgAAiAUUNACABEKWCgIAAQQEhAQwBCyACQYwBaiACQQRqEOCCgIAAAkAgAi0AjAEiAUH/AUYNACACLQCMAUEDRw0AIAIoApABIgAgACgCDBGAgICAAICAgIAACyABQf8BRyEBCyACQaABaiSAgICAACABC9ABAQF/QQhB4AAQhYGAgAAiAUIBNwNYIAFBBjYCVCABQdyywIAANgJQIAFBCjYCTCABQZW3wIAANgJIIAFCfzcDQCABQQY2AjwgAUHcssCAADYCOCABQQk2AjQgAUGMt8CAADYCMCABQgE3AyggAUEINgIkIAFB4rLAgAA2AiAgAUEJNgIcIAFBg7fAgAA2AhggAUJ/NwMQIAFBCDYCDCABQeKywIAANgIIIAFBBzYCBCABQfy2wIAANgIAIABBBDYCCCAAIAE2AgQgAEEENgIAC6aSAwwEfwF+An8CfgZ/AnwDfwF+CnwBfgF8AX4jgICAgABBkAhrIgQkgICAgAAgBCACNgL8AyAEIAE2AvgDAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAIAEgAkGg5sCAAEELEJGBgIAADQAgASACQavmwIAAQRAQkYGAgAANASABIAJBu+bAgABBDxCRgYCAAA05IAEgAkHK5sCAAEEQEJGBgIAADQIgASACQdrmwIAAQRAQkYGAgAANAyABIAJB6ubAgABBDBCRgYCAAA0EIAEgAkH25sCAAEEMEJGBgIAADQUgASACQYLnwIAAQRIQkYGAgAANBiABIAJBlOfAgABBERCRgYCAAA06IAEgAkGl58CAAEEQEJGBgIAADQcgASACQbXnwIAAQRIQkYGAgAANCCABIAJBx+fAgABBDhCRgYCAAA0JIAEgAkHV58CAAEEPEJGBgIAADQogASACQeTnwIAAQQ0QkYGAgAANCyABIAJB8efAgABBDhCRgYCAAA0MIAEgAkH/58CAAEESEJGBgIAADUMgASACQZHowIAAQQwQkYGAgAANQiABIAJBnejAgABBEBCRgYCAAA1BIAEgAkGt6MCAAEEQEJGBgIAADUAgASACQb3owIAAQRIQkYGAgAANPyABIAJBz+jAgABBFBCRgYCAAA0+IAEgAkHj6MCAAEETEJGBgIAADT0gASACQfbowIAAQRAQkYGAgAANPCABIAJBhunAgABBFBCRgYCAAA07IARBhYCAgAA2AsQEIAQgBEH4A2o2AsAEIARB+AVqQb2rwIAAIARBwARqEJSBgIAAIAAgBCgCgAY2AgwgACAEKQL4BTcCBCAAQf8BOgAADFMLIANB4LPAgABBBRCNgYCAACECIARBFjYCnAQgBEHls8CAADYCmAQgBEHQAGogAhCPgICAAAJAIAQoAlAiBUUNACAEKAJUIQEMUgsgBEGFgICAADYCxAQgBCAEQZgEajYCwAQgBEH4BWpBwqTAgAAgBEHABGoQlIGAgAAgBCgCgAYhASAEKAL8BSEFIAQoAvgFIgJBf0YNUSAAIAE2AgwgACAFNgIIIAAgAjYCBCAAQf8BOgAADFILIARBADYC8AQgBEEANgLoBCAEQfgFahCPgYCAACAEKAKABkEYbCEBIAQoAvgFIQYgBEGYBGpBBHIhBSAEKAL8BSIHIQICQANAIAFFDQEgAigCACIDRQ0BIAIpAxAhCCACKAIIIQkgAigCDCEKIARBsAZqIAMgAigCBBCTgICAACAEQQA2AtAGIARBADYCyAYgBEGYB2pBubHAgABBBBCTgICAACAEQfgFaiAJIAoQ7ICAgAAgBC0A+AVB/wFGDTggAkEYaiECIAQgBCkDiAY3A9AEIAQgBCkDgAY3A8gEIAQgBCkD+AU3A8AEIARB+AVqIARByAZqIARBmAdqIARBwARqEOWAgIAAIARB+AVqEOaAgIAAIARBmAdqQdixwIAAQQQQk4CAgAAgBEECOgD4BSAEIAg3A4gGIAQgCEI/iDcDgAYgBEHABGogBEHIBmogBEGYB2ogBEH4BWoQ5YCAgAAgBEHABGoQ5oCAgAAgBSAEKALQBjYCCCAFIAQpAsgGNwIAIARBBToAmAQgAUFoaiEBIARB+AVqIARB6ARqIARBsAZqIARBmARqEOWAgIAAIARB+AVqEOaAgIAADAALCyAHIAYQnoCAgAAgBEEANgKEByAEQQA2AvwGIARB+AVqEKuBgIAAIAQoAoAGQRhsIQEgBCgC+AUhBiAEQZgEakEEciEFIAQoAvwFIgchAgJAA0AgAUUNASACKAIAIgNFDQEgAikDECEIIAIoAgghCSACKAIMIQogBEGwBmogAyACKAIEEJOAgIAAIARBADYC0AYgBEEANgLIBiAEQZgHakG5scCAAEEEEJOAgIAAIARB+AVqIAkgChDsgICAACAELQD4BUH/AUYNNyACQRhqIQIgBCAEKQOIBjcD0AQgBCAEKQOABjcDyAQgBCAEKQP4BTcDwAQgBEH4BWogBEHIBmogBEGYB2ogBEHABGoQ5YCAgAAgBEH4BWoQ5oCAgAAgBEGYB2pB2LHAgABBBBCTgICAACAEQQI6APgFIAQgCDcDiAYgBCAIQj+INwOABiAEQcAEaiAEQcgGaiAEQZgHaiAEQfgFahDlgICAACAEQcAEahDmgICAACAFIAQoAtAGNgIIIAUgBCkCyAY3AgAgBEEFOgCYBCABQWhqIQEgBEH4BWogBEH8BmogBEGwBmogBEGYBGoQ5YCAgAAgBEH4BWoQ5oCAgAAMAAsLIAcgBhCegICAACAEQQA2ArwHIARBADYCtAcgBEH4BWoQoIGAgAAgBCgCgAZBBHQhASAEKAL4BSEKIAQoAvwFIgYhAgJAA0AgAUUNASACKAIAIgVFDQEgAigCCCEDIAIoAgwhCSAEQZgEaiAFIAIoAgQQk4CAgAAgBEH4BWogAyAJEOyAgIAAIAQtAPgFQf8BRg02IAJBEGohAiAEIAQpA4gGNwPQBCAEIAQpA4AGNwPIBCAEIAQpA/gFNwPABCABQXBqIQEgBEH4BWogBEG0B2ogBEGYBGogBEHABGoQ5YCAgAAgBEH4BWoQ5oCAgAAMAAsLIAogBhCngICAACAEQQA2AugHIARBADYC4AcgBEGYBGpB1NDAgABBDhCTgICAACAEQgE3A4gGIARCADcDgAYgBEECOgD4BSAEQcAEaiAEQeAHaiAEQZgEaiAEQfgFahDlgICAACAEQcAEahDmgICAACAEQZgEakH00MCAAEESEJOAgIAAIARB+AVqQYbRwIAAQQ8Q7ICAgAAgBC0A+AVB/wFGDTMgBCAEKQOIBjcD0AQgBCAEKQOABjcDyAQgBCAEKQP4BTcDwAQgBEH4BWogBEHgB2ogBEGYBGogBEHABGoQ5YCAgAAgBEH4BWoQ5oCAgAAgBEGYB2pBldHAgABBCxCTgICAACAEIAQoAvAENgKEBiAEIAQpAugENwL8BSAEQQU6APgFIARBwARqIARB+AVqEOqAgIAAIAQtAMAEQf8BRg0yIAQgBCkD0AQ3A6gEIAQgBCkDyAQ3A6AEIAQgBCkDwAQ3A5gEIARBwARqIARB4AdqIARBmAdqIARBmARqEOWAgIAAIARBwARqEOaAgIAAIARB+AVqEOiAgIAAIARBmAdqQaDRwIAAQRAQk4CAgAAgBCAEKAKEBzYChAYgBCAEKQL8BjcC/AUgBEEFOgD4BSAEQcAEaiAEQfgFahDqgICAACAELQDABEH/AUYNMSAEIAQpA9AENwOoBCAEIAQpA8gENwOgBCAEIAQpA8AENwOYBCAEQcAEaiAEQeAHaiAEQZgHaiAEQZgEahDlgICAACAEQcAEahDmgICAACAEQfgFahDogICAACAEQZgHakGw0cCAAEEKEJOAgIAAQQhBMBCFgYCAACECIARB+AVqQay2wIAAQQkQ7ICAgAAgBC0A+AVB/wFGDTAgBCAEKQOIBjcDqAQgBCAEKQOABjcDoAQgBCAEKQP4BTcDmAQgBEH4BWpBtbbAgABBChDsgICAACAELQD4BUH/AUYNLyAEIAQpA4gGIgg3A9AEIAQgBCkDgAYiCzcDyAQgBCAEKQP4BSIMNwPABCACIAQpA6gENwMQIAIgBCkDoAQ3AwggAiAEKQOYBDcDACACIAw3AxggAiALNwMgIAIgCDcDKCAEQQI2AoQGIAQgAjYCgAYgBEECNgL8BSAEQQQ6APgFIARBwARqIARB4AdqIARBmAdqIARB+AVqEOWAgIAAIARBwARqEOaAgIAAIARBmAdqQbrRwIAAQQkQk4CAgAAgBCAEKAK8BzYChAYgBCAEKQK0BzcC/AUgBEEFOgD4BSAEQcAEaiAEQfgFahDqgICAACAELQDABEH/AUYNLiAEIAQpA9AENwOoBCAEIAQpA8gENwOgBCAEIAQpA8AENwOYBCAEQcAEaiAEQeAHaiAEQZgHaiAEQZgEahDlgICAACAEQcAEahDmgICAACAEQfgFahDogICAACAEQYAFakHD0cCAAEEOEJOAgIAAIARBADYCoAUgBEEANgKYBSAEQfgFahCPgYCAACAEKAL8BSIBIAQoAoAGQRhsaiENIAQoAvgFIQ4gBEH4BWoQq4GAgAAgBCgC/AUiDyAEKAKABkEYbGohECAEKAL4BSERIARBmARqQQRyIQkgASESIA8hAiABIQcCQANAAkACQAJAIAcNACABIQUMAQsgDSEFAkAgASANRg0AIAFBGGohBSABKAIAIgNFDQAgAiEGIAEhAgwCCyASIA4QnYCAgABBACESCyACIBBGDQIgAigCACIDRQ0CIAJBGGohBkEAIQcLIAIpAhAhCCACKAIMIQEgAigCCCEKIARBsAZqIAMgAigCBBCTgICAACAEQQA2AtAGIARBADYCyAYgBEGYB2pBubHAgABBBBCTgICAACAEQfgFaiAKIAEQ7ICAgAAgBC0A+AVB/wFGDS8gBCAEKQOIBjcD0AQgBCAEKQOABjcDyAQgBCAEKQP4BTcDwAQgBEH4BWogBEHIBmogBEGYB2ogBEHABGoQ5YCAgAAgBEH4BWoQ5oCAgAAgBEGYB2pB2LHAgABBBBCTgICAACAEQQI6APgFIAQgCDcDiAYgBCAIQj+INwOABiAEQcAEaiAEQcgGaiAEQZgHaiAEQfgFahDlgICAACAEQcAEahDmgICAACAJIAQoAtAGNgIIIAkgBCkCyAY3AgAgBEEFOgCYBCAEQfgFaiAEQZgFaiAEQbAGaiAEQZgEahDlgICAACAEQfgFahDmgICAACAGIQIgBSEBDAALCyASIA4QnYCAgAAgDyAREJ6AgIAAIARBADYCuAYgBEEANgKwBiAEQfgFahCggYCAACAEKAKABkEEdCEBIAQoAvgFIQogBCgC/AUiBiECAkADQCABRQ0BIAIoAgAiBUUNASACKAIIIQMgAigCDCEJIARBmARqIAUgAigCBBCTgICAACAEQfgFaiADIAkQ7ICAgAAgBC0A+AVB/wFGDS4gAkEQaiECIAQgBCkDiAY3A9AEIAQgBCkDgAY3A8gEIAQgBCkD+AU3A8AEIAFBcGohASAEQfgFaiAEQbAGaiAEQZgEaiAEQcAEahDlgICAACAEQfgFahDmgICAAAwACwsgCiAGEKeAgIAAIARBADYC0AYgBEEANgLIBiAEQZgEakGcuMCAAEEHEJOAgIAAIARCATcDiAYgBEIANwOABiAEQQI6APgFIARBwARqIARByAZqIARBmARqIARB+AVqEOWAgIAAIARBwARqEOaAgIAAIARBmAdqQY64wIAAQQQQk4CAgAAgBCAEKAKgBTYChAYgBCAEKQKYBTcC/AUgBEEFOgD4BSAEQcAEaiAEQfgFahDqgICAACAELQDABEH/AUYNKyAEIAQpA9AENwOoBCAEIAQpA8gENwOgBCAEIAQpA8AENwOYBCAEQcAEaiAEQcgGaiAEQZgHaiAEQZgEahDlgICAACAEQcAEahDmgICAACAEQfgFahDogICAACAEQZgHakGSuMCAAEEFEJOAgIAAQQhBMBCFgYCAACECIARB+AVqQay2wIAAQQkQ7ICAgAAgBC0A+AVB/wFGDSogBCAEKQOIBjcDqAQgBCAEKQOABjcDoAQgBCAEKQP4BTcDmAQgBEH4BWpBtbbAgABBChDsgICAACAELQD4BUH/AUYNKSAEIAQpA4gGIgg3A9AEIAQgBCkDgAYiCzcDyAQgBCAEKQP4BSIMNwPABCACIAQpA6gENwMQIAIgBCkDoAQ3AwggAiAEKQOYBDcDACACIAw3AxggAiALNwMgIAIgCDcDKCAEQQI2AoQGIAQgAjYCgAYgBEECNgL8BSAEQQQ6APgFIARBwARqIARByAZqIARBmAdqIARB+AVqEOWAgIAAIARBwARqEOaAgIAAIARBmAdqQZe4wIAAQQUQk4CAgAAgBCAEKAK4BjYChAYgBCAEKQKwBjcC/AUgBEEFOgD4BSAEQcAEaiAEQfgFahDqgICAACAELQDABEH/AUYNKCAEIAQpA9AENwOoBCAEIAQpA8gENwOgBCAEIAQpA8AENwOYBCAEQcAEaiAEQcgGaiAEQZgHaiAEQZgEahDlgICAACAEQcAEahDmgICAACAEQfgFahDogICAACAEIAQpAsgGNwKcBCAEIAQoAtAGNgKkBCAEQQU6AJgEIARB+AVqIARBmARqEOqAgIAAIAQtAPgFQf8BRg0nIAQgBCkDiAY3A9AEIAQgBCkDgAY3A8gEIAQgBCkD+AU3A8AEIARB+AVqIARB4AdqIARBgAVqIARBwARqEOWAgIAAIARB+AVqEOaAgIAAIARBmARqEOiAgIAAIARBmAdqQdHRwIAAQQ4Qk4CAgAAgBEGYBGoQloGAgAAgBEH4BWogBEGYBGoQ7YCAgAAgBC0A+AVB/wFGDSYgBCAEKQOIBjcD0AQgBCAEKQOABjcDyAQgBCAEKQP4BTcDwAQgBEH4BWogBEHgB2ogBEGYB2ogBEHABGoQ5YCAgAAgBEH4BWoQ5oCAgAAgBEGYBGoQ6YCAgAAgBCAEKALoBzYAywQgBCAEKQLgBzcAwwQgAEEFOgAAIAAgBCkAwAQ3AAEgACAEKQDHBDcACAxRCyAAIANB/NPAgABBAxCNgYCAABCjgYCAAAxQCyAEQfgFaiADQfzTwIAAQQMQjYGAgAAiAkGQ0sCAAEEPEJiBgIAAAkAgBCgC+AUiAUF/Rg0AIAAgBCkC/AU3AwggACABNgIEIABB/wE6AAAMUAsgAi0AAEEFRw0jIAIoAgQgAkEIaiIBKAIAQY64wIAAQQRBsNLAgAAQpIGAgAAiCS0AAEEFRw0iIAIoAgQgASgCAEGXuMCAAEEFQdDSwIAAEKSBgIAAIgYtAABBBUcNISAEQQA2AowGIARBADYC/AUgBCAJKAIEIgE2ApAGIAQgATYCgAYgBCAJKAIMQQAgARs2ApgGIAQgCUEIaigCACIFNgKUBiAEIAFBAEciATYCiAYgBCAFNgKEBiAEIAE2AvgFIARB4AdqIARB+AVqEP2AgIAAIAQoAuQHIg4gBCgC6AciChCtgYCAACAEQQA2AowGIARBADYC/AUgBCAGKAIEIgE2ApAGIAQgATYCgAYgBCAGKAIMQQAgARs2ApgGIAQgBkEIaigCACIFNgKUBiAEIAFBAEciATYCiAYgBCAFNgKEBiAEIAE2AvgFIARBgAVqIARB+AVqEP2AgIAAIAQoAoQFIg8gBCgCiAUiBxCtgYCAACACKAIEIAJBCGooAgBBkrjAgABBBUHw0sCAABCkgYCAACICLQAAQQRHDSAgAigCCCEFIARBkAFqIAIoAgwiA0EEQQwQioCAgAAgBEEANgLIBCAEIAQpA5ABNwLABCAEQcAEaiADEPyAgIAAIAQoAsgEIQICQCADRQ0AIAQoAsQEIAJBDGxqIQEDQCAEQYgBaiAFEI+AgIAAIAQoAogBIg1FDSEgBEH4BWogDSAEKAKMARCTgICAACABIAQoAoAGNgIIIAEgBCkC+AU3AgAgBUEYaiEFIAFBDGohASACQQFqIQIgA0F/aiIDDQALCyAEIAQpAsAENwOYBSAEIAI2AqAFIAQoApwFIhEgAhCugYCAACAEQYABaiAKQQRBDBCKgICAACAEQQA2AqAEIAQgBCkDgAE3ApgEIARBmARqIAoQ/ICAgAAgBCgCoAQhDQJAIApFDQAgBCgCnAQgDUEMbGohASAOIQUDQCAJKAIEIAlBCGooAgAgBSgCACIDQQRqIhIoAgAgA0EIaiIQKAIAQaCxwIAAEK+BgIAAIQMgBEHABGogEigCACAQKAIAEIqBgIAAIARBwARqQbCxwIAAQQkQ94CAgAAgBEH4AGogA0G5scCAAEEEEI2BgIAAEI+AgIAAIAQoAngiEkUNICAEQfgFaiASIAQoAnwQioGAgAAgBEHABGogBCgC/AUiEiAEKAKABhD3gICAACAEKAL4BSASEIaAgIAAIARBwARqQdCxwIAAQQgQ94CAgAAgBEH4BWogA0HYscCAAEEEEI2BgIAAEJGAgIAAIAQoAvgFRQ0fIARB+AVqIAQpA4AGELCBgIAAIARBwARqIAQoAvwFIgMgBCgCgAYQ94CAgAAgBCgC+AUgAxCGgICAACAEQcAEakH9ABCxgYCAACAEIAQoAsgEIgM2AoAGIAQgBCkCwAQiCDcD+AUgASADNgIIIAEgCDcCACAFQQRqIQUgAUEMaiEBIA1BAWohDSAKQX9qIgoNAAsLIAQgBCkCmAQ3A/gFIAQgDTYCgAYgBEGwBmogBCgC/AUgDUGtisKAAEEBEIiAgIAAIARB+AVqEKCAgIAAIARB8ABqIAJBBEEMEIqAgIAAIARBADYC/AQgBCAEKQNwNwL0BCAEQfQEaiACEPyAgIAAIAQoAvwEIQUCQCACRQ0AIAIgBWohAyARQQhqIQEgBCgC+AQgBUEMbGohBQNAIARB+AVqIAFBfGooAgAgASgCABCKgYCAACAFIAQoAoAGNgIIIAUgBCkC+AU3AgAgAUEMaiEBIAVBDGohBSACQX9qIgINAAsgAyEFCyAEIAU2AvwEIARByAZqIAQoAvgEIAVBrYrCgABBARCIgICAACAEQfQEahCggICAACAEQegAaiAHQQRBDBCKgICAACAEQQA2AqAHIAQgBCkDaDcCmAcgBEGYB2ogBxD8gICAACAEKAKgByEFAkAgB0UNACAEKAKcByAFQQxsaiECIA8hAQNAIARBwARqIAEoAgAiA0EEaiIJKAIAIANBCGoiAygCABCKgYCAACAEQcAEakE6ELGBgIAAIARB4ABqIAYoAgQgBkEIaigCACAJKAIAIAMoAgBBgLHAgAAQr4GAgAAQj4CAgAAgBCgCYCIDRQ0eIARB+AVqIAMgBCgCZBCKgYCAACAEQcAEaiAEKAL8BSIDIAQoAoAGEPeAgIAAIAQoAvgFIAMQhoCAgAAgBCAEKALIBCIDNgKgBCAEIAQpAsAEIgg3A5gEIAIgAzYCCCACIAg3AgAgAUEEaiEBIAJBDGohAiAFQQFqIQUgB0F/aiIHDQALCyAEIAQpApgHNwP4BSAEIAU2AoAGIARBmARqIAQoAvwFIAVBrYrCgABBARCIgICAACAEQfgFahCggICAACAEQcAEakGQ08CAAEELEJOAgIAAIARB+AVqQgEQsIGAgAAgBEHABGogBCgC/AUiAiAEKAKABhD3gICAACAEKAL4BSACEIaAgIAAIARBwARqQZvTwIAAQQkQ94CAgAAgBEHABGogBCgCtAYiAiAEKAK4BhD3gICAACAEQcAEakGk08CAAEELEPeAgIAAIARBwARqIAQoAswGIgEgBCgC0AYQ94CAgAAgBEHABGpBr9PAgABBCxD3gICAACAEQcAEaiAEKAKcBCIFIAQoAqAEEPeAgIAAIARBwARqQbrTwIAAQQIQ94CAgAAgBEH4BWogBCgCxAQiAyAEKALIBBDsgICAACAELQD4BUH/AUYNGyAAIAQpA4gGNwMQIAAgBCkDgAY3AwggACAEKQP4BTcDACAEKALABCADEIaAgIAAIAQoApgEIAUQhoCAgAAgBCgCyAYgARCGgICAACAEKAKwBiACEIaAgIAAIARBmAVqEKCAgIAAIAQoAoAFIA8QooCAgAAgBCgC4AcgDhCigICAAAxPCyAEQagBaiADQbPpwIAAQQQQjYGAgAAiARCPgICAAAJAIAQoAqgBIgJFDQAgBCgCrAEhAQxNCyAEQfgFaiABEJyBgIAAIARBhoCAgAA2ApwEIAQgBEH4BWo2ApgEIARBwARqQbGLwIAAIARBmARqEJSBgIAAIAQoAvgFIAQoAvwFEIaAgIAAIAQoAsgEIQEgBCgCxAQhAiAEKALABCIFQX9GDUwgACABNgIMIAAgAjYCCCAAIAU2AgQgAEH/AToAAAxOCyADQfzTwIAAQQMQjYGAgAAhCSADQbzpwIAAQQgQjYGAgAAhASADQdOwwIAAQQQQjYGAgAAhCiAEQfgFaiAJQeC4wIAAQQwQmIGAgAACQCAEKAL4BSICQX9GDQAgACAEKQL8BTcDCCAAIAI2AgQgAEH/AToAAAxOCyAEQYACaiABEI+AgIAAAkACQCAEKAKAAiIFRQ0AIAQoAoQCIgMNAQsgBEH4BWogARCcgYCAACAEQYaAgIAANgKcBCAEIARB+AVqNgKYBCAEQcAEakGjiMCAACAEQZgEahCUgYCAACAEKAL4BSAEKAL8BRCGgICAACAEKALIBCEDIAQoAsQEIQUgBCgCwAQiAkF/Rg0AIAAgAzYCDCAAIAU2AgggACACNgIEIABB/wE6AAAMTgsgBCADNgK0BSAEIAU2ArAFIARB+AFqIAoQj4CAgAACQAJAIAQoAvgBIgZFDQAgBCgC/AEiBw0BCyAEQfgFaiAKEJyBgIAAIARBhoCAgAA2ApwEIAQgBEH4BWo2ApgEIARBwARqQfCGwIAAIARBmARqEJSBgIAAIAQoAvgFIAQoAvwFEIaAgIAAIAQoAsgEIQcgBCgCxAQhBiAEKALABCICQX9GDQAgACAHNgIMIAAgBjYCCCAAIAI2AgQgAEH/AToAAAxOCyAEIAc2ArwFIAQgBjYCuAUgBEH8BmoQloGAgAAgBCgChAdBGGwhAiAEKAKAByEBAkADQCACRQ0BIARB8AFqIAFB+K7AgABBAhCNgYCAABCPgICAACACQWhqIQIgAUEYaiEBIAQoAvABIAQoAvQBIAUgAxCJgYCAAEUNAAsgAUFoaiECDEILIARBhYCAgAA2AsQEIAQgBEGwBWo2AsAEIARB+AVqQZWrwIAAIARBwARqEJSBgIAAIAQoAvwFIQIgBCgC+AUiAUF/Rg1BIAAgBCgCgAY2AgwgACACNgIIIAAgATYCBCAAQf8BOgAADEILAkAgA0H7s8CAAEEDEI2BgIAAIgItAAANACADQfjWwIAAQQYQjYGAgAAhAgsgBEH4BWogAkH+1sCAAEELEI2BgIAAEIKBgIAAIAQrA4AGIRMgBCgC+AUhASAEQfgFaiACQYnXwIAAQQsQjYGAgAAQgoGAgAAgBCsDgAYhFCAEKAL4BSEFIARBADYCiAUgBEEANgKABSAEQZgEakGU18CAAEEQEJOAgIAAIARCATcDiAYgBEIANwOABiAEQQI6APgFIARBwARqIARBgAVqIARBmARqIARB+AVqEOWAgIAAIARBwARqEOaAgIAAIARBmARqQbTXwIAAQRQQk4CAgAAgBEH4BWpByNfAgABBERDsgICAACAELQD4BUH/AUYNFyAEIAQpA4gGNwPQBCAEIAQpA4AGNwPIBCAEIAQpA/gFNwPABCAEQfgFaiAEQYAFaiAEQZgEaiAEQcAEahDlgICAACAEQfgFahDmgICAACAEQZgHakHZ18CAAEEJEJOAgIAAQQhBMBCFgYCAACECIARB+AVqQfi7wIAAQQ0Q7ICAgAAgBC0A+AVB/wFGDRYgBCAEKQOIBjcDqAQgBCAEKQOABjcDoAQgBCAEKQP4BTcDmAQgBEH4BWpBsLzAgABBBBDsgICAACAELQD4BUH/AUYNFSAEIAQpA4gGIgg3A9AEIAQgBCkDgAYiCzcDyAQgBCAEKQP4BSIMNwPABCACIAQpA6gENwMQIAIgBCkDoAQ3AwggAiAEKQOYBDcDACACIAw3AxggAiALNwMgIAIgCDcDKCAEQQI2AoQGIAQgAjYCgAYgBEECNgL8BSAEQQQ6APgFIARBwARqIARBgAVqIARBmAdqIARB+AVqEOWAgIAAIARBwARqEOaAgIAAIARBmAVqQeLXwIAAQRAQk4CAgAAgBEEANgK4BiAEQQA2ArAGIARBmARqQZy4wIAAQQcQk4CAgAAgBEIBNwOIBiAEQgA3A4AGIARBAjoA+AUgBEHABGogBEGwBmogBEGYBGogBEH4BWoQ5YCAgAAgBEHABGoQ5oCAgAAgBEGYBGpB0L3AgABBBxCTgICAACAEQfgFakH4u8CAAEENEOyAgIAAIAQtAPgFQf8BRg0UIAQgBCkDiAY3A9AEIAQgBCkDgAY3A8gEIAQgBCkD+AU3A8AEIARB+AVqIARBsAZqIARBmARqIARBwARqEOWAgIAAIARB+AVqEOaAgIAAIARBmARqQZSzwIAAQQQQk4CAgAAgBEH4BWogE0QAAAAAAAAAACABGxDrgICAACAELQD4BUH/AUYNEyAEIAQpA4gGNwPQBCAEIAQpA4AGNwPIBCAEIAQpA/gFNwPABCAEQfgFaiAEQbAGaiAEQZgEaiAEQcAEahDlgICAACAEQfgFahDmgICAACAEQZgEakGos8CAAEEHEJOAgIAAIARB+AVqIBREAAAAAAAA8D8gBRsQ64CAgAAgBC0A+AVB/wFGDRIgBCAEKQOIBjcD0AQgBCAEKQOABjcDyAQgBCAEKQP4BTcDwAQgBEH4BWogBEGwBmogBEGYBGogBEHABGoQ5YCAgAAgBEH4BWoQ5oCAgAAgBEGYBGpBhr3AgABBBxCTgICAACAEQfgFakHy18CAAEEFEOyAgIAAIAQtAPgFQf8BRg0RIAQgBCkDiAY3A9AEIAQgBCkDgAY3A8gEIAQgBCkD+AU3A8AEIARB+AVqIARBsAZqIARBmARqIARBwARqEOWAgIAAIARB+AVqEOaAgIAAIARByAZqQajNwIAAQQcQk4CAgAAgBEEANgKgByAEQQA2ApgHIARBwARqQZm1wIAAQQQQk4CAgAAgBEGBAjsB0AUgBEH4BWogBEGYB2ogBEHABGogBEHQBWoQ5YCAgAAgBEH4BWoQ5oCAgAAgBEHABGpBnbXAgABBBBCTgICAACAEQfgFaiAEQZgHaiAEQcAEaiAEQdAFahDlgICAACAEQfgFahDmgICAACAEQZgEakGAycCAAEEIEJOAgIAAIARBATsB+AUgBEHABGogBEGYB2ogBEGYBGogBEH4BWoQ5YCAgAAgBEHABGoQ5oCAgAAgBCAEKQKYBzcC/AUgBCAEKAKgBzYChAYgBEEFOgD4BSAEQcAEaiAEQbAGaiAEQcgGaiAEQfgFahDlgICAACAEQcAEahDmgICAACAEIAQpArAGNwL8BSAEIAQoArgGNgKEBiAEQQU6APgFIARBwARqIARBgAVqIARBmAVqIARB+AVqEOWAgIAAIARBwARqEOaAgIAAIAQgBCgCiAU2AIMGIAQgBCkCgAU3APsFIABBBToAACAAIAQpAPgFNwABIAAgBCkA/wU3AAgMTAsgA0H4rsCAAEECEI2BgIAAIQogA0H7s8CAAEEDEI2BgIAAIQEgBEGYAmogChCPgICAACAEKAKYAiECIAQoApwCIQUCQCABQb61wIAAQQ4QjYGAgAAiAS0AAEEERw0AIAFBBGohCQw/CyAEQfgFakHsscCAAEEgEJOAgIAAIAQoAvwFIQkgBCgC+AUiAUF/Rg0+IAAgBCgCgAY2AgwgACAJNgIIIAAgATYCBCAAQf8BOgAADEsLIARB+AVqIANBn+nAgABBCBCNgYCAACICQffXwIAAQREgA0H7s8CAAEEDEI2BgIAAEKWBgIAAAkAgBCgC+AUiAUF/Rg0AIAAgBCkC/AU3AwggACABNgIEIABB/wE6AAAMSwsgAi0AAEEFRw0OIAIoAgQgAkEIaiIFKAIAQajNwIAAQQdBmNjAgAAQpIGAgAAiAS0AAEEFRw0NIARB+AVqIAIoAgQgBSgCAEGUs8CAAEEEQbjYwIAAEKSBgIAAEIKBgIAAIAQoAvgFRQ0MIARBsAZqIAQrA4AGEKKBgIAAIARB+AVqIAIoAgQgAkEIaiIFKAIAQaizwIAAQQdB2NjAgAAQpIGAgAAQgoGAgAAgBCgC+AVFDQsgBEHIBmogBCsDgAYQooGAgAAgBEGoAmogAigCBCAFKAIAQdC9wIAAQQdB+NjAgAAQpIGAgAAQj4CAgAAgBCgCqAIiBUUNCiAEQZgEaiAFIAQoAqwCEIqBgIAAIARBoAJqIAIoAgQgAkEIaigCAEGGvcCAAEEHQZjZwIAAEKSBgIAAEI+AgIAAIAQoAqACIgJFDQkgBEHABGogAiAEKAKkAhCKgYCAACABKAIEIAFBCGooAgBBmbXAgABBBEG42cCAABCkgYCAACICLQAAQQFHDQggBCACLQABOgDgByABKAIEIAFBCGoiAigCAEGdtcCAAEEEQdjZwIAAEKSBgIAAIgUtAABBAUcNByAEIAUtAAE6AIAFIAEoAgQgAigCAEGAycCAAEEIQfjZwIAAEKSBgIAAIgItAABBAUcNBiAEIAItAAE6AJgFIARBioCAgAA2AqwGIARBioCAgAA2AqQGIARBioCAgAA2ApwGIARBhoCAgAA2ApQGIARBhoCAgAA2AowGIARBhoCAgAA2AoQGIARBhoCAgAA2AvwFIAQgBEGYBWo2AqgGIAQgBEGABWo2AqAGIAQgBEHgB2o2ApgGIAQgBEHABGo2ApAGIAQgBEHIBmo2AogGIAQgBEGwBmo2AoAGIAQgBEGYBGo2AvgFIARBmAdqQbWPwIAAIARB+AVqEJSBgIAAIAQoAsAEIAQoAsQEEIaAgIAAIAQoApgEIAQoApwEEIaAgIAAIARB+AVqIAQoApwHIgIgBCgCoAcQ7ICAgAAgBC0A+AVB/wFGDQUgACAEKQOIBjcDECAAIAQpA4AGNwMIIAAgBCkD+AU3AwAgBCgCmAcgAhCGgICAACAEKALIBiAEKALMBhCGgICAACAEKAKwBiAEKAK0BhCGgICAAAxKCyADQbPpwIAAQQQQjYGAgAAhAiADQfuzwIAAQQMQjYGAgAAhBSAEQbACaiACEI+AgIAAAkAgBCgCsAIiAUUNACAEKAK0AiECDDwLIARB+AVqIAIQnIGAgAAgBEGGgICAADYCnAQgBCAEQfgFajYCmAQgBEHABGpBgYvAgAAgBEGYBGoQlIGAgAAgBCgC+AUgBCgC/AUQhoCAgAAgBCgCyAQhAiAEKALEBCEBIAQoAsAEIgNBf0YNOyAAIAI2AgwgACABNgIIIAAgAzYCBCAAQf8BOgAADEkLIARB+AVqIANB+7PAgABBAxCNgYCAABChgYCAACAAIAQpA4gGNwMQIAAgBCkDgAY3AwggACAEKQP4BTcDAAxICyAEQbgCaiADQdOwwIAAQQQQjYGAgAAiBRCPgICAAAJAAkAgBCgCuAIiAkUNACAEKAK8AiIBDQELIARB+AVqIAUQnIGAgAAgBEGGgICAADYCnAQgBCAEQfgFajYCmAQgBEHABGpB7YfAgAAgBEGYBGoQlIGAgAAgBCgC+AUgBCgC/AUQhoCAgAAgBCgCyAQhASAEKALEBCECIAQoAsAEIgVBf0YNACAAIAE2AgwgACACNgIIIAAgBTYCBCAAQf8BOgAADEgLIARBwARqIAIgARCQgYCAACAEQfgFaiAEKALEBCICIAQoAsgEEOyAgIAAIAQtAPgFQf8BRg0BIAAgBCkDiAY3AxAgACAEKQOABjcDCCAAIAQpA/gFNwMAIAQoAsAEIAIQhoCAgAAMRwsgA0H808CAAEEDEI2BgIAAIQ9Bp+nAgABBDCADELOBgIAAGiAEQfgFaiAPQYnLwIAAQRIQmIGAgAACQCAEKAL4BSICQX9GDQAgACAEKQL8BTcDCCAAIAI2AgQgAEH/AToAAAxHCwJAIA8tAABBBUcNACAEQQA2AugHIARCgICAgIABNwLgByAEQfgFahCWgYCAACAEKAL8BSIVIAQoAoAGQRhsaiERIAQoAvgFIRYgBEGYBGpBBHIhECAEQZgHakEBciESIA9BCGohFyAVIQICQAJAAkACQANAAkAgAiARRw0AIBEhCQw+CyACQRhqIQkgAi0AACIBQf8BRg09IBIgAikAATcAACASIAIpAAk3AAggEiACKQAQNwAPIAQgAToAmAcgBEGIA2ogBEGYB2pB+K7AgABBAhCNgYCAABCPgICAAAJAAkACQAJAAkACQAJAAkACQAJAIAQoAogDIgpFDQAgBCgCjAMhBiAEQYADaiAEQZgHakHcucCAAEEEEI2BgIAAEI+AgIAAIAQoAoADIgdFDQEgBCgChAMhDSAEQQA2AogFIARCgICAgMAANwKABQJAAkAgByANQbmxwIAAQQQQkYGAgAANACAHIA1BkrjAgABBBRCRgYCAAA0BIARB+AJqIARBmAdqQfC5wIAAQQYQjYGAgAAQj4CAgAAgBCgC+AIiAUUNByAEKAL8AiEFIA8oAgQgFygCAEGXuMCAAEEFQdzLwIAAEKSBgIAAIgItAABBBUcNCCACKAIIIQMgBCACKAIMQQAgAigCBCICGzYCmAYgBCADNgKUBiAEIAI2ApAGIARBADYCjAYgBCACQQBHIg42AogGIAQgAzYChAYgBCACNgKABiAEQQA2AvwFIAQgDjYC+AUDQCAEQfACaiAEQfgFahDugICAACAEKALwAiICRQ0MIARB6AJqIAQoAvQCEI+AgIAAIAQoAugCIAQoAuwCIAEgBRCJgYCAAEUNACAEQcAEaiACQQRqKAIAIAJBCGooAgAQ1ICAgAAgBEGABWogBEHABGoQtIGAgAAMAAsLIARB2AJqIARBmAdqQbmxwIAAQQQQjYGAgAAQj4CAgAAgBCgC2AIiBUUNAyAEKALcAiEDIARB+AVqIARBmAdqQdixwIAAQQQQjYGAgAAQkYCAgAAgBCgC+AVFDQQgBCkDgAYhCCAPKAIEIBcoAgBBjrjAgABBBEHMzMCAABCkgYCAACICLQAAQQVHDQUgAigCCCEBIAQgAigCDEEAIAIoAgQiAhs2ApgGIAQgATYClAYgBCACNgKQBiAEQQA2AowGIAQgAkEARyIONgKIBiAEIAE2AoQGIAQgAjYCgAYgBEEANgL8BSAEIA42AvgFA0AgBEHQAmogBEH4BWoQ7oCAgAAgBCgC0AIiAkUNCyAEQcgCaiAEKALUAiIBQbmxwIAAQQQQjYGAgAAQj4CAgAAgBCgCyAIgBCgCzAIgBSADEImBgIAARQ0AIARBwARqIAFB2LHAgABBBBCNgYCAABCRgICAACAEKQPABEIBUg0AIAQpA8gEIAhSDQAgBEHABGogAkEEaigCACACQQhqKAIAENSAgIAAIARBgAVqIARBwARqELSBgIAADAALCyAPKAIEIBcoAgBBkrjAgABBBUH8y8CAABCkgYCAACIBLQAAQQRHDQcgASgCDEEYbCECIAEoAgghAQNAIAJFDQogBEHgAmogARCPgICAACAEKALgAiIFRQ0JIARB+AVqIAUgBCgC5AIQk4CAgAAgAkFoaiECIAFBGGohASAEQYAFaiAEQfgFahC0gYCAAAwACwtBrMvAgAAQ2ICAgAAAC0G8y8CAABDYgICAAAALQazMwIAAENiAgIAAAAtBvMzAgAAQ2ICAgAAAC0HczMCAABDYgICAAAALQczLwIAAENiAgIAAAAtB7MvAgAAQ2ICAgAAAC0GMzMCAABDYgICAAAALQZzMwIAAENiAgIAAAAsgBCgChAUiAiAEKAKIBSIDEK6BgIAAAkACQCADRQ0AIARBwAJqIANBBEEMEIqAgIAAIARBADYCyAQgBCAEKQPAAjcCwAQgBEHABGogAxD8gICAACACQQhqIQIgAyAEKALIBCIBaiEOIAQoAsQEIAFBDGxqIQEgAyEFA0AgBEH4BWogAkF8aigCACACKAIAEJCBgIAAIAEgBCgCgAY2AgggASAEKQL4BTcCACACQQxqIQIgAUEMaiEBIAVBf2oiBQ0ACyAEIAQpAsAENwP4BSAEIA42AoAGIARBmAVqIAQoAvwFIA5B7MzAgABBAxCIgICAACAEQfgFahCggICAAAwBCyAEQZgFakHvzMCAAEEDEJOAgIAACyAEQQA2ArgGIARBADYCsAYgBEHIBmpB+K7AgABBAhCTgICAACAEQfgFaiAKIAYQ7ICAgAACQCAELQD4BUH/AUYNACAEIAQpA4gGNwPQBCAEIAQpA4AGNwPIBCAEIAQpA/gFNwPABCAEQfgFaiAEQbAGaiAEQcgGaiAEQcAEahDlgICAACAEQfgFahDmgICAACAEQcgGakGFvMCAAEEFEJOAgIAAIARB+AVqIARBmAdqQYW8wIAAQQUQjYGAgAAQ6oCAgAAgBC0A+AVB/wFGDQIgBCAEKQOIBjcD0AQgBCAEKQOABjcDyAQgBCAEKQP4BTcDwAQgBEH4BWogBEGwBmogBEHIBmogBEHABGoQ5YCAgAAgBEH4BWoQ5oCAgAAgBEHIBmpBhM3AgABBCBCTgICAAEGSzsCAACEBQQUhAgJAIAogBkGAzsCAAEEGELWBgIAADQBBBSECIAogBkGSuMCAAEEFEJGBgIAADQBBjM7AgABBis7AgAAgCiAGQYbOwIAAQQQQtYGAgAAiAhshAUEGQQIgAhshAgsgBEH4BWogASACEOyAgIAAIAQtAPgFQf8BRg0DIAQgBCkDiAY3A9AEIAQgBCkDgAY3A8gEIAQgBCkD+AU3A8AEIARB+AVqIARBsAZqIARByAZqIARBwARqEOWAgIAAIARB+AVqEOaAgIAAIARByAZqQdy5wIAAQQQQk4CAgAAgBEH4BWogByANEOyAgIAAIAQtAPgFQf8BRg0EIAQgBCkDiAY3A9AEIAQgBCkDgAY3A8gEIAQgBCkD+AU3A8AEIARB+AVqIARBsAZqIARByAZqIARBwARqEOWAgIAAIARB+AVqEOaAgIAAIARByAZqQYzNwIAAQQQQk4CAgAAgBEH4BWogBCgCnAUiAiAEKAKgBRDsgICAACAELQD4BUH/AUYNBSAEIAQpA4gGNwPQBCAEIAQpA4AGNwPIBCAEIAQpA/gFNwPABCAEQfgFaiAEQbAGaiAEQcgGaiAEQcAEahDlgICAACAEQfgFahDmgICAACAEQcgGakGQzcCAAEEFEJOAgIAAIAQgA0EARzoA+QUgBEEBOgD4BSAEQcAEaiAEQbAGaiAEQcgGaiAEQfgFahDlgICAACAEQcAEahDmgICAACAQIAQoArgGNgIIIBAgBCkCsAY3AgAgBEEFOgCYBCAEQeAHaiAEQZgEahDjgICAACAEKAKYBSACEIaAgIAAIARBgAVqEKCAgIAAIARBmAdqEOiAgIAAIAkhAgwBCwsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEH0zMCAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABB9MzAgAAQh4GAgAAACyAEIAQoAvwFNgLABEG86sCAAEErIARBwARqQazqwIAAQfTMwIAAEIeBgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEH0zMCAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABB9MzAgAAQh4GAgAAAC0Gcy8CAABDYgICAAAALIAQgBCgC/AU2ApgEQbzqwIAAQSsgBEGYBGpBrOrAgABBmM3AgAAQh4GAgAAACyAEIAQoAvwFNgLABEG86sCAAEErIARBwARqQazqwIAAQZjawIAAEIeBgIAAAAtBiNrAgAAQ2ICAgAAAC0Ho2cCAABDYgICAAAALQcjZwIAAENiAgIAAAAtBqNnAgAAQ2ICAgAAAC0GI2cCAABDYgICAAAALQejYwIAAENiAgIAAAAtByNjAgAAQ2ICAgAAAC0Go2MCAABDYgICAAAALQYjYwIAAENiAgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEGk18CAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABBpNfAgAAQh4GAgAAACyAEIAQoAvwFNgLABEG86sCAAEErIARBwARqQazqwIAAQaTXwIAAEIeBgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEGk18CAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABBpNfAgAAQh4GAgAAACyAEIAQoAvwFNgLABEG86sCAAEErIARBwARqQazqwIAAQaTXwIAAEIeBgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEGk18CAABCHgYCAAAALIAQgBCgC/AU2ApgHQbzqwIAAQSsgBEGYB2pBrOrAgABBvNPAgAAQh4GAgAAAC0GQscCAABDYgICAAAALQdyxwIAAENiAgIAAAAtBwLHAgAAQ2ICAgAAAC0HwsMCAABDYgICAAAALQYDTwIAAENiAgIAAAAtB4NLAgAAQ2ICAgAAAC0HA0sCAABDYgICAAAALQaDSwIAAENiAgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEHk0MCAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABB5NDAgAAQh4GAgAAACyAEIAQoAsQENgKYBEG86sCAAEErIARBmARqQazqwIAAQYDAwIAAEIeBgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEGAwMCAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABBgMDAgAAQh4GAgAAACyAEIAQoAsQENgKYBEG86sCAAEErIARBmARqQazqwIAAQYDAwIAAEIeBgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEGQwMCAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABBoMDAgAAQh4GAgAAACyAEIAQoAsQENgKYBEG86sCAAEErIARBmARqQazqwIAAQeTQwIAAEIeBgIAAAAsgBCAEKAL8BTYCwARBvOrAgABBKyAEQcAEakGs6sCAAEHk0MCAABCHgYCAAAALIAQgBCgC/AU2AsAEQbzqwIAAQSsgBEHABGpBrOrAgABB5NDAgAAQh4GAgAAACyAEIAQoAsQENgKYBEG86sCAAEErIARBmARqQazqwIAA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aiAEQcAEahDlgICAACAEQZgEahDmgICAACAEQZgHakGoxcCAAEEHEJOAgIAAIAQgCSAKQajFwIAAQQcQiIGAgAA6AMEEIARBAToAwAQgBEGYBGogBEHIBmogBEGYB2ogBEHABGoQ5YCAgAAgBEGYBGoQ5oCAgAAgBEGYB2pB2MXAgABBBxCTgICAACAEIAkgCkHYxcCAAEEHEIiBgIAAOgDBBCAEQQE6AMAEIARBmARqIARByAZqIARBmAdqIARBwARqEOWAgIAAIARBmARqEOaAgIAAIARBmAdqQaPIwIAAQQoQk4CAgAAgBCAJIApBo8jAgABBChCIgYCAADoAwQQgBEEBOgDABCAEQZgEaiAEQcgGaiAEQZgHaiAEQcAEahDlgICAACAEQZgEahDmgICAACAEQZgHakHhyMCAAEENEJOAgIAAIAQgCSAKQeHIwIAAQQ0QiIGAgAA6AMEEIARBAToAwAQgBEGYBGogBEHIBmogBEGYB2ogBEHABGoQ5YCAgAAgBEGYBGoQ5oCAgAAgBEGYB2pBocnAgABBDRCTgICAACAEIAQoAoQFIgUgBCgCiAUiCUGhycCAAEENEIiBgIAAOgDBBCAEQQE6AMAEIARBmARqIARByAZqIARBmAdqIARBwARqEOWAgIAAIARBmARqEOaAgIAAIARBmAdqQd3JwIAAQQoQk4CAgAAgBCAFIAlB3cnAgABBChCIgYCAADoAwQQgBEEBOgDABCAEQZgEaiAEQcgGaiAEQZgHaiAEQcAEahDlgICAACAEQZgEahDmgICAACAEQZgHakGZysCAAEEKEJOAgIAAIAQgBSAJQZnKwIAAQQoQiIGAgAA6AMEEIARBAToAwAQgBEGYBGogBEHIBmogBEGYB2ogBEHABGoQ5YCAgAAgBEGYBGoQ5oCAgAAgBEGYB2pBzcrAgABBDBCTgICAACAEIAUgCUHNysCAAEEMEIiBgIAAOgDBBCAEQQE6AMAEIARBmARqIARByAZqIARBmAdqIARBwARqEOWAgIAAIARBmARqEOaAgIAAIARBmAdqQf7KwIAAQQsQk4CAgAAgBCAFIAlB/srAgABBCxCIgYCAADoAwQQgBEEBOgDABCAEQZgEaiAEQcgGaiAEQZgHaiAEQcAEahDlgICAACAEQZgEahDmgICAACAEQZgHakGAtcCAAEEGEJOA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Qf//A3FBAXQvAZCxwoAAOwAAIANBfGohAyAGQv+s4gRWDQALCwJAIARCCVgNACACQRFqIANBfmoiA2ogBKciBSAFQf//A3FB5ABuIgVB5ABsa0H//wNxQQF0LwGQscKAADsAACAFrSEECwJAAkAgAVANACAEUA0BCyACQRFqIANBf2oiA2ogBKdBAXQtAJGxwoAAOgAACyACQSRqIAJBEWogA2pBEyADaxD3gICAACAAIAIoAiw2AgggACACKQIkNwIAIAJBMGokgICAgAALYgECfyAAKAIIIQICQAJAIAFBgAFPDQBBASEDDAELAkAgAUGAEE8NAEECIQMMAQtBA0EEIAFBgIAESRshAwsgACADEMmBgIAAIAEgACgCBCACahDKgYCAACAAIAMgAmo2AggLLQACQCAALQAADQAgAUGgisKAAEEFEOSBgIAADwsgAUGlisKAAEEEEOSBgIAACy0BAX9BACEDAkAgAi0AAEEFRw0AIAIoAgQgAigCCCAAIAEQgYCAgAAhAwsgAwtHAQF/AkAgACgCCCICIAAoAgBHDQAgABDVgYCAAAsgACACQQFqNgIIIAAoAgQgAkEMbGoiACABKQIANwIAIAAgASgCCDYCCAsjAQF/QQAhBAJAIAEgA0kNACACIAAgAxCIg4CAAEUhBAsgBAscAAJAIAFFDQAgACABEL6BgIAADwsgAEF/NgIAC4ABAQR/I4CAgIAAQRBrIgIkgICAgAAgASgCACEDIAEoAgQhBAJAAkADQCADIARGDQEgASADQRhqIgU2AgAgAkEIaiADEI+AgIAAIAAgAigCCCACKAIMEJKAgIAAIAUhAyAAKAIAQX9GDQAMAgsLIABBfzYCAAsgAkEQaiSAgICAAAuDAQMDfwF+AX8jgICAgABBEGsiAiSAgICAACABKAIAIQMgASgCBCEEAkADQAJAIAMgBEcNAEIAIQUMAgsgASADQRhqIgY2AgAgAiADEIKBgIAAIAYhAyACKQMAQgFSDQALIAAgAisDCPwGNwMIQgEhBQsgACAFNwMAIAJBEGokgICAgAALfgECfyOAgICAAEEQayICJICAgIAAAkACQCABKAIIRQ0AAkAgASgCACIDRQ0AIAJBBGogAyABKAIEENKAgIAADAILQdDtwIAAENiAgIAAAAsgAkEANgIMIAJBADYCBAsgACACKAIMNgIIIAAgAikCBDcCACACQRBqJICAgIAAC4ECAQF/I4CAgIAAQdAAayIDJICAgIAAIANBADYCGCADIAI2AhQgAyABNgIQIANBgAE6ABwgA0EANgIMIANCgICAgBA3AgQgACADQQRqEMaCgIAAAkAgAC0AAEH/AUYNACADIAApAxA3AzAgAyAAKQMINwMoIAMgACkDADcDICADQTxqIANBBGoQw4KAgAACQAJAIAMtADxBAUcNACADKAJAIQIMAQsgAy0APUEBRw0BIANBFjYCRCADQQRqIANBxABqENyAgIAAIQILIABB/wE6AAAgACACNgIEIANBIGoQ6ICAgAALIAMoAgQgAygCCBCGgICAACADQdAAaiSAgICAAAubAQEBfyOAgICAAEEgayICJICAgIAAAkACQCAAKAIAIgAoAgwNACAAIAEQp4KAgAAhAAwBCyACQYKAgIAANgIcIAJBgoCAgAA2AhQgAiAAQQxqNgIQIAJBjICAgAA2AgwgAiAANgIIIAIgAEEQajYCGCABKAIAIAEoAgRBroPAgAAgAkEIahDagYCAACEACyACQSBqJICAgIAAIAALHQACQCABRQ0AIAAgARDVgICAAA8LIABB/wE6AAALVQACQCABLQAAQf8BRg0AIAAgASkDEDcDECAAIAEpAwg3AwggACABKQMANwMAIAIQ6ICAgAAPCyAAIAIpAxA3AxAgACACKQMINwMIIAAgAikDADcDAAvCAQEHfyOAgICAAEEgayICJICAgIAAIAEoAgQhAyACIAEoAggiBEEIQRgQioCAgAAgAigCACIFIARB/////wFxIgEgBSABSRshBkEAIQEgAigCBCEHAkADQCAGRQ0BIAJBCGogAyABahDVgICAACAHIAFqIgggAikDGDcDECAIIAIpAxA3AwggCCACKQMINwMAIAZBf2ohBiABQRhqIQEMAAsLIAAgBDYCCCAAIAc2AgQgACAFNgIAIAJBIGokgICAgAALIwEBf0EAIQQCQCABIANHDQAgACACIAEQiIOAgABFIQQLIAQLxgMDA38BfgF/I4CAgIAAQTBrIgUkgICAgAAgBSAENgIQIAUgAzYCDCAFQYWAgIAANgIkIAUgBUEMajYCICAFQRRqQeWkwIAAIAVBIGoQlIGAgABBACEDIAUoAhwhBiAFKAIYIQcCQANAAkAgAyAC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NgK4u8KAAEEAQaS7woAANgKsu8KAAEEAQbS7woAANgLAu8KAAEEAQay7woAANgK0u8KAAEEAQby7woAANgLIu8KAAEEAQbS7woAANgK8u8KAAEEAQcS7woAANgLQu8KAAEEAQby7woAANgLEu8KAAEEAQcy7woAANgLYu8KAAEEAQcS7woAANgLMu8KAAEEAQdS7woAANgLgu8KAAEEAQcy7woAANgLUu8KAAEEAQdy7woAANgLou8KAAEEAQdS7woAANgLcu8KAAEEAQQAoAty9woAAIgBBfyAAGzYC1L3CgABBAEEANgKgu8KAAEEAQeS7woAANgLwu8KAAEEAQdy7woAANgLku8KAAEEAQeS7woAANgLsu8KAAEEAQey7woAANgL4u8KAAEEAQey7woAANgL0u8KAAEEAQfS7woAANgKAvMKAAEEAQfS7woAANgL8u8KAAEEAQfy7woAANgKIvMKAAEEAQfy7woAANgKEvMKAAEEAQYS8woAANgKQvMKAAEEAQYS8woAANgKMvMKAAEEAQYy8woAANgKYvMKAAEEAQYy8woAANgKUvMKAAEEAQZS8woAANgKgvMKAAEEAQZy8woAANgKovMKAAEEAQZS8woAANgKcvMKAAEEAQZy8woAANgKkvMKAAEEAQaS8woAANgKwvMKAAEEAQay8woAANgK4vMKAAEEAQaS8woAANgKsvMKAAEEAQay8woAANgK0vMKAAEEAQbS8woAANgLAvMKAAEEAQbS8woAANgK8vMKAAEEAQby8woAANgLIvMKAAEEAQby8woAANgLEvMKAAEEAQcS8woAANgLQvMKAAEEAQcS8woAANgLMvMKAAEEAQcy8woAANgLYvMKAAEEAQcy8woAANgLUvMKAAEEAQdS8woAANgLgvMKAAEEAQdS8woAANgLcvMKAAEEAQdy8woAANgLovMKAAEEAQdy8woAANgLkvMKAAEEAQeS8woAANgLwvMKAAEEAQeS8woAANgLsvMKAAEEAQey8woAANgL4vMKAAEEAQfS8woAANgKAvcKAAEEAQey8woAANgL0vMKAAEEAQfy8woAANgKIvcKAAEEAQfS8woAANgL8vMKAAEEAQYS9woAANgKQvcKAAEEAQfy8woAANgKEvcKAAEEAQYy9woAANgKYvcKAAEEAQYS9woAANgKMvcKAAEEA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ACAENgIIIAAgAzYCBAtBASEDCyAAIAM2AgAgBUEQaiSAgICAAAtkAQR/AkAgACgCACIBIAAoAggiAk0NACAAKAIEIQMCQAJAIAINAEEBIQQgA0EBIAEQpIKAgAAMAQsgAyABQQEgAhDsgYCAACIEDQBBASACENeBgIAAAAsgACAENgIECyAAKAIEC58OAQV/I4CAgIAAQeABayICJICAgIAAIAJBADYCrAEgAiABNgKoASACIAA2AqQBIAJBgAE6ALABIAJBADYCoAEgAkKAgICAEDcCmAEgAkEQaiACQZgBahDdgICAAAJAAkACQAJAAkACQAJAIAItABBB/wFHDQAgAigCFCEDDAELIAIgAikDIDcDyAEgAiACKQMYNwPAASACIAIpAxA3A7gBIAJBKGogAkGYAWoQ24CAgAACQAJAIAItAChBAUcNACACKAIsIQMMAQsgAi0AKUEBRw0CIAJBFjYCUCACQZgBaiACQdAAahDcgICAACEDCyACQbgBahDogICAAAsgAigCmAEgAigCnAEQhoCAgAAgAiADNgKAASACQQA2ApQBIAJBADYCjAEgAkHQAGpBpu7AgABBAhCTgICAACACQQE7AZgBIAJBuAFqIAJBjAFqIAJB0ABqIAJBmAFqEOWAgIAAIAJBuAFqEOaAgIAAIAJBKGpByO7AgABBBRCTgICAACACQYuAgIAANgKcASACIAJBgAFqNgKYASACQdAAakHUhsCAACACQZgBahCUgYCAACACQZgBaiACKAJUIgMgAigCWBDsgICAACACLQCYAUH/AUYNAiACIAIpA6gBNwPIASACIAIpA6ABNwPAASACIAIpA5gBNwO4ASACQZgBaiACQYwBaiACQShqIAJBuAFqEOWAgIAAIAJBmAFqEOaAgIAAIAIoAlAgAxCGgICAACACIAIpAowBNwK8ASACIAIoApQBNgLEASACQQU6ALgBIAJBgAFqEKmAgIAADAELIAIoApgBIAIoApwBEIaAgIAAIAIgAikDIDcDOCACIAIpAxg3AzAgAiACKQMQNwMoIAJBCGpBoO7AgABBAiACQRBqELOBgIAAEI6AgIAAIAJBxABqIAIoAggiA0EBIAMbIAIoAgxBACADGxCTgICAACACQbgBakGi7sCAAEEEIAJBEGoQs4GAgAAQvIGAgAAgAkEAOgCYASACQdAAaiACQbgBaiACQZgBahC9gYCAACACQegAaiACKAJIIgMgAigCTCACQdAAahCsgYCAAAJAAkAgAi0AaEH/AUcNACACKAJsIQQgAigCcCEFIAJBADYCiAEgAkEANgKAASACQYwBakGm7sCAAEECEJOAgIAAIAJBATsBmAEgAkG4AWogAkGAAWogAkGMAWogAkGYAWoQ5YCAgAAgAkG4AWoQ5oCAgAAgAkGMAWpByO7AgABBBRCTgICAACACQZgBaiAFIAIoAnQQ7ICAgAAgAi0AmAFB/wFGDQQgAiACKQOoATcDyAEgAiACKQOgATcDwAEgAiACKQOYATcDuAEgAkGYAWogAkGAAWogAkGMAWogAkG4AWoQ5YCAgAAgAkGYAWoQ5oCAgAAgAiACKQKAATcCvAEgAiACKAKIATYCxAEgAkEFOgC4ASAEIAUQhoCAgAAMAQsgAkEANgKIASACQQA2AoABIAJBjAFqQabuwIAAQQIQk4CAgAAgAkGBAjsBmAEgAkG4AWogAkGAAWogAkGMAWogAkGYAWoQ5YCAgAAgAkG4AWoQ5oCAgAAgAkGMAWpBgb/AgABBBRCTgICAACACQZgBaiACQegAahDqgICAACACLQCYAUH/AUYNBCACIAIpA6gBNwPIASACIAIpA6ABNwPAASACIAIpA5gBNwO4ASACQZgBaiACQYABaiACQYwBaiACQbgBahDlgICAACACQZgBahDmgICAACACIAIpAoABNwK8ASACIAIoAogBNgLEASACQQU6ALgBIAJB6ABqEOiAgIAACyACQdAAahDogICAACACKAJEIAMQhoCAgAAgAkEoahDogICAAAsgAkGYAWoQi4GAgAAgAiACQZgBajYCUCACQbgBaiACQdAAahDvgICAACEDIAIoApwBIQQgAigCmAEhBQJAAkACQAJAIANFDQAgBSAEEIaAgIAADAELIAVBf0cNASAEIQMLIAIgAzYCmAEgAkHUAWpBwLPAgABBIBCTgICAACACQZgBahCpgICAACACKALcASEGDAELIAIgAigCoAEiBjYC3AEgAiAENgLYASACIAU2AtQBCyACQdQBahDngYCAACEFQQAoAuS9woAAIQNBACAFNgLkvcKAAEEAKALgvcKAACEFQQAgBjYC4L3CgAACQCADRQ0AIAMgBRClgICAAAsgAkG4AWoQ6ICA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A0GIAmpBCGpBAEGYAfwLACADIAQ3A7ADIANBATYC0AQgA0GwA2pBCGpBAEGYAfwLACADQdgEakEAQZwB/AsAIANBATYC1AQgA0EBNgL0BSANrCAPQn98eX1CwprB6AR+QoChzaC0AnxCIIinIgLBISQCQAJAIA1BAEgNACADQeAAaiANEIeCgIAAGiADQYgCaiANEIeCgIAAGiADQbADaiANEIeCgIAAGgwBCyADQdQEakEAIA1rQf//A3EQh4KAgAAaCwJAAkAgJEF/Sg0AIANB4ABqQQAgJGtB//8DcSICEJiCgIAAGiADQYgCaiACEJiCgIAAGiADQbADaiACEJiCgIAAGgwBCyADQdQEaiACQf//AXEQmIKAgAAaCyADQegJaiADQeAAakGkAfwKAAACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQCADKAKICyICIAMoAtAEIg0gAiANSxsiH0EoSw0AIB8NAUEAIR8MAgtBACAfQShB2ITBgAAQz4CAgAAAC0EAIQcgA0GwA2ohCiADQegJaiECIB8hDANAIAIgCigCACISIAIoAgBqIgsgB0EBcWoiBzYCACALIBJJIAcgC0lyIQcgAkEEaiECIApBBGohCiAMQX9qIgwNAAsgB0UNACAfQShGDQEgA0HoCWogH0ECdGpBATYCACAfQQFqIR8LIAMgHzYCiAsgAygC9AUiKCAfICggH0sbIgJBKU8NASACQQJ0IQIgA0HoCWpBfGohCwJAA0ACQCACDQBBACECDAILIAsgAmohCiACQXxqIgIgA0HUBGpqKAIAIgcgCigCACIKRg0ACyAHIApLIAcgCklrIQILAkACQCACICBIDQACQAJAAkAgAygCgAIiB0EoSw0AIAcNAUEAIQcMAgtBACAHQShB2ITBgAAQz4CAgAAACyADQeAAaiAHQQJ0IgpqIQtCACEFIANB4ABqIQIDQCACIAI1AgBCCn4gBXwiBT4CACACQQRqIQIgBUIgiCEFIApBfGoiCg0ACyAFUA0AIAdBKEYNBSALIAWnNgIAIAdBAWohBwsgAyAHNgKAAiADKAKoAyILQShLDQVBACEpQQAhAgJAIAtFDQAgA0GIAmogC0ECdCIKaiEMQgAhBSADQYgCaiECA0AgAiACNQIAQgp+IAV8IgU+AgAgAkEEaiECIAVCIIghBSAKQXxqIgoNAAsCQCAFUEUNACALIQIMAQsgC0EoRg0HIAwgBac2AgAgC0EBaiECCyADIAI2AqgDAkAgDUUNACADQbADaiANQQJ0IgpqIQtCACEFIANBsANqIQIDQCACIAI1AgBCCn4gBXwiBT4CACACQQRqIQIgBUIgiCEFIApBfGoiCg0ACwJAIAVQRQ0AIAMgDSIpNgLQBAwDCyANQShGDQggCyAFpzYCACANQQFqISkLIAMgKTYC0AQMAQsgJEEBaiEkIAMoAoACIQcgDSEpCyADQfgFaiADQdQEakGkAfwKAAAgA0H4BWpBARCHgoCAACECIANBnAdqIANB1ARqQaQB/AoAACADQZwHakECEIeCgIAAIQogA0HACGogA0HUBGpBpAH8CgAAAkACQAJAIAcgA0HACGpBAxCHgoCAACgCoAEiKiAHICpLGyIrQShLDQAgA0HUBGpBfGohGSADQegJakF8aiEsIANBiAJqQXxqIRggA0H4BWpBfGohEyADQZwHakF8aiENIANBwAhqQXxqIR8gAigCoAEhLSAKKAKgASEuQQAhJwNAICchLyArQQJ0IQICQAJAA0AgAkUNASAfIAJqIQogAkF8aiICIANB4ABqaigCACILIAooAgAiCkYNAAtBACEwIAsgCkkNAQsCQCArRQ0AQQEhByADQcAIaiEKIANB4ABqIQIgKyEMA0AgAiACKAIAIhIgCigCAEF/c2oiCyAHQQFxaiIHNgIAIAsgEkkgByALSXIhByACQQRqIQIgCkEEaiEKIAxBf2oiDA0ACyAHRQ0MCyADICs2AoACQQghMCArIQcLIAcgLiAHIC5LGyIrQSlPDQsgK0ECdCECAkACQANAIAJFDQEgDSACaiEKIAJBfGoiAiADQeAAamooAgAiCyAKKAIAIgpGDQALIAsgCk8NACAHISsMAQsCQCArRQ0AQQEhByADQZwHaiEKIANB4ABqIQIgKyEMA0AgAiACKAIAIhIgCigCAEF/c2oiCyAHQQFxaiIHNgIAIAsgEkkgByALSXIhByACQQRqIQIgCkEEaiEKIAxBf2oiDA0ACyAHRQ0OCyADICs2AoACIDBBBHIhMAsgKyAtICsgLUsbIjFBKU8NDSAxQQJ0IQICQAJAA0AgAkUNASATIAJqIQogAkF8aiICIANB4ABqaigCACILIAooAgAiCkYNAAsgCyAKTw0AICshMQwBCwJAIDFFDQBBASEHIANB+AVqIQogA0HgAGohAiAxIQwDQCACIAIoAgAiEiAKKAIAQX9zaiILIAdBAXFqIgc2AgAgCyASSSAHIAtJciEHIAJBBGohAiAKQQRqIQogDEF/aiIMDQALIAdFDRALIAMgMTYCgAIgMEECaiEwCyAxICggMSAoSxsiK0EpTw0PICtBAnQhAgJAAkADQCACRQ0BIAJBfGoiAiADQeAAamooAgAiCiACIANB1ARqaigCACILRg0ACyAKIAtPDQAgMSErDAELAkAgK0UNAEEBIQcgA0HUBGohCiADQeAAaiECICshDANAIAIgAigCACISIAooAgBBf3NqIgsgB0EBcWoiBzYCACALIBJJIAcgC0lyIQcgAkEEaiECIApBBGohCiAMQX9qIgwNAAsgB0UNEgsgAyArNgKAAiAwQQFqITALIC9BEUYNFCADQc8AaiAvaiAwQTBqOgAAICsgAygCqAMiMSArIDFLGyICQSlPDREgL0EBaiEnIAJBAnQhAgJAA0ACQCACDQBBACEyDAILIBggAmohCiACQXxqIgIgA0HgAGpqKAIAIgsgCigCACIKRg0ACyALIApLIAsgCklrITILIANB6AlqIANB4ABqQaQB/AoAAAJAAkACQCADKAKICyICICkgAiApSxsiMEEoSw0AIDANAUEAITAMAgtBACAwQShB2ITBgAAQz4CAgAAAC0EAIQcgA0GwA2ohCiADQegJaiECIDAhDANAIAIgCigCACISIAIoAgBqIgsgB0EBcWoiBzYCACALIBJJIAcgC0lyIQcgAkEEaiECIApBBGohCiAMQX9qIgwNAAsgB0UNACAwQShGDRMgA0HoCWogMEECdGpBATYCACAwQQFqITALIAMgMDYCiAsgKCAwICggMEsbIgJBKU8NEyACQQJ0IQICQANAAkAgAg0AQQAhAgwCCyAsIAJqIQogGSACaiELIAJBfGohAiALKAIAIgsgCigCACIKRg0ACyALIApLIAsgCklrIQILIDIgIEgNAiACICBIDQNBACELQQAhBwJAICtFDQAgA0HgAGogK0ECdCIKaiEHQgAhBSADQeAAaiECA0AgAiACNQIAQgp+IAV8IgU+AgAgAkEEaiECIAVCIIghBSAKQXxqIgoNAAsCQCAFUEUNACArIQcMAQsgK0EoRg0WIAcgBac2AgAgK0EBaiEHCyADIAc2AoACAkAgMUUNACADQYgCaiAxQQJ0IgpqIQtCACEFIANBiAJqIQIDQCACIAI1AgBCCn4gBXwiBT4CACACQQRqIQIgBUIgiCEFIApBfGoiCg0ACwJAIAVQRQ0AIDEhCwwBCyAxQShGDRcgCyAFpzYCACAxQQFqIQsLIAMgCzYCqAMCQAJAICkNAEEAISkMAQsgA0GwA2ogKUECdCIKaiELQgAhBSADQbADaiECA0AgAiACNQIAQgp+IAV8IgU+AgAgAkEEaiECIAVCIIghBSAKQXxqIgoNAAsgBVANACApQShGDRggCyAFpzYCACApQQFqISkLIAMgKTYC0AQgByAqIAcgKksbIitBKUkNAAsLQQAgK0EoQdiEwYAAEM+AgIAAAAsgAiAgTg0WIANB4ABqQQEQh4KAgAAaIAMoAoACIgIgKCACIChLGyICQSlPDRUgAkECdCECIANB4ABqQXxqIQcgA0HUBGpBfGohDANAIAJFDQEgDCACaiEKIAcgAmohCyACQXxqIQIgCygCACILIAooAgAiCkYNAAsgCyAKSQ0WCyADQc8AaiAnaiELICchAgJAA0AgAiIKRQ0BIApBf2oiAiADQc8AamotAABBOUYNAAsgA0HPAGogAmoiAiACLQAAQQFqOgAAICcgCmsiAkUNFiADQc8AaiAKakEwIAL8CwAMFgsgA0ExOgBPAkAgL0UNACADQdAAakEwIC/8CwALAkAgL0EPSw0AIAtBMDoAACAkQQFqISQgL0ECaiEnDBcLICdBEUHM/cGAABDMgICAAAALQShBKEHYhMGAABDMgICAAAALQQAgAkEoQdiEwYAAEM+AgIAAAAtBKEEoQdiEwYAAEMyAgIAAAAtBACALQShB2ITBgAAQz4CAgAAAC0EoQShB2ITBgAAQzICAgAAAC0EoQShB2ITBgAAQzICAgAAAC0G7hMGAAEEaQdiEwYAAEIeAgIAAAAtBACArQShB2ITBgAAQz4CAgAAAC0G7hMGAAEEaQdiEwYAAEIeAgIAAAAtBACAxQShB2ITBgAAQz4CAgAAAC0G7hMGAAEEaQdiEwYAAEIeAgIAAAAtBACArQShB2ITBgAAQz4CAgAAAC0G7hMGAAEEaQdiEwYAAEIeAgIAAAAtBACACQShB2ITBgAAQz4CAgAAAC0EoQShB2ITBgAAQzICAgAAAC0EAIAJBKEHYhMGAABDPgICAAAALQRFBEUG8/cGAABDMgICAAAALQShBKEHYhMGAABDMgICAAAALQShBKEHYhMGAABDMgICAAAALQShBKEHYhMGAABDMgICAAAALQQAgAkEoQdiEwYAAEM+AgIAAAAsgL0EQTQ0AQQAgJ0ERQdz9wYAAEM+AgIAAAAsgA0EIaiADQc8AaiAnICRBACADQegJahCXgoCAACADKAIMIQogAygCCCECDAELAkACQCAKQf8BcSIHRQ0AQQEhCkG4g8GAAEG5g8GAACALG0G4g8GAAEEBIAsbIAIbISFBASAFQj+IpyACGyEiIANBAjsB6AkgB0ECRg0BIANBAzYC8AkgA0G9g8GAADYC7AkgA0HoCWohAgwCCyADQQM2AvAJIANBuoPBgAA2AuwJIANBAjsB6AlBASEhIANB6AlqIQJBACEiQQEhCgwBC0EBIQogA0EBNgLwCSADQcCDwYAANgLsCSADQegJaiECCyADIAo2AswIIAMgAjYCyAggAyAiNgLECCADICE2AsAIIAAgA0HACGoQm4KAgAAhAiADQZALaiSAgICAACACC7wCAQV/I4CAgIAAQRBrIgIkgICAgABBASEDAkAgASgCACIEQayCwoAAQQ8gASgCBCIFKAIMIgYRgYCAgACAgICAAA0AAkACQCABLQAKQYABcQ0AQQEhAyAEQYyEwYAAQQEgBhGBgICAAICAgIAADQIgBCAALQAAIgFBAnQoAqC4woAAIAEtAJi4woAAIAYRgYCAgACAgICAAEUNAQwCCyAEQY2EwYAAQQIgBhGBgICAAICAgIAADQEgAiAFNgIEIAIgBDYCAEEBIQMgAkEBOgAPIAAtAAAiAUECdCgCgLjCgAAhACACIAJBD2o2AgggAiAAIAEtAPi3woAAEIOCgIAADQEgAkGaisKAAEECEIOCgIAADQELIARBi4TBgABBASAGEYGAgIAAgICAgAAhAwsgAkEQaiSAgICAACADC8cCBQJ/AX4CfwJ+AX8jgICAgABBEGsiAiSAgICAAEEUIQMgACEEA0AgAkEAOgAAIAJC5wc3AwgCQCAEIAJB9ILCgAAQo4KAgABWDQACQCAEQglYDQAgASADQX5qIgNqIASnIgVB+yhsQRN2IgZBnP///wdsIAVqQQF0LwGQscKAADsAACAGrSEECwJAAkAgAFANACAEUA0BCyABIANBf2oiA2ogBKdBD3FBMHI6AAALIAJBEGokgICAgAAgAw8LIAJBADoAACACQpDOADcDCAJAIAJBqIPCgAAQo4KAgAAiB1ANACABIANqIgVBfGogBCAEIAeAIgggB359pyIGQfsobEETdiIJQQF0LwGQscKAADsAACAFQX5qIAlBnP///wdsIAZqQQF0LwGQscKAADsAACADQXxqIQMgCCEEDAELCxCWgoCAAAALXgIBfwF+I4CAgIAAQRBrIgIkgICAgAACQCAALQAAQQFHDQAgAiAALQABOgAPIAFBNCACQQ9qQZyCwoAAQdyDwoAAEIeBgIAAAAsgACkDCCEDIAJBEGokgICAgAAgAwsWAAJAIAJFDQAgACACIAEQhYCAgAALC1sBAX8CQAJAAkAgACgCAA4CAAECCyAAKAIIIgFFDQEgACgCBEEBIAEQpIKAgAAMAQsgAC0ABEEDRw0AIAAoAggiASABKAIMEYCAgIAAgICAgAALIAAQqoCAgAALkAIBAX8jgICAgABBwABrIgIkgICAgAAgACgCACEAIAJBADYCOCACQoCAgIAQNwIwIAJB2KzCgAA2AhwgAkKggICABjcCICACIAJBMGo2AhgCQCAAIAJBGGoQp4KAgABFDQBBgK3CgABBNyACQT9qQfCswoAAQbitwoAAEIeBgIAAAAsgAiACKAI4NgIQIAIgAikCMDcDCCACQYKAgIAANgIsIAIgAEEQajYCKCACQYKAgIAANgIkIAIgAEEMajYCICACQY+AgIAANgIcIAIgAkEIajYCGCABKAIAIAEoAgRBtKrAgAAgAkEYahDagYCAACEAIAIoAgggAigCDBCGgICAACACQcAAaiSAgICAACAAC9wJAQF/I4CAgIAAQSBrIgIkgICAgAACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAIAAoAgAOGQABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgACyABKAIAIAAoAgQgACgCCCABKAIEKAIMEYGAgIAAgICAgAAhAQwYCwJAAkACQAJAIAAtAAQOBAABAgMACyACIAAoAgg2AgggAiAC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IAItALoBIgNBIkYNBiADQS1GDQUgA0HbAEYNByADQeYARg0EIANB7gBGDQIgA0H0AEYNAyADQfsARg0IIANBUGpB/wFxQQpJDQogAkEKNgJ4IAEgAkH4AGoQ3ICAgAAgARCzgoCAACEBIABB/wE6AAAgACABNgIEDBkLIAJBBTYCeCABIAJB+ABqENyAgIAAIQELIABB/wE6AAAgACABNgIEDBcLIAEgASgCFEEBajYCFCABQYyKwoAAQQMQx4KAgAAiAUUNCCAAQf8BOgAAIAAgATYCBAwWCyABIAEoAhRBAWo2AhQCQCABQY+KwoAAQQMQx4KAgAAiAUUNACAAQf8BOgAAIAAgATYCBAwWCyACQYECOwEADBILIAEgASgCFEEBajYCFAJAIAFBkorCgABBBBDHgoCAACIBRQ0AIABB/wE6AAAgACABNgIEDBULIAJBATsBAAwRCyABIAEoAhRBAWo2AhQgAkEYaiABQQAQyIKAgAAgAikDGEJ/UQ0DIAIgAkEYahDhgICAAAwPCyABQQA2AgggASABKAIUQQFqNgIUIAJBoAFqIAFBDGogARDJgoCAACACKAKkASEDIAIoAqABQQJGDREgAkG4AWogAyACKAKoARCTgICAACACIAIpArgBNwB7IAIgAigCwAE2AIMBIAJBAzoAACACIAIpAHg3AAEgAiACKQB/NwAIDA4LIAEgAS0AGEF/aiIDOgAYIANB/wFxRQ0PIAEgASgCFEEBajYCFCACQQA2AsABIAJCgICAgIABNwK4AUEIIQQgAkH4AGpBCGohBSACQfgAakEBciEGQQghB0EBIQhBASEDA0AgAkGgAWogARDDgoCAACACLQCgAUEBRg0LAkACQAJAIAItAKEBQQFHDQAgAi0AogFB/wFxIglB3QBGDQICQCADQQFxDQAgCUEsRw0JIAEgASgCFEEBajYCFCACQaABaiABEMOCgIAAIAItAKABDQ8gAi0AoQFBAUcNCiACLQCiAUHdAEcNACACQRU2AnggASACQfgAahDcgICAACEIDBALIAJB+ABqIAEQxoKAgAAgAi0AeCIJQf8BRw0BIAIoAnwhCAwPCyACQQI2AnggASACQfgAahDcgICAACEIDA4LIAIgBi0AAiIDOgBiIAIgBi8AACIKOwFgIAIgBSkDACILNwNQIAIgBSkDCCIMNwNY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IARB/wFxQSxHDQEgAyADKAIUQQFqNgIUIAJBDGogAxDDgoCAAAJAIAItAAxFDQAgACACKAIQNgIEIABBAToAAAwGCwJAAkACQCACLQANQQFHDQAgAi0ADiIBQSJGDQEgAUH9AEYNAiACQRE2AhQgACADIAJBFGoQ3ICAgAA2AgQMBgsgAkEFNgIUIAAgAyACQRRqENyAgIAANgIEDAULIABBAToAAUEAIQEMBQsgAkEVNgIUIAAgAyACQRRqENyAgIAANgIEDAMLIAFBADoABCAEQf8BcUEiRg0BIAJBETYCFCADIAJBFGoQ3ICAgAAhASAAQQE6AAAgACABNgIEDAQLIAJBCDYCFCADIAJBFGoQ3ICAgAAhASAAQQE6AAAgACABNgIEDAMLIABBgAI7AQAMAgtBASEBCyAAIAE6AAALIAJBIGokgICAgAALSgEDf0EAIQICQCABKAIIIgMgASgCBE8NAEEBIQIgASADQQFqNgIIIAEoAgAgA2otAAAhBAsgACAEOgACIAAgAjoAASAAQQA6AAALlwICAn8CfiOAgICAAEEQayIEJICAgIAAAkACQAJAAkACQAJAAkACQCABKAIUIgUgASgCEE8NACABKAIMIAVqLQAAIgVBLkYNASAFQcUARg0CIAVB5QBGDQILIAJFDQJCASEGDAULIAQgASACIANBABDagoCAACAEKAIADQIMAwsgBCABIAIgA0EAENuCgIAAIAQoAgBFDQIgACAEKAIENgIIIABCfzcDAAwEC0IAIQYCQEIAIAN9IgdCAFkNAEICIQYgByEDDAMLIAO6vUKAgICAgICAgIB/hCEDDAILIAAgBCgCBDYCCCAAQn83AwAMAgsgBCkDCCEDQgAhBgsgACADNwMIIAAgBjcDAAsgBEEQaiSAgICAAAvBAQEFf0EAIQRBACABKAIQIgUgASgCFCIGayIHIAcgBUsbIQUgASgCDCAGaiEHIAZBAWohCANAAkACQAJAAkAgBSAERg0AIAcgBGotAAAiBkFQakH/AXFBCkkNAyAGQS5GDQEgBkHFAEYNAiAGQeUARg0CIAQhBQsgACABIAIgAyAFENyCgIAADwsgACABIAIgAyAEENqCgIAADwsgACABIAIgAyAEENuCgIAADwsgASAIIARqNgIUIARBAWohBAwACwvNAgIHfwF+I4CAgIAAQRBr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OgAACyAAIAMgAmo2AghBAAsUACAAQcSuwoAAIAEgAhDagYCAAAskACABKAIAIAAoAgAgACgCBCABKAIEKAIMEYGAgIAAgICAgAALTAECfyABKAIEIQIgASgCACEDAkBBCBDZgYCAACIBDQBBBEEIENyBgIAAAAsgASACNgIEIAEgAzYCACAAQfCwwoAANgIEIAAgATYCAAsUACAAQfCwwoAANgIEIAAgATYCAAsMACAAIAEpAgA3AwALwwIBBH9BHyECAkAgAUGAgIAITw0AIAFBJiABQQh2ZyICa3ZBAXEgAkEBdHJBPnMhAgsgAEIANwIQIAAgAjYCHCACQQJ0QZS6woAAaiEDAkBBACgCsL3CgABBASACdCIEcQ0AIAMgADYCACAAIAM2AhggACAANgIMIAAgADYCCEEAQQAoArC9woAAIARyNgKwvcKAAA8LAkACQAJAIAMoAgAiBCgCBEF4cSABRw0AIAQhAgwBCyABQQBBGSACQQF2ayACQR9GG3QhAwNAIAQgA0EddkEEcWoiBSgCECICRQ0CIANBAXQhAyACIQQgAigCBEF4cSABRw0ACwsgAigCCCIDIAA2AgwgAiAANgIIIABBADYCGCAAIAI2AgwgACADNgIIDwsgBUEQaiAANgIAIAAgBDYCGCAAIAA2AgwgACAANgIICw0AIAAgARDzgoCAAAAL6AECBH8EfiOAgICAAEEgayICJICAgIAAIAIgAUGvAmoiA0EcbiIEQQR0IgUpA8C0woAAIgZCACADIARBHGxrQQN0KQPYssKAACIHQgAQioOAgAAgAkEQaiAFKQO4tMKAACIIQgAgB0IAEIqDgIAAAkAgCCAHfiIJIAIpAwh8IgggCVStIAIpAxh8IglCAFMNACAJQgGGIAhCP4iEIQkgCEIBhiAGIAd+Qj+IhCEICyAAIAk3AwAgACAIIAFBpQJqIgFBA3ZB/P///wFxKAKot8KAACABdkEBca19NwMIIAJBIGokgICAgAALaAEBfyOAgICAAEEgayIEJICAgIAAIAQgA0IAIAFCABCKg4CAACAEQRBqIANCACACQgAQioOAgAAgACAEKQMYIgMgBCkDAHwiATcDCCAAIAEgA1StIAQpAwh8NwMAIARBIGokgICAgAALSgEDf0EAIQMCQCACRQ0AAkADQCAALQAAIgQgAS0AACIFRw0BIABBAWohACABQQFqIQEgAkF/aiICRQ0CDAALCyAEIAVrIQMLIAMLWAIBfgF/AkAgAET////////fPyAApqAiAL0iAUI0iKdB/w9xIgJBsghLDQBCgICAgICAgICAf0KAgICAgICAeCACQYF4aq2HIAJB/wdJGyABg78hAAsgAAtuAQZ+IAAgA0L/////D4MiBSABQv////8PgyIGfiIHIANCIIgiCCAGfiIGIAUgAUIgiCIJfnwiBUIghnwiCjcDACAAIAggCX4gBSAGVK1CIIYgBUIgiIR8IAogB1StfCAEIAF+IAMgAn58fDcDCAsL9L0CAgBBgIDAAAuUugJhc3NlcnRpb24gZmFpbGVkOiBtYXRjaCB0cmFja19lZGdlX2lkeCB7CiAgICBMZWZ0T3JSaWdodDo6TGVmdChpZHgpID0+IGlkeCA8PSBvbGRfbGVmdF9sZW4sCiAgICBMZWZ0T3JSaWdodDo6UmlnaHQoaWR4KSA9PiBpZHggPD0gcmlnaHRfbGVuLAp9AAAtDhAAWwAAAAsGAAAJAAAAYXNzZXJ0aW9uIGZhaWxlZDogbmV3X2xlZnRfbGVuIDw9IENBUEFDSVRZAAAtDhAAWwAAAL0FAAAJAAAAYXNzZXJ0aW9uIGZhaWxlZDogc2VsZi5oZWlnaHQgPiAwAAAALQ4QAFsAAAB7AgAACQAAAAFGwADAEDogZmFsdGEgdG9nZ2xlcy7AABZzbGljZSBpbmRleCBzdGFydHMgYXQgwA0gYnV0IGVuZHMgYXQgwAAVYnl0ZSByYW5nZSBzdGFydHMgYXQgwA0gYnV0IGVuZHMgYXQgwAAgaW5kZXggb3V0IG9mIGJvdW5kczogdGhlIGxlbiBpcyDAEiBidXQgdGhlIGluZGV4IGlzIMAAwAkgYXQgbGluZSDACCBjb2x1bW4gwAARc3RhcnQgYnl0ZSBpbmRleCDAJyBpcyBvdXQgb2YgYm91bmRzIGZvciBzdHJpbmcgb2YgbGVuZ3RoIMAAD2VuZCBieXRlIGluZGV4IMAnIGlzIG91dCBvZiBib3VuZHMgZm9yIHN0cmluZyBvZiBsZW5ndGggwAAScmFuZ2Ugc3RhcnQgaW5kZXggwCIgb3V0IG9mIHJhbmdlIGZvciBzbGljZSBvZiBsZW5ndGggwAAQcmFuZ2UgZW5kIGluZGV4IMAiIG91dCBvZiByYW5nZSBmb3Igc2xpY2Ugb2YgbGVuZ3RoIMAAEGFzc2VydGlvbiBgbGVmdCDAFyByaWdodGAgZmFpbGVkCiAgbGVmdDogwAkKIHJpZ2h0OiDAACttb3VzZU1vdmU6IGR4L2R5IGRlYmVuIGZpbml0b3MsIHJlY2liaWRvczogwAAfcGFyc2VTZXR0aW5nczogSlNPTiBpbnbDoWxpZG86IMAAHXBhcnNlS2V5bWFwOiBKU09OIGludsOhbGlkbzogwAAZZndfY2FsbDogSlNPTiBpbnbDoWxpZG86IMAAOHJlbWFwQmluZGluZzogY29kZSBkZWJlIHNlciBzdHJpbmcgbm8gdmFjw61vLCByZWNpYmlkbzogwAA/a2V5UHJlc3Mva2V5UmVsZWFzZTogY29kZSBkZWJlIHNlciBzdHJpbmcgbm8gdmFjw61vLCByZWNpYmlkbzogwAAza2V5TmFtZTogY29kZSBkZWJlIHNlciBzdHJpbmcgbm8gdmFjw61vLCByZWNpYmlkbzogwAA8cmVtYXBCaW5kaW5nOiBhY3Rpb25JZCBkZWJlIHNlciBzdHJpbmcgbm8gdmFjw61vLCByZWNpYmlkbzogwAA0YXBwbHlQYXJhbTogc3BpbiBkZWJlIHNlciBuw7ptZXJvIGZpbml0bywgcmVjaWJpZG86IMAAwCk6IHNldHRpbmdzIGRlYmUgc2VyIHVuIG9iamV0bywgcmVjaWJpZG86IMAAwCc6IGtleW1hcCBkZWJlIHNlciB1biBvYmpldG8sIHJlY2liaWRvOiDAADFtb3VzZVByZXNzOiBwcmVzc2VkIGRlYmUgc2VyIGJvb2xlYW5vLCByZWNpYmlkbzogwADACjogdG9nZ2xlcy7AHiBkZWJlIHNlciBib29sZWFubywgcmVjaWJpZG86IMAAK3RvU2hpcENvbW1hbmRzOiBmcmFtZSBpbnbDoWxpZG8sIHJlY2liaWRvOiDAAC1wYXJzZVNldHRpbmdzOiBzZSBlc3BlcmFiYSBzdHJpbmcsIHJlY2liaWRvOiDAACtwYXJzZUtleW1hcDogc2UgZXNwZXJhYmEgc3RyaW5nLCByZWNpYmlkbzogwADAHjogc3BpbiBkZWJlIHNlciBmaW5pdG8gZW4gWzAsIMANXSwgcmVjaWJpZG86IMAANG1vdXNlUHJlc3M6IGJ1dHRvbiBkZWJlIHNlciBlbnRlcm8g4omlIDAsIHJlY2liaWRvOiDAAMArOiBtYXNzU3VuIGRlYmUgc2VyIGZpbml0byB5ID4gMCwgcmVjaWJpZG86IMAAO2FwcGx5UGFyYW06IG1hc3NTdW4gZGViZSBzZXIgbsO6bWVybyBmaW5pdG8gPiAwLCByZWNpYmlkbzogwADANjogYmhNb2RlbCAnc2Nod2FyenNjaGlsZCcgZXhpZ2Ugc3BpbiA9PT0gMCwgcmVjaWJpZG86IMAAwCA6IHZlcnNpb24gZXNwZXJhZGEgMSwgcmVjaWJpZGE6IMAAwBM6IHZlcnNpb24gZXNwZXJhZGEgwAwsIHJlY2liaWRhOiDAAMAaOiBiaW5kaW5nIGludsOhbGlkbyBwYXJhICfAAyc6IMAAwBc6IGVkZ2UgaW52w6FsaWRvIHBhcmEgJ8ADJzogwAAmcmVtYXBCaW5kaW5nOiBjb25mbGljdG8gYWwgcmVhc2lnbmFyICfABScgYSAnwAMnOiDAAMACOiDAABd7InZlcnNpb24iOjEsImJoTW9kZWwiOsAILCJzcGluIjrACywibWFzc1N1biI6wAssInF1YWxpdHkiOsATLCJ0b2dnbGVzIjp7ImxlbnMiOsAILCJncmF2IjrADCwib3ZlcmxheXMiOsACfX0AL3J1c3RjLzIwZGRkMDE3MTZhODdjMGZjZjA2YWU0NzUyZDg1YTRhYmMxNWJjZGYvbGlicmFyeS9hbGxvYy9zcmMvY29sbGVjdGlvbnMvYnRyZWUvbWFwL2VudHJ5LnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvY29yZS9zcmMvbnVtL2ltcC9mbHQyZGVjL3N0cmF0ZWd5L2dyaXN1LnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvY29yZS9zcmMvc2xpY2Uvc29ydC9zaGFyZWQvc21hbGxzb3J0LnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvY29yZS9zcmMvc2xpY2Uvc29ydC9zdGFibGUvcXVpY2tzb3J0LnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvYWxsb2Mvc3JjL2ZtdC5ycwAvcnVzdGMvMjBkZGQwMTcxNmE4N2MwZmNmMDZhZTQ3NTJkODVhNGFiYzE1YmNkZi9saWJyYXJ5L2NvcmUvc3JjL251bS9pbXAvZGl5X2Zsb2F0LnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvc3RkL3NyYy9zeXMvc3luYy9yd2xvY2svbm9fdGhyZWFkcy5ycwAvcnVzdGMvMjBkZGQwMTcxNmE4N2MwZmNmMDZhZTQ3NTJkODVhNGFiYzE1YmNkZi9saWJyYXJ5L2FsbG9jL3NyYy9zdHIucnMAL2hvbWUvc2FuZG1hbi8uY2FyZ28vcmVnaXN0cnkvc3JjL2luZGV4LmNyYXRlcy5pby0xOTQ5Y2Y4YzZiNWI1NTdmL3NlcmRlX2pzb24tMS4wLjE1Ny9zcmMvdmFsdWUvc2VyLnJzAC9ob21lL3NhbmRtYW4vLmNhcmdvL3JlZ2lzdHJ5L3NyYy9pbmRleC5jcmF0ZXMuaW8tMTk0OWNmOGM2YjViNTU3Zi9zZXJkZV9qc29uLTEuMC4xNTcvc3JjL3Nlci5ycwAvcnVzdGMvMjBkZGQwMTcxNmE4N2MwZmNmMDZhZTQ3NTJkODVhNGFiYzE1YmNkZi9saWJyYXJ5L2NvcmUvc3JjL251bS9pbXAvZGVjMmZsdC9kZWNpbWFsX3NlcS5ycwAvcnVzdGMvMjBkZGQwMTcxNmE4N2MwZmNmMDZhZTQ3NTJkODVhNGFiYzE1YmNkZi9saWJyYXJ5L2FsbG9jL3NyYy9jb2xsZWN0aW9ucy9idHJlZS9tYXAucnMAL3J1c3RjLzIwZGRkMDE3MTZhODdjMGZjZjA2YWU0NzUyZDg1YTRhYmMxNWJjZGYvbGlicmFyeS9jb3JlL3NyYy9udW0vaW1wL2ZsdDJkZWMvc3RyYXRlZ3kvZHJhZ29uLnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvY29yZS9zcmMvbnVtL2ltcC9iaWdudW0ucnMAL3J1c3RjLzIwZGRkMDE3MTZhODdjMGZjZjA2YWU0NzUyZDg1YTRhYmMxNWJjZGYvbGlicmFyeS9hbGxvYy9zcmMvc3RyaW5nLnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvYWxsb2Mvc3JjL2NvbGxlY3Rpb25zL2J0cmVlL25hdmlnYXRlLnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvY29yZS9zcmMvbnVtL2ltcC9kZWMyZmx0L3BhcnNlLnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvYWxsb2Mvc3JjL2NvbGxlY3Rpb25zL2J0cmVlL25vZGUucnMAL3J1c3RjLzIwZGRkMDE3MTZhODdjMGZjZjA2YWU0NzUyZDg1YTRhYmMxNWJjZGYvbGlicmFyeS9jb3JlL3NyYy9mbXQvbW9kLnJzAC9ydXN0Yy8yMGRkZDAxNzE2YTg3YzBmY2YwNmFlNDc1MmQ4NWE0YWJjMTViY2RmL2xpYnJhcnkvY29yZS9zcmMvc3RyL21vZC5ycwAvaG9tZS9zYW5kbWFuLy5jYXJnby9yZWdpc3RyeS9zcmMvaW5kZXguY3JhdGVzLmlvLTE5NDljZjhjNmI1YjU1N2Yvc2VyZGVfanNvbi0xLjAuMTU3L3NyYy92YWx1ZS9tb2QucnMAL3J1c3RjLzIwZGRkMDE3MTZhODdjMGZjZjA2YWU0NzUyZDg1YTRhYmMxNWJjZGYvbGlicmFyeS9jb3JlL3NyYy9zbGljZS9tb2QucnMAL3J1c3RjLzIwZGRkMDE3MTZhODdjMGZjZjA2YWU0NzUyZDg1YTRhYmMxNWJjZGYvbGlicmFyeS9hbGxvYy9zcmMvcmF3X3ZlYy9tb2QucnMAL3J1c3RjLzIwZGRkMDE3MTZhODdjMGZjZjA2YWU0NzUyZDg1YTRhYmMxNWJjZGYvbGlicmFyeS9jb3JlL3NyYy9udW0vaW1wL2ZsdDJkZWMvbW9kLnJzAC9ob21lL3NhbmRtYW4vLmNhcmdvL3JlZ2lzdHJ5L3NyYy9pbmRleC5jcmF0ZXMuaW8tMTk0OWNmOGM2YjViNTU3Zi9zZXJkZV9qc29uLTEuMC4xNTcvc3JjL3JlYWQucnMAL2NhcmdvL3JlZ2lzdHJ5LzI1Y2RkNTdmYWU5ZjA0NjIvZGxtYWxsb2MtMC4yLjE0L3NyYy9kbG1hbGxvYy5ycwAvaG9tZS9zYW5kbWFuLy5jYXJnby9yZWdpc3RyeS9zcmMvaW5kZXguY3JhdGVzLmlvLTE5NDljZjhjNmI1YjU1N2YvaXRvYS0xLjAuMTkvc3JjL2xpYi5ycwDAMDogYnJha2UgZGViZSBzZXIgdW4gYXJyYXkgZGUgY8OzZGlnb3Mgbm8gdmFjw61vcwDAITogY8OzZGlnbyBkZSB0ZWNsYSB2YWPDrW8gZW4gYXhlcwDAGTogYXhlcyBkZWJlIHNlciB1biBvYmpldG8AwBw6IHRvZ2dsZXMgZGViZSBzZXIgdW4gb2JqZXRvAMAaOiBlZGdlcyBkZWJlIHNlciB1biBvYmpldG8AwBQ6IHNlIGVzcGVyYWJhIG9iamV0bwDAFDogc2UgZXNwZXJhYmEgc3RyaW5nAMAJIOKAlCB0b3BlAMABPQAkYXBwbHlQYXJhbTogcGFyw6FtZXRybyBkZXNjb25vY2lkbyAnwCknIChlc3BlcmFkbyBiaE1vZGVsfHNwaW58bWFzc1N1bnxxdWFsaXR5KQDAFjogdG9nZ2xlIGRlc2Nvbm9jaWRvICfAICcgKGVzcGVyYWRvcyBsZW5zfGdyYXZ8b3ZlcmxheXMpAB9hcHBseVBhcmFtOiBiaE1vZGVsIGludsOhbGlkbyAnwB8nIChlc3BlcmFkbyBzY2h3YXJ6c2NoaWxkfGtlcnIpAMAVOiBiaE1vZGVsIGludsOhbGlkbyAnwB8nIChlc3BlcmFkbyBzY2h3YXJ6c2NoaWxkfGtlcnIpABFzdGFydCBieXRlIGluZGV4IMAmIGlzIG5vdCBhIGNoYXIgYm91bmRhcnk7IGl0IGlzIGluc2lkZSDACCAoYnl0ZXMgwAsgb2Ygc3RyaW5nKQAPZW5kIGJ5dGUgaW5kZXggwCYgaXMgbm90IGEgY2hhciBib3VuZGFyeTsgaXQgaXMgaW5zaWRlIMAIIChieXRlcyDACyBvZiBzdHJpbmcpACZjb3B5X2Zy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EAAKAAAANgEAAAkAAABjYW1lcmEtdG9nZ2xlQ2FtYmlhciBjw6FtYXJhIChuYXZlL2xpYnJlKWVkZ2VLZXlDY2FtZXJhVG9nZ2xlAAAAcREQAAoAAAA3AQAACQAAAHBhdXNlUGF1c2FLZXlQAABxERAACgAAADgBAAAJAAAAY29uZmlybUNvbmZpcm1hciAodHJhcyBjYXB0dXJhKQBxERAACgAAADkBAAAJAAAAcmVzdGFydFJlaW5pY2lhcktleVJxERAACgAAADoBAAAJAAAAcHJlc2V0LTFQcmVzZXQgw7NyYml0YSAxIChjaXJjdWxhcilEaWdpdDFwcmVzZXQxcREQAAoAAAA7AQAACQAAAHByZXNldC0yUHJlc2V0IMOzcmJpdGEgMiAoZWzDrXB0aWNhKURpZ2l0MnByZXNldDIAAABxERAACgAAADwBAAAJAAAAcHJlc2V0LTNQcmVzZXQgw7NyYml0YSAzIChoaXBlcmLDs2xpY2EpRGlnaXQzcHJlc2V0M3EREAAKAAAAPQEAAAkAAABwcmVzZXQtNFByZXNldCDDs3JiaXRhIDQgKGNhw61kYSByYWRpYWwpRGlnaXQ0cHJlc2V0NAAAAHEREAAKAAAAPgEAAAkAAABtdXRlU2lsZW5jaWFyIGF1ZGlvS2V5TW11dGVUb2dnbGUAAABxERAACgAAAD8BAAAJAAAAcGh5c2ljcy1wYW5lbFBhbmVsIGRlIGbDrXNpY2FLZXlGcGh5c2ljc1RvZ2dsZQAAcREQAAoAAABAAQAACQAAAG92ZXJsYXlzT3ZlcmxheXMgZ2VvbcOpdHJpY29zS2V5T292ZXJsYXlUb2dnbGUAAHEREAAKAAAAQQEAAAkAAABDaWVsbyBsZW5zYWRvL3JlY3RpbMOtbmVvS2V5TGxlbnNUb2dnbGUAcREQAAoAAABCAQAACQAAAGdyYXZpdHlHcmF2ZWRhZCBHUi9uZXd0b25pYW5hS2V5R2dyYXZUb2dnbGUAcREQAAoAAABDAQAACQAAAGV4cG9ydEV4cG9ydGFyIGVzdGFkb0tleUVleHBvcnRUb2dnbGUAAABxERAACgAAAEQBAAAJAAAAUGFuZWwgZGUgY29udHJvbEYxcGFuZWxUb2dnbGVidWlsZENvbnRyb2xzVGFibGUAcREQAAoAAADNAgAAHwAAAHEREAAKAAAA0AIAACgAAABxERAACgAAANECAAAsAAAAcREQAAoAAADcAgAAMQAAAHEREAAKAAAA3QIAAB4AAABxERAACgAAAN0CAAA0AAAAcREQAAoAAADaAgAAGQAAAHEREAAKAAAA2gIAAC4AAABxERAACgAAANoCAABPAAAAcREQAAoAAADUAgAAMAAAAHEREAAKAAAA1QIAADAAAABxERAACgAAANYCAAAeAAAAcREQAAoAAADWAgAAMwAAACAvIOKAlAAAcREQAAoAAADjAgAAEwAAAGNhdGVnb3J5a2V5c2JvdW5kAAAAcREQAAoAAAC9AgAACAAAAHRvZ2dsZXMAcREQAAoAAACEAgAADQAAAHBhcnNlU2V0dGluZ3MAAAAcHBAABwAAANAeEAAHAAAAlBkQAAQAAACoGRAABwAAAIYeEAAHAAAAqCYQAAcAAAB0aHJ1c3RjYW0tdWljYW1hcmF2dWVsbwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQQU5FTF9UQUJTAABxERAACgAAAJQCAAAFAAAAY29udHJvbGVzaW5zdHJ1Y2Npb25lc3BhcmFtZXRyb3NQQU5FTF9UQUJfTEFCRUxTQ29udHJvbGVzSW5zdHJ1Y2Npb25lc1BhcsOhbWV0cm9zMCDigJQgU2Nod2FyenNjaGlsZDAuNTAuOTAuOTk4IOKAlCBUaG9ybmVmaW5kQ29uZmxpY3RzAHEREAAKAAAAhgEAAB8AAABxERAACgAAAJABAAAUAAAAcREQAAoAAACQAQAAKQAAAHEREAAKAAAAkQEAABEAAABxERAACgAAAJEBAAAmAAAAcREQAAoAAACUAQAAFAAAAHEREAAKAAAAlAEAACoAAABxERAACgAAAJIBAAAZAAAAS0VZTUFQX1ZFUlNJT04AAHEREAAKAAAAUAEAAAUAAABLRVlNQVBfU1RPUkFHRV9LRVlhbG9uZS5rZXltYXAudjFUSFJVU1RfS0VZU0NBTV9LRVlfQklORElOR1NCUkFLRV9LRVlTRURHRV9LRVlTREVGQVVMVF9LRVlNQVBLRVlNQVBfQUNUSU9OUwBxERAACgAAAE8BAAA4AAAAcREQAAoAAABNAQAAOAAAAHEREAAKAAAASwEAAD4AAABzZXJpYWxpemVLZXltYXAAcREQAAoAAACZAQAAHwAAAHEREAAKAAAAmgEAABMAAABxERAACgAAAJoBAAAoAAAAcREQAAoAAACbAQAAFAAAAHEREAAKAAAAmwEAACoAAABxERAACgAAAKABAAAlAAAAcREQAAoAAACgAQAAOgAAAHsidmVyc2lvbiI6LCJheGVzIjp7fSwiYnJha2UiOltdLCJlZGdlcyI6e319cREQAAoAAAC8AQAACAAAAHEREAAKAAAAYQIAABcAAABoZWxkS2V5c3BlbmRpbmdFZGdlc21vdXNlQnV0dG9uc21hcABxERAACgAAAHADAAAIAAAAbW91c2VEWG1vdXNlRFlpbnB1dC52YWxpZGF0ZUVkZ2VxERAACgAAAFMDAAA0AAAAYXBwbHlQYXJhbQAAcREQAAoAAAAUAwAAKQAAAHwAAABxERAACgAAADQDAAArAAAAcREQAAoAAAAsAwAAKwAAAHEREAAKAAAAIwMAACgAAABxERAACgAAACUDAAAvAAAAcREQAAoAAAAbAwAAKwAAAHEREAAKAAAAHAMAAEIAAABxERAACgAAADkCAAARAAAAcREQAAoAAAA+AgAAEwAAAHEREAAKAAAARQIAABMAAABxERAACgAAAEoCAAAQAAAAcREQAAoAAABMAgAAVgAAAHEREAAKAAAATgIAABYAAACZGhAABAAAAJ0aEAAEAAAAgCQQAAgAAABxERAACgAAAEcCAABeAAAAcREQAAoAAABDAgAAaQAAAHEREAAKAAAAQAIAAGgAAABxERAACgAAADsCAABmAAAAY29uZmlnZGVmYXVsdFNwaW5kZWZhdWx0TWFzc1NFVFRJTkdTX1ZFUlNJT05xERAACgAAABwCAAAIAAAAU0VUVElOR1NfU1RPUkFHRV9LRVlhbG9uZS5zZXR0aW5ncy52MUJIX01PREVMU0RFRkFVTFRfU0VUVElOR1NtZWRpYXNlcmlhbGl6ZVNldHRpbmdzcREQAAoAAABoAgAAGwAAAHEREAAKAAAAaQIAABQAAABxERAACgAAAGkCAAAsAAAAcREQAAoAAABqAgAAGAAAAHEREAAKAAAAagIAACoAAABxERAACgAAAGsCAAAYAAAAcREQAAoAAABrAgAALQAAAHEREAAKAAAAbgIAABUAAABxERAACgAAAG4CAAAqAAAAcREQAAoAAABvAgAAFQAAAHEREAAKAAAAbwIAACoAAABxERAACgAAAHACAAAQAAAAcREQAAoAAABwAgAAIwAAAHEREAAKAAAAcQIAABAAAABxERAACgAAAHECAAAjAAAAcREQAAoAAAByAgAAEAAAAHEREAAKAAAAcgIAACcAAABxERAACgAAAHQCAAAIAAAAcREQAAoAAABBAwAACAAAAGJ1dHRvbgAAcREQAAoAAABOAwAACAAAAHByZXNzZWQAcREQAAoAAADBAgAACQAAAG1pc2lvbnRpdGxlTWlzacOzbmJvZHlQaWxvdGEgdW5hIHNvbmRhIGVuIMOzcmJpdGEgYWxyZWRlZG9yIGRlIHVuIGFndWplcm8gbmVncm8uIEFqdXN0YSB0dSB0cmF5ZWN0b3JpYSBjb24gbG9zIHByb3B1bHNvcmVzLCBhZG1pbmlzdHJhIGVsIGNvbWJ1c3RpYmxlIHkgb2JzZXJ2YSBlbCBsZW5zYWplIGdyYXZpdGF0b3JpbyB5IGVsIGRpc2NvIGRlIGFjcmVjacOzbiBzaW4gY3J1emFyIGVsIGhvcml6b250ZSBkZSBzdWNlc29zLiBMb3MgcHJlc2V0cyAx4oCTNCBjb2xvY2FuIMOzcmJpdGFzIGRlIGVqZW1wbG8gKGNpcmN1bGFyLCBlbMOtcHRpY2EsIGhpcGVyYsOzbGljYSB5IGNhw61kYSByYWRpYWwpLgAAcREQAAoAAADCAgAACQAAAGNhbWFyYXNDw6FtYXJhczogbmF2ZSB5IGxpYnJlRG9zIG1vZG9zIGRlIGPDoW1hcmEuIE5BVkUgKHNoaXApOiBsYSBjw6FtYXJhIHBlcnNpZ3VlIHkgYXB1bnRhIGEgbGEgc29uZGEgeSBsb3MgY29udHJvbGVzIHZ1ZWxhbiBsYSBuYXZlLiBMSUJSRSAoZnJlZSk6IGxhIGPDoW1hcmEgc2UgbXVldmUgZGUgZm9ybWEgaW5kZXBlbmRpZW50ZSBjb24gZWwgcmF0w7NuIHkgbGFzIGZsZWNoYXM7IGxhIHNvbmRhIHNhbGUgZGUgbGEgZWN1YWNpw7NuIChxdWVkYSBjb25nZWxhZGEpIGhhc3RhIHF1ZSB2dWVsdmVzIGFsIG1vZG8gbmF2ZS4gQ29ubXV0YSBjb24gbGEgdGVjbGEgZGUgY2FtYmlhciBjw6FtYXJhLgAAcREQAAoAAADDAgAACQAAAENvbXBhcmFjaW9uZXMgeSBjYXBhc0FsdGVybmEgY2llbG8gbGVuc2FkbyB2cyByZWN0aWzDrW5lbywgZ3JhdmVkYWQgcmVsYXRpdmlzdGEgdnMgbmV3dG9uaWFuYSwgb3ZlcmxheXMgZ2VvbcOpdHJpY29zIChob3Jpem9udGUsIElTQ08sIGVzZmVyYSBkZSBmb3RvbmVzKSwgZWwgcGFuZWwgZGUgZsOtc2ljYSBjb24gdGVsZW1ldHLDrWEsIGV4cG9ydGEgZWwgZXN0YWRvIHkgc2lsZW5jaWEgZWwgYXVkaW8uIFRyYXMgdW5hIGNhcHR1cmEgcHVlZGVzIGNvbmZpcm1hciBwYXJhIHJlaW5pY2lhciBjb24gb3RyYSBzZW1pbGxhIG8gcmVpbmljaWFyIGxhIG1pc21hIMOzcmJpdGEuAABxERAACgAAAMQCAAAJAAAAdW5pZGFkZXNVbmlkYWRlc0VsIGludGVyaW9yIGludGVncmEgZW4gdW5pZGFkZXMgZ2VvbcOpdHJpY2FzIChHID0gYyA9IDEpIGNvbiBtYXNhIE0gPSAxLiBFbCBkaXNwbGF5IGNvbnZpZXJ0ZSBhIGttIHkgc2VndW5kb3Mgc2Vnw7puIGxhIG1hc2EgZGUgZGlzcGxheSAoMSBN4piJIHBvciBkZWZlY3RvKTogZGlzdGFuY2lhcyBlbiByYWRpb3MgU2Nod2FyenNjaGlsZCByX3MgKHJfcyA9IDJNOyDiiYggMi45NSBrbSBwb3IgbWFzYSBzb2xhcikgeSBlbiB1bmlkYWRlcyBkZSBNOyBkdXJhY2lvbmVzIGVuIHNlZ3VuZG9zIGRlIHRyYXllY3RvcmlhIChHTS9jwrMpLiBFbCBob3Jpem9udGUgZGUgU2Nod2FyenNjaGlsZCBlc3TDoSBlbiByID0gMk0geSBlbCBJU0NPIGVuIDZNLgAAcREQAAoAAABGAwAACAAAAGhvb2tzLnBhcnNla2V5bWFwLmNvbnN0YW50c2tleW1hcC52YWxpZGF0ZWtleW1hcC5jb25mbGljdHNrZXltYXAuc2VyaWFsaXpla2V5bWFwLnBhcnNla2V5bWFwLnJlbWFwc2V0dGluZ3MuY29uc3RhbnRzc2V0dGluZ3MudmFsaWRhdGVzZXR0aW5ncy5xdWFsaXR5c2V0dGluZ3Muc2VyaWFsaXplc2V0dGluZ3MucGFyc2VwYW5lbC5jb25zdGFudHNwYW5lbC5rZXlOYW1lcGFuZWwuY29udHJvbHNwYW5lbC5pbnN0cnVjdGlvbnNwYW5lbC5wYXJhbXNwYW5lbC5hcHBseVBhcmFtaW5wdXQuZWRnZUFjdGlvbmlucHV0LnZhbGlkYXRlQ29kZWlucHV0LnZhbGlkYXRlTnVtYmVyaW5wdXQudmFsaWRhdGVQcmVzc2lucHV0LmJ1aWxkRnJhbWVpbnB1dC50b1NoaXBDb21tYW5kc2ZyYW1lc2V0dGluZ3NpbnN0cnVjdGlvbnNqc29ud2hlcmVhY3Rpb25JZGtleW1hcAAAcREQAAoAAACFAAAAPQAAAHEREAAKAAAAiQAAADIAAABxERAACgAAAIoAAAAyAAAAcREQAAoAAACYAAAAPQAAAHEREAAKAAAAnAAAADAAAABxERAACgAAAJwAAABdAAAAFAAAAAQAAAAEAAAAFQAAAGNhbGxlZCBgUmVzdWx0Ojp1bndyYXAoKWAgb24gYW4gYEVycmAgdmFsdWVhc3NlcnRpb24gZmFpbGVkOiBvbGRfcmlnaHRfbGVuICsgY291bnQgPD0gQ0FQQUNJVFkAAC0OEABbAAAAPQYAAA0AAABhc3NlcnRpb24gZmFpbGVkOiBvbGRfbGVmdF9sZW4gPj0gY291bnQALQ4QAFsAAAA+BgAADQAAAC0OEABbAAAAbQYAABYAAABhc3NlcnRpb24gZmFpbGVkOiBvbGRfbGVmdF9sZW4gKyBjb3VudCA8PSBDQVBBQ0lUWQAALQ4QAFsAAAB9BgAADQAAAGFzc2VydGlvbiBmYWlsZWQ6IG9sZF9yaWdodF9sZW4gPj0gY291bnQtDhAAWwAAAH4GAAANAAAALQ4QAFsAAACuBgAAFgAAAGludGVybmFsIGVycm9yOiBlbnRlcmVkIHVucmVhY2hhYmxlIGNvZGU6IGVtcHR5IGludGVybmFsIG5vZGUAAAAtDhAAWwAAAIcFAAAfAAAAFQwQAFoAAAA0AQAALgAAAG5vIGVudHJ5IGZvdW5kIGZvciBrZXkAABYAAAAMAAAABAAAABcAAAAYAAAAGQAAAAAAAAAAAAAAAQAAABoAAABvcGFyZ3Nva3EREAAKAAAAMQAAAB4AAABxERAACgAAADIAAAAdAAAAZXJyb3IAAABxERAACgAAADUAAAAVAAAAY2FwYWNpdHkgb3ZlcmZsb3cAAADWDxAAUAAAAB0AAAAFAAAAGwAAAAwAAAAEAAAAHAAAAB0AAAAeAAAAAAAAAAAAAAABAAAAHwAAAGEgZm9ybWF0dGluZyB0cmFpdCBpbXBsZW1lbnRhdGlvbiByZXR1cm5lZCBhbiBlcnJvciB3aGVuIHRoZSB1bmRlcmx5aW5nIHN0cmVhbSBkaWQgbm90AACnCRAASAAAAJECAAAOAAAAAAIGBAcBAQEUAQABJgE4ATkGGwQGCwABPAJlDjsCMQIPARwCAQELBSIF7QEIAgICFgEHAQEDBAIJAgICBAgBBAIBBQIZAgMBBgQCAhYBBwECAQIBAgIBAQUEAgIDAwEHBAEBBxEKAwEJAQMBFgEHAQIBBQIKAQMBAwIBDwQCDAcHAQMBCAICAhYBBwECAQUCCQICAgMFBQQCAQUCEgoCAQYDAwEEAwIBAQECAwIDAwMMBAUDAwEEAgEGAQ4VBQ0BAwEXARACCQEDAQQHAgEDAQICBAIKBxYBAwEXAQoBBQIJAQMBBAcCBQMBBAIKAQMMDQEDATMBAwEGBBACGgEDARIDGAEJAQECBwMBBAYBAQEIBgoCAww6BB0lAgEBAQUBGAEBARcCBQEBAQcBCgIEIEgBJAQnASQBDwENJcYBAQUBAgABBAIHAQEBBAIpAQQCIQEEAgcBAQEEAg8BOQEEAkMCIAMaBlYCBgIAA1kHFgkYCRQMDQEDAQIMXgIKBgoGGgZZBysFRgofAQwEDAQBAyoCBQssBBoGCwM+AkEBHQILBgoGDgJBD00Bpgg8Aw8DPgUrAgsIKwUAAgYCJgIGAggBAQEBAQEBHwI1AQ8BDgIGARMCAwEJAWUBDAJRCyEPjAQAFgsVAAIABS0BAQUBAjgHAg4YCQcBBwEHAQcBBwEHAQcBBwF+AgQcGgFZDNYaUAFWAmcFKwFeAVYJMAEAAzcJABS4CN4EAQ48AwoGOAhGCAwGdAseA04BCwQhATcJDgIKAmcYHAoGAgYCBgkHAQcBPgJ+AgoGAAwXBDEEAAJqJgcMBQUaAQUBAQECAQIBACAqBjMBEwEEBAUBhwIBAb4DBgIGAgYCAwMHAQcKBQIMARoBEwECAQ8CDiJ7BQMELQNYAQ0DAS8ugh0DMQ8cBCQJHgUrBR4BJQQOKp4CCgYkBCQEKAg0CwwBDwEHAQIBCwEPAQcBAgM0DAAJFgoIGAYBKgEOQAYCAQEsAQIDAQIXAUgICTATAQIFIQMbBRsmOAQUAjIBAgUIAQMBHQIDBAoHCQdAICcEDAk2Ax0CGwUaBwQMB1BJNzMNMwcuCAoGJgMdCALQHwEqAQMCAhAGASYBOAgqFhomHBQXCU4EJAlECgECGQcKBjUBEggnCWABFAsSAS8+BwEBAQQBDwELBjsFCgYEAQgCAgIWAQcBAgEFAQoCAgIDAgEGAQUHAgcDBQsKAQECAQEmAQoBAQIBAQQBCgECCAIdXAEFHkgICqY2AiYiRQsKBg0TOgYKBhQcGwIPBBe5PGRTDAgCAQIIAQIBHgECAgwJCkYIAi4CCxtICFMNSQcLVQhYIg4KBgkBLQEOCh0DIAIWAQ5JBwECASwDAQECAQkICgYGAQIBJQECAQYHCgYsBAoGAu4ZBxEBKQMdVQEPMg0AZgAMAABjDQAKAAUAADoAAAcfAQoEUQEKBh4CBgpGCgoBBwEVBRMAOsZbBRkCGSxLBDkHEUAFCwcJACQiX3MNAA4zAAQBBwECAQAJAR0DAgEOBQcAAGsFDQMJBwoCCAD9AwAGFwEDCCECLgIXCXQ89goACjI+FAwUDFcJGYdVAUcBAgIBAgICBAEMAQEBBwFBAQQCCAEHARwBBAEFAQEDBwEAAQACAA8FAQ9QHQCCDgc2OgERAgcBAgEFBT4hAXAtAw4CCgQCAB8ROgUBACrWKwQBwB8BFggC4AcBBAECAQ8BxQIQKUwECgQCAERMPcIEARsBAgEBAgEBCgEEAQEBAQYBBAEBAQEBAQMBAgEBAgEBAQEBAQEBAQECAQECBAEHAQQBBAEBAQoBEQUDAQUBETQCACwEZAwPAg8BDwElCq83HQ0sBAkHAg4GmgACEQMNA9wEDAQcBDgICgYoCB4CDAQCDgknAAgOAg0DRwEBAxIBDQMMBZMBZwAAIAABAAIADwAAAAAABQAAAAAAAHAABwAtAQEBAgECAQNGCzAVEAFlBwIGAgIBBCMBHhtbCzoJCQEYBAEJAQMBBSsDOwkqGAEgNwEBAQQIBAEDBwoCHQE6AQEBAgQIAQkBCgIaAQICOQEEAgQCAgMDAR4CAwELAjkBBAUBAgQBFAIWBgEBOgEBAgEECAEFBQoCHgE7AQEBDAEJASgBAwE3AQEDBQMBBAcCCwIdAToBAgIBAQMDAQQHAgsCHAI5AgEBAgQIAQkBCgIdAUgBBAECAwEBCAFRAQIHDAhiAQIJCwdJAhsBAQEBATcOAQUBAgULASQJAWYEAQYBAgICGQIEAxAEDQECAgYBDwEAAwAEHAMdAh4CQAIBBwgBAgsJAS0DAQF1AiIBdgMEAgkBBgPbAgIBOgEBBwEBAQECCAYKAgEwQQ8EMAoEAyYJDAIgBAIGOAEBAgMBAQU4CAICmAMBDQEHBAEGAQMCxkAAAcMhAAONAWAgAAZpAgAEAQogAlACAAEDAQQBGQIFAZcCGhINASYIGQsBASwDMAECBAICAgEkAUMGAgICAgwBCAEvATMBAQMCAgUCAQEqAggB7gECAQQBAAEAEBAQAAIAAeIBlQUAAwECBQQoAwQBpQIABEEFAAIeBSAQRgsxBHsBNg8pAQICCgMxBAICBwE9AyQFAQg+AQwCNAkBAQgEAgFfAwIEBgECAZ0BAwgVAjkCAQEBAQwBCQEOBwMFQwECBgEBAgEBAwQDAQEOAlUIAgMBARcBUQECBgEBAgEBAgEC6wECBAYCAQIbAlUIAgEBAmoBAQECCGUBAQECBAEFAAkBAvUBCgQEAZAEAgIEASAKKAYCBAgBCQYCAy4NAQLGAQEDAQHJBwEGAQFSFgIHAQIBAnoGAwEBAgEHAQFIAgMBAQFYAQACCwI0BQUDFwEAAQYPAAwDAwAFOwcAAT8EUQELAgACAC4CFwACPAUDBggIAgceBJQDCwMIAgIBIAIANwQyCAEOARYFAQ8ABwERAgcBAgEFZAGgBwABPQQABP4C8wECAQcCBQEAB20HAGCA8ACtAQABAAEAAgACVQUABRoFMRAAAQAQ7wGgAU8JAAQACAAAAK0BAAYWAcABMQEAAlABAAEABRoFMQUBCgAB+QMAAQ8BABAABAAIAAEeYAAAAAAAAAABAAAAAAAAAAoAAAAAAAAAZAAAAAAAAADoAwAAAAAAABAnAAAAAAAAoIYBAAAAAABAQg8AAAAAAICWmAAAAAAAAOH1BQAAAAAAypo7AAAAAADkC1QCAAAAAOh2SBcAAAAAEKXU6AAAAACgck4YCQAAAEB6EPNaAAAAgMakfo0DAAAAAAAEAAAABAAAACAAAAAtK05hTmluZjAwLmFzc2VydGlvbiBmYWlsZWQ6IGJ1Zi5sZW4oKSA+PSBtYXhsZW4nEBAAVwAAAIsCAAANAAAAAAMGCQ0QExcaHSEkJysuMTU4OykoKAoA8AkQAFUAAAAuAAAACQAAAGFzc2VydGlvbiBmYWlsZWQ6IG90aGVyID4gMGFzc2VydGlvbiBmYWlsZWQ6IG5vYm9ycm93AAAA1AwQAFIAAACGAQAAAQAAAGFzc2VydGlvbiBmYWlsZWQ6IGRpZ2l0cyA8IDQwAAAAtQsQAF8AAABYAAAAJwAAALULEABfAAAAigAAABMAAAC1CxAAXwAAALIAAAAgAAAAtQsQAF8AAADJAAAAJQAAADAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDBlbnRpdHkgbm90IGZvdW5kcGVybWlzc2lvbiBkZW5pZWRjb25uZWN0aW9uIHJlZnVzZWRjb25uZWN0aW9uIHJlc2V0aG9zdCB1bnJlYWNoYWJsZW5ldHdvcmsgdW5yZWFjaGFibGVjb25uZWN0aW9uIGFib3J0ZWRub3QgY29ubmVjdGVkYWRkcmVzcyBpbiB1c2VhZGRyZXNzIG5vdCBhdmFpbGFibGVuZXR3b3JrIGRvd25icm9rZW4gcGlwZWVudGl0eSBhbHJlYWR5IGV4aXN0c29wZXJhdGlvbiB3b3VsZCBibG9ja25vdCBhIGRpcmVjdG9yeWlzIGEgZGlyZWN0b3J5ZGlyZWN0b3J5IG5vdCBlbXB0eXJlYWQtb25seSBmaWxlc3lzdGVtIG9yIHN0b3JhZ2UgbWVkaXVtZmlsZXN5c3RlbSBsb29wIG9yIGluZGlyZWN0aW9uIGxpbWl0IChlLmcuIHN5bWxpbmsgbG9vcClzdGFsZSBuZXR3b3JrIGZpbGUgaGFuZGxlaW52YWxpZCBpbnB1dCBwYXJhbWV0ZXJpbnZhbGlkIGRhdGF0aW1lZCBvdXR3cml0ZSB6ZXJvbm8gc3RvcmFnZSBzcGFjZXNlZWsgb24gdW5zZWVrYWJsZSBmaWxlcXVvdGEgZXhjZWVkZWRmaWxlIHRvbyBsYXJnZXJlc291cmNlIGJ1c3lleGVjdXRhYmxlIGZpbGUgYnVzeWRlYWRsb2NrY3Jvc3MtZGV2aWNlIGxpbmsgb3IgcmVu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5XpeWfchReYae9uXOjXrz1B70j2JAuYDhXtGjSuD30S6e0w4+7ELa/B7XwZ6ns6FJHz2hxhGQqdZfPpUz2uJCJB8OCrDxqsKxHzH9HO4Vg35fPjxkGasUC99O5cawGuSY30KPSGwBneYfUyMKVzIlM59sPeZOf0cA36cdQCIPOQ3fgOTAKpL3W1+4ltASk+qon7actAc41TXfpCPBOQbKg1/utmCblE6Qn8pkCPK5ch2fzN0rDwfe6x/oMjrhfPM4X////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////8AAAEAAgADAAQABQAGAAcACAAJAP//////////////////CgALAAwADQAOAA8A/////////////////////////////////////////////////////////////////////woACwAMAA0ADgAPAP///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////wAAEAAgADAAQABQAGAAcACAAJAA//////////////////+gALAAwADQAOAA8AD/////////////////////////////////////////////////////////////////////oACwAMAA0ADgAPAA////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////Zm10IGVycm9yAAAAIQ8QAGYAAAD8AAAAMAAAACEPEABmAAAA9QAAABkAAABFT0Ygd2hpbGUgcGFyc2luZyBhIGxpc3RFT0Ygd2hpbGUgcGFyc2luZyBhbiBvYmplY3RFT0Ygd2hpbGUgcGFyc2luZyBhIHN0cmluZ0VPRiB3aGlsZSBwYXJzaW5nIGEgdmFsdWVleHBlY3RlZCBgOmBleHBlY3RlZCBgLGAgb3IgYF1gZXhwZWN0ZWQgYCxgIG9yIGB9YGV4cGVjdGVkIGlkZW50ZXhwZWN0ZWQgdmFsdWVleHBlY3RlZCBgImBpbnZhbGlkIGVzY2FwZWludmFsaWQgbnVtYmVybnVtYmVyIG91dCBvZiByYW5nZWludmFsaWQgdW5pY29kZSBjb2RlIHBvaW50Y29udHJvbCBjaGFyYWN0ZXIgKFx1MDAwMC1cdTAwMUYpIGZvdW5kIHdoaWxlIHBhcnNpbmcgYSBzdHJpbmdrZXkgbXVzdCBiZSBhIHN0cmluZ2ludmFsaWQgdmFsdWU6IGV4cGVjdGVkIGtleSB0byBiZSBhIG51bWJlciBpbiBxdW90ZXNmbG9hdCBrZXkgbXVzdCBiZSBmaW5pdGUgKGdvdCBOYU4gb3IgKy8taW5mKWxvbmUgbGVhZGluZyBzdXJyb2dhdGUgaW4gaGV4IGVzY2FwZXRyYWlsaW5nIGNvbW1hdHJhaWxpbmcgY2hhcmFjdGVyc3VuZXhwZWN0ZWQgZW5kIG9mIGhleCBlc2Nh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';

    __exports["FRONTEND_WASM_B64"] = FRONTEND_WASM_B64;
  };
  __modules["frontend/wasm.js"] = function (__req, __exports) {
    "use strict";
    // Cargador síncrono del frontend WASM (W3): instancia el módulo embebido
    // (base64, offline file://) y expone fwCall(op,args) por JSON sobre memoria
    // lineal. Shell mínimo: sin lógica de negocio (vive en wasm/frontend/src/lib.rs).
    const {FRONTEND_WASM_B64} = __req('frontend/wasm_bytes.js');

    const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const B64_LOOKUP = new Int16Array(128).fill(-1);
    for (let i = 0; i < B64.length; i += 1) B64_LOOKUP[B64.charCodeAt(i)] = i;

    function decodeBase64(str) {
      const clean = str.replace(/=+$/, '');
      const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
      let acc = 0;
      let bits = 0;
      let o = 0;
      for (let i = 0; i < clean.length; i += 1) {
        const v = B64_LOOKUP[clean.charCodeAt(i)];
        if (v < 0) throw new Error('wasm: base64 inválido');
        acc = (acc << 6) | v;
        bits += 6;
        if (bits >= 8) {
          bits -= 8;
          out[o] = (acc >> bits) & 0xff;
          o += 1;
        }
      }
      return out.subarray(0, o);
    }

    const wasmBytes = decodeBase64(FRONTEND_WASM_B64);
    const instance = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {});
    const ex = instance.exports;
    function utf8Encode(str) {
      const out = [];
      for (let i = 0; i < str.length; i += 1) {
        let cp = str.codePointAt(i);
        if (cp > 0xffff) i += 1;
        if (cp < 0x80) out.push(cp);
        else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
        else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      }
      return Uint8Array.from(out);
    }
    function utf8Decode(bytes) {
      let out = '';
      for (let i = 0; i < bytes.length;) {
        const b = bytes[i];
        let cp;
        if (b < 0x80) { cp = b; i += 1; }
        else if (b < 0xe0) { cp = ((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f); i += 2; }
        else if (b < 0xf0) { cp = ((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f); i += 3; }
        else { cp = ((b & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f); i += 4; }
        out += String.fromCodePoint(cp);
      }
      return out;
    }

    function fwCall(op, args = {}) {
      if (typeof op !== 'string' || op.length === 0) {
        throw new Error(`fwCall: op inválida: ${String(op)}`);
      }
      const req = utf8Encode(JSON.stringify({ op, args }));
      const ptr = ex.fw_alloc(req.length);
      new Uint8Array(ex.memory.buffer, ptr, req.length).set(req);
      ex.fw_call(ptr, req.length);
      const outPtr = ex.fw_result_ptr();
      const outLen = ex.fw_result_len();
      const bytes = new Uint8Array(ex.memory.buffer, outPtr, outLen).slice();
      const resp = JSON.parse(utf8Decode(bytes));
      if (!resp.ok) throw new Error(resp.error);
      return resp.value;
    }

    function deepFreeze(value) {
      if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const key of Object.keys(value)) deepFreeze(value[key]);
      }
      return value;
    }

    __exports["fwCall"] = fwCall;
    __exports["deepFreeze"] = deepFreeze;
  };
  __modules["frontend/keymap.js"] = function (__req, __exports) {
    "use strict";
    // Keymap puro (W3): tablas/acciones/validación/conflictos/remap en WASM; aquí
    // solo persistencia inyectable (localStorage) y congelamiento profundo.
    const {fwCall, deepFreeze} = __req('frontend/wasm.js');

    const C = deepFreeze(fwCall('keymap.constants', {}));
    const KEYMAP_VERSION = C.KEYMAP_VERSION;
    const KEYMAP_STORAGE_KEY = C.KEYMAP_STORAGE_KEY;
    const THRUST_KEYS = C.THRUST_KEYS;
    const CAM_KEY_BINDINGS = C.CAM_KEY_BINDINGS;
    const BRAKE_KEYS = C.BRAKE_KEYS;
    const EDGE_KEYS = C.EDGE_KEYS;
    const DEFAULT_KEYMAP = C.DEFAULT_KEYMAP;
    const KEYMAP_ACTIONS = C.KEYMAP_ACTIONS;

    function validateKeymap(map, where = 'keymap') {
      fwCall('keymap.validate', { map, where });
      return map;
    }

    function findConflicts(map) {
      return deepFreeze(fwCall('keymap.conflicts', { map }));
    }

    function serializeKeymap(map) {
      return fwCall('keymap.serialize', { map });
    }

    function parseKeymap(json) {
      return deepFreeze(fwCall('keymap.parse', { json }));
    }

    function remapBinding(map, actionId, code) {
      return deepFreeze(fwCall('keymap.remap', { map, actionId, code }));
    }

    function loadKeymap(storage) {
      if (storage === null || storage === undefined || typeof storage.getItem !== 'function') {
        return DEFAULT_KEYMAP;
      }
      let raw;
      try {
        raw = storage.getItem(KEYMAP_STORAGE_KEY);
      } catch {
        return DEFAULT_KEYMAP;
      }
      if (typeof raw !== 'string' || raw.length === 0) return DEFAULT_KEYMAP;
      try {
        const map = parseKeymap(raw);
        return findConflicts(map).length === 0 ? map : DEFAULT_KEYMAP;
      } catch {
        return DEFAULT_KEYMAP;
      }
    }

    function saveKeymap(storage, map) {
      if (storage === null || storage === undefined || typeof storage.setItem !== 'function') {
        return false;
      }
      validateKeymap(map, 'saveKeymap');
      if (findConflicts(map).length > 0) {
        throw new Error('saveKeymap: keymap con conflictos (resolver antes de persistir)');
      }
      try {
        storage.setItem(KEYMAP_STORAGE_KEY, serializeKeymap(map));
        return true;
      } catch {
        return false;
      }
    }

    __exports["KEYMAP_VERSION"] = KEYMAP_VERSION;
    __exports["KEYMAP_STORAGE_KEY"] = KEYMAP_STORAGE_KEY;
    __exports["THRUST_KEYS"] = THRUST_KEYS;
    __exports["CAM_KEY_BINDINGS"] = CAM_KEY_BINDINGS;
    __exports["BRAKE_KEYS"] = BRAKE_KEYS;
    __exports["EDGE_KEYS"] = EDGE_KEYS;
    __exports["DEFAULT_KEYMAP"] = DEFAULT_KEYMAP;
    __exports["KEYMAP_ACTIONS"] = KEYMAP_ACTIONS;
    __exports["validateKeymap"] = validateKeymap;
    __exports["findConflicts"] = findConflicts;
    __exports["serializeKeymap"] = serializeKeymap;
    __exports["parseKeymap"] = parseKeymap;
    __exports["remapBinding"] = remapBinding;
    __exports["loadKeymap"] = loadKeymap;
    __exports["saveKeymap"] = saveKeymap;
  };
  __modules["frontend/panel.js"] = function (__req, __exports) {
    "use strict";
    // Panel puro (W3): contenidos/modelo/applyParam en WASM; shell mínimo de config.
    const {fwCall, deepFreeze} = __req('frontend/wasm.js');
    const {MASS_PRESETS} = __req('physics/units.js');
    const {QUALITY_PRESETS, KERR_A_STAR_MAX} = __req('physics/config.js');

    const CFG = Object.freeze({
      maxSpin: KERR_A_STAR_MAX,
      masses: Object.freeze(MASS_PRESETS.map((p) => Object.freeze({
        id: p.id, label: p.label, mSolar: p.mSolar, distKpc: p.distKpc,
      }))),
      qualityPresets: Object.freeze(QUALITY_PRESETS.map((p) => Object.freeze({
        id: p.id, label: p.label, steps: p.steps, aa: p.aa,
      }))),
    });

    const C = deepFreeze(fwCall('panel.constants', { cfg: CFG }));
    const PANEL_TABS = C.PANEL_TABS;
    const PANEL_TAB_LABELS = C.PANEL_TAB_LABELS;
    const SPIN_PRESETS = C.SPIN_PRESETS;
    const INSTRUCTIONS = deepFreeze(fwCall('panel.instructions', {}));

    function keyName(code) {
      return fwCall('panel.keyName', { code });
    }

    function buildControlsTable(map) {
      return deepFreeze(fwCall('panel.controls', { map }));
    }

    function buildInstructions() {
      return INSTRUCTIONS;
    }

    function buildParamsPanel(settings) {
      return deepFreeze(fwCall('panel.params', { settings, cfg: CFG }));
    }

    function applyParam(settings, id, value) {
      return deepFreeze(fwCall('panel.applyParam', { settings, id, value, cfg: CFG }));
    }

    __exports["PANEL_TABS"] = PANEL_TABS;
    __exports["PANEL_TAB_LABELS"] = PANEL_TAB_LABELS;
    __exports["SPIN_PRESETS"] = SPIN_PRESETS;
    __exports["keyName"] = keyName;
    __exports["buildControlsTable"] = buildControlsTable;
    __exports["buildInstructions"] = buildInstructions;
    __exports["buildParamsPanel"] = buildParamsPanel;
    __exports["applyParam"] = applyParam;
  };
  __modules["frontend/hud.js"] = function (__req, __exports) {
    "use strict";
    // HUD en pantalla (T4.4): capa de plataforma (DOM); se actualiza SOLO desde telemetry(sim), cero estado propio.
    const {M, RS, FUEL_MAX_KG, HUD_Z_CLAMP, PHOTON_SPHERE, ISCO, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, RENDER_FOCAL, KERR_A_STAR_MAX} = __req('physics/config.js');
    const {projectToScreen} = __req('render/camera.js');
    const {escapeSpeedLocal, circAngMom, localSpeed, gravRedshift} = __req('physics/observables.js');
    const {geomToKm, geomToSeconds, MASS_PRESETS, rsKm, diskTempK, shadowDiamUas, secondsPerGeomUnit} = __req('physics/units.js');
    const {PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED, isKnownPhase} = __req('physics/state.js');
    const {DEFAULT_KEYMAP, remapBinding} = __req('frontend/keymap.js');
    const {PANEL_TABS, PANEL_TAB_LABELS, buildControlsTable, buildInstructions, buildParamsPanel} = __req('frontend/panel.js');
    const {diskOmegaKerr, diskGFactorKerr} = __req('physics/kerr.js');

    // Valida el DTO de telemetry(sim): números finitos + fase conocida; claves derivadas de FIELD_SPECS (B8/T6.3c).
    function assertTelemetry(t) {
      if (t === null || typeof t !== 'object') {
        throw new Error(`hud: telemetry inválida, recibido: ${String(t)}`);
      }
      for (const key of FINITE_KEYS) {
        if (!(typeof t[key] === 'number' && Number.isFinite(t[key]))) {
          throw new Error(`hud: telemetry.${key} no finito: ${String(t[key])}`);
        }
      }
      if (!isKnownPhase(t.phase)) {
        throw new Error(`hud: telemetry.phase desconocida '${String(t.phase)}'`);
      }
    }

    // Formateo de duraciones con unidad SI adaptativa: M = 1 masa solar => ms/µs (en segundos fijos colapsa a 0.000).
    const DURATION_UNITS = Object.freeze([[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']]);
    function formatDuration(geomT) {
      const s = geomToSeconds(geomT, 1);
      if (s === 0) return '0.000 s'; // cero no cae en la notación exponencial
      for (const [scale, suffix] of DURATION_UNITS) {
        if (Math.abs(s) >= scale) return `${(s / scale).toFixed(3)} ${suffix}`;
      }
      return `${s.toExponential(2)} s`;
    }

    // Tabla ÚNICA campo→(clave DTO, formateador) (B8/T6.3c): deriva FIELDS y FINITE_KEYS; añadir un campo exige editar solo esta tabla.
    const clampedZ = (t) => Math.min(t.z_grav, HUD_Z_CLAMP); // clamp único de 1+z
    const FIELD_SPECS = Object.freeze({
      phase: { dto: null, format: (t) => t.phase },
      r: { dto: 'r', format: (t) => `${(t.r / RS).toFixed(3)} rs  (${geomToKm(t.r, 1).toFixed(2)} km)` },
      v: { dto: 'v', format: (t) => `${t.v.toFixed(4)} c` },
      '1+z': { dto: 'z_grav', format: (t) => clampedZ(t).toFixed(4) },
      dilation: { dto: 'dilation', format: (t) => t.dilation.toFixed(4) },
      tidal: { dto: 'tidal', format: (t) => t.tidal.toExponential(2) },
      L: { dto: 'L', format: (t) => `${t.L.toFixed(3)} M` },
      energy: { dto: 'energy', format: (t) => `${t.energy.toFixed(4)}` },
      fuel: { dto: 'fuel', format: (t) => `${t.fuel.toFixed(1)} / ${FUEL_MAX_KG} kg` },
      t_mission: { dto: 'missionTime', format: (t) => formatDuration(t.missionTime) },
      t_proper: { dto: 'properTime', format: (t) => formatDuration(t.properTime) },
      preset: { dto: null, format: null }, // se rellena aparte desde el label
    });
    const FIELDS = Object.freeze(Object.keys(FIELD_SPECS));
    const FINITE_KEYS = Object.freeze(
      Object.values(FIELD_SPECS).filter((s) => s.dto !== null).map((s) => s.dto),
    );

    // Formateo de cada campo (monospace, padEnd); derivado de la tabla única (preset fuera — lo pone el label).
    function formatFields(t) {
      const out = {};
      for (const name of FIELDS) {
        const spec = FIELD_SPECS[name];
        if (spec.format !== null) out[name] = spec.format(t);
      }
      return out;
    }

    // Formateo adaptativo de longitudes (km) y duraciones de display (T15.3).
    const fmtKm = (x) => (x >= 1e6 ? x.toExponential(3) : x.toFixed(3)) + ' km';
    function fmtSeconds(s) {
      if (s >= 1) return `${s.toFixed(3)} s`;
      if (s >= 1e-3) return `${(s / 1e-3).toFixed(3)} ms`;
      return `${(s / 1e-6).toFixed(3)} µs`;
    }
    const fmtUas = (x) => (x >= 0.01 ? x.toFixed(2) : x.toExponential(2)) + ' µas';

    // Bloque de unidades físicas (T15.3, solo display): escala de masa, r_s, GM/c³,
    // T del disco (∝ M^-1/4), diámetro angular de la sombra y marcos de referencia.
    function formatUnitsBlock(m) {
      return [
        '-- unidades físicas (display; interno M=1) --',
        'masa'.padEnd(12) + `${m.label} · d ${m.distKpc} kpc`,
        'r_s'.padEnd(12) + fmtKm(rsKm(m.mSolar)),
        'GM/c³'.padEnd(12) + fmtSeconds(secondsPerGeomUnit(m.mSolar)),
        'T disco'.padEnd(12) + `${diskTempK(m.mSolar).toFixed(1)} K (∝ M^-1/4)`,
        'sombra ∅'.padEnd(12) + fmtUas(shadowDiamUas(m.mSolar, m.distKpc)),
        'marcos'.padEnd(12) + 'coordenado (r,t∞) · local (estático) · observado (g)',
      ];
    }

    // Contenido del panel de física (T5.5): radios de referencia de config.js + r actual contra cada uno y su región.
    function formatPhysics(t, mass) {
      const ref = (label, x) => `${label}`.padEnd(12) + `${(x / RS).toFixed(3)} rs  (${geomToKm(x, 1).toFixed(2)} km)`;
      const ratio = (label, x) => `${label}`.padEnd(12) + `×${(t.r / x).toFixed(2)}`;
      const zone = t.r < RS ? 'dentro del horizonte'
        : t.r < PHOTON_SPHERE ? 'horizonte–fotones'
          : t.r < ISCO ? 'fotones–ISCO' : 'fuera del ISCO';
      // Contexto orbital exacto (T12.3b): ligadura por Ẽ, escape local vs v_loc, L vs L_circ(r).
      const BIND_EPS = 1e-12; // tolerancia numérica del caso marginal Ẽ = 1 (medida cero)
      const bind = t.energy < 1 - BIND_EPS ? 'ligada (Ẽ<1)'
        : t.energy > 1 + BIND_EPS ? 'NO ligada (Ẽ>1)' : 'marginal (Ẽ=1)';
      let escLine;
      if (t.r > RS) {
        const f = 1 - RS / t.r;
        const vloc = t.energy * t.energy > f ? localSpeed(t.energy, t.r, M) : null;
        escLine = 'v_esc'.padEnd(12) + `${escapeSpeedLocal(t.r, M).toFixed(4)} c`
          + (vloc === null ? '' : `  · v_loc ${vloc.toFixed(4)} c`);
      } else {
        escLine = 'v_esc'.padEnd(12) + '≥ 1 c (horizonte: sin escape)';
      }
      const lc = t.r > 3 * M ? circAngMom(t.r, M) : null;
      const lcLine = 'L / L_circ'.padEnd(12) + `${t.L.toFixed(3)} M`
        + (lc === null ? ' / — (r ≤ 3M: sin circulares)'
          : ` / ${lc.toFixed(3)} M (×${(t.L / lc).toFixed(2)})`);
      return [
        ref('horizonte', RS),
        ref('fotones', PHOTON_SPHERE),
        ref('ISCO', ISCO),
        ref('r actual', t.r),
        ratio('×horizonte', RS),
        ratio('×fotones', PHOTON_SPHERE),
        ratio('×ISCO', ISCO),
        'zona'.padEnd(12) + zone,
        'Ẽ'.padEnd(12) + `${t.energy.toFixed(4)}  ${bind}`,
        escLine,
        lcLine,
        ...(mass === null || mass === undefined ? [] : formatUnitsBlock(mass)),
      ].join('\n');
    }

    // Contenido del panel al puntero (T15.6c2): observables en el cruce del rayo recto
    // del puntero con el plano del disco; la aprox. sin lensar va etiquetada.
    function formatPointerProbe(d) {
      return [
        '-- medición al puntero (aprox. sin lensar) --',
        'r'.padEnd(10) + `${(d.r / M).toFixed(3)} M  (${geomToKm(d.r, 1).toFixed(2)} km)`,
        'b'.padEnd(10) + `${d.b.toFixed(3)} M`,
        'T_local'.padEnd(10) + `${d.tLocal.toFixed(0)} K`,
        'g / T_obs'.padEnd(10) + `${d.g.toFixed(4)}  ·  ${d.tObs.toFixed(0)} K`,
        '1+z'.padEnd(10) + d.z1p.toFixed(4),
        'v_orb'.padEnd(10) + `${d.vOrb.toFixed(4)} c`,
        'P∞'.padEnd(10) + formatDuration(d.periodGeom),
      ].join('\n');
    }

    // Estado de zona pedagógico (T12.1/C3): nivel 0 estable / 1 bajo ISCO / 2 esfera de fotones o
    // dentro; homogéneo con las zonas de formatPhysics (fronteras exactas r = RS/3M/6M).
    function dangerInfo(t) {
      if (t.r < PHOTON_SPHERE) {
        return Object.freeze({ level: 2, zone: 'dentro de la esfera de fotones', note: 'sin órbitas circulares — región de captura' });
      }
      if (t.r < ISCO) {
        return Object.freeze({ level: 1, zone: 'entre fotones e ISCO', note: 'órbitas circulares inestables' });
      }
      return Object.freeze({ level: 0, zone: 'fuera del ISCO', note: 'órbitas circulares estables' });
    }

    const DANGER_COLORS = Object.freeze(['#79d98c', '#ffb454', '#ff5454']); // verde / ámbar / rojo por nivel

    // Círculos de referencia del laboratorio (T15.6a): radios exactos de Schwarzschild
    // desde config.js; el disco share el borde ISCO (rIn) — se etiqueta una sola vez.
    const OVERLAY_CIRCLES = Object.freeze([
      Object.freeze({ name: 'r_s', r: RS, color: '#ff6666' }),
      Object.freeze({ name: 'esfera de fotones 3M', r: PHOTON_SPHERE, color: '#ffcc66' }),
      Object.freeze({ name: 'ISCO 6M / disco interior', r: ISCO, color: '#66ccff' }),
      Object.freeze({ name: 'disco exterior 24M', r: DISK_OUTER_R, color: '#4488aa' }),
    ]);

    // Proyección de un círculo ecuatorial mundo (radio r, plano z=0) a polilíneas de
    // pantalla en [0,1]²: solo tramos delante de la cámara. La región visible es la
    // intersección de un semiespacio con el círculo (a lo sumo un arco contiguo); el
    // cortado del bucle maneja la costura del muestreo y bordes numéricos (T15.6a).
    // Puro: sin DOM.
    function projectCircle(camPos, basis, focal, aspect, r, samples = 128) {
      if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
        throw new Error(`hud: projectCircle r debe finito > 0, recibido: ${String(r)}`);
      }
      if (!Number.isInteger(samples) || samples < 8) {
        throw new Error(`hud: projectCircle samples debe entero >= 8, recibido: ${String(samples)}`);
      }
      const polylines = [];
      let current = [];
      for (let i = 0; i <= samples; i += 1) {
        const th = (i / samples) * 2 * Math.PI;
        const p = projectToScreen(
          [r * Math.cos(th), r * Math.sin(th), 0], camPos, basis, focal, aspect,
        );
        if (p.front) current.push([p.u, p.v]);
        else if (current.length > 1) { polylines.push(current); current = []; }
        else current = [];
      }
      if (current.length > 1) polylines.push(current);
      return polylines;
    }

    // Barra de escala (T15.6a): cuerda mundo 2·r_s a lo largo de x a través del centro
    // del BH; null si algún extremo queda detrás de la cámara. Etiqueta en unidades M.
    function scaleBarData(camPos, basis, focal, aspect) {
      const p1 = projectToScreen([RS, 0, 0], camPos, basis, focal, aspect);
      const p2 = projectToScreen([-RS, 0, 0], camPos, basis, focal, aspect);
      if (!p1.front || !p2.front) return null;
      return Object.freeze({
        u1: p1.u, v1: p1.v, u2: p2.u, v2: p2.v,
        label: `2 r_s = ${(2 * RS / M).toFixed(0)} M`,
      });
    }

    // T15.6c2: valor de la forma del perfil NT en el pico (espejo de diskEmit en shaders.js):
    // shape((49/36)·rIn) = (36/49)³ · (1/7).
    const DISK_SHAPE_PEAK = (36 / 49) ** 3 * (1 / 7);

    // Medición al puntero (T15.6c2): rayo rectilíneo píxel→mundo (aprox. sin lensar —
    // no integra geodésicas) y cruce con el plano del disco z=0. Si el cruce cae en la
    // anilla [DISK_INNER_R, DISK_OUTER_R] devuelve observables (espejo de diskEmit con
    // velocidad del rayo recto); si no, null. spin (T21.1b, opcional, default 0):
    // spin=0 ⇒ Schwarzschild exacto (bit-idéntico); spin>0 ⇒ g y P∞ espejo Kerr
    // (kerr.js); vOrb/z1p quedan como estimación Schwarzschild de observador estático
    // (límite documentado). px/py en px CSS; w/h el viewport (el NDC coincide con la
    // proporción del shader). Puro: sin DOM.
    function pointerProbe(camPos, basis, px, py, w, h, spin = 0) {
      if (!Array.isArray(basis) || basis.length !== 9
          || !basis.every((n) => typeof n === 'number' && Number.isFinite(n))) {
        throw new Error('hud: pointerProbe basis inválida (mat3 de 9 finitos)');
      }
      if (!Array.isArray(camPos) || camPos.length !== 3
          || !camPos.every((n) => typeof n === 'number' && Number.isFinite(n))) {
        throw new Error(`hud: pointerProbe camPos inválida: ${String(camPos)}`);
      }
      if (![px, py, w, h].every((v) => typeof v === 'number' && Number.isFinite(v)) || !(w > 0 && h > 0)) {
        throw new Error(`hud: pointerProbe px/py/w/h inválidos: ${String(px)}, ${String(py)}, ${String(w)}, ${String(h)}`);
      }
      if (!Number.isFinite(spin) || spin < 0 || spin > KERR_A_STAR_MAX) {
        throw new Error(`hud: pointerProbe spin inválido: ${String(spin)}`);
      }
      // NDC como fsMain (y bottom-up); dir = basis·(ndc, focal), base column-major right|up|fwd.
      const aspect = w / h;
      const nx = ((px / w) * 2 - 1) * aspect;
      const ny = 1 - (py / h) * 2;
      let dx = basis[0] * nx + basis[3] * ny + basis[6] * RENDER_FOCAL;
      let dy = basis[1] * nx + basis[4] * ny + basis[7] * RENDER_FOCAL;
      let dz = basis[2] * nx + basis[5] * ny + basis[8] * RENDER_FOCAL;
      const dn = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (!(dn > 0)) return null; // rayo degenerado
      dx /= dn; dy /= dn; dz /= dn;
      if (Math.abs(dz) < 1e-12) return null; // rayo paralelo al plano
      const t = -camPos[2] / dz;
      if (!(t > 0)) return null; // cruce detrás de la cámara
      const x = camPos[0] + t * dx;
      const y = camPos[1] + t * dy; // z = 0 por construcción
      const r = Math.hypot(x, y);
      if (!(r >= DISK_INNER_R && r <= DISK_OUTER_R)) return null; // fuera de la anilla del disco
      // Espejo de diskEmit (shaders.js): b (parámetro de impacto), g (Doppler+gravitatorio), T(r).
      const hz = x * dy - y * dx; // (p × v̂)_z
      let b, om, g;
      if (spin > 0) {
        // Rama Kerr (espejo de diskEmit uSpin>0): b = −hz (E=1 exacto, cv.z = −L_fotón en
        // rayo inward — T20.4a), Ω y g de kerr.js. vOrb/z1p quedan como estimación
        // Schwarzschild de observador estático (límite documentado, no Kerr).
        b = -hz;
        om = diskOmegaKerr(r, spin, M);
        g = diskGFactorKerr(r, spin, M, b);
      } else {
        const f = 1 - RS / r;
        const vr = (dx * x + dy * y) / r; // v̂·r̂, con r̂ = p/r
        const vt = hz / r;
        const E2 = Math.max(vr * vr + f * vt * vt, 1e-12);
        b = -hz / Math.sqrt(E2);
        om = Math.sqrt(M / (r * r * r)); // Ω kepleriana (exacta en Schwarzschild)
        g = Math.sqrt(Math.max(1 - 3 * M / r, 0)) / Math.max(1 - om * b, 0.2);
      }
      const shape = (DISK_INNER_R / r) ** 3 * (1 - Math.sqrt(DISK_INNER_R / r));
      const tLocal = DISK_T_PEAK * (shape / DISK_SHAPE_PEAK) ** 0.25;
      return Object.freeze({
        x, y, r, b, g,
        tLocal,
        tObs: g * tLocal,
        vOrb: Math.sqrt(M / (r - 2 * M)), // velocidad orbital local (observador estático)
        periodGeom: spin > 0 ? 2 * Math.PI / om : 2 * Math.PI * Math.sqrt((r * r * r) / M), // P∞ = 2π/Ω
        z1p: 1 + gravRedshift(r, M), // 1 + corrimiento gravitatorio
      });
    }

    function makeEl(doc, tag) {
      // Elemento real del DOM: style/children los aporta el navegador (getter-only en Element — asignarlos lanza TypeError).
      return doc.createElement(tag);
    }

    // Namespace SVG (T15.6a): los hijos de <svg> exigen createElementNS en el DOM real;
    // el fallback a createElement cubre stubs mínimos de test (no renderizan, solo attrs).
    const SVG_NS = 'http://www.w3.org/2000/svg';
    function makeSvgEl(doc, tag) {
      return typeof doc.createElementNS === 'function' ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
    }

    // Crea el HUD y lo monta en document.body. Devuelve { root, update(t) }.
    function createHud(doc) {
      if (doc === null || typeof doc !== 'object' || typeof doc.createElement !== 'function'
          || doc.body === null || typeof doc.body !== 'object') {
        throw new Error('createHud: documento inválido (use document del navegador)');
      }

      const root = makeEl(doc, 'div');
      root.setAttribute('id', 'hud');
      Object.assign(root.style, {
        position: 'fixed', left: '0', top: '0', width: '100%', height: '100%',
        pointerEvents: 'none', zIndex: '10', fontFamily: 'monospace',
        color: '#cfd8ff', fontSize: '14px', textShadow: '0 0 4px #000',
      });

      // Panel de telemetría: arriba-izquierda, una línea por campo.
      const panel = makeEl(doc, 'div');
      Object.assign(panel.style, { position: 'absolute', left: '12px', top: '10px', whiteSpace: 'pre' });
      const fieldEls = {};
      for (const name of FIELDS) {
        const line = makeEl(doc, 'div');
        line.setAttribute('data-hud-field', name);
        line.textContent = `${name}`.padEnd(9) + '—';
        panel.appendChild(line);
        fieldEls[name] = line;
      }
      root.appendChild(panel);

      // Panel de física (T5.5, toggle F): arriba-derecha (sin solapar); oculto por defecto.
      const physPanel = makeEl(doc, 'div');
      physPanel.setAttribute('data-hud-phys', 'panel');
      Object.assign(physPanel.style, {
        position: 'absolute', right: '12px', top: '10px', whiteSpace: 'pre', display: 'none',
      });
      root.appendChild(physPanel);

      // Badge de zona pedagógico (T12.1/C3): centrado-arriba, color por nivel; solo en fase flying.
      const dangerEl = makeEl(doc, 'div');
      dangerEl.setAttribute('data-hud-danger', 'badge');
      Object.assign(dangerEl.style, {
        position: 'absolute', left: '50%', top: '10px', transform: 'translateX(-50%)',
        whiteSpace: 'pre', textAlign: 'center', display: 'none',
      });
      root.appendChild(dangerEl);

      // Marcador de nave (T12.2b/C2): silueta clip-path proyectada a pantalla; solo en
      // flying y delante de la cámara (DOM puro: no entra en la captura canvas del gate).
      const shipEl = makeEl(doc, 'div');
      shipEl.setAttribute('data-hud-ship', 'marker');
      Object.assign(shipEl.style, {
        position: 'absolute', width: '22px', height: '14px', display: 'none',
        clipPath: 'polygon(0% 20%, 55% 20%, 100% 50%, 55% 80%, 0% 80%, 15% 50%)',
        background: '#9fb4d8',
      });
      root.appendChild(shipEl);

      // Selector de masa (T15.3, solo display): click cicla presets; el estado
      // físico no cambia (contrato interno M=1). pointerEvents auto sobre root none.
      const massEl = makeEl(doc, 'div');
      massEl.setAttribute('data-hud-mass', 'selector');
      Object.assign(massEl.style, {
        position: 'absolute', left: '12px', bottom: '10px', pointerEvents: 'auto',
        cursor: 'pointer', padding: '4px 8px', border: '1px solid #3a4668',
        background: 'rgba(0, 0, 0, 0.55)', whiteSpace: 'pre',
      });
      let massIdx = 0;
      const renderMass = () => {
        const p = MASS_PRESETS[massIdx];
        massEl.textContent = `masa: ${p.label} · d ${p.distKpc} kpc — click cicla`;
      };
      massEl.onclick = () => {
        massIdx = (massIdx + 1) % MASS_PRESETS.length;
        renderMass();
      };
      // Selector programático (T22.6b): lo usa el panel (vía main.js) para
      // sincronizar la masa de display con un preset; id desconocido => false.
      const setMassPresetById = (id) => {
        const idx = MASS_PRESETS.findIndex((p) => p.id === id);
        if (idx < 0) return false;
        massIdx = idx;
        renderMass();
        return true;
      };
      renderMass();
      root.appendChild(massEl);

      // Capa de overlays geométricos (T15.6a): SVG con los círculos proyectados + barra
      // de escala; leyenda de colores abajo-derecha. Datos ya en px desde main.js;
      // updateOverlays(null) oculta. Elementos fijos: se actualizan atributos, no se recrean.
      const overlaySvg = makeSvgEl(doc, 'svg');
      overlaySvg.setAttribute('data-hud-overlay', 'svg');
      Object.assign(overlaySvg.style, {
        position: 'absolute', left: '0', top: '0', width: '100%', height: '100%',
        pointerEvents: 'none', display: 'none',
      });
      const circlePaths = OVERLAY_CIRCLES.map((c) => {
        const path = makeSvgEl(doc, 'path');
        path.setAttribute('stroke', c.color);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke-width', '1.5');
        path.setAttribute('opacity', '0.9');
        overlaySvg.appendChild(path);
        return path;
      });
      const barLine = makeSvgEl(doc, 'line');
      barLine.setAttribute('stroke', '#cfd8ff');
      barLine.setAttribute('stroke-width', '2');
      overlaySvg.appendChild(barLine);
      const barLabel = makeSvgEl(doc, 'text');
      barLabel.setAttribute('fill', '#cfd8ff');
      barLabel.setAttribute('font-size', '13');
      barLabel.setAttribute('text-anchor', 'middle');
      overlaySvg.appendChild(barLabel);
      root.appendChild(overlaySvg);

      const legend = makeEl(doc, 'div');
      legend.setAttribute('data-hud-overlay', 'legend');
      Object.assign(legend.style, {
        position: 'absolute', right: '12px', bottom: '10px', whiteSpace: 'pre',
        textAlign: 'right', display: 'none',
      });
      for (const c of OVERLAY_CIRCLES) {
        const line = makeEl(doc, 'div');
        const dash = makeEl(doc, 'span');
        dash.textContent = '━━ ';
        Object.assign(dash.style, { color: c.color });
        const name = makeEl(doc, 'span');
        name.textContent = c.name;
        line.appendChild(dash);
        line.appendChild(name);
        legend.appendChild(line);
      }
      root.appendChild(legend);

      // Panel al puntero (T15.6c2): sigue al puntero (voltea cerca de los bordes para
      // no salir de pantalla); solo visible en flying con cruce en la anilla del disco.
      const probeEl = makeEl(doc, 'div');
      probeEl.setAttribute('data-hud-pointer', 'panel');
      Object.assign(probeEl.style, {
        position: 'absolute', whiteSpace: 'pre', display: 'none',
        padding: '4px 8px', border: '1px solid #3a4668', background: 'rgba(0, 0, 0, 0.55)',
      });
      root.appendChild(probeEl);

      // Overlay de pantallas: centrado, tamaño acotado (sin solapar el panel).
      const screen = makeEl(doc, 'div');
      Object.assign(screen.style, {
        position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
        maxWidth: '70vw', padding: '18px 26px', textAlign: 'center',
        border: '1px solid #3a4668', background: 'rgba(0, 0, 0, 0.55)',
        whiteSpace: 'pre', display: 'none',
      });
      const screenTitle = makeEl(doc, 'div');
      screenTitle.setAttribute('data-hud-screen', 'title');
      Object.assign(screenTitle.style, { fontSize: '22px', marginBottom: '10px' });
      const screenBody = makeEl(doc, 'div');
      screenBody.setAttribute('data-hud-screen', 'body');
      screen.appendChild(screenTitle);
      screen.appendChild(screenBody);
      root.appendChild(screen);

      doc.body.appendChild(root);

      // Contenido estático por fase (boot/captured); flying oculta el overlay.
      const screens = {
        [PHASE_BOOT]: {
          title: 'ALONE',
          body: 'agujero negro Schwarzschild — simulación navegable\n\nPULSE ENTER — iniciar\nWASD/Space/X propulsores (firmados) · flechas/ratón rotación · Shift freno · C cámara · P pausa\nO overlays · L cielo lensado/rectilíneo · G gravedad GR/newtoniana · E export\nCLICK = capturar ratón · Esc = soltar',
        },
        [PHASE_CAPTURED]: {
          title: 'NAVE CAPTURADA',
          body: 'el horizonte no permite escapar',
        },
      };

      // Actualización: SOLO desde el DTO de telemetry(sim); label de preset (T5.1b) y physics (T5.5) con fail-fast.
      function update(t, label = null, physics = false, ship = null) {
        assertTelemetry(t);
        if (label !== null && label !== undefined
            && (typeof label !== 'string' || label.length === 0)) {
          throw new Error(`hud: label debe ser string no vacío o null, recibido: ${String(label)}`);
        }
        if (typeof physics !== 'boolean') {
          throw new Error(`hud: physics debe ser booleano, recibido: ${String(physics)}`);
        }
        if (ship !== null && ship !== undefined) {
          if (typeof ship !== 'object' || typeof ship.front !== 'boolean'
              || !Number.isFinite(ship.u) || !Number.isFinite(ship.v)
              || !Number.isFinite(ship.angleRad)
              || !(typeof ship.thrust === 'number' && Number.isFinite(ship.thrust)
                && ship.thrust >= 0 && ship.thrust <= 1)) {
            throw new Error(`hud: ship inválido (use projectToScreen), recibido: ${String(ship)}`);
          }
        }
        const fmt = formatFields(t);
        for (const name of FIELDS) {
          if (name === 'preset') continue; // se rellena aparte (no viene del DTO)
          fieldEls[name].textContent = `${name}`.padEnd(9) + fmt[name];
        }
        fieldEls.preset.textContent = 'preset'.padEnd(9) + (label ?? '—');
        // Panel de física (T5.5): visible solo con physics=true; contenido desde el DTO + config.js (formatPhysics).
        physPanel.style.display = physics ? 'block' : 'none';
        if (physics) physPanel.textContent = formatPhysics(t, MASS_PRESETS[massIdx]);
        // Badge de zona (T12.1/C3): visible solo en flying; color + nota pedagógica por nivel.
        const danger = dangerInfo(t);
        if (t.phase === PHASE_FLYING) {
          dangerEl.style.display = 'block';
          dangerEl.style.color = DANGER_COLORS[danger.level];
          dangerEl.textContent = `▲ ZONA: ${danger.zone} — ${danger.note}`;
        } else {
          dangerEl.style.display = 'none';
        }
        // Marcador de nave (T12.2b): posición/rotación proyectadas + brillo de motor por thrust.
        const showShip = ship !== null && ship !== undefined && ship.front && t.phase === PHASE_FLYING;
        if (showShip) {
          shipEl.style.display = 'block';
          shipEl.style.left = `${(ship.u * 100).toFixed(3)}%`;
          shipEl.style.top = `${(ship.v * 100).toFixed(3)}%`;
          shipEl.style.transform = `translate(-50%, -50%) rotate(${ship.angleRad.toFixed(4)}rad)`;
          shipEl.style.background = ship.thrust > 0
            ? 'linear-gradient(90deg, #ff8c42 0%, #9fb4d8 45%)'
            : '#9fb4d8';
        } else {
          shipEl.style.display = 'none';
        }
        if (t.phase === PHASE_FLYING) {
          screen.style.display = 'none';
          return;
        }
        const cfg = screens[t.phase];
        screenTitle.textContent = cfg.title;
        if (t.phase === PHASE_CAPTURED) {
          // Last message (T5.3c): estadísticas finales con el mismo formateo del panel (1+z clampeado vía clampedZ).
          screenBody.textContent = `${cfg.body}\n\nr ${(t.r / RS).toFixed(3)} rs · v ${t.v.toFixed(4)} c\n`
            + `1+z ${clampedZ(t).toFixed(4)} · tidal ${fmt.tidal}\n`
            + `misión ${fmt.t_mission} · propio ${fmt.t_proper} · combustible ${fmt.fuel}`;
        } else {
          screenBody.textContent = cfg.body;
        }
        screen.style.display = 'block';
      }

      // Dibuja los overlays (T15.6a): data = { w, h, circles: [ [ [x,y], ... ], ... ],
      // bar: { x1, y1, x2, y2, label } | null }, todo en px de canvas; null oculta.
      function updateOverlays(data) {
        if (data === null || data === undefined) {
          overlaySvg.style.display = 'none';
          legend.style.display = 'none';
          return;
        }
        if (data === null || typeof data !== 'object'
            || !(Number.isFinite(data.w) && data.w > 0)
            || !(Number.isFinite(data.h) && data.h > 0)
            || !Array.isArray(data.circles) || data.circles.length !== OVERLAY_CIRCLES.length) {
          throw new Error(`hud: overlays inválidos, recibido: ${String(data)}`);
        }
        overlaySvg.setAttribute('width', String(data.w));
        overlaySvg.setAttribute('height', String(data.h));
        // viewBox en px del backing store + CSS 100%: las unidades de usuario coinciden
        // con los px del canvas a cualquier dpr; 'none' estira si el aspect difiere.
        overlaySvg.setAttribute('viewBox', `0 0 ${data.w} ${data.h}`);
        overlaySvg.setAttribute('preserveAspectRatio', 'none');
        for (let i = 0; i < OVERLAY_CIRCLES.length; i += 1) {
          const segs = data.circles[i];
          if (!Array.isArray(segs)) {
            throw new Error(`hud: overlays.circles[${i}] debe ser lista de polilíneas`);
          }
          let d = '';
          for (const seg of segs) {
            if (!Array.isArray(seg) || seg.length < 2) {
              throw new Error(`hud: polilínea inválida en circles[${i}]: ${String(seg)}`);
            }
            for (let j = 0; j < seg.length; j += 1) {
              const pt = seg[j];
              if (!Array.isArray(pt) || pt.length !== 2
                  || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) {
                throw new Error(`hud: punto inválido en circles[${i}]: ${String(pt)}`);
              }
              d += `${j === 0 ? 'M' : 'L'}${pt[0].toFixed(2)},${pt[1].toFixed(2)}`;
            }
          }
          circlePaths[i].setAttribute('d', d);
        }
        const bar = data.bar;
        if (bar !== null && bar !== undefined) {
          if (typeof bar !== 'object' || typeof bar.label !== 'string'
              || ![bar.x1, bar.y1, bar.x2, bar.y2].every((n) => Number.isFinite(n))) {
            throw new Error(`hud: barra de escala inválida: ${String(bar)}`);
          }
          barLine.setAttribute('x1', bar.x1.toFixed(2));
          barLine.setAttribute('y1', bar.y1.toFixed(2));
          barLine.setAttribute('x2', bar.x2.toFixed(2));
          barLine.setAttribute('y2', bar.y2.toFixed(2));
          barLabel.setAttribute('x', ((bar.x1 + bar.x2) / 2).toFixed(2));
          barLabel.setAttribute('y', (Math.min(bar.y1, bar.y2) - 8).toFixed(2));
          barLabel.textContent = bar.label;
          barLine.style.display = 'block';
          barLabel.style.display = 'block';
        } else {
          barLine.style.display = 'none';
          barLabel.style.display = 'none';
        }
        overlaySvg.style.display = 'block';
        legend.style.display = 'block';
      }

      // Panel al puntero (T15.6c2): data = { probe, u, v } | null; u/v son fracciones del
      // viewport (posición del puntero). null oculta; voltea a arriba-izquierda cerca de bordes.
      function updatePointerProbe(data) {
        if (data === null || data === undefined) {
          probeEl.style.display = 'none';
          return;
        }
        if (typeof data !== 'object'
            || !(Number.isFinite(data.u) && data.u >= 0 && data.u <= 1)
            || !(Number.isFinite(data.v) && data.v >= 0 && data.v <= 1)) {
          throw new Error(`hud: pointer probe inválida, recibido: ${String(data)}`);
        }
        const p = data.probe;
        if (typeof p !== 'object' || p === null
            || !['r', 'b', 'g', 'tLocal', 'tObs', 'vOrb', 'periodGeom', 'z1p']
                .every((k) => typeof p[k] === 'number' && Number.isFinite(p[k]))) {
          throw new Error(`hud: pointer probe.probe inválida: ${String(p)}`);
        }
        probeEl.textContent = formatPointerProbe(p);
        probeEl.style.left = `${(data.u * 100).toFixed(2)}%`;
        probeEl.style.top = `${(data.v * 100).toFixed(2)}%`;
        probeEl.style.transform = `translate(${data.u > 0.62 ? 'calc(-100% - 14px)' : '14px'}, `
          + `${data.v > 0.72 ? 'calc(-100% - 14px)' : '14px'})`;
        probeEl.style.display = 'block';
      }

      return Object.freeze({ root, update, updateOverlays, updatePointerProbe, setMassPresetById });
    }

    // ---------------------------------------------------------------------------
    // Panel de control (T22.4b): overlay DOM offline. El contenido/mismo es puro
    // (panel.js: pestañas, tabla de controles desde el keymap activo, instrucciones
    // ES); aquí sólo se construye el DOM y se gestiona abrir/cerrar. El flanco
    // panelToggle lo consume el loop (main.js); Esc cierra vía el listener único
    // de keydown de main.js. Cerrado no toca el canvas (gates bit-idénticos).
    // ---------------------------------------------------------------------------
    function createPanel(doc, map = DEFAULT_KEYMAP, hooks = {}) {
      if (doc === null || typeof doc !== 'object' || typeof doc.createElement !== 'function'
          || doc.body === null || typeof doc.body !== 'object') {
        throw new Error('createPanel: documento inválido (use document del navegador)');
      }
      if (hooks === null || typeof hooks !== 'object') {
        throw new Error('createPanel: hooks debe ser un objeto { onRebind, onReset, getSettings, onParam }');
      }
      for (const name of ['onRebind', 'onReset', 'getSettings', 'onParam']) {
        if (hooks[name] !== undefined && typeof hooks[name] !== 'function') {
          throw new Error(`createPanel: hooks.${name} debe ser función`);
        }
      }
      const rows = buildControlsTable(map); // valida el mapa (fail-fast)
      // Editor (T22.5): el mapa activo puede reasignarse en vivo; los hooks avisan
      // al cableador (main.js: swap de input.map + persistencia).
      let currentMap = map;
      let capturingId = null;
      const rowEls = {};
      const rowLabels = {};
      for (const row of rows) rowLabels[row.id] = row.label;

      const root = makeEl(doc, 'div');
      root.setAttribute('id', 'control-panel');
      root.setAttribute('data-panel', '0');
      root.setAttribute('tabindex', '-1');
      Object.assign(root.style, {
        position: 'fixed', left: '0', top: '0', width: '100%', height: '100%',
        display: 'none', zIndex: '20', pointerEvents: 'auto',
        fontFamily: 'monospace', fontSize: '13px', color: '#cfd8ff',
        background: 'rgba(2,4,10,0.66)',
      });
      const box = makeEl(doc, 'div');
      box.setAttribute('data-panel-box', '1');
      Object.assign(box.style, {
        position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
        width: 'min(720px, 92vw)', maxHeight: '84vh', overflowY: 'auto',
        background: '#0a0e1a', border: '1px solid #2a3550', borderRadius: '8px',
        padding: '14px 16px', boxSizing: 'border-box',
      });
      root.appendChild(box);

      // Cabecera: título + botón de cierre (×).
      const header = makeEl(doc, 'div');
      Object.assign(header.style, {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: '10px',
      });
      const title = makeEl(doc, 'div');
      title.setAttribute('data-panel-title', '1');
      title.textContent = 'Panel de control';
      const closeBtn = makeEl(doc, 'button');
      closeBtn.setAttribute('data-panel-close', '1');
      closeBtn.setAttribute('aria-label', 'Cerrar panel');
      closeBtn.textContent = '×';
      Object.assign(closeBtn.style, {
        background: 'none', border: 'none', color: '#cfd8ff', fontSize: '18px',
        cursor: 'pointer', lineHeight: '1',
      });
      closeBtn.addEventListener('click', () => close());
      header.appendChild(title);
      header.appendChild(closeBtn);
      box.appendChild(header);

      // Barra de pestañas + un panel por pestaña (se crean juntas; display las
      // conmuta). Orden = PANEL_TABS (determinista).
      const tabs = makeEl(doc, 'div');
      tabs.setAttribute('data-panel-tabs', '1');
      Object.assign(tabs.style, { display: 'flex', gap: '6px', marginBottom: '10px' });
      const tabEls = {};
      const panes = {};
      for (const tab of PANEL_TABS) {
        const b = makeEl(doc, 'button');
        b.setAttribute('data-panel-tab', tab);
        b.textContent = PANEL_TAB_LABELS[tab];
        Object.assign(b.style, {
          background: 'none', border: '1px solid #2a3550', borderRadius: '4px',
          color: '#cfd8ff', padding: '4px 10px', cursor: 'pointer',
          fontFamily: 'inherit', fontSize: 'inherit',
        });
        b.addEventListener('click', () => showTab(tab));
        tabs.appendChild(b);
        tabEls[tab] = b;
        const pane = makeEl(doc, 'div');
        pane.setAttribute('data-panel-pane', tab);
        pane.style.display = 'none';
        panes[tab] = pane;
      }
      box.appendChild(tabs);
      for (const tab of PANEL_TABS) box.appendChild(panes[tab]);

      // Pestaña Controles: línea de estado (captura/conflictos), una fila por
      // acción del keymap activo (clicable => captura de tecla, T22.5) y botón de
      // restablecer defaults.
      const statusEl = makeEl(doc, 'div');
      statusEl.setAttribute('data-panel-status', '1');
      statusEl.textContent = '';
      Object.assign(statusEl.style, { minHeight: '1.2em', marginBottom: '6px', color: '#ffd28a' });
      panes.controles.appendChild(statusEl);
      for (const row of rows) {
        const line = makeEl(doc, 'div');
        line.setAttribute('data-panel-row', row.id);
        line.textContent = `${row.label}: ${row.keys}`;
        Object.assign(line.style, { whiteSpace: 'pre', padding: '1px 0', cursor: 'pointer' });
        line.addEventListener('click', () => startCapture(row.id));
        panes.controles.appendChild(line);
        rowEls[row.id] = line;
      }
      const resetBtn = makeEl(doc, 'button');
      resetBtn.setAttribute('data-panel-reset', '1');
      resetBtn.textContent = 'Restablecer defaults';
      Object.assign(resetBtn.style, {
        marginTop: '10px', background: 'none', border: '1px solid #2a3550',
        borderRadius: '4px', color: '#cfd8ff', padding: '4px 10px', cursor: 'pointer',
        fontFamily: 'inherit', fontSize: 'inherit',
      });
      resetBtn.addEventListener('click', () => {
        currentMap = DEFAULT_KEYMAP;
        refreshControls();
        cancelCapture();
        if (typeof hooks.onReset === 'function') hooks.onReset();
      });
      panes.controles.appendChild(resetBtn);
      // Pestaña Instrucciones: secciones de panel.js (título + cuerpo).
      for (const sec of buildInstructions()) {
        const h = makeEl(doc, 'div');
        h.setAttribute('data-panel-section', sec.id);
        h.textContent = sec.title;
        Object.assign(h.style, { fontWeight: 'bold', marginTop: '8px' });
        const p = makeEl(doc, 'div');
        p.textContent = sec.body;
        panes.instrucciones.appendChild(h);
        panes.instrucciones.appendChild(p);
      }
      // Pestaña Parámetros (T22.6b): controles en vivo cuando el cableador aporta
      // getSettings (modelo/spin/masa/calidad; los clicks emiten onParam(id, valor)
      // y el cableador aplica vía applyParam de panel.js). Sin getSettings =>
      // snapshot estático de lectura (compat T22.4b/T22.5).
      const params = makeEl(doc, 'div');
      params.setAttribute('data-panel-params', '1');
      panes.parametros.appendChild(params);
      const paramBtns = { models: {}, masses: {}, qualities: {}, spinPresets: {} };
      let spinSlider = null;
      let paramsSnapshotEl = null;
      let paramsSpinValEl = null;
      const paramButton = (label, onClick) => {
        const b = makeEl(doc, 'button');
        b.textContent = label;
        Object.assign(b.style, {
          background: 'none', border: '1px solid #2a3550', borderRadius: '4px',
          color: '#cfd8ff', padding: '3px 8px', margin: '2px 4px 2px 0',
          cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit',
        });
        b.addEventListener('click', onClick);
        return b;
      };
      const emitParam = (id, value) => {
        if (typeof hooks.onParam === 'function') hooks.onParam(id, value);
      };
      // Construcción única (T22.6b): el conjunto de controles es estático (fuentes
      // puras); sólo los valores/marcas activas cambian => refreshParams.
      const buildParams = () => {
        const desc = buildParamsPanel(hooks.getSettings()); // valida settings (fail-fast)
        paramsSnapshotEl = makeEl(doc, 'div');
        paramsSnapshotEl.setAttribute('data-panel-params-snapshot', '1');
        Object.assign(paramsSnapshotEl.style, { whiteSpace: 'pre', marginBottom: '8px', color: '#ffd28a' });
        params.appendChild(paramsSnapshotEl);
        // Modelo: un botón por BH_MODELS.
        const modelRow = makeEl(doc, 'div');
        modelRow.setAttribute('data-panel-group', 'bhModel');
        for (const m of desc.models) {
          const b = paramButton(m.label, () => emitParam('bhModel', m.id));
          b.setAttribute('data-panel-param', 'bhModel');
          b.setAttribute('data-panel-value', m.id);
          modelRow.appendChild(b);
          paramBtns.models[m.id] = b;
        }
        params.appendChild(modelRow);
        // Spin: slider [min, max] con step + presets ancla (panel.js).
        const spinRow = makeEl(doc, 'div');
        spinRow.setAttribute('data-panel-group', 'spin');
        spinSlider = makeEl(doc, 'input');
        spinSlider.setAttribute('type', 'range');
        spinSlider.setAttribute('data-panel-spin', '1');
        spinSlider.setAttribute('min', String(desc.spin.min));
        spinSlider.setAttribute('max', String(desc.spin.max));
        spinSlider.setAttribute('step', String(desc.spin.step));
        spinSlider.value = String(desc.spin.value);
        spinSlider.addEventListener('input', () => emitParam('spin', Number(spinSlider.value)));
        spinRow.appendChild(spinSlider);
        paramsSpinValEl = makeEl(doc, 'span');
        paramsSpinValEl.setAttribute('data-panel-spin-value', '1');
        spinRow.appendChild(paramsSpinValEl);
        params.appendChild(spinRow);
        const spinPresetRow = makeEl(doc, 'div');
        for (const p of desc.spin.presets) {
          const b = paramButton(p.label, () => emitParam('spin', p.value));
          b.setAttribute('data-panel-spin-preset', String(p.value));
          spinPresetRow.appendChild(b);
          paramBtns.spinPresets[p.value] = b;
        }
        params.appendChild(spinPresetRow);
        // Masa de display: presets de units.js (fuente canónica con distKpc).
        const massRow = makeEl(doc, 'div');
        massRow.setAttribute('data-panel-group', 'massSun');
        for (const p of desc.masses) {
          const b = paramButton(p.label, () => emitParam('massSun', p.mSolar));
          b.setAttribute('data-panel-mass', p.id);
          massRow.appendChild(b);
          paramBtns.masses[p.id] = b;
        }
        params.appendChild(massRow);
        // Calidad: presets de config.js (steps + SSAA; 'media' = contrato del gate).
        const qualityRow = makeEl(doc, 'div');
        qualityRow.setAttribute('data-panel-group', 'quality');
        for (const q of desc.qualities) {
          const b = paramButton(`${q.label} (${q.steps} pasos, SSAA ${q.aa})`, () => emitParam('quality', q.id));
          b.setAttribute('data-panel-quality', q.id);
          qualityRow.appendChild(b);
          paramBtns.qualities[q.id] = b;
        }
        params.appendChild(qualityRow);
        refreshParams();
      };
      // Refresco en vivo (T22.6b): snapshot, slider y marcas activas reflejan el
      // settings vigente de getSettings. No-op en modo snapshot estático.
      function refreshParams() {
        if (paramsSnapshotEl === null) return;
        const settings = hooks.getSettings();
        const desc = buildParamsPanel(settings);
        paramsSnapshotEl.textContent = desc.snapshot;
        spinSlider.value = String(desc.spin.value);
        paramsSpinValEl.textContent = `a* = ${desc.spin.value}`;
        const markActive = (el, on) => {
          if (on) el.setAttribute('data-active', '1');
          else el.removeAttribute('data-active');
        };
        for (const m of desc.models) markActive(paramBtns.models[m.id], m.id === settings.bhModel);
        for (const p of desc.masses) markActive(paramBtns.masses[p.id], p.mSolar === settings.massSun);
        for (const q of desc.qualities) markActive(paramBtns.qualities[q.id], q.id === settings.quality);
      }
      if (typeof hooks.getSettings === 'function') {
        buildParams();
      } else {
        params.textContent = 'Modelo: Schwarzschild (a* = 0) · masa de display: 1 M☉ · '
          + 'calidad: media (384 pasos, SSAA 1).';
      }

      let panelOpen = false;
      let activeTab = null;
      function showTab(tab) {
        if (!Object.hasOwn(panes, tab)) {
          throw new Error(`createPanel: pestaña desconocida '${String(tab)}'`);
        }
        activeTab = tab;
        for (const t of PANEL_TABS) {
          panes[t].style.display = t === tab ? 'block' : 'none';
          tabEls[t].setAttribute('aria-selected', t === tab ? 'true' : 'false');
        }
      }
      function open() {
        if (panelOpen) return;
        panelOpen = true;
        root.style.display = 'block';
        root.setAttribute('data-panel', '1');
        showTab(PANEL_TABS[0]);
        if (typeof root.focus === 'function') root.focus(); // entrada del focus trap
      }
      function close() {
        if (!panelOpen) return;
        panelOpen = false;
        root.style.display = 'none';
        root.setAttribute('data-panel', '0');
      }
      function toggle() {
        if (panelOpen) close(); else open();
      }

      // --- Editor de keybindings (T22.5) ---
      // Refresca las filas desde el mapa activo (reasignación reflejada al instante).
      function refreshControls() {
        for (const row of buildControlsTable(currentMap)) {
          const el = rowEls[row.id];
          if (el !== undefined) el.textContent = `${row.label}: ${row.keys}`;
        }
      }
      // Click en una fila => modo captura: la próxima tecla reasigna la acción.
      function startCapture(actionId) {
        if (!Object.hasOwn(rowLabels, actionId)) {
          throw new Error(`createPanel: acción desconocida '${String(actionId)}'`);
        }
        capturingId = actionId;
        for (const id of Object.keys(rowEls)) {
          if (id === actionId) rowEls[id].setAttribute('data-capturing', '1');
          else rowEls[id].removeAttribute('data-capturing');
        }
        statusEl.textContent = `Presiona una tecla para «${rowLabels[actionId]}»… (Esc cancela)`;
      }
      function cancelCapture() {
        capturingId = null;
        for (const id of Object.keys(rowEls)) rowEls[id].removeAttribute('data-capturing');
        statusEl.textContent = '';
      }
      // Tecla capturada (el enrutamiento la hace main.js en modo captura): Escape
      // cancela; el resto intenta la reasignación — conflicto => mensaje en la
      // línea de estado y la captura sigue viva para probar otra tecla.
      function captureKey(code) {
        if (capturingId === null) return false;
        if (code === 'Escape') {
          cancelCapture();
          return true;
        }
        try {
          const next = remapBinding(currentMap, capturingId, code);
          currentMap = next;
          refreshControls();
          cancelCapture();
          if (typeof hooks.onRebind === 'function') hooks.onRebind(next);
          return true;
        } catch (err) {
          statusEl.textContent = String(err.message ?? err);
          return false;
        }
      }

      // Botón discreto (abajo-derecha): conmuta abrir/cerrar, siempre visible.
      const toggleBtn = makeEl(doc, 'button');
      toggleBtn.setAttribute('data-panel-toggle', '1');
      toggleBtn.textContent = 'Panel (F1)';
      Object.assign(toggleBtn.style, {
        position: 'fixed', right: '10px', bottom: '10px', zIndex: '21',
        background: '#0a0e1a', border: '1px solid #2a3550', borderRadius: '4px',
        color: '#cfd8ff', padding: '4px 10px', cursor: 'pointer',
        fontFamily: 'monospace', fontSize: '12px',
      });
      toggleBtn.addEventListener('click', toggle);

      doc.body.appendChild(root);
      doc.body.appendChild(toggleBtn);

      return Object.freeze({
        root, toggleBtn, open, close, toggle, showTab,
        startCapture, cancelCapture, captureKey,
        refreshParams,
        isOpen: () => panelOpen,
        isCapturing: () => capturingId,
        getActiveTab: () => activeTab,
        getCurrentMap: () => currentMap,
      });
    }
    __exports["dangerInfo"] = dangerInfo;
    __exports["OVERLAY_CIRCLES"] = OVERLAY_CIRCLES;
    __exports["projectCircle"] = projectCircle;
    __exports["scaleBarData"] = scaleBarData;
    __exports["pointerProbe"] = pointerProbe;
    __exports["createHud"] = createHud;
    __exports["createPanel"] = createPanel;
  };
  __modules["frontend/audio.js"] = function (__req, __exports) {
    "use strict";
    // Audio procedural WebAudio (T5.4): capa de plataforma con guard completo; sin acoplamiento con sim (A1).
    const {AUDIO_DRONE_FREQ, AUDIO_FILTER_HZ, AUDIO_DRONE_GAIN, AUDIO_WARN_TIDAL, AUDIO_BEEP_HZ, AUDIO_BEEP_GAIN, AUDIO_BEEP_S} = __req('physics/config.js');

    const NOOP = Object.freeze({
      ensureStarted() {},
      update() {},
    });

    // Valida el DTO de telemetry (marea finita): fail-fast homólogo al resto de src/.
    function assertTidal(t) {
      if (t === null || typeof t !== 'object'
          || !(typeof t.tidal === 'number' && Number.isFinite(t.tidal))) {
        throw new Error(`audio: telemetry.tidal no finito, recibido: ${String(t === null || t === undefined ? t : t.tidal)}`);
      }
    }

    function createAudio(factory) {
      if (typeof factory !== 'function') return NOOP;
      let ctx = null;
      let droneGain = null; // null = drone no construido (guard activo)
      let beepArmed = true;
      let started = false;

      // Beep de warning: oscilador + envelope corto; nodos por evento (A5 aplica al steady-state del drone).
      const beep = () => {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = AUDIO_BEEP_HZ;
        const g = ctx.createGain();
        const now = ctx.currentTime;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(AUDIO_BEEP_GAIN, now + 0.01);
        g.gain.linearRampToValueAtTime(0, now + AUDIO_BEEP_S);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + AUDIO_BEEP_S + 0.02);
        osc.onended = () => { g.disconnect(); };
      };

      const api = {
        // Drone construido en el primer gesto de usuario (política de autoplay); sin contexto válido permanece no-op.
        ensureStarted() {
          if (started) return;
          const c = factory();
          if (c === null || typeof c !== 'object'
              || typeof c.createOscillator !== 'function' || typeof c.createGain !== 'function') {
            return;
          }
          started = true;
          ctx = c;
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = AUDIO_DRONE_FREQ;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = AUDIO_FILTER_HZ;
          const gain = ctx.createGain();
          gain.gain.value = 0;
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          droneGain = gain;
        },
        // update: gain sigue la marea del DTO (clamp [0,1]); 0 en pausa/mute; beep 1x por cruce al alza.
        update(t, flags) {
          assertTidal(t);
          if (droneGain === null) return; // guard: sin contexto no hay nada que actualizar
          const paused = flags !== undefined && flags.paused === true;
          const muted = flags !== undefined && flags.muted === true;
          const raw = t.tidal * AUDIO_DRONE_GAIN;
          const target = paused || muted ? 0 : Math.min(1, Math.max(0, raw));
          droneGain.gain.setTargetAtTime(target, ctx.currentTime, 0.05);
          if (!paused && !muted && t.tidal > AUDIO_WARN_TIDAL) {
            if (beepArmed) {
              beepArmed = false;
              beep();
            }
          } else if (t.tidal <= AUDIO_WARN_TIDAL) {
            beepArmed = true;
          }
        },
      };
      return Object.freeze(api);
    }
    __exports["createAudio"] = createAudio;
  };
  __modules["frontend/input.js"] = function (__req, __exports) {
    "use strict";
    // Input (W3): reglas de mapeo/frame/validación en WASM; este shell mantiene
    // los contenedores mutables (Set/deltas) que consumen DOM/main.
    const {fwCall, deepFreeze} = __req('frontend/wasm.js');
    const {DEFAULT_KEYMAP, validateKeymap, findConflicts} = __req('frontend/keymap.js');

    function createInput(keymap = DEFAULT_KEYMAP) {
      validateKeymap(keymap, 'createInput');
      const conflicts = findConflicts(keymap);
      if (conflicts.length > 0) {
        throw new Error(`createInput: keymap con conflictos: ${conflicts.map((c) => c.code).join(', ')}`);
      }
      return {
        heldKeys: new Set(),
        pendingEdges: new Set(),
        mouseDX: 0,
        mouseDY: 0,
        mouseButtons: new Set(),
        map: keymap,
      };
    }

    function assertMap(input, where) {
      const m = input === null || typeof input !== 'object' ? undefined : input.map;
      if (m === null || typeof m !== 'object' || m.axes === null || typeof m.axes !== 'object'
          || !Array.isArray(m.brake) || m.edges === null || typeof m.edges !== 'object') {
        throw new Error(`${where}: input.map inválido (use createInput)`);
      }
    }

    function assertCode(code) {
      if (typeof code !== 'string' || code.length === 0) {
        throw new Error(`keyPress/keyRelease: code debe ser string no vacío, recibido: ${String(code)}`);
      }
    }

    function keyPress(input, code) {
      assertCode(code);
      if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
        throw new Error('keyPress: input inválido (use createInput)');
      }
      assertMap(input, 'keyPress');
      input.heldKeys.add(code);
      const action = fwCall('input.edgeAction', { code, edges: input.map.edges });
      if (action !== null) input.pendingEdges.add(action);
    }

    function keyRelease(input, code) {
      assertCode(code);
      if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
        throw new Error('keyRelease: input inválido (use createInput)');
      }
      input.heldKeys.delete(code);
    }

    function mouseMove(input, dx, dy) {
      if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
        throw new Error('mouseMove: input inválido (use createInput)');
      }
      if (!(typeof dx === 'number' && Number.isFinite(dx)) || !(typeof dy === 'number' && Number.isFinite(dy))) {
        throw new Error(`mouseMove: dx/dy deben finitos, recibidos: ${String(dx)}, ${String(dy)}`);
      }
      input.mouseDX += dx;
      input.mouseDY += dy;
    }

    function mousePress(input, button, pressed) {
      if (input === null || typeof input !== 'object' || !(input.mouseButtons instanceof Set)) {
        throw new Error('mousePress: input inválido (use createInput)');
      }
      if (!Number.isInteger(button) || button < 0) {
        throw new Error(`mousePress: button debe ser entero ≥ 0, recibido: ${String(button)}`);
      }
      if (typeof pressed !== 'boolean') {
        throw new Error(`mousePress: pressed debe ser booleano, recibido: ${String(pressed)}`);
      }
      if (pressed) input.mouseButtons.add(button);
      else input.mouseButtons.delete(button);
    }

    function buildFrame(input) {
      if (input === null || typeof input !== 'object'
          || !(input.heldKeys instanceof Set) || !(input.pendingEdges instanceof Set)
          || !(input.mouseButtons instanceof Set)) {
        throw new Error('buildFrame: input inválido (use createInput)');
      }
      assertMap(input, 'buildFrame');
      const frame = fwCall('input.buildFrame', {
        heldKeys: Array.from(input.heldKeys),
        pendingEdges: Array.from(input.pendingEdges),
        mouseDX: input.mouseDX,
        mouseDY: input.mouseDY,
        mouseButtons: Array.from(input.mouseButtons),
        map: input.map,
      });
      input.pendingEdges.clear();
      input.mouseDX = 0;
      input.mouseDY = 0;
      return deepFreeze(frame);
    }

    function toShipCommands(frame) {
      if (frame === null || typeof frame !== 'object') {
        throw new Error(`toShipCommands: frame inválido, recibido: ${String(frame)}`);
      }
      return deepFreeze(fwCall('input.toShipCommands', { frame }));
    }

    __exports["createInput"] = createInput;
    __exports["keyPress"] = keyPress;
    __exports["keyRelease"] = keyRelease;
    __exports["mouseMove"] = mouseMove;
    __exports["mousePress"] = mousePress;
    __exports["buildFrame"] = buildFrame;
    __exports["toShipCommands"] = toShipCommands;
  };
  __modules["frontend/hooks.js"] = function (__req, __exports) {
    "use strict";
    // Hooks de sonda (W3): parseo puro delegado al núcleo WASM (hooks.parse).
    const {fwCall, deepFreeze} = __req('frontend/wasm.js');
    const {RENDER_STEPS, RENDER_STEPS_CAP, PROBE_CAP, FLASH_CAP, KERR_A_STAR_MAX} = __req('physics/config.js');

    const CFG = Object.freeze({
      renderSteps: RENDER_STEPS,
      renderStepsCap: RENDER_STEPS_CAP,
      probeCap: PROBE_CAP,
      flashCap: FLASH_CAP,
      maxSpin: KERR_A_STAR_MAX,
    });

    function parseProbeQuery(query) {
      return deepFreeze(fwCall('hooks.parse', { query, cfg: CFG }));
    }

    __exports["parseProbeQuery"] = parseProbeQuery;
  };
  __modules["frontend/settings.js"] = function (__req, __exports) {
    "use strict";
    // Settings puro (W3): schema/validación/serialización en WASM; este shell solo
    // adapta constantes de config física y persistencia inyectable localStorage.
    const {fwCall, deepFreeze} = __req('frontend/wasm.js');
    const {KERR_A_STAR, KERR_A_STAR_MAX, DISPLAY_MASS_SUN, QUALITY_PRESETS} = __req('physics/config.js');

    const CFG = Object.freeze({
      maxSpin: KERR_A_STAR_MAX,
      defaultSpin: KERR_A_STAR,
      defaultMass: DISPLAY_MASS_SUN,
      qualityPresets: Object.freeze(QUALITY_PRESETS.map((p) => Object.freeze({
        id: p.id, label: p.label, steps: p.steps, aa: p.aa,
      }))),
    });

    const C = deepFreeze(fwCall('settings.constants', { config: CFG }));
    const SETTINGS_VERSION = C.SETTINGS_VERSION;
    const SETTINGS_STORAGE_KEY = C.SETTINGS_STORAGE_KEY;
    const BH_MODELS = C.BH_MODELS;
    const DEFAULT_SETTINGS = C.DEFAULT_SETTINGS;

    function validateSettings(s, where = 'settings') {
      fwCall('settings.validate', { settings: s, where, cfg: CFG });
      return s;
    }

    function qualityPresetById(id) {
      return deepFreeze(fwCall('settings.quality', { id, cfg: CFG }));
    }

    function serializeSettings(s) {
      return fwCall('settings.serialize', { settings: s, cfg: CFG });
    }

    function parseSettings(json) {
      return deepFreeze(fwCall('settings.parse', { json, cfg: CFG }));
    }

    function loadSettings(storage) {
      if (storage === null || storage === undefined || typeof storage.getItem !== 'function') {
        return DEFAULT_SETTINGS;
      }
      let raw;
      try {
        raw = storage.getItem(SETTINGS_STORAGE_KEY);
      } catch {
        return DEFAULT_SETTINGS;
      }
      if (typeof raw !== 'string' || raw.length === 0) return DEFAULT_SETTINGS;
      try {
        return parseSettings(raw);
      } catch {
        return DEFAULT_SETTINGS;
      }
    }

    function saveSettings(storage, s) {
      if (storage === null || storage === undefined || typeof storage.setItem !== 'function') {
        return false;
      }
      const serialized = serializeSettings(s);
      try {
        storage.setItem(SETTINGS_STORAGE_KEY, serialized);
        return true;
      } catch {
        return false;
      }
    }

    __exports["SETTINGS_VERSION"] = SETTINGS_VERSION;
    __exports["SETTINGS_STORAGE_KEY"] = SETTINGS_STORAGE_KEY;
    __exports["BH_MODELS"] = BH_MODELS;
    __exports["DEFAULT_SETTINGS"] = DEFAULT_SETTINGS;
    __exports["validateSettings"] = validateSettings;
    __exports["qualityPresetById"] = qualityPresetById;
    __exports["serializeSettings"] = serializeSettings;
    __exports["parseSettings"] = parseSettings;
    __exports["loadSettings"] = loadSettings;
    __exports["saveSettings"] = saveSettings;
  };
  __modules["frontend/main.js"] = function (__req, __exports) {
    "use strict";
    // Bootstrap del runtime: capa de plataforma (DOM + WebGPU); física/render/frontend puros viven en módulos y WASM.
    const {DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED, HUD_UPDATE_HZ, CAM_PROBE_SETTLE_DT, ORBIT_PRESETS, STRETCH_GAIN, RENDER_FOCAL, RENDER_DT_COEFF, RENDER_DT_MIN, RENDER_DT_MAX, DISK_H_SCALE, DISK_KAPPA, DISK_VOL_SAMPLES, DISK_ZMAX, HDR_BLOOM_THRESHOLD, HDR_BLOOM_KNEE, HDR_BLOOM_STRENGTH, HDR_BLOOM_SCALE, HDR_BLOOM_SIGMA, HDR_EXPOSURE, AA_SUPERSAMPLE_MAX} = __req('physics/config.js');
    const {createSim, stepSim, telemetry, simSnapshot, createAccumulator, advanceAccumulator, captureFlashLevel} = __req('physics/sim.js');
    const {createGPUContext, createRenderProgram, uniformPipeline, createBindGroup, createRenderTarget, destroyRenderTarget, createLinearSampler, beginFullscreenPass, readTexture, halfToFloat} = __req('render/gpu.js');
    const {buildSceneWGSL, buildBrightWGSL, buildBlurWGSL, buildComposeWGSL, BRIGHT_SPEC, BLUR_SPEC, COMPOSE_SPEC} = __req('render/wgsl.js');
    const {SCENE_UNIFORMS, frameSize, drawFrame} = __req('render/render.js');
    const {createHud, createPanel, OVERLAY_CIRCLES, projectCircle, scaleBarData, pointerProbe} = __req('frontend/hud.js');
    const {createAudio} = __req('frontend/audio.js');
    const {createCamera, updateCamera, projectToScreen} = __req('render/camera.js');
    const {deriveSeed} = __req('physics/rng.js');
    const {PHASE_FLYING, PHASE_CAPTURED} = __req('physics/state.js');
    const {createInput, keyPress, keyRelease, mouseMove, mousePress, buildFrame, toShipCommands} = __req('frontend/input.js');
    const {loadKeymap, saveKeymap, DEFAULT_KEYMAP} = __req('frontend/keymap.js');
    const {parseProbeQuery} = __req('frontend/hooks.js');
    const {loadSettings, saveSettings, qualityPresetById} = __req('frontend/settings.js');
    const {applyParam} = __req('frontend/panel.js');
    const {MASS_PRESETS} = __req('physics/units.js');

    (async function main() {
      'use strict';

      // --- Canvas + modo sonda ---
      const canvas = document.getElementById('screen');
      if (canvas === null || typeof canvas.setAttribute !== 'function') {
        console.error('main: canvas #screen no encontrado');
        return;
      }

      // Pointer lock (T11.1): el click captura el ratón (movementX/Y ilimitados más allá de los
      // bordes de pantalla); Esc libera (nativo) y el siguiente click re-captura. El atributo
      // data-mouse-lock publica el estado para gate/tests.
      canvas.setAttribute('data-mouse-lock', '0');
      canvas.addEventListener('click', () => {
        if (typeof canvas.requestPointerLock === 'function') canvas.requestPointerLock();
      });
      document.addEventListener('pointerlockchange', () => {
        canvas.setAttribute('data-mouse-lock', document.pointerLockElement === canvas ? '1' : '0');
      });

      // HUD (T4.4): se actualiza SOLO desde telemetry(sim); refresh a HUD_UPDATE_HZ.
      const hud = createHud(document);
      const HUD_INTERVAL = 1 / HUD_UPDATE_HZ;
      let hudT = Number.NaN; // missionTime del último update (NaN = nunca)
      let hudPhase = null;   // fase del último update (refresco inmediato en transiciones)
      let presetLabel = null; // nombre del preset de órbita activo (T5.1b; null = ninguno)

      // Modo sonda: parseo de los 9 hooks en una sola llamada (src/hooks.js, B9/T6.3d); sin match => modo rAF normal.
      const query = window.location.search;
      const hooks = parseProbeQuery(query);
      const probe = hooks.probe;            // ticks simulados sin rAF (tope PROBE_CAP)
      // Ajustes persistentes (T22.6b): schema v1 (settings.js). Prioridad de
      // arranque: hooks URL (&spin/&steps/&aa) > persistencia > default. Los hooks
      // sólo fijan el estado inicial; una edición del panel aplica en vivo y se
      // persiste (best-effort).
      let settings = loadSettings(window.localStorage);
      // T22.6b/final-review: sincroniza el selector de masa del HUD con el preset
      // persistido (settings.massSun) al arrancar, sin esperar a una edición del panel.
      const savedMassPreset = MASS_PRESETS.find((p) => p.mSolar === settings.massSun);
      if (savedMassPreset !== undefined) hud.setMassPresetById(savedMassPreset.id);
      // &steps explícito? (hooks.steps trae default RENDER_STEPS — no distingue).
      const stepsHookExplicit = /(?:^|[?&])steps=\d+(?:&|$)/.test(query);
      let stepsValue = stepsHookExplicit ? hooks.steps
        : qualityPresetById(settings.quality).steps; // budget de raymarching (calidad del ajuste)
      const diskViewValue = hooks.disk;     // &disk: vista de solo-emisión del disco
      const camProbeMode = hooks.cam;       // &cam=ship|free (modo de cámara sonda)
      const camposPos = hooks.campos;       // &campos=x,y,z (cámara libre; no finito → null)
      const flashValue = hooks.flash;       // &flash=K (nivel de flash; tope FLASH_CAP)
      const physValue = hooks.phys;         // &phys: panel de física (!== null && !== 0)
      const presetValue = hooks.preset;     // &preset=N (1–4)
      const overlayHook = hooks.overlay;    // &overlay=1: capa geométrica en sonda (T15.6c1)
      const lensHook = hooks.lens;          // &lens=0/1: cielo rectilíneo/lensado (T15.6c1)
      const gravHook = hooks.grav;          // &grav=0/1: newtoniana/GR (T15.6c1)
      const spinHook = hooks.spin;          // &spin=NNN (0–999 ⇒ a* = NNN/1000; T20.3)
      // Preset de calidad SS (T15.5b): &aa=2 activa el FBO de escena 2×2; default
      // = calidad del ajuste persistido (T22.6b; 'media' => 1, gate-safe).
      const aaMatch = /(?:^|[?&])aa=(\d+)(?:&|$)/.exec(query);
      let aaScale = aaMatch !== null
        ? Math.min(AA_SUPERSAMPLE_MAX, Math.max(1, parseInt(aaMatch[1], 10)))
        : qualityPresetById(settings.quality).aa;
      // Frame neutral para el hook de sonda: ceros en todos los ejes (updateCamera exige la forma completa).
      const CAMERA_NEUTRAL_FRAME = Object.freeze({
        thrustForward: 0, thrustLeft: 0, thrustUp: 0, brake: 0,
        cameraToggle: false, pause: false, confirm: false,
        mouseDX: 0, mouseDY: 0, mouseButtons: Object.freeze([]),
        camYaw: 0, camPitch: 0,
      });

      // T22.1: comandos de nave vacíos (cero empuje/freno) — en cámara libre la nave no recibe input.
      const NO_SHIP_COMMANDS = Object.freeze({ thrustForward: 0, thrustLeft: 0, thrustUp: 0, brake: 0 });

      // T15.8b: base de cámara (flat 9: col0=right, col1=up, col2=fwd) -> actitud de nave
      // (filas; columna j = dirección mundo del eje local j, REP-103: 0=fwd, 1=left, 2=up).
      // left = −right; el resultado es una rotación propia (det +1) de ship.orient.
      const basisToShipOrient = (b) => Object.freeze([
        Object.freeze([b[6], -b[0], b[3]]),
        Object.freeze([b[7], -b[1], b[4]]),
        Object.freeze([b[8], -b[2], b[5]]),
      ]);

      // Tamaño inicial del framebuffer: CSS × DPR con tope (enteros ≥ 1).
      const initialSize = frameSize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
      canvas.width = initialSize.width;
      canvas.height = initialSize.height;

      const fail = (message) => {
        console.error(`main: ${message}`);
        canvas.setAttribute('data-ready', '0');
        canvas.setAttribute('data-error', String(message));
        if (typeof document.createElement === 'function' && document.body
            && typeof document.body.appendChild === 'function') {
          const box = document.createElement('pre');
          box.id = 'fatal-error';
          box.setAttribute('data-fatal-error', String(message));
          box.textContent = 'No se pudo iniciar la simulación: ' + String(message)
            + '\n\nWebGPU debe estar disponible con aceleración por hardware (Vulkan). Opciones:'
            + '\n  ./abrir.sh'
            + '\n  brave --enable-features=Vulkan --enable-unsafe-webgpu "$PWD/index.html"'
            + '\nEn brave://flags activa Vulkan y reinicia Brave.'
            + '\nNo uses solo --enable-unsafe-webgpu: elige el adaptador software SwiftShader (CPU) y se cuelga.';
          Object.assign(box.style, {
            position: 'fixed', left: '16px', top: '16px', maxWidth: 'min(720px, 92vw)',
            margin: '0', padding: '14px 16px', zIndex: '10000', whiteSpace: 'pre-wrap',
            color: '#ffd9d9', background: 'rgba(20, 4, 4, 0.92)', border: '1px solid #7a2d2d',
            borderRadius: '8px', font: '13px/1.45 monospace',
          });
          document.body.appendChild(box);
        }
      };

      // --- Pipeline WebGPU (gpu.js + WGSL) ---
      let gpu;
      try {
        gpu = await createGPUContext(canvas);
      } catch (err) {
        canvas.setAttribute('data-wgsl-log', String(err && err.message ? err.message : err));
        fail('contexto WebGPU no disponible');
        return;
      }
      // Modo interactivo: rechazar adaptador software (SwiftShader) — el raymarch
      // a 384 pasos por píxel en CPU cuelga la pestaña; las sondas del gate sí lo admiten.
      {
        const info = gpu.adapter && gpu.adapter.info ? gpu.adapter.info : null;
        const software = info !== null && (info.isFallbackAdapter === true
          || /swiftshader/i.test(String(info.architecture || ''))
          || /swiftshader/i.test(String(info.description || '')));
        if (software && probe === null) {
          const msg = 'WebGPU en modo software (SwiftShader): habilita Vulkan para usar la GPU';
          canvas.setAttribute('data-wgsl-log', String(msg));
          fail(msg);
          return;
        }
      }

      if (typeof gpu.device.addEventListener === 'function') {
        gpu.device.addEventListener('uncapturederror', (ev) => {
          console.error(`main: WebGPU error — ${String(ev && ev.error && ev.error.message ? ev.error.message : ev)}`);
        });
      }
      if (gpu.device.lost && typeof gpu.device.lost.then === 'function') {
        gpu.device.lost.then((info) => {
          console.error(`main: dispositivo WebGPU perdido — ${String(info && info.message ? info.message : info)}`);
        });
      }

      let sceneProgram;
      let brightProgram;
      let blurProgram;
      let composeProgram;
      let pipeline;
      let brightPipe;
      let blurHPipe;
      let blurVPipe;
      let composePipe;
      let sampler;
      try {
        sceneProgram = await createRenderProgram(gpu, buildSceneWGSL(), { label: 'escena', format: 'rgba16float' });
        brightProgram = await createRenderProgram(gpu, buildBrightWGSL(), { label: 'bright', format: 'rgba16float' });
        blurProgram = await createRenderProgram(gpu, buildBlurWGSL(), { label: 'blur', format: 'rgba16float' });
        composeProgram = await createRenderProgram(gpu, buildComposeWGSL(), { label: 'compose', format: gpu.format });
        pipeline = uniformPipeline(gpu, sceneProgram, SCENE_UNIFORMS);
        brightPipe = uniformPipeline(gpu, brightProgram, BRIGHT_SPEC);
        blurHPipe = uniformPipeline(gpu, blurProgram, BLUR_SPEC);
        blurVPipe = uniformPipeline(gpu, blurProgram, BLUR_SPEC);
        composePipe = uniformPipeline(gpu, composeProgram, COMPOSE_SPEC);
        sampler = createLinearSampler(gpu.device);
      } catch (err) {
        const msg = String(err && err.message ? err.message : err);
        canvas.setAttribute('data-wgsl-log', msg);
        fail(`compilación WGSL fallida — ${msg}`);
        return;
      }
      canvas.setAttribute('data-wgsl-log', '');
      const sceneBG = pipeline.bindGroup();

      // Render targets offscreen (escena HDR rgba16float + bright/blur a resolución media).
      const halfSize = (w, h) => ({
        width: Math.max(1, Math.round(w / HDR_BLOOM_SCALE)),
        height: Math.max(1, Math.round(h / HDR_BLOOM_SCALE)),
      });
      let targets = null;
      let groups = null;
      const attachTargets = () => {
        if (targets !== null) {
          destroyRenderTarget(targets.scene);
          destroyRenderTarget(targets.bright);
          destroyRenderTarget(targets.blur);
        }
        const hs = halfSize(canvas.width, canvas.height);
        const scene = createRenderTarget(gpu, canvas.width * aaScale, canvas.height * aaScale, 'rgba16float', 'scene-target');
        const bright = createRenderTarget(gpu, hs.width, hs.height, 'rgba16float', 'bright-target');
        const blur = createRenderTarget(gpu, hs.width, hs.height, 'rgba16float', 'blur-target');
        targets = { scene, bright, blur };
        groups = {
          bright: createBindGroup(gpu, brightProgram, [
            { binding: 0, resource: { buffer: brightPipe.buffer } },
            { binding: 1, resource: scene.view },
            { binding: 2, resource: sampler },
          ]),
          blurH: createBindGroup(gpu, blurProgram, [
            { binding: 0, resource: { buffer: blurHPipe.buffer } },
            { binding: 1, resource: bright.view },
            { binding: 2, resource: sampler },
          ]),
          blurV: createBindGroup(gpu, blurProgram, [
            { binding: 0, resource: { buffer: blurVPipe.buffer } },
            { binding: 1, resource: blur.view },
            { binding: 2, resource: sampler },
          ]),
          compose: createBindGroup(gpu, composeProgram, [
            { binding: 0, resource: { buffer: composePipe.buffer } },
            { binding: 1, resource: scene.view },
            { binding: 2, resource: bright.view },
            { binding: 3, resource: sampler },
          ]),
        };
        brightPipe.set('uThreshold', HDR_BLOOM_THRESHOLD);
        brightPipe.set('uKnee', HDR_BLOOM_KNEE);
        brightPipe.flush();
        composePipe.set('uStrength', HDR_BLOOM_STRENGTH);
        composePipe.set('uExposure', HDR_EXPOSURE);
        composePipe.set('uSceneTexel', [1 / scene.width, 1 / scene.height]);
        composePipe.set('uAA', aaScale);
        composePipe.flush();
      };
      attachTargets();
      canvas.setAttribute('data-hdr', '1'); // RGBA16F nativo WebGPU

      // Cambio de escala de escena en vivo (T22.6b): recrea targets HDR + bind groups.
      const applySceneScale = (nextScale) => {
        if (nextScale === aaScale) return;
        aaScale = nextScale;
        attachTargets();
      };

      // Un frame completo (T14.8): escena -> HDR -> bright -> blur H -> blur V -> compose ACES -> canvas.
      const renderFrame = (cam, flash = 0, wantReadback = false) => {
        const t0 = typeof performance !== 'undefined' ? performance.now() : 0; // coste de frame (T15.5b)
        drawFrame(pipeline, {
          camPos: cam.pos,
          basis: cam.basis,
          width: targets.scene.width,
          height: targets.scene.height,
          steps: stepsValue,
          diskView: diskViewValue,
          redshift: flash,
          stretch: flash * STRETCH_GAIN,
          time: visualTime, // advección del disco (T11.3/T22.1b): reloj de pared vivo; sonda = simTime
          lens: lensMode, // cielo lensado/rectilíneo (T15.6b)
          grav: gravMode, // GR/newtoniana (T15.6b)
          spin: spinMode, // a* de Kerr (T20.3; 0 = Schwarzschild)
        });
        pipeline.flush();
        // Un command encoder por pasada: WebGPU no permite la misma textura como
        // attachment y binding en el mismo scope de sincronización (ping-pong HDR).
        const runPass = (view, program, bindGroup) => {
          const encoder = gpu.device.createCommandEncoder({ label: program.label });
          const pass = beginFullscreenPass(encoder, view);
          pass.setPipeline(program.pipeline);
          pass.setBindGroup(0, bindGroup);
          pass.draw(3);
          pass.end();
          gpu.device.queue.submit([encoder.finish()]);
        };
        runPass(targets.scene.view, sceneProgram, sceneBG);
        runPass(targets.bright.view, brightProgram, groups.bright);
        blurHPipe.set('uStep', [1 / targets.bright.width, 0]);
        blurHPipe.flush();
        runPass(targets.blur.view, blurProgram, groups.blurH);
        blurVPipe.set('uStep', [0, 1 / targets.blur.height]);
        blurVPipe.flush();
        runPass(targets.bright.view, blurProgram, groups.blurV);
        const canvasTexture = gpu.context.getCurrentTexture();
        runPass(canvasTexture.createView(), composeProgram, groups.compose);
        if (typeof performance !== 'undefined') {
          canvas.setAttribute('data-frame-ms', (performance.now() - t0).toFixed(2));
        }
        return wantReadback ? { canvasTexture } : null;
      };

      // Marcador de nave (T12.2b): proyección pura ship.pos → pantalla; ángulo por la
      // velocidad proyectada; thrust = magnitud de los ejes del frame; null fuera de flying.
      // T22.1: en cámara libre la nave sale de la ecuación => sin marcador.
      const computeShipMarker = (cam, snap, frame) => {
        if (cam.mode === 'free' || snap.phase !== PHASE_FLYING) return null;
        const aspect = canvas.width / Math.max(1, canvas.height);
        const p1 = projectToScreen(snap.ship.pos, cam.pos, cam.basis, RENDER_FOCAL, aspect);
        if (!p1.front) return Object.freeze({ u: p1.u, v: p1.v, angleRad: 0, thrust: 0, front: false });
        const v = snap.ship.vel;
        const eps = 0.05;
        const p2 = projectToScreen(
          [snap.ship.pos[0] + v[0] * eps, snap.ship.pos[1] + v[1] * eps, snap.ship.pos[2] + v[2] * eps],
          cam.pos, cam.basis, RENDER_FOCAL, aspect,
        );
        const angle = p2.front ? Math.atan2(p2.v - p1.v, p2.u - p1.u) : 0;
        const thrust = Math.min(1, Math.hypot(frame.thrustForward, frame.thrustLeft, frame.thrustUp));
        return Object.freeze({ u: p1.u, v: p1.v, angleRad: angle, thrust, front: true });
      };

      // Overlays geométricos (T15.6a): círculos mundo → px de canvas + barra de escala
      // 2 r_s; null salvo con toggle ON y fase flying (default del gate invariable).
      const computeOverlays = (cam, phase) => {
        if (!overlaysOn || phase !== PHASE_FLYING) return null;
        const w = canvas.width;
        const h = Math.max(1, canvas.height);
        if (!(w > 0)) return null; // canvas sin tamaño (init/oculto): capa oculta
        const aspect = w / h;
        const circles = OVERLAY_CIRCLES.map((c) => projectCircle(
          cam.pos, cam.basis, RENDER_FOCAL, aspect, c.r,
        ).map((seg) => seg.map(([u, v]) => [u * w, v * h])));
        const bar = scaleBarData(cam.pos, cam.basis, RENDER_FOCAL, aspect);
        const barPx = bar === null ? null : Object.freeze({
          x1: bar.u1 * w, y1: bar.v1 * h, x2: bar.u2 * w, y2: bar.v2 * h, label: bar.label,
        });
        return Object.freeze({ w, h, circles, bar: barPx });
      };

      // Sonda de máscara (T3.3a/T3.3b; T15.1): readback WebGPU del canvas final
      // (bg-max/disk) y de la alpha del target de escena (máscara de sombra exacta).
      const publishMask = (imgRb, maskRb) => {
        const w = imgRb.width;
        const h = imgRb.height;
        const n = w * h;
        const img = imgRb.data;
        const rowBytes = imgRb.bytesPerRow;
        const bgra = imgRb.format === 'bgra8unorm';
        let lit = 0; // píxeles con emisión (solo modo vista-disco)
        let bgMax = 0; // luminancia máxima (canal RGB máx / 255): proxy de "hay estrellas"
        const hist = diskViewValue !== 0 ? new Uint32Array(256) : null;
        for (let y = 0; y < h; y += 1) {
          const row = (h - 1 - y) * rowBytes; // convención bottom-up (GL readPixels)
          for (let x = 0; x < w; x += 1) {
            const o = row + x * 4;
            const r = bgra ? img[o + 2] : img[o];
            const g = img[o + 1];
            const b = bgra ? img[o] : img[o + 2];
            const m = Math.max(r, g, b);
            if (m > bgMax) bgMax = m;
            if (diskViewValue !== 0 && m > 8) {
              lit += 1;
              hist[m] += 1;
            }
          }
        }
        canvas.setAttribute('data-bg-max', (bgMax / 255).toFixed(4));
        if (diskViewValue !== 0) {
          canvas.setAttribute('data-disk-frac', (lit / n).toFixed(4));
          const half = lit >> 1;
          const top = lit - Math.max(1, (lit / 100) | 0);
          let acc = 0;
          let p50 = 0;
          let p99 = 0;
          for (let v = 1; v < 256; v += 1) {
            acc += hist[v];
            if (p50 === 0 && acc > half) p50 = v;
            if (acc > top) { p99 = v; break; }
          }
          canvas.setAttribute('data-disk-contrast', ((p99 - p50) / 255).toFixed(4));
        }
        // Máscara de sombra: alpha half-float del target de escena.
        const mw = maskRb.width;
        const mh = maskRb.height;
        const mn = mw * mh;
        const u16 = new Uint16Array(maskRb.data.buffer, maskRb.data.byteOffset, maskRb.data.byteLength >> 1);
        const stride16 = maskRb.bytesPerRow >> 1;
        const isShadow = (x, y) => halfToFloat(u16[(mh - 1 - y) * stride16 + x * 4 + 3]) < 0.5;
        let shadow = 0;
        let cx = 0;
        let cy = 0;
        for (let y = 0; y < mh; y += 1) {
          for (let x = 0; x < mw; x += 1) {
            if (isShadow(x, y)) {
              shadow += 1;
              cx += x;
              cy += y;
            }
          }
        }
        canvas.setAttribute('data-black-frac', (shadow / mn).toFixed(4));
        canvas.setAttribute('data-black-cx', shadow === 0 ? '0' : ((cx / shadow / mw) * 2 - 1).toFixed(4));
        canvas.setAttribute('data-black-cy', shadow === 0 ? '0' : ((cy / shadow / mh) * 2 - 1).toFixed(4));
        const py = mh >> 1;
        let shadowLeft = -1;
        let shadowRight = -1;
        for (let x = 0; x < mw; x += 1) {
          if (isShadow(x, py)) {
            if (shadowLeft === -1) shadowLeft = x;
            shadowRight = x;
          }
        }
        const toCanvas = (k) => (k === -1 ? '-1' : String(Math.floor(k / aaScale)));
        canvas.setAttribute('data-shadow-left', toCanvas(shadowLeft));
        canvas.setAttribute('data-shadow-right', toCanvas(shadowRight));
      };

      // --- Simulación ---
      let sim = createSim(DEFAULT_SEED);
      let cam = createCamera();
      // Modos de comparación y overlays (T15.6b/T15.6c1): inicializables por hook de
      // sonda; declarados antes del path de sonda (render único en init → TDZ).
      // Defaults persistentes de settings.toggles cuando no hay hook URL; los hooks
      // de sonda siguen teniendo prioridad (sólo fijan el estado inicial).
      let lensMode = lensHook === null ? (settings.toggles.lens ? 1 : 0) : lensHook;
      let gravMode = gravHook === null ? (settings.toggles.grav ? 1 : 0) : gravHook;
      let spinMode = spinHook === null ? settings.spin : spinHook; // a* de Kerr (T20.3/T22.6b: default del ajuste persistido)
      let overlaysOn = overlayHook !== null ? overlayHook !== 0 : settings.toggles.overlays;
      // Reloj visual del disco (T22.1b/U1): avanza con reloj de pared mientras la
      // escena corre (sin pausa y con el panel cerrado); free camera y fase captured
      // congelan simTime, pero el disco debe seguir orbitando. El path de sonda lo
      // fija a simTime (determinismo por ticks del gate).
      let visualTime = 0;
      canvas.setAttribute('data-lens', String(lensMode));
      canvas.setAttribute('data-grav', String(gravMode));
      canvas.setAttribute('data-spin', String(spinMode));
      // Modelo efectivo (T22.6b): geometría derivada de a* (a*=0 => Schwarzschild
      // exacta); el label del panel refleja la intención persistida (settings).
      canvas.setAttribute('data-bh-model', spinMode > 0 ? 'kerr' : 'schwarzschild');
      canvas.setAttribute('data-overlay', overlaysOn ? '1' : '0');
      canvas.setAttribute('data-pointer', '0');
      canvas.setAttribute('data-export', '0');

      if (probe !== null) {
        // Simula exactamente probe ticks sin rAF: el tick de arranque cuenta como el primero; lotes con clamp anti-backlog.
        let simulated = 0;
        // Hook &preset=N (T5.1b): sim nueva con los opts del preset + nombre al HUD.
        if (presetValue !== null) {
          const preset = ORBIT_PRESETS[presetValue - 1];
          sim = createSim(sim.state.seed, preset.opts);
          presetLabel = preset.name;
          hudT = Number.NaN;
        }
        if (probe > 0) {
          sim = stepSim(sim, { commands: {}, phaseCommand: 'start' });
          simulated = 1;
          let accState = createAccumulator();
          while (simulated < probe) {
            const batch = Math.min(probe - simulated, MAX_TICKS_PER_FRAME);
            const adv = advanceAccumulator(accState, batch * DT_SIM);
            accState = adv;
            if (adv.ticks === 0) break; // defensivo: con elapsed = batch·DT_SIM nunca ocurre
            for (let i = 0; i < adv.ticks && simulated < probe; i += 1) {
              sim = stepSim(sim, { commands: {} });
              simulated += 1;
            }
          }
        }
        // Hook &cam=ship: fuerza el modo ship y converge el chase antes del render único de la sonda.
        if (camProbeMode === 'ship') {
          cam = updateCamera(createCamera('ship', cam.pos), CAMERA_NEUTRAL_FRAME,
            simSnapshot(sim), CAM_PROBE_SETTLE_DT);
        }
        // Hook &campos=x,y,z (T5.2b): reubica la cámara libre antes del render de la sonda.
        if (camposPos !== null && camProbeMode !== 'ship') {
          cam = createCamera('free', camposPos);
        }
        // T22.1: modo de cámara publicado (default free; &cam=ship lo fuerza).
        canvas.setAttribute('data-cam', cam.mode);
        // Nivel de flash (T5.3b): en sonda lo fuerza &flash=K; sin hook, 0.
        const probeFlash = flashValue === null ? 0 : captureFlashLevel(flashValue);
        // Sonda (T22.1b): reloj visual del disco = simTime — determinismo por ticks
        // del gate (bit-idéntico al baseline a*=0).
        visualTime = sim.state.simTime;
        const rbFrame = renderFrame(cam, probeFlash, true);
        canvas.setAttribute('data-flash', probeFlash.toFixed(3));
        // Overlays (T15.6c1): el path de sonda no corre el loop; refresco único de la capa.
        hud.updateOverlays(computeOverlays(cam, sim.state.phase));
        // Panel de física (T5.5): en sonda lo abre &phys=1 (evidencia visual).
        hud.update(telemetry(sim), presetLabel, physValue !== null && physValue !== 0,
          computeShipMarker(cam, simSnapshot(sim), CAMERA_NEUTRAL_FRAME));
        const [imgRb, maskRb] = await Promise.all([
          readTexture(gpu, rbFrame.canvasTexture, canvas.width, canvas.height, gpu.format),
          readTexture(gpu, targets.scene.texture, targets.scene.width, targets.scene.height, 'rgba16float'),
        ]);
        publishMask(imgRb, maskRb);
        canvas.setAttribute('data-probe', String(simulated));
        canvas.setAttribute('data-phase', sim.state.phase);
        canvas.setAttribute('data-preset', presetLabel === null ? '' : presetLabel);
        canvas.setAttribute('data-ready', '1');
        if (hooks.shot !== 0) {
          const url = canvas.toDataURL('image/png');
          if (typeof url === 'string' && url.startsWith('data:image/png')) {
            canvas.setAttribute('data-shot', url);
          }
        }
        return;
      }

      // --- Audio procedural (T5.4b): drone de marea + beep de warning ---
      const audio = createAudio(() => {
        const AC = window.AudioContext || window.webkitAudioContext;
        return typeof AC === 'function' ? new AC() : null;
      });
      let muted = false;

      // --- Cableado de input DOM (T4.3): eventos -> input.js puro ---
      // T22.3: keymap activo desde persistencia (best-effort: ausente/corrupto/
      // conflictivo => DEFAULT_KEYMAP; storage vacío en gates => bit-idéntico).
      const input = createInput(loadKeymap(window.localStorage));
      // Panel de control (T22.4b): F1 conmuta el overlay offline. Al conmutar se
      // libera el pointer lock (si estaba) y se limpia el input —teclas/flancos/
      // deltas no cruzan al nuevo contexto (mismo patrón que T22.1).
      // Editor (T22.5): reasignación en vivo — swap atómico del mapa activo
      // (validado en el origen: remapBinding / DEFAULT_KEYMAP), limpieza de input
      // y persistencia best-effort.
      const applyKeymap = (map) => {
        input.map = map;
        input.heldKeys.clear();
        input.pendingEdges.clear();
        input.mouseDX = 0;
        input.mouseDY = 0;
        try { saveKeymap(window.localStorage, map); } catch { /* best-effort */ }
        hudT = Number.NaN;
      };
      const panel = createPanel(document, input.map, {
        onRebind: applyKeymap,
        onReset: () => applyKeymap(DEFAULT_KEYMAP),
        // Parámetros en vivo (T22.6b): el panel lee el settings vigente y emite
        // cambios; aquí se aplica (applyParam valida/congruencia), se publica a
        // canvas/HUD y se persiste best-effort. Una edición del panel manda sobre
        // el hook URL inicial (acción explícita del usuario).
        getSettings: () => settings,
        onParam: (id, value) => {
          let next;
          try {
            next = applyParam(settings, id, value);
          } catch {
            return; // fuera de dominio: los controles acotados no lo generan
          }
          settings = next;
          spinMode = next.spin;
          canvas.setAttribute('data-spin', String(spinMode));
          canvas.setAttribute('data-bh-model', spinMode > 0 ? 'kerr' : 'schwarzschild');
          stepsValue = qualityPresetById(next.quality).steps;
          applySceneScale(qualityPresetById(next.quality).aa);
          const mp = MASS_PRESETS.find((p) => p.mSolar === next.massSun);
          if (mp !== undefined) hud.setMassPresetById(mp.id);
          try { saveSettings(window.localStorage, settings); } catch { /* best-effort */ }
          panel.refreshParams();
        },
      });
      canvas.setAttribute('data-panel', '0');
      const togglePanel = () => {
        panel.toggle();
        canvas.setAttribute('data-panel', panel.isOpen() ? '1' : '0');
        if (panel.isOpen() && typeof document.exitPointerLock === 'function') {
          document.exitPointerLock();
        }
        input.heldKeys.clear();
        input.pendingEdges.clear();
        input.mouseDX = 0;
        input.mouseDY = 0;
        hudT = Number.NaN;
      };
      // Persiste los toggles L/G/O en settings v1 (best-effort): el schema incluye
      // toggles iniciales; al recargar se conservan (los hooks URL tienen prioridad
      // sólo en el arranque de sonda).
      const persistToggles = () => {
        settings = Object.freeze({
          ...settings,
          toggles: Object.freeze({ lens: lensMode === 1, grav: gravMode === 1, overlays: overlaysOn }),
        });
        try { saveSettings(window.localStorage, settings); } catch { /* best-effort */ }
      };
      // Hook &panel=1 (T22.6b): abre el overlay al arranque (captura del gate con
      // panel visible); el loop lo congela mientras esté abierto (guard T22.4b).
      if (hooks.panel === 1) {
        panel.open();
        canvas.setAttribute('data-panel', '1');
      }
      window.addEventListener('keydown', (e) => {
        audio.ensureStarted();
        // Editor (T22.5): en modo captura la tecla se asigna (Esc cancela) y no
        // llega al input de simulación.
        if (panel.isCapturing()) {
          panel.captureKey(e.code);
          return;
        }
        // Esc cierra el panel abierto (cerrado, lo gestiona el navegador/pointer lock).
        if (panel.isOpen() && e.code === 'Escape') {
          togglePanel();
          return;
        }
        keyPress(input, e.code);
      });
      window.addEventListener('keyup', (e) => keyRelease(input, e.code));
      // Primer gesto de usuario: materializa el AudioContext (idempotente).
      window.addEventListener('pointerdown', () => audio.ensureStarted());
      // Pérdida de foco: liberar teclas sostenidas (evita thrusters pegados).
      window.addEventListener('blur', () => {
        for (const code of Array.from(input.heldKeys)) keyRelease(input, code);
      });
      canvas.addEventListener('mousemove', (e) => mouseMove(input, e.movementX || 0, e.movementY || 0));
      canvas.addEventListener('mousedown', (e) => mousePress(input, e.button, true));
      canvas.addEventListener('mouseup', (e) => mousePress(input, e.button, false));
      // Panel al puntero (T15.6c2): px CSS del puntero; null = fuera del canvas.
      let pointerPx = null;
      canvas.addEventListener('pointermove', (e) => { pointerPx = { x: e.clientX, y: e.clientY }; });
      canvas.addEventListener('pointerleave', () => { pointerPx = null; });

      // --- Canvas escalable (T4.3/T14.8): resize -> frameSize + FBOs (escena completa, bright/blur media) + viewport ---
      window.addEventListener('resize', () => {
        const size = frameSize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
        canvas.width = size.width;
        canvas.height = size.height;
        // Target HDR a resolución SSAA + bright/blur a resolución media (bind groups recreados).
        attachTargets();
      });

      // --- Loop de timestep fijo (A2/T4.2/T4.3) ---
      let accState = createAccumulator();
      let last = performance.now();
      let started = false;
      let paused = false;
      let captureFrames = null; // frames renderizados desde la captura (T5.3b); null = sin captura
      let physPanel = false; // panel de física (T5.5): visible con el flanco F
      canvas.setAttribute('data-seed', String(sim.state.seed));
      canvas.setAttribute('data-muted', '0');
      canvas.setAttribute('data-physics', '0');
      // Export (T15.6c3): estado de render + telemetry como JSON; descarga vía
      // blob/ancla si existe URL; la captura reusa el mecanismo data-shot del gate.
      const exportNow = () => {
        const payload = JSON.stringify({
          seed: sim.state.seed,
          phase: sim.state.phase,
          simTime: sim.state.simTime,
          render: { lens: lensMode, grav: gravMode, spin: spinMode, overlays: overlaysOn },
          telemetry: telemetry(sim),
        });
        canvas.setAttribute('data-export', '1');
        const url = canvas.toDataURL('image/png');
        if (typeof url === 'string' && url.startsWith('data:image/png')) {
          canvas.setAttribute('data-shot', url);
        }
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const blobUrl = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `alone-${sim.state.seed}-t${sim.state.simTime.toFixed(3)}.json`;
          a.click();
          URL.revokeObjectURL(blobUrl);
        }
      };

      const loop = (now) => {
        const frame = buildFrame(input);
        // Panel de control (T22.4b): el flanco F1 conmuta el overlay; abierto, la
        // sim se congela —sin ticks, cámara ni render (el canvas conserva el último
        // frame bajo el overlay)—, el input residual se limpia y el acumulador se
        // drena (al cerrar no salta el tiempo).
        if (frame.panelToggle) togglePanel();
        if (panel.isOpen()) {
          input.heldKeys.clear();
          input.pendingEdges.clear();
          input.mouseDX = 0;
          input.mouseDY = 0;
          last = now;
          window.requestAnimationFrame(loop);
          return;
        }
        if (frame.pause && sim.state.phase === PHASE_FLYING) paused = !paused;
        // Mute de audio (T5.4b): flanco M conmuta; estado publicado al canvas.
        if (frame.muteToggle) {
          muted = !muted;
          canvas.setAttribute('data-muted', muted ? '1' : '0');
        }
        // Panel de física (T5.5): flanco F conmuta; hudT = NaN fuerza el refresh del HUD en este frame.
        if (frame.physicsToggle) {
          physPanel = !physPanel;
          hudT = Number.NaN;
          canvas.setAttribute('data-physics', physPanel ? '1' : '0');
        }
        // Overlays geométricos (T15.6a): flanco O conmuta; estado publicado al canvas.
        if (frame.overlayToggle) {
          overlaysOn = !overlaysOn;
          canvas.setAttribute('data-overlay', overlaysOn ? '1' : '0');
          persistToggles();
        }
        // Modos de comparación (T15.6b): L conmuta cielo lensado/rectilíneo; G conmuta
        // GR/newtoniana. Estado publicado al canvas; el shader ramifica por uniform.
        if (frame.lensToggle) {
          lensMode = lensMode === 1 ? 0 : 1;
          canvas.setAttribute('data-lens', String(lensMode));
          persistToggles();
        }
        if (frame.gravToggle) {
          gravMode = gravMode === 1 ? 0 : 1;
          canvas.setAttribute('data-grav', String(gravMode));
          persistToggles();
        }
        // Export (T15.6c3): flanco E publica telemetry + captura.
        if (frame.exportToggle) exportNow();
        if (sim.state.phase === PHASE_CAPTURED && (frame.confirm || frame.restart)) {
          const newSeed = frame.confirm ? deriveSeed(sim.state.seed, 'restart') : sim.state.seed;
          sim = createSim(newSeed);
          cam = createCamera();
          canvas.setAttribute('data-seed', String(newSeed));
          paused = false;
          started = false;
          presetLabel = null; // el reinicio limpia el preset (T5.1b)
          captureFrames = null; // el reinicio limpia el flash de captura (T5.3b)
          last = now; // drena el acumulador tras el reinicio
        }
        if (frame.preset !== 0 && sim.state.phase === PHASE_FLYING) {
          const preset = ORBIT_PRESETS[frame.preset - 1];
          sim = createSim(sim.state.seed, preset.opts);
          sim = stepSim(sim, { phaseCommand: 'start' }); // arranque inmediato
          cam = createCamera();
          paused = false;
          started = true; // ya arrancada: el loop no repite 'start'
          presetLabel = preset.name;
          hudT = Number.NaN; // fuerza el refresh del HUD en este frame
          captureFrames = null; // el preset reinicia la sim: sin flash pendiente
          canvas.setAttribute('data-seed', String(sim.state.seed));
          last = now; // drena el acumulador (sin ticks dobles en este frame)
        }
        let ticks = 0;
        // Wall time del frame ≥ 0 (reloj visual T22.1b): el primer timestamp rAF puede
        // ser ANTERIOR al performance.now() de evaluación del script (vsync de Chromium).
        const elapsed = Math.max(0, (now - last) / 1000);
        if (paused) {
          last = now;
        } else {
          const adv = advanceAccumulator(accState, elapsed);
          accState = adv;
          last = now;
          ticks = adv.ticks;
          // T22.1: enrutamiento exclusivo por modo de cámara. El arranque de la órbita
          // ocurre aunque la cámara esté en libre (evita el bloqueo del toggle C en boot);
          // en free la nave sale de la ecuación: cero comandos, sin orientación, sin
          // integración y sin captura (congelada hasta volver a modo ship).
          let steps = adv.ticks;
          if (!started && steps > 0) {
            sim = stepSim(sim, { commands: NO_SHIP_COMMANDS, orient: null, phaseCommand: 'start' });
            started = true;
            steps -= 1;
          }
          if (cam.mode !== 'free') {
            const commands = toShipCommands(frame);
            // T15.8b: empuje en el marco de la mirada (actitud de cámara del frame anterior).
            const orient = basisToShipOrient(cam.basis);
            for (let i = 0; i < steps; i += 1) {
              sim = stepSim(sim, { commands, orient });
            }
          }
        }
        // Cámara (T4.7b): un solo paso por frame con los deltas de ratón ya drenados por buildFrame.
        const snapShip = simSnapshot(sim);
        const camModePrev = cam.mode;
        cam = updateCamera(cam, frame, snapShip, ticks * DT_SIM);
        // T22.1: al cambiar de modo se limpia el input — teclas/flancos/deltas del modo
        // anterior no cruzan al nuevo (sin empuje fantasma entre contextos) — y se fuerza
        // el refresh del HUD (en free la nave congelada deja simTime quieto).
        if (cam.mode !== camModePrev) {
          input.heldKeys.clear();
          input.pendingEdges.clear();
          input.mouseDX = 0;
          input.mouseDY = 0;
          hudT = Number.NaN;
        }
        canvas.setAttribute('data-cam', cam.mode);
        // Reloj visual del disco (T22.1b/U1): avanza con reloj de pared acotado a
        // MAX_TICKS_PER_FRAME·DT_SIM mientras no haya pausa — free camera (sin
        // ticks) y fase captured (simTime congelado) dejan el disco quieto sin él.
        if (!paused) {
          visualTime += Math.min(elapsed, MAX_TICKS_PER_FRAME * DT_SIM);
        }
        // Flash de captura (T5.3b): cuenta frames renderizados en captured y decae lineal; se limpia en reinicio/preset.
        if (sim.state.phase === PHASE_CAPTURED) {
          captureFrames = captureFrames === null ? 0 : captureFrames + 1;
        }
        const flashLevel = captureFrames === null ? 0 : captureFlashLevel(captureFrames);
        renderFrame(cam, flashLevel);
        canvas.setAttribute('data-flash', flashLevel.toFixed(3));
        // Overlays (T15.6a): se refrescan por frame mientras estén activos (la cámara
        // se mueve por frame); null cuando el toggle está apagado => capa oculta.
        hud.updateOverlays(computeOverlays(cam, snapShip.phase));
        // Audio (T5.4b): el drone sigue la marea del DTO; pausa y mute silencian (gain 0).
        audio.update(telemetry(sim), { paused, muted });
        // HUD throttled a HUD_UPDATE_HZ: primer frame siempre (hudT NaN) y cada HUD_INTERVAL de missionTime.
        const missionT = sim.state.simTime;
        if (Number.isNaN(hudT) || sim.state.phase !== hudPhase || Math.abs(missionT - hudT) >= HUD_INTERVAL) {
          hud.update(telemetry(sim), presetLabel, physPanel, computeShipMarker(cam, snapShip, frame));
          hudT = missionT;
          hudPhase = sim.state.phase;
        }
        // Panel al puntero (T15.6c2): rayo recto → plano del disco; solo en flying y con
        // cruce en la anilla. data-pointer expone el estado al gate.
        const probe = pointerPx === null || snapShip.phase !== PHASE_FLYING ? null
          : pointerProbe(cam.pos, cam.basis, pointerPx.x, pointerPx.y,
              window.innerWidth, window.innerHeight, spinMode);
        hud.updatePointerProbe(probe === null ? null
          : { probe, u: pointerPx.x / window.innerWidth, v: pointerPx.y / window.innerHeight });
        canvas.setAttribute('data-pointer', probe === null ? '0' : '1');
        window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(loop);
      canvas.setAttribute('data-ready', '1');
    })().catch((err) => {
      console.error(`main: error no capturado — ${String(err && err.stack ? err.stack : err)}`);
    });
  };
  __req("frontend/main.js");
})();
