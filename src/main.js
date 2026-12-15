// Bootstrap del runtime (T4.3): capa de plataforma (DOM + WebGL); el resto vive en módulos puros.
import {
  DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED,
  HUD_UPDATE_HZ, CAM_PROBE_SETTLE_DT,
  ORBIT_PRESETS, STRETCH_GAIN, RENDER_FOCAL,
  RENDER_DT_COEFF, RENDER_DT_MIN, RENDER_DT_MAX,
} from './config.js';
import { createSim, stepSim, telemetry, simSnapshot, createAccumulator, advanceAccumulator, captureFlashLevel } from './sim.js';
import { createGLContext, createProgram, createQuad, drawQuad, uniformPipeline } from './gl.js';
import { SCENE_UNIFORMS, frameSize, drawFrame } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createCamera, updateCamera, projectToScreen } from './camera.js';
import { deriveSeed } from './rng.js';
import { PHASE_FLYING, PHASE_CAPTURED } from './state.js';
import {
  createInput, keyPress, keyRelease, mouseMove, mousePress, buildFrame, toShipCommands,
} from './input.js';
import { HASH_GLSL, STAR_GLSL, NEBULA_GLSL, CAPTURE_GLSL, DISK_GLSL } from './shaders.js';
import { parseProbeQuery } from './hooks.js';

