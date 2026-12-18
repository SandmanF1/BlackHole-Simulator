//! Solver hidrodinámico compresible 3D en GPU vía Compute Shaders (`LiveFluid3D`, R17.1).
//!
//! 100% agnóstico a plataforma (`wasm32`-safe): estado conservativo en pares de
//! texturas 3D `Rgba32Float` con rotación triple para SSP-RK2 (predictor + corrector)
//! y empaquetado en un par de texturas 3D `Rgba16Float` (`rho, T_eff, vx, vy, vz, tracer`).
//!
//! Contrato de ejes auditado frente a `scene.wgsl`: el plano ecuatorial es `XY`, el eje de
//! espín es `+Z` y las texturas 3D mapean `(u,v,w)=(x,y,z)` del mundo con velocidades en el
//! mismo sistema; la caja usa `R_xy = 28 M` en `x,y` y `R_z = 10 M` en el eje de espín.

use bh_physics::kerr::{horizon_r, isco_pro};
use bytemuck::{bytes_of, Pod, Zeroable};

use crate::shaders::FLUID3D_WGSL;

/// Semiancho del dominio en el plano ecuatorial `x,y` (`M`).
pub const FLUID3D_R_XY: f32 = 28.0;
/// Semialto del dominio en el eje de espín `z` (`M`).
pub const FLUID3D_R_Z: f32 = 10.0;

/// Límite CFL conservador y cotas de velocidad/sonido del solver.
pub const FLUID3D_CFL: f32 = 0.22;
pub const FLUID3D_V_MAX: f32 = 0.72;
pub const FLUID3D_CS_MAX: f32 = 0.60;

/// Resoluciones seleccionables `(nx, ny, nz)`.
pub const FLUID3D_RES_COMPACT: [u32; 3] = [96, 96, 36];
pub const FLUID3D_RES_DEFAULT: [u32; 3] = [128, 128, 48];
pub const FLUID3D_RES_HIGH: [u32; 3] = [160, 160, 64];

/// Uniforms compartidos por los compute passes de `assets/shaders/fluid3d.wgsl` (64 bytes).
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct Fluid3DParams {
    pub dims: [u32; 4],
    pub domain: [f32; 4],
    pub gravity: [f32; 4],
    pub physics: [f32; 4],
}

/// Paso temporal CFL conservador para unas dimensiones de malla dadas.
pub fn dt_for_dims(dims: [u32; 3]) -> f32 {
    let dx = (2.0 * FLUID3D_R_XY / dims[0].max(1) as f32)
        .min(2.0 * FLUID3D_R_Z / dims[2].max(1) as f32);
    FLUID3D_CFL * dx / (FLUID3D_V_MAX + FLUID3D_CS_MAX)
}

/// Gravedad efectiva `r_g = r_ISCO(a*) / 3`.
pub fn r_grav_for_spin(spin: f32) -> f32 {
    let a = f64::from(spin.clamp(0.0, 0.998));
    (isco_pro(a, 1.0).unwrap_or(6.0) / 3.0) as f32
}

/// Radio del sumidero absorbente `max(1.15 r_+, 1.5 dx)`.
pub fn r_sink_for(spin: f32, dims: [u32; 3]) -> f32 {
    let a = f64::from(spin.clamp(0.0, 0.998));
    let r_plus = horizon_r(a, 1.0).unwrap_or(2.0) as f32;
    let dx = (2.0 * FLUID3D_R_XY / dims[0].max(1) as f32)
        .min(2.0 * FLUID3D_R_Z / dims[2].max(1) as f32);
    (1.15 * r_plus).max(1.5 * dx)
}

fn layout_entry(binding: u32, ty: wgpu::BindingType) -> wgpu::BindGroupLayoutEntry {
    wgpu::BindGroupLayoutEntry {
        binding,
        visibility: wgpu::ShaderStages::COMPUTE,
        ty,
        count: None,
    }
}

