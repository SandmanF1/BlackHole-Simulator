// data-core.js — núcleo del sitio de documentación de BlackHole/Alone (esquema v2).
// 100% offline: cargado vía <script src> sin fetch/CDN. Metadatos, navegación,
// overview y catálogo; los tres temas (secciones) se añaden desde
// data-nucleo-fisicas.js, data-interface.js y data-render-visuales.js con
// window.DOC_SITE.sections.push({...}).
window.DOC_SITE = {
  "meta": {
    "brandHtml": "BLACKHOLE <span>/ALONE</span>",
    "brandPlain": "BlackHole/Alone",
    "subtitle": "Simulación navegable de agujero negro (Schwarzschild · Kerr parametrizado)",
    "pills": [
      {
        "label": "100% offline (file://)"
      },
      {
        "label": "WebGL2 raymarching"
      },
      {
        "label": "G=c=1 · M=1"
      },
      {
        "label": "Kerr a* vía &spin=NNN"
      }
    ],
    "footer": "BlackHole/Alone · benchmark de agente local (OpenCode + Ollama) · CachyOS",
    "searchPlaceholder": "Buscar en Núcleo Físicas, Interface o Render y visuales...",
    "originalDocs": [
      "PLAN.md",
      "AGENTS.md",
      "bugs.md",
      "progress.md",
      "verify.sh"
    ]
  },
  "navGroups": [
    {
      "id": "nucleo-fisicas",
      "label": "Núcleo Físicas"
    },
    {
      "id": "interface",
      "label": "Interface"
    },
    {
      "id": "render-visuales",
      "label": "Render y visuales"
    }
  ],
  "overview": {
    "kicker": "AGUJERO NEGRO SCHWARZSCHILD · KERR PARAMETRIZADO",
    "title": "BlackHole/Alone",
    "desc": "Simulación de un agujero negro que se puede pilotar: geodésicas de fotones (captura/escape con b_crit), órbitas temporales de nave con preceso e ISCO en 6M, render WebGL2 por raymarching con cielo 100% lensado, disco Novikov-Thorne (g, Planck) y post-proceso HDR (bloom + ACES), HUD de física y panel de depuración. Un solo index.html + bundle IIFE, cero dependencias, determinismo verificado por oráculo. Capa Hito 15: disco volumétrico 3D con transferencia radiativa, estrellas espectrales M–B, unidades físicas de display (presets de masa) y laboratorio pedagógico (overlays geométricos, toggles lensado/GR, panel al puntero, export JSON). Hito 20: Kerr parametrizado con a* como parámetro (default a*=0 ⇒ Schwarzschild exacto bit-idéntico), geodésica nula ecuatorial exacta con arrastre de marcos, sombra asimétrica y hook &spin=NNN (límite D1: fuera del plano aproximado). Hito 22: panel de control offline con keybindings editables y persistencia, instrucciones ES y parámetros Schwarzschild/Kerr/masa/calidad en vivo, y fixes P0 de cámara libre (la nave sale de la ecuación) y reloj visual del disco (uTime independiente del estado de la nave).",
    "icon": "●",
    "accent": "#f59e0b",
    "pills": [
      {
        "label": "dt fijo 1/120 s"
      },
      {
        "label": "PRNG con semilla (A3)"
      },
      {
        "label": "bundle IIFE 25 módulos"
      },
      {
        "label": "capas physics / render / frontend"
      },
      {
        "label": "gates browser 780×580 + 1080p"
      }
    ],
    "stats": [
      {
        "value": "25",
        "label": "módulos src",
        "sub": "13 physics + 4 render + 8 frontend (W1, IDs por capa)"
      },
      {
        "value": "30+12",
        "label": "suites + casos oráculo",
        "sub": "212 casos semillados (T6.6) · doble replay + sha256"
      },
      {
        "value": "341k",
        "label": "ticks/s stepSim",
        "sub": "10 000 ticks en 29.3 ms (npm run bench, T6.5)"
      },
      {
        "value": "IIFE",
        "label": "dist/blackhole.js",
        "sub": "un solo <script>, cero fetch/CDN/módulos ES en runtime"
      }
    ],
    "catalog": [
      {
        "viewId": "sec-nucleo-fisicas",
        "title": "Núcleo Físicas",
        "sub": "src/physics/ puros + tests · física, Kerr, disco, simulación, arquitectura",
        "desc": "Métricas y geodésicas (Schwarzschild y Kerr parametrizado), núcleo analítico de Bardeen, nave relativista, disco de acreción NT/Page–Thorne con radiación espectral, nubes, hotspots y Doppler, simulación/estado/PRNG, soporte puro, arquitectura A1–A8, tests y oráculo. GRMHD (Hito 18) planificado en HOLD.",
        "badge": "data-nucleo-fisicas.js · 61 ítems",
        "accent": "#38bdf8"
      },
      {
        "viewId": "sec-interface",
        "title": "Interface",
        "sub": "src/frontend/ DOM · HUD, panel, keymap, settings, input, runtime",
        "desc": "HUD y panel de control offline (keybindings editables, instrucciones ES y parámetros Schwarzschild/Kerr en vivo), keymap/settings/panel puros, input con mapa activo, bootstrap/loop del runtime, sonda de hooks, audio, telemetría y export.",
        "badge": "data-interface.js · 23 ítems",
        "accent": "#4ade80"
      },
      {
        "viewId": "sec-render-visuales",
        "title": "Render y visuales",
        "sub": "src/render/ GPU · gl, render, shaders, cámara, postFX, gates",
        "desc": "Primitivas WebGL2 + framebuffers HDR, composición de escena, fuentes GLSL canónicas (lente, disco volumétrico, cielo lensado), shader Kerr ecuatorial, post-proceso (bloom/ACES/SSAA), cámara, estrellas espectrales, toggles y gates visuales; incluye la curiosidad SwiftShader/ANGLE de la LUT NT.",
        "badge": "data-render-visuales.js · 20 ítems",
        "accent": "#f472b6"
      }
    ],
    "callouts": [
      {
        "kind": "gold",
        "title": "Arquitectura vigente (W1 · refactor Web, 2026-12-16)",
        "html": "Plan activo <code>PLAN.md</code> (W0–W4): refactor Web antes de la migración Rust. W1 completado en <code>762f488</code>: <code>src/physics/</code> (13 módulos puros, byte-idénticos), <code>src/render/</code> (camera, gl, render, shaders) y <code>src/frontend/</code> (audio, hooks, hud, input, keymap, main, panel, settings). Bundle <code>dist/blackhole.js</code> con entrada <code>src/frontend/main.js</code>, root <code>src</code> e IDs por capa (25 módulos); frontera <code>physics↛render↛frontend</code> enforcedada por <code>tests/audit.test.mjs</code>. Siguiente fase: W2 (Render a WebGPU/WGSL)."
      },
      {
        "kind": "gold",
        "title": "Estado pre-refactor (archivo histórico)",
        "html": "Base verde en <code>6134a8a</code> (T21.1c-ii-a); T21.1c-ii-b quedó enterrada por el bug SwiftShader/ANGLE documentado en <em>Render y visuales</em>. Plantilla Rust+WGPU pospuesta e historial completo en <code>docs/plans/archive/2026-12-16-pre-web-refactor-{PLAN,progress,AGENTS}.md</code> y <code>docs/plans/archive/2026-12-16-pre-refactor-{PLAN,progress}.md</code>."
      }
    ]
  },
  "sections": []
};
