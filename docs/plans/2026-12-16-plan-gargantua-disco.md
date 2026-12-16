# Plan de brecha hacia Gargantua — comportamiento del disco de acreción

Fecha: 2026-12-16. Referencia visual: `Example.jpg` (3 paneles Kerr: disco fino casi de canto, anillo de fotones nítido, arcos lensados superiores/inferiores, textura filamentaria y asimetría de color). Estado de partida: Hitos 16/17/19 cerrados, Hito 20 Kerr en curso (T20.4b/T20.5 pendientes), Hito 18 GRMHD al final de la cola.

## 1. Qué diferencia hoy al disco de Gargantua
- **Grosor/volumen:** el slab/cloud actual (T17.2) es una niebla 3D con `CLOUD_RHO_FLOOR`, densidad vertical `H(r)=0.3·√(r/rIn)` y auto-oclusión fuerte; se ve algodonoso y con lanes oscuras (incluida la banda negra del arco superior). Gargantua es un **disco geométricamente muy fino** (H/r ≲ 0.02–0.04), casi una lámina luminosa con finos filamentos, no nubes abultadas.
- **Estructura radial:** falta un perfil dominante de disco delgado con anillos concéntricos finos, borde interno nítido en ISCO/plunging y decaimiento exterior suave; la textura actual es de baja frecuencia y gran escala.
- **Kerr completo:** la rama Kerr actual es **ecuatorial exacta** (T20.4a) y el disco conserva parte de la física Schwarzschild (`Ω=√(M/r³)`, NT con r^-3, g con 1−3M/r). Para `a*` alto (Gargantua casi extremal) hay que usar geodésica 3D de Kerr (movimiento en θ), ISCO de Bardeen ya disponible, `Ω_Kerr`, `g` de Kerr y perfil NT/Page–Thorne dependiente del spin.
- **Imágenes múltiples:** Gargantua/Example.jpg muestra anillo de fotones y arcos n≥2 muy finos y brillantes; hoy solo n=1 emerge y falta precisión/pasos cerca de `b_crit` para n=2,3.
- **Movimiento:** el gas debe verse arremolinarse de forma coherente (cizalla diferencial, ondas espirales, filamentos que fluyen y hotspots); T19 añadió hotspots y retardo, pero el flujo sigue dominado por nubes cuasiestáticas/ruido de gran escala.
- **Color/tono:** el disco interno se satura a blanco y el beaming g⁴ produce gran contraste; Gargantua tiene paleta cálida blanco-dorado/ámbar con detalle conservado; Example.jpg (b/c) muestra además asimetría Doppler azul→naranja. Falta separar preset **cinematográfico Gargantua** (beaming moderado, paleta cálida, sin bandas negras) de modo **físico** (g⁴ completo, corrimiento azul/rojo).

## 2. Tareas propuestas (Hito 21 — “Disco tipo Gargantua”)
Cada tarea respeta el presupuesto anti-compaction (≤3 src, ≤1 test nuevo, ~250 líneas netas, ≤4 lecturas); subdividir si excede.

1. **T21.1 — Física del disco en Kerr (puro + tests):** `Ω_Kerr(r,a) = √M/(r^{3/2}+a√M)`, ISCO de Bardeen ya existente, perfil de flujo NT/Page–Thorne dependiente de `a*`; factor `g` relativista de Kerr (λ, E del fotón y 4-velocidad circular) con límite `a=0` idéntico al disco Schwarzschild actual; anclas sympy y tests de frontera.
2. **T21.2 — Geodésica Kerr 3D en el render (θ):** extender la rama ecuatorial T20.4a al movimiento polar completo (constantes de Carter, RK4 de `(r,θ,φ)`), con `a=0` bit-idéntico a Schwarzschild; necesaria para vistas no ecuatoriales y sombra asimétrica real de Gargantua.
3. **T21.3 — Disco fino filamentario:** bajar `H/r` a ~0.02–0.04 con perfil vertical compacto (capa fina + atmósfera tenue), textura anisotrópica multi-octava en coordenadas log-polares (`r, φ-Ω(r)t`) con anillos concéntricos y filamentos finos, **sin** grandes voids que tapen el arco superior; opacidad delgada controlada. Mantener emisión/absorción y T17.2/T19.
4. **T21.4 — Advección y flujo coherente:** cizalla kepleriana de Kerr con streaming visible (patrón de ondas espirales/filamentos que se enrolla y advecta sin volver a estrías radiales; fase acotada o reinyección periódica), conservando hotspots, retardo de luz y ensanchamiento Doppler de T19.
5. **T21.5 — Anillo de fotones y arcos n≥2:** más pasos/precisión adaptativa cerca de `b_crit` (Kerr y Schwarzschild), integrar n=2/n=3 en el render sin fuentes sintéticas; validar radios/posiciones analíticas y capturas.
6. **T21.6 — Modo científico y preset cinematográfico opcional:** el modo por defecto debe ser **Científico/Físico**: `g⁴` completo, corrimiento gravitacional/Doppler real, emisión Planck por banda y sin tintes/paletas arbitrarias; `ACES/exposición/bloom` solo como transformación de display documentada. Separar un preset **Gargantua cinematográfico** (opcional y etiquetado como artístico, p. ej. beaming atenuado como en la película) que nunca sustituya al modo físico; comparar contra los paneles (b)/(c) de `Example.jpg`.
7. **T21.7 — Evidencia/gate + docs:** capturas paras los 3 paneles/ajustes, métricas de contraste/arcos/asimetría, DOC_VERIFY, changelog y `EXPANSIONS.md` consumido; subagente `general` para docs.

