# EXPANSIONS.md — Características fuera del alcance del proyecto ALONE

> Registro de todo lo que quedó **deliberadamente fuera** del alcance de la simulación
> (Hitos 0–8 + Hitos 10–15), clasificado por tipo. Nada de esto es un bug (salvo donde se
> indique): son expansiones defendibles para una versión futura. Lo que SÍ está planificado
> pero pendiente vive en `PLAN.md` — Hito 15 CERRADO (2026-12-15, T15.1–T15.7 + T15.8/T15.9);
> sin tareas abiertas (T15.9b, fix de motas cuadradas, cerrada 2026-12-15). Dirección del
> hito siguiente elegida por el usuario (2026-12-15): **radiación espectral/polarización**.
>
> Estado del repo al escribir esto: `./verify.sh` verde (24 suites + oráculo 12 casos/212
> semillas), `tools/browser-check.sh` exit 0 en 780×580 y 1920×1080 (métricas bit-idénticas
> desde T15.1: sombra frac=0.0401/0.0347, borde [324,455]/[819,1100] ≈ analítico ±3 px,
> disco=0.5500/0.5228, `data-glsl-log=""`).

## 1. Formalidad física (acercarse más a la realidad)

- **Kerr aproximado (era T7.1, OMITIDO por decisión del usuario):** arrastre de marcos como
  términos adicionales en la geodésica (precesión nodal + lensado asimétrico), `spin` uniform
  y anclas analíticas (frecuencias orbitales Kerr en el horizonte). Subdivisión propuesta:
  7.1a términos + ancla spin=0 ≡ Schwarzschild; 7.1b spin>0 + shader. Documentar el límite de
  validez (aproximación, no solución exacta de Kerr).
- **Ergosphere y proceso Penrose:** solo con Kerr; extracción de energía de agujeros negros
  rotantes.
- **Elementos osculantes newtonianos (a, e) y precesión de pericentro Δφ ≈ 6πM/(a(1−e²)):**
  aproximaciones de campo débil/newtonianas sobre geodésicas Schwarzschild. Diferidas de T12.3
  (2026-12-14) por el criterio de rigor del usuario ("simulación rigurosa, científica"): T12.3
  muestra SOLO cantidades exactas (Ẽ, L, v_esc local, L_circ, Ẽ_circ). Si se añaden, cada una
  debe etiquetarse en pantalla como aproximación de 1er orden con su radio de validez.
- **Chorros relativistas (jets Blandford–Znaje):** conos polares de plasma a lo largo del eje
  de rotación; estéticos y físicos, requieren Kerr o al menos eje preferente.
- **Disrupción de mareas estelar (TDE):** una estrella que pasa a ~1 r_t se rompe en un
  chorro; la mecánica de marea ya existe (`tidalMagnitude ~ 2M/r³`, daño opt-in en `ship.js`)
  — faltaría el objeto "estrella" como partícula de prueba con su propia destrucción.
- **Viscosidad del disco / arrastre Poynting–Robertson:** evolución temporal del disco de
  acreción (acreción real, no estático); hoy `diskEmit` es emisión estacionaria con perfil
  Novikov-Thorne T⁴ ∝ r⁻³(1−√(rIn/r)) + factor g (T14.4) — la advección visual de T11.3 es
  cinemática, no evolución de acreción.
- **Hotspots turbulentos del disco:** manchas de emisión variable que orbitan (imágenes tipo
  EHT de M87*); T11.3 añadió turbulencia fbm co-rotante con advección kepleriana, pero las
  manchas nombradas/orbitantes siguen pendientes.
- **Ondas gravitacionales de binaries (chirp):** inspiral de dos compactos con retroceso de
  la métrica; fuera de toda aproximación de una métrica estática.
- **Redshift de Shapiro en telemetría:** retardo de trayecto ya implícito en la geodésica;
  formalizarlo como observable más (`observables.js`).
- **Modo estrella de neutrones:** sin horizonte; superficie con redshift ~0.3 y esferas de
  fotones distintas; cambia la máscara de sombra.
- **Radiación de Hawking / evaporación:** puramente formal (escala 10^67 años para M solar);
  curiosidad didáctica, no visual.
- **Múltiples agujeros negros / binaries:** no hay solución exacta; requeriría métrica
  numérica (relatividad numérica) — fuera de alcance de un raymarcher de una métrica.
- **Fondo cosmológico en expansión:** redshift del campo estelar con la distancia; hoy el
  skybox es estático.
