# PLAN.md — BlackHole/Alone — agujero negro navegable (Schwarzschild · Kerr parametrizado)

> **Plan maestro compacto (cierre pre-refactor, 2026-12-16).** Cada corrida lee este archivo, `progress.md` y `AGENTS.md`, y ejecuta una sola tarea atómica. Historial completo de hitos, tareas y evidencias: `docs/plans/archive/2026-12-16-pre-refactor-PLAN.md` y `docs/plans/archive/2026-12-16-pre-refactor-progress.md`.

## 0. Metadatos

| Campo | Valor |
|---|---|
| Proyecto | `BlackHole/Alone` — simulación navegable de agujero negro Schwarzschild/Kerr parametrizado |
| Fecha | 2026-12-16 |
| Estado | **HOLD pre-refactor**: modularización + núcleo físico en Rust (dirección del usuario 2026-12-16) |
| Entrada | `index.html` (100% offline, `file://`, cero dependencias externas) |
| Stack vigente | HTML5 + WebGL2 (GLSL ES 3.00 en strings JS) + JS vanilla ES modules; Node ≥ 20; bundle IIFE propio `dist/blackhole.js` |
| Docs | `Documentación.html` + `docs/` (v2 offline; 3 temas: Núcleo Físicas, Interface, Render y visuales) |
| Referencias | `AGENTS.md`, `docs/REFERENCIA.md`, `bugs.md`, `EXPANSIONS.md`, `progress.md` |
| Historial | `docs/plans/archive/2026-12-16-pre-refactor-{PLAN,progress}.md` |

### Reglas de arquitectura (no negociables; detalle en `AGENTS.md`)
- **A1.** Física/simulación = módulos puros sin DOM/WebGL; render solo consume estado (solo lectura).
- **A2.** Timestep fijo `dt = 1/120 s`; el loop inyecta dt; shader = función pura del estado.
- **A3.** Toda aleatoriedad por PRNG con semilla inyectada (`src/rng.js`); `Math.random` prohibido en lógica.
- **A4.** Magic numbers prohibidos en lógica: viven en `src/config.js`.
- **A5.** Cero `new` por frame en steady-state (pooling); shader sin allocations.
- **A6.** Commit por tarea completada: `T<id> <resumen>`; repo verde en cada commit.
- **A7.** GLSL validado con `node --check` del string JS; compilación real en el gate browser.
- **A8.** Nada de `fetch`/CDN/módulos ES en runtime: `file://` con un solo `<script>` (IIFE del bundle).

## Protocolo de ejecución

1. Leer `PLAN.md`, `progress.md`, `AGENTS.md` (y `docs/REFERENCIA.md` si aplica); no asumir nada fuera de ellos.
2. Ejecutar **una sola tarea atómica** pendiente; marcarla `[~]` (máx. 1 activa). Convenciones: `[ ]` pendiente · `[~]` en progreso/enterrada · `[x]` cerrada con evidencia · `[!]` bloqueada · `[-]` cancelada.
3. Presupuesto anti-compaction: ≤ 3 archivos `src/` · ≤ 1 test nuevo · ~250 líneas netas · ≤ 4 lecturas. Si excede, **subdividir en `PLAN.md` primero** (commit de subdivisión) y ejecutar la primera sub-tarea.
4. Implementar con test que falle sin la feature (ancla analítica en física; `sympy`/MCP antes de codificar).
5. Correr `./verify.sh` (exit 0 estricto). Ante fallo se corrige el código, nunca se relaja test/oráculo; sabotajes bilaterales solo en `tmp-sabotage/` dentro del repo, borrado tras la prueba.
6. Actualizar marcador, `bugs.md` si aplica y `progress.md`; commit `T<id> <resumen>`. Tarea enterrada a mitad → dejar `[~]` con nota exacta en `progress.md`.
7. Al cierre de hito: archivar/reescribir docs y actualizar `Documentación.html` (offline, `source` a líneas originales pre-purga).

