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

//! Pipeline `wgpu` de 5 pasadas HDR (escena → bright → blur H → blur V → compose ACES)
//! y utilidades de readback offscreen agnósticas a plataforma (`wasm32`-safe).

use bh_grmhd::{generate_fishbone_moncrief, BhVolHeader, BhVolVolume, FishboneMoncriefParams};
use bh_physics::config::{AA_SUPERSAMPLE_MAX, HDR_BLOOM_SCALE};
use bh_physics::spectrum::{build_planck_lut_rgba32f, PLANCK_LUT_SIZE};
use bytemuck::{bytes_of, cast_slice};

use crate::fluid2d::Fluid2DSolver;
use crate::shaders::{BLUR_WGSL, BRIGHT_WGSL, COMPOSE_WGSL, FFX_DENOISE_WGSL, SCENE_WGSL};
use crate::star_catalog::{BhCatHeader, StarCatalog};
use crate::uniforms::{
    BlurUniforms, BrightUniforms, ComposeUniforms, FfxDenoiseUniforms, SceneUniforms,
};

const HDR_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba16Float;
const BLOOM_LEVELS: usize = 4;

/// Buffer de staging para readback CPU de una textura renderizada.
pub struct ReadbackBuffer {
    pub buffer: wgpu::Buffer,
    pub width: u32,
    pub height: u32,
    pub bytes_per_texel: u32,
    pub bytes_per_row: u32,
}

