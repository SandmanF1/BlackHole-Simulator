# progress.md — BlackHole/Alone (resumen)

> Bitácora completa, evidencias y lecciones de cada corrida: `docs/plans/archive/2026-12-16-pre-refactor-progress.md`. Plan histórico: `docs/plans/archive/2026-12-16-pre-refactor-PLAN.md`. Este archivo conserva solo el estado y las lecciones clave destiladas.

## Estado actual (2026-12-16)

- **Repo verde** en `6134a8a` (T21.1c-ii-a): `./verify.sh` → 30 suites + oráculo 12 casos/212 semillados, exit 0.
- **HOLD pre-refactor:** modularización + núcleo físico en Rust (decisión del usuario 2026-12-16; GRMHD inviable en JS/TS+WebGL2). No arrancar T21.2, T21.5, §7.5–§7.9 ni §8 GRMHD sin instrucciones.
- **T21.1c-ii-b `[~]` ENTERRADA:** bug SwiftShader/ANGLE en la LUT NT de `diskEmit`; revertida sin workaround. Evidencia en `docs/plans/archive/2026-12-16-pre-refactor-progress.md` (línea 165) y curiosidad documentada en `Documentación.html` (tema Render y visuales).
- **Hitos cerrados:** 0–6, 8, 10–17, 19–20, 22 (Hito 7 omitido; Hito 18 GRMHD pendiente/HOLD; Hito 21 parcial: T21.1a/b/c-i/c-ii-a verdes, resto HOLD).

## Lecciones clave

