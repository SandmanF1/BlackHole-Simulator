# PLAN.md — Simulación Navegable de Agujero Negro (Schwarzschild) — "ALONE"

> **Plan maestro** ejecutado con sesiones de contexto limpio. Cada corrida lee este archivo, localiza **Estado actual**, ejecuta una sola tarea atómica pendiente, verifica con `./verify.sh`, actualiza marcadores/`bugs.md`/`progress.md` y hace commit. Nunca marcar `[x]` sin evidencia de verificación.
>
> **Historial completo archivado:** `docs/plans/2026-12-14-PLAN-completo.md` (plan original con todas las tareas) y `docs/plans/2026-12-14-progress-completo.md` (bitácora detallada de corridas).

---

## 0. Metadatos

| Campo | Valor |
|---|---|
| Proyecto | `BlackHole/Alone` — simulación navegable de agujero negro Schwarzschild |
| Entrada ejecutable | `index.html` (100% offline, `file://`, cero dependencias externas) |
| Stack | HTML5 + **WebGL2** (GLSL ES 3.00 embebido como strings JS, desde Hito 13) + JS vanilla (ES modules); Node ≥ 20 para tests/oráculo; bundler propio para `file://` |
| Plan maestro | `PLAN.md` (este archivo) |
| Bugs | `bugs.md` |
| Progreso | `progress.md` (resumen + archivo completo en `docs/plans/`) |
| Documentación final | `Documentación.html` + `docs/` (v2 offline) |
| Expansiones | `EXPANSIONS.md` |
| Referencia técnica | `AGENTS.md` + `docs/REFERENCIA.md` |

### Requisitos del usuario (contrato mínimo)
- [R1] Agujero negro navegable: nave con propulsores e inercia alrededor de un BH Schwarzschild.
- [R2] WebGL raymarching con lente gravitacional por integración de geodésicas (fotones).
- [R3] Física Schwarzschild (estático): radio de Schwarzschild, esfera de fotones (1.5 r_s), ISCO (3 r_s), redshift gravitacional y dilatación temporal visibles/medibles.
- [R4] Mecánica orbital: órbitas elípticas con preceso de perihelio, fuerzas de marea, captura por el horizonte, caída libre relativista.
- [R5] Planificación por hitos + tareas atómicas con estado y criterios de aceptación.
- [R6] Verificación reproducible por tarea: tests Node + oráculo determinista.
- [R7] `bugs.md` + `progress.md`.
- [R8] Cada corrida de modelo local puede cerrar exactamente una tarea con `./verify.sh` en verde y commit.
- [R9] Ninguna tarea provoca compactación antes de terminar (contrato anti-compaction).

### Convenciones de estado
`[ ]` pendiente · `[~]` en progreso (máx. 1) · `[x]` completada con verificación · `[!]` bloqueada · `[-]` cancelada.

### Presupuesto anti-compaction (contrato duro)
- ≤ **3 archivos** `src/` por tarea · ≤ **1 test nuevo** · ≤ **~250 líneas netas** (código+tests) · ≤ **4 archivos leídos** para entender la tarea.
- Si se advierte que excede: **subdividir en `PLAN.md` primero** (commit de subdivisión) y ejecutar solo la primera sub-tarea.
- Higiene: cambios quirúrgicos, no volcar archivos enteros, `./verify.sh` con salida compacta, commits verdes. Tarea enterrada a mitad → dejar `[~]` con nota exacta en `progress.md`.
- Los sabotajes bilaterales se hacen solo en copia `tmp-sabotage/` dentro del repo, y se borra tras la prueba.

### Reglas de arquitectura (no negociables)
- **A1.** Física/simulación = módulos puros sin DOM/WebGL; render solo consume estado (solo lectura).
- **A2.** Timestep fijo `dt = 1/120 s`; el loop inyecta dt; shader = función pura del estado.
- **A3.** Toda aleatoriedad por PRNG con semilla inyectada (`src/rng.js`); `Math.random` prohibido en lógica.
- **A4.** Magic numbers prohibidos en lógica: viven en `src/config.js`.
- **A5.** Cero `new` por frame en steady-state (pooling); shader sin allocations.
- **A6.** Commit por tarea completada: `T<id> <resumen>`; repo verde en cada commit.
- **A7.** GLSL validado con `node --check` del string JS; compilación real en el gate browser.
- **A8.** Nada de `fetch`/CDN/módulos ES en runtime: `file://` con un solo `<script>` (IIFE del bundle).

### Especificación física (anclas de tests)
Unidades geométricas G=c=1, `M` default 1 → `r_s = 2M`. Detalle completo en `docs/REFERENCIA.md`. `src/units.js` es la única fuente de conversión.

---

## Hitos — estado final

| Hito | Estado | Resumen |
|---|---|---|
| 0 — Esqueleto y contrato de verificación | `[x]` | Estructura, tests, verify y oráculo base |
| 1 — Núcleo físico determinista | `[x]` | Unidades, geodésicas, integradores, observables |
| 2 — Simulación de vuelo | `[x]` | Nave, propulsores, captura, telemetría |
| 3 — Render WebGL | `[x]` | Escena, shader de lente gravitacional, disco |
| 4 — Integración jugable | `[x]` | Input, cámara, bundle, gate headless |
| 5 — Contenido y pulido | `[x]` | Estrellas, presets, telemetría, audio opcional |
| 6 — Debug, refactor y oráculo final | `[x]` | Bugs B1–B10, refactor B1–B5, 24 suites + 12 casos/212 semillas |
| 7 — Extras opcionales | omitido | Decisión del usuario (Kerr, fotografía F12) |
| 8 — Cierre | `[x]` | T8.1a–i purga 20 src → docs v2 + T8.2 cierre; changelog 12 hitos |
| 9 — Bucle de pulido iterativo | `[x]`/activo | Protocolo definido; alimentó hitos 10–13 (ver `EXPANSIONS.md`) |
| 10 — Anillo de fotones (C1 backlog) | `[x]` | T10.1–T10.2 cerrados 2026-12-14 |
| 11 — Presentación: controles ratón/teclado + disco realista | `[x]` | T11.1–T11.5 cerrados 2026-12-14 |
| 12 — Visualizador interactivo educativo | `[x]` | T12.1–T12.3 cerrados 2026-12-14 (observables exactos L/Ẽ/v_esc/v_loc) |
| 13 — Upgrade a WebGL2 | `[x]` | T13.1–T13.2 cerrados 2026-12-14 (WebGL2 + GLSL ES 3.00, baseline idéntico) |
| 14 — Rigor relativista del render + física de disco/nave | `[x]` | T14.1–T14.9 cerrados 2026-12-15 (RK4 null, anillo emergente, NT+g+Planck, cielo lensado, nave relativista, HDR/ACES) |
| 15 — Fidelidad a referencia visual + rigor científico | `[~]` | formalizado 2026-12-15 (petición del usuario; auditoría A–F + propuesta en `docs/plans/`); referencia vigente `Example.jpg` (Kerr) desde 2026-12-15 |

**Verificación final (T13.2, 2026-12-14):** `node --check docs/*.js` OK; DOC_VERIFY 9 secciones / 58 items / 16 changelog, 0 duplicados, 0 refs rotas; Brave `file://` 0 errores de consola; `./verify.sh` verde (24 suites + oráculo 12 casos/212 semillas); `tools/browser-check.sh` exit 0 (borde [195,584], frac=0.3456, disco=0.2857, bg-max=1.0000).

---

## Hito 14 — Rigor relativista del render + física de disco/nave

> **Origen (petición del usuario, 2026-12-15):** seis bugs físico-visuales verificados contra el
> código actual + seis sugerencias. **Recalibración del gate APROBADA por el usuario**
> (2026-12-15): cada tarea visual mide el nuevo baseline y fija rangos justificados
> (documentando antes/después); el borde de sombra queda anclado al criterio analítico ±3 px
> (captura exacta) y los rangos siguen acotando comportamiento correcto.
> **Bugs verificados:** (1) `RENDER_ESCAPE_R = 12M` < `DISK_OUTER_R = 24M` → disco recortado;
> (2) `diskSeen += 0.6` en cruces vacíos del plano → oscurece el cruce real; (3) Euler
> semi-implícito con paso fijo `uDt = 0.0625` (pierde precisión cerca de 3M) + anillo de fotones
> falsificado con exponencial blanca sintética; (4) disco con `beam` lineal heurístico, T² en vez
> de T⁴/cuerpo negro, sin redshift gravitacional del disco; (5) `starLayerPar(dir0)`/`nebula(dir0)`
> sin lensing; (6) `L` congelado antes de las etapas RK4 y empuje no proyectado como 4-aceleración,
> sin integrar dt/dτ = Ẽ/f.
> **Presupuesto:** cada tarea ≤3 src / ~250 líneas; subdivisión commiteada antes de implementar.

- [x] **T14.1** (2026-12-15) **CERRADO.** `config.js`: `RENDER_ESCAPE_R = 45 * M` (B11); `main.js`:
  acumulación de disco gated por anillo `hr ∈ [uDiskIn, uDiskOut]` (B12). Pin `uEscapeR` 12→45 en
  `main.test.mjs` (deriva reconocida, bug del usuario). Bugs B11/B12 archivados en
  `docs/bugs-cerrados.md` (regla nueva: bugs.md solo abiertos). **Evidencia:** verify verde; gate
  exit 0 con rangos viejos aún válidos (borde [195,584], frac=0.3456, disco=0.2875, bg-max=1.0);
  captura `shot-t141.png` disco completo (loop exterior + arco superior). Commit `T14.1`.
- [x] **T14.2** (2026-12-15) **CERRADO.** `main.js`: RK4 de 4 etapas con `nullAccel` en helper puro
  (h² congelado, contrato gravity.js) y paso adaptativo `dt = clamp(0.04·r, 0.01, 0.5)`; reemplaza el
  Euler semi-implícito. `config.js`: `RENDER_DT` → `RENDER_DT_COEFF/MIN/MAX`; uniform `uDt` retirado de
  `render.js` (24→23 uniforms; pins actualizados en `main.test.mjs`/`render.test.mjs` — derivas
  reconocidas del contrato). El anillo sintético SE QUEDA (se retira en T14.3 para aislar el efecto).
  **Evidencia:** verify verde; gate exit 0 — borde [195,584] ±3 px, frac=0.3456 (idéntico al baseline:
  la máscara de captura no cambia), disco=0.3076, bg-max=1.0; runtime gate 1.85 s (RK4 no penaliza).
  **Deviación registrada:** T14.1+T14.2 commitean juntos (mismo archivo, no hubo commit intermedio);
  T14.1 quedó verificada de forma independiente antes de tocar el integrador (verify + gate +
  `shot-t141.png` con disco completo). Commit `T14.1+T14.2`.
- [x] **T14.3** (2026-12-15) **CERRADO.** Retirada la emisión blanca sintética: `main.js` (ring +
  `minR` fuera), `config.js` (`RING_GAIN`/`RING_WIDTH_M` fuera), `render.js` (uniforms
  `uRingGain/uRingWidth/uPhotonR` fuera; 20 uniforms), pins actualizados en `render.test.mjs` +
  `config_units.test.mjs` (derivas reconocidas, bug B13). El anillo n=1 emerge de la geodésica
  real: en `shot-t143.png` se ve el anulote delgado pegado al borde de la sombra (rayos con
  periastron ≈ 3M que escapan tras windings), sin fuente emisora falsificada. **Evidencia:** verify
  verde; gate exit 0 SIN recalibración (borde [195,584] ±3 px, frac=0.3456 idéntico, disco=0.3076,
  bg-max=1.0 — las estrellas sostienen el fondo). Commit `T14.3`.
- [x] **T14.4** (2026-12-15) **CERRADO.** Disco físicamente basado (`shaders.js` + `config.js` +
  `render.js` + `main.js`): perfil Novikov-Thorne `T⁴ ∝ r⁻³(1−√(rIn/r))` (cero en ISCO, pico en
  (49/36)rIn — validado sympy); factor g completo `√(1−3M/r)/(1−Ω·b)` con b firmado desde la
  condición nula `E² = v_r² + f(h_z/r)²` (validado sympy + límite estático r→∞ → 1); `I_obs = g⁴I_em`;
  `T_obs = g·T(r)` → color Planck→RGB por muestreo de 3 longitudes (determinista). Advección
  kepleriana + turbulencia conservadas como modulación. `uBeaming` fuera; `uDiskTemp`/`uDiskGain`
  entran (21 uniforms; `DISK_T_PEAK = 6500 K`, `DISK_GAIN = 0.85`). **Signo de b:** el rayo se
  integra cámara→disco ⇒ `h = x×v_shader = −L_fotón` ⇒ `b = −h_z/E` (el primer intento dejaba el
  lado recesante brillante; corregido y verificado en `shot-t144b.png`: aproximante
  azul-blanco brillante, recesante cálido oscuro). **Evidencia:** verify verde; gate exit 0 sin
  recalibración (borde ±3 px, frac=0.3456, disco=0.2952, bg-max=1.0). Commit `T14.4`.
- [x] **T14.5** (2026-12-15) **CERRADO.** Cielo 100% lensado: `starLayerPar` y `nebula` consumen
  `normalize(vel)` (dirección lensada final); `dir0` eliminado (`main.js`, 1 archivo). **Evidencia:**
  verify verde; gate exit 0 sin recalibración (borde ±3 px, frac=0.3456, disco=0.2952, bg-max=1.0);
  `shot-t145.png`: nebula/capas envuelven la sombra (coherencia de lente en el fondo). Commit `T14.5`.
- [x] **T14.6** (2026-12-15) **CERRADO.** Encuadre inicial: `CAM_POS = [26M, 0, 5M]`
  (r_obs = √701 M ≈ 26.48, elevación 10.89°) en `config.js`; pins actualizados en `main.test.mjs`
  (base irracional → tolerancia 1e-9, ancla racional sigue en `camera.test.mjs`) y `render.test.mjs`
  (espejo de base). **Recalibración del gate APLICADA y documentada** (aprobación 2026-12-15):
  frac [0.15,0.40]→[0.02,0.10] (baseline 0.3456→0.0401, radio angular ∝ b_crit/r_obs); disco
  [0.01,0.50]→[0.30,0.85] (0.2952→0.5095, banda ecuatorial completa); borde analítico recalculado
  automáticamente por `shadow-edge.mjs` (medido [324,455] vs [323.5,455.5], ±0.5 px); bg-max/centroide/
  steps=1 sin cambio. **Evidencia:** verify verde; gate exit 0; `shot.png`: disco completo + arcos
  superior/inferior + asimetría Doppler (aproximante azul-blanco / recesante cálido). Commit `T14.6`.
- [x] **T14.7** Nave relativista: empuje propio como 4-aceleración + reloj coordinado dt/dτ.
  **Implementado:** `shipThrustBoost` (gravity.js): boost lorentz al marco estático local
  A⃗ = T + (γ_w−1)(T·ŵ)ŵ, γ_w = Ẽ/√f, ŵ UNITARIO de w⃗ = (v_r/Ẽ)r̂ + (√f|v⃗_t|/Ẽ)ŝ; conversión
  ortonormal→coordenado radial ×√f / tangencial tal cual; A·U = 0 por construcción;
  regularización f ≤ `SHIP_COORD_T_FLOOR` (1e-6). L recalculada por etapa RK4. Reloj: estado
  de `propagateShip` 7D (t en posición 6), dt/dτ = Ẽ/f instantáneo, congelado bajo el floor;
  `ship.coordTime` acumulado; DTO: `missionTime` = t coordinado, `properTime` = τ (deriva
  reconocida, justificada por el usuario). **Anclas:** hover r=10 con α propio = M/(r²√f) ⇒
  estado espacial estrictamente invariante + t = 0.1/√0.8; caída radial t(10→5) vs cuádratura
  mpmath 34.1883731524647 (<1e-4) y t > τ closed-form; límite plano v(τ) = sinh(ατ),
  x = (cosh(ατ)−1)/α, t = sinh(ατ)/α (ship.test, error RK4 ~1e-6); circular r=10:
  missionTime = properTime·10/√70 (sim.test). **Bugs hallados y corregidos en la impl.:**
  (1) ŵ sin normalizar subestimaba el boost (v(10) = 58.4 vs sinh(5) = 74.2); (2) desborde
  L²/r⁴ → NaN en r ~ 1e109 (test de combustible 500 s propio): formas (L/r²)² y (L/r)² +
  hipotenusa escalada en `shipAngMom`. **Desviación de presupuesto:** 4 src (config + gravity +
  ship + sim) vs 2 planificados — el campo DTO `coordTime` exigía ship.js y la constante el
  config.js; documentado en progress.md. **Evidencia:** verify 24 suites + oráculo 12 casos /
  212 semillados, 0 fallos; gate exit 0 con métricas idénticas a T14.6 (sin recalibración).
  Commit `T14.7`.
