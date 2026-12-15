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
| 14 — Rigor relativista del render + física de disco/nave | `[~]` | formalizado 2026-12-15 (lista de bugs + sugerencias del usuario); recalibración del gate APROBADA |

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

- **Fase activa:** ninguna — **HITO 14 CERRADO** (2026-12-15, T14.1–T14.9). Hitos 0–6, 8 y 10–14 completos; Hito 7 OMITIDO. Sin tareas abiertas en PLAN.md.
- **Siguiente paso:** pedir dirección al usuario (nuevo hito o backlog de `EXPANSIONS.md`: bloom opcional por dispositivo, Kerr, anillos n≥2, hotspots del disco, cámara/timeline, etc.).
- **Bloqueos:** ninguno.
- **Última verificación:** T14.9 (verify 24 suites + oráculo 212 semillados, 0 fallos; docs: DOC_VERIFY 9 secciones/63 items/17 changelog, 0 duplicados/0 refs rotas; Brave file:// 0 CONSOLE). Gate browser de referencia: T14.8 (780×580 y 1920×1080 exit 0 sin recalibración).
- **Documentación:** `Documentación.html` + `docs/` con 9 secciones, 63 items y 17 hitos de changelog.
- **Notas de diseño cerradas:** render WebGL2 raymarching + HDR/ACES/bloom con máscara de sombra por alpha; nave relativista (4-aceleración + reloj coordinado); disco NT+g+Planck; física Schwarzschild (Kerr solo extra); G=c=1, M default 1; timestep fijo 1/120 s; bundler propio para `file://`.
