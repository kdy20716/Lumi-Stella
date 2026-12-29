// 루미 스텔라 전용 귀엽고 포근한 포켓몬 스타일 픽셀아트 엔진
// - 일반 루미: 이브이·피카츄·나몰빼미·팽도리·모부기·냐스퍼 감성의 둥글고 몽실몽실한 비율 + 초롱초롱 큰 눈 + 뚜렷한 컨셉 실루엣
// - 전설/최종 드래곤: 루기아·레쿠쟈·스이쿤·디안시·라티아스 감성의 멋지고 우아한 포켓몬 비율 + 우리 게임 특유의 따뜻한 셀 셰이딩
// - 0..64 통일 설계 좌표 → N=64(배틀 HD 2× 확대 = 128px) & N=32(필드/도감) 동시 래스터
// - 부위 간 거친 검은 절단선(inner seam) 제거 → 하나의 부드러운 덩어리 + 색상 맞춤 1px 외곽선(sel-out)
import { Img, rgba, mix, darken, lighten, withAlpha } from './lib/img.mjs';
import { P } from './lib/palette.mjs';

const D = 64;
const tone = (d, b, l) => ({ d, b, l });

// ── 도형 SDF 헬퍼 (0..64 설계 좌표) ─────────────────────────
const ell = (cx, cy, rx, ry, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  const irx = 1 / Math.max(0.2, rx), iry = 1 / Math.max(0.2, ry);
  const rmax = Math.max(rx, ry);
  const fn = (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * c + dy * s) * irx, v = (-dx * s + dy * c) * iry;
    return u * u + v * v <= 1;
  };
  fn.bb = [cx - rmax, cy - rmax, cx + rmax, cy + rmax];
  return fn;
};
const box = (x0, y0, x1, y1) => {
  const fn = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  fn.bb = [x0, y0, x1, y1];
  return fn;
};
const poly = (pts) => {
  const n = pts.length;
  let minX = 999, minY = 999, maxX = -999, maxY = -999;
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i];
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (py < minY) minY = py; if (py > maxY) maxY = py;
  }
  const fn = (x, y) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return false;
    let ins = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
    return ins;
  };
  fn.bb = [minX, minY, maxX, maxY];
  return fn;
};
const cap = (x1, y1, x2, y2, r1, r2 = r1) => {
  const vx = x2 - x1, vy = y2 - y1, L = vx * vx + vy * vy || 1;
  const rmax = Math.max(r1, r2);
  const fn = (x, y) => {
    const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / L));
    const r = r1 + (r2 - r1) * t;
    const dx = x - (x1 + t * vx), dy = y - (y1 + t * vy);
    return dx * dx + dy * dy <= r * r;
  };
  fn.bb = [Math.min(x1, x2) - rmax, Math.min(y1, y2) - rmax, Math.max(x1, x2) + rmax, Math.max(y1, y2) + rmax];
  return fn;
};
const chain = (pts, r0, r1 = r0) => {
  const parts = [];
  let minX = 999, minY = 999, maxX = -999, maxY = -999;
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const ra = r0 + (r1 - r0) * (i / n), rb = r0 + (r1 - r0) * ((i + 1) / n);
    const c = cap(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], ra, rb);
    parts.push(c);
    if (c.bb[0] < minX) minX = c.bb[0]; if (c.bb[1] < minY) minY = c.bb[1];
    if (c.bb[2] > maxX) maxX = c.bb[2]; if (c.bb[3] > maxY) maxY = c.bb[3];
  }
  const fn = (x, y) => {
    if (x < minX || x > maxX || y < minY || y > maxY) return false;
    for (let i = 0; i < parts.length; i++) if (parts[i](x, y)) return true;
    return false;
  };
  fn.bb = [minX, minY, maxX, maxY];
  return fn;
};
const any = (...fs) => {
  let minX = 999, minY = 999, maxX = -999, maxY = -999, allBB = true;
  for (const f of fs) {
    if (!f.bb) { allBB = false; break; }
    if (f.bb[0] < minX) minX = f.bb[0]; if (f.bb[1] < minY) minY = f.bb[1];
    if (f.bb[2] > maxX) maxX = f.bb[2]; if (f.bb[3] > maxY) maxY = f.bb[3];
  }
  const fn = (x, y) => {
    if (allBB && (x < minX || x > maxX || y < minY || y > maxY)) return false;
    for (let i = 0; i < fs.length; i++) if (fs[i](x, y)) return true;
    return false;
  };
  if (allBB) fn.bb = [minX, minY, maxX, maxY];
  return fn;
};
const sub = (a, b) => {
  const fn = (x, y) => a(x, y) && !b(x, y);
  if (a.bb) fn.bb = a.bb;
  return fn;
};

function normPal(p) {
  if (!p) return { d: '#4a4a5a', b: '#88889c', l: '#c8c8dc' };
  if (typeof p === 'string' || Array.isArray(p)) return { d: darken(p, 0.25), b: p, l: lighten(p, 0.34) };
  return p;
}

/**
 * 우리 게임 감성의 포근한 4단 셀 셰이딩 (부드러운 덩어리감, 거친 내부 검은선 없음!)
 * - rim: 우하단 따뜻한 그림자, spec: 좌상단 말랑한 하이라이트, seam: 필요할 때만 아주 은은한 동색 음영
 */
function paint(img, N, shape, palIn, opts = {}) {
  const pal = normPal(palIn);
  const { rim = true, seam = false, spec = true, flat = false, alpha = 1 } = opts;
  const k = D / N;
  let x0 = 0, y0 = 0, x1 = N - 1, y1 = N - 1;
  if (shape.bb) {
    x0 = Math.max(0, Math.floor(shape.bb[0] / k) - 2);
    y0 = Math.max(0, Math.floor(shape.bb[1] / k) - 2);
    x1 = Math.min(N - 1, Math.ceil(shape.bb[2] / k) + 2);
    y1 = Math.min(N - 1, Math.ceil(shape.bb[3] / k) + 2);
  }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  if (bw <= 0 || bh <= 0) return;
  const m = new Uint8Array(bw * bh);
  let has = false, sxMin = bw, syMin = bh, sxMax = -1, syMax = -1;
  for (let j = 0; j < bh; j++) {
    const dy = (y0 + j + 0.5) * k;
    for (let i = 0; i < bw; i++) {
      if (shape((x0 + i + 0.5) * k, dy)) {
        m[j * bw + i] = 1;
        has = true;
        if (i < sxMin) sxMin = i; if (i > sxMax) sxMax = i;
        if (j < syMin) syMin = j; if (j > syMax) syMax = j;
      }
    }
  }
  if (!has) return;
  const at = (i, j) => i >= 0 && j >= 0 && i < bw && j < bh && m[j * bw + i] === 1;
  const cSeam = rgba(darken(pal.d, 0.28));
  const cDark = rgba(pal.d);
  const cBase = rgba(pal.b);
  const cLight = rgba(pal.l);
  const cHi = rgba(lighten(pal.l, 0.36));
  const w = N >= 48 ? 2 : 1;
  const cx = (sxMin + sxMax) * 0.5, cy = (syMin + syMax) * 0.5;
  const rx = Math.max(1, (sxMax - sxMin) * 0.5), ry = Math.max(1, (syMax - syMin) * 0.5);

  for (let j = syMin; j <= syMax; j++) {
    for (let i = sxMin; i <= sxMax; i++) {
      if (!m[j * bw + i]) continue;
      let col = cBase;
      if (!flat) {
        const nx = (i - cx) / rx, ny = (j - cy) / ry;
        const lit = nx * 0.50 + ny * 0.86;
        const edgeBR1 = !at(i, j + 1) || !at(i + 1, j);
        const edgeBR2 = !at(i + w, j + w) || !at(i + w, j) || !at(i, j + w);
        const edgeTL2 = !at(i - w, j - w) || !at(i - w, j) || !at(i, j - w);
        if (seam && edgeBR1) col = cSeam;
        else if (rim && (edgeBR2 || lit > 0.56)) col = lit > 0.85 ? cSeam : cDark;
        else if (spec && nx < -0.15 && nx > -0.68 && ny < -0.18 && ny > -0.68 && (nx * nx + ny * ny) < 0.42) col = cHi;
        else if (edgeTL2 && lit < -0.15) col = cLight;
        else if (lit < -0.32) col = cLight;
      }
      if (alpha < 1) {
        img.set(x0 + i, y0 + j, [col[0], col[1], col[2], Math.round(col[3] * alpha)]);
      } else {
        img.put(x0 + i, y0 + j, col);
      }
    }
  }
}

function dot(img, N, x, y, r, col) {
  const k = N / D;
  if (r <= 0.6) { img.set(Math.round(x * k), Math.round(y * k), col); return; }
  img.ellipse(x * k, y * k, Math.max(0.7, r * k), Math.max(0.7, r * k), col);
}
function seg(img, N, x0, y0, x1, y1, col) {
  const k = N / D;
  img.line(x0 * k, y0 * k, x1 * k, y1 * k, col);
}
function starShape(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : r * 0.44;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return poly(pts);
}

/** 우리 게임 감성의 부드러운 색상 맞춤 1px 외곽선 (sel-out) */
function pixelOutline(img, baseDark) {
  const src = img.clone();
  const W = img.w, H = img.h;
  const warmInk = rgba(mix(darken(baseDark, 0.58), '#261830', 0.45));
  const deepInk = rgba(mix(darken(baseDark, 0.72), '#1a1024', 0.52));
  const n4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (src.alpha(x, y) > 120) continue;
      let hit = null, litEdge = false;
      for (const [dx, dy] of n4) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const p = src.get(nx, ny);
        if (p[3] > 180) {
          hit = p;
          if (dx === 1 || dy === 1) litEdge = true;
          break;
        }
      }
      if (!hit) continue;
      const col = litEdge
        ? mix(darken(hit, 0.48), warmInk, 0.36)
        : mix(darken(hit, 0.66), deepInk, 0.48);
      img.put(x, y, [col[0], col[1], col[2], 255]);
    }
  }
}

export function scaleNN(src, factor = 2) {
  const dst = new Img(src.w * factor, src.h * factor);
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const si = (y * src.w + x) * 4;
      const r = src.d[si], g = src.d[si + 1], b = src.d[si + 2], a = src.d[si + 3];
      if (!a) continue;
      for (let j = 0; j < factor; j++) {
        for (let i = 0; i < factor; i++) {
          const di = ((y * factor + j) * dst.w + (x * factor + i)) * 4;
          dst.d[di] = r; dst.d[di + 1] = g; dst.d[di + 2] = b; dst.d[di + 3] = a;
        }
      }
    }
  }
  return dst;
}

// ── 귀엽고 호감 가는 눈·표정 시스템 (기괴함 ZERO!) ──────────────
// - cute: 크고 반짝이는 포켓몬 마스코트 눈 + 분홍 볼터치 + 귀여운 입
// - noble: 전설·최종진화용 늠름하고 맑은 포켓몬 눈 (스이쿤·루기아·라티아스 스타일!)
// - gem: 시계·수정·성검·골렘용 반짝이는 보석/코어 눈 (지라치·메리시·단칼빙 스타일!)
function drawFace(img, N, c, hx, hy, view, f, opts = {}) {
  if (view === 'up') return;
  const side = view === 'left';
  const style = opts.eyeStyle ?? inferEyeStyle(c);
  const iris = c.eyeColor ?? (c.accent?.b ?? '#4a52a8');
  const irisHi = lighten(iris, 0.48);
  const ink = '#1e1228';
  const spread = opts.eyeSpread ?? 4.8;
  const ey = hy + (opts.eyeY ?? 0);
  const exList = side ? [hx - (opts.sideEyeShift ?? 3.8)] : [hx - spread, hx + spread];
  const sc = opts.eyeScale ?? 1;

  for (let ei = 0; ei < exList.length; ei++) {
    const ex = exList[ei];
    const dir = side ? -1 : (ei === 0 ? -1 : 1);

    if (style === 'gem') {
      // 보석/기계/검: 귀엽고 선명하게 빛나는 둥근 보석 눈!
      const rx = 2.4 * sc, ry = 2.6 * sc;
      paint(img, N, ell(ex, ey, rx, ry), tone(ink, ink, ink), { flat: true });
      dot(img, N, ex, ey + 0.2, rx * 0.72, iris);
      dot(img, N, ex, ey + 0.55, rx * 0.45, irisHi);
      dot(img, N, ex - rx * 0.34, ey - ry * 0.34, rx * 0.44, '#ffffff');
    } else if (style === 'noble') {
      // 전설·멋진 3단계: 크고 맑고 당당한 포켓몬 영웅 눈 (절대 째려보거나 게슴츠레하지 않음!)
      const rx = 2.6 * sc, ry = 3.0 * sc;
      // 흰자 + 진한 홍채 + 아래 밝은 그라데이션 + 큰 흰 반짝이
      paint(img, N, ell(ex, ey, rx, ry), tone('#e8f2ff', '#ffffff', '#ffffff'), { flat: true });
      const ix = ex + (side ? -0.35 : 0.22 * dir);
      paint(img, N, ell(ix, ey + 0.1, rx * 0.74, ry * 0.84), tone(ink, ink, ink), { flat: true });
      dot(img, N, ix, ey + ry * 0.32, rx * 0.56, iris);
      dot(img, N, ix, ey + ry * 0.50, rx * 0.36, irisHi);
      dot(img, N, ex - rx * 0.28, ey - ry * 0.36, rx * 0.46, '#ffffff');
      if (N >= 48) dot(img, N, ex + rx * 0.32, ey + ry * 0.36, rx * 0.22, '#ffffff');
      // 멋지고 당당한 포켓몬 영웅 눈썹 (바깥쪽이 살짝 올라가고 안쪽이 내려가는 카리스마 라인!)
      if (side) seg(img, N, ex - rx * 0.95, ey - ry * 0.45, ex + rx * 0.85, ey - ry * 1.05, ink);
      else seg(img, N, ex - rx * 0.88 * dir, ey - ry * 0.52, ex + rx * 0.98 * dir, ey - ry * 1.05, ink);
    } else {
      // 'cute': 우리 게임 감성의 초롱초롱 큰 포켓몬 마스코트 눈!
      const rx = (c.eyes === 'big' ? 2.7 : 2.4) * sc;
      const ry = (c.eyes === 'big' ? 3.2 : 3.0) * sc;
      paint(img, N, ell(ex, ey, rx, ry), tone(ink, ink, ink), { flat: true });
      dot(img, N, ex, ey + ry * 0.34, rx * 0.72, iris);
      dot(img, N, ex, ey + ry * 0.52, rx * 0.48, irisHi);
      dot(img, N, ex - rx * 0.32, ey - ry * 0.34, rx * 0.48, '#ffffff');
      if (N >= 48) dot(img, N, ex + rx * 0.32, ey + ry * 0.38, rx * 0.24, '#ffffff');
    }
  }

  // 따뜻한 분홍/살구 볼터치 (cute 기본, noble 은 은은하게 또는 생략)
  if (style === 'cute' && opts.noBlush !== true) {
    const ch = c.cheeks ?? '#ff96b2';
    if (side) dot(img, N, hx - 1.2, ey + 3.6, 1.8, withAlpha(ch, 0.55));
    else {
      dot(img, N, hx - spread - 2.4, ey + 3.4, 1.8, withAlpha(ch, 0.55));
      dot(img, N, hx + spread + 2.4, ey + 3.4, 1.8, withAlpha(ch, 0.55));
    }
  }

  // 입 (귀여운 ω / 미소 / 작은 부리 / 전설의 당당한 미소)
  const mStyle = opts.mouth ?? c.mouth ?? (style === 'gem' ? 'smile' : 'cute');
  const mx = side ? hx - (opts.sideMouthShift ?? 6.0) : hx;
  const my = ey + (opts.mouthY ?? 4.2);
  if (mStyle === 'beak') {
    const beakPal = tone('#d88018', '#ffc23c', '#fff4a8');
    if (side) {
      paint(img, N, poly([[mx + 1.5, my - 1.8], [mx - 4.0, my + 0.5], [mx + 1.5, my + 2.0]]), beakPal);
    } else {
      paint(img, N, poly([[mx - 2.4, my - 1.2], [mx + 2.4, my - 1.2], [mx, my + 2.6]]), beakPal);
      dot(img, N, mx - 0.5, my - 0.6, 0.6, '#fffce0');
    }
  } else if (mStyle === 'smile') {
    const mc = '#5a2638';
    seg(img, N, mx - 2.6, my - 0.5, mx - 1.0, my + 1.0, mc);
    seg(img, N, mx - 1.0, my + 1.0, mx + 1.0, my + 1.0, mc);
    seg(img, N, mx + 1.0, my + 1.0, mx + 2.6, my - 0.5, mc);
  } else if (mStyle !== 'none') {
    const mc = '#6a2a3c';
    if (f) {
      paint(img, N, ell(mx, my + 0.6, 1.7, 1.5), tone('#9a3048', '#ff7890', '#ffb8c4'), { flat: true });
    } else {
      seg(img, N, mx - 2.0, my, mx - 0.7, my + 1.0, mc);
      seg(img, N, mx - 0.7, my + 1.0, mx + 0.7, my + 0.2, mc);
      seg(img, N, mx + 0.7, my + 0.2, mx + 2.0, my + 1.0, mc);
    }
  }
}