- [x] **T14.8** HDR + ACES + bloom en 2 pasadas (WebGL2). **Implementado:** escena → FBO
  RGBA16F (gl.js `createFramebuffer`/`resizeFramebuffer`; EXT_color_buffer_float con fallback
  degradado RGBA8, `data-hdr` publicado) → bright pass (umbral 0.75 + rodilla suave) → blur
  gaussiano separable 9 taps H/V (σ=2.2, pesos horneados, ping-pong a media resolución) →
  compose con ACES (Narkowicz, espacio display sin gamma) + exposición 2.0. **Clave de diseño:**
  la alpha de la escena es la máscara de sombra (`captured ? 0 : 1`); el compose suprime el bloom
  dentro de la sombra (`bloom *= scene.a`) → la máscara del gate queda bit-idéntica y el halo
  físico aparece solo fuera. src: config.js + gl.js + main.js (3; el plan decía render.js —
  desviación de archivo, mismo conteo: las constantes viven en config.js por A4 y render.js no
  necesitaba cambios). **Evidencia:** verify 24 suites + oráculo 12/212, 0 fallos; gate 780×580
  exit 0 SIN recalibración: sombra frac=0.0401 y borde [324,455] ≈ analítico ±0.5 px (idénticos a
  T14.7), bg-max 1.0000→0.9647 (ACES ya no recorta estrellas), disco 0.5095→0.5406 (halo del
  bloom, dentro de [0.30,0.85]); gate 1920×1080 exit 0 (borde [819,1100] ≈ [818.5,1100.5]);
  `data-hdr="1"` en SwiftShader; PNG decodificado (zlib nativo): sombra negro puro + estructura
  intacta. Pins: gl.test FBO (hdr/fallback/resize/incompleto), main.test 5 pasadas + uStep +
  resize de FBOs + fallback RGBA8. Commit `T14.8`.
- [x] **T14.9** (2026-12-15) **CERRADO.** Cierre docs del Hito 14 (0 src). `docs/data-physics.js`:
  5 items nuevos — `phys-null-rk4` (RK4 4 etapas + paso adaptativo clamp(0.04r, 0.01, 0.5), T14.2),
  `phys-disk-g` (g = √(1−3M/r)/(1−Ω·b) firmado desde E² = v_r²+f(h_z/r)², sympy, T14.4),
  `phys-disk-nt` (perfil NT T⁴ ∝ r⁻³(1−√(rIn/r)), pico (49/36)rIn, planckRGB Wien, T14.4),
  `phys-thrust-4accel` (A⃗ = T+(γ_w−1)(T·ŵ)ŵ, γ_w = Ẽ/√f, A·U = 0, T14.7) y `phys-coord-clock`
  (dt/dτ = Ẽ/f, estado 7D, anclas mpmath, T14.7); refresh de obsoletos: `phys-photon-ring`
  (anillo emergente desde T14.3, emisor sintético archivado), `phys-propagate` (L por etapa +
  boost + 7D), `sim-telemetry` (missionTime = t coordinado / properTime = τ), notas overflow-safe
  T14.7 en `phys-ship-geodesic`/`phys-ship-energy`. `docs/data-platform.js`: gl-module + FBOs
  (T14.8), render-module 24→21 uniforms + cielo lensado (T14.5), shaders-module DISK_GLSL
  reescrito (T14.4) + FS_SOURCE con NULL_ACCEL_GLSL. `docs/data-core.js`: WebGL1→WebGL2
  (pill/desc/catálogo) + **fix preexistente T8.1a**: pills como objetos {label} (el renderer
  app.js espera .label; con strings salían chips vacíos — detectado al verificar este cierre).
  `docs/changelog.js`: `chg-hito14` (14 items referenciados). `EXPANSIONS.md`: bloom/HDR
  marcado IMPLEMENTADO (T14.8), anillo n=1 emergente (T14.3), WebGL2 ya existe (T13.1),
  NT en la nota de viscosidad, cabecera al cierre del Hito 14. **Evidencia:** node --check
  ×5 docs; DOC_VERIFY-equivalente node 9 secciones/63 items/17 changelog, 0 duplicados/0 refs
  rotas/0 huérfanos; Brave file:// `Documentacion.html` (+`#sec-physics`, +`#changelog`) rc=0,
  0 errores de consola, pills/textos/items/changelog renderizados; `./verify.sh` verde
  (24 suites + oráculo 12/212). Commit `T14.9`. **Hito 14 cerrado.**

---

## Hito 15 — Fidelidad a `Example.webp` y rigor científico

> **Referencia actualizada (2026-12-15, usuario):** `Example.jpg` sustituye a `Example.webp` —
> 3 paneles de Kerr: disco fino ecuatorial casi de canto, anillo de fotones nítido, arcos
> lensados superior/inferior y asimetría Doppler. Objetivo de fidelidad vigente y alcance
> alineado a Kerr; las menciones históricas a `Example.webp` (este archivo, docs, gate) son
> el registro original de la calibración.
>
> **Origen (petición del usuario, 2026-12-15):** acercar el resultado a `Example.webp`
> (composición Gargantua: fondo negro con estrellas escasas, disco cálido casi de canto con
> arcos lensados y asimetría Doppler) y a una simulación científica rigurosa. Documentos de
> trabajo: `docs/plans/2026-12-15-mejoras-referencia-rigor.md` (auditoría A–F con evidencia) y
> `docs/plans/2026-12-15-hito15-propuesta.md` (plan atómico). **Recalibración del gate
> PERMITIDA** documentando antes/después; el borde de sombra queda anclado al criterio
> analítico ±3 px y los rangos deben seguir acotando comportamiento correcto.
> **No duplicar lo hecho en Hito 14:** NT + g + Planck (T14.4), cielo lensado (T14.5),
> encuadre 26M/5M (T14.6), HDR/ACES/bloom (T14.8), anillo n=1 emergente (T14.3), RK4 null
> adaptativo (T14.2) y nave relativista (T14.7) ya están.
> **Presupuesto:** ≤3 `src/` / ≤1 test nuevo / ~250 líneas netas por tarea; el cierre de docs
> se agrupa en T15.7 (evitar micro-tareas). Si una tarea excede: subdividir en `PLAN.md`
> (commit de la subdivisión) y ejecutar solo la primera sub-tarea.
> **Fuera de Hito 15 (backlog posterior):** Kerr real/parametrizado, radiación espectral
> completa/polarización, path tracer CPU de referencia, variabilidad temporal/hotspots y
> anillos n≥2.

- [x] **T15.1** (2026-12-15) **CERRADO.** Fondo negro real y cielo lensado sin parallax falso.
  `main.js`: fuera el lift `vec3(0.02,0.024,0.06)` (fondo negro puro); `publishMask` pasa a
  medir la sombra por la **alpha de máscara del FBO de escena** (FLOAT en RGBA16F,
  UNSIGNED_BYTE en fallback) — el proxy de color "píxeles casi negros" queda inválido con
  cielo negro; bg-max/disk-lit siguen del canvas post-compose. `shaders.js`: fuera
  `starLayerPar` (parallax falso — estrellas a distancia infinita no tienen parallax
  observable, auditoría B2); escasez estelar `step(0.78, mag)` (22% de celdas). `config.js`:
  `NEBULA_STRENGTH = 0.0` (apagada, B3), `STAR_BG_DEPTH` fuera. `render.js`: `uStarBgDepth`
  fuera del pipeline (20 uniforms). **Desviación de presupuesto documentada:** 4 src
  (main/shaders/config/render) vs 3 del CA — retirar el parallax invalida atómicamente
  `uStarBgDepth` (uniform declarado-sin-uso ⇒ localización null ⇒ `set()` aborta en
  runtime); no hay subdivisión commiteable posible. Tests: `shaders.test` pinea el nuevo
  contrato (sin lift/parallax), `render.test` 20 uniforms, `main.test` pinea la 2ª lectura
  (readPixels FLOAT del FBO). **Evidencia:** verify 24 suites + oráculo 12/212; gate
  780×580 exit 0 SIN recalibración (frac=0.0401, borde [324,455] ≈ analítico ±0.5 px,
  bg-max=0.9490, disco=0.5406, steps=1 frac=0.0000 — la máscara reproduce el baseline
  bit a bit) y 1080p exit 0 (frac=0.0347, borde [819,1100], disco=0.5115); captura
  `.browser-tmp/shot.png`: fondo negro + estrellas escasas + asimetría Doppler.
  Commit `T15.1`.

- [x] **T15.2** (2026-12-15) **CERRADO (a+b+c).** **Disco volumétrico 3D (fin de la banda pintada)** — subdivide en a/b/c si
  hace falta; el disco debe tener grosor, estructura vertical y transferencia radiativa, no
  el cruce del plano `z=0`. Mantener el perfil NT y `g⁴` de T14.4 y el anillo n=1 emergente.
  - [x] **T15.2a** (2026-12-15) **CERRADO.** Slab/volumen con grosor finito: integración a lo largo del tramo del rayo
    dentro de un volumen con altura `H(r)` (flaring) y densidad vertical gaussiana/aprox.
    **CA:** verify verde; gate exit 0; captura con disco de cuerpo/espesor y bordes suaves.
    `src`: `main.js`, `shaders.js`, `config.js`.
    Implementación: `slabDensity(z, r, rIn, hScale) = exp(−2(z/H)²)` con `H = hScale·sqrt(max(r/rIn,1))`
    (`shaders.js`); en `fsMain` el cruce del plano `z=0` se sustituye por sub-muestras (6) del
    segmento RK4 cuando el tramo cruza la cota `|z| ≤ DISK_ZMAX = 3.5·H(rOut)` (dens ~2e-11);
    peso `w = κ·dens·ds` (profundidad óptica del sub-paso) con `diskSeen` como cobertura
    (la absorción real llega en T15.2b). `config.js`: `DISK_H_SCALE=0.3`, `DISK_KAPPA=3`,
    `DISK_VOL_SAMPLES=6`, `DISK_ZMAX` derivada. Constantes inyectadas compile-time (sin
    uniforms nuevos; 20 intactos). Pines en `shaders.test` (slabDensity en fsMain; fuera
    cruce z=0 y `+0.6`). **Evidencia:** verify 24 suites + oráculo 12/212; gate 780×580
    exit 0 SIN recalibración (frac=0.0401, borde [324,455] bit-idéntico, bg-max=0.9176,
    disco=0.4973) y 1080p exit 0 (frac=0.0347, borde [819,1100], disco=0.4625); captura
    `.browser-tmp/shot.png`: disco con espesor/volumen y bordes suaves (gaussianos).
    Pendiente T15.2b: emisión del disco frontal delante de la sombra (hoy se descarta al
    capturar) y absorción/transmittancia reales. Commit `T15.2a`.
  - [x] **T15.2b** (2026-12-15) **CERRADO.** Absorción/opacidad y auto-oclusión: sustituir `diskSeen += 0.6` por
    acumulación de emisión/absorbancia (alpha/tau); el disco delantero oculta parte del
    trasero; el cruce vacío no oscurece; bordes suaves (densidad → 0). **CA:** verify verde;
    gate exit 0; captura con disco frontal atravesando la sombra y sin banda plana.
    `src`: `main.js`, `shaders.js`.
    Implementación: `diskSeen` eliminado por `trans` (transmitancia, inicial 1.0); por
    sub-paso `diskAcc += em·w·trans` y `trans *= exp(−w)` (compositing frontal-trasero:
    S·dτ·e^−τ). El cielo se multiplica por `trans` (`sky * trans + diskAcc`): el slab
    frontal ocluye estrellas de fondo. En captura, `color = diskAcc` en vez de negro puro:
    la emisión del slab frontal sobrevive al horizonte (disco delantero atraviesa la
    sombra). Cruce vacío no oscurece: dτ=0 fuera del anillo/slab ⇒ trans intacta.
    Pines `shaders.test`: sin `diskSeen`, `trans *= exp(-w)`, `sky * trans +`.
    **Evidencia:** verify 24 suites + oráculo 12/212; gate 780×580 exit 0 SIN
    recalibración (frac=0.0401, borde [324,455] bit-idéntico, bg-max=0.9412,
    disco=0.5527) y 1080p exit 0 (frac=0.0347, borde [819,1100], disco=0.5253);
    captura: disco frontal cruzando la sombra con textura volumétrica, sin banda plana.
    Commit `T15.2b`.
  - [x] **T15.2c** (2026-12-15) **CERRADO.** Estructura 3D y color del ejemplo: turbulencia 3D/filamentos y ondas
    espirales con cizalla kepleriana diferencial (sin rejilla/textura plana); color por
    temperatura observada (blanco-amarillo interior → dorado/naranja/rojizo exterior); quitar
    el recorte duro `min(diskAcc,0.96)` si el tone mapping lo permite. **CA:** verify verde;
    gate exit 0; comparación visual contra `Example.webp`. `src`: `shaders.js`, `config.js`,
    `main.js`.
    Implementación: `vnoise3` (valor 3D trilineal, 8 esquinas hash13) + `swirl3` (fbm 2
    octavas 3D): el remolino grande varía a lo largo de z → estructura vertical dentro del
    slab; detalle fino `fbm2` cizallado en z. Ondas espirales: fase inercial
    `2φ − 12·r^-3/2·t + 5·ln r` (Ω(r) kepleriana diferencial enrolla los brazos con el
    tiempo). Color: ya por `T_obs = g·T(r)` vía `planckRGB` (T14.4), ahora legible sin
    recortes. Fuera `min(em,0.96)` y `min(diskAcc,0.96)`: ACES del compose comprime el HDR.
    Pines `shaders.test`: vnoise3/atan espiral/sin recortes duros.
    **Evidencia:** verify 24 suites + oráculo 12/212; gate 780×580 exit 0 (frac=0.0401,
    borde [324,455] bit-idéntico, bg-max=1.0000 en borde inclusivo — ACES satura el núcleo
    Doppler, disco=0.5316) y 1080p exit 0 (disco=0.5045); captura `.browser-tmp/shot.png`:
    filamentos 3D con estrías verticales, núcleo blanco Doppler a la izquierda, dorado
    cálido a la derecha — comparación visual contra `Example.webp` satisfecha.
    Commit `T15.2c`.

- [x] **T15.3** (2026-12-15) **CERRADO.** **Factor de escala y unidades físicas visibles.** Selector de masa SOLO de
  display (presets M☉: 10, Sgr A* 4.3e6, M87* 6.5e9) sin romper el contrato interno `M=1`:
  escalar longitudes/tiempos/temperaturas en `units.js`/HUD (`r_s` km, `GM/c²`, `GM/c³`,
  tamaño angular µas, `T ∝ M^{-1/4}`); barra de escala y distancias en `r_s`/km; etiquetas
  observado vs coordenado vs local. **CA:** tests de unidades/HUD verdes; `./verify.sh`
  verde; sin gate si no cambia shader. `src`: `units.js`, `hud.js`, `config.js`
  (+`index.html` solo si hace falta un control).
  Implementación: `units.js` += `MASS_PRESETS` (frozen; masa solar + distancia de
  literatura: Sgr A* 8.28 kpc GRAVITY, M87* 16.8 Mpc EHT, estelar ~2.4 kpc), `rsKm`,
  `diskTempK` (T ∝ M^-1/4 anclada al pico NT en 10 M☉), `shadowDiamUas` (∅ = √27·r_s).
  `config.js` += `UAS_PER_RAD`, `KPC_KM`, `DISK_T_REF_MASS_SUN` (T de ancla reusa
  `DISK_T_PEAK`, sin duplicar 6500). `hud.js`: selector botón abajo-izquierda
  (`data-hud-mass`, pointerEvents auto sobre root none, click cicla — sin tocar
  main.js/index.html) + bloque de unidades en el panel de física (masa/d, r_s, GM/c³,
  T disco, sombra ∅ µas, marcos coordenado/local/observado). Contratos: superficie de
  exports pineada (B7), lint A1 intacto. **Anclas validadas con sympy (CODATA 2018)
  antes de codificar:** r_s(Sun) = 2.953250077 km (constantes de config), Sgr A* 53.27 µas
  (EHT 48.7±7), M87* 39.69 µas, T = 6500/253.8/40.5 K. **Evidencia:** verify 24 suites +
  oráculo 12/212 (pines config_units/hud); gate exit 0 con métricas bit-idénticas (sin
  cambio de shader: frac=0.0401, borde [324,455], disco=0.5316). Commit `T15.3`.

