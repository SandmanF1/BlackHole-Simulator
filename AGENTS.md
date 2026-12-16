# AGENTS.md — BlackHole/Alone

Simulación navegable de agujero negro Schwarzschild. Entrada: `index.html` (100% offline, `file://`, cero dependencias externas). **Plan maestro: `PLAN.md` (raíz).** Cada corrida lee `PLAN.md` + `progress.md` + este archivo y ejecuta **una sola tarea atómica**. Detalle extendido (estructura, controles, flujo de docs/purga, física, flags del gate) en `docs/REFERENCIA.md`.

## Comandos
| Comando | Uso |
|---|---|
| `npm test` | `node tests/run.mjs` — descubre `tests/*.test.mjs`, exit ≠ 0 ante fallo |
| `./verify.sh` | contrato estricto: `node tests/run.mjs && node tests/oracle.mjs` |
| `npm run build` | `node tools/bundle.mjs` → `dist/blackhole.js` (bundle versionado que carga `index.html`) |
| `bash tools/browser-check.sh` | gate headless Brave/Chrome sobre `file://` + `?probe=N` (arg4 windowSize = 1080p) |

## Lectura de documentos (regla usuario 2026-12-16)
Prohibido leer `.md` completos (infla el contexto): usar `grep`/`sed -n` con offset para localizar y leer solo el tramo necesario; ediciones quirúrgicas (nunca reescribir archivos enteros salvo necesidad absoluta). Para information de documentos grandes, delegar a un subagente `@explore`.

## Reglas de arquitectura (no negociables, detalle en `PLAN.md` §0)
- **A1.** Física/simulación = módulos puros sin DOM/WebGL; render solo consume estado (solo lectura).
- **A2.** Timestep fijo `dt = 1/120 s`; el loop inyecta dt; shader = función pura del estado.
- **A3.** Toda aleatoriedad por PRNG con semilla inyectada (`src/rng.js`); `Math.random` prohibido en lógica.
- **A4.** Magic numbers prohibidos en lógica: viven en `src/config.js`.
- **A5.** Cero `new` por frame en steady-state (pooling); shader sin allocations.
- **A6.** Commit por tarea completada: `T<id> <resumen>`; repo verde en cada commit.
- **A7.** GLSL validado con `node --check` del string JS; compilación real en el gate browser.
- **A8.** Nada de `fetch`/CDN/módulos ES en runtime: `file://` con un solo `<script>` (IIFE del bundle).

## Verificación (oráculo `tests/oracle.mjs`)
- Doble replay con la misma semilla → `canonicalState` idéntico (string exacto + sha256); semillas distintas divergen.
- Invariantes: sin NaN/Infinity, `r ≥ 0`, conservación de `L`/`Ẽ` sin empuje, captura idempotente (evento 1×), sin muertos residuales, paso determinista.
- Frontera obligatoria: `ticks=0`, listas vacías, esquinas exactas (`r = r_s`, `b = b_crit`).
- Exit 0 solo si todo pasa; nunca `|| true`. Anti reward hacking: tests/oráculo son contratos; ante fallo se corrige el código, nunca se relaja la prueba.
- Sabotajes bilaterales solo en `tmp-sabotage/` dentro del repo (gitignore), borrada tras la prueba.
- Gate browser: sin errores de consola + `data-ready="1"` + `data-glsl-log=""` + `data-probe="N"`.

## Presupuesto anti-compaction (contrato duro, detalle en `PLAN.md` §0)
≤ 3 archivos `src/` por tarea · ≤ 1 test nuevo · ~250 líneas netas (código+tests) · ≤ 4 lecturas para entender la tarea. Si excede: **subdividir en `PLAN.md` primero** (commit de la subdivisión) y ejecutar solo la primera sub-tarea. Higiene: cambios quirúrgicos, `./verify.sh` (salida compacta), no volcar archivos enteros. Tarea enterrada a mitad → dejar `[~]` con nota exacta en `progress.md`.

## Documentación técnica (HTML v2)
- Entrada `Documentación.html` (+ symlink `Documentacion.html`), datos en `docs/data-*.js` (`window.DOC_SITE`/`window.DOC_CHANGELOG`), 100% offline.
- En `src/` solo títulos cortos; el detalle técnico vive en docs con `source: { file, lines, symbols }`.
- Antes de cerrar cambios de docs: `node --check docs/*.js`, DOC_VERIFY sin duplicados/refs rotas, 0 errores de consola `file://`. Flujo de purga y secciones en `docs/REFERENCIA.md`.

## Estado
Marcadores y siguiente tarea: sección **Estado actual** de `PLAN.md`. Bugs: `bugs.md`. Lecciones: `progress.md`.
