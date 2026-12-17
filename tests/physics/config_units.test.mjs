// Tests T1.1: config.js (anclas físicas) + units.js (conversión sin deriva, fail-fast, lint A1).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cfg from '../../src/physics/config.js';
import * as units from '../../src/physics/units.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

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
    const unitsSrc = readFileSync(join(srcDir, 'physics', 'units.js'), 'utf8');
    const exported = [...unitsSrc.matchAll(/^export function ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]).sort();
    assert.deepEqual(exported, [
      'convert', 'diskTempK', 'geomToKm', 'geomToSeconds', 'kmPerGeomUnit',
      'kmToGeom', 'makePixelScale', 'rsKm', 'secondsPerGeomUnit',
      'secondsToGeom', 'shadowDiamUas',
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

  // T15.5b: preset de supersampling — default 1 (gate-safe), tope 2.
  assert.equal(cfg.AA_SUPERSAMPLE_DEFAULT, 1);
  assert.equal(cfg.AA_SUPERSAMPLE_MAX, 2);

  // T15.9b: motas del disco — constantes en dominio válido (radio < 0.5 ⇒ soporte compacto).
  assert.ok(cfg.PARTICLE_SCALE > 0 && cfg.PARTICLE_SCALE < 10, 'PARTICLE_SCALE en (0,10)');
  assert.ok(cfg.PARTICLE_OCC > 0 && cfg.PARTICLE_OCC < 1, 'PARTICLE_OCC en (0,1)');
  assert.ok(cfg.PARTICLE_RADIUS > 0 && cfg.PARTICLE_RADIUS < 0.5, 'PARTICLE_RADIUS en (0,0.5)');
  assert.ok(cfg.PARTICLE_AMP > 0, 'PARTICLE_AMP > 0');

  // T15.3: unidades físicas de display — anclas validadas con sympy (CODATA 2018)
  // antes de codificar: r_s(Sun) = 2.953250077 km; sombra Sgr A* ≈ 53 µas
  // (EHT 48.7±7), M87* ≈ 40 µas; T ∝ M^-1/4 anclada al pico NT en 10 M☉.
  {
    assert.equal(units.MASS_PRESETS.length, 3);
    assert.ok(Object.isFrozen(units.MASS_PRESETS));
    for (const p of units.MASS_PRESETS) {
      assert.ok(Object.isFrozen(p) && p.mSolar > 0 && p.distKpc > 0, `preset inválido ${p.id}`);
    }
    assert.ok(Math.abs(units.rsKm(1) - 2.953250077) < 1e-6, `rsKm(1): ${units.rsKm(1)}`);
    assert.equal(units.diskTempK(10), cfg.DISK_T_PEAK, 'ancla T en 10 M☉');
    assert.ok(Math.abs(units.diskTempK(4.3e6) - 253.8) < 0.5, `T Sgr A*: ${units.diskTempK(4.3e6)}`);
    assert.ok(Math.abs(units.diskTempK(6.5e9) - 40.7) < 0.5, `T M87*: ${units.diskTempK(6.5e9)}`);
    const uSgra = units.shadowDiamUas(4.3e6, 8.28);
    assert.ok(uSgra > 45 && uSgra < 60, `sombra Sgr A* ${uSgra} µas fuera de EHT±error`);
    const uM87 = units.shadowDiamUas(6.5e9, 1.68e4);
    assert.ok(uM87 > 35 && uM87 < 48, `sombra M87* ${uM87} µas`);
    assert.ok(uSgra > units.shadowDiamUas(10, 8.28), 'monótona en masa');
    assert.throws(() => units.shadowDiamUas(10, 0), /> 0/);
    assert.throws(() => units.shadowDiamUas(10, Number.NaN), /finito/);
    assert.throws(() => units.rsKm(-1), /massSun/);
  }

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
    const text = readFileSync(join(srcDir, 'physics', f), 'utf8');
    for (const tok of domTokens) {
      assert.ok(!text.includes(tok), `${f} contiene token DOM prohibido: ${tok}`);
    }
  }
}
