# Plan — Selector Schwarzschild/Kerr, panel de control editable y fix de cámara libre

Fecha: 2026-12-16. Pedido del usuario:
1. Poder escoger entre agujero negro de Schwarzschild y de Kerr.
2. Panel de control para editar keybindings, ver instrucciones y escoger parámetros de la simulación (Schwarzschild/Kerr, etc.).
3. Bug en cámara libre: la nave debe desaparecer de la ecuación; los controles afectan a la cámara y a la nave a la vez, la nave cae al horizonte y la simulación se congela con “cayó dentro del horizonte de sucesos”.

## 1. Diagnóstico del bug de cámara libre
- En `src/main.js` el loop hace `const frame = buildFrame(input)` una sola vez por tick y ese mismo `frame` se pasa a **ambos**:
  - `const commands = toShipCommands(frame)` → propulsores de la nave;
  - `updateCamera(cam, frame, snapShip, ticks * DT_SIM)` → traslación/rotación de cámara.
- Además, en cada tick se calcula `const orient = basisToShipOrient(cam.basis)` y se pasa a `stepSim` aunque `cam.mode === 'free'`; el mouse y las flechas en cámara libre rotan la cámara y también fijan la orientación de la nave. Con WASD/Space en modo libre la nave recibe empuje real, cae en `PHASE_CAPTURED` y el HUD muestra “dentro del horizonte/capturada”; en `PHASE_CAPTURED` el estado de vuelo queda congelado.
- **Causa:** no hay enrutamiento exclusivo de input por modo de cámara; `input.js` produce todos los canales a la vez y `main.js` los aplica a cámara y nave sin condicionar por `cam.mode`.

### Corrección requerida (T22.1, P0)
- Enrutar el input por `cam.mode`:
  - `free`: los comandos de nave deben ser `{}` (cero empuje/orientación); la nave **no se integra ni se captura** mientras la cámara está en libre y su marcador se oculta (“sale de la ecuación”). Opcional: congelar la nave en su último estado seguro y reanudarla al volver a `ship`; el tiempo del disco/animación puede seguir avanzando.
  - `ship`: la cámara solo hace chase/aim; las teclas de traslación libre no mueven la cámara; los comandos de vuelo solo afectan a la nave.
  - Al alternar con `C`, limpiar `heldKeys`/flancons de modo para evitar empuje fantasma; bloquear `cameraToggle` fuera de `PHASE_FLYING` como ya establece `camera.js`.
- Tests puros/regresión: en `free` con W/A/S/D/Space/Shift oprimidos, `ship.pos`, `sim.state.phase` y captura no cambian; el marcador de nave no se proyecta (`data-hud-ship` oculto/0); al volver a `ship` la nave responde de nuevo; `verify`/oráculo intactos.

## 2. Selector Schwarzschild / Kerr
- Estado runtime `bhModel ∈ {'schwarzschild','kerr'}` y `spin ∈ [0, KERR_A_STAR_MAX]` (`a*=0` ⇒ Schwarzschild por rama explícita ya existente; Kerr ⇒ `uSpin=a*`).
- Conectar el selector al `spinMode` vivo del loop (hoy `spinHook`/`KERR_A_STAR` solo se fijan al arranque) y actualizar `horizonR`, `ISCO`, `uSpin` y `data-spin`/`data-bh-model` del canvas sin recargar.
- Presets: `Schwarzschild (a*=0)`, `Kerr a*=0.5`, `Kerr a*=0.9`, `Kerr a*=0.998`, `Kerr a*=0.999` + slider numérico; conservar compatibilidad con `&spin=NNN` para gate/pruebas.
- **Dependencia:** la rama Kerr del shader es actualmente **ecuatorial exacta**; la cobertura 3D completa (θ, constantes de Carter) está en T21.2. Hasta cerrar T21.2, el selector debe advertir/etiquetar que Kerr es válido en vista ecuatorial o coordinarse con T21.2 para no mostrar física incorrecta fuera del plano; no romper el contrato default `a*=0` bit-idéntico del gate.

