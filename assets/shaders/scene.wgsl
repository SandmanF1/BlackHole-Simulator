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
  uGrmhdEnabled: f32,
  uGrmhdParams: vec4<f32>,
  uGrmhdBlend: vec4<f32>,
  uStarCatalog: vec4<f32>,
  uJetParams: vec4<f32>,
  uJetExtra: vec4<f32>,
}
struct StarRecord {
  dirMag: vec4<f32>,
  phys: vec4<f32>,
}
@group(0) @binding(0) var<uniform> U: SceneUniforms;
@group(0) @binding(1) var uPlanckLut: texture_2d<f32>;
@group(0) @binding(2) var uGrmhdVolA: texture_3d<f32>;
@group(0) @binding(3) var uGrmhdSamp: sampler;
@group(0) @binding(4) var uGrmhdVolB: texture_3d<f32>;
@group(0) @binding(5) var uFluid2D: texture_2d<f32>;
@group(0) @binding(6) var uFluidSamp: sampler;
@group(0) @binding(7) var<storage, read> uStarCells: array<vec2<u32>>;
@group(0) @binding(8) var<storage, read> uStarRecords: array<StarRecord>;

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
  let n0 = vnoise2(p_in);
  let n1 = vnoise2(p_in * 2.03 + vec2<f32>(17.1));
  return (n0 + 0.5 * n1) / 1.5;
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
  return (vnoise3(p) + 0.5 * vnoise2(p.xy * 2.03 + vec2<f32>(17.1 + p.z))) / 1.5;
}

fn cloudDensity(qz: vec3<f32>) -> f32 {
  let wq = qz * 0.70;
  let wn = vnoise3(wq + vec3<f32>(31.7)) - 0.5;
  let pw = wq + 0.70 * vec3<f32>(wn, -wn, 0.0);
  let n0 = vnoise3(pw);
  let r0 = 1.0 - abs(2.0 * n0 - 1.0);
  let n1 = vnoise3(pw * 2.07 + vec3<f32>(13.5));
  let r1 = 1.0 - abs(2.0 * n1 - 1.0);
  let val = (r0 * r0 + 0.5 * r1 * r1) / 1.5;
  return smoothstep(0.35, 0.70, val);
}

fn cloudOpacity(rho: f32) -> f32 {
  return 0.15 + (1.0 - 0.15) * rho;
}

fn omegaKerrDisk(r: f32, m: f32, spin: f32) -> f32 {
  let rm = max(r / max(m, 1e-4), 1.05);
  return 1.0 / (max(m, 1e-4) * (rm * sqrt(rm) + spin));
}

fn diskAdvPhase(r: f32, rIn: f32, time: f32) -> f32 {
  let rc = 1.361111 * rIn;
  let omC = omegaKerrDisk(rc, U.uM, U.uSpin);
  let omR = omegaKerrDisk(r, U.uM, U.uSpin);
  let rigid = omC * time;
  let diff = (omR - omC) * time;
  return rigid + 3.141593 * tanh(diff / 3.141593);
}

// Advección diferencial Kepleriana + arrastre de marcos Kerr en coordenadas log-polares
// con mapa de flujo de doble fase (dual-phase) para que la cizalladura de marea estire
// continuamente el gas en brazos espirales tangenciales sin congelarse nunca como cuerpo rígido
// ni producir estrías radiales perpendiculares.
fn spiralFlowSample(r: f32, phi: f32, z: f32, rIn: f32, omR: f32, tPhase: f32, seedOff: f32) -> f32 {
  let lnR = log(max(r / max(rIn, 1.0), 1.0));
  // Atenuación anti-aliasing de octavas altas y enrollamiento cerca de r_in con a* alto
  let highSpin = smoothstep(0.75, 0.998, abs(U.uSpin));
  let innerBand = 1.0 - smoothstep(0.0, 0.48, lnR);
  let aaAtten = 1.0 - 0.70 * highSpin * innerBand;
  let ltBoost = 1.0 + 0.65 * abs(U.uSpin) * exp(-2.2 * lnR) * (0.40 + 0.60 * aaAtten);
  let spiralTwist = 4.2 * lnR * ltBoost;
  let phiAdv = phi - omR * tPhase + spiralTwist;
  // Muestreo en anillo suave (cos/sin en coordenadas espirales) para 0 costuras en phi = ±pi
  let radScale = 1.65 * lnR;
  let u1 = vec3<f32>(cos(phiAdv) * (1.2 + radScale), sin(phiAdv) * (1.2 + radScale), z * 2.2 + seedOff);
  let u2 = vec3<f32>(cos(2.0 * phiAdv + 1.1) * (2.4 + 1.8 * radScale), sin(2.0 * phiAdv + 1.1) * (2.4 + 1.8 * radScale), z * 3.8 - seedOff * 0.7);
  let n1 = vnoise3(u1 * 1.15);
  let n2 = vnoise3(u2 * 1.45 + vec3<f32>(7.3, -11.2, 3.1));
  let n3 = vnoise3(u1 * 3.10 + vec3<f32>(-14.1, 6.7, 9.2));
  return clamp(0.50 * n1 + 0.32 * n2 + 0.18 * mix(0.5, n3, aaAtten), 0.0, 1.0);
}

fn diskCloudRho(p: vec3<f32>, rIn: f32, rOut: f32, time: f32) -> f32 {
  let r = length(p.xy);
  if (r < rIn || r > rOut) { return 0.0; }
  if (abs(time) < 1e-5 && U.uGrmhdBlend.z < 0.5) {
    return cloudDensity(p);
  }
  let phi = atan2(p.y, p.x);
  let omR = omegaKerrDisk(r, U.uM, U.uSpin);
  let tCycle = 240.0;
  let tNorm = time / tCycle;
  let u0 = fract(tNorm);
  let u1 = fract(tNorm + 0.5);
  let w0 = 1.0 - abs(2.0 * u0 - 1.0);
  let w1 = 1.0 - w0;
  let c0 = floor(tNorm);
  let c1 = floor(tNorm + 0.5);
  let s0 = spiralFlowSample(r, phi, p.z, rIn, omR, (u0 - 0.5) * tCycle, c0 * 3.7);
  let s1 = spiralFlowSample(r, phi, p.z, rIn, omR, (u1 - 0.5) * tCycle, c1 * 3.7 + 19.3);
  return smoothstep(0.24, 0.78, w0 * s0 + w1 * s1);
}

fn hotspotField(p: vec3<f32>, rIn: f32, rOut: f32, time: f32) -> f32 {
  let r = length(p.xy);
  if (r < rIn || r > rOut) { return 0.0; }
  let width = rOut - rIn;
  let phiP = atan2(p.y, p.x);
  let omLocal = omegaKerrDisk(r, U.uM, U.uSpin);
  var sum = 0.0;
  for (var i: i32 = 0; i < 5; i = i + 1) {
    let fi = f32(i);
    let h0 = hash13(vec3<f32>(fi, 17.30, 1.7));
    let h1 = hash13(vec3<f32>(fi, 17.30, 5.3));
    let h2 = hash13(vec3<f32>(fi, 17.30, 9.1));
    let h3 = hash13(vec3<f32>(fi, 17.30, 3.9));
    let life = 350.0 + 350.0 * h3;
    let cyc = floor((time + life * h1) / life);
    let phase = fract((time + life * h1) / life);
    let env = select(pow(sin(3.14159265 * phase), 1.4), 1.0, abs(time) < 1e-5);
    let rSeed = select(hash13(vec3<f32>(fi, cyc, 7.1)), h0, abs(time) < 1e-5);
    let pSeed = select(hash13(vec3<f32>(fi, cyc, 11.3)), h1, abs(time) < 1e-5);
    let ri = mix(rIn + 0.10 * width, rOut - 0.10 * width, rSeed);
    let omI = omegaKerrDisk(ri, U.uM, U.uSpin);
    let age = phase * life;
    let ang = 6.2831853 * pSeed + omI * time;
    let amp = 0.85 * (0.45 + 0.55 * h2) * env;
    let sigR = 1.10 * (0.7 + 0.6 * h3);
    // Estiramiento espiral diferencial a lo largo de la órbita Kepleriana
    let dR = r - ri;
    let dPhiRaw = phiP - (ang + clamp((omLocal - omI) * age, -1.8, 1.8));
    let dPhi = atan2(sin(dPhiRaw), cos(dPhiRaw));
    let arcDist = ri * dPhi;
    let sigPhi = sigR * (1.0 + 1.6 * phase);
    sum += amp * exp(-(dR * dR) / (sigR * sigR) - (arcDist * arcDist) / (sigPhi * sigPhi));
  }
  return min(sum, 0.85);
}

// LUT espectral de Planck precalculada en f64 (1024 muestras Rgba32Float en eje ln(T) ∈ [300 K, 1e7 K]).
// Interpolación lineal manual con textureLoad + mix: 100% wasm32-safe sin FLOAT32_FILTERABLE.
fn planckBand(T: f32) -> vec3<f32> {
  let t = clamp(T, 300.0, 1.0e7);
  let lnMin = 5.7037825;   // ln(300.0)
  let lnMax = 16.118096;   // ln(1.0e7)
  let u = clamp((log(t) - lnMin) / (lnMax - lnMin), 0.0, 1.0);
  let pos = u * 1023.0;
  let i0 = min(i32(floor(pos)), 1023);
  let i1 = min(i0 + 1, 1023);
  let frac = pos - f32(i0);
  let c0 = textureLoad(uPlanckLut, vec2<i32>(i0, 0), 0).rgb;
  let c1 = textureLoad(uPlanckLut, vec2<i32>(i1, 0), 0).rgb;
  return mix(c0, c1, frac);
}

// Búsqueda espacial 3x3 en cubemap BHCAT001 + PSF analítica nítida + colorimetría Planck (R14.2).
fn dirToCubemapFaceUv(d: vec3<f32>) -> vec3<f32> {
  let ax = abs(d.x);
  let ay = abs(d.y);
  let az = abs(d.z);
  var face = 0.0;
  var sc = 0.0;
  var tc = 0.0;
  var ma = 1.0;
  if (ax >= ay && ax >= az) {
    if (d.x >= 0.0) {
      face = 0.0; sc = -d.z; tc = -d.y; ma = ax;
    } else {
      face = 1.0; sc = d.z; tc = -d.y; ma = ax;
    }
  } else if (ay >= ax && ay >= az) {
    if (d.y >= 0.0) {
      face = 2.0; sc = d.x; tc = d.z; ma = ay;
    } else {
      face = 3.0; sc = d.x; tc = -d.z; ma = ay;
    }
  } else if (d.z >= 0.0) {
    face = 4.0; sc = d.x; tc = -d.y; ma = az;
  } else {
    face = 5.0; sc = -d.x; tc = -d.y; ma = az;
  }
  let inv = 0.5 / max(ma, 1e-8);
  let u = clamp(sc * inv + 0.5, 0.0, 1.0);
  let v = clamp(tc * inv + 0.5, 0.0, 1.0);
  return vec3<f32>(face, u, v);
}

