# PLAN.md — BlackHole/Alone — Motor Científico Rust-First (`wgpu` + núcleo `wasm32`-safe)

> **Plan maestro ejecutable de la rama `rust` (2026-12-16).** La versión Web (W0–W4) permanece intacta en `master@48bd6d0`. En esta rama se construye el motor científico nativo en Rust desde cero con paridad verificada antes de añadir física nueva, conservando los 3 crates núcleo (`bh-physics`, `bh-render`, `bh-frontend-core`) agnósticos a plataforma y compilables a `wasm32-unknown-unknown`.

## 0. Metadatos y línea base

| Campo | Valor |
|---|---|
| Proyecto | `BlackHole/Alone` — simulación relativista Schwarzschild/Kerr + GRMHD |
| Rama / Estado | `rust` — **ACTIVO (Bloque B: `R5` cerrado; siguiente: `R6.1`)** |
| Baseline congelada | `baa1cdf` / `master@48bd6d0` (32 suites JS + oráculo `12/212`) |
| Fixture de paridad | `tests/fixtures/oracle-v1.json` (12 casos / 212 semillas, `sha256=326873a797207a0d80a1346577ac4e205438d9f6e2e101f3e31d8ecff8b1bc94`) |
| Métricas sonda visual (780×580) | `frac ≈ 0.0401`, borde `[324, 455]`, disco `0.5380`, spin ratio `3.58` |
| Wrapper Cargo | `./tools/cargo.sh` (`CARGO_TARGET_DIR=~/.cache/blackhole-sim-target`) |
| Verificación global | `./verify-rust.sh` (`check`, `test`, `clippy -D warnings`, `wasm32` sobre `bh-web`) |
| Stack pineado | `wgpu 30.0.2`, `winit 0.30.13`, `egui 0.38.1`, `egui-wgpu 0.38.1`, `bytemuck 1.25.2`, `rayon 1.12.0`, `clap 4.6.10`, `serde 1.0.230`, `serde_json 1.0.157` |

---

## 1. Arquitectura y reglas de frontera (invariantes)

```text
crates/
  bh-physics/        # Puro Rust (f64). 0 deps de OS/GPU/red. Nativo + wasm32.
  bh-render/         # Motor wgpu + WGSL (5 pasadas HDR + texturas 3D). Sin winit ni std::fs.
  bh-frontend-core/  # Estado puro de UI/cámara/keymap/settings/panel/hooks (absorbe wasm/frontend).
  bh-ref-cpu/        # SOLO NATIVO: Path-tracer/integrador CPU (f64 + rayon) para golden images.
  bh-grmhd/          # Ingesta HDF5 (nativo, R7) -> .bhvol; lector en memoria wasm-safe.
  bh-native/         # SOLO NATIVO: Binario principal (winit + egui-wgpu + CLI --probe/--render).
  bh-web/            # Stub/adaptador wasm32: verifica en cada hito que los 3 crates core compilan a WASM.
assets/
  shaders/           # Única fuente de verdad: {scene,bright,blur,compose}.wgsl (include_str!).
```

### Contratos estrictos (no negociables)
1. **Frontera de crates:** `bh-physics` no depende de ningún otro crate del workspace; `bh-render` solo puede depender de `bh-physics` (structs/constantes); `bh-frontend-core` no depende de `wgpu` ni de `winit`; `bh-physics`, `bh-render` y `bh-frontend-core` **nunca** usan `std::fs`, `std::thread` ni `std::time::Instant` (el tiempo/`dt` entra por parámetro).
2. **ABI binario hacia GPU:** Todo struct compartido `bh-physics` → `bh-render` lleva `#[repr(C)]` + `bytemuck::{Pod, Zeroable}`, con padding explícito verificado por tests estáticos (`size_of`, offsets alineados a 16 bytes según reglas de `uniform` en WGSL; nunca `vec3<f32>` sin padding).
3. **Dependencias limpias (`rustc 1.100.1`):** Añadir dependencias al `Cargo.toml` de cada crate solo en el hito donde se usan; prohibido silenciar warnings masivamente con `#![allow(...)]`. Mantener una sola versión de `wgpu` (`30.0.2`) en `Cargo.lock`.
4. **Todos los comandos Cargo vía `./tools/cargo.sh`:** Nunca ejecutar `cargo` directo dentro de una ruta con `:`.
5. **Integridad de pruebas:** Nunca relajar tolerancias del oráculo, nunca usar `|| true`, nunca modificar `tests/fixtures/oracle-v1.json` para forzar un verde. Si una prueba falla, se corrige el código o se escala según la Sección 2.