fn uniform_layout_entry(binding: u32) -> wgpu::BindGroupLayoutEntry {
    layout_entry(
        binding,
        wgpu::BindingType::Buffer {
            ty: wgpu::BufferBindingType::Uniform,
            has_dynamic_offset: false,
            min_binding_size: None,
        },
    )
}

fn sampled3d_entry(binding: u32) -> wgpu::BindGroupLayoutEntry {
    layout_entry(
        binding,
        wgpu::BindingType::Texture {
            sample_type: wgpu::TextureSampleType::Float { filterable: false },
            view_dimension: wgpu::TextureViewDimension::D3,
            multisampled: false,
        },
    )
}

fn storage3d_entry(binding: u32, format: wgpu::TextureFormat) -> wgpu::BindGroupLayoutEntry {
    layout_entry(
        binding,
        wgpu::BindingType::StorageTexture {
            access: wgpu::StorageTextureAccess::WriteOnly,
            format,
            view_dimension: wgpu::TextureViewDimension::D3,
        },
    )
}

fn create_compute_pipeline(
    device: &wgpu::Device,
    label: &str,
    module: &wgpu::ShaderModule,
    entry: &str,
    layout: &wgpu::PipelineLayout,
) -> wgpu::ComputePipeline {
    device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
        label: Some(label),
        layout: Some(layout),
        module,
        entry_point: Some(entry),
        compilation_options: wgpu::PipelineCompilationOptions::default(),
        cache: None,
    })
}

struct Fluid3DTextures {
    state_tex: Vec<[wgpu::Texture; 2]>,
    state_views: Vec<[wgpu::TextureView; 2]>,
    packed_a_tex: wgpu::Texture,
    packed_a_view: wgpu::TextureView,
    packed_b_tex: wgpu::Texture,
    packed_b_view: wgpu::TextureView,
}

/// Solver hidrodinámico 3D sobre `wgpu::ComputePipeline`.
pub struct Fluid3DSolver {
    init_pipeline: wgpu::ComputePipeline,
    step_pipeline: wgpu::ComputePipeline,
    pack_pipeline: wgpu::ComputePipeline,
    init_buf: wgpu::Buffer,
    step_bufs: [wgpu::Buffer; 2],
    pack_buf: wgpu::Buffer,
    dims: [u32; 3],
    state_tex: Vec<[wgpu::Texture; 2]>,
    state_views: Vec<[wgpu::TextureView; 2]>,
    _packed_a_tex: wgpu::Texture,
    packed_a_view: wgpu::TextureView,
    _packed_b_tex: wgpu::Texture,
    packed_b_view: wgpu::TextureView,
    init_bg: wgpu::BindGroup,
    pred_bgs: Vec<wgpu::BindGroup>,
    corr_bgs: Vec<wgpu::BindGroup>,
    pack_bgs: Vec<wgpu::BindGroup>,
    current_pair: usize,
    last_spin: f32,
    last_gamma: f32,
    sampler: wgpu::Sampler,
}

