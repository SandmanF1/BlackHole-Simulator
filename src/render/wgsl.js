// Fuentes WGSL canónicas de la escena y post-proceso (W2.2) + constructores de
// struct uniform desde el layout de gpu.js. Módulo puro: WGSL como texto.
import {
  STAR_VIS_MIN as STAR_MIN, STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_AMP_MIN,
  PARTICLE_SCALE, PARTICLE_OCC, PARTICLE_RADIUS, PARTICLE_AMP,
  VIS_BAND_MIN_NM, VIS_BAND_MAX_NM, PLANCK_QUAD_N, PLANCK_T_FLOOR,
  PLANCK_X_CLAMP, PLANCK_NORM_FLOOR, DISK_TEMP_NODE, DISK_TEMP_W_EDGE,
  DISK_TEMP_W_MID, CLOUD_FREQ, CLOUD_WARP, CLOUD_LO, CLOUD_HI,
  CLOUD_RHO_FLOOR, CLOUD_EMIT_NORM, DISK_ADV_RC, DISK_ADV_WCAP,
  HOTSPOT_N, HOTSPOT_AMP, HOTSPOT_SIGMA, HOTSPOT_SEED, DOPPLER_SIGMA,
  H_PLANCK, C_LIGHT, K_BOLTZ, RENDER_DT_COEFF, RENDER_DT_MIN, RENDER_DT_MAX,
  DISK_ZMAX, DISK_VOL_SAMPLES, DISK_H_SCALE, DISK_KAPPA, HDR_BLOOM_SIGMA,
} from '../physics/config.js';
import { cieX, cieY, cieZ, SRGB_MATRIX_D65 } from '../physics/spectrum.js';
import { uniformLayout } from './uniforms.js';
import { SCENE_UNIFORMS } from './render.js';

export const HASH_WGSL = `
fn hash13(p_in: vec3<f32>) -> f32 {
  var p = fract(p_in * 0.1031);
  p += dot(p, p.zyx + vec3<f32>(31.32));
  return fract((p.x + p.y) * p.z);
}
`;

export const STAR_WGSL = `
fn starLayer(dir: vec3<f32>, density: f32) -> vec3<f32> {
  let p = dir * density;
  let cell = floor(p);
  let f = p - cell;
  let sp = vec3<f32>(hash13(cell + vec3<f32>(11.0)), hash13(cell + vec3<f32>(27.0)), hash13(cell + vec3<f32>(43.0)));
  let d = length(f - sp);
  let vis = hash13(cell + vec3<f32>(3.0));
  let on = step(${STAR_MIN.toFixed(3)}, vis);
  let u = (vis - ${STAR_MIN.toFixed(3)}) / ${(1 - STAR_MIN).toFixed(3)};
  let rad = ${STAR_SIZE_MAX.toFixed(4)} - (${STAR_SIZE_MAX.toFixed(4)} - ${STAR_SIZE_MIN.toFixed(4)}) * u;
  let core = 1.0 - smoothstep(0.0, rad, d);
  var tint = mix(vec3<f32>(1.00, 0.55, 0.35), vec3<f32>(1.00, 0.78, 0.55), smoothstep(0.00, 0.25, u));
  tint = mix(tint, vec3<f32>(1.00, 0.95, 0.85), smoothstep(0.25, 0.50, u));
  tint = mix(tint, vec3<f32>(0.88, 0.93, 1.00), smoothstep(0.50, 0.75, u));
  tint = mix(tint, vec3<f32>(0.72, 0.82, 1.00), smoothstep(0.75, 1.00, u));
  let amp = ${STAR_AMP_MIN.toFixed(3)} + ${(1 - STAR_AMP_MIN).toFixed(3)} * u;
  return on * core * core * tint * amp;
}
`;

