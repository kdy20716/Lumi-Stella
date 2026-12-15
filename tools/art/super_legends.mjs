// 초전설 · 환상 루미 9종 고퀄리티 일체형 도트 일러스트 (정면 3/4 + 전용 뒷모습 3/4) — v5 최종 완성판
//   - 수작업 픽셀 눈(pxEye) 전면 적용, 제네시스(onnuri) 위엄 있는 창조신 사슴형 전면 리디자인
//   - 스텔라(stella) 해부학적 사족 보행 다리 위치 교정 + 전 9종 어두운/밝은 배경 모두 선명한 형태 대비 확보
import { Img } from './lib/img.mjs';
import {
  PxCanvas, dEll, dCap, dChain, dPoly, dUnion, dSmoothUnion, dSub, dToHeight,
  sdfEll, sdfPoly, sdfCap, sdfChain, cubicPts,
  downsample96to32, flipH, upscaleNearest, addPixelLegendSparkles,
} from './lib/pxsculpt.mjs';

const D = 96;
const wave = (f) => Math.sin((f * Math.PI) / 2);
const pulse = (f) => 0.5 + 0.5 * Math.cos((f * Math.PI) / 2);

// ═══════════════════════════════════════════════════════════════
// 1. 반석 (banseok) — 대지신 산악 거북 거신 (땅 · 초전설)
// ═══════════════════════════════════════════════════════════════
const B_STONE  = ['#1c1416', '#3a2c2a', '#624c40', '#90725c', '#c2a68c'];
const B_SHELL  = ['#181014', '#342322', '#563c33', '#805d4a', '#b2886c'];
const B_PEAK   = ['#1a1620', '#38303b', '#5d5056', '#8b7b7a', '#c0b4ac'];
const B_SNOW   = ['#5c7492', '#94b2d0', '#d0e4f6', '#eef7ff', '#ffffff'];
const B_MOSS   = ['#0c2816', '#1a522a', '#34823e', '#62b854', '#aaf07a'];
const B_AMBER  = ['#682406', '#ba500c', '#f6901a', '#ffd246', '#fffac0'];
const B_SKIN   = ['#1d1616', '#3f332e', '#685648', '#94806a', '#c0ac92'];

function drawBanseokPeak(c, cx, baseY, halfW, height, seed, snowRatio = 0.34) {
  const pts = [
    [cx - halfW, baseY],
    [cx - halfW * 0.80, baseY - height * 0.42],
    [cx - halfW * 0.56, baseY - height * 0.55],
    [cx - halfW * 0.28, baseY - height * 0.84],
    [cx + halfW * 0.02, baseY - height],
    [cx + halfW * 0.30, baseY - height * 0.78],
    [cx + halfW * 0.64, baseY - height * 0.48],
    [cx + halfW * 0.88, baseY - height * 0.25],
    [cx + halfW, baseY],
  ];
  c.sculpt(sdfPoly(pts, Math.max(4.5, halfW * 0.58)), B_PEAK, {
    mat: 'rock', seed, ridge: 0.6, backRim: '#ffd448', outline: true,
    band: (x, y) => {
      const topY = baseY - height;
      const snowLine = topY + height * snowRatio + Math.sin(x * 0.46 + seed) * 2.2;
      if (y < snowLine) return x < cx + 1 ? '#eef7ff' : '#94b2d0';
      if (Math.abs(x - cx - (y - topY) * 0.08) < 1.1 && y > snowLine + 2) return '#38303b';
      return null;
    },
  });
}

function drawBanseokFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 0.8, p = pulse(f);

  // 원경 다리 + 가시 바위 꼬리
  const farLegs = dSmoothUnion(4.0,
    dCap(70, 64 + bob, 78, 86, 8.2, 7.0),
    dCap(34, 65 + bob, 30, 85, 7.6, 6.2),
    dPoly([[75, 62 + bob], [93, 53 + bob], [89, 67 + bob], [74, 72 + bob]]),
  );
  c.sculpt(dToHeight(farLegs, 8), B_STONE, { mat: 'rock', seed: 11, bias: -0.24 });
  c.crystal(84, 60 + bob, 92, 48 + bob, 2.2, B_AMBER, '#ffe480');

  // 3봉우리 설산 성채 + 발광 호박 수정
  drawBanseokPeak(c, 72, 54 + bob, 15, 34, 31, 0.34);
  drawBanseokPeak(c, 42, 53 + bob, 14, 30, 32, 0.32);
  drawBanseokPeak(c, 58, 52 + bob, 21, 46, 33, 0.31);
  c.crystal(46, 48 + bob, 40, 22 + bob - p * 0.8, 3.6, B_AMBER, '#fff6b0');
  c.crystal(68, 49 + bob, 75, 25 + bob - p * 0.8, 3.7, B_AMBER, '#fff6b0');
  c.crystal(58, 46 + bob, 59, 25 + bob - p * 0.8, 3.0, B_AMBER, '#fff8c8');

  // 일체형 거신 하체·다리·목·머리
  const titanBody = dSmoothUnion(5.5,
    dEll(54, 64 + bob, 26, 13.5, -0.02),
    dCap(40, 60 + bob, 37, 86, 10.0, 8.4),
    dCap(67, 61 + bob, 70, 86, 9.8, 8.2),
    dCap(35, 59 + bob, 20, 48 + bob, 9.0, 6.8),
    dPoly([[6, 44 + bob], [16, 35 + bob], [31, 38 + bob], [33, 52 + bob], [18, 56 + bob], [7, 51 + bob]]),
  );
  c.sculpt(dToHeight(titanBody, 11), B_STONE, {
    mat: 'rock', seed: 61, backRim: '#ffaa30',
    band: (x, y) => {
      const d1 = Math.abs(x - 39) + Math.abs(y - (73 + bob));
      const d2 = Math.abs(x - 68) + Math.abs(y - (73 + bob));
      if (d1 < 3.4 || d2 < 3.4) return (d1 < 1.6 || d2 < 1.6) ? '#fff8c8' : '#ffbe38';
      return null;
    },
  });
  for (const rx of [37, 70]) {
    for (const dx of [-5.5, -1, 3.8]) {
      c.sculpt(sdfPoly([[rx + dx - 2.0, 88], [rx + dx + 2.0, 88], [rx + dx - 0.5, 82]], 1.5), B_SNOW, { mat: 'crystal' });
    }
  }

  // 거대 육각 암석 등갑 + 에메랄드 이끼
  const shellSdf = dSmoothUnion(4.0,
    dEll(56, 56 + bob, 29, 13.5, -0.04),
    dPoly([[26, 57 + bob], [37, 44 + bob], [59, 41 + bob], [80, 47 + bob], [85, 61 + bob], [75, 69 + bob], [33, 69 + bob]]),
  );
  c.sculpt(dToHeight(shellSdf, 10), B_SHELL, {
    mat: 'rock', seed: 44, backRim: '#ffbe38', outline: true,
    band: (x, y) => {
      const archY = 58 + bob - Math.sin(((x - 26) / 58) * Math.PI) * 3.8 + Math.sin(x * 0.24) * 1.4;
      if (Math.abs(y - archY) < 1.35 && x > 29 && x < 81) return p > 0.5 ? '#fff4a8' : '#ffc238';
      if (Math.abs((x - 56) - (y - (48 + bob)) * 0.55) < 0.9 && y > 48 + bob && y < 58 + bob) return '#ffc238';
      return null;
    },
  });
  c.sculpt(dToHeight(dSmoothUnion(3.0,
    dEll(41, 51 + bob, 9.2, 4.4, -0.18),
    dEll(56, 51 + bob, 10.6, 4.8, 0.05),
    dEll(72, 52 + bob, 9.0, 4.0, 0.22),
    dEll(49, 62 + bob, 7.2, 3.4),
    dEll(66, 61 + bob, 7.6, 3.5),
  ), 5), B_MOSS, { mat: 'foliage', seed: 55 });

  // 투구 이마 갑주 + 호박 뿔 + 선명한 용거북 눈(pxEye)
  c.sculpt(sdfPoly([[10, 41 + bob], [19, 34 + bob], [31, 38 + bob], [26, 44 + bob]], 3.0), B_PEAK, { mat: 'rock', seed: 77, outline: true });
  c.crystal(19, 38 + bob, 15, 20 + bob - p * 0.6, 4.2, B_AMBER, '#fff6b8');
  c.crystal(25, 39 + bob, 31, 28 + bob, 2.6, B_AMBER, '#ffe480');
  c.pxEye(17, 45 + bob, '#ffc420', { style: 'fierce', glowHex: '#fffac0' });

  c.finishOutline('#120a0a', 0.84);
  c.backHalo(54, 48, 43, '#ffe066', '#a85210', f, 8);
  return addPixelLegendSparkles(c.img, f, ['#ffd450', '#ffe998', '#80e870'], 101);
}

function drawBanseokBack(f) {
  // 자연스러운 3/4 사선형 뒷태: 왼쪽 아래 엉덩이·뒷다리(전경) → 대각선 오른쪽 위 앞어깨·머리 뒤통수(적 방향)
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 0.8, p = pulse(f);

  // 원경(오른쪽 앞): 앞오른다리 + 정면(오른쪽 위 적 방향)을 향한 목과 뒤통수·호박 뿔 (90도 꺾임 없이 사선 축 그대로 전진!)
  const farFront = dSmoothUnion(4.0,
    dCap(64, 57 + bob, 69, 80, 7.2, 6.0),           // 원경 앞오른다리 (원근상 위쪽 y=80에 착지)
    dCap(59, 48 + bob, 68, 39 + bob, 7.6, 5.8),     // 등 사선 축을 따라 자연스럽게 앞으로 뻗은 목
    dEll(71, 38 + bob, 7.8, 6.2, -0.25),            // 앞을 바라보는 머리 뒤통수·정수리
  );
  c.sculpt(dToHeight(farFront, 8), B_SKIN, { mat: 'rock', seed: 80, bias: -0.14 });
  // 머리 뒤편 솟은 호박 뿔관 (적 방향으로 전진)
  c.crystal(70, 35 + bob, 75, 20 + bob - p * 0.6, 3.4, B_AMBER, '#fff6b8');
  c.crystal(66, 37 + bob, 66, 27 + bob, 2.2, B_AMBER, '#ffe480');

  // 사선으로 배치된 3봉우리 설산 성채 (오른쪽 앞봉우리 → 중앙 주봉 → 왼쪽 뒷봉우리)
  drawBanseokPeak(c, 60, 49 + bob, 13, 30, 84, 0.34);
  drawBanseokPeak(c, 47, 51 + bob, 19, 44, 86, 0.32);
  drawBanseokPeak(c, 33, 55 + bob, 14, 30, 85, 0.32);
  c.crystal(37, 50 + bob, 31, 25 + bob - p * 0.8, 3.6, B_AMBER, '#fff6b0');
  c.crystal(57, 47 + bob, 63, 24 + bob - p * 0.8, 3.4, B_AMBER, '#fff6b0');
  c.crystal(47, 47 + bob, 47, 26 + bob - p * 0.8, 3.0, B_AMBER, '#fff8c8');

  // 전경 일체형 거신 엉덩이·양 뒷다리·바위 꼬리 (왼쪽 아래가 가장 가깝고 웅장!)
  const backBody = dSmoothUnion(5.5,
    dEll(44, 64 + bob, 22, 13.5, -0.22),            // 사선으로 뻗은 묵직한 하체
    dCap(32, 62 + bob, 28, 88, 10.4, 8.8),          // 가장 가까운 왼뒷다리
    dCap(53, 62 + bob, 56, 87, 9.8, 8.2),           // 오른뒷다리
    dChain([[34, 67 + bob], [20, 74 + bob], [9, 69 + bob]], 6.4, 2.5), // 엉덩이 중앙에서 뻗은 가시 돌꼬리
  );
  c.sculpt(dToHeight(backBody, 11), B_STONE, {
    mat: 'rock', seed: 89, backRim: '#ffaa30',
    band: (x, y) => {
      const d1 = Math.abs(x - 30) + Math.abs(y - (74 + bob));
      const d2 = Math.abs(x - 54) + Math.abs(y - (74 + bob));
      if (d1 < 3.4 || d2 < 3.4) return (d1 < 1.6 || d2 < 1.6) ? '#fff8c8' : '#ffbe38';
      return null;
    },
  });
  c.crystal(14, 71 + bob, 7, 62 + bob, 2.5, B_AMBER, '#ffe480');

  // 사선 3/4 등껍질 뒷면 (왼쪽 아래가 넓고 오른쪽 위로 자연스럽게 수렴)
  const shellB = dSmoothUnion(4.0,
    dEll(47, 55 + bob, 26, 14.0, -0.22),
    dPoly([[19, 60 + bob], [27, 46 + bob], [52, 41 + bob], [70, 45 + bob], [71, 57 + bob], [59, 68 + bob], [27, 71 + bob]]),
  );
  c.sculpt(dToHeight(shellB, 10), B_SHELL, {
    mat: 'rock', seed: 87, backRim: '#ffbe38', outline: true,
    band: (x, y) => {
      const archY = 61 + bob - (x - 22) * 0.16 + Math.sin(x * 0.24) * 1.4;
      if (Math.abs(y - archY) < 1.35 && x > 22 && x < 68) return p > 0.5 ? '#fff4a8' : '#ffc238';
      return null;
    },
  });
  c.sculpt(dToHeight(dSmoothUnion(3.0,
    dEll(32, 54 + bob, 9.2, 4.6, -0.22),
    dEll(47, 51 + bob, 10.4, 4.8, -0.16),
    dEll(60, 49 + bob, 8.2, 4.0, -0.1),
    dEll(41, 63 + bob, 8.2, 3.8, -0.18),
  ), 5), B_MOSS, { mat: 'foliage', seed: 88 });

  c.finishOutline('#120a0a', 0.84);
  c.backHalo(48, 48, 43, '#ffe066', '#a85210', f, 8);
  return addPixelLegendSparkles(c.img, f, ['#ffd450', '#ffe998', '#80e870'], 102);
}

