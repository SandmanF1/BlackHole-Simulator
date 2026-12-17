//! Pipeline `wgpu` de 5 pasadas HDR (escena → bright → blur H → blur V → compose ACES)
//! y utilidades de readback offscreen agnósticas a plataforma (`wasm32`-safe).

use bh_grmhd::{generate_fishbone_moncrief, BhVolHeader, BhVolVolume, FishboneMoncriefParams};
use bh_physics::config::{AA_SUPERSAMPLE_MAX, HDR_BLOOM_SCALE};
use bh_physics::spectrum::{build_planck_lut_rgba32f, PLANCK_LUT_SIZE};
use bytemuck::{bytes_of, cast_slice};

use crate::fluid2d::Fluid2DSolver;
use crate::shaders::{BLUR_WGSL, BRIGHT_WGSL, COMPOSE_WGSL, SCENE_WGSL};
use crate::uniforms::{BlurUniforms, BrightUniforms, ComposeUniforms, SceneUniforms};

const HDR_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;

/// Buffer de staging para readback CPU de una textura renderizada.
pub struct ReadbackBuffer {
    pub buffer: wgpu::Buffer,
    pub width: u32,
    pub height: u32,
    pub bytes_per_texel: u32,
    pub bytes_per_row: u32,
}

/// Decodifica IEEE-754 half-float (16 bits) a `f32` (idéntico a `halfToFloat` en `gpu.js`).
#[inline]
pub fn half_to_f32(h: u16) -> f32 {
    let sign = if (h & 0x8000) == 0 { 1.0_f32 } else { -1.0_f32 };
    let exp = ((h >> 10) & 0x1f) as i32;
    let frac = (h & 0x03ff) as f32;
    if exp == 0 {
        sign * (frac / 1024.0) * 2.0_f32.powi(-14)
    } else if exp == 31 {
        if frac == 0.0 {
            sign * f32::INFINITY
        } else {
            f32::NAN
        }
    } else {
        sign * (1.0 + frac / 1024.0) * 2.0_f32.powi(exp - 15)
    }
}

/// Calcula `bytes_per_row` alineado a `wgpu::COPY_BYTES_PER_ROW_ALIGNMENT` (256 bytes).
#[inline]
pub fn aligned_bytes_per_row(width: u32, bytes_per_texel: u32) -> u32 {
    let align = wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
    let raw = width * bytes_per_texel;
    raw.div_ceil(align) * align
}

/// Elimina el padding por fila de un buffer mapeado y devuelve píxeles contiguos.
pub fn strip_row_padding(
    mapped: &[u8],
    width: u32,
    height: u32,
    bytes_per_texel: u32,
    bytes_per_row: u32,
) -> Vec<u8> {
    let row_bytes = (width * bytes_per_texel) as usize;
    let stride = bytes_per_row as usize;
    let mut out = Vec::with_capacity(row_bytes * height as usize);
    for y in 0..height as usize {
        let start = y * stride;
        out.extend_from_slice(&mapped[start..start + row_bytes]);
    }
    out
}

/// Crea una textura offscreen apta para render y readback (`RENDER_ATTACHMENT | COPY_SRC | TEXTURE_BINDING`).
pub fn create_offscreen_target(
    device: &wgpu::Device,
    width: u32,
    height: u32,
    format: wgpu::TextureFormat,
    label: &str,
) -> (wgpu::Texture, wgpu::TextureView) {
    let texture = device.create_texture(&wgpu::TextureDescriptor {
        label: Some(label),
        size: wgpu::Extent3d {
            width: width.max(1),
            height: height.max(1),
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT
            | wgpu::TextureUsages::COPY_SRC
            | wgpu::TextureUsages::TEXTURE_BINDING,
        view_formats: &[],
    });
    let view = texture.create_view(&wgpu::TextureViewDescriptor::default());
    (texture, view)
}

/// Graba `copy_texture_to_buffer` hacia un staging buffer `MAP_READ`.
pub fn encode_readback(
    device: &wgpu::Device,
    encoder: &mut wgpu::CommandEncoder,
    texture: &wgpu::Texture,
    width: u32,
    height: u32,
    bytes_per_texel: u32,
) -> ReadbackBuffer {
    let bytes_per_row = aligned_bytes_per_row(width, bytes_per_texel);
    let size = u64::from(bytes_per_row) * u64::from(height);
    let buffer = device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("bh-readback-staging"),
        size,
        usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
        mapped_at_creation: false,
    });
    encoder.copy_texture_to_buffer(
        wgpu::TexelCopyTextureInfo {
            texture,
            mip_level: 0,
            origin: wgpu::Origin3d::ZERO,
            aspect: wgpu::TextureAspect::All,
        },
        wgpu::TexelCopyBufferInfo {
            buffer: &buffer,
            layout: wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(bytes_per_row),
                rows_per_image: Some(height),
            },
        },
        wgpu::Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        },
    );
    ReadbackBuffer {
        buffer,
        width,
        height,
        bytes_per_texel,
        bytes_per_row,
    }
}

