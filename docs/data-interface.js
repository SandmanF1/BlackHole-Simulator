// data-interface.js — tema Interface (esquema v2, 100% offline).
// Contenido migrado 1:1 desde los data files previos (2026-12-16): HUD, panel, keymap,
// settings, input, main/runtime, sonda, audio, telemetría y export.
window.DOC_SITE.sections.push({
  "id": "sec-interface",
  "group": "interface",
  "navLabel": "Interface",
  "icon": "▣",
  "accent": "#4ade80",
  "kicker": "src/frontend/ DOM · HUD, panel, keymap, settings, input, main, telemetría",
  "title": "Interface",
  "desc": "HUD y panel de control offline (keybindings editables, instrucciones ES y parámetros Schwarzschild/Kerr en vivo), keymap/settings/panel puros, input con mapa activo, bootstrap/loop del runtime, sonda de hooks, audio procedural, telemetría y export.",
  "itemsHeading": "⚙️ Especificaciones, Reglas y Detalles — Interface",
  "tabs": [
    {
      "id": "hud-panel",
      "label": "HUD y panel"
    },
    {
      "id": "controles",
      "label": "Controles, input y keymap"
    },
    {
      "id": "runtime",
      "label": "Runtime, sonda y audio"
    },
    {
      "id": "telemetria",
      "label": "Telemetría y export"
    }
  ],
  "items": [
    {
      "id": "plat-hud-module",
      "title": "hud.js: HUD en pantalla (T4.4)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/hud.js",
        "lines": "1-985",
        "symbols": [
          "createHud",
          "dangerInfo",
          "createPanel"
        ]
      },
      "bullets": [
        "Capa de plataforma (DOM) — allowlist de tests/integration/audit.test.mjs. Construye la estructura DOM (panel de telemetría + overlay de pantallas) y la actualiza SOLO desde telemetry(sim): cero estado propio del HUD, cero física. Excepción acotada: el nombre del preset de órbita activo (label de update, T5.1b) — dato de UI, no físico.",
        "Tipografía monospace; layout fijo (panel arriba-izquierda, overlay centrado con tamaño acotado) ⇒ sin solapamiento desde 720p.",
        "Display físico: km y segundos vía units.js asumiendo M = 1 masa solar (default de units.js); r en r_s (r/RS) es adimensional y no depende de la masa. z_grav se clampea a HUD_Z_CLAMP (nunca Infinity en pantalla).",
        "Pantallas por fase: boot (título + prompt ENTER), flying (oculta), captured (título + estadísticas finales). El arranque con ENTER lo cablea main.js (flanco confirm de input.js); la reiniciación en captured es T4.8. Hint de boot actualizado (T11.1/T11.2b): «CLICK = capturar ratón · Esc = soltar» y flechas = cámara en modo libre.",
        "assertTelemetry: valida el DTO de telemetry(sim) — números finitos + fase conocida; la lista de claves finitas se DERIVA de FIELD_SPECS (B8/T6.3c), sin listas paralelas.",
        "FIELD_SPECS (B8/T6.3c): tabla ÚNICA campo→(clave DTO, formateador); deriva FIELDS (orden del panel) y FINITE_KEYS (validación). Añadir un campo exige editar solo esta tabla. `preset` no tiene DTO (viene del label de update); `phase` se valida con isKnownPhase, no con el chequeo finito. Formateo de cada campo monospace con alineación por padEnd (preset fuera — format null).",
        "Formateo de duraciones con unidad SI adaptativa: para M = 1 masa solar los tiempos de misión orbitan en ms/µs (1 M⊙ = GEO_S_PER_SOLAR_MASS s); en segundos fijos la lectura colapsa a 0.000. Base: units.js (fuente única).",
        "Panel de física (T5.5): radios de referencia desde config.js (horizonte RS, esfera de fotones PHOTON_SPHERE, ISCO) como guías en pantalla + el r actual contra cada uno y la región en la que se halla. Unidades: r en r_s (adimensional) y km vía units.js. Visible solo con physics=true; contenido desde el DTO + constantes de config.js (formatPhysics). Layout arriba-derecha (sin solapar el panel de telemetría ni el overlay centrado); oculto por defecto.",
        "Badge de zona pedagógico (T12.1/C3, Hito 12): `dangerInfo(t)` pura (nivel 0 fuera del ISCO / 1 entre fotones e ISCO / 2 dentro de la esfera de fotones, fronteras exactas r = RS/3M/6M, homogéneo con formatPhysics) + elemento `data-hud-danger` centrado-arriba con color por nivel (verde/ámbar/rojo) y nota física de una línea; visible solo en fase flying. Pedagogía: el usuario definió el proyecto como visualizador interactivo educativo (2026-12-14).",
        "Elemento real del DOM: style/children los aporta el navegador (son getter-only en Element — asignarlos lanza TypeError en strict mode).",
        "Marcador de nave (T12.2b/C2): `data-hud-ship` — silueta clip-path (flecha) posicionada en % desde la proyección pura de camera.js; rotate() por el ángulo de la velocidad proyectada; gradiente con brillo de motor (cola naranja) cuando thrust > 0; oculto si !front o fase ≠ flying. Validación fail-fast del DTO {u, v, angleRad, thrust ∈ [0,1], front}.",
        "Filas orbitales exactas (T12.3b, Hito 12): panel principal += `L` y `energy` (DTO 11 claves); panel de física += `Ẽ`+ligadura (tolerancia BIND_EPS=1e-12 para el marginal Ẽ=1), `v_esc` vs `v_loc` (guards r>RS y Ẽ²>f) y `L / L_circ(r)` (guard r>3M), todo desde observables.js exactos (phys-orbit-constants).",
        "Selector de masa (T15.3): `data-hud-mass` abajo-izquierda, click cicla `MASS_PRESETS` (pointerEvents auto sobre root none) + bloque de unidades físicas en el panel (masa en M☉ y distancia, r_s km, GM/c³, T disco, sombra ∅ µas, marcos coordenado/local/observado).",
        "Overlays SVG + leyenda (T15.6a): capa con círculos proyectados, barra de escala y leyenda de colores; `updateOverlays(data | null)` fail-fast (null oculta).",
        "Panel al puntero (T15.6c2): `updatePointerProbe({probe, u, v} | null)` con `formatPointerProbe` y volteo cerca de los bordes (etiqueta aprox. sin lensar).",
        "Ayuda de boot con O/L/G/E (T15.6c1/c3): O overlays, L cielo lensado/rectilíneo, G gravedad GR/newtoniana, E export; propulsores firmados WASD/Space/X.",
        "createHud(doc): crea el HUD y lo monta en document.body. Devuelve { root, update, updateOverlays, updatePointerProbe, setMassPresetById } (T22.6b: sincroniza el selector de masa del HUD con un preset por id; id desconocido ⇒ false, no muta). Update: SOLO desde el DTO de telemetry(sim) (fuente única). label (opcional, T5.1b): nombre del preset activo; null/undefined limpia el campo (—); fail-fast ante no string. physics (opcional, T5.5): booleano que conmuta el panel; undefined ⇒ false; fail-fast ante no booleano. ship (opcional, T12.2b): marcador proyectado o null; fail-fast ante forma inválida.",
        "Last message (T5.3c): estadísticas finales de la vida con el mismo formateo del panel (1+z clampeado vía clampedZ, tidal desde la tabla).",
        "Panel de control (T22.4b/T22.5/T22.6b): `createPanel(doc, map, hooks)` monta el overlay DOM offline (pestañas Controles/Instrucciones/Parámetros, editor de keybindings con captura de tecla, parámetros en vivo vía getSettings/onParam, botón discreto); contenido y modelo puros en panel.js — detalle en plat-panel-dom y plat-panel-module.",
        "W3: `hud.js` permanece como shell DOM/SVG (985 líneas) y consume los modelos puros de panel/keymap/settings vía shells WASM; no se migró a WASM."
      ],
      "tab": "hud-panel"
    },
    {
      "id": "plat-overlays",
      "title": "Overlays geométricos y barra de escala (T15.6a)",
      "tag": "HUD",
      "status": "vigente",
      "source": {
        "file": "src/frontend/hud.js",
        "lines": "157-203",
        "symbols": [
          "OVERLAY_CIRCLES",
          "projectCircle",
          "scaleBarData"
        ]
      },
      "bullets": [
        "`OVERLAY_CIRCLES`: r_s, esfera de fotones 3M, ISCO 6M/disco interior y disco exterior 24M — radios exactos tomados de config.js.",
        "`projectCircle` puro: círculo ecuatorial → polilíneas en [0, 1]², solo tramos `front`; la región visible es semiespacio ∩ círculo (a lo sumo un arco contiguo) y el cortado cubre la costura del muestreo.",
        "`scaleBarData`: cuerda `2 r_s` sobre x con etiqueta `2 r_s = 4 M`; null si algún extremo queda detrás de la cámara.",
        "Capa SVG (`createElementNS` con fallback a `createElement` para stubs; viewBox en px del backing store + CSS 100% ⇒ correcto a cualquier dpr) + leyenda de colores; `updateOverlays(data | null)` fail-fast; tecla O."
      ],
      "tab": "hud-panel"
    },
    {
      "id": "plat-panel-module",
      "title": "panel.js: contenido puro del panel y modelo de parámetros (T22.4a · T22.6a)",
      "tag": "capa pura",
      "status": "vigente",
      "source": {
        "file": "src/frontend/panel.js",
        "lines": "1-40",
        "symbols": [
          "PANEL_TABS",
          "PANEL_TAB_LABELS",
          "keyName",
          "buildControlsTable",
          "buildInstructions",
          "SPIN_PRESETS",
          "buildParamsPanel",
          "applyParam"
        ]
      },
      "related": [
        "plat-panel-dom",
        "plat-keymap-module",
        "plat-settings-module",
        "plat-panel-live",
        "wasm-shells"
      ],
      "bullets": [
        "W3: contenido y modelo puro del panel viven en el núcleo WASM (`panel.constants`, `panel.keyName`, `panel.controls`, `panel.instructions`, `panel.params`, `panel.applyParam`); este shell (40 líneas) solo construye CFG con `MASS_PRESETS` de `units.js` y `QUALITY_PRESETS`/`KERR_A_STAR_MAX` de `config.js`, y congela las respuestas.",
        "Módulo PURO (A1) del contenido del panel: `PANEL_TABS`/`PANEL_TAB_LABELS` (controles, instrucciones, parametros ES), `keyName(code)` determinista con tabla cerrada ES (letras/dígitos/F1–F12/especiales: Espacio, Mayús, Intro, flechas) + fallback por prefijo Key/Digit/Arrow/Numpad y fail-fast de code inválido.",
        "`buildControlsTable(map)`: una fila por `KEYMAP_ACTIONS` derivada del keymap activo (axis por axis+sign, brake por lista, edge por acción), nombres unidos por \" / \", sin binding ⇒ \"—\" (bound=false), categorías vuelo/cámara/ui derivadas del id, filas congeladas en orden de acciones; `buildInstructions()`: 4 secciones ES congeladas y cacheadas (misión, cámaras ship/free, toggles/comparaciones, unidades geométricas↔display).",
        "T22.6a — modelo puro de Parámetros: `SPIN_PRESETS` (0, 0.5, 0.9, 0.998 Thorne, `KERR_A_STAR_MAX` derivado de config), `buildParamsPanel(settings)` congelado/determinista (models + labels ES, spin `{presets, min: 0, max: 0.999, step: 0.001, value}`, masses canónicas de `units.js`, qualities de `config.js`, values y snapshot de lectura; fail-fast `validateSettings`).",
        "`applyParam(settings, id, value)` puro: devuelve settings NUEVO congelado validado (original intacto); `bhModel` sch fuerza spin=0; `spin` se clampea a [0, KERR_A_STAR_MAX] y redondea a 3 decimales (semántica `&spin=NNN`) y si >0 con modelo sch conmuta a kerr en el mismo paso; `massSun` finito >0; `quality ∈` ids de `QUALITY_PRESETS`; id/tipo/rango desconocidos ⇒ throw. Tests en `tests/frontend/panel.test.mjs` (5 bloques + 2 T22.6a: pestañas, keyName, tabla, instrucciones, descripción de parámetros, semántica/clamp/redondeo)."
      ],
      "tab": "hud-panel"
    },
    {
      "id": "plat-panel-dom",
      "title": "hud.js: createPanel — overlay DOM, editor de keybindings y parámetros en vivo (T22.4b · T22.5 · T22.6b)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/hud.js",
        "lines": "371-985",
        "symbols": [
          "createPanel",
          "setMassPresetById"
        ]
      },
      "related": [
        "plat-panel-module",
        "plat-hud-module",
        "plat-panel-live",
        "plat-keymap-module",
        "plat-settings-module"
      ],
      "bullets": [
        "T22.4b — shell DOM offline (capa plataforma; contenido/mismo puro de `panel.js`): `createPanel(doc, map = DEFAULT_KEYMAP, hooks = {})` valida doc y hooks (fail-fast). Root `#control-panel` (overlay fixed, tabindex −1, oculto por defecto, `data-panel` 0/1) + box centrado; cabecera con título y botón × (`data-panel-close`); barra de 3 pestañas `data-panel-tab` (aria-selected, click → showTab) y un panel `data-panel-pane` por pestaña (Controles/Instrucciones/Parámetros); botón discreto `data-panel-toggle` (\"Panel (F1)\", abajo-derecha) montado en body junto al root.",
        "Controles: fila `data-panel-row=<id>` por acción de `buildControlsTable(map)` (`label: keys`), línea de estado `data-panel-status` y botón `data-panel-reset` (\"Restablecer defaults\"). Instrucciones: secciones `data-panel-section` desde `buildInstructions()`.",
        "T22.5 — editor de keybindings en vivo: fila clicable ⇒ `startCapture(id)` marca la fila `data-capturing` y muestra «Presiona una tecla para «label»… (Esc cancela)»; `captureKey(code)` con Escape cancela; si no, `remapBinding`: éxito ⇒ refresh de filas + cancelCapture + `hooks.onRebind(next)`; conflicto/inválido ⇒ mensaje en la línea de estado y la captura sigue viva; reset ⇒ DEFAULT_KEYMAP + refresh + `hooks.onReset`; API += startCapture/cancelCapture/captureKey/isCapturing/getCurrentMap.",
        "T22.6b — Parámetros interactivos cuando el cableador aporta `getSettings` (hooks `getSettings`/`onParam`): snapshot `data-panel-params-snapshot`, modelos `data-panel-param=\"bhModel\"`/`data-panel-value`, slider a* `data-panel-spin` con min/max/step del contrato + 5 presets `data-panel-spin-preset`, 3 masas `data-panel-mass` (`units.js`), 3 calidades `data-panel-quality` (`config.js`); clicks emiten `onParam(id, valor)`; `refreshParams()` refleja snapshot, slider/valor y marcas `data-active` del settings vigente. Sin `getSettings` ⇒ snapshot estático de lectura (compat T22.4b/T22.5).",
        "`createHud += setMassPresetById(id)` (id desconocido ⇒ false, no muta) para sincronizar la masa del HUD; API del panel devuelve `{ root, toggleBtn, open, close, toggle, showTab, startCapture, cancelCapture, captureKey, refreshParams, isOpen, isCapturing, getActiveTab, getCurrentMap }` congelados. Tests en `tests/frontend/hud.test.mjs` (bloques T22.4b, T22.5, T22.6b).",
        "W3: `createPanel` sigue en `hud.js` como capa DOM; `buildControlsTable`, `buildInstructions`, `keyName`, `buildParamsPanel` y `applyParam` provienen de `panel.js` (WASM)."
      ],
      "tab": "hud-panel"
    },
    {
      "id": "plat-panel-live",
      "title": "main.js: cableado del panel, keybindings y parámetros en vivo + fix resize (T22.4b · T22.5 · T22.6b)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "276-310, 500-510, 782-859, 875-887, 924-943, 1009-1043",
        "symbols": [
          "settings",
          "stepsValue",
          "aaScale",
          "applySceneScale",
          "applyKeymap",
          "togglePanel",
          "onParam",
          "attachTargets"
        ]
      },
      "related": [
        "plat-panel-dom",
        "plat-settings-module",
        "plat-keymap-module",
        "plat-aa-quality",
        "plat-kerr-shader",
        "phys-kerr-d1",
        "hooks-module",
        "plat-main-loop",
        "render-module"
      ],
      "bullets": [
        "Cableado del panel (T22.4b/T22.5): `createPanel(document, input.map, { onRebind, onReset, getSettings, onParam })`; `data-panel` inicial \"0\"; `togglePanel()` conmuta el overlay, publica `data-panel`, libera pointer lock al abrir (`document.exitPointerLock` guardado), limpia `heldKeys`/`pendingEdges`/`mouseDX/Y` y `hudT = NaN`. Listener ÚNICO de keydown: en modo captura enruta la tecla a `panel.captureKey` ANTES que al input (Esc cancela); si el panel está abierto y Escape, `togglePanel` y return (sin keyPress); el flanco `panelToggle` (F1) lo consume el loop antes de los demás toggles; abierto, el guard del loop limpia el input residual, drena el acumulador (`last = now`), reencola rAF y retorna —sin ticks, cámara ni render (el canvas conserva el último frame bajo el overlay)—. Hook `&panel=1` abre el panel al arranque (`data-panel=\"1\"`).",
        "`applyKeymap(map)` (T22.5): swap atómico `input.map = map` (propiedad escribible del state de `createInput`; el mapa siempre viene validado por remapBinding/DEFAULT_KEYMAP), limpieza de input, `saveKeymap(window.localStorage, map)` best-effort y `hudT = NaN`; cableado como `onRebind` y `onReset`.",
        "Estado `settings = loadSettings(window.localStorage)` (T22.6b): prioridad de arranque hooks URL (`&spin` / `&steps` explícito / `&aa`) > persistencia > default; `stepsValue` y `aaScale` mutables (default = calidad del ajuste, `media` ⇒ 384 pasos y SSAA 1 gate-safe); `spinMode = hook &spin si existe, si no settings.spin`; `data-bh-model` publicado con el modelo EFECTIVO derivado de a* (a*=0 ⇒ schwarzschild, a*>0 ⇒ kerr).",
        "`onParam(id, value)`: `applyParam(settings, id, value)` (throw ⇒ no-op); actualiza settings, `spinMode`, `data-spin`, `data-bh-model`, `stepsValue`, `applySceneScale(calidad.aa)` (recrea los targets HDR y bind groups WebGPU vía `attachTargets`), sincroniza masa del HUD vía `hud.setMassPresetById` si `massSun` coincide con un preset, `saveSettings` best-effort y `panel.refreshParams()`. Una edición del panel manda sobre el hook URL inicial.",
        "Fix resize (bug preexistente, preservado en WebGPU): el handler de ventana redimensionaba el FBO de escena con `size.width/height` sin multiplicar por `aaScale` ⇒ perdía el SSAA al redimensionar (invisible al gate de ventana fija); ahora `attachTargets()` crea el target de escena a `canvas.width * aaScale` × `canvas.height * aaScale` (y bright/blur a resolución media). Tests en `tests/integration/main.test.mjs` (stub `localStorage` Map; `&panel=1` abre al arranque; preset a*=0.9 ⇒ data-spin 0.9 + data-bh-model kerr + persistencia JSON; modelo sch ⇒ spin 0; masa Sgr A* ⇒ HUD Sgr A*; calidad alta ⇒ target 2560×1440 con canvas 1280×720; run default limpio).",
        "Límites conocidos: la sincronización de masa es unidireccional panel ⇒ settings ⇒ HUD (el cycler del HUD sigue display-only; write-back pendiente); los overlays ISCO/esfera de fotones spin-aware quedan para T21.2; el shader Kerr es ecuatorial-exacto (fuera del plano aproximación D1) y el factor g de `diskEmit` sigue siendo Schwarzschild — ver phys-kerr-d1."
      ],
      "tab": "hud-panel"
    },
    {
      "id": "plat-input-module",
      "title": "input.js: capa de input pura (T4.1)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/input.js",
        "lines": "1-106",
        "symbols": [
          "createInput",
          "assertMap",
          "assertCode",
          "keyPress",
          "keyRelease",
          "mouseMove",
          "mousePress",
          "buildFrame",
          "toShipCommands"
        ]
      },
      "bullets": [
        "Capa PURA sin DOM: recibe eventos sintéticos (códigos de tecla, deltas de ratón) y produce comandos abstractos. El cableado real (listeners) lo hace main.js. Sin estado de juego: solo traduce teclas/ratón. Estilo fail-fast homólogo al resto de src/.",
        "Tablas de mapeo congeladas (contrato de controles, AGENTS.md): ejes de empuje {axis, sign}. Claves opuestas del mismo eje se cancelan (suma con signo + clamp [−1,1], clamp11): W+S → thrustForward = 0. Ejes firmados T15.8a: S/D = retro-empuje (−1), tecla X = thrustUp −1 (abajo). Desde T22.2a las tablas viven en `src/frontend/keymap.js` (fuente única pura, ver plat-keymap-module) y `input.js` porta el mapa activo en `input.map` (T22.3, ver plat-input-keymap).",
        "Flechas = cámara (T11.2a): CAM_KEY_BINDINGS congelada (ArrowUp/Down → camPitch −1/+1, ArrowLeft/Right → camYaw −1/+1, en el espacio de deltas del ratón: +yaw→+derecha, +pitch→abajo); flechas fuera de THRUST_KEYS — WASD/Space quedan como propulsores. buildFrame emite camYaw/camPitch clampeados [−1,1] (niveles de tecla sostenida).",
        "Brake: Shift izquierdo o derecho (nivel 1 mientras estén oprimidos).",
        "Teclas de flanco (disparan UNA vez por pulsación física; el flanco se consume en buildFrame): C = cámara, P = pausa, Enter = confirmar, R = reinicio con la misma semilla (T4.8; solo activo en captured), 1–4 = presets de órbita (T5.1b; frame.preset con el índice mayor), M = mute de audio (T5.4b), F = panel de física (T5.5), O = overlays (T15.6a), L = cielo lensado/rectilíneo (T15.6b), G = gravedad GR/newtoniana (T15.6b), E = export (T15.6c3), F1 = panel de control (T22.4a).",
        "Estado mutable del input (lo mutan keyPress/keyRelease/mouseMove/mousePress; buildFrame lo drena: consume flancos pendientes y deltas acumulados).",
        "keyPress: agrega a heldKeys; si mapea a una acción de flanco, encola el flanco (aunque la tecla se suelte antes del build). keyRelease: quita de heldKeys; NO borra flancos pendientes (una pulsación siempre produce su flanco, aunque keyRelease preceda al build).",
        "mouseMove: delta de ratón (movimiento relativo) acumulado hasta el próximo buildFrame. mousePress: botón oprimido/soltado (button entero ≥ 0; pressed booleano).",
        "buildFrame: frame de comandos abstractos congelado — {thrustForward, thrustLeft, thrustUp, brake} niveles firmados [−1,1] en ejes (brake [0,1]) opuestos cancelados; {cameraToggle, pause, confirm, restart, muteToggle, physicsToggle, overlayToggle, lensToggle, gravToggle, exportToggle, panelToggle} flancos consumidos (una vez por pulsación); {preset} índice 1–4 (0 = ninguno, mayor índice gana — determinista); {camYaw, camPitch} niveles de flecha [−1,1] (T11.2a); {mouseDX, mouseDY} deltas consumidos y reiniciados; {mouseButtons} botones oprimidos ordenados. Drenaje: flancos y deltas quedan consumidos (el próximo frame los ve en 0/false).",
        "toShipCommands: proyección del frame a los comandos del buque (los únicos 4 que acepta stepShip; las claves UI cameraToggle/pause/confirm/restart/muteToggle/physicsToggle/overlayToggle/lensToggle/gravToggle/exportToggle/panelToggle se descartan). Resultado listo para stepSim(sim, { commands: toShipCommands(buildFrame(input)) }).",
        "W3: la lógica de mapeo/frame/validación vive en WASM (`input.edgeAction`, `input.buildFrame`, `input.toShipCommands`, `input.validate*`); este shell (106 líneas) conserva los contenedores mutables (Set/deltas) y los guards fail-fast de API."
      ],
      "tab": "controles",
      "related": [
        "wasm-shells"
      ]
    },
    {
      "id": "plat-input-keymap",
      "title": "input.js: keymap activo en el estado y ruteo por mapa (T22.3)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/input.js",
        "lines": "1-106",
        "symbols": [
          "createInput",
          "assertMap",
          "assertCode",
          "keyPress",
          "keyRelease",
          "mouseMove",
          "mousePress",
          "buildFrame",
          "toShipCommands"
        ]
      },
      "related": [
        "plat-keymap-module",
        "plat-input-module",
        "plat-panel-live",
        "gen-layers",
        "wasm-shells"
      ],
      "bullets": [
        "T22.2a/T22.3: las tablas de mapeo se mudaron a `keymap.js` (fuente única pura; `input.js` las importa y ya no las re-exporta: el bundler solo admite exports nombrados).",
        "Estado de input con `map` activo (default `DEFAULT_KEYMAP`, misma referencia congelada ⇒ bit-idéntico); `createInput(keymap)` valida forma (`validateKeymap`) Y conflictos (`findConflicts`) en la construcción — un mapa inválido/conflictivo nunca llega al runtime (throw con códigos); `assertMap` fail-fast para estados artesanales en keyPress/buildFrame.",
        "Ruteo por mapa activo: `keyPress` encola flancos desde `map.edges`; `buildFrame` suma ejes desde `map.axes` (thrust+cam unificados; el default tiene códigos disjuntos ⇒ idéntico a las dos búsquedas previas), resuelve brake desde `map.brake` y emite el flanco nuevo `panelToggle` en el frame congelado; `toShipCommands` descarta las claves UI.",
        "`main.js` crea `createInput(loadKeymap(window.localStorage))`: best-effort, storage vacío/corrupto/conflictivo ⇒ DEFAULT_KEYMAP ⇒ gates bit-idénticos. Tests en `tests/frontend/input.test.mjs` (bloque T22.3: default por referencia, mapa custom W→camYaw/I→adelante/B→freno/V→cameraToggle, conflictos/versión ⇒ throw, artesanal ⇒ fail-fast).",
        "W3: la lógica de mapeo/frame/validación vive en WASM (`input.edgeAction`, `input.buildFrame`, `input.toShipCommands`, `input.validate*`); este shell (106 líneas) conserva los contenedores mutables (Set/deltas) y los guards fail-fast de API."
      ],
      "tab": "controles"
    },
    {
      "id": "plat-keymap-module",
      "title": "keymap.js: fuente única del mapeo de teclas, conflictos y persistencia (T22.2a · T22.5)",
      "tag": "capa pura",
      "status": "vigente",
      "source": {
        "file": "src/frontend/keymap.js",
        "lines": "1-69",
        "symbols": [
          "KEYMAP_VERSION",
          "KEYMAP_STORAGE_KEY",
          "THRUST_KEYS",
          "CAM_KEY_BINDINGS",
          "BRAKE_KEYS",
          "EDGE_KEYS",
          "DEFAULT_KEYMAP",
          "KEYMAP_ACTIONS",
          "validateKeymap",
          "findConflicts",
          "serializeKeymap",
          "parseKeymap",
          "loadKeymap",
          "saveKeymap",
          "remapBinding"
        ]
      },
      "related": [
        "plat-input-keymap",
        "plat-panel-module",
        "plat-panel-dom",
        "gen-layers",
        "wasm-shells"
      ],
      "bullets": [
        "W3: tablas, acciones, validación, conflictos, parse/serialize y `remapBinding` viven en el núcleo WASM (`keymap.*`); este shell (69 líneas) solo importa `fwCall`/`deepFreeze`, materializa las constantes congeladas desde `keymap.constants` y conserva `loadKeymap`/`saveKeymap` inyectables. Las reglas descritas abajo siguen vigentes en `wasm/frontend/src/lib.rs`.",
        "Módulo PURO (A1) y fuente única de las tablas de mapeo: `THRUST_KEYS` (WASD/Space/X firmados), `CAM_KEY_BINDINGS` (flechas → camYaw/camPitch), `BRAKE_KEYS` (ShiftLeft/ShiftRight) y `EDGE_KEYS` (15 flancos, incluido F1 → panelToggle) se mudaron desde `input.js` por A1 (un puro no importa plataforma); `DEFAULT_KEYMAP` congelado los deriva en axes/brake/edges sin duplicación.",
        "`KEYMAP_ACTIONS` (26 entradas con id/label ES/kind/code) cubre exactamente el default: 6 ejes de vuelo, freno, 4 ejes de cámara y 15 flancos (camera-toggle, pausa, confirmar, reiniciar, presets 1–4, mute, panel de física, overlays, lens, gravedad, export y panel).",
        "`validateKeymap` (versión 1, claves cerradas, formas), `findConflicts` (mismo código en dos secciones o repetido en brake), `serializeKeymap` (orden determinista), `parseKeymap` (JSON + forma + versión → mapa congelado). `loadKeymap`/`saveKeymap`: persistencia inyectable best-effort en `alone.keymap.v1`; load descarta un mapa persistido con conflictos (⇒ DEFAULT_KEYMAP: el arranque no muere por storage), save lanza si hay conflictos.",
        "`remapBinding(map, actionId, code)` (T22.5): map NUEVO congelado (original intacto); axis ⇒ la acción queda enlazada solo a `code` (retira el par axis+sign y el destino si portaba otro binding), brake ⇒ lista `[code]`, edge ⇒ `code` porta la acción (la acción previa de ese código queda sin él); acción/código inválidos o conflicto resultante ⇒ throw. Tests en `tests/frontend/keymap.test.mjs` (178 líneas): derivación, acciones, validación, conflictos, round-trip, persistencia, congelamiento y semántica de remapBinding."
      ],
      "tab": "controles"
    },
    {
      "id": "plat-settings-module",
      "title": "settings.js: schema v1 de parámetros persistidos (T22.2b)",
      "tag": "capa pura",
      "status": "vigente",
      "source": {
        "file": "src/frontend/settings.js",
        "lines": "1-69",
        "symbols": [
          "SETTINGS_VERSION",
          "SETTINGS_STORAGE_KEY",
          "BH_MODELS",
          "DEFAULT_SETTINGS",
          "validateSettings",
          "qualityPresetById",
          "serializeSettings",
          "parseSettings",
          "loadSettings",
          "saveSettings"
        ]
      },
      "related": [
        "plat-panel-module",
        "plat-panel-live",
        "plat-aa-quality",
        "cfg-module",
        "plat-keymap-module",
        "wasm-shells"
      ],
      "bullets": [
        "W3: schema, validación, presets de calidad, serialize/parse viven en el núcleo WASM (`settings.*`); este shell (69 líneas) deriva CFG de `physics/config.js`, materializa las constantes congeladas desde `settings.constants` y conserva `loadSettings`/`saveSettings` inyectables.",
        "Módulo PURO (A1), schema v1 (`SETTINGS_VERSION = 1`, clave `alone.settings.v1`): `{ version, bhModel, spin, massSun, quality, toggles }` con `DEFAULT_SETTINGS` congelado profundamente = contrato vigente (Schwarzschild a*=0, masa de display 1 M☉ = `DISPLAY_MASS_SUN`, calidad media, toggles `{lens: true, grav: true, overlays: false}`).",
        "`bhModel ∈ BH_MODELS` (schwarzschild | kerr) y `spin ∈ [0, KERR_A_STAR_MAX = 0.999]` con invariante cruzado `schwarzschild ⇒ spin === 0` (el selector Schwarzschild es a*=0, rama explícita del shader); `massSun` finito > 0 sin tope (los presets de `units.js` son sugerencias de UI, no validación); `quality ∈ QUALITY_PRESETS` de `config.js`; toggles con claves cerradas `{lens, grav, overlays}`.",
        "Calidad: presets en `config.js` (baja = RENDER_STEPS/2 pasos + SSAA 1, media = RENDER_STEPS 384 pasos + SSAA 1, alta = RENDER_STEPS_CAP 512 pasos + SSAA 2) — `media` = contrato del gate bit-idéntico; `qualityPresetById(id)` resuelve steps/aa para el runtime (throw si id desconocido).",
        "`validateSettings` (forma/rangos/claves desconocidas/invariante cruzado), `serializeSettings` (orden fijo determinista), `parseSettings` (JSON + forma + versión → settings congelado), `loadSettings`/`saveSettings` best-effort (cualquier fallo ⇒ default / false). Tests en `tests/frontend/settings.test.mjs` (152 líneas): defaults, validación con casos malos y fronteras, round-trip estricto, persistencia, contrato de `QUALITY_PRESETS` y `MASS_PRESETS`."
      ],
      "tab": "controles"
    },
    {
      "id": "plat-main-free-cam",
      "title": "main.js: fix de cámara libre — enrutamiento exclusivo por cam.mode (T22.1)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "309-310, 567-571, 745-746, 1004-1037",
        "symbols": [
          "NO_SHIP_COMMANDS",
          "computeShipMarker",
          "data-cam",
          "loop"
        ]
      },
      "related": [
        "plat-main-loop",
        "cam-module",
        "plat-hud-module",
        "plat-main-visual-time",
        "plat-panel-live"
      ],
      "bullets": [
        "T22.1 (fix P0 cámara libre): el input se enruta exclusivamente por `cam.mode` en el loop. En `free` no se llama `stepSim`: cero comandos de nave (`toShipCommands` no se aplica), sin orientación ni integración ni captura — la nave queda congelada en su último estado seguro y sale de la ecuación; el marcador se oculta (`computeShipMarker` ⇒ null en free, cubre loop y sonda).",
        "El start step (`phaseCommand: \"start\"` con `NO_SHIP_COMMANDS`) ocurre aunque la cámara esté en `free` (primer frame con ticks ≥ 1): sin esto el toggle C (exige `PHASE_FLYING` en `camera.js`) quedaría bloqueado en el arranque, que inicia en free.",
        "Al cambiar de modo (`cam.mode !== camModePrev`) se limpia el input (`heldKeys`, `pendingEdges`, `mouseDX/DY` — sin empuje fantasma entre contextos) y se fuerza `hudT = NaN` (refresh del HUD: en free congelado `simTime` dejaba telemetría rancia de boot); `data-cam` se publica en el loop y en el path de sonda (observabilidad gate/test).",
        "Tests en `tests/integration/main.test.mjs` (bloque T22.1, sin archivo nuevo): en free con W/A/S/D/Space/X/Shift oprimidos r/v/fase/flash invariantes, marcador oculto y render vivo; al volver a ship con C el empuje cambia v; bloques de pausa y preset actualizados; gates 780×580 y 1080p bit-idénticos al baseline (W2: vía CDP WebGPU/SwiftShader)."
      ],
      "tab": "controles"
    },
    {
      "id": "phys-thrusters",
      "title": "Propulsores: convención de ejes (T2.2)",
      "tag": "control",
      "status": "vigente",
      "source": {
        "file": "src/physics/ship.js",
        "lines": "90-94",
        "symbols": [
          "shipThrustAccel"
        ]
      },
      "bullets": [
        "Convención de eje corporal ROS REP-103: +x = adelante, +y = izquierda, +z = arriba.",
        "`orient` mapea local→mundo (world = R·local): las direcciones mundo son las COLUMNAS de R.",
        "Comandos abstractos: niveles ∈ [0,1] (la capa T4.1 traduce teclas a niveles); ausente = 0.",
        "`brake` frena en sentido opuesto a la velocidad actual."
      ],
      "tab": "controles"
    },
    {
      "id": "phys-ship-aim-frame",
      "title": "Empuje firmado y marco de la mirada (T15.8a/b)",
      "tag": "control",
      "status": "vigente",
      "source": {
        "file": "src/render/camera.js",
        "lines": "104-196",
        "symbols": [
          "updateCamera",
          "createCamera",
          "shipThrustAccel",
          "assertCommands",
          "stepShip",
          "basisToShipOrient"
        ]
      },
      "related": [
        "phys-thrusters",
        "phys-thrust-4accel"
      ],
      "bullets": [
        "T15.8a — ejes de empuje firmados `clamp11` ∈ [−1, 1] (antes `clamp01` mataba S/D: −1 → 0); tecla X = `thrustUp` −1 (abajo); `assertCommands` exige rango [−1, 1] en los ejes (brake sigue [0, 1]).",
        "T15.8b — orbit-aim: la cámara en modo ship acumula `aimX/aimY` (offset de puntería px-equivalente) con `mouseDX/DY + flechas·CAM_KEY_RATE·dt`.",
        "La base del chase es `rotateBasis` sobre `lookAt(pos, shipPos)` con pitch acotado a `CAM_AIM_PITCH_MAX = 1.55 rad` (~88.8°); el aim persiste entre frames y se propaga al modo free.",
        "`basisToShipOrient(cam.basis)` en main.js (REP-103: col0 = fwd, col1 = left = −right, col2 = up) ⇒ WASD/Space/X empujan en el marco de la mirada vía `orientOverride` de `stepShip` (6º arg; null = `ship.orient` intacto).",
        "`frame.orient` validado en sim.js (mat3 3×3 finita) y propagado a `stepShip` en cada tick."
      ],
      "tab": "controles"
    },
    {
      "id": "plat-main-bootstrap",
      "title": "main.js: bootstrap del runtime (T4.3)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "1-37"
      },
      "bullets": [
        "Script ES cableado al grafo real vía bundler (tools/bundle.mjs). Capa de plataforma: DOM + WebGPU (async). Todo lo demás vive en capas separadas: física (sim.js), input puro (input.js), render (render.js + gpu.js + uniforms.js + wgsl.js), mirrors JS float64 (shaders.js, solo tests), constantes (config.js).",
        "Pipeline WebGPU (W2): `createGPUContext`, `createRenderProgram` (escena, bright, blur, compose) y `uniformPipeline` sobre `SCENE_UNIFORMS`/specs post; los shaders WGSL se construyen con `buildSceneWGSL/buildBrightWGSL/buildBlurWGSL/buildComposeWGSL`. En fallo de compilación publica data-wgsl-log y data-ready=\"0\".",
        "Escena: raymarching de geodésicas null por píxel en WGSL — integración RK4 adaptativa de d²r⃗/dλ² = −3M·b²·r⃗/r⁵ con b² = |r⃗×d|² congelado al inicio (mismo contrato que src/physics/gravity.js), con rama Kerr ecuatorial cuando uSpin>0.",
        "Máscara de sombra: captura (r < horizonte dentro del budget) → negro puro; escape (r > R_escape con velocidad radial exterior) o budget agotado → fondo. Cámara estática en el plano ecuatorial mirando al origen (modos de cámara: T4.7).",
        "Simulación (T4.2/T4.3): loop de timestep fijo con acumulador (advanceAccumulator); el rAF inyecta elapsed real troceado en ticks de DT_SIM (tope MAX_TICKS_PER_FRAME/frame). Auto-arranque provisional: el primer tick pasa phaseCommand start (boot → flying).",
        "Modo sonda `?probe=N`: simula exactamente N ticks (el tick de arranque cuenta como el primero) SIN rAF — el path es async (await renderFrame + readTexture) — y publica en el canvas: data-probe, data-phase, data-ready, data-wgsl-log, data-black-frac, data-black-cx/cy, data-shadow-left/right, data-bg-max.",
        "Hooks de sonda: `&steps=N` (budget de pasos), `&shot=1` (framebuffer PNG en data-shot), `&disk=1` (vista de solo-emisión del disco, data-disk-frac + data-disk-contrast T17.6), `&cam=ship|free` (modo de cámara), `&preset=N` (T5.1b, data-preset), `&campos=x,y,z` (T5.2b, reubica la cámara libre — evidencia de parallax), `&overlay=1` (T15.6c1, data-overlay), `&lens=0/1` (T15.6c1, data-lens), `&grav=0/1` (T15.6c1, data-grav)."
      ],
      "tab": "runtime"
    },
    {
      "id": "plat-main-frame",
      "title": "main.js: frame de escena y sonda de máscara",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "178-397, 424-488",
        "symbols": [
          "renderFrame",
          "publishMask",
          "readTexture"
        ]
      },
      "bullets": [
        "HUD (T4.4): se monta sobre el canvas y se actualiza SOLO desde telemetry(sim); en el loop se refresca a HUD_UPDATE_HZ (config.js).",
        "Modo sonda: parseo de los 14 hooks en una sola llamada (src/frontend/hooks.js, B9/T6.3d — topes PROBE_CAP/FLASH_CAP y validación consolidados); sin match ⇒ modo rAF normal.",
        "Frame neutral para el hook de sonda: ceros en todos los ejes (updateCamera exige la forma completa de buildFrame).",
        "Un frame de escena: `drawFrame(pipeline, ...)` despacha los 23 uniforms y `renderFrame` ejecuta 5 pasadas WebGPU (escena → bright → blur H → blur V → compose) con un encoder por pasada. La cámara (estado congelado de camera.js) aporta posición y base; en el arranque (y modo sonda) es createCamera() default = CAM_POS + base look-at al origen (idéntico al baseline del gate).",
        "flash = nivel de captura [0,1] (T5.3b): redshift directo y stretch con ganancia de config; 0 en vuelo normal (baseline del gate intacto).",
        "Sonda de máscara: readTexture WebGPU del canvas final y del target de escena (rgba16float) + `publishMask` (halfToFloat para la alpha) calcula fracción/centroide/borde de sombra, bg-max y métricas de disco. Solo modo sonda: la lectura ocurre una vez por carga, no por frame del loop.",
        "Fila de referencia (T3.3b): fila central, primer/último píxel negro. Convención: índice de píxel k cubre [k, k+1); el borde analítico se compara en la misma convención (tools/shadow-edge.mjs)."
      ],
      "tab": "runtime"
    },
    {
      "id": "plat-main-loop",
      "title": "main.js: loop de timestep fijo (A2/T4.2/T4.3)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "646-798"
      },
      "bullets": [
        "Simulación: semilla por defecto de config.js (\"ALON\"). Cámara: estado puro de camera.js; default free en CAM_POS (mismo baseline del gate).",
        "El rAF inyecta elapsed real; el acumulador lo trocea en ticks de DT_SIM (tope MAX_TICKS_PER_FRAME/frame — frames largos no acumulan backlog). Auto-arranque provisional: el primer tick pasa phaseCommand start.",
        "Pausa (T4.8): flanco P conmuta paused solo en fase flying; en pausa el acumulador se drena (last = now) — sin backlog al reanudar — y el render y la cámara siguen (dt = 0: solo rotación de ratón).",
        "Reinicio (T4.8): en captured, Enter = semilla derivada (deriveSeed, A3) / R = misma semilla; createSim fresco + cámara y auto-arranque reseteados.",
        "Presets (T5.1b): flanco 1–4 solo en fase flying — createSim con la MISMA semilla y opts del preset + arranque inmediato (start en el acto), cámara y pausa reseteadas, nombre del preset al HUD; no-op en boot/captured.",
        "Modo sonda: simula exactamente probe ticks sin rAF (el tick de arranque cuenta como el primero; el resto se conduce por el acumulador con elapsed conocido, lotes de MAX_TICKS_PER_FRAME·DT_SIM, clamp anti-backlog).",
        "Hooks del loop de sonda: &preset=N (sim nueva con opts del preset + nombre al HUD), &cam=ship (fuerza modo ship y converge el chase antes del render único), &campos=x,y,z (reubica la cámara libre; no combina con &cam=ship), &flash=K (nivel de flash), &phys=1 (panel de física).",
        "Cámara (T4.7b): un solo paso por frame con los deltas de ratón ya drenados por buildFrame; dt = segundos de simulación del frame.",
        "Flash de captura (T5.3b): cuenta frames renderizados en captured y decae lineal (captureFlashLevel); se limpia en reinicio/preset.",
        "Audio (T5.4b): el drone sigue la marea del DTO de telemetry; pausa y mute silencian (gain 0). Sin gesto previo el módulo es no-op.",
        "HUD throttled a HUD_UPDATE_HZ (DOM text updates no por frame): primer frame siempre (hudT NaN) y cada HUD_INTERVAL de missionTime.",
        "Mute de audio (T5.4b): flanco M conmuta; estado publicado al canvas. Panel de física (T5.5): flanco F conmuta; hudT = NaN fuerza el refresh del HUD en este frame (aunque el sim esté pausado o congelado en captured).",
        "Panel al puntero + export (T15.6c2/c3): listeners pointermove/pointerleave (px CSS) → pointerProbe solo en flying con data-pointer al canvas; flanco E → exportNow() (JSON + captura data-shot).",
        "T22.1/T22.1b/T22.4b/T22.6b/W2: el loop enruta el input por cam.mode (en free la nave sale de la ecuación), usa un reloj visual de pared visualTime para uTime del disco, congela la simulación mientras el panel está abierto, aplica los parámetros settings en vivo y renderiza cada frame con el pipeline WebGPU (5 pasadas HDR) — detalle en plat-main-free-cam, plat-main-visual-time, plat-panel-live, plat-main-webgpu."
      ],
      "tab": "runtime"
    },
    {
      "id": "plat-main-wiring",
      "title": "main.js: audio, cableado de input y canvas escalable",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "490-644"
      },
      "bullets": [
        "Audio procedural (T5.4b): drone de marea + beep de warning. El AudioContext se crea en el primer gesto de usuario (política de autoplay); sin AudioContext (Node/headless sin gesto) createAudio queda no-op permanente. Mute propio de main.js (flanco M de input.js).",
        "Marcador de nave (T12.2b/C2): `computeShipMarker(cam, snap, frame)` puro-DOM — proyecta ship.pos con `projectToScreen` (focal RENDER_FOCAL, aspect = width/height del framebuffer), ángulo por la velocidad proyectada (p2 = pos+vel·0.05) y thrust = |ejes del frame|; null fuera de flying; se pasa a hud.update en los dos call sites (loop y sonda). DOM puro: no entra en la captura canvas del gate.",
        "Cableado de input DOM (T4.3): eventos → input.js puro. Teclado en window (no requiere foco en el canvas); ratón en el canvas. Flancos: cameraToggle lo consume la cámara (T4.7b); pause/confirm son no-op hasta T4.8.",
        "Pointer lock (T11.1): click en canvas → requestPointerLock() (guard typeof; sin lock el ratón queda limitado a los bordes de pantalla); pointerlockchange publica data-mouse-lock (\"1\"/\"0\", atributo inicial \"0\"); fallback a deltas sin lock (convive con el modo sonda, que no dispara click).",
        "Primer gesto de usuario: materializa el AudioContext (idempotente). Pérdida de foco: liberar teclas sostenidas (evita thrusters pegados).",
        "Canvas escalable (T4.3/T14.8/W2): resize → frameSize + viewport + `attachTargets()` (recrea targets HDR WebGPU y bind groups con `canvas.width*aaScale`); tamaño inicial del framebuffer CSS × DPR con tope (enteros ≥ 1)."
      ],
      "tab": "runtime"
    },
    {
      "id": "audio-module",
      "title": "audio.js: audio procedural WebAudio (T5.4)",
      "tag": "audio",
      "status": "vigente",
      "source": {
        "file": "src/frontend/audio.js",
        "lines": "1-88",
        "symbols": [
          "createAudio"
        ]
      },
      "bullets": [
        "Capa de plataforma con guard completo: todo el sonido nace de un AudioContext inyectado vía factory; si la factory no es función, devuelve null o el contexto es inválido (Node/headless sin gesto), createAudio retorna un no-op completo (nunca lanza, nunca muta).",
        "Sin acoplamiento con sim (A1): update consume un DTO de telemetry. El estado propio del módulo es solo UI: nodos del drone (construidos una sola vez) y re-armando del beep.",
        "Drone: oscilador grave → lowpass → gain → destination; el gain sigue la marea (setTargetAtTime suaviza). Silencio en pausa/mute.",
        "Beep de warning: envelope corto en el cruce AL ALZA del umbral de marea (1× por cruce; se re-arra al bajar del umbral). Nodos por evento, no por frame — A5 aplica al steady-state del drone, que se construye 1×.",
        "assertTelemetry local: valida el DTO (marea finita) — fail-fast homólogo al resto de src/.",
        "Construcción del drone en el primer gesto de usuario (política de autoplay); si la factory devuelve null o un objeto inválido (sin AudioContext), permanece no-op para siempre. Idempotente.",
        "update(t, flags): t = DTO de telemetry; flags = {paused, muted}. Gain ∝ marea (clamp [0,1]); 0 en pausa/mute; beep 1× por cruce al alza del umbral de marea.",
        "W3: `audio.js` permanece como shell de plataforma WebAudio (88 líneas), sin migrar a WASM."
      ],
      "tab": "runtime"
    },
    {
      "id": "hooks-module",
      "title": "hooks.js: parseo de los 14 hooks de sonda (B9/T6.3d · T20.3 · T22.6b)",
      "tag": "sonda",
      "status": "vigente",
      "source": {
        "file": "src/frontend/hooks.js",
        "lines": "1-15",
        "symbols": [
          "parseProbeQuery"
        ]
      },
      "bullets": [
        "Parseo de los hooks de sonda `?probe=N&...`: módulo PURO (A1) — fuente única de los 14 hooks del gate headless. Consolida el regex + la validación que main.js repetía 9 veces con chequeos ad-hoc inconsistentes.",
        "Hooks T15.6c1: `&overlay=1`, `&lens=0/1`, `&grav=0/1` (intHook: no-cero ⇒ 1, no entero ⇒ null; defaults null ⇒ main usa overlay 0 y lens/grav 1 canónicos).",
        "Hook T20.3: `&spin=NNN` (entero 0–999 ⇒ a* = NNN/1000, clampeado a KERR_A_STAR_MAX = 0.999; sin match o no entero ⇒ null = default KERR_A_STAR = 0).",
        "Hook T22.6b: `&panel=1` (null/0 ⇒ cerrado por defecto, gates bit-idénticos) abre el overlay del panel de control al arranque para la captura del gate; el loop lo congela mientras esté abierto.",
        "probe: clampeado a [0, PROBE_CAP] (drivea el loop de ticks; sin tope, ?probe=1e9 cuelga el gate hasta el timeout). steps: clampeado a [1, RENDER_STEPS_CAP] (default RENDER_STEPS). flash: clampeado a [0, FLASH_CAP] (captureFlashLevel ya satura el nivel a [0,1]; el tope es simetría de contrato).",
        "campos: componente no finito (p. ej. 400 dígitos → Infinity) se descarta a null (antes crashaba después vía assertVec3 de la cámara). phys: valor crudo (se consume como `!== null && !== 0`; flag inofensivo).",
        "El resto de la semántica es idéntica a la de main.js pre-refactor.",
        "Regex: hook entero `nombre=<dígitos>` (null si no hay match; fronteras ?/&); hook decimal con signo `nombre=<n[,n,n]>` para campos.",
        "parseProbeQuery(query): parsea el query string completo y devuelve el objeto congelado de hooks. Sin efectos secundarios; puro y determinista (testeable sin DOM).",
        "W3: el parseo está delegado al núcleo WASM (`fwCall('hooks.parse', { query, cfg })`); este archivo solo adapta las constantes de `physics/config.js` y congela el resultado. La lógica de regex y hooks (14 hooks) vive en `wasm/frontend/src/lib.rs` (`hooks_parse`/`int_hook`/`triple_hook`)."
      ],
      "tab": "runtime",
      "related": [
        "wasm-shells",
        "wasm-core-module",
        "plat-main-bootstrap",
        "tst-wasm"
      ]
    },
    {
      "id": "sim-telemetry",
      "title": "Telemetría pura (T2.6)",
      "tag": "telemetría",
      "status": "vigente",
      "source": {
        "file": "src/physics/sim.js",
        "lines": "162-174",
        "symbols": [
          "telemetry"
        ]
      },
      "formula": "z_{\\rm grav}=\\frac{1}{\\sqrt{1-r_s/r}}-1,\\qquad\n\\mathrm{dilation}=\\sqrt{1-\\frac{r_s}{r}},\\qquad\n\\mathrm{tidal}=\\frac{2M}{r^3}",
      "bullets": [
        "Proyección serializable y congelada del sim para HUD/render. Campos (CA T2.6): r, v, z_grav, dilation, tidal, fuel, phase, missionTime, properTime.",
        "Anclas (órbita circular r = 10M, M = 1): observables estáticos de T1.8 evaluados en r de la nave; v = L_circ/r.",
        "Convención de tiempos (T14.7): properTime = ship.time es el tiempo propio τ (el integrador parametriza por τ; ancla: la captura radial de T2.3 coincide con la cicloidal de freeFallTau, rel 2.2e-4); missionTime = ship.coordTime es el tiempo COORDENADO t de Schwarzschild (dt/dτ = Ẽ/f, phys-coord-clock). Fuera del horizonte dt/dτ ≥ 1/√f > 1 ⇒ missionTime ≥ properTime en vuelo.",
        "En el tick de captura ambos relojes de la nave avanzan una última vez (tick terminal, convención del oráculo) y después se congelan (stepShip es identidad con la nave muerta). state.simTime sigue siendo el reloj de misión del simulador (advección del disco T11.3 + acumulador A2), independiente de los dos de la nave.",
        "Dominio del horizonte: z_grav satura en HUD_Z_CLAMP (gravRedshift) y la dilatación estática se extiende por continuidad a 0 para r < r_s (timeDilation exige r ≥ r_s): la telemetría de una nave capturada nunca lanza ni produce NaN."
      ],
      "tab": "telemetria"
    },
    {
      "id": "sim-snapshot",
      "title": "DTO de solo lectura (simSnapshot)",
      "tag": "telemetría",
      "status": "vigente",
      "source": {
        "file": "src/physics/sim.js",
        "lines": "193-207",
        "symbols": [
          "simSnapshot"
        ]
      },
      "bullets": [
        "Composición congelada de los artefactos del último tick para render/HUD/telemetría (T3.6/T2.6); no copia la nave (ya es inmutable por contrato).",
        "captureTick: tick de la captura (-1 = nunca capturada; sentinel entero, canonical-safe). El estado final viaja congelado. Lo consumen el decaimiento del flash (captureFlashLevel, T5.3a) y el HUD (T5.3c); se fija una sola vez (el estado es inmutable y el reinicio crea un sim nuevo)."
      ],
      "tab": "telemetria"
    },
    {
      "id": "sim-flash-level",
      "title": "captureFlashLevel: flash de captura (T5.3a)",
      "tag": "telemetría",
      "status": "vigente",
      "source": {
        "file": "src/physics/sim.js",
        "lines": "212-215",
        "symbols": [
          "captureFlashLevel"
        ]
      },
      "bullets": [
        "Decaimiento lineal 1 → 0 en CAPTURE_FLASH_TICKS frames desde la captura, clamp [0,1].",
        "Puro y determinista: frames = frames renderizados desde la captura, los cuenta main.js."
      ],
      "tab": "telemetria"
    },
    {
      "id": "phys-pointer-probe",
      "title": "Medición al puntero: observables del rayo (T15.6c2)",
      "tag": "observables",
      "status": "vigente",
      "source": {
        "file": "src/frontend/hud.js",
        "lines": "205-263",
        "symbols": [
          "pointerProbe",
          "formatPointerProbe"
        ]
      },
      "formula": "g=\\frac{\\sqrt{1-3M/r}}{1-\\Omega b},\\qquad\nv_{\\rm orb}=\\sqrt{\\frac{M}{r-2M}},\\qquad\nP_\\infty=2\\pi\\sqrt{\\frac{r^3}{M}}",
      "related": [
        "phys-disk-g",
        "phys-disk-nt",
        "obs-gravredshift"
      ],
      "bullets": [
        "Función pura `pointerProbe(camPos, basis, px, py, w, h)`: NDC idéntico a `fsMain` (aspect = w/h, y bottom-up) ⇒ rayo recto (APROX. SIN LENSAR, etiquetado en el panel).",
        "Cruce con el plano z = 0: `t = −camPos.z/dz` (requiere t > 0); si el cruce cae en la anilla [DISK_INNER_R, DISK_OUTER_R] devuelve el espejo de `diskEmit`: `b = −h_z/√E²`, g Doppler+gravitatorio con denominador clampeado ≥ 0.2, `T_local` del perfil NT `(shape/shape_peak)^{1/4}` y `T_obs = g·T_local`.",
        "Observables exactos de Schwarzschild: `v_orb = √(M/(r−2M))` (observador estático), `P∞ = 2π√(r³/M)` y `1+z` vía `gravRedshift`.",
        "Null fuera de dominio: rayo central/origen, `r = 3M`, `r = 30M`, rayo paralelo al plano o cruce detrás de la cámara; fail-fast de `basis`/`px`/`py`/`w`/`h`.",
        "Panel HUD `updatePointerProbe({probe, u, v} | null)` con formateo `formatPointerProbe` (r, b, T_local, g/T_obs, 1+z, v_orb, P∞) y volteo cerca de los bordes.",
        "Ancla de test cerrada: rayo CAM_POS→(12M, 0, 0) da b = 0, g = √(1−3M/r) y T del perfil NT."
      ],
      "tab": "telemetria"
    },
    {
      "id": "plat-export",
      "title": "Export de telemetría y captura (T15.6c3)",
      "tag": "plataforma",
      "status": "vigente",
      "source": {
        "file": "src/frontend/main.js",
        "lines": "623-644",
        "symbols": [
          "exportNow"
        ]
      },
      "bullets": [
        "Flanco E → `exportNow()`: payload JSON (seed, phase, simTime, render {lens, grav, overlays}, telemetry completa) y `data-export='1'` en el canvas.",
        "Captura vía `toDataURL` reusando el mecanismo `data-shot` del gate; descarga blob/ancla `alone-<seed>-t<t>.json` con guard `typeof URL !== 'undefined'` (en el stub vm de tests se salta).",
        "`KeyE → exportToggle` en `EDGE_KEYS` (flanco consumido por `buildFrame`); ayuda HUD con `E export`."
      ],
      "tab": "telemetria"
    },
    {
      "id": "wasm-core-module",
      "title": "wasm/frontend: núcleo Rust→wasm32 con despacho JSON fw_call (W3)",
      "tag": "WASM",
      "status": "vigente",
      "source": {
        "file": "wasm/frontend/src/lib.rs",
        "lines": "1-97",
        "symbols": [
          "fw_alloc",
          "fw_call",
          "fw_result_ptr",
          "fw_result_len",
          "dispatch"
        ]
      },
      "related": [
        "wasm-loader",
        "wasm-build",
        "wasm-shells",
        "tst-wasm",
        "hooks-module",
        "plat-keymap-module",
        "plat-settings-module",
        "plat-panel-module",
        "plat-input-module"
      ],
      "bullets": [
        "Núcleo de frontend en Rust compilado a wasm32-unknown-unknown (W3, commit d44beea): `wasm/frontend/Cargo.toml` (crate `blackhole-frontend`, `crate-type = [\"cdylib\"]`, `serde_json = 1`; release `opt-level = \"z\"`, LTO, `panic = \"abort\"`, `strip`, `codegen-units = 1`). `dist/frontend.wasm` pesa ~245 235 bytes y es autocontenido: 0 imports WebAssembly (verificado en `tests/frontend/wasm.test.mjs`).",
        "ABI mínimo en `wasm/frontend/src/lib.rs` (líneas 1-97): `fw_alloc(len) -> *mut u8` reserva memoria lineal; `fw_call(ptr, len)` toma propiedad del buffer, parsea JSON `{op, args}`, ejecuta `dispatch` y publica `{ok: true, value}` o `{ok: false, error}`; `fw_result_ptr()`/`fw_result_len()` exponen la respuesta (puntero/longitud en `AtomicUsize`). JSON inválido u operación desconocida devuelven error explícito (`fw_call: operación desconocida '...'`), sin panic.",
        "`dispatch` (líneas 59-97) concentra toda la lógica pura del frontend: `hooks.parse`; `keymap.constants/validate/conflicts/serialize/parse/remap`; `settings.constants/validate/quality/serialize/parse`; `panel.constants/keyName/controls/instructions/params/applyParam`; `input.edgeAction/validateCode/validateNumber/validatePress/buildFrame/toShipCommands`.",
        "Paridad de contrato: hooks (14 hooks de sonda, regex entera/decimal/triple), keymap (26 acciones, versión 1, conflictos, remap), settings (schema v1 con invariante Schwarzschild ⇒ spin=0, presets de calidad), panel (pestañas, instrucciones ES, params/applyParam) e input (frame congelado, drenaje de flancos/deltas, proyección a comandos de nave) viven ahora en Rust; los tests de frontend previos (hooks/keymap/settings/panel/input) pasan sin cambios sobre los shells JS."
      ],
      "tab": "runtime"
    },
    {
      "id": "wasm-loader",
      "title": "wasm.js: cargador síncrono offline, fwCall JSON y deepFreeze (W3)",
      "tag": "WASM",
      "status": "vigente",
      "source": {
        "file": "src/frontend/wasm.js",
        "lines": "1-81",
        "symbols": [
          "fwCall",
          "deepFreeze",
          "decodeBase64",
          "utf8Encode",
          "utf8Decode"
        ]
      },
      "related": [
        "wasm-core-module",
        "wasm-shells",
        "wasm-build",
        "tst-wasm"
      ],
      "bullets": [
        "Cargador síncrono 100% offline (W3): importa `FRONTEND_WASM_B64` de `wasm_bytes.js`, decodifica base64 con lookup propio (`decodeBase64`), instancia `new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {})` con cero imports y sin `fetch`/red ⇒ funciona en `file://` y en Node.",
        "`fwCall(op, args = {})`: exige op string no vacía (throw `fwCall: op inválida`), serializa `{op, args}` a UTF-8, reserva con `fw_alloc`, copia los bytes a `memory.buffer`, invoca `fw_call(ptr, len)`, lee `fw_result_ptr/len`, decodifica JSON y devuelve `resp.value` o lanza `new Error(resp.error)`. Sin estado JS persistente fuera del módulo WASM.",
        "`deepFreeze(value)`: congelamiento recursivo de objetos/arrays devueltos por WASM para preservar la inmutabilidad de los contratos (`DEFAULT_KEYMAP`, `DEFAULT_SETTINGS`, frames, tablas e instrucciones).",
        "Único punto de entrada JS al WASM: lo importan `hooks.js`, `keymap.js`, `settings.js`, `panel.js` e `input.js`; el bundle incluye `frontend/wasm.js` y `frontend/wasm_bytes.js` (28 módulos en `dist/blackhole.js`)."
      ],
      "tab": "runtime"
    },
    {
      "id": "wasm-build",
      "title": "build-wasm.sh + embed-wasm.mjs: build reproducible y payload offline (W3)",
      "tag": "build",
      "status": "vigente",
      "source": {
        "file": "tools/build-wasm.sh",
        "lines": "1-26",
        "symbols": [
          "TARGET_DIR",
          "CARGO_TARGET_DIR"
        ]
      },
      "related": [
        "wasm-core-module",
        "wasm-loader",
        "tst-wasm"
      ],
      "bullets": [
        "`tools/build-wasm.sh`: valida `cargo` (ausente o inválido ⇒ exit 2), fija `CARGO_TARGET_DIR` fuera del repo (`${CARGO_TARGET_DIR:-${TMPDIR:-/tmp}/blackhole-wasm-target}`) porque el path del benchmark contiene `:` y rompe `LD_LIBRARY_PATH` de cargo/rustc; ejecuta `cargo build --release --target wasm32-unknown-unknown --manifest-path wasm/frontend/Cargo.toml`, copia `blackhole_frontend.wasm` a `dist/frontend.wasm` e imprime el tamaño (~245 KB).",
        "`tools/embed-wasm.mjs`: lee `dist/frontend.wasm`, lo codifica en base64 y genera `src/frontend/wasm_bytes.js` (`export const FRONTEND_WASM_B64 = '...'`; archivo generado, no editar a mano) para carga offline sin `fetch` en `file://`.",
        "Scripts npm (`package.json`): `build:wasm` = `bash tools/build-wasm.sh`; `build:bundle` = `node tools/bundle.mjs`; `build` = wasm + bundle (regenera `dist/blackhole.js` con 28 módulos: 13 physics + 5 render + 10 frontend).",
        "Sincronía binaria verificada por `tests/frontend/wasm.test.mjs`: magic `\\0asm`, exports `memory/fw_alloc/fw_call/fw_result_ptr/fw_result_len`, 0 imports y comparación byte a byte entre `wasm_bytes.js` y `dist/frontend.wasm`."
      ],
      "tab": "runtime"
    },
    {
      "id": "wasm-shells",
      "title": "Shells JS delgados sobre WASM: hooks, keymap, settings, panel, input (W3)",
      "tag": "WASM",
      "status": "vigente",
      "source": {
        "file": "src/frontend/hooks.js",
        "lines": "1-15",
        "symbols": [
          "parseProbeQuery",
          "CFG"
        ]
      },
      "related": [
        "wasm-core-module",
        "wasm-loader",
        "hooks-module",
        "plat-keymap-module",
        "plat-settings-module",
        "plat-panel-module",
        "plat-input-module",
        "tst-wasm"
      ],
      "bullets": [
        "`hooks.js` (15 líneas): `parseProbeQuery(query)` pasa `{ query, cfg }` (constantes de `physics/config.js`) a `fwCall('hooks.parse')` y congela el resultado; sin regex ni parseo en JS.",
        "`keymap.js` (69 líneas): constantes (`KEYMAP_VERSION`, `KEYMAP_STORAGE_KEY`, `THRUST_KEYS`, `CAM_KEY_BINDINGS`, `BRAKE_KEYS`, `EDGE_KEYS`, `DEFAULT_KEYMAP`, `KEYMAP_ACTIONS`) desde `keymap.constants`; `validateKeymap`, `findConflicts`, `serializeKeymap`, `parseKeymap` y `remapBinding` delegan en `keymap.*`; solo `loadKeymap`/`saveKeymap` conservan la persistencia inyectable localStorage (best-effort).",
        "`settings.js` (69 líneas): CFG derivado de `physics/config.js` (`maxSpin`, `defaultSpin`, `defaultMass`, `qualityPresets`); constantes (`SETTINGS_VERSION`, `SETTINGS_STORAGE_KEY`, `BH_MODELS`, `DEFAULT_SETTINGS`) y `validateSettings`, `qualityPresetById`, `serializeSettings`, `parseSettings` delegan en `settings.*`; `loadSettings`/`saveSettings` inyectables.",
        "`panel.js` (40 líneas): CFG con `KERR_A_STAR_MAX`, `MASS_PRESETS` (`physics/units.js`) y `QUALITY_PRESETS`; `PANEL_TABS`, `PANEL_TAB_LABELS`, `SPIN_PRESETS` e `INSTRUCTIONS` se cargan de `panel.constants/instructions`; `keyName`, `buildControlsTable`, `buildParamsPanel` y `applyParam` delegan en `panel.*`.",
        "`input.js` (106 líneas): conserva los contenedores mutables (`heldKeys`, `pendingEdges`, `mouseDX/DY`, `mouseButtons`, `map`) y guards fail-fast; `keyPress` consulta `input.edgeAction`; `buildFrame` llama `input.buildFrame` (drena flancos/deltas y congela) y `toShipCommands` llama `input.toShipCommands`.",
        "Shells de plataforma sin WASM: `main.js` (800 líneas: DOM + WebGPU + bucle rAF + panel/export), `hud.js` (985 líneas: DOM/SVG del HUD y panel) y `audio.js` (88 líneas: WebAudio procedural). Física (`src/physics/`, 13 módulos) y render (`src/render/`, 6 archivos) no se tocaron en W3."
      ],
      "tab": "runtime"
    },
    {
      "id": "tst-wasm",
      "title": "tests/frontend/wasm.test.mjs: integridad, sincronía y delegación WASM (W3)",
      "tag": "tests",
      "status": "vigente",
      "source": {
        "file": "tests/frontend/wasm.test.mjs",
        "lines": "1-67",
        "symbols": [
          "wasmTests"
        ]
      },
      "related": [
        "wasm-core-module",
        "wasm-loader",
        "wasm-build",
        "wasm-shells",
        "tst-suites"
      ],
      "bullets": [
        "Suite W3 en `tests/frontend/wasm.test.mjs`: 8ª suite de frontend ⇒ total 32 suites (16 physics + 5 render + 8 frontend + 3 integration) + oráculo 12/212.",
        "Integridad del binario: magic `\\0asm`, exports `memory/fw_alloc/fw_call/fw_result_ptr/fw_result_len`, cero imports; `Buffer.from(FRONTEND_WASM_B64, 'base64').equals(dist/frontend.wasm)` detecta cualquier desincronía del payload embebido.",
        "Despacho JSON: `fwCall('hooks.parse', { query: '?probe=5&steps=64&campos=1,-2.5,3&spin=500', cfg })` determinista (probe=5, spin=0.5) y errores explícitos (`keymap.validate` con map null, operación inexistente, op vacía); `deepFreeze` congela en profundidad.",
        "Delegación enforceada por fuente: `hooks.js`, `keymap.js`, `settings.js`, `panel.js` e `input.js` deben importar `./wasm.js` y contener la llamada `fwCall(...)` esperada; además exige `serde_json` en `wasm/frontend/Cargo.toml` y las operaciones clave (`hooks.parse`, `keymap.remap`, `settings.validate`, `panel.applyParam`, `input.buildFrame`) en `wasm/frontend/src/lib.rs`."
      ],
      "tab": "runtime"
    }
  ]
});
