// Conversión de unidades geométricas (G=c=1, distancias/tiempos en unidades de M) ↔ display.
// ÚNICA fuente de conversión del proyecto (regla de PLAN.md §especificación física).
// Funciones puras con validación fail-fast; sin DOM (regla A1).
import { GEO_KM_PER_SOLAR_MASS, GEO_S_PER_SOLAR_MASS } from './config.js';

// Dimensiones soportadas y su unidad base geométrica.
const DIMENSIONS = {
  geom: 'length',
  km: 'length',
  geot: 'time',
  s: 'time',
};

function assertFiniteNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} debe ser un número finito, recibido: ${String(value)}`);
  }
}

function assertMass(massSun) {
  assertFiniteNumber(massSun, 'massSun');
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
  assertFiniteNumber(r, 'r');
  return r * kmPerGeomUnit(massSun);
}

export function kmToGeom(km, massSun = 1) {
  assertFiniteNumber(km, 'km');
  return km / kmPerGeomUnit(massSun);
}

export function geomToSeconds(t, massSun = 1) {
  assertFiniteNumber(t, 't');
  return t * secondsPerGeomUnit(massSun);
}

export function secondsToGeom(s, massSun = 1) {
  assertFiniteNumber(s, 's');
  return s / secondsPerGeomUnit(massSun);
}

// Conversión genérica por nombre de unidad. Fail-fast ante unidades o dimensiones desconocidas.
export function convert(value, from, to, massSun = 1) {
  assertFiniteNumber(value, 'value');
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
  assertFiniteNumber(pxPerUnit, 'pxPerUnit');
  if (pxPerUnit <= 0) throw new Error(`pxPerUnit debe ser > 0, recibido: ${pxPerUnit}`);
  return {
    toPx: (x) => {
      assertFiniteNumber(x, 'x');
      return x * pxPerUnit;
    },
    fromPx: (px) => {
      assertFiniteNumber(px, 'px');
      return px / pxPerUnit;
    },
  };
}
