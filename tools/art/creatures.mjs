// 루미(오리지널 몬스터) 파라메트릭 픽셀아트 생성기
// 한 종 = 32x32 프레임 × [정면 2, 측면(왼쪽) 2, 뒷면 2] = 192x32 시트
// 배틀 화면에서는 같은 프레임을 정수배 확대해서 사용
import { Img, HiImg, mix, darken, lighten, withAlpha } from './lib/img.mjs';
import { P } from './lib/palette.mjs';
import { SOLARIS_NEW_ART } from '../data/solaris-lumis-spec.mjs';
import { renderCreaturePixel, scaleNN } from './creature-engine.mjs';

const O = P.outline;
export const CF = 32;
export const CVIEWS = ['down', 'left', 'up'];
export const STARTER_COORD_SPECIES = ['saerok', 'chalang', 'morak'];
export const LUMI_COORD_IDS = [
  'lumi_ribbon', 'lumi_scarf', 'lumi_goggles', 'lumi_flower', 'lumi_helmet',
  'lumi_cape', 'lumi_shades', 'lumi_earmuff', 'lumi_crown',
];

const tone = (d, b, l) => ({ d, b, l });

/** 음영 타원: 좌상단 광원 + 5단 셀 셰이딩(깊은 그림자 · 림 라이트 · 하이라이트 · 반사광) */
/** 부드러운 계단 (0..1) */
const smooth = (e0, e1, v) => { const k = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
/** 고해상도 타원 음영: 같은 5단 색을 부드러운 그라데이션으로 이어 칠함 + 반짝이는 하이라이트 */
function sEllHi(t, cx, cy, rx, ry, pal, rim, spec) {
  const S = t.S, deep = darken(pal.d, 0.22), hi = lighten(pal.l, 0.34), bounce = mix(pal.b, pal.l, 0.25);
  for (let y = Math.floor((cy - ry - 1) * S); y <= Math.ceil((cy + ry + 1) * S); y++) for (let x = Math.floor((cx - rx - 1) * S); x <= Math.ceil((cx + rx + 1) * S); x++) {
    const dx = ((x + 0.5) / S - cx) / rx, dy = ((y + 0.5) / S - cy) / ry, r = dx * dx + dy * dy;
    if (r > 1) continue;
    const lit = dx * 0.58 + dy * 0.82;
    let c = pal.b;
    c = mix(c, pal.l, smooth(-0.24, -0.46, lit));
    if (rim) { c = mix(c, pal.d, smooth(0.36, 0.54, lit)); c = mix(c, deep, smooth(0.72, 0.9, lit)); }
    if (rim) c = mix(c, bounce, smooth(0.6, 0.9, dy) * smooth(0.5, 0.85, r) * (1 - smooth(0, 0.3, dx)) * 0.7);
    if (spec) {
      // 왼쪽 위 반짝임: 가운데가 가장 밝은 둥근 광택
      const sd = Math.hypot(dx + 0.38, dy + 0.46);
      c = mix(c, hi, (1 - smooth(0.08, 0.3, sd)) * 0.9);
    }
    t.setHi(x, y, c);
  }
}
function sEll(t, cx, cy, rx, ry, pal, { rim = true, spec = true } = {}) {
  if (t.S > 1) return sEllHi(t, cx, cy, rx, ry, pal, rim, spec);
  const deep = darken(pal.d, 0.22);
  const hi = lighten(pal.l, 0.34);
  const bounce = mix(pal.b, pal.l, 0.25);
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, r = dx * dx + dy * dy;
    if (r > 1) continue;
    const lit = dx * 0.58 + dy * 0.82;
    let c = pal.b;
    if (rim && lit > 0.78) c = deep;
    else if (rim && lit > 0.44) c = pal.d;
    else if (spec && dx < -0.15 && dy < -0.25 && lit < -0.62 && r > 0.16 && r < 0.78) c = hi;
    else if (lit < -0.34) c = pal.l;
    else if (rim && dy > 0.72 && dx < 0.15 && r > 0.55) c = bounce;
    t.set(x, y, c);
  }
}
function tri(t, a, b, c, col) {
  const minY = Math.floor(Math.min(a[1], b[1], c[1])), maxY = Math.ceil(Math.max(a[1], b[1], c[1]));
  const minX = Math.floor(Math.min(a[0], b[0], c[0])), maxX = Math.ceil(Math.max(a[0], b[0], c[0]));
  const s = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1]);
  if (t.S > 1) {
    const S = t.S;
    for (let y = minY * S; y <= (maxY + 1) * S; y++) for (let x = minX * S; x <= (maxX + 1) * S; x++) {
      const p = [(x + 0.5) / S, (y + 0.5) / S];
      const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a);
      const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(neg && pos)) t.setHi(x, y, col);
    }
    return;
  }
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const p = [x + 0.5, y + 0.5];
    const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a);
    const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    if (!(neg && pos)) t.set(x, y, col);
  }
}
function star(t, cx, cy, r, pal) {
  tri(t, [cx, cy - r], [cx - r * 0.6, cy + r * 0.7], [cx + r * 0.6, cy + r * 0.7], pal.b);
  tri(t, [cx - r, cy - r * 0.2], [cx + r, cy - r * 0.2], [cx, cy + r * 0.45], pal.b);
  t.set(Math.round(cx), Math.round(cy - r * 0.3), pal.l); t.set(Math.round(cx - 1), Math.round(cy), pal.l);
}