## 3. Notas de prioridad
- **Criterio rector (aclaración del usuario 2026-12-16):** la prioridad es la **veracidad física**, no la fidelidad cinematográfica a Gargantua. `Example.jpg` es solo referencia visual; la película relajó detalles (p. ej. atenuó el beaming Doppler para claridad visual). El modo por defecto debe ser físicamente correcto (asimetría Doppler/gravitacional real, Kerr exacto, disco NT/Page–Thorne, transferencia radiativa), y el look cinematográfico queda como preset artístico opcional y etiquetado.
- **Máximo impacto de rigor:** T21.1 (disco Kerr/NT/Page–Thorne) + T21.2 (Kerr 3D con Carter) + T21.5 (n≥2 y convergencia) + validación numérica (E,L,Q por rayo, sombra de Kerr analítica, comparación con referencia). T21.3/T21.4 (disco fino filamentario/flujo) deben justificarse físicamente (disco delgado/GRMHD), no solo como textura.
- **GRMHD (Hito 18):** aporta turbulencia magnetizada realista; ideal para la componente de gas no estacionaria, pero es GRMHD ideal sin radiación acoplada: documentar y post-procesar emisión.
- **Separación de modos:** `Científico` (default) vs `Artístico/Gargantua` (opcional); los campos procedurales de nubes/motas y el bloom agresivo no deben presentarse como física real.

## 4. Registro de ejecución

### T21.1 subdividida (2026-12-16, commit `ab9b71c`)
Presupuesto anti-compaction: T21.1 tocaba 4 archivos src (kerr.js, shaders.js,
hud.js espejo pointerProbe, main.js call site) + tests → T21.1a (puro) +
T21.1b (cableado) + T21.1c (perfil NT/Page–Thorne, verificar fórmula primero).

### T21.1a — Física del disco Kerr puro (HECHA 2026-12-16)
- `src/kerr.js`: `diskOmegaKerr(r,a*,M)` = √M/(r^{3/2}+a√M); `diskUtauKerr`
  (u^t = (x^{3/2}+a*)/(x^{3/4}√D), D = x^{3/2}−3x^{1/2}+2a* vía helper privado
  `diskRadialFactor` compartido — bit-coherencia u^t/g; dominio D>0 lanza);
  `diskGFactorKerr(r,a*,M,b)` = x^{3/4}√D/(x^{3/2}+a*−b/M) (ratio crudo; el
  clamp del denominador es del shader, T21.1b). Guards estilo kerr.js.
- `tests/kerr.test.mjs` §(10a–10h): anclas a*=0 vs cerradas del shader actual
  ±fp; Ω_ISCO(Schw) = 1/(6√6·M); **normalización métrica BL ecuatorial
  g_μνu^μu^ν = −1** en grilla 201 spins × 49 radios (tol 1e-11); monotonía Ω
  + límite kepleriano (Ω·r^{3/2}/√M → 1); homogeneidad en M (Ω ~ 1/λ ±fp;
  u^t/g bit-exactas por invariancia de x=r/M y b/M); a*→MAX (D(1)=−0.002 lanza;
  D(1.06)≈6.5e-4 ⇒ u^t≈79 finito>50); fronteras (r≤0/NaN, a*∉[0,MAX], b no
  finito, M≤0 — todos lanzan); g finito>0 en anillo [6,24] con b∈{0,r/2,r}
  a*=0.999; determinismo ===.
- **Verificación simbólica (MCP `math-physics` — sympy local no disponible):**
  (1) ecuación geodésica radial ∂_r g_tt + 2Ω∂_r g_tφ + Ω²∂_r g_φφ = **0 exacto**
  (prueba que la órbita es geodésica, no sólo normalizada); (2) normalización
  = **0 exacto**; (3) forma cerrada de g == 1/(u^t(1−Ωb)) = **0 exacto**;
  (4) límites a→0: Ω y g **0 exacto**, u^t cero numérico en r∈{4,6.5,10,24,100}
  (residuo simbólico = artefacto de ramas de radical de sympy, documentado).
