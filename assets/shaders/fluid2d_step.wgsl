// Solver hidrodinámico compresible 2D de 2.º orden espacial (MUSCL + limitador minmod + flujos HLLE)
// en malla polar logarítmica (r, φ) con potencial efectivo de Kerr, α-viscosidad Shakura–Sunyaev,
// calentamiento por compresión (-∇·v > 0) y borde interior absorbente en ISCO.
//
// Estado por celda Rgba16Float:
//   .r = Σ (densidad superficial >= 5e-4)
//   .g = T_n (temperatura normalizada ∈ [0.10, 4.0], escala ~ T_peak = 9500-14000 K)
//   .b = v_r (velocidad radial)
//   .a = dv_phi (perturbación azimutal respecto a v_Kerr(r))

struct FluidUniforms {
  dims: vec2<u32>,
  rMin: f32,
  rMax: f32,
  dt: f32,
  spin: f32,
  alphaVisc: f32,
  mdot: f32,
  injectParams: vec4<f32>, // (active>0.5, r_inj, phi_inj, amp)
}

@group(0) @binding(0) var<uniform> F: FluidUniforms;
@group(0) @binding(1) var stateIn: texture_2d<f32>;
@group(0) @binding(2) var stateOut: texture_storage_2d<rgba16float, write>;

const TAU: f32 = 6.28318530718;
const CS0: f32 = 0.080;
const RHO_FLOOR: f32 = 0.0005;

fn rOf(ir: i32) -> f32 {
  let u = (f32(ir) + 0.5) / f32(F.dims.x);
  return F.rMin * exp(u * log(F.rMax / F.rMin));
}

fn omegaKerr(r: f32) -> f32 {
  let rr = max(r, 1.2);
  return 1.0 / (rr * sqrt(rr) + F.spin);
}

fn vKep(r: f32) -> f32 {
  return clamp(r * omegaKerr(r), 0.05, 0.72);
}

fn loadCell(ir: i32, ip: i32) -> vec4<f32> {
  let nr = i32(F.dims.x);
  let np = i32(F.dims.y);
  let rClamped = clamp(ir, 0, nr - 1);
  let pWrapped = ((ip % np) + np) % np;
  let v = textureLoad(stateIn, vec2<i32>(rClamped, pWrapped), 0);
  let safe = select(vec4<f32>(RHO_FLOOR, 0.35, 0.0, 0.0), v, v == v);
  return vec4<f32>(
    clamp(safe.r, RHO_FLOOR, 8.0),
    clamp(safe.g, 0.10, 4.0),
    clamp(safe.b, -0.45, 0.45),
    clamp(safe.a, -0.35, 0.35),
  );
}

fn minmod4(a: vec4<f32>, b: vec4<f32>) -> vec4<f32> {
  let s = sign(a) + sign(b);
  return 0.5 * s * min(abs(a), abs(b));
}

fn primToCons(c: vec4<f32>, vK: f32) -> vec3<f32> {
  let vp = vK + c.a;
  return vec3<f32>(c.r, c.r * c.b, c.r * vp);
}

fn fluxR(c: vec4<f32>, vK: f32) -> vec3<f32> {
  let cs = CS0 * sqrt(max(c.g, 0.10));
  let p = c.r * cs * cs;
  let vp = vK + c.a;
  return vec3<f32>(c.r * c.b, c.r * c.b * c.b + p, c.r * c.b * vp);
}

fn fluxP(c: vec4<f32>, vK: f32) -> vec3<f32> {
  let cs = CS0 * sqrt(max(c.g, 0.10));
  let p = c.r * cs * cs;
  let vp = vK + c.a;
  return vec3<f32>(c.r * vp, c.r * c.b * vp, c.r * vp * vp + p);
}

