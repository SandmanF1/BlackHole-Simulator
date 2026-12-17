// Tests W2.2: fuentes WGSL de escena y post-proceso (src/render/wgsl.js).
// Contrato: shaders modulares con struct uniform derivado de gpu.js, bindings
// explícitos, constantes de config inyectadas, sin tokens GLSL residuales y
// constructores deterministas (misma entrada -> mismos bytes).
import assert from 'node:assert/strict';
import * as w from '../../src/render/wgsl.js';
import { SCENE_UNIFORMS } from '../../src/render/render.js';
import { DISK_INNER_R, DISK_OUTER_R, HDR_BLOOM_SIGMA } from '../../src/physics/config.js';

export default function wgslTests() {
  const scene = w.buildSceneWGSL();
  assert.ok(scene.length > 5000, 'escena WGSL no vacía');
  assert.ok(scene.includes('struct SceneUniforms {'));
  for (const name of Object.keys(SCENE_UNIFORMS)) {
    assert.ok(scene.includes(`${name}:`), `struct incluye ${name}`);
  }
  assert.ok(scene.includes('@group(0) @binding(0) var<uniform> U: SceneUniforms;'));
  assert.ok(scene.includes('@vertex fn vs('));
  assert.ok(scene.includes('@fragment fn fs('));
  for (const fn of ['hash13', 'starLayer', 'nebula', 'stretchNdc', 'redshiftDisk',
    'vnoise2', 'fbm2', 'vnoise3', 'swirl3', 'cloudDensity', 'cloudOpacity',
    'diskAdvPhase', 'diskCloudRho', 'hotspotField', 'planckBand', 'slabDensity',
    'diskEmit', 'nullAccel', 'kerrRdd', 'kerrPhid']) {
    assert.ok(scene.includes(`fn ${fn}(`), `función WGSL ${fn} presente`);
  }
  for (const tok of ['gl_FragCoord', 'outColor', '#version', 'uniform ', 'texture(', 'vec3 ', 'float ']) {
    assert.ok(!scene.includes(tok), `sin token GLSL residual: ${tok}`);
  }
  assert.ok(scene.includes('U.uCamBasis * vec3<f32>(ndc, U.uFocal)'));
  assert.ok(scene.includes('select(1.0, -1.0, rad0 < 0.0)'));
  assert.ok(scene.includes('select(diskAcc, vec3<f32>(0.0), captured > 0.5)'));
  assert.ok(scene.includes('@builtin(position) frag: vec4<f32>'));
  assert.equal(scene, w.buildSceneWGSL(), 'buildSceneWGSL determinista');

  // Módulos WGSL exportados no vacíos y con bindings/ entrypoints coherentes.
  assert.ok(w.HASH_WGSL.includes('fn hash13'));
  assert.ok(w.STAR_WGSL.includes('fn starLayer'));
  assert.ok(w.NEBULA_WGSL.includes('fn nebula'));
  assert.ok(w.CAPTURE_WGSL.includes('fn redshiftDisk'));
  assert.ok(w.DISK_WGSL.includes('fn diskEmit'));
  assert.ok(w.NULL_ACCEL_WGSL.includes('fn kerrRdd'));
  assert.ok(w.SCENE_FS_WGSL.includes('@fragment fn fs'));
  assert.ok(w.POST_VS_WGSL.includes('@vertex fn vs'));

  const bright = w.buildBrightWGSL();
  assert.ok(bright.includes('struct BrightUniforms {'));
  assert.ok(bright.includes('@binding(0) var<uniform> B: BrightUniforms;'));
  assert.ok(bright.includes('@binding(1) var uScene: texture_2d<f32>;'));
  assert.ok(bright.includes('@binding(2) var uSamp: sampler;'));
  assert.ok(bright.includes('textureSample(uScene, uSamp, in.uv)'));

  const blur = w.buildBlurWGSL();
  assert.ok(blur.includes('struct BlurUniforms {'));
  assert.ok(blur.includes('uStep: vec2<f32>,'));
  assert.ok(blur.includes('4.0 * B.uStep'));
  const s2 = 2 * HDR_BLOOM_SIGMA * HDR_BLOOM_SIGMA;
  let wsum = 0;
  let w0 = 0;
  for (let k = 0; k <= 4; k += 1) {
    const v = Math.exp(-(k * k) / s2);
    if (k === 0) w0 = v;
    wsum += k === 0 ? v : 2 * v;
  }
  assert.ok(blur.includes((w0 / wsum).toFixed(7)), 'peso central de blur desde config');

  const compose = w.buildComposeWGSL();
  assert.ok(compose.includes('struct ComposeUniforms {'));
  assert.ok(compose.includes('@binding(1) var uScene: texture_2d<f32>;'));
  assert.ok(compose.includes('@binding(2) var uBloom: texture_2d<f32>;'));
  assert.ok(compose.includes('@binding(3) var uSamp: sampler;'));
  assert.ok(compose.includes('fn aces('));
  assert.ok(compose.includes('if (C.uAA > 1.5)'));
  assert.ok(compose.includes('0.5 / 255.0'));
  assert.equal(w.buildBrightWGSL(), bright);
  assert.equal(w.buildBlurWGSL(), blur);
  assert.equal(w.buildComposeWGSL(), compose);
  assert.deepEqual(Object.keys(w.BRIGHT_SPEC), ['uThreshold', 'uKnee']);
  assert.deepEqual(Object.keys(w.BLUR_SPEC), ['uStep']);
  assert.deepEqual(Object.keys(w.COMPOSE_SPEC), ['uStrength', 'uExposure', 'uSceneTexel', 'uAA']);
  // Los especs son exactamente los usados por el shader (layout compartido).
  assert.ok(bright.includes('uThreshold: f32,') && bright.includes('uKnee: f32,'));
  assert.ok(compose.includes('uStrength: f32,') && compose.includes('uExposure: f32,'));
  assert.ok(compose.includes('uSceneTexel: vec2<f32>,') && compose.includes('uAA: f32,'));
  // Constantes del anillo/dominio inyectadas desde config (sin hardcode drift).
  assert.ok(w.DISK_WGSL.includes('pow(rc, -1.5)'));
  assert.equal(DISK_INNER_R, 6);
  assert.equal(DISK_OUTER_R, 24);
}