## 3. Panel de control (UI offline, sin dependencias)
- Abrir/cerrar con tecla configurable (default `F1` o `Tab`, `Esc` cierra) y botón/ícono discreto en overlay; al abrir: liberar pointer lock, pausar simulación o congelar su avance, ignorar input de simulación y hacer focus trap en el panel; al cerrar, limpiar teclas sostenidas.
- Pestañas:
  1. **Controles / Keybindings:** lista de acciones editables (vuelo: adelante/atrás/izq/der/arriba/abajo/freno; cámara libre: mover/rotar; UI: toggle cámara, pausa, confirmar, reiniciar, paneles, lentes, gravedad, overlays, export, mute; presets 1–4). Click en acción → “Presiona una tecla…”, captura `e.code`, `Esc` cancela, detección de conflictos, reset a defaults, persistencia `localStorage` (`alone.keymap.v1`). Validación pura sin DOM.
  2. **Instrucciones:** texto en español de misión/objetivo, diferencias cámara `ship` vs `free`, explicación de toggles de física/lentes/overlays, leyenda de unidades, y tabla de controles generada dinámicamente desde el keymap activo.
  3. **Parámetros:** selector Schwarzschild/Kerr + spin `a*`; masa de display en M☉ (presets 10, Sgr A*, M87*); calidad (SSAA 2×2 on/off, pasos o presets Baja/Media/Alta); toggles iniciales de lentes/gravedad/overlays/bloom si aplica; persistencia `localStorage` (`alone.settings.v1`). Hook/URL `&spin`, `&panel=...` para gate determinista y poder abrir pestaña en test.
- Estética consistente con HUD actual (CSS inline/offline, sin librerías); responsive; accesible (focus, labels, contraste); no afecta el render cuando está cerrado (gates bit-idénticos).
- Separar UI/estado de `hud.js`/`main.js` en módulos puros testeables (`src/keymap.js`, `src/settings.js`) y cablear DOM en `hud.js`/`main.js`.

## 4. Tareas atómicas propuestas (Hito 22)
Cada una ≤3 `src/`, ≤1 test nuevo, ~250 líneas netas, ≤4 lecturas; subdividir si excede.
- **T22.1 — Fix cámara libre (P0):** enrutamiento exclusivo input/modo, nave fuera de la ecuación en `free` (sin empuje/orientación/captura, marcador oculto), limpieza al cambiar modo; tests de regresión; gates verdes.
- **T22.2 — Módulo puro de keymap/settings:** defaults, acciones, validación de conflictos, parseo/serialización, persistencia inyectable; tests puros.
- **T22.3 — Integración de keybindings editables en input:** `input.js`/`main.js` consumen el mapa activo; defaults bit-idénticos al contrato actual; tests.
- **T22.4 — Shell del panel + pestaña Instrucciones:** apertura/cierre con foco y pausa/input-guard, DOM offline, tabla de controles dinámica; tests DOM/gate.
- **T22.5 — Editor de keybindings:** captura de tecla, conflictos, reset, persistencia, reflejo en instrucciones; tests de interacción/estado.
- **T22.6 — Selector Schwarzschild/Kerr + parámetros:** control de modelo y spin conectado en vivo a `uSpin`/horizon/ISCO, masa de display/calidad; `data-bh-model`/`data-spin`; tests y gate con `&panel`/`&spin`; coordinar cobertura 3D Kerr T21.2.
- **T22.7 — Cierre:** pruebas de humo (`verify`, gate 780×580/1080p con panel cerrado bit-idéntico, captura con panel abierto), docs HTML/changelog/EXPANSIONS consumido.

## 5. Criterios de aceptación globales
- En cámara libre la nave no recibe empuje ni se captura; la simulación no se congela por “caer dentro del horizonte” y el usuario puede mover/rotar la cámara libre independientemente.
- Se puede cambiar Schwarzschild ↔ Kerr y `a*` desde el panel sin recargar; default Schwarzschild `a*=0` idéntico al baseline de gates.
- Keybindings editables y persistentes, sin conflictos ni afectar el texto mientras se escribe; instrucciones actualizadas; parámetros persistentes.
- `./verify.sh` y `opencode`/Brave gate verdes; panel cerrado no cambia píxeles; documentación y contractos actualizados; anti reward-hacking intacto.