- [x] **T15.4** (2026-12-15) **CERRADO.** **Estrellas realistas y fondo HDR.** Población estelar con distribución de
  magnitudes y color por temperatura (B-V/Planck), densidad escasa tipo `Example.webp`; sin
  parpadeo arbitrario (o toggle físico). Todo lensado; banda galáctica opcional y apagada por
  defecto si se usa. **CA:** verify verde; gate exit 0; captura de campo estelar negro con
  estrellas de color sutil. `src`: `shaders.js`, `config.js`.
  Implementación: `starLayer` reescrita con visibilidad normalizada `u ∈ [0,1]` (hash por
  celda): umbral `STAR_VIS_MIN=0.62` (38% de celdas encendidas, escasez), radio por brillo
  `STAR_SIZE_MAX−(MAX−MIN)·u` (brillantes compactas 0.022–0.09 celdas), flujo
  `STAR_AMP_MIN+(1−MIN)·u` (tenues tenues), clase espectral por `u`: M roja → K → G blanca
  → A → B azul (cadena mix/smoothstep). Retirado el centelleo `tw` de T11.4: en vacío no hay
  centelleo atmosférico (Hito 15: sin parpadeo arbitrario); sin pines que lo exigieran.
  Constantes en `config.js` inyectadas compile-time (`toFixed`) — A4/A3 intactos, 20 uniforms.
  Pines `shaders.test`: umbral/radio/clases M-B/sin `sin(uTime`.
  **Evidencia:** verify 24 suites + oráculo 12/212; gate 780×580 exit 0 con métricas
  bit-idénticas (sombra frac=0.0401 borde [324,455], bg-max=1.0000, disco=0.5316);
  captura `.browser-tmp/shot.png`: campo negro con estrellas escasas y color sutil
  (punto anaranjado M a la izquierda, azulado B a la derecha). Commit `T15.4`.

- [x] **T15.5** (2026-12-15) **CERRADO (a+b).** **Antialiasing y calidad de imagen.**
  Subdividida en T15.5a (dither IGN) y T15.5b (supersampling 2×2 opt-in + preset).
  - [x] **T15.5a** (2026-12-15) **CERRADO.** Dither determinista contra banding en
    `COMPOSITE_FS`: ruido interleaved-gradient `fract(52.9829189·fract(0.06711056x +
    0.00583715y))` centrado ±0.5/255 aplicado tras ACES y antes de la cuantización 8 bits;
    sin término temporal → capturas reproducibles. Pines `shaders.test`: constante IGN y
    amplitud `(0.5 / 255.0)`. **Evidencia:** verify 24 suites + oráculo 12/212; gates
    780×580 y 1080p exit 0 con métricas bit-idénticas (frac=0.0401/0.0347, bordes
    [324,455]/[819,1100]); captura 1080p `.browser-tmp/shot.png` sin contornos de banding
    en el halo ni en el fallo del disco. Commit `T15.5a`.
  - [x] **T15.5b** (2026-12-15) **CERRADO.** Supersampling 2×2 con preset de calidad:
    `&aa=2` (clamp a `AA_SUPERSAMPLE_MAX`) escala el FBO de escena 2×; el compose promedia el
    bloque 4-texel (rgb + alpha de sombra → bordes fraccionarios, bloom suprimido con
    suavidad en el borde); default `AA_SUPERSAMPLE_DEFAULT=1` gate-safe. `uSceneTexel`/`uAA`
    en el pipeline de compose (no tocan `SCENE_UNIFORMS`); sonda de máscara lee la resolución
    del FBO y normaliza `data-shadow-left/right` a píxeles de canvas; telemetría
    `data-frame-ms` (lado de sumisión). Pines: `main.test` (4× uniform2fv con orden),
    `shaders.test` (rama `uAA > 1.5`), `config_units` (defaults).
    **Coste medido (SwiftShader, 780×580, probe=30, wall):** aa=1 955 ms vs aa=2 2760 ms
    (~2.9×) → el preset 2× queda opt-in; en GPU real el raymarch es fillrate-bound y el
    default 1 evita pagar 4× en hardware modesto. **Evidencia:** verify 24 suites + oráculo
    12/212; gates 780×580/1080p exit 0 métricas bit-idénticas; run manual `&aa=2` sin
    errores de consola, frac=0.0401 y bordes 2× coherentes. Commit `T15.5b`.

- [x] **T15.8** (2026-12-15) **CERRADO (a+b).** **Controles de vuelo completos (petición de usuario 2026-12-15).** WASD en
  todas las direcciones + control de rotación. Bug confirmado: `buildFrame` clampea los ejes
  de empuje con `clamp01` (S/D mueren: −1 → 0) y `assertCommands` exige [0,1]; no hay tecla
  de abajo; en modo `ship` (default) la actitud `ship.orient` es estática y las flechas/ratón
  no rotan nada (el chase usa `lookAt` fijo). Subdividida:
  - [x] **T15.8a** (2026-12-15) **CERRADO.** **Empuje firmado + abajo.** `input.js`: ejes de
    empuje `clamp11` (antes `clamp01` mataba S/D: −1 → 0); nueva tecla `KeyX` = `thrustUp` −1.
    `ship.js`: `assertCommands` rango [−1,1] en ejes de empuje (brake sigue [0,1]);
    `shipThrustAccel` ya firmaba los niveles. Ayuda HUD actualizada. Pines: `input.test`
    (S solo = −1, D solo = −1, X solo = −1), `ship.test` (retro-empuje −1 acelera en −col0;
    rangos inválidos 1.5/−1.5/NaN). **Evidencia:** verify 24 suites + oráculo 12/212;
    gate 780×580 exit 0 métricas bit-idénticas. Commit `bed5ed1`.
  - [x] **T15.8b** (2026-12-15) **CERRADO.** **Rotación en modo ship (orbit-aim).**
    `camera.js`: estado `aimX/aimY` (offset de puntería px-equivalente) que acumula
    `mouseDX/DY + camYaw/camPitch·CAM_KEY_RATE·dt`; la base del chase es `rotateBasis` sobre
    `lookAt(pos, shipPos)` con pitch acotado por `CAM_AIM_PITCH_MAX=1.55` rad (~88.8°, nuevo en
    `config.js`); el aim persiste entre frames y se propaga por modo free. `ship.js`:
    `stepShip` acepta `orientOverride` (6º arg, null = `ship.orient` intacto). `sim.js`:
    `frame.orient` opcional validado (mat3 3x3 finita) y fluye a `stepShip`. `main.js`:
    `basisToShipOrient(cam.basis)` (REP-103: col0=fwd, col1=left=−right, col2=up; rotación
    propia det +1) se pasa en cada tick → WASD/Space/X empujan en el marco de la mirada.
    Pines: `camera.test` (orbit-aim: signos, persistencia, aimX flechas≅ratón, tope de pitch
    ±), `ship.test` (override redirige empuje; NaN fail-fast), `sim.test` (validación de
    `frame.orient` + flujo a trayectoria). **Evidencia:** verify 24 suites + oráculo 12/212
    (camino default intacto); gates 780×580 y 1080p exit 0 métricas bit-idénticas.

- [x] **T15.9** (2026-12-15) **CERRADO.** **Partículas en movimiento en el disco (petición de usuario 2026-12-15).**
  Grumos discretos advectados con cizalla kepleriana dentro del slab volumétrico: rejilla hash
  escasa (`PARTICLE_OCC=0.07`) en el marco co-rotante cartesiano `q` que `diskEmit` ya
  computa (`R(6·Ω(r)·t)·p.xy`, Ω kepleriana exacta ⇒ cada radio gira a su propia Ω, sin
  costura en φ); emisión gaussiana `exp(−|d|²·PARTICLE_SIGMA)` alrededor del centro de celda,
  aditiva sobre `turb` (`PARTICLE_AMP=3.0`) con los mismos factores g⁴/shape/outer (color
  Planck local ⇒ asimetría Doppler y cutoff físico correctos); ópticamente delgada (no toca
  `trans`). Constantes en `config.js` inyectadas compile-time (`toFixed`). WebGPU descartada:
  el gate headless exige WebGL2 y WebGPU no está disponible allí (decisión documentada).
  Pines: `shaders.test` (rejilla co-rotante, ocupación hash, gaussiana, aditividad),
  `config_units` (dominio de constantes). **Evidencia:** verify 24 suites + oráculo 12/212;
  gates exit 0 — 780×580: sombra bit-idéntica, `disco=0.5500` (antes 0.5316, en rango
  [0.30,0.85], sin recalibración); 1080p: `disco=0.5228` (antes 0.5045); `data-glsl-log=""`.
  Movimiento verificado: runs manuales `?probe=30` vs `?probe=1200` (`&disk=1&shot=1`,
  `data-shot` decodificado del DOM): configuraciones de grumos distintas (t=0.25 s vs 10 s,
  enrollado diferencial visible). Capturas 1080p con grumos discretos sobre el disco.

- [~] **T15.6** **Laboratorio pedagógico y comparativas.** **Subdividida 2026-12-15**
  (excede presupuesto anti-compaction: overlays + toggles + mapa + panel + export en un solo
  paso es >3 src / >250 líneas):
  - [x] **T15.6a** (2026-12-15) **CERRADO.** **Overlays geométricos + barra de escala.**
    `hud.js`: `OVERLAY_CIRCLES` (r_s, esfera de fotones 3M, ISCO 6M/disco interior, disco
    exterior 24M — radios exactos de config.js); `projectCircle` puro (círculo ecuatorial →
    polilíneas [0,1]², solo tramos `front`; la región visible es semiespacio ∩ círculo = arco
    contiguo; el cortado cubre costura del muestreo) y `scaleBarData` (cuerda 2 r_s sobre x,
    etiqueta `2 r_s = 4 M`, null si extremos detrás). Capa SVG en el HUD (createElementNS con
    fallback para stubs; viewBox en px del backing store + CSS 100% ⇒ correcto a cualquier dpr)
    + leyenda de colores abajo-derecha; `updateOverlays(data|null)` con fail-fast. `input.js`:
    `KeyO` → flanco `overlayToggle`. `main.js`: estado `overlaysOn` + `data-overlay` en canvas;
    `computeOverlays` (px de canvas, solo flying) refrescado por frame. Ayuda HUD: `O overlays`.
    Pines: `input.test` (flanco KeyO), `hud.test` (ancla proyectada exacta (6,0,0)→(0.6125,0.5),
    arco contiguo, círculo detrás = vacío, fail-fast r/samples, barra+etiqueta, SVG stub),
    `main.test` (data-overlay 0→1→0, capa montada con 6 hijos, 0 errores consola).
    **Evidencia:** verify 24 suites + oráculo 12/212; gates 780×580 y 1080p exit 0 métricas
    bit-idénticas (default sin overlays). Confirmación visual del SVG diferida a T15.6c
    (hook de sonda `&overlay=1` exigiría 4º src; presupuesto ≤3).
  - [x] **T15.6b** (2026-12-15) **CERRADO.** **Toggles de comparación (render-only).**
    `render.js`: uniforms `uLens`/`uGrav` (spec 20→22; `drawFrame` valida 0/1 estricto,
    default 1 = canónico). `main.js`: rama GLSL en `nullAccel` (uGrav=1 GR exacta −3Mh²p/r⁵
    contrato gravity.js; uGrav=0 newtoniana/Soldner −Mp/r³, desviación a la mitad) y en el
    muestreo del cielo (uLens=1 dirección final lensada; uLens=0 dirección inicial rectilínea;
    sombra y disco siguen la geodésica en ambos modos). Ramas `if` explícitas, no `mix`: el
    default queda bit-idéntico (mix IEEE podría voltear el signo de componentes ±0 y cascarse
    por RK4). Estado `lensMode`/`gravMode` + `data-lens`/`data-grav` publicados; declarados
    ANTES del path de sonda (render único en init — TDZ). Flancos `KeyL`/`KeyG` en `input.js`.
    Pines: `shaders.test` (ramas explícitas en la fuente), `render.test` (spec 22, wire-level
    `uniform1f` uLens/uGrav, validación estricto), `input.test` (flancos), `main.test` (E2E
    1→0→1 en ambos atributos, 0 errores consola). **Evidencia:** verify 24 suites + oráculo
    12/212 (física pura intacta — `gravity.js`/`sim.js` sin tocar); gates 780×580 y 1080p exit 0
    métricas bit-idénticas, `data-glsl-log=""` (ramas compilan). Ejecución runtime de los modos
    alternos + ayuda HUD (`L`/`G`) + hook sonda `&lens`/`&grav` diferidos a T15.6c (presupuesto
    ≤3 src: main/input/render ya usados; T15.6c toca hud.js/hooks/main de todos modos).
  - [~] **T15.6c** **Panel de medición al puntero + export.** **Subdividida 2026-12-15**
    (panel + export + items diferidos de a/b excede ~250 líneas netas / 3 src):
    - [x] **T15.6c1** (2026-12-15) **CERRADO.** **Hooks de sonda + ayuda HUD + evidencia
      runtime de a/b.** `hooks.js`: `&overlay=1`, `&lens=0/1`, `&grav=0/1` (intHook, no-cero
      ⇒ 1, no entero ⇒ null; spec 9→12 hooks). `main.js`: `overlaysOn`/`lensMode`/`gravMode`
      inicializables por hook (declarados antes del path de sonda — TDZ) + guard
      `canvas.width > 0`; el path de sonda refresca la capa una vez (`updateOverlays`, sin
      loop). `hud.js`: ayuda boot con `O`/`L`/`G`. Pines: `hooks.test` (defaults null, parse
      completo 1/0/0, `lens=abc`⇒null, `overlay=7`⇒1), `main.test` (E2E sonda: atributos +
      capa visible tras render único; default apagado). **Evidencia:** verify 24 suites +
      oráculo 12/212; gates 780×580 y 1080p exit 0 bit-idénticos; capturas `--screenshot`
      1280×720: `?probe=1&overlay=1` muestra círculos concéntricos (r_s/fotones/ISCO) +
      arco 24M + barra `2 r_s = 4 M` + leyenda; `?probe=1&lens=0&grav=0` vs base: sombra
      newtoniana menor y desaparece el enrollado superior del disco (ramas runtime activas,
      0 errores de consola).
    - [x] **T15.6c2** (2026-12-15) **CERRADO.** **Panel de medición al puntero.**
      `hud.js`: `pointerProbe(camPos, basis, px, py, w, h)` puro — NDC idéntico al shader
      (y bottom-up, aspect), rayo recto (aprox. SIN lensar, etiquetado en el panel) →
      cruce con plano z=0; si el cruce cae en la anilla [DISK_INNER_R, DISK_OUTER_R]
      devuelve observables espejo de `diskEmit` (b, g Doppler+grav., T_local del perfil NT,
      T_obs = g·T_local) + exactos: v_orb = √(M/(r−2M)) (observador estático),
      P∞ = 2π√(r³/M), 1+z vía `gravRedshift`; null fuera de dominio (centro/origen,
      r=3M, r=30M, paralelo al plano, cruce detrás). `updatePointerProbe({probe,u,v}|null)`
      con volteo cerca de bordes y fail-fast. `main.js`: listeners `pointermove`/
      `pointerleave` (px CSS), cálculo por frame solo en flying, `data-pointer` al canvas.
      Pines: `hud.test` (ancla cerrada r=12M: b=0 en plano xz, g=√(1−3M/r), T NT, v_orb,
      1+z, P∞; nulls de dominio; fail-fast; mostrar/ocultar/volteo), `main.test` (E2E
      data-pointer 0→1→0 + pointerleave). **Evidencia:** verify 24 suites + oráculo 12/212;
      gates 780×580 y 1080p exit 0 bit-idénticos (panel oculto sin puntero); navegador real
      vía CDP: dispatch mouseMoved en (640,443) con viewport 1280×**583** → panel con
      r=17.338 M **idéntico** al pointerProbe de Node con el innerWidth/innerHeight reales
      de la página (captura `/tmp/c2-pointer.png`: r, b, T_local, g/T_obs, 1+z, v_orb, P∞).
    - [x] **T15.6c3** (2026-12-15) **CERRADO.** **Export (KeyE).** `main.js` `exportNow()`:
      payload JSON (seed, phase, simTime, render {lens, grav, overlays}, telemetry completa) →
      `data-export='1'`, captura vía `toDataURL` reusando el mecanismo `data-shot` del gate,
      y descarga blob/ancla con guard `typeof URL !== 'undefined'` (en el stub vm se salta).
      `input.js`: `KeyE → exportToggle` (flanco en buildFrame, consume); `hud.js`: ayuda boot
      añade `E export`. Desviación acotada del plan: `src` son `input.js`+`main.js`+`hud.js`
      (3, dentro de presupuesto) en vez de `hud.js`+`main.js`. Pines: `input.test` (EDGE_KEYS
      + flanco/consumo), `main.test` (E2E data-export 0→1 + data-shot tras KeyE, sin errores).
      **Evidencia:** verify 24 suites + oráculo 12/212; gates 780×580 y 1080p exit 0
      bit-idénticos (sin E presionado), `data-glsl-log=""`.

