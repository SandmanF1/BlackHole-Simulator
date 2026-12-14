// Aserciones compartidas (B4/T6.2c): módulo PURO (A1: sin DOM), contrato único
// de validación de valores para los módulos del proyecto. Los mensajes siguen
// el formato estándar del proyecto (`<name> debe ser ..., recibido: <valor>`).
// Convenciones: aserciones escalares (value, name); la de vectores será
// (name, v) — convención mayoritaria (camera/render), adoptada por gravity.js
// en T6.2c2. Dominios idénticos a las copias locales que sustituye: la
// unificación es de mantenimiento, no de comportamiento.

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