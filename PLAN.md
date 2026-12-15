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

**Verificación final (T13.2, 2026-12-14):** `node --check docs/*.js` OK; DOC_VERIFY 9 secciones / 58 items / 16 changelog, 0 duplicados, 0 refs rotas; Brave `file://` 0 errores de consola; `./verify.sh` verde (24 suites + oráculo 12 casos/212 semillas); `tools/browser-check.sh` exit 0 (borde [195,584], frac=0.3456, disco=0.2857, bg-max=1.0000).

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

- **Fase activa:** **Hito 13 CERRADO** (T13.1–T13.2, 2026-12-14). Hitos 0–6, 8 y 10–13 completos; Hito 7 OMITIDO por decisión del usuario.
- **Siguiente tarea:** ninguna pendiente en `PLAN.md`. Candidatos fuera de alcance en `EXPANSIONS.md` (multi-pase HDR/bloom, lensing de nave, Kerr aproximado, etc.); pedir dirección al usuario antes de abrir Hito 14.
- **Bloqueos:** ninguno.
- **Última verificación:** T13.2 (ver arriba).
- **Documentación:** `Documentación.html` + `docs/` con 9 secciones, 58 items y 16 hitos de changelog.
- **Notas de diseño cerradas:** render WebGL2 raymarching; nave con mecánica orbital; física Schwarzschild (Kerr solo extra); G=c=1, M default 1; timestep fijo 1/120 s; bundler propio para `file://`.
