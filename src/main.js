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
import {
  DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED,
  RENDER_STEPS, RENDER_STEPS_CAP, HUD_UPDATE_HZ, CAM_PROBE_SETTLE_DT,
  ORBIT_PRESETS, STRETCH_GAIN,
} from './config.js';
import { createSim, stepSim, telemetry, simSnapshot, createAccumulator, advanceAccumulator, captureFlashLevel } from './sim.js';
import { createGLContext, createProgram, createQuad, drawQuad, uniformPipeline } from './gl.js';
import { SCENE_UNIFORMS, frameSize, drawFrame } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createCamera, updateCamera } from './camera.js';
import { deriveSeed } from './rng.js';
import { PHASE_FLYING, PHASE_CAPTURED } from './state.js';
import {
  createInput, keyPress, keyRelease, mouseMove, mousePress, buildFrame, toShipCommands,
} from './input.js';
import { HASH_GLSL, STAR_GLSL, NEBULA_GLSL, CAPTURE_GLSL, DISK_GLSL } from './shaders.js';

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
  // &cam=ship|free (solo sonda): fija el modo de cámara del render de la
  // sonda; 'ship' converge el chase con CAM_PROBE_SETTLE_DT (evidencia
  // visual del modo chase sin interacción). El loop usa el modo dinámico.
  const camMatch = /(?:^|[?&])cam=(ship|free)(?:&|$)/.exec(query);
  const camProbeMode = camMatch !== null ? camMatch[1] : null;
  // &campos=x,y,z (solo sonda, T5.2b): fija la posición de cámara libre para
  // la evidencia de parallax (starLayerPar desplaza las celdas por
  // camPos/depth; la máscara de sombra no cambia — solo cuenta capturados).
  const camposMatch = /(?:^|[?&])campos=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:&|$)/.exec(query);
  const camposPos = camposMatch === null ? null
    : Object.freeze([Number(camposMatch[1]), Number(camposMatch[2]), Number(camposMatch[3])]);
  // &flash=K (solo sonda, T5.3b): fuerza el nivel de flash de captura K frames
  // tras la captura (evidencia visual de redshift/stretch sin captura en vivo;
  // el loop cuenta captureFrames de forma natural).
  const flashMatch = /(?:^|[?&])flash=(\d+)(?:&|$)/.exec(query);
  const flashValue = flashMatch === null ? null : Number(flashMatch[1]);
  // &phys=1 (solo sonda, T5.5): abre el panel de física en el render único de
  // la sonda (evidencia visual de las guías de referencia sin interacción).
  const physMatch = /(?:^|[?&])phys=(\d+)(?:&|$)/.exec(query);
  const physValue = physMatch === null ? null : Number(physMatch[1]);
  // &preset=N (solo sonda, T5.1b): aplica el preset de órbita N (1–4) antes
  // de los ticks (evidencia visual del cableado sin interacción; el loop usa
  // las teclas 1–4).
  const presetMatch = /(?:^|[?&])preset=([1-4])(?:&|$)/.exec(query);
  const presetValue = presetMatch === null ? null : Number(presetMatch[1]);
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
    if (shotMatch !== null && Number(shotMatch[1]) !== 0) {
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