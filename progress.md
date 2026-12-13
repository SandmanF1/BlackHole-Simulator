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

## 2026-12-13 — T1.6
- **Cambió:** `src/gravity.js` (nave parte 1): `shipAccel(r, v, L, M)` en forma cartesiana exacta `a⃗ = −(M/r² + 3ML²/r⁴)·r̂`, `shipAngMom`, `shipEnergy` (Ẽ² = ṙ² + (1−2M/r)(1+L²/r²), fail-fast Ẽ²<0), `propagateShip(state, dt, thrustAccel, M, opts)` RK4 con L recalculado al inicio de cada paso y corte opcional por horizonte. Nuevo `tests/gravity_ship.test.mjs` (CA completos + apoastro excéntrica + caída radial + hover exacto + determinismo + fail-fast dt).
- **Corrección de especificación (bugs.md #S2):** el ancla de AGENTS.md `a⃗ = (−M/r² + L²/r³ − 3ML²/r⁴)·r̂` es la aceleración RADIAL coordenada r̈ = d²r/dτ²; el vector cartesiano del integrador es `−(M/r² + 3ML²/r⁴)·r̂` (el +L²/r³ centrífugo ya está en d²r⃗/dτ²). La forma literal con el término +L²/r³ dentro del vector cuenta el centrífugo dos veces: circular r=10 derivaba 0.69M radial en 10⁴ pasos y dE/E ~ 1e-2. Detectado por verificación numérica ANTES de escribir los tests (scratch contra Binet independiente).
- **Verificación:** `./verify.sh` exit 0 (5 suites). Márgenes medidos: (a) forma cartesiana vs Binet RK4 independiente u''+u = M/L²+3Mu² con turning points exactos (8,12): maxDiff r = 2.3e-12 en una vuelta completa (1.49M puntos, φ emparejado paso a paso); (b) circular r=10, 10000 pasos: dL/L = 2e-14, dE/E = 3e-15, dRad = 2.8e-14 (CA pedía < 1e-6 y error radial < 1e-3 tras 1000 ticks); (c) excéntrica (8,12) dt=1e-3: una vuelta en 174954 pasos, apoastro 12.000000000, conservación 2e-14/3e-15; (d) caída radial desde reposo r=3: captura en τ=3.994 vs cicloidal analítica 3.9935 (0.013% — ancla directa de T1.7 ya verificada).
- **Lección 1 (comparación de integradores):** no comparar trayectorias por índice de iteración: el integrador cartesiano avanza τ y Binet avanza φ (dφ/dτ = L/r² ≈ 0.037 → Binet "iba 27× más rápido"). La comparación válida es φ emparejado: en cada paso cartesiano, avance Binet por Δφ = atan2 desenrollado.
- **Lección 2 (L exacto entre turning points):** para geodésicas con periastro/apoastro dados, L² = (f_a−f_p)/(f_p/r_p²−f_a/r_a²) con f = 1−2M/r (ṙ=0 en ambos). El valor newtoniano L² = a(1−e²)M NO sirve en campo fuerte (9.6 vs 14.05 en (8,12)): con él el estado inicial queda en el apoastro en vez del periastro y la referencia diverge.
- **Lección 3 (coste de órbita profunda):** una vuelta de la excéntrica (8,12) toma τ ≈ 175; a dt=1e-4 son 1.75M pasos (segundos). dt=1e-3 basta (error RK4 ~ dt⁴): 175k pasos en ~0.1 s con conservación 1e-14.
