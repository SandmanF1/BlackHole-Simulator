# progress.md — BlackHole/Alone (rama `beta`: estado compacto)

> Bitácora activa compacta. El detalle histórico de `R14`–`R18.1-fix` está archivado en
> `docs/plans/archive/2026-12-18-r14-r18.1-progress.md`; los ciclos previos en
> `docs/plans/archive/2026-12-17-r0-r8-*` y `2026-12-17-r9-r13-*`.
> Documentación humana completa: `Documentación.html` (`docs/data-*.js`, `docs/changelog.js`).

## Estado actual (2026-12-18 · rama `beta`)
- **Cierre vigente:** `R18.1-fix` (`a9393b5`), `./verify-rust.sh` verde (0 warnings, todos los
  tests de workspace y regresiones GPU, `wasm32-unknown-unknown` OK, `wgpu 30.0.2` único).
- **Arquitectura:** workspace de 7 crates (`bh-physics`, `bh-render`, `bh-frontend-core`,
  `bh-ref-cpu`, `bh-grmhd`, `bh-native`, `bh-web`) con wrapper `./tools/cargo.sh`; crates núcleo
  `wasm32`-safe y `std::fs` solo en `bh-native`.
- **Modos vivos:** `Analítico`, `GRMHD` (`.bhvol` 3D/4D), `Fluido 2D` y `Prerenderizado`
  (`Exacto` y `Cinematográfico`), con estilos `Planck`, `Texturizado` y `EHT`.
- **R16–R18.1-fix:** `Prerenderizado` CPU `f64` (Exacto covariante + Cinematográfico 3D con
  `retonemap` en vivo), `Cinematográfico` físico continuo (FBM cizallada sin Worley, capas
  térmicas, borde orgánico, path tracing multi-rebote) y captura/exportación PNG
  multi-resolución (`Actual/1080p/1440p/4K/8K`) con autonumeración y paridad sRGB/lineal.

## Hitos recientes (resumen; detalle en archivo)
- **R14–R15:** catálogo estelar real `BHCAT001` + Vía Láctea J2000 y jets Blandford–Znajek con
  14 clases astrofísicas.
- **R16:** `Prerenderizado` con `Exacto` y `Cinematográfico`, `ExactFrame::retonemap`, UI de
  ayuda, nubes 3D y path tracing.
- **R17:** evolución del disco `Cinematográfico` hasta perfil NT continuo, FBM cizallada,
  coherencia laminar y borde suave; `R17.7`–`R17.11` afinaron morfología y sombreado; `R17.12`
  revertido por decisión visual del usuario.
- **R18.1 / fixes:** `CaptureResolution` en `settings.rs`, `Renderer::capture_frame_rgba8`
  offscreen sin perder estado de simulación, `next_available_path`, exportación asíncrona de 1
  frame en `Prerenderizado`, decodificación por `TextureFormat` real (`Rgba16Float`, `*Srgb`,
  `*Unorm`, `Rgb10a2Unorm`) y `linear_to_srgb_u8` IEC 61966-2-1; swapchain preferente `*Srgb`.

## Lecciones clave
1. **Determinismo y contrato:** el oráculo (`12/212`, `|Δ| ≤ 1e-12`) y las regresiones GPU son
   contrato; no se relajan tolerancias ni se silencian fallos.
2. **GPU `wgpu`:** `device.limits().max_texture_dimension_2d` puede ser 8192; toda captura debe
   consultar el tamaño real por téxel con `block_copy_size` y respetar el espacio de color del
   `TextureFormat` de destino (`*Srgb` codifica en hardware; los lineales requieren OETF IEC).
3. **Color:** `compose.wgsl` entrega valores lineales; el viewport y la captura deben compartir
   `ComposeUniforms` y el mismo espacio de salida antes de cuantizar a PNG.
4. **Estado de simulación:** la captura offscreen no debe recrear el `Renderer` completo; solo
   redimensiona targets HDR/bloom/post y conserva `Fluid2D`, volúmenes GRMHD, LUT Planck y
   catálogo estelar.
5. **Higiene documental:** históricos completados a `docs/plans/archive/`; `bugs.md` solo
   abiertos; el detalle técnico vive en `Documentación.html` (`docs/data-rust.js` y
   `docs/changelog.js`) verificada con `node --check docs/*.js` y `window.DOC_VERIFY()`.

## Próximos registros
Al cerrar cada ticket `R19+`: cambio, verificación (`./verify-rust.sh` + benchmark si aplica) y
lección nueva en 1–3 líneas; al completar un ciclo, archivar el tramo histórico.
