// 배경음악: 파일 없이 WebAudio 로 실시간 합성하는 작은 시퀀서
//  - 휴대용 게임기 시절 RPG 느낌: 펄스파 리드 · 금관 · 현악 패드 · 삼각파 베이스 · 노이즈 드럼 + 스테레오 에코
//  - 곡은 tracks.ts 에 악보(문자열)로 들어 있음. 모두 이 게임을 위해 새로 쓴 곡
//  - 맵/시간/배틀 종류에 맞춰 곡을 고르고(trackFor), 바뀔 때는 짧게 페이드
import { audioOut, sfx } from './Sfx';
import { TRACKS, type Track, type Part, type Inst } from './tracks';

const NOTE = /^([A-G])(#|b)?(\d)$/;
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (n: string) => { const m = NOTE.exec(n); if (!m) return null; return 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

// ── 화음 ────────────────────────────────────────────────
const QUAL: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus4: [0, 5, 7], dim: [0, 3, 6], aug: [0, 4, 8], add9: [0, 4, 7, 14],
};
function chord(name: string) {
  const m = /^([A-G])(#|b)?(maj7|m7|sus4|dim|aug|add9|m|7)?$/.exec(name);
  if (!m) throw new Error(`화음 표기 오류: ${name}`);
  const root = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return { root, tones: QUAL[m[3] ?? ''] };
}

interface Ev { t: number; d: number; m: number; inst: Inst; v: number; pan: number; drum?: string }

/** 악보 → 이벤트 (단위: 16분음표 칸) */
function parseSeq(seq: string, part: Part, out: Ev[]) {
  let t = 0;
  for (const tok of seq.split(/[\s|]+/).filter(Boolean)) {
    const [n, d0] = tok.split(':'); const d = Number(d0 ?? 1);
    if (n !== '-' && n !== 'r') {
      for (const one of n.split('+')) { const m = midi(one); if (m === null) throw new Error(`음표 표기 오류: ${tok}`); out.push({ t, d, m: m + 12 * (part.oct ?? 0), inst: part.inst, v: part.vol ?? 1, pan: part.pan ?? 0 }); }
    }
    t += d;
  }
  return t;
}

/** 화음 진행으로 반주 자동 생성 (베이스 · 아르페지오 · 패드 · 스탭) */
function genPart(track: Track, part: Part, out: Ev[]) {
  const prog = (track.chords ?? '').split(/\s+/).filter(Boolean).map((c) => { const [n, d] = c.split(':'); return { ...chord(n), d: Number(d ?? 16) }; });
  let t = 0;
  const o = part.oct ?? 0, v = part.vol ?? 1, pan = part.pan ?? 0, inst = part.inst;
  const push = (tt: number, d: number, m: number, vv = v) => out.push({ t: tt, d, m: m + 12 * o, inst, v: vv, pan });
  for (const c of prog) {
    const bass = 36 + c.root, mid = 60 + c.root;
    const tones = c.tones.map((x) => mid + x);
    switch (part.gen) {
      case 'bass-half': for (let i = 0; i < c.d; i += 8) push(t + i, Math.min(8, c.d - i), i % 16 ? bass + 7 : bass); break;
      case 'bass-8': for (let i = 0; i < c.d; i += 2) push(t + i, 2, i % 4 === 2 ? bass + 12 : bass, i % 4 ? v * 0.8 : v); break;
      case 'bass-pump': for (let i = 0; i < c.d; i += 4) { push(t + i, 2, bass); if (i + 3 < c.d) push(t + i + 3, 1, bass + 12, v * 0.7); } break;
      case 'bass-walk': { const w = [0, 7, 12, 7, 0, 4, 7, 9]; for (let i = 0, k = 0; i < c.d; i += 2, k++) push(t + i, 2, bass + (c.tones[1] === 3 && w[k % 8] === 4 ? 3 : c.tones[1] === 3 && w[k % 8] === 9 ? 10 : w[k % 8]), k % 2 ? v * 0.75 : v); break; }
      case 'bass-gallop': for (let i = 0; i < c.d; i += 4) { push(t + i, 1, bass); push(t + i + 1, 1, bass, v * 0.7); push(t + i + 2, 2, i % 8 ? bass + 7 : bass + 12, v * 0.85); } break;
      case 'arp16': { const seq = [...tones, tones[0] + 12, ...tones.slice(1).reverse()]; for (let i = 0; i < c.d; i++) push(t + i, 1, seq[i % seq.length], v * (i % 4 ? 0.7 : 1)); break; }
      case 'arp8': { const seq = [tones[0], tones[1], tones[2], tones[1]]; for (let i = 0; i < c.d; i += 2) push(t + i, 2, seq[(i / 2) % 4] + 12, v * ((i / 2) % 2 ? 0.75 : 1)); break; }
      case 'pad': for (const m of tones.slice(0, 4)) push(t, c.d, m); break;
      case 'stab': for (let i = 0; i < c.d; i += 8) for (const m of tones.slice(0, 3)) { push(t + i + 0, 1, m); push(t + i + 3, 1, m, v * 0.8); } break;
      case 'offbeat': for (let i = 2; i < c.d; i += 4) for (const m of tones.slice(0, 3)) push(t + i, 1, m + 12, v * 0.8); break;
    }
    t += c.d;
  }
  return t;
}

/** 악보 → 이벤트 변환은 곡마다 한 번만 (맵이 바뀔 때마다 다시 계산하면 순간적으로 CPU 를 먹어 소리가 끊길 수 있음) */
const compiled = new WeakMap<Track, { evs: Ev[]; len: number }>();
const compiledJazz = new WeakMap<Track, { evs: Ev[]; len: number }>();
function compile(track: Track, jazz = false) {
  const cache = jazz ? compiledJazz : compiled;
  let c = cache.get(track);
  if (!c) { c = jazz ? compileTrackJazz(track) : compileTrack(track); cache.set(track, c); }
  return c;
}
function jazzVoicing(c: { root: number; tones: number[] }): number[] {
  const third = c.tones[1] ?? 4;
  const fifth = c.tones[2] ?? 7;
  // 기본 3화음을 포근한 재즈 7th/9th 클로즈 보이싱으로 확장
  const seventh = c.tones[3] ?? (third === 3 ? 10 : 11);
  const ninth = 14;
  const base = 54 + ((c.root + 6) % 12); // F#3 ~ F4 영역으로 부드럽게 몰아줌
  return [base, base + third, base + fifth, base + seventh, base + ninth].map((n) => (n > 74 ? n - 12 : n));
}
function compileTrackJazz(track: Track) {
  const evs: Ev[] = [];
  const len = track.bars * 16;
  // 1) 멜로디·서브멜로디·벨 등 수동 악보 파트는 원곡 선율 그대로 유지 (단, 거친 반주 gen 파트는 재즈 리듬 섹션으로 교체)
  for (const part of track.parts) {
    if (part.gen) continue;
    parseSeq((part.like !== undefined ? track.parts[part.like]?.seq : part.seq) ?? '', { ...part, vol: (part.vol ?? 1) * 0.92 }, evs);
  }
  // 2) 화음 진행이 있으면 로즈 일렉트릭 피아노 컴핑 + 어쿠스틱 워킹 베이스 자동 편곡
  if (track.chords) {
    const prog = track.chords.split(/\s+/).filter(Boolean).map((c) => { const [n, d] = c.split(':'); return { ...chord(n), d: Number(d ?? 16) }; });
    let t = 0;
    for (let pi = 0; pi < prog.length; pi++) {
      const c = prog[pi];
      const next = prog[(pi + 1) % prog.length];
      const vox = jazzVoicing(c);
      // 로즈 EP 컴핑: 차분한 찰스턴/겨울 재즈 리듬 (1박, 2박 뒤 싱코페이션, 긴 마디면 4박)
      for (const m of vox) evs.push({ t, d: Math.min(5, c.d), m, inst: 'organ', v: 0.72, pan: -0.22 });
      if (c.d >= 8) {
        for (const m of vox) evs.push({ t: t + 6, d: Math.min(4, c.d - 6), m, inst: 'organ', v: 0.56, pan: -0.22 });
      }
      if (c.d >= 16) {
        for (const m of vox) evs.push({ t: t + 12, d: 3, m, inst: 'organ', v: 0.48, pan: -0.22 });
      }
      // 어쿠스틱 콘트라베이스 4비트 워킹 베이스 (다음 코드 루트로 반음 어프로치!)
      const root = 36 + c.root;
      const third = root + (c.tones[1] ?? 4);
      const fifth = root + (c.tones[2] ?? 7);
      const nextRoot = 36 + next.root;
      const approach = nextRoot > root ? nextRoot - 1 : nextRoot + 1;
      const walk = [root, third, fifth, approach];
      for (let i = 0, stepIdx = 0; i < c.d; i += 4, stepIdx++) {
        const noteM = walk[stepIdx % 4];
        evs.push({ t: t + i, d: 3.6, m: noteM, inst: 'bass', v: stepIdx % 2 === 0 ? 0.92 : 0.78, pan: 0.12 });
      }
      t += c.d;
    }
  } else {
    // 코드가 없는 특수 곡은 기존 gen 파트만 부드럽게 유지
    for (const part of track.parts) {
      if (!part.gen) continue;
      genPart(track, { ...part, vol: (part.vol ?? 1) * 0.75 }, evs);
    }
  }
  // 3) 짧은 징글(once)이 아닌 모든 곡에 포근한 브러시 스네어 · 스윙 라이드 심벌 패턴 추가
  if (!track.once) {
    for (let b = 0; b < track.bars; b++) {
      const base = b * 16;
      // 재즈 스윙 라이드 심벌: 1박(0), 2박(4), 2박앤(6), 3박(8), 4박(12), 4박앤(14)
      for (const [off, ch] of [[0, 'r'], [4, 'r'], [6, 'R'], [8, 'r'], [12, 'r'], [14, 'R']] as const) {
        evs.push({ t: base + off, d: 1, m: 0, inst: 'drum', v: 0.9, pan: 0.28, drum: ch });
      }
      // 2·4박 부드러운 브러시 스네어 + 하이햇 치크
      evs.push({ t: base + 4, d: 1, m: 0, inst: 'drum', v: 0.85, pan: -0.15, drum: 'B' });
      evs.push({ t: base + 12, d: 1, m: 0, inst: 'drum', v: 0.85, pan: -0.15, drum: 'B' });
      // 1박 포근한 재즈 페더 킥 (+ 짝수 마디 10박 고스트 킥)
      evs.push({ t: base, d: 1, m: 0, inst: 'drum', v: 0.72, pan: 0, drum: 'K' });
      if (b % 2 === 1) evs.push({ t: base + 10, d: 1, m: 0, inst: 'drum', v: 0.45, pan: 0, drum: 'K' });
    }
  }
  evs.sort((a, b) => a.t - b.t);
  return { evs, len };
}
function compileTrack(track: Track) {
  const evs: Ev[] = [];
  const len = track.bars * 16;
  for (const part of track.parts) {
    const n = part.gen ? genPart(track, part, evs) : parseSeq((part.like !== undefined ? track.parts[part.like]?.seq : part.seq) ?? '', part, evs);
    if (n !== len && (import.meta as { env?: { DEV?: boolean } }).env?.DEV) console.warn(`[music] ${track.id}: 파트 길이 ${n} ≠ ${len}`, part.inst, part.gen ?? '');
  }
  if (track.drums?.length) {
    for (let b = 0; b < track.bars; b++) {
      const pat = track.drums[b % track.drums.length];
      for (let i = 0; i < 16; i++) { const ch = pat[i]; if (ch && ch !== '.') evs.push({ t: b * 16 + i, d: 1, m: 0, inst: 'drum', v: 1, pan: 0, drum: ch }); }
    }
  }
  evs.sort((a, b) => a.t - b.t);
  return { evs, len };
}

// ── 악기 ────────────────────────────────────────────────
const waves = new Map<string, PeriodicWave>();
function pulse(c: BaseAudioContext, duty: number) {
  const k = `p${duty}:${c.sampleRate}:${(c as { __id?: number }).__id ??= Math.random()}`; if (waves.has(k)) return waves.get(k)!;
  const n = 32, re = new Float32Array(n), im = new Float32Array(n);
  for (let i = 1; i < n; i++) im[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * duty);
  const w = c.createPeriodicWave(re, im); waves.set(k, w); return w;
}
function organWave(c: BaseAudioContext) {
  const k = `organ:${(c as { __id?: number }).__id ??= Math.random()}`;
  if (waves.has(k)) return waves.get(k)!;
  const re = new Float32Array(8), im = new Float32Array([0, 1, 0.5, 0.33, 0.2, 0.1, 0.05, 0.03]);
  const w = c.createPeriodicWave(re, im); waves.set(k, w); return w;
}

const VOL: Record<Inst, number> = { lead: 0.16, lead2: 0.13, pulse: 0.07, brass: 0.11, strings: 0.06, bass: 0.26, sbass: 0.12, bell: 0.14, flute: 0.16, pluck: 0.15, organ: 0.07, drum: 1 };
const SEND: Partial<Record<Inst, number>> = { lead: 0.25, lead2: 0.2, bell: 0.45, flute: 0.35, pluck: 0.3, pulse: 0.2, strings: 0.2, organ: 0.35, brass: 0.15 };

/**
 * 시퀀서 박자기: 웹 워커 타이머를 씀.
 *  - 일반 setInterval 은 탭이 가려지면 브라우저가 1초(오래 가려지면 1분)에 한 번으로 늦춰서 음이 끊기고 치지직거림
 *  - 워커 안의 타이머는 그렇게 늦춰지지 않음. 워커를 못 만들면(막힌 환경) 일반 setInterval 로 대체
 */
function makeTicker(cb: () => void, ms: number) {
  let worker: Worker | null = null, id = 0;
  try {
    const src = 'let t=0;onmessage=(e)=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)};';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = () => cb();
  } catch { worker = null; }
  return {
    start() { if (worker) worker.postMessage(ms); else { clearInterval(id); id = window.setInterval(cb, ms); } },
    stop() { if (worker) worker.postMessage(0); else clearInterval(id); },
  };
}

class Engine {
  private c: BaseAudioContext; private bus: GainNode; private filter: BiquadFilterNode; private delay: DelayNode; private send: GainNode; private noise: AudioBuffer;
  private panBus = new Map<number, StereoPannerNode>();
  private panWetBus = new Map<string, GainNode>();
  private ticker = makeTicker(() => this.pump(), 80); private cur: { track: Track; evs: Ev[]; len: number; step: number; t0: number; idx: number; loopN: number; jazz: boolean } | null = null;
  private voices = new Set<AudioScheduledSourceNode>();
  volume = 0.55;
  jazzMode = false;
  constructor(o: { ctx: BaseAudioContext; out: AudioNode; noise: AudioBuffer }) {
    this.c = o.ctx; this.noise = o.noise;
    this.bus = this.c.createGain(); this.bus.gain.value = 0;
    this.filter = this.c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000;
    this.bus.connect(this.filter).connect(o.out);
    // 스테레오 에코 (리버브 대용)
    this.send = this.c.createGain(); this.send.gain.value = 1;
    this.delay = this.c.createDelay(1); this.delay.delayTime.value = 0.21;
    const fb = this.c.createGain(); fb.gain.value = 0.32;
    const dl = this.c.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2600;
    const wet = this.c.createGain(); wet.gain.value = 0.35;
    const pan = this.c.createStereoPanner(); pan.pan.value = 0.35;
    this.send.connect(this.delay).connect(dl).connect(fb).connect(this.delay);
    dl.connect(wet).connect(pan).connect(this.bus);
  }

  /** 짧은 곡(스팅)을 한 번 연주하고 끝나는 박자에 바로 다음 곡으로 */
  chain(first: Track, next: Track) { this.play(first, false, next); }
  private next: Track | null = null;
  /** 스팅이 실제로 끝나는 오디오 시각 (악보는 미리 예약되므로 곡 전환 시점과 다름) */
  private chainEnd = 0;
  get inSting() { return this.c.currentTime < this.chainEnd; }
  play(track: Track, night = false, next: Track | null = null) {
    this.next = next; this.chainEnd = 0;
    this.stopVoices(0.4);
    const jazz = this.jazzMode && !track.once;
    const { evs, len } = compile(track, jazz);
    let bpm = track.bpm * (night && track.night !== false ? 0.92 : 1);
    if (jazz) bpm = Math.max(70, Math.min(116, bpm * 0.84));
    const step = 60 / bpm / 4;
    const now = this.c.currentTime + 0.08;
    this.cur = { track, evs, len, step, t0: now, idx: 0, loopN: 0, jazz };
    if (next) this.chainEnd = now + len * step;
    this.delay.delayTime.setValueAtTime(Math.min(0.9, step * (jazz ? 4 : 3)), now);
    const g = this.bus.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(this.volume, now + 0.5);
    const cutoff = jazz ? (night && track.night !== false ? 2600 : 4200) : (night && track.night !== false ? 2200 : 18000);
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.4);
    this.ticker.start();
    this.pump();
  }
  /** 끝내기 (페이드 아웃) */
  stop(fade = 0.6) {
    this.ticker.stop(); this.cur = null; this.next = null; this.chainEnd = 0;
    const now = this.c.currentTime, g = this.bus.gain;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + fade);
    this.stopVoices(fade);
  }
  /** 오프라인 렌더링용: 정해진 길이만큼 한 번에 예약 */
  renderAll(track: Track, seconds: number) {
    const { evs, len } = compile(track); const step = 60 / track.bpm / 4;
    this.bus.gain.value = this.volume; this.delay.delayTime.value = Math.min(0.9, step * 3);
    for (let t0 = 0.05; t0 < seconds; t0 += len * step) { for (const e of evs) { const at = t0 + e.t * step; if (at < seconds) this.note(e, at, e.d * step); } if (track.once) break; }
  }
  setVolume(v: number) { this.volume = v; if (this.cur) this.bus.gain.setTargetAtTime(v, this.c.currentTime, 0.05); }
  get playing() { return this.cur?.track.id ?? null; }
  /** 탭이 다시 보일 때: 멈춘 오디오를 깨우고 밀린 박자를 바로 따라잡음 */
  wake() {
    const c = this.c as Partial<AudioContext>;
    if (c.state && c.state !== 'running' && c.resume) void c.resume().catch(() => { /* 무시 */ });
    this.pump();
  }

  private stopVoices(after: number) {
    const t = this.c.currentTime + after;
    for (const v of this.voices) { try { v.stop(t); } catch { /* 이미 멈춤 */ } }
    this.voices.clear();
  }

  private pump() {
    let s = this.cur; if (!s) return;
    // 미리 예약: 평소 1.5초 (맵 로딩 · 3D 씬 전환처럼 메인 스레드가 잠깐 멈춰도 끊기지 않게),
    //  탭이 가려졌을 땐 6초 (브라우저가 타이머를 늦추더라도 소리는 미리 예약된 만큼 계속 나옴)
    const until = this.c.currentTime + (document.hidden ? 6 : 1.5);
    // 오래 멈췄다 돌아와서 박자가 0.5초 넘게 밀렸으면 박자를 현재로 당겨서 한꺼번에 몰아 치지 않게
    if (s.idx < s.evs.length && s.t0 + s.evs[s.idx].t * s.step < this.c.currentTime - 0.5) { const behind = this.c.currentTime - s.t0; const loops = Math.floor(behind / (s.len * s.step)); if (loops > 0 && !s.track.once) { s.t0 += loops * s.len * s.step; s.loopN += loops; } const pos = (this.c.currentTime - s.t0) / s.step; while (s.idx < s.evs.length && s.evs[s.idx].t < pos) s.idx++; }
    for (;;) {
      if (s.idx >= s.evs.length) {
        if (s.track.once && this.next) {
          // 스팅이 끝나는 바로 그 박자에 다음 곡(배틀 곡)을 이어 붙임 — 틈 · 페이드 없이
          const nt = this.next; this.next = null;
          const jazz = this.jazzMode && !nt.once;
          const bpm = jazz ? Math.max(70, Math.min(116, nt.bpm * 0.84)) : nt.bpm;
          const end: number = s.t0 + s.len * s.step, c = compile(nt, jazz), step = 60 / bpm / 4;
          this.cur = s = { track: nt, evs: c.evs, len: c.len, step, t0: end, idx: 0, loopN: 0, jazz };
          this.delay.delayTime.setValueAtTime(Math.min(0.9, step * (jazz ? 4 : 3)), Math.max(end, this.c.currentTime));
          this.filter.frequency.setTargetAtTime(jazz ? 4200 : 18000, Math.max(end, this.c.currentTime), 0.3);
          continue;
        }
        if (s.track.once) { const end = s.t0 + s.len * s.step; if (until >= end) { const cb = this.onEnd; this.cur = null; this.ticker.stop(); window.setTimeout(() => cb?.(), Math.max(0, (end - this.c.currentTime) * 1000)); } return; }
        s.idx = 0; s.loopN++; s.t0 += s.len * s.step;
      }
      const e = s.evs[s.idx];
      // 재즈 모드에서는 뒷박(8분음표 오프비트)에 부드러운 스윙 레이백 적용!
      const swing = s.jazz ? ((e.t % 4 === 2) ? 0.34 : (e.t % 2 === 1) ? 0.16 : 0) : 0;
      const at = s.t0 + (e.t + swing) * s.step;
      if (at > until) break;
      // 과거 시각으로 예약하면 시작 순간에 '틱' 소리가 나므로, 조금이라도 늦었으면 지금 시각으로 당겨서 연주
      { const now = this.c.currentTime; if (at >= now - 0.08) this.note(e, Math.max(at, now), e.d * s.step, s.jazz); }
      s.idx++;
    }
  }
  onEnd: (() => void) | null = null;

  private sharedDest(inst: Inst, panV: number): AudioNode {
    const qPan = Math.round(panV * 4) / 4;
    const sv = SEND[inst] ?? 0;
    const key = `${qPan}:${sv}`;
    const cached = this.panWetBus.get(key);
    if (cached) return cached;
    let panner = this.panBus.get(qPan);
    if (!panner) {
      panner = this.c.createStereoPanner();
      panner.pan.value = qPan;
      panner.connect(this.bus);
      this.panBus.set(qPan, panner);
    }
    const entry = this.c.createGain();
    entry.gain.value = 1;
    entry.connect(panner);
    if (sv) {
      const sg = this.c.createGain();
      sg.gain.value = sv;
      entry.connect(sg).connect(this.send);
    }
    this.panWetBus.set(key, entry);
    return entry;
  }

  private out(inst: Inst, panV: number, at: number) {
    const g = this.c.createGain(); g.gain.value = 0;
    g.connect(this.sharedDest(inst, panV));
    void at; return g;
  }
  private env(g: GainNode, at: number, d: number, peak: number, a: number, sus: number, rel: number, decay = 0.12) {
    const gg = g.gain;
    gg.setValueAtTime(0.0001, at); gg.linearRampToValueAtTime(peak, at + a);
    gg.setTargetAtTime(peak * sus, at + a, decay);
    gg.setValueAtTime(peak * sus, at + Math.max(a, d));
    gg.setTargetAtTime(0.0001, at + Math.max(a, d), rel / 3);
    return at + Math.max(a, d) + rel;
  }
  private osc(type: OscillatorType | PeriodicWave, f: number, at: number, end: number, detune = 0, cleanup?: AudioNode) {
    const o = this.c.createOscillator();
    if (type instanceof PeriodicWave) o.setPeriodicWave(type); else o.type = type;
    o.frequency.setValueAtTime(f, at); o.detune.value = detune; o.start(at); o.stop(end + 0.05);
    this.voices.add(o);
    o.onended = () => {
      this.voices.delete(o);
      try { o.disconnect(); cleanup?.disconnect(); } catch { /* 이미 해제 */ }
    };
    return o;
  }
  private vibrato(o: OscillatorNode, at: number, d: number, depth = 12) {
    if (d < 0.28) return;
    const l = this.c.createOscillator(), lg = this.c.createGain();
    l.frequency.value = 5.6; lg.gain.setValueAtTime(0, at); lg.gain.linearRampToValueAtTime(depth, at + Math.min(0.35, d * 0.6));
    l.connect(lg).connect(o.detune); l.start(at); l.stop(at + d + 0.3);
    this.voices.add(l);
    l.onended = () => {
      this.voices.delete(l);
      try { l.disconnect(); lg.disconnect(); } catch { /* 이미 해제 */ }
    };
  }

  private note(e: Ev, at: number, d: number, jazz = false) {
    if (e.inst === 'drum') { this.drum(e.drum!, at, jazz); return; }
    if (jazz) { this.noteJazz(e, at, d); return; }
    const f = hz(e.m), vol = VOL[e.inst] * e.v;
    const g = this.out(e.inst, e.pan, at);
    switch (e.inst) {
      case 'lead': case 'lead2': case 'pulse': {
        const end = this.env(g, at, d * 0.92, vol, 0.006, e.inst === 'pulse' ? 0.55 : 0.75, 0.07);
        const o = this.osc(pulse(this.c, e.inst === 'lead' ? 0.25 : e.inst === 'lead2' ? 0.5 : 0.125), f, at, end, 0, g);
        if (e.inst !== 'pulse') this.vibrato(o, at, d);
        o.connect(g); break;
      }
      case 'brass': {
        const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
        lp.frequency.setValueAtTime(500, at); lp.frequency.linearRampToValueAtTime(3600, at + 0.04); lp.frequency.setTargetAtTime(1800, at + 0.05, 0.15);
        const end = this.env(g, at, d * 0.9, vol, 0.025, 0.8, 0.09);
        for (const dt of [-7, 7]) { const o = this.osc('sawtooth', f, at, end, dt, dt > 0 ? g : lp); o.connect(lp); if (dt > 0) this.vibrato(o, at, d, 8); }
        lp.connect(g); break;
      }
      case 'strings': {
        const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
        const end = this.env(g, at, d, vol, Math.min(0.18, d * 0.4), 0.9, 0.35, 0.3);
        for (const dt of [-9, 0, 9]) this.osc('sawtooth', f, at, end, dt, dt === 9 ? g : dt === 0 ? lp : undefined).connect(lp);
        lp.connect(g); break;
      }
      case 'organ': {
        const end = this.env(g, at, d, vol, 0.08, 0.9, 0.4, 0.3);
        this.osc(organWave(this.c), f, at, end, 0, g).connect(g); this.osc('sine', f / 2, at, end).connect(g); break;
      }
      case 'bass': {
        const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
        const end = this.env(g, at, d * 0.85, vol, 0.004, 0.7, 0.04, 0.09);
        this.osc('triangle', f, at, end, 0, g).connect(lp);
        const sq = this.c.createGain(); sq.gain.value = 0.12; this.osc(pulse(this.c, 0.5), f, at, end, 0, lp).connect(sq).connect(lp);
        lp.connect(g); break;
      }
      case 'sbass': {
        const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 4;
        lp.frequency.setValueAtTime(1600, at); lp.frequency.setTargetAtTime(420, at, 0.06);
        const end = this.env(g, at, d * 0.85, vol, 0.004, 0.8, 0.04);
        this.osc('sawtooth', f, at, end, 0, g).connect(lp); lp.connect(g); break;
      }
      case 'bell': {
        const end = at + Math.max(0.6, d * 1.6);
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.004); g.gain.setTargetAtTime(0.0001, at + 0.01, Math.max(0.15, d * 0.45));
        this.osc('sine', f, at, end, 0, g).connect(g);
        const h = this.c.createGain(); h.gain.setValueAtTime(0.35, at); h.gain.setTargetAtTime(0.0001, at, 0.08); this.osc('sine', f * 4, at, end, 0, h).connect(h).connect(g);
        const h2 = this.c.createGain(); h2.gain.value = 0.18; this.osc('triangle', f * 2, at, end, 0, h2).connect(h2).connect(g); break;
      }
      case 'pluck': {
        const end = at + Math.max(0.25, d * 0.9);
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.003); g.gain.setTargetAtTime(0.0001, at + 0.01, 0.09);
        this.osc('triangle', f, at, end, 0, g).connect(g);
        const h = this.c.createGain(); h.gain.setValueAtTime(0.5, at); h.gain.setTargetAtTime(0.0001, at, 0.03); this.osc('sine', f * 3, at, end, 0, h).connect(h).connect(g); break;
      }
      case 'flute': {
        const end = this.env(g, at, d * 0.95, vol, 0.05, 0.85, 0.12, 0.2);
        const o = this.osc('triangle', f, at, end, 0, g); this.vibrato(o, at, d, 10); o.connect(g);
        const s2 = this.c.createGain(); s2.gain.value = 0.25; this.osc('sine', f * 2, at, end, 0, s2).connect(s2).connect(g); break;
      }
    }
  }

  /** 겨울 시즌 재즈 편곡 전용 포근한 어쿠스틱/로즈 신스 보이스 */
  private noteJazz(e: Ev, at: number, d: number) {
    const f = hz(e.m);
    const vol = VOL[e.inst] * e.v;
    const g = this.out(e.inst, e.pan, at);
    switch (e.inst) {
      case 'lead': case 'brass': {
        // 따뜻한 뮤트 트럼펫 / 벨벳 색소폰 리드
        const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4;
        lp.frequency.setValueAtTime(750, at); lp.frequency.linearRampToValueAtTime(1950, at + 0.055); lp.frequency.setTargetAtTime(1250, at + 0.07, 0.22);
        const end = this.env(g, at, d * 0.94, vol * 0.95, 0.028, 0.72, 0.16, 0.22);
        const o1 = this.osc('triangle', f, at, end, 0, g);
        this.vibrato(o1, at, d, 9);
        o1.connect(lp);
        const s2 = this.c.createGain(); s2.gain.value = 0.22;
        this.osc('sine', f * 2, at, end, 4, s2).connect(s2).connect(lp);
        lp.connect(g);
        break;
      }
      case 'lead2': case 'flute': {
        // 포근한 겨울 플루트 / 소프트 비브라폰
        const end = this.env(g, at, d * 0.96, vol * 0.95, 0.04, 0.78, 0.22, 0.25);
        const o = this.osc('sine', f, at, end, 0, g);
        this.vibrato(o, at, d, 8);
        o.connect(g);
        const h = this.c.createGain(); h.gain.setValueAtTime(0.24, at); h.gain.setTargetAtTime(0.04, at + 0.02, 0.12);
        this.osc('triangle', f * 2, at, end, -3, h).connect(h).connect(g);
        break;
      }
      case 'organ': case 'strings': case 'pulse': {
        // 로즈 일렉트릭 피아노 (Rhodes EP): 둥근 사인 바디 + 맑은 벨 타인 어택
        const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2300;
        const end = at + Math.max(0.45, d * 1.15);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol * 1.05, at + 0.012);
        g.gain.setTargetAtTime(vol * 0.35, at + 0.03, Math.max(0.18, d * 0.5));
        g.gain.setTargetAtTime(0.0001, at + Math.max(0.05, d * 0.92), 0.16);
        this.osc('sine', f, at, end, 0, g).connect(lp);
        const chor = this.c.createGain(); chor.gain.value = 0.36;
        this.osc('triangle', f, at, end, 4, chor).connect(chor).connect(lp);
        const tine = this.c.createGain(); tine.gain.setValueAtTime(0.26, at); tine.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
        this.osc('sine', f * 3, at, end, 0, tine).connect(tine).connect(lp);
        lp.connect(g);
        break;
      }
      case 'bass': case 'sbass': {
        // 어쿠스틱 콘트라베이스 (Upright Bass): 따뜻한 우디 플럭
        const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 580;
        const end = at + Math.max(0.35, d * 0.95);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol * 1.12, at + 0.014);
        g.gain.setTargetAtTime(vol * 0.32, at + 0.04, 0.18);
        g.gain.setTargetAtTime(0.0001, at + Math.max(0.06, d * 0.85), 0.09);
        this.osc('triangle', f, at, end, 0, g).connect(lp);
        const sub = this.c.createGain(); sub.gain.value = 0.55;
        this.osc('sine', f, at, end, 0, sub).connect(sub).connect(lp);
        lp.connect(g);
        break;
      }
      case 'bell': case 'pluck': {
        // 겨울 첼레스타 / 비브라폰
        const end = at + Math.max(0.7, d * 1.7);
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol * 0.85, at + 0.008);
        g.gain.setTargetAtTime(0.0001, at + 0.02, Math.max(0.22, d * 0.55));
        this.osc('sine', f, at, end, 0, g).connect(g);
        const h = this.c.createGain(); h.gain.setValueAtTime(0.22, at); h.gain.setTargetAtTime(0.0001, at, 0.1);
        this.osc('sine', f * 2, at, end, 0, h).connect(h).connect(g);
        break;
      }
    }
  }

  private drum(k: string, at: number, jazz = false) {
    const c = this.c;
    const noise = (dur: number, type: BiquadFilterType, freq: number, vol: number) => {
      const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const ng = c.createGain(); ng.gain.setValueAtTime(vol, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      s.connect(f).connect(ng).connect(this.bus); s.start(at); s.stop(at + dur + 0.02);
      this.voices.add(s);
      s.onended = () => { this.voices.delete(s); try { s.disconnect(); f.disconnect(); ng.disconnect(); } catch { /* 이미 해제 */ } };
    };
    const thump = (f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine') => {
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
      const og = c.createGain(); og.gain.setValueAtTime(vol, at); og.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(og).connect(this.bus); o.start(at); o.stop(at + dur + 0.02);
      this.voices.add(o);
      o.onended = () => { this.voices.delete(o); try { o.disconnect(); og.disconnect(); } catch { /* 이미 해제 */ } };
    };
    if (jazz) {
      switch (k) {
        case 'r': noise(0.22, 'bandpass', 5800, 0.052); noise(0.04, 'highpass', 8200, 0.035); return; // 재즈 라이드 심벌
        case 'R': noise(0.11, 'bandpass', 6400, 0.034); return;                                       // 스윙 라이드 스킵 노트
        case 'B': noise(0.18, 'bandpass', 2600, 0.062); noise(0.05, 'highpass', 6800, 0.032); return; // 브러시 스네어 + 하이햇 치크
        case 'K': thump(105, 48, 0.15, 0.24, 'sine'); return;                                         // 부드러운 재즈 페더 킥
      }
    }
    switch (k) {
      case 'k': thump(150, 42, 0.16, 0.5); break;                                   // 킥
      case 's': noise(0.14, 'bandpass', 1900, 0.32); thump(220, 140, 0.07, 0.18, 'triangle'); break; // 스네어
      case 'S': noise(0.1, 'bandpass', 2400, 0.16); break;                           // 약한 스네어(고스트)
      case 'h': noise(0.035, 'highpass', 7500, 0.09); break;                         // 닫힌 하이햇
      case 'o': noise(0.18, 'highpass', 6500, 0.08); break;                          // 열린 하이햇
      case 't': thump(180, 90, 0.2, 0.32); break;                                    // 탐
      case 'T': thump(120, 60, 0.26, 0.34); break;                                   // 낮은 탐
      case 'c': noise(0.9, 'highpass', 5200, 0.12); break;                           // 심벌
      case 'x': noise(0.05, 'bandpass', 900, 0.14); break;                           // 셰이커/림
    }
  }
}

