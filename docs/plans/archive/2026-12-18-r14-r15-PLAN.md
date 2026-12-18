# PLAN_R14_R15.md — Catálogo Estelar Real y Clases Astrofísicas con Jets Relativistas (BlackHole/Alone — rama `rust`)

Continuación directa tras completar el ciclo de refinamiento `R9`–`R13` (tag recomendado: `v2.0-rust-refined`).  
**Regla de oro:** Mantener intacta la física `f64` en `bh-physics`, la paridad del oráculo (`tests/fixtures/oracle-v1.json`) y la compilación `wasm32-unknown-unknown` de los crates núcleo (`bh-physics`, `bh-render`, `bh-frontend-core`, `bh-grmhd`, `bh-web`). Ningún crate núcleo puede usar `std::fs` ni `std::thread`.

---

## R14 — Catálogo Estelar Real con Lente Gravitacional Exacta (`.bhcat`)
**Objetivo:** Sustituir el fondo procedural limitado por un catálogo astronómico real (HYG v3 / Hipparcos / Gaia DR3) indexado espacialmente en GPU para conservar nitidez extrema incluso bajo fuerte magnificación gravitacional (anillos de Einstein e imágenes secundarias).

### [x] R14.1 — Pipeline offline y formato binario `.bhcat`
- **Archivos:** `tools/build_star_catalog.py` (nuevo), `crates/bh-render/src/star_catalog.rs` (nuevo, `wasm32`-safe).
- **Implementación:**
  - Definir el formato binario compacto `BHCAT001` (`#[repr(C)]`, *little-endian*, alineado para `bytemuck`):
    - **Cabecera (`BhCatHeader`, 32 B):** `magic = *b"BHCAT001"`, `star_count: u32`, `grid_res: u32` (p. ej. `64` por cara de cubemap), `min_mag: f32`, `max_mag: f32`, `flags: u32`, padding.
    - **Registro por estrella (`StarRecord`, 24 B o `32 B` alineado `vec4`):** dirección unitaria `(dir_x, dir_y, dir_z)`, magnitud visual aparente $m_V$, temperatura efectiva $T_{\text{eff}}$ en Kelvin (calculada desde índice `B-V` con la fórmula de Ballesteros si no viene dada) y flujo lineal precalculado.
    - **Índice espacial precomputado (grilla en cubemap `6 × grid_res × grid_res`):** tabla de celdas `(offset: u32, count: u32)` apuntando al arreglo de estrellas ya ordenadas por celda.
  - Implementar `tools/build_star_catalog.py` para convertir un CSV de HYG v3 (o subconjunto Gaia DR3 con $G < 11$) a `assets/catalog/stars_hyg.bhcat` (~2–4 MB), más un generador determinista mínimo embebido en Rust como *fallback* si el archivo externo no está presente.
- **Gate:** Tests unitarios en `bh-render` validando lectura de `BHCAT001`, unicidad de rangos `(offset, count)` y conservación de conteo de estrellas + `./verify-rust.sh` verde + commit `R14.1: formato binario BHCAT001, conversor offline y grilla espacial en cubemap`.

### [x] R14.2 — Búsqueda en GPU, colorimetría Planck y PSF nítida
- **Archivos:** `crates/bh-render/src/pipeline.rs`, `assets/shaders/scene.wgsl`, `crates/bh-frontend-core/src/settings.rs`.
- **Implementación:**
  - Subir los buffers `star_cells` (`storage, read`) y `star_records` (`storage, read`) en `bh-render` (100% compatible con WebGPU / `wasm32`).
  - En `assets/shaders/scene.wgsl`, cuando un rayo escapa al infinito con dirección asintótica $\hat{d}_\infty$:
    - Mapear $\hat{d}_\infty$ a su cara y celda `(face, u, v)` en el cubemap y consultar la vecindad $3 \times 3$ (evitando cortes en bordes de celda).
    - Evaluar la distancia angular $\Delta\theta$ a cada estrella de la celda y proyectarla con una PSF analítica nítida (núcleo gaussiano dependiente del tamaño angular del píxel + halo tenue) escalada por su flujo físico $10^{-0.4 (m_V - m_0)}$.
    - Consultar la **LUT de Planck** existente con $T_{\text{eff}}$ (aplicando corrimiento Doppler/aberración si el observador/nave tiene velocidad relativista).
  - Añadir selector en `settings.rs` y `bh-native`: `Fondo estelar: Catálogo real (.bhcat) | Procedural` + slider de exposición estelar y toggle de **banda galáctica difusa** opcional (mapa equirectangular ligero para polvo y estrellas no resueltas).
- **Gate:** Test de regresión GPU en `bh-native` con disco apagado verificando estrellas visibles, ausencia de `NaN`/`Inf`, 0 errores de validación `wgpu` y conservación de `black_frac` + `./verify-rust.sh` verde + commit `R14.2: renderizado de catálogo estelar real con lente gravitacional y LUT de Planck`.

---

## R15 — Jets Relativistas y Nuevas Clases Astrofísicas de Agujeros Negros
**Objetivo:** Incorporar un módulo físico de jets bipolares relativistas (mecanismo Blandford–Znajek) y ampliar el catálogo de presets de `R10` con las principales clases observacionales de agujeros negros.