export function inferEyeStyle(c) {
  if (c.eyeStyle === 'noble' || c.eyeStyle === 'gem' || c.eyeStyle === 'cute') return c.eyeStyle;
  if (c.legendary) return 'noble';
  if (c.eyeStyle === 'visor') return 'gem';
  if (c.bodyType === 'golem' && (c.subStyle === 'titan' || c.subStyle === 'clock')) return 'gem';
  if (c.bodyType === 'float' && c.subStyle === 'blade') return 'gem';
  if (c.bodyType === 'dragon' && (c.stage ?? 0) >= 2) return 'noble';
  if (c.eyeStyle === 'fierce' && (c.stage ?? 0) >= 2) return 'noble';
  return 'cute';
}

// ── 귀 / 뿔 / 왕관 / 지느러미 장식 (크고 둥글고 매력적으로!) ─────
function drawHeadgear(img, N, c, hx, hy, hr, view, f, opts = {}) {
  const a = normPal(c.accent ?? c.pal), pal = normPal(c.pal);
  const side = view === 'left';
  const shift = side ? (opts.sideShift ?? 2.2) : 0;
  const mir = (fn) => { fn(-1); if (!side) fn(1); };
  const earType = opts.ears ?? c.ears;
  if (!earType || earType === 'none') return;

  switch (earType) {
    case 'long':
      mir((s) => {
        const ex = hx + s * (hr * 0.48) + shift;
        paint(img, N, ell(ex + s * 1.4, hy - hr - 5.2, 3.2, 8.6, s * 0.16), pal);
        if (view !== 'up') paint(img, N, ell(ex + s * 1.4, hy - hr - 4.4, 1.5, 5.4, s * 0.16), c.earInner ?? '#ffc2d8', { rim: false });
      });
      break;
    case 'pointy':
      mir((s) => {
        const ex = hx + s * (hr * 0.58) + shift;
        paint(img, N, poly([[ex - 4.2, hy - hr + 5.0], [ex + s * 3.0, hy - hr - 7.8], [ex + 4.2, hy - hr + 5.0]]), pal);
        if (view !== 'up') paint(img, N, poly([[ex - 2.0, hy - hr + 3.8], [ex + s * 1.8, hy - hr - 3.8], [ex + 2.0, hy - hr + 3.8]]), c.earInner ?? '#ffb8cc', { rim: false });
      });
      break;
    case 'floppy':
      mir((s) => {
        const ex = hx + s * (hr + 0.6) + shift;
        paint(img, N, ell(ex, hy - 0.5, 4.0, 7.6, s * -0.15), a);
        seg(img, N, ex, hy - 6, ex, hy + 5, a.d);
      });
      if (view !== 'up') {
        paint(img, N, cap(hx + shift, hy - hr + 1, hx + shift + 1.8, hy - hr - 5.2, 1.2, 0.9), P.bark.l1);
        paint(img, N, ell(hx + shift + 4.5, hy - hr - 5.8, 3.8, 2.3, -0.25), a);
        paint(img, N, ell(hx + shift - 2.5, hy - hr - 4.8, 3.0, 1.9, 0.3), a);
      }
      break;
    case 'leafantler':
    case 'forestcrown': {
      const crown = earType === 'forestcrown';
      mir((s) => {
        const ex = hx + s * (hr + 0.5) + shift;
        paint(img, N, ell(ex, hy + 0.5, 3.8, 7.6, s * -0.14), a);
        const ax = hx + s * 3.8 + shift, ay = hy - hr + 2.5;
        paint(img, N, chain([[ax, ay], [ax + s * (crown ? 7.5 : 5.0), ay - (crown ? 9.5 : 7.5)]], 1.7, 1.0), P.bark.l1);
        paint(img, N, ell(ax + s * (crown ? 8.2 : 5.8), ay - (crown ? 10.5 : 8.2), crown ? 4.8 : 3.8, crown ? 3.0 : 2.4, s * -0.2), a);
      });
      paint(img, N, starShape(hx + shift, hy - hr - (crown ? 3.5 : 1.5), crown ? 4.6 : 3.0), tone('#d89818', '#ffe458', '#fffce0'));
      break;
    }
    case 'catdrop':
    case 'wavecat':
    case 'tidecrown': {
      const big = earType === 'tidecrown';
      mir((s) => {
        const ex = hx + s * (hr * 0.62) + shift;
        paint(img, N, poly([[ex - 4.2, hy - hr + 5], [ex + s * (big ? 3.8 : 2.0), hy - hr - (big ? 8.5 : 7.0)], [ex + 4.0, hy - hr + 5]]), pal);
        if (view !== 'up') paint(img, N, poly([[ex - 2.0, hy - hr + 3.6], [ex + s * 1.4, hy - hr - 3.5], [ex + 2.0, hy - hr + 3.6]]), earType === 'catdrop' ? '#ffc4d8' : '#a8f4ff', { rim: false });
        paint(img, N, ell(ex + s * (big ? 4.0 : 2.2), hy - hr - (big ? 9.0 : 7.6), 2.5, 2.6), a);
      });
      if (big) paint(img, N, starShape(hx + shift, hy - hr - 3.5, 4.4), tone('#1890d0', '#98f4ff', '#ffffff'));
      else if (earType === 'wavecat' && view !== 'up') paint(img, N, ell(hx + shift, hy - hr + 2.5, 2.2, 2.6), tone('#1888c8', '#78f0ff', '#ffffff'));
      break;
    }
    case 'flamelong':
    case 'blazelong':
    case 'solarcrown': {
      const flick = f ? 1.5 : -1.2;
      const tall = earType === 'solarcrown' ? 9.5 : 8.0;
      mir((s) => {
        const ex = hx + s * (hr * 0.5) + shift;
        paint(img, N, ell(ex + s * 1.0, hy - hr - 2.2, 3.2, 6.4, s * 0.14), pal);
        if (view !== 'up') paint(img, N, ell(ex + s * 1.0, hy - hr - 1.8, 1.4, 4.0, s * 0.14), '#ffd4b0', { rim: false });
        paint(img, N, poly([[ex - 3.2, hy - hr - 5.5], [ex + s * 1.6 + flick, hy - hr - 5.5 - tall], [ex + 3.4, hy - hr - 5.5]]), tone('#d84014', '#ff8024', '#ffe860'));
        paint(img, N, poly([[ex - 1.5, hy - hr - 5.8], [ex + s * 0.8 + flick * 0.5, hy - hr - 5.5 - tall * 0.62], [ex + 1.5, hy - hr - 5.8]]), tone('#ffa028', '#fff078', '#fffce0'));
      });
      if (earType === 'solarcrown') paint(img, N, starShape(hx + shift, hy - hr - 3.2, 4.6), tone('#d86014', '#ffe458', '#fffce0'));
      break;
    }
    case 'round':
      mir((s) => {
        const ex = hx + s * (hr * 0.72) + shift;
        paint(img, N, ell(ex, hy - hr + 2.8, 4.6, 4.6), pal);
        if (view !== 'up') paint(img, N, ell(ex, hy - hr + 3.0, 2.4, 2.4), c.belly ?? a.l, { rim: false });
      });
      break;
    case 'drop':
      mir((s) => {
        const ex = hx + s * (hr * 0.78) + shift;
        paint(img, N, any(ell(ex, hy - hr + 2, 3.8, 3.8), poly([[ex - 3.0, hy - hr + 1], [ex + s * 2.8, hy - hr - 7.5], [ex + 3.0, hy - hr + 1]])), a);
      });
      break;
    case 'fin':
      mir((s) => {
        const ex = hx + s * (hr * 0.82) + shift;
        paint(img, N, ell(ex + s * 3.5, hy - 1, 5.2, 3.4, s * -0.45), a);
      });
      paint(img, N, poly([[hx - 2.6 + shift, hy - hr + 2.5], [hx + shift + (side ? 3 : 0), hy - hr - 6.5], [hx + 3.2 + shift, hy - hr + 2.5]]), a);
      break;
    case 'antler':
      mir((s) => {
        const bx = hx + s * 3.8 + shift, by = hy - hr + 2.5;
        paint(img, N, chain([[bx, by], [bx + s * 5.5, by - 9.0]], 1.7, 1.0), P.bark.l1);
        paint(img, N, cap(bx + s * 3.0, by - 5.5, bx + s * 8.0, by - 6.5, 1.3, 0.9), P.bark.l1);
        paint(img, N, ell(bx + s * 6.5, by - 9.8, 3.6, 2.5), a);
      });
      break;
    case 'crest':
    case 'feather':
      for (const [dx, h] of [[-4.2, 6.2], [0, 9.2], [4.2, 6.2]]) {
        const x = hx + dx + shift;
        paint(img, N, ell(x + (dx * 0.25), hy - hr - h * 0.42, 2.4, h * 0.62, dx * 0.08), a);
      }
      break;
    case 'antenna':
      mir((s) => {
        const bx = hx + s * 3.2 + shift;
        paint(img, N, chain([[bx, hy - hr + 2], [bx + s * 3.8, hy - hr - 7.5]], 1.1, 0.9), pal.d);
        paint(img, N, ell(bx + s * 4.2, hy - hr - 8.2, 2.8, 2.8), a);
        dot(img, N, bx + s * 3.6, hy - hr - 9.0, 0.9, '#fffce0');
      });
      break;
    case 'horn':
      mir((s) => {
        const bx = hx + s * (hr * 0.56) + shift;
        paint(img, N, poly([[bx - 2.8, hy - hr + 4], [bx + s * 4.8, hy - hr - 8.2], [bx + 2.8, hy - hr + 2.8]]), a);
      });
      if (c.legendary || (c.stage ?? 0) >= 2) {
        paint(img, N, starShape(hx + shift, hy - hr - 2.8, 4.0), a);
      }
      break;
    case 'cap': {
      const cy = hy - hr * 0.42;
      paint(img, N, ell(hx + shift * 0.4, cy, hr + 7.2, hr * 0.86 + 1.8), a);
      paint(img, N, ell(hx + shift * 0.4, cy + hr * 0.52, hr + 5.2, 3.0), tone(darken(c.belly, 0.2), c.belly, '#ffffff'), { rim: false });
      for (const [dx, dy, sr] of [[-7, -2.5, 2.4], [3.5, -4.0, 2.6], [8.0, 0.5, 2.0], [-1.5, 0.8, 2.2]]) {
        if (view === 'up' && dy > 0.2) continue;
        paint(img, N, ell(hx + dx + shift * 0.4, cy + dy, sr, sr * 0.8), '#fff8ee', { rim: false });
      }
      break;
    }
    case 'lilypad': {
      const cy = hy - hr + 1.2;
      paint(img, N, ell(hx + shift * 0.4, cy, hr + 3.8, 4.4), a);
      seg(img, N, hx + shift * 0.4, cy, hx + hr + 2, cy - 2, a.d);
      paint(img, N, ell(hx - 3.5 + shift * 0.4, cy - 3.0, 3.6, 2.6), tone('#d04880', '#ff8ec0', '#ffe0f0'));
      break;
    }
  }
}

// ── 꼬리 시스템 (복슬복슬하고 생기 넘치게!) ─────────────────────
function drawTail(img, N, c, tx, ty, view, f, scale = 1) {
  const a = normPal(c.accent ?? c.pal), pal = normPal(c.pal);
  const tailType = c.tail;
  if (!tailType || tailType === 'none') return;
  const flick = f ? -2.0 : 1.4;
  const big = (c.bigTail || (c.stage ?? 0) >= 2 ? 1.18 : 1) * scale;
  const dir = view === 'up' ? 0.55 : 1;

  switch (tailType) {
    case 'fluffy':
      paint(img, N, chain([[tx, ty], [tx + 6 * big * dir, ty - 4 * big + flick], [tx + 10 * big * dir, ty - 11 * big + flick]], 3.8 * big, 5.8 * big), tone(darken(c.belly, 0.12), c.belly, '#ffffff'));
      break;
    case 'stub':
      paint(img, N, ell(tx + 3 * dir, ty + 1, 3.6 * big, 3.0 * big), pal);
      break;
    case 'leaf':
    case 'curlleaf':
    case 'starleaf':
      paint(img, N, chain([[tx, ty + 1], [tx + 6 * big * dir, ty - 3 * big], [tx + 9 * big * dir, ty - 10 * big + flick]], 1.9 * big, 1.4 * big), pal);
      paint(img, N, ell(tx + 11 * big * dir, ty - 12 * big + flick, 5.2 * big, 3.2 * big, -0.55), a);
      if (tailType === 'starleaf') paint(img, N, starShape(tx + 13 * big * dir, ty - 15 * big + flick, 3.8 * big), tone('#d89818', '#ffe458', '#fffce0'));
      break;
    case 'flame':
    case 'flamepuff':
    case 'blazetail':
    case 'solartail': {
      const h = (tailType === 'solartail' ? 14 : 11) * big;
      paint(img, N, chain([[tx, ty + 1], [tx + 6 * big * dir, ty - 2 * big], [tx + 8 * big * dir, ty - 6 * big]], 2.4 * big, 1.7 * big), pal);
      const fx = tx + 8 * big * dir, fy = ty - 6 * big;
      paint(img, N, any(ell(fx + 1, fy - 1, 4.8 * big, 4.8 * big), poly([[fx - 4 * big, fy], [fx + 2 * big + flick, fy - h], [fx + 5.5 * big, fy]])), tone('#d03814', '#ff7820', '#ffe458'));
      paint(img, N, ell(fx + 1, fy - 2, 2.8 * big, 3.2 * big), tone('#ffa028', '#fff078', '#fffce0'), { rim: false });
      break;
    }
    case 'watertail':
    case 'wavetail':
    case 'tidetail':
    case 'fin': {
      paint(img, N, chain([[tx, ty + 1], [tx + 6.5 * big * dir, ty - 2 * big], [tx + 9.5 * big * dir, ty - 9 * big + flick]], 2.3 * big, 1.5 * big), pal);
      const wx = tx + 9.5 * big * dir, wy = ty - 9 * big + flick;
      paint(img, N, any(ell(wx + 3 * big, wy - 2 * big, 4.8 * big, 3.0 * big, -0.5), ell(wx + 3.5 * big, wy + 2.5 * big, 4.4 * big, 2.6 * big, 0.5)), a);
      break;
    }
    case 'feathers': {
      for (const [ang, len] of [[-0.55, 13], [-0.15, 15], [0.25, 12]]) {
        const ex = tx + Math.cos(ang) * len * big * dir;
        const ey = ty + Math.sin(ang) * len * big + flick * 0.6;
        paint(img, N, cap(tx, ty, ex, ey, 2.0 * big, 3.0 * big), a);
      }
      break;
    }
    case 'star': {
      paint(img, N, chain([[tx, ty + 1], [tx + 7 * big * dir, ty - 2 * big], [tx + 10 * big * dir, ty - 9 * big + flick]], 2.2 * big, 1.4 * big), pal);
      paint(img, N, starShape(tx + 11 * big * dir, ty - 10 * big + flick, 4.8 * big), a);
      break;
    }
    case 'glowbulb': {
      paint(img, N, chain([[tx, ty + 1], [tx + 6 * big * dir, ty - 3 * big]], 1.8 * big, 1.2 * big), pal);
      paint(img, N, ell(tx + 8.5 * big * dir, ty - 5 * big + flick * 0.5, 4.8 * big, 4.6 * big), tone('#e0a420', '#ffec68', '#fffce0'));
      dot(img, N, tx + 7.2 * big * dir, ty - 6.5 * big + flick * 0.5, 1.6, '#ffffff');
      break;
    }
  }
}