---

## 2. Protocolo de ejecución autónoma y Puertas de Parada

### Bucle estándar por sub-hito (`R<fase>.<subtarea>`)
1. Leer solo los archivos fuente estrictamente necesarios del sub-hito (usar `grep`/lectura quirúrgica; no volcar históricos completos).
2. Implementar el sub-hito y sus tests unitarios/de regresión dentro de las fronteras de crates permitidas.
3. Ejecutar `./verify-rust.sh` + los comandos de verificación específicos del sub-hito.
4. Actualizar `progress.md` (1–3 líneas: cambio, verificación y lección nueva) y marcar el sub-hito como completado (`[x]`) en este `PLAN.md`.
5. Hacer commit atómico: `R<x>.<y>: <resumen corto>`.
6. Continuar automáticamente al siguiente sub-hito hasta alcanzar un **Checkpoint** o disparar una **Puerta de Parada**.

### Puertas de Parada obligatorias (DETENERSE y reportar al usuario)
Si ocurre cualquiera de estos casos, **detener la ejecución**, no aplicar workarounds sucios ni relajar contratos, y entregar un reporte compacto (archivo, error exacto, causa probable, opciones):
- **STOP-1 (Divergencia de oráculo en R1):** Diferencia `|Δ| > 1e-12` contra `oracle-v1.json` que no corresponda a un error obvio de port (p. ej. discrepancia sistemática de `libm` en funciones trascendentes o de formato/orden en `canonicalState`).
- **STOP-2 (Fallo de adaptador headless o deriva visual en R2):** `bh-native --probe` no encuentra adaptador Vulkan/software en el entorno, falla validación `wgpu`/`naga`, o las métricas a 780×580 se desvían fuera de tolerancia respecto a `frac=0.0401`, borde `[324, 455]`, disco `0.5380`, spin `3.58`.
- **STOP-3 (Checkpoint fin de Bloque A — tras `R3.3`):** Detenerse al completar `R3.3` para revisión conjunta de arquitectura, benchmark Nativo vs Web y luz verde antes de abrir el Bloque B científico (`R4`–`R7`).
- **STOP-4 (Dependencias nativas externas o decisiones físicas en Bloque B):** Cualquier necesidad de librería C externa del sistema (p. ej. `libhdf5` en R7) o ambigüedad física en ecuaciones/convenciones de signos (Boyer–Lindquist, Page–Thorne, unidades geométricas $G=c=1$).
- **STOP-5 (Bucle de bloqueo):** Si el mismo fallo de compilación o test persiste tras 3 intentos reales de diagnóstico.

---

## 3. Hoja de ruta detallada (`R0`–`R8`)

### Bloque A — Paridad exacta y aplicación nativa (`R0`–`R3`) — *Ejecución autónoma hasta `R3.3`*

#### R0 — Workspace y oráculo *(CERRADO)*
- [x] `tests/fixtures/oracle-v1.json`, `tools/cargo.sh`, workspace de 7 crates, `wgpu 30.0.2` único, `assets/shaders/*.wgsl`, `./verify-rust.sh` verde.

#### R1 — `bh-physics`: paridad numérica `f64` (13 módulos de `src/physics/`)
> Regla: portar la física **exacta** de `src/physics/*.js` (sin adelantar Kerr 3D ni Page–Thorne). Validar contra `tests/fixtures/oracle-v1.json`.

