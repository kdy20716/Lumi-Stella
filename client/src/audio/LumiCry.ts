// 127종 루미 고유 울음소리 합성기 (WebAudio)
// - 전설 9종: 각각 완전히 다른 다층 시그니처 보스 울음소리
// - 일반 118종: 종 ID 해시 + 생물 유형(새/맹수/용/수서/거체/요정·빛/식물/소동물) + 진화 단계별 체급에 따라
//   음높이·파형·음절 수·억양·비브라토가 모두 다른 개성 있는 울음소리 생성
import { SPECIES } from '@shared/data';

export interface CryAudioCtx {
  ctx: AudioContext;
  out: AudioNode;
  noiseBuf: AudioBuffer | null;
}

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

/** 단일 음절 합성 (주파수 글라이드 + 비브라토 + 필터 + 엔벨로프) */
function voice(
  a: CryAudioCtx,
  opt: {
    t: number; d: number; f1: number; f2: number; f3?: number;
    w?: OscillatorType; v?: number;
    vibHz?: number; vibDepth?: number;
    lp?: number; bp?: number; q?: number;
    attack?: number;
  },
) {
  const { ctx, out } = a;
  const t0 = ctx.currentTime + opt.t;
  const osc = ctx.createOscillator();
  osc.type = opt.w ?? 'triangle';
  osc.frequency.setValueAtTime(Math.max(30, opt.f1), t0);
  if (opt.f3 !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opt.f2), t0 + opt.d * 0.45);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opt.f3), t0 + opt.d);
  } else {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opt.f2), t0 + opt.d);
  }

  if (opt.vibHz && opt.vibDepth) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(opt.vibHz, t0);
    lfoGain.gain.setValueAtTime(opt.vibDepth, t0);
    lfo.connect(lfoGain).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + opt.d + 0.03);
  }

  let node: AudioNode = osc;
  if (opt.bp) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = opt.bp; f.Q.value = opt.q ?? 2.5;
    node = node.connect(f);
  } else if (opt.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = opt.lp;
    node = node.connect(f);
  }

  const g = ctx.createGain();
  const atk = Math.min(opt.attack ?? 0.012, opt.d * 0.35);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opt.v ?? 0.22, t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + opt.d);
  node.connect(g).connect(out);
  osc.start(t0);
  osc.stop(t0 + opt.d + 0.03);
}

/** 숨결·포효 질감용 필터 노이즈 */
function breath(a: CryAudioCtx, t: number, d: number, v: number, bp: number, q = 1.8) {
  if (!a.noiseBuf) return;
  const { ctx, out, noiseBuf } = a;
  const t0 = ctx.currentTime + t;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = bp; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.04, d * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  src.connect(f).connect(g).connect(out);
  src.start(t0, Math.random() * 0.4);
  src.stop(t0 + d + 0.03);
}

