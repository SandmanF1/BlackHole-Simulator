// Solver hidrodinámico compresible 2D conservativo (esquema HLLE en malla polar logarítmica (r, φ))
// con potencial efectivo de Kerr, α-viscosidad Shakura–Sunyaev y borde interior absorbente en ISCO.
//
// Estado por celda Rgba16Float:
//   .r = Σ (densidad superficial >= 1e-4)
//   .g = T_n (temperatura normalizada ∈ [0.08, 4.0])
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
const CS0: f32 = 0.085;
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
  // Sanitizar cualquier valor no finito
  let safe = select(vec4<f32>(RHO_FLOOR, 0.25, 0.0, 0.0), v, v == v);
  return vec4<f32>(
    clamp(safe.r, RHO_FLOOR, 8.0),
    clamp(safe.g, 0.08, 4.0),
    clamp(safe.b, -0.45, 0.45),
    clamp(safe.a, -0.35, 0.35),
  );
}

fn hlleFlux(qL: vec3<f32>, fL: vec3<f32>, qR: vec3<f32>, fR: vec3<f32>, vL: f32, csL: f32, vR: f32, csR: f32) -> vec3<f32> {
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

  let cC = loadCell(ir, ip);
  let cL = loadCell(ir - 1, ip);
  let cR = loadCell(ir + 1, ip);
  let cD = loadCell(ir, ip - 1);
  let cU = loadCell(ir, ip + 1);

  let vKC = vKep(r);
  let vKL = vKep(rOf(max(ir - 1, 0)));
  let vKR = vKep(rOf(min(ir + 1, nr - 1)));

  // Estado conservado U = (Σ, Σ v_r, Σ v_phi_tot)
  let csC = CS0 * sqrt(cC.g);
  let csL = CS0 * sqrt(cL.g);
  let csR = CS0 * sqrt(cR.g);
  let csD = CS0 * sqrt(cD.g);
  let csU = CS0 * sqrt(cU.g);

  let pC = cC.r * csC * csC;
  let pL = cL.r * csL * csL;
  let pR = cR.r * csR * csR;
  let pD = cD.r * csD * csD;
  let pU = cU.r * csU * csU;

  let vpC = vKC + cC.a;
  let vpL = vKL + cL.a;
  let vpR = vKR + cR.a;
  let vpD = vKC + cD.a;
  let vpU = vKC + cU.a;

  let uC = vec3<f32>(cC.r, cC.r * cC.b, cC.r * vpC);
  let uL = vec3<f32>(cL.r, cL.r * cL.b, cL.r * vpL);
  let uR = vec3<f32>(cR.r, cR.r * cR.b, cR.r * vpR);
  let uD = vec3<f32>(cD.r, cD.r * cD.b, cD.r * vpD);
  let uU = vec3<f32>(cU.r, cU.r * cU.b, cU.r * vpU);

  // Flujos radiales F_r
  let frC = vec3<f32>(cC.r * cC.b, cC.r * cC.b * cC.b + pC, cC.r * cC.b * vpC);
  let frL = vec3<f32>(cL.r * cL.b, cL.r * cL.b * cL.b + pL, cL.r * cL.b * vpL);
  let frR = vec3<f32>(cR.r * cR.b, cR.r * cR.b * cR.b + pR, cR.r * cR.b * vpR);

  let fluxRm = hlleFlux(uL, frL, uC, frC, cL.b, csL, cC.b, csC);
  let fluxRp = hlleFlux(uC, frC, uR, frR, cC.b, csC, cR.b, csR);

  // Flujos azimutales F_phi
  let fpC = vec3<f32>(cC.r * vpC, cC.r * cC.b * vpC, cC.r * vpC * vpC + pC);
  let fpD = vec3<f32>(cD.r * vpD, cD.r * cD.b * vpD, cD.r * vpD * vpD + pD);
  let fpU = vec3<f32>(cU.r * vpU, cU.r * cU.b * vpU, cU.r * vpU * vpU + pU);

  let fluxPm = hlleFlux(uD, fpD, uC, fpC, vpD, csD, vpC, csC);
  let fluxPp = hlleFlux(uC, fpC, uU, fpU, vpC, csC, vpU, csU);

  // Paso temporal acotado estrictamente por CFL local
  let maxSpeed = max(abs(cC.b) + csC, abs(vpC) + csC);
  let dtCfl = 0.22 * min(dr, dsPhi) / max(maxSpeed, 0.05);
  let dt = min(F.dt, dtCfl);

  // Actualización conservativa en volumen cilíndrico (factor geométrico r)
  let rM = r * exp(-0.5 * dLnR);
  let rP = r * exp(0.5 * dLnR);
  let divR = (rP * fluxRp - rM * fluxRm) / max(r * dr, 1e-4);
  let divP = (fluxPp - fluxPm) / dsPhi;

  // Términos fuente: equilibrio centrífugo-gravitacional Kerr + Coriolis + α-viscosidad Shakura–Sunyaev
  let nu = F.alphaVisc * csC * csC / max(omegaKerr(r), 1e-4);
  let lapSigma = ((cR.r - cC.r) - (cC.r - cL.r)) / max(dr * dr, 1e-4)
    + (cU.r - 2.0 * cC.r + cD.r) / max(dsPhi * dsPhi, 1e-4);
  let srcVr = cC.r * ((vpC * vpC - vKC * vKC) / r) + pC / r;
  let srcVp = -cC.r * (cC.b * vpC / r) - 1.5 * nu * cC.r * omegaKerr(r) / r;

  var uNew = uC - dt * (divR + divP) + dt * vec3<f32>(nu * lapSigma * 0.15, srcVr, srcVp);

  // Frontera interior absorbente (r ~ r_ISCO / r_+)
  if (ir < 3) {
    let damp = exp(-dt * 2.5 * f32(3 - ir));
    uNew.x = max(uNew.x * damp, RHO_FLOOR);
    uNew.y = min(uNew.y, -0.02 * uNew.x);
  }
  // Frontera exterior con tasa de acreción controlada Mdot
  if (ir >= nr - 2) {
    let targetSig = clamp(0.18 + 0.35 * F.mdot, 0.05, 1.5);
    uNew.x = mix(uNew.x, targetSig, clamp(dt * 0.4, 0.0, 0.2));
    uNew.y = mix(uNew.y, -0.015 * F.mdot * uNew.x, clamp(dt * 0.4, 0.0, 0.2));
  }

  var sigNew = clamp(uNew.x, RHO_FLOOR, 8.0);
  var vrNew = clamp(uNew.y / max(sigNew, RHO_FLOOR), -0.45, 0.45);
  var dvpNew = clamp(uNew.z / max(sigNew, RHO_FLOOR) - vKC, -0.35, 0.35);

  // Evolución térmica: calentamiento viscoso + relajación radiativa hacia T_eq(r)
  let tEq = clamp(pow(F.rMin / r, 0.75), 0.12, 1.6);
  let viscHeat = 2.2 * nu * omegaKerr(r) * omegaKerr(r) * (1.0 + 3.0 * abs(vrNew));
  let tAdv = 0.5 * (cL.g + cR.g) * 0.05 + 0.5 * (cD.g + cU.g) * 0.05 + 0.90 * cC.g;
  var tNew = clamp(tAdv + dt * (viscHeat - 0.35 * (tAdv - tEq)), 0.08, 4.0);

  // Inyección interactiva de nube de gas
  if (F.injectParams.x > 0.5) {
    let rInj = F.injectParams.y;
    let phiInj = F.injectParams.z;
    let amp = F.injectParams.w;
    let phi = (f32(ip) + 0.5) / f32(np) * TAU;
    let dP = atan2(sin(phi - phiInj), cos(phi - phiInj));
    let dRad = (r - rInj) / 1.8;
    let dAz = (rInj * dP) / 2.6;
    let blob = exp(-(dRad * dRad + dAz * dAz));
    if (blob > 0.01) {
      sigNew = clamp(sigNew + amp * blob, RHO_FLOOR, 8.0);
      tNew = clamp(tNew + 0.85 * blob, 0.08, 4.0);
      vrNew = clamp(vrNew - 0.06 * blob, -0.45, 0.45);
      dvpNew = clamp(dvpNew - 0.04 * blob, -0.35, 0.35);
    }
  }

  let outVal = vec4<f32>(sigNew, tNew, vrNew, dvpNew);
  let safeOut = select(vec4<f32>(RHO_FLOOR, tEq, 0.0, 0.0), outVal, outVal == outVal);
  textureStore(stateOut, vec2<i32>(ir, ip), safeOut);
}
