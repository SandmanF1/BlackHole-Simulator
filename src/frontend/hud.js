// HUD en pantalla (T4.4): capa de plataforma (DOM); se actualiza SOLO desde telemetry(sim), cero estado propio.
import { M, RS, FUEL_MAX_KG, HUD_Z_CLAMP, PHOTON_SPHERE, ISCO, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, RENDER_FOCAL, KERR_A_STAR_MAX } from '../physics/config.js';
import { projectToScreen } from '../render/camera.js';
import { escapeSpeedLocal, circAngMom, localSpeed, gravRedshift } from '../physics/observables.js';
import { geomToKm, geomToSeconds, MASS_PRESETS, rsKm, diskTempK, shadowDiamUas, secondsPerGeomUnit } from '../physics/units.js';
import { PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED, isKnownPhase } from '../physics/state.js';
import { DEFAULT_KEYMAP, remapBinding } from './keymap.js';
import { PANEL_TABS, PANEL_TAB_LABELS, buildControlsTable, buildInstructions, buildParamsPanel } from './panel.js';
import { diskOmegaKerr, diskGFactorKerr } from '../physics/kerr.js';

// Valida el DTO de telemetry(sim): números finitos + fase conocida; claves derivadas de FIELD_SPECS (B8/T6.3c).
function assertTelemetry(t) {
  if (t === null || typeof t !== 'object') {
    throw new Error(`hud: telemetry inválida, recibido: ${String(t)}`);
  }
  for (const key of FINITE_KEYS) {
    if (!(typeof t[key] === 'number' && Number.isFinite(t[key]))) {
      throw new Error(`hud: telemetry.${key} no finito: ${String(t[key])}`);
    }
  }
  if (!isKnownPhase(t.phase)) {
    throw new Error(`hud: telemetry.phase desconocida '${String(t.phase)}'`);
  }
}