(function main() {
  'use strict';

  // --- Fuente GLSL del fragment shader (composición de fuentes canónicas) ---
  const GLSL_TYPE = Object.freeze({ f1: 'float', i1: 'int', v2: 'vec2', v3: 'vec3', v4: 'vec4', m3: 'mat3', m4: 'mat4' });
  const uniformDecls = Object.entries(SCENE_UNIFORMS)
    .map(([name, type]) => `uniform ${GLSL_TYPE[type]} ${name};`)
    .join('\n');

  // Raymarching null con RK4 + paso adaptativo (T14.2): bound compile-time del loop; budget por uSteps.
  // Aceleración null en helper puro (h² congelado al inicio del rayo, contrato gravity.js).
  const NULL_ACCEL_GLSL = `
vec3 nullAccel(vec3 p, float h2) {
  float r2 = dot(p, p);
  return -3.0 * uM * h2 * p / (r2 * r2 * sqrt(r2));
}
`;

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
    '  float minR = length(uCamPos);', // radio mínimo de la geodésica (periastron; anillo de fotones T10.1)
    '  for (int i = 0; i < 512; i++) {',
    '    if (i >= uSteps) break;',
    '    float r = length(pos);',
    '    minR = min(minR, r);',
    '    if (r < uHorizonR) { captured = 1.0; break; }',
    '    if (r > uEscapeR && dot(pos, vel) > 0.0) break;',
    '    float dt = clamp(' + RENDER_DT_COEFF + ' * r, ' + RENDER_DT_MIN + ', ' + RENDER_DT_MAX + ');',
    '    vec3 pPrev = pos;',
    '    float pz = pos.z;',
    '    vec3 a1 = nullAccel(pos, h2);',
    '    vec3 a2 = nullAccel(pos + 0.5 * dt * vel, h2);',
    '    vec3 v2 = vel + 0.5 * dt * a1;',
    '    vec3 a3 = nullAccel(pos + 0.5 * dt * v2, h2);',
    '    vec3 v3 = vel + 0.5 * dt * a2;',
    '    vec3 a4 = nullAccel(pos + dt * v3, h2);',
    '    vec3 v4 = vel + dt * a3;',
    '    pos = pos + (dt / 6.0) * (vel + 2.0 * v2 + 2.0 * v3 + v4);',
    '    vel = vel + (dt / 6.0) * (a1 + 2.0 * a2 + 2.0 * a3 + a4);',
    '    if (pz * pos.z < 0.0 && diskSeen < 0.999) {', // cruce del plano ecuatorial
    '      vec3 hit = pPrev + (pos - pPrev) * (pz / (pz - pos.z));',
    '      float hr = length(hit.xy);',
    '      if (hr >= uDiskIn && hr <= uDiskOut) {', // acumula solo cruces reales dentro del anillo (T14.1)
    '        vec3 em = diskEmit(hit, normalize(vel), uM, uDiskIn, uDiskOut, uBeaming, uTime);',
    '        diskAcc += em * max(0.0, 1.0 - diskSeen);',
    '        diskSeen = min(1.0, diskSeen + 0.6);',
    '      }',
    '    }',
    '  }',
    '  diskAcc = min(diskAcc, vec3(0.96)); // tope anti-saturación (acumulación de cruces; gate bg-max)',
    '  vec3 color;',
    '  if (uDiskView > 0.5) {', // sonda: solo emision del disco (fondo negro)
    '    color = captured > 0.5 ? vec3(0.0) : diskAcc;',
    '  } else if (captured > 0.5) {',
    '    color = vec3(0.0);', // captura: negro puro (mascara de sombra)
    '  } else {',
    // Fondo: capa lensada (T3.4) + capa no lensada con parallax (T5.2) + nebula; la máscara de sombra solo cuenta rayos capturados.
    '    color = vec3(0.02, 0.024, 0.06) + starLayer(normalize(vel), uStarDensity)',
    '      + starLayerPar(dir0, uStarBgDensity, uCamPos, uStarBgDepth) * uStarBgGain',
    '      + nebula(dir0) * uNebula + redshiftDisk(diskAcc, uRedshift);',
    // Anillo de fotones (T10.1): emisión exp(-Δperiastron/ancho) para rayos escapados con periastron ≈ 3M (b → b_crit⁺).
    '    float ring = uRingGain * exp(-max(0.0, minR - uPhotonR) / uRingWidth);',
    '    color += vec3(1.0) * ring;',
    '  }',
    '  outColor = vec4(color, 1.0);',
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
  const stepsValue = hooks.steps;       // budget de raymarching (&steps, acotado)
  const diskViewValue = hooks.disk;     // &disk: vista de solo-emisión del disco
  const camProbeMode = hooks.cam;       // &cam=ship|free (modo de cámara sonda)
  const camposPos = hooks.campos;       // &campos=x,y,z (cámara libre; no finito → null)
  const flashValue = hooks.flash;       // &flash=K (nivel de flash; tope FLASH_CAP)
  const physValue = hooks.phys;         // &phys: panel de física (!== null && !== 0)
  const presetValue = hooks.preset;     // &preset=N (1–4)
  // Frame neutral para el hook de sonda: ceros en todos los ejes (updateCamera exige la forma completa).
  const CAMERA_NEUTRAL_FRAME = Object.freeze({
    thrustForward: 0, thrustLeft: 0, thrustUp: 0, brake: 0,
    cameraToggle: false, pause: false, confirm: false,
    mouseDX: 0, mouseDY: 0, mouseButtons: Object.freeze([]),
    camYaw: 0, camPitch: 0,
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

  // Un frame de escena: uniforms vía pipeline (render.js drawFrame) + draw del quad; flash = nivel de captura [0,1] (T5.3b).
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
      time: sim.state.simTime, // advección del disco (T11.3); determinista por ticks
    });
    drawQuad(gl, program, quad);
  };

  // Marcador de nave (T12.2b): proyección pura ship.pos → pantalla; ángulo por la
  // velocidad proyectada; thrust = magnitud de los ejes del frame; null fuera de flying.
  const computeShipMarker = (cam, snap, frame) => {
    if (snap.phase !== PHASE_FLYING) return null;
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

  // Sonda de máscara: readPixels + fracción/centroide de píxeles negros; solo modo sonda (asignación una vez por carga).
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
    // Fila de referencia (T3.3b): fila central, primer/último píxel negro; convención de índice [k, k+1).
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
  let sim = createSim(DEFAULT_SEED);
  let cam = createCamera();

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
    // Nivel de flash (T5.3b): en sonda lo fuerza &flash=K; sin hook, 0.
    const probeFlash = flashValue === null ? 0 : captureFlashLevel(flashValue);
    renderFrame(cam, probeFlash);
    canvas.setAttribute('data-flash', probeFlash.toFixed(3));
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
    // Panel de física (T5.5): flanco F conmuta; hudT = NaN fuerza el refresh del HUD en este frame.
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
    // Cámara (T4.7b): un solo paso por frame con los deltas de ratón ya drenados por buildFrame.
    const snapShip = simSnapshot(sim);
    cam = updateCamera(cam, frame, snapShip, ticks * DT_SIM);
    // Flash de captura (T5.3b): cuenta frames renderizados en captured y decae lineal; se limpia en reinicio/preset.
    if (sim.state.phase === PHASE_CAPTURED) {
      captureFrames = captureFrames === null ? 0 : captureFrames + 1;
    }
    const flashLevel = captureFrames === null ? 0 : captureFlashLevel(captureFrames);
    renderFrame(cam, flashLevel);
    canvas.setAttribute('data-flash', flashLevel.toFixed(3));
    // Audio (T5.4b): el drone sigue la marea del DTO; pausa y mute silencian (gain 0).
    audio.update(telemetry(sim), { paused, muted });
    // HUD throttled a HUD_UPDATE_HZ: primer frame siempre (hudT NaN) y cada HUD_INTERVAL de missionTime.
    const missionT = sim.state.simTime;
    if (Number.isNaN(hudT) || Math.abs(missionT - hudT) >= HUD_INTERVAL) {
      hud.update(telemetry(sim), presetLabel, physPanel, computeShipMarker(cam, snapShip, frame));
      hudT = missionT;
    }
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
  canvas.setAttribute('data-ready', '1');
})();