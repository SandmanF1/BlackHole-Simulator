// Solver hidrodinámico compresible 3D en GPU (MUSCL minmod + HLL + SSP-RK2).
// Estado conservativo en dos pares de texturas 3D Rgba32Float:
//   state_a = vec4(rho, mx, my, mz)
//   state_b = vec4(E, rho*Y, 0, 0) con E = P/(gamma-1) + 0.5*rho*|v|^2
// Eje de espín del proyecto: +Z (scene.wgsl: plano ecuatorial XY, r = length(p.xy)).
// Contrato de ejes auditado: la textura 3D usa (u,v,w) = (x,y,z) del mundo y el empaquetado
// conserva las componentes de velocidad en el mismo sistema (vx,vy,vz) para el Doppler real.
// Unidades G = c = M = 1.

struct Fluid3DParams {
  dims: vec4<u32>,
  domain: vec4<f32>,
  gravity: vec4<f32>,
  physics: vec4<f32>,
}

@group(0) @binding(0) var<uniform> P: Fluid3DParams;
@group(0) @binding(1) var texU0A: texture_3d<f32>;
@group(0) @binding(2) var texU0B: texture_3d<f32>;
@group(0) @binding(3) var texU1A: texture_3d<f32>;
@group(0) @binding(4) var texU1B: texture_3d<f32>;
@group(0) @binding(5) var outA: texture_storage_3d<rgba32float, write>;
@group(0) @binding(6) var outB: texture_storage_3d<rgba32float, write>;
@group(0) @binding(7) var packA: texture_storage_3d<rgba16float, write>;
@group(0) @binding(8) var packB: texture_storage_3d<rgba16float, write>;

const RHO_FLOOR: f32 = 1.0e-5;
const P_FLOOR: f32 = 1.0e-6;
const V_MAX: f32 = 0.72;
const CS_MAX: f32 = 0.60;
const RHO_MAX: f32 = 200.0;

struct Prim {
  rho: f32,
  vx: f32,
  vy: f32,
  vz: f32,
  p: f32,
  y: f32,
}

struct State {
  a: vec4<f32>,
  b: vec4<f32>,
}

fn isFin(x: f32) -> bool {
  return (x == x) && (abs(x) < 3.0e38);
}

fn gammaEos() -> f32 {
  return max(P.domain.w, 1.05);
}

fn primAdd(a: Prim, b: Prim) -> Prim {
  return Prim(a.rho + b.rho, a.vx + b.vx, a.vy + b.vy, a.vz + b.vz, a.p + b.p, a.y + b.y);
}

fn primScale(a: Prim, s: f32) -> Prim {
  return Prim(a.rho * s, a.vx * s, a.vy * s, a.vz * s, a.p * s, a.y * s);
}

fn clampPrim(q: Prim) -> Prim {
  let gam = gammaEos();
  let pMax = q.rho * CS_MAX * CS_MAX / gam;
  let rho = clamp(select(RHO_FLOOR, q.rho, isFin(q.rho)), RHO_FLOOR, RHO_MAX);
  var vx = select(0.0, q.vx, isFin(q.vx));
  var vy = select(0.0, q.vy, isFin(q.vy));
  var vz = select(0.0, q.vz, isFin(q.vz));
  let v2 = vx * vx + vy * vy + vz * vz;
  if (v2 > V_MAX * V_MAX) {
    let sc = V_MAX / sqrt(v2);
    vx *= sc;
    vy *= sc;
    vz *= sc;
  }
  var p = select(P_FLOOR, q.p, isFin(q.p));
  p = clamp(p, P_FLOOR, max(pMax, P_FLOOR));
  let y = clamp(select(0.0, q.y, isFin(q.y)), 0.0, 1.0);
  return Prim(rho, vx, vy, vz, p, y);
}

