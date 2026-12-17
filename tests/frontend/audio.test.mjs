// Tests T5.4a: audio procedural WebAudio (src/audio.js, capa de plataforma con
// guard + stub de AudioContext). CA: (1) guard completo — factory ausente/nula/
// invalida -> no-op permanente sin lanzar (módulo no rompe Node); (2) con stub
// ctx el drone se construye UNA sola vez (ensureStarted idempotente);
// (3) gain del drone sigue la marea: target = clamp(tidal·AUDIO_DRONE_GAIN, 0,1),
// monótono, 0 en pausa/mute; (4) beep 1x por cruce al alza del umbral de marea
// con re-arreglo al bajar; (5) DTO fail-fast (tidal no finito lanza);
// (6) desacoplamiento: audio.js no importa sim/state (lint de imports);
// (7) integración: DTO real de telemetry(createSim) alimenta update sin error.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAudio } from '../../src/frontend/audio.js';
import { AUDIO_DRONE_GAIN, AUDIO_WARN_TIDAL, DEFAULT_SEED, ORBIT_PRESETS } from '../../src/physics/config.js';
import { createSim, stepSim, telemetry } from '../../src/physics/sim.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

// Stub de AudioContext mínimo homólogo al contrato que consume audio.js:
// registra osciladores y gains con sus llamadas para asserts de contrato.
function makeStubCtx() {
  const ctx = {
    currentTime: 0,
    destination: { connect() {}, disconnect() {} },
    oscillators: [],
    gains: [],
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: { value: 0 },
        connect() {},
        start() { this.started = true; },
        stop() { this.stopped = true; },
        onended: null,
      };
      ctx.oscillators.push(osc);
      return osc;
    },
    createGain() {
      const g = {
        gain: {
          value: 0,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          setTargetAtTime(v) { g.gain.lastTarget = v; },
        },
        connect() {},
        disconnect() {},
      };
      ctx.gains.push(g);
      return g;
    },
    createBiquadFilter() {
      return { type: '', frequency: { value: 0 }, connect() {} };
    },
  };
  return ctx;
}

test('audio: guard completo — factory ausente/nula/invalida es no-op permanente', () => {
  // Factory no-función: no-op (el módulo no rompe Node ni lanza).
  for (const bad of [undefined, null, 42, 'x', {}]) {
    const a = createAudio(bad);
    assert.doesNotThrow(() => {
      a.ensureStarted();
      a.update({ tidal: 0.5 }, {});
      a.update({ tidal: 0.5 }, { paused: true, muted: true });
    }, `factory ${String(bad)} debe ser no-op`);
  }
  // Factory que devuelve null o un objeto inválido: no-op para siempre.
  for (const factory of [() => null, () => ({}), () => 7]) {
    const a = createAudio(factory);
    a.ensureStarted();
    a.ensureStarted();
    assert.doesNotThrow(() => a.update({ tidal: AUDIO_WARN_TIDAL * 2 }, {}));
  }
});

test('audio: drone construido una sola vez (ensureStarted idempotente)', () => {
  const ctx = makeStubCtx();
  let factoryCalls = 0;
  const a = createAudio(() => { factoryCalls += 1; return ctx; });
  a.ensureStarted();
  a.ensureStarted();
  a.ensureStarted();
  assert.equal(factoryCalls, 1, 'la factory se invoca una sola vez');
  assert.equal(ctx.oscillators.length, 1, 'un solo oscilador (el drone)');
  assert.equal(ctx.oscillators[0].type, 'sawtooth');
  assert.equal(ctx.oscillators[0].started, true, 'el drone arranca al iniciar');
  assert.equal(ctx.gains.length, 1, 'un solo gain (el del drone)');
});

test('audio: gain del drone sigue la marea — clamp [0,1] y monotonía', () => {
  const ctx = makeStubCtx();
  const a = createAudio(() => ctx);
  a.ensureStarted();
  const droneGain = ctx.gains[0];
  const tidalSamples = [0, 0.001, 0.002, 0.004, 0.005, 0.01, 0.1, 1, 5];
  let prev = -1;
  for (const tidal of tidalSamples) {
    a.update({ tidal }, {});
    const expected = Math.min(1, Math.max(0, tidal * AUDIO_DRONE_GAIN));
    assert.equal(droneGain.gain.lastTarget, expected, `target para tidal ${tidal}`);
    assert.ok(droneGain.gain.lastTarget >= prev, 'monótono no decreciente');
    prev = droneGain.gain.lastTarget;
  }
  assert.equal(prev, 1, 'clamp a 1 con marea grande');
  // Pausa y mute silencian (target 0) sin tocar el re-arreglo del beep.
  a.update({ tidal: 0.01 }, { paused: true });
  assert.equal(droneGain.gain.lastTarget, 0, 'pausa silencia');
  a.update({ tidal: 0.01 }, { muted: true });
  assert.equal(droneGain.gain.lastTarget, 0, 'mute silencia');
  a.update({ tidal: 0.01 });
  assert.equal(droneGain.gain.lastTarget, Math.min(1, 0.01 * AUDIO_DRONE_GAIN), 'sin flags vuelve a seguir la marea');
});

