# Revisión final pre-refactor — BlackHole/Alone (2026-12-16)

Base: commit `d2e97ec` (docs pre-refactor sobre `6134a8a`), working tree con regla de higiene de `AGENTS.md` añadida por el usuario. Revisión y correcciones hechas como trabajo del asistente antes de iniciar la migración del núcleo a Rust.

## Verificación ejecutada
- `./verify.sh`: **30 suites + oráculo 12 casos/212 semillados, 0 fallos** (exit 0).
- `node tools/bundle.mjs`: bundle reconstruido, **25 módulos**; `dist/blackhole.js` al día.
- Gate browser: **780×580 exit 0** (`frac=0.0401`, borde `[324,455]`, disco `0.5382`, spin ratio `3.58`) y **1920×1080 exit 0** (`frac=0.0347`, borde `[819,1100]`, disco `0.5154`, spin ratio `3.54`).
- `node --check docs/*.js` OK; `DOC_VERIFY` headless: **103 ítems, 3 secciones, 24 changelogs, 0 ids duplicados, 0 refs rotas**.
- `npm run bench`: stepSim 10k = 37.3 ms (267,923 ticks/s); run 10k = 552/535 ms; OK.
- `npm run build` y `./verify.sh` verdes tras las correcciones.

## Correcciones aplicadas
1. **Persistencia real de `settings.toggles`:** al arrancar sin hooks URL, `lensMode`/`gravMode`/`overlaysOn` se inicializan desde `settings.toggles`; al conmutar L/G/O se actualiza `alone.settings.v1` (best-effort).
2. **Sincronización de masa persistida con el HUD:** si `settings.massSun` coincide con un preset, el selector `data-hud-mass` arranca en ese preset (antes el panel podía decir Sgr A*/M87* mientras el HUD mostraba 10 M☉ estelar).
3. **Regresión añadida** en `tests/main.test.mjs` para settings persistidos (spin/modelo/toggles/masa y guardado al conmutar L).
4. **Metadatos actualizados:** `index.html` (título Schwarzschild/Kerr WebGL2) y `package.json` (descripción WebGL2/Kerr, ya no WebGL1/Schwarzschild-only).
5. **Documentación viva:** `AGENTS.md` (descripción Schwarzschild/Kerr y typo "information"→"información"); `docs/REFERENCIA.md` actualizado con módulos nuevos (`kerr.js`, `spectrum.js`, `keymap.js`, `settings.js`, `panel.js`, 30 suites) y controles/panel/parámetros vigentes.

## Límites y deuda conocida (para el refactor a Rust)
- **D1 Kerr:** geodésica nula ecuatorial exacta; fuera del plano del disco es aproximación (transporte axial). La sombra asimétrica y el disco Kerr están gateados con `&spin=NNN`; default `a*=0` Schwarzschild exacto bit-idéntico.
- **Disco Kerr físico parcial:** T21.1a/b/c-i/c-ii-a verdes; `T21.1c-ii-b` (LUT NT 65 floats) enterrada por bug SwiftShader/ANGLE no aislado (documentado en docs HTML y `progress.md`). El anillo de render está fijo en `[DISK_INNER_R, DISK_OUTER_R]` para todo spin (T20.4b); `ISCO_pro` es referencia, no borde efectivo actual.
- **HUD / masa:** campos principales (`r` km, tiempos, panel de física, probe) siguen anclados a 1 M☉ (default de `units.js`); el preset de masa solo escala el bloque de unidades físicas/masa de display (documentado en `docs/data-interface.js`).
- **GRMHD:** no implementado (Hito 18, HOLD); `docs/plans/2026-12-15-plan-grmhd.md` deja la ruta offline precomputada + render WebGL2 y la advertencia de que GRMHD en vivo en WebGL2/JS no es viable.
- **`tools/purge-docs.mjs check`:** el mapa de bloques quedó obsoleto tras las modificaciones posteriores a la purga (no forma parte de `./verify.sh`); no afecta runtime/tests.
- **`tools/ctx-gate.mjs`:** utilidad local de consulta/encolado de compactación OpenCode; no añadida a la regla operativa todavía (pendiente de validar comportamiento en compactaciones).
- **Rendimiento:** cuello principal = fragment shader full-screen (384 pasos RK4 + 6 sub-muestras volumétricas + Planck/cloud procedural); recomendaciones de LUT/calidad/presets ya documentadas en la conversación de diseño, no implementadas aquí.

## Recomendaciones para el port a Rust
- Portar primero la **capa pura** (`config/units/rng/state/gravity/integrator/observables/ship/sim/kerr/spectrum/keymap/settings/panel`) con `f64` y tests/oráculo como contrato; conservar las anclas analíticas y el replay determinista.
- Mantener `a*=0` como caso de regresión bit-idéntico/numérico frente a JS antes de avanzar a Kerr 3D completo (constantes de Carter, geodésica polar) y disco Kerr Page–Thorne real.
- Para GRMHD usar código externo offline (HARM3D/Athena++/BHAC) y datos precomputados; no intentar solver GRMHD en tiempo real en el navegador.
- Resolver el bug LUT/SwiftShader en el backend Rust/GPU o directamente con patrón de textura/CPU; no arrastrar el workaround descartado.
