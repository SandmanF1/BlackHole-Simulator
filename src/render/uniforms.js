// Layout de uniform buffers WGSL (W2.2): módulo puro sin WebGPU/DOM.
// Tipos con tamaño/alineación del uniform address space WGSL y struct canónico.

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

export const alignUp = (value, align) => Math.ceil(value / align) * align;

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