impl Fluid3DSolver {
    pub fn new(device: &wgpu::Device, queue: &wgpu::Queue) -> Self {
        let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("bh-fluid3d"),
            source: wgpu::ShaderSource::Wgsl(FLUID3D_WGSL.into()),
        });
        let bgl_init = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("bh-fluid3d-init-bgl"),
            entries: &[
                uniform_layout_entry(0),
                storage3d_entry(5, wgpu::TextureFormat::Rgba32Float),
                storage3d_entry(6, wgpu::TextureFormat::Rgba32Float),
            ],
        });
        let bgl_step = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("bh-fluid3d-step-bgl"),
            entries: &[
                uniform_layout_entry(0),
                sampled3d_entry(1),
                sampled3d_entry(2),
                sampled3d_entry(3),
                sampled3d_entry(4),
                storage3d_entry(5, wgpu::TextureFormat::Rgba32Float),
                storage3d_entry(6, wgpu::TextureFormat::Rgba32Float),
            ],
        });
        let bgl_pack = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("bh-fluid3d-pack-bgl"),
            entries: &[
                uniform_layout_entry(0),
                sampled3d_entry(1),
                sampled3d_entry(2),
                storage3d_entry(7, wgpu::TextureFormat::Rgba16Float),
                storage3d_entry(8, wgpu::TextureFormat::Rgba16Float),
            ],
        });
        let make_layout = |label: &str, bgl: &wgpu::BindGroupLayout| {
            device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
                label: Some(label),
                bind_group_layouts: &[Some(bgl)],
                immediate_size: 0,
            })
        };
        let layout_init = make_layout("bh-fluid3d-init-l", &bgl_init);
        let layout_step = make_layout("bh-fluid3d-step-l", &bgl_step);
        let layout_pack = make_layout("bh-fluid3d-pack-l", &bgl_pack);

        let init_pipeline = create_compute_pipeline(
            device,
            "bh-fluid3d-init-pipe",
            &module,
            "init_main",
            &layout_init,
        );
        let step_pipeline = create_compute_pipeline(
            device,
            "bh-fluid3d-step-pipe",
            &module,
            "step_main",
            &layout_step,
        );
        let pack_pipeline = create_compute_pipeline(
            device,
            "bh-fluid3d-pack-pipe",
            &module,
            "pack_main",
            &layout_pack,
        );

        let make_buf = |label: &str| {
            device.create_buffer(&wgpu::BufferDescriptor {
                label: Some(label),
                size: core::mem::size_of::<Fluid3DParams>() as u64,
                usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            })
        };
        let init_buf = make_buf("bh-fluid3d-u-init");
        let step_bufs = [
            make_buf("bh-fluid3d-u-step0"),
            make_buf("bh-fluid3d-u-step1"),
        ];
        let pack_buf = make_buf("bh-fluid3d-u-pack");

        let dims = FLUID3D_RES_DEFAULT;
        let tex = Self::create_textures(device, dims);
        let state_tex = tex.state_tex;
        let state_views = tex.state_views;
        let packed_a_tex = tex.packed_a_tex;
        let packed_a_view = tex.packed_a_view;
        let packed_b_tex = tex.packed_b_tex;
        let packed_b_view = tex.packed_b_view;

        let init_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-fluid3d-init-bg"),
            layout: &bgl_init,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: init_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 5,
                    resource: wgpu::BindingResource::TextureView(&state_views[0][0]),
                },
                wgpu::BindGroupEntry {
                    binding: 6,
                    resource: wgpu::BindingResource::TextureView(&state_views[0][1]),
                },
            ],
        });

        let mut solver = Self {
            init_pipeline,
            step_pipeline,
            pack_pipeline,
            init_buf,
            step_bufs,
            pack_buf,
            dims,
            state_tex,
            state_views,
            _packed_a_tex: packed_a_tex,
            packed_a_view,
            _packed_b_tex: packed_b_tex,
            packed_b_view,
            init_bg,
            pred_bgs: Vec::new(),
            corr_bgs: Vec::new(),
            pack_bgs: Vec::new(),
            current_pair: 0,
            last_spin: 0.0,
            last_gamma: 5.0 / 3.0,
            sampler: device.create_sampler(&wgpu::SamplerDescriptor {
                label: Some("bh-fluid3d-sampler"),
                address_mode_u: wgpu::AddressMode::ClampToEdge,
                address_mode_v: wgpu::AddressMode::ClampToEdge,
                address_mode_w: wgpu::AddressMode::ClampToEdge,
                mag_filter: wgpu::FilterMode::Linear,
                min_filter: wgpu::FilterMode::Linear,
                mipmap_filter: wgpu::MipmapFilterMode::Nearest,
                ..wgpu::SamplerDescriptor::default()
            }),
        };
        solver.rebuild_bind_groups(device);
        // Estado inicial válido por defecto (Nube turbulenta, a*=0).
        solver.reset(device, queue, 0, 0.0, 5.0 / 3.0);
        solver
    }

    fn create_textures(device: &wgpu::Device, dims: [u32; 3]) -> Fluid3DTextures {
        let size = wgpu::Extent3d {
            width: dims[0],
            height: dims[1],
            depth_or_array_layers: dims[2],
        };
        let make_state = |label: &str| {
            let tex = device.create_texture(&wgpu::TextureDescriptor {
                label: Some(label),
                size,
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D3,
                format: wgpu::TextureFormat::Rgba32Float,
                usage: wgpu::TextureUsages::STORAGE_BINDING
                    | wgpu::TextureUsages::TEXTURE_BINDING
                    | wgpu::TextureUsages::COPY_SRC,
                view_formats: &[],
            });
            let view = tex.create_view(&wgpu::TextureViewDescriptor::default());
            (tex, view)
        };
        let mut state_tex = Vec::with_capacity(3);
        let mut state_views = Vec::with_capacity(3);
        for p in 0..3 {
            let (ta, va) = make_state(&format!("bh-fluid3d-a{p}"));
            let (tb, vb) = make_state(&format!("bh-fluid3d-b{p}"));
            state_tex.push([ta, tb]);
            state_views.push([va, vb]);
        }
        let make_packed = |label: &str| {
            let tex = device.create_texture(&wgpu::TextureDescriptor {
                label: Some(label),
                size,
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D3,
                format: wgpu::TextureFormat::Rgba16Float,
                usage: wgpu::TextureUsages::TEXTURE_BINDING
                    | wgpu::TextureUsages::STORAGE_BINDING
                    | wgpu::TextureUsages::COPY_SRC,
                view_formats: &[],
            });
            let view = tex.create_view(&wgpu::TextureViewDescriptor::default());
            (tex, view)
        };
        let (pa_t, pa_v) = make_packed("bh-fluid3d-pack-a");
        let (pb_t, pb_v) = make_packed("bh-fluid3d-pack-b");
        Fluid3DTextures {
            state_tex,
            state_views,
            packed_a_tex: pa_t,
            packed_a_view: pa_v,
            packed_b_tex: pb_t,
            packed_b_view: pb_v,
        }
    }

    fn rebuild_bind_groups(&mut self, device: &wgpu::Device) {
        let bgl_init = self.init_pipeline.get_bind_group_layout(0);
        let bgl_step = self.step_pipeline.get_bind_group_layout(0);
        let bgl_pack = self.pack_pipeline.get_bind_group_layout(0);

        self.init_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-fluid3d-init-bg"),
            layout: &bgl_init,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: self.init_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 5,
                    resource: wgpu::BindingResource::TextureView(&self.state_views[0][0]),
                },
                wgpu::BindGroupEntry {
                    binding: 6,
                    resource: wgpu::BindingResource::TextureView(&self.state_views[0][1]),
                },
            ],
        });

        let mut pred_bgs = Vec::with_capacity(3);
        let mut corr_bgs = Vec::with_capacity(3);
        for i in 0..3 {
            let next = (i + 1) % 3;
            let next2 = (i + 2) % 3;
            pred_bgs.push(device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bh-fluid3d-pred-bg"),
                layout: &bgl_step,
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: self.step_bufs[0].as_entire_binding(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][0]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 2,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][1]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 3,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][0]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 4,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][1]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 5,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[next][0]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 6,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[next][1]),
                    },
                ],
            }));
            corr_bgs.push(device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bh-fluid3d-corr-bg"),
                layout: &bgl_step,
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: self.step_bufs[1].as_entire_binding(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][0]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 2,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][1]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 3,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[next][0]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 4,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[next][1]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 5,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[next2][0]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 6,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[next2][1]),
                    },
                ],
            }));
        }
        self.pred_bgs = pred_bgs;
        self.corr_bgs = corr_bgs;

        let mut pack_bgs = Vec::with_capacity(3);
        for i in 0..3 {
            pack_bgs.push(device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("bh-fluid3d-pack-bg"),
                layout: &bgl_pack,
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: self.pack_buf.as_entire_binding(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][0]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 2,
                        resource: wgpu::BindingResource::TextureView(&self.state_views[i][1]),
                    },
                    wgpu::BindGroupEntry {
                        binding: 7,
                        resource: wgpu::BindingResource::TextureView(&self.packed_a_view),
                    },
                    wgpu::BindGroupEntry {
                        binding: 8,
                        resource: wgpu::BindingResource::TextureView(&self.packed_b_view),
                    },
                ],
            }));
        }
        self.pack_bgs = pack_bgs;
    }

    /// Cambia la resolución de la malla recreando texturas, bind groups y texturas empaquetadas.
    pub fn set_resolution(&mut self, device: &wgpu::Device, dims: [u32; 3]) {
        let dims = [dims[0].max(8), dims[1].max(8), dims[2].max(4)];
        if dims == self.dims {
            return;
        }
        self.dims = dims;
        let tex = Self::create_textures(device, dims);
        self.state_tex = tex.state_tex;
        self.state_views = tex.state_views;
        self._packed_a_tex = tex.packed_a_tex;
        self.packed_a_view = tex.packed_a_view;
        self._packed_b_tex = tex.packed_b_tex;
        self.packed_b_view = tex.packed_b_view;
        self.current_pair = 0;
        self.rebuild_bind_groups(device);
    }

    /// Reinicia el fluido con el escenario dado (`0`=Nube turbulenta, `1`=Colisión de nubes,
    /// `2`=Toro perturbado) mediante el compute pass `init_main`.
    pub fn reset(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        scenario: u32,
        spin: f32,
        gamma: f32,
    ) {
        let spin = spin.clamp(0.0, 0.998);
        let gamma = gamma.clamp(1.2, 2.0);
        self.last_spin = spin;
        self.last_gamma = gamma;
        let [nx, ny, nz] = self.dims;
        let params = Fluid3DParams {
            dims: [nx, ny, nz, scenario.min(2)],
            domain: [FLUID3D_R_XY, FLUID3D_R_Z, 0.0, gamma],
            gravity: [spin, r_grav_for_spin(spin), r_sink_for(spin, self.dims), 0.0],
            physics: [0.0; 4],
        };
        queue.write_buffer(&self.init_buf, 0, bytes_of(&params));
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-fluid3d-init-enc"),
        });
        {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("bh-fluid3d-init"),
                timestamp_writes: None,
            });
            pass.set_pipeline(&self.init_pipeline);
            pass.set_bind_group(0, &self.init_bg, &[]);
            let [wx, wy, wz] = Self::workgroups(self.dims);
            pass.dispatch_workgroups(wx, wy, wz);
        }
        queue.submit(Some(enc.finish()));
        self.current_pair = 0;
    }

    fn workgroups(dims: [u32; 3]) -> [u32; 3] {
        [
            dims[0].div_ceil(4),
            dims[1].div_ceil(4),
            dims[2].div_ceil(4),
        ]
    }

    /// Avanza un paso completo SSP-RK2 (predictor + corrector) con `dt` acotado por CFL.
    pub fn step(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        dt: f32,
        spin: f32,
        cooling: f32,
        gamma: f32,
    ) {
        if !dt.is_finite() || dt <= 0.0 {
            return;
        }
        let dt_safe = dt.min(dt_for_dims(self.dims) * 1.001);
        let spin = spin.clamp(0.0, 0.998);
        let gamma = gamma.clamp(1.2, 2.0);
        let cooling = cooling.clamp(0.0, 1.0);
        self.last_spin = spin;
        self.last_gamma = gamma;
        let [nx, ny, nz] = self.dims;
        let r_grav = r_grav_for_spin(spin);
        let r_sink = r_sink_for(spin, self.dims);
        let p_pred = Fluid3DParams {
            dims: [nx, ny, nz, 0],
            domain: [FLUID3D_R_XY, FLUID3D_R_Z, dt_safe, gamma],
            gravity: [spin, r_grav, r_sink, cooling],
            physics: [0.0; 4],
        };
        let p_corr = Fluid3DParams {
            dims: [nx, ny, nz, 1],
            ..p_pred
        };
        queue.write_buffer(&self.step_bufs[0], 0, bytes_of(&p_pred));
        queue.write_buffer(&self.step_bufs[1], 0, bytes_of(&p_corr));
        let c = self.current_pair;
        let [wx, wy, wz] = Self::workgroups(self.dims);
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-fluid3d-step-enc"),
        });
        for (label, pipeline, bg) in [
            ("bh-fluid3d-predict", &self.step_pipeline, &self.pred_bgs[c]),
            ("bh-fluid3d-correct", &self.step_pipeline, &self.corr_bgs[c]),
        ] {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some(label),
                timestamp_writes: None,
            });
            pass.set_pipeline(pipeline);
            pass.set_bind_group(0, bg, &[]);
            pass.dispatch_workgroups(wx, wy, wz);
        }
        queue.submit(Some(enc.finish()));
        self.current_pair = (c + 2) % 3;
    }

    /// Empaqueta el estado actual `(rho, T_eff, vx, vy, vz, tracer)` en el par de texturas 3D
    /// `Rgba16Float` que consume `scene.wgsl`.
    pub fn pack(&mut self, device: &wgpu::Device, queue: &wgpu::Queue) {
        let [nx, ny, nz] = self.dims;
        let params = Fluid3DParams {
            dims: [nx, ny, nz, 0],
            domain: [FLUID3D_R_XY, FLUID3D_R_Z, 0.0, self.last_gamma],
            gravity: [
                self.last_spin,
                r_grav_for_spin(self.last_spin),
                r_sink_for(self.last_spin, self.dims),
                0.0,
            ],
            physics: [0.0; 4],
        };
        queue.write_buffer(&self.pack_buf, 0, bytes_of(&params));
        let mut enc = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-fluid3d-pack-enc"),
        });
        {
            let mut pass = enc.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("pack_fluid3d_volume"),
                timestamp_writes: None,
            });
            pass.set_pipeline(&self.pack_pipeline);
            pass.set_bind_group(0, &self.pack_bgs[self.current_pair], &[]);
            let [wx, wy, wz] = Self::workgroups(self.dims);
            pass.dispatch_workgroups(wx, wy, wz);
        }
        queue.submit(Some(enc.finish()));
    }

    pub fn dims(&self) -> [u32; 3] {
        self.dims
    }

    pub fn packed_views(&self) -> (&wgpu::TextureView, &wgpu::TextureView) {
        (&self.packed_a_view, &self.packed_b_view)
    }

    pub fn sampler(&self) -> &wgpu::Sampler {
        &self.sampler
    }

    pub fn current_pair(&self) -> usize {
        self.current_pair
    }

    pub fn current_state_textures(&self) -> (&wgpu::Texture, &wgpu::Texture) {
        (
            &self.state_tex[self.current_pair][0],
            &self.state_tex[self.current_pair][1],
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::mem::{offset_of, size_of};

    #[test]
    fn fluid3d_params_layout_matches_wgsl() {
        assert_eq!(size_of::<Fluid3DParams>(), 64);
        assert_eq!(offset_of!(Fluid3DParams, dims), 0);
        assert_eq!(offset_of!(Fluid3DParams, domain), 16);
        assert_eq!(offset_of!(Fluid3DParams, gravity), 32);
        assert_eq!(offset_of!(Fluid3DParams, physics), 48);
    }

    #[test]
    fn fluid3d_gravity_and_dt_domains_are_finite() {
        assert!((r_grav_for_spin(0.0) - 2.0).abs() < 1e-5);
        assert!(r_grav_for_spin(0.998) > 0.3 && r_grav_for_spin(0.998) < 0.6);
        for dims in [
            FLUID3D_RES_COMPACT,
            FLUID3D_RES_DEFAULT,
            FLUID3D_RES_HIGH,
        ] {
            let dt = dt_for_dims(dims);
            assert!(dt.is_finite() && dt > 0.0 && dt < 0.2);
            let rs = r_sink_for(0.0, dims);
            assert!(rs >= 2.3);
            // Cada textura de estado se mantiene muy por debajo de 128 MiB.
            let bytes = dims[0] as usize * dims[1] as usize * dims[2] as usize * 16;
            assert!(bytes < 128 * 1024 * 1024);
            assert!(bytes < 32 * 1024 * 1024);
        }
    }
}