// ── 부위 ────────────────────────────────────────────────
function ears(t, c, hx, hy, r, view, f) {
  const a = c.accent ?? c.pal, pal = c.pal;
  const mir = (fn) => { fn(-1); if (view !== 'left') fn(1); };
  const sideShift = view === 'left' ? 2 : 0;
  switch (c.ears) {
    case 'long': mir((s) => { const ex = hx + s * 3.2 + sideShift; sEll(t, ex, hy - r - 3, 1.9, 5.2, pal); if (view !== 'up') t.vline(Math.round(ex), Math.round(hy - r - 5), 5, c.earInner ?? '#ffb8c8'); }); break;
    case 'pointy': mir((s) => { const ex = hx + s * 4.2 + sideShift; tri(t, [ex - 2.6, hy - r + 3], [ex + s * 0.8, hy - r - 5], [ex + 2.6, hy - r + 3], pal.b); if (view !== 'up') tri(t, [ex - 1.2, hy - r + 2], [ex + s * 0.6, hy - r - 2.5], [ex + 1.2, hy - r + 2], c.earInner ?? '#3a2418'); }); break;
    case 'floppy': mir((s) => { // 강아지: 잎사귀 모양으로 늘어진 귀
      const ex = hx + s * (r - 0.5) + sideShift; sEll(t, ex, hy - 1, 2.2, 4.2, a);
      t.line(ex, hy - 4, ex, hy + 2, a.d);
    }); if (view !== 'up') { t.line(hx + sideShift, hy - r + 1, hx + sideShift + 1, hy - r - 3, P.bark.l1); sEll(t, hx + sideShift + 2.5, hy - r - 3.5, 2, 1.3, a); sEll(t, hx + sideShift - 1.5, hy - r - 3, 1.6, 1.1, a); } break;
    case 'leafantler': { // 새록 2단계(푸름록): 늘어진 큰 잎귀 + 양갈래 새싹 뿔
      mir((s) => {
        const ex = hx + s * (r - 0.3) + sideShift;
        sEll(t, ex, hy - 0.5, 2.5, 4.8, a);
        t.line(ex, hy - 4.5, ex, hy + 3, a.d);
        const ax = hx + s * 2.2 + sideShift, ay = hy - r + 1;
        t.line(ax, ay, ax + s * 2.2, ay - 4.5, P.bark.l1);
        sEll(t, ax + s * 2.8, ay - 5.2, 2.2, 1.4, a);
      });
      if (view !== 'up') sEll(t, hx + sideShift, hy - r - 1.5, 1.6, 1.6, tone('#d89a28', '#ffe066', '#fff8c0'));
      break;
    }
    case 'forestcrown': { // 새록 3단계(숲왕록): 웅장한 숲뿔 + 황금 꽃별 왕관 + 긴 에메랄드 잎귀
      mir((s) => {
        const ex = hx + s * (r + 0.1) + sideShift;
        sEll(t, ex, hy, 2.7, 5.4, a);
        t.line(ex, hy - 5, ex, hy + 4, a.d);
        const ax = hx + s * 2.6 + sideShift, ay = hy - r + 1.5;
        t.line(ax, ay, ax + s * 3.0, ay - 5.5, P.bark.l1);
        t.line(ax + s * 1.8, ay - 3.2, ax + s * 4.6, ay - 4.2, P.bark.l1);
        sEll(t, ax + s * 3.2, ay - 6.2, 2.5, 1.6, a);
        sEll(t, ax + s * 5.0, ay - 4.5, 1.8, 1.3, a);
      });
      star(t, hx + sideShift, hy - r - 2.8, 3.3, tone('#c98a1e', '#ffd65a', '#fff8c8'));
      break;
    }
    case 'catdrop': mir((s) => { // 고양이: 끝이 물방울인 뾰족 귀
      const ex = hx + s * 4.3 + sideShift; tri(t, [ex - 2.8, hy - r + 3], [ex + s * 0.6, hy - r - 4], [ex + 2.8, hy - r + 3], pal.b);
      if (view !== 'up') tri(t, [ex - 1.3, hy - r + 2], [ex + s * 0.5, hy - r - 1.5], [ex + 1.3, hy - r + 2], '#ffc8d8');
      sEll(t, ex + s * 0.6, hy - r - 4.5, 1.4, 1.6, a);
    }); break;
    case 'wavecat': { // 찰랑 2단계(물결냥): 큰 파도지느러미 고양이 귀 + 이마 물방울 보석
      mir((s) => {
        const ex = hx + s * 4.5 + sideShift;
        tri(t, [ex - 2.9, hy - r + 3.2], [ex + s * 1.0, hy - r - 3.6], [ex + 2.9, hy - r + 3.2], pal.b);
        if (view !== 'up') tri(t, [ex - 1.3, hy - r + 2.2], [ex + s * 0.7, hy - r - 1.4], [ex + 1.3, hy - r + 2.2], '#a8f0ff');
        sEll(t, ex + s * 1.1, hy - r - 4.0, 1.7, 1.8, a);
        t.set(Math.round(ex + s * 0.9), Math.round(hy - r - 4.5), '#ffffff');
      });
      if (view !== 'up') sEll(t, hx + sideShift, hy - r + 1.2, 1.5, 1.8, tone('#1a88c8', '#78ecff', '#ffffff'));
      break;
    }
    case 'tidecrown': { // 찰랑 3단계(해령표범): 날렵한 바다표범 귀 + 파도 삼지창 왕관 + 진주별
      mir((s) => {
        const ex = hx + s * 4.7 + sideShift;
        tri(t, [ex - 3.0, hy - r + 3.5], [ex + s * 1.7, hy - r - 4.2], [ex + 2.6, hy - r + 3.0], pal.d);
        tri(t, [ex - 2.1, hy - r + 3.0], [ex + s * 1.4, hy - r - 3.6], [ex + 1.9, hy - r + 2.8], pal.b);
        if (view !== 'up') tri(t, [ex - 1.1, hy - r + 2.2], [ex + s * 0.9, hy - r - 1.6], [ex + 1.1, hy - r + 2.2], '#98f2ff');
        tri(t, [ex + s * 0.5, hy - r - 1.4], [ex + s * 3.0, hy - r - 4.8], [ex + s * 2.0, hy - r - 1.0], a.b);
        sEll(t, ex + s * 2.5, hy - r - 4.5, 1.4, 1.4, a);
      });
      // 중앙 파도 왕관 + 진주빛 별
      tri(t, [hx - 3.0 + sideShift, hy - r + 1], [hx - 2.2 + sideShift, hy - r - 3.4], [hx - 0.8 + sideShift, hy - r + 0.5], a.b);
      tri(t, [hx + 3.0 + sideShift, hy - r + 1], [hx + 2.2 + sideShift, hy - r - 3.4], [hx + 0.8 + sideShift, hy - r + 0.5], a.b);
      star(t, hx + sideShift, hy - r - 2.4, 2.8, tone('#2090cc', '#98f4ff', '#ffffff'));
      break;
    }
    case 'flamelong': mir((s) => { // 토끼: 끝에 불꽃이 피는 긴 귀
      const ex = hx + s * 3 + sideShift; sEll(t, ex, hy - r - 1.5, 1.9, 4.2, pal);
      if (view !== 'up') t.vline(Math.round(ex), Math.round(hy - r - 3), 4, '#ffd0b0');
      tri(t, [ex - 2.2, hy - r - 4], [ex + s * 0.4 + (f ? 0.6 : -0.6), hy - r - 9], [ex + 2.2, hy - r - 4], '#ff9a3a');
      tri(t, [ex - 1, hy - r - 4.5], [ex + (f ? 0.4 : -0.4), hy - r - 7.5], [ex + 1, hy - r - 4.5], '#ffd65a');
    }); break;
    case 'blazelong': { // 모락 2단계(불티토끼): 늠름한 쌍불꽃 긴 귀 + 이마 불티 마크
      mir((s) => {
        const ex = hx + s * 3.2 + sideShift;
        sEll(t, ex, hy - r - 1.4, 2.1, 3.8, pal);
        if (view !== 'up') t.vline(Math.round(ex), Math.round(hy - r - 3), 4, '#ffb890');
        tri(t, [ex - 2.5, hy - r - 3.2], [ex + s * 0.7 + (f ? 0.7 : -0.7), hy - r - 7.6], [ex + 2.5, hy - r - 3.2], '#e84818');
        tri(t, [ex - 1.7, hy - r - 3.5], [ex + s * 0.4 + (f ? 0.5 : -0.5), hy - r - 6.6], [ex + 1.7, hy - r - 3.5], '#ff9a2e');
        tri(t, [ex - 0.8, hy - r - 3.8], [ex + (f ? 0.3 : -0.3), hy - r - 5.6], [ex + 0.8, hy - r - 3.8], '#fff080');
      });
      if (view !== 'up') tri(t, [hx - 1.5 + sideShift, hy - r + 2], [hx + sideShift, hy - r - 1.6], [hx + 1.5 + sideShift, hy - r + 2], '#ffd65a');
      break;
    }
    case 'solarcrown': { // 모락 3단계(화염도약신): 뻗은 태양불꽃 쌍귀 + 황금 태양 왕관
      mir((s) => {
        const ex = hx + s * 3.6 + sideShift;
        sEll(t, ex + s * 0.6, hy - r - 1.4, 2.3, 3.8, pal);
        if (view !== 'up') t.vline(Math.round(ex + s * 0.4), Math.round(hy - r - 3), 4, '#ffd08a');
        tri(t, [ex - 2.4, hy - r - 3.2], [ex + s * 1.6 + (f ? 0.8 : -0.8), hy - r - 7.8], [ex + 2.6, hy - r - 3.0], '#d42c10');
        tri(t, [ex - 1.6, hy - r - 3.4], [ex + s * 1.1 + (f ? 0.5 : -0.5), hy - r - 6.8], [ex + 1.8, hy - r - 3.2], '#ff8820');
        tri(t, [ex - 0.8, hy - r - 3.8], [ex + s * 0.6 + (f ? 0.3 : -0.3), hy - r - 5.8], [ex + 0.9, hy - r - 3.6], '#fff498');
      });
      star(t, hx + sideShift, hy - r - 2.2, 2.9, tone('#d85810', '#ffd848', '#fffad0'));
      break;
    }
    case 'round': mir((s) => { sEll(t, hx + s * 5 + sideShift, hy - r + 1.5, 2.6, 2.6, pal); if (view !== 'up') t.set(Math.round(hx + s * 5 + sideShift), Math.round(hy - r + 1.5), c.belly); }); break;
    case 'drop': mir((s) => { const ex = hx + s * 5.2 + sideShift; sEll(t, ex, hy - r + 1, 2.4, 2.4, a); tri(t, [ex - 2, hy - r], [ex + s * 1.5, hy - r - 5], [ex + 2, hy - r], a.b); t.set(Math.round(ex - 1), Math.round(hy - r), a.l); }); break;
    case 'antler': mir((s) => {
      const bx = hx + s * 2.5 + sideShift, by = hy - r + 1;
      t.line(bx, by, bx + s * 2, by - 5, P.bark.l1); t.line(bx + s * 2, by - 3, bx + s * 4, by - 4, P.bark.l1);
      sEll(t, bx + s * 2.5, by - 6.5, 2.2, 1.6, a); sEll(t, bx + s * 4.8, by - 5, 1.6, 1.2, a);
    }); break;
    case 'crest': for (const [dx, h] of [[-3, 4], [0, 6], [3, 4]]) { const x = hx + dx + sideShift; tri(t, [x - 2, hy - r + 2], [x + (f ? 0.6 : -0.6), hy - r - h], [x + 2, hy - r + 2], a.b); t.set(Math.round(x), Math.round(hy - r - 1), a.l); } break;
    case 'feather': for (const dx of [-2, 0, 2]) { const x = hx + dx + sideShift; t.line(x, hy - r + 1, x + dx * 0.5, hy - r - 3 - (dx === 0 ? 2 : 0), a.b); t.set(Math.round(x + dx * 0.5), Math.round(hy - r - 3 - (dx === 0 ? 2 : 0)), a.l); } break;
    case 'antenna': mir((s) => { const bx = hx + s * 2 + sideShift; t.line(bx, hy - r + 1, bx + s * 2, hy - r - 4, pal.d); sEll(t, bx + s * 2, hy - r - 5, 1.5, 1.5, a); t.set(Math.round(bx + s * 2), Math.round(hy - r - 5.5), '#fffbe0'); }); break;
    case 'horn': { tri(t, [hx - 4 + sideShift, hy - r + 2], [hx - 5 + sideShift, hy - r - 3], [hx - 2 + sideShift, hy - r + 1], a.d); if (view !== 'left') tri(t, [hx + 4, hy - r + 2], [hx + 5, hy - r - 3], [hx + 2, hy - r + 1], a.d); star(t, hx + sideShift, hy - r - 2.5, 3.2, a); break; }
    case 'cap': { const cy = hy - r * 0.35; sEll(t, hx + sideShift * 0.5, cy, r + 3.2, r * 0.75, a); for (const [dx, dy] of [[-3, -1], [2, -2], [4, 1], [-1, 1]]) { if (view === 'up' && dy > 0) continue; t.rect(Math.round(hx + dx + sideShift * 0.5), Math.round(cy + dy), 2, 1, '#fff6ea'); } t.hline(Math.round(hx - r - 2), Math.round(cy + r * 0.62), Math.round(2 * r + 4), a.d); break; }
    case 'lilypad': { sEll(t, hx + sideShift * 0.5, hy - r + 0.5, r - 0.5, 2.4, a); t.line(hx, hy - r + 0.5, hx + 3, hy - r - 1, a.d); sEll(t, hx - 2 + sideShift * 0.5, hy - r - 1.5, 1.8, 1.4, tone('#d65a86', '#ff8fb1', '#ffd0e0')); break; }
  }
}

function tail(t, c, bx, by, bw, view, f) {
  const a = c.accent ?? c.pal, pal = c.pal;
  const x = view === 'up' ? bx : view === 'left' ? bx + bw + 1.5 : bx + bw + 0.5;
  const y = view === 'up' ? by + 1 : by - 2;
  const flick = f ? 1 : 0;
  switch (c.tail) {
    case 'fluffy': sEll(t, x, y + 1, 3, 3, tone(darken(c.belly, 0.15), c.belly, '#ffffff')); break;
    case 'stub': sEll(t, x, y + 2, 1.8, 1.6, pal); break;
    case 'leaf': tri(t, [x - 1, y + 3], [x + 4, y - 4 - flick], [x + 3, y + 3], a.b); t.line(x, y + 2, x + 3, y - 3 - flick, a.d); break;
    case 'flame': {
      const h = c.bigTail ? 9 : 6;
      tri(t, [x - 2.5, y + 3], [x + 1.5 + flick, y - h], [x + 3.5, y + 3], tone(0, '#e8642e', 0).b);
      tri(t, [x - 1, y + 3], [x + 1 - flick * 0.5, y - h + 3], [x + 2.5, y + 3], '#ffd65a');
      t.set(Math.round(x + 0.5), Math.round(y + 1), '#fff4b0'); break;
    }
    case 'fin': tri(t, [x - 1, y + 3], [x + 4, y - 2 + flick], [x + 4, y + 5 - flick], a.b); t.line(x + 1, y + 2, x + 3, y + 1, a.l); break;
    case 'feathers': for (const dy of [-1, 1, 3]) t.line(x - 1, y + 2, x + 3, y + dy - flick, a.d === undefined ? pal.d : pal.d); break;
    case 'star': t.line(x - 2, y + 3, x + 2, y - 1, pal.b); star(t, x + 3, y - 2 - flick, 3, c.accent); break;
    case 'curlleaf': t.line(x - 1, y + 2, x + 2, y - 2, pal.b); t.line(x + 2, y - 2, x + 1, y - 4, pal.b); sEll(t, x + 2, y - 5 - flick, 2.2, 1.5, a); break;
    case 'starleaf': {
      t.line(x - 1, y + 2, x + 3, y - 2, pal.b);
      t.line(x + 3, y - 2, x + 2, y - 5, pal.b);
      sEll(t, x + 3, y - 5.5 - flick, 2.8, 1.9, a);
      star(t, x + 3.5, y - 7 - flick, 2.2, tone('#c98a1e', '#ffd65a', '#fff8c8'));
      break;
    }
    case 'watertail': t.line(x - 1, y + 3, x + 3, y, pal.b); t.line(x + 3, y, x + 3, y - 3 - flick, pal.b); sEll(t, x + 3, y - 4 - flick, 1.8, 2, a); t.set(Math.round(x + 2), Math.round(y - 5 - flick), '#ffffff'); break;
    case 'wavetail': {
      t.line(x - 1, y + 3, x + 3, y - 1, pal.b);
      t.line(x + 3, y - 1, x + 2.5, y - 5 - flick, pal.b);
      sEll(t, x + 3.2, y - 5.5 - flick, 2.5, 2.2, a);
      tri(t, [x + 1, y - 5 - flick], [x + 5.5, y - 7.5 - flick], [x + 4, y - 3 - flick], a.l);
      t.set(Math.round(x + 3), Math.round(y - 6.5 - flick), '#ffffff');
      break;
    }
    case 'tidetail': {
      t.line(x - 1, y + 3, x + 3.5, y - 1, pal.b);
      t.line(x + 3.5, y - 1, x + 3, y - 6 - flick, pal.b);
      tri(t, [x + 0.5, y - 5 - flick], [x + 6, y - 8.5 - flick], [x + 4.5, y - 2.5 - flick], a.b);
      sEll(t, x + 3.5, y - 6.2 - flick, 2.6, 2.2, a);
      star(t, x + 4, y - 7.8 - flick, 2.1, tone('#2090cc', '#98f4ff', '#ffffff'));
      break;
    }
    case 'flamepuff': sEll(t, x, y + 1, 3, 3, tone('#e8642e', '#ff9a4a', '#ffd08a')); t.set(Math.round(x), Math.round(y - 2 - flick), '#ffd65a'); t.set(Math.round(x - 1), Math.round(y - 1), '#fff4b0'); break;
    case 'blazetail': {
      sEll(t, x + 0.5, y + 1, 3.3, 3.0, tone('#c83810', '#ff6e20', '#ffb84a'));
      tri(t, [x - 2, y], [x + 1.5 + flick, y - 6.5], [x + 3.5, y + 1], '#ff8824');
      tri(t, [x - 0.8, y], [x + 1 + flick * 0.5, y - 4.5], [x + 2.2, y + 0.5], '#fff078');
      break;
    }
    case 'solartail': {
      sEll(t, x + 1, y + 0.5, 3.6, 3.2, tone('#b8280e', '#ff5a18', '#ffa838'));
      tri(t, [x - 2, y + 1], [x + 2.5 + flick, y - 8.5], [x + 4.5, y + 1], '#ff6818');
      tri(t, [x - 0.8, y], [x + 2 + flick * 0.5, y - 6.5], [x + 3.2, y + 0.5], '#ffe052');
      star(t, x + 2.8 + flick * 0.5, y - 7.5, 2.2, tone('#d85810', '#ffd848', '#fffad0'));
      break;
    }
    case 'glowbulb': sEll(t, x, y + 2, 2.5, 2.5, tone('#e0b830', '#fff27a', '#fffde0')); break;
  }
}

