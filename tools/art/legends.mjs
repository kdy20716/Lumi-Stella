// 전설 · 환상 루미의 큰 그림 (배틀용 96px) + 필드용 32px 시트
//   모양을 0..96 설계 좌표로 정의하고 원하는 크기로 래스터 → 부위마다 윗왼쪽 빛 · 아랫오른쪽 그림자 · 외곽선
//   별무리: 별의 제단을 지키는 전설 (밤하늘 갑옷 · 별빛 수정 뿔 · 성좌 날개)
//   온누리: 별빛의 씨앗에서 태어난 환상 (진주빛 용 · 새싹 금관 · 일곱 속성 구슬 후광)
import { Img, mix, rgba, hash2, darken, lighten, withAlpha } from './lib/img.mjs';
import {
  SUPER_LEGEND_IDS,
  isSuperLegend,
  buildSuperLegendBig,
  buildSuperLegendBigBack,
  buildSuperLegendHD,
  buildSuperLegendHDBack,
  buildSuperLegendSmall,
} from './super_legends.mjs';

const D = 96;
// ── 도형 (설계 좌표) ───────────────────────────────────
const ell = (cx, cy, rx, ry, rot = 0) => (x, y) => { const c = Math.cos(rot), s = Math.sin(rot), dx = x - cx, dy = y - cy; const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry; return u * u + v * v <= 1; };
const poly = (pts) => (x, y) => { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
const cap = (x1, y1, x2, y2, r1, r2) => (x, y) => { const vx = x2 - x1, vy = y2 - y1, L = vx * vx + vy * vy || 1; const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / L)); return Math.hypot(x - x1 - t * vx, y - y1 - t * vy) <= r1 + (r2 - r1) * t; };
const chain = (pts, r0, r1) => { const n = pts.length - 1; const parts = []; for (let i = 0; i < n; i++) parts.push(cap(...pts[i], ...pts[i + 1], r0 + (r1 - r0) * (i / n), r0 + (r1 - r0) * ((i + 1) / n))); return (x, y) => parts.some((f) => f(x, y)); };
const any = (...fs) => (x, y) => fs.some((f) => f(x, y));
const move = (f, dx, dy) => (x, y) => f(x - dx, y - dy);

/** 96px 기준 배율 (고해상도에서 선 · 점 · 외곽선 굵기를 맞춤) */
const SC = (N) => Math.max(1, N / D);
const sstep = (e0, e1, v) => { const q = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return q * q * (3 - 2 * q); };
/** 분리형 상자 흐림 (두 번 = 삼각 흐림) */
function blurMask(src, N, r) {
  r = Math.max(1, Math.round(r));
  let a = src, b = new Float32Array(N * N);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < N; y++) { let acc = 0; const row = y * N; for (let x = -r; x <= r; x++) acc += a[row + Math.min(N - 1, Math.max(0, x))]; for (let x = 0; x < N; x++) { b[row + x] = acc / (2 * r + 1); acc += a[row + Math.min(N - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; } }
    const c = new Float32Array(N * N);
    for (let x = 0; x < N; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += b[Math.min(N - 1, Math.max(0, y)) * N + x]; for (let y = 0; y < N; y++) { c[y * N + x] = acc / (2 * r + 1); acc += b[Math.min(N - 1, y + r + 1) * N + x] - b[Math.max(0, y - r) * N + x]; } }
    a = c;
  }
  return a;
}
/** 고해상도 부위 칠하기: 가장자리 안티에일리어싱 + 매끄러운 볼륨(왼쪽 위 빛 · 오른쪽 아래 그림자) + 광택 */
function paintHi(t, N, shape, pal, band, rimGlow) {
  const k = D / N, sc = SC(N), SS = 3;
  // 3×3 표본으로 덮인 비율(가장자리 부드럽게)
  const cov = new Float32Array(N * N); let any = false;
  let x0 = N, y0 = N, x1 = -1, y1 = -1;
  const step = Math.max(1, Math.floor(sc));
  // 거친 탐색으로 범위 찾기
  for (let y = 0; y < N; y += step) for (let x = 0; x < N; x += step) if (shape((x + 0.5) * k, (y + 0.5) * k)) { any = true; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  if (!any) return;
  x0 = Math.max(0, x0 - step * 2); y0 = Math.max(0, y0 - step * 2); x1 = Math.min(N - 1, x1 + step * 2); y1 = Math.min(N - 1, y1 + step * 2);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let n = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) if (shape((x + (i + 0.5) / SS) * k, (y + (j + 0.5) / SS) * k)) n++;
    cov[y * N + x] = n / (SS * SS);
  }
  const near = blurMask(cov, N, 1.4 * sc), far = blurMask(cov, N, 5 * sc);
  const deep = darken(pal[0], 0.22), hiC = pal[3] ?? pal[2];
  const w = 2 * sc;
  const at = (x, y) => x >= 0 && y >= 0 && x < N && y < N && cov[y * N + x] >= 0.5;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * N + x, cv = cov[i];
    if (cv <= 0) continue;
    // 예전 5단 규칙으로 '어느 단계인지' (band 콜백 호환)
    let dc = pal[1];
    if (!at(x + sc, y + sc)) dc = deep;
    else if (!at(x + w, y + w) || !at(x + w, y) || !at(x, y + w)) dc = pal[0];
    else if (!at(x - sc, y - sc)) dc = hiC;
    else if (!at(x - w - sc, y - w - sc) || !at(x - w, y)) dc = pal[2];
    const bandC = band ? band(x * k, y * k, dc) : null;
    let c = bandC && dc === pal[1] ? rgba(bandC) : rgba(pal[1]);
    // 큰 볼륨: 넓게 흐린 마스크의 기울기 → 면이 바라보는 쪽
    const gx = far[Math.min(N * N - 1, i + 1)] - far[Math.max(0, i - 1)], gy = far[Math.min(N * N - 1, i + N)] - far[Math.max(0, i - N)];
    const gl = Math.hypot(gx, gy) + 1e-6, br = -(gx + gy) / (gl * Math.SQRT2); // +면 오른쪽 아래 · -면 왼쪽 위
    const edgeFar = 1 - sstep(0.55, 0.95, far[i]);
    if (br > 0) c = mix(c, pal[0], Math.min(0.62, br * edgeFar * 0.85));
    else c = mix(c, pal[2], Math.min(0.55, -br * edgeFar * 0.8));
    // 가장자리 림: 오른쪽 아래는 짙은 그림자, 왼쪽 위는 밝은 빛 테두리
    const hx = near[Math.min(N * N - 1, i + 1)] - near[Math.max(0, i - 1)], hy = near[Math.min(N * N - 1, i + N)] - near[Math.max(0, i - N)];
    const hl = Math.hypot(hx, hy) + 1e-6, br2 = -(hx + hy) / (hl * Math.SQRT2);
    const edgeNear = 1 - sstep(0.5, 0.9, near[i]);
    if (br2 > 0.15) c = mix(c, deep, Math.min(0.8, (br2 - 0.15) * edgeNear * 1.3));
    else if (br2 < -0.15) c = mix(c, hiC, Math.min(0.7, (-br2 - 0.15) * edgeNear * 1.1));
    const vy = (y - y0) / Math.max(1, y1 - y0);
    c = vy > 0.55 ? mix(c, pal[0], (vy - 0.55) * 0.45) : mix(c, pal[2], (0.55 - vy) * 0.22);
    // 다른 단계 band (예: 날개 끝 색 바꿈)
    if (bandC && dc !== pal[1]) c = mix(c, rgba(bandC), 0.75);
    if (rimGlow) c = mix(c, rimGlow, 0.5 * edgeNear);
    const a = Math.round(255 * cv);
    if (a >= 255) t.put(x, y, [c[0], c[1], c[2], 255]);
    else t.set(x, y, [c[0], c[1], c[2], a]);
  }
}
/** 부위 하나를 그림: 마스크 → 5단 볼륨 음영 + 선택적 발광 림 (빛은 왼쪽 위) */
function paint(t, N, shape, pal, { band = null, rimGlow = null } = {}) {
  if (N > D) return paintHi(t, N, shape, pal, band, rimGlow);
  const k = D / N, m = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (shape((x + 0.5) * k, (y + 0.5) * k)) m[y * N + x] = 1;
  const at = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y * N + x];
  const w = N >= 64 ? 2 : 1;
  const deep = darken(pal[0], 0.22);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!m[y * N + x]) continue;
    let c = pal[1];
    const edgeBR1 = !at(x + 1, y + 1);
    const edgeBR2 = !at(x + w, y + w) || !at(x + w, y) || !at(x, y + w);
    const edgeTL1 = !at(x - 1, y - 1);
    const edgeTL2 = !at(x - w - 1, y - w - 1) || !at(x - w, y);
    if (edgeBR1) c = deep;
    else if (edgeBR2) c = pal[0];
    else if (edgeTL1) c = pal[3] ?? pal[2];
    else if (edgeTL2) c = pal[2];
    if (rimGlow && (!at(x + 1, y) || !at(x - 1, y) || !at(x, y - 1) || !at(x, y + 1))) {
      c = mix(c, rimGlow, 0.42);
    }
    if (band) c = band(x * k, y * k, c) ?? c;
    t.put(x, y, rgba(c));
  }
}

/** 외곽선: 96px 이하는 1px sel-out, 고해상도는 굵기 비례 부드러운 외곽선 */
function olAt(t, N, base, k) { if (N > D) t.outlineSoft(base, k, 0.95 * SC(N)); else t.outline(base, k); }
/** 전설 전용 4프레임 위상(0..3) → 부드러운 호흡/아우라 파동 */
function wave(f) { return Math.sin((f * Math.PI) / 2); }
function pulse(f) { return 0.5 + 0.5 * Math.cos((f * Math.PI) / 2); }