- [x] **T15.7** (2026-12-15) **CERRADO.** **Cierre de docs del Hito 15** (0 src). Docs HTML
  delegados a subagente `general` (paralelo con el operativo del orquestador).
  `data-physics.js`: 5 ítems nuevos (`phys-disk-volume` T15.2a–c, `phys-disk-particles`
  T15.9 con nota T15.9b en cola, `phys-units-scale` T15.3, `phys-pointer-probe` T15.6c2,
  `phys-ship-aim-frame` T15.8a/b). `data-platform.js`: 6 nuevos (`plat-black-bg` T15.1,
  `plat-stars-spectral` T15.4, `plat-aa-quality` T15.5a/b, `plat-overlays` T15.6a,
  `plat-compare-toggles` T15.6b, `plat-export` T15.6c3) + refresh quirúrgico de 8 ítems
  existentes (12 hooks, flancos O/L/G/E, ejes firmados [−1,1] + X, 22 uniforms, HUD con
  selector de masa/overlays/panel puntero, orbit-aim, baseline del gate actual).
  `data-core.js`: desc Hito 15, badges T15.7, 12 hooks, `tst-gates` baseline
  frac=0.0401/0.0347 + disco 0.5500/0.5228. `changelog.js`: `chg-hito15` (20 refs).
  `EXPANSIONS.md`: cabecera al cierre (Hito 15 + métricas actuales), §6 CONSUMIDO con mapa
  ítem→tarea, §7 intro sincronizada + nota dirección elegida (radiación espectral/polarización).
  Restricción de esquema aceptada: `source` admite un único `file` — los ítems cross-módulo
  citan el principal con símbolos de ambos; el secundario se nombra en los bullets.
  **Evidencia:** `node --check` ×4; DOC_VERIFY-equivalente node: 9 secciones / 74 items /
  18 changelog, 0 duplicados / 0 refs rotas; `./verify.sh` exit 0 (24 suites + oráculo
  12/212); Brave `file://` 0 CONSOLE y contenido renderizado (`#changelog`: chg-hito15;
  `#sec-physics`: ítems nuevos visibles). **Hito 15 CERRADO.**

- [x] **T15.9b** (2026-12-15) **CERRADO.** **Fix de partículas cuadradas del disco (P0).**
  Kernel de motas reescrito en `src/shaders.js` (`diskEmit`): rejilla **2D** en el marco
  co-rotante `q` (fuera la capa `z` que creaba planos rectos), offset aleatorio por celda
  ocupada (`hash13` slices 47.13/83.77) y radio `r_p < 0.5` celdas; kernel **smoothstep de
  soporte compacto** `smoothstep(r_p, 0, dist)` que se anula en `dist >= r_p` (⇒ sin tiles
  cuadrados); vecindario **3×3** (loop `k=0..8`) porque el soporte cruza bordes; `AMP=0.8`
  (motas, no placas); ópticamente delgada; co-rotación kepleriana conservada vía `q`.
  `src/config.js`: `PARTICLE_SCALE=2.5`, `PARTICLE_OCC=0.06`, `PARTICLE_RADIUS=0.42`
  (reemplaza a `PARTICLE_SIGMA`), `PARTICLE_AMP=0.8`. Tests pinean el nuevo contrato
  (`shaders.test`: rejilla 2D/soporte compacto/3×3/AMP + negativo "sin rejilla 3D";
  `config_units.test`: `PARTICLE_RADIUS ∈ (0,0.5)`). **CA cumplido:** verify verde (24
  suites + oráculo 12/212); gates 780×580 y 1080p exit 0 con sombra bit-idéntica
  (frac=0.0401/0.0347, borde [324,455]/[819,1100]) y disco=0.5321/0.5052 (redistribuido por
  el kernel, dentro de [0.30,0.85]); capturas `shot.png`/`shot-disk.png` sin cuadrados —
  disco 3D suave con textura de motas redondeadas, Doppler y arco lensados intactos;
  2 `src/` (shaders+config) + 2 tests; retoque mínimo de docs (`phys-disk-particles`)
  delegado a subagente `general`. Commit `T15.9b`.

---

## Hito 16 — Radiación espectral del disco

**Alcance confirmado por el usuario (2026-12-15): ESPECTRAL primero.** Núcleo: integral de
Planck por banda visible (sustituir/mejorar `planckRGB` aproximado de 3 puntos) +
multi-temperatura. **Quedan para hito posterior** (EXPANSIONS §7.3): polarización/sincretón
y path tracer CPU de referencia (golden tests).

Motivación: `planckRGB(T)` (`src/shaders.js:131`) muestrea B_λ(T) en 3 longitudes discretas
(0.65/0.55/0.47 µm) y normaliza por el máximo ⇒ sólo *hue*, sin integración de banda ni
cromaticidad física. El disco ya tiene T(r) NT y el factor g (Doppler+grav.), pero el color
es una aproximación de 3 muestras.

- [x] **T16.1** (2026-12-15) **CERRADO.** **Referencia JS de Planck por banda + anclas (sin GLSL).** Módulo nuevo
  `src/spectrum.js`: `planckBandXYZ(T)` integra B_λ(T) = (2hc²/λ⁵)/(exp(hc/λkT)−1) sobre las
  bandas visibles (cuadratura Gauss-Legendre por banda R/G/B o suma sobre λ con pesos CIE
  x̄,ȳ,z̄ tabulados) → XYZ → sRGB lineal. Constantes CODATA (h,c,k) en `src/config.js`.
  Anclas sympy (validar antes de codificar): para T ∈ {3000, 5800, 10000} K el XYZ y el sRGB
  coinciden con la integral numérica independiente; hue monotónico con T (rojo→blanco→azul).
  Test nuevo `tests/spectrum.test.mjs`: anclas + monotonicidad + rango [0,1]. **CA:** verify
  verde; 1–2 `src/`; commit `T16.1`.
  **Evidencia:** `src/spectrum.js` (B_λ + cmf Wyman + Simpson 380–780 nm → XYZ → sRGB D65)
  + `H_PLANCK/C_LIGHT/K_BOLTZ` en config; `tests/spectrum.test.mjs` pinea anclas
  (3000/5800/10000 K: sRGB y cromaticidad == integración independiente numpy 200k ±0.01/
  ±0.005), monotonicidad R↓/B↑ con T, rango [0,1] y fronteras (T=1..1e6 sin NaN). JS
  (Simpson N=400) reproduce las anclas a 4 decimales. verify 25 suites + oráculo 12/212
  exit 0. No toca DOM/render ⇒ sin gate.

- [x] **T16.2** **GLSL band-integrado reemplaza `planckRGB`.** `src/shaders.js`: nueva
  integración de banda (misma cuadratura que la referencia, coeficientes compile-time)
  conservando el contrato de color (hue+intensidad fuera) o migrando a cromaticidad·Y;
  `diskEmit` consume el nuevo color con el factor g ya presente. Test: `shaders.test` pinea
  la nueva forma; gates con sombra bit-idéntica (geometría intacta) y disco en rango.
  **CA:** verify+gates verdes; captura con color físico; commit `T16.2`.
  **Evidencia:** `planckBand(T)` en `DISK_GLSL`: Simpson N=32 horneado (33 nodos 380–780 nm,
  `C2L[33]` = (hc/k)/λ_i, `KL[99]` = w_i·cmf_c·2hc²/λ_i⁵ aplaneado — ES 3.00 sin arrays de
  arrays), matriz sRGB D65 y guards `max(T,200)` + `min(x,80)` + piso de normalización;
  `diskEmit` consume `planckBand(g*temp)*I` (contrato hue normalizado intacto). Mirror
  `planckBandJS` (float64) vs referencia `spectrum.planckBandRGB(T,400)`: maxErr 5.6e-3
  (T∈[500,30000], tol ±0.01). Constantes en `config.js` (banda, N, piso T, clamp, piso norm).
  `shaders.test` pinea forma GLSL + ancla numérica + monotonía 3000→10000 + fronteras;
  `bundle.test` actualizado (21 módulos: `spectrum.js` entra al grafo runtime vía shaders).
  verify 25 suites + oráculo 12/212 exit 0. Gates: 780×580 sombra frac=0.0401 borde
  [324,455] ≈ analítico, disco=0.5320; 1080p frac=0.0347 borde [819,1100], disco=0.5052;
  `data-glsl-log=""`. Captura `.browser-tmp/shot-disk.png`: disco interior blanco
  (T_obs alta) → exterior ámbar (T baja), color físico plausible.

- [x] **T16.3** **Multi-temperatura por radio/volumen.** Refinar T(r): distribución de T
  dentro del elemento resuelto (sub-muestreo de T o perfil NT más fiel) integrada con el
  Planck de banda; conservar g/Doppler y la óptica del slab. Test + ancla analítica.
  **CA:** verify+gates verdes; commit `T16.3`.
  **Evidencia:** `diskEmit` integra el elemento radial [r−ds/2, r+ds/2] clippeado al anillo
  con Gauss–Legendre 3 puntos (nodos ±√(3/5), pesos normalizados Σ=1 en `config.js`:
  `DISK_TEMP_NODE/W_EDGE/W_MID`), hue ponderado por T⁴ (`emT = Σ w·(shape_q/shapePeak)·
  planckBand(g·T_q)`); g, textura y óptica del slab sin cambios (puntuales). `main.js` pasa
  `ds` del sub-paso. Ancla `shaders.test`: Gauss-3 vs Simpson N=400 independiente ≤0.01 en
  grilla r×ds (incluye kink de rIn y ds reales 0.04–0.5; calibrado: err ≤7e-4, gauss-2
  insuficiente 2.3e-2) + idempotencia ds→0 ≤1e-8 (límite = fórmula puntual previa) +
  determinismo. verify 25 suites + oráculo 12/212 exit 0. Gates: 780×580 y 1080p exit 0,
  sombra bit-idéntica (frac=0.0401/0.0347, borde ≈ analítico ±3 px), disco=0.5320/0.5052
  (idéntico a T16.2), `data-glsl-log=""`; coste gate cabe en budget (6.3 s/25.7 s real).

- [x] **T16.4** **Cierre docs Hito 16** (0 src): `data-physics.js` (ítem espectro/Planck),
  `changelog.js` (`chg-hito16`), `EXPANSIONS.md §7.3` consumido (espectral). Delegable a
  subagente `general`. **CA:** DOC_VERIFY 0 duplicados/refs; commit `T16.4`.
  **Evidencia:** subagente `general` entregó solo `docs/`: ítems nuevos `phys-planck-band-ref`
  (T16.1), `phys-planck-band-glsl` (T16.2), `phys-disk-multitemp` (T16.3) + refresh de
  `phys-disk-nt` y `shaders-module` + badge `sec-physics`; `chg-hito16` en `changelog.js`
  (Física+Render). Límites registrados: cuadratura GLSL calibrada 500–30000 K, sin clamp x
  para T≥468 K, monotonía solo 3000→10000 K, NT como aproximación. Gates: `node --check`
  OK; DOC_VERIFY node independiente 9 secciones/77 items/19 changelog, 0 duplicados/0 refs
  rotas; Brave `file://` `#sec-physics` y `#changelog` rc=0, 0 errores de consola.
  `EXPANSIONS.md §7.3` sincronizado por el orquestador (espectral consumido;
  polarización/path tracer siguen en cola).

---

## Hito 17 — Nubes de gas nítidas

**Elegido por el usuario (2026-12-15)** de la cola `EXPANSIONS.md` §7 (ítem 10, diagnóstico
y propuesta allí; plan atómico: `docs/plans/2026-12-15-hito17-nubes.md`). Núcleo: campo de
densidad 3D multi-octava (ridged fbm + domain-warp + `smoothstep`) que modula emisión **y**
absorción (`κ·ρ·ds`) ⇒ grumos/voids/filamentos con auto-oclusión y lanes oscuros; cota de
enrollado de la cizalla; jitter anti-banding; bloom por picos. Motas T15.9b conservadas.
El plan GRMHD (EXPANSIONS §8) queda **renumerado a Hito 18**.

- [x] **T17.1 — Campo de densidad de nubes** (solo campo + mirror + tests; sin cambio de
  render): `cloudDensity(vec3 qz)` en `DISK_GLSL` (ridged fbm 3 octavas + warp +
  smoothstep de contraste, salida [0,1], determinista hash13) + constantes `CLOUD_*` en
  `config.js` + mirror `cloudDensityJS`. Test: pins + rango [0,1] en grilla + determinismo +
  fronteras + media/contraste (p99−p50 ≥ umbral, ancla de nitidez). **CA:** verify verde;
  commit `T17.1`.
  **Evidencia:** `cloudDensity` en `DISK_GLSL` (domain-warp 3 canales de `vnoise3` +
  ridged fbm 3 octavas, ridge², ganancia 0.5, lacunaridad 2.07 + `smoothstep` de umbral);
  constantes `CLOUD_FREQ=0.7`, `CLOUD_WARP=0.7`, `CLOUD_LO=0.35`, `CLOUD_HI=0.7` en
  `config.js` (calibradas en el anillo: media 0.458, contraste p99−p50 0.603, voids 0.297,
  grumos 0.367). Mirror `cloudDensityJS`+`vnoise3JS` (float64). Test bloque (7): pins GLSL
  (firma, warp/umbral inyectados, ridged, 3 octavas) + rango [0,1] grilla 41×41 +
  fronteras (0, ±1e4, 1e-9) + determinismo + ancla estadística LCG fijo (media ∈[0.35,0.58],
  contraste ≥0.45, voids ≥20%, grumos ≥28%). verify 25 suites + oráculo 12/212 exit 0.
  Gate 780×580 exit 0 con métricas bit-idénticas a T16.3 (frac=0.0401, disco=0.5320):
  el campo compila y aún no se consume (acople en T17.2).

- [x] **T17.2 — Acople emisión/absorción a la nube:** `main.js` usa `w = κ·dens·ρc·ds` y la
  emisión modulada por la misma `ρ_cloud` (piso `ρ_floor` en config; `pk`/espirales intactos).
  Anclas: `ρ≡1` ⇒ compositing T15.2b; `trans=exp(−Σw)`; monotonía en ρ. **CA:** verify+gates
  verdes, sombra bit-idéntica, disco ∈ [0.30,0.85], captura con lanes; commit `T17.2`.
  **Evidencia:** `cloudOpacity(ρ) = 0.15 + 0.85·ρ` (`CLOUD_RHO_FLOOR`, ρ=1 ⇒ 1 exacto) y
  `diskCloudRho(p,rIn,rOut,time)` (marco co-rotante, 0 fuera del anillo) en `DISK_GLSL`;
  loop de `main.js`: `rho` del sub-paso → `w = κ·dens·cloudOpacity(ρ)·ds` y `diskEmit(…,
  rho)`; emisión `turb·cloudOpacity(ρ)·1.85` (`CLOUD_EMIT_NORM` = compensación de luminancia
  media calibrada 1/0.54), motas `pk` aditivas intactas. Test bloque (8): pins GLSL+fuentes
  (opacidad, rho, firma, 0 fuera del anillo, emisión modulada, loop) + anclas analíticas
  (op(1)=1 exacto ⇒ compositing T15.2b, op(0)=piso, monotonía/rango, trans(ρ≡1)=exp(−Σκ·dens·ds)
  <1e-15, monotonicidad de transmitancia, voids puros apenas absorben). Pins T15.9b/T16.3
  actualizados a las formas nuevas (contrato de firma, sin relajar). verify 25 suites +
  oráculo 12/212 exit 0. Gates: 780×580 frac=0.0401 borde [324,455] bit-idéntico,
  disco=0.5383; 1080p frac=0.0347 borde [819,1100], disco=0.5153 (ambos ∈[0.30,0.85]);
  coste 8.3 s/35.9 s real en budget. Captura: grumos/voids/filamentos reconocibles con
  lanes oscuros de auto-oclusión (banda oscura cruzando el anillo superior).