## 6. Estado de ejecución
- **T22.1 HECHA (2026-12-16).** Fix cámara libre (P0) en `src/main.js` (1 archivo):
  - Enrutamiento exclusivo por `cam.mode`: en `free` no hay `stepSim` (cero
    comandos/orientación/integración/captura — la nave sale de la ecuación);
    `NO_SHIP_COMMANDS` para el start.
  - **Deadlock evitado:** el start step (`phaseCommand: 'start'`) ocurre aunque la
    cámara esté en `free` (primer frame con ticks ≥ 1). Sin esto: toggle C exige
    `PHASE_FLYING` (camera.js), flying exige steps, y steps bloqueados en free ⇒
    el usuario nunca podría salir de free en el arranque (modo inicial = free).
  - Marcador de nave oculto en `free` (`computeShipMarker` → null; cubre loop y sonda).
  - Al cambiar de modo: limpieza de input (heldKeys/pendingEdges/deltas de ratón —
    sin empuje fantasma entre contextos) + `hudT = NaN` (refresh del HUD forzado:
    en free congelado simTime quieto dejaba telemetría rancia de boot).
  - `data-cam` publicado en loop y en el path de sonda (observabilidad gate/test).
  - Tests (`tests/main.test.mjs`, sin archivo nuevo): bloque T22.1 (free con
    W/A/S/D/Space/X/Shift: r/v/fase/flash invariantes, marcador oculto, render
    sigue vivo; retorno a ship: empuje cambia v); bloques pausa y preset
    actualizados — codificaban el bug (vuelo sin C en modo free).
  - Verificación: verify 27 suites + oráculo 12/212 exit 0; gates 780×580 y 1080p
    bit-idénticos al baseline (frac 0.0401/0.0347, disco 0.5382/0.5154); Run 5
    spin ratio 3.58/3.54 intacto.
- Pendientes: T22.2 (módulo puro keymap/settings) → T22.3–T22.6 → T22.7 (cierre).
- **T22.2a HECHA (2026-12-16).** Módulo puro `src/keymap.js` (fuente única de las
  tablas de mapeo):
  - **Inversión de dirección (impuesta por audit A1):** las tablas
    `THRUST_KEYS`/`CAM_KEY_BINDINGS`/`BRAKE_KEYS`/`EDGE_KEYS` se mudaron de
    `input.js` (plataforma según `tests/audit.test.mjs`) a `keymap.js` (puro);
    `input.js` las importa. Un puro no puede importar plataforma, así que el
    plan original ("defaults derivados de input.js") era imposible sin violar A1.
    Sin re-export: `tools/bundle.mjs` sólo admite exports nombrados
    (`export const/function/class`), no `export { ... }`.
  - `KEYMAP_ACTIONS`: 26 entradas UI (kind axis/brake/edge) con ids/labels ES
    únicos y cobertura exacta del default (T22.4/T22.5 las consumirán).
  - `validateKeymap` (estricto: versión, claves conocidas, formas), `findConflicts`
    (código en dos secciones / duplicado en brake), `serializeKeymap`
    (determinista: claves ordenadas), `parseKeymap` (JSON + forma + versión),
    `loadKeymap`/`saveKeymap` (persistencia inyectable best-effort;
    `alone.keymap.v1`; cualquier fallo => default). `DEFAULT_KEYMAP` congelado
    profundamente, derivado de las tablas.
  - Tests: `tests/keymap.test.mjs` nuevo (derivación, acciones, validación,
    conflictos, serialización round-trip, persistencia, congelamiento);
    `tests/input.test.mjs` redirige sus aserciones de tablas a `keymap.js`
    (mismas aserciones, nuevo dueño); `tests/bundle.test.mjs` pin reconocido
    22→23 módulos (`keymap.js` entra al grafo vía `input.js`) — deriva intencional
    reconocerse, no relajación.
  - Verificación: 28 suites + oráculo 12/212 exit 0; gates 780×580 y 1080p
    bit-idénticos al baseline (runtime intacto: mismas tablas congeladas); bundle
    23 módulos.