/// Imagen RGBA8 capturada offscreen a resolución arbitraria.
#[derive(Debug, Clone)]
pub struct CapturedFrame {
    pub width: u32,
    pub height: u32,
    pub rgba8: Vec<u8>,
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

/// Codificación exacta IEC 61966-2-1 lineal → sRGB en 8 bits.
#[inline]
pub fn linear_to_srgb_u8(v: f32) -> u8 {
    let v = if v.is_finite() { v.clamp(0.0, 1.0) } else { 0.0 };
    let e = if v <= 0.003_130_8 {
        12.92 * v
    } else {
        1.055 * v.powf(1.0 / 2.4) - 0.055
    };
    (e.clamp(0.0, 1.0) * 255.0).round() as u8
}

/// Convierte el buffer leído de una textura de captura al formato RGBA8 contiguo.
fn decode_capture_rgba8(
    format: wgpu::TextureFormat,
    raw: &[u8],
    width: u32,
    height: u32,
) -> Result<Vec<u8>, String> {
    let pixels = (width as usize).saturating_mul(height as usize);
    match format {
        wgpu::TextureFormat::Rgba8UnormSrgb => {
            if raw.len() < pixels * 4 {
                return Err("readback RGBA8 sRGB incompleto".to_string());
            }
            Ok(raw[..pixels * 4].to_vec())
        }
        wgpu::TextureFormat::Bgra8UnormSrgb => {
            if raw.len() < pixels * 4 {
                return Err("readback BGRA8 sRGB incompleto".to_string());
            }
            let mut out = raw[..pixels * 4].to_vec();
            for px in out.as_chunks_mut::<4>().0 {
                px.swap(0, 2);
            }
            Ok(out)
        }
        wgpu::TextureFormat::Rgba8Unorm => {
            if raw.len() < pixels * 4 {
                return Err("readback RGBA8 lineal incompleto".to_string());
            }
            let mut out = Vec::with_capacity(pixels * 4);
            for px in raw[..pixels * 4].as_chunks::<4>().0 {
                for &c in &px[..3] {
                    out.push(linear_to_srgb_u8(f32::from(c) / 255.0));
                }
                out.push(255);
            }
            Ok(out)
        }
        wgpu::TextureFormat::Bgra8Unorm => {
            if raw.len() < pixels * 4 {
                return Err("readback BGRA8 lineal incompleto".to_string());
            }
            let mut out = Vec::with_capacity(pixels * 4);
            for px in raw[..pixels * 4].as_chunks::<4>().0 {
                out.push(linear_to_srgb_u8(f32::from(px[2]) / 255.0));
                out.push(linear_to_srgb_u8(f32::from(px[1]) / 255.0));
                out.push(linear_to_srgb_u8(f32::from(px[0]) / 255.0));
                out.push(255);
            }
            Ok(out)
        }
        wgpu::TextureFormat::Rgba16Float => {
            if raw.len() < pixels * 8 {
                return Err("readback RGBA16F incompleto".to_string());
            }
            let mut out = Vec::with_capacity(pixels * 4);
            for px in raw[..pixels * 8].as_chunks::<8>().0 {
                for c in 0..3 {
                    let h = u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]);
                    out.push(linear_to_srgb_u8(half_to_f32(h)));
                }
                out.push(255);
            }
            Ok(out)
        }
        wgpu::TextureFormat::Rgba16Unorm => {
            if raw.len() < pixels * 8 {
                return Err("readback RGBA16Unorm incompleto".to_string());
            }
            let mut out = Vec::with_capacity(pixels * 4);
            for px in raw[..pixels * 8].as_chunks::<8>().0 {
                for c in 0..3 {
                    let h = u16::from_le_bytes([px[c * 2], px[c * 2 + 1]]);
                    out.push(linear_to_srgb_u8(f32::from(h) / 65_535.0));
                }
                out.push(255);
            }
            Ok(out)
        }
        wgpu::TextureFormat::Rgb10a2Unorm => {
            if raw.len() < pixels * 4 {
                return Err("readback RGB10A2 incompleto".to_string());
            }
            let mut out = Vec::with_capacity(pixels * 4);
            for px in raw[..pixels * 4].as_chunks::<4>().0 {
                let v = u32::from_le_bytes(*px);
                out.push(linear_to_srgb_u8((v & 0x3ff) as f32 / 1023.0));
                out.push(linear_to_srgb_u8(((v >> 10) & 0x3ff) as f32 / 1023.0));
                out.push(linear_to_srgb_u8(((v >> 20) & 0x3ff) as f32 / 1023.0));
                out.push(255);
            }
            Ok(out)
        }
        other => Err(format!("formato de captura no soportado: {other:?}")),
    }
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
    _scene_tex: wgpu::Texture,
    scene_view: wgpu::TextureView,
    denoised_tex: wgpu::Texture,
    denoised_view: wgpu::TextureView,
    history_tex: wgpu::Texture,
    ffx_denoise_bg: wgpu::BindGroup,
    pyr_dims: [(u32, u32); BLOOM_LEVELS],
    _pyr_tex: [wgpu::Texture; BLOOM_LEVELS],
    pyr_views: [wgpu::TextureView; BLOOM_LEVELS],
    bright_bg: wgpu::BindGroup,
    down_bgs: [wgpu::BindGroup; BLOOM_LEVELS - 1],
    up_bgs: [wgpu::BindGroup; BLOOM_LEVELS - 1],
    compose_bg: wgpu::BindGroup,
}

/// Motor de renderizado HDR con pirámide Dual-Kawase de 4 niveles sobre cualquier `wgpu::Device`/`Queue`.
pub struct Renderer {
    scene_pipeline: wgpu::RenderPipeline,
    ffx_denoise_pipeline: wgpu::RenderPipeline,
    bright_pipeline: wgpu::RenderPipeline,
    blur_down_pipeline: wgpu::RenderPipeline,
    blur_up_pipeline: wgpu::RenderPipeline,
    compose_pipeline: wgpu::RenderPipeline,
    sampler: wgpu::Sampler,
    scene_buf: wgpu::Buffer,
    ffx_denoise_buf: wgpu::Buffer,
    bright_buf: wgpu::Buffer,
    down_bufs: [wgpu::Buffer; BLOOM_LEVELS - 1],
    up_bufs: [wgpu::Buffer; BLOOM_LEVELS - 1],
    compose_buf: wgpu::Buffer,
    _planck_lut_tex: wgpu::Texture,
    planck_lut_view: wgpu::TextureView,
    _grmhd_vol_a_tex: wgpu::Texture,
    grmhd_vol_a_view: wgpu::TextureView,
    _grmhd_vol_b_tex: wgpu::Texture,
    grmhd_vol_b_view: wgpu::TextureView,
    grmhd_sampler: wgpu::Sampler,
    grmhd_header: BhVolHeader,
    fluid2d: Fluid2DSolver,
    star_cells_buf: wgpu::Buffer,
    star_records_buf: wgpu::Buffer,
    star_cat_header: BhCatHeader,
    scene_bg: wgpu::BindGroup,
    target_format: wgpu::TextureFormat,
    render_scale: f32,
    targets: Targets,
}

