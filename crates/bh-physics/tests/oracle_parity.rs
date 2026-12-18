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

//! Suite de paridad cruzada del oráculo R1.3 contra `tests/fixtures/oracle-v1.json`.
//!
//! Verifica los 12 casos y 212 semillas generados por `tests/oracle.mjs`:
//! - Paridad numérica `|Δ| ≤ 1e-12` (absoluta o relativa) en todos los campos.
//! - Doble replay determinista con SHA-256 idéntico; divergencia entre semillas.
//! - Fronteras exactas (`ticks=0`, `photons=0`, captura idempotente, `r=r_s`, `b=b_crit`, `r>3M`).

use std::collections::HashSet;

use bh_physics::config::{B_CRIT, DEFAULT_SEED, M, PHOTON_SPHERE, RS};
use bh_physics::gravity::{
    propagate_ship, ship_ang_mom, ship_circular_l, ship_energy, trace_photon_ray, RayTraceOpts,
};
use bh_physics::rng::{derive_seed, rng_next, stream_state};
use bh_physics::ship::ShipSpawnOpts;
use bh_physics::sim::{create_sim, step_sim, FrameInput, SimOpts};
use bh_physics::state::{
    canonical_f64, canonical_hash, create_state, transition, Phase, PhaseCommand,
};
use bh_physics::vec::Vec3;
use serde_json::Value;

const TOL: f64 = 1e-12;
const ORBIT_R: f64 = 10.0;
const PHOTON_R0: f64 = 10.0;
const PACKET_SIZE: usize = 50;
const SHIP_DT: f64 = 1e-3;
const RAY_DT: f64 = 0.01;
const RAY_MAX_STEPS: usize = 400_000;
const THRUST_HOLD: usize = 30;
const THRUST_AMP: f64 = 0.005;

fn load_fixture() -> Value {
    let raw = include_str!("../../../tests/fixtures/oracle-v1.json");
    serde_json::from_str(raw).expect("oracle-v1.json debe ser JSON válido")
}

fn assert_close(got: f64, expected: f64, label: &str) {
    assert!(
        got.is_finite() && expected.is_finite(),
        "{label}: no finito got={got} expected={expected}"
    );
    let diff = (got - expected).abs();
    let scale = 1.0_f64.max(expected.abs());
    assert!(
        diff <= TOL * scale,
        "{label}: |Δ|={diff:.3e} > tol={:.3e} (got={got}, expected={expected})",
        TOL * scale
    );
}

#[derive(Debug, Clone)]
struct HarnessRay {
    b: f64,
    captured: bool,
    escaped: bool,
    min_r: f64,
    steps: usize,
}

#[derive(Debug, Clone)]
struct HarnessPayload {
    seed: u32,
    tick: u64,
    sim_time: f64,
    phase: Phase,
    ship: Vec<f64>,
    photons: Vec<HarnessRay>,
}

fn canonicalize_payload(p: &HarnessPayload) -> String {
    let mut photons_parts = Vec::with_capacity(p.photons.len());
    for (i, ray) in p.photons.iter().enumerate() {
        let b = canonical_f64(ray.b, &format!("$.photons[{i}].b")).unwrap();
        let min_r = canonical_f64(ray.min_r, &format!("$.photons[{i}].minR")).unwrap();
        photons_parts.push(format!(
            "{{\"b\":{b},\"captured\":{},\"escaped\":{},\"minR\":{min_r},\"steps\":{}}}",
            ray.captured, ray.escaped, ray.steps
        ));
    }
    let mut ship_parts = Vec::with_capacity(p.ship.len());
    for (i, &c) in p.ship.iter().enumerate() {
        ship_parts.push(canonical_f64(c, &format!("$.ship[{i}]")).unwrap());
    }
    let sim_time = canonical_f64(p.sim_time, "$.simTime").unwrap();
    format!(
        "{{\"phase\":\"{}\",\"photons\":[{}],\"seed\":{},\"ship\":[{}],\"simTime\":{sim_time},\"tick\":{}}}",
        p.phase.as_str(),
        photons_parts.join(","),
        p.seed,
        ship_parts.join(","),
        p.tick
    )
}