- **T22.2b HECHA (2026-12-16).** Módulo puro `src/settings.js` + presets en
  `src/config.js` (A4):
  - Schema v1: `bhModel` ('schwarzschild'|'kerr'), `spin` a* ∈ [0,
    `KERR_A_STAR_MAX`] con **invariante cruzado** `schwarzschild` ⇒ spin === 0
    (el selector Schwarzschild significa a*=0, rama explícita existente),
    `massSun` de display (default 1 = contrato HUD vigente `geomToKm(r, 1)`;
    los presets 10/Sgr A*/M87* son sugerencias de UI para T22.6, no el default),
    `quality` ('baja'|'media'|'alta'; **media = default del gate**: RENDER_STEPS
    384 pasos + SSAA 1 — bit-idéntico), `toggles` iniciales {lens: true, grav:
    true, overlays: false} (claves cerradas).
  - API espejo de keymap.js: `validateSettings` (forma/rangos/claves
    desconocidas), `qualityPresetById`, `serializeSettings` (determinista,
    orden fijo), `parseSettings` (JSON+forma+versión, congelado),
    `loadSettings`/`saveSettings` (best-effort, `alone.settings.v1`, cualquier
    fallo => default). `DEFAULT_SETTINGS` congelado profundamente.
  - `config.js`: `QUALITY_PRESETS` (baja 192/aa1, media 384/aa1, alta 512/aa2),
    `MASS_PRESETS` (estelar-10, sgr-a 4.3e6, m87 6.5e9), `DISPLAY_MASS_SUN = 1`.
    Constantes inertes: nada las consume aún (T22.6 cablea) — dist +21 líneas.
  - `settings.js` **no entra al grafo del bundle** (sin importadores): bundle
    sigue 23 módulos; pin de bundle.test intacto.
  - Tests: `tests/settings.test.mjs` nuevo (7 bloques: defaults+congelamiento,
    BH_MODELS, validación con 22 casos malos + 3 buenos frontera, serialización
    round-trip/estricta, persistencia best-effort, contrato QUALITY_PRESETS
    (media == valores del gate), contrato MASS_PRESETS).
  - Verificación: 29 suites + oráculo 12/212 exit 0; gates 780×580 y 1080p
    bit-idénticos al baseline; bundle 23 módulos.
- Pendientes: T22.3 (integración keybindings en input) → T22.4–T22.6 → T22.7 (cierre).

### T22.3 — Integración del keymap activo en input (HECHA 2026-12-16)
- `src/input.js`: `createInput(keymap = DEFAULT_KEYMAP)` valida forma
  (`validateKeymap`) Y conflictos (`findConflicts`) en la construcción — un mapa
  inválido/conflictivo nunca llega al runtime (throw con lista de códigos). El
  estado porta `map` (default = misma referencia congelada de `DEFAULT_KEYMAP`).
  `keyPress` encola flancos desde `input.map.edges`; `buildFrame` rutea ejes
  desde `input.map.axes` (unificación thrust+cam: el default fusiona ambas
  tablas con códigos disjuntos => resultados idénticos a las dos búsquedas
  separadas previas) y freno desde `input.map.brake`. `assertMap` fail-fast en
  keyPress/buildFrame para estados artesanales sin mapa.
- `src/keymap.js` (endurecimiento): `loadKeymap` descarta mapas persistidos con
  conflictos (=> DEFAULT_KEYMAP; el arranque no puede morir por storage);
  `saveKeymap` lanza si el mapa tiene conflictos (resolver antes de persistir).
- `src/main.js`: `createInput(loadKeymap(window.localStorage))` — best-effort;
  storage vacío/corrupto en gates => DEFAULT_KEYMAP => bit-idéntico.
- Tests: bloque T22.3 en `tests/input.test.mjs` (default por referencia; custom
  con W=>camYaw, I=>adelante, B=>freno, V=>cameraToggle: enrutamiento completo,
  ShiftLeft/C inertes; conflictos/versión inválida => throw; artesanal sin mapa
  => fail-fast). Bug propio corregido durante la corrida: aserción de thrust
  contra un frame donde la tecla de empuje custom ya estaba oprimida.
- Verificación: 29 suites + oráculo 12/212 exit 0; gates 780×580 y 1080p
  bit-idénticos; bundle 23 módulos (keymap.js ya estaba en el grafo).

### T22.4 — Shell del panel + Instrucciones (subdividida)
El alcance completo (~410 netas: panel.js puro + createPanel DOM en hud.js +
cableado main.js + tests) excede ~250 => subdivisión reconocida en PLAN.md:
- **T22.4a** (HECHA 2026-12-16): módulo puro `src/panel.js` + tests.
- **T22.4b** (pendiente): shell DOM (`createPanel(doc)` en `hud.js`) + cableado
  `main.js` (flanco F1, guard del loop, `data-panel`) + gates.

### T22.4a — Módulo puro panel.js (HECHA 2026-12-16)
- `src/panel.js` (puro, A1): `PANEL_TABS` ('controles'|'instrucciones'|'parametros')
  + `PANEL_TAB_LABELS` ES; `keyName(code)` determinista (tabla cerrada: letras,
  dígitos, F1–F12, especiales con nombres ES — Espacio/Mayús/Intro/flechas —;
  fallback quita prefijos Key/Digit/Arrow/Numpad; fail-fast code vacío/no-string);
  `buildControlsTable(map)` derivada del keymap activo: una fila por
  KEYMAP_ACTIONS con teclas actuales resueltas (axis por axis+sign, brake por
  lista, edge por acción), nombres unidos ' / ', sin binding => '—' (bound false),
  categorías vuelo/cámara/ui derivadas del id; `buildInstructions()` 4 secciones
  ES congeladas cacheadas (misión, cámaras ship/free, toggles/comparaciones,
  unidades geométricas↔display).