- **Masas variables (M ≠ 1):** el contrato M=1 es inamovible (B6/T6.3a); soportar otra masa
  exige re-derivar constantes de display + anclas AGENTS.md + re-ejecutar oráculo (documentado
  en `config.js`). Expansión: selector de masa con re-derivación automática y gate por masa.

## 2. Shaders / estética (hacerlo más vistoso)

- **Bloom / tone mapping HDR — IMPLEMENTADO (T14.8, 2026-12-15):** cadena de FBOs RGBA16F
  (gl.js `createFramebuffer`, fallback RGBA8 con `data-hdr`) → bright pass (umbral 0.75 +
  rodilla) → blur gaussiano separable 9 taps (σ=2.2, media resolución) → compose ACES
  (Narkowicz) + exposición 2.0. La alpha de la escena es la máscara de sombra: el compose
  suprime el bloom dentro de la sombra ⇒ gates 780×580 y 1080p exit 0 SIN recalibración
  (borde bit-idéntico). Pendiente opcional: bloom de calidad variable por dispositivo.
- **Aberración cromática + viñeta + grano de película:** post-proceso barato en el mismo
  fragment shader (offsets por canal radiales); look cinematográfico.
- **Estrellas con temperatura de color:** hoy tinte frío/cálido por hash13 + scintillation
  ∝ uTime (T11.4); falta muestrear color de cuerpo negro dependiente de masa/evolución.
- **Nebulosa fractal:** hoy `nebula()` es ruido hash; fbm/curl-noise daría filamentos.
- **Anillos de fotones de orden superior (n=2, n=3):** ecos del anillo principal en
  `b_crit·(1 − c·e^{−πn})`. Desde T14.3 el n=1 EMERGE de la geodésica real (sin fuente
  sintética); los órdenes superiores seguirían requiriendo más windings por rayo (budget
  uSteps) o una fuente semi-analítica justificada.
- **Lensing de la propia nave:** la nave debería deformarse/redshift-earse según su posición;
  hoy solo existe el marcador DOM proyectado (T12.2b), sin lensing en el shader.
- **Lens flare / glare del disco:** T11.3 añadió shift de color del doppler (lado aproximante
  más frío/blanco); falta el lens flare/glare volumétrico del anillo.
- **Anillos de Einstein de fuentes de fondo:** fuentes puntuales detrás del BH que se
  estiran en arcos; hoy el fondo es campo estadístico, no fuentes nombradas.
- **Glow volumétrico del anillo:** ensanchar visualmente el anillo con occlusions suaves sin
  mover el borde de captura (contrato del gate).

## 3. Cámara / controles / UI

- **Cámara libre:** YA EXISTE (tecla C, `camera.js` modo 'free' + WASD traslación + ratón).
  Expansiones: cámara orbital alrededor de la nave, camera cinematográfica automática
  (seguidora con amortiguación ya existe en chase), slider de FOV/zoom.
- **Controles de timeline:** NO existen más allá de pausa (P). Expansiones: time-warp
  (×0.1–×10 sobre el acumulador de timestep fijo, manteniendo dt fijo de sim — solo escala
  ticks por frame), slow-motion, y **replay/scrubbing** de la trayectoria grabada (depende de
  T7.3 below).
- **T7.2 modo fotografía (OMITIDO por decisión del usuario):** F12 congela y exporta el frame
  como PNG (`canvas.toBlob` + download) con metadatos de telemetría en el nombre. El mecanismo
  `&shot=1` ya existe (`data-shot` con data-URL PNG) — falta el cableado de tecla + filename.
- **T7.3 grabación de telemetría (OMITIDO):** registrar `r(t), v(t), z(t)` en array semillado
  (A3: PRNG/semilla inyectada) y exportar CSV; gráfico simple en HUD. Base para el replay.
- **Controles táctiles / gamepad:** hoy solo teclado+ratón; mobile y gamepad ampliarían el
  público (Capacitor-friendly: input.js es capa pura, fácil de mapear).
- **Accesibilidad:** modo daltónico (paletas del disco/estrellas), subtítulos de cues de audio
  (el beep de marea ya tiene umbral `AUDIO_WARN_TIDAL`), tamaño de fuente del HUD.
- **Tutorial / guía de controles in-game:** hoy solo el texto de boot del HUD
  (`hud.js:144`); overlay dismissible con diagrama de teclas.
- **i18n:** textos 100% en español hoy; extraer a diccionario para EN/other.

## 4. Jugabilidad / contenido

- **Objetivos y desafíos:** "alcanza el ISCO y vuelve", "sobrevive X s a marea > umbral",
  "slingshot hasta escape"; hoy vuelo libre con presets.
