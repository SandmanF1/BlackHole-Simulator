// Conversión de unidades geométricas (G=c=1) ↔ display: ÚNICA fuente de conversión del proyecto; contrato de superficie B7/T6.3b pineado por tests.
import {
  GEO_KM_PER_SOLAR_MASS, GEO_S_PER_SOLAR_MASS,
  UAS_PER_RAD, KPC_KM, DISK_T_PEAK, DISK_T_REF_MASS_SUN,
} from './config.js';
import { assertFinite } from './checks.js';

// Dimensiones soportadas y su unidad base geométrica.
const DIMENSIONS = {
  geom: 'length',
  km: 'length',
  geot: 'time',
  s: 'time',
};

function assertMass(massSun) {
  assertFinite(massSun, 'massSun');
  if (massSun <= 0) throw new Error(`massSun debe ser > 0, recibido: ${massSun}`);
}

// Factor geométrico -> km para una masa dada (en masas solares).
export function kmPerGeomUnit(massSun = 1) {
  assertMass(massSun);
  return massSun * GEO_KM_PER_SOLAR_MASS;
}

// Factor geométrico -> segundos para una masa dada (en masas solares).
export function secondsPerGeomUnit(massSun = 1) {
  assertMass(massSun);
  return massSun * GEO_S_PER_SOLAR_MASS;
}

export function geomToKm(r, massSun = 1) {
  assertFinite(r, 'r');
  return r * kmPerGeomUnit(massSun);
}

export function kmToGeom(km, massSun = 1) {
  assertFinite(km, 'km');
  return km / kmPerGeomUnit(massSun);
}

export function geomToSeconds(t, massSun = 1) {
  assertFinite(t, 't');
  return t * secondsPerGeomUnit(massSun);
}

export function secondsToGeom(s, massSun = 1) {
  assertFinite(s, 's');
  return s / secondsPerGeomUnit(massSun);
}

// Conversión genérica por nombre de unidad. Fail-fast ante unidades o dimensiones desconocidas.
export function convert(value, from, to, massSun = 1) {
  assertFinite(value, 'value');
  const dimFrom = DIMENSIONS[from];
  const dimTo = DIMENSIONS[to];
  if (!dimFrom) throw new Error(`unidad de origen desconocida: ${String(from)}`);
  if (!dimTo) throw new Error(`unidad de destino desconocida: ${String(to)}`);
  if (dimFrom !== dimTo) {
    throw new Error(`dimensiones incompatibles: ${from} (${dimFrom}) -> ${to} (${dimTo})`);
  }
  if (from === to) return value;
  if (dimFrom === 'length') return from === 'geom' ? geomToKm(value, massSun) : kmToGeom(value, massSun);
  return from === 'geot' ? geomToSeconds(value, massSun) : secondsToGeom(value, massSun);
}

// Escala de pantalla: px por unidad geométrica. Devuelve conversores con validación.
export function makePixelScale(pxPerUnit) {
  assertFinite(pxPerUnit, 'pxPerUnit');
  if (pxPerUnit <= 0) throw new Error(`pxPerUnit debe ser > 0, recibido: ${pxPerUnit}`);
  return {
    toPx: (x) => {
      assertFinite(x, 'x');
      return x * pxPerUnit;
    },
    fromPx: (px) => {
      assertFinite(px, 'px');
      return px / pxPerUnit;
    },
  };
}

// Presets de masa SOLO de display (T15.3): el contrato interno M=1 no cambia; aquí
// sólo metadata física para unidades visibles. Distancias de literatura: Sgr A*
// 8.28 kpc (GRAVITY), M87* 16.8 Mpc (EHT), estelar de 10 M☉ ~2.4 kpc.
export const MASS_PRESETS = Object.freeze([
  Object.freeze({ id: 'stellar10', label: '10 M☉ estelar', mSolar: 10, distKpc: 2.4 }),
  Object.freeze({ id: 'sgra', label: 'Sgr A* 4.3e6 M☉', mSolar: 4.3e6, distKpc: 8.28 }),
  Object.freeze({ id: 'm87', label: 'M87* 6.5e9 M☉', mSolar: 6.5e9, distKpc: 1.68e4 }),
]);

// Radio de Schwarzschild en km para la masa dada (r_s = 2·GM/c²).
export function rsKm(massSun = 1) {
  assertMass(massSun);
  return 2 * kmPerGeomUnit(massSun);
}

// T efectiva del disco bajo T ∝ M^-1/4 (régimen Eddington) anclada al pico NT
// visual (DISK_T_PEAK) en DISK_T_REF_MASS_SUN.
export function diskTempK(massSun) {
  assertMass(massSun);
  return DISK_T_PEAK * (DISK_T_REF_MASS_SUN / massSun) ** 0.25;
}

// Diámetro angular de la sombra en µas: ∅ = √27·r_s (Schwarzschild) a distKpc.
// Ancla física: Sgr A* ≈ 53 µas (EHT mide 48.7±7), M87* ≈ 40 µas.
export function shadowDiamUas(massSun, distKpc) {
  assertMass(massSun);
  assertFinite(distKpc, 'distKpc');
  if (distKpc <= 0) throw new Error(`distKpc debe ser > 0, recibido: ${distKpc}`);
  const diamKm = Math.sqrt(27) * rsKm(massSun);
  return (diamKm / (distKpc * KPC_KM)) * UAS_PER_RAD;
}
