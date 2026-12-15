// T3.6 — src/render.js: composición de escena por frame.
// Contrato: los uniforms despachados coinciden con el snapshot/la vista
// (camPos = posición de la nave en modo 'ship'), el orden es exacto
// (use → 23 uniforms), el budget de steps se clampea al bound compile-time,
// y el render NO muta el sim (el snapshot sale idéntico byte a byte).
// Pipeline real de gl.js sobre stub grabador de llamadas (homólogo a
// tests/gl.test.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as render from '../src/render.js';
import * as gl from '../src/gl.js';
import { createSim } from '../src/sim.js';
import { simSnapshot } from '../src/sim.js';
import {
  M, RS, RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_DT, RENDER_ESCAPE_R,
  RENDER_DPR_CAP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, BEAMING_STRENGTH,
  STAR_BG_DENSITY, STAR_BG_GAIN, STAR_BG_DEPTH, NEBULA_STRENGTH,
  RING_GAIN, RING_WIDTH_M, PHOTON_SPHERE,
  CAM_POS,
} from '../src/config.js';

// Stub grabador de llamadas GL (mínimo para uniformPipeline).
const makeRecordingGL = () => {
  const calls = [];
  const stub = {
    getUniformLocation: (_prog, name) => ({ name }),
    useProgram: () => { calls.push(['useProgram']); },
    uniform1f: (loc, v) => { calls.push(['uniform1f', loc.name, v]); },
    uniform1i: (loc, v) => { calls.push(['uniform1i', loc.name, v]); },
    uniform2fv: (loc, v) => { calls.push(['uniform2fv', loc.name, Array.from(v)]); },
    uniform3fv: (loc, v) => { calls.push(['uniform3fv', loc.name, Array.from(v)]); },
    uniformMatrix3fv: (loc, _t, v) => { calls.push(['uniformMatrix3fv', loc.name, Array.from(v)]); },
  };
  return { stub, calls };
};

// Pipeline stub que solo registra set()/use() (orden sin GL).
const makeRecordingPipeline = () => {
  const calls = [];
  const pipeline = {
    use: () => { calls.push(['use']); },
    set: (name, value) => {
      calls.push(['set', name, Array.isArray(value) ? Array.from(value) : value]);
    },
  };
  return { pipeline, calls };
};

// Base esperada para CAM_POS = [8, 0, 6] (triángulo 6-8-10, r_obs = 10):
// fwd = normalize(-camPos) = [-0.8, 0, -0.6]; right = normalize(fwd × z) = [0, 1, 0];
// up = right × fwd = [-0.6, 0, 0.8]. Column-major right|up|forward.
const BASIS_EXPECTED = [0, 1, 0, -0.6, 0, 0.8, -0.8, 0, -0.6];

// T10.1 (Hito 10): +3 uniforms del anillo de fotones (uRingGain/uRingWidth/uPhotonR) —
// deriva reconocida del contrato de superficie (precedente T5.4a); el orden exacto
// se extiende al final, los 20 anteriores intactos.
// T11.3: +1 uniform uTime (advección del disco) al final; los 23 anteriores intactos.
test('render: spec de uniforms completa (24, espejo de main.js)', () => {
  const names = Object.keys(render.SCENE_UNIFORMS);
  assert.equal(names.length, 24);
  for (const required of ['uCamPos', 'uCamBasis', 'uM', 'uHorizonR', 'uFocal', 'uEscapeR',
    'uDt', 'uSteps', 'uResolution', 'uStarDensity', 'uStarBgDensity', 'uStarBgGain',
    'uStarBgDepth', 'uNebula', 'uRedshift', 'uStretch', 'uDiskIn', 'uDiskOut', 'uBeaming', 'uDiskView',
    'uRingGain', 'uRingWidth', 'uPhotonR', 'uTime']) {
    assert.ok(names.includes(required), `falta ${required}`);
  }
  assert.ok(Object.isFrozen(render.SCENE_UNIFORMS));
});

