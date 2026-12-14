// Tests T3.2/T3.3a/T3.3b/T4.2 (smoke de runtime): src/main.js se ejecuta REAL en
// node:vm con DOM/WebGL stub. Desde T4.2 main.js usa imports ES reales: se
// ejecuta vía el bundle de tools/bundle.mjs (mismo contrato IIFE que carga
// index.html y que verifica el gate browser). CA: uniforms obligatorios
// (uResolution con las dims del canvas + uniforms de raymarching
// uCamPos/uCamBasis/uM/uSteps/...), atributos de sonda (data-probe/data-ready/
// data-glsl-log/data-phase + máscara data-black-* + borde
// data-shadow-left/right), modo rAF sin sonda, override &steps=N (con clamp al
// cap), y rutas de fallo explícitas (compilación GLSL, sin WebGL).
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBundle } from '../tools/bundle.mjs';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

// Stub GL grabador (mismo patrón que tests/gl.test.mjs, mínimo para main.js).
// fill: valor de relleno que devuelve readPixels (sondeo de la máscara).
// pattern: (buf, w, h) => void — relleno personalizado (fila de referencia).
function makeStubGL({ compileOk = true, linkOk = true, fill = 255, pattern = null } = {}) {
  const calls = [];
  let nextId = 1;
  const obj = (kind) => ({ id: nextId++, kind });
  const stub = {
    COMPILE_STATUS: 1, LINK_STATUS: 2, VERTEX_SHADER: 3, FRAGMENT_SHADER: 4,
    ARRAY_BUFFER: 5, STATIC_DRAW: 6, FLOAT: 7, TRIANGLES: 8,
    RGBA: 6408, UNSIGNED_BYTE: 5121,
    createShader: (t) => { calls.push(['createShader', t]); return obj('shader'); },
    shaderSource: (sh, src) => { calls.push(['shaderSource', sh.id, src]); },
    compileShader: (sh) => { calls.push(['compileShader', sh.id]); },
    getShaderParameter: (sh, p) => { calls.push(['getShaderParameter', sh.id]); return compileOk; },
    getShaderInfoLog: () => { calls.push(['getShaderInfoLog']); return 'ERROR: 0:5 bogus'; },
    deleteShader: (sh) => { calls.push(['deleteShader', sh.id]); },
    createProgram: () => { calls.push(['createProgram']); return obj('program'); },
    attachShader: (p, sh) => { calls.push(['attachShader', p.id, sh.id]); },
    linkProgram: (p) => { calls.push(['linkProgram', p.id]); },
    getProgramParameter: (p) => { calls.push(['getProgramParameter', p.id]); return linkOk; },
    getProgramInfoLog: () => { calls.push(['getProgramInfoLog']); return 'ERROR: link'; },
    createBuffer: () => { calls.push(['createBuffer']); return obj('buffer'); },
    bindBuffer: (t, b) => { calls.push(['bindBuffer', t, b.id]); },
    bufferData: (t, data, usage) => { calls.push(['bufferData', t, Array.from(data), usage]); },
    getAttribLocation: (p, name) => { calls.push(['getAttribLocation', name]); return 0; },
    enableVertexAttribArray: (loc) => { calls.push(['enableVertexAttribArray', loc]); },
    vertexAttribPointer: (loc, size, type) => { calls.push(['vertexAttribPointer', loc, size, type]); },
    useProgram: (p) => { calls.push(['useProgram', p.id]); },
    getUniformLocation: (p, name) => { calls.push(['getUniformLocation', name]); return { ...obj('uloc'), name }; },
    viewport: (x, y, w, h) => { calls.push(['viewport', x, y, w, h]); },
    uniform1f: (loc, v) => { calls.push(['uniform1f', loc.name, v]); },
    uniform1i: (loc, v) => { calls.push(['uniform1i', loc.name, v]); },
    uniform2f: (loc, a, b) => { calls.push(['uniform2f', loc.name, a, b]); },
    uniform3fv: (loc, v) => { calls.push(['uniform3fv', loc.name, Array.from(v)]); },
    uniformMatrix3fv: (loc, t, v) => { calls.push(['uniformMatrix3fv', loc.name, t, Array.from(v)]); },
    readPixels: (x, y, w, h, fmt, type, buf) => {
      calls.push(['readPixels', x, y, w, h, fmt, type]);
      if (pattern !== null) pattern(buf, w, h);
      else buf.fill(fill);
    },
    drawArrays: (mode, first, count) => { calls.push(['drawArrays', mode, first, count]); },
  };
  return { stub, calls };
}

