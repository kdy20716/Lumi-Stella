// 월드 오브젝트: 농가, 나무, 덤불, 바위, 울타리, 출하상자, 우체통, 허수아비, 우물, 가로등 등
import { Img, mix, darken, lighten, withAlpha, hash2, fbm, vnoise, rng } from './lib/img.mjs';
import { P } from './lib/palette.mjs';

const O = P.outline;

/** 잎 덩어리 셰이딩: 마스크 함수 + 좌상단 광원 + 노이즈 클러스터 */
function foliage(img, cx, cy, rx, ry, pal, seed, { shift = 0, bumpy = 0.18 } = {}) {
  const levels = [pal.d2, pal.d1, pal.base, pal.l1, pal.l2, pal.l3 ?? pal.l2];
  for (let y = Math.floor(cy - ry - 3); y <= cy + ry + 3; y++) for (let x = Math.floor(cx - rx - 3); x <= cx + rx + 3; x++) {
    const sx = x - (shift * (cy + ry - y)) / (2 * ry); // 상단일수록 더 흔들림
    const dx = (sx + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    const ang = Math.atan2(dy, dx);
    const bump = (vnoise(ang * 2.2 + 10, seed, 100, seed) - 0.5) * bumpy * 2 + Math.sin(ang * 7 + seed) * 0.05;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r > 1 + bump) continue;
    // 광원(좌상단)
    const light = (-dx * 0.55 - dy * 0.8) * 0.5 + 0.5; // 0..1
    const cl = fbm(sx / 5, y / 5, 50, seed + 3, 2);
    let v = light * 0.75 + cl * 0.55 - 0.18 - Math.max(0, r - 0.75) * 0.9;
    let idx = v < 0.18 ? 0 : v < 0.34 ? 1 : v < 0.52 ? 2 : v < 0.68 ? 3 : v < 0.82 ? 4 : 5;
    // 잎 하이라이트 점묘
    if (hash2(Math.round(sx), y, seed) < 0.06 && idx >= 2) idx = Math.min(5, idx + 1);
    if (hash2(Math.round(sx), y, seed + 1) < 0.05 && idx <= 3) idx = Math.max(0, idx - 1);
    img.set(x, y, levels[idx]);
  }
}

export function buildOak({ fruit = null, frames = 4, seed = 3, pal = P.leaf } = {}) {
  const W = 48, H = 64, img = new Img(W * frames, H);
  const shifts = [0, 1, 0, -1];
  for (let f = 0; f < frames; f++) {
    const t = new Img(W, H);
    // 줄기 + 뿌리
    const b = P.bark;
    t.rect(20, 40, 8, 21, b.base); t.rect(20, 40, 2, 21, b.l1); t.rect(26, 40, 2, 21, b.d1);
    t.rect(17, 58, 14, 3, b.base); t.rect(16, 60, 16, 1, b.d1); t.rect(18, 57, 3, 2, b.l1); t.rect(28, 57, 2, 3, b.d1);
    for (let y = 42; y < 58; y += 4) t.px?.(0, 0, 0);
    for (let y = 42; y < 58; y += 3) { t.set(23 + (y % 2), y, b.d1); t.set(24 + (y % 2), y + 1, b.d2); }
    t.set(22, 50, b.d2); t.set(22, 51, b.d2); t.set(25, 46, b.l1);
    // 가지
    t.line(21, 42, 15, 34, b.base); t.line(27, 41, 33, 33, b.d1);
    // 수관 (여러 덩어리)
    const s = shifts[f % 4];
    foliage(t, 24, 30, 15, 10, pal, seed + 11, { shift: s });
    foliage(t, 14, 24, 11, 10, pal, seed + 1, { shift: s });
    foliage(t, 34, 24, 11, 10, pal, seed + 2, { shift: s });
    foliage(t, 24, 15, 13, 11, pal, seed + 3, { shift: s });
    if (fruit) {
      const r = rng(seed * 99);
      for (let k = 0; k < 9; k++) {
        const fx = 10 + Math.floor(r() * 28), fy = 10 + Math.floor(r() * 24);
        if (t.alpha(fx, fy) === 0) continue;
        t.rect(fx, fy, 2, 2, fruit); t.set(fx, fy, lighten(fruit, 0.5)); t.set(fx + 1, fy + 1, darken(fruit, 0.3));
      }
    }
    t.outline(O, 0.5);
    img.blit(t, f * W, 0);
  }
  return img;
}

export function buildPine({ frames = 4, seed = 7, snow = false } = {}) {
  const W = 40, H = 72, img = new Img(W * frames, H);
  const shifts = [0, 1, 0, -1];
  for (let f = 0; f < frames; f++) {
    const t = new Img(W, H), pal = P.pine, b = P.bark;
    t.rect(17, 54, 6, 15, b.base); t.rect(17, 54, 2, 15, b.l1); t.rect(21, 54, 2, 15, b.d1); t.rect(15, 67, 10, 2, b.d1);
    const tiers = [[60, 18, 12], [48, 15, 11], [36, 12, 10], [24, 9, 9], [14, 6, 8]];
    tiers.forEach(([by, hw, h], ti) => {
      for (let y = by - h; y <= by; y++) {
        const tt = (y - (by - h)) / h; const half = Math.round(2 + (hw - 2) * tt);
        const sh = Math.round((shifts[f % 4] * (5 - ti)) / 4);
        for (let x = 20 - half; x <= 19 + half; x++) {
          const edge = (x - (20 - half)) / (2 * half);
          let c = edge < 0.25 ? pal.l1 : edge < 0.55 ? pal.base : edge < 0.85 ? pal.d1 : pal.d2;
          if (y >= by - 1 && hash2(x, y, seed) < 0.6) c = pal.d2;
          if (hash2(x, y, seed + ti) < 0.08) c = pal.l2;
          if (snow && (y - (by - h) < 3 + (hash2(x, ti, 5) < 0.5 ? 1 : 0) || (edge < 0.4 && hash2(x, y, 9) < 0.35))) c = edge < 0.5 ? '#ffffff' : '#dce8f4';
          if (y === by && (x + ti) % 3 === 0) continue; // 들쭉날쭉한 아랫단
          t.set(x + sh, y, c);
        }
      }
    });
    t.set(20, 5, pal.l2); t.set(19, 6, pal.l1);
    t.outline(O, 0.5);
    img.blit(t, f * W, 0);
  }
  return img;
}

export function buildBush({ berries = false, seed = 5 } = {}) {
  const t = new Img(32, 26);
  foliage(t, 16, 15, 14, 9, P.leaf, seed, { bumpy: 0.12 });
  foliage(t, 10, 11, 8, 6, P.leaf, seed + 1, { bumpy: 0.12 });
  foliage(t, 21, 10, 8, 6, P.leaf, seed + 2, { bumpy: 0.12 });
  if (berries) {
    const r = rng(seed * 7);
    for (let k = 0; k < 8; k++) { const x = 5 + Math.floor(r() * 22), y = 6 + Math.floor(r() * 14); if (t.alpha(x, y)) { t.set(x, y, '#8f3cc4'); t.set(x + 1, y, '#5d2386'); t.set(x, y - 1, '#c58af0'); } }
  } else {
    const r = rng(seed * 7);
    for (let k = 0; k < 6; k++) { const x = 5 + Math.floor(r() * 22), y = 6 + Math.floor(r() * 14); if (t.alpha(x, y)) { t.set(x, y, '#fff1f5'); t.set(x + 1, y, '#ff9cbc'); } }
  }
  t.outline(O, 0.5);
  return t;
}

export function buildRock(big = false) {
  const s = P.stone;
  const t = new Img(big ? 32 : 16, big ? 24 : 16);
  const [cx, cy, rx, ry] = big ? [16, 14, 13, 9] : [8, 9, 6, 5];
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    const r = Math.sqrt(dx * dx + dy * dy) + (vnoise(x / 3, y / 3, 50, big ? 4 : 2) - 0.5) * 0.25;
    if (r > 1) continue;
    const light = -dx * 0.5 - dy * 0.9;
    let c = light > 0.55 ? s.l2 : light > 0.15 ? s.l1 : light > -0.35 ? s.base : light > -0.7 ? s.d1 : s.d2;
    if (hash2(x, y, 3) < 0.06) c = s.d1;
    t.set(x, y, c);
  }
  if (big) { t.line(12, 9, 16, 14, s.d1); t.line(16, 14, 15, 18, s.d1); t.set(13, 9, s.d2); t.rect(20, 8, 3, 2, '#6f9a5a'); t.rect(21, 7, 2, 1, '#8fbf6f'); }
  else { t.set(6, 7, s.d1); t.set(7, 8, s.d1); }
  t.outline(O, 0.5);
  return t;
}