export const NEBULA_WGSL = `
fn nebula(dir: vec3<f32>) -> vec3<f32> {
  var amp = 1.0;
  var freq = 2.0;
  var norm = 0.0;
  var acc = vec3<f32>(0.0);
  for (var i: i32 = 0; i < 3; i = i + 1) {
    let p = dir * freq;
    let c = floor(p);
    let f0 = p - c;
    let f = f0 * f0 * (3.0 - 2.0 * f0);
    let n000 = hash13(c + vec3<f32>(0.0, 0.0, 0.0) + vec3<f32>(71.0));
    let n100 = hash13(c + vec3<f32>(1.0, 0.0, 0.0) + vec3<f32>(71.0));
    let n010 = hash13(c + vec3<f32>(0.0, 1.0, 0.0) + vec3<f32>(71.0));
    let n110 = hash13(c + vec3<f32>(1.0, 1.0, 0.0) + vec3<f32>(71.0));
    let n001 = hash13(c + vec3<f32>(0.0, 0.0, 1.0) + vec3<f32>(71.0));
    let n101 = hash13(c + vec3<f32>(1.0, 0.0, 1.0) + vec3<f32>(71.0));
    let n011 = hash13(c + vec3<f32>(0.0, 1.0, 1.0) + vec3<f32>(71.0));
    let n111 = hash13(c + vec3<f32>(1.0, 1.0, 1.0) + vec3<f32>(71.0));
    let n = mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
                mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
    let tint = mix(vec3<f32>(0.30, 0.40, 0.85), vec3<f32>(0.75, 0.35, 0.70), n);
    acc += amp * n * tint;
    norm += amp;
    amp *= 0.5;
    freq *= 2.0;
  }
  return acc / norm;
}
`;

export const CAPTURE_WGSL = `
fn stretchNdc(ndc_in: vec2<f32>, stretch: f32) -> vec2<f32> {
  let m = length(ndc_in);
  return ndc_in * (1.0 + stretch * 0.8 * (1.0 - min(m, 1.0)));
}

fn redshiftDisk(em: vec3<f32>, redshift: f32) -> vec3<f32> {
  return em * mix(vec3<f32>(1.0), vec3<f32>(1.0, 0.15, 0.08), redshift);
}
`;

const PLANCK_C1_PER_NM = 2 * H_PLANCK * C_LIGHT * C_LIGHT * 1e36;
const PLANCK_C2_NM_K = (H_PLANCK * C_LIGHT) / K_BOLTZ * 1e9;

const PLANCK_QUAD = (() => {
  const N = PLANCK_QUAD_N;
  const step = (VIS_BAND_MAX_NM - VIS_BAND_MIN_NM) / N;
  const c2l = [];
  const K = [[], [], []];
  const cmfs = [cieX, cieY, cieZ];
  for (let i = 0; i <= N; i += 1) {
    const l = VIS_BAND_MIN_NM + i * step;
    const w = (i === 0 || i === N ? 1 : (i % 2 ? 4 : 2)) * step / 3;
    c2l.push(PLANCK_C2_NM_K / l);
    for (let c = 0; c < 3; c += 1) K[c].push(w * cmfs[c](l) * PLANCK_C1_PER_NM / l ** 5);
  }
  return Object.freeze({
    c2l: Object.freeze(c2l),
    K: Object.freeze(K.map((row) => Object.freeze(row))),
  });
})();

const wgslNum = (v) => v.toExponential(9);
const DOPPLER_EM = Math.exp(-DOPPLER_SIGMA).toFixed(6);
const DOPPLER_EP = Math.exp(DOPPLER_SIGMA).toFixed(6);

