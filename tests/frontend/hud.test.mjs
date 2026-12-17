// Tests T4.4: HUD en pantalla (src/hud.js, capa DOM con stub).
// CA: (1) createHud valida el documento (fail-fast); (2) update(t) refleja los
// valores de telemetry — formato por campo (r en r_s + km, v en c, 1+z con
// clamp a HUD_Z_CLAMP, dilatación, tidal exponencial, combustible / FUEL_MAX_KG,
// tiempos en segundos via units.js); (3) pantallas conmutan con la fase
// (boot visible con título ALONE, flying oculta, captured con estadísticas
// finales); (4) validación estricta del DTO (campos no finitos / fase
// desconocida lanzan); (5) integración real: el DTO de telemetry(createSim)
// alimenta update sin error (contrato telemetry <-> hud).
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHud, createPanel, dangerInfo, projectCircle, scaleBarData, OVERLAY_CIRCLES, pointerProbe } from '../../src/frontend/hud.js';
import { DEFAULT_KEYMAP, KEYMAP_ACTIONS } from '../../src/frontend/keymap.js';
import { PANEL_TABS, PANEL_TAB_LABELS, buildControlsTable, buildInstructions, applyParam } from '../../src/frontend/panel.js';
import { DEFAULT_SETTINGS } from '../../src/frontend/settings.js';
import { RS, FUEL_MAX_KG, HUD_Z_CLAMP, DEFAULT_SEED, PHOTON_SPHERE, ISCO, M, CAM_POS, DISK_INNER_R, DISK_T_PEAK, RENDER_FOCAL } from '../../src/physics/config.js';
import { cameraBasis } from '../../src/render/render.js';
import { diskOmegaKerr, diskGFactorKerr } from '../../src/physics/kerr.js';
import { createSim, stepSim, telemetry } from '../../src/physics/sim.js';

// Stub DOM mínimo homólogo al de main.test.mjs: elementos con attrs/style/
// children/textContent navegables desde el root.
function makeStubDoc() {
  const makeEl = () => ({
    style: {},
    children: [],
    attrs: {},
    listeners: {},
    textContent: '',
    setAttribute(name, value) { this.attrs[name] = String(value); },
    removeAttribute(name) { delete this.attrs[name]; },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  });
  const body = makeEl();
  return { body, createElement: makeEl };
}

// Recorre el árbol y devuelve el primer elemento con attrs[name]=value.
function findByAttr(root, name, value) {
  if (root.attrs && root.attrs[name] === value) return root;
  for (const c of root.children) {
    const hit = findByAttr(c, name, value);
    if (hit !== null) return hit;
  }
  return null;
}

// Recorre el árbol y devuelve el primer elemento con attrs[data-hud-field]=name.
function findField(root, name) {
  if (root.attrs && root.attrs['data-hud-field'] === name) return root;
  for (const c of root.children) {
    const hit = findField(c, name);
    if (hit !== null) return hit;
  }
  return null;
}

// Panel de física (data-hud-phys=panel).
function findPhys(root) {
  if (root.attrs && root.attrs['data-hud-phys'] === 'panel') return root;
  for (const c of root.children) {
    const hit = findPhys(c);
    if (hit !== null) return hit;
  }
  return null;
}

// Selector de masa (data-hud-mass=selector, T15.3).
function findMass(root) {
  if (root.attrs && root.attrs['data-hud-mass'] === 'selector') return root;
  for (const c of root.children) {
    const hit = findMass(c);
    if (hit !== null) return hit;
  }
  return null;
}

// Elemento del overlay de pantalla (data-hud-screen=title/body).
function findScreen(root, name) {
  if (root.attrs && root.attrs['data-hud-screen'] === name) return root;
  for (const c of root.children) {
    const hit = findScreen(c, name);
    if (hit !== null) return hit;
  }
  return null;
}

// DTO de telemetry con valores arbitrarios (contrato idéntico al real).
function fakeTelemetry(over = {}) {
  return {
    r: 10 * RS, v: 0.25, z_grav: 0.1, dilation: 0.9487, tidal: 2e-3,
    fuel: 372.5, phase: 'flying', missionTime: 12.5, properTime: 11.75,
    // Constantes del movimiento (T12.3b): r = 20M en circular → L_circ = √(400/17), Ẽ = 18/√340.
    L: Math.sqrt(400 / 17), energy: 18 / Math.sqrt(340),
    ...over,
  };
}

test('hud: createHud valida el documento', () => {
  assert.throws(() => createHud(null), /documento inválido/);
  assert.throws(() => createHud({}), /documento inválido/);
  assert.throws(() => createHud({ createElement: () => ({}), body: null }), /documento inválido/);
});

test('hud: update refleja los valores de telemetry (formato por campo)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  assert.equal(hud.root.attrs.id, 'hud');
  assert.ok(doc.body.children.includes(hud.root), 'root montado en body');

  hud.update(fakeTelemetry());
  const field = (name) => {
    const el = findField(hud.root, name);
    assert.ok(el !== null, `campo ${name} presente`);
    return el.textContent;
  };
  // r en r_s + km (M = 1 masa solar): 10 rs => 10·RS = 29.53 km (rs⊙ ≈ 2.95 km).
  assert.match(field('r'), /^r\s+10\.000 rs/);
  assert.match(field('r'), /\d+\.\d{2} km\)$/);
  assert.equal(field('phase'), 'phase    flying');
  assert.equal(field('v'), 'v        0.2500 c');
  assert.equal(field('1+z'), '1+z      0.1000');
  assert.equal(field('dilation'), 'dilation 0.9487');
  assert.equal(field('tidal'), 'tidal    2.00e-3');
  assert.equal(field('fuel'), `fuel     372.5 / ${FUEL_MAX_KG} kg`);
  assert.match(field('t_mission'), /\d+\.\d{3} (s|ms|µs|ns)$/);
  assert.match(field('t_proper'), /\d+\.\d{3} (s|ms|µs|ns)$/);
  // Unidades adaptativas: tiempos geométricos en escala ns/µs no colapsan
  // a "0.000 s" (1 M⊙ ≈ 4.93 µs en unidades geométricas).
  hud.update(fakeTelemetry({ missionTime: 1e-3, properTime: 0.5 }));
  assert.match(field('t_mission'), / ns$/);
  assert.match(field('t_proper'), / µs$/);
  // Cero exacto: formato plano, sin notación exponencial.
  hud.update(fakeTelemetry({ missionTime: 0, properTime: 0 }));
  assert.equal(field('t_mission'), 't_mission0.000 s');
  assert.equal(field('t_proper'), 't_proper 0.000 s');
});

test('hud: z_grav se clampea a HUD_Z_CLAMP (nunca infinito en pantalla)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  hud.update(fakeTelemetry({ z_grav: 1e9 }));
  const zEl = findField(hud.root, '1+z');
  assert.equal(zEl.textContent, `1+z      ${HUD_Z_CLAMP.toFixed(4)}`);
});

