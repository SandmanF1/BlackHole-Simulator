// Tests T6.3d (bugs.md B9): contrato de src/hooks.js — parseo puro de los 9
// hooks de sonda. Antes del fix main.js repetía el regex 9× con validaciones
// ad-hoc: probe/flash sin tope (?probe=1e9 cuelga el gate) y campos=<400
// dígitos> → Infinity → crash posterior en assertVec3. Este test fija:
//   (1) defaults y parse válido completo;
//   (2) topes: probe → PROBE_CAP, steps → [1, RENDER_STEPS_CAP],
//       flash → FLASH_CAP (parse SIN ejecutar ticks — no hay hang posible);
//   (3) campos no finito → null (descarte, no crash);
//   (4) fronteras de regex (prefijo/sufijo ?/&);
//   (5) paridad estructural: main.js consume parseProbeQuery y ya no
//       re-declara los regex de hooks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseProbeQuery } from '../../src/frontend/hooks.js';
import { RENDER_STEPS, RENDER_STEPS_CAP, PROBE_CAP, FLASH_CAP, KERR_A_STAR_MAX } from '../../src/physics/config.js';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export default function () {
  // --- Defaults: query sin hooks ---
  {
    const h = parseProbeQuery('');
    assert.equal(h.probe, null);
    assert.equal(h.steps, RENDER_STEPS);
    assert.equal(h.shot, 0);
    assert.equal(h.disk, 0);
    assert.equal(h.cam, null);
    assert.equal(h.campos, null);
    assert.equal(h.flash, null);
    assert.equal(h.phys, null);
    assert.equal(h.preset, null);
    assert.equal(h.overlay, null);
    assert.equal(h.lens, null);
    assert.equal(h.grav, null);
    assert.equal(h.spin, null);
    assert.ok(Object.isFrozen(h), 'resultado congelado');
  }

  // --- Parse completo válido (semántica pre-refactor preservada) ---
  {
    const h = parseProbeQuery('?probe=5&steps=64&shot=1&disk=1&cam=ship&campos=1,-2.5,3&flash=10&phys=1&preset=2&overlay=1&lens=0&grav=0');
    assert.equal(h.probe, 5);
    assert.equal(h.steps, 64);
    assert.equal(h.shot, 1);
    assert.equal(h.disk, 1);
    assert.equal(h.cam, 'ship');
    assert.deepEqual(h.campos, [1, -2.5, 3]);
    assert.equal(h.flash, 10);
    assert.equal(h.phys, 1);
    assert.equal(h.preset, 2);
    // T15.6c1: modos de comparación y overlays — 0/1 vía intHook.
    assert.equal(h.overlay, 1);
    assert.equal(h.lens, 0);
    assert.equal(h.grav, 0);
  }

  // --- T15.6c1: overlay/lens/grav — no entero => null; no cero => 1 ---
  {
    assert.equal(parseProbeQuery('?lens=abc').lens, null, 'no entero => null');
    assert.equal(parseProbeQuery('?overlay=7').overlay, 1, 'no cero => 1');
    assert.equal(parseProbeQuery('?grav=0').grav, 0);
  }

  // --- T20.3: spin — entero 0–999 ⇒ a* = NNN/1000; clampeo al tope del dominio ---
  {
    assert.equal(parseProbeQuery('?spin=500').spin, 0.5);
    assert.equal(parseProbeQuery('?spin=0').spin, 0, 'spin=0 explícito (Schwarzschild)');
    assert.equal(parseProbeQuery('?spin=999').spin, 0.999);
    assert.equal(parseProbeQuery('?spin=1500').spin, KERR_A_STAR_MAX, 'clampeo a KERR_A_STAR_MAX');
    assert.equal(parseProbeQuery('?spin=abc').spin, null, 'no entero => null');
    assert.equal(parseProbeQuery('?spin=-1').spin, null, 'regex \\d+ sin signo');
  }

  // --- Topes (el corazón de B9): clamp en el parse, sin ejecutar ticks ---
  {
    // probe extremo: antes ?probe=1e9 colgaba el gate; ahora clamp.
    const h = parseProbeQuery('?probe=999999999');
    assert.equal(h.probe, PROBE_CAP, 'probe debe clampear a PROBE_CAP');
    // flash extremo: clamp a FLASH_CAP.
    assert.equal(parseProbeQuery('?flash=999999999').flash, FLASH_CAP);
    // steps: ambos extremos del clamp.
    assert.equal(parseProbeQuery('?steps=0').steps, 1);
    assert.equal(parseProbeQuery('?steps=99999').steps, RENDER_STEPS_CAP);
    // probe=0 es válido (0 ticks, no null).
    assert.equal(parseProbeQuery('?probe=0').probe, 0);
  }

  // --- campos: no finito se descarta a null (antes crash vía assertVec3) ---
  {
    assert.equal(parseProbeQuery(`?campos=${'9'.repeat(400)},0,0`).campos, null,
      '400 dígitos → Infinity → debe descartarse');
    assert.equal(parseProbeQuery('?campos=abc,0,0').campos, null);
    assert.deepEqual(parseProbeQuery('?campos=-0.5,2,3.25').campos, [-0.5, 2, 3.25]);
  }

  // --- Flags: shot/disk/phys/semántica cruda preservada ---
  {
    assert.equal(parseProbeQuery('?shot=0').shot, 0, 'shot=0 no activa');
    assert.equal(parseProbeQuery('?shot=1').shot, 1);
    assert.equal(parseProbeQuery('?disk=0').disk, 0);
    assert.equal(parseProbeQuery('?disk=2').disk, 1, 'disk≠0 activa');
    assert.equal(parseProbeQuery('?phys=7').phys, 7, 'phys crudo (consumidor decide)');
    assert.equal(parseProbeQuery('?phys=0').phys, 0);
  }

  // --- cam/preset: regex estricta ---
  {
    assert.equal(parseProbeQuery('?cam=orbit').cam, null, 'modo inválido → null');
    assert.equal(parseProbeQuery('?cam=free').cam, 'free');
    assert.equal(parseProbeQuery('?preset=5').preset, null, 'preset fuera de 1–4 → null');
    assert.equal(parseProbeQuery('?preset=0').preset, null);
    assert.equal(parseProbeQuery('?preset=4').preset, 4);
  }

  // --- Fronteras de regex: prefijo/sufijo exactos ---
  {
    assert.equal(parseProbeQuery('?xprobe=5').probe, null, 'prefijo parcial no matchea');
    assert.equal(parseProbeQuery('?probe=5x').probe, null, 'sufijo no dígito no matchea');
    assert.equal(parseProbeQuery('?probe=5&probe=7').probe, 5, 'primer match gana');
    assert.equal(parseProbeQuery('probe=5').probe, 5, 'query sin ? inicial (frontera ^)');
  }

  // --- Determinismo: misma entrada → misma salida (función pura) ---
  {
    const q = '?probe=3&campos=1,2,3&cam=free';
    assert.deepEqual(parseProbeQuery(q), parseProbeQuery(q));
  }

  // --- Paridad estructural: main.js migrado, sin regex de hooks residuales ---
  {
    const main = readFileSync(join(rootDir, 'src', 'frontend', 'main.js'), 'utf8');
    assert.ok(main.includes('parseProbeQuery'), 'main.js consume parseProbeQuery');
    assert.ok(!/probe=\(\\d\+\)/.test(main), 'main.js no debe re-declarar el regex de probe (B9/T6.3d)');
    assert.ok(!/campos=\(-/.test(main), 'main.js no debe re-declarar el regex de campos (B9/T6.3d)');
  }
}