function drawWings(img, N, c, bx, by, view, f, style = 'feather', span = 1) {
  const w = normPal(c.wingPal ?? c.accent ?? c.pal);
  const side = view === 'left';
  const flap = f ? -4.0 : 2.2;
  const S = span;

  if (style === 'clear') {
    const cPal = tone('#88ccf0', '#d4f4ff', '#ffffff');
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, ell(bx + s * 13 * S, by - 5 * S + flap * 0.6, 9.5 * S, 5.4 * S, s * -0.32), cPal, { alpha: 0.9 });
      paint(img, N, ell(bx + s * 10 * S, by + 2 * S + flap * 0.3, 6.8 * S, 4.0 * S, s * 0.25), cPal, { alpha: 0.88 });
      dot(img, N, bx + s * 14 * S, by - 6 * S + flap * 0.6, 1.5, '#ffffff');
    }
    return;
  }
  if (style === 'bat') {
    const mem = normPal(c.accent ?? w);
    for (const s of side ? [1] : [-1, 1]) {
      const ex = bx + s * 14 * S, ey = by - 12 * S + flap * 0.7;
      const tipX = bx + s * 24 * S, tipY = by - 10 * S + flap;
      paint(img, N, poly([
        [bx + s * 4, by - 3],
        [ex, ey],
        [tipX, tipY],
        [bx + s * 20 * S, by + 2 * S + flap * 0.4],
        [bx + s * 14 * S, by + flap * 0.2],
        [bx + s * 10 * S, by + 6 * S],
        [bx + s * 4, by + 3],
      ]), mem);
      paint(img, N, chain([[bx + s * 4, by - 3], [ex, ey], [tipX, tipY]], 2.2, 1.2), w);
    }
    return;
  }
  // 부드럽고 포근한 다층 깃털 날개 (루기아·파비코리·나몰빼미 스타일!)
  for (const s of side ? [1] : [-1, 1]) {
    paint(img, N, any(
      ell(bx + s * 14 * S, by - 6 * S + flap * 0.7, 11.5 * S, 5.2 * S, s * -0.35),
      ell(bx + s * 16 * S, by - 1 * S + flap * 0.5, 9.5 * S, 4.4 * S, s * -0.1),
      ell(bx + s * 12 * S, by + 4 * S + flap * 0.3, 7.8 * S, 3.8 * S, s * 0.2),
    ), w);
    paint(img, N, ell(bx + s * 13 * S, by - 6 * S + flap * 0.7, 7.5 * S, 3.0 * S, s * -0.35), lighten(w.l, 0.22), { rim: false });
  }
}

function drawSparkles(img, N, c, f) {
  const ex = c.extras ?? [];
  if (!ex.includes('stars') && !c.legendary) return;
  const col = c.accent?.l ?? '#ffe868';
  const pts = [[10, 14], [54, 17], [11, 44]];
  for (let i = 0; i < pts.length; i++) {
    const [sx, sy] = pts[i];
    if ((f + i) % 2 === 0) {
      dot(img, N, sx, sy, 1.3, '#ffffff');
      seg(img, N, sx - 2.2, sy, sx + 2.2, sy, col);
      seg(img, N, sx, sy - 2.2, sx, sy + 2.2, col);
    } else {
      dot(img, N, sx, sy, 0.9, col);
    }
  }
}

function drawFluffyRuff(img, N, c, cx, cy, w, view, f) {
  const ex = c.extras ?? [];
  const a = normPal(c.accent ?? c.pal);
  if (ex.includes('leafmane') || ex.includes('watermane') || ex.includes('flamemane') || ex.includes('mane') || ex.includes('collar')) {
    const mp = ex.includes('watermane')
      ? tone('#58b8e8', '#c4f6ff', '#ffffff')
      : ex.includes('mane') && !ex.includes('leafmane') && !ex.includes('flamemane')
        ? tone(darken(c.belly ?? '#fff8ec', 0.14), c.belly ?? '#fff8ec', '#ffffff')
        : a;
    for (const t of [-0.72, 0, 0.72]) {
      paint(img, N, ell(cx + t * w, cy + (1 - Math.abs(t)) * 2.2, 4.4, 3.2 + (f && t === 0 ? 0.5 : 0)), mp);
    }
  }
}

/** 깔끔하고 은은한 고유 실루엣 시그니처 (과도한 갈색 링·기괴한 뿔 제거!) */
function drawMotifBehind(img, N, c, view, f) {
  const m = c.motif;
  if (!m) return;
  const acc = normPal(c.accent ?? c.pal);
  const pal = normPal(c.pal);
  const bob = f ? -1.4 : 0.8;

  switch (m) {
    case 'halo': {
      // 전설/천사 전용 우아한 별빛 후광 (일반 루미엔 쓰지 않고 전설·세라핌 전용!)
      if (!c.legendary && c.subStyle !== 'seraph') return;
      paint(img, N, sub(ell(32, 28 + bob, 24, 21), ell(32, 28 + bob, 21.5, 18.5)), tone('#d89c28', '#ffe868', '#fffce0'), { rim: false });
      for (const [ax, ay] of [[32, 7], [55, 28], [9, 28]]) paint(img, N, starShape(ax, ay + bob, 3.0), '#fffce0');
      break;
    }
    case 'crescent': {
      // 우아한 초승달 (이클립사 · 달토끼 · 나이트메어킹)
      paint(img, N, sub(ell(34, 26 + bob, 20, 20), ell(26, 23 + bob, 17, 17)), tone(acc.d, acc.l, '#fffce0'), { rim: false });
      break;
    }
    case 'petals': {
      // 포근한 벚꽃/꽃잎 5장 화관
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5 + (f ? 0.06 : 0);
        paint(img, N, ell(32 + Math.cos(a) * 18, 30 + Math.sin(a) * 14 + bob, 6.2, 4.4, a), acc);
      }
      break;
    }
    case 'spikes': {
      // 등 뒤 맑은 수정 결정 3봉
      for (const [dx, dy, h, w] of [[-14, 26, 13, 4.4], [0, 18, 16, 5.0], [14, 26, 13, 4.4]]) {
        paint(img, N, poly([[32 + dx - w, dy + 8], [32 + dx + dx * 0.15, dy - h + bob], [32 + dx + w, dy + 8]]), acc);
      }
      break;
    }
    case 'flames': {
      // 둥글고 몽글몽글한 귀여운 불꽃 구름 아우라 (딱딱한 원뿔 제거!)
      const fl = f ? -1.8 : 1.4;
      for (const [dx, dy, r] of [[-16, 34, 6.0], [16, 34, 6.0], [-12, 23, 4.6], [12, 23, 4.6]]) {
        paint(img, N, any(ell(32 + dx, dy, r, r), poly([[32 + dx - r * 0.7, dy], [32 + dx + fl, dy - r * 1.9], [32 + dx + r * 0.7, dy]])), tone('#d84014', '#ff8024', '#ffe860'));
      }
      break;
    }
    case 'bolts': {
      const fl = f ? 1.8 : -1.2;
      for (const s of [-1, 1]) {
        paint(img, N, poly([
          [32 + s * 11, 32], [32 + s * 22, 18 + fl], [32 + s * 18, 28],
          [32 + s * 25, 25 - fl], [32 + s * 15, 38],
        ]), tone('#d8a014', '#ffec48', '#ffffff'));
      }
      break;
    }
    case 'tails3': {
      // 폭신폭신 구미호 다중 꼬리 (나인테일 스타일!)
      const fl = f ? -1.8 : 1.6;
      for (const [ang, len] of [[-1.1, 21], [-0.65, 24], [-0.2, 23], [0.22, 20]]) {
        const tx = 36 + Math.cos(ang) * len, ty = 43 + Math.sin(ang) * len + fl * 0.4;
        paint(img, N, chain([[36, 43], [(36 + tx) * 0.5, (43 + ty) * 0.5 - 3], [tx, ty]], 3.8, 5.4), pal);
        paint(img, N, ell(tx, ty, 3.8, 3.8), acc, { rim: false });
      }
      break;
    }
    case 'leaves': {
      for (const s of [-1, 1]) {
        paint(img, N, cap(32 + s * 8, 36, 32 + s * 19, 17 + bob, 2.0, 1.4), P.bark.l1);
        paint(img, N, ell(32 + s * 20, 16 + bob, 6.8, 4.8, s * -0.25), acc);
      }
      break;
    }
    case 'anchor': {
      paint(img, N, box(29, 10 + bob, 35, 40), tone('#485870', '#8498b8', '#d0e2f8'));
      paint(img, N, box(23, 15 + bob, 41, 20 + bob), acc);
      break;
    }
    case 'bubbles': {
      const bPal = tone('#58b8e8', '#c4f6ff', '#ffffff');
      for (const [bx, by, br] of [[12, 19 + bob, 4.0], [52, 23 - bob, 4.5]]) {
        paint(img, N, ell(bx, by, br, br), bPal, { alpha: 0.88 });
        dot(img, N, bx - br * 0.35, by - br * 0.35, 1.1, '#ffffff');
      }
      break;
    }
    case 'lanterns': {
      const fl = f ? -2.2 : 1.8;
      for (const s of [-1, 1]) {
        const lx = 32 + s * 21, ly = 28 + (s < 0 ? fl : -fl);
        paint(img, N, any(ell(lx, ly, 4.2, 4.5), poly([[lx - 2.8, ly - 1], [lx, ly - 8], [lx + 2.8, ly - 1]])), acc);
        dot(img, N, lx, ly, 1.8, '#ffffff');
      }
      break;
    }
  }
}

// ═══════════════════════════════════════════════════════════════
//  10대 귀여운 마스코트 + 멋진 전설 포켓몬 아키타입 (0..64 좌표)
// ═══════════════════════════════════════════════════════════════