test('render: drawFrame despacha use + 24 uniforms en orden exacto', () => {
  const { pipeline, calls } = makeRecordingPipeline();
  render.drawFrame(pipeline, { camPos: CAM_POS, width: 780, height: 443 });
  assert.deepEqual(calls, [
    ['use'],
    ['set', 'uCamPos', [8, 0, 6]],
    ['set', 'uCamBasis', BASIS_EXPECTED],
    ['set', 'uM', M],
    ['set', 'uHorizonR', RS],
    ['set', 'uFocal', RENDER_FOCAL],
    ['set', 'uEscapeR', RENDER_ESCAPE_R],
    ['set', 'uDt', RENDER_DT],
    ['set', 'uSteps', RENDER_STEPS],
    ['set', 'uResolution', [780, 443]],
    ['set', 'uStarDensity', STAR_DENSITY],
    ['set', 'uStarBgDensity', STAR_BG_DENSITY],
    ['set', 'uStarBgGain', STAR_BG_GAIN],
    ['set', 'uStarBgDepth', STAR_BG_DEPTH],
    ['set', 'uNebula', NEBULA_STRENGTH],
    ['set', 'uRedshift', 0],
    ['set', 'uStretch', 0],
    ['set', 'uDiskIn', DISK_INNER_R],
    ['set', 'uDiskOut', DISK_OUTER_R],
    ['set', 'uBeaming', BEAMING_STRENGTH],
    ['set', 'uDiskView', 0],
    ['set', 'uRingGain', RING_GAIN],
    ['set', 'uRingWidth', RING_WIDTH_M],
    ['set', 'uPhotonR', PHOTON_SPHERE],
    ['set', 'uTime', 0],
  ]);
});

test('render: steps se clampea al bound compile-time; disco y resolución parametrizables', () => {
  const { pipeline, calls } = makeRecordingPipeline();
  render.drawFrame(pipeline, { camPos: CAM_POS, width: 64, height: 64, steps: 99999, diskView: 1, redshift: 0.5, stretch: 0.25, time: 2.5 });
  const byName = Object.fromEntries(calls.filter(([k]) => k === 'set').map(([, n, v]) => [n, v]));
  assert.equal(byName.uSteps, RENDER_STEPS_CAP, 'steps clampeado al cap');
  assert.equal(byName.uDiskView, 1);
  assert.deepEqual(byName.uResolution, [64, 64]);
  assert.equal(byName.uRedshift, 0.5, 'redshift de vista despachado (T5.3b)');
  assert.equal(byName.uStretch, 0.25, 'stretch de vista despachado (T5.3b)');
  // T10.1: uniforms del anillo despachados estáticamente desde config.
  assert.equal(byName.uRingGain, RING_GAIN);
  assert.equal(byName.uRingWidth, RING_WIDTH_M);
  assert.equal(byName.uPhotonR, PHOTON_SPHERE);
  // T11.3: tiempo de vista despachado (advección del disco).
  assert.equal(byName.uTime, 2.5);

  const low = makeRecordingPipeline();
  render.drawFrame(low.pipeline, { camPos: CAM_POS, width: 8, height: 8, steps: 1 });
  // T10.1: buscar por nombre (el último set ya no es uDiskView: los uniforms
  // del anillo se despachan después, en orden estable de SCENE_UNIFORMS).
  assert.equal(low.calls.find(([k, n]) => k === 'set' && n === 'uDiskView')[2], 0, 'uDiskView default 0');
  const steps1 = low.calls.find(([k, n]) => k === 'set' && n === 'uSteps');
  assert.equal(steps1[2], 1);
});

test('render: validación fail-fast de view y pipeline', () => {
  const { pipeline } = makeRecordingPipeline();
  assert.throws(() => render.drawFrame(null, { camPos: CAM_POS, width: 8, height: 8 }), /pipeline inválido/);
  assert.throws(() => render.drawFrame(pipeline, null), /view inválido/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: [1, 2], width: 8, height: 8 }), /vec3/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: [NaN, 0, 0], width: 8, height: 8 }), /no finito/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 0, height: 8 }), /resolution/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8.5, height: 8 }), /resolution/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, steps: 0 }), /steps/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, steps: 1.5 }), /steps/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, diskView: 2 }), /diskView/);
  // T5.3b: niveles de captura validados en [0,1] (default 0).
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, redshift: Number.NaN }), /redshift/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, redshift: 1.5 }), /redshift/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, stretch: -0.1 }), /stretch/);
});

test('render: cameraBasis — degenerada (paralela al up) aborta', () => {
  assert.throws(() => render.cameraBasis([0, 0, 5]), /degenerada/);
  assert.throws(() => render.cameraBasis([0, 0, 0]), /degenerada|no finito/);
  assert.deepEqual(render.cameraBasis(CAM_POS), BASIS_EXPECTED);
});

test('render: cameraFromSnapshot — ship vs free, fail-fast', () => {
  const sim = createSim(1234);
  const snapshot = simSnapshot(sim);
  assert.equal(render.cameraFromSnapshot(snapshot, 'ship'), snapshot.ship.pos, 'modo ship = posición de la nave');
  assert.equal(render.cameraFromSnapshot(snapshot, 'free'), CAM_POS, 'modo free default');
  assert.deepEqual(render.cameraFromSnapshot(snapshot, 'free', [1, 2, 3]), [1, 2, 3]);
  assert.throws(() => render.cameraFromSnapshot(null, 'ship'), /snapshot inválido/);
  assert.throws(() => render.cameraFromSnapshot({ tick: 0 }, 'ship'), /ship\.pos/);
  assert.throws(() => render.cameraFromSnapshot(snapshot, 'orbit'), /modo desconocido/);
});