export function buildStump() {
  const t = new Img(16, 16), b = P.bark;
  t.rect(2, 7, 12, 7, b.base); t.rect(2, 7, 3, 7, b.l1); t.rect(11, 7, 3, 7, b.d1);
  t.rect(1, 12, 14, 2, b.d1); t.rect(0, 13, 3, 1, b.base); t.rect(13, 13, 3, 1, b.d2);
  t.ellipse(8, 7, 6, 3, '#d8a56a'); t.ellipse(8, 7, 4, 2, '#c08850'); t.ellipse(8, 7, 2, 1, '#d8a56a'); t.set(8, 7, '#a06c3a');
  t.vline(6, 10, 3, b.d1); t.vline(9, 9, 4, b.d2);
  t.outline(O, 0.5);
  return t;
}

export function buildLog() {
  const t = new Img(32, 16), b = P.bark;
  t.rect(2, 5, 26, 8, b.base); t.rect(2, 5, 26, 2, b.l1); t.rect(2, 11, 26, 2, b.d1);
  for (let x = 4; x < 26; x += 5) { t.set(x, 8, b.d1); t.set(x + 1, 9, b.d2); }
  t.ellipse(28, 9, 3, 4, '#d8a56a'); t.ellipse(28, 9, 2, 2, '#b98048'); t.set(28, 9, '#d8a56a');
  t.rect(9, 4, 3, 1, '#6aa84f'); t.set(10, 3, '#8fcf5e');
  t.outline(O, 0.5);
  return t;
}

/** 울타리 4프레임: 0=기둥, 1=오른쪽 연결, 2=왼쪽 연결, 3=양쪽 */
export function buildFence() {
  const W = 16, H = 24, img = new Img(W * 4, H), w = P.wood;
  for (let f = 0; f < 4; f++) {
    const t = new Img(W, H);
    const rail = (x0, x1) => { for (const y of [9, 15]) { t.rect(x0, y, x1 - x0, 2, w.l1); t.rect(x0, y + 1, x1 - x0, 1, w.base); } };
    if (f === 1 || f === 3) rail(10, 16);
    if (f === 2 || f === 3) rail(0, 6);
    t.rect(6, 5, 4, 18, w.base); t.rect(6, 5, 1, 18, w.l2); t.rect(9, 5, 1, 18, w.d1);
    t.rect(6, 4, 4, 1, w.l1); t.set(6, 4, null); t.rect(6, 4, 4, 1, w.l2);
    t.rect(6, 21, 4, 1, w.d2);
    t.set(7, 10, w.d1); t.set(8, 16, w.d1);
    t.outline(O, 0.5);
    img.blit(t, f * W, 0);
  }
  return img;
}

export function buildHouse() {
  const W = 112, H = 120;
  const t = new Img(W, H);
  const r = P.roof, w = P.wood, s = P.stone;
  const wallTop = 62, wallBot = 108, wx0 = 10, wx1 = 101;
  // 벽 (가로 판자)
  for (let y = wallTop; y < wallBot; y++) for (let x = wx0; x <= wx1; x++) {
    const row = (y - wallTop) % 5;
    let c = row === 4 ? '#8a5a36' : row === 0 ? '#e4b77e' : '#cf9a62';
    if (row !== 4 && hash2(x, y, 4) < 0.07) c = '#bb8752';
    if (row !== 4 && (x + Math.floor((y - wallTop) / 5) * 7) % 23 === 0) c = '#9c6a40';
    t.set(x, y, c);
  }
  // 모서리 기둥
  for (const x0 of [wx0, wx1 - 4]) { t.rect(x0, wallTop, 5, wallBot - wallTop, w.base); t.rect(x0, wallTop, 1, wallBot - wallTop, w.l1); t.rect(x0 + 4, wallTop, 1, wallBot - wallTop, w.d1); }
  // 기초석
  for (let x = wx0 - 1; x <= wx1 + 1; x += 6) {
    const off = (x / 6) % 2 ? 0 : 3;
    t.rect(x, wallBot, 6, 5, s.base); t.rect(x, wallBot, 6, 1, s.l2); t.rect(x + 5, wallBot, 1, 5, s.d1);
  }
  t.rect(wx0 - 1, wallBot + 4, wx1 - wx0 + 3, 1, s.d2);
  // 처마 그림자
  t.rect(wx0, wallTop, wx1 - wx0 + 1, 3, withAlpha('#3b2213', 0.55));
  // 문
  const dx0 = 48, dw = 16, dy0 = 76;
  t.rect(dx0 - 2, dy0 - 3, dw + 4, wallBot - dy0 + 3, '#f2e6cf'); t.rect(dx0 - 2, dy0 - 3, dw + 4, 1, '#ffffff'); t.rect(dx0 + dw + 1, dy0 - 3, 1, wallBot - dy0 + 3, '#c9b89a');
  t.rect(dx0, dy0, dw, wallBot - dy0, '#7a4a2a');
  for (let x = dx0 + 1; x < dx0 + dw; x += 4) t.rect(x, dy0 + 1, 3, wallBot - dy0 - 1, '#94603a');
  t.rect(dx0 + 2, dy0 + 3, 12, 8, '#5b3520'); t.rect(dx0 + 3, dy0 + 4, 10, 6, P.glass.base); t.rect(dx0 + 3, dy0 + 4, 4, 2, P.glass.l1); t.vline(dx0 + 8, dy0 + 4, 6, '#5b3520');
  t.rect(dx0 + 12, dy0 + 18, 2, 2, P.gold.l1); t.set(dx0 + 13, dy0 + 19, P.gold.d1);
  t.rect(dx0, wallBot - 1, dw, 1, '#4a2c18');
  // 창문 (좌/우)
  const windowAt = (x0, y0) => {
    t.rect(x0 - 2, y0 - 2, 20, 18, '#f2e6cf'); t.rect(x0 - 2, y0 - 2, 20, 1, '#ffffff'); t.rect(x0 + 17, y0 - 2, 1, 18, '#c9b89a');
    t.rect(x0, y0, 16, 14, P.glass.d1);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) { const v = (x + y) % 9; t.set(x0 + x, y0 + y, v < 2 ? P.glass.l1 : y < 5 ? P.glass.base : P.glass.d1); }
    t.vline(x0 + 7, y0, 14, '#f2e6cf'); t.hline(x0, y0 + 6, 16, '#f2e6cf');
    // 덧문
    for (const sx of [x0 - 7, x0 + 18]) { t.rect(sx, y0 - 2, 5, 18, '#3f7a5a'); for (let y = y0; y < y0 + 15; y += 3) t.hline(sx + 1, y, 3, '#2c5a42'); t.vline(sx, y0 - 2, 18, '#5a9c76'); }
    // 화분 상자 + 꽃
    t.rect(x0 - 3, y0 + 15, 22, 5, '#8c4f2c'); t.rect(x0 - 3, y0 + 15, 22, 1, '#b06a3c'); t.rect(x0 - 3, y0 + 19, 22, 1, '#5e321b');
    const cols = ['#ff7aa8', '#ffd65a', '#ffffff', '#ff6a4d'];
    for (let i = 0; i < 7; i++) { const fx = x0 - 1 + i * 3; t.set(fx, y0 + 14, P.leaf.base); t.set(fx + 1, y0 + 14, P.leaf.d1); t.set(fx, y0 + 13, cols[i % 4]); t.set(fx + 1, y0 + 13, darken(cols[i % 4], 0.15)); t.set(fx, y0 + 12, lighten(cols[i % 4], 0.3)); }
  };
  windowAt(22, 78); windowAt(74, 78);
  // 문 옆 등불
  t.rect(40, 74, 4, 6, '#3a2a22'); t.rect(41, 75, 2, 4, P.glass.warm); t.rect(40, 73, 4, 1, '#5a4535');

  // 지붕 (앞쪽 경사면 + 슁글)
  const roofTop = 14, roofBot = 64;
  for (let y = roofTop; y < roofBot; y++) {
    const tt = (y - roofTop) / (roofBot - roofTop);
    const inset = Math.round(16 * (1 - tt));
    const x0 = 2 + inset, x1 = W - 3 - inset;
    for (let x = x0; x <= x1; x++) {
      const row = Math.floor((y - roofTop) / 6), ry = (y - roofTop) % 6;
      const bx = (x + (row % 2) * 4) % 8;
      let c = ry === 5 ? r.d2 : ry === 4 ? r.d1 : ry === 0 ? r.l1 : r.base;
      if (bx === 7 && ry < 5) c = r.d1;
      if (ry === 1 && bx < 3) c = r.l2;
      if (hash2(x, y, 8) < 0.05 && ry > 0 && ry < 4) c = r.l1;
      // 측면 그라데이션 (오른쪽 어둡게)
      if (x > x1 - 3) c = mix(c, r.d2, 0.6);
      if (x < x0 + 2) c = mix(c, r.l2, 0.3);
      t.set(x, y, c);
    }
  }
  // 용마루 + 처마끝
  t.rect(18, roofTop - 3, W - 37, 4, r.d1); t.rect(18, roofTop - 3, W - 37, 1, r.l1);
  t.rect(1, roofBot - 1, W - 2, 3, w.d1); t.rect(1, roofBot - 1, W - 2, 1, w.l1);
  // 지붕창 (도머)
  const dmx = 44, dmy = 26;
  t.rect(dmx, dmy + 6, 24, 18, '#cf9a62'); for (let y = dmy + 6; y < dmy + 24; y += 4) t.hline(dmx, y, 24, '#a87443');
  for (let y = 0; y < 10; y++) { const half = 3 + y * 1.5; t.hline(Math.round(dmx + 12 - half), dmy - 2 + y, Math.round(half * 2), y < 2 ? r.l1 : y % 3 === 2 ? r.d1 : r.base); }
  t.rect(dmx + 5, dmy + 10, 14, 11, '#f2e6cf'); t.rect(dmx + 7, dmy + 12, 10, 8, P.glass.d1); t.rect(dmx + 7, dmy + 12, 10, 3, P.glass.base); t.set(dmx + 8, dmy + 13, P.glass.l1); t.vline(dmx + 12, dmy + 12, 8, '#f2e6cf');
  t.rect(dmx, dmy + 23, 24, 1, r.d2);
  // 굴뚝
  const cx0 = 80;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 11; x++) {
    const row = Math.floor(y / 4), bx = (x + (row % 2) * 3) % 6;
    let c = y % 4 === 3 || bx === 5 ? s.d1 : s.base; if (x === 0) c = s.l1; if (x === 10) c = s.d2;
    t.set(cx0 + x, 2 + y, c);
  }
  t.rect(cx0 - 1, 1, 13, 3, s.l1); t.rect(cx0 - 1, 3, 13, 1, s.d1);
  t.outline(O, 0.55);
  // 야간 창문 발광 오버레이
  const glow = new Img(W, H);
  for (const [x0, y0] of [[22, 78], [74, 78]]) { glow.rect(x0, y0, 16, 14, '#ffcf6e'); glow.rect(x0, y0, 16, 5, '#ffe7a6'); glow.vline(x0 + 7, y0, 14, '#d9a24a'); glow.hline(x0, y0 + 6, 16, '#d9a24a'); }
  glow.rect(dmx + 7, dmy + 12, 10, 8, '#ffcf6e'); glow.vline(dmx + 12, dmy + 12, 8, '#d9a24a');
  glow.rect(dx0 + 3, dy0 + 4, 10, 6, '#ffcf6e'); glow.vline(dx0 + 8, dy0 + 4, 6, '#d9a24a');
  glow.rect(41, 75, 2, 4, '#fff2b8');
  return { img: t, glow, door: { x: dx0 + dw / 2, y: wallBot } };
}

