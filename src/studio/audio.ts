// The studio's sounds, made from noise and sine waves as they are needed. No files.

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = false;

/** Call from a click or key: browsers only let sound start then. */
export function startAudio() {
  if (ctx) {
    void ctx.resume();
    return;
  }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.9;
  out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function setMuted(m: boolean) {
  muted = m;
  if (ctx && out) out.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;
export function stopAudio() {
  void ctx?.close();
  ctx = out = noise = null;
  loops.clear();
}

interface Loop { gain: GainNode; filter: BiquadFilterNode; src: AudioBufferSourceNode }
const loops = new Map<string, Loop>();

/** A band of noise that keeps running: water, a brush on paper, a squeegee. `level` 0 fades it out. */
export function hiss(name: string, level: number, freq = 1200, q = 0.7, type: BiquadFilterType = "bandpass") {
  if (!ctx || !out || !noise) return;
  let l = loops.get(name);
  if (!l) {
    if (level <= 0) return;
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(out);
    src.start();
    l = { gain, filter, src };
    loops.set(name, l);
  }
  l.filter.type = type;
  l.filter.Q.value = q;
  l.filter.frequency.setTargetAtTime(freq, ctx.currentTime, 0.04);
  l.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.06);
}

function env(g: GainNode, peak: number, attack: number, decay: number, at = 0) {
  const t = ctx!.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return t + attack + decay;
}

/** A short burst of filtered noise: a step, a clip, paper, a splash. */
export function puff(freq: number, peak = 0.2, decay = 0.12, q = 1, at = 0, type: BiquadFilterType = "bandpass") {
  if (!ctx || !out || !noise) return;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f).connect(g).connect(out);
  const end = env(g, peak, 0.004, decay, at);
  src.start(ctx.currentTime + at, Math.random());
  src.stop(end + 0.02);
}

/** A sine that drops or rises: a drip, a tick, a bird. */
export function blip(from: number, to: number, peak = 0.15, decay = 0.08, at = 0) {
  if (!ctx || !out) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(from, ctx.currentTime + at);
  o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + at + decay);
  o.connect(g).connect(out);
  const end = env(g, peak, 0.003, decay, at);
  o.start(ctx.currentTime + at);
  o.stop(end + 0.02);
}

export const sfx = {
  step: () => puff(160 + Math.random() * 60, 0.09, 0.07, 0.8, 0, "lowpass"),
  cloth: () => { puff(900, 0.12, 0.25, 0.5); puff(2400, 0.05, 0.3, 0.6, 0.05); },
  paper: () => { puff(3200, 0.08, 0.12, 0.6); puff(1800, 0.06, 0.18, 0.7, 0.06); },
  set: () => puff(220, 0.2, 0.06, 1.2, 0, "lowpass"),
  clip: () => { puff(2600, 0.14, 0.03, 4); puff(1500, 0.1, 0.03, 4, 0.05); },
  glass: () => { blip(2100, 2050, 0.06, 0.25); blip(3170, 3120, 0.03, 0.2); },
  drip: () => blip(900 + Math.random() * 500, 300, 0.1, 0.06),
  plop: () => { blip(500, 180, 0.18, 0.09); puff(1200, 0.08, 0.15, 0.8, 0.02); },
  tick: () => puff(3800, 0.05, 0.015, 6),
  ding: () => { blip(1760, 1750, 0.2, 0.9); blip(2640, 2630, 0.08, 0.7); },
  drawer: () => { puff(300, 0.16, 0.35, 0.6, 0, "lowpass"); puff(180, 0.2, 0.06, 1, 0.33, "lowpass"); },
  blind: () => { for (let i = 0; i < 7; i++) puff(1400 + i * 120, 0.06, 0.03, 3, i * 0.05); },
  splash: (v = 1) => { puff(700, 0.14 * v, 0.2, 0.6); puff(2600, 0.07 * v, 0.28, 0.7, 0.03); },
  bird: () => {
    const base = 2600 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) blip(base * (1 + Math.random() * 0.2), base * (0.75 + Math.random() * 0.2), 0.035, 0.07, i * 0.11);
  },
  /** Liquid running into a cup: bubbles that rise in pitch as it fills. */
  pour: (seconds = 1.2) => {
    for (let t = 0; t < seconds; t += 0.045) blip(350 + t * 420 + Math.random() * 300, 250 + t * 300, 0.035, 0.04, t);
    puff(1800, 0.05, seconds, 0.4);
  },
};