- **Gestión de combustible visible:** `FUEL_MAX_KG`/`FUEL_BURN_RATE` existen en `config.js`;
  si el HUD no muestra barra de combustible, exponerla (decisión de diseño pendiente).
- **Customización de nave:** masa/empuje ajustables (hoy `THRUST_MAX` fijo); cambia la
  balística y las anclas de tests.
- **Varias naves / tráfico AI:** varias sondas semilladas con PRNG; el oráculo ya soporta
  listas (invariante "sin entidades muertas residuales" lo exige por construcción).
- **Acoplamiento / salvamento:** puntos de interés (estaciones, resto de TDE) como objetivos.
- **Mutar la métrica en vivo:** slider de M o de spin (ver §1) como modo "laboratorio".

## 5. Ingeniería / render

- **WebGL2 + compute/transform feedback:** el contexto WebGL2 ya existe (T13.1, Hito 13) y
  lo consume el post-proceso HDR multi-pase (T14.8); falta storage buffers / transform
  feedback para raymarching con buffers de estado y más steps a 4K.
- **Renderer offline de referencia:** path tracer CPU/GPU que genere imágenes analíticas de
  referencia (comparación con el raymarcher en tests visuales).
- **WASM para la física:** la capa pura (`gravity/ship/integrator`) migrable a WASM para
  10^6 ticks/s; hoy 341 k ticks/s medidos (`tests/bench.mjs`) — holgado, solo si se requiere.
- **PWA / instalación offline:** manifest + service worker para `file://`→hosted; el proyecto
  es 100% offline hoy, un manifest lo haría instalable.
- **Presupuesto de render por dispositivo:** hoy DPR cap 2 + steps fijos 384; adaptativo por
  FPS medido (el gate 1080p ya existe como referencia de costo).

## 6. Auditoría post-Hito 14 (2026-12-15) — fidelidad a `Example.webp` y rigor

Auditoría completa ítem por ítem: `docs/plans/2026-12-15-mejoras-referencia-rigor.md`.
Lo que Hito 14 dejó cubierto: composición (T14.6), HDR/ACES/bloom (T14.8), cielo lensado
(T14.5), disco NT + g⁴ + Planck (T14.4), RK4 adaptativo (T14.2), anillo n=1 emergente
(T14.3) y nave relativista 4-aceleración/tiempo propio (T14.7).

**Faltantes priorizados (propuesta Hito 15):**
- **Fondo negro real:** quitar el lift azul `vec3(0.02,0.024,0.06)`, apagar la nebulosa por
  defecto y eliminar el parallax falso de `starLayerPar`; estrellas escasas y todo el cielo
  por la dirección lensada final.
- **Disco volumétrico 3D:** reemplazar el cruce del plano `z=0` por un volumen con grosor
  `H(r)`, emisión/absorción, auto-oclusión y turbulencia 3D; eliminar `diskSeen += 0.6`;
  bordes suaves, múltiples imágenes y sin banda pintada.
- **Factor de escala visible:** presets de masa en M☉ (10, Sgr A*, M87*), `r_s`/km y tiempo
  propios, barra de escala y tamaño angular; el contrato interno `M=1` se mantiene y se
  escala en display/tests.
- **Estrellas realistas:** magnitudes/temperaturas de color, densidad escasa, sin parpadeo
  arbitrario; HDR coherente.
- **Antialiasing/calidad:** jitter/supersampling determinista y presets de calidad.
- **Laboratorio:** overlays de `r_s`/3M/6M/disco/sombra, toggles lensado/no lensado y
  Newtoniano/GR, mapa de g/T y medición/export.

**Consumido (cierre Hito 15, 2026-12-15):** todos los ítems de la propuesta quedaron
implementados — fondo negro real (T15.1), disco volumétrico 3D con transferencia radiativa
(T15.2a–c), factor de escala/unidades de display (T15.3), estrellas realistas (T15.4),
antialiasing/calidad (T15.5a dither IGN + T15.5b SSAA 2×2 opt-in) y laboratorio: overlays
geométricos (T15.6a), toggles lensado/rectilíneo y GR/newtoniano (T15.6b), hooks de sonda +
ayuda (T15.6c1), medición g/T al puntero (T15.6c2, aproximación sin lensar etiquetada) y
export JSON + captura (T15.6c3). Detalle por tarea en `PLAN.md` (Hito 15) y
`docs/changelog.js` (`chg-hito15`).