// ── 전설 9종 전용 시그니처 울음소리 ─────────────────────────
function playLegendCry(a: CryAudioCtx, species: string, p: number): boolean {
  switch (species) {
    case 'byeolmuri': // 별무리: 성좌 금속성 용포효 + 별빛 화음 잔향
      voice(a, { t: 0, d: 0.72, f1: 210 * p, f2: 340 * p, f3: 145 * p, w: 'sawtooth', v: 0.22, vibHz: 18, vibDepth: 16, lp: 1800 });
      voice(a, { t: 0.02, d: 0.65, f1: 420 * p, f2: 680 * p, f3: 290 * p, w: 'triangle', v: 0.14, vibHz: 24, vibDepth: 20 });
      [880, 1175, 1318, 1760].forEach((f, i) => voice(a, { t: 0.12 + i * 0.06, d: 0.35, f1: f * p, f2: f * 1.02 * p, w: 'sine', v: 0.11 }));
      breath(a, 0, 0.55, 0.18, 1200, 1.5);
      return true;

    case 'onnuri': // 제네시스: 태초의 저음 공명 + 7속성 상승 천상 차임
      voice(a, { t: 0, d: 0.85, f1: 110 * p, f2: 165 * p, f3: 130 * p, w: 'sawtooth', v: 0.2, lp: 720, attack: 0.06 });
      voice(a, { t: 0.04, d: 0.8, f1: 220 * p, f2: 330 * p, f3: 260 * p, w: 'triangle', v: 0.16, vibHz: 9, vibDepth: 8 });
      [523, 587, 659, 784, 880, 1046, 1318].forEach((f, i) =>
        voice(a, { t: 0.08 + i * 0.055, d: 0.38, f1: f * p, f2: f * 1.01 * p, w: 'sine', v: 0.12 }),
      );
      return true;

    case 'stella': // 스텔라: 맑은 수정 사슴 트릴 + 오로라 성광
      voice(a, { t: 0, d: 0.28, f1: 660 * p, f2: 990 * p, w: 'sine', v: 0.2, vibHz: 16, vibDepth: 22 });
      voice(a, { t: 0.22, d: 0.45, f1: 990 * p, f2: 1320 * p, f3: 880 * p, w: 'triangle', v: 0.18, vibHz: 14, vibDepth: 25 });
      voice(a, { t: 0.14, d: 0.52, f1: 1568 * p, f2: 1975 * p, w: 'sine', v: 0.1 });
      return true;

    case 'haerang': // 해랑: 심해 해룡의 깊은 고래 공명 + 수중 메아리 2회
      voice(a, { t: 0, d: 0.62, f1: 185 * p, f2: 295 * p, f3: 120 * p, w: 'triangle', v: 0.28, vibHz: 7, vibDepth: 10, bp: 540, q: 2.2, attack: 0.05 });
      voice(a, { t: 0.24, d: 0.48, f1: 170 * p, f2: 245 * p, f3: 108 * p, w: 'sine', v: 0.16, bp: 460, q: 2 });
      voice(a, { t: 0.04, d: 0.4, f1: 520 * p, f2: 340 * p, w: 'sine', v: 0.09, vibHz: 12, vibDepth: 14 });
      breath(a, 0.05, 0.55, 0.16, 750, 2.2);
      return true;

    case 'hwaryun': // 화륜: 불사조의 날카로운 고음 포효 + 타오르는 불꽃 파열
      voice(a, { t: 0, d: 0.55, f1: 1180 * p, f2: 1420 * p, f3: 540 * p, w: 'sawtooth', v: 0.2, vibHz: 32, vibDepth: 48, lp: 3200 });
      voice(a, { t: 0.06, d: 0.45, f1: 590 * p, f2: 710 * p, f3: 270 * p, w: 'square', v: 0.1, lp: 1800 });
      breath(a, 0, 0.5, 0.24, 1500, 1.0);
      return true;

    case 'hwiram': // 휘람: 폭풍 매의 예리한 괴조음 + 번개 질풍
      voice(a, { t: 0, d: 0.18, f1: 1480 * p, f2: 2050 * p, w: 'sawtooth', v: 0.16, vibHz: 42, vibDepth: 65, lp: 4200 });
      voice(a, { t: 0.16, d: 0.42, f1: 1900 * p, f2: 920 * p, w: 'sawtooth', v: 0.18, vibHz: 34, vibDepth: 55, lp: 3400 });
      breath(a, 0.02, 0.48, 0.22, 2400, 1.4);
      return true;

    case 'narin': // 나린: 꽃별 요정의 맑은 하프 아르페지오 + 요정 트릴
      [784, 988, 1175, 1568, 1976].forEach((f, i) =>
        voice(a, { t: i * 0.055, d: 0.28, f1: f * p, f2: f * 1.03 * p, w: 'sine', v: 0.15 }),
      );
      voice(a, { t: 0.26, d: 0.34, f1: 1318 * p, f2: 1760 * p, w: 'triangle', v: 0.13, vibHz: 20, vibDepth: 32 });
      return true;

    case 'banseok': // 반석: 대지 거북의 초저음 지진 포효 + 바위 울림
      voice(a, { t: 0, d: 0.78, f1: 96 * p, f2: 72 * p, f3: 48 * p, w: 'sawtooth', v: 0.26, vibHz: 11, vibDepth: 8, lp: 420, attack: 0.04 });
      voice(a, { t: 0.02, d: 0.74, f1: 64 * p, f2: 46 * p, w: 'triangle', v: 0.28, lp: 300 });
      breath(a, 0, 0.68, 0.28, 320, 1.2);
      return true;

    case 'cheongyeop': // 청엽: 세계수 수호 사슴의 웅장한 뿔피리 공명 + 숲바람
      voice(a, { t: 0, d: 0.66, f1: 262 * p, f2: 392 * p, f3: 330 * p, w: 'triangle', v: 0.24, vibHz: 8, vibDepth: 10, lp: 1600, attack: 0.04 });
      voice(a, { t: 0.03, d: 0.62, f1: 392 * p, f2: 523 * p, f3: 494 * p, w: 'sine', v: 0.16, vibHz: 10, vibDepth: 12 });
      breath(a, 0.04, 0.55, 0.14, 2100, 1.8);
      return true;

    default:
      return false;
  }
}

