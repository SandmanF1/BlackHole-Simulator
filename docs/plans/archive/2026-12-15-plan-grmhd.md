# Plan de implementación GRMHD — BlackHole/Alone

Fecha: 2026-12-15. Propuesta para reemplazar/complementar el disco analítico Novikov–Thorne por una simulación **GRMHD real** (hidrodinámica magnetizada relativista general) precomputada offline y renderizada en el visor WebGL2. Se permite usar código externo para la etapa de simulación offline.

## 1. Objetivo y principios
- Obtener estructura de gas real: turbulencia MRI, filamentos, grumos, embudos polares, regiones de baja densidad, evolución temporal y campos magnéticos, en lugar de una textura procedural suave.
- Mantener el disco analítico NT actual como **baseline didáctico** y permitir alternar `NT analítico` ↔ `GRMHD` (toggle de laboratorio); no romper el oráculo, el gate ni el modo offline `file://`.
- **GRMHD offline → datos compactos embebidos → raymarching en WebGL2**. No se pretende resolver GRMHD en vivo en el navegador en esta fase (ver §2 ruta B).
- Toda aproximación debe etiquetarse: GRMHD ideal sin enfriamiento radiativo no predice por sí solo la luminosidad observada; la emisión requiere post-proceso térmico/sincrotrón explícito.

## 2. Rutas posibles
- **Ruta A (recomendada) — snapshots GRMHD precomputados:** ejecutar un código GRMHD externo en la máquina (CPU; sin CUDA obligatoria), exportar una malla 3D compacta (densidad, temperatura/energía interna, velocidad, campo B) y muestrear ese volumen en el fragment shader a lo largo de las geodésicas. Física real y costo de runtime controlado.
- **Ruta B — solver GRMHD/MHD dentro del navegador:** solo sería viable con WebGPU/WASM y mallas muy gruesas (2D axisimétrico o 3D 32³), con presupuesto de CPU/GPU alto; útil como modo "laboratorio vivo", no para realismo de producción. Dejar como expansión futura.
- **Ruta C — híbrida:** snapshots A + interpolación temporal entre snapshots (4D) y perturbaciones analíticas para flares/hotspots; opcionalmente un solver reducido para demostraciones en vivo.

## 3. Código externo sugerido (solo etapa offline, dev-only)
| Código | Ventajas | Uso propuesto |
|---|---|---|
| **HARM / HARM3D** (C++, CPU/MPI) | GRMHD conservativo estándar, Schwarzschild/Kerr, toro Fishbone–Moncrief, fácil de compilar y estudiar | **Primera opción** para generar un snapshot canónico de toro magnetizado |
| **Athena++ GRMHD** (C++, MPI) | Muy probado, mallas y EOS flexibles, buena documentación | Alternativa/referencia para validación y snapshots de mayor resolución |
| **BHAC** (C++, MPI) | GRMHD maduro, EOS variadas, extensiones radiativas | Opción si se necesita mayor física/radiación |
| **GR-Athena++ / IllinoisGRMHD** (Einstein Toolkit) | 3D Kerr realista, código comunitario EHT | Solo si se escala a Kerr/3D de alta fidelidad; sobredimensionado al inicio |
| **KORAL / HARM-RAD** | Transferencia radiativa acoplada | Fase posterior para emisión/sincrotrón más realista |

Recomendación inicial: **HARM3D o Athena++ GRMHD** compilado localmente; el código externo y sus binarios **no se empaquetan en el visor** (licencias, tamaño); solo se versionan scripts de generación, manifiesto de procedencia (commit/versión/licencia) y los datos compactos resultantes. Validar licencias antes de distribuir cualquier binario o dato derivado.