## Hitos cerrados — resumen (una línea cada uno)

- **Hito 0 — Esqueleto y contrato:** estructura base, `verify.sh` estricto, runner de tests y oráculo determinista inicial.
- **Hito 1 — Núcleo físico determinista:** unidades/config, geodésicas de fotón y nave, RK4, observables, estado canónico y oráculo físico base.
- **Hito 2 — Simulación de vuelo:** nave con propulsores, transición de fases, captura por horizonte y telemetría.
- **Hito 3 — Render WebGL:** escena por raymarching, shader de lente gravitacional, disco y primitivas GPU.
- **Hito 4 — Integración jugable:** input, cámara (modos nave/libre), bundler propio, gate headless y acumulador de timestep fijo.
- **Hito 5 — Contenido y pulido:** estrellas, presets de órbitas, telemetría HUD, audio procedural y caída radial.
- **Hito 6 — Debug, refactor y oráculo final:** bugs B1–B10, refactor B1–B5, 24 suites + oráculo 12 casos/212 semillados y benchmark.
- **Hito 7 — OMITIDO** por decisión del usuario (Kerr/fotografía F12).
- **Hito 8 — Cierre documental:** purga de comentarios de 20 módulos `src/` → docs HTML v2 + `window.DOC_VERIFY`.
- **Hito 9 — Bucle de pulido iterativo:** protocolo de mejoras definido; alimentó los hitos 10–13.
- **Hito 10 — Anillo de fotones:** C1 del backlog, T10.1–T10.2 cerrados.
- **Hito 11 — Presentación:** controles ratón/teclado y disco realista (T11.1–T11.5).
- **Hito 12 — Visualizador educativo:** observables exactos `L/Ẽ/v_esc/v_loc` (T12.1–T12.3).
- **Hito 13 — Upgrade WebGL2:** GLSL ES 3.00 con baseline de gate idéntico (T13.1–T13.2).
- **Hito 14 — Rigor relativista:** RK4 null adaptativo, anillo emergente n=1, disco NT+g⁴+Planck, cielo 100% lensado, nave relativista 4-aceleración/reloj coordinado, HDR+ACES+bloom (T14.1–T14.9).
- **Hito 15 — Fidelidad a referencia + rigor:** fondo negro real, disco volumétrico 3D con transferencia radiativa, unidades/presets de masa, estrellas espectrales M–B, SSAA, overlays/toggles, export, motas del disco (T15.1–T15.9, fix partículas T15.9b).
- **Hito 16 — Radiación espectral:** Planck por banda visible (referencia JS + GLSL) y multi-temperatura del elemento (T16.1–T16.4).
- **Hito 17 — Nubes de gas:** `cloudDensity` domain-warp+ridged fbm, acople emisión/absorción con auto-oclusión, cizalla acotada, jitter determinista, bloom por picos y contraste de disco en gate (T17.1–T17.6).
- **Hito 18 — GRMHD (planificado, HOLD):** toro magnetizado Fishbone–Moncrief, EOS y emisión/absorción post-procesada; plan `docs/plans/2026-12-15-plan-grmhd.md`; no iniciar sin instrucciones.
- **Hito 19 — Variabilidad temporal del disco:** hotspots orbitantes, retardo de tiempo de vuelo y ensanchamiento Doppler en ln T (T19.1–T19.4).
- **Hito 20 — Kerr parametrizado:** núcleo analítico Bardeen (`kerr.js`), geodésica nula ecuatorial exacta con arrastre de marcos, sombra asimétrica, rama GLSL `uSpin`, límites D1 y gate Run 5 (T20.0–T20.5).
- **Hito 21 — Brecha hacia Gargantua (disco, parcial en HOLD):** verdes T21.1a/T21.1b/T21.1c-i/T21.1c-ii-a; T21.1c-ii-b enterrada; T21.2/T21.5 y refinamientos pendientes.
  - **T21.1a [x]:** física pura del disco Kerr en `kerr.js` (`diskOmegaKerr`, `diskUtauKerr`, `diskGFactorKerr`) con ancla de normalización métrica `g_μνu^μu^ν=−1`.
  - **T21.1b [x]:** rama Kerr de `diskEmit` (`b=−hz` exacto, `g` mirror de `diskGFactorKerr`), `pointerProbe` con spin y `a*=0` byte-idéntico.
  - **T21.1c-i [x]:** `ntFluxKerr` NT/Page–Thorne pura (Simpson N=1024; bug `FcP` x²→x³ cazado por ancla cruzada scipy; tests 10i).
  - **T21.1c-ii-a [x]:** pipeline de uniform array flotante (`arr`/`uniform1fv` en `gl.js`, `NT_LUT_N=65` en `config.js`, tests `gl`); gates bit-idénticos.
