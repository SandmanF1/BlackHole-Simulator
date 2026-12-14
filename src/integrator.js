// Integrador RK4 de paso fijo (capa pura A1); validación fail-fast.

function assertFiniteArray(arr, name) {
  if (!Array.isArray(arr)) throw new Error(`${name} debe ser un array`);
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error(`${name}[${i}] no es finito: ${String(v)}`);
    }
  }
}

// Un paso RK4: y' = y + dt/6 (k1 + 2k2 + 2k3 + k4). Devuelve array nuevo; no muta la entrada.
export function step(state, dt, deriv) {
  if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) {
    throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  assertFiniteArray(state, 'state');
  if (typeof deriv !== 'function') throw new Error('deriv debe ser una función');

  const n = state.length;
  const k1 = deriv(state);
  assertFiniteArray(k1, 'k1');
  const y2 = new Array(n);
  const half = dt / 2;
  for (let i = 0; i < n; i++) y2[i] = state[i] + half * k1[i];
  const k2 = deriv(y2);
  assertFiniteArray(k2, 'k2');
  for (let i = 0; i < n; i++) y2[i] = state[i] + half * k2[i];
  const k3 = deriv(y2);
  assertFiniteArray(k3, 'k3');
  const y4 = new Array(n);
  for (let i = 0; i < n; i++) y4[i] = state[i] + dt * k3[i];
  const k4 = deriv(y4);
  assertFiniteArray(k4, 'k4');

  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = state[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  }
  assertFiniteArray(out, 'resultado');
  return out;
}

// Integrate n pasos encadenados; devuelve el estado final (entrada inmutable).
export function integrate(state, nSteps, dt, deriv) {
  if (!Number.isInteger(nSteps) || nSteps < 0) {
    throw new Error(`nSteps debe ser entero >= 0, recibido: ${String(nSteps)}`);
  }
  let y = state.slice();
  for (let i = 0; i < nSteps; i++) y = step(y, dt, deriv);
  return y;
}