// ═══════════════════════════════════════════════════════════════
// 2. 별무리 (byeolmuri) — 성운 우주룡 (빛 · 초전설)
// ═══════════════════════════════════════════════════════════════
const S_NIGHT  = ['#0a0d2a', '#1a2868', '#3654b2', '#6488e4', '#a8c8ff'];
const S_NEBULA = ['#070820', '#161b56', '#32369c', '#6258de', '#9cb0ff'];
const S_GOLD   = ['#5a3408', '#aa6c14', '#f0b228', '#ffe870', '#fffcd4'];
const S_CYAN   = ['#0c486c', '#1a90c8', '#54e0ff', '#bcf8ff', '#ffffff'];

function drawDragonNebulaWing(c, ox, oy, dir, bob, fl, seed) {
  const base = dPoly([
    [ox, oy + bob],
    [ox + dir * 24, oy - 34 + bob + fl],
    [ox + dir * 45, oy - 24 + bob + fl],
    [ox + dir * 37, oy - 4 + bob + fl * 0.7],
    [ox + dir * 42, oy + 11 + bob + fl * 0.5],
    [ox + dir * 24, oy + 13 + bob + fl * 0.3],
    [ox + dir * 6, oy + 15 + bob],
  ]);
  const cut = dUnion(
    dEll(ox + dir * 33, oy + 16 + bob + fl * 0.4, 8.5, 6.2),
    dEll(ox + dir * 16, oy + 17 + bob + fl * 0.2, 7.2, 5.2),
  );
  c.sculpt(dToHeight(dSub(base, cut), 6), S_NEBULA, { mat: 'nebula', seed, rim: '#86f6ff', rimPow: 0.52 });
  c.sculpt(sdfChain([[ox, oy + bob], [ox + dir * 24, oy - 33 + bob + fl], [ox + dir * 44, oy - 24 + bob + fl]], 2.8, 1.2), S_GOLD, { mat: 'gold', spec: 0.95 });
  c.sculpt(sdfCap(ox + dir * 24, oy - 33 + bob + fl, ox + dir * 36, oy - 5 + bob + fl * 0.7, 1.5, 0.8), S_GOLD, { mat: 'gold' });
  c.crystal(ox + dir * 24, oy - 33 + bob + fl, ox + dir * 23, oy - 41 + bob + fl, 2.0, S_CYAN, '#ffffff');
}

function drawByeolmuriFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.8, fl = w * 4.2, p = pulse(f);

  // 뒤·앞 거대 성운 날개 (몸통 뒤편으로 장엄하게 전개)
  drawDragonNebulaWing(c, 50, 44, 1, bob, fl, 201 + f);
  drawDragonNebulaWing(c, 43, 45, -1, bob, fl, 220 + f);

  // 원경 다리 + 혜성 꼬리 (어깨·엉덩이에서 자연스럽게 뻗음)
  const tailPts = cubicPts([61, 60 + bob], [78, 70 + bob], [90, 58 + bob - fl * 0.3], [89, 40 + bob - fl * 0.4], 12);
  const farBody = dSmoothUnion(3.8,
    dChain([[61, 60 + bob], [68, 71 + bob], [64, 87]], 5.2, 2.4),
    dChain([[37, 60 + bob], [31, 73 + bob], [29, 86]], 4.8, 2.3),
    dChain(tailPts, 5.2, 2.0),
  );
  c.sculpt(dToHeight(farBody, 7), S_NIGHT, { mat: 'scale', seed: 205, bias: -0.26 });
  c.sculpt(sdfPoly([[82, 41 + bob - fl * 0.4], [94, 28 + bob - fl * 0.4], [91, 44 + bob - fl * 0.4], [94, 54 + bob - fl * 0.4], [80, 48 + bob - fl * 0.4]], 2.5), S_CYAN, { mat: 'crystal', rim: '#ffffff', rimPow: 0.65 });

  // ★ 일체형 우주룡 본체 (앞어깨 x=38 / 뒷엉덩이 x=58 명확 분리 + 날개와 뚜렷한 윤곽 분리!)
  const dragonMass = dSmoothUnion(4.2,
    dEll(50, 57 + bob, 17.5, 10.5, -0.14),          // 길고 당당한 용 몸통
    dEll(38, 53 + bob, 10.5, 9.5, -0.08),           // 넓은 가슴·앞어깨
    dChain([[39, 57 + bob], [39, 72 + bob], [37, 87]], 5.6, 2.5), // 앞다리 (어깨 직하)
    dChain([[58, 59 + bob], [62, 72 + bob], [58, 87]], 5.8, 2.5), // 뒷다리 (엉덩이 직하)
    dChain([[39, 49 + bob], [34, 36 + bob], [30, 27 + bob]], 7.0, 4.8), // 아치형 용의 목
    dEll(28, 26 + bob, 9.4, 7.0, -0.08),
    dPoly([[25, 22 + bob], [9, 28 + bob], [14, 36 + bob], [30, 34 + bob]]),
  );
  c.sculpt(dToHeight(dragonMass, 10), S_NIGHT, { mat: 'scale', seed: 211, backRim: '#78f0ff', outline: true });

  for (const [gx, gy] of [[37, 87.5], [58, 87.5], [29, 86.5], [64, 87.5]]) {
    c.sculpt(sdfEll(gx, gy, 3.2, 2.0), S_GOLD, { mat: 'gold', spec: 0.9 });
  }

  // 가슴 황금 성좌 흉갑 + 시안 별빛 코어
  c.sculpt(sdfPoly([[31, 46 + bob], [45, 43 + bob], [52, 57 + bob], [38, 65 + bob], [29, 55 + bob]], 4.6), S_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.crystal(38, 60 + bob, 38, 45 + bob, 4.2, S_CYAN, '#ffffff');

  // 목 뒤 별빛 갈기 + 황금 투구 + 수정 뿔관 + 선명한 용의 눈(pxEye)
  c.featherFan(38, 35 + bob, 4, -0.5, 0.7, 10, 16, 2.8, S_CYAN, { mat: 'silk', seed: 226, rim: '#ffffff' });
  c.sculpt(sdfPoly([[19, 23 + bob], [31, 19 + bob], [38, 27 + bob], [28, 30 + bob]], 2.8), S_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.crystal(32, 22 + bob, 47, 5 + bob - p, 3.4, S_CYAN, '#ffffff');
  c.crystal(39, 15 + bob, 54, 11 + bob, 2.1, S_GOLD, '#fff8c0');
  c.crystal(25, 22 + bob, 16, 6 + bob - p, 3.1, S_CYAN, '#ffffff');
  c.crystal(21, 15 + bob, 10, 11 + bob, 2.0, S_GOLD, '#fff8c0');

  c.pxEye(21, 28 + bob, '#44f0ff', { style: 'fierce', glowHex: '#ffffff' });
  c.pxStar(38, 53 + bob, 3, '#7ef2ff', '#ffffff');

  c.finishOutline('#07081a', 0.84);
  c.backHalo(48, 46, 44, '#7ef2ff', '#3238b8', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#7ef2ff', '#ffe58a', '#9aa8ff'], 201);
}

function drawByeolmuriBack(f) {
  // 자연스러운 3/4 사선형 뒷태: 왼쪽 아래 엉덩이·뒷다리 → 대각선 오른쪽 위 어깨·등줄기 → 적을 향해 곧게 솟은 목과 뒤통수
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.8, fl = w * 4.2, p = pulse(f);

  // 원경 앞다리(오른쪽 위 원근 착지)
  const farFront = dChain([[59, 53 + bob], [65, 67 + bob * 0.5], [64, 80]], 4.6, 2.2);
  c.sculpt(dToHeight(farFront, 6), S_NIGHT, { mat: 'scale', seed: 239, bias: -0.24 });

  // 사선 어깨에서 양옆으로 웅장하게 펼쳐진 성운 용날개 뒷면
  drawDragonNebulaWing(c, 55, 45, 1, bob, fl, 244 + f);
  drawDragonNebulaWing(c, 45, 48, -1, bob, fl, 247 + f);

  // ★ 사선형 3/4 일체형 용 뒷태 (엉덩이→사선 등→어깨→곧게 솟은 목→앞을 보는 뒤통수! 90도 꺾임 0!)
  const tailB = cubicPts([36, 65 + bob], [21, 76 + bob], [10, 70 + bob], [8, 52 + bob - fl * 0.3], 12);
  const backDragon = dSmoothUnion(4.4,
    dEll(44, 60 + bob, 14.5, 11.5, -0.32),          // 전경 엉덩이→사선 몸통
    dEll(54, 51 + bob, 11.5, 9.8, -0.28),           // 대각선 앞쪽 어깨
    dChain([[34, 64 + bob], [29, 75 + bob], [31, 88]], 6.0, 2.6), // 가까운 왼뒷다리
    dChain([[50, 62 + bob], [54, 75 + bob], [52, 87]], 5.6, 2.5), // 오른뒷다리
    dChain([[54, 48 + bob], [59, 37 + bob], [62, 28 + bob]], 6.4, 4.6), // 사선 축을 따라 자연스럽게 앞으로 솟은 목
    dEll(63, 27 + bob, 7.6, 6.4, -0.15),            // 적을 향한 뒤통수 (목 꺾임 없음!)
    dPoly([[64, 24 + bob], [73, 26 + bob], [71, 31 + bob], [63, 31 + bob]]), // 앞쪽을 향한 주둥이 끝 살짝 노출
    dChain(tailB, 5.2, 2.0),
  );
  c.sculpt(dToHeight(backDragon, 10), S_NIGHT, { mat: 'scale', seed: 251, backRim: '#70e8ff', outline: true });

  for (const [gx, gy] of [[31, 88.5], [52, 87.5], [64, 80.5]]) {
    c.sculpt(sdfEll(gx, gy, 3.2, 2.0), S_GOLD, { mat: 'gold' });
  }

  // 뒤통수 황금 투구 + 좌우로 웅장하게 뻗은 수정 뿔관 + 목 뒤 별빛 갈기
  c.sculpt(sdfPoly([[56, 26 + bob], [63, 21 + bob], [70, 26 + bob], [63, 30 + bob]], 2.6), S_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.crystal(59, 23 + bob, 47, 6 + bob - p, 3.1, S_CYAN, '#ffffff');
  c.crystal(67, 23 + bob, 79, 7 + bob - p, 3.1, S_CYAN, '#ffffff');
  c.crystal(73, 15 + bob, 86, 13 + bob, 2.0, S_GOLD, '#fff8c0');
  c.featherFan(57, 36 + bob, 3, Math.PI - 0.5, Math.PI + 0.5, 9, 14, 2.6, S_CYAN, { mat: 'silk', seed: 252, rim: '#ffffff' });

  // 사선 등갑 + 등줄기를 따라 올라가는 수정 가시 4개
  c.sculpt(sdfPoly([[41, 52 + bob], [56, 46 + bob], [55, 59 + bob], [42, 64 + bob]], 4.0), S_GOLD, { mat: 'gold', spec: 0.95, outline: true });
  for (let i = 0; i < 4; i++) {
    c.crystal(43 + i * 4, 60 - i * 4.5 + bob, 40 + i * 4, 52 - i * 4.5 + bob, 2.1, S_CYAN, '#ffffff');
  }
  c.sculpt(sdfPoly([[13, 53 + bob - fl * 0.3], [2, 42 + bob - fl * 0.3], [7, 57 + bob - fl * 0.3], [4, 67 + bob - fl * 0.3], [16, 60 + bob - fl * 0.3]], 2.5), S_CYAN, { mat: 'crystal', rim: '#ffffff', rimPow: 0.65 });

  c.finishOutline('#07081a', 0.84);
  c.backHalo(48, 46, 44, '#7ef2ff', '#3238b8', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#7ef2ff', '#ffe58a', '#9aa8ff'], 202);
}

// ═══════════════════════════════════════════════════════════════
// 3. 제네시스 (onnuri) — 태초의 창조신 성수 사슴 (노말 · 환상) — 전면 리디자인!
//    - 아르세우스급 신성 사슴(기린) 실루엣 + 흑요석 남색 다리·복부·얼굴 마스크 + 샴페인 진주 상체 + 7속성 황금 링
//    - 밝은 구름/무지개 배경에서도 실루엣·얼굴·뿔·날개가 100% 또렷하게 보이는 고대비 신성 팔레트!
// ═══════════════════════════════════════════════════════════════
const O_SLATE  = ['#121628', '#242c4e', '#3e4c7c', '#6476b0', '#9ab0e0']; // 짙은 남청 흑요석 다리·안면 마스크·배
const O_PEARL  = ['#4c527a', '#7c84b0', '#b4bee0', '#dce2f6', '#f4f7ff']; // 입체 라벤더-진주 상체 (절대 하얗게 날아가지 않음!)
const O_GOLD   = ['#5c3606', '#ad7012', '#f2b82c', '#ffe66e', '#fff9c0'];
const O_EMERALD= ['#0a4224', '#188848', '#44da7a', '#9effbc', '#ffffff'];
const O_ORBS   = ['#ff4a4a', '#ffbc32', '#4ae064', '#42d8ff', '#5878ff', '#d06cff', '#ff78c4'];

function drawGenesisWheel(c, cx, cy, rx, ry, f) {
  c.sculpt((x, y) => {
    const u = (x - cx) / rx, v = (y - cy) / ry;
    const d = Math.hypot(u, v);
    const dr = Math.abs(d - 1) * Math.sqrt(rx * ry);
    return dr >= 2.7 ? 0 : Math.sqrt(1 - (dr / 2.7) * (dr / 2.7));
  }, O_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  for (let i = 0; i < 7; i++) {
    const ang = -Math.PI / 2 + (i / 7) * Math.PI * 2 + f * 0.12;
    const ox = cx + Math.cos(ang) * rx, oy = cy + Math.sin(ang) * ry;
    c.sculpt(sdfEll(ox, oy, 3.1, 3.1), ['#1c1030', O_ORBS[i], O_ORBS[i], '#ffffff'], { mat: 'crystal', rim: '#ffffff', rimPow: 0.45 });
  }
}

function drawOnnuriFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.3, fl = w * 3.0;

  // 뒤쪽 7속성 황금 창조 링 (사슴의 허리·등을 성스럽게 감쌈!)
  drawGenesisWheel(c, 53, 51 + bob, 23, 21, f);

  // 등 뒤에서 양옆으로 펼쳐진 은청-진주·황금 신성 날개 (라벤더 음영으로 밝은 배경에서도 선명!)
  c.featherFan(53, 47 + bob, 5, -1.2 + fl * 0.02, 0.1, 22, 35, 4.0, O_PEARL, { tipHex: '#ffe66e', seed: 301, backRim: '#4c527a' });
  c.featherFan(42, 46 + bob, 4, Math.PI - 0.1, Math.PI + 1.15 - fl * 0.02, 18, 28, 3.8, O_PEARL, { tipHex: '#ffe66e', seed: 302, backRim: '#4c527a' });

  // 원경 2다리 (짙은 흑요석 남색) + 우아하게 흩날리는 황금-진주 꼬리
  const farLegs = dSmoothUnion(3.0,
    dChain([[63, 60 + bob], [69, 73 + bob * 0.5], [66, 87]], 4.4, 2.2),
    dChain([[34, 60 + bob], [27, 73 + bob * 0.5], [24, 86]], 4.2, 2.1),
  );
  c.sculpt(dToHeight(farLegs, 6), O_SLATE, { mat: 'silk', seed: 304, bias: -0.18 });
  const tailP = cubicPts([67, 56 + bob], [80, 50 + bob], [89, 59 + bob + fl * 0.3], [86, 72 + bob], 10);
  c.sculpt(sdfChain(tailP, 4.2, 1.4), O_PEARL, { mat: 'silk', rim: '#ffe66e', outline: true });

  // ★ 일체형 태초의 창조신 사슴 몸통 (진주-라벤더 상체 + 짙은 흑요석 다리·복부 그라데이션으로 형태 100% 명료!)
  const stagBody = dSmoothUnion(4.0,
    dEll(51, 58 + bob, 18.0, 10.6, -0.08),          // 웅장한 사슴 몸통
    dEll(38, 54 + bob, 10.5, 9.6),                  // 넓은 가슴과 앞어깨
    dChain([[38, 58 + bob], [37, 73 + bob * 0.5], [35, 87]], 5.2, 2.4), // 앞왼다리 (어깨 직하)
    dChain([[59, 60 + bob], [62, 74 + bob * 0.5], [58, 87]], 5.4, 2.4), // 뒷오른다리 (엉덩이 직하)
    dChain([[38, 50 + bob], [35, 38 + bob], [33, 29 + bob]], 6.4, 4.6), // 고귀하게 솟은 긴 사슴 목
    dEll(31, 27 + bob, 8.6, 6.8),                   // 신수 사슴 머리
    dPoly([[28, 25 + bob], [14, 30 + bob], [19, 36 + bob], [33, 35 + bob]]), // 단정하고 위엄 있는 주둥이
  );
  c.sculpt(dToHeight(stagBody, 10), O_PEARL, {
    mat: 'silk', seed: 305, outline: true,
    band: (x, y) => {
      // 다리 하단과 복부·얼굴 볼을 짙은 흑요석 남색(O_SLATE)으로 대비 → 밝은 하늘에서도 완벽한 실루엣!
      if (y > 67 + bob * 0.5) return y > 76 ? '#1c2444' : '#2e3a66';
      if (y > 61 + bob && x > 42 && x < 56) return '#2c3660';
      return null;
    },
  });

  // 황금 발굽 + 다리 황금 링 장식
  for (const [hx, hy] of [[35, 87.5], [58, 87.5], [24, 86.5], [66, 87.5]]) {
    c.sculpt(sdfEll(hx, hy, 2.9, 1.9), O_GOLD, { mat: 'gold', spec: 0.98 });
  }
  c.pxLine(33, 75, 38, 75, '#ffe66e', 2);
  c.pxLine(57, 75, 62, 75, '#ffe66e', 2);

  // 가슴·허리 황금 신전 갑주 & 중앙 에메랄드 창조 코어
  c.sculpt(sdfPoly([[29, 47 + bob], [42, 44 + bob], [48, 58 + bob], [36, 64 + bob], [28, 55 + bob]], 4.0), O_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.crystal(37, 59 + bob, 37, 46 + bob, 3.6, O_EMERALD, '#ffffff');
  // 목 뒤 흐르는 황금-라벤더 갈기
  c.featherFan(38, 37 + bob, 4, -0.4, 0.7, 10, 16, 2.8, O_GOLD, { mat: 'gold', seed: 308 });

  // 얼굴 흑요석-황금 가면 갑주 + 위엄 있는 쌍 황금 사슴 뿔관 + 중앙 에메랄드 창조 새싹 보석!
  c.sculpt(sdfPoly([[19, 27 + bob], [30, 22 + bob], [37, 29 + bob], [27, 33 + bob]], 2.6), O_SLATE, { mat: 'scale', outline: true });
  c.sculpt(sdfPoly([[22, 24 + bob], [31, 20 + bob], [36, 26 + bob], [27, 27 + bob]], 2.0), O_GOLD, { mat: 'gold', spec: 1.0 });
  // 우아하게 가지 뻗은 황금 창조 사슴 뿔!
  const antL = cubicPts([27, 23 + bob], [20, 14 + bob], [14, 12 + bob], [10, 6 + bob], 8);
  const antR = cubicPts([33, 22 + bob], [40, 12 + bob], [48, 10 + bob], [54, 4 + bob], 8);
  const antR2 = cubicPts([40, 13 + bob], [40, 7 + bob], [37, 4 + bob], [35, 2 + bob], 6);
  c.sculpt(dToHeight(dSmoothUnion(1.8, dChain(antL, 2.4, 1.0), dChain(antR, 2.6, 1.0), dChain(antR2, 1.8, 0.9)), 4), O_GOLD, { mat: 'gold', spec: 1.0, outline: true });
  c.crystal(31, 21 + bob, 31, 8 + bob, 2.8, O_EMERALD, '#ffffff');

  // 선명하고 위엄 있는 황금-에메랄드 창조신의 눈!
  c.pxEye(24, 29 + bob, '#3ce878', { style: 'fierce', glowHex: '#fff9b8' });
  c.pxStar(31, 10 + bob, 2, '#9effbc', '#ffffff');

  c.finishOutline('#14122c', 0.86);
  c.backHalo(50, 48, 45, '#ffe880', '#7060d8', f, 12);
  return addPixelLegendSparkles(c.img, f, ['#ffe880', '#9088ff', '#68ffaa'], 301);
}

function drawOnnuriBack(f) {
  // 자연스러운 3/4 사선형 창조신 사슴 뒷태: 왼쪽 아래 엉덩이·뒷다리 → 사선 등(7속성 링) → 앞을 향해 곧게 솟은 목과 뒤통수·뿔관!
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.3, fl = w * 3.0;

  // 원경 앞다리 (오른쪽 위 원근 위치 y=80)
  const farFront = dSmoothUnion(2.8,
    dChain([[60, 54 + bob], [65, 67 + bob * 0.5], [64, 80]], 4.2, 2.0),
    dChain([[47, 56 + bob], [46, 68 + bob * 0.5], [44, 80]], 3.8, 1.9),
  );
  c.sculpt(dToHeight(farFront, 6), O_SLATE, { mat: 'silk', seed: 320, bias: -0.22 });

  // 사선 어깨 양옆으로 펼쳐진 신성 날개 뒷면
  c.featherFan(56, 45 + bob, 5, -1.15 + fl * 0.02, 0.2, 22, 36, 4.0, O_PEARL, { tipHex: '#ffe66e', seed: 321, backRim: '#4c527a' });
  c.featherFan(44, 47 + bob, 5, Math.PI - 0.2, Math.PI + 1.15 - fl * 0.02, 22, 36, 4.0, O_PEARL, { tipHex: '#ffe66e', seed: 322, backRim: '#4c527a' });

  // ★ 사선 3/4 일체형 창조신 사슴 뒷태 (엉덩이→사선 등→어깨→곧게 솟은 목→앞을 보는 뒤통수!)
  const stagB = dSmoothUnion(4.0,
    dEll(43, 61 + bob, 14.5, 10.6, -0.32),          // 전경 엉덩이→사선 등
    dEll(54, 51 + bob, 10.8, 9.2, -0.28),           // 대각선 앞쪽 어깨
    dChain([[34, 63 + bob], [31, 75 + bob * 0.5], [32, 88]], 5.4, 2.4), // 가까운 왼뒷다리
    dChain([[50, 62 + bob], [53, 75 + bob * 0.5], [52, 87]], 5.2, 2.3), // 오른뒷다리
    dChain([[54, 48 + bob], [58, 37 + bob], [61, 28 + bob]], 6.0, 4.4), // 사선 그대로 솟은 고귀한 목
    dEll(61, 26 + bob, 7.2, 6.2, -0.1),             // 적을 향한 사슴 뒤통수 (90도 꺾임 0!)
    dPoly([[62, 24 + bob], [71, 26 + bob], [69, 30 + bob], [61, 30 + bob]]),
  );
  c.sculpt(dToHeight(stagB, 10), O_PEARL, {
    mat: 'silk', seed: 325, outline: true,
    band: (x, y) => (y > 68 + bob * 0.5 ? (y > 76 ? '#1c2444' : '#2e3a66') : null),
  });
  for (const [hx, hy] of [[32, 88.5], [52, 87.5], [64, 80.5]]) {
    c.sculpt(sdfEll(hx, hy, 2.9, 1.9), O_GOLD, { mat: 'gold', spec: 0.98 });
  }
  c.pxLine(30, 77, 35, 77, '#ffe66e', 2);
  c.pxLine(50, 76, 55, 76, '#ffe66e', 2);

  // 뒤통수 목 갈기 + 좌우로 웅장하게 뻗은 황금 창조 사슴 뿔관 + 중앙 에메랄드 새싹!
  c.featherFan(57, 37 + bob, 3, Math.PI - 0.5, Math.PI + 0.5, 9, 14, 2.6, O_GOLD, { mat: 'gold', seed: 326 });
  const antBL = cubicPts([58, 22 + bob], [49, 12 + bob], [41, 10 + bob], [35, 4 + bob], 8);
  const antBR = cubicPts([64, 22 + bob], [72, 12 + bob], [79, 10 + bob], [84, 4 + bob], 8);
  c.sculpt(dToHeight(dSmoothUnion(1.8, dChain(antBL, 2.5, 1.0), dChain(antBR, 2.5, 1.0)), 4), O_GOLD, { mat: 'gold', spec: 1.0, outline: true });
  c.crystal(61, 21 + bob, 61, 7 + bob, 2.8, O_EMERALD, '#ffffff');

  // 사선 등 허리를 성스럽게 감싸는 7속성 황금 창조 링!
  drawGenesisWheel(c, 48, 53 + bob, 21, 20, f);
  c.crystal(48, 59 + bob, 48, 47 + bob, 3.6, O_EMERALD, '#ffffff');
  // 전경 왼쪽 엉덩이에서 자연스럽게 흐르는 진주-황금 꼬리
  const tailB = cubicPts([31, 61 + bob], [17, 58 + bob], [9, 67 + bob + fl * 0.3], [13, 78 + bob], 10);
  c.sculpt(sdfChain(tailB, 4.2, 1.5), O_PEARL, { mat: 'silk', rim: '#ffe66e', outline: true });

  c.finishOutline('#14122c', 0.86);
  c.backHalo(48, 48, 45, '#ffe880', '#7060d8', f, 12);
  return addPixelLegendSparkles(c.img, f, ['#ffe880', '#9088ff', '#68ffaa'], 302);
}

// ═══════════════════════════════════════════════════════════════
// 4. 스텔라 (stella) — 별빛 오로라 천신수 (빛 · 초전설)
//    - 해부학적으로 완벽한 사족 보행/도약 자세 (앞다리·뒷다리 명확 분리, 배 밑 다리 뭉침 완전 제거!)
//    - 짙은 보라-라벤더 대비 강화로 밝은 배경에서도 실루엣·얼굴·눈이 또렷함!
// ═══════════════════════════════════════════════════════════════
const ST_BODY  = ['#30225e', '#5a46a4', '#9482dc', '#ccc2f8', '#f2eeff'];
const ST_AUR1  = ['#164496', '#2e90de', '#64e6ff', '#bcfaff', '#ffffff'];
const ST_AUR2  = ['#701862', '#c840a4', '#fa82dc', '#ffc6f2', '#ffffff'];
const ST_GOLD  = ['#6a3e10', '#be7e22', '#f8c248', '#ffee8c', '#fffce0'];

function drawStellaFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.4, sw = w * 3.2;

  // 엉덩이 뒤쪽에서 웅장하게 부채꼴로 솟구치는 5가닥 오로라 꼬리!
  const tails = [
    [cubicPts([58, 56 + bob], [74, 42 + bob], [88, 26 + bob + sw], [91, 11 + bob - sw], 14), ST_AUR1],
    [cubicPts([60, 59 + bob], [77, 52 + bob], [90, 43 + bob - sw], [93, 30 + bob + sw], 14), ST_AUR2],
    [cubicPts([59, 62 + bob], [76, 65 + bob], [89, 62 + bob + sw], [92, 50 + bob - sw], 14), ST_AUR1],
    [cubicPts([57, 65 + bob], [71, 77 + bob], [84, 80 + bob - sw], [90, 69 + bob], 12), ST_AUR2],
    [cubicPts([54, 67 + bob], [65, 82 + bob], [77, 87 + bob], [85, 81 + bob], 12), ST_AUR1],
  ];
  tails.forEach(([pts, pal], i) => {
    c.sculpt(sdfChain(pts, 4.5, 1.5), pal, { mat: 'silk', seed: 400 + i, rim: '#ffffff', rimPow: 0.42 });
  });

  // 등 뒤로 우아하게 펼쳐진 오로라 날개 (얼굴을 가리지 않게 어깨 뒤쪽 배치!)
  c.featherFan(49, 47 + bob, 5, -1.25 + sw * 0.02, -0.05, 22, 36, 4.0, ST_AUR2, { tipHex: '#84f4ff', mat: 'silk', seed: 404, rim: '#ffffff' });
  c.featherFan(41, 48 + bob, 4, Math.PI + 0.08, Math.PI + 1.15 - sw * 0.02, 18, 28, 3.6, ST_AUR1, { tipHex: '#ff96e4', mat: 'silk', seed: 409, rim: '#ffffff' });

  // 원경 2다리 (앞오른다리 살짝 내딛음 x=23 + 뒤왼다리 x=50, 짙은 그림자)
  const farLegs = dSmoothUnion(2.8,
    dChain([[34, 59 + bob], [26, 72 + bob * 0.5], [22, 85]], 4.0, 1.9),
    dChain([[56, 61 + bob], [53, 74 + bob * 0.5], [50, 86]], 4.4, 2.0),
  );
  c.sculpt(dToHeight(farLegs, 6), ST_BODY, { mat: 'silk', seed: 405, bias: -0.26 });

  // ★ 해부학적 사족 보행 일체형 천신수 (앞어깨 x=35→앞발 x=31 / 긴 허리 / 뒷엉덩이 x=57→뒷발 x=61!)
  const stellaMass = dSmoothUnion(3.8,
    dEll(47, 58 + bob, 16.5, 8.8, -0.05),           // 우아하고 길쭉한 수평 여우-늑대 몸통
    dEll(35, 54 + bob, 9.2, 8.4),                   // 당당한 가슴·앞어깨
    dEll(57, 59 + bob, 8.2, 7.6),                   // 근육질 뒷엉덩이
    dChain([[35, 57 + bob], [33, 72 + bob * 0.5], [31, 86]], 4.6, 2.0), // 가까운 앞다리 (어깨 직하!)
    dChain([[58, 60 + bob], [64, 72 + bob * 0.5], [60, 86]], 4.8, 2.1), // 가까운 뒷다리 (엉덩이→발목 꺾임!)
    dChain([[35, 50 + bob], [31, 40 + bob], [28, 32 + bob]], 5.8, 4.3), // 우아한 목
    dEll(27, 30 + bob, 8.4, 6.6),                   // 귀족 여우신수 머리
    dPoly([[23, 29 + bob], [10, 34 + bob], [16, 39 + bob], [30, 37 + bob]]), // 날렵한 여우 주둥이
  );
  c.sculpt(dToHeight(stellaMass, 9), ST_BODY, {
    mat: 'silk', seed: 406, backRim: '#88f4ff', outline: true,
    band: (x, y) => (y > 74 ? '#423280' : null), // 발목 짙은 보라 그라데이션 → 밝은 배경에서도 다리 형태 선명!
  });

  for (const [gx, gy] of [[31, 86.5], [60, 86.5], [22, 85.5], [50, 86.5]]) {
    c.sculpt(sdfEll(gx, gy, 2.5, 1.8), ST_GOLD, { mat: 'gold', spec: 0.95 });
  }

  // 황금 초승달 칼라 + 프리즘 별 코어 + 긴 오로라 쌍귀 + 초승달 왕관 + 선명한 눈(pxEye)
  c.sculpt(sdfPoly([[27, 45 + bob], [37, 49 + bob], [46, 46 + bob], [36, 58 + bob]], 3.5), ST_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.crystal(36, 56 + bob, 36, 46 + bob, 3.4, ST_AUR2, '#ffffff');
  c.sculpt(sdfPoly([[24, 26 + bob], [11, 9 + bob - sw * 0.25], [23, 19 + bob], [29, 25 + bob]], 2.6), ST_BODY, { mat: 'silk', outline: true, band: (x, y) => (y < 19 + bob ? '#6ceeff' : null) });
  c.sculpt(sdfPoly([[32, 25 + bob], [46, 8 + bob - sw * 0.25], [41, 20 + bob], [35, 26 + bob]], 2.6), ST_BODY, { mat: 'silk', outline: true, band: (x, y) => (y < 18 + bob ? '#ff8ee0' : null) });
  c.sculpt(sdfPoly([[21, 24 + bob], [27, 16 + bob], [34, 24 + bob], [27, 22 + bob]], 1.8), ST_GOLD, { mat: 'gold', spec: 1.0 });
  c.pxStar(27, 18 + bob, 2, '#ff98e6', '#ffffff');

  c.pxEye(21, 32 + bob, '#c846ff', { style: 'noble', glowHex: '#b4fbff' });

  c.finishOutline('#1a0e3a', 0.82);
  c.backHalo(48, 48, 44, '#ff94e4', '#5a4ad8', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#ff98e6', '#7ef2ff', '#ffe88a'], 401);
}

function drawStellaBack(f) {
  // 자연스러운 3/4 사선형 여우신수 뒷태: 왼쪽 아래 엉덩이·5꼬리 → 사선 등 → 앞을 바라보는 우아한 목과 뒤통수·쌍귀!
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.4, sw = w * 3.2;

  // 사선 어깨에서 양옆으로 펼쳐진 오로라 날개 뒷면
  c.featherFan(57, 46 + bob, 5, -1.08 + sw * 0.02, 0.15, 22, 35, 4.0, ST_AUR2, { tipHex: '#84f4ff', mat: 'silk', seed: 421, rim: '#ffffff' });
  c.featherFan(46, 48 + bob, 5, Math.PI - 0.15, Math.PI + 1.08 - sw * 0.02, 22, 35, 4.0, ST_AUR1, { tipHex: '#ff96e4', mat: 'silk', seed: 422, rim: '#ffffff' });

  // 원경 앞다리 (오른쪽 위 원근 착지 y=80)
  const farFront = dSmoothUnion(2.6,
    dChain([[60, 55 + bob], [65, 68 + bob * 0.5], [64, 80]], 4.0, 1.8),
    dChain([[47, 57 + bob], [46, 69 + bob * 0.5], [45, 80]], 3.6, 1.8),
  );
  c.sculpt(dToHeight(farFront, 6), ST_BODY, { mat: 'silk', seed: 420, bias: -0.26 });

  // ★ 사선 3/4 일체형 천신수 뒷태 (엉덩이→사선 등→어깨→곧게 솟은 목→앞을 보는 뒤통수!)
  const stellaB = dSmoothUnion(3.8,
    dEll(44, 61 + bob, 13.5, 9.2, -0.32),           // 전경 엉덩이→사선 몸통
    dEll(55, 51 + bob, 9.6, 8.2, -0.26),            // 사선 앞어깨
    dChain([[36, 63 + bob], [33, 75 + bob * 0.5], [34, 87]], 4.8, 2.0), // 가까운 왼뒷다리
    dChain([[51, 62 + bob], [54, 75 + bob * 0.5], [53, 86]], 4.6, 2.0), // 오른뒷다리
    dChain([[55, 48 + bob], [59, 38 + bob], [62, 30 + bob]], 5.4, 4.1), // 사선 축으로 곧게 솟은 목
    dEll(62, 29 + bob, 7.2, 6.2, -0.1),             // 적을 향한 여우 뒤통수 (90도 꺾임 0!)
    dPoly([[63, 27 + bob], [71, 29 + bob], [69, 33 + bob], [62, 33 + bob]]),
  );
  c.sculpt(dToHeight(stellaB, 9), ST_BODY, {
    mat: 'silk', seed: 423, backRim: '#ff98e6', outline: true,
    band: (x, y) => (y > 75 ? '#423280' : null),
  });
  for (const [hx, hy] of [[34, 87.5], [53, 86.5], [64, 80.5]]) {
    c.sculpt(sdfEll(hx, hy, 2.5, 1.8), ST_GOLD, { mat: 'gold', spec: 0.95 });
  }

  // 뒤통수에서 뻗은 풍성하고 선명한 오로라 쌍귀 + 초승달 왕관
  c.sculpt(sdfPoly([[56, 26 + bob], [42, 7 + bob - sw * 0.25], [52, 16 + bob], [60, 24 + bob]], 3.2), ST_BODY, { mat: 'silk', outline: true, band: (x, y) => (y < 18 + bob ? '#6ceeff' : null) });
  c.sculpt(sdfPoly([[64, 26 + bob], [80, 8 + bob - sw * 0.25], [73, 19 + bob], [66, 26 + bob]], 3.2), ST_BODY, { mat: 'silk', outline: true, band: (x, y) => (y < 18 + bob ? '#ff8ee0' : null) });
  c.sculpt(sdfPoly([[55, 24 + bob], [62, 16 + bob], [69, 24 + bob], [62, 22 + bob]], 1.9), ST_GOLD, { mat: 'gold', spec: 1.0 });

  // 사선 등 황금 별빛 문장
  c.sculpt(sdfPoly([[45, 51 + bob], [58, 46 + bob], [53, 59 + bob]], 3.4), ST_GOLD, { mat: 'gold', spec: 0.95, outline: true });
  c.crystal(52, 56 + bob, 52, 47 + bob, 2.8, ST_AUR1, '#ffffff');

  // 전경 엉덩이 끝(x=37, y=61)에서 왼쪽 위로 화사하게 펼쳐지는 5가닥 오로라 꼬리!
  const tailsB = [
    [cubicPts([38, 59 + bob], [22, 45 + bob], [9, 29 + bob + sw], [6, 14 + bob - sw], 14), ST_AUR1],
    [cubicPts([37, 61 + bob], [20, 55 + bob], [7, 46 + bob - sw], [4, 32 + bob + sw], 14), ST_AUR2],
    [cubicPts([38, 63 + bob], [21, 67 + bob], [9, 64 + bob + sw], [6, 52 + bob - sw], 14), ST_AUR1],
    [cubicPts([40, 65 + bob], [26, 77 + bob], [14, 80 + bob - sw], [8, 71 + bob], 12), ST_AUR2],
    [cubicPts([43, 67 + bob], [33, 82 + bob], [21, 87 + bob], [14, 82 + bob], 12), ST_AUR1],
  ];
  tailsB.forEach(([pts, pal], i) => {
    c.sculpt(sdfChain(pts, 4.5, 1.5), pal, { mat: 'silk', seed: 425 + i, rim: '#ffffff', rimPow: 0.42 });
  });

  c.finishOutline('#1a0e3a', 0.82);
  c.backHalo(48, 48, 44, '#ff94e4', '#5a4ad8', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#ff98e6', '#7ef2ff', '#ffe88a'], 402);
}

// ═══════════════════════════════════════════════════════════════
// 5. 해랑 (haerang) — 해신의 심해 해룡 리바이어던 (물 · 초전설)
// ═══════════════════════════════════════════════════════════════
const H_DEEP   = ['#071642', '#103a84', '#2272cc', '#4cb4f0', '#a4eaff'];
const H_BELLY  = ['#6a8ca8', '#a2c6de', '#d8f0ff', '#f2fcff', '#ffffff'];
const H_FIN    = ['#0c5270', '#1c9ac2', '#52e8f6', '#b8fcff', '#ffffff'];
const H_GOLD   = ['#5e3c0a', '#b67c18', '#f6c038', '#ffec84', '#fffce0'];

function drawHaerangFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.6, sw = w * 3.2;

  c.sculpt(sdfPoly([
    [71, 47 + bob], [87, 15 + bob - sw], [82, 37 + bob], [95, 33 + bob - sw * 0.5],
    [84, 49 + bob], [93, 62 + bob + sw * 0.5], [70, 56 + bob],
  ], 4.2), H_FIN, { mat: 'water', seed: 501, rim: '#d0ffff', rimPow: 0.55 });
  c.featherFan(54, 47 + bob, 6, -1.28, 0.42, 22, 35, 3.8, H_FIN, { tipHex: '#ffffff', mat: 'water', seed: 502, rim: '#b8ffff' });

  // 뒤쪽 똬리 (살짝 어둡게 분리해 3D 꼬임 형태가 한눈에 들어오게!)
  const coilBack = cubicPts([73, 50 + bob], [79, 77 + bob], [52, 88], [23, 79 + bob], 16);
  c.sculpt(dToHeight(dChain(coilBack, 4.0, 9.0), 9), H_DEEP, { mat: 'scale', seed: 505, bias: -0.14 });

  // 앞쪽 솟구치는 몸통·목·사나운 해룡 머리
  const torso = cubicPts([23, 79 + bob], [14, 62 + bob], [44, 55 + bob], [37, 32 + bob], 16);
  const serpentFront = dSmoothUnion(4.2,
    dChain(torso, 9.0, 5.4),
    dEll(35, 28 + bob, 10.2, 7.8),
    dPoly([[30, 24 + bob], [10, 29 + bob], [15, 37 + bob], [35, 36 + bob]]),
  );
  c.sculpt(dToHeight(serpentFront, 10), H_DEEP, {
    mat: 'scale', seed: 506, backRim: '#6ef0ff', outline: true,
    band: (x, y) => (Math.abs((y - (65 + bob)) - Math.sin(x * 0.2) * 3) < 1.3 && x > 20 && x < 54 ? '#6ef0ff' : null),
  });
  const belly = cubicPts([27, 77 + bob], [22, 62 + bob], [40, 52 + bob], [36, 37 + bob], 12);
  c.sculpt(sdfChain(belly, 4.2, 2.8), H_BELLY, { mat: 'silk', seed: 507 });

  c.sculpt(sdfPoly([[26, 42 + bob], [40, 38 + bob], [52, 45 + bob], [44, 53 + bob], [29, 50 + bob]], 3.8), H_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  const finL = cubicPts([29, 47 + bob], [14, 51 + bob], [6, 60 + bob + sw * 0.5], [13, 69 + bob + sw * 0.3], 10);
  const finR = cubicPts([49, 46 + bob], [64, 50 + bob], [70, 60 + bob - sw * 0.5], [61, 68 + bob - sw * 0.3], 10);
  c.sculpt(sdfChain(finL, 4.0, 1.3), H_FIN, { mat: 'water', rim: '#ffffff', rimPow: 0.45 });
  c.sculpt(sdfChain(finR, 4.0, 1.3), H_FIN, { mat: 'water', rim: '#ffffff', rimPow: 0.45 });

  const wh1 = cubicPts([16, 34 + bob], [8, 42 + bob], [12, 53 + bob + sw * 0.4], [6, 61 + bob], 10);
  const wh2 = cubicPts([23, 35 + bob], [21, 46 + bob], [25, 55 + bob - sw * 0.3], [20, 63 + bob], 10);
  c.sculpt(sdfChain(wh1, 1.5, 0.8), H_FIN, { mat: 'silk', rim: '#ffffff' });
  c.sculpt(sdfChain(wh2, 1.4, 0.8), H_GOLD, { mat: 'gold' });

  c.crystal(37, 22 + bob, 56, 8 + bob - sw * 0.4, 3.3, H_FIN, '#ffffff');
  c.crystal(32, 21 + bob, 43, 6 + bob - sw * 0.3, 2.8, H_FIN, '#ffffff');
  c.crystal(40, 28 + bob, 59, 20 + bob, 2.6, H_FIN, '#b8ffff');
  c.sculpt(sdfEll(27, 24.5 + bob, 3.2, 3.2), H_GOLD, { mat: 'gold', spec: 1.0 });
  c.pxStar(27, 24.5 + bob, 2, '#a8ffff', '#ffffff');

  c.pxEye(23, 30 + bob, '#44f6ff', { style: 'fierce', glowHex: '#ffffff' });

  c.finishOutline('#051028', 0.84);
  c.backHalo(48, 48, 44, '#6ef0ff', '#124ab8', f, 8);
  return addPixelLegendSparkles(c.img, f, ['#6ef0ff', '#ffe880', '#ffffff'], 501);
}

function drawHaerangBack(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.6, sw = w * 3.2;

  c.featherFan(48, 43 + bob, 6, Math.PI - 0.38, Math.PI + 1.25, 22, 35, 3.8, H_FIN, { tipHex: '#ffffff', mat: 'water', seed: 521, rim: '#b8ffff' });

  const torsoB = cubicPts([63, 33 + bob], [68, 54 + bob], [48, 66 + bob], [66, 79 + bob], 16);
  const backHead = dSmoothUnion(4.0,
    dChain(torsoB, 5.4, 9.0),
    dPoly([[55, 23 + bob], [78, 27 + bob], [81, 35 + bob], [60, 37 + bob]]),
  );
  c.sculpt(dToHeight(backHead, 9), H_DEEP, { mat: 'scale', seed: 522, bias: -0.08 });

  const coilFore = cubicPts([66, 79 + bob], [42, 89], [17, 77 + bob], [22, 51 + bob], 16);
  c.sculpt(dToHeight(dChain(coilFore, 8.8, 4.2), 10), H_DEEP, {
    mat: 'scale', seed: 523, backRim: '#6ef0ff', outline: true,
    band: (x, y) => (Math.abs((y - (78 + bob)) - Math.sin(x * 0.2) * 3) < 1.3 && x > 24 && x < 64 ? '#6ef0ff' : null),
  });

  const whB = cubicPts([75, 34 + bob], [84, 42 + bob], [81, 53 + bob + sw * 0.4], [87, 60 + bob], 10);
  c.sculpt(sdfChain(whB, 1.5, 0.8), H_FIN, { mat: 'silk', rim: '#ffffff' });
  c.crystal(57, 22 + bob, 42, 8 + bob - sw * 0.4, 3.3, H_FIN, '#ffffff');
  c.crystal(62, 21 + bob, 55, 6 + bob - sw * 0.3, 2.8, H_FIN, '#ffffff');
  c.crystal(67, 25 + bob, 76, 11 + bob, 2.6, H_FIN, '#b8ffff');

  c.sculpt(sdfPoly([[48, 40 + bob], [66, 40 + bob], [63, 53 + bob], [50, 53 + bob]], 3.8), H_GOLD, { mat: 'gold', spec: 0.95, outline: true });
  for (let i = 0; i < 4; i++) {
    c.crystal(56 - i * 3, 46 + i * 6 + bob, 47 - i * 4, 40 + i * 6 + bob, 2.3, H_FIN, '#ffffff');
  }
  c.sculpt(sdfPoly([
    [24, 50 + bob], [7, 19 + bob - sw], [14, 41 + bob], [2, 38 + bob - sw * 0.5],
    [13, 53 + bob], [4, 66 + bob + sw * 0.5], [25, 58 + bob],
  ], 4.2), H_FIN, { mat: 'water', seed: 525, rim: '#d0ffff', rimPow: 0.55 });

  c.finishOutline('#051028', 0.84);
  c.backHalo(48, 48, 44, '#6ef0ff', '#124ab8', f, 8);
  return addPixelLegendSparkles(c.img, f, ['#6ef0ff', '#ffe880', '#ffffff'], 502);
}

// ═══════════════════════════════════════════════════════════════
// 6. 화륜 (hwaryun) — 화산 태양 불사조 신 (불 · 초전설)
// ═══════════════════════════════════════════════════════════════
const F_CRIM   = ['#380606', '#7c120e', '#c83014', '#f86c1c', '#ffc640'];
const F_FLAME  = ['#981808', '#e84c10', '#ff9c1e', '#ffe85c', '#ffffff'];
const F_OBS    = ['#141016', '#2c222e', '#4c3e50', '#78667c', '#ac98b0'];
const F_GOLD   = ['#683608', '#be7014', '#fcb828', '#ffec78', '#fffce0'];

function drawHwaryunFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 2.0, fl = w * 4.8;

  for (const [dy, pal] of [[-7, F_CRIM], [1, F_FLAME], [9, F_CRIM], [16, F_FLAME]]) {
    const tp = cubicPts([48, 64 + bob], [66, 75 + bob + dy * 0.35], [82, 70 + bob + dy + fl * 0.3], [93, 52 + bob + dy - fl * 0.4], 12);
    c.sculpt(sdfChain(tp, 4.8, 1.5), pal, { mat: 'flame', seed: 601 + dy, rim: '#ffea68', rimPow: 0.5 });
  }
  const tpL = cubicPts([42, 66 + bob], [28, 78 + bob], [14, 76 + bob - fl * 0.25], [8, 64 + bob + fl * 0.3], 12);
  c.sculpt(sdfChain(tpL, 4.4, 1.4), F_FLAME, { mat: 'flame', seed: 604, rim: '#fff4a0', rimPow: 0.45 });

  c.featherFan(49, 44 + bob, 7, -1.18 + fl * 0.03, 0.24 + fl * 0.02, 29, 45, 4.9, F_CRIM, { tipHex: '#ffea5c', mat: 'feather', seed: 605, rim: '#ff9620' });
  c.featherFan(42, 44 + bob, 7, Math.PI - 0.24 - fl * 0.02, Math.PI + 1.18 - fl * 0.03, 29, 45, 4.9, F_CRIM, { tipHex: '#ffea5c', mat: 'feather', seed: 606, rim: '#ff9620' });
  c.featherFan(49, 46 + bob, 4, -0.82 + fl * 0.02, 0.14, 19, 30, 3.9, F_FLAME, { mat: 'flame', seed: 607, rim: '#fff4a0' });
  c.featherFan(42, 46 + bob, 4, Math.PI - 0.14, Math.PI + 0.82 - fl * 0.02, 19, 30, 3.9, F_FLAME, { mat: 'flame', seed: 608, rim: '#fff4a0' });

  const phoenixMass = dSmoothUnion(4.4,
    dEll(45, 56 + bob, 14.5, 16.0, -0.05),
    dEll(45, 69 + bob, 10.5, 8.0),
    dChain([[44, 46 + bob], [40, 34 + bob], [36, 26 + bob]], 6.8, 5.0),
    dEll(35, 25 + bob, 8.6, 7.0),
  );
  c.sculpt(dToHeight(phoenixMass, 10), F_CRIM, { mat: 'feather', seed: 611, backRim: '#ffea5c', outline: true });

  for (const [tx, dir] of [[38, -1], [52, 1]]) {
    c.sculpt(sdfPoly([[tx - 3.2, 71 + bob], [tx + 3.2, 71 + bob], [tx + dir * 3.6, 78 + bob], [tx - dir * 1.8, 78 + bob]], 2.2), F_GOLD, { mat: 'gold', spec: 0.95 });
  }

  c.sculpt(sdfPoly([[33, 46 + bob], [45, 42 + bob], [57, 47 + bob], [53, 63 + bob], [45, 69 + bob], [37, 63 + bob]], 4.4), F_OBS, {
    mat: 'rock', seed: 612, outline: true,
    band: (x, y) => {
      if (Math.abs(x - 45) < 1.4 && y > 46 + bob && y < 64 + bob) return '#ffea60';
      if (Math.abs(Math.abs(x - 45) - (y - (49 + bob)) * 0.7) < 1.1 && y > 49 + bob && y < 59 + bob) return '#ff8c20';
      return null;
    },
  });

  c.sculpt(sdfPoly([[38, 27 + bob], [51, 30 + bob], [44, 34 + bob]], 2.2), F_FLAME, { mat: 'flame' });
  c.sculpt(sdfPoly([[29, 24 + bob], [16, 29 + bob], [25, 34 + bob], [33, 30 + bob]], 2.4), F_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.crystal(35, 21 + bob, 30, 5 + bob - fl * 0.2, 3.1, F_FLAME, '#ffffff');
  c.crystal(39, 20 + bob, 44, 4 + bob - fl * 0.25, 3.4, F_FLAME, '#ffffff');
  c.crystal(43, 22 + bob, 55, 10 + bob - fl * 0.2, 2.7, F_FLAME, '#ffe870');
  c.pxEye(32, 25 + bob, '#ffe638', { style: 'fierce', glowHex: '#ffffff' });

  c.finishOutline('#220604', 0.84);
  c.backHalo(46, 46, 46, '#ffdc48', '#d82808', f, 12);
  return addPixelLegendSparkles(c.img, f, ['#ffe458', '#ff7820', '#ffffff'], 601);
}

function drawHwaryunBack(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 2.0, fl = w * 4.8;

  c.featherFan(53, 45 + bob, 7, -1.18 + fl * 0.03, 0.26 + fl * 0.02, 29, 45, 5.0, F_CRIM, { tipHex: '#ffea5c', mat: 'feather', seed: 622, rim: '#ff9620' });
  c.featherFan(44, 45 + bob, 7, Math.PI - 0.26 - fl * 0.02, Math.PI + 1.18 - fl * 0.03, 29, 45, 5.0, F_CRIM, { tipHex: '#ffea5c', mat: 'feather', seed: 623, rim: '#ff9620' });
  c.featherFan(52, 47 + bob, 4, -0.78 + fl * 0.02, 0.16, 19, 30, 3.9, F_FLAME, { mat: 'flame', seed: 624, rim: '#fff4a0' });
  c.featherFan(45, 47 + bob, 4, Math.PI - 0.16, Math.PI + 0.78 - fl * 0.02, 19, 30, 3.9, F_FLAME, { mat: 'flame', seed: 625, rim: '#fff4a0' });

  const phoenixB = dSmoothUnion(4.4,
    dEll(49, 57 + bob, 14.5, 16.0, 0.05),
    dChain([[50, 46 + bob], [54, 34 + bob], [58, 26 + bob]], 6.6, 4.8),
    dEll(59, 25 + bob, 8.4, 6.8),
  );
  c.sculpt(dToHeight(phoenixB, 10), F_CRIM, { mat: 'feather', seed: 626, backRim: '#ffea5c', outline: true });
  c.sculpt(sdfPoly([[65, 24 + bob], [77, 29 + bob], [68, 33 + bob], [61, 30 + bob]], 2.2), F_GOLD, { mat: 'gold', spec: 0.95 });
  c.crystal(58, 20 + bob, 63, 4 + bob - fl * 0.25, 3.3, F_FLAME, '#ffffff');
  c.crystal(54, 21 + bob, 45, 7 + bob - fl * 0.2, 3.0, F_FLAME, '#ffffff');
  c.crystal(62, 22 + bob, 74, 11 + bob - fl * 0.2, 2.6, F_FLAME, '#ffe870');

  c.sculpt(sdfPoly([[38, 46 + bob], [60, 46 + bob], [56, 63 + bob], [49, 69 + bob], [42, 63 + bob]], 4.2), F_OBS, { mat: 'rock', seed: 627, outline: true });
  c.crystal(49, 62 + bob, 49, 48 + bob, 3.8, F_FLAME, '#ffffff');

  for (const [dy, pal] of [[-7, F_CRIM], [1, F_FLAME], [9, F_CRIM], [15, F_FLAME]]) {
    const tp = cubicPts([46, 64 + bob], [30, 75 + bob + dy * 0.35], [16, 70 + bob + dy + fl * 0.3], [4, 54 + bob + dy - fl * 0.4], 12);
    c.sculpt(sdfChain(tp, 4.8, 1.5), pal, { mat: 'flame', seed: 630 + dy, rim: '#ffea68', rimPow: 0.5 });
  }

  c.finishOutline('#220604', 0.84);
  c.backHalo(48, 46, 46, '#ffdc48', '#d82808', f, 12);
  return addPixelLegendSparkles(c.img, f, ['#ffe458', '#ff7820', '#ffffff'], 602);
}

// ═══════════════════════════════════════════════════════════════
// 7. 휘람 (hwiram) — 천공 뇌전 폭풍신조 (바람 · 초전설)
// ═══════════════════════════════════════════════════════════════
const W_STORM  = ['#0e2046', '#1e4a88', '#3e80c6', '#7ac2f4', '#d0f0ff'];
const W_SILVER = ['#506684', '#84a0be', '#c2d8ee', '#eaf6ff', '#ffffff'];
const W_BOLT   = ['#784c08', '#cc8c14', '#ffd434', '#fff488', '#ffffff'];

function drawHwiramFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 2.2, fl = w * 5.0;

  const t1 = cubicPts([52, 62 + bob], [68, 74 + bob], [83, 66 + bob - fl * 0.3], [94, 50 + bob - fl * 0.4], 10);
  const t2 = cubicPts([50, 67 + bob], [64, 80 + bob], [79, 82 + bob + fl * 0.2], [91, 74 + bob], 10);
  const t3 = cubicPts([42, 67 + bob], [28, 78 + bob], [14, 76 + bob + fl * 0.2], [8, 66 + bob], 10);
  c.sculpt(sdfChain(t1, 4.2, 1.3), W_STORM, { mat: 'feather', seed: 701, rim: '#d4f6ff' });
  c.sculpt(sdfChain(t2, 3.6, 1.2), W_SILVER, { mat: 'feather', seed: 702, rim: '#ffffff' });
  c.sculpt(sdfChain(t3, 3.0, 1.0), W_SILVER, { mat: 'silk', seed: 700, rim: '#ffffff' });

  c.featherFan(49, 44 + bob, 7, -1.16 + fl * 0.03, 0.20 + fl * 0.02, 29, 45, 4.5, W_STORM, { tipHex: '#ffe858', mat: 'feather', seed: 703, rim: '#b8f0ff' });
  c.featherFan(41, 44 + bob, 7, Math.PI - 0.20 - fl * 0.02, Math.PI + 1.16 - fl * 0.03, 29, 45, 4.5, W_STORM, { tipHex: '#ffe858', mat: 'feather', seed: 704, rim: '#b8f0ff' });
  c.featherFan(49, 45 + bob, 4, -0.78 + fl * 0.02, 0.12, 18, 27, 3.8, W_SILVER, { mat: 'feather', seed: 705 });
  c.featherFan(41, 45 + bob, 4, Math.PI - 0.12, Math.PI + 0.78 - fl * 0.02, 18, 27, 3.8, W_SILVER, { mat: 'feather', seed: 706 });

  const raptorMass = dSmoothUnion(4.4,
    dEll(45, 56 + bob, 13.5, 15.0, -0.06),
    dEll(45, 68 + bob, 9.5, 7.5),
    dChain([[44, 46 + bob], [40, 35 + bob], [36, 28 + bob]], 6.8, 5.2),
    dEll(36, 28 + bob, 9.2, 7.2),
  );
  c.sculpt(dToHeight(raptorMass, 10), W_STORM, { mat: 'feather', seed: 709, backRim: '#d4f6ff', outline: true });

  for (const [tx, dir] of [[39, -1], [51, 1]]) {
    c.sculpt(sdfPoly([[tx - 3.2, 70 + bob], [tx + 3.2, 70 + bob], [tx + dir * 3.5, 77 + bob], [tx - dir * 1.8, 77 + bob]], 2.2), W_BOLT, { mat: 'gold', spec: 0.95 });
  }

  c.sculpt(dToHeight(dSmoothUnion(3.2,
    dEll(44, 46 + bob, 15.5, 7.4),
    dEll(34, 48 + bob, 7.8, 5.5),
    dEll(54, 48 + bob, 7.8, 5.5),
    dEll(44, 53 + bob, 10.0, 5.8),
  ), 7), W_SILVER, { mat: 'silk', seed: 710, rim: '#ffffff', rimPow: 0.35, outline: true });

  c.sculpt(sdfPoly([[29, 27 + bob], [14, 31 + bob], [23, 36 + bob], [33, 33 + bob]], 2.4), W_SILVER, { mat: 'gold', spec: 0.98, outline: true });
  c.sculpt(sdfPoly([[35, 23 + bob], [57, 8 + bob - fl * 0.2], [49, 21 + bob], [40, 25 + bob]], 2.6), W_BOLT, { mat: 'gold', spec: 1.0, outline: true });
  c.sculpt(sdfPoly([[41, 25 + bob], [63, 17 + bob - fl * 0.15], [52, 25 + bob], [43, 28 + bob]], 2.4), W_BOLT, { mat: 'gold', spec: 0.95 });
  c.sculpt(sdfPoly([[31, 23 + bob], [43, 8 + bob - fl * 0.2], [38, 20 + bob]], 2.1), W_SILVER, { mat: 'silk' });

  c.pxEye(32, 28 + bob, '#ffe630', { style: 'fierce', glowHex: '#ffffff' });

  c.finishOutline('#08142a', 0.84);
  c.backHalo(46, 46, 46, '#b6ecff', '#1e68b8', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#b6ecff', '#ffe14a', '#ffffff'], 701);
}

function drawHwiramBack(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 2.2, fl = w * 5.0;

  c.featherFan(53, 45 + bob, 7, -1.16 + fl * 0.03, 0.24 + fl * 0.02, 29, 45, 4.5, W_STORM, { tipHex: '#ffe858', mat: 'feather', seed: 721, rim: '#b8f0ff' });
  c.featherFan(44, 45 + bob, 7, Math.PI - 0.24 - fl * 0.02, Math.PI + 1.16 - fl * 0.03, 29, 45, 4.5, W_STORM, { tipHex: '#ffe858', mat: 'feather', seed: 722, rim: '#b8f0ff' });
  c.featherFan(52, 46 + bob, 4, -0.78 + fl * 0.02, 0.12, 18, 27, 3.8, W_SILVER, { mat: 'feather', seed: 723 });
  c.featherFan(45, 46 + bob, 4, Math.PI - 0.12, Math.PI + 0.78 - fl * 0.02, 18, 27, 3.8, W_SILVER, { mat: 'feather', seed: 724 });

  const raptorB = dSmoothUnion(4.4,
    dEll(49, 57 + bob, 13.5, 15.0, 0.06),
    dChain([[50, 46 + bob], [54, 35 + bob], [58, 28 + bob]], 6.6, 5.0),
    dEll(58, 28 + bob, 8.8, 7.0),
  );
  c.sculpt(dToHeight(raptorB, 10), W_STORM, { mat: 'feather', seed: 725, backRim: '#d4f6ff', outline: true });
  c.sculpt(sdfPoly([[64, 27 + bob], [78, 31 + bob], [69, 35 + bob], [61, 33 + bob]], 2.2), W_SILVER, { mat: 'gold' });
  c.sculpt(sdfPoly([[58, 23 + bob], [37, 8 + bob - fl * 0.2], [46, 21 + bob], [54, 25 + bob]], 2.6), W_BOLT, { mat: 'gold', spec: 1.0, outline: true });
  c.sculpt(sdfPoly([[53, 25 + bob], [32, 17 + bob - fl * 0.15], [43, 25 + bob], [51, 28 + bob]], 2.4), W_BOLT, { mat: 'gold', spec: 0.95 });

  c.sculpt(dToHeight(dSmoothUnion(3.2,
    dEll(50, 45 + bob, 15.5, 7.2),
    dEll(40, 47 + bob, 7.5, 5.2),
    dEll(60, 47 + bob, 7.5, 5.2),
  ), 7), W_SILVER, { mat: 'silk', seed: 726, rim: '#ffffff', rimPow: 0.35, outline: true });

  const t1 = cubicPts([45, 64 + bob], [27, 75 + bob], [13, 68 + bob - fl * 0.3], [3, 52 + bob - fl * 0.4], 10);
  const t2 = cubicPts([47, 68 + bob], [31, 81 + bob], [17, 83 + bob + fl * 0.2], [6, 74 + bob], 10);
  c.sculpt(sdfChain(t1, 4.2, 1.3), W_STORM, { mat: 'feather', seed: 728, rim: '#d4f6ff' });
  c.sculpt(sdfChain(t2, 3.6, 1.2), W_SILVER, { mat: 'feather', seed: 729, rim: '#ffffff' });

  c.finishOutline('#08142a', 0.84);
  c.backHalo(48, 46, 46, '#b6ecff', '#1e68b8', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#b6ecff', '#ffe14a', '#ffffff'], 702);
}

// ═══════════════════════════════════════════════════════════════
// 8. 나린 (narin) — 달빛 벚꽃 성녀 요정신 (요정 · 초전설)
//    - 선명한 벚꽃-자주 음영 대비 + 영롱한 수작업 요정 눈(pxEye 'fairy') + 깨끗한 드레스·날개 윤곽 분리
// ═══════════════════════════════════════════════════════════════
const N_SAKURA = ['#5e1446', '#a8347c', '#ee6eb8', '#ffaee0', '#ffecf8'];
const N_LAV    = ['#3c1e70', '#764ab4', '#b488f0', '#dcc6ff', '#ffffff'];
const N_PEARL  = ['#745478', '#b494b8', '#e6cee8', '#faf0fa', '#ffffff'];
const N_GOLD   = ['#6c4010', '#c28022', '#fcc448', '#fff08c', '#fffce0'];

function drawEmpressButterflyWings(c, cx, cy, bob, fl, seedBase) {
  for (const dir of [-1, 1]) {
    const upper = dSmoothUnion(3.0,
      dEll(cx + dir * 24, cy - 12 + bob + fl * 0.75, 20, 12.5, dir * -0.42),
      dEll(cx + dir * 30, cy - 18 + bob + fl * 0.9, 13, 9.5, dir * -0.2),
      dEll(cx + dir * 19, cy - 2 + bob + fl * 0.4, 13.5, 8.2, dir * -0.15),
    );
    c.sculpt(dToHeight(upper, 8), N_SAKURA, {
      mat: 'silk', seed: seedBase + dir, rim: '#fff08c', rimPow: 0.52,
      band: (x, y) => {
        const d1 = Math.hypot(x - (cx + dir * 30), y - (cy - 16 + bob + fl * 0.85));
        if (d1 < 4.8) return d1 < 2.4 ? '#fffad0' : '#ffec88';
        const d2 = Math.hypot(x - (cx + dir * 20), y - (cy - 8 + bob + fl * 0.6));
        if (d2 < 2.4) return '#ffecf8';
        return null;
      },
    });
    const lower = dSmoothUnion(2.8,
      dEll(cx + dir * 20, cy + 16 + bob + fl * 0.35, 12.5, 9.8, dir * 0.48),
      dPoly([
        [cx + dir * 19, cy + 20 + bob + fl * 0.35],
        [cx + dir * 31, cy + 33 + bob + fl * 0.45],
        [cx + dir * 23, cy + 36 + bob + fl * 0.45],
        [cx + dir * 12, cy + 22 + bob + fl * 0.25],
      ]),
    );
    c.sculpt(dToHeight(lower, 7), N_LAV, {
      mat: 'silk', seed: seedBase + 10 + dir, rim: '#ffe0f8', rimPow: 0.48,
      band: (x, y) => (Math.hypot(x - (cx + dir * 21), y - (cy + 18 + bob + fl * 0.38)) < 3.2 ? '#fff6d4' : null),
    });
  }
}

function drawNarinFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 2.4, fl = w * 3.6;

  const ribL = cubicPts([42, 54 + bob], [19, 63 + bob], [11, 77 + bob + fl * 0.4], [24, 88 + bob * 0.4], 12);
  const ribR = cubicPts([54, 54 + bob], [77, 63 + bob], [85, 77 + bob - fl * 0.4], [72, 88 + bob * 0.4], 12);
  c.sculpt(sdfChain(ribL, 2.5, 1.1), N_GOLD, { mat: 'gold', spec: 0.95 });
  c.sculpt(sdfChain(ribR, 2.5, 1.1), N_GOLD, { mat: 'gold', spec: 0.95 });

  drawEmpressButterflyWings(c, 48, 44, bob, fl, 800);

  const gown = dSmoothUnion(4.0,
    dPoly([[41, 44 + bob], [55, 44 + bob], [66, 77 + bob], [48, 84 + bob], [30, 77 + bob]]),
    dEll(38, 74 + bob, 8.5, 5.6, -0.32),
    dEll(58, 74 + bob, 8.5, 5.6, 0.32),
    dEll(48, 79 + bob, 9.0, 5.8),
    dEll(48, 34 + bob, 9.4, 9.0),
  );
  c.sculpt(dToHeight(gown, 10), N_PEARL, { mat: 'silk', seed: 810, backRim: '#ffaee0', outline: true });
  c.sculpt(sdfPoly([[39, 45 + bob], [57, 45 + bob], [63, 60 + bob], [48, 65 + bob], [33, 60 + bob]], 4.0), N_SAKURA, { mat: 'silk', seed: 811, outline: true });
  c.sculpt(sdfEll(48, 53 + bob, 4.2, 4.2), N_GOLD, { mat: 'crystal', rim: '#ffffff', rimPow: 0.6 });
  c.pxStar(48, 53 + bob, 3, '#ff98e6', '#ffffff');

  const hair = dSmoothUnion(3.0,
    dEll(48, 27 + bob, 11.6, 6.4),
    dEll(42, 30 + bob, 4.6, 3.2, -0.3),
    dEll(54, 30 + bob, 4.6, 3.2, 0.3),
    dChain([[38, 31 + bob], [31, 43 + bob], [33, 56 + bob]], 4.6, 2.0),
    dChain([[58, 31 + bob], [65, 43 + bob], [63, 56 + bob]], 4.6, 2.0),
  );
  c.sculpt(dToHeight(hair, 6), N_SAKURA, { mat: 'silk', seed: 813, outline: true });
  c.sculpt(sdfPoly([[39, 23 + bob], [48, 12 + bob], [57, 23 + bob], [48, 20 + bob]], 2.4), N_GOLD, { mat: 'gold', spec: 1.0, outline: true });
  c.pxBlossom(40, 22 + bob, '#ffaee0', '#fff6a0');
  c.pxBlossom(56, 22 + bob, '#ffaee0', '#fff6a0');
  c.pxStar(48, 15 + bob, 3, '#fff098', '#ffffff');

  // 정밀 수작업 요정 여왕 눈 (3x4 pxEye 'fairy')
  c.pxEye(44, 36 + bob, '#d43eb4', { style: 'fairy', glowHex: '#ffe0ff' });
  c.pxEye(52, 36 + bob, '#d43eb4', { style: 'fairy', glowHex: '#ffe0ff', flip: true });
  c.pxLine(40, 39 + bob, 41, 39 + bob, '#ff8ec0');
  c.pxLine(55, 39 + bob, 56, 39 + bob, '#ff8ec0');

  c.finishOutline('#2c0c30', 0.82);
  c.backHalo(48, 44, 46, '#ffc8ee', '#9e44c4', f, 12);
  return addPixelLegendSparkles(c.img, f, ['#ffb8e2', '#fff0a0', '#d8a8ff'], 801);
}

function drawNarinBack(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 2.4, fl = w * 3.6;

  c.sculpt(sdfEll(48, 33 + bob, 10.2, 9.4), N_SAKURA, { mat: 'silk', seed: 820, outline: true });
  c.sculpt(sdfPoly([[39, 22 + bob], [48, 11 + bob], [57, 22 + bob], [48, 19 + bob]], 2.4), N_GOLD, { mat: 'gold', spec: 1.0 });

  const gownB = dSmoothUnion(4.0,
    dPoly([[40, 44 + bob], [56, 44 + bob], [66, 78 + bob], [48, 84 + bob], [30, 78 + bob]]),
    dEll(38, 75 + bob, 8.5, 5.6, -0.32),
    dEll(58, 75 + bob, 8.5, 5.6, 0.32),
    dEll(48, 80 + bob, 9.0, 5.8),
  );
  c.sculpt(dToHeight(gownB, 10), N_PEARL, { mat: 'silk', seed: 821, backRim: '#ffaee0', outline: true });

  drawEmpressButterflyWings(c, 48, 45, bob, fl, 825);

  c.sculpt(sdfChain([[48, 31 + bob], [48, 47 + bob], [46, 66 + bob]], 7.8, 3.8), N_SAKURA, { mat: 'silk', seed: 828, outline: true });
  c.sculpt(sdfPoly([[48, 51 + bob], [36, 45 + bob], [36, 57 + bob]], 2.6), N_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.sculpt(sdfPoly([[48, 51 + bob], [60, 45 + bob], [60, 57 + bob]], 2.6), N_GOLD, { mat: 'gold', spec: 0.98, outline: true });
  c.pxBlossom(48, 51 + bob, '#ffe0f2', '#fff6a0');
  const ribL = cubicPts([46, 53 + bob], [28, 66 + bob], [14, 77 + bob + fl * 0.4], [19, 88 + bob * 0.4], 12);
  const ribR = cubicPts([50, 53 + bob], [68, 66 + bob], [82, 77 + bob - fl * 0.4], [77, 88 + bob * 0.4], 12);
  c.sculpt(sdfChain(ribL, 2.6, 1.2), N_GOLD, { mat: 'gold', spec: 0.95 });
  c.sculpt(sdfChain(ribR, 2.6, 1.2), N_GOLD, { mat: 'gold', spec: 0.95 });

  c.finishOutline('#2c0c30', 0.82);
  c.backHalo(48, 44, 46, '#ffc8ee', '#9e44c4', f, 12);
  return addPixelLegendSparkles(c.img, f, ['#ffb8e2', '#fff0a0', '#d8a8ff'], 802);
}

// ═══════════════════════════════════════════════════════════════
// 9. 청엽 (cheongyeop) — 사계절 세계수 성수 사슴 (풀 · 초전설)
// ═══════════════════════════════════════════════════════════════
const C_BARK   = ['#24160e', '#4c301c', '#7e5430', '#b68250', '#e4ba84'];
const C_CREAM  = ['#524432', '#8c7a5e', '#c6b894', '#ece4cc', '#fffcf0'];
const C_LEAF   = ['#0a2e18', '#1a6630', '#38a644', '#72e660', '#caff9e'];
const C_AUTUMN = ['#5e1810', '#ae3418', '#f06c20', '#ffb638', '#ffec8e'];
const C_GOLD   = ['#6c440a', '#be8618', '#fac838', '#fff480', '#ffffff'];

function drawWorldTreeAntlers(c, hx, hy, bob, f, back = false) {
  const sw = wave(f) * 1.2;
  const leftB1 = cubicPts([hx - 3, hy - 3 + bob], [hx - 15, hy - 14 + bob], [hx - 26, hy - 19 + bob + sw], [hx - 35, hy - 29 + bob + sw], 10);
  const leftB2 = cubicPts([hx - 17, hy - 15 + bob], [hx - 15, hy - 26 + bob], [hx - 10, hy - 33 + bob], [hx - 6, hy - 38 + bob], 8);
  const rightB1 = cubicPts([hx + 3, hy - 3 + bob], [hx + 17, hy - 14 + bob], [hx + 29, hy - 19 + bob - sw], [hx + 38, hy - 29 + bob - sw], 10);
  const rightB2 = cubicPts([hx + 19, hy - 15 + bob], [hx + 17, hy - 26 + bob], [hx + 12, hy - 33 + bob], [hx + 8, hy - 38 + bob], 8);

  const branches = dSmoothUnion(2.2,
    dChain(leftB1, 3.4, 1.3), dChain(leftB2, 2.5, 1.1),
    dChain(rightB1, 3.4, 1.3), dChain(rightB2, 2.5, 1.1),
  );
  c.sculpt(dToHeight(branches, 5), C_BARK, { mat: 'bark', seed: 901 });

  const canopy = dSmoothUnion(3.2,
    dEll(hx - 26, hy - 23 + bob + sw, 10.5, 7.0),
    dEll(hx - 10, hy - 32 + bob, 10.0, 6.6),
    dEll(hx + 11, hy - 32 + bob, 10.4, 6.8),
    dEll(hx + 29, hy - 23 + bob - sw, 11.0, 7.0),
    dEll(hx, hy - 27 + bob, 9.5, 6.2),
  );
  c.sculpt(dToHeight(canopy, 7), C_LEAF, { mat: 'foliage', seed: 910 + (back ? 5 : 0), backRim: '#caff9e', outline: true });

  c.sculpt(dToHeight(dUnion(
    dEll(hx + 31, hy - 27 + bob - sw, 6.8, 4.8),
    dEll(hx - 29, hy - 27 + bob + sw, 6.0, 4.3),
  ), 5), C_AUTUMN, { mat: 'foliage', seed: 912 });

  for (const [bx, by] of [
    [hx - 22, hy - 24], [hx - 12, hy - 33], [hx + 2, hy - 29],
    [hx + 15, hy - 33], [hx + 24, hy - 22], [hx - 30, hy - 22],
  ]) {
    c.pxBlossom(bx, by + bob, '#ffb8dc', '#fff6a0');
  }
  for (const [fx, fy] of [[hx - 26, hy - 14], [hx, hy - 20], [hx + 28, hy - 14]]) {
    c.pxLine(fx, fy - 5 + bob, fx, fy + bob, '#fac838');
    c.sculpt(sdfEll(fx, fy + 1 + bob, 2.7, 3.1), C_GOLD, { mat: 'crystal', rim: '#ffffff', rimPow: 0.48 });
  }
}

function drawCheongyeopFront(f) {
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.1;

  const farLegs = dSmoothUnion(3.0,
    dChain([[65, 62 + bob], [71, 74 + bob * 0.5], [69, 87]], 4.4, 2.2),
    dChain([[41, 62 + bob], [39, 75 + bob * 0.5], [37, 87]], 4.2, 2.1),
  );
  c.sculpt(dToHeight(farLegs, 6), C_BARK, { mat: 'bark', seed: 920, bias: -0.24 });

  c.sculpt(sdfEll(76, 58 + bob, 7.2, 5.6, -0.3), C_LEAF, { mat: 'foliage', seed: 922 });
  c.pxBlossom(78, 56 + bob, '#ffb8dc', '#fff6a0');

  const stagMass = dSmoothUnion(4.2,
    dEll(53, 59 + bob, 18.2, 10.8, -0.06),
    dEll(41, 56 + bob, 10.5, 9.2),
    dChain([[41, 60 + bob], [30, 71 + bob], [35, 81 + bob]], 4.8, 2.2),
    dChain([[61, 60 + bob], [63, 74 + bob * 0.5], [61, 87]], 5.2, 2.4),
    dChain([[41, 53 + bob], [37, 42 + bob], [35, 34 + bob]], 6.4, 4.4),
    dEll(34, 33 + bob, 8.0, 6.4),
    dPoly([[31, 31 + bob], [18, 36 + bob], [23, 41 + bob], [36, 40 + bob]]),
  );
  c.sculpt(dToHeight(stagMass, 9.5), C_CREAM, {
    mat: 'silk', seed: 923, backRim: '#caff9e', outline: true,
    band: (x, y) => {
      if (y > 49 + bob && y < 59 + bob && x > 43 && x < 70) return y < 53 + bob ? '#7e5430' : '#4c301c';
      return null;
    },
  });

  for (const [bx, by] of [[35, 81.5 + bob], [61, 87.5], [69, 87.5]]) {
    c.sculpt(sdfEll(bx, by, 2.8, 1.9), C_GOLD, { mat: 'gold', spec: 0.95 });
  }
  c.sculpt(sdfEll(33, 74 + bob, 3.6, 2.4), C_LEAF, { mat: 'foliage', seed: 927 });
  c.sculpt(sdfEll(61, 79, 3.8, 2.6), C_LEAF, { mat: 'foliage', seed: 928 });

  c.sculpt(dToHeight(dSmoothUnion(3.0,
    dEll(42, 54 + bob, 10.6, 7.6, -0.2),
    dEll(36, 59 + bob, 7.2, 5.2),
    dEll(48, 58 + bob, 7.4, 5.0),
  ), 6), C_LEAF, { mat: 'foliage', seed: 929, outline: true });
  c.pxBlossom(38, 56 + bob, '#ffb8dc', '#fff6a0');
  c.pxBlossom(47, 55 + bob, '#ffe888', '#ffffff');
  c.sculpt(sdfPoly([[39, 31 + bob], [49, 26 + bob], [46, 33 + bob]], 1.9), C_CREAM, { mat: 'silk' });
  c.sculpt(sdfEll(30, 31 + bob, 2.3, 2.3), C_GOLD, { mat: 'gold', spec: 1.0 });

  drawWorldTreeAntlers(c, 42, 36, bob, f, false);
  c.pxEye(28, 35 + bob, '#34e864', { style: 'noble', glowHex: '#e4ffc4' });

  c.finishOutline('#12220e', 0.84);
  c.backHalo(48, 44, 46, '#a8ff88', '#227a34', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#a8f888', '#ffe08a', '#ffb8dc'], 901);
}

function drawCheongyeopBack(f) {
  // 자연스러운 3/4 사선형 세계수 사슴 뒷태: 왼쪽 아래 엉덩이·꽃꼬리 → 사선 등·이끼 망토 → 적을 향해 곧게 솟은 목·뒤통수·세계수 수관!
  const c = new PxCanvas(D);
  const w = wave(f), bob = w * 1.1;

  // 원경 앞다리 (오른쪽 위 원근 착지 y=81)
  const farFront = dSmoothUnion(2.8,
    dChain([[58, 55 + bob], [63, 68 + bob * 0.5], [62, 81]], 4.2, 2.0),
    dChain([[45, 57 + bob], [44, 69 + bob * 0.5], [43, 81]], 3.8, 2.0),
  );
  c.sculpt(dToHeight(farFront, 6), C_BARK, { mat: 'bark', seed: 942, bias: -0.24 });

  // ★ 사선 3/4 일체형 세계수 사슴 뒷태 (90도 목 꺾임 완전 제거!)
  const stagB = dSmoothUnion(4.0,
    dEll(41, 62 + bob, 14.5, 10.6, -0.32),          // 전경 엉덩이→사선 등
    dEll(52, 52 + bob, 10.5, 9.0, -0.26),           // 대각선 앞어깨
    dChain([[32, 64 + bob], [30, 76 + bob * 0.5], [31, 88]], 5.2, 2.4), // 가까운 왼뒷다리
    dChain([[48, 62 + bob], [51, 75 + bob * 0.5], [50, 87]], 5.0, 2.3), // 오른뒷다리
    dChain([[52, 49 + bob], [55, 40 + bob], [57, 33 + bob]], 5.8, 4.2), // 사선 축 그대로 곧게 솟은 목
    dEll(57, 32 + bob, 7.0, 6.0, -0.1),             // 적을 향한 사슴 뒤통수
    dPoly([[58, 30 + bob], [66, 32 + bob], [64, 36 + bob], [57, 36 + bob]]),
  );
  c.sculpt(dToHeight(stagB, 9.5), C_CREAM, {
    mat: 'silk', seed: 944, backRim: '#caff9e', outline: true,
    band: (x, y) => (y > 50 + bob && y < 62 + bob && x > 31 && x < 56 ? (y < 55 + bob ? '#7e5430' : '#4c301c') : null),
  });
  // 사슴 양 귀 (뒤통수 좌우에서 자연스럽게 뻗음)
  c.sculpt(sdfPoly([[52, 32 + bob], [45, 27 + bob], [49, 34 + bob]], 1.8), C_CREAM, { mat: 'silk' });
  c.sculpt(sdfPoly([[62, 32 + bob], [69, 27 + bob], [65, 34 + bob]], 1.8), C_CREAM, { mat: 'silk' });

  // 사선 뒤통수 정수리에서 웅장하게 솟은 사계절 세계수 수관 (프레임 안쪽에 여유 있게 정렬!)
  drawWorldTreeAntlers(c, 53, 35, bob, f, true);

  // 사선 등을 덮는 에메랄드 이끼 망토 + 발목 이끼 + 황금 발굽 + 전경 꽃잎 꼬리
  c.sculpt(dToHeight(dSmoothUnion(3.0,
    dEll(45, 54 + bob, 11.4, 6.4, -0.24),
    dEll(36, 58 + bob, 7.6, 5.2, -0.2),
    dEll(53, 51 + bob, 7.8, 5.0, -0.18),
  ), 6), C_LEAF, { mat: 'foliage', seed: 946, outline: true });
  c.pxBlossom(44, 53 + bob, '#ffb8dc', '#fff6a0');
  c.pxBlossom(52, 51 + bob, '#ffe888', '#ffffff');

  for (const [bx, by] of [[31, 88.5], [50, 87.5], [62, 81.5]]) {
    c.sculpt(sdfEll(bx, by, 2.8, 1.9), C_GOLD, { mat: 'gold', spec: 0.95 });
  }
  c.sculpt(sdfEll(31, 80, 3.8, 2.7), C_LEAF, { mat: 'foliage', seed: 947 });
  c.sculpt(sdfEll(50, 79, 3.8, 2.7), C_LEAF, { mat: 'foliage', seed: 948 });

  c.sculpt(sdfEll(25, 63 + bob, 8.2, 6.0, 0.2), C_LEAF, { mat: 'foliage', seed: 949, outline: true });
  c.pxBlossom(23, 62 + bob, '#ffb8dc', '#fff6a0');
  c.sculpt(sdfEll(21, 67 + bob, 2.4, 2.6), C_GOLD, { mat: 'crystal', rim: '#ffffff' });

  c.finishOutline('#12220e', 0.84);
  c.backHalo(48, 44, 46, '#a8ff88', '#227a34', f, 10);
  return addPixelLegendSparkles(c.img, f, ['#a8f888', '#ffe08a', '#ffb8dc'], 902);
}

// ═══════════════════════════════════════════════════════════════
// 익스포트 인터페이스
// ═══════════════════════════════════════════════════════════════
const SUPER_DRAW = {
  banseok:    { front: drawBanseokFront,    back: drawBanseokBack },
  byeolmuri:  { front: drawByeolmuriFront,  back: drawByeolmuriBack },
  onnuri:     { front: drawOnnuriFront,     back: drawOnnuriBack },
  stella:     { front: drawStellaFront,     back: drawStellaBack },
  haerang:    { front: drawHaerangFront,    back: drawHaerangBack },
  hwaryun:    { front: drawHwaryunFront,    back: drawHwaryunBack },
  hwiram:     { front: drawHwiramFront,     back: drawHwiramBack },
  narin:      { front: drawNarinFront,      back: drawNarinBack },
  cheongyeop: { front: drawCheongyeopFront, back: drawCheongyeopBack },
};

export const SUPER_LEGEND_IDS = Object.keys(SUPER_DRAW);
export const isSuperLegend = (id) => id in SUPER_DRAW;

export function buildSuperLegendBig(id) {
  const frames = 4;
  const img = new Img(D * frames, D);
  for (let f = 0; f < frames; f++) img.blit(SUPER_DRAW[id].front(f), f * D, 0);
  return img;
}
export function buildSuperLegendBigBack(id) {
  const frames = 4;
  const img = new Img(D * frames, D);
  for (let f = 0; f < frames; f++) img.blit(SUPER_DRAW[id].back(f), f * D, 0);
  return img;
}
export function buildSuperLegendHD(id) {
  const frames = 4;
  const img = new Img(D * 2 * frames, D * 2);
  for (let f = 0; f < frames; f++) img.blit(upscaleNearest(SUPER_DRAW[id].front(f), 2), f * D * 2, 0);
  return img;
}
export function buildSuperLegendHDBack(id) {
  const frames = 4;
  const img = new Img(D * 2 * frames, D * 2);
  for (let f = 0; f < frames; f++) img.blit(upscaleNearest(SUPER_DRAW[id].back(f), 2), f * D * 2, 0);
  return img;
}
export function buildSuperLegendSmall(id) {
  const CF = 32;
  const img = new Img(CF * 6, CF);
  const f0 = downsample96to32(SUPER_DRAW[id].front(0));
  const f1 = downsample96to32(SUPER_DRAW[id].front(2));
  const b0 = downsample96to32(SUPER_DRAW[id].back(0));
  const b1 = downsample96to32(SUPER_DRAW[id].back(2));
  img.blit(f0, 0 * CF, 0);
  img.blit(f1, 1 * CF, 0);
  img.blit(flipH(f0), 2 * CF, 0);
  img.blit(flipH(f1), 3 * CF, 0);
  img.blit(b0, 4 * CF, 0);
  img.blit(b1, 5 * CF, 0);
  return img;
}
