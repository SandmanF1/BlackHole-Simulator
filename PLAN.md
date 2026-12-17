# PLAN.md — BlackHole/Alone — refactor modular Web (Physics / Render WebGPU / Frontend WASM)

> **Plan maestro activo (2026-12-16).** Sustituye la plantilla preliminar Rust+WGPU, archivada en `docs/plans/archive/2026-12-16-pre-web-refactor-{PLAN,progress,AGENTS}.md` y `docs/plans/archive/2026-12-16-pre-rust-*`. Objetivo de esta etapa: **pulir la versión Web antes de la migración final**, separando capas y tecnologías sin tocar el motor de físicas.

## 0. Metadatos

| Campo | Valor |
|---|---|
| Proyecto | `BlackHole/Alone` — simulación navegable Schwarzschild/Kerr con rigor físico |
| Estado | **ACTIVO — refactor modular Web** |
| Fecha | 2026-12-16 |
| Base legacy | commit `baa1cdf` (prototipo congelado, 30 suites + oráculo 12/212 verdes) |
| Documentos activos | `PLAN.md`, `AGENTS.md`, `progress.md`, `EXPANSIONS.md` |
| Plan pospuesto | `docs/plans/archive/2026-12-16-pre-web-refactor-PLAN.md` (Rust+WGPU completo, R0–R7) |

### Reglas de esta etapa
- **Física intacta:** el motor de físicas actual (JS puro, `f64` por ser JS number) se conserva **tal cual**: solo se mueve de carpeta; su contenido y comportamiento no cambian (verificado por hash de archivos y por los tests/oráculo existentes).
- **Render → WebGPU:** se sustituye WebGL2/GLSL por WebGPU/WGSL (shaders modulares, pipelines, buffers/texturas, post-proceso HDR).
- **Frontend → WASM:** la lógica de frontend se compila a WebAssembly con shell JS mínimo para DOM/WebGPU; sin lógica de negocio duplicada en JS.
- **Modularidad por capas:** `physics` no importa `render` ni `frontend`; `render` no importa `frontend`; `frontend` orquesta ambos.
- **Hitos y tareas verificables:** cada tarea deja prueba que falla sin el cambio, `progress.md` actualizado y verificación verde; commits `W<fase>.<n> <resumen>`.
- **Documentación:** un subagente actualiza docs HTML en paralelo al cerrar cada hito; no se revisa cada vez, solo al cerrar un segmento completo.
- **Exploración:** usar `@explore` y `grep`/ediciones quirúrgicas; no leer `.md` completos.
- **Verificación:** `./verify.sh` (tests + oráculo) + gate browser + checks de build/WASM. Sin `|| true`, sin relajar contratos.
- **Commits:** al cerrar cada tarea grande o antes de compactar; tareas dimensionadas para no quedar a medias.

## 1. Arquitectura objetivo

```text
src/
  physics/    # motor de físicas puro, sin DOM/GPU (13 módulos, contenido intacto)
              # config, checks, vec, integrator, rng, state, kerr, gravity,
              # observables, ship, sim, spectrum, units
  render/     # capa de render WebGPU/WGSL
              # gpu.js (device/contexto/buffers/texturas/pipelines/readback)
              # render.js (cámara, frameSize, drawFrame sobre pipeline WebGPU)
              # shaders.js + shaders/* (WGSL modular: escena, disco, estrellas,
              #   nebulosa, captura, post-proceso HDR)
              # camera.js (estado de cámara y proyección)
  frontend/   # orquestación/UI; lógica pura compilada a WASM
              # main.js (shell delgado: DOM + bucle + WebGPU + llamadas WASM)
              # hud.js, panel.js, input.js, keymap.js, settings.js,
              # audio.js, hooks.js (puentes/shell DOM o módulos WASM según hito)
wasm/         # fuente y build del módulo frontend WASM (compilado a dist/frontend.wasm)
tools/        # bundle.mjs, build-wasm, browser-check.sh, gates
tests/        # tests por módulo + oráculo (contratos preservados)
dist/         # blackhole.js (bundle) + frontend.wasm (módulo WASM)
```

### Frontera de módulos (contrato de auditoría)
- `physics/*` solo importa `physics/*` (mismo directorio).
- `render/*` puede importar `render/*` y `physics/*`; nunca `frontend/*`.
- `frontend/*` puede importar las tres capas.
- Únicas dependencias de plataforma: DOM/WebGPU en `render/gpu.js` y `frontend/main.js`/`audio.js`/`hud.js`; `physics/*` y el resto de render son puros.
- Cero `node_modules`; bundle offline `file://`, sin `fetch`, `eval` ni imports dinámicos. El WASM se carga como asset local (`dist/frontend.wasm`) o embebido, sin red.

