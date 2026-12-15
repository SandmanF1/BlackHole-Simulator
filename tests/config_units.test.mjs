// Tests T1.1: config.js (anclas físicas) + units.js (conversión sin deriva, fail-fast, lint A1).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cfg from '../src/config.js';
import * as units from '../src/units.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

export default function () {
  // Anclas físicas Schwarzschild (M = 1 -> r_s = 2).
  assert.equal(cfg.M, 1);
  assert.equal(cfg.RS, 2 * cfg.M);
  assert.equal(cfg.PHOTON_SPHERE, 1.5 * cfg.RS);
  assert.equal(cfg.ISCO, 3 * cfg.RS);
  assert.ok(Math.abs(cfg.B_CRIT - Math.sqrt(27) * cfg.M) < 1e-12);
  // B6/T6.3a: pines ABSOLUTOS de las anclas AGENTS.md (r_s=2M, esfera de
  // fotones 3M, ISCO 6M). Si M dejara de ser 1 o una constante se re-deriva
  // mal, estos pines rompen el build (contrato M=1 inamovible en config.js).
  assert.equal(cfg.RS, 2);
  assert.equal(cfg.PHOTON_SPHERE, 3 * cfg.M);
  assert.equal(cfg.ISCO, 6 * cfg.M);
  assert.equal(cfg.PHOTON_SPHERE, 3);
  assert.equal(cfg.ISCO, 6);
  assert.equal(cfg.DT_SIM, 1 / 120);

  // T14.3 (Hito 14): retirado el dominio del anillo sintético (RING_GAIN/RING_WIDTH_M);
  // el anillo n=1 emerge de la geodésica real (bug B13). PHOTON_SPHERE se conserva (gravity.js).
  // T14.2: dominio del paso adaptativo del fotón: COEFF > 0 y 0 < MIN <= MAX.
  assert.ok(cfg.RENDER_DT_COEFF > 0, `RENDER_DT_COEFF inválido: ${cfg.RENDER_DT_COEFF}`);
  assert.ok(cfg.RENDER_DT_MIN > 0 && cfg.RENDER_DT_MIN <= cfg.RENDER_DT_MAX,
    `RENDER_DT_MIN/MAX inválidos: ${cfg.RENDER_DT_MIN}/${cfg.RENDER_DT_MAX}`);
  // T14.4: dominio de la escala física del disco NT.
  assert.ok(cfg.DISK_T_PEAK > 0 && Number.isFinite(cfg.DISK_T_PEAK), `DISK_T_PEAK inválido: ${cfg.DISK_T_PEAK}`);
  assert.ok(cfg.DISK_GAIN > 0 && cfg.DISK_GAIN <= 1, `DISK_GAIN fuera de (0,1]: ${cfg.DISK_GAIN}`);
  // T11.2a: tasa de cámara por tecla (px-equivalente/s) finita y positiva.
  assert.ok(Number.isFinite(cfg.CAM_KEY_RATE) && cfg.CAM_KEY_RATE > 0, `CAM_KEY_RATE inválido: ${cfg.CAM_KEY_RATE}`);

  // Todas las constantes numéricas de config son finitas.
  for (const [k, v] of Object.entries(cfg)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `config.${k} no es finito`);
  }

  // B7/T6.3b: pin de la superficie de exports de units.js (contrato KEEP+contrato
  // en la cabecera de units.js). Añadir/quitar/renombrar un export rompe este
  // test hasta que el contrato y la lista se actualicen juntos.
  {
    const unitsSrc = readFileSync(join(srcDir, 'units.js'), 'utf8');
    const exported = [...unitsSrc.matchAll(/^export function ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]).sort();
    assert.deepEqual(exported, [
      'convert', 'geomToKm', 'geomToSeconds', 'kmPerGeomUnit',
      'kmToGeom', 'makePixelScale', 'secondsPerGeomUnit', 'secondsToGeom',
    ], 'superficie de exports de units.js diverge del contrato (B7/T6.3b)');
  }

  // Conversión ida y vuelta sin deriva (< 1e-9 relativo).
  const mass = 4.3e6; // masas solares (referencia Sgr A*)
  for (const x of [0.5, 1, 2, 3, 27, 1000]) {
    assert.ok(Math.abs(units.kmToGeom(units.geomToKm(x, mass), mass) - x) < 1e-9, `roundtrip km x=${x}`);
    assert.ok(Math.abs(units.secondsToGeom(units.geomToSeconds(x, mass), mass) - x) < 1e-9, `roundtrip s x=${x}`);
    assert.ok(Math.abs(units.convert(units.convert(x, 'geom', 'km', mass), 'km', 'geom', mass) - x) < 1e-9);
    assert.ok(Math.abs(units.convert(units.convert(x, 'geot', 's', mass), 's', 'geot', mass) - x) < 1e-9);
  }

  // Escala de píxeles: ida y vuelta exacta en potencia de 2.
  const scale = units.makePixelScale(64);
  assert.equal(scale.toPx(scale.fromPx(123.5)), 123.5);

  // Fail-fast: unidades desconocidas, dimensiones incompatibles, valores/masas inválidos.
  assert.throws(() => units.convert(1, 'geom', 'parsec'), /desconocida/);
  assert.throws(() => units.convert(1, 'lightyear', 'km'), /desconocida/);
  assert.throws(() => units.convert(1, 'geom', 's'), /incompatibles/);
  assert.throws(() => units.geomToKm(Number.NaN), /finito/);
  assert.throws(() => units.geomToKm(1, 0), /massSun/);
  assert.throws(() => units.makePixelScale(-3), /> 0/);

  // Lint A1: sin identificadores DOM/WebGL en la capa pura.
  const domTokens = ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL', 'HTMLElement'];
  for (const f of ['config.js', 'units.js']) {
    const text = readFileSync(join(srcDir, f), 'utf8');
    for (const tok of domTokens) {
      assert.ok(!text.includes(tok), `${f} contiene token DOM prohibido: ${tok}`);
    }
  }
}
