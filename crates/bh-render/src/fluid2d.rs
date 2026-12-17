//! Solver hidrodinámico compresible 2D en GPU vía Compute Shaders WGSL (`LiveFluid2D`, R7.7).
//!
//! 100% agnóstico a plataforma (`wasm32`-safe): usa texturas `Rgba16Float` (`256×256`)
//! con ping-pong par (`A → B → A`) para mantener `tex_a` siempre actualizada sin recrear
//! bind groups de la pasada `scene`.

use bh_grmhd::f32_to_f16_bits;
use bytemuck::{bytes_of, cast_slice, Pod, Zeroable};

use crate::shaders::FLUID2D_STEP_WGSL;

/// Resolución de la malla polar `(N_r, N_φ)` del solver 2D.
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
    /// (modos `m = 1, 2, 3, 5` y grumos de densidad/presión) para disparar brazos espirales nítidos.
    pub fn reset(&self, queue: &wgpu::Queue) {
        let n = FLUID2D_DIM as usize;
        let mut data = vec![[0u16; 4]; n * n];
        let ln_span = (FLUID2D_R_MAX / FLUID2D_R_MIN).ln();
        for ip in 0..n {
            let phi = (ip as f32 + 0.5) / n as f32 * core::f32::consts::TAU;
            for ir in 0..n {
                let u = (ir as f32 + 0.5) / n as f32;
                let r = FLUID2D_R_MIN * (u * ln_span).exp();
                let ln_r = r.ln();
                let inner_taper = ((r - FLUID2D_R_MIN * 1.12) / 1.8).clamp(0.0, 1.0);
                let outer_taper = ((FLUID2D_R_MAX - r) / 4.0).clamp(0.0, 1.0);
                let base_sig = 1.35 * inner_taper * outer_taper * (FLUID2D_R_MIN / r).powf(0.45);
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
                let r_ratio = FLUID2D_R_MIN / r;
                let nt_shape = (r_ratio.powi(3) * (1.0 - (r_ratio * 0.92).min(0.99).sqrt())).max(0.0);
                let t_base = (0.28 + 1.45 * (nt_shape / 0.056).powf(0.25)).clamp(0.22, 1.75);
                let temp = (t_base * (0.88 + 0.26 * modes.clamp(0.2, 1.8)) + 0.45 * clump1).clamp(0.12, 3.2);
                let vr = (-0.018 * (r_ratio) - 0.025 * clump1).clamp(-0.35, 0.35);
                let dvp = (0.022 * (2.0 * phi - 5.2 * ln_r).sin()).clamp(-0.25, 0.25);

                data[ip * n + ir] = [
                    f32_to_f16_bits(sig),
                    f32_to_f16_bits(temp),
                    f32_to_f16_bits(vr),
                    f32_to_f16_bits(dvp),
                ];
            }
        }
        queue.write_texture(
            wgpu::TexelCopyTextureInfo {
                texture: &self.tex_a,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            cast_slice(&data),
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

    /// Ejecuta un número par de sub-pasos CFL (`2..=64`) para avanzar el fluido `dt_geom` [M]
    /// sin disparar TDR en Vulkan. El resultado siempre queda en `tex_a`.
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
                r_min: FLUID2D_R_MIN,
                r_max: FLUID2D_R_MAX,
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