fn recover(a: vec4<f32>, b: vec4<f32>) -> Prim {
  let gam = gammaEos();
  let gm1 = gam - 1.0;
  let eFloor = P_FLOOR / gm1;
  var rho = select(RHO_FLOOR, a.x, isFin(a.x));
  rho = clamp(rho, RHO_FLOOR, RHO_MAX);
  var mx = select(0.0, a.y, isFin(a.y));
  var my = select(0.0, a.z, isFin(a.z));
  var mz = select(0.0, a.w, isFin(a.w));
  var vx = mx / rho;
  var vy = my / rho;
  var vz = mz / rho;
  let v2 = vx * vx + vy * vy + vz * vz;
  if (v2 > V_MAX * V_MAX) {
    let sc = V_MAX / sqrt(v2);
    vx *= sc;
    vy *= sc;
    vz *= sc;
  }
  var e = select(eFloor, b.x, isFin(b.x));
  var eint = e - 0.5 * rho * (vx * vx + vy * vy + vz * vz);
  if (!isFin(eint)) {
    eint = eFloor;
  }
  eint = max(eint, eFloor);
  var p = gm1 * eint;
  let pMax = rho * CS_MAX * CS_MAX / gam;
  if (p > pMax) {
    p = pMax;
  }
  p = max(p, P_FLOOR);
  var ry = select(0.0, b.y, isFin(b.y));
  ry = clamp(ry, 0.0, rho);
  return Prim(rho, vx, vy, vz, p, ry / rho);
}

fn primToState(q: Prim) -> State {
  let gam = gammaEos();
  let gm1 = gam - 1.0;
  let rho = clamp(select(RHO_FLOOR, q.rho, isFin(q.rho)), RHO_FLOOR, RHO_MAX);
  let vx = select(0.0, q.vx, isFin(q.vx));
  let vy = select(0.0, q.vy, isFin(q.vy));
  let vz = select(0.0, q.vz, isFin(q.vz));
  let p = max(select(P_FLOOR, q.p, isFin(q.p)), P_FLOOR);
  let e = p / gm1 + 0.5 * rho * (vx * vx + vy * vy + vz * vz);
  let y = clamp(select(0.0, q.y, isFin(q.y)), 0.0, 1.0);
  return State(
    vec4<f32>(rho, rho * vx, rho * vy, rho * vz),
    vec4<f32>(e, rho * y, 0.0, 0.0),
  );
}

fn normalVelocity(q: Prim, axis: i32) -> f32 {
  if (axis == 0) { return q.vx; }
  if (axis == 1) { return q.vy; }
  return q.vz;
}

fn fluxOf(q: Prim, axis: i32) -> State {
  let gam = gammaEos();
  let gm1 = gam - 1.0;
  let vn = normalVelocity(q, axis);
  let e = q.p / gm1 + 0.5 * q.rho * (q.vx * q.vx + q.vy * q.vy + q.vz * q.vz);
  var fa = vec4<f32>(
    q.rho * vn,
    q.rho * q.vx * vn,
    q.rho * q.vy * vn,
    q.rho * q.vz * vn,
  );
  if (axis == 0) { fa.y += q.p; }
  else if (axis == 1) { fa.z += q.p; }
  else { fa.w += q.p; }
  let fb = vec4<f32>(vn * (e + q.p), q.rho * q.y * vn, 0.0, 0.0);
  return State(fa, fb);
}

fn hll(qL: Prim, qR: Prim, axis: i32) -> State {
  let gam = gammaEos();
  let csL = clamp(sqrt(gam * qL.p / max(qL.rho, RHO_FLOOR)), 0.01, CS_MAX);
  let csR = clamp(sqrt(gam * qR.p / max(qR.rho, RHO_FLOOR)), 0.01, CS_MAX);
  let vnL = normalVelocity(qL, axis);
  let vnR = normalVelocity(qR, axis);
  let sl = min(vnL - csL, vnR - csR);
  let sr = max(vnL + csL, vnR + csR);
  let fl = fluxOf(qL, axis);
  let fr = fluxOf(qR, axis);
  if (sl >= 0.0) { return fl; }
  if (sr <= 0.0) { return fr; }
  let inv = 1.0 / max(sr - sl, 1.0e-6);
  let ql = primToState(qL);
  let qr = primToState(qR);
  let fa = (sr * fl.a - sl * fr.a + (qr.a - ql.a) * (sl * sr)) * inv;
  let fb = (sr * fl.b - sl * fr.b + (qr.b - ql.b) * (sl * sr)) * inv;
  return State(fa, fb);
}

