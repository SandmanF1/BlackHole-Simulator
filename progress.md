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

## 2026-12-13 — T1.4
- **Cambió:** `src/gravity.js` (fotones parte 1): `photonAccel(r, dir, M)` + `photonAccelB2` (b² congelado) + `deflectAngle(r0, dir, M, opts)` con RK4 y escape por radio. Test `tests/gravity_photons.test.mjs` con referencia exacta independiente (Binet `u''+u = 3Mu²`, RK4 dt=1e-5, convergencia verificada vs dt=1e-6).
- **Verificación:** `./verify.sh` exit 0: `photonAccel` contra valor a mano (−0.03,0,0); finito hacia r→0, lanza en r=0; deflectAngle vs geodésica exacta < 0.5% en b = 10/20/50 r_s; fórmula débil α ≈ 4M/b < 2% en b = 100/200/400 r_s; regresión: ratio α/(4M/b) = 1.18 en 10 r_s; lint A1.
- **CA corregido (bugs.md S1):** el plan pedía "α ≈ 2r_s/b con error < 2% para b ≥ 10 r_s", pero la corrección de 2o orden (15π/16)(M/b) vale ~15-18% en b = 10 r_s: físicamente imposible. Se divide en (a) exactitud del integrador vs geodésica exacta y (b) fórmula débil donde es válida (b ≥ 100 r_s). Verificado además: forma vectorial ⟺ Binet acuerdo a 1e-9; la cuadratura de Simpson ingenua tiene error sistemático ~2e-6 (capa de contorno en el endpoint) — descartada como referencia.

## 2026-12-13 — T1.5
- **Cambió:** `src/gravity.js` (fotones parte 2): `tracePhotonRay(state0, dir, M, opts)` con RK4 (b² congelado), corte por horizonte (`r ≤ horizonR`) y escape (`r > escapeR` y velocidad radial > 0), devuelve `{captured, escaped, minR, steps, samples}`; fail-fast dt/maxSteps/horizonR/escapeR/inicio-dentro-del-horizonte. Tests T1.5 añadidos a `tests/gravity_photons.test.mjs` (43 aserciones totales en la suite).
- **Verificación:** `./verify.sh` exit 0. b_crit bilateral: `b_crit−ε` captura (steps=2027, minR→horizonte), `b_crit+ε` escapa (steps=22688, minR=3.0802 = periastron analítico de Binet 3.080169, > 3M); casos claros b=2 captura rápido / b=8 escapa con minR=6.7005 = analítico 6.700523; determinismo bit a bit; lint A1.
- **Lección 1 (construcción de rayos):** una dirección "recta" en r0 finito NO corresponde al parámetro de impacto asintótico b: congelaría E² = 1 − 2Mb²/r0³ ≠ 1 y el desenlace crítico se invierte (todo escapaba). La dirección correcta sale de la primera integral de Binet: `dir = [−b·du/dφ|_{u0}, b/r0, 0]` con `(du/dφ)² = 1/b² − u₀² + 2Mu₀³`. Verificado: con esta construcción B_asintótico = b exacto para cualquier r0.
- **Lección 2 (cuchilla b = b_crit):** con b = B_CRIT en fp el desenlace captura/escape depende de dt (la representación fp de √27 difiere ~1e-16 del valor exacto y el error de integración decide). NO se afirma el desenlace; se afirman firmas independientes del desenlace: `minR ≤ 3M + 0.01` (alcanza la esfera de fotones) y permanencia `n(r<3.5) ≥ 1500` ticks (medido 4389 en dt=0.01, vs 998/985 en b_crit±ε, 161 en b=2, 0 en b=8).
- **Referencia analítica incorporada al test:** periastron r_min por bisección sobre `g(u) = 1/b² − u² + 2Mu³` (independiente de la integración numérica); acuerdo numérico < 3e-5.
