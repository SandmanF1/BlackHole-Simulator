// Audio procedural WebAudio (T5.4): capa de plataforma con guard completo.
// Todo el sonido nace de un AudioContext inyectado vía factory; si la factory
// no es función, devuelve null o el contexto es inválido (Node/headless sin
// gesto), createAudio retorna un no-op completo (nunca lanza, nunca muta).
//
// Sin acoplamiento con sim (A1): update consume un DTO de telemetry. El estado
// propio del módulo es solo UI: nodos del drone (construidos una sola vez) y
// re-armando del beep. Drone: oscilador grave -> lowpass -> gain ->
// destination; el gain sigue la marea (setTargetAtTime suaviza). Silencio en
// pausa/mute. Beep de warning: envelope corto en el cruce AL ALZA del umbral
// de marea (1x por cruce; se re-arra al bajar del umbral).
import {
  AUDIO_DRONE_FREQ, AUDIO_FILTER_HZ, AUDIO_DRONE_GAIN,
  AUDIO_WARN_TIDAL, AUDIO_BEEP_HZ, AUDIO_BEEP_GAIN, AUDIO_BEEP_S,
} from './config.js';

const NOOP = Object.freeze({
  ensureStarted() {},
  update() {},
});

// Valida el DTO de telemetry (marea finita): fail-fast homólogo al resto de src/.
function assertTidal(t) {
  if (t === null || typeof t !== 'object'
      || !(typeof t.tidal === 'number' && Number.isFinite(t.tidal))) {
    throw new Error(`audio: telemetry.tidal no finito, recibido: ${String(t === null || t === undefined ? t : t.tidal)}`);
  }
}

export function createAudio(factory) {
  if (typeof factory !== 'function') return NOOP;
  let ctx = null;
  let droneGain = null; // null = drone no construido (guard activo)
  let beepArmed = true;
  let started = false;

  // Beep de warning: oscilador + envelope de vida corta (nodos por evento, no
  // por frame — A5 aplica al steady-state del drone, que se construye 1x).
  const beep = () => {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = AUDIO_BEEP_HZ;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(AUDIO_BEEP_GAIN, now + 0.01);
    g.gain.linearRampToValueAtTime(0, now + AUDIO_BEEP_S);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + AUDIO_BEEP_S + 0.02);
    osc.onended = () => { g.disconnect(); };
  };

  const api = {
    // Construye el drone en el primer gesto de usuario (política de autoplay).
    // Si la factory devuelve null o un objeto inválido (sin AudioContext),
    // permanece no-op para siempre. Idempotente.
    ensureStarted() {
      if (started) return;
      const c = factory();
      if (c === null || typeof c !== 'object'
          || typeof c.createOscillator !== 'function' || typeof c.createGain !== 'function') {
        return;
      }
      started = true;
      ctx = c;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = AUDIO_DRONE_FREQ;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = AUDIO_FILTER_HZ;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      droneGain = gain;
    },
    // t: DTO de telemetry; flags: {paused, muted}. Gain ∝ marea (clamp [0,1]);
    // 0 en pausa/mute; beep 1x por cruce al alza del umbral de marea.
    update(t, flags) {
      assertTidal(t);
      if (droneGain === null) return; // guard: sin contexto no hay nada que actualizar
      const paused = flags !== undefined && flags.paused === true;
      const muted = flags !== undefined && flags.muted === true;
      const raw = t.tidal * AUDIO_DRONE_GAIN;
      const target = paused || muted ? 0 : Math.min(1, Math.max(0, raw));
      droneGain.gain.setTargetAtTime(target, ctx.currentTime, 0.05);
      if (!paused && !muted && t.tidal > AUDIO_WARN_TIDAL) {
        if (beepArmed) {
          beepArmed = false;
          beep();
        }
      } else if (t.tidal <= AUDIO_WARN_TIDAL) {
        beepArmed = true;
      }
    },
  };
  return Object.freeze(api);
}