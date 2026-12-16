// Primitivas WebGPU (W2.1): única capa que toca navigator.gpu/canvas context.
// Sin lógica de juego; shaders WGSL llegan como texto. Validación fail-fast de
// dominios y layouts de uniform buffer compatibles con uniform address space WGSL.

const GPU_USAGE = {
  COPY_SRC: 0x01,
  COPY_DST: 0x02,
  TEXTURE_BINDING: 0x04,
  RENDER_ATTACHMENT: 0x10,
  UNIFORM: 0x40,
  MAP_READ: 0x01,
  MAP_WRITE: 0x02,
};
const MAP_READ = 0x01;

function assertObject(value, name) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${name}: se esperaba objeto, recibido: ${String(value)}`);
  }
}

// Tipos de uniform con tamaño/alineación del uniform address space WGSL.
export const UNIFORM_TYPES = Object.freeze({
  f1: Object.freeze({ wgsl: 'f32', size: 4, align: 4 }),
  i1: Object.freeze({ wgsl: 'i32', size: 4, align: 4 }),
  v2: Object.freeze({ wgsl: 'vec2<f32>', size: 8, align: 8 }),
  v3: Object.freeze({ wgsl: 'vec3<f32>', size: 12, align: 16 }),
  v4: Object.freeze({ wgsl: 'vec4<f32>', size: 16, align: 16 }),
  m3: Object.freeze({ wgsl: 'mat3x3<f32>', size: 48, align: 16 }),
  m4: Object.freeze({ wgsl: 'mat4x4<f32>', size: 64, align: 16 }),
});

const alignUp = (value, align) => Math.ceil(value / align) * align;

// Layout determinista de un struct uniform WGSL: offsets, tamaño total (múltiplo
// de la máxima alineación, mínimo 16 por el struct) y declaración WGSL.
export function uniformLayout(spec) {
  assertObject(spec, 'uniformLayout: spec');
  const fields = Object.create(null);
  let offset = 0;
  let maxAlign = 16;
  for (const [name, type] of Object.entries(spec)) {
    if (!Object.hasOwn(UNIFORM_TYPES, type)) {
      throw new Error(`uniformLayout: tipo desconocido '${type}' para '${name}' (esperados: ${Object.keys(UNIFORM_TYPES).join('|')})`);
    }
    const meta = UNIFORM_TYPES[type];
    offset = alignUp(offset, meta.align);
    fields[name] = Object.freeze({ type, offset, size: meta.size, align: meta.align });
    offset += meta.size;
    if (meta.align > maxAlign) maxAlign = meta.align;
  }
  const size = Math.max(16, alignUp(offset, maxAlign));
  return Object.freeze({
    size,
    fields: Object.freeze(fields),
    struct(name) {
      const body = Object.entries(fields)
        .map(([field, meta]) => `  ${field}: ${UNIFORM_TYPES[meta.type].wgsl},`)
        .join('\n');
      return `struct ${name} {\n${body}\n}`;
    },
  });
}

// Contexto WebGPU desde un canvas: adapter -> device -> configure del swapchain.
export async function createGPUContext(canvas) {
  if (canvas === null || typeof canvas !== 'object') {
    throw new Error(`createGPUContext: canvas debe ser un objeto, recibido: ${String(canvas)}`);
  }
  if (typeof canvas.getContext !== 'function') {
    throw new Error('createGPUContext: canvas sin método getContext');
  }
  if (typeof navigator === 'undefined' || navigator.gpu === undefined || navigator.gpu === null) {
    throw new Error('createGPUContext: WebGPU no disponible (navigator.gpu ausente)');
  }
  const adapter = await navigator.gpu.requestAdapter();
  if (adapter === null || adapter === undefined) {
    throw new Error('createGPUContext: adaptador WebGPU no disponible');
  }
  const device = await adapter.requestDevice();
  if (device === null || typeof device !== 'object') {
    throw new Error('createGPUContext: device WebGPU no disponible');
  }
  const context = canvas.getContext('webgpu');
  if (context === null || typeof context !== 'object') {
    throw new Error('createGPUContext: contexto WebGPU no disponible');
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  if (typeof format !== 'string' || format.length === 0) {
    throw new Error(`createGPUContext: formato de canvas inválido: ${String(format)}`);
  }
  context.configure({ device, format, alphaMode: 'opaque' });
  return Object.freeze({ canvas, adapter, device, context, format });
}

// Compila un shader module y falla con el diagnóstico WGSL si hay errores.
export async function createShaderModule(device, code, label = 'shader') {
  assertObject(device, 'createShaderModule: device');
  if (typeof device.createShaderModule !== 'function') {
    throw new Error('createShaderModule: device sin createShaderModule');
  }
  if (typeof code !== 'string' || code.length === 0) {
    throw new Error(`createShaderModule: código WGSL vacío para '${label}'`);
  }
  const module = device.createShaderModule({ label, code });
  if (module === null || typeof module !== 'object') {
    throw new Error(`createShaderModule: módulo WGSL inválido para '${label}'`);
  }
  if (typeof module.getCompilationInfo === 'function') {
    const info = await module.getCompilationInfo();
    const messages = info && Array.isArray(info.messages) ? info.messages : [];
    const errors = messages.filter((m) => m.type === 'error');
    if (errors.length > 0) {
      const log = errors.map((m) => `${m.lineNum}:${m.linePos} ${m.message}`).join(' | ');
      throw new Error(`createShaderModule: compilación WGSL fallida en '${label}' — ${log}`);
    }
  }
  return module;
}

// Pipeline de render full-screen (triangle-list, sin vertex buffer).
export async function createRenderProgram(gpu, code, opts = {}) {
  assertObject(gpu, 'createRenderProgram: gpu');
  assertObject(gpu.device, 'createRenderProgram: gpu.device');
  if (typeof gpu.device.createRenderPipeline !== 'function') {
    throw new Error('createRenderProgram: device sin createRenderPipeline');
  }
  if (opts === null || typeof opts !== 'object' || Array.isArray(opts)) {
    throw new Error('createRenderProgram: opts debe ser un objeto');
  }
  const label = opts.label === undefined ? 'render' : String(opts.label);
  const vertexEntry = opts.vertexEntry === undefined ? 'vs' : opts.vertexEntry;
  const fragmentEntry = opts.fragmentEntry === undefined ? 'fs' : opts.fragmentEntry;
  const format = opts.format === undefined ? 'rgba16float' : opts.format;
  if (typeof vertexEntry !== 'string' || vertexEntry.length === 0) {
    throw new Error(`createRenderProgram: vertexEntry inválido en '${label}'`);
  }
  if (typeof fragmentEntry !== 'string' || fragmentEntry.length === 0) {
    throw new Error(`createRenderProgram: fragmentEntry inválido en '${label}'`);
  }
  if (typeof format !== 'string' || format.length === 0) {
    throw new Error(`createRenderProgram: format inválido en '${label}'`);
  }
  const module = await createShaderModule(gpu.device, code, label);
  const descriptor = {
    label,
    layout: 'auto',
    vertex: { module, entryPoint: vertexEntry },
    fragment: { module, entryPoint: fragmentEntry, targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
  };
  const pipeline = gpu.device.createRenderPipeline(descriptor);
  if (pipeline === null || typeof pipeline !== 'object') {
    throw new Error(`createRenderProgram: pipeline inválido en '${label}'`);
  }
  return Object.freeze({ label, module, pipeline });
}

// Pipeline de uniforms: buffer único con layout WGSL, set() tipado fail-fast
// (NaN/Infinity rechazados) y flush() que sube los datos con queue.writeBuffer.
export function uniformPipeline(gpu, program, spec) {
  assertObject(gpu, 'uniformPipeline: gpu');
  assertObject(gpu.device, 'uniformPipeline: gpu.device');
  if (typeof gpu.device.createBuffer !== 'function') {
    throw new Error('uniformPipeline: device sin createBuffer');
  }
  if (program === null || typeof program !== 'object' || program.pipeline === undefined) {
    throw new Error(`uniformPipeline: programa inválido, recibido: ${String(program)}`);
  }
  const layout = uniformLayout(spec);
  const buffer = gpu.device.createBuffer({
    label: 'uniforms',
    size: layout.size,
    usage: GPU_USAGE.UNIFORM | GPU_USAGE.COPY_DST,
  });
  if (buffer === null || typeof buffer !== 'object') {
    throw new Error('uniformPipeline: buffer de uniforms inválido');
  }
  const data = new ArrayBuffer(layout.size);
  const f32 = new Float32Array(data);
  const i32 = new Int32Array(data);
  const names = Object.freeze(Object.keys(layout.fields));
  let dirty = true;

  function writeField(name, value) {
    const meta = layout.fields[name];
    const byteOffset = meta.offset;
    const index = byteOffset / 4;
    switch (meta.type) {
      case 'f1':
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new Error(`uniform '${name}' (f1): se esperaba número finito, recibido: ${String(value)}`);
        }
        f32[index] = value;
        break;
      case 'i1':
        if (typeof value !== 'number' || !Number.isInteger(value)) {
          throw new Error(`uniform '${name}' (i1): se esperaba entero, recibido: ${String(value)}`);
        }
        i32[index] = value;
        break;
      case 'v2':
      case 'v3':
      case 'v4':
      case 'm3':
      case 'm4': {
        const expected = meta.type === 'v2' ? 2 : meta.type === 'v3' ? 3 : meta.type === 'v4' ? 4 : meta.type === 'm3' ? 9 : 16;
        if (!Array.isArray(value) && !(value instanceof Float32Array)) {
          throw new Error(`uniform '${name}' (${meta.type}): se esperaba array, recibido: ${String(value)}`);
        }
        if (value.length !== expected) {
          throw new Error(`uniform '${name}' (${meta.type}): se esperaban ${expected} componentes, recibidos ${value.length}`);
        }
        for (let i = 0; i < value.length; i += 1) {
          if (!(typeof value[i] === 'number' && Number.isFinite(value[i]))) {
            throw new Error(`uniform '${name}' (${meta.type}): componente ${i} no finito: ${String(value[i])}`);
          }
        }
        if (meta.type === 'm3') {
          // mat3x3<f32>: 3 columnas vec3 con stride 16 bytes (4 floats) en uniform.
          for (let c = 0; c < 3; c += 1) {
            f32[index + c * 4] = value[c * 3];
            f32[index + c * 4 + 1] = value[c * 3 + 1];
            f32[index + c * 4 + 2] = value[c * 3 + 2];
            f32[index + c * 4 + 3] = 0;
          }
        } else {
          for (let i = 0; i < value.length; i += 1) f32[index + i] = value[i];
        }
        break;
      }
      default:
        throw new Error(`uniformPipeline: tipo no soportado '${meta.type}'`);
    }
  }

  function set(name, value) {
    if (!Object.hasOwn(layout.fields, name)) {
      throw new Error(`uniformPipeline: uniform '${name}' no declarado en la spec`);
    }
    writeField(name, value);
    dirty = true;
  }

  function use() { /* WebGPU: el pipeline se liga en el render pass */ }

  function flush() {
    if (!dirty) return;
    if (typeof gpu.device.queue?.writeBuffer !== 'function') {
      throw new Error('uniformPipeline: device.queue sin writeBuffer');
    }
    gpu.device.queue.writeBuffer(buffer, 0, data, 0, layout.size);
    dirty = false;
  }

  function bindGroup(groupIndex = 0, entries = null) {
    const layoutGroup = program.pipeline.getBindGroupLayout(groupIndex);
    const bindings = entries === null
      ? [{ binding: 0, resource: { buffer } }]
      : entries;
    return gpu.device.createBindGroup({
      label: 'uniform-bind-group',
      layout: layoutGroup,
      entries: bindings,
    });
  }

  return Object.freeze({
    names, set, use, flush, bindGroup, buffer, layout,
    get raw() { return f32.slice(); },
    rawBytes() { return data.slice(0); },
  });
}

// Crea un bind group para un pipeline auto-layout.
export function createBindGroup(gpu, program, entries) {
  assertObject(gpu, 'createBindGroup: gpu');
  assertObject(gpu.device, 'createBindGroup: gpu.device');
  if (program === null || typeof program !== 'object' || program.pipeline === undefined) {
    throw new Error('createBindGroup: programa inválido');
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('createBindGroup: entries debe ser un array no vacío');
  }
  const layout = program.pipeline.getBindGroupLayout(0);
  return gpu.device.createBindGroup({ label: 'bind-group', layout, entries });
}

function assertTargetSize(width, height) {
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new Error(`target: dimensiones inválidas (${String(width)}×${String(height)})`);
  }
}

// Render target offscreen (textura + vista); HDR rgba16float por defecto.
export function createRenderTarget(gpu, width, height, format = 'rgba16float') {
  assertObject(gpu, 'createRenderTarget: gpu');
  assertObject(gpu.device, 'createRenderTarget: gpu.device');
  if (typeof gpu.device.createTexture !== 'function') {
    throw new Error('createRenderTarget: device sin createTexture');
  }
  assertTargetSize(width, height);
  if (typeof format !== 'string' || format.length === 0) {
    throw new Error(`createRenderTarget: format inválido: ${String(format)}`);
  }
  const texture = gpu.device.createTexture({
    label: 'render-target',
    size: { width, height, depthOrArrayLayers: 1 },
    format,
    usage: GPU_USAGE.TEXTURE_BINDING | GPU_USAGE.RENDER_ATTACHMENT | GPU_USAGE.COPY_SRC,
  });
  const view = texture.createView();
  return { texture, view, width, height, format };
}

export function destroyRenderTarget(target) {
  if (target && target.texture && typeof target.texture.destroy === 'function') {
    target.texture.destroy();
  }
}

export function createLinearSampler(device) {
  assertObject(device, 'createLinearSampler: device');
  if (typeof device.createSampler !== 'function') {
    throw new Error('createLinearSampler: device sin createSampler');
  }
  return device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  });
}

// Render pass full-screen con clear a negro; devuelve el GPURenderPassEncoder.
export function beginFullscreenPass(encoder, view) {
  assertObject(encoder, 'beginFullscreenPass: encoder');
  if (view === null || typeof view !== 'object') {
    throw new Error('beginFullscreenPass: view de render target inválida');
  }
  return encoder.beginRenderPass({
    colorAttachments: [{
      view,
      clearValue: { r: 0, g: 0, b: 0, a: 0 },
      loadOp: 'clear',
      storeOp: 'store',
    }],
  });
}

// Decodifica half-float IEEE 754 (16 bits) a número JS.
export function halfToFloat(h) {
  const sign = (h & 0x8000) === 0 ? 1 : -1;
  const exp = (h >> 10) & 0x1f;
  const frac = h & 0x03ff;
  if (exp === 0) return sign * (frac / 1024) * 2 ** (-14);
  if (exp === 31) return frac === 0 ? sign * Infinity : Number.NaN;
  return sign * (1 + frac / 1024) * 2 ** (exp - 15);
}

// Readback de una textura a memoria CPU (bytesPerRow alineado a 256).
export async function readTexture(gpu, texture, width, height, format) {
  assertObject(gpu, 'readTexture: gpu');
  assertObject(gpu.device, 'readTexture: gpu.device');
  if (texture === null || typeof texture !== 'object') {
    throw new Error('readTexture: textura inválida');
  }
  assertTargetSize(width, height);
  if (format !== 'rgba16float' && format !== 'rgba8unorm' && format !== 'bgra8unorm') {
    throw new Error(`readTexture: format no soportado '${String(format)}'`);
  }
  const bytesPerTexel = format === 'rgba16float' ? 8 : 4;
  const bytesPerRow = Math.ceil((width * bytesPerTexel) / 256) * 256;
  const size = bytesPerRow * height;
  const buffer = gpu.device.createBuffer({
    label: 'readback',
    size,
    usage: GPU_USAGE.COPY_DST | GPU_USAGE.MAP_READ,
  });
  const encoder = gpu.device.createCommandEncoder({ label: 'readback' });
  encoder.copyTextureToBuffer(
    { texture },
    { buffer, bytesPerRow, rowsPerImage: height },
    { width, height, depthOrArrayLayers: 1 },
  );
  if (typeof gpu.device.queue?.submit !== 'function') {
    throw new Error('readTexture: device.queue sin submit');
  }
  gpu.device.queue.submit([encoder.finish()]);
  if (typeof buffer.mapAsync !== 'function') {
    throw new Error('readTexture: buffer sin mapAsync');
  }
  await buffer.mapAsync(MAP_READ);
  const mapped = new Uint8Array(buffer.getMappedRange());
  const data = mapped.slice();
  buffer.unmap();
  if (typeof buffer.destroy === 'function') buffer.destroy();
  return Object.freeze({ data, bytesPerRow, width, height, format });
}