test('hud: pantallas conmutan con la fase', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);

  // boot: overlay visible con título ALONE y prompt ENTER.
  hud.update(fakeTelemetry({ phase: 'boot' }));
  const title = findScreen(hud.root, 'title');
  const body = findScreen(hud.root, 'body');
  assert.equal(title.textContent, 'ALONE');
  assert.match(body.textContent, /PULSE ENTER/);
  // El overlay es el hijo de root que contiene los elements data-hud-screen.
  const screenBox = hud.root.children
    .find((c) => c.children.some((g) => g.attrs['data-hud-screen'] !== undefined));
  assert.ok(screenBox !== undefined, 'overlay presente en root');
  assert.equal(screenBox.style.display, 'block');

  // flying: overlay oculto.
  hud.update(fakeTelemetry({ phase: 'flying' }));
  assert.equal(screenBox.style.display, 'none');

  // captured: overlay con título + estadísticas finales.
  hud.update(fakeTelemetry({ phase: 'captured', r: RS, v: 0.9, missionTime: 60, properTime: 8 }));
  assert.equal(screenBox.style.display, 'block');
  assert.equal(title.textContent, 'NAVE CAPTURADA');
  assert.match(body.textContent, /1\.000 rs/);
  assert.match(body.textContent, /0\.9000 c/);
  assert.match(body.textContent, /combustible/);
  // T5.3c: last message completo (1+z clampeado + tidal exponencial).
  assert.match(body.textContent, /1\+z \d+\.\d{4}/);
  assert.match(body.textContent, /tidal \d+\.\d{2}e[+-]\d+/);
});

test('hud: DTO inválido lanza (fail-fast)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  assert.throws(() => hud.update(null), /telemetry inválida/);
  assert.throws(() => hud.update(fakeTelemetry({ r: Number.NaN })), /telemetry\.r no finito/);
  assert.throws(() => hud.update(fakeTelemetry({ fuel: Infinity })), /telemetry\.fuel no finito/);
  assert.throws(() => hud.update(fakeTelemetry({ phase: 'exploded' })), /phase desconocida/);
});

test('hud: sincronía tabla↔validación — quitar una clave DTO derivada lanza (B8/T6.3c)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  // Claves finitas DERIVADAS de FIELD_SPECS (contrato B8): la validación ya
  // no es una lista suelta — quitar cualquiera del DTO debe romper update.
  // Si se añade un campo a la tabla sin su clave DTO, este test lo pinta.
  for (const key of ['r', 'v', 'z_grav', 'dilation', 'tidal', 'fuel', 'missionTime', 'properTime']) {
    const tel = fakeTelemetry();
    delete tel[key];
    assert.throws(
      () => hud.update(tel),
      new RegExp(`telemetry\\.${key} no finito`),
      `falta la clave ${key} en el DTO y update no lanzó`,
    );
  }
});

test('hud: label de preset opcional (T5.1b)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const presetText = () => findField(hud.root, 'preset').textContent;
  // Sin label (ausente, null o undefined): campo presente con '—'.
  hud.update(fakeTelemetry());
  assert.equal(presetText(), 'preset   —');
  hud.update(fakeTelemetry(), null);
  assert.equal(presetText(), 'preset   —');
  // Con label: nombre visible (alineación padEnd como el resto del panel).
  hud.update(fakeTelemetry(), 'ELÍPTICA e=0.5');
  assert.equal(presetText(), 'preset   ELÍPTICA e=0.5');
  // Limpieza posterior (reinício pasa null).
  hud.update(fakeTelemetry(), 'CAÍDA RADIAL 20rs');
  hud.update(fakeTelemetry(), null);
  assert.equal(presetText(), 'preset   —');
  // Fail-fast: string vacío o no string.
  assert.throws(() => hud.update(fakeTelemetry(), ''), /label/);
  assert.throws(() => hud.update(fakeTelemetry(), 42), /label/);
});

test('hud: integración real — telemetry(createSim/stepSim) alimenta update', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  // boot real: overlay visible, panel inicializado.
  let sim = createSim(DEFAULT_SEED);
  hud.update(telemetry(sim));
  assert.equal(findScreen(hud.root, 'title').textContent, 'ALONE');
  const tProperBefore = findField(hud.root, 't_proper').textContent;
  // flying real: tick de arranque + coasting gravitatorio (sin empuje: la
  // dirección de thrustForward es convención de orient; el coasting valida el
  // cableado DTO real -> HUD sin depender de ella).
  sim = stepSim(sim, { commands: {}, phaseCommand: 'start' });
  for (let i = 0; i < 600; i += 1) sim = stepSim(sim, { commands: {} });
  hud.update(telemetry(sim));
  assert.equal(findField(hud.root, 'phase').textContent, 'phase    flying');
  assert.notEqual(findField(hud.root, 't_proper').textContent, tProperBefore,
    'proper time avance y se refleje en el HUD');
  assert.match(findField(hud.root, 'fuel').textContent,
    new RegExp(`^fuel     \\d+\\.\\d / ${FUEL_MAX_KG} kg$`));
});

test('hud: panel de física (T5.5) — oculto por defecto, guías desde config, fail-fast', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const findPhys = (root) => {
    if (root.attrs && root.attrs['data-hud-phys'] === 'panel') return root;
    for (const c of root.children) {
      const hit = findPhys(c);
      if (hit !== null) return hit;
    }
    return null;
  };
  const phys = findPhys(hud.root);
  assert.ok(phys !== null, 'panel de física montado');
  // Oculto por defecto (sin tercer argumento; compatibilidad hacia atrás).
  hud.update(fakeTelemetry({ phase: 'flying' }));
  assert.equal(phys.style.display, 'none');
  // physics=true: visible con las guías de config.js (horizonte 1 rs,
  // fotones 1.5 rs, ISCO 3 rs) + r actual + ratios + zona.
  hud.update(fakeTelemetry({ phase: 'flying', r: 10 * RS }), null, true);
  assert.equal(phys.style.display, 'block');
  assert.match(phys.textContent, /horizonte\s+1\.000 rs/);
  assert.match(phys.textContent, /fotones\s+1\.500 rs/);
  assert.match(phys.textContent, /ISCO\s+3\.000 rs/);
  assert.match(phys.textContent, /r actual\s+10\.000 rs/);
  assert.match(phys.textContent, /×horizonte\s+×10\.00/);
  assert.match(phys.textContent, /×fotones\s+×6\.67/);
  assert.match(phys.textContent, /×ISCO\s+×3\.33/);
  assert.match(phys.textContent, /zona\s+fuera del ISCO/);
  // Regiones: dentro del horizonte (r < RS) y entre fotones e ISCO (3M ≤ r < 6M).
  hud.update(fakeTelemetry({ phase: 'flying', r: RS / 2 }), null, true);
  assert.match(phys.textContent, /zona\s+dentro del horizonte/);
  hud.update(fakeTelemetry({ phase: 'flying', r: 2 * RS }), null, true);
  assert.match(phys.textContent, /zona\s+fotones–ISCO/);
  // Ocultar de nuevo (conmutación determinista).
  hud.update(fakeTelemetry({ phase: 'flying' }), null, false);
  assert.equal(phys.style.display, 'none');
  // Fail-fast: tercer argumento no booleano (null incluido).
  assert.throws(() => hud.update(fakeTelemetry(), null, 'x'), /booleano/);
  assert.throws(() => hud.update(fakeTelemetry(), null, 1), /booleano/);
  assert.throws(() => hud.update(fakeTelemetry(), null, null), /booleano/);
});

