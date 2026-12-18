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

//! Solver hidrodinámico compresible 2D en GPU vía Compute Shaders WGSL (`LiveFluid2D`, R7.7).
//!
//! 100% agnóstico a plataforma (`wasm32`-safe): usa texturas `Rgba16Float` (`256×256`)
//! con ping-pong par (`A → B → A`) para mantener `tex_a` siempre actualizada sin recrear
//! bind groups de la pasada `scene`.

use bh_grmhd::f32_to_f16_bits;
use bytemuck::{bytes_of, cast_slice, Pod, Zeroable};

use crate::shaders::FLUID2D_STEP_WGSL;

/// Resolución de la malla polar `(N_r, N_φ)` del solver 2D.
// Hecho por Favián M. Ramírez E. - 201810309
pub const FLUID2D_DIM: u32 = 256;

/// Radio interior y exterior de la malla polar logarítmica (`r_g`).
pub const FLUID2D_R_MIN: f32 = 3.0;
pub const FLUID2D_R_MAX: f32 = 28.0;

/// Paso máximo por sub-paso CFL (`M`) y tope duro de sub-pasos por frame (anti-TDR Vulkan).
pub const FLUID2D_DT_SUB: f32 = 0.035;
pub const FLUID2D_MAX_SUBSTEPS: u32 = 64;

/// Uniforms del Compute Shader `assets/shaders/fluid2d_step.wgsl` (64 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct FluidUniforms {
    pub dims: [u32; 2],
    pub r_min: f32,
    pub r_max: f32,
    pub dt: f32,
    pub spin: f32,
    pub alpha_visc: f32,
    pub mdot: f32,
    /// `[active > 0.5, r_inj, phi_inj, amp]`
    pub inject_params: [f32; 4],
    /// `[sim_time_m, clumpy_inflow > 0.5, 0.0, 0.0]`
    pub extra_params: [f32; 4],
}

/// Solver hidrodinámico 2D ping-pong sobre `wgpu::ComputePipeline`.
pub struct Fluid2DSolver {
    pipeline: wgpu::ComputePipeline,
    uniform_buf: wgpu::Buffer,
    tex_a: wgpu::Texture,
    view_a: wgpu::TextureView,
    _tex_b: wgpu::Texture,
    bg_a_to_b: wgpu::BindGroup,
    bg_b_to_a: wgpu::BindGroup,
    sampler: wgpu::Sampler,
}

