// Bootstrap de runtime (T3.2/T3.3a): script CLÁSICO autocontenido (IIFE, sin imports).
// El bundler stub (tools/bundle.mjs) copia este archivo a dist/blackhole.js tal
// cual; el grafo ES real (imports de gl.js/config.js/sim.js) llega con el
// bundler de T4.5/T4.6, que reescribirá este archivo. La duplicación del
// boilerplate GL y del bloque CFG (espejo de src/config.js) es TEMPORAL.
//
// Escena T3.3a: raymarching de geodésicas null por píxel — integración
// d²r⃗/dλ² = −3M·b²·r⃗/r⁵ con b² = |r⃗×d|² congelado al inicio (mismo contrato
// que src/gravity.js); leapfrog sympléctico. Máscara de sombra: captura
// (r < horizonte dentro del budget) → negro puro; escape (r > R_escape con
// velocidad radial exterior) o budget agotado → fondo. Cámara estática en el
// plano ecuatorial mirando al origen.
//
// Modo sonda `?probe=N`: renderiza N frames síncronos (sin rAF), mide con
// readPixels la fracción y el centroide de píxeles negros y publica en el
// canvas: data-probe, data-ready, data-glsl-log, data-black-frac,
// data-black-cx, data-black-cy. Override `&steps=N` (solo sonda) fija el
// budget de pasos para probar que el uniform es efectivo.
(function main() {
  'use strict';

  // Espejo temporal de src/config.js (A4: la fuente canónica vive ahí; el
  // bundler de T4.5 sustituirá este bloque por imports reales).
  const CFG = {
    M: 1,
    RS: 2,
    RENDER_STEPS: 96,      // budget de raymarching por píxel
    RENDER_STEPS_CAP: 512, // tope del loop GLSL (bound compile-time WebGL1)
    RENDER_FOCAL: 1.5,
    RENDER_DT: 0.125,
    RENDER_ESCAPE_R: 12,
    CAM_POS: [10, 0, 0],
    CAM_WORLD_UP: [0, 0, 1],
  };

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
  const camFwd = vNorm(vSub([0, 0, 0], CFG.CAM_POS)); // objetivo = origen
  const camRight = vNorm(vCross(camFwd, CFG.CAM_WORLD_UP));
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
    'void main() {',
    '  vec2 ndc = gl_FragCoord.xy / uResolution * 2.0 - 1.0;',
    '  ndc.x *= uResolution.x / uResolution.y;',
    '  vec3 vel = normalize(uCamBasis * vec3(ndc, uFocal));',
    '  vec3 pos = uCamPos;',
    '  vec3 cv = cross(pos, vel);',
    '  float h2 = dot(cv, cv);', // b² congelado al inicio (contrato gravity.js)
    '  float captured = 0.0;',
    '  for (int i = 0; i < 512; i++) {',
    '    if (i >= uSteps) break;',
    '    float r = length(pos);',
    '    if (r < uHorizonR) { captured = 1.0; break; }',
    '    if (r > uEscapeR && dot(pos, vel) > 0.0) break;',
    '    float r2 = r * r;',
    '    vec3 acc = -3.0 * uM * h2 * pos / (r2 * r2 * r);',
    '    vel += acc * uDt;',
    '    pos += vel * uDt;',
    '  }',
    '  vec3 color = captured > 0.5 ? vec3(0.0) : vec3(0.02, 0.024, 0.06);',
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
  let stepsValue = CFG.RENDER_STEPS;
  if (stepsMatch !== null) {
    stepsValue = Math.min(Math.max(Number(stepsMatch[1]), 1), CFG.RENDER_STEPS_CAP);
  }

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
  // uniformPipeline de src/gl.js; main.js aún no lo importa hasta T4.5).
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
  if (uCamPos === null || uCamBasis === null || uM === null || uHorizonR === null ||
      uFocal === null || uEscapeR === null || uDt === null || uSteps === null ||
      uResolution === null) {
    return;
  }
  gl.viewport(0, 0, canvas.width, canvas.height);

  const renderFrame = () => {
    gl.useProgram(program);
    gl.uniform3fv(uCamPos, CFG.CAM_POS);
    gl.uniformMatrix3fv(uCamBasis, false, CAM_BASIS);
    gl.uniform1f(uM, CFG.M);
    gl.uniform1f(uHorizonR, CFG.RS);
    gl.uniform1f(uFocal, CFG.RENDER_FOCAL);
    gl.uniform1f(uEscapeR, CFG.RENDER_ESCAPE_R);
    gl.uniform1f(uDt, CFG.RENDER_DT);
    gl.uniform1i(uSteps, stepsValue);
    gl.uniform2f(uResolution, canvas.width, canvas.height);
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
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const o = (y * w + x) * 4;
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

  if (probe !== null) {
    for (let i = 0; i < probe; i += 1) renderFrame();
    publishMask();
    canvas.setAttribute('data-probe', String(probe));
    canvas.setAttribute('data-ready', '1');
    return;
  }
  const loop = () => {
    renderFrame();
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
  canvas.setAttribute('data-ready', '1');
})();