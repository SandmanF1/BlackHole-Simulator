// Tests T3.2/T3.3a/T3.3b/T4.2/T4.3/T4.4 (smoke de runtime): src/main.js se ejecuta REAL en
// node:vm con DOM/WebGL stub. Desde T4.2 main.js usa imports ES reales: se
// ejecuta vía el bundle de tools/bundle.mjs (mismo contrato IIFE que carga
// index.html y que verifica el gate browser). CA: uniforms obligatorios
// (uResolution con las dims del canvas + uniforms de raymarching
// uCamPos/uCamBasis/uM/uSteps/...), atributos de sonda (data-probe/data-ready/
// data-glsl-log/data-phase + máscara data-black-* + borde
// data-shadow-left/right), modo rAF sin sonda, override &steps=N (con clamp al
// cap), rutas de fallo explícitas (compilación GLSL, sin WebGL) y T4.3:
// canvas escalable (DPR cap + mínimos 1 px vía frameSize), listener resize,
// cableado de input DOM (listeners + eventos sintéticos). T4.4: el stub DOM
// incluye createElement/body para que createHud monte el HUD sin errores.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBundle } from '../../tools/bundle.mjs';
import { cameraBasis } from '../../src/render/render.js';
import { CAM_POS, RENDER_FOCAL } from '../../src/physics/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

// Stub WebGPU grabador (mismo contrato que gpu.js: adapter/device/context,
// shaders WGSL, render targets, readback). Decodifica cada writeBuffer de
// uniforms a eventos uniform1f/2fv/3fv/Matrix3fv (orden y valores verificables)
// y cada pass.draw a drawArrays, preservando los contratos de UI/render.
import { SCENE_UNIFORMS } from '../../src/render/render.js';
import { BRIGHT_SPEC, BLUR_SPEC, COMPOSE_SPEC } from '../../src/render/wgsl.js';
import { uniformLayout } from '../../src/render/uniforms.js';

function makeStubGPU({ compileOk = true, linkOk = true, fill = 255, pattern = null } = {}) {
  const calls = [];
  let nextId = 1;
  const uniformSpecs = [SCENE_UNIFORMS, BRIGHT_SPEC, BLUR_SPEC, BLUR_SPEC, COMPOSE_SPEC];
  const uniformLayouts = uniformSpecs.map((spec) => uniformLayout(spec));
  let uniformIndex = 0;
  const format = 'rgba8unorm';
  const buffers = [];
  const texInfo = new WeakMap();

  const decodeWrite = (buf, data) => {
    const layout = buf.layout;
    const f32 = new Float32Array(data);
    const i32 = new Int32Array(data);
    for (const [name, meta] of Object.entries(layout.fields)) {
      const o = meta.offset / 4;
      if (meta.type === 'f1') calls.push(['uniform1f', name, f32[o]]);
      else if (meta.type === 'i1') calls.push(['uniform1i', name, i32[o]]);
      else if (meta.type === 'v2') calls.push(['uniform2fv', name, [f32[o], f32[o + 1]]]);
      else if (meta.type === 'v3') calls.push(['uniform3fv', name, [f32[o], f32[o + 1], f32[o + 2]]]);
      else if (meta.type === 'm3') {
        const arr = [];
        for (let c = 0; c < 3; c += 1) arr.push(f32[o + c * 4], f32[o + c * 4 + 1], f32[o + c * 4 + 2]);
        calls.push(['uniformMatrix3fv', name, false, arr]);
      }
    }
  };

  const makeBuffer = (desc) => {
    const buf = {
      id: nextId++, label: desc.label, size: desc.size, writes: [], target: null, mapped: null,
      layout: desc.label === 'uniforms' ? uniformLayouts[uniformIndex++] : null,
      async mapAsync() {
        const t = buf.target;
        const w = t.width; const h = t.height; const bpr = t.bytesPerRow;
        const oldBuf = new Uint8Array(w * h * 4);
        if (pattern !== null) pattern(oldBuf, w, h);
        else oldBuf.fill(fill);
        const bytes = new Uint8Array(bpr * h);
        if (t.format === 'rgba16float') {
          const u16 = new Uint16Array(bytes.buffer);
          const stride = bpr >> 1;
          for (let y = 0; y < h; y += 1) {
            const sy = h - 1 - y;
            for (let x = 0; x < w; x += 1) {
              const o = (y * w + x) * 4;
              u16[sy * stride + x * 4 + 3] = oldBuf[o + 3] < 128 ? 0 : 0x3c00;
            }
          }
        } else {
          for (let y = 0; y < h; y += 1) {
            const sy = h - 1 - y;
            for (let x = 0; x < w; x += 1) {
              const src = (y * w + x) * 4;
              const dst = sy * bpr + x * 4;
              bytes[dst] = oldBuf[src];
              bytes[dst + 1] = oldBuf[src + 1];
              bytes[dst + 2] = oldBuf[src + 2];
              bytes[dst + 3] = oldBuf[src + 3];
            }
          }
        }
        buf.mapped = bytes.buffer;
      },
      getMappedRange() { return buf.mapped; },
      unmap() {},
      destroy() {},
    };
    return buf;
  };

  const makeTexture = (desc) => {
    const info = { label: desc.label, format: desc.format, width: desc.size.width, height: desc.size.height };
    const tex = {
      id: nextId++, ...info,
      createView() { return { _info: info }; },
      destroy() {},
    };
    texInfo.set(tex, info);
    return tex;
  };

  const makeEncoder = () => ({
    copyTextureToBuffer(source, dst, extent) {
      const info = texInfo.get(source.texture);
      const buf = dst.buffer;
      buf.target = {
        width: extent.width, height: extent.height,
        bytesPerRow: dst.bytesPerRow, format: info.format,
      };
      calls.push(['copyTextureToBuffer', info.label, extent.width, extent.height, info.format]);
    },
    beginRenderPass(desc) {
      let pipelineLabel = null;
      calls.push(['beginRenderPass']);
      return {
        setPipeline(p) { pipelineLabel = p.label; },
        setBindGroup() {},
        draw() { calls.push(['drawArrays', 8, 0, 6]); },
        end() {},
      };
    },
    finish() { return { id: nextId++ }; },
  });

  const device = {
    addEventListener() {},
    lost: new Promise(() => {}),
    createShaderModule: (desc) => {
      calls.push(['createShaderModule', desc.label]);
      return {
        getCompilationInfo: async () => ({
          messages: compileOk ? [] : [{ type: 'error', lineNum: 5, linePos: 1, message: 'ERROR: 0:5 bogus' }],
        }),
      };
    },
    createRenderPipeline: (desc) => {
      calls.push(['createRenderPipeline', desc.label, desc.fragment.targets[0].format]);
      if (!linkOk) throw new Error('ERROR: link');
      return {
        label: desc.label,
        getBindGroupLayout: () => ({ id: nextId++ }),
      };
    },
    createBuffer: (desc) => {
      calls.push(['createBuffer', desc.label, desc.size]);
      const buf = makeBuffer(desc);
      buffers.push(buf);
      return buf;
    },
    createBindGroup: (desc) => {
      calls.push(['createBindGroup', desc.entries.length]);
      return { id: nextId++ };
    },
    createTexture: (desc) => {
      calls.push(['createTexture', desc.label, desc.size.width, desc.size.height, desc.format]);
      return makeTexture(desc);
    },
    createSampler: () => ({ id: nextId++ }),
    createCommandEncoder: () => makeEncoder(),
    queue: {
      writeBuffer: (buf, offset, data, dataOffset, size) => {
        buf.writes.push(data.slice(dataOffset ?? 0, (dataOffset ?? 0) + (size ?? buf.size)));
        if (buf.layout !== null) decodeWrite(buf, data);
        calls.push(['writeBuffer', buf.label]);
      },
      submit: () => { calls.push(['submit']); },
    },
  };

  const context = {
    configure: (desc) => { calls.push(['configure', desc.format]); },
    getCurrentTexture: () => {
      const tex = {
        label: 'canvas-texture', format, width: 0, height: 0,
        createView: () => ({}),
        destroy: () => {},
      };
      texInfo.set(tex, { label: 'canvas-texture', format, width: 0, height: 0 });
      return tex;
    },
  };
  const gpu = {
    format,
    adapter: null,
    device,
    context,
    canvas: null,
  };
  return { gpu, calls, device };
}