test('audio: beep 1x por cruce al alza del umbral + re-arreglo al bajar', () => {
  const ctx = makeStubCtx();
  const a = createAudio(() => ctx);
  a.ensureStarted();
  const beeps = () => ctx.oscillators.filter((o) => o.type === 'square').length;
  assert.equal(beeps(), 0, 'sin beep en vuelo tranquilo');
  // Cruce al alza: 1 beep.
  a.update({ tidal: AUDIO_WARN_TIDAL * 1.2 }, {});
  assert.equal(beeps(), 1, 'beep en el cruce al alza');
  // Mientras siga arriba: sin beeps extra (no repitisca).
  a.update({ tidal: AUDIO_WARN_TIDAL * 2 }, {});
  assert.equal(beeps(), 1, 'sin beeps repetidos por encima del umbral');
  // Bajo del umbral: re-arreglo.
  a.update({ tidal: AUDIO_WARN_TIDAL * 0.1 }, {});
  assert.equal(beeps(), 1, 'bajar no dispara beep');
  // Nuevo cruce al alza: segundo beep.
  a.update({ tidal: AUDIO_WARN_TIDAL * 1.5 }, {});
  assert.equal(beeps(), 2, 're-arreglo permite un segundo beep');
  // Pausa/mute por encima del umbral: sin beep.
  a.update({ tidal: AUDIO_WARN_TIDAL * 0.1 }, {});
  a.update({ tidal: AUDIO_WARN_TIDAL * 3 }, { muted: true });
  a.update({ tidal: AUDIO_WARN_TIDAL * 3 }, { paused: true });
  assert.equal(beeps(), 2, 'pause/mute suprimen el beep');
  // Sin ensureStarted: update válido pero guard activo (sin nodos, sin lanzar).
  const ctx2 = makeStubCtx();
  const a2 = createAudio(() => ctx2);
  a2.update({ tidal: AUDIO_WARN_TIDAL * 2 }, {});
  assert.equal(ctx2.oscillators.length, 0, 'guard: sin nodos antes de ensureStarted');
});

test('audio: DTO fail-fast — tidal no finito lanza', () => {
  const a = createAudio(() => makeStubCtx());
  for (const bad of [null, undefined, {}, { tidal: Number.NaN }, { tidal: Number.POSITIVE_INFINITY }, { tidal: 'x' }]) {
    assert.throws(() => a.update(bad, {}), /finito/, `DTO inválido: ${String(bad && bad.tidal)}`);
  }
});

test('audio: desacoplamiento — no importa sim/state (A1)', () => {
  const src = readFileSync(join(srcDir, 'frontend', 'audio.js'), 'utf8');
  const imports = src.match(/^import[\s\S]*?from '\.\/[^']+';/gm) || [];
  for (const line of imports) {
    assert.ok(!/sim\.js|state\.js|ship\.js/.test(line), `audio.js importa núcleo puro: ${line}`);
  }
  // Sin tokens de capa DOM (el contexto llega inyectado por factory).
  for (const token of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
    assert.ok(!src.includes(token), `audio.js contiene el token prohibido: ${token}`);
  }
});

test('audio: integración — DTO real de telemetry alimenta update sin error', () => {
  let s = createSim(DEFAULT_SEED, ORBIT_PRESETS[0].opts);
  s = stepSim(s, { phaseCommand: 'start' });
  s = stepSim(s, {});
  const ctx = makeStubCtx();
  const a = createAudio(() => ctx);
  a.ensureStarted();
  const t = telemetry(s);
  assert.doesNotThrow(() => a.update(t, {}), 'contrato telemetry <-> audio');
  const droneGain = ctx.gains[0];
  const expected = Math.min(1, Math.max(0, t.tidal * AUDIO_DRONE_GAIN));
  assert.equal(droneGain.gain.lastTarget, expected, 'gain refleja la marea real del DTO');
});