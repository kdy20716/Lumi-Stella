// 포켓몬 스타일 루미 고유 울음소리 합성 엔진 (WebAudio Vocal-Tract Formant + FM Cry Synth)
// - 단순 전자 삐삐음 대신, 실제 포켓몬 울음소리(DS/3DS/Switch + GBA 시그니처 펀치)의 핵심 구조 구현:
//   1) 글로탈 하모닉 성대 소스 + 고속 FM 성대 진동(그르렁/트릴) + 소프트 새츄레이션(WaveShaper)
//   2) 이중 포먼트 성도 필터(F1/F2 병렬 밴드패스 스윕)로 살아있는 발성("삐-야!", "그르-아악!", "크와앙!")
//   3) 치찰음·숨결 어택 노이즈 + 4포인트 포켓몬식 억양 커브 + 진화 계통별 음색 연속성
//   4) 전설·준전설·솔라리스 실험체 22종 전원 전용 시그니처 보스 울음소리
//   5) 기절 시 포켓몬식 피치 처짐(Pitch Sag) + 성도 닫힘(Lowpass Sweep)
import { SPECIES } from '@shared/data';

export interface CryAudioCtx {
  ctx: AudioContext;
  out: AudioNode;
  rev?: AudioNode | null;
  noiseBuf: AudioBuffer | null;
}

// ── 결정적 해시 & PRNG ────────────────────────────────────
function hashStr(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
function prng(seed: number) {
  let x = seed || 1;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17; x >>>= 0;
    x ^= x << 5; x >>>= 0;
    return (x >>> 0) / 4294967296;
  };
}

// ── 공유 소프트 새츄레이션 커브 (AudioContext 당 1회 캐시) ──
const driveCurveCache = new Map<number, Float32Array<ArrayBuffer>>();
function getDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const key = Math.round(amount * 10);
  const hit = driveCurveCache.get(key);
  if (hit) return hit;
  const n = 512;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(0.5, amount);
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // 미세한 비대칭 짝수 배음 → 생물 성대의 따뜻하고 찰진 포켓몬 질감
    curve[i] = Math.tanh((x + 0.08 * x * x) * k) / norm;
  }
  driveCurveCache.set(key, curve);
  return curve;
}

interface SyllableOpt {
  t: number;
  d: number;
  /** 4포인트 억양 주파수 [시작, 정점1, 변곡2, 끝] */
  f: [number, number, number?, number?];
  /** 성대 파형 (기본 sawtooth) */
  w?: OscillatorType;
  /** 볼륨 */
  v?: number;
  /** 성도 포먼트 F1 (목·턱 공명) [시작Hz, 끝Hz] */
  f1?: [number, number];
  /** 성도 포먼트 F2 (입·혀 공명) [시작Hz, 끝Hz] */
  f2?: [number, number];
  /** 포먼트 Q값 (높을수록 또렷한 모음/발성 느낌) */
  q?: number;
  /** FM 성대 진동(그르렁/트릴) 주파수(Hz) 및 깊이(Hz) */
  fmHz?: number;
  fmDepth?: number;
  /** 비율 기반 FM (드래곤/강철/에스퍼 금속·초능력 링모듈 배수) */
  fmRatio?: number;
  /** 서브 옥타브 보강 (0~1, 대형·최종진화·전설용) */
  sub?: number;
  /** 성대 크런치 드라이브 (1~5) */
  drive?: number;
  /** 포켓몬 GBA/DS식 빠른 피치 스텝 트릴(Hz, 반음 폭) */
  trillHz?: number;
  trillSemi?: number;
  /** 리버브 센드 비율 (0~0.7) */
  rev?: number;
  /** 어택 시간 */
  atk?: number;
  /** 기절 모드 (후반부 음정이 쭉 처지며 필터가 닫힘) */
  faint?: boolean;
}

