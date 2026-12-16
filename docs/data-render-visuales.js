// data-render-visuales.js — tema Render y visuales (esquema v2, 100% offline).
// Contenido migrado 1:1 desde los data files previos (2026-12-16): GPU, shaders,
// postFX, cámara, cielo/estrellas, toggles, gates visuales y curiosidad SwiftShader/ANGLE.
window.DOC_SITE.sections.push({
  "id": "sec-render-visuales",
  "group": "render-visuales",
  "navLabel": "Render y visuales",
  "icon": "◈",
  "accent": "#f472b6",
  "kicker": "src/render/ GPU · gl, render, shaders, cámara, postFX, gates visuales",
  "title": "Render y visuales",
  "desc": "Primitivas WebGL2 y framebuffers HDR, composición de escena, fuentes GLSL canónicas (lente gravitacional, disco volumétrico, cielo lensado), shader Kerr ecuatorial, post-proceso (bloom/ACES/SSAA), cámara dinámica, estrellas espectrales, toggles de comparación y gates visuales. Incluye la curiosidad documentada del bug SwiftShader/ANGLE en la LUT NT.",
  "callouts": [
    {
      "kind": "warn",
      "title": "Curiosidad documentada — Bug SwiftShader/ANGLE: LUT NT en diskEmit (T21.1c-ii-b enterrada)",
      "html": "<p>El cableado completo de la LUT NT pico-normalizada (65 floats) tenía tests unitarios verdes, pero el frame spin del gate browser headless con SwiftShader (<code>?probe=30&amp;spin=999&amp;disk=1&amp;cam=free&amp;campos=26,0,0</code>) salía casi negro (<code>cmax≈7.2e-3</code> frente a <code>≈0.24</code> esperado); en el mismo build la rama <code>a*=0</code> (newtoniana, sin LUT) brillaba (<code>cmax=0.94</code>).</p><p>Sondas GLSL temporales en <code>ntShapeQ</code>: <code>M=1</code>, la LUT subida y <code>rq</code> eran correctos por separado (lectura escalar <code>uNTLUT[0]</code> y clip correctos), pero <code>t=clamp((rq/M-6)/18,0,1)*64</code> veía <code>t≈64</code> pegado en todo el disco visible. Los tres esquemas de indexado (dinámico con <code>mix</code>, loop con <code>min(i+1,64)</code> y 65 términos desenrollados con índice constante) produjeron frames byte-idénticos (mismo md5 PNG, <code>cmax 7.206e-3</code>), con <code>glsl-log=\"\"</code>, 0 errores de consola y sin NaN/Inf.</p><p><strong>Causa raíz no aislada:</strong> hipótesis de malcompilación del backend SwiftShader/ANGLE en la combinación interpolación + uniform array (las lecturas escalares constantes sí funcionan). <strong>Sin workaround</strong> (LUT como textura, LUT reducida o flux precomputado en CPU) por decisión del usuario: revertido a verde <code>6134a8a</code> y dirección del proyecto hacia modularización con núcleo físico en Rust (GRMHD inviable en JS/TS+WebGL2). GPU real sin probar.</p><p>Fuente: <code>docs/plans/archive/2026-12-16-pre-refactor-progress.md</code> (entrada «Bug SwiftShader/ANGLE — LUT NT en diskEmit», línea 165) y <code>docs/plans/archive/2026-12-16-pre-refactor-PLAN.md</code> (T21.1c-ii-b).</p>"
    }
  ],
  "itemsHeading": "⚙️ Especificaciones, Reglas y Detalles — Render y visuales",
  "tabs": [
    {
      "id": "shaders",
      "label": "GPU, shaders y postFX"
    },
    {
      "id": "camara-look",
      "label": "Cámara, cielo y estética"
    },
    {
      "id": "gates",
      "label": "Gates visuales"
    }
  ],
  "items": [
    {
      "id": "gl-module",
      "title": "gl.js: primitivas WebGL2 + FBOs (T3.1 → T13.1 → T14.8)",
      "tag": "GPU",
      "status": "vigente",
      "source": {
        "file": "src/render/gl.js",
        "lines": "1-235",
        "symbols": [
          "createGLContext",
          "compileShader",
          "createProgram",
          "createQuad",
          "drawQuad",
          "uniformPipeline",
          "createFramebuffer",
          "resizeFramebuffer"
        ]
      },
      "bullets": [
        "Capa GPU: el único módulo de src/ que toca la GPU (src/render/gl.js; lint de capa en tests/audit.test.mjs y tests/gl.test.mjs; src/frontend/main.js conserva el bootstrap DOM). SIN LÓGICA DE JUEGO: cero imports — solo contexto, shaders, quad a pantalla completa y pipeline de uniforms. Estilo fail-fast: errores con el log del driver.",
        "WebGL2 / GLSL ES 3.00 (T13.1, Hito 13): contexto único `getContext('webgl2')` con fail-fast explícito (\"WebGL2 no disponible\"), SIN fallback a WebGL1. VS con `in`; FS con `#version 300 es` como primera línea + `out vec4 outColor`. El algoritmo de render NO cambió: métricas del gate browser idénticas bit a bit. Desbloquea (EXPANSIONS.md): multi-pase/MRT limpio, bucles dinámicos, textureLod.",
        "createGLContext(canvas, attrs): attrs se reenvía tal cual a getContext (compatible WebGL2: alpha/antialias/depth/stencil).",
        "compileShader: compila un shader; aborta con el info log del driver y libera el objeto. createProgram: programa linkado desde fuentes GLSL ES; los shaders se liberan tras el link (el programa conserva el código compilado); aborta con el log del driver.",
        "createQuad: quad a pantalla completa — 2 triángulos cubriendo el clip space [-1,1]², atributo vec2 (aPos). Datos subidos una sola vez (STATIC_DRAW). Las typed arrays no congelan (spec); el contenido solo alimenta el buffer estático. drawQuad dibuja con el atributo `attribName` del programa (default aPos).",
        "uniformPipeline: resuelve las localizaciones UNA vez (construcción) y despacha set() tipado con validación fail-fast. spec: {nombre: tipo} con tipo en f1|i1|v2|v3|v4|m3|m4. NaN/Infinity se rechaza (contrato del oráculo). Una localización null (uniform optimizado fuera por el compilador GLSL) NO falla la construcción — es comportamiento normal del driver — pero set() sobre ella aborta con mensaje explícito.",
        "Framebuffers (T14.8): createFramebuffer(gl, w, h) — textura RGBA16F/HALF_FLOAT si EXT_color_buffer_float (o EXT_color_buffer_half_float), fallback degradado RGBA8/UNSIGNED_BYTE (campo hdr=false, publicado como data-hdr en el canvas); LINEAR + CLAMP_TO_EDGE; checkFramebufferStatus fail-fast con limpieza de textura+FBO ante incompleto. resizeFramebuffer reasigna la textura a nuevas dims. Lo consume el post-proceso HDR de main.js (escena → bright → blur H/V → compose ACES)."
      ],
      "tab": "shaders"
    },
    {
      "id": "render-module",
      "title": "render.js: composición de escena (T3.6)",
      "tag": "render",
      "status": "vigente",
      "source": {
        "file": "src/render/render.js",
        "lines": "1-191",
        "symbols": [
          "SCENE_UNIFORMS",
          "cameraBasis",
          "cameraFromSnapshot",
          "frameSize",
          "drawFrame"
        ]
      },
      "bullets": [
        "Capa de render por frame: recibe el pipeline de uniforms (gl.js) y una vista de solo lectura; arma los uniforms de la escena raymarchada desde el snapshot del sim y dibuja. CERO estado de juego: nunca muta el snapshot ni el sim (A1); sin DOM — el cableado de plataforma (main.js, T4.3/T4.5) inyecta canvas, resolución y modo de cámara.",
        "SCENE_UNIFORMS: spec de 23 uniforms de la escena (fuente única con el pipeline; main.js deriva las declaraciones de uniforms de aquí — una declaración ausente ⇒ localización null ⇒ set() aborta). Historia del conteo: 24 (T3.6) → 23 (T14.2: uDt fuera, paso adaptativo en el shader) → 20 (T14.3: uRingGain/uRingWidth/uPhotonR fuera) → 21 (T14.4: uBeaming fuera, uDiskTemp/uDiskGain entran) → 22 (T15.6b: uLens/uGrav entran) → 23 (T20.3: uSpin entra). uRedshift/uStretch/uTime llegan por view (nivel de captura T5.3b; tiempo de escena T11.3 — advección del disco); no viven en config.js porque son estado de frame, no constantes de escena.",
        "cameraBasis(camPos, worldUp): base de cámara column-major (right | up | forward, direcciones mundo; convención REP-103: forward = hacia el objetivo). Aborta si la posición es degenerada (paralela al up: base no definida). Canonicalización -0 → 0 (convención del oráculo): los cross products con componentes nulos generan -0; los uniforms se despachan canónicos.",
        "cameraFromSnapshot(snapshot, mode, freePos): posición de cámara según el modo — ship = posición de la nave en el snapshot; free = cámara libre (default CFG.CAM_POS). Solo lectura.",
        "frameSize(cssWidth, cssHeight, dpr): resolución de frame en píxeles de dispositivo — escala CSS por DPR con tope (RENDER_DPR_CAP). Enteros ≥ 1; aborta ante entradas inválidas.",
        "drawFrame(pipeline, view): dibuja un frame de la escena — usa el pipeline, arma los 23 uniforms de la escena y deja el quad dibujado (el draw lo emite quien posea el pipeline; aquí se despacha todo vía pipeline para mantener el orden testeable). view: {camPos, basis?, width, height, steps?, diskView?, redshift?, stretch?, time?, lens?, grav?, spin?}. steps se clampea a [1, RENDER_STEPS_CAP] (bound compile-time del loop GLSL); diskView default 0 (composición completa); basis opcional (T4.7b), default = cameraBasis(camPos) (look-at al origen); time default 0 (patrón de disco estático), finito ≥ 0 (T11.3). lens/grav (T15.6b) con validación 0/1 estricta, default 1 = canónico. Nivel de captura [0,1] default 0 (vuelo normal, baseline intacto). El fondo es 100% lensado (T14.5): starLayer/nebula consumen normalize(vel) (dirección final del rayo tras la geodésica); la dirección inicial dir0 se eliminó (B15).",
        "Spin de Kerr (T20.3/T20.4b): `view.spin` se valida finito en [0, KERR_A_STAR_MAX] (default `KERR_A_STAR = 0`); despacha `uSpin`, `uHorizonR = spin === 0 ? RS : r_h(spin)` (rama explícita a*=0) y fija `uDiskIn = DISK_INNER_R` para todo spin — el ancla ISCO_pro(a*) en a*→1 metía el pico NT dentro de la sombra y enfriaba el anillo visible a ~1.2–3 kK (frac 0.0540→0.0000); el borde ISCO se difiere al hito de física del disco."
      ],
      "tab": "shaders"
    },
    {
      "id": "plat-kerr-shader",
      "title": "Shader Kerr ecuatorial: uSpin y rama exacta (T20.3–T20.4a)",
      "tag": "GLSL",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "41-80, 94-158, 283, 500-503, 663-669",
        "symbols": [
          "kerrRdd",
          "kerrPhid",
          "fsMain",
          "spinHook",
          "spinMode"
        ]
      },
      "formula": "Δ = r²−2Mr+a²      R̃ = (r²+a²−aλ)²−Δ(λ−a)²      λ = (p×v)·ẑ      ṙ0 = ±√R̃(r0)/r0²",
      "related": [
        "phys-kerr-geodesic",
        "phys-kerr-d1",
        "render-module",
        "hooks-module",
        "tst-kerr-geodesic",
        "tst-spin-gate"
      ],
      "bullets": [
        "Uniform `uSpin` (= a*, 23º de `SCENE_UNIFORMS`) validado y despachado por `drawFrame` (`src/render/render.js`: [0, KERR_A_STAR_MAX], `uHorizonR = r_h(a*)` con a*=0 ⇒ RS exacto); rama GLSL explícita `if (uSpin > 0.0)` (sin mix): a*=0 ejecuta la rama cartesiana Schwarzschild/newtoniana original bit-idéntica. `kerrRdd`/`kerrPhid` son espejos 1:1 de `photonStateKerr` (guard Δ ≤ 0 ⇒ 0).",
        "Rama Kerr: integración RK4 propia en (ri, φ, ṙ) con λ = (p×v)·ẑ congelado y condición nula exacta ṙ0 = ±√R̃(r0)/r0²; φ y z acumulados; fuera del plano, transporte axial D1 (z̈ = 0, velocidad axial congelada); reconstrucción cartesiana (pos, vel) para disco, captura (`r < uHorizonR`), escape y cielo.",
        "Diseño rechazado por medición: proyección cartesiana con λ congelado (`r²φ̇` no se conserva en Kerr; ΔminR 0.09–0.38 vs `tracePhotonRayKerr`). Anclas medidas a a*=0.999 (r0=20): minR pro 10.094 vs ret 9.566; λ_crit+ = +2.078 vs λ_crit− = −6.998; dt adaptativo del shader validado sin sub-pasos (ΔminR ≤ 0.0016 vs dt=0.002).",
        "`uDiskIn = DISK_INNER_R` para todo spin (fix T20.4b): el ancla ISCO_pro(a*) en a*→1 metía el pico NT (49/36)·rIn dentro de la sombra y enfriaba el anillo visible r∈[6,24] a ~1.2–3 kK (cola Wien ⇒ emisión visible ≈ 0; disco frac 0.0540→0.0000); el spin actúa sobre geodésica/sombra/horizonte y el borde ISCO se difiere al hito de física del disco (perfil Ṁ fijo).",
        "Hook `&spin=NNN` en `src/frontend/hooks.js` (entero 0–999 ⇒ a* = NNN/1000 clampeado a KERR_A_STAR_MAX; 13 hooks) y atributo `data-spin` publicado en el canvas (`spin` también viaja en el payload de export). Excepción de presupuesto documentada en T20.3: 4 archivos src por atomicidad del uniform (gl.js lanza si se declara sin referenciar en GLSL). La rama gravitomagnética inicial `a*·cross(2M·p/r⁵, v̂)` se midió ⊥-plano (Δ deflexión pro/retrógrado = 0 exacto en T20.4) y fue reemplazada en T20.4a."
      ],
      "tab": "shaders"
    },
    {
      "id": "shaders-module",
      "title": "shaders.js: fuentes GLSL canónicas (T3.4)",
      "tag": "GLSL",
      "status": "vigente",
      "source": {
        "file": "src/render/shaders.js",
        "lines": "1-570",
        "symbols": [
          "HASH_GLSL",
          "STAR_GLSL",
          "NEBULA_GLSL",
          "CAPTURE_GLSL",
          "DISK_GLSL",
          "PLANCK_BAND_GLSL",
          "DOPPLER_EM",
          "DOPPLER_EP",
          "planckBand",
          "planckBandJS",
          "dopplerMixJS",
          "hashStarJS",
          "nebulaJS",
          "vnoise3JS",
          "cloudDensityJS",
          "cloudDensity",
          "cloudOpacity",
          "diskCloudRho",
          "diskAdvPhase",
          "advPhaseJS",
          "hotspotField",
          "hotspotFieldJS"
        ]
      },
      "bullets": [
        "Fuente canónica GLSL del fondo estelar procedural (T3.4) + referencia JS. Módulo puro (A1: sin DOM/plataforma); el GLSL se consume como TEXTO. FS_SOURCE (main.js) se compone de HASH_GLSL/STAR_GLSL/NEBULA_GLSL/CAPTURE_GLSL/DISK_GLSL/NULL_ACCEL_GLSL (T14.2) + main().",
        "HASH_GLSL — hash13 (Dave Hoskins): hash 3D determinista sin texturas ni estado — compatible con A3 (sin RNG global ni estado oculto; el campo estelar es función pura de la dirección). smoothstep exige edge0 < edge1 (usar 1.0 - smoothstep(...) en vez de edge0 > edge1).",
        "STAR_GLSL: capa de estrellas por celda reescrita en T15.4 — visibilidad normalizada u ∈ [0,1] con umbral STAR_VIS_MIN (38% de celdas), radio y flujo por brillo, clase espectral M–B (roja→azul) y sin centelleo (en vacío no hay parpadeo atmosférico). Devolución lineal (puede exceder 1; desde T14.8 el compose ACES la comprime en RGBA16F sin recorte duro).",
        "NEBULA_GLSL (T5.2): nebulosa procedural sutil — value noise trilinear de 3 octavas sobre la dirección (hash13 con offset 71.0, sin textura ni estado — A3). Tinte frío→violeta según la densidad local; normalizado por la suma de amplitudes (componentes en [0,1]). Loop con bound compile-time (conservado tras T13.1).",
        "CAPTURE_GLSL (T5.3b): efectos de captura — warp radial de espaguetización + redshift del disco. uStretch/uRedshift = 0 en vuelo normal (el baseline del gate no cambia: la máscara solo cuenta rayos capturados y el warp se aplica al ndc antes del raymarching, sin alterar la captura en vuelo libre).",
        "DISK_GLSL (T14.4 → T15.2a–c → T15.9 → T16.2–T16.3 → T17.1–T17.3 → T19.1–T19.3; física completa en phys-disk-volume/phys-disk-particles/phys-planck-band-glsl/phys-disk-multitemp/phys-cloud-density/phys-cloud-coupling/phys-disk-advphase/phys-hotspot-field/phys-doppler-broad): perfil Novikov-Thorne T⁴ ∝ r⁻³(1−√(rIn/r)), factor relativista g = √(1−3M/r)/(1−Ω·b) con b firmado, I_obs = g⁴·I_em y color Planck band-integrado `planckBand(g·T(r))` (T16.2) con multi-temperatura radial Gauss–Legendre 3 del elemento resuelto (T16.3) y mezcla Doppler de 2 puntos en ln T sobre `Tb = g·tempQ` (T19.3: nodos `Tb·e^{∓σ}`, peso ½, σ = DOPPLER_SIGMA). Volumétrico T15.2a–c: slabDensity gaussiano con flaring, 6 sub-muestras del segmento RK4 al cruzar el slab, compositing frontal-trasero con transmitancia trans (`diskAcc += em·w·trans`, `trans *= exp(−w)`, cielo × trans) y sin recortes duros. T15.9 motas co-rotantes aditivas sobre turb (rejilla hash 2D escasa en q, kernel smoothstep compacto con vecindario 3×3; T15.9b fix de tiles). T17: `cloudDensity` (domain-warp + ridged fbm 3 octavas + smoothstep calibrado, T17.1), `cloudOpacity(ρ)` piso 0.15 + `diskCloudRho` co-rotante (T17.2: w = κ·dens·cloudOpacity(ρ)·ds y emisión turb×op(ρ)×1.85 + pk), `diskAdvPhase` con cota tanh a π en rC=(49/36)·rIn (T17.3: límite t→0 kepleriano, espirales 2×fase). T19.1: `hotspotField(p, rIn, rOut, time)` — 5 gaussianas deterministas (`hash13` + HOTSPOT_SEED) co-rotantes vía `diskAdvPhase`, suma recortada a HOTSPOT_AMP, 0 fuera del anillo; T19.2: `hs` aditivo en `diskEmit` evaluado en `tRet` por el llamador (main.js).",
        "hashStarJS / nebulaJS / planckBandJS / cloudDensityJS / hotspotFieldJS / dopplerMixJS (+ vnoise3JS, advPhaseJS): mirrors JS de hash13, nebula, planckBand, cloudDensity, hotspotField y la mezcla Doppler — fract(x) = x − floor(x); misma matemática del value noise trilinear y hash en float64; planckBandJS comparte la cuadratura horneada y los guards del GLSL (ancla numérica en tests/shaders.test.mjs); cloudDensityJS replica domain-warp/ridged/smoothstep (rango, fronteras, determinismo, ancla estadística en anillo); hotspotFieldJS/advPhaseJS replican el campo de hotspots y diskAdvPhase (determinismo/rango/co-rotación); dopplerMixJS replica la mezcla 2 puntos (σ=0 exacto al mirror planckBandJS). Referencia de comportamiento (determinismo/rango), NO bit-exacto con el float32 de la GPU."
      ],
      "tab": "shaders"
    },
    {
      "id": "plat-main-glsl",
      "title": "main.js: fuente GLSL compuesta",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "40-152",
        "symbols": [
          "FS_SOURCE",
          "fsMain",
          "uniformDecls",
          "sPrev",
          "tRet"
        ]
      },
      "bullets": [
        "Composición de fuentes canónicas (shaders.js): declaraciones de uniforms derivadas de SCENE_UNIFORMS (render.js) — la spec del pipeline y el GLSL no pueden derivar (una declaración ausente ⇒ localización null ⇒ set() aborta con mensaje explícito).",
        "Raymarching null: el loop lleva bound compile-time (exigencia GLSL ES 1.0); el budget efectivo lo marca el uniform uSteps con break.",
        "Fondo: capa lensada (dirección de escape, T3.4) + capa no lensada con parallax (dirección inicial; la traslación de cámara la deriva, T5.2) + nebula sutil.",
        "La máscara de sombra solo cuenta rayos capturados: el fondo no altera la medición del gate.",
        "Loop volumétrico T17.2/T17.4/T19.2: por sub-muestra del slab, `rho = diskCloudRho(sp, uDiskIn, uDiskOut, uTime)`, `hs = hotspotField(sp, uDiskIn, uDiskOut, tRet)`, `diskEmit(..., ds, rho, hs)` y `w = κ·dens·cloudOpacity(rho)·ds`; la fase de muestreo usa `jit = hash13(vec3(gl_FragCoord.xy, 7.7))` con `(j+jit)/DISK_VOL_SAMPLES` (anti-banding determinista, orden de compositing preservado).",
        "Retardo de tiempo de vuelo (T19.2): `float sPrev = 0.0` en la cámara; cada paso RK4 suma `sPrev += length(pos - pPrev)`; por sub-muestra `tRet = uTime - (sPrev + frac * segLen)` (c=1, aproximación euclidiana etiquetada) alimenta solo la variabilidad de hotspots; `uTime` sigue sin cambios (sin uniform nuevo)."
      ],
      "tab": "shaders"
    },
    {
      "id": "plat-aa-quality",
      "title": "Dither IGN + supersampling 2×2 opt-in (T15.5a/b)",
      "tag": "post-proceso",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "295-377",
        "symbols": [
          "COMPOSITE_FS",
          "AA_SUPERSAMPLE_DEFAULT",
          "AA_SUPERSAMPLE_MAX"
        ]
      },
      "bullets": [
        "T15.5a — dither determinista contra banding: ruido interleaved-gradient `fract(52.9829189·fract(0.06711056x + 0.00583715y))` centrado ±0.5/255 tras ACES y antes de cuantizar a 8 bits; sin término temporal ⇒ capturas reproducibles.",
        "T15.5b — `&aa=2` escala el FBO de escena 2× (clamp `AA_SUPERSAMPLE_MAX`); el compose promedia el bloque 4-texel (rgb + alpha de sombra ⇒ bordes fraccionarios, bloom suprimido con suavidad).",
        "Default `AA_SUPERSAMPLE_DEFAULT = 1` gate-safe; `uSceneTexel`/`uAA` viven en el pipeline de compose (no tocan `SCENE_UNIFORMS`); la sonda de máscara normaliza `data-shadow-left/right` a píxeles de canvas (`aaScale`).",
        "Telemetría `data-frame-ms` (lado de sumisión); coste medido en SwiftShader ~2.9× (aa=1 955 ms vs aa=2 2760 ms a 780×580) ⇒ el 2× queda opt-in."
      ],
      "tab": "shaders"
    },
    {
      "id": "phys-null-rk4",
      "title": "Raymarching null: RK4 de 4 etapas + paso adaptativo (T14.2)",
      "tag": "fotones",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "33-95",
        "symbols": [
          "NULL_ACCEL_GLSL",
          "fsMain"
        ]
      },
      "formula": "a⃗ = −3M·b²·r⃗/r⁵      dt = clamp(0.04·r, 0.01, 0.5)",
      "related": [
        "phys-photon-geodesic",
        "phys-photon-trace",
        "phys-photon-ring"
      ],
      "bullets": [
        "El raymarching del shader integra la MISMA geodésica nula que gravity.js: b² congelado al inicio del rayo (contrato photonAccelB2) y aceleración en el helper puro GLSL nullAccel(p, h2).",
        "RK4 clásico de 4 etapas (k1..k4 con b² congelado) — reemplaza al Euler semi-implícito de paso fijo uDt = 0.0625, que perdía precisión cerca de 3M (bug #3 del Hito 14).",
        "Paso adaptativo dt = clamp(RENDER_DT_COEFF·r, RENDER_DT_MIN, RENDER_DT_MAX) = clamp(0.04·r, 0.01, 0.5): pasos grandes lejos, finos cerca de la esfera de fotones. El uniform uDt se retira (24→23 uniforms; deriva del contrato pineada en render.test/main.test).",
        "Loop acotado en compile-time (512) + budget por rayo uSteps (gate &steps); captura en r < uHorizonR; escape en r > uEscapeR = 45M con velocidad radial > 0 (T14.1/B11: ≥ DISK_OUTER_R = 24M para no cortar el rayo antes del disco/arcos).",
        "La máscara de sombra no cambia: el borde del gate sigue anclado al criterio analítico de b_crit ±3 px (T14.2: métricas idénticas al baseline)."
      ],
      "tab": "shaders"
    },
    {
      "id": "phys-disk-jitter",
      "title": "Jitter estratificado determinista por píxel en el raymarch (T17.4)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "78-98",
        "symbols": [
          "fsMain",
          "jit",
          "diskCloudRho",
          "diskEmit"
        ]
      },
      "formula": "t_j = (j + jit) / DISK_VOL_SAMPLES      jit = hash13(vec3(gl_FragCoord.xy, 7.7)) ∈ [0,1)",
      "related": [
        "phys-disk-volume",
        "phys-disk-advphase",
        "tst-disk-contrast"
      ],
      "bullets": [
        "En `fsMain` cada píxel desplaza la fase de las 6 sub-muestras del segmento en el slab con `jit = hash13(vec3(gl_FragCoord.xy, 7.7))`: `sp = mix(pPrev, pos, (j+jit)/6)`; sustituye el midpoint fijo `(j+0.5)/6`.",
        "Determinista por píxel (A3: hash13 sin estado ni tiempo) ⇒ rompe el banding entre píxeles vecinos sin aumentar `DISK_VOL_SAMPLES` ni coste; capturas reproducibles.",
        "Orden de compositing preservado: t_j = (j+jit)/N estrictamente creciente en (0,1) (estratos completos sin solapamiento; ancla 200 píxeles con `hashStarJS`, tests bloque 10).",
        "Sin ruido temporal ni histograma estocástico: el jitter es espacial fijo por píxel y no altera la máscara de sombra (alpha = captured)."
      ],
      "tab": "shaders"
    },
    {
      "id": "phys-bloom-peaks",
      "title": "Bloom por picos: umbral 0.90 + strength 0.40 (T17.5)",
      "tag": "post-proceso",
      "status": "vigente",
      "source": {
        "file": "src/physics/config.js",
        "lines": "80-86",
        "symbols": [
          "HDR_BLOOM_THRESHOLD",
          "HDR_BLOOM_KNEE",
          "HDR_BLOOM_STRENGTH",
          "HDR_EXPOSURE"
        ]
      },
      "formula": "compose = aces((hdr + strength·bloom)·exposure)      threshold = 0.90      strength = 0.40      exposure = 2.0",
      "related": [
        "phys-disk-nt",
        "shaders-module",
        "plat-aa-quality"
      ],
      "bullets": [
        "Config-only (T17.5): `HDR_BLOOM_THRESHOLD` 0.75 → 0.90 y `HDR_BLOOM_STRENGTH` 0.55 → 0.40; `HDR_EXPOSURE = 2.0` y ACES (Narkowicz) intactos, al igual que `HDR_BLOOM_KNEE=0.35`, `SCALE=2`, `SIGMA=2.2`.",
        "Extracción solo de picos (umbral alto) y adición contenida: el detalle interno del disco (grumos/voids/filamentos T17.1–T17.2) queda legible y el halo controlado; el bloom sigue suprimido dentro de la sombra por la alpha del FBO (T14.8).",
        "Consumo sin cambios en `src/frontend/main.js`: `brightPipeline.set('uThreshold', HDR_BLOOM_THRESHOLD)` y `composePipeline.set('uStrength', HDR_BLOOM_STRENGTH)`; pipeline, uniforms y shaders sin tocar.",
        "Historia: los valores previos 0.75/0.55 (T14.8) difuminaban el núcleo del disco con `HDR_EXPOSURE=2.0` + ACES."
      ],
      "tab": "shaders"
    },
    {
      "id": "phys-disk-volume",
      "title": "Disco volumétrico 3D con transferencia radiativa (T15.2a–c)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/shaders.js",
        "lines": "282-509",
        "symbols": [
          "DISK_GLSL",
          "slabDensity",
          "swirl3",
          "vnoise3",
          "diskEmit",
          "cloudOpacity",
          "diskAdvPhase",
          "hotspotField",
          "DISK_H_SCALE",
          "DISK_KAPPA",
          "DISK_VOL_SAMPLES",
          "DISK_ZMAX"
        ]
      },
      "related": [
        "phys-disk-g",
        "phys-disk-nt",
        "phys-cloud-density",
        "phys-cloud-coupling",
        "phys-disk-advphase",
        "phys-disk-jitter",
        "phys-hotspot-field",
        "phys-time-delay",
        "phys-doppler-broad"
      ],
      "bullets": [
        "Slab volumétrico con flaring: `slabDensity(z, r, rIn, hScale) = exp(−2(z/H)²)` con `H = hScale·sqrt(max(r/rIn, 1))`; densidad → 0 en los bordes (corte gaussiano suave). Config: `DISK_H_SCALE = 0.3`, `DISK_KAPPA = 3`, `DISK_VOL_SAMPLES = 6`, `DISK_ZMAX = 3.5·H(rOut)`.",
        "En `fsMain` el cruce del plano `z = 0` se sustituye por 6 sub-muestras del segmento RK4 (con jitter estratificado por píxel, T17.4) cuando el tramo cruza la cota `|z| ≤ DISK_ZMAX`; peso `w = κ·dens·cloudOpacity(ρ)·ds` con `ρ = diskCloudRho(sp, ..., uTime)` (T17.2) y `hs = hotspotField(sp, ..., tRet)` en tiempo retardado (T19.2, phys-time-delay) — la misma densidad de nube modula emisión y absorción (auto-oclusión), y `hs` entra aditivo en `diskEmit`.",
        "Compositing frontal-trasero: `diskAcc += em·w·trans` y `trans *= exp(−w)` (transmitancia inicial 1.0; S·dτ·e^−τ). Con ρ≡1, `cloudOpacity(1)=1` reproduce exactamente el compositing T15.2b. El cielo se multiplica por `trans` (`sky * trans + diskAcc`): el slab frontal ocluye las estrellas de fondo. En captura `color = diskAcc`: la emisión del disco frontal atraviesa la sombra.",
        "Estructura vertical y turbulencia 3D: `vnoise3` (value noise trilineal, 8 esquinas hash13) + `swirl3` (fbm 2 octavas 3D) para el remolino grande con variación en z; detalle fino `fbm2` cizallado en z; campo de nubes `cloudDensity` (domain-warp + ridged fbm 3 octavas + smoothstep, T17.1) sobre el marco co-rotante.",
        "Ondas espirales con fase acotada (T17.3): `sin(2φ − 2·diskAdvPhase(r, rIn, t) + 5·ln r)`, conduce en t→0 a la fase kepleriana previa `2φ − 12·r^(−3/2)·t + 5·ln r` sin enrollado ilimitado; marco co-rotante sin costura en φ.",
        "Sin recortes duros: fuera `min(em, 0.96)` y `min(diskAcc, 0.96)`; el tone mapping ACES del compose comprime el HDR."
      ],
      "tab": "shaders"
    },
    {
      "id": "phys-disk-particles",
      "title": "Motas co-rotantes del disco (T15.9 · T15.9b)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/shaders.js",
        "lines": "358-421",
        "symbols": [
          "diskEmit",
          "PARTICLE_SCALE",
          "PARTICLE_OCC",
          "PARTICLE_RADIUS",
          "PARTICLE_AMP"
        ]
      },
      "related": [
        "phys-disk-volume",
        "phys-cloud-coupling",
        "phys-disk-advphase"
      ],
      "bullets": [
        "Motas discretas advectadas en el marco co-rotante cartesiano `q = R(diskAdvPhase(r, rIn, t))·p.xy` que computa `diskEmit` (T17.3: fase acotada, límite t→0 = rotación kepleriana `6·Ω(r)·t`; sin costura en φ).",
        "Rejilla hash 2D escasa en `q` (`PARTICLE_SCALE = 2.5`, `PARTICLE_OCC = 0.06`, hash13 con offset 11.3; sin capa en z — el espesor lo da el slab): cada celda ocupada alberga una mota con offset aleatorio dentro de la celda (`hash13` con offsets 47.13 y 83.77) y radio `PARTICLE_RADIUS = 0.42` (< 0.5 celdas).",
        "Kernel `smoothstep(PARTICLE_RADIUS, 0.0, dist)` de soporte compacto: se anula en `dist >= r_p` (⇒ sin tiles cuadrados); se suman las 9 celdas del vecindario 3×3 (loop `k=0..8`, offsets `k%3−1`, `k/3−1`) porque el soporte cruza los bordes de celda.",
        "Aditiva sobre la emisión de turbulencia (`I = g⁴·(turb·cloudOpacity(ρ)·1.85 + PARTICLE_AMP·pk)·outer·gain`, `PARTICLE_AMP = 0.8`; T17.2 no modula `pk`); mismos factores g⁴/shape/outer; color Planck local (`g·temp`) ⇒ asimetría Doppler y cutoff físico correctos.",
        "Ópticamente delgada: no toca `trans` (solo modifica la emisión). Constantes en config.js inyectadas compile-time (`toFixed`; reglas A3/A4, sin uniforms nuevos).",
        "Estado: T15.9b aplicado (fix de los tiles cuadrados del kernel T15.9; plan `docs/plans/2026-12-15-fix-particulas-disco.md`)."
      ],
      "tab": "shaders"
    },
    {
      "id": "cam-module",
      "title": "camera.js: cámara dinámica pura (T4.7a)",
      "tag": "cámara",
      "status": "vigente",
      "source": {
        "file": "src/render/camera.js",
        "lines": "1-185",
        "symbols": [
          "lookAt",
          "createCamera",
          "updateCamera",
          "projectToScreen"
        ]
      },
      "bullets": [
        "Estado congelado {mode, pos, basis}; updateCamera(state, frame, snapshot, dt) → estado nuevo congelado. Capa pura (A1): sin DOM ni GPU; solo lectura del snapshot del sim.",
        "Modo 'ship': chase con amortiguación exponencial (factor 1−exp(−CAM_DAMP·dt)) hacia el punto radial por detrás de la nave (ship.pos − r̂·CAM_FOLLOW_DIST); la base mira a la nave (lookAt) con mundo CAM_WORLD_UP.",
        "Orbit-aim (T15.8b): estado aimX/aimY (offset de puntería px-equivalente) acumulado por mouseDX/DY + flechas·CAM_KEY_RATE·dt; la base ship es rotateBasis sobre lookAt(pos, shipPos) con pitch acotado CAM_AIM_PITCH_MAX = 1.55 rad; el aim persiste entre frames y se propaga al modo free.",
        "Modo 'free': traslación en el plano de la cámara (thrustForward/thrustLeft/thrustUp del frame, ∝ dt·CAM_MOVE_SPEED) + rotación por deltas de ratón MÁS flechas (dx = mouseDX + camYaw·CAM_KEY_RATE·dt, dy = mouseDY + camPitch·CAM_KEY_RATE·dt; T11.2b — flechas como control redundante de cámara) con re-ortogonalización de la base tras cada rotación (deriva numérica acotada). La validación finita del frame exige camYaw/camPitch.",
        "La conmutación (flanco cameraToggle) sólo opera en fase flying: fuera de ella es no-op (el flanco ya fue drenado por buildFrame; no se re-encola).",
        "Convención de signos: mouseDX > 0 mira a la DERECHA de la base actual; mouseDY > 0 mira ABAJO. La base es column-major [right|up|fwd] (direcciones mundo), idéntica a la spec uCamBasis del shader.",
        "lookAt(pos, target, up): base column-major mira de pos hacia target con mundo up. Aborta si pos∥up (right degenerada). Exportada para tests y reutilización. Canonicalización -0 → 0 (convención del oráculo) en products/cross con componentes nulos.",
        "createCamera(mode, pos): estado inicial congelado; mode ∈ {ship, free}, pos default CAM_POS.",
        "updateCamera: frame = buildFrame(input) (niveles + flancos + deltas de ratón), snapshot = simSnapshot(sim) (solo lectura), dt = segundos de sim del frame (≥ 0; con dt=0 la amortiguación y la traslación son no-op y sólo se aplica la rotación de ratón). Devuelve estado nuevo congelado.",
        "Rotación de Rodrigues de v alrededor del eje unitario k por ángulo a; pitch alrededor del right (eje right = fwd×up, cuyo signo invierte).",
        "projectToScreen(pos, camPos, basis, focal, aspect) (T12.2a): inversa EXACTA de la convención de proyección de fsMain (vel ∝ right·ndc.x + up·ndc.y + fwd·focal con ndc.x escalado por aspect) ⇒ {u, v ∈ [0,1] (0,0 = esquina sup-izq), front = cz > 0}. Capa pura; fail-fast focal/aspect > 0, basis mat3 finito, pos/camPos vec3. Tests de consistencia inversa con el mapa directo del shader a 1e-12."
      ],
      "tab": "camara-look"
    },
    {
      "id": "plat-black-bg",
      "title": "Fondo negro real y máscara por alpha de FBO (T15.1)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "477-554",
        "symbols": [
          "publishMask"
        ]
      },
      "bullets": [
        "Fuera el lift `vec3(0.02, 0.024, 0.06)` del fondo: cielo negro puro (sin tinte azul).",
        "`publishMask` mide la sombra por la ALPHA de la máscara del FBO de escena (FLOAT en RGBA16F; UNSIGNED_BYTE en el fallback RGBA8): el proxy de color \"píxeles casi negros\" queda inválido con el cielo negro; bg-max/disk-lit siguen saliendo del canvas post-compose.",
        "T17.6 añade la métrica aditiva `data-disk-contrast` en la vista `&disk=1`: p99−p50 de luminancia de píxeles encendidos por histograma entero de 256 bins (determinista, sin sort) — ver tst-disk-contrast.",
        "Fuera `starLayerPar` y `STAR_BG_DEPTH`/`uStarBgDepth` del pipeline (20 uniforms en T15.1): las estrellas a distancia infinita no tienen parallax observable (auditoría B2).",
        "Escasez estelar `step(0.78, mag)` (22% de celdas encendidas) y `NEBULA_STRENGTH = 0.0` (B3: banda galáctica apagada por defecto)."
      ],
      "tab": "camara-look"
    },
    {
      "id": "plat-stars-spectral",
      "title": "Estrellas espectrales M–B sin centelleo (T15.4)",
      "tag": "GLSL",
      "status": "vigente",
      "source": {
        "file": "src/render/shaders.js",
        "lines": "15-36",
        "symbols": [
          "STAR_GLSL",
          "starLayer",
          "STAR_VIS_MIN",
          "STAR_SIZE_MIN",
          "STAR_SIZE_MAX",
          "STAR_AMP_MIN"
        ]
      },
      "bullets": [
        "Visibilidad normalizada `u ∈ [0, 1]` por hash de celda (`vis = hash13(cell + 3.0)`); umbral `STAR_VIS_MIN = 0.62` (38% de celdas encendidas = escasez tipo Example.webp).",
        "Radio por brillo: brillantes compactas 0.022–0.09 celdas (`STAR_SIZE_MAX − (MAX−MIN)·u`); flujo por brillo `STAR_AMP_MIN + (1−MIN)·u` (tenues tenues).",
        "Clase espectral por u: M roja → K → G blanca → A → B azul (cadena mix/smoothstep).",
        "Retirado el centelleo de T11.4 (`tw`/`sin(uTime)`): en vacío no hay centelleo atmosférico (sin parpadeo arbitrario).",
        "Constantes en config.js inyectadas compile-time (`toFixed`; reglas A3/A4, 20 uniforms en T15.4)."
      ],
      "tab": "camara-look"
    },
    {
      "id": "plat-compare-toggles",
      "title": "Toggles de comparación uLens/uGrav (T15.6b)",
      "tag": "render",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "38-46",
        "symbols": [
          "NULL_ACCEL_GLSL",
          "SCENE_UNIFORMS",
          "drawFrame"
        ]
      },
      "formula": "uGrav=1: a⃗ = −3M·b²·r⃗/r⁵ (GR)      uGrav=0: a⃗ = −M·r⃗/r³ (newtoniana/Soldner)",
      "bullets": [
        "Uniforms `uLens`/`uGrav` (spec de escena 20→22; `drawFrame` valida 0/1 estricto, default 1 = canónico).",
        "Rama GLSL en `nullAccel` (GR exacta contrato gravity.js vs newtoniana/Soldner con desviación visible a la mitad) y en el muestreo del cielo (`uLens=1` dirección final lensada; `uLens=0` dirección inicial rectilínea; sombra y disco siguen la geodésica en ambos modos).",
        "Ramas `if` explícitas, no `mix`: el default queda bit-idéntico (mix IEEE podría voltear el signo de componentes ±0 y cascarse por RK4).",
        "Estado `lensMode`/`gravMode` + `data-lens`/`data-grav` declarados ANTES del path de sonda (TDZ) y publicados en el canvas; flancos KeyL/KeyG en input.js."
      ],
      "tab": "camara-look"
    },
    {
      "id": "plat-main-visual-time",
      "title": "main.js: reloj visual del disco visualTime — fix U1 (T22.1b)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "527, 694-700, 749-752, 994-996, 1038-1043",
        "symbols": [
          "visualTime",
          "renderFrame",
          "elapsed",
          "loop"
        ]
      },
      "related": [
        "plat-main-free-cam",
        "plat-main-loop",
        "phys-time-delay",
        "tst-gates"
      ],
      "bullets": [
        "T22.1b (fix U1 P0 reportado por el usuario): reloj visual del disco `visualTime` separado del estado de la nave. `uTime` se alimenta de `visualTime` en `renderFrame`; avanza con wall clock acotado (`Math.min(elapsed, MAX_TICKS_PER_FRAME·DT_SIM)`) mientras `!paused` y el panel está cerrado (el guard del loop retorna antes), independiente de `cam.mode` y de la fase — free (sin ticks) y captured (`simTime` congelado) dejan de congelar `uTime`; al pasar a ship no hay salto porque el reloj nunca dejó de correr.",
        "Síntoma/causa: con la cámara libre por defecto (T22.1) no hay ticks y `simTime` no avanza, por lo que el disco quedaba estático al arrancar. El path de sonda fija `visualTime = sim.state.simTime` (determinismo por ticks del gate: `uTime = 30/120` con `&probe=30`).",
        "Clamp `elapsed = Math.max(0, (now − last)/1000)`: el primer timestamp rAF de Chromium puede ser anterior al `performance.now()` de evaluación del script (vsync) ⇒ elapsed negativo ⇒ `visualTime < 0` ⇒ la validación `time ≥ 0` de `drawFrame` abortaba y mataba el loop (crash real detectado en headless vía consola tras el fix original).",
        "Tests en `tests/main.test.mjs` (sin archivo nuevo): free ⇒ `uTime` progresa con wall clock y respeta el tope por frame; pausa (KeyP) congela; sonda `&probe=30` ⇒ `uTime = 30/120`; regresión de elapsed negativo con `perfNow` inyectable en `runMain`. Verificación: verify 30 suites + oráculo 12/212; gates bit-idénticos; navegador real con loop limpio y 0 errores de consola."
      ],
      "tab": "camara-look"
    },
    {
      "id": "tst-gates",
      "title": "Gates browser headless (T3.2/T6.5)",
      "tag": "gates",
      "status": "cerrado",
      "source": {
        "file": "tools/browser-check.sh"
      },
      "bullets": [
        "Brave/Chrome headless sobre file:// + ?probe=N; exit 0 solo sin errores de consola + data-ready + data-glsl-log vacío.",
        "Hito 17: 780×580 sombra frac=0.0401 (bit-idéntica), borde [324,455] ≈ analítico ±3 px, disco=0.5380, contraste=0.5765. 1080p: frac=0.0347, borde [819,1100], disco=0.5152, contraste=0.5765.",
        "Hito 19 (variabilidad temporal): 780×580 sombra frac=0.0401 (bit-idéntica), borde [324,455], disco=0.5382; 1080p frac=0.0347, borde [819,1100], disco=0.5154; contraste ≥ piso 0.40 en ambos; gates exit 0.",
        "Hito 22 (panel + cámara libre + reloj visual): 780×580 y 1080p bit-idénticos al baseline (frac=0.0401/0.0347, borde [324,455]/[819,1100], disco=0.5382/0.5154) con el panel montado y cerrado; Run 5 spin ratio L/R=3.58/3.54 intacto; `?panel=1` en Brave abre `data-panel=\"1\"` con 0 errores de consola; verify 30 suites + oráculo 12/212.",
        "Histórico: Hito 15/16 daba disco=0.5500 (780×580) y 0.5228 (1080p); la cobertura cambió con la opacidad de nube T17.2 (dentro de [0.30, 0.85]) y el gate añadió data-disk-contrast [0.40, 0.95] (T17.6, tst-disk-contrast)."
      ],
      "tab": "gates"
    },
    {
      "id": "tst-disk-contrast",
      "title": "Contraste de disco en el gate: p99−p50 de luminancia (T17.6)",
      "tag": "gates",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "477-513",
        "symbols": [
          "publishMask",
          "hist",
          "data-disk-contrast"
        ]
      },
      "formula": "contrast = (p99 − p50) / 255      hist ∈ N^256 de luminancia max(R,G,B) de píxeles encendidos (m > 8)",
      "related": [
        "plat-black-bg",
        "phys-cloud-density",
        "phys-disk-jitter",
        "tst-gates"
      ],
      "bullets": [
        "`publishMask` (vista `&disk=1`): histograma entero de 256 bins sobre luminancia `max(R,G,B)` de píxeles encendidos (`m > 8`); percentiles p50 (acumulado > half) y p99 (`top = lit − max(1, floor(lit/100))`) por acumulación sin sort; publica `data-disk-contrast = (p99−p50)/255` con 4 decimales. Determinista (A3) y aditivo a `data-disk-frac`/`data-bg-max`/`data-shadow-*`.",
        "Gate (`tools/browser-check.sh`): `data-disk-contrast` obligatorio en el run disk, rango `[CONTRAST_MIN, 0.95]` con `CONTRAST_MIN` default 0.40 (override por env; baseline medido 0.5765 en 780×580 y 1080p). Ancla de nitidez: un disco difuminado pre-T17 cae bajo el piso; grumos/voids/filamentos lo suben.",
        "No relaja ni sustituye checks existentes: sombra bit-idéntica (frac=0.0401 780×580 / 0.0347 1080p), disco 0.5380/0.5152 en [0.30, 0.85], steps=1≈0. Solo añade el atributo y su validación.",
        "Línea base T17.2 previa: disco 0.5383/0.5153; T17.5/T17.6 gates verdes en 780×580 y 1080p (captura con nubes/filamentos reconocibles)."
      ],
      "tab": "gates"
    },
    {
      "id": "tst-hito19-visual",
      "title": "Cierre visual Hito 19: variabilidad temporal y gates (T19.4)",
      "tag": "gates",
      "status": "vigente",
      "source": {
        "file": "tools/browser-check.sh",
        "lines": "157-194",
        "symbols": [
          "DISK_FRAC",
          "DISK_CONTRAST",
          "DISK_SHOT_URL",
          "SHOT_URL"
        ]
      },
      "related": [
        "tst-gates",
        "tst-hito19-anchors",
        "phys-hotspot-field",
        "phys-time-delay",
        "phys-doppler-broad"
      ],
      "bullets": [
        "Gates headless 780×580 y 1080p exit 0: sombra bit-idéntica al baseline (`data-black-frac` 0.0401 / 0.0347), cobertura de disco 0.5382 / 0.5154 en [0.30, 0.85], contraste ≥ piso 0.40, 0 errores de consola, `data-ready=\"1\"` y `data-glsl-log=\"\"`.",
        "Evidencia visual de variabilidad temporal: capturas `.browser-tmp/shot-disk.png` (vista `&disk=1`) y `.browser-tmp/shot.png` con probes distintos (`?probe=N` ⇒ `simTime`/`uTime` distinto ⇒ fases de hotspots distintas en `tRet`); misma semilla y mismo tiempo ⇒ PNG idéntico (deterministas, A3).",
        "Sombra/máscara bit-idéntica: `hs` (T19.2) y la mezcla Doppler (T19.3) son aditivos a la emisión `I`; no tocan opacidad, transmitancia ni `alpha = captured`.",
        "Coste medido del stencil Doppler: 2× `planckBand` por nodo (780×580 9.4→12.1 s; 1080p 41→54 s wall), dentro del budget de gate.",
        "Límites del hito: jet OMITIDO (Kerr habilitado por el Hito 20, cerrado 2026-12-16; el jet sigue fuera de alcance, hito posterior); GRMHD permanece como Hito 18 al final de la cola."
      ],
      "tab": "gates"
    },
    {
      "id": "tst-spin-gate",
      "title": "Gate browser Run 5: asimetría de sombra y disco bajo spin (T20.4b)",
      "tag": "gates",
      "status": "vigente",
      "source": {
        "file": "tools/browser-check.sh",
        "lines": "198-250",
        "symbols": [
          "SPIN_DOM",
          "SFRC",
          "SDFRC",
          "SCY",
          "SPIN_SUM"
        ]
      },
      "related": [
        "plat-kerr-shader",
        "phys-kerr-d1",
        "tst-gates",
        "tst-kerr-geodesic"
      ],
      "bullets": [
        "Run 5 (`?probe=N&spin=999&disk=1&cam=free&campos=26,0,0`): sombra frac ∈ [0.004, 0.025] (medido 0.0094 en 780×580 / 0.0081 en 1080p), |cy| ≤ 0.02 (−0.0023/−0.0011), ratio semi-extensión L/R ∈ [2.5, 5.0] (3.58/3.54) con lado progrado 0.30–0.55×HW0 y retrógrado 1.15–1.70×HW0 (HW0 = semi-ancho del borde a=0 del run 1); bordes ≈ λ_crit± (Δ ≤ 2 px).",
        "Guardia de regresión T20.4b: disco visible bajo spin frac ∈ [0.015, 0.035] (medido 0.0246/0.0214) — el ancla ISCO_pro de T20.3 daba 0.0000 por enfriamiento Wien; `uDiskIn = DISK_INNER_R` fijo. Valida `data-spin=\"0.999\"`, `data-ready=\"1\"` y `data-glsl-log=\"\"`.",
        "El default a*=0 NO se relaja: gate verde bit-idéntico al baseline (sombra 0.0401/0.0347, borde ±3 px, disco 0.5382/0.5154). Evidencia: `.browser-tmp/shot-spin.png` (PNG con magic válido)."
      ],
      "tab": "gates"
    }
  ]
});
