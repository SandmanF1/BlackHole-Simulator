// dist/blackhole.js — generado por tools/bundle.mjs (T4.5). NO editar.
// Entrada: main.js — 9 módulo(s), orden topológico (dependientes primero).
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
    const M = 1;                    // masa del agujero negro (unidades geométricas)
    const RS = 2 * M;               // radio de Schwarzschild
    const PHOTON_SPHERE = 3 * M;    // esfera de fotones (1.5 r_s), inestable
    const ISCO = 6 * M;             // última órbita circular estable (3 r_s)
    const B_CRIT = Math.sqrt(27) * M; // parámetro de impacto crítico de captura

    // --- Simulación ---
    const DT_SIM = 1 / 120;         // timestep fijo de simulación (s)
    const MAX_TICKS_PER_FRAME = 8;  // tope de ticks por frame (acumulador)
    const DOMAIN_R_MAX = 200;       // límite exterior del dominio (unidades geométricas)
    const DOMAIN_R_MIN = 0;         // límite interior (horizonte/trajectoria)

    // --- Balance de vuelo ---
    const SHIP_MASS_KG = 1000;      // masa de referencia de la nave (display)
    const SHIP_SPAWN_R = 10 * M;    // radio de spawn por defecto de createShip (T2.1)
    const FUEL_MAX_KG = 500;        // combustible máximo
    const FUEL_BURN_RATE = 1;       // consumo por segundo de empuje máximo
    const THRUST_MAX = 0.5;         // aceleración máxima de propulsores (geométricas/s²)
    const TIDAL_WARN_R = 6 * RS;    // radio donde arranca el warning de marea
    const TIDAL_DESTROY_R = 1.2 * RS; // radio de destrucción estructural
    const HULL_DAMAGE_RATE = 1;     // daño estructural por segundo a warning = 1

    // --- Render ---
    const RENDER_STEPS = 384;       // pasos de raymarching por píxel (budget; camino ~24: incluye el swing por encima del BH para la imagen superior del disco)
    const RENDER_STEPS_CAP = 512;   // tope del loop GLSL (bound compile-time)
    const RENDER_FOCAL = 1.5;       // focal de cámara (unidades NDC-y; FOV vertical ≈ 67°)
    const RENDER_DT = 0.0625;       // paso de integración del fotón (parámetro λ; error leapfrog ~ dt·camino)
    const RENDER_ESCAPE_R = 12 * M; // radio de escape de la máscara de sombra
    const RENDER_DPR_CAP = 2;       // tope de devicePixelRatio
    const DISK_INNER_R = 3 * RS;    // disco de acreción: radio interior
    const DISK_OUTER_R = 12 * RS;   // disco de acreción: radio exterior
    const BEAMING_STRENGTH = 0.6;   // intensidad del beaming doppler (uniform)
    const STAR_DENSITY = 14;        // rejilla del campo estelar por unidad de dirección (T3.4)

    // --- Cámara (T3.3a estática; T3.5 inclinada al plano ecuatorial) ---
    const CAM_POS = Object.freeze([8 * M, 0, 6 * M]); // r_obs = 10 M (triángulo 6-8-10), elevación 36.87°
    const CAM_WORLD_UP = Object.freeze([0, 0, 1]); // eje polar (el plano ecuatorial es z=0)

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
    __exports["DOMAIN_R_MAX"] = DOMAIN_R_MAX;
    __exports["DOMAIN_R_MIN"] = DOMAIN_R_MIN;
    __exports["SHIP_MASS_KG"] = SHIP_MASS_KG;
    __exports["SHIP_SPAWN_R"] = SHIP_SPAWN_R;
    __exports["FUEL_MAX_KG"] = FUEL_MAX_KG;
    __exports["FUEL_BURN_RATE"] = FUEL_BURN_RATE;
    __exports["THRUST_MAX"] = THRUST_MAX;
    __exports["TIDAL_WARN_R"] = TIDAL_WARN_R;
    __exports["TIDAL_DESTROY_R"] = TIDAL_DESTROY_R;
    __exports["HULL_DAMAGE_RATE"] = HULL_DAMAGE_RATE;
    __exports["RENDER_STEPS"] = RENDER_STEPS;
    __exports["RENDER_STEPS_CAP"] = RENDER_STEPS_CAP;
    __exports["RENDER_FOCAL"] = RENDER_FOCAL;
    __exports["RENDER_DT"] = RENDER_DT;
    __exports["RENDER_ESCAPE_R"] = RENDER_ESCAPE_R;
    __exports["RENDER_DPR_CAP"] = RENDER_DPR_CAP;
    __exports["DISK_INNER_R"] = DISK_INNER_R;
    __exports["DISK_OUTER_R"] = DISK_OUTER_R;
    __exports["BEAMING_STRENGTH"] = BEAMING_STRENGTH;
    __exports["STAR_DENSITY"] = STAR_DENSITY;
    __exports["CAM_POS"] = CAM_POS;
    __exports["CAM_WORLD_UP"] = CAM_WORLD_UP;
    __exports["HUD_Z_CLAMP"] = HUD_Z_CLAMP;
    __exports["HUD_UPDATE_HZ"] = HUD_UPDATE_HZ;
    __exports["DEFAULT_SEED"] = DEFAULT_SEED;
    __exports["GEO_KM_PER_SOLAR_MASS"] = GEO_KM_PER_SOLAR_MASS;
    __exports["GEO_S_PER_SOLAR_MASS"] = GEO_S_PER_SOLAR_MASS;
  };
  __modules["rng.js"] = function (__req, __exports) {
    "use strict";
    // PRNG mulberry32 puro y determinista (regla A3: RNG externo prohibido en lógica).
    // Estado uint32 explícito: rngNext(state) -> {value, state}. Sin side effects, sin DOM (A1).

    const UINT32_MAX = 0xFFFFFFFF;

    function assertUint32(state, name = 'state') {
      if (!Number.isInteger(state) || state < 0 || state > UINT32_MAX) {
        throw new Error(`${name} debe ser un entero uint32, recibido: ${String(state)}`);
      }
    }

    // Un paso de mulberry32. Equivalente funcional del generador closure estándar.
    function rngNext(state) {
      assertUint32(state);
      let a = (state | 0) + 0x6d2b79f5 | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      return { value, state: a >>> 0 };
    }

    // Float en [0, 1).
    function randFloat(state) {
      return rngNext(state);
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

    __exports["rngNext"] = rngNext;
    __exports["randFloat"] = randFloat;
    __exports["randInt"] = randInt;
    __exports["pick"] = pick;
    __exports["streamState"] = streamState;
  };
  __modules["state.js"] = function (__req, __exports) {
    "use strict";
    // Estado del simulador como dato puro (T1.9): forma, máquina de estados y
    // serialización canónica. CAPA PURA (A1): sin DOM. Inmutabilidad: createState/transition
    // devuelven objetos congelados; un comando inaplicable devuelve el MISMO estado (no-op).
    // La serialización canónica sigue el contrato del oráculo (AGENTS.md): claves ordenadas,
    // números exactos (JSON.stringify es round-trip shortest), -0 -> 0, NaN/Infinity abortan.
    const { streamState } = __req('rng.js');

    const PHASE_BOOT = 'boot';
    const PHASE_FLYING = 'flying';
    const PHASE_CAPTURED = 'captured';
    const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED]);

    const UINT32_MAX = 0xFFFFFFFF;

    // Máquina de estados: boot --start--> flying --capture--> captured.
    // 'capture' lo dispara la física al cruzar el horizonte (T2.3), nunca la entrada.
    const TRANSITIONS = new Map([
      ['start', { from: PHASE_BOOT, to: PHASE_FLYING }],
      ['capture', { from: PHASE_FLYING, to: PHASE_CAPTURED }],
    ]);

    function assertUint32(value, name) {
      if (!Number.isInteger(value) || value < 0 || value > UINT32_MAX) {
        throw new Error(`${name} debe ser un entero uint32, recibido: ${String(value)}`);
      }
    }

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
  __modules["gravity.js"] = function (__req, __exports) {
    "use strict";
    // Campo gravitatorio y geodésicas (fotones y nave) en Schwarzschild. FUNCIÓN PURA (A1).
    // Unidades geométricas G = c = 1. Vectores como arrays planos [x, y, z].
    const { step } = __req('integrator.js');

    // --- Álgebra vectorial mínima (sin dependencias) ---
    function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
    function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
    function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function vCross(a, b) {
      return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    }
    function vLen(a) { return Math.sqrt(vDot(a, a)); }
    function vNorm(a) {
      const l = vLen(a);
      if (!(l > 0)) throw new Error('vNorm sobre vector nulo');
      return [a[0] / l, a[1] / l, a[2] / l];
    }

    function assertVec3(v, name) {
      if (!Array.isArray(v) || v.length !== 3) throw new Error(`${name} debe ser un vector 3`);
      for (let i = 0; i < 3; i++) {
        if (typeof v[i] !== 'number' || !Number.isFinite(v[i])) {
          throw new Error(`${name}[${i}] no es finito: ${String(v[i])}`);
        }
      }
    }

    function assertPositiveM(M) {
      if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
        throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
      }
    }

    // --- Geodésica de fotones (null, exacta en Schwarzschild) ---
    // Parámetro de impacto al infinito: b² = |r⃗ × d⃗|². Ecuación (equivalente a Binet u''+u = 3Mu²):
    //   a⃗ = −3M·b²·r⃗ / r⁵
    // `dir` es la dirección que define b (congelada en el estado inicial durante la integración).
    function photonAccel(r, dir, M) {
      assertVec3(r, 'r');
      assertVec3(dir, 'dir');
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
      assertVec3(r, 'r');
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
      assertVec3(state0, 'state0');
      assertVec3(dir, 'dir');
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
      assertVec3(r0, 'r0');
      assertVec3(dir, 'dir');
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
      assertVec3(r, 'r');
      assertVec3(v, 'v');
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
      assertVec3(r, 'r');
      assertVec3(v, 'v');
      return vLen(vCross(r, v));
    }

    // Energía específica Ẽ de la geodésica temporal (constante del movimiento sin empuje):
    //   Ẽ² = (1 − 2M/r)·(1 + v²) + 2M·(r⃗·v⃗)²/r³  … forma cartensiana equivalente a
    //   Ẽ² = (1 − 2M/r)(1 + L²/r²) + (ṙ)², con ṙ = radial de v.
    // Se evalúa con la forma radial (más limpia numéricamente): Ẽ² = (ṙ)² + (1−2M/r)(1+L²/r²).
    function shipEnergy(r, v, L, M) {
      assertVec3(r, 'r');
      assertVec3(v, 'v');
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
        assertVec3(thrustAccel, 'thrustAccel');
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

    __exports["vSub"] = vSub;
    __exports["vAdd"] = vAdd;
    __exports["vScale"] = vScale;
    __exports["vDot"] = vDot;
    __exports["vCross"] = vCross;
    __exports["vLen"] = vLen;
    __exports["vNorm"] = vNorm;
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

    function assertFiniteNumber(value, name) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`${name} debe ser un número finito, recibido: ${String(value)}`);
      }
    }

    function assertPositiveM(M) {
      if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
        throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
      }
    }

    function assertRadius(r, name) {
      assertFiniteNumber(r, name);
      if (r <= 0) throw new Error(`${name} debe ser finito y > 0, recibido: ${String(r)}`);
    }

    // Dominio de los predicados de dominio: r ≥ 0 (r = 0 admisible: dentro de todo).
    function assertNonNegativeRadius(r, name) {
      assertFiniteNumber(r, name);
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

    const UINT32_MAX = 0xFFFFFFFF;

    function assertPositiveM(Mass) {
      if (!(typeof Mass === 'number' && Number.isFinite(Mass) && Mass > 0)) {
        throw new Error(`M debe ser finita y > 0, recibido: ${String(Mass)}`);
      }
    }

    // Orientación inicial: matriz de rotación identidad 3x3 (sin ambigüedad de sign,
    // a diferencia de un cuaternión). La rota la capa de actitud (T4.x), no los propulsores.
    const IDENTITY_ORIENT = Object.freeze([
      Object.freeze([1, 0, 0]),
      Object.freeze([0, 1, 0]),
      Object.freeze([0, 0, 1]),
    ]);

    function assertUint32(value, name) {
      if (!Number.isInteger(value) || value < 0 || value > UINT32_MAX) {
        throw new Error(`${name} debe ser un entero uint32, recibido: ${String(value)}`);
      }
    }

    function assertFinite(value, name) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`${name} debe ser un número finito, recibido: ${String(value)}`);
      }
    }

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
      const { r = SHIP_SPAWN_R, e = 0, inclination = 0 } = opts;
      assertFinite(r, 'r');
      assertFinite(e, 'e');
      assertFinite(inclination, 'inclination');
      if (r <= 0) throw new Error(`r debe ser > 0, recibido: ${r}`);
      if (e < 0) throw new Error(`e debe ser >= 0, recibido: ${e}`);
      if (inclination < 0 || inclination > Math.PI) {
        throw new Error(`inclination debe estar en [0, π], recibido: ${inclination}`);
      }
      // Dominio de Darwin: p > M(3+e²) ⇔ L² > 0. En e=0 equivale a r > 3M.
      const p = r * (1 + e);
      const denom = p - M * (3 + e * e);
      if (denom <= 0) {
        throw new Error(`spawn sin geodésica: p = ${p} debe ser > M(3+e²) = ${M * (3 + e * e)} (L² <= 0)`);
      }
      const L2 = (p * p * M) / denom;
      const L = Math.sqrt(L2);
      // Fase azimutal del spawn: primer valor del stream 'ship' de la semilla.
      const { value: u } = rngNext(streamState(seed, 'ship'));
      const phi0 = 2 * Math.PI * u;
      const radial = [Math.cos(phi0), Math.sin(phi0), 0];
      const tangential = [-Math.sin(phi0), Math.cos(phi0), 0]; // sentido antihorario
      const pos = rotX([r * radial[0], r * radial[1], 0], inclination);
      const vTan = L / r; // en el periastro ṙ = 0: toda la velocidad es tangencial
      const vel = rotX([vTan * tangential[0], vTan * tangential[1], 0], inclination);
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
    const { M, DT_SIM, RS, TIDAL_WARN_R, TIDAL_DESTROY_R, MAX_TICKS_PER_FRAME } = __req('config.js');
    const {
      createState,
      transition,
      PHASE_BOOT,
      PHASE_FLYING,
      PHASE_CAPTURED,
    } = __req('state.js');
    const { createShip, stepShip, shipConsumedEvent } = __req('ship.js');
    const { gravRedshift, timeDilation, tidalMagnitude } = __req('observables.js');

    const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED]);
    const EMPTY_EVENTS = Object.freeze([]);

    function assertSimShape(sim, where) {
      if (sim === null || typeof sim !== 'object' || Array.isArray(sim)) {
        throw new Error(`${where}: sim debe ser un objeto, recibido: ${String(sim)}`);
      }
      if (sim.state === null || typeof sim.state !== 'object') {
        throw new Error(`${where}: sim.state debe ser un objeto`);
      }
      if (!PHASES.has(sim.state.phase)) {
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
        state = transition({ ...state, ship: shipVec }, 'capture');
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
      });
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
    __exports["createAccumulator"] = createAccumulator;
    __exports["advanceAccumulator"] = advanceAccumulator;
  };
  __modules["main.js"] = function (__req, __exports) {
    "use strict";
    // Bootstrap de runtime (T4.2): script ES cableado al grafo real vía bundler
    // (tools/bundle.mjs): imports de config.js + sim.js. El espejo CFG temporal de
    // T3.2 está ELIMINADO (la fuente canónica es src/config.js). El espejo GLSL
    // inline de shaders.js PERSISTE hasta T4.3 (que cablea el render por render.js
    // y compone el FS_SOURCE desde la fuente canónica).
    //
    // Escena: raymarching de geodésicas null por píxel — integración
    // d²r⃗/dλ² = −3M·b²·r⃗/r⁵ con b² = |r⃗×d|² congelado al inicio (mismo contrato
    // que src/gravity.js); leapfrog sympléctico. Máscara de sombra: captura
    // (r < horizonte dentro del budget) → negro puro; escape (r > R_escape con
    // velocidad radial exterior) o budget agotado → fondo. Cámara estática en el
    // plano ecuatorial mirando al origen.
    //
    // Simulación (T4.2): cableado mínimo con sim.js — createSim(DEFAULT_SEED) +
    // arranque boot->flying provisional (la pantalla boot con confirm es T4.3/T4.4)
    // + loop de timestep fijo con acumulador (advanceAccumulator): el rAF inyecta
    // elapsed real troceado en ticks de DT_SIM (tope MAX_TICKS_PER_FRAME/frame).
    //
    // Modo sonda `?probe=N`: simula exactamente N ticks (el tick de arranque cuenta
    // como el primero) SIN rAF, renderiza un frame y publica en el canvas:
    // data-probe (ticks simulados), data-phase, data-ready, data-glsl-log,
    // data-black-frac, data-black-cx, data-black-cy, data-shadow-left/right,
    // data-bg-max. Override `&steps=N` (solo sonda) fija el budget de pasos.
    // `&shot=1` publica el framebuffer como PNG en data-shot; `&disk=1` vista de
    // solo-emisión del disco (data-disk-frac).
    const {
      M, RS, DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED,
      RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_DT, RENDER_ESCAPE_R,
      CAM_POS, CAM_WORLD_UP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, BEAMING_STRENGTH,
    } = __req('config.js');
    const { createSim, stepSim, createAccumulator, advanceAccumulator } = __req('sim.js');

    (function main() {
      'use strict';

      // --- Vectores 3D mínimos (puros; la base de cámara se deriva aquí) ---
      const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const vCross = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ];
      const vNorm = (a) => {
        const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
        return [a[0] / l, a[1] / l, a[2] / l];
      };

      // Base de cámara: columnas = right | up | forward (direcciones mundo,
      // convención REP-103: forward = hacia el objetivo). order column-major.
      const camFwd = vNorm(vSub([0, 0, 0], CAM_POS)); // objetivo = origen
      const camRight = vNorm(vCross(camFwd, CAM_WORLD_UP));
      const camUp = vCross(camRight, camFwd);
      const CAM_BASIS = [
        camRight[0], camRight[1], camRight[2],
        camUp[0], camUp[1], camUp[2],
        camFwd[0], camFwd[1], camFwd[2],
      ];

      const VS_SOURCE = [
        'attribute vec2 aPos;',
        'void main() {',
        '  gl_Position = vec4(aPos, 0.0, 1.0);',
        '}',
      ].join('\n');

      // Raymarching null: el loop lleva bound compile-time (exigencia GLSL ES
      // 1.0); el budget efectivo lo marca el uniform uSteps con break.
      // hash13/starLayer/diskEmit: espejo inline de src/shaders.js (T3.4/T3.5);
      // la composición desde la fuente canónica llega con T4.3.
      const FS_SOURCE = [
        'precision highp float;',
        'uniform vec3 uCamPos;',
        'uniform mat3 uCamBasis;',
        'uniform float uM;',
        'uniform float uHorizonR;',
        'uniform float uFocal;',
        'uniform float uEscapeR;',
        'uniform float uDt;',
        'uniform int uSteps;',
        'uniform vec2 uResolution;',
        'uniform float uStarDensity;',
        'uniform float uDiskIn;',
        'uniform float uDiskOut;',
        'uniform float uBeaming;',
        'uniform float uDiskView;',
        'float hash13(vec3 p) {',
        '  p = fract(p * 0.1031);',
        '  p += dot(p, p.zyx + 31.32);',
        '  return fract((p.x + p.y) * p.z);',
        '}',
        'vec3 starLayer(vec3 dir, float density) {',
        '  vec3 p = dir * density;',
        '  vec3 cell = floor(p);',
        '  vec3 f = p - cell;',
        '  vec3 sp = vec3(hash13(cell + 11.0), hash13(cell + 27.0), hash13(cell + 43.0));',
        '  float d = length(f - sp);',
        '  float rad = 0.06 + 0.06 * hash13(cell + 7.0);',
        '  float core = 1.0 - smoothstep(0.0, rad, d);',
        '  float mag = hash13(cell + 3.0);',
        '  float on = step(0.65, mag);',
        '  vec3 tint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.88, 0.72), hash13(cell + 5.0));',
        '  return on * core * core * tint * (0.6 + 0.8 * mag);',
        '}',
        'vec3 diskEmit(vec3 p, vec3 rayDir, float M, float rIn, float rOut, float beamK) {',
        '  float r = length(p.xy);',
        '  if (r < rIn || r > rOut) return vec3(0.0);',
        '  float t = (r - rIn) / (rOut - rIn);',
        '  float temp = pow(rIn / r, 0.75);',
        '  float phi = atan(p.y, p.x) + 2.0 * log(r);',
        '  float streak = 0.70 + 0.50 * hash13(vec3(floor(r * 1.5), floor(phi * 4.0), 7.0));',
        '  float edge = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.88, 1.0, t));',
        '  vec3 hot = vec3(1.0, 0.92, 0.80);',
        '  vec3 mid = vec3(1.0, 0.52, 0.14);',
        '  vec3 cool = vec3(0.45, 0.10, 0.04);',
        '  vec3 col = t < 0.5 ? mix(hot, mid, t * 2.0) : mix(mid, cool, (t - 0.5) * 2.0);',
        '  vec3 phiHat = vec3(-p.y, p.x, 0.0) / r;',
        '  float beam = 1.0 - beamK * dot(phiHat, rayDir);',
        '  return col * (temp * temp) * streak * edge * beam * 0.8;',
        '}',
        'void main() {',
        '  vec2 ndc = gl_FragCoord.xy / uResolution * 2.0 - 1.0;',
        '  ndc.x *= uResolution.x / uResolution.y;',
        '  vec3 vel = normalize(uCamBasis * vec3(ndc, uFocal));',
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
        '    color = vec3(0.02, 0.024, 0.06) + starLayer(normalize(vel), uStarDensity) + diskAcc;',
        '  }',
        '  gl_FragColor = vec4(color, 1.0);',
        '}',
      ].join('\n');

      const canvas = document.getElementById('screen');
      if (canvas === null || typeof canvas.setAttribute !== 'function') {
        console.error('main: canvas #screen no encontrado');
        return;
      }

      // Modo sonda: ?probe=N (N entero [0, 100000]) + override opcional &steps=N.
      // Sin match => modo rAF normal.
      const query = window.location.search;
      const probeMatch = /(?:^|[?&])probe=(\d+)(?:&|$)/.exec(query);
      const probe = probeMatch === null ? null : Number(probeMatch[1]);
      const stepsMatch = /(?:^|[?&])steps=(\d+)(?:&|$)/.exec(query);
      let stepsValue = RENDER_STEPS;
      if (stepsMatch !== null) {
        stepsValue = Math.min(Math.max(Number(stepsMatch[1]), 1), RENDER_STEPS_CAP);
      }
      // &shot=1 (solo sonda): publica el framebuffer como PNG data-URL en
      // data-shot (evidencia visual del gate; toDataURL sincrono tras el draw).
      const shotMatch = /(?:^|[?&])shot=(\d+)(?:&|$)/.exec(query);
      // &disk=1 (solo sonda): vista de solo-emisión del disco (fondo y estrellas
      // negro) para medir la cobertura del disco con data-disk-frac.
      const diskMatch = /(?:^|[?&])disk=(\d+)(?:&|$)/.exec(query);
      const diskViewValue = diskMatch !== null && Number(diskMatch[1]) !== 0 ? 1 : 0;

      canvas.width = window.innerWidth; // DPR/resize: T4.3
      canvas.height = window.innerHeight;

      const fail = (message) => {
        console.error(`main: ${message}`);
        canvas.setAttribute('data-ready', '0');
      };

      let gl = null;
      const contextAttrs = { alpha: false, antialias: false, depth: false, stencil: false };
      for (const type of ['webgl', 'experimental-webgl']) {
        gl = canvas.getContext(type, contextAttrs);
        if (gl !== null && typeof gl === 'object') break;
        gl = null;
      }
      if (gl === null) {
        fail('contexto WebGL no disponible');
        return;
      }

      // Compilación/link inline con log explícito del driver (espejo de src/gl.js).
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(shader) || '';
          gl.deleteShader(shader);
          throw new Error(log);
        }
        return shader;
      };

      let program;
      try {
        const vert = compile(gl.VERTEX_SHADER, VS_SOURCE);
        const frag = compile(gl.FRAGMENT_SHADER, FS_SOURCE);
        program = gl.createProgram();
        gl.attachShader(program, vert);
        gl.attachShader(program, frag);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program) || '');
        }
        gl.deleteShader(vert);
        gl.deleteShader(frag);
      } catch (err) {
        canvas.setAttribute('data-glsl-log', String(err.message || err));
        fail(`compilación GLSL fallida — ${String(err.message || err)}`);
        return;
      }
      canvas.setAttribute('data-glsl-log', ''); // log de compilación limpio

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(program, 'aPos');
      if (!(aPos >= 0)) {
        fail("atributo 'aPos' no encontrado en el programa");
        return;
      }
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      // Localizaciones de uniforms resueltas una vez post-link (espejo de
      // uniformPipeline de src/gl.js; el cableado por render.js llega en T4.3).
      const loc = (name) => {
        const l = gl.getUniformLocation(program, name);
        if (l === null) fail(`uniform '${name}' optimizado fuera del programa`);
        return l;
      };
      const uCamPos = loc('uCamPos');
      const uCamBasis = loc('uCamBasis');
      const uM = loc('uM');
      const uHorizonR = loc('uHorizonR');
      const uFocal = loc('uFocal');
      const uEscapeR = loc('uEscapeR');
      const uDt = loc('uDt');
      const uSteps = loc('uSteps');
      const uResolution = loc('uResolution');
      const uStarDensity = loc('uStarDensity');
      const uDiskIn = loc('uDiskIn');
      const uDiskOut = loc('uDiskOut');
      const uBeaming = loc('uBeaming');
      const uDiskView = loc('uDiskView');
      if (uCamPos === null || uCamBasis === null || uM === null || uHorizonR === null ||
          uFocal === null || uEscapeR === null || uDt === null || uSteps === null ||
          uResolution === null || uStarDensity === null || uDiskIn === null ||
          uDiskOut === null || uBeaming === null || uDiskView === null) {
        return;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);

      const renderFrame = () => {
        gl.useProgram(program);
        gl.uniform3fv(uCamPos, CAM_POS);
        gl.uniformMatrix3fv(uCamBasis, false, CAM_BASIS);
        gl.uniform1f(uM, M);
        gl.uniform1f(uHorizonR, RS);
        gl.uniform1f(uFocal, RENDER_FOCAL);
        gl.uniform1f(uEscapeR, RENDER_ESCAPE_R);
        gl.uniform1f(uDt, RENDER_DT);
        gl.uniform1i(uSteps, stepsValue);
        gl.uniform2f(uResolution, canvas.width, canvas.height);
        gl.uniform1f(uStarDensity, STAR_DENSITY);
        gl.uniform1f(uDiskIn, DISK_INNER_R);
        gl.uniform1f(uDiskOut, DISK_OUTER_R);
        gl.uniform1f(uBeaming, BEAMING_STRENGTH);
        gl.uniform1f(uDiskView, diskViewValue);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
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

      // --- Simulación (T4.2): cableado mínimo con sim.js ---
      // Semilla por defecto de config.js ("ALON"). El arranque boot->flying es
      // provisional (auto-start): la pantalla boot con confirm es T4.3/T4.4.
      let sim = createSim(DEFAULT_SEED);

      if (probe !== null) {
        // Simula exactamente `probe` ticks sin rAF: el tick de arranque cuenta
        // como el primero; el resto se conduce por el acumulador con elapsed
        // conocido (lotes de MAX_TICKS_PER_FRAME·DT_SIM, clamp anti-backlog).
        let simulated = 0;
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
        renderFrame();
        publishMask();
        canvas.setAttribute('data-probe', String(simulated));
        canvas.setAttribute('data-phase', sim.state.phase);
        canvas.setAttribute('data-ready', '1');
        if (shotMatch !== null && Number(shotMatch[1]) !== 0) {
          const url = canvas.toDataURL('image/png');
          if (typeof url === 'string' && url.startsWith('data:image/png')) {
            canvas.setAttribute('data-shot', url);
          }
        }
        return;
      }

      // Loop de timestep fijo (A2/T4.2): el rAF inyecta elapsed real; el
      // acumulador lo trocea en ticks de DT_SIM (tope MAX_TICKS_PER_FRAME/frame —
      // frames largos no acumulan backlog). Comandos vacíos hasta T4.3 (coasting).
      let accState = createAccumulator();
      let last = performance.now();
      const loop = (now) => {
        const adv = advanceAccumulator(accState, (now - last) / 1000);
        accState = adv;
        last = now;
        for (let i = 0; i < adv.ticks; i += 1) {
          sim = stepSim(sim, { commands: {} });
        }
        renderFrame();
        window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(loop);
      canvas.setAttribute('data-ready', '1');
    })();
  };
  __req("main.js");
})();
