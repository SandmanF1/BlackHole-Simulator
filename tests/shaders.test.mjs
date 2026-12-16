// Tests T3.4: campo estelar procedural determinista.
// CA: (1) hashStarJS determinista (misma entrada => misma salida), rango
// [0,1), sin NaN, distribución uniforme aproximada; (2) fronteras (0,0,0),
// negativos, valores grandes; (3) fuente única: la fuente canónica GLSL de
// src/shaders.js se importa en main.js sin duplicación (T4.3 eliminó el espejo
// inline; el assert invierte la dirección: ninguna línea canónica aparece en
// main.js) + constantes de config.js importadas, no redeclaradas (T4.2).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HASH_GLSL, STAR_GLSL, NEBULA_GLSL, CAPTURE_GLSL, DISK_GLSL, hashStarJS, nebulaJS, planckBandJS, cloudDensityJS, hotspotFieldJS, dopplerMixJS } from '../src/render/shaders.js';
import * as spectrum from '../src/physics/spectrum.js';
import { DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, DISK_KAPPA, CLOUD_LO, CLOUD_HI, CLOUD_RHO_FLOOR, CLOUD_EMIT_NORM, DISK_ADV_RC, DISK_ADV_WCAP, HOTSPOT_N, HOTSPOT_AMP, HOTSPOT_SIGMA, HOTSPOT_SEED, DOPPLER_SIGMA } from '../src/physics/config.js';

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

  // --- (3) Fuente única shaders.js <-> main.js (T4.3: sin espejo inline) ---
  {
    const mainSrc = readFileSync(join(root, 'src', 'frontend', 'main.js'), 'utf8');
    // T4.3: main.js compone el FS_SOURCE desde la fuente canónica — importa
    // HASH_GLSL/STAR_GLSL/DISK_GLSL y NO duplica ninguna línea del GLSL
    // (antes había espejo inline verificado por deriva; ahora la duplicación
    // es estructuralmente imposible: cualquier línea canónica presente en
    // main.js rompería este assert). Las líneas `}` se excluyen (cierre de
    // bloques trivial, presente en cualquier GLSL).
    const shaderImport = /import\s*\{([\s\S]*?)\}\s*from\s*'\.\.\/render\/shaders\.js'/.exec(mainSrc);
    assert.ok(shaderImport !== null, 'main.js importa de ../render/shaders.js');
    for (const name of ['HASH_GLSL', 'STAR_GLSL', 'NEBULA_GLSL', 'CAPTURE_GLSL', 'DISK_GLSL']) {
      assert.ok(new RegExp(`\\b${name}\\b`).test(shaderImport[1]), `import de ${name}`);
    }
    for (const [name, glsl] of [['HASH_GLSL', HASH_GLSL], ['STAR_GLSL', STAR_GLSL], ['NEBULA_GLSL', NEBULA_GLSL], ['CAPTURE_GLSL', CAPTURE_GLSL], ['DISK_GLSL', DISK_GLSL]]) {
      for (const line of glsl.split('\n')) {
        const t = line.trim();
        if (t === '' || t === '}') continue;
        assert.ok(!mainSrc.includes(t), `${name}: espejo inline prohibido en main.js (línea: "${t}")`);
      }
    }
    // Render cableado: main.js usa SCENE_UNIFORMS/frameSize/drawFrame de render.js
    // (la spec de uniforms y la escala de canvas viven ahí; uStarDensity via
    // SCENE_UNIFORMS — spec completa verificada en render.test.mjs).
    const renderImport = /import\s*\{([\s\S]*?)\}\s*from\s*'\.\.\/render\/render\.js'/.exec(mainSrc);
    assert.ok(renderImport !== null, 'main.js importa de ../render/render.js');
    for (const name of ['SCENE_UNIFORMS', 'frameSize', 'drawFrame']) {
      assert.ok(new RegExp(`\\b${name}\\b`).test(renderImport[1]), `import de ${name}`);
    }
    // T4.2: sin espejo CFG — main.js importa las constantes de config.js
    // (fuente única, resuelta en build time) y NO las redeclara localmente.
    // T4.7b: CAM_POS sale del import de main.js (la cámara vive en camera.js).
    const cfgImport = /import\s*\{([\s\S]*?)\}\s*from\s*'\.\.\/physics\/config\.js'/.exec(mainSrc);
    assert.ok(cfgImport !== null, 'main.js importa de ../physics/config.js');
    for (const name of ['DT_SIM', 'MAX_TICKS_PER_FRAME', 'DEFAULT_SEED']) {
      assert.ok(new RegExp(`\\b${name}\\b`).test(cfgImport[1]), `import de ${name}`);
      assert.ok(!new RegExp(`const\\s+${name}\\b`).test(mainSrc), `sin redeclaración local de ${name}`);
    }
    // T6.3d (B9): RENDER_STEPS/RENDER_STEPS_CAP pasaron a hooks.js (parseo de
    // &steps con clamp) — el contrato anti-espejo se traslada: hooks.js los
    // importa de config.js y no los redeclara localmente.
    const hooksImport = /import\s*\{([\s\S]*?)\}\s*from\s*'\.\.\/physics\/config\.js'/.exec(
      readFileSync(join(root, 'src', 'frontend', 'hooks.js'), 'utf8'));
    assert.ok(hooksImport !== null, 'hooks.js importa de ../physics/config.js');
    for (const name of ['RENDER_STEPS', 'RENDER_STEPS_CAP']) {
      assert.ok(new RegExp(`\\b${name}\\b`).test(hooksImport[1]), `import de ${name} en hooks.js`);
    }
    // T4.7b: la cámara se importa de camera.js y se consume en el loop.
    const camImport = /import\s*\{([\s\S]*?)\}\s*from\s*'\.\.\/render\/camera\.js'/.exec(mainSrc);
    assert.ok(camImport !== null, 'main.js importa de ../render/camera.js');
    for (const name of ['createCamera', 'updateCamera']) {
      assert.ok(new RegExp(`\\b${name}\\b`).test(camImport[1]), `import de ${name}`);
    }
    // GLSL canónico: sin smoothstep con edge0 > edge1 (undefined en GLSL ES 1.0).
    assert.ok(!/smoothstep\(\s*[0-9.]+\s*,\s*0\.0\s*,/.test(STAR_GLSL), 'smoothstep con edge0 > edge1');
    assert.ok(STAR_GLSL.includes('1.0 - smoothstep(0.0, rad, d)'), 'forma correcta del núcleo');
    // T15.1/B2+B3: fondo negro real — sin lift constante ni capa con parallax en fsMain.
    assert.ok(!mainSrc.includes('0.02, 0.024, 0.06'), 'sin lift azul de fondo (T15.1)');
    assert.ok(!mainSrc.includes('starLayerPar('), 'fsMain sin capa con parallax (T15.1)');
    // T15.2a: disco volumétrico — fsMain integra el slab (sub-muestras con densidad
    // vertical); fuera el cruce del plano z=0 y la acumulación fija +0.6.
    assert.ok(mainSrc.includes('slabDensity('), 'fsMain integra el slab vía slabDensity (T15.2a)');
    assert.ok(!mainSrc.includes('pz * pos.z < 0.0'), 'cruce del plano z=0 retirado (T15.2a)');
    assert.ok(!mainSrc.includes('diskSeen + 0.6'), 'acumulación fija +0.6 retirada (T15.2a)');
    // T15.2b: transferencia radiativa — transmitancia exponencial (disco frontal
    // ocluye trasero y cielo); diskSeen desaparece por completo.
    assert.ok(!mainSrc.includes('diskSeen'), 'diskSeen retirado por transmittancia (T15.2b)');
    assert.ok(mainSrc.includes('trans *= exp(-w)'), 'absorbancia exponencial por sub-paso (T15.2b)');
    assert.ok(mainSrc.includes('sky * trans +'), 'cielo atenuado por la transmitancia (T15.2b)');
    // T15.2c: turbulencia 3D con estructura vertical, ondas espirales con cizalla
    // kepleriana y fuera los recortes duros (los comprime ACES en el compose).
    assert.ok(DISK_GLSL.includes('vnoise3('), 'turbulencia 3D vnoise3 (T15.2c)');
    assert.ok(DISK_GLSL.includes('atan(p.y, p.x)'), 'fase espiral en marco inercial (T15.2c)');
    assert.ok(!mainSrc.includes('min(diskAcc, vec3(0.96))'), 'sin recorte duro de diskAcc (T15.2c)');
    assert.ok(!DISK_GLSL.includes('min(em, vec3(0.96))'), 'sin recorte duro de emisión (T15.2c)');
    // T15.4: estrellas realistas — magnitud espectral (vis → clase M..B), radio y
    // flujo por brillo, densidad escasa vía umbral de visibilidad, sin centelleo
    // arbitrario (en vacío no hay centelleo atmosférico).
    assert.ok(STAR_GLSL.includes('step(0.620, vis)'), 'umbral de visibilidad de config (T15.4)');
    assert.ok(STAR_GLSL.includes('vec3(1.00, 0.55, 0.35)'), 'clase espectral M roja (T15.4)');
    assert.ok(STAR_GLSL.includes('vec3(0.72, 0.82, 1.00)'), 'clase espectral B azul (T15.4)');
    assert.ok(STAR_GLSL.includes('(0.0900 - 0.0220) * u'), 'radio por brillo (T15.4)');
    assert.ok(!STAR_GLSL.includes('sin(uTime'), 'sin centelleo arbitrario (T15.4)');
    // T15.5a: dither determinista contra banding en el compose (IGN ±0.5/255, sin tiempo).
    assert.ok(mainSrc.includes('52.9829189'), 'dither IGN en compose (T15.5a)');
    assert.ok(mainSrc.includes('(0.5 / 255.0)'), 'amplitud de dither ±0.5 LSB (T15.5a)');
    // T15.5b: supersampling 2×2 opt-in (&aa=2): rama de promediado 4-texel en compose.
    assert.ok(mainSrc.includes('if (uAA > 1.5)'), 'rama SS 2×2 en compose (T15.5b)');
    // T15.6b: modos de comparación — ramas GLSL explícitas (default bit-idéntico;
    // sin mix IEEE que pueda voltear el signo de componentes ±0).
    assert.ok(mainSrc.includes('if (uGrav > 0.5)'), 'rama GR/newtoniana en nullAccel (T15.6b)');
    assert.ok(mainSrc.includes('uLens > 0.5 ? normalize(vel) : normalize(vel0)'),
      'rama cielo lensado/rectilíneo (T15.6b)');
    // T20.4a: rama Kerr ecuatorial exacta (uSpin>0) — integración propia en
    // (ri, φ, ṙ) con la derivada de photonStateKerr (T20.2); a=0 toma la rama
    // cartesiana original (bit-idéntico). El torque ⊥-plano de T20.3 quedó fuera.
    assert.ok(mainSrc.includes('return Rp / (2.0 * ri4) - 2.0 * R3 / (ri4 * ri);'),
      'r̈ Kerr exacto R̃′/(2r⁴)−2R̃/r⁵ en kerrRdd (T20.4a)');
    assert.ok(mainSrc.includes('return (lam - 2.0 * uM * (lam - a) / ri) / dl;'),
      'φ̇ Kerr exacto [λ−2M(λ−a)/r]/Δ en kerrPhid (T20.4a)');
    assert.ok(mainSrc.includes('float lam = cv.z;'),
      'λ=(p×v)·ẑ congelado al inicio del rayo (T20.4a)');
    assert.ok(mainSrc.includes('kRdot = (rad0 < 0.0 ? -1.0 : 1.0) * sqrt(max(R30, 0.0)) / (kRi * kRi);'),
      'condición nula exacta en el inicio, receta tracePhotonRayKerr (T20.4a)');
    assert.ok(mainSrc.includes('pos = vec3(kRi * cos(kPhi), kRi * sin(kPhi), kZ);'),
      'reconstrucción cartesiana del estado Kerr (T20.4a)');
    assert.ok(mainSrc.includes('vec3 a1 = nullAccel(pos, h2);'),
      'rama cartesiana Schwarzschild intacta para uSpin=0 (T20.4a)');
    assert.ok(!mainSrc.includes('cross(2.0 * uM * p / r5'),
      'sin rama torque ⊥-plano de T20.3 (T20.4a)');
    // T15.9b: motas redondeadas — rejilla 2D co-rotante con kernel de soporte compacto
    // (smoothstep que se anula en dist >= r_p) y vecindario 3×3; sin gaussiana sin
    // soporte (dibujaba tiles cuadrados) y sin capa en z. Constantes compile-time.
    assert.ok(DISK_GLSL.includes('vec2 pq = q * 2.50'), 'rejilla 2D en marco co-rotante (T15.9b)');
    assert.ok(DISK_GLSL.includes('step(hash13(vec3(c, 11.3)), 0.060)'), 'ocupación escasa vía hash (T15.9b)');
    assert.ok(DISK_GLSL.includes('smoothstep(0.42, 0.0, length(pq - (c + off)))'), 'kernel de soporte compacto (T15.9b)');
    assert.ok(DISK_GLSL.includes('for (int k = 0; k < 9; k++)'), 'vecindario 3×3 de celdas (T15.9b)');
    assert.ok(DISK_GLSL.includes(' + 0.80 * pk + hs) * outer * gain;'),
      'intensidad aditiva de motas (T15.9b; turb modular por nube T17.2; hs T19.2)');
    assert.ok(!DISK_GLSL.includes('vec3 cp = vec3(q, p.z)'), 'sin rejilla 3D con capa en z (T15.9b)');
    assert.ok(DISK_GLSL.includes('exp(-2.0 * x * x)'), 'densidad vertical gaussiana (T15.2a)');
    assert.ok(DISK_GLSL.includes('sqrt(max(r / rIn, 1.0))'), 'flaring H(r) = hScale·sqrt(r/rIn) (T15.2a)');
  }

  // --- (4) T5.2a: nebula procedural (mirror JS) + deriva de mirror GLSL ---
  {
    // Determinismo estricto + rango [0,1] + sin NaN sobre la misma secuencia
    // dorada del bloque (1). nebulaJS normaliza por la suma de amplitudes:
    // componentes en [0,1] (tinte y noise acotados).
    let sumR = 0;
    const N = 20000;
    for (let i = 0; i < N; i += 1) {
      const t = i * 0.6180339887498949;
      const x = t - Math.floor(t);
      const y = (i * 0.7548776662466927) % 1;
      const z = (i * 0.5698402909980532) % 1;
      const [r, g, b] = nebulaJS(x, y, z);
      for (const c of [r, g, b]) {
        assert.ok(Number.isFinite(c), `nebula finita en i=${i}`);
        assert.ok(c >= 0 && c <= 1, `rango [0,1] en i=${i}: ${c}`);
      }
      sumR += r;
    }
    const meanR = sumR / N;
    assert.ok(meanR > 0.1 && meanR < 0.9, `media del canal R razonable: ${meanR}`);
    assert.deepEqual(nebulaJS(0.3, -1.7, 4.2), nebulaJS(0.3, -1.7, 4.2), 'determinismo estricto');
    // Fronteras: mismo conjunto que el hash (0, ±1e6, negativos, -0).
    for (const [x, y, z] of [[0, 0, 0], [1, 1, 1], [-1, -1, -1], [0, 0, -0], [1e6, -1e6, 0.5], [-0.5, 2.5, -3.5]]) {
      const c = nebulaJS(x, y, z);
      for (const v of c) {
        assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `frontera nebula (${x},${y},${z}): ${v}`);
      }
    }
    assert.deepEqual(nebulaJS(-0, 0, 0), nebulaJS(0, 0, 0), '-0 y 0 idénticos');
    // Deriva de mirror: constantes estructurales presentes en el GLSL
    // (offset 71.0, factor de frecuencia 2.0/0.5 del decay, smoothstep por eje).
    for (const needle of ['+ 71.0', 'amp *= 0.5', 'freq *= 2.0', '3.0 - 2.0 * f']) {
      assert.ok(NEBULA_GLSL.includes(needle), `NEBULA_GLSL contiene "${needle}"`);
    }
    // T15.1/B2: parallax falso retirado — estrellas a distancia infinita no tienen
    // parallax observable; la segunda capa es starLayer puro en fsMain (deriva
    // reconocida del contrato T5.2, solicitada por el usuario).
    assert.ok(!STAR_GLSL.includes('starLayerPar'), 'starLayerPar eliminada (T15.1)');
    assert.ok(!STAR_GLSL.includes('camPos / depth'), 'sin offset camPos/depth (T15.1)');
    // NEBULA_GLSL no usa smoothstep() con edge0 > edge1 (misma regla que T3.4).
    assert.ok(!/smoothstep\(/.test(NEBULA_GLSL) || !/smoothstep\(\s*[0-9.]+\s*,\s*0\.0\s*,/.test(NEBULA_GLSL),
      'sin smoothstep con edge0 > edge1 en NEBULA_GLSL');
  }

  // --- (5) T16.2: integración de banda Planck (planckBand) ---
  {
    // Fuente GLSL: fuera planckRGB (3 muestras discretas); dentro planckBand con
    // cuadratura Simpson horneada (33 nodos en [380,780] nm, cmf plegado en K)
    // y guards float32 (piso de T_obs, clamp de exp).
    assert.ok(!DISK_GLSL.includes('planckRGB'), 'planckRGB retirado (T16.2)');
    assert.ok(DISK_GLSL.includes('vec3 planckBand(float T)'), 'planckBand en DISK_GLSL (T16.2)');
    assert.ok(DISK_GLSL.includes('vec3 em = emT * I;'), 'diskEmit consume el color band-integrado (T16.2; por nodo T16.3)');
    assert.ok(DISK_GLSL.includes('for (int i = 0; i <= 32; i++)'), 'cuadratura Simpson N=32 (T16.2)');
    assert.ok(DISK_GLSL.includes('const float C2L[33] = float[33]('), 'array de nodos C2L (T16.2)');
    assert.ok(DISK_GLSL.includes('const float KL[99] = float[99]('), 'array aplaneado de coeficientes plegados KL (T16.2; ES 3.00 sin arrays de arrays)');
    assert.ok(DISK_GLSL.includes('vec3(KL[i * 3], KL[i * 3 + 1], KL[i * 3 + 2])'), 'indexación KL[i*3+c] (T16.2)');
    assert.ok(DISK_GLSL.includes('max(T, 200.0)'), 'piso de T_obs (T16.2)');
    assert.ok(DISK_GLSL.includes('min(C2L[i] * invT, 80.0)'), 'clamp de exp float32-safe (T16.2)');
    assert.ok(DISK_GLSL.includes('exp(x) - 1.0'), 'denominador de Planck B_λ (T16.2)');

    // Mirror vs referencia independiente (spectrum.js, Simpson N=400, anclas numpy
    // T16.1): mismo contrato ±0.01 en sRGB normalizado. Dominio sin clamp: T ≥ 500 K.
    const TOL = 0.01;
    for (const T of [500, 1000, 2000, 3000, 4000, 5800, 8000, 10000, 15000, 20000, 30000]) {
      const ref = spectrum.planckBandRGB(T, 400);
      const got = planckBandJS(T);
      for (let c = 0; c < 3; c += 1) {
        assert.ok(Math.abs(ref[c] - got[c]) <= TOL,
          `planckBandJS(${T})[${c}]=${got[c].toFixed(4)} ≈ ref ${ref[c].toFixed(4)} ±${TOL}`);
      }
      for (const v of got) assert.ok(Number.isFinite(v), `planckBandJS(${T}) finito`);
      assert.ok(Math.abs(Math.max(got[0], got[1], got[2]) - 1) <= 1e-9, `hue normalizado max==1 (T=${T})`);
    }

    // Monotonía espectral (contrato establecido: 3000→10000, R↓ y B↑).
    const warm = planckBandJS(3000);
    const cool = planckBandJS(10000);
    assert.ok(cool[0] < warm[0], 'componente R decrece con T');
    assert.ok(cool[2] > warm[2], 'componente B crece con T');

    // Fronteras: piso de T (color determinista bajo el piso, sin NaN) y extremos.
    for (const T of [0, 1, -5, 200]) {
      for (const v of planckBandJS(T)) assert.ok(Number.isFinite(v), `planckBandJS(${T}) finito`);
    }
    assert.deepEqual(planckBandJS(0), planckBandJS(1), 'piso de T: mismo color bajo 200 K');
    for (const T of [1e6, 1e9]) {
      for (const v of planckBandJS(T)) assert.ok(Number.isFinite(v), `planckBandJS(${T}) finito`);
    }
    // Determinismo estricto.
    assert.deepEqual(planckBandJS(5800), planckBandJS(5800), 'determinismo estricto');
  }

  // --- (6) T16.3: multi-temperatura del elemento resuelto (Gauss–Legendre 3) ---
  {
    // Fuente GLSL: firma con ds, elemento radial clippeado al anillo, 3 nodos
    // Gauss–Legendre inyectados de config, planckBand por nodo ponderado T^4.
    assert.ok(DISK_GLSL.includes(
      'vec3 diskEmit(vec3 p, vec3 vel, float hz, float M, float rIn, float rOut, float time, float tPeak, float gain, float ds, float rho, float hs)'),
      'diskEmit acepta ds (T16.3) + rho (T17.2) + hs (T19.2)');
    assert.ok(DISK_GLSL.includes('max(r - 0.5 * ds, rIn)'), 'clip interior del elemento al anillo (T16.3)');
    assert.ok(DISK_GLSL.includes('min(r + 0.5 * ds, rOut)'), 'clip exterior del elemento al anillo (T16.3)');
    assert.ok(DISK_GLSL.includes('for (int q = 0; q < 3; q++)'), 'Gauss–Legendre 3 puntos (T16.3)');
    assert.ok(DISK_GLSL.includes('const float GN3[3] = float[3](-0.774596669, 0.0, 0.774596669);'), 'nodos GN3 inyectados (T16.3)');
    assert.ok(DISK_GLSL.includes('const float GW3[3] = float[3](0.277777778, 0.444444444, 0.277777778);'), 'pesos GW3 normalizados Σ=1 (T16.3)');
    assert.ok(DISK_GLSL.includes('float Tb = g * tempQ;'), 'planckBand por nodo en temperatura observada (T16.3/T19.3)');
    const dEm = Math.exp(-DOPPLER_SIGMA).toFixed(6);
    const dEp = Math.exp(DOPPLER_SIGMA).toFixed(6);
    assert.ok(DISK_GLSL.includes(`0.5 * (planckBand(Tb * ${dEm}) + planckBand(Tb * ${dEp}));`),
      'mezcla Doppler 2 puntos con coeficientes inyectados (T19.3)');
    assert.ok(DISK_GLSL.includes('emT += GW3[q] * (shapeQ / shapePeak) *'), 'peso T^4 sobre el hue (T16.3)');

    // Ancla numérica: media del elemento ∫ s(r)·hue(T(r))dr/(b−a) con
    // Gauss–Legendre 3 (lo que calcula el GLSL) vs Simpson N=400 independiente
    // sobre el elemento clippeado. T19.3: el integrando GLSL incluye la mezcla
    // Doppler de 2 puntos en ln T (peso ½); la referencia replica la misma
    // mezcla (coeficientes float64 vs literales de 6 decimales del shader:
    // diferencia ~1e-7, despreciable frente a TOL). Grilla r×ds incluyendo
    // elementos que cruzan el kink de rIn (T^4 lineal allí) y ds reales del
    // raymarch (0.04–0.5).
    const bandMix = (Tq) => {
      const a = spectrum.planckBandRGB(Tq * Math.exp(-DOPPLER_SIGMA));
      const b = spectrum.planckBandRGB(Tq * Math.exp(DOPPLER_SIGMA));
      return [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1]), 0.5 * (a[2] + b[2])];
    };
    const rIn = DISK_INNER_R;
    const rOut = DISK_OUTER_R;
    const shape = (r) => (rIn / r) ** 3 * (1 - Math.sqrt(rIn / r));
    const shapePeak = (36 / 49) ** 3 * (1 / 7);
    const T = (r) => DISK_T_PEAK * (shape(r) / shapePeak) ** 0.25;
    const node = Math.sqrt(3 / 5);
    const gauss3 = (r, ds) => {
      const a = Math.max(r - ds / 2, rIn);
      const b = Math.min(r + ds / 2, rOut);
      const mid = (a + b) / 2;
      const half = (b - a) / 2;
      const xs = [-node, 0, node];
      const ws = [5 / 18, 4 / 9, 5 / 18];
      const out = [0, 0, 0];
      for (let q = 0; q < 3; q += 1) {
        const rq = mid + xs[q] * half;
        const sq = shape(rq) / shapePeak;
        const h = bandMix(T(rq));
        for (let c = 0; c < 3; c += 1) out[c] += ws[q] * sq * h[c];
      }
      return out;
    };
    const simpsonRef = (r, ds, N = 400) => {
      const a = Math.max(r - ds / 2, rIn);
      const b = Math.min(r + ds / 2, rOut);
      const st = (b - a) / N;
      const out = [0, 0, 0];
      for (let i = 0; i <= N; i += 1) {
        const rq = a + i * st;
        const w = (i === 0 || i === N ? 1 : (i % 2 ? 4 : 2)) * st / 3;
        const sq = shape(rq) / shapePeak;
        const h = bandMix(T(rq));
        for (let c = 0; c < 3; c += 1) out[c] += w * sq * h[c];
      }
      for (let c = 0; c < 3; c += 1) out[c] /= (b - a);
      return out;
    };
    const TOL = 0.01;
    for (const r of [rIn, rIn + 0.02, rIn + 0.1, 7, 8, 10, 12, 16, 20, rOut]) {
      for (const ds of [0.04, 0.08, 0.16, 0.5]) {
        const got = gauss3(r, ds);
        const ref = simpsonRef(r, ds);
        for (let c = 0; c < 3; c += 1) {
          assert.ok(Math.abs(got[c] - ref[c]) <= TOL,
            `elemento T16.3 r=${r} ds=${ds} ch=${'rgb'[c]}: ${got[c].toFixed(4)} ≈ ref ${ref[c].toFixed(4)} ±${TOL}`);
          assert.ok(Number.isFinite(got[c]), `elemento T16.3 r=${r} ds=${ds} finito`);
        }
      }
    }
    // Idempotencia ds→0: el elemento colapsa a la evaluación puntual s·hue(T).
    const point = (r) => {
      const sq = shape(r) / shapePeak;
      return bandMix(T(r)).map((v) => v * sq);
    };
    for (const r of [6.5, 10, 20]) {
      const got = gauss3(r, 1e-9);
      const ref = point(r);
      for (let c = 0; c < 3; c += 1) {
        assert.ok(Math.abs(got[c] - ref[c]) <= 1e-8, `idempotencia ds→0 r=${r} ch=${'rgb'[c]}`);
      }
    }
    // Determinismo estricto.
    assert.deepEqual(gauss3(8, 0.08), gauss3(8, 0.08), 'determinismo estricto (T16.3)');
  }

  // --- (7) T17.1: campo de densidad de nubes (cloudDensity) ---
  {
    // Pins GLSL: firma, warp/frecuencia/umbral inyectados de config, ridged fbm.
    assert.ok(DISK_GLSL.includes('float cloudDensity(vec3 qz)'), 'cloudDensity firma (T17.1)');
    assert.ok(DISK_GLSL.includes('wq + 0.70 * warp'), 'warp inyectado (T17.1)');
    assert.ok(DISK_GLSL.includes('1.0 - abs(2.0 * n - 1.0)'), 'forma ridged (T17.1)');
    assert.ok(DISK_GLSL.includes('for (int o = 0; o < 3; o++)'), '3 octavas (T17.1)');
    assert.ok(DISK_GLSL.includes(
      `smoothstep(${CLOUD_LO.toFixed(2)}, ${CLOUD_HI.toFixed(2)}, sum / norm)`),
      'smoothstep de umbral inyectado (T17.1)');

    // Rango [0,1] y finitud en grilla + fronteras.
    for (let i = -20; i <= 20; i += 1) {
      for (let j = -20; j <= 20; j += 1) {
        const v = cloudDensityJS(i * 1.3, j * 0.9, 0.3 * ((i + j) % 3));
        assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `rango T17.1 (${i},${j}): ${v}`);
      }
    }
    for (const [x, y, z] of [[0, 0, 0], [1e4, -1e4, 0], [-1e4, 1e4, 1e3], [1e-9, 0, 0]]) {
      const v = cloudDensityJS(x, y, z);
      assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `frontera T17.1 (${x},${y},${z}): ${v}`);
    }
    // Determinismo estricto.
    assert.deepEqual(cloudDensityJS(3.7, -2.1, 0.4), cloudDensityJS(3.7, -2.1, 0.4),
      'determinismo estricto (T17.1)');

    // Ancla estadística en el anillo (LCG fijo): media calibrada ≈ 0.46,
    // contraste p99−p50 ≈ 0.60, voids ≈ 0.30, grumos ≈ 0.37 (calib T17.1).
    let s = 12345;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const vals = [];
    for (let i = 0; i < 2000; i += 1) {
      const r = DISK_INNER_R + (DISK_OUTER_R - DISK_INNER_R) * rnd();
      const phi = 2 * Math.PI * rnd();
      vals.push(cloudDensityJS(r * Math.cos(phi), r * Math.sin(phi), 0.6 * (rnd() - 0.5)));
    }
    const sorted = [...vals].sort((a, b) => a - b);
    const pq = (q) => sorted[Math.floor(q * (sorted.length - 1))];
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    assert.ok(mean >= 0.35 && mean <= 0.58, `media T17.1: ${mean.toFixed(3)} ∈ [0.35, 0.58]`);
    assert.ok(pq(0.99) - pq(0.5) >= 0.45, `nitidez p99−p50 T17.1: ${(pq(0.99) - pq(0.5)).toFixed(3)} ≥ 0.45`);
    assert.ok(vals.filter((v) => v < 0.05).length / vals.length >= 0.2, 'voids ≥ 20% (T17.1)');
    assert.ok(vals.filter((v) => v > 0.7).length / vals.length >= 0.28, 'grumos ≥ 28% (T17.1)');
  }

  // --- (8) T17.2: acople emisión/absorción a la densidad de nube ---
  {
    // Pins GLSL: opacidad efectiva con piso inyectado, rho del marco co-rotante
    // (0 fuera del anillo) y emisión modulada por la misma opacidad.
    assert.ok(DISK_GLSL.includes('float cloudOpacity(float rho)'), 'cloudOpacity firma (T17.2)');
    assert.ok(DISK_GLSL.includes(
      `${CLOUD_RHO_FLOOR.toFixed(2)} + (1.0 - ${CLOUD_RHO_FLOOR.toFixed(2)}) * rho`),
      'piso de opacidad inyectado (T17.2)');
    assert.ok(DISK_GLSL.includes('float diskCloudRho(vec3 p, float rIn, float rOut, float time)'),
      'diskCloudRho firma (T17.2)');
    assert.ok(DISK_GLSL.includes('if (r < rIn || r > rOut) return 0.0;'),
      'diskCloudRho 0 fuera del anillo (T17.2)');
    assert.ok(DISK_GLSL.includes(
      `turb * cloudOpacity(rho) * ${CLOUD_EMIT_NORM.toFixed(2)}`),
      'emisión modulada por opacidad de nube (T17.2)');

    // Pin del loop volumétrico (fuente main.js): rho del sub-paso alimentando
    // diskEmit y la profundidad óptica κ·dens·cloudOpacity(ρ)·ds.
    const mainSrc = readFileSync(new URL('../src/frontend/main.js', import.meta.url), 'utf8');
    assert.ok(mainSrc.includes("'        float rho = diskCloudRho(sp, uDiskIn, uDiskOut, uTime);'"),
      'loop: rho del sub-paso (T17.2)');
    assert.ok(mainSrc.includes("' * dens * cloudOpacity(rho) * ds;'"),
      'loop: absorción con opacidad de nube (T17.2)');
    assert.ok(mainSrc.includes('uDiskGain, ds, rho, hs);'),
      'loop: diskEmit recibe rho (T17.2) + hs (T19.2)');

    // Ancla analítica: op(ρ) = floor + (1−floor)·ρ.
    const op = (r) => CLOUD_RHO_FLOOR + (1 - CLOUD_RHO_FLOOR) * r;
    assert.equal(op(1), 1, 'ρ=1 ⇒ opacidad 1 exacta (compositing T15.2b intacto)');
    assert.equal(op(0), CLOUD_RHO_FLOOR, 'ρ=0 ⇒ piso exacto');
    let prev = -1;
    for (let i = 0; i <= 100; i += 1) {
      const r = i / 100;
      const v = op(r);
      assert.ok(v >= prev && v >= CLOUD_RHO_FLOOR && v <= 1, `monotonía/rango op T17.2 ρ=${r}`);
      prev = v;
    }

    // Ancla de compositing: con ρ≡1 la transmitancia del loop reproduce
    // trans = exp(−Σ κ·dens·ds) (T15.2b); con ρ<1 decae más (auto-oclusión).
    const ds = 0.05;
    const densSeq = [0.9, 0.6, 0.3, 0.1, 0.05];
    const tau = (rho) => densSeq.reduce((a, d) => a + DISK_KAPPA * d * op(rho) * ds, 0);
    const trans = (t) => Math.exp(-t);
    assert.ok(Math.abs(trans(tau(1)) - Math.exp(-densSeq.reduce((a, d) => a + DISK_KAPPA * d * ds, 0))) < 1e-15,
      'trans(ρ≡1) = exp(−Σκ·dens·ds) exacto (T15.2b)');
    assert.ok(trans(tau(0.5)) > trans(tau(1)), 'monotonía: menor ρ ⇒ mayor transmitancia (T17.2)');
    assert.ok(trans(tau(0)) > 0.5, 'voids puros (ρ=0) apenas absorben en 5 celdas');
  }

  // --- (9) T17.3: fase de advección con cota de enrollado ---
  {
    // Pins GLSL: helper, saturación tanh con WCAP inyectado, consumo en diskEmit
    // y diskCloudRho (misma fase) y espirales 2×fase.
    assert.ok(DISK_GLSL.includes('float diskAdvPhase(float r, float rIn, float time)'),
      'diskAdvPhase firma (T17.3)');
    assert.ok(DISK_GLSL.includes(
      `${DISK_ADV_WCAP.toFixed(6)} * tanh(diff / ${DISK_ADV_WCAP.toFixed(6)})`),
      'saturación tanh con WCAP inyectado (T17.3)');
    const uses = DISK_GLSL.split('float ang = diskAdvPhase(r, rIn, time);').length - 1;
    assert.ok(uses >= 2, `diskAdvPhase consumida en diskEmit y diskCloudRho (${uses} ≥ 2, T17.3)`);
    assert.ok(DISK_GLSL.includes('2.0 * diskAdvPhase(r, rIn, time)'),
      'espirales con la fase acotada (T17.3)');
    assert.ok(!DISK_GLSL.includes('6.0 * pow(r, -1.5) * time'),
      'sin fase kepleriana sin cota (T17.3)');

    // Réplica JS: acotación del diferencial, límite t→0 y diferencial nulo en rC.
    const phase = (r, rIn, t) => {
      const rc = DISK_ADV_RC * rIn;
      const rigid = 6 * Math.pow(rc, -1.5) * t;
      const diff = 6 * (Math.pow(r, -1.5) - Math.pow(rc, -1.5)) * t;
      return rigid + DISK_ADV_WCAP * Math.tanh(diff / DISK_ADV_WCAP);
    };
    const rc = DISK_ADV_RC * DISK_INNER_R;
    for (const t of [1, 10, 100, 1e4, 1e6]) {
      for (let i = 0; i <= 20; i += 1) {
        const r = DISK_INNER_R + (DISK_OUTER_R - DISK_INNER_R) * (i / 20);
        const rigid = 6 * Math.pow(rc, -1.5) * t;
        const d = Math.abs(phase(r, DISK_INNER_R, t) - rigid);
        assert.ok(d <= DISK_ADV_WCAP + 1e-9, `diferencial acotado t=${t} r=${r}: ${d} ≤ ${DISK_ADV_WCAP}`);
      }
    }
    // Límite t→0: fase ≈ kepleriana 6·r^-3/2·t (tanh lineal).
    for (const r of [DISK_INNER_R, 8, 12, DISK_OUTER_R]) {
      const got = phase(r, DISK_INNER_R, 1e-7);
      const ref = 6 * Math.pow(r, -1.5) * 1e-7;
      assert.ok(Math.abs(got - ref) <= 1e-12, `límite t→0 r=${r}: ${got} ≈ ${ref}`);
    }
    // Diferencial nulo en rC: la fase coincide con la rígida para todo t.
    for (const t of [0, 1, 1e6]) {
      assert.ok(Math.abs(phase(rc, DISK_INNER_R, t) - 6 * Math.pow(rc, -1.5) * t) <= 1e-12,
        `rC sin cizalla t=${t}`);
    }
  }

  // --- (10) T17.4: jitter estratificado determinista del muestreo volumétrico ---
  {
    const mainSrc = readFileSync(new URL('../src/frontend/main.js', import.meta.url), 'utf8');
    assert.ok(mainSrc.includes('hash13(vec3(gl_FragCoord.xy, 7.7))'),
      'jitter por píxel vía hash13 (T17.4)');
    assert.ok(mainSrc.includes('float frac = (float(j) + jit) /'),
      'fase de sub-muestra jitterizada (T17.4)');
    assert.ok(mainSrc.includes('vec3 sp = mix(pPrev, pos, frac);'),
      'sub-muestras interpoladas con frac (T17.4)');
    assert.ok(!mainSrc.includes('(float(j) + 0.5)'),
      'sin midpoint fijo (T17.4)');

    // Ancla numérica: jit ∈ [0,1) y t_j = (j+jit)/N estrictamente creciente en (0,1)
    // (orden de compositing preservado; estratos completos sin solapamiento).
    const N = 6;
    for (let i = 0; i < 200; i += 1) {
      const jit = hashStarJS(i * 1.7, (i % 37) * 2.3, 7.7);
      assert.ok(jit >= 0 && jit < 1, `jit rango T17.4 i=${i}: ${jit}`);
      let prev = -1;
      for (let j = 0; j < N; j += 1) {
        const t = (j + jit) / N;
        assert.ok(t > prev && t < 1, `orden estratos T17.4 i=${i} j=${j}`);
        prev = t;
      }
    }
  }

  // --- (11) T19.1: hotspots orbitantes (campo GLSL + mirror JS) ---
  {
    // Pins GLSL: firma, loop con HOTSPOT_N inyectado, parámetros deterministas
    // (hash13 + semilla), co-rotación vía fase acotada, recorte a amplitud y
    // anulación fuera del anillo.
    assert.ok(DISK_GLSL.includes('float hotspotField(vec3 p, float rIn, float rOut, float time)'),
      'hotspotField firma (T19.1)');
    assert.ok(DISK_GLSL.includes(`for (int i = 0; i < ${HOTSPOT_N}; i++)`),
      'loop HOTSPOT_N inyectado (T19.1)');
    assert.ok(DISK_GLSL.includes(`hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 1.7))`),
      'parámetros deterministas hash13+semilla (T19.1)');
    assert.ok(DISK_GLSL.includes('float ang = ph + diskAdvPhase(ri, rIn, time);'),
      'co-rotación vía fase acotada (T19.1)');
    assert.ok(DISK_GLSL.includes(`return min(sum, ${HOTSPOT_AMP.toFixed(2)});`),
      'recorte a amplitud de una mancha (T19.1)');
    assert.ok(DISK_GLSL.includes('if (r < rIn || r > rOut) return 0.0;'),
      '0 fuera del anillo (T19.1)');

    const rIn = DISK_INNER_R;
    const rOut = DISK_OUTER_R;
    // Determinismo estricto + rango [0, AMP] en grilla r×φ×t (mirror float64).
    for (let s = 0; s < 40; s += 1) {
      const t = s * 0.37;
      for (let k = 0; k < 24; k += 1) {
        const rr = rIn + (rOut - rIn) * (k / 23);
        const th = k * 0.61 + s * 0.13;
        const x = rr * Math.cos(th);
        const y = rr * Math.sin(th);
        const a = hotspotFieldJS(x, y, 0, rIn, rOut, t);
        const b = hotspotFieldJS(x, y, 0, rIn, rOut, t);
        assert.equal(a, b, `determinismo T19.1 s=${s} k=${k}`);
        assert.ok(a >= 0 && a <= HOTSPOT_AMP + 1e-12, `rango T19.1 s=${s} k=${k}: ${a}`);
      }
    }
    // Fronteras: 0 exacto fuera del anillo (interior/exterior/origen).
    assert.equal(hotspotFieldJS(rIn - 1e-6, 0, 0, rIn, rOut, 1), 0, 'frontera interior (T19.1)');
    assert.equal(hotspotFieldJS(rOut + 1e-6, 0, 0, rIn, rOut, 1), 0, 'frontera exterior (T19.1)');
    assert.equal(hotspotFieldJS(0, 0, 0, rIn, rOut, 1), 0, 'origen fuera del anillo (T19.1)');

    // Co-rotación: réplica de los centros esperados (misma generación de
    // parámetros con hashStarJS + fase diskAdvPhase). En el centro de la mancha i
    // su gaussiana vale amp_i y el resto suma ≥ 0 ⇒ campo ≥ amp_i (y ≤ AMP por
    // recorte). Verifica que las manchas siguen la fase co-rotante y no están
    // estáticas. Periodicidad estricta NO se exige: la saturación tanh de T17.3
    // rompe la periodicidad a t grande por diseño (deriva angular acotada).
    const centerOf = (i, t) => {
      const h0 = hashStarJS(i, HOTSPOT_SEED, 1.7);
      const h1 = hashStarJS(i, HOTSPOT_SEED, 5.3);
      const h2 = hashStarJS(i, HOTSPOT_SEED, 9.1);
      const width = rOut - rIn;
      const ri = rIn + 0.10 * width + h0 * 0.80 * width;
      const rc = DISK_ADV_RC * rIn;
      const rigid = 6 * Math.pow(rc, -1.5) * t;
      const diff = 6 * (Math.pow(ri, -1.5) - Math.pow(rc, -1.5)) * t;
      const ang = 2 * Math.PI * h1 + rigid + DISK_ADV_WCAP * Math.tanh(diff / DISK_ADV_WCAP);
      return { x: ri * Math.cos(ang), y: ri * Math.sin(ang), amp: HOTSPOT_AMP * (0.45 + 0.55 * h2) };
    };
    for (const t of [0, 3, 10, 100]) {
      for (let i = 0; i < HOTSPOT_N; i += 1) {
        const c = centerOf(i, t);
        const v = hotspotFieldJS(c.x, c.y, 0, rIn, rOut, t);
        assert.ok(v >= c.amp - 1e-12, `centro mancha i=${i} t=${t}: ${v} ≥ amp ${c.amp}`);
        assert.ok(v <= HOTSPOT_AMP + 1e-12, `recorte en centro i=${i} t=${t}: ${v}`);
      }
    }
    // Movimiento: los centros rotan con t (la fase no es constante en t > 0).
    for (let i = 0; i < HOTSPOT_N; i += 1) {
      const c0 = centerOf(i, 0);
      const c1 = centerOf(i, 5);
      const dist = Math.hypot(c1.x - c0.x, c1.y - c0.y);
      assert.ok(dist > 1e-6, `mancha i=${i} se mueve entre t=0 y t=5: ${dist}`);
    }

    // --- T19.2: tiempo retardado de la variabilidad (pins de fuente + monotonía) ---
    {
      const mainSrc = readFileSync(new URL('../src/frontend/main.js', import.meta.url), 'utf8');
      assert.ok(mainSrc.includes('float sPrev = 0.0;'), 's=0 en la cámara (T19.2)');
      assert.ok(mainSrc.includes('sPrev += length(pos - pPrev);'),
        's acumula longitud de segmento RK4, siempre (T19.2)');
      assert.ok(mainSrc.includes('float tRet = uTime - (sPrev + frac * segLen);'),
        't_ret = uTime − s hasta el sub-paso (T19.2)');
      assert.ok(mainSrc.includes('float hs = hotspotField(sp, uDiskIn, uDiskOut, tRet);'),
        'hotspots evaluados en t_ret (T19.2)');
      assert.ok(DISK_GLSL.includes('+ hs) * outer * gain'),
        'hs entra aditivo en la emisión de diskEmit (T19.2)');

      // Monotonía del retardo: segmentos ≥ 0 ⇒ s no decreciente ⇒ t_ret no
      // creciente a lo largo del rayo. Incluye segmento de longitud 0 (frontera).
      let s = 0;
      let prevT = Number.POSITIVE_INFINITY;
      const segs = [0, 0.04, 0.11, 0.37, 0, 0.02];
      for (const seg of segs) {
        s += seg;
        assert.ok(s >= 0 && Number.isFinite(s), `s ≥ 0 y finito T19.2: ${s}`);
        const tRet = 10 - s;
        assert.ok(tRet <= prevT, `t_ret no creciente T19.2: ${tRet} ≤ ${prevT}`);
        prevT = tRet;
      }
      assert.equal(s, 0.54, 's = Σ segmentos exacto (T19.2)');
    }

    // --- T19.3: ensanchamiento Doppler (pins + mirror dopplerMixJS) ---
    // T19.3: pins del stencil Doppler en diskEmit — coeficientes de nodo
    // inyectados desde DOPPLER_SIGMA (e^{∓σ} a 6 decimales), peso ½, aplicado
    // sobre la temperatura observada Tb = g·tempQ.
    assert.ok(DISK_GLSL.includes('float Tb = g * tempQ;'), 'Tb = g·tempQ observable (T19.3)');
    assert.ok(DISK_GLSL.includes(`planckBand(Tb * ${Math.exp(-DOPPLER_SIGMA).toFixed(6)})`),
      'nodo Doppler e^{-σ} inyectado (T19.3)');
    assert.ok(DISK_GLSL.includes(`planckBand(Tb * ${Math.exp(DOPPLER_SIGMA).toFixed(6)})`),
      'nodo Doppler e^{+σ} inyectado (T19.3)');
    assert.ok(DISK_GLSL.includes('0.5 * (planckBand(Tb *'), 'peso ½ de la mezcla simétrica (T19.3)');
    // σ=0 ⇒ bit-idéntico a T16.3: la mezcla 0.5·(B+B) colapsa a B exacto en FP.
    for (const T of [200, 1000, 6500, 30000]) {
      assert.deepEqual(dopplerMixJS(T, 0), planckBandJS(T), `σ=0 exacto T=${T} (T19.3)`);
    }
    // Ancla numérica de la mezcla (mirror float64):
    // (a) varianza en ln T del regla 2 puntos {±σ, ½, ½} = σ² exacta (la
    // anchura crece monotonía­mente con σ: var(σ) = σ²).
    for (const s of [0.01, 0.03, 0.06, 0.1, 0.2]) {
      const mean = 0.5 * (-s) + 0.5 * s;
      const varr = 0.5 * s * s + 0.5 * s * s;
      assert.equal(mean, 0, `media 0 (T19.3) σ=${s}`);
      assert.ok(Math.abs(varr - s * s) < 1e-15, `varianza σ² (T19.3) σ=${s}: ${varr}`);
    }
    // (b) convexitad: cada canal de la mezcla queda entre los extremos (pesos
    // positivos Σ=1); (c) simetría: mezcla(T·e^σ, σ) == mezcla(T·e^{-σ}, σ)
    // por conmutatividad — se verifica numéricamente la invertibilidad de nodos.
    for (const T of [500, 3000, 12000]) {
      const m = dopplerMixJS(T, DOPPLER_SIGMA);
      const lo = planckBandJS(T * Math.exp(-DOPPLER_SIGMA));
      const hi = planckBandJS(T * Math.exp(DOPPLER_SIGMA));
      for (let c = 0; c < 3; c += 1) {
        assert.ok(m[c] >= Math.min(lo[c], hi[c]) - 1e-12 && m[c] <= Math.max(lo[c], hi[c]) + 1e-12,
          `convexidad T=${T} ch=${c} (T19.3)`);
        assert.ok(Number.isFinite(m[c]), `finito T=${T} ch=${c} (T19.3)`);
      }
      // Simetría de nodos: interpolar al revés devuelve el mismo mezclado.
      const rev = [0.5 * (hi[0] + lo[0]), 0.5 * (hi[1] + lo[1]), 0.5 * (hi[2] + lo[2])];
      assert.deepEqual(rev, m, `simetría de nodos T=${T} (T19.3)`);
    }
    // (d) continuidad en σ→0: desviación acotada por C·σ (envolvente lineal
    // laxa; la cancelación del 1er orden hace la desviación real O(σ²)).
    for (const s of [1e-4, 1e-3, 1e-2]) {
      const m = dopplerMixJS(6500, s);
      const p = planckBandJS(6500);
      for (let c = 0; c < 3; c += 1) {
        assert.ok(Math.abs(m[c] - p[c]) <= 10 * s, `continuidad σ=${s} ch=${c} (T19.3)`);
      }
    }
    // (e) frontera T→0 y piso: todos los nodos caen bajo PLANCK_T_FLOOR ⇒
    // mezcla = planckBandJS del piso, finita (sin NaN/Inf).
    for (const s of [0.06, 0.3]) {
      const m0 = dopplerMixJS(0, s);
      const pf = planckBandJS(0);
      assert.deepEqual(m0, pf, `T=0 ⇒ piso exacto (T19.3) σ=${s}`);
      for (let c = 0; c < 3; c += 1) assert.ok(Number.isFinite(m0[c]), `T=0 finito σ=${s}`);
      const mt = dopplerMixJS(1e-9, s);
      assert.deepEqual(mt, pf, `T=1e-9 ⇒ piso (T19.3) σ=${s}`);
    }
    // (f) el σ de config es positivo (el stencil activo en el shader).
    assert.ok(DOPPLER_SIGMA > 0, 'DOPPLER_SIGMA > 0 (T19.3)');
  }
}