export function buildShippingBin() {
  const t = new Img(32, 28), w = P.wood;
  t.rect(2, 10, 28, 16, w.base);
  for (let y = 10; y < 26; y += 4) { t.hline(2, y, 28, w.l1); t.hline(2, y + 3, 28, w.d1); }
  t.rect(2, 10, 3, 16, w.d1); t.rect(27, 10, 3, 16, w.d1); t.rect(2, 10, 1, 16, w.l2);
  t.rect(1, 5, 30, 6, '#7a4a2a'); t.rect(1, 5, 30, 1, '#b97a46'); t.rect(1, 10, 30, 1, '#4a2c18');
  t.rect(14, 7, 4, 5, P.metal.base); t.set(15, 8, P.metal.l2); t.rect(14, 11, 4, 1, P.metal.d1);
  // 넘쳐 보이는 농산물
  t.rect(6, 4, 4, 2, '#e3a33a'); t.rect(10, 3, 3, 3, '#d8473b'); t.set(11, 3, '#ff8a7a'); t.rect(20, 4, 4, 2, '#8fcf5e');
  t.rect(2, 26, 28, 1, w.d2);
  t.outline(O, 0.55);
  return t;
}

export function buildMailbox() {
  const t = new Img(16, 32);
  t.rect(7, 14, 3, 16, P.wood.base); t.vline(7, 14, 16, P.wood.l1); t.vline(9, 14, 16, P.wood.d1);
  t.rrect(2, 5, 12, 10, '#5d8fb5', 2); t.rect(3, 5, 9, 2, '#8ab9da'); t.rect(2, 13, 12, 2, '#3f6a8c');
  t.rect(2, 8, 2, 6, '#2f4f6a');
  t.rect(13, 3, 2, 7, '#d8473b'); t.rect(13, 3, 2, 1, '#ff7a6a');
  t.rect(5, 30, 7, 1, P.wood.d2);
  t.outline(O, 0.55);
  return t;
}

export function buildScarecrow() {
  const t = new Img(24, 36);
  t.rect(11, 12, 2, 23, P.wood.base); t.vline(11, 12, 23, P.wood.l1);
  t.rect(3, 15, 18, 2, P.wood.d1);
  // 옷
  t.rect(7, 14, 10, 10, '#7d5aa8'); t.rect(7, 14, 10, 1, '#a585d0'); t.rect(16, 14, 1, 10, '#56407a');
  t.rect(9, 17, 3, 3, '#c9a34a'); t.rect(13, 20, 3, 3, '#5f9a4a');
  t.rect(3, 15, 4, 4, '#7d5aa8'); t.rect(17, 15, 4, 4, '#56407a');
  for (const x of [2, 21]) { t.set(x, 16, '#e3be62'); t.set(x, 18, '#e3be62'); t.set(x, 17, '#b8913f'); }
  t.rect(8, 24, 8, 2, '#e3be62'); for (let x = 8; x < 16; x += 2) t.set(x, 26, '#b8913f');
  // 머리 (자루)
  t.rrect(7, 5, 10, 9, '#e8d5a8', 2); t.rect(15, 6, 2, 7, '#c8b080');
  t.rect(9, 8, 2, 2, '#3a2a22'); t.rect(13, 8, 2, 2, '#3a2a22'); t.hline(10, 11, 4, '#3a2a22'); t.set(9, 10, '#3a2a22'); t.set(14, 10, '#3a2a22');
  // 모자
  t.rect(4, 4, 16, 2, '#6a4a2a'); t.rect(7, 0, 10, 4, '#7d5a32'); t.rect(8, 0, 4, 1, '#a07a4a'); t.rect(7, 3, 10, 1, '#c8453c');
  t.outline(O, 0.55);
  return t;
}

export function buildWell() {
  const t = new Img(32, 44), s = P.stone, w = P.wood, r = P.roof;
  // 돌 원통
  t.rect(4, 26, 24, 14, s.base);
  for (let y = 26; y < 40; y += 4) for (let x = 4; x < 28; x += 6) { const o = ((y / 4) % 2) * 3; const bw = Math.min(5, 27 - (x + o)); if (bw <= 0) continue; t.rect(x + o, y, bw, 3, s.l1); t.set(x + o, y, s.l2); t.hline(x + o, y + 3, Math.min(6, 28 - (x + o)), s.d1); }
  t.rect(4, 26, 24, 1, s.l2); t.rect(25, 26, 3, 14, s.d1);
  t.ellipse(16, 26, 12, 4, s.d1); t.ellipse(16, 26, 9, 2.5, '#1d3550'); t.hline(12, 26, 6, P.water.d1);
  // 기둥 + 지붕
  t.rect(5, 10, 2, 17, w.base); t.rect(25, 10, 2, 17, w.d1);
  t.hline(6, 15, 20, w.d1); t.rect(14, 15, 4, 5, '#7a6a5a'); t.vline(16, 20, 5, '#d8c8a8');
  t.rect(13, 23, 6, 4, w.base); t.hline(13, 23, 6, w.l1);
  for (let y = 0; y < 11; y++) { const half = 4 + y * 1.3; t.hline(Math.round(16 - half), 1 + y, Math.round(half * 2), y < 2 ? r.l1 : y % 3 === 2 ? r.d1 : r.base); }
  t.hline(1, 11, 30, r.d2);
  t.outline(O, 0.55);
  return t;
}