- [x] **R1.1 — Base matemática y determinismo (`units`, `config`, `rng`, `vec`, `checks`)**
  - Portar a `crates/bh-physics/src/{units,config,rng,vec,checks}.rs`.
  - Garantizar paridad bit-a-bit del PRNG (`rng`) con JS para las semillas del fixture (verificar aritmética de enteros/unsigned 32-bit igual a JS `>>> 0`, `Math.imul`, etc.).
  - Tests unitarios: invariantes vectoriales, unidades físicas, validación de dominios (`checks`) y secuencia determinista del PRNG.
  - **Gate:** `./verify-rust.sh` verde; tests de `rng` coinciden con JS.

- [x] **R1.2 — Métricas, integrador y espectro (`gravity`, `kerr`, `integrator`, `spectrum`)**
  - Portar `src/physics/{gravity,kerr,integrator,spectrum}.js` a `crates/bh-physics/src/`.
  - Cubrir fronteras exactas: `r = r_s`, `b = b_crit`, `a = 0` idéntico a Schwarzschild, ausencia de `NaN`/`Infinity`, dominios inválidos.
  - Tests unitarios por módulo portando las aserciones de `tests/physics/`.
  - **Gate:** `./verify-rust.sh` verde; 0 `NaN`/`Inf` en barrido de fronteras.

- [x] **R1.3 — Estado, observador, nave, simulación y oráculo cruzado (`state`, `observables`, `ship`, `sim`)**
  - Portar `src/physics/{state,observables,ship,sim}.js` y el formato determinista `canonicalState` + hash SHA-256.
  - Escribir test de integración `crates/bh-physics/tests/oracle_parity.rs` que cargue `tests/fixtures/oracle-v1.json` y verifique los **12 casos / 212 semillas**:
    - Paridad numérica: `|Δ| ≤ 1e-12` (o relativa `≤ 1e-12`) en todos los campos escalares/vectoriales del `canonicalState`.
    - Doble replay con misma semilla → hash SHA-256 idéntico; semillas distintas divergen.
    - Fronteras: `ticks = 0`, `seconds = 0`, captura idempotente, sin entidades residuales.
  - **Gate:** `./verify-rust.sh` verde con `oracle_parity` 12/212 pasando (si falla > `1e-12`, activar **STOP-1**).

#### R2 — `bh-render`: pipeline `wgpu` 5 pasadas HDR y sonda headless
> Regla: reutilizar `assets/shaders/{scene,bright,blur,compose}.wgsl` sin reescribir la física del shader.

- [x] **R2.1 — Uniforms `#[repr(C)]`, cámara y contratos WGSL**
  - Definir en `crates/bh-render/src/uniforms.rs` los structs `#[repr(C)]` (`bytemuck::Pod + Zeroable`) que emparejan exactamente el layout de `assets/shaders/*.wgsl`.
  - Portar `src/render/camera.js` a `bh-render` (o `bh-physics`/`bh-frontend-core` según frontera) sin dependencias de plataforma.
  - Tests de layout (`size_of`, offsets de campos) y validación de compilación de los 4 shaders WGSL con `wgpu`/`naga`.
  - **Gate:** `./verify-rust.sh` verde (incluyendo `wasm32`).

- [x] **R2.2 — Pipeline HDR de 5 pasadas y readback offscreen en `bh-render`**
  - Implementar `Renderer` en `bh-render`: pasadas `scene (rgba16float)` → `bright` → `blur H` → `blur V` → `compose (ACES)` hacia cualquier `TextureView` (swapchain o target offscreen).
  - Implementar soporte de redimensionado dinámico, presets de calidad y readback `copy_texture_to_buffer` para métricas de sonda y captura RGBA8/PNG.
  - Mantener `bh-render` 100% libre de `winit` y `std::fs`.
  - **Gate:** `./verify-rust.sh` verde (incluyendo `wasm32`).

- [x] **R2.3 — Sonda headless `bh-native --probe` y paridad visual**
  - Implementar en `bh-native` inicialización `wgpu` headless (GPU Vulkan y fallback a adaptador software/Lavapipe con bandera `--software` o automático si no hay GPU) y cálculo de métricas idénticas a `tools/cdp-probe.mjs`: `black-frac`, centroide, borde `[x_min, x_max]`, `bg-max`, flujo disco, ratio spin y exportación PNG (`--out`).
  - Ejecutar `bh-native --probe` a 780×580 (y 1080p) y comparar contra baseline: `frac ≈ 0.0401`, borde `[324, 455]`, disco `0.5380`, spin ratio `3.58`.
  - Añadir prueba de regresión automatizada del probe (marcada apropiadamente si requiere adaptador gráfico en CI, pero ejecutada obligatoriamente en verificación local).
  - **Gate:** `./verify-rust.sh` verde + `bh-native --probe` dentro de tolerancia sin errores de validación `wgpu` (si falla, activar **STOP-2**).

