// data-guide.js — portada, guía de lectura, diagramas SVG y ecuaciones LaTeX (KaTeX offline).
(function () {
  var site = window.DOC_SITE;
  if (!site) return;

  site.meta = site.meta || {};
  site.meta.brandHtml = 'BLACKHOLE <span>SIMULATOR</span>';
  site.meta.brandPlain = 'BlackHole Simulator';
  site.meta.subtitle = 'Simulador relativista en Rust nativo · wgpu · Kerr · GRMHD · Prerenderizado f64';
  site.meta.searchPlaceholder = 'Buscar en la guía, física, render, Rust o changelog…';
  site.meta.pills = [
    { label: 'Rust nativo', cls: 'pill-orange' },
    { label: 'wgpu 30 · WGSL', cls: 'pill-cyan' },
    { label: 'Kerr · GRMHD', cls: 'pill-purple' },
    { label: 'Prerender f64', cls: 'pill-green' },
    { label: 'Captura 4K / 8K', cls: 'pill-sky' },
    { label: 'GPL-3.0-or-later', cls: 'pill-dim' }
  ];
  site.meta.originalDocs = [
    'Cargo.toml', 'README.md', 'README.es.md', 'LICENSE', 'verify-rust.sh',
    'crates/bh-physics/src/lib.rs', 'crates/bh-render/src/pipeline.rs',
    'crates/bh-ref-cpu/src/exact_movie.rs', 'crates/bh-native/src/app.rs',
    'assets/shaders/scene.wgsl', 'assets/shaders/compose.wgsl'
  ];

  site.navGroups = [
    { id: 'guia', label: 'Guía e Instructivo' },
    { id: 'rust', label: 'Rust-First (vigente)' },
    { id: 'nucleo-fisicas', label: 'Núcleo Físico' },
    { id: 'interface', label: 'Interfaz' },
    { id: 'render-visuales', label: 'Render y Visuales' }
  ];

  site.overview = site.overview || {};
  site.overview.kicker = 'RUST NATIVO · WGPU · KERR · GRMHD · PRERENDERIZADO f64';
  site.overview.title = 'BlackHole Simulator';
  site.overview.desc = 'Simulador relativista navegable de agujeros negros de Schwarzschild y Kerr. Combina un pipeline en tiempo real sobre wgpu con un renderizador offline en CPU f64, volúmenes GRMHD y captura PNG de alta resolución.\n\nEsta documentación reúne el instructivo de uso, los fundamentos físicos, la arquitectura Rust, el pipeline de render y la bitácora completa de decisiones. Empieza por la Guía de uso y sigue los enlaces de cada tarjeta para profundizar.';
  site.overview.accent = '#fb923c';
  site.overview.icon = '🌌';
  site.overview.pills = [
    { label: '7 crates Rust', cls: 'pill-orange' },
    { label: '12/212 oráculo', cls: 'pill-green' },
    { label: '5 pasadas HDR', cls: 'pill-cyan' },
    { label: 'Exacto + Cinematográfico', cls: 'pill-purple' },
    { label: 'Capture Actual→8K', cls: 'pill-sky' },
    { label: 'Offline file://', cls: 'pill-dim' }
  ];
  site.overview.stats = [
    { value: '7 crates', label: 'workspace Rust', sub: 'bh-physics · bh-render · bh-frontend-core · bh-ref-cpu · bh-grmhd · bh-native · bh-web' },
    { value: '12 / 212', label: 'oráculo físico', sub: '12 casos y 212 semillas con |Δ| ≤ 1e-12 y doble replay SHA-256' },
    { value: '5 pasadas', label: 'pipeline HDR wgpu', sub: 'scene → FFX denoise → bloom Dual-Kawase → compose AgX/ACES + RCAS' },
    { value: 'f64', label: 'Prerenderizado CPU', sub: 'Exacto covariante Kerr RK45 y Cinematográfico 3D con retonemap en vivo' },
    { value: 'Actual→8K', label: 'captura PNG', sub: 'offscreen con render_scale 1.0, autonumeración _001 y paridad sRGB' },
    { value: 'GPL-3.0-or-later', label: 'licencia', sub: '© 2026 Favián M. Ramírez E. (SandmanF1) · sin garantía' }
  ];
  site.overview.catalog = [
    {
      viewId: 'sec-guia', title: 'Guía de uso y arquitectura', sub: 'Empieza aquí: diagramas, flujo, física y controles',
      desc: 'Mapa visual del simulador, flujo por fotograma, cómo compilar y ejecutar, modos de render, ecuaciones clave y atajos de teclado.', badge: 'inicio rápido', accent: '#fb923c'
    },
    {
      viewId: 'sec-rust-r14-r18', title: 'Rust · R14–R18.1-fix', sub: 'Cierre beta: catálogo estelar, Prerenderizado, Cinematográfico y captura PNG',
      desc: 'BHCAT001 y Vía Láctea J2000, jets Blandford–Znajek, modo Prerenderizado f64, disco Cinematográfico físico y captura multi-resolución con paridad sRGB.', badge: '7 tarjetas', accent: '#00f0ff'
    },
    {
      viewId: 'sec-rust-r9-r13', title: 'Rust · R9–R13', sub: 'AgX, Dual-Kawase, presets, 1080p, sincrotrón y harness WebGPU',
      desc: 'Ciclo de refinamiento visual y de rendimiento: tonemapping AgX, PSF multi-escala, catálogo de presets, optimización 1080p, sincrotrón térmico y puente WASM.', badge: 'v2.0-rust-refined', accent: '#00ff88'
    },
    {
      viewId: 'sec-rust-r0-r2', title: 'Rust · R0–R8', sub: 'Workspace, paridad física, wgpu HDR, GRMHD y app nativa',
      desc: 'Base Rust-First: 13 módulos de física portados con paridad 1e-12, pipeline wgpu de 5 pasadas, sonda headless, solver Fluid2D, GRMHD .bhvol y app winit+egui.', badge: 'núcleo Rust', accent: '#c06bff'
    },
    {
      viewId: 'sec-nucleo-fisicas', title: 'Núcleo físico · detalle', sub: 'Geodésicas, Kerr, disco NT, Doppler, Planck y simulación',
      desc: 'Referencia matemática detallada de los modelos físicos, derivaciones, anillos de fotones, transporte radiativo y contratos de determinismo.', badge: 'física', accent: '#38bdf8'
    },
    {
      viewId: 'sec-render-visuales', title: 'Render y visuales', sub: 'Shaders WGSL, HDR, PSF, cámara y gates visuales',
      desc: 'Pipeline de render, composición AgX/ACES, bloom, RCAS, shaders de escena y captura, más las métricas de paridad verificadas.', badge: 'render', accent: '#f472b6'
    }
  ];
  site.overview.callouts = [
    {
      kind: 'gold',
      title: 'Estado del proyecto',
      html: 'Rama <code>main</code> en <code>SandmanF1/BlackHole-Simulator</code>: ciclo <code>R0</code>–<code>R18.1-fix</code> cerrado, <code>./verify-rust.sh</code> verde, documentación 100 % offline y licencia <code>GPL-3.0-or-later</code>.'
    },
    {
      kind: 'warn',
      title: 'Cómo leer esta documentación',
      html: 'Las tarjetas de la <strong>Guía</strong> explican qué hace el programa y cómo usarlo; el bloque <strong>Rust-First</strong> documenta la implementación vigente; <strong>Núcleo Físico</strong>, <strong>Interfaz</strong> y <strong>Render</strong> conservan el detalle histórico y matemático; el <strong>Changelog</strong> enlaza cada cambio con su tarjeta.'
    }
  ];
  site.overview.checklist = {
    title: 'Ruta de lectura recomendada',
    items: [
      'Abre la <strong>Guía de uso y arquitectura</strong> para el mapa visual y los controles básicos.',
      'Revisa <strong>Rust · R14–R18.1-fix</strong> para las funciones actuales: catálogo estelar, Prerenderizado, Cinematográfico y captura PNG.',
      'Consulta las secciones de <strong>Física</strong>, <strong>Render</strong> e <strong>Interfaz</strong> cuando necesites el detalle matemático o de implementación.',
      'Usa el <strong>Changelog Detallado</strong> para rastrear decisiones, commits y mediciones de rendimiento.'
    ]
  };
  site.overview.tables = [
    {
      title: 'Modos disponibles de un vistazo',
      headers: ['Modo', 'Backend', 'Precisión', 'Uso principal'],
      rows: [
        ['Analítico', 'wgpu · shader', 'f32', 'Disco Kerr en tiempo real y ajuste de parámetros'],
        ['GRMHD', 'wgpu · volúmenes 3D/4D', 'f32', 'Snapshots .bhvol con Planck o sincrotrón térmico'],
        ['Fluido 2D', 'wgpu · compute shader', 'f32', 'Solver hidrodinámico MUSCL+MC HLLE 256×256'],
        ['Prerenderizado · Exacto', 'CPU f64 · rayon', 'f64', 'Geodésicas covariantes y capturas de referencia'],
        ['Prerenderizado · Cinematográfico', 'CPU f64 · rayon', 'f64', 'Volumen 3D con capas, dispersión y bloom HDR']
      ]
    }
  ];

  var archSvg = '<svg class="guide-svg" viewBox="0 0 860 250" role="img" aria-label="Arquitectura de crates y flujo de datos">' +
    '<defs><marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#60a5fa"/></marker>' +
    '<linearGradient id="g1" x1="0" x2="1"><stop offset="0" stop-color="#fb923c" stop-opacity=".22"/><stop offset="1" stop-color="#fb923c" stop-opacity=".06"/></linearGradient>' +
    '<linearGradient id="g2" x1="0" x2="1"><stop offset="0" stop-color="#00f0ff" stop-opacity=".18"/><stop offset="1" stop-color="#00f0ff" stop-opacity=".05"/></linearGradient>' +
    '<linearGradient id="g3" x1="0" x2="1"><stop offset="0" stop-color="#c06bff" stop-opacity=".18"/><stop offset="1" stop-color="#c06bff" stop-opacity=".05"/></linearGradient></defs>' +
    '<rect x="8" y="16" width="180" height="62" rx="10" fill="url(#g1)" stroke="#fb923c"/><text x="98" y="41" text-anchor="middle" class="svg-title">Entrada / UI</text><text x="98" y="60" text-anchor="middle" class="svg-sub">winit · egui · InputState</text>' +
    '<rect x="228" y="16" width="190" height="62" rx="10" fill="url(#g1)" stroke="#fb923c"/><text x="323" y="41" text-anchor="middle" class="svg-title">bh-frontend-core</text><text x="323" y="60" text-anchor="middle" class="svg-sub">settings · keymap · cámara</text>' +
    '<rect x="458" y="16" width="190" height="62" rx="10" fill="url(#g3)" stroke="#c06bff"/><text x="553" y="41" text-anchor="middle" class="svg-title">bh-physics</text><text x="553" y="60" text-anchor="middle" class="svg-sub">Kerr · NT · Planck · RK45</text>' +
    '<rect x="688" y="16" width="156" height="62" rx="10" fill="url(#g2)" stroke="#00f0ff"/><text x="766" y="41" text-anchor="middle" class="svg-title">bh-render</text><text x="766" y="60" text-anchor="middle" class="svg-sub">wgpu · 5 pasadas</text>' +
    '<rect x="228" y="132" width="190" height="62" rx="10" fill="url(#g3)" stroke="#c06bff"/><text x="323" y="157" text-anchor="middle" class="svg-title">bh-grmhd</text><text x="323" y="176" text-anchor="middle" class="svg-sub">.bhvol 3D/4D</text>' +
    '<rect x="458" y="132" width="190" height="62" rx="10" fill="url(#g2)" stroke="#00f0ff"/><text x="553" y="157" text-anchor="middle" class="svg-title">bh-ref-cpu</text><text x="553" y="176" text-anchor="middle" class="svg-sub">Exacto / Cinematográfico f64</text>' +
    '<rect x="688" y="132" width="156" height="62" rx="10" fill="#0b1122" stroke="#64748b"/><text x="766" y="157" text-anchor="middle" class="svg-title">Salida</text><text x="766" y="176" text-anchor="middle" class="svg-sub">Swapchain · PNG · CSV</text>' +
    '<path d="M188 47 H224" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr)"/><path d="M418 47 H454" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr)"/>' +
    '<path d="M648 47 H684" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr)"/><path d="M418 163 H454" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr)"/>' +
    '<path d="M648 163 H684" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr)"/>' +
    '<path d="M98 82 V163 H224" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="5 5" marker-end="url(#arr)"/>' +
    '<path d="M323 82 V128" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr)"/>' +
    '<text x="430" y="222" text-anchor="middle" class="svg-note">Crates núcleo wasm32-safe · std::fs y winit solo en bh-native · una sola versión de wgpu 30.0.2</text></svg>';

  var frameSvg = '<svg class="guide-svg" viewBox="0 0 860 150" role="img" aria-label="Flujo por fotograma">' +
    '<defs><marker id="arr2" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#00ff88"/></marker></defs>' +
    '<g font-family="Inter, sans-serif">' +
    '<rect x="6" y="34" width="118" height="58" rx="10" fill="#0b1122" stroke="#00ff88"/><circle cx="26" cy="54" r="10" fill="#00ff88"/><text x="26" y="58" text-anchor="middle" fill="#05070d" font-size="11" font-weight="800">1</text><text x="65" y="57" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Simulación</text><text x="65" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">física / solver</text>' +
    '<rect x="148" y="34" width="118" height="58" rx="10" fill="#0b1122" stroke="#00ff88"/><circle cx="168" cy="54" r="10" fill="#00ff88"/><text x="168" y="58" text-anchor="middle" fill="#05070d" font-size="11" font-weight="800">2</text><text x="207" y="57" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Uniforms</text><text x="207" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">cámara · tiempo</text>' +
    '<rect x="290" y="34" width="118" height="58" rx="10" fill="#0b1122" stroke="#00ff88"/><circle cx="310" cy="54" r="10" fill="#00ff88"/><text x="310" y="58" text-anchor="middle" fill="#05070d" font-size="11" font-weight="800">3</text><text x="349" y="57" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Escena HDR</text><text x="349" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">rgba16float</text>' +
    '<rect x="432" y="34" width="118" height="58" rx="10" fill="#0b1122" stroke="#00ff88"/><circle cx="452" cy="54" r="10" fill="#00ff88"/><text x="452" y="58" text-anchor="middle" fill="#05070d" font-size="11" font-weight="800">4</text><text x="491" y="57" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">FFX + Bloom</text><text x="491" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">denoise · Kawase</text>' +
    '<rect x="574" y="34" width="118" height="58" rx="10" fill="#0b1122" stroke="#00ff88"/><circle cx="594" cy="54" r="10" fill="#00ff88"/><text x="594" y="58" text-anchor="middle" fill="#05070d" font-size="11" font-weight="800">5</text><text x="633" y="57" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Compose</text><text x="633" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">AgX/ACES · RCAS</text>' +
    '<rect x="716" y="34" width="138" height="58" rx="10" fill="#0b1122" stroke="#60a5fa"/><circle cx="736" cy="54" r="10" fill="#60a5fa"/><text x="736" y="58" text-anchor="middle" fill="#05070d" font-size="11" font-weight="800">6</text><text x="799" y="57" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Present / PNG</text><text x="799" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">*Srgb · readback</text>' +
    '<path d="M126 63 H144" stroke="#00ff88" stroke-width="2" marker-end="url(#arr2)"/><path d="M268 63 H286" stroke="#00ff88" stroke-width="2" marker-end="url(#arr2)"/><path d="M410 63 H428" stroke="#00ff88" stroke-width="2" marker-end="url(#arr2)"/><path d="M552 63 H570" stroke="#00ff88" stroke-width="2" marker-end="url(#arr2)"/><path d="M694 63 H712" stroke="#00ff88" stroke-width="2" marker-end="url(#arr2)"/>' +
    '<text x="430" y="122" text-anchor="middle" fill="#94a3b8" font-size="11">El mismo pipeline compose alimenta el viewport y la captura offscreen: no hay dos caminos de color distintos.</text>' +
    '</g></svg>';

  var captureSvg = '<svg class="guide-svg" viewBox="0 0 860 160" role="img" aria-label="Pipeline de captura PNG">' +
    '<defs><marker id="arr3" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#60a5fa"/></marker></defs>' +
    '<g font-family="Inter, sans-serif">' +
    '<rect x="8" y="32" width="140" height="66" rx="10" fill="#0b1122" stroke="#fb923c"/><text x="78" y="56" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">CaptureResolution</text><text x="78" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">Actual / 1080p / 4K / 8K</text>' +
    '<rect x="184" y="32" width="150" height="66" rx="10" fill="#0b1122" stroke="#fb923c"/><text x="259" y="56" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Offscreen targets</text><text x="259" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">render_scale = 1.0 · FFX reset</text>' +
    '<rect x="370" y="32" width="150" height="66" rx="10" fill="#0b1122" stroke="#00f0ff"/><text x="445" y="56" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Compose</text><text x="445" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">mismo formato que swapchain</text>' +
    '<rect x="556" y="32" width="140" height="66" rx="10" fill="#0b1122" stroke="#c06bff"/><text x="626" y="56" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">Readback RGBA8</text><text x="626" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">*Srgb hardware / IEC 61966</text>' +
    '<rect x="732" y="32" width="120" height="66" rx="10" fill="#0b1122" stroke="#00ff88"/><text x="792" y="56" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">PNG</text><text x="792" y="74" text-anchor="middle" fill="#94a3b8" font-size="10">blackhole-shot_001.png</text>' +
    '<path d="M150 65 H180" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr3)"/><path d="M336 65 H366" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr3)"/><path d="M522 65 H552" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr3)"/><path d="M698 65 H728" stroke="#60a5fa" stroke-width="2" marker-end="url(#arr3)"/>' +
    '<text x="430" y="132" text-anchor="middle" fill="#94a3b8" font-size="11">Al terminar se restauran los targets interactivos y se reinicia el historial temporal FFX; la simulación nunca se reinicia.</text></g></svg>';

  var sec = {
    id: 'sec-guia',
    group: 'guia',
    navLabel: 'Guía de uso y arquitectura',
    icon: '🧭',
    accent: '#fb923c',
    kicker: 'INSTRUCTIVO · MAPA VISUAL · CONCEPTOS CLAVE · ATAJOS',
    title: 'Guía de uso y arquitectura',
    desc: 'Esta sección es el punto de entrada para usar, entender y extender BlackHole Simulator. Resume la arquitectura, el flujo por fotograma, las ecuaciones físicas esenciales y el sistema de captura; cada tarjeta enlaza con el detalle completo.',
    pills: [
      { label: 'Rust + wgpu', cls: 'pill-orange' },
      { label: 'Física Kerr', cls: 'pill-purple' },
      { label: 'Modo offline f64', cls: 'pill-green' },
      { label: 'Captura Actual→8K', cls: 'pill-sky' }
    ],
    callouts: [
      { kind: 'gold', title: 'Empieza por aquí', html: 'Si es tu primera vez, sigue el orden: <strong>Arquitectura</strong> → <strong>Compilación</strong> → <strong>Modos de render</strong> → <strong>Controles</strong>. Para física y shaders, usa las secciones temáticas del menú lateral.' }
    ],
    infoCards: [
      {
        title: '🏗️ Arquitectura en 30 segundos',
        html: '<p>El proyecto separa física, interfaz, render y entrada de datos en crates independientes. Solo <code>bh-native</code> toca el sistema operativo y la ventana; los crates núcleo permanecen <code>wasm32</code>-safe.</p>' + archSvg
      },
      {
        title: '🎞️ Flujo de un fotograma',
        html: '<p>Cada frame interactivo ejecuta cinco pasadas HDR completas antes de componer la imagen final. La captura PNG reutiliza exactamente el mismo camino y parámetros de post-proceso.</p>' + frameSvg
      },
      {
        title: '📸 Pipeline de captura PNG',
        html: '<p>La captura se renderiza offscreen a la resolución elegida, sin reiniciar el estado de simulación ni perder texturas GRMHD o Fluid2D.</p>' + captureSvg
      },
      {
        title: '🧮 Unidades y convenciones',
        html: '<p>La física trabaja en unidades geométricas <span data-tex="G=c=1"></span> con masa <span data-tex="M"></span> parametrizada. El radio de Schwarzschild es <span data-tex="r_s=2M"></span> y la interfaz muestra conversiones CODATA y presets de masa.</p><ul class="mech-list"><li><strong>Masa:</strong> <span data-tex="M"></span> por defecto <code>1</code> en shaders; en presentación se usan masas solares y km.</li><li><strong>Espín:</strong> <span data-tex="a_* = J/M^2 \\in [0, 0.998]"></span>.</li><li><strong>Tiempo:</strong> tiempos geométricos en <span data-tex="M"></span> y conversión a segundos/minutos según la masa.</li><li><strong>Rendering:</strong> HDR en <code>Rgba16Float</code>; salida final en soporte <code>*Srgb</code> o conversión IEC 61966-2-1.</li></ul>'
      }
    ],
    itemsHeading: '📘 Instructivo y referencia rápida',
    items: [
      {
        id: 'guia-compilar', title: 'Compilar, ejecutar y verificar', tag: 'inicio rápido', status: 'verified', tab: 'inicio',
        source: { file: 'Cargo.toml + verify-rust.sh', symbols: ['cargo run --release -p bh-native', 'verify-rust.sh'] },
        bullets: [
          '<strong>Requisitos:</strong> toolchain Rust estable (edición 2021) y GPU con Vulkan, Metal o DirectX 12 para <code>wgpu</code>.',
          '<strong>Ejecutar:</strong> <code>cargo run --release -p bh-native</code>; el wrapper <code>./tools/cargo.sh</code> mantiene los artefactos fuera del repositorio.',
          '<strong>Verificar:</strong> <code>./verify-rust.sh</code> ejecuta <code>check</code>, <code>test</code>, <code>clippy -D warnings</code>, compilación <code>wasm32</code> y unicidad de <code>wgpu</code>.'
        ],
        code: { lang: 'bash', snippet: 'git clone https://github.com/SandmanF1/BlackHole-Simulator.git\ncd BlackHole-Simulator\ncargo run --release -p bh-native\n./verify-rust.sh' }
      },
      {
        id: 'guia-modos', title: 'Modos de render y estilos de gas', tag: 'instructivo', status: 'verified', tab: 'inicio',
        bullets: ['Elige el modo en el panel <strong>Simulación</strong>; cada modo conserva su propio modelo de datos y puede combinarse con los estilos de gas.'],
        table: {
          title: 'Comparativa de modos',
          headers: ['Modo', 'Motor', 'Cuándo usarlo', 'Controles propios'],
          rows: [
            ['Analítico', 'GPU · shader', 'Explorar el disco Kerr y ajustar parámetros en vivo', 'Estilo, opacidad, brillo, cámara'],
            ['GRMHD', 'GPU · 3D/4D', 'Ver volúmenes .bhvol o presets SANE/MAD', 'Emisión Planck / sincrotrón, bucle, timeline'],
            ['Fluido 2D', 'GPU compute', 'Hidrodinámica compresible 256×256 en tiempo real', 'Viscosidad, mdot, inyección, preevolución'],
            ['Prerenderizado · Exacto', 'CPU f64', 'Máxima precisión geodésica y stills de referencia', 'SPP, RK45, radiación de retorno'],
            ['Prerenderizado · Cinematográfico', 'CPU f64', 'Volumen 3D con nubes, dispersión y bloom', 'Rebotes, H/R, opacidad, albedo, anisotropía']
          ]
        }
      },
      {
        id: 'guia-fisica', title: 'Física esencial en ecuaciones', tag: 'LaTeX · Kerr', status: 'verified', tab: 'fisica',
        source: { file: 'crates/bh-physics + crates/bh-render + assets/shaders/scene.wgsl', symbols: ['Kerr', 'Novikov–Thorne', 'g⁴', 'Planck'] },
        bullets: ['Las fórmulas se renderizan offline con KaTeX local. Cada tarjeta de física del menú lateral amplía derivaciones, fronteras y tests de regresión.'],
        formula: [
          { label: 'Horizonte y ergosfera', latex: 'r_\\pm = M \\pm \\sqrt{M^2-a^2}, \\qquad a = a_* M' },
          { label: 'Disco Novikov–Thorne', latex: 'T(r) \\propto \\left[\\frac{M}{r^3}\\left(1-\\sqrt{\\frac{r_{\\rm in}}{r}}\\right)\\right]^{1/4}, \\qquad r_{\\rm in}=r_{\\rm ISCO}(a_*)' },
          { label: 'Corrimiento relativista', latex: 'g = \\frac{\\nu_{\\rm obs}}{\\nu_{\\rm em}} = \\frac{1}{u^t(1-\\Omega\\, b)}, \\qquad I_{\\rm obs}=g^4 I_{\\rm em}, \\quad T_{\\rm obs}=g\\,T_{\\rm em}' },
          { label: 'Sombra Schwarzschild', latex: 'b_{\\rm crit} = 3\\sqrt{3}\\,M \\approx 5.196\\,M' },
          { label: 'Transporte radiativo', latex: '\\frac{dI}{ds} = j - \\alpha I, \\qquad \\tau = \\int \\alpha\\,ds, \\qquad I_{\\rm out}=I_0 e^{-\\tau}+\\int j\\,e^{-\\tau}\\,ds' },
          { label: 'Métrica Kerr (ecuatorial)', latex: 'ds^2 = -\\left(1-\\frac{2Mr}{\\Sigma}\\right)dt^2 - \\frac{4Mar\\sin^2\\theta}{\\Sigma}\\,dt\\,d\\phi + \\frac{\\Sigma}{\\Delta}\\,dr^2 + \\Sigma\\,d\\theta^2 + \\left(r^2+a^2+\\frac{2Ma^2r\\sin^2\\theta}{\\Sigma}\\right)\\sin^2\\theta\\,d\\phi^2' }
        ]
      },
      {
        id: 'guia-captura', title: 'Captura y exportación PNG', tag: 'instructivo', status: 'verified', tab: 'captura',
        source: { file: 'crates/bh-frontend-core/src/settings.rs + crates/bh-render/src/pipeline.rs + crates/bh-native/src/app.rs', symbols: ['CaptureResolution', 'capture_frame_rgba8', 'next_available_path'] },
        bullets: [
          'En el panel <strong>Simulación</strong>, elige <code>Captura: Actual / 1080p / 1440p / 4K / 8K</code> y pulsa <strong>Captura PNG</strong> en modos GPU o <strong>Exportar PNG</strong> en Prerenderizado.',
          'La captura renderiza a resolución nativa real (<code>render_scale = 1.0</code>) en un target temporal y luego restaura el estado interactivo; no se pierde el solver 2D, el volumen GRMHD ni el catálogo estelar.',
          'Los archivos se guardan con autonumeración correlativa: <code>blackhole-shot_001.png</code>, <code>_002</code>, … sin sobrescribir los anteriores. En Prerenderizado, si la resolución difiere del frame actual, se lanza un trabajo asíncrono de 1 frame con progreso y cancelación.'
        ],
        formula: [
          { label: 'Codificación lineal → sRGB', latex: 'C_{\\rm sRGB}(u)= \\begin{cases} 12.92\\,u, & u\\le 0.0031308 \\\\ 1.055\\,u^{1/2.4}-0.055, & u>0.0031308 \\end{cases}' },
          { label: 'Regla de color', latex: '\\text{target }*\\mathrm{Srgb}:\\ \\text{GPU codifica};\\qquad \\text{target lineal}:\\ \\text{decodificación IEC 61966-2-1 al exportar}' }
        ]
      },
      {
        id: 'guia-controles', title: 'Controles y atajos de teclado', tag: 'instructivo', status: 'verified', tab: 'controles',
        bullets: [
          '<strong>Ratón:</strong> arrastrar izquierdo orbita la cámara o avanza fotogramas prerenderizados; clic derecho coloca una sonda de parámetros.',
          '<strong>Vuelo:</strong> en modo nave usa <code>W/S/A/D</code> para propulsión, <code>Espacio/X</code> para vertical y <code>Shift</code> como freno.',
          '<strong>Interfaz:</strong> <code>F1</code> abre el panel de control, <code>F2</code> abre la ayuda y <code>P</code> pausa la simulación.'
        ],
        table: {
          title: 'Atajos principales',
          headers: ['Tecla / gesto', 'Acción'],
          rows: [
            ['Arrastrar ratón izquierdo', 'Orbitar cámara (o navegar frames en Prerenderizado)'],
            ['Clic derecho', 'Fijar sonda física local / exacta f64'],
            ['W / S / A / D', 'Propulsión adelante, atrás y lateral en modo nave'],
            ['Espacio / X', 'Propulsión vertical'],
            ['Shift', 'Freno de nave'],
            ['C', 'Alternar cámara libre / nave'],
            ['P', 'Pausa / reanudar'],
            ['R', 'Reiniciar órbita'],
            ['1–4', 'Presets orbitales'],
            ['L / G', 'Activar o desactivar lente gravitacional / gravedad'],
            ['O', 'Mostrar u ocultar overlays'],
            ['F1 / F2', 'Panel de control / ventana de ayuda y Acerca de']
          ]
        }
      }
    ]
  };

  if (Array.isArray(site.sections) && !site.sections.some(function (s) { return s.id === 'sec-guia'; })) {
    site.sections.unshift(sec);
  }
})();