fn hlle(qL: vec3<f32>, fL: vec3<f32>, qR: vec3<f32>, fR: vec3<f32>, vL: f32, csL: f32, vR: f32, csR: f32) -> vec3<f32> {
  let sL = min(min(vL - csL, vR - csR), 0.0);
  let sR = max(max(vL + csL, vR + csR), 0.0);
  let denom = max(sR - sL, 1e-5);
  return (sR * fL - sL * fR + sL * sR * (qR - qL)) / denom;
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= F.dims.x || gid.y >= F.dims.y) {
    return;
  }
  let ir = i32(gid.x);
  let ip = i32(gid.y);
  let nr = i32(F.dims.x);
  let np = i32(F.dims.y);

  let r = rOf(ir);
  let dLnR = log(F.rMax / F.rMin) / f32(nr);
  let dr = max(r * dLnR, 1e-3);
  let dPhi = TAU / f32(np);
  let dsPhi = max(r * dPhi, 1e-3);

  // Stencil de 5 puntos en r y φ para reconstrucción MUSCL 2.º orden
  let cC = loadCell(ir, ip);
  let cL = loadCell(ir - 1, ip);
  let cL2 = loadCell(ir - 2, ip);
  let cR = loadCell(ir + 1, ip);
  let cR2 = loadCell(ir + 2, ip);
  let cD = loadCell(ir, ip - 1);
  let cD2 = loadCell(ir, ip - 2);
  let cU = loadCell(ir, ip + 1);
  let cU2 = loadCell(ir, ip + 2);

  // Pendientes limitadas minmod
  let slRC = minmod4(cC - cL, cR - cC);
  let slRL = minmod4(cL - cL2, cC - cL);
  let slRR = minmod4(cR - cC, cR2 - cR);

  let slPC = minmod4(cC - cD, cU - cC);
  let slPD = minmod4(cD - cD2, cC - cD);
  let slPU = minmod4(cU - cC, cU2 - cU);

  // Estados reconstruidos en caras radiales (ir - 1/2 y ir + 1/2)
  let rFaceL = r * exp(-0.5 * dLnR);
  let rFaceR = r * exp(0.5 * dLnR);
  let vKFaceL = vKep(rFaceL);
  let vKFaceR = vKep(rFaceR);
  let vKC = vKep(r);

  let cRmL = max(cL + 0.5 * slRL, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));
  let cRmR = max(cC - 0.5 * slRC, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));
  let cRpL = max(cC + 0.5 * slRC, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));
  let cRpR = max(cR - 0.5 * slRR, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));

  let fluxRm = hlle(
    primToCons(cRmL, vKFaceL), fluxR(cRmL, vKFaceL),
    primToCons(cRmR, vKFaceL), fluxR(cRmR, vKFaceL),
    cRmL.b, CS0 * sqrt(cRmL.g), cRmR.b, CS0 * sqrt(cRmR.g),
  );
  let fluxRp = hlle(
    primToCons(cRpL, vKFaceR), fluxR(cRpL, vKFaceR),
    primToCons(cRpR, vKFaceR), fluxR(cRpR, vKFaceR),
    cRpL.b, CS0 * sqrt(cRpL.g), cRpR.b, CS0 * sqrt(cRpR.g),
  );

  // Estados reconstruidos en caras azimutales (ip - 1/2 y ip + 1/2)
  let cPmL = max(cD + 0.5 * slPD, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));
  let cPmR = max(cC - 0.5 * slPC, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));
  let cPpL = max(cC + 0.5 * slPC, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));
  let cPpR = max(cU - 0.5 * slPU, vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35));

  let fluxPm = hlle(
    primToCons(cPmL, vKC), fluxP(cPmL, vKC),
    primToCons(cPmR, vKC), fluxP(cPmR, vKC),
    vKC + cPmL.a, CS0 * sqrt(cPmL.g), vKC + cPmR.a, CS0 * sqrt(cPmR.g),
  );
  let fluxPp = hlle(
    primToCons(cPpL, vKC), fluxP(cPpL, vKC),
    primToCons(cPpR, vKC), fluxP(cPpR, vKC),
    vKC + cPpL.a, CS0 * sqrt(cPpL.g), vKC + cPpR.a, CS0 * sqrt(cPpR.g),
  );

  // Paso temporal acotado estrictamente por CFL local
  let csC = CS0 * sqrt(cC.g);
  let vpC = vKC + cC.a;
  let maxSpeed = max(abs(cC.b) + csC, abs(vpC) + csC);
  let dtCfl = 0.22 * min(dr, dsPhi) / max(maxSpeed, 0.05);
  let dt = min(F.dt, dtCfl);

  let uC = primToCons(cC, vKC);
  let divR = (rFaceR * fluxRp - rFaceL * fluxRm) / max(r * dr, 1e-4);
  let divP = (fluxPp - fluxPm) / dsPhi;

  // Términos fuente: equilibrio centrífugo-gravitacional Kerr + Coriolis + α-viscosidad Shakura–Sunyaev
  let pC = cC.r * csC * csC;
  let nu = F.alphaVisc * csC * csC / max(omegaKerr(r), 1e-4);
  let srcVr = cC.r * ((vpC * vpC - vKC * vKC) / r) + pC / r;
  let srcVp = -cC.r * (cC.b * vpC / r) - 1.5 * nu * cC.r * omegaKerr(r) / r;

  var uNew = uC - dt * (divR + divP) + dt * vec3<f32>(0.0, srcVr, srcVp);

  // Frontera interior absorbente (r ~ r_ISCO / r_+)
  if (ir < 3) {
    let damp = exp(-dt * 2.5 * f32(3 - ir));
    uNew.x = max(uNew.x * damp, RHO_FLOOR);
    uNew.y = min(uNew.y, -0.025 * uNew.x);
  }
  // Frontera exterior con tasa de acreción controlada Mdot + leve semilla azimutal
  if (ir >= nr - 2) {
    let phi = (f32(ip) + 0.5) / f32(np) * TAU;
    let seed = 1.0 + 0.22 * sin(2.0 * phi) + 0.14 * cos(3.0 * phi + 0.7);
    let targetSig = clamp((0.20 + 0.35 * F.mdot) * seed, 0.05, 1.8);
    uNew.x = mix(uNew.x, targetSig, clamp(dt * 0.35, 0.0, 0.18));
    uNew.y = mix(uNew.y, -0.015 * F.mdot * uNew.x, clamp(dt * 0.35, 0.0, 0.18));
  }

  var sigNew = clamp(uNew.x, RHO_FLOOR, 8.0);
  var vrNew = clamp(uNew.y / max(sigNew, RHO_FLOOR), -0.45, 0.45);
  var dvpNew = clamp(uNew.z / max(sigNew, RHO_FLOOR) - vKC, -0.35, 0.35);

  // Evolución térmica física: perfil de acreción con pico cerca del ISCO + calentamiento por compresión (-∇·v > 0) y viscosidad
  let rRatio = F.rMin / r;
  let ntShape = max(pow(rRatio, 3.0) * (1.0 - sqrt(min(rRatio * 0.92, 0.99))), 0.0);
  let tEq = clamp(0.28 + 1.45 * pow(ntShape / 0.056, 0.25), 0.22, 1.75);
  let divV = (cR.b - cL.b) / (2.0 * dr) + cC.b / r + (cU.a - cD.a) / (2.0 * dsPhi);
  let shockHeat = max(-divV, 0.0) * 1.35 * cC.g;
  let viscHeat = 3.2 * nu * omegaKerr(r) * omegaKerr(r) * (0.6 + 2.5 * abs(vrNew));
  // Advección upwind de temperatura a lo largo de la velocidad azimutal
  let advPhi = clamp(vpC * dt / dsPhi, 0.0, 0.45);
  let tAdv = mix(cC.g, cD.g, advPhi);
  var tNew = clamp(tAdv + dt * (shockHeat + viscHeat - 0.28 * (tAdv - tEq)), 0.12, 4.0);

  // Inyección interactiva de nube de gas
  if (F.injectParams.x > 0.5) {
    let rInj = F.injectParams.y;
    let phiInj = F.injectParams.z;
    let amp = F.injectParams.w;
    let phi = (f32(ip) + 0.5) / f32(np) * TAU;
    let dP = atan2(sin(phi - phiInj), cos(phi - phiInj));
    let dRad = (r - rInj) / 1.5;
    let dAz = (rInj * dP) / 2.2;
    let blob = exp(-(dRad * dRad + dAz * dAz));
    if (blob > 0.01) {
      sigNew = clamp(sigNew + amp * blob, RHO_FLOOR, 8.0);
      tNew = clamp(tNew + 1.15 * blob, 0.12, 4.0);
      vrNew = clamp(vrNew - 0.08 * blob, -0.45, 0.45);
      dvpNew = clamp(dvpNew - 0.05 * blob, -0.35, 0.35);
    }
  }

  let outVal = vec4<f32>(sigNew, tNew, vrNew, dvpNew);
  let safeOut = select(vec4<f32>(RHO_FLOOR, tEq, 0.0, 0.0), outVal, outVal == outVal);
  textureStore(stateOut, vec2<i32>(ir, ip), safeOut);
}
