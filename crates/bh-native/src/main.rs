//! Binario nativo (`winit` + `egui-wgpu` + CLI `--probe`/`--render`).
//!
//! La sonda headless llega en R2 y la app interactiva completa en R3.

use bh_frontend_core::FrontendConfig;
use bh_physics::MetricHeader;
use bh_render::shader_sources;
use clap::Parser;

#[derive(Debug, Parser)]
#[command(name = "bh-native", about = "Simulador relativista de agujero negro (Rust/wgpu)")]
struct Cli {
    /// Imprime diagnóstico del andamiaje R0 y sale sin abrir ventana.
    #[arg(long)]
    probe: bool,
}

fn main() {
    let cli = Cli::parse();
    let cfg = FrontendConfig::default();
    let metric = MetricHeader::default();
    let shaders = shader_sources();

    // Asegura el enlace de winit, egui, egui-wgpu y wgpu en el árbol del binario desde R0.
    let _egui_ctx = egui::Context::default();
    let _wgpu_backends = wgpu::Backends::all();
    let _winit_attr = winit::window::Window::default_attributes();
    let _egui_wgpu_type = core::any::type_name::<egui_wgpu::Renderer>();

    if cli.probe {
        println!(
            "bh-native R0 scaffold ok: mass={} spin={} shaders={}",
            metric.mass,
            cfg.spin,
            shaders.len()
        );
    } else {
        println!(
            "bh-native R0 scaffold: usa --probe (pipeline GPU llega en R2, ventana interactiva en R3)"
        );
    }
}