// fBM fractal en 3D para nubes estelares y polvo interestelar de la Vía Láctea (espacio celeste J2000).
fn fbmGalaxy(p_in: vec3<f32>) -> f32 {
  var p = p_in;
  var sum = 0.0;
  var amp = 0.52;
  var norm = 0.0;
  for (var i: i32 = 0; i < 4; i = i + 1) {
    sum += amp * vnoise3(p);
    norm += amp;
    p = p * 2.07 + vec3<f32>(13.1, -9.7, 7.3);
    amp *= 0.50;
  }
  return sum / norm;
}

// Micro-estrellas densas sub-píxel (1–2 px nítidos) en espacio celeste de mundo (polvo estelar granular).
fn microStarField(d: vec3<f32>, freq: f32, seedOff: vec3<f32>, densityBoost: f32) -> vec3<f32> {
  let p = d * freq + seedOff;
  let c = floor(p);
  let f = p - c;
  let sp = vec3<f32>(
    hash13(c + vec3<f32>(11.3, 3.1, 7.7)),
    hash13(c + vec3<f32>(27.1, 19.4, 5.2)),
    hash13(c + vec3<f32>(43.7, 13.9, 29.1)),
  );
  let dist = length(f - sp);
  let rnd = hash13(c + vec3<f32>(71.9, 53.3, 17.1));
  let thresh = clamp(0.84 - 0.48 * densityBoost, 0.30, 0.88);
  if (rnd < thresh) { return vec3<f32>(0.0); }
  let u = (rnd - thresh) / max(1.0 - thresh, 1e-4);
  let rad = mix(0.055, 0.135, u);
  let core = 1.0 - smoothstep(0.0, rad, dist);
  let lum = core * core * core * pow(u, 2.0) * 0.42;
  // Paleta espectral realista (azules O/B, blancas A/F, cálidas G/K)
  let cRnd = hash13(c + vec3<f32>(97.1, 11.7, 61.3));
  let col = mix(
    mix(vec3<f32>(0.65, 0.78, 1.00), vec3<f32>(0.98, 0.96, 0.92), smoothstep(0.0, 0.52, cRnd)),
    vec3<f32>(1.00, 0.76, 0.48),
    smoothstep(0.52, 1.0, cRnd),
  );
  return col * lum;
}

// Vía Láctea fotográfica en marco celeste J2000 (inspirada en panoramas ESO/Paranal):
// - Bulbo galáctico cálido (Sgr A*) + brazos estelares azul-plata + asociaciones OB tenues.
// - Filamentos fractales de polvo oscuro (Great Rift / Pipe Nebula) con enrojecimiento físico
//   exp(-tau * (0.75, 1.18, 1.75)) que tallan siluetas oscuras con bordes marrón-ámbar.
// - Campo granular de micro-estrellas densas extinguido por el mismo polvo interestelar.
fn galacticBandDiffuse(dirWorld: vec3<f32>) -> vec3<f32> {
  let d = normalize(dirWorld);
  // Base ortonormal galáctica J2000: NGP (RA=192.86°, Dec=+27.13°), Sgr A* (RA=266.41°, Dec=-28.94°)
  let gPole = vec3<f32>(-0.867666, -0.198076, 0.455984);
  let gCenter = vec3<f32>(-0.054876, -0.873437, -0.483835);
  let gEast = cross(gPole, gCenter);

  let bSin = dot(d, gPole);
  let b2 = bSin * bSin;
  let gx = dot(d, gCenter);
  let gy = dot(d, gEast);
  // Coordenada 3D estirada a lo largo del plano galáctico para filamentos alargados
  let gPos = vec3<f32>(gx, gy, bSin * 2.4);

  // Envolvente de latitud galáctica: banda estrecha + halo exterior muy sutil
  let coreBand = exp(-48.0 * b2);
  let haloBand = 0.20 * exp(-10.0 * b2);
  let bandEnv = coreBand + haloBand;
  if (bandEnv < 0.004) { return vec3<f32>(0.0); }

  // Bulbo galáctico cálido en Sagitario (gx > 0) y brazos espirales con estructura a lo largo de los 360°
  let centerFocus = max(gx, 0.0);
  let bulge = exp(-16.0 * b2) * pow(centerFocus, 3.2);
  let innerDisk = exp(-36.0 * b2) * (0.55 + 0.45 * pow(max(0.5 + 0.5 * gx, 0.0), 1.4));

  // Domain-warped fBM para nubes estelares grumosas (sin manchas lisas de humo)
  let warp = vec3<f32>(
    fbmGalaxy(gPos * 2.6 + vec3<f32>(3.1, -5.7, 1.4)) - 0.5,
    fbmGalaxy(gPos * 2.6 + vec3<f32>(-8.3, 4.2, 6.9)) - 0.5,
    fbmGalaxy(gPos * 2.6 + vec3<f32>(5.5, 9.1, -3.7)) - 0.5,
  );
  let wPos = gPos + 0.28 * warp;
  let starCloudFbm = fbmGalaxy(wPos * 5.2 + vec3<f32>(11.3, -4.7, 7.1));
  let starCloudFine = vnoise3(wPos * 16.0 + vec3<f32>(-6.1, 13.4, 2.9));
  let cloudStruct = smoothstep(0.24, 0.80, 0.65 * starCloudFbm + 0.35 * starCloudFine);

  // Polvo interestelar oscuro con rango dinámico completo:
  // ventanas despejadas (tau ~ 0) -> velos translúcidos rojizos (tau ~ 0.5..2.5) -> núcleos totalmente opacos (tau > 12).
  let d1 = fbmGalaxy(wPos * 4.4 + vec3<f32>(-12.7, 8.3, 4.1));
  let d2 = fbmGalaxy(wPos * 10.5 + vec3<f32>(19.2, -14.1, 9.6));
  let d3 = vnoise3(wPos * 24.0 + vec3<f32>(-4.5, 22.1, -11.3));
  let ridge1 = 1.0 - abs(2.0 * d1 - 1.0);
  let ridge2 = 1.0 - abs(2.0 * d2 - 1.0);
  // Modulacion de gran escala para alternar ventanas limpias con bancos densos opacos (estilo Coal Sack / Great Rift)
  let clumpMask = smoothstep(0.28, 0.78, fbmGalaxy(wPos * 2.2 + vec3<f32>(7.9, -15.3, 3.4)));
  let dustRaw = (pow(ridge1, 1.55) * 0.58 + pow(ridge2, 1.85) * 0.48 + d3 * 0.16) * (0.35 + 0.95 * clumpMask);
  let bRift = bSin - 0.025 * sin(gy * 5.0 + 0.6);
  let riftEnv = exp(-120.0 * bRift * bRift) + 0.55 * exp(-34.0 * b2) * smoothstep(0.38, 0.80, d1);
  // Velo translúcido + núcleos densos no lineales que alcanzan opacidad total (tau >> 10)
  let veilTau = max(dustRaw - 0.24, 0.0) * 3.2 * riftEnv;
  let coreTau = pow(max(dustRaw - 0.44, 0.0), 1.9) * 58.0 * riftEnv;
  let dustTau = veilTau + coreTau;
  // Extinción física con enrojecimiento interestelar (bordes marrón-ámbar -> centros negro carbón 100% opacos)
  let dustExt = exp(-dustTau * vec3<f32>(0.70, 1.22, 1.88));

  // Luz estelar integrada con mayor contraste entre zonas ricas y pobres en materia
  let cloudHi = pow(cloudStruct, 1.45);
  let bulgeCol = vec3<f32>(1.00, 0.82, 0.58) * (bulge * (0.35 + 1.25 * cloudHi) * 0.095);
  let armCol = mix(vec3<f32>(0.52, 0.64, 0.90), vec3<f32>(0.94, 0.84, 0.70), cloudHi)
    * (innerDisk * (0.08 + 1.35 * cloudHi) * 0.032);
  let obPatch = vec3<f32>(0.55, 0.74, 1.00) * (coreBand * smoothstep(0.60, 0.88, starCloudFine) * 0.026);

  // Dos capas de micro-estrellas densas ultra-finas (1–2 px) ancladas al mundo
  let starDensity = clamp(coreBand * 0.95 + bulge * 0.70 + haloBand * 0.45, 0.0, 1.0);
  let microStars = (microStarField(d, 420.0, vec3<f32>(1.7, -3.3, 5.1), starDensity)
                  + microStarField(d, 760.0, vec3<f32>(-7.1, 11.9, -2.3), starDensity) * 0.70)
                  * (0.15 + 0.85 * bandEnv);

  // Aplicar la extinción del polvo oscuro TANTO al resplandor como a las micro-estrellas detrás del polvo
  var total = (bulgeCol + armCol + obPatch + microStars * 0.34) * dustExt;
  // Matiz opcional de la Vía Láctea (U.uJetExtra.y: 0=Neutro, 1=Verdoso, 2=Violáceo)
  if (U.uJetExtra.y > 0.5 && U.uJetExtra.y < 1.5) {
    total = total * vec3<f32>(0.70, 1.12, 0.90);
  } else if (U.uJetExtra.y >= 1.5) {
    total = total * vec3<f32>(0.88, 0.76, 1.18);
  }
  return min(total, vec3<f32>(0.24));
}

fn starCatalogSky(dirWorld: vec3<f32>) -> vec3<f32> {
  let skyDir = normalize(dirWorld);
  let gridRes = max(i32(U.uStarCatalog.y + 0.5), 4);
  let exposure = max(U.uStarCatalog.z, 0.05);
  let fuv = dirToCubemapFaceUv(skyDir);
  let face = i32(fuv.x + 0.5);
  let ix0 = clamp(i32(floor(fuv.y * f32(gridRes))), 0, gridRes - 1);
  let iy0 = clamp(i32(floor(fuv.z * f32(gridRes))), 0, gridRes - 1);
  // Tamaño angular de píxel en radianes (PSF puntual 1–2 px nítida bajo fuerte magnificación gravitacional)
  let pxAng = clamp(2.0 / max(U.uFocal * U.uResolution.y, 120.0), 0.0004, 0.005);
  let sigCore = 0.55 * pxAng;
  let sigHalo = 2.60 * pxAng;
  let invCore2 = 1.0 / (sigCore * sigCore);
  let invHalo2 = 1.0 / (sigHalo * sigHalo);
  let maxTheta2 = (4.2 * sigHalo) * (4.2 * sigHalo);

  var acc = vec3<f32>(0.0);
  for (var dy: i32 = -1; dy <= 1; dy = dy + 1) {
    let iy = iy0 + dy;
    if (iy < 0 || iy >= gridRes) { continue; }
    for (var dx: i32 = -1; dx <= 1; dx = dx + 1) {
      let ix = ix0 + dx;
      if (ix < 0 || ix >= gridRes) { continue; }
      let cellIdx = (face * gridRes + iy) * gridRes + ix;
      let cell = uStarCells[cellIdx];
      let endIdx = cell.x + min(cell.y, 24u);
      for (var k: u32 = cell.x; k < endIdx; k = k + 1u) {
        let rec = uStarRecords[k];
        let diff = skyDir - rec.dirMag.xyz;
        let d2 = dot(diff, diff);
        if (d2 > maxTheta2) { continue; }
        let flux = rec.phys.y * exposure;
        let haloAmp = 0.06 * clamp(flux, 0.0, 2.0);
        let psf = exp(-d2 * invCore2) + haloAmp * exp(-d2 * invHalo2);
        let col = planckBand(rec.phys.x);
        acc += col * (psf * flux * 2.6);
      }
    }
  }
  // Control independiente de la Vía Láctea (desacoplado de Exposición estelar)
  let bandIntensity = clamp(U.uStarCatalog.w, 0.0, 1.0);
  if (bandIntensity > 0.001) {
    acc += galacticBandDiffuse(skyDir) * bandIntensity;
  }
  return acc;
}