### [x] R15.1 — Módulo volumétrico de Jet Relativista en `scene.wgsl`
- **Archivos:** `crates/bh-render/src/uniforms.rs`, `assets/shaders/scene.wgsl`, `crates/bh-frontend-core/src/settings.rs`, `crates/bh-native/src/app.rs`.
- **Implementación:**
  - Añadir parámetros de jet en `SceneUniforms` (respetando alineación 16 B y `offset_of!`):
    - `jet_enabled: u32`, `jet_lorentz_gamma: f32` ($\Gamma \in [1.5, 15.0]$), `jet_opening_angle: f32`, `jet_power_scale: f32`, `jet_spectral_alpha: f32` (índice espectral sincrotrón $\alpha \approx 0.6\text{–}0.8$).
  - Implementar en `scene.wgsl` la emisión volumétrica de dos chorros polares alineados con el eje de espín $\pm z$:
    - **Geometría parabólica/cónica:** embudo con radio $R_{\text{jet}}(z) = R_0 (1 + |z|/z_0)^p$ ($p \approx 0.5\text{–}0.7$) con estructura de vaina brillante (*limb-brightened*) y turbulencia advectada hacia afuera a velocidad $\beta = \sqrt{1 - 1/\Gamma^2}$ controlada por `t_sim`.
    - **Beaming Doppler relativista exacto:** calcular el ángulo $\psi$ entre la velocidad del jet $\vec{\beta}$ y la dirección local del fotón hacia el observador, aplicando:
      $$\delta = \frac{1}{\Gamma (1 - \beta \cos\psi)}, \qquad I_{\text{obs}} \propto \delta^{3+\alpha} I_{\text{em}}$$
      de modo que al orientar la cámara de lado se observen ambos chorros asimétricos (Cuásar) y al apuntar casi de frente hacia el polo el chorro entrante domine dramáticamente mientras el contrajet se desvanece (Blázar).
    - **Acoplamiento con el espín $a_*$:** escalar la potencia física base del jet con la eficiencia Blandford–Znajek ($\propto \Omega_H^2 \propto a_*^2 / r_+^2$), desactivándose de forma natural si $a_* = 0$.
- **Gate:** Test de regresión GPU comparando brillo del jet a inclinación lateral ($\theta_0 = 60^\circ$) vs. polar ($\theta_0 = 5^\circ$) verificando el aumento de flujo por *beaming* relativista y 0 `NaN`/`Inf` + `./verify-rust.sh` verde + commit `R15.1: módulo volumétrico de jets relativistas Blandford-Znajek con beaming Doppler`.

### [x] R15.2 — Catálogo ampliado de clases de agujeros negros
- **Archivos:** `crates/bh-frontend-core/src/presets.rs`, `crates/bh-native/src/app.rs`.
- **Implementación:**
  - Ampliar `SimulationPreset` (de `R10`) con soporte para `disk_enabled: bool`, `jet_params` y `star_catalog_mode`, añadiendo las siguientes clases astrofísicas listas para un clic:
    1. **Sin disco (lente gravitacional pura / errante):** disco apagado, catálogo estelar real activo, ideal para observar sombra pura, constelaciones deformadas y anillos de Einstein.
    2. **Supermasivo inactivo (Sgr A\* / M87\*):** $M \sim 4.3\times 10^6\text{–}6.5\times 10^9\,M_\odot$, flujo ópticamente delgado (RIAF/GRMHD sincrotrón), jet apagado (Sgr A\*) o moderado (M87\*).
    3. **Cuásar (QSO / AGN):** $M = 10^9\,M_\odot$, $a_* = 0.95$, disco interno muy caliente y luminoso, jet bipolar colimado ($\Gamma = 6.0$), inclinación $\theta_0 = 55^\circ$.
    4. **Blázar (tipo 3C 273 / OJ 287):** $M = 5\times 10^8\,M_\odot$, $a_* = 0.98$, jet relativista intenso ($\Gamma = 12.0$) apuntando casi directo a cámara ($\theta_0 = 5^\circ$), mostrando *beaming* extremo y contrajet suprimido.
    5. **Microcuásar (tipo GRS 1915+105):** $M = 12\,M_\odot$, $a_* = 0.95$, disco delgado de evolución rápida, jet fino ($\Gamma = 3.0$), inclinación $\theta_0 = 65^\circ$.
    6. *(Opcional)* **Disco Megamáser (tipo NGC 4258):** $M = 3.9\times 10^7\,M_\odot$, disco molecular delgado casi de canto ($\theta_0 = 86^\circ$) en modo falso color de microondas/radio etiquetado explícitamente.
  - Exponer selector agrupado por categoría en el panel `egui` con una breve nota física de 1 línea explicando qué caracteriza al objeto activo.
- **Gate:** Tests unitarios en `bh-frontend-core` validando todos los nuevos presets y su serialización JSON + `./verify-rust.sh --bench` verde + actualización de `progress.md` y `Documentación.html` + commit `R15.2: presets de Cuásar, Blázar, Microcuásar, Supermasivo y Sin disco`.

---

## Reglas de ejecución para el agente
1. Ejecutar en orden estricto: `R14.1 → R14.2 → R15.1 → R15.2`.
2. Usar siempre `./tools/cargo.sh` y validar `./verify-rust.sh` (0 warnings, `wasm32` OK) en cada commit.
3. Mantener el rendimiento en 1080p dentro del presupuesto de `R11` (registrar impacto en FPS del catálogo estelar y de los jets en `progress.md`).
4. Detenerse (**STOP**) tras `R14.2` para verificar visualmente los anillos de Einstein sobre el catálogo real antes de pasar a `R15`.