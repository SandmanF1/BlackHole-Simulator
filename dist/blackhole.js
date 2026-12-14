// dist/blackhole.js — generado por tools/bundle.mjs (T4.5). NO editar.
// Entrada: main.js — 20 módulo(s), orden topológico (dependientes primero).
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
  __modules["config.js"] = function (__req, __exports) {
    "use strict";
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
    const M = 1;                    // masa del agujero negro (unidades geométricas) — INAMOVIBLE
    const RS = 2 * M;               // radio de Schwarzschild
    const PHOTON_SPHERE = 3 * M;    // esfera de fotones (1.5 r_s), inestable
    const ISCO = 6 * M;             // última órbita circular estable (3 r_s)
    const B_CRIT = Math.sqrt(27) * M; // parámetro de impacto crítico de captura

    // --- Simulación ---
    const DT_SIM = 1 / 120;         // timestep fijo de simulación (s)
    const MAX_TICKS_PER_FRAME = 8;  // tope de ticks por frame (acumulador)

    // --- Balance de vuelo ---
    const SHIP_SPAWN_R = 10 * M;    // radio de spawn por defecto de createShip (T2.1)
    const FUEL_MAX_KG = 500;        // combustible máximo
    const FUEL_BURN_RATE = 1;       // consumo por segundo de empuje máximo
    const THRUST_MAX = 0.5;         // aceleración máxima de propulsores (geométricas/s²)
    const TIDAL_WARN_R = 6 * RS;    // radio donde arranca el warning de marea
    const TIDAL_DESTROY_R = 1.2 * RS; // radio de destrucción estructural
    const HULL_DAMAGE_RATE = 1;     // daño estructural por segundo a warning = 1

    // --- Presets de órbita (T5.1): escenarios de teclas 1–4 ---
    // {name, opts} — opts se pasan tal cual a createSim/createShip: r = periastro
    // (unidades geométricas, M = 1), e = excentricidad; atRest = spawn en reposo
    // (caída radial L=0; exige e = 0). Tabla congelada; los nombres los muestra
    // el HUD al aplicar el preset.
    const ORBIT_PRESETS = Object.freeze([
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
    const RENDER_STEPS = 384;       // pasos de raymarching por píxel (budget; camino ~24: incluye el swing por encima del BH para la imagen superior del disco)
    const RENDER_STEPS_CAP = 512;   // tope del loop GLSL (bound compile-time)
    const PROBE_CAP = 100000;       // tope de ?probe=N (B9): drivea el loop de ticks; sin tope, ?probe=1e9 cuelga el gate hasta timeout
    const RENDER_FOCAL = 1.5;       // focal de cámara (unidades NDC-y; FOV vertical ≈ 67°)
    const RENDER_DT = 0.0625;       // paso de integración del fotón (parámetro λ; error leapfrog ~ dt·camino)
    const RENDER_ESCAPE_R = 12 * M; // radio de escape de la máscara de sombra
    const RENDER_DPR_CAP = 2;       // tope de devicePixelRatio
    const DISK_INNER_R = 3 * RS;    // disco de acreción: radio interior
    const DISK_OUTER_R = 12 * RS;   // disco de acreción: radio exterior
    const BEAMING_STRENGTH = 0.6;   // intensidad del beaming doppler (uniform)
    const STAR_DENSITY = 14;        // rejilla del campo estelar por unidad de dirección (T3.4)

    // --- Fondo no lensado + nebula (T5.2) ---
    const STAR_BG_DENSITY = 7;      // rejilla de la capa no lensada (más espaciada que STAR_DENSITY)
    const STAR_BG_GAIN = 0.6;       // atenuación lineal de la capa no lensada
    const STAR_BG_DEPTH = 200;      // profundidad del sky sphere: celdas desplazadas por camPos/depth (parallax)
    const NEBULA_STRENGTH = 0.045;  // intensidad lineal de la nebula (sutil; no toca la máscara de sombra)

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
    const CAM_POS = Object.freeze([8 * M, 0, 6 * M]); // r_obs = 10 M (triángulo 6-8-10), elevación 36.87°
    const CAM_WORLD_UP = Object.freeze([0, 0, 1]); // eje polar (el plano ecuatorial es z=0)

    // --- Cámara dinámica (T4.7) ---
    const CAM_FOLLOW_DIST = 3 * M;   // chase: distancia radial detrás de la nave
    const CAM_DAMP = 4;              // amortiguación exponencial del chase (1/s)
    const CAM_MOVE_SPEED = 2;        // traslación de la cámara libre (unidades/s)
    const CAM_MOUSE_SENS = 0.0025;   // rotación por delta de ratón (rad/px)
    // Hook de verificación visual `&cam=ship` (solo modo sonda): dt grande para
    // converger el chase (factor de amortiguación 1-exp(-CAM_DAMP·dt) ≈ 1).
    const CAM_PROBE_SETTLE_DT = 10;

    // --- HUD ---
    const HUD_Z_CLAMP = 1e4;        // clamp máximo del redshift (nunca Infinity)
    const HUD_UPDATE_HZ = 20;       // frecuencia de actualización del HUD

    // --- Semilla ---
    const DEFAULT_SEED = 0x414C4F4E; // "ALON" en ASCII; semilla por defecto del sim

    // --- Conversión geométricas ↔ display (CODATA; consumidas por units.js) ---
    const GEO_KM_PER_SOLAR_MASS = 1.4766250385;   // GM_sun/c² en km
    const GEO_S_PER_SOLAR_MASS = 4.925490947e-6;  // GM_sun/c³ en s

    __exports["M"] = M;
    __exports["RS"] = RS;
    __exports["PHOTON_SPHERE"] = PHOTON_SPHERE;
    __exports["ISCO"] = ISCO;
    __exports["B_CRIT"] = B_CRIT;
    __exports["DT_SIM"] = DT_SIM;
    __exports["MAX_TICKS_PER_FRAME"] = MAX_TICKS_PER_FRAME;
    __exports["SHIP_SPAWN_R"] = SHIP_SPAWN_R;
    __exports["FUEL_MAX_KG"] = FUEL_MAX_KG;
    __exports["FUEL_BURN_RATE"] = FUEL_BURN_RATE;
    __exports["THRUST_MAX"] = THRUST_MAX;
    __exports["TIDAL_WARN_R"] = TIDAL_WARN_R;
    __exports["TIDAL_DESTROY_R"] = TIDAL_DESTROY_R;
    __exports["HULL_DAMAGE_RATE"] = HULL_DAMAGE_RATE;
    __exports["ORBIT_PRESETS"] = ORBIT_PRESETS;
    __exports["RENDER_STEPS"] = RENDER_STEPS;
    __exports["RENDER_STEPS_CAP"] = RENDER_STEPS_CAP;
    __exports["PROBE_CAP"] = PROBE_CAP;
    __exports["RENDER_FOCAL"] = RENDER_FOCAL;
    __exports["RENDER_DT"] = RENDER_DT;
    __exports["RENDER_ESCAPE_R"] = RENDER_ESCAPE_R;
    __exports["RENDER_DPR_CAP"] = RENDER_DPR_CAP;
    __exports["DISK_INNER_R"] = DISK_INNER_R;
    __exports["DISK_OUTER_R"] = DISK_OUTER_R;
    __exports["BEAMING_STRENGTH"] = BEAMING_STRENGTH;
    __exports["STAR_DENSITY"] = STAR_DENSITY;
    __exports["STAR_BG_DENSITY"] = STAR_BG_DENSITY;
    __exports["STAR_BG_GAIN"] = STAR_BG_GAIN;
    __exports["STAR_BG_DEPTH"] = STAR_BG_DEPTH;
    __exports["NEBULA_STRENGTH"] = NEBULA_STRENGTH;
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
    __exports["CAM_PROBE_SETTLE_DT"] = CAM_PROBE_SETTLE_DT;
    __exports["HUD_Z_CLAMP"] = HUD_Z_CLAMP;
    __exports["HUD_UPDATE_HZ"] = HUD_UPDATE_HZ;
    __exports["DEFAULT_SEED"] = DEFAULT_SEED;
    __exports["GEO_KM_PER_SOLAR_MASS"] = GEO_KM_PER_SOLAR_MASS;
    __exports["GEO_S_PER_SOLAR_MASS"] = GEO_S_PER_SOLAR_MASS;
  };
  __modules["checks.js"] = function (__req, __exports) {
    "use strict";
    // Aserciones compartidas (B4/T6.2c): módulo PURO (A1: sin DOM), contrato único
    // de validación de valores para los módulos del proyecto. Los mensajes siguen
    // el formato estándar del proyecto (`<name> debe ser ..., recibido: <valor>`).
    // Convenciones: aserciones escalares (value, name); la de vectores (name, v)
    // — convención mayoritaria (camera/render), adoptada por gravity.js en T6.2c3. Dominios idénticos a las copias locales que sustituye: la
    // unificación es de mantenimiento, no de comportamiento.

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

    // v es un array de 3 números finitos. Orden (name, v): convención mayoritaria
    // (camera/render), adoptada por gravity.js en T6.2c3. Mensajes verbatim de
    // camera.js/render.js (ids.; gravity migrará a este estilo).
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
  __modules["rng.js"] = function (__req, __exports) {
    "use strict";
    // PRNG mulberry32 puro y determinista (regla A3: RNG externo prohibido en lógica).
    // Estado uint32 explícito: rngNext(state) -> {value, state}. Sin side effects, sin DOM (A1).

    const { assertUint32 } = __req('checks.js');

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

    // Estado inicial aislado por subsistema: deriva un uint32 de (semilla global, nombre).
    // Nombres distintos o semillas distintas producen streams no colisionantes.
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

    // Semilla derivada para reinicios (T4.8): un paso mulberry32 sobre el stream
    // nombrado de la semilla actual. Determinista (A3): misma (seed, purpose) =>
    // misma semilla nueva; seeds distintas => semillas distintas (prácticamente
    // seguro). purpose es el nombre del stream (p. ej. 'restart').
    function deriveSeed(seed, purpose) {
      return rngNext(streamState(seed, purpose)).state;
    }

    __exports["rngNext"] = rngNext;
    __exports["randInt"] = randInt;
    __exports["pick"] = pick;
    __exports["streamState"] = streamState;
    __exports["deriveSeed"] = deriveSeed;
  };
  __modules["state.js"] = function (__req, __exports) {
    "use strict";
    // Estado del simulador como dato puro (T1.9): forma, máquina de estados y
    // serialización canónica. CAPA PURA (A1): sin DOM. Inmutabilidad: createState/transition
    // devuelven objetos congelados; un comando inaplicable devuelve el MISMO estado (no-op).
    // La serialización canónica sigue el contrato del oráculo (AGENTS.md): claves ordenadas,
    // números exactos (JSON.stringify es round-trip shortest), -0 -> 0, NaN/Infinity abortan.
    const { streamState } = __req('rng.js');
    const { assertUint32 } = __req('checks.js');

    const PHASE_BOOT = 'boot';
    const PHASE_FLYING = 'flying';
    const PHASE_CAPTURED = 'captured';
    const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED]);

    // Predicado de fase conocida (B1/T6.2a): fuente única de verdad — sim.js y
    // hud.js lo importan en vez de duplicar el Set. El Set nunca se exporta
    // (inmutabilidad real: los consumidores no pueden mutarlo).
    function isKnownPhase(phase) {
      return PHASES.has(phase);
    }

    // Máquina de estados: boot --start--> flying --capture--> captured.
    // 'capture' lo dispara la física al cruzar el horizonte (T2.3), nunca la entrada.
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

    // Validación completa del estado: la usan transition y canonicalState (fail-fast sobre
    // datos corruptos). Las claves extra de futuras fases (T2.x) son admitidas: el validador
    // solo comprueba las seis canónicas; la serialización generaliza sobre lo que exista.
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

    // Estado inicial en fase boot. rngState se deriva de la semilla vía streamState (A3:
    // toda aleatoriedad nace de una semilla inyectada; el estado lleva su PRNG explícito).
    // ship se copia: el array del llamador puede mutar después sin tocar el estado.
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

    // Transición de fase pura. Comando inexistente o inaplicable en la fase actual => no-op:
    // se devuelve el MISMO objeto congelado (identidad estricta, CA de T1.9). Map.get con
    // comandos arbitrarios ('constructor', '__proto__') devuelve undefined => no-op seguro.
    function transition(state, command) {
      assertState(state);
      const t = TRANSITIONS.get(command);
      if (t === undefined || state.phase !== t.from) return state;
      return Object.freeze({ ...state, phase: t.to });
    }

    // Serialización canónica recursiva: claves ordenadas, números exactos, -0 -> 0,
    // NaN/Infinity abortan, tipos no serializables (undefined, function, bigint, symbol) abortan.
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

    // String canónico del estado completo. Valida la forma antes de serializar: un estado
    // corrupto aborta aquí (mismo criterio que el oráculo, T1.10).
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
  __modules["integrator.js"] = function (__req, __exports) {
    "use strict";
    // Integrador RK4 de paso fijo para sistemas de 1ª/2ª orden genéricos. FUNCIÓN PURA (A1).
    // Estado = array plano de números; deriv(state) -> array de derivadas (misma longitud).
    // Sistemas de 2ª orden se codifican como [pos, vel] con deriv que devuelve [vel, acel].
    // Validación fail-fast: dt > 0 finito; estado y derivadas finitas (NaN/Infinity aborta).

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
  __modules["vec.js"] = function (__req, __exports) {
    "use strict";
    // Álgebra vectorial 3D del proyecto (B5/T6.2d): módulo PURO (A1: sin DOM),
    // fuente única de verdad para los módulos puros de física y cámara.
    // Convenciones (pin-eadas por tests/vec.test.mjs — regresión ante "simplificaciones"):
    //   - Vectores como arrays planos [x, y, z]; sin clases ni estado.
    //   - Dos normalizaciones, ambas explícitas:
    //       vNorm(a)       lanza en vector nulo/norma no finita (fail-fast físico;
    //                      la usa gravity.js — un dir nulo en photonStep debe abortar,
    //                      no propagar NaN ni colgar el integrador);
    //       vNormOrZero(a) guarda a [0,0,0] (la usan camera.js/render.js, cuyos
    //                      chequeos de degeneración producen los mismos mensajes
    //                      'base degenerada' que antes de la unificación).
    //   - La canonización -0 → 0 (nz, convención del oráculo) NO vive aquí: es
    //      canonización escalar de salida (camera.js/render.js), fuera del alcance B5.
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

    // Normalización con fail-fast: lanza si la norma no es finita o es cero.
    // (El guard original de gravity solo cubría l <= 0/NaN; Infinity se colaba y
    // devolvía NaN. Dominio inalcanzable tras assertVec3, pero el contrato
    // fijado en la cabecera exige abortar.)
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
  __modules["gravity.js"] = function (__req, __exports) {
    "use strict";
    // Campo gravitatorio y geodésicas (fotones y nave) en Schwarzschild. FUNCIÓN PURA (A1).
    // Unidades geométricas G = c = 1. Vectores como arrays planos [x, y, z].
    const { step } = __req('integrator.js');
    const { assertVec3, assertPositiveM } = __req('checks.js');
    const { vDot, vCross, vLen, vNorm } = __req('vec.js');

    // Álgebra vectorial: fuente única en src/vec.js (B5/T6.2d). vSub/vAdd/vScale
    // no se usan aquí; sus consumidores los importan directamente de vec.js.

    // --- Geodésica de fotones (null, exacta en Schwarzschild) ---
    // Parámetro de impacto al infinito: b² = |r⃗ × d⃗|². Ecuación (equivalente a Binet u''+u = 3Mu²):
    //   a⃗ = −3M·b²·r⃗ / r⁵
    // `dir` es la dirección que define b (congelada en el estado inicial durante la integración).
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

    // --- Traza de un rayo fotón con corte por horizonte ---
    // Integra [r⃗, v⃗] con RK4 (b² congelado) hasta: captura (r ≤ horizonR), escape
    // (r > escapeR y velocidad radial > 0), o agotar maxSteps (oscilación indeterminada
    // cerca de la esfera de fotones, b ≈ b_crit). Devuelve {captured, escaped, minR, steps, samples}.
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

    // --- Deflexión total de un rayo en régimen débil ---
    // Integra el estado [r⃗, v⃗] con RK4 (b² congelado en t=0) hasta que el rayo escapa
    // (radio > K·radio inicial). Devuelve el ángulo de deflexión α entre la dirección
    // inicial y la final (radianes). Precisión: colas truncadas ~ M·b/r_fín² (ver tests).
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
    // Aceleración VECTORIAL cartesiana exacta (G=c=1, d/dτ tiempo propio), con L = |r⃗×v⃗|
    // (momento angular específico conservado) y r = |r⃗|:
    //   a⃗ = −(M/r² + 3M·L²/r⁴)·r̂
    // Relación con el ancla radial de AGENTS.md (aceleración radial coordenada):
    //   r̈ = a⃗·r̂ + L²/r³ = −M/r² + L²/r³ − 3M·L²/r⁴
    // El término +L²/r³ es centrífugo de coordenadas polares; en la segunda derivada
    // cartesiana d²r⃗/dτ² ya está incluido, por eso NO aparece en a⃗ (incluirlo lo contaría
    // dos veces y desplazaría el periastron/la ISCO). Verificado numéricamente contra la
    // ecuación de órbita Binet independiente u'' + u = M/L² + 3Mu² (ver T1.6/T1.7).
    // Esta forma reproduce el preceso 6πM/(a(1−e²)) y la ISCO en r = 6M
    // (órbitas circulares: L_circ² = M·r²/(r−3M)).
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
      const r4 = r2 * r2;
      // Magnitud radial (negativa => hacia el BH). Sin término centrífugo: ver comentario.
      const aRad = -(M / r2 + (3 * M * L * L) / r4);
      const k = aRad / rLen;
      return [r[0] * k, r[1] * k, r[2] * k];
    }

    // Momento angular específico L = |r⃗×v⃗| recalculado del estado (conservado sin empuje).
    function shipAngMom(r, v) {
      assertVec3('r', r);
      assertVec3('v', v);
      return vLen(vCross(r, v));
    }

    // Energía específica Ẽ de la geodésica temporal (constante del movimiento sin empuje):
    //   Ẽ² = (1 − 2M/r)·(1 + v²) + 2M·(r⃗·v⃗)²/r³  … forma cartensiana equivalente a
    //   Ẽ² = (1 − 2M/r)(1 + L²/r²) + (ṙ)², con ṙ = radial de v.
    // Se evalúa con la forma radial (más limpia numéricamente): Ẽ² = (ṙ)² + (1−2M/r)(1+L²/r²).
    function shipEnergy(r, v, L, M) {
      assertVec3('r', r);
      assertVec3('v', v);
      assertPositiveM(M);
      const r2 = vDot(r, r);
      if (r2 === 0) throw new Error('shipEnergy: r = 0 (singularidad, fuera del dominio)');
      const rLen = Math.sqrt(r2);
      const vRad = vDot(r, v) / rLen; // ṙ (componente radial de la velocidad)
      const f = 1 - (2 * M) / rLen;
      const e2 = vRad * vRad + f * (1 + (L * L) / r2);
      if (e2 < 0) throw new Error('shipEnergy: Ẽ² < 0 (fuera del dominio físico)');
      return Math.sqrt(e2);
    }

    // --- Propagación RK4 de la nave ---
    // Estado = [x, y, z, vx, vy, vz]. Integra con RK4 (paso dt) la aceleración exacta
    // `shipAccel`, con L recalculado del estado en cada evaluación de la derivada
    // (conservado sin empuje; con empuje el empuje se suma como aceleración constante
    // por paso). Opcional: corte al cruzar el horizonte (horizonR) -> {captured}.
    // Devuelve el nuevo estado y, si hubo corte, información de captura.
    function propagateShip(state, dt, thrustAccel, M, opts = {}) {
      if (!Array.isArray(state) || state.length !== 6) {
        throw new Error('propagateShip: state debe ser [x, y, z, vx, vy, vz]');
      }
      for (let i = 0; i < 6; i++) {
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
      // L se recalcula del estado al inicio de cada paso (conservado sin empuje).
      const L = shipAngMom([state[0], state[1], state[2]], [state[3], state[4], state[5]]);
      const deriv = (s) => {
        const r = [s[0], s[1], s[2]];
        const v = [s[3], s[4], s[5]];
        const a = shipAccel(r, v, L, M);
        return [v[0], v[1], v[2], a[0] + thrust[0], a[1] + thrust[1], a[2] + thrust[2]];
      };
      const s = step(state, dt, deriv);
      const out = { state: s, captured: false };
      if (horizonR !== null) {
        const rl = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
        if (rl <= horizonR) out.captured = true;
      }
      return out;
    }
    // --- Anclas orbitales (T1.7) ---

    // Momento angular específico de órbita circular temporal: L_circ² = M·r²/(r−3M).
    // Solo existe para r > 3M (esfera de fotones); estable para r > 6M (ISCO).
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

    // Tiempo propio de caída radial desde reposo en r0 hasta el radio r (cicloidal cerrada):
    //   r(η) = (r0/2)·(1+cos η),  τ(η) = √(r0³/(8M))·(η + sin η),  η = arccos(2r/r0 − 1).
    // Dominio: 0 < r ≤ r0. Finita en el horizonte (r = 2M) y en la singularidad
    // (r → 0: τ → π·√(r0³/(8M))). Referencia analítica independiente de propagateShip.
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
    __exports["deflectAngle"] = deflectAngle;
    __exports["shipAccel"] = shipAccel;
    __exports["shipAngMom"] = shipAngMom;
    __exports["shipEnergy"] = shipEnergy;
    __exports["propagateShip"] = propagateShip;
    __exports["shipCircularL"] = shipCircularL;
    __exports["freeFallTau"] = freeFallTau;
  };
  __modules["observables.js"] = function (__req, __exports) {
    "use strict";
    // Observables gravitacionales (T1.8): redshift, dilatación estática, mareas y dominios.
    // FUNCIÓN PURA (A1), sin DOM. Unidades geométricas G = c = 1 (r en unidades de M).
    // Anclas (PLAN §especificación física / AGENTS.md):
    //   redshift emisora estática → observador en el infinito: 1 + z = 1/√(1 − r_s/r_emit)
    //   dilatación estática: dτ/dt = √(1 − r_s/r)
    //   marea de referencia (espaguetización): ~2M/r³  (límite newtoniano de la tensor Riemann)
    // Nota de firma (bugs.md #S4): el PLAN escribía `gravRedshift(zEmitter)` / `timeDilation(state)`,
    // no implementables antes de la forma de estado de T1.9; el CA ancla comportamiento estático
    // como función de r, por lo que las cinco funciones toman (r, M) escalares. La capa T2.x
    // extrae r del estado de la nave.
    // r_s = 2M y la esfera de fotones 3M se calculan desde la M del llamador (misma convención
    // que gravity.js); los clones de config.js (RS, PHOTON_SPHERE) reflejan la M por defecto.
    const { HUD_Z_CLAMP, TIDAL_WARN_R, TIDAL_DESTROY_R } = __req('config.js');
    const { assertFinite, assertPositiveM } = __req('checks.js');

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

    // Redshift gravitacional z de una emisora estática en radio r observada en el infinito:
    //   z = 1/√(1 − r_s/r) − 1,  r_s = 2M.  Monótono decreciente en r; para r ≫ r_s vale z ≈ M/r.
    // En r ≤ r_s no existen emisoras estáticas: el observable satura en HUD_Z_CLAMP
    // (nunca Infinity/NaN — robustez del HUD, CA de T1.8). Fail-fast en r ≤ 0.
    function gravRedshift(r, M) {
      assertRadius(r, 'r');
      assertPositiveM(M);
      const rs = 2 * M;
      if (r <= rs) return HUD_Z_CLAMP;
      const z = 1 / Math.sqrt(1 - rs / r) - 1;
      return Math.min(z, HUD_Z_CLAMP);
    }

    // Dilatación temporal estática dτ/dt = √(1 − r_s/r) de una emisora estática en r (exacta).
    // Dominio estático r ≥ r_s: en r = r_s vale 0 (frontera, fórmula finita) y crece hacia 1
    // cuando r → ∞. Para 0 < r < r_s la coordenada t ya no es temporal: fail-fast (no se
    // satura aquí porque el CA exige el valor exacto √(1−r_s/r), y r = 0 tampoco es admisible).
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
    // Escala exactamente ∝ 1/r³ (CA) y lineal en M. Alimenta el tidalWarning de T2.4.
    function tidalMagnitude(r, M) {
      assertRadius(r, 'r');
      assertPositiveM(M);
      return (2 * M) / (r * r * r);
    }

    // Warning progresivo de marea (T2.4) ∈ [0,1]: 0 para r >= warnR, 1 para r <= destroyR,
    // y entre ambos umbral lineal en la magnitud de marea:
    //   w(r) = (T(r) − T(warnR)) / (T(destroyR) − T(warnR)),  T = 2M/r³.
    // Monótono estrictamente creciente al acercarse (T ∝ 1/r³). La M se cancela en el
    // cociente: w es independiente de M para umbrales fijos (w = ((warnR/r)³−1)/((warnR/destroyR)³−1)).
    // Umbrales configurables por opts (CA T2.4); deben cumplir 0 < destroyR < warnR.
    // Dominio r >= 0: r = 0 (frontera admisible de los predicados) satura en 1 sin evaluar T(0).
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
    // En r = r_s la partícula está SOBRE el horizonte (falso), no dentro.
    // Dominio r ≥ 0: la frontera r = 0 es admisible y devuelve verdadero (CA de T1.8).
    function isInsideHorizon(r, M) {
      assertNonNegativeRadius(r, 'r');
      assertPositiveM(M);
      return r < 2 * M;
    }

    // Verdadero si r está estrictamente dentro de la esfera de fotones (r < 3M),
    // la órbita circular de fotones inestable. En r = 3M: sobre la esfera (falso).
    // Dominio r ≥ 0 (frontera r = 0 admisible, verdadero).
    function isInsidePhotonSphere(r, M) {
      assertNonNegativeRadius(r, 'r');
      assertPositiveM(M);
      return r < 3 * M;
    }
    __exports["gravRedshift"] = gravRedshift;
    __exports["timeDilation"] = timeDilation;
    __exports["tidalMagnitude"] = tidalMagnitude;
    __exports["tidalWarning"] = tidalWarning;
    __exports["isInsideHorizon"] = isInsideHorizon;
    __exports["isInsidePhotonSphere"] = isInsidePhotonSphere;
  };
  __modules["ship.js"] = function (__req, __exports) {
    "use strict";
    // Estado de la nave (T2.1 spawn, T2.2 propulsores): objeto dato puro + dinámica.
    // CAPA PURA (A1): sin DOM; la geodésica temporal la integra propagateShip (T1.6),
    // que este módulo reutiliza para los ticks con empuje.
    //
    // Spawn: punto de periastro a radio r con excentricidad e e inclinación orbital i,
    // fase azimutal φ0 derivada de la semilla (stream 'ship', A3). Forma unificada de
    // Darwin para el momento angular específico (M general):
    //   p = r·(1+e),  L² = p²·M / (p − M·(3+e²))
    // que en e=0 reduce exactamente a la circular temporal L_circ² = M·r²/(r−3M).
    // Dominio físico: r > 0, e ≥ 0, i ∈ [0, π] y p > M·(3+e²) (garantiza L² > 0; incluye
    // circulares, elípticas e hiperbólicas ligadas/no ligadas con periastro válido).
    const { M, RS, FUEL_MAX_KG, THRUST_MAX, FUEL_BURN_RATE, SHIP_SPAWN_R, HULL_DAMAGE_RATE, TIDAL_WARN_R, TIDAL_DESTROY_R } = __req('config.js');
    const { rngNext, streamState } = __req('rng.js');
    const { propagateShip } = __req('gravity.js');
    const { tidalWarning } = __req('observables.js');
    const { assertUint32, assertPositiveM, assertFinite } = __req('checks.js');

    // Orientación inicial: matriz de rotación identidad 3x3 (sin ambigüedad de sign,
    // a diferencia de un cuaternión). La rota la capa de actitud (T4.x), no los propulsores.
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

    // Crea la nave en órbita con periastro r, excentricidad e e inclinación i.
    // Determinista por semilla: mismo (seed, opts) => nave idéntica (deep-equal).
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
        // Caída radial (T5.1): spawn en reposo, L = 0; la geodésica de Darwin
        // (p/L) no aplica — la trayectoria es la cicloidal de freeFallTau.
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
        time: 0, // tiempo de misión acumulado (segundos de paso RK4)
        lastSignal: null, // telemetría de la última señal; se rellena en la captura (T2.3)
        damage: 0, // daño estructural acumulado por mareas ∈ [0,1] (T2.4)
      });
    }
    // --- Propulsores (T2.2, parte 2) ---
    // Convención de eje corporal (ROS REP-103): +x = adelante, +y = izquierda, +z = arriba.
    // `orient` mapea local->mundo (world = R·local), así que las direcciones mundo son
    // las COLUMNAS de R. Comandos abstractos: niveles ∈ [0,1] (la capa T4.1 traduce teclas
    // a niveles); ausente = 0. `brake` frena en sentido opuesto a la velocidad actual.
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
        if (typeof lv !== 'number' || !Number.isFinite(lv) || lv < 0 || lv > 1) {
          throw new Error(`${key} debe ser un nivel finito en [0,1], recibido: ${String(lv)}`);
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

    // Un tick de la nave: RK4 de la geodésica temporal (propagateShip, L instantáneo por
    // paso) + empuje constante del frame + consumo de combustible.
    // Combustible: burn = FUEL_BURN_RATE·(|a_empuje|/THRUST_MAX)·dt (empuje total de un
    // eje = 1 kg/s, coherente con config); se aplica el empuje completo si hay algo de
    // combustible al inicio del tick y el resultado se trunca a 0 (nunca negativo).
    // Sin combustible el empuje es no-op. El umbral de combustible se evalúa al inicio
    // del tick; la dirección del brake se congela en v del inicio (error O(dt²),
    // consistente con el paso fijo).
    // Captura (T2.3): si el estado integrado cruza r <= opts.horizonR (default RS),
    // alive pasa a false y se graba lastSignal = {pos, r, time} del tick de captura;
    // a partir de ahí la nave queda CONGELADA (stepShip devuelve el mismo objeto:
    // la última señal es telemetría final y el bucle del sim sigue corriendo sin errores).
    // Daño estructural por mareas (T2.4, opt-in `opts.tidal`): damage += HULL_DAMAGE_RATE·
    // tidalWarning(r)·dt; destrucción instantánea si r < opts.destroyR (default
    // TIDAL_DESTROY_R) o si damage >= 1. La destrucción por mareas TIENE PRECEDENCIA
    // sobre la captura del horizonte: destroyR (1.2·RS) > RS, así que toda trayectoria
    // que alcanza r <= horizonR con tidal activo cruzó antes r < destroyR (en un tick
    // previo —ya destruida— o a mitad del tick actual). Umbrales configurables
    // (opts.warnR/opts.destroyR, CA T2.4); con tidal inactivo (default) damage queda
    // intacto y la captura se comporta exactamente como en T2.3.
    // Devuelve una nave NUEVA congelada; `thrust` = |a_empuje|/THRUST_MAX (0 si no hay).
    function stepShip(ship, dt, commands, M, opts = {}) {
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
      const a = ship.fuel > 0 ? shipThrustAccel(commands, ship.orient, ship.vel) : [0, 0, 0];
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
          damage,
          alive: false,
          lastSignal: Object.freeze({ pos, r: rNew, time }),
        });
      }
      return Object.freeze({ ...ship, pos, vel, fuel, thrust: aMag, time, damage, alive, lastSignal });
    }

    // Evento de captura `ship_consumed`: se emite SOLO en la transición alive true->false
    // (garantiza 1× por vida de la nave: tras la captura stepShip es no-op de identidad
    // y prev === next). Pure: no muta ni depende del reloj.
    function shipConsumedEvent(prev, next) {
      if (prev === next) return null;
      return prev.alive === true && next.alive === false ? 'ship_consumed' : null;
    }

    __exports["createShip"] = createShip;
    __exports["shipThrustAccel"] = shipThrustAccel;
    __exports["stepShip"] = stepShip;
    __exports["shipConsumedEvent"] = shipConsumedEvent;
  };
  __modules["sim.js"] = function (__req, __exports) {
    "use strict";
    // Simulación de vuelo (T2.5): composición PURA del tick con orden canónico de fases.
    // CAPA PURA (A1): sin DOM; importable por Node. Decide de diseño (2026-12-13,
    // opción a con el usuario): `state.ship` (state.js, T1.9) SIGUE siendo el vector de
    // 6 números [x,y,z,vx,vy,vz] que consume propagateShip y serializa el oráculo; el
    // objeto de nave completo de ship.js (T2.1–T2.4) vive en `sim.ship`. El puente entre
    // ambas representaciones se sincroniza en la fase de compactación: [...pos, ...vel].
    //
    // ORDEN CANÓNICO DEL TICK (contrato de referencia; CA de T2.5):
    //   1. comandos     — valida el frame y aplica transiciones de fase ('start');
    //                     los comandos de empuje solo tienen efecto en fase 'flying'.
    //   2. física nave  — stepShip (RK4 + empuje + combustible + captura/mareas) si la
    //                     fase es 'flying'; si no, la nave se conserva (congelada).
    //   3. observables  — magnitudes derivadas del tick (por ahora r; T2.6 amplía a
    //                     telemetría completa z/dilatación/marea).
    //   4. eventos      — cola de eventos del tick, derivada de la TRANSICIÓN de la nave
    //                     (shipConsumedEvent), ANTES de compactar el estado: el evento
    //                     de captura existe en la cola en el mismo tick en que la fase
    //                     del estado pasa a 'captured' (la compactación lo materializa).
    //   5. compactar    — sincroniza state.ship (vector), aplica la transición 'capture'
    //                     si la nave murió este tick y avanza tick/simTime. Convención
    //                     del oráculo (tests/harness.mjs): el tick de muerte NO avanza
    //                     tick/simTime (es el tick terminal).
    //
    // Inmutabilidad: createSim/stepSim devuelven objetos congelados (mismo patrón que
    // state.js/ship.js). Las allocations por tick (nave nueva, arrays congelados) son el
    // contrato established de la capa pura; el pooling de A5 aplica a la capa DOM
    // (main.js/render.js, T4.x/T5.4), que consume estos datos de solo lectura.
    const { M, DT_SIM, RS, TIDAL_WARN_R, TIDAL_DESTROY_R, MAX_TICKS_PER_FRAME, CAPTURE_FLASH_TICKS } = __req('config.js');
    const {
      createState,
      transition,
      PHASE_FLYING,
      PHASE_CAPTURED,
      isKnownPhase,
    } = __req('state.js');
    const { createShip, stepShip, shipConsumedEvent } = __req('ship.js');
    const { gravRedshift, timeDilation, tidalMagnitude } = __req('observables.js');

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

    // Opciones de casco que stepShip recibe en cada tick (captura + mareas, T2.3/T2.4).
    // Se validan una sola vez, en createSim (fail-fast temprano, sin coste por tick).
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

    // Valida el frame de un tick. Los NIVELES de los comandos los valida shipThrustAccel
    // (vía stepShip) cuando la física corre; aquí solo se comprueba la forma contenedora,
    // porque en fases boot/captured los comandos de empuje se ignoran por diseño.
    function resolveFrame(frame) {
      if (frame === null || typeof frame !== 'object' || Array.isArray(frame)) {
        throw new Error(`frame debe ser un objeto, recibido: ${String(frame)}`);
      }
      const { commands = {}, dt = DT_SIM, phaseCommand = null } = frame;
      if (commands === null || typeof commands !== 'object' || Array.isArray(commands)) {
        throw new Error(`frame.commands debe ser un objeto, recibido: ${String(commands)}`);
      }
      if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
        throw new Error(`frame.dt debe ser finito y > 0, recibido: ${String(dt)}`);
      }
      if (phaseCommand !== null && phaseCommand !== 'start') {
        throw new Error(`frame.phaseCommand solo admite null o 'start' (la captura la dispara la física), recibido: ${String(phaseCommand)}`);
      }
      return { commands, dt, phaseCommand };
    }

    // Sim inicial: nave spawn (ship.js) + estado en fase boot (state.js) + obs/eventos vacíos.
    // opts: {r, e, inclination} -> createShip; {horizonR, tidal, warnR, destroyR} -> hullOpts.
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

    // Un tick canónico (ver orden arriba). Devuelve un sim NUEVO congelado.
    // frame: {commands?, dt?, phaseCommand?} — todos opcionales (defaults: {}, DT_SIM, null).
    function stepSim(sim, frame = {}) {
      assertSimShape(sim, 'stepSim');
      const { commands, dt, phaseCommand } = resolveFrame(frame);

      // 1. COMANDOS: transición de fase ('start': boot -> flying; no-op en cualquier otra).
      let state = sim.state;
      if (phaseCommand !== null) {
        state = transition(state, phaseCommand);
      }

      // 2. FÍSICA NAVE: solo en fase 'flying'. En boot/captured la nave se conserva.
      const flying = state.phase === PHASE_FLYING;
      const ship = flying ? stepShip(sim.ship, dt, commands, M, sim.hullOpts) : sim.ship;

      // 3. OBSERVABLES: magnitudes derivadas del tick (mínimas en T2.5; T2.6 las amplía).
      const obs = Object.freeze({ r: Math.hypot(ship.pos[0], ship.pos[1], ship.pos[2]) });

      // 4. EVENTOS: cola del tick derivada de la transición de la nave (prev -> next),
      //    ANTES de compactar. shipConsumedEvent emite 'ship_consumed' solo en alive
      //    true->false (1x por vida: la nave muerta es un no-op de identidad).
      const consumed = shipConsumedEvent(sim.ship, ship);
      const events = consumed === null ? EMPTY_EVENTS : Object.freeze([consumed]);

      // 5. COMPACTAR: sincroniza el vector state.ship con la nave y materializa fase/
      //    contadores. Tick de muerte: transición 'capture' y tick/simTime CONGELADOS
      //    (convención del oráculo, tests/harness.mjs). Tick sin física (boot/captured
      //    con nave muerta): el estado conserva identidad (mismo referencia).
      const shipVec = Object.freeze([...ship.pos, ...ship.vel]);
      if (!ship.alive && state.phase !== PHASE_CAPTURED) {
        // captureTick: tick de la transición (una sola vez; el estado es inmutable y
        // el reinicio crea un sim nuevo). Lo consumen el decaimiento del flash
        // (captureFlashLevel, T5.3a) y el HUD (T5.3c).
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
    // Campos (CA T2.6): r, v, z_grav, dilation, tidal, fuel, phase, missionTime, properTime.
    // Anclas (órbita circular r = 10M, M = 1): z_grav = 1/√(1−r_s/r)−1, dilation = √(1−r_s/r)
    // (observables estáticos de T1.8 evaluados en r de la nave), tidal = 2M/r³, v = L_circ/r.
    // Convención de tiempos: el integrador parametriza por TIEMPO PROPIO (ancla: la captura
    // radial de T2.3 coincide con la cicloidal de freeFallTau, τ propio, rel 2.2e-4), así que
    // ship.time ES el tiempo propio de la nave y missionTime = state.simTime es el reloj de
    // misión. En vuelo ambos acumulan el mismo dt (idénticos bit a bit); en el tick de muerte
    // el reloj de misión se congela (convención del oráculo) mientras el tiempo propio cuenta
    // el tick final: properTime = missionTime + dt.
    // Dominio del horizonte: z_grav satura en HUD_Z_CLAMP (gravRedshift) y la dilatación
    // estática se extiende por continuidad a 0 para r < r_s (timeDilation exige r ≥ r_s):
    // la telemetría de una nave capturada nunca lanza ni produce NaN (T5.3 la mostrará).
    function telemetry(sim) {
      assertSimShape(sim, 'telemetry');
      const r = sim.obs.r;
      const v = Math.hypot(sim.ship.vel[0], sim.ship.vel[1], sim.ship.vel[2]);
      const dilation = r >= RS ? timeDilation(r, M) : 0;
      return Object.freeze({
        r,
        v,
        z_grav: gravRedshift(r, M),
        dilation,
        tidal: tidalMagnitude(r, M),
        fuel: sim.ship.fuel,
        phase: sim.state.phase,
        missionTime: sim.state.simTime,
        properTime: sim.ship.time,
      });
    }

    // DTO de solo lectura para render/HUD/telemetría (T3.6/T2.6): composición congelada
    // de los artefactos del último tick. No copia la nave (ya es inmutable por contrato).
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
        // captureTick: tick de la captura (-1 = nunca capturada; sentinel entero,
        // canonical-safe). El estado final vive aquí para HUD/render (T5.3).
        captureTick: sim.state.captureTick === undefined ? -1 : sim.state.captureTick,
      });
    }

    // Nivel del flash de captura (T5.3a): decaimiento lineal 1 → 0 en
    // CAPTURE_FLASH_TICKS frames desde la captura, clamp [0,1]. Puro y determinista
    // (frames = frames renderizados desde la captura, los cuenta main.js).
    function captureFlashLevel(frames) {
      if (!Number.isInteger(frames) || frames < 0) {
        throw new Error(`captureFlashLevel: frames debe ser entero >= 0, recibido: ${String(frames)}`);
      }
      const level = 1 - frames / CAPTURE_FLASH_TICKS;
      return level < 0 ? 0 : level > 1 ? 1 : level;
    }

    // --- Acumulador de timestep fijo (T4.2, capa pura) ---
    // Frame pacing (A2): el runtime inyecta elapsed real; el acumulador lo trocea
    // en ticks de DT_SIM. Estado {carry} en segundos; advanceAccumulator es PURO:
    // devuelve un objeto NUEVO congelado {ticks, carry} y nunca muta la entrada.
    // Semántica:
    //   - elapsed no finito o negativo => 0 ticks (carry se conserva; frontera).
    //   - ticks = floor((carry + elapsed) / DT_SIM + TICK_TOL), acotado a
    //     [0, maxTicks]. TICK_TOL (segundos) absorbe la representación binaria de
    //     múltiplos exactos de DT_SIM: sin él, p. ej. 3·(1/120)/(1/120) puede dar
    //     2.999… y floor caería a 2.
    //   - tope alcanzado con backlog restante => backlog descartado (carry = 0):
    //     un frame largo no genera catch-up en slow-motion en frames posteriores.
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
  __modules["gl.js"] = function (__req, __exports) {
    "use strict";
    // Primitivas WebGL1 (T3.1). Capa GPU: el único módulo de src/ que toca la GPU
    // (lint de capa en tests/gl.test.mjs; main.js conserva el bootstrap DOM).
    // SIN LÓGICA DE JUEGO: cero imports — solo contexto, shaders, quad a pantalla
    // completa y pipeline de uniforms. Estilo fail-fast: errores con el log del driver.

    const CONTEXT_TYPES = ['webgl', 'experimental-webgl'];

    // Contexto WebGL1 desde un canvas. attrs se reenvía tal cual a getContext.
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
      for (const type of CONTEXT_TYPES) {
        const gl = canvas.getContext(type, attrs);
        if (gl !== null && typeof gl === 'object') return gl;
      }
      throw new Error('createGLContext: contexto no disponible (canvas sin soporte WebGL)');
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

    // Programa linkado desde fuentes GLSL ES. Los shaders se liberan tras el link
    // (el programa conserva el código compilado). Aborta con el log del driver.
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

    // Quad a pantalla completa: 2 triángulos cubriendo el clip space [-1,1]²,
    // atributo vec2 (aPos). Datos subidos una sola vez (STATIC_DRAW). Las typed
    // arrays no congelan (spec); el contenido solo alimenta el buffer estático.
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

    // Pipeline de uniforms: resuelve las localizaciones UNA vez (construcción) y
    // despacha set() tipado con validación fail-fast. spec: {nombre: tipo} con tipo
    // en f1|i1|v2|v3|v4|m3|m4. NaN/Infinity se rechaza (contrato del oráculo). Una
    // localización null (uniform optimizado fuera por el compilador GLSL) NO falla
    // la construcción — es comportamiento normal del driver — pero set() sobre ella
    // aborta con mensaje explícito.
    const UNIFORM_TYPES = Object.freeze({
      f1: { glsl: 'float', size: null },
      i1: { glsl: 'int', size: null },
      v2: { glsl: 'vec2', size: 2 },
      v3: { glsl: 'vec3', size: 3 },
      v4: { glsl: 'vec4', size: 4 },
      m3: { glsl: 'mat3', size: 9 },
      m4: { glsl: 'mat4', size: 16 },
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
            else gl.uniformMatrix4fv(loc, false, value);
          }
        }
      }

      function use() {
        gl.useProgram(program);
      }

      return Object.freeze({ names, set, use });
    }
    __exports["createGLContext"] = createGLContext;
    __exports["compileShader"] = compileShader;
    __exports["createProgram"] = createProgram;
    __exports["createQuad"] = createQuad;
    __exports["drawQuad"] = drawQuad;
    __exports["uniformPipeline"] = uniformPipeline;
  };
  __modules["render.js"] = function (__req, __exports) {
    "use strict";
    // Composición de escena (T3.6): capa de render por frame. Recibe el pipeline
    // de uniforms (src/gl.js) y una vista de solo lectura; arma los uniforms de la
    // escena raymarchada desde el snapshot del sim y dibuja. CERO estado de juego:
    // nunca muta el snapshot ni el sim (A1); sin DOM — el cableado de plataforma
    // (main.js, T4.3/T4.5) inyecta canvas, resolución y modo de cámara.
    // Estilo fail-fast homólogo a gl.js: errores con mensaje explícito.

    const {
      M, RS, RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_DT, RENDER_ESCAPE_R,
      RENDER_DPR_CAP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, BEAMING_STRENGTH,
      STAR_BG_DENSITY, STAR_BG_GAIN, STAR_BG_DEPTH, NEBULA_STRENGTH,
      CAM_POS, CAM_WORLD_UP,
    } = __req('config.js');
    const { assertVec3 } = __req('checks.js');
    const { vSub, vCross, vNormOrZero } = __req('vec.js');
    // uRedshift/uStretch llegan por view (nivel de captura, T5.3b); no viven en
    // config.js porque son estado de frame, no constantes de escena.

    // Spec de uniforms de la escena (espejo de la spec inline de main.js hasta
    // T4.5; el bundler importará este módulo y borrará la duplicación).
    const SCENE_UNIFORMS = Object.freeze({
      uCamPos: 'v3',
      uCamBasis: 'm3',
      uM: 'f1',
      uHorizonR: 'f1',
      uFocal: 'f1',
      uEscapeR: 'f1',
      uDt: 'f1',
      uSteps: 'i1',
      uResolution: 'v2',
      uStarDensity: 'f1',
      uStarBgDensity: 'f1',
      uStarBgGain: 'f1',
      uStarBgDepth: 'f1',
      uNebula: 'f1',
      uRedshift: 'f1',
      uStretch: 'f1',
      uDiskIn: 'f1',
      uDiskOut: 'f1',
      uBeaming: 'f1',
      uDiskView: 'f1',
    });

    // Base de cámara column-major (right | up | forward, direcciones mundo;
    // convención REP-103: forward = hacia el objetivo). Idéntica a main.js.
    // Aborta si la posición es degenerada (paralela al up: base no definida).
    function cameraBasis(camPos, worldUp = CAM_WORLD_UP) {
      assertVec3('cameraBasis: camPos', camPos);
      assertVec3('cameraBasis: worldUp', worldUp);
      const fwd = vNormOrZero(vSub([0, 0, 0], camPos)); // objetivo = origen
      const right = vNormOrZero(vCross(fwd, worldUp));
      if (!Number.isFinite(right[0]) || (right[0] === 0 && right[1] === 0 && right[2] === 0)) {
        throw new Error('cameraBasis: cámara paralela al worldUp (base degenerada)');
      }
      const up = vCross(right, fwd);
      // Canonicalización -0 → 0 (convención del oráculo): los cross products con
      // componentes nulos generan -0; los uniforms se despachan canónicos.
      const nz = (x) => (x === 0 ? 0 : x);
      return Object.freeze([
        nz(right[0]), nz(right[1]), nz(right[2]),
        nz(up[0]), nz(up[1]), nz(up[2]),
        nz(fwd[0]), nz(fwd[1]), nz(fwd[2]),
      ]);
    }

    // Posición de cámara según el modo: 'ship' = posición de la nave en el
    // snapshot; 'free' = cámara libre (default CFG.CAM_POS). Solo lectura.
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

    // Resolución de frame en píxeles de dispositivo: escala CSS por DPR con tope
    // (RENDER_DPR_CAP). Enteros ≥ 1; aborta ante entradas inválidas.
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

    // Dibuja un frame de la escena: usa el pipeline, arma los 20 uniforms de la
    // escena y deja el quad dibujado (el draw lo emite quien posea el pipeline;
    // aquí se despacha todo vía pipeline para mantener el orden testeable).
    // view: {camPos: vec3, basis?: mat3, width: entero>0, height: entero>0,
    //        steps?: entero, diskView?: 0|1, redshift?: [0,1], stretch?: [0,1]}.
    // steps se clampea a [1, RENDER_STEPS_CAP]
    // (bound compile-time del loop GLSL); diskView default 0 (composición
    // completa). basis: base de cámara column-major [right|up|fwd] opcional
    // (T4.7b); default = cameraBasis(camPos) (look-at al origen).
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

      pipeline.use();
      pipeline.set('uCamPos', camPos);
      pipeline.set('uCamBasis', basis === null ? cameraBasis(camPos) : basis);
      pipeline.set('uM', M);
      pipeline.set('uHorizonR', RS);
      pipeline.set('uFocal', RENDER_FOCAL);
      pipeline.set('uEscapeR', RENDER_ESCAPE_R);
      pipeline.set('uDt', RENDER_DT);
      pipeline.set('uSteps', steps);
      pipeline.set('uResolution', [width, height]);
      pipeline.set('uStarDensity', STAR_DENSITY);
      // Fondo no lensado + nebula (T5.2): densidad/ganancia/profundidad de la capa
      // con parallax e intensidad de la nebula (dirección inicial del rayo).
      pipeline.set('uStarBgDensity', STAR_BG_DENSITY);
      pipeline.set('uStarBgGain', STAR_BG_GAIN);
      pipeline.set('uStarBgDepth', STAR_BG_DEPTH);
      pipeline.set('uNebula', NEBULA_STRENGTH);
      pipeline.set('uRedshift', redshift);
      pipeline.set('uStretch', stretch);
      pipeline.set('uDiskIn', DISK_INNER_R);
      pipeline.set('uDiskOut', DISK_OUTER_R);
      pipeline.set('uBeaming', BEAMING_STRENGTH);
      pipeline.set('uDiskView', diskView);
    }

    __exports["SCENE_UNIFORMS"] = SCENE_UNIFORMS;
    __exports["cameraBasis"] = cameraBasis;
    __exports["cameraFromSnapshot"] = cameraFromSnapshot;
    __exports["frameSize"] = frameSize;
    __exports["drawFrame"] = drawFrame;
  };
  __modules["units.js"] = function (__req, __exports) {
    "use strict";
    // Conversión de unidades geométricas (G=c=1, distancias/tiempos en unidades de M) ↔ display.
    // ÚNICA fuente de conversión del proyecto (regla de PLAN.md §especificación física).
    // Funciones puras con validación fail-fast; sin DOM (regla A1).
    //
    // CONTRATO DE SUPERFICIE (B7/T6.3b) — decisión congelada KEEP + contrato:
    //   Consumidas por src:  geomToKm, geomToSeconds (hud.js — display físico).
    //   API pública deliberada (tests + internas; el display las consumirá en
    //   Hito 7/8 — podarlas ahora rompería comportamiento testeado sin beneficio):
    //     kmToGeom, secondsToGeom, convert, makePixelScale,
    //     kmPerGeomUnit, secondsPerGeomUnit.
    // La superficie de exports está pineada por tests/config_units.test.mjs:
    // añadir/quitar/renombrar un export exige actualizar este contrato y el test.
    const { GEO_KM_PER_SOLAR_MASS, GEO_S_PER_SOLAR_MASS } = __req('config.js');
    const { assertFinite } = __req('checks.js');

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

    __exports["kmPerGeomUnit"] = kmPerGeomUnit;
    __exports["secondsPerGeomUnit"] = secondsPerGeomUnit;
    __exports["geomToKm"] = geomToKm;
    __exports["kmToGeom"] = kmToGeom;
    __exports["geomToSeconds"] = geomToSeconds;
    __exports["secondsToGeom"] = secondsToGeom;
    __exports["convert"] = convert;
    __exports["makePixelScale"] = makePixelScale;
  };
  __modules["hud.js"] = function (__req, __exports) {
    "use strict";
    // HUD en pantalla (T4.4): capa de plataforma (DOM) — allowlist de gl.test.mjs.
    // Construye la estructura DOM (panel de telemetría + overlay de pantallas) y
    // la actualiza SOLO desde telemetry(sim): cero estado propio del HUD, cero
    // física. Excepción acotada: el nombre del preset de órbita activo (label de
    // update, T5.1b) — dato de UI, no físico. Tipografía monospace; layout fijo
    // (panel arriba-izquierda, overlay centrado con tamaño acotado) => sin
    // solapamiento desde 720p.
    //
    // Display físico: km y segundos vía units.js asumiendo M = 1 masa solar
    // (default de units.js); r en r_s (r/RS) es adimensional y no depende de la
    // masa. z_grav se clampea a HUD_Z_CLAMP (nunca Infinity en pantalla).
    //
    // Pantallas por fase: boot (título + prompt ENTER), flying (oculta), captured
    // (título + estadísticas finales). El arranque con ENTER lo cablea main.js
    // (flanco confirm de input.js); la reiniciación en captured es T4.8.
    //
    // Estilo fail-fast homólogo al resto de src/: errores con mensaje explícito.
    const { RS, FUEL_MAX_KG, HUD_Z_CLAMP, PHOTON_SPHERE, ISCO } = __req('config.js');
    const { geomToKm, geomToSeconds } = __req('units.js');
    const { PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED, isKnownPhase } = __req('state.js');

    // Valida el DTO de telemetry(sim): números finitos + fase conocida. La lista
    // de claves finitas se DERIVA de FIELD_SPECS (B8/T6.3c) — sin listas paralelas.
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

    // Formateo de duraciones con unidad SI adaptativa: para M = 1 masa solar los
    // tiempos de misión orbitan en ms/µs (1 M⊙ = GEO_S_PER_SOLAR_MASS s); en
    // segundos fijos la lectura colapsa a 0.000. Base: units.js (fuente única).
    const DURATION_UNITS = Object.freeze([[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']]);
    function formatDuration(geomT) {
      const s = geomToSeconds(geomT, 1);
      if (s === 0) return '0.000 s'; // cero no cae en la notación exponencial
      for (const [scale, suffix] of DURATION_UNITS) {
        if (Math.abs(s) >= scale) return `${(s / scale).toFixed(3)} ${suffix}`;
      }
      return `${s.toExponential(2)} s`;
    }

    // Tabla ÚNICA campo→(clave DTO, formateador) (B8/T6.3c): deriva FIELDS (orden
    // del panel) y FINITE_KEYS (validación de assertTelemetry). Añadir un campo
    // exige editar solo esta tabla. `preset` no tiene DTO (viene del label de
    // update); `phase` se valida con isKnownPhase, no con el chequeo finito.
    const clampedZ = (t) => Math.min(t.z_grav, HUD_Z_CLAMP); // clamp único de 1+z
    const FIELD_SPECS = Object.freeze({
      phase: { dto: null, format: (t) => t.phase },
      r: { dto: 'r', format: (t) => `${(t.r / RS).toFixed(3)} rs  (${geomToKm(t.r, 1).toFixed(2)} km)` },
      v: { dto: 'v', format: (t) => `${t.v.toFixed(4)} c` },
      '1+z': { dto: 'z_grav', format: (t) => clampedZ(t).toFixed(4) },
      dilation: { dto: 'dilation', format: (t) => t.dilation.toFixed(4) },
      tidal: { dto: 'tidal', format: (t) => t.tidal.toExponential(2) },
      fuel: { dto: 'fuel', format: (t) => `${t.fuel.toFixed(1)} / ${FUEL_MAX_KG} kg` },
      t_mission: { dto: 'missionTime', format: (t) => formatDuration(t.missionTime) },
      t_proper: { dto: 'properTime', format: (t) => formatDuration(t.properTime) },
      preset: { dto: null, format: null }, // se rellena aparte desde el label
    });
    const FIELDS = Object.freeze(Object.keys(FIELD_SPECS));
    const FINITE_KEYS = Object.freeze(
      Object.values(FIELD_SPECS).filter((s) => s.dto !== null).map((s) => s.dto),
    );

    // Formateo de cada campo (monospace, alineación por padEnd). Derivado de la
    // tabla única: `preset` queda fuera (format null — lo pone el label de update).
    function formatFields(t) {
      const out = {};
      for (const name of FIELDS) {
        const spec = FIELD_SPECS[name];
        if (spec.format !== null) out[name] = spec.format(t);
      }
      return out;
    }

    // Contenido del panel de física (T5.5): radios de referencia desde config.js
    // (horizonte RS, esfera de fotones PHOTON_SPHERE, ISCO) como guías en
    // pantalla + el r actual contra cada uno y la región en la que se halla.
    // Unidades: r en r_s (adimensional) y km vía units.js (M = 1 masa solar).
    function formatPhysics(t) {
      const ref = (label, x) => `${label}`.padEnd(12) + `${(x / RS).toFixed(3)} rs  (${geomToKm(x, 1).toFixed(2)} km)`;
      const ratio = (label, x) => `${label}`.padEnd(12) + `×${(t.r / x).toFixed(2)}`;
      const zone = t.r < RS ? 'dentro del horizonte'
        : t.r < PHOTON_SPHERE ? 'horizonte–fotones'
          : t.r < ISCO ? 'fotones–ISCO' : 'fuera del ISCO';
      return [
        ref('horizonte', RS),
        ref('fotones', PHOTON_SPHERE),
        ref('ISCO', ISCO),
        ref('r actual', t.r),
        ratio('×horizonte', RS),
        ratio('×fotones', PHOTON_SPHERE),
        ratio('×ISCO', ISCO),
        'zona'.padEnd(12) + zone,
      ].join('\n');
    }

    function makeEl(doc, tag) {
      // Elemento real del DOM: style/children los aporta el navegador (son
      // getter-only en Element — asignarlos lanza TypeError en strict mode).
      return doc.createElement(tag);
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

      // Panel de física (T5.5, toggle F): arriba-derecha (sin solapar el panel de
      // telemetría ni el overlay centrado); oculto por defecto.
      const physPanel = makeEl(doc, 'div');
      physPanel.setAttribute('data-hud-phys', 'panel');
      Object.assign(physPanel.style, {
        position: 'absolute', right: '12px', top: '10px', whiteSpace: 'pre', display: 'none',
      });
      root.appendChild(physPanel);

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
          body: 'agujero negro Schwarzschild — simulación navegable\n\nPULSE ENTER — iniciar\nWASD propulsores · Shift freno · C cámara · P pausa',
        },
        [PHASE_CAPTURED]: {
          title: 'NAVE CAPTURADA',
          body: 'el horizonte no permite escapar',
        },
      };

      // Actualización: SOLO desde el DTO de telemetry(sim) (fuente única).
      // label (opcional, T5.1b): nombre del preset de órbita activo; null/undefined
      // limpia el campo ('—'). Fail-fast ante cualquier otro valor no string.
      // physics (opcional, T5.5): booleano que conmuta el panel de física;
      // undefined => false. Fail-fast ante cualquier valor no booleano.
      function update(t, label = null, physics = false) {
        assertTelemetry(t);
        if (label !== null && label !== undefined
            && (typeof label !== 'string' || label.length === 0)) {
          throw new Error(`hud: label debe ser string no vacío o null, recibido: ${String(label)}`);
        }
        if (typeof physics !== 'boolean') {
          throw new Error(`hud: physics debe ser booleano, recibido: ${String(physics)}`);
        }
        const fmt = formatFields(t);
        for (const name of FIELDS) {
          if (name === 'preset') continue; // se rellena aparte (no viene del DTO)
          fieldEls[name].textContent = `${name}`.padEnd(9) + fmt[name];
        }
        fieldEls.preset.textContent = 'preset'.padEnd(9) + (label ?? '—');
        // Panel de física (T5.5): visible solo con physics=true; contenido desde
        // el DTO + constantes de config.js (formatPhysics).
        physPanel.style.display = physics ? 'block' : 'none';
        if (physics) physPanel.textContent = formatPhysics(t);
        if (t.phase === PHASE_FLYING) {
          screen.style.display = 'none';
          return;
        }
        const cfg = screens[t.phase];
        screenTitle.textContent = cfg.title;
        if (t.phase === PHASE_CAPTURED) {
          // Last message (T5.3c): estadísticas finales de la vida con el mismo
          // formateo del panel (1+z clampeado vía clampedZ, tidal desde la tabla).
          screenBody.textContent = `${cfg.body}\n\nr ${(t.r / RS).toFixed(3)} rs · v ${t.v.toFixed(4)} c\n`
            + `1+z ${clampedZ(t).toFixed(4)} · tidal ${fmt.tidal}\n`
            + `misión ${fmt.t_mission} · propio ${fmt.t_proper} · combustible ${fmt.fuel}`;
        } else {
          screenBody.textContent = cfg.body;
        }
        screen.style.display = 'block';
      }

      return Object.freeze({ root, update });
    }
    __exports["createHud"] = createHud;
  };
  __modules["audio.js"] = function (__req, __exports) {
    "use strict";
    // Audio procedural WebAudio (T5.4): capa de plataforma con guard completo.
    // Todo el sonido nace de un AudioContext inyectado vía factory; si la factory
    // no es función, devuelve null o el contexto es inválido (Node/headless sin
    // gesto), createAudio retorna un no-op completo (nunca lanza, nunca muta).
    //
    // Sin acoplamiento con sim (A1): update consume un DTO de telemetry. El estado
    // propio del módulo es solo UI: nodos del drone (construidos una sola vez) y
    // re-armando del beep. Drone: oscilador grave -> lowpass -> gain ->
    // destination; el gain sigue la marea (setTargetAtTime suaviza). Silencio en
    // pausa/mute. Beep de warning: envelope corto en el cruce AL ALZA del umbral
    // de marea (1x por cruce; se re-arra al bajar del umbral).
    const {
      AUDIO_DRONE_FREQ, AUDIO_FILTER_HZ, AUDIO_DRONE_GAIN,
      AUDIO_WARN_TIDAL, AUDIO_BEEP_HZ, AUDIO_BEEP_GAIN, AUDIO_BEEP_S,
    } = __req('config.js');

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

      // Beep de warning: oscilador + envelope de vida corta (nodos por evento, no
      // por frame — A5 aplica al steady-state del drone, que se construye 1x).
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
        // Construye el drone en el primer gesto de usuario (política de autoplay).
        // Si la factory devuelve null o un objeto inválido (sin AudioContext),
        // permanece no-op para siempre. Idempotente.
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
        // t: DTO de telemetry; flags: {paused, muted}. Gain ∝ marea (clamp [0,1]);
        // 0 en pausa/mute; beep 1x por cruce al alza del umbral de marea.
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
  __modules["camera.js"] = function (__req, __exports) {
    "use strict";
    // Cámara dinámica pura (T4.7a): estado congelado {mode, pos, basis} y
    // updateCamera(state, {frame, snapshot, dt}) -> estado nuevo congelado.
    // Capa pura (A1): sin DOM ni GPU; solo lectura del snapshot del sim.
    //
    // Modos:
    // - 'ship': chase con amortiguación exponencial (factor 1-exp(-CAM_DAMP·dt))
    //   hacia el punto radial por detrás de la nave (ship.pos - r̂·CAM_FOLLOW_DIST);
    //   la base mira a la nave (lookAt) con mundo CAM_WORLD_UP.
    // - 'free': traslación en el plano de la cámara (thrustForward/thrustLeft/
    //   thrustUp del frame, ∝ dt·CAM_MOVE_SPEED) + rotación por deltas de ratón
    //   (yaw alrededor del up, pitch alrededor del right) con re-ortogonalización
    //   de la base tras cada rotación (deriva numérica acotada).
    // La conmutación (flanco cameraToggle) sólo opera en fase 'flying': fuera de
    // ella es no-op (el flanco ya fue drenado por buildFrame; no se re-encola).
    //
    // Convención de signos: mouseDX > 0 mira a la DERECHA de la base actual;
    // mouseDY > 0 mira ABAJO. La base es column-major [right|up|fwd] (direcciones
    // mundo), idéntica a la spec uCamBasis del shader.
    const {
      CAM_POS, CAM_WORLD_UP, CAM_FOLLOW_DIST, CAM_DAMP, CAM_MOVE_SPEED, CAM_MOUSE_SENS,
    } = __req('config.js');
    const { PHASE_FLYING } = __req('state.js');
    const { assertVec3 } = __req('checks.js');
    const { vSub, vAdd, vScale, vCross, vDot, vNormOrZero } = __req('vec.js');

    const MODES = new Set(['ship', 'free']);

    // Canonicalización -0 → 0 (convención del oráculo): los products/cross con
    // componentes nulos generan -0; el estado de cámara se despacha canónico.
    const nz = (x) => (x === 0 ? 0 : x);

    // Base lookAt column-major: mira de pos hacia target con mundo `up`.
    // Aborta si pos∥up (right degenerada). Exportada para tests y reutilización.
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

    // Rota la base por yaw (alrededor del up) y pitch (alrededor del right) y la
    // re-ortogonaliza: right' = norm(fwd × up), up' = right' × fwd (convención
    // lookAt). mouseDX>0 => mira a la derecha; mouseDY>0 => mira abajo.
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
    function createCamera(mode = 'free', pos = CAM_POS) {
      if (!MODES.has(mode)) {
        throw new Error(`createCamera: modo desconocido '${String(mode)}' (esperados: ship|free)`);
      }
      assertVec3('createCamera: pos', pos);
      return Object.freeze({
        mode,
        pos: Object.freeze([...pos]),
        basis: lookAt(pos, [0, 0, 0]),
      });
    }

    // Paso de cámara: frame = buildFrame(input) (niveles + flancos + deltas de
    // ratón), snapshot = simSnapshot(sim) (solo lectura), dt = segundos de sim
    // del frame (≥ 0; con dt=0 la amortiguación y la traslación son no-op y sólo
    // se aplica la rotación de ratón). Devuelve estado nuevo congelado.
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
      for (const key of ['thrustForward', 'thrustLeft', 'thrustUp', 'mouseDX', 'mouseDY']) {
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
        return Object.freeze({ mode, pos: Object.freeze(pos), basis: lookAt(pos, shipPos) });
      }

      // Modo libre: rotación por ratón (independiente de dt) + traslación ∝ dt.
      const basis = rotateBasis(state.basis, frame.mouseDX, frame.mouseDY);
      const right = col(basis, 0);
      const up = col(basis, 1);
      const fwd = col(basis, 2);
      const step = CAM_MOVE_SPEED * dt;
      const delta = vAdd(
        vAdd(vScale(fwd, frame.thrustForward * step), vScale(right, frame.thrustLeft * step)),
        vScale(up, frame.thrustUp * step),
      );
      const pos = vAdd(state.pos, delta);
      return Object.freeze({ mode, pos: Object.freeze(pos), basis });
    }

    __exports["lookAt"] = lookAt;
    __exports["createCamera"] = createCamera;
    __exports["updateCamera"] = updateCamera;
  };
  __modules["input.js"] = function (__req, __exports) {
    "use strict";
    // Capa de input (T4.1): capa PURA sin DOM — recibe eventos sintéticos
    // (códigos de tecla, deltas de ratón) y produce comandos abstractos.
    // El cableado real (listeners → keyPress/keyRelease/mouseMove/mousePress)
    // lo hace main.js en T4.3. Sin estado de juego: solo traduce teclas/ratón.
    // Estilo fail-fast homólogo al resto de src/: errores con mensaje explícito.

    // --- Tablas de mapeo congeladas (contrato de controles, AGENTS.md) ---
    // Ejes de empuje: { axis, sign }. Claves opuestas del mismo eje se cancelan
    // (suma con signo + clamp [0,1]): W+S → thrustForward = 0. El contrato del
    // buque (ship.js) no tiene eje inverso/derecha: S y D solos son inertes
    // (queda registrado en bugs.md #S11).
    const THRUST_KEYS = Object.freeze({
      KeyW: Object.freeze({ axis: 'thrustForward', sign: 1 }),
      ArrowUp: Object.freeze({ axis: 'thrustForward', sign: 1 }),
      KeyS: Object.freeze({ axis: 'thrustForward', sign: -1 }),
      ArrowDown: Object.freeze({ axis: 'thrustForward', sign: -1 }),
      KeyA: Object.freeze({ axis: 'thrustLeft', sign: 1 }),
      ArrowLeft: Object.freeze({ axis: 'thrustLeft', sign: 1 }),
      KeyD: Object.freeze({ axis: 'thrustLeft', sign: -1 }),
      ArrowRight: Object.freeze({ axis: 'thrustLeft', sign: -1 }),
      Space: Object.freeze({ axis: 'thrustUp', sign: 1 }),
    });

    // Brake: Shift izquierdo o derecho (nivel 1 mientras estén oprimidos).
    const BRAKE_KEYS = Object.freeze(['ShiftLeft', 'ShiftRight']);

    // Teclas de flanco (disparan UNA vez por pulsación física; el flanco se
    // consume en buildFrame): C = cámara, P = pausa, Enter = confirmar,
    // R = reinicio con la misma semilla (T4.8; solo activo en captured),
    // 1–4 = presets de órbita (T5.1b; frame.preset con el índice mayor),
    // M = mute de audio (T5.4b; conmuta el mute propio de main.js),
    // F = panel de física (T5.5; conmuta la visibilidad del panel en main.js).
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
    });

    // Estado mutable del input (lo mutan keyPress/keyRelease/mouseMove/mousePress;
    // buildFrame lo drena: consume flancos pendientes y deltas acumulados).
    function createInput() {
      return {
        heldKeys: new Set(),      // teclas físicamente oprimidas ahora
        pendingEdges: new Set(),  // acciones de flanco pendientes de consumir
        mouseDX: 0,               // delta acumulado del ratón (consumido al build)
        mouseDY: 0,
        mouseButtons: new Set(),  // botones del ratón oprimidos ahora
      };
    }

    function assertCode(code) {
      if (typeof code !== 'string' || code.length === 0) {
        throw new Error(`keyPress/keyRelease: code debe ser string no vacío, recibido: ${String(code)}`);
      }
    }

    // Tecla oprimida: la agrega a heldKeys; si mapea a una acción de flanco,
    // encola el flanco (aunque la tecla se suelte antes del build).
    function keyPress(input, code) {
      assertCode(code);
      if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
        throw new Error('keyPress: input inválido (use createInput)');
      }
      input.heldKeys.add(code);
      const action = Object.hasOwn(EDGE_KEYS, code) ? EDGE_KEYS[code] : null;
      if (action !== null) input.pendingEdges.add(action);
    }

    // Tecla liberada: la quita de heldKeys. NO borra flancos pendientes (una
    // pulsación siempre produce su flanco, aunque keyRelease preceda al build).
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

    const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

    // Construye el frame de comandos abstractos desde el estado actual:
    // { thrustForward, thrustLeft, thrustUp, brake } — niveles [0,1] opuestos
    // cancelados; { cameraToggle, pause, confirm, restart, muteToggle,
    // physicsToggle } — flancos consumidos (una vez por pulsación); { preset } — índice 1–4 de preset de
    // órbita (0 = ninguno, mayor índice gana); { mouseDX, mouseDY } — deltas
    // consumidos y reiniciados; { mouseButtons } — botones oprimidos, ordenados.
    // Congelada.
    function buildFrame(input) {
      if (input === null || typeof input !== 'object'
          || !(input.heldKeys instanceof Set) || !(input.pendingEdges instanceof Set)
          || !(input.mouseButtons instanceof Set)) {
        throw new Error('buildFrame: input inválido (use createInput)');
      }
      const levels = { thrustForward: 0, thrustLeft: 0, thrustUp: 0 };
      for (const code of input.heldKeys) {
        const binding = Object.hasOwn(THRUST_KEYS, code) ? THRUST_KEYS[code] : null;
        if (binding !== null) levels[binding.axis] += binding.sign;
      }
      let brake = 0;
      for (const code of BRAKE_KEYS) {
        if (input.heldKeys.has(code)) { brake = 1; break; }
      }
      const frame = Object.freeze({
        thrustForward: clamp01(levels.thrustForward),
        thrustLeft: clamp01(levels.thrustLeft),
        thrustUp: clamp01(levels.thrustUp),
        brake,
        cameraToggle: input.pendingEdges.has('cameraToggle'),
        pause: input.pendingEdges.has('pause'),
        confirm: input.pendingEdges.has('confirm'),
        restart: input.pendingEdges.has('restart'),
        muteToggle: input.pendingEdges.has('muteToggle'),
        physicsToggle: input.pendingEdges.has('physicsToggle'),
        // Preset de órbita (T5.1b): índice 1–4; 0 = ninguno. Si varias teclas
        // 1–4 caen en el mismo frame gana la de mayor índice (determinista).
        preset: input.pendingEdges.has('preset4') ? 4
          : input.pendingEdges.has('preset3') ? 3
            : input.pendingEdges.has('preset2') ? 2
              : input.pendingEdges.has('preset1') ? 1 : 0,
        mouseDX: input.mouseDX,
        mouseDY: input.mouseDY,
        mouseButtons: Object.freeze(Array.from(input.mouseButtons).sort((a, b) => a - b)),
      });
      // Drenaje: los flancos y deltas quedan consumidos (el próximo frame los
      // ve en 0/false hasta la próxima pulsación/movimiento).
      input.pendingEdges.clear();
      input.mouseDX = 0;
      input.mouseDY = 0;
      return frame;
    }

    // Proyección del frame a los comandos del buque (los únicos 4 que acepta
    // stepShip; las claves UI cameraToggle/pause/confirm/restart/muteToggle/
    // physicsToggle se descartan).
    // Resultado listo para stepSim(sim, { commands: toShipCommands(buildFrame(input)) }).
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

    __exports["THRUST_KEYS"] = THRUST_KEYS;
    __exports["BRAKE_KEYS"] = BRAKE_KEYS;
    __exports["EDGE_KEYS"] = EDGE_KEYS;
    __exports["createInput"] = createInput;
    __exports["keyPress"] = keyPress;
    __exports["keyRelease"] = keyRelease;
    __exports["mouseMove"] = mouseMove;
    __exports["mousePress"] = mousePress;
    __exports["buildFrame"] = buildFrame;
    __exports["toShipCommands"] = toShipCommands;
  };
  __modules["shaders.js"] = function (__req, __exports) {
    "use strict";
    // Fuente canónica GLSL del fondo estelar procedural (T3.4) + referencia JS.
    // Módulo puro (A1: sin DOM/plataforma); el GLSL se consume como TEXTO.
    // main.js espeja estas funciones inline hasta el bundler de T4.5 (que
    // importará este módulo y eliminará la duplicación). tests/shaders.test.mjs
    // verifica el mirror por deriva de constantes.
    //
    // hash13 (Dave Hoskins): hash 3D determinista sin texturas ni estado —
    // compatible con A3 (sin RNG global ni estado oculto; el campo estelar es
    // función pura de la dirección). GLSL ES 1.0: smoothstep exige edge0 < edge1
    // (usar 1.0 - smoothstep(...) en vez de edge0 > edge1).

    const HASH_GLSL = `
    float hash13(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }
    `;

    // Capa de estrellas por celda: una candidata por celda de la rejilla
    // esferica dir*density; nucleo suave + temperatura de color variable.
    // Devolucion lineal (puede exceder 1; el framebuffer recorta).
    const STAR_GLSL = `
    vec3 starLayer(vec3 dir, float density) {
      vec3 p = dir * density;
      vec3 cell = floor(p);
      vec3 f = p - cell;
      vec3 sp = vec3(hash13(cell + 11.0), hash13(cell + 27.0), hash13(cell + 43.0));
      float d = length(f - sp);
      float rad = 0.06 + 0.06 * hash13(cell + 7.0);
      float core = 1.0 - smoothstep(0.0, rad, d);
      float mag = hash13(cell + 3.0);
      float on = step(0.65, mag);
      vec3 tint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.88, 0.72), hash13(cell + 5.0));
      return on * core * core * tint * (0.6 + 0.8 * mag);
    }

    // Variante con parallax (T5.2): la rejilla de celdas se desplaza por
    // camPos/depth — la traslación de cámara deriva las estrellas (parallax de
    // profundidad); la rotación solo cambia dir. depth ~ distancia del sky sphere.
    vec3 starLayerPar(vec3 dir, float density, vec3 camPos, float depth) {
      return starLayer(dir + camPos / depth, density);
    }
    `;

    // Nebulosa procedural sutil (T5.2): value noise trilinear de 3 octavas sobre
    // la dirección (hash13 con offset 71.0, sin textura ni estado — A3). Tinte
    // frío→violeta según la densidad local; normalizado por la suma de amplitudes
    // (componentes en [0,1]). Loop con bound compile-time (GLSL ES 1.0).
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

    // Efectos de captura (T5.3b): warp radial de espaguetización + redshift del
    // disco. uStretch/uRedshift = 0 en vuelo normal (el baseline del gate no
    // cambia: la máscara solo cuenta rayos capturados y el warp se aplica al ndc
    // antes del raymarching, sin alterar la captura en vuelo libre).
    const CAPTURE_GLSL = `
    vec2 stretchNdc(vec2 ndc, float stretch) {
      float m = length(ndc);
      return ndc * (1.0 + stretch * 0.8 * (1.0 - min(m, 1.0)));
    }

    vec3 redshiftDisk(vec3 em, float redshift) {
      return em * mix(vec3(1.0), vec3(1.0, 0.15, 0.08), redshift);
    }
    `;

    // Emision del disco en el cruce del plano ecuatorial p (p.z ~ 0), con
    // direccion de rayo rayDir (unitaria). Annulus [rIn, rOut]; temperatura
    // T ~ r^-3/4 mapeada a rampa caliente->fría; rachas deterministas con
    // hash13 en coordenadas polares (espiral phi + 5 ln r); beaming doppler
    // lineal beam = 1 - beamK * dot(phiHat, rayDir) con phiHat tangente a la
    // órbita progradada. Optically thin: quien llama acumula con descuento
    // de transmitancia (ver main.js / bundler T4.5).
    const DISK_GLSL = `
    vec3 diskEmit(vec3 p, vec3 rayDir, float M, float rIn, float rOut, float beamK) {
      float r = length(p.xy);
      if (r < rIn || r > rOut) return vec3(0.0);
      float t = (r - rIn) / (rOut - rIn);
      float temp = pow(rIn / r, 0.75);
      float phi = atan(p.y, p.x) + 2.0 * log(r);
      float streak = 0.70 + 0.50 * hash13(vec3(floor(r * 1.5), floor(phi * 4.0), 7.0));
      float edge = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.88, 1.0, t));
      vec3 hot = vec3(1.0, 0.92, 0.80);
      vec3 mid = vec3(1.0, 0.52, 0.14);
      vec3 cool = vec3(0.45, 0.10, 0.04);
      vec3 col = t < 0.5 ? mix(hot, mid, t * 2.0) : mix(mid, cool, (t - 0.5) * 2.0);
      vec3 phiHat = vec3(-p.y, p.x, 0.0) / r;
      float beam = 1.0 - beamK * dot(phiHat, rayDir);
      return col * (temp * temp) * streak * edge * beam * 0.8;
    }
    `;

    // Mirror JS de hash13: fract(x) = x - floor(x). Referencia de comportamiento
    // (determinismo/rango), NO bit-exacto con el float32 de la GPU.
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

    // Mirror JS de nebula (T5.2): misma matemática del value noise trilinear de
    // 3 octavas en float64. Referencia de comportamiento (determinismo/rango),
    // NO bit-exacto con el float32 de la GPU. Devuelve [r, g, b] en [0,1].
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
    __exports["DISK_GLSL"] = DISK_GLSL;
    __exports["hashStarJS"] = hashStarJS;
    __exports["nebulaJS"] = nebulaJS;
  };
  __modules["hooks.js"] = function (__req, __exports) {
    "use strict";
    // Parseo de los hooks de sonda `?probe=N&...` (B9/T6.3d): módulo PURO (A1) —
    // fuente única de los 9 hooks del gate headless. Consolida el regex + la
    // validación que main.js repetía 9 veces con chequeos ad-hoc inconsistentes:
    //   - probe: clampeado a [0, PROBE_CAP] (drivea el loop de ticks; sin tope,
    //     ?probe=1e9 cuelga el gate hasta el timeout).
    //   - steps: clampeado a [1, RENDER_STEPS_CAP] (default RENDER_STEPS).
    //   - flash: clampeado a [0, FLASH_CAP] (captureFlashLevel ya satura el nivel
    //     a [0,1]; el tope es simetría de contrato).
    //   - campos: componente no finito (p. ej. 400 dígitos → Infinity) se descarta
    //     a null (antes crashaba después vía assertVec3 de la cámara).
    //   - phys: valor crudo (se consume como `!== null && !== 0`; flag inofensivo).
    // El resto de la semántica es idéntica a la de main.js pre-refactor.
    const { RENDER_STEPS, RENDER_STEPS_CAP, PROBE_CAP, FLASH_CAP } = __req('config.js');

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

    // Parsea el query string completo y devuelve el objeto congelado de hooks.
    // Sin efectos secundarios; puro y determinista (testeable sin DOM).
    function parseProbeQuery(query) {
      const probeRaw = intHook(query, 'probe');
      const stepsRaw = intHook(query, 'steps');
      const flashRaw = intHook(query, 'flash');
      const camMatch = /(?:^|[?&])cam=(ship|free)(?:&|$)/.exec(query);
      const presetMatch = /(?:^|[?&])preset=([1-4])(?:&|$)/.exec(query);
      const shotRaw = intHook(query, 'shot');
      const diskRaw = intHook(query, 'disk');
      const physRaw = intHook(query, 'phys');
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
      });
    }
    __exports["parseProbeQuery"] = parseProbeQuery;
  };
  __modules["main.js"] = function (__req, __exports) {
    "use strict";
    // Bootstrap de runtime (T4.3): script ES cableado al grafo real vía bundler
    // (tools/bundle.mjs). Capa de plataforma: DOM + WebGL. Todo lo demás vive en
    // módulos puros: física (sim.js), input puro (input.js), render (render.js +
    // gl.js), GLSL canónico (shaders.js), constantes (config.js). Espejos
    // TEMPORALES ELIMINADOS: CFG (T4.2) y GLSL inline (T4.3 — FS_SOURCE se compone
    // de HASH_GLSL/STAR_GLSL/DISK_GLSL + main(); las declaraciones de uniforms se
    // derivan de SCENE_UNIFORMS, fuente única con el pipeline).
    //
    // Escena: raymarching de geodésicas null por píxel — integración
    // d²r⃗/dλ² = −3M·b²·r⃗/r⁵ con b² = |r⃗×d|² congelado al inicio (mismo contrato
    // que src/gravity.js); leapfrog sympléctico. Máscara de sombra: captura
    // (r < horizonte dentro del budget) → negro puro; escape (r > R_escape con
    // velocidad radial exterior) o budget agotado → fondo. Cámara estática en el
    // plano ecuatorial mirando al origen (modos de cámara: T4.7).
    //
    // Simulación (T4.2/T4.3): loop de timestep fijo con acumulador
    // (advanceAccumulator); el rAF inyecta elapsed real troceado en ticks de
    // DT_SIM (tope MAX_TICKS_PER_FRAME/frame). Auto-arranque provisional: el
    // primer tick pasa phaseCommand 'start' (boot -> flying); la pantalla boot con
    // confirm es T4.8. Flancos: cameraToggle lo consume la cámara (T4.7b);
    // pause/confirm son no-op hasta T4.8.
    //
    // Canvas escalable (T4.3): tamaño = frameSize(innerWidth, innerHeight,
    // devicePixelRatio) — enteros ≥ 1 con tope RENDER_DPR_CAP; listener resize
    // recalcula canvas + viewport.
    //
    // Modo sonda `?probe=N`: simula exactamente N ticks (el tick de arranque
    // cuenta como el primero) SIN rAF, renderiza un frame y publica en el canvas:
    // data-probe (ticks simulados), data-phase, data-ready, data-glsl-log,
    // data-black-frac, data-black-cx, data-black-cy, data-shadow-left/right,
    // data-bg-max. Override `&steps=N` (solo sonda) fija el budget de pasos.
    // `&shot=1` publica el framebuffer como PNG en data-shot; `&disk=1` vista de
    // solo-emisión del disco (data-disk-frac); `&cam=ship|free` fija el modo de
    // cámara; `&preset=N` (T5.1b) aplica el preset de órbita (data-preset);
    // `&campos=x,y,z` (T5.2b) reubica la cámara libre (evidencia de parallax).
    const {
      DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED,
      HUD_UPDATE_HZ, CAM_PROBE_SETTLE_DT,
      ORBIT_PRESETS, STRETCH_GAIN,
    } = __req('config.js');
    const { createSim, stepSim, telemetry, simSnapshot, createAccumulator, advanceAccumulator, captureFlashLevel } = __req('sim.js');
    const { createGLContext, createProgram, createQuad, drawQuad, uniformPipeline } = __req('gl.js');
    const { SCENE_UNIFORMS, frameSize, drawFrame } = __req('render.js');
    const { createHud } = __req('hud.js');
    const { createAudio } = __req('audio.js');
    const { createCamera, updateCamera } = __req('camera.js');
    const { deriveSeed } = __req('rng.js');
    const { PHASE_FLYING, PHASE_CAPTURED } = __req('state.js');
    const {
      createInput, keyPress, keyRelease, mouseMove, mousePress, buildFrame, toShipCommands,
    } = __req('input.js');
    const { HASH_GLSL, STAR_GLSL, NEBULA_GLSL, CAPTURE_GLSL, DISK_GLSL } = __req('shaders.js');
    const { parseProbeQuery } = __req('hooks.js');

    (function main() {
      'use strict';

      // --- Fuente GLSL del fragment shader (composición de fuentes canónicas) ---
      // Declara­ciones de uniforms derivadas de SCENE_UNIFORMS (render.js): la spec
      // del pipeline y el GLSL no pueden derivar (una declaración ausente => localización
      // null => set() aborta con mensaje explícito).
      const GLSL_TYPE = Object.freeze({ f1: 'float', i1: 'int', v2: 'vec2', v3: 'vec3', v4: 'vec4', m3: 'mat3', m4: 'mat4' });
      const uniformDecls = Object.entries(SCENE_UNIFORMS)
        .map(([name, type]) => `uniform ${GLSL_TYPE[type]} ${name};`)
        .join('\n');

      // Raymarching null: el loop lleva bound compile-time (exigencia GLSL ES 1.0);
      // el budget efectivo lo marca el uniform uSteps con break.
      const fsMain = [
        'void main() {',
        '  vec2 ndc = gl_FragCoord.xy / uResolution * 2.0 - 1.0;',
        '  ndc.x *= uResolution.x / uResolution.y;',
        '  ndc = stretchNdc(ndc, uStretch);', // espaguetización (T5.3b; 0 en vuelo normal)
        '  vec3 vel = normalize(uCamBasis * vec3(ndc, uFocal));',
        '  vec3 dir0 = vel;', // dirección inicial del rayo (fondo no lensado, T5.2)
        '  vec3 pos = uCamPos;',
        '  vec3 cv = cross(pos, vel);',
        '  float h2 = dot(cv, cv);', // b² congelado al inicio (contrato gravity.js)
        '  float captured = 0.0;',
        '  vec3 diskAcc = vec3(0.0);',
        '  float diskSeen = 0.0;',
        '  for (int i = 0; i < 512; i++) {',
        '    if (i >= uSteps) break;',
        '    float r = length(pos);',
        '    if (r < uHorizonR) { captured = 1.0; break; }',
        '    if (r > uEscapeR && dot(pos, vel) > 0.0) break;',
        '    float r2 = r * r;',
        '    vec3 acc = -3.0 * uM * h2 * pos / (r2 * r2 * r);',
        '    vec3 pPrev = pos;',
        '    float pz = pos.z;',
        '    vel += acc * uDt;',
        '    pos += vel * uDt;',
        '    if (pz * pos.z < 0.0 && diskSeen < 0.999) {', // cruce del plano ecuatorial
        '      vec3 hit = pPrev + (pos - pPrev) * (pz / (pz - pos.z));',
        '      vec3 em = diskEmit(hit, normalize(vel), uM, uDiskIn, uDiskOut, uBeaming);',
        '      diskAcc += em * max(0.0, 1.0 - diskSeen);',
        '      diskSeen = min(1.0, diskSeen + 0.6);',
        '    }',
        '  }',
        '  vec3 color;',
        '  if (uDiskView > 0.5) {', // sonda: solo emision del disco (fondo negro)
        '    color = captured > 0.5 ? vec3(0.0) : diskAcc;',
        '  } else if (captured > 0.5) {',
        '    color = vec3(0.0);', // captura: negro puro (mascara de sombra)
        '  } else {',
        // Fondo: capa lensada (dirección de escape, T3.4) + capa no lensada con
        // parallax (dirección inicial; la traslación de cámara la deriva, T5.2)
        // + nebula sutil. La máscara de sombra solo cuenta rayos capturados: el
        // fondo no altera la medición del gate.
        '    color = vec3(0.02, 0.024, 0.06) + starLayer(normalize(vel), uStarDensity)',
        '      + starLayerPar(dir0, uStarBgDensity, uCamPos, uStarBgDepth) * uStarBgGain',
        '      + nebula(dir0) * uNebula + redshiftDisk(diskAcc, uRedshift);',
        '  }',
        '  gl_FragColor = vec4(color, 1.0);',
        '}',
      ].join('\n');

      const VS_SOURCE = [
        'attribute vec2 aPos;',
        'void main() {',
        '  gl_Position = vec4(aPos, 0.0, 1.0);',
        '}',
      ].join('\n');

      const FS_SOURCE = [
        'precision highp float;',
        uniformDecls,
        HASH_GLSL,
        STAR_GLSL,
        NEBULA_GLSL,
        CAPTURE_GLSL,
        DISK_GLSL,
        fsMain,
      ].join('\n');

      // --- Canvas + modo sonda ---
      const canvas = document.getElementById('screen');
      if (canvas === null || typeof canvas.setAttribute !== 'function') {
        console.error('main: canvas #screen no encontrado');
        return;
      }

      // HUD (T4.4): se monta sobre el canvas y se actualiza SOLO desde
      // telemetry(sim); en el loop se refresca a HUD_UPDATE_HZ (config.js).
      const hud = createHud(document);
      const HUD_INTERVAL = 1 / HUD_UPDATE_HZ;
      let hudT = Number.NaN; // missionTime del último update (NaN = nunca)
      let presetLabel = null; // nombre del preset de órbita activo (T5.1b; null = ninguno)

      // Modo sonda: parseo de los 9 hooks en una sola llamada (src/hooks.js,
      // B9/T6.3d — topes PROBE_CAP/FLASH_CAP y validación consolidados; la
      // semántica de cada hook vive en la cabecera de hooks.js).
      // Sin match => modo rAF normal.
      const query = window.location.search;
      const hooks = parseProbeQuery(query);
      const probe = hooks.probe;            // ticks simulados sin rAF (tope PROBE_CAP)
      const stepsValue = hooks.steps;       // budget de raymarching (&steps, acotado)
      const diskViewValue = hooks.disk;     // &disk: vista de solo-emisión del disco
      const camProbeMode = hooks.cam;       // &cam=ship|free (modo de cámara sonda)
      const camposPos = hooks.campos;       // &campos=x,y,z (cámara libre; no finito → null)
      const flashValue = hooks.flash;       // &flash=K (nivel de flash; tope FLASH_CAP)
      const physValue = hooks.phys;         // &phys: panel de física (!== null && !== 0)
      const presetValue = hooks.preset;     // &preset=N (1–4)
      // Frame neutral para el hook de sonda: ceros en todos los ejes (updateCamera
      // exige la forma completa de buildFrame).
      const CAMERA_NEUTRAL_FRAME = Object.freeze({
        thrustForward: 0, thrustLeft: 0, thrustUp: 0, brake: 0,
        cameraToggle: false, pause: false, confirm: false,
        mouseDX: 0, mouseDY: 0, mouseButtons: Object.freeze([]),
      });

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
        fail('contexto WebGL no disponible');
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

      // Un frame de escena: uniforms vía pipeline (render.js drawFrame) + draw del
      // quad. La cámara (estado congelado de camera.js) aporta posición y base;
      // en el arranque (y modo sonda) es createCamera() default = CAM_POS + base
      // look-at al origen (idéntico al baseline del gate).
      // flash = nivel de captura [0,1] (T5.3b): redshift directo y stretch con
      // ganancia de config; 0 en vuelo normal (baseline del gate intacto).
      const renderFrame = (cam, flash = 0) => {
        drawFrame(pipeline, {
          camPos: cam.pos,
          basis: cam.basis,
          width: canvas.width,
          height: canvas.height,
          steps: stepsValue,
          diskView: diskViewValue,
          redshift: flash,
          stretch: flash * STRETCH_GAIN,
        });
        drawQuad(gl, program, quad);
      };

      // Sonda de máscara: readPixels completo + fracción/centroide de píxeles
      // negros (negro puro = captura; fondo nunca es 0). Solo modo sonda: la
      // asignación del buffer ocurre una vez por carga, no por frame del loop.
      const publishMask = () => {
        const w = canvas.width;
        const h = canvas.height;
        const buf = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        let black = 0;
        let cx = 0;
        let cy = 0;
        let lit = 0; // píxeles con emisión (solo modo vista-disco)
        let bgMax = 0; // luminancia máxima (canal RGB máx / 255): proxy de "hay estrellas"
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const o = (y * w + x) * 4;
            const m = Math.max(buf[o], buf[o + 1], buf[o + 2]);
            if (m > bgMax) bgMax = m;
            if (diskViewValue !== 0 && m > 8) lit += 1;
            if (buf[o] < 4 && buf[o + 1] < 4 && buf[o + 2] < 4) {
              black += 1;
              cx += x;
              cy += y;
            }
          }
        }
        const n = w * h;
        canvas.setAttribute('data-black-frac', (black / n).toFixed(4));
        canvas.setAttribute('data-black-cx', black === 0 ? '0' : ((cx / black / w) * 2 - 1).toFixed(4));
        canvas.setAttribute('data-black-cy', black === 0 ? '0' : ((cy / black / h) * 2 - 1).toFixed(4));
        canvas.setAttribute('data-bg-max', (bgMax / 255).toFixed(4));
        if (diskViewValue !== 0) {
          canvas.setAttribute('data-disk-frac', (lit / n).toFixed(4));
        }
        // Fila de referencia (T3.3b): fila central, primer/último píxel negro.
        // Convención: índice de píxel k cubre [k, k+1); el borde analítico se
        // compara en la misma convención (tools/shadow-edge.mjs).
        const py = h >> 1;
        let shadowLeft = -1;
        let shadowRight = -1;
        for (let x = 0; x < w; x += 1) {
          const o = (py * w + x) * 4;
          if (buf[o] < 4 && buf[o + 1] < 4 && buf[o + 2] < 4) {
            if (shadowLeft === -1) shadowLeft = x;
            shadowRight = x;
          }
        }
        canvas.setAttribute('data-shadow-left', String(shadowLeft));
        canvas.setAttribute('data-shadow-right', String(shadowRight));
      };

      // --- Simulación ---
      // Semilla por defecto de config.js ("ALON"). Cámara: estado puro de
      // camera.js; default 'free' en CAM_POS (mismo baseline del gate).
      let sim = createSim(DEFAULT_SEED);
      let cam = createCamera();

      if (probe !== null) {
        // Simula exactamente `probe` ticks sin rAF: el tick de arranque cuenta
        // como el primero; el resto se conduce por el acumulador con elapsed
        // conocido (lotes de MAX_TICKS_PER_FRAME·DT_SIM, clamp anti-backlog).
        let simulated = 0;
        // Hook &preset=N (T5.1b): sim nueva con los opts del preset + nombre al
        // HUD (la fase arranca en boot; el tick de arranque la pasa a flying).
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
        // Hook &cam=ship: fuerza el modo ship y converge el chase antes del
        // render único de la sonda (evidencia visual del modo chase sin
        // interacción; el loop no lo usa — ahí la conmutación es C en flying).
        if (camProbeMode === 'ship') {
          cam = updateCamera(createCamera('ship', cam.pos), CAMERA_NEUTRAL_FRAME,
            simSnapshot(sim), CAM_PROBE_SETTLE_DT);
        }
        // Hook &campos=x,y,z (T5.2b): reubica la cámara libre antes del render de
        // la sonda (evidencia de parallax sin interacción; no combina con &cam=ship).
        if (camposPos !== null && camProbeMode !== 'ship') {
          cam = createCamera('free', camposPos);
        }
        // Nivel de flash (T5.3b): en sonda lo fuerza &flash=K; sin hook, 0.
        const probeFlash = flashValue === null ? 0 : captureFlashLevel(flashValue);
        renderFrame(cam, probeFlash);
        canvas.setAttribute('data-flash', probeFlash.toFixed(3));
        // Panel de física (T5.5): en sonda lo abre &phys=1 (evidencia visual).
        hud.update(telemetry(sim), presetLabel, physValue !== null && physValue !== 0);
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
      // El AudioContext se crea en el primer gesto de usuario (política de
      // autoplay); sin AudioContext (Node/headless sin gesto) createAudio queda
      // no-op permanente. Mute propio de main.js (flanco M de input.js).
      const audio = createAudio(() => {
        const AC = window.AudioContext || window.webkitAudioContext;
        return typeof AC === 'function' ? new AC() : null;
      });
      let muted = false;

      // --- Cableado de input DOM (T4.3): eventos -> input.js puro ---
      // Teclado en window (no requiere foco en el canvas); ratón en el canvas.
      // Flancos: cameraToggle lo consume la cámara (T4.7b); pause/confirm siguen
      // siendo no-op hasta T4.8.
      const input = createInput();
      window.addEventListener('keydown', (e) => { audio.ensureStarted(); keyPress(input, e.code); });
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

      // --- Canvas escalable (T4.3): resize -> frameSize + viewport ---
      window.addEventListener('resize', () => {
        const size = frameSize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
        canvas.width = size.width;
        canvas.height = size.height;
        gl.viewport(0, 0, canvas.width, canvas.height);
      });

      // --- Loop de timestep fijo (A2/T4.2/T4.3) ---
      // El rAF inyecta elapsed real; el acumulador lo trocea en ticks de DT_SIM
      // (tope MAX_TICKS_PER_FRAME/frame — frames largos no acumulan backlog).
      // Auto-arranque provisional: el primer tick pasa phaseCommand 'start'.
      // Pausa (T4.8): flanco P conmuta 'paused' solo en fase flying; en pausa el
      // acumulador se drena (last = now) — sin backlog al reanudar — y el render
      // y la cámara siguen (dt = 0: solo rotación de ratón). Reinicio (T4.8):
      // en captured, Enter = semilla derivada (deriveSeed, A3) / R = misma
      // semilla; createSim fresco + cámara y auto-arranque reseteados.
      // Presets (T5.1b): flanco 1–4 solo en fase flying — createSim con la MISMA
      // semilla y opts del preset + arranque inmediato ('start' en el acto), cámara
      // y pausa reseteadas, nombre del preset al HUD; no-op en boot/captured.
      let accState = createAccumulator();
      let last = performance.now();
      let started = false;
      let paused = false;
      let captureFrames = null; // frames renderizados desde la captura (T5.3b); null = sin captura
      let physPanel = false; // panel de física (T5.5): visible con el flanco F
      canvas.setAttribute('data-seed', String(sim.state.seed));
      canvas.setAttribute('data-muted', '0');
      canvas.setAttribute('data-physics', '0');
      const loop = (now) => {
        const frame = buildFrame(input);
        if (frame.pause && sim.state.phase === PHASE_FLYING) paused = !paused;
        // Mute de audio (T5.4b): flanco M conmuta; estado publicado al canvas.
        if (frame.muteToggle) {
          muted = !muted;
          canvas.setAttribute('data-muted', muted ? '1' : '0');
        }
        // Panel de física (T5.5): flanco F conmuta; hudT = NaN fuerza el refresh
        // del HUD en este frame (aunque el sim esté pausado o congelado en captured).
        if (frame.physicsToggle) {
          physPanel = !physPanel;
          hudT = Number.NaN;
          canvas.setAttribute('data-physics', physPanel ? '1' : '0');
        }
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
        if (paused) {
          last = now;
        } else {
          const adv = advanceAccumulator(accState, (now - last) / 1000);
          accState = adv;
          last = now;
          const commands = toShipCommands(frame);
          for (let i = 0; i < adv.ticks; i += 1) {
            sim = stepSim(sim, started ? { commands } : { commands, phaseCommand: 'start' });
            started = true;
          }
          ticks = adv.ticks;
        }
        // Cámara (T4.7b): un solo paso por frame con los deltas de ratón ya
        // drenados por buildFrame; dt = segundos de simulación del frame.
        cam = updateCamera(cam, frame, simSnapshot(sim), ticks * DT_SIM);
        // Flash de captura (T5.3b): cuenta frames renderizados en captured y
        // decae lineal (captureFlashLevel); se limpia en reinicio/preset.
        if (sim.state.phase === PHASE_CAPTURED) {
          captureFrames = captureFrames === null ? 0 : captureFrames + 1;
        }
        const flashLevel = captureFrames === null ? 0 : captureFlashLevel(captureFrames);
        renderFrame(cam, flashLevel);
        canvas.setAttribute('data-flash', flashLevel.toFixed(3));
        // Audio (T5.4b): el drone sigue la marea del DTO de telemetry; pausa y
        // mute silencian (gain 0). Sin gesto previo el módulo es no-op.
        audio.update(telemetry(sim), { paused, muted });
        // HUD throttled a HUD_UPDATE_HZ (DOM text updates no por frame): primer
        // frame siempre (hudT NaN) y cada HUD_INTERVAL de missionTime.
        const missionT = sim.state.simTime;
        if (Number.isNaN(hudT) || Math.abs(missionT - hudT) >= HUD_INTERVAL) {
          hud.update(telemetry(sim), presetLabel, physPanel);
          hudT = missionT;
        }
        window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(loop);
      canvas.setAttribute('data-ready', '1');
    })();
  };
  __req("main.js");
})();