- Contrato: acción `panel` (id 'panel', label 'Panel de control', edge F1 =>
  'panelToggle') en KEYMAP_ACTIONS (27) + `F1: 'panelToggle'` en EDGE_KEYS +
  campo `panelToggle` en el frame de input.js. Aditivo: ningún test pinea la
  forma exacta del frame ni el conteo de acciones; cobertura del default
  preservada (EDGE_KEYS deriva DEFAULT_KEYMAP y EDGE_ACTIONS).
- `tests/panel.test.mjs` nuevo (5 bloques: pestañas; keyName tabla/fallback/
  fail-fast; tabla default completa 27 filas toda enlazada + categorías 7/4/16 +
  filas concretas W/↑/Shift/Intro/F1; custom con reasignación W→Q y export sin
  binding '—' + inválidos throw; instrucciones congeladas/deterministas/temáticas).
- Verificación: 30 suites + oráculo 12/212 exit 0; gates 780×580 y 1080p
  bit-idénticos; bundle 23 módulos (panel.js sin importadores aún — T22.4b).
- Pendientes: T22.4b (DOM + cableado) → T22.5–T22.7.

### T22.4b — Shell DOM + cableado (HECHA 2026-12-16)
- `src/hud.js` += `createPanel(doc, map = DEFAULT_KEYMAP)` (capa plataforma; el
  contenido/mismo es puro — panel.js): root `#control-panel` (overlay fixed,
  `data-panel`, tabindex -1, oculto por defecto) + box centrado; cabecera con
  título y botón × (`data-panel-close`); barra de 3 pestañas (`data-panel-tab`,
  click → showTab, aria-selected) con un panel por pestaña (`data-panel-pane`):
  Controles = una fila `data-panel-row=<id>` por acción de buildControlsTable(map)
  (reasignadas reflejadas, sin binding => '—'); Instrucciones = secciones
  `data-panel-section` (título+cuerpo de buildInstructions()); Parámetros =
  snapshot de lectura del contrato vigente (edición en vivo: T22.6). API:
  open/close/toggle (idempotentes), isOpen, getActiveTab, showTab (fail-fast
  pestaña desconocida); botón discreto `data-panel-toggle` ('Panel (F1)',
  abajo-derecha, zIndex 21) montado en body junto al root. Fail-fast: documento
  inválido / mapa inválido (validateKeymap vía buildControlsTable).
- `src/main.js`: import createPanel; bloque de cableado tras createInput —
  `panel = createPanel(document, input.map)`, `data-panel='0'` inicial,
  `togglePanel()` (conmuta + publica data-panel + `document.exitPointerLock`
  guardado al abrir + limpia heldKeys/pendingEdges/mouseDX/DY + hudT=NaN);
  listener ÚNICO de keydown: Esc cuando el panel está abierto => togglePanel y
  return (sin keyPress); abierto, el guard del loop (tras buildFrame) limpia
  input residual, drena `last = now`, reencola rAF y retorna —sin ticks, cámara
  ni render (el canvas conserva el último frame bajo el overlay)—.
- Tests (sin archivo nuevo): `hud.test.mjs` bloque T22.4b (montaje root+botón,
  estado inicial, 3 pestañas+paneles, tabla 27 filas == KEYMAP_ACTIONS con
  texto `label: keys`, secciones, snapshot, open/close/toggle idempotentes,
  clicks de botón discreto/pestaña/×, showTab throw, custom map W→Q reflejado,
  fail-fast doc/mapa) + stub ampliado (listeners/addEventListener, findByAttr).
  `main.test.mjs` bloque T22.4b (F1 abre => data-panel=1 + overlay visible +
  t_mission congelada + drawArrays sin incrementos con W sostenida; Esc cierra
  => data-panel=0 + reanuda sin empuje fantasma) + makeStubEl ampliado.
  `bundle.test.mjs`: pin 23→24 (panel.js entra al grafo vía hud.js; ids
  ordenados + comentario).
- Verificación: verify 30 suites + oráculo 12/212 exit 0; gates 780×580
  frac=0.0401 borde [324,455] disco=0.5382 y 1080p frac=0.0347 borde
  [819,1100] disco=0.5154 — bit-idénticos (panel montado y cerrado no toca el
  canvas); bundle 24 módulos.