/** 고해상도 얼굴: 둥근 눈(홍채 그라데이션 · 큰 반짝이 · 작은 반짝이) · 부드러운 볼터치 · 매끈한 입 */
function faceHi(t, c, hx, hy, view, f, blink) {
  const S = t.S, ink = '#191022';
  const eyes = view === 'left' ? [hx - 3] : [hx - 3, hx + 3];
  const ey = Math.round(hy + (c.eyeY ?? 0));
  const iris = c.eyeColor ?? '#5a428a', irisHi = lighten(iris, 0.45);
  const big = c.eyes === 'big';
  // 논리 좌표 원 그리기 (실제 픽셀로)
  const disc = (cx, cy, rx, ry, col, fn) => {
    for (let y = Math.floor((cy - ry) * S); y <= Math.ceil((cy + ry) * S); y++) for (let x = Math.floor((cx - rx) * S); x <= Math.ceil((cx + rx) * S); x++) {
      const dx = ((x + 0.5) / S - cx) / rx, dy = ((y + 0.5) / S - cy) / ry, r = dx * dx + dy * dy;
      if (r <= 1) t.setHi(x, y, fn ? fn(dx, dy, r) : col);
    }
  };
  for (const ex0 of eyes) {
    const ex = Math.round(ex0), cx = ex + (big ? 0.5 : 0), cy = ey + 0.55;
    if (blink || c.eyes === 'sleepy') {
      // 감은 눈: 아래로 휜 곡선
      for (let k = -1; k <= 1; k += 0.05) disc(cx + k * 1.1, ey + 1.2 - (1 - k * k) * 0.55, 0.28, 0.28, ink);
      continue;
    }
    const rx = big ? 1.55 : 1.15, ry = big ? 1.75 : 1.65;
    disc(cx, cy, rx, ry, ink);
    // 홍채: 아래쪽이 밝은 그라데이션
    disc(cx, cy + ry * 0.28, rx * 0.72, ry * 0.62, null, (dx, dy) => mix(iris, irisHi, Math.max(0, Math.min(1, 0.5 + dy * 0.6))));
    // 큰 반짝이 + 작은 반짝이
    disc(cx - rx * 0.32, cy - ry * 0.38, rx * 0.36, ry * 0.3, '#ffffff');
    disc(cx + rx * 0.4, cy + ry * 0.42, rx * 0.16, ry * 0.14, withAlpha('#ffffff', 0.85));
  }
  const ch = c.cheeks ?? '#ff9cb0';
  const blush = (bx) => disc(bx, ey + 2.6, 1.35, 0.75, null, (dx, dy, r) => withAlpha(ch, 0.62 * (1 - r)));
  if (view === 'left') blush(hx - 1.6); else { blush(hx - 4.6); blush(hx + 4.6); }
  const mx = view === 'left' ? Math.round(hx - 5) : Math.round(hx);
  if (c.mouth === 'beak') {
    const x0 = mx - (view === 'left' ? 2 : 1);
    disc(x0 + 1.5, ey + 3, 1.7, 1.05, null, (dx, dy) => mix('#ffe08a', '#d88820', Math.max(0, Math.min(1, 0.45 + dy * 0.7))));
    disc(x0 + 0.9, ey + 2.6, 0.45, 0.28, '#fff4c8');
  } else if (c.mouth === 'smile') {
    const mc = darken(c.pal.d, 0.35);
    for (let k = -1; k <= 1; k += 0.05) disc(mx + k * 1.8, ey + 3.1 + (1 - k * k) * 0.55 - 0.3, 0.26, 0.26, mc);
  } else if (c.mouth !== 'none') {
    // 작은 ω 입 · 말할 때(f) 살짝 벌린 입
    if (f) disc(mx, ey + 3.6, 0.85, 0.75, null, (dx, dy) => (dy > 0.1 ? '#f07284' : '#6a2a3a'));
    else for (let k = -1; k <= 1; k += 0.05) disc(mx + k * 0.9, ey + 3.4 + Math.abs(Math.sin(k * Math.PI)) * 0.35, 0.22, 0.22, '#6a2a3a');
  }
}
function face(t, c, hx, hy, view, f, blink) {
  if (view === 'up') return;
  if (t.S > 1) return faceHi(t, c, hx, hy, view, f, blink);
  const ink = '#191022';
  const eyes = view === 'left' ? [hx - 3] : [hx - 3, hx + 3];
  const ey = Math.round(hy + (c.eyeY ?? 0));
  const iris = c.eyeColor ?? '#5a428a';
  const irisHi = lighten(iris, 0.35);
  for (const ex0 of eyes) {
    const ex = Math.round(ex0);
    if (blink || c.eyes === 'sleepy') { t.hline(ex - 1, ey + 1, 2, ink); continue; }
    if (c.eyes === 'big') {
      t.rect(ex - 1, ey - 1, 3, 3, ink);
      t.set(ex, ey + 1, iris);
      t.set(ex + 1, ey + 1, irisHi);
      t.set(ex - 1, ey - 1, '#ffffff');
      t.set(ex + 1, ey, withAlpha('#ffffff', 0.55));
    } else {
      t.rect(ex - 1, ey - 1, 2, 3, ink);
      t.set(ex - 1, ey + 1, iris);
      t.set(ex, ey + 1, irisHi);
      t.set(ex - 1, ey - 1, '#ffffff');
    }
  }
  const cheek = withAlpha(c.cheeks ?? '#ff9cb0', 0.72);
  if (view === 'left') { t.set(Math.round(hx - 2), ey + 2, cheek); t.set(Math.round(hx - 1), ey + 2, withAlpha(c.cheeks ?? '#ff9cb0', 0.35)); }
  else {
    t.set(Math.round(hx - 5), ey + 2, cheek); t.set(Math.round(hx + 5), ey + 2, cheek);
    t.set(Math.round(hx - 4), ey + 2, withAlpha(c.cheeks ?? '#ff9cb0', 0.35));
    t.set(Math.round(hx + 4), ey + 2, withAlpha(c.cheeks ?? '#ff9cb0', 0.35));
  }
  const mx = view === 'left' ? Math.round(hx - 5) : Math.round(hx);
  if (c.mouth === 'beak') {
    t.rect(mx - (view === 'left' ? 2 : 1), ey + 2, 3, 2, '#d88820');
    t.hline(mx - (view === 'left' ? 2 : 1), ey + 2, 2, '#ffd878');
    t.set(mx - (view === 'left' ? 2 : 1), ey + 2, '#fff4c8');
  } else if (c.mouth === 'smile') {
    const mc = darken(c.pal.d, 0.35);
    t.hline(mx - 2, ey + 3, 4, mc); t.set(mx - 2, ey + 2, mc); t.set(mx + 1, ey + 2, mc);
  } else if (c.mouth !== 'none') {
    t.set(mx - 1, ey + 3, '#6a2a3a'); t.set(mx, ey + 3, '#6a2a3a');
    if (f) { t.set(mx, ey + 4, '#f07284'); t.set(mx - 1, ey + 4, '#c84a5e'); }
  }
}

