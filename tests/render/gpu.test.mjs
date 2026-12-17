// Tests W2.1: src/render/gpu.js — primitivas WebGPU con stubs grabadores.
// Contrato: layout uniform WGSL determinista (offsets/alineación/tamaño),
// set() fail-fast y pack correcto (incluye mat3 columnas con stride 16),
// contexto WebGPU fail-fast/success, compilación WGSL con diagnóstico,
// render target y readback con bytesPerRow alineado a 256.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as gpu from '../../src/render/gpu.js';
import { uniformLayout } from '../../src/render/uniforms.js';
import { SCENE_UNIFORMS } from '../../src/render/render.js';

function makeStubGPU({ compileErrors = [], adapter = true } = {}) {
  const calls = [];
  let nextId = 1;
  const obj = (kind) => ({ id: nextId++, kind });
  const queue = {
    writeBuffer: (...args) => { calls.push(['writeBuffer', ...args]); },
    submit: (cmds) => { calls.push(['submit', cmds.length]); },
  };
  const device = {
    createShaderModule: (desc) => {
      calls.push(['createShaderModule', desc.label, desc.code.length]);
      return { ...obj('module'), getCompilationInfo: async () => ({ messages: compileErrors }) };
    },
    createRenderPipeline: (desc) => {
      calls.push(['createRenderPipeline', desc.label, desc.fragment.targets[0].format]);
      return { ...obj('pipeline'), getBindGroupLayout: () => obj('layout') };
    },
    createBuffer: (desc) => {
      calls.push(['createBuffer', desc.size, desc.usage]);
      return { ...obj('buffer'), mapAsync: async () => {}, getMappedRange: () => new ArrayBuffer(desc.size), unmap: () => {}, destroy: () => {} };
    },
    createBindGroup: (desc) => {
      calls.push(['createBindGroup', desc.entries.length]);
      return obj('bindgroup');
    },
    createTexture: (desc) => {
      calls.push(['createTexture', desc.size.width, desc.size.height, desc.format]);
      return { ...obj('texture'), createView: () => obj('view'), destroy: () => {} };
    },
    createSampler: (desc) => {
      calls.push(['createSampler', desc.magFilter]);
      return obj('sampler');
    },
    createCommandEncoder: (desc) => {
      calls.push(['createCommandEncoder', desc.label]);
      return {
        copyTextureToBuffer: (...args) => { calls.push(['copyTextureToBuffer']); },
        finish: () => obj('command'),
      };
    },
    queue,
  };
  const g = { device, format: 'bgra8unorm', adapter: null, context: null, canvas: null };
  return { gpu: g, calls, device };
}

