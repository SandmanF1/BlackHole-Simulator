#!/usr/bin/env node
// purge-docs.mjs — mapeo+aplicador de la purga de comentarios técnicos (T8.1).
//
// Flujo: `scan` extrae bloques de comentario SOLO-línea de src/*.js a
// tools/purge-map.json (con símbolo contenedor y texto normalizado); el mapa se
// cura a mano con decisions: "move" (la explicación vive en docs/data-*.js; en
// el código queda `title` o nada), "keep" (se conserva tal cual), "drop" (borrar).
// `check` valida consistencia mapa<->src y reporta bloques sin curar; `apply`
// reescribe los src según el mapa y corre `node --check` sobre cada archivo
// modificado. Exit ≠ 0 ante bloques sin curar en apply (purga completa) o
// errores de sintaxis.
//
// Uso:
//   node tools/purge-docs.mjs scan
//   node tools/purge-docs.mjs check
//   node tools/purge-docs.mjs apply [--file src/gravity.js]
//
// Alcance deliberado: solo bloques que ocupan líneas completas (comentario tras
// código se conserva fuera de alcance); strings/template literals se detectan con
// máquina de estados (GLSL dentro de templates nunca se toca).

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MAP_PATH = join(ROOT, 'tools', 'purge-map.json');
const SRC_DIR = join(ROOT, 'src');