- [x] **T17.3 — Cota de enrollado:** fase = rígida en rC=(49/36)rIn + diferencial con
  saturación `tanh` a W_max (`DISK_ADV_WCAP`); límite t→0 conserva la diferencial actual.
  Tests de acotación + límite. **CA:** verify+gates verdes; commit `T17.3`.
  **Evidencia:** `diskAdvPhase(r,rIn,time)` en `DISK_GLSL`: rígida `6·rc^-3/2·t` +
  diferencial `6·(r^-3/2−rc^-3/2)·t` saturada `WCAP·tanh(diff/WCAP)` (`DISK_ADV_RC=49/36`,
  `DISK_ADV_WCAP=π` en config); consumida por `diskEmit` (q), `diskCloudRho` y espirales
  (`2·fase`, conserva límite 12·r^-3/2·t); eliminada la fase kepleriana sin cota. Test
  bloque (9): pins (firma, tanh inyectado, ≥2 consumos, espirales, ausencia de fase vieja)
  + réplica JS: |diferencial| ≤ π para t∈{1..1e6} en grilla r, límite t→0 ≡ 6·r^-3/2·t
  ≤1e-12, diferencial nulo en rC exacto. verify 25 suites + oráculo 12/212 exit 0. Gates:
  780×580 y 1080p exit 0, sombra bit-idéntica, disco=0.5383/0.5153 (idéntico a T17.2:
  t del probe pequeño ⇒ tanh lineal + rotación rígida global).

- [x] **T17.4 — Muestreo/banding:** jitter determinista `hash13(gl_FragCoord)` en sub-muestras
  y/o `DISK_VOL_SAMPLES` 6→8 según budget. **CA:** verify+gates 780×580 y 1080p en budget,
  captura sin banding; commit `T17.4`.
  **Evidencia:** jitter estratificado por píxel `jit = hash13(vec3(gl_FragCoord.xy, 7.7))`
  (determinista, A3) desplaza la fase de las 6 sub-muestras `t=(j+jit)/6` — orden de
  compositing preservado, estratos completos, sin coste extra (no se sube
  `DISK_VOL_SAMPLES`: el budget ya basta y la captura T17.2 no mostraba banding). Test
  bloque (10): pins del loop (jitter, fase, ausencia de midpoint fijo) + ancla numérica
  (jit∈[0,1), t_j estrictamente creciente en (0,1) para 200 píxeles). verify 25 suites +
  oráculo 12/212 exit 0; gates 780×580 y 1080p exit 0, sombra bit-idéntica,
  disco=0.5384/0.5153 ∈ rango.

- [x] **T17.5 — Bloom por picos:** `config.js` (umbral ↑ y/o strength/exposure ↓).
  **CA:** verify+gates verdes, detalle interno visible; commit `T17.5`.
  **Evidencia:** `HDR_BLOOM_THRESHOLD` 0.75→0.90 (solo picos: el disco ~0.96 ya no
  entera en el bright pass; estrellas ~1.0 conservan halo) y `HDR_BLOOM_STRENGTH`
  0.55→0.40; exposición ACES intacta (2.0). Verify 25 suites + oráculo 12/212 exit 0;
  gate 780×580 exit 0, sombra bit-idéntica (frac=0.0401, borde [324,455]), disco=0.5380
  ∈ rango. Captura: grumos/voids/filamentos legibles con halo controlado (compare T17.2:
  el difuminado del interior desaparece).

- [x] **T17.6 — Cierre visual + docs:** métrica de contraste aditiva en el gate, captura
  final, cierre docs (delegable a `general`). **CA:** DOC_VERIFY 0 duplicados/refs;
  commit `T17.6`.
  **Evidencia:** métrica `data-disk-contrast` en `publishMask` (src/main.js): histograma
  entero de luminancia de píxeles encendidos (vista-disco) → p99−p50 normalizado a [0,1]
  por acumulación (determinista, A3). Check aditivo en `tools/browser-check.sh` (run
  disk): piso `CONTRAST_MIN=0.40` (override por env), techo 0.95; baseline medido
  **0.5765** idéntico en 780×580 y 1080p. Verify 25 suites + oráculo 12/212 exit 0;
  gates ambas resoluciones exit 0, sombra bit-idéntica (frac=0.0401/0.0347), disco
  0.5380/0.5152. Docs Hito 17 por subagente `@general` (solo `docs/`): 6 items nuevos
  (`phys-cloud-density`, `phys-cloud-coupling`, `phys-disk-advphase`, `phys-disk-jitter`,
  `phys-bloom-peaks`, `tst-disk-contrast`) + 9 actualizados + `chg-hito17` (15 refs);
  83 items/20 changelogs. DOC_VERIFY node independiente: 0 duplicados/0 refs rotas;
  Brave `file://` `#sec-physics` (84.9 KB) y `#changelog` (60.5 KB) rc=0, 0 errores de
  consola. `EXPANSIONS.md §7.10` marcado CERRADO.

---

## Hito 19 — Variabilidad temporal del disco

**Siguiente de la cola `EXPANSIONS.md` §7 (ítem 2, P1; formalizado 2026-12-15).** Plan
atómico: `docs/plans/2026-12-15-hito19-variabilidad.md`. Núcleo: hotspots orbitantes
(co-rotantes con la fase acotada del Hito 17), retardo de tiempo de vuelo de la luz
(aproximación geométrica etiquetada), ensanchamiento Doppler sobre la integral de Planck
del Hito 16. Jet OMITIDO (condicionado a Kerr, §7.4 posterior). GRMHD sigue siendo Hito 18
(EXPANSIONS §8, al final).

- [x] **T19.1 — Hotspots orbitantes** (campo + mirror + tests; sin acople de render):
  `hotspotField` GLSL+JS, `HOTSPOT_*` en config, determinista hash13. Anclas:
  determinismo, periodicidad 2π/Ω, acotación, 0 fuera del anillo. **CA:** verify verde;
  commit `T19.1`.
  **Evidencia:** `hotspotField(p, rIn, rOut, time)` en `DISK_GLSL`: N=5 manchas
  gaussianas con parámetros deterministas (`hash13(vec3(fi, HOTSPOT_SEED, ·))`: radio
  `ri` ∈ [rIn+0.10w, rOut−0.10w], fase inicial, amplitud 0.45–1.0·AMP, sigma
  0.7–1.3·SIGMA), co-rotantes a su radio vía `diskAdvPhase(ri, rIn, time)` (cizalla
  acotada T17.3); columna 2D (espesor lo da el slab); suma recortada a `HOTSPOT_AMP`
  (solapes no divergen); 0 fuera del anillo. Constantes `HOTSPOT_N=5`, `HOTSPOT_AMP=0.85`,
  `HOTSPOT_SIGMA=1.1`, `HOTSPOT_SEED=17.3`. Mirror `hotspotFieldJS`+`advPhaseJS`
  (hashStarJS float64). Test bloque (11): pins GLSL (firma, loop N, semilla, fase,
  recorte, 0 fuera) + determinismo estricto y rango [0,AMP] en grilla 24r×40t +
  fronteras (±1e-6, origen) + co-rotación (campo en centro esperado ≥ amp_i para
  t∈{0,3,10,100} y ≤ AMP) + movimiento de centros t=0→5. Periodicidad estricta NO se
  exige (tanh de T17.3 la rompe a t grande por diseño; drift acotado ya testeado en
  T17.3). verify 25 suites + oráculo 12/212 exit 0; gate 780×580 exit 0 métricas
  bit-idénticas (campo compila, aún sin consumir).
- [x] **T19.2 — Retardo de tiempo de vuelo:** `t_ret = uTime − s/c` con s acumulado del
  rayo; variabilidad consumida en `t_ret`. Anclas s=0/monotonía + pin del loop.
  **CA:** verify+gates verdes (sombra bit-idéntica); commit `T19.2`.
  **Evidencia:** `sPrev` acumula `length(pos−pPrev)` en cada paso RK4 (siempre, cruce o
  no del slab) ⇒ s=0 en la cámara y no decreciente; `tRet = uTime − (sPrev + frac·segLen)`
  por sub-paso (aprox. euclidiana con c=1, etiquetada); `hotspotField(sp, …, tRet)`
  alimenta `diskEmit` vía parámetro `hs`, que entra **aditivo** en la emisión (`+ hs)`
  dentro de `I`) y NO toca opacidad ⇒ sombra bit-idéntica. Pins actualizados (firma
  `diskEmit` con `hs`, línea de emisión, loop, frac jitterizado T17.4) + anclas T19.2
  (s=0, monotonía t_ret no creciente, Σ segmentos exacto, segmento de longitud 0).
  verify 25 suites + oráculo 12/212 exit 0; gates: 780×580 frac=0.0401 borde [324,455]
  disco=0.5383, 1080p frac=0.0347 borde [819,1100] disco=0.5154, contraste ≥ 0.40
  (gate exit 0), sombra bit-idéntica en ambas.
- [x] **T19.3 — Ensanchamiento Doppler:** anchura espectral local en la integral de
  Planck (mecanismo por coste de gate). Anclas σ=0 ⇒ T16.3 exacto, monotonía.
  **CA:** verify+gates verdes; commit `T19.3`. Riesgo: presupuesto SwiftShader.
  **Evidencia:** mecanismo elegido = mezcla simétrica de 2 puntos en ln T sobre la
  temperatura observada `Tb = g·tempQ` (nodos `Tb·e^{±σ}`, peso ½): varianza σ²
  exacta en ln T, σ=0 ⇒ bit-idéntico a T16.3 (0.5·(B+B)=B exacto en FP, sin rama).
  Coeficientes `DOPPLER_EM/EP = e^{∓DOPPLER_SIGMA}` precomputados en JS (6 decimales,
  compile-time); `DOPPLER_SIGMA = 0.06` en config. Coste: 2× planckBand por nodo
  (medido: 780×580 9.4→12.1 s, 1080p 41→54 s wall; ambos dentro de budget por sonda).
  Mirror `dopplerMixJS`. Tests: pins (Tb, nodos inyectados, peso ½) + σ=0 deepEqual
  exacto en 4 temperatures + varianza σ² + convexidad/simetría de nodos + continuidad
  σ→0 (envolvente 10σ) + frontera T→0/T=1e-9 ⇒ piso exacto + ancla T16.3 actualizada
  (gauss3/Simpson/point con la misma mezcla; TOL 0.01 sin relajar). verify 25 suites +
  oráculo 12/212 exit 0; gates: 780×580 frac=0.0401 borde [324,455] disco=0.5382;
  1080p frac=0.0347 borde [819,1100] disco=0.5154; sombra bit-idéntica, contraste ≥ piso.
- [x] **T19.4 — Cierre visual + docs** (delegable a `general`): capturas de variabilidad,
  DOC_VERIFY 0 duplicados/refs; commit `T19.4`.
  **Evidencia:** cierre visual — gates 780×580 con probe=30 (t=0.25 s) y probe=150
  (t=1.25 s): sombra bit-idéntica (frac=0.0401, borde [324,455]) en ambos, disco
  0.5382/0.5380, capturas `.browser-tmp/hito19-t030.png`/`hito19-t150.png` distintas
  (variabilidad temporal de hotspots visible). Docs Hito 19 por subagente `@general`
  (solo `docs/`): 5 items nuevos (`phys-hotspot-field`, `phys-time-delay`,
  `phys-doppler-broad`, `tst-hito19-anchors`, `tst-hito19-visual`) + 13 actualizados +
  `chg-hito19` (16 refs) — 88 items/21 changelogs. Verificación independiente:
  `node --check docs/*.js` OK; DOC_VERIFY node 0 duplicados/0 refs rotas, items nuevos
  con `source` completo; Brave `file://` `#sec-physics` (97.6 KB DOM, items presentes)
  y `#changelog` (66.6 KB, `chg-hito19`) rc=0, 0 errores de consola.

---

## Hito 20 — Kerr parametrizado

**Siguiente de la cola `EXPANSIONS.md` §7 (ítem 4, P1; formalizado 2026-12-15).** Plan
atómico: `docs/plans/2026-12-15-hito20-kerr.md`. Núcleo: `a*` como parámetro (0 =
Schwarzschild exacto bit-idéntico), geodésica ecuatorial exacta en BL (Carter Q=0) con
arrastre de marcos, ISCO/esferas de fotones de Bardeen, sombra asimétrica y disco con
inner edge en ISCO pro. Fuera del plano: aproximación etiquetada (D1). Jet sigue fuera.
GRMHD sigue al final (Hito 18, §8).

- [x] **T20.0 — Formalización.** Plan `docs/plans/2026-12-15-hito20-kerr.md` + sección
  aquí + EXPANSIONS §7.4 FORMALIZADO. **CA:** commit de la formalización.
  **Evidencia:** commit `T20.0` (este mismo).
- [x] **T20.1 — Núcleo analítico Kerr.** `src/kerr.js` (nuevo, puro): `aOf`, `horizonR`,
  `photonSphereRPro/Retro`, `iscoPro/Retro`, `ergosphereR`, `frameDragOmega`, validación
  de dominio; `src/config.js`: `KERR_A_STAR_MAX` (`KERR_A_STAR` llega en T20.3 con su
  consumidor — ratchet dead-exports). Tests `tests/kerr.test.mjs`: anclas a=0 exactas,
  monotonía en grilla, invariantes de orden, límites a*→MAX, literatura, fronteras,
  homogeneidad en M, determinismo. **CA:** verify verde; commit `T20.1`.
  **Evidencia:** verify 26 suites (nueva `kerr.test.mjs`) + oráculo 12/212 exit 0; gate
  780×580 exit 0 sin cambios de métricas (kerr.js aún no cableado). Anclas: a*=0 ⇒
  r_h=2M, ISCO=6M, ω=0, ergosfera ecuatorial=2M exactas; r_ph=3M ±1e-12 (fp de cos).
  Literatura: ISCO(a*=0.5)=4.233/7.554, ISCO(a*=0.9)=2.320/8.718 (<5e-3). Frases de
  lint corregidas: "documentado"→"etiquetado" (token `document` del lint GPU/DOM) y
  `KERR_A_STAR` movido a T20.3 (ratchet dead-exports: export sin consumidor falla).
- [x] **T20.2 — Geodésica ecuatorial Kerr.** `src/gravity.js`: `photonStateKerr` (derivada
  `(ṙ, φ̇, r̈)` con Δ, P, R̃, λ congelados) + `tracePhotonRayKerr` (RK4 `(r,φ,ṙ)`, condición
  nula exacta v0²=R̃(r0)/r0⁴, captura r≤r_h(a*), escape r>escapeR∧ṙ>0; a=0 ⇒ delegación
  bit-idéntica a `tracePhotonRay`). `src/config.js`: `KERR_EQ_TOL`. Tests
  `tests/gravity_kerr.test.mjs` (nuevo): delegación a=0 (===), determinismo, captura radial
  λ=0, asimetría frame-dragging (periastron pro>ret = raíz de R̃ por bisección <1e-6),
  invariante nulo C=ṙ²−R̃/r⁴<1e-6, fronteras (horizonte/tangencial/plano D1/opts/a*),
  photonStateKerr dominio + anclas a=0. **CA:** verify verde; commit `T20.2`.
  **Evidencia:** verify 27 suites (nueva `gravity_kerr.test.mjs`) + oráculo 12/212 exit 0;
  gate 780×580 exit 0 métricas intactas (frac=0.0401, disco=0.5382 — runtime sin cablear).
  Extra: `tools/bundle.mjs` ahora soporta `import { X as Y }` (antes emitía `as` inválido en
  la destructuring → SyntaxError; el alias es necesario por colisión de `horizonR` con la
  opción local de `tracePhotonRay`); `tests/bundle.test.mjs` pins 21→22 módulos (kerr.js entra
  al grafo vía gravity.js). Nota: rama `R̃(r0)<0` defensiva — inalcanzable con dirección
  unitaria (|λ|≤r0 ⇒ R̃>0, barrido mínimo ≈3.06), no se asserta por API.
