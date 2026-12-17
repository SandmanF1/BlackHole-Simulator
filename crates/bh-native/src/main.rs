//! Binario nativo (`winit` + `egui-wgpu` + CLI `--probe`/`--render`).

use std::path::PathBuf;
use std::process::ExitCode;

use bh_frontend_core::FrontendConfig;
use bh_native::probe::{analytical_shadow_edge, assert_probe_contract, run_probe_suite};
use bh_physics::MetricHeader;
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

    /// Ancho del render headless en píxeles.
    #[arg(long, default_value_t = 780)]
    width: u32,

    /// Alto del render headless en píxeles.
    #[arg(long, default_value_t = 580)]
    height: u32,

    /// Fuerza el adaptador fallback de software (útil en CI sin GPU).
    #[arg(long)]
    software: bool,

    /// Ruta de salida para exportar el frame baseline como PNG.
    #[arg(long)]
    out: Option<PathBuf>,
}

fn main() -> ExitCode {
    let cli = Cli::parse();

    // Asegura el enlace de winit, egui y egui-wgpu en el binario nativo (app interactiva en R3.2).
    let _egui_ctx = egui::Context::default();
    let _winit_attr = winit::window::Window::default_attributes();
    let _egui_wgpu_type = core::any::type_name::<egui_wgpu::Renderer>();
    let _cfg = FrontendConfig::default();
    let _metric = MetricHeader::default();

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
    } else {
        println!(
            "bh-native: usa --probe [--width 780 --height 580 --out frame.png] (ventana interactiva llega en R3.2)"
        );
        ExitCode::SUCCESS
    }
}
