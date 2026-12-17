# PLAN_R9_R13.md — Ciclo de Refinamiento (BlackHole/Alone — rama `rust`)

Continuación directa tras completar el plan maestro `R0`–`R8` (tag recomendado: `v1.0-rust-core`).  
**Regla de oro:** Ninguna tarea de este ciclo puede relajar la precisión científica de `bh-physics` (`f64`), alterar la paridad del oráculo (`tests/fixtures/oracle-v1.json`) ni romper la compilación `wasm32-unknown-unknown` de los crates núcleo (`bh-physics`, `bh-render`, `bh-frontend-core`, `bh-grmhd`, `bh-web`).

---

## Paso 0 — Punto de control inmutable
Antes de iniciar `R9`:
```bash
git tag -a v1.0-rust-core -m "Plan maestro R0-R8 completo"
./verify-rust.sh
```
Verificar visualmente en `bh-native` el perfil delgado `H/R = 0.025` de `R7.7-fix4`.

---

## R9 — Acabado cinematográfico Panel (c) y óptica HDR (Doppler + beaming completos)
**Objetivo:** Alcanzar el acabado visual de `Example.jpg` (panel c) conservando intactos $T_{\text{obs}} = g T_{\text{em}}$ e $I_{\text{obs}} = g^4 I_{\text{em}}$. Todo contenido en `bh-render` y `bh-frontend-core`.

### [x] R9.1 — Tonemapping AgX + exposición HDR
- **Archivos:** `assets/shaders/compose.wgsl`, `crates/bh-render/src/uniforms.rs`, `crates/bh-frontend-core/src/settings.rs`, `crates/bh-native/src/app.rs`.
- **Implementación:**
  - Añadir selector de *tonemapping* (`AgX` por defecto / `ACES`) en `ComposeUniforms` y en el panel.
  - Implementar curva **AgX** (matriz *inset*, sigmoide de alto rango dinámico y matriz *outset*) para evitar el viraje a cian en el ala azul de alto *beaming* y preservar detalle en las hebras tenues del ala que se aleja.
  - Añadir control de exposición manual (`EV`) y auto-exposición logarítmica opcional con adaptación temporal suave.
- **Gate:** `./verify-rust.sh` verde (0 warnings, `wasm32` OK) + commit `R9.1: tonemapping AgX y control de exposición HDR`.

### [x] R9.2 — PSF de lente multi-escala (pirámide Dual-Kawase)
- **Archivos:** `assets/shaders/bright.wgsl`, `assets/shaders/blur.wgsl`, `crates/bh-render/src/pipeline.rs`.
- **Implementación:**
  - Sustituir el blur gaussiano corto por una pirámide *dual-Kawase* de 4–5 niveles (downsample + upsample en texturas `Rgba16Float` a resoluciones decrecientes).
  - Calibrar el peso de niveles para lograr un núcleo estrecho y un halo ancho de baja energía que acompañe el pico asimétrico de $g^4$ sin lavar la sombra del horizonte ni el contraste de los filamentos.
- **Gate:** `./verify-rust.sh` verde + verificación de que `black_frac` en `probe` no se degrada + commit `R9.2: PSF de lente multi-escala dual-Kawase en pipeline HDR`.

### [x] R9.3 — Filamentos keplerianos finos y nitidez del anillo de fotones ($n \ge 1, 2$)
- **Archivos:** `assets/shaders/scene.wgsl`, `crates/bh-render/src/pipeline.rs`.
- **Implementación:**
  - Refinar la estructura filamentosa del disco analítico (`KinematicAnalytic`) con múltiples estratos radiales finos en coordenadas log-polares con cizalladura diferencial ($\phi - \Omega_{\text{Kerr}}(r)t$) y semitransparencia en bordes.
  - Añadir supermuestreo selectivo (2×–4× sub-rayos) únicamente en píxeles de alto gradiente o cercanos a $b_{\text{crit}}$ para resolver el anillo de fotones continuo de 1–2 px sin penalizar el resto del frame.
- **Gate:** `./verify-rust.sh` verde + test de regresión GPU (`0 NaN`, paridad de sombra y asimetría de beaming) + commit `R9.3: filamentos keplerianos y AA selectivo en anillo de fotones`.

---

## [ ] R10 — Presets astrofísicos y perfiles de usuario
**Objetivo:** Unificar parámetros de agujero negro, disco, emisión, cámara y calidad en perfiles reproducibles.

