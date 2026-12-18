// BlackHole Simulator — Relativistic black hole and accretion disk simulator
// Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1)
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

// Solver hidrodinámico compresible 2D de 2.º orden espacial (MUSCL + limitador MC + flujos HLLE)
// en malla polar logarítmica (r, φ) con potencial efectivo de Kerr, α-viscosidad Shakura–Sunyaev,
// enfriamiento radiativo físico T^4 (SIN relajación artificial a perfiles de equilibrio en el interior),
// calentamiento por compresión (-∇·v > 0) y flujo externo grumoso dependiente de t_sim (r > 0.9 r_max).
//
// Estado por celda Rgba16Float:
//   .r = Σ (densidad superficial >= 5e-4)
//   .g = T_n (temperatura normalizada ∈ [0.10, 4.0])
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
  extraParams: vec4<f32>,  // (sim_time_m, clumpy_inflow>0.5, 0, 0)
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

// Limitador Monotonized Central (MC): TVD de 2.º orden, significativamente menos disipativo
// que minmod en la advección azimutal para preservar arcos espirales durante múltiples órbitas.
fn mc4(a: vec4<f32>, b: vec4<f32>) -> vec4<f32> {
  let s = sign(a) + sign(b);
  let m2 = 2.0 * min(abs(a), abs(b));
  let avg = 0.5 * abs(a + b);
  return 0.5 * s * min(m2, avg);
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

// Hecho por Favián M. Ramírez E. - 201810309
fn hlleScalar(qL: f32, fL: f32, qR: f32, fR: f32, vL: f32, csL: f32, vR: f32, csR: f32) -> f32 {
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

  // Stencil de 5 puntos en r y φ para reconstrucción MUSCL 2.º orden con limitador MC
  let cC = loadCell(ir, ip);
  let cL = loadCell(ir - 1, ip);
  let cL2 = loadCell(ir - 2, ip);
  let cR = loadCell(ir + 1, ip);
  let cR2 = loadCell(ir + 2, ip);
  let cD = loadCell(ir, ip - 1);
  let cD2 = loadCell(ir, ip - 2);
  let cU = loadCell(ir, ip + 1);
  let cU2 = loadCell(ir, ip + 2);

  let slRC = mc4(cC - cL, cR - cC);
  let slRL = mc4(cL - cL2, cC - cL);
  let slRR = mc4(cR - cC, cR2 - cR);

  let slPC = mc4(cC - cD, cU - cC);
  let slPD = mc4(cD - cD2, cC - cD);
  let slPU = mc4(cU - cC, cU2 - cU);

  let rFaceL = r * exp(-0.5 * dLnR);
  let rFaceR = r * exp(0.5 * dLnR);
  let vKFaceL = vKep(rFaceL);
  let vKFaceR = vKep(rFaceR);
  let vKC = vKep(r);

  let floorVec = vec4<f32>(RHO_FLOOR, 0.10, -0.45, -0.35);
  let cRmL = max(cL + 0.5 * slRL, floorVec);
  let cRmR = max(cC - 0.5 * slRC, floorVec);
  let cRpL = max(cC + 0.5 * slRC, floorVec);
  let cRpR = max(cR - 0.5 * slRR, floorVec);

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

  // Flujo conservativo 2.º orden de entropía térmica Σ·T en r
  let fTRm = hlleScalar(
    cRmL.r * cRmL.g, cRmL.r * cRmL.g * cRmL.b,
    cRmR.r * cRmR.g, cRmR.r * cRmR.g * cRmR.b,
    cRmL.b, CS0 * sqrt(cRmL.g), cRmR.b, CS0 * sqrt(cRmR.g),
  );
  let fTRp = hlleScalar(
    cRpL.r * cRpL.g, cRpL.r * cRpL.g * cRpL.b,
    cRpR.r * cRpR.g, cRpR.r * cRpR.g * cRpR.b,
    cRpL.b, CS0 * sqrt(cRpL.g), cRpR.b, CS0 * sqrt(cRpR.g),
  );

  let cPmL = max(cD + 0.5 * slPD, floorVec);
  let cPmR = max(cC - 0.5 * slPC, floorVec);
  let cPpL = max(cC + 0.5 * slPC, floorVec);
  let cPpR = max(cU - 0.5 * slPU, floorVec);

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

  // Flujo conservativo 2.º orden de Σ·T en φ
  let fTPm = hlleScalar(
    cPmL.r * cPmL.g, cPmL.r * cPmL.g * (vKC + cPmL.a),
    cPmR.r * cPmR.g, cPmR.r * cPmR.g * (vKC + cPmR.a),
    vKC + cPmL.a, CS0 * sqrt(cPmL.g), vKC + cPmR.a, CS0 * sqrt(cPmR.g),
  );
  let fTPp = hlleScalar(
    cPpL.r * cPpL.g, cPpL.r * cPpL.g * (vKC + cPpL.a),
    cPpR.r * cPpR.g, cPpR.r * cPpR.g * (vKC + cPpR.a),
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

  let pC = cC.r * csC * csC;
  let nu = F.alphaVisc * csC * csC / max(omegaKerr(r), 1e-4);
  // Aproximación suave de r_ISCO(a*) para inestabilidad de caída libre (plunging region r_+ < r < r_ISCO)
  let aClamped = clamp(F.spin, 0.0, 0.998);
  let rIscoApprox = mix(6.0, 1.24, pow(aClamped, 0.72));
  let plungeFrac = clamp((rIscoApprox - r) / max(rIscoApprox - F.rMin, 0.4), 0.0, 1.0);
  // Aceleración radial de caída libre dentro del ISCO hacia el horizonte F.rMin = 1.05 * r_+
  let plungeForce = -0.11 * cC.r * plungeFrac * plungeFrac / max(r, 1.0);
  let srcVr = cC.r * ((vpC * vpC - vKC * vKC) / r) + pC / r + plungeForce;
  let srcVp = -cC.r * (cC.b * vpC / r) - 1.5 * nu * cC.r * omegaKerr(r) / r;

  var uNew = uC - dt * (divR + divP) + dt * vec3<f32>(0.0, srcVr, srcVp);

  // Energía térmica conservada Σ·T: advección MUSCL 2.º orden + calentamiento por compresión y viscosidad
  // + enfriamiento radiativo físico Stefan–Boltzmann (-Λ T^4). CERO relajación artificial en el interior.
  let divTR = (rFaceR * fTRp - rFaceL * fTRm) / max(r * dr, 1e-4);
  let divTP = (fTPp - fTPm) / dsPhi;
  let divV = (cR.b - cL.b) / (2.0 * dr) + cC.b / r + (cU.a - cD.a) / (2.0 * dsPhi);
  let shockHeat = max(-divV, 0.0) * 1.45 * cC.r * cC.g;
  let viscHeat = 4.2 * nu * cC.r * omegaKerr(r) * omegaKerr(r) * (1.0 + 3.0 * abs(cC.b));
  let radCool = 0.018 * cC.r * pow(cC.g, 4.0);
  var sigTNew = max(cC.r * cC.g - dt * (divTR + divTP) + dt * (shockHeat + viscHeat - radCool), RHO_FLOOR * 0.10);

  // Frontera interior absorbente en r_min_grid = 1.05 * r_+(a*) (permite plunging region completa)
  if (ir < 2) {
    let damp = exp(-dt * 3.0 * f32(2 - ir));
    uNew.x = max(uNew.x * damp, RHO_FLOOR);
    uNew.y = min(uNew.y, -0.05 * uNew.x);
    sigTNew = max(sigTNew * damp, RHO_FLOOR * 0.12);
  }

  // Frontera exterior (r > 0.9 * r_max): flujo de acreción continuo con fluctuaciones grumosas dependientes de t_sim
  let rOuterZone = 0.90 * F.rMax;
  if (r > rOuterZone) {
    let blend = clamp((r - rOuterZone) / max(F.rMax - rOuterZone, 0.5), 0.0, 1.0);
    let phi = (f32(ip) + 0.5) / f32(np) * TAU;
    let tSim = F.extraParams.x;
    let clumpyOn = F.extraParams.y > 0.5;
    let omOut = omegaKerr(F.rMax);
    var clumpFactor = 1.0;
    if (clumpyOn) {
      let ph1 = phi - omOut * tSim;
      let ph2 = 2.0 * phi - 2.3 * omOut * tSim + 0.4 * sin(0.03 * tSim);
      let ph3 = 3.0 * phi - 3.7 * omOut * tSim - 1.1;
      let ph5 = 5.0 * phi - 4.9 * omOut * tSim + 0.7 * cos(0.05 * tSim);
      let waves = 0.35 * sin(ph1) + 0.45 * cos(ph2) + 0.30 * sin(ph3) + 0.25 * cos(ph5);
      let burst = pow(max(0.5 + 0.5 * sin(phi - 1.6 * omOut * tSim + 0.9 * sin(0.02 * tSim)), 0.0), 4.0);
      clumpFactor = clamp(0.85 + waves + 1.45 * burst, 0.15, 3.2);
    }
    let targetSig = clamp((0.18 + 0.42 * F.mdot) * clumpFactor, 0.04, 3.2);
    let rate = clamp(dt * 0.65 * blend, 0.0, 0.25);
    uNew.x = mix(uNew.x, targetSig, rate);
    uNew.y = mix(uNew.y, -0.022 * (0.4 + F.mdot) * uNew.x, rate);
    let tOut = 0.30 + 0.18 * clamp(clumpFactor - 1.0, 0.0, 1.5);
    sigTNew = mix(sigTNew, uNew.x * tOut, rate);
  }

  var sigNew = clamp(uNew.x, RHO_FLOOR, 8.0);
  var vrNew = clamp(uNew.y / max(sigNew, RHO_FLOOR), -0.45, 0.45);
  var dvpNew = clamp(uNew.z / max(sigNew, RHO_FLOOR) - vKC, -0.35, 0.35);
  var tNew = clamp(sigTNew / max(sigNew, RHO_FLOOR), 0.12, 4.0);

  // Inyección interactiva de nube/chorro de gas en radio r_inj seleccionable
  if (F.injectParams.x > 0.5) {
    let rInj = F.injectParams.y;
    let phiInj = F.injectParams.z;
    let amp = F.injectParams.w;
    let phi = (f32(ip) + 0.5) / f32(np) * TAU;
    let dP = atan2(sin(phi - phiInj), cos(phi - phiInj));
    let dRad = (r - rInj) / 1.35;
    let dAz = (rInj * dP) / 2.0;
    let blob = exp(-(dRad * dRad + dAz * dAz));
    if (blob > 0.01) {
      sigNew = clamp(sigNew + amp * blob, RHO_FLOOR, 8.0);
      tNew = clamp(tNew + 0.95 * blob, 0.12, 4.0);
      vrNew = clamp(vrNew - 0.07 * blob, -0.45, 0.45);
      dvpNew = clamp(dvpNew - 0.04 * blob, -0.35, 0.35);
    }
  }

  let outVal = vec4<f32>(sigNew, tNew, vrNew, dvpNew);
  let safeOut = select(vec4<f32>(RHO_FLOOR, 0.35, 0.0, 0.0), outVal, outVal == outVal);
  textureStore(stateOut, vec2<i32>(ir, ip), safeOut);
}
