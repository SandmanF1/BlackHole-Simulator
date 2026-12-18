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

//! Binario nativo (`winit` + `egui-wgpu` + CLI `--probe`/`--bench`).

use std::path::PathBuf;
use std::process::ExitCode;

use bh_native::app::run_interactive;
use bh_native::probe::{
    analytical_shadow_edge, assert_probe_contract, run_benchmark_mode, run_probe_suite,
};
use clap::Parser;

#[derive(Debug, Parser)]
#[command(
    name = "bh-native",
    about = "Simulador relativista de agujero negro (Rust/wgpu)"
)]
struct Cli {
    /// Ejecuta la sonda headless de paridad visual (baseline, disco, spin Kerr).
    #[arg(long)]
    probe: bool,

    /// Ejecuta un benchmark headless de N frames del pipeline HDR completo.
    #[arg(long)]
    bench: bool,

    /// Número de frames para `--bench`.
    #[arg(long, default_value_t = 120)]
    frames: u32,

    /// Modo para `--bench`: `analytic` (0), `grmhd` (1) o `fluid2d` (2).
    #[arg(long, default_value = "analytic")]
    bench_mode: String,

    /// Ancho del render headless en píxeles.
    #[arg(long, default_value_t = 780)]
    width: u32,

    /// Alto del render headless en píxeles.
    #[arg(long, default_value_t = 580)]
    height: u32,

    /// Fuerza el adaptador fallback de software (útil en CI sin GPU).
    #[arg(long)]
    software: bool,

    /// Ruta de salida para exportar el frame baseline como PNG (con `--probe`).
    #[arg(long)]
    out: Option<PathBuf>,
}

// Hecho por Favián M. Ramírez E. - 201810309
fn main() -> ExitCode {
    let cli = Cli::parse();

    if cli.probe {
        match run_probe_suite(cli.width, cli.height, cli.software, cli.out.as_deref()) {
            Ok(report) => {
                println!(
                    "bh-native --probe [{} / {}] {}x{}:",
                    report.adapter_name, report.backend, cli.width, cli.height
                );
                println!(
                    "  baseline: frac={:.4} center=({:.4},{:.4}) edge=[{},{}] bg_max={:.4}",
                    report.baseline.black_frac,
                    report.baseline.black_cx,
                    report.baseline.black_cy,
                    report.baseline.shadow_left,
                    report.baseline.shadow_right,
                    report.baseline.bg_max
                );
                println!(
                    "  disk:     frac={:.4} contrast={:.4}",
                    report.disk.disk_frac, report.disk.disk_contrast
                );
                println!(
                    "  spin 999: frac={:.4} disk={:.4} cy={:.4} L={} R={} ratio={:.2}",
                    report.spin.black_frac,
                    report.spin.disk_frac,
                    report.spin.black_cy,
                    report.spin_l,
                    report.spin_r,
                    report.spin_ratio
                );
                if let Some(ref p) = cli.out {
                    println!("  png:      {}", p.display());
                }
                let (exp_l, exp_r) = analytical_shadow_edge(cli.width, cli.height);
                println!("  analytic: edge=[{:.1},{:.1}]", exp_l, exp_r);
                if let Err(err) = assert_probe_contract(&report) {
                    eprintln!("FAIL probe contract {}x{}: {err}", cli.width, cli.height);
                    return ExitCode::FAILURE;
                }
                println!("  gate {}x{}: OK", cli.width, cli.height);
                ExitCode::SUCCESS
            }
            Err(err) => {
                eprintln!("bh-native --probe error: {err}");
                ExitCode::FAILURE
            }
        }
    } else if cli.bench {
        let mode = match cli.bench_mode.as_str() {
            "grmhd" | "1" => 1,
            "fluid2d" | "2" => 2,
            "jet" | "3" => 3,
            "jet-high" | "4" => 4,
            "textured" | "5" => 5,
            _ => 0,
        };
        match run_benchmark_mode(cli.width, cli.height, cli.frames, mode, cli.software) {
            Ok(b) => {
                println!(
                    "bh-native --bench({}) [{} / {}] {}x{} ({} frames): {:.2} ms total | {:.3} ms/frame | {:.1} FPS",
                    cli.bench_mode, b.adapter_name, b.backend, b.width, b.height, b.frames, b.total_ms, b.avg_ms, b.fps
                );
                ExitCode::SUCCESS
            }
            Err(err) => {
                eprintln!("bh-native --bench error: {err}");
                ExitCode::FAILURE
            }
        }
    } else if let Err(err) = run_interactive() {
        eprintln!("bh-native interactive error: {err}");
        ExitCode::FAILURE
    } else {
        ExitCode::SUCCESS
    }
}
