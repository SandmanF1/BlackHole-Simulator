// Bootstrap del runtime: capa de plataforma (DOM + WebGPU); física/render/frontend puros viven en módulos y WASM.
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
import {
  createGPUContext, createRenderProgram, uniformPipeline, createBindGroup,
  createRenderTarget, destroyRenderTarget, createLinearSampler, beginFullscreenPass,
  readTexture, halfToFloat,
} from '../render/gpu.js';
import {
  buildSceneWGSL, buildBrightWGSL, buildBlurWGSL, buildComposeWGSL,
  BRIGHT_SPEC, BLUR_SPEC, COMPOSE_SPEC,
} from '../render/wgsl.js';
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
import { parseProbeQuery } from './hooks.js';
import { loadSettings, saveSettings, qualityPresetById } from './settings.js';
import { applyParam } from './panel.js';
import { MASS_PRESETS } from '../physics/units.js';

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