fn ship_on_circular_orbit() -> [f64; 6] {
    let l = ship_circular_l(ORBIT_R, M).unwrap();
    [ORBIT_R, 0.0, 0.0, 0.0, l / ORBIT_R, 0.0]
}

fn photon_b_values(seed: u32, count: usize) -> Vec<f64> {
    let mut s = stream_state(seed, "photons").unwrap();
    let mut bs = Vec::with_capacity(count);
    for _ in 0..count {
        let r = rng_next(s);
        s = r.state;
        bs.push(B_CRIT * (0.7 + 1.3 * r.value));
    }
    bs
}

fn ray_from_b(r0: f64, b: f64) -> (Vec3, Vec3) {
    let u0 = 1.0 / r0;
    let du = (1.0 / (b * b) - u0 * u0 + 2.0 * M * u0 * u0 * u0).sqrt();
    ([r0, 0.0, 0.0], [-b * du, b / r0, 0.0])
}

struct SeededThrust {
    s: u32,
    dir: Vec3,
    hold: usize,
}

impl SeededThrust {
    fn new(seed: u32) -> Self {
        Self {
            s: stream_state(seed, "thrust").unwrap(),
            dir: [1.0, 0.0, 0.0],
            hold: 0,
        }
    }

    fn next(&mut self) -> Vec3 {
        if self.hold == 0 {
            let mut v = [0.0; 3];
            for item in &mut v {
                let r = rng_next(self.s);
                self.s = r.state;
                *item = r.value * 2.0 - 1.0;
            }
            let n = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
            self.dir = if n == 0.0 {
                [1.0, 0.0, 0.0]
            } else {
                [v[0] / n, v[1] / n, v[2] / n]
            };
            self.hold = THRUST_HOLD;
        }
        self.hold -= 1;
        [
            self.dir[0] * THRUST_AMP,
            self.dir[1] * THRUST_AMP,
            self.dir[2] * THRUST_AMP,
        ]
    }
}

fn run_harness(
    seed: u32,
    ticks: u64,
    photons: usize,
    mut thrust: Option<&mut SeededThrust>,
) -> HarnessPayload {
    let mut state = transition(
        &create_state(seed, ship_on_circular_orbit()).unwrap(),
        PhaseCommand::Start,
    )
    .unwrap();
    let mut ship_vec: Vec<f64> = state.ship.to_vec();
    for _ in 0..ticks {
        let th = thrust.as_mut().map(|t| t.next());
        let out = propagate_ship(&ship_vec, SHIP_DT, th, M, Some(RS)).unwrap();
        ship_vec = out.state.to_vec();
        if out.captured {
            state = transition(&state, PhaseCommand::Capture).unwrap();
            break;
        }
        state.tick += 1;
        state.sim_time += SHIP_DT;
    }

    let opts = RayTraceOpts {
        dt: RAY_DT,
        max_steps: RAY_MAX_STEPS,
        ..RayTraceOpts::default()
    };
    let mut rays = Vec::with_capacity(photons);
    for b in photon_b_values(seed, photons) {
        let (pos, dir) = ray_from_b(PHOTON_R0, b);
        let t = trace_photon_ray(pos, dir, M, opts).unwrap();
        rays.push(HarnessRay {
            b,
            captured: t.captured,
            escaped: t.escaped,
            min_r: t.min_r,
            steps: t.steps,
        });
    }

    HarnessPayload {
        seed,
        tick: state.tick,
        sim_time: state.sim_time,
        phase: state.phase,
        ship: ship_vec,
        photons: rays,
    }
}