#### R3 — Aplicación nativa interactiva y cierre del Bloque A
- [x] **R3.1 — `bh-frontend-core`: consolidación de estado de UI**
  - Absorber y refinar en `crates/bh-frontend-core` la lógica Rust ya existente en `wasm/frontend/src/lib.rs` (`hooks`, `keymap`, `settings`, `panel`, `input`) + estado de cámara/presets/nave vs cámara libre.
  - Mantener serialización limpia (sin depender de DOM ni de JS) y portar tests de `tests/frontend/`.
  - **Gate:** `./verify-rust.sh` verde (incluyendo `wasm32`).

- [x] **R3.2 — Ventana nativa (`winit` + `egui-wgpu`) en `bh-native`**
  - Implementar bucle de eventos `winit 0.30`, superficie `wgpu`, renderizador `bh-render` y capa UI `egui-wgpu 0.38`:
    - Panel de parámetros físicos (masa, espín `a*`, modo Schwarzschild/Kerr, calidad, toggles de lente/gravedad/disco/redshift).
    - Panel de controles/instrucciones, keybindings editables con persistencia local (JSON en disco solo en `bh-native`), selector cámara libre / nave, telemetría en vivo (FPS, frame-time ms, `r/r_s`, velocidad, dilatación temporal), captura PNG.
  - Verificar ausencia de pánicos al redimensionar ventana o minimizar (`width/height == 0`).
  - **Gate:** `./verify-rust.sh` verde; prueba de humo en ejecución real o `--frames N --headless` + benchmark de frame-time en release (`--release`) a 780×580 y 1920×1080.

- [x] **R3.3 — Limpieza de legado JS en rama `rust` y benchmark comparativo (CHECKPOINT STOP-3)**
  - Retirar de la rama `rust` los archivos JS/WebGL/WASM-legacy obsoletos que ya fueron sustituidos (conservando `tests/fixtures/oracle-v1.json`, `assets/`, `docs/`, `EXPANSIONS.md`, `PLAN.md`, `progress.md` y referencia visual `Example.jpg`).
  - Actualizar `verify-rust.sh` (añadir check de `cargo tree -d` para vigilar unicidad de `wgpu` y modo benchmark `--bench`).
  - Registrar en `progress.md` tabla comparativa de rendimiento (FPS / ms por frame en 780×580 y 1080p) frente a la rama Web.
  - **Gate:** `./verify-rust.sh` 100% verde, `git status` limpio tras commit `R3.3`. **DETENERSE AQUÍ (STOP-3)** y reportar al usuario para revisión antes del Bloque B.

---

### Bloque B — Rigor científico, referencia `f64` y GRMHD (`R4`–`R7`)

#### R4 — `bh-ref-cpu`: motor de referencia offline `f64` y suite de validación
- [x] **R4.1 — Integrador CPU multihilo (`rayon`, `f64`) y exportador *golden***
  - Trazador de rayos de referencia en `bh-ref-cpu` ejecutando directamente las ecuaciones `f64` de `bh-physics` (sin aproximaciones de GPU).
  - Salida a imagen HDR/EXR (o binario f32) + PNG tonemappeado y métricas numéricas por píxel (error $L_2 / L_\infty$ contra `bh-render`).
- [x] **R4.2 — Suite de convergencia y conservación**
  - Tests de orden de convergencia al refinar paso ($\Delta\lambda \to \Delta\lambda/2 \to \Delta\lambda/4$).
  - Verificación cuantitativa de deriva en condición nula $g_{\mu\nu}k^\mu k^\nu = 0$, energía $E$, momento angular $L_z$, constante de Carter $Q$ y comportamiento en fronteras críticas ($r_+$, $r_{\text{ph}}$, $b_{\text{crit}}$).
  - **Gate:** `./verify-rust.sh` verde; suite `bh-ref-cpu` documentada con tablas de error en `progress.md`.

