// audio.js — one job: every sound, synthesised live with WebAudio. No audio
// files, no network: oscillators and noise shaped into thrust, scan, chime,
// thud and fanfare. Sound starts only after a user gesture, as browsers ask.
export function makeAudio() {
  return {
    context: null,
    muted: false,
    thrustNodes: null,
    master: null,
  };
}

function ensureContext(audio) {
  if (audio.context) return audio.context;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  audio.context = new Ctor();
  audio.master = audio.context.createGain();
  audio.master.gain.value = 0.5;
  audio.master.connect(audio.context.destination);
  return audio.context;
}

export function unlockAudio(audio) {
  const ctx = ensureContext(audio);
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

function tone(audio, freq, dur, type, vol, slideTo, delay = 0) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(audio, dur, vol, lowFreq) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start();
}

export function playClick(audio) {
  tone(audio, 880, 0.07, 'sine', 0.18);
}

export function playScanTick(audio) {
  tone(audio, 1180, 0.06, 'sine', 0.12);
}

export function playDiscovery(audio) {
  tone(audio, 523.25, 0.16, 'sine', 0.22);
  tone(audio, 659.25, 0.16, 'sine', 0.22, null, 0.09);
  tone(audio, 783.99, 0.3, 'sine', 0.24, null, 0.18);
  tone(audio, 1046.5, 0.34, 'sine', 0.14, null, 0.27);
}

export function playThud(audio) {
  noiseBurst(audio, 0.22, 0.5, 320);
  tone(audio, 90, 0.2, 'triangle', 0.4, 45);
}

export function playRefuel(audio) {
  tone(audio, 392, 0.12, 'sine', 0.14);
  tone(audio, 523.25, 0.12, 'sine', 0.14, null, 0.1);
}

export function playWinFanfare(audio) {
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
    tone(audio, freq, 0.5, 'triangle', 0.2, null, i * 0.12);
  });
}

export function playLoseDrone(audio) {
  tone(audio, 220, 1.1, 'sawtooth', 0.16, 55);
  tone(audio, 110, 1.3, 'triangle', 0.2, 40, 0.1);
}

export function setThrustSound(audio, on) {
  if (audio.muted) on = false;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  if (on && !audio.thrustNodes) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 62;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.12);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    osc.start();
    audio.thrustNodes = { osc, gain };
  } else if (!on && audio.thrustNodes) {
    const { osc, gain } = audio.thrustNodes;
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);
    osc.stop(ctx.currentTime + 0.15);
    audio.thrustNodes = null;
  }
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.muted) setThrustSound(audio, false);
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  return audio.muted;
}
