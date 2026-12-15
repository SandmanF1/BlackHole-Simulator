# Fix T15.9 — partículas del disco se ven como cuadrados

Detectado visualmente en `.browser-tmp/shot.png` (2026-12-15 10:56) tras el commit `ebd4050` (T15.9). El resto del Hito 15 (T15.1–T15.6b, T15.8) se ve bien; el problema está aislado en los "grumos discretos" añadidos en `src/shaders.js:171-192` + `src/config.js:51-55`.

## Causa raíz
```glsl
vec3 cp = vec3(q, p.z) * 1.1;
vec3 cell = floor(cp);
vec3 d = cp - (cell + 0.5);
float pk = step(hash13(cell + 11.3), 0.07) * exp(-dot(d,d) * 2.2);
```
1. **No se muestrean celdas vecinas**: cada celda ocupada tiene un único grumo centrado; el kernel gaussiano no se anula en el borde de la celda (`d=0.5` ⇒ `exp(-0.55)≈0.58`). En el límite de celda la densidad salta de ~0.58 a 0 (o al siguiente grumo), generando **tiles cuadrados** visibles.
2. **Rejilla demasiado gruesa**: `PARTICLE_SCALE=1.1` ⇒ celdas de ~0.91 M; el disco mide 6–24 M, se ven bloques enormes.
3. **Intensidad excesiva**: `PARTICLE_AMP=3.0` frente a `turb≈1` hace que los bloques dominen sobre los filamentos.
4. **Muestreo del volumen insuficiente**: `DISK_VOL_SAMPLES=6` sobre `DISK_ZMAX` grande puede submuestrear los grumos y acentuar bordes rectos.
5. La rejilla 3D usa también `p.z` (celdas verticales), por lo que en el slab horizontal se ven planos/capas con cortes rectos.

## Corrección propuesta (T15.9b, una tarea atómica)
- **Kernel con soporte compacto y vecinos:** evaluar 3×3×3 (o 2×2×2 con offsets aleatorios por celda) celdas vecinas; por celda: offset aleatorio dentro de la celda (`hash33`) y radio de partícula `r_p < 0.5` con perfil suave (`smoothstep(r_p, 0, dist)` o gaussiana truncada a 0 en `dist>=r_p`). Sumar contribuciones; nunca un `step` por celda sin vecinos.
- **Escala/occupancia:** bajar `PARTICLE_SCALE` (p. ej. 4–8 celdas/M) o mantener 1.1 con 4–8 sub-partículas por celda; reducir `PARTICLE_AMP` a ~0.4–0.8 para que sean motas, no placas; conservar distribución escasa (`PARTICLE_OCC`).
- **Integración:** subir `DISK_VOL_SAMPLES` solo si el costo lo permite o integrar el kernel de partícula de forma analítica en el tramo; verificar que no haya aliasing entre muestras.
- **Movimiento:** conservar la co-rotación kepleriana (`Ω(r)`) y el `uTime`; idealmente partículas ligeramente más calientes/brillantes que el gas para que se distingan como puntos en movimiento, con `planckRGB` coherente.
- **CA:** `./verify.sh` verde; gate/browser exit 0; captura nueva sin cuadrados (fondo negro, disco 3D suave con motas redondeadas); 1–2 `src/`; commit `T15.9b`.
