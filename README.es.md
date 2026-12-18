<p align="center">
  <a href="README.md">English</a> | <strong>Español</strong>
</p>

<h1 align="center">BlackHole Simulator</h1>

<p align="center">
  <strong>Motor nativo en Rust de trazado de rayos y visualización de agujeros negros relativistas</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Rust-Native-orange?logo=rust" alt="Rust" />
  <img src="https://img.shields.io/badge/Graphics-wgpu-blue" alt="wgpu" />
  <img src="https://img.shields.io/badge/Physics-Kerr%20Metric-black" alt="Métrica de Kerr" />
  <img src="https://img.shields.io/badge/License-GPLv3-blue.svg" alt="Licencia: GPL v3 o posterior" />
</p>

**BlackHole Simulator** es un simulador y motor de renderizado nativo en Rust para agujeros negros en rotación (métrica de Kerr). Combina trazado de rayos en tiempo real en GPU con `wgpu`, renderizado offline en CPU de doble precisión (`f64`), soporte de volúmenes GRMHD y captura PNG multirresolución.

## Características

- **Física relativista de Kerr:** integración de geodésicas, lente gravitacional, anillo de fotones, corrimiento/beaming Doppler, disco Novikov–Thorne/Page–Thorne y transformaciones exactas de intensidad `g⁴`.
- **Múltiples modos en vivo:** `Analítico` (disco de acreción Kerr), `GRMHD` (volúmenes `.bhvol` 3D/4D), `Fluido 2D` (solver hidrodinámico compresible) y `Prerenderizado` (CPU `f64`, perfiles `Exacto` y `Cinematográfico`).
- **Estilos visuales:** `Planck` científico, `Texturizado` artístico y `EHT` en falso color.
- **Fondo estelar real:** catálogo `.bhcat` con PSF lenteada y banda de polvo de la Vía Láctea J2000.
- **Jets relativistas:** jets bipolares Blandford–Znajek con beaming `δ^(3+α)` y 14 presets astrofísicos.
- **Post-procesado HDR:** tonemapping AgX/ACES, exposición EV, auto-exposición, pirámide de bloom y nitidez RCAS.
- **Captura multirresolución:** exportación PNG offscreen hasta 8K, autonumeración (`_001`, `_002`, ...) y exportación asíncrona de 1 frame en `Prerenderizado`.

## Requisitos

- Toolchain de Rust (estable, edición 2021)
- GPU compatible con Vulkan, Metal o DirectX 12 (para `wgpu`)

## Compilación y ejecución

```bash
git clone https://github.com/SandmanF1/BlackHole-Simulator-Simulator.git
cd BlackHole
cargo run --release -p bh-native
```

El repositorio incluye además un wrapper que mantiene los artefactos de Cargo fuera del repo por defecto:

```bash
./tools/cargo.sh run --release -p bh-native
./verify-rust.sh
```

## Modos y controles

| Modo | Motor | Precisión | Ideal para |
| :--- | :--- | :--- | :--- |
| **Analítico** | GPU (`wgpu`) | `f32` | Exploración interactiva del disco Kerr y ajuste en vivo |
| **GRMHD** | GPU (`wgpu`) | `f32` | Volúmenes relativistas `.bhvol` 3D/4D |
| **Fluido 2D** | Cómputo GPU (`wgpu`) | `f32` | Hidrodinámica 2D en vivo alrededor del agujero negro |
| **Prerenderizado · Exacto** | CPU | `f64` | Geodésicas de referencia y capturas de alta resolución |
| **Prerenderizado · Cinematográfico** | CPU | `f64` | Renderizado volumétrico 3D, dispersión y *bloom* |

| Control | Acción |
| :--- | :--- |
| `Clic izquierdo + arrastrar` | Orbitar la cámara |
| `WASD` / `Espacio` / `X` | Propulsión de nave / propulsión vertical (modo nave) |
| `Flechas` | Guiñada / cabeceo de cámara |
| `C` | Alternar cámara libre / nave |
| `P` | Pausar / reanudar |
| `R` | Reiniciar órbita |
| `1`–`4` | Presets orbitales |
| `L` / `G` | Alternar lente / gravedad |
| `O` | Alternar overlays |
| `F1` | Panel de control |
| `F2` | Ventana de ayuda |
| `Clic derecho` | Colocar sonda física |

## Estructura del proyecto

```text
BlackHole/
├── crates/                 # Workspace Rust (física, render, frontend, prerender CPU, GRMHD, nativo, web)
├── assets/                 # Shaders WGSL y datos del catálogo
├── docs/                   # Datos modulares, estilos y JS de la documentación HTML
├── tests/                  # Fixture del oráculo
├── tools/                  # Wrapper de Cargo y utilidades offline
├── Documentación.html      # Portal interactivo de documentación técnica
├── Cargo.toml              # Manifiesto del workspace (GPL-3.0-or-later)
├── README.md               # README en inglés
├── README.es.md            # README en español
├── LICENSE                 # Licencia Pública General de GNU v3.0
```

## Documentación técnica

Abre [`Documentación.html`](./Documentación.html) directamente en un navegador (100 % offline, sin servidor ni compilación). Contiene el núcleo físico, la arquitectura Rust, el pipeline de renderizado, la interfaz y el historial completo de cambios. Los módulos de datos viven en [`docs/`](./docs/).

## Licencia

Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1).

Este proyecto es software libre distribuido bajo la **Licencia Pública General de GNU v3.0 o posterior (GPL-3.0-or-later)**. Consulta el archivo [`LICENSE`](./LICENSE) para más detalles.

Este programa se distribuye con la esperanza de que sea útil, pero **SIN NINGUNA GARANTÍA**; ni siquiera la garantía implícita de COMERCIABILIDAD o IDONEIDAD PARA UN PROPÓSITO PARTICULAR. Consulta la Licencia Pública General de GNU para más detalles.
