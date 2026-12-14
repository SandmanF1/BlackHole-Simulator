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
import {
  M, RS, DT_SIM, MAX_TICKS_PER_FRAME, DEFAULT_SEED,
  RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_DT, RENDER_ESCAPE_R,
  CAM_POS, CAM_WORLD_UP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, BEAMING_STRENGTH,
} from './config.js';
import { createSim, stepSim, createAccumulator, advanceAccumulator } from './sim.js';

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