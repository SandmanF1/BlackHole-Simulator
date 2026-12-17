// T3.6 — src/render.js: composición de escena por frame.
// Contrato: los uniforms despachados coinciden con el snapshot/la vista
// (camPos = posición de la nave en modo 'ship'), el orden es exacto
// (use → 20 uniforms), el budget de steps se clampea al bound compile-time,
// y el render NO muta el sim (el snapshot sale idéntico byte a byte).
// Pipeline real de gpu.js sobre stub de device (uniform buffer WGSL).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as render from '../../src/render/render.js';
import * as gpu from '../../src/render/gpu.js';
import { uniformLayout } from '../../src/render/uniforms.js';
import { createSim } from '../../src/physics/sim.js';
import { simSnapshot } from '../../src/physics/sim.js';
import {
  M, RS, RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_ESCAPE_R,
  RENDER_DPR_CAP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, DISK_GAIN,
  STAR_BG_DENSITY, STAR_BG_GAIN, NEBULA_STRENGTH,
  CAM_POS, KERR_A_STAR, KERR_A_STAR_MAX,
} from '../../src/physics/config.js';
import { horizonR } from '../../src/physics/kerr.js';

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

// Base esperada espejo (T14.6, pos.y = 0): fwd = normalize(-camPos);
// right = normalize(fwd × z) = [0, 1, 0]; up = right × fwd. Column-major right|up|forward.
// El valor exacto se ancla en camera.test.mjs/main.test.mjs; aquí importa el orden.
const basisOf = (p) => {
  const l = Math.hypot(p[0], p[1], p[2]);
  const fwd = p.map((c) => -c / l);
  const right = [0, 1, 0];
  const up = [right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0]];
  return [...right, ...up, ...fwd].map((x) => (x === 0 ? 0 : x));
};
const BASIS_EXPECTED = basisOf(CAM_POS);

// T14.3 (Hito 14): -3 uniforms del anillo sintético (uRingGain/uRingWidth/uPhotonR) —
// deriva reconocida del contrato (bug B13: emisión blanca falsificada; el anillo n=1
// ahora emerge de la geodésica real). Deriva T11.3: +1 uTime al final.
// T15.1 (Hito 15): -1 uStarBgDepth — retirado el parallax falso de starLayerPar
// (deriva reconocida del contrato T5.2; las estrellas no tienen parallax observable).
// T15.6b: +2 uLens/uGrav (modos de comparación render-only).
// T20.3: +1 uSpin (spin adimensional a* de Kerr; 0 = Schwarzschild).
test('render: spec de uniforms completa (23, espejo de main.js)', () => {
  const names = Object.keys(render.SCENE_UNIFORMS);
  assert.equal(names.length, 23);
  for (const required of ['uCamPos', 'uCamBasis', 'uM', 'uHorizonR', 'uFocal', 'uEscapeR',
    'uSteps', 'uResolution', 'uStarDensity', 'uStarBgDensity', 'uStarBgGain',
    'uNebula', 'uRedshift', 'uStretch', 'uDiskIn', 'uDiskOut', 'uDiskView', 'uDiskTemp', 'uDiskGain', 'uTime',
    'uLens', 'uGrav', 'uSpin']) {
    assert.ok(names.includes(required), `falta ${required}`);
  }
  assert.ok(Object.isFrozen(render.SCENE_UNIFORMS));
});

test('render: drawFrame despacha use + 23 uniforms en orden exacto', () => {
  const { pipeline, calls } = makeRecordingPipeline();
  render.drawFrame(pipeline, { camPos: CAM_POS, width: 780, height: 443 });
  assert.deepEqual(calls, [
    ['use'],
    ['set', 'uCamPos', [26, 0, 5]],
    ['set', 'uCamBasis', BASIS_EXPECTED],
    ['set', 'uM', M],
    ['set', 'uHorizonR', RS],
    ['set', 'uFocal', RENDER_FOCAL],
    ['set', 'uEscapeR', RENDER_ESCAPE_R],
    ['set', 'uSteps', RENDER_STEPS],
    ['set', 'uResolution', [780, 443]],
    ['set', 'uStarDensity', STAR_DENSITY],
    ['set', 'uStarBgDensity', STAR_BG_DENSITY],
    ['set', 'uStarBgGain', STAR_BG_GAIN],
    ['set', 'uNebula', NEBULA_STRENGTH],
    ['set', 'uRedshift', 0],
    ['set', 'uStretch', 0],
    ['set', 'uDiskIn', DISK_INNER_R],
    ['set', 'uDiskOut', DISK_OUTER_R],
    ['set', 'uDiskView', 0],
    ['set', 'uDiskTemp', DISK_T_PEAK],
    ['set', 'uDiskGain', DISK_GAIN],
    ['set', 'uTime', 0],
    ['set', 'uLens', 1],
    ['set', 'uGrav', 1],
    ['set', 'uSpin', 0],
  ]);
});