// T12.1 (C3): badge de zona pedagógico — dangerInfo puro + DOM data-hud-danger.
function findDanger(root) {
  if (root.attrs && root.attrs['data-hud-danger'] === 'badge') return root;
  for (const c of root.children) {
    const hit = findDanger(c);
    if (hit !== null) return hit;
  }
  return null;
}

test('hud: dangerInfo — niveles y fronteras exactas (C3/T12.1)', () => {
  assert.equal(dangerInfo(fakeTelemetry({ r: 10 * RS })).level, 0);
  assert.equal(dangerInfo(fakeTelemetry({ r: ISCO })).level, 0, 'r = ISCO exacto: estable');
  assert.equal(dangerInfo(fakeTelemetry({ r: ISCO - 1e-9 })).level, 1, 'bajo ISCO: inestable');
  assert.equal(dangerInfo(fakeTelemetry({ r: PHOTON_SPHERE })).level, 1, 'r = 3M exacto: zona fotones–ISCO');
  assert.equal(dangerInfo(fakeTelemetry({ r: PHOTON_SPHERE - 1e-9 })).level, 2);
  assert.equal(dangerInfo(fakeTelemetry({ r: RS + 1e-9 })).level, 2);
  assert.equal(dangerInfo(fakeTelemetry({ r: 4 })).level, 1, 'r = 4 (fotones–ISCO)');
});

test('hud: badge de zona visible solo en flying, color y nota por nivel', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const badge = findDanger(hud.root);
  assert.ok(badge !== null, 'badge data-hud-danger presente');
  // boot: oculto.
  hud.update(fakeTelemetry({ phase: 'boot' }));
  assert.equal(badge.style.display, 'none');
  // flying nivel 0: verde + nota estable.
  hud.update(fakeTelemetry({ r: 10 * RS }));
  assert.equal(badge.style.display, 'block');
  assert.equal(badge.style.color, '#79d98c');
  assert.match(badge.textContent, /fuera del ISCO/);
  assert.match(badge.textContent, /estables/);
  // flying nivel 1: ámbar.
  hud.update(fakeTelemetry({ r: 4 }));
  assert.equal(badge.style.color, '#ffb454');
  assert.match(badge.textContent, /entre fotones e ISCO/);
  // flying nivel 2: rojo + región de captura.
  hud.update(fakeTelemetry({ r: 2.5 }));
  assert.equal(badge.style.color, '#ff5454');
  assert.match(badge.textContent, /esfera de fotones/);
  assert.match(badge.textContent, /captura/);
  // captured: oculto de nuevo.
  hud.update(fakeTelemetry({ phase: 'captured' }));
  assert.equal(badge.style.display, 'none');
});

test('hud: integración real — badge nivel 0 en vuelo (telemetry createSim/stepSim)', () => {
  let sim = createSim(DEFAULT_SEED);
  sim = stepSim(sim, { commands: {}, phaseCommand: 'start' });
  const hud = createHud(makeStubDoc());
  const badge = findDanger(hud.root);
  hud.update(telemetry(sim));
  assert.equal(badge.style.display, 'block');
  assert.equal(badge.style.color, '#79d98c', 'órbita inicial fuera del ISCO');
});

// T12.2b (C2): marcador de nave proyectado — data-hud-ship.
function findShip(root) {
  if (root.attrs && root.attrs['data-hud-ship'] === 'marker') return root;
  for (const c of root.children) {
    const hit = findShip(c);
    if (hit !== null) return hit;
  }
  return null;
}

test('hud: marcador de nave — posición, rotación, motor y ocultación', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const el = findShip(hud.root);
  assert.ok(el !== null, 'marcador data-hud-ship presente');
  // boot: oculto aunque ship sea válido.
  hud.update(fakeTelemetry({ phase: 'boot' }), null, false,
    { u: 0.5, v: 0.5, angleRad: 0, thrust: 1, front: true });
  assert.equal(el.style.display, 'none');
  // flying + front: posición en %, rotación en rad, sin motor con thrust 0.
  hud.update(fakeTelemetry(), null, false,
    { u: 0.25, v: 0.75, angleRad: Math.PI / 2, thrust: 0, front: true });
  assert.equal(el.style.display, 'block');
  assert.equal(el.style.left, '25.000%');
  assert.equal(el.style.top, '75.000%');
  assert.match(el.style.transform, /rotate\(1\.5708rad\)/);
  assert.equal(el.style.background, '#9fb4d8');
  // thrust > 0: brillo de motor en la cola.
  hud.update(fakeTelemetry(), null, false,
    { u: 0.5, v: 0.5, angleRad: 0, thrust: 1, front: true });
  assert.match(el.style.background, /ff8c42/);
  // !front: oculto.
  hud.update(fakeTelemetry(), null, false,
    { u: 0, v: 0, angleRad: 0, thrust: 0, front: false });
  assert.equal(el.style.display, 'none');
  // Fail-fast: thrust fuera de [0,1] y front ausente.
  assert.throws(() => hud.update(fakeTelemetry(), null, false,
    { u: 0.5, v: 0.5, angleRad: 0, thrust: 2, front: true }), /ship inválido/);
  assert.throws(() => hud.update(fakeTelemetry(), null, false,
    { u: 0.5, v: 0.5, angleRad: 0, thrust: 0 }), /ship inválido/);
});