fn minmod(a: f32, b: f32) -> f32 {
  if (a * b <= 0.0) { return 0.0; }
  let m = min(abs(a), abs(b));
  return select(m, -m, a < 0.0);
}

fn slopeOf(uC: f32, uL: f32, uR: f32) -> f32 {
  return minmod(uC - uL, uR - uC);
}

fn faceFlux(p0: Prim, p1: Prim, p2: Prim, p3: Prim, axis: i32) -> State {
  let s1 = Prim(
    minmod(p1.rho - p0.rho, p2.rho - p1.rho),
    minmod(p1.vx - p0.vx, p2.vx - p1.vx),
    minmod(p1.vy - p0.vy, p2.vy - p1.vy),
    minmod(p1.vz - p0.vz, p2.vz - p1.vz),
    minmod(p1.p - p0.p, p2.p - p1.p),
    minmod(p1.y - p0.y, p2.y - p1.y),
  );
  let s2 = Prim(
    minmod(p2.rho - p1.rho, p3.rho - p2.rho),
    minmod(p2.vx - p1.vx, p3.vx - p2.vx),
    minmod(p2.vy - p1.vy, p3.vy - p2.vy),
    minmod(p2.vz - p1.vz, p3.vz - p2.vz),
    minmod(p2.p - p1.p, p3.p - p2.p),
    minmod(p2.y - p1.y, p3.y - p2.y),
  );
  let qL = clampPrim(primAdd(p1, primScale(s1, 0.5)));
  let qR = clampPrim(primAdd(p2, primScale(s2, -0.5)));
  return hll(qL, qR, axis);
}

fn loadPrimAt(ix: i32, iy: i32, iz: i32, useU1: bool) -> Prim {
  let nx = i32(P.dims.x);
  let ny = i32(P.dims.y);
  let nz = i32(P.dims.z);
  let cx = clamp(ix, 0, nx - 1);
  let cy = clamp(iy, 0, ny - 1);
  let cz = clamp(iz, 0, nz - 1);
  var va: vec4<f32>;
  var vb: vec4<f32>;
  if (useU1) {
    va = textureLoad(texU1A, vec3<i32>(cx, cy, cz), 0);
    vb = textureLoad(texU1B, vec3<i32>(cx, cy, cz), 0);
  } else {
    va = textureLoad(texU0A, vec3<i32>(cx, cy, cz), 0);
    vb = textureLoad(texU0B, vec3<i32>(cx, cy, cz), 0);
  }
  var q = recover(va, vb);
  // Frontera exterior outflow sin reflujo: componente normal solo saliente o nula.
  if (ix < 0) { q.vx = min(q.vx, 0.0); }
  if (ix >= nx) { q.vx = max(q.vx, 0.0); }
  if (iy < 0) { q.vy = min(q.vy, 0.0); }
  if (iy >= ny) { q.vy = max(q.vy, 0.0); }
  if (iz < 0) { q.vz = min(q.vz, 0.0); }
  if (iz >= nz) { q.vz = max(q.vz, 0.0); }
  return q;
}

