// Cargador síncrono del frontend WASM (W3): instancia el módulo embebido
// (base64, offline file://) y expone fwCall(op,args) por JSON sobre memoria
// lineal. Shell mínimo: sin lógica de negocio (vive en wasm/frontend/src/lib.rs).
import { FRONTEND_WASM_B64 } from './wasm_bytes.js';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < B64.length; i += 1) B64_LOOKUP[B64.charCodeAt(i)] = i;

function decodeBase64(str) {
  const clean = str.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let acc = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const v = B64_LOOKUP[clean.charCodeAt(i)];
    if (v < 0) throw new Error('wasm: base64 inválido');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o] = (acc >> bits) & 0xff;
      o += 1;
    }
  }
  return out.subarray(0, o);
}

const wasmBytes = decodeBase64(FRONTEND_WASM_B64);
const instance = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {});
const ex = instance.exports;
function utf8Encode(str) {
  const out = [];
  for (let i = 0; i < str.length; i += 1) {
    let cp = str.codePointAt(i);
    if (cp > 0xffff) i += 1;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return Uint8Array.from(out);
}
function utf8Decode(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i];
    let cp;
    if (b < 0x80) { cp = b; i += 1; }
    else if (b < 0xe0) { cp = ((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f); i += 2; }
    else if (b < 0xf0) { cp = ((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f); i += 3; }
    else { cp = ((b & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f); i += 4; }
    out += String.fromCodePoint(cp);
  }
  return out;
}

export function fwCall(op, args = {}) {
  if (typeof op !== 'string' || op.length === 0) {
    throw new Error(`fwCall: op inválida: ${String(op)}`);
  }
  const req = utf8Encode(JSON.stringify({ op, args }));
  const ptr = ex.fw_alloc(req.length);
  new Uint8Array(ex.memory.buffer, ptr, req.length).set(req);
  ex.fw_call(ptr, req.length);
  const outPtr = ex.fw_result_ptr();
  const outLen = ex.fw_result_len();
  const bytes = new Uint8Array(ex.memory.buffer, outPtr, outLen).slice();
  const resp = JSON.parse(utf8Decode(bytes));
  if (!resp.ok) throw new Error(resp.error);
  return resp.value;
}

export function deepFreeze(value) {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}