// ── 공개 API ────────────────────────────────────────────
let engine: Engine | null = null;
let musicOn = (() => { try { return localStorage.getItem('sf:music') !== '0'; } catch { return true; } })();
let jazzOn = (() => { try { return localStorage.getItem('sf:musicJazz') === '1'; } catch { return false; } })();
const jazzListeners = new Set<(v: boolean) => void>();
let want: { id: string; night: boolean } | null = null;
let resumeAfterJingle: { id: string; night: boolean } | null = null;

function ensure() {
  if (engine) return engine;
  const o = audioOut(); if (!o) return null;
  engine = new Engine(o);
  engine.jazzMode = jazzOn;
  return engine;
}
/** 관리자 BGM 표에서 미리듣기 중이면 게임 쪽 곡 전환은 잠시 미룸 (끝나면 원래 곡으로) */
let previewing = false;
let previewVolRestore: number | null = null;
function start(id: string, night: boolean) {
  const e = ensure(); if (!e || !musicOn || previewing) return;
  const t = TRACKS[id]; if (!t) return;
  e.onEnd = null;
  e.play(t, night);
}
// 탭을 오가거나 다른 작업을 하다 돌아왔을 때 오디오를 깨우고 박자를 따라잡음
document.addEventListener('visibilitychange', () => { if (!document.hidden) engine?.wake(); });
// 브라우저 자동재생 정책: 첫 입력 때 원하던 곡을 시작
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { if (want && !engine?.playing && musicOn) start(want.id, want.night); }, { passive: true });

