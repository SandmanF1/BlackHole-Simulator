struct SceneUniforms {
  uCamPos: vec3<f32>,
  uCamBasis: mat3x3<f32>,
  uM: f32,
  uHorizonR: f32,
  uFocal: f32,
  uEscapeR: f32,
  uSteps: i32,
  uResolution: vec2<f32>,
  uStarDensity: f32,
  uStarBgDensity: f32,
  uStarBgGain: f32,
  uNebula: f32,
  uRedshift: f32,
  uStretch: f32,
  uDiskIn: f32,
  uDiskOut: f32,
  uDiskView: f32,
  uDiskTemp: f32,
  uDiskGain: f32,
  uTime: f32,
  uLens: f32,
  uGrav: f32,
  uSpin: f32,
}
@group(0) @binding(0) var<uniform> U: SceneUniforms;

fn hash13(p_in: vec3<f32>) -> f32 {
  var p = fract(p_in * 0.1031);
  p += dot(p, p.zyx + vec3<f32>(31.32));
  return fract((p.x + p.y) * p.z);
}


fn starLayer(dir: vec3<f32>, density: f32) -> vec3<f32> {
  let p = dir * density;
  let cell = floor(p);
  let f = p - cell;
  let sp = vec3<f32>(hash13(cell + vec3<f32>(11.0)), hash13(cell + vec3<f32>(27.0)), hash13(cell + vec3<f32>(43.0)));
  let d = length(f - sp);
  let vis = hash13(cell + vec3<f32>(3.0));
  let on = step(0.620, vis);
  let u = (vis - 0.620) / 0.380;
  let rad = 0.0900 - (0.0900 - 0.0220) * u;
  let core = 1.0 - smoothstep(0.0, rad, d);
  var tint = mix(vec3<f32>(1.00, 0.55, 0.35), vec3<f32>(1.00, 0.78, 0.55), smoothstep(0.00, 0.25, u));
  tint = mix(tint, vec3<f32>(1.00, 0.95, 0.85), smoothstep(0.25, 0.50, u));
  tint = mix(tint, vec3<f32>(0.88, 0.93, 1.00), smoothstep(0.50, 0.75, u));
  tint = mix(tint, vec3<f32>(0.72, 0.82, 1.00), smoothstep(0.75, 1.00, u));
  let amp = 0.300 + 0.700 * u;
  return on * core * core * tint * amp;
}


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


fn stretchNdc(ndc_in: vec2<f32>, stretch: f32) -> vec2<f32> {
  let m = length(ndc_in);
  return ndc_in * (1.0 + stretch * 0.8 * (1.0 - min(m, 1.0)));
}

fn redshiftDisk(em: vec3<f32>, redshift: f32) -> vec3<f32> {
  return em * mix(vec3<f32>(1.0), vec3<f32>(1.0, 0.15, 0.08), redshift);
}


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
  let wq = qz * 0.70;
  let warp = vec3<f32>(
    vnoise3(wq + vec3<f32>(31.7)) - 0.5,
    vnoise3(wq + vec3<f32>(57.3)) - 0.5,
    vnoise3(wq.zyx * 1.31 + vec3<f32>(91.1)) - 0.5);
  var pw = wq + 0.70 * warp;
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
  return smoothstep(0.35, 0.70, sum / norm);
}

fn cloudOpacity(rho: f32) -> f32 {
  return 0.15 + (1.0 - 0.15) * rho;
}

fn diskAdvPhase(r: f32, rIn: f32, time: f32) -> f32 {
  let rc = 1.361111 * rIn;
  let rigid = 6.0 * pow(rc, -1.5) * time;
  let diff = 6.0 * (pow(r, -1.5) - pow(rc, -1.5)) * time;
  return rigid + 3.141593 * tanh(diff / 3.141593);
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
  for (var i: i32 = 0; i < 5; i = i + 1) {
    let fi = f32(i);
    let h0 = hash13(vec3<f32>(fi, 17.30, 1.7));
    let h1 = hash13(vec3<f32>(fi, 17.30, 5.3));
    let h2 = hash13(vec3<f32>(fi, 17.30, 9.1));
    let h3 = hash13(vec3<f32>(fi, 17.30, 3.9));
    let ri = mix(rIn + 0.10 * width, rOut - 0.10 * width, h0);
    let ph = 6.2831853 * h1;
    let amp = 0.85 * (0.45 + 0.55 * h2);
    let sig = 1.10 * (0.7 + 0.6 * h3);
    let ang = ph + diskAdvPhase(ri, rIn, time);
    let c = ri * vec2<f32>(cos(ang), sin(ang));
    let d = p.xy - c;
    sum += amp * exp(-dot(d, d) / (sig * sig));
  }
  return min(sum, 0.85);
}