// ── 1. DRAGON: 아기/중간은 망나뇽·미뇽처럼 귀엽게, 전설/최종은 루기아·레쿠쟈처럼 멋지게! ──
function drawDragon(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff8e8', 0.12), c.belly ?? '#fff8e8', '#ffffff');
  const subS = c.subStyle ?? 'wyvern';
  const st = c.stage ?? 2;
  const isLeg = !!c.legendary || subS === 'cosmic';
  const sc = st === 0 ? 0.84 : st === 1 ? 0.92 : 1.0;
  const bob = f ? -1.6 : 0;
  const side = view === 'left';

  if (subS === 'serpent') {
    // 미뇽 / 신뇽 / 레쿠쟈 스타일의 우아한 S자 하늘·바다 용!
    const sway = f ? 2.2 : -1.5;
    const pts = side
      ? [[16, 20 + bob], [22, 33 + bob], [35, 39 + bob], [46, 29 + bob + sway], [55, 37 + bob]]
      : view === 'up'
        ? [[34, 19 + bob], [44, 30 + bob], [24, 40 + bob + sway], [42, 50 + bob], [24, 55 + bob]]
        : [[28, 19 + bob], [19, 31 + bob], [41, 39 + bob + sway], [23, 49 + bob], [46, 52 + bob], [54, 41 + bob - sway]];
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i];
      paint(img, N, ell(px + (i % 2 ? 6 : -6), py - 4, 4.6, 2.8, i % 2 ? -0.4 : 0.4), acc);
    }
    paint(img, N, chain(pts, 7.2 * sc, 2.8 * sc), pal);
    if (view !== 'up') paint(img, N, chain(pts.slice(0, -1).map(([x, y]) => [x, y + 2.4]), 3.8 * sc, 1.6 * sc), belPal, { rim: false });
    const [tx, ty] = pts[pts.length - 1];
    paint(img, N, starShape(tx, ty - 2, 5.2 * sc), acc);
    const [hx, hy] = pts[0];
    paint(img, N, ell(hx, hy, 9.6 * sc, 8.2 * sc), pal);
    if (view !== 'up') {
      paint(img, N, ell(hx - (side ? 5 : 0), hy + 3.0, 5.8 * sc, 4.2 * sc), belPal, { rim: false });
      for (const s of side ? [-1] : [-1, 1]) {
        paint(img, N, chain([[hx + s * 7, hy + 2], [hx + s * 13, hy + 5 + sway * 0.3]], 1.4, 0.8), acc.l);
      }
    }
    drawHeadgear(img, N, c, hx, hy, 8.2 * sc, view, f);
    drawFace(img, N, c, hx - (side ? 1 : 0), hy - 0.5, view, f, { eyeSpread: 4.4 * sc, eyeStyle: isLeg || st >= 2 ? 'noble' : 'cute', mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'wyvern' / 'cosmic':
  // - 일반/1~2단계: 망나뇽·미끄래곤처럼 둥글둥글 귀엽고 듬직한 용!
  // - 전설(솔라리온·이클립사·오로리온·바하무트): 루기아·레시라무처럼 날개 쫙 편 웅장하고 우아한 전설 포켓몬!
  const bx = side ? 34 : 32, by = (isLeg ? 39 : 41) + bob;
  const hx = side ? 22 : (isLeg ? 32 : 30), hy = (isLeg ? 19 : 22) + bob;
  const wingStyle = isLeg ? 'feather' : 'bat';
  if (view !== 'up') drawWings(img, N, c, bx, by - 5, view, f, wingStyle, sc * (isLeg ? 1.18 : 0.98));

  // 통통하고 늠름한 꼬리
  const tx = side ? bx + 9 : bx + 8, ty = by + 7;
  paint(img, N, chain([[tx, ty], [tx + 12 * sc, ty + 2], [tx + 18 * sc, ty - 7 + (f ? -2 : 2)]], 5.2 * sc, 2.2 * sc), pal);
  paint(img, N, starShape(tx + 19 * sc, ty - 8 + (f ? -2 : 2), 4.6 * sc), acc);

  // 통통하고 든든한 발 (기괴한 마른 다리 X, 망나뇽·리자몽처럼 안정적!)
  if (side) {
    paint(img, N, ell(bx + 2, 54, 6.5 * sc, 5.2 * sc), pal);
    paint(img, N, ell(bx - 5, 56, 6.2 * sc, 3.6 * sc), pal);
  } else {
    for (const s of [-1, 1]) {
      paint(img, N, ell(bx + s * 9.5 * sc, 53.5, 5.6 * sc, 5.2 * sc), pal);
      paint(img, N, ell(bx + s * 10.5 * sc, 56.8, 5.2 * sc, 2.8 * sc), pal);
      for (const cd of [-1.8, 1.8]) dot(img, N, bx + s * 10.5 * sc + cd, 58.2, 1.0, '#fff8e8');
    }
  }

  // 부드럽게 이어진 몸통 + 둥근 배
  paint(img, N, any(
    ell(bx, by + 2, (isLeg ? 11.2 : 12.2) * sc, (isLeg ? 13.0 : 12.2) * sc),
    cap(hx + (side ? 3 : 0), hy + 6, bx, by - 2, (isLeg ? 5.6 : 7.0) * sc, (isLeg ? 8.6 : 9.8) * sc),
  ), pal);
  if (view !== 'up') {
    const bellX = side ? bx - 5 * sc : bx;
    paint(img, N, ell(bellX, by + 3, (isLeg ? 7.6 : 8.6) * sc, 9.6 * sc), belPal, { rim: false });
    for (const sy of [-2, 2, 6]) seg(img, N, bellX - 5 * sc, by + sy, bellX + 5 * sc, by + sy, mix(belPal.d, belPal.b, 0.4));
  } else {
    for (const sy of [-5, 1, 7]) paint(img, N, ell(bx, by + sy, 2.6, 2.2), acc);
    drawWings(img, N, c, bx, by - 5, view, f, wingStyle, sc * (isLeg ? 1.18 : 0.98));
  }

  // 귀여운 앞발 / 전설의 우아한 팔
  for (const s of side ? [-1] : [-1, 1]) {
    paint(img, N, ell(bx + s * (side ? 9 : 11.5 * sc), by - 2 + (f ? -1.5 : 1), 4.2 * sc, 3.0 * sc, s * 0.35), pal);
  }
  drawFluffyRuff(img, N, c, bx, by - 9, 8 * sc, view, f);

  // 크고 사랑스럽고/늠름한 드래곤 머리 (하나의 부드러운 덩어리!)
  const headX = view === 'up' ? hx + 2 : hx;
  const hr = (isLeg ? 9.4 : 10.6) * sc;
  paint(img, N, ell(headX, hy, hr, hr * 0.88), pal);
  if (side) paint(img, N, ell(headX - hr * 0.72, hy + 2.0, 5.2 * sc, 3.6 * sc), pal);
  else if (view === 'down') paint(img, N, ell(headX, hy + 3.2, hr * 0.62, hr * 0.42), belPal, { rim: false });

  drawHeadgear(img, N, c, headX, hy, hr * 0.88, view, f);
  drawFace(img, N, c, headX - (side ? 1.5 : 0), hy - 0.5, view, f, {
    eyeSpread: 4.5 * sc,
    eyeStyle: isLeg || st >= 2 ? 'noble' : 'cute',
    mouth: 'smile',
  });
  drawSparkles(img, N, c, f);
}

// ── 2. QUADRUPED: 이브이·식스테일·꼬링크·사철록·깜지곰 스타일의 몽실몽실 4족! ──
function drawQuadruped(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff8ec', 0.12), c.belly ?? '#fff8ec', '#ffffff');
  const subS = c.subStyle ?? 'canine';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.88 : st === 1 ? 0.95 : 1.02;
  const bob = f ? -1.2 : 0;
  const stride = f ? 2.4 : -2.0;
  const side = view === 'left';
  const isDeer = subS === 'deer';
  const isBear = subS === 'bear';
  const hasWings = (c.extras ?? []).includes('wings') || (c.extras ?? []).includes('clearwings');
  const wingStyle = (c.extras ?? []).includes('clearwings') ? 'clear' : 'feather';

  if (view === 'up') {
    // 자연스러운 3/4 사선 뒷모습 (통통하고 귀엽게!)
    if (hasWings) drawWings(img, N, c, 32, 32 + bob, 'up', f, wingStyle, sc * 0.92);
    const hx = 35, hy = (isDeer ? 20 : 23) + bob;
    const bx = 30, by = 41 + bob;
    // 몽실한 4족 몸통 + 짧은 귀여운 다리
    paint(img, N, any(ell(bx, by, (isBear ? 13 : 11) * sc, 9.5 * sc), ell(hx - 2, hy + 10, 8.5 * sc, 7.5 * sc)), pal);
    for (const [lx, ly] of [[bx - 9, 53], [bx + 3, 54], [bx + 10, 52]]) {
      paint(img, N, ell(lx, ly, (isBear ? 4.8 : 4.0) * sc, 5.2 * sc), pal);
    }
    paint(img, N, ell(hx, hy, (isBear ? 11 : 10.2) * sc, 9.2 * sc), pal);
    drawHeadgear(img, N, c, hx, hy, 9.2 * sc, 'up', f);
    drawTail(img, N, c, bx - 9, by + 2, 'up', f, sc);
    drawSparkles(img, N, c, f);
    return;
  }

  if (side) {
    // 옆모습: 이브이/꼬링크처럼 통통한 몸통 + 짧은 4발 + 큰 머리!
    const bx = 35, by = 42 + bob;
    const hx = 21, hy = (isDeer ? 22 : 26) + bob;
    const dPal = tone(darken(pal.d, 0.14), pal.d, pal.b);
    paint(img, N, ell(bx - 8 - stride * 0.6, 54, 4.0 * sc, 5.4 * sc), dPal);
    paint(img, N, ell(bx + 9 + stride * 0.6, 54, 4.2 * sc, 5.4 * sc), dPal);
    drawTail(img, N, c, bx + 11, by - 2, 'left', f, sc);
    // 통통하고 귀여운 수평 몸통 + 목
    paint(img, N, any(
      ell(bx, by, (isBear ? 13.5 : 12.2) * sc, (isBear ? 10.5 : 8.6) * sc),
      cap(bx - 8, by - 2, hx + 2, hy + 5, 6.8 * sc, 6.2 * sc),
    ), pal);
    paint(img, N, ell(bx, by + 4.5, 9.2 * sc, 4.2 * sc), belPal, { rim: false });
    if (hasWings) drawWings(img, N, c, bx - 1, by - 5, 'left', f, wingStyle, sc * 0.95);
    paint(img, N, ell(bx - 9 + stride * 0.6, 54.5, 4.3 * sc, 5.4 * sc), pal);
    paint(img, N, ell(bx + 8 - stride * 0.6, 54.5, 4.5 * sc, 5.4 * sc), pal);
    // 크고 둥근 귀여운 머리
    const hr = (isBear ? 11.2 : isDeer ? 9.5 : 10.5) * sc;
    paint(img, N, ell(hx, hy, hr, hr * 0.9), pal);
    paint(img, N, ell(hx - hr * 0.72, hy + 2.4, 4.4, 3.0), isBear ? belPal : pal, { rim: false });
    drawFluffyRuff(img, N, c, hx + 5, hy + 9, 6, 'left', f);
    drawHeadgear(img, N, c, hx + 1, hy, hr * 0.88, 'left', f);
    drawFace(img, N, c, hx, hy - 0.5, 'left', f, { sideEyeShift: 4.0, sideMouthShift: 8.0 });
    drawSparkles(img, N, c, f);
    return;
  }

  // 정면 3/4: 이브이·식스테일·사철록·곰돌이처럼 크고 귀여운 머리 + 폭신한 가슴털 + 짧고 통통한 4발!
  const hx = 28, hy = (isDeer ? 21 : 24) + bob;
  const cx = 30, cy = 42 + bob;
  const hipX = 41, hipY = 44 + bob;
  if (hasWings) drawWings(img, N, c, 34, 32 + bob, 'down', f, wingStyle, sc * 0.95);
  drawTail(img, N, c, hipX + 4, hipY - 4, 'down', f, sc);
  // 뒤쪽 발 (짧고 둥글게)
  const dPal = tone(darken(pal.d, 0.14), pal.d, pal.b);
  paint(img, N, ell(hipX + 4, 54.5, (isBear ? 5.2 : 4.2) * sc, 5.0 * sc), dPal);
  // 통통한 3/4 몸통
  paint(img, N, any(
    ell(cx, cy, (isBear ? 11.8 : 10.0) * sc, (isBear ? 10.5 : 8.8) * sc),
    ell(hipX, hipY, (isBear ? 10.5 : 9.0) * sc, (isBear ? 9.5 : 8.2) * sc),
  ), pal);
  // 폭신한 가슴 털
  paint(img, N, ell(cx - 1, cy + 1, (isBear ? 8.2 : 6.8) * sc, 7.2 * sc), belPal, { rim: false });
  // 앞발 2개 (짧고 도톰한 귀여운 앞발!)
  const pw = (isBear ? 4.8 : isDeer ? 3.5 : 4.2) * sc;
  paint(img, N, ell(cx - 8, 54 + (f ? -1 : 0), pw, 5.4 * sc), pal);
  paint(img, N, ell(cx + 6, 54.5 + (f ? 0 : -1), pw, 5.4 * sc), pal);
  if (isDeer) {
    paint(img, N, ell(cx - 8, 57.5, pw * 0.9, 2.0), tone('#2c2034', '#4a3858', '#6e5880'));
    paint(img, N, ell(cx + 6, 58.0, pw * 0.9, 2.0), tone('#2c2034', '#4a3858', '#6e5880'));
  }
  drawFluffyRuff(img, N, c, cx - 1, cy - 6, 8.2 * sc, 'down', f);
  // 크고 둥글고 사랑스러운 머리!
  const hr = (isBear ? 11.4 : isDeer ? 9.8 : 11.0) * sc;
  paint(img, N, ell(hx, hy, hr, hr * 0.9), pal);
  if (c.faceMask || isBear) paint(img, N, ell(hx - 0.5, hy + 3.2, hr * 0.62, hr * 0.45), belPal, { rim: false });
  dot(img, N, hx - 0.5, hy + 2.4, 1.3, '#3a2232'); // 귀여운 작은 코
  drawHeadgear(img, N, c, hx, hy, hr * 0.88, 'down', f);
  drawFace(img, N, c, hx - 0.5, hy - 0.6, 'down', f, { eyeSpread: 4.6 * sc, mouthY: 4.4 });
  if ((c.extras ?? []).includes('spots')) {
    dot(img, N, hipX - 1, hipY - 3, 2.0, acc.l);
    dot(img, N, hipX + 4, hipY + 1, 1.6, acc.l);
  }
  drawSparkles(img, N, c, f);
}

// ── 3. AVIAN: 나몰빼미·팽도리·파비코·아차모·음뱃 스타일의 둥글고 귀여운 새/올빼미/펭귄/박쥐! ──
function drawAvian(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#ffffff', 0.12), c.belly ?? '#ffffff', '#ffffff');
  const subS = c.subStyle ?? 'raptor';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.88 : st === 1 ? 0.95 : 1.04;
  const bob = f ? -1.8 : 0;
  const side = view === 'left';

  if (subS === 'penguin') {
    // 팽도리 스타일의 최고로 귀여운 펭귄!
    const bx = 32, by = 40 + bob, hx = side ? 29 : 32, hy = 23 + bob;
    const footPal = tone('#d88018', '#ffc23c', '#fff4a8');
    if (side) paint(img, N, ell(bx - 3, 56.5, 6.2, 2.6), footPal);
    else { paint(img, N, ell(bx - 6.5, 56.5, 5.2, 2.5), footPal); paint(img, N, ell(bx + 6.5, 56.5, 5.2, 2.5), footPal); }
    paint(img, N, ell(bx, by, 13.0 * sc, 15.0 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 4 : bx, by + 2, 9.0 * sc, 11.8 * sc), belPal, { rim: false });
    const flap = f ? -0.22 : 0.16;
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, ell(bx + s * (side ? 3 : 13.5 * sc), by + 1, 4.0 * sc, 9.2 * sc, s * (0.45 + flap)), pal);
    }
    paint(img, N, ell(hx, hy, 10.6 * sc, 9.6 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? hx - 3 : hx, hy + 2.0, 7.6 * sc, 6.4 * sc), belPal, { rim: false });
    if (st >= 1) for (const s of [-1, 1]) paint(img, N, ell(hx + s * 7.5, hy - 6.5, 4.2, 2.4, s * -0.4), acc);
    drawFluffyRuff(img, N, c, hx, hy + 8.5, 7.5, view, f);
    drawFace(img, N, c, hx, hy, view, f, { mouth: 'beak', eyeSpread: 4.4 * sc, eyeStyle: 'cute', mouthY: 3.0 });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'bat') {
    // 음뱃/또르박쥐 스타일의 큰 귀 귀여운 박쥐!
    const bx = 32, by = 37 + bob;
    drawWings(img, N, c, bx, by - 2, view, f, 'bat', sc * 1.08);
    paint(img, N, ell(bx, by + 3, 9.5 * sc, 10.2 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 2 : bx, by + 4, 6.2 * sc, 7.0 * sc), belPal, { rim: false });
    for (const s of side ? [0] : [-4.5, 4.5]) paint(img, N, ell(bx + s, by + 13.5, 2.6, 2.2), pal.d);
    const hx = side ? 28 : 32, hy = 25 + bob;
    paint(img, N, ell(hx, hy, 9.2 * sc, 8.4 * sc), pal);
    for (const s of side ? [-1] : [-1, 1]) {
      const ex = hx + s * 5.8;
      paint(img, N, poly([[ex - 4.0, hy - 3], [ex + s * 5.5, hy - 16 * sc], [ex + 4.0, hy - 2]]), pal);
      if (view !== 'up') paint(img, N, poly([[ex - 2.0, hy - 3], [ex + s * 3.8, hy - 12 * sc], [ex + 2.0, hy - 2.5]]), acc, { rim: false });
    }
    drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.2, eyeStyle: st >= 2 ? 'noble' : 'cute', mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'raptor' / 'owl': 나몰빼미·파비코·아차모 스타일의 둥글고 폭신한 새! (긴 막대다리 절대 NO!)
  const isOwl = subS === 'owl';
  const bx = 32, by = 39 + bob;
  const hx = side ? 27 : 32, hy = 24 + bob;
  if (view !== 'up') drawTail(img, N, c, side ? bx + 10 : bx + 7, by + 9, view, f, sc);
  drawWings(img, N, c, bx, by - 3, view, f, 'feather', sc * (isOwl ? 0.95 : 1.08));

  // 귀엽고 짧은 황금 새발 (배 바로 아래에 포근하게!)
  const footPal = tone('#d88018', '#ffc23c', '#fff4a8');
  if (side) {
    paint(img, N, ell(bx - 2, 55.5, 5.2, 2.6), footPal);
  } else {
    for (const s of [-1, 1]) paint(img, N, ell(bx + s * 6.2, 55.5 + (f && s < 0 ? -1 : 0), 4.6, 2.5), footPal);
  }
  // 둥글고 통통한 나몰빼미/파비코 새 몸통
  paint(img, N, ell(bx, by, (isOwl ? 13.0 : 11.6) * sc, 13.5 * sc), pal);
  if (view !== 'up') {
    paint(img, N, ell(side ? bx - 4 : bx, by + 2, (isOwl ? 9.5 : 8.4) * sc, 10.2 * sc), belPal, { rim: false });
  } else {
    drawTail(img, N, c, bx, by + 10, 'up', f, sc);
  }
  // 크고 둥근 새/올빼미 머리
  const hr = (isOwl ? 11.2 : 9.8) * sc;
  paint(img, N, ell(hx, hy, hr, hr * 0.9), pal);
  if (isOwl && view !== 'up') {
    paint(img, N, ell(hx - (side ? 3 : 4.2), hy + 0.5, 4.8 * sc, 4.6 * sc), belPal, { rim: false });
    if (!side) paint(img, N, ell(hx + 4.2, hy + 0.5, 4.8 * sc, 4.6 * sc), belPal, { rim: false });
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, poly([[hx + s * 4.5, hy - 5], [hx + s * 11, hy - 14], [hx + s * 8.5, hy - 2]]), acc);
    }
  } else {
    drawHeadgear(img, N, c, hx, hy, hr * 0.88, view, f, { ears: c.ears === 'none' ? 'feather' : c.ears });
  }
  drawFace(img, N, c, hx, hy, view, f, { mouth: 'beak', eyeSpread: isOwl ? 4.4 * sc : 4.2 * sc, eyeStyle: st >= 2 && !isOwl ? 'noble' : 'cute', mouthY: 3.2 });
  drawSparkles(img, N, c, f);
}

