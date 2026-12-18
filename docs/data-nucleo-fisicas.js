// data-nucleo-fisicas.js — tema Núcleo Físicas (esquema v2, 100% offline).
// Contenido migrado 1:1 desde los data files previos (2026-12-16): física, Kerr, disco,
// nave, simulación, soporte, arquitectura y tests. source: { file, lines, symbols }
// referencia las líneas ORIGINALES previas a la purga.
window.DOC_SITE.sections.push({
  "id": "sec-nucleo-fisicas",
  "group": "nucleo-fisicas",
  "navLabel": "Núcleo Físicas",
  "icon": "◉",
  "accent": "#38bdf8",
  "kicker": "src/physics/ puros + tests · física, Kerr, disco, simulación, arquitectura W0–W4",
  "title": "Núcleo Físicas",
  "desc": "Métricas y geodésicas (Schwarzschild y Kerr parametrizado), núcleo analítico de Bardeen, nave relativista y reloj coordinado, disco de acreción NT/Page–Thorne con radiación espectral, nubes, hotspots y Doppler, simulación/estado/PRNG deterministas, soporte puro, arquitectura A1–A8, tests y oráculo. GRMHD (Hito 18) queda planificado en HOLD pre-refactor Rust.",
  "itemsHeading": "⚙️ Especificaciones, Reglas y Detalles — Núcleo Físicas",
  "tabs": [
    {
      "id": "fisica",
      "label": "Física y geodésicas"
    },
    {
      "id": "disco",
      "label": "Disco y radiación"
    },
    {
      "id": "nave-sim",
      "label": "Nave, simulación y estado"
    },
    {
      "id": "contrato-tests",
      "label": "Arquitectura, tests y oráculo"
    }
  ],
  "items": [
    {
      "id": "phys-gravity-module",
      "title": "gravity.js: campo y geodésicas",
      "tag": "capa pura",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "1-8",
        "symbols": [
          "photonAccel",
          "photonAccelB2"
        ]
      },
      "bullets": [
        "Unidades geométricas G = c = 1; vectores como arrays planos [x, y, z].",
        "Álgebra vectorial con fuente única en src/physics/vec.js (B5/T6.2d); vSub/vAdd/vScale no se usan aquí — sus consumidores los importan directamente de vec.js."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-photon-geodesic",
      "title": "Geodésica de fotones (null, exacta)",
      "tag": "fotones",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "10-13",
        "symbols": [
          "photonAccel",
          "photonAccelB2"
        ]
      },
      "formula": "\\begin{aligned}\nb^2 &= \\left\\lVert \\vec{r}\\times\\vec{d}\\right\\rVert^2, &\n\\vec{a} &= -\\frac{3M b^2}{r^5}\\,\\vec{r}\n\\end{aligned}",
      "bullets": [
        "Parámetro de impacto al infinito b² congelado en el estado inicial durante la integración.",
        "Equivalente a la ecuación de Binet u′ + u = 3Mu²; `dir` es la dirección que define b.",
        "photonAccelB2(r, b2, M): misma fórmula sin recalcular el cross (la integración lo fija una sola vez)."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-photon-trace",
      "title": "Traza de un rayo fotón",
      "tag": "fotones",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "37-40",
        "symbols": [
          "tracePhotonRay"
        ]
      },
      "bullets": [
        "Integra [r⃗, v⃗] con RK4 (b² congelado) hasta tres terminales posibles.",
        "Captura: r ≤ horizonR. Escape: r > escapeR con velocidad radial > 0.",
        "Agotar maxSteps = oscilación indeterminada cerca de la esfera de fotones (b ≈ b_crit).",
        "Devuelve { captured, escaped, minR, steps, samples } — resultado ÚNICO (captured XOR escaped), invariante del oráculo."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-photon-deflection",
      "title": "Deflexión total (régimen débil)",
      "tag": "fotones",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "93-96",
        "symbols": [
          "deflectAngle"
        ]
      },
      "bullets": [
        "Integra [r⃗, v⃗] con RK4 (b² congelado en t=0) hasta que el rayo escapa (radio > K·radio inicial).",
        "Devuelve el ángulo α entre la dirección inicial y la final (radianes); débil: α ≈ 4M/b.",
        "Precisión: colas truncadas ~ M·b/r_fín² (anclado en tests)."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-kerr-module",
      "title": "kerr.js: núcleo analítico Kerr (T20.1)",
      "tag": "capa pura",
      "status": "vigente",
      "source": {
        "file": "src/physics/kerr.js",
        "lines": "1-86",
        "symbols": [
          "aOf",
          "horizonR",
          "photonSphereRPro",
          "photonSphereRRetro",
          "iscoPro",
          "iscoRetro",
          "bardeenZ",
          "ergosphereR",
          "frameDragOmega"
        ]
      },
      "formula": "\\begin{aligned}\nr_\\pm &= M\\pm\\sqrt{M^2-a^2}\\\\\nr_{\\rm ph}^{\\pm} &= 2M\\left\\{1+\\cos\\left[\\frac{2}{3}\\arccos\\left(\\mp\\frac{a}{M}\\right)\\right]\\right\\}\\\\\nZ_1 &= 1+(1-a^2)^{1/3}\\left[(1+a)^{1/3}+(1-a)^{1/3}\\right]\\\\\nZ_2 &= \\sqrt{Z_1^2+3a^2}\\\\\nr_{\\rm ISCO}^{\\mp} &= M\\left(3+Z_2\\mp\\sqrt{(3-Z_1)(3+Z_1+2Z_2)}\\right)\\\\\n\\omega &= \\frac{2Ma}{r^3+a^2r+2Ma^2}\n\\end{aligned}",
      "related": [
        "phys-kerr-geodesic",
        "phys-kerr-d1",
        "cfg-module",
        "phys-photon-geodesic",
        "tst-kerr-anchors"
      ],
      "bullets": [
        "Módulo puro (A1), plano ecuatorial, G=c=1: a = a*·M con a* ∈ [0, KERR_A_STAR_MAX = 0.999] y M > 0 validados fail-fast en toda función (aOf).",
        "Horizonte exterior `horizonR`: r_h = M + √(M²−a²) (a*=0 ⇒ 2M exacto). Esferas de fotones ecuatoriales `photonSphereRPro/Retro`: 2M{1+cos[(2/3)arccos(∓a/M)]} (a*=0 ⇒ 3M ± fp de cos; a*→1 ⇒ M / 4M).",
        "ISCO de Bardeen `iscoPro/Retro` con `bardeenZ` interno (Z1, Z2): r_ISCO∓ = M(3+Z2∓√((3−Z1)(3+Z1+2Z2))) (a*=0 ⇒ 6M exacto; a*→1 ⇒ M / 9M).",
        "Ergosfera `ergosphereR(aStar, M, cosTheta)` = M + √(M²−a²cos²θ): en el ecuador (cosθ=0) vale 2M para todo spin; cosθ=±1 coincide con r_h. `frameDragOmega(r, aStar, M)` = 2Ma/(r³+a²r+2Ma²) (a*=0 ⇒ 0 exacto; decrece con r).",
        "Anclas `tests/physics/kerr.test.mjs`: a*=0 exacto (2M/6M/0/2M; 3M ± fp), monotonía en spin en grilla 201, invariantes de orden, límites a*→MAX, valores de literatura (a*=0.5: ISCO 4.233/7.554; a*=0.9: 2.320/8.718), fronteras de dominio, homogeneidad en M y determinismo (tst-kerr-anchors)."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-kerr-geodesic",
      "title": "Geodésica nula ecuatorial Kerr (T20.2)",
      "tag": "fotones",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "86-210",
        "symbols": [
          "photonStateKerr",
          "tracePhotonRayKerr"
        ]
      },
      "formula": "\\begin{aligned}\n\\Delta &= r^2-2Mr+a^2, & P &= r^2+a^2-a\\lambda\\\\\n\\tilde R &= P^2-\\Delta(\\lambda-a)^2\\\\\n\\dot\\varphi &= \\frac{\\lambda+(2M/r)(a-\\lambda)}{\\Delta}, &\n\\dot r^2 &= \\frac{\\tilde R}{r^4}, &\n\\ddot r &= \\frac{\\tilde R'}{2r^4}-\\frac{2\\tilde R}{r^5}\n\\end{aligned}",
      "related": [
        "phys-kerr-module",
        "phys-photon-trace",
        "phys-kerr-d1",
        "tst-kerr-geodesic"
      ],
      "bullets": [
        "`photonStateKerr(r, phi, rdot, lam, aStar, M)`: derivada de primer orden [ṙ, φ̇, r̈] en (r, φ, ṙ) con λ = L/E y E = 1 congelados; Δ ≤ 0 (dentro del horizonte) y entradas no finitas lanzan fail-fast.",
        "`tracePhotonRayKerr(state0, dir, M, aStar, opts)`: RK4 de paso fijo sobre (r, φ, ṙ) con condición nula exacta en el inicio ṙ0 = ±√R̃(r0)/r0² (signo de la componente radial de la dirección) y λ = (r×d̂)·ẑ; captura en r ≤ r_h(a*) y escape en r > escapeR con ṙ > 0.",
        "a* = 0 ⇒ delegación bit-idéntica a `tracePhotonRay` (mismo resultado, ===); para a* > 0 exige entrada ecuatorial (|z|, |v_z| ≤ KERR_EQ_TOL·max(1,|r0|)) y lanza fuera del plano (límite D1: usar rama Schwarzschild + uSpin en el render).",
        "Rama R̃(r0) < 0 defensiva: inalcanzable con dirección unitaria (|λ| ≤ r0) pero validada fail-fast; derivador con guard Δ ≤ 0 dentro del horizonte para no contaminar el paso final con 1/Δ.",
        "Anclas `tests/physics/gravity_kerr.test.mjs`: delegación a=0, determinismo, captura radial, asimetría pro/ret (= raíz de R̃ < 1e-6), invariante nulo C < 1e-6, fronteras/dominio y anclas a=0 de photonStateKerr (φ̇ = λ/r², r̈ = λ²/r³−3Mλ²/r⁴) (tst-kerr-geodesic)."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-kerr-d1",
      "title": "Límites y aproximaciones D1 del Kerr parametrizado",
      "tag": "límite D1",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "95-97, 157-161",
        "symbols": [
          "tracePhotonRayKerr",
          "photonStateKerr"
        ]
      },
      "related": [
        "phys-kerr-module",
        "phys-kerr-geodesic",
        "plat-kerr-shader",
        "phys-disk-g",
        "phys-disk-nt",
        "tst-spin-gate"
      ],
      "bullets": [
        "Fuera del plano ecuatorial (cámara z ≠ 0): aproximación etiquetada D1 — se integra la dinámica ecuatorial (r, φ) y z se transporta con velocidad axial congelada (z̈ = 0); el arrastre de marcos solo actúa en el plano. La asimetría exacta vive en el plano ecuatorial (z = 0).",
        "Ergosfera: solo se usa el radio ecuatorial (2M, independiente del spin); la forma 3D no se visualiza.",
        "Banda ecuatorial oscura bajo spin: con la rama Kerr el anillo ecuatorial queda oscuro (max lum ~25 vs ~202 en a=0) porque D1 congela el movimiento polar — faltan los arcos lensados del disco lejano (estructura vertical alta); idéntico en a*=0.001 y 0.999 (efecto de rama, no de spin). Diferido a T21.1/T21.2 (Kerr físico + geodésica 3D con Carter).",
        "Emisión del disco: el factor g de `diskEmit` sigue siendo la fórmula Schwarzschild (√(1−3M/r), b = −h_z/√E²) — apenas varía con spin; la física del disco dependiente de spin (borde ISCO, g⁴ spin-sensible) se difiere al hito de física del disco (`uDiskIn = DISK_INNER_R` fijo, T20.4b).",
        "Jet: habilitado por Kerr (a* > 0) pero FUERA de alcance de este hito (hito posterior).",
        "a* = 0 ⇒ Schwarzschild exacto bit-idéntico en todos los gates (contrato duro; rama explícita, sin mix)."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-photon-ring",
      "title": "Anillo de fotones n=1 (emergente desde T14.3)",
      "tag": "fotones",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "359-483",
        "symbols": [
          "SCENE_FS_WGSL"
        ]
      },
      "related": [
        "phys-photon-trace",
        "phys-null-rk4"
      ],
      "bullets": [
        "Ancla física (T10.1/Hito 10): los fotones con b → b_crit⁺ (= √27·M) dan varias vueltas cerca de la esfera de fotones r = 3M antes de escapar; su periastron mínimo tiende a 3M cuando b → b_crit⁺. El anulote brillante aparece justo fuera del borde de sombra analítico que mide el gate.",
        "Desde T14.3 (B13) el anillo EMERGE de la geodésica real: los rayos con periastron ≈ 3M que escapan tras windings concentran luz pegada al borde (evidencia shot-t143.png). No hay fuente emisora sintética.",
        "Histórico: T10.1 dibujaba emisión aditiva blanca exp(−(minR − 3M)/0.3) para rayos escapados (uniforms uRingGain/uRingWidth/uPhotonR desde config.js). Se RETIRÓ en T14.3: una fuente falsa no es función de b → b_crit⁺ y falsificaba la firma; RING_GAIN/RING_WIDTH_M fuera de config.js, 3 uniforms fuera de render.js (20 en T14.3).",
        "Exclusiones de contrato: en `U.uDiskView > 0.5` (sonda de disco) solo se compone diskAcc; la máscara de sombra del gate solo cuenta rayos capturados — el anillo natural no altera el borde medido."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-integrator",
      "title": "integrador.js: RK4 de paso fijo",
      "tag": "integración",
      "status": "vigente",
      "source": {
        "file": "src/physics/integrator.js",
        "lines": "1-4",
        "symbols": [
          "step",
          "integrate"
        ]
      },
      "bullets": [
        "RK4 genérico para sistemas de 1ª/2ª orden; capa pura (A1).",
        "Estado = array plano de números; deriv(state) → array de derivadas (misma longitud).",
        "Sistemas de 2ª orden se codifican como [pos, vel] con deriv que devuelve [vel, acel].",
        "Validación fail-fast: dt > 0 finito; estado y derivadas finitas (NaN/Infinity aborta)."
      ],
      "tab": "fisica"
    },
    {
      "id": "sup-vec-module",
      "title": "vec.js: álgebra vectorial 3D (B5/T6.2d)",
      "tag": "soporte",
      "status": "vigente",
      "source": {
        "file": "src/physics/vec.js",
        "lines": "1-13",
        "symbols": [
          "vSub",
          "vAdd",
          "vScale",
          "vDot",
          "vCross",
          "vLen",
          "vNorm",
          "vNormOrZero"
        ]
      },
      "bullets": [
        "Módulo PURO (A1: sin DOM); fuente única de verdad para los módulos puros de física y cámara.",
        "Convenciones pin-eadas por tests/physics/vec.test.mjs (regresión ante \"simplificaciones\"): vectores como arrays planos [x, y, z]; sin clases ni estado.",
        "Dos normalizaciones, ambas explícitas: vNorm(a) lanza en vector nulo/norma no finita (fail-fast físico; la usa gravity.js — un dir nulo en photonStep debe abortar, no propagar NaN ni colgar el integrador); vNormOrZero(a) guarda a [0,0,0] (la usan camera.js/render.js, cuyos chequeos de degeneración producen los mismos mensajes \"base degenerada\" que antes de la unificación).",
        "vNorm con fail-fast estricto: el guard original de gravity solo cubría l ≤ 0/NaN; Infinity se colaba y devolvía NaN. Dominio inalcanzable tras assertVec3, pero el contrato de la cabecera exige abortar.",
        "La canonización -0 → 0 (convención del oráculo) NO vive aquí: es canonización escalar de salida (camera.js/render.js), fuera del alcance B5."
      ],
      "tab": "fisica"
    },
    {
      "id": "sup-units-module",
      "title": "units.js: conversión geométricas ↔ display (B7/T6.3b)",
      "tag": "soporte",
      "status": "vigente",
      "source": {
        "file": "src/physics/units.js",
        "lines": "1-12",
        "symbols": [
          "kmPerGeomUnit",
          "secondsPerGeomUnit",
          "geomToKm",
          "kmToGeom",
          "geomToSeconds",
          "secondsToGeom",
          "convert",
          "makePixelScale"
        ]
      },
      "bullets": [
        "Conversión de unidades geométricas (G=c=1, distancias/tiempos en unidades de M) ↔ display. ÚNICA fuente de conversión del proyecto (PLAN.md §especificación física).",
        "Funciones puras con validación fail-fast; sin DOM (A1). Dimensiones soportadas con su unidad base geométrica; factores geométrico→km y geométrico→segundos para una masa dada (en masas solares).",
        "CONTRATO DE SUPERFICIE (decisión congelada KEEP + contrato): consumidas por src: geomToKm, geomToSeconds (hud.js — display físico). API pública deliberada (tests + internas; el display las consumirá en hitos posteriores — podarlas rompería comportamiento testeado sin beneficio): kmToGeom, secondsToGeom, convert, makePixelScale, kmPerGeomUnit, secondsPerGeomUnit.",
        "La superficie de exports está pineada por tests/physics/config_units.test.mjs: añadir/quitar/renombrar un export exige actualizar este contrato y el test.",
        "convert: conversión genérica por nombre de unidad, fail-fast ante unidades o dimensiones desconocidas. makePixelScale: escala de pantalla (px por unidad geométrica), devuelve conversores con validación."
      ],
      "tab": "fisica"
    },
    {
      "id": "sup-checks-module",
      "title": "checks.js: aserciones compartidas (B4/T6.2c)",
      "tag": "soporte",
      "status": "vigente",
      "source": {
        "file": "src/physics/checks.js",
        "lines": "1-6",
        "symbols": [
          "assertUint32",
          "assertPositiveM",
          "assertFinite",
          "assertVec3"
        ]
      },
      "bullets": [
        "Módulo PURO (A1: sin DOM); contrato único de validación de valores para los módulos del proyecto.",
        "Formato estándar de mensajes: `<name> debe ser ..., recibido: <valor>`.",
        "Convenciones de orden: aserciones escalares (value, name); la de vectores (name, v) — convención mayoritaria (camera/render), adoptada por gravity.js en T6.2c3. Mensajes verbatim de camera.js/render.js.",
        "Dominios idénticos a las copias locales que sustituye: la unificación es de mantenimiento, no de comportamiento.",
        "assertUint32: entero en [0, 2^32−1] (estado del PRNG). assertPositiveM: M finita y > 0 (masa geométrica). assertFinite: número finito. assertVec3: array de 3 números finitos."
      ],
      "tab": "fisica"
    },
    {
      "id": "cfg-module",
      "title": "config.js: todas las constantes (A4)",
      "tag": "config",
      "status": "vigente",
      "source": {
        "file": "src/physics/config.js",
        "lines": "1-149",
        "symbols": [
          "M",
          "RS",
          "PHOTON_SPHERE",
          "ISCO",
          "B_CRIT",
          "KERR_A_STAR_MAX",
          "KERR_EQ_TOL",
          "KERR_A_STAR",
          "ORBIT_PRESETS",
          "RENDER_STEPS",
          "CLOUD_FREQ",
          "CLOUD_WARP",
          "CLOUD_LO",
          "CLOUD_HI",
          "CLOUD_RHO_FLOOR",
          "CLOUD_EMIT_NORM",
          "DISK_ADV_RC",
          "DISK_ADV_WCAP",
          "HOTSPOT_N",
          "HOTSPOT_AMP",
          "HOTSPOT_SIGMA",
          "HOTSPOT_SEED",
          "DOPPLER_SIGMA",
          "HDR_BLOOM_THRESHOLD",
          "HDR_BLOOM_STRENGTH",
          "HDR_EXPOSURE"
        ]
      },
      "bullets": [
        "Configuración global: TODAS las constantes (física, balance, render, HUD) — regla A4 (magic numbers prohibidos en lógica). Unidades geométricas G = c = 1; masa del BH M (default 1 → r_s = 2).",
        "CONTRATO M=1 INAMOVIBLE (B6/T6.3a): toda la simulación, el display y el oráculo asumen M = 1. Las constantes de display se DERIVAN de M (no son literales) y los módulos puros son M-paramétricos (reciben M por argumento).",
        "Cambiar M exige: (1) re-derivar/ajustar estas constantes, (2) revisar las anclas físicas de AGENTS.md, (3) re-ejecutar el oráculo (tests/oracle.mjs) — los umbrales 2/3/6 están pineados en tests/physics/config_units.test.mjs y romperán el build si divergen.",
        "Derivadas: RS = 2M, PHOTON_SPHERE = 3M (1.5 r_s, inestable), ISCO = 6M (3 r_s), B_CRIT = √27·M.",
        "Presets de órbita (T5.1, teclas 1–4): {name, opts} — opts se pasan tal cual a createSim/createShip: r = periastro (unidades geométricas, M = 1), e = excentricidad; atRest = spawn en reposo (caída radial L=0; exige e = 0). Tabla congelada; los nombres los muestra el HUD al aplicar el preset.",
        "BUDGET DE RENDER (T6.5): por píxel el raymarching cuesta ≤ RENDER_STEPS iteraciones (bound compile-time RENDER_STEPS_CAP; &steps acotado por hooks.js). Resolución: frameSize clampea el DPR a RENDER_DPR_CAP (mínimos 1 px). Costo por frame ∝ W·H·steps; el gate browser mide 780×443 @ 384.",
        "Hook de verificación visual &cam=ship (solo modo sonda): dt grande (CAM_PROBE_SETTLE_DT) para converger el chase — factor de amortiguación 1−exp(−CAM_DAMP·dt) ≈ 1.",
        "Hito 17 (nubes de gas nítidas): `CLOUD_FREQ=0.7`, `CLOUD_WARP=0.7`, `CLOUD_LO=0.35`, `CLOUD_HI=0.7` (campo de nubes), `CLOUD_RHO_FLOOR=0.15`, `CLOUD_EMIT_NORM=1.85` (acople emisión/opacidad), `DISK_ADV_RC=49/36`, `DISK_ADV_WCAP=π` (cota de advección) y bloom por picos `HDR_BLOOM_THRESHOLD=0.9`, `HDR_BLOOM_STRENGTH=0.4` con `HDR_EXPOSURE=2.0` intacta.",
        "Hito 19 (variabilidad temporal del disco): `HOTSPOT_N=5`, `HOTSPOT_AMP=0.85`, `HOTSPOT_SIGMA=1.1`, `HOTSPOT_SEED=17.3` (campo de hotspots orbitantes, T19.1) y `DOPPLER_SIGMA=0.06` (anchura Doppler en ln T, T19.3); c=1 ya en unidades geométricas (sin constante nueva para el retardo, T19.2).",
        "Hito 20 (Kerr parametrizado): `KERR_A_STAR_MAX=0.999` (tope de a*), `KERR_EQ_TOL=1e-9` (tolerancia relativa de planitud ecuatorial) y `KERR_A_STAR=0.0` (spin por defecto ⇒ Schwarzschild exacto bit-idéntico)."
      ],
      "tab": "fisica"
    },
    {
      "id": "obs-module",
      "title": "observables.js: anclas y nota de firma (T1.8)",
      "tag": "observables",
      "status": "vigente",
      "source": {
        "file": "src/physics/observables.js",
        "lines": "1-12",
        "symbols": [
          "gravRedshift",
          "timeDilation",
          "tidalMagnitude",
          "tidalWarning",
          "isInsideHorizon",
          "isInsidePhotonSphere"
        ]
      },
      "formula": "1+z=\\frac{1}{\\sqrt{1-r_s/r_{\\rm emit}}},\\qquad\n\\frac{d\\tau}{dt}=\\sqrt{1-\\frac{r_s}{r}},\\qquad\n\\Delta a\\sim\\frac{2M}{r^3}",
      "bullets": [
        "Observables gravitacionales (T1.8): redshift, dilatación estática, mareas y dominios. FUNCIÓN PURA (A1), sin DOM. Unidades geométricas G = c = 1 (r en unidades de M).",
        "Anclas (PLAN §especificación física / AGENTS.md): redshift emisora estática → observador en el infinito 1+z = 1/√(1−r_s/r_emit); dilatación estática dτ/dt = √(1−r_s/r); marea de referencia (espaguetización) ~2M/r³ (límite newtoniano del tensor Riemann).",
        "Nota de firma (bugs.md #S4): el PLAN escribía gravRedshift(zEmitter)/timeDilation(state), no implementables antes de la forma de estado de T1.9; el CA ancla comportamiento estático como función de r, por lo que las cinco funciones toman (r, M) escalares. La capa T2.x extrae r del estado de la nave.",
        "r_s = 2M y la esfera de fotones 3M se calculan desde la M del llamador (misma convención que gravity.js); los clones de config.js (RS, PHOTON_SPHERE) reflejan la M por defecto."
      ],
      "tab": "fisica"
    },
    {
      "id": "obs-gravredshift",
      "title": "gravRedshift: z de emisora estática",
      "tag": "observables",
      "status": "vigente",
      "source": {
        "file": "src/physics/observables.js",
        "lines": "29-33",
        "symbols": [
          "gravRedshift"
        ]
      },
      "formula": "z=\\frac{1}{\\sqrt{1-r_s/r}}-1,\\qquad r_s=2M",
      "bullets": [
        "Monótono decreciente en r; para r ≫ r_s vale z ≈ M/r.",
        "En r ≤ r_s no existen emisoras estáticas: el observable satura en HUD_Z_CLAMP (nunca Infinity/NaN — robustez del HUD, CA de T1.8). Fail-fast en r ≤ 0."
      ],
      "tab": "fisica"
    },
    {
      "id": "obs-timedilation",
      "title": "timeDilation: dτ/dt estática",
      "tag": "observables",
      "status": "vigente",
      "source": {
        "file": "src/physics/observables.js",
        "lines": "42-46",
        "symbols": [
          "timeDilation"
        ]
      },
      "formula": "\\frac{d\\tau}{dt}=\\sqrt{1-\\frac{r_s}{r}}",
      "bullets": [
        "Exacta para una emisora estática en r. Dominio estático r ≥ r_s: en r = r_s vale 0 (frontera, fórmula finita) y crece hacia 1 cuando r → ∞.",
        "Para 0 < r < r_s la coordenada t ya no es temporal: fail-fast (no se satura porque el CA exige el valor exacto √(1−r_s/r), y r = 0 tampoco es admisible)."
      ],
      "tab": "fisica"
    },
    {
      "id": "obs-tidal",
      "title": "tidalMagnitude y tidalWarning (T2.4)",
      "tag": "observables",
      "status": "vigente",
      "source": {
        "file": "src/physics/observables.js",
        "lines": "56-71",
        "symbols": [
          "tidalMagnitude",
          "tidalWarning"
        ]
      },
      "formula": "T(r)=\\frac{2M}{r^3},\\qquad\nw(r)=\\frac{T(r)-T(r_{\\rm warn})}{T(r_{\\rm destroy})-T(r_{\\rm warn})}",
      "bullets": [
        "Magnitud de referencia de la marea (gradient de espaguetización): 2M/r³. Escala exactamente ∝ 1/r³ (CA) y lineal en M. Alimenta el tidalWarning de T2.4.",
        "Warning progresivo ∈ [0,1]: 0 para r ≥ warnR, 1 para r ≤ destroyR, y entre ambos umbral lineal en la magnitud de marea. Monótono estrictamente creciente al acercarse (T ∝ 1/r³).",
        "La M se cancela en el cociente: w es independiente de M para umbrales fijos (w = ((warnR/r)³−1)/((warnR/destroyR)³−1)).",
        "Umbrales configurables por opts (CA T2.4); deben cumplir 0 < destroyR < warnR. Dominio r ≥ 0: r = 0 (frontera admisible de los predicados) satura en 1 sin evaluar T(0)."
      ],
      "tab": "fisica"
    },
    {
      "id": "obs-predicates",
      "title": "Predicados de dominio: horizonte y esfera de fotones",
      "tag": "observables",
      "status": "vigente",
      "source": {
        "file": "src/physics/observables.js",
        "lines": "93-105",
        "symbols": [
          "isInsideHorizon",
          "isInsidePhotonSphere"
        ]
      },
      "bullets": [
        "isInsideHorizon: verdadero si r está estrictamente dentro del horizonte de sucesos (r < r_s = 2M). En r = r_s la partícula está SOBRE el horizonte (falso), no dentro. Dominio r ≥ 0: la frontera r = 0 es admisible y devuelve verdadero (CA de T1.8).",
        "isInsidePhotonSphere: verdadero si r está estrictamente dentro de la esfera de fotones (r < 3M), la órbita circular de fotones inestable. En r = 3M: sobre la esfera (falso). Dominio r ≥ 0 (frontera r = 0 admisible, verdadero).",
        "Predicados de dominio locales (fuera del alcance B4): message propio (finito y > 0 / no puede ser negativa) sobre el finite compartido. Dominio de los predicados: r ≥ 0 (r = 0 admisible: dentro de todo)."
      ],
      "tab": "fisica"
    },
    {
      "id": "phys-disk-g",
      "title": "Factor relativista g del disco (validado, T14.4)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "147-326",
        "symbols": [
          "DISK_WGSL",
          "diskEmit"
        ]
      },
      "formula": "g=\\frac{\\sqrt{1-3M/r}}{1-\\Omega b},\\qquad\n\\Omega=\\sqrt{\\frac{M}{r^3}},\\qquad\nb=-\\frac{h_z}{E},\\qquad\nE^2=v_r^2+f\\left(\\frac{h_z}{r}\\right)^2",
      "related": [
        "phys-disk-nt",
        "phys-photon-geodesic"
      ],
      "bullets": [
        "Factor COMPLETO del emisor en órbita kepleriana: redshift gravitacional + Doppler (incluido el transversal) √(1−3M/r) por 1−Ω·b. Transformación de intensidad: I_obs = g⁴·I_em (invariante I_ν/ν³ de Liouville ⇒ bolométrica ∝ g⁴); T_obs = g·T(r) conserva la forma de espectro Planck.",
        "b FIRMADO desde la condición nula del rayo: el rayo se integra cámara→disco ⇒ h = x×v_shader = −L_fotón ⇒ b = −h_z/E con E² = v_r² + f·(h_z/r)² (v_r, v_t del punto de cruce). El primer intento sin signo dejaba el lado recesante brillante; corregido y verificado (shot-t144b.png: aproximante azul-blanco brillante, recesante cálido oscuro).",
        "Validado con sympy (MCP math-physics) antes de codificar: límite estático r→∞ ⇒ g→1; Ω = √(M/r³) es la frecuencia angular kepleriana exacta de Schwarzschild (coincide con la advección de T11.3).",
        "Denominador clampeado ≥ 0.2 (Ω·b → 1 cerca del anillo de fotones: evita la singularidad de la división; clampeo solo de display, fuera del camino de la máscara de sombra).",
        "Sustituye al beaming doppler lineal heurístico de T11.3 (uniform uBeaming fuera; bug #4 del Hito 14)."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-disk-nt",
      "title": "Perfil Novikov-Thorne + color Planck de banda (T14.4 · T16)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "147-326",
        "symbols": [
          "DISK_WGSL",
          "diskEmit",
          "planckBand"
        ]
      },
      "formula": "T^4\\propto r^{-3}\\left(1-\\sqrt{\\frac{r_{\\rm in}}{r}}\\right),\\qquad\nT(r)=T_{\\rm peak}\\left(\\frac{s(r)}{s_{\\rm peak}}\\right)^{1/4},\\qquad\nr_{\\rm pico}=\\frac{49}{36}r_{\\rm in}",
      "related": [
        "phys-disk-g",
        "phys-planck-band-ref",
        "phys-planck-band-glsl",
        "phys-disk-multitemp",
        "phys-cloud-coupling",
        "phys-disk-advphase",
        "phys-hotspot-field",
        "phys-doppler-broad"
      ],
      "bullets": [
        "Perfil Novikov-Thorne del flujo: shape = (rIn/r)³·(1−√(rIn/r)) — cero en el ISCO (borde interior rIn) y pico en r = (49/36)·rIn (derivada analítica, validada sympy). La temperatura efectiva sigue T ∝ shape^{1/4} (T⁴ ∝ flujo); DISK_T_PEAK = 6500 K en el pico (config.js, A4).",
        "Color Planck band-integrado: desde T16.2 `diskEmit` consume `planckBand(g·T)` (integración de B_λ sobre la banda visible con cmf CIE → sRGB D65; phys-planck-band-glsl) en lugar de la aproximación previa `planckRGB` de 3 λ discretas, retirada. El hue se normaliza a máximo 1 y la intensidad se escala fuera (`I = g⁴·(turb·cloudOpacity(ρ)·1.85 + PARTICLE_AMP·pk + hs)·outer·gain`, T17.2 + hs T19.2); sin texturas ni estado (A3).",
        "Multi-temperatura del elemento resuelto (T16.3): `emT` integra el hue ponderado por T⁴ sobre [r−ds/2, r+ds/2] clippeado al anillo con Gauss–Legendre 3 (phys-disk-multitemp); desde T19.3 cada nodo se evalúa con la mezcla Doppler de 2 puntos en ln T sobre `Tb = g·tempQ` (phys-doppler-broad).",
        "Variabilidad aditiva T19.2: `hs` = `hotspotField` evaluado en el tiempo retardado del sub-paso entra sumado en `I` (phys-hotspot-field, phys-time-delay); no toca opacidad ni transmitancia.",
        "El color depende de T_obs = g·T(r): lado aproximante (g > 1) azul-blanco, recesante (g < 1) cálido oscuro — shift de color físico, no rampa artística.",
        "La turbulencia fbm co-rotante y las ondas espirales se conservan como MODULACIÓN visual (remolino + detalle fino + bandas ligadas + cutoff suave del borde exterior), ahora con la fase acotada `diskAdvPhase` (T17.3) y la opacidad de nube modulando emisión/absorción (T17.2; phys-cloud-coupling, phys-disk-advphase); sin recorte duro de emisión: el tone mapping ACES del compose comprime el HDR (T15.2c).",
        "Uniforms: uDiskTemp (DISK_T_PEAK) y uDiskGain (DISK_GAIN = 0.85) entran; uBeaming sale (21 uniforms en T14.4; B14 archivado)."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-planck-band-ref",
      "title": "Referencia de color Planck por banda visible (T16.1)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/physics/spectrum.js",
        "lines": "1-80",
        "symbols": [
          "planckSpectralRadiance",
          "cieX",
          "cieY",
          "cieZ",
          "planckBandXYZ",
          "SRGB_MATRIX_D65",
          "xyzToLinearSRGB",
          "planckBandRGB"
        ]
      },
      "formula": "B_\\lambda(T)=\\frac{2hc^2}{\\lambda^5}\\frac{1}{\\exp(hc/\\lambda kT)-1},\\qquad\nXYZ=\\int_{380}^{780}B_\\lambda(T)\\,\\overline{\\mathrm{cmf}}(\\lambda)\\,d\\lambda,\\qquad\nsRGB=M_{D65}\\,XYZ",
      "related": [
        "phys-disk-nt",
        "phys-planck-band-glsl"
      ],
      "bullets": [
        "`planckSpectralRadiance(λ, T)`: radiancia espectral de cuerpo negro con constantes CODATA en `src/physics/config.js` (`H_PLANCK`, `C_LIGHT`, `K_BOLTZ`); λ en nm, piso `max(T, 1)` y exponente `min(x, 700)` contra desbordamiento.",
        "Funciones de matching CIE 1931 aprox. Wyman et al. (2013): gaussianas troceadas `cieX/cieY/cieZ` con σ distinto a cada lado de μ.",
        "`planckBandXYZ(T, N=400)`: cuadratura de Simpson de `B_λ·cmf` sobre la banda visible `[VIS_BAND_MIN_NM, VIS_BAND_MAX_NM] = [380, 780] nm`; `xyzToLinearSRGB` aplica `SRGB_MATRIX_D65` (exportada, fuente única para la generación WGSL de `PLANCK_BAND_WGSL` desde T16.2/W2.2).",
        "`planckBandRGB(T, N=400)`: sRGB lineal normalizado por el máximo (contrato de hue; la intensidad se escala fuera en `diskEmit`). Módulo puro (A1/A3): sin estado ni DOM.",
        "Anclas independientes en `tests/physics/spectrum.test.mjs` (integración numpy/trapezoid 200k): 3000 K sRGB (1.0, 0.484, 0.154) con x=0.436, y=0.405; 5800 K (1.0, 0.882, 0.828) con 0.326, 0.336; 10000 K (0.611, 0.695, 1.0) con 0.281, 0.288 (tol ±0.01 sRGB / ±0.005 cromaticidad). JS Simpson N=400 reproduce las anclas a 4 decimales.",
        "Monotonía R↓/B↑ de 3000→10000 K y rango [0,1]; fronteras T=1..1e6 sin NaN. Límite de dominio: a T<2000 K la transformada XYZ→sRGB D65 puede dar componentes negativas (fuera de gama), por lo que la monotonía no se exige fuera de 3000→10000 K."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-planck-band-glsl",
      "title": "planckBand band-integrado WGSL (T16.2 · W2.2)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "89-146",
        "symbols": [
          "PLANCK_C1_PER_NM",
          "PLANCK_C2_NM_K",
          "PLANCK_QUAD",
          "PLANCK_BAND_WGSL",
          "planckBand"
        ]
      },
      "formula": "\\lambda_i\\in[380,780]\\ {\\rm nm}\\quad(33\\ {\\rm nodos\\ Simpson},\\ N=32),\\qquad\nK_{c,i}=w_i\\,\\overline{\\mathrm{cmf}}_c(\\lambda_i)\\,\\frac{2hc^2}{\\lambda_i^5},\\qquad\nC2L_i=\\frac{hc/k}{\\lambda_i}",
      "related": [
        "phys-planck-band-ref",
        "phys-disk-nt",
        "phys-disk-multitemp",
        "phys-doppler-broad"
      ],
      "bullets": [
        "Reemplaza `planckRGB` (3 λ discretas) en `DISK_WGSL` (WGSL desde W2.2; antes DISK_GLSL): `planckBand(T)` integra `B_λ(T)` contra el cmf CIE y convierte a sRGB D65 con la misma matriz que `spectrum.js`; `diskEmit` consume `planckBand(g·T)*I` manteniendo el contrato de hue normalizado y la intensidad fuera (`I = g⁴·shape·turb·gain`).",
        "Cuadratura Simpson N=32 horneada compile-time: `var<private> C2L[33]` con `(hc/k)/λ_i` y `KL[99]` aplanado (`i*3+c`, canales R/G/B) con `w_i·cmf_c(λ_i)·2hc²/λ_i⁵`; coeficientes derivados de `src/physics/config.js` (`VIS_BAND_*_NM`, `PLANCK_QUAD_N`) y de `src/physics/spectrum.js` (cmf y `SRGB_MATRIX_D65` como fuente única). Arrays planos en WGSL (var<private>) para evitar arrays anidados, igual que el aplanado GLSL de T16.2.",
        "Guards numéricos float32: `max(T, PLANCK_T_FLOOR=200)`, `min(C2L[i]·invT, PLANCK_X_CLAMP=80)` (`exp(80) < 3.4e38`) y piso de normalización `PLANCK_NORM_FLOOR=1e-30`; sin clamp de x para `T ≥ 468 K` (x(380 nm, 468 K) = 80).",
        "Mirror JS `planckBandJS(T)` (float64, no bit-exacto con float32) en `src/render/shaders.js`, con la misma cuadratura y guards: ancla vs `spectrum.planckBandRGB(T, 400)` con maxErr 5.6e-3 en T ∈ [500, 30000] K (tol ±0.01); monotonía 3000→10000 K, piso de T determinista y extremos 1e6/1e9 finitos en `tests/render/shaders.test.mjs`.",
        "T19.3 añade `dopplerMixJS(T, sigma)` (mirror JS de la mezcla Doppler de 2 puntos en ln T sobre `planckBandJS`; `σ=0` ⇒ idéntico a `planckBandJS`) sin alterar `planckBand`/`planckBandJS` (detalle en phys-doppler-broad).",
        "Límites de validez: la cuadratura N=32 está calibrada contra la referencia N=400 en el rango 500–30000 K (N=24 sufre aliasing con la gaussiana σ=11.8 nm del cmf x̄; N=64 mejora 10× a coste 2×). El contrato de monotonía y el ancla numérica se declaran en ese dominio; fuera de él actúan los guards (piso T y clamp x)."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-disk-multitemp",
      "title": "Multi-temperatura del elemento resuelto (T16.3)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "147-326",
        "symbols": [
          "DISK_WGSL",
          "GN3",
          "GW3",
          "diskEmit"
        ]
      },
      "formula": "\\begin{aligned}\nemT(r)&=\\sum_q w_q\\,\\frac{s(r_q)}{s_{\\rm peak}}\\frac{1}{2}\\left[B(Tb_qe^{-\\sigma})+B(Tb_qe^{+\\sigma})\\right]\\\\\nTb_q&=g\\,T(r_q),\\qquad r_q={\\rm emid}+\\xi_q\\,{\\rm ehalf},\\qquad\n\\xi=\\left\\{-\\sqrt{\\frac{3}{5}},0,+\\sqrt{\\frac{3}{5}}\\right\\}\n\\end{aligned}",
      "related": [
        "phys-disk-nt",
        "phys-disk-g",
        "phys-planck-band-glsl",
        "phys-doppler-broad"
      ],
      "bullets": [
        "`diskEmit` integra el elemento radial resuelto `[r−ds/2, r+ds/2]` clippeado al anillo `[rIn, rOut]` con Gauss–Legendre 3 puntos: nodos `±√(3/5)` y pesos normalizados Σ=1 (`5/18, 4/9, 5/18`) en `src/physics/config.js` como `DISK_TEMP_NODE/W_EDGE/W_MID` (arrays WGSL `GN3`/`GW3` inyectados).",
        "Hue ponderado por `T⁴` (flujo del perfil NT): `emT = Σ_q w_q·(shape_q/shapePeak)·½·(planckBand(Tb_q·e^{−σ}) + planckBand(Tb_q·e^{+σ}))`, con `tempQ = T_peak·(shape_q/shapePeak)^{1/4}` y `Tb_q = g·tempQ` observado en cada nodo (T19.3: mezcla Doppler de 2 puntos en ln T, phys-doppler-broad); el límite `ds→0` colapsa a la fórmula puntual (idempotencia ≤1e-8) y `σ=0` reproduce T16.3 bit a bit.",
        "`g`/Doppler (`g = √(1−3M/r)/(1−Ω·b)` con `b` firmado), textura (turbulencia, ondas espirales, motas) y óptica del slab (transmitancia) siguen siendo puntuales: solo se integra el color/temperatura del elemento radial.",
        "`SCENE_FS_WGSL` (src/render/wgsl.js) pasa `ds = segLen / DISK_VOL_SAMPLES` (longitud de cada sub-muestra del segmento RK4 dentro del slab) a `diskEmit`, junto con `uDiskTemp`/`uDiskGain`, `rho` (T17.2) y `hs` (T19.2).",
        "Ancla `tests/render/shaders.test.mjs` (bloque 6): Gauss-3 vs Simpson N=400 independiente ≤0.01 en grilla r×ds que incluye el kink de `rIn` y ds reales 0.04–0.5 (error calibrado ≤7e-4; Gauss-2 insuficiente 2.3e-2); desde T19.3 la referencia y el integrando WGSL incluyen la mezcla Doppler de 2 puntos (TOL 0.01 sin relajar); idempotencia ds→0 ≤1e-8 y determinismo. Límites: T(r) es el perfil NT de disco delgado (sin correcciones relativistas del transporte vertical) y la cuadratura Gauss-3 está calibrada en ese dominio de ds y radios del disco."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-cloud-density",
      "title": "Campo de densidad de nubes: domain-warp + ridged fbm (T17.1)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "147-326",
        "symbols": [
          "DISK_WGSL",
          "cloudDensity",
          "vnoise3",
          "hash13"
        ]
      },
      "formula": "\\rho(q,z)=\\mathrm{smoothstep}\\left(\\mathrm{LO},\\mathrm{HI},\n\\frac{\\sum_{o=0}^{2}2^{-o}\\,\\mathrm{ridge}(n_o)^2}{\\sum_{o=0}^{2}2^{-o}}\\right),\\qquad\n\\mathrm{ridge}(n)=1-|2n-1|",
      "related": [
        "phys-disk-nt",
        "phys-cloud-coupling",
        "phys-disk-advphase",
        "shaders-module"
      ],
      "bullets": [
        "`cloudDensity(vec3<f32> qz)` en `DISK_WGSL` (WGSL desde W2.2): domain-warp de 3 canales de `vnoise3` (offsets 31.7/57.3/91.1; canal z con permutación zyx×1.31; amplitud `CLOUD_WARP`), ridged fbm de 3 octavas sobre `vnoise3` (ridge², ganancia 0.5, lacunaridad 2.07) y `smoothstep(CLOUD_LO, CLOUD_HI, sum/norm)`; salida [0,1] determinista vía `hash13` (A3/A4).",
        "Constantes en `src/physics/config.js` inyectadas compile-time (`toFixed(2)`): `CLOUD_FREQ=0.7`, `CLOUD_WARP=0.7`, `CLOUD_LO=0.35`, `CLOUD_HI=0.7`.",
        "Calibración en el anillo (`tests/render/shaders.test.mjs` bloque 7, LCG fijo, 2000 muestras): media 0.458, contraste p99−p50 0.603, voids (ρ<0.05) 0.297, grumos (ρ>0.7) 0.367; anclas exigidas: media ∈ [0.35, 0.58], p99−p50 ≥ 0.45, voids ≥ 20%, grumos ≥ 28%.",
        "Mirror JS `cloudDensityJS(x,y,z)` + `vnoise3JS` (float64, no bit-exacto con float32) en `src/render/shaders.js`; verifica rango [0,1] en grilla y fronteras (q=0, z=0, coords 1e4, 1e-9), determinismo estricto. La entrada es el marco co-rotante q de `diskCloudRho`; el campo no advecta por sí mismo.",
        "Historia: el diagnóstico §7.10 detectó que la turbulencia previa modulaba solo brillo con ruido suave sin umbrales; T17.1 introduce campo+mirror+tests sin cambiar render (gates bit-idénticos)."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-cloud-coupling",
      "title": "Acople emisión/absorción a la nube: auto-oclusión (T17.2)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "147-326, 359-483",
        "symbols": [
          "DISK_WGSL",
          "SCENE_FS_WGSL",
          "cloudOpacity",
          "diskCloudRho",
          "diskEmit"
        ]
      },
      "formula": "\\mathrm{op}(\\rho)=\\rho_{\\rm floor}+(1-\\rho_{\\rm floor})\\rho,\\qquad\nw=\\kappa\\,\\mathrm{dens}\\,\\mathrm{op}(\\rho)\\,ds,\\qquad\nI_{\\rm em}=\\mathrm{turb}\\,\\mathrm{op}(\\rho)\\,E_{\\rm norm}+A_{\\rm part}\\,pk+hs",
      "related": [
        "phys-cloud-density",
        "phys-disk-volume",
        "phys-disk-particles",
        "phys-disk-nt",
        "phys-time-delay",
        "phys-doppler-broad"
      ],
      "bullets": [
        "`cloudOpacity(rho) = 0.15 + 0.85·rho` (`CLOUD_RHO_FLOOR=0.15`): piso de gas en voids; ρ=1 ⇒ opacidad 1 exacta (compositing T15.2b intacto: `trans=exp(−Σκ·dens·ds)`) y ρ=0 ⇒ piso apenas absorbente (ancla analítica en tests bloque 8).",
        "`diskCloudRho(p, rIn, rOut, time)`: densidad de nube en el marco co-rotante (rota p.xy por `diskAdvPhase` y evalúa `cloudDensity(vec3(q, p.z))`); devuelve 0 fuera del anillo [rIn, rOut].",
        "Loop volumétrico (`SCENE_FS_WGSL` en `src/render/wgsl.js`, antes FS_SOURCE de main.js): por sub-muestra `rho = diskCloudRho(sp, U.uDiskIn, U.uDiskOut, U.uTime)`; desde T19.2 también `hs = hotspotField(sp, U.uDiskIn, U.uDiskOut, tRet)` (retardo de vuelo, phys-time-delay); `diskEmit(..., ds, rho, hs)` y profundidad óptica `w = κ·dens·cloudOpacity(rho)·ds`; `trans *= exp(−w)` y `diskAcc += em·w·trans` ⇒ auto-oclusión coherente (lanes/voids oscuros donde ρ baja).",
        "Emisión: `I = g⁴·(turb·cloudOpacity(rho)·CLOUD_EMIT_NORM + PARTICLE_AMP·pk + hs)·outer·gain` con `CLOUD_EMIT_NORM=1.85` (compensación de luminancia media 1/0.54); hue `planckBand`/multi-temperatura T16.2–T16.3 con mezcla Doppler T19.3 (phys-doppler-broad), g⁴ y perfil NT intactos; motas aditivas T15.9b (`pk`) y hotspots (`hs`, T19.2) aditivos.",
        "Gates T17.2: sombra bit-idéntica (alpha del FBO intacta), disco 0.5383/0.5153 (780×580 / 1080p), dentro de [0.30, 0.85]; captura con lanes de auto-oclusión."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-disk-advphase",
      "title": "Fase de advección co-rotante con cota de enrollado (T17.3)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "147-326",
        "symbols": [
          "DISK_WGSL",
          "diskAdvPhase",
          "diskCloudRho",
          "diskEmit"
        ]
      },
      "formula": "\\begin{aligned}\n\\varphi(r,t)&=6r_c^{-3/2}t+W_{\\rm cap}\\tanh\\left(\\frac{6(r^{-3/2}-r_c^{-3/2})t}{W_{\\rm cap}}\\right)\\\\\nr_c&=\\frac{49}{36}r_{\\rm in},\\qquad W_{\\rm cap}=\\pi\n\\end{aligned}",
      "related": [
        "phys-disk-nt",
        "phys-cloud-coupling",
        "phys-disk-volume"
      ],
      "bullets": [
        "`diskAdvPhase(r, rIn, time)`: rotación rígida en `rC = (49/36)·rIn` (pico NT, sin cizalla) + diferencial `6·(r^-3/2 − rc^-3/2)·t` saturada suavemente con `tanh` a `DISK_ADV_WCAP = π` radianes (`rigid + π·tanh(diff/π)`).",
        "Límite t→0: tanh lineal ⇒ `6·r^-3/2·t`, exactamente la fase kepleriana previa (test ≤1e-12 en r∈{rIn, 8, 12, rOut}); en r=rC el diferencial es nulo para todo t y coincide con la rígida.",
        "Acota el diferencial |φ−rigid| ≤ π para todo t (probado t∈{1,10,100,1e4,1e6} en todo el anillo); elimina estrías radiales/aliasing por enrollado de cizalla a uTime grande.",
        "Consumida por `diskEmit` (marco co-rotante de motas/turbulencia y espirales `sin(2φ − 2·diskAdvPhase + 5·ln r)`, que conserva el límite t→0 `12·r^-3/2·t`), por `diskCloudRho` (misma fase ⇒ nube y emisión giran coherentes) y por `hotspotField` (T19.1: cada mancha co-rota a su radio `ri`).",
        "Config: `DISK_ADV_RC = 49/36`, `DISK_ADV_WCAP = π` en `src/physics/config.js`; retirada la fase sin cota `6·pow(r,−1.5)·time` (pin negativo en tests bloque 9)."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-hotspot-field",
      "title": "Hotspots orbitantes del disco (T19.1)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "147-326",
        "symbols": [
          "DISK_WGSL",
          "hotspotField",
          "diskAdvPhase"
        ]
      },
      "formula": "\\begin{aligned}\nhs(q,t)&=\\min\\left(A_{\\max},\\sum_i A_i\\exp\\left(-\\frac{|q_{xy}-c_i(t)|^2}{\\sigma_i^2}\\right)\\right)\\\\\nc_i(t)&=r_i\\left(\\cos(\\phi_i+\\Phi(r_i,t)),\\sin(\\phi_i+\\Phi(r_i,t))\\right)\n\\end{aligned}",
      "related": [
        "phys-disk-nt",
        "phys-disk-advphase",
        "phys-time-delay",
        "phys-doppler-broad",
        "tst-hito19-anchors"
      ],
      "bullets": [
        "`hotspotField(vec3<f32> p, f32 rIn, f32 rOut, f32 time)` en `DISK_WGSL` (WGSL desde W2.2): campo de `HOTSPOT_N = 5` manchas gaussianas 2D (columna sobre el plano; el espesor vertical lo da el slab), co-rotantes a su radio `ri` vía `ph + diskAdvPhase(ri, rIn, time)` (cizalla acotada T17.3) y nulas fuera del anillo `[rIn, rOut]`.",
        "Parámetros deterministas por `hash13(vec3(fi, HOTSPOT_SEED = 17.3, ·))` con offsets 1.7/5.3/9.1/3.9 (A3, sin estado): radio `ri = mix(rIn + 0.10w, rOut − 0.10w, h0)` ∈ [rIn+0.10w, rOut−0.10w] (`w = rOut−rIn`), fase `ph = 2π·h1`, amplitud `amp = HOTSPOT_AMP·(0.45 + 0.55·h2)` ∈ [0.45, 1.0]·HOTSPOT_AMP y sigma `sig = HOTSPOT_SIGMA·(0.7 + 0.6·h3)` ∈ [0.7, 1.3]·HOTSPOT_SIGMA (`HOTSPOT_AMP = 0.85`, `HOTSPOT_SIGMA = 1.1` en `src/physics/config.js`).",
        "Suma gaussiana `amp·exp(−|p.xy − c|²/sig²)` recortada a `HOTSPOT_AMP` (los solapes no divergen) ⇒ rango [0, HOTSPOT_AMP].",
        "Brillo aditivo: `hs` entra en `diskEmit` sumado dentro de `I = g⁴·(turb·cloudOpacity(ρ)·1.85 + PARTICLE_AMP·pk + hs)·outer·gain`; NO modifica opacidad/transmitancia ni alpha (`alpha = captured`) ⇒ sombra y cobertura del gate bit-idénticas.",
        "Mirror JS `hotspotFieldJS(x, y, z, rIn, rOut, time)` + helper privado `advPhaseJS` replican la generación `hash13` (`hashStarJS`) y `diskAdvPhase` en float64 (NO bit-exacto con float32); anclas de determinismo/rango/fronteras/co-rotación en tests bloque 11 (tst-hito19-anchors)."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-time-delay",
      "title": "Retardo de tiempo de vuelo de la variabilidad (T19.2)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "359-483",
        "symbols": [
          "SCENE_FS_WGSL",
          "sPrev",
          "segLen",
          "tRet",
          "hotspotField",
          "diskEmit"
        ]
      },
      "formula": "s\\mathrel{+}=|\\mathrm{pos}-p_{\\rm prev}|,\\qquad\nt_{\\rm ret}=u_{\\rm time}-(s_{\\rm prev}+f\\,\\mathrm{segLen}),\\qquad\nhs=\\mathrm{hotspotField}(sp,r_{\\rm in},r_{\\rm out},t_{\\rm ret})",
      "related": [
        "phys-hotspot-field",
        "phys-disk-volume",
        "phys-cloud-coupling",
        "tst-hito19-anchors"
      ],
      "bullets": [
        "Origen en la cámara: `sPrev = 0.0` (s=0 ⇒ t_ret=uTime). Cada paso del loop RK4 acumula la longitud del segmento `sPrev += length(pos − pPrev)` — siempre, cruce o no del slab — como longitud de trayectoria del rayo.",
        "Por sub-muestra `j` del slab: `frac = (j + jit)/DISK_VOL_SAMPLES`, `segLen = length(pos − pPrev)`, `tRet = uTime − (sPrev + frac·segLen)` (c=1 en unidades geométricas; no añade uniform: `uTime` sigue siendo el tiempo observado).",
        "`float hs = hotspotField(sp, uDiskIn, uDiskOut, tRet)` se pasa a `diskEmit(..., ds, rho, hs)` y se suma aditivo en `I`; el resto de emisión/variabilidad (turbulencia, nubes, motas) sigue evaluándose en `uTime`.",
        "Aproximación etiquetada: retardo geométrico euclidiano con c=1 a lo largo del rayo ya ray-marcheado por la geodésica nula (no es tiempo nulo exacto de la métrica); s no decreciente ⇒ t_ret no creciente a lo largo del rayo. La emisión aditiva no toca la opacidad ⇒ sombra bit-idéntica.",
        "Anclas tests bloque 11: pins de fuente (`sPrev = 0.0`, acumulación por segmento, `tRet`, `hs` en `diskEmit`), monotonía del retardo con segmentos ≥ 0 (incluido segmento de longitud 0, frontera) y Σ segmentos = 0.54 exacto."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-doppler-broad",
      "title": "Ensanchamiento Doppler local en ln T (T19.3)",
      "tag": "disco",
      "status": "vigente",
      "source": {
        "file": "src/render/wgsl.js",
        "lines": "111-112, 147-326",
        "symbols": [
          "DOPPLER_EM",
          "DOPPLER_EP",
          "DISK_WGSL",
          "planckBand",
          "diskEmit"
        ]
      },
      "formula": "B_{\\rm mix}(T_b)=\\frac{1}{2}\\left[B(T_b e^{-\\sigma})+B(T_b e^{+\\sigma})\\right],\\qquad\nT_b=g\\,\\mathrm{tempQ},\\qquad \\sigma=0.06",
      "related": [
        "phys-disk-multitemp",
        "phys-planck-band-glsl",
        "phys-disk-g",
        "tst-hito19-anchors"
      ],
      "bullets": [
        "Mecanismo: stencil simétrico de 2 puntos en `ln T` por nodo Gauss–Legendre del elemento radial (T16.3) sobre la temperatura observada `Tb = g·tempQ`; nodos `Tb·e^{∓σ}` con peso ½ y coeficientes compile-time `DOPPLER_EM = e^{−σ}`, `DOPPLER_EP = e^{+σ}` a 6 decimales derivados de `DOPPLER_SIGMA = 0.06` (`src/physics/config.js`, A4).",
        "Propiedades: media 0 en ln T y varianza σ² exacta (anchura espectral local); convexidad por pesos positivos Σ=1 y simetría de nodos; continuidad σ→0 con desviación O(σ²); frontera T→0 / T=1e-9 cae al piso `PLANCK_T_FLOOR` sin NaN/Inf.",
        "Límite σ=0: `0.5·(planckBand(Tb) + planckBand(Tb)) = planckBand(Tb)` exacto en FP ⇒ bit-idéntico a T16.3 sin rama; el ancla T16.3 (bloque 6) se actualizó con la misma mezcla (Gauss-3/Simpson/point, TOL 0.01 sin relajar).",
        "Mirror JS `dopplerMixJS(T, sigma)` sobre `planckBandJS` (float64, NO bit-exacto con float32) en `src/render/shaders.js`: `σ=0` devuelve deepEqual exacto a `planckBandJS(T)`; ancla numérica de varianza σ², convexidad/simetría y continuidad en `tests/render/shaders.test.mjs` (tst-hito19-anchors).",
        "Coste: 2× `planckBand` por nodo en lugar de 1 (medido: 780×580 9.4→12.1 s y 1080p 41→54 s wall, dentro del budget de gate); sombra bit-idéntica (frac=0.0401/0.0347).",
        "Límite de alcance: σ es una anchura local homogénea (constante), no una dispersión σ_v(r) térmica+cizalla calculada por radio; el jet se omite en este hito (Kerr habilitado por el Hito 20, cerrado 2026-12-16; el jet sigue fuera de alcance, hito posterior)."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-units-scale",
      "title": "Unidades físicas de display: presets de masa (T15.3)",
      "tag": "unidades",
      "status": "vigente",
      "source": {
        "file": "src/physics/units.js",
        "lines": "87-114",
        "symbols": [
          "MASS_PRESETS",
          "rsKm",
          "diskTempK",
          "shadowDiamUas",
          "UAS_PER_RAD",
          "KPC_KM",
          "DISK_T_REF_MASS_SUN"
        ]
      },
      "formula": "r_s=\\frac{2GM}{c^2},\\qquad T\\propto M^{-1/4},\\qquad\n\\varnothing_{\\rm sombra}=\\sqrt{27}\\,r_s",
      "related": [
        "sup-units-module",
        "obs-module"
      ],
      "bullets": [
        "Selector SOLO de display: el contrato interno `M = 1` queda intacto (B6); los presets escalan únicamente las magnitudes visibles del HUD.",
        "`MASS_PRESETS` congelado con masa solar + distancia de literatura: estelar 10 M☉ a ~2.4 kpc, Sgr A* 4.3e6 M☉ a 8.28 kpc (GRAVITY), M87* 6.5e9 M☉ a 16.8 Mpc (EHT).",
        "`rsKm(massSun)`: r_s(Sun) = 2.953250077 km (CODATA 2018), con anclas validadas en sympy antes de codificar; usa `kmPerGeomUnit`.",
        "`diskTempK(massSun)`: T ∝ M^(−1/4) anclada al pico Novikov-Thorne (`DISK_T_PEAK = 6500 K` en `DISK_T_REF_MASS_SUN = 10 M☉`) ⇒ 253.8 K para Sgr A* y 40.5 K para M87*.",
        "`shadowDiamUas(massSun, distKpc)`: ∅ angular = √27·r_s / d con `UAS_PER_RAD` y `KPC_KM` ⇒ Sgr A* 53.27 µas (EHT mide 48.7±7), M87* 39.69 µas."
      ],
      "tab": "disco"
    },
    {
      "id": "phys-ship-geodesic",
      "title": "Geodésica temporal de la nave",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "130-153",
        "symbols": [
          "shipAccel",
          "shipAngMom"
        ]
      },
      "formula": "\\vec{a}=-\\left(\\frac{M}{r^2}+\\frac{3ML^2}{r^4}\\right)\\hat{r},\\qquad\n\\ddot{r}=-\\frac{M}{r^2}+\\frac{L^2}{r^3}-\\frac{3ML^2}{r^4}",
      "bullets": [
        "Ecuación cartesiana exacta (G=c=1, d/dτ tiempo propio) con L = |r⃗×v⃗| conservado sin empuje.",
        "El término +L²/r³ es centrífugo de coordenadas polares; en la segunda derivada cartesiana d²r⃗/dτ² ya está incluido — añadirlo a a⃗ lo contaría dos veces y desplazaría periastron/ISCO.",
        "Verificado numéricamente contra la ecuación de Binet independiente u′ + u = M/L² + 3Mu² (T1.6/T1.7).",
        "Reproduce el preceso 6πM/(a(1−e²)) y la ISCO en r = 6M.",
        "Overflow-safe (T14.7): el término 3ML²/r⁴ se evalúa como 3M·(L/r²)² — matemáticamente idéntico, evita el desborde de L² en r extremos (NaN observado a r ~ 1e109 con empuje sostenido de 500 s propios)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-ship-energy",
      "title": "Energía específica Ẽ",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "159-169",
        "symbols": [
          "shipEnergy"
        ]
      },
      "formula": "\\tilde{E}^2=\\dot{r}^2+\\left(1-\\frac{2M}{r}\\right)\\left(1+\\frac{L^2}{r^2}\\right)",
      "bullets": [
        "Forma cartensiana equivalente: Ẽ² = (1−2M/r)(1+v²) + 2M(r⃗·v⃗)²/r³.",
        "Se evalúa con la forma radial (más limpia numéricamente); constante del movimiento sin empuje (invariante del oráculo a 1e-10).",
        "Overflow-safe (T14.7): el término L²/r² se evalúa como (L/r)² (idéntico; sin desborde a r extremos, igual que shipAccel/shipAngMom)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-propagate",
      "title": "Propagación RK4 de la nave",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "184-263",
        "symbols": [
          "propagateShip"
        ]
      },
      "bullets": [
        "Estado 6D [x, y, z, vx, vy, vz] o 7D (+t coordenado en la posición 6, T14.7); integra con RK4 (paso dt) la aceleración exacta shipAccel.",
        "L se recalcula del estado en CADA etapa RK4 (T14.7: ya no se congela en t=0 — con empuje no se conserva; sin empuje queda como invariante del oráculo).",
        "El empuje propio entra boosteado como 4-aceleración por etapa (shipThrustBoost, T14.7), no como aceleración constante suma; ver phys-thrust-4accel.",
        "La 7ª componente de la derivada integra el reloj coordinado dt/dτ = Ẽ/f instantáneo (phys-coord-clock), congelado bajo el floor.",
        "Opcional horizonR: corte al cruzar el horizonte → { captured }. La salida SIEMPRE trae t en la posición 6."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-thrust-4accel",
      "title": "Empuje como 4-aceleración (T14.7)",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "166-213",
        "symbols": [
          "shipThrustBoost"
        ]
      },
      "formula": "\\vec{A}=\\vec{T}+(\\gamma_w-1)(\\vec{T}\\cdot\\hat{w})\\hat{w},\\qquad\n\\gamma_w=\\frac{\\tilde{E}}{\\sqrt{f}}",
      "related": [
        "phys-ship-geodesic",
        "phys-coord-clock"
      ],
      "bullets": [
        "El empuje propio T⃗ (vector espacial en el marco de reposo de la nave) se boostea al marco estático LOCAL y contribuye al ODE coordenado d²x⃗/dτ²: A⃗ = T + (γ_w−1)(T·ŵ)ŵ con γ_w = Ẽ/√f (factor de Lorentz local U^t̂).",
        "ŵ = UNITARIO de la velocidad estática local w⃗ = (v_r/Ẽ)·r̂ + (√f·|v⃗_t|/Ẽ)·ŝ. Bug corregido en la implementación: ŵ sin normalizar subestimaba el boost (límite plano v(10) = 58.4 en vez de sinh(5) = 74.2).",
        "Conversión ortonormal→cartesiana del modelo: componente radial ×√f, tangencial tal cual (métrica espacial f⁻¹dr² + r²dΩ²). A·U = 0 exacto por construcción (4-aceleración ortogonal a la 4-velocidad).",
        "Regularización de frontera: f ≤ SHIP_COORD_T_FLOOR (1e-6) — cerca del horizonte no hay marco estático definido ⇒ T entra sin boostear (el reloj coordinado también se congela ahí, phys-coord-clock).",
        "Anclas: límite plano v(τ) = sinh(ατ), x = (cosh(ατ)−1)/α, t = sinh(ατ)/α (error RK4 ~1e-6, ship.test); hover en r = 10 con α propio = M/(r²√f) ⇒ estado espacial estrictamente invariante y t = 0.1/√0.8."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-coord-clock",
      "title": "Reloj coordinado dt/dτ = Ẽ/f (T14.7)",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "215-263",
        "symbols": [
          "propagateShip"
        ]
      },
      "formula": "\\frac{dt}{d\\tau}=\\frac{\\tilde{E}}{f},\\qquad f=1-\\frac{2M}{r}",
      "related": [
        "phys-thrust-4accel",
        "phys-ship-energy",
        "sim-telemetry"
      ],
      "bullets": [
        "El estado de propagateShip pasa a 7D: [x, y, z, vx, vy, vz, t] con t = tiempo coordenado de Schwarzschild (ausente ⇒ 0); la salida siempre trae t en la posición 6.",
        "El reloj se integra como 7ª componente de la derivada: Ẽ/f instantáneo por etapa RK4; se CONGELA bajo f ≤ SHIP_COORD_T_FLOOR (divergencia en el horizonte: dt/dτ → ∞).",
        "ship.coordTime acumula out.state[6] por tick (ship.js stepShip); validación fail-fast (finito ≥ 0).",
        "DTO (T14.7, deriva justificada por el usuario): telemetry.missionTime = t coordenado (ship.coordTime) y properTime = τ (ship.time) — ya no son idénticos en vuelo.",
        "Anclas: caída radial desde reposo t(10→5) = 34.1883731524647 vs cuádratura mpmath (<1e-4), y t > τ closed-form; circular r = 10: missionTime = properTime·10/√70 (Ẽ/f constante; sim.test). Fuera del horizonte Ẽ ≥ √f ⇒ dt/dτ ≥ 1/√f > 1 (missionTime ≥ properTime)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-orbit-anchors",
      "title": "Anclas orbitales (T1.7)",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/gravity.js",
        "lines": "228-246",
        "symbols": [
          "shipCircularL",
          "freeFallTau"
        ]
      },
      "formula": "L_{\\rm circ}^2=\\frac{Mr^2}{r-3M},\\qquad\nr(\\eta)=\\frac{r_0}{2}(1+\\cos\\eta),\\qquad\n\\tau(\\eta)=\\sqrt{\\frac{r_0^3}{8M}}(\\eta+\\sin\\eta)",
      "bullets": [
        "Órbita circular temporal: sólo existe para r > 3M (esfera de fotones); estable para r > 6M (ISCO). shipCircularL aborta en r ≤ 3M.",
        "Caída radial desde reposo: cicloidal cerrada con η = arccos(2r/r0 − 1); dominio 0 < r ≤ r0.",
        "freeFallTau es finita en el horizonte (r = 2M) y en la singularidad (r → 0: τ → π√(r0³/8M)); referencia analítica independiente de propagateShip."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-orbit-constants",
      "title": "Constantes orbitales exactas y observables del HUD (T12.3)",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/observables.js",
        "lines": "84-129",
        "symbols": [
          "escapeSpeedLocal",
          "circAngMom",
          "circEnergy",
          "localSpeed"
        ]
      },
      "formula": "v_{\\rm esc}=\\sqrt{\\frac{2M}{r}},\\quad\nL_{\\rm circ}=\\sqrt{\\frac{Mr^2}{r-3M}},\\quad\n\\tilde{E}_{\\rm circ}=\\frac{r-2M}{\\sqrt{r(r-3M)}},\\quad\nv_{\\rm loc}=\\sqrt{1-\\frac{f}{\\tilde{E}^2}}",
      "bullets": [
        "Cantidades EXACTAS de Schwarzschild (unidades G=c=1), anclas verificadas con sympy (MCP math-physics) antes de codificar: Ẽ_circ(4M) = 1 (circular marginalmente ligada; Ẽ=1 solo en r=4M), Ẽ_circ(6M) = 2√2/3 = √(8/9) (ISCO), v_loc(circ,6M) = 1/2, L_circ(6M) = 2√3 M, L_circ → ∞ al 3M⁺, v_loc²(circ) = M/(r−2M).",
        "Dominios exactos con abort: circulares exigen r > 3M (dentro de la esfera de fotones NO existen órbitas circulares); v_loc exige r > 2M (observador estático) y Ẽ² > f (no evanescente); v_esc = √(r_s/r) ≥ 1 en el horizonte = sin escape.",
        "Consecuencia pedagógica exacta: las circulares 3M < r < 4M son NO ligadas (Ẽ > 1 ⇒ v_loc > v_esc); el HUD muestra ligadura (Ẽ vs 1), v_esc vs v_loc y L vs L_circ(r).",
        "circAngMom es equivalente bit a bit a gravity.shipCircularL (misma fórmula en las capas física/observables; anclas compartidas en tests).",
        "DTO: telemetry += L y energy (11 claves, T12.3b) recalculadas con shipAngMom/shipEnergy; on-shell (salida del integrador) Ẽ² = ṙ² + f(1+L²/r²) también dentro del horizonte porque v es velocidad debida (ancla √(M/(r−3M)))."
      ],
      "related": [
        "phys-orbit-anchors",
        "phys-ship-energy"
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-ship-state",
      "title": "ship.js: estado de la nave y spawn",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/ship.js",
        "lines": "1-34",
        "symbols": [
          "createShip"
        ]
      },
      "formula": "p=r(1+e),\\qquad L^2=\\frac{p^2M}{p-M(3+e^2)}",
      "bullets": [
        "Objeto dato puro + dinámica; capa pura (A1): la geodésica temporal la integra propagateShip (T1.6), reutilizada para los ticks con empuje.",
        "Spawn: periastro a radio r con excentricidad e e inclinación i; fase azimutal φ0 derivada de la semilla (stream \"ship\", A3).",
        "Forma unificada de Darwin (M general); en e=0 reduce exactamente a la circular temporal L_circ² = M·r²/(r−3M).",
        "Dominio físico: r > 0, e ≥ 0, i ∈ [0, π] y p > M(3+e²) (garantiza L² > 0; en e=0 equivale a r > 3M).",
        "Determinista por semilla: mismo (seed, opts) ⇒ nave idéntica (deep-equal)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-ship-orientation",
      "title": "Orientación inicial",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/ship.js",
        "lines": "18-26",
        "symbols": [
          "IDENTITY_ORIENT"
        ]
      },
      "bullets": [
        "Matriz de rotación identidad 3×3: sin ambigüedad de sign, a diferencia de un cuaternión.",
        "La rota la capa de actitud (T4.x), no los propulsores."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-radial-fall",
      "title": "Caída radial (spawn en reposo, T5.1)",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/ship.js",
        "lines": "61-66",
        "symbols": [
          "createShip",
          "freeFallTau"
        ]
      },
      "bullets": [
        "Spawn en reposo: L = 0; la geodésica de Darwin (p/L) no aplica — la trayectoria es la cicloidal de freeFallTau."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-steptick",
      "title": "Un tick de la nave (stepShip)",
      "tag": "nave",
      "status": "vigente",
      "source": {
        "file": "src/physics/ship.js",
        "lines": "216-236",
        "symbols": [
          "stepShip"
        ]
      },
      "bullets": [
        "RK4 de la geodésica temporal (L instantáneo por paso) + empuje constante del frame + consumo de combustible.",
        "Combustible: burn = FUEL_BURN_RATE·(|a_empuje|/THRUST_MAX)·dt (un eje a tope = 1 kg/s); empuje completo si hay combustible al inicio del tick; resultado truncado a 0 (nunca negativo); sin combustible, empuje no-op.",
        "La dirección del brake se congela en v del inicio (error O(dt²), consistente con el paso fijo).",
        "Captura (T2.3): r ≤ horizonR (default RS) ⇒ alive=false, lastSignal = {pos, r, time} del tick de captura; a partir de ahí la nave queda CONGELADA (stepShip devuelve el mismo objeto).",
        "Daño por mareas (T2.4, opt-in opts.tidal): damage += HULL_DAMAGE_RATE·tidalWarning(r)·dt; destrucción instantánea si r < destroyR (default 1.2·RS) o damage ≥ 1.",
        "La destrucción por mareas TIENE PRECEDENCIA sobre la captura del horizonte: destroyR > RS, así que toda trayectoria que alcanza r ≤ horizonR con tidal activo cruzó antes r < destroyR.",
        "Devuelve una nave NUEVA congelada; thrust = |a_empuje|/THRUST_MAX (0 si no hay)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "phys-capture-event",
      "title": "Evento ship_consumed",
      "tag": "eventos",
      "status": "vigente",
      "source": {
        "file": "src/physics/ship.js",
        "lines": "308-310",
        "symbols": [
          "shipConsumedEvent"
        ]
      },
      "bullets": [
        "Se emite SOLO en la transición alive true→false: garantiza 1× por vida (tras la captura stepShip es no-op de identidad y prev === next).",
        "Puro: no muta ni depende del reloj. Invariante verificado por el oráculo (capture-idempotency, T6.6)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "sim-rng-module",
      "title": "rng.js: PRNG mulberry32 (A3)",
      "tag": "PRNG",
      "status": "vigente",
      "source": {
        "file": "src/physics/rng.js",
        "lines": "1-2",
        "symbols": [
          "rngNext",
          "randInt",
          "pick",
          "streamState",
          "deriveSeed"
        ]
      },
      "bullets": [
        "Puro y determinista; regla A3: RNG externo prohibido en lógica. Estado uint32 explícito: rngNext(state) → {value, state}.",
        "Un paso de mulberry32: equivalente funcional del generador closure estándar.",
        "randInt: entero en [0, maxExclusive); pick: elemento arbitrario de un array no vacío.",
        "streamState: estado inicial aislado por subsistema — deriva un uint32 de (semilla global, nombre); nombres o semillas distintas producen streams no colisionantes.",
        "deriveSeed (T4.8): semilla derivada para reinicios — un paso mulberry32 sobre el stream nombrado; misma (seed, purpose) ⇒ misma semilla nueva; seeds distintas ⇒ semillas distintas (prácticamente seguro)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "sim-state-module",
      "title": "state.js: estado como dato puro (T1.9)",
      "tag": "estado",
      "status": "vigente",
      "source": {
        "file": "src/physics/state.js",
        "lines": "1-28",
        "symbols": [
          "isKnownPhase",
          "createState"
        ]
      },
      "bullets": [
        "CAPA PURA (A1): sin DOM. Inmutabilidad: createState/transition devuelven objetos congelados; un comando inaplicable devuelve el MISMO estado (no-op).",
        "isKnownPhase (B1/T6.2a): fuente única de verdad — sim.js y hud.js lo importan en vez de duplicar el Set; el Set nunca se exporta (inmutabilidad real).",
        "Máquina de estados: boot --start--> flying --capture--> captured; \"capture\" lo dispara la física al cruzar el horizonte (T2.3), nunca la entrada.",
        "Vector de nave: 6 números finitos [x, y, z, vx, vy, vz] (la forma que consume propagateShip).",
        "Validación completa fail-fast (la usan transition y canonicalState); claves extra de futuras fases admitidas: el validador solo comprueba las seis canónicas, la serialización generaliza sobre lo que exista.",
        "createState: estado inicial en fase boot; rngState se deriva de la semilla vía streamState (A3: toda aleatoriedad nace de una semilla inyectada); ship se copia — el array del llamador puede mutar después sin tocar el estado."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "sim-transition",
      "title": "transition: transición de fase pura",
      "tag": "estado",
      "status": "vigente",
      "source": {
        "file": "src/physics/state.js",
        "lines": "77-79",
        "symbols": [
          "transition"
        ]
      },
      "bullets": [
        "Comando inexistente o inaplicable en la fase actual ⇒ no-op: se devuelve el MISMO objeto congelado (identidad estricta, CA de T1.9).",
        "Map.get con comandos arbitrarios (\"constructor\", \"__proto__\") devuelve undefined ⇒ no-op seguro."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "sim-canonical",
      "title": "Serialización canónica (contrato del oráculo)",
      "tag": "estado",
      "status": "vigente",
      "source": {
        "file": "src/physics/state.js",
        "lines": "87-109",
        "symbols": [
          "canonicalState"
        ]
      },
      "bullets": [
        "Recursiva: claves ordenadas, números exactos (JSON.stringify es round-trip shortest), -0 → 0; NaN/Infinity abortan; tipos no serializables (undefined, function, bigint, symbol) abortan.",
        "canonicalState: string canónico del estado completo; valida la forma ANTES de serializar — un estado corrupto aborta ahí (mismo criterio que el oráculo, T1.10)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "sim-tick-order",
      "title": "Orden canónico del tick (contrato T2.5)",
      "tag": "sim",
      "status": "vigente",
      "source": {
        "file": "src/physics/sim.js",
        "lines": "1-27",
        "symbols": [
          "stepSim",
          "createSim"
        ]
      },
      "bullets": [
        "1. comandos — valida el frame y aplica transiciones de fase (\"start\"); el empuje solo tiene efecto en fase \"flying\".",
        "2. física nave — stepShip (RK4 + empuje + combustible + captura/mareas) si la fase es \"flying\"; si no, la nave se conserva (congelada).",
        "3. observables — magnitudes derivadas del tick (r; T2.6 amplía a telemetría completa).",
        "4. eventos — cola derivada de la TRANSICIÓN de la nave (shipConsumedEvent), ANTES de compactar: el evento de captura existe en la cola en el mismo tick en que la fase pasa a \"captured\".",
        "5. compactar — sincroniza state.ship (vector), materializa la transición \"capture\" y avanza tick/simTime. Convención del oráculo: el tick de muerte NO avanza tick/simTime (es el tick terminal). Tick sin física (boot/captured con nave muerta): el estado conserva identidad (misma referencia).",
        "Decisión de diseño (2026-12-13, opción a con el usuario): state.ship SIGUE siendo el vector de 6 números que consume propagateShip y serializa el oráculo; el objeto de nave completo vive en sim.ship; el puente [...pos, ...vel] se sincroniza en la compactación.",
        "Inmutabilidad: createSim/stepSim devuelven objetos congelados; las allocations por tick son el contrato aceptado de la capa pura — el pooling de A5 aplica a la capa DOM (main.js/render.js), que consume estos datos de solo lectura."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "sim-frame",
      "title": "createSim y validación de frame",
      "tag": "sim",
      "status": "vigente",
      "source": {
        "file": "src/physics/sim.js",
        "lines": "59-116",
        "symbols": [
          "createSim",
          "stepSim"
        ]
      },
      "bullets": [
        "hullOpts (captura + mareas, T2.3/T2.4) se validan una sola vez en createSim (fail-fast temprano, sin coste por tick).",
        "Validación de frame: los NIVELES de los comandos los valida shipThrustAccel (vía stepShip) cuando la física corre; aquí solo se comprueba la forma contenedora, porque en boot/captured los comandos de empuje se ignoran por diseño.",
        "opts: {r, e, inclination} → createShip; {horizonR, tidal, warnR, destroyR} → hullOpts.",
        "frame: {commands?, dt?, phaseCommand?} — todos opcionales (defaults: {}, DT_SIM, null)."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "sim-accumulator",
      "title": "Acumulador de timestep fijo (T4.2)",
      "tag": "sim",
      "status": "vigente",
      "source": {
        "file": "src/physics/sim.js",
        "lines": "223-234",
        "symbols": [
          "advanceAccumulator"
        ]
      },
      "bullets": [
        "Frame pacing (A2): el runtime inyecta elapsed real; el acumulador lo trocea en ticks de DT_SIM. Estado {carry} en segundos.",
        "advanceAccumulator es PURO: devuelve un objeto NUEVO congelado {ticks, carry} y nunca muta la entrada.",
        "elapsed no finito o negativo ⇒ 0 ticks (carry se conserva; frontera).",
        "ticks = floor((carry + elapsed) / DT_SIM + TICK_TOL), acotado a [0, maxTicks]. TICK_TOL (segundos) absorbe la representación binaria de múltiplos exactos de DT_SIM: sin él, p. ej. 3·(1/120)/(1/120) puede dar 2.999… y floor caería a 2.",
        "Tope alcanzado con backlog restante ⇒ backlog descartado (carry = 0): un frame largo no genera catch-up en slow-motion en frames posteriores."
      ],
      "tab": "nave-sim"
    },
    {
      "id": "gen-layers",
      "title": "Capas pura/plataforma (A1)",
      "tag": "arquitectura",
      "status": "cerrado",
      "source": {
        "file": "src/physics/",
        "symbols": [
          "gravity.js",
          "sim.js",
          "state.js"
        ]
      },
      "related": [
        "gen-web-layers"
      ],
      "bullets": [
        "Física/simulación = módulos puros sin DOM/GPU; el render solo consume estado (solo lectura).",
        "Plataforma: frontend/{main,input,audio,hud}.js y render/gpu.js (WebGPU); render.js, uniforms.js, wgsl.js y shaders.js cuentan puros (sin DOM/GPU por parámetro/strings).",
        "Enforcedado por el check 6 de tests/integration/audit.test.mjs (DAG de imports: puros no importan plataforma); desde W1 se organiza en las capas src/physics/, src/render/ y src/frontend/ (ver gen-web-layers)."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "gen-web-layers",
      "title": "Arquitectura Web vigente: capas physics / render / frontend + WASM (W1–W4 · plan completado)",
      "tag": "arquitectura",
      "status": "vigente",
      "source": {
        "file": "tests/integration/audit.test.mjs",
        "lines": "125-175",
        "symbols": [
          "LAYERS",
          "PLATFORM",
          "DOM_TOKENS"
        ]
      },
      "related": [
        "gen-layers",
        "gen-w25-layers",
        "tst-suites",
        "gpu-module",
        "hooks-module"
      ],
      "bullets": [
        "src/ se divide en tres capas: src/physics/ (13 módulos puros: checks, config, gravity, integrator, kerr, observables, rng, ship, sim, spectrum, state, units, vec; byte-idénticos al baseline W0), src/render/ (6 archivos: camera, gpu, render, uniforms, wgsl + shaders.js con mirrors JS float64 de test) y src/frontend/ (10 archivos: audio, hooks, hud, input, keymap, main, panel, settings + wasm.js y wasm_bytes.js de W3).",
        "Frontera enforcedada por tests/integration/audit.test.mjs (check 6): physics/* solo importa physics/*; render/* importa render/* y physics/*; frontend/* puede importar las tres capas; allowlist de plataforma: render/gpu.js y frontend/{main,input,audio,hud}.js; lint de tokens DOM/WebGPU/WebGL fuera de la allowlist (wasm.js/wasm_bytes.js son puros: solo WebAssembly + base64).",
        "Bundle: tools/bundle.mjs usa entrada src/frontend/main.js y root src/ (default del repo); dist/blackhole.js registra 28 módulos con IDs por capa (13 physics + 5 render + 10 frontend, incluidos frontend/wasm.js y frontend/wasm_bytes.js; shaders.js no entra: solo mirrors de test), pineados por tests/integration/bundle.test.mjs.",
        "Plan maestro PLAN.md W0–W4 completado: W0 planificación/baseline; W1 reorganización modular (762f488); W2 Render WebGPU/WGSL (a07d78c); W2.5 capas independientes con tests por capa y contrato de edición (5d90536); W3 Frontend a WASM (d44beea: wasm/frontend Rust→wasm32, dist/frontend.wasm ~245 KB, payload offline embebido, shells JS delgados); W4 cierre documental y verificación final (32 suites + oráculo 12/212, gates 780×580 y 1920×1080, física 13/13 hash intacto). La plantilla Rust+WGPU quedó pospuesta en docs/plans/archive/2026-12-16-pre-web-refactor-*."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "gen-dt",
      "title": "Timestep fijo dt = 1/120 s (A2)",
      "tag": "arquitectura",
      "status": "cerrado",
      "source": {
        "file": "src/physics/config.js",
        "symbols": [
          "DT"
        ]
      },
      "bullets": [
        "El loop inyecta dt fijo; el shader es función pura del estado.",
        "El oráculo usa su propio dt (SHIP_DT = 1e-3) como unidad de tick independiente."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "gen-rng",
      "title": "PRNG con semilla inyectada (A3)",
      "tag": "arquitectura",
      "status": "cerrado",
      "source": {
        "file": "src/physics/rng.js",
        "symbols": [
          "rngNext",
          "streamState",
          "deriveSeed"
        ]
      },
      "bullets": [
        "mulberry32 puro con estado uint32 explícito; Math.random prohibido en lógica (lint de audit).",
        "deriveSeed(seed, purpose) para reinicios deterministas (T4.8)."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "gen-config",
      "title": "Magic numbers en config.js (A4) + display único (units.js)",
      "tag": "arquitectura",
      "status": "cerrado",
      "source": {
        "file": "src/physics/config.js",
        "lines": "43-47",
        "symbols": [
          "RENDER_STEPS",
          "RENDER_STEPS_CAP"
        ]
      },
      "bullets": [
        "config.js deriva RS/PHOTON_SPHERE/ISCO de M; M = 1 inamovible (contrato T6.3a/B6).",
        "units.js es la única fuente de conversión px/km/tiempo propio (contrato pineado, T6.3b/B7)."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "gen-pool",
      "title": "Sin allocations por frame (A5) + bundle (A8)",
      "tag": "arquitectura",
      "status": "cerrado",
      "source": {
        "file": "src/frontend/input.js",
        "symbols": [
          "buildFrame"
        ]
      },
      "bullets": [
        "input.js: Set persistentes drenados por buildFrame; DTO frozen chico por frame (T6.5).",
        "tools/bundle.mjs: bundler propio ES→IIFE; dist/blackhole.js es lo único que carga index.html."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "tst-oracle",
      "title": "Oráculo final (T6.6): 12 casos / 212 semillados",
      "tag": "oráculo",
      "status": "cerrado",
      "source": {
        "file": "tests/oracle.mjs",
        "symbols": [
          "canonicalize",
          "checkPayload",
          "checkConservation",
          "doubleReplay"
        ]
      },
      "bullets": [
        "Doble replay con la misma semilla → canonicalState idéntico (string + sha256); semillas distintas divergen.",
        "Invariantes universales: sin NaN/Infinity, captured XOR escaped, r ≥ 0, L/Ẽ a 1e-10 en vuelo inercial.",
        "Fronteras exactas: r = r_s, b = b_crit (minR anclado 3M), dominio r > 3M, ticks = 0, paquete vacío.",
        "Sabotaje bilateral en copia tmp-sabotage/ (borrada): no-determinismo y re-emisión de captura → exit 1."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "gen-w25-layers",
      "title": "W2.5/W3: capas independientes con tests por capa y contrato de edición paralela",
      "tag": "arquitectura",
      "status": "vigente",
      "source": {
        "file": "tests/run.mjs",
        "lines": "1-60",
        "symbols": [
          "testsDir",
          "layer",
          "collect",
          "files"
        ]
      },
      "related": [
        "gen-web-layers",
        "gen-layers",
        "tst-suites"
      ],
      "bullets": [
        "Tests separados por capa: tests/physics/ (16 suites), tests/render/ (5: camera, gpu, render, shaders, wgsl), tests/frontend/ (8: audio, hooks, hud, input, keymap, panel, settings y wasm de W3) y tests/integration/ (3: audit, bundle, main) = 32 suites. tests/run.mjs descubre tests/**/*.test.mjs recursivamente en orden alfabético y acepta filtro opcional `node tests/run.mjs [physics|render|frontend|integration]`.",
        "Scripts npm: `npm run test:physics|render|frontend|integration`; `npm test` corre todas y `./verify.sh` corre todas + oráculo 12/212 (contrato global). Exit ≠ 0 ante cualquier fallo; capa desconocida ⇒ exit 2.",
        "Contrato de edición independiente por capa: un agente de capa solo edita src/<capa>/** y tests/<capa>/** (physics/render/frontend). Los archivos compartidos son contrato de integración y solo se tocan al cambiar el contrato: PLAN.md, progress.md, AGENTS.md, docs/, package.json, verify.sh, tools/bundle.mjs, tools/cdp-probe.mjs, tests/run.mjs, tests/oracle.mjs, tests/harness.mjs, tests/fixtures/ y tests/integration/**.",
        "Dependencias unidireccionales: physics no importa render/frontend; render importa physics pero nunca frontend; frontend orquesta ambos. Las APIs entre capas son contrato estable; la frontera se enforcea en tests/integration/audit.test.mjs (allowlist de plataforma: render/gpu.js y frontend/{main,input,audio,hud}.js)."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "tst-suites",
      "title": "32 suites node:test + runner por capa (W2.5/W3)",
      "tag": "tests",
      "status": "vigente",
      "source": {
        "file": "tests/run.mjs",
        "lines": "1-60",
        "symbols": [
          "collect",
          "layer",
          "files"
        ]
      },
      "bullets": [
        "tests/run.mjs descubre tests/**/*.test.mjs recursivamente (filtro opcional physics|render|frontend|integration); exit ≠ 0 ante cualquier fallo; capa desconocida ⇒ exit 2. `./verify.sh` corre todas las suites + oráculo 12 casos / 212 semillados.",
        "Carpetas: tests/physics/ (16), tests/render/ (5), tests/frontend/ (8: audio, hooks, hud, input, keymap, panel, settings, wasm), tests/integration/ (3) = 32 suites; tests/harness.mjs, tests/oracle.mjs y tests/bench.mjs quedan en la raíz de tests/.",
        "tests/integration/audit.test.mjs: checks 1–6 (Math.random, marcadores, A8, console, dead-exports con KNOWN_DEAD=['NT_LUT_N'] por física intacta, DAG de imports por capa + allowlist de plataforma + cero dependencias).",
        "Incorporaciones: Hito 22 añadió tests/frontend/{keymap,settings,panel}.test.mjs y bloques T22.1/T22.1b/T22.4b/T22.5/T22.6b en tests/integration/main.test.mjs y tests/frontend/hud.test.mjs; W2 añadió tests/render/gpu.test.mjs (sustituye al retirado gl.test.mjs) y tests/render/wgsl.test.mjs, adaptó tests/render/shaders.test.mjs a mirrors JS float64 y pineó 26 módulos; W3 añadió tests/frontend/wasm.test.mjs (integridad/sincronía/delegación WASM, 31→32 suites) y el bundle quedó pineado en 28 módulos; oráculo sin cambios (12 casos/212 semillados)."
      ],
      "tab": "contrato-tests",
      "related": [
        "gen-web-layers",
        "gen-w25-layers",
        "tst-oracle",
        "tst-bench"
      ]
    },
    {
      "id": "tst-bench",
      "title": "Benchmark headless (T6.5)",
      "tag": "rendimiento",
      "status": "cerrado",
      "source": {
        "file": "tests/bench.mjs",
        "symbols": [
          "benchMain"
        ]
      },
      "bullets": [
        "npm run bench: stepSim 10k = 29.3 ms (341k ticks/s, budget 600 ms) + workload oráculo 10k ×2 determinista (budget 3000 ms)."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "tst-hito19-anchors",
      "title": "Anclas Hito 19: hotspots, retardo y Doppler (T19.1–T19.3)",
      "tag": "tests",
      "status": "vigente",
      "source": {
        "file": "tests/render/shaders.test.mjs",
        "lines": "1-96",
        "symbols": [
          "hotspotFieldJS",
          "dopplerMixJS",
          "planckBandJS",
          "hashStarJS"
        ]
      },
      "related": [
        "phys-hotspot-field",
        "phys-time-delay",
        "phys-doppler-broad",
        "phys-disk-multitemp",
        "tst-suites"
      ],
      "bullets": [
        "`tests/render/shaders.test.mjs` ancla los mirrors JS float64 (`hotspotFieldJS`, `dopplerMixJS`, `planckBandJS`, `hashStarJS`, `cloudDensityJS`, `nebulaJS`); los pins estructurales WGSL (presencia de `hotspotField`, `diskEmit`, `diskCloudRho`, `sPrev`/`tRet`/`hs`, DOPPLER y constantes inyectadas) viven en `tests/render/wgsl.test.mjs` (W2.4).",
        "Hotspots (T19.1): determinismo estricto y rango [0, AMP] en grilla 40×24 r×φ×t; fronteras (±1e-6, origen) exactas 0; co-rotación en centros esperados para t ∈ {0, 3, 10, 100} (campo ≥ amp_i y ≤ AMP); movimiento de centros entre t=0 y t=5. No se exige periodicidad estricta: la saturación tanh de T17.3 rompe la periodicidad a t grande por diseño.",
        "Retardo de tiempo de vuelo (T19.2): pins de fuente (`sPrev = 0.0`, acumulación `length(pos−pPrev)`, `tRet`, `hs` en `diskEmit`); monotonía del retardo con segmentos ≥ 0 incluyendo longitud 0 (frontera) y Σ segmentos = 0.54 exacto.",
        "Doppler (T19.3): pins `Tb = g·tempQ` y nodos inyectados; σ=0 `deepEqual` exacto a `planckBandJS` en T ∈ {200, 1000, 6500, 30000}; varianza σ² exacta; convexidad/simetría de nodos; continuidad σ→0; fronteras T=0 y T=1e-9 ⇒ piso exacto y finito; `DOPPLER_SIGMA > 0`.",
        "Ancla T16.3 actualizada (bloque 6): Gauss-3/Simpson/point incorporan la mezcla Doppler de 2 puntos en ln T con TOL 0.01 sin relajar (coeficientes float64 vs literales de 6 decimales, diferencia ~1e-7). Verify actual: 32 suites + oráculo 12 casos/212 semillados exit 0 (W3/W4)."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "tst-kerr-anchors",
      "title": "Anclas Kerr analíticas: a=0, monotonía y literatura (T20.1)",
      "tag": "tests",
      "status": "vigente",
      "source": {
        "file": "tests/physics/kerr.test.mjs",
        "lines": "1-133",
        "symbols": [
          "horizonR",
          "photonSphereRPro",
          "photonSphereRRetro",
          "iscoPro",
          "iscoRetro",
          "ergosphereR",
          "frameDragOmega"
        ]
      },
      "related": [
        "phys-kerr-module",
        "cfg-module",
        "tst-suites",
        "tst-kerr-geodesic"
      ],
      "bullets": [
        "`tests/physics/kerr.test.mjs`: anclas a*=0 exactas o con tolerancia fp declarada — r_h = 2M, ISCO pro/ret = 6M, ω = 0, ergosfera ecuatorial = 2M; r_ph pro/ret = 3M ± 1e-12 (fp de cos).",
        "Monotonía en spin sobre grilla densa de 201 puntos (ISCO pro↓/ret↑, r_ph pro↓/ret↑, r_h↓), invariantes de orden (r_h < r_ph_pro < ISCO_pro, r_ph_ret ≤ ISCO_ret, ISCO_pro ≤ ISCO_ret, ergosfera ≥ r_h) y finitud en todo punto.",
        "Límites a*→KERR_A_STAR_MAX (ISCO pro→M, ret→9M, r_ph pro→M, ret→4M, r_h→M); valores de literatura a*=0.5 (ISCO 4.233/7.554) y a*=0.9 (2.320/8.718) con tol 5e-3; ω > 0 y decreciente en r para a*>0.",
        "Fronteras de dominio: a* fuera de [0, KERR_A_STAR_MAX], M ≤ 0, cosθ fuera de [−1,1] o r ≤ 0 lanzan; fronteras válidas exactas (cosθ=±1 ⇒ ergosfera = r_h). Homogeneidad en M (radio ∝ M) y determinismo (===)."
      ],
      "tab": "contrato-tests"
    },
    {
      "id": "tst-kerr-geodesic",
      "title": "Geodésica Kerr: delegación a=0, invariante nulo y mirror WGSL/JS (T20.2 · T20.4a)",
      "tag": "tests",
      "status": "vigente",
      "source": {
        "file": "tests/physics/gravity_kerr.test.mjs",
        "lines": "1-262",
        "symbols": [
          "tracePhotonRayKerr",
          "photonStateKerr",
          "kerrRdd",
          "lamOfDy",
          "traceMirrorLam"
        ]
      },
      "related": [
        "phys-kerr-geodesic",
        "phys-kerr-d1",
        "plat-kerr-shader",
        "tst-kerr-anchors"
      ],
      "bullets": [
        "Bloques (1)–(7) de `tests/physics/gravity_kerr.test.mjs`: delegación a*=0 bit-idéntica a `tracePhotonRay` (steps/minR/captured/escaped iguales), determinismo, captura radial (λ=0) en pasos finitos, asimetría pro/ret con periastron = raíz de R̃ por bisección (<1e-6) e invariante nulo C = ṙ²−R̃/r⁴ < 1e-6 en 30k pasos.",
        "Fronteras y dominio: inicio dentro del horizonte, dirección puramente tangencial, entrada fuera del plano (D1), dt/maxSteps/escapeR inválidos y a* inválido lanzan; `photonStateKerr` valida Δ ≤ 0/entradas y ancla a*=0 (φ̇=λ/r², r̈=λ²/r³−3Mλ²/r⁴). Rama R̃(r0)<0 defensiva inalcanzable con dirección unitaria.",
        "Bloque (8) T20.4a (mirror JS de la rama Kerr del shader): con dt=0.002 minR y captura son === a `tracePhotonRayKerr` (misma derivada, orden FP y λ vía vLen); con dt adaptativo del shader |ΔminR| < 5e-3 (medido ≤0.0016); asimetría de captura discrete a*=0.999 (λ=+3 escapa, λ=−3 captura; a=0 ambos capturan) y periastron pro > ret."
      ],
      "tab": "contrato-tests"
    }
  ]
});
