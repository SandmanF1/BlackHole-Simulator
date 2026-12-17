// Tests T1.9: estado dato puro + máquina de estados + serialización canónica.
// CA: transiciones válidas/inválidas (comando inválido = no-op, identidad estricta);
// canonicalState determinista; doble replay mismo seed -> string idéntico.
// Regla del oráculo (AGENTS.md): se compara canonicalState contra un canonicalizador
// genérico de referencia para que un campo nuevo (T2.x) no pueda salir fuera del hash.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as st from '../../src/physics/state.js';
import { DEFAULT_SEED } from '../../src/physics/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
const SHIP = [10, 0, 0, 0, 0.3, 0]; // órbita circular r=10M (v tangencial ~ L/r)

// Canonicalizador genérico de referencia (mismas reglas que tests/oracle.mjs, copia
// local porque oracle.mjs ejecuta process.exit al importarse).
function refCanonical(value, path = '$') {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (Number.isNaN(value)) throw new Error(`NaN en ${path}`);
    if (!Number.isFinite(value)) throw new Error(`Infinity en ${path}`);
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) return `[${value.map((v, i) => refCanonical(v, `${path}[${i}]`)).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${refCanonical(value[k], `${path}.${k}`)}`).join(',')}}`;
  }
  throw new Error(`tipo no serializable (${typeof value}) en ${path}`);
}

export default function () {
  // --- createState: forma, inmutabilidad y derivación de rngState ---
  {
    const s = st.createState(DEFAULT_SEED, SHIP);
    assert.equal(s.phase, 'boot');
    assert.equal(s.tick, 0);
    assert.equal(s.simTime, 0);
    assert.equal(s.seed, DEFAULT_SEED);
    assert.ok(Number.isInteger(s.rngState) && s.rngState >= 0 && s.rngState <= 0xFFFFFFFF, 'rngState uint32');
    assert.deepEqual([...s.ship], SHIP);
    // ship se copia: mutar el array del llamador no toca el estado.
    const mutable = [1, 2, 3, 4, 5, 6];
    const s2 = st.createState(DEFAULT_SEED, mutable);
    mutable[0] = 999;
    assert.equal(s2.ship[0], 1, 'createState copia el vector de nave');
    // Determinismo por semilla y divergencia entre semillas distintas.
    assert.equal(st.createState(DEFAULT_SEED, SHIP).rngState, s.rngState, 'mismo seed -> mismo rngState');
    const other = st.createState((DEFAULT_SEED + 1) >>> 0, SHIP);
    assert.notEqual(other.rngState, s.rngState, 'semillas distintas -> streams distintos');
    // Fail-fast de entradas.
    for (const bad of ['abc', -1, 1.5, 0x100000000, NaN, null]) {
      assert.throws(() => st.createState(bad, SHIP), /seed/, `seed inválido: ${String(bad)}`);
    }
    for (const badShip of [[1, 2, 3], 'nope', null, [NaN, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, Infinity], [0, 0, 0, 0, 0, 'x']]) {
      assert.throws(() => st.createState(DEFAULT_SEED, badShip), /ship/, `ship inválido: ${String(badShip)}`);
    }
  }

  // --- Máquina de estados: transiciones válidas y no-ops (identidad estricta) ---
  {
    const boot = st.createState(DEFAULT_SEED, SHIP);
    const flying = st.transition(boot, 'start');
    assert.equal(flying.phase, 'flying');
    assert.equal(boot.phase, 'boot', 'la transición no muta el estado original');
    const captured = st.transition(flying, 'capture');
    assert.equal(captured.phase, 'captured');
    assert.equal(captured.seed, boot.seed, 'el resto del estado se conserva');
    // No-ops: comando inaplicable en la fase actual => MISMO objeto (identidad estricta).
    assert.equal(st.transition(flying, 'start'), flying, 'start en flying = no-op');
    assert.equal(st.transition(boot, 'capture'), boot, 'capture en boot = no-op');
    assert.equal(st.transition(captured, 'start'), captured, 'captured es terminal (start)');
    assert.equal(st.transition(captured, 'capture'), captured, 'captured es terminal (capture)');
    // Comandos inexistentes o adversos => no-op (Map.get seguro contra proto-pollution).
    for (const cmd of ['nope', '', 'constructor', '__proto__', 'toString', 42, null, undefined, Symbol('x')]) {
      assert.equal(st.transition(boot, cmd), boot, `comando inválido ${String(cmd)} = no-op`);
    }
    // Estado corrupto aborta (fail-fast en transition y canonicalState).
    const corrupt = { ...boot, phase: 'desintegrada' };
    assert.throws(() => st.transition(corrupt, 'start'), /phase/);
    assert.throws(() => st.canonicalState(corrupt), /phase/);
    assert.throws(() => st.canonicalState(null), /objeto/);
  }

  // --- canonicalState: determinismo, doble replay y divergencia por semilla ---
  {
    const a = st.canonicalState(st.createState(DEFAULT_SEED, SHIP));
    const b = st.canonicalState(st.createState(DEFAULT_SEED, SHIP));
    assert.equal(a, b, 'doble replay mismo seed -> string idéntico');
    const c = st.canonicalState(st.createState((DEFAULT_SEED + 1) >>> 0, SHIP));
    assert.notEqual(a, c, 'semillas distintas divergen');
    // Round-trip JSON exacto (números round-trip shortest) y orden de claves irrelevante.
    assert.deepEqual(JSON.parse(a), st.createState(DEFAULT_SEED, SHIP));
    const reordered = {
      ship: SHIP, phase: 'boot', simTime: 0, tick: 0, rngState: st.createState(DEFAULT_SEED, SHIP).rngState, seed: DEFAULT_SEED,
    };
    assert.equal(st.canonicalState(reordered), a, 'orden de inserción de claves irrelevante');
    // Número no dyádico exacto: 0.1+0.2 sobrevive el round-trip bit a bit.
    const t = { ...st.createState(DEFAULT_SEED, SHIP), simTime: 0.1 + 0.2 };
    assert.equal(JSON.parse(st.canonicalState(t)).simTime, 0.30000000000000004);
    // -0 -> 0: el string nunca contiene "-0".
    const sNeg = { ...st.createState(DEFAULT_SEED, SHIP), ship: [-0, 0, 0, 0, 0, 0] };
    const strNeg = st.canonicalState(sNeg);
    assert.ok(!strNeg.includes('-0'), `-0 debe serializarse como 0: ${strNeg}`);
    // NaN/Infinity abortan.
    assert.throws(() => st.canonicalState({ ...st.createState(DEFAULT_SEED, SHIP), ship: [NaN, 0, 0, 0, 0, 0] }), /NaN/);
    assert.throws(() => st.canonicalState({ ...st.createState(DEFAULT_SEED, SHIP), ship: [0, 0, 0, 0, 0, Infinity] }), /Infinity/);
    assert.throws(() => st.canonicalState({ ...st.createState(DEFAULT_SEED, SHIP), simTime: Infinity }), /Infinity/);
  }

  // --- Comparación contra el canonicalizador genérico (campos nuevos de T2.x) ---
  {
    const base = st.createState(DEFAULT_SEED, SHIP);
    const stages = [base, st.transition(base, 'start'), st.transition(st.transition(base, 'start'), 'capture')];
    for (const s of stages) {
      assert.equal(st.canonicalState(s), refCanonical(s), `canonicalState == genérico en fase ${s.phase}`);
    }
    // Estado con campos extra (fuel, eventos): el serializador generaliza, no los omite.
    const extended = Object.freeze({ ...base, fuel: 500, events: Object.freeze([]), alive: true });
    assert.equal(st.canonicalState(extended), refCanonical(extended), 'campos extra serializados');
    assert.ok(st.canonicalState(extended).includes('"fuel":500'), 'campo fuel presente en el canónico');
  }

  // --- Lint A1: sin identificadores DOM/WebGL en state.js ---
  {
    const text = readFileSync(join(srcDir, 'physics', 'state.js'), 'utf8');
    for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!text.includes(tok), `state.js contiene token DOM prohibido: ${tok}`);
    }
  }

  // --- B1/T6.2a: el predicado de fase conocida es la fuente única de verdad ---
  {
    assert.equal(typeof st.isKnownPhase, 'function', 'state.js exporta isKnownPhase');
    for (const p of [st.PHASE_BOOT, st.PHASE_FLYING, st.PHASE_CAPTURED]) {
      assert.equal(st.isKnownPhase(p), true, `${String(p)} es conocida`);
    }
    for (const p of ['', 'BOOT', 'Boot', 'start', 'flying ', null, undefined, 42, {}, []]) {
      assert.equal(st.isKnownPhase(p), false, `${String(p)} es desconocida`);
    }
  }
}