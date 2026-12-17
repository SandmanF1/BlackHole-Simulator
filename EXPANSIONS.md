# EXPANSIONS.md — BlackHole/Alone (rama `rust`: Rust-First + `wgpu` + núcleo `wasm32`-safe)

Backlog de expansiones científicas, visuales y pedagógicas. El backlog histórico del prototipo legacy está archivado en `docs/plans/archive/2026-12-16-pre-rust-EXPANSIONS.md`. Referencia visual: `Example.jpg` (guía estética, no pretexto para relajar física).

## Prioridad alta (rigor físico) — Completado en `R4`–`R7`
1. ~~**Kerr 3D exacto (constantes de Carter):** geodésicas nulas y temporales `(r,θ,φ)` en Boyer–Lindquist, sombra asimétrica y encuadres fuera del plano ecuatorial; `a=0` idéntico a Schwarzschild. Eliminar la aproximación D1 del legacy.~~ *(Completado en **R3.3-fix3** y **R5.1** — `kerr3d.rs`)*
2. ~~**Disco Kerr físico completo:** flujo Page–Thorne/Novikov–Thorne dependiente de `a*` con torque nulo en ISCO; `Ω_Kerr`, `g` exacto con 4-velocidad circular y constantes del fotón; borde ISCO efectivo; `I_obs=g⁴I_em`, `T_obs=gT`; Planck por banda visible; transferencia radiativa emisión/absorción rigurosa.~~ *(Completado en **R6** — `kerr.rs`, `spectrum.rs`, LUT `Rgba32Float`)*
3. ~~**GRMHD offline:** pipeline reproducible con HARM3D/Athena++/BHAC (toro Fishbone–Moncrief magnetizado, EOS, `∇·B≈0`); exportación a snapshots 3D compactos (ρ, T/ε, u^μ, B); texturas 3D WGPU; post-proceso térmico (Planck); toggle GRMHD ↔ disco analítico; etiquetar límites ideal/no radiativo.~~ *(Completado en **R7.1–R7.6** — `bh-grmhd`, `.bhvol` `BHVOL001`/`BHVOL002`, `tools/hdf5_to_bhvol.py`; fase posterior abierta: sincrotrón/polarización)*
4. ~~**Validación numérica y referencia CPU:** convergencia de paso, conservación `E,L,Q`, fronteras críticas, path tracer/reference renderer offline + golden tests.~~ *(Completado en **R4** — `bh-ref-cpu`)*

## Prioridad media (imagen/tiempo/pedagogía) — Completado en `R5`–`R8`
5. ~~**Anillos de fotones n≥2 y precisión cerca de `b_crit`:** imágenes superiores finas, integrador adaptativo/error acotado, sin fuentes sintéticas.~~ *(Completado en **R5.2** — `rk45.rs`)*
6. ~~**Variabilidad temporal:** hotspots orbitantes, retardo de tiempo de vuelo de la luz, ensanchamiento Doppler, perfiles variables.~~ *(Completado en **R6.3**, **R7.5** y **R7.7** — dual-phase, hotspots, `LiveFluid2D` MUSCL-MC; opcional pendiente: jets relativistas)*
7. ~~**Observador/nave relativista completo:** marcos de cámara con 4-velocidad (aberración/Doppler), geodésicas temporales Kerr, empuje 4-aceleración, tensor de marea/geodésicas de desviación, tiempo propio vs coordenado.~~ *(Completado en **R5.3** — `tetrad.rs`)*
8. ~~**UI pedagógica y panel:** selector Schwarzschild/Kerr en vivo, panel Controles/Instrucciones/Parámetros, keybindings editables persistentes, cámara libre sin nave, presets de masa/calidad, overlays (`r_s`/`r_+`, fotones, ISCO, sombra), exportación de captura/telemetría.~~ *(Completado en **R3** y **R8.1**)*

## Prioridad de rendimiento WGPU, presets y catálogo (pendientes opcionales)
9. **Optimizaciones avanzadas de fluidez (parcialmente completado):** ~~LUTs Planck, texturas 3D GRMHD, bloom half-res, buffers/bind groups sin alloc por frame, `LiveFluid2D` 77 FPS 1080p~~; pendiente opcional: compute shaders por tiles, dynamic resolution, TAA/reproyección temporal, acumulación progresiva offline y GPU timing queries.
10. ~~**Presets de calidad y captura:** `Baja`/`Media`/`Alta`, capturas PNG reproducibles, fallback software y benchmarks nativos.~~ *(Completado en **R2**–**R3**)*
11. **Fondo y catálogo estelar:** ~~población espectral procedural (base)~~; pendiente opcional: catálogo offline Hipparcos/Gaia con extinción/banda galáctica lensada.
12. ~~**Publicación y entrega:** documentación técnica HTML v2 (`Documentación.html` R0–R8), benchmarks reproducibles y puente binario WASM `bh-web`.~~ *(Completado en **R8.1–R8.2**; opcional: guía de uso en aula y merge a rama `master`)*

--- Rust checkpoint ---
## Presets de Simulaciones
13. ~~**Presets astrofísicos y perfiles de configuración:** sistema de perfiles completos (agujero negro + disco + emisión + cámara/inclinación + calidad) definidos como datos puros en `bh-frontend-core` (`wasm32`-safe) con 9 presets integrados (`Schwarzschild Canónico`, `Límite de Thorne`, `Kerr Retrógrado`, `Kerr Extremal`, `Super-Extremal` excluido por Censura Cósmica Débil con mensaje educativo, `Binaria X Estelar / Cygnus X-1`, `Sgr A* RIAF/SANE`, `M87* EHT/MAD`, `Anillos de Fotones`), perfiles personalizados del usuario en JSON (`~/.config/blackhole-sim/profiles.json`), y degradación explícita si un preset GRMHD no encuentra su snapshot `.bhvol`.~~ *(Completado en **R8.3** — `crates/bh-frontend-core/src/presets.rs` + pestaña `Presets` en `bh-native`)*

---
*Mantener este archivo compacto: añadir nuevos ítems al final y archivar los cerrados; no mezclar backlog activo con evidencia histórica.*
