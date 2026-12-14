// All sound is synthesised with WebAudio — no audio files, no network.
let ctx = null, master = null, muted = false, ambientNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return ctx;
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noise(dur, vol = 0.15, freq = 900, delay = 0) {
  if (!ensureAudio()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(filter); filter.connect(g); g.connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.08, 'triangle', 0.12); },
  move() { noise(0.16, 0.05, 500); tone(220, 0.12, 'sine', 0.05, 180); },
  bow() { noise(0.12, 0.12, 2400); tone(900, 0.14, 'sawtooth', 0.04, 300); },
  blade() { noise(0.1, 0.14, 3200); tone(1400, 0.1, 'square', 0.03, 500); },
  magic() { tone(520, 0.3, 'sine', 0.14, 1040); tone(780, 0.3, 'triangle', 0.08, 1560, 0.05); },
  nova() { noise(0.5, 0.3, 300); tone(120, 0.55, 'sine', 0.3, 40); },
  hit() { noise(0.14, 0.2, 700); tone(160, 0.16, 'triangle', 0.18, 80); },
  miss() { noise(0.18, 0.07, 1800); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.1, null, i * 0.09)); },
  death() { tone(300, 0.5, 'triangle', 0.16, 60); noise(0.3, 0.1, 400); },
  turn() { tone(440, 0.12, 'triangle', 0.1); tone(587, 0.16, 'triangle', 0.1, null, 0.1); },
  victory() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, null, i * 0.14)); },
  defeat() { [392, 370, 349, 262].forEach((f, i) => tone(f, 0.6, 'triangle', 0.13, null, i * 0.2)); },
  error() { tone(180, 0.14, 'square', 0.06, 140); },
};

// A quiet two-oscillator tide-pad under the battle; starts on first interaction.
export function startAmbient() {
  if (!ensureAudio() || ambientNodes) return;
  const g = ctx.createGain(); g.gain.value = 0.035; g.connect(master);
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
  o1.type = 'sine'; o1.frequency.value = 110;
  o2.type = 'sine'; o2.frequency.value = 164.8;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 0.07; lfoG.gain.value = 0.018;
  lfo.connect(lfoG); lfoG.connect(g.gain);
  o1.connect(g); o2.connect(g); o1.start(); o2.start(); lfo.start();
  ambientNodes = { o1, o2, lfo, g };
}