/** 전설 공통: 어두운 윤곽선 바깥으로 2단 발광 아우라 테두리 + 후광 + 에너지 기운 합성 */
const AURA_SPEC = {
  byeolmuri: { core: '#5ee8ff', outer: '#3a46c8', accent: '#ffe58a', rays: 8, style: 'star', cy: 48 },
  onnuri:    { core: '#fff6c8', outer: '#e0a8ff', accent: '#ffd65a', rays: 12, style: 'divine', cy: 48 },
  stella:    { core: '#ffb0ec', outer: '#6a52d8', accent: '#8aecff', rays: 8, style: 'aurora', cy: 48 },
  haerang:   { core: '#6ef0ff', outer: '#1458b8', accent: '#ffe878', rays: 8, style: 'abyss', cy: 50 },
  hwaryun:   { core: '#ffae38', outer: '#d8280a', accent: '#fff4b0', rays: 10, style: 'flame', cy: 48 },
  hwiram:    { core: '#b6ecff', outer: '#2468a8', accent: '#ffe14a', rays: 8, style: 'storm', cy: 48 },
  narin:     { core: '#ffc2e6', outer: '#a848c0', accent: '#fff4b0', rays: 8, style: 'moon', cy: 48 },
  banseok:   { core: '#ffd050', outer: '#8a4c10', accent: '#fff4c0', rays: 6, style: 'quake', cy: 56 },
  cheongyeop:{ core: '#a8f888', outer: '#247a3a', accent: '#ffe08a', rays: 8, style: 'forest', cy: 50 },
  // 준전설 2종: 초전설보다 날렵하고 일반 루미보다 웅장한 전용 영수/심연룡 아우라
  mirim:     { core: '#86ffd4', outer: '#1d8a64', accent: '#fff08a', rays: 6, style: 'forest', cy: 48 },
  nyxion:    { core: '#d884ff', outer: '#3a1a7a', accent: '#70e8ff', rays: 8, style: 'abyss', cy: 48 },
};

function applyLegendAura(id, bodyImg, N, f) {
  const spec = AURA_SPEC[id];
  if (!spec || N < 64) return bodyImg;
  const out = new Img(N, N);
  const k = N / D;
  const cx = 48 * k, cy = spec.cy * k;
  const p = pulse(f), wv = wave(f);

  // 1) 뒤쪽 방사형 아우라 후광 + 광선 + 신성한 링
  const maxR = 45 * k;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x - cx, dy = y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) continue;
    const nr = dist / maxR;
    const ang = Math.atan2(dy, dx) + f * 0.22;
    const ray = Math.pow(0.5 + 0.5 * Math.cos(ang * spec.rays), 4);
    const halo = Math.pow(1 - nr, 2.2) * (0.34 + 0.12 * p);
    const rayAlpha = Math.pow(1 - nr, 1.4) * ray * (0.24 + 0.1 * p);
    // 신성한 링(바깥 원형 파동)
    const ringR = (33 + p * 2.5) * k;
    const ringBand = Math.max(0, 1 - Math.abs(dist - ringR) / (2.0 * k));
    const ringAlpha = ringBand * (0.26 + 0.12 * p) * (0.6 + 0.4 * Math.sin(ang * 4));
    const a = Math.min(0.68, halo + rayAlpha + ringAlpha);
    if (a > 0.025) {
      const col = ringAlpha > halo * 0.7 ? spec.accent : mix(spec.outer, spec.core, Math.min(1, (1 - nr) * 1.2 + ray * 0.5));
      out.set(x, y, withAlpha(col, a));
    }
  }

  // 2) 전설 본체 바깥으로 2픽셀 발광 림 오라 (포스/위압감 핵심)
  if (N > D) {
    // 고해상도: 몸 실루엣을 넓게 흐려 만든 부드러운 기운 (안쪽 밝은 색 → 바깥 짙은 색)
    const sc = SC(N), sil = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) sil[i] = bodyImg.d[i * 4 + 3] / 255;
    const g1 = blurMask(sil, N, 2.2 * sc), g2 = blurMask(sil, N, 6 * sc);
    const cA = rgba(spec.core), cB = rgba(spec.outer);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; if (sil[i] > 0.98) continue;
      const a1 = Math.min(1, g1[i] * 1.6) * (0.5 + 0.15 * p), a2 = Math.min(1, g2[i] * 1.5) * (0.3 + 0.1 * p);
      if (a2 > 0.01) out.set(x, y, [cB[0], cB[1], cB[2], Math.round(255 * a2)]);
      if (a1 > 0.01) out.set(x, y, [cA[0], cA[1], cA[2], Math.round(255 * a1 * 0.85)]);
    }
  } else {
  const rad = 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (bodyImg.alpha(x, y) > 120) continue;
    let bestD = 99;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 === 0 || d2 > rad * rad + 1) continue;
      if (bodyImg.alpha(x + dx, y + dy) > 180 && d2 < bestD) bestD = d2;
    }
    if (bestD <= 1) out.set(x, y, withAlpha(spec.core, 0.72 + 0.18 * p));
    else if (bestD <= 2) out.set(x, y, withAlpha(spec.outer, 0.45 + 0.15 * p));
    else if (bestD <= 5) out.set(x, y, withAlpha(spec.outer, 0.22 + 0.08 * p));
  }
  }

  // 3) 본체 합성
  out.blit(bodyImg, 0, 0);
  if (N > D) bloom(out, bodyImg, N, spec, p);

  // 4) 앞쪽 공전 성광 · 에너지 파편 (전설별 개성)
  const nOrb = spec.style === 'divine' ? 8 : 6;
  for (let i = 0; i < nOrb; i++) {
    const a = (i / nOrb) * Math.PI * 2 + f * 0.45;
    const rx = (34 + (i % 2) * 5) * k, ry = (16 + (i % 2) * 4) * k;
    const ox = cx + Math.cos(a) * rx;
    const oy = cy + Math.sin(a) * ry + wv * 1.5;
    // 뒤쪽 반원은 은은하게, 앞쪽 반원은 선명하게
    if (Math.sin(a) > -0.1) {
      const col = i % 2 === 0 ? spec.accent : spec.core;
      starAt(out, N, ox / k, oy / k, col, i % 2 === (f % 2) ? 2 : 1);
    }
  }
  // 5) 네이티브 픽셀아트(96px)용 반짝이 별가루 · 4프레임 상승 픽셀 입자 + 보석 하이라이트
  if (N <= D) {
    for (let i = 0; i < 14; i++) {
      const bx = Math.round(10 + hash2(i, 7, 91) * 76);
      const by0 = 10 + hash2(i, 3, 91) * 76;
      const yy = Math.round(((by0 - f * 4 - hash2(i, 5, 91) * 3) % 84 + 84) % 84 + 6);
      const col = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? spec.accent : spec.core;
      if (i % 4 === f) {
        starAt(out, N, bx, yy, col, 1);
      } else {
        out.set(bx, yy, withAlpha(col, 0.85));
      }
    }
  }
  if (N > D) {
    // 떠다니는 빛 입자 (프레임마다 위로 흘러감)
    const sc = SC(N);
    for (let i = 0; i < 26; i++) {
      const bx = 8 + hash2(i, 7, 91) * 80, by0 = 10 + hash2(i, 3, 91) * 84;
      const yy = ((by0 - f * 5 - hash2(i, 5, 91) * 3) % 92 + 92) % 92 + 2;
      const fade = Math.sin((yy / 94) * Math.PI);
      const col = i % 3 === 0 ? spec.accent : spec.core, C = rgba(col);
      discAt(out, bx * k, yy * k, (0.6 + hash2(i, 9, 91) * 0.9) * sc * 1.6, [C[0], C[1], C[2], Math.round(70 * fade)], sc);
      discAt(out, bx * k, yy * k, (0.3 + hash2(i, 9, 91) * 0.4) * sc, [255, 255, 255, Math.round(230 * fade)], 0.8);
    }
  }
  return out;
}
/** 빛 번짐: 몸의 밝은 부분(발광 부위 · 반짝이)이 은은하게 퍼짐 */
function bloom(out, body, N, spec, p) {
  const sc = SC(N), lum = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const r = body.d[i * 4], g = body.d[i * 4 + 1], b = body.d[i * 4 + 2], a = body.d[i * 4 + 3] / 255;
    const L = (0.3 * r + 0.55 * g + 0.15 * b) / 255;
    const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    lum[i] = a * Math.max(0, (L - 0.8) / 0.2) * (0.35 + 0.65 * Math.min(1, sat * 2.5));
  }
  const g = blurMask(lum, N, 3.5 * sc), C = rgba(spec.core);
  for (let i = 0; i < N * N; i++) {
    const a = Math.min(0.5, g[i] * (1.1 + 0.3 * p)); if (a < 0.02) continue;
    // 더하기 합성(가산): 밝게만
    const q = i * 4, d = out.d;
    if (d[q + 3] === 0) { d[q] = C[0]; d[q + 1] = C[1]; d[q + 2] = C[2]; d[q + 3] = Math.round(255 * a * 0.7); continue; }
    d[q] = Math.min(255, d[q] + C[0] * a * 0.55); d[q + 1] = Math.min(255, d[q + 1] + C[1] * a * 0.55); d[q + 2] = Math.min(255, d[q + 2] + C[2] * a * 0.55);
  }
}
/** 굵기 있는 선 (설계 좌표) */
function stroke(t, N, pts, c, wd = 1) {
  const k = N / D;
  if (N > D) {
    const r = (wd * SC(N)) / 2 + 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * k) + 1;
      for (let j = 0; j <= n; j++) {
        const cx = (x1 + ((x2 - x1) * j) / n) * k, cy = (y1 + ((y2 - y1) * j) / n) * k;
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > r) continue;
          const a = Math.min(1, r - d + 0.2); const C = rgba(c);
          if (a >= 1) t.put(x, y, C); else t.set(x, y, [C[0], C[1], C[2], Math.round(C[3] * a)]);
        }
      }
    }
    return;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * k * 2) + 1;
    for (let j = 0; j <= n; j++) {
      const x = (x1 + ((x2 - x1) * j) / n) * k, y = (y1 + ((y2 - y1) * j) / n) * k;
      for (let a = 0; a < wd; a++) for (let b = 0; b < wd; b++) t.put(Math.floor(x) + a, Math.floor(y) + b, rgba(c));
    }
  }
}
/** 부드러운 원 (고해상도 점 · 반짝이) */
const discAt = (t, cx, cy, r, c, soft = 1) => { const C = rgba(c); for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); const a = Math.max(0, Math.min(1, (r - d) / soft + 0.5)); if (a > 0) t.set(x, y, [C[0], C[1], C[2], Math.round(C[3] * a)]); } };
const dotAt = (t, N, x, y, c, r = 0) => { if (N > D) { const k = N / D; discAt(t, x * k, y * k, (r + 0.6) * SC(N), c); return; } dotAtLo(t, N, x, y, c, r); };
const dotAtLo = (t, N, x, y, c, r = 0) => { const k = N / D, X = Math.floor(x * k), Y = Math.floor(y * k); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 0.5) t.put(X + i, Y + j, rgba(c)); };
/** 고해상도 반짝이: 네 갈래 빛줄기 + 빛 번짐 + 흰 중심 */
const starAtHi = (t, N, x, y, c, s) => {
  const k = N / D, sc = SC(N), X = x * k, Y = y * k, L = (s + 1.2) * sc * 1.6, C = rgba(c);
  discAt(t, X, Y, L * 0.55, [C[0], C[1], C[2], 70], L * 0.4);
  for (let i = -L; i <= L; i += 0.5) {
    const f = 1 - Math.abs(i) / L, wdt = Math.max(0.35, f * sc * 0.55);
    discAt(t, X + i, Y, wdt, [C[0], C[1], C[2], Math.round(255 * f)], 0.8);
    discAt(t, X, Y + i, wdt, [C[0], C[1], C[2], Math.round(255 * f)], 0.8);
  }
  discAt(t, X, Y, sc * 0.75, '#ffffff', 0.8);
};
const starAt = (t, N, x, y, c, s = 1) => { if (N > D) return starAtHi(t, N, x, y, c, s); starAtLo(t, N, x, y, c, s); };
const starAtLo = (t, N, x, y, c, s = 1) => { const k = N / D, X = Math.floor(x * k), Y = Math.floor(y * k); t.put(X, Y, rgba('#ffffff')); for (let i = 1; i <= s; i++) for (const [dx, dy] of [[i, 0], [-i, 0], [0, i], [0, -i]]) t.put(X + dx, Y + dy, rgba(c)); };