// T12.3b: filas L/Ẽ en el panel principal + contexto orbital exacto en el panel de física.
test('hud: filas orbitales exactas en paneles (T12.3b)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  // Panel principal: filas L y energy (r default = 10 rs = 20M, circular).
  hud.update(fakeTelemetry());
  assert.match(findField(hud.root, 'L').textContent, /4\.851 M/);
  assert.match(findField(hud.root, 'energy').textContent, /0\.9762/);
  // Panel de física (r = 20M): ligadura, v_esc/v_loc y L vs L_circ exactos.
  hud.update(fakeTelemetry(), null, true);
  const physText = findPhys(hud.root).textContent;
  assert.match(physText, /Ẽ\s+0\.9762\s+ligada \(Ẽ<1\)/);
  assert.match(physText, /v_esc\s+0\.3162 c\s+· v_loc 0\.2357 c/);
  assert.match(physText, /L \/ L_circ\s+4\.851 M \/ 4\.851 M \(×1\.00\)/);
  // NO ligada (Ẽ > 1) y horizonte interior (v_esc ≥ 1 c, sin circulares).
  hud.update(fakeTelemetry({ energy: 1.2 }), null, true);
  assert.match(findPhys(hud.root).textContent, /NO ligada \(Ẽ>1\)/);
  hud.update(fakeTelemetry({ r: RS / 2 }), null, true);
  const inner = findPhys(hud.root).textContent;
  assert.match(inner, /v_esc\s+≥ 1 c \(horizonte: sin escape\)/);
  assert.match(inner, /— \(r ≤ 3M: sin circulares\)/);
});

// T15.3: selector de masa (solo display) cicla presets y el panel de física
// lleva el bloque de unidades físicas (r_s, GM/c³, T ∝ M^-1/4, sombra en µas).
test('hud: selector de masa cicla y panel de física lleva unidades (T15.3)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const massEl = findMass(hud.root);
  assert.ok(massEl !== null, 'selector de masa presente');
  assert.match(massEl.textContent, /10 M☉ estelar/);
  massEl.onclick();
  assert.match(massEl.textContent, /Sgr A\* 4\.3e6 M☉/);
  massEl.onclick();
  assert.match(massEl.textContent, /M87\* 6\.5e9 M☉/);
  massEl.onclick();
  assert.match(massEl.textContent, /10 M☉ estelar/, 'ciclo modular');
  hud.update(fakeTelemetry(), null, true);
  const phys = findPhys(hud.root).textContent;
  assert.match(phys, /masa\s+10 M☉ estelar · d 2\.4 kpc/);
  assert.match(phys, /r_s\s+29\.533 km/);
  assert.match(phys, /GM\/c³\s+49\.255 µs/);
  assert.match(phys, /T disco\s+6500\.0 K/);
  assert.match(phys, /sombra ∅\s+4\.27e-4 µas/);
  assert.match(phys, /marcos\s+coordenado \(r,t∞\) · local \(estático\) · observado \(g\)/);
  // Ciclo a Sgr A*: r_s y sombra angular se actualizan (ancla EHT ~53 µas).
  massEl.onclick();
  hud.update(fakeTelemetry(), null, true);
  const phys2 = findPhys(hud.root).textContent;
  assert.match(phys2, /r_s\s+1\.270e\+7 km/);
  assert.match(phys2, /sombra ∅\s+53\.27 µas/);
});

// T15.6a: overlays geométricos — proyección pura de círculos ecuatoriales,
// barra de escala y capa SVG/leyenda sobre el stub DOM.
test('overlays: projectCircle/scaleBarData/updateOverlays (T15.6a)', () => {
  // Cámara en el eje z mirando al origen: right=x, up=y, fwd=-z (base ortonormal).
  const camPos = [0, 0, 40];
  const basis = [1, 0, 0, 0, 1, 0, 0, 0, -1];
  const focal = 1.5;
  const aspect = 1;

  // Círculo r=6: el punto (6,0,0) → nx = 1.5*6/40 = 0.225 → u = 0.6125, v = 0.5.
  const polys = projectCircle(camPos, basis, focal, aspect, 6);
  assert.ok(polys.length >= 1, 'círculo delante proyecta polilínea');
  const hasAnchor = polys.some((seg) => seg.some(([u, v]) =>
    Math.abs(u - 0.6125) < 1e-9 && Math.abs(v - 0.5) < 1e-9));
  assert.ok(hasAnchor, 'punto ancla (6,0,0) → (0.6125, 0.5)');
  for (const seg of polys) {
    for (const [u, v] of seg) assert.ok(Number.isFinite(u) && Number.isFinite(v));
  }

  // Círculo r=50 con la cámara dentro (dist 40): la región visible es la intersección
  // de un semiespacio con el círculo => a lo sumo un arco contiguo; una sola
  // polilínea y el arco detrás de la cámara excluido.
  const inside = projectCircle([40, 0, 0], [0, -1, 0, 0, 0, 1, -1, 0, 0], focal, aspect, 50);
  assert.equal(inside.length, 1, 'región visible = un arco contiguo');
  assert.ok(inside[0].length >= 2, 'arco con puntos');

  // Círculo enteramente detrás (cámara mirando hacia otro lado): sin polilíneas.
  assert.equal(projectCircle(camPos, [1, 0, 0, 0, 1, 0, 0, 0, 1], focal, aspect, 6).length, 0,
    'círculo detrás de la cámara: vacío');

  // Fail-fast de parámetros inválidos.
  assert.throws(() => projectCircle(camPos, basis, focal, aspect, 0), /r/);
  assert.throws(() => projectCircle(camPos, basis, focal, aspect, 6, 3), /samples/);

  // Barra de escala: cuerda 2 r_s sobre el eje x; etiqueta en M; mirando hacia
  // otro lado (fwd=+z) los extremos quedan detrás => null.
  const bar = scaleBarData(camPos, basis, focal, aspect);
  assert.ok(bar !== null);
  assert.equal(bar.label, '2 r_s = 4 M');
  assert.ok(bar.u1 > bar.u2, '+x proyecta a la derecha de −x');
  assert.equal(scaleBarData(camPos, [1, 0, 0, 0, 1, 0, 0, 0, 1], focal, aspect), null,
    'cámara mirando hacia otro lado: sin barra');

  // Capa SVG sobre el stub: oculta por defecto; datos válidos la dibujan; null la oculta.
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const findOverlay = (root, key) => {
    if (root.attrs && root.attrs['data-hud-overlay'] === key) return root;
    for (const c of root.children) {
      const hit = findOverlay(c, key);
      if (hit !== null) return hit;
    }
    return null;
  };
  const svg = findOverlay(doc.body, 'svg');
  const legend = findOverlay(doc.body, 'legend');
  assert.ok(svg !== null && legend !== null, 'capa SVG y leyenda montadas');
  assert.equal(svg.style.display, 'none', 'oculta por defecto');
  hud.updateOverlays(null);
  assert.equal(svg.style.display, 'none');

  const data = {
    w: 800, h: 600,
    circles: OVERLAY_CIRCLES.map((c, i) => [[[100 + i, 200 + i], [110 + i, 210 + i]]]),
    bar: { x1: 300, y1: 500, x2: 500, y2: 500, label: '2 r_s = 4 M' },
  };
  hud.updateOverlays(data);
  assert.equal(svg.style.display, 'block', 'visible con datos');
  assert.equal(svg.attrs.width, '800');
  assert.equal(svg.attrs.height, '600');
  const paths = svg.children.slice(0, OVERLAY_CIRCLES.length); // 4 paths + línea + texto
  assert.match(paths[0].attrs.d, /^M100\.00,200\.00L110\.00,210\.00$/);
  const barLine = svg.children[OVERLAY_CIRCLES.length];
  const barText = svg.children[OVERLAY_CIRCLES.length + 1];
  assert.equal(barLine.attrs.x1, '300.00');
  assert.equal(barLine.style.display, 'block');
  assert.equal(barText.textContent, '2 r_s = 4 M');
  assert.equal(barText.attrs.y, '492.00', 'etiqueta sobre la barra');
  assert.equal(legend.style.display, 'block');
  assert.throws(() => hud.updateOverlays({ w: -1 }), /overlay/);
  hud.updateOverlays({ ...data, bar: null });
  assert.equal(barLine.style.display, 'none', 'barra oculta con bar=null');
  hud.updateOverlays(null);
  assert.equal(svg.style.display, 'none', 'null vuelve a ocultar todo');
});

