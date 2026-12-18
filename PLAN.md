# PLAN.md — BlackHole/Alone (rama `beta`: Rust-First + `wgpu` + núcleo `wasm32`-safe)

> **Plan maestro compacto (cierre beta R18.1-fix, 2026-12-18).** Todo el historial ejecutado
> `R0`–`R18.1-fix` está archivado en `docs/plans/archive/2026-12-18-r14-r18.1-progress.md`,
> `docs/plans/archive/2026-12-18-r14-r15-PLAN.md` y los archivos `2026-12-17-r0-r8-*`,
> `2026-12-17-r9-r13-*`. Cada corrida lee solo este archivo, `progress.md`, `bugs.md` y
> `AGENTS.md`; el detalle técnico vivo está en `Documentación.html` (`docs/data-*.js`).

## Estado actual (2026-12-18 · rama `beta`, commit `a9393b5`)
- **R0–R13 cerrados:** workspace de 7 crates, paridad física `12/212` (`|Δ| ≤ 1e-12`),
  pipeline `wgpu` HDR de 5 pasadas, app nativa `winit+egui-wgpu`, catálogo estelar `.bhcat`,
  jets Blandford–Znajek, 14 presets, AgX/Dual-Kawase, sincrotrón GRMHD y harness WASM.
- **R14–R15 cerrados:** `BHCAT001` con Vía Láctea J2000 y jets relativistas; archivado en
  `docs/plans/archive/2026-12-18-r14-r15-PLAN.md`.
- **R16 cerrado:** modo `Prerenderizado` CPU `f64` con perfiles `Exacto` (geodésicas Kerr RK45
  covariantes, Novikov–Thorne / `.bhvol`, radiación de retorno) y `Cinematográfico` (volumen 3D,
  Doppler `g⁴`, capas, bloom HDR, `retonemap` en vivo).
- **R17 cerrado:** `Cinematográfico` con perfil radial continuo NT sin escalón en 11 M,
  estratificación térmica vertical, borde orgánico, turbulencia FBM cizallada sin Worley,
  coherencia laminar, extinción cromática y path tracing multi-rebote opcional (`Rebotes 0..=8`).
- **R18.1-fix cerrado:** captura/exportación PNG multi-resolución (`Actual/1080p/1440p/4K/8K`)
  offscreen en todos los modos, autonumeración `_001/_002/...`, exportación asíncrona de 1 frame
  en `Prerenderizado`, swapchain preferente `*Srgb`, decodificación IEC 61966-2-1 para targets
  lineales y paridad luminosa verificada contra el viewport.

## Contratos vigentes
1. **Sin atajos físicos:** no tocar la física `f64`, el fixture `tests/fixtures/oracle-v1.json`,
   las tolerancias ni el sombreado científico de `scene.wgsl` salvo ticket explícito.
2. **Verificación obligatoria:** `./verify-rust.sh` verde con 0 warnings (`check`, `test`,
   `clippy -D warnings`, `wasm32-unknown-unknown`, unicidad `wgpu`).
3. **Separación ciencia/arte:** `Planck`/`EHT` científicos por defecto; `Texturizado` y
   `Cinematográfico` son presets artísticos etiquetados.
4. **Crates núcleo `wasm32`-safe:** `bh-physics`, `bh-render`, `bh-frontend-core`, `bh-grmhd`,
   `bh-web` sin `std::fs` ni `std::thread`; `std::fs` solo en `bh-native`.
5. **Documentación:** HTML v2 offline (`Documentación.html` + symlink `Documentacion.html`,
   `docs/data-*.js` + `docs/changelog.js`) es la fuente humana; `AGENTS.md`, `PLAN.md`,
   `progress.md`, `bugs.md` y `EXPANSIONS.md` (gestionado por el usuario) son el contrato de
   trabajo en `.md`.

## Higiene y archivo
- Históricos completados: `docs/plans/archive/` (planos y bitácoras fechadas).
- Bugs cerrados: `docs/bugs-cerrados.md`; `bugs.md` solo contiene bugs abiertos.
- Planes nuevos: `docs/plans/AAAA-MM-DD-<tema>.md` (versionados); al completarse se archivan.
- Cualquier ticket nuevo `R19+` se define fuera de este archivo y se registra al cerrar en
  `progress.md` (1–3 líneas) y `Documentación.html` (`docs/data-rust.js` + `changelog.js`).