Plan atómico con criterios de aceptación: `docs/plans/2026-12-15-hito15-propuesta.md`.
Fuera de Hito 15: Kerr, radiación espectral completa/polarización, path tracer de
referencia, variabilidad temporal/hotspots y anillos n≥2. **Actualización (2026-12-15):**
el usuario eligió **radiación espectral/polarización** como dirección del hito siguiente
(§7.3); el resto de "fuera" sigue en cola.

---

## 7. Cola pendiente priorizada (2026-12-15, post-Hito 15)

> **Referencia visual vigente (2026-12-15, usuario): `Example.jpg`** (sustituye a
> `Example.webp`): Kerr en 3 paneles — disco fino casi de canto, anillo de fotones, arcos
> lensados, asimetría Doppler. Los ítems de imagen/rigor de esta cola se comparan contra
> ella; el alcance del proyecto está alineado a Kerr.
>
> Hito 15 (T15.1–T15.6, T15.8, T15.9) ya cubrió fondo negro/lensado, disco volumétrico 3D,
> escala/unidades, estrellas, antialiasing, controles y laboratorio. **T15.9b (fix de motas
> cuadradas) cerrada 2026-12-15**; la cola queda para el hito nuevo — el usuario eligió
> **radiación espectral/polarización** (ítem 3):

1. **[CERRADO 2026-12-15] T15.9b: arreglar partículas cuadradas del disco.** Resuelto con
   kernel 2D en el marco co-rotante `q` de soporte compacto (`smoothstep(r_p,0,dist)`,
   `r_p<0.5`) + vecindario 3×3 + offset aleatorio por celda; `PARTICLE_RADIUS=0.42` reemplaza
   a `PARTICLE_SIGMA`, `PARTICLE_AMP=0.8`. Capturas sin cuadrados (disco 3D suave con motas
   redondeadas). Ver `PLAN.md` T15.9b y `docs/plans/2026-12-15-fix-particulas-disco.md`.
2. **[FORMALIZADO 2026-12-15 — Hito 19, T19.1–T19.4; plan
`docs/plans/2026-12-15-hito19-variabilidad.md`] [P1 — imagen/rigor] Variabilidad temporal del disco:** hotspots orbitantes
   (manchas locales co-rotantes con `Ω(r)`), flares con retardo de tiempo de vuelo de la luz
   y ensanchamiento Doppler; opcional chorro/jet tenue si se activa Kerr. Evidencia visual
   tipo EHT/Gargantua y tests de conservación/periodicidad. *(Jet OMITIDO en Hito 19:
   condicionado a Kerr activo, hito posterior §7.4; retardo en aproximación geométrica
   euclidiana etiquetada en docs.)*
3. **[ESPECTRAL CONSUMIDO 2026-12-15 — polarización/path tracer siguen en cola] Radiación
   espectral y referencia CPU** *(elegido por el usuario 2026-12-15 como dirección del hito
   siguiente; **alcance confirmado 2026-12-15: ESPECTRAL primero**, formalizado en `PLAN.md`
   Hito 16 T16.1–T16.4)*: integral de Planck por banda visible en lugar de `planckRGB`
   aproximado (T16.2: Simpson N=32 horneado en GLSL, anclado a la referencia `src/spectrum.js`
   de T16.1) + multi-temperatura por elemento resuelto (T16.3: Gauss–Legendre 3 clippeado al
   anillo, ponderado T⁴); cierre de docs T16.4. **Quedan para hito posterior:** polarización/
   sincrotrón y path tracer CPU offline que genere imágenes/golden tests de sombra, disco y
   anillo para comparar con el raymarcher (D2/D6 de la auditoría).
4. **[CERRADO 2026-12-16 — Hito 20 completo (T20.0–T20.5); plan
`docs/plans/2026-12-15-hito20-kerr.md`] [P1 — física] Kerr parametrizado:** `a*` como parámetro (0 = Schwarzschild exacto),
   arrastre de marcos, ergosfera, sombra asimétrica, ISCO y esfera de fotones dependientes
   de spin, disco asimétrico; anclas analíticas y etiquetar aproximaciones (D1).
   *(Geodésica ecuatorial exacta en BL —Carter Q=0—; fuera del plano, aproximación
   etiquetada (D1: banda ecuatorial oscura sin arcos lensados → T21.1/T21.2); spin por
   hook `&spin=NNN`; a=0 bit-idéntico en todos los gates; Run 5 con asimetría acotada
   ratio L/R 3.58/3.54 ≈ λ_crit±; `uDiskIn=DISK_INNER_R` fijo — borde ISCO aplazado al
   hito de física del disco. Jet sigue fuera de alcance.)*
