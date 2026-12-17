// Gate headless WebGPU (W2.4): abre una URL file:// en Brave/Chromium headless
// vía CDP, espera data-ready (0 o 1) en el canvas y vuelca el DOM + log de
// consola/errores. Necesario porque WebGPU (adapter/device/readback) es async y
// --dump-dom con --virtual-time-budget puede salir antes de terminar el frame.
// Uso: node tools/cdp-probe.mjs <url> <domOut> <logOut> [timeoutMs] [windowSize]
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const [url, domOut, logOut, timeoutArg, windowSize = '780,580'] = process.argv.slice(2);
if (!url || !domOut || !logOut) {
  console.error('uso: node tools/cdp-probe.mjs <url> <domOut> <logOut> [timeoutMs] [windowSize]');
  process.exit(2);
}
const timeoutMs = Number(timeoutArg || 30000);

function findBrowser() {
  const env = process.env.ACDC_BROWSER || process.env.BROWSER;
  if (env && existsSync(env)) return env;
  for (const name of ['brave', 'brave-browser', 'chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    const { PATH = '' } = process.env;
    for (const dir of PATH.split(':')) {
      const full = join(dir, name);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

const browser = findBrowser();
if (!browser) {
  console.error('cdp-probe: navegador no encontrado (brave/chromium/google-chrome)');
  process.exit(2);
}

const profile = mkdtempSync(join(tmpdir(), 'alone-cdp-'));
const flags = [
  '--headless=new', '--no-sandbox', '--disable-extensions',
  '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu',
  '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader',
  '--enable-features=Vulkan,UseSkiaRenderer',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  `--window-size=${windowSize}`, 'about:blank',
];
const child = spawn(browser, flags, { stdio: ['ignore', 'ignore', 'pipe'] });
let stderr = '';
child.stderr.on('data', (d) => { stderr += d.toString(); });

const cleanup = (code, msg) => {
  if (msg) console.error(msg);
  try { child.kill('SIGTERM'); } catch { /* best-effort */ }
  setTimeout(() => {
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* best-effort */ }
    process.exit(code);
  }, 150);
};

const portFile = join(profile, 'DevToolsActivePort');
const t0 = Date.now();
while (!existsSync(portFile) && Date.now() - t0 < 10000) {
  await new Promise((r) => setTimeout(r, 50));
}
if (!existsSync(portFile)) cleanup(1, `cdp-probe: sin DevToolsActivePort — ${stderr.slice(0, 400)}`);

let port;
try {
  port = readFileSync(portFile, 'utf8').split('\n')[0].trim();
} catch (err) {
  cleanup(1, `cdp-probe: no se pudo leer puerto CDP — ${String(err)}`);
}

let page;
try {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  page = list.find((t) => t.type === 'page');
} catch (err) {
  cleanup(1, `cdp-probe: list CDP falló — ${String(err)}`);
}
if (!page || !page.webSocketDebuggerUrl) cleanup(1, 'cdp-probe: página CDP no encontrada');

const ws = new WebSocket(page.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
const logs = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = msg.params.args.map((a) => (a.value !== undefined ? String(a.value) : (a.description || ''))).join(' ');
    logs.push(`INFO:CONSOLE "${text}"`);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`Uncaught ${d.exception && d.exception.description ? d.exception.description.split('\n')[0] : d.text}`);
  } else if (msg.method === 'Log.entryAdded') {
    const e = msg.params.entry;
    if (e.level === 'error' || e.level === 'warning') logs.push(`LOG[${e.level}]: ${e.text}`);
  }
};
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = (e) => reject(new Error(String(e)));
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

try {
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Page.navigate', { url });
  let ready = false;
  let dom = '';
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await send('Runtime.evaluate', {
        expression: `(() => { const c = document.getElementById('screen'); const v = c ? c.getAttribute('data-ready') : null; return v === '0' || v === '1' ? document.documentElement.outerHTML : null; })()`,
        returnByValue: true,
      });
      if (r.result && typeof r.result.value === 'string') {
        dom = r.result.value;
        ready = true;
        break;
      }
    } catch { /* página cargando */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ready) {
    try {
      const r = await send('Runtime.evaluate', { expression: 'document.documentElement.outerHTML', returnByValue: true });
      dom = r.result && typeof r.result.value === 'string' ? r.result.value : '';
    } catch { /* sin DOM */ }
  }
  writeFileSync(domOut, dom, 'utf8');
  writeFileSync(logOut, `${logs.join('\n')}${logs.length ? '\n' : ''}${stderr}`, 'utf8');
  ws.close();
  cleanup(ready ? 0 : 1, ready ? null : `cdp-probe: timeout esperando data-ready (${timeoutMs} ms)`);
} catch (err) {
  try { writeFileSync(logOut, `${logs.join('\n')}\n${String(err)}\n`, 'utf8'); } catch { /* best-effort */ }
  cleanup(1, `cdp-probe: error CDP — ${String(err)}`);
}