// Ejecuta el bundle de main.js async en un vm con DOM + WebGPU stub. Espera
// data-ready (0 o 1) antes de devolver attrs/llamadas/errores/listeners.
async function runMain({ search = '', glOpts = {}, withGL = true, dpr = 1, w = 1280, h = 720, perfNow = 0, store = new Map() } = {}) {
  const { gpu, calls } = makeStubGPU(glOpts);
  const attrs = {};
  const errors = [];
  const raf = [];
  const winListeners = {};
  const canvasListeners = {};
  const docListeners = {};
  let currentGpu = gpu;
  const canvas = {
    width: 0,
    height: 0,
    getContext: (type) => { calls.push(['getContext', type]); return type === 'webgpu' && withGL ? gpu.context : null; },
    setAttribute: (name, value) => { attrs[name] = String(value); calls.push(['setAttribute', name, String(value)]); },
    addEventListener: (type, fn) => { (canvasListeners[type] ??= []).push(fn); },
    requestPointerLock: () => { calls.push(['requestPointerLock']); },
    toDataURL: () => 'data:image/png;base64,STUBSHOT',
  };
  canvas.getContext = (type) => {
    calls.push(['getContext', type]);
    if (type !== 'webgpu' || !withGL) return null;
    // Metadata de canvas actualizada en cada getCurrentTexture (dims resize).
    const orig = gpu.context.getCurrentTexture;
    return {
      configure: gpu.context.configure,
      getCurrentTexture: () => {
        const tex = orig();
        tex.width = canvas.width;
        tex.height = canvas.height;
        return tex;
      },
    };
  };
  const makeStubEl = () => ({
    style: {},
    children: [],
    attrs: {},
    listeners: {},
    textContent: '',
    setAttribute(name, value) { this.attrs[name] = String(value); },
    removeAttribute(name) { delete this.attrs[name]; },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  });
  const body = makeStubEl();
  const document = {
    getElementById: (id) => (id === 'screen' ? canvas : null),
    createElement: () => makeStubEl(),
    addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
    pointerLockElement: null,
    body,
  };
  const windowStub = {
    innerWidth: w,
    innerHeight: h,
    devicePixelRatio: dpr,
    location: { search },
    requestAnimationFrame: (fn) => { raf.push(fn); return raf.length; },
    addEventListener: (type, fn) => { (winListeners[type] ??= []).push(fn); },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
    },
  };
  const consoleStub = { error: (...args) => errors.push(args.join(' ')), log: () => {} };
  const context = vm.createContext({
    document,
    window: windowStub,
    console: consoleStub,
    performance: { now: () => perfNow },
    navigator: withGL ? {
      gpu: {
        requestAdapter: async () => ({ requestDevice: async () => gpu.device, info: glOpts.adapterInfo }),
        getPreferredCanvasFormat: () => gpu.format,
      },
    } : {},
  });
  const code = buildBundle({ entry: join(srcDir, 'frontend', 'main.js'), root: srcDir });
  vm.runInContext(code, context, { filename: 'blackhole.bundle.js' });
  for (let i = 0; i < 200; i += 1) {
    if (attrs['data-ready'] !== undefined || errors.length > 0) break;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  return { attrs, calls, errors, raf, canvas, document, windowStub, winListeners, canvasListeners, docListeners, body, store, gl: gpu };
}

