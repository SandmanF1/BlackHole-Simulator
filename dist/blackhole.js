// dist/blackhole.js — generado por tools/bundle.mjs (T4.5). NO editar.
// Entrada: frontend/main.js — 25 módulo(s), orden topológico (dependientes primero).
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
  __modules["render/gl.js"] = function (__req, __exports) {
    "use strict";
    // Primitivas WebGL2 (T13.1): único módulo de src/ que toca la GPU; sin lógica de juego (cero imports).
    // GLSL ES 3.00; sin fallback a WebGL1 (fail-fast explícito: la migración es requisito del Hito 13).
    // Framebuffers de post-proceso (T14.8): RGBA16F con fallback degradado a RGBA8.

    // Contexto WebGL2 desde un canvas. attrs se reenvía tal cual a getContext.
    function createGLContext(canvas, attrs = {}) {
      if (canvas === null || typeof canvas !== 'object') {
        throw new Error(`createGLContext: canvas debe ser un objeto, recibido: ${String(canvas)}`);
      }
      if (typeof canvas.getContext !== 'function') {
        throw new Error('createGLContext: canvas sin método getContext');
      }
      if (attrs === null || typeof attrs !== 'object' || Array.isArray(attrs)) {
        throw new Error(`createGLContext: attrs debe ser un objeto, recibido: ${String(attrs)}`);
      }
      const gl = canvas.getContext('webgl2', attrs);
      if (gl === null || typeof gl !== 'object') {
        throw new Error('createGLContext: WebGL2 no disponible (navegador/GPU sin soporte webgl2)');
      }
      return gl;
    }

    // Compila un shader. Aborta con el info log del driver y libera el objeto.
    function compileShader(gl, type, source) {
      if (gl === null || typeof gl !== 'object') {
        throw new Error(`compileShader: gl debe ser un objeto, recibido: ${String(gl)}`);
      }
      if (typeof source !== 'string' || source.length === 0) {
        throw new Error(`compileShader: source debe ser un string no vacío, recibido: ${String(source)}`);
      }
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader) || '';
        gl.deleteShader(shader);
        throw new Error(`compileShader: compilación fallida — ${log}`);
      }
      return shader;
    }

    // Programa linkado desde fuentes GLSL ES; los shaders se liberan tras el link.
    function createProgram(gl, vertSource, fragSource) {
      const vert = compileShader(gl, gl.VERTEX_SHADER, vertSource);
      const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);
      const program = gl.createProgram();
      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      const ok = gl.getProgramParameter(program, gl.LINK_STATUS);
      const log = ok ? '' : gl.getProgramInfoLog(program) || '';
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      if (!ok) {
        gl.deleteProgram(program);
        throw new Error(`createProgram: link fallido — ${log}`);
      }
      return program;
    }

    // Quad a pantalla completa: 2 triángulos en el clip space [-1,1]²; datos subidos una sola vez (STATIC_DRAW).
    const QUAD_CORNERS = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);

    function createQuad(gl) {
      if (gl === null || typeof gl !== 'object') {
        throw new Error(`createQuad: gl debe ser un objeto, recibido: ${String(gl)}`);
      }
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, QUAD_CORNERS, gl.STATIC_DRAW);
      return Object.freeze({ buffer, corners: QUAD_CORNERS });
    }

    // Dibuja el quad con el atributo `attribName` del programa (default 'aPos').
    function drawQuad(gl, program, quad, attribName = 'aPos') {
      if (quad === null || typeof quad !== 'object' || quad.buffer === undefined) {
        throw new Error(`drawQuad: quad inválido (use createQuad), recibido: ${String(quad)}`);
      }
      const loc = gl.getAttribLocation(program, attribName);
      if (!(loc >= 0)) {
        throw new Error(`drawQuad: atributo '${attribName}' no encontrado en el programa`);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, quad.buffer);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Pipeline de uniforms: localizaciones resueltas una vez; set() tipado fail-fast; NaN/Infinity rechazados.
    const UNIFORM_TYPES = Object.freeze({
      f1: { glsl: 'float', size: null },
      i1: { glsl: 'int', size: null },
      v2: { glsl: 'vec2', size: 2 },
      v3: { glsl: 'vec3', size: 3 },
      v4: { glsl: 'vec4', size: 4 },
      m3: { glsl: 'mat3', size: 9 },
      m4: { glsl: 'mat4', size: 16 },
      arr: { glsl: 'float[]', size: null }, // array flotante de longitud libre (uniform1fv; T21.1c-ii-a)
    });

    function assertFiniteArray(name, value, size, type) {
      if (!Array.isArray(value) && !(value instanceof Float32Array)) {
        throw new Error(`uniform '${name}' (${type}): se esperaba array, recibido: ${String(value)}`);
      }
      if (size !== null && value.length !== size) {
        throw new Error(`uniform '${name}' (${type}): se esperaban ${size} componentes, recibidos ${value.length}`);
      }
      for (let i = 0; i < value.length; i += 1) {
        const x = value[i];
        if (!(typeof x === 'number' && Number.isFinite(x))) {
          throw new Error(`uniform '${name}' (${type}): componente ${i} no finito: ${String(x)}`);
        }
      }
    }

    function uniformPipeline(gl, program, spec) {
      if (gl === null || typeof gl !== 'object') {
        throw new Error(`uniformPipeline: gl debe ser un objeto, recibido: ${String(gl)}`);
      }
      if (program === null || typeof program !== 'object') {
        throw new Error(`uniformPipeline: programa inválido, recibido: ${String(program)}`);
      }
      if (spec === null || typeof spec !== 'object' || Array.isArray(spec)) {
        throw new Error(`uniformPipeline: spec debe ser un objeto {nombre: tipo}, recibido: ${String(spec)}`);
      }
      const locations = Object.create(null);
      const types = Object.create(null);
      for (const [name, type] of Object.entries(spec)) {
        if (!Object.hasOwn(UNIFORM_TYPES, type)) {
          throw new Error(`uniformPipeline: tipo desconocido '${type}' para '${name}' (esperados: ${Object.keys(UNIFORM_TYPES).join('|')})`);
        }
        types[name] = type;
        locations[name] = gl.getUniformLocation(program, name);
      }
      const names = Object.freeze(Object.keys(spec));

      function set(name, value) {
        if (!Object.hasOwn(types, name)) {
          throw new Error(`uniformPipeline: uniform '${name}' no declarado en la spec`);
        }
        const type = types[name];
        const loc = locations[name];
        if (loc === null || loc === undefined) {
          throw new Error(`uniformPipeline: '${name}' optimizado fuera del programa (localización null)`);
        }
        const meta = UNIFORM_TYPES[type];
        switch (type) {
          case 'f1': {
            if (!(typeof value === 'number' && Number.isFinite(value))) {
              throw new Error(`uniform '${name}' (f1): se esperaba número finito, recibido: ${String(value)}`);
            }
            gl.uniform1f(loc, value);
            break;
          }
          case 'i1': {
            if (!(typeof value === 'number' && Number.isInteger(value))) {
              throw new Error(`uniform '${name}' (i1): se esperaba entero, recibido: ${String(value)}`);
            }
            gl.uniform1i(loc, value);
            break;
          }
          default: {
            assertFiniteArray(name, value, meta.size, type);
            if (type === 'v2') gl.uniform2fv(loc, value);
            else if (type === 'v3') gl.uniform3fv(loc, value);
            else if (type === 'v4') gl.uniform4fv(loc, value);
            else if (type === 'm3') gl.uniformMatrix3fv(loc, false, value);
            else if (type === 'arr') gl.uniform1fv(loc, value); // array flotante de longitud libre (T21.1c-ii-a)
            else gl.uniformMatrix4fv(loc, false, value);
          }
        }
      }

      function use() {
        gl.useProgram(program);
      }

      return Object.freeze({ names, set, use });
    }

    // --- Framebuffers de post-proceso (T14.8) ---
    // RGBA16F renderable con EXT_color_buffer_float (o EXT_color_buffer_half_float);
    // el filtrado LINEAR de 16F es núcleo de WebGL2. Sin extensión: fallback RGBA8
    // (HDR se recorta a [0,1]; el bloom y la máscara de sombra siguen operativos).

    function assertFramebufferSize(width, height) {
      if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
        throw new Error(`framebuffer: dimensiones inválidas (${String(width)}×${String(height)})`);
      }
    }

    // Crea { fb, tex, width, height, hdr }: textura RGBA + FBO completo. Fail-fast si el FBO no queda COMPLETE.
    function createFramebuffer(gl, width, height) {
      if (gl === null || typeof gl !== 'object') {
        throw new Error(`createFramebuffer: gl debe ser un objeto, recibido: ${String(gl)}`);
      }
      assertFramebufferSize(width, height);
      const ext = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
      const hdr = ext !== null;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (hdr) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteTexture(tex);
        gl.deleteFramebuffer(fb);
        throw new Error(`createFramebuffer: framebuffer incompleto (status 0x${status.toString(16)})`);
      }
      return { fb, tex, width, height, hdr };
    }

    // Reasigna la textura del FBO a nuevas dimensiones (mismo objeto { fb, tex }).
    function resizeFramebuffer(gl, fbo, width, height) {
      if (fbo === null || typeof fbo !== 'object' || fbo.tex === undefined || fbo.fb === undefined) {
        throw new Error(`resizeFramebuffer: fbo inválido (use createFramebuffer), recibido: ${String(fbo)}`);
      }
      assertFramebufferSize(width, height);
      gl.bindTexture(gl.TEXTURE_2D, fbo.tex);
      if (fbo.hdr) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      fbo.width = width;
      fbo.height = height;
    }
    __exports["createGLContext"] = createGLContext;
    __exports["compileShader"] = compileShader;
    __exports["createProgram"] = createProgram;
    __exports["createQuad"] = createQuad;
    __exports["drawQuad"] = drawQuad;
    __exports["uniformPipeline"] = uniformPipeline;
    __exports["createFramebuffer"] = createFramebuffer;
    __exports["resizeFramebuffer"] = resizeFramebuffer;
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
        throw new Error('drawFrame: pipeline inválido (use createUniformPipeline de gl.js)');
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
  __modules["frontend/keymap.js"] = function (__req, __exports) {
    "use strict";
    // Keymap puro (T22.2a): fuente única de las tablas de mapeo (input.js las
    // re-exporta por compatibilidad — contrato de controles bit-idéntico), tabla de
    // acciones con labels ES, detección de conflictos, validación, serialización
    // versionada determinista y persistencia inyectable. Capa pura (A1): sin DOM;
    // storage = {getItem,setItem}.

    const KEYMAP_VERSION = 1;
    const KEYMAP_STORAGE_KEY = 'alone.keymap.v1';

    // --- Tablas de mapeo congeladas (contrato de controles, AGENTS.md) ---
    // T11.2a: las flechas pasan de propulsores a cámara (redundancia del ratón);
    // WASD/Space siguen siendo los propulsores.
    const THRUST_KEYS = Object.freeze({
      KeyW: Object.freeze({ axis: 'thrustForward', sign: 1 }),
      KeyS: Object.freeze({ axis: 'thrustForward', sign: -1 }),
      KeyA: Object.freeze({ axis: 'thrustLeft', sign: 1 }),
      KeyD: Object.freeze({ axis: 'thrustLeft', sign: -1 }),
      Space: Object.freeze({ axis: 'thrustUp', sign: 1 }),
      KeyX: Object.freeze({ axis: 'thrustUp', sign: -1 }), // T15.8a: abajo
    });

    // Flechas = cámara libre (mismo espacio de deltas que el ratón: +camYaw mira a
    // +right, +camPitch mira abajo; camera.js los integra con CAM_KEY_RATE·dt).
    const CAM_KEY_BINDINGS = Object.freeze({
      ArrowUp: Object.freeze({ axis: 'camPitch', sign: -1 }),
      ArrowDown: Object.freeze({ axis: 'camPitch', sign: 1 }),
      ArrowLeft: Object.freeze({ axis: 'camYaw', sign: -1 }),
      ArrowRight: Object.freeze({ axis: 'camYaw', sign: 1 }),
    });

    // Brake: Shift izquierdo o derecho (nivel 1 mientras estén oprimidos).
    const BRAKE_KEYS = Object.freeze(['ShiftLeft', 'ShiftRight']);

    // --- Teclas de flanco (UNA vez por pulsación física; se consumen en buildFrame) ---
    const EDGE_KEYS = Object.freeze({
      KeyC: 'cameraToggle',
      KeyP: 'pause',
      Enter: 'confirm',
      KeyR: 'restart',
      Digit1: 'preset1',
      Digit2: 'preset2',
      Digit3: 'preset3',
      Digit4: 'preset4',
      KeyM: 'muteToggle',
      KeyF: 'physicsToggle',
      KeyO: 'overlayToggle',
      KeyL: 'lensToggle',
      KeyG: 'gravToggle',
      KeyE: 'exportToggle',
      // T22.4a: apertura/cierre del panel de control (default F1; editable T22.5).
      F1: 'panelToggle',
    });

    // Conjuntos válidos derivados de las tablas de arriba (fuente única).
    const AXIS_NAMES = Object.freeze([...new Set([
      ...Object.values(THRUST_KEYS), ...Object.values(CAM_KEY_BINDINGS),
    ].map((b) => b.axis))]);
    const EDGE_ACTIONS = Object.freeze([...new Set(Object.values(EDGE_KEYS))]);

    // Default derivado: axes = code -> {axis, sign}; brake = códigos; edges = code -> acción.
    const DEFAULT_KEYMAP = Object.freeze({
      version: KEYMAP_VERSION,
      axes: Object.freeze({
        ...Object.fromEntries(Object.entries(THRUST_KEYS).map(([c, b]) => [c, Object.freeze({ axis: b.axis, sign: b.sign })])),
        ...Object.fromEntries(Object.entries(CAM_KEY_BINDINGS).map(([c, b]) => [c, Object.freeze({ axis: b.axis, sign: b.sign })])),
      }),
      brake: Object.freeze([...BRAKE_KEYS]),
      edges: Object.freeze({ ...EDGE_KEYS }),
    });

    // Acciones para la UI del panel (T22.4/T22.5): una entrada por binding físico.
    // kind 'axis' = nivel firmado [-1,1]; 'brake' = nivel 1 mientras sostengan;
    // 'edge' = flanco único por pulsación. WASD/Space/X son duales: empuje en modo
    // ship y traslación de cámara en modo free (el enrutamiento vive en main.js, T22.1).
    const KEYMAP_ACTIONS = Object.freeze([
      Object.freeze({ id: 'thrust-forward', label: 'Vuelo: adelante', kind: 'axis', code: 'KeyW', axis: 'thrustForward', sign: 1 }),
      Object.freeze({ id: 'thrust-back', label: 'Vuelo: atrás', kind: 'axis', code: 'KeyS', axis: 'thrustForward', sign: -1 }),
      Object.freeze({ id: 'thrust-left', label: 'Vuelo: izquierda', kind: 'axis', code: 'KeyA', axis: 'thrustLeft', sign: 1 }),
      Object.freeze({ id: 'thrust-right', label: 'Vuelo: derecha', kind: 'axis', code: 'KeyD', axis: 'thrustLeft', sign: -1 }),
      Object.freeze({ id: 'thrust-up', label: 'Vuelo: arriba', kind: 'axis', code: 'Space', axis: 'thrustUp', sign: 1 }),
      Object.freeze({ id: 'thrust-down', label: 'Vuelo: abajo', kind: 'axis', code: 'KeyX', axis: 'thrustUp', sign: -1 }),
      Object.freeze({ id: 'brake', label: 'Freno', kind: 'brake', codes: Object.freeze(['ShiftLeft', 'ShiftRight']) }),
      Object.freeze({ id: 'cam-look-up', label: 'Cámara: mirar arriba', kind: 'axis', code: 'ArrowUp', axis: 'camPitch', sign: -1 }),
      Object.freeze({ id: 'cam-look-down', label: 'Cámara: mirar abajo', kind: 'axis', code: 'ArrowDown', axis: 'camPitch', sign: 1 }),
      Object.freeze({ id: 'cam-look-left', label: 'Cámara: girar a la izquierda', kind: 'axis', code: 'ArrowLeft', axis: 'camYaw', sign: -1 }),
      Object.freeze({ id: 'cam-look-right', label: 'Cámara: girar a la derecha', kind: 'axis', code: 'ArrowRight', axis: 'camYaw', sign: 1 }),
      Object.freeze({ id: 'camera-toggle', label: 'Cambiar cámara (nave/libre)', kind: 'edge', code: 'KeyC', action: 'cameraToggle' }),
      Object.freeze({ id: 'pause', label: 'Pausa', kind: 'edge', code: 'KeyP', action: 'pause' }),
      Object.freeze({ id: 'confirm', label: 'Confirmar (tras captura)', kind: 'edge', code: 'Enter', action: 'confirm' }),
      Object.freeze({ id: 'restart', label: 'Reiniciar', kind: 'edge', code: 'KeyR', action: 'restart' }),
      Object.freeze({ id: 'preset-1', label: 'Preset órbita 1 (circular)', kind: 'edge', code: 'Digit1', action: 'preset1' }),
      Object.freeze({ id: 'preset-2', label: 'Preset órbita 2 (elíptica)', kind: 'edge', code: 'Digit2', action: 'preset2' }),
      Object.freeze({ id: 'preset-3', label: 'Preset órbita 3 (hiperbólica)', kind: 'edge', code: 'Digit3', action: 'preset3' }),
      Object.freeze({ id: 'preset-4', label: 'Preset órbita 4 (caída radial)', kind: 'edge', code: 'Digit4', action: 'preset4' }),
      Object.freeze({ id: 'mute', label: 'Silenciar audio', kind: 'edge', code: 'KeyM', action: 'muteToggle' }),
      Object.freeze({ id: 'physics-panel', label: 'Panel de física', kind: 'edge', code: 'KeyF', action: 'physicsToggle' }),
      Object.freeze({ id: 'overlays', label: 'Overlays geométricos', kind: 'edge', code: 'KeyO', action: 'overlayToggle' }),
      Object.freeze({ id: 'lens', label: 'Cielo lensado/rectilíneo', kind: 'edge', code: 'KeyL', action: 'lensToggle' }),
      Object.freeze({ id: 'gravity', label: 'Gravedad GR/newtoniana', kind: 'edge', code: 'KeyG', action: 'gravToggle' }),
      Object.freeze({ id: 'export', label: 'Exportar estado', kind: 'edge', code: 'KeyE', action: 'exportToggle' }),
      Object.freeze({ id: 'panel', label: 'Panel de control', kind: 'edge', code: 'F1', action: 'panelToggle' }),
    ]);

    const isCode = (c) => typeof c === 'string' && c.length > 0;

    // Validación estricta de forma (lanza con mensaje; no muta). Devuelve el map.
    function validateKeymap(map, where = 'keymap') {
      if (map === null || typeof map !== 'object' || Array.isArray(map)) {
        throw new Error(`${where}: keymap debe ser un objeto, recibido: ${String(map)}`);
      }
      if (map.version !== KEYMAP_VERSION) {
        throw new Error(`${where}: version esperada ${KEYMAP_VERSION}, recibida: ${String(map.version)}`);
      }
      for (const key of Object.keys(map)) {
        if (!['version', 'axes', 'brake', 'edges'].includes(key)) {
          throw new Error(`${where}: clave desconocida '${key}'`);
        }
      }
      if (map.axes === null || typeof map.axes !== 'object' || Array.isArray(map.axes)) {
        throw new Error(`${where}: axes debe ser un objeto`);
      }
      for (const code of Object.keys(map.axes)) {
        const b = map.axes[code];
        if (!isCode(code)) throw new Error(`${where}: código de tecla vacío en axes`);
        if (b === null || typeof b !== 'object' || !AXIS_NAMES.includes(b.axis)
            || !(b.sign === 1 || b.sign === -1)) {
          throw new Error(`${where}: binding inválido para '${code}': ${JSON.stringify(b)}`);
        }
      }
      if (!Array.isArray(map.brake) || map.brake.some((c) => !isCode(c))) {
        throw new Error(`${where}: brake debe ser un array de códigos no vacíos`);
      }
      if (map.edges === null || typeof map.edges !== 'object' || Array.isArray(map.edges)) {
        throw new Error(`${where}: edges debe ser un objeto`);
      }
      for (const code of Object.keys(map.edges)) {
        if (!isCode(code) || !EDGE_ACTIONS.includes(map.edges[code])) {
          throw new Error(`${where}: edge inválido para '${code}': ${String(map.edges[code])}`);
        }
      }
      return map;
    }

    // Conflictos: un código usado en dos secciones (axes/brake/edges) o repetido en
    // brake. Default limpio; el editor (T22.5) lo usa al reasignar.
    function findConflicts(map) {
      validateKeymap(map, 'findConflicts');
      const seen = new Map();
      const out = [];
      const note = (code, section) => {
        const prev = seen.get(code);
        if (prev === undefined) seen.set(code, section);
        else out.push(Object.freeze({ code, sections: Object.freeze([prev, section]) }));
      };
      for (const code of Object.keys(map.axes)) note(code, 'axes');
      for (const code of map.brake) note(code, 'brake');
      for (const code of Object.keys(map.edges)) note(code, 'edges');
      return Object.freeze(out);
    }

    // Serialización determinista: claves ordenadas (mismo map => mismo string).
    function serializeKeymap(map) {
      validateKeymap(map, 'serializeKeymap');
      const axes = {};
      for (const code of Object.keys(map.axes).sort()) axes[code] = map.axes[code];
      const edges = {};
      for (const code of Object.keys(map.edges).sort()) edges[code] = map.edges[code];
      return JSON.stringify({
        version: KEYMAP_VERSION,
        axes,
        brake: [...map.brake].sort(),
        edges,
      });
    }

    // Parseo estricto: JSON válido + forma + versión; devuelve map congelado nuevo.
    function parseKeymap(json) {
      if (typeof json !== 'string') {
        throw new Error(`parseKeymap: se esperaba string, recibido: ${String(json)}`);
      }
      let data;
      try {
        data = JSON.parse(json);
      } catch (err) {
        throw new Error(`parseKeymap: JSON inválido: ${String(err.message ?? err)}`);
      }
      if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('parseKeymap: la raíz del JSON debe ser un objeto');
      }
      for (const key of Object.keys(data)) {
        if (!['version', 'axes', 'brake', 'edges'].includes(key)) {
          throw new Error(`parseKeymap: clave desconocida '${key}'`);
        }
      }
      const map = Object.freeze({
        version: data.version,
        axes: Object.freeze(data.axes !== null && typeof data.axes === 'object' && !Array.isArray(data.axes)
          ? Object.fromEntries(Object.entries(data.axes).map(([c, b]) => [c, Object.freeze({ ...(b ?? {}) })]))
          : data.axes),
        brake: Array.isArray(data.brake) ? Object.freeze([...data.brake]) : data.brake,
        edges: Object.freeze(data.edges !== null && typeof data.edges === 'object' && !Array.isArray(data.edges)
          ? { ...data.edges } : data.edges),
      });
      validateKeymap(map, 'parseKeymap');
      return map;
    }

    // Persistencia inyectable (sin DOM): load es best-effort (cualquier fallo =>
    // default; un mapa con conflictos persistido se descarta — createInput lo
    // rechazaría y el arranque no debe poder morir por storage); save valida forma
    // Y conflictos antes de escribir y reporta éxito.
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

    // Reasignación pura (T22.5): devuelve un map NUEVO congelado con la acción
    // reasignada al código dado; el original no se muta. Semántica por kind:
    // 'axis' => la acción queda enlazada SOLO a `code` (se retiran los códigos del
    // par axis+sign y el destino si portaba otro binding); 'brake' => la lista
    // brake queda enlazada solo a `code`; 'edge' => `code` pasa a portar la acción
    // (si portaba otra, esa acción se queda sin ese código). Acción/código
    // inválidos o conflicto resultante => throw (el editor lo muestra; saveKeymap
    // rechazaría persistirlo).
    function remapBinding(map, actionId, code) {
      validateKeymap(map, 'remapBinding');
      if (typeof actionId !== 'string' || actionId.length === 0) {
        throw new Error(`remapBinding: actionId debe ser string no vacío, recibido: ${String(actionId)}`);
      }
      if (typeof code !== 'string' || code.length === 0) {
        throw new Error(`remapBinding: code debe ser string no vacío, recibido: ${String(code)}`);
      }
      const action = KEYMAP_ACTIONS.find((a) => a.id === actionId);
      if (action === undefined) {
        throw new Error(`remapBinding: acción desconocida '${actionId}'`);
      }
      const axes = {};
      for (const [c, b] of Object.entries(map.axes)) axes[c] = { ...b };
      const edges = { ...map.edges };
      let brake = [...map.brake];
      if (action.kind === 'axis') {
        for (const c of Object.keys(axes)) {
          if ((axes[c].axis === action.axis && axes[c].sign === action.sign) || c === code) {
            delete axes[c];
          }
        }
        axes[code] = { axis: action.axis, sign: action.sign };
      } else if (action.kind === 'brake') {
        brake = [code];
      } else {
        for (const c of Object.keys(edges)) {
          if (edges[c] === action.action || c === code) delete edges[c];
        }
        edges[code] = action.action;
      }
      const next = Object.freeze({
        version: KEYMAP_VERSION,
        axes: Object.freeze(Object.fromEntries(Object.entries(axes).map(([c, b]) => [c, Object.freeze(b)]))),
        brake: Object.freeze(brake),
        edges: Object.freeze(edges),
      });
      validateKeymap(next, 'remapBinding');
      const conflicts = findConflicts(next);
      if (conflicts.length > 0) {
        throw new Error(`remapBinding: conflicto al reasignar '${actionId}' a '${code}': `
          + conflicts.map((c) => `${c.code} (${c.sections.join('/')})`).join('; '));
      }
      return next;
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
    __exports["loadKeymap"] = loadKeymap;
    __exports["saveKeymap"] = saveKeymap;
    __exports["remapBinding"] = remapBinding;
  };
  __modules["frontend/settings.js"] = function (__req, __exports) {
    "use strict";
    // Settings puro (T22.2b): schema v1 de parámetros de simulación/display —
    // bhModel (Schwarzschild/Kerr), spin a*, masa de display M☉, calidad de render
    // y toggles iniciales (lentes/gravedad/overlays). Serialización determinista
    // versionada y persistencia inyectable (storage = {getItem,setItem}, sin DOM).
    // Defaults = contrato vigente: Schwarzschild a*=0, masa display 1 M☉, calidad
    // 'media' (RENDER_STEPS pasos, SSAA 1 — gate bit-idéntico).
    const {KERR_A_STAR, KERR_A_STAR_MAX, DISPLAY_MASS_SUN, QUALITY_PRESETS} = __req('physics/config.js');

    const SETTINGS_VERSION = 1;
    const SETTINGS_STORAGE_KEY = 'alone.settings.v1';

    // Modelos de BH soportados (T22.6 los conecta al spin vivo del loop).
    const BH_MODELS = Object.freeze(['schwarzschild', 'kerr']);

    // Toggles persistibles y sus claves exactas (schema cerrado).
    const TOGGLE_KEYS = Object.freeze(['lens', 'grav', 'overlays']);

    // Default congelado profundamente: satisface el invariante cruzado
    // bhModel 'schwarzschild' ⇒ spin === 0 y la calidad 'media' del gate.
    const DEFAULT_SETTINGS = Object.freeze({
      version: SETTINGS_VERSION,
      bhModel: 'schwarzschild',
      spin: KERR_A_STAR,
      massSun: DISPLAY_MASS_SUN,
      quality: 'media',
      toggles: Object.freeze({ lens: true, grav: true, overlays: false }),
    });

    const isPlainObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

    // Validación estricta de forma + rangos + invariante cruzado (lanza con mensaje;
    // no muta). Dominio declarado: spin ∈ [0, KERR_A_STAR_MAX] (tope no-extremal,
    // T20.1); massSun > 0 finito (sin tope superior: los presets son sugerencias).
    function validateSettings(s, where = 'settings') {
      if (!isPlainObject(s)) {
        throw new Error(`${where}: settings debe ser un objeto, recibido: ${String(s)}`);
      }
      if (s.version !== SETTINGS_VERSION) {
        throw new Error(`${where}: version esperada ${SETTINGS_VERSION}, recibida: ${String(s.version)}`);
      }
      for (const key of Object.keys(s)) {
        if (!['version', 'bhModel', 'spin', 'massSun', 'quality', 'toggles'].includes(key)) {
          throw new Error(`${where}: clave desconocida '${key}'`);
        }
      }
      for (const key of ['version', 'bhModel', 'spin', 'massSun', 'quality', 'toggles']) {
        if (!Object.hasOwn(s, key)) throw new Error(`${where}: falta la clave '${key}'`);
      }
      if (!BH_MODELS.includes(s.bhModel)) {
        throw new Error(`${where}: bhModel inválido '${String(s.bhModel)}' (esperado ${BH_MODELS.join('|')})`);
      }
      if (typeof s.spin !== 'number' || !Number.isFinite(s.spin) || s.spin < 0 || s.spin > KERR_A_STAR_MAX) {
        throw new Error(`${where}: spin debe ser finito en [0, ${KERR_A_STAR_MAX}], recibido: ${String(s.spin)}`);
      }
      // Invariante cruzado: el selector Schwarzschild significa a*=0 (rama explícita).
      if (s.bhModel === 'schwarzschild' && s.spin !== 0) {
        throw new Error(`${where}: bhModel 'schwarzschild' exige spin === 0, recibido: ${String(s.spin)}`);
      }
      if (typeof s.massSun !== 'number' || !Number.isFinite(s.massSun) || s.massSun <= 0) {
        throw new Error(`${where}: massSun debe ser finito y > 0, recibido: ${String(s.massSun)}`);
      }
      if (!QUALITY_PRESETS.some((p) => p.id === s.quality)) {
        throw new Error(`${where}: quality inválido '${String(s.quality)}' (esperado ${QUALITY_PRESETS.map((p) => p.id).join('|')})`);
      }
      if (!isPlainObject(s.toggles)) {
        throw new Error(`${where}: toggles debe ser un objeto`);
      }
      for (const key of Object.keys(s.toggles)) {
        if (!TOGGLE_KEYS.includes(key)) {
          throw new Error(`${where}: toggle desconocido '${key}' (esperados ${TOGGLE_KEYS.join('|')})`);
        }
        if (typeof s.toggles[key] !== 'boolean') {
          throw new Error(`${where}: toggles.${key} debe ser booleano, recibido: ${String(s.toggles[key])}`);
        }
      }
      for (const key of TOGGLE_KEYS) {
        if (!Object.hasOwn(s.toggles, key)) throw new Error(`${where}: falta toggles.${key}`);
      }
      return s;
    }

    // Resolución de preset de calidad por id (T22.6 la consume para steps/aa).
    function qualityPresetById(id) {
      const preset = QUALITY_PRESETS.find((p) => p.id === id);
      if (preset === undefined) {
        throw new Error(`qualityPresetById: id desconocido '${String(id)}'`);
      }
      return preset;
    }

    // Serialización determinista: claves en orden fijo (mismos settings => mismo string).
    function serializeSettings(s) {
      validateSettings(s, 'serializeSettings');
      return JSON.stringify({
        version: s.version,
        bhModel: s.bhModel,
        spin: s.spin,
        massSun: s.massSun,
        quality: s.quality,
        toggles: { lens: s.toggles.lens, grav: s.toggles.grav, overlays: s.toggles.overlays },
      });
    }

    // Parseo estricto: JSON válido + raíz objeto + claves conocidas + forma +
    // versión; devuelve settings congelado nuevo.
    function parseSettings(json) {
      if (typeof json !== 'string') {
        throw new Error(`parseSettings: se esperaba string, recibido: ${String(json)}`);
      }
      let data;
      try {
        data = JSON.parse(json);
      } catch (err) {
        throw new Error(`parseSettings: JSON inválido: ${String(err.message ?? err)}`);
      }
      if (!isPlainObject(data)) {
        throw new Error('parseSettings: la raíz del JSON debe ser un objeto');
      }
      for (const key of Object.keys(data)) {
        if (!['version', 'bhModel', 'spin', 'massSun', 'quality', 'toggles'].includes(key)) {
          throw new Error(`parseSettings: clave desconocida '${key}'`);
        }
      }
      const toggles = isPlainObject(data.toggles) ? { ...data.toggles } : data.toggles;
      const s = Object.freeze({
        version: data.version,
        bhModel: data.bhModel,
        spin: data.spin,
        massSun: data.massSun,
        quality: data.quality,
        toggles: Object.freeze(toggles),
      });
      validateSettings(s, 'parseSettings');
      return s;
    }

    // Persistencia inyectable (sin DOM): load es best-effort (cualquier fallo =>
    // default); save valida antes de escribir y reporta éxito.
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
      validateSettings(s, 'saveSettings');
      try {
        storage.setItem(SETTINGS_STORAGE_KEY, serializeSettings(s));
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
  __modules["frontend/panel.js"] = function (__req, __exports) {
    "use strict";
    // Panel de control (T22.4a): contenido y modelo PURS — sin DOM (A1). El DOM lo
    // cablea hud.js/main.js (T22.4b). Fuentes: KEYMAP_ACTIONS del keymap activo +
    // texto estático ES. Todo congelado y determinista (misma entrada => misma salida).
    const {KEYMAP_ACTIONS, validateKeymap} = __req('frontend/keymap.js');
    // T22.6a: contrato de settings (masa/calidad/spin), masas canónicas y calidades.
    const {BH_MODELS, validateSettings, qualityPresetById} = __req('frontend/settings.js');
    const {MASS_PRESETS} = __req('physics/units.js');
    const {QUALITY_PRESETS, KERR_A_STAR_MAX} = __req('physics/config.js');

    // Pestañas del panel y sus etiquetas (orden = orden de la UI).
    const PANEL_TABS = Object.freeze(['controles', 'instrucciones', 'parametros']);
    const PANEL_TAB_LABELS = Object.freeze({
      controles: 'Controles',
      instrucciones: 'Instrucciones',
      parametros: 'Parámetros',
    });

    // --- Nombres legibles ES de códigos físicos (tabla cerrada + fallback) ---
    const LETTER_NAMES = Object.freeze(Object.fromEntries(
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => [`Key${ch}`, ch]),
    ));
    const DIGIT_NAMES = Object.freeze(Object.fromEntries(
      '0123456789'.split('').map((ch) => [`Digit${ch}`, ch]),
    ));
    const FUNCTION_NAMES = Object.freeze(Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, `F${i + 1}`]),
    ));
    const SPECIAL_NAMES = Object.freeze({
      Space: 'Espacio',
      ShiftLeft: 'Mayús izq.', ShiftRight: 'Mayús der.',
      ControlLeft: 'Ctrl izq.', ControlRight: 'Ctrl der.',
      AltLeft: 'Alt izq.', AltRight: 'Alt der.',
      Enter: 'Intro', Escape: 'Esc', Tab: 'Tab', Backspace: 'Retroceso',
      ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    });

    // Tabla completa congelada (merge único en carga; keyName no asigna por llamada).
    const KEY_NAMES = Object.freeze({
      ...LETTER_NAMES, ...DIGIT_NAMES, ...FUNCTION_NAMES, ...SPECIAL_NAMES,
    });

    // Código físico -> nombre presentable. Fallback determinista: se quita el
    // prefijo conocido (Key/Digit/Arrow/Numpad) y se devuelve la cola; si no, el
    // código tal cual. Lanza con code no-string o vacío (fail-fast, como input.js).
    function keyName(code) {
      if (typeof code !== 'string' || code.length === 0) {
        throw new Error(`keyName: code debe ser string no vacío, recibido: ${String(code)}`);
      }
      if (Object.hasOwn(KEY_NAMES, code)) return KEY_NAMES[code];
      for (const prefix of ['Key', 'Digit', 'Arrow', 'Numpad']) {
        if (code.startsWith(prefix) && code.length > prefix.length) return code.slice(prefix.length);
      }
      return code;
    }

    // Categoría de agrupación derivada del id de la acción (para el DOM):
    // thrust/brake => vuelo; cam-look => cámara; el resto (camera-toggle, pausa,
    // presets, toggles, panel, export) => ui.
    function actionCategory(action) {
      if (action.id.startsWith('thrust') || action.id === 'brake') return 'vuelo';
      if (action.id.startsWith('cam-')) return 'camara';
      return 'ui';
    }

    // Tabla de controles derivada del keymap activo: una fila por acción de
    // KEYMAP_ACTIONS, con las teclas ACTUALES resueltas desde el map (reasignadas
    // incluidas). keys = nombres legibles unidos por ' / '; sin binding => '—'.
    // Filas y objetos congelados; orden = orden de KEYMAP_ACTIONS (determinista).
    function buildControlsTable(map) {
      validateKeymap(map, 'buildControlsTable');
      const rows = KEYMAP_ACTIONS.map((action) => {
        let codes;
        if (action.kind === 'axis') {
          codes = Object.keys(map.axes)
            .filter((c) => map.axes[c].axis === action.axis && map.axes[c].sign === action.sign);
        } else if (action.kind === 'brake') {
          codes = [...map.brake];
        } else {
          codes = Object.keys(map.edges).filter((c) => map.edges[c] === action.action);
        }
        const sorted = [...codes].sort();
        return Object.freeze({
          id: action.id,
          label: action.label,
          category: actionCategory(action),
          kind: action.kind,
          keys: sorted.length === 0 ? '—' : sorted.map(keyName).join(' / '),
          bound: sorted.length > 0,
        });
      });
      return Object.freeze(rows);
    }

    // Secciones de instrucciones (texto ES estático, congelado). La tabla de
    // controles va aparte (buildControlsTable) porque depende del keymap activo.
    const INSTRUCTIONS = Object.freeze([
      Object.freeze({
        id: 'mision',
        title: 'Misión',
        body: 'Pilota una sonda en órbita alrededor de un agujero negro. Ajusta tu '
          + 'trayectoria con los propulsores, administra el combustible y observa el '
          + 'lensaje gravitatorio y el disco de acreción sin cruzar el horizonte de '
          + 'sucesos. Los presets 1–4 colocan órbitas de ejemplo (circular, elíptica, '
          + 'hiperbólica y caída radial).',
      }),
      Object.freeze({
        id: 'camaras',
        title: 'Cámaras: nave y libre',
        body: 'Dos modos de cámara. NAVE (ship): la cámara persigue y apunta a la sonda '
          + 'y los controles vuelan la nave. LIBRE (free): la cámara se mueve de forma '
          + 'independiente con el ratón y las flechas; la sonda sale de la ecuación '
          + '(queda congelada) hasta que vuelves al modo nave. Conmuta con la tecla de '
          + 'cambiar cámara.',
      }),
      Object.freeze({
        id: 'toggles',
        title: 'Comparaciones y capas',
        body: 'Alterna cielo lensado vs rectilíneo, gravedad relativista vs newtoniana, '
          + 'overlays geométricos (horizonte, ISCO, esfera de fotones), el panel de '
          + 'física con telemetría, exporta el estado y silencia el audio. Tras una '
          + 'captura puedes confirmar para reiniciar con otra semilla o reiniciar la '
          + 'misma órbita.',
      }),
      Object.freeze({
        id: 'unidades',
        title: 'Unidades',
        body: 'El interior integra en unidades geométricas (G = c = 1) con masa M = 1. '
          + 'El display convierte a km y segundos según la masa de display (1 M☉ por '
          + 'defecto): distancias en radios Schwarzschild r_s (r_s = 2M; ≈ 2.95 km por '
          + 'masa solar) y en unidades de M; duraciones en segundos de trayectoria '
          + '(GM/c³). El horizonte de Schwarzschild está en r = 2M y el ISCO en 6M.',
      }),
    ]);

    // Devuelve las secciones de instrucciones congeladas (determinista: siempre el
    // mismo contenido). El DOM las combina con buildControlsTable(keymapActivo).
    function buildInstructions() {
      return INSTRUCTIONS;
    }

    // --- T22.6a: modelo puro de parámetros (pestaña Parámetros) ---
    // Fuentes puras: settings.js (contrato schema v1), units.js (masas canónicas),
    // config.js (calidades + tope a*). El DOM (hud.js, T22.6b) consume esta
    // descripción; la aplicación de cambios es applyParam (puro, sin mutación).

    // Etiquetas ES de los modelos (BH_MODELS). a* = 0 siempre es geometría
    // Schwarzschild: la rama del shader se conmuta por uSpin, no por el label.
    const MODEL_LABELS = Object.freeze({
      schwarzschild: 'Schwarzschild (a* = 0)',
      kerr: 'Kerr (a* > 0)',
    });

    // Presets de a* (anclajes de literatura); el tope se deriva de config
    // (KERR_A_STAR_MAX, no-extremal por estabilidad numérica).
    const SPIN_PRESETS = Object.freeze([
      Object.freeze({ value: 0, label: '0 — Schwarzschild' }),
      Object.freeze({ value: 0.5, label: '0.5' }),
      Object.freeze({ value: 0.9, label: '0.9' }),
      Object.freeze({ value: 0.998, label: '0.998 — Thorne' }),
      Object.freeze({ value: KERR_A_STAR_MAX, label: `${KERR_A_STAR_MAX} — tope` }),
    ]);

    // Descripción congelada y determinista de la pestaña Parámetros: modelos,
    // spin (presets + rango del slider), masas de display y calidades de render,
    // valores vigentes y snapshot de lectura. Fail-fast si settings es inválido.
    function buildParamsPanel(settings) {
      validateSettings(settings, 'buildParamsPanel');
      const q = qualityPresetById(settings.quality);
      const models = BH_MODELS.map((id) => Object.freeze({ id, label: MODEL_LABELS[id] }));
      const masses = MASS_PRESETS.map((p) => Object.freeze({
        id: p.id, label: p.label, mSolar: p.mSolar, distKpc: p.distKpc,
      }));
      const qualities = QUALITY_PRESETS.map((p) => Object.freeze({
        id: p.id, label: p.label, steps: p.steps, aa: p.aa,
      }));
      const snapshot = `Modelo: ${MODEL_LABELS[settings.bhModel]} · a* = ${settings.spin}`
        + ` · masa de display: ${settings.massSun} M☉`
        + ` · calidad: ${q.label} (${q.steps} pasos, SSAA ${q.aa})`;
      return Object.freeze({
        models: Object.freeze(models),
        spin: Object.freeze({
          presets: SPIN_PRESETS,
          min: 0,
          max: KERR_A_STAR_MAX,
          step: 0.001, // granularidad del slider = semántica &spin=NNN (3 decimales)
          value: settings.spin,
        }),
        masses: Object.freeze(masses),
        qualities: Object.freeze(qualities),
        values: Object.freeze({
          bhModel: settings.bhModel,
          spin: settings.spin,
          massSun: settings.massSun,
          quality: settings.quality,
        }),
        snapshot,
      });
    }

    // Aplicación pura de un cambio de parámetro: devuelve settings NUEVO congelado
    // (el original no se muta) que pasa validateSettings. Semántica:
    // - 'bhModel': value ∈ BH_MODELS; 'schwarzschild' fuerza spin = 0 (invariante
    //   cruzado del schema v1).
    // - 'spin': número finito; se clampea a [0, KERR_A_STAR_MAX] y redondea a 3
    //   decimales (semántica &spin=NNN). > 0 con modelo Schwarzschild ⇒ el modelo
    //   pasa a 'kerr' en el mismo paso (invariante conservada por construcción).
    // - 'massSun': número finito > 0 (sin tope superior: los presets son sugerencias).
    // - 'quality': id ∈ QUALITY_PRESETS.
    // Id desconocido o tipo/rango inválidos => throw (fail-fast).
    function applyParam(settings, id, value) {
      validateSettings(settings, 'applyParam');
      let next;
      if (id === 'bhModel') {
        if (!BH_MODELS.includes(value)) {
          throw new Error(`applyParam: bhModel inválido '${String(value)}' (esperado ${BH_MODELS.join('|')})`);
        }
        next = { ...settings, bhModel: value };
        if (value === 'schwarzschild') next = { ...next, spin: 0 };
      } else if (id === 'spin') {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new Error(`applyParam: spin debe ser número finito, recibido: ${String(value)}`);
        }
        const clamped = Math.min(KERR_A_STAR_MAX, Math.max(0, value));
        const spin = Math.round(clamped * 1000) / 1000;
        next = { ...settings, spin };
        if (spin > 0 && settings.bhModel === 'schwarzschild') {
          next = { ...next, bhModel: 'kerr' };
        }
      } else if (id === 'massSun') {
        if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
          throw new Error(`applyParam: massSun debe ser número finito > 0, recibido: ${String(value)}`);
        }
        next = { ...settings, massSun: value };
      } else if (id === 'quality') {
        if (!QUALITY_PRESETS.some((p) => p.id === value)) {
          throw new Error(`applyParam: quality inválido '${String(value)}' (esperado ${QUALITY_PRESETS.map((p) => p.id).join('|')})`);
        }
        next = { ...settings, quality: value };
      } else {
        throw new Error(`applyParam: parámetro desconocido '${String(id)}' (esperado bhModel|spin|massSun|quality)`);
      }
      const result = Object.freeze({ ...next });
      validateSettings(result, 'applyParam');
      return result;
    }

    __exports["PANEL_TABS"] = PANEL_TABS;
    __exports["PANEL_TAB_LABELS"] = PANEL_TAB_LABELS;
    __exports["keyName"] = keyName;
    __exports["buildControlsTable"] = buildControlsTable;
    __exports["buildInstructions"] = buildInstructions;
    __exports["SPIN_PRESETS"] = SPIN_PRESETS;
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
    // Capa de input (T4.1): capa PURA sin DOM — traduce teclas/ratón a comandos abstractos; sin estado de juego.

    // T22.2a/T22.3: las tablas de mapeo viven en keymap.js (fuente única pura — A1:
    // los módulos puros no importan plataforma). El input porta el mapa activo en
    // `input.map` (default DEFAULT_KEYMAP = contrato vigente bit-idéntico);
    // keymap.js además provee load/save para la persistencia (T22.5).
    const {DEFAULT_KEYMAP, validateKeymap, findConflicts} = __req('frontend/keymap.js');

    // Estado mutable del input (lo mutan keyPress/keyRelease/mouseMove/mousePress; buildFrame lo drena).
    // T22.3: `keymap` opcional (default DEFAULT_KEYMAP), validado en la construcción
    // (forma + sin conflictos) — un mapa inválido nunca llega al runtime.
    function createInput(keymap = DEFAULT_KEYMAP) {
      validateKeymap(keymap, 'createInput');
      const conflicts = findConflicts(keymap);
      if (conflicts.length > 0) {
        throw new Error(`createInput: keymap con conflictos: ${conflicts.map((c) => c.code).join(', ')}`);
      }
      return {
        heldKeys: new Set(),      // teclas físicamente oprimidas ahora
        pendingEdges: new Set(),  // acciones de flanco pendientes de consumir
        mouseDX: 0,               // delta acumulado del ratón (consumido al build)
        mouseDY: 0,
        mouseButtons: new Set(),  // botones del ratón oprimidos ahora
        map: keymap,              // T22.3: keymap activo (congelado en el origen)
      };
    }

    // T22.3: guardia ligero de que el input porta un keymap (la validación completa
    // ocurre en createInput; las funciones por frame no re-validan el mapa).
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

    // Tecla oprimida: la agrega a heldKeys; si mapea a flanco en el mapa activo, encola el flanco (aunque se suelte antes del build).
    function keyPress(input, code) {
      assertCode(code);
      if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
        throw new Error('keyPress: input inválido (use createInput)');
      }
      assertMap(input, 'keyPress');
      input.heldKeys.add(code);
      const edges = input.map.edges;
      const action = Object.hasOwn(edges, code) ? edges[code] : null;
      if (action !== null) input.pendingEdges.add(action);
    }

    // Tecla liberada: la quita de heldKeys; NO borra flancos pendientes (una pulsación siempre produce su flanco).
    function keyRelease(input, code) {
      assertCode(code);
      if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
        throw new Error('keyRelease: input inválido (use createInput)');
      }
      input.heldKeys.delete(code);
    }

    // Delta de ratón (movimiento relativo): se acumula hasta el próximo buildFrame.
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

    // Botón de ratón oprimido/soltado (button entero ≥ 0; pressed booleano).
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

    const clamp11 = (x) => (x < -1 ? -1 : x > 1 ? 1 : x);

    // Construye el frame de comandos abstractos (congelado): niveles [0,1], flancos consumidos, deltas reiniciados.
    function buildFrame(input) {
      if (input === null || typeof input !== 'object'
          || !(input.heldKeys instanceof Set) || !(input.pendingEdges instanceof Set)
          || !(input.mouseButtons instanceof Set)) {
        throw new Error('buildFrame: input inválido (use createInput)');
      }
      assertMap(input, 'buildFrame');
      const levels = { thrustForward: 0, thrustLeft: 0, thrustUp: 0, camYaw: 0, camPitch: 0 };
      // T22.3: ejes unificados del mapa activo (el default fusiona THRUST+CAM con
      // códigos disjuntos => idéntico a las dos búsquedas previas separadas).
      const axes = input.map.axes;
      for (const code of input.heldKeys) {
        const binding = Object.hasOwn(axes, code) ? axes[code] : null;
        if (binding !== null) levels[binding.axis] += binding.sign;
      }
      let brake = 0;
      for (const code of input.map.brake) {
        if (input.heldKeys.has(code)) { brake = 1; break; }
      }
      const frame = Object.freeze({
        // T15.8a: ejes de empuje firmados [-1,1] (retro-empuje S/D/X reales).
        thrustForward: clamp11(levels.thrustForward),
        thrustLeft: clamp11(levels.thrustLeft),
        thrustUp: clamp11(levels.thrustUp),
        // T11.2a: cámara por flechas — niveles [-1,1] en el espacio de deltas del
        // ratón (+camYaw => mira a +right; +camPitch => mira abajo).
        camYaw: clamp11(levels.camYaw),
        camPitch: clamp11(levels.camPitch),
        brake,
        cameraToggle: input.pendingEdges.has('cameraToggle'),
        pause: input.pendingEdges.has('pause'),
        confirm: input.pendingEdges.has('confirm'),
        restart: input.pendingEdges.has('restart'),
        muteToggle: input.pendingEdges.has('muteToggle'),
        physicsToggle: input.pendingEdges.has('physicsToggle'),
        overlayToggle: input.pendingEdges.has('overlayToggle'),
        lensToggle: input.pendingEdges.has('lensToggle'),
        gravToggle: input.pendingEdges.has('gravToggle'),
        exportToggle: input.pendingEdges.has('exportToggle'),
        // T22.4a: flanco del panel de control (default F1; el loop lo consume en T22.4b).
        panelToggle: input.pendingEdges.has('panelToggle'),
        // Preset de órbita (T5.1b): índice 1–4; 0 = ninguno; si varias caen en el mismo frame gana la mayor (determinista).
        preset: input.pendingEdges.has('preset4') ? 4
          : input.pendingEdges.has('preset3') ? 3
            : input.pendingEdges.has('preset2') ? 2
              : input.pendingEdges.has('preset1') ? 1 : 0,
        mouseDX: input.mouseDX,
        mouseDY: input.mouseDY,
        mouseButtons: Object.freeze(Array.from(input.mouseButtons).sort((a, b) => a - b)),
      });
      // Drenaje: flancos y deltas quedan consumidos (el próximo frame los ve en 0/false).
      input.pendingEdges.clear();
      input.mouseDX = 0;
      input.mouseDY = 0;
      return frame;
    }

    // Proyección del frame a los comandos del buque (los únicos 4 que acepta stepShip; las claves UI se descartan).
    function toShipCommands(frame) {
      if (frame === null || typeof frame !== 'object') {
        throw new Error(`toShipCommands: frame inválido, recibido: ${String(frame)}`);
      }
      return Object.freeze({
        thrustForward: frame.thrustForward ?? 0,
        thrustLeft: frame.thrustLeft ?? 0,
        thrustUp: frame.thrustUp ?? 0,
        brake: frame.brake ?? 0,
      });
    }

    __exports["createInput"] = createInput;
    __exports["keyPress"] = keyPress;
    __exports["keyRelease"] = keyRelease;
    __exports["mouseMove"] = mouseMove;
    __exports["mousePress"] = mousePress;
    __exports["buildFrame"] = buildFrame;
    __exports["toShipCommands"] = toShipCommands;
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
  __modules["render/shaders.js"] = function (__req, __exports) {
    "use strict";
    // Fuente canónica GLSL del fondo estelar procedural (T3.4) + referencia JS; módulo puro (A1), GLSL como TEXTO.
    const {STAR_VIS_MIN, STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_AMP_MIN, PARTICLE_SCALE, PARTICLE_OCC, PARTICLE_RADIUS, PARTICLE_AMP, VIS_BAND_MIN_NM, VIS_BAND_MAX_NM, PLANCK_QUAD_N, PLANCK_T_FLOOR, PLANCK_X_CLAMP, PLANCK_NORM_FLOOR, DISK_TEMP_NODE, DISK_TEMP_W_EDGE, DISK_TEMP_W_MID, CLOUD_FREQ, CLOUD_WARP, CLOUD_LO, CLOUD_HI, CLOUD_RHO_FLOOR, CLOUD_EMIT_NORM, DISK_ADV_RC, DISK_ADV_WCAP, HOTSPOT_N, HOTSPOT_AMP, HOTSPOT_SIGMA, HOTSPOT_SEED, DOPPLER_SIGMA, H_PLANCK, C_LIGHT, K_BOLTZ} = __req('physics/config.js');
    const {cieX, cieY, cieZ, SRGB_MATRIX_D65} = __req('physics/spectrum.js');

    const HASH_GLSL = `
    float hash13(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }
    `;

    // Capa de estrellas por celda: una candidata por celda de la rejilla esférica; devolución lineal.
    // T15.4: magnitud espectral (vis → clase M..B), radio/flujo por brillo, sin centelleo
    // (en vacío no hay centelleo atmosférico). Constantes inyectadas compile-time.
    const STAR_GLSL = `
    vec3 starLayer(vec3 dir, float density) {
      vec3 p = dir * density;
      vec3 cell = floor(p);
      vec3 f = p - cell;
      vec3 sp = vec3(hash13(cell + 11.0), hash13(cell + 27.0), hash13(cell + 43.0));
      float d = length(f - sp);
      float vis = hash13(cell + 3.0); // visibilidad 0..1: tenue M -> brillante B
      float on = step(${STAR_VIS_MIN.toFixed(3)}, vis);
      float u = (vis - ${STAR_VIS_MIN.toFixed(3)}) / ${(1 - STAR_VIS_MIN).toFixed(3)}; // 0 tenue -> 1 brillante
      float rad = ${STAR_SIZE_MAX.toFixed(4)} - (${STAR_SIZE_MAX.toFixed(4)} - ${STAR_SIZE_MIN.toFixed(4)}) * u;
      float core = 1.0 - smoothstep(0.0, rad, d);
      // Clase espectral por visibilidad normalizada: M roja -> K -> G blanca -> A -> B azul.
      vec3 tint = mix(vec3(1.00, 0.55, 0.35), vec3(1.00, 0.78, 0.55), smoothstep(0.00, 0.25, u));
      tint = mix(tint, vec3(1.00, 0.95, 0.85), smoothstep(0.25, 0.50, u));
      tint = mix(tint, vec3(0.88, 0.93, 1.00), smoothstep(0.50, 0.75, u));
      tint = mix(tint, vec3(0.72, 0.82, 1.00), smoothstep(0.75, 1.00, u));
      // Flujo ∝ brillo: las tenues son más tenues y más grandes (superficie brillante menor).
      float amp = ${STAR_AMP_MIN.toFixed(3)} + ${(1 - STAR_AMP_MIN).toFixed(3)} * u;
      return on * core * core * tint * amp;
    }
    `;

    // Nebulosa procedural sutil (T5.2): value noise trilinear de 3 octavas sobre la dirección (hash13, A3).
    const NEBULA_GLSL = `
    vec3 nebula(vec3 dir) {
      float amp = 1.0;
      float freq = 2.0;
      float norm = 0.0;
      vec3 acc = vec3(0.0);
      for (int i = 0; i < 3; i++) {
        vec3 p = dir * freq;
        vec3 c = floor(p);
        vec3 f = p - c;
        f = f * f * (3.0 - 2.0 * f); // smoothstep por eje
        float n000 = hash13(c + vec3(0.0, 0.0, 0.0) + 71.0);
        float n100 = hash13(c + vec3(1.0, 0.0, 0.0) + 71.0);
        float n010 = hash13(c + vec3(0.0, 1.0, 0.0) + 71.0);
        float n110 = hash13(c + vec3(1.0, 1.0, 0.0) + 71.0);
        float n001 = hash13(c + vec3(0.0, 0.0, 1.0) + 71.0);
        float n101 = hash13(c + vec3(1.0, 0.0, 1.0) + 71.0);
        float n011 = hash13(c + vec3(0.0, 1.0, 1.0) + 71.0);
        float n111 = hash13(c + vec3(1.0, 1.0, 1.0) + 71.0);
        float n = mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
                      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
        vec3 tint = mix(vec3(0.30, 0.40, 0.85), vec3(0.75, 0.35, 0.70), n);
        acc += amp * n * tint;
        norm += amp;
        amp *= 0.5;
        freq *= 2.0;
      }
      return acc / norm;
    }
    `;

    // Efectos de captura (T5.3b): warp radial de espaguetización + redshift; 0 en vuelo normal (baseline intacto).
    const CAPTURE_GLSL = `
    vec2 stretchNdc(vec2 ndc, float stretch) {
      float m = length(ndc);
      return ndc * (1.0 + stretch * 0.8 * (1.0 - min(m, 1.0)));
    }

    vec3 redshiftDisk(vec3 em, float redshift) {
      return em * mix(vec3(1.0), vec3(1.0, 0.15, 0.08), redshift);
    }
    `;

    // --- T16.2: cuadratura de la banda visible de Planck (Simpson, cmf plegada) ---

    // 2hc² por nm (λ en nm) y hc/k en nm·K: derivados de las CODATA de config.js.
    const PLANCK_C1_PER_NM = 2 * H_PLANCK * C_LIGHT * C_LIGHT * 1e36;
    const PLANCK_C2_NM_K = (H_PLANCK * C_LIGHT) / K_BOLTZ * 1e9;

    // Nodos λ_i de Simpson sobre la banda visible y coeficientes plegados
    // K[c][i] = w_i·cmf_c(λ_i)·2hc²/λ_i⁵ (float64 en carga; cmf y matriz desde
    // spectrum.js — fuente única). C2L[i] = (hc/k)/λ_i para el argumento de Planck.
    const PLANCK_QUAD = (() => {
      const N = PLANCK_QUAD_N;
      const step = (VIS_BAND_MAX_NM - VIS_BAND_MIN_NM) / N;
      const lam = [];
      const c2l = [];
      const K = [[], [], []];
      const cmfs = [cieX, cieY, cieZ];
      for (let i = 0; i <= N; i += 1) {
        const l = VIS_BAND_MIN_NM + i * step;
        const w = (i === 0 || i === N ? 1 : (i % 2 ? 4 : 2)) * step / 3;
        lam.push(l);
        c2l.push(PLANCK_C2_NM_K / l);
        for (let c = 0; c < 3; c += 1) K[c].push(w * cmfs[c](l) * PLANCK_C1_PER_NM / l ** 5);
      }
      return Object.freeze({
        lam: Object.freeze(lam),
        c2l: Object.freeze(c2l),
        K: Object.freeze(K.map((row) => Object.freeze(row))),
      });
    })();

    // Literal GLSL en notación exponencial (float64 completo → float32 más próximo).
    const glslNum = (v) => v.toExponential(9);

    // Coeficientes de nodo Doppler en ln T (compile-time, T19.3): e^{∓DOPPLER_SIGMA}.
    // La mezcla de 2 puntos {±σ, ½, ½} tiene varianza σ² y σ=0 ⇒ bit-idéntico a
    // T16.3 (0.5·(B+B) = B exacto en FP).
    const DOPPLER_EM = Math.exp(-DOPPLER_SIGMA).toFixed(6);
    const DOPPLER_EP = Math.exp(DOPPLER_SIGMA).toFixed(6);

    // Fuente GLSL de planckBand: arrays de coeficientes compile-time + bucle fijo
    // (sin allocations). Guards: piso de T_obs y clamp de exp (float32-safe); el
    // dominio sin clamp es T ≥ 468 K (x(380 nm, 468 K) = 80).
    const PLANCK_BAND_GLSL = (() => {
      const N = PLANCK_QUAD_N;
      const c2lRows = [];
      for (let i = 0; i <= N; i += 4) c2lRows.push('  ' + PLANCK_QUAD.c2l.slice(i, i + 4).map(glslNum).join(', '));
      // KL aplaneado (GLSL ES 3.00 no admite arrays de arrays): fila i*3+c por canal.
      const klRows = [];
      for (let i = 0; i <= N; i += 1) {
        klRows.push(`  ${glslNum(PLANCK_QUAD.K[0][i])}, ${glslNum(PLANCK_QUAD.K[1][i])}, ${glslNum(PLANCK_QUAD.K[2][i])},`);
      }
      // Cierre de constructor en la última línea de datos (el pin de fuente única
      // excluye solo `}`/vacías: sin líneas `);` sueltas en el GLSL generado).
      c2lRows[c2lRows.length - 1] += ');';
      klRows[klRows.length - 1] = klRows[klRows.length - 1].replace(/,$/, ');');
      const m = SRGB_MATRIX_D65;
      return `const float C2L[${N + 1}] = float[${N + 1}](
    ${c2lRows.join(',\n')}

    const float KL[${3 * (N + 1)}] = float[${3 * (N + 1)}](
    ${klRows.join('\n')}

    vec3 planckBand(float T) {
      float t = max(T, ${PLANCK_T_FLOOR.toFixed(1)});
      float invT = 1.0 / t;
      vec3 xyz = vec3(0.0);
      for (int i = 0; i <= ${N}; i++) {
        float x = min(C2L[i] * invT, ${PLANCK_X_CLAMP.toFixed(1)});
        float b = 1.0 / (exp(x) - 1.0);
        xyz += vec3(KL[i * 3], KL[i * 3 + 1], KL[i * 3 + 2]) * b;
      }
      vec3 srgb = vec3(
        ${glslNum(m[0][0])} * xyz.x + ${glslNum(m[0][1])} * xyz.y + ${glslNum(m[0][2])} * xyz.z,
        ${glslNum(m[1][0])} * xyz.x + ${glslNum(m[1][1])} * xyz.y + ${glslNum(m[1][2])} * xyz.z,
        ${glslNum(m[2][0])} * xyz.x + ${glslNum(m[2][1])} * xyz.y + ${glslNum(m[2][2])} * xyz.z);
      return srgb / max(max(srgb.r, max(srgb.g, srgb.b)), ${glslNum(PLANCK_NORM_FLOOR)});
    }
    `;
    })();

    // Mirror JS de planckBand (float64; NO bit-exacto con float32): misma cuadratura
    // horneada y mismos guards (piso T, clamp x, piso de normalización). Ancla de tests.
    function planckBandJS(T) {
      const t = Math.max(T, PLANCK_T_FLOOR);
      const invT = 1 / t;
      let X = 0;
      let Y = 0;
      let Z = 0;
      for (let i = 0; i < PLANCK_QUAD.c2l.length; i += 1) {
        const x = Math.min(PLANCK_QUAD.c2l[i] * invT, PLANCK_X_CLAMP);
        const b = 1 / (Math.exp(x) - 1);
        X += PLANCK_QUAD.K[0][i] * b;
        Y += PLANCK_QUAD.K[1][i] * b;
        Z += PLANCK_QUAD.K[2][i] * b;
      }
      const m = SRGB_MATRIX_D65;
      const rgb = [
        m[0][0] * X + m[0][1] * Y + m[0][2] * Z,
        m[1][0] * X + m[1][1] * Y + m[1][2] * Z,
        m[2][0] * X + m[2][1] * Y + m[2][2] * Z,
      ];
      const mx = Math.max(rgb[0], rgb[1], rgb[2], PLANCK_NORM_FLOOR);
      return [rgb[0] / mx, rgb[1] / mx, rgb[2] / mx];
    }

    // Mirror JS del stencil Doppler (T19.3): mezcla simétrica de 2 puntos en ln T
    // (nodos T·e^{±σ}, peso ½) sobre planckBandJS. Ancla de tests; NO bit-exacto
    // con float32. σ=0 ⇒ devuelve planckBandJS(T) bit-idéntico (0.5·(a+a) = a).
    function dopplerMixJS(T, sigma) {
      const em = Math.exp(-sigma);
      const ep = Math.exp(sigma);
      const a = planckBandJS(T * em);
      const b = planckBandJS(T * ep);
      return [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1]), 0.5 * (a[2] + b[2])];
    }

    // Mirror JS de vnoise3 (T17.1): ruido valor 3D trilineal en float64; NO bit-exacto.
    function vnoise3JS(x, y, z) {
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      const cz = Math.floor(z);
      let fx = x - cx;
      let fy = y - cy;
      let fz = z - cz;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      fz = fz * fz * (3 - 2 * fz);
      const mix = (a, b, t) => a + (b - a) * t;
      const n0 = mix(mix(hashStarJS(cx, cy, cz), hashStarJS(cx + 1, cy, cz), fx),
        mix(hashStarJS(cx, cy + 1, cz), hashStarJS(cx + 1, cy + 1, cz), fx), fy);
      const n1 = mix(mix(hashStarJS(cx, cy, cz + 1), hashStarJS(cx + 1, cy, cz + 1), fx),
        mix(hashStarJS(cx, cy + 1, cz + 1), hashStarJS(cx + 1, cy + 1, cz + 1), fx), fy);
      return mix(n0, n1, fz);
    }

    // Mirror JS de cloudDensity (T17.1): domain-warp + ridged fbm 3 octavas +
    // smoothstep de umbral, en float64; NO bit-exacto con float32. Devuelve [0,1].
    function cloudDensityJS(x, y, z) {
      const wx = x * CLOUD_FREQ;
      const wy = y * CLOUD_FREQ;
      const wz = z * CLOUD_FREQ;
      const px0 = wx + CLOUD_WARP * (vnoise3JS(wx + 31.7, wy + 31.7, wz + 31.7) - 0.5);
      const py0 = wy + CLOUD_WARP * (vnoise3JS(wx + 57.3, wy + 57.3, wz + 57.3) - 0.5);
      const pz0 = wz + CLOUD_WARP * (vnoise3JS(wz * 1.31 + 91.1, wy * 1.31 + 91.1, wx * 1.31 + 91.1) - 0.5);
      let px = px0;
      let py = py0;
      let pz = pz0;
      let sum = 0;
      let amp = 1;
      let norm = 0;
      for (let o = 0; o < 3; o += 1) {
        const n = vnoise3JS(px, py, pz);
        const ridge = 1 - Math.abs(2 * n - 1);
        sum += amp * ridge * ridge;
        norm += amp;
        px = px * 2.07 + 13.5;
        py = py * 2.07 + 13.5;
        pz = pz * 2.07 + 13.5;
        amp *= 0.5;
      }
      const t = Math.min(1, Math.max(0, (sum / norm - CLOUD_LO) / (CLOUD_HI - CLOUD_LO)));
      return t * t * (3 - 2 * t);
    }

    // Fase de advección co-rotante (mirror de diskAdvPhase, T19.1): float64, NO bit-exacto.
    function advPhaseJS(r, rIn, time) {
      const rc = DISK_ADV_RC * rIn;
      const rigid = 6 * Math.pow(rc, -1.5) * time;
      const diff = 6 * (Math.pow(r, -1.5) - Math.pow(rc, -1.5)) * time;
      return rigid + DISK_ADV_WCAP * Math.tanh(diff / DISK_ADV_WCAP);
    }

    // Mirror JS de hotspotField (T19.1): misma estructura con hashStarJS (réplica
    // float64 de hash13) y advPhaseJS; NO bit-exacto con float32. Devuelve [0, AMP].
    function hotspotFieldJS(x, y, z, rIn, rOut, time) {
      const r = Math.hypot(x, y);
      if (r < rIn || r > rOut) return 0;
      const width = rOut - rIn;
      let sum = 0;
      for (let i = 0; i < HOTSPOT_N; i += 1) {
        const h0 = hashStarJS(i, HOTSPOT_SEED, 1.7);
        const h1 = hashStarJS(i, HOTSPOT_SEED, 5.3);
        const h2 = hashStarJS(i, HOTSPOT_SEED, 9.1);
        const h3 = hashStarJS(i, HOTSPOT_SEED, 3.9);
        const ri = rIn + 0.10 * width + h0 * 0.80 * width;
        const ph = 2 * Math.PI * h1;
        const amp = HOTSPOT_AMP * (0.45 + 0.55 * h2);
        const sig = HOTSPOT_SIGMA * (0.7 + 0.6 * h3);
        const ang = ph + advPhaseJS(ri, rIn, time);
        const dx = x - ri * Math.cos(ang);
        const dy = y - ri * Math.sin(ang);
        sum += amp * Math.exp(-(dx * dx + dy * dy) / (sig * sig));
      }
      return Math.min(sum, HOTSPOT_AMP);
    }

    // Emisión del disco (T11.3): ruido valor suave + fbm + diskEmit con advección kepleriana.
    // T15.9: grumos discretos en rejilla hash co-rotante (constantes inyectadas de config).
    // T16.2: color por integración de banda Planck (planckBand) en vez de 3 muestras.
    const DISK_GLSL = `
    // Ruido valor 2D suave (interp. smoothstep bilineal): base de filamentos sin celdas (T11.3).
    float vnoise2(vec2 p) {
      vec2 c = floor(p);
      vec2 f = p - c;
      f = f * f * (3.0 - 2.0 * f);
      float a = hash13(vec3(c, 3.0));
      float b = hash13(vec3(c + vec2(1.0, 0.0), 3.0));
      float d = hash13(vec3(c + vec2(0.0, 1.0), 3.0));
      float e = hash13(vec3(c + vec2(1.0, 1.0), 3.0));
      return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
    }

    // fbm 3 octavas: filamentos turbulentos suaves (T11.3).
    float fbm2(vec2 p) {
      float amp = 0.5;
      float sum = 0.0;
      float norm = 0.0;
      for (int i = 0; i < 3; i++) {
        sum += amp * vnoise2(p);
        norm += amp;
        p = p * 2.03 + 17.1;
        amp *= 0.5;
      }
      return sum / norm;
    }

    // Ruido valor 3D trilineal (8 esquinas hash13): turbulencia con estructura
    // vertical dentro del slab (T15.2c).
    float vnoise3(vec3 p) {
      vec3 c = floor(p);
      vec3 f = p - c;
      f = f * f * (3.0 - 2.0 * f);
      float n0 = mix(mix(hash13(c), hash13(c + vec3(1.0, 0.0, 0.0)), f.x),
                     mix(hash13(c + vec3(0.0, 1.0, 0.0)), hash13(c + vec3(1.0, 1.0, 0.0)), f.x), f.y);
      float n1 = mix(mix(hash13(c + vec3(0.0, 0.0, 1.0)), hash13(c + vec3(1.0, 0.0, 1.0)), f.x),
                     mix(hash13(c + vec3(0.0, 1.0, 1.0)), hash13(c + vec3(1.0, 1.0, 1.0)), f.x), f.y);
      return mix(n0, n1, f.z);
    }

    // swirl3: fbm 2 octavas en 3D (remolino grande con estructura vertical, T15.2c).
    float swirl3(vec3 p) {
      return (vnoise3(p) + 0.5 * vnoise3(p * 2.03 + 17.1)) / 1.5;
    }

    // Campo de densidad de nubes de gas (T17.1): domain-warp + ridged fbm 3 octavas
    // (ridge al cuadrado, ganancia 0.5, lacunaridad 2.07) + smoothstep de umbral
    // ⇒ grumos/voids/filamentos en [0,1]. Determinista (hash13, A3). Entrada:
    // coords del marco co-rotante (q, z) — la advección la aplica el llamador.
    // Calibrado T17.1 en el anillo: media ≈ 0.46, contraste p99−p50 ≈ 0.60.
    float cloudDensity(vec3 qz) {
      vec3 wq = qz * ${CLOUD_FREQ.toFixed(2)};
      vec3 warp = vec3(
        vnoise3(wq + 31.7) - 0.5,
        vnoise3(wq + 57.3) - 0.5,
        vnoise3(wq.zyx * 1.31 + 91.1) - 0.5);
      vec3 pw = wq + ${CLOUD_WARP.toFixed(2)} * warp;
      float sum = 0.0;
      float amp = 1.0;
      float norm = 0.0;
      for (int o = 0; o < 3; o++) {
        float n = vnoise3(pw);
        float ridge = 1.0 - abs(2.0 * n - 1.0);
        sum += amp * ridge * ridge;
        norm += amp;
        pw = pw * 2.07 + 13.5;
        amp *= 0.5;
      }
      return smoothstep(${CLOUD_LO.toFixed(2)}, ${CLOUD_HI.toFixed(2)}, sum / norm);
    }

    // Opacidad efectiva del gas (T17.2): piso + (1−piso)·ρ ⇒ ρ=1 da 1 exacto
    // (compositing T15.2b intacto) y ρ=0 da el piso (voids apenas absorben).
    float cloudOpacity(float rho) {
      return ${CLOUD_RHO_FLOOR.toFixed(2)} + (1.0 - ${CLOUD_RHO_FLOOR.toFixed(2)}) * rho;
    }

    // Fase de advección co-rotante con cota de enrollado (T17.3): rotación rígida en
    // rC = DISK_ADV_RC·rIn (sin cizalla) + parte diferencial que satura suave (tanh)
    // a ±WCAP radianes; el límite t→0 reproduce la fase kepleriana 6·r^-3/2·t.
    float diskAdvPhase(float r, float rIn, float time) {
      float rc = ${DISK_ADV_RC.toFixed(6)} * rIn;
      float rigid = 6.0 * pow(rc, -1.5) * time;
      float diff = 6.0 * (pow(r, -1.5) - pow(rc, -1.5)) * time;
      return rigid + ${DISK_ADV_WCAP.toFixed(6)} * tanh(diff / ${DISK_ADV_WCAP.toFixed(6)});
    }

    // Densidad de nube en el marco co-rotante para un punto del raymarch (T17.2):
    // 0 fuera del anillo; la cizalla kepleriana reproduce la de diskEmit.
    float diskCloudRho(vec3 p, float rIn, float rOut, float time) {
      float r = length(p.xy);
      if (r < rIn || r > rOut) return 0.0;
      float ang = diskAdvPhase(r, rIn, time);
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 q = vec2(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
      return cloudDensity(vec3(q, p.z));
    }

    // Hotspots orbitantes (T19.1): N manchas gaussianas de parámetros deterministas
    // (hash13 + semilla de config), co-rotantes a su propio radio vía diskAdvPhase
    // (cizalla acotada T17.3). Brillo aditivo: NO toca opacidad ⇒ sombra/cobertura
    // del gate intactas. Columna 2D (el espesor vertical lo da el slab). 0 fuera del
    // anillo; la suma se recorta a la amplitud de una mancha (solapes no divergen).
    float hotspotField(vec3 p, float rIn, float rOut, float time) {
      float r = length(p.xy);
      if (r < rIn || r > rOut) return 0.0;
      float width = rOut - rIn;
      float sum = 0.0;
      for (int i = 0; i < ${HOTSPOT_N}; i++) {
        float fi = float(i);
        float h0 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 1.7));
        float h1 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 5.3));
        float h2 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 9.1));
        float h3 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 3.9));
        float ri = mix(rIn + 0.10 * width, rOut - 0.10 * width, h0);
        float ph = 6.2831853 * h1;
        float amp = ${HOTSPOT_AMP.toFixed(2)} * (0.45 + 0.55 * h2);
        float sig = ${HOTSPOT_SIGMA.toFixed(2)} * (0.7 + 0.6 * h3);
        float ang = ph + diskAdvPhase(ri, rIn, time);
        vec2 c = ri * vec2(cos(ang), sin(ang));
        vec2 d = p.xy - c;
        sum += amp * exp(-dot(d, d) / (sig * sig));
      }
      return min(sum, ${HOTSPOT_AMP.toFixed(2)});
    }

    // Integración de banda Planck→RGB (T16.2): coeficientes generados de config.js
    // y spectrum.js (cuadratura Simpson + cmf plegados, compile-time).
    ${PLANCK_BAND_GLSL}
    // Densidad vertical del slab (T15.2a): gaussiana exp(−2(z/H)²) con H flaring
    // H(r) = hScale·sqrt(r/rIn) — densidad → 0 en los bordes (corte suave vertical).
    float slabDensity(float z, float r, float rIn, float hScale) {
      float H = hScale * sqrt(max(r / rIn, 1.0));
      float x = z / H;
      return exp(-2.0 * x * x);
    }

    // Nodos/pesos Gauss–Legendre 3 puntos del elemento radial (T16.3, config.js).
    const float GN3[3] = float[3](${(-DISK_TEMP_NODE).toFixed(9)}, 0.0, ${DISK_TEMP_NODE.toFixed(9)});
    const float GW3[3] = float[3](${DISK_TEMP_W_EDGE.toFixed(9)}, ${DISK_TEMP_W_MID.toFixed(9)}, ${DISK_TEMP_W_EDGE.toFixed(9)});

    // Emisión del disco (T14.4) con multi-temperatura del elemento resuelto (T16.3):
    // perfil Novikov-Thorne T^4 ∝ r^-3 (1 - sqrt(rIn/r)) — cero en ISCO, pico en
    // (49/36)·rIn; el elemento radial [r−ds/2, r+ds/2] clippeado al anillo integra la
    // emisión con Gauss–Legendre 3 puntos (hue ponderado por T^4); factor relativista
    // completo g = sqrt(1-3M/r)/(1-Om·b) con b = h_z/E el parámetro de impacto firmado
    // (b>0 lado aproximante) desde la condición nula E^2 = v_r^2 + f (h_z/r)^2;
    // I_obs = g^4 I_em y T_obs = g·T(r) (el espectro Planck se conserva); g y la
    // textura de flujo (advección kepleriana + estiramiento anisotrópico) se conservan
    // puntuales. Calibrado T16.3: err ≤ 7e-4 vs Simpson N=400 (ds ∈ [0.04, 0.5]).
    // T17.2: rho = densidad de nube del sub-paso (diskCloudRho) modula el brillo de
    // turbulencia con la misma opacidad que absorbe en el loop (auto-oclusión).
    // T19.2: hs = campo de hotspots evaluado en el tiempo retardado del sub-paso
    // (variabilidad con retardo de tiempo de vuelo; brillo aditivo, no toca opacidad).
    // T19.3: cada nodo de Planck se evalúa con ensanchamiento Doppler (mezcla de 2
    // puntos en ln T, coeficientes compile-time DOPPLER_EM/EP).
    vec3 diskEmit(vec3 p, vec3 vel, float hz, float M, float rIn, float rOut, float time, float tPeak, float gain, float ds, float rho, float hs) {
      float r = length(p.xy);
      if (r < rIn || r > rOut) return vec3(0.0);
      // T21.1b: emisor Kerr (uSpin>0) vs Schwarzschild (uSpin=0 — bit-idéntico al
      // baseline). Kerr ecuatorial exacto (rama T20.4a): E=1 y cv.z = −L_fotón en el
      // rayo inward ⇒ b = −h_z exacto (la estimación E2 de la rama Schwarzschild sólo
      // es exacta ahí). g = 1/(u^t(1−Ωb)) en forma cerrada (mirror de kerr.js, T21.1a;
      // cerrada ≡ definicional verificada simbólicamente): con x = r/M y
      // D = x^{3/2}−3x^{1/2}+2a*, g = x^{3/4}√D/(x^{3/2}+a*−b/M). Denominador
      // clampeado a 0.2 (mismo guard que la rama Schwarzschild; en el anillo x≥6 el
      // denominador es ≳8, el clamp sólo cubre fp/polo). La forma NT no depende de a*
      // (anillo fijo, T20.4b). Ramas con condiciones complementarias (==0.0 /
      // !=0.0) en vez de if/else: el conector "} else {" es token de control flow
      // genérico que también vive en la integración de rayos de main.js y el cheque
      // anti-espejo T4.3 compara líneas canónicas (falso positivo); semántica
      // idéntica para uSpin ∈ [0, 0.999]. g inicializada para evitar aviso
      // "posiblemente no inicializada" en ANGLE (gate glsl-log="").
      float g = 0.0;
      if (uSpin == 0.0) {
        float f = 1.0 - 2.0 * M / r;
        vec3 rhat = p / max(length(p), 1e-6);
        float vr = dot(vel, rhat);
        float vt = hz / r;
        float E2 = max(vr * vr + f * vt * vt, 1e-12);
        // El rayo se integra cámara→disco: h = x×v_shader = −L_fotón => b = −h_z/E.
        float b = -hz / sqrt(E2);
        float Om = sqrt(M / (r * r * r)); // Ω kepleriana exacta (Schwarzschild)
        g = sqrt(max(1.0 - 3.0 * M / r, 0.0)) / max(1.0 - Om * b, 0.2);
      }
      if (uSpin != 0.0) {
        float aK = uSpin; // a* adimensional
        float x = r / M;
        float xh = sqrt(x);
        float D = x * xh - 3.0 * xh + 2.0 * aK;
        float b = -hz; // E=1: b = L_fotón exacto — cv.z = −L_fotón en rayo inward (T20.4a)
        g = xh * sqrt(xh) * sqrt(max(D, 0.0)) / max(x * xh + aK - b / M, 0.2);
      }
      float shapePeak = pow(36.0 / 49.0, 3.0) * (1.0 / 7.0); // valor de shape en r = (49/36) rIn
      // T16.3: elemento radial clippeado al anillo + Gauss–Legendre 3 puntos.
      float ea = max(r - 0.5 * ds, rIn);
      float eb = min(r + 0.5 * ds, rOut);
      float emid = 0.5 * (ea + eb);
      float ehalf = 0.5 * (eb - ea);
      vec3 emT = vec3(0.0);
      for (int q = 0; q < 3; q++) {
        float rq = emid + GN3[q] * ehalf;
        float shapeQ = pow(rIn / rq, 3.0) * (1.0 - sqrt(rIn / rq));
        float tempQ = tPeak * pow(shapeQ / shapePeak, 0.25);
        // T19.3: ensanchamiento Doppler — mezcla simétrica de 2 puntos en ln T sobre
        // la temperatura observada Tb = g·tempQ (nodos Tb·e^{±σ}, peso ½): varianza
        // σ² en ln T; σ=0 ⇒ bit-idéntico a T16.3 (0.5·(B+B) = B exacto en FP).
        float Tb = g * tempQ;
        emT += GW3[q] * (shapeQ / shapePeak) *
          0.5 * (planckBand(Tb * ${DOPPLER_EM}) + planckBand(Tb * ${DOPPLER_EP}));
      }
      float ang = diskAdvPhase(r, rIn, time); // advección co-rotante con cota (T17.3)
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 q = vec2(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
      // Motas redondeadas (T15.9b): rejilla 2D en el marco co-rotante q (sin capa en z — el
      // espesor lo da el slab); cada celda ocupada alberga una mota con offset aleatorio y
      // radio r_p < 0.5 celdas. Kernel smoothstep de soporte compacto (se anula en
      // dist >= r_p ⇒ sin tiles cuadrados); se suman las 9 celdas del vecindario 3×3 porque
      // el soporte cruza los bordes de celda. Ópticamente delgada (no absorbe).
      vec2 pq = q * ${PARTICLE_SCALE.toFixed(2)};
      vec2 cell = floor(pq);
      float pk = 0.0;
      for (int k = 0; k < 9; k++) {
        vec2 c = cell + vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
        float occ = step(hash13(vec3(c, 11.3)), ${PARTICLE_OCC.toFixed(3)});
        vec2 off = vec2(hash13(vec3(c, 47.13)), hash13(vec3(c, 83.77)));
        pk += occ * smoothstep(${PARTICLE_RADIUS.toFixed(2)}, 0.0, length(pq - (c + off)));
      }
      // Ruido cartesiano co-rotante (sin costura en φ): el remolino grande varía a lo
      // largo de z (estructura vertical del slab); el detalle fino se cizalla en z.
      float swirl = swirl3(vec3(q * 0.35, p.z * 0.45));
      float fine = fbm2(q * 1.6 + 4.7 + vec2(p.z * 0.9, -p.z * 0.6));
      float fil = smoothstep(0.25, 0.75, 0.6 * swirl + 0.4 * fine);
      // Ondas espirales con cizalla kepleriana diferencial: el patrón gira a Ω(r) ∝ r^-3/2
      // (inner más rápido ⇒ los brazos se enrollan con el tiempo); 5·ln r fija el enrollado.
      float phi = atan(p.y, p.x);
      // Espirales con la misma fase acotada (T17.3): 2×diskAdvPhase conserva el
      // límite t→0 (12·r^-3/2·t) y la cota de enrollado en el diferencial.
      float spir = 0.5 + 0.5 * sin(2.0 * phi - 2.0 * diskAdvPhase(r, rIn, time) + 5.0 * log(r));
      float bands = 0.85 + 0.15 * sin(3.0 * log(r) + 2.5 * swirl);
      float turb = (0.35 + 1.15 * fil) * bands * (0.72 + 0.56 * spir);
      float t = (r - rIn) / (rOut - rIn);
      float outer = 1.0 - smoothstep(0.72, 1.0, t); // cutoff suave del borde exterior
      // T17.2: el brillo de turbulencia se modula por la opacidad de nube (emisividad ∝
      // opacidad del gas, media preservada por CLOUD_EMIT_NORM); motas T15.9b intactas.
      // T19.2: hs (hotspots en tiempo retardado) entra aditivo, acotado por hotspotField.
      float I = g * g * g * g * (turb * cloudOpacity(rho) * ${CLOUD_EMIT_NORM.toFixed(2)} + ${PARTICLE_AMP.toFixed(2)} * pk + hs) * outer * gain; // I_obs = g^4 I_em
      vec3 em = emT * I; // hue ponderado por T^4 sobre el elemento (T16.2/T16.3)
      return em; // sin recorte duro: el tone mapping ACES del compose comprime (T15.2c)
    }
    `;

    // Mirror JS de hash13: referencia de comportamiento (determinismo/rango), NO bit-exacto con float32.
    function hashStarJS(x, y, z) {
      let px = x * 0.1031;
      let py = y * 0.1031;
      let pz = z * 0.1031;
      px -= Math.floor(px);
      py -= Math.floor(py);
      pz -= Math.floor(pz);
      // dot(p, p.zyx + 31.32) = px*(pz+31.32) + py*(py+31.32) + pz*(px+31.32)
      const d = px * (pz + 31.32) + py * (py + 31.32) + pz * (px + 31.32);
      px += d;
      py += d;
      pz += d;
      const r = (px + py) * pz;
      return r - Math.floor(r);
    }

    // Mirror JS de nebula (T5.2): misma matemática en float64; NO bit-exacto con float32. Devuelve [r,g,b] en [0,1].
    function nebulaJS(x, y, z) {
      let amp = 1.0;
      let freq = 2.0;
      let norm = 0.0;
      let r = 0;
      let g = 0;
      let b = 0;
      const mix = (a, c, t) => a + (c - a) * t;
      for (let i = 0; i < 3; i += 1) {
        const px = x * freq;
        const py = y * freq;
        const pz = z * freq;
        const cx = Math.floor(px);
        const cy = Math.floor(py);
        const cz = Math.floor(pz);
        let fx = px - cx;
        let fy = py - cy;
        let fz = pz - cz;
        fx = fx * fx * (3 - 2 * fx);
        fy = fy * fy * (3 - 2 * fy);
        fz = fz * fz * (3 - 2 * fz);
        const corner = (ox, oy, oz) => hashStarJS(cx + ox + 71, cy + oy + 71, cz + oz + 71);
        const n000 = corner(0, 0, 0);
        const n100 = corner(1, 0, 0);
        const n010 = corner(0, 1, 0);
        const n110 = corner(1, 1, 0);
        const n001 = corner(0, 0, 1);
        const n101 = corner(1, 0, 1);
        const n011 = corner(0, 1, 1);
        const n111 = corner(1, 1, 1);
        const n = mix(mix(mix(n000, n100, fx), mix(n010, n110, fx), fy),
          mix(mix(n001, n101, fx), mix(n011, n111, fx), fy), fz);
        // Tinte mix(frio, violeta, n) canal por canal (idéntico al GLSL).
        r += amp * n * mix(0.30, 0.75, n);
        g += amp * n * mix(0.40, 0.35, n);
        b += amp * n * mix(0.85, 0.70, n);
        norm += amp;
        amp *= 0.5;
        freq *= 2.0;
      }
      return [r / norm, g / norm, b / norm];
    }

    __exports["HASH_GLSL"] = HASH_GLSL;
    __exports["STAR_GLSL"] = STAR_GLSL;
    __exports["NEBULA_GLSL"] = NEBULA_GLSL;
    __exports["CAPTURE_GLSL"] = CAPTURE_GLSL;
    __exports["planckBandJS"] = planckBandJS;
    __exports["dopplerMixJS"] = dopplerMixJS;
    __exports["cloudDensityJS"] = cloudDensityJS;
    __exports["hotspotFieldJS"] = hotspotFieldJS;
    __exports["DISK_GLSL"] = DISK_GLSL;
    __exports["hashStarJS"] = hashStarJS;
    __exports["nebulaJS"] = nebulaJS;
  };
  __modules["frontend/hooks.js"] = function (__req, __exports) {
    "use strict";
    // Parseo de hooks de sonda (B9/T6.3d): módulo PURO (A1) — fuente única de los 14 hooks del gate headless.
    const {RENDER_STEPS, RENDER_STEPS_CAP, PROBE_CAP, FLASH_CAP, KERR_A_STAR_MAX} = __req('physics/config.js');

    // Hook entero `nombre=<dígitos>`; null si no hay match (fronteras ?/&).
    function intHook(query, name) {
      const m = new RegExp(`(?:^|[?&])${name}=(\\d+)(?:&|$)`).exec(query);
      return m === null ? null : Number(m[1]);
    }

    // Hook decimal con signo `nombre=<n[,n,n]>` para campos; null si no hay match.
    function tripleHook(query) {
      const m = /(?:^|[?&])campos=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:&|$)/.exec(query);
      if (m === null) return null;
      const v = Object.freeze([Number(m[1]), Number(m[2]), Number(m[3])]);
      return v.every((x) => Number.isFinite(x)) ? v : null;
    }

    // Parsea el query string completo y devuelve el objeto congelado de hooks; puro y determinista.
    function parseProbeQuery(query) {
      const probeRaw = intHook(query, 'probe');
      const stepsRaw = intHook(query, 'steps');
      const flashRaw = intHook(query, 'flash');
      const camMatch = /(?:^|[?&])cam=(ship|free)(?:&|$)/.exec(query);
      const presetMatch = /(?:^|[?&])preset=([1-4])(?:&|$)/.exec(query);
      const shotRaw = intHook(query, 'shot');
      const diskRaw = intHook(query, 'disk');
      const physRaw = intHook(query, 'phys');
      const overlayRaw = intHook(query, 'overlay');
      const lensRaw = intHook(query, 'lens');
      const gravRaw = intHook(query, 'grav');
      const spinRaw = intHook(query, 'spin');
      const panelRaw = intHook(query, 'panel');
      return Object.freeze({
        probe: probeRaw === null ? null : Math.min(probeRaw, PROBE_CAP),
        steps: stepsRaw === null ? RENDER_STEPS : Math.min(Math.max(stepsRaw, 1), RENDER_STEPS_CAP),
        shot: shotRaw === null ? 0 : (shotRaw !== 0 ? 1 : 0),
        disk: diskRaw === null ? 0 : (diskRaw !== 0 ? 1 : 0),
        cam: camMatch === null ? null : camMatch[1],
        campos: tripleHook(query),
        flash: flashRaw === null ? null : Math.min(flashRaw, FLASH_CAP),
        phys: physRaw,
        preset: presetMatch === null ? null : Number(presetMatch[1]),
        // Modos de comparación y overlays (T15.6c1): 0/1 estrictos vía intHook; null = default.
        overlay: overlayRaw === null ? null : (overlayRaw !== 0 ? 1 : 0),
        lens: lensRaw === null ? null : (lensRaw !== 0 ? 1 : 0),
        grav: gravRaw === null ? null : (gravRaw !== 0 ? 1 : 0),
        // Spin de Kerr (T20.3): &spin=NNN (entero 0–999) ⇒ a* = NNN/1000 ∈ [0, KERR_A_STAR_MAX];
        // null = default (Schwarzschild). Clameado al tope del dominio.
        spin: spinRaw === null ? null : Math.min(spinRaw, Math.round(KERR_A_STAR_MAX * 1000)) / 1000,
        // Panel de control (T22.6b): &panel=1 abre el overlay al arranque (captura
        // del gate con panel visible; el loop lo congela mientras esté abierto).
        // null/0 = cerrado (default — gates bit-idénticos).
        panel: panelRaw === null ? null : (panelRaw !== 0 ? 1 : 0),
      });
    }
    __exports["parseProbeQuery"] = parseProbeQuery;
  };
  __modules["frontend/main.js"] = function (__req, __exports) {
    "use strict";
    // Bootstrap del runtime (T4.3): capa de plataforma (DOM + WebGL); el resto vive en módulos puros.
    const {DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED, HUD_UPDATE_HZ, CAM_PROBE_SETTLE_DT, ORBIT_PRESETS, STRETCH_GAIN, RENDER_FOCAL, RENDER_DT_COEFF, RENDER_DT_MIN, RENDER_DT_MAX, DISK_H_SCALE, DISK_KAPPA, DISK_VOL_SAMPLES, DISK_ZMAX, HDR_BLOOM_THRESHOLD, HDR_BLOOM_KNEE, HDR_BLOOM_STRENGTH, HDR_BLOOM_SCALE, HDR_BLOOM_SIGMA, HDR_EXPOSURE, AA_SUPERSAMPLE_MAX} = __req('physics/config.js');
    const {createSim, stepSim, telemetry, simSnapshot, createAccumulator, advanceAccumulator, captureFlashLevel} = __req('physics/sim.js');
    const {createGLContext, createProgram, createQuad, drawQuad, uniformPipeline, createFramebuffer, resizeFramebuffer} = __req('render/gl.js');
    const {SCENE_UNIFORMS, frameSize, drawFrame} = __req('render/render.js');
    const {createHud, createPanel, OVERLAY_CIRCLES, projectCircle, scaleBarData, pointerProbe} = __req('frontend/hud.js');
    const {createAudio} = __req('frontend/audio.js');
    const {createCamera, updateCamera, projectToScreen} = __req('render/camera.js');
    const {deriveSeed} = __req('physics/rng.js');
    const {PHASE_FLYING, PHASE_CAPTURED} = __req('physics/state.js');
    const {createInput, keyPress, keyRelease, mouseMove, mousePress, buildFrame, toShipCommands} = __req('frontend/input.js');
    const {loadKeymap, saveKeymap, DEFAULT_KEYMAP} = __req('frontend/keymap.js');
    const {HASH_GLSL, STAR_GLSL, NEBULA_GLSL, CAPTURE_GLSL, DISK_GLSL} = __req('render/shaders.js');
    const {parseProbeQuery} = __req('frontend/hooks.js');
    const {loadSettings, saveSettings, qualityPresetById} = __req('frontend/settings.js');
    const {applyParam} = __req('frontend/panel.js');
    const {MASS_PRESETS} = __req('physics/units.js');

    (function main() {
      'use strict';

      // --- Fuente GLSL del fragment shader (composición de fuentes canónicas) ---
      const GLSL_TYPE = Object.freeze({ f1: 'float', i1: 'int', v2: 'vec2', v3: 'vec3', v4: 'vec4', m3: 'mat3', m4: 'mat4' });
      const uniformDecls = Object.entries(SCENE_UNIFORMS)
        .map(([name, type]) => `uniform ${GLSL_TYPE[type]} ${name};`)
        .join('\n');

      // Raymarching null con RK4 + paso adaptativo (T14.2): bound compile-time del loop; budget por uSteps.
      // Aceleración null en helper puro (h² congelado al inicio del rayo, contrato gravity.js).
      // T15.6b: rama de comparación — uGrav=1 (default) GR exacta; uGrav=0 newtoniana
      // (Soldner: desviación a la mitad de la GR). Ramas explícitas: el default queda
      // bit-idéntico (mix IEEE podría voltear el signo de componentes ±0).
      // T20.4a: la rama Kerr ecuatorial exacta vive FUERA de nullAccel (integración
      // propia en (ri, φ, ṙ) dentro del loop, ver kerrRdd/kerrPhid); nullAccel queda
      // como ley cartesiana Schwarzschild/newtoniana para uSpin = 0 (bit-idéntico).
      const NULL_ACCEL_GLSL = `
    vec3 nullAccel(vec3 p, float h2) {
      float r2 = dot(p, p);
      float r5 = r2 * r2 * sqrt(r2);
      vec3 acc;
      if (uGrav > 0.5) acc = -3.0 * uM * h2 * p / r5;
      else acc = -uM * p / (r2 * sqrt(r2));
      return acc;
    }

    // T20.4a: aceleración radial Kerr ecuatorial exacta (espejo de photonStateKerr,
    // T20.2): r̈ = R̃′/(2r⁴) − 2R̃/r⁵, R̃ = P² − Δ(λ−a)², P = r²+a²−aλ, Δ = r²−2Mr+a².
    // λ congelado por rayo. ri ≤ 0 o Δ ≤ 0: campo acotado 0 (captura/eje decididos por
    // el loop; mismo guard que el deriv de tracePhotonRayKerr).
    float kerrRdd(float ri, float lam, float a) {
      if (ri <= 0.0) return 0.0;
      float ri2 = ri * ri;
      float dl = ri2 - 2.0 * uM * ri + a * a;
      if (dl <= 0.0) return 0.0;
      float la = lam - a;
      float P = ri2 + a * a - a * lam;
      float R3 = P * P - dl * la * la;
      float Rp = 4.0 * ri * P - 2.0 * (ri - uM) * la * la;
      float ri4 = ri2 * ri2;
      return Rp / (2.0 * ri4) - 2.0 * R3 / (ri4 * ri);
    }

    // T20.4a: φ̇ Kerr ecuatorial exacto (espejo de photonStateKerr): [λ − 2M(λ−a)/r]/Δ.
    // ri ≤ 0 o Δ ≤ 0: 0 (mismo guard).
    float kerrPhid(float ri, float lam, float a) {
      if (ri <= 0.0) return 0.0;
      float ri2 = ri * ri;
      float dl = ri2 - 2.0 * uM * ri + a * a;
      if (dl <= 0.0) return 0.0;
      return (lam - 2.0 * uM * (lam - a) / ri) / dl;
    }
    `;

      // T20.4a: λ = (p×v)·ẑ congelado al inicio del rayo (como h²); la rama Kerr lo
      // consume (geodésica ecuatorial exacta, E=1).
      const fsMain = [
        'void main() {',
        '  vec2 ndc = gl_FragCoord.xy / uResolution * 2.0 - 1.0;',
        '  ndc.x *= uResolution.x / uResolution.y;',
        '  ndc = stretchNdc(ndc, uStretch);', // espaguetización (T5.3b; 0 en vuelo normal)
        '  vec3 vel = normalize(uCamBasis * vec3(ndc, uFocal));',
        '  vec3 vel0 = vel;', // dirección rectilínea inicial (T15.6b: cielo sin lensar)
        '  vec3 pos = uCamPos;',
        '  vec3 cv = cross(pos, vel);',
        '  float h2 = dot(cv, cv);', // b² congelado al inicio (contrato gravity.js)
        '  float lam = cv.z;', // λ = (p×v)·ẑ congelado (rama Kerr ecuatorial, T20.4a)
        // T20.4a: estado de la rama Kerr (uSpin>0) — geodésica ecuatorial exacta en
        // (ri, φ, ṙ) con la receta de tracePhotonRayKerr (T20.2): λ congelado +
        // condición nula exacta en el inicio (ṙ0 = ±√R̃(r0)/r0², signo radial).
        // Transporte axial congelado (D1): z y ż lineales en el parámetro afín.
        // a=0: sin uso (rama explícita en el loop). Eje (ri=0): estado plano congelado.
        '  float kRi = 0.0;',
        '  float kPhi = 0.0;',
        '  float kRdot = 0.0;',
        '  float kZ = 0.0;',
        '  float kZdot = 0.0;',
        '  if (uSpin > 0.0) {',
        '    kRi = length(pos.xy);',
        '    kPhi = atan(pos.y, pos.x);',
        '    kZ = pos.z;',
        '    kZdot = vel.z;',
        '    if (kRi > 0.0) {',
        '      float aK = uSpin * uM;',
        '      float dl0 = kRi * kRi - 2.0 * uM * kRi + aK * aK;',
        '      float la0 = lam - aK;',
        '      float P0 = kRi * kRi + aK * aK - aK * lam;',
        '      float R30 = P0 * P0 - dl0 * la0 * la0;',
        '      float rad0 = dot(pos.xy, vel.xy);',
        '      kRdot = (rad0 < 0.0 ? -1.0 : 1.0) * sqrt(max(R30, 0.0)) / (kRi * kRi);',
        '    }',
        '  }',
        '  float captured = 0.0;',
        '  vec3 diskAcc = vec3(0.0);',
        '  float trans = 1.0;', // transmitancia del slab (T15.2b): compositing frontal-trasero
        '  float sPrev = 0.0;', // longitud de trayectoria acumulada desde la cámara (T19.2)
        '  for (int i = 0; i < 512; i++) {',
        '    if (i >= uSteps) break;',
        '    float r = length(pos);',
        '    if (r < uHorizonR) { captured = 1.0; break; }',
        '    if (r > uEscapeR && dot(pos, vel) > 0.0) break;',
        '    float dt = clamp(' + RENDER_DT_COEFF + ' * r, ' + RENDER_DT_MIN + ', ' + RENDER_DT_MAX + ');',
        '    vec3 pPrev = pos;',
        '    float pz = pos.z;',
        // T20.4a: rama Kerr ecuatorial exacta (uSpin>0) — RK4 de (ri, ṙ) con la derivada
        // photonStateKerr (kerrRdd/kerrPhid), φ y z acumulados, y reconstrucción del
        // estado cartesiano (pos, vel) para captura/escape, disco y cielo. uSpin=0:
        // rama cartesiana Schwarzschild/newtoniana original (bit-idéntico).
        '    if (uSpin > 0.0) {',
        '      float aK = uSpin * uM;',
        '      float ri0 = kRi;',
        '      float w = kRdot;',
        '      float f1 = kerrRdd(ri0, lam, aK);',
        '      float r2 = ri0 + 0.5 * dt * w;',
        '      float f2 = kerrRdd(r2, lam, aK);',
        '      float w2 = w + 0.5 * dt * f1;',
        '      float r3 = ri0 + 0.5 * dt * w2;',
        '      float f3 = kerrRdd(r3, lam, aK);',
        '      float w3 = w + 0.5 * dt * f2;',
        '      float r4 = ri0 + dt * w3;',
        '      float f4 = kerrRdd(r4, lam, aK);',
        '      float w4 = w + dt * f3;',
        '      kPhi += (dt / 6.0) * (kerrPhid(ri0, lam, aK) + 2.0 * kerrPhid(r2, lam, aK)',
        '        + 2.0 * kerrPhid(r3, lam, aK) + kerrPhid(r4, lam, aK));',
        '      kRi = max(ri0 + (dt / 6.0) * (w + 2.0 * w2 + 2.0 * w3 + w4), 0.0);',
        '      kRdot = w + (dt / 6.0) * (f1 + 2.0 * f2 + 2.0 * f3 + f4);',
        '      kZ += kZdot * dt;', // D1: transporte axial congelado (z̈ = 0)
        '      float pf = kerrPhid(kRi, lam, aK);',
        '      pos = vec3(kRi * cos(kPhi), kRi * sin(kPhi), kZ);',
        '      vel = vec3(kRdot * cos(kPhi) - kRi * pf * sin(kPhi),',
        '        kRdot * sin(kPhi) + kRi * pf * cos(kPhi), kZdot);',
        '    } else {',
        '      vec3 a1 = nullAccel(pos, h2);',
        '      vec3 v2 = vel + 0.5 * dt * a1;',
        '      vec3 a2 = nullAccel(pos + 0.5 * dt * vel, h2);',
        '      vec3 v3 = vel + 0.5 * dt * a2;',
        '      vec3 a3 = nullAccel(pos + 0.5 * dt * v2, h2);',
        '      vec3 v4 = vel + dt * a3;',
        '      vec3 a4 = nullAccel(pos + dt * v3, h2);',
        '      pos = pos + (dt / 6.0) * (vel + 2.0 * v2 + 2.0 * v3 + v4);',
        '      vel = vel + (dt / 6.0) * (a1 + 2.0 * a2 + 2.0 * a3 + a4);',
        '    }',
        '    sPrev += length(pos - pPrev);', // T19.2: longitud del segmento RK4 (siempre, cruce o no del slab)
        // T15.2a: integración volumétrica del slab — sub-muestras solo cuando el segmento
        // cruza la cota |z| ≤ ZMAX (fuera del slab la densidad vertical es despreciable).
        '    if (min(pz, pos.z) < ' + DISK_ZMAX.toFixed(4) + ' && max(pz, pos.z) > -' + DISK_ZMAX.toFixed(4) + ' && trans > 0.001) {',
        '      float segLen = length(pos - pPrev);',
        '      float ds = segLen / ' + DISK_VOL_SAMPLES + '.0;',
        // T17.4: jitter estratificado determinista por píxel (hash13, A3): desplaza la
        // fase de muestreo del segmento para romper banding entre píxeles vecinos.
        '      float jit = hash13(vec3(gl_FragCoord.xy, 7.7));',
        '      for (int j = 0; j < ' + DISK_VOL_SAMPLES + '; j++) {',
        '        float frac = (float(j) + jit) / ' + DISK_VOL_SAMPLES + '.0;',
        '        vec3 sp = mix(pPrev, pos, frac);',
        '        float hr = length(sp.xy);',
        '        if (hr < uDiskIn || hr > uDiskOut) continue;', // el anillo acota la emisión (diskEmit lo reitera)
        '        float dens = slabDensity(sp.z, hr, uDiskIn, ' + DISK_H_SCALE.toFixed(2) + ');',
        '        if (dens < 0.02) continue;', // densidad despreciable: salto de coste
        // T17.2: ρ de nube del sub-paso — la misma densidad modula emisión y absorción.
        '        float rho = diskCloudRho(sp, uDiskIn, uDiskOut, uTime);',
        // T19.2: tiempo retardado de la variabilidad (hotspots) — longitud de trayectoria
        // hasta el sub-paso con c=1 (unidades geométricas); aprox. euclidiana etiquetada.
        '        float tRet = uTime - (sPrev + frac * segLen);',
        '        float hs = hotspotField(sp, uDiskIn, uDiskOut, tRet);',
        '        vec3 em = diskEmit(sp, vel, cv.z, uM, uDiskIn, uDiskOut, uTime, uDiskTemp, uDiskGain, ds, rho, hs);',
        '        float w = ' + DISK_KAPPA.toFixed(1) + ' * dens * cloudOpacity(rho) * ds;', // profundidad óptica del sub-paso
        '        diskAcc += em * w * trans;', // transferencia: I += S·dτ·e^-τ (T15.2b)
        '        trans *= exp(-w);',          // absorbancia del sub-paso: el disco frontal oculta el trasero
        '      }',
        '    }',
        '  }',
        // T15.2c: fuera el tope min(diskAcc, 0.96) — ACES (compose) comprime el HDR
        // suavemente; el recorte duro aplanaba el núcleo Doppler-boosteado.
        '  vec3 color;',
        '  if (uDiskView > 0.5) {', // sonda: solo emision del disco (fondo negro)
        '    color = captured > 0.5 ? vec3(0.0) : diskAcc;',
        '  } else if (captured > 0.5) {',
        '    color = diskAcc;', // T15.2b: la emisión del slab frontal sobrevive a la captura (rayo absorbido en el horizonte)
        '  } else {',
        // Fondo negro puro (T15.1) + dos capas estelares solo-directionales (T14.5 lensado;
        // sin parallax). El cielo atraviesa la transmitancia del slab (T15.2b): el disco
        // frontal ocluye el fondo. La nebula entra con fuerza 0 por config.
        // T15.6b: uLens=1 (default) cielo lensado (dirección final del rayo); uLens=0
        // cielo rectilíneo (dirección inicial) — la sombra y el disco siguen la geodésica.
        '    vec3 skyDir = uLens > 0.5 ? normalize(vel) : normalize(vel0);',
        '    vec3 sky = starLayer(skyDir, uStarDensity)',
        '      + starLayer(skyDir, uStarBgDensity) * uStarBgGain',
        '      + nebula(skyDir) * uNebula;',
        '    color = sky * trans + redshiftDisk(diskAcc, uRedshift);',
        '  }',
        '  outColor = vec4(color, captured > 0.5 ? 0.0 : 1.0);', // alpha = máscara de sombra (T14.8): el compose suprime bloom dentro de la sombra
        '}',
      ].join('\n');

      const VS_SOURCE = [
        '#version 300 es',
        'in vec2 aPos;',
        'void main() {',
        '  gl_Position = vec4(aPos, 0.0, 1.0);',
        '}',
      ].join('\n');

      const FS_SOURCE = [
        // WebGL2 / GLSL ES 3.00 (T13.1): #version debe ser la primera línea exacta del fuente.
        '#version 300 es',
        'precision highp float;',
        'out vec4 outColor;',
        uniformDecls,
        HASH_GLSL,
        STAR_GLSL,
        NEBULA_GLSL,
        CAPTURE_GLSL,
        DISK_GLSL,
        NULL_ACCEL_GLSL,
        fsMain,
      ].join('\n');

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
      };

      // --- Pipeline GL (gl.js) ---
      const contextAttrs = { alpha: false, antialias: false, depth: false, stencil: false };
      let gl;
      try {
        gl = createGLContext(canvas, contextAttrs);
      } catch {
        fail('contexto WebGL2 no disponible');
        return;
      }

      let program;
      try {
        program = createProgram(gl, VS_SOURCE, FS_SOURCE);
      } catch (err) {
        canvas.setAttribute('data-glsl-log', String(err.message || err));
        fail(`compilación GLSL fallida — ${String(err.message || err)}`);
        return;
      }
      canvas.setAttribute('data-glsl-log', ''); // log de compilación limpio

      const pipeline = uniformPipeline(gl, program, SCENE_UNIFORMS);
      const quad = createQuad(gl);
      gl.viewport(0, 0, canvas.width, canvas.height);

      // --- Post-proceso HDR (T14.8): escena -> RGBA16F -> bright -> blur H/V -> compose ACES ---
      // Vertex compartido (passthrough con UV); los tres fragment shaders son full-screen quad.
      const POST_VS = [
        '#version 300 es',
        'in vec2 aPos;',
        'out vec2 vUv;',
        'void main() {',
        '  vUv = aPos * 0.5 + 0.5;',
        '  gl_Position = vec4(aPos, 0.0, 1.0);',
        '}',
      ].join('\n');

      // Bright pass: extracción suave por umbral de luminancia (pico de canal).
      const BRIGHT_FS = [
        '#version 300 es',
        'precision highp float;',
        'in vec2 vUv;',
        'uniform sampler2D uScene;',
        'uniform float uThreshold;',
        'uniform float uKnee;',
        'out vec4 outColor;',
        'void main() {',
        '  vec3 c = texture(uScene, vUv).rgb;',
        '  float br = max(c.r, max(c.g, c.b));',
        '  float w = smoothstep(uThreshold, uThreshold + uKnee, br);',
        '  outColor = vec4(c * w, 1.0);',
        '}',
      ].join('\n');

      // Pesos gaussiana emparejados (centro + 4 pares simétricos, suma 1) horneados en el fuente.
      const gaussPairWeights = (() => {
        const s2 = 2 * HDR_BLOOM_SIGMA * HDR_BLOOM_SIGMA;
        const w = [];
        let sum = 0;
        for (let k = 0; k <= 4; k += 1) {
          const v = Math.exp(-(k * k) / s2);
          w.push(v);
          sum += k === 0 ? v : 2 * v;
        }
        return w.map((v) => v / sum);
      })();

      // Blur separable de 9 taps: uStep = dirección del texel (H o V); se pasa dos veces por frame.
      const BLUR_FS = [
        '#version 300 es',
        'precision highp float;',
        'in vec2 vUv;',
        'uniform sampler2D uScene;',
        'uniform vec2 uStep;',
        'out vec4 outColor;',
        'void main() {',
        '  vec3 c = texture(uScene, vUv).rgb * ' + gaussPairWeights[0].toFixed(7) + ';',
        '  c += (texture(uScene, vUv + uStep).rgb + texture(uScene, vUv - uStep).rgb) * ' + gaussPairWeights[1].toFixed(7) + ';',
        '  c += (texture(uScene, vUv + 2.0 * uStep).rgb + texture(uScene, vUv - 2.0 * uStep).rgb) * ' + gaussPairWeights[2].toFixed(7) + ';',
        '  c += (texture(uScene, vUv + 3.0 * uStep).rgb + texture(uScene, vUv - 3.0 * uStep).rgb) * ' + gaussPairWeights[3].toFixed(7) + ';',
        '  c += (texture(uScene, vUv + 4.0 * uStep).rgb + texture(uScene, vUv - 4.0 * uStep).rgb) * ' + gaussPairWeights[4].toFixed(7) + ';',
        '  outColor = vec4(c, 1.0);',
        '}',
      ].join('\n');

      // Compose: escena + bloom (suprimido por la alpha de sombra) -> exposición -> ACES (Narkowicz).
      const COMPOSITE_FS = [
        '#version 300 es',
        'precision highp float;',
        'in vec2 vUv;',
        'uniform sampler2D uScene;',
        'uniform sampler2D uBloom;',
        'uniform float uStrength;',
        'uniform float uExposure;',
        'uniform vec2 uSceneTexel;',
        'uniform float uAA;',
        'out vec4 outColor;',
        'vec3 aces(vec3 x) {',
        '  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);',
        '}',
        'void main() {',
        '  vec4 scene = texture(uScene, vUv);',
        '  vec3 bloom = texture(uBloom, vUv).rgb;',
        // SS 2×2 (T15.5b): promedia el bloque de 4 texels de escena que cubren el píxel
        // del canvas (offsets ±0.5 texel); la alpha de sombra sale fraccionaria en bordes.
        '  vec3 sc = scene.rgb;',
        '  float sa = scene.a;',
        '  if (uAA > 1.5) {',
        '    sc = 0.25 * (texture(uScene, vUv + vec2(-0.5, -0.5) * uSceneTexel).rgb',
        '      + texture(uScene, vUv + vec2(0.5, -0.5) * uSceneTexel).rgb',
        '      + texture(uScene, vUv + vec2(-0.5, 0.5) * uSceneTexel).rgb',
        '      + texture(uScene, vUv + vec2(0.5, 0.5) * uSceneTexel).rgb);',
        '    sa = 0.25 * (texture(uScene, vUv + vec2(-0.5, -0.5) * uSceneTexel).a',
        '      + texture(uScene, vUv + vec2(0.5, -0.5) * uSceneTexel).a',
        '      + texture(uScene, vUv + vec2(-0.5, 0.5) * uSceneTexel).a',
        '      + texture(uScene, vUv + vec2(0.5, 0.5) * uSceneTexel).a);',
        '  }',
        '  vec3 hdr = sc + uStrength * bloom * sa;', // alpha = máscara de sombra: sin bloom dentro
        '  vec3 c = aces(hdr * uExposure);',
        // Dither determinista (T15.5a): ruido interleaved-gradient ±0.5/255 tras ACES,
        // antes de la cuantización 8 bits; sin tiempo → capturas reproducibles.
        '  float d = fract(52.9829189 * fract(0.06711056 * gl_FragCoord.x + 0.00583715 * gl_FragCoord.y));',
        '  outColor = vec4(c + (d - 0.5) * (0.5 / 255.0), 1.0);',
        '}',
      ].join('\n');

      // FBOs: escena a resolución completa (HDR), bright/blur a resolución media (ping-pong).
      const halfSize = (w, h) => ({
        width: Math.max(1, Math.round(w / HDR_BLOOM_SCALE)),
        height: Math.max(1, Math.round(h / HDR_BLOOM_SCALE)),
      });
      let fboScene;
      let fboBright;
      let fboBlur;
      let brightProgram;
      let blurProgram;
      let composeProgram;
      try {
        fboScene = createFramebuffer(gl, canvas.width * aaScale, canvas.height * aaScale);
        const hs = halfSize(canvas.width, canvas.height);
        fboBright = createFramebuffer(gl, hs.width, hs.height);
        fboBlur = createFramebuffer(gl, hs.width, hs.height);
        canvas.setAttribute('data-hdr', fboScene.hdr ? '1' : '0'); // 1 = RGBA16F; 0 = fallback RGBA8
        brightProgram = createProgram(gl, POST_VS, BRIGHT_FS);
        blurProgram = createProgram(gl, POST_VS, BLUR_FS);
        composeProgram = createProgram(gl, POST_VS, COMPOSITE_FS);
      } catch (err) {
        canvas.setAttribute('data-glsl-log', String(err.message || err));
        fail(`post-proceso HDR fallido — ${String(err.message || err)}`);
        return;
      }

      const brightPipeline = uniformPipeline(gl, brightProgram, Object.freeze({ uScene: 'i1', uThreshold: 'f1', uKnee: 'f1' }));
      const blurPipeline = uniformPipeline(gl, blurProgram, Object.freeze({ uScene: 'i1', uStep: 'v2' }));
      const composePipeline = uniformPipeline(gl, composeProgram, Object.freeze({ uScene: 'i1', uBloom: 'i1', uStrength: 'f1', uExposure: 'f1', uSceneTexel: 'v2', uAA: 'f1' }));
      // Constantes una sola vez (unidades de sampler + tuning); uStep varía por pasada y frame.
      brightPipeline.use();
      brightPipeline.set('uScene', 0);
      brightPipeline.set('uThreshold', HDR_BLOOM_THRESHOLD);
      brightPipeline.set('uKnee', HDR_BLOOM_KNEE);
      blurPipeline.use();
      blurPipeline.set('uScene', 0);
      composePipeline.use();
      composePipeline.set('uScene', 0);
      composePipeline.set('uBloom', 1);
      composePipeline.set('uStrength', HDR_BLOOM_STRENGTH);
      composePipeline.set('uExposure', HDR_EXPOSURE);
      composePipeline.set('uSceneTexel', [1 / fboScene.width, 1 / fboScene.height]);
      composePipeline.set('uAA', aaScale);

      // Cambio de escala de escena en vivo (T22.6b): re-dimensiona el FBO HDR al
      // nuevo SSAA in situ y refresca los uniforms de compose (uSceneTexel/uAA se
      // fijan una sola vez; el compose por frame sólo enlaza texturas).
      const applySceneScale = (nextScale) => {
        if (nextScale === aaScale) return;
        aaScale = nextScale;
        resizeFramebuffer(gl, fboScene, canvas.width * aaScale, canvas.height * aaScale);
        composePipeline.use();
        composePipeline.set('uSceneTexel', [1 / fboScene.width, 1 / fboScene.height]);
        composePipeline.set('uAA', aaScale);
      };

      // Un frame completo (T14.8): escena -> HDR FBO -> bright -> blur H -> blur V -> compose ACES -> canvas.
      // flash = nivel de captura [0,1] (T5.3b); la alpha de la escena es la máscara de sombra del bloom.
      const renderFrame = (cam, flash = 0) => {
        const t0 = typeof performance !== 'undefined' ? performance.now() : 0; // coste de frame (T15.5b)
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboScene.fb);
        gl.viewport(0, 0, fboScene.width, fboScene.height);
        drawFrame(pipeline, {
          camPos: cam.pos,
          basis: cam.basis,
          width: fboScene.width,
          height: fboScene.height,
          steps: stepsValue,
          diskView: diskViewValue,
          redshift: flash,
          stretch: flash * STRETCH_GAIN,
          time: visualTime, // advección del disco (T11.3/T22.1b): reloj de pared vivo; sonda = simTime
          lens: lensMode, // cielo lensado/rectilíneo (T15.6b)
          grav: gravMode, // GR/newtoniana (T15.6b)
          spin: spinMode, // a* de Kerr (T20.3; 0 = Schwarzschild)
        });
        drawQuad(gl, program, quad);
        // Bright pass -> A (resolución media).
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, fboScene.tex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboBright.fb);
        gl.viewport(0, 0, fboBright.width, fboBright.height);
        brightPipeline.use();
        drawQuad(gl, brightProgram, quad);
        // Blur H: A -> B.
        gl.bindTexture(gl.TEXTURE_2D, fboBright.tex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboBlur.fb);
        gl.viewport(0, 0, fboBlur.width, fboBlur.height);
        blurPipeline.use();
        blurPipeline.set('uStep', [1 / fboBright.width, 0]);
        drawQuad(gl, blurProgram, quad);
        // Blur V: B -> A (ping-pong; el resultado queda en A).
        gl.bindTexture(gl.TEXTURE_2D, fboBlur.tex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboBright.fb);
        gl.viewport(0, 0, fboBright.width, fboBright.height);
        blurPipeline.set('uStep', [0, 1 / fboBright.height]);
        drawQuad(gl, blurProgram, quad);
        // Compose -> canvas: escena (unit 0) + bloom (unit 1).
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, fboScene.tex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, fboBright.tex);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        composePipeline.use();
        drawQuad(gl, composeProgram, quad);
        if (typeof performance !== 'undefined') {
          canvas.setAttribute('data-frame-ms', (performance.now() - t0).toFixed(2));
        }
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

      // Sonda de máscara (T3.3a/T3.3b; T15.1): la sombra se mide por la ALPHA del FBO
      // de escena (máscara exacta captured?0:1) — el fondo es negro puro y el color del
      // canvas ya no la distingue. bg-max/disk-lit salen del canvas post-compose.
      const publishMask = () => {
        const w = canvas.width;
        const h = canvas.height;
        const n = w * h;
        const buf = new Uint8Array(n * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        let lit = 0; // píxeles con emisión (solo modo vista-disco)
        let bgMax = 0; // luminancia máxima (canal RGB máx / 255): proxy de "hay estrellas"
        // T17.6: histograma de luminancia de píxeles encendidos (vista-disco) — ancla de
        // nitidez de nubes en el gate. Entero y determinista (A3).
        const hist = diskViewValue !== 0 ? new Uint32Array(256) : null;
        for (let i = 0; i < n; i += 1) {
          const o = i * 4;
          const m = Math.max(buf[o], buf[o + 1], buf[o + 2]);
          if (m > bgMax) bgMax = m;
          if (diskViewValue !== 0 && m > 8) {
            lit += 1;
            hist[m] += 1;
          }
        }
        canvas.setAttribute('data-bg-max', (bgMax / 255).toFixed(4));
        if (diskViewValue !== 0) {
          canvas.setAttribute('data-disk-frac', (lit / n).toFixed(4));
          // Contraste de disco (T17.6): p99−p50 de la luminancia de píxeles encendidos,
          // normalizado a [0,1]. Percentiles por acumulación del histograma (sin sort).
          const half = lit >> 1;
          const top = lit - Math.max(1, (lit / 100) | 0); // índice del p99 (cola ~1%)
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
        // Máscara de sombra: alpha del FBO de escena (FLOAT si RGBA16F; UNSIGNED_BYTE en
        // fallback). En SS 2× (T15.5b) el FBO es 2× el canvas: la sonda lee su resolución.
        const hdr = fboScene.hdr;
        const mw = fboScene.width;
        const mh = fboScene.height;
        const mn = mw * mh;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboScene.fb);
        const mask = hdr ? new Float32Array(mn * 4) : new Uint8Array(mn * 4);
        gl.readPixels(0, 0, mw, mh, gl.RGBA, hdr ? gl.FLOAT : gl.UNSIGNED_BYTE, mask);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        const isShadow = (o) => (hdr ? mask[o + 3] < 0.5 : mask[o + 3] < 128);
        let shadow = 0;
        let cx = 0;
        let cy = 0;
        for (let y = 0; y < mh; y += 1) {
          for (let x = 0; x < mw; x += 1) {
            if (isShadow((y * mw + x) * 4)) {
              shadow += 1;
              cx += x;
              cy += y;
            }
          }
        }
        canvas.setAttribute('data-black-frac', (shadow / mn).toFixed(4));
        canvas.setAttribute('data-black-cx', shadow === 0 ? '0' : ((cx / shadow / mw) * 2 - 1).toFixed(4));
        canvas.setAttribute('data-black-cy', shadow === 0 ? '0' : ((cy / shadow / mh) * 2 - 1).toFixed(4));
        // Fila de referencia (T3.3b): fila central, primer/último píxel de sombra; convención de índice [k, k+1).
        const py = mh >> 1;
        let shadowLeft = -1;
        let shadowRight = -1;
        for (let x = 0; x < mw; x += 1) {
          if (isShadow((py * mw + x) * 4)) {
            if (shadowLeft === -1) shadowLeft = x;
            shadowRight = x;
          }
        }
        // Bordes en píxeles de canvas (la máscara vive en el FBO 2× cuando aa=2).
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
        renderFrame(cam, probeFlash);
        canvas.setAttribute('data-flash', probeFlash.toFixed(3));
        // Overlays (T15.6c1): el path de sonda no corre el loop; refresco único de la capa.
        hud.updateOverlays(computeOverlays(cam, sim.state.phase));
        // Panel de física (T5.5): en sonda lo abre &phys=1 (evidencia visual).
        hud.update(telemetry(sim), presetLabel, physValue !== null && physValue !== 0,
          computeShipMarker(cam, simSnapshot(sim), CAMERA_NEUTRAL_FRAME));
        publishMask();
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
        const hs = halfSize(size.width, size.height);
        // Escena a resolución SSAA (T22.6b: el resize conservaba el aaScale inicial;
        // antes perdía el supersampling al redimensionar la ventana).
        resizeFramebuffer(gl, fboScene, size.width * aaScale, size.height * aaScale);
        resizeFramebuffer(gl, fboBright, hs.width, hs.height);
        resizeFramebuffer(gl, fboBlur, hs.width, hs.height);
        gl.viewport(0, 0, canvas.width, canvas.height);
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
        if (Number.isNaN(hudT) || Math.abs(missionT - hudT) >= HUD_INTERVAL) {
          hud.update(telemetry(sim), presetLabel, physPanel, computeShipMarker(cam, snapShip, frame));
          hudT = missionT;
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
    })();
  };
  __req("frontend/main.js");
})();