var<private> C2L: array<f32, 33> = array<f32, 33>(
  3.786254941e+4, 3.665673573e+4, 3.552535500e+4, 3.446172162e+4,
  3.345992738e+4, 3.251473170e+4, 3.162146984e+4, 3.077597599e+4,
  2.997451828e+4, 2.921374371e+4, 2.849063124e+4, 2.780245174e+4,
  2.714673354e+4, 2.652123277e+4, 2.592390770e+4, 2.535289652e+4,
  2.480649789e+4, 2.428315405e+4, 2.378143599e+4, 2.330003040e+4,
  2.283772821e+4, 2.239341444e+4, 2.196605920e+4, 2.155470978e+4,
  2.115848349e+4, 2.077656141e+4, 2.040818266e+4, 2.005263941e+4,
  1.970927229e+4, 1.937746636e+4, 1.905664738e+4, 1.874627853e+4,
  1.844585740e+4
);
var<private> KL: array<f32, 99> = array<f32, 99>(
  1.244562838e+4, 1.556665502e+4, 4.225325681e+5,
  6.440940120e+5, 1.494555281e+5, 5.722187199e+6,
  2.274926470e+6, 1.679159472e+5, 9.981024909e+6,
  1.754015227e+7, 7.062381534e+5, 7.842936150e+7,
  1.844177503e+7, 6.947805142e+5, 9.359256734e+7,
  4.224852975e+7, 2.557359756e+6, 2.058930646e+8,
  1.614407101e+7, 2.200953655e+6, 8.891578959e+7,
  1.911807324e+7, 7.095399441e+6, 1.256366544e+8,
  3.916885992e+6, 5.411313798e+6, 3.156258800e+7,
  1.386643193e+6, 1.619666881e+7, 2.785637919e+7,
  1.309978730e+5, 1.228118830e+7, 6.257161543e+6,
  2.842349535e+6, 3.505184851e+7, 5.346968400e+6,
  3.795351223e+6, 2.061610836e+7, 1.026865088e+6,
  1.345125875e+7, 4.090740108e+7, 7.017362233e+5,
  9.750941367e+6, 1.881172479e+7, 1.065563717e+5,
  2.467996968e+7, 3.250306978e+7, 5.751577371e+4,
  1.392115658e+7, 1.319303285e+7, 6.896493491e+3,
  2.817606218e+7, 1.990032587e+7, 2.938857684e+3,
  1.275007835e+7, 6.947531597e+6, 2.781477373e+2,
  1.983639539e+7, 8.940553684e+6, 9.354050245e+1,
  6.570869802e+6, 2.639288386e+6, 6.985442292e+0,
  7.414543253e+6, 2.850593767e+6, 1.853289105e+0,
  1.781129317e+6, 7.025857398e+5, 1.091677989e-1,
  1.457286901e+6, 6.315149923e+5, 2.284214862e-2,
  2.537954995e+5, 1.292981368e+5, 1.061013803e-3,
  1.505234815e+5, 9.645008653e+4, 1.750406956e-4,
  1.900027269e+4, 1.638021080e+4, 6.409803283e-6,
  8.166684210e+3, 1.013254820e+4, 8.335528753e-7,
  7.469963369e+2, 1.426755678e+3, 2.405807200e-8,
  2.326352710e+2, 7.316569661e+2, 2.465615199e-9,
  1.541614489e+1, 8.539853100e+1, 5.607707376e-11,
  3.477914542e+0, 3.629759301e+1, 4.528357657e-12,
  8.347101916e-2, 1.755579576e+0, 4.057160774e-14,
);
fn planckBand(T: f32) -> vec3<f32> {
  let t = max(T, 200.0);
  let invT = 1.0 / t;
  var xyz = vec3<f32>(0.0);
  for (var i: i32 = 0; i <= 32; i = i + 1) {
    let x = min(C2L[i] * invT, 80.0);
    let b = 1.0 / (exp(x) - 1.0);
    xyz += vec3<f32>(KL[i * 3], KL[i * 3 + 1], KL[i * 3 + 2]) * b;
  }
  let srgb = vec3<f32>(
    3.240454200e+0 * xyz.x + -1.537138500e+0 * xyz.y + -4.985314000e-1 * xyz.z,
    -9.692660000e-1 * xyz.x + 1.876010800e+0 * xyz.y + 4.155600000e-2 * xyz.z,
    5.564340000e-2 * xyz.x + -2.040259000e-1 * xyz.y + 1.057225200e+0 * xyz.z);
  return srgb / max(max(srgb.r, max(srgb.g, srgb.b)), 1.000000000e-30);
}

fn slabDensity(z: f32, r: f32, rIn: f32, hScale: f32) -> f32 {
  let H = hScale * sqrt(max(r / rIn, 1.0));
  let x = z / H;
  return exp(-2.0 * x * x);
}