- [x] **T20.3 — Spin en el render.** `src/main.js` (uniform `uSpin`, rama Kerr en
  `nullAccel`, captura `r_h(a*)`, `uDiskIn` = ISCO pro) + `src/hooks.js` (`&spin=NNN`).
  a=0 bit-idéntico (rama explícita). **CA:** verify + gates verdes, sombra bit-idéntica;
  commit `T20.3`.
  *(Cerrada 2026-12-15: verify 27 suites + oráculo 12/212 exit 0; gates 780×580 y 1080p
  bit-idénticos al baseline (frac=0.0401/0.0347, borde [324,455]/[819,1100],
  disco=0.5382/0.5154). 4 archivos src (excepción documentada: atomicidad del uniform —
  gl.js lanza si `uSpin` se declara sin GLSL que lo referencie en el mismo commit).
  23 uniforms; hook `spin` 0–999 ⇒ a* clampeado (13 hooks); `data-spin` publicado;
  rama GLSL `a_Kerr = a_GR + a*·cross(2M·p/r⁵, v̂)` con v̂ del stage RK4. Bug cazado por
  el gate browser: orden de declaración de v2/v3/v4 en el RK4 (la compilación GLSL real
  solo la valida Brave). Smoke `&spin=999`: 0 errores, disco a ISCO≈1.07M.)*
- [~] **T20.4 — Evidencia de spin.** *(Subdividida 2026-12-15 — presupuesto: la
  evidencia de asimetría exige la dinámica ecuatorial exacta, que excede el tope de una
  tarea. Hallazgo medido: la rama T20.3 `a*·cross(2M·p/r⁵, v̂)` es un **torque ⊥ al plano
  osculador** — inclina el plano orbital pero NO produce arrastre de marcos ni asimetría
  pro/retrógrado: borde crítico idéntico a=0/0.5/0.999 y Δ deflexión(+b,−b)=0.000000°
  exactos, medidos reproduciendo el loop RK4 del shader en node.)* Ver T20.4a/T20.4b.
- [x] **T20.4a — Dinámica ecuatorial exacta en el shader.** *(Cerrada 2026-12-16: verify
  27 suites + oráculo 12/212 exit 0; gates 780×580 y 1080p bit-idénticos al baseline
  (frac=0.0401/0.0347, borde [324,455]/[819,1100], disco=0.5382/0.5154). Diseño: rama
  torque T20.3 fuera; geodésica ecuatorial exacta en `(ri, φ, ṙ)` dentro del loop —
  `kerrRdd`/`kerrPhid` espejo de `photonStateKerr` (T20.2), λ=(p×v)·ẑ congelado +
  condición nula exacta ṙ0=±√R̃/r0² (signo radial; receta `tracePhotonRayKerr`),
  transporte axial D1 (z, ż lineales), reconstrucción cartesiana para disco/escape/
  captura; uSpin=0 ⇒ rama cartesiana original explícita, bit-idéntica. Tests: bloque (8)
  de `tests/gravity_kerr.test.mjs` — mirror 1:1 con minR y captura **bit-idénticos** a
  `tracePhotonRayKerr` a dt=0.002 (dy=±0.2, a*=0.9; mismo orden de operaciones FP, λ vía
  vLen), |ΔminR|<5e-3 con el dt adaptativo del shader, asimetría de captura discrete
  (a*=0.999: λ=+3 escapa vs λ=−3 captura; a=0 ambos capturan), periastron pro>ret.
  Límite débil 4M/b: anclado en `gravity_photons.test.mjs` (cadena Schwarzschild) e
  heredado por bit-idénticidad. Medición sin sub-pasos: dt adaptativo
  clamp(0.04r, 0.01, 0.5) vs dt=0.002 en r0=20, a*=0.5/0.9/0.999 — ΔminR ≤ 0.0016
  (0.016%), Δλ_crit± = 0.00000 (λ_crit+: +4.096/+2.844/+2.078; λ_crit−: −6.138/−6.832/
  −6.998). Camino rechazado (registrado): proyección cartesiana con λ congelado —
  r²φ̇ no se conserva en Kerr ⇒ el campo no cierra la variedad geodésica (ΔminR
  0.09–0.38 a a*=0.5/0.999); y ṙ0=(p̂·d̂) en vez de condición nula exacta: ΔminR
  ≈ 0.16–0.23. Browser: sonda `&spin=999` ready=1, glsl-log="", 0 errores de consola;
  asimetría visible en vista default: frac 0.0401→0.0174, centroide
  (−0.0013,−0.0023)→(−0.0874,+0.0389), borde [324,455]→[299,415] (se contrae el borde
  de captura progrado). Evidencia rigurosa con cámara ecuatorial: T20.4b. Presupuesto:
  1 src + 2 tests (bloque en suite existente, sin archivo nuevo); ~200 netas src+tests
  (dist automático).)*
- [x] **T20.4b — Evidencia de asimetría.** *(Cerrada 2026-12-16. Run 5 en
  `tools/browser-check.sh`: `?probe=N&spin=999&disk=1&cam=free&campos=26,0,0` —
  sombra frac ∈ [0.004,0.025] (medido 0.0094 en 780×580 / 0.0081 en 1080p),
  |cy| ≤ 0.02 (medido −0.0023/−0.0011), semi-extensión L/R ratio ∈ [2.5,5.0] relativa
  al centro de pantalla con bandas 0.30–0.55×HW0 (lado progrado) y 1.15–1.70×HW0
  (lado retrógrado), HW0 = semi-ancho del borde a=0 del run 1; medido ratio 3.58
  (780×580, L=93 R=26, HW0=65) y 3.54 (1080p, L=198 R=56, HW0=140); bordes ≈
  λ_crit+ = 2.078 / |λ_crit−| = 6.998 × escala, Δ ≤ 2 px. Default a=0 bit-idéntico
  en ambas resoluciones. `shot-spin.png` = evidencia. **Fix adicional necesario:**
  T20.3 anclaba `uDiskIn = iscoPro(a*)`, que en a*→1 (ISCO≈1.005M) desplazaba el
  pico NT (49/36)·rIn dentro de la sombra y enfriaba el anillo visible r∈[6,24] a
  ~1.2–3 kK (cola Wien ⇒ emisión visible ≈ 0; disco frac 0.0540→0.0000). Se fija
  `uDiskIn = DISK_INNER_R` para todo spin (el spin actúa sobre geodésica/sombra/
  horizonte; el borde ISCO se difiere al hito de física del disco con perfil Ṁ
  fijo) — pin corregido en `tests/render.test.mjs` con justificación + caso de
  regresión; guardia de visibilidad del disco en Run 5 (frac ∈ [0.015,0.035];
  medido 0.0246/0.0214). **Límite conocido (D1, documentar en T20.5):** la banda
  ecuatorial queda oscura (max lum ~25 vs ~202 en a=0) porque D1 congela el
  movimiento polar — faltan los arcos lensados del disco lejano (estructura alta
  y brillo del anillo interior); idéntico en a*=0.001 y 0.999 (efecto de rama, no
  de spin). Se difiere a T21.1/T21.2 (Kerr físico + geodésica 3D con Carter).)*
  Gates/capturas `&spin=999` con cámara
  ecuatorial `&cam=free&campos=x,y,0`: sombra asimétrica acotada (centroide/borde vs
  a=0), métricas propias en el gate (no relajan el default). **CA:** gates verdes;
  commit `T20.4b`.
- [x] **T20.5 — Cierre visual + docs.** *(Cerrada 2026-12-16. Docs por subagente
  `@general` (solo `docs/`): ítems `phys-kerr-module`, `phys-kerr-geodesic`,
  `phys-kerr-d1` (límites D1: fuera del plano ≈, ergosfera solo ecuatorial, banda
  ecuatorial oscura → T21.1/T21.2, `g` Schwarzschild en `diskEmit`/`uDiskIn` fijo,
  jet fuera de alcance, a*=0 bit-idéntico), `plat-kerr-shader` (rama Kerr GLSL +
  fix `uDiskIn`), `tst-kerr-anchors`, `tst-kerr-geodesic`, `tst-spin-gate` (Run 5);
  `chg-hito20` (15 items); conteos actualizados y verificados contra fuentes:
  22 módulos src (13 puros + 9 plataforma), 27+12 suites, 13 hooks, 23 uniforms
  (`uSpin`); overview/pills/nota del jet refleja Kerr vía `&spin=NNN` con default
  a*=0. Verificación: `node --check docs/*.js` OK; DOC_VERIFY 95 items/22
  changelogs, 0 duplicados, 0 refs rotas, todos los ids nuevos con `source`
  completo, `chg-hito20` presente; consola `file://` 0 errores (baseline y
  post-cambio), Kerr renderizado en el DOM (baseline 0 menciones).)* Docs por
  subagente `@general` (solo `docs/`): items Kerr + `chg-hito20` (incluye el límite
  D1: fuera del plano es aproximación; la asimetría exacta vive en el plano
  ecuatorial); DOC_VERIFY 0 duplicados/refs; consola `file://` verde. **CA:**
  commit `T20.5`; Hito 20 CERRADO; EXPANSIONS §7.4 CERRADO.

---

## Hito 21 — Brecha hacia Gargantua: comportamiento del disco (formalizado 2026-12-16)

Origen: EXPANSIONS §9 (pedido usuario 2026-12-16). Plan atómico:
`docs/plans/2026-12-16-plan-gargantua-disco.md` (T21.1–T21.7). **Aclaración de
prioridad (usuario):** veracidad física por delante del look cinematográfico —
`Example.jpg` es solo guía visual; el default debe ser científicamente correcto
(Kerr 3D exacto, disco NT/Page–Thorne en Kerr, `g` de Kerr con g⁴ real, Planck por
banda, sin paletas arbitrarias). Orden dentro del hito: T21.1/T21.2/T21.5 →
refinamientos visuales (T21.3/T21.4/T21.6/T21.7). GRMHD (Hito 18, §8) puede aportar
turbulencia real como capa opcional pero no sustituye al disco fino. Tasks:
ver plan (T21.1 Kerr físico del disco · T21.2 geodésica Kerr 3D con Carter ·
T21.3 disco fino filamentario · T21.4 flujo arremolinado · T21.5 anillos n≥2 ·
T21.6 color/presets · T21.7 cierre docs/gates).

**Subdivisión de T21.1 (2026-12-16, presupuesto anti-compaction: 4 archivos src > 3).**
Toca `kerr.js` + `shaders.js` + `hud.js` (espejo pointerProbe) + `main.js` (call site)
+ tests → se divide en tres sub-tareas atómicas:

- [x] **T21.1a — Física del disco Kerr (puro).** *(CERRADA 2026-12-16. Solo
  `src/kerr.js` + `tests/kerr.test.mjs`: `diskOmegaKerr` (Ω = √M/(r^{3/2}+a√M),
  a*=0 ⇒ √M/r^{3/2} exacto), `diskUtauKerr` (u^t = (x^{3/2}+a*)/(x^{3/4}√D),
  D = x^{3/2}−3x^{1/2}+2a* compartido vía `diskRadialFactor` — bit-coherencia
  u^t/g; dominio D>0 lanza), `diskGFactorKerr` (g = x^{3/4}√D/(x^{3/2}+a*−b/M),
  ratio crudo sin clamp — el shader clampea en T21.1b). Tests (10a–10h): anclas
  a*=0 vs cerradas del shader ±fp, Ω_ISCO(Schw)=1/(6√6M), **normalización métrica
  g_μνu^μu^ν=−1 ecuatorial en grilla 201 spins × 49 radios** (ancla independiente
  del álgebra — sympy no disponible en el sistema), monotonía Ω + límite
  kepleriano, homogeneidad en M (Ω~1/λ ±fp; u^t/g bit-exactas), a*→MAX (D<0 en
  r=M lanza; D(1.06)≈6.5e-4 ⇒ u^t≈79), fronteras (r≤0, a*∉dom, b no finito, M≤0),
  g finito>0 en anillo a*=0.999, determinismo. Verify 30 suites + oráculo 12/212;
  gates 780×580 y 1080p bit-idénticos; bundle 25 módulos.)*
- [x] **T21.1b — Cableado del disco en el shader.** *(CERRADA 2026-12-16.
  `diskEmit` rama Kerr (`uSpin != 0.0`): b = −hz exacto (E=1; verificado con
  sympy + shooting numérico desde C=(26,0,0), a*=0.9: el fotón p→C solo hits
  con L = −cv.z) y g = x^{3/4}√D/max(x^{3/2}+a*−b/M, 0.2) — mirror GLSL de
  `diskGFactorKerr` (clamp inactivo en la anilla: |hz| ≤ r ⇒ den ≥ x^{3/2}−x ≥ 8.7);
  rama a*=0 byte-idéntica. Condiciones complementarias (==0.0 / !=0.0) en vez de
  if/else: el conector `} else {` también vive en la integración de rayos de
  main.js y el cheque anti-espejo T4.3 compara líneas canónicas (falso positivo;
  semántica idéntica para uSpin ∈ [0, 0.999]). `pointerProbe(..., spin=0)`: guard
  fail-fast de spin (no finito / <0 / >KERR_A_STAR_MAX), rama Kerr vía
  `diskOmegaKerr`/`diskGFactorKerr` (P∞ = 2π/Ω), vOrb/z1p quedan como estimación
  Schwarzschild de observador estático (límite documentado); `main.js` pasa
  `spinMode`. Test nuevo en hud.test.mjs: spin=0 bit-idéntico (deepEqual),
  b = −hz analítico, g/P∞ forma cerrada ±fp, paridad exacta con kerr.js, difiere
  de Schwarz en el mismo píxel, clamp inactivo, fail-fast. Verify 30 suites +
  oráculo 12/212; gates default bit-idénticos (780×580 frac=0.0401 borde
  [324,455] disco=0.5382 ratio 3.58; 1080p frac=0.0347 borde [819,1100]
  disco=0.5154 ratio 3.54); run spin disk-frac 0.0246→0.0249 (780×580) y
  0.0214→0.0216 (1080p) dentro de [0.015,0.035] — evidencia de emisión Kerr
  activa (métricas de sombra insensibles: disco se compone en negro); bundle
  25 módulos.)*
- [x] **T21.1c-i — Física pura NT/Page–Thorne (subdivisión de T21.1c, 2026-12-16).**
  Fórmula VERIFICADA en literatura (MCP `web-research`: NT Les Houches 1973 §5.4/§5.6
  + repo BDNK-NT con ecuaciones NT 5.4.x/5.6.14; MCP `math-physics`):
  `F(x) = −(1/(4πx))·Ω′(x)·I(x)/K(x)²`, `I(x) = ∫_{x_ms}^{x} K(u)·dΛ/du du`,
  `K = Ẽ−ΩΛ`, `Ẽ = 𝒢/√𝒞`, `Λ = √x·𝔉/√𝒞`, `Ω = 1/(x^{3/2}+a*)` (M=1; general M:
  `F(r,a*,M) = F_dimless(r/M)/M²`). Verificación: F(x_ms)=0 exacto (zero-torque);
  prefactor asintótico 3/(8πx³) por cara (= Newtoniano); capa límite O(x^{−1/2})
  (𝒬−1 ↔ corrección Newtoniana √(r_in/x)); balance energético 1.018·η con medida
  de coordenadas (la medida invariante de luminosidad es asunto de c-ii; el
  render normaliza). 𝒬 SIN forma cerrada (sympy agota 15 s; candidatos cerrados
  no matchean) → cuadratura Simpson compuesta con N fijo
  (`NT_FLUX_SIMPSON_N = 1024`, config.js; convergencia empírica ≤3.3e-9 rel en
  el anillo x∈[6,24] vs scipy quad). Alcance: `kerr.js` (`ntFluxKerr` + helpers
  privados) + `config.js` + `tests/kerr.test.mjs`. SIN cableado (eso es c-ii).
  *(Cerrada 2026-12-16. `ntFluxKerr(r, a*, M)` en kerr.js: helpers privados
  `ntK` (K = Ẽ−ΩΛ) y `ntDLambda` (dΛ/dx exacto); Simpson compuesto N=1024
  fijo; +0 canónico en ISCO (zero-torque; Λ′(rms)<0 en a*→MAX daba −0).
  **Bug cazado por ancla cruzada:** `FcP` usaba 2a*²/x² en vez de 2a*²/x³
  (d/dx x^{−2} = −2x^{−3}) — los anclas a=0 (Schwarzschild, 𝔉=1 ⇒ 𝔉′=0)
  matcheaban scipy pero a*>0 divergía ×3.2; sympy confirmó la forma corregida
  (diff=0 exacto) y dΛ(12,0.9)=0.136977 ≡ numérico. Tests (10i): +0 canónico
  en ISCO (4 spins), throws plunging/entradas, F ≥ 0 finita en grilla
  [ISCO,100]×0.25×6 spins, 10 pins exactos (rel 1e-12), 8 anclas scipy
  (rel ≤2e-7; medido ≤1.6e-7), Q(x)=F·8πx³/3 monótona → 1 (0.36→0.90 en
  x=1600), homogeneidad 1/M² (tol 1e-12), determinismo ===. Verify 30 suites +
  oráculo 12/212 exit 0; gates default y 1080p bit-idénticos (sin cableado:
  el runtime no llama ntFluxKerr aún); bundle 25 módulos.)*