test('hud: pointerProbe — observables exactos en la anilla; null fuera de dominio (T15.6c2)', () => {
  // Geometría anclada al CAM_POS del gate ([26, 0, 5] mirando al origen). El rayo
  // CAM_POS → (12, 0, 0) (r = 12M, dentro de la anilla [6M, 24M]) tiene forma cerrada:
  // b = 0 (rayo en el plano xz ⇒ sin Doppler), g = √(1−3M/r), T(r) del perfil NT.
  const basis = cameraBasis(CAM_POS);
  const W = 800, H = 600;
  const dot = (a, b2) => a[0] * b2[0] + a[1] * b2[1] + a[2] * b2[2];
  const right = [basis[0], basis[1], basis[2]];
  const up = [basis[3], basis[4], basis[5]];
  const fwd = [basis[6], basis[7], basis[8]];
  const aspect = W / H;
  // Base ortonormal: ndc = focal·(d·right, d·up)/(d·fwd); mapeo inverso a píxel.
  const pixelFor = (target) => {
    const d = [target[0] - CAM_POS[0], target[1] - CAM_POS[1], target[2] - CAM_POS[2]];
    const dl = Math.hypot(d[0], d[1], d[2]);
    const u = d.map((x) => x / dl);
    const nx = RENDER_FOCAL * dot(u, right) / dot(u, fwd);
    const ny = RENDER_FOCAL * dot(u, up) / dot(u, fwd);
    return [((nx / aspect) + 1) / 2 * W, (1 - ny) / 2 * H];
  };
  const [px, py] = pixelFor([12, 0, 0]);
  const probe = pointerProbe(CAM_POS, basis, px, py, W, H);
  assert.ok(probe !== null, 'el rayo cruza la anilla');
  assert.ok(Math.abs(probe.r - 12) < 1e-9);
  assert.ok(Math.abs(probe.b) < 1e-9, 'b = 0: rayo en el plano xz');
  assert.ok(Math.abs(probe.g - Math.sqrt(1 - 3 / 12)) < 1e-9, 'g = √(1−3M/r) con b = 0');
  const shapePeak = (36 / 49) ** 3 * (1 / 7);
  const shape = (DISK_INNER_R / 12) ** 3 * (1 - Math.sqrt(DISK_INNER_R / 12));
  const tExpected = DISK_T_PEAK * (shape / shapePeak) ** 0.25;
  assert.ok(Math.abs(probe.tLocal - tExpected) < 1e-6, 'T_local espeja el perfil NT');
  assert.ok(Math.abs(probe.tObs - probe.g * probe.tLocal) < 1e-9, 'T_obs = g·T_local');
  assert.ok(Math.abs(probe.vOrb - Math.sqrt(M / (12 * M - 2 * M))) < 1e-12, 'v_orb = √(M/(r−2M))');
  assert.ok(Math.abs(probe.z1p - 1 / Math.sqrt(1 - 2 / 12)) < 1e-12, '1+z = 1/√(1−r_s/r)');
  assert.ok(Math.abs(probe.periodGeom - 2 * Math.PI * Math.sqrt(12 ** 3)) < 1e-9, 'P∞ = 2π√(r³/M)');
  // Rayo central: pasa por el origen (r = 0, fuera de la anilla) => null.
  assert.equal(pointerProbe(CAM_POS, basis, W / 2, H / 2, W, H), null);
  // Fuera de la anilla: r = 3M (bajo ISCO) y r = 30M (bajo 24M) => null.
  assert.equal(pointerProbe(CAM_POS, basis, ...pixelFor([3, 0, 0]), W, H), null);
  assert.equal(pointerProbe(CAM_POS, basis, ...pixelFor([30, 0, 0]), W, H), null);
  // Cámara mirando en sentido contrario al plano (fwd = +z): cruce detrás => null.
  assert.equal(pointerProbe([0, 0, 10], [1, 0, 0, 0, 1, 0, 0, 0, 1], W / 2, H / 2, W, H), null);
  // Fail-fast: basis inválida / px no finito.
  assert.throws(() => pointerProbe(CAM_POS, [1, 0, 0], W / 2, H / 2, W, H), /basis/);
  assert.throws(() => pointerProbe(CAM_POS, basis, Number.NaN, 0, W, H), /px/);
});