// Formateo de duraciones con unidad SI adaptativa: M = 1 masa solar => ms/µs (en segundos fijos colapsa a 0.000).
const DURATION_UNITS = Object.freeze([[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']]);
function formatDuration(geomT) {
  const s = geomToSeconds(geomT, 1);
  if (s === 0) return '0.000 s'; // cero no cae en la notación exponencial
  for (const [scale, suffix] of DURATION_UNITS) {
    if (Math.abs(s) >= scale) return `${(s / scale).toFixed(3)} ${suffix}`;
  }
  return `${s.toExponential(2)} s`;
}

// Tabla ÚNICA campo→(clave DTO, formateador) (B8/T6.3c): deriva FIELDS y FINITE_KEYS; añadir un campo exige editar solo esta tabla.
const clampedZ = (t) => Math.min(t.z_grav, HUD_Z_CLAMP); // clamp único de 1+z
const FIELD_SPECS = Object.freeze({
  phase: { dto: null, format: (t) => t.phase },
  r: { dto: 'r', format: (t) => `${(t.r / RS).toFixed(3)} rs  (${geomToKm(t.r, 1).toFixed(2)} km)` },
  v: { dto: 'v', format: (t) => `${t.v.toFixed(4)} c` },
  '1+z': { dto: 'z_grav', format: (t) => clampedZ(t).toFixed(4) },
  dilation: { dto: 'dilation', format: (t) => t.dilation.toFixed(4) },
  tidal: { dto: 'tidal', format: (t) => t.tidal.toExponential(2) },
  L: { dto: 'L', format: (t) => `${t.L.toFixed(3)} M` },
  energy: { dto: 'energy', format: (t) => `${t.energy.toFixed(4)}` },
  fuel: { dto: 'fuel', format: (t) => `${t.fuel.toFixed(1)} / ${FUEL_MAX_KG} kg` },
  t_mission: { dto: 'missionTime', format: (t) => formatDuration(t.missionTime) },
  t_proper: { dto: 'properTime', format: (t) => formatDuration(t.properTime) },
  preset: { dto: null, format: null }, // se rellena aparte desde el label
});
const FIELDS = Object.freeze(Object.keys(FIELD_SPECS));
const FINITE_KEYS = Object.freeze(
  Object.values(FIELD_SPECS).filter((s) => s.dto !== null).map((s) => s.dto),
);

// Formateo de cada campo (monospace, padEnd); derivado de la tabla única (preset fuera — lo pone el label).
function formatFields(t) {
  const out = {};
  for (const name of FIELDS) {
    const spec = FIELD_SPECS[name];
    if (spec.format !== null) out[name] = spec.format(t);
  }
  return out;
}

// Formateo adaptativo de longitudes (km) y duraciones de display (T15.3).
const fmtKm = (x) => (x >= 1e6 ? x.toExponential(3) : x.toFixed(3)) + ' km';
function fmtSeconds(s) {
  if (s >= 1) return `${s.toFixed(3)} s`;
  if (s >= 1e-3) return `${(s / 1e-3).toFixed(3)} ms`;
  return `${(s / 1e-6).toFixed(3)} µs`;
}
const fmtUas = (x) => (x >= 0.01 ? x.toFixed(2) : x.toExponential(2)) + ' µas';

// Bloque de unidades físicas (T15.3, solo display): escala de masa, r_s, GM/c³,
// T del disco (∝ M^-1/4), diámetro angular de la sombra y marcos de referencia.
function formatUnitsBlock(m) {
  return [
    '-- unidades físicas (display; interno M=1) --',
    'masa'.padEnd(12) + `${m.label} · d ${m.distKpc} kpc`,
    'r_s'.padEnd(12) + fmtKm(rsKm(m.mSolar)),
    'GM/c³'.padEnd(12) + fmtSeconds(secondsPerGeomUnit(m.mSolar)),
    'T disco'.padEnd(12) + `${diskTempK(m.mSolar).toFixed(1)} K (∝ M^-1/4)`,
    'sombra ∅'.padEnd(12) + fmtUas(shadowDiamUas(m.mSolar, m.distKpc)),
    'marcos'.padEnd(12) + 'coordenado (r,t∞) · local (estático) · observado (g)',
  ];
}

// Contenido del panel de física (T5.5): radios de referencia de config.js + r actual contra cada uno y su región.
function formatPhysics(t, mass) {
  const ref = (label, x) => `${label}`.padEnd(12) + `${(x / RS).toFixed(3)} rs  (${geomToKm(x, 1).toFixed(2)} km)`;
  const ratio = (label, x) => `${label}`.padEnd(12) + `×${(t.r / x).toFixed(2)}`;
  const zone = t.r < RS ? 'dentro del horizonte'
    : t.r < PHOTON_SPHERE ? 'horizonte–fotones'
      : t.r < ISCO ? 'fotones–ISCO' : 'fuera del ISCO';
  // Contexto orbital exacto (T12.3b): ligadura por Ẽ, escape local vs v_loc, L vs L_circ(r).
  const BIND_EPS = 1e-12; // tolerancia numérica del caso marginal Ẽ = 1 (medida cero)
  const bind = t.energy < 1 - BIND_EPS ? 'ligada (Ẽ<1)'
    : t.energy > 1 + BIND_EPS ? 'NO ligada (Ẽ>1)' : 'marginal (Ẽ=1)';
  let escLine;
  if (t.r > RS) {
    const f = 1 - RS / t.r;
    const vloc = t.energy * t.energy > f ? localSpeed(t.energy, t.r, M) : null;
    escLine = 'v_esc'.padEnd(12) + `${escapeSpeedLocal(t.r, M).toFixed(4)} c`
      + (vloc === null ? '' : `  · v_loc ${vloc.toFixed(4)} c`);
  } else {
    escLine = 'v_esc'.padEnd(12) + '≥ 1 c (horizonte: sin escape)';
  }
  const lc = t.r > 3 * M ? circAngMom(t.r, M) : null;
  const lcLine = 'L / L_circ'.padEnd(12) + `${t.L.toFixed(3)} M`
    + (lc === null ? ' / — (r ≤ 3M: sin circulares)'
      : ` / ${lc.toFixed(3)} M (×${(t.L / lc).toFixed(2)})`);
  return [
    ref('horizonte', RS),
    ref('fotones', PHOTON_SPHERE),
    ref('ISCO', ISCO),
    ref('r actual', t.r),
    ratio('×horizonte', RS),
    ratio('×fotones', PHOTON_SPHERE),
    ratio('×ISCO', ISCO),
    'zona'.padEnd(12) + zone,
    'Ẽ'.padEnd(12) + `${t.energy.toFixed(4)}  ${bind}`,
    escLine,
    lcLine,
    ...(mass === null || mass === undefined ? [] : formatUnitsBlock(mass)),
  ].join('\n');
}

// Contenido del panel al puntero (T15.6c2): observables en el cruce del rayo recto
// del puntero con el plano del disco; la aprox. sin lensar va etiquetada.
function formatPointerProbe(d) {
  return [
    '-- medición al puntero (aprox. sin lensar) --',
    'r'.padEnd(10) + `${(d.r / M).toFixed(3)} M  (${geomToKm(d.r, 1).toFixed(2)} km)`,
    'b'.padEnd(10) + `${d.b.toFixed(3)} M`,
    'T_local'.padEnd(10) + `${d.tLocal.toFixed(0)} K`,
    'g / T_obs'.padEnd(10) + `${d.g.toFixed(4)}  ·  ${d.tObs.toFixed(0)} K`,
    '1+z'.padEnd(10) + d.z1p.toFixed(4),
    'v_orb'.padEnd(10) + `${d.vOrb.toFixed(4)} c`,
    'P∞'.padEnd(10) + formatDuration(d.periodGeom),
  ].join('\n');
}

// Estado de zona pedagógico (T12.1/C3): nivel 0 estable / 1 bajo ISCO / 2 esfera de fotones o
// dentro; homogéneo con las zonas de formatPhysics (fronteras exactas r = RS/3M/6M).
export function dangerInfo(t) {
  if (t.r < PHOTON_SPHERE) {
    return Object.freeze({ level: 2, zone: 'dentro de la esfera de fotones', note: 'sin órbitas circulares — región de captura' });
  }
  if (t.r < ISCO) {
    return Object.freeze({ level: 1, zone: 'entre fotones e ISCO', note: 'órbitas circulares inestables' });
  }
  return Object.freeze({ level: 0, zone: 'fuera del ISCO', note: 'órbitas circulares estables' });
}

const DANGER_COLORS = Object.freeze(['#79d98c', '#ffb454', '#ff5454']); // verde / ámbar / rojo por nivel

// Círculos de referencia del laboratorio (T15.6a): radios exactos de Schwarzschild
// desde config.js; el disco share el borde ISCO (rIn) — se etiqueta una sola vez.
export const OVERLAY_CIRCLES = Object.freeze([
  Object.freeze({ name: 'r_s', r: RS, color: '#ff6666' }),
  Object.freeze({ name: 'esfera de fotones 3M', r: PHOTON_SPHERE, color: '#ffcc66' }),
  Object.freeze({ name: 'ISCO 6M / disco interior', r: ISCO, color: '#66ccff' }),
  Object.freeze({ name: 'disco exterior 24M', r: DISK_OUTER_R, color: '#4488aa' }),
]);

// Proyección de un círculo ecuatorial mundo (radio r, plano z=0) a polilíneas de
// pantalla en [0,1]²: solo tramos delante de la cámara. La región visible es la
// intersección de un semiespacio con el círculo (a lo sumo un arco contiguo); el
// cortado del bucle maneja la costura del muestreo y bordes numéricos (T15.6a).
// Puro: sin DOM.
export function projectCircle(camPos, basis, focal, aspect, r, samples = 128) {
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`hud: projectCircle r debe finito > 0, recibido: ${String(r)}`);
  }
  if (!Number.isInteger(samples) || samples < 8) {
    throw new Error(`hud: projectCircle samples debe entero >= 8, recibido: ${String(samples)}`);
  }
  const polylines = [];
  let current = [];
  for (let i = 0; i <= samples; i += 1) {
    const th = (i / samples) * 2 * Math.PI;
    const p = projectToScreen(
      [r * Math.cos(th), r * Math.sin(th), 0], camPos, basis, focal, aspect,
    );
    if (p.front) current.push([p.u, p.v]);
    else if (current.length > 1) { polylines.push(current); current = []; }
    else current = [];
  }
  if (current.length > 1) polylines.push(current);
  return polylines;
}

// Barra de escala (T15.6a): cuerda mundo 2·r_s a lo largo de x a través del centro
// del BH; null si algún extremo queda detrás de la cámara. Etiqueta en unidades M.
export function scaleBarData(camPos, basis, focal, aspect) {
  const p1 = projectToScreen([RS, 0, 0], camPos, basis, focal, aspect);
  const p2 = projectToScreen([-RS, 0, 0], camPos, basis, focal, aspect);
  if (!p1.front || !p2.front) return null;
  return Object.freeze({
    u1: p1.u, v1: p1.v, u2: p2.u, v2: p2.v,
    label: `2 r_s = ${(2 * RS / M).toFixed(0)} M`,
  });
}

// T15.6c2: valor de la forma del perfil NT en el pico (espejo de diskEmit en shaders.js):
// shape((49/36)·rIn) = (36/49)³ · (1/7).
const DISK_SHAPE_PEAK = (36 / 49) ** 3 * (1 / 7);

// Medición al puntero (T15.6c2): rayo rectilíneo píxel→mundo (aprox. sin lensar —
// no integra geodésicas) y cruce con el plano del disco z=0. Si el cruce cae en la
// anilla [DISK_INNER_R, DISK_OUTER_R] devuelve observables (espejo de diskEmit con
// velocidad del rayo recto); si no, null. spin (T21.1b, opcional, default 0):
// spin=0 ⇒ Schwarzschild exacto (bit-idéntico); spin>0 ⇒ g y P∞ espejo Kerr
// (kerr.js); vOrb/z1p quedan como estimación Schwarzschild de observador estático
// (límite documentado). px/py en px CSS; w/h el viewport (el NDC coincide con la
// proporción del shader). Puro: sin DOM.
export function pointerProbe(camPos, basis, px, py, w, h, spin = 0) {
  if (!Array.isArray(basis) || basis.length !== 9
      || !basis.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error('hud: pointerProbe basis inválida (mat3 de 9 finitos)');
  }
  if (!Array.isArray(camPos) || camPos.length !== 3
      || !camPos.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error(`hud: pointerProbe camPos inválida: ${String(camPos)}`);
  }
  if (![px, py, w, h].every((v) => typeof v === 'number' && Number.isFinite(v)) || !(w > 0 && h > 0)) {
    throw new Error(`hud: pointerProbe px/py/w/h inválidos: ${String(px)}, ${String(py)}, ${String(w)}, ${String(h)}`);
  }
  if (!Number.isFinite(spin) || spin < 0 || spin > KERR_A_STAR_MAX) {
    throw new Error(`hud: pointerProbe spin inválido: ${String(spin)}`);
  }
  // NDC como fsMain (y bottom-up); dir = basis·(ndc, focal), base column-major right|up|fwd.
  const aspect = w / h;
  const nx = ((px / w) * 2 - 1) * aspect;
  const ny = 1 - (py / h) * 2;
  let dx = basis[0] * nx + basis[3] * ny + basis[6] * RENDER_FOCAL;
  let dy = basis[1] * nx + basis[4] * ny + basis[7] * RENDER_FOCAL;
  let dz = basis[2] * nx + basis[5] * ny + basis[8] * RENDER_FOCAL;
  const dn = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(dn > 0)) return null; // rayo degenerado
  dx /= dn; dy /= dn; dz /= dn;
  if (Math.abs(dz) < 1e-12) return null; // rayo paralelo al plano
  const t = -camPos[2] / dz;
  if (!(t > 0)) return null; // cruce detrás de la cámara
  const x = camPos[0] + t * dx;
  const y = camPos[1] + t * dy; // z = 0 por construcción
  const r = Math.hypot(x, y);
  if (!(r >= DISK_INNER_R && r <= DISK_OUTER_R)) return null; // fuera de la anilla del disco
  // Espejo de diskEmit (shaders.js): b (parámetro de impacto), g (Doppler+gravitatorio), T(r).
  const hz = x * dy - y * dx; // (p × v̂)_z
  let b, om, g;
  if (spin > 0) {
    // Rama Kerr (espejo de diskEmit uSpin>0): b = −hz (E=1 exacto, cv.z = −L_fotón en
    // rayo inward — T20.4a), Ω y g de kerr.js. vOrb/z1p quedan como estimación
    // Schwarzschild de observador estático (límite documentado, no Kerr).
    b = -hz;
    om = diskOmegaKerr(r, spin, M);
    g = diskGFactorKerr(r, spin, M, b);
  } else {
    const f = 1 - RS / r;
    const vr = (dx * x + dy * y) / r; // v̂·r̂, con r̂ = p/r
    const vt = hz / r;
    const E2 = Math.max(vr * vr + f * vt * vt, 1e-12);
    b = -hz / Math.sqrt(E2);
    om = Math.sqrt(M / (r * r * r)); // Ω kepleriana (exacta en Schwarzschild)
    g = Math.sqrt(Math.max(1 - 3 * M / r, 0)) / Math.max(1 - om * b, 0.2);
  }
  const shape = (DISK_INNER_R / r) ** 3 * (1 - Math.sqrt(DISK_INNER_R / r));
  const tLocal = DISK_T_PEAK * (shape / DISK_SHAPE_PEAK) ** 0.25;
  return Object.freeze({
    x, y, r, b, g,
    tLocal,
    tObs: g * tLocal,
    vOrb: Math.sqrt(M / (r - 2 * M)), // velocidad orbital local (observador estático)
    periodGeom: spin > 0 ? 2 * Math.PI / om : 2 * Math.PI * Math.sqrt((r * r * r) / M), // P∞ = 2π/Ω
    z1p: 1 + gravRedshift(r, M), // 1 + corrimiento gravitatorio
  });
}