- Pendientes: T22.5 (editor keybindings) → T22.6 (selector BH/params) → T22.7.

### T22.5 — Editor de keybindings (HECHA 2026-12-16)
- `src/keymap.js` += `remapBinding(map, actionId, code)` (puro): map NUEVO
  congelado (original intacto); semántica por kind — axis: la acción queda
  enlazada SOLO a `code` (se retiran los códigos del par axis+sign y el destino
  si portaba otro binding); brake: lista=[code]; edge: `code` pasa a portar la
  acción (si portaba otra, esa acción se queda sin ese código). Fail-fast:
  acción/código inválidos o conflicto resultante (findConflicts) => throw.
- `src/hud.js` createPanel += editor: filas de Controles clicables
  (`startCapture(id)` => `data-capturing` en la fila + línea de estado
  `data-panel-status` «Presiona una tecla para «label»… (Esc cancela)»),
  `captureKey(code)` (Escape cancela; resto => remapBinding: éxito => refresh
  de filas + `cancelCapture` + `hooks.onRebind(next)`; conflicto => mensaje en
  la línea de estado y la captura SIGUE viva), botón `data-panel-reset`
  («Restablecer defaults» => DEFAULT_KEYMAP + refresh + `hooks.onReset`),
  API += startCapture/cancelCapture/captureKey/isCapturing/getCurrentMap;
  firma `createPanel(doc, map, hooks)` con fail-fast de hooks.
- `src/main.js`: `applyKeymap(map)` (swap atómico `input.map` —propiedad
  escribible del state de createInput, mapa validado en el origen— + limpieza
  heldKeys/pendingEdges/deltas + `saveKeymap(window.localStorage, map)`
  best-effort + hudT=NaN) cableado como onRebind/onReset; listener keydown:
  `panel.isCapturing()` enruta la tecla a `captureKey` ANTES que al input de
  simulación (Esc cancela captura; Esc-cierra solo con panel abierto y sin
  captura).
- Tests (sin archivo nuevo): keymap.test bloque remapBinding (edge F1→KeyJ con
  original intacto, axis W→Q gemela intacta, axis a código ocupado, brake,
  conflicto edge→axes/brake, acción/código inválidos, no-op propio, round-trip
  serialize/parse); hud.test editor (captura/cancela/éxito con fila+onRebind/
  conflicto vivo/reset/no-op/fail-fast hooks); main.test vivo (F1 abre, click
  fila, KeyJ reasigna —fila ': J'—, F1 deja de conmutar, KeyJ abre, Esc cierra);
  stubs += removeAttribute.
- Verificación: verify 30 suites + oráculo 12/212 exit 0; gates 780×580
  frac=0.0401 borde [324,455] disco=0.5382 y 1080p frac=0.0347 borde
  [819,1100] disco=0.5154 — bit-idénticos; bundle 24 módulos (sin cambios de
  grafo: keymap.js ya estaba).
- Pendientes: T22.6 (selector BH/params) → T22.7 (cierre).

### T22.6a — Modelo puro de parámetros (HECHA 2026-12-16)
Subdivisión de T22.6 commitada antes (42d5162): excedía ≤3 src/≤250 líneas
(panel.js+hud.js+main.js+hooks.js+calidad viva con recreación de FBO+sync masa).

- `src/panel.js` += T22.6a (1 src; imports puros settings.js/units.js/config.js):
  - `SPIN_PRESETS`: anclajes 0/0.5/0.9/0.998/`KERR_A_STAR_MAX` (tope derivado
    de config, label con el valor formateado — sin magic number duplicado).
  - `buildParamsPanel(settings)`: descripción CONGELADA y determinista de la
    pestaña Parámetros — models (BH_MODELS + labels ES), spin (presets + min 0/
    max KERR_A_STAR_MAX/step 0.001 = semántica &spin=NNN/value), masses
    (units.js canónica: id/label/mSolar/distKpc), qualities (config.js:
    id/label/steps/aa), values vigentes y snapshot de lectura; fail-fast
    validateSettings (calidad inválida incluida).
  - `applyParam(settings, id, value)`: PURO — settings nuevo congelado que pasa
    validateSettings; original intacto. bhModel ⇒ sch fuerza spin 0 (invariante
    cruzado); spin clampeado [0, MAX] + redondeo 3 dec, >0 con sch conmuta a
    kerr en el mismo paso (invariante conservada por construcción); massSun
    finito >0 sin tope; quality ∈ QUALITY_PRESETS; id/tipo/rango inválidos =>
    throw. Toggles/version preservados (spread shallow).