// ── 별무리 (전설 · 빛) ─────────────────────────────────
const NIGHT = ['#141a4a', '#232c6e', '#3a4aa0', '#6a80d8'];
const NIGHT_FAR = ['#0c1032', '#161d52', '#24307a', '#3a4aa0'];
const CRYSTAL = ['#1f6a98', '#3ab4e0', '#8aecff', '#ffffff'];
const GOLD = ['#8a5a1a', '#d09a2a', '#ffd65a', '#fff6c0'];
function byeolmuri(N, f) {
  const t = new Img(N, N), up = f ? -2 : 0;
  // 먼 날개 (성좌 조각)
  // 어깨에서 부채꼴로 뻗은 날카로운 조각 날개
  const shard = (ox, oy, ang, len, wd) => { const a = ang * Math.PI / 180, c = Math.cos(a), s2 = Math.sin(a), px = -s2, py = c; return poly([[ox + px * wd, oy + py * wd], [ox + c * len * 0.72 + px * wd * 0.9, oy + s2 * len * 0.72 + py * wd * 0.9], [ox + c * len, oy + s2 * len + up], [ox - px * wd * 0.4, oy - py * wd * 0.4]]); };
  const farWing = any(...[-62, -44, -27, -10].map((a, i) => shard(60, 48, a, 46 - i * 4, 5)));
  paint(t, N, farWing, NIGHT_FAR);
  // 꼬리 (별 끝)
  paint(t, N, chain([[66, 62], [80, 71], [90, 63], [92, 50]], 6, 2), NIGHT);
  // 먼 다리
  paint(t, N, any(cap(70, 62, 75, 78, 7, 4), cap(75, 78, 73, 90, 4, 3)), NIGHT_FAR);
  paint(t, N, any(cap(45, 64, 43, 78, 5, 3.5), cap(43, 78, 41, 90, 3.5, 3)), NIGHT_FAR);
  // 몸통 · 가슴 갑옷
  paint(t, N, ell(56, 58, 20, 13, -0.15), NIGHT);
  paint(t, N, ell(42, 54, 10, 12, 0.2), ['#2a3478', '#3e4ea8', '#5e74d0', '#9ab0f4']);
  // 가까운 다리 (수정 발톱)
  paint(t, N, any(cap(60, 64, 64, 80, 8, 4.5), cap(64, 80, 60, 91, 4.5, 3.5)), NIGHT);
  paint(t, N, any(cap(36, 62, 32, 78, 6, 4), cap(32, 78, 30, 91, 4, 3.5)), NIGHT);
  for (const [x, y] of [[26, 92], [56, 92], [37, 92], [69, 91]]) paint(t, N, poly([[x, y - 3], [x + 4, y - 3], [x + 2, y + 1]]), CRYSTAL);
  // 목 · 머리
  paint(t, N, cap(42, 50, 32, 29, 9, 6), NIGHT);
  paint(t, N, poly([[20, 18], [34, 15], [41, 23], [37, 32], [22, 34], [10, 31], [7, 26]]), ['#1a2260', '#2e3a8a', '#4a5ec0', '#8aa0f0']);
  // 가까운 날개 (앞쪽, 더 밝게)
  const nearWing = any(...[-88, -74, -59, -44, -30].map((a, i) => shard(54, 48, a, 50 - i * 3, 5.5)));
  paint(t, N, nearWing, ['#1c2672', '#2e3e9e', '#4a62cc', '#90a8f4'], { band: (x, y, c) => (c === '#90a8f4' || c === '#4a62cc' ? (f ? '#9af0ff' : '#5ee8ff') : null) });
  // 목덜미 수정 갈기
  paint(t, N, any(poly([[40, 34], [48, 26], [44, 38]]), poly([[43, 40], [52, 33], [47, 44]]), poly([[46, 46], [56, 40], [50, 49]])), CRYSTAL);
  // 아래턱 (강한 턱선)
  paint(t, N, poly([[11, 31], [24, 33], [30, 38], [18, 37]]), ['#141a4a', '#232c6e', '#3a4aa0', '#6a80d8']);
  // 별빛 수정 뿔 (왕관)
  const crys = any(poly([[29, 17], [36, 0 + up], [39, 1 + up], [34, 19]]), poly([[34, 18], [48, 5 + up], [50, 8 + up], [37, 22]]), poly([[25, 17], [22, 4 + up], [26, 3 + up], [29, 17]]), poly([[40, 9 + up], [45, 0 + up], [47, 2 + up], [42, 11 + up]]));
  paint(t, N, crys, f ? ['#2a7ab0', '#4ad0f0', '#b0f6ff', '#ffffff'] : CRYSTAL);
  // 외곽선
  olAt(t, N, '#06081c', 0.72);
  // 세부: 성좌 선 · 별 · 눈 · 가슴 별 보석 · 목 줄무늬
  const big = N >= 64;
  if (big) {
    stroke(t, N, [[48, 54], [56, 51], [64, 56], [71, 53], [76, 58]], '#5ee8ff');
    for (const [x, y] of [[48, 54], [56, 51], [64, 56], [71, 53], [76, 58]]) dotAt(t, N, x, y, '#ffffff', 1);
    stroke(t, N, [[38, 44], [33, 33], [28, 27]], '#5ee8ff');
    stroke(t, N, [[12, 29], [22, 30], [32, 28]], '#5ee8ff');
    for (let i = 0; i < 26; i++) { const x = 56 + hash2(i, 1, 7) * 38, y = 4 + hash2(i, 2, 7) * 48; if (farWing(x, y - up) || nearWing(x, y - up)) dotAt(t, N, x, y, hash2(i, 3, 7) < 0.25 ? '#ffe58a' : '#ffffff'); }
    starAt(t, N, 92, 48, '#ffe58a', 2);
  }
  // 가슴 보석
  paint(t, N, poly([[42, 47], [45, 52], [42, 58], [39, 52]]), f ? ['#c08a1a', '#ffd65a', '#fff6c0', '#ffffff'] : GOLD);
  // 눈 (빛나는 시안)
  stroke(t, N, [[19, 22], [26, 21]], f ? '#ffffff' : '#8aecff', big ? 2 : 1);
  return t;
}