fn axisDivergence(ix: i32, iy: i32, iz: i32, axis: i32, useU1: bool) -> State {
  var ox = 0;
  var oy = 0;
  var oz = 0;
  if (axis == 0) { ox = 1; }
  else if (axis == 1) { oy = 1; }
  else { oz = 1; }
  let p0 = loadPrimAt(ix - 2 * ox, iy - 2 * oy, iz - 2 * oz, useU1);
  let p1 = loadPrimAt(ix - ox, iy - oy, iz - oz, useU1);
  let p2 = loadPrimAt(ix, iy, iz, useU1);
  let p3 = loadPrimAt(ix + ox, iy + oy, iz + oz, useU1);
  let p4 = loadPrimAt(ix + 2 * ox, iy + 2 * oy, iz + 2 * oz, useU1);
  let fL = faceFlux(p0, p1, p2, p3, axis);
  let fR = faceFlux(p1, p2, p3, p4, axis);
  let dx = select(
    2.0 * P.domain.x / f32(P.dims.x),
    2.0 * P.domain.y / f32(P.dims.z),
    axis == 2,
  );
  let inv = 1.0 / max(dx, 1.0e-4);
  return State((fR.a - fL.a) * inv, (fR.b - fL.b) * inv);
}

fn cellPos(ix: i32, iy: i32, iz: i32) -> vec3<f32> {
  let nx = f32(P.dims.x);
  let ny = f32(P.dims.y);
  let nz = f32(P.dims.z);
  let x = ((f32(ix) + 0.5) / nx * 2.0 - 1.0) * P.domain.x;
  let y = ((f32(iy) + 0.5) / ny * 2.0 - 1.0) * P.domain.x;
  let z = ((f32(iz) + 0.5) / nz * 2.0 - 1.0) * P.domain.y;
  return vec3<f32>(x, y, z);
}

fn computeRhsAt(ix: i32, iy: i32, iz: i32, useU1: bool) -> State {
  let dx = axisDivergence(ix, iy, iz, 0, useU1);
  let dy = axisDivergence(ix, iy, iz, 1, useU1);
  let dz = axisDivergence(ix, iy, iz, 2, useU1);
  var rhsA = -(dx.a + dy.a + dz.a);
  var rhsB = -(dx.b + dy.b + dz.b);

  let q = loadPrimAt(ix, iy, iz, useU1);
  let gam = gammaEos();
  let gm1 = gam - 1.0;
  let pos = cellPos(ix, iy, iz);
  let r = max(length(pos), 1.0e-4);
  let rhat = pos / r;
  let spin = P.gravity.x;
  let rGrav = P.gravity.y;
  let rSink = max(P.gravity.z, 0.05);

  // Gravedad efectiva de Kerr: Paczyński–Wiita con r_g = r_ISCO(a*)/3.
  let denom = max(r - rGrav, 0.25);
  var acc = -rhat / (denom * denom);

  // Lense–Thirring con J = a* \hat{z}, amortiguado suavemente dentro de r_sink.
  let v = vec3<f32>(q.vx, q.vy, q.vz);
  if (abs(spin) > 1.0e-6) {
    let jvec = vec3<f32>(0.0, 0.0, spin);
    let jr = dot(jvec, rhat);
    let bvec = jvec - 3.0 * jr * rhat;
    let r3 = max(r * r * r, 1.0e-3);
    let ltDamp = smoothstep(rSink, 2.2 * rSink, r);
    acc += (2.0 / r3) * cross(v, bvec) * ltDamp;
  }

  rhsA += vec4<f32>(0.0, q.rho * acc.x, q.rho * acc.y, q.rho * acc.z);
  rhsB.x += q.rho * dot(v, acc);

  // Enfriamiento radiativo: dE/dt = -(E_int - E_cool(r)) / t_cool.
  let eint = q.p / gm1;
  let epsCool = 0.008 + 0.06 * exp(-max(r - 2.5, 0.0) / 4.5);
  let tCool = 2.0 + 0.06 * r;
  let cool = clamp(P.gravity.w, 0.0, 1.0);
  rhsB.x -= cool * (eint - q.rho * epsCool) / tCool;

  // Sumidero absorbente hacia el horizonte.
  if (r < rSink) {
    let qd = clamp(1.0 - r / rSink, 0.0, 1.0);
    let rate = 8.0 + 10.0 * qd;
    let uc = primToState(q);
    let restA = vec4<f32>(RHO_FLOOR, 0.0, 0.0, 0.0);
    let restB = vec4<f32>(P_FLOOR / gm1, 0.0, 0.0, 0.0);
    rhsA -= rate * (uc.a - restA);
    rhsB -= rate * (uc.b - restB);
  }
  return State(rhsA, rhsB);
}