test('render: frameSize — escala CSS por DPR con tope, mínimos 1 px', () => {
  assert.deepEqual(render.frameSize(800, 600, 1), { width: 800, height: 600 });
  assert.deepEqual(render.frameSize(800, 600, 3), { width: 800 * RENDER_DPR_CAP, height: 600 * RENDER_DPR_CAP });
  assert.deepEqual(render.frameSize(0.2, 0.4, 1), { width: 1, height: 1 });
  assert.throws(() => render.frameSize(0, 600, 1), /cssWidth/);
  assert.throws(() => render.frameSize(800, 600, NaN), /dpr/);
  // T4.3 (CA de lógica de escala): en cualquier ventana las dimensiones
  // resultantes son enteras ≥ 1 y respetan el tope de DPR (+1 px de holgura
  // por el redondeo). Barrido: ventanas mínimas/estándar/4K × DPR 0.5..4.
  for (const [w, h, d] of [
    [1, 1, 1], [1, 1, 4], [0.4, 0.6, 4], [320, 200, 1], [640, 480, 1.5],
    [780, 443, 1], [1280, 720, 1], [1280, 720, 0.5], [1920, 1080, 1],
    [1920, 1080, 1.25], [2560, 1440, 2], [3840, 2160, 2], [3840, 2160, 3],
  ]) {
    const s = render.frameSize(w, h, d);
    assert.ok(Number.isInteger(s.width) && s.width >= 1, `${w}x${h}@${d}: width entero ≥ 1 (got ${s.width})`);
    assert.ok(Number.isInteger(s.height) && s.height >= 1, `${w}x${h}@${d}: height entero ≥ 1 (got ${s.height})`);
    assert.ok(s.width <= Math.ceil(w * RENDER_DPR_CAP) + 1, `${w}x${h}@${d}: width bajo el tope`);
    assert.ok(s.height <= Math.ceil(h * RENDER_DPR_CAP) + 1, `${w}x${h}@${d}: height bajo el tope`);
  }
});

test('render: integración con el pipeline real de gl.js — uniforms wire-level', () => {
  const { stub, calls } = makeRecordingGL();
  const pipeline = gl.uniformPipeline(stub, {}, render.SCENE_UNIFORMS);
  render.drawFrame(pipeline, { camPos: CAM_POS, width: 780, height: 443, diskView: 1 });
  assert.deepEqual(calls[0], ['useProgram']);
  const get = (fn, name) => calls.find(([f, n]) => f === fn && n === name);
  assert.deepEqual(get('uniform3fv', 'uCamPos'), ['uniform3fv', 'uCamPos', [8, 0, 6]]);
  assert.deepEqual(get('uniformMatrix3fv', 'uCamBasis'), ['uniformMatrix3fv', 'uCamBasis', BASIS_EXPECTED]);
  assert.deepEqual(get('uniform1f', 'uM'), ['uniform1f', 'uM', M]);
  assert.deepEqual(get('uniform1i', 'uSteps'), ['uniform1i', 'uSteps', RENDER_STEPS]);
  assert.deepEqual(get('uniform2fv', 'uResolution'), ['uniform2fv', 'uResolution', [780, 443]]);
  assert.deepEqual(get('uniform1f', 'uDiskView'), ['uniform1f', 'uDiskView', 1]);
  assert.equal(calls.length, 25, '1 useProgram + 24 uniforms (T11.3: +1 uTime), sin llamadas extra');
});

test('render: cero mutación del sim — snapshot idéntico byte a byte tras drawFrame', () => {
  const sim = createSim(777);
  const snapshot = simSnapshot(sim);
  assert.ok(Object.isFrozen(snapshot), 'el snapshot llega congelado');
  const before = JSON.stringify(snapshot);
  const { pipeline, calls } = makeRecordingPipeline();
  render.drawFrame(pipeline, {
    camPos: render.cameraFromSnapshot(snapshot, 'ship'),
    width: 320,
    height: 240,
    steps: RENDER_STEPS,
  });
  assert.equal(JSON.stringify(snapshot), before, 'drawFrame no toca el snapshot');
  // Reejecución con la misma vista: mismo despacho (determinismo trivial).
  const second = makeRecordingPipeline();
  render.drawFrame(second.pipeline, {
    camPos: render.cameraFromSnapshot(snapshot, 'ship'),
    width: 320,
    height: 240,
    steps: RENDER_STEPS,
  });
  assert.deepEqual(second.calls, calls);
});
