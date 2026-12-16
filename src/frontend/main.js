// Bootstrap del runtime (T4.3): capa de plataforma (DOM + WebGL); el resto vive en módulos puros.
import {
  DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED,
  HUD_UPDATE_HZ, CAM_PROBE_SETTLE_DT,
  ORBIT_PRESETS, STRETCH_GAIN, RENDER_FOCAL,
  RENDER_DT_COEFF, RENDER_DT_MIN, RENDER_DT_MAX,
  DISK_H_SCALE, DISK_KAPPA, DISK_VOL_SAMPLES, DISK_ZMAX,
  HDR_BLOOM_THRESHOLD, HDR_BLOOM_KNEE, HDR_BLOOM_STRENGTH,
  HDR_BLOOM_SCALE, HDR_BLOOM_SIGMA, HDR_EXPOSURE,
  AA_SUPERSAMPLE_MAX,
} from '../physics/config.js';
import { createSim, stepSim, telemetry, simSnapshot, createAccumulator, advanceAccumulator, captureFlashLevel } from '../physics/sim.js';
import { createGLContext, createProgram, createQuad, drawQuad, uniformPipeline, createFramebuffer, resizeFramebuffer } from '../render/gl.js';
import { SCENE_UNIFORMS, frameSize, drawFrame } from '../render/render.js';
import { createHud, createPanel, OVERLAY_CIRCLES, projectCircle, scaleBarData, pointerProbe } from './hud.js';
import { createAudio } from './audio.js';
import { createCamera, updateCamera, projectToScreen } from '../render/camera.js';
import { deriveSeed } from '../physics/rng.js';
import { PHASE_FLYING, PHASE_CAPTURED } from '../physics/state.js';
import {
  createInput, keyPress, keyRelease, mouseMove, mousePress, buildFrame, toShipCommands,
} from './input.js';
import { loadKeymap, saveKeymap, DEFAULT_KEYMAP } from './keymap.js';
import { HASH_GLSL, STAR_GLSL, NEBULA_GLSL, CAPTURE_GLSL, DISK_GLSL } from '../render/shaders.js';
import { parseProbeQuery } from './hooks.js';
import { loadSettings, saveSettings, qualityPresetById } from './settings.js';
import { applyParam } from './panel.js';
import { MASS_PRESETS } from '../physics/units.js';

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