const PLANCK_BAND_WGSL = (() => {
  const N = PLANCK_QUAD_N;
  const c2lRows = [];
  for (let i = 0; i <= N; i += 4) c2lRows.push('  ' + PLANCK_QUAD.c2l.slice(i, i + 4).map(wgslNum).join(', '));
  const klRows = [];
  for (let i = 0; i <= N; i += 1) {
    klRows.push(`  ${wgslNum(PLANCK_QUAD.K[0][i])}, ${wgslNum(PLANCK_QUAD.K[1][i])}, ${wgslNum(PLANCK_QUAD.K[2][i])},`);
  }
  const m = SRGB_MATRIX_D65;
  return `var<private> C2L: array<f32, ${N + 1}> = array<f32, ${N + 1}>(
${c2lRows.join(',\n')}
);
var<private> KL: array<f32, ${3 * (N + 1)}> = array<f32, ${3 * (N + 1)}>(
${klRows.join('\n')}
);
fn planckBand(T: f32) -> vec3<f32> {
  let t = max(T, ${PLANCK_T_FLOOR.toFixed(1)});
  let invT = 1.0 / t;
  var xyz = vec3<f32>(0.0);
  for (var i: i32 = 0; i <= ${N}; i = i + 1) {
    let x = min(C2L[i] * invT, ${PLANCK_X_CLAMP.toFixed(1)});
    let b = 1.0 / (exp(x) - 1.0);
    xyz += vec3<f32>(KL[i * 3], KL[i * 3 + 1], KL[i * 3 + 2]) * b;
  }
  let srgb = vec3<f32>(
    ${wgslNum(m[0][0])} * xyz.x + ${wgslNum(m[0][1])} * xyz.y + ${wgslNum(m[0][2])} * xyz.z,
    ${wgslNum(m[1][0])} * xyz.x + ${wgslNum(m[1][1])} * xyz.y + ${wgslNum(m[1][2])} * xyz.z,
    ${wgslNum(m[2][0])} * xyz.x + ${wgslNum(m[2][1])} * xyz.y + ${wgslNum(m[2][2])} * xyz.z);
  return srgb / max(max(srgb.r, max(srgb.g, srgb.b)), ${wgslNum(PLANCK_NORM_FLOOR)});
}
`;
})();

