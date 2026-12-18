# Mejoras pendientes — acercar BlackHole/Alone a `Example.webp` y a una simulación científica rigurosa

Fecha: 2026-12-15. Referencia visual: `Example.webp` (raíz del proyecto; composición tipo Gargantua: sombra negra nítida, disco cálido blanco-dorado casi de canto con arcos lensados arriba/abajo, asimetría Doppler, fondo negro con estrellas escasas y glow HDR suave).

> **Estado:** lista de backlog para después de cerrar el Hito 14 en curso (no tocar `PLAN.md`/`EXPANSIONS.md` durante el ciclo activo; integrar al cerrar T14.9).
> **Ya cubierto o en curso en Hito 14 (no duplicar):** T14.1–T14.3 (escape 45M, gating del disco, RK4 adaptativo, anillo n=1 emergente), T14.4 (Novikov–Thorne, factor g, g⁴/cuerpo negro), T14.5 (cielo 100 % lensado), T14.6 (encuadre inicial ≈24–30M elevación 8–12°), T14.7 (nave relativista 4-aceleración, dt/dτ), T14.8 (HDR + ACES + bloom 2 pasadas).

## A. Factor de escala y unidades físicas

- **A1. Masa física seleccionable (romper el contrato M=1 de forma controlada):** selector de masa del BH en masas solares (p. ej. 10 M☉, Sgr A* 4.3×10⁶ M☉, M87* 6.5×10⁹ M☉, Gargantua-like). Re-derivar constantes de display y tests/oráculo por masa; mantener el núcleo interno en unidades geométricas M=1 y escalar en la frontera.
- **A2. Escala visible y coherente:** HUD con `r_s`, `GM/c²` y `GM/c³` en km/s; barra de escala en `r_s`/km; tamaño angular aparente de la sombra (µas) para objetos astrofísicos; temperatura del disco escalando con `M^{-1/4}`; tiempo propio/coordenado etiquetado.
- **A3. Referencia de cámara y escena:** distancias y presets expresados en `r_s`/M; FOV/zoom visibles; referencia visual Gargantua a escala (sombra ~1/3 del ancho, disco exterior dominando el encuadre); evitar que la escala visual dependa de constantes mágicas de shader.
- **A4. Precisión numérica en rangos amplios:** paso adaptativo y criterio de captura invariantes al escalar; comprobar precisión cerca de `r=3M` y en el rango exterior del disco; evitar `float32` insuficiente si se agranda la escena.
- **A5. Unidades didácticas consistentes:** todas las conversiones desde `units.js`; eliminar cualquier mezcla de constantes heurísticas en GLSL; documentar qué es observado vs coordenado vs local.

## B. Fondo sobre el que se dibuja el agujero negro

- **B1. Cielo astrofísicamente plausible:** catálogo de estrellas reales (p. ej. Hipparcos/Gaia brillante embebido offline) o población procedural con distribución de magnitudes, tipos espectrales y color de cuerpo negro; estrellas escasas y nítidas sobre negro puro como en `Example.webp`.
- **B2. Todo el cielo lensado y sin capas falsas:** eliminar la capa no lensada con parallax (`starLayerPar(dir0)`): estrellas lejanas no tienen parallax observable; el fondo debe consumir solo la dirección final del rayo escapado. Conservar brillo superficial y magnificación por lente; estrellas de fondo estiradas en arcos/anillos de Einstein tras el BH.
- **B3. Fondo negro real:** quitar el lift azul constante (`vec3(0.02, 0.024, 0.06)`) y nebulosa de ruido; si se conserva Vía Láctea, usar banda galáctica, polvo y extinción, lensada y opcional; permitir apagar el fondo para modo laboratorio.
- **B4. Sin artefactos estéticos no físicos:** sin parpadeo estelar arbitrario (o muy sutil y justificado); sin rejilla repetitiva visible; densidad angular de estrellas controlable y determinista por semilla.
- **B5. Cielo en HDR:** estrellas con luminosidad/fotometría coherente con el tone mapping; no usar ganancias lineales que obliguen a recortar a 1.0.