### Independencia de capas (contrato de trabajo en paralelo, 2026-12-16)
Cada capa es una **unidad de trabajo independiente** (carpeta + tests + comando), para migrar Physics, Render y Frontend en paralelo sin pisarse edits:
- **Frontera de archivos:** un agente de una capa solo edita `src/<capa>/**` y `tests/<capa>/**`. Los archivos compartidos (`PLAN.md`, `progress.md`, `AGENTS.md`, `docs/`, `package.json`, `verify.sh`, `tools/bundle.mjs`, `tools/cdp-probe.mjs`, `tests/run.mjs`, `tests/oracle.mjs`, `tests/harness.mjs`, `tests/fixtures/`, `tests/integration/**`) son **contratos de integración** y solo se tocan al cambiar el contrato, no en cada tarea.
- **Dependencias unidireccionales:** `physics` no importa `render`/`frontend`; `render` importa `physics` (constantes/mirrors) pero nunca `frontend`; `frontend` orquesta ambos. Las APIs importadas entre capas son contrato estable: si una capa cambia un export usado por otra, coordina el cambio de contrato en `tests/integration/audit.test.mjs` y en este plan.
- **Tests por capa:** `tests/physics/` (16 suites), `tests/render/` (5), `tests/frontend/` (7), `tests/integration/` (3: auditoría de capas, bundle y runtime main). Comandos independientes:
  - `npm run test:physics` / `test:render` / `test:frontend` / `test:integration`
  - `./verify.sh` corre todas + oráculo (contrato global).
- **Build por capa:** el bundle `node tools/bundle.mjs` resuelve todo el grafo; cada capa puede importarse/testearse aislada con Node sin DOM/GPU salvo `render/gpu.js` y los módulos de plataforma de `frontend/`/`render/` declarados en `PLAN`/auditoría.
- **Física intacta:** `src/physics/**` no se edita en W2/W3; hash de los 13 archivos congelado desde W0.
- **Integración:** solo `tests/integration/main.test.mjs` y el gate browser (`tools/browser-check.sh` + `tools/cdp-probe.mjs`) cruzan capas; cambios de interfaz entre capas se validan ahí.

## 2. Hoja de ruta (hitos y tareas)

### W0 — Planificación y baseline
- Archivar plantilla preliminar Rust+WGPU y snapshot de `src/` + oráculo baseline.
- Redactar este `PLAN.md`, actualizar `AGENTS.md`/`progress.md`.
- **CA:** plan activo describe hitos W0–W4; baseline de oráculo guardado; `git status` limpio tras commit.

### W1 — Reorganización modular Physics / Render / Frontend
- **W1.1** Mover los 25 módulos de `src/*.js` a `src/physics/`, `src/render/`, `src/frontend/` con `git mv`; `physics/*` byte-idéntico (solo cambia de ruta).
- **W1.2** Actualizar imports relativos de `render/*` y `frontend/*`; actualizar `tests/*.mjs`, `tests/harness.mjs`, `tests/oracle.mjs`, `tests/bench.mjs`, `tools/bundle.mjs` (`entry=src/frontend/main.js`, `root=src`), `index.html`/`package.json` si aplica.
- **W1.3** Actualizar `tests/audit.test.mjs` (escaneo recursivo por capa, frontera `physics↛render↛frontend`, plataforma `render/gpu.js`+`frontend/{main,audio,hud,input}`) y `tests/bundle.test.mjs` (IDs `physics/*`, `render/*`, `frontend/*`).
- **W1.4** Verificar y commitear: `./verify.sh`, `node tools/bundle.mjs`, hash de `src/physics/*` igual al baseline, gate browser WebGL2 todavía verde.
- **CA:** 30 suites + oráculo 12/212 verdes; bundle 25 módulos con ids por capa; física byte-idéntica; gate browser verde; commit `W1`.