impl Fluid2DSolver {
    pub fn new(device: &wgpu::Device, queue: &wgpu::Queue) -> Self {
        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("bh-fluid2d-step"),
            source: wgpu::ShaderSource::Wgsl(FLUID2D_STEP_WGSL.into()),
        });
        let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some("bh-fluid2d-pipeline"),
            layout: None,
            module: &module,
            entry_point: Some("main"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            cache: None,
        });

        let uniform_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("bh-fluid2d-u"),
            size: core::mem::size_of::<FluidUniforms>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let make_tex = |label: &str| {
            let tex = device.create_texture(&wgpu::TextureDescriptor {
                label: Some(label),
                size: wgpu::Extent3d {
                    width: FLUID2D_DIM,
                    height: FLUID2D_DIM,
                    depth_or_array_layers: 1,
                },
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: wgpu::TextureFormat::Rgba16Float,
                usage: wgpu::TextureUsages::TEXTURE_BINDING
                    | wgpu::TextureUsages::STORAGE_BINDING
                    | wgpu::TextureUsages::COPY_DST
                    | wgpu::TextureUsages::COPY_SRC,
                view_formats: &[],
            });
            let view = tex.create_view(&wgpu::TextureViewDescriptor::default());
            (tex, view)
        };

        let (tex_a, view_a) = make_tex("bh-fluid2d-a");
        let (tex_b, view_b) = make_tex("bh-fluid2d-b");

        let bgl = pipeline.get_bind_group_layout(0);
        let bg_a_to_b = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-fluid2d-ab"),
            layout: &bgl,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: uniform_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&view_a),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::TextureView(&view_b),
                },
            ],
        });
        let bg_b_to_a = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-fluid2d-ba"),
            layout: &bgl,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: uniform_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&view_b),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::TextureView(&view_a),
                },
            ],
        });

        let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("bh-fluid2d-sampler"),
            address_mode_u: wgpu::AddressMode::ClampToEdge,
            address_mode_v: wgpu::AddressMode::Repeat,
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            mipmap_filter: wgpu::MipmapFilterMode::Nearest,
            ..wgpu::SamplerDescriptor::default()
        });

        let solver = Self {
            pipeline,
            uniform_buf,
            tex_a,
            view_a,
            _tex_b: tex_b,
            bg_a_to_b,
            bg_b_to_a,
            sampler,
        };
        solver.reset(queue);
        solver
    }

    /// Inicializa el disco 2D con perfil físico de acreción + perturbaciones no axisimétricas
    /// sobre el rango radial por defecto `[FLUID2D_R_MIN, FLUID2D_R_MAX]`.
    pub fn reset(&self, queue: &wgpu::Queue) {
        self.reset_with_range(queue, FLUID2D_R_MIN, FLUID2D_R_MAX, false);
    }

    /// Inicializa el fluido como un **remanente nebular de Supernova (fallback)** sobre `[FLUID2D_R_MIN, FLUID2D_R_MAX]`.
    pub fn reset_supernova(&self, queue: &wgpu::Queue) {
        self.reset_with_range(queue, FLUID2D_R_MIN, FLUID2D_R_MAX, true);
    }

    /// Inicializa la malla polar del solver 2D sobre un rango radial dinámico `[r_min, r_max]`
    /// (p. ej. `r_min = 1.05 * r_+(a*)` para resolver la *plunging region* hasta el horizonte).
    pub fn reset_with_range(&self, queue: &wgpu::Queue, r_min_in: f32, r_max_in: f32, supernova: bool) {
        let r_min = r_min_in.clamp(1.05, 10.0);
        let r_max = r_max_in.max(r_min + 4.0).clamp(8.0, 60.0);
        if supernova {
            self.upload_supernova_state(queue, r_min, r_max);
            return;
        }
        let n = FLUID2D_DIM as usize;
        let mut data = vec![[0u16; 4]; n * n];
        let ln_span = (r_max / r_min).ln();
        for ip in 0..n {
            let phi = (ip as f32 + 0.5) / n as f32 * core::f32::consts::TAU;
            for ir in 0..n {
                let u = (ir as f32 + 0.5) / n as f32;
                let r = r_min * (u * ln_span).exp();
                let ln_r = r.ln();
                let inner_taper = ((r - r_min * 1.04) / (r_min * 0.45)).clamp(0.0, 1.0);
                let outer_taper = ((r_max - r) / (r_max * 0.14)).clamp(0.0, 1.0);
                let base_sig = 1.35 * inner_taper * outer_taper * (r_min.max(2.0) / r).powf(0.45);
                // Modos espirales m=1,2,3,5 + paquetes localizados de densidad/presión
                let modes = 1.0
                    + 0.34 * (phi - 2.4 * ln_r).sin()
                    + 0.42 * (2.0 * phi - 5.2 * ln_r + 0.6).cos()
                    + 0.28 * (3.0 * phi - 8.0 * ln_r - 1.1).sin()
                    + 0.18 * (5.0 * phi - 12.5 * ln_r + 2.0).cos();
                let clump1 = (-((r - 8.5) / 1.6).powi(2) - ((phi - 1.1).sin() * 3.2).powi(2)).exp();
                let clump2 = (-((r - 14.0) / 2.2).powi(2) - ((phi - 3.9).sin() * 2.8).powi(2)).exp();
                let sig = (base_sig * modes.max(0.18) + 1.1 * clump1 + 0.85 * clump2).clamp(0.0005, 6.0);

                // Perfil térmico con pico físico cerca del ISCO (T_n ~ 1.45 -> ~11000-14000 K)
                let r_ratio = (r_min.max(1.5) / r).min(1.0);
                let nt_shape = (r_ratio.powi(3) * (1.0 - (r_ratio * 0.90).min(0.99).sqrt())).max(0.0);
                let t_base = (0.28 + 1.45 * (nt_shape / 0.056).powf(0.25)).clamp(0.22, 1.85);
                let temp = (t_base * (0.88 + 0.26 * modes.clamp(0.2, 1.8)) + 0.45 * clump1).clamp(0.12, 3.2);
                let vr = (-0.020 * r_ratio - 0.025 * clump1).clamp(-0.35, 0.35);
                let dvp = (0.022 * (2.0 * phi - 5.2 * ln_r).sin()).clamp(-0.25, 0.25);

                data[ip * n + ir] = [
                    f32_to_f16_bits(sig),
                    f32_to_f16_bits(temp),
                    f32_to_f16_bits(vr),
                    f32_to_f16_bits(dvp),
                ];
            }
        }
        self.upload_state(queue, &data);
    }

    fn upload_supernova_state(&self, queue: &wgpu::Queue, r_min: f32, r_max: f32) {
        let n = FLUID2D_DIM as usize;
        let mut data = vec![[0u16; 4]; n * n];
        let ln_span = (r_max / r_min).ln();

        // Ruido de valor 2D determinista en coordenadas cartesianas (sin artefactos circulares)
        let hash2 = |ix: i32, iy: i32| -> f32 {
            let h = (ix as f32 * 127.1 + iy as f32 * 311.7).sin() * 43_758.547;
            h - h.floor()
        };
        let vnoise = |x: f32, y: f32| -> f32 {
            let ix = x.floor() as i32;
            let iy = y.floor() as i32;
            let fx = x - ix as f32;
            let fy = y - iy as f32;
            let ux = fx * fx * (3.0 - 2.0 * fx);
            let uy = fy * fy * (3.0 - 2.0 * fy);
            let a = hash2(ix, iy);
            let b = hash2(ix + 1, iy);
            let c = hash2(ix, iy + 1);
            let d = hash2(ix + 1, iy + 1);
            let ab = a + (b - a) * ux;
            let cd = c + (d - c) * ux;
            ab + (cd - ab) * uy
        };
        let fbm = |mut x: f32, mut y: f32| -> f32 {
            let mut sum = 0.0_f32;
            let mut amp = 0.5_f32;
            let mut norm = 0.0_f32;
            for _ in 0..4 {
                sum += amp * vnoise(x, y);
                norm += amp;
                let nx = x * 1.95 - y * 0.55 + 13.7;
                let ny = x * 0.55 + y * 1.95 - 9.3;
                x = nx;
                y = ny;
                amp *= 0.5;
            }
            sum / norm
        };

        // 6 nubes/pilares de eyección asimétricos (remanente tipo Cangrejo / Cas A)
        let lobes: [(f32, f32, f32, f32, f32); 6] = [
            (13.5, 0.45, 3.8, 2.4, 1.85),
            (16.8, 1.75, 4.6, 3.1, 1.60),
            (12.2, 2.95, 3.2, 2.0, 2.05),
            (19.5, 4.10, 5.2, 3.6, 1.45),
            (15.0, 5.25, 4.1, 2.6, 1.75),
            (21.8, 0.95, 5.8, 4.2, 1.25),
        ];

        for ip in 0..n {
            let phi = (ip as f32 + 0.5) / n as f32 * core::f32::consts::TAU;
            let (sp, cp) = phi.sin_cos();
            // Radio de la cavidad central barrida por la explosión (asimétrica por kick de supernova)
            let r_cav = 9.8
                + 2.3 * (phi - 0.7).cos()
                + 1.3 * (2.0 * phi + 1.2).sin()
                + 0.7 * (3.0 * phi - 0.4).cos();

            for ir in 0..n {
                let u = (ir as f32 + 0.5) / n as f32;
                let r = r_min * (u * ln_span).exp();
                let x = r * cp;
                let y = r * sp;

                // Envolvente de cavidad central vacía + borde exterior suave
                let cav_env = ((r - r_cav) / 2.6).clamp(0.0, 1.0);
                let cav_smooth = cav_env * cav_env * (3.0 - 2.0 * cav_env);
                let outer_env = ((r_max - r) / (r_max * 0.13)).clamp(0.0, 1.0);

                // Filamentos turbulentos de nebulosa (ridge noise + fbm en plano cartesiano)
                let wx = fbm(x * 0.14 + 4.1, y * 0.14 - 2.7) - 0.5;
                let wy = fbm(x * 0.14 - 7.3, y * 0.14 + 5.9) - 0.5;
                let n_cloud = fbm((x + 5.5 * wx) * 0.18, (y + 5.5 * wy) * 0.18);
                let n_ridge = 1.0 - (2.0 * fbm((x + 3.0 * wx) * 0.32 + 11.0, (y + 3.0 * wy) * 0.32) - 1.0).abs();
                let filaments = (n_cloud * 0.7 + n_ridge * n_ridge * 0.9 - 0.52).max(0.0) * 2.4;

                // Lóbulos de eyección con huecos entre ellos
                let mut lobe_sum = 0.0_f32;
                for &(rl, pl, sr, st, amp) in &lobes {
                    let lx = rl * pl.cos();
                    let ly = rl * pl.sin();
                    let dx = x - lx;
                    let dy = y - ly;
                    // Proyección radial/tangencial para estirar dedos de Rayleigh–Taylor
                    let dr_l = dx * pl.cos() + dy * pl.sin();
                    let dt_l = -dx * pl.sin() + dy * pl.cos();
                    let d2 = (dr_l / sr).powi(2) + (dt_l / st).powi(2);
                    lobe_sum += amp * (-d2).exp();
                }

                let raw_sig = cav_smooth * outer_env * (filaments * (0.45 + 0.85 * lobe_sum) + 0.35 * lobe_sum);
                let sig = raw_sig.clamp(0.0005, 5.5);

                // Temperatura nebular inicial: polvo frío-templado (0.18..0.55) + borde interno chocado (~0.78)
                let shock_rim = (-((r - (r_cav + 1.4)) / 1.8).powi(2)).exp();
                let temp = if sig > 0.01 {
                    (0.20 + 0.32 * n_ridge + 0.45 * shock_rim * cav_smooth + 0.12 * lobe_sum.min(1.5))
                        .clamp(0.14, 1.35)
                } else {
                    0.16
                };

                // Cinemática de fallback: caída radial hacia el agujero negro en capas internas,
                // frenado/estancamiento en la cáscara externa; momento angular sub-kepleriano irregular.
                let fallback_vr = if r < 20.5 {
                    -0.045 - 0.065 * ((20.5 - r) / 12.0).clamp(0.0, 1.0) - 0.025 * n_ridge
                } else {
                    -0.015 + 0.030 * ((r - 20.5) / 7.5).clamp(0.0, 1.0)
                };
                let vr = (fallback_vr * (0.35 + 0.65 * cav_smooth)).clamp(-0.32, 0.18);

                // Momento angular sub-kepleriano (v_phi ~ 55–85% v_Kep) + turbulencia azimutal
                // para que las corrientes caigan, se crucen y circularicen formando el disco.
                let v_kep = (r / (r * r.sqrt())).clamp(0.05, 0.72);
                let sub_kep_frac = -0.32 + 0.22 * (n_cloud - 0.5) + 0.10 * (phi * 2.0 + 0.5).sin();
                let dvp = (v_kep * sub_kep_frac).clamp(-0.26, 0.12);

                data[ip * n + ir] = [
                    f32_to_f16_bits(sig),
                    f32_to_f16_bits(temp),
                    f32_to_f16_bits(vr),
                    f32_to_f16_bits(dvp),
                ];
            }
        }
        self.upload_state(queue, &data);
    }

    fn upload_state(&self, queue: &wgpu::Queue, data: &[[u16; 4]]) {
        queue.write_texture(
            wgpu::TexelCopyTextureInfo {
                texture: &self.tex_a,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            cast_slice(data),
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(FLUID2D_DIM * 8),
                rows_per_image: Some(FLUID2D_DIM),
            },
            wgpu::Extent3d {
                width: FLUID2D_DIM,
                height: FLUID2D_DIM,
                depth_or_array_layers: 1,
            },
        );
    }

    /// Ejecuta un número par de sub-pasos CFL (`2..=64`) sobre el rango por defecto `[FLUID2D_R_MIN, FLUID2D_R_MAX]`.
    #[allow(clippy::too_many_arguments)]
    pub fn step(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        dt_geom: f32,
        sim_time_m: f32,
        spin: f32,
        alpha_visc: f32,
        mdot: f32,
        clumpy_inflow: bool,
        inject: Option<[f32; 3]>,
    ) {
        self.step_with_range(
            device,
            queue,
            FLUID2D_R_MIN,
            FLUID2D_R_MAX,
            dt_geom,
            sim_time_m,
            spin,
            alpha_visc,
            mdot,
            clumpy_inflow,
            inject,
        );
    }

    /// Ejecuta un número par de sub-pasos CFL (`2..=64`) sobre un rango radial dinámico `[r_min, r_max]`
    /// (p. ej. `r_min = 1.05 * r_+(a*)`, `r_max = disk_out`) sin disparar TDR en Vulkan.
    #[allow(clippy::too_many_arguments)]
    pub fn step_with_range(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        r_min_in: f32,
        r_max_in: f32,
        dt_geom: f32,
        sim_time_m: f32,
        spin: f32,
        alpha_visc: f32,
        mdot: f32,
        clumpy_inflow: bool,
        inject: Option<[f32; 3]>,
    ) {
        let r_min = r_min_in.clamp(1.05, 10.0);
        let r_max = r_max_in.max(r_min + 4.0).clamp(8.0, 60.0);
        let mut n_sub = if dt_geom <= 1e-6 && inject.is_none() {
            return;
        } else {
            ((dt_geom.max(FLUID2D_DT_SUB) / FLUID2D_DT_SUB).ceil() as u32)
                .clamp(2, FLUID2D_MAX_SUBSTEPS)
        };
        if n_sub % 2 == 1 {
            n_sub = (n_sub + 1).min(FLUID2D_MAX_SUBSTEPS);
        }
        let dt_step = (dt_geom / n_sub as f32).clamp(1e-4, FLUID2D_DT_SUB);
        let wg = FLUID2D_DIM.div_ceil(8);

        for s in 0..n_sub {
            let inj = if s == 0 {
                if let Some([r_inj, phi_inj, amp]) = inject {
                    [1.0, r_inj, phi_inj, amp]
                } else {
                    [0.0; 4]
                }
            } else {
                [0.0; 4]
            };
            let u = FluidUniforms {
                dims: [FLUID2D_DIM, FLUID2D_DIM],
                r_min,
                r_max,
                dt: dt_step,
                spin,
                alpha_visc: alpha_visc.clamp(0.001, 0.35),
                mdot: mdot.clamp(0.0, 2.5),
                inject_params: inj,
                extra_params: [
                    sim_time_m + s as f32 * dt_step,
                    if clumpy_inflow { 1.0 } else { 0.0 },
                    0.0,
                    0.0,
                ],
            };
            queue.write_buffer(&self.uniform_buf, 0, bytes_of(&u));
            let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("bh-fluid2d-enc"),
            });
            {
                let mut cpass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                    label: Some("bh-fluid2d-pass"),
                    timestamp_writes: None,
                });
                cpass.set_pipeline(&self.pipeline);
                cpass.set_bind_group(0, if s % 2 == 0 { &self.bg_a_to_b } else { &self.bg_b_to_a }, &[]);
                cpass.dispatch_workgroups(wg, wg, 1);
            }
            queue.submit(Some(enc.finish()));
        }
    }

    pub fn view(&self) -> &wgpu::TextureView {
        &self.view_a
    }

    pub fn sampler(&self) -> &wgpu::Sampler {
        &self.sampler
    }

    pub fn texture(&self) -> &wgpu::Texture {
        &self.tex_a
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::mem::{offset_of, size_of};

    #[test]
    fn fluid_uniforms_layout_matches_wgsl() {
        assert_eq!(size_of::<FluidUniforms>(), 64);
        assert_eq!(offset_of!(FluidUniforms, dims), 0);
        assert_eq!(offset_of!(FluidUniforms, r_min), 8);
        assert_eq!(offset_of!(FluidUniforms, r_max), 12);
        assert_eq!(offset_of!(FluidUniforms, dt), 16);
        assert_eq!(offset_of!(FluidUniforms, spin), 20);
        assert_eq!(offset_of!(FluidUniforms, alpha_visc), 24);
        assert_eq!(offset_of!(FluidUniforms, mdot), 28);
        assert_eq!(offset_of!(FluidUniforms, inject_params), 32);
        assert_eq!(offset_of!(FluidUniforms, extra_params), 48);
    }
}