function extrasBehind(t, c, bx, by, bw, bh, view, f) {
  const ex = c.extras ?? [];
  if (ex.includes('wings')) {
    const w = c.accent?.b && c.wingPal ? c.wingPal : c.pal;
    const flap = f ? -2 : 1;
    if (view !== 'left') {
      for (const s of [-1, 1]) {
        // 바깥 어두운 깃 + 밝은 안쪽 깃으로 입체감 강화
        tri(t, [bx + s * (bw - 1), by - 3], [bx + s * (bw + 7), by - 7 + flap * 2], [bx + s * (bw + 3), by + 3], w.d);
        tri(t, [bx + s * (bw - 1), by - 3], [bx + s * (bw + 6), by - 6 + flap * 2], [bx + s * (bw + 2), by + 1], w.b);
        tri(t, [bx + s * (bw), by - 3], [bx + s * (bw + 5), by - 6 + flap * 2], [bx + s * (bw + 2), by - 2], w.l);
      }
    } else {
      tri(t, [bx + 2, by - 4], [bx + 10, by - 9 + flap * 2], [bx + 7, by + 2], w.d);
      tri(t, [bx + 2, by - 4], [bx + 9, by - 8 + flap * 2], [bx + 6, by + 1], w.b);
      tri(t, [bx + 3, by - 4], [bx + 8, by - 8 + flap * 2], [bx + 6, by - 2], w.l);
    }
  }
  if (ex.includes('clearwings')) {
    const flap = f ? -1.5 : 1;
    for (const s of view === 'left' ? [1] : [-1, 1]) {
      sEll(t, bx + s * (bw + 3.2), by - 5.5 + flap, 3.8, 2.5, tone('#8cc8e8', '#c8ecff', '#ffffff'), { rim: false });
      sEll(t, bx + s * (bw + 2.4), by - 2.5 + flap * 0.5, 2.6, 1.8, tone('#a8d8f0', '#e0f6ff', '#ffffff'), { rim: false });
      t.set(Math.round(bx + s * (bw + 4)), Math.round(by - 6 + flap), '#ffffff');
    }
  }
  if (ex.includes('leafcape')) {
    const a = c.accent;
    const sway = f ? 1 : 0;
    const topY = by - bh + 0.5;
    const botY = by + bh + 1 + sway;
    if (view === 'up') {
      sEll(t, bx, by + 0.5, bw + 1.8, bh + 0.8, a);
      tri(t, [bx - bw - 1, topY + 2], [bx, botY + 1], [bx + bw + 1, topY + 2], a.d);
      tri(t, [bx - bw + 0.5, topY + 2], [bx, botY - 0.5], [bx + bw - 0.5, topY + 2], a.b);
      star(t, bx, by - 0.5, 2.2, tone('#c98a1e', '#ffd65a', '#fff8c8'));
    } else if (view === 'down') {
      for (const s of [-1, 1]) {
        tri(t, [bx + s * (bw - 2), topY], [bx + s * (bw + 3.2), botY], [bx + s * (bw - 1), botY], a.d);
        tri(t, [bx + s * (bw - 1.5), topY + 1], [bx + s * (bw + 2.4), botY - 1], [bx + s * (bw - 1), botY - 1], a.b);
      }
    } else {
      tri(t, [bx, topY], [bx + bw + 3.5 + sway, botY - 0.5], [bx + 2, botY], a.d);
      tri(t, [bx + 1, topY + 1], [bx + bw + 2.5 + sway, botY - 1.5], [bx + 2, botY - 1], a.b);
    }
  }
  if (ex.includes('watercape')) {
    const a = c.accent;
    const sway = f ? 0.6 : 0;
    const topY = by - bh + 0.5;
    const botY = by + bh + 0.4 + sway;
    if (view === 'up') {
      sEll(t, bx, by + 0.5, bw + 1.6, bh + 0.6, a);
      tri(t, [bx - bw - 1.0, topY + 2], [bx, botY + 0.8], [bx + bw + 1.0, topY + 2], a.d);
      tri(t, [bx - bw + 0.4, topY + 2], [bx, botY - 0.4], [bx + bw - 0.4, topY + 2], a.b);
      star(t, bx, by - 0.5, 2.1, tone('#2090cc', '#98f4ff', '#ffffff'));
    } else if (view === 'down') {
      for (const s of [-1, 1]) {
        tri(t, [bx + s * (bw - 2), topY], [bx + s * (bw + 3.2), botY], [bx + s * (bw - 1), botY], a.d);
        tri(t, [bx + s * (bw - 1.5), topY + 1], [bx + s * (bw + 2.4), botY - 1], [bx + s * (bw - 1), botY - 1], a.l);
      }
    } else {
      tri(t, [bx, topY], [bx + bw + 3.4 + sway, botY - 0.4], [bx + 2, botY], a.d);
      tri(t, [bx + 1, topY + 1], [bx + bw + 2.4 + sway, botY - 1.4], [bx + 2, botY - 1], a.l);
    }
  }
  if (ex.includes('flamecape')) {
    const a = c.accent;
    const sway = f ? 0.6 : 0;
    const topY = by - bh + 0.5;
    const botY = by + bh + 0.4 + sway;
    if (view === 'up') {
      sEll(t, bx, by + 0.5, bw + 1.6, bh + 0.6, a);
      tri(t, [bx - bw - 1.0, topY + 2], [bx, botY + 0.8], [bx + bw + 1.0, topY + 2], a.d);
      tri(t, [bx - bw + 0.5, topY + 2], [bx, botY - 0.4], [bx + bw - 0.5, topY + 2], a.b);
      star(t, bx, by - 0.5, 2.2, tone('#d85810', '#ffd848', '#fffad0'));
    } else if (view === 'down') {
      for (const s of [-1, 1]) {
        tri(t, [bx + s * (bw - 2), topY], [bx + s * (bw + 3.2), botY], [bx + s * (bw - 1), botY], a.d);
        tri(t, [bx + s * (bw - 1.4), topY + 1], [bx + s * (bw + 2.4), botY - 1], [bx + s * (bw - 1), botY - 1], a.l);
      }
    } else {
      tri(t, [bx, topY], [bx + bw + 3.4 + sway, botY - 0.4], [bx + 2, botY], a.d);
      tri(t, [bx + 1, topY + 1], [bx + bw + 2.4 + sway, botY - 1.4], [bx + 2, botY - 1], a.l);
    }
  }
}

function extrasFront(t, c, bx, by, bw, bh, hx, hy, r, view, f) {
  const ex = c.extras ?? [];
  if (ex.includes('shell')) {
    const s = c.accent;
    if (view === 'down') { sEll(t, bx, by + 1, bw + 1, bh - 1, s); sEll(t, bx, by + 2, bw - 2, bh - 2, tone(darken(c.belly, 0.2), c.belly, lighten(c.belly, 0.3))); }
    else { sEll(t, bx + (view === 'left' ? 1 : 0), by - 1, bw + 1.5, bh + 1, s); for (const [dx, dy] of [[-3, -2], [2, -3], [0, 1], [4, 1]]) t.set(Math.round(bx + dx), Math.round(by + dy), s.d); t.line(bx - 4, by - 1, bx + 4, by - 1, s.d); }
  }
  if (ex.includes('moss')) for (const [dx, dy] of [[-3, -r + 1], [3, -r + 2], [-1, -r]]) { const mx = hx + dx, my = hy + dy; sEll(t, mx, my, 2, 1.3, c.accent, { rim: false }); }
  if (ex.includes('mane') && view !== 'up') { for (let i = -4; i <= 4; i += 2) tri(t, [hx + i - 1.5, hy + r - 2], [hx + i, hy + r + 3], [hx + i + 1.5, hy + r - 2], c.belly); }
  if (ex.includes('collar') && view !== 'up') for (const dx of [-3, 0, 3]) sEll(t, hx + dx - (view === 'left' ? 1 : 0), hy + r - 0.5, 2, 1.3, c.accent);
  if (ex.includes('leafmane')) {
    const a = c.accent;
    if (view !== 'up') {
      for (const dx of [-4.5, -2.2, 0, 2.2, 4.5]) {
        const mx = hx + dx - (view === 'left' ? 1.2 : 0);
        sEll(t, mx, hy + r - 0.5 + (Math.abs(dx) < 1 ? 0.8 : 0), 2.1, 1.6, a);
      }
      if (c.ears === 'forestcrown') sEll(t, hx - (view === 'left' ? 1.2 : 0), hy + r + 0.6, 1.5, 1.5, tone('#c98a1e', '#ffd65a', '#fff8c8'));
    } else {
      for (const dx of [-4, -1.5, 1.5, 4]) sEll(t, hx + dx, hy + r - 0.8, 2.0, 1.5, a);
    }
  }
  if (ex.includes('watermane')) {
    const a = c.accent;
    const foam = tone('#48a8d8', '#b8f4ff', '#ffffff');
    if (view !== 'up') {
      for (const dx of [-4.6, -2.3, 0, 2.3, 4.6]) {
        const mx = hx + dx - (view === 'left' ? 1.2 : 0);
        sEll(t, mx, hy + r - 0.4 + (Math.abs(dx) < 1 ? 0.9 : 0), 2.1, 1.6, Math.abs(dx) > 3 ? a : foam);
      }
      if (c.ears === 'tidecrown') sEll(t, hx - (view === 'left' ? 1.2 : 0), hy + r + 0.7, 1.5, 1.5, tone('#2090cc', '#98f4ff', '#ffffff'));
    } else {
      for (const dx of [-4, -1.5, 1.5, 4]) sEll(t, hx + dx, hy + r - 0.8, 2.0, 1.5, foam);
    }
  }
  if (ex.includes('flamemane')) {
    const a = c.accent;
    if (view !== 'up') {
      for (const dx of [-4.4, -2.2, 0, 2.2, 4.4]) {
        const mx = hx + dx - (view === 'left' ? 1.2 : 0);
        const my = hy + r - 0.5 + (Math.abs(dx) < 1 ? 0.8 : 0);
        tri(t, [mx - 1.8, my - 1.2], [mx, my + 2.6 + (f ? 0.4 : 0)], [mx + 1.8, my - 1.2], Math.abs(dx) < 2.5 ? a.l : a.b);
      }
      if (c.ears === 'solarcrown') sEll(t, hx - (view === 'left' ? 1.2 : 0), hy + r + 0.7, 1.5, 1.5, tone('#d85810', '#ffd848', '#fffad0'));
    } else {
      for (const dx of [-4, -1.5, 1.5, 4]) sEll(t, hx + dx, hy + r - 0.8, 2.0, 1.5, a);
    }
  }
  if (ex.includes('spots') && view !== 'down') for (const [dx, dy] of [[-2, -2], [2, -1], [0, 1]]) t.rect(Math.round(bx + dx), Math.round(by + dy), 2, 1, '#ffd65a');
  if (ex.includes('whiskers') && view === 'down') for (const sx of [-1, 1]) { t.hline(Math.round(hx + sx * 5.5) - (sx < 0 ? 1 : 0), Math.round(hy + 2), 2, '#ffffff'); t.set(Math.round(hx + sx * 6.5), Math.round(hy + 3), '#ffffff'); }
  if (ex.includes('glow') && view !== 'up') { sEll(t, bx, by + 1, bw - 2, bh - 1.5, tone('#e0b830', '#fff27a', '#fffde0'), { rim: false }); }
  if (ex.includes('stars')) for (const [dx, dy] of [[-9, -10], [9, -6], [-8, 2]]) { const tw = (f + dx) % 2 === 0; t.set(16 + dx, 14 + dy, tw ? '#fff4b0' : '#ffd65a'); if (tw) { t.set(16 + dx + 1, 14 + dy, '#ffd65a'); t.set(16 + dx, 14 + dy + 1, '#ffd65a'); } }
}

function feet(t, c, bx, view, f, bob) {
  if (c.legs === 'none') return;
  const d = c.pal.d;
  if (c.legs === 'bird') { for (const s of view === 'left' ? [0] : [-2, 2]) { t.vline(Math.round(bx + s), 26 + bob, 3, '#e09a2a'); t.hline(Math.round(bx + s - 1), 28, 3, '#e09a2a'); } return; }
  const pts = view === 'left' ? [[bx - 3, f ? -1 : 0], [bx + 3, f ? 0 : -1]] : [[bx - 4, f ? -1 : 0], [bx + 4, f ? 0 : -1]];
  for (const [x, lift] of pts) sEll(t, x, 27.5 + lift, 2.3, 1.7, tone(darken(d, 0.2), d, c.pal.b));
}

function drawCoordBehind(t, _c, bx, by, bw, bh, _hx, _hy, _r, view, f, coordId) {
  if (coordId !== 'lumi_cape') return;
  const sway = f ? 1 : 0;
  const topY = Math.round(by - bh + 1);
  const botY = Math.round(by + bh - 1 + sway);
  if (view === 'down') {
    for (const s of [-1, 1]) {
      tri(t, [bx + s * (bw - 2), topY], [bx + s * (bw + 3 + sway * 0.5), botY], [bx + s * (bw - 1), botY], '#c42418');
      tri(t, [bx + s * (bw - 1), topY + 1], [bx + s * (bw + 2 + sway * 0.5), botY - 1], [bx + s * (bw - 1), botY - 1], '#e63928');
      t.set(Math.round(bx + s * (bw + 1)), botY - 1, '#ffb703');
    }
  } else if (view === 'left') {
    tri(t, [bx, topY], [bx + bw + 3 + sway, botY - 1], [bx + 2, botY], '#c42418');
    tri(t, [bx + 1, topY + 1], [bx + bw + 2 + sway, botY - 2], [bx + 2, botY - 1], '#e63928');
    t.line(bx + 2, botY - 1, bx + bw + 2 + sway, botY - 2, '#ffb703');
  }
}