test('hud: pointerProbe — rama Kerr (spin>0) espeja kerr.js; spin=0 bit-idéntico (T21.1b)', () => {
  // Misma geometría anclada que T15.6c2, pero con cruce FUERA del plano xz
  // (T = [10, 8, 0]) para que hz ≠ 0 y la rama Kerr quede probada con b ≠ 0.
  const basis = cameraBasis(CAM_POS);
  const W = 800, H = 600;
  const dot = (a, b2) => a[0] * b2[0] + a[1] * b2[1] + a[2] * b2[2];
  const right = [basis[0], basis[1], basis[2]];
  const up = [basis[3], basis[4], basis[5]];
  const fwd = [basis[6], basis[7], basis[8]];
  const aspect = W / H;
  const pixelFor = (target) => {
    const d = [target[0] - CAM_POS[0], target[1] - CAM_POS[1], target[2] - CAM_POS[2]];
    const dl = Math.hypot(d[0], d[1], d[2]);
    const u = d.map((x) => x / dl);
    const nx = RENDER_FOCAL * dot(u, right) / dot(u, fwd);
    const ny = RENDER_FOCAL * dot(u, up) / dot(u, fwd);
    return [((nx / aspect) + 1) / 2 * W, (1 - ny) / 2 * H];
  };
  const spin = 0.9;
  const [px, py] = pixelFor([10, 8, 0]);
  // Recálculo analítico independiente: dir del rayo ∝ T − CAM_POS (pixelFor es
  // su mapa inverso exacto) y T cae en el plano z=0 ⇒ el cruce ES T.
  const dT = [10 - CAM_POS[0], 8 - CAM_POS[1], -CAM_POS[2]];
  const dln = Math.hypot(dT[0], dT[1], dT[2]);
  const ux = dT[0] / dln, uy = dT[1] / dln;
  const rExp = Math.hypot(10, 8);
  const hzExp = 10 * uy - 8 * ux; // (p × v̂)_z con v̂ = (ux, uy, uz)
  const bExp = -hzExp; // E=1: b = −hz exacto (T20.4a/T21.1a)

  const p0 = pointerProbe(CAM_POS, basis, px, py, W, H);
  const p0z = pointerProbe(CAM_POS, basis, px, py, W, H, 0);
  assert.ok(p0 !== null && p0z !== null, 'el rayo cruza la anilla');
  assert.deepEqual(p0, p0z, 'spin=0 explícito ≡ default (bit-idéntico)');

  const pK = pointerProbe(CAM_POS, basis, px, py, W, H, spin);
  assert.ok(Math.abs(pK.r - rExp) < 1e-9);
  assert.ok(Math.abs(pK.b - bExp) < 1e-12, 'b = −hz exacto (E=1, sin normalización E2)');
  // Forma cerrada kerr.js (M = 1): Ω = 1/(x^{3/2}+a*), g = x^{3/4}√D/(x^{3/2}+a*−b).
  const x = rExp, xh = Math.sqrt(x);
  const D = x * xh - 3 * xh + 2 * spin;
  const omExp = 1 / (x * xh + spin);
  const gExp = xh * Math.sqrt(xh) * Math.sqrt(D) / (x * xh + spin - bExp);
  assert.ok(Math.abs(pK.g - gExp) < 1e-12, 'g espeja la forma cerrada Kerr');
  assert.ok(Math.abs(pK.periodGeom - 2 * Math.PI / omExp) < 1e-9, 'P∞ = 2π/Ω_Kerr');
  // Paridad exacta con los exports de kerr.js (fuente única de la forma cerrada).
  assert.equal(pK.g, diskGFactorKerr(pK.r, spin, M, pK.b));
  assert.equal(pK.periodGeom, 2 * Math.PI / diskOmegaKerr(pK.r, spin, M));
  // La rama Kerr está cableada: difiere de Schwarzschild en el mismo píxel.
  assert.notEqual(pK.g, p0.g);
  assert.notEqual(pK.b, p0.b, 'rama Schwarz normaliza por E2; Kerr usa −hz crudo');
  // Límites documentados: vOrb/z1p siguen siendo estimación Schwarzschild de
  // observador estático; T_local (perfil NT, anillo fijo T20.4b) no depende de a*.
  assert.equal(pK.vOrb, p0.vOrb);
  assert.equal(pK.z1p, p0.z1p);
  assert.equal(pK.tLocal, p0.tLocal);
  assert.ok(Math.abs(pK.tObs - pK.g * pK.tLocal) < 1e-9, 'T_obs = g·T_local');
  // El clamp max(den, 0.2) del shader es inactivo en la anilla (|hz| ≤ r ⇒
  // den ≥ x^{3/2}−x ≥ 8.7 en x ≥ 6): g crudo ≡ g clampeado bit a bit.
  const den = x * xh + spin - bExp;
  assert.ok(den > 0.2, `denominator inactivo al clamp: ${den}`);
  // Fail-fast: spin fuera de [0, KERR_A_STAR_MAX] o no finito.
  assert.throws(() => pointerProbe(CAM_POS, basis, px, py, W, H, Number.NaN), /spin/);
  assert.throws(() => pointerProbe(CAM_POS, basis, px, py, W, H, -0.1), /spin/);
  assert.throws(() => pointerProbe(CAM_POS, basis, px, py, W, H, 1.5), /spin/);
});

test('hud: updatePointerProbe — mostrar/ocultar, volteo en bordes, fail-fast (T15.6c2)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const findPointer = (root) => {
    if (root.attrs && root.attrs['data-hud-pointer'] === 'panel') return root;
    for (const c of root.children) {
      const hit = findPointer(c);
      if (hit !== null) return hit;
    }
    return null;
  };
  const el = findPointer(doc.body);
  assert.ok(el !== null, 'panel montado');
  assert.equal(el.style.display, 'none', 'oculto por defecto');
  hud.updatePointerProbe(null);
  assert.equal(el.style.display, 'none');
  const probe = { r: 12, b: 0, g: 0.866, tLocal: 5828, tObs: 5047, vOrb: 0.316, periodGeom: 261.2, z1p: 1.095 };
  hud.updatePointerProbe({ probe, u: 0.5, v: 0.4 });
  assert.equal(el.style.display, 'block');
  assert.equal(el.style.left, '50.00%');
  assert.equal(el.style.top, '40.00%');
  assert.equal(el.style.transform, 'translate(14px, 14px)', 'offset abajo-derecha lejos de bordes');
  assert.match(el.textContent, /medición al puntero \(aprox\. sin lensar\)/, 'aprox. etiquetada');
  hud.updatePointerProbe({ probe, u: 0.9, v: 0.9 });
  assert.equal(el.style.transform, 'translate(calc(-100% - 14px), calc(-100% - 14px))', 'voltea cerca de bordes');
  hud.updatePointerProbe(null);
  assert.equal(el.style.display, 'none');
  assert.throws(() => hud.updatePointerProbe({ probe, u: 2, v: 0.5 }), /pointer probe/);
  assert.throws(() => hud.updatePointerProbe({ probe: { r: Number.NaN }, u: 0.5, v: 0.5 }), /probe\.probe/);
});