var<private> GN3: array<f32, 3> = array<f32, 3>(-0.774596669, 0.0, 0.774596669);
var<private> GW3: array<f32, 3> = array<f32, 3>(0.277777778, 0.444444444, 0.277777778);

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
    let rq = max(emid + GN3[q] * ehalf, rIn);
    let shapeQ = max(pow(rIn / rq, 3.0) * (1.0 - sqrt(min(rIn / rq, 1.0))), 0.0);
    let tempQ = tPeak * pow(shapeQ / shapePeak, 0.25);
    let Tb = g * tempQ;
    emT += GW3[q] * (shapeQ / shapePeak) *
      0.5 * (planckBand(Tb * 0.941765) + planckBand(Tb * 1.061837));
  }
  let ang = diskAdvPhase(r, rIn, time);
  let ca = cos(ang);
  let sa = sin(ang);
  let q = vec2<f32>(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
  let pq = q * 2.50;
  let cell = floor(pq);
  var pk = 0.0;
  for (var k: i32 = 0; k < 9; k = k + 1) {
    let c = cell + vec2<f32>(f32(k % 3) - 1.0, f32(k / 3) - 1.0);
    let occ = step(hash13(vec3<f32>(c, 11.3)), 0.060);
    let off = vec2<f32>(hash13(vec3<f32>(c, 47.13)), hash13(vec3<f32>(c, 83.77)));
    pk += occ * (1.0 - smoothstep(0.0, 0.42, length(pq - (c + off))));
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
  let I = g * g * g * g * (turb * cloudOpacity(rho) * 1.85 + 0.80 * pk + hs) * outer * gain;
  let em = emT * I;
  return em;
}


fn nullAccel(p: vec3<f32>, h2: f32) -> vec3<f32> {
  let r2 = dot(p, p);
  let r5 = r2 * r2 * sqrt(r2);
  var acc = vec3<f32>(0.0);
  if (U.uGrav > 0.5) { acc = -3.0 * U.uM * h2 * p / r5; }
  else { acc = -U.uM * p / (r2 * sqrt(r2)); }
  return acc;
}

fn kerrRdd(ri: f32, lam: f32, a: f32) -> f32 {
  if (ri <= 0.1) { return 0.0; }
  let ri2 = ri * ri;
  let dl = ri2 - 2.0 * U.uM * ri + a * a;
  if (dl <= 1e-4) { return 0.0; }
  let la = lam - a;
  let P = ri2 + a * a - a * lam;
  let R3 = P * P - dl * la * la;
  let Rp = 4.0 * ri * P - 2.0 * (ri - U.uM) * la * la;
  let ri4 = ri2 * ri2;
  return clamp(Rp / (2.0 * ri4) - 2.0 * R3 / (ri4 * ri), -1e3, 1e3);
}

fn kerrPhid(ri: f32, lam: f32, a: f32) -> f32 {
  if (ri <= 0.1) { return 0.0; }
  let ri2 = ri * ri;
  let dl = ri2 - 2.0 * U.uM * ri + a * a;
  if (dl <= 1e-4) { return 0.0; }
  return clamp((lam - 2.0 * U.uM * (lam - a) / ri) / dl, -1e3, 1e3);
}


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
    let dt = clamp(0.040000000 * r, 0.010000000, 0.500000000);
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
      kPhi = kPhi - 6.2831853 * floor(kPhi / 6.2831853);
      kRi = max(ri0 + (dt / 6.0) * (w + 2.0 * w2 + 2.0 * w3 + w4), 0.0);
      kRdot = clamp(w + (dt / 6.0) * (f1 + 2.0 * f2 + 2.0 * f3 + f4), -1e3, 1e3);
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
    if (min(pz, pos.z) < 2.1000 && max(pz, pos.z) > -2.1000 && trans > 0.001) {
      let segLen = length(pos - pPrev);
      let ds = segLen / 6.0;
      let jit = hash13(vec3<f32>(glFrag, 7.7));
      for (var j: i32 = 0; j < 6; j = j + 1) {
        let frac = (f32(j) + jit) / 6.0;
        let sp = mix(pPrev, pos, frac);
        let hr = length(sp.xy);
        if (hr < U.uDiskIn || hr > U.uDiskOut) { continue; }
        let dens = slabDensity(sp.z, hr, U.uDiskIn, 0.30);
        if (dens < 0.02) { continue; }
        let rho = diskCloudRho(sp, U.uDiskIn, U.uDiskOut, U.uTime);
        let tRet = U.uTime - (sPrev + frac * segLen);
        let hs = hotspotField(sp, U.uDiskIn, U.uDiskOut, tRet);
        let em = diskEmit(sp, vel, cv.z, U.uM, U.uDiskIn, U.uDiskOut, U.uTime, U.uDiskTemp, U.uDiskGain, ds, rho, hs);
        let w = 3.0 * dens * cloudOpacity(rho) * ds;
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
    let vl = length(vel);
    let skyDir = select(normalize(vel0), vel / max(vl, 1e-6), U.uLens > 0.5 && vl > 1e-6);
    let sky = starLayer(skyDir, U.uStarDensity)
      + starLayer(skyDir, U.uStarBgDensity) * U.uStarBgGain
      + nebula(skyDir) * U.uNebula;
    color = sky * trans + redshiftDisk(diskAcc, U.uRedshift);
  }
  let safeColor = clamp(
    select(vec3<f32>(0.0), color, color == color),
    vec3<f32>(0.0),
    vec3<f32>(65000.0));
  return vec4<f32>(safeColor, select(1.0, 0.0, captured > 0.5));
}