struct Targets {
    width: u32,
    height: u32,
    aa: u32,
    scene_w: u32,
    scene_h: u32,
    bloom_w: u32,
    bloom_h: u32,
    _scene_tex: wgpu::Texture,
    scene_view: wgpu::TextureView,
    _bloom_a_tex: wgpu::Texture,
    bloom_a_view: wgpu::TextureView,
    _bloom_b_tex: wgpu::Texture,
    bloom_b_view: wgpu::TextureView,
    bright_bg: wgpu::BindGroup,
    blur_h_bg: wgpu::BindGroup,
    blur_v_bg: wgpu::BindGroup,
    compose_bg: wgpu::BindGroup,
}

/// Motor de renderizado HDR de 5 pasadas sobre cualquier `wgpu::Device`/`Queue`.
pub struct Renderer {
    scene_pipeline: wgpu::RenderPipeline,
    bright_pipeline: wgpu::RenderPipeline,
    blur_pipeline: wgpu::RenderPipeline,
    compose_pipeline: wgpu::RenderPipeline,
    sampler: wgpu::Sampler,
    scene_buf: wgpu::Buffer,
    bright_buf: wgpu::Buffer,
    blur_h_buf: wgpu::Buffer,
    blur_v_buf: wgpu::Buffer,
    compose_buf: wgpu::Buffer,
    _planck_lut_tex: wgpu::Texture,
    planck_lut_view: wgpu::TextureView,
    _grmhd_vol_a_tex: wgpu::Texture,
    _grmhd_vol_b_tex: wgpu::Texture,
    grmhd_sampler: wgpu::Sampler,
    grmhd_header: BhVolHeader,
    fluid2d: Fluid2DSolver,
    scene_bg: wgpu::BindGroup,
    targets: Targets,
}

fn create_fullscreen_pipeline(
    device: &wgpu::Device,
    label: &str,
    wgsl_src: &str,
    format: wgpu::TextureFormat,
) -> wgpu::RenderPipeline {
    let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some(label),
        source: wgpu::ShaderSource::Wgsl(wgsl_src.into()),
    });
    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some(label),
        layout: None,
        vertex: wgpu::VertexState {
            module: &module,
            entry_point: Some("vs"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            buffers: &[],
        },
        fragment: Some(wgpu::FragmentState {
            module: &module,
            entry_point: Some("fs"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            targets: &[Some(wgpu::ColorTargetState {
                format,
                blend: None,
                write_mask: wgpu::ColorWrites::ALL,
            })],
        }),
        primitive: wgpu::PrimitiveState {
            topology: wgpu::PrimitiveTopology::TriangleList,
            ..wgpu::PrimitiveState::default()
        },
        depth_stencil: None,
        multisample: wgpu::MultisampleState::default(),
        multiview_mask: None,
        cache: None,
    })
}

fn create_uniform_buffer(device: &wgpu::Device, label: &str, size: usize) -> wgpu::Buffer {
    device.create_buffer(&wgpu::BufferDescriptor {
        label: Some(label),
        size: size as u64,
        usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    })
}

