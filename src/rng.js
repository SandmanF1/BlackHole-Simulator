// PRNG mulberry32 puro y determinista (regla A3: RNG externo prohibido en lógica).
// Estado uint32 explícito: rngNext(state) -> {value, state}. Sin side effects, sin DOM (A1).

const UINT32_MAX = 0xFFFFFFFF;

function assertUint32(state, name = 'state') {
  if (!Number.isInteger(state) || state < 0 || state > UINT32_MAX) {
    throw new Error(`${name} debe ser un entero uint32, recibido: ${String(state)}`);
  }
}

// Un paso de mulberry32. Equivalente funcional del generador closure estándar.
export function rngNext(state) {
  assertUint32(state);
  let a = (state | 0) + 0x6d2b79f5 | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: a >>> 0 };
}

// Float en [0, 1).
export function randFloat(state) {
  return rngNext(state);
}

// Entero en [0, maxExclusive).
export function randInt(state, maxExclusive) {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error(`maxExclusive debe ser entero > 0, recibido: ${String(maxExclusive)}`);
  }
  const { value, state: next } = rngNext(state);
  return { value: Math.floor(value * maxExclusive), state: next };
}

// Elemento arbitrario de un array no vacío.
export function pick(state, arr) {
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error('pick requiere un array no vacío');
  }
  const { value, state: next } = randInt(state, arr.length);
  return { value: arr[value], state: next };
}

// Mezcla final de 32 bits (splitmix32) para derivar streams.
function mix32(z) {
  z = (z + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

// Estado inicial aislado por subsistema: deriva un uint32 de (semilla global, nombre).
// Nombres distintos o semillas distintas producen streams no colisionantes.
export function streamState(seed, name) {
  assertUint32(seed, 'seed');
  if (typeof name !== 'string' || name.length === 0) {
    throw new Error(`name debe ser string no vacío, recibido: ${String(name)}`);
  }
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return mix32((seed ^ h) >>> 0);
}

// Semilla derivada para reinicios (T4.8): un paso mulberry32 sobre el stream
// nombrado de la semilla actual. Determinista (A3): misma (seed, purpose) =>
// misma semilla nueva; seeds distintas => semillas distintas (prácticamente
// seguro). purpose es el nombre del stream (p. ej. 'restart').
export function deriveSeed(seed, purpose) {
  return rngNext(streamState(seed, purpose)).state;
}