- Tests (sin archivo nuevo): `panel.test.mjs` bloques 6–7 — descripción
  completa (ids/order/campos, media=384 pasos SSAA 1), determinismo (dos
  llamadas deepEqual), fail-fast; applyParam: kerr↔sch con invariante, auto-
  conmutación spin>0, clamp sup/inf, redondeo 0.9994→0.999, massSun/quality
  inválidos, id desconocido, original no mutado, resultado congelado+válido.
- `bundle.test.mjs`: pin 24→25 — `settings.js` entra al grafo del bundle vía
  panel.js (inerte en runtime: nadie llama buildParamsPanel/applyParam hasta
  T22.6b; el runtime no cambia => gates bit-idénticos).
- Verificación: verify 30 suites + oráculo 12/212 exit 0; gates 780×580
  frac=0.0401 borde [324,455] disco=0.5382 y 1080p frac=0.0347 borde
  [819,1100] disco=0.5154 — bit-idénticos; Run 5 spin ratio 3.58/3.54;
  bundle 25 módulos.
- Pendientes: T22.6b (DOM+cableado vivo) → T22.7 (cierre).

### T22.6b — DOM + cableado en vivo (HECHA 2026-12-16)
- `src/hooks.js`: hook `&panel=1` (14 hooks del gate): abre el overlay al
  arranque (captura del gate con panel visible; el loop lo congela — guard
  T22.4b). null/0 = cerrado (default, gates bit-idénticos).
- `src/hud.js`:
  - `createHud` += `setMassPresetById(id)`: sincroniza el selector de masa con
    un preset por id (id desconocido => false, no muta). Lo consume main.js.
  - `createPanel` pestaña Parámetros INTERACTIVA cuando el cableador aporta
    `getSettings` (hooks += getSettings/onParam con fail-fast): snapshot
    `data-panel-params-snapshot`, modelos `data-panel-param/value`, slider a*
    `data-panel-spin` (min/max/step del contrato) + 5 presets
    `data-panel-spin-preset`, 3 masas `data-panel-mass` (units.js canónica),
    3 calidades `data-panel-quality` (config.js); clicks emiten
    `onParam(id, valor)`; `refreshParams()` refleja snapshot/slider/marcas
    `data-active` del settings vigente. Sin `getSettings` => snapshot estático
    (compat T22.4b/T22.5). API += refreshParams.
- `src/main.js`:
  - Estado `settings = loadSettings(window.localStorage)`. Prioridad de
    arranque: hooks URL (`&spin`/`&steps` explícitos/`&aa`) > persistencia >
    default. `stepsValue`/`aaScale` const→let (default = calidad del ajuste);
    `spinMode` desde `settings.spin`; `data-bh-model` = modelo EFECTIVO
    derivado de a* (a*=0 => Schwarzschild exacta).
  - `applySceneScale(next)`: resizeFramebuffer IN SITU del FBO de escena +
    `composePipeline.use()` + `uSceneTexel`/`uAA` (se fijan una sola vez; el
    compose por frame sólo enlaza texturas).
  - **Fix resize (bug preexistente):** el handler de ventana redimensionaba
    `fboScene` sin `aaScale` (`frameSize` no lo incluye) => perdía el SSAA al
    redimensionar; invisible al gate (ventana fija). Corregido quirúrgicamente.
  - Panel hooks `getSettings`/`onParam`: applyParam => publica data-spin/
    data-bh-model + stepsValue + applySceneScale + sync masa HUD (si coincide
    preset) + `saveSettings` best-effort + `panel.refreshParams()`. Una edición
    del panel manda sobre el hook URL inicial (acción explícita del usuario).
    Throw de applyParam => no-op (controles acotados).
  - `&panel=1`: `panel.open()` + `data-panel=1` al arranque.
- Tests (sin archivo nuevo): `main.test.mjs` — stub `localStorage` (Map) en
  runMain + bloque T22.6b: &panel=1 abre al arranque; preset a*=0.9 =>
  data-spin 0.9 + data-bh-model kerr + persistencia JSON; modelo
  schwarzschild => spin 0 (invariante); masa sgra => HUD /Sgr A*/ + mSolar
  4.3e6; calidad alta => texImage2D 2560×1440 (FBO 2× con canvas 1280×720);
  run default: panel cerrado + store vacío. `hud.test.mjs` — parámetros en vivo
  (controles construidos, emissions deepEqual, refreshParams marcas/slider/
  snapshot, masa 1 M☉ sin marca, modo estático, fail-fast hooks) +
  setMassPresetById (válidos/inválido).
