// Tests T6.2d1 (bugs.md B5): contrato de src/vec.js — fuente única del
// álgebra vectorial 3D. Antes del fix camera.js/gravity.js/render.js tenían
// copias privadas con convención de normalización divergente (gravity lanzaba
// en vector nulo; camera devolvía NaN). Este test fija:
//   (1) operaciones básicas con valores conocidos;
//   (2) las DOS convenciones de normalización pin-eadas:
//       vNorm(a)       lanza en nulo/no-finito (fail-fast físico, gravity);
//       vNormOrZero(a) guarda a [0,0,0] (camera/render);
//   (3) identidades algebraicas (tripple cíclico, antisimetría, vLen²=vDot,
//       vNorm unitario, cross ortogonal);
//   (4) paridad estructural: camera/gravity importan de vec.js y no
//       re-declaran helpers (mismo patrón que checks.test B4).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  vSub, vAdd, vScale, vDot, vCross, vLen, vNorm, vNormOrZero,
} from '../../src/physics/vec.js';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export default function () {
  // --- Operaciones básicas: valores conocidos ---
  {
    const a = [1, 2, 3];
    const b = [4, 5, 6];
    assert.deepEqual(vSub(b, a), [3, 3, 3]);
    assert.deepEqual(vAdd(a, b), [5, 7, 9]);
    assert.deepEqual(vScale(a, 2), [2, 4, 6]);
    assert.equal(vDot(a, b), 32);
    assert.deepEqual(vCross(a, b), [-3, 6, -3]);
    assert.ok(Math.abs(vLen([3, 4, 0]) - 5) < 1e-15);
    // Frontera: vectores nulos en sumas/restas (no es un caso degenerado aquí).
    assert.deepEqual(vSub([0, 0, 0], [1, -2, 3]), [-1, 2, -3]);
  }

  // --- Convención 1: vNorm lanza en vector nulo / no finito (fail-fast) ---
  {
    assert.throws(() => vNorm([0, 0, 0]), /vNorm sobre vector nulo/);
    assert.throws(() => vNorm([NaN, 0, 0]), /norma no finita/);
    assert.throws(() => vNorm([Infinity, 0, 0]), /norma no finita/);
    // Camino feliz: unitario y paralelo a la entrada.
    const n = vNorm([0, 0, -5]);
    assert.deepEqual(n, [0, 0, -1]);
    assert.ok(Math.abs(vLen(n) - 1) < 1e-15);
  }

  // --- Convención 2: vNormOrZero guarda a [0,0,0] (cero NaN, cero throw) ---
  {
    assert.deepEqual(vNormOrZero([0, 0, 0]), [0, 0, 0]);
    // Frontera: -0 no sobrevive (la guarda compara l > 0; [−0,−0,−0] → l=0).
    assert.deepEqual(vNormOrZero([-0, -0, -0]), [0, 0, 0]);
    // En no nulo, coincide exactamente con vNorm.
    const a = [1, 2, 2];
    assert.deepEqual(vNormOrZero(a), vNorm(a));
    // No finito: l = NaN → !(l > 0) → guarda también (sin propagar NaN).
    assert.deepEqual(vNormOrZero([NaN, 1, 0]), [0, 0, 0]);
  }

  // --- Identidades algebraicas (entradas variadas, no un caso feliz) ---
  {
    const cases = [
      [[1, 0, 0], [0, 1, 0]],
      [[3, -4, 2], [0.5, 2, -1]],
      [[-7, 0, 0], [0, 0, 11]],
      [[1e6, -1e-6, 3], [2, 2, 2]],
    ];
    for (const [a, b] of cases) {
      // Antisimetría del cross: a×b = −(b×a)
      const ab = vCross(a, b);
      const ba = vCross(b, a);
      assert.ok(Math.abs(ab[0] + ba[0]) < 1e-9 * vLen(ab) + 1e-12);
      assert.ok(Math.abs(ab[1] + ba[1]) < 1e-9 * vLen(ab) + 1e-12);
      assert.ok(Math.abs(ab[2] + ba[2]) < 1e-9 * vLen(ab) + 1e-12);
      // Cross ortogonal a ambos factores.
      assert.ok(Math.abs(vDot(ab, a)) < 1e-9 * vLen(ab) + 1e-12);
      assert.ok(Math.abs(vDot(ab, b)) < 1e-9 * vLen(ab) + 1e-12);
      // vLen² = vDot(a,a).
      assert.ok(Math.abs(vLen(a) ** 2 - vDot(a, a)) < 1e-9 * vDot(a, a) + 1e-12);
      // Triple cíclico: a·(b×c) = b·(c×a) = c·(a×b).
      const c = vAdd(a, b);
      assert.ok(Math.abs(vDot(a, vCross(b, c)) - vDot(b, vCross(c, a))) < 1e-6);
      assert.ok(Math.abs(vDot(b, vCross(c, a)) - vDot(c, vCross(a, b))) < 1e-6);
      // Distributividad: a×(b+c) = a×b + a×c.
      const lhs = vCross(a, vAdd(b, c));
      const rhs = vAdd(vCross(a, b), vCross(a, c));
      for (let i = 0; i < 3; i += 1) assert.ok(Math.abs(lhs[i] - rhs[i]) < 1e-9);
    }
  }

  // --- Paridad estructural: consumidores migrados, sin re-declaraciones ---
  {
    const camera = readFileSync(join(rootDir, 'src', 'render', 'camera.js'), 'utf8');
    assert.ok(!/const v(Sub|Add|Scale|Cross|Dot|Norm)\b/.test(camera),
      'camera.js no debe re-declarar helpers vectoriales (B5/T6.2d1)');
    assert.ok(camera.includes("from '../physics/vec.js'"), 'camera.js importa de vec.js');

    const grav = readFileSync(join(rootDir, 'src', 'physics', 'gravity.js'), 'utf8');
    assert.ok(!/export function v(Sub|Add|Scale|Cross|Dot|Len|Norm)\b/.test(grav),
      'gravity.js no debe re-declarar/exportar helpers vectoriales (B5/T6.2d1)');
    assert.ok(grav.includes("from './vec.js'"), 'gravity.js importa de vec.js');

    const render = readFileSync(join(rootDir, 'src', 'render', 'render.js'), 'utf8');
    assert.ok(!/const v(Sub|Cross|Norm)\b/.test(render),
      'render.js no debe re-declarar helpers vectoriales (B5/T6.2d2)');
    assert.ok(render.includes("from '../physics/vec.js'"), 'render.js importa de vec.js');
  }
}