#### R5 — Kerr 3D exacto, anillos de fotones $n \ge 2$ y observador relativista
- [x] **R5.1 — Geodésicas Kerr 3D exactas en Boyer–Lindquist (`bh-physics`)**
  - Geodésicas nulas y temporales $(r, \theta, \phi, t)$ con constantes de Carter $(E, L_z, Q)$ en `f64`; eliminar aproximación legacy D1.
  - Verificación estricta: $a = 0$ idéntico a Schwarzschild dentro de tolerancia; sombra asimétrica dependiente de inclinación $\theta_0$ y espín $a_*$.
- [x] **R5.2 — Integrador adaptativo (RK45 / Cash–Karp) y anillos de fotones $n \ge 2$**
  - Control de error acotado cerca de $b_{\text{crit}}$, manejo numérico seguro de polos ($\theta \to 0, \pi$) y horizonte $r_+$.
  - Resolución física de imágenes de orden superior ($n \ge 2$) sin fuentes sintéticas; validación de la versión GPU (`f32` en `assets/shaders/scene.wgsl`) contra los *golden renders* de `bh-ref-cpu` (`f64`).
- [x] **R5.3 — Tétrada completa del observador / nave relativista**
  - Marco ortonormal (ZAMO / comóvil con 4-velocidad) con aberración relativista y corrimiento Doppler exacto.
  - Geodésicas temporales Kerr, empuje por 4-aceleración, tensor de marea (ecuación de desviación geodésica) y relojes de tiempo propio $\tau$ vs coordenado $t$.
  - **Gate:** `./verify-rust.sh` verde; validación `bh-ref-cpu` (`f64`) vs `bh-render` (`f32`) acotada y documentada.

#### R6 — Disco Kerr físico (Page–Thorne / Novikov–Thorne + transferencia radiativa)
- [x] **R6.1 — Perfil físico Page–Thorne / Novikov–Thorne en `bh-physics`**
  - Flujo radiativo dependiente de $a_*$ con condición de torque nulo en el ISCO ($r_{\text{ISCO}}(a_*)$), velocidad angular $\Omega_{\text{Kerr}}$ y factor de corrimiento exacto $g = (k_\mu u^\mu_{\text{obs}})/(k_\nu u^\nu_{\text{em}})$ usando 4-velocidad circular y constantes del fotón.
  - Ley de transformación de intensidad $I_{\text{obs}} = g^4 I_{\text{em}}$ y temperatura $T_{\text{obs}} = g T_{\text{em}}$; integración de cuerpo negro de Planck en banda visible (CIE XYZ → sRGB lineal).
- [x] **R6.2 — LUTs `f64` → GPU y transferencia radiativa emisión/absorción**
  - Precalcular perfiles radiales/espectrales en `f64` desde `bh-physics` y subirlos como texturas 1D/2D a `bh-render` sin sacrificar rigor científico:
    - **Separación cromaticidad/intensidad (`Rgba32Float`, 1024–2048 muestras, ~16–32 KB en L1):** almacenar el color espectral normalizado (o `Rgba32Float`) y aplicar la ley física de intensidad $I_{\text{obs}} = g^4 I_{\text{em}}$ de forma analítica en el shader. Con `Rgba32Float`, realizar la interpolación lineal manualmente mediante dos `textureLoad` + `mix` en WGSL para mantener compatibilidad total con `wasm32` sin depender de la extensión opcional `FLOAT32_FILTERABLE`.
    - **Eje logarítmico amplio en temperatura:** indexar la LUT por $\ln(T)$ cubriendo $[300\text{ K}, 10^7\text{ K}]$ para que ningún fotón con corrimiento Doppler extremo ($g \ll 1$ o $g \gg 1$) se recorte prematuramente.
    - **Test de error acotado + paridad de sonda:** test unitario verificando error relativo máximo $< 10^{-3}$ de la LUT interpolada frente a la integral exacta de Planck en `f64` sobre todo el rango $[300\text{ K}, 10^7\text{ K}]$, más `bh-native --probe` conservando disco y spin ratio dentro de tolerancia.
  - Transferencia radiativa rigurosa (emisión y absorción óptica) a lo largo de la geodésica.
