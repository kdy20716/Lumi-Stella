// 배경음악 악보 2 — 마을별 테마 · 지역별 야생 배틀 · 특수 상대 배틀 · 조우 효과음(스팅)
//  표기는 tracks.ts 와 같음. like: n = n번째 파트의 악보를 그대로 따라 연주 (옥타브 · 음량만 다르게)
//  전부 이 게임을 위해 새로 쓴 곡 (기존 게임 음악의 멜로디를 옮기지 않음)
import type { Track } from './tracks';

const BATTLE_DRUMS = ['k.h.s.hkk.h.s.h.', 'k.hks.hkk.h.s.hs', 'k.h.s.hkk.h.s.h.', 'kkhks.hkk.ssssss'];
const BIG_DRUMS = ['c.hks.hkk.hks.hs', 'k.hks.hkk.hks.hs', 'k.hks.hkk.hks.hs', 'kkhks.hkksssssss'];

export const MORE_TRACKS: Track[] = [
  // ── 마을 테마 ─────────────────────────────────────────
  {
    id: 'town_maple', title: '단풍잎 편지 (단풍골)', bpm: 96, bars: 8,
    chords: 'Em:16 C:16 G:16 D:16 Em:16 C:16 Am:16 B7:16',
    parts: [
      { inst: 'flute', pan: -0.1, seq: 'B4:4 E5:4 G5:6 F#5:2 | E5:4 D5:2 C5:2 E5:8 | D5:4 G5:4 B5:4 A5:4 | A5:6 G5:2 F#5:8 | G5:4 B5:4 E6:6 D6:2 | C6:4 B5:2 A5:2 G5:8 | A5:4 C6:4 B5:2 A5:2 G5:4 | F#5:4 D#5:4 B4:8' },
      { inst: 'pluck', gen: 'arp8', vol: 0.5, pan: 0.35 },
      { inst: 'strings', gen: 'pad', vol: 0.5, pan: -0.25 },
      { inst: 'bass', gen: 'bass-half', vol: 0.85 },
    ],
    drums: ['k.....x.k.....x.', 'k.....x.k...k.x.'],
  },
  {
    id: 'town_forge', title: '망치 소리 울리는 거리 (쇳불 도시)', bpm: 108, bars: 8,
    chords: 'Dm:16 Dm:16 Bb:16 C:16 Dm:16 Gm:16 A:16 A7:16',
    parts: [
      { inst: 'brass', pan: -0.1, seq: 'D5:2 D5:2 F5:2 A5:2 G5:4 F5:4 | E5:2 F5:2 D5:4 A4:8 | Bb4:2 D5:2 F5:2 Bb5:2 A5:4 G5:4 | G5:2 A5:2 C6:4 E5:8 | F5:2 A5:2 D6:4 C6:2 A5:2 F5:4 | G5:2 Bb5:2 D6:4 Bb5:4 G5:4 | A5:4 C#6:4 E6:4 C#6:4 | D6:2 C#6:2 A5:2 G5:2 E5:4 C#5:4' },
      { inst: 'lead2', like: 0, oct: -1, vol: 0.45, pan: 0.25 },
      { inst: 'pulse', gen: 'offbeat', oct: -1, vol: 0.6, pan: -0.3 },
      { inst: 'bass', gen: 'bass-pump' },
    ],
    drums: ['k...x..xk...x...', 'k...x..xk.k.x.xx'],
  },
  {
    id: 'town_ember', title: '재가 내려앉은 오후 (잿빛 마을)', bpm: 80, bars: 8,
    chords: 'Am:16 F:16 Dm:16 E:16 Am:16 F:16 Dm:16 E7:16',
    parts: [
      { inst: 'flute', pan: -0.1, seq: 'E5:6 D5:2 C5:4 B4:4 | A4:4 C5:4 F5:8 | F5:4 E5:2 D5:2 A5:8 | G#5:6 F5:2 E5:8 | A5:6 G5:2 E5:4 C5:4 | F5:4 A5:4 C6:8 | D6:4 C6:2 A5:2 F5:4 D5:4 | G#5:4 B5:4 E5:8' },
      { inst: 'organ', gen: 'pad', vol: 0.6, pan: -0.2 },
      { inst: 'pluck', gen: 'arp8', vol: 0.4, pan: 0.35 },
      { inst: 'bass', gen: 'bass-half', vol: 0.8 },
    ],
    drums: ['k.......x.......', 'k.......x...k...'],
  },
  {
    id: 'town_summit', title: '구름 위의 종소리 (별마루 마을)', bpm: 88, bars: 8,
    chords: 'D:16 G:16 D:16 A:16 Bm:16 G:16 Em:16 A7:16',
    parts: [
      { inst: 'brass', pan: -0.1, seq: 'A4:4 D5:4 F#5:6 E5:2 | D5:4 B4:4 G5:8 | F#5:4 A5:4 D6:4 C#6:2 B5:2 | A5:12 -:4 | B5:4 A5:2 F#5:2 D5:4 F#5:4 | G5:4 B5:4 D6:8 | E6:4 D6:2 B5:2 G5:4 B5:4 | A5:8 C#6:4 E5:4' },
      { inst: 'flute', like: 0, oct: 1, vol: 0.3, pan: 0.35 },
      { inst: 'strings', gen: 'pad', vol: 0.7, pan: -0.25 },
      { inst: 'bell', gen: 'arp8', vol: 0.25, pan: 0.4 },
      { inst: 'bass', gen: 'bass-half' },
    ],
    drums: ['k.......s.......', 'k.......s...k.k.'],
  },
  {
    id: 'town_bloom', title: '꽃잎 구름 산책 (꽃구름 마을)', bpm: 120, bars: 8,
    chords: 'G:16 Em:16 C:16 D:16 G:16 Em:16 Am:8 D:8 G:16',
    parts: [
      { inst: 'lead', pan: -0.1, seq: 'D5:2 G5:2 B5:2 G5:2 D6:4 B5:4 | E5:2 G5:2 B5:4 A5:2 G5:2 E5:4 | C5:2 E5:2 G5:2 C6:2 B5:4 A5:4 | F#5:4 A5:4 D6:6 C6:2 | B5:2 D6:2 G6:4 F#6:2 E6:2 D6:4 | E6:4 B5:4 G5:4 B5:4 | C6:4 A5:4 D6:4 C6:2 A5:2 | G5:8 -:4 D5:4' },
      { inst: 'bell', gen: 'arp8', vol: 0.5, pan: 0.35 },
      { inst: 'pluck', gen: 'offbeat', oct: -1, vol: 0.5, pan: -0.3 },
      { inst: 'bass', gen: 'bass-pump' },
    ],
    drums: ['k...s.h.k.h.s.h.', 'k.h.s.h.k.k.s.hh'],
  },
  {
    id: 'town_moon', title: '달빛 우체통 (달맞이 마을)', bpm: 72, bars: 8,
    chords: 'Ebmaj7:16 Cm7:16 Abmaj7:16 Bb:16 Ebmaj7:16 Gm:16 Abmaj7:16 Bb:16',
    parts: [
      { inst: 'flute', pan: -0.1, seq: 'G5:4 Bb5:4 D6:8 | C6:4 Bb5:2 G5:2 Eb5:8 | C5:4 Eb5:4 G5:4 C6:4 | Bb5:12 -:4 | G5:4 Bb5:4 Eb6:6 D6:2 | D6:4 Bb5:4 G5:8 | Ab5:4 C6:4 Eb6:4 D6:2 C6:2 | Bb5:8 D5:4 F5:4' },
      { inst: 'bell', like: 0, vol: 0.4, pan: 0.3 },
      { inst: 'strings', gen: 'pad', vol: 0.6, pan: -0.2 },
      { inst: 'pluck', gen: 'arp8', vol: 0.35, pan: -0.35 },
      { inst: 'bass', gen: 'bass-half', vol: 0.7 },
    ],
    drums: ['k.......x.......'],
  },
  {
    id: 'town_shell', title: '조개껍질 카니발 (조개 마을)', bpm: 116, bars: 8,
    chords: 'C:16 F:8 G:8 C:16 Am:16 F:16 G:16 C:8 G:8 C:16',
    parts: [
      { inst: 'bell', vol: 1.1, pan: -0.1, seq: 'E5:3 G5:3 C6:2 G5:2 E5:2 C5:4 | D5:3 F5:3 A5:2 G5:4 F5:4 | E5:3 G5:3 C6:2 E6:4 D6:4 | C6:8 -:4 G5:4 | A5:3 C6:3 E6:2 D6:2 C6:2 A5:4 | F5:3 A5:3 C6:2 A5:4 F5:4 | G5:3 B5:3 D6:2 F6:4 E6:2 D6:2 | C6:8 E5:4 G5:4' },
      { inst: 'pluck', gen: 'offbeat', vol: 0.55, pan: 0.3 },
      { inst: 'flute', like: 0, oct: -1, vol: 0.35, pan: -0.3 },
      { inst: 'bass', gen: 'bass-pump' },
    ],
    drums: ['k..xk.x.k..xk.x.', 'k..xk.x.k..xkxxx'],
  },
  {
    id: 'town_crown', title: '왕관의 행진 (왕관 시티)', bpm: 112, bars: 8,
    chords: 'Bb:16 F:16 Gm:16 Eb:16 Bb:16 Eb:16 F:16 F7:16',
    parts: [
      { inst: 'brass', pan: -0.1, seq: 'F5:2 F5:1 F5:1 Bb5:4 D6:4 Bb5:4 | C6:4 A5:2 F5:2 C6:8 | D6:2 D6:1 D6:1 Bb5:4 G5:4 D6:4 | Eb6:6 D6:2 C6:4 Bb5:4 | F5:2 Bb5:2 D6:2 F6:2 F6:4 D6:4 | Eb6:4 G6:4 Eb6:4 Bb5:4 | C6:2 D6:2 Eb6:2 F6:2 D6:4 C6:4 | A5:4 C6:4 F6:4 Eb6:4' },
      { inst: 'lead2', like: 0, vol: 0.3, pan: 0.3 },
      { inst: 'strings', gen: 'pad', vol: 0.6, pan: -0.3 },
      { inst: 'bass', gen: 'bass-8', vol: 0.9 },
    ],
    drums: ['k...s.SSk...s.S.', 'k...s.SSk.k.sSss'],
  },
  {
    id: 'town_pinecone', title: '솔방울 굴러가는 길 (솔방울 마을)', bpm: 100, bars: 8,
    chords: 'F:16 Dm:16 Bb:16 C:16 F:16 Dm:16 Gm:16 C:16',
    parts: [
      { inst: 'flute', pan: -0.1, seq: 'C5:2 D5:2 F5:4 G5:2 A5:2 G5:4 | F5:4 D5:4 C5:8 | D5:2 F5:2 Bb5:4 A5:2 G5:2 F5:4 | G5:6 A5:2 C6:8 | A5:2 C6:2 D6:4 C6:2 A5:2 G5:4 | A5:4 F5:4 D5:8 | D5:2 F5:2 G5:4 Bb5:4 A5:2 G5:2 | F5:4 G5:4 C5:8' },
      { inst: 'pluck', gen: 'arp8', vol: 0.55, pan: 0.35 },
      { inst: 'strings', gen: 'pad', vol: 0.45, pan: -0.25 },
      { inst: 'bass', gen: 'bass-walk', vol: 0.85 },
    ],
    drums: ['k.....x...k...x.', 'k.....x...k.x.x.'],
  },
  {
    id: 'town_canyon', title: '바위 틈 휘파람 (바위골)', bpm: 132, bars: 8,
    chords: 'Em:16 Em:16 D:16 Em:16 C:16 D:16 Em:16 B7:16',
    parts: [
      { inst: 'lead2', pan: -0.1, seq: 'B4:2 E5:2 G5:2 B5:6 A5:2 G5:2 | F#5:4 E5:4 B4:8 | A4:2 D5:2 F#5:2 A5:6 G5:2 F#5:2 | E5:12 -:4 | G5:2 G5:2 E5:2 C5:2 E5:4 G5:4 | A5:2 A5:2 F#5:2 D5:2 F#5:4 A5:4 | B5:4 G5:2 E5:2 G5:4 B5:4 | A5:4 F#5:4 D#5:4 B4:4' },
      { inst: 'flute', like: 0, vol: 0.3, pan: 0.3 },
      { inst: 'pluck', gen: 'bass-gallop', oct: 2, vol: 0.45, pan: -0.3 },
      { inst: 'bass', gen: 'bass-half' },
    ],
    drums: ['k.x.k.x.k.x.k.x.', 'k.x.k.x.k.x.kxxx'],
  },
  {
    id: 'town_mist', title: '안개 너머 등불 (안개 마을)', bpm: 84, bars: 8,
    chords: 'Dm:16 G:16 Dm:16 Em:16 Bb:16 C:16 Dm:16 A7:16',
    parts: [
      { inst: 'flute', pan: -0.1, seq: 'D5:4 F5:4 A5:6 G5:2 | B5:4 A5:4 G5:8 | F5:4 E5:2 D5:2 A4:8 | B4:4 E5:4 G5:8 | F5:4 Bb5:4 D6:6 C6:2 | C6:4 G5:4 E5:8 | F5:2 E5:2 D5:4 A5:8 | C#6:8 A5:4 E5:4' },
      { inst: 'organ', gen: 'pad', vol: 0.55, pan: -0.2 },
      { inst: 'bell', gen: 'arp8', vol: 0.3, pan: 0.4 },
      { inst: 'sbass', gen: 'bass-half', vol: 0.7 },
    ],
    drums: ['k.......t.......', '........x.......'],
  },
  {
    id: 'town_sand', title: '모래 바람의 시장 (모래바람 마을)', bpm: 104, bars: 8,
    chords: 'Am:16 G:16 F:16 E:16 Am:16 Dm:16 F:16 E:16',
    parts: [
      { inst: 'flute', pan: -0.1, seq: 'E5:2 F5:2 G#5:4 A5:2 G#5:2 F5:4 | E5:2 D5:2 E5:4 G5:8 | F5:2 G#5:2 A5:2 C6:2 B5:4 A5:4 | G#5:8 F5:4 E5:4 | A5:2 B5:2 C6:4 B5:2 A5:2 G#5:4 | F5:2 A5:2 D6:4 C6:2 B5:2 A5:4 | C6:4 B5:2 A5:2 G#5:4 F5:4 | E5:12 -:4' },
      { inst: 'pluck', gen: 'arp8', oct: -1, vol: 0.5, pan: 0.35 },
      { inst: 'strings', gen: 'pad', vol: 0.5, pan: -0.25 },
      { inst: 'bass', gen: 'bass-half' },
    ],
    drums: ['k..t..k.t.t.k...', 'k..t..k.t.ttk.tt'],
  },

  // ── 조우 효과음 (스팅): 한 번 울리고 곧바로 배틀 곡으로 이어짐 ──
  {
    id: 'enc_wild', title: '조우! 야생 루미', bpm: 168, bars: 1, once: true, night: false,
    parts: [
      { inst: 'lead', seq: 'E6:1 D#6:1 D6:1 C#6:1 C6:1 B5:1 A#5:1 A5:1 A5+E6:8' },
      { inst: 'brass', oct: -1, vol: 0.9, seq: '-:8 A4+C5+E5:8' },
      { inst: 'sbass', seq: '-:8 A2:8' },
    ],
    drums: ['ssssssssc.......'],
  },
  {
    id: 'enc_trainer', title: '눈이 마주쳤다! (트레이너)', bpm: 172, bars: 1, once: true, night: false,
    parts: [
      { inst: 'lead', seq: 'A5:1 D6:1 A5:1 D6:1 A5:1 D6:1 A5:1 D6:1 D6+A6:8' },
      { inst: 'brass', oct: -1, vol: 0.9, seq: '-:8 D5+F5+A5:8' },
      { inst: 'sbass', seq: '-:8 D2:8' },
    ],
    drums: ['k.k.k.k.c.......'],
  },
  {
    id: 'enc_rival', title: '또 너야?! (소꿉친구)', bpm: 172, bars: 1, once: true, night: false,
    parts: [
      { inst: 'lead', seq: 'E5:2 A5:2 C#6:2 E6:2 A6:8' },
      { inst: 'brass', oct: -1, vol: 0.9, seq: '-:8 A4+C#5+E5:8' },
      { inst: 'sbass', seq: 'A2:4 A2:4 A2:8' },
    ],
    drums: ['k.s.k.s.c.......'],
  },
  {
    id: 'enc_boss', title: '승부의 막이 오른다 (관장 · 사천왕 · 챔피언)', bpm: 160, bars: 2, once: true, night: false,
    parts: [
      { inst: 'lead', seq: 'B4:1 E5:1 G5:1 B5:1 E6:4 -:2 D6:1 E6:1 F#6:4 | G6:4 F#6:4 D#6:8' },
      { inst: 'brass', oct: -1, vol: 0.9, seq: 'E4+B4:8 E4+B4:8 | C5+E5:8 B4+D#5:8' },
      { inst: 'strings', oct: -1, vol: 0.8, seq: 'E5:16 | B4:16' },
      { inst: 'sbass', seq: 'E2:4 E2:4 E2:4 E2:4 | C2:8 B1:8' },
    ],
    drums: ['c.......t.t.T.T.', 'k.k.k.k.ssssssss'],
  },
  {
    id: 'enc_villain', title: '불길한 그림자 (성간단)', bpm: 150, bars: 2, once: true, night: false,
    parts: [
      { inst: 'organ', vol: 1.1, seq: 'C5:4 Eb5:4 F#5:8 | G5:8 B4:8' },
      { inst: 'brass', oct: -1, vol: 0.9, seq: 'C4+G4:8 C4+Gb4:8 | Ab3+Eb4:8 G3+B3+D4:8' },
      { inst: 'sbass', seq: 'C2:8 C2:8 | Ab1:8 G1:8' },
    ],
    drums: ['T...T...T...T.T.', 'k.k.k.k.ssssssss'],
  },
  {
    id: 'enc_legend', title: '하늘이 울린다 (전설의 루미)', bpm: 132, bars: 2, once: true, night: false,
    parts: [
      { inst: 'brass', vol: 1.1, seq: 'C4+G4+C5:16 | Ab4+C5+Eb5:8 G4+B4+D5:8' },
      { inst: 'bell', seq: 'G6:2 C6:2 G5:2 C5:2 -:8 | Eb6:2 C6:2 Ab5:2 Eb5:2 D6:2 B5:2 G5:4' },
      { inst: 'strings', vol: 0.9, seq: 'C5:16 | Ab4:8 G4:8' },
      { inst: 'sbass', seq: 'C2:16 | Ab1:8 G1:8' },
    ],
    drums: ['c...............', 'T...T...t.t.tttt'],
  },

  // ── 야생 배틀: 지역별 ─────────────────────────────────
  {
    id: 'battle_wild_forest', title: '배틀! 숲의 야생 루미', bpm: 164, bars: 8,
    chords: 'Em:16 C:16 D:16 Em:16 Em:16 C:16 Am:16 B:16',
    parts: [
      { inst: 'lead', pan: -0.1, seq: 'E5:2 G5:2 B5:2 E6:2 D6:2 B5:2 G5:4 | C6:4 B5:2 G5:2 E5:4 G5:4 | A5:2 F#5:2 D5:2 F#5:2 A5:4 D6:4 | B5:8 -:2 E5:2 F#5:2 G5:2 | B5:2 B5:2 A5:2 B5:2 E6:4 D6:4 | C6:2 E6:2 G6:4 F#6:2 E6:2 C6:4 | A5:2 C6:2 E6:2 A6:2 G6:4 E6:4 | F#6:4 D#6:4 B5:4 F#5:4' },
      { inst: 'flute', like: 0, oct: -1, vol: 0.45, pan: 0.25 },
      { inst: 'pluck', gen: 'arp16', vol: 0.5, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.1 },
    ],
    drums: ['k.h.s.h.k.k.s.hs', 'k.hks.h.k.k.s.h.', 'k.h.s.h.k.k.s.hs', 'k.hkt.t.T.T.ssss'],
    night: false,
  },
  {
    id: 'battle_wild_cave', title: '배틀! 동굴의 야생 루미', bpm: 160, bars: 8,
    chords: 'Cm:16 Cm:16 Ab:16 G:16 Cm:16 Fm:16 Ab:16 G7:16',
    parts: [
      { inst: 'lead2', pan: -0.1, seq: 'C5:2 C5:1 C5:1 Eb5:2 G5:2 C6:4 B5:4 | G5:2 Eb5:2 C5:2 D5:2 Eb5:4 D5:4 | Ab5:2 C6:2 Eb6:2 C6:2 Ab5:4 G5:4 | B5:8 D6:4 B5:4 | C6:2 Eb6:2 G6:4 F6:2 Eb6:2 D6:4 | F6:4 C6:2 Ab5:2 F5:4 Ab5:4 | Eb6:4 C6:2 Ab5:2 Eb5:4 Ab5:4 | G5:4 B5:4 D6:4 F6:4' },
      { inst: 'organ', like: 0, oct: -1, vol: 0.6, pan: 0.25 },
      { inst: 'pulse', gen: 'arp16', vol: 0.45, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-8', vol: 1.2 },
    ],
    drums: ['k.h.T.h.k.k.T.h.', 'k.hkT.h.k.k.T.hT', 'k.h.T.h.k.k.T.h.', 'k.hkT.T.k.TTTTTT'],
    night: false,
  },
  {
    id: 'battle_wild_water', title: '배틀! 물가의 야생 루미', bpm: 168, bars: 8,
    chords: 'Dm:16 Bb:16 C:16 F:16 Dm:16 Bb:16 Gm:16 A:16',
    parts: [
      { inst: 'lead', oct: -1, pan: -0.1, seq: 'A5:2 D6:2 F6:2 E6:2 D6:2 A5:2 F5:4 | Bb5:2 D6:2 F6:4 E6:2 D6:2 Bb5:4 | C6:2 E6:2 G6:4 F6:2 E6:2 C6:4 | F6:4 C6:4 A5:4 F5:4 | D6:1 D6:1 A5:2 D6:2 F6:2 A6:4 G6:4 | F6:2 D6:2 Bb5:4 D6:2 F6:2 Bb6:4 | A6:2 G6:2 D6:4 Bb5:4 G5:4 | C#6:4 E6:4 A6:4 E6:4' },
      { inst: 'bell', gen: 'arp16', vol: 0.4, pan: 0.45 },
      { inst: 'strings', gen: 'pad', vol: 0.6, pan: -0.3 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.1 },
    ],
    drums: BATTLE_DRUMS,
    night: false,
  },
  {
    id: 'battle_wild_snow', title: '배틀! 설원의 야생 루미', bpm: 164, bars: 8,
    chords: 'Bm:16 G:16 A:16 F#:16 Bm:16 G:16 Em:16 F#:16',
    parts: [
      { inst: 'lead', oct: -1, pan: -0.1, seq: 'F#5:2 B5:2 D6:2 F#6:2 E6:4 D6:4 | D6:2 B5:2 G5:2 B5:2 D6:4 G6:4 | E6:2 C#6:2 A5:2 C#6:2 E6:4 A6:4 | F#6:8 A#5:4 C#6:4 | B5:2 D6:2 F#6:2 B6:2 A6:4 F#6:4 | G6:4 D6:2 B5:2 G5:4 B5:4 | E6:2 G6:2 B6:4 A6:2 G6:2 E6:4 | F#6:4 C#6:4 A#5:4 F#5:4' },
      { inst: 'bell', like: 0, vol: 0.4, pan: 0.4 },
      { inst: 'pulse', gen: 'arp16', vol: 0.4, pan: -0.4 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.1 },
    ],
    drums: ['k.h.s.h.k.k.s.hs', 'k.hks.h.k.k.s.h.'],
    night: false,
  },
  {
    id: 'battle_wild_volcano', title: '배틀! 화산의 야생 루미', bpm: 172, bars: 8,
    chords: 'Em:16 F:16 Em:16 F:16 Am:16 F:16 G:16 B:16',
    parts: [
      { inst: 'brass', pan: -0.1, seq: 'E5:2 E5:1 E5:1 F5:2 E5:2 B5:4 A5:4 | F5:2 A5:2 C6:4 B5:2 A5:2 F5:4 | E5:2 G5:2 B5:2 E6:2 D6:4 B5:4 | C6:4 A5:4 F5:4 A5:4 | A5:2 C6:2 E6:4 D6:2 C6:2 A5:4 | F5:2 A5:2 C6:2 F6:2 E6:4 C6:4 | D6:4 B5:2 G5:2 D6:4 G6:4 | F#6:4 D#6:4 B5:4 F#5:4' },
      { inst: 'lead', like: 0, vol: 0.5, pan: -0.2 },
      { inst: 'strings', gen: 'pad', vol: 0.6, pan: 0.3 },
      { inst: 'sbass', gen: 'bass-8', vol: 1.25 },
    ],
    drums: ['k.hks.hkk.hks.hk', 'kkhks.hkk.hks.hk', 'k.hks.hkk.hks.hk', 'kkhks.hkkkssssss'],
    night: false,
  },
  {
    id: 'battle_wild_desert', title: '배틀! 사막의 야생 루미', bpm: 166, bars: 8,
    chords: 'Am:16 Am:16 G:16 F:16 Dm:16 Am:16 F:16 E:16',
    parts: [
      { inst: 'lead2', oct: -1, pan: -0.1, seq: 'E5:2 F5:2 G#5:2 A5:2 B5:2 C6:2 B5:4 | A5:2 G#5:2 F5:2 E5:2 A5:8 | G5:2 B5:2 D6:4 C6:2 B5:2 G5:4 | A5:2 C6:2 F6:4 E6:4 C6:4 | D6:2 F6:2 A6:4 G#6:2 F6:2 D6:4 | E6:2 C6:2 A5:4 C6:2 E6:2 A6:4 | F6:4 E6:2 D6:2 C6:4 A5:4 | G#5:4 B5:4 E6:4 G#6:4' },
      { inst: 'flute', like: 0, vol: 0.3, pan: 0.3 },
      { inst: 'pluck', gen: 'arp16', oct: -1, vol: 0.45, pan: -0.4 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.1 },
    ],
    drums: ['k.ht..hkk.ht.thh', 'k.htk.hkk.ht.ttt'],
    night: false,
  },
  {
    id: 'battle_wild_cosmic', title: '배틀! 뒤틀린 공간의 루미', bpm: 170, bars: 8,
    chords: 'C:16 D:16 E:16 D:16 Caug:16 Bb:16 Ab:16 G:16',
    parts: [
      { inst: 'lead', oct: -1, pan: -0.1, seq: 'C6:2 E6:2 G6:2 E6:2 D6:4 C6:4 | D6:2 F#6:2 A6:2 F#6:2 E6:4 D6:4 | E6:2 G#6:2 B6:2 G#6:2 F#6:4 E6:4 | D6:8 A5:4 F#5:4 | C6:2 E6:2 G#6:4 F#6:2 E6:2 C6:4 | D6:2 F6:2 Bb6:4 A6:2 F6:2 D6:4 | C6:2 Eb6:2 Ab6:4 G6:2 Eb6:2 C6:4 | B5:4 D6:4 G6:4 B6:4' },
      { inst: 'bell', like: 0, oct: -1, vol: 0.4, pan: 0.3 },
      { inst: 'organ', gen: 'pad', vol: 0.5, pan: -0.3 },
      { inst: 'pulse', gen: 'arp16', vol: 0.45, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-8', vol: 1.15 },
    ],
    drums: ['k.h.s.hkk.hks.h.', 'k.hks.hkk.h.s.hs'],
    night: false,
  },

  // ── 특수 상대 배틀 ─────────────────────────────────────
  {
    id: 'battle_legend', title: '배틀! 전설의 루미', bpm: 172, bars: 8,
    chords: 'Fm:16 Db:16 Eb:16 C:16 Fm:16 Bbm:16 Db:16 C7:16',
    parts: [
      { inst: 'organ', oct: -1, vol: 1.1, pan: -0.1, seq: 'F5:4 Ab5:2 C6:2 F6:4 E6:4 | Db6:4 C6:2 Ab5:2 F5:4 Ab5:4 | Eb5:2 G5:2 Bb5:2 Eb6:2 Db6:4 Bb5:4 | C6:8 E6:4 G6:4 | F6:2 Eb6:2 C6:2 Ab5:2 F5:4 C6:4 | Bb5:2 Db6:2 F6:4 Eb6:2 Db6:2 Bb5:4 | Ab5:2 Db6:2 F6:4 Ab6:4 F6:4 | E6:4 G6:4 Bb6:4 E6:4' },
      { inst: 'brass', like: 0, oct: -1, vol: 0.7, pan: 0.25 },
      { inst: 'strings', gen: 'pad', vol: 0.85, pan: -0.3 },
      { inst: 'bell', gen: 'arp16', vol: 0.35, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.3 },
    ],
    drums: ['c.hks.hkk.hks.hs', 'k.hks.hkk.hks.hs', 'k.kks.hkk.kks.hs', 'kkhks.hkksssssss'],
    night: false,
  },
  {
    id: 'battle_master', title: '배틀! 루미 마스터 하람', bpm: 188, bars: 8,
    chords: 'Am:16 F:16 C:16 G:16 Am:16 F:16 Dm:16 E7:16',
    parts: [
      { inst: 'lead', oct: -1, pan: -0.1, seq: 'E5:2 A5:2 C6:2 E6:2 A6:4 G6:4 | F6:4 E6:2 C6:2 A5:4 C6:4 | G5:2 C6:2 E6:2 G6:2 F6:2 E6:2 C6:4 | D6:8 B5:4 G5:4 | A5:2 C6:2 E6:4 A6:2 B6:2 C7:4 | A6:4 F6:4 C6:4 F6:4 | D6:2 F6:2 A6:4 G6:2 F6:2 D6:4 | E6:4 G#6:4 B6:4 G#6:4' },
      { inst: 'brass', like: 0, oct: -2, vol: 0.85, pan: 0.2 },
      { inst: 'strings', gen: 'pad', vol: 0.8, pan: -0.3 },
      { inst: 'pulse', gen: 'arp16', vol: 0.5, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.25 },
    ],
    drums: BIG_DRUMS,
    night: false,
  },
  {
    id: 'battle_elite', title: '배틀! 사천왕', bpm: 180, bars: 8,
    chords: 'Bm:16 G:16 A:16 F#:16 Bm:16 Em:16 G:16 F#7:16',
    parts: [
      { inst: 'lead', oct: -1, pan: -0.1, seq: 'B5:4 D6:2 F#6:2 B6:4 A6:4 | G6:2 F#6:2 D6:2 B5:2 G5:4 B5:4 | A5:2 C#6:2 E6:4 D6:2 C#6:2 A5:4 | F#6:8 C#6:4 A#5:4 | B5:2 D6:2 F#6:2 B6:2 A6:2 F#6:2 D6:4 | E6:2 G6:2 B6:4 A6:2 G6:2 E6:4 | D6:2 G6:2 B6:4 D7:4 B6:4 | A#6:4 F#6:4 C#6:4 A#5:4' },
      { inst: 'brass', like: 0, oct: -2, vol: 0.75, pan: 0.2 },
      { inst: 'strings', gen: 'pad', vol: 0.75, pan: -0.3 },
      { inst: 'bell', gen: 'arp16', vol: 0.35, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.2 },
    ],
    drums: ['c.hks.hkk.hks.hs', 'k.hks.hkk.hks.hs', 'k.hks.hkk.hks.hs', 'kkhks.hkkTTTTsss'],
    night: false,
  },
  {
    id: 'battle_admin', title: '배틀! 성간단 간부', bpm: 178, bars: 8,
    chords: 'Gm:16 Gm:16 Eb:16 D:16 Gm:16 Cm:16 Eb:16 D7:16',
    parts: [
      { inst: 'lead2', oct: -1, pan: -0.1, seq: 'G5:2 G5:1 G5:1 Bb5:2 D6:2 C#6:2 D6:2 G5:4 | F5:2 G5:2 Bb5:2 A5:2 G5:8 | Eb6:2 D6:2 Bb5:2 G5:2 Eb5:4 G5:4 | F#5:4 A5:4 D6:4 C6:4 | Bb5:2 D6:2 G6:4 F6:2 D6:2 Bb5:4 | C6:2 Eb6:2 G6:4 F6:2 Eb6:2 C6:4 | Bb5:2 Eb6:2 G6:4 Bb6:4 G6:4 | A6:4 F#6:4 D6:4 A5:4' },
      { inst: 'organ', like: 0, oct: -1, vol: 0.5, pan: 0.25 },
      { inst: 'brass', gen: 'stab', oct: -1, vol: 0.6, pan: -0.3 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.2 },
    ],
    drums: ['k.hks.hkk.hks.h.', 'kkhks.hkk.hks.hs'],
    night: false,
  },
  {
    id: 'battle_gymtrainer', title: '배틀! 도장 관원', bpm: 170, bars: 8,
    chords: 'Em:16 D:16 C:16 B:16 Em:16 D:16 C:16 B7:16',
    parts: [
      { inst: 'lead', oct: -1, pan: -0.1, seq: 'E5:2 G5:2 B5:2 G5:2 E6:4 D6:4 | D6:2 A5:2 F#5:2 A5:2 D6:4 C6:4 | C6:2 G5:2 E5:2 G5:2 C6:4 E6:4 | D#6:8 B5:4 F#5:4 | G5:2 B5:2 E6:2 G6:2 F#6:4 E6:4 | F#6:2 D6:2 A5:2 D6:2 F#6:4 A6:4 | G6:2 E6:2 C6:2 E6:2 G6:4 E6:4 | F#6:4 D#6:4 B5:4 A5:4' },
      { inst: 'brass', gen: 'stab', oct: -1, vol: 0.55, pan: 0.3 },
      { inst: 'pulse', gen: 'arp16', vol: 0.45, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.1 },
    ],
    drums: BATTLE_DRUMS,
    night: false,
  },
  {
    id: 'battle_guardian', title: '배틀! 전설의 수호자', bpm: 168, bars: 8,
    chords: 'Dm:16 C:16 Bb:16 C:16 Dm:16 G:16 Bb:16 A:16',
    parts: [
      { inst: 'brass', pan: -0.1, seq: 'D5:4 A5:4 G5:2 F5:2 E5:4 | C5:2 E5:2 G5:4 A5:4 C6:4 | Bb5:4 A5:2 G5:2 F5:4 D5:4 | E5:8 G5:4 C6:4 | D6:4 C6:2 A5:2 F5:4 A5:4 | B5:4 D6:4 G6:4 F6:2 E6:2 | F6:4 D6:2 Bb5:2 F5:4 Bb5:4 | A5:4 C#6:4 E6:4 A6:4' },
      { inst: 'flute', like: 0, vol: 0.4, pan: 0.3 },
      { inst: 'strings', gen: 'pad', vol: 0.75, pan: -0.3 },
      { inst: 'pluck', gen: 'arp16', vol: 0.45, pan: 0.45 },
      { inst: 'sbass', gen: 'bass-gallop', vol: 1.15 },
    ],
    drums: ['c.h.s.hkk.h.s.hk', 'k.hks.hkk.h.s.hs'],
    night: false,
  },
  {
    id: 'battle_riddle', title: '배틀! 수수께끼 마을 주민', bpm: 160, bars: 8,
    chords: 'F:16 D7:16 Gm:16 C7:16 F:16 D7:16 Gm:8 C7:8 F:16',
    parts: [
      { inst: 'lead2', pan: -0.1, seq: 'C5:2 F5:2 A5:2 C6:2 A5:2 F5:2 C6:4 | F#5:2 A5:2 D6:2 C6:2 A5:4 F#5:4 | G5:2 Bb5:2 D6:2 F6:2 E6:2 D6:2 Bb5:4 | C6:4 E5:4 G5:4 Bb5:4 | A5:2 C6:2 F6:4 E6:2 F6:2 A5:4 | A5:2 C6:2 F#6:4 E6:2 D6:2 C6:4 | Bb5:2 D6:2 G6:4 E6:2 C6:2 Bb5:4 | A5:4 C6:4 F6:4 -:4' },
      { inst: 'bell', gen: 'offbeat', vol: 0.5, pan: 0.35 },
      { inst: 'bass', gen: 'bass-walk' },
    ],
    drums: ['k.h.s.h.k.hks.h.', 'k.h.s.hkk.h.s.ss'],
    night: false,
  },
  {
    id: 'battle_casino', title: '배틀! 카지노의 승부사', bpm: 176, bars: 8,
    chords: 'Cm7:16 F7:16 Cm7:16 G7:16 Ab:16 G7:16 Cm7:16 G7:16',
    parts: [
      { inst: 'brass', oct: -1, pan: -0.1, seq: 'G5:2 Bb5:2 C6:2 Eb6:2 D6:2 C6:2 Bb5:4 | A5:2 C6:2 Eb6:4 D6:2 C6:2 A5:4 | G5:2 C6:2 Eb6:2 G6:2 F6:4 Eb6:4 | D6:4 B5:4 G5:4 F5:4 | Ab5:2 C6:2 Eb6:4 Ab6:4 G6:4 | F6:2 D6:2 B5:4 D6:2 F6:2 G6:4 | Eb6:2 D6:2 C6:2 Bb5:2 G5:4 C6:4 | D6:4 F6:4 B5:4 G5:4' },
      { inst: 'lead2', like: 0, oct: -1, vol: 0.4, pan: 0.3 },
      { inst: 'organ', gen: 'pad', vol: 0.5, pan: -0.3 },
      { inst: 'bass', gen: 'bass-walk', vol: 1.1 },
    ],
    drums: ['k.h.s.hkk.hks.h.', 'k.hks.hkk.h.s.hs'],
    night: false,
  },
];