export const DISK_WGSL = `
fn vnoise2(p_in: vec2<f32>) -> f32 {
  let c = floor(p_in);
  let f0 = p_in - c;
  let f = f0 * f0 * (3.0 - 2.0 * f0);
  let a = hash13(vec3<f32>(c, 3.0));
  let b = hash13(vec3<f32>(c + vec2<f32>(1.0, 0.0), 3.0));
  let d = hash13(vec3<f32>(c + vec2<f32>(0.0, 1.0), 3.0));
  let e = hash13(vec3<f32>(c + vec2<f32>(1.0, 1.0), 3.0));
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}

fn fbm2(p_in: vec2<f32>) -> f32 {
  var amp = 0.5;
  var sum = 0.0;
  var norm = 0.0;
  var p = p_in;
  for (var i: i32 = 0; i < 3; i = i + 1) {
    sum += amp * vnoise2(p);
    norm += amp;
    p = p * 2.03 + vec2<f32>(17.1);
    amp *= 0.5;
  }
  return sum / norm;
}

fn vnoise3(p_in: vec3<f32>) -> f32 {
  let c = floor(p_in);
  let f0 = p_in - c;
  let f = f0 * f0 * (3.0 - 2.0 * f0);
  let n0 = mix(mix(hash13(c), hash13(c + vec3<f32>(1.0, 0.0, 0.0)), f.x),
               mix(hash13(c + vec3<f32>(0.0, 1.0, 0.0)), hash13(c + vec3<f32>(1.0, 1.0, 0.0)), f.x), f.y);
  let n1 = mix(mix(hash13(c + vec3<f32>(0.0, 0.0, 1.0)), hash13(c + vec3<f32>(1.0, 0.0, 1.0)), f.x),
               mix(hash13(c + vec3<f32>(0.0, 1.0, 1.0)), hash13(c + vec3<f32>(1.0, 1.0, 1.0)), f.x), f.y);
  return mix(n0, n1, f.z);
}

fn swirl3(p: vec3<f32>) -> f32 {
  return (vnoise3(p) + 0.5 * vnoise3(p * 2.03 + vec3<f32>(17.1))) / 1.5;
}

fn cloudDensity(qz: vec3<f32>) -> f32 {
  let wq = qz * ${CLOUD_FREQ.toFixed(2)};
  let warp = vec3<f32>(
    vnoise3(wq + vec3<f32>(31.7)) - 0.5,
    vnoise3(wq + vec3<f32>(57.3)) - 0.5,
    vnoise3(wq.zyx * 1.31 + vec3<f32>(91.1)) - 0.5);
  var pw = wq + ${CLOUD_WARP.toFixed(2)} * warp;
  var sum = 0.0;
  var amp = 1.0;
  var norm = 0.0;
  for (var o: i32 = 0; o < 3; o = o + 1) {
    let n = vnoise3(pw);
    let ridge = 1.0 - abs(2.0 * n - 1.0);
    sum += amp * ridge * ridge;
    norm += amp;
    pw = pw * 2.07 + vec3<f32>(13.5);
    amp *= 0.5;
  }
  return smoothstep(${CLOUD_LO.toFixed(2)}, ${CLOUD_HI.toFixed(2)}, sum / norm);
}

fn cloudOpacity(rho: f32) -> f32 {
  return ${CLOUD_RHO_FLOOR.toFixed(2)} + (1.0 - ${CLOUD_RHO_FLOOR.toFixed(2)}) * rho;
}

fn diskAdvPhase(r: f32, rIn: f32, time: f32) -> f32 {
  let rc = ${DISK_ADV_RC.toFixed(6)} * rIn;
  let rigid = 6.0 * pow(rc, -1.5) * time;
  let diff = 6.0 * (pow(r, -1.5) - pow(rc, -1.5)) * time;
  return rigid + ${DISK_ADV_WCAP.toFixed(6)} * tanh(diff / ${DISK_ADV_WCAP.toFixed(6)});
}

fn diskCloudRho(p: vec3<f32>, rIn: f32, rOut: f32, time: f32) -> f32 {
  let r = length(p.xy);
  if (r < rIn || r > rOut) { return 0.0; }
  let ang = diskAdvPhase(r, rIn, time);
  let ca = cos(ang);
  let sa = sin(ang);
  let q = vec2<f32>(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
  return cloudDensity(vec3<f32>(q, p.z));
}

fn hotspotField(p: vec3<f32>, rIn: f32, rOut: f32, time: f32) -> f32 {
  let r = length(p.xy);
  if (r < rIn || r > rOut) { return 0.0; }
  let width = rOut - rIn;
  var sum = 0.0;
  for (var i: i32 = 0; i < ${HOTSPOT_N}; i = i + 1) {
    let fi = f32(i);
    let h0 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 1.7));
    let h1 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 5.3));
    let h2 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 9.1));
    let h3 = hash13(vec3<f32>(fi, ${HOTSPOT_SEED.toFixed(2)}, 3.9));
    let ri = mix(rIn + 0.10 * width, rOut - 0.10 * width, h0);
    let ph = 6.2831853 * h1;
    let amp = ${HOTSPOT_AMP.toFixed(2)} * (0.45 + 0.55 * h2);
    let sig = ${HOTSPOT_SIGMA.toFixed(2)} * (0.7 + 0.6 * h3);
    let ang = ph + diskAdvPhase(ri, rIn, time);
    let c = ri * vec2<f32>(cos(ang), sin(ang));
    let d = p.xy - c;
    sum += amp * exp(-dot(d, d) / (sig * sig));
  }
  return min(sum, ${HOTSPOT_AMP.toFixed(2)});
}

${PLANCK_BAND_WGSL}
fn slabDensity(z: f32, r: f32, rIn: f32, hScale: f32) -> f32 {
  let H = hScale * sqrt(max(r / rIn, 1.0));
  let x = z / H;
  return exp(-2.0 * x * x);
}

var<private> GN3: array<f32, 3> = array<f32, 3>(${(-DISK_TEMP_NODE).toFixed(9)}, 0.0, ${DISK_TEMP_NODE.toFixed(9)});
var<private> GW3: array<f32, 3> = array<f32, 3>(${DISK_TEMP_W_EDGE.toFixed(9)}, ${DISK_TEMP_W_MID.toFixed(9)}, ${DISK_TEMP_W_EDGE.toFixed(9)});

fn diskEmit(p: vec3<f32>, vel: vec3<f32>, hz: f32, m: f32, rIn: f32, rOut: f32, time: f32, tPeak: f32, gain: f32, ds: f32, rho: f32, hs: f32) -> vec3<f32> {
  let r = length(p.xy);
  if (r < rIn || r > rOut) { return vec3<f32>(0.0); }
  var g = 0.0;
  if (U.uSpin == 0.0) {
    let f = 1.0 - 2.0 * m / r;
    let rhat = p / max(length(p), 1e-6);
    let vr = dot(vel, rhat);
    let vt = hz / r;
    let E2 = max(vr * vr + f * vt * vt, 1e-12);
    let b = -hz / sqrt(E2);
    let Om = sqrt(m / (r * r * r));
    g = sqrt(max(1.0 - 3.0 * m / r, 0.0)) / max(1.0 - Om * b, 0.2);
  }
  if (U.uSpin != 0.0) {
    let aK = U.uSpin;
    let x = r / m;
    let xh = sqrt(x);
    let D = x * xh - 3.0 * xh + 2.0 * aK;
    let b = -hz;
    g = xh * sqrt(xh) * sqrt(max(D, 0.0)) / max(x * xh + aK - b / m, 0.2);
  }
  let shapePeak = pow(36.0 / 49.0, 3.0) * (1.0 / 7.0);
  let ea = max(r - 0.5 * ds, rIn);
  let eb = min(r + 0.5 * ds, rOut);
  let emid = 0.5 * (ea + eb);
  let ehalf = 0.5 * (eb - ea);
  var emT = vec3<f32>(0.0);
  for (var q: i32 = 0; q < 3; q = q + 1) {
    let rq = emid + GN3[q] * ehalf;
    let shapeQ = pow(rIn / rq, 3.0) * (1.0 - sqrt(rIn / rq));
    let tempQ = tPeak * pow(shapeQ / shapePeak, 0.25);
    let Tb = g * tempQ;
    emT += GW3[q] * (shapeQ / shapePeak) *
      0.5 * (planckBand(Tb * ${DOPPLER_EM}) + planckBand(Tb * ${DOPPLER_EP}));
  }
  let ang = diskAdvPhase(r, rIn, time);
  let ca = cos(ang);
  let sa = sin(ang);
  let q = vec2<f32>(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
  let pq = q * ${PARTICLE_SCALE.toFixed(2)};
  let cell = floor(pq);
  var pk = 0.0;
  for (var k: i32 = 0; k < 9; k = k + 1) {
    let c = cell + vec2<f32>(f32(k % 3) - 1.0, f32(k / 3) - 1.0);
    let occ = step(hash13(vec3<f32>(c, 11.3)), ${PARTICLE_OCC.toFixed(3)});
    let off = vec2<f32>(hash13(vec3<f32>(c, 47.13)), hash13(vec3<f32>(c, 83.77)));
    pk += occ * (1.0 - smoothstep(0.0, ${PARTICLE_RADIUS.toFixed(2)}, length(pq - (c + off))));
  }
  let swirl = swirl3(vec3<f32>(q * 0.35, p.z * 0.45));
  let fine = fbm2(q * 1.6 + vec2<f32>(4.7) + vec2<f32>(p.z * 0.9, -p.z * 0.6));
  let fil = smoothstep(0.25, 0.75, 0.6 * swirl + 0.4 * fine);
  let phi = atan2(p.y, p.x);
  let spir = 0.5 + 0.5 * sin(2.0 * phi - 2.0 * diskAdvPhase(r, rIn, time) + 5.0 * log(r));
  let bands = 0.85 + 0.15 * sin(3.0 * log(r) + 2.5 * swirl);
  let turb = (0.35 + 1.15 * fil) * bands * (0.72 + 0.56 * spir);
  let t = (r - rIn) / (rOut - rIn);
  let outer = 1.0 - smoothstep(0.72, 1.0, t);
  let I = g * g * g * g * (turb * cloudOpacity(rho) * ${CLOUD_EMIT_NORM.toFixed(2)} + ${PARTICLE_AMP.toFixed(2)} * pk + hs) * outer * gain;
  let em = emT * I;
  return em;
}
`;

