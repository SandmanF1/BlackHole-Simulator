// Tests T3.1: src/gl.js — primitivas WebGL1 con stub grabador de llamadas.
// CA: orden de llamadas verificado (shaderSource<compileShader, attach<link,
// getUniformLocation post-link), shader inválido aborta con el mensaje del
// driver, y lint de capa GPU/DOM: los 9 módulos puros no tocan DOM/WebGL y la
// allowlist de plataforma queda acotada a gl.js (GPU) + main.js (bootstrap).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as gl from '../src/render/gl.js';
import { NT_LUT_N } from '../src/physics/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

// Stub WebGL1 que graba cada llamada como [nombre, ...args] en orden.
// Flags: compileOk/linkOk/attribOk/uniformOk controlan los status del driver;
// extOk/fbComplete controlan el path de framebuffers (T14.8).
function makeStubGL({ compileOk = true, linkOk = true, attribOk = true, uniformOk = true, extOk = true, fbComplete = true } = {}) {
  const calls = [];
  let nextId = 1;
  const obj = (kind) => ({ id: nextId++, kind });
  const stub = {
    COMPILE_STATUS: 1, LINK_STATUS: 2, VERTEX_SHADER: 3, FRAGMENT_SHADER: 4,
    ARRAY_BUFFER: 5, STATIC_DRAW: 6, FLOAT: 7, TRIANGLES: 8,
    RGBA: 6408, UNSIGNED_BYTE: 5121,
    TEXTURE_2D: 9, FRAMEBUFFER: 10, COLOR_ATTACHMENT0: 11, FRAMEBUFFER_COMPLETE: 12,
    TEXTURE_MIN_FILTER: 13, TEXTURE_MAG_FILTER: 14, LINEAR: 15,
    TEXTURE_WRAP_S: 16, TEXTURE_WRAP_T: 17, CLAMP_TO_EDGE: 18,
    RGBA16F: 19, HALF_FLOAT: 20, RGBA8: 21,
    getExtension: (name) => { calls.push(['getExtension', name]); return extOk ? {} : null; },
    createTexture: () => { calls.push(['createTexture']); return obj('texture'); },
    bindTexture: (t, tex) => { calls.push(['bindTexture', t, tex === null ? null : tex.id]); },
    texImage2D: (t, lvl, ifmt, w, h, b, fmt, type) => { calls.push(['texImage2D', ifmt, w, h, type]); },
    texParameteri: (t, p, v) => { calls.push(['texParameteri', p, v]); },
    createFramebuffer: () => { calls.push(['createFramebuffer']); return obj('fb'); },
    bindFramebuffer: (t, fb) => { calls.push(['bindFramebuffer', t, fb === null ? null : fb.id]); },
    framebufferTexture2D: (t, a, tt, tex, l) => { calls.push(['framebufferTexture2D', a, tex.id]); },
    checkFramebufferStatus: () => { calls.push(['checkFramebufferStatus']); return fbComplete ? stub.FRAMEBUFFER_COMPLETE : 0x8CD6; },
    deleteTexture: (tex) => { calls.push(['deleteTexture', tex.id]); },
    deleteFramebuffer: (fb) => { calls.push(['deleteFramebuffer', fb.id]); },
    createShader: (type) => { calls.push(['createShader', type]); return obj('shader'); },
    shaderSource: (sh, src) => { calls.push(['shaderSource', sh.id, src]); },
    compileShader: (sh) => { calls.push(['compileShader', sh.id]); },
    getShaderParameter: (sh, p) => { calls.push(['getShaderParameter', sh.id, p]); return compileOk; },
    getShaderInfoLog: (sh) => { calls.push(['getShaderInfoLog', sh.id]); return compileOk ? '' : 'ERROR: 0:3 sintaxis invalida'; },
    deleteShader: (sh) => { calls.push(['deleteShader', sh.id]); },
    createProgram: () => { calls.push(['createProgram']); return obj('program'); },
    attachShader: (p, sh) => { calls.push(['attachShader', p.id, sh.id]); },
    linkProgram: (p) => { calls.push(['linkProgram', p.id]); },
    getProgramParameter: (p, param) => { calls.push(['getProgramParameter', p.id, param]); return linkOk; },
    getProgramInfoLog: (p) => { calls.push(['getProgramInfoLog', p.id]); return linkOk ? '' : 'ERROR: link fallido'; },
    deleteProgram: (p) => { calls.push(['deleteProgram', p.id]); },
    createBuffer: () => { calls.push(['createBuffer']); return obj('buffer'); },
    bindBuffer: (target, buf) => { calls.push(['bindBuffer', target, buf === null ? null : buf.id]); },
    bufferData: (target, data, usage) => { calls.push(['bufferData', target, Array.from(data), usage]); },
    getAttribLocation: (p, name) => { calls.push(['getAttribLocation', p.id, name]); return attribOk ? 0 : -1; },
    enableVertexAttribArray: (loc) => { calls.push(['enableVertexAttribArray', loc]); },
    vertexAttribPointer: (loc, size, type, norm, stride, offset) => { calls.push(['vertexAttribPointer', loc, size, type, norm, stride, offset]); },
    drawArrays: (mode, first, count) => { calls.push(['drawArrays', mode, first, count]); },
    useProgram: (p) => { calls.push(['useProgram', p.id]); },
    getUniformLocation: (p, name) => { calls.push(['getUniformLocation', p.id, name]); return uniformOk ? { ...obj('uloc'), name } : null; },
    uniform1f: (loc, v) => { calls.push(['uniform1f', loc.name, v]); },
    uniform1i: (loc, v) => { calls.push(['uniform1i', loc.name, v]); },
    uniform1fv: (loc, v) => { calls.push(['uniform1fv', loc.name, Array.from(v)]); },
    uniform2fv: (loc, v) => { calls.push(['uniform2fv', loc.name, Array.from(v)]); },
    uniform3fv: (loc, v) => { calls.push(['uniform3fv', loc.name, Array.from(v)]); },
    uniform4fv: (loc, v) => { calls.push(['uniform4fv', loc.name, Array.from(v)]); },
    uniformMatrix3fv: (loc, t, v) => { calls.push(['uniformMatrix3fv', loc.name, t, Array.from(v)]); },
    uniformMatrix4fv: (loc, t, v) => { calls.push(['uniformMatrix4fv', loc.name, t, Array.from(v)]); },
  };
  return { stub, calls, names: () => calls.map((c) => c[0]) };
}