fn jetRadiusAtZ(absZ: f32, openAngle: f32) -> f32 {
  let zBase = max(U.uHorizonR * 1.25, 1.45 * U.uM);
  let rBase = max(U.uHorizonR * 0.92, 1.15 * U.uM) * clamp(openAngle / 0.16, 0.45, 2.2);
  let zScale = 3.5 * U.uM;
  return rBase * pow(1.0 + max(0.0, absZ - zBase) / zScale, 0.58);
}

// Emisión volumétrica de jets bipolares relativistas (mecanismo Blandford–Znajek, R15-fix):
// - Embudo parabólico anclado a ~0.92 r_+ con vaina hueca (limb-brightened sheath).
// - Rampa física de lanzamiento/aceleración (1.3 r_+ -> 4.5 r_+) + redshift gravitacional g_grav en la base.
// - Espectro sincrotrón físico en el visible (azul-blanco frío tipo M87* -> blanco-cian con beaming alto).
fn evalRelativisticJet(sp: vec3<f32>, rayVel: vec3<f32>, ds: f32) -> vec4<f32> {
  let absZ = abs(sp.z);
  let zBase = max(U.uHorizonR * 1.25, 1.45 * U.uM);
  let zMax = 44.0 * U.uM;
  if (absZ < zBase || absZ > zMax) { return vec4<f32>(0.0); }
  let rJet = jetRadiusAtZ(absZ, U.uJetParams.z);
  let rCyl = length(sp.xy);
  if (rCyl > rJet * 1.30) { return vec4<f32>(0.0); }

  // Eficiencia Blandford–Znajek: P_BZ ∝ (a* / r_+)^2, normalizada a 1.0 en a* = 0.90
  let aAbs = abs(U.uSpin);
  let rPlus = max(U.uHorizonR / max(U.uM, 1e-4), 1.02);
  let omegaH = aAbs / (2.0 * rPlus);
  let bzPower = clamp((omegaH * omegaH) / 0.098, 0.0, 2.8);
  if (bzPower < 1e-4) { return vec4<f32>(0.0); }

  // Rampa física de lanzamiento y aceleración magnética (zona de estancamiento -> flujo relativista)
  let zAccel = smoothstep(U.uHorizonR * 1.30, U.uHorizonR * 4.50, absZ);
  if (zAccel < 1e-4) { return vec4<f32>(0.0); }
  let rSph = max(length(sp), U.uHorizonR * 1.02);
  let gGrav = sqrt(max(1.0 - 2.0 * U.uM / rSph, 0.02));
  let baseRedshift = gGrav * gGrav;

  let gammaMax = clamp(U.uJetParams.y, 1.5, 15.0);
  let gamma = mix(1.15, gammaMax, zAccel);
  let beta = sqrt(max(1.0 - 1.0 / (gamma * gamma), 0.0));
  let alphaSpec = clamp(U.uJetExtra.x, 0.4, 1.2);
  let powerScale = max(U.uJetParams.w, 0.0);

  // Vaina hueca (limb-brightened sheath): paredes del embudo brillantes, núcleo axial tenue
  let uRad = rCyl / max(rJet, 1e-3);
  let sheath = exp(-pow((uRad - 0.82) / 0.20, 2.0));
  let coreCol = 0.14 * exp(-3.2 * uRad * uRad);
  let radProfile = (sheath + coreCol) * (1.0 - smoothstep(1.02, 1.30, uRad));

  // Decaimiento axial con distancia
  let zFade = (1.0 - smoothstep(zMax * 0.65, zMax, absZ)) / (1.0 + 0.055 * absZ);

  // Filamentos helicoidales suaves advectados hacia afuera a velocidad beta con t_sim
  let phi = atan2(sp.y, sp.x);
  let zAdv = absZ - beta * U.uTime * 1.25;
  let twist = phi - 0.30 * absZ * sign(U.uSpin + 1e-4);
  let pTurb = vec3<f32>(cos(twist) * uRad * 2.0, sin(twist) * uRad * 2.0, zAdv * 0.38);
  let n0 = vnoise3(pTurb + vec3<f32>(4.1, -7.3, 2.9));
  let knots = 0.42 + 0.85 * smoothstep(0.20, 0.86, n0);

  // Beaming Doppler relativista exacto con estructura espina-vaina (spine–sheath)
  let nObs = -rayVel / max(length(rayVel), 1e-6);
  let jetSign = select(-1.0, 1.0, sp.z >= 0.0);
  let cosPsi = clamp(jetSign * nObs.z, -1.0, 1.0);
  let deltaSpine = clamp(1.0 / (gamma * max(1.0 - beta * cosPsi, 0.015)), 0.03, 26.0);
  let gammaSheath = mix(1.10, min(gammaMax, 2.0), zAccel);
  let betaSheath = sqrt(max(1.0 - 1.0 / (gammaSheath * gammaSheath), 0.0));
  let deltaSheath = clamp(1.0 / (gammaSheath * max(1.0 - betaSheath * cosPsi, 0.05)), 0.08, 8.0);
  let boostSpine = min(pow(deltaSpine, 3.0 + alphaSpec), 8000.0);
  let boostSheath = min(pow(deltaSheath, 3.0 + alphaSpec), 600.0);
  let boost = (coreCol * boostSpine + sheath * 0.72 * boostSheath) / max(radProfile, 1e-3);

  // Espectro sincrotrón físico en el visible (I_nu ∝ nu^-alpha, sin morado plano):
  // contrajet azul-pizarra tenue -> azul-blanco frío tipo M87* -> blanco-cian incandescente en beaming alto
  let deltaEff = mix(deltaSheath, deltaSpine, 0.45);
  let lowToMid = clamp((deltaEff - 0.25) / 1.1, 0.0, 1.0);
  let midToHigh = clamp((deltaEff - 1.2) / 3.0, 0.0, 1.0);
  let colMid = mix(vec3<f32>(0.26, 0.46, 0.86), vec3<f32>(0.58, 0.79, 1.00), lowToMid);
  let jetTint = mix(colMid, vec3<f32>(0.90, 0.97, 1.00), midToHigh);

  let emLin = jetTint * (0.18 * bzPower * powerScale * radProfile * zAccel * baseRedshift * zFade * knots * boost);
  let emSafe = min(emLin, vec3<f32>(420.0));
  let dTau = min(0.024 * bzPower * radProfile * zAccel * zFade * ds, 0.45);
  return vec4<f32>(emSafe * ds, dTau);
}

fn ign(p: vec2<f32>) -> f32 {
  return fract(52.9829189 * fract(dot(p, vec2<f32>(0.06711056, 0.00583715))));
}

fn ehtAfmhot(xIn: f32) -> vec3<f32> {
  let x = clamp(xIn, 0.0, 1.0);
  let r = clamp(2.0 * x, 0.0, 1.0);
  let g = clamp(2.0 * x - 0.5, 0.0, 1.0);
  let b = clamp(2.0 * x - 1.0, 0.0, 1.0);
  return vec3<f32>(r, g, b);
}

// Grumos 3D isotrópicos suaves en coordenadas cartesianas (escalas ~0.60, 0.24 y 0.10 M),
// con rotación rígida local moderada y sin estiramiento log-polar.
fn cartesianClumpSample(p: vec3<f32>, omR: f32, tPhase: f32, seedOff: f32) -> f32 {
  let theta = clamp(omR * tPhase * 0.30, -2.0, 2.0);
  let cs = cos(theta);
  let sn = sin(theta);
  let pr = vec3<f32>(p.x * cs + p.y * sn, -p.x * sn + p.y * cs, p.z)
    + vec3<f32>(seedOff, -seedOff * 0.73, seedOff * 0.51);
  let n1 = vnoise3(pr * 1.65 + vec3<f32>(3.7, -6.1, 2.9));
  let n2 = vnoise3(pr * 4.10 + vec3<f32>(-8.4, 4.9, -5.2));
  let n3 = vnoise3(pr * 10.5 + vec3<f32>(11.3, 7.6, -3.1));
  let lobes = 0.48 * (1.0 - abs(2.0 * n1 - 1.0))
    + 0.32 * (1.0 - abs(2.0 * n2 - 1.0))
    + 0.20 * (1.0 - abs(2.0 * n3 - 1.0));
  return smoothstep(0.28, 0.82, lobes);
}

// Medio texturizado sobre el cuerpo Planck continuo: filamentos espirales, grumos 3D
// cartesianos y vetas de absorción selectivas con pisos altos de densidad/emisión
// para no abrir huecos transparentes ni vaciar el disco exterior.
fn realisticMediumFactor(sp: vec3<f32>, hr: f32, phi: f32, time: f32) -> vec2<f32> {
  let rIn = max(U.uDiskIn, 1.5 * U.uM);
  let omR = omegaKerrDisk(hr, U.uM, U.uSpin);
  let tCycle = 240.0;
  let tNorm = time / tCycle;
  let u0 = fract(tNorm);
  let u1 = fract(tNorm + 0.5);
  let w0 = 1.0 - abs(2.0 * u0 - 1.0);
  let w1 = 1.0 - w0;
  let c0 = floor(tNorm) - 8.0 * floor(floor(tNorm) / 8.0);
  let c1 = floor(tNorm + 0.5) - 8.0 * floor(floor(tNorm + 0.5) / 8.0);

  let s0 = spiralFlowSample(hr, phi, sp.z, rIn, omR, (u0 - 0.5) * tCycle, c0 * 3.7);
  let s1 = spiralFlowSample(hr, phi, sp.z, rIn, omR, (u1 - 0.5) * tCycle, c1 * 3.7 + 19.3);
  let wispy = smoothstep(0.22, 0.80, w0 * s0 + w1 * s1);

  let k0 = cartesianClumpSample(sp, omR, (u0 - 0.5) * tCycle, c0 * 3.7);
  let k1 = cartesianClumpSample(sp, omR, (u1 - 0.5) * tCycle, c1 * 3.7 + 19.3);
  let clump = smoothstep(0.25, 0.80, w0 * k0 + w1 * k1);

  let rNorm = clamp((hr - rIn) / max(U.uDiskOut - rIn, 1.0), 0.0, 1.0);
  let veinZone = smoothstep(0.05, 0.22, rNorm) * (1.0 - smoothstep(0.78, 0.98, rNorm));
  let veinNoise = 1.0 - abs(2.0 * vnoise3(sp * 2.8 + vec3<f32>(4.1, -7.3, 2.9)) - 1.0);
  let vein = smoothstep(0.74, 0.92, veinNoise) * veinZone * (0.55 + 0.45 * wispy);

  let densityMod = clamp(0.82 + 0.30 * wispy + 0.38 * clump + 0.42 * vein, 0.72, 1.95);
  let emitMod = clamp((0.88 + 0.20 * wispy + 0.22 * clump) * (1.0 - 0.32 * vein), 0.62, 1.55);
  return vec2<f32>(densityMod, emitMod);
}