export const NULL_ACCEL_WGSL = `
fn nullAccel(p: vec3<f32>, h2: f32) -> vec3<f32> {
  let r2 = dot(p, p);
  let r5 = r2 * r2 * sqrt(r2);
  var acc = vec3<f32>(0.0);
  if (U.uGrav > 0.5) { acc = -3.0 * U.uM * h2 * p / r5; }
  else { acc = -U.uM * p / (r2 * sqrt(r2)); }
  return acc;
}

fn kerrRdd(ri: f32, lam: f32, a: f32) -> f32 {
  if (ri <= 0.0) { return 0.0; }
  let ri2 = ri * ri;
  let dl = ri2 - 2.0 * U.uM * ri + a * a;
  if (dl <= 0.0) { return 0.0; }
  let la = lam - a;
  let P = ri2 + a * a - a * lam;
  let R3 = P * P - dl * la * la;
  let Rp = 4.0 * ri * P - 2.0 * (ri - U.uM) * la * la;
  let ri4 = ri2 * ri2;
  return Rp / (2.0 * ri4) - 2.0 * R3 / (ri4 * ri);
}

fn kerrPhid(ri: f32, lam: f32, a: f32) -> f32 {
  if (ri <= 0.0) { return 0.0; }
  let ri2 = ri * ri;
  let dl = ri2 - 2.0 * U.uM * ri + a * a;
  if (dl <= 0.0) { return 0.0; }
  return (lam - 2.0 * U.uM * (lam - a) / ri) / dl;
}
`;