## C. Disco/anillos en 3D (no una banda pintada)

- **C1. Disco volumétrico con grosor finito:** sustituir la intersección infinita con el plano `z=0` por integración de un volumen 3D con perfil de densidad y temperatura vertical `H(r)` (disco flaring, más grueso hacia fuera), emisión y absorción (transferencia radiativa), bordes suaves y auto-oclusión. Debe verse como un toro/estructura 3D, no como una cinta de un píxel de grosor.
- **C2. Estructura interna 3D y turbulencia:** filamentos, ondas de densidad espirales, anisotropía de turbulencia MRI-like y cizalla kepleriana diferencial en 3D; evitar la textura de rejilla o el ruido uniforme; el disco debe rotar con velocidad angular `Ω(r)` y conservar estructura coherente.
- **C3. Transferencia relativista sin atajos:** corregir definitivamente la acumulación por `diskSeen += 0.6`; usar emisión óptica/absorbancia o integración de cruces reales; múltiples imágenes primaria/secundaria y anillos de fotones `n=2, n=3`; el disco superior/inferior lensado debe emerger de la geodésica.
- **C4. Física del disco:** borde interno en ISCO 6M con caída suave de torque, región plunging tenue por dentro; perfil Novikov–Thorne ya en T14.4 pero ampliar a radios/opacidades/potencia emitida y flujo integrado; disco exterior más frío, grueso y rojizo; autoirradiación/radiación de retorno opcional.
- **C5. Hotspots y variabilidad temporal:** manchas turbulentas orbitando, erupciones (flares) con retardo por tiempo de vuelo de la luz y ensanchamiento Doppler; opcionalmente chorro/jet tenue si se activa Kerr.
- **C6. Colores y brillo del ejemplo:** interior blanco-amarillo intenso, gradiente a dorado/naranja/marrón-rojizo hacia fuera, bandas concéntricas finas y luminosas, halo/glow suave, asimetría Doppler clara (lado que se acerca más brillante/frío); sin recorte duro a 0.96; todo derivado de temperatura observada y `g⁴`, no de niveles arbitrarios.

## D. Rigor científico, métrica y validación

- **D1. Kerr (rotación) opcional/avanzado:** parametrizar spin `a*`, arrastre de marcos, sombra asimétrica desplazada, ergosfera, ISCO y esfera de fotones dependientes de `a*`, disco asimétrico; etiquetar claramente Schwarzschild (exacto) vs Kerr (aprox/exacto según integrator). Gargantua es Kerr casi extremal; no vender Kerr aproximado como exacto.
- **D2. Radiación espectral rigurosa:** integrar Planck sobre banda visible para color (no mapeo RGB heurístico), incluir corrimiento gravitacional y Doppler exacto en cada rayo (`g = ν_obs/ν_em`), beaming `g⁴`, intensidad específica/brillo superficial (I_ν/ν³ invariante); opcional polarización/sincretón para look EHT.
- **D3. Integrador y controles de error:** cuantificar error de conservación de `E` y `L` por rayo; refinar/tolerancia adaptativa (RK4 ya en T14.2) con test de convergencia (paso/halving); criterio exacto de captura `b_crit=√27 M`; anillos n≥2 con error acotado; cerca de `r=3M` validar con trayectoria analítica/límite.
- **D4. Nave y mundo relativista:** completar T14.7 y añadir tensor de marea exacto, geodésicas de desviación, inspiral/ISCO/plunge, empuje/fuel como 4-aceleración, redshift local y tiempo propio coherentes en HUD; tests de conservación y fronteras.
- **D5. Tiempo de vuelo y simultaneidad:** distinguir tiempo coordenado/propio del observador y retardo de luz del disco; opción de visualizar frentes de luz o líneas de simultaneidad para clase de astrofísica.
- **D6. Oráculo de imagen y benchmark GPU:** path tracer CPU de referencia para imágenes analíticas (sombra, disco, anillo) y comparación numérica; resolver captura exacta `b_crit`; tests de momento de imagen; medir convergencia con steps/resolución; no usar métricas del gate para ocultar errores físicos.
- **D7. Límites y supuestos documentados:** qué aproximaciones se usan (Schwarzschild estático, disco ópticamente delgado/grueso, sin Kerr, emisión estacionaria vs variable), con rango de validez visible en UI/docs.