## 4. Física y configuración de la simulación
- **Métrica inicial:** Schwarzschild (`a*=0`) en unidades geométricas `M=1`, coherente con el renderer actual; después extensión Kerr/Boyer–Lindquist (`a*` como parámetro, mismo pipeline).
- **Ecuaciones:** GRMHD ideal conservativo: `∇_μ(ρ u^μ)=0`, `∇_μ T^{μν}=0`, `∇_μ *F^{μν}=0` (inducción); EOS gas ideal `p=(Γ−1)ρ ε` (Γ=5/3 o 13/9 radiación); sin términos radiativos en la evolución inicial (post-proceso).
- **Condición inicial:** toro de equilibrio **Fishbone–Moncrief** alrededor del BH (constante `l`, poltrópico `p=Kρ^Γ`), con campo magnético semilla toroidal/poloide libre de divergencia (bucles o campo vertical); alternativamente toro Polish doughnut + campo B; horizonte/ISCO como referencias.
- **Malla y resolución:** esférica/logarítmica en `r,θ,φ` o cartesiana anidada; objetivo inicial ~`96×64×64` o `64³` para el snapshot exportado, con resolución suficiente para MRI; dominio `r∈[~1.5M, ~40–60M]`, `θ∈[0,π]`, `φ∈[0,2π)`.
- **Tiempo:** correr hasta que el toro desarrolle turbulencia MRI (varias órbitas en el radio de máxima presión); guardar snapshots cada `Δt` (p. ej. 8–16 frames) para interpolación y variabilidad.
- **Variables de salida por snapshot:** `ρ` (reposo), `ε` o `T`, `v^i`/4-velocidad `u^μ`, `B^i`; opcionalmente `u_e`/temperatura electrónica si se acopla post-proceso radiativo.

## 5. Pipeline de datos (offline → offline bundle)
1. **Ejecutar** HARM3D/Athena++ en `tools/grmhd/` (no versionado en `dist/`); documentar compilación/comando/commit.
2. **Post-procesar** con Python (numpy/scipy; yt opcional): leer dump, convertir a rejilla uniforme esférica o cartesiana centrada en el BH, normalizar a `M=1`, calcular campos derivados de emisión (junto a `spectrum.js` para Planck por banda; §6 de Hito 16).
3. **Compactar:** cuantizar a RGBA8/RGBA16F o float16 por campo; evaluar presupuesto: un `64³` de 4 canales a 16 bits ≈ 2 MiB; con 2–4 volúmenes (ρ, T/ε, v, B) y 8–16 frames puede quedar en ~10–30 MiB → definir presupuesto duro y/o usar menor resolución efectiva en runtime (p. ej. 48³) y compresión.
4. **Empaquetar para `file://`:** archivo(s) JS con `Uint8Array`/base64 o `.bin` embebido en el bundle; **cero `fetch`/CDN** (regla A8). Un manifest describe rejilla, ejes, unidades, escala de cuantización y procedencia. Tests Node de ida y vuelta.
5. **Loader JS puro:** `loadGrmhdGrid(snapshot)` valida dimensiones/formato, decodifica a `Float32Array` y expone muestreo trilineal; determinista y testeable sin DOM.

## 6. Renderizado y física del transporte
- **Volumen 3D en WebGL2:** subir los campos a texturas 3D (`TEXTURE_3D`, `RGBA16F` o `RGBA8` + escala) y muestrear en el raymarcher a lo largo de la geodésica nula (mismo RK4 adaptativo); conservar captura/escape y todos los invariantes del oráculo.
- **Transferencia:** integrar `dI = j_ν·g⁴·...·ds` con absorción `α_ν` (formalismo invariante `I_ν/ν³`); para cada muestra obtener `ρ,T,u^μ,B^μ` del volumen; calcular `g = (k_μ u^μ)_obs/(k_μ u^μ)_em` con 4-velocidad del fluido y factor Doppler+gravitacional (reemplaza el `g` analítico del disco NT); emitir color con Planck por banda (reutilizar `src/spectrum.js` de Hito 16) y opcionalmente sincrotrón/power-law más adelante.
- **Oclusión y estructura:** la densidad GRMHD modula emisión y opacidad → grumos, carriles oscuros, embudos, plumas y auto-sombra reales; múltiples imágenes y anillo n=1 emergen de la geodésica.
- **Tiempo:** interpolar entre snapshots (o fase temporal precomputada) para flujo MRI/hotspots; opcionalmente flujo no estacionario con retardo de luz (D5) en una fase posterior.
- **Toggles de laboratorio:** GRMHD vs NT analítico, densidad/emisión/mapa de T, líneas de campo B opcionales, calidad/presupuesto de muestras; no romper el gate.
- **Rendimiento:** presupuestar muestras 3D por rayo (LOD/mipmaps, early-out por densidad, jitter); validar en gate 780×580 y 1920×1080; fallback al NT si no hay assets o el dispositivo no soporta 3D textures.