export function buildLamp() {
  const t = new Img(16, 44);
  t.rect(7, 12, 2, 30, '#3a3a46'); t.vline(7, 12, 30, '#5a5a6a');
  t.rect(5, 40, 6, 3, '#3a3a46'); t.hline(5, 40, 6, '#6a6a7a');
  t.rect(4, 3, 8, 10, '#2e2e38'); t.rect(5, 5, 6, 6, P.glass.warm); t.rect(5, 5, 3, 2, '#fff2b8'); t.vline(8, 5, 6, '#2e2e38');
  t.rect(3, 2, 10, 2, '#454555'); t.rect(6, 0, 4, 2, '#454555');
  t.outline(O, 0.55);
  return t;
}

export function buildSign() {
  const t = new Img(24, 24), w = P.wood;
  t.rect(11, 12, 2, 11, w.d1);
  t.rect(2, 3, 20, 10, w.base); t.rect(2, 3, 20, 1, w.l2); t.rect(2, 12, 20, 1, w.d1); t.rect(21, 3, 1, 10, w.d1);
  t.hline(5, 6, 14, w.d2); t.hline(5, 9, 10, w.d2);
  t.outline(O, 0.55);
  return t;
}

export function buildBarrel() {
  const t = new Img(16, 20), w = P.wood;
  t.rrect(2, 3, 12, 16, w.base, 2);
  for (let x = 3; x < 13; x += 3) t.vline(x, 4, 14, w.d1);
  t.rect(2, 3, 3, 16, w.l1); t.rect(11, 4, 3, 14, w.d1);
  for (const y of [5, 15]) t.hline(2, y, 12, P.metal.d1);
  t.ellipse(8, 4, 5, 1.6, w.l2); t.hline(5, 4, 6, w.d1);
  t.outline(O, 0.55);
  return t;
}

export function buildCrate() {
  const t = new Img(16, 18), w = P.wood;
  t.rect(1, 3, 14, 14, w.l1); t.rect(1, 3, 14, 1, w.l2); t.rect(14, 3, 1, 14, w.d1); t.rect(1, 16, 14, 1, w.d1);
  t.rect(3, 5, 10, 10, w.base); t.line(3, 5, 12, 14, w.l1); t.line(3, 6, 11, 14, w.l2);
  t.outline(O, 0.55);
  return t;
}

export function buildHay() {
  const t = new Img(16, 16);
  t.rrect(1, 3, 14, 12, '#d9b44a', 2); t.rect(1, 3, 14, 3, '#efd57a'); t.rect(1, 12, 14, 3, '#b08a2f');
  for (let x = 2; x < 14; x += 2) { t.set(x, 7, '#b08a2f'); t.set(x + 1, 9, '#efd57a'); }
  t.vline(5, 3, 12, '#8a5a32'); t.vline(10, 3, 12, '#8a5a32');
  t.outline(O, 0.55);
  return t;
}

/** 잔디 덤불 3프레임 흔들림 */
export function buildTuft() {
  const img = new Img(16 * 4, 16), g = P.grass;
  [0, 1, 0, -1].forEach((sh, f) => {
    const t = new Img(16, 16);
    const blade = (x, h, c, lean) => { for (let i = 0; i < h; i++) { const xx = x + Math.round((sh + lean) * (i / h) * 1.5); t.set(xx, 14 - i, i === h - 1 ? g.l3 : c); } };
    blade(4, 7, g.l1, -1); blade(6, 10, g.l2, 0); blade(8, 8, g.base, 0); blade(9, 11, g.l1, 1); blade(11, 7, g.base, 1); blade(5, 5, g.d1, -1); blade(10, 6, g.d1, 1); blade(7, 6, g.l2, 0);
    t.hline(4, 15, 8, g.d2);
    t.outline(O, 0.7);
    img.blit(t, f * 16, 0);
  });
  return img;
}

export function buildButterfly() {
  const cols = [['#ffd65a', '#e09a2a'], ['#ffffff', '#c9d6f0'], ['#ff8fb1', '#d65a86'], ['#7fd3ff', '#3f8fc8']];
  const img = new Img(8 * 2, 8 * cols.length);
  cols.forEach(([a, b], ci) => {
    for (let f = 0; f < 2; f++) {
      const t = new Img(8, 8);
      if (f === 0) { t.rect(1, 2, 3, 3, a); t.rect(4, 2, 3, 3, a); t.set(1, 4, b); t.set(6, 4, b); t.rect(2, 5, 1, 1, b); t.set(5, 5, b); }
      else { t.rect(2, 2, 2, 3, a); t.rect(4, 2, 2, 3, a); t.set(3, 4, b); }
      t.vline(3, 2, 4, '#3a2a22'); t.vline(4, 2, 4, '#3a2a22');
      img.blit(t, f * 8, ci * 8);
    }
  });
  return img;
}

/** 닭: 16x16, 행 = [down, side, up], 열 = idle0 idle1 walk0 walk1 peck0 peck1 */
export function buildChicken(white = true) {
  const body = white ? { d: '#c9c0b4', b: '#f4efe6', l: '#ffffff' } : { d: '#8a4f2a', b: '#b8743f', l: '#d89a5e' };
  const img = new Img(16 * 6, 16 * 3);
  const comb = '#e0473b', beak = '#f2a93a';
  const drawSide = (t, f) => {
    const step = f === 2 ? 1 : f === 3 ? -1 : 0, peck = f >= 4;
    t.ellipse(9, 10, 5, 3.5, body.b); t.rect(6, 8, 6, 2, body.l); t.ellipse(12, 9, 2, 2.5, body.d); // 꼬리
    t.rect(13, 6, 2, 2, body.b);
    const hy = peck ? (f === 4 ? 9 : 11) : 4, hx = peck ? 3 : 4;
    t.rect(hx, hy, 4, 4, body.b); t.rect(hx, hy, 3, 1, body.l); t.set(hx + 1, hy + 1, '#241812');
    t.set(hx - 1, hy + 2, beak); t.set(hx + 1, hy - 1, comb); t.set(hx + 2, hy - 1, comb); t.set(hx + 1, hy + 3, comb);
    if (!peck) t.rect(hx + 2, hy + 3, 2, 3, body.b);
    t.vline(8 + step, 13, 2, beak); t.vline(10 - step, 13, 2, beak);
    t.rect(8, 10, 4, 2, body.d);
  };
  const drawFront = (t, f, up) => {
    const step = f === 2 ? 1 : f === 3 ? -1 : 0, peck = f >= 4;
    t.ellipse(8, 10, 4.5, 3.5, body.b); t.rect(5, 8, 3, 3, body.l); t.rect(10, 9, 2, 3, body.d);
    const hy = peck && !up ? 7 : 4;
    t.rect(6, hy, 4, 4, body.b); t.rect(6, hy, 2, 1, body.l);
    t.set(7, hy - 1, comb); t.set(8, hy - 1, comb);
    if (!up) { t.set(6, hy + 1, '#241812'); t.set(9, hy + 1, '#241812'); t.set(7, hy + 2, beak); t.set(8, hy + 2, beak); t.set(8, hy + 3, comb); }
    else { t.rect(6, 12, 4, 2, body.d); t.set(7, 13, body.l); }
    t.vline(6, 13 - (step > 0 ? 1 : 0), 2, beak); t.vline(9, 13 - (step < 0 ? 1 : 0), 2, beak);
  };
  for (let r = 0; r < 3; r++) for (let f = 0; f < 6; f++) {
    const t = new Img(16, 16);
    if (r === 1) drawSide(t, f); else drawFront(t, f, r === 2);
    if (f === 1 && r !== 1) { /* 숨쉬기 */ }
    t.outline(O, 0.5);
    img.blit(t, f * 16, r * 16);
  }
  return img;
}

export function buildShadow() {
  const t = new Img(32, 12);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 32; x++) {
    const dx = (x + 0.5 - 16) / 16, dy = (y + 0.5 - 6) / 6; const r = dx * dx + dy * dy;
    if (r < 1) t.put(x, y, [32, 22, 40, Math.round(110 * (r < 0.55 ? 1 : (1 - r) / 0.45))]);
  }
  return t;
}