// Campo de densidad espiral advectada por Kerr (coordenadas log-polares cizalladas):
// todas las octavas de ruido y el domain warp 3D se evalúan en psi = phi - Omega_Kerr*t + k(r)*ln(r/r_in),
// con k(r) alto en el interior (<12 M) y moderado (nunca cero) en el exterior.
fn analyticErosionField(p: vec3<f32>, rIn: f32, omR: f32, tPhase: f32, seedOff: f32) -> vec3<f32> {
  let hr = max(length(p.xy), rIn);
  let phi = atan2(p.y, p.x);
  let lnR = log(max(hr / max(rIn, 1.0), 1.0));
  // Transición radial de marea: interior muy estirado azimutalmente, exterior espiral moderado.
  let innerW = 1.0 - smoothstep(10.0 * U.uM, 14.5 * U.uM, hr);
  let kSpiral = mix(2.8, 8.2, innerW);
  let psi = phi - omR * tPhase + kSpiral * lnR;
  let ring = 1.15 + 0.42 * lnR * mix(0.55, 1.25, innerW);
  let cs = cos(psi);
  let sn = sin(psi);
  let zBase = p.z * mix(0.95, 0.70, innerW) + lnR * mix(0.55, 0.95, innerW);

  // Domain warp 3D en las mismas coordenadas espirales (remolinos Kelvin–Helmholtz coherentes).
  let w1 = vnoise3(vec3<f32>(
    cs * ring * 0.85 + 3.1 + seedOff * 0.37,
    sn * ring * 0.85 - 5.7 - seedOff * 0.21,
    zBase * 0.85 + 2.3,
  ));
  let w2 = vnoise3(vec3<f32>(
    cs * ring * 0.85 - 6.3 - seedOff * 0.19,
    sn * ring * 0.85 + 4.2 + seedOff * 0.41,
    zBase * 0.85 - 3.9,
  ));
  let warpAmp = mix(0.90, 0.32, innerW);
  let psiW = psi + warpAmp * (w1 - 0.5) + 0.55 * warpAmp * (w2 - 0.5);
  let zW = zBase + (w1 - 0.5) * mix(1.15, 0.55, innerW) + 0.35 * (w2 - 0.5);
  let cw = cos(psiW);
  let sw = sin(psiW);

  // 3 octavas coherentes de frecuencia moderada (sin arena/ruido blanco), todas en coords espirales.
  let n1 = vnoise3(vec3<f32>(
    cw * ring * 0.52 + 4.7 + seedOff * 0.11,
    sw * ring * 0.52 - 2.9 - seedOff * 0.17,
    zW * 0.62 + 1.7,
  ));
  let n2 = vnoise3(vec3<f32>(
    cw * ring * 0.96 + 8.3 - seedOff * 0.09,
    sw * ring * 0.96 - 5.1 + seedOff * 0.13,
    zW * 0.94 + 6.4,
  ));
  let n3raw = vnoise3(vec3<f32>(
    cw * ring * 1.62 + 11.3 + seedOff * 0.07,
    sw * ring * 1.62 + 7.6 - seedOff * 0.15,
    zW * 1.36 - 3.1,
  ));
  let n3 = 1.0 - abs(2.0 * n3raw - 1.0);
  let arm1 = 0.5 + 0.5 * sin(2.0 * psiW + 1.8 * (n1 - 0.5));
  let arm2 = 0.5 + 0.5 * sin(3.0 * psiW - 1.4 * (n2 - 0.5));
  let spiral = 0.62 * arm1 + 0.38 * arm2;
  let lobes = 0.50 * n1 + 0.32 * n2 + 0.18 * n3;
  let base = clamp(0.10 + 0.66 * lobes + 0.34 * spiral * lobes + 0.12 * n3, 0.0, 1.0);
  let erode = clamp(0.20 + 0.38 * (1.0 - n3) + 0.20 * (1.0 - n2), 0.0, 0.84);
  let eroded = clamp((base - erode) / max(1.0 - erode, 0.08), 0.0, 1.0);
  let occ = clamp(1.0 - 0.55 * (n3 + 0.7 * (1.0 - n2)), 0.0, 1.0);
  let strand = clamp(spiral * (0.35 + 0.65 * smoothstep(0.25, 0.85, lobes)), 0.0, 1.0);
  return vec3<f32>(eroded, occ, strand);
}

// Altura compacta del disco analítico Texturizado (H/R delgado con adelgazamiento hacia r_out).
fn analyticThinDiskHeight(hr: f32, rIn: f32, rOut: f32) -> f32 {
  let rNorm = clamp((hr - rIn) / max(rOut - rIn, 1.0), 0.0, 1.0);
  let outerThin = mix(1.0, 0.18, smoothstep(0.35, 1.0, rNorm));
  let hrRatio = 0.034 + 0.016 * smoothstep(0.0, 0.6, rNorm);
  return max(hrRatio * hr * outerThin, 0.018 * U.uM);
}

struct AnalyticTexSample {
  absMod: f32,
  emitMod: f32,
  dustClumps: f32,
  tailFade: f32,
  rOutLocal: f32,
  hEff: f32,
}

// Medio Texturizado del disco analítico: plasma caliente (hotStrands) y polvo oscuro de bajo
// albedo (dustClumps) acoplados al mismo flujo espiral dual-phase de Kerr; relieve 1 tap sobre
// dustClumps y cola exterior orgánica modulada por la espiral con desvanecimiento suave.
fn analyticTexturedMedium(sp: vec3<f32>, hr: f32, phi: f32, time: f32) -> AnalyticTexSample {
  let rIn = max(U.uDiskIn, 1.5 * U.uM);
  let rOut = max(U.uDiskOut, rIn + 1.0 * U.uM);
  let rTailMax = rOut * 1.28;
  let omR = omegaKerrDisk(hr, U.uM, U.uSpin);
  let tCycle = 240.0;
  let tNorm = time / tCycle;
  let u0 = fract(tNorm);
  let u1 = fract(tNorm + 0.5);
  let w0 = 1.0 - abs(2.0 * u0 - 1.0);
  let w1 = 1.0 - w0;
  let c0 = floor(tNorm) - 8.0 * floor(floor(tNorm) / 8.0);
  let c1 = floor(tNorm + 0.5) - 8.0 * floor(floor(tNorm + 0.5) / 8.0);
  let seed0 = c0 * 3.7;
  let seed1 = c1 * 3.7 + 19.3;
  let t0 = (u0 - 0.5) * tCycle;
  let t1 = (u1 - 0.5) * tCycle;

  let f0 = analyticErosionField(sp, rIn, omR, t0, seed0);
  let f1 = analyticErosionField(sp, rIn, omR, t1, seed1);
  let eroded = w0 * f0.x + w1 * f1.x;
  let occ = w0 * f0.y + w1 * f1.y;
  let strand = w0 * f0.z + w1 * f1.z;

  // Borde exterior orgánico modulado por el campo espiral advectado.
  let spiralMacro = clamp(strand, 0.0, 1.0);
  let rOutLocal = min(rOut * (0.94 + 0.30 * spiralMacro), rTailMax);
  let rNorm = clamp((hr - rIn) / max(rOutLocal - rIn, 1.0), 0.0, 1.0);
  let tailFade = 1.0 - smoothstep(0.52, 1.0, rNorm);
  let tailOpacity = pow(max(tailFade, 0.0), 2.2);
  let tailEmit = pow(max(tailFade, 0.0), 1.75);

  // Adelgazamiento vertical progresivo en la cola exterior.
  let hBase = analyticThinDiskHeight(hr, rIn, rOut);
  let hEff = hBase * mix(1.0, 0.35, smoothstep(0.55, 1.0, rNorm));
  let zN = abs(sp.z) / max(hEff, 1e-4);

  // Plasma caliente: filamentos finos concentrados en |z| < ~0.55 H y r < 12 M.
  let hotVert = exp(-0.5 * (zN / 0.55) * (zN / 0.55));
  let hotRadial = 1.0 - smoothstep(9.5 * U.uM, 13.0 * U.uM, hr);
  let hotStrands = clamp(
    (0.75 * strand + 0.35 * eroded) * hotVert * hotRadial,
    0.0,
    1.0,
  );

  // Cúmulos de polvo elevados sobre/bajo el ecuador (0.25 H .. 1.2 H), solo r > 8 M.
  let dustVert = smoothstep(0.20, 0.32, zN) * (1.0 - smoothstep(1.08, 1.35, zN));
  let dustRadial = smoothstep(7.5 * U.uM, 10.5 * U.uM, hr);
  let dustClumpsRaw = clamp(smoothstep(0.10, 0.72, eroded) * dustVert * dustRadial, 0.0, 1.0);
  let dustClumps = dustClumpsRaw * tailOpacity;

  // 1 tap desplazado hacia el anillo caliente interior sobre el mismo campo dustClumps.
  let rPeak = 1.361111 * rIn;
  let coreTarget = vec3<f32>(cos(phi) * rPeak, sin(phi) * rPeak, 0.0);
  let toCore = coreTarget - sp;
  let distCore = max(length(toCore), 1.0e-4);
  let dirCore = toCore / distCore;
  let delta = min(0.90 * U.uM, max(0.30 * U.uM, 0.22 * distCore));
  let spS = sp + dirCore * delta;
  let hrS = max(length(spS.xy), rIn);
  let omS = omegaKerrDisk(hrS, U.uM, U.uSpin);
  let g0 = analyticErosionField(spS, rIn, omS, t0, seed0);
  let g1 = analyticErosionField(spS, rIn, omS, t1, seed1);
  let erodedShift = w0 * g0.x + w1 * g1.x;
  let strandShift = w0 * g0.z + w1 * g1.z;
  let rOutLocalS = min(rOut * (0.94 + 0.30 * clamp(strandShift, 0.0, 1.0)), rTailMax);
  let rNormS = clamp((hrS - rIn) / max(rOutLocalS - rIn, 1.0), 0.0, 1.0);
  let tailFadeS = 1.0 - smoothstep(0.52, 1.0, rNormS);
  let tailOpacityS = pow(max(tailFadeS, 0.0), 2.2);
  let hBaseS = analyticThinDiskHeight(hrS, rIn, rOut);
  let hEffS = hBaseS * mix(1.0, 0.35, smoothstep(0.55, 1.0, rNormS));
  let zNS = abs(spS.z) / max(hEffS, 1e-4);
  let dustVertS = smoothstep(0.20, 0.32, zNS) * (1.0 - smoothstep(1.08, 1.35, zNS));
  let dustRadialS = smoothstep(7.5 * U.uM, 10.5 * U.uM, hrS);
  let dustClumpsShift = clamp(
    smoothstep(0.10, 0.72, erodedShift) * dustVertS * dustRadialS,
    0.0,
    1.0,
  ) * tailOpacityS;
  let litEdge = clamp(dustClumps - dustClumpsShift, 0.0, 1.0);
  let darkEdge = clamp(dustClumpsShift - dustClumps, 0.0, 1.0);
  let relief = clamp(1.0 + 1.55 * litEdge - 0.68 * darkEdge, 0.15, 2.35);

  let outerMix = smoothstep(7.0 * U.uM, 11.0 * U.uM, hr);
  let coreAbs = 1.05 + 0.16 * eroded;
  let outerAbs = clamp(
    0.16
      + 2.45 * dustClumps
      + 1.85 * dustClumps * dustClumps
      + 0.55 * hotStrands
      + 0.25 * eroded,
    0.08,
    3.8,
  );
  let absMod = mix(coreAbs, outerAbs, outerMix) * tailOpacity;

  let coreEmit = clamp(1.05 + 0.30 * eroded + 0.65 * hotStrands, 0.30, 2.6);
  let hotEmit = clamp(
    0.22
      + 1.25 * smoothstep(0.15, 0.80, hotStrands)
      + 0.35 * strand * hotRadial * hotVert,
    0.03,
    2.2,
  );
  let dustAtten = clamp(1.0 - 0.84 * dustClumps, 0.04, 1.0);
  let outerEmit = clamp(
    hotEmit * dustAtten + 0.06 * eroded * (1.0 - dustClumps),
    0.02,
    2.4,
  );
  let emitMod = clamp(
    mix(coreEmit, outerEmit, outerMix) * relief * tailEmit,
    0.04,
    3.2,
  );
  return AnalyticTexSample(
    absMod,
    emitMod,
    dustClumps,
    tailFade,
    rOutLocal,
    hEff,
  );
}

