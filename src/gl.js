// Primitivas WebGL1 (T3.1). Capa GPU: el único módulo de src/ que toca la GPU
// (lint de capa en tests/gl.test.mjs; main.js conserva el bootstrap DOM).
// SIN LÓGICA DE JUEGO: cero imports — solo contexto, shaders, quad a pantalla
// completa y pipeline de uniforms. Estilo fail-fast: errores con el log del driver.

const CONTEXT_TYPES = ['webgl', 'experimental-webgl'];

// Contexto WebGL1 desde un canvas. attrs se reenvía tal cual a getContext.
export function createGLContext(canvas, attrs = {}) {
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
export function compileShader(gl, type, source) {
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
export function createProgram(gl, vertSource, fragSource) {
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

export function createQuad(gl) {
  if (gl === null || typeof gl !== 'object') {
    throw new Error(`createQuad: gl debe ser un objeto, recibido: ${String(gl)}`);
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, QUAD_CORNERS, gl.STATIC_DRAW);
  return Object.freeze({ buffer, corners: QUAD_CORNERS });
}

// Dibuja el quad con el atributo `attribName` del programa (default 'aPos').
export function drawQuad(gl, program, quad, attribName = 'aPos') {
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

export function uniformPipeline(gl, program, spec) {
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