export function buildGlow(size = 128, color = [255, 214, 140]) {
  const t = new Img(size, size), c = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c; if (d >= 1) continue;
    const a = Math.pow(1 - d, 2);
    t.put(x, y, [color[0], color[1], color[2], Math.round(a * 255)]);
  }
  return t;
}

export function buildCloudShadow() {
  const W = 256, H = 128, t = new Img(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2);
    const n = fbm(x / 40, y / 40, 50, 17, 3);
    const v = 1 - Math.sqrt(dx * dx + dy * dy) + (n - 0.5) * 0.9;
    if (v > 0.25) t.put(x, y, [20, 30, 60, Math.round(Math.min(1, (v - 0.25) * 3) * 255)]);
  }
  return t;
}

export function buildCursor() {
  const t = new Img(18, 18), c = '#fff8ec', d = '#2a1b14';
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [17, 0, -1, 1], [0, 17, 1, -1], [17, 17, -1, -1]]) {
    for (let i = 0; i < 5; i++) { t.set(x + sx * i, y, d); t.set(x, y + sy * i, d); }
    for (let i = 1; i < 4; i++) { t.set(x + sx * i, y + sy, c); t.set(x + sx, y + sy * i, c); }
  }
  return t;
}

/** 감정 말풍선 16x16: ... ! ♥ ? ♪ */
export function buildEmotes() {
  // 0 ... · 1 ! · 2 하트 · 3 ? · 4 음표 · 5 웃음 · 6 슬픔 · 7 화남
  const img = new Img(16 * 8, 16);
  for (let i = 0; i < 8; i++) {
    const t = new Img(16, 16);
    t.rrect(1, 1, 14, 11, '#fff8ec', 2); t.set(6, 12, '#fff8ec'); t.set(7, 12, '#fff8ec'); t.set(6, 13, '#fff8ec');
    t.hline(3, 11, 11, '#d9cbb3');
    const ink = '#2a1b14';
    if (i === 0) { for (const x of [4, 7, 10]) { t.rect(x, 6, 2, 2, ink); } }
    if (i === 1) { t.rect(7, 3, 2, 5, '#d8473b'); t.rect(7, 9, 2, 1, '#d8473b'); }
    if (i === 2) { const h = '#e0475b'; t.rect(4, 4, 3, 3, h); t.rect(9, 4, 3, 3, h); t.rect(5, 6, 6, 2, h); t.rect(6, 8, 4, 1, h); t.rect(7, 9, 2, 1, h); t.set(5, 5, '#ff9fb0'); }
    if (i === 3) { t.rect(6, 3, 4, 1, '#3f8fc8'); t.set(10, 4, '#3f8fc8'); t.set(10, 5, '#3f8fc8'); t.rect(8, 6, 2, 1, '#3f8fc8'); t.set(8, 7, '#3f8fc8'); t.set(8, 9, '#3f8fc8'); t.set(5, 4, '#3f8fc8'); }
    if (i === 4) { const m = '#7d5aa8'; t.rect(5, 7, 3, 2, m); t.vline(7, 3, 5, m); t.rect(8, 3, 3, 1, m); t.rect(10, 4, 1, 2, m); }
    if (i === 5) { // ^ ^ 웃는 눈 + 입 + 볼터치
      t.set(4, 5, ink); t.set(5, 4, ink); t.set(6, 5, ink); t.set(9, 5, ink); t.set(10, 4, ink); t.set(11, 5, ink);
      t.rect(6, 7, 4, 1, ink); t.rect(7, 8, 2, 1, '#e0475b'); t.set(3, 7, '#ff9fb0'); t.set(12, 7, '#ff9fb0');
    }
    if (i === 6) { // 슬픈 눈썹 + 눈물
      t.set(4, 4, ink); t.set(5, 5, ink); t.set(11, 4, ink); t.set(10, 5, ink); t.rect(5, 6, 1, 1, ink); t.rect(10, 6, 1, 1, ink);
      const w = '#5aa8e0'; t.set(4, 7, w); t.rect(4, 8, 1, 2, w); t.set(3, 9, w); t.rect(6, 9, 4, 1, ink); t.set(5, 8, ink); t.set(10, 8, ink);
    }
    if (i === 7) { // 💢 화남 마크: 네 모서리의 갈고리
      const r = '#d8473b', d = '#a8302a';
      for (const [x, y] of [[6, 2], [5, 3], [6, 3], [10, 2], [10, 3], [11, 3], [5, 7], [6, 7], [6, 8], [10, 7], [11, 7], [10, 8]]) t.set(x, y, r);
      for (const [x, y] of [[7, 4], [9, 4], [7, 6], [9, 6]]) t.set(x, y, d);
    }
    t.outline(O, 0.6);
    img.blit(t, i * 16, 0);
  }
  return img;
}

// ── 비전 기술 장애물 ─────────────────────────────────────
/** 가시덩굴 (풀베기): 짙은 덩굴이 얽힌 덤불 + 보라 가시 */
export function buildVine() {
  const t = new Img(16, 20), L = P.leaf;
  for (let y = 0; y < 20; y++) for (let x = 0; x < 16; x++) {
    const dx = (x + 0.5 - 8) / 7.5, dy = (y + 0.5 - 12) / 8.5;
    const r = Math.sqrt(dx * dx + dy * dy) + (vnoise(x / 2.5, y / 2.5, 71, 3) - 0.5) * 0.45;
    if (r > 1) continue;
    const light = -dx * 0.4 - dy * 0.8;
    t.set(x, y, light > 0.4 ? L.base : light > -0.1 ? L.d1 : L.d2);
  }
  // 얽힌 줄기
  for (const [x0, y0, x1, y1] of [[2, 16, 13, 6], [3, 7, 14, 15], [6, 18, 9, 3]]) t.line(x0, y0, x1, y1, '#4a3a1f');
  // 가시 · 열매
  for (const [x, y] of [[4, 9], [11, 8], [7, 13], [12, 14], [3, 14], [9, 5]]) { t.set(x, y, '#c8a0e0'); t.set(x + 1, y - 1, '#7a3a8a'); }
  t.outline(O, 0.6);
  return t;
}
/** 금 간 바위 (바위 부수기): 큰 바위에 하얗게 갈라진 금 */
export function buildCrackRock() {
  const s = P.stone, t = new Img(16, 18);
  for (let y = 0; y < 18; y++) for (let x = 0; x < 16; x++) {
    const dx = (x + 0.5 - 8) / 7.5, dy = (y + 0.5 - 10.5) / 7.5;
    const r = Math.sqrt(dx * dx + dy * dy) + (vnoise(x / 3, y / 3, 33, 3) - 0.5) * 0.2;
    if (r > 1) continue;
    const light = -dx * 0.5 - dy * 0.9;
    t.set(x, y, light > 0.5 ? s.l1 : light > 0.05 ? s.base : light > -0.5 ? s.d1 : s.d2);
  }
  // 번개 모양 금
  for (const [x0, y0, x1, y1] of [[8, 4, 6, 9], [6, 9, 9, 12], [9, 12, 7, 16], [6, 9, 3, 10], [9, 12, 12, 11]]) { t.line(x0, y0, x1, y1, s.d2); t.line(x0 + 1, y0, x1 + 1, y1, '#f4ecd8'); }
  t.outline(O, 0.6);
  return t;
}
/** 깎아지른 바위벽 (암석 오르기): 층층이 쌓인 바위 + 손잡이 홈 + 이끼 */
export function buildClimbWall() {
  const s = P.stone, t = new Img(16, 24);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 16; x++) {
    const edge = x === 0 || x === 15 ? 0.6 : 1;
    const band = Math.floor((y + (x % 3)) / 5) % 2;
    let c = band ? s.base : s.d1;
    if (hash2(x, y, 9) < 0.08) c = s.d2;
    if (x < 3) c = mix(c, s.l1, 0.4);
    if (edge < 1 && y % 4 === 0) continue;
    t.set(x, y, c);
  }
  for (const [x, y] of [[4, 4], [10, 7], [5, 11], [11, 15], [6, 19]]) { t.rect(x, y, 3, 1, s.d2); t.rect(x, y + 1, 3, 1, s.l2); }
  for (const [x, y] of [[2, 2], [12, 10], [3, 17]]) { t.set(x, y, '#5a8a3a'); t.set(x + 1, y, '#7aab4a'); }
  t.outline(O, 0.6);
  return t;
}
/** 동굴 바닥 구멍 + 사다리 (깊은 동굴로 내려감) */
export function buildCaveHole() {
  const t = new Img(16, 16);
  t.ellipse(8, 9, 7, 5, '#1a1418'); t.ellipse(8, 9, 5, 3.5, '#0a0809');
  for (let y = 4; y < 14; y++) { t.set(5, y, '#8a5a32'); t.set(10, y, '#8a5a32'); if (y % 3 === 0) t.hline(5, y, 6, '#b07a42'); }
  return t;
}