/** 포켓몬식 포먼트 성도 + FM 발성 음절 합성기 */
function syllable(a: CryAudioCtx, o: SyllableOpt) {
  const { ctx, out, rev } = a;
  const faint = !!o.faint;
  const dur = Math.max(0.045, o.d * (faint ? 1.38 : 1));
  const t0 = ctx.currentTime + o.t * (faint ? 1.28 : 1);
  const tEnd = t0 + dur;

  const p0 = faint ? 0.94 : 1;
  const pEnd = faint ? 0.54 : 1;
  const clampF = (hz: number) => Math.max(32, Math.min(8200, hz));

  const fStart = clampF(o.f[0] * p0);
  const fMid1 = clampF(o.f[1] * (faint ? 0.82 : 1));
  const fMid2 = clampF((o.f[2] ?? o.f[1]) * (faint ? 0.68 : 1));
  const fStop = clampF((o.f[3] ?? o.f[2] ?? o.f[1]) * pEnd);

  // 1) 메인 성대 발진기 + 미세 디튠 더블링(살아있는 두께감)
  const osc = ctx.createOscillator();
  osc.type = o.w ?? 'sawtooth';
  osc.frequency.setValueAtTime(fStart, t0);
  osc.frequency.exponentialRampToValueAtTime(fMid1, t0 + dur * 0.28);
  osc.frequency.exponentialRampToValueAtTime(fMid2, t0 + dur * 0.68);
  osc.frequency.exponentialRampToValueAtTime(fStop, tEnd);

  const osc2 = ctx.createOscillator();
  osc2.type = o.w === 'sine' ? 'triangle' : 'sawtooth';
  osc2.frequency.setValueAtTime(fStart * 1.007, t0);
  osc2.frequency.exponentialRampToValueAtTime(fMid1 * 1.007, t0 + dur * 0.28);
  osc2.frequency.exponentialRampToValueAtTime(fMid2 * 1.005, t0 + dur * 0.68);
  osc2.frequency.exponentialRampToValueAtTime(fStop * 1.004, tEnd);

  const srcMix = ctx.createGain();
  srcMix.gain.value = 0.72;
  const osc2Gain = ctx.createGain();
  osc2Gain.gain.value = 0.34;
  osc.connect(srcMix);
  osc2.connect(osc2Gain).connect(srcMix);

  // 선택적 서브 옥타브 (대형·드래곤·전설 체급감)
  let subOsc: OscillatorNode | null = null;
  if (o.sub && o.sub > 0.01) {
    subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(Math.max(28, fStart * 0.5), t0);
    subOsc.frequency.exponentialRampToValueAtTime(Math.max(28, fMid1 * 0.5), t0 + dur * 0.3);
    subOsc.frequency.exponentialRampToValueAtTime(Math.max(26, fStop * 0.5), tEnd);
    const sg = ctx.createGain();
    sg.gain.value = o.sub * 0.55;
    subOsc.connect(sg).connect(srcMix);
  }

  // 2) 고속 FM 성대 진동 / 금속 링모듈 / 포켓몬 피치 트릴
  const lfos: OscillatorNode[] = [];
  if ((o.fmHz || o.fmRatio) && o.fmDepth) {
    const mod = ctx.createOscillator();
    const modG = ctx.createGain();
    mod.type = o.fmRatio ? 'sine' : 'triangle';
    const baseFm = o.fmRatio ? fStart * o.fmRatio : o.fmHz!;
    mod.frequency.setValueAtTime(Math.max(6, baseFm), t0);
    if (o.fmRatio) mod.frequency.exponentialRampToValueAtTime(Math.max(6, fStop * o.fmRatio), tEnd);
    modG.gain.setValueAtTime(o.fmDepth * (faint ? 0.55 : 1), t0);
    modG.gain.exponentialRampToValueAtTime(Math.max(1, o.fmDepth * 0.35), tEnd);
    mod.connect(modG).connect(osc.frequency);
    mod.start(t0);
    mod.stop(tEnd + 0.04);
    lfos.push(mod);
  }
  if (o.trillHz && o.trillSemi && !faint) {
    const tr = ctx.createOscillator();
    const trG = ctx.createGain();
    tr.type = 'square';
    tr.frequency.setValueAtTime(o.trillHz, t0);
    // 반음 단위 빠른 포켓몬 트릴 (GBA/DS 찰진 울음의 핵심!)
    const hzSpan = fMid1 * (Math.pow(2, o.trillSemi / 12) - 1) * 0.5;
    trG.gain.setValueAtTime(hzSpan, t0);
    trG.gain.exponentialRampToValueAtTime(Math.max(1, hzSpan * 0.4), tEnd);
    tr.connect(trG).connect(osc.frequency);
    tr.connect(trG).connect(osc2.frequency);
    tr.start(t0);
    tr.stop(tEnd + 0.04);
    lfos.push(tr);
  }

  // 3) 소프트 새츄레이션 (성대 배음 크런치)
  let stage: AudioNode = srcMix;
  if ((o.drive ?? 1.6) > 1.05) {
    const ws = ctx.createWaveShaper();
    ws.curve = getDriveCurve(o.drive ?? 1.8);
    ws.oversample = 'none';
    stage = stage.connect(ws);
  }

  // 4) 이중 포먼트 성도 필터 (F1 + F2 병렬 공명 스윕 + 미세 바디)
  const tractOut = ctx.createGain();
  tractOut.gain.value = 1;
  const qVal = o.q ?? 4.2;
  const f1Pair = o.f1 ?? [clampF(fStart * 1.45), clampF(fStop * 1.25)];
  const f2Pair = o.f2 ?? [clampF(fStart * 3.1), clampF(fStop * 2.5)];

  const bp1 = ctx.createBiquadFilter();
  bp1.type = 'bandpass';
  bp1.Q.value = qVal;
  bp1.frequency.setValueAtTime(clampF(f1Pair[0] * (faint ? 0.85 : 1)), t0);
  bp1.frequency.exponentialRampToValueAtTime(clampF(f1Pair[1] * (faint ? 0.48 : 1)), tEnd);

  const bp2 = ctx.createBiquadFilter();
  bp2.type = 'bandpass';
  bp2.Q.value = qVal * 1.15;
  bp2.frequency.setValueAtTime(clampF(f2Pair[0] * (faint ? 0.82 : 1)), t0);
  bp2.frequency.exponentialRampToValueAtTime(clampF(f2Pair[1] * (faint ? 0.42 : 1)), tEnd);

  const bodyLp = ctx.createBiquadFilter();
  bodyLp.type = 'lowpass';
  bodyLp.frequency.setValueAtTime(clampF(Math.max(f1Pair[0], 680) * (faint ? 0.7 : 1.15)), t0);
  bodyLp.frequency.exponentialRampToValueAtTime(clampF(Math.max(f1Pair[1], 420) * (faint ? 0.42 : 0.95)), tEnd);

  const g1 = ctx.createGain(); g1.gain.value = 1.45;
  const g2 = ctx.createGain(); g2.gain.value = 1.15;
  const gBody = ctx.createGain(); gBody.gain.value = 0.28;

  stage.connect(bp1).connect(g1).connect(tractOut);
  stage.connect(bp2).connect(g2).connect(tractOut);
  stage.connect(bodyLp).connect(gBody).connect(tractOut);

  // 5) 펀치 있는 엔벨로프 + 리버브 센드
  const env = ctx.createGain();
  const vol = o.v ?? 0.28;
  const atk = Math.min(o.atk ?? 0.011, dur * 0.28);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(vol, t0 + atk);
  env.gain.setValueAtTime(vol * 0.9, t0 + dur * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  tractOut.connect(env).connect(out);
  if (rev && (o.rev ?? 0.16) > 0.01) {
    const rg = ctx.createGain();
    rg.gain.value = o.rev ?? 0.16;
    env.connect(rg).connect(rev);
  }

  osc.start(t0); osc.stop(tEnd + 0.04);
  osc2.start(t0); osc2.stop(tEnd + 0.04);
  if (subOsc) { subOsc.start(t0); subOsc.stop(tEnd + 0.04); }
  void lfos;
}

/** 자음 어택("크-", "츳-", "쉬-") · 포효 숨결 · 번개 스파크 노이즈 */
function breathBurst(
  a: CryAudioCtx,
  t: number,
  d: number,
  v: number,
  bpStart: number,
  bpEnd = bpStart,
  q = 2.0,
  faint = false,
  revAmt = 0.12,
) {
  if (!a.noiseBuf) return;
  const { ctx, out, rev, noiseBuf } = a;
  const dur = Math.max(0.02, d * (faint ? 1.25 : 1));
  const t0 = ctx.currentTime + t * (faint ? 1.28 : 1);
  const tEnd = t0 + dur;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(Math.max(80, bpStart * (faint ? 0.75 : 1)), t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(80, bpEnd * (faint ? 0.45 : 1)), tEnd);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v * (faint ? 0.7 : 1), t0 + Math.min(0.015, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, tEnd);
  src.connect(f).connect(g).connect(out);
  if (rev && revAmt > 0.01) {
    const rg = ctx.createGain();
    rg.gain.value = revAmt;
    g.connect(rg).connect(rev);
  }
  src.start(t0, Math.random() * 0.45);
  src.stop(tEnd + 0.03);
}

/** 영롱한 요정/별빛/얼음 하모닉 스파클 배음 (보조 레이어용) */
function shimmerNote(a: CryAudioCtx, t: number, d: number, f1: number, f2: number, v: number, faint = false) {
  const { ctx, out, rev } = a;
  const t0 = ctx.currentTime + t * (faint ? 1.25 : 1);
  const dur = d * (faint ? 1.3 : 1);
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(Math.max(80, f1 * (faint ? 0.9 : 1)), t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(60, f2 * (faint ? 0.58 : 1)), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(out);
  if (rev) {
    const rg = ctx.createGain(); rg.gain.value = 0.28;
    g.connect(rg).connect(rev);
  }
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

// ── 전설 · 준전설 · 솔라리스 실험체 22종 전용 포켓몬 보스 시그니처 울음소리 ──
function playLegendCry(a: CryAudioCtx, species: string, faint: boolean): boolean {
  switch (species) {
    case 'byeolmuri': // 별무리: 성좌용의 금속성 이중 포효 + 은하수 아르페지오 테일
      breathBurst(a, 0, 0.14, 0.22, 2600, 900, 1.5, faint, 0.3);
      syllable(a, { t: 0, d: 0.18, f: [310, 480, 390, 520], f1: [520, 980], f2: [1450, 2600], fmRatio: 1.5, fmDepth: 95, sub: 0.55, drive: 2.8, v: 0.3, rev: 0.35, faint });
      syllable(a, { t: 0.15, d: 0.58, f: [510, 380, 260, 155], f1: [920, 440], f2: [2500, 1150], fmHz: 46, fmDepth: 48, sub: 0.75, drive: 3.0, trillHz: 32, trillSemi: 1.6, v: 0.34, rev: 0.42, faint });
      [988, 1318, 1568, 1976].forEach((hz, i) => shimmerNote(a, 0.22 + i * 0.055, 0.3, hz, hz * 1.03, 0.075, faint));
      return true;

    case 'onnuri': // 제네시스: 아르세우스급 태초의 신성 공명 + 7성좌 화음 울림
      breathBurst(a, 0, 0.22, 0.2, 600, 1800, 1.4, faint, 0.4);
      syllable(a, { t: 0, d: 0.3, f: [145, 220, 195, 290], f1: [340, 760], f2: [980, 2200], fmRatio: 2.0, fmDepth: 65, sub: 0.9, drive: 2.4, v: 0.32, rev: 0.48, atk: 0.03, faint });
      syllable(a, { t: 0.24, d: 0.62, f: [285, 340, 220, 130], f1: [780, 360], f2: [2300, 1020], fmHz: 28, fmDepth: 28, sub: 0.95, drive: 2.6, v: 0.34, rev: 0.52, faint });
      [523, 659, 784, 1046, 1318, 1568].forEach((hz, i) => shimmerNote(a, 0.14 + i * 0.06, 0.42, hz, hz * 1.01, 0.075, faint));
      return true;

    case 'stella': // 스텔라: 제르네아스풍 우아한 크리스탈 사슴 2단 트릴 + 오로라 성광
      syllable(a, { t: 0, d: 0.2, f: [540, 820, 740, 960], f1: [720, 1280], f2: [1800, 3100], fmHz: 32, fmDepth: 26, trillHz: 34, trillSemi: 1.8, drive: 1.6, v: 0.28, rev: 0.38, faint });
      syllable(a, { t: 0.18, d: 0.48, f: [950, 1180, 880, 620], f1: [1200, 680], f2: [3000, 1650], fmRatio: 1.5, fmDepth: 48, drive: 1.5, v: 0.27, rev: 0.44, faint });
      [1318, 1568, 1976].forEach((hz, i) => shimmerNote(a, 0.16 + i * 0.065, 0.34, hz, hz * 1.04, 0.08, faint));
      return true;

    case 'haerang': // 해랑: 가이오가급 심해 해룡의 웅장한 수중 고래 공명 + 해일 포효
      breathBurst(a, 0, 0.46, 0.24, 950, 360, 1.8, faint, 0.42);
      syllable(a, { t: 0, d: 0.26, f: [175, 290, 250, 330], f1: [380, 680], f2: [920, 1750], fmHz: 22, fmDepth: 24, sub: 0.85, drive: 2.3, v: 0.32, rev: 0.45, atk: 0.03, faint });
      syllable(a, { t: 0.22, d: 0.52, f: [315, 235, 165, 98], f1: [660, 290], f2: [1650, 740], fmHz: 18, fmDepth: 18, sub: 0.9, drive: 2.4, v: 0.33, rev: 0.5, faint });
      return true;

    case 'hwaryun': // 화륜: 칠색조/파이어식 불사조의 날카로운 고음 괴조 포효 + 화염 파열
      breathBurst(a, 0, 0.42, 0.26, 2200, 900, 1.1, faint, 0.32);
      syllable(a, { t: 0, d: 0.16, f: [820, 1380, 1220, 1520], f1: [950, 1550], f2: [2200, 3400], fmHz: 54, fmDepth: 90, trillHz: 42, trillSemi: 2.2, drive: 2.9, v: 0.29, rev: 0.35, faint });
      syllable(a, { t: 0.14, d: 0.46, f: [1480, 1120, 760, 420], f1: [1500, 620], f2: [3300, 1400], fmHz: 48, fmDepth: 75, sub: 0.35, drive: 3.1, v: 0.31, rev: 0.4, faint });
      return true;

    case 'hwiram': // 휘람: 썬더/토네로스식 번개 폭풍 매의 2연타 날카로운 찢김음
      breathBurst(a, 0, 0.12, 0.28, 3800, 1400, 1.3, faint, 0.25);
      syllable(a, { t: 0, d: 0.15, f: [1150, 1850, 1420, 1980], f1: [1100, 1750], f2: [2600, 3900], fmHz: 68, fmDepth: 110, trillHz: 52, trillSemi: 2.5, drive: 3.0, v: 0.28, rev: 0.3, faint });
      syllable(a, { t: 0.17, d: 0.4, f: [1860, 1240, 880, 520], f1: [1650, 700], f2: [3700, 1550], fmHz: 56, fmDepth: 88, drive: 3.2, v: 0.3, rev: 0.38, faint });
      return true;

    case 'narin': // 나린: 세레비/지라치식 숲속 요정의 반짝이는 3음절 트릴
      syllable(a, { t: 0, d: 0.13, f: [780, 1080, 960, 1240], f1: [880, 1380], f2: [2100, 3200], fmHz: 26, fmDepth: 22, drive: 1.4, v: 0.25, rev: 0.32, faint });
      syllable(a, { t: 0.13, d: 0.14, f: [960, 1360, 1180, 1480], f1: [1050, 1520], f2: [2500, 3500], trillHz: 34, trillSemi: 2.0, drive: 1.4, v: 0.26, rev: 0.36, faint });
      syllable(a, { t: 0.27, d: 0.3, f: [1280, 1560, 1320, 1040], f1: [1260, 880], f2: [3100, 2200], fmHz: 24, fmDepth: 26, drive: 1.3, v: 0.24, rev: 0.4, faint });
      [1046, 1318, 1568, 2093].forEach((hz, i) => shimmerNote(a, 0.05 + i * 0.06, 0.25, hz, hz * 1.03, 0.07, faint));
      return true;

    case 'banseok': // 반석: 그란돈/레지락급 대지 거수의 초저음 성대 지진 포효
      breathBurst(a, 0, 0.52, 0.3, 460, 180, 1.3, faint, 0.35);
      syllable(a, { t: 0, d: 0.24, f: [105, 148, 120, 92], f1: [260, 520], f2: [720, 1250], fmHz: 32, fmDepth: 28, sub: 1.0, drive: 3.4, v: 0.36, rev: 0.38, atk: 0.025, faint });
      syllable(a, { t: 0.2, d: 0.56, f: [118, 86, 68, 48], f1: [480, 210], f2: [1180, 540], fmHz: 24, fmDepth: 22, sub: 1.0, drive: 3.5, v: 0.38, rev: 0.45, faint });
      return true;

    case 'cheongyeop': // 청엽: 세계수 수호 사슴의 웅장한 호른 공명 + 바람 울림
      breathBurst(a, 0.04, 0.42, 0.16, 2000, 1200, 1.8, faint, 0.32);
      syllable(a, { t: 0, d: 0.25, f: [230, 355, 310, 410], f1: [460, 860], f2: [1200, 2250], fmHz: 18, fmDepth: 16, sub: 0.65, drive: 2.0, v: 0.31, rev: 0.4, atk: 0.03, faint });
      syllable(a, { t: 0.22, d: 0.48, f: [400, 460, 340, 245], f1: [840, 440], f2: [2200, 1150], fmHz: 16, fmDepth: 14, sub: 0.6, drive: 1.9, v: 0.29, rev: 0.44, faint });
      return true;

    case 'mirim': // 미림(준전설 · 안개숲): 신비로운 2음절 안개 여우 트릴
      breathBurst(a, 0, 0.2, 0.14, 2400, 1400, 2.0, faint, 0.3);
      syllable(a, { t: 0, d: 0.18, f: [560, 840, 720, 920], f1: [760, 1260], f2: [1950, 3050], trillHz: 32, trillSemi: 1.8, drive: 1.7, v: 0.27, rev: 0.35, faint });
      syllable(a, { t: 0.17, d: 0.36, f: [880, 690, 560, 430], f1: [1150, 580], f2: [2850, 1500], fmHz: 26, fmDepth: 28, drive: 1.8, v: 0.26, rev: 0.38, faint });
      return true;

    case 'nyxion': // 닉시온(준전설 · 어둠 동굴): 다크라이풍 날카로운 심연 암흑 포효
      breathBurst(a, 0, 0.32, 0.22, 1800, 520, 1.4, faint, 0.38);
      syllable(a, { t: 0, d: 0.2, f: [340, 210, 420, 270], f1: [580, 960], f2: [1550, 2600], fmRatio: 2.32, fmDepth: 115, sub: 0.6, drive: 3.1, v: 0.3, rev: 0.42, faint });
      syllable(a, { t: 0.18, d: 0.42, f: [280, 195, 145, 96], f1: [840, 340], f2: [2200, 880], fmHz: 44, fmDepth: 52, sub: 0.7, drive: 3.2, v: 0.31, rev: 0.45, faint });
      return true;

    // ── 솔라리스 군도 11종 전설 · 준전설 · 인공 실험체 시그니처 울음소리 ──
    case 'coralia': // 코랄리아(산호 준전설): 맑은 수중 산호 하모닉 + 돌고래 트릴
      syllable(a, { t: 0, d: 0.17, f: [480, 760, 620, 890], f1: [680, 1200], f2: [1750, 2900], trillHz: 36, trillSemi: 2.2, drive: 1.6, v: 0.27, rev: 0.34, faint });
      syllable(a, { t: 0.16, d: 0.36, f: [860, 680, 790, 510], f1: [1100, 620], f2: [2700, 1600], fmHz: 24, fmDepth: 28, drive: 1.5, v: 0.26, rev: 0.38, faint });
      return true;

    case 'sakuraya': // 사쿠라야(벚꽃 준전설): 우아한 벚꽃 여우의 요염한 2단 상승-하락 발성
      syllable(a, { t: 0, d: 0.16, f: [620, 920, 800, 1080], f1: [820, 1340], f2: [2000, 3150], fmHz: 28, fmDepth: 24, drive: 1.6, v: 0.26, rev: 0.34, faint });
      syllable(a, { t: 0.15, d: 0.38, f: [1040, 840, 940, 590], f1: [1220, 680], f2: [2950, 1700], trillHz: 30, trillSemi: 1.5, drive: 1.6, v: 0.26, rev: 0.38, faint });
      shimmerNote(a, 0.12, 0.32, 1318, 1760, 0.065, faint);
      return true;

    case 'amethion': // 아메티온(자수정 준전설): 수정 거신의 크리스탈 링모듈 + 묵직한 동굴 포효
      breathBurst(a, 0, 0.3, 0.22, 1100, 380, 1.6, faint, 0.35);
      syllable(a, { t: 0, d: 0.22, f: [155, 235, 190, 130], f1: [360, 740], f2: [1020, 2100], fmRatio: 2.41, fmDepth: 85, sub: 0.85, drive: 3.0, v: 0.32, rev: 0.4, faint });
      syllable(a, { t: 0.19, d: 0.44, f: [180, 135, 102, 72], f1: [640, 290], f2: [1850, 780], fmHz: 34, fmDepth: 32, sub: 0.9, drive: 3.1, v: 0.33, rev: 0.44, faint });
      return true;

    case 'eclipsa': // 이클립사(일식 초전설): 루나아라/이벨타르식 암흑 일식 괴조음 + 심연 공명
      breathBurst(a, 0, 0.36, 0.24, 2400, 700, 1.3, faint, 0.4);
      syllable(a, { t: 0, d: 0.2, f: [680, 1120, 860, 1260], f1: [860, 1480], f2: [2150, 3400], fmRatio: 1.73, fmDepth: 130, trillHz: 40, trillSemi: 2.0, drive: 3.0, v: 0.3, rev: 0.42, faint });
      syllable(a, { t: 0.18, d: 0.5, f: [1180, 740, 420, 210], f1: [1350, 440], f2: [3100, 1050], fmHz: 46, fmDepth: 64, sub: 0.65, drive: 3.2, v: 0.32, rev: 0.48, faint });
      return true;

    case 'aurorion': // 오로리온(오로라 초전설): 스이쿤/큐레무식 빙하 수정 늑대 하울링
      breathBurst(a, 0, 0.4, 0.18, 3200, 1500, 1.8, faint, 0.4);
      syllable(a, { t: 0, d: 0.24, f: [340, 580, 510, 740], f1: [580, 1120], f2: [1600, 2900], fmRatio: 1.5, fmDepth: 55, sub: 0.45, drive: 2.1, v: 0.29, rev: 0.42, faint });
      syllable(a, { t: 0.21, d: 0.5, f: [720, 620, 460, 285], f1: [1080, 520], f2: [2800, 1320], fmHz: 26, fmDepth: 32, sub: 0.55, drive: 2.2, v: 0.3, rev: 0.48, faint });
      [1175, 1568, 2093].forEach((hz, i) => shimmerNote(a, 0.18 + i * 0.06, 0.34, hz, hz * 1.02, 0.07, faint));
      return true;

    case 'solarion': // 솔라리온(태양 신화 루미): 솔가레오급 태양 사자의 작열하는 황금 포효!
      breathBurst(a, 0, 0.48, 0.28, 1900, 620, 1.2, faint, 0.42);
      syllable(a, { t: 0, d: 0.22, f: [220, 390, 320, 450], f1: [480, 960], f2: [1300, 2650], fmHz: 52, fmDepth: 62, sub: 0.8, drive: 3.3, v: 0.34, rev: 0.42, faint });
      syllable(a, { t: 0.19, d: 0.6, f: [440, 340, 225, 128], f1: [940, 390], f2: [2550, 980], fmHz: 42, fmDepth: 48, sub: 0.92, drive: 3.4, trillHz: 28, trillSemi: 1.5, v: 0.36, rev: 0.5, faint });
      [880, 1175, 1760].forEach((hz, i) => shimmerNote(a, 0.2 + i * 0.065, 0.36, hz, hz * 1.02, 0.07, faint));
      return true;

    case 'proto_alpha': // 제1 실험체 알파제로(에스퍼·드래곤): 초능력 사이오닉 워프 + 결정체 포효
      breathBurst(a, 0, 0.22, 0.2, 2800, 1100, 1.8, faint, 0.38);
      syllable(a, { t: 0, d: 0.2, f: [420, 880, 520, 960], f1: [700, 1450], f2: [1900, 3400], fmRatio: 2.15, fmDepth: 145, sub: 0.45, drive: 2.7, v: 0.3, rev: 0.4, faint });
      syllable(a, { t: 0.18, d: 0.46, f: [920, 540, 680, 260], f1: [1350, 480], f2: [3200, 1180], fmRatio: 1.62, fmDepth: 95, sub: 0.55, drive: 2.8, v: 0.31, rev: 0.45, faint });
      return true;

    case 'proto_venom': // 제2 실험체 바이오닉스(독·암흑): 치찰 맹독 분사 + 기괴한 2단 독성 포효
      breathBurst(a, 0, 0.38, 0.28, 3600, 1200, 2.2, faint, 0.32);
      syllable(a, { t: 0.04, d: 0.2, f: [310, 520, 260, 410], f1: [540, 1080], f2: [1500, 2750], fmHz: 78, fmDepth: 110, sub: 0.55, drive: 3.4, v: 0.31, rev: 0.36, faint });
      syllable(a, { t: 0.21, d: 0.44, f: [390, 240, 175, 98], f1: [980, 360], f2: [2450, 880], fmHz: 62, fmDepth: 75, sub: 0.65, drive: 3.5, v: 0.32, rev: 0.42, faint });
      return true;

    case 'proto_mecha': // 제3 실험체 크로노메카(강철·전기): 게노세크트/메타그로스급 강철 병기 부팅 포효
      breathBurst(a, 0, 0.18, 0.24, 3400, 800, 1.5, faint, 0.32);
      syllable(a, { t: 0, d: 0.18, f: [260, 620, 440, 740], f1: [520, 1280], f2: [1500, 3200], fmRatio: 2.71, fmDepth: 170, trillHz: 48, trillSemi: 3.0, sub: 0.7, drive: 3.3, v: 0.31, rev: 0.36, faint });
      syllable(a, { t: 0.16, d: 0.48, f: [700, 410, 280, 135], f1: [1180, 390], f2: [2950, 960], fmRatio: 2.41, fmDepth: 120, sub: 0.85, drive: 3.4, v: 0.33, rev: 0.42, faint });
      return true;

    case 'harmony_celest': // 하모니아(공존의 초전설): 라티아스/멜로엣타풍 천상의 3화음 공명 노래
      syllable(a, { t: 0, d: 0.2, f: [587, 880, 784, 1046], f1: [820, 1350], f2: [2050, 3250], fmHz: 20, fmDepth: 18, drive: 1.4, v: 0.26, rev: 0.42, faint });
      syllable(a, { t: 0.19, d: 0.46, f: [1046, 1175, 988, 784], f1: [1280, 760], f2: [3150, 1850], fmHz: 18, fmDepth: 22, drive: 1.35, v: 0.26, rev: 0.48, faint });
      [784, 988, 1175, 1568, 1976].forEach((hz, i) => shimmerNote(a, 0.08 + i * 0.065, 0.38, hz, hz * 1.02, 0.075, faint));
      return true;

    case 'nyx_aether': // 최종 실험체 001 / ZENITH: 뮤츠+테오키스급 압도적 초능력 충격파 + 이중 성좌 포효!!
      breathBurst(a, 0, 0.18, 0.28, 3800, 1200, 1.4, faint, 0.44);
      // 1단: 초능력 파동 급상승 스윕
      syllable(a, { t: 0, d: 0.22, f: [280, 780, 560, 1120], f1: [520, 1560], f2: [1480, 3600], fmRatio: 2.18, fmDepth: 180, trillHz: 46, trillSemi: 2.4, sub: 0.65, drive: 3.2, v: 0.32, rev: 0.46, faint });
      // 2단: 성좌 폭주 이중 포효 (서브 임팩트 + 고음 사이오닉 찢김)
      syllable(a, { t: 0.19, d: 0.62, f: [1080, 620, 420, 185], f1: [1480, 420], f2: [3500, 1020], fmRatio: 1.68, fmDepth: 135, fmHz: 54, sub: 0.9, drive: 3.5, v: 0.35, rev: 0.54, faint });
      [1318, 1760, 2349].forEach((hz, i) => shimmerNote(a, 0.22 + i * 0.055, 0.38, hz, hz * 0.94, 0.075, faint));
      return true;

    default:
      return false;
  }
}

// ── 14개 포켓몬 생물 발성 아키타입 분류 ─────────────────────
type VoiceArchetype =
  | 'cute_starter' | 'bird_raptor' | 'beast_predator' | 'dragon_wyrm'
  | 'aqua_marine' | 'heavy_titan' | 'steel_mecha' | 'electric_spark'
  | 'ice_aurora' | 'fairy_light' | 'psychic_esper' | 'poison_venom'
  | 'dark_shadow' | 'plant_bloom';

/** 진화 계통 루트 ID & 진화 단계(0=1단계, 1=2단계, 2=최종단계) 추론 */
function parseEvolution(species: string, totalStat: number): { root: string; stage: 0 | 1 | 2 } {
  const mNum = species.match(/^(.+?)[_-]?([123])$/);
  if (mNum) return { root: mNum[1], stage: (Number(mNum[2]) - 1) as 0 | 1 | 2 };
  const mLet = species.match(/^(.+?)([abc])$/);
  if (mLet && species.length <= 5) {
    return { root: mLet[1], stage: (mLet[2] === 'a' ? 0 : mLet[2] === 'b' ? 1 : 2) };
  }
  // 이름 기반 진화 단계 추론 (종족치 합계 활용)
  const stage: 0 | 1 | 2 = totalStat >= 480 ? 2 : totalStat >= 360 ? 1 : 0;
  return { root: species, stage };
}

function classifyArchetype(species: string, type: string, kind: string, stage: 0 | 1 | 2): VoiceArchetype {
  // 1) 생물 종(kind) 우선 매칭
  if (/새|매|독수리|올빼미|까마귀|참새|불새|갈매기|백조|펭귄/.test(kind) || species === 'poreureu') return 'bird_raptor';
  if (/용|룡|드래곤|화석|공룡/.test(kind) || type === '드래곤') return 'dragon_wyrm';
  if (/기계|로봇|골렘|갑주|검|방패|태엽|톱니/.test(kind) || type === '강철') return 'steel_mecha';
  if (/독|뱀|전갈|거미|슬라임|독충|해파리/.test(kind) || type === '독') return 'poison_venom';
  if (/초능력|에스퍼|수정구|심령|성좌|오라/.test(kind) || type === '에스퍼') return 'psychic_esper';
  if (/박쥐|유령|그림자|까마귀|악마|심연/.test(kind) || type === '암흑') return 'dark_shadow';
  if (/번개|전기|스파크/.test(kind) || type === '전기') return 'electric_spark';
  if (/얼음|눈|빙하|서리|오로라/.test(kind) || type === '얼음') return 'ice_aurora';
  if (/물방울|개구리|해초|조개|소라|젤리|산호|물고기|고래|상어|가오리|게|문어|바다표범/.test(kind) || type === '물') return 'aqua_marine';
  if (/곰|거북|바위|두더지|거인|돼지|모래|진흙|코뿔소|하마|맘모스/.test(kind) || type === '땅') return 'heavy_titan';
  if (/나비|반딧불|등불|별|달|수정|구름|요정/.test(kind) || type === '요정' || type === '빛') return 'fairy_light';
  if (/강아지|고양이|표범|여우|늑대|사자|호랑|전사|무사|복서|토끼/.test(kind) || type === '불' || type === '격투') {
    if (stage === 0 && /강아지|고양이|토끼|여우|새록|찰랑|모락/.test(kind + species)) return 'cute_starter';
    return 'beast_predator';
  }
  if (/새싹|꽃|솔방울|버섯|덩굴|나무|연잎|선인장/.test(kind) || type === '풀') return stage === 0 ? 'plant_bloom' : 'plant_bloom';
  if (type === '바람') return 'bird_raptor';
  return stage === 0 ? 'cute_starter' : 'beast_predator';
}

/** 294종 전체 루미 포켓몬 스타일 고유 울음소리 재생 (faint=true: 기절 피치 처짐) */
export function playLumiCry(a: CryAudioCtx, species: string, faint = false) {
  if (playLegendCry(a, species, faint)) return;

  const sp = SPECIES[species];
  const type = sp?.type ?? '노말';
  const kind = sp?.kind ?? '';
  const totalStat = sp?.base
    ? sp.base.hp + sp.base.atk + sp.base.def + (sp.base.spAtk ?? sp.base.atk) + (sp.base.spDef ?? sp.base.def) + sp.base.spd
    : 320;
  const { root, stage } = parseEvolution(species, totalStat);
  const arch = classifyArchetype(species, type, kind, stage);

  // 같은 진화 계통은 비슷한 음색 시드를 공유하고, 개체(진화 단계)별로 체급·음역·거칠기를 변화!
  const famRand = prng(hashStr(root));
  const spRand = prng(hashStr(species));

  // 진화 단계별 체급 스케일링 (어릴수록 높고 경쾌, 최종진화일수록 묵직하고 위엄 있게)
  const stagePitch = stage === 0 ? 1.24 : stage === 1 ? 0.98 : 0.74;
  const stageDur = stage === 0 ? 0.84 : stage === 1 ? 1.0 : 1.18;
  const stageSub = stage === 0 ? 0 : stage === 1 ? 0.25 : 0.58;
  const stageDrive = stage === 0 ? 1.55 : stage === 1 ? 2.25 : 2.95;
  const p = stagePitch * (0.88 + famRand() * 0.24) * (0.95 + spRand() * 0.1);
  const pat = Math.floor(famRand() * 3); // 같은 아키타입 내에서도 3가지 포켓몬 억양 패턴으로 개성 차별화!

  switch (arch) {
    case 'cute_starter': {
      // 피카츄/이브이/스타터 1단계: 2~3음절 밝고 찰진 포먼트 발성 ("삐-야!", "미-앙!", "큐-륏!")
      const b = 520 * p;
      breathBurst(a, 0, 0.035, 0.1, 2600, 3400, 2.5, faint, 0.08);
      if (pat === 0) {
        // 짧은 상승 + 귀여운 피치 바운스 ("삐-야앗!")
        syllable(a, { t: 0, d: 0.11 * stageDur, f: [b * 0.92, b * 1.32, b * 1.18, b * 1.38], f1: [680, 1080], f2: [1850, 2900], fmHz: 28, fmDepth: 18, drive: stageDrive, v: 0.28, rev: 0.15, faint });
        syllable(a, { t: 0.12 * stageDur, d: 0.17 * stageDur, f: [b * 1.25, b * 1.58, b * 1.22, b * 0.94], f1: [980, 620], f2: [2750, 1750], trillHz: 34, trillSemi: 1.8, drive: stageDrive, v: 0.29, rev: 0.18, faint });
      } else if (pat === 1) {
        // 3음절 톡톡 트릴 ("큐-루-링!")
        syllable(a, { t: 0, d: 0.08 * stageDur, f: [b, b * 1.24, b * 1.12, b * 1.2], f1: [640, 960], f2: [1750, 2600], drive: 1.5, v: 0.25, faint });
        syllable(a, { t: 0.085 * stageDur, d: 0.085 * stageDur, f: [b * 1.15, b * 1.42, b * 1.3, b * 1.36], f1: [760, 1140], f2: [2050, 3000], drive: 1.55, v: 0.26, faint });
        syllable(a, { t: 0.175 * stageDur, d: 0.15 * stageDur, f: [b * 1.35, b * 1.55, b * 1.15, b * 0.88], f1: [1060, 580], f2: [2900, 1650], fmHz: 30, fmDepth: 22, drive: 1.6, v: 0.27, rev: 0.18, faint });
      } else {
        // 애교 있는 상향-하향 ("미-야옹~")
        syllable(a, { t: 0, d: 0.25 * stageDur, f: [b * 0.82, b * 1.48, b * 1.18, b * 0.78], f1: [580, 1150], f2: [1600, 2850], fmHz: 22, fmDepth: 24, trillHz: 26, trillSemi: 1.3, drive: stageDrive, v: 0.29, rev: 0.18, faint });
      }
      break;
    }

    case 'bird_raptor': {
      // 피죤투/찌르호크/스왈로: 초고속 트릴 + 날카로운 2단 괴조음 ("삐리릿-끼익!")
      const b = (stage === 2 ? 780 : 960) * p;
      breathBurst(a, 0, 0.07, 0.14, 3400, 1800, 1.8, faint, 0.15);
      syllable(a, { t: 0, d: 0.12 * stageDur, f: [b * 0.88, b * 1.38, b * 1.08, b * 1.44], f1: [950, 1520], f2: [2300, 3600], trillHz: 46 + famRand() * 14, trillSemi: 2.3, fmHz: 52, fmDepth: 55, drive: stageDrive, v: 0.26, rev: 0.2, faint });
      syllable(a, { t: 0.13 * stageDur, d: 0.24 * stageDur, f: [b * 1.36, b * 1.12, b * 0.78, b * 0.56], f1: [1420, 680], f2: [3400, 1650], fmHz: 42, fmDepth: 48, drive: stageDrive + 0.3, v: 0.28, rev: 0.24, faint });
      break;
    }

    case 'beast_predator': {
      // 윈디/루카리오/리자몽/어흥염: 성대 그르렁 FM + 입 벌리며 포효 ("그르르-아악!")
      const b = 275 * p;
      breathBurst(a, 0, 0.22 * stageDur, 0.19, 1500, 620, 1.4, faint, 0.2);
      if (pat === 0) {
        syllable(a, { t: 0, d: 0.13 * stageDur, f: [b * 0.9, b * 1.32, b * 1.12, b * 1.25], f1: [420, 780], f2: [1150, 2150], fmHz: 56, fmDepth: 48, sub: stageSub, drive: stageDrive + 0.4, v: 0.3, rev: 0.2, faint });
        syllable(a, { t: 0.12 * stageDur, d: 0.28 * stageDur, f: [b * 1.28, b * 1.06, b * 0.76, b * 0.54], f1: [840, 390], f2: [2250, 1020], fmHz: 44, fmDepth: 42, sub: stageSub + 0.15, drive: stageDrive + 0.5, v: 0.32, rev: 0.24, faint });
      } else {
        // 단발 폭발 포효 ("크와아악!")
        syllable(a, { t: 0, d: 0.34 * stageDur, f: [b * 0.85, b * 1.48, b * 0.95, b * 0.52], f1: [460, 880], f2: [1250, 2300], fmHz: 52 + famRand() * 18, fmDepth: 54, trillHz: 32, trillSemi: 1.5, sub: stageSub + 0.1, drive: stageDrive + 0.5, v: 0.32, rev: 0.24, faint });
      }
      break;
    }

    case 'dragon_wyrm': {
      // 한카리아스/보만다/망나뇽: 메탈릭 FM 링모듈 + 웅장한 서브옥타브 용포효
      const b = 225 * p;
      breathBurst(a, 0, 0.28 * stageDur, 0.22, 1800, 650, 1.4, faint, 0.28);
      syllable(a, { t: 0, d: 0.16 * stageDur, f: [b * 1.05, b * 1.52, b * 1.22, b * 1.62], f1: [480, 960], f2: [1380, 2650], fmRatio: 1.5, fmDepth: 85, sub: Math.max(0.45, stageSub), drive: 3.1, v: 0.31, rev: 0.28, faint });
      syllable(a, { t: 0.14 * stageDur, d: 0.38 * stageDur, f: [b * 1.55, b * 1.12, b * 0.78, b * 0.5], f1: [920, 380], f2: [2500, 960], fmHz: 46, fmDepth: 52, trillHz: 30, trillSemi: 1.7, sub: Math.max(0.6, stageSub + 0.2), drive: 3.2, v: 0.33, rev: 0.34, faint });
      break;
    }

    case 'aqua_marine': {
      // 꼬부기/샤미드/개굴닌자/라프라스: 수중 포먼트 스윕 + 버블 트릴 ("뽀르륵-쿠오옹!")
      const b = 340 * p;
      breathBurst(a, 0.02, 0.14 * stageDur, 0.12, 1300, 700, 2.4, faint, 0.24);
      if (stage === 0) {
        syllable(a, { t: 0, d: 0.1 * stageDur, f: [b * 0.9, b * 1.45, b * 1.1, b * 1.55], f1: [520, 1020], f2: [1400, 2500], trillHz: 34, trillSemi: 2.4, drive: 1.5, v: 0.28, rev: 0.22, faint });
        syllable(a, { t: 0.11 * stageDur, d: 0.18 * stageDur, f: [b * 1.42, b * 1.05, b * 1.32, b * 0.84], f1: [960, 520], f2: [2400, 1350], fmHz: 24, fmDepth: 28, drive: 1.5, v: 0.28, rev: 0.24, faint });
      } else {
        syllable(a, { t: 0, d: 0.36 * stageDur, f: [b * 0.85, b * 1.38, b * 0.96, b * 0.6], f1: [440, 860], f2: [1200, 2150], fmHz: 22, fmDepth: 26, trillHz: 24, trillSemi: 1.6, sub: stageSub + 0.2, drive: 2.1, v: 0.31, rev: 0.3, faint });
      }
      break;
    }

    case 'heavy_titan': {
      // 마기라스/잠만보/코뿌리: 초저음 성대 + 땅울림 브레스 ("구우우-워엉!")
      const b = 135 * p;
      breathBurst(a, 0, 0.34 * stageDur, 0.24, 580, 240, 1.3, faint, 0.24);
      syllable(a, { t: 0, d: 0.15 * stageDur, f: [b * 1.15, b * 1.38, b * 1.05, b * 0.92], f1: [300, 580], f2: [820, 1480], fmHz: 34, fmDepth: 24, sub: 0.85, drive: 3.1, v: 0.34, rev: 0.24, atk: 0.02, faint });
      syllable(a, { t: 0.13 * stageDur, d: 0.34 * stageDur, f: [b * 1.02, b * 0.8, b * 0.65, b * 0.48], f1: [540, 230], f2: [1380, 620], fmHz: 26, fmDepth: 20, sub: 0.95, drive: 3.2, v: 0.35, rev: 0.28, faint });
      break;
    }

    case 'steel_mecha': {
      // 메타그로스/자포코일/보스로라: 비조화 금속 링모듈(2.41×) + 날카로운 강철 스텝
      const b = 290 * p;
      breathBurst(a, 0, 0.1, 0.18, 3600, 1400, 1.6, faint, 0.24);
      syllable(a, { t: 0, d: 0.14 * stageDur, f: [b, b * 1.48, b * 1.12, b * 1.56], f1: [620, 1280], f2: [1750, 3250], fmRatio: 2.41, fmDepth: 135, trillHz: 42, trillSemi: 2.5, sub: stageSub, drive: 2.9, v: 0.29, rev: 0.26, faint });
      syllable(a, { t: 0.13 * stageDur, d: 0.28 * stageDur, f: [b * 1.48, b * 0.92, b * 1.15, b * 0.64], f1: [1180, 480], f2: [3050, 1220], fmRatio: 2.71, fmDepth: 110, sub: stageSub + 0.15, drive: 3.0, v: 0.3, rev: 0.3, faint });
      break;
    }

    case 'electric_spark': {
      // 피카츄/렌트라/전룡: 날카로운 전기 크랙 + 스타카토 2~3음절 고속 트릴 ("삐리-찌릿!")
      const b = 640 * p;
      breathBurst(a, 0, 0.055, 0.22, 4200, 2000, 1.4, faint, 0.16);
      syllable(a, { t: 0, d: 0.1 * stageDur, f: [b * 0.95, b * 1.52, b * 1.1, b * 1.64], f1: [860, 1480], f2: [2200, 3600], trillHz: 56, trillSemi: 3.0, fmHz: 84, fmDepth: 95, drive: 2.8, v: 0.27, rev: 0.18, faint });
      breathBurst(a, 0.11 * stageDur, 0.05, 0.18, 4600, 1800, 1.4, faint, 0.16);
      syllable(a, { t: 0.115 * stageDur, d: 0.19 * stageDur, f: [b * 1.55, b * 1.18, b * 1.46, b * 0.78], f1: [1380, 740], f2: [3400, 1900], trillHz: 52, trillSemi: 2.4, fmHz: 74, fmDepth: 75, drive: 2.9, v: 0.28, rev: 0.22, faint });
      break;
    }

    case 'ice_aurora': {
      // 글레이시아/눈여아/맘모꾸리: 차가운 얼음 결정 트릴 + 수정 하모닉 쉬머
      const b = 520 * p;
      breathBurst(a, 0, 0.2 * stageDur, 0.15, 3400, 1900, 2.0, faint, 0.28);
      syllable(a, { t: 0, d: 0.15 * stageDur, f: [b * 0.95, b * 1.38, b * 1.18, b * 1.48], f1: [780, 1340], f2: [2100, 3400], fmRatio: 1.5, fmDepth: 55, drive: 1.8, v: 0.26, rev: 0.3, faint });
      syllable(a, { t: 0.14 * stageDur, d: 0.26 * stageDur, f: [b * 1.42, b * 1.08, b * 0.88, b * 0.64], f1: [1220, 620], f2: [3150, 1650], trillHz: 34, trillSemi: 1.8, sub: stageSub * 0.6, drive: 1.9, v: 0.27, rev: 0.34, faint });
      shimmerNote(a, 0.08, 0.28, b * 2.5, b * 3.0, 0.065, faint);
      break;
    }

    case 'fairy_light': {
      // 님피아/가디안/토게키스: 맑고 영롱한 2~3음절 포먼트 + 요정 차임 스파클
      const b = 620 * p;
      syllable(a, { t: 0, d: 0.12 * stageDur, f: [b * 0.92, b * 1.3, b * 1.15, b * 1.42], f1: [820, 1320], f2: [2050, 3200], fmHz: 24, fmDepth: 20, drive: 1.35, v: 0.25, rev: 0.28, faint });
      syllable(a, { t: 0.12 * stageDur, d: 0.22 * stageDur, f: [b * 1.36, b * 1.56, b * 1.24, b * 0.96], f1: [1240, 760], f2: [3050, 1950], trillHz: 30, trillSemi: 1.6, drive: 1.35, v: 0.26, rev: 0.32, faint });
      shimmerNote(a, 0.04, 0.22, b * 2.0, b * 2.5, 0.065, faint);
      shimmerNote(a, 0.14, 0.26, b * 2.5, b * 3.0, 0.06, faint);
      break;
    }

    case 'psychic_esper': {
      // 후딘/에브이/가디안: 초능력 주파수 워프 + 이중 위상 공명 ("우우웅-퀴이잉!")
      const b = 430 * p;
      syllable(a, { t: 0, d: 0.16 * stageDur, f: [b * 0.85, b * 1.46, b * 1.02, b * 1.62], f1: [640, 1360], f2: [1750, 3300], fmRatio: 2.0, fmDepth: 115, drive: 2.1, v: 0.27, rev: 0.32, faint });
      syllable(a, { t: 0.15 * stageDur, d: 0.3 * stageDur, f: [b * 1.56, b * 1.05, b * 1.34, b * 0.68], f1: [1280, 560], f2: [3150, 1450], fmRatio: 1.62, fmDepth: 88, sub: stageSub * 0.5, drive: 2.2, v: 0.28, rev: 0.38, faint });
      break;
    }

    case 'poison_venom': {
      // 팬텀/독개굴/아보크: 날카로운 쉬익 독기 치찰음 + 끈적한 하향 FM ("쉬이익-꾸르륵!")
      const b = 330 * p;
      breathBurst(a, 0, 0.22 * stageDur, 0.22, 3400, 1400, 2.4, faint, 0.2);
      syllable(a, { t: 0.04, d: 0.14 * stageDur, f: [b * 1.25, b * 0.88, b * 1.32, b * 0.96], f1: [640, 1080], f2: [1700, 2700], fmHz: 76, fmDepth: 85, drive: stageDrive + 0.5, v: 0.28, rev: 0.22, faint });
      syllable(a, { t: 0.16 * stageDur, d: 0.24 * stageDur, f: [b * 1.05, b * 0.72, b * 0.86, b * 0.48], f1: [940, 380], f2: [2400, 960], fmHz: 60, fmDepth: 62, sub: stageSub, drive: stageDrive + 0.5, v: 0.29, rev: 0.24, faint });
      break;
    }

    case 'dark_shadow': {
      // 블래키/앱솔/조로아크: 불협화음 으르렁 + 날카로운 암흑 찢김 ("크르륵-샤악!")
      const b = 280 * p;
      breathBurst(a, 0, 0.2 * stageDur, 0.19, 2100, 680, 1.5, faint, 0.28);
      syllable(a, { t: 0, d: 0.14 * stageDur, f: [b * 1.18, b * 0.82, b * 1.36, b * 0.95], f1: [520, 980], f2: [1450, 2600], fmRatio: 2.32, fmDepth: 95, sub: stageSub, drive: 3.0, v: 0.29, rev: 0.28, faint });
      syllable(a, { t: 0.13 * stageDur, d: 0.28 * stageDur, f: [b * 1.12, b * 0.76, b * 0.62, b * 0.44], f1: [860, 340], f2: [2250, 880], fmHz: 48, fmDepth: 48, sub: stageSub + 0.15, drive: 3.1, v: 0.3, rev: 0.32, faint });
      break;
    }

    case 'plant_bloom':
    default: {
      // 이상해씨/치코리타/나뭇잎: 따뜻하고 통통 튀는 포먼트 발성 ("포로-롱!" / "이-사앙!")
      const b = 410 * p;
      breathBurst(a, 0, 0.08, 0.1, 2200, 1500, 2.0, faint, 0.16);
      if (stage === 0) {
        syllable(a, { t: 0, d: 0.11 * stageDur, f: [b * 0.92, b * 1.28, b * 1.1, b * 1.34], f1: [580, 960], f2: [1580, 2500], trillHz: 28, trillSemi: 1.5, drive: 1.55, v: 0.27, rev: 0.18, faint });
        syllable(a, { t: 0.11 * stageDur, d: 0.19 * stageDur, f: [b * 1.3, b * 1.05, b * 1.2, b * 0.82], f1: [920, 540], f2: [2400, 1450], fmHz: 22, fmDepth: 20, drive: 1.6, v: 0.28, rev: 0.2, faint });
      } else {
        syllable(a, { t: 0, d: 0.14 * stageDur, f: [b * 0.9, b * 1.24, b * 1.02, b * 1.18], f1: [480, 860], f2: [1320, 2250], fmHz: 38, fmDepth: 34, sub: stageSub, drive: stageDrive, v: 0.29, rev: 0.22, faint });
        syllable(a, { t: 0.13 * stageDur, d: 0.28 * stageDur, f: [b * 1.16, b * 0.92, b * 0.74, b * 0.56], f1: [820, 420], f2: [2150, 1080], fmHz: 32, fmDepth: 28, sub: stageSub + 0.1, drive: stageDrive, v: 0.3, rev: 0.25, faint });
      }
      break;
    }
  }
}
