# progress.md — BlackHole/Alone (resumen)

> Bitácora histórica completa (detalle de cada corrida, cambios, lecciones y verificaciones): `docs/plans/2026-12-14-progress-completo.md`. Este archivo conserva solo el resumen y las lecciones clave para mantener compacto el contexto de los agentes.

## Cierre del proyecto (2026-12-14)
- **Hitos 0–6, 8 y 10–13 completos**; Hito 7 omitido por decisión del usuario.
- **Última tarea:** T13.2 cierre docs Hito 13 (WebGL2 + GLSL ES 3.00 + EXPANSIONS); commit `60e9530` y `3a5887f` (hashes de changelog desde git log).
- **Verificación final:** `./verify.sh` verde (24 suites + oráculo 12 casos/212 semillados); `tools/browser-check.sh` exit 0 con baseline intacto (borde [195,584], frac=0.3456, disco=0.2857, bg-max=1.0000); DOC_VERIFY 9 secciones / 58 items / 16 changelog, 0 duplicados / 0 refs rotas; Brave `file://` 0 errores de consola.
- **Estado del repo:** cerrado y verde; sin tareas pendientes. Candidatos futuros en `EXPANSIONS.md`.

## Lecciones clave
- **Estados de bugs en el mismo commit del fix**; los hashes de changelog se extraen de `git log`, nunca de memoria.
- **Purga de comentarios como contrato:** mapa `tools/purge-map.json` curado → apply → registrar títulos nuevos como `keep` con su texto real (indentación incluida) → `check` 0 huérfanos → bundle → verify → gate Brave.
- **Verificar anclas físicas con sympy/MCP antes de codificar**; parametrizar siempre por `M` (no hardcodear M=1). El DTO de tests debe usar expresiones exactas, no redondeos.
- **Gate browser:** es la única prueba que compila GLSL real; al migrar versión de GLSL, baseline del gate bit a bit idéntico demuestra que el algoritmo no cambió.
- **Anti reward hacking:** nunca relajar tests/oráculo; sabotajes bilaterales solo en `tmp-sabotage/` dentro del repo, borrada tras la prueba.
- **Presupuesto anti-compaction:** tareas ≤3 `src/`, ≤1 test nuevo, ~250 líneas, ≤4 lecturas; subdividir antes de exceder.
- **Trazabilidad:** `Documentación.html` + `docs/changelog.js` con `source: { file, lines, symbols }` a líneas originales previas a la purga.