- **Ancla cruzada independiente por rama:** los anclas en `a=0` (Schwarzschild) NO validan código `a*>0` — en el límite muchos términos degeneran (`𝔉=1 ⇒ 𝔉′=0` enmascaró un exponente erróneo `x²` vs `x³`). Toda función con parámetro que activa ramas se ancla en CADA rama contra una implementación independiente (scipy/sympy), no solo en el límite trivial.
- **Derivadas analíticas verificadas:** contrastar siempre contra diferenciación numérica o derivada simbólica antes de integrar (un exponente malo en `𝔉′` dio signo incorrecto en `Λ′(rms)`).
- **−0 en fronteras:** normalizar a `+0` canónico y comprobar con `Object.is`; `strictEqual`/`toBe(0)` distinguen `±0` y el contrato «F ≥ 0» debe ser literal.
- **Cuadratura con N fijo justificado:** medir convergencia vs `quad` antes de fijar N (Simpson N=1024 da `3e-9` en el anillo pero `1.7e-3` en la cola `x=10⁴`; documentar el dominio de uso).
- **El pin de tests es contrato:** actualizar pins de módulos del bundle, conteos y listas en el MISMO commit es el reconocimiento del cambio de grafo (la deriva es el contrato anti-sorpresa); nunca relajar tests/oráculo para pasar. Mismas aserciones pueden mudar de dueño (p. ej. tablas de `input.js` → `keymap.js`).
- **Gate browser es el único compilador GLSL real:** el VM con stubs de `main.test` no detecta identificadores no declarados ni sobrecargas; cualquier reordenación de bloques GLSL inyectados se valida con el gate antes del commit.
- **Bug SwiftShader/ANGLE — LUT NT en `diskEmit` (resumen):** frame spin casi negro en gate headless SwiftShader; `ntShapeQ` ve `t≈64` en todo el disco visible; `M=1`, LUT y `rq` correctos por sondas separadas; 3 esquemas de indexado producen frames byte-idénticos; causa raíz no aislada (hipótesis: malcompilación del backend); sin workaround por dirección Rust. Detalle y sondas en `docs/plans/archive/2026-12-16-pre-refactor-progress.md:165`.
- **Frame oscuro ≠ lógica:** si `glsl-log=""`, no hay NaN/Inf y el loop vive, aislar con retornos constantes/`step` y comparar md5 entre variantes de indexado antes de depurar lógica; cámara edge-on (`campos=26,0,0`) confunde el análisis radial, usar vista inclinada (`18,0,18`) para gradientes.
- **Máscara de sombra por alpha:** bloom/postFX en space-screen ensucian el borde; canal alpha = máscara explícita preserva `data-black-frac` bit a bit. La máscara es binaria: para evidencia de spin usar métricas de intensidad (disco/shot), no de máscara.
- **Default `a*=0` bit-idéntico:** Kerr se explora con `&spin=NNN`; la rama `a*=0` debe permanecer byte-idéntica al baseline y los gates default no se recalibran sin justificación aprobada.
- **Dedupe `MASS_PRESETS`:** antes de añadir una constante «nueva» a `config.js`, grepar el nombre en todo `src/`; `MASS_PRESETS` ya existía en `units.js` (T15.3, `{id,label,mSolar,distKpc}`), el duplicado de `config.js` (T22.2b) se eliminó y `settings.test` se re-apuntó a `units.js` conservando «default 1 M☉ ≠ preset».
- **`visualTime` vs `simTime`:** el reloj visual del disco es independiente del estado de la nave/simulación; avanza con wall clock acotado (`MAX_TICKS_PER_FRAME·DT_SIM`) mientras no haya pausa ni panel abierto, deja de congelarse en free/captured, y el path de sonda lo fija a `simTime` (gate determinista por ticks). Clampear `elapsed ≥ 0`: el primer timestamp rAF de Chromium puede ser anterior a `performance.now()`.
- **Panel abierto congela la simulación:** el guard del loop va DESPUÉS de `buildFrame` (consume el flanco) y ANTES de los demás toggles; saltar ticks+cámara+render y drenar el acumulador (`last=now`). Un listener único de `keydown` (panel+Esc+ruteo) evita listeners apilados.
- **`keymap.js` fuente única:** A1 obliga a que las tablas de mapeo vivan en módulo puro y `input.js` las importe; nada de re-export `export { ... }` (el bundler solo acepta exports nombrados).
- **Defaults anclados al contrato vigente:** la masa de display default es 1 M☉ porque `hud.js` ya pinea `geomToKm(r,1)`; los presets del plan son sugerencias de UI, no defaults nuevos. Mismo criterio para calidad «media» = valores del gate.
- **Uniformes atómicos:** retirar una función GLSL obliga a retirar su uniform en el mismo commit (`set()` aborta si se declara sin uso); un módulo nuevo con importadores actualiza el pin de `bundle.test` en el mismo commit.
- **Al cerrar hito, revisar docs obsoletos:** ítems que el hito invalidó (anillos sintéticos, convenciones de tiempo, conteos de uniforms/acciones); docs mentirosos son peor que ausentes. Verificar texto renderizado en DOM, no solo «0 errores de consola».
- **Perfil Brave del gate:** reutilizar `.browser-tmp/profile` calentado; un perfil nuevo puede colgarse por first-run (zygote) y no es fallo de la página. `--dump-dom` con `#vista` renderiza la sección y permite grep de ítems.
- **Presupuesto anti-compaction:** ≤3 `src/`, ≤1 test nuevo, ~250 líneas netas, ≤4 lecturas; si excede, subdividir en `PLAN.md` antes de tocar código. Desviaciones justificadas se documentan.
- **Anti reward hacking y alcance:** sabotajes bilaterales solo en `tmp-sabotage/` dentro del repo, borrado tras la prueba; exit codes estrictos; toda función garantiza propiedades solo en su dominio declarado (p. ej. D1 Kerr, cuadratura Planck, Simpson N fijo).
- **Física parametrizada por M:** no hardcodear `M=1`; usar formas algebraicamente seguras ante desbordamiento (`3M(L/r²)²`, `(L/rLen)²`, hipotenusa escalada) para empuje propio sostenido; `sympy`/MCP antes de codificar y verificar contra formas cerradas.
- **Documentación offline v2:** `source: { file, lines, symbols }` apunta a líneas ORIGINALES previas a la purga; gates baratos: `node --check docs/*.js` + `DOC_VERIFY` en Node (vm+stubs) + consola `file://` en Brave. Fuente única de presets/constantes y revisar referencias antes de renombrar o archivar.
