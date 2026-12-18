<p align="center">
  <strong>English</strong> | <a href="README.es.md">Español</a>
</p>

<h1 align="center">BlackHole Simulator</h1>

<p align="center">
  <strong>Native Rust relativistic black hole ray-tracing &amp; visualization engine</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Rust-Native-orange?logo=rust" alt="Rust" />
  <img src="https://img.shields.io/badge/Graphics-wgpu-blue" alt="wgpu" />
  <img src="https://img.shields.io/badge/Physics-Kerr%20Metric-black" alt="Kerr Metric" />
  <img src="https://img.shields.io/badge/License-GPLv3-blue.svg" alt="License: GPL v3 or later" />
</p>

**BlackHole Simulator** is a native Rust simulator and rendering engine for rotating (Kerr) black holes. It combines real-time GPU ray-marching with `wgpu`, double-precision (`f64`) CPU offline rendering, GRMHD volume support, and multi-resolution PNG capture.

## Features

- **Relativistic Kerr physics:** geodesic integration, gravitational lensing, photon ring, Doppler shift/beaming, Novikov–Thorne/Page–Thorne accretion flow and exact `g⁴` intensity transformations.
- **Multiple live modes:** `Analítico` (Kerr accretion disk), `GRMHD` (3D/4D `.bhvol`), `Fluido 2D` (live compressible hydro solver) and `Prerenderizado` (CPU `f64`, profiles `Exacto` and `Cinematográfico`).
- **Visual styles:** scientific `Planck`, artistic `Texturizado`, and EHT false-color `EHT`.
- **Real starfield:** `.bhcat` catalog with lensed point-spread function and J2000 Milky Way dust band.
- **Relativistic jets:** Blandford–Znajek bipolar jets with `δ^(3+α)` beaming and 14 astrophysical presets.
- **HDR post-processing:** AgX/ACES tonemapping, exposure EV, auto-exposure, bloom pyramid and RCAS sharpening.
- **Multi-resolution capture:** offscreen PNG export from current viewport up to 8K, automatic numbering (`_001`, `_002`, ...), and asynchronous single-frame export in `Prerenderizado`.

## Requirements

- Rust toolchain (stable, edition 2021)
- GPU with Vulkan, Metal, or DirectX 12 support (for `wgpu`)

## Build & Run

```bash
git clone https://github.com/SandmanF1/BlackHole-Simulator-Simulator.git
cd BlackHole
cargo run --release -p bh-native
```

The repository also includes a wrapper that keeps Cargo artifacts outside the repo by default:

```bash
./tools/cargo.sh run --release -p bh-native
./verify-rust.sh
```

## Modes & Controls

| Mode | Backend | Precision | Best for |
| :--- | :--- | :--- | :--- |
| **Analítico** | GPU (`wgpu`) | `f32` | Interactive Kerr disk exploration and live tuning |
| **GRMHD** | GPU (`wgpu`) | `f32` | `.bhvol` 3D/4D relativistic volumes |
| **Fluido 2D** | GPU compute (`wgpu`) | `f32` | Live 2D hydrodynamics around the black hole |
| **Prerenderizado · Exacto** | CPU | `f64` | Reference geodesics, high-resolution stills |
| **Prerenderizado · Cinematográfico** | CPU | `f64` | Volumetric 3D rendering, scattering and bloom |

| Input | Action |
| :--- | :--- |
| `Left drag` | Orbit camera |
| `WASD` / `Space` / `X` | Ship thrust / vertical thrust (ship mode) |
| `Arrow keys` | Camera yaw / pitch |
| `C` | Toggle free / ship camera |
| `P` | Pause / resume |
| `R` | Restart orbit |
| `1`–`4` | Orbit presets |
| `L` / `G` | Lens / gravity toggles |
| `O` | Toggles overlays |
| `F1` | Control panel |
| `F2` | Help window |
| `Right click` | Place physics probe |

## Project Structure

```text
BlackHole/
├── crates/                 # Rust workspace (physics, render, frontend, CPU prerender, GRMHD, native, web)
├── assets/                 # WGSL shaders and catalog data
├── docs/                   # Modular HTML documentation data, styles and JS
├── tests/                  # Oracle fixture
├── tools/                  # Cargo wrapper and offline helpers
├── Documentación.html      # Interactive technical documentation portal
├── Cargo.toml              # Workspace manifest (GPL-3.0-or-later)
├── README.md               # English README
├── README.es.md            # Spanish README
├── LICENSE                 # GNU General Public License v3.0
```

## Technical Documentation

Open [`Documentación.html`](./Documentación.html) directly in a browser (100% offline, no server or build step). It contains the physics core, Rust architecture, rendering pipeline, interfaces and complete changelog. Data modules live in [`docs/`](./docs/).

## License

Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1).

This project is free software licensed under the **GNU General Public License v3.0 or later (GPL-3.0-or-later)**. See [`LICENSE`](./LICENSE) for details.

This program is distributed in the hope that it will be useful, but **WITHOUT ANY WARRANTY**; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.