- Verify: 30 suites + oráculo 12/212 exit 0; gates 780×580 (frac=0.0401, borde
  [324,455], disco=0.5382, ratio 3.58) y 1080p (frac=0.0347, borde [819,1100],
  disco=0.5154, ratio 3.54) bit-idénticos; bundle 25 módulos (kerr.js ya estaba
  en el grafo; sin cambio de pin).
- Nota: el dominio de u^t/g es D>0 (raíz de D para a*=0.999 en x≈1.052, muy
  por debajo del anillo del disco x≥6) — NO coincide con r_ph_pro; documentado
  en el comentario de `diskUtauKerr`.

### T21.1b — Cableado del disco Kerr (HECHA 2026-12-16)
- **Alcance (3 archivos src):** `shaders.js` (`diskEmit` rama Kerr), `hud.js`
  (`pointerProbe(..., spin=0)` + guard fail-fast), `main.js` (pasa `spinMode`).
- **Shader:** rama `uSpin != 0.0` con `b = −hz` exacto (E=1) y
  `g = x^{3/4}√D/max(x^{3/2}+a*−b/M, 0.2)` — mirror GLSL de `diskGFactorKerr`
  (T21.1a). La rama `uSpin == 0.0` quedó byte-idéntica (gate bit-idéntico).
- **Signo de b verificado dos vías (MCP `math-physics`):** (1) sympy:
  `R_shader(λ=L_std(E=1,L)) = R_std` exacto y `R_shader(λ=−L) − R_std = −8LMar`
  (la rama estándar usa L del fotón outward); (2) shooting numérico desde
  C=(26,0,0) hacia el disco (a*=0.9): el fotón que regres a p→C solo hits con
  `L = −cv.z` para ψ=±12 (`+cv.z` False, `−cv.z` True en ambos) — coherente con
  `v_ray ∝ −v_fotón` en espacio plano. Conclusión: `b = −hz` en la rama Kerr.
- **Fix de álgebra previo al commit:** `Om` tenía `sqrt(M)` donde la álgebra
  exacta da `M` (Ω = √M/(r^{3/2}+a√M) = 1/(M(x^{3/2}+a*))); M=1 inamovible
  enmascaraba el factor, pero la fórmula debía ser correcta para M general.
  `Om` resultó además código muerto (la forma cerrada de g absorbe Ω) — retirado.
- **Pin T4.3 (anti-espejo, NO relajado):** `if (uSpin > 0.0) {` de DISK_GLSL
  colisionaba con la integración de rayos de main.js y `} else {` también
  (token genérico presente en ambos). Fix en el código: ramas con condiciones
  complementarias `== 0.0` / `!= 0.0` (semántica idéntica para uSpin ∈
  [0, 0.999]) + `float g = 0.0;` (evita aviso ANGLE de variable posiblemente
  no inicializada; el gate pinea `glsl-log=""`). Las comillas invertidas de los
  comentarios GLSL rompían el template literal JS — retiradas.
- **HUD:** guard `spin` fail-fast (no finito / <0 / >KERR_A_STAR_MAX — el
  clamp inactivo del shader es inactivo también aquí: |hz| ≤ r ⇒ den ≥
  x^{3/2}−x ≥ 8.7 en el anillo, luego `diskGFactorKerr` crudo ≡ g clampeado del
  shader bit a bit). vOrb/z1p siguen siendo estimación Schwarzschild de
  observador estático (límite documentado en el comentario y en el test).
- **Test nuevo (hud.test.mjs):** cruce fuera del plano xz (T=[10,8,0] ⇒ hz≠0,
  b=−208/√345 analítico), spin=0 explícito ≡ default (deepEqual), g/P∞ contra
  forma cerrada ±fp, paridad exacta con `diskOmegaKerr`/`diskGFactorKerr`,
  `notEqual` contra la rama Schwarz, tLocal/vOrb/z1p invariantes, den > 0.2,
  fail-fast (NaN/−0.1/1.5).
- **Verificación:** verify 30 suites + oráculo 12/212 exit 0; gates default
  bit-idénticos (780×580 frac=0.0401 borde [324,455] disco=0.5382 ratio 3.58;
  1080p frac=0.0347 borde [819,1100] disco=0.5154 ratio 3.54); run spin=999
  disk-frac 0.0246→0.0249 / 0.0214→0.0216 (banda [0.015,0.035]) — la emisión
  Kerr cambió los píxeles del disco bajo spin; el ratio de sombra (3.58/3.54)
  no se mueve porque el gate compone el disco en negro (ignora diskAcc).
  glsl-log="" y 0 errores de consola; bundle 25 módulos.