// ── 온누리 (환상 · 노말) ───────────────────────────────
const PEARL = ['#b8ac98', '#e8e0d0', '#fbf6ec', '#ffffff'];
const PEARL_D = ['#9a8e7a', '#cfc6b4', '#ece4d4', '#fbf6ec'];
const LEAF = ['#2a7a4a', '#4fb86a', '#9ae8a0', '#e0ffe0'];
const ORBS = ['#a8a090', '#5fae4a', '#3f8fc8', '#e8642e', '#b8864a', '#7ab8d8', '#e0b830'];
function onnuri(N, f) {
  const t = new Img(N, N), bob = f ? -1 : 0;
  // 일곱 속성 구슬 후광 (등 뒤로 반원)
  const orbPos = ORBS.map((_, i) => { const a = (-128 + i * 25) * (Math.PI / 180); return [60 + Math.cos(a) * 31, 50 + Math.sin(a) * 31 + bob]; });
  if (N >= 64) for (let i = 0; i < orbPos.length - 1; i++) stroke(t, N, [orbPos[i], orbPos[i + 1]], '#ffe58a');
  // 먼 날개 (빛의 잎)
  const vein = (x, y, c) => (Math.floor((x * 0.9 + y) / 3) % 4 === 0 ? mix(c, '#ffd0f0', 0.35) : null);
  for (const [r, l] of [[-0.45, 22], [-0.7, 25], [-0.95, 22]]) paint(t, N, ell(58 + Math.cos(r) * l * 0.55, 34 + Math.sin(r) * l * 0.9 + bob, l, 6.5, r), PEARL_D, { band: vein });
  // 뱀처럼 휘감긴 몸 (진주빛 비늘)
  const body = chain([[44, 46 + bob], [52, 57 + bob], [54, 67 + bob], [45, 75 + bob], [35, 81 + bob], [41, 89 + bob], [57, 91 + bob], [71, 85 + bob], [81, 75 + bob]], 10, 3);
  paint(t, N, body, PEARL, { band: (x, y, c) => (c === PEARL[1] && (x + y) % 11 < 1 ? '#f4e4c8' : null) });
  // 꼬리 끝: 새싹 불꽃
  paint(t, N, poly([[79, 76 + bob], [93, 62 + bob], [90, 72 + bob], [96, 71 + bob], [86, 82 + bob]]), LEAF);
  // 앞발 (금빛 발톱)
  paint(t, N, any(cap(43, 57 + bob, 35, 63 + bob, 3.2, 2.4), cap(48, 60 + bob, 42, 68 + bob, 3, 2.2)), PEARL);
  for (const [x, y] of [[32, 63], [39, 69]]) paint(t, N, ell(x, y + bob, 2.4, 2), GOLD);
  // 가까운 날개
  for (const [r, l] of [[-0.85, 26], [-1.1, 29], [-1.35, 25], [-1.6, 20]]) paint(t, N, ell(50 + Math.cos(r) * l * 0.62, 38 + Math.sin(r) * l * 0.95 + bob, l, 6.5, r), PEARL, { band: vein });
  // 목 · 머리 · 금빛 갈기
  paint(t, N, cap(44, 46 + bob, 37, 26 + bob, 7, 5), PEARL);
  paint(t, N, poly([[40, 14 + bob], [58, 9 + bob], [64, 16 + bob], [52, 21 + bob], [45, 23 + bob]]), GOLD);
  paint(t, N, poly([[25, 18 + bob], [38, 14 + bob], [46, 20 + bob], [44, 28 + bob], [33, 32 + bob], [21, 30 + bob], [13, 26 + bob], [15, 22 + bob]]), PEARL);
  // 새싹 금관 (가지 뿔)
  const crown = any(cap(34, 15 + bob, 30, 2 + bob, 1.6, 1), cap(31, 7 + bob, 24, 3 + bob, 1.2, 0.8), cap(40, 15 + bob, 46, 1 + bob, 1.6, 1), cap(44, 6 + bob, 52, 3 + bob, 1.2, 0.8));
  paint(t, N, crown, GOLD);
  for (const [x, y] of [[30, 2], [24, 3], [46, 1], [52, 3]]) paint(t, N, ell(x, y + bob, 2.6, 1.8), LEAF);
  // 구슬
  orbPos.forEach(([x, y], i) => paint(t, N, ell(x, y, 4.6, 4.6), [mix(ORBS[i], '#000000', 0.35), ORBS[i], mix(ORBS[i], '#ffffff', 0.45), '#ffffff']));
  olAt(t, N, '#2a2018', 0.7);
  // 세부: 씨앗 심장 · 금띠 · 눈
  paint(t, N, ell(45, 51 + bob, 4.4, 5.6), f ? ['#2f8a5a', '#7ae0a0', '#d8ffe0', '#ffffff'] : ['#8a6a1a', '#e0c040', '#fff0a0', '#ffffff']);
  if (N >= 64) {
    for (const [x, y] of [[53, 62], [46, 76], [44, 88], [66, 88]]) stroke(t, N, [[x - 4, y - 3 + bob], [x + 4, y + 3 + bob]], '#e0b040', 2);
    stroke(t, N, [[34, 22 + bob], [40, 24 + bob]], '#e0b040');
    for (let i = 0; i < 10; i++) dotAt(t, N, 20 + hash2(i, 4, 9) * 70, 6 + hash2(i, 5, 9) * 50 + bob, '#ffffff');
  }
  dotAt(t, N, 27, 22 + bob, '#ff5a9a', N >= 64 ? 1 : 0);
  return t;
}


// ── 스텔라 (전설 · 빛): 별의 요람에서 잠든 별빛 사슴 — 수정 뿔 · 은하수 갈기 · 혜성 꼬리 ──
const MOON = ['#8a92c8', '#c8d0f4', '#f0f2ff', '#ffffff'];
const MOON_D = ['#6a70a8', '#a0a8dc', '#d0d6f8', '#f0f2ff'];
const MILKY = ['#3a2a7a', '#6a52c8', '#b08af0', '#f0d8ff'];
const ROSE = ['#a83a78', '#f07ab0', '#ffc0dc', '#ffffff'];
function stella(N, f) {
  const t = new Img(N, N), bob = f ? -1.5 : 0;
  // 혜성 꼬리 (등 뒤로 길게 흐르는 세 갈래 빛)
  for (const [dy, len, pal] of [[-6, 34, MILKY], [0, 40, ROSE], [7, 30, MILKY]]) paint(t, N, chain([[66, 56 + bob], [78, 50 + dy + bob], [88, 40 + dy * 1.4 + bob], [94 - (40 - len) * 0.3, 26 + dy * 1.8 + bob]], 5, 1.2), pal);
  // 먼 다리
  paint(t, N, any(cap(60, 62 + bob, 63, 78, 4, 3), cap(63, 78, 62, 91, 3, 2.4)), MOON_D);
  paint(t, N, any(cap(40, 62 + bob, 37, 78, 4, 3), cap(37, 78, 38, 91, 3, 2.4)), MOON_D);
  // 몸통
  paint(t, N, ell(52, 58 + bob, 19, 12.5), MOON, { band: (x, y, c) => (c === MOON[1] && y > 62 + bob ? MOON[2] : null) });
  // 가까운 다리 (별빛 발굽)
  paint(t, N, any(cap(66, 64 + bob, 70, 79, 4.4, 3.2), cap(70, 79, 69, 91, 3.2, 2.6)), MOON);
  paint(t, N, any(cap(45, 65 + bob, 45, 79, 4.4, 3.2), cap(45, 79, 46, 91, 3.2, 2.6)), MOON);
  for (const [x, y] of [[69, 92], [46, 92], [62, 92], [38, 92]]) paint(t, N, ell(x, y, 3.2, 2), GOLD);
  // 목 · 머리
  paint(t, N, cap(40, 52 + bob, 30, 30 + bob, 8, 6), MOON);
  paint(t, N, any(ell(26, 26 + bob, 10, 8.5), cap(22, 28 + bob, 12, 33 + bob, 5.5, 3.6)), MOON);
  // 귀
  paint(t, N, poly([[30, 20 + bob], [40, 9 + bob], [38, 22 + bob]]), MOON); paint(t, N, poly([[32, 19 + bob], [38, 13 + bob], [37, 21 + bob]]), ROSE);
  // 은하수 갈기 (목덜미에서 등까지)
  paint(t, N, chain([[33, 18 + bob], [42, 26 + bob], [48, 40 + bob], [58, 46 + bob], [68, 50 + bob]], 6.5, 3), MILKY, { band: (x, y, c) => ((Math.floor(x * 1.3 + y) % 9) === 0 ? '#ffffff' : null) });
  // 수정 뿔 (가지 두 쌍)
  const horn = any(cap(27, 19 + bob, 20, 2 + bob, 2, 0.9), cap(23, 10 + bob, 14, 5 + bob, 1.5, 0.7), cap(31, 18 + bob, 33, 1 + bob, 2, 0.9), cap(32, 9 + bob, 41, 3 + bob, 1.5, 0.7));
  paint(t, N, horn, CRYSTAL);
  olAt(t, N, '#1c1838', 0.75);
  // 세부: 이마의 별 · 눈 · 몸의 별자리
  starAt(t, N, 27, 19 + bob, '#ffd65a', N >= 64 ? 2 : 1);
  dotAt(t, N, 21, 26 + bob, '#3a2a8a', N >= 64 ? 1 : 0); if (N >= 64) dotAt(t, N, 20.4, 25.2 + bob, '#ffffff');
  dotAt(t, N, 12, 33 + bob, '#f07ab0');
  if (N >= 64) {
    const cons = [[44, 56], [52, 52], [60, 57], [56, 64], [48, 63]];
    for (let i = 0; i < cons.length; i++) { const a = cons[i], b = cons[(i + 1) % cons.length]; stroke(t, N, [[a[0], a[1] + bob], [b[0], b[1] + bob]], f ? '#d8c8ff' : '#b0a8e8'); }
    for (const [x, y] of cons) starAt(t, N, x, y + bob, f ? '#fff4b0' : '#ffd65a');
    for (let i = 0; i < 9; i++) dotAt(t, N, 70 + hash2(i, 2, 5) * 24, 20 + hash2(i, 3, 5) * 40 + bob, i % 2 === f ? '#ffffff' : '#ffc0dc');
  }
  return t;
}