### W2 — Render WebGPU (sustitución de WebGL2/GLSL)
- **W2.1** `src/render/gpu.js`: obtención de adapter/device WebGPU (`navigator.gpu`, fail-fast con mensaje claro), configuración de canvas context, creación de shader modules/pipelines, buffers de uniforms, texturas render-target (`rgba16float`), bind groups y readback (`copyTextureToBuffer` + mapAsync).
- **W2.2** Shaders WGSL modulares en `src/render/shaders/wgsl/` (o módulos JS que exporten strings): escena (raymarching Schwarzschild/Kerr + disco + estrellas/nebulosa + captura), bright pass, blur separable, composite ACES. Mantener paridad funcional con el shader GLSL actual (uniforms, ramas `spin`, `lens`, `grav`, `diskView`, `stretch`, `redshift`).
- **W2.3** Reemplazar pipeline GL en `src/frontend/main.js` por pipeline WebGPU: inicialización async, render por frame (scene→bright→blur H/V→composite al swapchain), readback para métricas de sonda (`black-frac`, centroide, borde, bg-max, disco, spin) y captura PNG. Preservar atributos DOM del gate y hooks.
- **W2.4** Actualizar `tests/render.test.mjs`, sustituir `tests/gl.test.mjs` por `tests/gpu.test.mjs` con mocks/validación de contratos WebGPU; actualizar `tests/shaders.test.mjs` para WGSL (compilación/estructura/invariantes de texto); ajustar `tests/main.test.mjs` y `tools/browser-check.sh` (flags `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader`).
- **W2.5** Verificar: `./verify.sh`, gate browser headless con WebGPU (mismos umbrales de sombra/disco/spin), captura visual, determinismo. Commit `W2`.
- **CA:** cero WebGL2/GLSL en runtime; compilación WGSL sin errores en gate; métricas del gate dentro de rangos existentes; tests de render/WGSL verdes; física intacta.

### W3 — Frontend a WASM
- **W3.1** Definir y crear el módulo WASM del frontend (`wasm/`): estado puro de frontend (settings, keymap, hooks, input/frame lógico, panel/instrucciones, estado de cámara) compilado a `dist/frontend.wasm`; API exportada documentada; tests Node cargan el `.wasm` y verifican paridad de contratos.
- **W3.2** Shell JS delgado en `src/frontend/` que carga el WASM (offline `file://`), adapta DOM/eventos/telemetría y llama sus exports; `main.js` conserva bucle rAF/probe y pipeline WebGPU. Sin lógica duplicada en JS.
- **W3.3** Tests de frontend actualizados para consumir WASM (keymap/settings/panel/input/hooks/camera según alcance) y auditoría de que no queda lógica de frontend duplicada; build reproducible documentado.
- **W3.4** Verificar `./verify.sh`, build WASM, gate browser (DOM/panel/keymap/UI), captura, docs. Commit `W3`.
- **CA:** `dist/frontend.wasm` cargado en navegador y Node; contratos de UI/input/settings/panel/hooks verdes; gate browser verde; `file://` sin red.

### W4 — Cierre y documentación
- Subagente de documentación actualiza `Documentación.html` (`docs/data-*.js`, `changelog.js`, `REFERENCIA.md`) con nueva arquitectura y cambios; revisión solo al cerrar el segmento.
- Limpieza de artefactos obsoletos (gl shaders, tests viejos), actualizar `AGENTS.md`, `EXPANSIONS.md`, `progress.md`.
- Verificación final completa: `./verify.sh`, `npm run build`, `npm run bench`, gate browser 780×580 y 1080p, `node --check docs/*.js`, `DOC_VERIFY()` 0 errores, `git status` limpio.
- **CA:** todo verde, historial de commits W1–W3, documentación sincronizada.

## 3. Contrato de verificación (heredado, sin relajar)
- Doble replay con semilla fija → `canonicalState` y hash sha256 idénticos; semillas distintas divergen.
- Invariantes universales (cientos de entradas): NaN/Infinity, geodésicas, conservación, captura idempotente, sin entidades residuales.
- Fronteras: `ticks=0`, listas vacías, `seconds=0`, esquinas exactas (`r=r_s`, `b=b_crit`), dominios inválidos.
- Exit codes estrictos; `verify.sh`, runner y archivos de invariantes son contrato; ante fallo se corrige código, nunca se relaja prueba.
- Render: WGSL válido sin errores de dispositivo/consola, golden/paridad de gate, presets de calidad; no se acepta render solo por compilar.
- Física: `sha256` de cada archivo de `src/physics/` debe permanecer idéntico al baseline de W0; cualquier cambio accidental bloquea el commit.

## 4. Estado y siguiente paso
- **Activo:** W0 (planificación) → W1 (reorganización). Baseline registrado en `progress.md`.
- **Bloqueos:** ninguno.
