#!/usr/bin/env node
// ctx-gate.mjs — consulta el uso de contexto de la sesión OpenCode actual y, opcionalmente,
// encola una compactación (POST /api/session/:id/compact) cuando supera el umbral.
// Uso: node tools/ctx-gate.mjs [--session ID] [--max-measured 75000] [--min-free 50000]
//                             [--compact] [--force-compact] [--json] [--help]

import { execFileSync } from 'node:child_process';

const HELP = `Uso: node tools/ctx-gate.mjs [opciones]

Consulta /api/experimental/session/:id/context/usage mediante "opencode api".

Opciones:
  --session ID           Sesión objetivo (default: $OPENCODE_SESSION_ID)
  --max-measured N       Umbral de tokens medidos (default: 75000)
  --min-free N           Umbral mínimo de tokens libres hasta compactionTrigger (default: 50000)
  --compact              Si está sobre umbral, encola compactación (POST /api/session/:id/compact)
  --force-compact        Encola compactación aunque no esté sobre umbral
  --json                 Salida JSON (resumen + accion)
  --help                 Muestra esta ayuda

Códigos de salida: 0 = consulta correcta (esté o no sobre umbral), 1 = error de API/argumentos.`;

function fail(msg) {
  console.error(`ctx-gate: ${msg}`);
  process.exit(1);
}

const argv = process.argv.slice(2);
const opts = {
  session: process.env.OPENCODE_SESSION_ID || null,
  maxMeasured: 75000,
  minFree: 50000,
  compact: false,
  forceCompact: false,
  json: false,
};

for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
  else if (a === '--session') { opts.session = argv[++i] || fail('falta valor para --session'); }
  else if (a === '--max-measured') { opts.maxMeasured = Number(argv[++i]); }
  else if (a === '--min-free') { opts.minFree = Number(argv[++i]); }
  else if (a === '--compact') opts.compact = true;
  else if (a === '--force-compact') { opts.forceCompact = true; opts.compact = true; }
  else if (a === '--json') opts.json = true;
  else fail(`opción desconocida: ${a}`);
}

if (!opts.session) fail('falta sesión: define OPENCODE_SESSION_ID o usa --session ID');
if (!Number.isFinite(opts.maxMeasured) || opts.maxMeasured <= 0) fail('--max-measured debe ser numérico > 0');
if (!Number.isFinite(opts.minFree) || opts.minFree < 0) fail('--min-free debe ser numérico >= 0');

function api(args) {
  try {
    const out = execFileSync('opencode', ['api', ...args], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return out.trim();
  } catch (e) {
    const stderr = e && e.stderr ? String(e.stderr).trim() : '';
    const stdout = e && e.stdout ? String(e.stdout).trim() : '';
    fail(`opencode api falló: ${stderr || stdout || e.message}`);
  }
}

function parseJson(text) {
  try {
    const start = text.indexOf('{');
    return JSON.parse(start > 0 ? text.slice(start) : text);
  } catch (e) {
    fail(`respuesta JSON inválida de opencode api: ${e.message}`);
  }
}

const usageRaw = parseJson(api(['GET', `/api/experimental/session/${opts.session}/context/usage`]));
const d = usageRaw && usageRaw.data ? usageRaw.data : usageRaw;
const w = d && d.window ? d.window : d;
if (!w || typeof w.measured !== 'number') fail('la API no devolvió window.measured');
const measured = w.measured;
const limit = typeof w.limit === 'number' ? w.limit : null;
const trigger = typeof w.compactionTrigger === 'number'
  ? w.compactionTrigger
  : (limit !== null ? limit - (w.reserve || 0) : null);
if (trigger === null || !Number.isFinite(trigger)) fail('la API no devolvió compactionTrigger ni limit/reserve');
const free = trigger - measured;
const pct = trigger > 0 ? (measured / trigger) * 100 : 0;
const overMeasured = measured >= opts.maxMeasured;
const overFree = free < opts.minFree;
const over = overMeasured || overFree;

let compactResult = null;
if (opts.compact && (over || opts.forceCompact)) {
  const out = api(['POST', `/api/session/${opts.session}/compact`, '--data', '{}']);
  try { compactResult = JSON.parse(out); } catch { compactResult = out; }
}

const status = over ? 'COMPACTAR' : 'OK';
const reason = over
  ? (overMeasured ? `medido >= ${opts.maxMeasured}` : `libre < ${opts.minFree}`)
  : 'bajo umbral';

if (opts.json) {
  console.log(JSON.stringify({
    session: opts.session,
    measured,
    trigger,
    limit,
    free,
    percentOfTrigger: Number(pct.toFixed(1)),
    thresholds: { maxMeasured: opts.maxMeasured, minFree: opts.minFree },
    over,
    reason,
    compactQueued: compactResult !== null,
    compactResult,
  }, null, 2));
  process.exit(0);
}

const fmt = (n) => n.toLocaleString('en-US');
console.log(
  `ctx: medido ${fmt(measured)} / trigger ${fmt(trigger)} (${pct.toFixed(1)}%) · libre ${fmt(free)}` +
  ` · umbral ${fmt(opts.maxMeasured)}/${fmt(opts.minFree)} → ${status} (${reason})`
);
if (compactResult !== null) {
  console.log(`compact encolada para ${opts.session} (se aplica antes de la próxima llamada al modelo)`);
}