// ── 해랑 (전설 · 물): 해신의 바다를 지키는 심해 해룡 — 산호 금관 · 옥빛 지느러미 날개 · 진주 코어 ──
const ABYSS = ['#0a2a5e', '#15509a', '#2684d4', '#6ec4ff'];
const ABYSS_D = ['#071b3e', '#0d3670', '#185ba4', '#3b92de'];
const AQUA_FIN = ['#0e6a82', '#1fa8c4', '#6ef0ff', '#e4ffff'];
const CORAL = ['#982a46', '#e65878', '#ff98b0', '#ffe4ec'];
function haerang(N, f) {
  const t = new Img(N, N), bob = f ? -1.8 : 0;
  // 먼 지느러미 날개 (푸른 파도깃)
  const fin = (ox, oy, ang, len, wd) => {
    const a = ang * Math.PI / 180, c = Math.cos(a), s2 = Math.sin(a), px = -s2, py = c;
    return poly([
      [ox + px * wd * 0.7, oy + py * wd * 0.7],
      [ox + c * len * 0.65 + px * wd, oy + s2 * len * 0.65 + py * wd + bob],
      [ox + c * len, oy + s2 * len + bob * 1.3],
      [ox - px * wd * 0.5, oy - py * wd * 0.5],
    ]);
  };
  const farFin = any(...[-66, -46, -24].map((a, i) => fin(56, 48, a, 42 - i * 4, 5.5)));
  paint(t, N, farFin, ABYSS_D);
  // 유려하게 굽이치는 해룡의 몸통과 꼬리
  const body = chain([
    [34, 42 + bob], [42, 54 + bob], [54, 62 + bob], [66, 70 + bob],
    [76, 80 + bob], [66, 89 + bob], [50, 90 + bob], [36, 83 + bob],
  ], 10.5, 4.2);
  paint(t, N, body, ABYSS, { band: (x, y, c) => (c === ABYSS[1] && Math.floor(x * 0.6 + y * 0.8) % 9 === 0 ? '#50c8f0' : null) });
  // 꼬리 끝 부채꼴 파도 지느러미
  paint(t, N, any(
    poly([[35, 82 + bob], [16, 74 + bob], [22, 86 + bob], [36, 87 + bob]]),
    poly([[34, 84 + bob], [19, 92 + bob], [30, 94 + bob], [41, 88 + bob]]),
  ), AQUA_FIN);
  // 가까운 지느러미 날개 (반투명 청록 발광)
  const nearFin = any(...[-92, -74, -56, -38].map((a, i) => fin(48, 48, a, 46 - i * 3, 6)));
  paint(t, N, nearFin, AQUA_FIN, { band: (x, y, c) => (c === AQUA_FIN[2] && f ? '#ffffff' : null) });
  // 배 비늘 (밝은 진주빛)
  paint(t, N, ell(44, 58 + bob, 9.5, 11.5, 0.35), ['#7ec8e8', '#b6ecff', '#e4fbff', '#ffffff']);
  // 목 · 머리
  paint(t, N, cap(38, 46 + bob, 30, 26 + bob, 8.2, 6.2), ABYSS);
  paint(t, N, poly([
    [18, 17 + bob], [33, 14 + bob], [40, 22 + bob], [37, 32 + bob],
    [22, 34 + bob], [10, 30 + bob], [9, 24 + bob],
  ]), ABYSS);
  // 산호 + 황금 삼지창 왕관
  paint(t, N, any(
    poly([[26, 16 + bob], [22, 3 + bob], [27, 4 + bob], [30, 15 + bob]]),
    poly([[31, 15 + bob], [35, 1 + bob], [39, 3 + bob], [35, 16 + bob]]),
    poly([[36, 17 + bob], [46, 6 + bob], [49, 10 + bob], [39, 20 + bob]]),
  ), CORAL);
  paint(t, N, poly([[27, 15 + bob], [33, 12 + bob], [38, 16 + bob], [33, 19 + bob]]), GOLD);
  // 등줄기 물결 갈기
  paint(t, N, chain([[38, 22 + bob], [46, 36 + bob], [58, 54 + bob], [72, 72 + bob]], 4.2, 2.2), AQUA_FIN);
  olAt(t, N, '#051430', 0.72);
  // 가슴 진주 코어 + 눈 + 물보라 반짝임
  paint(t, N, ell(42, 53 + bob, 4.6, 5.2), f ? ['#2298c8', '#78f4ff', '#e0ffff', '#ffffff'] : ['#b07818', '#ffd85a', '#fff6c0', '#ffffff']);
  const big = N >= 64;
  stroke(t, N, [[17, 22 + bob], [24, 21 + bob]], f ? '#ffffff' : '#ffe878', big ? 2 : 1);
  if (big) {
    stroke(t, N, [[48, 56 + bob], [58, 64 + bob], [68, 72 + bob]], '#8cf4ff');
    for (let i = 0; i < 16; i++) {
      const x = 14 + hash2(i, 6, 19) * 74, y = 10 + hash2(i, 7, 19) * 76 + bob;
      if (i % 3 === 0) starAt(t, N, x, y, '#8cf4ff', 1);
      else dotAt(t, N, x, y, i % 2 === f ? '#ffffff' : '#6ef0ff');
    }
  }
  return t;
}

// ── 화륜 (전설 · 불): 불꽃산 화구의 불새 — 불꽃 깃털 날개 · 용암 심장 · 혜성 꼬리 ──
const FIRE = ['#6a1606', '#b8361a', '#ee7428', '#ffcf68'];
const FIRE_D = ['#4a0e04', '#8a2610', '#c8501c', '#f0943a'];
const FLAME = ['#b8300a', '#f6681c', '#ffb440', '#fff4c0'];
function hwaryun(N, f) {
  const t = new Img(N, N), up = f ? -2 : 0;
  const feather = (ox, oy, ang, len, wd) => { const a = ang * Math.PI / 180, c = Math.cos(a), s2 = Math.sin(a), px = -s2, py = c; return poly([[ox + px * wd, oy + py * wd], [ox + c * len * 0.6 + px * wd * 1.2, oy + s2 * len * 0.6 + py * wd * 1.2 + up], [ox + c * len, oy + s2 * len + up * 1.6], [ox + c * len * 0.7 - px * wd * 0.3, oy + s2 * len * 0.7 - py * wd * 0.3 + up], [ox - px * wd * 0.5, oy - py * wd * 0.5]]); };
  // 먼 날개 (뒤쪽 불꽃 깃)
  const farWing = any(...[-70, -52, -34, -16].map((a, i) => feather(58, 46, a, 44 - i * 3, 5)));
  paint(t, N, farWing, FIRE_D);
  // 혜성 꼬리 (세 갈래 불꽃)
  for (const [dy, pal] of [[-5, FIRE_D], [2, FLAME], [9, FIRE]]) paint(t, N, chain([[64, 62], [76, 66 + dy * 0.5], [86, 74 + dy], [94, 86 + dy * 0.6]], 5, 1.4), pal);
  // 다리 (검은 발톱)
  paint(t, N, any(cap(48, 64, 46, 82, 3.4, 2.4), cap(58, 64, 60, 82, 3.4, 2.4)), FIRE_D);
  for (const x of [44, 58]) paint(t, N, poly([[x - 3, 82], [x + 5, 82], [x + 6, 88], [x - 4, 88]]), ['#1a0a06', '#3a1a10', '#5a2a18', '#7a3a20']);
  // 몸통
  paint(t, N, ell(54, 55, 15, 11, -0.3), FIRE, { band: (x, y, c) => (c === FIRE[1] && y > 58 ? FIRE[2] : null) });
  // 목 · 머리
  paint(t, N, cap(46, 48, 34, 30 + up * 0.5, 7, 5.5), FIRE);
  paint(t, N, ell(30, 26 + up * 0.5, 9, 8), FIRE);
  // 부리 (금빛)
  paint(t, N, poly([[22, 25 + up * 0.5], [12, 29 + up * 0.5], [22, 31 + up * 0.5]]), GOLD);
  // 불꽃 볏 (머리 위로 솟는 세 갈래)
  paint(t, N, any(poly([[28, 19 + up], [24, 4 + up], [31, 15 + up]]), poly([[32, 18 + up], [36, 2 + up], [36, 17 + up]]), poly([[35, 21 + up], [46, 8 + up], [39, 22 + up]])), FLAME);
  // 가까운 날개 (밝은 불꽃 깃, 위로 활짝)
  const nearWing = any(...[-98, -82, -66, -50, -34].map((a, i) => feather(52, 46, a, 48 - i * 2, 5.5)));
  paint(t, N, nearWing, FLAME, { band: (x, y, c) => (c === FLAME[3] && f ? '#ffffff' : null) });
  olAt(t, N, '#2a0802', 0.72);
  // 용암 심장 · 눈 · 불티
  paint(t, N, ell(48, 54, 4.4, 5), f ? ['#c86a10', '#ffd040', '#fff8c0', '#ffffff'] : ['#a8300a', '#ff6a1a', '#ffc860', '#fff4c0']);
  stroke(t, N, [[25, 24 + up * 0.5], [30, 23 + up * 0.5]], f ? '#ffffff' : '#fff27a', N >= 64 ? 2 : 1);
  if (N >= 64) {
    stroke(t, N, [[54, 50], [62, 46], [70, 40]], '#ffe08a');
    for (let i = 0; i < 18; i++) { const x = 40 + hash2(i, 1, 23) * 54, y = 4 + hash2(i, 2, 23) * 60 + up; dotAt(t, N, x, y, i % 3 === f ? '#fff4b0' : '#ff9a3a'); }
  }
  return t;
}