/** 동서남북의 탑 (바깥 모습): 3칸 너비 · 6칸 높이의 오래된 돌탑. 꼭대기에 빛받이 */
export function buildSpire() {
  const W = 48, H = 104, t = new Img(W, H);
  const st = ['#3a3c4c', '#6a6e84', '#8e94aa', '#b8bed0'];
  // 몸통: 위로 갈수록 살짝 좁아짐
  for (let y = 18; y < H - 2; y++) {
    const k = (y - 18) / (H - 20), half = 12 + k * 9;
    for (let x = Math.round(24 - half); x < Math.round(24 + half); x++) {
      const u = (x - (24 - half)) / (half * 2);
      let c = u < 0.18 ? st[3] : u < 0.55 ? st[2] : u < 0.85 ? st[1] : st[0];
      const row = Math.floor(y / 6), off = row % 2 ? 4 : 0;
      if (y % 6 === 0 || (x + off) % 8 === 0) c = u < 0.55 ? st[1] : st[0];
      if (vnoise(x / 3, y / 3, 17, 2) > 0.72) c = u < 0.55 ? st[1] : st[0];
      t.set(x, y, c);
    }
  }
  // 층을 나누는 띠 (세 줄)
  for (const y of [40, 62, 84]) { const k = (y - 18) / (H - 20), half = 13 + k * 9; t.rect(Math.round(24 - half), y, Math.round(half * 2), 3, st[0]); t.hline(Math.round(24 - half), y, Math.round(half * 2), st[3]); }
  // 창 (좁은 틈)
  for (const [x, y] of [[23, 26], [16, 48], [30, 48], [23, 68]]) { t.rect(x, y, 3, 8, '#16141e'); t.set(x + 1, y + 1, '#ffe58a'); t.set(x + 1, y + 2, '#c9a23a'); }
  // 문
  t.rect(18, H - 18, 12, 16, '#16141e'); t.rect(19, H - 17, 10, 15, '#2a2438');
  for (let i = 0; i < 6; i++) t.set(18 + i, H - 19 - Math.round(Math.sin((i / 5) * Math.PI / 2) * 3), st[3]), t.set(29 - i, H - 19 - Math.round(Math.sin((i / 5) * Math.PI / 2) * 3), st[0]);
  t.rect(21, H - 10, 6, 2, '#c9a23a'); t.set(24, H - 14, '#ffe58a');
  // 꼭대기: 톱니 난간 + 빛받이 수정
  t.rect(10, 14, 28, 5, st[1]); t.hline(10, 14, 28, st[3]);
  for (let x = 10; x < 38; x += 6) { t.rect(x, 9, 4, 5, st[2]); t.hline(x, 9, 4, st[3]); }
  t.rect(22, 3, 4, 8, '#8aecff'); t.set(23, 1, '#ffffff'); t.set(24, 2, '#ffffff'); t.rect(22, 3, 1, 8, '#d8faff'); t.rect(25, 3, 1, 8, '#3ab4e0');
  // 이끼 · 덩굴
  for (let i = 0; i < 26; i++) { const x = 6 + Math.floor(vnoise(i, 3, 5, 1) * 36), y = 30 + Math.floor(vnoise(i, 7, 9, 1) * 68); if (t.get?.(x, y)?.[3] !== 0) t.set(x, y, i % 3 ? '#4f8a4a' : '#7ab86a'); }
  t.outline('#1c1a26');
  return t;
}

/** 보물 상자 (탐험 보상) */
export function buildChest() {
  const t = new Img(16, 16);
  t.rect(2, 6, 12, 8, '#8a5a2a'); t.rect(2, 4, 12, 4, '#a8703a'); t.hline(3, 4, 10, '#c8904a'); t.rect(2, 8, 12, 1, '#5a3a1c');
  for (const x of [2, 13]) t.rect(x, 4, 1, 10, '#d0a030'); t.rect(2, 13, 12, 1, '#5a3a1c');
  t.rect(7, 7, 2, 3, '#ffd65a'); t.set(7, 8, '#8a5a1a'); t.hline(3, 5, 3, '#e0b070');
  t.outline('#2a1b14');
  return t;
}
/** 반짝이는 것 (숨은 물건): 작은 별빛 */
export function buildGlint() {
  const t = new Img(16, 16);
  for (const [x, y, c] of [[8, 10, '#ffffff'], [7, 10, '#fff4b0'], [9, 10, '#fff4b0'], [8, 9, '#fff4b0'], [8, 11, '#fff4b0'], [6, 10, '#ffd65a'], [10, 10, '#ffd65a'], [8, 8, '#ffd65a'], [8, 12, '#ffd65a'], [11, 7, '#fff4b0'], [5, 13, '#fff4b0']]) t.set(x, y, c);
  return t;
}

/** 빙판 미끄럼 바닥 타일 */
export function buildIceTile() {
  const t = new Img(16, 16);
  t.rect(0, 0, 16, 16, '#8cdaf8');
  t.rect(1, 1, 14, 14, '#aae9ff');
  t.hline(0, 0, 16, '#d6f7ff');
  t.line(2, 5, 6, 1, '#ffffff');
  t.line(3, 6, 7, 2, '#e8fbff');
  t.line(9, 13, 14, 8, '#ffffff');
  t.line(10, 14, 14, 10, '#72c2ea');
  return t;
}

/** 방향 강제 이동 패드 (4프레임: 0=위, 1=오른쪽, 2=아래, 3=왼쪽) */
export function buildArrowPad() {
  const t = new Img(64, 16);
  for (let f = 0; f < 4; f++) {
    const ox = f * 16;
    t.rect(ox + 1, 1, 14, 14, '#242e40');
    t.rect(ox + 2, 2, 12, 12, '#34445c');
    const drawPx = (px, py, c) => {
      let rx = px, ry = py;
      if (f === 1) { rx = 15 - py; ry = px; }
      else if (f === 2) { rx = 15 - px; ry = 15 - py; }
      else if (f === 3) { rx = py; ry = 15 - px; }
      t.set(ox + rx, ry, c);
    };
    // 위쪽 화살표 원형 → 회전
    for (const [x, y] of [[7, 3], [8, 3], [6, 4], [7, 4], [8, 4], [9, 4], [5, 5], [6, 5], [9, 5], [10, 5], [4, 6], [5, 6], [10, 6], [11, 6], [7, 7], [8, 7], [6, 8], [7, 8], [8, 8], [9, 8], [5, 9], [6, 9], [9, 9], [10, 9], [4, 10], [5, 10], [10, 10], [11, 10]]) {
      drawPx(x, y, y <= 6 ? '#88f4ff' : '#40d0f0');
    }
  }
  return t;
}

/** 워프 패드 (같은 맵 순간이동) */
export function buildWarpPad() {
  const t = new Img(16, 16);
  t.ellipse(8, 8, 7, 7, '#222838');
  t.ellipse(8, 8, 5, 5, '#b8f2ff');
  t.ellipse(8, 8, 3, 3, '#ffffff');
  t.set(8, 8, '#7ae0ff');
  return t;
}

/** 바닥 스위치 버튼 (2프레임: 0=올라옴, 1=눌림) */
export function buildSwitchBtn() {
  const t = new Img(32, 16);
  // frame 0: 올라온 버튼
  t.rect(2, 2, 12, 12, '#2a303c');
  t.rect(3, 3, 10, 10, '#4a5366');
  t.ellipse(8, 7, 3.6, 3.6, '#ffffff');
  t.ellipse(8, 6, 2.5, 2.2, '#e4e8f0');
  // frame 1: 눌린 버튼
  t.rect(18, 2, 12, 12, '#2a303c');
  t.rect(19, 3, 10, 10, '#3e4656');
  t.ellipse(24, 9, 3.6, 3.2, '#b0b8c8');
  return t;
}

/** 스위치로 열리는 전자문 */
export function buildGateBar() {
  const t = new Img(16, 16);
  t.rect(0, 2, 3, 12, '#3c4454');
  t.rect(13, 2, 3, 12, '#3c4454');
  t.hline(0, 2, 3, '#727e94');
  t.hline(13, 2, 3, '#727e94');
  t.rect(3, 5, 10, 2, '#ffd0dc');
  t.rect(3, 9, 10, 2, '#ffd0dc');
  t.hline(3, 6, 10, '#ffffff');
  t.hline(3, 10, 10, '#ffffff');
  return t;
}