- Verificación: verify 30 suites + oráculo 12/212 exit 0; gates 780×580
  frac=0.0401 borde [324,455] disco=0.5382 y 1080p frac=0.0347 borde
  [819,1100] disco=0.5154 — bit-idénticos; Run 5 spin ratio 3.58/3.54;
  `?panel=1` en Brave: data-panel=1 (root+canvas), box/snapshot/5 presets en
  DOM, 0 errores (solo INFO "GPU stall due to ReadPixels" del driver GL,
  presente también en run normal); bundle 25 módulos (sin deriva de grafo).
- Límites documentados: sync masa unidireccional (panel => settings => HUD;
  el cycler del HUD sigue display-only, write-back = refinamiento futuro);
  overlays ISCO/fotones spin-aware => T21.2.
- Pendientes: T22.7 (cierre).

### T22.7 — Cierre Hito 22 (HECHA 2026-12-16)
- **Humo:** verify 30 suites + oráculo 12/212 (heredado de T22.1b — T22.7 no
  toca src); gates 780×580 frac=0.0401 borde [324,455] disco=0.5382 y 1080p
  frac=0.0347 borde [819,1100] disco=0.5154 bit-idénticos; captura con panel
  abierto `?panel=1` post-T22.1b: data-panel=1 + box/snapshot en DOM, 0 errores
  de consola.
- **Docs (vía `@general`, solo `docs/data-*.js` + `changelog.js`):**
  - `data-platform.js`: 8 ítems nuevos — `plat-keymap-module` (T22.2a),
    `plat-settings-module` (T22.2b), `plat-panel-module` (T22.4a),
    `plat-input-keymap` (T22.3), `plat-main-free-cam` (T22.1),
    `plat-main-visual-time` (T22.1b/U1), `plat-panel-dom` (T22.4b),
    `plat-panel-live` (T22.5/T22.6a/b, con límites: sync masa unidireccional,
    overlays spin-aware ⇒ T21.2, Kerr ecuatorial-exacto, diskEmit g
    Schwarzschild ⇒ phys-kerr-d1); actualizados loop/input/hud/hooks (14 hooks).
  - `data-core.js`: conteos 25 módulos (16 puros + 9 plataforma) / 30 suites /
    14 hooks / 23 uniforms / 26 acciones.
  - `changelog.js`: `chg-hito22` (18 refs a ítems).
  - `data-physics.js`: sin cambios (Hito 22 no altera física).
- **Gate docs:** `node --check` OK; DOC_VERIFY 103 ítems/9 secciones/23
  changelogs 0 dup/0 refs rotas (harness vm recreado en
  `/tmp/opencode/docverify.mjs` — el de T20.5 se perdió con /tmp); Brave
  `file://`: `#changelog` renderiza chg-hito22, `#sec-platform` renderiza los
  8 ítems nuevos; 0 errores de consola.
- **EXPANSIONS §10 consumido:** marcadores CERRADO/CONSUMIDO con hashes
  (T22.1 b5132b1 · T22.1b 3cbcf8e · T22.2a 7ae21b1 · T22.2b a9f26fd · T22.3
  fce33e8 · T22.4a f494fca · T22.4b 572eef7 · T22.5 fb3f08c · T22.6a 64775b4 ·
  T22.6b 67e84a5 · cleanup 68347b6 · subdivisión 42d5162). Desviación acotada
  anotada: toggles lentes/grav/overlays no se duplican como controles del panel
  (quedan teclas F/L/O + data-lens/data-grav/data-overlay; el plan los marcaba
  "si aplica") — refinamiento opcional futuro.
- **B17 (U1) archivado** en `docs/bugs-cerrados.md`.
- **Nota de verificación:** la prueba de píxeles del giro del disco (screenshots
  con budgets virtuales distintos) quedó inconclusa por carga del sistema
  (load ~10; swiftshader agota timeouts) — la evidencia contractual es la suite
  vm sobre el bundle real (uTime progresa/tope/pausa/sonda/regresión elapsed
  negativo) + loop limpio en navegador real.
- **HITO 22 CERRADO.** Siguiente cola: EXPANSIONS §9 (T21.1/T21.2/T21.5
  veracidad física) → §8 GRMHD Hito 18 → §7.5–§7.9 refinamientos.
