# Hito 19 — Variabilidad temporal del disco (2026-12-15)

Origen: cola `EXPANSIONS.md` §7 ítem 2 (**P1 — imagen/rigor**). Se elige como siguiente
hito de la cola por prioridad (P1) y por continuidad natural con el Hito 17 (campo de
nubes ya modula emisión/absorción). GRMHD permanece como Hito 18 (EXPANSIONS §8, al
final de la cola sin reordenar).

## Alcance (ítem 2)

- **Hotspots orbitantes:** manchas locales de emisión excesiva co-rotantes con Ω(r)
  (la cizalla acotada `diskAdvPhase` del Hito 17 ya da el marco), semilla PRNG fija (A3).
- **Retardo de tiempo de vuelo de la luz:** las características variables del disco se
  evalúan en tiempo retardado a lo largo del rayo (aproximación geométrica documentada).
- **Ensanchamiento Doppler:** ancho espectral local ∝ dispersión de velocidad (térmica +
  cizalla), implementado sobre la integral de Planck por banda del Hito 16.
- **Chorro/jet:** OMITIDO en este hito (el ítem lo condiciona a Kerr activo; Kerr es
  hito posterior — §7.4). Se documenta el límite.
- Evidencia visual tipo EHT/Gargantua (capturas de gate con variabilidad visible) y
  tests de conservación/periodicidad.

## Diseño objetivo (resumen operativo)

1. **Hotspots (T19.1):** campo `hotspotField(vec2 q, float time)` en `DISK_GLSL`: N
   manchas (N de config) generadas determinísticamente por `hash13` (radio, fase,
   amplitud, signo), cada una orbitando con la fase co-rotante `diskAdvPhase` y decaiendo
   gaussiana en el plano del disco; salida aditiva acotada que se suma a la emisión (no
   toca opacidad ⇒ sombra/cobertura del gate intactas). Mirror `hotspotFieldJS` +
   constantes `HOTSPOT_*` en `config.js`.
2. **Tiempo retardado (T19.2):** el loop volumétrico ya acumula longitud de trayectoria;
   se evalúa la fase de hotspot/variabilidad en `t_ret = uTime − s/c` (s = longitud
   acumulada del rayo hasta el sub-paso, aproximación euclidiana — se etiqueta como tal
   en docs; la geodésica curva ya está resuelta por el raymarch). Anclas: s=0 ⇒ t_ret=t;
   monotonicidad en s.
3. **Ensanchamiento Doppler (T19.3):** la integral de Planck por banda (T16.2/T16.3) se
   evalúa con anchura efectiva `σ_v` local (térmica √(kT/m) + contribución de cizalla);
   implementación: dispersión de los nodos Gauss-3 o convolución de banda barata — se
   decide en la tarea midiendo coste en gate (SwiftShader). Anclas: σ=0 reproduce T16.3
   bit a bit; monotonicidad en σ.
4. **Cierre docs (T19.4):** delegate a `@general` (solo `docs/`), patrón T16.4/T17.6.

## Tareas atómicas (presupuesto: ≤3 `src/`, ≤1 test nuevo, ~250 netas)

- [x] **T19.1 — Hotspots orbitantes (campo + mirror + tests; sin acople de render).** *(Cerrada 2026-12-15: `hotspotField` 5 manchas co-rotantes vía `diskAdvPhase`, recorte a AMP; mirror `hotspotFieldJS`; test bloque 11; verify+gate verdes.)*
  `src/shaders.js`: `hotspotField` + `hotspotFieldJS`; `src/config.js`: `HOTSPOT_N`,
  `HOTSPOT_AMP`, `HOTSPOT_SIGMA`, semilla. Test bloque nuevo: pins GLSL, determinismo
  (doble evaluación idéntica), periodicidad en 2π/Ω por mancha, acotación |field| ≤
  AMP, fronteras (fuera del anillo ⇒ 0). **CA:** verify verde; commit `T19.1`.

- [x] **T19.2 — Retardo de tiempo de vuelo.** `src/main.js`: `t_ret = uTime − s·(1/c)`
  con s acumulado en el loop; la variabilidad (hotspots) se consume en `t_ret`.
  `src/config.js`: nada nuevo (c=1 ya está en el sistema de unidades — verificar).
  Tests: anclas s=0/t_ret=t, monotonía; pin del loop por lectura de fuente.
  **CA:** verify+gates verdes (sombra bit-idéntica — la emisión no toca alpha), disco en
  [0.30,0.85] + contraste ≥0.40; commit `T19.2`. *(Cerrada 2026-12-15: `sPrev` +=
  longitud RK4 por paso; `tRet = uTime − (sPrev + frac·segLen)`; `hs` aditivo en
  `diskEmit`; gates sombra bit-idéntica, disco 0.5383/0.5154, contraste ≥ piso.)*

- [x] **T19.3 — Ensanchamiento Doppler.** `src/shaders.js` (+`config.js` si hay
  constante): anchura espectral local en la integral de Planck; decidir mecanismo por
  coste de gate. Tests: σ=0 ⇒ T16.3 exacto; monotonicidad en σ; fronteras T→0.
  **CA:** verify+gates verdes; commit `T19.3`. Riesgo: coste SwiftShader (3× planckBand
  ya caro) — si excede budget, subdividir (solo ancha térmica, sin cizalla).
  *(Cerrada 2026-12-15: mecanismo = mezcla 2 puntos en ln T sobre `g·tempQ` (peso ½,
  varianza σ², σ=0 bit-idéntico); `DOPPLER_SIGMA=0.06`; coste 2× planckBand medido
  dentro de budget; mirror `dopplerMixJS` + anclas completas.)*

- [x] **T19.4 — Cierre visual + docs.** Capturas finales (variabilidad visible en el
  tiempo: probes con uTime distintos), docs delegadas a `@general`, marcadores.
  **CA:** DOC_VERIFY 0 duplicados/refs; commit `T19.4`. *(Cerrada 2026-12-15: capturas
  probe=30/150 distintas con sombra bit-idéntica; docs 5 items nuevos + 13 actualizados
  + `chg-hito19` — 88/21; DOC_VERIFY + consola `file://` verdes.)*

## Contratos (no negociables)

- Sombra/máscara bit-idéntica en todos los gates (alpha solo depende de `captured`).
- Geodésica, `g⁴`, NT, T16.x y Hito 17 intactos; tests/oráculo nunca se relajan.
- Métricas de gate aditivas (nada de sustituir checks existentes).
- A3: toda aleatoriedad de hotspots por `hash13`/PRNG con semilla inyectada; doble
  replay idéntico.