// Ejecuta el bundle de src/main.js en un vm con stubs. Devuelve attrs del
// canvas, llamadas GL grabadas, errores de consola y callbacks rAF pendientes.
function runMain({ search = '', glOpts = {}, withGL = true } = {}) {
  const { stub, calls } = makeStubGL(glOpts);
  const attrs = {};
  const errors = [];
  const raf = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: (type, ctxAttrs) => { calls.push(['getContext', type]); return withGL ? stub : null; },
    setAttribute: (name, value) => { attrs[name] = String(value); calls.push(['setAttribute', name, String(value)]); },
    toDataURL: () => 'data:image/png;base64,STUBSHOT',
  };
  const document = { getElementById: (id) => (id === 'screen' ? canvas : null) };
  const windowStub = {
    innerWidth: 1280,
    innerHeight: 720,
    location: { search },
    requestAnimationFrame: (fn) => { raf.push(fn); return raf.length; },
  };
  const consoleStub = { error: (...args) => errors.push(args.join(' ')), log: () => {} };
  const context = vm.createContext({
    document,
    window: windowStub,
    console: consoleStub,
    performance: { now: () => 0 }, // referencia temporal del loop rAF (T4.2)
  });
  // Grafo real cableado vía bundler (T4.2): el mismo IIFE que carga index.html.
  const code = buildBundle({ entry: join(srcDir, 'main.js') });
  vm.runInContext(code, context, { filename: 'blackhole.bundle.js' });
  return { attrs, calls, errors, raf, canvas };
}