/** 마을 모닥불 (파이어 캠프): 4프레임 2D 도트 애니메이션 (96x24 · 돌 테두리 + 장작 + 춤추는 불꽃) */
export function buildCampfire() {
  const sheet = new Img(24 * 4, 24), s = P.stone, w = P.wood;
  const frames = [
    { lean: 0, h: 0, tip: [12, 5], tip2: [9, 8], tip3: [15, 9], sparks: [[9, 4, '#ffe66a'], [16, 5, '#ff9a2e'], [12, 2, '#fff5a8']] },
    { lean: -1, h: 1, tip: [11, 4], tip2: [8, 9], tip3: [14, 7], sparks: [[14, 3, '#fff08a'], [7, 6, '#ff7a24'], [10, 2, '#ffd654']] },
    { lean: 1, h: -1, tip: [13, 5], tip2: [10, 7], tip3: [16, 8], sparks: [[10, 3, '#fff08a'], [17, 5, '#ffd048'], [13, 2, '#ffae38']] },
    { lean: 0, h: 1, tip: [12, 4], tip2: [9, 7], tip3: [15, 7], sparks: [[11, 1, '#fff4a0'], [15, 3, '#ff8e28'], [8, 5, '#ffe058']] },
  ];
  frames.forEach((fr, i) => {
    const t = new Img(24, 24);
    // 숯불 바닥
    t.ellipse(12, 18, 9, 4.8, '#3b2014');
    t.ellipse(12, 17, 6, 3.2, '#8c2814');
    // 둥근 돌 테두리
    for (const [sx, sy] of [[4, 17], [7, 20], [12, 21], [17, 20], [20, 17], [18, 14], [12, 13], [6, 14]]) {
      t.ellipse(sx, sy, 2.3, 1.7, s.base);
      t.set(sx - 1, sy - 1, s.l1);
      t.set(sx + 1, sy + 1, s.d1);
    }
    // 엇갈린 장작 (불빛 반사 하이라이트 포함)
    t.line(6, 19, 18, 14, w.d1); t.line(6, 18, 18, 13, w.base);
    t.line(6, 14, 18, 19, w.d1); t.line(6, 13, 18, 18, w.l1);
    t.set(9, 16, '#ff7a28'); t.set(15, 16, '#ff7a28');
    // 돌·장작에만 깔끔한 외곽선 적용 (불꽃은 발광 느낌을 살리기 위해 따뜻한 암적색 테두리)
    t.outline(O, 0.55);

    // 춤추는 2D 도트 불꽃 (4프레임 자연스러운 화염 혀)
    const cx = 12 + fr.lean;
    // 외곽 암적색·주황 불꽃 바디
    t.ellipse(12, 15.5, 5.4, 3.8, '#c82a1a');
    t.ellipse(cx, 13 - fr.h * 0.4, 4.4, 4.5 + fr.h * 0.4, '#e8481a');
    t.ellipse(cx, 12.2 - fr.h * 0.3, 3.4, 3.9 + fr.h * 0.3, '#ff781f');
    // 좌우·중앙 자연스럽게 꺾이는 불꽃 혀 (외곽선 없이 부드럽게 가늘어짐)
    const [tx, ty] = fr.tip;
    t.rect(tx - 1, ty + 3, 3, 4, '#ff681c');
    t.rect(tx - (fr.lean < 0 ? 1 : 0), ty + 1, 2, 3, '#ffad2a');
    t.set(tx, ty, '#ffe668');
    const [l2x, l2y] = fr.tip2;
    t.rect(l2x, l2y + 2, 2, 4, '#e8481a');
    t.set(l2x + (i % 2), l2y + 1, '#ff9824');
    const [r2x, r2y] = fr.tip3;
    t.rect(r2x - 1, r2y + 2, 2, 4, '#e8481a');
    t.set(r2x - (i % 2), r2y + 1, '#ff9824');
    // 밝은 노랑·백열 중심 코어
    t.ellipse(cx, 13.5, 2.3, 2.8, '#ffc838');
    t.ellipse(12, 14.2, 1.5, 2.0, '#fff394');
    t.set(12, 15, '#ffffff');
    t.set(12 + fr.lean, 14, '#fffce6');
    // 화염 위로 튀어오르는 2D 픽셀 불티
    for (const [px, py, col] of fr.sparks) t.set(px, py, col);
    sheet.blit(t, i * 24, 0);
  });
  return sheet;
}

/** 바다 소용돌이 (4프레임 회전 애니메이션, 24x24) */
export function buildWhirlpool() {
  const sheet = new Img(24 * 4, 24);
  for (let f = 0; f < 4; f++) {
    const t = new Img(24, 24);
    const a0 = (f * Math.PI) / 2;
    t.ellipse(12, 13, 10, 7.5, '#0b3564');
    t.ellipse(12, 13, 7.5, 5.5, '#135492');
    t.ellipse(12, 13, 4.2, 3.0, '#071c3a');
    for (let arm = 0; arm < 3; arm++) {
      for (let k = 0; k < 14; k++) {
        const ang = a0 + arm * ((Math.PI * 2) / 3) + k * 0.34;
        const r = 2.2 + k * 0.56;
        const x = Math.round(12 + Math.cos(ang) * r);
        const y = Math.round(13 + Math.sin(ang) * r * 0.72);
        t.set(x, y, k > 9 ? '#d8f8ff' : k > 5 ? '#66dcff' : '#2ea0dc');
        if (k > 7) t.set(x + 1, y, '#9eeeff');
      }
    }
    t.ellipse(12, 13, 2.2, 1.5, '#030e24');
    sheet.blit(t, f * 24, 0);
  }
  return sheet;
}

/** 조류 비석 (해신의 바다 퍼즐 기믹 스위치 — 산호·사파이어 룬 오벨리스크) */
export function buildTideSeal() {
  const t = new Img(24, 32);
  // 수면 위 돌 받침대
  t.ellipse(12, 28, 9, 3.6, '#1f4f6e');
  t.ellipse(12, 27, 8, 3.0, '#5a788c');
  t.rect(7, 8, 10, 19, '#6a8498');
  t.rect(8, 9, 3, 17, '#94b2c4');
  t.rect(14, 9, 3, 17, '#486074');
  // 뾰족한 상단 관
  t.rect(8, 5, 8, 4, '#7e9cb0');
  t.rect(10, 3, 4, 3, '#a4c4d8');
  // 중앙 빛나는 해류 룬 문양
  t.rect(10, 11, 4, 4, '#38d8ff');
  t.rect(11, 12, 2, 2, '#e4ffff');
  t.vline(12, 15, 8, '#38d8ff');
  t.hline(9, 18, 7, '#6ef0ff');
  t.set(9, 17, '#a8f6ff'); t.set(15, 17, '#a8f6ff');
  // 붉은 산호 장식
  t.rect(6, 22, 2, 4, '#e65878'); t.set(5, 23, '#ff98b0');
  t.rect(16, 21, 2, 5, '#e65878'); t.set(18, 22, '#ff98b0');
  t.outline(O, 0.55);
  return t;
}

/** 해신의 제단 (전설 물 루미 해랑이 강림하는 48x36 산호·진주 성소 제단) */
export function buildSeaAltar() {
  const t = new Img(48, 36);
  // 원형 대리석 수중 기단
  t.ellipse(24, 28, 21, 7.2, '#2d5878');
  t.ellipse(24, 26, 20, 6.4, '#88b4cc');
  t.ellipse(24, 25, 16, 4.8, '#b6dce8');
  // 중앙 제단석
  t.rect(16, 14, 16, 12, '#6a96b2');
  t.rect(17, 15, 14, 10, '#96c4dc');
  t.rect(14, 12, 20, 3, '#c8ecf8');
  // 황금 삼지창 문양 + 거대 진주 구체
  t.ellipse(24, 9, 5, 5, '#38d8ff');
  t.ellipse(23, 8, 3, 3, '#aef8ff');
  t.set(22, 7, '#ffffff');
  t.rect(17, 17, 14, 2, '#ffd65a');
  t.rect(23, 16, 2, 7, '#ffd65a');
  // 좌우 산호 기둥
  for (const x of [9, 36]) {
    t.rect(x, 12, 3, 14, '#7aa4bc');
    t.rect(x - 1, 10, 5, 3, '#d8f4ff');
    t.set(x + 1, 9, '#6ef0ff');
  }
  t.outline(O, 0.55);
  return t;
}