// ---------------------------------------------------------------------------
// T22.4b: createPanel — shell DOM del panel de control (overlay offline).
// CA: monta en body (root + botón discreto), oculto por defecto; 3 pestañas
// con etiquetas ES; tabla de controles derivada del keymap activo (reasignadas
// reflejadas, una fila data-panel-row por acción); secciones de instrucciones
// ES; instantánea de parámetros; open/close/toggle/isOpen + data-panel/display;
// conmutación por click (pestañas/cierre/botón) y showTab; fail-fast doc/mapa.
// ---------------------------------------------------------------------------
test('createPanel: shell DOM del panel de control (T22.4b)', () => {
  const doc = makeStubDoc();
  const panel = createPanel(doc);
  // Montado en body: root + botón discreto; cerrado por defecto.
  assert.equal(doc.body.children.length, 2, 'root + botón Panel(F1) en body');
  assert.equal(panel.root.attrs['id'], 'control-panel');
  assert.equal(panel.root.attrs['data-panel'], '0');
  assert.equal(panel.root.style.display, 'none');
  assert.equal(panel.isOpen(), false);
  assert.equal(panel.getActiveTab(), null, 'sin pestaña activa antes de abrir');
  // 3 pestañas con etiquetas ES + panel por pestaña.
  for (const tab of PANEL_TABS) {
    const b = findByAttr(panel.root, 'data-panel-tab', tab);
    assert.ok(b !== null, `botón de pestaña: ${tab}`);
    assert.equal(b.textContent, PANEL_TAB_LABELS[tab]);
    assert.ok(findByAttr(panel.root, 'data-panel-pane', tab) !== null, `panel: ${tab}`);
  }
  // Controles: una fila por acción de KEYMAP_ACTIONS con keys del mapa activo.
  const rows = buildControlsTable(DEFAULT_KEYMAP);
  assert.equal(rows.length, KEYMAP_ACTIONS.length, 'contrato del modelo T22.4a');
  for (const row of rows) {
    const el = findByAttr(panel.root, 'data-panel-row', row.id);
    assert.ok(el !== null, `fila: ${row.id}`);
    assert.equal(el.textContent, `${row.label}: ${row.keys}`);
  }
  // Instrucciones: un encabezado por sección (data-panel-section).
  for (const sec of buildInstructions()) {
    const h = findByAttr(panel.root, 'data-panel-section', sec.id);
    assert.ok(h !== null, `sección: ${sec.id}`);
    assert.equal(h.textContent, sec.title);
  }
  // Parámetros: instantánea de lectura presente.
  assert.ok(findByAttr(panel.root, 'data-panel-params', '1') !== null, 'snapshot parámetros');
  // Abrir: visible, primera pestaña activa, resto ocultas.
  panel.open();
  assert.equal(panel.isOpen(), true);
  assert.equal(panel.root.attrs['data-panel'], '1');
  assert.equal(panel.root.style.display, 'block');
  assert.equal(panel.getActiveTab(), PANEL_TABS[0], 'abre en la primera pestaña');
  assert.equal(findByAttr(panel.root, 'data-panel-pane', PANEL_TABS[0]).style.display, 'block');
  assert.equal(findByAttr(panel.root, 'data-panel-pane', PANEL_TABS[1]).style.display, 'none');
  panel.open(); // idempotente
  assert.equal(panel.isOpen(), true);
  // Cerrar/toggle.
  panel.close();
  assert.equal(panel.isOpen(), false);
  assert.equal(panel.root.attrs['data-panel'], '0');
  assert.equal(panel.root.style.display, 'none');
  panel.close(); // idempotente
  assert.equal(panel.isOpen(), false);
  panel.toggle();
  assert.equal(panel.isOpen(), true);
  panel.toggle();
  assert.equal(panel.isOpen(), false);
  // Clicks cableados: botón discreto conmuta; cierre cierra; pestaña conmuta.
  const toggleBtn = findByAttr(doc.body, 'data-panel-toggle', '1');
  assert.ok(toggleBtn !== null, 'botón discreto montado');
  toggleBtn.listeners.click[0]();
  assert.equal(panel.isOpen(), true, 'botón discreto abre');
  toggleBtn.listeners.click[0]();
  assert.equal(panel.isOpen(), false, 'botón discreto cierra');
  panel.open();
  const paramTab = findByAttr(panel.root, 'data-panel-tab', 'parametros');
  paramTab.listeners.click[0]();
  assert.equal(panel.getActiveTab(), 'parametros', 'click en pestaña conmuta');
  assert.equal(paramTab.attrs['aria-selected'], 'true');
  assert.equal(findByAttr(panel.root, 'data-panel-pane', 'parametros').style.display, 'block');
  const closeBtn = findByAttr(panel.root, 'data-panel-close', '1');
  closeBtn.listeners.click[0]();
  assert.equal(panel.isOpen(), false, 'botón × cierra');
  // showTab fail-fast con pestaña desconocida.
  panel.open();
  assert.throws(() => panel.showTab('nope'), /pestaña desconocida/);
  // Mapa custom: la reasignación se refleja en la tabla del panel.
  const axes = Object.fromEntries(
    Object.entries(DEFAULT_KEYMAP.axes).map(([c, b]) => (c === 'KeyW' ? ['KeyQ', b] : [c, b])),
  );
  const custom = Object.freeze({
    version: DEFAULT_KEYMAP.version,
    axes: Object.freeze(axes),
    brake: DEFAULT_KEYMAP.brake,
    edges: DEFAULT_KEYMAP.edges,
  });
  const panel2 = createPanel(doc, custom);
  assert.match(findByAttr(panel2.root, 'data-panel-row', 'thrust-forward').textContent, /: Q$/,
    'reasignación W→Q reflejada');
  // Fail-fast: documento inválido y mapa inválido.
  assert.throws(() => createPanel(null), /documento inválido/);
  assert.throws(() => createPanel(doc, null), /keymap/);
  assert.throws(() => createPanel(doc, { ...DEFAULT_KEYMAP, version: 99 }), /version/);
});

// ---------------------------------------------------------------------------
// T22.5: editor de keybindings en el panel — click en fila => modo captura;
// tecla reasigna (onRebind con el map nuevo + fila reflejada al instante);
// Esc cancela; conflicto => mensaje en data-panel-status y captura viva;
// reset => defaults + onReset; captureKey fuera de captura => no-op.
// ---------------------------------------------------------------------------
test('createPanel: editor de keybindings (T22.5)', () => {
  const doc = makeStubDoc();
  const rebinds = [];
  const resets = [];
  const panel = createPanel(doc, DEFAULT_KEYMAP, {
    onRebind: (m) => rebinds.push(m),
    onReset: () => resets.push(1),
  });
  const row = (id) => findByAttr(panel.root, 'data-panel-row', id);
  const status = findByAttr(panel.root, 'data-panel-status', '1');
  // Click en fila => modo captura con mensaje y marca en la fila.
  row('panel').listeners.click[0]();
  assert.equal(panel.isCapturing(), 'panel');
  assert.match(status.textContent, /Presiona una tecla/);
  assert.equal(row('panel').attrs['data-capturing'], '1');
  // Esc cancela la captura.
  assert.equal(panel.captureKey('Escape'), true);
  assert.equal(panel.isCapturing(), null);
  assert.equal(status.textContent, '');
  assert.equal(row('panel').attrs['data-capturing'], undefined);
  assert.equal(rebinds.length, 0);
  // Captura exitosa: panelToggle F1 -> KeyJ; fila y mapa activo reflejados.
  row('panel').listeners.click[0]();
  assert.equal(panel.captureKey('KeyJ'), true);
  assert.equal(panel.isCapturing(), null);
  assert.equal(rebinds.length, 1);
  assert.equal(rebinds[0].edges['KeyJ'], 'panelToggle');
  assert.ok(!Object.hasOwn(rebinds[0].edges, 'F1'));
  assert.equal(row('panel').textContent, 'Panel de control: J');
  assert.equal(panel.getCurrentMap(), rebinds[0], 'mapa activo del panel = reasignado');
  // Conflicto: edge a código de axes => mensaje, captura viva, sin onRebind.
  row('panel').listeners.click[0]();
  assert.equal(panel.captureKey('KeyW'), false);
  assert.match(status.textContent, /conflicto/i);
  assert.equal(panel.isCapturing(), 'panel', 'la captura sigue viva');
  assert.equal(rebinds.length, 1, 'sin onRebind adicional');
  panel.captureKey('Escape');
  // Reset: defaults restaurados + onReset.
  const resetBtn = findByAttr(panel.root, 'data-panel-reset', '1');
  resetBtn.listeners.click[0]();
  assert.equal(resets.length, 1);
  assert.equal(row('panel').textContent, 'Panel de control: F1');
  assert.deepEqual(panel.getCurrentMap(), DEFAULT_KEYMAP);
  // captureKey fuera de captura => no-op; startCapture fail-fast.
  assert.equal(panel.captureKey('KeyZ'), false);
  assert.throws(() => panel.startCapture('nope'), /desconocida/);
  // hooks inválidos => fail-fast.
  assert.throws(() => createPanel(doc, DEFAULT_KEYMAP, { onRebind: 42 }), /onRebind/);
  assert.throws(() => createPanel(doc, DEFAULT_KEYMAP, null), /hooks/);
});

