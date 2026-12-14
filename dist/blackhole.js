// Bootstrap de runtime (T3.2): script CLÁSICO autocontenido (IIFE, sin imports).
// El bundler stub (tools/bundle.mjs) copia este archivo a dist/blackhole.js tal
// cual; el grafo ES real (imports de gl.js/shaders.js/sim.js) llega con el
// bundler de T4.5/T4.6, que reescribirá este archivo. La duplicación del
// boilerplate GL (vs src/gl.js) es TEMPORAL y acotada a T3.2–T4.4.
//
// Escena mínima: quad a pantalla completa, disco negro centrado (horizonte
// proyectado en espacio de pantalla — el raymarching de geodésicas es T3.3)
// sobre fondo plano. Modo sonda `?probe=N`: renderiza N frames de forma
// síncrona (sin rAF) y publica en el canvas: data-probe="N", data-ready="1"
// (o "0" ante fallo) y data-glsl-log (vacío si la compilación GLSL fue limpia).
(function main() {
  'use strict';

  const VS_SOURCE = [
    'attribute vec2 aPos;',
    'void main() {',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}',
  ].join('\n');

  const FS_SOURCE = [
    'precision mediump float;',
    'uniform vec2 uResolution;',
    'void main() {',
    '  vec2 p = gl_FragCoord.xy - 0.5 * uResolution;',
    '  float d = length(p);',
    '  float rDisk = 0.12 * min(uResolution.x, uResolution.y);',
    '  vec3 color = d < rDisk ? vec3(0.0) : vec3(0.01, 0.012, 0.03);',
    '  gl_FragColor = vec4(color, 1.0);',
    '}',
  ].join('\n');

  const canvas = document.getElementById('screen');
  if (canvas === null || typeof canvas.setAttribute !== 'function') {
    console.error('main: canvas #screen no encontrado');
    return;
  }

  // Modo sonda: ?probe=N con N entero [0, 100000]. Sin match => modo rAF normal.
  const probeMatch = /(?:^|[?&])probe=(\d+)(?:&|$)/.exec(window.location.search);
  const probe = probeMatch === null ? null : Number(probeMatch[1]);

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
  const uResolution = gl.getUniformLocation(program, 'uResolution');
  if (uResolution === null) {
    fail('uniform uResolution optimizado fuera del programa');
    return;
  }
  gl.viewport(0, 0, canvas.width, canvas.height);

  const renderFrame = () => {
    gl.useProgram(program);
    gl.uniform2f(uResolution, canvas.width, canvas.height); // uniform obligatorio
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  if (probe !== null) {
    for (let i = 0; i < probe; i += 1) renderFrame();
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