type VoiceFamily = 'bird' | 'beast' | 'dragon' | 'aqua' | 'heavy' | 'ether' | 'plant' | 'critter';

function classifyFamily(species: string, type: string, kind: string): VoiceFamily {
  if (/새|매|올빼미|박쥐/.test(kind) || species === 'poreureu') return 'bird';
  if (/용|룡|화석/.test(kind)) return 'dragon';
  if (/강아지|고양이|표범|여우|늑대|사자|호랑/.test(kind) || ['saerok', 'saerok2', 'saerok3', 'chalang', 'chalang2', 'chalang3', 'busit'].includes(species)) return 'beast';
  if (/물방울|개구리|해초|조개|소라|젤리/.test(kind) || ['mallang', 'pongpong'].includes(species) || type === '물') return 'aqua';
  if (/곰|거북|바위|두더지|거인|돼지|모래|진흙/.test(kind) || ['jagal', 'ikkigom'].includes(species) || type === '땅') return 'heavy';
  if (/나비|반딧불|등불|별|달|수정|구름|요정/.test(kind) || type === '빛' || type === '요정') return 'ether';
  if (/새싹|꽃|솔방울|버섯|덩굴/.test(kind) || type === '풀') return 'plant';
  return 'critter';
}

/** 127종 루미 개별 울음소리 재생 (faint=true 면 기절할 때 처지는 울음소리) */
export function playLumiCry(a: CryAudioCtx, species: string, faint = false) {
  const pitchMul = faint ? 0.72 : 1;
  if (playLegendCry(a, species, pitchMul)) return;

  const sp = SPECIES[species];
  const type = sp?.type ?? '노말';
  const kind = sp?.kind ?? '';
  const fam = classifyFamily(species, type, kind);
  const rand = prng(hashStr(species));

  // 체급·진화 단계(a/b/c 또는 종족치 합계)에 따라 기본 음역대 자연스럽게 변화
  const totalStat = sp?.base ? sp.base.hp + sp.base.atk + sp.base.def + sp.base.spd : 210;
  const stageMul = species.endsWith('c') ? 0.76 : species.endsWith('b') ? 0.9 : species.endsWith('a') ? 1.16 : Math.max(0.75, Math.min(1.2, 260 / Math.max(170, totalStat)));
  const p = pitchMul * stageMul * (0.86 + rand() * 0.28);
  const durMul = faint ? 1.35 : 1;
  const syllables = 1 + Math.floor(rand() * 3); // 1~3음절

  switch (fam) {
    case 'bird': {
      // 맑고 높은 새 지저귐/휘파람 (진화형은 날카로운 매 울음)
      const base = 920 * p;
      for (let i = 0; i < Math.max(2, syllables); i++) {
        const up = rand() > 0.35;
        const f1 = base * (0.85 + rand() * 0.35);
        const f2 = f1 * (up ? 1.35 + rand() * 0.25 : 0.7 + rand() * 0.15);
        voice(a, {
          t: i * 0.11 * durMul,
          d: (0.11 + rand() * 0.06) * durMul,
          f1, f2,
          w: stageMul < 0.85 ? 'sawtooth' : 'sine',
          v: 0.17,
          vibHz: 26 + rand() * 18,
          vibDepth: 32 + rand() * 25,
          lp: 3800,
        });
      }
      break;
    }
    case 'beast': {
      // 강아지 멍멍 / 고양이 야옹 / 여우 캥 / 사자·늑대 그르렁
      const fierce = stageMul < 0.88 || /사자|늑대|호랑/.test(kind);
      const base = (fierce ? 240 : 460) * p;
      const cnt = fierce ? 1 : Math.min(2, syllables);
      for (let i = 0; i < cnt; i++) {
        const f1 = base * (0.9 + rand() * 0.25);
        const f2 = f1 * (fierce ? 0.62 : (rand() > 0.5 ? 1.35 : 0.78));
        const f3 = f1 * (fierce ? 0.48 : 0.95);
        voice(a, {
          t: i * 0.14 * durMul,
          d: (fierce ? 0.34 : 0.16) * durMul,
          f1, f2, f3,
          w: fierce ? 'sawtooth' : 'triangle',
          v: fierce ? 0.2 : 0.22,
          vibHz: fierce ? 18 + rand() * 12 : 10 + rand() * 8,
          vibDepth: fierce ? 18 : 12,
          lp: fierce ? 1400 : 2400,
        });
      }
      if (fierce) breath(a, 0, 0.28 * durMul, 0.16, 850, 1.4);
      break;
    }
    case 'dragon': {
      // 금속성 용 포효
      const base = 200 * p;
      voice(a, { t: 0, d: 0.44 * durMul, f1: base * 1.1, f2: base * 1.5, f3: base * 0.65, w: 'sawtooth', v: 0.2, vibHz: 22, vibDepth: 20, lp: 1900 });
      voice(a, { t: 0.03, d: 0.38 * durMul, f1: base * 2.1, f2: base * 1.4, w: 'square', v: 0.08, lp: 2200 });
      breath(a, 0, 0.36 * durMul, 0.16, 1100, 1.5);
      break;
    }
    case 'aqua': {
      // 방울·개구리·해초 수서 루미: 보글보글·개굴·수중 공명음
      const base = 360 * p;
      for (let i = 0; i < Math.max(2, syllables); i++) {
        const f1 = base * (0.8 + rand() * 0.4);
        const f2 = f1 * (1.28 + rand() * 0.42);
        voice(a, {
          t: i * 0.1 * durMul,
          d: (0.1 + rand() * 0.06) * durMul,
          f1, f2,
          w: 'sine',
          v: 0.22,
          vibHz: 18 + rand() * 14,
          vibDepth: 24,
          bp: 900 + rand() * 700,
          q: 2.0,
        });
      }
      break;
    }
    case 'heavy': {
      // 곰·거북·바위·거인: 묵직한 저음 울림
      const base = 135 * p;
      voice(a, { t: 0, d: 0.36 * durMul, f1: base * 1.15, f2: base * 0.72, w: 'sawtooth', v: 0.22, vibHz: 12, vibDepth: 9, lp: 620, attack: 0.03 });
      voice(a, { t: 0.02, d: 0.32 * durMul, f1: base * 0.65, f2: base * 0.48, w: 'triangle', v: 0.22, lp: 420 });
      breath(a, 0, 0.3 * durMul, 0.18, 420, 1.3);
      break;
    }
    case 'ether': {
      // 빛·요정·별·나비·반딧불: 영롱한 차임/트릴
      const base = 740 * p;
      const intervals = [1, 1.25, 1.5, 1.875];
      for (let i = 0; i < Math.max(2, syllables); i++) {
        const iv = intervals[Math.floor(rand() * intervals.length)];
        const f1 = base * iv;
        voice(a, {
          t: i * 0.075 * durMul,
          d: (0.18 + rand() * 0.08) * durMul,
          f1, f2: f1 * (1.04 + rand() * 0.08),
          w: i % 2 === 0 ? 'sine' : 'triangle',
          v: 0.16,
          vibHz: 16 + rand() * 10,
          vibDepth: 16,
        });
      }
      break;
    }
    case 'plant': {
      // 풀·꽃·버섯·새싹: 따뜻한 목관/마림바풍 유기적 울음
      const base = 440 * p;
      for (let i = 0; i < Math.max(2, syllables); i++) {
        const f1 = base * (0.85 + rand() * 0.35);
        const f2 = f1 * (0.85 + rand() * 0.45);
        voice(a, {
          t: i * 0.1 * durMul,
          d: (0.14 + rand() * 0.05) * durMul,
          f1, f2,
          w: 'triangle',
          v: 0.2,
          lp: 1900,
        });
      }
      breath(a, 0, 0.14 * durMul, 0.08, 2200, 1.8);
      break;
    }
    default: {
      // 다람쥐·토끼·귀여운 소동물: 경쾌한 찍찍/삐약 트릴
      const base = 680 * p;
      for (let i = 0; i < Math.max(2, syllables); i++) {
        const f1 = base * (0.88 + rand() * 0.3);
        const f2 = f1 * (1.2 + rand() * 0.35);
        voice(a, {
          t: i * 0.095 * durMul,
          d: 0.09 * durMul,
          f1, f2,
          w: 'triangle',
          v: 0.19,
          vibHz: 20,
          vibDepth: 18,
        });
      }
      break;
    }
  }
}