5. **[P2 — rigor/tiempo] Tiempo de vuelo y simultaneidad:** retardo de luz del disco,
   distinción coordenado/propio/observador, frentes de luz o líneas de simultaneidad
   visualizables para clase (D5).
6. **[P2 — imagen] Anillos de fotones n≥2, lensing de la nave y glare volumétrico:**
   imágenes superiores con error acotado, deformación/redshift de la nave en shader, glow del
   disco/anillo sin mover el borde de captura (E4).
7. **[P2 — validación] Convergencia y controles de error:** test de halving del paso
   adaptativo, conservación de `E`/`L` por rayo, frontera cerca de `r=3M` y comparación
   numérica contra solución analítica/de referencia (D3).
8. **[P3 — fondo] Catálogo estelar real offline:** sustituir/complementar la población
   procedural por catálogo Hipparcos/Gaia brillante embebido (magnitudes, tipos espectrales,
   extinción), con banda de Vía Láctea opcional lensada (B1).
9. **[P3 — percepción] Calidad adaptativa y bloom por dispositivo:** presupuesto de pasos
   adaptativo por FPS/VRAM, superseampling selectivo en bordes, bloom HDR opcional; validar
   costo en gate 780×580 y 1080p (E3/§5).
10. **[CERRADO 2026-12-15 — Hito 17 completo (T17.1–T17.6); plan
`docs/plans/2026-12-15-hito17-nubes.md`] [P1 — imagen] Nubes de gas arremolinadas
nítidas (el disco se ve borroso):**
    diagnóstico en `src/shaders.js` `diskEmit` + `src/config.js` + `src/main.js`:
    (a) `turb` sólo modula **brillo** con ruido suave de baja frecuencia (`swirl3` a 0.35,
    `fine` a 1.6) sin umbrales/contraste de nube; (b) la absorción `w=κ·dens·ds` usa solo la
    densidad gaussiana del slab, no una densidad turbulenta, así que no hay oclusión,
    sombras ni huecos de gas; (c) `ang = 6·r^-1.5·time` enrolla la textura con cizalla
    kepleriana hasta volverla estrías radiales (aliasing con `DISK_VOL_SAMPLES=6` y
    `dt` adaptativo grande); (d) `HDR_BLOOM_STRENGTH=0.55` + `HDR_EXPOSURE=2.0` + ACES
    saturan el disco interno y difuminan el detalle.
    Propuesta: campo de densidad 3D multi-octava con domain-warp/ridged fbm y `smoothstep`
    (grumos/voids/filamentos), usar `rho` tanto en emisión como en `κ·rho·ds` para
    auto-oclusión y lanes oscuros; limitar/renormalizar la fase de cizalla para evitar
    winding excesivo; subir muestreo volumétrico adaptativo; bajar bloom/exposición o
    umbral de bloom para que solo brillen los picos; conservar motas T15.9b. **CA:**
    verify+gate verdes, captura con nubes/filamentos reconocibles y contraste, sin banding;
    ~2–3 `src/` + tests de shader; commit `T16.x` o `T15.10`.
    **Cierre 2026-12-15:** ejecutado como Hito 17 (T17.1–T17.6). Campo `cloudDensity`
    (domain-warp + ridged fbm + smoothstep calibrado), acople emisión/absorción
    `cloudOpacity` (lanes de auto-oclusión), fase acotada `diskAdvPhase`, jitter
    estratificado, bloom por picos (umbral 0.9/strength 0.4) y métrica de gate
    `data-disk-contrast` (baseline 0.5765 ≥ piso 0.40). Motas T15.9b conservadas;
    gates con sombra bit-idéntica. Detalle: `PLAN.md` Hito 17, `progress.md` y docs.

## 8. Plan de implementación GRMHD (propuesta, 2026-12-15)

Plan detallado: `docs/plans/2026-12-15-plan-grmhd.md`. Resumen para la cola (al final, sin reordenar lo anterior):

