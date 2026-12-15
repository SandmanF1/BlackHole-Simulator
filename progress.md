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

## Hito 14 — en curso (2026-12-15)
- **Regla nueva del usuario (2026-12-15):** `bugs.md` solo bugs ABIERTOS; los cerrados se archivan en `docs/bugs-cerrados.md`. Aplicado: B11/B12 archivados; B13–B16 abiertos (integrador+anillo sintético, disco Doppler/T², cielo sin lensing, nave no relativista).
- **T14.1 CERRADO:** `RENDER_ESCAPE_R` 12M→45M (disco completo 12–24M + arcos); `diskSeen`/`diskAcc` gated por anillo `[uDiskIn, uDiskOut]`. Evidencia: verify verde, gate exit 0 (disco 0.2875), `shot-t141.png` con loop exterior + arco superior.
- **T14.2 CERRADO:** RK4 4 etapas (`nullAccel` puro, h² congelado) + paso adaptativo `clamp(0.04·r, 0.01, 0.5)`; `uDt` retirado (24→23 uniforms, pins actualizados). Evidencia: verify verde, gate exit 0 (borde ±3 px, frac idéntico 0.3456, disco 0.3076), 1.85 s.
- **Deviación:** T14.1+T14.2 commitean juntos (mismo archivo `main.js`, sin commit intermedio posible); T14.1 verificada de forma independiente antes de T14.2.
- **Recalibración del gate:** APROBADA por el usuario (2026-12-15) para T14.3+; borde de sombra queda anclado analítico ±3 px.
- **T14.3 CERRADO:** anillo sintético retirado (uniforms 23→20; `RING_GAIN/RING_WIDTH_M` fuera de config); anillo n=1 emergente de la geodésica (shot-t143.png). Gate sin recalibración: frac idéntico 0.3456, bg-max 1.0 (estrellas), disco 0.3076.
- **T14.4 CERRADO:** disco NT + g⁴ + cuerpo negro (uBeaming→uDiskTemp/uDiskGain; 21 uniforms). Lección: el signo de b depende de la convención de integración del rayo (cámara→disco ⇒ b = −h_z/E); verificar el lado brillante contra la dirección de advección, no contra la intuición. Gate sin recalibración (disco 0.2952).
- **T14.5 CERRADO:** cielo 100% lensado (starLayerPar/nebula sobre normalize(vel)); gate sin recalibración.
- **T14.6 CERRADO:** encuadre 26M/0/5M (r=√701, elev 10.89°); recalibración gate documentada (frac [0.02,0.10], disco [0.30,0.85]); borde analítico ±0.5 px con la cámara nueva. Lección: `shadow-edge.mjs` importa CAM_POS → el borde se recalcula solo; los rangos de frac/disco sí hay que recalibrarlos y documentar antes/después.
- **T14.7 CERRADO:** nave relativista. `shipThrustBoost` (boost lorentz al marco estático local, ŵ UNITARIO, γ_w = Ẽ/√f, conversión radial ×√f / tangencial tal cual, A·U = 0 por construcción, floor f ≤ 1e-6 `SHIP_COORD_T_FLOOR`); L por etapa RK4; reloj coordinado dt/dτ = Ẽ/f (estado 7D, t congelado bajo el floor); `ship.coordTime`; DTO missionTime = t coordinado / properTime = τ (deriva reconocida del contrato, justificada por el usuario). Anclas: hover propio α = M/(r²√f) estrictamente invariante + t = 0.1/√0.8; t(10→5) caída radial vs cuádratura mpmath 34.1883731524647 (<1e-4) + t > τ closed-form; límite plano sinh(ατ)/(cosh−1)/α/sinh/α; circular r=10 missionTime = properTime·10/√70. Evidencia: verify 24 suites + oráculo 12/212, 0 fallos; gate exit 0 métricas idénticas a T14.6.
- **Lecciones T14.7:** (1) en el boost, ŵ debe ser el UNITARIO de w⃗ — sin normalizar el empuje radial se subestima por γ_w (v(10) = 58.4 vs sinh(5) = 74.2, error 21%); verificar contra forma cerrada (sinh/cosh), no solo contra "se mueve". (2) El empuje propio sostenido es exponencial en τ (rapidez = ατ): 500 s propios a α = 0.5 llevan r ~ 1e109 y L ~ 1e216 → L²/r⁴ desborda a NaN; formas algebraicamente idénticas pero seguras: 3M(L/r²)² en `shipAccel`, (L/rLen)² en `shipEnergy`, hipotenusa escalada en `shipAngMom`. (3) Desviación de presupuesto: 4 src (config+gravity+ship+sim) vs 2 del plan — el campo DTO `coordTime` exigía `ship.js` y la constante `SHIP_COORD_T_FLOOR` el `config.js`; no subdividí antes porque el alcance real solo se conocía al leer el DTO (lección: contar archivos después de mapear consumidores del DTO).
