# Hito 15 (propuesta) — Fidelidad a `Example.webp` y rigor científico

> Origen: auditoría 2026-12-15 04:50 post-Hito 14 (`docs/plans/2026-12-15-mejoras-referencia-rigor.md`). Hito 14 cerró composición, HDR/ACES, cielo lensado, disco NT+g+Planck y nave relativista. Este hito ataca lo que más separa de la imagen de referencia y de una simulación científica: **fondo negro real, disco volumétrico 3D, escala física visible, estrellas realistas, antialiasing y laboratorio didáctico**.
>
> Presupuesto anti-compaction: ≤3 `src/`, ≤1 test nuevo, ~250 líneas netas, ≤4 lecturas. Si una tarea excede, subdividir antes en `PLAN.md` y ejecutar solo la primera sub-tarea. Commits verdes y evidencia de gate.

## T15.1 — Fondo negro real y cielo lensado sin parallax falso
**Objetivo:** que el espacio sea negro como en `Example.webp` y que todas las estrellas/nebulosa se muestren solo por la dirección final del rayo.
- Quitar el lift constante `vec3(0.02,0.024,0.06)` de `main.js`; fondo base negro.
- `starLayerPar` no debe sumar `camPos/depth` (parallax no observable a distancia estelar); usar solo la dirección lensada; si se conserva la capa, que sea una segunda densidad con dirección final, no un offset.
- Nebulosa apagada por defecto (`NEBULA_STRENGTH=0` o hook `&nebula=`), sin azul de fondo; estrellas escasas y nítidas.
- **CA:** `./verify.sh` verde; gate exit 0 con baseline recalibrado y documentado; captura con fondo negro y estrellas; 0 CONSOLE. `src`: `main.js`, `shaders.js`, `config.js`. Gate browser obligatorio.

## T15.2 — Disco volumétrico 3D (fin de la banda pintada)
Subdividir si hace falta; el disco debe tener grosor, estructura vertical y transferencia radiativa, no el cruce del plano `z=0`.

### T15.2a — Slab/volumen con grosor finito
- Sustituir la intersección plana (`pz*pos.z<0`) por integración de un volumen alrededor del plano ecuatorial con altura `H(r)` (disco flaring) y densidad vertical (gaussiana/aprox); muestrear emisión a lo largo del tramo del rayo dentro del volumen.
- Mantener el perfil NT y `g⁴` de T14.4; conservar el anillo n=1 emergente.
- **CA:** verify verde; gate exit 0; captura donde el disco se vea con cuerpo/espesor y bordes suaves; `src`: `main.js`, `shaders.js`, `config.js`.

### T15.2b — Absorción/opacidad y auto-oclusión
- Reemplazar `diskSeen += 0.6` por acumulación de emisión/absorbancia (`alpha`, `tau`): el disco delantero debe ocultar parte del trasero; el cruce vacío no debe oscurecer.
- Añadir bordes suaves (densidad → 0) y auto-sombra del disco; conservar múltiples imágenes primaria/secundaria y el anillo.
- **CA:** verify verde; gate exit 0; captura con disco frontal atravesando la sombra y sin banda plana; `src`: `main.js`, `shaders.js`.

### T15.2c — Estructura 3D y color del ejemplo
- Turbulencia 3D/filamentos y ondas espirales con cizalla kepleriana diferencial; evitar rejilla/textura plana.
- Ajustar color a temperatura observada (blanco-amarillo interior → dorado/naranja/rojizo exterior), glow suave y asimetría Doppler; quitar el recorte duro `min(diskAcc,0.96)` si el tone mapping lo permite.
- **CA:** verify verde; gate exit 0; comparación visual contra `Example.webp`; `src`: `shaders.js`, `config.js`, `main.js`.

## T15.3 — Factor de escala y unidades físicas visibles
- Selector de masa **solo de display** (M☉ presets: 10, Sgr A* 4.3e6, M87* 6.5e9) sin romper el contrato físico interno `M=1`: escalar longitudes/tiempos/temperaturas en `units.js`/HUD (`r_s` en km, `GM/c²`, `GM/c³`, tamaño angular µas, `T ∝ M^-1/4`).
- Barra de escala y distancias de cámara/presets en `r_s`/km; etiquetas observado vs coordenado vs local.
- **CA:** tests de unidades/HUD verdes; `./verify.sh` verde; sin gate si no cambia shader; `src`: `units.js`, `hud.js`, `config.js` (+`index.html` solo si hace falta un control).

## T15.4 — Estrellas realistas y fondo HDR
- Población estelar con distribución de magnitudes y color por temperatura (B-V/Planck), densidad escasa tipo `Example.webp`; sin parpadeo arbitrario (o toggle físico).
- Mantener todo lensado; si se usa Vía Láctea, banda galáctica opcional y apagada por defecto.
- **CA:** verify verde; gate exit 0; captura de campo estelar negro con estrellas de color sutil; `src`: `shaders.js`, `config.js`.

## T15.5 — Antialiasing y calidad de imagen
- Jitter/supersampling determinista (p. ej. 2×2 o TAA sin ghosting) en `main.js`/`render.js`; preservar capturas reproducibles del gate y medir costo.
- Suavizar bordes de sombra/disco sin difuminar la física; opción de quality preset si el costo es alto.
- **CA:** verify verde; gate exit 0 con métricas recalibradas; captura 1080p sin banding; `src`: `main.js`, `render.js`.

## T15.6 — Laboratorio pedagógico y comparativas
- Overlays sobre canvas: `r_s`, esfera de fotones 3M, ISCO 6M, borde interior/exterior del disco, sombra y barra de escala; toggle on/off.
- Toggles: cielo lensado vs no lensado, Newtoniano vs GR (deflexión), mapa de `g`/temperatura; panel de medición al puntero (r, T_obs, g, v_orbital, tiempo propio/coordenado) y export de captura/telemetría.
- **CA:** DOM/gate sin errores; verify verde; `src`: `hud.js`, `main.js`, `index.html` (sin tocar física pura).

## T15.7 — Cierre de docs del Hito 15
- `docs/data-*.js` + `docs/changelog.js` (ítems con `source`), `EXPANSIONS.md` (lo consumido), `PLAN.md`/`progress.md` actualizados; DOC_VERIFY 0 duplicados/refs; Brave `file://` 0 CONSOLE; `./verify.sh` verde. 0 src.

## Fuera de Hito 15 (backlog posterior)
- **Kerr real/parametrizado** (`a*`, ergosfera, sombra asimétrica, ISCO dependiente de spin) y validación con anclas.
- **Radiación espectral completa:** integral Planck por banda, polarización/sincretón, opacidades; path tracer CPU de referencia y tests golden.
- **Variabilidad temporal:** hotspots orbitantes, flares, retardo de luz, disco no estacionario.
- **Anillos n≥2**, lente de la nave, HDR bloom adaptativo por dispositivo.