@compute @workgroup_size(4, 4, 4)
fn step_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= P.dims.x || gid.y >= P.dims.y || gid.z >= P.dims.z) {
    return;
  }
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  let iz = i32(gid.z);
  let coord = vec3<i32>(ix, iy, iz);
  let dt = P.domain.z;
  let stage = P.dims.w;

  var newA: vec4<f32>;
  var newB: vec4<f32>;
  if (stage == 0u) {
    let rhs = computeRhsAt(ix, iy, iz, false);
    let ua = textureLoad(texU0A, coord, 0);
    let ub = textureLoad(texU0B, coord, 0);
    let st = recover(ua + rhs.a * dt, ub + rhs.b * dt);
    let out = primToState(st);
    newA = out.a;
    newB = out.b;
  } else {
    let rhs = computeRhsAt(ix, iy, iz, true);
    let u0a = textureLoad(texU0A, coord, 0);
    let u0b = textureLoad(texU0B, coord, 0);
    let u1a = textureLoad(texU1A, coord, 0);
    let u1b = textureLoad(texU1B, coord, 0);
    let predA = u1a + rhs.a * dt;
    let predB = u1b + rhs.b * dt;
    let avgA = 0.5 * u0a + 0.5 * predA;
    let avgB = 0.5 * u0b + 0.5 * predB;
    let st = recover(avgA, avgB);
    let out = primToState(st);
    newA = out.a;
    newB = out.b;
  }
  textureStore(outA, coord, newA);
  textureStore(outB, coord, newB);
}

fn tangentialSpeedForPericenter(r0: f32, rp: f32, rg: f32) -> f32 {
  let dE = 1.0 / max(rp - rg, 0.25) - 1.0 / max(r0 - rg, 0.25);
  let denom = max(1.0 / (rp * rp) - 1.0 / (r0 * r0), 1.0e-6);
  let h2 = max(2.0 * dE / denom, 0.0);
  return clamp(sqrt(h2) / max(r0, 0.1), 0.05, 0.68);
}

struct CloudOut {
  rho: f32,
  vel: vec3<f32>,
  cs: f32,
}

fn evalCloud(
  pos: vec3<f32>,
  center: vec3<f32>,
  eT: vec3<f32>,
  vt: f32,
  radius: f32,
  seed: f32,
) -> CloudOut {
  let d = pos - center;
  // Nube 3D ligeramente aplanada en el eje de espín (+Z) para conservar morfología de disco/órbita.
  let dShape = vec3<f32>(d.x, d.y, d.z * 1.3);
  let dl = length(dShape);
  let w1 = sin(0.75 * d.x + 0.6 * d.y - 0.9 * d.z + 1.1 + seed);
  let w2 = cos(1.1 * d.x - 0.8 * d.y + 0.7 * d.z - 0.4 + seed * 0.7);
  let w3 = sin(1.9 * d.x + 1.4 * d.y - 1.2 * d.z + 2.3 - seed * 0.5);
  let shape = max(1.0 + 0.22 * w1 + 0.14 * w2, 0.55);
  let win = 1.0 - smoothstep(radius * 0.75, radius * 1.35, dl);
  let env = exp(-(dl * dl) / (radius * radius * shape * shape)) * win;
  let clump = 0.25 * sin(1.35 * d.x + 0.95 * d.z + 0.4 + seed)
    * cos(1.2 * d.y - 0.8 * d.z - seed);
  let rho = max(3.0 * env * (1.0 + 0.30 * w2 + 0.22 * w3 + clump), 0.0);
  var vel = eT * vt;
  vel.x += vt * (0.12 * sin(1.3 * d.y + 0.7 * d.z + 0.5 + seed)
    + 0.08 * cos(2.1 * d.z - 1.2 * d.x));
  vel.y += vt * (0.10 * cos(1.1 * d.x - 0.9 * d.z + 1.7 - seed)
    + 0.07 * sin(1.8 * d.z + 0.4));
  vel.z += vt * (0.10 * sin(1.5 * d.x + 1.1 * d.y - 0.8 + seed)
    + 0.08 * cos(1.7 * d.y + 0.9 * d.z));
  let cs = 0.26 * (0.9 + 0.16 * w1 + 0.10 * w3);
  return CloudOut(rho, vel, max(cs, 0.05));
}