impl Renderer {
    /// Inicializa los 4 pipelines WGSL, la LUT espectral de Planck (`Rgba32Float`) y las texturas HDR internas.
    pub fn new(
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        target_format: wgpu::TextureFormat,
        width: u32,
        height: u32,
        aa: u32,
    ) -> Self {
        let scene_pipeline = create_fullscreen_pipeline(device, "bh-scene", SCENE_WGSL, HDR_FORMAT);
        let bright_pipeline =
            create_fullscreen_pipeline(device, "bh-bright", BRIGHT_WGSL, HDR_FORMAT);
        let blur_pipeline = create_fullscreen_pipeline(device, "bh-blur", BLUR_WGSL, HDR_FORMAT);
        let compose_pipeline =
            create_fullscreen_pipeline(device, "bh-compose", COMPOSE_WGSL, target_format);

        let sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("bh-linear-sampler"),
            address_mode_u: wgpu::AddressMode::ClampToEdge,
            address_mode_v: wgpu::AddressMode::ClampToEdge,
            address_mode_w: wgpu::AddressMode::ClampToEdge,
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            mipmap_filter: wgpu::MipmapFilterMode::Nearest,
            ..wgpu::SamplerDescriptor::default()
        });

        let scene_buf =
            create_uniform_buffer(device, "bh-scene-u", core::mem::size_of::<SceneUniforms>());
        let bright_buf = create_uniform_buffer(
            device,
            "bh-bright-u",
            core::mem::size_of::<BrightUniforms>(),
        );
        let blur_h_buf =
            create_uniform_buffer(device, "bh-blur-h-u", core::mem::size_of::<BlurUniforms>());
        let blur_v_buf =
            create_uniform_buffer(device, "bh-blur-v-u", core::mem::size_of::<BlurUniforms>());
        let compose_buf = create_uniform_buffer(
            device,
            "bh-compose-u",
            core::mem::size_of::<ComposeUniforms>(),
        );

        let lut_data = build_planck_lut_rgba32f();
        let planck_lut_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("bh-planck-lut"),
            size: wgpu::Extent3d {
                width: PLANCK_LUT_SIZE as u32,
                height: 1,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba32Float,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        queue.write_texture(
            wgpu::TexelCopyTextureInfo {
                texture: &planck_lut_tex,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            cast_slice(&lut_data),
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some((PLANCK_LUT_SIZE * 16) as u32),
                rows_per_image: Some(1),
            },
            wgpu::Extent3d {
                width: PLANCK_LUT_SIZE as u32,
                height: 1,
                depth_or_array_layers: 1,
            },
        );
        let planck_lut_view = planck_lut_tex.create_view(&wgpu::TextureViewDescriptor::default());

        let grmhd_sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("bh-grmhd-sampler"),
            address_mode_u: wgpu::AddressMode::ClampToEdge,
            address_mode_v: wgpu::AddressMode::ClampToEdge,
            address_mode_w: wgpu::AddressMode::Repeat,
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            mipmap_filter: wgpu::MipmapFilterMode::Nearest,
            ..wgpu::SamplerDescriptor::default()
        });

        let default_vol = generate_fishbone_moncrief(FishboneMoncriefParams::default())
            .expect("toro Fishbone–Moncrief por defecto es siempre válido");
        let grmhd_header = default_vol.header;
        let (grmhd_vol_a_tex, grmhd_vol_a_view) =
            Self::create_grmhd_texture(device, queue, &default_vol, "bh-grmhd-vol-a");
        let (grmhd_vol_b_tex, grmhd_vol_b_view) =
            Self::create_grmhd_texture(device, queue, &default_vol, "bh-grmhd-vol-b");
        let fluid2d = Fluid2DSolver::new(device, queue);

        let scene_bg = Self::build_scene_bind_group(
            device,
            &scene_pipeline,
            &scene_buf,
            &planck_lut_view,
            &grmhd_vol_a_view,
            &grmhd_vol_b_view,
            &grmhd_sampler,
            fluid2d.view(),
            fluid2d.sampler(),
        );

        let targets = Self::build_targets(
            device,
            &bright_pipeline,
            &blur_pipeline,
            &compose_pipeline,
            &sampler,
            &bright_buf,
            &blur_h_buf,
            &blur_v_buf,
            &compose_buf,
            width.max(1),
            height.max(1),
            aa.clamp(1, AA_SUPERSAMPLE_MAX),
        );

        Self {
            scene_pipeline,
            bright_pipeline,
            blur_pipeline,
            compose_pipeline,
            sampler,
            scene_buf,
            bright_buf,
            blur_h_buf,
            blur_v_buf,
            compose_buf,
            _planck_lut_tex: planck_lut_tex,
            planck_lut_view,
            _grmhd_vol_a_tex: grmhd_vol_a_tex,
            _grmhd_vol_b_tex: grmhd_vol_b_tex,
            grmhd_sampler,
            grmhd_header,
            fluid2d,
            scene_bg,
            targets,
        }
    }

    fn create_grmhd_texture(
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        vol: &BhVolVolume,
        label: &str,
    ) -> (wgpu::Texture, wgpu::TextureView) {
        let [nr, nt, np] = vol.header.dims;
        let tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some(label),
            size: wgpu::Extent3d {
                width: nr,
                height: nt,
                depth_or_array_layers: np,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D3,
            format: HDR_FORMAT,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        queue.write_texture(
            wgpu::TexelCopyTextureInfo {
                texture: &tex,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::All,
            },
            vol.raw_voxel_bytes(),
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(nr * 8),
                rows_per_image: Some(nt),
            },
            wgpu::Extent3d {
                width: nr,
                height: nt,
                depth_or_array_layers: np,
            },
        );
        let view = tex.create_view(&wgpu::TextureViewDescriptor::default());
        (tex, view)
    }

    #[allow(clippy::too_many_arguments)]
    fn build_scene_bind_group(
        device: &wgpu::Device,
        scene_pipeline: &wgpu::RenderPipeline,
        scene_buf: &wgpu::Buffer,
        planck_lut_view: &wgpu::TextureView,
        grmhd_vol_a_view: &wgpu::TextureView,
        grmhd_vol_b_view: &wgpu::TextureView,
        grmhd_sampler: &wgpu::Sampler,
        fluid2d_view: &wgpu::TextureView,
        fluid2d_sampler: &wgpu::Sampler,
    ) -> wgpu::BindGroup {
        device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-scene-bg"),
            layout: &scene_pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: scene_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(planck_lut_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::TextureView(grmhd_vol_a_view),
                },
                wgpu::BindGroupEntry {
                    binding: 3,
                    resource: wgpu::BindingResource::Sampler(grmhd_sampler),
                },
                wgpu::BindGroupEntry {
                    binding: 4,
                    resource: wgpu::BindingResource::TextureView(grmhd_vol_b_view),
                },
                wgpu::BindGroupEntry {
                    binding: 5,
                    resource: wgpu::BindingResource::TextureView(fluid2d_view),
                },
                wgpu::BindGroupEntry {
                    binding: 6,
                    resource: wgpu::BindingResource::Sampler(fluid2d_sampler),
                },
            ],
        })
    }

    /// Acceso al solver hidrodinámico 2D en compute shaders (`LiveFluid2D`).
    pub fn fluid2d(&self) -> &Fluid2DSolver {
        &self.fluid2d
    }

    /// Sube un par de snapshots `(vol_a, vol_b)` para interpolación advectada 4D en GPU.
    /// Solo debe invocarse cuando cambian los índices de frame `(idx_a, idx_b)`.
    pub fn upload_grmhd_pair(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        vol_a: &BhVolVolume,
        vol_b: &BhVolVolume,
    ) {
        let (tex_a, view_a) = Self::create_grmhd_texture(device, queue, vol_a, "bh-grmhd-vol-a");
        let (tex_b, view_b) = Self::create_grmhd_texture(device, queue, vol_b, "bh-grmhd-vol-b");
        self.scene_bg = Self::build_scene_bind_group(
            device,
            &self.scene_pipeline,
            &self.scene_buf,
            &self.planck_lut_view,
            &view_a,
            &view_b,
            &self.grmhd_sampler,
            self.fluid2d.view(),
            self.fluid2d.sampler(),
        );
        self._grmhd_vol_a_tex = tex_a;
        self._grmhd_vol_b_tex = tex_b;
        self.grmhd_header = vol_a.header;
    }

    /// Sube un único snapshot `.bhvol` (duplicado en `vol_a` y `vol_b`).
    pub fn upload_grmhd_volume(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        vol: &BhVolVolume,
    ) {
        self.upload_grmhd_pair(device, queue, vol, vol);
    }

    /// Cabecera del volumen GRMHD actualmente cargado en GPU.
    pub fn grmhd_header(&self) -> BhVolHeader {
        self.grmhd_header
    }

    #[allow(clippy::too_many_arguments)]
    fn build_targets(
        device: &wgpu::Device,
        bright_pipeline: &wgpu::RenderPipeline,
        blur_pipeline: &wgpu::RenderPipeline,
        compose_pipeline: &wgpu::RenderPipeline,
        sampler: &wgpu::Sampler,
        bright_buf: &wgpu::Buffer,
        blur_h_buf: &wgpu::Buffer,
        blur_v_buf: &wgpu::Buffer,
        compose_buf: &wgpu::Buffer,
        width: u32,
        height: u32,
        aa: u32,
    ) -> Targets {
        let scene_w = (width * aa).max(1);
        let scene_h = (height * aa).max(1);
        let bloom_w = (width / HDR_BLOOM_SCALE).max(1);
        let bloom_h = (height / HDR_BLOOM_SCALE).max(1);

        let (scene_tex, scene_view) =
            create_offscreen_target(device, scene_w, scene_h, HDR_FORMAT, "bh-scene-hdr");
        let (bloom_a_tex, bloom_a_view) =
            create_offscreen_target(device, bloom_w, bloom_h, HDR_FORMAT, "bh-bloom-a");
        let (bloom_b_tex, bloom_b_view) =
            create_offscreen_target(device, bloom_w, bloom_h, HDR_FORMAT, "bh-bloom-b");

        let bright_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-bright-bg"),
            layout: &bright_pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: bright_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&scene_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::Sampler(sampler),
                },
            ],
        });

        let blur_h_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-blur-h-bg"),
            layout: &blur_pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: blur_h_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&bloom_a_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::Sampler(sampler),
                },
            ],
        });

        let blur_v_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-blur-v-bg"),
            layout: &blur_pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: blur_v_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&bloom_b_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::Sampler(sampler),
                },
            ],
        });

        let compose_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-compose-bg"),
            layout: &compose_pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: compose_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&scene_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::TextureView(&bloom_a_view),
                },
                wgpu::BindGroupEntry {
                    binding: 3,
                    resource: wgpu::BindingResource::Sampler(sampler),
                },
            ],
        });

        Targets {
            width,
            height,
            aa,
            scene_w,
            scene_h,
            bloom_w,
            bloom_h,
            _scene_tex: scene_tex,
            scene_view,
            _bloom_a_tex: bloom_a_tex,
            bloom_a_view,
            _bloom_b_tex: bloom_b_tex,
            bloom_b_view,
            bright_bg,
            blur_h_bg,
            blur_v_bg,
            compose_bg,
        }
    }

    /// Redimensiona las texturas HDR internas si cambia `(width, height, aa)`. Ignora `0`.
    pub fn resize(&mut self, device: &wgpu::Device, width: u32, height: u32, aa: u32) {
        if width == 0 || height == 0 {
            return;
        }
        let aa = aa.clamp(1, AA_SUPERSAMPLE_MAX);
        if self.targets.width == width && self.targets.height == height && self.targets.aa == aa {
            return;
        }
        self.targets = Self::build_targets(
            device,
            &self.bright_pipeline,
            &self.blur_pipeline,
            &self.compose_pipeline,
            &self.sampler,
            &self.bright_buf,
            &self.blur_h_buf,
            &self.blur_v_buf,
            &self.compose_buf,
            width,
            height,
            aa,
        );
    }

    pub fn size(&self) -> (u32, u32) {
        (self.targets.width, self.targets.height)
    }

    /// Devuelve la textura HDR de la pasada de escena (`rgba16float`) y sus dimensiones
    /// para readback de máscara de sombra (canal alpha).
    pub fn scene_texture(&self) -> (&wgpu::Texture, u32, u32) {
        (
            &self.targets._scene_tex,
            self.targets.scene_w,
            self.targets.scene_h,
        )
    }

    /// Ejecuta las 5 pasadas HDR sobre `target_view` con parámetros de post-proceso por defecto.
    pub fn render_to_view(
        &self,
        queue: &wgpu::Queue,
        encoder: &mut wgpu::CommandEncoder,
        target_view: &wgpu::TextureView,
        scene_uniforms: &SceneUniforms,
    ) {
        let bright_u = BrightUniforms::default();
        let compose_u = ComposeUniforms::for_scene_size(
            self.targets.scene_w,
            self.targets.scene_h,
            self.targets.aa,
        );
        self.render_to_view_with_post(queue, encoder, target_view, scene_uniforms, bright_u, compose_u);
    }

    /// Ejecuta las 5 pasadas HDR sobre `target_view` con parámetros de bloom/exposición configurables.
    pub fn render_to_view_with_post(
        &self,
        queue: &wgpu::Queue,
        encoder: &mut wgpu::CommandEncoder,
        target_view: &wgpu::TextureView,
        scene_uniforms: &SceneUniforms,
        bright_u: BrightUniforms,
        mut compose_u: ComposeUniforms,
    ) {
        let mut scene_u = *scene_uniforms;
        scene_u.u_resolution = [self.targets.scene_w as f32, self.targets.scene_h as f32];
        let blur_h_u = BlurUniforms::new(1.0 / self.targets.bloom_w as f32, 0.0);
        let blur_v_u = BlurUniforms::new(0.0, 1.0 / self.targets.bloom_h as f32);
        compose_u.u_scene_texel = [
            1.0 / self.targets.scene_w as f32,
            1.0 / self.targets.scene_h as f32,
        ];
        compose_u.u_aa = self.targets.aa as f32;

        queue.write_buffer(&self.scene_buf, 0, bytes_of(&scene_u));
        queue.write_buffer(&self.bright_buf, 0, bytes_of(&bright_u));
        queue.write_buffer(&self.blur_h_buf, 0, bytes_of(&blur_h_u));
        queue.write_buffer(&self.blur_v_buf, 0, bytes_of(&blur_v_u));
        queue.write_buffer(&self.compose_buf, 0, bytes_of(&compose_u));

        // 1. Escena HDR (rgba16float)
        Self::run_pass(
            encoder,
            "bh-pass-scene",
            &self.targets.scene_view,
            &self.scene_pipeline,
            &self.scene_bg,
        );
        // 2. Extracción bright
        Self::run_pass(
            encoder,
            "bh-pass-bright",
            &self.targets.bloom_a_view,
            &self.bright_pipeline,
            &self.targets.bright_bg,
        );
        // 3. Blur horizontal
        Self::run_pass(
            encoder,
            "bh-pass-blur-h",
            &self.targets.bloom_b_view,
            &self.blur_pipeline,
            &self.targets.blur_h_bg,
        );
        // 4. Blur vertical
        Self::run_pass(
            encoder,
            "bh-pass-blur-v",
            &self.targets.bloom_a_view,
            &self.blur_pipeline,
            &self.targets.blur_v_bg,
        );
        // 5. Composición ACES + bloom + dither → target_view
        Self::run_pass(
            encoder,
            "bh-pass-compose",
            target_view,
            &self.compose_pipeline,
            &self.targets.compose_bg,
        );
    }

    fn run_pass(
        encoder: &mut wgpu::CommandEncoder,
        label: &str,
        view: &wgpu::TextureView,
        pipeline: &wgpu::RenderPipeline,
        bind_group: &wgpu::BindGroup,
    ) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            label: Some(label),
            color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view,
                resolve_target: None,
                ops: wgpu::Operations {
                    load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT),
                    store: wgpu::StoreOp::Store,
                },
                depth_slice: None,
            })],
            depth_stencil_attachment: None,
            timestamp_writes: None,
            occlusion_query_set: None,
            multiview_mask: None,
        });
        pass.set_pipeline(pipeline);
        pass.set_bind_group(0, bind_group, &[]);
        pass.draw(0..3, 0..1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn row_alignment_and_padding_strip() {
        assert_eq!(aligned_bytes_per_row(780, 4), 3328);
        assert_eq!(aligned_bytes_per_row(64, 4), 256);

        let padded = vec![
            1, 2, 3, 4, 5, 6, 7, 8, 99, 99, // fila 0 (width=2, stride=10)
            9, 10, 11, 12, 13, 14, 15, 16, 88, 88, // fila 1
        ];
        let stripped = strip_row_padding(&padded, 2, 2, 4, 10);
        assert_eq!(
            stripped,
            vec![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
        );
    }
}
