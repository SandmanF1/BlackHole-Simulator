// Primitivas WebGL2 (T13.1): único módulo de src/ que toca la GPU; sin lógica de juego (cero imports).
// GLSL ES 3.00; sin fallback a WebGL1 (fail-fast explícito: la migración es requisito del Hito 13).
// Framebuffers de post-proceso (T14.8): RGBA16F con fallback degradado a RGBA8.

// Contexto WebGL2 desde un canvas. attrs se reenvía tal cual a getContext.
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
  const gl = canvas.getContext('webgl2', attrs);
  if (gl === null || typeof gl !== 'object') {
    throw new Error('createGLContext: WebGL2 no disponible (navegador/GPU sin soporte webgl2)');
  }
  return gl;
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

// Programa linkado desde fuentes GLSL ES; los shaders se liberan tras el link.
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

// Quad a pantalla completa: 2 triángulos en el clip space [-1,1]²; datos subidos una sola vez (STATIC_DRAW).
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

// Pipeline de uniforms: localizaciones resueltas una vez; set() tipado fail-fast; NaN/Infinity rechazados.
const UNIFORM_TYPES = Object.freeze({
  f1: { glsl: 'float', size: null },
  i1: { glsl: 'int', size: null },
  v2: { glsl: 'vec2', size: 2 },
  v3: { glsl: 'vec3', size: 3 },
  v4: { glsl: 'vec4', size: 4 },
  m3: { glsl: 'mat3', size: 9 },
  m4: { glsl: 'mat4', size: 16 },
  arr: { glsl: 'float[]', size: null }, // array flotante de longitud libre (uniform1fv; T21.1c-ii-a)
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
        else if (type === 'arr') gl.uniform1fv(loc, value); // array flotante de longitud libre (T21.1c-ii-a)
        else gl.uniformMatrix4fv(loc, false, value);
      }
    }
  }

  function use() {
    gl.useProgram(program);
  }

  return Object.freeze({ names, set, use });
}

// --- Framebuffers de post-proceso (T14.8) ---
// RGBA16F renderable con EXT_color_buffer_float (o EXT_color_buffer_half_float);
// el filtrado LINEAR de 16F es núcleo de WebGL2. Sin extensión: fallback RGBA8
// (HDR se recorta a [0,1]; el bloom y la máscara de sombra siguen operativos).

function assertFramebufferSize(width, height) {
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new Error(`framebuffer: dimensiones inválidas (${String(width)}×${String(height)})`);
  }
}

// Crea { fb, tex, width, height, hdr }: textura RGBA + FBO completo. Fail-fast si el FBO no queda COMPLETE.
export function createFramebuffer(gl, width, height) {
  if (gl === null || typeof gl !== 'object') {
    throw new Error(`createFramebuffer: gl debe ser un objeto, recibido: ${String(gl)}`);
  }
  assertFramebufferSize(width, height);
  const ext = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const hdr = ext !== null;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (hdr) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(fb);
    throw new Error(`createFramebuffer: framebuffer incompleto (status 0x${status.toString(16)})`);
  }
  return { fb, tex, width, height, hdr };
}

// Reasigna la textura del FBO a nuevas dimensiones (mismo objeto { fb, tex }).
export function resizeFramebuffer(gl, fbo, width, height) {
  if (fbo === null || typeof fbo !== 'object' || fbo.tex === undefined || fbo.fb === undefined) {
    throw new Error(`resizeFramebuffer: fbo inválido (use createFramebuffer), recibido: ${String(fbo)}`);
  }
  assertFramebufferSize(width, height);
  gl.bindTexture(gl.TEXTURE_2D, fbo.tex);
  if (fbo.hdr) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  fbo.width = width;
  fbo.height = height;
}