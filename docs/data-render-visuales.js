// data-render-visuales.js — tema Render y visuales (esquema v2, 100% offline).
// Contenido migrado 1:1 desde los data files previos (2026-12-16): GPU, shaders,
// postFX, cámara, cielo/estrellas, toggles, gates visuales y curiosidad SwiftShader/ANGLE.
window.DOC_SITE.sections.push({
  "id": "sec-render-visuales",
  "group": "render-visuales",
  "navLabel": "Render y visuales",
  "icon": "◈",
  "accent": "#f472b6",
  "kicker": "src/render/ GPU · gpu, uniforms, wgsl, render, shaders (mirrors), cámara, postFX, gates visuales",
  "title": "Render y visuales",
  "desc": "Render WebGPU/WGSL: primitivas WebGPU (contexto/device, pipelines, bind groups, render targets rgba16float, readback), layout WGSL puro de uniforms, shaders WGSL modulares (escena Schwarzschild/Kerr, disco volumétrico, estrellas, nebulosa, captura) y post-proceso HDR (bright, blur separable, compose ACES/SSAA), cámara dinámica, mirrors JS float64 de referencia y gates visuales headless vía CDP + SwiftShader/Vulkan. Incluye la curiosidad histórica del bug SwiftShader/ANGLE en la LUT NT.",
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
      "title": "gl.js (retirado en W2): primitivas WebGL2 + FBOs (T3.1 → T13.1 → T14.8)",
      "tag": "GPU (histórico)",
      "status": "retirado",
      "bullets": [
        "Histórico (retirado en W2, commit a07d78c): capa WebGL2/GLSL ES 3.00 (getContext('webgl2'), compileShader/createProgram, quad a pantalla completa, uniformPipeline por localizaciones y framebuffers RGBA16F con fallback RGBA8). El archivo src/render/gl.js ya no existe: el runtime fue sustituido por src/render/gpu.js (WebGPU) y src/render/wgsl.js.",
        "Las métricas del gate se preservaron al migrar: sombra frac=0.0401, borde [324,455], disco 0.5380 y spin ratio 3.58 en 780×580; el atributo data-glsl-log fue reemplazado por data-wgsl-log.",
        "Los tests de la capa viven ahora en tests/render/gpu.test.mjs (primitivas WebGPU con stubs), tests/render/wgsl.test.mjs (estructura WGSL) y tests/render/shaders.test.mjs (mirrors JS float64); gl.test.mjs no existe desde W2.4."
      ],
      "tab": "shaders",
      "related": [
        "gpu-module",
        "wgsl-module",
        "tst-cdp-gate"
      ]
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
        "Capa de render por frame: recibe el pipeline de uniforms WebGPU (gpu.js) y una vista de solo lectura; arma los 23 uniforms de la escena raymarchada desde el snapshot del sim y los despacha vía drawFrame. CERO estado de juego: nunca muta el snapshot ni el sim (A1); sin DOM — el cableado de plataforma (main.js, T4.3/T4.5) inyecta canvas, resolución y modo de cámara.",
        "SCENE_UNIFORMS: spec de 23 uniforms de la escena (fuente única con el pipeline y con el struct WGSL: uniformPipeline y buildSceneWGSL usan uniformLayout de uniforms.js). Historia del conteo: 24 (T3.6) → 23 (T14.2: uDt fuera, paso adaptativo en el shader) → 20 (T14.3: uRingGain/uRingWidth/uPhotonR fuera) → 21 (T14.4: uBeaming fuera, uDiskTemp/uDiskGain entran) → 22 (T15.6b: uLens/uGrav entran) → 23 (T20.3: uSpin entra). uRedshift/uStretch/uTime llegan por view (nivel de captura T5.3b; tiempo de escena T11.3 — advección del disco); no viven en config.js porque son estado de frame, no constantes de escena.",
        "cameraBasis(camPos, worldUp): base de cámara column-major (right | up | forward, direcciones mundo; convención REP-103: forward = hacia el objetivo). Aborta si la posición es degenerada (paralela al up: base no definida). Canonicalización -0 → 0 (convención del oráculo): los cross products con componentes nulos generan -0; los uniforms se despachan canónicos.",
        "cameraFromSnapshot(snapshot, mode, freePos): posición de cámara según el modo — ship = posición de la nave en el snapshot; free = cámara libre (default CFG.CAM_POS). Solo lectura.",
        "frameSize(cssWidth, cssHeight, dpr): resolución de frame en píxeles de dispositivo — escala CSS por DPR con tope (RENDER_DPR_CAP). Enteros ≥ 1; aborta ante entradas inválidas.",
        "drawFrame(pipeline, view): arma los 23 uniforms de la escena vía pipeline.set (WebGPU, flush() en main.js) y deja la pasada de escena lista para dibujar; aquí se despacha todo vía pipeline para mantener el orden testeable. view: {camPos, basis?, width, height, steps?, diskView?, redshift?, stretch?, time?, lens?, grav?, spin?}. steps se clampea a [1, RENDER_STEPS_CAP] (bound compile-time del loop WGSL: 512 iteraciones con break por uSteps); diskView default 0 (composición completa); basis opcional (T4.7b), default = cameraBasis(camPos) (look-at al origen); time default 0 (patrón de disco estático), finito ≥ 0 (T11.3). lens/grav (T15.6b) con validación 0/1 estricta, default 1 = canónico. Nivel de captura [0,1] default 0 (vuelo normal, baseline intacto). El fondo es 100% lensado (T14.5): starLayer/nebula consumen normalize(vel) (dirección final del rayo tras la geodésica); la dirección inicial dir0 se eliminó (B15).",
        "Spin de Kerr (T20.3/T20.4b): `view.spin` se valida finito en [0, KERR_A_STAR_MAX] (default `KERR_A_STAR = 0`); despacha `uSpin`, `uHorizonR = spin === 0 ? RS : r_h(spin)` (rama explícita a*=0) y fija `uDiskIn = DISK_INNER_R` para todo spin — el ancla ISCO_pro(a*) en a*→1 metía el pico NT dentro de la sombra y enfriaba el anillo visible a ~1.2–3 kK (frac 0.0540→0.0000); el borde ISCO se difiere al hito de física del disco."
      ],
      "tab": "shaders",
      "related": [
        "gpu-module",
        "wgsl-module",
        "plat-main-webgpu",
        "plat-kerr-shader",
        "cam-module"
      ]
    },
    {
      "id": "plat-kerr-shader",
      "title": "Shader Kerr ecuatorial WGSL: uSpin y rama exacta (T20.3–T20.4a · W2)",
      "tag": "WGSL",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "327-483",
        "symbols": [
          "NULL_ACCEL_WGSL",
          "kerrRdd",
          "kerrPhid",
          "SCENE_FS_WGSL"
        ]
      },
      "formula": "\\begin{aligned}\n\\Delta&=r^2-2Mr+a^2,& \\tilde R&=(r^2+a^2-a\\lambda)^2-\\Delta(\\lambda-a)^2\\\\\n\\lambda&=(p\\times v)\\cdot\\hat{z},& \\dot r_0&=\\pm\\frac{\\sqrt{\\tilde R(r_0)}}{r_0^2}\n\\end{aligned}",
      "related": [
        "phys-kerr-geodesic",
        "phys-kerr-d1",
        "render-module",
        "hooks-module",
        "tst-kerr-geodesic",
        "tst-spin-gate"
      ],
      "bullets": [
        "Uniform `uSpin` (= a*, 23º de `SCENE_UNIFORMS`) validado y despachado por `drawFrame` (`src/render/render.js`: [0, KERR_A_STAR_MAX], `uHorizonR = r_h(a*)` con a*=0 ⇒ RS exacto); rama WGSL explícita `if (U.uSpin > 0.0)` (sin select/mix): a*=0 ejecuta la rama cartesiana Schwarzschild/newtoniana original bit-idéntica. `kerrRdd`/`kerrPhid` (NULL_ACCEL_WGSL) son espejos 1:1 de `photonStateKerr` (guard Δ ≤ 0 ⇒ 0).",
        "Rama Kerr (SCENE_FS_WGSL): integración RK4 propia en (ri, φ, ṙ) con λ = (p×v)·ẑ congelado y condición nula exacta ṙ0 = ±√R̃(r0)/r0²; φ y z acumulados; fuera del plano, transporte axial D1 (z̈ = 0, velocidad axial congelada); reconstrucción cartesiana (pos, vel) para disco, captura (`r < U.uHorizonR`), escape y cielo.",
        "Diseño rechazado por medición: proyección cartesiana con λ congelado (`r²φ̇` no se conserva en Kerr; ΔminR 0.09–0.38 vs `tracePhotonRayKerr`). Anclas medidas a a*=0.999 (r0=20): minR pro 10.094 vs ret 9.566; λ_crit+ = +2.078 vs λ_crit− = −6.998; dt adaptativo del shader validado sin sub-pasos (ΔminR ≤ 0.0016 vs dt=0.002).",
        "`uDiskIn = DISK_INNER_R` para todo spin (fix T20.4b): el ancla ISCO_pro(a*) en a*→1 metía el pico NT (49/36)·rIn dentro de la sombra y enfriaba el anillo visible r∈[6,24] a ~1.2–3 kK (cola Wien ⇒ emisión visible ≈ 0; disco frac 0.0540→0.0000); el spin actúa sobre geodésica/sombra/horizonte y el borde ISCO se difiere al hito de física del disco (perfil Ṁ fijo).",
        "Hook `&spin=NNN` en `src/frontend/hooks.js` (entero 0–999 ⇒ a* = NNN/1000 clampeado a KERR_A_STAR_MAX; 14 hooks) y atributo `data-spin` publicado en el canvas (`spin` también viaja en el payload de export). En W2 el shader vive en `src/render/wgsl.js` y `main.js` solo despacha `spinMode` al pipeline (ver plat-main-webgpu); `uSpin` se declara en SceneUniforms a partir de `SCENE_UNIFORMS`. La rama gravitomagnética inicial `a*·cross(2M·p/r⁵, v̂)` se midió ⊥-plano (Δ deflexión pro/retrógrado = 0 exacto en T20.4) y fue reemplazada en T20.4a."
      ],
      "tab": "shaders"
    },
    {
      "id": "shaders-module",
      "title": "shaders.js: mirrors JS float64 de referencia de los shaders WGSL (W2.4)",
      "tag": "WGSL/mirrors",
      "status": "vigente",
      "source": {
        "file": "src/render/shaders.js",
        "lines": "1-211",
        "symbols": [
          "planckBandJS",
          "dopplerMixJS",
          "cloudDensityJS",
          "hotspotFieldJS",
          "hashStarJS",
          "nebulaJS"
        ]
      },
      "bullets": [
        "Desde W2.4 `src/render/shaders.js` conserva SOLO mirrors JS en float64 de referencia (NO bit-exactos con el float32 de la GPU): `planckBandJS`, `dopplerMixJS`, `cloudDensityJS`, `hotspotFieldJS`, `hashStarJS`, `nebulaJS` (+ helpers privados `vnoise3JS`/`advPhaseJS`). Módulo puro sin DOM/GPU; no entra en dist/blackhole.js (solo lo consumen los tests).",
        "La fuente de verdad de los shaders es `src/render/wgsl.js` (WGSL): HASH_WGSL, STAR_WGSL, NEBULA_WGSL, CAPTURE_WGSL, PLANCK_BAND_WGSL, DISK_WGSL, NULL_ACCEL_WGSL, SCENE_FS_WGSL y post-proceso buildBrightWGSL/buildBlurWGSL/buildComposeWGSL. Las cadenas GLSL antiguas (HASH_GLSL/STAR_GLSL/NEBULA_GLSL/CAPTURE_GLSL/DISK_GLSL/PLANCK_BAND_GLSL/NULL_ACCEL_GLSL) se retiraron en W2 junto con gl.js.",
        "Anclas numéricas en `tests/render/shaders.test.mjs`: `planckBandJS` vs `spectrum.planckBandRGB(T, 400)` (tol ±0.01 en T ∈ [500, 30000] K), hue normalizado max=1 y monotonía R↓/B↑; `dopplerMixJS` con σ=0 idéntico a `planckBandJS` y finitud/varianza; `cloudDensityJS` con calibración estadística en el anillo (media, contraste, voids, grumos); `hotspotFieldJS` con rango [0, HOTSPOT_AMP], 0 fuera del anillo, co-rotación y determinismo; `hashStarJS`/`nebulaJS` con rango, determinismo y -0→0.",
        "Los pins estructurales de los shaders WGSL (funciones presentes, structs de uniforms, bindings, ausencia de tokens GLSL residuales, pesos de blur derivados de config) viven en `tests/render/wgsl.test.mjs`; la compilación real en Dawn/SwiftShader se valida en el gate browser (data-wgsl-log vacío)."
      ],
      "tab": "shaders",
      "related": [
        "wgsl-module",
        "gpu-module",
        "phys-disk-volume",
        "tst-hito19-anchors",
        "plat-main-webgpu"
      ]
    },
    {
      "id": "plat-main-glsl",
      "title": "main.js: antigua fuente GLSL compuesta (T4.3; retirada en W2)",
      "tag": "plataforma (histórico)",
      "status": "retirado",
      "bullets": [
        "Histórico (retirado en W2, commit a07d78c): main.js componía FS_SOURCE con HASH_GLSL/STAR_GLSL/NEBULA_GLSL/CAPTURE_GLSL/DISK_GLSL/NULL_ACCEL_GLSL + main(), derivaba declaraciones de uniforms de SCENE_UNIFORMS y contenía inline el raymarching, el disco volumétrico, el jitter y el retardo tRet (fsMain).",
        "Hoy la composición WGSL vive en `src/render/wgsl.js`: `buildSceneWGSL()` deriva `struct SceneUniforms` de `uniformLayout(SCENE_UNIFORMS)` e inyecta HASH_WGSL/STAR_WGSL/NEBULA_WGSL/CAPTURE_WGSL/DISK_WGSL/NULL_ACCEL_WGSL/SCENE_FS_WGSL; las 5 pasadas HDR y el readback viven en `src/frontend/main.js` (ver plat-main-webgpu).",
        "El loop volumétrico T17.2/T17.4/T19.2 conserva su lógica en SCENE_FS_WGSL: `sPrev`/`tRet`/`hs`, jitter `hash13(vec3(glFrag, 7.7))`, `ds = segLen / DISK_VOL_SAMPLES`; los pins de fuente se validan en tests/render/wgsl.test.mjs y los mirrors numéricos en tests/render/shaders.test.mjs."
      ],
      "tab": "shaders",
      "related": [
        "plat-main-webgpu",
        "wgsl-module",
        "shaders-module"
      ]
    },
    {
      "id": "plat-aa-quality",
      "title": "Dither IGN + supersampling 2×2 opt-in (T15.5a/b)",
      "tag": "post-proceso",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "513-596",
        "symbols": [
          "POST_VS_WGSL",
          "COMPOSE_SPEC",
          "buildComposeWGSL"
        ]
      },
      "bullets": [
        "T15.5a — dither determinista contra banding: ruido interleaved-gradient `fract(52.9829189·fract(0.06711056x + 0.00583715y))` centrado ±0.5/255 en `buildComposeWGSL` (WGSL) tras ACES y antes de cuantizar a 8 bits; sin término temporal ⇒ capturas reproducibles.",
        "T15.5b — `&aa=2` escala el FBO de escena 2× (clamp `AA_SUPERSAMPLE_MAX`); el compose promedia el bloque 4-texel (rgb + alpha de sombra ⇒ bordes fraccionarios, bloom suprimido con suavidad).",
        "Default `AA_SUPERSAMPLE_DEFAULT = 1` gate-safe; `uSceneTexel`/`uAA` viven en el pipeline de compose (`composePipe`, COMPOSE_SPEC) y no tocan `SCENE_UNIFORMS`; `applySceneScale`/`attachTargets` en main.js recrean el target de escena a `canvas.width*aaScale` × `canvas.height*aaScale` y la sonda normaliza `data-shadow-left/right` a píxeles de canvas (`aaScale`).",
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
        "file": "src/render/wgsl.js",
        "lines": "327-483",
        "symbols": [
          "NULL_ACCEL_WGSL",
          "nullAccel",
          "SCENE_FS_WGSL",
          "kerrRdd",
          "kerrPhid"
        ]
      },
      "formula": "\\vec{a}=-\\frac{3Mb^2}{r^5}\\vec{r},\\qquad\ndt=\\mathrm{clamp}(0.04r,0.01,0.5)",
      "related": [
        "phys-photon-geodesic",
        "phys-photon-trace",
        "phys-photon-ring"
      ],
      "bullets": [
        "El raymarching del shader integra la MISMA geodésica nula que gravity.js: b² congelado al inicio del rayo (contrato photonAccelB2) y aceleración en el helper puro WGSL `nullAccel(p, h2)` (NULL_ACCEL_WGSL; la rama Kerr usa `kerrRdd`/`kerrPhid`).",
        "RK4 clásico de 4 etapas (k1..k4 con b² congelado) — reemplaza al Euler semi-implícito de paso fijo uDt = 0.0625, que perdía precisión cerca de 3M (bug #3 del Hito 14).",
        "Paso adaptativo dt = clamp(RENDER_DT_COEFF·r, RENDER_DT_MIN, RENDER_DT_MAX) = clamp(0.04·r, 0.01, 0.5): pasos grandes lejos, finos cerca de la esfera de fotones. El uniform uDt se retira (24→23 uniforms; deriva del contrato pineada en render.test/main.test).",
        "Loop acotado en compile-time (512 iteraciones en SCENE_FS_WGSL) + budget por rayo uSteps (break; gate &steps); captura en r < uHorizonR; escape en r > uEscapeR = 45M con velocidad radial > 0 (T14.1/B11: ≥ DISK_OUTER_R = 24M para no cortar el rayo antes del disco/arcos).",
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
        "file": "src/render/wgsl.js",
        "lines": "359-483",
        "symbols": [
          "SCENE_FS_WGSL",
          "jit",
          "diskCloudRho",
          "diskEmit"
        ]
      },
      "formula": "t_j=\\frac{j+\\mathrm{jit}}{N_{\\rm samples}},\\qquad\n\\mathrm{jit}=\\mathrm{hash13}(\\vec{p}_{xy},7.7)\\in[0,1)",
      "related": [
        "phys-disk-volume",
        "phys-disk-advphase",
        "tst-disk-contrast"
      ],
      "bullets": [
        "En `SCENE_FS_WGSL` (`fs`) cada píxel desplaza la fase de las 6 sub-muestras del segmento en el slab con `jit = hash13(vec3(glFrag, 7.7))` (glFrag = (frag.x, uResolution.y − frag.y)): `sp = mix(pPrev, pos, (j+jit)/DISK_VOL_SAMPLES)`; sustituye el midpoint fijo `(j+0.5)/6`.",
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
      "formula": "\\mathrm{compose}=\\mathrm{aces}\\left((\\mathrm{hdr}+s\\,\\mathrm{bloom})\\,E\\right),\\qquad\n\\mathrm{threshold}=0.90,\\quad s=0.40,\\quad E=2.0",
      "related": [
        "phys-disk-nt",
        "shaders-module",
        "plat-aa-quality"
      ],
      "bullets": [
        "Config-only (T17.5): `HDR_BLOOM_THRESHOLD` 0.75 → 0.90 y `HDR_BLOOM_STRENGTH` 0.55 → 0.40; `HDR_EXPOSURE = 2.0` y ACES (Narkowicz) intactos, al igual que `HDR_BLOOM_KNEE=0.35`, `SCALE=2`, `SIGMA=2.2`.",
        "Extracción solo de picos (umbral alto) y adición contenida: el detalle interno del disco (grumos/voids/filamentos T17.1–T17.2) queda legible y el halo controlado; el bloom sigue suprimido dentro de la sombra por la alpha del target de escena rgba16float (T14.8).",
        "Consumo sin cambios de parámetros en `src/frontend/main.js` (ahora vía pipelines WebGPU): `brightPipe.set('uThreshold', HDR_BLOOM_THRESHOLD)` y `composePipe.set('uStrength', HDR_BLOOM_STRENGTH)` en `attachTargets()`; shaders WGSL de bright/blur/compose en `src/render/wgsl.js` con los mismos umbrales/pesos.",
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
        "file": "src/render/wgsl.js",
        "lines": "147-326, 359-483",
        "symbols": [
          "DISK_WGSL",
          "slabDensity",
          "swirl3",
          "vnoise3",
          "diskEmit",
          "cloudOpacity",
          "diskAdvPhase",
          "hotspotField",
          "SCENE_FS_WGSL"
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
        "En `SCENE_FS_WGSL` (`fs`) el cruce del plano `z = 0` se sustituye por 6 sub-muestras del segmento RK4 (con jitter estratificado por píxel, T17.4) cuando el tramo cruza la cota `|z| ≤ DISK_ZMAX`; peso `w = κ·dens·cloudOpacity(ρ)·ds` con `ρ = diskCloudRho(sp, ..., uTime)` (T17.2) y `hs = hotspotField(sp, ..., tRet)` en tiempo retardado (T19.2, phys-time-delay) — la misma densidad de nube modula emisión y absorción (auto-oclusión), y `hs` entra aditivo en `diskEmit`.",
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
        "file": "src/render/wgsl.js",
        "lines": "147-326",
        "symbols": [
          "DISK_WGSL",
          "diskEmit",
          "diskAdvPhase",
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
        "lines": "1-196",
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
        "lines": "322-397",
        "symbols": [
          "publishMask",
          "halfToFloat",
          "readTexture"
        ]
      },
      "bullets": [
        "Fuera el lift `vec3(0.02, 0.024, 0.06)` del fondo: cielo negro puro (sin tinte azul).",
        "`publishMask` mide la sombra por la ALPHA del render target de escena (`rgba16float` en WebGPU, decodificada con `halfToFloat` en `readTexture`; sin fallback RGBA8): el proxy de color \"píxeles casi negros\" queda inválido con el cielo negro; bg-max/disk-lit siguen saliendo del canvas post-compose.",
        "T17.6 añade la métrica aditiva `data-disk-contrast` en la vista `&disk=1`: p99−p50 de luminancia de píxeles encendidos por histograma entero de 256 bins (determinista, sin sort) — ver tst-disk-contrast.",
        "Fuera `starLayerPar` y `STAR_BG_DEPTH`/`uStarBgDepth` del pipeline (20 uniforms en T15.1): las estrellas a distancia infinita no tienen parallax observable (auditoría B2).",
        "Escasez estelar `step(0.78, mag)` (22% de celdas encendidas) y `NEBULA_STRENGTH = 0.0` (B3: banda galáctica apagada por defecto)."
      ],
      "tab": "camara-look"
    },
    {
      "id": "plat-stars-spectral",
      "title": "Estrellas espectrales M–B sin centelleo (T15.4)",
      "tag": "WGSL",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "26-46",
        "symbols": [
          "STAR_WGSL",
          "starLayer",
          "STAR_VIS_MIN",
          "STAR_SIZE_MIN",
          "STAR_SIZE_MAX",
          "STAR_AMP_MIN"
        ]
      },
      "bullets": [
        "Visibilidad normalizada `u ∈ [0, 1]` por hash de celda (`vis = hash13(cell + vec3(3.0))`); umbral `STAR_VIS_MIN = 0.62` (38% de celdas encendidas = escasez tipo Example.webp).",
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
        "file": "src/render/wgsl.js",
        "lines": "327-483",
        "symbols": [
          "NULL_ACCEL_WGSL",
          "SCENE_FS_WGSL",
          "SCENE_UNIFORMS"
        ]
      },
      "formula": "u_{\\rm grav}=1:\\ \\vec{a}=-\\frac{3Mb^2}{r^5}\\vec{r},\\qquad\nu_{\\rm grav}=0:\\ \\vec{a}=-\\frac{M}{r^3}\\vec{r}",
      "bullets": [
        "Uniforms `uLens`/`uGrav` (spec de escena 20→22; `drawFrame` valida 0/1 estricto, default 1 = canónico).",
        "Rama WGSL en `nullAccel` (NULL_ACCEL_WGSL: GR exacta contrato gravity.js vs newtoniana/Soldner) y en el muestreo del cielo de SCENE_FS_WGSL (`skyDir = select(normalize(vel0), normalize(vel), U.uLens > 0.5)`: uLens=1 dirección final lensada; uLens=0 dirección inicial rectilínea; sombra y disco siguen la geodésica en ambos modos).",
        "Ramas `if`/`select` explícitas, no `mix`: el default queda bit-idéntico (mix IEEE podría voltear el signo de componentes ±0 y cascarse por RK4).",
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
        "lines": "250, 413, 464, 767",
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
        "Tests en `tests/integration/main.test.mjs`: free ⇒ `uTime` progresa con wall clock y respeta el tope por frame; pausa (KeyP) congela; sonda `&probe=30` ⇒ `uTime = 30/120`; regresión de elapsed negativo con `perfNow` inyectable en `runMain`. Verificación: verify 32 suites + oráculo 12/212 (W3/W4); gates 780×580 y 1080p bit-idénticos; navegador real con loop limpio y 0 errores de consola."
      ],
      "tab": "camara-look"
    },
    {
      "id": "tst-gates",
      "title": "Gates browser headless (T3.2/T6.5 · W2.4 CDP WebGPU)",
      "tag": "gates",
      "status": "vigente",
      "source": {
        "file": "tools/browser-check.sh"
      },
      "bullets": [
        "Brave/Chrome headless sobre file:// + ?probe=N vía `tools/cdp-probe.mjs` (CDP, espera data-ready porque WebGPU es async) con flags SwiftShader/Vulkan; exit 0 solo sin errores de consola + data-ready=\"1\" + data-wgsl-log=\"\" (reemplaza a data-glsl-log desde W2) + data-probe=\"N\".",
        "Hito 17: 780×580 sombra frac=0.0401 (bit-idéntica), borde [324,455] ≈ analítico ±3 px, disco=0.5380, contraste=0.5765. 1080p: frac=0.0347, borde [819,1100], disco=0.5152, contraste=0.5765.",
        "Hito 19 (variabilidad temporal): 780×580 sombra frac=0.0401 (bit-idéntica), borde [324,455], disco=0.5382; 1080p frac=0.0347, borde [819,1100], disco=0.5154; contraste ≥ piso 0.40 en ambos; gates exit 0.",
        "Hito 22 (panel + cámara libre + reloj visual): 780×580 y 1080p bit-idénticos al baseline (frac=0.0401/0.0347, borde [324,455]/[819,1100], disco=0.5382/0.5154) con el panel montado y cerrado; Run 5 spin ratio L/R=3.58/3.54 intacto; `?panel=1` en Brave abre `data-panel=\"1\"` con 0 errores de consola; verify 30 suites + oráculo 12/212.",
        "Histórico: Hito 15/16 daba disco=0.5500 (780×580) y 0.5228 (1080p); la cobertura cambió con la opacidad de nube T17.2 (dentro de [0.30, 0.85]) y el gate añadió data-disk-contrast [0.40, 0.95] (T17.6, tst-disk-contrast).",
        "W2.4 (migración WebGPU/WGSL, commit a07d78c): paridad de métricas 780×580 en SwiftShader/Vulkan vía CDP — sombra frac=0.0401 (bit-idéntica), borde [324,455] ≈ analítico ±3 px, disco 0.5380, spin ratio 3.58, cuenta data-shot PNG real y 0 errores de consola; física 13/13 byte-idéntica."
      ],
      "tab": "gates",
      "related": [
        "tst-cdp-gate",
        "tst-disk-contrast",
        "tst-spin-gate",
        "plat-main-webgpu"
      ]
    },
    {
      "id": "tst-disk-contrast",
      "title": "Contraste de disco en el gate: p99−p50 de luminancia (T17.6)",
      "tag": "gates",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "322-397",
        "symbols": [
          "publishMask",
          "hist",
          "data-disk-contrast"
        ]
      },
      "formula": "\\mathrm{contrast}=\\frac{p_{99}-p_{50}}{255},\\qquad\n\\mathrm{hist}\\in\\mathbb{N}^{256}",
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
        "lines": "134-154",
        "symbols": [
          "DISK_DOM",
          "DISK_FRAC",
          "DISK_CONTRAST",
          "DISK_SHOT_URL"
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
        "Gates headless 780×580 y 1080p exit 0: sombra bit-idéntica al baseline (`data-black-frac` 0.0401 / 0.0347), cobertura de disco 0.5382 / 0.5154 en [0.30, 0.85], contraste ≥ piso 0.40, 0 errores de consola, `data-ready=\"1\"` y `data-wgsl-log=\"\"`.",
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
        "lines": "169-223",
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
        "tst-kerr-geodesic",
        "tst-cdp-gate"
      ],
      "bullets": [
        "Run 5 (`?probe=N&spin=999&disk=1&cam=free&campos=26,0,0`): sombra frac ∈ [0.004, 0.025] (medido 0.0094 en 780×580 / 0.0081 en 1080p), |cy| ≤ 0.02 (−0.0023/−0.0011), ratio semi-extensión L/R ∈ [2.5, 5.0] (3.58/3.54) con lado progrado 0.30–0.55×HW0 y retrógrado 1.15–1.70×HW0 (HW0 = semi-ancho del borde a=0 del run 1); bordes ≈ λ_crit± (Δ ≤ 2 px).",
        "Guardia de regresión T20.4b: disco visible bajo spin frac ∈ [0.015, 0.035] (medido 0.0246/0.0214) — el ancla ISCO_pro de T20.3 daba 0.0000 por enfriamiento Wien; `uDiskIn = DISK_INNER_R` fijo. Valida `data-spin=\"0.999\"`, `data-ready=\"1\"` y `data-wgsl-log=\"\"`.",
        "El default a*=0 NO se relaja: gate verde bit-idéntico al baseline (sombra 0.0401/0.0347, borde ±3 px, disco 0.5382/0.5154). Evidencia: `.browser-tmp/shot-spin.png` (PNG con magic válido)."
      ],
      "tab": "gates"
    },
    {
      "id": "gpu-module",
      "title": "gpu.js: primitivas WebGPU — contexto, pipelines, uniforms, targets y readback (W2.1)",
      "tag": "GPU",
      "status": "vigente",
      "source": {
        "file": "src/render/gpu.js",
        "lines": "1-361",
        "symbols": [
          "createGPUContext",
          "createShaderModule",
          "createRenderProgram",
          "uniformPipeline",
          "createBindGroup",
          "createRenderTarget",
          "destroyRenderTarget",
          "createLinearSampler",
          "beginFullscreenPass",
          "halfToFloat",
          "readTexture"
        ]
      },
      "related": [
        "gl-module",
        "uniforms-module",
        "wgsl-module",
        "plat-main-webgpu",
        "tst-cdp-gate"
      ],
      "bullets": [
        "Capa GPU de W2 (sustituye a src/render/gl.js): único módulo de src/ que toca navigator.gpu/canvas context (allowlist de plataforma en tests/integration/audit.test.mjs). Sin lógica de juego; los shaders WGSL llegan como texto; validación fail-fast con mensajes explícitos.",
        "createGPUContext(canvas) async: navigator.gpu.requestAdapter → adapter.requestDevice → canvas.getContext('webgpu') → context.configure({ device, format: getPreferredCanvasFormat(), alphaMode: 'opaque', usage: RENDER_ATTACHMENT|TEXTURE_COPY_SRC }). COPY_SRC habilita el readback de sonda/captura. Devuelve { canvas, adapter, device, context, format } congelado.",
        "createShaderModule: revisa module.getCompilationInfo() y lanza con línea:columna y mensaje si hay errores WGSL. createRenderProgram: pipeline full-screen triangle-list sin vertex buffer (layout 'auto', entrypoints vs/fs, format rgba16float por defecto).",
        "uniformPipeline(gpu, program, spec): buffer único con layout de uniforms.js (usage UNIFORM|BUFFER_COPY_DST), set() tipado fail-fast (f1/i1/v2/v3/v4/m3/m4; NaN/Infinity/enteros inválidos lanzan; mat3 con columnas stride 16 bytes), flush() con queue.writeBuffer idempotente (dirty), bindGroup(), raw y rawBytes para tests.",
        "createBindGroup(gpu, program, entries) (layout auto del pipeline), createRenderTarget(gpu, w, h, format='rgba16float') con usage TEXTURE_BINDING|RENDER_ATTACHMENT|TEXTURE_COPY_SRC, destroyRenderTarget, createLinearSampler (linear, clamp-to-edge), beginFullscreenPass (clear negro) y halfToFloat (IEEE-754 16 bits).",
        "readTexture(gpu, texture, width, height, format) async: copyTextureToBuffer con bytesPerRow alineado a 256, mapAsync(MAP_READ), copia de bytes, unmap y destroy; formatos rgba16float/rgba8unorm/bgra8unorm. Lo consumen la sonda de máscara y la captura PNG (plat-main-webgpu). Tests: tests/render/gpu.test.mjs (SceneUniforms 160 B, offsets WGSL, pack, diagnóstico de compilación, targets y readback alineado)."
      ],
      "tab": "shaders"
    },
    {
      "id": "uniforms-module",
      "title": "uniforms.js: layout de uniform buffers en el espacio address WGSL (W2.2)",
      "tag": "WGSL",
      "status": "vigente",
      "source": {
        "file": "src/render/uniforms.js",
        "lines": "1-52",
        "symbols": [
          "UNIFORM_TYPES",
          "alignUp",
          "uniformLayout"
        ]
      },
      "related": [
        "gpu-module",
        "wgsl-module",
        "render-module"
      ],
      "bullets": [
        "Módulo puro sin DOM/GPU: UNIFORM_TYPES fija tamaño y alineación del uniform address space WGSL (f1=4/4, i1=4/4, v2=8/8, v3=12/16, v4=16/16, m3=48/16, m4=64/16) y alignUp redondea a la alineación.",
        "uniformLayout(spec) recorre la spec en orden, alinea cada campo, calcula offsets y size (múltiplo de la máxima alineación, mínimo 16) y expone struct(name) para emitir `struct <name> { campo: tipo, ... }`; spec inválida o tipo desconocido lanzan.",
        "Fuente única compartida por uniformPipeline (gpu.js) y buildSceneWGSL/buildBrightWGSL/buildBlurWGSL/buildComposeWGSL (wgsl.js): la spec y la declaración WGSL no pueden derivar. SceneUniforms mide 160 B con los 23 uniforms (uCamPos@0, uCamBasis@16, uM@64, uSteps@80, uResolution@88, uSpin@152), verificado en tests/render/gpu.test.mjs."
      ],
      "tab": "shaders"
    },
    {
      "id": "wgsl-module",
      "title": "wgsl.js: shaders WGSL modulares de escena, disco, cielo y post-proceso HDR (W2.2)",
      "tag": "WGSL",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "1-596",
        "symbols": [
          "HASH_WGSL",
          "STAR_WGSL",
          "NEBULA_WGSL",
          "CAPTURE_WGSL",
          "DISK_WGSL",
          "NULL_ACCEL_WGSL",
          "SCENE_FS_WGSL",
          "buildSceneWGSL",
          "POST_VS_WGSL",
          "BRIGHT_SPEC",
          "BLUR_SPEC",
          "COMPOSE_SPEC",
          "buildBrightWGSL",
          "buildBlurWGSL",
          "buildComposeWGSL"
        ]
      },
      "related": [
        "gpu-module",
        "uniforms-module",
        "shaders-module",
        "render-module",
        "plat-main-webgpu",
        "plat-kerr-shader"
      ],
      "bullets": [
        "Módulo puro: expone los shaders WGSL como texto. buildSceneWGSL() concatena struct SceneUniforms (de uniformLayout(SCENE_UNIFORMS)), `@group(0) @binding(0) var<uniform> U: SceneUniforms`, HASH_WGSL, STAR_WGSL, NEBULA_WGSL, CAPTURE_WGSL, DISK_WGSL, NULL_ACCEL_WGSL y SCENE_FS_WGSL; mantiene la paridad funcional con el shader GLSL previo (uniforms, ramas spin/lens/grav/diskView/stretch/redshift).",
        "Escena (SCENE_FS_WGSL): raymarching null RK4 adaptativo (512 iteraciones compile-time + break por uSteps) con rama Kerr ecuatorial (uSpin>0, kerrRdd/kerrPhid, RK4 en r/φ/ṙ, D1 fuera del plano), disco volumétrico (DISK_WGSL: slabDensity, vnoise2/fbm2/vnoise3/swirl3, cloudDensity, cloudOpacity, diskAdvPhase, diskCloudRho, hotspotField, planckBand band-integrado con cuadratura Simpson horneada, GN3/GW3 Gauss-3, mezcla Doppler de 2 puntos, motas), jitter hash13(vec3(glFrag,7.7)), retardo tRet y alpha = captured.",
        "Cielo: starLayer (clases espectrales M–B, sin centelleo), nebula (value noise de 3 octavas), CAPTURE_WGSL (stretchNdc + redshiftDisk) y `skyDir = select(normalize(vel0), normalize(vel), U.uLens > 0.5)`. Constantes de src/physics/config.js y spectrum.js inyectadas compile-time (toFixed/toExponential); sin texturas ni estado global (A3).",
        "Post-proceso HDR: POST_VS_WGSL (triángulo full-screen), BRIGHT_SPEC (uThreshold/uKnee), BLUR_SPEC (uStep; blur separable 9 taps con pesos gaussianos derivados de HDR_BLOOM_SIGMA) y COMPOSE_SPEC (uStrength/uExposure/uSceneTexel/uAA). buildComposeWGSL aplica ACES + exposure, bloom suprimido por la alpha de escena, SSAA 2×2 opcional y dither IGN determinista ±0.5/255. Builders deterministas (misma entrada ⇒ mismo texto) validados en tests/render/wgsl.test.mjs, que también rechaza tokens GLSL residuales."
      ],
      "tab": "shaders"
    },
    {
      "id": "plat-main-webgpu",
      "title": "main.js: runtime WebGPU async, 5 pasadas HDR y readback de sonda/captura (W2.3)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "37, 128-287, 322-397, 424-488",
        "symbols": [
          "main",
          "createGPUContext",
          "attachTargets",
          "applySceneScale",
          "renderFrame",
          "runPass",
          "publishMask",
          "readTexture"
        ]
      },
      "related": [
        "gpu-module",
        "uniforms-module",
        "wgsl-module",
        "render-module",
        "plat-black-bg",
        "tst-cdp-gate"
      ],
      "bullets": [
        "Inicialización async (IIFE async): createGPUContext(canvas) fail-fast; si falla publica el mensaje en data-wgsl-log, data-ready=\"0\" y console.error('main: ...'). Compila escena/bright/blur/compose con createRenderProgram (rgba16float para HDR; gpu.format para el swapchain), crea los pipelines de uniforms (SCENE_UNIFORMS, BRIGHT_SPEC, BLUR_SPEC ×2, COMPOSE_SPEC) y el sampler linear; en éxito fija data-wgsl-log=\"\". Escucha uncapturederror y device.lost.",
        "Targets HDR en attachTargets(): escena (canvas.width×aaScale × canvas.height×aaScale, rgba16float), bright y blur a resolución media (HDR_BLOOM_SCALE); bind groups bright/blurH/blurV/compose y parámetros de bloom (uThreshold/uKnee/uStrength/uExposure/uSceneTexel/uAA). applySceneScale() recrea targets y bind groups al cambiar la calidad; resize idem con frameSize. Publica data-hdr=\"1\" (RGBA16F nativo, sin fallback RGBA8).",
        "renderFrame(cam, flash, wantReadback): drawFrame(pipeline, { camPos, basis, width, height, steps, diskView, redshift, stretch, time: visualTime, lens, grav, spin }) + pipeline.flush(); 5 pasadas GPU con un command encoder por pasada (WebGPU no permite la misma textura como attachment y binding en el mismo scope): escena → bright → blur H → blur V → compose ACES al swapchain; publica data-frame-ms por frame.",
        "Modo sonda: renderFrame(..., true) + Promise.all de readTexture del canvas final (gpu.format) y del target de escena (rgba16float); publishMask decodifica la máscara half-float con halfToFloat y publica data-black-frac/cx/cy, data-shadow-left/right, data-bg-max, data-disk-frac/contrast (histograma 256) y data-probe/phase/preset/ready + data-shot PNG (canvas.toDataURL) si &shot≠0. La captura de export (KeyE) reutiliza data-shot.",
        "Ramas de error: compilación WGSL fallida o WebGPU ausente dejan data-ready=\"0\" y data-wgsl-log con diagnóstico antes de salir sin dibujar. Cobertura: tests/integration/main.test.mjs (stub WebGPU grabador: 5 draws por frame, rgba16float, data-wgsl-log vacío, readback alineado, fail-fast de compilación y sin WebGPU)."
      ],
      "tab": "shaders"
    },
    {
      "id": "tst-cdp-gate",
      "title": "Gate headless WebGPU vía CDP + SwiftShader/Vulkan y paridad W2 (W2.4)",
      "tag": "gates",
      "status": "vigente",
      "source": {
        "file": "tools/cdp-probe.mjs",
        "lines": "1-151",
        "symbols": [
          "findBrowser",
          "flags",
          "send",
          "cleanup"
        ]
      },
      "related": [
        "tst-gates",
        "gpu-module",
        "plat-main-webgpu",
        "wgsl-module"
      ],
      "bullets": [
        "tools/cdp-probe.mjs abre la URL file:// en Brave/Chromium headless vía CDP (--remote-debugging-port=0; puerto leído de DevToolsActivePort) con flags WebGPU en software: --enable-unsafe-swiftshader --enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --use-angle=swiftshader --enable-features=Vulkan,UseSkiaRenderer. Espera data-ready 0/1 en #screen (WebGPU es async; --dump-dom con virtual-time puede salir antes del frame) y vuelca DOM + consola/stderr.",
        "tools/browser-check.sh usa cdp-probe para los runs (sombra, steps=1, disk, spin) y valida data-wgsl-log=\"\" (sustituye al antiguo data-glsl-log) además de data-ready/probe/phase y las métricas de siempre; falla ante \"main:\", Uncaught o FATAL en consola. El perfil headless persistente (.browser-tmp/profile) evita cuelgues de primer arranque.",
        "Paridad W2.4 en 780×580 (SwiftShader/Vulkan): sombra frac=0.0401 bit-idéntica al baseline, borde [324,455] ≈ analítico ±3 px, disco 0.5380, spin ratio L/R=3.58, data-shot PNG real y 0 errores de consola. Verify: 32 suites + oráculo 12/212 (W3/W4) y física 13/13 sha256 intacta; gates 780×580 y 1920×1080 verdes."
      ],
      "tab": "gates"
    }
  ]
});