export const music = {
  /** 곡 재생 (같은 곡·같은 밤낮이면 이어서) */
  play(id: string, night = false) {
    if (want?.id === id && want.night === night && engine?.playing === id) return;
    want = { id, night }; resumeAfterJingle = null;
    start(id, night);
  },
  /** 짧은 곡을 한 번 연주한 뒤 원래 곡으로 */
  /** 배틀 시작: 조우 스팅 → 배틀 곡 (스팅이 끝나는 박자에 바로 이어짐) */
  battle(sting: string | undefined, id: string) {
    want = { id, night: false }; resumeAfterJingle = null;
    const e = ensure(); const t = TRACKS[id]; if (!e || !t || !musicOn || previewing) return;
    const st = sting ? TRACKS[sting] : undefined;
    e.onEnd = null;
    if (st) e.chain(st, t); else e.play(t);
  },
  /** 조우 스팅이 울리는 중 (이때는 옛 조우 효과음을 겹치지 않음) */
  get stinging() { return !!engine?.inSting; },
  /** (관리자) 미리듣기: 곡 하나, 또는 스팅 → 곡 */
  preview(id: string, then?: string) {
    const e = ensure(); const t = TRACKS[id]; if (!e || !t) return false;
    e.wake();   // 멈춰 있던 오디오(자동재생 정책 · 탭 전환) 깨우기
    // 배경음 볼륨을 0 으로 꺼 둔 운영자도 들을 수 있게 미리듣기 동안만 기본 볼륨으로
    if (sfx.bgmVolume <= 0.02) { previewVolRestore = sfx.bgmVolume; sfx.setBgmVolume(0.6); }
    previewing = true; e.onEnd = null;
    const nx = then ? TRACKS[then] : undefined;
    if (nx) e.chain(t, nx); else e.play(t);
    return true;
  },
  /** (관리자) 미리듣기 끝 → 지금 장소의 원래 곡으로 */
  endPreview() {
    previewing = false;
    if (previewVolRestore !== null) { sfx.setBgmVolume(previewVolRestore); previewVolRestore = null; }
    if (want && musicOn) start(want.id, want.night); else engine?.stop(); },
  get previewing() { return previewing; },
  jingle(id: string) {
    const e = ensure(); const t = TRACKS[id]; if (!e || !t || !musicOn || previewing) return;
    resumeAfterJingle = want;
    // 짧은 징글(< 1.5초)도 play() 내부 첫 pump()에서 즉시 완료 예약될 수 있으므로 onEnd를 먼저 연결
    e.onEnd = () => { const r = resumeAfterJingle; resumeAfterJingle = null; if (r) { want = r; start(r.id, r.night); } };
    e.play(t);
  },
  stop() { want = null; engine?.stop(); },
  get on() { return musicOn; },
  setOn(v: boolean) {
    musicOn = v; try { localStorage.setItem('sf:music', v ? '1' : '0'); } catch { /* 무시 */ }
    if (!v) engine?.stop(0.3); else if (want) start(want.id, want.night);
  },
  get jazz() { return jazzOn; },
  setJazz(v: boolean) {
    if (jazzOn === v) return;
    jazzOn = v;
    try { localStorage.setItem('sf:musicJazz', v ? '1' : '0'); } catch { /* 무시 */ }
    if (engine) engine.jazzMode = v;
    for (const fn of jazzListeners) { try { fn(v); } catch { /* 무시 */ } }
    if (musicOn && want && !previewing) start(want.id, want.night);
  },
  onJazzChange(fn: (v: boolean) => void) {
    jazzListeners.add(fn);
    return () => { jazzListeners.delete(fn); };
  },
  get volume() { return sfx.bgmVolume; },
  setVolume(v: number) {
    sfx.setBgmVolume(v);
    if (v > 0 && !musicOn) this.setOn(true);
  },
  get current() { return want?.id ?? null; },
};

// ── 장소 · 상대 → 곡: bgmRules.ts (bgm.json 표) ─────────────
export { trackFor, battleTrack, battleMusic, pickMapTrack, type PlaceInfo, type WildZone } from './bgmRules';
/** (개발용) 곡을 오디오 버퍼로 렌더링 — 음량 점검·미리듣기 파일 만들 때 */
export async function renderOffline(id: string, seconds: number, rate = 44100) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const noise = ctx.createBuffer(1, rate / 2, rate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const master = ctx.createGain(); master.connect(ctx.destination);
  new Engine({ ctx, out: master, noise }).renderAll(TRACKS[id], seconds);
  return ctx.startRendering();
}