function makeEl(doc, tag) {
  // Elemento real del DOM: style/children los aporta el navegador (getter-only en Element — asignarlos lanza TypeError).
  return doc.createElement(tag);
}

// Namespace SVG (T15.6a): los hijos de <svg> exigen createElementNS en el DOM real;
// el fallback a createElement cubre stubs mínimos de test (no renderizan, solo attrs).
const SVG_NS = 'http://www.w3.org/2000/svg';
function makeSvgEl(doc, tag) {
  return typeof doc.createElementNS === 'function' ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
}

// Crea el HUD y lo monta en document.body. Devuelve { root, update(t) }.
export function createHud(doc) {
  if (doc === null || typeof doc !== 'object' || typeof doc.createElement !== 'function'
      || doc.body === null || typeof doc.body !== 'object') {
    throw new Error('createHud: documento inválido (use document del navegador)');
  }

  const root = makeEl(doc, 'div');
  root.setAttribute('id', 'hud');
  Object.assign(root.style, {
    position: 'fixed', left: '0', top: '0', width: '100%', height: '100%',
    pointerEvents: 'none', zIndex: '10', fontFamily: 'monospace',
    color: '#cfd8ff', fontSize: '14px', textShadow: '0 0 4px #000',
  });

  // Panel de telemetría: arriba-izquierda, una línea por campo.
  const panel = makeEl(doc, 'div');
  Object.assign(panel.style, { position: 'absolute', left: '12px', top: '10px', whiteSpace: 'pre' });
  const fieldEls = {};
  for (const name of FIELDS) {
    const line = makeEl(doc, 'div');
    line.setAttribute('data-hud-field', name);
    line.textContent = `${name}`.padEnd(9) + '—';
    panel.appendChild(line);
    fieldEls[name] = line;
  }
  root.appendChild(panel);

  // Panel de física (T5.5, toggle F): arriba-derecha (sin solapar); oculto por defecto.
  const physPanel = makeEl(doc, 'div');
  physPanel.setAttribute('data-hud-phys', 'panel');
  Object.assign(physPanel.style, {
    position: 'absolute', right: '12px', top: '10px', whiteSpace: 'pre', display: 'none',
  });
  root.appendChild(physPanel);

  // Badge de zona pedagógico (T12.1/C3): centrado-arriba, color por nivel; solo en fase flying.
  const dangerEl = makeEl(doc, 'div');
  dangerEl.setAttribute('data-hud-danger', 'badge');
  Object.assign(dangerEl.style, {
    position: 'absolute', left: '50%', top: '10px', transform: 'translateX(-50%)',
    whiteSpace: 'pre', textAlign: 'center', display: 'none',
  });
  root.appendChild(dangerEl);

  // Marcador de nave (T12.2b/C2): silueta clip-path proyectada a pantalla; solo en
  // flying y delante de la cámara (DOM puro: no entra en la captura canvas del gate).
  const shipEl = makeEl(doc, 'div');
  shipEl.setAttribute('data-hud-ship', 'marker');
  Object.assign(shipEl.style, {
    position: 'absolute', width: '22px', height: '14px', display: 'none',
    clipPath: 'polygon(0% 20%, 55% 20%, 100% 50%, 55% 80%, 0% 80%, 15% 50%)',
    background: '#9fb4d8',
  });
  root.appendChild(shipEl);

  // Selector de masa (T15.3, solo display): click cicla presets; el estado
  // físico no cambia (contrato interno M=1). pointerEvents auto sobre root none.
  const massEl = makeEl(doc, 'div');
  massEl.setAttribute('data-hud-mass', 'selector');
  Object.assign(massEl.style, {
    position: 'absolute', left: '12px', bottom: '10px', pointerEvents: 'auto',
    cursor: 'pointer', padding: '4px 8px', border: '1px solid #3a4668',
    background: 'rgba(0, 0, 0, 0.55)', whiteSpace: 'pre',
  });
  let massIdx = 0;
  const renderMass = () => {
    const p = MASS_PRESETS[massIdx];
    massEl.textContent = `masa: ${p.label} · d ${p.distKpc} kpc — click cicla`;
  };
  massEl.onclick = () => {
    massIdx = (massIdx + 1) % MASS_PRESETS.length;
    renderMass();
  };
  // Selector programático (T22.6b): lo usa el panel (vía main.js) para
  // sincronizar la masa de display con un preset; id desconocido => false.
  const setMassPresetById = (id) => {
    const idx = MASS_PRESETS.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    massIdx = idx;
    renderMass();
    return true;
  };
  renderMass();
  root.appendChild(massEl);

  // Capa de overlays geométricos (T15.6a): SVG con los círculos proyectados + barra
  // de escala; leyenda de colores abajo-derecha. Datos ya en px desde main.js;
  // updateOverlays(null) oculta. Elementos fijos: se actualizan atributos, no se recrean.
  const overlaySvg = makeSvgEl(doc, 'svg');
  overlaySvg.setAttribute('data-hud-overlay', 'svg');
  Object.assign(overlaySvg.style, {
    position: 'absolute', left: '0', top: '0', width: '100%', height: '100%',
    pointerEvents: 'none', display: 'none',
  });
  const circlePaths = OVERLAY_CIRCLES.map((c) => {
    const path = makeSvgEl(doc, 'path');
    path.setAttribute('stroke', c.color);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('opacity', '0.9');
    overlaySvg.appendChild(path);
    return path;
  });
  const barLine = makeSvgEl(doc, 'line');
  barLine.setAttribute('stroke', '#cfd8ff');
  barLine.setAttribute('stroke-width', '2');
  overlaySvg.appendChild(barLine);
  const barLabel = makeSvgEl(doc, 'text');
  barLabel.setAttribute('fill', '#cfd8ff');
  barLabel.setAttribute('font-size', '13');
  barLabel.setAttribute('text-anchor', 'middle');
  overlaySvg.appendChild(barLabel);
  root.appendChild(overlaySvg);

  const legend = makeEl(doc, 'div');
  legend.setAttribute('data-hud-overlay', 'legend');
  Object.assign(legend.style, {
    position: 'absolute', right: '12px', bottom: '10px', whiteSpace: 'pre',
    textAlign: 'right', display: 'none',
  });
  for (const c of OVERLAY_CIRCLES) {
    const line = makeEl(doc, 'div');
    const dash = makeEl(doc, 'span');
    dash.textContent = '━━ ';
    Object.assign(dash.style, { color: c.color });
    const name = makeEl(doc, 'span');
    name.textContent = c.name;
    line.appendChild(dash);
    line.appendChild(name);
    legend.appendChild(line);
  }
  root.appendChild(legend);

  // Panel al puntero (T15.6c2): sigue al puntero (voltea cerca de los bordes para
  // no salir de pantalla); solo visible en flying con cruce en la anilla del disco.
  const probeEl = makeEl(doc, 'div');
  probeEl.setAttribute('data-hud-pointer', 'panel');
  Object.assign(probeEl.style, {
    position: 'absolute', whiteSpace: 'pre', display: 'none',
    padding: '4px 8px', border: '1px solid #3a4668', background: 'rgba(0, 0, 0, 0.55)',
  });
  root.appendChild(probeEl);

  // Overlay de pantallas: centrado, tamaño acotado (sin solapar el panel).
  const screen = makeEl(doc, 'div');
  Object.assign(screen.style, {
    position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
    maxWidth: '70vw', padding: '18px 26px', textAlign: 'center',
    border: '1px solid #3a4668', background: 'rgba(0, 0, 0, 0.55)',
    whiteSpace: 'pre', display: 'none',
  });
  const screenTitle = makeEl(doc, 'div');
  screenTitle.setAttribute('data-hud-screen', 'title');
  Object.assign(screenTitle.style, { fontSize: '22px', marginBottom: '10px' });
  const screenBody = makeEl(doc, 'div');
  screenBody.setAttribute('data-hud-screen', 'body');
  screen.appendChild(screenTitle);
  screen.appendChild(screenBody);
  root.appendChild(screen);

  doc.body.appendChild(root);

  // Contenido estático por fase (boot/captured); flying oculta el overlay.
  const screens = {
    [PHASE_BOOT]: {
      title: 'ALONE',
      body: 'agujero negro Schwarzschild — simulación navegable\n\nPULSE ENTER — iniciar\nWASD/Space/X propulsores (firmados) · flechas/ratón rotación · Shift freno · C cámara · P pausa\nO overlays · L cielo lensado/rectilíneo · G gravedad GR/newtoniana · E export\nCLICK = capturar ratón · Esc = soltar',
    },
    [PHASE_CAPTURED]: {
      title: 'NAVE CAPTURADA',
      body: 'el horizonte no permite escapar',
    },
  };

  // Actualización: SOLO desde el DTO de telemetry(sim); label de preset (T5.1b) y physics (T5.5) con fail-fast.
  function update(t, label = null, physics = false, ship = null) {
    assertTelemetry(t);
    if (label !== null && label !== undefined
        && (typeof label !== 'string' || label.length === 0)) {
      throw new Error(`hud: label debe ser string no vacío o null, recibido: ${String(label)}`);
    }
    if (typeof physics !== 'boolean') {
      throw new Error(`hud: physics debe ser booleano, recibido: ${String(physics)}`);
    }
    if (ship !== null && ship !== undefined) {
      if (typeof ship !== 'object' || typeof ship.front !== 'boolean'
          || !Number.isFinite(ship.u) || !Number.isFinite(ship.v)
          || !Number.isFinite(ship.angleRad)
          || !(typeof ship.thrust === 'number' && Number.isFinite(ship.thrust)
            && ship.thrust >= 0 && ship.thrust <= 1)) {
        throw new Error(`hud: ship inválido (use projectToScreen), recibido: ${String(ship)}`);
      }
    }
    const fmt = formatFields(t);
    for (const name of FIELDS) {
      if (name === 'preset') continue; // se rellena aparte (no viene del DTO)
      fieldEls[name].textContent = `${name}`.padEnd(9) + fmt[name];
    }
    fieldEls.preset.textContent = 'preset'.padEnd(9) + (label ?? '—');
    // Panel de física (T5.5): visible solo con physics=true; contenido desde el DTO + config.js (formatPhysics).
    physPanel.style.display = physics ? 'block' : 'none';
    if (physics) physPanel.textContent = formatPhysics(t, MASS_PRESETS[massIdx]);
    // Badge de zona (T12.1/C3): visible solo en flying; color + nota pedagógica por nivel.
    const danger = dangerInfo(t);
    if (t.phase === PHASE_FLYING) {
      dangerEl.style.display = 'block';
      dangerEl.style.color = DANGER_COLORS[danger.level];
      dangerEl.textContent = `▲ ZONA: ${danger.zone} — ${danger.note}`;
    } else {
      dangerEl.style.display = 'none';
    }
    // Marcador de nave (T12.2b): posición/rotación proyectadas + brillo de motor por thrust.
    const showShip = ship !== null && ship !== undefined && ship.front && t.phase === PHASE_FLYING;
    if (showShip) {
      shipEl.style.display = 'block';
      shipEl.style.left = `${(ship.u * 100).toFixed(3)}%`;
      shipEl.style.top = `${(ship.v * 100).toFixed(3)}%`;
      shipEl.style.transform = `translate(-50%, -50%) rotate(${ship.angleRad.toFixed(4)}rad)`;
      shipEl.style.background = ship.thrust > 0
        ? 'linear-gradient(90deg, #ff8c42 0%, #9fb4d8 45%)'
        : '#9fb4d8';
    } else {
      shipEl.style.display = 'none';
    }
    if (t.phase === PHASE_FLYING) {
      screen.style.display = 'none';
      return;
    }
    const cfg = screens[t.phase];
    screenTitle.textContent = cfg.title;
    if (t.phase === PHASE_CAPTURED) {
      // Last message (T5.3c): estadísticas finales con el mismo formateo del panel (1+z clampeado vía clampedZ).
      screenBody.textContent = `${cfg.body}\n\nr ${(t.r / RS).toFixed(3)} rs · v ${t.v.toFixed(4)} c\n`
        + `1+z ${clampedZ(t).toFixed(4)} · tidal ${fmt.tidal}\n`
        + `misión ${fmt.t_mission} · propio ${fmt.t_proper} · combustible ${fmt.fuel}`;
    } else {
      screenBody.textContent = cfg.body;
    }
    screen.style.display = 'block';
  }

  // Dibuja los overlays (T15.6a): data = { w, h, circles: [ [ [x,y], ... ], ... ],
  // bar: { x1, y1, x2, y2, label } | null }, todo en px de canvas; null oculta.
  function updateOverlays(data) {
    if (data === null || data === undefined) {
      overlaySvg.style.display = 'none';
      legend.style.display = 'none';
      return;
    }
    if (data === null || typeof data !== 'object'
        || !(Number.isFinite(data.w) && data.w > 0)
        || !(Number.isFinite(data.h) && data.h > 0)
        || !Array.isArray(data.circles) || data.circles.length !== OVERLAY_CIRCLES.length) {
      throw new Error(`hud: overlays inválidos, recibido: ${String(data)}`);
    }
    overlaySvg.setAttribute('width', String(data.w));
    overlaySvg.setAttribute('height', String(data.h));
    // viewBox en px del backing store + CSS 100%: las unidades de usuario coinciden
    // con los px del canvas a cualquier dpr; 'none' estira si el aspect difiere.
    overlaySvg.setAttribute('viewBox', `0 0 ${data.w} ${data.h}`);
    overlaySvg.setAttribute('preserveAspectRatio', 'none');
    for (let i = 0; i < OVERLAY_CIRCLES.length; i += 1) {
      const segs = data.circles[i];
      if (!Array.isArray(segs)) {
        throw new Error(`hud: overlays.circles[${i}] debe ser lista de polilíneas`);
      }
      let d = '';
      for (const seg of segs) {
        if (!Array.isArray(seg) || seg.length < 2) {
          throw new Error(`hud: polilínea inválida en circles[${i}]: ${String(seg)}`);
        }
        for (let j = 0; j < seg.length; j += 1) {
          const pt = seg[j];
          if (!Array.isArray(pt) || pt.length !== 2
              || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) {
            throw new Error(`hud: punto inválido en circles[${i}]: ${String(pt)}`);
          }
          d += `${j === 0 ? 'M' : 'L'}${pt[0].toFixed(2)},${pt[1].toFixed(2)}`;
        }
      }
      circlePaths[i].setAttribute('d', d);
    }
    const bar = data.bar;
    if (bar !== null && bar !== undefined) {
      if (typeof bar !== 'object' || typeof bar.label !== 'string'
          || ![bar.x1, bar.y1, bar.x2, bar.y2].every((n) => Number.isFinite(n))) {
        throw new Error(`hud: barra de escala inválida: ${String(bar)}`);
      }
      barLine.setAttribute('x1', bar.x1.toFixed(2));
      barLine.setAttribute('y1', bar.y1.toFixed(2));
      barLine.setAttribute('x2', bar.x2.toFixed(2));
      barLine.setAttribute('y2', bar.y2.toFixed(2));
      barLabel.setAttribute('x', ((bar.x1 + bar.x2) / 2).toFixed(2));
      barLabel.setAttribute('y', (Math.min(bar.y1, bar.y2) - 8).toFixed(2));
      barLabel.textContent = bar.label;
      barLine.style.display = 'block';
      barLabel.style.display = 'block';
    } else {
      barLine.style.display = 'none';
      barLabel.style.display = 'none';
    }
    overlaySvg.style.display = 'block';
    legend.style.display = 'block';
  }

  // Panel al puntero (T15.6c2): data = { probe, u, v } | null; u/v son fracciones del
  // viewport (posición del puntero). null oculta; voltea a arriba-izquierda cerca de bordes.
  function updatePointerProbe(data) {
    if (data === null || data === undefined) {
      probeEl.style.display = 'none';
      return;
    }
    if (typeof data !== 'object'
        || !(Number.isFinite(data.u) && data.u >= 0 && data.u <= 1)
        || !(Number.isFinite(data.v) && data.v >= 0 && data.v <= 1)) {
      throw new Error(`hud: pointer probe inválida, recibido: ${String(data)}`);
    }
    const p = data.probe;
    if (typeof p !== 'object' || p === null
        || !['r', 'b', 'g', 'tLocal', 'tObs', 'vOrb', 'periodGeom', 'z1p']
            .every((k) => typeof p[k] === 'number' && Number.isFinite(p[k]))) {
      throw new Error(`hud: pointer probe.probe inválida: ${String(p)}`);
    }
    probeEl.textContent = formatPointerProbe(p);
    probeEl.style.left = `${(data.u * 100).toFixed(2)}%`;
    probeEl.style.top = `${(data.v * 100).toFixed(2)}%`;
    probeEl.style.transform = `translate(${data.u > 0.62 ? 'calc(-100% - 14px)' : '14px'}, `
      + `${data.v > 0.72 ? 'calc(-100% - 14px)' : '14px'})`;
    probeEl.style.display = 'block';
  }

  return Object.freeze({ root, update, updateOverlays, updatePointerProbe, setMassPresetById });
}