// --- Detección de comentarios (máquina de estados anti-strings) ---
// Devuelve [{start, end, kind}] con índices de línea 0-based inclusivos.
// kind: 'line' (consecución de // de líneas completas) | 'block' (/* ... */).
function findComments(lines) {
  const comments = [];
  let inStr = null;          // null | "'" | '"' | '`'
  let inBlock = false;
  let blockStart = -1;
  let blockFullLine = false; // el bloque /* */ ocupa líneas enteras (no código alrededor)
  let lineRunStart = -1;     // inicio del bloque de líneas // consecutivas

  const closeRun = (i) => {
    if (lineRunStart >= 0) {
      comments.push({ start: lineRunStart, end: i - 1, kind: 'line' });
      lineRunStart = -1;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let j = 0;
    let commentLine = false;

    if (inBlock) {
      const close = line.indexOf('*/');
      if (close >= 0) {
        // solo se registra si toda la línea de cierre tras */ está vacía
        if (blockFullLine && line.slice(close + 2).trim() === '') {
          comments.push({ start: blockStart, end: i, kind: 'block' });
        }
        inBlock = false;
        j = close + 2;
      }
      continue;
    }

    while (j < line.length) {
      const ch = line[j];
      const next = line[j + 1];
      if (inStr) {
        if (ch === '\\') { j += 2; continue; }
        if (ch === inStr) inStr = null;
        j += 1;
        continue;
      }
      if (ch === '/' && next === '/') {
        // comentario de línea solo si la línea (antes del //) es solo whitespace
        const before = line.slice(0, j);
        if (before.trim() === '') {
          commentLine = true;
          if (lineRunStart < 0) lineRunStart = i;
        }
        break; // el resto de la línea es comentario
      }
      if (ch === '/' && next === '*') {
        if (lineRunStart >= 0) closeRun(i); // un bloque interrumpe la secuencia de //
        // solo se registra si antes del /* la línea es solo whitespace
        blockFullLine = line.slice(0, j).trim() === '';
        inBlock = true;
        blockStart = i;
        const close = line.indexOf('*/', j + 2);
        if (close >= 0) {
          if (blockFullLine && line.slice(close + 2).trim() === '') {
            comments.push({ start: i, end: i, kind: 'block' });
          }
          inBlock = false;
          j = close + 2;
        } else {
          j = line.length;
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; }
      j += 1;
    }

    if (!commentLine) {
      if (lineRunStart >= 0) closeRun(i);
    } else if (i === lines.length - 1 && lineRunStart >= 0) {
      closeRun(lines.length);
    }
  }
  if (inBlock) comments.push({ start: blockStart, end: lines.length - 1, kind: 'block' });
  return comments;
}

// Símbolo contenedor más cercano por encima de la línea `start` (0-based).
function symbolAt(lines, start) {
  const re = /^\s*(?:export\s+)?(?:async\s+)?(?:function\s+([A-Za-z_$][\w$]*)|(?:const|let|var|class)\s+([A-Za-z_$][\w$]*))/;
  for (let i = start - 1; i >= 0; i--) {
    const m = re.exec(lines[i]);
    if (m) return m[1] || m[2];
  }
  return null;
}

// Clave única de un bloque dentro de su archivo (texto normalizado + posición).
function blockKey(lines, c, dupIndex) {
  const text = lines.slice(c.start, c.end + 1).join('\n');
  return { text, key: `${c.start}:${c.end}#${dupIndex}` };
}

function scanFile(relPath) {
  const abs = join(ROOT, relPath);
  const lines = readFileSync(abs, 'utf8').split('\n');
  const comments = findComments(lines);
  const seen = new Map();
  const entries = [];
  for (const c of comments) {
    const { text } = blockKey(lines, c, 0);
    const dupIndex = seen.get(text) ?? 0;
    seen.set(text, dupIndex + 1);
    entries.push({
      key: `${text.length}@${dupIndex}`, // estable frente a desplazamientos de líneas
      start: c.start + 1,
      end: c.end + 1,
      kind: c.kind,
      symbol: symbolAt(lines, c.start),
      text,
      decision: null,
      title: null,
    });
  }
  return entries;
}

// Normalización para emparejar bloques entre scan y apply (mismo texto => misma clave).
function entryKey(text, dupIndex) {
  return `${text.length}@${dupIndex}`;
}

function cmdScan() {
  const files = readdirSync(SRC_DIR).filter((f) => f.endsWith('.js')).sort();
  const map = { generated: new Date().toISOString(), files: {} };
  for (const f of files) {
    map.files[`src/${f}`] = scanFile(`src/${f}`);
  }
  writeFileSync(MAP_PATH, `${JSON.stringify(map, null, 2)}\n`);
  const total = Object.values(map.files).reduce((a, arr) => a + arr.length, 0);
  console.log(`scan: ${total} bloques de comentario en ${files.length} archivos -> tools/purge-map.json`);
}

function loadMap() {
  return JSON.parse(readFileSync(MAP_PATH, 'utf8'));
}

// Empareja los bloques vivos de un archivo con las entradas del mapa por texto.
function matchFile(relPath, mapEntries) {
  const lines = readFileSync(join(ROOT, relPath), 'utf8').split('\n');
  const comments = findComments(lines);
  const byText = new Map();
  for (const e of mapEntries) {
    if (!byText.has(e.text)) byText.set(e.text, []);
    byText.get(e.text).push(e);
  }
  const seen = new Map();
  const pairs = [];
  const unmatched = [];
  for (const c of comments) {
    const { text } = blockKey(lines, c, 0);
    const dupIndex = seen.get(text) ?? 0;
    seen.set(text, dupIndex + 1);
    const candidates = byText.get(text);
    if (candidates && candidates.length > dupIndex) {
      pairs.push({ comment: c, entry: candidates[dupIndex], lines });
    } else {
      unmatched.push({ start: c.start + 1, end: c.end + 1, text });
    }
  }
  return { pairs, unmatched, lineCount: lines.length };
}

function cmdCheck() {
  const map = loadMap();
  let totalBlocks = 0;
  let undecided = 0;
  let stale = 0;
  const problems = [];
  for (const [relPath, entries] of Object.entries(map.files)) {
    const { pairs, unmatched } = matchFile(relPath, entries);
    totalBlocks += pairs.length;
    for (const u of unmatched) {
      stale += 1;
      problems.push(`${relPath}:${u.start}-${u.end} en src sin entrada en el mapa`);
    }
    for (const { entry } of pairs) {
      if (entry.decision === null || entry.decision === undefined) {
        undecided += 1;
      }
    }
    // entradas del mapa ya no presentes en src
    const matchedTexts = new Set(pairs.map((p) => p.entry.key));
    for (const e of entries) {
      if (!matchedTexts.has(e.key) && e.decision !== null) {
        problems.push(`${relPath}: entrada del mapa sin bloque vivo en src (key=${e.key})`);
      }
    }
  }
  console.log(`check: ${totalBlocks} bloques vivos, ${undecided} sin curar, ${stale} huérfanos`);
  for (const p of problems.slice(0, 20)) console.error(`  - ${p}`);
  if (problems.length > 20) console.error(`  ... y ${problems.length - 20} más`);
  process.exit(problems.length > 0 ? 1 : 0);
}

function cmdApply(args) {
  const map = loadMap();
  const fileFilter = (() => {
    const i = args.indexOf('--file');
    return i >= 0 && args[i + 1] ? args[i + 1] : null;
  })();
  let modified = 0;
  let undecided = 0;
  for (const [relPath, entries] of Object.entries(map.files)) {
    if (fileFilter && relPath !== fileFilter) continue;
    const { pairs, unmatched } = matchFile(relPath, entries);
    if (unmatched.length > 0) {
      console.error(`apply: ${relPath} tiene ${unmatched.length} bloques sin entrada en el mapa (purga incompleta)`);
      undecided += unmatched.length;
      continue;
    }
    const uncurated = pairs.filter(({ entry }) => entry.decision === null || entry.decision === undefined);
    const invalid = pairs.filter(({ entry }) =>
      entry.decision !== null && entry.decision !== undefined &&
      !['move', 'keep', 'drop'].includes(entry.decision));
    if (uncurated.length > 0 || invalid.length > 0) {
      console.error(`apply: ${relPath} — ${uncurated.length} bloques sin curar, ${invalid.length} decisions inválidas`);
      undecided += uncurated.length + invalid.length;
      continue;
    }
    const moves = pairs.filter(({ entry }) => entry.decision === 'move' || entry.decision === 'drop');
    if (moves.length === 0) continue;
    const { lines } = pairs[0];
    // aplicar en orden inverso para preservar índices de línea
    moves.sort((a, b) => b.comment.start - a.comment.start);
    for (const { comment, entry } of moves) {
      if (entry.decision === 'move' && entry.title) {
        const indent = /^[\t ]*/.exec(lines[comment.start])[0];
        lines[comment.start] = `${indent}// ${entry.title}`;
        // el resto del bloque se borra
        for (let k = comment.start + 1; k <= comment.end; k++) lines[k] = null;
      } else {
        for (let k = comment.start; k <= comment.end; k++) lines[k] = null;
      }
    }
    const out = lines.filter((l) => l !== null).join('\n');
    const abs = join(ROOT, relPath);
    writeFileSync(abs, out);
    const chk = spawnSync(process.execPath, ['--check', abs], { encoding: 'utf8' });
    if (chk.status !== 0) {
      console.error(`apply: node --check FALLÓ en ${relPath}:\n${chk.stderr}`);
      process.exit(1);
    }
    modified += moves.length;
    console.log(`apply: ${relPath} — ${moves.length} bloques purgados`);
  }
  if (undecided > 0) process.exit(1);
  console.log(`apply: ${modified} bloques en total`);
}

const [, , cmd, ...rest] = process.argv;
if (cmd === 'scan') cmdScan();
else if (cmd === 'check') cmdCheck();
else if (cmd === 'apply') cmdApply(rest);
else {
  console.error('uso: node tools/purge-docs.mjs scan|check|apply [--file src/X.js]');
  process.exit(1);
}