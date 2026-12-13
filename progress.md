# progress.md — registro por corrida

## 2026-12-13 — T0.1
- **Cambió:** estructura base creada: `package.json` (type module, scripts test/verify/build), `index.html` (canvas + único `<script src="dist/blackhole.js">`), `src/main.js` stub (pinta negro), `tools/bundle.mjs` stub (copia main.js → dist), `tests/run.mjs` mínimo, `.gitignore`.
- **Verificación:** `npm test` exit 0; `npm run build` genera `dist/blackhole.js` (`node --check` OK); Brave headless sobre `file://` con `--disable-extensions --enable-logging=stderr`: 0 mensajes de consola.
- **Restricción descubierta:** el usuario prohíbe salir de la carpeta del proyecto → los sabotajes que PLAN.md asigna a `/tmp/opencode` se harán con copia dentro del repo (`tmp-sabotage/`, gitignore, borrada tras usar) y el perfil de Brave vive en `.browser-tmp/profile`. Flags del gate: `--headless=new --disable-gpu --no-sandbox --disable-extensions --enable-logging=stderr --virtual-time-budget`.

## 2026-12-13 — T0.2
- **Cambió:** `AGENTS.md` del proyecto (estructura, comandos, controles, reglas A1–A8, contrato del oráculo, spec física, presupuesto anti-compaction, puntero a PLAN.md). Adaptación documentada: sabotajes en `tmp-sabotage/` dentro del repo, no `/tmp/opencode`.
- **Verificación:** revisión en frío: con PLAN.md + AGENTS.md un agente puede ejecutar T0.3 (comandos, contrato y límites explícitos).
- **Restricción descubierta:** ninguna nueva.

## 2026-12-13 — T0.3
- **Cambió:** `verify.sh` estricto (`set -eu`, run.mjs && oracle.mjs); `tests/run.mjs` real (descubre `*.test.mjs` alfabético, exporta default opcional, exit ≠ 0 ante fallo); `tests/oracle.mjs` esqueleto (canonizador con claves ordenadas, `-0`→`0`, NaN/Infinity aborta; sha256; `doubleReplay`; CASES vacío).
- **Verificación:** `./verify.sh` exit 0 (0 suites/0 casos); con `tests/zz_temp_fail.test.mjs` fallando a propósito exit 1; tras borrarlo exit 0 de nuevo.
- **Restricción descubierta:** el runner cuenta como fallo cualquier error de import, no solo de ejecución.

## 2026-12-13 — T1.1
- **Cambió:** `src/config.js` (constantes físicas RS/PHOTON_SPHERE/ISCO/B_CRIT, DT_SIM, dominio, balance, render, HUD, semilla, factores CODATA) y `src/units.js` (conversores geom↔km/s con masa en masas solares, `convert` por nombre de unidad, `makePixelScale`; fail-fast en todo). Test `tests/config_units.test.mjs`.
- **Verificación:** `./verify.sh` exit 0: `RS === 2M`, roundtrips < 1e-9, unidades/dimensiones desconocidas lanzan, lint A1 sin tokens DOM.
- **Restricción descubierta:** el mensaje de error de masa usa el identificador `massSun`; los regex de test deben referirlo así (corregido en el test, no en el código).

## 2026-12-13 — T1.2
- **Cambió:** `src/rng.js`: mulberry32 puro `rngNext(state)->{value,state}`, `randFloat/randInt/pick`, `streamState(seed,name)` (FNV-1a + splitmix32). Test `tests/rng.test.mjs`.
- **Verificación:** `./verify.sh` exit 0: misma semilla → 1000 valores idénticos; semillas distintas divergen; 5000 valores en [0,1) sin NaN; streams no colisionan; lint A3 (grep `Math.random` en src/ = 0).
- **Restricción descubierta:** el lint A3 escanea texto plano, así que los comentarios en src/ no deben contener el literal `Math.random` (reformulado el comentario de rng.js).

## 2026-12-13 — T1.3
- **Cambió:** `src/integrator.js`: RK4 puro `step(state, dt, deriv)` + `integrate`; fail-fast dt>0 finito y estado/derivadas finitas. Test `tests/integrator.test.mjs`.
- **Verificación:** `./verify.sh` exit 0: convergencia orden 4 (ratios err ~16 al doblar N, error final < 1e-6), fronteras dt (0/negativo/NaN/Inf lanzan; dt=1e-9 finito), NaN en entrada/derivadas aborta, pureza bit a bit.
- **Restricción descubierta:** ninguna nueva.