export const SCENE_FS_WGSL = `
@vertex fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4<f32> {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(p[vi], 0.0, 1.0);
}

@fragment fn fs(@builtin(position) frag: vec4<f32>) -> @location(0) vec4<f32> {
  var ndc = vec2<f32>(
    (frag.x / U.uResolution.x) * 2.0 - 1.0,
    1.0 - (frag.y / U.uResolution.y) * 2.0);
  ndc.x *= U.uResolution.x / U.uResolution.y;
  ndc = stretchNdc(ndc, U.uStretch);
  var vel = normalize(U.uCamBasis * vec3<f32>(ndc, U.uFocal));
  let vel0 = vel;
  var pos = U.uCamPos;
  let cv = cross(pos, vel);
  let h2 = dot(cv, cv);
  let lam = cv.z;
  var kRi = 0.0;
  var kPhi = 0.0;
  var kRdot = 0.0;
  var kZ = 0.0;
  var kZdot = 0.0;
  if (U.uSpin > 0.0) {
    kRi = length(pos.xy);
    kPhi = atan2(pos.y, pos.x);
    kZ = pos.z;
    kZdot = vel.z;
    if (kRi > 0.0) {
      let aK = U.uSpin * U.uM;
      let dl0 = kRi * kRi - 2.0 * U.uM * kRi + aK * aK;
      let la0 = lam - aK;
      let P0 = kRi * kRi + aK * aK - aK * lam;
      let R30 = P0 * P0 - dl0 * la0 * la0;
      let rad0 = dot(pos.xy, vel.xy);
      kRdot = select(1.0, -1.0, rad0 < 0.0) * sqrt(max(R30, 0.0)) / (kRi * kRi);
    }
  }
  var captured = 0.0;
  var diskAcc = vec3<f32>(0.0);
  var trans = 1.0;
  var sPrev = 0.0;
  let glFrag = vec2<f32>(frag.x, U.uResolution.y - frag.y);
  for (var i: i32 = 0; i < 512; i = i + 1) {
    if (i >= U.uSteps) { break; }
    let r = length(pos);
    if (r < U.uHorizonR) { captured = 1.0; break; }
    if (r > U.uEscapeR && dot(pos, vel) > 0.0) { break; }
    let dt = clamp(${RENDER_DT_COEFF.toFixed(9)} * r, ${RENDER_DT_MIN.toFixed(9)}, ${RENDER_DT_MAX.toFixed(9)});
    let pPrev = pos;
    let pz = pos.z;
    if (U.uSpin > 0.0) {
      let aK = U.uSpin * U.uM;
      let ri0 = kRi;
      let w = kRdot;
      let f1 = kerrRdd(ri0, lam, aK);
      let r2 = ri0 + 0.5 * dt * w;
      let f2 = kerrRdd(r2, lam, aK);
      let w2 = w + 0.5 * dt * f1;
      let r3 = ri0 + 0.5 * dt * w2;
      let f3 = kerrRdd(r3, lam, aK);
      let w3 = w + 0.5 * dt * f2;
      let r4 = ri0 + dt * w3;
      let f4 = kerrRdd(r4, lam, aK);
      let w4 = w + dt * f3;
      kPhi += (dt / 6.0) * (kerrPhid(ri0, lam, aK) + 2.0 * kerrPhid(r2, lam, aK)
        + 2.0 * kerrPhid(r3, lam, aK) + kerrPhid(r4, lam, aK));
      kRi = max(ri0 + (dt / 6.0) * (w + 2.0 * w2 + 2.0 * w3 + w4), 0.0);
      kRdot = w + (dt / 6.0) * (f1 + 2.0 * f2 + 2.0 * f3 + f4);
      kZ += kZdot * dt;
      let pf = kerrPhid(kRi, lam, aK);
      pos = vec3<f32>(kRi * cos(kPhi), kRi * sin(kPhi), kZ);
      vel = vec3<f32>(
        kRdot * cos(kPhi) - kRi * pf * sin(kPhi),
        kRdot * sin(kPhi) + kRi * pf * cos(kPhi),
        kZdot);
    } else {
      let a1 = nullAccel(pos, h2);
      let v2 = vel + 0.5 * dt * a1;
      let a2 = nullAccel(pos + 0.5 * dt * vel, h2);
      let v3 = vel + 0.5 * dt * a2;
      let a3 = nullAccel(pos + 0.5 * dt * v2, h2);
      let v4 = vel + dt * a3;
      let a4 = nullAccel(pos + dt * v3, h2);
      pos = pos + (dt / 6.0) * (vel + 2.0 * v2 + 2.0 * v3 + v4);
      vel = vel + (dt / 6.0) * (a1 + 2.0 * a2 + 2.0 * a3 + a4);
    }
    sPrev += length(pos - pPrev);
    if (min(pz, pos.z) < ${DISK_ZMAX.toFixed(4)} && max(pz, pos.z) > ${(-DISK_ZMAX).toFixed(4)} && trans > 0.001) {
      let segLen = length(pos - pPrev);
      let ds = segLen / ${DISK_VOL_SAMPLES}.0;
      let jit = hash13(vec3<f32>(glFrag, 7.7));
      for (var j: i32 = 0; j < ${DISK_VOL_SAMPLES}; j = j + 1) {
        let frac = (f32(j) + jit) / ${DISK_VOL_SAMPLES}.0;
        let sp = mix(pPrev, pos, frac);
        let hr = length(sp.xy);
        if (hr < U.uDiskIn || hr > U.uDiskOut) { continue; }
        let dens = slabDensity(sp.z, hr, U.uDiskIn, ${DISK_H_SCALE.toFixed(2)});
        if (dens < 0.02) { continue; }
        let rho = diskCloudRho(sp, U.uDiskIn, U.uDiskOut, U.uTime);
        let tRet = U.uTime - (sPrev + frac * segLen);
        let hs = hotspotField(sp, U.uDiskIn, U.uDiskOut, tRet);
        let em = diskEmit(sp, vel, cv.z, U.uM, U.uDiskIn, U.uDiskOut, U.uTime, U.uDiskTemp, U.uDiskGain, ds, rho, hs);
        let w = ${DISK_KAPPA.toFixed(1)} * dens * cloudOpacity(rho) * ds;
        diskAcc += em * w * trans;
        trans *= exp(-w);
      }
    }
  }
  var color = vec3<f32>(0.0);
  if (U.uDiskView > 0.5) {
    color = select(diskAcc, vec3<f32>(0.0), captured > 0.5);
  } else if (captured > 0.5) {
    color = diskAcc;
  } else {
    let skyDir = select(normalize(vel0), normalize(vel), U.uLens > 0.5);
    let sky = starLayer(skyDir, U.uStarDensity)
      + starLayer(skyDir, U.uStarBgDensity) * U.uStarBgGain
      + nebula(skyDir) * U.uNebula;
    color = sky * trans + redshiftDisk(diskAcc, U.uRedshift);
  }
  return vec4<f32>(color, select(1.0, 0.0, captured > 0.5));
}
`;