/** 농장 집 오른편 「루미 부화장」 (3×2칸 자리, 집과 같은 판자 벽 + 슁글 지붕, 알 모양 둥근 창) */
export function buildHatchery() {
  const W = 60, H = 62;
  const t = new Img(W, H);
  const w = P.wood, s = P.stone;
  const roof = { d2: '#6a2a3a', d1: '#8c3a48', base: '#c0565e', l1: '#de7a74', l2: '#f2a28e' };
  const wallTop = 30, wallBot = 54, wx0 = 6, wx1 = 53;
  // 벽 (크림색 가로 판자)
  for (let y = wallTop; y < wallBot; y++) for (let x = wx0; x <= wx1; x++) {
    const row = (y - wallTop) % 4;
    let c = row === 3 ? '#c9a77a' : row === 0 ? '#fff4dc' : '#f4e2bf';
    if (row !== 3 && hash2(x, y, 21) < 0.06) c = '#e8d2a8';
    if (x > wx1 - 3) c = mix(c, '#b8956a', 0.45);
    t.set(x, y, c);
  }
  // 모서리 기둥
  for (const x0 of [wx0, wx1 - 2]) { t.rect(x0, wallTop, 3, wallBot - wallTop, w.base); t.vline(x0, wallTop, wallBot - wallTop, w.l1); t.vline(x0 + 2, wallTop, wallBot - wallTop, w.d1); }
  // 기초석
  for (let x = wx0 - 1; x <= wx1 + 1; x += 5) { t.rect(x, wallBot, 5, 4, s.base); t.hline(x, wallBot, 5, s.l2); t.vline(x + 4, wallBot, 4, s.d1); }
  t.hline(wx0 - 1, wallBot + 3, wx1 - wx0 + 3, s.d2);
  // 처마 그림자
  t.rect(wx0, wallTop, wx1 - wx0 + 1, 2, withAlpha('#3b2213', 0.5));
  // 문 (가운데, 둥근 윗부분)
  const dx0 = 25, dw = 10, dy0 = 39;
  t.rrect(dx0 - 1, dy0 - 2, dw + 2, wallBot - dy0 + 2, '#f8eedc', 3);
  t.rrect(dx0, dy0, dw, wallBot - dy0, '#8a5432', 3);
  for (let x = dx0 + 1; x < dx0 + dw - 1; x += 3) t.rect(x, dy0 + 2, 2, wallBot - dy0 - 2, '#a26a40');
  t.set(dx0 + dw - 3, dy0 + 8, P.gold.l1); t.set(dx0 + dw - 3, dy0 + 9, P.gold.d1);
  t.hline(dx0, wallBot - 1, dw, '#4a2c18');
  // 알 모양 창문 2개 (안에 따뜻한 부화 등불 + 알)
  const eggWin = (cx, cy) => {
    t.ellipse(cx, cy, 6, 7.5, '#f8eedc');
    t.ellipse(cx, cy, 4.6, 6, P.glass.warm2);
    t.ellipse(cx - 0.6, cy - 1, 3.4, 4.4, P.glass.warm);
    t.ellipse(cx, cy + 1.5, 2.2, 2.8, '#fffaf0');
    t.set(cx - 1, cy, '#ffffff'); t.set(cx + 1, cy + 3, '#e8c88a'); t.set(cx - 1, cy + 3, '#7fc0de');
    t.hline(cx - 4, cy + 5, 9, '#c9a77a');
  };
  eggWin(15, 41); eggWin(45, 41);
  // 문 옆 작은 화분
  for (const fx of [20, 38]) { t.rect(fx, 50, 3, 4, '#b06a3c'); t.hline(fx, 50, 3, '#d08a52'); t.set(fx, 49, P.leaf.l1); t.set(fx + 1, 48, '#ff8fb1'); t.set(fx + 2, 49, P.leaf.base); }

  // 지붕 (박공 앞면 + 슁글)
  const roofTop = 8, roofBot = 32;
  for (let y = roofTop; y < roofBot; y++) {
    const tt = (y - roofTop) / (roofBot - roofTop);
    const inset = Math.round(9 * (1 - tt));
    const x0 = 1 + inset, x1 = W - 2 - inset;
    for (let x = x0; x <= x1; x++) {
      const row = Math.floor((y - roofTop) / 4), ry = (y - roofTop) % 4;
      const bx = (x + (row % 2) * 3) % 6;
      let c = ry === 3 ? roof.d1 : ry === 0 ? roof.l1 : roof.base;
      if (bx === 5 && ry < 3) c = roof.d1;
      if (ry === 1 && bx < 2) c = roof.l2;
      if (x > x1 - 2) c = mix(c, roof.d2, 0.6);
      if (x < x0 + 2) c = mix(c, roof.l2, 0.3);
      t.set(x, y, c);
    }
  }
  t.rect(10, roofTop - 2, W - 20, 3, roof.d1); t.hline(10, roofTop - 2, W - 20, roof.l1);
  t.rect(0, roofBot - 1, W, 2, w.d1); t.hline(0, roofBot - 1, W, w.l1);
  // 지붕 위 큰 알 간판 (금테)
  const ex = 30, ey = 16;
  t.ellipse(ex, ey, 7, 8.5, P.gold.d1);
  t.ellipse(ex, ey, 6, 7.5, '#fff8ec');
  t.ellipse(ex - 1.5, ey - 2, 3, 3.5, '#ffffff');
  for (const [x, y] of [[ex + 2, ey - 1], [ex - 2, ey + 3], [ex + 3, ey + 4]]) { t.set(x, y, '#7fd3ff'); t.set(x + 1, y, '#57a6d8'); }
  for (const [x, y] of [[ex - 3, ey - 4], [ex + 1, ey + 2]]) t.set(x, y, '#ff8fb1');
  t.rect(ex - 5, ey + 7, 11, 2, P.gold.base); t.hline(ex - 5, ey + 7, 11, P.gold.l1);
  // 굴뚝 대신 따뜻한 환기구
  t.rect(46, 4, 6, 8, s.base); t.hline(46, 4, 6, s.l2); t.vline(51, 4, 8, s.d1); t.rect(45, 3, 8, 2, s.d1);
  t.outline(O, 0.55);
  return t;
}

/** 부화장 예정지: 흙 자리 + 말뚝 · 줄 + 알 그림 팻말 */
export function buildHatcheryLot() {
  const W = 52, H = 44;
  const t = new Img(W, H);
  const d = P.dirt, w = P.wood;
  // 흙 바닥 (3×2칸)
  for (let y = 14; y < 42; y++) for (let x = 3; x < 49; x++) {
    const e = Math.min(x - 3, 48 - x, y - 14, 41 - y);
    if (e < 1 && hash2(x, y, 5) < 0.5) continue;
    let c = hash2(x, y, 7) < 0.12 ? d.d1 : hash2(x, y, 9) < 0.1 ? d.l1 : d.base;
    if (hash2(x, y, 11) < 0.03) c = d.peb;
    t.set(x, y, c);
  }
  // 말뚝 4개 + 줄
  const posts = [[4, 18], [46, 18], [4, 40], [46, 40]];
  t.hline(5, 12, 42, '#f2e2b0'); t.hline(5, 34, 42, '#f2e2b0');
  t.vline(5, 13, 22, '#e0cf9c'); t.vline(46, 13, 22, '#e0cf9c');
  for (const [px, py] of posts) { t.rect(px, py - 8, 3, 9, w.base); t.vline(px, py - 8, 9, w.l1); t.vline(px + 2, py - 8, 9, w.d1); t.hline(px, py - 9, 3, w.l2); }
  // 팻말 (알 그림)
  t.rect(25, 24, 2, 16, w.d1); t.vline(25, 24, 16, w.base);
  t.rrect(14, 6, 24, 18, '#e8c890', 2); t.rect(15, 7, 22, 1, '#f6dcaa'); t.hline(15, 22, 22, '#b8925a');
  t.ellipse(26, 15, 4.5, 5.5, '#fff8ec'); t.ellipse(25, 13.5, 1.8, 2, '#ffffff');
  t.set(27, 16, '#7fd3ff'); t.set(24, 17, '#ff8fb1');
  t.hline(17, 9, 4, '#8a6a4c'); t.hline(31, 9, 4, '#8a6a4c'); t.hline(17, 20, 3, '#8a6a4c'); t.hline(32, 20, 3, '#8a6a4c');
  t.outline(O, 0.55);
  return t;
}