- **Archivos:** `crates/bh-frontend-core/src/presets.rs` (nuevo, `wasm32`-safe), `crates/bh-native/src/app.rs`.
- **Implementación:**
  - Definir `SimulationPreset` (`Serialize`, `Deserialize`) con catálogo integrado:
    1. **Schwarzschild canónico** ($a_* = 0.000$, $10\,M_\odot$, Page–Thorne, $\theta_0 = 75^\circ$).
    2. **Límite de Thorne** ($a_* = +0.998$, $10\,M_\odot$, Page–Thorne, $\theta_0 = 82^\circ$).
    3. **Kerr retrógrado** ($a_* = -0.900$, $10\,M_\odot$, $r_{\text{ISCO}} \approx 8.72\,M$).
    4. **Kerr extremal** ($a_* \approx 0.9999$, nota pedagógica sobre límite NHEK).
    5. **Super-extremal ($|a_*| > 1$):** bloqueado por censura cósmica débil con mensaje explicativo en la UI.
    6. **Binaria X estelar (tipo Cyg X-1)** ($21\,M_\odot$, $a_* = +0.950$, $\theta_0 = 27^\circ$).
    7. **Sgr A\* (RIAF / SANE)** ($4.3\times 10^6\,M_\odot$, $a_* = +0.500$, $\theta_0 = 30^\circ$).
    8. **M87\* (EHT / MAD)** ($6.5\times 10^9\,M_\odot$, $a_* = +0.900$, $\theta_0 = 17^\circ$).
    9. **Anillos de fotones (laboratorio)** ($a_* = +0.940$, $\theta_0 = 88^\circ$, disco estrecho).
  - Contrato de honestidad: si un preset GRMHD no tiene `.bhvol` externo cargado, mostrar etiqueta explícita del sustituto activo.
  - Persistencia de perfiles personalizados del usuario en `~/.config/blackhole-sim/presets/*.json` solo en `bh-native`.
- **Gate:** Tests unitarios de serialización y validación en `bh-frontend-core` + `./verify-rust.sh` verde + commit `R10: catálogo de presets astrofísicos y perfiles JSON`.

---

## [ ] R11 — Optimización de fluidez (meta: 60 FPS en 1080p en RX 7600)
**Objetivo:** Llevar `KinematicAnalytic` (actualmente `23.0 FPS` en 1080p Media) y `Grmhd4D` (`32.9 FPS`) a $\ge 60\text{ FPS}$ en 1080p sin sacrificar precisión de sombra.

- **Archivos:** `assets/shaders/scene.wgsl`, `crates/bh-render/src/pipeline.rs`, `crates/bh-frontend-core/src/settings.rs`.
- **Implementación:**
  - **Bloom a media resolución:** ejecutar `bright` y la pirámide *dual-Kawase* comenzando en `width/2 × height/2`.
  - **Empty-space skipping y paso adaptativo:** acelerar el paso geodésico cuando el rayo está lejos de la esfera de fotones y fuera de la caja del disco/toro, conservando paso fino cerca de $b_{\text{crit}}$ y del plano ecuatorial.
  - **Resolución dinámica opcional / TAA en cámara estática:** escala interna configurable (`0.75×`–`1.0×`) con modo `Interactivo` / `Científico` / `Captura`.
- **Gate:** `./verify-rust.sh --bench` verde, tabla comparativa antes/después en `progress.md`, paridad de sonda intacta + commit `R11: optimización 1080p (bloom half-res, empty-space skipping y pasos adaptativos)`.

---

## [ ] R12 — GRMHD real y emisión no térmica (sincrotrón)
**Objetivo:** Habilitar visualización de datos GRMHD reales (Athena++ / BHAC / HARM3D) con emisión físicamente acorde a flujos ópticamente delgados.

- **Archivos:** `tools/hdf5_to_bhvol.py`, `crates/bh-grmhd/`, `assets/shaders/scene.wgsl`.
- **Implementación:**
  - Validar `tools/hdf5_to_bhvol.py` contra un snapshot real evolucionado (turbulencia MRI) a resolución `128×96×64` o superior con malla polar estirada hacia el ecuador.
  - Añadir canal de emisión sincrotrón térmica aproximada (dependiente de densidad $n_e$, temperatura electrónica $T_e$ y campo magnético $|B|$ almacenado en `.bhvol`) seleccionable frente a Planck térmico en modo `Grmhd4D`.
- **Gate:** Test de carga y renderizado headless sin `NaN` + `./verify-rust.sh` verde + commit `R12: soporte sincrotrón y validación con snapshots GRMHD reales`.

---

## [ ] R13 — Entrega Web (`bh-web`) y cierre v2
**Objetivo:** Exponer el núcleo Rust/WGPU en navegador manteniendo una sola fuente de verdad.

- **Archivos:** `crates/bh-web/`, documentación HTML.
- **Implementación:**
  - Conectar `bh-web` (`wasm32-unknown-unknown`) a un harness WebGPU mínimo para validar el renderizador en navegador.
  - Actualizar `Documentación.html` y `progress.md` con benchmarks finales y guía de presets/modos.
- **Gate:** Build `wasm32` funcional + `./verify-rust.sh` verde + tag `v2.0-rust-refined`.

---

## Reglas de ejecución para el agente
1. Ejecutar los hitos de forma estrictamente secuencial (`R9.1 → R9.2 → R9.3 → R10 → ...`).
2. Usar siempre `./tools/cargo.sh` y verificar `./verify-rust.sh` (0 warnings, `wasm32` OK) antes de cada commit.
3. Registrar cambios, métricas/benchmarks y lecciones en `progress.md` al cerrar cada sub-ticket.
4. Detenerse (**STOP**) y reportar tras cerrar **R9** completo para revisión visual antes de continuar con `R10`.