// ---------------------------------------------------------------------------
// Panel de control (T22.4b): overlay DOM offline. El contenido/mismo es puro
// (panel.js: pestañas, tabla de controles desde el keymap activo, instrucciones
// ES); aquí sólo se construye el DOM y se gestiona abrir/cerrar. El flanco
// panelToggle lo consume el loop (main.js); Esc cierra vía el listener único
// de keydown de main.js. Cerrado no toca el canvas (gates bit-idénticos).
// ---------------------------------------------------------------------------
export function createPanel(doc, map = DEFAULT_KEYMAP, hooks = {}) {
  if (doc === null || typeof doc !== 'object' || typeof doc.createElement !== 'function'
      || doc.body === null || typeof doc.body !== 'object') {
    throw new Error('createPanel: documento inválido (use document del navegador)');
  }
  if (hooks === null || typeof hooks !== 'object') {
    throw new Error('createPanel: hooks debe ser un objeto { onRebind, onReset, getSettings, onParam }');
  }
  for (const name of ['onRebind', 'onReset', 'getSettings', 'onParam']) {
    if (hooks[name] !== undefined && typeof hooks[name] !== 'function') {
      throw new Error(`createPanel: hooks.${name} debe ser función`);
    }
  }
  const rows = buildControlsTable(map); // valida el mapa (fail-fast)
  // Editor (T22.5): el mapa activo puede reasignarse en vivo; los hooks avisan
  // al cableador (main.js: swap de input.map + persistencia).
  let currentMap = map;
  let capturingId = null;
  const rowEls = {};
  const rowLabels = {};
  for (const row of rows) rowLabels[row.id] = row.label;

  const root = makeEl(doc, 'div');
  root.setAttribute('id', 'control-panel');
  root.setAttribute('data-panel', '0');
  root.setAttribute('tabindex', '-1');
  Object.assign(root.style, {
    position: 'fixed', left: '0', top: '0', width: '100%', height: '100%',
    display: 'none', zIndex: '20', pointerEvents: 'auto',
    fontFamily: 'monospace', fontSize: '13px', color: '#cfd8ff',
    background: 'rgba(2,4,10,0.66)',
  });
  const box = makeEl(doc, 'div');
  box.setAttribute('data-panel-box', '1');
  Object.assign(box.style, {
    position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
    width: 'min(720px, 92vw)', maxHeight: '84vh', overflowY: 'auto',
    background: '#0a0e1a', border: '1px solid #2a3550', borderRadius: '8px',
    padding: '14px 16px', boxSizing: 'border-box',
  });
  root.appendChild(box);

  // Cabecera: título + botón de cierre (×).
  const header = makeEl(doc, 'div');
  Object.assign(header.style, {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: '10px',
  });
  const title = makeEl(doc, 'div');
  title.setAttribute('data-panel-title', '1');
  title.textContent = 'Panel de control';
  const closeBtn = makeEl(doc, 'button');
  closeBtn.setAttribute('data-panel-close', '1');
  closeBtn.setAttribute('aria-label', 'Cerrar panel');
  closeBtn.textContent = '×';
  Object.assign(closeBtn.style, {
    background: 'none', border: 'none', color: '#cfd8ff', fontSize: '18px',
    cursor: 'pointer', lineHeight: '1',
  });
  closeBtn.addEventListener('click', () => close());
  header.appendChild(title);
  header.appendChild(closeBtn);
  box.appendChild(header);

  // Barra de pestañas + un panel por pestaña (se crean juntas; display las
  // conmuta). Orden = PANEL_TABS (determinista).
  const tabs = makeEl(doc, 'div');
  tabs.setAttribute('data-panel-tabs', '1');
  Object.assign(tabs.style, { display: 'flex', gap: '6px', marginBottom: '10px' });
  const tabEls = {};
  const panes = {};
  for (const tab of PANEL_TABS) {
    const b = makeEl(doc, 'button');
    b.setAttribute('data-panel-tab', tab);
    b.textContent = PANEL_TAB_LABELS[tab];
    Object.assign(b.style, {
      background: 'none', border: '1px solid #2a3550', borderRadius: '4px',
      color: '#cfd8ff', padding: '4px 10px', cursor: 'pointer',
      fontFamily: 'inherit', fontSize: 'inherit',
    });
    b.addEventListener('click', () => showTab(tab));
    tabs.appendChild(b);
    tabEls[tab] = b;
    const pane = makeEl(doc, 'div');
    pane.setAttribute('data-panel-pane', tab);
    pane.style.display = 'none';
    panes[tab] = pane;
  }
  box.appendChild(tabs);
  for (const tab of PANEL_TABS) box.appendChild(panes[tab]);

  // Pestaña Controles: línea de estado (captura/conflictos), una fila por
  // acción del keymap activo (clicable => captura de tecla, T22.5) y botón de
  // restablecer defaults.
  const statusEl = makeEl(doc, 'div');
  statusEl.setAttribute('data-panel-status', '1');
  statusEl.textContent = '';
  Object.assign(statusEl.style, { minHeight: '1.2em', marginBottom: '6px', color: '#ffd28a' });
  panes.controles.appendChild(statusEl);
  for (const row of rows) {
    const line = makeEl(doc, 'div');
    line.setAttribute('data-panel-row', row.id);
    line.textContent = `${row.label}: ${row.keys}`;
    Object.assign(line.style, { whiteSpace: 'pre', padding: '1px 0', cursor: 'pointer' });
    line.addEventListener('click', () => startCapture(row.id));
    panes.controles.appendChild(line);
    rowEls[row.id] = line;
  }
  const resetBtn = makeEl(doc, 'button');
  resetBtn.setAttribute('data-panel-reset', '1');
  resetBtn.textContent = 'Restablecer defaults';
  Object.assign(resetBtn.style, {
    marginTop: '10px', background: 'none', border: '1px solid #2a3550',
    borderRadius: '4px', color: '#cfd8ff', padding: '4px 10px', cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 'inherit',
  });
  resetBtn.addEventListener('click', () => {
    currentMap = DEFAULT_KEYMAP;
    refreshControls();
    cancelCapture();
    if (typeof hooks.onReset === 'function') hooks.onReset();
  });
  panes.controles.appendChild(resetBtn);
  // Pestaña Instrucciones: secciones de panel.js (título + cuerpo).
  for (const sec of buildInstructions()) {
    const h = makeEl(doc, 'div');
    h.setAttribute('data-panel-section', sec.id);
    h.textContent = sec.title;
    Object.assign(h.style, { fontWeight: 'bold', marginTop: '8px' });
    const p = makeEl(doc, 'div');
    p.textContent = sec.body;
    panes.instrucciones.appendChild(h);
    panes.instrucciones.appendChild(p);
  }
  // Pestaña Parámetros (T22.6b): controles en vivo cuando el cableador aporta
  // getSettings (modelo/spin/masa/calidad; los clicks emiten onParam(id, valor)
  // y el cableador aplica vía applyParam de panel.js). Sin getSettings =>
  // snapshot estático de lectura (compat T22.4b/T22.5).
  const params = makeEl(doc, 'div');
  params.setAttribute('data-panel-params', '1');
  panes.parametros.appendChild(params);
  const paramBtns = { models: {}, masses: {}, qualities: {}, spinPresets: {} };
  let spinSlider = null;
  let paramsSnapshotEl = null;
  let paramsSpinValEl = null;
  const paramButton = (label, onClick) => {
    const b = makeEl(doc, 'button');
    b.textContent = label;
    Object.assign(b.style, {
      background: 'none', border: '1px solid #2a3550', borderRadius: '4px',
      color: '#cfd8ff', padding: '3px 8px', margin: '2px 4px 2px 0',
      cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit',
    });
    b.addEventListener('click', onClick);
    return b;
  };
  const emitParam = (id, value) => {
    if (typeof hooks.onParam === 'function') hooks.onParam(id, value);
  };
  // Construcción única (T22.6b): el conjunto de controles es estático (fuentes
  // puras); sólo los valores/marcas activas cambian => refreshParams.
  const buildParams = () => {
    const desc = buildParamsPanel(hooks.getSettings()); // valida settings (fail-fast)
    paramsSnapshotEl = makeEl(doc, 'div');
    paramsSnapshotEl.setAttribute('data-panel-params-snapshot', '1');
    Object.assign(paramsSnapshotEl.style, { whiteSpace: 'pre', marginBottom: '8px', color: '#ffd28a' });
    params.appendChild(paramsSnapshotEl);
    // Modelo: un botón por BH_MODELS.
    const modelRow = makeEl(doc, 'div');
    modelRow.setAttribute('data-panel-group', 'bhModel');
    for (const m of desc.models) {
      const b = paramButton(m.label, () => emitParam('bhModel', m.id));
      b.setAttribute('data-panel-param', 'bhModel');
      b.setAttribute('data-panel-value', m.id);
      modelRow.appendChild(b);
      paramBtns.models[m.id] = b;
    }
    params.appendChild(modelRow);
    // Spin: slider [min, max] con step + presets ancla (panel.js).
    const spinRow = makeEl(doc, 'div');
    spinRow.setAttribute('data-panel-group', 'spin');
    spinSlider = makeEl(doc, 'input');
    spinSlider.setAttribute('type', 'range');
    spinSlider.setAttribute('data-panel-spin', '1');
    spinSlider.setAttribute('min', String(desc.spin.min));
    spinSlider.setAttribute('max', String(desc.spin.max));
    spinSlider.setAttribute('step', String(desc.spin.step));
    spinSlider.value = String(desc.spin.value);
    spinSlider.addEventListener('input', () => emitParam('spin', Number(spinSlider.value)));
    spinRow.appendChild(spinSlider);
    paramsSpinValEl = makeEl(doc, 'span');
    paramsSpinValEl.setAttribute('data-panel-spin-value', '1');
    spinRow.appendChild(paramsSpinValEl);
    params.appendChild(spinRow);
    const spinPresetRow = makeEl(doc, 'div');
    for (const p of desc.spin.presets) {
      const b = paramButton(p.label, () => emitParam('spin', p.value));
      b.setAttribute('data-panel-spin-preset', String(p.value));
      spinPresetRow.appendChild(b);
      paramBtns.spinPresets[p.value] = b;
    }
    params.appendChild(spinPresetRow);
    // Masa de display: presets de units.js (fuente canónica con distKpc).
    const massRow = makeEl(doc, 'div');
    massRow.setAttribute('data-panel-group', 'massSun');
    for (const p of desc.masses) {
      const b = paramButton(p.label, () => emitParam('massSun', p.mSolar));
      b.setAttribute('data-panel-mass', p.id);
      massRow.appendChild(b);
      paramBtns.masses[p.id] = b;
    }
    params.appendChild(massRow);
    // Calidad: presets de config.js (steps + SSAA; 'media' = contrato del gate).
    const qualityRow = makeEl(doc, 'div');
    qualityRow.setAttribute('data-panel-group', 'quality');
    for (const q of desc.qualities) {
      const b = paramButton(`${q.label} (${q.steps} pasos, SSAA ${q.aa})`, () => emitParam('quality', q.id));
      b.setAttribute('data-panel-quality', q.id);
      qualityRow.appendChild(b);
      paramBtns.qualities[q.id] = b;
    }
    params.appendChild(qualityRow);
    refreshParams();
  };
  // Refresco en vivo (T22.6b): snapshot, slider y marcas activas reflejan el
  // settings vigente de getSettings. No-op en modo snapshot estático.
  function refreshParams() {
    if (paramsSnapshotEl === null) return;
    const settings = hooks.getSettings();
    const desc = buildParamsPanel(settings);
    paramsSnapshotEl.textContent = desc.snapshot;
    spinSlider.value = String(desc.spin.value);
    paramsSpinValEl.textContent = `a* = ${desc.spin.value}`;
    const markActive = (el, on) => {
      if (on) el.setAttribute('data-active', '1');
      else el.removeAttribute('data-active');
    };
    for (const m of desc.models) markActive(paramBtns.models[m.id], m.id === settings.bhModel);
    for (const p of desc.masses) markActive(paramBtns.masses[p.id], p.mSolar === settings.massSun);
    for (const q of desc.qualities) markActive(paramBtns.qualities[q.id], q.id === settings.quality);
  }
  if (typeof hooks.getSettings === 'function') {
    buildParams();
  } else {
    params.textContent = 'Modelo: Schwarzschild (a* = 0) · masa de display: 1 M☉ · '
      + 'calidad: media (384 pasos, SSAA 1).';
  }

  let panelOpen = false;
  let activeTab = null;
  function showTab(tab) {
    if (!Object.hasOwn(panes, tab)) {
      throw new Error(`createPanel: pestaña desconocida '${String(tab)}'`);
    }
    activeTab = tab;
    for (const t of PANEL_TABS) {
      panes[t].style.display = t === tab ? 'block' : 'none';
      tabEls[t].setAttribute('aria-selected', t === tab ? 'true' : 'false');
    }
  }
  function open() {
    if (panelOpen) return;
    panelOpen = true;
    root.style.display = 'block';
    root.setAttribute('data-panel', '1');
    showTab(PANEL_TABS[0]);
    if (typeof root.focus === 'function') root.focus(); // entrada del focus trap
  }
  function close() {
    if (!panelOpen) return;
    panelOpen = false;
    root.style.display = 'none';
    root.setAttribute('data-panel', '0');
  }
  function toggle() {
    if (panelOpen) close(); else open();
  }

  // --- Editor de keybindings (T22.5) ---
  // Refresca las filas desde el mapa activo (reasignación reflejada al instante).
  function refreshControls() {
    for (const row of buildControlsTable(currentMap)) {
      const el = rowEls[row.id];
      if (el !== undefined) el.textContent = `${row.label}: ${row.keys}`;
    }
  }
  // Click en una fila => modo captura: la próxima tecla reasigna la acción.
  function startCapture(actionId) {
    if (!Object.hasOwn(rowLabels, actionId)) {
      throw new Error(`createPanel: acción desconocida '${String(actionId)}'`);
    }
    capturingId = actionId;
    for (const id of Object.keys(rowEls)) {
      if (id === actionId) rowEls[id].setAttribute('data-capturing', '1');
      else rowEls[id].removeAttribute('data-capturing');
    }
    statusEl.textContent = `Presiona una tecla para «${rowLabels[actionId]}»… (Esc cancela)`;
  }
  function cancelCapture() {
    capturingId = null;
    for (const id of Object.keys(rowEls)) rowEls[id].removeAttribute('data-capturing');
    statusEl.textContent = '';
  }
  // Tecla capturada (el enrutamiento la hace main.js en modo captura): Escape
  // cancela; el resto intenta la reasignación — conflicto => mensaje en la
  // línea de estado y la captura sigue viva para probar otra tecla.
  function captureKey(code) {
    if (capturingId === null) return false;
    if (code === 'Escape') {
      cancelCapture();
      return true;
    }
    try {
      const next = remapBinding(currentMap, capturingId, code);
      currentMap = next;
      refreshControls();
      cancelCapture();
      if (typeof hooks.onRebind === 'function') hooks.onRebind(next);
      return true;
    } catch (err) {
      statusEl.textContent = String(err.message ?? err);
      return false;
    }
  }

  // Botón discreto (abajo-derecha): conmuta abrir/cerrar, siempre visible.
  const toggleBtn = makeEl(doc, 'button');
  toggleBtn.setAttribute('data-panel-toggle', '1');
  toggleBtn.textContent = 'Panel (F1)';
  Object.assign(toggleBtn.style, {
    position: 'fixed', right: '10px', bottom: '10px', zIndex: '21',
    background: '#0a0e1a', border: '1px solid #2a3550', borderRadius: '4px',
    color: '#cfd8ff', padding: '4px 10px', cursor: 'pointer',
    fontFamily: 'monospace', fontSize: '12px',
  });
  toggleBtn.addEventListener('click', toggle);

  doc.body.appendChild(root);
  doc.body.appendChild(toggleBtn);

  return Object.freeze({
    root, toggleBtn, open, close, toggle, showTab,
    startCapture, cancelCapture, captureKey,
    refreshParams,
    isOpen: () => panelOpen,
    isCapturing: () => capturingId,
    getActiveTab: () => activeTab,
    getCurrentMap: () => currentMap,
  });
}