fn assert_payload_matches_fixture(got: &HarnessPayload, exp: &Value, ctx: &str) {
    assert_eq!(got.seed, exp["seed"].as_u64().unwrap() as u32, "{ctx}.seed");
    assert_eq!(got.tick, exp["tick"].as_u64().unwrap(), "{ctx}.tick");
    assert_close(got.sim_time, exp["simTime"].as_f64().unwrap(), &format!("{ctx}.simTime"));
    assert_eq!(got.phase.as_str(), exp["phase"].as_str().unwrap(), "{ctx}.phase");

    let exp_ship = exp["ship"].as_array().unwrap();
    assert_eq!(got.ship.len(), exp_ship.len(), "{ctx}.ship.len");
    for i in 0..exp_ship.len() {
        assert_close(
            got.ship[i],
            exp_ship[i].as_f64().unwrap(),
            &format!("{ctx}.ship[{i}]"),
        );
    }

    let exp_photons = exp["photons"].as_array().unwrap();
    assert_eq!(got.photons.len(), exp_photons.len(), "{ctx}.photons.len");
    for (i, (g, e)) in got.photons.iter().zip(exp_photons.iter()).enumerate() {
        assert_ne!(g.captured, g.escaped, "{ctx}.photons[{i}] xor");
        assert_eq!(g.captured, e["captured"].as_bool().unwrap(), "{ctx}.photons[{i}].captured");
        assert_eq!(g.escaped, e["escaped"].as_bool().unwrap(), "{ctx}.photons[{i}].escaped");
        assert_eq!(g.steps, e["steps"].as_u64().unwrap() as usize, "{ctx}.photons[{i}].steps");
        assert_close(g.b, e["b"].as_f64().unwrap(), &format!("{ctx}.photons[{i}].b"));
        assert_close(g.min_r, e["minR"].as_f64().unwrap(), &format!("{ctx}.photons[{i}].minR"));
    }
}

