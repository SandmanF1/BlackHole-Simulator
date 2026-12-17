//! Motor de físicas relativistas puro (f64).
//!
//! Sin dependencias de OS, GPU, red ni I/O; compila a nativo y `wasm32-unknown-unknown`.
//! La paridad completa con `src/physics/` llega en el hito R1.

use bytemuck::{Pod, Zeroable};

/// Contrato binario mínimo de parámetros de métrica compartidos con `bh-render`.
#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Pod, Zeroable)]
pub struct MetricHeader {
    /// Masa geométrica M (G = c = 1).
    pub mass: f32,
    /// Parámetro de espín adimensional a* = a / M en (-1, 1).
    pub spin: f32,
    /// Radio de Schwarzschild r_s = 2M.
    pub rs: f32,
    /// Padding explícito para alineación de 16 bytes en uniforms WGSL.
    pub _pad: f32,
}

impl Default for MetricHeader {
    fn default() -> Self {
        Self {
            mass: 1.0,
            spin: 0.0,
            rs: 2.0,
            _pad: 0.0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::mem::size_of;

    #[test]
    fn metric_header_layout_is_16_bytes() {
        assert_eq!(size_of::<MetricHeader>(), 16);
        let h = MetricHeader::default();
        assert_eq!(h.mass, 1.0);
        assert_eq!(h.rs, 2.0);
    }
}