export default async function () {
  // --- Modo sonda ?probe=3: simula 3 ticks y renderiza UN frame, atributos publicados ---
  {
    const { attrs, calls, errors, raf, canvas } = await runMain({ search: '?probe=3' });
    assert.deepEqual(errors, [], 'sin errores de consola');
    assert.equal(attrs['data-ready'], '1');
    assert.equal(attrs['data-probe'], '3');
    assert.equal(attrs['data-phase'], 'flying', 'boot -> flying vía phaseCommand start');
    assert.equal(attrs['data-wgsl-log'], '', 'log de compilación WGSL vacío');
    assert.equal(raf.length, 0, 'modo sonda no usa rAF');
    assert.equal(canvas.width, 1280);
    assert.equal(canvas.height, 720);
    // Uniform OBLIGATORIO: uResolution con las dims del canvas (v2 => uniform2fv).
    // T14.8: pipeline de 5 pasadas => 3 uniform2fv por frame (uResolution + uStep
    // del blur H y V a resolución media 640×360). T15.5b: +uSceneTexel (v2, init)
    // del compose para el downsample SS 2×2 => 4 uniform2fv en total.
    const uni = calls.filter((c) => c[0] === 'uniform2fv');
    assert.equal(uni.length, 4, 'uSceneTexel (init) + uResolution + 2 uStep (blur H/V)');
    const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
    assert.deepEqual(uni[0].slice(0, 2), ['uniform2fv', 'uSceneTexel']);
    near(uni[0][2][0], 1 / 1280); near(uni[0][2][1], 1 / 720);
    assert.deepEqual(uni[1], ['uniform2fv', 'uResolution', [1280, 720]]);
    assert.equal(uni[2][1], 'uStep'); near(uni[2][2][0], 1 / 640); assert.equal(uni[2][2][1], 0);
    assert.equal(uni[3][1], 'uStep'); assert.equal(uni[3][2][0], 0); near(uni[3][2][1], 1 / 360);
    const draws = calls.filter((c) => c[0] === 'drawArrays');
    assert.equal(draws.length, 5, '5 pasadas por frame: escena + bright + blurH + blurV + compose (T14.8)');
    assert.deepEqual(draws[0], ['drawArrays', 8, 0, 6], 'TRIANGLES 0..6');
    assert.equal(attrs['data-hdr'], '1', 'WebGPU rgba16float nativo');
    // Order: context -> compile/link -> pipeline -> buffer -> uniforms -> draws.
    const names = calls.map((c) => c[0]);
    assert.ok(names.indexOf('getContext') < names.indexOf('createShaderModule'));
    assert.ok(names.indexOf('createRenderPipeline') < names.indexOf('writeBuffer'));
    assert.ok(names.indexOf('writeBuffer') <= names.indexOf('uniform2fv'));
    assert.ok(names.indexOf('uniform2fv') < names.indexOf('drawArrays'));
    assert.ok(calls.some((c) => c[0] === 'createTexture' && c[1] === 'scene-target' && c[2] === 1280 && c[3] === 720), 'target de escena 1280×720');
  }

  // --- T3.3a: uniforms de raymarching (cámara estática inclinada, T3.5) ---
  {
    const { calls } = await runMain({ search: '?probe=1' });
    const find = (kind, name) => calls.find((c) => c[0] === kind && c[1] === name);
    assert.deepEqual(find('uniform3fv', 'uCamPos')[2], [26, 0, 5], 'cámara en (26M, 0, 5M), r_obs = √701 M (T14.6)');
    // Base column-major right|up|forward, r = √701 (base irracional): tolerancia
    // 1e-9 por representación float; el ancla racional exacta vive en camera.test.mjs.
    const norm0 = (a) => a.map((x) => (x === 0 ? 0 : x));
    const basis = norm0(find('uniformMatrix3fv', 'uCamBasis')[3]);
    const basisExp = [0, 1, 0, -0.1888473937, 0, 0.982006447, -0.982006447, 0, -0.1888473937];
    basis.forEach((v, i) => assert.ok(Math.abs(v - basisExp[i]) < 1e-6, `base[${i}]=${v} vs ${basisExp[i]} (f32 uniform)`));
    assert.equal(find('uniform1f', 'uM')[2], 1);
    assert.equal(find('uniform1f', 'uHorizonR')[2], 2);
    assert.equal(find('uniform1f', 'uFocal')[2], 1.5);
    assert.equal(find('uniform1f', 'uEscapeR')[2], 45, 'escape radius = 45M (T14.1: disco completo)');
    assert.equal(find('uniform1i', 'uSteps')[2], 384, 'budget por defecto = RENDER_STEPS');
    assert.equal(find('uniform1f', 'uStarDensity')[2], 14, 'densidad estelar = STAR_DENSITY');
    assert.equal(find('uniform1f', 'uDiskIn')[2], 6, 'disco interior = DISK_INNER_R');
    assert.equal(find('uniform1f', 'uDiskOut')[2], 24, 'disco exterior = DISK_OUTER_R');
    assert.equal(find('uniform1f', 'uDiskTemp')[2], 6500, 'T pico perfil NT = DISK_T_PEAK (T14.4)');
    assert.ok(Math.abs(find('uniform1f', 'uDiskGain')[2] - 0.85) < 1e-6, 'gain del disco = DISK_GAIN (T14.4, f32)');
    assert.equal(find('uniform1f', 'uDiskView')[2], 0, 'vista disco apagada por defecto');
  }

  // --- T3.3a: override &steps=N (solo sonda) con clamp al cap ---
  {
    const { calls } = await runMain({ search: '?probe=1&steps=1' });
    assert.equal(calls.find((c) => c[0] === 'uniform1i' && c[1] === 'uSteps')[2], 1);
    const capped = await runMain({ search: '?probe=1&steps=99999' });
    assert.equal(capped.calls.find((c) => c[0] === 'uniform1i' && c[1] === 'uSteps')[2], 512, 'clamp a RENDER_STEPS_CAP');
  }

  // --- T3.3a: sonda de máscara (readPixels + data-black-frac/cx/cy) ---
  // T15.1: la sombra se mide por la alpha del FBO de escena (máscara exacta),
  // no por color del canvas — el fondo es negro puro (fidelity a Example.webp).
  {
    // Fill 255 (sin sombra ni píxel oscuro): fracción 0, centroide 0, bg-max 1.
    const bright = await runMain({ search: '?probe=1' });
    const reads = bright.calls.filter((c) => c[0] === 'copyTextureToBuffer');
    assert.equal(reads.length, 2, 'canvas (RGBA8) + target de escena (alpha half-float)');
    assert.deepEqual(reads[0], ['copyTextureToBuffer', 'canvas-texture', 1280, 720, 'rgba8unorm']);
    assert.deepEqual(reads[1], ['copyTextureToBuffer', 'scene-target', 1280, 720, 'rgba16float']);
    assert.equal(bright.attrs['data-black-frac'], '0.0000');
    assert.equal(bright.attrs['data-black-cx'], '0');
    assert.equal(bright.attrs['data-black-cy'], '0');
    assert.equal(bright.attrs['data-bg-max'], '1.0000');
    // Fill 0 (todo negro): fracción 1, centroide ≈ (0,0), bg-max 0.
    const dark = await runMain({ search: '?probe=1', glOpts: { fill: 0 } });
    assert.equal(dark.attrs['data-black-frac'], '1.0000');
    assert.ok(Math.abs(Number(dark.attrs['data-black-cx'])) < 0.01, 'centroide x ≈ 0');
    assert.ok(Math.abs(Number(dark.attrs['data-black-cy'])) < 0.01, 'centroide y ≈ 0');
    assert.equal(dark.attrs['data-bg-max'], '0.0000');
  }

  // --- T3.3b: data-shadow-left/right (fila central h>>1, índice de píxel) ---
  {
    // Intervalo negro [100, 200) en la fila central; resto 255.
    const { attrs } = await runMain({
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
    const none = await runMain({ search: '?probe=1' }); // fill 255 por defecto
    assert.equal(none.attrs['data-shadow-left'], '-1');
    assert.equal(none.attrs['data-shadow-right'], '-1');
  }

  // --- T3.4: &shot=1 (solo sonda) publica el framebuffer como PNG ---
  {
    const shot = await runMain({ search: '?probe=1&shot=1' });
    assert.equal(shot.attrs['data-shot'], 'data:image/png;base64,STUBSHOT');
    const noShot = await runMain({ search: '?probe=1' });
    assert.equal(noShot.attrs['data-shot'], undefined, 'sin &shot no se publica data-shot');
  }

  // --- T3.5: &disk=1 => vista de solo-emisión + data-disk-frac ---
  {
    const on = await runMain({ search: '?probe=1&disk=1' });
    assert.equal(on.calls.find((c) => c[0] === 'uniform1f' && c[1] === 'uDiskView')[2], 1);
    assert.equal(on.attrs['data-disk-frac'], '1.0000', 'fill 255: todo el framebuffer encendido');
    const dark = await runMain({ search: '?probe=1&disk=1', glOpts: { fill: 0 } });
    assert.equal(dark.attrs['data-disk-frac'], '0.0000');
    const off = await runMain({ search: '?probe=1' });
    assert.equal(off.attrs['data-disk-frac'], undefined, 'sin &disk no se publica data-disk-frac');
  }

  // --- Frontera probe=0: cero ticks simulados, UN render, atributos publicados ---
  {
    const { attrs, calls, errors } = await runMain({ search: '?probe=0' });
    assert.deepEqual(errors, []);
    assert.equal(attrs['data-ready'], '1');
    assert.equal(attrs['data-probe'], '0');
    assert.equal(attrs['data-phase'], 'boot', 'sin ticks de arranque la fase sigue boot');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 5, '5 pasadas post-proceso (T14.8)');
  }

  // --- Sin sonda: loop rAF (1 callback pendiente) y ready inmediato ---
  {
    const { attrs, calls, errors, raf } = await runMain({ search: '' });
    assert.deepEqual(errors, []);
    assert.equal(attrs['data-ready'], '1');
    assert.equal(attrs['data-probe'], undefined, 'sin sonda no se publica data-probe');
    assert.equal(raf.length, 1, 'un callback rAF pendiente');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 0, 'ningún frame aún');
    raf[0](0); // primer frame del loop (timestamp explícito; elapsed 0 => 0 ticks)
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 5, '5 pasadas por frame (T14.8)');
    assert.equal(raf.length, 2, 'el loop reencola rAF');
  }

  // --- Regresión W4: primer frame rAF con elapsed 0 (HUD boot) y segundo frame
  // que auto-arranca en cámara libre (simTime congelado tras el tick inicial):
  // el HUD debe refrescar phase a flying aunque missionT no cruce HUD_INTERVAL. ---
  {
    const { raf, body, errors } = await runMain({ search: '' });
    const hudText = (field) => {
      const walk = (el) => {
        if (el.attrs && el.attrs['data-hud-field'] === field) return el.textContent;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    raf[0](0); // elapsed 0: ticks 0, HUD aún boot
    assert.equal(hudText('phase'), 'phase    boot');
    raf[0](16); // auto-arranque en cámara libre: phase cambia a flying
    assert.equal(hudText('phase'), 'phase    flying', 'HUD refresca en transición de fase');
    raf[0](32); // cámara libre: simTime sigue congelado; HUD conserva flying
    assert.equal(hudText('phase'), 'phase    flying');
    assert.deepEqual(errors, []);
  }

  // --- Pausa/reinicio (T4.8): P congela el sim (t_mission del HUD), el
  // render sigue; data-seed publicado; reanudar retoma el avance ---
  {
    const { raf, winListeners, calls, body, attrs } = await runMain({ search: '' });
    assert.equal(attrs['data-seed'], String(0x414C4F4E), 'semilla por defecto publicada');
    // Busca el campo del HUD por data-hud-field (el stub no tiene layout).
    const hudText = (field) => {
      const walk = (el) => {
        if (el.attrs && el.attrs['data-hud-field'] === field) return el.textContent;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    for (let t = 0; t <= 16; t += 16) raf[0](t); // arranque (el start ocurre aún en cámara libre)
    // T22.1: C conmuta a cámara ship — el vuelo exige modo ship (en free la nave se congela).
    winListeners.keydown[0]({ code: 'KeyC' });
    winListeners.keyup[0]({ code: 'KeyC' });
    for (let t = 32; t <= 256; t += 16) raf[0](t); // vuelo en modo ship
    const running = hudText('t_mission');
    assert.ok(running !== null && !running.endsWith('—'), 'HUD activo tras el arranque');
    winListeners.keydown[0]({ code: 'KeyP' });
    raf[0](272); // frame que conmuta la pausa (el sim NO avanza en este frame)
    const frozen = hudText('t_mission');
    const draws0 = calls.filter((c) => c[0] === 'drawArrays').length;
    for (let t = 288; t <= 416; t += 16) raf[0](t);
    assert.equal(hudText('t_mission'), frozen, 'pausa: t_mission congelada');
    assert.ok(calls.filter((c) => c[0] === 'drawArrays').length > draws0, 'pausa: el render sigue');
    winListeners.keydown[0]({ code: 'KeyP' });
    for (let t = 432; t <= 640; t += 16) raf[0](t);
    assert.notEqual(hudText('t_mission'), frozen, 'reanudar: t_mission avanza de nuevo');
  }

  // --- Presets (T5.1b): tecla 4 aplica CAÍDA RADIAL 20rs — sim reiniciada
  // con la MISMA semilla, arranque inmediato (phase flying en el frame del
  // flanco) y nombre al HUD; r salta a 20 rs (40M) ---
  {
    const { raf, winListeners, body, attrs } = await runMain({ search: '' });
    const hudText = (field) => {
      const walk = (el) => {
        if (el.attrs && el.attrs['data-hud-field'] === field) return el.textContent;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    for (let t = 0; t <= 16; t += 16) raf[0](t); // arranque (el start step ocurre aún en cámara libre)
    // T22.1: el vuelo exige modo ship (en free la nave se congela).
    winListeners.keydown[0]({ code: 'KeyC' });
    winListeners.keyup[0]({ code: 'KeyC' });
    for (let t = 32; t <= 256; t += 16) raf[0](t); // vuelo en modo ship
    assert.equal(hudText('phase'), 'phase    flying');
    assert.equal(hudText('preset'), 'preset   —', 'sin preset antes del flanco');
    winListeners.keydown[0]({ code: 'Digit4' });
    raf[0](272); // frame que aplica el preset (arranque inmediato: 1 tick)
    assert.equal(hudText('preset'), 'preset   CAÍDA RADIAL 20rs', 'nombre al HUD');
    assert.equal(hudText('phase'), 'phase    flying', 'arranque inmediato en el frame del flanco');
    assert.match(hudText('r'), /^r\s+20\.00\d rs/, 'caída radial: r = 40M = 20 rs');
    assert.equal(attrs['data-seed'], String(0x414C4F4E), 'misma semilla tras el preset');
    // Hook de sonda &preset=N: mismo cableado verificable sin interacción.
    {
      const hook = await runMain({ search: '?probe=1&preset=4' });
      assert.equal(hook.attrs['data-preset'], 'CAÍDA RADIAL 20rs');
      assert.equal(hook.attrs['data-phase'], 'flying', 'probe=1 arranca la órbita del preset');
    }
    // Hook de sonda &flash=K (T5.3b): nivel de flash publicado sin captura en
    // vivo (120 de CAPTURE_FLASH_TICKS=240 => 0.5; vuelo normal => 0).
    {
      const half = await runMain({ search: '?probe=1&flash=120' });
      assert.equal(half.attrs['data-flash'], '0.500', 'flash 120/240 = 0.5');
      const zero = await runMain({ search: '?probe=1' });
      assert.equal(zero.attrs['data-flash'], '0.000', 'sin flash en vuelo normal');
    }
    // No-op en fases no flying no alcanzable E2E (boot es transitorio; la
    // captura no es alcanzable por input — ver progress.md T4.8).
  }

  // --- T22.1: enrutamiento exclusivo por modo de cámara — en free la nave sale de
  // la ecuación: con W/A/S/D/Space/X/Shift oprimidos r/v/fase/captura son invariantes
  // y el marcador se oculta; C limpia el input al cambiar de modo; al volver a ship
  // la nave responde de nuevo ---
  {
    const { raf, winListeners, body, attrs, calls, errors } = await runMain({ search: '' });
    const hudText = (field) => {
      const walk = (el) => {
        if (el.attrs && el.attrs['data-hud-field'] === field) return el.textContent;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    const findShipMarker = (root) => {
      if (root.attrs && root.attrs['data-hud-ship'] === 'marker') return root;
      for (const c of root.children) {
        const hit = findShipMarker(c);
        if (hit !== null) return hit;
      }
      return null;
    };
    let t = 0;
    const frame = () => { t += 16; raf[0](t); };
    // Arranque (el start step ocurre aún en cámara libre): fase flying; sin marcador en free.
    frame();
    assert.equal(hudText('phase'), 'phase    flying', 'el arranque ocurre aún en cámara libre');
    assert.equal(attrs['data-cam'], 'free', 'default: cámara libre');
    assert.equal(findShipMarker(body).style.display, 'none', 'T22.1: sin marcador en free');
    // Conmutar a ship (C): chase; marcador visible; el empuje cambia v.
    winListeners.keydown[0]({ code: 'KeyC' });
    winListeners.keyup[0]({ code: 'KeyC' });
    for (let i = 0; i < 8; i += 1) frame();
    assert.equal(attrs['data-cam'], 'ship', 'C conmuta a ship');
    assert.equal(findShipMarker(body).style.display, 'block', 'marcador visible en modo ship');
    winListeners.keydown[0]({ code: 'KeyW' });
    for (let i = 0; i < 24; i += 1) frame();
    winListeners.keyup[0]({ code: 'KeyW' });
    winListeners.keydown[0]({ code: 'KeyF' }); // fuerza refresh del HUD (hudT = NaN)
    frame();
    assert.ok(hudText('v') !== null && !hudText('v').endsWith('—'), 'telemetría viva en modo ship');
    // Conmutar a free (C) y sostener todos los ejes: la nave sale de la ecuación.
    // (La limpieza al cambiar de modo retira del input las teclas del modo anterior.)
    winListeners.keydown[0]({ code: 'KeyC' });
    frame(); // frame de conmutación (modo pre-update: la nave aún integra un paso)
    winListeners.keyup[0]({ code: 'KeyC' });
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyX', 'ShiftLeft']) {
      winListeners.keydown[0]({ code });
    }
    winListeners.keydown[0]({ code: 'KeyF' });
    frame();
    const rFreeze = hudText('r');
    const vFreeze = hudText('v');
    const draws0 = calls.filter((c) => c[0] === 'drawArrays').length;
    for (let i = 0; i < 48; i += 1) frame(); // el acumulador avanza; la nave no
    assert.ok(calls.filter((c) => c[0] === 'drawArrays').length > draws0, 'el loop sigue renderizando en free');
    winListeners.keydown[0]({ code: 'KeyF' });
    frame();
    assert.equal(hudText('r'), rFreeze, 'T22.1: r invariante en free (nave congelada)');
    assert.equal(hudText('v'), vFreeze, 'T22.1: v invariante en free');
    assert.equal(hudText('phase'), 'phase    flying', 'T22.1: fase invariante en free');
    assert.equal(attrs['data-flash'], '0.000', 'T22.1: sin captura en free');
    assert.equal(findShipMarker(body).style.display, 'none', 'T22.1: marcador oculto en free');
    // Volver a ship (C): el empuje responde de nuevo (input limpio al cambiar de modo).
    winListeners.keydown[0]({ code: 'KeyC' });
    frame();
    winListeners.keyup[0]({ code: 'KeyC' });
    winListeners.keydown[0]({ code: 'KeyW' });
    for (let i = 0; i < 24; i += 1) frame();
    winListeners.keyup[0]({ code: 'KeyW' });
    winListeners.keydown[0]({ code: 'KeyF' });
    frame();
    assert.notEqual(hudText('v'), vFreeze, 'T22.1: de vuelta en ship, el empuje cambia v');
    assert.deepEqual(errors, [], 'sin errores de consola');
  }

  // --- Audio (T5.4b): flanco M conmuta el mute; data-muted publicado ---
  // El stub de ventana no tiene AudioContext => la factory devuelve null y el
  // módulo de audio queda no-op (guard); aquí se verifica el cableado del
  // flanco (keydown -> buildFrame.muteToggle -> conmutación) y la publicación
  // del estado al canvas.
  {
    const { raf, winListeners, attrs, errors } = await runMain({ search: '' });
    assert.equal(attrs['data-muted'], '0', 'mute inicial publicado');
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    winListeners.keydown[0]({ code: 'KeyM' });
    raf[0](32);
    assert.equal(attrs['data-muted'], '1', 'M silencia');
    winListeners.keydown[0]({ code: 'KeyM' });
    raf[0](48);
    assert.equal(attrs['data-muted'], '0', 'M reactiva el audio');
    assert.deepEqual(errors, [], 'sin errores de consola (guard del audio activo)');
  }

  // --- Panel de física (T5.5): flanco F conmuta; data-physics publicado; el
  // panel se monta en el DOM con las guías de config.js; hook &phys=1 ---
  {
    const { raf, winListeners, attrs, body, errors } = await runMain({ search: '' });
    assert.equal(attrs['data-physics'], '0', 'panel cerrado al inicio');
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    winListeners.keydown[0]({ code: 'KeyF' });
    raf[0](32);
    assert.equal(attrs['data-physics'], '1', 'F abre el panel');
    const findPhys = (root) => {
      if (root.attrs && root.attrs['data-hud-phys'] === 'panel') return root;
      for (const c of root.children) {
        const hit = findPhys(c);
        if (hit !== null) return hit;
      }
      return null;
    };
    const phys = findPhys(body);
    assert.ok(phys !== null, 'panel de física montado en el DOM');
    assert.equal(phys.style.display, 'block', 'panel visible tras el flanco');
    assert.match(phys.textContent, /horizonte\s+1\.000 rs/, 'guía del horizonte desde config');
    assert.match(phys.textContent, /fotones\s+1\.500 rs/, 'guía de la esfera de fotones');
    assert.match(phys.textContent, /ISCO\s+3\.000 rs/, 'guía del ISCO');
    winListeners.keydown[0]({ code: 'KeyF' });
    raf[0](48);
    assert.equal(attrs['data-physics'], '0', 'F cierra el panel');
    assert.equal(phys.style.display, 'none', 'panel oculto tras el segundo flanco');
    assert.deepEqual(errors, [], 'sin errores de consola');
    // Hook de sonda &phys=1: panel abierto en el update único del probe.
    const hook = await runMain({ search: '?probe=5&phys=1' });
    const hookPhys = findPhys(hook.body);
    assert.equal(hookPhys.style.display, 'block', '&phys=1 abre el panel en sonda');
    assert.match(hookPhys.textContent, /r actual/, 'contenido del panel en sonda');
  }

  // --- Overlays geométricos (T15.6a): flanco O conmuta; data-overlay publicado;
  // la capa SVG del HUD se muestra en flying y se oculta al segundo flanco ---
  {
    const { raf, winListeners, attrs, body, errors } = await runMain({ search: '' });
    assert.equal(attrs['data-overlay'], '0', 'overlays apagados al inicio');
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    winListeners.keydown[0]({ code: 'KeyO' });
    raf[0](32);
    assert.equal(attrs['data-overlay'], '1', 'O enciende overlays');
    const findOverlay = (root, key) => {
      if (root.attrs && root.attrs['data-hud-overlay'] === key) return root;
      for (const c of root.children) {
        const hit = findOverlay(c, key);
        if (hit !== null) return hit;
      }
      return null;
    };
    const svg = findOverlay(body, 'svg');
    assert.ok(svg !== null, 'capa SVG montada en el DOM');
    assert.equal(svg.style.display, 'block', 'capa visible en flying');
    assert.equal(svg.children.length, 6, '4 paths de círculos + línea y etiqueta de barra');
    winListeners.keydown[0]({ code: 'KeyO' });
    raf[0](48);
    assert.equal(attrs['data-overlay'], '0', 'O apaga overlays');
    assert.equal(svg.style.display, 'none', 'capa oculta tras el segundo flanco');
    assert.deepEqual(errors, [], 'sin errores de consola');
  }

  // --- Modos de comparación (T15.6b): L conmuta data-lens, G conmuta data-grav;
  // defaults 1 (canónico) publicados al inicio ---
  {
    const { raf, winListeners, attrs, errors } = await runMain({ search: '' });
    assert.equal(attrs['data-lens'], '1', 'cielo lensado por defecto');
    assert.equal(attrs['data-grav'], '1', 'gravedad GR por defecto');
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    winListeners.keydown[0]({ code: 'KeyL' });
    raf[0](32);
    assert.equal(attrs['data-lens'], '0', 'L conmuta a cielo rectilíneo');
    winListeners.keydown[0]({ code: 'KeyG' });
    raf[0](48);
    assert.equal(attrs['data-grav'], '0', 'G conmuta a gravedad newtoniana');
    winListeners.keydown[0]({ code: 'KeyL' });
    winListeners.keydown[0]({ code: 'KeyG' });
    raf[0](64);
    assert.equal(attrs['data-lens'], '1', 'L revierte al lensado');
    assert.equal(attrs['data-grav'], '1', 'G revierte a GR');
    assert.deepEqual(errors, [], 'sin errores de consola');
  }

  // --- Hooks de sonda (T15.6c1): &overlay/&lens/&grav inicializan estado y la
  // capa se refresca en el render único de la sonda (sin rAF) ---
  {
    const hook = await runMain({ search: '?probe=1&overlay=1&lens=0&grav=0' });
    assert.equal(hook.attrs['data-overlay'], '1', '&overlay=1 enciende la capa');
    assert.equal(hook.attrs['data-lens'], '0', '&lens=0 cielo rectilíneo');
    assert.equal(hook.attrs['data-grav'], '0', '&grav=0 newtoniana');
    const findOverlay = (root, key) => {
      if (root.attrs && root.attrs['data-hud-overlay'] === key) return root;
      for (const c of root.children) {
        const hit = findOverlay(c, key);
        if (hit !== null) return hit;
      }
      return null;
    };
    const svg = findOverlay(hook.body, 'svg');
    assert.ok(svg !== null && svg.style.display === 'block', 'capa visible tras el render de sonda');
    const plain = await runMain({ search: '?probe=1' });
    assert.equal(plain.attrs['data-overlay'], '0', 'default: capa apagada');
    assert.equal(plain.attrs['data-lens'], '1', 'default: cielo lensado');
    assert.equal(plain.attrs['data-grav'], '1', 'default: GR');
    assert.equal(plain.attrs['data-spin'], '0', 'default: Schwarzschild (a* = 0)');
    // T20.3: &spin=NNN publica data-spin con a* = NNN/1000.
    const spinRun = await runMain({ search: '?probe=1&spin=500' });
    assert.equal(spinRun.attrs['data-spin'], '0.5', '&spin=500 ⇒ a* = 0.5');
    assert.deepEqual(spinRun.errors, [], 'sin errores de consola con spin');
    assert.deepEqual(hook.errors, [], 'sin errores de consola en sonda');
  }

  // --- Panel al puntero (T15.6c2): pointermove en vuelo mide el rayo recto contra
  // el plano del disco; data-pointer refleja el estado del panel ---
  {
    const { attrs, raf, canvasListeners, errors } = await runMain({ search: '' });
    for (let t = 0; t <= 16; t += 16) raf[0](t); // auto-arranque => flying
    assert.equal(attrs['data-pointer'], '0', 'sin puntero: panel oculto');
    // Píxel del rayo recto CAM_POS → (12, 0, 0) (r = 12M, dentro de la anilla).
    const W = 1280, H = 720; // defaults del stub runMain
    const basis = cameraBasis(CAM_POS);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const d = [12 - CAM_POS[0], -CAM_POS[1], -CAM_POS[2]];
    const dl = Math.hypot(d[0], d[1], d[2]);
    const u = d.map((x) => x / dl);
    const aspect = W / H;
    const nx = RENDER_FOCAL * dot(u, [basis[0], basis[1], basis[2]]) / dot(u, [basis[6], basis[7], basis[8]]);
    const ny = RENDER_FOCAL * dot(u, [basis[3], basis[4], basis[5]]) / dot(u, [basis[6], basis[7], basis[8]]);
    canvasListeners.pointermove[0]({ clientX: ((nx / aspect) + 1) / 2 * W, clientY: (1 - ny) / 2 * H });
    raf[0](32);
    assert.equal(attrs['data-pointer'], '1', 'rayo en la anilla: panel visible');
    canvasListeners.pointermove[0]({ clientX: W / 2, clientY: H / 2 }); // centro: r = 0
    raf[0](48);
    assert.equal(attrs['data-pointer'], '0', 'rayo central (origen): fuera de la anilla');
    canvasListeners.pointerleave[0]();
    raf[0](64);
    assert.equal(attrs['data-pointer'], '0', 'pointerleave oculta el panel');
    assert.deepEqual(errors, [], 'sin errores de consola');
  }

  // --- Export (T15.6c3): KeyE publica data-export y la captura reusa data-shot;
  // sin URL en el contexto vm la descarga blob se salta (guard) ---
  {
    const { attrs, raf, winListeners, errors } = await runMain({ search: '' });
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    assert.equal(attrs['data-export'], '0', 'sin export previo a KeyE');
    assert.equal(attrs['data-shot'], undefined, 'sin shot previo al export');
    winListeners.keydown[0]({ code: 'KeyE' });
    raf[0](32);
    assert.equal(attrs['data-export'], '1', 'KeyE marca el export');
    assert.match(attrs['data-shot'], /^data:image\/png/, 'captura reusa data-shot');
    assert.deepEqual(errors, [], 'sin errores de consola');
  }

  // --- W4: adaptador software (SwiftShader) en modo interactivo => fail-fast visible ---
  {
    const sw = await runMain({ search: '', glOpts: { adapterInfo: { architecture: 'swiftshader', isFallbackAdapter: true } } });
    assert.equal(sw.attrs['data-ready'], '0');
    assert.match(sw.attrs['data-error'], /software \(SwiftShader\)/);
    assert.equal(sw.raf.length, 0, 'no arranca el loop interactivo sobre SwiftShader');
    assert.ok(sw.errors.some((e) => /SwiftShader/.test(e)), 'error explícito en consola');
    const swProbe = await runMain({ search: '?probe=1', glOpts: { adapterInfo: { architecture: 'swiftshader', isFallbackAdapter: true } } });
    assert.equal(swProbe.attrs['data-ready'], '1', 'las sondas del gate sí admiten SwiftShader');
  }

  // --- Compilación GLSL inválida: data-ready=0, log del driver publicado ---
  {
    const { attrs, errors, calls } = await runMain({ search: '?probe=5', glOpts: { compileOk: false } });
    assert.equal(attrs['data-ready'], '0');
    // gl.js envuelve el log del driver: "compileShader: compilación fallida — <log>".
    assert.ok(attrs['data-wgsl-log'].includes('ERROR: 0:5 bogus'), 'el log del driver viaja en data-glsl-log');
    assert.ok(errors.length >= 1 && /compilación WGSL fallida/.test(errors[0]), 'console.error explícito');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 0, 'no dibuja nada');
  }

  // --- Link fallido: misma ruta de fallo ---
  {
    const { attrs, errors } = await runMain({ search: '?probe=5', glOpts: { linkOk: false } });
    assert.equal(attrs['data-ready'], '0');
    assert.ok(attrs['data-wgsl-log'].includes('ERROR: link'));
    assert.ok(errors.length >= 1);
  }

  // --- Sin WebGPU: fail explícito, sin lanzar, con aviso visible en DOM ---
  {
    const { attrs, errors, body } = await runMain({ search: '?probe=5', withGL: false });
    assert.equal(attrs['data-ready'], '0');
    assert.ok(errors.length >= 1 && /WebGPU no disponible/.test(errors[0]));
    assert.match(attrs['data-error'], /WebGPU no disponible/);
    const fatal = body.children.find((c) => c.attrs && c.attrs['data-fatal-error']);
    assert.ok(fatal !== undefined, 'aviso fatal visible (DOM) si WebGPU no está disponible');
    assert.match(fatal.textContent, /No se pudo iniciar la simulación/);
  }

  // --- T4.3: canvas escalable — DPR cap + mínimos 1 px (frameSize cableado) ---
  {
    const hidpi = await runMain({ search: '?probe=1', dpr: 3 });
    assert.equal(hidpi.canvas.width, 2560, 'DPR 3 clampeado a RENDER_DPR_CAP=2');
    assert.equal(hidpi.canvas.height, 1440);
    assert.ok(hidpi.calls.some((c) => c[0] === 'createTexture' && c[1] === 'scene-target' && c[2] === 2560 && c[3] === 1440), 'target de escena 2560×1440');
    assert.deepEqual(hidpi.calls.find((c) => c[0] === 'uniform2fv' && c[1] === 'uResolution')[2], [2560, 1440]);
    const tiny = await runMain({ search: '?probe=1', w: 1, h: 1, dpr: 0.5 });
    assert.equal(tiny.canvas.width, 1, 'mínimo 1 px');
    assert.equal(tiny.canvas.height, 1, 'mínimo 1 px');
  }

  // --- T4.3: listener resize recalcula canvas + targets HDR ---
  {
    const { canvas, windowStub, winListeners, calls } = await runMain({ search: '' });
    assert.ok(Array.isArray(winListeners.resize) && winListeners.resize.length === 1, 'listener resize registrado');
    assert.ok(calls.some((c) => c[0] === 'createTexture' && c[1] === 'scene-target' && c[2] === 1280 && c[3] === 720), 'target inicial');
    windowStub.innerWidth = 800;
    windowStub.innerHeight = 600;
    windowStub.devicePixelRatio = 2;
    winListeners.resize[0]();
    assert.equal(canvas.width, 1600);
    assert.equal(canvas.height, 1200);
    const texs = calls.filter((c) => c[0] === 'createTexture').slice(-3).map((c) => c.slice(1));
    assert.deepEqual(texs, [
      ['scene-target', 1600, 1200, 'rgba16float'],
      ['bright-target', 800, 600, 'rgba16float'],
      ['blur-target', 800, 600, 'rgba16float'],
    ], 'resize recrea los 3 targets HDR (escena completa + bloom media)');
  }

  // --- W2: HDR nativo WebGPU — sin fallback RGBA8, rgba16float siempre ---
  {
    const { attrs, errors, calls } = await runMain({ search: '?probe=1' });
    assert.deepEqual(errors, [], 'HDR sin errores de consola');
    assert.equal(attrs['data-hdr'], '1', 'HDR rgba16float nativo');
    assert.equal(attrs['data-ready'], '1');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, 5, 'las 5 pasadas operan en HDR');
    const t = calls.find((c) => c[0] === 'createTexture');
    assert.equal(t[4], 'rgba16float', 'primer render target en rgba16float');
  }

  // --- T4.3: cableado de input DOM — listeners registrados + eventos sintéticos ---
  // La integración eventos→comandos→física la cubre input.test.mjs (capa pura);
  // aquí se verifica el cableado: listeners existen, eventos sintéticos no
  // rompen el loop y este sigue dibujando (flancos/deltas son no-op hasta
  // T4.4/T4.7/T4.8 pero buildFrame los consume sin error).
  {
    const { winListeners, canvasListeners, errors, raf, calls } = await runMain({ search: '' });
    for (const t of ['keydown', 'keyup', 'blur', 'resize', 'pointerdown']) {
      assert.ok(Array.isArray(winListeners[t]) && winListeners[t].length >= 1, `listener window '${t}'`);
    }
    for (const t of ['mousemove', 'mousedown', 'mouseup']) {
      assert.ok(Array.isArray(canvasListeners[t]) && canvasListeners[t].length === 1, `listener canvas '${t}'`);
    }
    winListeners.keydown[0]({ code: 'KeyW' }); // thruster sostenido
    winListeners.keydown[0]({ code: 'KeyC' }); // flanco cameraToggle (no-op hasta T4.7)
    canvasListeners.mousemove[0]({ movementX: 3, movementY: -2 });
    canvasListeners.mousedown[0]({ button: 0 });
    raf[0](16); // frame con elapsed 16 ms => ticks > 0 (auto-arranque + física)
    assert.deepEqual(errors, []);
    assert.ok(calls.filter((c) => c[0] === 'drawArrays').length >= 1, 'el loop dibuja tras eventos');
    winListeners.keyup[0]({ code: 'KeyW' });
    canvasListeners.mouseup[0]({ button: 0 });
    winListeners.blur[0](); // pérdida de foco: libera teclas sin lanzar
    raf[0](32);
    assert.deepEqual(errors, [], 'segundo frame tras release/blur sin errores');
  }

  // --- T11.1: pointer lock — click captura, pointerlockchange publica data-mouse-lock ---
  {
    const { attrs, calls, errors, canvas, document, canvasListeners, docListeners } = await runMain({ search: '' });
    assert.deepEqual(errors, []);
    assert.equal(attrs['data-mouse-lock'], '0', 'estado inicial sin lock');
    // Click en canvas => requestPointerLock (gesto de usuario).
    assert.ok(Array.isArray(canvasListeners.click) && canvasListeners.click.length === 1, "listener canvas 'click'");
    canvasListeners.click[0]();
    assert.ok(calls.some((c) => c[0] === 'requestPointerLock'), 'click -> requestPointerLock');
    // pointerlockchange con el canvas bloqueado => atributo '1'.
    assert.ok(Array.isArray(docListeners.pointerlockchange), "listener document 'pointerlockchange'");
    document.pointerLockElement = canvas;
    docListeners.pointerlockchange[0]();
    assert.equal(attrs['data-mouse-lock'], '1', 'lock activo publica 1');
    // Esc (liberación nativa): pointerLockElement = null => atributo '0'.
    document.pointerLockElement = null;
    docListeners.pointerlockchange[0]();
    assert.equal(attrs['data-mouse-lock'], '0', 'lock liberado publica 0');
  }

  // --- T4.2: main.js cablea el grafo real — bundlea limpio y sin prohibidos ---
  {
    const src = readFileSync(join(srcDir, 'frontend', 'main.js'), 'utf8');
    assert.ok(!src.includes('Math.random'), 'main.js sin Math.random (A3)');
    assert.ok(!src.includes('fetch('), 'main.js sin fetch (A8)');
    const code = buildBundle({ entry: join(srcDir, 'frontend', 'main.js'), root: srcDir });
    assert.doesNotThrow(() => new vm.Script(code), 'grafo real bundlea (imports resueltos)');
  }

  // --- T22.4b: panel de control (F1) — el overlay abre/cierra, la sim se
  // congela abierto (sin ticks ni render), el input residual se limpia; Esc
  // cierra; data-panel publicado al canvas (gate lo consume) ---
  {
    const { raf, winListeners, calls, body, attrs } = await runMain({ search: '' });
    const hudText = (field) => {
      const walk = (el) => {
        if (el.attrs && el.attrs['data-hud-field'] === field) return el.textContent;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    const panelRoot = body.children.find((c) => c.attrs && c.attrs['id'] === 'control-panel');
    assert.ok(panelRoot !== undefined, 'panel montado en body');
    assert.equal(attrs['data-panel'], '0', 'cerrado al arrancar');
    for (let t = 0; t <= 16; t += 16) raf[0](t); // arranque (start aún en cámara libre)
    winListeners.keydown[0]({ code: 'KeyC' }); // modo ship: la sim avanza de verdad
    winListeners.keyup[0]({ code: 'KeyC' });
    for (let t = 32; t <= 128; t += 16) raf[0](t);
    const tRun = hudText('t_mission');
    assert.ok(tRun !== null && !tRun.endsWith('—'), 'HUD activo tras el arranque');
    const draws0 = calls.filter((c) => c[0] === 'drawArrays').length;
    // F1 abre: el frame siguiente consume el flanco => overlay + congelación.
    winListeners.keydown[0]({ code: 'F1' });
    raf[0](144);
    assert.equal(attrs['data-panel'], '1', 'F1 abre el panel');
    assert.equal(panelRoot.style.display, 'block', 'overlay visible');
    const tOpen = hudText('t_mission');
    const drawsOpen = calls.filter((c) => c[0] === 'drawArrays').length;
    // Abierto: ni ticks ni render; tecla sostenida no acumula empuje fantasma.
    winListeners.keydown[0]({ code: 'KeyW' });
    for (let t = 160; t <= 288; t += 16) raf[0](t);
    assert.equal(hudText('t_mission'), tOpen, 'panel abierto: t_mission congelada');
    assert.equal(calls.filter((c) => c[0] === 'drawArrays').length, drawsOpen,
      'panel abierto: no hay render');
    assert.equal(attrs['data-panel'], '1', 'sigue abierto');
    // Esc cierra (listener único de keydown: panel + keyPress).
    winListeners.keydown[0]({ code: 'Escape' });
    raf[0](304);
    assert.equal(attrs['data-panel'], '0', 'Esc cierra el panel');
    assert.equal(panelRoot.style.display, 'none', 'overlay oculto');
    // Reanuda: la sim avanza de nuevo (W quedó limpiado al cerrar).
    for (let t = 320; t <= 448; t += 16) raf[0](t);
    assert.notEqual(hudText('t_mission'), tOpen, 'cerrado: t_mission avanza de nuevo');
  }

  // --- T22.5: editor en vivo — reasignar panelToggle de F1 a KeyJ desde el
  // panel (fila reflejada); F1 deja de conmutar y KeyJ abre el panel ---
  {
    const { raf, winListeners, body, attrs } = await runMain({ search: '' });
    const findRow = (id) => {
      const walk = (el) => {
        if (el.attrs && el.attrs['data-panel-row'] === id) return el;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    winListeners.keydown[0]({ code: 'F1' });
    raf[0](32);
    assert.equal(attrs['data-panel'], '1', 'panel abierto con F1');
    // Click en la fila del panel => captura; KeyJ reasigna (swap en main.js).
    findRow('panel').listeners.click[0]();
    winListeners.keydown[0]({ code: 'KeyJ' });
    assert.match(findRow('panel').textContent, /: J$/, 'fila refleja KeyJ');
    // Esc cierra; F1 ya no conmuta (dejó de portar panelToggle).
    winListeners.keydown[0]({ code: 'Escape' });
    raf[0](48);
    assert.equal(attrs['data-panel'], '0', 'Esc cierra');
    winListeners.keydown[0]({ code: 'F1' });
    raf[0](64);
    assert.equal(attrs['data-panel'], '0', 'F1 ya no conmuta');
    // KeyJ (nuevo binding) abre el panel; Esc cierra de nuevo.
    winListeners.keydown[0]({ code: 'KeyJ' });
    raf[0](80);
    assert.equal(attrs['data-panel'], '1', 'KeyJ reasignado abre el panel');
    winListeners.keydown[0]({ code: 'Escape' });
    raf[0](96);
    assert.equal(attrs['data-panel'], '0', 'Esc cierra de nuevo');
  }

  // --- T22.6b: parámetros en vivo — &panel=1 abre al arranque; el panel aplica
  // spin/modelo/masa/calidad (data-* + persistencia best-effort + FBO 2×) ---
  {
    const { raf, attrs, calls, store, body } = await runMain({ search: '&panel=1' });
    assert.equal(attrs['data-panel'], '1', '&panel=1 abre el overlay al arranque');
    assert.equal(attrs['data-spin'], '0');
    assert.equal(attrs['data-bh-model'], 'schwarzschild', 'a*=0 => Schwarzschild');
    const findBtn = (attr, value) => {
      const walk = (el) => {
        if (el.attrs && el.attrs[attr] === value) return el;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    const findParam = (id, value) => {
      const walk = (el) => {
        if (el.attrs && el.attrs['data-panel-param'] === id && el.attrs['data-panel-value'] === value) return el;
        for (const c of el.children) {
          const r = walk(c);
          if (r !== null) return r;
        }
        return null;
      };
      return walk(body);
    };
    // Spin 0.9 desde el panel: data-spin/data-bh-model en vivo + persistencia.
    findBtn('data-panel-spin-preset', '0.9').listeners.click[0]();
    assert.equal(attrs['data-spin'], '0.9', 'spin aplicado en vivo');
    assert.equal(attrs['data-bh-model'], 'kerr', 'modelo efectivo derivado de a*');
    const raw = store.get('alone.settings.v1');
    assert.equal(typeof raw, 'string', 'settings persistidos (best-effort)');
    assert.equal(JSON.parse(raw).spin, 0.9);
    // Modelo Schwarzschild desde el panel: spin forzado a 0 (invariante cruzado).
    findParam('bhModel', 'schwarzschild').listeners.click[0]();
    assert.equal(attrs['data-spin'], '0', 'schwarzschild fuerza spin 0');
    assert.equal(attrs['data-bh-model'], 'schwarzschild');
    // Masa: preset Sgr A* sincroniza el selector del HUD + persiste mSolar.
    findBtn('data-panel-mass', 'sgra').listeners.click[0]();
    assert.match(findBtn('data-hud-mass', 'selector').textContent, /Sgr A\*/);
    assert.equal(JSON.parse(store.get('alone.settings.v1')).massSun, 4.3e6);
    // Calidad alta: target de escena a 2× (canvas 1280×720 => target 2560×1440).
    findBtn('data-panel-quality', 'alta').listeners.click[0]();
    assert.ok(
      calls.some((c) => c[0] === 'createTexture' && c[1] === 'scene-target' && c[2] === 2560 && c[3] === 1440),
      'target de escena re-dimensionado a SSAA 2',
    );
    assert.equal(JSON.parse(store.get('alone.settings.v1')).quality, 'alta');
  }

  // --- T22.6b: run default (sin &panel) — panel cerrado, sin persistencia ---
  {
    const { raf, attrs, store } = await runMain({ search: '' });
    assert.equal(attrs['data-panel'], '0', 'panel cerrado por defecto');
    assert.equal(attrs['data-bh-model'], 'schwarzschild');
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    assert.equal(store.size, 0, 'sin interacción => nada persistido');
  }

  // --- final-review: settings persistidos al arrancar — toggles iniciales y
  // masa de display se aplican al HUD/canvas sin abrir el panel; L/G/O persisten ---
  {
    const store = new Map();
    store.set('alone.settings.v1', JSON.stringify({
      version: 1, bhModel: 'kerr', spin: 0.5, massSun: 4.3e6, quality: 'media',
      toggles: { lens: false, grav: false, overlays: true },
    }));
    const { attrs, raf, winListeners, body } = await runMain({ search: '', store });
    assert.equal(attrs['data-spin'], '0.5', 'spin persistido aplicado al arrancar');
    assert.equal(attrs['data-bh-model'], 'kerr', 'modelo persistido derivado de a*');
    assert.equal(attrs['data-lens'], '0', 'toggle lens persistido aplicado');
    assert.equal(attrs['data-grav'], '0', 'toggle grav persistido aplicado');
    assert.equal(attrs['data-overlay'], '1', 'toggle overlays persistido aplicado');
    const findMass = (root) => {
      if (root.attrs && root.attrs['data-hud-mass'] === 'selector') return root;
      for (const c of root.children) {
        const r = findMass(c);
        if (r !== null) return r;
      }
      return null;
    };
    assert.match(findMass(body).textContent, /Sgr A\*/, 'preset de masa persistido sincronizado al HUD');
    for (let t = 0; t <= 16; t += 16) raf[0](t);
    winListeners.keydown[0]({ code: 'KeyL' });
    raf[0](32);
    assert.equal(attrs['data-lens'], '1', 'L conmuta y persiste el toggle');
    assert.deepEqual(JSON.parse(store.get('alone.settings.v1')).toggles,
      { lens: true, grav: false, overlays: true }, 'settings.toggles escrito al conmutar');
  }

  // --- T22.1b (U1): reloj visual del disco — cámara libre (default) sin ticks:
  // uTime avanza con reloj de pared acotado (el disco rota al arrancar); pausa
  // lo congela. Regresión: simTime congelado en free NO debe congelar uTime.
  {
    const { calls, raf, winListeners } = await runMain({ search: '' });
    const uTimes = () => calls.filter((c) => c[0] === 'uniform1f' && c[1] === 'uTime').map((c) => c[2]);
    raf[0](16); // frame 1: wall 16 ms => reloj = 0.016 s (además tick de arranque)
    let t = uTimes();
    assert.ok(Math.abs(t[t.length - 1] - 0.016) < 1e-6, 'frame 1: uTime = wall del frame');
    raf[0](1016); // +1 s de pared => clampeado a MAX_TICKS_PER_FRAME·DT_SIM = 8/120
    const t2 = uTimes().pop();
    assert.ok(t2 > 0.016, 'free camera: uTime progresa sin simTime (U1)');
    assert.ok(Math.abs(t2 - (0.016 + 8 / 120)) < 1e-6, 'tope por frame MAX_TICKS_PER_FRAME·DT_SIM');
    // Pausa (KeyP; fase flying ya alcanzada en el frame 1): reloj congelado.
    winListeners.keydown[0]({ code: 'KeyP' });
    raf[0](1032);
    const t3 = uTimes().pop();
    raf[0](1048);
    assert.equal(uTimes().pop(), t3, 'pausa congela el reloj visual');
    assert.ok(Math.abs(t3 - t2) < 1e-6, 'el frame pausado conserva el reloj');
  }

  // --- T22.1b: sonda &probe=30 — uTime = simTime = 30/120 (gate bit-idéntico:
  // el path de sonda fija el reloj a simTime, determinismo por ticks).
  {
    const { calls } = await runMain({ search: '&probe=30' });
    const t = calls.filter((c) => c[0] === 'uniform1f' && c[1] === 'uTime').map((c) => c[2]);
    assert.ok(Math.abs(t[t.length - 1] - 30 / 120) < 1e-6, 'sonda: uTime = simTime');
  }

  // --- T22.1b: regresión real (Brave headless) — el primer timestamp rAF puede
  // ser ANTERIOR al performance.now() de evaluación (vsync de Chromium) => elapsed
  // negativo; sin clampeo, visualTime < 0 revienta la validación de drawFrame.
  {
    const { raf, calls, errors } = await runMain({ search: '', perfNow: 100 });
    raf[0](16); // now=16 < perfNow=100 => elapsed negativo => clampeado a 0
    assert.deepEqual(errors, [], 'sin errores de consola');
    const t = calls.filter((c) => c[0] === 'uniform1f' && c[1] === 'uTime').map((c) => c[2]);
    assert.ok(Math.abs(t[t.length - 1]) < 1e-9, 'elapsed negativo => reloj 0 (nunca negativo)');
  }
}