## E. Imagen, render y post-proceso (fidelidad a `Example.webp`)

- **E1. Composición por defecto:** vista casi de canto (elevación 5–12°), sombra centrada, disco ocupando el ancho de la pantalla con extremos suaves, arcos lensados visibles arriba y abajo y disco frontal cruzando la sombra; comparar captura con `Example.webp` lado a lado.
- **E2. Tone mapping y color:** cadena HDR lineal → ACES/AgX + exposición + sRGB (T14.8), negros profundos, sin banding; bloom/glare suave y controlado; preservar saturación cálida del disco y color del anillo.
- **E3. Calidad de imagen:** antialiasing por supermuestreo/jitter determinista o TAA sin ghosting; suavizado de bordes de sombra y disco; opción de calidad adaptativa por dispositivo; capturas reproducibles bit a bit para el gate.
- **E4. Efectos justificados físicamente:** anillos de fotones superiores, lensing extremo de estrellas de fondo (arcos), glow del disco; sin flares, viñetas o aberración cromática fuertes que resten rigor (si se añaden, con toggle de "modo físico").
- **E5. Escena completa:** sin niebla/azul de fondo; campo estelar escaso; disco sin aspecto de textura procedimental plana; coherencia entre nave, disco, sombra y cielo.

## F. Interfaz pedagógica y laboratorio

- **F1. Overlays métricos:** marcar `r_s`, esfera de fotones 3M, ISCO 6M, borde interior/exterior del disco, sombra o perímetro crítico, barra de escala y ejes; activables/desactivables.
- **F2. Herramientas de comparación:** toggle cielo lensado vs no lensado, toggle Newtoniano vs GR para deflexión, mapa de colores de `g`/temperatura, abanico de geodésicas desde un píxel, vista split con `Example.webp`.
- **F3. Panel de medición:** al apuntar/seleccionar: `r`, `T_obs`, `g`, velocidad orbital local, tiempo propio vs coordenado, unidades físicas; exportar telemetría/imagen con metadatos.
- **F4. Presets didácticos:** Gargantua-like (casi de canto, cálido), M87*-like, Sgr A*, cara (face-on), alta inclinación; tiempos y escalas etiquetados; modo aula.

## Orden sugerido (después del Hito 14)
1. Integrar esta lista en `EXPANSIONS.md` (y abrir Hito 15 si el usuario lo aprueba).
2. Escala/física base (A1–A2, D6) y cielo realista (B1–B3) — alto impacto visual y pedagógico.
3. Disco volumétrico 3D (C1–C3) — cambio de mayor fidelidad a `Example.webp`.
4. Color/tonemap fino + composición (E1–E4) y laboratorio (F1–F4).
5. Kerr/rigor extendido (D1–D5) según prioridad del usuario.

## Auditoría 2026-12-15 04:50 (post-Hito 14)