- **Ruta recomendada:** GRMHD **offline precomputado** con código externo (HARM3D o Athena++ GRMHD como primera opción; BHAC/BHAC-rad o IllinoisGRMHD si se escala a Kerr/3D) → exportar snapshots 3D compactos (ρ, T/ε, 4-velocidad, B) → empaquetar como asset JS `file://` (cero fetch/CDN) → muestrear textura 3D en el raymarching WebGL2 a lo largo de la geodésica. Código externo solo dev/offline, documentando versión/licencia.
- **Física:** GRMHD ideal conservativo en Schwarzschild (`M=1`, `a*=0`) inicialmente; toro Fishbone–Moncrief magnetizado, EOS `p=(Γ−1)ρε`, `∇·B≈0`; extensión Kerr posterior. Emisión/absorción post-procesada (Planck por banda con `spectrum.js` de Hito 16 + `g` desde 4-velocidad del fluido, `g⁴`, opacidad κ; sincrotrón/polarización como fase posterior).
- **Runtime:** toggle GRMHD ↔ disco NT analítico; integración volumétrica con densidad GRMHD para auto-oclusión, grumos, embudos y plumas reales; múltiples imágenes/anillo n=1 de la geodésica; interpolación temporal de 8–16 snapshots; presupuesto de textura/muestreo y fallback al NT.
- **Validación:** equilibrio de toro, conservación masa/energía/`∇·B`, convergencia, límite NT en toro ópticamente grueso, sombra intacta, tests de loader/gate; documentar límites (sin radiación acoplada/electrones no térmicos; no es GRMHD en vivo).
- **Hito 18 propuesto (T18.1–T18.8, renumerado 2026-12-15 — el Hito 17 lo tomaron las nubes procedurales):** receta externa → exportador/snapshot canónico → loader/textura 3D → raymarch volumétrico → transporte relativista → tiempo/variabilidad → Kerr/B-lines opcional → cierre docs. Cada tarea bajo presupuesto anti-compaction; reutiliza `spectrum.js` del Hito 16 y la infraestructura de nubes del Hito 17.

## 9. Brecha hacia Gargantua — comportamiento del disco de acreción (propuesta 2026-12-16)

Plan detallado: `docs/plans/2026-12-16-plan-gargantua-disco.md`. Referencia vigente: `Example.jpg` (3 paneles Kerr). Lo que más falta para parecerse a Gargantua, sobre todo en el disco:

- **Disco mucho más fino y filamentario, no niebla algodonosa:** reducir `H/r` (~0.02–0.04), capa fina + atmósfera tenue, textura anisotrópica log-polar con anillos concéntricos y filamentos; quitar grandes voids/auto-oclusión que producen la banda negra del arco superior; grumos solo como detalle.
- **Perfil y emisión del disco en Kerr:** `Ω_Kerr = √M/(r^{3/2}+a√M)`, ISCO de Bardeen, flujo NT/Page–Thorne dependiente de `a*`, factor `g` relativista de Kerr con límite `a=0` idéntico al actual; hoy el disco aún conserva parte de la física Schwarzschild.
- **Geodésica Kerr 3D real:** extender la rama ecuatorial T20.4a al movimiento polar completo `(r,θ,φ)` con constantes de Carter; imprescindible para sombra asimétrica y encuadres fuera del plano ecuatorial.
- **Flujo arremolinado visible:** cizalla kepleriana de Kerr con streaming coherente de filamentos/ondas espirales (fase acotada o reinyección), manteniendo hotspots, retardo de luz y ensanchamiento Doppler de T19.
- **Anillo de fotones y arcos n≥2:** más pasos/precisión cerca de `b_crit`; integrar imágenes superiores n=2/n=3 finas y brillantes sin fuentes sintéticas.
- **Color/tono y presets:** preset **Gargantua** (cálido blanco-dorado/ámbar, beaming moderado, sin bandas negras, casi de canto con disco fino y arcos) separado de **Físico** (g⁴ completo, asimetría azul/naranja como paneles b/c) y **Kerr a*≈0.999**; calibrar ACES/exposición/bloom y comparar con los paneles de `Example.jpg`.
- **Evidencia/gate:** capturas y métricas de contraste, radios de arcos y asimetría para los presets; docs/changelog.

Prioridad visual: T21.3 (disco fino sin nubes/banda negra) + T21.4 (flujo visible) + T21.1 (Kerr físico); rigor: T21.2 (Kerr 3D) + T21.5 (n≥2). GRMHD (Hito 18, §8) puede aportar turbulencia real como capa opcional, pero no sustituye al disco fino suave de Gargantua. Tareas T21.1–T21.7 detalladas en el plan.

**Aclaración de prioridad (usuario, 2026-12-16):** el objetivo es **veracidad física**, no replicar las concesiones cinematográficas de Gargantua (la película atenuó beaming Doppler, entre otras). `Example.jpg` es solo guía visual; el modo por defecto debe ser científicamente correcto: Kerr 3D exacto, disco NT/Page–Thorne en Kerr, `g` de Kerr con `g⁴` real, transferencia radiativa y Planck por banda, sin paletas/tintes arbitrarios; el preset “Gargantua cinematográfico” es opcional y etiquetado como artístico. Lo procedural (nubes/motas/paleta) no debe venderse como física. La lista siguiente se prioriza por corrección física: T21.1/T21.2/T21.5 → GRMHD Hito 18 → refinamientos visuales (T21.3/T21.4/T21.6).