// ── 휘람 (전설 · 바람): 폭풍의 매 — 구름 날개 · 번개 깃 · 소용돌이 꼬리 ──
const STORM = ['#163450', '#2a5e8e', '#5c9ed2', '#c6ecff'];
const STORM_D = ['#0e2238', '#1c4266', '#3a74a8', '#7ab4e0'];
const CLOUD = ['#8aa6be', '#cfe2f2', '#f2f9ff', '#ffffff'];
function hwiram(N, f) {
  const t = new Img(N, N), up = f ? -2 : 0;
  const blade = (ox, oy, ang, len, wd) => { const a = ang * Math.PI / 180, c = Math.cos(a), s2 = Math.sin(a), px = -s2, py = c; return poly([[ox + px * wd, oy + py * wd], [ox + c * len + px * wd * 0.3, oy + s2 * len + py * wd * 0.3 + up], [ox + c * len * 0.9 - px * wd * 0.2, oy + s2 * len * 0.9 + up], [ox - px * wd * 0.6, oy - py * wd * 0.6]]); };
  // 먼 날개 (어두운 폭풍)
  paint(t, N, any(...[-60, -40, -20, 0].map((a, i) => blade(60, 44, a, 40 - i * 3, 5))), STORM_D);
  // 소용돌이 꼬리깃
  paint(t, N, chain([[64, 58], [78, 62], [88, 70], [90, 80], [82, 84]], 6, 2), STORM);
  paint(t, N, chain([[66, 60], [80, 70], [84, 82]], 3, 1.2), CLOUD);
  // 다리 (금 발톱)
  paint(t, N, any(cap(50, 62, 48, 80, 3.2, 2.2), cap(58, 62, 60, 80, 3.2, 2.2)), STORM_D);
  for (const x of [46, 58]) paint(t, N, poly([[x - 2, 80], [x + 5, 80], [x + 6, 86], [x - 3, 86]]), GOLD);
  // 몸통 (흰 가슴깃)
  paint(t, N, ell(55, 52, 14, 11, -0.35), STORM);
  paint(t, N, ell(47, 55, 7, 9, 0.2), CLOUD);
  // 머리 · 부리
  paint(t, N, cap(48, 46, 36, 30 + up * 0.5, 6.5, 5.5), STORM);
  paint(t, N, ell(31, 27 + up * 0.5, 9, 7.5), STORM);
  paint(t, N, poly([[23, 25 + up * 0.5], [13, 30 + up * 0.5], [17, 33 + up * 0.5], [24, 31 + up * 0.5]]), GOLD);
  // 번개 볏
  paint(t, N, poly([[33, 20 + up], [40, 6 + up], [38, 14 + up], [46, 10 + up], [38, 23 + up]]), ['#a8800a', '#ffd02a', '#fff27a', '#ffffff']);
  // 가까운 날개 (구름 깃, 위로 크게)
  paint(t, N, any(...[-104, -86, -68, -50, -32].map((a, i) => blade(54, 44, a, 50 - i * 3, 5.5))), CLOUD, { band: (x, y, c) => (c === CLOUD[1] && (x + y) % 9 < 1 ? '#a8d4f4' : null) });
  olAt(t, N, '#081626', 0.72);
  // 눈 · 번개 무늬 · 바람 줄기
  stroke(t, N, [[25, 26 + up * 0.5], [31, 25 + up * 0.5]], f ? '#ffffff' : '#ffe878', N >= 64 ? 2 : 1);
  if (N >= 64) {
    stroke(t, N, [[60, 48], [64, 54], [61, 55], [66, 62]], '#ffe14a');
    for (let i = 0; i < 6; i++) { const y = 10 + i * 12 + up, x = 70 + hash2(i, 3, 31) * 20; stroke(t, N, [[x, y], [x + 10, y - 2]], i % 2 === f ? '#ffffff' : '#9adcff'); }
  }
  return t;
}

// ── 나린 (전설 · 요정): 꽃별 요정 — 꽃잎 날개 네 장 · 꽃 왕관 · 별 지팡이 꼬리 ──
const FAIRY = ['#9a4482', '#dc78bc', '#ffc2e6', '#ffffff'];
const FAIRY_D = ['#7a3266', '#b85a9a', '#e8a0d0', '#ffd8f0'];
const PETAL = ['#c8609a', '#ff9ccc', '#ffe0f2', '#ffffff'];
const MINT = ['#2a8a6a', '#5ad0a0', '#b0f4d4', '#ffffff'];
function narin(N, f) {
  const t = new Img(N, N), bob = f ? -1.5 : 0;
  // 꽃잎 날개 (뒤 두 장 · 앞 두 장)
  for (const [cx, cy, rx, ry, r] of [[62, 30, 20, 9, -0.9], [66, 50, 17, 8, -0.2]]) paint(t, N, ell(cx, cy + bob, rx, ry, r), FAIRY_D, { band: (x, y, c) => (Math.floor((x + y) / 4) % 5 === 0 ? '#ffe8f6' : null) });
  // 별 꼬리 (리본처럼 휘어짐)
  paint(t, N, chain([[54, 66 + bob], [66, 74 + bob], [80, 76 + bob], [90, 70 + bob]], 3.6, 1.2), MINT);
  paint(t, N, poly([[90, 62 + bob], [92, 68 + bob], [98, 70 + bob], [92, 72 + bob], [90, 78 + bob], [88, 72 + bob], [82, 70 + bob], [88, 68 + bob]]), GOLD);
  // 몸 (꽃봉오리 드레스)
  paint(t, N, poly([[40, 54 + bob], [56, 52 + bob], [64, 78 + bob], [50, 84 + bob], [36, 78 + bob]]), PETAL, { band: (x, y, c) => (c === PETAL[1] && Math.floor(x / 5) % 2 === 0 ? '#ff88c0' : null) });
  paint(t, N, ell(48, 50 + bob, 9, 9), FAIRY);
  // 팔 (가는 잎줄기)
  paint(t, N, any(cap(42, 50 + bob, 32, 58 + bob, 2.2, 1.4), cap(54, 50 + bob, 60, 60 + bob, 2.2, 1.4)), MINT);
  // 머리 (둥근 얼굴 · 귀 끝 잎)
  paint(t, N, ell(44, 32 + bob, 12, 11), FAIRY);
  paint(t, N, any(poly([[33, 28 + bob], [24, 18 + bob], [36, 24 + bob]]), poly([[54, 26 + bob], [62, 15 + bob], [55, 22 + bob]])), MINT);
  // 꽃 왕관
  for (const [x, y, c] of [[36, 21, PETAL], [44, 18, ['#a8800a', '#ffd02a', '#fff27a', '#ffffff']], [52, 21, PETAL]]) paint(t, N, ell(x, y + bob, 4.2, 3.6), c);
  // 앞 꽃잎 날개
  for (const [cx, cy, rx, ry, r] of [[64, 24, 22, 9, -1.15], [68, 44, 19, 8, -0.45]]) paint(t, N, ell(cx, cy + bob, rx, ry, r), PETAL, { band: (x, y, c) => (c === PETAL[2] && f ? '#ffffff' : null) });
  olAt(t, N, '#3a1230', 0.7);
  // 눈 (반짝이는 큰 눈) · 볼 · 꽃가루
  const big = N >= 64;
  for (const x of [39, 49]) { dotAt(t, N, x, 33 + bob, '#5a2a8a', big ? 2 : 0); if (big) dotAt(t, N, x - 0.6, 32 + bob, '#ffffff'); }
  dotAt(t, N, 36, 37 + bob, '#ff7aa8', big ? 1 : 0); dotAt(t, N, 52, 37 + bob, '#ff7aa8', big ? 1 : 0);
  if (big) for (let i = 0; i < 14; i++) { const x = 18 + hash2(i, 4, 41) * 76, y = 6 + hash2(i, 5, 41) * 84 + bob; if (i % 3 === 0) starAt(t, N, x, y, i % 2 === f ? '#fff4b0' : '#ffc2e6', 1); else dotAt(t, N, x, y, '#ffffff'); }
  return t;
}

// ── 반석 (전설 · 땅): 대지의 거북 — 산맥 등껍질 · 수정 봉우리 · 바위 다리 ──
const ROCK = ['#3a2c20', '#6a5440', '#9a805e', '#d0b890'];
const ROCK_D = ['#2a2018', '#4a3a2c', '#6e5a44', '#94805e'];
const MOSS = ['#2a5a2a', '#4a8a3a', '#86bc5a', '#c8ec98'];
const AMBERC = ['#8a4a0a', '#d08a1a', '#ffc850', '#fff4c0'];
function banseok(N, f) {
  const t = new Img(N, N), up = f ? -1 : 0;
  // 먼 다리
  paint(t, N, any(cap(66, 70, 70, 88, 7, 6), cap(36, 72, 34, 88, 6, 5.5)), ROCK_D);
  // 꼬리
  paint(t, N, poly([[78, 70], [92, 76], [80, 78]]), ROCK_D);
  // 등껍질 (산맥)
  const shell = any(ell(56, 62, 30, 16), poly([[30, 58], [40, 34 + up], [48, 46], [56, 26 + up], [64, 44], [74, 32 + up], [84, 58]]));
  paint(t, N, shell, ROCK, { band: (x, y, c) => (c === ROCK[1] && Math.floor((x * 0.7 + y) / 6) % 4 === 0 ? '#5a4634' : null) });
  // 봉우리 눈 · 이끼
  paint(t, N, any(poly([[37, 39 + up], [40, 34 + up], [43, 39 + up]]), poly([[53, 31 + up], [56, 26 + up], [59, 31 + up]]), poly([[71, 37 + up], [74, 32 + up], [77, 37 + up]])), CLOUD);
  paint(t, N, any(ell(46, 70, 10, 3.2), ell(68, 72, 9, 3), ell(58, 60, 6, 2.4)), MOSS);
  // 수정 봉우리 (등에 박힌 호박 수정)
  paint(t, N, any(poly([[62, 48], [65, 36 + up], [68, 48]]), poly([[47, 50], [49, 41 + up], [52, 50]])), AMBERC);
  // 가까운 다리 (굵은 바위 기둥)
  paint(t, N, any(cap(42, 72, 40, 90, 8, 7), cap(72, 72, 74, 90, 8, 7)), ROCK);
  for (const x of [34, 40, 46, 68, 74, 80]) dotAt(t, N, x, 91, '#2a2018', N >= 64 ? 1 : 0);
  // 머리 (뭉툭한 거북 머리 · 바위 턱)
  paint(t, N, cap(30, 66, 18, 58 + up, 8, 7), ROCK);
  paint(t, N, ell(14, 56 + up, 11, 9), ROCK);
  paint(t, N, poly([[4, 60 + up], [18, 64 + up], [10, 66 + up]]), ROCK_D);
  // 이마 뿔 바위
  paint(t, N, poly([[12, 48 + up], [16, 38 + up], [20, 48 + up]]), AMBERC);
  olAt(t, N, '#140e08', 0.72);
  // 눈 · 등껍질 금맥
  dotAt(t, N, 9, 54 + up, f ? '#ffffff' : '#ffd040', N >= 64 ? 1 : 0);
  if (N >= 64) {
    stroke(t, N, [[34, 60], [44, 56], [56, 60], [68, 55], [80, 60]], '#ffc850');
    stroke(t, N, [[44, 56], [48, 66]], '#ffc850'); stroke(t, N, [[68, 55], [66, 66]], '#ffc850');
    for (let i = 0; i < 8; i++) dotAt(t, N, 30 + hash2(i, 6, 53) * 56, 40 + hash2(i, 7, 53) * 22 + up, i % 2 === f ? '#fff4c0' : '#ffd070');
  }
  return t;
}