export function buildSceneWGSL() {
  const layout = uniformLayout(SCENE_UNIFORMS);
  return `${layout.struct('SceneUniforms')}
@group(0) @binding(0) var<uniform> U: SceneUniforms;
${HASH_WGSL}
${STAR_WGSL}
${NEBULA_WGSL}
${CAPTURE_WGSL}
${DISK_WGSL}
${NULL_ACCEL_WGSL}
${SCENE_FS_WGSL}`;
}

export const POST_VS_WGSL = `
struct PostVSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex fn vs(@builtin(vertex_index) vi: u32) -> PostVSOut {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  let xy = p[vi];
  var out: PostVSOut;
  out.pos = vec4<f32>(xy, 0.0, 1.0);
  out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
  return out;
}
`;

export const BRIGHT_SPEC = Object.freeze({ uThreshold: 'f1', uKnee: 'f1' });
export const BLUR_SPEC = Object.freeze({ uStep: 'v2' });
export const COMPOSE_SPEC = Object.freeze({
  uStrength: 'f1', uExposure: 'f1', uSceneTexel: 'v2', uAA: 'f1',
});

const BLUR_WEIGHTS = (() => {
  const s2 = 2 * HDR_BLOOM_SIGMA * HDR_BLOOM_SIGMA;
  const w = [];
  let sum = 0;
  for (let k = 0; k <= 4; k += 1) {
    const v = Math.exp(-(k * k) / s2);
    w.push(v);
    sum += k === 0 ? v : 2 * v;
  }
  return w.map((v) => (v / sum).toFixed(7));
})();