const VS = '#version 300 es\nin vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }';
const FS = '#version 300 es\nout vec4 outColor; void main() { outColor = vec4(1.0); }';

export default function () {
  // --- createGLContext: reenvío de attrs y abortos explícitos ---
  {
    const { stub, calls } = makeStubGL();
    const canvas = { getContext: (type, attrs) => { calls.push(['getContext', type, attrs]); return stub; } };
    const ctx = gl.createGLContext(canvas, { alpha: false });
    assert.equal(ctx, stub);
    assert.deepEqual(calls, [['getContext', 'webgl2', { alpha: false }]], 'pide webgl2 con attrs tal cual');
    // Sin soporte webgl2: getContext null => aborta con mensaje explícito (sin fallback WebGL1).
    const dead = { getContext: () => null };
    assert.throws(() => gl.createGLContext(dead), /WebGL2 no disponible/);
    // Forma inválida.
    assert.throws(() => gl.createGLContext(null), /canvas/);
    assert.throws(() => gl.createGLContext({}), /getContext/);
    assert.throws(() => gl.createGLContext(canvas, null), /attrs/);
  }

  // --- compileShader: orden exacto y abortos con mensaje del driver ---
  {
    const { stub, calls, names } = makeStubGL();
    const sh = gl.compileShader(stub, stub.VERTEX_SHADER, VS);
    assert.equal(sh.kind, 'shader');
    assert.deepEqual(names(), ['createShader', 'shaderSource', 'compileShader', 'getShaderParameter'], 'orden de compilación');
    // Compilación fallida: aborta CON el log del driver y libera el shader.
    const bad = makeStubGL({ compileOk: false });
    assert.throws(
      () => gl.compileShader(bad.stub, bad.stub.FRAGMENT_SHADER, FS),
      /compilación fallida — ERROR: 0:3 sintaxis invalida/,
      'el mensaje incluye el info log',
    );
    assert.deepEqual(bad.names().slice(-2), ['getShaderInfoLog', 'deleteShader'], 'log + limpieza');
    // Source vacío no compilable: fail-fast antes de tocar el driver.
    assert.throws(() => gl.compileShader(stub, stub.VERTEX_SHADER, ''), /source/);
    assert.throws(() => gl.compileShader(null, 1, VS), /gl/);
  }

  // --- createProgram: orden exacto (attach < link), limpieza y abortos ---
  {
    const { stub, names } = makeStubGL();
    const prog = gl.createProgram(stub, VS, FS);
    assert.equal(prog.kind, 'program');
    assert.deepEqual(names(), [
      'createShader', 'shaderSource', 'compileShader', 'getShaderParameter', // vertex
      'createShader', 'shaderSource', 'compileShader', 'getShaderParameter', // fragment
      'createProgram', 'attachShader', 'attachShader', 'linkProgram', 'getProgramParameter',
      'deleteShader', 'deleteShader', // limpieza post-link exitoso
    ], 'orden completo de construcción del programa');
    // Link fallido: aborta con el log y elimina el programa (shaders ya liberados).
    const bad = makeStubGL({ linkOk: false });
    assert.throws(() => gl.createProgram(bad.stub, VS, FS), /link fallido — ERROR: link fallido/);
    const bn = bad.names();
    assert.ok(bn.includes('deleteProgram'), 'programa eliminado en el fallo');
    assert.equal(bn.filter((n) => n === 'deleteShader').length, 2, 'ambos shaders liberados');
  }

  // --- createQuad: 2 triángulos en clip space [-1,1]² subidos una sola vez ---
  {
    const { stub, calls } = makeStubGL();
    const quad = gl.createQuad(stub);
    assert.deepEqual(calls.map((c) => c[0]), ['createBuffer', 'bindBuffer', 'bufferData']);
    const data = calls[2][2];
    assert.equal(data.length, 12, '6 vértices vec2');
    assert.deepEqual(data, [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    assert.equal(calls[2][1], stub.ARRAY_BUFFER);
    assert.equal(calls[2][3], stub.STATIC_DRAW);
    assert.ok(Object.isFrozen(quad));
    assert.throws(() => gl.createQuad(null), /gl/);
  }

  // --- drawQuad: orden y abortos (atributo ausente, quad inválido) ---
  {
    const { stub, calls } = makeStubGL();
    const quad = gl.createQuad(stub);
    const prog = gl.createProgram(stub, VS, FS);
    gl.drawQuad(stub, prog, quad);
    const names = calls.map((c) => c[0]);
    const tail = names.slice(names.indexOf('getAttribLocation'));
    assert.deepEqual(tail, [
      'getAttribLocation', 'bindBuffer', 'enableVertexAttribArray', 'vertexAttribPointer', 'drawArrays',
    ], 'orden de dibujo');
    const ptr = calls.find((c) => c[0] === 'vertexAttribPointer');
    assert.deepEqual(ptr.slice(1), [0, 2, stub.FLOAT, false, 0, 0], 'pointer vec2 FLOAT');
    const da = calls.find((c) => c[0] === 'drawArrays');
    assert.deepEqual(da.slice(1), [stub.TRIANGLES, 0, 6], 'TRIANGLES 0..6');
    // Atributo ausente en el programa => aborta explícito.
    const noAttr = makeStubGL({ attribOk: false });
    assert.throws(() => gl.drawQuad(noAttr.stub, prog, quad), /no encontrado/);
    assert.throws(() => gl.drawQuad(stub, prog, null), /quad/);
  }

  // --- uniformPipeline: resolución única, despacho tipado y fail-fast ---
  {
    const { stub, calls, names } = makeStubGL();
    const prog = gl.createProgram(stub, VS, FS);
    const spec = { camPos: 'v3', M: 'f1', steps: 'i1', basis: 'm3' };
    const pipe = gl.uniformPipeline(stub, prog, spec);
    // Las localizaciones se resuelven UNA vez, tras el link (orden garantizado).
    assert.deepEqual(names().filter((n) => n === 'getUniformLocation').length, 4);
    assert.ok(names().indexOf('getUniformLocation') > names().indexOf('linkProgram'));
    assert.deepEqual([...pipe.names].sort(), ['M', 'basis', 'camPos', 'steps']);
    pipe.use();
    assert.equal(calls.at(-1)[0], 'useProgram');
    pipe.set('camPos', [1, 2, 3]);
    assert.deepEqual(calls.at(-1), ['uniform3fv', 'camPos', [1, 2, 3]], 'dispatch v3');
    pipe.set('M', 0.5);
    assert.deepEqual(calls.at(-1), ['uniform1f', 'M', 0.5]);
    pipe.set('steps', 64);
    assert.deepEqual(calls.at(-1), ['uniform1i', 'steps', 64]);
    // Validaciones fail-fast.
    assert.throws(() => pipe.set('nope', 1), /no declarado/);
    assert.throws(() => pipe.set('camPos', [1, 2]), /se esperaban 3 componentes/);
    assert.throws(() => pipe.set('camPos', [1, 2, NaN]), /no finito/);
    assert.throws(() => pipe.set('camPos', [1, 2, Infinity]), /no finito/);
    assert.throws(() => pipe.set('M', NaN), /f1/);
    assert.throws(() => pipe.set('steps', 1.5), /i1/);
    pipe.set('basis', new Array(9).fill(0)); // m3 aceptado (9 componentes)
    assert.deepEqual(calls.at(-1), ['uniformMatrix3fv', 'basis', false, new Array(9).fill(0)]);
    assert.throws(() => gl.uniformPipeline(stub, prog, { x: 'v5' }), /tipo desconocido/);
    assert.throws(() => gl.uniformPipeline(stub, null, {}), /programa/);
    // Localización null (uniform optimizado fuera): construir NO aborta; set sí.
    const opt = makeStubGL({ uniformOk: false });
    const pipe2 = gl.uniformPipeline(opt.stub, prog, { unused: 'f1' });
    assert.throws(() => pipe2.set('unused', 1), /optimizado fuera/);
    assert.ok(Object.isFrozen(pipe2));
  }

  // --- T21.1c-ii-a: uniform array flotante 'arr' (uniform1fv, longitud libre) ---
  {
    const { stub, calls } = makeStubGL();
    const prog = gl.createProgram(stub, VS, FS);
    const pipe = gl.uniformPipeline(stub, prog, { lut: 'arr' });
    pipe.set('lut', [0.1, 0.5, 1]);
    assert.deepEqual(calls.at(-1), ['uniform1fv', 'lut', [0.1, 0.5, 1]], 'dispatch arr');
    // Longitud libre: 1 y NT_LUT_N componentes aceptados (a diferencia de v2/m3).
    pipe.set('lut', [0.25]);
    assert.deepEqual(calls.at(-1), ['uniform1fv', 'lut', [0.25]], 'arr longitud 1');
    const big = new Array(NT_LUT_N).fill(0.5);
    pipe.set('lut', big);
    assert.deepEqual(calls.at(-1), ['uniform1fv', 'lut', big], `arr longitud ${NT_LUT_N}`);
    // Float32Array aceptado (assertFiniteArray lo admite; uniform1fv también).
    pipe.set('lut', new Float32Array([0, 1]));
    assert.deepEqual(calls.at(-1), ['uniform1fv', 'lut', [0, 1]], 'arr Float32Array');
    // Fail-fast: no-array y componentes no finitos.
    assert.throws(() => pipe.set('lut', 5), /se esperaba array/);
    assert.throws(() => pipe.set('lut', 'abc'), /se esperaba array/);
    assert.throws(() => pipe.set('lut', [1, Number.NaN]), /no finito/);
    assert.throws(() => pipe.set('lut', [1, Infinity]), /no finito/);
    assert.throws(() => pipe.set('lut', [1, '2']), /no finito/);
    // El tipo 'arr' figura en el mensaje de tipos conocidos.
    assert.throws(() => gl.uniformPipeline(stub, prog, { x: 'zz' }), /arr/);
  }

  // --- T14.8: framebuffers — RGBA16F con extensión, fallback RGBA8, resize y abortos ---
  {
    const { stub, calls, names } = makeStubGL();
    const fbo = gl.createFramebuffer(stub, 640, 360);
    assert.equal(fbo.hdr, true, 'EXT_color_buffer_float presente => RGBA16F');
    assert.equal(fbo.width, 640);
    assert.equal(fbo.height, 360);
    assert.ok(names().indexOf('getExtension') < names().indexOf('texImage2D'), 'extensión consultada antes de asignar');
    const texi = calls.find((c) => c[0] === 'texImage2D');
    assert.deepEqual(texi.slice(1), [stub.RGBA16F, 640, 360, stub.HALF_FLOAT], 'formato RGBA16F/HALF_FLOAT');
    assert.ok(calls.some((c) => c[0] === 'checkFramebufferStatus'), 'status verificado');
    // Resize: reasigna la textura con las nuevas dimensiones.
    gl.resizeFramebuffer(stub, fbo, 1280, 720);
    const lastTex = calls.filter((c) => c[0] === 'texImage2D').at(-1);
    assert.deepEqual(lastTex.slice(1), [stub.RGBA16F, 1280, 720, stub.HALF_FLOAT]);
    assert.equal(fbo.width, 1280);
    assert.equal(fbo.height, 720);
    // Sin extensión (ni float ni half_float): fallback RGBA8/UNSIGNED_BYTE, hdr=false.
    const noExt = makeStubGL({ extOk: false });
    const fbo8 = gl.createFramebuffer(noExt.stub, 100, 50);
    assert.equal(fbo8.hdr, false, 'sin extensión => fallback RGBA8');
    const t8 = noExt.calls.find((c) => c[0] === 'texImage2D');
    assert.deepEqual(t8.slice(1), [noExt.stub.RGBA8, 100, 50, noExt.stub.UNSIGNED_BYTE]);
    // FBO incompleto: aborta con status y libera textura + framebuffer.
    const bad = makeStubGL({ fbComplete: false });
    assert.throws(() => gl.createFramebuffer(bad.stub, 8, 8), /incompleto/);
    const bn = bad.names();
    assert.ok(bn.includes('deleteTexture') && bn.includes('deleteFramebuffer'), 'limpieza en el fallo');
    // Fail-fast: dimensiones inválidas y gl/fbo inválidos.
    assert.throws(() => gl.createFramebuffer(stub, 0, 8), /dimensiones/);
    assert.throws(() => gl.createFramebuffer(stub, 8.5, 8), /dimensiones/);
    assert.throws(() => gl.createFramebuffer(null, 8, 8), /gl/);
    assert.throws(() => gl.resizeFramebuffer(stub, null, 8, 8), /fbo/);
    assert.throws(() => gl.resizeFramebuffer(stub, fbo, -1, 8), /dimensiones/);
  }

  // --- Lint capa GPU/DOM: los módulos puros (config/units/rng/state/gravity/
  //     integrator/observables/ship/sim) NO tocan DOM/WebGL. Allowlist de la
  //     capa de plataforma: gl.js (primitivas GPU, T3.1), main.js (bootstrap
  //     DOM, T0.1) y render.js (composición de escena, T3.6 — recibe el
  //     pipeline por parámetro, sin DOM propio). Crece en T4.x (input/hud
  //     cableado). ---
  {
    const ALLOWED = new Set(['render/gl.js', 'render/gpu.js', 'frontend/main.js', 'render/render.js', 'frontend/hud.js', 'render/shaders.js']);
    const TOKENS = ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL'];
    const files = readdirSync(srcDir, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => f.split('\\').join('/')).sort();
    assert.ok(files.includes('render/gl.js'), 'render/gl.js existe');
    for (const f of files) {
      const src = readFileSync(join(srcDir, f), 'utf8');
      const hasToken = TOKENS.some((t) => src.includes(t));
      assert.ok(!hasToken || ALLOWED.has(f), `${f} toca la capa GPU/DOM fuera de la allowlist`);
    }
    const glSrc = readFileSync(join(srcDir, 'render', 'gl.js'), 'utf8');
    assert.ok(!/^import /m.test(glSrc), 'gl.js no importa nada (sin lógica de juego)');
    assert.ok(!glSrc.includes('Math.random'), 'gl.js sin Math.random (A3)');
  }
}