## 10. Selector Schwarzschild/Kerr, panel de control y fix de cámara libre (pedido usuario, 2026-12-16)

Plan atómico: `docs/plans/2026-12-16-plan-panel-selector-camara.md`.

- **Bug cámara libre (P0):** `main.js` comparte el mismo `frame` de `buildFrame(input)` entre `toShipCommands(frame)` (nave) y `updateCamera(cam, frame, ...)` (cámara), y aplica `basisToShipOrient(cam.basis)` a la nave aun en modo `free`. Por eso WASD/ratón en cámara libre también empujan/giran la nave, la llevan a `PHASE_CAPTURED` (“cayó dentro del horizonte”) y congelan la simulación. **Fix:** enrutar input exclusivamente por `cam.mode`; en `free` la nave no recibe comandos/orientación ni se integra/captura (sale de la ecuación, marcador oculto), en `ship` solo responde la nave y la cámara hace chase/aim; limpiar teclas/flancos al cambiar de modo; test de regresión. *(CERRADO 2026-12-16 — T22.1 `b5132b1`: enrutamiento exclusivo por `cam.mode`, start step en free evita deadlock del toggle, `data-cam` publicado; verify + gates bit-idénticos. Efecto colateral del default `free` detectado por usuario: disco estático al arrancar ⇒ **Bug U1 resuelto en T22.1b `3cbcf8e`** — reloj visual `visualTime` separado del estado de la nave; ver entrada U1 abajo.)*
- **Selector Schwarzschild ↔ Kerr en vivo:** estado `bhModel`/`spin` conectado al loop (`uSpin`, `horizonR`, ISCO) sin recargar; presets `a*=0` (Schwarzschild exacto por rama), `0.5`, `0.9`, `0.998`, `0.999` + slider; compatibilidad con `&spin` y default `a*=0` bit-idéntico al gate. Coordinar con T21.2 (Kerr 3D) para no mostrar aproximaciones fuera del plano ecuatorial; etiquetar el estado. *(CERRADO 2026-12-16 — T22.6a `64775b4` (modelo puro `buildParamsPanel`/`applyParam`/`SPIN_PRESETS` en panel.js; invariante cruzado sch⇒spin 0, spin>0⇒kerr) + T22.6b `67e84a5` (cableado en vivo: slider+presets a*, `data-spin`/`data-bh-model` sin recarga, persistencia `alone.settings.v1`, prioridad hooks URL > persistencia > default; default a*=0 bit-idéntico; `&spin=NNN` intacto). Coordinación T21.2: overlays 3D Kerr spin-aware (ISCO/fotones) quedan para T21.2 — el shader Kerr sigue siendo ecuatorial-exacto y así se etiqueta.)*
- **Panel de control offline:** pestañas **Controles** (keybindings editables con captura de tecla, conflictos, reset, persistencia `localStorage`, secciones vuelo/cámara libre/UI/presets), **Instrucciones** (misión, modos de cámara, toggles, leyenda y tabla dinámica de controles), **Parámetros** (Schwarzschild/Kerr+spin, masa de display M☉, calidad SSAA, toggles iniciales); abrir/cerrar con tecla configurable/`Esc`, libera pointer lock, pausa/guarda input y focus trap; CSS/DOM offline sin librerías; panel cerrado = gates bit-idénticos. *(CERRADO 2026-12-16 — T22.4a `f494fca` (módulo puro panel.js: tabla de controles derivada del keymap activo + instrucciones ES), T22.4b `572eef7` (shell DOM `createPanel`: 3 pestañas, F1/Esc, `data-panel`, pointer lock liberado, sim congelada con panel abierto, focus básico `root.focus()`), T22.5 `fb3f08c` (editor: `remapBinding` puro + captura de tecla con Esc-cancela/conflictos/reset, `alone.keymap.v1`), T22.6b `67e84a5` (Parámetros interactivo: modelo/spin/masa/calidad en vivo + hook `&panel=1`). Desviación acotada: los **toggles iniciales** lentes/gravedad/overlays no se duplican como controles del panel (quedan como teclas F/L/O con atributos `data-lens`/`data-grav`/`data-overlay`; el plan los marcaba "si aplica") — refinamiento opcional futuro.)*
- **Tareas T22.1–T22.7:** fix cámara libre → módulo puro keymap/settings → integración keybindings → shell panel+instrucciones → editor keybindings → selector BH+parámetros → cierre docs/gates. Prioridad: T22.1 primero (bug funcional), luego T22.2–T22.6. Cada tarea bajo presupuesto anti-compaction. *(CONSUMIDO 2026-12-16: T22.1 `b5132b1` · T22.1b `3cbcf8e` (U1) · T22.2a `7ae21b1` · T22.2b `a9f26fd` · T22.3 `fce33e8` · T22.4a `f494fca` · T22.4b `572eef7` · T22.5 `fb3f08c` · T22.6a `64775b4` · T22.6b `67e84a5` · T22.7 cierre docs/gates (este commit). Cleanup aparte `68347b6` (MASS_PRESETS canónico en units.js). Subdivisión T22.6 en a/b `42d5162` (presupuesto). Todos los gates bit-idénticos en cada commit.)*

