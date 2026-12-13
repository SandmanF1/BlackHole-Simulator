# progress.md — registro por corrida

## 2026-12-13 — T0.1
- **Cambió:** estructura base creada: `package.json` (type module, scripts test/verify/build), `index.html` (canvas + único `<script src="dist/blackhole.js">`), `src/main.js` stub (pinta negro), `tools/bundle.mjs` stub (copia main.js → dist), `tests/run.mjs` mínimo, `.gitignore`.
- **Verificación:** `npm test` exit 0; `npm run build` genera `dist/blackhole.js` (`node --check` OK); Brave headless sobre `file://` con `--disable-extensions --enable-logging=stderr`: 0 mensajes de consola.
- **Restricción descubierta:** el usuario prohíbe salir de la carpeta del proyecto → los sabotajes que PLAN.md asigna a `/tmp/opencode` se harán con copia dentro del repo (`tmp-sabotage/`, gitignore, borrada tras usar) y el perfil de Brave vive en `.browser-tmp/profile`. Flags del gate: `--headless=new --disable-gpu --no-sandbox --disable-extensions --enable-logging=stderr --virtual-time-budget`.
