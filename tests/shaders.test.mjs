// Tests T3.4: campo estelar procedural determinista.
// CA: (1) hashStarJS determinista (misma entrada => misma salida), rango
// [0,1), sin NaN, distribución uniforme aproximada; (2) fronteras (0,0,0),
// negativos, valores grandes; (3) mirror: la fuente canónica GLSL de
// src/shaders.js y el espejo inline de src/main.js no derivan (constantes del
// hash + nombre de la función + uniform de densidad). Desde T4.2 las
// constantes de config.js NO se espejan: main.js las importa directamente
// (fuente única) y el test verifica el import + ausencia de redeclaración.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HASH_GLSL, STAR_GLSL, DISK_GLSL, hashStarJS } from '../src/shaders.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export default function shadersTests() {
  // --- (1) Determinismo + rango + distribución ---
  {
    // Secuencia dorada: determinista, sin PRNG (A3 no aplica a tests, pero
    // la reproducibilidad sí: misma secuencia en cada corrida).
    let sum = 0;
    const N = 20000;
    for (let i = 0; i < N; i += 1) {
      const t = i * 0.6180339887498949;
      const x = t - Math.floor(t);
      const y = (i * 0.7548776662466927) % 1;
      const z = (i * 0.5698402909980532) % 1;
      const h = hashStarJS(x, y, z);
      assert.ok(Number.isFinite(h), `hash finito en i=${i}`);
      assert.ok(h >= 0 && h < 1, `rango [0,1) en i=${i}: ${h}`);
      sum += h;
    }
    const mean = sum / N;
    assert.ok(mean > 0.45 && mean < 0.55, `media ≈ 0.5, got ${mean}`);
    // Doble evaluación: idéntica (determinismo estricto).
    assert.equal(hashStarJS(0.3, -1.7, 4.2), hashStarJS(0.3, -1.7, 4.2));
  }

  // --- (2) Fronteras ---
  {
    const corners = [
      [0, 0, 0], [1, 1, 1], [-1, -1, -1], [0, 0, -0],
      [1e6, -1e6, 0.5], [0.1031, 31.32, -7.25],
    ];
    for (const [x, y, z] of corners) {
      const h = hashStarJS(x, y, z);
      assert.ok(Number.isFinite(h), `frontera finite (${x},${y},${z}): ${h}`);
      assert.ok(h >= 0 && h < 1, `frontera rango (${x},${y},${z}): ${h}`);
    }
    // -0 y 0 dan el mismo resultado (convención del oráculo).
    assert.equal(hashStarJS(-0, 0, 0), hashStarJS(0, 0, 0));
  }

  // --- (3) Mirror shaders.js <-> main.js (deriva de constantes) ---
  {
    const mainSrc = readFileSync(join(root, 'src', 'main.js'), 'utf8');
    // Mirror por líneas: cada línea no vacía del GLSL canónico debe existir
    // verbatim (recortada) en el espejo inline de main.js.
    for (const [name, glsl] of [['HASH_GLSL', HASH_GLSL], ['STAR_GLSL', STAR_GLSL], ['DISK_GLSL', DISK_GLSL]]) {
      for (const line of glsl.split('\n')) {
        const t = line.trim();
        if (t === '') continue;
        assert.ok(mainSrc.includes(t), `${name}: línea derivada del espejo inline: "${t}"`);
      }
    }
    // Uniform de densidad cableado en main.js.
    assert.ok(mainSrc.includes('uStarDensity'), 'uniform uStarDensity en main.js');
    // T4.2: sin espejo CFG — main.js importa las constantes de config.js
    // (fuente única, resuelta en build time) y NO las redeclara localmente.
    const cfgImport = /import\s*\{([\s\S]*?)\}\s*from\s*'\.\/config\.js'/.exec(mainSrc);
    assert.ok(cfgImport !== null, 'main.js importa de ./config.js');
    for (const name of ['STAR_DENSITY', 'DISK_INNER_R', 'DISK_OUTER_R', 'BEAMING_STRENGTH']) {
      assert.ok(new RegExp(`\\b${name}\\b`).test(cfgImport[1]), `import de ${name}`);
      assert.ok(!new RegExp(`const\\s+${name}\\b`).test(mainSrc), `sin redeclaración local de ${name}`);
    }
    // GLSL canónico: sin smoothstep con edge0 > edge1 (undefined en GLSL ES 1.0).
    assert.ok(!/smoothstep\(\s*[0-9.]+\s*,\s*0\.0\s*,/.test(STAR_GLSL), 'smoothstep con edge0 > edge1');
    assert.ok(STAR_GLSL.includes('1.0 - smoothstep(0.0, rad, d)'), 'forma correcta del núcleo');
  }
}