export function buildBrightWGSL() {
  const layout = uniformLayout(BRIGHT_SPEC);
  return `${layout.struct('BrightUniforms')}
@group(0) @binding(0) var<uniform> B: BrightUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uSamp: sampler;
${POST_VS_WGSL}
@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  let c = textureSample(uScene, uSamp, in.uv).rgb;
  let br = max(c.r, max(c.g, c.b));
  let w = smoothstep(B.uThreshold, B.uThreshold + B.uKnee, br);
  return vec4<f32>(c * w, 1.0);
}
`;
}

export function buildBlurWGSL() {
  const layout = uniformLayout(BLUR_SPEC);
  return `${layout.struct('BlurUniforms')}
@group(0) @binding(0) var<uniform> B: BlurUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uSamp: sampler;
${POST_VS_WGSL}
@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  var c = textureSample(uScene, uSamp, in.uv).rgb * ${BLUR_WEIGHTS[0]};
  c += (textureSample(uScene, uSamp, in.uv + B.uStep).rgb + textureSample(uScene, uSamp, in.uv - B.uStep).rgb) * ${BLUR_WEIGHTS[1]};
  c += (textureSample(uScene, uSamp, in.uv + 2.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 2.0 * B.uStep).rgb) * ${BLUR_WEIGHTS[2]};
  c += (textureSample(uScene, uSamp, in.uv + 3.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 3.0 * B.uStep).rgb) * ${BLUR_WEIGHTS[3]};
  c += (textureSample(uScene, uSamp, in.uv + 4.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 4.0 * B.uStep).rgb) * ${BLUR_WEIGHTS[4]};
  return vec4<f32>(c, 1.0);
}
`;
}

export function buildComposeWGSL() {
  const layout = uniformLayout(COMPOSE_SPEC);
  return `${layout.struct('ComposeUniforms')}
@group(0) @binding(0) var<uniform> C: ComposeUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uBloom: texture_2d<f32>;
@group(0) @binding(3) var uSamp: sampler;
${POST_VS_WGSL}
fn aces(x: vec3<f32>) -> vec3<f32> {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));
}
@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  let scene = textureSample(uScene, uSamp, in.uv);
  let bloom = textureSample(uBloom, uSamp, in.uv).rgb;
  var sc = scene.rgb;
  var sa = scene.a;
  if (C.uAA > 1.5) {
    let o = C.uSceneTexel * 0.5;
    let s00 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, -o.y));
    let s10 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, -o.y));
    let s01 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, o.y));
    let s11 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, o.y));
    sc = 0.25 * (s00.rgb + s10.rgb + s01.rgb + s11.rgb);
    sa = 0.25 * (s00.a + s10.a + s01.a + s11.a);
  }
  let hdr = sc + C.uStrength * bloom * sa;
  let c = aces(hdr * C.uExposure);
  let d = fract(52.9829189 * fract(0.06711056 * in.pos.x + 0.00583715 * in.pos.y));
  return vec4<f32>(c + (d - 0.5) * (0.5 / 255.0), 1.0);
}
`;
}