function drawCoordFront(t, c, bx, by, bw, bh, hx, hy, r, view, f, coordId) {
  if (!coordId) return;
  const side = view === 'left';
  const sway = f ? 1 : 0;
  const topY = Math.round(hy - r);
  const neckY = Math.round(hy + r - 1);
  const ey = Math.round(hy + (c.eyeY ?? 0));

  switch (coordId) {
    case 'lumi_ribbon': {
      const rx = Math.round(hx + (side ? -1 : 0));
      const ry = topY + 1;
      if (side) {
        t.rect(rx - 3, ry - 1, 3, 3, '#d63864');
        t.rect(rx - 2, ry - 1, 2, 2, '#ff5c8a');
        t.set(rx - 2, ry - 1, '#ff9ebb');
        t.rect(rx + 1, ry - 1, 3, 3, '#d63864');
        t.rect(rx + 1, ry, 2, 2, '#ff5c8a');
        t.rect(rx - 1, ry, 2, 2, '#ffe066');
        t.set(rx - 1, ry + 2, '#ff5c8a');
        t.set(rx + 1, ry + 2, '#ff5c8a');
      } else {
        t.rect(rx - 5, ry - 1, 4, 3, '#d63864');
        t.rect(rx + 2, ry - 1, 4, 3, '#d63864');
        t.rect(rx - 4, ry - 1, 3, 2, '#ff5c8a');
        t.rect(rx + 2, ry - 1, 3, 2, '#ff5c8a');
        t.set(rx - 4, ry - 1, '#ff9ebb');
        t.set(rx + 4, ry - 1, '#ff9ebb');
        t.rect(rx - 1, ry - 1, 3, 3, '#ffe066');
        t.set(rx, ry, '#fff6b0');
        t.rect(rx - 3, ry + 2, 2, 2, '#ff5c8a');
        t.rect(rx + 2, ry + 2, 2, 2, '#ff5c8a');
      }
      break;
    }
    case 'lumi_scarf': {
      const sx0 = side ? Math.round(hx - 4) : Math.round(hx - 6);
      const sw = side ? 10 : 12;
      t.rect(sx0, neckY - 1, sw, 3, '#2b8fd6');
      t.rect(sx0 + 1, neckY - 1, sw - 2, 2, '#56c2ff');
      for (let x = sx0 + 2; x < sx0 + sw - 2; x += 3) {
        t.vline(x, neckY - 1, 2, '#ffffff');
      }
      const tx = side ? sx0 + sw - 3 : sx0 + sw - 4;
      t.rect(tx, neckY + 1, 3, 4 + sway, '#2b8fd6');
      t.rect(tx + 1, neckY + 1, 2, 3 + sway, '#56c2ff');
      t.hline(tx, neckY + 3 + sway, 3, '#ffffff');
      break;
    }
    case 'lumi_goggles': {
      const gy = Math.round(hy - 3);
      t.hline(Math.round(hx - r), gy + 1, Math.round(r * 2), '#2a3446');
      if (view === 'up') {
        t.rect(Math.round(hx - 2), gy, 4, 2, '#567090');
      } else if (side) {
        t.rect(Math.round(hx - 5), gy - 1, 6, 4, '#1d5fb8');
        t.rect(Math.round(hx - 4), gy, 4, 2, '#a8f0ff');
        t.set(Math.round(hx - 4), gy, '#ffffff');
      } else {
        t.rect(Math.round(hx - 6), gy - 1, 5, 4, '#1d5fb8');
        t.rect(Math.round(hx + 1), gy - 1, 5, 4, '#1d5fb8');
        t.rect(Math.round(hx - 1), gy, 2, 2, '#d8e6f2');
        t.rect(Math.round(hx - 5), gy, 3, 2, '#a8f0ff');
        t.rect(Math.round(hx + 2), gy, 3, 2, '#a8f0ff');
        t.set(Math.round(hx - 5), gy, '#ffffff');
        t.set(Math.round(hx + 2), gy, '#ffffff');
      }
      break;
    }
    case 'lumi_flower': {
      const fy = topY + 2;
      const x0 = Math.round(hx - r + 1), w = Math.round(r * 2 - 2);
      t.hline(x0, fy, w, '#3f9a4a');
      t.hline(x0 + 1, fy + 1, w - 2, '#77dd66');
      const flowers = side ? [[hx - 3, '#ff7058'], [hx, '#ffe066'], [hx + 3, '#ff9ebb']] : [[hx - 4, '#ff7058'], [hx, '#ffe066'], [hx + 4, '#ff7058']];
      for (const [fx, col] of flowers) {
        const ix = Math.round(fx);
        t.rect(ix - 1, fy - 1, 3, 3, col);
        t.set(ix, fy, '#fff8c8');
      }
      break;
    }
    case 'lumi_helmet': {
      const hy0 = topY;
      const x0 = Math.round(hx - r + 1), w = Math.round(r * 2 - 1);
      t.rect(x0 + 1, hy0 - 1, w - 2, 4, '#a87420');
      t.rect(x0 + 2, hy0 - 1, w - 4, 3, '#d49a35');
      t.hline(x0 + 3, hy0 - 1, Math.max(2, w - 6), '#ffe082');
      t.hline(x0, hy0 + 2, w, '#4d5563');
      if (view !== 'up') {
        const lx = side ? Math.round(hx - 3) : Math.round(hx - 1);
        t.rect(lx - 1, hy0, 4, 3, '#4d5563');
        t.rect(lx, hy0 + 1, 2, 2, '#9bf0ff');
        t.set(lx, hy0 + 1, '#ffffff');
      }
      break;
    }
    case 'lumi_cape': {
      if (view === 'up') {
        const cy0 = Math.round(by - bh);
        const ch = Math.round(bh * 2 + 1 + sway);
        t.rect(Math.round(bx - bw), cy0, Math.round(bw * 2), ch, '#c42418');
        t.rect(Math.round(bx - bw + 1), cy0 + 1, Math.round(bw * 2 - 2), ch - 2, '#e63928');
        t.hline(Math.round(bx - bw + 1), cy0 + ch - 2, Math.round(bw * 2 - 2), '#ffb703');
        t.rect(Math.round(bx - 1), cy0 + 2, 3, 3, '#ffb703');
        t.set(Math.round(bx), cy0 + 1, '#fff4b0');
      } else {
        const cx0 = side ? Math.round(hx - 3) : Math.round(hx - 5);
        const cw = side ? 8 : 10;
        t.rect(cx0, neckY - 1, cw, 2, '#e63928');
        t.rect(Math.round(hx - (side ? 2 : 1)), neckY - 1, 3, 2, '#ffb703');
        t.set(Math.round(hx - (side ? 1 : 0)), neckY - 1, '#fff6a8');
      }
      break;
    }
    case 'lumi_shades': {
      if (view === 'up') {
        t.hline(Math.round(hx - r), ey, 2, '#00f0ff');
        t.hline(Math.round(hx + r - 2), ey, 2, '#00f0ff');
      } else if (side) {
        t.hline(Math.round(hx - 5), ey - 1, 9, '#00f0ff');
        t.rect(Math.round(hx - 5), ey, 5, 3, '#1f1638');
        t.set(Math.round(hx - 4), ey, '#00f0ff');
        t.set(Math.round(hx - 2), ey + 1, '#ff5ce0');
      } else {
        t.hline(Math.round(hx - 6), ey - 1, 13, '#00f0ff');
        t.rect(Math.round(hx - 6), ey, 5, 3, '#1f1638');
        t.rect(Math.round(hx + 2), ey, 5, 3, '#1f1638');
        t.hline(Math.round(hx - 1), ey, 3, '#00f0ff');
        t.set(Math.round(hx - 5), ey, '#00f0ff');
        t.set(Math.round(hx + 3), ey, '#00f0ff');
        t.set(Math.round(hx - 3), ey + 1, '#ff5ce0');
        t.set(Math.round(hx + 5), ey + 1, '#ff5ce0');
      }
      break;
    }
    case 'lumi_earmuff': {
      const my = Math.round(hy);
      t.hline(Math.round(hx - r + 2), topY, Math.round(r * 2 - 4), '#7cc6fe');
      if (side) {
        t.vline(Math.round(hx + 1), topY + 1, my - topY, '#7cc6fe');
        t.rect(Math.round(hx - 1), my - 2, 5, 5, '#9ad4ff');
        t.rect(Math.round(hx), my - 1, 3, 3, '#e8f6ff');
        t.set(Math.round(hx + 1), my, '#ffffff');
      } else {
        for (const s of [-1, 1]) {
          const mx = Math.round(hx + s * r);
          t.vline(mx, topY + 1, my - topY, '#7cc6fe');
          t.rect(mx - 2, my - 2, 4, 5, '#9ad4ff');
          t.rect(mx - 1, my - 1, 3, 3, '#e8f6ff');
          t.set(mx, my, '#ffffff');
        }
      }
      break;
    }
    case 'lumi_crown': {
      const ky = topY - 2;
      const kx = Math.round(hx + (side ? -1 : 0));
      t.rect(kx - 4, ky + 2, 9, 3, '#c98a1e');
      t.rect(kx - 3, ky + 2, 7, 2, '#ffd23f');
      for (const dx of [-3, 0, 3]) {
        t.rect(kx + dx - 1, ky, 2, 2, '#ffd23f');
        t.set(kx + dx, ky - 1, '#fff6a8');
      }
      t.rect(kx - 1, ky + 2, 2, 2, '#ff4d6d');
      t.set(kx - 3, ky + 3, '#56c2ff');
      t.set(kx + 3, ky + 3, '#56c2ff');
      break;
    }
  }
}

/** 32-좌표 스타터 치장(drawCoordBehind/Front)을 N=32 또는 N=64 픽셀 캔버스에 깔끔히 투영 */
function makeCoordTarget(img, N) {
  const sc = N / 32;
  if (sc === 1) return img;
  return {
    S: 1,
    set(x, y, c) { img.rect(Math.round(x * sc), Math.round(y * sc), Math.ceil(sc), Math.ceil(sc), c); },
    rect(x, y, w, h, c) { img.rect(Math.round(x * sc), Math.round(y * sc), Math.round(w * sc), Math.round(h * sc), c); },
    hline(x, y, w, c) { img.rect(Math.round(x * sc), Math.round(y * sc), Math.round(w * sc), Math.ceil(sc), c); },
    vline(x, y, h, c) { img.rect(Math.round(x * sc), Math.round(y * sc), Math.ceil(sc), Math.round(h * sc), c); },
    line(x0, y0, x1, y1, c) {
      const a = Math.round(x0 * sc), b = Math.round(y0 * sc), d = Math.round(x1 * sc), e = Math.round(y1 * sc);
      img.line(a, b, d, e, c); img.line(a + 1, b, d + 1, e, c);
    },
  };
}

