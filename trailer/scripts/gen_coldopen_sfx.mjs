import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '../assets/sfx_coldopen_tension.wav');
const SR = 48000;
const THUNDER_T = 8.0; // Exact 8.00s thunder strike + 0.20s silhouette flash!
const DUR = 12.2;
const N = Math.floor(SR * DUR);
const L = new Float32Array(N);
const R = new Float32Array(N);

// Deterministic PRNG
let seed = 918273;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 4294967296) * 2 - 1;
};

// Low-pass filtered storm wind & eerie tension drone (0.0s -> 8.0s)
let lp1 = 0, lp2 = 0, lp3 = 0, lp4 = 0;
let crackLP = 0, boomLP = 0;

for (let i = 0; i < N; i++) {
  const t = i / SR;
  const wn = rand();

  // 1) Brooding dark wind + sub-bass tension swell (0.0 -> 8.0s)
  if (t < THUNDER_T + 1.1) {
    // Wind swirl — slow ominous crescendo over full 8 seconds
    const windEnv = t < THUNDER_T
      ? Math.min(1, t / 1.5) * (0.28 + 0.72 * Math.pow(t / THUNDER_T, 1.45))
      : Math.exp(-(t - THUNDER_T) * 3.8);
    lp1 += (wn - lp1) * 0.018;
    lp2 += (lp1 - lp2) * 0.014;
    const gust = 0.72 + 0.28 * Math.sin(t * 1.45);
    const wind = lp2 * 3.2 * windEnv * gust;

    // Ominous low sub-bass riser drone (40Hz -> 56Hz + minor-2nd eerie dissonance)
    const rise = Math.min(1, t / THUNDER_T);
    const droneEnv = t < THUNDER_T
      ? Math.min(1, t / 2.0) * Math.pow(rise, 1.25) * 0.38
      : Math.exp(-(t - THUNDER_T) * 5.0) * 0.38;
    const f0 = 40 + rise * 16;
    const drone = (
      Math.sin(2 * Math.PI * f0 * t) * 0.65
      + Math.sin(2 * Math.PI * (f0 * 1.5) * t) * 0.25
      + Math.sin(2 * Math.PI * (f0 * 1.06) * t) * 0.18 // eerie dark beating tension
    ) * droneEnv;

    // Distant eerie high-pitched hollow wind whistle
    lp3 += (wn - lp3) * 0.08;
    const howl = Math.sin(2 * Math.PI * (300 + 45 * Math.sin(t * 0.65)) * t) * Math.abs(lp3) * 0.22 * windEnv;

    // Subtle tense muffled heartbeat thumps gradually accelerating toward 8.00s
    let hb = 0;
    const beats = [1.20, 2.50, 3.70, 4.80, 5.75, 6.55, 7.18, 7.62];
    for (let bi = 0; bi < beats.length; bi++) {
      const bt = beats[bi];
      const gain = 0.55 + 0.55 * (bi / (beats.length - 1));
      const dt1 = t - bt;
      if (dt1 >= 0 && dt1 < 0.22) hb += Math.sin(2 * Math.PI * (54 - dt1 * 90) * dt1) * Math.exp(-dt1 * 18) * 0.42 * gain;
      const dt2 = t - (bt + 0.17);
      if (dt2 >= 0 && dt2 < 0.18) hb += Math.sin(2 * Math.PI * (48 - dt2 * 80) * dt2) * Math.exp(-dt2 * 22) * 0.28 * gain;
    }

    const pan = 0.5 + 0.22 * Math.sin(t * 1.1);
    L[i] += (wind * (1.2 - pan) + drone + howl * 0.8 + hb);
    R[i] += (wind * (0.2 + pan) + drone + howl * 1.1 + hb);
  }

  // 2) MASSIVE LIGHTNING CRACK + THUNDER BOOM ("쿠궁!!") at EXACT t = 8.00s!
  if (t >= THUNDER_T - 0.01 && t < THUNDER_T + 2.2) {
    const dt = t - THUNDER_T;
    if (dt >= 0) {
      // Sharp electric whip crack (0.00 -> 0.14s)
      const crackEnv = Math.exp(-dt * 26) * 1.15 + (dt > 0.05 && dt < 0.22 ? Math.exp(-(dt - 0.06) * 22) * 0.75 : 0);
      crackLP += (wn - crackLP) * 0.45;
      const crack = crackLP * crackEnv * 1.45;

      // Deep chest-rattling thunder rumble + sub-drop ("쿠궁!!")
      const boomEnv = Math.min(1, dt / 0.015) * Math.exp(-dt * 2.15);
      boomLP += (wn - boomLP) * 0.025;
      const subDrop = Math.sin(2 * Math.PI * (82 * Math.exp(-dt * 2.2) + 28) * dt) * Math.exp(-dt * 3.1) * 0.85;
      const rumble = (boomLP * 4.5 + subDrop) * boomEnv;

      L[i] += crack * 0.95 + rumble;
      R[i] += crack * 1.05 + rumble * 0.96;
    }
  }

  // 3) Quiet warm waking-up breath + soft distant morning bird chirp (9.1s -> 12.1s)
  if (t >= THUNDER_T + 1.1 && t < THUNDER_T + 4.1) {
    const wdt = t - (THUNDER_T + 1.1);
    const roomEnv = Math.min(1, wdt / 0.6) * Math.min(1, (THUNDER_T + 4.1 - t) / 0.6);
    lp4 += (wn - lp4) * 0.04;
    const air = lp4 * 0.06 * roomEnv;

    // Gentle morning bird tweets during bedroom wake-up (shifted +3.80s)
    let bird = 0;
    for (const [bt, f1, f2, dur] of [[9.92, 2450, 3150, 0.16], [10.14, 2800, 3500, 0.14], [10.85, 2250, 2900, 0.18]]) {
      const bd = t - bt;
      if (bd >= 0 && bd < dur) {
        const u = bd / dur;
        const freq = f1 + (f2 - f1) * Math.sin(u * Math.PI);
        const env = Math.sin(u * Math.PI) * Math.sin(u * Math.PI) * 0.075;
        bird += Math.sin(2 * Math.PI * freq * bd) * env;
      }
    }
    L[i] += air + bird * 0.7;
    R[i] += air + bird * 1.1;
  }
}

// Soft limiter + 16-bit stereo WAV write
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + N * 4, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(N * 4, 40);

const clip = (x) => Math.max(-1, Math.min(1, Math.tanh(x * 1.1)));
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(clip(L[i]) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(clip(R[i]) * 32767), 44 + i * 4 + 2);
}
fs.writeFileSync(OUT, buf);
console.log('Generated sfx_coldopen_tension.wav:', (buf.length / 1024).toFixed(1), 'KB');
