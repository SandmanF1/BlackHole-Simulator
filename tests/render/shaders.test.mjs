// Tests W2.4: mirrors JS de referencia (src/render/shaders.js) que anclan los
// shaders WGSL en float64. La estructura/compilación WGSL vive en wgsl.test.mjs.
import assert from 'node:assert/strict';
import * as spectrum from '../../src/physics/spectrum.js';
import { hashStarJS, nebulaJS, planckBandJS, cloudDensityJS, hotspotFieldJS, dopplerMixJS } from '../../src/render/shaders.js';
import {
  DISK_INNER_R, DISK_OUTER_R, PLANCK_T_FLOOR, DOPPLER_SIGMA,
  CLOUD_LO, CLOUD_HI, HOTSPOT_N, HOTSPOT_AMP,
} from '../../src/physics/config.js';

export default function shadersTests() {
  // (1) hashStarJS: determinismo, rango [0,1), -0 == 0, entradas grandes.
  for (let i = 0; i < 300; i += 1) {
    const x = (i - 150) * 1.37;
    const y = (i * 37 % 97) * -0.71;
    const z = (i * 13 % 53) * 2.03;
    const h = hashStarJS(x, y, z);
    assert.ok(Number.isFinite(h) && h >= 0 && h <= 1, `hash rango i=${i}: ${h}`);
    assert.equal(h, hashStarJS(x, y, z), 'hash determinista');
  }
  assert.equal(hashStarJS(-0, 0, 0), hashStarJS(0, 0, 0), '-0 == 0');

  // (2) planckBandJS: ancla contra spectrum.planckBandRGB (Simpson N=400).
  for (const T of [500, 1000, 2000, 3000, 4000, 5800, 8000, 10000, 15000, 20000, 30000]) {
    const ref = spectrum.planckBandRGB(T, 400);
    const got = planckBandJS(T);
    for (let c = 0; c < 3; c += 1) {
      assert.ok(Math.abs(ref[c] - got[c]) <= 0.01, `planckBandJS(${T})[${c}] ≈ ref`);
    }
    assert.ok(Math.abs(Math.max(...got) - 1) <= 1e-9, `hue normalizado max==1 (T=${T})`);
  }
  assert.ok(planckBandJS(10000)[0] < planckBandJS(3000)[0], 'R decrece con T');
  assert.ok(planckBandJS(10000)[2] > planckBandJS(3000)[2], 'B crece con T');
  for (const T of [0, 1, -5, 200, 1e6, 1e9]) {
    assert.ok(planckBandJS(T).every(Number.isFinite), `planckBandJS(${T}) finito`);
  }
  assert.deepEqual(planckBandJS(0), planckBandJS(1), 'piso de T');
  assert.deepEqual(planckBandJS(5800), planckBandJS(5800), 'determinismo');

  // (2b) dopplerMixJS: σ=0 idéntico; σ>0 conserva finitud y varianza (mezcla).
  assert.deepEqual(dopplerMixJS(5800, 0), planckBandJS(5800));
  for (const T of [500, 3000, 10000]) {
    const m = dopplerMixJS(T, DOPPLER_SIGMA);
    assert.equal(m.length, 3);
    assert.ok(m.every((v) => Number.isFinite(v) && v >= -0.1 && v <= 1.1));
  }
  assert.deepEqual(dopplerMixJS(5800, DOPPLER_SIGMA), dopplerMixJS(5800, DOPPLER_SIGMA));

  // (3) nebulaJS: rango, determinismo, -0==0, sin NaN en entradas variadas.
  for (let i = 0; i < 100; i += 1) {
    const x = (i - 50) * 0.13;
    const y = (i * 7 % 31) * -0.21;
    const z = (i * 3 % 17) * 0.37;
    const [r, g, b] = nebulaJS(x, y, z);
    for (const c of [r, g, b]) assert.ok(Number.isFinite(c) && c >= 0 && c <= 1);
    assert.deepEqual(nebulaJS(x, y, z), [r, g, b], 'determinismo');
  }
  assert.deepEqual(nebulaJS(-0, 0, 0), nebulaJS(0, 0, 0), '-0 == 0');

  // (4) cloudDensityJS: rango [0,1], determinismo, calibración estadística T17.1.
  for (let i = -15; i <= 15; i += 1) {
    for (let j = -15; j <= 15; j += 1) {
      const v = cloudDensityJS(i * 1.3, j * 0.9, 0.3 * ((i + j) % 3));
      assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `cloud rango (${i},${j})`);
    }
  }
  assert.deepEqual(cloudDensityJS(3.7, -2.1, 0.4), cloudDensityJS(3.7, -2.1, 0.4));
  let s = 12345;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const vals = [];
  for (let i = 0; i < 2000; i += 1) {
    const r = DISK_INNER_R + (DISK_OUTER_R - DISK_INNER_R) * rnd();
    const phi = 2 * Math.PI * rnd();
    vals.push(cloudDensityJS(r * Math.cos(phi), r * Math.sin(phi), 0.6 * (rnd() - 0.5)));
  }
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  assert.ok(mean >= 0.35 && mean <= 0.58, `media cloud: ${mean}`);
  assert.ok(CLOUD_LO < CLOUD_HI, 'umbral cloud ordenado');

  // (5) hotspotFieldJS: 0 fuera del anillo, rango [0, HOTSPOT_AMP], determinismo.
  const rIn = DISK_INNER_R;
  const rOut = DISK_OUTER_R;
  assert.equal(hotspotFieldJS(0, 0, 0, rIn, rOut, 0), 0, 'centro fuera del anillo');
  assert.equal(hotspotFieldJS(rOut + 1, 0, 0, rIn, rOut, 0), 0, 'fuera exterior');
  for (let k = 0; k < 60; k += 1) {
    const t = k * 0.37;
    const r = rIn + (rOut - rIn) * ((k * 17 % 100) / 100);
    const phi = k * 0.91;
    const v = hotspotFieldJS(r * Math.cos(phi), r * Math.sin(phi), 0.2, rIn, rOut, t);
    assert.ok(Number.isFinite(v) && v >= 0 && v <= HOTSPOT_AMP, `hotspot rango k=${k}: ${v}`);
  }
  const p = [12, 0, 0];
  assert.equal(hotspotFieldJS(...p, rIn, rOut, 1.3), hotspotFieldJS(...p, rIn, rOut, 1.3), 'determinismo');
  void HOTSPOT_N;
  void PLANCK_T_FLOOR;
}
