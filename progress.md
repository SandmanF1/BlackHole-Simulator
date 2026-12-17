# progress.md — BlackHole/Alone (rama `rust`: Expansión `R14`–`R15`)

Bitácora activa compacta del ciclo `R14`–`R15` (Catálogo Estelar Real `.bhcat` + Jets Relativistas Blandford–Znajek y Clases Astrofísicas).  
Plan activo: `PLAN.md` (`R14`–`R15`).  
Historiales archivados: `docs/plans/archive/2026-12-17-r0-r8-{PLAN,progress}.md` (`v1.0-rust-core`) y `docs/plans/archive/2026-12-17-r9-r13-{PLAN,progress}.md` (`v2.0-rust-refined`).

## Línea base (`v2.0-rust-refined` / `acb904a`)
- **Workspace 100% verde:** 7 crates (`bh-physics`, `bh-render`, `bh-frontend-core`, `bh-ref-cpu`, `bh-grmhd`, `bh-native`, `bh-web`), `./verify-rust.sh` con 0 warnings, `wasm32-unknown-unknown` OK, `wgpu 30.0.2` único, 72 tests pasando (oráculo `12/212` `|Δ| ≤ 1e-12` + 9 regresiones GPU incluyendo `SupernovaFallback`).
- **Benchmark RX 7600 (`--release`, 60 frames, Media 384 pasos, `1.0×` nativo):**
  - `KinematicAnalytic`: `780×580` **4.35 ms (229.7 FPS)** | `1920×1080` **16.70 ms (59.9 FPS)**
  - `Grmhd4D`: `780×580` **4.18 ms (239.5 FPS)** | `1920×1080` **15.03 ms (66.6 FPS)**
  - `LiveFluid2D`: `780×580` **4.05 ms (247.2 FPS)** | `1920×1080` **14.23 ms (70.3 FPS)**

## Estado actual (2026-12-17)
- **Plan `R14`–`R15` promovido:** `R9`–`R13` archivados en `docs/plans/archive/2026-12-17-r9-r13-{PLAN,progress}.md`; `plan_de_expansi_n_r14_r15.md` promovido a `PLAN.md`.
- **R14.1 completado (formato binario `BHCAT001`, conversor offline y grilla espacial en cubemap):** creado [star_catalog.rs](crates/bh-render/src/star_catalog.rs) (`BhCatHeader` 32 B, `StarCell` 8 B, `StarRecord` 32 B alineado `vec4`, fórmula de Ballesteros `B-V → T_eff`, mapeo cubemap `6×64×64`, parser fail-fast `from_bytes` `wasm32`-safe y catálogo fallback embebido con 24 anclas J2000 reales + 12 000 estrellas galácticas OBAFGKM) y [build_star_catalog.py](tools/build_star_catalog.py) (HYG v3 / Gaia DR3 CSV → `.bhcat` + `--generate-demo`). `./verify-rust.sh` verde (0 warnings, 10/10 tests `bh-render`, `wasm32` OK).
- **Siguiente hito:** **R14.2** — Búsqueda en GPU (storage buffers `star_cells`/`star_records`, vecindad 3×3 en cubemap, PSF analítica + LUT Planck + banda galáctica difusa) y **STOP** de verificación visual de anillos de Einstein.

## Próximos registros
Al cerrar cada sub-ticket `R14+`: cambio, verificación (comando/resultado/impacto FPS 1080p) y lección nueva en 1–3 líneas.