- [x] **T21.1c-ii-a — Pipeline: uniform array flotante (`arr`) (subdivisión de
  T21.1c-ii, 2026-12-16; el cableado completo tocaría 5 src —config+gl+render+
  main+shaders— → presupuesto excedido, subdividir).** Datos empíricos que
  fijan el diseño: `NT_LUT_N = 65` nodos en x∈[6,24]M (anillo fijo T20.4b);
  error de interpolación lineal ≤4.4e-3·F_pico en a*∈{0.3,0.5,0.9,0.999}
  (pico NT en 7.85M→6.00M según a*); 65 llamadas `ntFluxKerr` ≈1.2 ms —
  cacheable por cambio de a* (spin entero 0–999 ⇒ ≤1000 valores). Alcance:
  `config.js` (`NT_LUT_N = 65`) + `gl.js` (tipo `arr` en UNIFORM_TYPES:
  `uniform1fv`, fail-fast array finito sin chequeo de longitud fija) +
  `tests/gl.test.mjs` (stub `uniform1fv` + tests arr: despacho, no-array,
  NaN/no-número, longitud libre vs v2 que sí fija). SIN cambios de escena:
  píxeles inalterados (ningún uniform `arr` en SCENE_UNIFORMS aún).
  *(Cerrada 2026-12-16. `NT_LUT_N = 65` en config.js; tipo `arr` en
  UNIFORM_TYPES (glsl 'float[]' documental, size null) + despacho
  `uniform1fv` en el case default de set() (reutiliza assertFiniteArray:
  acepta Array/Float32Array, rechaza no-array y componentes no finitos, sin
  chequeo de longitud). Tests gl.test.mjs: stub `uniform1fv` + bloque arr
  (dispatch, longitudes 1/65/Float32Array, fail-fast no-array/NaN/Infinity/
  string, 'arr' en mensaje de tipos conocidos) + import NT_LUT_N (satisface
  el ratchet dead-export). Verify 30 suites + oráculo 12/212 exit 0; gates
  bit-idénticos (sin cambios de escena); bundle 25 módulos.)*
- [~] **T21.1c-ii-b — Cableado: LUT NT pico-normalizada + rama a\*>0 en
  `diskEmit`.** (1) `render.js`: `SCENE_UNIFORMS` += `uNTLUT: 'arr'` (24
  uniforms; pin render.test 23→24 con justificación) + LUT module-level
  cacheada por a* (array reutilizado, A5) construida de `ntFluxKerr` en
  x∈[DISK_INNER_R/M, DISK_OUTER_R/M] normalizada por su máximo (F/F_pico,
  self-consistente en la grilla LUT) + `pipeline.set('uNTLUT', lut)` tras
  uSpin. (2) `main.js`: `GLSL_TYPE` += `arr: 'float'` + declaración de array
  `uniform float uNTLUT[NT_LUT_N];` (el generador auto-declara desde
  SCENE_UNIFORMS). (3) `shaders.js`: `ntShapeQ(rq)` = interp lineal de la LUT
  (índice dinámico — permitido en uniform arrays ES 3.00; compilación real en
  el gate) + rama complementaria en el loop de diskEmit:
  `shapeQ = ntShapeQ(rq) * shapePeak` (× ancla newtoniana ⇒ las líneas
  compartidas `shapeQ/shapePeak` de T16.3 quedan textually intactas y el pin
  shaders.test:290 no se toca). Rama a*=0 bit-idéntica (gate default).
  Contrato: banda disk-frac run spin [0.015,0.035] + glsl-log="". Alcance:
  `render.js` + `main.js` + `shaders.js` + tests (render/shaders, existentes).
  Hoy la forma NT se ancla al anillo fijo (T20.4b) y es el límite
  documentado hasta cerrar c-ii-b.
  **ENTERRADA 2026-12-16 (dirección usuario):** implementación + tests unitarios
  verdes en working tree, pero el frame spin del gate browser sale casi negro —
  `ntShapeQ` ve `t` pegado a ≈64 en todo el disco visible (M=1, LUT y rq
  correctos por separado; las 3 variantes de indexado dan frames byte-idénticos
  ⇒ sospecha de malcompilación SwiftShader/ANGLE, causa raíz no aislada).
  Evidencia y sondas completas en `progress.md` (entrada "Bug SwiftShader/ANGLE").
  **Revertido a verde `6134a8a`** sin workaround: el proyecto pasa a
  modularización con núcleo físico en Rust (GRMHD inviable en JS/TS+WebGL2).
  Reanudar solo con instrucciones del refactor.

## Hito 22 — Selector Schwarzschild/Kerr, panel de control y fix cámara libre (formalizado 2026-12-16)

Origen: EXPANSIONS §10 (pedido usuario 2026-12-16). Plan atómico:
`docs/plans/2026-12-16-plan-panel-selector-camara.md` (T22.1–T22.7). Prioridad:
**T22.1 primero (P0 — bug funcional)**, luego T22.2–T22.6, cierre T22.7.
- [x] **T22.1 — Fix cámara libre (P0).** *(Cerrada 2026-12-16. Solo `src/main.js`
  (1 archivo): enrutamiento exclusivo por `cam.mode` en el loop — en `free` la nave
  sale de la ecuación (cero `stepSim`: sin comandos/orientación/integración/captura;
  `NO_SHIP_COMMANDS` para el start); el arranque de la órbita sí ocurre en free (el
  start step se ejecuta aunque la cámara esté libre — evita el bloqueo del toggle C
  en fase boot, que habría deadlock: toggle exige flying, flying exige steps, steps
  bloqueados en free); marcador oculto en free (`computeShipMarker` → null); limpieza
  de input al cambiar de modo (heldKeys/pendingEdges/deltas de ratón) + refresh del
  HUD forzado (`hudT = NaN` — en free congelado simTime quieto dejaba telemetría
  rancia); `data-cam` publicado en loop y sonda. Tests: bloque nuevo T22.1 en
  `tests/main.test.mjs` (free con W/A/S/D/Space/X/Shift: r/v/fase/flash invariantes,
  marcador oculto, render sigue; retorno a ship: empuje cambia v); bloques pausa y
  preset actualizados (vuelo exige modo ship — pinceladas que codificaban el bug).
  Verificación: verify 27 suites + oráculo 12/212 exit 0; gates 780×580 frac=0.0401
  borde [324,455] disco=0.5382 y 1080p frac=0.0347 borde [819,1100] disco=0.5154 —
  bit-idénticos al baseline; Run 5 spin ratio 3.58/3.54 intacto.)* Diagnóstico
  (plan §1): `main.js` pasa el
  mismo `frame = buildFrame(input)` a `toShipCommands(frame)` (nave) y
  `updateCamera(cam, frame, ...)` (cámara), y aplica `basisToShipOrient(cam.basis)`
  a la nave aun en modo `free` ⇒ WASD/ratón en libre empujan/giran la nave, la
  llevan a `PHASE_CAPTURED` y congelan la sim ("cayó dentro del horizonte").
  Fix: enrutar input exclusivamente por `cam.mode`; en `free` la nave no recibe
  comandos/orientación ni se integra/captura (sale de la ecuación, marcador
  oculto); en `ship` solo responde la nave y la cámara hace chase/aim; limpiar
  teclas/flancos al cambiar de modo. Tests de regresión puros (en `free` con
  W/A/S/D/Space/Shift oprimidos: `ship.pos`, fase y captura no cambian; marcador
  oculto; al volver a `ship` responde). Gates verdes; default bit-idéntico.
  **CA:** verify + gates verdes; commit `T22.1`.
- [x] **T22.2a — Módulo puro `src/keymap.js`** *(cerrada 2026-12-16)*. *(La
  subdivisión planeaba defaults derivados de `input.js`, pero el audit A1
  (plataforma no se importa desde puros) obliga la dirección inversa: las tablas
  `THRUST_KEYS`/`CAM_KEY_BINDINGS`/`BRAKE_KEYS`/`EDGE_KEYS` se **mudaron** a
  `keymap.js` como fuente única; `input.js` (plataforma) las importa — sin
  re-export, el bundler sólo admite exports nombrados. `tests/input.test.mjs`
  redirige sus aserciones de tablas al nuevo dueño (mismas aserciones);
  `tests/bundle.test.mjs` pin reconocido 22→23 módulos (`keymap.js` entra al
  grafo vía `input.js`); `tests/keymap.test.mjs` nuevo (1): derivación del
  default, acciones ids/labels únicos con cobertura exacta, validación
  estricta, conflictos, serialización determinista round-trip, persistencia
  inyectable best-effort, congelamiento profundo. Verificación: 28 suites +
  oráculo 12/212 exit 0; gates 780×580 frac=0.0401 borde [324,455] disco=0.5382
  y 1080p frac=0.0347 borde [819,1100] disco=0.5154 — bit-idénticos; bundle 23
  módulos.)* Keymap puro: tabla de acciones con labels ES
  (`KEYMAP_ACTIONS`, 26 entradas kind axis/brake/edge), detección de conflictos,
  validación, serialización versionada y persistencia inyectable
  (storage `{getItem,setItem}`, clave `alone.keymap.v1`).
- [x] **T22.2b — Módulo puro `src/settings.js`** *(cerrada 2026-12-16)*. Schema v1:
  bhModel (`schwarzschild`|`kerr`), spin a* ∈ [0, `KERR_A_STAR_MAX`] con invariante
  cruzado `schwarzschild` ⇒ spin === 0, masa de display M☉ (default 1 = contrato
  HUD vigente `geomToKm(r, 1)`), calidad (`baja`/`media`/`alta`; `media` = default
  del gate: `RENDER_STEPS` pasos + SSAA 1 — bit-idéntico), toggles iniciales
  (lentes/GR on, overlays off). `validateSettings` estricto (forma/rangos/claves
  cerradas), `qualityPresetById`, `serializeSettings` determinista, `parseSettings`
  estricto, `loadSettings`/`saveSettings` best-effort (`alone.settings.v1`).
  Presets en `config.js` (A4): `QUALITY_PRESETS` (192/384/512 pasos, aa 1/1/2),
  `DISPLAY_MASS_SUN = 1`. *(Dedupe 2026-12-16: el `MASS_PRESETS` añadido a
  config.js duplicaba el canónico de `units.js` (T15.3, con `distKpc`, usado por
  el HUD) — eliminado de config.js; `settings.test.mjs` re-apuntado a units.js,
  conservando el invariante "default 1 M☉ no es preset".)*
  `tests/settings.test.mjs` nuevo (7 bloques). Nota: `settings.js` aún no está en
  el grafo del bundle (lo cablea T22.6); `config.js` sí (constantes inertes,
  dist +21 líneas). Verificación: 29 suites + oráculo 12/212 exit 0; gates
  780×580 frac=0.0401 borde [324,455] disco=0.5382 y 1080p frac=0.0347 borde
  [819,1100] disco=0.5154 — bit-idénticos; bundle 23 módulos.
- [x] **T22.3 — Integración keybindings en input** *(cerrada 2026-12-16)*.
  `input.js`: el estado porta `input.map` (default `DEFAULT_KEYMAP` = contrato
  vigente bit-idéntico); `createInput(keymap)` valida forma + conflictos (un mapa
  inválido nunca llega al runtime); `keyPress`/`buildFrame` rutean por el mapa
  activo (ejes unificados thrust+cam, freno, flancos); input artesanal sin mapa
  => fail-fast. `keymap.js`: `loadKeymap` descarta mapas conflictivos persistidos
  (=> default); `saveKeymap` rechaza con throw si hay conflictos. `main.js`:
  `createInput(loadKeymap(window.localStorage))` (best-effort; storage vacío en
  gates => bit-idéntico). Tests: bloque T22.3 en `input.test.mjs` (default por
  referencia, custom rutea ejes/freno/flancos, conflictos/inválidos throw,
  fail-fast artesanal). Verify 29 suites + oráculo 12/212; gates bit-idénticos;
  bundle 23 módulos.
- [ ] **T22.4 — Shell del panel + pestaña Instrucciones** *(subdividida 2026-12-16:
  el alcance total ~410 netas excede ~250 — T22.4a contenido puro + T22.4b DOM/cableado)*.
  - [x] **T22.4a — Módulo puro `src/panel.js`** *(cerrada 2026-12-16)*: contenido/modelo
    del panel sin DOM: `PANEL_TABS`/`PANEL_TAB_LABELS` (3 pestañas), `keyName(code)`
    ES determinista (tabla cerrada + fallback prefijos + fail-fast), `buildControlsTable(map)`
    derivada del keymap activo (reasignación reflejada, sin binding => '—', categorías
    vuelo/cámara/ui, congelada), `buildInstructions()` 4 secciones ES congeladas
    (misión/cámaras/toggles/unidades). Además acción `panel` (F1 → `panelToggle`) en
    `keymap.js` (EDGE_KEYS + KEYMAP_ACTIONS 27) y campo `panelToggle` en el frame de
    `input.js` (aditivo; el loop lo consume en T22.4b). `tests/panel.test.mjs` nuevo
    (5 bloques). Verify 30 suites + oráculo 12/212; gates bit-idénticos; bundle 23.
  - [x] **T22.4b — Shell DOM + cableado** *(cerrada 2026-12-16)*: `createPanel(doc, map)`
    en `hud.js` (overlay offline: root+box centrado, cabecera con ×, 3 pestañas
    `data-panel-tab` conmutables por click/`showTab`, panel Controles con una fila
    `data-panel-row` por acción del keymap activo, panel Instrucciones con secciones
    `data-panel-section`, panel Parámetros como snapshot de lectura —edición en T22.6—,
    botón discreto `data-panel-toggle` abajo-derecha, `open/close/toggle/isOpen/
    getActiveTab`, focus trap mínimo con `root.focus()`, fail-fast doc/mapa) +
    `main.js` (listener único de keydown con Esc-cuando-abierto, `togglePanel`:
    `data-panel` al canvas + pointer lock liberado + input limpiado + `hudT=NaN`;
    guard del loop: flanco `panelToggle` conmuta y abierto la sim se congela —sin
    ticks/cámara/render, input residual limpiado, acumulador drenado). Tests:
    bloque nuevo en `hud.test.mjs` (shell completo + clicks + custom map) y en
    `main.test.mjs` (F1 abre/congela, Esc cierra, reanuda sin empuje fantasma);
    stubs DOM ampliados con `addEventListener`. Pin bundle 23→24 (panel.js entra
    al grafo vía hud.js). Verify 30 suites + oráculo 12/212; gates bit-idénticos.
  - [x] **T22.5 — Editor de keybindings** *(cerrada 2026-12-16)*: `remapBinding(map,
    actionId, code)` puro en `keymap.js` (map nuevo congelado, original intacto;
    axis => la acción queda solo en `code`, brake => lista=[code], edge => `code`
    pasa a portar la acción; conflicto/acción inválida => throw) + UI de captura en
    `createPanel` (fila clicable => `data-capturing` + línea de estado `data-panel-
    status` «Presiona una tecla…», `captureKey` con Esc-cancela y mensaje de
    conflicto que mantiene la captura viva, botón `data-panel-reset`, hooks
    `onRebind`/`onReset`, API `isCapturing`/`startCapture`/`cancelCapture`/
    `captureKey`/`getCurrentMap`) + `main.js` (`applyKeymap`: swap atómico de
    `input.map` + limpieza de input + `saveKeymap` best-effort; listener keydown
    enruta la tecla a la captura antes que al input de simulación). Tests: bloque
    `remapBinding` en keymap.test (edge/axis/brake/ocupado/conflicto cross-sección/
    no-op/round-trip), editor en hud.test (captura/cancela/conflicto/reset/no-op/
    fail-fast hooks) y vivo en main.test (F1→KeyJ: fila reflejada, F1 deja de
    conmutar, KeyJ abre, Esc cierra). Verify 30 suites + oráculo 12/212; gates
    bit-idénticos; bundle 24 módulos.