// Separación ciencia / arte:
// - styleId == 0.0: Planck científico estándar.
// - styleId == 1.0: Medio texturizado realista (conserva 100% color físico Planck, solo añade textura/opacidad).
// - styleId == 2.0: Falso color científico EHT (afmhot sobre intensidad bolométrica logarítmica).
fn applyGasStyle(colPlanck: vec3<f32>, intensity: f32, styleId: f32) -> vec3<f32> {
  if (styleId < 1.5) {
    return colPlanck * intensity;
  }
  let lum = log(1.0 + 4.5 * max(intensity, 0.0)) / 3.4;
  return ehtAfmhot(lum) * (0.4 + 2.2 * lum);
}

fn slabDensity(z: f32, r: f32, rIn: f32, hScale: f32) -> f32 {
  var H = hScale * sqrt(max(r / max(rIn, 1e-3), 1.0));
  if (U.uGrmhdBlend.z > 0.5) {
    // Modo cinematográfico/realista: disco delgado que se aplana suavemente hacia el borde exterior
    let rNorm = clamp((r - rIn) / max(U.uDiskOut - rIn, 1.0), 0.0, 1.0);
    let outerThin = mix(1.0, 0.24, smoothstep(0.35, 1.0, rNorm));
    H = max(hScale * (0.68 + 0.22 * sqrt(max(r / max(rIn, 1e-3), 1.0))) * outerThin, 0.035 * U.uM);
  }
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
  let shapeQ = max(pow(rIn / r, 3.0) * (1.0 - sqrt(min(rIn / r, 1.0))), 0.0);
  let tempQ = tPeak * pow(shapeQ / shapePeak, 0.25);
  let Tb = g * tempQ;
  let emT = (shapeQ / shapePeak) * planckBand(Tb);
  let rNorm = clamp((r - rIn) / max(rOut - rIn, 1.0), 0.0, 1.0);
  var turb = 1.0;
  var pk = 0.0;
  if (abs(time) < 1e-5 && U.uGrmhdBlend.z < 0.5) {
    // Paridad exacta con la línea base científica R2 en t = 0
    let ang = diskAdvPhase(r, rIn, time);
    let ca = cos(ang);
    let sa = sin(ang);
    let q = vec2<f32>(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
    let pq = q * 2.50;
    let cell = floor(pq - vec2<f32>(0.5));
    for (var k: i32 = 0; k < 4; k = k + 1) {
      let c = cell + vec2<f32>(f32(k & 1), f32(k >> 1));
      let occ = step(hash13(vec3<f32>(c, 11.3)), 0.060);
      let off = vec2<f32>(hash13(vec3<f32>(c, 47.13)), hash13(vec3<f32>(c, 83.77)));
      pk += occ * (1.0 - smoothstep(0.0, 0.42, length(pq - (c + off))));
    }
    let swirl = swirl3(vec3<f32>(q * 0.35, p.z * 0.45));
    let fine = fbm2(q * 1.6 + vec2<f32>(4.7) + vec2<f32>(p.z * 0.9, -p.z * 0.6));
    let fil = smoothstep(0.25, 0.75, 0.6 * swirl + 0.4 * fine);
    let phi = atan2(p.y, p.x);
    let lnR = log(max(r, 1.0));
    let adv = diskAdvPhase(r, rIn, time);
    let strata1 = 0.5 + 0.5 * sin(2.0 * phi - 2.0 * adv + 5.0 * lnR);
    let strata2 = 0.5 + 0.5 * sin(5.0 * phi - 5.0 * adv + 16.0 * lnR + 1.8 * swirl);
    let spir = 0.68 * strata1 + 0.32 * strata2;
    let bands = 0.85 + 0.15 * sin(3.0 * lnR + 2.5 * swirl);
    turb = (0.35 + 1.15 * fil) * bands * (0.72 + 0.56 * spir);
  } else {
    // Evolución kepleriana continua con brazos espirales tangenciales por cizalladura de marea y arrastre Kerr
    let phi = atan2(p.y, p.x);
    let lnR = log(max(r / max(rIn, 1.0), 1.0));
    let omR = omegaKerrDisk(r, m, U.uSpin);
    let phiOrb = phi - omR * time;
    let highSpinAA = 1.0 - 0.55 * smoothstep(0.80, 0.998, abs(U.uSpin)) * (1.0 - smoothstep(0.0, 0.45, lnR));
    let ltTwist = 1.0 + 0.70 * abs(U.uSpin) * exp(-2.0 * lnR) * highSpinAA;
    let arm1 = 0.5 + 0.5 * sin(2.0 * phiOrb + 5.6 * lnR * ltTwist);
    let arm2 = 0.5 + 0.5 * sin(3.0 * phiOrb + 9.2 * lnR * ltTwist + 1.4 * rho);
    let shearArms = 0.62 * arm1 + 0.38 * mix(0.5, arm2, highSpinAA);
    turb = (0.32 + 1.28 * rho) * (0.62 + 0.68 * shearArms);
  }
  let outerStart = select(0.62, 0.72, abs(time) < 1e-5 && U.uGrmhdBlend.z < 0.5);
  let outer = 1.0 - smoothstep(outerStart, 1.0, rNorm);
  // Margen HDR suave para beaming extremo g^4 cuando a* > 0.85
  let spinHeadroom = mix(1.0, 0.42, smoothstep(0.85, 0.998, abs(U.uSpin)));
  let I = g * g * g * g * (turb * cloudOpacity(rho) * 1.85 + 0.80 * pk + hs) * outer * gain * spinHeadroom;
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

fn kerrRdd3D(r: f32, h2: f32, lam: f32, a: f32) -> f32 {
  if (r <= 0.1) { return 0.0; }
  let r2 = r * r;
  // Forma factorizada (r - r_plus)*(r - r_minus) para evitar cancelación catastrófica en f32 cerca de a* -> 0.998
  let rPlus = max(U.uHorizonR, U.uM);
  let rMinus = max(2.0 * U.uM - rPlus, 0.0);
  let dl = (r - rPlus) * (r - rMinus);
  if (dl <= 1e-4) { return 0.0; }
  let Q = max(h2 - lam * lam, 0.0);
  let la = lam - a;
  let K = la * la + Q;
  let P = r2 + a * a - a * lam;
  let R3 = P * P - dl * K;
  let Rp = 4.0 * r * P - 2.0 * (r - U.uM) * K;
  let r4 = r2 * r2;
  let rddKerr = Rp / (2.0 * r4) - 2.0 * R3 / (r4 * r);
  let rddSchw = h2 / (r2 * r) - 3.0 * U.uM * h2 / r4;
  return clamp(rddKerr - rddSchw, -1e3, 1e3);
}

fn nullAccelKerr(p: vec3<f32>, h2: f32, lam: f32, a: f32) -> vec3<f32> {
  let r2 = dot(p, p);
  let r = sqrt(max(r2, 1e-8));
  let base = nullAccel(p, h2);
  let dRad = kerrRdd3D(r, h2, lam, a);
  return base + (dRad / r) * p;
}

fn frameDragOmega(r: f32, a: f32) -> f32 {
  let r3 = r * r * r;
  let a2 = a * a;
  return (2.0 * U.uM * a) / max(r3 + a2 * r + 2.0 * U.uM * a2, 1e-4);
}


@vertex fn vs(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4<f32> {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(p[vi], 0.0, 1.0);
}

fn traceRay(fragXY: vec2<f32>) -> vec4<f32> {
  var ndc = vec2<f32>(
    (fragXY.x / U.uResolution.x) * 2.0 - 1.0,
    1.0 - (fragXY.y / U.uResolution.y) * 2.0);
  ndc.x *= U.uResolution.x / U.uResolution.y;
  ndc = stretchNdc(ndc, U.uStretch);
  var vel = normalize(U.uCamBasis * vec3<f32>(ndc, U.uFocal));
  let vel0 = vel;
  var pos = U.uCamPos;
  let cv = cross(pos, vel);
  let h2 = dot(cv, cv);
  let lam = cv.z;
  var captured = 0.0;
  var diskAcc = vec3<f32>(0.0);
  var trans = 1.0;
  var dustTransRgb = vec3<f32>(1.0);
  var sPrev = 0.0;
  let glFrag = vec2<f32>(fragXY.x, U.uResolution.y - fragXY.y);
  let ignPix = ign(glFrag);
  // Precalcular constantes de envolvente rápida del jet (0 pow/sqrt por paso fuera del embudo)
  let jetActive = U.uJetParams.x > 0.5 && abs(U.uSpin) > 1e-4;
  let jetZBase = max(U.uHorizonR * 1.25, 1.45 * U.uM);
  let jetZMax = 44.0 * U.uM;
  let jetRBase = max(U.uHorizonR * 0.92, 1.15 * U.uM) * clamp(U.uJetParams.z / 0.16, 0.45, 2.2);
  let jetRBase2 = jetRBase * jetRBase;
  let jetInvZScale = 1.0 / max(3.5 * U.uM, 1e-3);
  for (var i: i32 = 0; i < 512; i = i + 1) {
    if (i >= U.uSteps) { break; }
    let r = length(pos);
    if (r < U.uHorizonR) { captured = 1.0; break; }
    let rDotV = dot(pos, vel);
    if (r > U.uEscapeR && rDotV > 0.0) { break; }
    // Terminación temprana exacta: si el rayo ya pasó el periastro (rDotV > 0, fuera de la esfera
    // de fotones) y el medio ya es ópticamente opaco (trans < 0.005), no puede ser capturado ni
    // recibir cielo apreciable.
    if (U.uDiskView < 0.5 && trans < 0.005 && rDotV > 0.0 && r > 3.5 * U.uM) { break; }
    // Empty-space skipping y paso geodésico adaptativo (R11):
    // Conserva paso fino cerca de la esfera de fotones (r <= 10 M) y dentro del disco/toro,
    // y acelera en espacio vacío lejano donde la curvatura decae como 1/r^4.
    var inMedium = false;
    if (U.uDiskGain <= 0.0001) {
      // Disco apagado (lente gravitacional pura / anillos de Einstein): saltar evaluación del medio
    } else if (U.uGrmhdEnabled > 0.5 && U.uGrmhdEnabled < 1.5) {
      inMedium = r >= U.uGrmhdParams.x - 1.0 && r <= U.uGrmhdParams.y + 1.0 && abs(pos.z) < 0.85 * r;
    } else if (U.uGrmhdEnabled > 1.5) {
      let fluidHR = clamp(select(U.uGrmhdBlend.w, 0.025, U.uGrmhdBlend.w <= 0.001), 0.008, 0.55);
      let rMinEnv = max(U.uGrmhdParams.x, U.uHorizonR * 1.02) * 0.90;
      let rMaxEnv = max(U.uGrmhdParams.y, 28.0 * U.uM) + 1.5 * U.uM;
      inMedium = abs(pos.z) < max(2.0 * U.uM, 3.6 * fluidHR * r) && r >= rMinEnv && r <= rMaxEnv;
    } else {
      let texMedium = U.uGrmhdBlend.z > 0.5 && U.uGrmhdBlend.z < 1.5;
      let rMedMax = select(U.uDiskOut + 1.5, U.uDiskOut * 1.28 + 1.5, texMedium);
      inMedium = abs(pos.z) < 1.6 && r >= U.uDiskIn - 1.0 && r <= rMedMax;
    }
    var inJet = false;
    if (jetActive) {
      let absZ = abs(pos.z);
      if (absZ > jetZBase && absZ < jetZMax) {
        let rho2 = pos.x * pos.x + pos.y * pos.y;
        let bound2 = jetRBase2 * (1.95 + 2.65 * (absZ - jetZBase) * jetInvZScale);
        if (rho2 < bound2) {
          inJet = true;
        }
      }
    }
    var dtBase = clamp(0.040000000 * r, 0.010000000, 0.500000000);
    // Paso adaptativo en la garganta cerca de a* -> 0.998 para evitar bandeado y cortes bruscos
    if (abs(U.uSpin) > 0.5) {
      let rPlusT = max(U.uHorizonR, U.uM);
      let rIscoT = max(U.uDiskIn, rPlusT + 0.15 * U.uM);
      if (r > rPlusT && r < rIscoT + 1.5 * U.uM) {
        let throatSpan = max(r - rPlusT, 0.08 * (rIscoT - rPlusT));
        dtBase = min(dtBase, clamp(0.12 * throatSpan, 0.004 * U.uM, dtBase));
      }
    }
    if (U.uGrmhdEnabled > 0.5 && U.uGrmhdEnabled < 1.5 && r > 8.0 * U.uM) {
      dtBase = clamp(0.08 * r, 0.02, 1.15);
    } else if (inJet && !inMedium && r > 10.0 * U.uM) {
      // Embudo lejano del jet (r > 10 M): paso adaptativo más largo conservando precisión parabólica
      dtBase = clamp(0.085 * r, 0.50, 1.45);
    }
    let farEmpty = !inMedium && !inJet && r > 10.0 * U.uM;
    if (farEmpty) {
      if (rDotV > 0.0) {
        dtBase = clamp(0.18 * r, 0.50, 6.0);
      } else if (abs(pos.z) > 3.6 || r > max(U.uDiskOut, U.uGrmhdParams.y) + 3.0) {
        dtBase = clamp(0.10 * r, 0.50, 2.5);
      }
    }
    // Jitter determinista IGN en el primer paso para eliminar anillos concéntricos de aliasing
    let dt = select(dtBase, dtBase * (0.15 + 0.85 * ignPix), i == 0);
    let pPrev = pos;
    let pz = pos.z;
    if (farEmpty) {
      // RK2 (punto medio) en campo lejano vacío (curvatura ~1/r^4): mitad de evaluaciones con error < 1e-5
      if (U.uSpin > 0.0) {
        let aK = U.uSpin * U.uM;
        let a1 = nullAccelKerr(pos, h2, lam, aK);
        let vMid = vel + 0.5 * dt * a1;
        let a2 = nullAccelKerr(pos + 0.5 * dt * vel, h2, lam, aK);
        pos = pos + dt * vMid;
        vel = vel + dt * a2;
        let dphi = frameDragOmega(length(pos), aK) * dt;
        let cd = cos(dphi);
        let sd = sin(dphi);
        pos = vec3<f32>(pos.x * cd - pos.y * sd, pos.x * sd + pos.y * cd, pos.z);
        vel = vec3<f32>(vel.x * cd - vel.y * sd, vel.x * sd + vel.y * cd, vel.z);
      } else {
        let a1 = nullAccel(pos, h2);
        let vMid = vel + 0.5 * dt * a1;
        let a2 = nullAccel(pos + 0.5 * dt * vel, h2);
        pos = pos + dt * vMid;
        vel = vel + dt * a2;
      }
    } else if (U.uSpin > 0.0) {
      let aK = U.uSpin * U.uM;
      let a1 = nullAccelKerr(pos, h2, lam, aK);
      let v2 = vel + 0.5 * dt * a1;
      let a2 = nullAccelKerr(pos + 0.5 * dt * vel, h2, lam, aK);
      let v3 = vel + 0.5 * dt * a2;
      let a3 = nullAccelKerr(pos + 0.5 * dt * v2, h2, lam, aK);
      let v4 = vel + dt * a3;
      let a4 = nullAccelKerr(pos + dt * v3, h2, lam, aK);
      pos = pos + (dt / 6.0) * (vel + 2.0 * v2 + 2.0 * v3 + v4);
      vel = vel + (dt / 6.0) * (a1 + 2.0 * a2 + 2.0 * a3 + a4);
      // Arrastre de marcos azimutal (Lense-Thirring) alrededor del eje z.
      let dphi = frameDragOmega(length(pos), aK) * dt;
      let cd = cos(dphi);
      let sd = sin(dphi);
      pos = vec3<f32>(pos.x * cd - pos.y * sd, pos.x * sd + pos.y * cd, pos.z);
      vel = vec3<f32>(vel.x * cd - vel.y * sd, vel.x * sd + vel.y * cd, vel.z);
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
    // Módulo volumétrico de Jets Relativistas (Blandford–Znajek, R15-fix): early-out barato en rho^2
    if (jetActive && trans > 0.005) {
      let midP = 0.5 * (pPrev + pos);
      let absZm = abs(midP.z);
      if (absZm > jetZBase && absZm < jetZMax) {
        let rho2 = midP.x * midP.x + midP.y * midP.y;
        let bound2 = jetRBase2 * (1.95 + 2.65 * (absZm - jetZBase) * jetInvZScale);
        if (rho2 < bound2) {
          let segLenJ = length(pos - pPrev);
          let jitJ = ign(glFrag + vec2<f32>(f32(i) * 3.1, 29.7));
          let spJ = mix(pPrev, pos, jitJ);
          let jSample = evalRelativisticJet(spJ, vel, segLenJ);
          diskAcc += jSample.rgb * trans;
          trans *= exp(-jSample.a);
        }
      }
    }
    if (U.uDiskGain <= 0.0001) {
      // Disco apagado (lente gravitacional pura / anillos de Einstein): saltar evaluación del medio
    } else if (U.uGrmhdEnabled > 0.5 && U.uGrmhdEnabled < 1.5) {
      let rMin = max(U.uGrmhdParams.x, 1e-3);
      let rMax = max(U.uGrmhdParams.y, rMin + 1e-2);
      let rCurr = length(pos);
      if (trans > 0.001 && max(r, rCurr) >= rMin && min(r, rCurr) <= rMax) {
        let segLen = length(pos - pPrev);
        let ds = segLen;
        let invLogSpan = 1.0 / log(rMax / rMin);
        let blendAlpha = clamp(U.uGrmhdBlend.x, 0.0, 1.0);
        let dtFrame = U.uGrmhdBlend.y;
        let jit = ign(glFrag + vec2<f32>(f32(i) * 1.7, 13.3));
        let sp = mix(pPrev, pos, jit);
        let rr = length(sp);
        if (rr >= rMin && rr <= rMax) {
          let uCoord = clamp(log(rr / rMin) * invLogSpan, 0.0, 1.0);
          let vCoord = clamp(acos(clamp(sp.z / max(rr, 1e-6), -1.0, 1.0)) / 3.14159265, 0.0, 1.0);
          let phiBase = atan2(sp.y, sp.x);
          let omAdv = omegaKerrDisk(rr, U.uM, U.uSpin);
          // Interpolación advectada 4D acotada para pasos largos (p. ej. dtFrame = 200 M en series 3200 M)
          let dtEff = min(dtFrame, 24.0);
          let phiA = phiBase - omAdv * blendAlpha * dtEff;
          let phiB = phiBase + omAdv * (1.0 - blendAlpha) * dtEff;
          let wA = fract(phiA / 6.28318530 + 10.0);
          let wB = fract(phiB / 6.28318530 + 10.0);
          let voxA = textureSampleLevel(uGrmhdVolA, uGrmhdSamp, vec3<f32>(uCoord, vCoord, wA), 0.0);
          let voxB = textureSampleLevel(uGrmhdVolB, uGrmhdSamp, vec3<f32>(uCoord, vCoord, wB), 0.0);
          let vox = mix(voxA, voxB, blendAlpha);
          let rho = max(vox.r, 0.0);
          if (rho >= 0.004) {
            let tempN = max(vox.g, 0.0);
            let omega = vox.b;
            let bMag = max(vox.a, 0.0);
            let rCyl = length(sp.xy);
            let ePhi = select(vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(-sp.y / rCyl, sp.x / rCyl, 0.0), rCyl > 1e-4);
            let beta = clamp(omega * rCyl, 0.0, 0.82);
            let gamma = inverseSqrt(max(1.0 - beta * beta, 0.05));
            let vLen = max(length(vel), 1e-6);
            let nDir = vel / vLen;
            let gGrav = sqrt(max(1.0 - 2.0 * U.uM / max(rr, U.uHorizonR * 1.02), 0.05));
            // vel apunta desde la cámara hacia el emisor (-k_phys), luego k_phys·e_phi = -dot(nDir, ePhi)
            let g = clamp(gGrav / (gamma * max(1.0 + beta * dot(nDir, ePhi), 0.15)), 0.12, 3.8);
            let styleId = U.uGrmhdBlend.z;
            let isTextured = styleId > 0.5 && styleId < 1.5;
            let med = select(vec2<f32>(1.0, 1.0), realisticMediumFactor(sp, rCyl, phiBase, U.uTime), isTextured);
            let synchMode = U.uGrmhdBlend.w > 0.5;
            if (synchMode) {
              // Emisión sincrotrón térmica relativista ópticamente delgada (aprox. Leung/Dexter/EHT, R12):
              // j_nu ~ n_e * B^2 * theta_e^2 * exp(-1.8899 * X^(1/3)), I_obs = g^3 * j_nu_em * ds
              let thetaE = max(0.25 + 3.6 * tempN, 0.12);
              let bField = max(bMag, 0.02);
              let xFreq = clamp(1.2 / max(g * bField * thetaE * thetaE, 1e-3), 0.02, 40.0);
              let synchKernel = exp(-1.8899 * pow(xFreq, 0.333333)) * (1.0 + 0.45 * inverseSqrt(xFreq));
              let g3 = g * g * g;
              let jNu = g3 * rho * med.y * (bField * bField) * (thetaE * thetaE) * synchKernel * U.uDiskGain * 2.4;
              // Espectro sincrotrón sub-mm / RIAF (ámbar-naranja-blanco según xFreq y beaming g)
              let specWarm = mix(vec3<f32>(1.0, 0.28, 0.06), vec3<f32>(1.0, 0.86, 0.68), clamp(1.0 / (0.35 + xFreq), 0.0, 1.0));
              let em = min(applyGasStyle(specWarm, jNu, styleId), vec3<f32>(250.0));
              // Auto-absorción sincrotrón ópticamente delgada (permite ver anillos de fotones n>=1)
              let alphaNu = (rho * med.x * (0.20 + 0.65 * bField)) / max(thetaE * thetaE * g, 0.10);
              let dTau = min(alphaNu * U.uGrmhdParams.w * 0.28 * ds, 3.0);
              diskAcc += em * ds * trans;
              trans *= exp(-dTau);
            } else {
              let tObs = max(tempN * U.uGrmhdParams.z * g, 300.0);
              let col = planckBand(tObs);
              let g2 = g * g;
              let g4 = g2 * g2;
              let intensity = g4 * rho * med.y * (0.45 + 0.85 * bMag) * U.uDiskGain;
              let em = min(applyGasStyle(col, intensity, styleId), vec3<f32>(250.0));
              let dTau = min(rho * med.x * U.uGrmhdParams.w * ds, 8.0);
              diskAcc += em * dTau * trans;
              trans *= exp(-dTau);
            }
          }
        }
      }
    } else if (U.uGrmhdEnabled > 1.5) {
      // Modo LiveFluid2D: malla polar dinámica [rMinF, rMaxF] llegando hasta r_min_grid = 1.05 * r_+
      // (plunging region) sin doble desvanecimiento en ISCO y con opacidad interna recalibrada.
      let rMinF = max(select(U.uGrmhdParams.x, 3.0 * U.uM, U.uGrmhdParams.x <= 0.01), U.uHorizonR * 1.02);
      let rMaxF = max(select(U.uGrmhdParams.y, 28.0 * U.uM, U.uGrmhdParams.y <= rMinF + 1.0), rMinF + 2.0 * U.uM);
      // Corte interno opcional (u_grmhd_params.z si está en (rMinF, rMaxF); si no, rMinF)
      let rInnerCut = select(rMinF, U.uGrmhdParams.z, U.uGrmhdParams.z > rMinF && U.uGrmhdParams.z < rMaxF);
      let aspectHR = clamp(select(U.uGrmhdBlend.w, 0.025, U.uGrmhdBlend.w <= 0.001), 0.008, 0.55);
      let nebulaBlend = clamp((aspectHR - 0.06) / 0.28, 0.0, 1.0);
      let hrMid = 0.5 * (length(pPrev.xy) + length(pos.xy));
      let hMax = max(aspectHR * min(hrMid, rMaxF), 0.03 * U.uM);
      let crossedEq = (pz * pos.z) <= 0.0;
      let nearEq = min(abs(pz), abs(pos.z)) < 3.5 * hMax;
      if ((crossedEq || nearEq) && trans > 0.001) {
        let segVec = pos - pPrev;
        let segLen = length(segVec);
        // Sub-ventana local centrada en el cruce ecuatorial para no saltar discos finos (H/R ~ 0.025)
        var tLo = 0.0;
        var tHi = 1.0;
        if (crossedEq && abs(segVec.z) > 1e-4) {
          let tCross = clamp(-pz / segVec.z, 0.0, 1.0);
          let halfSpan = clamp(3.5 * hMax / abs(segVec.z), 0.02, 1.0);
          tLo = max(0.0, tCross - halfSpan);
          tHi = min(1.0, tCross + halfSpan);
        }
        let subLen = segLen * max(tHi - tLo, 1e-4);
        let ds = subLen * 0.25;
        let invLogF = 1.0 / log(rMaxF / rMinF);
        let styleId = U.uGrmhdBlend.z;
        let isTextured = styleId > 0.5 && styleId < 1.5;
        let gasOpac = clamp(select(U.uGrmhdParams.w, 0.45, U.uGrmhdParams.w <= 0.001), 0.05, 2.5);
        let rIscoApprox = mix(6.0, 1.24, pow(clamp(abs(U.uSpin), 0.0, 0.998), 0.72)) * U.uM;
        let jit = ign(glFrag + vec2<f32>(f32(i) * 2.3, 19.1));
        for (var j: i32 = 0; j < 4; j = j + 1) {
          let frac = mix(tLo, tHi, (f32(j) + jit) * 0.25);
          let sp = mix(pPrev, pos, frac);
          let hr = length(sp.xy);
          if (hr < rInnerCut || hr > rMaxF) { continue; }
          // Atenuación mínima (último 3%) pegada a rInnerCut/rMinF para evitar artefactos de borde,
          // más borde exterior suave en rMaxF (sin doble desvanecimiento en ISCO)
          let innerEdge = smoothstep(rInnerCut, rInnerCut * 1.03, hr);
          let outerEdge = 1.0 - smoothstep(rMaxF * 0.78, rMaxF, hr);
          let edgeFade = innerEdge * outerEdge;
          if (edgeFade < 0.002) { continue; }
          let uF = clamp(log(hr / rMinF) * invLogF, 0.0, 1.0);
          let phiF = atan2(sp.y, sp.x);
          let vF = fract(phiF / 6.28318530 + 1.0);
          let st = textureSampleLevel(uFluid2D, uFluidSamp, vec2<f32>(uF, vF), 0.0);
          let sig = max(st.r, 0.0) * edgeFade;
          if (sig < 0.002) { continue; }
          let hBase = max(aspectHR * hr, 0.025 * U.uM);
          var hLocal = hBase;
          var densZ = 0.0;
          if (isTextured) {
            // Texturizado: altura local y relieve 3D derivados 100% del fluido simulado (Sigma, T),
            // sin ruido procedural estático superpuesto.
            let sigNormH = clamp(sig / 2.2, 0.0, 1.6);
            hLocal = hBase * clamp(0.65 + 0.70 * sigNormH, 0.5, 1.6);
            let zRatioT = sp.z / hLocal;
            if (abs(zRatioT) > 3.5) { continue; }
            densZ = exp(-0.5 * zRatioT * zRatioT);
          } else {
            // En fase nebular (Supernova fallback), modulamos 3D las nubes por encima/debajo del plano;
            // al colapsar hacia disco delgado (nebulaBlend -> 0), el perfil converge a gaussiana pura.
            var zEff = sp.z;
            var neb3d = 1.0;
            if (nebulaBlend > 0.01) {
              let n3 = vnoise3(sp * 0.26 + vec3<f32>(3.1, -5.7, 1.9));
              let n3f = vnoise3(sp * 0.62 + vec3<f32>(-9.3, 4.1, 7.2));
              zEff = sp.z + nebulaBlend * hLocal * 0.65 * (n3 - 0.5);
              neb3d = mix(1.0, clamp(0.25 + 1.55 * n3 * (0.6 + 0.8 * n3f), 0.08, 2.1), nebulaBlend);
            }
            let zRatio = zEff / hLocal;
            if (abs(zRatio) > 3.5) { continue; }
            densZ = exp(-0.5 * zRatio * zRatio) * neb3d;
          }
          let tempN = clamp(st.g, 0.10, 4.0);
          let vr = st.b;
          let vKep = clamp(hr * omegaKerrDisk(hr, U.uM, U.uSpin), 0.05, 0.72);
          let vPhi = clamp(vKep + st.a, 0.0, 0.82);
          let ePhi = vec3<f32>(-sp.y / hr, sp.x / hr, 0.0);
          let eRad = vec3<f32>(sp.x / hr, sp.y / hr, 0.0);
          let vVec = vPhi * ePhi + vr * eRad;
          let beta2 = min(dot(vVec, vVec), 0.72);
          let gamma = inverseSqrt(max(1.0 - beta2, 0.08));
          let nDir = vel / max(length(vel), 1e-6);
          let gGrav = sqrt(max(1.0 - 2.0 * U.uM / max(hr, U.uHorizonR * 1.02), 0.04));
          // vel apunta desde cámara hacia emisor (-k_phys)
          let g = clamp(gGrav / (gamma * max(1.0 + dot(nDir, vVec), 0.15)), 0.10, 3.8);
          // Escala térmica Planck realista: núcleo interior blanco-azulado (~10000 K), medio amarillo-naranja, borde rojo
          let tEm = tempN * 5800.0 * mix(0.65, 1.15, outerEdge);
          let tObs = max(tEm * g, 300.0);
          let col = planckBand(tObs);
          let g2 = g * g;
          let g4 = g2 * g2;
          var med = vec2<f32>(1.0, 1.0);
          if (isTextured) {
            // Relieve direccional 1 tap: muestrea la textura del fluido desplazada hacia el anillo caliente.
            let rHot = max(rMinF * 1.35, 1.0 * U.uM);
            let hotTarget = vec3<f32>(cos(phiF) * rHot, sin(phiF) * rHot, 0.0);
            let toHot = hotTarget - sp;
            let distHot = max(length(toHot), 1.0e-4);
            let dirHot = toHot / distHot;
            let deltaF = min(0.90 * U.uM, max(0.30 * U.uM, 0.22 * distHot));
            let spShift = sp + dirHot * deltaF;
            let hrS = length(spShift.xy);
            let phiS = atan2(spShift.y, spShift.x);
            let uFS = clamp(log(clamp(hrS, rMinF, rMaxF) / rMinF) * invLogF, 0.0, 1.0);
            let vFS = fract(phiS / 6.28318530 + 1.0);
            let stS = textureSampleLevel(uFluid2D, uFluidSamp, vec2<f32>(uFS, vFS), 0.0);
            let inRangeS = hrS >= rInnerCut && hrS <= rMaxF;
            let edgeS = select(
              0.0,
              smoothstep(rInnerCut, rInnerCut * 1.03, hrS) * (1.0 - smoothstep(rMaxF * 0.78, rMaxF, hrS)),
              inRangeS,
            );
            let sigS = max(stS.r, 0.0) * edgeS;
            let sigDiff = sig - sigS;
            let litEdge = clamp(sigDiff * 0.55, 0.0, 1.5);
            let shadeEdge = clamp(-sigDiff * 0.55, 0.0, 1.2);
            let relief = clamp(1.0 + 0.95 * litEdge - 0.55 * shadeEdge, 0.25, 2.4);
            // Separación emisión/absorción desde (Sigma, T) reales del solver:
            let sigNorm = clamp(sig / 2.2, 0.0, 1.6);
            let hotGas = smoothstep(0.75, 1.65, tempN);
            let coldDense = clamp((1.05 - tempN) / 0.55, 0.0, 1.0) * clamp(sigNorm, 0.0, 1.4);
            let absMod = clamp(0.35 + 0.55 * sigNorm + 0.90 * coldDense, 0.20, 2.4);
            let emitMod = clamp(
              (0.18 + 1.55 * hotGas * hotGas + 0.25 * hotGas * sigNorm)
                * relief
                * (1.0 - 0.55 * coldDense),
              0.05,
              3.0,
            );
            med = vec2<f32>(absMod, emitMod);
          }
          // Densidad volumétrica física ρ = Σ / (√(2π) H) * exp(-z^2 / (2 H^2))
          let rhoVol = (sig * densZ) / max(2.5066 * hLocal, 0.08 * U.uM);
          // Recalibración de opacidad en la zona interna (r_+ < r < 2 * r_ISCO) para evitar aspecto fantasma
          let innerZone = 1.0 - smoothstep(rMinF, max(2.0 * rIscoApprox, rMinF + 2.0 * U.uM), hr);
          let innerOpacBoost = 1.0 + 1.55 * innerZone;
          let intensity = g4 * rhoVol * med.y * U.uDiskGain * 0.72;
          let em = min(applyGasStyle(col, intensity, styleId), vec3<f32>(250.0));
          let dTau = min(2.6 * gasOpac * innerOpacBoost * rhoVol * med.x * ds, 6.0);
          diskAcc += em * dTau * trans;
          trans *= exp(-dTau);
        }
      }
    } else if (min(pz, pos.z) < 1.5500 && max(pz, pos.z) > -1.5500 && trans > 0.005) {
      let rPrevXY = length(pPrev.xy);
      let rCurrXY = length(pos.xy);
      let styleId0 = U.uGrmhdBlend.z;
      let isTextured0 = styleId0 > 0.5 && styleId0 < 1.5;
      let rOutTrace = select(U.uDiskOut, U.uDiskOut * 1.28, isTextured0);
      if (max(rPrevXY, rCurrXY) >= U.uDiskIn - 0.5 && min(rPrevXY, rCurrXY) <= rOutTrace + 0.5) {
      let segLen = length(pos - pPrev);
      let ds = segLen * 0.5;
      let jit = ign(glFrag + vec2<f32>(f32(i) * 1.9, 7.7));
      for (var j: i32 = 0; j < 2; j = j + 1) {
        if (trans < 0.01) { break; }
        let frac = (f32(j) + jit) * 0.5;
        let sp = mix(pPrev, pos, frac);
        let hr = length(sp.xy);
        if (hr < U.uDiskIn || hr > rOutTrace) { continue; }
        let styleId = U.uGrmhdBlend.z;
        let isTextured = styleId > 0.5 && styleId < 1.5;
        var dens = slabDensity(sp.z, hr, U.uDiskIn, 0.30);
        var texSample = AnalyticTexSample(0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        if (isTextured) {
          // Silueta vertical delgada esculpida con cola orgánica modulada por la espiral.
          texSample = analyticTexturedMedium(sp, hr, atan2(sp.y, sp.x), U.uTime);
          let zr = sp.z / max(texSample.hEff, 1e-4);
          let vertT = exp(-0.5 * zr * zr) * (1.0 - smoothstep(2.3, 3.0, abs(zr)));
          let softOuterT = pow(max(texSample.tailFade, 0.0), 2.2);
          dens = vertT * softOuterT;
          if (dens < 0.002) { continue; }
        } else if (dens < 0.02) {
          continue;
        }
        let rho = diskCloudRho(sp, U.uDiskIn, U.uDiskOut, U.uTime);
        let tRet = U.uTime - (sPrev + frac * segLen);
        let hs = hotspotField(sp, U.uDiskIn, U.uDiskOut, tRet);
        let emRaw = diskEmit(sp, vel, cv.z, U.uM, U.uDiskIn, U.uDiskOut, U.uTime, U.uDiskTemp, U.uDiskGain, ds, rho, hs);
        var med = vec2<f32>(1.0, 1.0);
        var dustAmt = 0.0;
        if (isTextured) {
          med = vec2<f32>(texSample.absMod, texSample.emitMod);
          dustAmt = texSample.dustClumps;
        }
        let em = select(
          applyGasStyle(emRaw / max(length(emRaw), 1e-4), length(emRaw) * med.y, styleId),
          emRaw * med.y,
          styleId < 1.5,
        );
        // Atenuación suave de opacidad hacia el borde exterior (r -> r_out) para eliminar
        // la pared oscura / sombra abrupta cuando em cae a cero en el borde externo
        let rNormEdge = clamp((hr - U.uDiskIn) / max(U.uDiskOut - U.uDiskIn, 1.0), 0.0, 1.0);
        let edgeOpac = select(
          1.0,
          1.0 - smoothstep(0.58, 1.0, rNormEdge),
          !isTextured && (styleId > 0.5 || abs(U.uTime) > 1e-5),
        );
        let gasOpacScale = clamp(select(U.uGrmhdParams.w, 1.0, U.uGrmhdParams.w <= 0.01), 0.05, 2.5);
        let w = 3.0 * dens * cloudOpacity(rho) * med.x * edgeOpac * select(1.0, gasOpacScale, styleId > 0.5) * ds;
        if (isTextured) {
          // Absorción/oscurecimiento cromático de polvo + rim local en los cúmulos.
          let dustTau = w * dustAmt * (0.25 + 1.45 * dustAmt);
          let dustTint = exp(-dustTau * vec3<f32>(0.60, 1.30, 2.50));
          let localTint = exp(-dustTau * 0.55 * vec3<f32>(0.60, 1.30, 2.50));
          diskAcc += em * w * trans * dustTransRgb * localTint;
          trans *= exp(-w);
          dustTransRgb *= dustTint;
        } else {
          diskAcc += em * w * trans;
          trans *= exp(-w);
        }
      }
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
    var sky = vec3<f32>(0.0);
    if (U.uStarCatalog.x > 0.5) {
      sky = starCatalogSky(skyDir);
    } else {
      sky = starLayer(skyDir, U.uStarDensity)
        + starLayer(skyDir, U.uStarBgDensity) * U.uStarBgGain
        + nebula(skyDir) * U.uNebula;
    }
    color = sky * trans * dustTransRgb + redshiftDisk(diskAcc, U.uRedshift);
  }
  let safeColor = clamp(
    select(vec3<f32>(0.0), color, color == color),
    vec3<f32>(0.0),
    vec3<f32>(65000.0));
  return vec4<f32>(safeColor, select(1.0, 0.0, captured > 0.5));
}

@fragment fn fs(@builtin(position) frag: vec4<f32>) -> @location(0) vec4<f32> {
  // Supermuestreo selectivo 3x solo en la estrecha banda del anillo de fotones (cerca de b_crit)
  // usando un único punto de llamada a traceRay para preservar ocupación de registros (VGPR) en GPU.
  var ndc0 = vec2<f32>(
    (frag.x / U.uResolution.x) * 2.0 - 1.0,
    1.0 - (frag.y / U.uResolution.y) * 2.0);
  ndc0.x *= U.uResolution.x / U.uResolution.y;
  ndc0 = stretchNdc(ndc0, U.uStretch);
  let v0 = normalize(U.uCamBasis * vec3<f32>(ndc0, U.uFocal));
  let bImpact = length(cross(U.uCamPos, v0));
  let bLo = (5.08 - 1.5 * abs(U.uSpin)) * U.uM;
  let bHi = (5.32 + 0.45 * abs(U.uSpin)) * U.uM;
  let isRing = bImpact >= bLo && bImpact <= bHi;
  let offsets = array<vec2<f32>, 2>(
    vec2<f32>(-0.28, -0.22),
    vec2<f32>(0.28, 0.22),
  );
  let nSamp = select(1, 2, isRing);
  var sumRgb = vec3<f32>(0.0);
  var sumA = 0.0;
  for (var k: i32 = 0; k < nSamp; k = k + 1) {
    let off = select(vec2<f32>(0.0, 0.0), offsets[k], isRing);
    let s = traceRay(frag.xy + off);
    sumRgb += s.rgb;
    sumA += s.a;
  }
  let invN = 1.0 / f32(nSamp);
  return vec4<f32>(sumRgb * invN, select(0.0, 1.0, sumA >= 0.5 * f32(nSamp)));
}