export default function () {
  // --- Modo sonda ?probe=3: simula 3 ticks y renderiza UN frame, atributos publicados ---
  {
    const { attrs, calls, errors, raf, canvas } = runMain({ search: '?probe=3' });
    assert.deepEqual(errors, [], 'sin errores de consola');
    assert.equal(attrs['data-ready'], '1');
    assert.equal(attrs['data-probe'], '3');
    assert.equal(attrs['data-phase'], 'flying', 'boot -> flying vía phaseCommand start');
    assert.equal(attrs['data-glsl-log'], '', 'log de compilación GLSL vacío');
    assert.equal(raf.length, 0, 'modo sonda no usa rAF');
    assert.equal(canvas.width, 1280);
    assert.equal(canvas.height, 720);
    // Uniform OBLIGATORIO: uResolution con las dims del canvas.
    const uni = calls.filter((c) => c[0] === 'uniform2f');
    assert.equal(uni.length, 1, 'un render por sonda (N ticks + 1 frame)');
    for (const u of uni) assert.deepEqual(u, ['uniform2f', 'uResolution', 1280, 720]);
    const draws = calls.filter((c) => c[0] === 'drawArrays');
    assert.equal(draws.length, 1);
    assert.deepEqual(draws[0], ['drawArrays', 8, 0, 6], 'TRIANGLES 0..6');
    // Order: context -> compile/link -> buffer -> uniforms -> draws.
    const names = calls.map((c) => c[0]);
    assert.ok(names.indexOf('getContext') < names.indexOf('createShader'));
    assert.ok(names.indexOf('linkProgram') < names.indexOf('getUniformLocation'));
    assert.ok(names.indexOf('getUniformLocation') < names.indexOf('uniform2f'));
    assert.ok(names.indexOf('uniform2f') < names.indexOf('drawArrays'));
    assert.deepEqual(calls.find((c) => c[0] === 'viewport').slice(1), [0, 0, 1280, 720]);
  }

  // --- T3.3a: uniforms de raymarching (cámara estática inclinada, T3.5) ---
  {
    const { calls } = runMain({ search: '?probe=1' });
    const find = (kind, name) => calls.find((c) => c[0] === kind && c[1] === name);
    assert.deepEqual(find('uniform3fv', 'uCamPos')[2], [8, 0, 6], 'cámara en (8M, 0, 6M), r_obs = 10M');
    // Base column-major right|up|forward: fwd=(-0.8,0,-0.6), right=(0,1,0),
    // up=(-0.6,0,0.8) (triángulo 6-8-10). Normalización -0→0 (oráculo).
    const norm0 = (a) => a.map((x) => (x === 0 ? 0 : x));
    assert.deepEqual(norm0(find('uniformMatrix3fv', 'uCamBasis')[3]), [0, 1, 0, -0.6, 0, 0.8, -0.8, 0, -0.6], 'base de cámara');
    assert.equal(find('uniform1f', 'uM')[2], 1);
    assert.equal(find('uniform1f', 'uHorizonR')[2], 2);
    assert.equal(find('uniform1f', 'uFocal')[2], 1.5);
    assert.equal(find('uniform1f', 'uEscapeR')[2], 12);
    assert.equal(find('uniform1f', 'uDt')[2], 0.0625);
    assert.equal(find('uniform1i', 'uSteps')[2], 384, 'budget por defecto = RENDER_STEPS');
    assert.equal(find('uniform1f', 'uStarDensity')[2], 14, 'densidad estelar = STAR_DENSITY');
    assert.equal(find('uniform1f', 'uDiskIn')[2], 6, 'disco interior = DISK_INNER_R');
    assert.equal(find('uniform1f', 'uDiskOut')[2], 24, 'disco exterior = DISK_OUTER_R');
    assert.equal(find('uniform1f', 'uBeaming')[2], 0.6, 'beaming = BEAMING_STRENGTH');
    assert.equal(find('uniform1f', 'uDiskView')[2], 0, 'vista disco apagada por defecto');
  }

  // --- T3.3a: override &steps=N (solo sonda) con clamp al cap ---
  {
    const { calls } = runMain({ search: '?probe=1&steps=1' });
    assert.equal(calls.find((c) => c[0] === 'uniform1i' && c[1] === 'uSteps')[2], 1);
    const capped = runMain({ search: '?probe=1&steps=99999' });
    assert.equal(capped.calls.find((c) => c[0] === 'uniform1i' && c[1] === 'uSteps')[2], 512, 'clamp a RENDER_STEPS_CAP');
  }

  // --- T3.3a: sonda de máscara (readPixels + data-black-frac/cx/cy) ---
  {
    // Fill 255 (ningún píxel negro): fracción 0, centroide 0, bg-max 1.
    const bright = runMain({ search: '?probe=1' });
    assert.deepEqual(bright.calls.find((c) => c[0] === 'readPixels'), ['readPixels', 0, 0, 1280, 720, 6408, 5121]);
    assert.equal(bright.attrs['data-black-frac'], '0.0000');
    assert.equal(bright.attrs['data-black-cx'], '0');
    assert.equal(bright.attrs['data-black-cy'], '0');
    assert.equal(bright.attrs['data-bg-max'], '1.0000');
    // Fill 0 (todo negro): fracción 1, centroide ≈ (0,0), bg-max 0.
    const dark = runMain({ search: '?probe=1', glOpts: { fill: 0 } });
    assert.equal(dark.attrs['data-black-frac'], '1.0000');
    assert.ok(Math.abs(Number(dark.attrs['data-black-cx'])) < 0.01, 'centroide x ≈ 0');
    assert.ok(Math.abs(Number(dark.attrs['data-black-cy'])) < 0.01, 'centroide y ≈ 0');
    assert.equal(dark.attrs['data-bg-max'], '0.0000');
  }

  // --- T3.3b: data-shadow-left/right (fila central h>>1, índice de píxel) ---
  {
    // Intervalo negro [100, 200) en la fila central; resto 255.
    const { attrs } = runMain({
      search: '?probe=1',
      glOpts: {
        pattern: (buf, w, h) => {
          buf.fill(255);
          const py = h >> 1;
          for (let x = 100; x < 200; x += 1) {
            buf.fill(0, (py * w + x) * 4, (py * w + x) * 4 + 4);
          }
        },
      },
    });
    assert.equal(attrs['data-shadow-left'], '100');
    assert.equal(attrs['data-shadow-right'], '199');
    // Sin píxeles negros en la fila central → centinelas -1.
    const none = runMain({ search: '?probe=1' }); // fill 255 por defecto
    assert.equal(none.attrs['data-shadow-left'], '-1');
    assert.equal(none.attrs['data-shadow-right'], '-1');
  }

  // --- T3.4: &shot=1 (solo sonda) publica el framebuffer como PNG ---
  {
    const shot = runMain({ search: '?probe=1&shot=1' });
    assert.equal(shot.attrs['data-shot'], 'data:image/png;base64,STUBSHOT');
    const noShot = runMain({ search: '?probe=1' });
    assert.equal(noShot.attrs['data-shot'], undefined, 'sin &shot no se publica data-shot');
  }

  // --- T3.5: &disk=1 => vista de solo-emisión + data-disk-frac ---
  {
    const on = runMain({ search: '?probe=1&disk=1' });
    assert.equal(on.calls.find((c) => c[0] === 'uniform1f' && c[1] === 'uDiskView')[2], 1);
    assert.equal(on.attrs['data-disk-frac'], '1.0000', 'fill 255: todo el framebuffer encendido');
    const dark = runMain({ search: '?probe=1&disk=1', glOpts: { fill: 0 } });
    assert.equal(dark.attrs['data-disk-frac'], '0.0000');
    const off = runMain({ search: '?probe=1' });
    assert.equal(off.attrs['data-disk-frac'], undefined, 'sin &disk no se publica data-disk-frac');
  }

  // --- Frontera probe=0: cero ticks simulados, UN render, atributos publicados ---
  {
    const { attrs, calls, errors } = runMain({ search: '?probe=0' });
    assert.deepEqual(errors, []);
    assert.equal(attrs['data-ready'], '1');
    assert.equal(attrs['data-probe'], '0');
    assert.equal(attrs['data-phase'], 'boot', 'sin ticks de arranque la fase sigue boot');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 1);
  }

  // --- Sin sonda: loop rAF (1 callback pendiente) y ready inmediato ---
  {
    const { attrs, calls, errors, raf } = runMain({ search: '' });
    assert.deepEqual(errors, []);
    assert.equal(attrs['data-ready'], '1');
    assert.equal(attrs['data-probe'], undefined, 'sin sonda no se publica data-probe');
    assert.equal(raf.length, 1, 'un callback rAF pendiente');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 0, 'ningún frame aún');
    raf[0](0); // primer frame del loop (timestamp explícito; elapsed 0 => 0 ticks)
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 1);
    assert.equal(raf.length, 2, 'el loop reencola rAF');
  }

  // --- Compilación GLSL inválida: data-ready=0, log del driver publicado ---
  {
    const { attrs, errors, calls } = runMain({ search: '?probe=5', glOpts: { compileOk: false } });
    assert.equal(attrs['data-ready'], '0');
    assert.equal(attrs['data-glsl-log'], 'ERROR: 0:5 bogus', 'el log del driver viaja en data-glsl-log');
    assert.ok(errors.length >= 1 && /compilación GLSL fallida/.test(errors[0]), 'console.error explícito');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 0, 'no dibuja nada');
  }

  // --- Link fallido: misma ruta de fallo ---
  {
    const { attrs, errors } = runMain({ search: '?probe=5', glOpts: { linkOk: false } });
    assert.equal(attrs['data-ready'], '0');
    assert.equal(attrs['data-glsl-log'], 'ERROR: link');
    assert.ok(errors.length >= 1);
  }

  // --- Sin WebGL: fail explícito, sin lanzar ---
  {
    const { attrs, errors } = runMain({ search: '?probe=5', withGL: false });
    assert.equal(attrs['data-ready'], '0');
    assert.ok(errors.length >= 1 && /WebGL no disponible/.test(errors[0]));
  }

  // --- T4.2: main.js cablea el grafo real — bundlea limpio y sin prohibidos ---
  {
    const src = readFileSync(join(srcDir, 'main.js'), 'utf8');
    assert.ok(!src.includes('Math.random'), 'main.js sin Math.random (A3)');
    assert.ok(!src.includes('fetch('), 'main.js sin fetch (A8)');
    const code = buildBundle({ entry: join(srcDir, 'main.js') });
    assert.doesNotThrow(() => new vm.Script(code), 'grafo real bundlea (imports resueltos)');
  }
}