// 효과음: 파일 없이 WebAudio 로 바로 합성 (8비트 게임기 느낌)
//  - 첫 클릭/키 입력 때 오디오가 켜짐 (브라우저 자동재생 정책)
import { playLumiCry } from './LumiCry';
type Wave = OscillatorType;
interface Tone { f: number; f2?: number; t: number; d: number; w?: Wave; v?: number }

let ctx: AudioContext | null = null;
let master: GainNode | null = null;   // 최종 출력 (효과음 버스 + 음악 버스)
let sfxBus: GainNode | null = null;
let sfxRev: ConvolverNode | null = null;   // 입체 공간 리버브 (총성 · 천둥 · 유리파쇄 · 전설기 울림용)
let sfxRevSend: GainNode | null = null;
let musicBus: GainNode | null = null;
let muted = (() => { try { return localStorage.getItem('sf:mute') === '1'; } catch { return false; } })();
let sfxVol = (() => { try { const v = Number(localStorage.getItem('sf:sfxVol')); return Number.isFinite(v) && localStorage.getItem('sf:sfxVol') !== null ? Math.max(0, Math.min(1, v)) : 0.8; } catch { return 0.8; } })();
let bgmVol = (() => { try { const v = Number(localStorage.getItem('sf:bgmVol')); return Number.isFinite(v) && localStorage.getItem('sf:bgmVol') !== null ? Math.max(0, Math.min(1, v)) : 0.8; } catch { return 0.8; } })();
let noiseBuf: AudioBuffer | null = null;
let stepsOn = (() => { try { return localStorage.getItem('sf:steps') !== '0'; } catch { return true; } })();
/** 발소리 전용 음량 (효과음 버스 안에서 한 번 더 줄임) */
let stepBus: GainNode | null = null;

function ac() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    // 'playback': 버퍼를 넉넉히 잡아서 다른 작업으로 컴퓨터가 바빠도 소리가 갈라지지 않게 (지연은 조금 늘어남)
    try { ctx = new C({ latencyHint: 'playback' }); } catch { ctx = new C(); }
    master = ctx.createGain(); master.gain.value = 1;
    // 음악 + 효과음이 겹쳐 합이 1 을 넘으면 '치직' 하고 깨지므로, 최종 출력 앞에 부드러운 리미터를 둠
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14; limiter.knee.value = 12; limiter.ratio.value = 6; limiter.attack.value = 0.004; limiter.release.value = 0.2;
    master.connect(limiter).connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = muted ? 0 : 1.05 * sfxVol; sfxBus.connect(master);
    // 1.35초 스테레오 룸 임펄스 리버브 생성 (외부 파일 없이 실제 공간 잔향 구현)
    try {
      const irLen = Math.floor(ctx.sampleRate * 1.35);
      const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const cd = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const env = Math.pow(1 - i / irLen, 2.7);
          lp += 0.22 * ((Math.random() * 2 - 1) - lp);
          cd[i] = lp * env;
        }
      }
      sfxRev = ctx.createConvolver(); sfxRev.buffer = ir;
      sfxRevSend = ctx.createGain(); sfxRevSend.gain.value = 0.42;
      sfxRevSend.connect(sfxRev).connect(sfxBus);
    } catch { sfxRev = null; sfxRevSend = null; }
    musicBus = ctx.createGain(); musicBus.gain.value = bgmVol; musicBus.connect(master);
    stepBus = ctx.createGain(); stepBus.gain.value = 0.72; stepBus.connect(sfxBus);
    if (document.hidden || !document.hasFocus()) master.gain.value = 0;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => ac(), { once: false, passive: true });
// 탭이 다시 보일 때 오디오가 멈춰 있으면 깨움
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') void ctx.resume().catch(() => { /* 무시 */ }); });

// 다른 탭 · 다른 창(앱)으로 가 있는 동안은 소리를 끔 (돌아오면 부드럽게 다시 켬)
function backgroundMute() {
  if (!ctx || !master) return;
  const away = document.hidden || !document.hasFocus();
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setTargetAtTime(away ? 0 : 1, ctx.currentTime, away ? 0.03 : 0.12);
}
document.addEventListener('visibilitychange', backgroundMute);
window.addEventListener('blur', backgroundMute);
window.addEventListener('focus', backgroundMute);
window.addEventListener('pagehide', backgroundMute);

function tone({ f, f2, t, d, w = 'square', v = 0.5 }: Tone) {
  const c = ac(); if (!c || !sfxBus || muted) return;
  const o = c.createOscillator(), g = c.createGain();
  const t0 = c.currentTime + t;
  o.type = w; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g).connect(sfxBus); o.start(t0); o.stop(t0 + d + 0.02);
  o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* 무시 */ } };
}
function noise(t: number, d: number, v = 0.4, lp = 2400, hp = 0) {
  const c = ac(); if (!c || !sfxBus || !noiseBuf || muted) return;
  const s = c.createBufferSource(); s.buffer = noiseBuf;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
  const g = c.createGain(); const t0 = c.currentTime + t;
  g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  let node: AudioNode = s.connect(f);
  let hNode: BiquadFilterNode | null = null;
  if (hp) { hNode = c.createBiquadFilter(); hNode.type = 'highpass'; hNode.frequency.value = hp; node = node.connect(hNode); }
  node.connect(g).connect(sfxBus); s.start(t0); s.stop(t0 + d + 0.02);
  s.onended = () => { try { s.disconnect(); f.disconnect(); hNode?.disconnect(); g.disconnect(); } catch { /* 무시 */ } };
}
const seq = (notes: number[], step: number, w: Wave = 'square', v = 0.35, len = step * 0.9) => notes.forEach((f, i) => f && tone({ f, t: i * step, d: len, w, v }));
const N = (n: string) => { const m = /^([A-G])(#?)(\d)$/.exec(n)!; const i = 'C D EF G A B'.indexOf(m[1]) + (m[2] ? 1 : 0); return 440 * 2 ** ((i - 9) / 12 + (Number(m[3]) - 4)); };

/** 필터 노이즈 한 번 (대역 통과 · 저역 · 고역 · 짧은 어택) — 발소리 · 생활 효과음용 */
interface Burst { t?: number; d: number; v: number; bp?: number; q?: number; lp?: number; hp?: number; a?: number; bus?: GainNode | null }
function burst({ t = 0, d, v, bp, q = 1, lp, hp, a = 0.003, bus }: Burst) {
  const c = ac(); const out = bus ?? sfxBus; if (!c || !out || !noiseBuf || muted) return;
  const s = c.createBufferSource(); s.buffer = noiseBuf;
  // 같은 노이즈의 다른 부분을 써서 매번 결이 조금씩 다르게
  const off = Math.random() * (noiseBuf.duration - d - 0.05);
  let node: AudioNode = s;
  const clean: AudioNode[] = [s];
  if (bp) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = bp; f.Q.value = q; node = node.connect(f); clean.push(f); }
  if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node = node.connect(f); clean.push(f); }
  if (hp) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node = node.connect(f); clean.push(f); }
  const g = c.createGain(); const t0 = c.currentTime + t;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  node.connect(g).connect(out); s.start(t0, Math.max(0, off)); s.stop(t0 + d + 0.02);
  s.onended = () => { try { for (const n of clean) n.disconnect(); g.disconnect(); } catch { /* 무시 */ } };
}
/** 짧은 음 (발소리 버스로 보낼 수 있는 버전) */
function ping(f: number, f2: number | undefined, t: number, d: number, w: Wave, v: number, bus?: GainNode | null) {
  const c = ac(); const out = bus ?? sfxBus; if (!c || !out || muted) return;
  const o = c.createOscillator(), g = c.createGain(); const t0 = c.currentTime + t;
  o.type = w; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g).connect(out); o.start(t0); o.stop(t0 + d + 0.02);
  o.onended = () => { try { o.disconnect(); g.disconnect(); } catch { /* 무시 */ } };
}