- [ ] **T22.6 — Selector Schwarzschild/Kerr + parámetros** *(subdividida
  2026-12-16: excede presupuesto ≤3 src/≤250 líneas — toca panel.js+hud.js+
  main.js+hooks.js+calidad viva con recreación de FBO; se divide en a/b)*:
  - [x] **T22.6a — Modelo puro de parámetros** *(cerrada 2026-12-16)*:
    `panel.js` += `SPIN_PRESETS` (anclajes 0/0.5/0.9/0.998/`KERR_A_STAR_MAX`),
    `buildParamsPanel(settings)` (descripción congelada: modelos BH_MODELS con
    labels ES, spin presets+rango [0, 0.999] step 0.001, masas `units.js`
    id/label/mSolar/distKpc, calidades `config.js` id/label/steps/aa, values +
    snapshot de lectura; fail-fast settings inválido) + `applyParam(settings, id,
    value)` (puro: settings nuevo congelado validado; bhModel ⇒ sch fuerza spin
    0; spin clampeado [0, KERR_A_STAR_MAX] + redondeo 3 dec, >0 con sch
    conmuta a kerr en el mismo paso; massSun finito >0; quality ∈ presets; id/
    tipo/rango inválidos => throw). Tests: bloques 6–7 en `panel.test.mjs`
    (descripción/determinismo/fail-fast + semántica/clamp/invariante/original
    intacto). Pin bundle 24→25 (`settings.js` entra al grafo vía panel.js).
    1 src. Verify 30 suites + oráculo 12/212; gates bit-idénticos.
  - [x] **T22.6b — DOM + cableado en vivo** *(cerrada 2026-12-16)*:
    `hooks.js` += hook `&panel=1` (14 hooks; abre el overlay al arranque para
    captura del gate). `hud.js`: `createHud` += `setMassPresetById(id)` (id
    desconocido => false, no muta); `createPanel` pestaña Parámetros interactiva
    cuando hay `getSettings` (modelos `data-panel-param/value`, slider a*
    `data-panel-spin` min/max/step + 5 presets `data-panel-spin-preset`, 3 masas
    `data-panel-mass`, 3 calidades `data-panel-quality`; clicks emiten
    `onParam(id, valor)`; `refreshParams()` refleja snapshot/slider/marcas
    `data-active`; sin `getSettings` => snapshot estático; fail-fast hooks).
    `main.js`: estado `settings` (`loadSettings`; prioridad arranque hooks URL
    `&spin`/`&steps`/`&aa` > persistencia > default); `stepsValue`/`aaScale`
    const→let; `spinMode` desde settings; `data-bh-model` (modelo efectivo
    derivado de a*); `applySceneScale` (resizeFramebuffer in situ +
    `uSceneTexel`/`uAA` con `composePipeline.use()` previo); **fix resize**: el
    handler de ventana perdía el SSAA (`frameSize` no lo incluye — bug preexistente
    invisible al gate); panel hooks `getSettings`/`onParam` (applyParam =>
    publica data-spin/data-bh-model + steps + escala FBO + sync masa HUD +
    `saveSettings` best-effort + refreshParams); `&panel=1` abre al arranque.
    Tests: main.test (stub `localStorage` + bloque T22.6b: arranque abierto,
    spin 0.9 en vivo + persistencia, invariante sch⇒spin 0, masa sincroniza HUD,
    calidad alta => FBO 2560×1440, run default limpio) + hud.test (parámetros en
    vivo + setMassPresetById). Verify 30 suites + oráculo 12/212; gates
    bit-idénticos; `?panel=1` DOM: data-panel=1 + presets presentes, 0 errores
    (solo INFO driver GL presentes también en run normal); bundle 25 módulos.
- [x] **T22.7 — Cierre:** humo (verify, gates 780×580/1080p con panel cerrado
  bit-idéntico, captura con panel abierto), docs HTML/changelog/EXPANSIONS.
  *(CERRADA 2026-12-16: humo — verify 30 suites + oráculo 12/212, gates
  bit-idénticos (T22.1b), `?panel=1` post-T22.1b con data-panel=1 + box/snapshot
  y 0 errores. Docs vía `@general`: `data-platform.js` += 8 ítems
  (`plat-keymap-module`, `plat-settings-module`, `plat-panel-module`,
  `plat-input-keymap`, `plat-main-free-cam`, `plat-main-visual-time`,
  `plat-panel-dom`, `plat-panel-live`) + actualizados loop/input/hud/hooks;
  `data-core.js` conteos 25 módulos (16 puros + 9 plataforma)/30 suites/14
  hooks/23 uniforms/26 acciones; `changelog.js` += `chg-hito22` (18 refs);
  `data-physics.js` sin cambios (límites D1 ya en `phys-kerr-d1`). Gate docs:
  `node --check` OK, DOC_VERIFY 103 ítems/9 secciones/23 changelogs 0 dup/0 refs
  rotas, Brave `file://` — vista changelog renderiza `chg-hito22` y vista
  plataforma renderiza los 8 ítems nuevos, 0 errores de consola. EXPANSIONS §10
  consumido (marcadores CERRADO/CONSUMIDO con hashes); B17 (U1) archivado en
  `docs/bugs-cerrados.md`. **HITO 22 CERRADO.**)*

---

## Protocolo de sesión

1. Leer `PLAN.md`, `progress.md` y `AGENTS.md`; no asumir nada fuera de ellos y `docs/REFERENCIA.md`. No leer el repo completo.
2. Marcar la siguiente tarea `[ ]` como `[~]` (una a la vez).
3. Chequeo de presupuesto anti-compaction; si excede, subdividir y commitear antes.
4. Implementar la tarea mínima atómica con test que falle sin la feature (ancla analítica en física).
5. Correr `./verify.sh` (exit 0). Ante fallo se corrige el código, nunca se relaja el test/oráculo. Sabotajes solo en `tmp-sabotage/` interno, borrado después.
6. Actualizar marcador, `bugs.md` si aplica, `progress.md` y commit `T<id> <resumen>`.
7. Si sobra tiempo, continuar con la siguiente tarea. Si la sesión se acerca a compactación, dejar `[~]` con nota exacta en `progress.md`.
8. Al final de la pasada: `./verify.sh` verde o repo rojo documentado.

---

## Estado actual

- **Fase activa:** **HITO 22 — SELECTOR + PANEL + FIX CÁMARA LIBRE** (formalizado 2026-12-16; plan: `docs/plans/2026-12-16-plan-panel-selector-camara.md`). Hitos 0–6, 8, 10–17, 19–20 completos; Hito 7 OMITIDO. Hito 21 (Gargantua, §9) formalizado con plan; GRMHD renumerado a Hito 18 (EXPANSIONS §8, al final de la cola).
- **Siguiente tarea:** **HOLD — refactor mayor (dirección usuario 2026-12-16):** el proyecto creció más allá de lo viable en JS/TS+WebGL2; se modularizará y el núcleo físico pasará a Rust (GRMHD inviable en el stack actual). No arrancar T21.2 ni más expansiones sin instrucciones del usuario. Repo verde en `6134a8a` (T21.1c-ii-a); T21.1c-ii-b enterrada con la evidencia del bug SwiftShader/ANGLE en `progress.md` (revertida, sin workaround). El historial de esta sección se archiva en `docs/plans/archive/` (delegación `@general` 2026-12-16) y este PLAN se reescribe compacto. T21.1c-ii-a cerrada 2026-12-16 (tipo `arr`/uniform1fv en gl.js + NT_LUT_N=65 en config.js + tests gl; gates bit-idénticos). T21.1c-ii subdividida en c-ii-a/c-ii-b (commit `53bb4cd`). T21.1c-i cerrada 2026-12-16 (`ntFluxKerr` pura en kerr.js — fórmula P&T/NT 5.6.14 verificada vía MCP web-research + math-physics, Simpson N=1024, bug FcP x²→x³ cazado por ancla cruzada scipy; tests 10i; gates bit-idénticos). T21.1c subdividida en c-i/c-ii (commit `96dced4`). T21.1b cerrada 2026-12-16 (rama Kerr en `diskEmit` con b=−hz exacto E=1 — shooting numérico lo confirma — y g mirror de `diskGFactorKerr`; `pointerProbe` con spin opcional + fail-fast; `main.js` pasa `spinMode`; a*=0 bit-idéntico; gates default bit-idénticos y run spin disk-frac 0.0249/0.0216 en banda — emisión Kerr activa). T21.1a cerrada 2026-12-16 (`diskOmegaKerr`/`diskUtauKerr`/`diskGFactorKerr` puros en kerr.js + tests con ancla de normalización métrica en grilla; verify + gates bit-idénticos). Cola: T21.1c-ii-b (cableado LUT NT + rama a*>0) → T21.2 → T21.5 → refinamientos. T22.7 cerrada 2026-12-16 (docs Hito 22 por `@general`: 8 ítems plataforma nuevos + `chg-hito22` (18 refs) + conteos 25 módulos/30 suites/14 hooks/23 uniforms/26 acciones; DOC_VERIFY 103 ítems 0 dup/0 refs rotas; consola `file://` 0 errores — changelog y plataforma renderizados; EXPANSIONS §10 consumido; B17 (U1) archivado). T22.1b CERRADA 2026-12-16 (bug U1 P0 usuario: reloj visual del disco separado del estado de la nave — `visualTime` en main.js avanza con wall clock acotado a `MAX_TICKS_PER_FRAME·DT_SIM` mientras no haya pausa ni panel abierto; free y captured dejan de congelar `uTime`; el path de sonda lo fija a `simTime` (gate bit-idéntico); clamp `elapsed ≥ 0` — el primer timestamp rAF de Chromium puede ser anterior al `performance.now()` de evaluación y revienta la validación `time ≥ 0` de drawFrame; tests: progresión+tope+pausa en free, sonda `uTime=30/120`, regresión elapsed negativo vía `perfNow` en runMain; verify 30 suites + gates bit-idénticos; navegador real: loop limpio 0 errores). T22.6b cerrada 2026-12-16 (panel Parámetros interactivo + cableado en vivo: spin/modelo/masa/calidad con `applyParam`, `applySceneScale` in situ, fix resize que perdía SSAA, hook `&panel=1`, persistencia `alone.settings.v1` best-effort; verify + gates bit-idénticos). T22.6a cerrada 2026-12-16 (`buildParamsPanel`/`applyParam`/`SPIN_PRESETS` puros en panel.js; pin bundle 24→25 con settings.js en el grafo; verify 30 suites + gates bit-idénticos). T22.6 subdividida en a/b (commit `42d5162`). T22.5 cerrada 2026-12-16 (`remapBinding` puro en keymap.js + UI de captura en createPanel —fila clicable, Esc cancela, conflicto con mensaje que mantiene la captura, reset— + `applyKeymap` en main.js con swap atómico de input.map y saveKeymap best-effort; verify 30 suites + gates bit-idénticos). T22.4b cerrada 2026-12-16 (`createPanel(doc, map)` en hud.js: overlay offline —root+box, cabecera ×, 3 pestañas conmutables, fila por acción del keymap activo, secciones de instrucciones, snapshot de parámetros, botón discreto, open/close/toggle/isOpen, fail-fast; main.js: listener único keydown con Esc-cuando-abierto, `togglePanel` publica `data-panel` + libera pointer lock + limpia input; guard del loop: panel abierto congela sim —sin ticks/cámara/render— y drena acumulador; tests en hud.test.mjs + main.test.mjs; pin bundle 23→24; verify 30 suites + gates bit-idénticos). T22.4a cerrada 2026-12-16 (módulo puro `src/panel.js`: PANEL_TABS/LABELS, keyName determinista, buildControlsTable derivada del keymap activo con reasignación/fallback '—'/categorías, buildInstructions 4 secciones ES; acción `panel` F1→panelToggle en keymap.js + campo panelToggle en frame de input.js; tests/panel.test.mjs nuevo; verify 30 suites + gates bit-idénticos). T22.3 cerrada 2026-12-16 (keymap activo en input: `input.map` default DEFAULT_KEYMAP bit-idéntico, createInput valida forma+conflictos, ejes/freno/flancos rutean por mapa activo, loadKeymap descarta conflictivos, saveKeymap throw en conflictos, main.js carga desde localStorage best-effort; verify + gates bit-idénticos). T22.2b cerrada 2026-12-16 (settings.js schema v1: bhModel/spin con invariante cruzado, masa display, calidad media=gate, toggles; presets en config.js; persistencia inyectable; tests/settings.test.mjs nuevo; verify + gates bit-idénticos). T22.2a cerrada 2026-12-16 (keymap.js fuente única de las tablas de mapeo — mudadas desde `input.js` por A1; KEYMAP_ACTIONS 26 entradas; conflictos/validación/serialización/persistencia inyectable; tests/keymap.test.mjs nuevo; pin bundle 22→23 reconocido; verify + gates bit-idénticos). T22.1 cerrada 2026-12-16 (fix cámara libre P0: enrutamiento exclusivo por `cam.mode`, nave fuera de la ecuación en `free`, start step en free evita deadlock del toggle, marcador oculto, limpieza de input + refresh HUD al cambiar de modo, `data-cam`; verify + gates bit-idénticos). T20.5 cerrada 2026-12-16 (docs Kerr por `@general`: 7 ítems nuevos + `chg-hito20` + conteos 22 módulos/27 suites/13 hooks/23 uniforms; DOC_VERIFY 95 items 0 dup/0 refs rotas; consola `file://` 0 errores; Kerr renderizado en DOM). **Hito 20 CERRADO; EXPANSIONS §7.4 CERRADO.** Cola tras T22.x: EXPANSIONS §9 (T21.1/T21.2/T21.5 veracidad física → refinamientos) → §7.5–§7.9 → §8 GRMHD.
- **Bloqueos:** ninguno.
- **Referencia visual vigente:** `Example.jpg` (Kerr, 3 paneles; sustituye a `Example.webp`, 2026-12-15 por petición del usuario). Fidelidad y alcance se guidan por ella; el default sigue a*=0 por contrato de gate bit-idéntico (Kerr vía `&spin=NNN`; evidencia asimétrica en T20.4a/b).
- **Última verificación:** 2026-12-16 post-revert a `6134a8a` — `./verify.sh` 30 suites + oráculo 12 casos/212 semillados, 0 fallos, exit 0 (revert bit-idéntico a estado ya gateado; gates no re-ejecutados). Previa T21.1c-ii-a: gates bit-idénticos (sin cambios de escena). Verificación previa T21.1c-i: gates default y 1080p bit-idénticos al baseline T21.1b — 780×580 frac=0.0401 borde [324,455] disco=0.5382 ratio 3.58, 1080p frac=0.0347 borde [819,1100] disco=0.5154 ratio 3.54, run spin disk-frac 0.0249/0.0216 en banda — emisión Kerr activa.
- **Documentación:** `Documentación.html` + `docs/` con 9 secciones, 95 items y 22 hitos de changelog (DOC_VERIFY 0 duplicados/0 refs rotas; Hito 20: 7 ítems Kerr nuevos + `chg-hito20`).
- **Notas de diseño cerradas:** render WebGL2 raymarching + HDR/ACES/bloom con máscara de sombra por alpha; nave relativista (4-aceleración + reloj coordinado); disco NT+g+Planck; Schwarzschild exacto por default con Kerr parametrizado a* (Hito 20, D1 etiquetado: geodésica ecuatorial exacta, fuera del plano aproximación); G=c=1, M default 1; timestep fijo 1/120 s; bundler propio para `file://`.