@compute @workgroup_size(4, 4, 4)
fn init_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= P.dims.x || gid.y >= P.dims.y || gid.z >= P.dims.z) {
    return;
  }
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  let iz = i32(gid.z);
  let coord = vec3<i32>(ix, iy, iz);
  let pos = cellPos(ix, iy, iz);
  let gam = gammaEos();
  let rg = P.gravity.y;
  let spin = P.gravity.x;
  let scenario = P.dims.w;

  var rho = RHO_FLOOR;
  var vel = vec3<f32>(0.0);
  var p = P_FLOOR;
  var tracer = 0.0;

  if (scenario == 0u) {
    let r0 = 17.0;
    let rp = 8.0;
    let inc = 0.14;
    let eR = vec3<f32>(1.0, 0.0, 0.0);
    let eT = vec3<f32>(0.0, cos(inc), sin(inc));
    let center = eR * r0;
    let vt = tangentialSpeedForPericenter(r0, rp, rg);
    let c = evalCloud(pos, center, eT, vt, 5.0, 0.0);
    if (c.rho > RHO_FLOOR) {
      rho = max(c.rho, RHO_FLOOR);
      // Flujo radial suave de caída para acortar la fase de aproximación.
      let d = pos - center;
      let dl = max(length(d), 1.0e-3);
      vel = c.vel - (d / dl) * 0.02;
      p = max(rho * c.cs * c.cs / gam, P_FLOOR);
      tracer = clamp(rho / 0.2, 0.0, 1.0);
    }
  } else if (scenario == 1u) {
    let phiA = 0.31;
    let phiB = -0.31;
    let rA = 12.5;
    let rB = 12.0;
    let eRA = vec3<f32>(cos(phiA), sin(phiA), 0.0);
    let eRB = vec3<f32>(cos(phiB), sin(phiB), 0.0);
    let tiltA = 6.0 * 0.0174533;
    let tiltB = -12.0 * 0.0174533;
    let ePhiA = vec3<f32>(-sin(phiA), cos(phiA), 0.0);
    let ePhiB = vec3<f32>(-sin(phiB), cos(phiB), 0.0);
    let eTA = normalize(ePhiA + vec3<f32>(0.0, 0.0, tan(tiltA)));
    let eTB = normalize(ePhiB + vec3<f32>(0.0, 0.0, tan(tiltB)));
    let vtA = tangentialSpeedForPericenter(rA, 7.0, rg);
    let vtB = 0.55 * tangentialSpeedForPericenter(rB, 9.0, rg);
    let cA = evalCloud(pos, eRA * rA, eTA, vtA, 4.0, 1.3);
    let cB = evalCloud(pos, eRB * rB, eTB, vtB, 3.4, -2.1);
    let rhoA = cA.rho;
    let rhoB = cB.rho;
    if (rhoA + rhoB > RHO_FLOOR) {
      rho = max(rhoA + rhoB, RHO_FLOOR);
      let mom = rhoA * (cA.vel - eRA * 0.025) + rhoB * (cB.vel - eRB * 0.06);
      vel = mom / rho;
      p = max(
        (rhoA * cA.cs * cA.cs + rhoB * cB.cs * cB.cs) / gam,
        P_FLOOR,
      );
      tracer = clamp(rho / 0.2, 0.0, 1.0);
    }
  } else {
    let rcyl = length(pos.xy);
    let r0 = 13.5;
    let aT = 3.0;
    let zS = 1.2;
    let dr = rcyl - r0;
    let d2 = (dr * dr) / (aT * aT) + (pos.z * pos.z) / (zS * zS);
    let env = max(exp(-d2) - 0.05, 0.0);
    let phi = atan2(pos.y, pos.x);
    let perturb = 1.0 + 0.20 * sin(2.0 * phi + 0.7) * cos(pos.z * 1.1)
      + 0.14 * sin(3.0 * phi - 0.4) + 0.10 * cos(2.6 * pos.z + 2.0 * phi);
    let rhoT = 2.6 * env * perturb;
    if (rhoT > RHO_FLOOR) {
      rho = max(rhoT, RHO_FLOOR);
      let vtBase = clamp(
        sqrt(max(rcyl, 0.5)) / max(rcyl - rg, 0.3),
        0.05,
        0.68,
      );
      let dphi = 0.05 * sin(2.0 * phi + pos.z * 0.6) + 0.035 * sin(3.0 * phi - 1.1);
      let vphi = vtBase * (1.0 + dphi);
      let vr = 0.04 * sin(2.0 * phi + 0.9) * cos(pos.z * 0.7 + 1.2);
      let vz = 0.035 * sin(3.0 * phi - 1.1) * cos(pos.z * 0.7);
      vel = vec3<f32>(
        -sin(phi) * vphi + cos(phi) * vr,
        cos(phi) * vphi + sin(phi) * vr,
        vz,
      );
      let csT = 0.24 * (0.75 + 0.25 * env) * (1.0 + 0.22 * sin(3.0 * phi + 1.3 * pos.z - 0.5));
      p = max(rho * csT * csT / gam, P_FLOOR);
      tracer = clamp(env * 3.0, 0.0, 1.0);
    }
  }

  let v2 = vel.x * vel.x + vel.y * vel.y + vel.z * vel.z;
  if (v2 > V_MAX * V_MAX) {
    let sc = V_MAX / sqrt(v2);
    vel *= sc;
  }
  let rhoOut = clamp(select(RHO_FLOOR, rho, isFin(rho)), RHO_FLOOR, RHO_MAX);
  let pOut = max(select(P_FLOOR, p, isFin(p)), P_FLOOR);
  let e = pOut / (gam - 1.0) + 0.5 * rhoOut * dot(vel, vel);
  let ry = rhoOut * clamp(select(0.0, tracer, isFin(tracer)), 0.0, 1.0);
  textureStore(
    outA,
    coord,
    vec4<f32>(rhoOut, rhoOut * vel.x, rhoOut * vel.y, rhoOut * vel.z),
  );
  textureStore(outB, coord, vec4<f32>(e, ry, 0.0, 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn pack_main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= P.dims.x || gid.y >= P.dims.y || gid.z >= P.dims.z) {
    return;
  }
  let coord = vec3<i32>(i32(gid.x), i32(gid.y), i32(gid.z));
  let va = textureLoad(texU0A, coord, 0);
  let vb = textureLoad(texU0B, coord, 0);
  let q = recover(va, vb);
  let gam = gammaEos();
  let eint = q.p / (gam - 1.0);
  let eps = eint / max(q.rho, RHO_FLOOR);
  let tSim = clamp(6500.0 * eps / 0.06, 400.0, 80000.0);
  let gasOn = q.rho > RHO_FLOOR * 1.2;
  let rhoOut = select(0.0, q.rho, gasOn);
  let tOut = select(0.0, tSim, gasOn);
  let vx = select(0.0, q.vx, gasOn);
  let vy = select(0.0, q.vy, gasOn);
  let vz = select(0.0, q.vz, gasOn);
  let y = select(0.0, q.y, gasOn);
  textureStore(packA, coord, vec4<f32>(rhoOut, tOut, vx, vy));
  textureStore(packB, coord, vec4<f32>(vz, y, 0.0, 0.0));
}