### Bug U1 (reportado por usuario 2026-12-16): el disco no gira al abrir la simulación

- **Síntoma:** el usuario abre la app (reinicio de PC) y el disco parece estático; la cámara libre sí responde.
- **Causa raíz (T22.1 + default `free`):** `createCamera()` inicia en modo `free` (`main.js:664`) y el loop T22.1 (`main.js` ~868-894) ejecuta `stepSim` solo si `cam.mode !== 'free'`; en `free` no avanza `sim.state.simTime`. Pero la advección del disco/olas/hotspots usa `time: sim.state.simTime` en `renderFrame` (`main.js:503`) → `uTime` queda clavado en 0 y el disco se congela (aunque la nave esté correctamente excluida).
- **Fix propuesto (T22.1b, P0, 1–2 src):** separar el **reloj visual del disco** del estado de la nave: en modo `free`, acumular `diskTime` con los `ticks` del acumulador (o un campo de tiempo de render independiente) y pasarlo a `renderFrame`/`uTime`, sin integrar ni capturar la nave; en `ship`, seguir usando/avanzar el mismo reloj para que la transición no salte. Alternativa: añadir a `stepSim` opción `shipInactive` que congele nave/captura/télémetría de nave pero avance un reloj de disco; preservar determinismo y `&probe`/gate (el gate single-frame debe seguir bit-idéntico). Test de regresión: en `free`, dos frames con dt>0 publican `uTime`/`simTime` creciente y `render` con tiempo distinto; nave r/v/fase invariantes; al pasar a `ship` la nave responde y el disco no da salto. Añadir `data-disk-time` o similar para el test/gate.
- **Nota:** no es un fallo de shader ni de la rotación kepleriana; es el reloj `uTime` congelado por el fix de cámara libre. Reproducir con `?probe=...` no lo muestra porque el gate hace un render único a tiempo fijo.
  *(T22.1 HECHA 2026-12-16: enrutamiento exclusivo por `cam.mode` — en free la nave sale de la ecuación (sin comandos/orientación/integración/captura, marcador oculto); start step ocurre aún en free (sin deadlock del toggle); limpieza de input + refresh HUD al cambiar de modo; `data-cam` publicado; verify + gates bit-idénticos.)*
  *(T22.1b RESUELTO 2026-12-16: reloj visual del disco `visualTime` en main.js — avanza con wall clock acotado a `MAX_TICKS_PER_FRAME·DT_SIM` mientras no haya pausa ni panel abierto, independiente de `cam.mode`/fase (free y captured ya no congelan `uTime`; sin salto al pasar a ship — el reloj nunca deja de correr); el path de sonda lo fija a `sim.state.simTime` (gate bit-idéntico, determinismo por ticks preservado). Desviación del fix propuesto: los "ticks del acumulador" no sirven en free (no hay ticks — es la causa del bug); se usa wall clock. Sin `data-disk-time`: la regresión observa `uTime` vía uniforms del stub GL. Hallazgo extra: el primer timestamp rAF de Chromium puede ser ANTERIOR al `performance.now()` de evaluación del script → `elapsed` negativo → `visualTime < 0` reventaba la validación `time ≥ 0` de drawFrame y mataba el loop (crash real capturado en headless antes del clamp `Math.max(0, …)`). Tests: progresión+tope+pausa en free, sonda `uTime = 30/120`, regresión elapsed negativo (`perfNow` inyectable en runMain). Verify 30 suites + gates bit-idénticos; navegador real: loop limpio, 0 errores de consola.)*