## 7. Validación y pruebas
- **Del código externo:** equilibrio Fishbone–Moncrief inicial (toro estacionario sin B), conservación de masa/energía/angular, `∇·B≈0` (constrained transport), convergencia con resolución; comparar con literatura/EHT para modelos de toro.
- **Del pipeline:** tests de loader/formato/cuantización (round-trip, NaN/Inf, fronteras, determinismo); comparar `g` y Planck contra `observables.js`/`spectrum.js` en casos límite.
- **Del renderer:** imagen de sombra intacta; en el límite de toro delgado/ópticamente grueso debe converger cualitativamente al disco NT; tests de shader/contrato; golden images o comparación con path tracer CPU (backlog D6).
- **Honestidad científica:** documentar en UI/docs qué es "GRMHD ideal offline (snapshot)" y qué no (sin radiación acoplada, sin electrones no térmicos, sin Kerr si `a*=0`, etc.); no presentar el disco analítico como GRMHD.

## 8. Hitos y tareas atómicas propuestas (Hito 18, tras Hito 17 — renumerado 2026-12-15: el 17 lo tomaron las nubes procedurales)
Respetar ≤3 `src/`, ≤1 test nuevo, ~250 líneas netas por tarea; subdividir antes de exceder.
- **T18.1 — Selección y receta externa reproducible (docs/tools):** elegir HARM3D/Athena++, documentar compilación/ejecución y licencia; script `tools/grmhd/run_torus.sh` + manifiesto; sin src de render.
- **T18.2 — Exportador y snapshot canónico:** `tools/grmhd/export_grid.py` (dump → rejilla compacta), generar toro magnetizado `torus0`, empaquetar asset JS + manifiesto; test Node de carga/decodificación.
- **T18.3 — Loader + textura 3D WebGL2:** `src/grmhd.js` puro (decodificación/muestreo trilineal) + integración de textura 3D; test de loader; sin cambiar aún la física del render.
- **T18.4 — Raymarching volumétrico GRMHD:** muestrear ρ/T/u en la geodésica del shader con toggle GRMHD/NT; integrar emisión/absorción básica; gate con métricas; subdividir si >3 src.
- **T18.5 — Transporte relativista completo:** `g` desde 4-velocidad del fluido + Planck por banda + `g⁴` + absorción/opacidad; validación contra límites NT; captura evidencia.
- **T18.6 — Tiempo y variabilidad:** interpolar 8–16 snapshots y flujo MRI; opcional hotspots; actualizar controles/UI.
- **T18.7 — Kerr opcional / B-field:** extender a `a*` (Boyer–Lindquist → rejilla del renderer) y overlay de líneas B si se aprueba; subdividir.
- **T18.8 — Cierre de docs/validación:** `docs/data-physics.js` + changelog + `EXPANSIONS.md` consumido; DOC_VERIFY/Brave/verify/gate verdes.

## 9. Riesgos y límites
- Tamaño del bundle/datos vs presupuesto offline; límites de texturas 3D en WebGL2 y costo de muestreo volumétrico.
- La emisión real depende de física no incluida en GRMHD ideal (electrones no térmicos, sincrotrón, radiación); se requerirá post-proceso y documentación clara.
- Conversión de coordenadas Kerr BL ↔ cartesianas y estabilidad numérica cerca del horizonte; empezar por Schwarzschild reduce riesgo.
- Que el código externo sea pesado/licenciado; mantenerlo fuera del runtime y no prometer "GRMHD en vivo".
- Sin pérdida de rigor: no usar GRMHD como excusa para relajar tests/oráculo/gate; el disco NT sigue siendo el caso de control.

## 10. Relación con el backlog
- Hito 16 (espectral) entrega `spectrum.js` que T18.5 reutiliza.
- T15.10 (nubes de gas procedurales) es un parche visual intermedio; GRMHD lo reemplaza cuando esté listo.
- Kerr GRMHD se apoya en el ítem 4 de §7 (Kerr parametrizado) si se decide `a*>0`.