// ── 발소리: 바닥 재질별 (내 캐릭터만 재생) ─────────────
export type Surface = 'dirt' | 'grass' | 'tallgrass' | 'stone' | 'wood' | 'tile' | 'sand' | 'snow' | 'water' | 'cave' | 'ice';
/** p: 음높이 배율, v: 음량 배율 (걸음마다 조금씩 다르게) */
const STEPS: Record<Surface, (p: number, v: number, b: GainNode | null) => void> = {
  // 흙: 둔한 "툭" + 짧은 마찰
  dirt: (p, v, b) => { burst({ d: 0.07, v: 0.22 * v, lp: 650 * p, bus: b }); ping(95 * p, 60 * p, 0, 0.05, 'triangle', 0.1 * v, b); },
  // 잔디: 부드러운 "삭"
  grass: (p, v, b) => { burst({ d: 0.06, v: 0.1 * v, hp: 1500 * p, lp: 5200, a: 0.008, bus: b }); burst({ t: 0.018, d: 0.04, v: 0.06 * v, hp: 2200 * p, lp: 6000, bus: b }); },
  // 풀숲: "사사삭" 세 겹 (조금 크게)
  tallgrass: (p, v, b) => { for (let i = 0; i < 3; i++) burst({ t: i * 0.032 + Math.random() * 0.01, d: 0.075, v: (0.13 - i * 0.025) * v, hp: 2000 * p + i * 400, lp: 7500, a: 0.01, bus: b }); },
  // 돌길: 딱딱한 "톡"
  stone: (p, v, b) => { burst({ d: 0.03, v: 0.24 * v, bp: 2300 * p, q: 2.5, bus: b }); ping(820 * p, 520 * p, 0, 0.025, 'sine', 0.05 * v, b); },
  // 나무 바닥 · 부두: 속이 빈 "통"
  wood: (p, v, b) => { ping(170 * p, 120 * p, 0, 0.075, 'triangle', 0.16 * v, b); burst({ d: 0.04, v: 0.12 * v, bp: 950 * p, q: 1.5, bus: b }); },
  // 실내 타일: 매끈한 "탁"
  tile: (p, v, b) => { burst({ d: 0.022, v: 0.16 * v, bp: 3400 * p, q: 2, bus: b }); ping(1250 * p, undefined, 0, 0.015, 'sine', 0.035 * v, b); },
  // 모래: 사각사각 잘게 부서짐
  sand: (p, v, b) => { for (let i = 0; i < 4; i++) burst({ t: i * 0.013, d: 0.03, v: 0.08 * v, hp: 1400 * p, lp: 4800, bus: b }); },
  // 눈: 뽀드득 (압축음 + 높은 끽)
  snow: (p, v, b) => { burst({ d: 0.1, v: 0.16 * v, bp: 1150 * p, q: 0.9, a: 0.02, bus: b }); burst({ t: 0.03, d: 0.05, v: 0.07 * v, bp: 2600 * p, q: 3, bus: b }); ping(1900 * p, 1500 * p, 0.02, 0.03, 'sine', 0.018 * v, b); },
  // 얕은 물 · 늪: 찰방
  water: (p, v, b) => { burst({ d: 0.13, v: 0.13 * v, hp: 500, lp: 3200 * p, a: 0.006, bus: b }); ping(520 * p, 240 * p, 0.01, 0.08, 'sine', 0.05 * v, b); },
  // 동굴: 돌 소리 + 짧은 메아리 두 번
  cave: (p, v, b) => { for (const [t, k] of [[0, 1], [0.09, 0.35], [0.18, 0.14]] as const) { burst({ t, d: 0.035, v: 0.2 * v * k, bp: 1700 * p, q: 2, bus: b }); ping(300 * p, 200 * p, t, 0.03, 'triangle', 0.06 * v * k, b); } },
  // 얼음: 높은 "틱"
  ice: (p, v, b) => { ping(2300 * p, 2000 * p, 0, 0.022, 'sine', 0.05 * v, b); burst({ d: 0.02, v: 0.1 * v, hp: 3800, bus: b }); },
};