test('gpu: uniformLayout — orden, offsets WGSL y tamaño del struct de escena', () => {
  const layout = uniformLayout(SCENE_UNIFORMS);
  // uCamPos @0, uCamBasis @16 (3 columnas×16=48), uM @64, ... total 160.
  assert.equal(layout.fields.uCamPos.offset, 0);
  assert.equal(layout.fields.uCamBasis.offset, 16);
  assert.equal(layout.fields.uM.offset, 64);
  assert.equal(layout.fields.uSteps.offset, 80);
  assert.equal(layout.fields.uResolution.offset, 88);
  assert.equal(layout.fields.uSpin.offset, 152);
  assert.equal(layout.size, 160);
  const decl = layout.struct('SceneUniforms');
  assert.match(decl, /struct SceneUniforms \{/);
  assert.match(decl, /uCamBasis: mat3x3<f32>,/);
  assert.match(decl, /uSteps: i32,/);
  assert.throws(() => uniformLayout({ x: 'wat' }), /tipo desconocido/);
  assert.throws(() => uniformLayout(null), /spec/);
});

test('gpu: uniformPipeline — pack mat3/vec3/vec2/i32/f32 y flush writeBuffer', () => {
  const spec = { a: 'f1', b: 'i1', v: 'v2', p: 'v3', m: 'm3' };
  const { gpu: g, device, calls } = makeStubGPU();
  const program = { pipeline: { getBindGroupLayout: () => ({}) } };
  const pipe = gpu.uniformPipeline(g, program, spec);
  pipe.set('a', 1.5);
  pipe.set('b', 7);
  pipe.set('v', [2, 3]);
  pipe.set('p', [4, 5, 6]);
  pipe.set('m', [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  pipe.use();
  pipe.flush();
  const raw = pipe.raw;
  assert.equal(raw[0], 1.5);
  const u32 = new Int32Array(pipe.rawBytes());
  assert.equal(u32[1], 7, 'i1 se escribe como bit pattern int32 en offset 4');
  assert.deepEqual(Array.from(raw.slice(2)), [
    2, 3, 4, 5, 6, 0,
    1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0,
  ]);
  const wb = calls.find((c) => c[0] === 'writeBuffer');
  assert.ok(wb, 'writeBuffer emitido');
  assert.equal(wb[1], pipe.buffer);
  assert.equal(wb[2], 0);
  assert.equal(wb[5], pipe.layout.size);
  assert.equal(device.queue !== undefined, true);
  pipe.flush();
  assert.equal(calls.filter((c) => c[0] === 'writeBuffer').length, 1, 'flush idempotente sin cambios');

  assert.throws(() => pipe.set('nope', 1), /no declarado/);
  assert.throws(() => pipe.set('a', Number.NaN), /f1/);
  assert.throws(() => pipe.set('a', Infinity), /f1/);
  assert.throws(() => pipe.set('b', 1.5), /i1/);
  assert.throws(() => pipe.set('v', [1]), /componentes/);
  assert.throws(() => pipe.set('p', [1, NaN, 2]), /componente 1 no finito/);
  assert.throws(() => gpu.uniformPipeline(g, null, spec), /programa inválido/);
});

test('gpu: createShaderModule — error WGSL con línea/columna; vacío fail-fast', async () => {
  const { device } = makeStubGPU({ compileErrors: [{ type: 'error', lineNum: 3, linePos: 7, message: 'no matching' }] });
  await assert.rejects(() => gpu.createShaderModule(device, 'fn fs() {}', 'escena'), /compilación WGSL fallida en 'escena' — 3:7 no matching/);
  await assert.rejects(() => gpu.createShaderModule(device, '', 'vacío'), /código WGSL vacío/);
  await assert.rejects(() => gpu.createShaderModule(null, 'fn fs() {}'), /device/);
  const { device: ok } = makeStubGPU();
  const mod = await gpu.createShaderModule(ok, 'fn fs() {}', 'ok');
  assert.ok(mod);
});

test('gpu: createRenderProgram y createBindGroup', async () => {
  const { gpu: g, calls } = makeStubGPU();
  const prog = await gpu.createRenderProgram(g, 'fn vs(){} fn fs(){}', { label: 'escena', format: 'rgba16float' });
  assert.equal(prog.label, 'escena');
  assert.ok(prog.pipeline);
  assert.ok(calls.some((c) => c[0] === 'createRenderPipeline' && c[1] === 'escena' && c[2] === 'rgba16float'));
  const bg = gpu.createBindGroup(g, prog, [{ binding: 0, resource: { buffer: {} } }]);
  assert.ok(bg);
  assert.throws(() => gpu.createBindGroup(g, prog, []), /entries/);
  await assert.rejects(() => gpu.createRenderProgram(g, ''), /código WGSL vacío/);
});

test('gpu: createGPUContext — fail-fast y éxito con adapter/device/context', async () => {
  await assert.rejects(() => gpu.createGPUContext(null), /canvas/);
  await assert.rejects(() => gpu.createGPUContext({}), /getContext/);
  const prevNav = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true, writable: true });
    await assert.rejects(() => gpu.createGPUContext({ getContext: () => ({}) }), /WebGPU no disponible/);
    const canvas = { getContext: (type) => { assert.equal(type, 'webgpu'); return { configure: (desc) => { canvas.configured = desc; } }; } };
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        gpu: {
          requestAdapter: async () => ({ requestDevice: async () => ({ queue: {} }) }),
          getPreferredCanvasFormat: () => 'bgra8unorm',
        },
      },
      configurable: true,
      writable: true,
    });
    const ctx = await gpu.createGPUContext(canvas);
    assert.equal(ctx.format, 'bgra8unorm');
    assert.equal(canvas.configured.format, 'bgra8unorm');
    assert.equal(canvas.configured.alphaMode, 'opaque');
    Object.defineProperty(globalThis, 'navigator', { value: { gpu: { requestAdapter: async () => null } }, configurable: true, writable: true });
    await assert.rejects(() => gpu.createGPUContext(canvas), /adaptador WebGPU no disponible/);
  } finally {
    Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true, writable: true });
  }
});

test('gpu: render targets, sampler, render pass y readback con filas alineadas', async () => {
  const { gpu: g, calls } = makeStubGPU();
  const target = gpu.createRenderTarget(g, 100, 50, 'rgba16float');
  assert.deepEqual([target.width, target.height, target.format], [100, 50, 'rgba16float']);
  assert.ok(calls.some((c) => c[0] === 'createTexture' && c[1] === 100 && c[2] === 50 && c[3] === 'rgba16float'));
  assert.throws(() => gpu.createRenderTarget(g, 0, 50), /dimensiones/);
  gpu.destroyRenderTarget(target);
  const sampler = gpu.createLinearSampler(g.device);
  assert.ok(sampler);
  const pass = gpu.beginFullscreenPass({ beginRenderPass: (desc) => desc }, target.view);
  assert.equal(pass.colorAttachments[0].loadOp, 'clear');
  assert.equal(pass.colorAttachments[0].storeOp, 'store');
  // 100 px * 8 B = 800 B -> fila alineada 1024 B.
  const rb = await gpu.readTexture(g, target.texture, 100, 50, 'rgba16float');
  assert.equal(rb.bytesPerRow, 1024);
  assert.equal(rb.data.length, 1024 * 50);
  assert.ok(calls.some((c) => c[0] === 'copyTextureToBuffer'));
  await assert.rejects(() => gpu.readTexture(g, {}, 100, 50, 'rgba32float'), /format no soportado/);
  assert.equal(gpu.halfToFloat(0x3c00), 1);
  assert.equal(gpu.halfToFloat(0x0000), 0);
  assert.equal(gpu.halfToFloat(0x8000), -0);
  assert.ok(Number.isNaN(gpu.halfToFloat(0x7e00)));
  assert.equal(gpu.halfToFloat(0x7c00), Infinity);
});