#[test]
// Hecho por Favián M. Ramírez E. - 201810309
fn oracle_all_12_cases_and_212_seeds_match_fixture() {
    let fixture = load_fixture();
    assert_eq!(fixture["oracleContract"]["caseCount"].as_u64().unwrap(), 12);
    assert_eq!(fixture["oracleContract"]["seededCases"].as_u64().unwrap(), 212);
    let cases = &fixture["cases"];

    // 1. replay-3600 (doble replay con SHA-256 idéntico + paridad)
    let r3600_a = run_harness(DEFAULT_SEED, 3600, PACKET_SIZE, None);
    let r3600_b = run_harness(DEFAULT_SEED, 3600, PACKET_SIZE, None);
    let c_a = canonicalize_payload(&r3600_a);
    let c_b = canonicalize_payload(&r3600_b);
    assert_eq!(c_a, c_b, "replay-3600 doble replay divergió");
    let h_a = canonical_hash(&c_a);
    assert_eq!(h_a, canonical_hash(&c_b));
    assert_payload_matches_fixture(&r3600_a, &cases["replay-3600"]["payload"], "replay-3600");

    // 2. divergence
    let seed_b = DEFAULT_SEED.wrapping_add(1);
    let div_b = run_harness(seed_b, 3600, PACKET_SIZE, None);
    let c_div_b = canonicalize_payload(&div_b);
    assert_ne!(c_a, c_div_b, "semillas distintas deben divergir");
    assert_payload_matches_fixture(&div_b, &cases["divergence"]["payloadB"], "divergence");

    // 3. invariants (conservación de L y E)
    let s0 = ship_on_circular_orbit();
    let l0 = ship_ang_mom([s0[0], s0[1], s0[2]], [s0[3], s0[4], s0[5]]).unwrap();
    let e0 = ship_energy([s0[0], s0[1], s0[2]], [s0[3], s0[4], s0[5]], l0, M).unwrap();
    let l1 = ship_ang_mom(
        [r3600_a.ship[0], r3600_a.ship[1], r3600_a.ship[2]],
        [r3600_a.ship[3], r3600_a.ship[4], r3600_a.ship[5]],
    )
    .unwrap();
    let e1 = ship_energy(
        [r3600_a.ship[0], r3600_a.ship[1], r3600_a.ship[2]],
        [r3600_a.ship[3], r3600_a.ship[4], r3600_a.ship[5]],
        l1,
        M,
    )
    .unwrap();
    assert!((l1 - l0).abs() / l0 <= 1e-10);
    assert!((e1 - e0).abs() / e0 <= 1e-10);
    let inv_cons = &cases["invariants"]["conservation"];
    assert_close(l0, inv_cons["L0"].as_f64().unwrap(), "invariants.L0");
    assert_close(l1, inv_cons["L1"].as_f64().unwrap(), "invariants.L1");
    assert_close(e0, inv_cons["E0"].as_f64().unwrap(), "invariants.E0");
    assert_close(e1, inv_cons["E1"].as_f64().unwrap(), "invariants.E1");

    // 4. boundary-ticks0
    let bt0 = run_harness(DEFAULT_SEED, 0, PACKET_SIZE, None);
    assert_eq!(bt0.tick, 0);
    assert_eq!(bt0.sim_time, 0.0);
    assert_eq!(bt0.ship.as_slice(), &s0);
    assert_payload_matches_fixture(&bt0, &cases["boundary-ticks0"]["payload"], "boundary-ticks0");

    // 5. boundary-empty-packet
    let bep = run_harness(DEFAULT_SEED, 100, 0, None);
    assert!(bep.photons.is_empty());
    assert!(canonicalize_payload(&bep).contains("\"photons\":[]"));
    assert_payload_matches_fixture(
        &bep,
        &cases["boundary-empty-packet"]["payload"],
        "boundary-empty-packet",
    );

    // 6. sweep-geodesics-100 (100 semillas)
    let geo_entries = cases["sweep-geodesics-100"]["entries"].as_array().unwrap();
    assert_eq!(geo_entries.len(), 100);
    let mut seen_geo = HashSet::new();
    for (i, entry) in geo_entries.iter().enumerate() {
        let label = format!("sweep-geo-{i}");
        let seed = derive_seed(DEFAULT_SEED, &label).unwrap();
        assert!(seen_geo.insert(seed));
        assert_eq!(seed, entry["seed"].as_u64().unwrap() as u32);
        let p = run_harness(seed, 360, 2, None);
        assert_payload_matches_fixture(&p, &entry["payload"], &label);
    }

    // 7. sweep-input-flights-100 (100 semillas)
    let inp_entries = cases["sweep-input-flights-100"]["entries"].as_array().unwrap();
    assert_eq!(inp_entries.len(), 100);
    let mut seen_inp = HashSet::new();
    for (i, entry) in inp_entries.iter().enumerate() {
        let label = format!("sweep-input-{i}");
        let seed = derive_seed(DEFAULT_SEED, &label).unwrap();
        assert!(seen_inp.insert(seed));
        assert_eq!(seed, entry["seed"].as_u64().unwrap() as u32);
        let mut th = SeededThrust::new(seed);
        let p = run_harness(seed, 720, 0, Some(&mut th));
        assert_payload_matches_fixture(&p, &entry["payload"], &label);
    }

    // 8. sweep-replay-subset (8 geo + 4 input = 12 semillas, doble replay SHA-256)
    for i in 0..8 {
        let seed = derive_seed(DEFAULT_SEED, &format!("sweep-geo-{i}")).unwrap();
        let h1 = canonical_hash(&canonicalize_payload(&run_harness(seed, 360, 2, None)));
        let h2 = canonical_hash(&canonicalize_payload(&run_harness(seed, 360, 2, None)));
        assert_eq!(h1, h2);
    }
    for i in 0..4 {
        let seed = derive_seed(DEFAULT_SEED, &format!("sweep-input-{i}")).unwrap();
        let mut t1 = SeededThrust::new(seed);
        let mut t2 = SeededThrust::new(seed);
        let h1 = canonical_hash(&canonicalize_payload(&run_harness(seed, 720, 0, Some(&mut t1))));
        let h2 = canonical_hash(&canonicalize_payload(&run_harness(seed, 720, 0, Some(&mut t2))));
        assert_eq!(h1, h2);
    }

    // 9. capture-idempotency
    let cap_fix = &cases["capture-idempotency"];
    let mut sim = create_sim(
        DEFAULT_SEED,
        SimOpts {
            spawn: ShipSpawnOpts {
                r: 20.0,
                at_rest: true,
                ..ShipSpawnOpts::default()
            },
            ..SimOpts::default()
        },
    )
    .unwrap();
    sim = step_sim(
        &sim,
        &FrameInput {
            phase_command: Some(PhaseCommand::Start),
            ..FrameInput::default()
        },
    )
    .unwrap();
    let mut consumed = 0usize;
    let mut ticks = 0usize;
    let idle = FrameInput::default();
    while sim.state.phase != Phase::Captured && ticks < 200_000 {
        sim = step_sim(&sim, &idle).unwrap();
        consumed += sim.events.iter().filter(|&&e| e == "ship_consumed").count();
        ticks += 1;
    }
    assert_eq!(sim.state.phase, Phase::Captured);
    assert_eq!(consumed, 1);
    assert_eq!(ticks as u64, cap_fix["ticks"].as_u64().unwrap());
    let cap_tick = sim.state.capture_tick.unwrap();
    assert_eq!(cap_tick, cap_fix["captureTick"].as_u64().unwrap());
    let frozen_state = sim.state.clone();
    for _ in 0..50 {
        sim = step_sim(&sim, &idle).unwrap();
        assert_eq!(sim.state, frozen_state);
        assert!(sim.events.is_empty());
    }
    let exp_final = &cap_fix["finalState"]["payload"];
    assert_eq!(sim.state.tick, exp_final["tick"].as_u64().unwrap());
    assert_close(sim.state.sim_time, exp_final["simTime"].as_f64().unwrap(), "capture.simTime");
    for i in 0..6 {
        assert_close(
            sim.state.ship[i],
            exp_final["ship"][i].as_f64().unwrap(),
            &format!("capture.ship[{i}]"),
        );
    }

    // 10. corner-horizon
    let ch = &cases["corner-horizon"];
    let at_h = propagate_ship(&[RS, 0.0, 0.0, 0.0, 0.0, 0.0], SHIP_DT, None, M, Some(RS)).unwrap();
    assert!(at_h.captured);
    for i in 0..7 {
        assert_close(
            at_h.state[i],
            ch["atHorizon"]["state"][i].as_f64().unwrap(),
            &format!("corner-horizon.atHorizon[{i}]"),
        );
    }
    let near0 =
        propagate_ship(&[RS + 1e-6, 0.0, 0.0, 0.0, 0.0, 0.0], SHIP_DT, None, M, Some(RS)).unwrap();
    assert!(!near0.captured);
    let mut s = near0.state;
    let mut extra_steps = 0u64;
    let mut cap = false;
    while extra_steps < 10_000 && !cap {
        let o = propagate_ship(&s, SHIP_DT, None, M, Some(RS)).unwrap();
        s = o.state;
        cap = o.captured;
        extra_steps += 1;
    }
    assert!(cap);
    assert_eq!(
        extra_steps,
        ch["nearHorizon"]["extraStepsToCapture"].as_u64().unwrap()
    );
    for i in 0..7 {
        assert_close(
            s[i],
            ch["nearHorizon"]["finalState"][i].as_f64().unwrap(),
            &format!("corner-horizon.nearFinal[{i}]"),
        );
    }

    // 11. corner-bcrit
    let bcrit_arr = cases["corner-bcrit"].as_array().unwrap();
    assert_eq!(bcrit_arr.len(), 3);
    let opts = RayTraceOpts {
        dt: RAY_DT,
        max_steps: RAY_MAX_STEPS,
        ..RayTraceOpts::default()
    };
    for entry in bcrit_arr {
        let b = entry["b"].as_f64().unwrap();
        let (pos, dir) = ray_from_b(PHOTON_R0, b);
        let out = trace_photon_ray(pos, dir, M, opts).unwrap();
        let exp = &entry["output"];
        assert_eq!(out.captured, exp["captured"].as_bool().unwrap());
        assert_eq!(out.escaped, exp["escaped"].as_bool().unwrap());
        assert_eq!(out.steps, exp["steps"].as_u64().unwrap() as usize);
        assert_close(out.min_r, exp["minR"].as_f64().unwrap(), "corner-bcrit.minR");
    }

    // 12. corner-photon-sphere-domain
    assert!(ship_circular_l(PHOTON_SPHERE, M).is_err());
    assert!(ship_circular_l(PHOTON_SPHERE - 1e-9, M).is_err());
    let valid_l = ship_circular_l(PHOTON_SPHERE + 1e-6, M).unwrap();
    assert_close(
        valid_l,
        cases["corner-photon-sphere-domain"]["validL"].as_f64().unwrap(),
        "corner-photon-sphere-domain.validL",
    );
}