// ── 청엽 (전설 · 풀): 세계수의 수호 사슴 — 사계절 잎 뿔 · 이끼 갈기 · 나무껍질 다리 ──
const FOREST = ['#1a4a26', '#357a36', '#6cb450', '#bfe89a'];
const FOREST_D = ['#123a1c', '#25602a', '#4a903c', '#86c060'];
const BARK = ['#3a2414', '#6a4428', '#966a40', '#c89a68'];
function cheongyeop(N, f) {
  const t = new Img(N, N), bob = f ? -1.2 : 0;
  // 먼 다리
  paint(t, N, any(cap(62, 64 + bob, 64, 80, 4, 3), cap(64, 80, 63, 91, 3, 2.4)), BARK);
  paint(t, N, any(cap(42, 64 + bob, 40, 80, 4, 3), cap(40, 80, 41, 91, 3, 2.4)), BARK);
  // 몸통 · 잎 꼬리
  paint(t, N, poly([[70, 54 + bob], [84, 46 + bob], [80, 58 + bob]]), FOREST);
  paint(t, N, ell(54, 58 + bob, 19, 12), FOREST, { band: (x, y, c) => (c === FOREST[1] && y > 62 + bob ? '#4a9440' : null) });
  // 가까운 다리 (나무껍질 · 이끼 발굽)
  paint(t, N, any(cap(68, 64 + bob, 71, 79, 4.4, 3.2), cap(71, 79, 70, 91, 3.2, 2.6)), BARK);
  paint(t, N, any(cap(46, 65 + bob, 46, 79, 4.4, 3.2), cap(46, 79, 47, 91, 3.2, 2.6)), BARK);
  for (const [x, y] of [[70, 92], [47, 92], [63, 92], [41, 92]]) paint(t, N, ell(x, y, 3.2, 2), MOSS);
  // 목 · 머리
  paint(t, N, cap(42, 52 + bob, 32, 32 + bob, 8, 6), FOREST);
  paint(t, N, any(ell(27, 28 + bob, 10, 8.5), cap(23, 30 + bob, 13, 35 + bob, 5.5, 3.6)), FOREST);
  paint(t, N, poly([[31, 22 + bob], [40, 12 + bob], [38, 24 + bob]]), FOREST);
  // 이끼 · 꽃 갈기
  paint(t, N, chain([[34, 22 + bob], [42, 30 + bob], [48, 44 + bob], [58, 48 + bob], [68, 50 + bob]], 6, 3), MOSS, { band: (x, y, c) => ((Math.floor(x * 1.1 + y) % 8) === 0 ? '#ffb0d0' : null) });
  // 가지 뿔 (사계절 잎)
  const horn = any(cap(27, 20 + bob, 18, 2 + bob, 2, 1), cap(22, 10 + bob, 12, 6 + bob, 1.5, 0.8), cap(31, 19 + bob, 36, 1 + bob, 2, 1), cap(34, 9 + bob, 44, 4 + bob, 1.5, 0.8));
  paint(t, N, horn, BARK);
  for (const [x, y, pal] of [[18, 2, FOREST], [12, 6, ['#a8501a', '#e8842a', '#ffc070', '#fff0c0']], [36, 1, ['#b8487a', '#f088b8', '#ffc8e0', '#ffffff']], [44, 4, ['#a8a01a', '#e8d84a', '#fff8a0', '#ffffff']]]) paint(t, N, ell(x, y + bob, 3.4, 2.6), pal);
  olAt(t, N, '#0c200e', 0.74);
  // 눈 · 이마 새싹 · 몸의 나이테 무늬
  dotAt(t, N, 22, 28 + bob, '#1a3a1a', N >= 64 ? 1 : 0); if (N >= 64) dotAt(t, N, 21.4, 27.2 + bob, '#ffffff');
  paint(t, N, any(ell(27, 20 + bob, 2.6, 1.6, -0.5), ell(30, 19 + bob, 2.6, 1.6, 0.5)), ['#3a9a3a', '#8ae05a', '#d0ffb0', '#ffffff']);
  if (N >= 64) {
    for (const r of [4, 7]) for (let a = 0; a < 12; a++) { const q = a / 12 * Math.PI * 2; dotAt(t, N, 56 + Math.cos(q) * r * 1.4, 58 + bob + Math.sin(q) * r * 0.8, '#9ad870'); }
    for (let i = 0; i < 10; i++) dotAt(t, N, 70 + hash2(i, 8, 61) * 24, 16 + hash2(i, 9, 61) * 40 + bob, i % 2 === f ? '#e0ffc0' : '#ffe08a');
  }
  return t;
}

// ── 미림 (준전설 · 풀): 안개숲의 에메랄드 영수 — 수정 깃날개 · 백은 몸체 · 빛나는 뿔과 리본 꼬리 ──
const M_BODY = ['#226650', '#48a888', '#8ae6c6', '#e6fff6'];
const M_PEARL = ['#8ab8b0', '#c8f0e6', '#ecfff9', '#ffffff'];
const M_WING = ['#1a6a58', '#38b896', '#8ef4d8', '#e8fffb'];
const M_GOLD = ['#b07a18', '#f0ba38', '#ffe478', '#fffad0'];
function mirim(N, f) {
  const t = new Img(N, N), bob = f ? -1.8 : 0.4, fl = f ? -3.5 : 1.5;
  // 뒤쪽 수정 안개 날개 (날렵하게 뒤로 뻗은 2단 깃날개)
  const wFar = any(
    poly([[46, 44 + bob], [76, 16 + fl], [86, 28 + fl], [74, 42 + fl], [54, 52 + bob]]),
    poly([[54, 46 + bob], [82, 34 + fl], [78, 48 + fl], [58, 54 + bob]]),
  );
  paint(t, N, wFar, M_WING, { rimGlow: '#c8fff0' });
  // 흐르는 에메랄드 리본 꼬리 2갈래 (끝에 빛나는 이슬 보주)
  paint(t, N, chain([[56, 62 + bob], [70, 68 + bob], [82, 60 + bob - fl * 0.4], [86, 48 + bob - fl * 0.5]], 3.6, 1.5), M_WING, { rimGlow: '#98ffe0' });
  paint(t, N, chain([[54, 65 + bob], [68, 76 + bob], [80, 74 + bob + fl * 0.3], [88, 66 + bob]], 3.0, 1.3), M_PEARL);
  paint(t, N, any(ell(86, 47 + bob - fl * 0.5, 3.2, 3.2), ell(88, 66 + bob, 2.8, 2.8)), M_GOLD, { rimGlow: '#ffffff' });
  // 날렵한 네 다리 (공중을 디디는 영수 포즈)
  paint(t, N, any(cap(56, 60 + bob, 60, 74 + bob, 3.6, 2.2), cap(60, 74 + bob, 57, 84 + bob, 2.2, 1.6)), M_BODY);
  paint(t, N, any(cap(40, 60 + bob, 36, 73 + bob, 3.6, 2.2), cap(36, 73 + bob, 33, 82 + bob, 2.2, 1.6)), M_BODY);
  // 유선형 백은·에메랄드 몸통 & 잎사귀 망토 갈기
  paint(t, N, ell(49, 57 + bob, 14, 9.5, -0.15), M_PEARL);
  paint(t, N, poly([[34, 46 + bob], [50, 44 + bob], [64, 54 + bob], [52, 62 + bob], [38, 56 + bob]]), M_BODY, { rimGlow: '#98ffe0' });
  // 가까운 수정 날개 (앞쪽에서 힘차게 펼쳐진 주날개)
  const wNear = any(
    poly([[42, 46 + bob], [14, 18 + fl], [10, 32 + fl], [22, 42 + fl], [38, 52 + bob]]),
    poly([[38, 50 + bob], [14, 38 + fl], [18, 50 + fl], [36, 56 + bob]]),
  );
  paint(t, N, wNear, M_WING, { rimGlow: '#d8fff4' });
  // 우아한 목과 고귀한 사슴/여우 머리
  paint(t, N, cap(42, 50 + bob, 36, 34 + bob, 6.2, 5.2), M_PEARL);
  paint(t, N, any(ell(34, 31 + bob, 9.5, 8), cap(31, 33 + bob, 21, 36 + bob, 4.8, 2.8)), M_PEARL);
  // 날렵한 긴 요정 귀
  paint(t, N, poly([[37, 26 + bob], [48, 17 + bob], [45, 29 + bob]]), M_BODY);
  paint(t, N, poly([[31, 25 + bob], [22, 16 + bob], [27, 28 + bob]]), M_BODY);
  // 황금빛 에메랄드 가지 뿔 + 이마 위 떠 있는 별빛 보주
  const antlers = any(
    cap(32, 23 + bob, 25, 9 + bob, 2.0, 1.0),
    cap(28, 16 + bob, 20, 12 + bob, 1.4, 0.8),
    cap(38, 23 + bob, 46, 9 + bob, 2.0, 1.0),
    cap(42, 16 + bob, 51, 13 + bob, 1.4, 0.8),
  );
  paint(t, N, antlers, M_GOLD, { rimGlow: '#fff8c8' });
  paint(t, N, poly([[35, 11 + bob], [37.5, 16 + bob], [35, 21 + bob], [32.5, 16 + bob]]), M_WING, { rimGlow: '#ffffff' });
  // 가슴 에메랄드 결정 브로치
  paint(t, N, poly([[36, 48 + bob], [39.5, 53 + bob], [36, 58 + bob], [32.5, 53 + bob]]), M_GOLD, { rimGlow: '#fffad0' });
  olAt(t, N, '#0c2a22', 0.72);
  // 보석 같은 눈 · 반짝이는 안개 입자
  paint(t, N, ell(28.5, 31.5 + bob, 2.3, 1.9), ['#083024', '#10684c', '#38d89e', '#ffffff']);
  if (N >= 64) {
    dotAt(t, N, 27.6, 30.8 + bob, '#ffffff', 1);
    for (let i = 0; i < 10; i++) {
      dotAt(t, N, 14 + hash2(i, 3, 71) * 70, 14 + hash2(i, 4, 71) * 62 + bob, i % 2 === f ? '#d8fff4' : '#ffe88a');
    }
  }
  return t;
}

