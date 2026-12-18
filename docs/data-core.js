// data-core.js — núcleo del sitio de documentación de BlackHole Simulator (esquema v2).
// 100% offline: cargado vía <script src> sin fetch/CDN. Metadatos, navegación,
// overview y catálogo; los tres temas (secciones) se añaden desde
// data-nucleo-fisicas.js, data-interface.js y data-render-visuales.js con
// window.DOC_SITE.sections.push({...}).
window.DOC_SITE = {
  "meta": {
    "brandHtml": "BLACKHOLE <span>SIMULATOR</span>",
    "brandPlain": "BlackHole Simulator",
    "subtitle": "Simulación navegable de agujero negro (Schwarzschild · Kerr parametrizado)",
    "pills": [
      {
        "label": "100% offline (file://)"
      },
      {
        "label": "WebGPU · WGSL raymarching"
      },
      {
        "label": "Frontend Rust→WASM (245 KB)"
      },
      {
        "label": "G=c=1 · M=1"
      },
      {
        "label": "Kerr a* vía &spin=NNN"
      },
      {
        "label": "GPL-3.0-or-later"
      }
    ],
    "footer": "© 2026 Favián M. Ramírez E. (SandmanF1) · GPL-3.0-or-later · CachyOS",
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
    "title": "BlackHole Simulator",
    "desc": "Simulación de un agujero negro que se puede pilotar: geodésicas de fotones (captura/escape con b_crit), órbitas temporales de nave con preceso e ISCO en 6M, render WebGPU/WGSL por raymarching con cielo 100% lensado, disco Novikov-Thorne (g, Planck) y post-proceso HDR (bloom + ACES), HUD de física y panel de depuración. Un solo index.html + bundle IIFE, cero dependencias, determinismo verificado por oráculo. Capa Hito 15: disco volumétrico 3D con transferencia radiativa, estrellas espectrales M–B, unidades físicas de display (presets de masa) y laboratorio pedagógico (overlays geométricos, toggles lensado/GR, panel al puntero, export JSON). Hito 20: Kerr parametrizado con a* como parámetro (default a*=0 ⇒ Schwarzschild exacto bit-idéntico), geodésica nula ecuatorial exacta con arrastre de marcos, sombra asimétrica y hook &spin=NNN (límite D1: fuera del plano aproximado). Hito 22: panel de control offline con keybindings editables y persistencia, instrucciones ES y parámetros Schwarzschild/Kerr/masa/calidad en vivo, y fixes P0 de cámara libre (la nave sale de la ecuación) y reloj visual del disco (uTime independiente del estado de la nave). Refactor Web (W0–W4 completado): tres capas independientes physics/render/frontend, render migrado a WebGPU/WGSL con paridad de métricas (W2, a07d78c), suites separadas por capa con contrato de edición independiente (W2.5, 5d90536) y frontend portado a WASM (W3, d44beea: núcleo Rust→wasm32, payload offline embebido y shells JS delgados); 28 módulos en bundle, 32 suites (16/5/8/3) + oráculo 12/212 y gates 780×580 y 1920×1080 verdes con física 13/13 hash intacto.",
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
        "label": "bundle IIFE 28 módulos"
      },
      {
        "label": "Frontend Rust→WASM · 245 KB offline"
      },
      {
        "label": "capas physics / render / frontend · tests por capa"
      },
      {
        "label": "gates browser 780×580 + 1080p"
      }
    ],
    "stats": [
      {
        "value": "28",
        "label": "módulos en bundle",
        "sub": "13 physics + 5 render + 10 frontend (W3: wasm.js + wasm_bytes.js) · shaders.js solo mirrors de test"
      },
      {
        "value": "32+12",
        "label": "suites + casos oráculo",
        "sub": "16 physics + 5 render + 8 frontend + 3 integration (W3) · 212 semillados"
      },
      {
        "value": "245k",
        "label": "dist/frontend.wasm",
        "sub": "Rust→wasm32 sin imports + payload base64 offline en src/frontend/wasm_bytes.js"
      },
      {
        "value": "341k",
        "label": "ticks/s stepSim",
        "sub": "10 000 ticks en 29.3 ms (npm run bench, T6.5)"
      },
      {
        "value": "IIFE",
        "label": "dist/blackhole.js",
        "sub": "un solo <script>, cero fetch/CDN/módulos ES en runtime; WASM embebido en base64"
      }
    ],
    "catalog": [
      {
        "viewId": "sec-nucleo-fisicas",
        "title": "Núcleo Físicas",
        "sub": "src/physics/ puros + tests · física, Kerr, disco, simulación, arquitectura",
        "desc": "Métricas y geodésicas (Schwarzschild y Kerr parametrizado), núcleo analítico de Bardeen, nave relativista, disco de acreción NT/Page–Thorne con radiación espectral, nubes, hotspots y Doppler, simulación/estado/PRNG, soporte puro, arquitectura A1–A8, tests y oráculo. GRMHD (Hito 18) planificado en HOLD.",
        "badge": "data-nucleo-fisicas.js · 62 ítems",
        "accent": "#38bdf8"
      },
      {
        "viewId": "sec-interface",
        "title": "Interface",
        "sub": "src/frontend/ DOM + WASM · HUD, panel, keymap, settings, input, runtime",
        "desc": "HUD y panel de control offline (keybindings editables, instrucciones ES y parámetros Schwarzschild/Kerr en vivo), núcleo Rust→WASM (wasm/frontend, dist/frontend.wasm, payload offline embebido) con shells JS delgados para hooks/keymap/settings/panel/input, input con mapa activo, bootstrap/loop del runtime, sonda de hooks, audio procedural, telemetría y export.",
        "badge": "data-interface.js · 28 ítems",
        "accent": "#4ade80"
      },
      {
        "viewId": "sec-render-visuales",
        "title": "Render y visuales",
        "sub": "src/render/ GPU · gpu, uniforms, wgsl, render, shaders (mirrors), cámara, postFX, gates",
        "desc": "Render WebGPU/WGSL: primitivas GPU (contexto/device, pipelines, bind groups, targets rgba16float, readback), layout WGSL de uniforms, shaders WGSL modulares (escena Schwarzschild/Kerr, disco volumétrico, cielo lensado, captura), post-proceso HDR (bright/blur/compose ACES/SSAA), cámara, mirrors JS float64, toggles y gates visuales vía CDP+SwiftShader; incluye la curiosidad histórica SwiftShader/ANGLE de la LUT NT.",
        "badge": "data-render-visuales.js · 25 ítems",
        "accent": "#f472b6"
      }
    ],
    "callouts": [
      {
        "kind": "gold",
        "title": "Arquitectura vigente (W3 + W4 · refactor Web completado, 2026-12-16)",
        "html": "Plan maestro <code>PLAN.md</code> (W0–W4) completado: tres capas independientes <code>src/physics/</code> (13 puros byte-idénticos), <code>src/render/</code> (WebGPU/WGSL) y <code>src/frontend/</code> (shells DOM/WebGPU/WebAudio + puente WASM). W1 completado en <code>762f488</code>. W2 completado en <code>a07d78c</code>: render migrado a WebGPU/WGSL (<code>gpu.js</code>, <code>uniforms.js</code>, <code>wgsl.js</code>; <code>main.js</code> async con 5 pasadas HDR y readback); retirados <code>gl.js</code> y GLSL de runtime; <code>shaders.js</code> conserva mirrors JS float64. W2.5 completado en <code>5d90536</code>: tests por capa y contrato de edición independiente. W3 completado en <code>d44beea</code>: núcleo frontend en Rust→wasm32 (<code>wasm/frontend/src/lib.rs</code>, ABI JSON <code>fw_alloc/fw_call</code>, despacho <code>hooks.parse</code>, <code>keymap.*</code>, <code>settings.*</code>, <code>panel.*</code>, <code>input.*</code>) compilado a <code>dist/frontend.wasm</code> (~245 KB, 0 imports) con payload offline embebido en <code>src/frontend/wasm_bytes.js</code>; <code>hooks.js</code>, <code>keymap.js</code>, <code>settings.js</code>, <code>panel.js</code> e <code>input.js</code> son shells que delegan en WASM. Bundle <code>dist/blackhole.js</code> con 28 módulos (13 physics + 5 render + 10 frontend); 32 suites (16/5/8/3) + oráculo 12/212. Frontera <code>physics↛render↛frontend</code> enforcedada por <code>tests/integration/audit.test.mjs</code>."
      },
      {
        "kind": "gold",
        "title": "Estado final verificado (W4 · 2026-12-16)",
        "html": "Verify final: <code>./verify.sh</code> con 32 suites (16 physics, 5 render, 8 frontend, 3 integration) + oráculo 12 casos / 212 semillados.<br>Física congelada: 13/13 archivos de <code>src/physics/</code> con hash intacto respecto al baseline W0. Gates browser WebGPU vía CDP+SwiftShader/Vulkan verdes a 780×580 y 1920×1080 con métricas baseline (sombra <code>0.0401/0.0347</code>, borde <code>[324,455]</code> ≈ analítico ±3 px, disco ≈<code>0.538/0.515</code>, spin ratio <code>3.58/3.54</code>, <code>data-shot</code> PNG real, 0 errores de consola). Build reproducible: <code>npm run build</code> = <code>build:wasm</code> (<code>tools/build-wasm.sh</code> + <code>tools/embed-wasm.mjs</code>) + <code>build:bundle</code> (<code>tools/bundle.mjs</code>, 28 módulos). Documentación HTML v2 offline validada con <code>node --check docs/*.js</code> y <code>window.DOC_VERIFY()</code> (0 IDs duplicados, 0 referencias rotas, 0 errores de consola sobre <code>file://</code>)."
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
