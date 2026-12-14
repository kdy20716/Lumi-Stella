import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('C:/Users/kdy02/.gemini/antigravity/brain/8bb878eb-0e78-4aab-85b3-17f019843716/scratch/trailer/raw/sfx_coldopen_tension.wav');
const SR = 48000;
const DUR = 8.4;
const N = Math.floor(SR * DUR);
const L = new Float32Array(N);
const R = new Float32Array(N);

// Deterministic PRNG
let seed = 918273;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 4294967296) * 2 - 1;
};

// Low-pass filtered storm wind & eerie tension drone (0.0s -> 4.4s)
let lp1 = 0, lp2 = 0, lp3 = 0, lp4 = 0;
let crackLP = 0, boomLP = 0;

for (let i = 0; i < N; i++) {
  const t = i / SR;
  const wn = rand();

  // 1) Brooding dark wind + sub-bass tension swell (0.0 -> 4.2s)
  if (t < 5.3) {
    // Wind swirl
    const windEnv = t < 4.2
      ? Math.min(1, t / 1.2) * (0.32 + 0.68 * Math.pow(t / 4.2, 1.5))
      : Math.exp(-(t - 4.2) * 3.8);
    lp1 += (wn - lp1) * 0.018;
    lp2 += (lp1 - lp2) * 0.014;
    const gust = 0.72 + 0.28 * Math.sin(t * 1.9);
    const wind = lp2 * 3.2 * windEnv * gust;

    // Ominous low sub-bass riser drone (44Hz -> 55Hz + minor-2nd eerie dissonance)
    const rise = Math.min(1, t / 4.2);
    const droneEnv = t < 4.2 ? Math.min(1, t / 1.5) * Math.pow(rise, 1.2) * 0.36 : Math.exp(-(t - 4.2) * 5.0) * 0.36;
    const f0 = 42 + rise * 14;
    const drone = (
      Math.sin(2 * Math.PI * f0 * t) * 0.65
      + Math.sin(2 * Math.PI * (f0 * 1.5) * t) * 0.25
      + Math.sin(2 * Math.PI * (f0 * 1.06) * t) * 0.18 // eerie dark beating tension
    ) * droneEnv;

    // Distant eerie high-pitched hollow wind whistle
    lp3 += (wn - lp3) * 0.08;
    const howl = Math.sin(2 * Math.PI * (310 + 40 * Math.sin(t * 0.8)) * t) * Math.abs(lp3) * 0.22 * windEnv;

    // Subtle tense muffled heartbeat thumps (1.05s, 2.05s, 2.95s, 3.68s)
    let hb = 0;
    for (const bt of [1.05, 2.05, 2.95, 3.68]) {
      const dt1 = t - bt;
      if (dt1 >= 0 && dt1 < 0.22) hb += Math.sin(2 * Math.PI * (54 - dt1 * 90) * dt1) * Math.exp(-dt1 * 18) * 0.42;
      const dt2 = t - (bt + 0.17);
      if (dt2 >= 0 && dt2 < 0.18) hb += Math.sin(2 * Math.PI * (48 - dt2 * 80) * dt2) * Math.exp(-dt2 * 22) * 0.28;
    }

    const pan = 0.5 + 0.22 * Math.sin(t * 1.3);
    L[i] += (wind * (1.2 - pan) + drone + howl * 0.8 + hb);
    R[i] += (wind * (0.2 + pan) + drone + howl * 1.1 + hb);
  }

  // 2) MASSIVE LIGHTNING CRACK + THUNDER BOOM ("쿠궁!!") at EXACT t = 4.20s!
  if (t >= 4.19 && t < 6.4) {
    const dt = t - 4.20;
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

  // 3) Quiet warm waking-up breath + soft distant morning bird chirp (5.4s -> 8.1s)
  if (t >= 5.3 && t < 8.3) {
    const wdt = t - 5.3;
    const roomEnv = Math.min(1, wdt / 0.6) * Math.min(1, (8.3 - t) / 0.6);
    lp4 += (wn - lp4) * 0.04;
    const air = lp4 * 0.06 * roomEnv;

    // Two gentle, natural soft morning bird tweets at t=6.15s and t=6.72s (very delicate & peaceful!)
    let bird = 0;
    for (const [bt, f1, f2, dur] of [[6.12, 2450, 3150, 0.16], [6.34, 2800, 3500, 0.14], [7.05, 2250, 2900, 0.18]]) {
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