// ── 닉시온 (준전설 · 암흑): 심연의 은하 별룡 — 칠흑 초승달 날개 · 자수정 뿔 · 혜성 검 꼬리 ──
const N_DARK = ['#120c24', '#26184c', '#4c328a', '#8c68d8'];
const N_ARMOR = ['#1d1438', '#3c2672', '#6e4ab8', '#b894ff'];
const N_WING = ['#0c081a', '#1e1240', '#402482', '#7a52c8'];
const N_NEON = ['#a020b8', '#e858ff', '#ff9eff', '#ffffff'];
const N_CYAN = ['#1e7aa8', '#48c8ff', '#a8f0ff', '#ffffff'];
function nyxion(N, f) {
  const t = new Img(N, N), bob = f ? -1.6 : 0.5, fl = f ? -4.2 : 1.8;
  // 뒤쪽 칠흑 초승달 용 날개 (안쪽 은하수 별빛 띠)
  const wFar = poly([[48, 42 + bob], [76, 12 + fl], [88, 22 + fl], [80, 38 + fl], [86, 48 + fl], [68, 52 + fl], [52, 54 + bob]]);
  paint(t, N, wFar, N_WING, {
    band: (x, y) => (hash2(Math.floor(x / 2), Math.floor(y / 2), 83) > 0.91 ? (Math.floor(x + y) % 2 ? '#ff98ff' : '#80f0ff') : null),
    rimGlow: '#b870ff',
  });
  // S자 혜성 꼬리 + 쌍날 별빛 블레이드
  paint(t, N, chain([[56, 62 + bob], [70, 72 + bob], [82, 66 + bob - fl * 0.3], [88, 52 + bob - fl * 0.4]], 5.0, 2.0), N_DARK);
  paint(t, N, poly([[84, 52 + bob - fl * 0.4], [93, 42 + bob - fl * 0.4], [90, 56 + bob - fl * 0.4], [94, 62 + bob - fl * 0.4], [83, 58 + bob - fl * 0.4]]), N_NEON, { rimGlow: '#ffffff' });
  // 다리 & 날카로운 용 발톱
  paint(t, N, any(cap(52, 62 + bob, 58, 76 + bob, 4.5, 3.2), cap(58, 76 + bob, 55, 86 + bob, 3.0, 2.2)), N_DARK);
  paint(t, N, any(cap(38, 62 + bob, 34, 76 + bob, 4.5, 3.2), cap(34, 76 + bob, 31, 86 + bob, 3.0, 2.2)), N_DARK);
  // 날렵한 드래곤 상체 · 흉갑 · 등가시
  paint(t, N, ell(47, 56 + bob, 14, 11, -0.2), N_DARK);
  paint(t, N, poly([[36, 46 + bob], [48, 44 + bob], [55, 58 + bob], [42, 64 + bob], [34, 54 + bob]]), N_ARMOR);
  // 가슴 자수정 은하 코어
  paint(t, N, poly([[38, 49 + bob], [43, 55 + bob], [38, 61 + bob], [33, 55 + bob]]), N_NEON, { rimGlow: '#ffd8ff' });
  // 가까운 주 용날개 (날카로운 3갈래 초승달 실루엣)
  const wNear = poly([[42, 44 + bob], [14, 12 + fl], [6, 26 + fl], [18, 36 + fl], [10, 48 + fl], [28, 52 + fl], [40, 54 + bob]]);
  paint(t, N, wNear, N_WING, {
    band: (x, y) => (hash2(Math.floor(x / 2), Math.floor(y / 2), 97) > 0.90 ? (Math.floor(x + y) % 2 ? '#88f0ff' : '#ff8aff') : null),
    rimGlow: '#d088ff',
  });
  // 날개 뼈대 하이라이트
  paint(t, N, cap(42, 44 + bob, 14, 13 + fl, 2.2, 1.0), N_ARMOR);
  paint(t, N, cap(48, 42 + bob, 76, 13 + fl, 2.2, 1.0), N_ARMOR);
  // 굵고 날렵한 용의 목과 날카로운 용 머리
  paint(t, N, cap(42, 49 + bob, 35, 32 + bob, 6.5, 5.2), N_DARK);
  paint(t, N, any(ell(33, 29 + bob, 10, 7.5), poly([[30, 24 + bob], [16, 31 + bob], [22, 37 + bob], [35, 35 + bob]])), N_ARMOR);
  // 뒤로 힘차게 젖혀진 쌍 초승달 이클립스 뿔 + 중앙 별빛 볏
  paint(t, N, any(
    poly([[35, 24 + bob], [49, 10 + bob], [44, 22 + bob], [38, 27 + bob]]),
    poly([[29, 23 + bob], [20, 10 + bob], [26, 20 + bob], [31, 25 + bob]]),
  ), N_NEON, { rimGlow: '#ffffff' });
  paint(t, N, poly([[33, 18 + bob], [36, 23 + bob], [33, 26 + bob], [30, 23 + bob]]), N_CYAN, { rimGlow: '#ffffff' });
  olAt(t, N, '#080412', 0.78);
  // 날카로운 네온 마젠타 눈 + 은하수 불티
  paint(t, N, poly([[24.5, 30.5 + bob], [29, 28.8 + bob], [28.2, 32 + bob]]), ['#8a1060', '#ff38b8', '#ffa8e8', '#ffffff']);
  if (N >= 64) {
    dotAt(t, N, 26.8, 29.8 + bob, '#ffffff', 0.9);
    for (let i = 0; i < 12; i++) {
      dotAt(t, N, 10 + hash2(i, 5, 89) * 76, 12 + hash2(i, 6, 89) * 66 + bob, i % 2 === f ? '#ff9cff' : '#78ecff');
    }
  }
  return t;
}

const DRAW = { byeolmuri, onnuri, stella, haerang, hwaryun, hwiram, narin, banseok, cheongyeop, mirim, nyxion };
export const LEGEND_ART = Object.keys(DRAW);
export { SUPER_LEGEND_IDS, isSuperLegend };
/** 최근접 보간 정수 배율 확대 (선명한 도트 픽셀아트 유지) */
function upscalePixel(src, factor) {
  const dst = new Img(src.w * factor, src.h * factor);
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      const a = src.d[i + 3];
      if (!a) continue;
      const col = [src.d[i], src.d[i + 1], src.d[i + 2], a];
      for (let dy = 0; dy < factor; dy++) for (let dx = 0; dx < factor; dx++) {
        dst.put(x * factor + dx, y * factor + dy, col);
      }
    }
  }
  return dst;
}
/** 배틀용 큰 그림: 네이티브 96×96 선명한 도트 픽셀아트 4프레임 (초전설 9종은 고퀄리티 조각 엔진 사용) */
function legendFramePixel(id, f) { return applyLegendAura(id, DRAW[id](D, f % 2), D, f); }
export function buildLegendBig(id) {
  if (isSuperLegend(id)) return buildSuperLegendBig(id);
  const frames = 4;
  const img = new Img(D * frames, D);
  for (let f = 0; f < frames; f++) img.blit(legendFramePixel(id, f), f * D, 0);
  return img;
}
/** 초전설 전용 뒷모습 큰 그림 (96×96 × 4프레임) */
export function buildLegendBigBack(id) {
  return isSuperLegend(id) ? buildSuperLegendBigBack(id) : null;
}
/** 배틀용 고해상도 큰 그림: 96×96 정교한 도트 픽셀아트를 2× 최근접 확대(192px × 4프레임) */
export const LEGEND_HD = 192;
export function buildLegendBigHD(id) {
  if (isSuperLegend(id)) return buildSuperLegendHD(id);
  const frames = 4, img = new Img(LEGEND_HD * frames, LEGEND_HD);
  for (let f = 0; f < frames; f++) img.blit(upscalePixel(legendFramePixel(id, f), 2), f * LEGEND_HD, 0);
  return img;
}
/** 초전설 전용 뒷모습 고해상도 그림 (192px × 4프레임) */
export function buildLegendBigHDBack(id) {
  return isSuperLegend(id) ? buildSuperLegendHDBack(id) : null;
}
/** 필드 · 휴대폰 · 동행용 32px 시트 ([정면0, 정면1, 측면0, 측면1, 뒷면0, 뒷면1]) */
export function buildLegendSmall(id, CF = 32) {
  if (isSuperLegend(id) && CF === 32) return buildSuperLegendSmall(id);
  const img = new Img(CF * 6, CF);
  for (let v = 0; v < 3; v++) for (let f = 0; f < 2; f++) img.blit(DRAW[id](CF, f), (v * 2 + f) * CF, 0);
  return img;
}