const COORD_FNS = {
  behind(img, N, c, bx, by, bw, bh, hx, hy, r, view, f, coordId) {
    drawCoordBehind(makeCoordTarget(img, N), c, bx / 2, by / 2, bw / 2, bh / 2, hx / 2, hy / 2, r / 2, view, f, coordId);
  },
  front(img, N, c, bx, by, bw, bh, hx, hy, r, view, f, coordId) {
    drawCoordFront(makeCoordTarget(img, N), c, bx / 2, by / 2, bw / 2, bh / 2, hx / 2, hy / 2, r / 2, view, f, coordId);
  },
};

export function drawCreature(c, view, f, coordId = '', N = CF) {
  return renderCreaturePixel(c, view, f, N, coordId, coordId ? COORD_FNS : null);
}

// ── 종 정의 (색/형태만. 능력치·기술은 shared/data/creatures.json) ─────
export const SPECIES_ART = {
  // 스타터: 강아지(풀) · 고양이(물) · 토끼(불) + 2·3단계 진화형 (단계별 골격 진화!)
  saerok:  { id: 'saerok',  stage: 0, bodyType: 'cute',      subStyle: 'starter',  eyeStyle: 'cute',   pal: tone('#7a5a3a', '#c99a62', '#ecc890'), belly: '#fff4dc', accent: tone('#2f7a3a', '#4fae4a', '#8fdc6a'), ears: 'floppy', tail: 'curlleaf', extras: ['collar'], faceMask: true, head: 7, body: [6, 5], cheeks: '#ff9c9c' },
  saerok2: { id: 'saerok2', stage: 1, bodyType: 'quadruped', subStyle: 'canine',   eyeStyle: 'sharp',  pal: tone('#6b4b2a', '#be8a4c', '#e8be7a'), belly: '#fff6de', accent: tone('#1f6e34', '#3eab4e', '#84ea6e'), ears: 'leafantler', tail: 'curlleaf', extras: ['leafmane'], faceMask: true, head: 7.4, body: [6.8, 5.5], cheeks: '#ff9c9c', eyeColor: '#3a8a3a' },
  saerok3: { id: 'saerok3', stage: 2, bodyType: 'quadruped', subStyle: 'deer',     eyeStyle: 'sharp',  motif: 'leaves', pal: tone('#5c3e20', '#ae783c', '#e2b46e'), belly: '#fff8e2', accent: tone('#165a2e', '#2ea24a', '#7cf276'), ears: 'forestcrown', tail: 'starleaf', extras: ['leafcape', 'leafmane', 'stars'], faceMask: true, head: 7.8, body: [7.4, 6.0], cheeks: '#ffb28a', eyeColor: '#e8a820' },
  chalang:  { id: 'chalang',  stage: 0, bodyType: 'cute',      subStyle: 'starter', eyeStyle: 'cute',   pal: tone('#3a5a8a', '#6a8ec8', '#a8c8f0'), belly: '#eef6ff', accent: tone('#3f8fc8', '#7fd3ff', '#d8f4ff'), ears: 'catdrop', tail: 'watertail', extras: ['whiskers'], faceMask: true, cheeks: '#ffb0c8', eyeColor: '#3fb0d8' },
  chalang2: { id: 'chalang2', stage: 1, bodyType: 'quadruped', subStyle: 'feline',  eyeStyle: 'sharp',  pal: tone('#2a4e84', '#5082c4', '#98c4f4'), belly: '#e8f8ff', accent: tone('#1c7cb8', '#48c8f4', '#c8f8ff'), ears: 'wavecat', tail: 'wavetail', extras: ['watermane', 'whiskers'], faceMask: true, head: 7.4, headY: 1, body: [6.8, 5.5], cheeks: '#ffb0d0', eyeColor: '#28a8e0' },
  chalang3: { id: 'chalang3', stage: 2, bodyType: 'quadruped', subStyle: 'feline',  eyeStyle: 'fierce', motif: 'bubbles', pal: tone('#1a3868', '#3664a8', '#7aa8e4'), belly: '#eefaff', accent: tone('#126898', '#30b8e8', '#a8f6ff'), ears: 'tidecrown', tail: 'tidetail', extras: ['watercape', 'watermane', 'whiskers', 'stars'], faceMask: true, head: 7.6, headY: 1, body: [7.2, 5.8], cheeks: '#98e0ff', eyeColor: '#ffd452' },
  morak:  { id: 'morak',  stage: 0, bodyType: 'cute',  subStyle: 'starter', eyeStyle: 'cute',   pal: tone('#c9a08a', '#f6e2d2', '#fffaf4'), belly: '#ffffff', accent: tone('#e09a2a', '#ffd65a', '#fff4b0'), ears: 'flamelong', tail: 'flamepuff', extras: ['spots'], head: 7, headY: 3, body: [6, 5], cheeks: '#ff8a7a', eyeColor: '#e8642e' },
  morak2: { id: 'morak2', stage: 1, bodyType: 'biped', subStyle: 'rabbit',  eyeStyle: 'sharp',  pal: tone('#b86842', '#ec9a6c', '#ffd6b4'), belly: '#fffaf0', accent: tone('#d44818', '#ff7a28', '#ffe468'), ears: 'blazelong', tail: 'blazetail', extras: ['flamemane', 'spots'], head: 7.4, headY: 3, body: [6.8, 5.5], cheeks: '#ff7a68', eyeColor: '#ff521c' },
  morak3: { id: 'morak3', stage: 2, bodyType: 'biped', subStyle: 'rabbit',  eyeStyle: 'fierce', motif: 'flames', pal: tone('#9e3018', '#dc5a28', '#ff9e58'), belly: '#fff6e6', accent: tone('#c83810', '#ff6e1a', '#fff07a'), ears: 'solarcrown', tail: 'solartail', extras: ['flamecape', 'flamemane', 'stars'], head: 7.6, headY: 3, body: [7.2, 5.8], cheeks: '#ff9050', eyeColor: '#ffe040' },
  kongkong: { id: 'kongkong', stage: 0, bodyType: 'cute',      subStyle: 'squirrel', eyeStyle: 'cute',   pal: tone('#b8925a', '#e8c48a', '#fbe4b8'), belly: '#fff8ea', ears: 'round', tail: 'stub', head: 8, body: [7, 6], faceMask: true },
  poreureu: { id: 'poreureu', stage: 0, bodyType: 'avian',     subStyle: 'raptor',   eyeStyle: 'cute',   pal: tone('#4a7ab8', '#7aaee0', '#b8dcf8'), belly: '#fff6dc', accent: tone('#c98a2a', '#f2b84a', '#ffe08a'), ears: 'feather', tail: 'feathers', extras: ['wings'], mouth: 'beak', legs: 'bird', head: 7, body: [5, 5] },
  posil:    { id: 'posil',    stage: 0, bodyType: 'cute',      subStyle: 'mushroom', eyeStyle: 'cute',   pal: tone('#a8845a', '#e8c89a', '#fbe8c8'), belly: '#fff2dc', accent: tone('#a82a2a', '#e0473b', '#ff8a7a'), ears: 'cap', tail: 'none', head: 6, body: [5, 5], headY: 1 },
  jagal:    { id: 'jagal',    stage: 1, bodyType: 'golem',     subStyle: 'turtle',   eyeStyle: 'sharp',  pal: tone('#5a7a3a', '#8aae5a', '#bcd88a'), belly: '#e8e0b0', accent: tone('#5f5f6a', '#8e909c', '#c0c2ca'), ears: 'none', tail: 'stub', extras: ['shell'], body: [8, 5], head: 6, headY: 2 },
  pongpong: { id: 'pongpong', stage: 0, bodyType: 'cute',      subStyle: 'frog',     eyeStyle: 'cute',   pal: tone('#2f7a4a', '#5ab86a', '#9ae08a'), belly: '#f0f8d0', accent: tone('#1f6a3a', '#3f9a4a', '#7fd06a'), ears: 'lilypad', eyes: 'big', mouth: 'smile', tail: 'none', head: 7, headW: 1, body: [7, 5], eyeY: -2 },
  banjjak:  { id: 'banjjak',  stage: 0, bodyType: 'float',     subStyle: 'butterfly', eyeStyle: 'cute',  pal: tone('#3a3a7a', '#5a5aaa', '#8a8ad8'), belly: '#fff6a0', accent: tone('#c9a23a', '#ffd65a', '#fff4b0'), ears: 'antenna', tail: 'glowbulb', extras: ['clearwings', 'glow'], head: 7, body: [5, 5], eyeColor: '#ffd65a' },
  busit:    { id: 'busit',    stage: 1, bodyType: 'quadruped', subStyle: 'canine',   eyeStyle: 'sharp',  motif: 'flames', pal: tone('#b85a1f', '#e8893a', '#ffbf6a'), belly: '#fff1dc', accent: tone('#e09a2a', '#ffd65a', '#fff4b0'), ears: 'pointy', tail: 'flame', bigTail: true, extras: ['mane'], faceMask: true, earInner: '#5a2a1a' },
  mallang:  { id: 'mallang',  stage: 0, bodyType: 'slime',     subStyle: 'droplet',  eyeStyle: 'cute',   pal: tone('#3a8aa8', '#6ad0e0', '#b8f4fa'), belly: '#e8fbff', extras: ['jelly'], legs: 'none', ears: 'none', tail: 'none', cheeks: '#ff9ccc' },
  ikkigom:  { id: 'ikkigom',  stage: 1, bodyType: 'quadruped', subStyle: 'bear',     eyeStyle: 'sharp',  motif: 'leaves', pal: tone('#5a3f2a', '#8a6440', '#b88a5a'), belly: '#d8c09a', accent: tone('#2f6a35', '#5dab4a', '#86c95b'), ears: 'round', tail: 'stub', extras: ['moss'], head: 7, body: [7, 6], faceMask: true },
  // 전설: 별의 제단을 지키는 성운 루미 / 환상: 별빛의 씨앗에서 처음 태어난 태초의 루미
  byeolmuri: { pal: tone('#1a1648', '#30307a', '#5a62b8'), belly: '#c8d0ff', accent: tone('#c9a23a', '#ffd65a', '#fff8c8'), wingPal: tone('#3a2a8a', '#7a6ae0', '#d8d0ff'), ears: 'horn', tail: 'star', extras: ['wings', 'stars', 'glow'], head: 8, body: [7, 6], eyeColor: '#ffe58a', faceMask: true, cheeks: '#8a7ae0' },
  onnuri: { pal: tone('#b8a890', '#f4eee2', '#ffffff'), belly: '#fffaf0', accent: tone('#c98a2a', '#ffd65a', '#fff4b0'), wingPal: tone('#e0b0d8', '#ffe0f4', '#ffffff'), ears: 'feather', tail: 'star', extras: ['wings', 'stars', 'glow'], head: 8, body: [7, 6], eyeColor: '#5ac8a8', faceMask: true, cheeks: '#ffb0c8' },
  stella: { pal: tone('#8a92c8', '#c8d0f4', '#f0f2ff'), belly: '#ffffff', accent: tone('#a83a78', '#f07ab0', '#ffc0dc'), wingPal: tone('#3a2a7a', '#6a52c8', '#b08af0'), ears: 'horn', tail: 'star', extras: ['stars', 'glow'], head: 8, body: [7, 6], eyeColor: '#3a2a8a', faceMask: true, cheeks: '#ffc0dc' },
  haerang: { pal: tone('#0a2a5e', '#15509a', '#2684d4'), belly: '#d8f8ff', accent: tone('#0e6a82', '#1fa8c4', '#6ef0ff'), wingPal: tone('#0e6a82', '#38c8e8', '#b0f8ff'), ears: 'horn', tail: 'star', extras: ['wings', 'stars', 'glow'], head: 8, body: [7, 6], eyeColor: '#ffe878', faceMask: true, cheeks: '#6ef0ff' },
  // 사이드 스토리 전설 (큰 그림 · 필드 시트는 legends.mjs 가 그림 — 여기 색은 아이콘 · 도감 보조용)
  hwaryun: { pal: tone('#6a1606', '#b8361a', '#ee7428'), belly: '#ffcf68', accent: tone('#b8300a', '#f6681c', '#ffb440'), wingPal: tone('#b8300a', '#f6681c', '#ffb440'), ears: 'horn', tail: 'star', extras: ['wings', 'glow'], head: 8, body: [7, 6], eyeColor: '#fff27a', faceMask: true },
  hwiram: { pal: tone('#163450', '#2a5e8e', '#5c9ed2'), belly: '#f2f9ff', accent: tone('#a8800a', '#ffd02a', '#fff27a'), wingPal: tone('#8aa6be', '#cfe2f2', '#ffffff'), ears: 'feather', tail: 'feathers', extras: ['wings'], head: 8, body: [7, 6], eyeColor: '#ffe878', faceMask: true },
  narin: { pal: tone('#9a4482', '#dc78bc', '#ffc2e6'), belly: '#ffffff', accent: tone('#2a8a6a', '#5ad0a0', '#b0f4d4'), wingPal: tone('#c8609a', '#ff9ccc', '#ffe0f2'), ears: 'feather', tail: 'star', extras: ['clearwings', 'glow'], head: 8, body: [6, 5], eyeColor: '#5a2a8a', faceMask: true, cheeks: '#ff7aa8' },
  banseok: { pal: tone('#3a2c20', '#6a5440', '#9a805e'), belly: '#d0b890', accent: tone('#8a4a0a', '#d08a1a', '#ffc850'), ears: 'none', tail: 'stub', extras: ['shell'], head: 7, body: [8, 6], eyeColor: '#ffd040' },
  cheongyeop: { pal: tone('#1a4a26', '#357a36', '#6cb450'), belly: '#bfe89a', accent: tone('#3a2414', '#6a4428', '#966a40'), ears: 'horn', tail: 'curlleaf', extras: ['moss'], head: 8, body: [7, 6], eyeColor: '#1a3a1a', faceMask: true },
  // 챌린지 던전 준전설 2종 (안개 숲의 미로: 미림 · 어둠의 동굴 탈출 미로: 닉시온)
  mirim: { pal: tone('#2a6c54', '#58b48e', '#a8f0ce'), belly: '#eefcf4', accent: tone('#6e88c8', '#b0d8ff', '#f0faff'), wingPal: tone('#58a888', '#9ae4c4', '#e0fff2'), ears: 'forestcrown', tail: 'curlleaf', extras: ['clearwings', 'glow', 'stars'], head: 8, body: [6, 5], eyeColor: '#3a7a6a', faceMask: true, cheeks: '#ffc2dc' },
  nyxion: { pal: tone('#1c1434', '#382664', '#6c4ca8'), belly: '#d8c8ff', accent: tone('#8a30a8', '#d868f8', '#ffc4ff'), wingPal: tone('#20143c', '#522c88', '#a06af0'), ears: 'horn', tail: 'star', extras: ['wings', 'stars', 'glow'], head: 8, body: [7, 6], eyeColor: '#ff70c8', faceMask: true, cheeks: '#8a52e0' },
  astra: { id: 'astra', stage: 2, legendary: true, bodyType: 'dragon', subStyle: 'cosmic', eyeStyle: 'noble', motif: 'halo', pal: tone('#2a2a6a', '#4a5ab8', '#8a9ae8'), belly: '#e8e0ff', accent: tone('#c99a2a', '#ffd65a', '#fff4b0'), wingPal: tone('#6a5ab8', '#a8a0f0', '#e0dcff'), ears: 'horn', tail: 'star', extras: ['wings', 'stars'], head: 7, body: [6, 5], eyeColor: '#ffd65a', faceMask: true },
  // ── 솔라리스 신대륙 신규 루미 24종 (일반은 귀엽게 · 전설은 멋지게!) ──
  coralin:    { id: 'coralin',    stage: 0, bodyType: 'aquatic',   subStyle: 'dolphin', eyeStyle: 'cute',  motif: 'bubbles', pal: tone('#1c7c88', '#36b8c4', '#8ef0f6'), belly: '#fff0f4', accent: tone('#c8446c', '#ff7ca4', '#ffc4d8'), ears: 'fin', tail: 'watertail', extras: ['collar', 'glow'], head: 7, body: [6, 5], cheeks: '#ff90b8', eyeColor: '#ff70a0', faceMask: true },
  coralking:  { id: 'coralking',  stage: 2, bodyType: 'dragon',    subStyle: 'serpent', eyeStyle: 'noble', motif: 'bubbles', pal: tone('#125c74', '#2298b2', '#70e0ee'), belly: '#fff4f8', accent: tone('#b82e5c', '#f45e90', '#ffb8d4'), wingPal: tone('#2488a4', '#64d4e8', '#c8f8ff'), ears: 'tidecrown', tail: 'tidetail', extras: ['watermane', 'watercape', 'stars', 'glow'], head: 7.8, body: [7.4, 6.0], cheeks: '#ff88b8', eyeColor: '#ffe058', faceMask: true },
  sakurabi:   { id: 'sakurabi',   stage: 0, bodyType: 'quadruped', subStyle: 'canine',  eyeStyle: 'cute',  pal: tone('#b8547c', '#f088b0', '#ffcce0'), belly: '#fff8fb', accent: tone('#2c7a48', '#52b870', '#9ef0b0'), ears: 'pointy', tail: 'fluffy', bigTail: true, extras: ['collar'], head: 7, body: [6, 5], cheeks: '#ff7aa8', eyeColor: '#3a8a5a', faceMask: true },
  sakurfox:   { id: 'sakurfox',   stage: 2, bodyType: 'quadruped', subStyle: 'canine',  eyeStyle: 'cute',  motif: 'tails3', pal: tone('#a23c6a', '#e46c9c', '#ffbcd6'), belly: '#fffafc', accent: tone('#206e44', '#44b472', '#9af4b8'), wingPal: tone('#d06898', '#ffa8cc', '#ffe4f0'), ears: 'forestcrown', tail: 'starleaf', bigTail: true, extras: ['leafcape', 'clearwings', 'stars', 'glow'], head: 7.6, body: [7.2, 5.8], cheeks: '#ff88b8', eyeColor: '#ffe468', faceMask: true },
  amethy:     { id: 'amethy',     stage: 0, bodyType: 'golem',     subStyle: 'titan',   eyeStyle: 'cute',  pal: tone('#4a2878', '#7c48bc', '#b88cf4'), belly: '#e8dcff', accent: tone('#3a4868', '#6e82aa', '#b4c8ec'), ears: 'horn', tail: 'stub', extras: ['shell', 'glow'], head: 7, body: [7, 5.5], eyeColor: '#70f0ff' },
  amethgolem: { id: 'amethgolem', stage: 2, bodyType: 'golem',     subStyle: 'titan',   eyeStyle: 'gem',   motif: 'spikes', pal: tone('#32185c', '#6032a2', '#a274e8'), belly: '#dccaff', accent: tone('#2a3650', '#5c7098', '#a8bce4'), ears: 'horn', tail: 'stub', extras: ['shell', 'mane', 'stars', 'glow'], head: 7.8, body: [8.2, 6.4], eyeColor: '#ffe066' },
  solcub:     { id: 'solcub',     stage: 0, bodyType: 'quadruped', subStyle: 'feline',  eyeStyle: 'cute',  pal: tone('#b86a18', '#ec9a34', '#ffd078'), belly: '#fff4d4', accent: tone('#a82818', '#e44e2a', '#ff9860'), ears: 'pointy', tail: 'flame', extras: ['mane', 'spots'], head: 7.2, body: [6.4, 5.2], cheeks: '#ff7a4a', eyeColor: '#ff4820', faceMask: true },
  solsphinx:  { id: 'solsphinx',  stage: 2, bodyType: 'quadruped', subStyle: 'feline',  eyeStyle: 'noble', motif: 'flames', pal: tone('#964c0c', '#d87c20', '#ffc058'), belly: '#fff6dc', accent: tone('#981e12', '#e04224', '#ff9450'), wingPal: tone('#c87818', '#ffa830', '#ffe888'), ears: 'solarcrown', tail: 'solartail', extras: ['flamemane', 'wings', 'stars', 'glow'], head: 7.8, body: [7.6, 6.0], eyeColor: '#fff060', faceMask: true },
  aurabear:   { id: 'aurabear',   stage: 0, bodyType: 'quadruped', subStyle: 'bear',    eyeStyle: 'cute',  pal: tone('#6898b8', '#a8d8f0', '#e4f8ff'), belly: '#ffffff', accent: tone('#288c9a', '#52d8d8', '#b4fff8'), ears: 'round', tail: 'stub', extras: ['collar', 'glow'], head: 7.4, body: [7, 5.8], cheeks: '#80e8ff', eyeColor: '#ffe040', faceMask: true },
  auratitan:  { id: 'auratitan',  stage: 2, bodyType: 'golem',     subStyle: 'titan',   eyeStyle: 'noble', motif: 'spikes', pal: tone('#4274a0', '#7eb8e2', '#c8ecff'), belly: '#f4fcff', accent: tone('#1a7888', '#42d4cc', '#a8fff4'), wingPal: tone('#4890d0', '#88e0ff', '#e0ffff'), ears: 'horn', tail: 'star', extras: ['mane', 'stars', 'glow'], head: 8, body: [8.2, 6.4], eyeColor: '#ffe858', faceMask: true },
  skydrake:   { id: 'skydrake',   stage: 1, bodyType: 'dragon',    subStyle: 'wyvern',  eyeStyle: 'cute',  pal: tone('#26528a', '#4884c8', '#90c4f8'), belly: '#e8f6ff', accent: tone('#c89420', '#f6ca4c', '#fff4a0'), wingPal: tone('#3a6ca8', '#78b8f0', '#cce8ff'), ears: 'horn', tail: 'feathers', extras: ['wings'], head: 7.2, body: [6.5, 5.2], eyeColor: '#ffe058', faceMask: true },
  celestdrake:{ id: 'celestdrake',stage: 2, bodyType: 'dragon',    subStyle: 'wyvern',  eyeStyle: 'noble', pal: tone('#183870', '#3266b4', '#78aef2'), belly: '#eef8ff', accent: tone('#be8616', '#f4c03c', '#fff294'), wingPal: tone('#285498', '#60a4ee', '#c0e4ff'), ears: 'horn', tail: 'star', extras: ['wings', 'mane', 'stars', 'glow'], head: 8, body: [7.8, 6.2], eyeColor: '#fff06a', faceMask: true },
  // 솔라리스 준전설 3종 (포켓몬 전설 스타일 × 우리 게임 그림체!)
  coralia:    { id: 'coralia',    stage: 2, legendary: true, bodyType: 'biped',  subStyle: 'siren',  eyeStyle: 'noble', motif: 'bubbles', pal: tone('#0c5470', '#1c96b2', '#70e8f4'), belly: '#fff2f8', accent: tone('#c83c78', '#ff78b4', '#ffd0e8'), wingPal: tone('#1a7ca0', '#58d4ec', '#c8fcff'), ears: 'tidecrown', tail: 'tidetail', extras: ['watercape', 'clearwings', 'stars', 'glow'], head: 8, body: [7.2, 6.0], eyeColor: '#48d4ff', faceMask: true, cheeks: '#ff98c8' },
  sakuraya:   { id: 'sakuraya',   stage: 2, legendary: true, bodyType: 'biped',  subStyle: 'siren',  eyeStyle: 'noble', motif: 'petals',  pal: tone('#9a2e64', '#de609a', '#ffbadc'), belly: '#fff8fc', accent: tone('#248a54', '#50cc88', '#aaf8cc'), wingPal: tone('#c8508c', '#ff98c8', '#ffe4f2'), ears: 'forestcrown', tail: 'starleaf', extras: ['leafcape', 'wings', 'stars', 'glow'], head: 8, body: [7.2, 6.0], eyeColor: '#ff70a8', faceMask: true, cheeks: '#ff80b8' },
  amethion:   { id: 'amethion',   stage: 2, legendary: true, bodyType: 'golem',  subStyle: 'titan',  eyeStyle: 'noble', motif: 'spikes',  pal: tone('#2a1454', '#562c9c', '#9c6ee8'), belly: '#e4d4ff', accent: tone('#304468', '#6484b8', '#b8d4ff'), wingPal: tone('#482488', '#8c5ce0', '#d8c0ff'), ears: 'horn', tail: 'star', extras: ['shell', 'wings', 'stars', 'glow'], head: 8, body: [8.2, 6.4], eyeColor: '#78f4ff' },
  // 솔라리스 초전설 2종 + 최종 신화 1종 (루기아·레시라무급 웅장한 포켓몬 전설!)
  eclipsa:    { id: 'eclipsa',    stage: 2, legendary: true, bodyType: 'dragon', subStyle: 'cosmic', eyeStyle: 'noble', motif: 'crescent', pal: tone('#120c26', '#281a52', '#583c98'), belly: '#c8b4f8', accent: tone('#a82058', '#f0488c', '#ff9ec4'), wingPal: tone('#1a1038', '#462682', '#9462e8'), ears: 'horn', tail: 'star', extras: ['wings', 'mane', 'stars', 'glow'], head: 8.2, body: [7.8, 6.2], eyeColor: '#ff5898', faceMask: true },
  aurorion:   { id: 'aurorion',   stage: 2, legendary: true, bodyType: 'dragon', subStyle: 'cosmic', eyeStyle: 'noble', motif: 'halo',     pal: tone('#245888', '#4c98d4', '#9ce0ff'), belly: '#f2fcff', accent: tone('#1ea090', '#4cf0cc', '#b8fff0'), wingPal: tone('#3c74c0', '#80d4ff', '#e4ffff'), ears: 'horn', tail: 'star', extras: ['wings', 'mane', 'stars', 'glow'], head: 8.2, body: [7.8, 6.2], eyeColor: '#ffe868', faceMask: true },
  solarion:   { id: 'solarion',   stage: 2, legendary: true, bodyType: 'dragon', subStyle: 'cosmic', eyeStyle: 'noble', motif: 'halo',     pal: tone('#b87414', '#f4b838', '#fff090'), belly: '#fffcf0', accent: tone('#6830b8', '#a864f8', '#e4c4ff'), wingPal: tone('#d88820', '#ffd258', '#fff8c0'), ears: 'solarcrown', tail: 'solartail', extras: ['wings', 'flamecape', 'stars', 'glow'], head: 8.4, body: [8.0, 6.4], eyeColor: '#58f0ff', faceMask: true },
  // 솔라리스 고유 생태 루미 6종 추가 (총 24종!)
  blossomoth: { id: 'blossomoth', stage: 2, bodyType: 'float',     subStyle: 'butterfly', eyeStyle: 'cute',  motif: 'petals', pal: tone('#c85a8c', '#ff9ec8', '#ffe4f2'), belly: '#fffafc', accent: tone('#308c54', '#60cc84', '#b8f8c8'), wingPal: tone('#d86ca0', '#ffb0d8', '#fff0f8'), ears: 'antenna', tail: 'curlleaf', extras: ['clearwings', 'glow', 'stars'], head: 7.2, body: [6, 5], cheeks: '#ff6ea0', eyeColor: '#2a7a48', faceMask: true },
  prismcrab:  { id: 'prismcrab',  stage: 2, bodyType: 'golem',     subStyle: 'crab',      eyeStyle: 'cute',  pal: tone('#422078', '#7848c8', '#c098ff'), belly: '#e8e0ff', accent: tone('#1c7c94', '#48cce0', '#b8f8ff'), ears: 'horn', tail: 'stub', extras: ['shell', 'glow'], head: 7.4, body: [8.0, 5.8], eyeColor: '#ffe860' },
  sunfalcon:  { id: 'sunfalcon',  stage: 2, bodyType: 'avian',     subStyle: 'raptor',    eyeStyle: 'noble', motif: 'flames', pal: tone('#b85414', '#f08a28', '#ffd468'), belly: '#fff6d8', accent: tone('#a82418', '#e84828', '#ffa060'), wingPal: tone('#c87018', '#ffb038', '#fff090'), ears: 'feather', tail: 'feathers', mouth: 'beak', extras: ['wings', 'stars', 'glow'], head: 7.4, body: [6.8, 5.4], eyeColor: '#ff3820', faceMask: true },
  abyssray:   { id: 'abyssray',   stage: 2, bodyType: 'aquatic',   subStyle: 'manta',     eyeStyle: 'cute',  pal: tone('#14205c', '#2848a8', '#6898f8'), belly: '#d8f4ff', accent: tone('#1888a8', '#48e0ff', '#c8ffff'), wingPal: tone('#1c3278', '#4478d8', '#a0d4ff'), ears: 'fin', tail: 'watertail', extras: ['wings', 'glow', 'stars'], legs: 'none', head: 7.4, body: [7.6, 5.4], eyeColor: '#ffe878', faceMask: true },
  aurorawolf: { id: 'aurorawolf', stage: 2, bodyType: 'quadruped', subStyle: 'canine',    eyeStyle: 'noble', pal: tone('#306498', '#68b0e4', '#c4ecff'), belly: '#f4fcff', accent: tone('#1ca098', '#48f0d8', '#b8fff4'), ears: 'pointy', tail: 'fluffy', bigTail: true, extras: ['mane', 'stars', 'glow'], head: 7.6, body: [7.4, 5.8], eyeColor: '#ffe048', faceMask: true },
  starowl:    { id: 'starowl',    stage: 2, bodyType: 'avian',     subStyle: 'owl',       eyeStyle: 'cute',  pal: tone('#262068', '#4c46b4', '#9894f0'), belly: '#f4f0ff', accent: tone('#c89420', '#ffd858', '#fff6b0'), wingPal: tone('#383088', '#7470d8', '#c8c4ff'), ears: 'feather', tail: 'star', mouth: 'beak', extras: ['wings', 'stars', 'glow'], head: 7.8, body: [7.0, 5.8], eyeColor: '#ffd848', faceMask: true },
  // ── 솔라리스 신규 전설 5종 (성간단 인공 실험체 3 + 뮤츠급 인공 전설 네오스텔라 + 공존 전설 하모니아!) ──
  proto_alpha:    { id: 'proto_alpha',    stage: 2, legendary: true, bodyType: 'float',  subStyle: 'crystal', eyeStyle: 'noble', pal: tone('#683088', '#b868e8', '#f0d4ff'), belly: '#ffffff', accent: tone('#d03898', '#ff78d4', '#ffd8f4'), wingPal: tone('#1888c8', '#68e8ff', '#d8fcff'), ears: 'horn', tail: 'star', extras: ['stars', 'glow'], eyeColor: '#68f4ff' },
  proto_venom:    { id: 'proto_venom',    stage: 2, legendary: true, bodyType: 'golem',  subStyle: 'titan',   eyeStyle: 'noble', pal: tone('#2c1248', '#5c2890', '#9c68d8'), belly: '#e4d4ff', accent: tone('#209848', '#58f080', '#c4ffd4'), wingPal: tone('#209848', '#58f080', '#c4ffd4'), ears: 'horn', tail: 'star', extras: ['stars', 'glow'], eyeColor: '#70ff88' },
  proto_mecha:    { id: 'proto_mecha',    stage: 2, legendary: true, bodyType: 'golem',  subStyle: 'titan',   eyeStyle: 'noble', pal: tone('#38486c', '#748cb8', '#cad8f0'), belly: '#eef4ff', accent: tone('#b82888', '#f468c8', '#ffc8ec'), wingPal: tone('#c89018', '#ffd850', '#fff8c0'), ears: 'horn', tail: 'star', extras: ['wings', 'stars', 'glow'], eyeColor: '#ff70d8' },
  nyx_aether:     { id: 'nyx_aether',     stage: 2, legendary: true, bodyType: 'biped',  subStyle: 'warrior', eyeStyle: 'noble', pal: tone('#1c2238', '#344266', '#7288b8'), belly: '#e2ecff', accent: tone('#0891b2', '#22d3ee', '#cffafe'), wingPal: tone('#9333ea', '#e879f9', '#fdf4ff'), ears: 'crest', tail: 'none', extras: ['wings', 'stars', 'glow'], eyeColor: '#22d3ee' },
  harmony_celest: { id: 'harmony_celest', stage: 2, legendary: true, bodyType: 'biped',  subStyle: 'siren',   eyeStyle: 'noble', motif: 'halo', pal: tone('#d078a8', '#ffb8dc', '#fff0f8'), belly: '#ffffff', accent: tone('#289878', '#68f0c0', '#d4fff0'), wingPal: tone('#d09420', '#ffe468', '#fffce0'), ears: 'feather', tail: 'star', extras: ['wings', 'stars', 'glow'], eyeColor: '#48d8b8' },
  ...SOLARIS_NEW_ART,
};

/**
 * 배틀용 고해상도 시트: 64×64 선명한 포켓몬 GBA/DS 픽셀아트를 2× 최근접 확대 → 128px × 6프레임
 * (흐릿한 안티에일리어싱 없는 칼같은 도트 감성 + 기존 128px 시트 포맷 100% 호환!)
 */
export function buildCreatureSheetHD(cfg, coordId = '') {
  const F = 128, img = new Img(F * 6, F);
  CVIEWS.forEach((v, vi) => {
    for (let f = 0; f < 2; f++) {
      const px64 = drawCreature(cfg, v, f, coordId, 64);
      img.blit(scaleNN(px64, 2), (vi * 2 + f) * F, 0);
    }
  });
  return img;
}
export function buildCreatureSheet(cfg, coordId = '') {
  const img = new Img(CF * 6, CF);
  CVIEWS.forEach((v, vi) => {
    for (let f = 0; f < 2; f++) img.blit(drawCreature(cfg, v, f, coordId, CF), (vi * 2 + f) * CF, 0);
  });
  return img;
}
