// Aserciones compartidas (B4/T6.2c): módulo PURO (A1), contrato único de validación; formato estándar de mensajes.

const UINT32_MAX = 0xFFFFFFFF;

// value es un entero en [0, 2^32−1].
export function assertUint32(value, name) {
  if (!Number.isInteger(value) || value < 0 || value > UINT32_MAX) {
    throw new Error(`${name} debe ser un entero uint32, recibido: ${String(value)}`);
  }
}

// M es finita y > 0 (masa geométrica).
export function assertPositiveM(M) {
  if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
    throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
  }
}

// value es un número finito.
export function assertFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} debe ser un número finito, recibido: ${String(value)}`);
  }
}

// v es un array de 3 números finitos; orden (name, v) = convención mayoritaria (camera/render).
export function assertVec3(name, v) {
  if (!Array.isArray(v) || v.length !== 3) {
    throw new Error(`${name}: se esperaba vec3, recibido: ${String(v)}`);
  }
  for (let i = 0; i < 3; i += 1) {
    if (!(typeof v[i] === 'number' && Number.isFinite(v[i]))) {
      throw new Error(`${name}: componente ${i} no finito: ${String(v[i])}`);
    }
  }
}