test('render: lens/grav/spin estrictos; fuera de dominio lanza; uniforms dependientes de spin (T15.6b/T20.3)', () => {
  const { pipeline, calls } = makeRecordingPipeline();
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, lens: 2 }), /lens/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, grav: 0.5 }), /grav/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, spin: -0.1 }), /spin/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, spin: KERR_A_STAR_MAX + 1e-6 }), /spin/);
  assert.throws(() => render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, spin: Number.NaN }), /spin/);
  render.drawFrame(pipeline, { camPos: CAM_POS, width: 8, height: 8, lens: 0, grav: 0 });
  const byName = Object.fromEntries(calls.filter(([k]) => k === 'set').map(([, n, v]) => [n, v]));
  assert.equal(byName.uLens, 0);
  assert.equal(byName.uGrav, 0);
  assert.equal(byName.uSpin, KERR_A_STAR, 'spin default 0 (Schwarzschild)');
  // T20.3: spin > 0 ⇒ horizonte r_h(a*). T20.4b: el anillo de render se fija en
  // DISK_INNER_R (ISCO_pro en a*→1 enfriaría el anillo visible a la cola Wien).
  const kerr = makeRecordingPipeline();
  render.drawFrame(kerr.pipeline, { camPos: CAM_POS, width: 8, height: 8, spin: 0.5 });
  const kby = Object.fromEntries(kerr.calls.filter(([k]) => k === 'set').map(([, n, v]) => [n, v]));
  assert.equal(kby.uSpin, 0.5);
  assert.equal(kby.uHorizonR, horizonR(0.5, M), 'uHorizonR = r_h(a*)');
  assert.equal(kby.uDiskIn, DISK_INNER_R, 'uDiskIn = DISK_INNER_R fijo (T20.4b)');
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
  // T11.3: tiempo de vista despachado (advección del disco).
  assert.equal(byName.uTime, 2.5);
  // T14.4: escala física del disco despachada desde config.
  assert.equal(byName.uDiskTemp, DISK_T_PEAK);
  assert.equal(byName.uDiskGain, DISK_GAIN);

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

test('render: integración con uniformPipeline WebGPU — uniforms wire-level', () => {
  let written = null;
  const stubGpu = {
    device: {
      createBuffer: (desc) => ({ desc }),
      queue: { writeBuffer: (_buf, _off, data, _doff, _size) => { written = data.slice(0); } },
    },
  };
  const program = { pipeline: { getBindGroupLayout: () => ({}) } };
  const pipeline = gpu.uniformPipeline(stubGpu, program, render.SCENE_UNIFORMS);
  render.drawFrame(pipeline, { camPos: CAM_POS, width: 780, height: 443, diskView: 1 });
  assert.equal(written, null, 'set() no sube hasta flush()');
  pipeline.flush();
  assert.ok(written instanceof ArrayBuffer);
  const layout = uniformLayout(render.SCENE_UNIFORMS);
  const f32 = new Float32Array(written);
  const i32 = new Int32Array(written);
  const off = (name) => layout.fields[name].offset / 4;
  assert.deepEqual(Array.from(f32.slice(off('uCamPos'), off('uCamPos') + 3)), [26, 0, 5]);
  // mat3x3 en uniform: 3 columnas vec3 con stride 4 floats (16 B).
  const basisRaw = [];
  for (let c = 0; c < 3; c += 1) {
    const o = off('uCamBasis') + c * 4;
    basisRaw.push(f32[o], f32[o + 1], f32[o + 2]);
  }
  basisRaw.forEach((v, i) => assert.ok(Math.abs(v - BASIS_EXPECTED[i]) < 1e-6, `basis[${i}]`));
  assert.equal(f32[off('uM')], M);
  assert.equal(i32[off('uSteps')], RENDER_STEPS);
  assert.deepEqual(Array.from(f32.slice(off('uResolution'), off('uResolution') + 2)), [780, 443]);
  assert.equal(f32[off('uDiskView')], 1);
  assert.equal(f32[off('uLens')], 1);
  assert.equal(f32[off('uGrav')], 1);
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