| Ítem | Estado | Evidencia |
|---|---|---|
| A1 masa física seleccionable | **faltante** | `config.js` mantiene `M=1` inamovible; `hud.js` usa `geomToKm(...,1)` hardcodeado |
| A2 escala visible (barra/µas/M^-1/4) | **parcial** | `units.js` convierte a km/s y HUD muestra `rs/km`, pero sin selector de masa, barra de escala ni tamaño angular |
| A3 cámara/presets a escala | **parcial** | T14.6 fijó `CAM_POS=[26M,0,5M]` y el encuadre; presets siguen en `M`, sin escala física visible |
| A4 precisión al escalar | **parcial** | RK4 adaptativo T14.2; sin tests de convergencia/escala |
| A5 unidades didácticas | **parcial** | `units.js` es fuente única; no hay etiquetas completas observado/coordenado/local |
| B1 catálogo estelar realista | **faltante** | `shaders.js:starLayer` es hash procedural; sin magnitudes/tipos espectrales/catálogo |
| B2 cielo 100 % lensado | **parcial** | T14.5 usa `normalize(vel)` final, pero `starLayerPar` aún suma `camPos/depth` (parallax falso) |
| B3 fondo negro real | **faltante** | `main.js` mantiene `vec3(0.02,0.024,0.06)` + nebula; falta toggle a negro puro |
| B4 sin artefactos no físicos | **parcial** | scintillation/twinkle procedural sigue activo; no hay toggle físico |
| B5 cielo HDR | **parcial** | T14.8 HDR/ACES activo; estrellas sin fotometría coherente |
| C1 disco volumétrico 3D | **faltante** | `main.js` cruza el plano `z=0`; grosor cero, sin volumen |
| C2 turbulencia 3D | **parcial** | `shaders.js` usa fbm2/advección 2D, sin estructura vertical |
| C3 transferencia sin atajos | **parcial** | T14.1 gatea por anillo; persiste `diskSeen += 0.6`; sin opacidad real ni n≥2 explícito |
| C4 física del disco | **parcial** | T14.4 NT + ISCO + g; faltan región plunging, autoirradiación y variabilidad |
| C5 hotspots/variabilidad | **faltante** | flujo estacionario con advección; sin manchas orbitantes ni flares/retardo de luz |
| C6 color/brillo del ejemplo | **parcial** | T14.4 Planck + g⁴; sigue `min(diskAcc,0.96)` y falta integración espectral fina |
| D1 Kerr | **faltante** | solo Schwarzschild (`gravity.js/config.js`) |
| D2 radiación espectral rigurosa | **parcial** | `planckRGB` aproximado; sin integral Planck por banda ni polarización |
| D3 control de error/convergencia | **parcial** | RK4 adaptativo T14.2; sin test de halving/conservación por rayo |
| D4 nave relativista | **parcial/implementado** | T14.7: 4-aceleración + dt/dτ; faltan tensor de marea y geodésicas de desviación |
| D5 tiempo de vuelo/simultaneidad | **faltante** | no se modela retardo de luz ni frentes de simultaneidad |
| D6 referencia CPU/golden tests | **faltante** | gate mide métricas, no compara contra path tracer de referencia |
| D7 supuestos documentados | **parcial** | docs Hito 14 cubren NT/g/RK4; faltan límites Kerr/disco grueso/variabilidad |
| E1 composición Gargantua | **implementado** | T14.6: 26M/5M, disco completo + arcos + Doppler |
| E2 HDR/ACES/bloom | **implementado** | T14.8: RGBA16F, bright/blur/compose ACES |
| E3 antialiasing/calidad | **faltante** | un rayo por píxel, sin jitter/supersampling/TAA |
| E4 efectos físicos (n≥2, glare) | **parcial** | anillo n=1 emergente T14.3; n≥2 y glare volumétrico pendientes |
| E5 escena completa | **parcial** | composición y HDR listos; fondo azul/nebula y disco-plano aún delatan el render |
| F1 overlays métricos | **parcial** | panel de física HUD con `rs/3M/6M`; sin overlays sobre canvas/barra de escala |
| F2 comparativas didácticas | **faltante** | sin toggles lensado/no lensado, Newtoniano/GR, mapa g/T, split Example.webp |
| F3 panel de medición | **parcial** | HUD muestra r/v/z/L/E/tiempo; no hay selección por puntero/export |
| F4 presets astrofísicos | **parcial** | solo presets orbitales; sin Gargantua/M87*/Sgr A*/face-on |

**Conclusión:** Hito 14 cubrió composición, HDR, cielo lensado, NT/g/Planck y nave relativista. Lo que más separa de `Example.webp` y del rigor pedido es: **fondo negro real**, **disco volumétrico 3D** (no plano), **escala física visible**, **estrellas realistas**, **antialiasing** y la capa de laboratorio (overlays/comparativas).
