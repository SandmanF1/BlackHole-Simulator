// changelog.js — hitos del proyecto (esquema v2: trazabilidad bidireccional con
// las tarjetas vía items: [itemId]). La historia completa de Hitos 0–8 se completa
// en T8.1i; por ahora solo referencias a items existentes (DOC_VERIFY = 0 refs rotas).
window.DOC_CHANGELOG = [
  {
    id: 'chg-hito6-bugs',
    version: 'Hito 6 (bugs B1–B10)',
    date: '2026-12-14',
    commit: '110335b · a446a21 · ab5f3e9 · 8379ef1',
    type: 'fix',
    category: 'Depuración',
    impact: 'Los 10 bugs de bugs.md corregidos con test de regresión y ancla de sabotaje',
    title: 'B1–B10: M inamovible, contrato units.js, FIELD_SPECS, hooks puros',
    what: 'B6 contrato M=1 inamovible (config.js + pines absolutos), B7 KEEP+contrato de superficie en units.js, B8 tabla única FIELD_SPECS en hud.js, B9 src/hooks.js puro con parseProbeQuery y topes PROBE_CAP/FLASH_CAP.',
    why: 'Cerrar el hito de depuración antes del oráculo final, con enforcement en tests (no solo comentarios).',
    items: ['gen-config', 'gen-rng'],
  },
  {
    id: 'chg-hito6-oraculo',
    version: 'Hito 6 (T6.4–T6.6)',
    date: '2026-12-14',
    commit: '7af2471 · e61a813 · 6e01631',
    type: 'test',
    category: 'Verificación',
    impact: 'Frontera de módulos enforceada, bench 341k ticks/s, oráculo 212 semillas + sabotaje bilateral',
    title: 'Frontera de módulos, rendimiento y oráculo final ampliado',
    what: 'T6.4 DAG de imports + cero dependencias (audit check 6); T6.5 budget de render documentado + tests/bench.mjs + gate 1080p; T6.6 barridos semillados, invariantes universales, conservación L/Ẽ, idempotencia de captura, fronteras exactas.',
    why: 'Contrato de determinismo exigido por el AGENTS.md global (oráculo de verificación) antes del cierre del proyecto.',
    items: ['tst-oracle', 'tst-suites', 'tst-gates', 'tst-bench', 'gen-layers', 'gen-pool'],
  },
  {
    id: 'chg-hito8-docs',
    version: 'Hito 8 (T8.1a)',
    date: '2026-12-14',
    commit: 'f6aecf3 + T8.1a',
    type: 'docs',
    category: 'Documentación',
    impact: 'Esqueleto docs v2 + herramienta de purga mapeo+aplicador',
    title: 'Infraestructura de documentación y purga de comentarios',
    what: 'tools/purge-docs.mjs (scan/check/apply con máquina de estados anti-strings), Documentación.html + docs/{app.js,styles.css,data-core.js,changelog.js} adaptados del benchmark hermano, symlink ASCII.',
    why: 'T8.1 excede el presupuesto anti-compaction (20 src, ~700 comentarios): subdividido a–i con commit propio de la subdivisión.',
    items: ['gen-layers', 'gen-dt', 'gen-rng', 'gen-config', 'gen-pool'],
  },
];