### T21.1c-i — Física pura NT/Page–Thorne (HECHA 2026-12-16)
- **Verificación de fórmula (prerrequisito del plan, CUMPLIDO):** MCP
  `web-research` → NT Les Houches 1973 §5.4/§5.6 (repo BDNK-NT):
  `F = (3Ṁ₀/8πr²)(M/r)·𝒬/(√𝒞ℬ)` + toolkit geodésico (Ω, Ẽ=𝒢/√𝒞,
  L̃=√(Mr)𝔉/√𝒞, ISCO Bardeen); P&T 1974 → cuadratura con zero-torque en
  r_ms. MCP `math-physics` → 𝒬 sin forma cerrada (sympy >15 s; candidatos
  cerrados no matchean) ⇒ **cuadratura** Simpson compuesta N fijo
  `NT_FLUX_SIMPSON_N=1024` (convergencia empírica ≤3.3e-9 rel en anillo
  x∈[6,24] vs scipy quad; cola x→∞ lenta ~1e-3 a x=10⁴ — fuera del dominio
  de uso, documentado).
- **Implementación:** `ntFluxKerr(r, a*, M)` en kerr.js — `F = −(1/(4πx))·Ω′·I/K²`,
  `I = ∫_{x_ms}^{x} K·dΛ/du du`, helpers privados `ntK`/`ntDLambda` (𝒞 =
  D/x^{3/2} bit-coherente con `diskRadialFactor`; dΛ/dx exacto verificado con
  sympy diff=0). Escala F ~ 1/M²; +0 canónico en ISCO; throws en plunging.
- **Bug de exponente cazado por ancla cruzada:** `FcP` con 2a*²/x² en vez de
  2a*²/x³ — invisible en a=0 (𝔉′=0), ×3.2 de divergencia en a*>0. Síntomas:
  I_JS/I_scipy = 0.312 y f(rms) negativo; fix confirmado simbólicamente.
- **Tests (10i en kerr.test.mjs):** zero-torque +0 canónico (4 spins),
  throws plunging/entradas, F ≥ 0 en ~2.3k puntos de grilla, 10 pins exactos
  (rel 1e-12), 8 anclas scipy (≤2e-7; medido ≤1.6e-7), Q(x) monótona → 1
  (Newtoniano por cara, capa límite O(x^{−1/2})), homogeneidad 1/M²,
  determinismo ===.
- **Verificación:** verify 30 suites + oráculo 12/212 exit 0; gates default
  y 1080p bit-idénticos (sin cableado); bundle 25 módulos.
- **Siguiente:** T21.1c-ii — cableado: LUT `ntFluxKerr` en la grilla del anillo
  + vía de subida (verificar tipos de uniform del pipeline render.js/gl.js) +
  rama a*>0 en `diskEmit` reemplazando la shape fija de T16.3; rama a*=0
  bit-idéntica; contrato banda disk-frac spin=999 [0.015,0.035].

### T21.1c-ii-a — Pipeline uniform array `arr` (HECHA 2026-12-16)
- **Subdivisión de T21.1c-ii** (commit `53bb4cd`): cableado completo = 5 src →
  c-ii-a (mecánica: config+gl+tests) y c-ii-b (cableado: render+main+shaders+tests).
- **Diseño fijado con datos empíricos:** `NT_LUT_N=65` (interp lineal ≤4.4e-3·F_pico
  en a*∈{0.3,0.5,0.9,0.999}; pico NT 7.85M→6.00M según a*); 65 ntFluxKerr ≈1.2 ms
  cacheable por a* (spin entero 0–999).
- **Implementación:** `NT_LUT_N=65` config.js; tipo `arr` UNIFORM_TYPES gl.js
  (`uniform1fv`, longitud libre vía assertFiniteArray size=null).
- **Tests:** gl.test.mjs stub `uniform1fv` + bloque arr (dispatch/longitudes/
  Float32Array/fail-fast). Verify 30 suites + oráculo exit 0; gates bit-idénticos;
  bundle 25 módulos.
- **Siguiente:** T21.1c-ii-b — LUT pico-normalizada cacheada en render.js +
  `uNTLUT: 'arr'` SCENE_UNIFORMS + declaración array main.js + `ntShapeQ` y rama
  complementaria `shapeQ = ntShapeQ(rq)·shapePeak` en diskEmit (líneas compartidas
  T16.3 intactas); a*=0 bit-idéntica; banda disk-frac [0.015,0.035].
