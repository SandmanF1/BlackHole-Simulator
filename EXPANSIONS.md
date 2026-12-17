# EXPANSIONS.md — BlackHole/Alone (Web actual Physics / Render WebGPU / Frontend WASM)

Backlog activo tras el refactor Web (W0–W4); los ítems de rigor físico y rendimiento alimentarán la migración final Rust+WGPU pospuesta en `docs/plans/archive/2026-12-16-pre-web-refactor-PLAN.md`. El backlog histórico del prototipo legacy está archivado en `docs/plans/archive/2026-12-16-pre-rust-EXPANSIONS.md` (no leer completo; consultar solo un ítem concreto si se porta). Referencia visual: `Example.jpg` (guía estética, no pretexto para relajar física).

## Prioridad alta (rigor físico)
1. **Kerr 3D exacto (constantes de Carter):** geodésicas nulas y temporales `(r,θ,φ)` en Boyer–Lindquist, sombra asimétrica y encuadres fuera del plano ecuatorial; `a=0` idéntico a Schwarzschild. Eliminar la aproximación D1 del legacy.
2. **Disco Kerr físico completo:** flujo Page–Thorne/Novikov–Thorne dependiente de `a*` con torque nulo en ISCO; `Ω_Kerr`, `g` exacto con 4-velocidad circular y constantes del fotón; borde ISCO efectivo; `I_obs=g⁴I_em`, `T_obs=gT`; Planck por banda visible; transferencia radiativa emisión/absorción rigurosa.
3. **GRMHD offline:** pipeline reproducible con HARM3D/Athena++/BHAC (toro Fishbone–Moncrief magnetizado, EOS, `∇·B≈0`); exportación a snapshots 3D compactos (ρ, T/ε, u^μ, B); texturas 3D WGPU; post-proceso térmico (Planck) y sincrotrón/polarización como fase posterior; toggle GRMHD ↔ disco analítico; etiquetar límites ideal/no radiativo.
4. **Validación numérica y referencia CPU:** convergencia de paso, conservación `E,L,Q`, fronteras críticas, path tracer/reference renderer offline + golden tests; comparación con literatura y con `Example.jpg` solo como guía visual.

## Prioridad media (imagen/tiempo/pedagogía)
5. **Anillos de fotones n≥2 y precisión cerca de `b_crit`:** imágenes superiores finas, integrador adaptativo/error acotado, sin fuentes sintéticas.
6. **Variabilidad temporal:** hotspots orbitantes, retardo de tiempo de vuelo de la luz, ensanchamiento Doppler, perfiles variables; opcional jets si Kerr lo habilita.
7. **Observador/nave relativista completo:** marcos de cámara con 4-velocidad (aberración/Doppler), geodésicas temporales Kerr, empuje 4-aceleración, tensor de marea/geodésicas de desviación, tiempo propio vs coordenado.
8. **UI pedagógica y panel:** selector Schwarzschild/Kerr en vivo, panel Controles/Instrucciones/Parámetros, keybindings editables persistentes, cámara libre sin nave, presets de masa/calidad, overlays (r_s, fotones, ISCO, disco, sombra), exportación de captura/telemetría.

## Prioridad de rendimiento WGPU y calidad
9. **Optimizaciones de fluidez:** compute shaders por tiles, LUTs Planck/transferencia, texturas de nubes/GRMHD, LOD/mipmaps/empty-space skipping, dynamic resolution, TAA/reproyección temporal, acumulación progresiva, bloom half-res, buffers/bind groups sin alloc por frame, GPU timing; targets 60 fps 1080p interactivo.
10. **Presets de calidad y captura:** `Interactivo` / `Científico` / `Captura`; capturas reproducibles offline; fallback claro si WebGPU no está disponible; modo nativo opcional para benchmarks.
11. **Fondo y catálogo estelar:** población espectral procedural (base) y catálogo offline Hipparcos/Gaia opcional con extinción/banda galáctica lensada.
12. **Publicación y entrega:** build web offline, documentación técnica HTML v2, benchmarks reproducibles, guía de uso en aula.

---
*Mantener este archivo compacto: añadir nuevos ítems al final y archivar los cerrados; no mezclar backlog activo con evidencia histórica.*