// ---------------------------------------------------------------------------
// T22.6b: parámetros en vivo en el panel — controles construidos desde
// buildParamsPanel (modelos, slider + presets a*, masas, calidades); los clicks
// emiten onParam(id, valor); refreshParams refleja el settings vigente; modo
// snapshot estático sin getSettings; fail-fast de hooks nuevos.
// ---------------------------------------------------------------------------
test('createPanel: parámetros en vivo (T22.6b)', () => {
  const doc = makeStubDoc();
  let settings = DEFAULT_SETTINGS;
  const emitted = [];
  const panel = createPanel(doc, DEFAULT_KEYMAP, {
    getSettings: () => settings,
    onParam: (id, value) => emitted.push([id, value]),
  });
  const pane = findByAttr(panel.root, 'data-panel-pane', 'parametros');
  const findIn = (attr, value) => {
    const walk = (el) => {
      if (el.attrs && el.attrs[attr] === value) return el;
      for (const c of el.children) {
        const r = walk(c);
        if (r !== null) return r;
      }
      return null;
    };
    return walk(pane);
  };
  // Snapshot + slider con rango/step del contrato (panel.js T22.6a).
  assert.ok(findIn('data-panel-params-snapshot', '1') !== null);
  const slider = findIn('data-panel-spin', '1');
  assert.equal(slider.attrs['min'], '0');
  assert.equal(slider.attrs['max'], '0.999');
  assert.equal(slider.attrs['step'], '0.001');
  assert.equal(slider.value, '0');
  // Controles construidos: 2 modelos, 5 presets a*, 3 masas, 3 calidades.
  assert.ok(findIn('data-panel-value', 'schwarzschild') !== null);
  assert.ok(findIn('data-panel-value', 'kerr') !== null);
  for (const v of ['0', '0.5', '0.9', '0.998', '0.999']) {
    assert.ok(findIn('data-panel-spin-preset', v) !== null, `preset a*=${v}`);
  }
  for (const id of ['stellar10', 'sgra', 'm87']) {
    assert.ok(findIn('data-panel-mass', id) !== null, `masa ${id}`);
  }
  for (const id of ['baja', 'media', 'alta']) {
    assert.ok(findIn('data-panel-quality', id) !== null, `calidad ${id}`);
  }
  // Clicks emiten onParam con el valor de dominio.
  findIn('data-panel-value', 'kerr').listeners.click[0]();
  slider.value = '0.7';
  slider.listeners.input[0]();
  findIn('data-panel-spin-preset', '0.998').listeners.click[0]();
  findIn('data-panel-mass', 'stellar10').listeners.click[0]();
  findIn('data-panel-quality', 'alta').listeners.click[0]();
  assert.deepEqual(emitted, [
    ['bhModel', 'kerr'], ['spin', 0.7], ['spin', 0.998],
    ['massSun', 10], ['quality', 'alta'],
  ]);
  // refreshParams: snapshot, slider y marcas activas del settings nuevo.
  settings = applyParam(applyParam(applyParam(DEFAULT_SETTINGS, 'bhModel', 'kerr'), 'spin', 0.9), 'quality', 'alta');
  panel.refreshParams();
  const snapshot = findIn('data-panel-params-snapshot', '1');
  assert.match(snapshot.textContent, /Kerr/);
  assert.match(snapshot.textContent, /Alta \(512 pasos, SSAA 2\)/);
  assert.equal(slider.value, '0.9');
  assert.equal(findIn('data-panel-quality', 'alta').attrs['data-active'], '1');
  assert.equal(findIn('data-panel-quality', 'media').attrs['data-active'], undefined);
  assert.equal(findIn('data-panel-value', 'kerr').attrs['data-active'], '1');
  // Masa default 1 M☉ no es preset => sin marca activa (invariante T22.2b).
  settings = applyParam(settings, 'massSun', 1);
  panel.refreshParams();
  assert.equal(findIn('data-panel-mass', 'stellar10').attrs['data-active'], undefined);
  // Modo estático (sin getSettings): snapshot de texto; refreshParams no-op.
  const staticPanel = createPanel(doc, DEFAULT_KEYMAP);
  const staticPane = findByAttr(staticPanel.root, 'data-panel-pane', 'parametros');
  assert.match(staticPane.children[0].textContent, /Schwarzschild/);
  staticPanel.refreshParams(); // no-op, no lanza
  // Fail-fast de hooks nuevos.
  assert.throws(() => createPanel(doc, DEFAULT_KEYMAP, { getSettings: 42 }), /getSettings/);
  assert.throws(() => createPanel(doc, DEFAULT_KEYMAP, { onParam: 'x' }), /onParam/);
});

// ---------------------------------------------------------------------------
// T22.6b: setMassPresetById del HUD — sincroniza el selector de masa con un
// preset por id; id desconocido => false y no muta.
// ---------------------------------------------------------------------------
test('createHud: setMassPresetById (T22.6b)', () => {
  const doc = makeStubDoc();
  const hud = createHud(doc);
  const massEl = findByAttr(hud.root, 'data-hud-mass', 'selector');
  assert.match(massEl.textContent, /10 M☉ estelar/, 'default preset 0');
  assert.equal(hud.setMassPresetById('sgra'), true);
  assert.match(massEl.textContent, /Sgr A\*/);
  assert.equal(hud.setMassPresetById('m87'), true);
  assert.match(massEl.textContent, /M87\*/);
  assert.equal(hud.setMassPresetById('nope'), false);
  assert.match(massEl.textContent, /M87\*/, 'id desconocido no muta');
});
