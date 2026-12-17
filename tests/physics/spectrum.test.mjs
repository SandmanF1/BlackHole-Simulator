// Tests T16.1: referencia física de color de cuerpo negro por banda visible (spectrum.js).
// Anclas contra integración numérica independiente (numpy/Simpson 200k, /tmp) +
// monotonicidad rojo→azul, rango [0,1] y fronteras (T extremo, sin NaN).
import assert from 'node:assert/strict';
import * as spectrum from '../../src/physics/spectrum.js';

const TOL_RGB = 0.01; // sRGB lineal normalizado vs referencia independiente
const TOL_CHR = 0.005; // cromaticidad x,y vs referencia

// Anclas (numpy trapezoid 200001 pts, cmf Wyman, matriz sRGB D65):
//   T=3000  x=0.4359 y=0.4050  sRGB=(1.0000,0.4839,0.1545)  (cálido/naranja)
//   T=5800  x=0.3259 y=0.3355  sRGB=(1.0000,0.8818,0.8280)  (blanco solar)
//   T=10000 x=0.2808 y=0.2884  sRGB=(0.6109,0.6954,1.0000)  (azul)
const ANCHORS = [
  { T: 3000, rgb: [1.0, 0.4839, 0.1545], x: 0.4359, y: 0.4050 },
  { T: 5800, rgb: [1.0, 0.8818, 0.8280], x: 0.3259, y: 0.3355 },
  { T: 10000, rgb: [0.6109, 0.6954, 1.0], x: 0.2808, y: 0.2884 },
];

export default function () {
  for (const a of ANCHORS) {
    const rgb = spectrum.planckBandRGB(a.T);
    for (let i = 0; i < 3; i += 1) {
      assert.ok(Math.abs(rgb[i] - a.rgb[i]) <= TOL_RGB,
        `planckBandRGB(${a.T})[${i}]=${rgb[i].toFixed(4)} ≈ ${a.rgb[i]} ±${TOL_RGB}`);
    }
    const [X, Y, Z] = spectrum.planckBandXYZ(a.T);
    const s = X + Y + Z;
    assert.ok(Math.abs(X / s - a.x) <= TOL_CHR, `cromaticidad x(${a.T})=${(X / s).toFixed(4)} ≈ ${a.x}`);
    assert.ok(Math.abs(Y / s - a.y) <= TOL_CHR, `cromaticidad y(${a.T})=${(Y / s).toFixed(4)} ≈ ${a.y}`);
    // Rango y hue normalizado: componentes en [0,1], máximo == 1.
    for (let i = 0; i < 3; i += 1) {
      assert.ok(rgb[i] >= 0 && rgb[i] <= 1 + 1e-9, `rgb[${i}] en [0,1]`);
    }
    assert.ok(Math.abs(Math.max(rgb[0], rgb[1], rgb[2]) - 1) <= 1e-9, 'máximo == 1 (hue normalizado)');
  }

  // Monotonía espectral: al subir T el rojo baja y el azul sube (rojo→blanco→azul).
  const warm = spectrum.planckBandRGB(3000);
  const cool = spectrum.planckBandRGB(10000);
  assert.ok(cool[0] < warm[0], 'componente R decrece con T');
  assert.ok(cool[2] > warm[2], 'componente B crece con T');

  // Fronteras: T extremo y degenerado sin NaN/Infinity; B_λ finito y positivo.
  for (const T of [1, 10, 1e6]) {
    const rgb = spectrum.planckBandRGB(T);
    for (let i = 0; i < 3; i += 1) {
      assert.ok(Number.isFinite(rgb[i]), `planckBandRGB(${T})[${i}] finito`);
    }
  }
  const b = spectrum.planckSpectralRadiance(500, 5800);
  assert.ok(Number.isFinite(b) && b > 0, 'B_λ finito y positivo en 500nm/5800K');
  // cmf CIE acotadas (las gaussianas troceadas no explotan).
  for (const l of [380, 500, 650, 780]) {
    assert.ok(spectrum.cieX(l) >= -0.1 && spectrum.cieX(l) <= 1.1, `cieX(${l}) acotada`);
    assert.ok(spectrum.cieY(l) >= 0 && spectrum.cieY(l) <= 1.1, `cieY(${l}) acotada`);
    assert.ok(spectrum.cieZ(l) >= 0 && spectrum.cieZ(l) <= 1.3, `cieZ(${l}) acotada`);
  }
}