const SOUNDS: Record<string, () => void> = {
  // UI
  blip: () => tone({ f: 880, t: 0, d: 0.04, v: 0.18 }),
  talk: () => tone({ f: 520 + Math.random() * 90, t: 0, d: 0.035, w: 'triangle', v: 0.22 }),
  menu: () => { tone({ f: 660, t: 0, d: 0.05, v: 0.2 }); tone({ f: 990, t: 0.05, d: 0.06, v: 0.2 }); },
  confirm: () => seq([N('C5'), N('E5'), N('G5')], 0.05, 'square', 0.22),
  cancel: () => tone({ f: 500, f2: 260, t: 0, d: 0.12, v: 0.2 }),
  error: () => { tone({ f: 180, t: 0, d: 0.09, w: 'sawtooth', v: 0.2 }); tone({ f: 150, t: 0.1, d: 0.12, w: 'sawtooth', v: 0.2 }); },
  open: () => { noise(0, 0.08, 0.15, 3000, 600); tone({ f: 330, f2: 660, t: 0, d: 0.12, w: 'triangle', v: 0.25 }); },
  // 필드
  hoe: () => { noise(0, 0.12, 0.35, 700); tone({ f: 110, f2: 60, t: 0, d: 0.1, w: 'triangle', v: 0.35 }); },
  water: () => { for (let i = 0; i < 4; i++) noise(i * 0.05, 0.08, 0.12, 4500, 1500); },
  axe: () => { noise(0, 0.07, 0.4, 2600); tone({ f: 240, f2: 120, t: 0, d: 0.08, w: 'square', v: 0.25 }); },
  pick: () => { tone({ f: 1500, t: 0, d: 0.05, w: 'square', v: 0.2 }); noise(0, 0.1, 0.3, 5000, 1200); },
  pickup: () => seq([N('E5'), N('B5')], 0.06, 'square', 0.25),
  plant: () => { noise(0, 0.08, 0.2, 1200); tone({ f: 400, f2: 600, t: 0.04, d: 0.08, w: 'triangle', v: 0.2 }); },
  coin: () => { tone({ f: N('B5'), t: 0, d: 0.06, v: 0.25 }); tone({ f: N('E6'), t: 0.06, d: 0.16, v: 0.25 }); },
  door: () => { noise(0, 0.15, 0.25, 800); tone({ f: 180, f2: 120, t: 0.02, d: 0.15, w: 'triangle', v: 0.3 }); },
  warp: () => tone({ f: 300, f2: 900, t: 0, d: 0.25, w: 'triangle', v: 0.2 }),
  splash: () => { noise(0, 0.3, 0.3, 3000, 400); tone({ f: 600, f2: 200, t: 0, d: 0.2, w: 'sine', v: 0.2 }); },
  bite: () => seq([N('A5'), N('A5')], 0.08, 'square', 0.3),
  emote: () => tone({ f: 700, f2: 1100, t: 0, d: 0.1, w: 'triangle', v: 0.25 }),
  eat: () => { for (let i = 0; i < 3; i++) noise(i * 0.12, 0.06, 0.25, 1600); },
  sleep: () => seq([N('G4'), N('E4'), N('C4')], 0.22, 'triangle', 0.25, 0.3),
  phone: () => seq([N('E6'), N('C6'), N('E6'), N('G6')], 0.07, 'square', 0.18),
  item: () => seq([N('C5'), N('E5'), N('G5'), N('C6')], 0.09, 'square', 0.25),
  surprise: () => tone({ f: 900, f2: 1400, t: 0, d: 0.12, w: 'square', v: 0.25 }),
  hop: () => tone({ f: 300, f2: 700, t: 0, d: 0.1, w: 'square', v: 0.18 }),
  dash: () => { noise(0, 0.2, 0.2, 2000, 400); tone({ f: 800, f2: 200, t: 0, d: 0.2, w: 'triangle', v: 0.15 }); },
  // 생활 · 상호작용
  door_wood: () => { ping(150, 205, 0, 0.22, 'sawtooth', 0.05); burst({ d: 0.12, v: 0.18, lp: 700 }); burst({ t: 0.2, d: 0.08, v: 0.22, lp: 500 }); ping(110, 70, 0.2, 0.08, 'triangle', 0.2); },
  door_bell: () => { burst({ d: 0.08, v: 0.12, lp: 900 }); for (const [f, t] of [[N('A6'), 0], [N('E7'), 0.05], [N('A6'), 0.13]] as const) ping(f, undefined, t, 0.45, 'sine', 0.09); },
  door_auto: () => { burst({ d: 0.32, v: 0.14, hp: 900, lp: 5200, a: 0.12 }); ping(880, 1320, 0.02, 0.06, 'sine', 0.06); ping(1320, undefined, 0.09, 0.08, 'sine', 0.05); },
  cave_enter: () => { burst({ d: 0.6, v: 0.18, lp: 420, a: 0.15 }); ping(140, 90, 0.05, 0.4, 'triangle', 0.08); },
  stairs: () => { for (let i = 0; i < 4; i++) { burst({ t: i * 0.09, d: 0.05, v: 0.32, bp: 1500 - i * 150, q: 2 }); } },
  page: () => { burst({ d: 0.06, v: 0.16, hp: 2200, lp: 7000, a: 0.01 }); burst({ t: 0.08, d: 0.05, v: 0.1, hp: 2600, lp: 7000, a: 0.01 }); },
  mailbox: () => { ping(1400, 900, 0, 0.03, 'square', 0.1); burst({ d: 0.05, v: 0.2, bp: 2600, q: 3 }); ping(600, 500, 0.06, 0.05, 'square', 0.06); },
  ship: () => { burst({ d: 0.06, v: 0.14, bp: 1200 }); ping(120, 70, 0.08, 0.14, 'triangle', 0.3); burst({ t: 0.08, d: 0.12, v: 0.25, lp: 500 }); },
  chest: () => { ping(210, 260, 0, 0.14, 'sawtooth', 0.04); burst({ d: 0.1, v: 0.12, lp: 800 }); ping(150, 110, 0.12, 0.06, 'triangle', 0.18); },
  bed: () => { burst({ d: 0.35, v: 0.22, lp: 1400, a: 0.08 }); burst({ t: 0.25, d: 0.3, v: 0.15, lp: 1100, a: 0.08 }); },
  craft_bench: () => { for (const t of [0, 0.14, 0.28]) { ping(1500, 1200, t, 0.03, 'square', 0.12); burst({ t, d: 0.05, v: 0.2, bp: 3000, q: 2 }); } ping(N('G6'), undefined, 0.46, 0.35, 'sine', 0.14); ping(N('C7'), undefined, 0.5, 0.4, 'sine', 0.1); },
  craft_fire: () => { burst({ d: 0.5, v: 0.22, lp: 1300, a: 0.12 }); burst({ t: 0.1, d: 0.3, v: 0.12, bp: 2500, q: 1 }); ping(90, 60, 0, 0.4, 'triangle', 0.14); ping(N('E6'), undefined, 0.55, 0.3, 'sine', 0.12); },
  craft_lab: () => { for (const [f, t] of [[1200, 0], [1600, 0.08], [1200, 0.16], [2000, 0.24]] as const) ping(f, undefined, t, 0.05, 'square', 0.08); burst({ t: 0.05, d: 0.35, v: 0.06, bp: 500, q: 4, a: 0.05 }); ping(N('C7'), undefined, 0.38, 0.3, 'sine', 0.12); },
  harvest: () => { burst({ d: 0.05, v: 0.2, lp: 1800 }); ping(320, 880, 0.02, 0.09, 'sine', 0.22); ping(N('E6'), undefined, 0.1, 0.08, 'square', 0.08); },
  forage: () => { burst({ d: 0.08, v: 0.12, hp: 1800, lp: 6000, a: 0.01 }); ping(760, 1100, 0.07, 0.05, 'triangle', 0.18); },
  rock_break: () => { burst({ d: 0.28, v: 0.4, lp: 1600 }); ping(130, 50, 0, 0.2, 'triangle', 0.3); for (let i = 0; i < 3; i++) burst({ t: 0.08 + i * 0.05, d: 0.04, v: 0.15, bp: 2500 + i * 600, q: 3 }); },
  sparkle: () => { for (const [f, t] of [[N('E6'), 0], [N('B6'), 0.06], [N('E7'), 0.12]] as const) ping(f, undefined, t, 0.2, 'sine', 0.1); },
  cast: () => { burst({ d: 0.22, v: 0.14, hp: 900, lp: 4000, a: 0.06 }); ping(950, 320, 0, 0.22, 'sine', 0.06); },
  plop: () => { ping(900, 280, 0, 0.08, 'sine', 0.2); burst({ t: 0.02, d: 0.12, v: 0.1, hp: 600, lp: 3000 }); },
  reel: () => { for (let i = 0; i < 10; i++) burst({ t: i * 0.035, d: 0.02, v: 0.28, bp: 3200, q: 3 }); },
  fish_catch: () => { burst({ d: 0.25, v: 0.25, hp: 400, lp: 3500 }); seq([0, N('C5'), N('E5'), N('G5'), N('C6')], 0.07, 'square', 0.2); },
  fish_lose: () => { burst({ d: 0.3, v: 0.2, hp: 300, lp: 2200 }); ping(400, 180, 0.05, 0.25, 'triangle', 0.15); },
  potion: () => { ping(600, 1400, 0, 0.06, 'sine', 0.18); burst({ t: 0.06, d: 0.15, v: 0.08, bp: 3000, q: 2 }); seq([0, N('G6'), N('C7')], 0.06, 'sine', 0.1); },
  bin_lid: () => { ping(260, 200, 0, 0.06, 'square', 0.06); burst({ d: 0.05, v: 0.14, lp: 900 }); },
  sit: () => { burst({ d: 0.12, v: 0.12, lp: 900, a: 0.02 }); ping(140, 110, 0.02, 0.08, 'triangle', 0.08); },
  heal_machine: () => { for (let i = 0; i < 4; i++) ping(N('C6') * (1 + i * 0.26), undefined, i * 0.1, 0.09, 'triangle', 0.12); },
  shop_buy: () => { ping(N('A6'), undefined, 0, 0.1, 'sine', 0.12); ping(N('E7'), undefined, 0.07, 0.25, 'sine', 0.12); burst({ d: 0.05, v: 0.1, bp: 3000, q: 3 }); },
  piano: () => seq([N('C5'), N('E5'), N('G5'), N('E5'), N('C6')], 0.12, 'triangle', 0.18, 0.2),
  phone_open: () => { ping(N('C6'), undefined, 0, 0.05, 'sine', 0.1); ping(N('G6'), undefined, 0.05, 0.08, 'sine', 0.1); burst({ d: 0.04, v: 0.06, bp: 4000, q: 3 }); },
  phone_close: () => { ping(N('G6'), undefined, 0, 0.05, 'sine', 0.08); ping(N('C6'), undefined, 0.05, 0.07, 'sine', 0.08); },
  roar: () => { ping(140, 70, 0, 0.9, 'sawtooth', 0.16); ping(210, 95, 0.02, 0.85, 'square', 0.07); burst({ d: 0.9, v: 0.3, lp: 900, a: 0.08 }); ping(420, 180, 0.1, 0.6, 'sawtooth', 0.05); },
  unfold: () => { burst({ d: 0.05, v: 0.12, bp: 2400, q: 3 }); ping(420, 640, 0.05, 0.18, 'triangle', 0.07); burst({ t: 0.42, d: 0.04, v: 0.2, bp: 3200, q: 4 }); ping(1320, undefined, 0.44, 0.05, 'square', 0.06); },
  horn: () => { for (const [f, t, d] of [[196, 0, 0.55], [247, 0.05, 0.5], [196, 0.75, 0.9], [247, 0.8, 0.85]] as const) ping(f, f * 0.99, t, d, 'sawtooth', 0.05); burst({ d: 1.2, v: 0.06, lp: 500, a: 0.3 }); },
  waves: () => { for (let i = 0; i < 3; i++) burst({ t: i * 0.5, d: 0.6, v: 0.12, lp: 900, hp: 150, a: 0.25 }); },
  ocarina: () => { const notes = [N('D5'), N('F5'), N('A5'), N('D6'), N('C6'), N('A5'), N('G5'), N('A5')]; notes.forEach((f, i) => ping(f, undefined, i * 0.32, 0.36, 'sine', 0.13)); notes.forEach((f, i) => ping(f * 2, undefined, i * 0.32 + 0.01, 0.2, 'sine', 0.02)); },
  tap: () => { burst({ d: 0.015, v: 0.08, bp: 4200, q: 3 }); ping(1800, undefined, 0, 0.015, 'sine', 0.03); },
  bike_bell: () => { ping(N('E7'), undefined, 0, 0.08, 'sine', 0.14); ping(N('E7'), undefined, 0.09, 0.14, 'sine', 0.14); },
  // 체육관 기믹
  card_flip: () => { burst({ d: 0.04, v: 0.14, bp: 2200, q: 2 }); ping(520, 760, 0.01, 0.06, 'triangle', 0.12); },
  puzzle_ok: () => seq([N('C5'), N('E5'), N('G5'), N('C6')], 0.06, 'triangle', 0.22, 0.14),
  puzzle_ng: () => { tone({ f: 220, f2: 140, t: 0, d: 0.14, w: 'sawtooth', v: 0.16 }); tone({ f: 165, f2: 110, t: 0.12, d: 0.16, w: 'sawtooth', v: 0.14 }); },
  snow_smash: () => { burst({ d: 0.24, v: 0.35, lp: 2400 }); ping(180, 65, 0, 0.16, 'triangle', 0.24); for (let i = 0; i < 3; i++) burst({ t: 0.04 + i * 0.04, d: 0.05, v: 0.16, bp: 3200 + i * 500, q: 2 }); },
  laser_hit: () => { ping(N('A5'), N('E6'), 0, 0.12, 'sine', 0.16); ping(N('A6'), undefined, 0.06, 0.18, 'triangle', 0.12); },
  lever: () => { ping(280, 520, 0, 0.07, 'square', 0.12); burst({ d: 0.06, v: 0.18, bp: 1800, q: 3 }); },
  note0: () => ping(N('C5'), undefined, 0, 0.26, 'triangle', 0.24),
  note1: () => ping(N('E5'), undefined, 0, 0.26, 'triangle', 0.24),
  note2: () => ping(N('G5'), undefined, 0, 0.26, 'triangle', 0.24),
  note3: () => ping(N('C6'), undefined, 0, 0.30, 'triangle', 0.24),
  // 생활 도감 · 요리 · 배고픔
  jingle_dex: () => {
    seq([N('C5'), N('E5'), N('A5'), N('C6')], 0.075, 'triangle', 0.24, 0.14);
    ping(N('E6'), undefined, 0.31, 0.28, 'sine', 0.14);
  },
  cook: () => {
    for (let i = 0; i < 4; i++) burst({ t: i * 0.08, d: 0.11, v: 0.16, hp: 1400, lp: 5500 });
    seq([0, N('E5'), N('G5'), N('C6')], 0.09, 'triangle', 0.2, 0.15);
  },
  stomach: () => {
    ping(145, 85, 0, 0.18, 'sine', 0.18);
    ping(125, 75, 0.2, 0.22, 'triangle', 0.14);
  },
  // 배틀
  encounter: () => { for (let i = 0; i < 6; i++) tone({ f: i % 2 ? 660 : 880, t: i * 0.06, d: 0.05, v: 0.22 }); },
  hit: () => { noise(0, 0.12, 0.45, 1800); tone({ f: 160, f2: 60, t: 0, d: 0.12, w: 'square', v: 0.3 }); },
  superHit: () => { noise(0, 0.22, 0.55, 3200); tone({ f: 220, f2: 50, t: 0, d: 0.22, w: 'sawtooth', v: 0.35 }); },
  weakHit: () => noise(0, 0.08, 0.25, 900),
  buff: () => seq([N('C5'), N('G5'), N('C6')], 0.06, 'triangle', 0.25),
  debuff: () => seq([N('C6'), N('G5'), N('C5')], 0.06, 'triangle', 0.25),
  heal: () => seq([N('C5'), N('E5'), N('G5'), N('C6'), N('E6')], 0.07, 'triangle', 0.25),
  faint: () => tone({ f: 500, f2: 60, t: 0, d: 0.5, w: 'square', v: 0.25 }),
  throw: () => tone({ f: 300, f2: 1200, t: 0, d: 0.3, w: 'triangle', v: 0.2 }),
  shake: () => { tone({ f: 200, t: 0, d: 0.05, v: 0.2 }); tone({ f: 160, t: 0.08, d: 0.05, v: 0.2 }); },
  catch: () => seq([N('G4'), N('C5'), N('E5'), N('G5'), 0, N('E5'), N('G5')], 0.1, 'square', 0.28),
  levelup: () => seq([N('C5'), N('D5'), N('E5'), N('G5'), N('C6')], 0.08, 'square', 0.28),
  win: () => seq([N('G4'), N('C5'), N('E5'), N('G5'), 0, N('E5'), N('G5'), N('C6')], 0.11, 'square', 0.28),
  send: () => tone({ f: 400, f2: 1000, t: 0, d: 0.15, w: 'triangle', v: 0.25 }),
  // ── 스킬별 전용 효과음 (38종 전 기술 맞춤 합성) ──
  // 노말
  sk_tackle: () => { burst({ d: 0.12, v: 0.22, lp: 1600 }); tone({ f: 220, f2: 75, t: 0.06, d: 0.12, w: 'triangle', v: 0.34 }); },
  sk_slash: () => { burst({ d: 0.08, v: 0.3, hp: 1800, lp: 6500 }); tone({ f: 1400, f2: 320, t: 0, d: 0.08, w: 'sawtooth', v: 0.14 }); },
  sk_roar: () => { tone({ f: 165, f2: 78, t: 0, d: 0.52, w: 'sawtooth', v: 0.2 }); burst({ d: 0.48, v: 0.26, lp: 950, a: 0.05 }); },
  sk_dash: () => { burst({ d: 0.16, v: 0.24, hp: 1400, lp: 6200 }); tone({ f: 520, f2: 1900, t: 0, d: 0.11, w: 'triangle', v: 0.2 }); tone({ f: 1900, f2: 440, t: 0.1, d: 0.1, w: 'sine', v: 0.14 }); },
  sk_roll: () => { for (let i = 0; i < 4; i++) { burst({ t: i * 0.065, d: 0.07, v: 0.22, lp: 700 + i * 180 }); tone({ f: 110 + i * 25, f2: 85 + i * 20, t: i * 0.065, d: 0.06, w: 'triangle', v: 0.22 }); } },
  sk_puff: () => { tone({ f: 340, f2: 760, t: 0, d: 0.18, w: 'sine', v: 0.22 }); seq([N('G5'), N('B5'), N('D6')], 0.055, 'triangle', 0.16); },
  // 풀
  sk_leaves: () => { for (let i = 0; i < 5; i++) { burst({ t: i * 0.055, d: 0.07, v: 0.2, hp: 2000, lp: 7200 }); ping(1200 + i * 120, 620, i * 0.055, 0.05, 'triangle', 0.1); } },
  sk_whip: () => { burst({ d: 0.09, v: 0.26, hp: 1500, lp: 5800 }); tone({ f: 980, f2: 240, t: 0.03, d: 0.09, w: 'sawtooth', v: 0.16 }); },
  sk_sunheal: () => { seq([N('C5'), N('E5'), N('G5'), N('B5'), N('E6')], 0.075, 'sine', 0.2, 0.26); },
  sk_spore: () => { ping(280, 740, 0, 0.12, 'sine', 0.22); for (let i = 0; i < 4; i++) burst({ t: 0.06 + i * 0.05, d: 0.1, v: 0.16, bp: 1800 + i * 450, q: 2 }); },
  sk_powder: () => { for (let i = 0; i < 5; i++) { burst({ t: i * 0.06, d: 0.12, v: 0.14, hp: 2400, lp: 7000, a: 0.02 }); ping(1400 + i * 140, 1600 + i * 100, i * 0.06, 0.07, 'sine', 0.08); } },
  // 물
  sk_bubbles: () => { for (let i = 0; i < 6; i++) ping(340 + i * 95, 760 + i * 110, i * 0.05, 0.07, 'sine', 0.18); },
  sk_jet: () => { burst({ d: 0.36, v: 0.32, hp: 700, lp: 4200, a: 0.04 }); tone({ f: 780, f2: 340, t: 0, d: 0.32, w: 'triangle', v: 0.18 }); },
  sk_shield: () => { seq([N('D5'), N('A5'), N('D6'), N('F#6')], 0.065, 'sine', 0.18, 0.24); burst({ d: 0.22, v: 0.14, bp: 2200, q: 3 }); },
  sk_wave: () => { burst({ d: 0.55, v: 0.34, hp: 220, lp: 2400, a: 0.14 }); tone({ f: 220, f2: 95, t: 0.12, d: 0.42, w: 'sine', v: 0.24 }); },
  // 불
  sk_fireball: () => { burst({ d: 0.28, v: 0.3, lp: 1800, a: 0.04 }); tone({ f: 340, f2: 140, t: 0, d: 0.22, w: 'sawtooth', v: 0.16 }); },
  sk_flameslash: () => { burst({ d: 0.18, v: 0.34, hp: 800, lp: 4200 }); tone({ f: 1100, f2: 260, t: 0, d: 0.15, w: 'sawtooth', v: 0.2 }); },
  sk_heat: () => { burst({ d: 0.65, v: 0.32, bp: 900, q: 0.8, a: 0.15 }); tone({ f: 140, f2: 240, t: 0, d: 0.55, w: 'sawtooth', v: 0.14 }); },
  // 땅
  sk_rocks: () => { for (let i = 0; i < 3; i++) { burst({ t: i * 0.09, d: 0.14, v: 0.34, lp: 1300 }); tone({ f: 140 - i * 15, f2: 52, t: i * 0.09, d: 0.12, w: 'triangle', v: 0.28 }); } },
  sk_sand: () => { burst({ d: 0.42, v: 0.28, hp: 1800, lp: 5800, a: 0.06 }); },
  sk_quake: () => { burst({ d: 0.72, v: 0.42, lp: 480, a: 0.06 }); tone({ f: 78, f2: 38, t: 0, d: 0.7, w: 'sawtooth', v: 0.26 }); tone({ f: 56, f2: 32, t: 0.04, d: 0.65, w: 'triangle', v: 0.3 }); },
  // 바람
  sk_peck: () => { ping(1450, 520, 0, 0.045, 'square', 0.18); burst({ d: 0.03, v: 0.2, bp: 3400, q: 2.5 }); },
  sk_gust: () => { burst({ d: 0.34, v: 0.28, bp: 1400, q: 1.2, a: 0.06 }); tone({ f: 680, f2: 360, t: 0, d: 0.3, w: 'sine', v: 0.14 }); },
  sk_tornado: () => { burst({ d: 0.75, v: 0.34, bp: 1100, q: 2.0, a: 0.14 }); tone({ f: 280, f2: 880, t: 0, d: 0.38, w: 'triangle', v: 0.18 }); tone({ f: 880, f2: 260, t: 0.36, d: 0.38, w: 'triangle', v: 0.16 }); },
  // 빛
  sk_flash: () => { ping(N('A6'), N('E7'), 0, 0.18, 'sine', 0.22); burst({ d: 0.14, v: 0.22, hp: 3200 }); },
  sk_thunder: () => { burst({ d: 0.09, v: 0.42, hp: 2600 }); burst({ t: 0.05, d: 0.5, v: 0.38, lp: 900 }); tone({ f: 1500, f2: 90, t: 0, d: 0.16, w: 'sawtooth', v: 0.16 }); },
  /** 백만볼트: 한 방짜리라 번개폭풍의 잔벼락보다 크고 묵직하게 */
  sk_thunderbolt: () => { burst({ d: 0.12, v: 0.42, hp: 2200 }); burst({ t: 0.03, d: 0.7, v: 0.6, lp: 1000 }); tone({ f: 1500, f2: 70, t: 0, d: 0.22, w: 'sawtooth', v: 0.17 }); tone({ f: 85, f2: 40, t: 0.04, d: 0.55, w: 'triangle', v: 0.24 }); },
  sk_trickroom: () => { tone({ f: 660, f2: 165, t: 0, d: 0.5, w: 'triangle', v: 0.24 }); tone({ f: 165, f2: 660, t: 0.45, d: 0.6, w: 'triangle', v: 0.22 }); ping(N('F#6'), N('C5'), 0.1, 0.7, 'sine', 0.14); },
  sk_dragondance: () => { tone({ f: 98, f2: 196, t: 0, d: 0.7, w: 'sawtooth', v: 0.2 }); burst({ d: 0.7, v: 0.22, hp: 300, lp: 2600, a: 0.2 }); seq([N('D5'), N('F5'), N('A5'), N('D6')], 0.13, 'triangle', 0.18, 0.22); },
  sk_meteormash: () => { burst({ d: 0.45, v: 0.46, lp: 1000 }); ping(N('E6'), N('B5'), 0, 0.45, 'square', 0.12); ping(N('G#6'), N('E6'), 0.02, 0.6, 'sine', 0.2); },
  sk_stars: () => { seq([N('E6'), N('B6'), N('G#6'), N('E7')], 0.055, 'sine', 0.16, 0.22); },
  sk_lightheal: () => { seq([N('C5'), N('G5'), N('C6'), N('E6'), N('G6')], 0.07, 'sine', 0.2, 0.28); },
  sk_meteor_fall: () => { tone({ f: 1100, f2: 130, t: 0, d: 0.44, w: 'sawtooth', v: 0.18 }); burst({ d: 0.44, v: 0.26, lp: 2200, a: 0.06 }); },
  sk_meteor_hit: () => { burst({ d: 0.55, v: 0.46, lp: 1200 }); tone({ f: 120, f2: 34, t: 0, d: 0.5, w: 'sawtooth', v: 0.32 }); },
  // ── 전설 9종 시그니처 스킬 전용 사운드 ──
  sk_genesis: () => {
    tone({ f: 110, f2: 220, t: 0, d: 0.65, w: 'sawtooth', v: 0.22 });
    seq([N('C5'), N('E5'), N('G5'), N('B5'), N('D6'), N('G6'), N('C7')], 0.05, 'sine', 0.18, 0.32);
    burst({ t: 0.12, d: 0.6, v: 0.34, hp: 600, lp: 5500, a: 0.08 });
  },
  sk_starstorm: () => {
    seq([N('E5'), N('B5'), N('E6'), N('G#6'), N('B6'), N('E7')], 0.055, 'sine', 0.18, 0.26);
    burst({ t: 0.08, d: 0.55, v: 0.24, hp: 2200, lp: 7200, a: 0.08 });
  },
  sk_abyss: () => {
    burst({ d: 0.78, v: 0.42, hp: 160, lp: 2100, a: 0.12 });
    tone({ f: 180, f2: 52, t: 0, d: 0.72, w: 'triangle', v: 0.32 });
    ping(520, 140, 0.08, 0.5, 'sine', 0.18);
  },
  sk_inferno: () => {
    burst({ d: 0.85, v: 0.45, lp: 1900, a: 0.08 });
    tone({ f: 150, f2: 46, t: 0, d: 0.75, w: 'sawtooth', v: 0.28 });
    tone({ f: 420, f2: 120, t: 0.05, d: 0.5, w: 'sawtooth', v: 0.16 });
  },
  sk_skylance: () => {
    burst({ d: 0.28, v: 0.32, hp: 1600, lp: 7200 });
    tone({ f: 1600, f2: 320, t: 0, d: 0.28, w: 'sawtooth', v: 0.22 });
    ping(N('E7'), N('A5'), 0.04, 0.22, 'sine', 0.2);
  },
  sk_fairywind: () => {
    burst({ d: 0.38, v: 0.2, hp: 2400, lp: 7500, a: 0.08 });
    seq([N('G5'), N('B5'), N('D6'), N('F#6'), N('A6')], 0.055, 'sine', 0.16, 0.22);
  },
  sk_mooncharm: () => {
    seq([N('A4'), N('E5'), N('A5'), N('C#6'), N('E6'), N('A6')], 0.065, 'sine', 0.18, 0.34);
    ping(N('E6'), N('A6'), 0.25, 0.42, 'triangle', 0.16);
  },
  sk_fairydance: () => {
    seq([N('C6'), N('E6'), N('G6'), N('E6'), N('A6'), N('G6'), N('C7')], 0.06, 'sine', 0.16, 0.2);
  },
  sk_tectonic: () => {
    burst({ d: 0.9, v: 0.48, lp: 580, a: 0.05 });
    tone({ f: 88, f2: 32, t: 0, d: 0.85, w: 'sawtooth', v: 0.32 });
    for (let i = 0; i < 4; i++) burst({ t: 0.12 + i * 0.1, d: 0.16, v: 0.3, lp: 1500 });
  },
  sk_worldtree: () => {
    tone({ f: 196, f2: 294, t: 0, d: 0.55, w: 'triangle', v: 0.26 });
    burst({ d: 0.65, v: 0.3, hp: 500, lp: 3400, a: 0.1 });
    seq([N('G4'), N('B4'), N('D5'), N('G5'), N('B5')], 0.07, 'triangle', 0.18, 0.25);
  },
  sk_auroranova: () => {
    seq([N('D5'), N('F#5'), N('A5'), N('C#6'), N('E6'), N('A6'), N('D7')], 0.048, 'sine', 0.2, 0.3);
    burst({ t: 0.14, d: 0.58, v: 0.24, hp: 2000, lp: 8200, a: 0.06 });
    ping(N('A6'), N('D7'), 0.28, 0.45, 'triangle', 0.18);
  },
  sk_psy: () => {
    // 몽환적 초능력 파동: FM 공명 스윕 + 공간 리버브 + 저음 왜곡 임팩트 (비피음 완전 탈피)
    const c = ac(); if (!c || !sfxBus || muted) return;
    const t0 = c.currentTime;
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(600, t0); bp.frequency.exponentialRampToValueAtTime(2400, t0 + 0.45); bp.Q.value = 2.6;
    car.type = 'sine'; car.frequency.setValueAtTime(340, t0); car.frequency.exponentialRampToValueAtTime(980, t0 + 0.32); car.frequency.exponentialRampToValueAtTime(220, t0 + 0.62);
    mod.type = 'sine'; mod.frequency.setValueAtTime(18, t0); mod.frequency.exponentialRampToValueAtTime(52, t0 + 0.55);
    mg.gain.setValueAtTime(160, t0); mg.gain.exponentialRampToValueAtTime(24, t0 + 0.62);
    g.gain.setValueAtTime(0.001, t0); g.gain.linearRampToValueAtTime(0.32, t0 + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);
    mod.connect(mg).connect(car.frequency); car.connect(bp).connect(g);
    g.connect(sfxBus); if (sfxRevSend) g.connect(sfxRevSend);
    car.start(t0); mod.start(t0); car.stop(t0 + 0.68); mod.stop(t0 + 0.68);
    burst({ t: 0.02, d: 0.48, v: 0.24, bp: 1900, q: 3.5, a: 0.04, bus: sfxRevSend ?? sfxBus });
    tone({ f: 115, f2: 44, t: 0.08, d: 0.45, w: 'sine', v: 0.32 });
  },
  sk_poison: () => {
    // 끈적한 맹독 분출: 다층 거품 팝 + 치익거리는 산성 부식 노이즈
    burst({ t: 0, d: 0.42, v: 0.26, hp: 2200, lp: 7800, a: 0.03 });
    for (let i = 0; i < 6; i++) {
      const dt = i * 0.055;
      tone({ f: 150 + i * 48, f2: 390 + i * 55, t: dt, d: 0.075, w: 'sine', v: 0.2 });
      burst({ t: dt + 0.015, d: 0.08, v: 0.22, bp: 780 + i * 240, q: 3.8, a: 0.004 });
    }
  },
  shatter: () => {
    // 강화유리 파쇄: 고역 파열 + 스테레오 공간 잔향 + 12개 유리 파편 산란음
    burst({ t: 0, d: 0.14, v: 0.72, hp: 1800, lp: 11000, a: 0.001, bus: sfxRevSend ?? sfxBus });
    burst({ t: 0.02, d: 0.42, v: 0.45, bp: 3400, q: 1.2, a: 0.002 });
    tone({ f: 185, f2: 42, t: 0, d: 0.28, w: 'sine', v: 0.48 });
    for (let k = 0; k < 12; k++) {
      const dt = 0.03 + k * 0.032 + Math.random() * 0.025;
      tone({ f: 2100 + Math.random() * 3400, f2: 1400 + Math.random() * 1800, t: dt, d: 0.14, w: 'triangle', v: 0.14 });
    }
  },
  thunder: () => {
    // 실제 천둥: 날카로운 낙뢰 크랙 + 길게 울리는 저역 폭풍 굉음
    burst({ t: 0, d: 0.12, v: 0.52, hp: 1400, lp: 8500, a: 0.003, bus: sfxRevSend ?? sfxBus });
    burst({ t: 0.04, d: 1.15, v: 0.65, lp: 340, a: 0.06, bus: sfxRevSend ?? sfxBus });
    tone({ f: 68, f2: 28, t: 0.05, d: 0.95, w: 'sine', v: 0.42 });
  },
  cheer: () => {
    // 광장 군중 환호성: 따뜻한 대역 필터 박수/함성 스웰 + 팡파르
    burst({ t: 0, d: 1.1, v: 0.34, bp: 1150, q: 0.7, a: 0.18, bus: sfxRevSend ?? sfxBus });
    burst({ t: 0.12, d: 0.95, v: 0.22, bp: 2400, q: 1.1, a: 0.22, bus: sfxRevSend ?? sfxBus });
    seq([N('C5'), N('E5'), N('G5'), N('C6')], 0.075, 'triangle', 0.2, 0.4);
  },
  alarm: () => {
    // 실제 비밀 연구실 비상 사이렌 (2중 디튠 클락슨 + 룸 에코)
    const c = ac(); if (!c || !sfxBus || muted) return;
    for (let k = 0; k < 2; k++) {
      const t0 = c.currentTime + k * 0.46;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 2.4;
      const g = c.createGain(); g.gain.setValueAtTime(0.001, t0); g.gain.linearRampToValueAtTime(0.26, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
      for (const det of [0, 7]) {
        const o = c.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(860 + det, t0); o.frequency.exponentialRampToValueAtTime(560 + det, t0 + 0.36);
        o.connect(bp); o.start(t0); o.stop(t0 + 0.4);
      }
      bp.connect(g); g.connect(sfxBus); if (sfxRevSend) g.connect(sfxRevSend);
    }
  },
  heartbeat: () => {
    // 실제 심장 박동: 묵직한 저역 더블 펌프 + 먹먹한 공명
    tone({ f: 66, f2: 30, t: 0, d: 0.16, w: 'sine', v: 0.62 });
    burst({ t: 0, d: 0.12, v: 0.28, lp: 180, a: 0.01 });
    tone({ f: 56, f2: 26, t: 0.21, d: 0.19, w: 'sine', v: 0.48 });
    burst({ t: 0.21, d: 0.14, v: 0.22, lp: 160, a: 0.01 });
  },
  gunshot: () => {
    // 실제 실내 총성 4중 레이어: 초음속 크랙 + 화약 폭발 펀치 + 집무실 홀 리버브 잔향 + 탄피 떨어지는 금속음!
    burst({ t: 0, d: 0.038, v: 1.0, hp: 1800, lp: 12000, a: 0.0005 });
    burst({ t: 0.008, d: 0.22, v: 0.85, lp: 2400, a: 0.001, bus: sfxRevSend ?? sfxBus });
    burst({ t: 0.04, d: 0.85, v: 0.55, lp: 1100, a: 0.006, bus: sfxRevSend ?? sfxBus });
    tone({ f: 215, f2: 32, t: 0, d: 0.26, w: 'sine', v: 0.82 });
    tone({ f: 420, f2: 68, t: 0, d: 0.12, w: 'sawtooth', v: 0.42 });
    // 0.32초 뒤 바닥에 떨어지는 금속 탄피 짤랑임
    tone({ f: 4200, f2: 3950, t: 0.32, d: 0.06, w: 'sine', v: 0.08 });
    tone({ f: 5600, f2: 5300, t: 0.41, d: 0.045, w: 'sine', v: 0.05 });
  },
};

export type SfxName = keyof typeof SOUNDS;
/** 루미별 마지막 울음 시각 (짧은 시간에 겹쳐 울리지 않게) */
const lastCry = new Map<string, number>();

export const sfx = {
  play(name: string) { try { SOUNDS[name]?.(); } catch { /* 오디오 미지원 */ } },
  /** 294종 루미 포켓몬 스타일 고유 울음소리 (faint=true 면 기절 시 피치가 처지며 필터 닫힘) */
  cry(species: string, faint = false, vol = 1) {
    try {
      const c = ac(); if (!c || !sfxBus || muted || !species) return;
      // 같은 루미 울음이 0.6초 안에 겹쳐 두 번 울리지 않게 (등장 몸짓 · 기술 연출이 동시에 부를 때)
      const now = performance.now(), key = species + (faint ? ':f' : '');
      if (now - (lastCry.get(key) ?? -1e9) < 600) return;
      lastCry.set(key, now);
      let out: AudioNode = sfxBus;
      if (vol !== 1) { const g = c.createGain(); g.gain.value = vol; g.connect(sfxBus); out = g; setTimeout(() => g.disconnect(), 4000); }
      playLumiCry({ ctx: c, out, rev: sfxRevSend, noiseBuf }, species, faint);
    } catch { /* 오디오 미지원 */ }
  },
  get muted() { return muted; },
  /** 내 캐릭터 발소리 (run: 달리기면 조금 크고 높게) */
  step(surface: Surface, run = false) {
    if (!stepsOn || muted) return;
    try { const c = ac(); if (!c || !stepBus) return; STEPS[surface]?.((1 + (Math.random() - 0.5) * 0.12) * (run ? 1.05 : 1), (0.9 + Math.random() * 0.2) * (run ? 1.25 : 1), stepBus); } catch { /* 오디오 미지원 */ }
  },
  get stepsOn() { return stepsOn; },
  setSteps(on: boolean) { stepsOn = on; try { localStorage.setItem('sf:steps', on ? '1' : '0'); } catch { /* 무시 */ } },
  setMuted(m: boolean) { muted = m; try { localStorage.setItem('sf:mute', m ? '1' : '0'); } catch { /* 무시 */ } if (sfxBus) sfxBus.gain.value = m ? 0 : 1.05 * sfxVol; },
  get volume() { return sfxVol; },
  setVolume(v: number) {
    sfxVol = Math.max(0, Math.min(1, v));
    try { localStorage.setItem('sf:sfxVol', String(sfxVol)); } catch { /* 무시 */ }
    if (sfxVol > 0 && muted) {
      muted = false;
      try { localStorage.setItem('sf:mute', '0'); } catch { /* 무시 */ }
    }
    if (sfxBus) sfxBus.gain.value = muted ? 0 : 1.05 * sfxVol;
  },
  get bgmVolume() { return bgmVol; },
  setBgmVolume(v: number) {
    bgmVol = Math.max(0, Math.min(1, v));
    try { localStorage.setItem('sf:bgmVol', String(bgmVol)); } catch { /* 무시 */ }
    if (musicBus) musicBus.gain.value = bgmVol;
  },
};

/** 음악 모듈이 같은 오디오 컨텍스트를 쓰도록 (첫 입력 전에는 null) */
export const audioOut = () => { const c = ac(); return c && musicBus ? { ctx: c, out: musicBus, noise: noiseBuf! } : null; };