fn create_fullscreen_pipeline(
    device: &wgpu::Device,
    label: &str,
    wgsl_src: &str,
    format: wgpu::TextureFormat,
) -> wgpu::RenderPipeline {
    create_fullscreen_pipeline_blended(device, label, wgsl_src, format, None)
}

fn create_fullscreen_pipeline_blended(
    device: &wgpu::Device,
    label: &str,
    wgsl_src: &str,
    format: wgpu::TextureFormat,
    blend: Option<wgpu::BlendState>,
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
                blend,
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

// Hecho por Favián M. Ramírez E. - 201810309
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
        let blur_down_pipeline =
            create_fullscreen_pipeline(device, "bh-kawase-down", BLUR_WGSL, HDR_FORMAT);
        let blur_up_pipeline = create_fullscreen_pipeline_blended(
            device,
            "bh-kawase-up",
            BLUR_WGSL,
            HDR_FORMAT,
            Some(wgpu::BlendState {
                color: wgpu::BlendComponent {
                    src_factor: wgpu::BlendFactor::One,
                    dst_factor: wgpu::BlendFactor::One,
                    operation: wgpu::BlendOperation::Add,
                },
                alpha: wgpu::BlendComponent::OVER,
            }),
        );
        let ffx_denoise_pipeline =
            create_fullscreen_pipeline(device, "bh-ffx-denoise", FFX_DENOISE_WGSL, HDR_FORMAT);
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
        let ffx_denoise_buf = create_uniform_buffer(
            device,
            "bh-ffx-denoise-u",
            core::mem::size_of::<FfxDenoiseUniforms>(),
        );
        let bright_buf = create_uniform_buffer(
            device,
            "bh-bright-u",
            core::mem::size_of::<BrightUniforms>(),
        );
        let blur_sz = core::mem::size_of::<BlurUniforms>();
        let down_bufs = [
            create_uniform_buffer(device, "bh-down-0-u", blur_sz),
            create_uniform_buffer(device, "bh-down-1-u", blur_sz),
            create_uniform_buffer(device, "bh-down-2-u", blur_sz),
        ];
        let up_bufs = [
            create_uniform_buffer(device, "bh-up-0-u", blur_sz),
            create_uniform_buffer(device, "bh-up-1-u", blur_sz),
            create_uniform_buffer(device, "bh-up-2-u", blur_sz),
        ];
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
        let default_cat = StarCatalog::builtin_fallback();
        let star_cat_header = default_cat.header;
        let (star_cells_buf, star_records_buf) =
            Self::create_star_catalog_buffers(device, queue, &default_cat);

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
            &star_cells_buf,
            &star_records_buf,
        );

        let targets = Self::build_targets(
            device,
            &ffx_denoise_pipeline,
            &bright_pipeline,
            &blur_down_pipeline,
            &blur_up_pipeline,
            &compose_pipeline,
            &sampler,
            &ffx_denoise_buf,
            &bright_buf,
            &down_bufs,
            &up_bufs,
            &compose_buf,
            width.max(1),
            height.max(1),
            1.0,
            aa.clamp(1, AA_SUPERSAMPLE_MAX),
        );

        Self {
            scene_pipeline,
            ffx_denoise_pipeline,
            bright_pipeline,
            blur_down_pipeline,
            blur_up_pipeline,
            compose_pipeline,
            sampler,
            scene_buf,
            ffx_denoise_buf,
            bright_buf,
            down_bufs,
            up_bufs,
            compose_buf,
            _planck_lut_tex: planck_lut_tex,
            planck_lut_view,
            _grmhd_vol_a_tex: grmhd_vol_a_tex,
            grmhd_vol_a_view,
            _grmhd_vol_b_tex: grmhd_vol_b_tex,
            grmhd_vol_b_view,
            grmhd_sampler,
            grmhd_header,
            fluid2d,
            star_cells_buf,
            star_records_buf,
            star_cat_header,
            scene_bg,
            target_format,
            render_scale: 1.0,
            targets,
        }
    }

    fn create_star_catalog_buffers(
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        catalog: &StarCatalog,
    ) -> (wgpu::Buffer, wgpu::Buffer) {
        let cells_bytes = bytemuck::cast_slice(&catalog.cells);
        let cells_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("bh-star-cells"),
            size: (cells_bytes.len().max(8)) as u64,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        if !cells_bytes.is_empty() {
            queue.write_buffer(&cells_buf, 0, cells_bytes);
        }

        let stars_bytes = bytemuck::cast_slice(&catalog.stars);
        let stars_buf = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("bh-star-records"),
            size: (stars_bytes.len().max(32)) as u64,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        if !stars_bytes.is_empty() {
            queue.write_buffer(&stars_buf, 0, stars_bytes);
        }
        (cells_buf, stars_buf)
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
        star_cells_buf: &wgpu::Buffer,
        star_records_buf: &wgpu::Buffer,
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
                wgpu::BindGroupEntry {
                    binding: 7,
                    resource: star_cells_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 8,
                    resource: star_records_buf.as_entire_binding(),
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
            &self.star_cells_buf,
            &self.star_records_buf,
        );
        self._grmhd_vol_a_tex = tex_a;
        self.grmhd_vol_a_view = view_a;
        self._grmhd_vol_b_tex = tex_b;
        self.grmhd_vol_b_view = view_b;
        self.grmhd_header = vol_a.header;
    }

    /// Sube un catálogo estelar `.bhcat` (`BHCAT001`) a GPU y reconstruye el bind group de escena.
    pub fn upload_star_catalog(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        catalog: &StarCatalog,
    ) {
        let (cells_buf, stars_buf) = Self::create_star_catalog_buffers(device, queue, catalog);
        self.scene_bg = Self::build_scene_bind_group(
            device,
            &self.scene_pipeline,
            &self.scene_buf,
            &self.planck_lut_view,
            &self.grmhd_vol_a_view,
            &self.grmhd_vol_b_view,
            &self.grmhd_sampler,
            self.fluid2d.view(),
            self.fluid2d.sampler(),
            &cells_buf,
            &stars_buf,
        );
        self.star_cells_buf = cells_buf;
        self.star_records_buf = stars_buf;
        self.star_cat_header = catalog.header;
    }

    /// Cabecera del catálogo estelar actualmente cargado en GPU.
    pub fn star_catalog_header(&self) -> BhCatHeader {
        self.star_cat_header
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
        ffx_denoise_pipeline: &wgpu::RenderPipeline,
        bright_pipeline: &wgpu::RenderPipeline,
        blur_down_pipeline: &wgpu::RenderPipeline,
        blur_up_pipeline: &wgpu::RenderPipeline,
        compose_pipeline: &wgpu::RenderPipeline,
        sampler: &wgpu::Sampler,
        ffx_denoise_buf: &wgpu::Buffer,
        bright_buf: &wgpu::Buffer,
        down_bufs: &[wgpu::Buffer; BLOOM_LEVELS - 1],
        up_bufs: &[wgpu::Buffer; BLOOM_LEVELS - 1],
        compose_buf: &wgpu::Buffer,
        width: u32,
        height: u32,
        render_scale: f32,
        aa: u32,
    ) -> Targets {
        let scale = render_scale.clamp(0.5, 1.0);
        let scene_w = (((width as f32 * scale).round() as u32).max(1) * aa).max(1);
        let scene_h = (((height as f32 * scale).round() as u32).max(1) * aa).max(1);
        let bw0 = (width / HDR_BLOOM_SCALE).max(1);
        let bh0 = (height / HDR_BLOOM_SCALE).max(1);
        let pyr_dims = [
            (bw0, bh0),
            ((bw0 / 2).max(1), (bh0 / 2).max(1)),
            ((bw0 / 4).max(1), (bh0 / 4).max(1)),
            ((bw0 / 8).max(1), (bh0 / 8).max(1)),
        ];

        let (scene_tex, scene_view) =
            create_offscreen_target(device, scene_w, scene_h, HDR_FORMAT, "bh-scene-hdr");
        let (denoised_tex, denoised_view) =
            create_offscreen_target(device, scene_w, scene_h, HDR_FORMAT, "bh-ffx-denoised-hdr");
        let history_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("bh-ffx-history-hdr"),
            size: wgpu::Extent3d {
                width: scene_w,
                height: scene_h,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: HDR_FORMAT,
            usage: wgpu::TextureUsages::COPY_DST | wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        });
        let history_view = history_tex.create_view(&wgpu::TextureViewDescriptor::default());
        let (p0_t, p0_v) = create_offscreen_target(device, pyr_dims[0].0, pyr_dims[0].1, HDR_FORMAT, "bh-pyr-0");
        let (p1_t, p1_v) = create_offscreen_target(device, pyr_dims[1].0, pyr_dims[1].1, HDR_FORMAT, "bh-pyr-1");
        let (p2_t, p2_v) = create_offscreen_target(device, pyr_dims[2].0, pyr_dims[2].1, HDR_FORMAT, "bh-pyr-2");
        let (p3_t, p3_v) = create_offscreen_target(device, pyr_dims[3].0, pyr_dims[3].1, HDR_FORMAT, "bh-pyr-3");

        let ffx_denoise_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("bh-ffx-denoise-bg"),
            layout: &ffx_denoise_pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: ffx_denoise_buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&scene_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::TextureView(&history_view),
                },
                wgpu::BindGroupEntry {
                    binding: 3,
                    resource: wgpu::BindingResource::Sampler(sampler),
                },
            ],
        });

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
                    resource: wgpu::BindingResource::TextureView(&denoised_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::Sampler(sampler),
                },
            ],
        });

        let make_blur_bg = |label: &str,
                            pipe: &wgpu::RenderPipeline,
                            buf: &wgpu::Buffer,
                            src_view: &wgpu::TextureView| {
            device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some(label),
                layout: &pipe.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: buf.as_entire_binding(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: wgpu::BindingResource::TextureView(src_view),
                    },
                    wgpu::BindGroupEntry {
                        binding: 2,
                        resource: wgpu::BindingResource::Sampler(sampler),
                    },
                ],
            })
        };

        let down_bgs = [
            make_blur_bg("bh-down-0-bg", blur_down_pipeline, &down_bufs[0], &p0_v),
            make_blur_bg("bh-down-1-bg", blur_down_pipeline, &down_bufs[1], &p1_v),
            make_blur_bg("bh-down-2-bg", blur_down_pipeline, &down_bufs[2], &p2_v),
        ];
        let up_bgs = [
            make_blur_bg("bh-up-2-bg", blur_up_pipeline, &up_bufs[0], &p3_v),
            make_blur_bg("bh-up-1-bg", blur_up_pipeline, &up_bufs[1], &p2_v),
            make_blur_bg("bh-up-0-bg", blur_up_pipeline, &up_bufs[2], &p1_v),
        ];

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
                    resource: wgpu::BindingResource::TextureView(&denoised_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::TextureView(&p0_v),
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
            _scene_tex: scene_tex,
            scene_view,
            denoised_tex,
            denoised_view,
            history_tex,
            ffx_denoise_bg,
            pyr_dims,
            _pyr_tex: [p0_t, p1_t, p2_t, p3_t],
            pyr_views: [p0_v, p1_v, p2_v, p3_v],
            bright_bg,
            down_bgs,
            up_bgs,
            compose_bg,
        }
    }

    /// Redimensiona las texturas HDR internas si cambia `(width, height, render_scale, aa)`. Ignora `0`.
    pub fn resize_scaled(
        &mut self,
        device: &wgpu::Device,
        width: u32,
        height: u32,
        render_scale: f32,
        aa: u32,
    ) {
        if width == 0 || height == 0 {
            return;
        }
        let aa = aa.clamp(1, AA_SUPERSAMPLE_MAX);
        let scale = render_scale.clamp(0.5, 1.0);
        let want_sw = (((width as f32 * scale).round() as u32).max(1) * aa).max(1);
        let want_sh = (((height as f32 * scale).round() as u32).max(1) * aa).max(1);
        if self.targets.width == width
            && self.targets.height == height
            && self.targets.aa == aa
            && self.targets.scene_w == want_sw
            && self.targets.scene_h == want_sh
        {
            self.render_scale = scale;
            return;
        }
        self.replace_targets(device, width, height, scale, aa);
    }

    fn replace_targets(
        &mut self,
        device: &wgpu::Device,
        width: u32,
        height: u32,
        render_scale: f32,
        aa: u32,
    ) {
        let scale = render_scale.clamp(0.5, 1.0);
        let aa = aa.clamp(1, AA_SUPERSAMPLE_MAX);
        self.targets = Self::build_targets(
            device,
            &self.ffx_denoise_pipeline,
            &self.bright_pipeline,
            &self.blur_down_pipeline,
            &self.blur_up_pipeline,
            &self.compose_pipeline,
            &self.sampler,
            &self.ffx_denoise_buf,
            &self.bright_buf,
            &self.down_bufs,
            &self.up_bufs,
            &self.compose_buf,
            width.max(1),
            height.max(1),
            scale,
            aa,
        );
        self.render_scale = scale;
    }

    /// Captura un frame offscreen a `(target_w, target_h)` con `render_scale = 1.0`, preservando
    /// los recursos persistentes de simulación y restaurando el estado interactivo al terminar.
    #[allow(clippy::too_many_arguments)]
    pub fn capture_frame_rgba8(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        target_w: u32,
        target_h: u32,
        scene_uniforms: &SceneUniforms,
        bright_u: BrightUniforms,
        mut compose_u: ComposeUniforms,
    ) -> Result<CapturedFrame, String> {
        let max_dim = device.limits().max_texture_dimension_2d.max(1);
        let aa = self.targets.aa.max(1);
        let max_out = (max_dim / aa).max(1);
        let mut w = target_w.max(1);
        let mut h = target_h.max(1);
        if w > max_out || h > max_out {
            let ratio = (f64::from(max_out) / f64::from(w))
                .min(f64::from(max_out) / f64::from(h));
            w = ((f64::from(w) * ratio).floor() as u32).max(1);
            h = ((f64::from(h) * ratio).floor() as u32).max(1);
        }

        let prev_w = self.targets.width;
        let prev_h = self.targets.height;
        let prev_scale = self.render_scale;
        let prev_aa = aa;

        // Texturas HDR/bloom/post a resolución nativa de captura; los recursos de simulación intactos.
        self.replace_targets(device, w, h, 1.0, aa);
        let (tex, view) = create_offscreen_target(
            device,
            w,
            h,
            self.target_format,
            "bh-capture-tex",
        );
        let mut cap_scene = *scene_uniforms;
        cap_scene.u_resolution = [w as f32, h as f32];
        if compose_u.u_ffx_denoise > 0.5 {
            // Fuerza uTemporalAlpha = 0.0 en el frame de captura (sin fantasmas previos).
            compose_u.u_ffx_denoise = 1.0;
        }
        let mut encoder = device.create_command_encoder(&wgpu::CommandEncoderDescriptor {
            label: Some("bh-capture-enc"),
        });
        self.render_to_view_with_post(
            queue,
            &mut encoder,
            &view,
            &cap_scene,
            bright_u,
            compose_u,
        );
        let bytes_per_texel = self.target_format.block_copy_size(None).unwrap_or(4);
        let rb = encode_readback(device, &mut encoder, &tex, w, h, bytes_per_texel);
        queue.submit(Some(encoder.finish()));

        let mapped = (|| -> Result<Vec<u8>, String> {
            let slice = rb.buffer.slice(..);
            let (tx, rx) = std::sync::mpsc::channel();
            slice.map_async(wgpu::MapMode::Read, move |res| {
                let _ = tx.send(res);
            });
            device
                .poll(wgpu::PollType::wait_indefinitely())
                .map_err(|e| format!("device.poll falló: {e}"))?;
            rx.recv()
                .map_err(|e| format!("map_async channel error: {e}"))?
                .map_err(|e| format!("map_async falló: {e}"))?;
            let data = slice
                .get_mapped_range()
                .map_err(|e| format!("get_mapped_range falló: {e}"))?;
            let raw = strip_row_padding(&data, w, h, bytes_per_texel, rb.bytes_per_row);
            drop(data);
            rb.buffer.unmap();
            decode_capture_rgba8(self.target_format, &raw, w, h)
        })();

        // Restauración inmediata (targets nuevos => historial temporal FFX reiniciado).
        self.replace_targets(device, prev_w, prev_h, prev_scale, prev_aa);
        let rgba8 = mapped?;
        Ok(CapturedFrame {
            width: w,
            height: h,
            rgba8,
        })
    }

    /// Redimensiona las texturas HDR internas a escala 1.0 si cambia `(width, height, aa)`. Ignora `0`.
    pub fn resize(&mut self, device: &wgpu::Device, width: u32, height: u32, aa: u32) {
        self.resize_scaled(device, width, height, 1.0, aa);
    }

    pub fn size(&self) -> (u32, u32) {
        (self.targets.width, self.targets.height)
    }

    /// Dimensiones efectivas del buffer HDR de escena (incluyendo `render_scale` y `aa`).
    pub fn scene_size(&self) -> (u32, u32) {
        (self.targets.scene_w, self.targets.scene_h)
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
        compose_u.u_scene_texel = [
            1.0 / self.targets.scene_w as f32,
            1.0 / self.targets.scene_h as f32,
        ];
        compose_u.u_aa = self.targets.aa as f32;

        let ffx_denoise_u = FfxDenoiseUniforms {
            u_texel: [
                1.0 / self.targets.scene_w as f32,
                1.0 / self.targets.scene_h as f32,
            ],
            // 0.0 = off, 1.0 = espacial puro (uTemporalAlpha = 0.0), 2.0 = espacio-temporal estable
            u_enable: if compose_u.u_ffx_denoise > 0.5 { 1.0 } else { 0.0 },
            u_temporal_alpha: if compose_u.u_ffx_denoise > 1.5 { 0.18 } else { 0.0 },
        };
        queue.write_buffer(&self.scene_buf, 0, bytes_of(&scene_u));
        queue.write_buffer(&self.ffx_denoise_buf, 0, bytes_of(&ffx_denoise_u));
        queue.write_buffer(&self.bright_buf, 0, bytes_of(&bright_u));
        for lvl in 0..(BLOOM_LEVELS - 1) {
            let (sw, sh) = self.targets.pyr_dims[lvl];
            let du = BlurUniforms::downsample(0.5 / sw as f32, 0.5 / sh as f32);
            queue.write_buffer(&self.down_bufs[lvl], 0, bytes_of(&du));
        }
        // Pesos calibrados de PSF óptica: halo ancho de baja energía + núcleo estrecho
        let up_weights = [0.42_f32, 0.36_f32, 0.28_f32];
        for step in 0..(BLOOM_LEVELS - 1) {
            let src_lvl = (BLOOM_LEVELS - 1) - step;
            let (sw, sh) = self.targets.pyr_dims[src_lvl];
            let uu = BlurUniforms::upsample(0.5 / sw as f32, 0.5 / sh as f32, up_weights[step]);
            queue.write_buffer(&self.up_bufs[step], 0, bytes_of(&uu));
        }
        queue.write_buffer(&self.compose_buf, 0, bytes_of(&compose_u));

        // 1. Escena HDR (rgba16float)
        Self::run_pass(
            encoder,
            "bh-pass-scene",
            &self.targets.scene_view,
            &self.scene_pipeline,
            &self.scene_bg,
            true,
        );
        // 1b. AMD FidelityFX™ Spatio-Temporal Ray Denoiser (o passthrough exacto si u_enable == 0)
        Self::run_pass(
            encoder,
            "bh-pass-ffx-denoise",
            &self.targets.denoised_view,
            &self.ffx_denoise_pipeline,
            &self.targets.ffx_denoise_bg,
            true,
        );
        if ffx_denoise_u.u_enable > 0.5 {
            encoder.copy_texture_to_texture(
                wgpu::TexelCopyTextureInfo {
                    texture: &self.targets.denoised_tex,
                    mip_level: 0,
                    origin: wgpu::Origin3d::ZERO,
                    aspect: wgpu::TextureAspect::All,
                },
                wgpu::TexelCopyTextureInfo {
                    texture: &self.targets.history_tex,
                    mip_level: 0,
                    origin: wgpu::Origin3d::ZERO,
                    aspect: wgpu::TextureAspect::All,
                },
                wgpu::Extent3d {
                    width: self.targets.scene_w,
                    height: self.targets.scene_h,
                    depth_or_array_layers: 1,
                },
            );
        }
        // 2. Extracción bright → pyr[0] (media resolución)
        Self::run_pass(
            encoder,
            "bh-pass-bright",
            &self.targets.pyr_views[0],
            &self.bright_pipeline,
            &self.targets.bright_bg,
            true,
        );
        // 3. Pirámide Dual-Kawase downsample (pyr[0] → pyr[1] → pyr[2] → pyr[3])
        for lvl in 0..(BLOOM_LEVELS - 1) {
            Self::run_pass(
                encoder,
                "bh-pass-kawase-down",
                &self.targets.pyr_views[lvl + 1],
                &self.blur_down_pipeline,
                &self.targets.down_bgs[lvl],
                true,
            );
        }
        // 4. Pirámide Dual-Kawase upsample aditivo (pyr[3] → pyr[2] → pyr[1] → pyr[0])
        for step in 0..(BLOOM_LEVELS - 1) {
            let dst_lvl = (BLOOM_LEVELS - 2) - step;
            Self::run_pass(
                encoder,
                "bh-pass-kawase-up",
                &self.targets.pyr_views[dst_lvl],
                &self.blur_up_pipeline,
                &self.targets.up_bgs[step],
                false,
            );
        }
        // 5. Composición AgX/ACES + PSF multi-escala + dither → target_view
        Self::run_pass(
            encoder,
            "bh-pass-compose",
            target_view,
            &self.compose_pipeline,
            &self.targets.compose_bg,
            true,
        );
    }

    fn run_pass(
        encoder: &mut wgpu::CommandEncoder,
        label: &str,
        view: &wgpu::TextureView,
        pipeline: &wgpu::RenderPipeline,
        bind_group: &wgpu::BindGroup,
        clear: bool,
    ) {
        let load = if clear {
            wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT)
        } else {
            wgpu::LoadOp::Load
        };
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            label: Some(label),
            color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view,
                resolve_target: None,
                ops: wgpu::Operations {
                    load,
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
