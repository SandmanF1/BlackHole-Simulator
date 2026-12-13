// Oráculo determinista (esqueleto T0.3; casos reales desde T1.10).
// Contrato: doble replay con la misma semilla -> canonicalState idéntico (string + sha256);
// semillas distintas divergen. Invariantes y fronteras se añaden por tarea.
// Exit 0 solo si todo pasa. Nunca relajar este archivo sin aprobación explícita.
import { createHash } from 'node:crypto';

// Serialización canónica: claves ordenadas, números exactos, -0 -> 0, NaN/Infinity abortan.
export function canonicalize(value, path = '$') {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (Number.isNaN(value)) throw new Error(`NaN en ${path}`);
    if (!Number.isFinite(value)) throw new Error(`Infinity en ${path}`);
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) return `[${value.map((v, i) => canonicalize(v, `${path}[${i}]`)).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k], `${path}.${k}`)}`).join(',')}}`;
  }
  throw new Error(`tipo no serializable (${typeof value}) en ${path}`);
}

export function canonicalHash(str) {
  return createHash('sha256').update(str).digest('hex');
}

// Estructura de doble replay: run(seed, ticks) debe devolver un estado serializable puro.
// run es inyectable (tests/oráculo la recibe por parámetro); sin run no hay casos.
export function doubleReplay(run, seed, ticks) {
  const a = canonicalize(run(seed, ticks));
  const b = canonicalize(run(seed, ticks));
  if (a !== b) throw new Error(`doble replay divergió (seed=${seed}, ticks=${ticks})`);
  return { canonical: a, hash: canonicalHash(a) };
}

// Casos del oráculo (se llenan por tarea; T1.10: geodésicas + vuelo).
const CASES = [];

let failed = 0;
for (const c of CASES) {
  try {
    c.run();
    console.log(`ok   oracle/${c.id}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL oracle/${c.id}: ${(err && err.message) || err}`);
  }
}
console.log(`oracle: ${CASES.length} casos, ${failed} fallos (esqueleto T0.3; casos desde T1.10)`);
process.exit(failed === 0 ? 0 : 1);
