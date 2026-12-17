// Tests T1.3: RK4 — convergencia de orden 4, fronteras de dt, aborta ante NaN.
import assert from 'node:assert/strict';
import * as itg from '../../src/physics/integrator.js';

// Oscilador armónico ẍ = -x: estado [x, v], solución exacta x = cos t, v = -sin t.
const oscDeriv = (s) => [s[1], -s[0]];

function errorAtOne(N) {
  const dt = 1 / N;
  const y = itg.integrate([1, 0], N, dt, oscDeriv);
  return Math.abs(y[0] - Math.cos(1));
}

export default function () {
  // Convergencia de orden 4: al doblar N, el error cae ~16x.
  const e10 = errorAtOne(10);
  const e20 = errorAtOne(20);
  const e40 = errorAtOne(40);
  const r1 = e10 / e20;
  const r2 = e20 / e40;
  assert.ok(r1 > 10 && r1 < 24, `ratio err(1/10)/err(1/20) fuera de orden 4: ${r1}`);
  assert.ok(r2 > 10 && r2 < 24, `ratio err(1/20)/err(1/40) fuera de orden 4: ${r2}`);
  assert.ok(e40 < 1e-6, `error absoluto demasiado grande: ${e40}`);

  // Frontera dt: valores inválidos lanzan; dt mínimo extremo permanece finito.
  assert.throws(() => itg.step([1], 0, oscDeriv), /dt/);
  assert.throws(() => itg.step([1], -1, oscDeriv), /dt/);
  assert.throws(() => itg.step([1], Number.NaN, oscDeriv), /dt/);
  assert.throws(() => itg.step([1], Number.POSITIVE_INFINITY, oscDeriv), /dt/);
  const tiny = itg.step([1, 0], 1e-9, oscDeriv);
  assert.ok(tiny.every(Number.isFinite));

  // NaN/Infinity en entrada o en derivadas -> aborta.
  assert.throws(() => itg.step([Number.NaN], 0.1, (s) => [0]), /no es finito/);
  assert.throws(() => itg.step([1], 0.1, () => [Number.NaN]), /k1/);
  assert.throws(() => itg.step([1], 0.1, () => [Number.POSITIVE_INFINITY]), /k1/);

  // Pureza: la entrada no se muta; misma entrada -> salida idéntica bit a bit.
  const input = [1, 0];
  const a = itg.step(input, 0.01, oscDeriv);
  const b = itg.step(input, 0.01, oscDeriv);
  assert.deepEqual(input, [1, 0]);
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) assert.equal(a[i], b[i]);

  // integrate: 0 pasos devuelve copia equivalente; nSteps inválido lanza.
  assert.deepEqual(itg.integrate([1, 2], 0, 0.1, oscDeriv), [1, 2]);
  assert.throws(() => itg.integrate([1], -1, 0.1, oscDeriv), /nSteps/);
  assert.throws(() => itg.integrate([1], 1.5, 0.1, oscDeriv), /nSteps/);
}