// ── 4. AQUATIC: 대굴레오·쏘드라·타만타·랜턴 스타일의 통통하고 사랑스러운 바다 루미! ──
function drawAquatic(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#f0fcff', 0.12), c.belly ?? '#f0fcff', '#ffffff');
  const subS = c.subStyle ?? 'dolphin';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.86 : st === 1 ? 0.95 : 1.04;
  const bob = f ? -2.0 : 0.8;
  const side = view === 'left';

  paint(img, N, ell(32, 57, 15 * sc, 2.8), tone('#3898c8', '#88e8ff', '#e8feff'), { rim: false, alpha: 0.6 });

  if (subS === 'seahorse') {
    // 쏘드라 스타일의 귀엽고 통통한 해마!
    const sway = f ? 1.5 : -1.2;
    paint(img, N, ell(43, 33 + bob + sway * 0.4, 7.2 * sc, 5.2 * sc, -0.2), acc);
    const pts = [[28, 22 + bob], [33, 33 + bob], [35, 43 + bob], [29, 51 + bob], [21, 49 + bob], [22, 44 + bob]];
    paint(img, N, chain(pts, 7.2 * sc, 2.8 * sc), pal);
    if (view !== 'up') paint(img, N, ell(28, 36 + bob, 5.0 * sc, 8.2 * sc), belPal, { rim: false });
    const hx = 28, hy = 21 + bob;
    paint(img, N, ell(hx, hy, 9.5 * sc, 8.5 * sc), pal);
    if (view !== 'up') paint(img, N, cap(hx - 6, hy + 2.5, hx - 13.5 * sc, hy + 3.5, 2.8 * sc, 2.0 * sc), pal);
    drawHeadgear(img, N, c, hx + 1, hy, 8.2 * sc, view, f, { ears: 'crest' });
    drawFace(img, N, c, hx, hy - 0.5, view, f, { sideEyeShift: 3.0, eyeSpread: 4.0, eyeStyle: 'cute', mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'manta') {
    // 타만타 스타일의 웃고 있는 귀여운 가오리!
    const by = 33 + bob, flap = f ? -4.2 : 3.2;
    paint(img, N, chain([[32, by + 8], [38, by + 18], [46 + flap * 0.4, by + 23]], 2.4, 1.0), pal);
    paint(img, N, starShape(47 + flap * 0.4, by + 23, 3.2), acc);
    if (side) {
      paint(img, N, ell(32, by, 18 * sc, 9.5 * sc), pal);
      paint(img, N, ell(32, by + 3, 14 * sc, 5.5 * sc), belPal, { rim: false });
    } else {
      paint(img, N, poly([
        [32, by - 12 * sc], [32 - 25 * sc, by - 2 + flap], [32 - 14 * sc, by + 10],
        [32, by + 13 * sc], [32 + 14 * sc, by + 10], [32 + 25 * sc, by - 2 + flap],
      ]), pal);
      if (view !== 'up') {
        paint(img, N, ell(32, by + 2, 11.5 * sc, 8.2 * sc), belPal, { rim: false });
        for (const s of [-1, 1]) paint(img, N, ell(32 + s * 14 * sc, by - 1 + flap * 0.5, 4.2, 2.4, s * 0.3), acc, { rim: false });
      }
      for (const s of [-1, 1]) paint(img, N, ell(32 + s * 6, by - 12, 2.8, 4.6, s * 0.3), acc);
    }
    drawFace(img, N, c, side ? 22 : 32, by - 2, view, f, { eyeSpread: 5.5, eyeStyle: 'cute', mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'fish') {
    // 초라기/랜턴 스타일의 귀여운 발광 아귀!
    const bx = 32, by = 37 + bob;
    paint(img, N, chain([[bx - 2, by - 10], [bx - 8, by - 21], [bx - 16, by - 14 + (f ? -2 : 1)]], 1.7, 1.1), pal);
    paint(img, N, ell(bx - 16, by - 12 + (f ? -2 : 1), 4.4, 4.4), tone('#28a8c8', '#78f6ff', '#ffffff'));
    paint(img, N, poly([[bx + 10, by], [bx + 22, by - 9 + (f ? -2 : 2)], [bx + 18, by], [bx + 22, by + 9], [bx + 10, by + 4]]), acc);
    paint(img, N, ell(bx, by, 14.0 * sc, 12.2 * sc), pal);
    if (view !== 'up') paint(img, N, ell(bx - 2, by + 4, 9.8 * sc, 6.5 * sc), belPal, { rim: false });
    drawFace(img, N, c, side ? bx - 4 : bx - 1, by - 1, view, f, { eyeSpread: 5.2, eyeStyle: 'cute', mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'dolphin': 대굴레오·돌고래·일각고래 — 통통하고 귀여운 바다 친구!
  const by = 38 + bob, tailFlick = f ? -2.8 : 2.0;
  const pts = side
    ? [[16, by - 4], [28, by - 6], [42, by - 2], [52, by + 5 + tailFlick * 0.4]]
    : [[25, by - 8], [33, by - 1], [43, by + 6], [51, by - 2 + tailFlick]];
  paint(img, N, poly([[31, by - 8], [39, by - 19 * sc], [41, by - 4]]), acc);
  const [tx, ty] = pts[pts.length - 1];
  paint(img, N, any(ell(tx + 4, ty - 4 + tailFlick, 5.2, 2.8, -0.5), ell(tx + 4, ty + 4, 5.2, 2.8, 0.5)), acc);
  paint(img, N, chain(pts, 9.6 * sc, 3.8 * sc), pal);
  if (view !== 'up') paint(img, N, ell(side ? 26 : 30, by + 2, 9.5 * sc, 5.5 * sc, side ? -0.1 : 0.35), belPal, { rim: false });
  for (const s of side ? [-1] : [-1, 1]) paint(img, N, ell(29 + s * 9, by + 5 + (f ? -1 : 1), 6.0, 3.2, s * 0.45), acc);
  const hx = side ? 18 : 25, hy = by - 8;
  paint(img, N, ell(hx, hy, 9.6 * sc, 8.6 * sc), pal);
  if (c.ears === 'horn') paint(img, N, poly([[hx - 2, hy - 6], [hx - 13 * sc, hy - 18 * sc], [hx + 3, hy - 7]]), acc);
  else drawHeadgear(img, N, c, hx + 1, hy, 8.2 * sc, view, f);
  drawFace(img, N, c, hx - 1, hy, view, f, { eyeSpread: 4.2, sideEyeShift: 3.0, eyeStyle: 'cute', mouth: 'smile' });
  drawSparkles(img, N, c, f);
}

// ── 5. CEPHALOPOD: 탱글탱글 귀여운 문어 & 해파리! ───────────────
function drawCephalopod(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const subS = c.subStyle ?? 'octo';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.86 : st === 1 ? 0.94 : 1.04;
  const bob = f ? -1.8 : 0.6;
  const wave = f ? 2.2 : -2.0;

  if (subS === 'jelly') {
    for (const dx of [-10, -4, 2, 8]) {
      paint(img, N, chain([[32 + dx * 0.7, 35 + bob], [32 + dx + wave * 0.5, 45 + bob], [32 + dx - wave * 0.7, 56]], 2.2 * sc, 1.2), dx % 2 === 0 ? acc : pal);
    }
    paint(img, N, ell(32, 26 + bob, 16.5 * sc, 13.2 * sc), pal);
    for (const dx of [-11, -4, 4, 11]) paint(img, N, ell(32 + dx * sc, 36 + bob, 4.4 * sc, 3.2 * sc), acc);
    drawFace(img, N, c, 32, 28 + bob, view, f, { eyeSpread: 5.0, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 귀여운 대포무노/문어 (통통하고 동글동글한 촉수 6개!)
  const hy = 27 + bob;
  for (let i = 0; i < 6; i++) {
    const dx = (-17 + i * 6.8) * sc;
    const curl = (i < 3 ? -1 : 1) * 4.5;
    const w = i % 2 === 0 ? wave : -wave;
    paint(img, N, chain([[32 + dx * 0.45, 38 + bob], [32 + dx * 0.95, 49 + bob + w * 0.3], [32 + dx + curl, 55]], 3.6 * sc, 2.2 * sc), pal);
    dot(img, N, 32 + dx * 0.95, 51, 1.3, acc.l);
  }
  paint(img, N, ell(32, hy, 14.2 * sc, 13.5 * sc), pal);
  for (const [dx, dy, r] of [[-6, -6, 2.5], [5, -7, 2.8]]) {
    paint(img, N, ell(32 + dx * sc, hy + dy * sc, r, r * 0.8), acc, { rim: false });
  }
  if (st >= 2) paint(img, N, starShape(32, hy - 13 * sc, 4.4), acc);
  drawFace(img, N, c, 32, hy + 3.5, view, f, { eyeSpread: 5.2 * sc, eyeStyle: 'cute', mouth: 'cute' });
  drawSparkles(img, N, c, f);
}

// ── 6. GOLEM: 모부기·크랩·골루그·기어르 스타일의 든든하고 귀여운 갑주/거북/게/시계! ──
function drawGolem(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#eef0ff', 0.12), c.belly ?? '#eef0ff', '#ffffff');
  const subS = c.subStyle ?? 'titan';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.86 : st === 1 ? 0.94 : 1.04;
  const bob = f ? -1.4 : 0;
  const side = view === 'left';

  if (subS === 'crab') {
    const isScorp = (c.id ?? '').startsWith('sol_m2');
    const by = 41 + bob;
    if (isScorp) {
      paint(img, N, chain([[35, by - 4], [48, by - 12], [46, 17 + bob], [35, 15 + bob + (f ? -2 : 1)]], 4.2 * sc, 2.4 * sc), pal);
      paint(img, N, ell(31, 17 + bob + (f ? -2 : 1), 3.6, 2.6), acc);
    }
    for (const s of [-1, 1]) {
      for (const [ox, oy] of [[10, 4], [12, 9]]) {
        paint(img, N, cap(32 + s * ox * 0.7, by + oy * 0.5, 32 + s * (ox + 8) * sc, 56 + (f ? -1 : 0), 2.2, 1.8), pal.d);
      }
    }
    paint(img, N, ell(32, by, 15.5 * sc, 11.2 * sc), pal);
    paint(img, N, ell(32, by - 6, 13.5 * sc, 7.5 * sc), acc);
    if (view !== 'up') paint(img, N, ell(32, by + 3, 10.5 * sc, 5.8 * sc), belPal, { rim: false });
    const clLift = f ? -2.5 : 1;
    for (const s of side ? [-1] : [-1, 1]) {
      const cx = 32 + s * 17 * sc, cy = 28 + bob + clLift;
      paint(img, N, cap(32 + s * 11 * sc, by - 1, cx, cy + 4, 3.2 * sc, 3.5 * sc), pal);
      paint(img, N, ell(cx, cy, 6.8 * sc, 6.2 * sc), acc);
      paint(img, N, ell(cx - s * 2, cy - 4.5, 3.0, 2.6), pal.d, { flat: true });
    }
    drawFace(img, N, c, 32, by + 1, view, f, { eyeSpread: 5.0 * sc, eyeStyle: 'cute', mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'turtle') {
    const by = 41 + bob;
    const isScarab = (c.id ?? '').startsWith('sol_f2');
    if (isScarab) paint(img, N, ell(32, 17 + bob, 7.2 * sc, 7.2 * sc), tone('#d85814', '#ffe052', '#fffce0'));
    else if ((c.extras ?? []).includes('moss')) {
      for (const [dx, dy, r] of [[-7, -14, 5], [0, -17, 6], [8, -13, 5]]) paint(img, N, ell(32 + dx * sc, by + dy * sc, r * sc, r * 0.72 * sc), acc);
    }
    for (const s of [-1, 1]) paint(img, N, ell(32 + s * 11 * sc, 54 + (f && s < 0 ? -1.5 : 0), 4.8 * sc, 5.0 * sc), pal);
    paint(img, N, ell(32 + (side ? 4 : 0), by - 3, 17.5 * sc, 13.5 * sc), acc);
    paint(img, N, ell(32 + (side ? 4 : 0), by + 6, 17.0 * sc, 4.4 * sc), belPal, { rim: false });
    const hx = side ? 15 : 22, hy = by + 1;
    if (view !== 'up') {
      paint(img, N, ell(hx, hy, 9.2 * sc, 8.2 * sc), pal);
      drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.0, eyeStyle: 'cute', mouth: 'smile' });
    }
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'clock') {
    // 귀엽고 친근한 황금 시계 요정/골렘!
    const cx = 32, cy = 35 + bob, rot = f ? 0.2 : 0;
    paint(img, N, sub(ell(cx, cy - 1, 21.5 * sc, 21.5 * sc), ell(cx, cy - 1, 16.5 * sc, 16.5 * sc)), acc);
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      paint(img, N, ell(cx + Math.cos(a) * 22.5 * sc, cy - 1 + Math.sin(a) * 22.5 * sc, 3.2 * sc, 3.2 * sc), acc);
    }
    paint(img, N, ell(cx, cy, 14.5 * sc, 14.5 * sc), pal);
    if (view !== 'up') {
      paint(img, N, ell(cx, cy + 1, 11.2 * sc, 11.2 * sc), belPal, { rim: false });
      seg(img, N, cx, cy + 6, cx, cy + 2.5, acc.d);
      seg(img, N, cx, cy + 6, cx + 4.5, cy + 6.5, acc.d);
    }
    for (const s of [-1, 1]) {
      paint(img, N, ell(cx + s * 16.5 * sc, cy + 3 + (f ? -1.5 : 1), 4.4 * sc, 5.2 * sc), pal);
      paint(img, N, ell(cx + s * 7.5 * sc, 55.5, 4.8 * sc, 3.6 * sc), pal);
    }
    drawFace(img, N, c, cx, cy - 2.5, view, f, { eyeStyle: 'cute', eyeSpread: 4.8, mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'titan': 골루그·레지아이스·메타그로스처럼 둥글고 듬직하면서도 매력적인 크리스탈/바위 거인! (딱딱한 사각형 ZERO!)
  const bx = 32, by = 37 + bob;
  if ((c.extras ?? []).includes('wings')) drawWings(img, N, c, bx, by - 4, view, f, 'feather', sc * 1.0);
  // 둥글고 듬직한 다리
  for (const s of [-1, 1]) {
    paint(img, N, ell(bx + s * (side ? 5 : 9.2 * sc), 53.5 + (f && s < 0 ? -1.5 : 0), 6.0 * sc, 6.2 * sc), pal);
  }
  // 듬직한 둥근 갑옷 몸통
  paint(img, N, ell(bx, by, 14.5 * sc, 14.5 * sc), pal);
  // 어깨 크리스탈 숄더 + 통통한 거대 주먹
  for (const s of side ? [-1] : [-1, 1]) {
    paint(img, N, ell(bx + s * 14 * sc, by - 8 * sc, 6.6 * sc, 5.8 * sc), acc);
    paint(img, N, ell(bx + s * 19 * sc, by + 3 + (s < 0 ? (f ? -2 : 1) : (f ? 1 : -2)), 6.0 * sc, 6.6 * sc), pal);
  }
  // 가슴 빛나는 보석 코어
  if (view !== 'up') {
    paint(img, N, poly([[bx, by - 2], [bx + 5.2 * sc, by + 3.5], [bx, by + 9], [bx - 5.2 * sc, by + 3.5]]), tone(acc.d, acc.l, '#ffffff'));
  }
  // 크고 친근한 투구 머리
  const hx = bx, hy = by - 13 * sc;
  paint(img, N, ell(hx, hy, 10.2 * sc, 8.8 * sc), pal);
  drawHeadgear(img, N, c, hx, hy, 8.6 * sc, view, f);
  drawFace(img, N, c, hx, hy, view, f, { eyeStyle: c.legendary ? 'noble' : 'gem', eyeSpread: 4.4 * sc, mouth: 'none' });
  drawSparkles(img, N, c, f);
}

// ── 7. BIPED: 메로엣타·디안시·리오르·염버니 스타일의 귀엽고 사랑스러운 이족/요정여신! ──
function drawBiped(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff8f4', 0.12), c.belly ?? '#fff8f4', '#ffffff');
  const subS = c.subStyle ?? 'warrior';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.88 : st === 1 ? 0.94 : 1.02;
  const bob = f ? -1.5 : 0;
  const side = view === 'left';

  if (subS === 'siren') {
    // 디안시 / 메로엣타 / 드레디어 스타일: 큰 사랑스러운 머리 + 몽실한 드레스 + 귀여운 소매 + 초롱초롱 보석눈! (기괴한 막대팔 ZERO!)
    const bx = 32, by = 41 + bob, hx = 32, hy = 22 + bob;
    const sway = f ? 1.8 : -1.4;
    if ((c.extras ?? []).includes('wings') || (c.extras ?? []).includes('clearwings')) {
      drawWings(img, N, c, bx, by - 6, view, f, (c.extras ?? []).includes('clearwings') ? 'clear' : 'feather', sc * 1.04);
    }
    // 풍성하고 우아한 꽃잎/파도 드레스 스커트
    paint(img, N, any(
      ell(bx, by + 6, 14.5 * sc, 11.5 * sc),
      ell(bx, by - 2, 9.5 * sc, 8.5 * sc),
    ), pal);
    if (view !== 'up') {
      paint(img, N, ell(bx, by + 5, 9.5 * sc, 9.8 * sc), belPal, { rim: false });
      // 허리 리본/꽃잎 장식
      for (const s of [-1, 1]) paint(img, N, ell(bx + s * 6.5, by + 2, 5.2, 3.6, s * 0.3), acc);
      paint(img, N, ell(bx, by + 2, 3.4, 3.4), tone('#d89818', '#ffe458', '#fffce0'));
    }
    // 몽실몽실한 소매/팔 (절대 가느다란 막대팔 아님!)
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, ell(bx + s * 11 * sc, by - 2 + (f ? -1.5 : 1) + sway * 0.2, 4.8 * sc, 3.6 * sc, s * 0.4), pal);
    }
    // 크고 사랑스러운 요정 머리 + 풍성한 옆머리!
    paint(img, N, any(ell(hx, hy, 10.6 * sc, 9.6 * sc), ell(hx - 8 * sc, hy + 4, 4.8 * sc, 7.2 * sc), ell(hx + 8 * sc, hy + 4, 4.8 * sc, 7.2 * sc)), pal);
    if (view !== 'up') paint(img, N, ell(hx, hy + 1.5, 8.2 * sc, 7.2 * sc), belPal, { rim: false });
    drawHeadgear(img, N, c, hx, hy, 9.2 * sc, view, f);
    drawFace(img, N, c, hx, hy + 1.2, view, f, { eyeStyle: c.legendary ? 'noble' : 'cute', eyeSpread: 4.2 * sc, mouth: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'rabbit') {
    // 염버니 / 에이스번 / 이어롤 스타일의 귀엽고 활기찬 토끼!
    const bx = 32, by = 41 + bob, hx = side ? 28 : 32, hy = 25 + bob;
    if (view !== 'up') drawTail(img, N, c, bx + 9, by + 6, view, f, sc);
    for (const s of [-1, 1]) {
      const lx = bx + s * (side ? 4 : 7.0 * sc);
      paint(img, N, ell(lx, 54.5 + (f && s < 0 ? -1.5 : 0), 5.0 * sc, 4.4 * sc), pal);
    }
    paint(img, N, ell(bx, by, 9.8 * sc, 11.2 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 2, 6.8 * sc, 8.2 * sc), belPal, { rim: false });
    if (view === 'up') drawTail(img, N, c, bx, by + 7, 'up', f, sc);
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, ell(bx + s * 10.5 * sc, by - 1 + (f ? -2 : 1), 4.0 * sc, 3.2 * sc, s * 0.4), pal);
    }
    drawFluffyRuff(img, N, c, bx, by - 8, 7.5 * sc, view, f);
    paint(img, N, ell(hx, hy, 10.2 * sc, 9.2 * sc), pal);
    drawHeadgear(img, N, c, hx, hy, 8.8 * sc, view, f, { ears: c.ears === 'none' ? 'long' : c.ears });
    drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.4 * sc, eyeStyle: st >= 2 ? 'noble' : 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'warrior': 리오르 / 마샤도 / 나루림 스타일의 늠름하고 귀여운 치비 무사·격투가!
  const bx = 32, by = 41 + bob, hx = side ? 29 : 32, hy = 23 + bob;
  const isBlade = (c.id ?? '').startsWith('sol_g2');
  if (view !== 'up') drawTail(img, N, c, bx + 9, by + 7, view, f, sc);
  for (const s of [-1, 1]) {
    paint(img, N, ell(bx + s * (side ? 4.5 : 7.5 * sc), 54.5 + (f && s < 0 ? -1.5 : 0), 4.8 * sc, 4.8 * sc), pal);
  }
  paint(img, N, ell(bx, by, 10.4 * sc, 11.5 * sc), pal);
  if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 1, 6.8 * sc, 8.4 * sc), belPal, { rim: false });
  paint(img, N, ell(bx, by + 5, 10.5 * sc, 2.8 * sc), acc); // 귀여운 허리띠
  if (view === 'up') drawTail(img, N, c, bx, by + 8, 'up', f, sc);
  for (const s of side ? [-1] : [-1, 1]) {
    const ax = bx + s * 12.5 * sc, ay = by - 1 + (s < 0 ? (f ? -2 : 1) : (f ? 1 : -2));
    paint(img, N, ell(ax, ay, 4.8 * sc, 4.0 * sc), acc);
    if (isBlade && s === 1) {
      paint(img, N, poly([[ax, ay], [ax + 11, ay - 14], [ax + 13, ay - 11], [ax + 2, ay + 2]]), tone('#d05088', '#ffd8ec', '#ffffff'));
    }
  }
  drawFluffyRuff(img, N, c, bx, by - 8, 8 * sc, view, f);
  paint(img, N, ell(hx, hy, 10.6 * sc, 9.6 * sc), pal);
  drawHeadgear(img, N, c, hx, hy, 9.0 * sc, view, f);
  drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.6 * sc, eyeStyle: st >= 2 ? 'noble' : 'cute', mouth: 'smile' });
  drawSparkles(img, N, c, f);
}

// ── 8. FLOAT: 단칼빙·버터플·지라치·불켜미·세레비 스타일의 매력적인 부유 루미! ──
function drawFloat(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#ffffff', 0.12), c.belly ?? '#ffffff', '#ffffff');
  const subS = c.subStyle ?? 'crystal';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.86 : st === 1 ? 0.94 : 1.04;
  const hover = f ? -2.8 : 1.0;
  const side = view === 'left';

  if (subS === 'blade') {
    const cx = 32, cy = 33 + hover;
    for (const s of [-1, 1]) {
      paint(img, N, chain([[cx + s * 6, cy - 10], [cx + s * 17, cy - 5 + (f ? -2 : 2)], [cx + s * 20, cy + 7]], 3.0 * sc, 1.6), acc);
    }
    const bw = (st === 0 ? 5.6 : st === 1 ? 6.8 : 8.2) * sc;
    const bh = (st === 0 ? 22 : st === 1 ? 25 : 28) * sc;
    paint(img, N, poly([[cx - bw, cy - 8], [cx + bw, cy - 8], [cx + bw * 0.72, cy + bh * 0.5], [cx, cy + bh * 0.85], [cx - bw * 0.72, cy + bh * 0.5]]), pal);
    paint(img, N, poly([[cx - 1.5, cy - 6], [cx + 1.5, cy - 6], [cx, cy + bh * 0.7]]), lighten(pal.l, 0.35), { rim: false });
    paint(img, N, poly([[cx - 15 * sc, cy - 12], [cx - 6 * sc, cy - 6], [cx + 6 * sc, cy - 6], [cx + 15 * sc, cy - 12], [cx + 11 * sc, cy - 4], [cx - 11 * sc, cy - 4]]), acc);
    paint(img, N, box(cx - 2.6, cy - 21 * sc, cx + 2.6, cy - 8), tone('#34284c', '#5c4c80', '#9484bc'));
    paint(img, N, starShape(cx, cy - 22 * sc, 4.6 * sc), acc);
    if (view !== 'up') {
      paint(img, N, ell(cx, cy - 9, 4.4 * sc, 4.0 * sc), tone('#1e1228', '#1e1228', '#1e1228'), { flat: true });
      dot(img, N, cx, cy - 9, 2.5 * sc, c.eyeColor ?? '#ffe458');
      dot(img, N, cx - 1.0, cy - 10.0, 1.1, '#ffffff');
    }
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'butterfly') {
    const cx = 32, cy = 35 + hover, flap = f ? -4.0 : 2.8;
    const wPal = normPal(c.wingPal ?? pal);
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, ell(cx + s * 15 * sc, cy - 6 + flap, 12.5 * sc, 9.2 * sc, s * -0.32), wPal);
      paint(img, N, ell(cx + s * 12 * sc, cy + 7 - flap * 0.4, 9.2 * sc, 7.6 * sc, s * 0.25), wPal);
      paint(img, N, ell(cx + s * 16 * sc, cy - 6 + flap, 5.2 * sc, 4.0 * sc), acc, { rim: false });
      dot(img, N, cx + s * 17 * sc, cy - 7 + flap, 1.8, '#ffffff');
    }
    paint(img, N, ell(cx, cy + 5, 6.8 * sc, 8.8 * sc), pal);
    if (view !== 'up') paint(img, N, ell(cx, cy + 5, 4.2 * sc, 6.2 * sc), belPal, { rim: false });
    paint(img, N, ell(cx, cy - 6, 8.6 * sc, 8.0 * sc), pal);
    drawHeadgear(img, N, c, cx, cy - 6, 7.6 * sc, view, f, { ears: 'antenna' });
    drawFace(img, N, c, cx, cy - 6, view, f, { eyeSpread: 3.8, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'lantern') {
    // 불켜미 스타일의 깜찍한 촛불/등불 요정!
    const cx = 32, cy = 36 + hover;
    paint(img, N, any(ell(cx, cy - 16 * sc, 4.8, 5.2), poly([[cx - 4.5, cy - 16 * sc], [cx + (f ? 2 : -2), cy - 27 * sc], [cx + 4.5, cy - 16 * sc]])), tone('#d84014', '#ff8828', '#fff070'));
    for (const s of [-1, 1]) paint(img, N, ell(cx + s * 14 * sc, cy - 1 + (f ? -2 : 1), 4.6, 3.0, s * -0.3), acc);
    paint(img, N, ell(cx, cy, 12.5 * sc, 12.5 * sc), tone('#e8a428', '#ffea78', '#fffce0'));
    paint(img, N, ell(cx, cy - 11 * sc, 11.5 * sc, 4.4 * sc), pal);
    paint(img, N, ell(cx, cy + 11 * sc, 9.2 * sc, 4.0 * sc), pal);
    drawFace(img, N, c, cx, cy, view, f, { eyeStyle: 'cute', eyeSpread: 4.8 });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'seraph') {
    // 지라치/세레비 스타일의 사랑스러운 별빛 천사!
    const cx = 32, cy = 34 + hover;
    paint(img, N, sub(ell(cx, 10 + hover, 10.5 * sc, 3.2), ell(cx, 10 + hover, 7.6 * sc, 1.4)), tone('#d89820', '#ffe860', '#fffce0'), { rim: false });
    drawWings(img, N, c, cx, cy - 3, view, f, 'feather', sc * 1.08);
    paint(img, N, ell(cx, cy + 8, 10.5 * sc, 12.5 * sc), pal);
    if (view !== 'up') paint(img, N, ell(cx, cy + 8, 6.8 * sc, 9.6 * sc), belPal, { rim: false });
    paint(img, N, ell(cx, cy - 7, 9.6 * sc, 8.8 * sc), pal);
    drawFace(img, N, c, cx, cy - 7, view, f, { eyeStyle: 'cute', eyeSpread: 4.2 });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'crystal': 메리시/별사탕 스타일의 반짝이는 귀여운 보석 요정!
  const cx = 32, cy = 34 + hover, orbAng = f ? 0.5 : 0;
  paint(img, N, sub(ell(cx, cy, 22 * sc, 9.5 * sc, -0.22), ell(cx, cy, 19.8 * sc, 7.6 * sc, -0.22)), acc, { rim: false });
  for (let i = 0; i < 3; i++) {
    const a = orbAng + (i * Math.PI * 2) / 3;
    paint(img, N, starShape(cx + Math.cos(a) * 21 * sc, cy + Math.sin(a) * 8.5 * sc, 3.6 * sc), acc);
  }
  paint(img, N, any(ell(cx, cy, 13.0 * sc, 13.5 * sc), poly([[cx, cy - 17 * sc], [cx + 12 * sc, cy], [cx, cy + 17 * sc], [cx - 12 * sc, cy]])), pal);
  paint(img, N, ell(cx - 3, cy - 5, 4.5, 3.0, -0.35), lighten(pal.l, 0.35), { rim: false });
  drawFace(img, N, c, cx, cy, view, f, { eyeStyle: 'cute', eyeSpread: 4.6, mouth: 'smile' });
  drawSparkles(img, N, c, f);
}

// ── 9. SLIME: 미끄메라·모래꿍·뚜벅쵸 스타일의 말랑말랑 큐트 실루엣! ──
function drawSlime(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const subS = c.subStyle ?? 'droplet';
  const st = c.stage ?? 0;
  const sc = st === 0 ? 0.88 : st === 1 ? 0.96 : 1.04;
  const sq = f ? 1.6 : 0;

  if (subS === 'sandcastle') {
    paint(img, N, ell(32, 54, 21 * sc, 6.5), pal);
    paint(img, N, box(17, 30, 47, 54), pal);
    for (const [tx, ty, tw] of [[18, 22, 8], [32, 16 - st * 2, 10], [46, 22, 8]]) {
      paint(img, N, box(tx - tw * 0.5, ty, tx + tw * 0.5, 42), pal);
      for (const cx of [-tw * 0.35, tw * 0.35]) paint(img, N, box(tx + cx - 2, ty - 4, tx + cx + 2, ty), pal);
    }
    paint(img, N, cap(32, 16 - st * 2, 32, 5, 1.0, 1.0), '#6a4424');
    paint(img, N, poly([[32, 6], [44, 9 + (f ? -1.5 : 1)], [32, 13]]), acc);
    if (view !== 'up') {
      paint(img, N, ell(32, 47, 5.2, 6.2), tone('#281830', '#442c4c', '#60426c'), { flat: true });
      drawFace(img, N, c, 32, 34, view, f, { eyeStyle: 'cute', eyeSpread: 5.8, mouth: 'none' });
    }
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'sprout') {
    const by = 41 + (f ? 1 : 0);
    for (const s of [-1, 1]) paint(img, N, ell(32 + s * 6.5, 56, 4.2, 2.8), pal.d);
    paint(img, N, ell(32, by, (14.2 + sq) * sc, (12.6 - sq * 0.5) * sc), pal);
    if (view !== 'up') paint(img, N, ell(32, by + 3, 9.0 * sc, 6.8 * sc), tone(darken(c.belly ?? '#f4fce0', 0.12), c.belly ?? '#f4fce0', '#ffffff'), { rim: false });
    paint(img, N, cap(32, by - 10 * sc, 32, by - 20 * sc, 2.0, 1.4), P.bark.l1);
    paint(img, N, ell(21, by - 21 * sc + (f ? -1.5 : 1), 9.5 * sc, 4.8 * sc, -0.35), acc);
    paint(img, N, ell(43, by - 21 * sc + (f ? 1 : -1.5), 9.5 * sc, 4.8 * sc, 0.35), acc);
    if (st >= 1) paint(img, N, ell(32, by - 24 * sc, 5.0, 4.8), tone('#d04880', '#ff8ec0', '#ffe4f2'));
    drawFace(img, N, c, 32, by - 1, view, f, { eyeSpread: 5.0, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  const cy = 40 + (f ? 1.5 : 0);
  paint(img, N, ell(32, 55, 16 * sc, 3.0), pal.d, { rim: false, alpha: 0.4 });
  paint(img, N, any(
    ell(32, cy + 2, (16.8 + sq) * sc, (13.8 - sq * 0.6) * sc),
    poly([[32 - 11 * sc, cy - 4], [32 + (f ? 2 : -1), cy - 22 * sc], [32 + 11 * sc, cy - 4]]),
  ), pal);
  paint(img, N, ell(25, cy - 4, 4.8 * sc, 2.8 * sc, -0.45), lighten(pal.l, 0.45), { rim: false });
  dot(img, N, 23, cy - 7, 1.6, '#ffffff');
  drawFace(img, N, c, 32, cy + 2, view, f, { eyeSpread: 5.4, eyeStyle: 'cute' });
  drawSparkles(img, N, c, f);
}

// ── 10. CUTE: 새록·찰랑·모락·포실·퐁퐁·두더지·다람쥐·메리프! ────
function drawCute(img, N, c, view, f, coordId = '', coordFns = null) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff8ec', 0.12), c.belly ?? '#fff8ec', '#ffffff');
  const subS = c.subStyle ?? 'starter';
  const st = c.stage ?? 0;
  const sc = subS === 'starter' ? (st === 0 ? 0.96 : 1.02) : (st === 0 ? 0.90 : st === 1 ? 0.96 : 1.04);
  const bob = f ? 1.5 : 0;
  const side = view === 'left';

  if (subS === 'mushroom') {
    const bx = 32, by = 43 + bob, hx = 32, hy = 31 + bob;
    for (const s of side ? [-3, 3] : [-6, 6]) paint(img, N, ell(bx + s, 56 + (f && s < 0 ? -1.5 : 0), 4.2 * sc, 2.8 * sc), pal.d);
    paint(img, N, ell(bx, by, 10.2 * sc, 10.8 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 2 : bx, by + 2, 6.6 * sc, 7.2 * sc), belPal, { rim: false });
    for (const s of side ? [-1] : [-1, 1]) paint(img, N, ell(bx + s * 10 * sc, by, 3.4, 2.6), pal);
    paint(img, N, ell(hx, hy - 5, 19.5 * sc, 13.5 * sc), acc);
    paint(img, N, ell(hx, hy + 5.5, 17.0 * sc, 4.4 * sc), belPal, { rim: false });
    for (const [dx, dy, sr] of [[-10, -8, 3.4], [2, -12, 3.8], [11, -5, 3.0], [-4, -1, 2.6]]) {
      if (view === 'up' && dy > -2) continue;
      paint(img, N, ell(hx + dx * sc, hy + dy * sc, sr, sr * 0.82), '#fff8ee', { rim: false });
    }
    drawFace(img, N, c, side ? bx - 3 : bx, by - 3, view, f, { eyeSpread: 4.5, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'frog') {
    const bx = 32, by = 41 + bob;
    for (const s of [-1, 1]) {
      paint(img, N, ell(bx + s * 14 * sc, by + 7, 6.2 * sc, 6.6 * sc, s * 0.3), pal);
      paint(img, N, ell(bx + s * 16 * sc, 56, 6.0 * sc, 2.6 * sc), acc);
    }
    paint(img, N, ell(bx, by, 14.8 * sc, 12.2 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 3, 10.8 * sc, 7.6 * sc), belPal, { rim: false });
    for (const s of side ? [-1] : [-1, 1]) paint(img, N, ell(bx + s * 7.5 * sc, by - 11 * sc, 5.2 * sc, 5.2 * sc), pal);
    drawHeadgear(img, N, c, bx, by - 10 * sc, 9 * sc, view, f, { ears: 'lilypad' });
    drawFace(img, N, c, side ? bx - 4 : bx, by - 10 * sc, view, f, { eyeSpread: 7.5 * sc, eyeStyle: 'cute', mouth: 'smile', mouthY: 8.5 });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'mole') {
    const bx = 32, by = 37 + bob;
    paint(img, N, ell(32, 54, 19 * sc, 6.5), tone('#6a482c', '#9a6e48', '#c89868'));
    paint(img, N, ell(bx, by, 13.0 * sc, 15.0 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 3, 8.6 * sc, 9.8 * sc), belPal, { rim: false });
    for (const s of side ? [-1] : [-1, 1]) {
      const fx = bx + s * 14 * sc, fy = by + 4 + (f ? -2 : 1);
      paint(img, N, ell(fx, fy, 5.8 * sc, 4.6 * sc), acc);
      for (const dy of [-2.0, 0, 2.0]) paint(img, N, ell(fx + s * 5.2, fy + dy, 2.2, 1.0), '#fff8f0', { rim: false });
    }
    if (view !== 'up') paint(img, N, ell(side ? bx - 10 : bx, by - 2, 4.2, 3.0), acc);
    drawHeadgear(img, N, c, bx, by - 11, 9 * sc, view, f);
    drawFace(img, N, c, side ? bx - 3 : bx, by - 6, view, f, { eyeSpread: 5.0, eyeStyle: 'cute', mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'squirrel') {
    const bx = side ? 30 : 28, by = 40 + bob, hx = side ? 24 : 28, hy = 24 + bob;
    paint(img, N, chain([[bx + 7, by + 6], [bx + 20, by], [bx + 22, 18 + bob + (f ? -2 : 1)], [bx + 14, 15 + bob]], 5.8 * sc, 8.0 * sc), acc);
    paint(img, N, ell(bx + 19, 21 + bob, 4.4, 4.8), belPal, { rim: false });
    for (const s of [-1, 1]) paint(img, N, ell(bx + s * 6, 56 + (f && s < 0 ? -1.5 : 0), 4.2, 2.8), pal.d);
    paint(img, N, ell(bx, by, 10.6 * sc, 11.4 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 2, 7.0 * sc, 8.2 * sc), belPal, { rim: false });
    for (const s of side ? [-1] : [-1, 1]) paint(img, N, ell(bx + s * 9, by - 1, 3.4, 2.6), pal);
    paint(img, N, ell(hx, hy, 10.4 * sc, 9.2 * sc), pal);
    drawHeadgear(img, N, c, hx, hy, 9.0 * sc, view, f);
    drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.5, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'sheep') {
    const bx = 32, by = 38 + bob, hx = side ? 22 : 32, hy = 25 + bob;
    for (const s of [-1, 1]) paint(img, N, ell(bx + s * 8, 56 + (f && s < 0 ? -1.5 : 0), 3.8, 4.2), acc);
    for (const [dx, dy, r] of [[-11, -2, 8], [11, -2, 8], [-9, 7, 7.5], [9, 7, 7.5], [0, -8, 9], [0, 8, 8.5], [0, 0, 12]]) {
      paint(img, N, ell(bx + dx * sc, by + dy * sc, r * sc, r * 0.9 * sc), pal);
    }
    if ((c.extras ?? []).includes('wings')) drawWings(img, N, c, bx, by - 4, view, f, 'feather', sc * 0.9);
    paint(img, N, ell(hx, hy, 8.8 * sc, 7.8 * sc), tone(darken(c.belly ?? '#fff2e8', 0.12), c.belly ?? '#fff2e8', '#ffffff'));
    for (const dx of [-4, 0, 4]) paint(img, N, ell(hx + dx, hy - 6.8, 4.4, 3.4), pal);
    drawHeadgear(img, N, c, hx, hy, 7.8 * sc, view, f);
    drawFace(img, N, c, hx, hy + 0.5, view, f, { eyeSpread: 3.8, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'starter' (새록·찰랑·모락 + 치장 의상 100% 호환!)
  const r = (c.head ?? 7) * 2 * sc;
  const bw = (c.body?.[0] ?? 6) * 2 * sc, bh = (c.body?.[1] ?? 5) * 2 * sc;
  const bx = side ? 35 : 32, by = 43 + bob;
  const hx = side ? 27 : 32, hy = 25 + bob + (c.headY ?? 0) * 2;
  if (coordId && coordFns?.behind) coordFns.behind(img, N, c, bx, by, bw, bh, hx, hy, r, view, f, coordId);
  if ((c.extras ?? []).includes('wings')) drawWings(img, N, c, bx, by - 4, view, f, 'feather', sc * 0.95);
  if ((c.extras ?? []).includes('clearwings')) drawWings(img, N, c, bx, by - 4, view, f, 'clear', sc * 0.95);
  if (view !== 'up') drawTail(img, N, c, bx + bw * 0.85, by + 2, view, f, sc);
  if (side) drawHeadgear(img, N, c, hx, hy, r * 0.84, view, f);

  paint(img, N, ell(bx, by, bw * 0.94, bh * 0.98), pal);
  if (view !== 'up') paint(img, N, ell(side ? bx - 4.5 : bx, by + 2, bw * 0.62, bh * 0.68), belPal, { rim: false });
  if (side) paint(img, N, ell(bx - bw * 0.78, by - 2 + (f ? -1.5 : 1), 3.8, 2.8, -0.3), pal);
  else for (const s of [-1, 1]) paint(img, N, ell(bx + s * (bw * 0.92), by - 2 + (s < 0 ? (f ? -2 : 0) : (f ? 0 : -2)), 4.0, 3.0, s * 0.45), pal);
  const footPts = side ? [[bx - 5, f ? -2 : 0], [bx + 5, f ? 0 : -2]] : [[bx - 7.5, f ? -2 : 0], [bx + 7.5, f ? 0 : -2]];
  for (const [fx, lift] of footPts) paint(img, N, ell(fx, 55.5 + lift, 4.6 * sc, 3.0 * sc), tone(darken(pal.d, 0.15), pal.d, pal.b));
  if (view === 'up') drawTail(img, N, c, bx, by + 3, 'up', f, sc);
  paint(img, N, ell(hx, hy, r * 0.90, r * 0.85), pal);
  if (view === 'down' && c.faceMask) paint(img, N, ell(hx, hy + 3.2, r * 0.60, r * 0.45), belPal, { rim: false });
  drawFluffyRuff(img, N, c, hx, hy + r * 0.74, bw * 0.65, view, f);
  if (view === 'down' || view === 'up') drawHeadgear(img, N, c, hx, hy, r * 0.84, view, f);
  drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.8 * sc, sideEyeShift: 4.5, mouthY: 4.2, eyeStyle: 'cute' });
  if ((c.extras ?? []).includes('whiskers') && view === 'down') {
    for (const s of [-1, 1]) {
      seg(img, N, hx + s * 9, hy + 2.5, hx + s * 13.5, hy + 1.8, '#ffffff');
      seg(img, N, hx + s * 9, hy + 4.5, hx + s * 13.5, hy + 5.2, '#ffffff');
    }
  }
  if (coordId && coordFns?.front) coordFns.front(img, N, c, bx, by, bw, bh, hx, hy, r, view, f, coordId);
  drawSparkles(img, N, c, f);
}

// ── 11. LEGENDARY: 포켓몬 전설급 웅장·우아 실루엣 × 우리 게임 따뜻한 도트 감성! ──
function drawLegendary(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const wPal = normPal(c.wingPal ?? acc);
  const belPal = tone(darken(c.belly ?? '#fffcf4', 0.12), c.belly ?? '#fffcf4', '#ffffff');
  const id = c.id ?? '';
  const bob = f ? -2.0 : 0.8;
  const flap = f ? -5.0 : 2.5;
  const side = view === 'left';

  if (id === 'nyx_aether') {
    // 실험체 001 (진명: ZENITH) — 부서진 구속 헤일로·부유 크리스탈 날개검·발광 바이오 코어를 지닌 독창적 실험체 전설!
    const bx = side ? 32 : 32, by = 34 + bob, hx = side ? 28 : 32, hy = 15 + bob;
    const armorWhite = tone('#9ca8c8', '#dce6f8', '#ffffff');
    const coreCyan = tone('#0891b2', '#22d3ee', '#e0faff');
    const bladeViolet = wPal;
    const shackleGold = tone('#b47818', '#f4c848', '#fff8c8');

    // 1) 등 뒤 부서진 실험 구속 링 (파손된 황금 구속구 아크 — 양옆이 끊어져 빛이 새어 나옴!)
    paint(img, N, sub(ell(bx, by - 4, 23, 21), ell(bx, by - 4, 19.6, 17.6)), shackleGold, { rim: false, alpha: 0.92 });
    // 구속 링 균열 이펙트 (파손 부위 에너지 방출)
    for (const [cx0, cy0] of [[bx - 20, by - 12], [bx + 20, by - 12], [bx - 16, by + 11], [bx + 16, by + 11]]) {
      dot(img, N, cx0, cy0, 2.2, '#22d3ee');
    }

    // 2) 부유 4매 크리스탈 에너지 날개검 (등에서 떨어져 공중에 떠 있는 실험체 병기 실루엣)
    for (const s of side ? [-1, 1] : [-1, 1]) {
      const k = side ? (s < 0 ? 1.15 : 0.7) : 1;
      paint(img, N, poly([
        [bx + s * 10 * k, by - 10],
        [bx + s * 27 * k, by - 22 + flap * 0.6],
        [bx + s * 24 * k, by - 7 + flap * 0.3],
        [bx + s * 11 * k, by - 3],
      ]), bladeViolet);
      paint(img, N, poly([
        [bx + s * 10 * k, by + 1],
        [bx + s * 25 * k, by + 11 - flap * 0.4],
        [bx + s * 18 * k, by + 16 - flap * 0.3],
        [bx + s * 9 * k, by + 6],
      ]), coreCyan);
    }

    // 3) 공중 부유형 바이오 맨틀 하체 (다리 대신 날렵한 역삼각 부유 아머 + 발광 에너지 추진 코어)
    paint(img, N, poly([
      [bx - 8.5, by + 4], [bx + 8.5, by + 4], [bx + 5.2, by + 18], [bx, by + 24 + (f ? -1 : 1)], [bx - 5.2, by + 18],
    ]), pal);
    paint(img, N, poly([
      [bx - 4.2, by + 7], [bx + 4.2, by + 7], [bx, by + 21 + (f ? -1 : 1)],
    ]), coreCyan, { rim: false });

    // 4) 실험체 흉부 아머 & 투시형 중앙 바이오 에너지 코어 + 장갑 견갑
    paint(img, N, poly([
      [bx - 10, by - 10], [bx + 10, by - 10], [bx + 8.2, by + 6], [bx - 8.2, by + 6],
    ]), armorWhite);
    for (const s of [-1, 1]) {
      paint(img, N, poly([
        [bx + s * 7, by - 12], [bx + s * 15, by - 9], [bx + s * 12, by - 2], [bx + s * 6, by - 4],
      ]), pal);
      dot(img, N, bx + s * 11, by - 7, 1.8, '#22d3ee');
    }
    if (view !== 'up') {
      paint(img, N, ell(bx, by - 2, 5.2, 6.2), pal, { rim: false });
      paint(img, N, ell(bx, by - 2, 3.6, 4.4), coreCyan, { rim: false });
      dot(img, N, bx - 0.8, by - 3.2, 1.4, '#ffffff');
    }

    // 5) 부유 암 블레이드 (양팔 끝 공중에 결속된 에너지 장갑)
    for (const s of side ? [-1] : [-1, 1]) {
      const ax = bx + s * 14, ay = by + 4 + (f ? -1 : 1);
      paint(img, N, poly([
        [bx + s * 8, by - 3], [ax + s * 2, ay - 2], [ax, ay + 5], [bx + s * 7, by + 3],
      ]), armorWhite);
      dot(img, N, ax, ay + 2, 1.8, '#e879f9');
    }

    // 6) 실험체 001 전용 헤드 크레스트 (티타늄 바이저 헬멧 + 쌍안테나 핀 + 발광 시안 바이저 슬릿)
    paint(img, N, poly([
      [hx, hy - 9], [hx + 7.5, hy - 3], [hx + 5.8, hy + 5.5], [hx, hy + 7.5], [hx - 5.8, hy + 5.5], [hx - 7.5, hy - 3],
    ]), armorWhite);
    for (const s of side ? [-1, 1] : [-1, 1]) {
      paint(img, N, poly([
        [hx + s * 4, hy - 5], [hx + s * 11, hy - 12], [hx + s * 9, hy - 3],
      ]), pal);
    }
    if (view !== 'up') {
      // 파손된 실험체 바이저 슬릿 + 시안 발광 눈빛
      paint(img, N, poly([
        [hx - 6.2, hy - 2.2], [hx + 6.2, hy - 2.2], [hx + 5.0, hy + 2.0], [hx - 5.0, hy + 2.0],
      ]), tone('#0f172a', '#1e293b', '#334155'), { rim: false });
      dot(img, N, hx - (side ? 3.2 : 2.8), hy - 0.1, 1.6, '#22d3ee');
      if (!side) dot(img, N, hx + 2.8, hy - 0.1, 1.6, '#22d3ee');
      dot(img, N, hx - (side ? 3.2 : 2.8), hy - 0.4, 0.8, '#ffffff');
      if (!side) dot(img, N, hx + 2.8, hy - 0.4, 0.8, '#ffffff');
    }
    drawSparkles(img, N, c, f);
    return;
  }

  if (id === 'proto_alpha') {
    // 알파제로 (제1 실험체 · 3중 염동 링 & 4장 부유 결정 날개 인공 에스퍼!)
    const cx = 32, cy = 33 + bob;
    const tilt = f ? 0.25 : -0.15;
    paint(img, N, sub(ell(cx, cy, 24, 9.5, tilt), ell(cx, cy, 21.2, 7.5, tilt)), acc, { rim: false });
    paint(img, N, sub(ell(cx, cy, 22, 9.0, -tilt - 0.5), ell(cx, cy, 19.5, 7.0, -tilt - 0.5)), wPal, { rim: false });
    for (const s of [-1, 1]) {
      paint(img, N, poly([[cx + s * 9, cy - 8], [cx + s * 25, cy - 19 + flap * 0.5], [cx + s * 20, cy - 4], [cx + s * 10, cy - 2]]), acc);
      paint(img, N, poly([[cx + s * 9, cy + 4], [cx + s * 22, cy + 16 - flap * 0.4], [cx + s * 17, cy + 2], [cx + s * 10, cy + 1]]), wPal);
    }
    paint(img, N, poly([[cx, cy - 17], [cx + 12, cy - 2], [cx + 8, cy + 15], [cx, cy + 21], [cx - 8, cy + 15], [cx - 12, cy - 2]]), pal);
    if (view !== 'up') paint(img, N, ell(cx, cy + 6, 5.2, 5.2), tone('#1898c8', '#78f4ff', '#ffffff'));
    drawFace(img, N, c, cx, cy - 4, view, f, { eyeStyle: 'noble', eyeSpread: 4.2, mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (id === 'proto_venom') {
    // 바이오닉스 (제2 실험체 · 독성 생체갑주 & 발광 바이오 튜브 촉수!)
    const bx = 32, by = 37 + bob, hx = side ? 26 : 32, hy = 19 + bob;
    // 등 뒤 발광 네온그린 바이오 튜브 2줄 + 독성 꼬리
    for (const s of [-1, 1]) {
      paint(img, N, chain([[bx + s * 6, by - 8], [bx + s * 18, by - 18 + (f ? -2 : 1)], [bx + s * 21, by - 2], [bx + s * 12, by + 2]], 2.8, 2.2), acc);
    }
    paint(img, N, chain([[bx + 6, by + 8], [bx + 19, by + 10], [bx + 24, by - 4 + (f ? -2 : 2)]], 4.2, 2.2), pal);
    paint(img, N, ell(bx + 24, by - 6 + (f ? -2 : 2), 4.0, 4.0), acc);
    for (const s of [-1, 1]) paint(img, N, ell(bx + s * 9, 54.5, 5.4, 5.2), pal);
    paint(img, N, ell(bx, by, 13.5, 13.5), pal);
    if (view !== 'up') {
      paint(img, N, ell(bx, by + 1, 7.6, 8.8), belPal, { rim: false });
      paint(img, N, ell(bx, by + 1, 4.2, 4.2), acc);
    }
    for (const s of side ? [-1] : [-1, 1]) paint(img, N, ell(bx + s * 16, by + 2 + (f ? -2 : 1), 5.6, 4.6), acc);
    paint(img, N, ell(hx, hy, 9.6, 8.4), pal);
    for (const s of [-1, 1]) paint(img, N, poly([[hx + s * 4, hy - 5], [hx + s * 11, hy - 14], [hx + s * 8, hy - 2]]), acc);
    drawFace(img, N, c, hx, hy, view, f, { eyeStyle: 'noble', eyeSpread: 4.2, mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (id === 'proto_mecha') {
    // 크로노메카 (제3 실험체 · 성간단 최종 병기 오리할콘 성좌포 메카!)
    const bx = 32, by = 37 + bob, hx = 32, hy = 18 + bob;
    // 등 위 대형 성좌 레일캐논!
    paint(img, N, poly([[bx - 16, by - 19], [bx + 16, by - 19], [bx + 18, by - 11], [bx - 18, by - 11]]), acc);
    paint(img, N, ell(bx, by - 15, 5.2, 5.2), tone('#d83088', '#ff78d8', '#ffffff'));
    // 좌우 호버링 부스터 날개
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, poly([[bx + s * 11, by - 6], [bx + s * 27, by - 10 + flap * 0.4], [bx + s * 24, by + 6], [bx + s * 11, by + 4]]), wPal);
    }
    paint(img, N, poly([[bx - 13, by - 9], [bx + 13, by - 9], [bx + 10, by + 13], [bx - 10, by + 13]]), pal);
    for (const s of [-1, 1]) paint(img, N, poly([[bx + s * 5, by + 11], [bx + s * 12, by + 11], [bx + s * 11, 57], [bx + s * 4, 57]]), pal);
    if (view !== 'up') paint(img, N, starShape(bx, by + 1, 5.4), tone('#d83088', '#ff78e0', '#ffffff'));
    paint(img, N, poly([[hx - 8, hy - 5], [hx, hy - 11], [hx + 8, hy - 5], [hx + 7, hy + 6], [hx - 7, hy + 6]]), pal);
    drawFace(img, N, c, hx, hy + 0.5, view, f, { eyeStyle: 'noble', eyeSpread: 3.8, mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (id === 'harmony_celest') {
    // 하모니아 (공존의 전설 · 황금 하프 날개 + 부드러운 민트 실크 리본의 조화 여신!)
    const bx = 32, by = 38 + bob, hx = 32, hy = 18 + bob;
    drawWings(img, N, c, bx, by - 5, view, f, 'feather', 1.18);
    // 우아하게 퍼지는 벚꽃-진주빛 드레스 + 민트빛 허리 리본
    paint(img, N, poly([[bx - 6, by - 10], [bx + 6, by - 10], [bx + 15, 56], [bx, 59], [bx - 15, 56]]), pal);
    if (view !== 'up') {
      paint(img, N, poly([[bx - 4, by - 9], [bx + 4, by - 9], [bx + 9, 55], [bx - 9, 55]]), belPal, { rim: false });
      paint(img, N, poly([[bx - 8, by - 2], [bx + 8, by - 2], [bx + 10, by + 3], [bx - 10, by + 3]]), acc);
      paint(img, N, starShape(bx, by + 0.5, 4.4), tone('#d89818', '#ffe458', '#fffce0'));
    }
    // 부드러운 옆머리 & 소매
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, ell(bx + s * 10, by - 4 + (f ? -1.5 : 1), 4.6, 3.2, s * 0.35), pal);
    }
    paint(img, N, any(ell(hx, hy, 8.8, 8.0), ell(hx - 7, hy + 4, 4.0, 6.8, 0.2), ell(hx + 7, hy + 4, 4.0, 6.8, -0.2)), pal);
    if (view !== 'up') paint(img, N, ell(hx, hy + 1.5, 6.6, 5.8), belPal, { rim: false });
    paint(img, N, starShape(hx, hy - 9.5, 4.8), tone('#d89818', '#ffe458', '#fffce0'));
    drawFace(img, N, c, hx, hy + 0.8, view, f, { eyeStyle: 'noble', eyeSpread: 3.8, mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (id === 'coralia') {
    // 코랄리아 (밀로틱·누리레느 스타일 우아한 산호해 여신 인어룡!)
    const sway = f ? 2.2 : -1.8;
    // 등 뒤 반투명 산호 지느러미 날개
    drawWings(img, N, c, 32, 31 + bob, view, f, 'clear', 1.12);
    // 우아한 S자 인어 꼬리 + 화려한 산호 부채 꼬리지느러미
    const tailPts = side
      ? [[28, 30 + bob], [31, 42 + bob], [38, 51 + bob], [48, 49 + bob + sway * 0.5]]
      : [[32, 30 + bob], [29, 42 + bob], [36, 52 + bob], [48, 49 + bob + sway * 0.5]];
    paint(img, N, chain(tailPts, 7.2, 3.0), pal);
    const [fx, fy] = tailPts[tailPts.length - 1];
    paint(img, N, poly([[fx - 2, fy], [fx + 10, fy - 11 + sway * 0.4], [fx + 6, fy], [fx + 11, fy + 8], [fx - 1, fy + 4]]), acc);
    // 우아한 상체 + 진주 숄 리본
    paint(img, N, cap(32, 22 + bob, 32, 35 + bob, 5.4, 7.0), pal);
    if (view !== 'up') paint(img, N, ell(32, 31 + bob, 4.6, 6.2), belPal, { rim: false });
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, chain([[32 + s * 6, 28 + bob], [32 + s * 17, 24 + bob + sway * 0.4], [32 + s * 22, 33 + bob]], 2.6, 1.4), acc);
    }
    // 고귀한 머리 + 흐르는 물결 장발 + 산호 티아라
    const hx = side ? 28 : 32, hy = 18 + bob;
    paint(img, N, any(ell(hx, hy, 8.2, 7.6), ell(hx - 6.5, hy + 5, 4.2, 7.0, 0.25), ell(hx + 6.5, hy + 5, 4.2, 7.0, -0.25)), pal);
    if (view !== 'up') paint(img, N, ell(hx - (side ? 2 : 0), hy + 1.2, 6.2, 5.6), belPal, { rim: false });
    drawHeadgear(img, N, c, hx, hy, 7.6, view, f, { ears: 'tidecrown' });
    drawFace(img, N, c, hx - (side ? 1 : 0), hy + 0.8, view, f, { eyeStyle: 'noble', eyeSpread: 3.6, mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (id === 'sakuraya') {
    // 사쿠라야 (가디안·드레디어 스타일 우아한 벚꽃 여신!)
    const sway = f ? 2.0 : -1.5;
    drawWings(img, N, c, 32, 30 + bob, view, f, 'feather', 1.12);
    // 허리에서 우아하게 퍼지는 벚꽃 기모노 드레스 실루엣 (눈사람 X!)
    paint(img, N, poly([
      [27, 26 + bob], [37, 26 + bob],
      [47 + sway * 0.3, 56], [32, 59], [17 + sway * 0.3, 56],
    ]), pal);
    if (view !== 'up') {
      paint(img, N, poly([[29, 27 + bob], [35, 27 + bob], [40, 56], [24, 56]]), belPal, { rim: false });
      // 초록 비단 오비 띠 + 벚꽃 리본
      paint(img, N, poly([[25, 36 + bob], [39, 36 + bob], [41, 41 + bob], [23, 41 + bob]]), acc);
      paint(img, N, starShape(32, 38.5 + bob, 3.6), tone('#d89818', '#ffe458', '#fffce0'));
    }
    // 우아하게 펼쳐진 소매 리본
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, poly([[32 + s * 5, 28 + bob], [32 + s * 17, 33 + bob + sway * 0.3], [32 + s * 14, 41 + bob], [32 + s * 5, 35 + bob]]), pal);
    }
    const hx = side ? 29 : 32, hy = 18 + bob;
    paint(img, N, any(ell(hx, hy, 8.2, 7.6), poly([[hx - 8, hy], [hx - 12, hy + 11], [hx - 5, hy + 7]]), poly([[hx + 8, hy], [hx + 12, hy + 11], [hx + 5, hy + 7]])), pal);
    if (view !== 'up') paint(img, N, ell(hx - (side ? 2 : 0), hy + 1.2, 6.2, 5.6), belPal, { rim: false });
    drawHeadgear(img, N, c, hx, hy, 7.6, view, f, { ears: 'forestcrown' });
    drawFace(img, N, c, hx - (side ? 1 : 0), hy + 0.8, view, f, { eyeStyle: 'noble', eyeSpread: 3.6, mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (id === 'amethion') {
    // 아메시온 (메타그로스·레지기가스 스타일의 고귀한 크리스탈 수호신!)
    const by = 35 + bob;
    // 등 뒤 4개의 날카로운 공중 부유 수정 날개검!
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, poly([[32 + s * 8, by - 8], [32 + s * 27, by - 18 + flap * 0.6], [32 + s * 22, by - 4 + flap * 0.4], [32 + s * 10, by - 1]]), wPal);
      paint(img, N, poly([[32 + s * 9, by + 1], [32 + s * 24, by + 5 - flap * 0.3], [32 + s * 18, by + 13], [32 + s * 9, by + 7]]), acc);
    }
    // 당당한 역삼각형 크리스탈 갑옷 상체 + 부유 하체 결정
    paint(img, N, poly([[18, by - 11], [46, by - 11], [39, by + 11], [32, by + 22], [25, by + 11]]), pal);
    if (view !== 'up') {
      paint(img, N, poly([[32, by - 7], [40, by + 1], [32, by + 10], [24, by + 1]]), tone('#1888c8', '#78f4ff', '#ffffff'));
    }
    // 양옆 부유 크리스탈 건틀릿
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, poly([[32 + s * 17, by + 1], [32 + s * 25, by + 7 + (f ? -2 : 1)], [32 + s * 21, by + 15], [32 + s * 14, by + 10]]), pal);
    }
    // 왕관 투구 머리
    const hx = 32, hy = by - 15;
    paint(img, N, poly([[hx - 8, hy - 4], [hx, hy - 14], [hx + 8, hy - 4], [hx + 7, hy + 6], [hx - 7, hy + 6]]), pal);
    for (const s of [-1, 1]) paint(img, N, poly([[hx + s * 5, hy - 6], [hx + s * 13, hy - 15], [hx + s * 9, hy - 2]]), acc);
    drawFace(img, N, c, hx, hy + 0.5, view, f, { eyeStyle: 'noble', eyeSpread: 3.8, mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 솔라리온 · 이클립사 · 오로리온 · 아스트라 (루기아·레시라무·루나아라·라티오스급 포켓몬 커버 전설룡!)
  const isEclipse = id === 'eclipsa';
  const isSolar = id === 'solarion';
  const bx = side ? 34 : 32, by = 38 + bob;
  const hx = side ? 20 : 32, hy = 16 + bob;

  // 장대한 전설 날개 (프레임 좌우 끝까지 웅장하게!)
  const drawEpicWings = () => {
    for (const s of side ? [1] : [-1, 1]) {
      if (isEclipse) {
        // 루나아라/이벨타르풍 초승달 다크 크리스탈 날개
        paint(img, N, poly([
          [bx + s * 4, by - 6], [bx + s * 18, by - 22 + flap * 0.7],
          [bx + s * 29, by - 14 + flap], [bx + s * 25, by + 2 + flap * 0.4],
          [bx + s * 18, by - 1], [bx + s * 14, by + 9], [bx + s * 5, by + 4],
        ]), wPal);
        paint(img, N, poly([
          [bx + s * 8, by - 5], [bx + s * 24, by - 12 + flap * 0.8], [bx + s * 20, by - 2 + flap * 0.4], [bx + s * 9, by + 1],
        ]), acc, { rim: false });
      } else {
        // 루기아/레시라무/호오우풍 웅장한 천사-드래곤 다층 날개!
        paint(img, N, poly([
          [bx + s * 4, by - 6], [bx + s * 17, by - 22 + flap * 0.7],
          [bx + s * 29, by - 16 + flap], [bx + s * 27, by - 5 + flap * 0.6],
          [bx + s * 22, by + 3 + flap * 0.4], [bx + s * 15, by + 8], [bx + s * 5, by + 4],
        ]), wPal);
        paint(img, N, poly([
          [bx + s * 6, by - 6], [bx + s * 19, by - 18 + flap * 0.7],
          [bx + s * 25, by - 12 + flap * 0.8], [bx + s * 15, by - 4],
        ]), lighten(wPal.l, 0.25), { rim: false });
        if (isSolar) {
          // 솔라리온 날개 끝 보라-황금 성좌 깃 포인트
          paint(img, N, ell(bx + s * 24, by - 12 + flap * 0.8, 3.6, 2.4, s * -0.4), acc, { rim: false });
        }
      }
    }
  };

  if (view !== 'up') drawEpicWings();

  // 유려한 전설룡 꼬리 (우측 하단으로 힘차고 우아하게!)
  const tx = side ? bx + 8 : bx + 7, ty = by + 7;
  paint(img, N, chain([[tx, ty], [tx + 13, ty + 3], [tx + 21, ty - 7 + (f ? -2 : 2)]], 4.6, 1.8), pal);
  paint(img, N, starShape(tx + 22, ty - 8 + (f ? -2 : 2), 5.0), acc);

  // 유선형 루기아·레시라무 몸통 & 우아한 긴 목!
  paint(img, N, chain([[hx + (side ? 3 : 0), hy + 5], [bx, by - 5], [bx, by + 9]], 5.0, 9.6), pal);
  if (view !== 'up') {
    const bellX = side ? bx - 4.5 : bx;
    paint(img, N, ell(bellX, by + 3, 6.8, 9.8), belPal, { rim: false });
    // 가슴 성좌 다이아몬드 보석!
    paint(img, N, poly([[bellX, by - 6], [bellX + 3.4, by - 2], [bellX, by + 2], [bellX - 3.4, by - 2]]), tone(acc.d, acc.l, '#ffffff'));
  } else {
    for (const sy of [-6, 0, 6]) paint(img, N, poly([[bx - 2.2, by + sy], [bx, by + sy - 5], [bx + 2.2, by + sy]]), acc);
    drawEpicWings();
  }

  // 힘찬 전설룡 다리 (땅을 딛거나 공중 비상!)
  for (const s of side ? [-1] : [-1, 1]) {
    const lx = bx + s * (side ? 2 : 8.5);
    paint(img, N, chain([[lx - s * 1, by + 8], [lx + s * 1, 55.5]], 4.0, 2.6), pal);
    paint(img, N, ell(lx + s * 1.5, 57, 4.4, 2.3), pal);
    dot(img, N, lx + s * 2.5, 58, 0.9, '#fff8e8');
  }

  // 날렵하고 고귀한 드래곤 머리 + 왕관 볏!
  const headX = view === 'up' ? hx + 2 : hx;
  paint(img, N, ell(headX, hy, 7.6, 6.4), pal);
  if (side) paint(img, N, poly([[headX - 3, hy - 2], [headX - 13, hy + 1.5], [headX - 10, hy + 4.5], [headX - 2, hy + 4.5]]), pal);
  else if (view === 'down') paint(img, N, poly([[headX - 5.5, hy + 1], [headX + 5.5, hy + 1], [headX, hy + 6.5]]), pal);
  // 전설 전용 웅장한 쌍뿔 + 중앙 보석 볏
  for (const s of side ? [-1] : [-1, 1]) {
    paint(img, N, poly([[headX + s * 3.5, hy - 3], [headX + s * 11, hy - 12], [headX + s * 7.5, hy - 1]]), acc);
  }
  paint(img, N, starShape(headX, hy - 8.5, 4.2), isSolar ? tone('#d88818', '#ffe858', '#fffce0') : acc);

  drawFace(img, N, c, headX - (side ? 1.5 : 0), hy - 0.3, view, f, {
    eyeStyle: 'noble',
    eyeSpread: 3.8,
    eyeScale: 0.95,
    sideEyeShift: 3.2,
    mouth: 'none',
  });
  drawSparkles(img, N, c, f);
}

// ── 메인 엔트리 ────────────────────────────────────────────────
export function renderCreaturePixel(c, view, f, N = 64, coordId = '', coordFns = null) {
  const img = new Img(N, N);
  const bt = c.bodyType ?? (c.extras?.includes('jelly') ? 'slime' : 'cute');

  drawMotifBehind(img, N, c, view, f);

  if (c.legendary) {
    drawLegendary(img, N, c, view, f);
  } else {
    switch (bt) {
      case 'dragon':     drawDragon(img, N, c, view, f); break;
      case 'quadruped':  drawQuadruped(img, N, c, view, f); break;
      case 'avian':      drawAvian(img, N, c, view, f); break;
      case 'aquatic':    drawAquatic(img, N, c, view, f); break;
      case 'cephalopod': drawCephalopod(img, N, c, view, f); break;
      case 'golem':      drawGolem(img, N, c, view, f); break;
      case 'biped':      drawBiped(img, N, c, view, f); break;
      case 'float':      drawFloat(img, N, c, view, f); break;
      case 'slime':      drawSlime(img, N, c, view, f); break;
      default:           drawCute(img, N, c, view, f, coordId, coordFns); break;
    }
  }

  pixelOutline(img, c.pal?.d ?? P.outline);
  return img;
}