- [x] **R6.3 — Variabilidad temporal**
  - *Hotspots* orbitantes con retardo de tiempo de vuelo de la luz ($\Delta t_{\text{coord}}$), ensanchamiento Doppler y perfiles temporales variables (opcional: chorros relativistas si Kerr y parámetros lo habilitan).
  - **Gate:** `./verify-rust.sh` verde; comparación física contra literatura y referencia CPU `bh-ref-cpu`.

#### R7 — Pipeline GRMHD offline (`bh-grmhd`) y volúmenes 3D `wgpu`
- [x] **R7.1 — Formato compacto `.bhvol` y herramienta de ingesta offline** *(activar STOP-4 si requiere decisión sobre HDF5 C-lib vs conversor Python)*
  - Especificar formato binario `.bhvol`: cabecera con métrica ($a_*$), tipo de malla (esférica-logarítmica / Boyer–Lindquist / Kerr–Schild), metadatos de EOS, diagnóstico de $\nabla \cdot B \approx 0$ y etiquetas explícitas de régimen (GRMHD ideal / no radiativo) + campos $\rho, T/\varepsilon, u^\mu, B$ empaquetados en `f16`.
  - Conversor reproducible desde salidas de HARM3D / Athena++ / BHAC (toro Fishbone–Moncrief magnetizado) + fixture sintético determinista para tests.
- [x] **R7.2 — Lector en memoria (`wasm32`-safe) y texturas 3D en `bh-render`**
  - Subir volúmenes `.bhvol` a texturas 3D `wgpu` (`Rgba16Float`), con ray-marching volumétrico relativista sobre las geodésicas Kerr (post-proceso térmico Planck en primera fase; sincrotrón/polarización en fase posterior).
- [x] **R7.3 — Toggle en vivo GRMHD ↔ disco analítico**
  - Selector en `bh-native` (y expuesto en `bh-frontend-core`) para alternar en vivo entre volumen GRMHD y disco Page–Thorne, mostrando siempre la etiqueta de límites físicos del snapshot cargado.
  - **Gate:** `./verify-rust.sh` verde; render GRMHD validado en sonda headless y `bh-ref-cpu`.
- [x] **R7.4 — Base de control temporal + paridad de beaming Doppler GRMHD**
  - Corrección de signo Doppler GRMHD (`1 + β (n̂·e_φ)`), enum `DiskEvolutionMode`, slider logarítmico `time_speed_m_per_s` (`0–500 M/s`) con conversión física y test de paridad de beaming.
- [x] **R7.5 — Opción 1: Evolución cinemática dual-phase y hotspots (`KinematicAnalytic`)**
- [x] **R7.6 — Opción 2: Reproducción GRMHD 4D multi-frame, presets MRI y cargador `.bhvol` (`Grmhd4D`)**
- [ ] **R7.7 — Opción 3: Solver hidrodinámico 2D en Compute Shaders WGSL (`LiveFluid2D`)**

---

### Bloque C — Pedagogía, puente Web opcional y cierre documental (`R8`)

- [ ] **R8.1 — Overlays pedagógicos y puente binario `bh-web`**
  - Overlays conmutables: radio de horizonte ($r_s / r_+$), esfera de fotones, ISCO, contorno analítico de sombra y telemetría exportable (CSV/JSON).
  - Exponer en `bh-web` la interfaz WASM mínima sobre `bh-physics` + `bh-render` + `bh-frontend-core` para permitir merge opcional con la rama Web (`master`).
- [ ] **R8.2 — Sincronización documental y cierre**
  - Actualizar `Documentación.html` (`docs/data-*.js`, `docs/changelog.js`), `AGENTS.md`, `EXPANSIONS.md` y `progress.md`.
  - Verificación final integral: `./verify-rust.sh`, `bh-native --probe` (780×580 y 1080p), `bh-ref-cpu` suite, `git status` limpio.