- **Hito 22 — Selector, panel y cámara libre:** fix P0 free-cam (`cam.mode` exclusivo, nave fuera de la ecuación), reloj visual `visualTime` (U1), `keymap.js`/`settings.js`/`panel.js`, editor de keybindings, selector Schwarzschild/Kerr y parámetros en vivo, fix resize SSAA, `&panel=1` y docs de cierre T22.7.

## Estado actual

- **Repo verde** en commit `6134a8a` (T21.1c-ii-a). `./verify.sh` post-revert: **30 suites + oráculo 12 casos/212 semillados, 0 fallos, exit 0** (gates previos bit-idénticos; no re-ejecutados tras el revert).
- **T21.1c-ii-b `[~]` ENTERRADA (2026-12-16):** el cableado de la LUT NT pico-normalizada (65 floats) pasó tests unitarios pero el frame spin del gate headless SwiftShader salía casi negro: `ntShapeQ` veía `t≈64` en todo el disco visible, con `M=1`, LUT y `rq` correctos por sondas separadas y 3 esquemas de indexado dando frames byte-idénticos. Causa raíz no aislada; hipótesis de malcompilación del backend SwiftShader/ANGLE. Revertido a `6134a8a` sin workaround por la dirección Rust del proyecto.
  - Evidencia completa: `docs/plans/archive/2026-12-16-pre-refactor-progress.md` (entrada «Bug SwiftShader/ANGLE», línea 165) y `docs/plans/archive/2026-12-16-pre-refactor-PLAN.md` (T21.1c-ii-b). Curiosidad documentada en docs HTML, tema Render y visuales.
- **Siguiente tarea: HOLD.** No arrancar T21.2, T21.5, EXPANSIONS §7.5–§7.9 ni §8 GRMHD sin instrucciones del usuario: el proyecto pasa a modularización con núcleo físico en Rust (GRMHD inviable en JS/TS+WebGL2).
- **Documentación:** `Documentación.html` + `docs/` temáticos (Núcleo Físicas / Interface / Render y visuales), 103 ítems, 0 duplicados, 0 refs rotas; 24 entradas de changelog (incluye `chg-pre-refactor`).
- **Notas de diseño vigentes:** WebGL2 raymarching + HDR/ACES/bloom con máscara de sombra por alpha; nave relativista (4-aceleración + reloj coordinado); disco NT+g+Planck; default Schwarzschild exacto `a*=0` (bit-idéntico), Kerr vía `&spin=NNN` con límite D1 etiquetado (geodésica ecuatorial exacta, fuera del plano aproximado); `G=c=1`, M=1; timestep fijo 1/120 s; bundler propio para `file://`.
- **Referencia visual:** `Example.jpg` (Kerr, 3 paneles); el default sigue en `a*=0` por contrato de gate bit-idéntico.
- **Historial completo:** `docs/plans/archive/2026-12-16-pre-refactor-PLAN.md` y `docs/plans/archive/2026-12-16-pre-refactor-progress.md`.
