// data-core.js — núcleo del sitio de documentación de BlackHole/Alone (esquema v2).
// 100% offline: cargado vía <script src> sin fetch/CDN. Las secciones por dominio
// (física, plataforma) se añaden desde data-physics.js / data-platform.js con
// window.DOC_SITE.sections.push({...}).
window.DOC_SITE = {
  meta: {
    brandHtml: 'BLACKHOLE <span>/ALONE</span>',
    brandPlain: 'BlackHole/Alone',
    subtitle: 'Simulación navegable de agujero negro Schwarzschild',
    pills: [{ label: '100% offline (file://)' }, { label: 'WebGL2 raymarching' }, { label: 'G=c=1 · M=1' }],
    footer: 'BlackHole/Alone · benchmark de agente local (OpenCode + Ollama) · CachyOS',
    searchPlaceholder: 'Buscar en física, módulos o tests...',
    originalDocs: ['PLAN.md', 'AGENTS.md', 'bugs.md', 'progress.md', 'verify.sh'],
  },

  navGroups: [
    { id: 'general', label: 'General' },
    { id: 'physics', label: 'Núcleo físico' },
    { id: 'platform', label: 'Capa plataforma' },
    { id: 'testing', label: 'Tests & Oráculo' },
  ],

  overview: {
    kicker: 'AGUJERO NEGRO SCHWARZSCHILD NAVEGABLE',
    title: 'BlackHole/Alone',
    desc: 'Simulación de un agujero negro Schwarzschild que se puede pilotar: geodésicas de fotones (captura/escape con b_crit), órbitas temporales de nave con preceso e ISCO en 6M, render WebGL2 por raymarching con cielo 100% lensado, disco Novikov-Thorne (g, Planck) y post-proceso HDR (bloom + ACES), HUD de física y panel de depuración. Un solo index.html + bundle IIFE, cero dependencias, determinismo verificado por oráculo. Capa Hito 15: disco volumétrico 3D con transferencia radiativa, estrellas espectrales M–B, unidades físicas de display (presets de masa) y laboratorio pedagógico (overlays geométricos, toggles lensado/GR, panel al puntero, export JSON).',
    icon: '●',
    accent: '#f59e0b',
    pills: [
      { label: 'dt fijo 1/120 s' },
      { label: 'PRNG con semilla (A3)' },
      { label: 'bundle IIFE 20 módulos' },
      { label: 'gates browser 780×580 + 1080p' },
    ],
    stats: [
      { value: '20', label: 'módulos src', sub: '11 puros (física/sim) + 9 de plataforma (DOM/WebGL)' },
      { value: '24+12', label: 'suites + casos oráculo', sub: '212 casos semillados (T6.6) · doble replay + sha256' },
      { value: '341k', label: 'ticks/s stepSim', sub: '10 000 ticks en 29.3 ms (npm run bench, T6.5)' },
      { value: 'IIFE', label: 'dist/blackhole.js', sub: 'un solo <script>, cero fetch/CDN/módulos ES en runtime' },
    ],
    catalog: [
      {
        viewId: 'sec-physics',
        title: 'Núcleo físico',
        sub: 'src/ puros · gravity, ship, integrator, state, sim, rng',
        desc: 'Geodésicas nulas y temporales, integrador RK4, estado de la nave, tick canónico del simulador, PRNG determinista y emisión del disco (NT, factor g, Planck).',
        badge: 'data-physics.js (T8.1b–c · T14.9 · T15.7 · T16.4)',
        accent: '#38bdf8',
      },
      {
        viewId: 'sec-platform',
        title: 'Capa plataforma',
        sub: 'src/ DOM · main, input, hud',
        desc: 'Bootstrap del runtime, capa de input pura sin DOM y HUD actualizado solo desde telemetry(sim).',
        badge: 'data-platform.js (T8.1f · T15.7)',
        accent: '#4ade80',
      },
      {
        viewId: 'sec-render',
        title: 'GPU y GLSL',
        sub: 'src/ GPU · gl, render, shaders',
        desc: 'Primitivas WebGL2 + framebuffers HDR, composición de escena por frame y fuentes GLSL canónicas con sus mirrors JS de referencia.',
        badge: 'data-platform.js (T8.1g)',
        accent: '#f472b6',
      },
      {
        viewId: 'sec-runtime',
        title: 'Runtime',
        sub: 'src/ runtime · camera, audio, hooks',
        desc: 'Cámara dinámica pura (chase/rotación), audio WebAudio con guard completo y parseo puro de los 12 hooks del gate.',
        badge: 'data-platform.js (T8.1h)',
        accent: '#a78bfa',
      },
      {
        viewId: 'sec-general',
        title: 'Arquitectura',
        sub: 'reglas A1–A8 · PLAN.md',
        desc: 'Capas puras/plataforma, timestep fijo, RNG determinista, magic numbers en config.js, pooling, bundler propio.',
        badge: 'esta sección',
        accent: '#f59e0b',
      },
      {
        viewId: 'sec-testing',
        title: 'Tests & Oráculo',
        sub: 'tests/ · verify.sh · gates',
        desc: '24 suites, oráculo de 12 casos/212 semillas, sabotajes bilaterales, benchmarks y gate browser headless.',
        badge: 'esta sección',
        accent: '#a78bfa',
      },
      // La tarjeta de Capa plataforma (sec-platform) se añade en T8.1f con
      // data-platform.js, cuando su sección exista.
    ],
  },

  sections: [
    {
      id: 'sec-general',
      group: 'general',
      navLabel: 'Arquitectura',
      icon: '◈',
      accent: '#f59e0b',
      kicker: 'PLAN.md §0 · AGENTS.md',
      title: 'Arquitectura del proyecto',
      desc: 'Reglas no negociables y estructura de módulos.',
      items: [
        {
          id: 'gen-layers',
          title: 'Capas pura/plataforma (A1)',
          tag: 'arquitectura',
          status: 'cerrado',
          source: { file: 'src/', symbols: ['gravity.js', 'sim.js', 'state.js', 'main.js', 'render.js'] },
          bullets: [
            'Física/simulación = módulos puros sin DOM/WebGL; el render solo consume estado (solo lectura).',
            'Plataforma: main, input, audio, hud, gl; render.js cuenta puro (pipeline por parámetro, T3.6).',
            'Enforcedado por el check 6 de tests/audit.test.mjs (DAG de imports: puros no importan plataforma).',
          ],
        },
        {
          id: 'gen-dt',
          title: 'Timestep fijo dt = 1/120 s (A2)',
          tag: 'arquitectura',
          status: 'cerrado',
          source: { file: 'src/config.js', symbols: ['DT'] },
          bullets: [
            'El loop inyecta dt fijo; el shader es función pura del estado.',
            'El oráculo usa su propio dt (SHIP_DT = 1e-3) como unidad de tick independiente.',
          ],
        },
        {
          id: 'gen-rng',
          title: 'PRNG con semilla inyectada (A3)',
          tag: 'arquitectura',
          status: 'cerrado',
          source: { file: 'src/rng.js', symbols: ['rngNext', 'streamState', 'deriveSeed'] },
          bullets: [
            'mulberry32 puro con estado uint32 explícito; Math.random prohibido en lógica (lint de audit).',
            'deriveSeed(seed, purpose) para reinicios deterministas (T4.8).',
          ],
        },
        {
          id: 'gen-config',
          title: 'Magic numbers en config.js (A4) + display único (units.js)',
          tag: 'arquitectura',
          status: 'cerrado',
          source: { file: 'src/config.js', lines: '43-47', symbols: ['RENDER_STEPS', 'RENDER_STEPS_CAP'] },
          bullets: [
            'config.js deriva RS/PHOTON_SPHERE/ISCO de M; M = 1 inamovible (contrato T6.3a/B6).',
            'units.js es la única fuente de conversión px/km/tiempo propio (contrato pineado, T6.3b/B7).',
          ],
        },
        {
          id: 'gen-pool',
          title: 'Sin allocations por frame (A5) + bundle (A8)',
          tag: 'arquitectura',
          status: 'cerrado',
          source: { file: 'src/input.js', symbols: ['buildFrame'] },
          bullets: [
            'input.js: Set persistentes drenados por buildFrame; DTO frozen chico por frame (T6.5).',
            'tools/bundle.mjs: bundler propio ES→IIFE; dist/blackhole.js es lo único que carga index.html.',
          ],
        },
      ],
    },
    {
      id: 'sec-testing',
      group: 'testing',
      navLabel: 'Tests & Oráculo',
      icon: '⊚',
      accent: '#a78bfa',
      kicker: 'verify.sh · tests/oracle.mjs · tools/browser-check.sh',
      title: 'Tests y oráculo determinista',
      desc: 'Contratos de verificación: nunca se relajan sin aprobación explícita (anti reward-hacking).',
      items: [
        {
          id: 'tst-oracle',
          title: 'Oráculo final (T6.6): 12 casos / 212 semillados',
          tag: 'oráculo',
          status: 'cerrado',
          source: { file: 'tests/oracle.mjs', symbols: ['canonicalize', 'checkPayload', 'checkConservation', 'doubleReplay'] },
          bullets: [
            'Doble replay con la misma semilla → canonicalState idéntico (string + sha256); semillas distintas divergen.',
            'Invariantes universales: sin NaN/Infinity, captured XOR escaped, r ≥ 0, L/Ẽ a 1e-10 en vuelo inercial.',
            'Fronteras exactas: r = r_s, b = b_crit (minR anclado 3M), dominio r > 3M, ticks = 0, paquete vacío.',
            'Sabotaje bilateral en copia tmp-sabotage/ (borrada): no-determinismo y re-emisión de captura → exit 1.',
          ],
        },
        {
          id: 'tst-suites',
          title: '24 suites node:test + runner propio',
          tag: 'tests',
          status: 'cerrado',
          source: { file: 'tests/run.mjs' },
          bullets: [
            'tests/run.mjs descubre tests/*.test.mjs; exit ≠ 0 ante cualquier fallo.',
            'audit.test.mjs: checks 1–6 (Math.random, marcadores, A8, console, dead-exports, DAG de imports + cero deps).',
          ],
        },
        {
          id: 'tst-gates',
          title: 'Gates browser headless (T3.2/T6.5)',
          tag: 'gates',
          status: 'cerrado',
          source: { file: 'tools/browser-check.sh' },
          bullets: [
            'Brave/Chrome headless sobre file:// + ?probe=N; exit 0 solo sin errores de consola + data-ready + data-glsl-log vacío.',
            'Hito 17: 780×580 sombra frac=0.0401 (bit-idéntica), borde [324,455] ≈ analítico ±3 px, disco=0.5380, contraste=0.5765. 1080p: frac=0.0347, borde [819,1100], disco=0.5152, contraste=0.5765.',
            'Histórico: Hito 15/16 daba disco=0.5500 (780×580) y 0.5228 (1080p); la cobertura cambió con la opacidad de nube T17.2 (dentro de [0.30, 0.85]) y el gate añadió data-disk-contrast [0.40, 0.95] (T17.6, tst-disk-contrast).',
          ],
        },
        {
          id: 'tst-disk-contrast',
          title: 'Contraste de disco en el gate: p99−p50 de luminancia (T17.6)',
          tag: 'gates',
          status: 'vigente',
          source: { file: 'src/main.js', lines: '477-513', symbols: ['publishMask', 'hist', 'data-disk-contrast'] },
          formula: 'contrast = (p99 − p50) / 255      hist ∈ N^256 de luminancia max(R,G,B) de píxeles encendidos (m > 8)',
          related: ['plat-black-bg', 'phys-cloud-density', 'phys-disk-jitter', 'tst-gates'],
          bullets: [
            '`publishMask` (vista `&disk=1`): histograma entero de 256 bins sobre luminancia `max(R,G,B)` de píxeles encendidos (`m > 8`); percentiles p50 (acumulado > half) y p99 (`top = lit − max(1, floor(lit/100))`) por acumulación sin sort; publica `data-disk-contrast = (p99−p50)/255` con 4 decimales. Determinista (A3) y aditivo a `data-disk-frac`/`data-bg-max`/`data-shadow-*`.',
            'Gate (`tools/browser-check.sh`): `data-disk-contrast` obligatorio en el run disk, rango `[CONTRAST_MIN, 0.95]` con `CONTRAST_MIN` default 0.40 (override por env; baseline medido 0.5765 en 780×580 y 1080p). Ancla de nitidez: un disco difuminado pre-T17 cae bajo el piso; grumos/voids/filamentos lo suben.',
            'No relaja ni sustituye checks existentes: sombra bit-idéntica (frac=0.0401 780×580 / 0.0347 1080p), disco 0.5380/0.5152 en [0.30, 0.85], steps=1≈0. Solo añade el atributo y su validación.',
            'Línea base T17.2 previa: disco 0.5383/0.5153; T17.5/T17.6 gates verdes en 780×580 y 1080p (captura con nubes/filamentos reconocibles).',
          ],
        },
        {
          id: 'tst-bench',
          title: 'Benchmark headless (T6.5)',
          tag: 'rendimiento',
          status: 'cerrado',
          source: { file: 'tests/bench.mjs', symbols: ['benchMain'] },
          bullets: [
            'npm run bench: stepSim 10k = 29.3 ms (341k ticks/s, budget 600 ms) + workload oráculo 10k ×2 determinista (budget 3000 ms).',
          ],
        },
      ],
    },
  ],
};