// 포켓몬 GBA/DS 스타일 고퀄리티 픽셀아트 루미 렌더링 엔진
// - 0..64 통일 설계 좌표계 → N=64(배틀 HD: 2× 최근접 확대 = 128px) & N=32(필드/도감 아이콘) 동시 래스터
// - 10개 골격 아키타입 × 26개 세부 실루엣(subStyle)으로 실루엣만 봐도 종 컨셉을 즉시 구분 가능
// - 부위별 4단 셀 셰이딩 + 내부 경계선(innerEdge) + 색상 맞춤 1px sel-out 외곽선
// - 5종 표정/눈 스타일(cute/sharp/fierce/mystic/visor) + 자연스러운 3/4 정면·측면·뒷모습(목 90도 꺾임 방지)
import { Img, rgba, mix, darken, lighten, withAlpha } from './lib/img.mjs';
import { P } from './lib/palette.mjs';

const D = 64;
const tone = (d, b, l) => ({ d, b, l });

// ── 도형 SDF 헬퍼 (0..64 설계 좌표) ─────────────────────────
const ell = (cx, cy, rx, ry, rot = 0) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  const irx = 1 / Math.max(0.2, rx), iry = 1 / Math.max(0.2, ry);
  return (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * c + dy * s) * irx, v = (-dx * s + dy * c) * iry;
    return u * u + v * v <= 1;
  };
};
const box = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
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
const any = (...fs) => (x, y) => {
  for (let i = 0; i < fs.length; i++) if (fs[i](x, y)) return true;
  return false;
};
const sub = (a, b) => (x, y) => a(x, y) && !b(x, y);

function normPal(p) {
  if (!p) return { d: '#4a4a5a', b: '#88889c', l: '#c8c8dc' };
  if (typeof p === 'string' || Array.isArray(p)) return { d: darken(p, 0.28), b: p, l: lighten(p, 0.34) };
  return p;
}

/**
 * 픽셀아트 4단 셀 셰이딩 부위 칠하기 (N=64 또는 N=32)
 * - 좌상단 광원 + 우하단 딥 섀도우 + 선택적 내부 윤곽선(inner) + 하이라이트 점
 */
function paint(img, N, shape, palIn, opts = {}) {
  const pal = normPal(palIn);
  const { rim = true, inner = true, spec = true, flat = false, alpha = 1, band = null } = opts;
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
  const cDeep = rgba(darken(pal.d, 0.28));
  const cDark = rgba(pal.d);
  const cBase = rgba(pal.b);
  const cLight = rgba(pal.l);
  const cHi = rgba(lighten(pal.l, 0.36));
  const cInner = rgba(mix(darken(pal.d, 0.48), '#1c1228', 0.38));
  const w = N >= 48 ? 2 : 1;
  const cx = (sxMin + sxMax) * 0.5, cy = (syMin + syMax) * 0.5;
  const rx = Math.max(1, (sxMax - sxMin) * 0.5), ry = Math.max(1, (syMax - syMin) * 0.5);

  for (let j = syMin; j <= syMax; j++) {
    for (let i = sxMin; i <= sxMax; i++) {
      if (!m[j * bw + i]) continue;
      let col = cBase;
      if (!flat) {
        const nx = (i - cx) / rx, ny = (j - cy) / ry;
        const lit = nx * 0.52 + ny * 0.85;
        const edgeBR1 = !at(i + 1, j + 1) || !at(i, j + 1) || !at(i + 1, j);
        const edgeBR2 = !at(i + w, j + w) || !at(i + w, j) || !at(i, j + w);
        const edgeTL1 = !at(i - 1, j - 1) || !at(i - 1, j) || !at(i, j - 1);
        const edgeTL2 = !at(i - w, j - w) || !at(i - w, j) || !at(i, j - w);
        if (inner && edgeBR1 && (!at(i, j + 1) || !at(i + 1, j))) col = cInner;
        else if (rim && (edgeBR2 || lit > 0.62)) col = lit > 0.82 ? cDeep : cDark;
        else if (spec && edgeTL1 && lit < -0.25) col = cHi;
        else if (edgeTL2 || lit < -0.32) col = cLight;
        else if (spec && nx < -0.1 && nx > -0.65 && ny < -0.15 && ny > -0.65 && (nx * nx + ny * ny) < 0.45) col = cLight;
      }
      if (band) {
        const bCol = band((x0 + i + 0.5) * k, (y0 + j + 0.5) * k, col);
        if (bCol) col = rgba(bCol);
      }
      if (alpha < 1) {
        img.set(x0 + i, y0 + j, [col[0], col[1], col[2], Math.round(col[3] * alpha)]);
      } else {
        img.put(x0 + i, y0 + j, col);
      }
    }
  }
}

/** 64-좌표 점/선/별 찍기 유틸 */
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
    const rr = i % 2 === 0 ? r : r * 0.42;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return poly(pts);
}

/** 포켓몬 GBA/DS 스타일 색상 맞춤 외곽선 (sel-out: 좌상단은 부드럽게, 우하단은 진하게) */
function pixelOutline(img, baseDark) {
  const src = img.clone();
  const W = img.w, H = img.h;
  const ink = rgba(darken(baseDark, 0.62));
  const deepInk = rgba(mix(darken(baseDark, 0.78), '#120a1c', 0.55));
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
          if (dx === 1 || dy === 1) litEdge = true; // 외곽 픽셀이 좌상단에 위치
          break;
        }
      }
      if (!hit) continue;
      const col = litEdge
        ? mix(darken(hit, 0.52), ink, 0.42)
        : mix(darken(hit, 0.72), deepInk, 0.58);
      img.put(x, y, [col[0], col[1], col[2], 255]);
    }
  }
}

/** 최근접 정수배 확대 (64px → 128px 선명한 픽셀아트 유지!) */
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

// ── 눈·입·표정 시스템 (5가지 눈 스타일 × 5가지 입 스타일) ────────
function drawFace(img, N, c, hx, hy, view, f, opts = {}) {
  if (view === 'up') return;
  const k = N / D;
  const side = view === 'left';
  const style = opts.eyeStyle ?? c.eyeStyle ?? inferEyeStyle(c);
  const iris = c.eyeColor ?? (c.accent?.b ?? '#4a3888');
  const irisHi = lighten(iris, 0.48);
  const irisDark = darken(iris, 0.35);
  const ink = '#140c1e';
  const spread = opts.eyeSpread ?? (side ? 0 : 4.2);
  const ey = hy + (opts.eyeY ?? 0);
  const exList = side ? [hx - (opts.sideEyeShift ?? 3.6)] : [hx - spread, hx + spread];
  const sc = opts.eyeScale ?? 1;

  for (let ei = 0; ei < exList.length; ei++) {
    const ex = exList[ei];
    const dir = side ? -1 : (ei === 0 ? -1 : 1);
    if (style === 'visor') {
      // 기계/골렘/살아있는 검 발광 바이저 눈
      if (side) {
        paint(img, N, box(ex - 2.6, ey - 1.5, ex + 1.8, ey + 1.8), tone('#120c20', '#1e1634', '#2c2448'), { flat: true });
        dot(img, N, ex - 0.8, ey + 0.1, 1.3 * sc, iris);
        dot(img, N, ex - 1.2, ey - 0.3, 0.65 * sc, '#ffffff');
      } else {
        paint(img, N, poly([[ex - 2.4 * dir, ey - 1.6], [ex + 2.2 * dir, ey - 0.8], [ex + 1.8 * dir, ey + 1.6], [ex - 2.0 * dir, ey + 1.2]]), tone('#120c20', '#1e1634', '#2c2448'), { flat: true });
        dot(img, N, ex, ey + 0.1, 1.25 * sc, iris);
        dot(img, N, ex - 0.5, ey - 0.4, 0.6 * sc, '#ffffff');
      }
    } else if (style === 'fierce') {
      // 드래곤·맹수·전설의 카리스마 넘치는 포켓몬 맹수 눈 (선명한 흰자 + 강렬한 홍채 + 반짝이!)
      const w = 2.8 * sc, h = 2.6 * sc;
      const pts = side
        ? [[ex - w, ey - h * 0.15], [ex + w * 0.75, ey - h * 0.95], [ex + w * 0.85, ey + h * 0.85], [ex - w * 0.7, ey + h * 0.8]]
        : [[ex - w * dir, ey - h * 0.95], [ex + w * 0.9 * dir, ey - h * 0.2], [ex + w * 0.75 * dir, ey + h * 0.85], [ex - w * 0.85 * dir, ey + h * 0.75]];
      paint(img, N, poly(pts), tone('#ffe898', '#ffffff', '#ffffff'), { flat: true });
      dot(img, N, ex + (side ? -0.3 : 0.15 * dir), ey + 0.15, 1.65 * sc, iris);
      dot(img, N, ex + (side ? -0.3 : 0.15 * dir), ey + 0.2, 0.85 * sc, ink);
      dot(img, N, ex - 0.8, ey - 0.65, 0.8 * sc, '#ffffff');
      if (side) seg(img, N, ex - w, ey - h * 0.25, ex + w * 0.85, ey - h * 1.05, ink);
      else seg(img, N, ex - w * dir, ey - h * 1.05, ex + w * dir, ey - h * 0.25, ink);
    } else if (style === 'sharp') {
      // 2·3단계 진화/조류/격투가의 생동감 넘치고 날렵한 눈
      const w = 2.5 * sc, h = 2.7 * sc;
      const pts = side
        ? [[ex - w * 0.9, ey - h * 0.35], [ex + w * 0.75, ey - h * 0.9], [ex + w * 0.75, ey + h * 0.88], [ex - w * 0.8, ey + h * 0.8]]
        : [[ex - w * dir, ey - h * 0.88], [ex + w * 0.88 * dir, ey - h * 0.32], [ex + w * 0.75 * dir, ey + h * 0.88], [ex - w * 0.82 * dir, ey + h * 0.8]];
      paint(img, N, poly(pts), tone('#e8f2fc', '#ffffff', '#ffffff'), { flat: true });
      dot(img, N, ex + (side ? -0.25 : 0.12 * dir), ey + 0.15, 1.65 * sc, irisDark);
      dot(img, N, ex + (side ? -0.25 : 0.12 * dir), ey + 0.45, 1.2 * sc, irisHi);
      dot(img, N, ex - 0.7, ey - 0.65, 0.82 * sc, '#ffffff');
      if (side) seg(img, N, ex - w * 0.9, ey - h * 0.45, ex + w * 0.8, ey - h * 0.95, ink);
      else seg(img, N, ex - w * dir, ey - h * 0.95, ex + w * 0.9 * dir, ey - h * 0.38, ink);
    } else if (style === 'mystic') {
      // 요정·신수·사슴·세이렌의 맑고 반짝이는 보석 눈 (큰 흰자 + 빛나는 홍채 + 쌍반짝이!)
      const rx = 2.4 * sc, ry = 2.8 * sc;
      paint(img, N, ell(ex, ey, rx, ry), tone('#e8f0ff', '#ffffff', '#ffffff'), { flat: true });
      paint(img, N, ell(ex + (side ? -0.2 : 0.15 * dir), ey + 0.25, rx * 0.76, ry * 0.76), tone(irisDark, iris, irisHi), { rim: false, inner: false, spec: false });
      dot(img, N, ex + (side ? -0.2 : 0.15 * dir), ey + 0.9, rx * 0.48, irisHi);
      dot(img, N, ex + (side ? -0.2 : 0.15 * dir), ey - 0.15, rx * 0.38, ink);
      dot(img, N, ex - 0.75, ey - 0.95, 0.95 * sc, '#ffffff');
      dot(img, N, ex + 0.7, ey + 0.95, 0.48 * sc, '#ffffff');
      seg(img, N, ex - rx * 0.9, ey - ry * 0.72, ex + rx * 0.85, ey - ry * 0.82, ink);
    } else {
      // 'cute': 포켓몬 4세대 스타일 초롱초롱 광택 눈
      const rx = (c.eyes === 'big' ? 2.5 : 2.0) * sc;
      const ry = (c.eyes === 'big' ? 2.9 : 2.6) * sc;
      paint(img, N, ell(ex, ey, rx, ry), tone(ink, ink, ink), { flat: true });
      dot(img, N, ex, ey + ry * 0.32, rx * 0.72, iris);
      dot(img, N, ex, ey + ry * 0.48, rx * 0.52, irisHi);
      dot(img, N, ex - rx * 0.32, ey - ry * 0.34, rx * 0.46, '#ffffff');
      if (N >= 48) dot(img, N, ex + rx * 0.34, ey + ry * 0.38, rx * 0.24, '#ffffff');
    }
  }

  // 볼터치는 cute / mystic 일 때만 (맹수/드래곤/골렘엔 없애서 멋지게!)
  if ((style === 'cute' || style === 'mystic') && opts.noBlush !== true) {
    const ch = c.cheeks ?? '#ff90aa';
    const bAlpha = style === 'mystic' ? 0.36 : 0.52;
    if (side) dot(img, N, hx - 1.4, ey + 3.4, 1.5, withAlpha(ch, bAlpha));
    else {
      dot(img, N, hx - spread - 2.2, ey + 3.2, 1.5, withAlpha(ch, bAlpha));
      dot(img, N, hx + spread + 2.2, ey + 3.2, 1.5, withAlpha(ch, bAlpha));
    }
  }

  // 입 / 부리 / 송곳니
  const mStyle = opts.mouth ?? c.mouth ?? (style === 'fierce' ? 'fangs' : style === 'visor' ? 'none' : 'cute');
  const mx = side ? hx - (opts.sideMouthShift ?? 6.2) : hx;
  const my = ey + (opts.mouthY ?? 4.0);
  if (mStyle === 'beak') {
    const beakPal = tone('#c47414', '#f6b834', '#fff098');
    if (side) {
      paint(img, N, poly([[mx + 1.5, my - 2.0], [mx - 4.5, my + 0.5], [mx + 1.5, my + 2.2]]), beakPal, { inner: true });
      seg(img, N, mx - 3.2, my + 0.4, mx + 1.0, my + 0.6, '#6a3808');
    } else {
      paint(img, N, poly([[mx - 2.6, my - 1.4], [mx + 2.6, my - 1.4], [mx, my + 3.0]]), beakPal, { inner: true });
      dot(img, N, mx - 0.6, my - 0.7, 0.6, '#fff8c8');
    }
  } else if (mStyle === 'fangs') {
    const w = side ? 3.2 : 3.6;
    seg(img, N, mx - w, my, mx + w, my, ink);
    if (f) {
      paint(img, N, ell(mx, my + 1.0, w * 0.75, 1.5), tone('#681828', '#c8344c', '#ff7080'), { flat: true });
    }
    // 하얀 송곳니 포인트
    dot(img, N, mx - w * 0.6, my + 0.9, 0.75, '#ffffff');
    if (!side) dot(img, N, mx + w * 0.6, my + 0.9, 0.75, '#ffffff');
  } else if (mStyle === 'smile') {
    const mc = darken(c.pal.d, 0.45);
    seg(img, N, mx - 3.6, my - 0.8, mx - 1.4, my + 1.2, mc);
    seg(img, N, mx - 1.4, my + 1.2, mx + 1.4, my + 1.2, mc);
    seg(img, N, mx + 1.4, my + 1.2, mx + 3.6, my - 0.8, mc);
  } else if (mStyle !== 'none') {
    // ω 귀여운 고양이/강아지 입
    const mc = '#5a2232';
    if (f) {
      paint(img, N, ell(mx, my + 0.6, 1.6, 1.4), tone('#8a283c', '#f07084', '#ffa4b0'), { flat: true });
    } else {
      seg(img, N, mx - 1.8, my, mx - 0.5, my + 0.9, mc);
      seg(img, N, mx - 0.5, my + 0.9, mx + 0.5, my, mc);
      seg(img, N, mx + 0.5, my, mx + 1.8, my + 0.9, mc);
    }
  }
}

// ── 귀 / 뿔 / 왕관 / 지느러미 / 버섯갓 장식 (0..64 좌표) ────────
function drawHeadgear(img, N, c, hx, hy, hr, view, f, opts = {}) {
  const a = normPal(c.accent ?? c.pal), pal = normPal(c.pal);
  const side = view === 'left';
  const shift = side ? (opts.sideShift ?? 2.5) : 0;
  const mir = (fn) => { fn(-1); if (!side) fn(1); };
  const earType = opts.ears ?? c.ears;
  if (!earType || earType === 'none') return;

  switch (earType) {
    case 'long':
      mir((s) => {
        const ex = hx + s * (hr * 0.52) + shift;
        paint(img, N, ell(ex + s * 1.4, hy - hr - 5.5, 3.0, 8.8, s * 0.18), pal);
        if (view !== 'up') paint(img, N, ell(ex + s * 1.4, hy - hr - 4.8, 1.4, 5.5, s * 0.18), c.earInner ?? '#ffb8cc', { rim: false, inner: false });
      });
      break;
    case 'pointy':
      mir((s) => {
        const ex = hx + s * (hr * 0.62) + shift;
        paint(img, N, poly([[ex - 3.6, hy - hr + 4.5], [ex + s * 2.4, hy - hr - 8.5], [ex + 3.6, hy - hr + 4.5]]), pal);
        if (view !== 'up') paint(img, N, poly([[ex - 1.8, hy - hr + 3.4], [ex + s * 1.6, hy - hr - 4.5], [ex + 1.8, hy - hr + 3.4]]), c.earInner ?? a.b, { rim: false, inner: false });
      });
      break;
    case 'floppy':
      mir((s) => {
        const ex = hx + s * (hr + 0.4) + shift;
        paint(img, N, ell(ex, hy - 0.5, 3.8, 7.6, s * -0.15), a);
        seg(img, N, ex, hy - 6.5, ex, hy + 5.0, a.d);
      });
      if (view !== 'up') {
        paint(img, N, cap(hx + shift, hy - hr + 1, hx + shift + 1.8, hy - hr - 5.5, 1.1, 0.9), P.bark.l1, { inner: false });
        paint(img, N, ell(hx + shift + 4.5, hy - hr - 6.2, 3.8, 2.2, -0.25), a);
        paint(img, N, ell(hx + shift - 2.6, hy - hr - 5.2, 3.0, 1.8, 0.3), a);
      }
      break;
    case 'leafantler':
      mir((s) => {
        const ex = hx + s * (hr + 0.6) + shift;
        paint(img, N, ell(ex, hy, 4.2, 8.6, s * -0.14), a);
        const ax = hx + s * 4.2 + shift, ay = hy - hr + 2;
        paint(img, N, cap(ax, ay, ax + s * 5.2, ay - 9.5, 1.6, 1.0), P.bark.l1);
        paint(img, N, ell(ax + s * 6.2, ay - 10.5, 4.4, 2.6, s * -0.2), a);
      });
      if (view !== 'up') paint(img, N, starShape(hx + shift, hy - hr - 2.2, 3.4), tone('#c88a18', '#ffe058', '#fffad0'));
      break;
    case 'forestcrown':
      mir((s) => {
        const ex = hx + s * (hr + 0.8) + shift;
        paint(img, N, ell(ex, hy + 1, 4.4, 9.2, s * -0.12), a);
        const ax = hx + s * 4.5 + shift, ay = hy - hr + 2;
        paint(img, N, chain([[ax, ay], [ax + s * 6, ay - 9], [ax + s * 10, ay - 12]], 1.9, 1.0), P.bark.l1);
        paint(img, N, cap(ax + s * 4.5, ay - 6.5, ax + s * 10.5, ay - 7.5, 1.4, 0.9), P.bark.l1);
        paint(img, N, ell(ax + s * 10, ay - 12.5, 4.8, 3.0, s * -0.2), a);
        paint(img, N, ell(ax + s * 11, ay - 7.5, 3.5, 2.2, 0), a);
      });
      paint(img, N, starShape(hx + shift, hy - hr - 4.5, 5.2), tone('#c88818', '#ffd848', '#fffad0'));
      break;
    case 'catdrop':
      mir((s) => {
        const ex = hx + s * (hr * 0.64) + shift;
        paint(img, N, poly([[ex - 4.0, hy - hr + 4.5], [ex + s * 1.4, hy - hr - 7.5], [ex + 4.0, hy - hr + 4.5]]), pal);
        if (view !== 'up') paint(img, N, poly([[ex - 2.0, hy - hr + 3.2], [ex + s * 1.0, hy - hr - 3.6], [ex + 2.0, hy - hr + 3.2]]), '#ffc4d8', { rim: false, inner: false });
        paint(img, N, ell(ex + s * 1.5, hy - hr - 8.2, 2.4, 2.8), a);
      });
      break;
    case 'wavecat':
      mir((s) => {
        const ex = hx + s * (hr * 0.66) + shift;
        paint(img, N, poly([[ex - 4.4, hy - hr + 5], [ex + s * 2.4, hy - hr - 8], [ex + 4.4, hy - hr + 5]]), pal);
        if (view !== 'up') paint(img, N, poly([[ex - 2.0, hy - hr + 3.5], [ex + s * 1.6, hy - hr - 3.8], [ex + 2.0, hy - hr + 3.5]]), '#a8f2ff', { rim: false, inner: false });
        paint(img, N, ell(ex + s * 2.8, hy - hr - 8.8, 3.0, 3.2), a);
      });
      if (view !== 'up') paint(img, N, ell(hx + shift, hy - hr + 2.4, 2.2, 2.8), tone('#1880c0', '#70ecff', '#ffffff'));
      break;
    case 'tidecrown':
      mir((s) => {
        const ex = hx + s * (hr * 0.7) + shift;
        paint(img, N, poly([[ex - 4.2, hy - hr + 5], [ex + s * 4.2, hy - hr - 9.5], [ex + 3.6, hy - hr + 4]]), pal);
        paint(img, N, poly([[ex + s * 1.0, hy - hr - 2], [ex + s * 7.2, hy - hr - 10], [ex + s * 4.5, hy - hr - 1]]), a);
      });
      paint(img, N, poly([[hx - 5 + shift, hy - hr + 2], [hx - 3.5 + shift, hy - hr - 6.5], [hx - 1 + shift, hy - hr + 1]]), a);
      paint(img, N, poly([[hx + 5 + shift, hy - hr + 2], [hx + 3.5 + shift, hy - hr - 6.5], [hx + 1 + shift, hy - hr + 1]]), a);
      paint(img, N, starShape(hx + shift, hy - hr - 5.0, 4.8), tone('#1888c8', '#98f4ff', '#ffffff'));
      break;
    case 'flamelong':
    case 'blazelong':
    case 'solarcrown': {
      const flick = f ? 1.6 : -1.4;
      const tall = earType === 'solarcrown' ? 11.5 : earType === 'blazelong' ? 10.0 : 9.2;
      mir((s) => {
        const ex = hx + s * (hr * 0.5) + shift;
        paint(img, N, ell(ex + s * 1.2, hy - hr - 2.5, 3.2, 6.8, s * 0.16), pal);
        if (view !== 'up') paint(img, N, ell(ex + s * 1.1, hy - hr - 2.2, 1.4, 4.2, s * 0.16), '#ffd0a8', { rim: false, inner: false });
        paint(img, N, poly([[ex - 3.6, hy - hr - 6.5], [ex + s * 2.2 + flick, hy - hr - 6.5 - tall], [ex + 3.8, hy - hr - 6.5]]), tone('#c83010', '#ff7820', '#ffe458'));
        paint(img, N, poly([[ex - 1.8, hy - hr - 6.8], [ex + s * 1.2 + flick * 0.5, hy - hr - 6.5 - tall * 0.68], [ex + 1.8, hy - hr - 6.8]]), tone('#ff9820', '#ffe858', '#fffbe0'), { inner: false });
      });
      if (earType === 'solarcrown') paint(img, N, starShape(hx + shift, hy - hr - 4.2, 5.2), tone('#d85810', '#ffe048', '#fffad0'));
      else if (earType === 'blazelong' && view !== 'up') paint(img, N, poly([[hx - 2.5 + shift, hy - hr + 3], [hx + shift, hy - hr - 3], [hx + 2.5 + shift, hy - hr + 3]]), tone('#e06818', '#ffd848', '#fff8b8'));
      break;
    }
    case 'round':
      mir((s) => {
        const ex = hx + s * (hr * 0.78) + shift;
        paint(img, N, ell(ex, hy - hr + 2.5, 4.4, 4.4), pal);
        if (view !== 'up') paint(img, N, ell(ex, hy - hr + 2.8, 2.2, 2.2), c.belly ?? a.l, { rim: false, inner: false });
      });
      break;
    case 'drop':
      mir((s) => {
        const ex = hx + s * (hr * 0.8) + shift;
        paint(img, N, any(ell(ex, hy - hr + 2, 3.8, 3.8), poly([[ex - 3.2, hy - hr + 1], [ex + s * 3.0, hy - hr - 8.5], [ex + 3.2, hy - hr + 1]])), a);
      });
      break;
    case 'fin':
      mir((s) => {
        const ex = hx + s * (hr * 0.86) + shift;
        paint(img, N, poly([[ex - s * 1.5, hy - 3], [ex + s * 7.5, hy - 7.5 + (f ? -1 : 1)], [ex + s * 5.2, hy + 2.5], [ex - s * 1.0, hy + 2.5]]), a);
        seg(img, N, ex, hy - 1, ex + s * 5.8, hy - 5.2, a.l);
      });
      // 중앙 등지느러미 볏
      paint(img, N, poly([[hx - 2.5 + shift, hy - hr + 2], [hx + shift + (side ? 4 : 0), hy - hr - 7.5], [hx + 3.5 + shift, hy - hr + 2]]), a);
      break;
    case 'antler':
      mir((s) => {
        const bx = hx + s * 4.0 + shift, by = hy - hr + 2.5;
        paint(img, N, chain([[bx, by], [bx + s * 4.5, by - 9.5], [bx + s * 8.5, by - 13.5]], 1.8, 1.0), P.bark.l1);
        paint(img, N, cap(bx + s * 3.5, by - 6.5, bx + s * 8.5, by - 7.5, 1.4, 0.9), P.bark.l1);
        paint(img, N, ell(bx + s * 8.5, by - 13.5, 3.6, 2.4), a);
      });
      break;
    case 'crest':
      for (const [dx, h] of [[-5, 7], [0, 11], [5, 7]]) {
        const x = hx + dx + shift;
        paint(img, N, poly([[x - 2.8, hy - hr + 3], [x + (f ? 1.2 : -1.0), hy - hr - h], [x + 2.8, hy - hr + 3]]), a);
      }
      break;
    case 'feather':
      for (const [dx, h, tilt] of [[-3.5, 7.5, -2.5], [0, 10.5, 0], [3.5, 7.5, 2.5]]) {
        const x = hx + dx + shift;
        paint(img, N, poly([[x - 2.2, hy - hr + 3], [x + tilt + (side ? 3 : 0), hy - hr - h], [x + 2.2, hy - hr + 3]]), a);
      }
      break;
    case 'antenna':
      mir((s) => {
        const bx = hx + s * 3.5 + shift;
        paint(img, N, chain([[bx, hy - hr + 2], [bx + s * 3.5, hy - hr - 6], [bx + s * 5.8, hy - hr - 9.5]], 1.1, 0.9), pal.d);
        paint(img, N, ell(bx + s * 6.0, hy - hr - 10.0, 2.6, 2.6), a);
        dot(img, N, bx + s * 5.5, hy - hr - 10.8, 0.9, '#fffce0');
      });
      break;
    case 'horn':
      mir((s) => {
        const bx = hx + s * (hr * 0.58) + shift;
        paint(img, N, poly([[bx - 2.8, hy - hr + 4], [bx + s * 5.2, hy - hr - 9.5], [bx + 2.8, hy - hr + 2.5]]), a);
      });
      if ((c.stage ?? 0) >= 2 || c.extras?.includes('stars')) {
        paint(img, N, starShape(hx + shift, hy - hr - 3.5, 4.2), a);
      }
      break;
    case 'cap': {
      // 버섯 갓 (정면·측면·뒷면 모두 풍성하고 도트 점무늬!)
      const cy = hy - hr * 0.45;
      const capRx = hr + 7.5, capRy = hr * 0.88 + 2.0;
      paint(img, N, ell(hx + shift * 0.4, cy, capRx, capRy), a);
      // 갓 아래 주름
      paint(img, N, ell(hx + shift * 0.4, cy + capRy * 0.55, capRx * 0.85, 2.8), tone(darken(c.belly, 0.25), c.belly, '#ffffff'), { rim: false });
      for (const [dx, dy, sr] of [[-7, -2.5, 2.4], [3.5, -4.2, 2.6], [8.5, 0.5, 2.0], [-1.5, 0.8, 2.2]]) {
        if (view === 'up' && dy > 0.2) continue;
        paint(img, N, ell(hx + dx + shift * 0.4, cy + dy, sr, sr * 0.78), '#fff8ee', { rim: false, inner: false });
      }
      break;
    }
    case 'lilypad': {
      const cy = hy - hr + 1.0;
      paint(img, N, ell(hx + shift * 0.4, cy, hr + 3.5, 4.4), a);
      seg(img, N, hx + shift * 0.4, cy, hx + hr + 2, cy - 2, a.d);
      paint(img, N, ell(hx - 3.5 + shift * 0.4, cy - 3.2, 3.6, 2.6), tone('#c84478', '#ff88b8', '#ffd8ea'));
      break;
    }
  }
}

// ── 꼬리 시스템 (0..64 좌표) ─────────────────────────────────
function drawTail(img, N, c, tx, ty, view, f, scale = 1) {
  const a = normPal(c.accent ?? c.pal), pal = normPal(c.pal);
  const tailType = c.tail;
  if (!tailType || tailType === 'none') return;
  const flick = f ? -2.2 : 1.5;
  const big = (c.bigTail || (c.stage ?? 0) >= 2 ? 1.25 : 1) * scale;
  const dir = view === 'up' ? 0.5 : 1; // 3/4 우측으로 뻗는 꼬리

  switch (tailType) {
    case 'fluffy':
      paint(img, N, chain([[tx, ty], [tx + 6 * big * dir, ty - 4 * big + flick], [tx + 10 * big * dir, ty - 11 * big + flick]], 3.6 * big, 5.2 * big), tone(darken(c.belly, 0.14), c.belly, '#ffffff'));
      if (c.bigTail) paint(img, N, chain([[tx + 1, ty - 1], [tx + 12 * big * dir, ty - 7 * big - flick * 0.5]], 3.2 * big, 4.4 * big), pal);
      break;
    case 'stub':
      paint(img, N, ell(tx + 3 * dir, ty + 1, 3.4 * big, 2.8 * big), pal);
      break;
    case 'leaf':
    case 'curlleaf':
    case 'starleaf':
      paint(img, N, chain([[tx, ty + 1], [tx + 6 * big * dir, ty - 3 * big], [tx + 9 * big * dir, ty - 10 * big + flick]], 1.8 * big, 1.3 * big), pal);
      paint(img, N, poly([
        [tx + 6 * big * dir, ty - 9 * big + flick],
        [tx + 14 * big * dir, ty - 16 * big + flick],
        [tx + 12 * big * dir, ty - 6 * big + flick],
      ]), a);
      if (tailType === 'starleaf') paint(img, N, starShape(tx + 13 * big * dir, ty - 15 * big + flick, 4.0 * big), tone('#c88818', '#ffe058', '#fffad0'));
      break;
    case 'flame':
    case 'flamepuff':
    case 'blazetail':
    case 'solartail': {
      const h = (tailType === 'solartail' ? 18 : tailType === 'blazetail' ? 15 : 13) * big;
      paint(img, N, chain([[tx, ty + 1], [tx + 6 * big * dir, ty - 2 * big], [tx + 9 * big * dir, ty - 6 * big]], 2.2 * big, 1.5 * big), pal);
      const fx = tx + 9 * big * dir, fy = ty - 6 * big;
      paint(img, N, poly([[fx - 4.5 * big, fy + 2], [fx + 3 * big + flick, fy - h], [fx + 6.5 * big, fy + 2]]), tone('#b82810', '#ff6818', '#ffb840'));
      paint(img, N, poly([[fx - 2.4 * big, fy + 1], [fx + 2 * big + flick * 0.5, fy - h * 0.68], [fx + 3.8 * big, fy + 1]]), tone('#ff9020', '#ffe452', '#fffce0'), { inner: false });
      if (tailType === 'solartail') paint(img, N, starShape(fx + 2 * big + flick * 0.4, fy - h * 0.78, 4.0 * big), tone('#d85810', '#ffe458', '#fffbe0'));
      break;
    }
    case 'watertail':
    case 'wavetail':
    case 'tidetail':
    case 'fin': {
      paint(img, N, chain([[tx, ty + 1], [tx + 7 * big * dir, ty - 2 * big], [tx + 10 * big * dir, ty - 10 * big + flick]], 2.2 * big, 1.4 * big), pal);
      const wx = tx + 10 * big * dir, wy = ty - 10 * big + flick;
      paint(img, N, poly([[wx - 2, wy + 2], [wx + 8 * big, wy - 7 * big], [wx + 3 * big, wy + 1], [wx + 9 * big, wy + 5 * big], [wx - 1, wy + 3]]), a);
      if (tailType === 'tidetail') paint(img, N, starShape(wx + 4 * big, wy - 3 * big, 3.6 * big), tone('#1888c8', '#98f4ff', '#ffffff'));
      break;
    }
    case 'feathers': {
      for (const [ang, len] of [[-0.65, 14], [-0.2, 16], [0.25, 13]]) {
        const ex = tx + Math.cos(ang) * len * big * dir;
        const ey = ty + Math.sin(ang) * len * big + flick * 0.6;
        paint(img, N, cap(tx, ty, ex, ey, 1.8 * big, 2.8 * big), a);
      }
      break;
    }
    case 'star': {
      paint(img, N, chain([[tx, ty + 1], [tx + 7 * big * dir, ty - 2 * big], [tx + 11 * big * dir, ty - 9 * big + flick]], 2.1 * big, 1.3 * big), pal);
      paint(img, N, starShape(tx + 12 * big * dir, ty - 10 * big + flick, 5.2 * big), a);
      break;
    }
    case 'glowbulb': {
      paint(img, N, chain([[tx, ty + 1], [tx + 6 * big * dir, ty - 3 * big]], 1.8 * big, 1.2 * big), pal);
      paint(img, N, ell(tx + 8.5 * big * dir, ty - 5 * big + flick * 0.5, 4.6 * big, 4.4 * big), tone('#d89c18', '#ffe860', '#fffce0'));
      dot(img, N, tx + 7.2 * big * dir, ty - 6.5 * big + flick * 0.5, 1.5, '#ffffff');
      break;
    }
  }
}

// ── 범용 날개/망토/별빛 오라 ─────────────────────────────────
function drawWings(img, N, c, bx, by, view, f, style = 'bat', span = 1) {
  const w = normPal(c.wingPal ?? c.accent ?? c.pal);
  const side = view === 'left';
  const flap = f ? -4.5 : 2.5;
  const S = span;

  if (style === 'clear') {
    const cPal = tone('#70b8dc', '#c4f0ff', '#ffffff');
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, ell(bx + s * 13 * S, by - 7 * S + flap * 0.7, 9.5 * S, 5.2 * S, s * -0.35), cPal, { alpha: 0.88 });
      paint(img, N, ell(bx + s * 10 * S, by + 1 * S + flap * 0.3, 6.8 * S, 4.0 * S, s * 0.25), cPal, { alpha: 0.85 });
      dot(img, N, bx + s * 14 * S, by - 8 * S + flap * 0.7, 1.4, '#ffffff');
    }
    return;
  }
  if (style === 'feather') {
    for (const s of side ? [1] : [-1, 1]) {
      // 다층 깃털 날개 (주깃 3갈래 + 밝은 덮깃)
      const tipX = bx + s * (24 * S), tipY = by - 14 * S + flap;
      paint(img, N, poly([
        [bx + s * 4, by - 4],
        [bx + s * 15 * S, by - 14 * S + flap * 0.6],
        [tipX, tipY],
        [bx + s * 22 * S, by - 4 * S + flap * 0.6],
        [bx + s * 18 * S, by + 2 * S + flap * 0.4],
        [bx + s * 13 * S, by + 6 * S],
        [bx + s * 5, by + 4],
      ]), w);
      // 깃털 갈래 밝은 강조선
      for (const [fx, fy] of [[20, -10], [19, -3], [15, 2]]) {
        seg(img, N, bx + s * 8 * S, by - 4, bx + s * fx * S, by + fy * S + flap * 0.5, w.d);
      }
      paint(img, N, poly([
        [bx + s * 5, by - 4],
        [bx + s * 16 * S, by - 12 * S + flap * 0.6],
        [bx + s * 18 * S, by - 5 * S + flap * 0.5],
        [bx + s * 7, by],
      ]), tone(w.b, w.l, lighten(w.l, 0.25)), { rim: false, inner: false });
    }
    return;
  }
  // 'bat' / 드래곤 박쥐형 막날개 (골격 + 발톱 + 부채꼴 막)
  const mem = normPal(c.accent ?? w);
  for (const s of side ? [1] : [-1, 1]) {
    const elbowX = bx + s * 14 * S, elbowY = by - 14 * S + flap * 0.7;
    const tipX = bx + s * 24 * S, tipY = by - 12 * S + flap;
    paint(img, N, poly([
      [bx + s * 4, by - 4],
      [elbowX, elbowY],
      [tipX, tipY],
      [bx + s * 20 * S, by + 1 * S + flap * 0.4],
      [bx + s * 14 * S, by - 1 * S + flap * 0.3],
      [bx + s * 11 * S, by + 6 * S],
      [bx + s * 4, by + 3],
    ]), mem);
    // 날개 뼈대 & 갈고리 발톱
    paint(img, N, chain([[bx + s * 4, by - 4], [elbowX, elbowY], [tipX, tipY]], 2.1, 1.1), w);
    seg(img, N, elbowX, elbowY, bx + s * 19 * S, by + flap * 0.4, w.d);
    seg(img, N, elbowX, elbowY, bx + s * 12 * S, by + 4 * S, w.d);
    paint(img, N, poly([[elbowX - s * 1, elbowY], [elbowX + s * 1.5, elbowY - 4.2], [elbowX + s * 2.5, elbowY + 0.5]]), '#fff4dc', { inner: false });
  }
}

function drawSparkles(img, N, c, f) {
  const ex = c.extras ?? [];
  if (!ex.includes('stars') && !ex.includes('glow')) return;
  const col = c.accent?.l ?? '#ffe868';
  const pts = ex.includes('stars')
    ? [[10, 14], [54, 18], [12, 42], [52, 44]]
    : [[11, 20], [53, 24]];
  for (let i = 0; i < pts.length; i++) {
    const [sx, sy] = pts[i];
    const on = (f + i) % 2 === 0;
    if (on) {
      dot(img, N, sx, sy, 1.3, '#ffffff');
      seg(img, N, sx - 2.4, sy, sx + 2.4, sy, col);
      seg(img, N, sx, sy - 2.4, sx, sy + 2.4, col);
    } else {
      dot(img, N, sx, sy, 0.9, col);
    }
  }
}

/** 종별 고유 실루엣 시그니처 (뒤쪽 레이어): 실루엣만 봐도 즉시 구분되는 상징 요소 */
function drawMotifBehind(img, N, c, view, f) {
  const m = c.motif;
  if (!m) return;
  const acc = normPal(c.accent ?? c.pal);
  const pal = normPal(c.pal);
  const bob = f ? -1.5 : 0.8;
  switch (m) {
    case 'halo': {
      // 신성한 성좌 후광 링 + 꼭짓점 별 4개
      paint(img, N, sub(ell(32, 27 + bob, 23, 21), ell(32, 27 + bob, 20.2, 18.2)), tone('#c88818', '#ffe458', '#fffce0'), { inner: false });
      for (const [ax, ay] of [[32, 6], [55, 27], [9, 27]]) paint(img, N, starShape(ax, ay + bob, 3.2), acc);
      break;
    }
    case 'crescent': {
      // 등 뒤 대형 초승달 (이클립사 · 달토끼 · 나이트메어킹)
      const moon = sub(ell(34, 26 + bob, 21, 21), ell(26, 23 + bob, 18, 18));
      paint(img, N, moon, tone(acc.d, acc.l, '#fff8e0'), { inner: false });
      break;
    }
    case 'petals': {
      // 등 뒤 화려하게 핀 6장 대형 꽃잎 화관 (꽃여왕 · 사쿠라야 · 벚꽃여우)
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + (f ? 0.08 : 0);
        paint(img, N, ell(32 + Math.cos(a) * 18, 29 + Math.sin(a) * 15 + bob, 7.2, 4.8, a), acc);
      }
      break;
    }
    case 'spikes': {
      // 등 뒤 솟구친 거대 자수정/바위 결정 5봉 (자수정거신 · 아메시온 · 산맥콩)
      for (const [dx, dy, h, w] of [[-18, 28, 15, 4.5], [-10, 18, 17, 5], [0, 14, 18, 5.2], [10, 18, 17, 5], [18, 28, 15, 4.5]]) {
        paint(img, N, poly([[32 + dx - w, dy + 10], [32 + dx + dx * 0.15, dy - h + bob], [32 + dx + w, dy + 10]]), acc);
      }
      break;
    }
    case 'flames': {
      // 어깨 뒤 물결치듯 자연스럽게 타오르는 불꽃 갈기 아우라
      const fl = f ? -2.2 : 1.8;
      for (const [dx, dy, h, curve] of [[-17, 34, 13, -4], [17, 34, 13, 4], [-11, 22, 11, -3], [11, 22, 11, 3]]) {
        paint(img, N, chain([[32 + dx, dy + 4], [32 + dx + curve * 0.5, dy - h * 0.45], [32 + dx + curve + fl * 0.6, dy - h]], 4.4, 1.3), tone('#c82c10', '#ff6e18', '#ffe458'));
        paint(img, N, chain([[32 + dx, dy + 2], [32 + dx + curve * 0.4 + fl * 0.3, dy - h * 0.65]], 2.4, 0.9), tone('#ff9820', '#ffe858', '#fffce0'), { inner: false });
      }
      break;
    }
    case 'bolts': {
      // 몸 양옆 뻗어나가는 번개 지그재그 가시 (플라즈마라이거 · 썬더만타 · 천둥양)
      const fl = f ? 2 : -1;
      for (const s of [-1, 1]) {
        paint(img, N, poly([
          [32 + s * 10, 30], [32 + s * 22, 16 + fl], [32 + s * 17, 26],
          [32 + s * 26, 22 - fl], [32 + s * 15, 36], [32 + s * 11, 34],
        ]), tone('#c89410', '#ffe840', '#ffffff'));
      }
      break;
    }
    case 'tails3': {
      // 화려하게 펼쳐진 구미호/다중 꼬리 부채 (천년구미신 · 불꽃여우 · 태풍여우 · 사쿠라폭스)
      const fl = f ? -2 : 2;
      for (const [ang, len] of [[-1.15, 22], [-0.7, 25], [-0.25, 24], [0.2, 22]]) {
        const tx = 36 + Math.cos(ang) * len, ty = 42 + Math.sin(ang) * len + fl * 0.5;
        paint(img, N, chain([[36, 42], [(36 + tx) * 0.5, (42 + ty) * 0.5 - 3], [tx, ty]], 3.6, 5.2), pal);
        paint(img, N, ell(tx, ty, 3.8, 3.8), acc, { rim: false, inner: false });
      }
      break;
    }
    case 'leaves': {
      // 등 뒤 울창한 나뭇가지 / 대나무 줄기 (숲거인 · 솔숲거인 · 벚차판다 · 천년왕벚록)
      for (const s of [-1, 1]) {
        paint(img, N, cap(32 + s * 8, 36, 32 + s * 21, 14 + bob, 2.2, 1.4), P.bark.l1);
        paint(img, N, ell(32 + s * 22, 13 + bob, 7.5, 5.2, s * -0.3), acc);
        paint(img, N, ell(32 + s * 17, 21 + bob, 5.8, 4.2, s * 0.2), acc);
      }
      break;
    }
    case 'anchor': {
      // 등 뒤 묵직한 강철 닻 / 대방패 (아이언노틸 · 파도기사)
      paint(img, N, box(29, 8 + bob, 35, 42), tone('#384458', '#7084a0', '#c0d4ec'));
      paint(img, N, box(22, 14 + bob, 42, 19 + bob), acc);
      paint(img, N, sub(ell(32, 10 + bob, 4.5, 4.5), ell(32, 10 + bob, 2.0, 2.0)), acc);
      break;
    }
    case 'bubbles': {
      // 주위에 떠다니는 진주 거품 3구 (산호방울 · 진주아기 · 거품문어)
      const bPal = tone('#48a8d8', '#b8f4ff', '#ffffff');
      for (const [bx, by, br] of [[11, 18 + bob, 4.2], [53, 22 - bob, 4.8], [13, 44 - bob, 3.2]]) {
        paint(img, N, ell(bx, by, br, br), bPal, { alpha: 0.85 });
        dot(img, N, bx - br * 0.35, by - br * 0.35, 1.1, '#ffffff');
      }
      break;
    }
    case 'lanterns': {
      // 양옆을 떠도는 신비한 여우불 / 도깨비불 2구
      const fl = f ? -2.5 : 2.0;
      for (const s of [-1, 1]) {
        const lx = 32 + s * 22, ly = 26 + (s < 0 ? fl : -fl);
        paint(img, N, any(ell(lx, ly, 4.2, 4.5), poly([[lx - 3, ly - 1], [lx, ly - 9], [lx + 3, ly - 1]])), acc);
        dot(img, N, lx, ly, 1.8, '#ffffff');
      }
      break;
    }
  }
}

function drawCapeBehind(img, N, c, bx, by, bw, bh, view, f) {
  const ex = c.extras ?? [];
  const hasCape = ex.includes('leafcape') || ex.includes('watercape') || ex.includes('flamecape');
  if (!hasCape) return;
  const a = normPal(c.accent ?? c.pal);
  const sway = f ? 2.0 : 0;
  const topY = by - bh + 2, botY = by + bh + 4 + sway;
  if (view === 'up') {
    paint(img, N, poly([[bx - bw - 3, topY], [bx + bw + 3, topY], [bx + bw + 5, botY - 2], [bx, botY + 3], [bx - bw - 5, botY - 2]]), a);
    paint(img, N, starShape(bx, by + 1, 4.2), tone('#d89820', '#ffe458', '#fffbe0'));
  } else if (view === 'down') {
    for (const s of [-1, 1]) {
      paint(img, N, poly([[bx + s * (bw - 3), topY], [bx + s * (bw + 7), botY], [bx + s * (bw - 2), botY - 1]]), a);
    }
  } else {
    paint(img, N, poly([[bx, topY], [bx + bw + 8 + sway, botY - 1], [bx + 3, botY]]), a);
  }
}

function drawCollarOrMane(img, N, c, cx, cy, w, view, f) {
  const ex = c.extras ?? [];
  const a = normPal(c.accent ?? c.pal);
  if (ex.includes('leafmane') || ex.includes('watermane') || ex.includes('flamemane') || ex.includes('mane')) {
    const mp = ex.includes('watermane')
      ? tone('#48a8d8', '#b8f4ff', '#ffffff')
      : ex.includes('mane') && !ex.includes('leafmane') && !ex.includes('flamemane')
        ? tone(darken(c.belly ?? '#fff4dc', 0.16), c.belly ?? '#fff4dc', '#ffffff')
        : a;
    const count = 5;
    for (let i = 0; i < count; i++) {
      const t = (i / (count - 1)) * 2 - 1;
      const mx = cx + t * w;
      const my = cy + (1 - Math.abs(t)) * 3.0;
      paint(img, N, poly([[mx - 3.6, my - 2.4], [mx, my + 5.2 + (f && i % 2 === 0 ? 1.2 : 0)], [mx + 3.6, my - 2.4]]), mp);
    }
  } else if (ex.includes('collar') && view !== 'up') {
    for (const t of [-0.7, 0, 0.7]) {
      paint(img, N, ell(cx + t * w, cy + (1 - Math.abs(t)) * 1.5, 3.8, 2.5), a);
    }
  }
}

function drawChestGem(img, N, c, cx, cy, view) {
  if (view === 'up') return;
  const ex = c.extras ?? [];
  if (ex.includes('glow') || (c.stage ?? 0) >= 2) {
    const g = normPal(c.accent ?? '#ffd858');
    paint(img, N, poly([[cx, cy - 3.2], [cx + 2.6, cy], [cx, cy + 3.2], [cx - 2.6, cy]]), tone(g.d, g.l, '#ffffff'));
    dot(img, N, cx - 0.6, cy - 1.0, 0.8, '#ffffff');
  }
}

// ── 자동 추론 (명시되지 않은 종의 기본 eyeStyle / bodyType) ────
export function inferEyeStyle(c) {
  if (c.eyeStyle) return c.eyeStyle;
  const bt = c.bodyType ?? 'cute';
  const st = c.stage ?? 0;
  if (bt === 'golem' || (bt === 'float' && c.subStyle === 'blade')) return 'visor';
  if (bt === 'dragon') return st === 0 ? 'sharp' : 'fierce';
  if (bt === 'avian') return c.subStyle === 'penguin' ? 'cute' : 'sharp';
  if (bt === 'biped') return c.subStyle === 'siren' ? 'mystic' : 'sharp';
  if (bt === 'quadruped') return st >= 2 ? 'fierce' : st === 1 ? 'sharp' : 'cute';
  if (bt === 'float') return 'mystic';
  if (bt === 'aquatic') return c.subStyle === 'fish' ? 'fierce' : st >= 2 ? 'sharp' : 'mystic';
  if (bt === 'cephalopod') return st >= 2 ? 'fierce' : 'cute';
  return st >= 2 ? 'sharp' : 'cute';
}

// ═══════════════════════════════════════════════════════════════
//  10대 골격 아키타입 × 26 세부 실루엣 렌더러 (0..64 설계 좌표)
// ═══════════════════════════════════════════════════════════════

// ── 1. DRAGON (wyvern / serpent / cosmic) ──────────────────────
function drawDragon(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff4dc', 0.16), c.belly ?? '#fff4dc', '#ffffff');
  const subS = c.subStyle ?? 'wyvern';
  const st = c.stage ?? 2;
  const sc = st === 0 ? 0.78 : st === 1 ? 0.90 : 1.0;
  const bob = f ? -1.5 : 0;
  const side = view === 'left';

  if (subS === 'serpent') {
    // 천공 청룡 / 심해룡 / 덩굴용: S자 굽이치는 동양 신룡 실루엣!
    const sway = f ? 2.5 : -1.5;
    const pts = side
      ? [[16, 20 + bob], [22, 32 + bob], [34, 38 + bob], [44, 28 + bob + sway], [54, 36 + bob], [58, 22 + bob - sway]]
      : view === 'up'
        ? [[34, 18 + bob], [44, 28 + bob], [24, 38 + bob + sway], [42, 48 + bob], [22, 54 + bob]]
        : [[28, 18 + bob], [18, 29 + bob], [40, 38 + bob + sway], [22, 48 + bob], [46, 52 + bob], [54, 40 + bob - sway]];
    // 등 지느러미 / 갈기
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i];
      paint(img, N, poly([[px - 3, py - 2], [px + (i % 2 ? 7 : -7), py - 9], [px + 3, py + 2]]), acc);
    }
    paint(img, N, chain(pts, 6.2 * sc, 2.2 * sc), pal);
    // 배 비늘 줄무늬
    if (view !== 'up') {
      paint(img, N, chain(pts.slice(0, -1).map(([x, y]) => [x, y + 2.2]), 3.2 * sc, 1.4 * sc), belPal, { inner: false });
    }
    // 꼬리 끝 별/지느러미
    const [tx, ty] = pts[pts.length - 1];
    paint(img, N, starShape(tx, ty - 2, 5.4 * sc), acc);
    // 용 머리 + 수염
    const [hx, hy] = pts[0];
    paint(img, N, ell(hx, hy, 8.2 * sc, 6.6 * sc), pal);
    if (!side && view !== 'up') {
      paint(img, N, ell(hx, hy + 2.8, 5.4 * sc, 3.6 * sc), pal, { inner: false });
      for (const s of [-1, 1]) {
        paint(img, N, chain([[hx + s * 6, hy + 2], [hx + s * 13, hy + 5 + sway * 0.4], [hx + s * 16, hy + 1]], 1.2, 0.7), acc.l, { inner: false });
      }
    } else if (side) {
      paint(img, N, ell(hx - 6.5 * sc, hy + 1.5, 4.8 * sc, 3.0 * sc), pal);
      paint(img, N, chain([[hx - 8, hy + 3], [hx - 14, hy + 7 + sway * 0.4]], 1.1, 0.7), acc.l, { inner: false });
    }
    drawHeadgear(img, N, c, hx, hy, 7 * sc, view, f);
    drawFace(img, N, c, hx + (side ? -1 : 0), hy, view, f, { eyeSpread: 4.0 * sc, sideEyeShift: 3.5, sideMouthShift: 7.5, mouth: 'fangs' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'wyvern' or 'cosmic' (솔라리온·이클립사·아스트랄드래곤·바하무트·와이번)
  const bx = side ? 34 : 33, by = 38 + bob;
  const hx = side ? 21 : 30, hy = 18 + bob;
  // 우주형이면 등 뒤 황금 성좌 링!
  if (subS === 'cosmic') {
    const ring = sub(ell(32, 30 + bob, 26, 22), ell(32, 30 + bob, 22.8, 18.8));
    paint(img, N, ring, tone('#b87818', '#ffd850', '#fff8c0'), { inner: false });
  }
  // 거대 드래곤 날개 (앞/뒤 모두 웅장하게!)
  if (view !== 'up') drawWings(img, N, c, bx, by - 6, view, f, subS === 'cosmic' ? 'feather' : 'bat', sc * (subS === 'cosmic' ? 1.15 : 1.05));
  // 강력한 드래곤 꼬리 (우하단에서 힘차게 뻗음)
  const tx = side ? bx + 10 : bx + 8, ty = by + 8;
  paint(img, N, chain([[tx, ty], [tx + 12 * sc, ty + 2], [tx + 18 * sc, ty - 8 + (f ? -2 : 2)]], 4.6 * sc, 1.8 * sc), pal);
  paint(img, N, starShape(tx + 19 * sc, ty - 9 + (f ? -2 : 2), 4.6 * sc), acc);
  // 뒷다리 & 근육질 몸통
  const stride = f ? 2.5 : -2.0;
  if (side) {
    paint(img, N, chain([[bx + 4, by + 6], [bx + 7 + stride, by + 16], [bx + 3 + stride, 57]], 4.2 * sc, 3.0 * sc), pal);
  } else {
    for (const s of [-1, 1]) {
      paint(img, N, ell(bx + s * 9 * sc, by + 11 * sc, 4.8 * sc, 6.4 * sc, s * 0.2), pal);
      paint(img, N, ell(bx + s * 10 * sc, 56.5, 4.8 * sc, 2.8 * sc), pal);
      // 발톱
      for (const cd of [-1.8, 0, 1.8]) dot(img, N, bx + s * 10 * sc + cd, 58.5, 1.0, '#fff6e0');
    }
  }
  // S자 드래곤 몸통 + 흉부
  paint(img, N, chain([[hx + (side ? 4 : 1), hy + 6], [bx - (side ? 3 : 1), by - 4], [bx, by + 8]], 5.5 * sc, 9.8 * sc), pal);
  // 배 비늘 플레이트
  if (view !== 'up') {
    const bellX = side ? bx - 5 * sc : bx - 1;
    paint(img, N, ell(bellX, by + 3 * sc, 6.6 * sc, 9.2 * sc), belPal, { inner: false });
    for (const sy of [-4, 0, 4, 8]) seg(img, N, bellX - 4.5 * sc, by + sy * sc, bellX + 4.5 * sc, by + sy * sc, darken(belPal.d, 0.25));
  } else {
    // 뒷모습 등뼈 돌기 + 날개 앞으로
    for (const sy of [-6, 0, 6]) paint(img, N, poly([[bx - 2, by + sy], [bx, by + sy - 5], [bx + 2, by + sy]]), acc);
    drawWings(img, N, c, bx, by - 6, view, f, subS === 'cosmic' ? 'feather' : 'bat', sc * (subS === 'cosmic' ? 1.15 : 1.05));
  }
  // 앞발(갈고리 팔)
  if (!side) {
    for (const s of [-1, 1]) {
      paint(img, N, chain([[bx + s * 7 * sc, by - 5], [bx + s * 13 * sc, by - 1 + (f ? -1 : 1)]], 2.8 * sc, 2.2 * sc), pal);
      dot(img, N, bx + s * 14.5 * sc, by + (f ? -1 : 1), 1.1, '#fff6e0');
    }
  } else {
    paint(img, N, chain([[bx - 6, by - 4], [bx - 13, by + 2 - stride * 0.4]], 2.8 * sc, 2.2 * sc), pal);
    paint(img, N, chain([[bx - 3, by + 8], [bx - 6 - stride, by + 16], [bx - 9 - stride, 57]], 4.0 * sc, 2.8 * sc), pal);
  }
  // 드래곤 머리 + 턱 주둥이 + 뿔
  const headX = view === 'up' ? hx + 3 : hx; // 뒷모습도 3/4 자연스러운 시선!
  paint(img, N, ell(headX, hy, 8.0 * sc, 6.8 * sc), pal);
  if (side) {
    paint(img, N, poly([[headX - 3, hy - 3], [headX - 13 * sc, hy + 1], [headX - 11 * sc, hy + 5], [headX - 2, hy + 5]]), pal);
  } else if (view === 'down') {
    paint(img, N, ell(headX - 1.2, hy + 3.2 * sc, 5.4 * sc, 3.6 * sc), pal, { inner: false });
  }
  drawHeadgear(img, N, c, headX, hy, 7.2 * sc, view, f);
  drawFace(img, N, c, headX - (side ? 1.5 : 0.8), hy - 0.5, view, f, { eyeSpread: 4.0 * sc, sideEyeShift: 3.0, sideMouthShift: 8.5, mouth: 'fangs' });
  drawChestGem(img, N, c, bx - (side ? 5 : 1), by - 5, view);
  drawSparkles(img, N, c, f);
}

// ── 2. QUADRUPED (canine / feline / deer / bear) ───────────────
function drawQuadruped(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff4dc', 0.14), c.belly ?? '#fff4dc', '#ffffff');
  const subS = c.subStyle ?? 'canine';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.82 : st === 1 ? 0.92 : 1.02;
  const bob = f ? -1.2 : 0;
  const stride = f ? 3.2 : -2.6;
  const side = view === 'left';
  const isDeer = subS === 'deer';
  const isBear = subS === 'bear';
  const isFeline = subS === 'feline';

  // 날개 있는 4족 (페가수스 / 솔스핑크스 / 바람여우)
  const hasWings = (c.extras ?? []).includes('wings') || (c.extras ?? []).includes('clearwings');
  const wingStyle = (c.extras ?? []).includes('clearwings') ? 'clear' : 'feather';

  if (view === 'up') {
    // ── 자연스러운 3/4 사선 뒷모습 (목 90도 꺾임 절대 없음!) ──
    if (hasWings) drawWings(img, N, c, 32, 30 + bob, 'up', f, wingStyle, sc * 0.95);
    // 앞쪽 어깨 & 머리 (자연스럽게 전방 우측을 바라보는 3/4 구도)
    const hx = 36, hy = (isDeer ? 17 : 21) + bob;
    const bx = 30, by = (isBear ? 39 : 38) + bob;
    // 앞다리
    paint(img, N, cap(bx + 9, by + 2, bx + 11, 56, 3.0 * sc, 2.4 * sc), pal);
    // 엉덩이~등 사선 몸통
    paint(img, N, chain([[bx - 6, by + 5], [bx + 3, by - 1], [hx - 2, hy + 8]], isBear ? 11.5 * sc : isDeer ? 7.6 * sc : 9.4 * sc, isDeer ? 5.2 * sc : 7.6 * sc), pal);
    // 뒷다리 2개
    paint(img, N, cap(bx - 10, by + 6, bx - 11, 57, isBear ? 4.8 * sc : 3.4 * sc, isBear ? 4.0 * sc : 2.6 * sc), pal);
    paint(img, N, cap(bx + 2, by + 8, bx + 3, 57, isBear ? 4.6 * sc : 3.4 * sc, isBear ? 3.8 * sc : 2.6 * sc), pal);
    // 머리 (사선 3/4)
    paint(img, N, ell(hx, hy, (isBear ? 9.5 : isDeer ? 6.8 : 8.2) * sc, (isBear ? 8.5 : 7.0) * sc), pal);
    drawHeadgear(img, N, c, hx, hy, 7.2 * sc, 'up', f);
    // 자랑스러운 꼬리 (뒷모습 앞 레이어에 휘날리게)
    drawTail(img, N, c, bx - 10, by + 3, 'up', f, sc);
    drawSparkles(img, N, c, f);
    return;
  }

  if (side) {
    // ── 측면 질주/보행 포즈 ──
    const by = (isDeer ? 36 : isBear ? 39 : 38) + bob;
    const bx = 35;
    const hx = isDeer ? 19 : 18, hy = (isDeer ? 17 : isBear ? 25 : 23) + bob;
    // 뒤편 다리 (어둡게)
    const dPal = tone(darken(pal.d, 0.2), pal.d, pal.b);
    paint(img, N, cap(bx - 8, by + 5, bx - 10 - stride, 57, isBear ? 4.2 : 2.8, isBear ? 3.4 : 2.1), dPal);
    paint(img, N, cap(bx + 10, by + 5, bx + 11 + stride, 57, isBear ? 4.4 : 3.0, isBear ? 3.4 : 2.1), dPal);
    drawTail(img, N, c, bx + 13, by - 1, 'left', f, sc);
    // 몸통 (수평 4족)
    paint(img, N, chain([[bx - 11, by], [bx, by + 1], [bx + 11, by]], isBear ? 10.5 * sc : isDeer ? 6.8 * sc : 8.2 * sc, isBear ? 10.0 * sc : isDeer ? 6.2 * sc : 7.4 * sc), pal);
    // 목
    paint(img, N, cap(bx - 10, by - 2, hx + 3, hy + 4, isDeer ? 4.2 * sc : 5.8 * sc, isDeer ? 3.4 * sc : 5.0 * sc), pal);
    // 배 털
    paint(img, N, ell(bx, by + 5.5, 9.5 * sc, 3.6 * sc), belPal, { inner: false });
    if (hasWings) drawWings(img, N, c, bx - 2, by - 6, 'left', f, wingStyle, sc);
    // 앞편 다리
    paint(img, N, cap(bx - 10, by + 4, bx - 12 + stride, 57.5, isBear ? 4.6 : 3.2, isBear ? 3.8 : 2.4), pal);
    paint(img, N, cap(bx + 8, by + 5, bx + 9 - stride, 57.5, isBear ? 4.8 : 3.4, isBear ? 3.8 : 2.4), pal);
    // 머리 + 주둥이
    const hr = (isBear ? 9.0 : isDeer ? 6.6 : 7.8) * sc;
    paint(img, N, ell(hx, hy, hr, hr * 0.9), pal);
    paint(img, N, ell(hx - hr * 0.85, hy + 2.2, isFeline ? 3.6 : 4.8, isBear ? 4.0 : 2.8), isBear ? belPal : pal);
    dot(img, N, hx - hr * 1.15, hy + 1.2, 1.3, '#221428'); // 코
    drawHeadgear(img, N, c, hx + 1, hy, hr, 'left', f);
    drawCollarOrMane(img, N, c, hx + 4, hy + 8, 5, 'left', f);
    drawFace(img, N, c, hx, hy - 0.5, 'left', f, { sideEyeShift: 3.4, sideMouthShift: 8.2 });
    drawSparkles(img, N, c, f);
    return;
  }

  // ── 정면 3/4 포켓몬 배틀 스탠스 (위풍당당한 4족 포즈!) ──
  const hx = 26, hy = (isDeer ? 17 : isBear ? 23 : 22) + bob;
  const chestX = 28, chestY = (isBear ? 39 : 38) + bob;
  const hipX = 41, hipY = (isBear ? 41 : 40) + bob;
  if (hasWings) drawWings(img, N, c, 34, 30 + bob, 'down', f, wingStyle, sc * 0.95);
  // 꼬리 (엉덩이 뒤로 힘차게 솟음)
  drawTail(img, N, c, hipX + 4, hipY - 3, 'down', f, sc);
  // 뒷다리 (우측 뒤로 버팀)
  const dPal = tone(darken(pal.d, 0.16), pal.d, pal.b);
  paint(img, N, cap(hipX + 2, hipY + 3, hipX + 6, 56, isBear ? 4.8 * sc : 3.4 * sc, isBear ? 3.8 * sc : 2.5 * sc), dPal);
  paint(img, N, ell(hipX + 6, 57, isBear ? 4.4 : 3.0, 2.2), dPal);
  // 엉덩이~흉부 3/4 사선 몸통
  paint(img, N, chain([[chestX, chestY], [hipX, hipY]], isBear ? 11.2 * sc : isDeer ? 7.2 * sc : 9.0 * sc, isBear ? 10.4 * sc : isDeer ? 6.6 * sc : 8.2 * sc), pal);
  // 목
  paint(img, N, cap(chestX - 1, chestY - 4, hx + 1, hy + 5, isDeer ? 4.2 * sc : 6.2 * sc, isDeer ? 3.4 * sc : 5.2 * sc), pal);
  // 가슴 털 / 배 무늬
  paint(img, N, ell(chestX - 2, chestY + 1, (isBear ? 7.8 : 5.6) * sc, (isBear ? 7.2 : 6.2) * sc), belPal, { inner: false });
  // 앞다리 2개 (근육질 상완 → 날렵한 발목 → 발바닥으로 자연스럽게!)
  const legW = isBear ? 4.8 * sc : isDeer ? 2.8 * sc : 3.8 * sc;
  paint(img, N, chain([[chestX - 7, chestY + 2], [chestX - 10, chestY + 11], [chestX - 10, 56.5 + (f ? -1 : 0)]], legW * 1.18, legW * 0.72), pal);
  paint(img, N, chain([[chestX + 5, chestY + 3], [chestX + 8, chestY + 11], [chestX + 7, 57 + (f ? 0 : -1)]], legW * 1.15, legW * 0.72), pal);
  // 발굽 / 발톱
  const pawC = isDeer ? '#2e2230' : '#fff6e4';
  paint(img, N, ell(chestX - 10.5, 57.5, legW * 0.95, 2.2), isDeer ? tone('#1c1420', '#382a42', '#5c4868') : pal);
  paint(img, N, ell(chestX + 7.5, 58, legW * 0.95, 2.2), isDeer ? tone('#1c1420', '#382a42', '#5c4868') : pal);
  if (!isDeer) { dot(img, N, chestX - 11.5, 58, 0.9, pawC); dot(img, N, chestX + 6.5, 58.5, 0.9, pawC); }
  // 목 갈기/칼라
  drawCollarOrMane(img, N, c, chestX - 2, chestY - 7, 7.5 * sc, 'down', f);
  // 머리 + 입체 주둥이
  const hr = (isBear ? 9.4 : isDeer ? 6.8 : 8.2) * sc;
  paint(img, N, ell(hx, hy, hr, hr * 0.92), pal);
  if (c.faceMask || isBear) paint(img, N, ell(hx - 1.2, hy + 2.6 * sc, hr * 0.62, hr * 0.48), belPal, { rim: false, inner: false });
  // 주둥이 코 포인트
  if (!isFeline) paint(img, N, ell(hx - 2.0, hy + 2.8 * sc, 3.6 * sc, 2.4 * sc), isBear ? belPal : pal, { inner: false });
  dot(img, N, hx - 2.4, hy + 1.8 * sc, 1.3, '#221428');
  drawHeadgear(img, N, c, hx, hy, hr, 'down', f);
  drawFace(img, N, c, hx - 0.8, hy - 0.8, 'down', f, { eyeSpread: 3.8 * sc, mouthY: 4.5 });
  // 몸 얼룩 무늬
  if ((c.extras ?? []).includes('spots')) {
    dot(img, N, hipX - 2, hipY - 3, 1.8, acc.b);
    dot(img, N, hipX + 3, hipY + 1, 1.5, acc.b);
  }
  drawSparkles(img, N, c, f);
}

// ── 3. AVIAN (raptor / owl / penguin / bat) ────────────────────
function drawAvian(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#ffffff', 0.14), c.belly ?? '#ffffff', '#ffffff');
  const subS = c.subStyle ?? 'raptor';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.80 : st === 1 ? 0.92 : 1.04;
  const bob = f ? -2.0 : 0;
  const side = view === 'left';

  if (subS === 'penguin') {
    // 펭귄: 턱시도 배 + 옆 지느러미 팔 + 물갈퀴 발 + 부리!
    const bx = 32, by = 37 + bob, hx = side ? 29 : 32, hy = 20 + bob;
    const flap = f ? -0.25 : 0.15;
    // 물갈퀴 발
    const footPal = tone('#c47414', '#f6b834', '#ffe880');
    if (side) {
      paint(img, N, ell(bx - 3, 57, 6.2, 2.6), footPal);
    } else {
      paint(img, N, ell(bx - 7, 57, 5.2, 2.5), footPal);
      paint(img, N, ell(bx + 7, 57, 5.2, 2.5), footPal);
    }
    // 통통한 펭귄 몸통
    paint(img, N, ell(bx, by, 12.2 * sc, 16.5 * sc), pal);
    if (view !== 'up') {
      paint(img, N, ell(side ? bx - 4 : bx, by + 2, (side ? 7.2 : 8.6) * sc, 13.0 * sc), belPal, { inner: false });
    }
    // 양옆 지느러미 플리퍼
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, ell(bx + s * (side ? 3 : 13.5 * sc), by + 1, 3.8 * sc, 10.5 * sc, s * (0.42 + flap)), pal);
    }
    // 머리 + 노란/오로라 왕관 깃털
    paint(img, N, ell(hx, hy, 9.4 * sc, 8.6 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? hx - 3 : hx, hy + 1.5, 6.8 * sc, 5.6 * sc), belPal, { rim: false, inner: false });
    if (st >= 1) {
      for (const s of [-1, 1]) paint(img, N, poly([[hx + s * 4, hy - 6], [hx + s * 11, hy - 11], [hx + s * 7, hy - 2]]), acc);
    }
    drawCollarOrMane(img, N, c, hx, hy + 8, 7, view, f);
    drawFace(img, N, c, hx, hy - 0.5, view, f, { mouth: 'beak', eyeSpread: 4.2 * sc, mouthY: 3.2 });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'bat') {
    // 박쥐: 좌우로 광활하게 뻗은 톱니 박쥐 날개 + 거대한 뾰족 귀!
    const bx = 32, by = 34 + bob;
    drawWings(img, N, c, bx, by - 2, view, f, 'bat', sc * 1.12);
    paint(img, N, ell(bx, by + 3, 7.6 * sc, 9.2 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 2 : bx, by + 4, 4.8 * sc, 6.2 * sc), belPal, { inner: false });
    // 박쥐 발
    for (const s of side ? [0] : [-4, 4]) paint(img, N, cap(bx + s, by + 11, bx + s * 1.3, by + 17, 1.5, 1.2), pal.d);
    const hx = side ? 28 : 32, hy = 22 + bob;
    paint(img, N, ell(hx, hy, 7.4 * sc, 6.8 * sc), pal);
    // 대형 뾰족 박쥐 귀
    for (const s of side ? [-1] : [-1, 1]) {
      const ex = hx + s * 5;
      paint(img, N, poly([[ex - 3.5, hy - 3], [ex + s * 5.5, hy - 16 * sc], [ex + 3.5, hy - 2]]), pal);
      if (view !== 'up') paint(img, N, poly([[ex - 1.8, hy - 3], [ex + s * 3.8, hy - 12 * sc], [ex + 1.8, hy - 2.5]]), acc, { rim: false, inner: false });
    }
    drawFace(img, N, c, hx, hy, view, f, { eyeStyle: 'fierce', mouth: 'fangs', eyeSpread: 3.6 });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'raptor' 또는 'owl' (매·봉황·올빼미·학·그리핀·알바트로스)
  const isOwl = subS === 'owl';
  const bx = 32, by = (isOwl ? 38 : 36) + bob;
  const hx = side ? 26 : 32, hy = (isOwl ? 22 : 19) + bob;
  // 꼬리 깃털
  if (view !== 'up') drawTail(img, N, c, side ? bx + 10 : bx + 6, by + 10, view, f, sc * 1.1);
  // 활짝 편 다층 깃털 날개!
  drawWings(img, N, c, bx, by - 4, view, f, 'feather', sc * (isOwl ? 0.98 : 1.12));
  // 발톱 + 깃털 허벅지 (다리가 막대처럼 보이지 않게!)
  const talPal = tone('#b86c14', '#f4b434', '#ffe888');
  if (side) {
    paint(img, N, ell(bx - 1, by + 11, 4.4 * sc, 4.2 * sc), pal);
    paint(img, N, cap(bx - 1, by + 13, bx - 3, 56.5, 2.0, 1.5), talPal);
    paint(img, N, cap(bx - 7, 56.5, bx + 2, 56.5, 1.7, 1.4), talPal);
  } else {
    for (const s of [-1, 1]) {
      paint(img, N, ell(bx + s * 5.2, by + 11, 4.0 * sc, 3.8 * sc), pal);
      paint(img, N, cap(bx + s * 5.2, by + 13, bx + s * 6, 56.5, 2.0, 1.5), talPal);
      for (const td of [-2.6, 0, 2.6]) seg(img, N, bx + s * 6, 56.5, bx + s * 6 + td, 59, talPal.d);
    }
  }
  // 새 몸통 & 가슴 깃털
  paint(img, N, ell(bx, by, (isOwl ? 11.2 : 9.6) * sc, (isOwl ? 13.5 : 12.4) * sc), pal);
  if (view !== 'up') {
    paint(img, N, ell(side ? bx - 4 : bx, by + 1, (isOwl ? 7.8 : 6.6) * sc, 9.6 * sc), belPal, { inner: false });
    if (isOwl) {
      // 올빼미 가슴 깃털 V 무늬
      for (const [dx, dy] of [[-3, -1], [3, -1], [0, 3], [-4, 5], [4, 5]]) {
        seg(img, N, bx + dx - 1.5, by + dy, bx + dx, by + dy + 1.8, pal.d);
        seg(img, N, bx + dx + 1.5, by + dy, bx + dx, by + dy + 1.8, pal.d);
      }
    }
  } else {
    drawTail(img, N, c, bx, by + 11, 'up', f, sc * 1.1);
  }
  // 머리 + 깃털 볏 / 올빼미 뿔깃
  const hr = (isOwl ? 9.6 : 7.6) * sc;
  paint(img, N, ell(hx, hy, hr, hr * 0.92), pal);
  if (isOwl && view !== 'up') {
    // 올빼미 얼굴 원반
    paint(img, N, ell(hx - (side ? 3 : 3.6), hy, 4.2 * sc, 4.2 * sc), belPal, { rim: false, inner: false });
    if (!side) paint(img, N, ell(hx + 3.6, hy, 4.2 * sc, 4.2 * sc), belPal, { rim: false, inner: false });
    // 올빼미 뿔깃털
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, poly([[hx + s * 4, hy - 5], [hx + s * 11, hy - 14], [hx + s * 8, hy - 2]]), acc);
    }
  } else {
    drawHeadgear(img, N, c, hx, hy, hr, view, f, { ears: c.ears === 'none' ? 'feather' : c.ears });
  }
  drawFace(img, N, c, hx, hy - 0.5, view, f, { mouth: 'beak', eyeSpread: isOwl ? 4.2 * sc : 3.6 * sc, eyeStyle: isOwl ? 'mystic' : 'sharp', mouthY: 3.0 });
  drawSparkles(img, N, c, f);
}

// ── 4. AQUATIC (dolphin / seahorse / manta / fish) ─────────────
function drawAquatic(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#eefaff', 0.14), c.belly ?? '#eefaff', '#ffffff');
  const subS = c.subStyle ?? 'dolphin';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.80 : st === 1 ? 0.92 : 1.04;
  const bob = f ? -2.2 : 0.8;
  const side = view === 'left';

  // 하단 물결 반짝임 링
  paint(img, N, ell(32, 57, 16 * sc, 3.0), tone('#2888b8', '#78e0ff', '#e0fcff'), { rim: false, inner: false, alpha: 0.65 });

  if (subS === 'seahorse') {
    // 진주 해마: S자 직립 해마 몸 + 나선 꼬리 + 긴 관형 주둥이 + 부채꼴 등지느러미!
    const sway = f ? 1.5 : -1.2;
    // 등 지느러미 (부채꼴)
    paint(img, N, poly([[36, 26 + bob], [50, 22 + bob + sway], [51, 35 + bob], [36, 38 + bob]]), acc);
    // S자 몸통 + 나선형 꼬리
    const pts = [[26, 20 + bob], [32, 29 + bob], [34, 41 + bob], [28, 50 + bob], [20, 49 + bob], [21, 44 + bob]];
    paint(img, N, chain(pts, 6.4 * sc, 2.4 * sc), pal);
    if (view !== 'up') {
      paint(img, N, ell(27, 34 + bob, 4.5 * sc, 8.2 * sc), belPal, { inner: false });
      for (const y of [-3, 0, 3]) seg(img, N, 24, 34 + bob + y, 30, 34 + bob + y, pal.d);
    }
    // 머리 + 관형 해마 주둥이 + 왕관 볏
    const hx = 26, hy = 18 + bob;
    paint(img, N, ell(hx, hy, 7.6 * sc, 6.8 * sc), pal);
    if (view !== 'up') {
      paint(img, N, cap(hx - 5, hy + 2, hx - 13 * sc, hy + 3.5, 2.5 * sc, 1.8 * sc), pal);
    }
    drawHeadgear(img, N, c, hx + 1, hy, 7.0 * sc, view, f, { ears: 'crest' });
    drawFace(img, N, c, hx, hy - 0.5, view, f, { sideEyeShift: 2.5, eyeSpread: 3.4, mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'manta') {
    // 심해 가오리 / 썬더 만타레이: 거대한 다이아몬드 날개 + 긴 채찍 꼬리!
    const by = 32 + bob;
    const flap = f ? -4.5 : 3.5;
    // 긴 채찍 꼬리
    paint(img, N, chain([[32, by + 8], [38, by + 18], [46 + flap * 0.5, by + 23]], 2.2, 0.9), pal);
    paint(img, N, starShape(47 + flap * 0.5, by + 23, 3.2), acc);
    // 다이아몬드 거대 가오리 날개
    if (side) {
      paint(img, N, poly([[12, by + 2], [32, by - 12 + flap], [52, by + 2], [32, by + 11]]), pal);
      paint(img, N, poly([[16, by + 3], [32, by + 10], [46, by + 3], [32, by + 1]]), belPal, { inner: false });
    } else {
      paint(img, N, poly([
        [32, by - 12 * sc],
        [32 - 26 * sc, by - 3 + flap],
        [32 - 14 * sc, by + 9],
        [32, by + 13 * sc],
        [32 + 14 * sc, by + 9],
        [32 + 26 * sc, by - 3 + flap],
      ]), pal);
      if (view !== 'up') {
        paint(img, N, poly([[32, by - 4], [20, by + 4], [32, by + 11], [44, by + 4]]), belPal, { inner: false });
        // 날개 위 발광/전기 무늬
        for (const s of [-1, 1]) {
          paint(img, N, ell(32 + s * 14 * sc, by - 2 + flap * 0.5, 4.2, 2.2, s * 0.3), acc, { rim: false, inner: false });
        }
      }
      // 머리 앞 만타 뿔지느러미
      for (const s of [-1, 1]) paint(img, N, poly([[32 + s * 4, by - 10], [32 + s * 8, by - 17], [32 + s * 1.5, by - 11]]), acc);
    }
    drawFace(img, N, c, side ? 22 : 32, by - 3, view, f, { eyeSpread: 5.5, eyeStyle: 'sharp', mouth: 'smile' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'fish') {
    // 심해 발광 아귀: 둥근 심해어 몸 + 머리 위 휘어진 발광 낚싯대 + 뾰족 이빨!
    const bx = 32, by = 36 + bob;
    // 등 발광 안테나 (아귀 낚싯대!)
    paint(img, N, chain([[bx - 2, by - 10], [bx - 8, by - 22], [bx - 16, by - 15 + (f ? -2 : 1)]], 1.6, 1.0), pal);
    paint(img, N, ell(bx - 16, by - 13 + (f ? -2 : 1), 4.2, 4.2), tone('#1898b8', '#68f4ff', '#ffffff'));
    // 지느러미 & 꼬리
    paint(img, N, poly([[bx + 10, by], [bx + 22, by - 10 + (f ? -2 : 2)], [bx + 18, by], [bx + 22, by + 10], [bx + 10, by + 4]]), acc);
    paint(img, N, ell(bx, by, 13.5 * sc, 11.5 * sc), pal);
    if (view !== 'up') {
      paint(img, N, ell(bx - 2, by + 4, 9.5 * sc, 6.2 * sc), belPal, { inner: false });
    }
    drawFace(img, N, c, side ? bx - 4 : bx - 1, by - 2, view, f, { eyeStyle: 'fierce', mouth: 'fangs', eyeSpread: 5.2, mouthY: 6.2 });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'dolphin' (돌고래 · 일각고래 · 산호리바이어 · 물보라)
  const bx = 32, by = 36 + bob;
  const tailFlick = f ? -3 : 2;
  // 유선형 아치형 고래/돌고래 몸통 + 초승달 꼬리
  const pts = side
    ? [[14, by - 3], [26, by - 7], [40, by - 3], [51, by + 5 + tailFlick * 0.5]]
    : [[24, by - 9], [32, by - 2], [42, by + 7], [51, by - 2 + tailFlick]];
  // 등지느러미
  paint(img, N, poly([[31, by - 9], [39, by - 20 * sc], [41, by - 5]]), acc);
  // 꼬리 지느러미 (초승달)
  const [tx, ty] = pts[pts.length - 1];
  paint(img, N, poly([[tx - 2, ty], [tx + 8, ty - 8 + tailFlick], [tx + 3, ty + 1], [tx + 9, ty + 7], [tx - 2, ty + 3]]), acc);
  paint(img, N, chain(pts, 8.6 * sc, 3.4 * sc), pal);
  if (view !== 'up') {
    paint(img, N, ell(side ? 26 : 29, by + 1, 9.2 * sc, 5.2 * sc, side ? -0.1 : 0.4), belPal, { inner: false });
  }
  // 가슴 지느러미 2개
  for (const s of side ? [-1] : [-1, 1]) {
    paint(img, N, poly([[28 + s * 4, by + 2], [28 + s * 14, by + 8 + (f ? -2 : 1)], [28 + s * 6, by + 9]]), acc);
  }
  // 돌고래 주둥이 + 일각고래 뿔
  const hx = side ? 17 : 24, hy = by - 8;
  paint(img, N, ell(hx, hy, 8.2 * sc, 7.0 * sc), pal);
  if (view !== 'up') paint(img, N, ell(hx - 6.8 * sc, hy + 2.2, 4.6 * sc, 2.5 * sc), pal, { inner: false });
  if (c.ears === 'horn') {
    // 일각고래 긴 나선 얼음/별빛 뿔!
    paint(img, N, poly([[hx - 2, hy - 5], [hx - 14 * sc, hy - 18 * sc], [hx + 2, hy - 6]]), acc);
  } else {
    drawHeadgear(img, N, c, hx + 1, hy, 7.0 * sc, view, f);
  }
  drawFace(img, N, c, hx - 1, hy - 0.5, view, f, { eyeSpread: 3.6, sideEyeShift: 2.8, mouth: 'smile' });
  drawSparkles(img, N, c, f);
}

// ── 5. CEPHALOPOD (octo / jelly) ───────────────────────────────
function drawCephalopod(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const subS = c.subStyle ?? 'octo';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.80 : st === 1 ? 0.92 : 1.04;
  const bob = f ? -2.0 : 0.5;
  const wave = f ? 2.5 : -2.2;

  if (subS === 'jelly') {
    // 발광 해파리: 돔형 갓 + 반짝이는 촉수 여러 줄!
    for (const dx of [-11, -5, 1, 7, 12]) {
      paint(img, N, chain([[32 + dx * 0.7, 34 + bob], [32 + dx + wave * 0.6, 45 + bob], [32 + dx - wave * 0.8, 56]], 1.9 * sc, 1.0), dx % 2 === 0 ? acc : pal);
    }
    paint(img, N, ell(32, 24 + bob, 16.5 * sc, 13.0 * sc), pal);
    // 갓 테두리 프릴
    for (const dx of [-12, -6, 0, 6, 12]) paint(img, N, ell(32 + dx * sc, 34 + bob, 4.2 * sc, 3.0 * sc), acc);
    paint(img, N, ell(27, 19 + bob, 5.5 * sc, 3.2 * sc, -0.3), lighten(pal.l, 0.3), { rim: false, inner: false });
    drawFace(img, N, c, 32, 26 + bob, view, f, { eyeSpread: 4.8 });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'octo': 거품문어 / 산호옥토 / 심해크라켄 — 6개 말린 촉수 + 돔형 문어 머리!
  const hy = 24 + bob;
  // 6개의 역동적으로 말린 촉수 (양옆 + 앞뒤)
  const tentAngles = [-20, -12, -4, 4, 12, 20];
  for (let i = 0; i < tentAngles.length; i++) {
    const dx = tentAngles[i] * sc;
    const curl = (i < 3 ? -1 : 1) * (4 + (i % 2) * 3);
    const w = (i % 2 === 0 ? wave : -wave);
    paint(img, N, chain([
      [32 + dx * 0.45, 36 + bob],
      [32 + dx * 0.95, 48 + bob + w * 0.4],
      [32 + dx + curl, 55 - Math.abs(i - 2.5) * 1.4],
      [32 + dx + curl * 1.35, 50 - Math.abs(i - 2.5) * 1.2 + w * 0.4],
    ], 3.4 * sc, 1.5 * sc), i % 2 === 0 ? pal : tone(darken(pal.d, 0.1), pal.b, pal.l));
    // 빨판 포인트
    dot(img, N, 32 + dx * 0.95, 51 + bob * 0.5, 1.2, acc.l);
  }
  // 풍성한 돔형 문어 머리
  paint(img, N, ell(32, hy, 13.5 * sc, 13.0 * sc), pal);
  paint(img, N, ell(32, hy + 11 * sc, 10.2 * sc, 6.2 * sc), pal, { inner: false });
  // 머리 위 왕관/산호 반점
  for (const [dx, dy, r] of [[-6, -6, 2.4], [5, -7, 2.8], [0, -10, 2.2]]) {
    paint(img, N, ell(32 + dx * sc, hy + dy * sc, r, r * 0.8), acc, { rim: false, inner: false });
  }
  if (st >= 2) paint(img, N, starShape(32, hy - 13 * sc, 4.6), acc);
  drawFace(img, N, c, 32, hy + 4.5, view, f, { eyeSpread: 5.0 * sc, mouth: st >= 2 ? 'fangs' : 'cute' });
  drawSparkles(img, N, c, f);
}

// ── 6. GOLEM (titan / crab / turtle / clock) ───────────────────
function drawGolem(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#e8e0ff', 0.16), c.belly ?? '#e8e0ff', '#ffffff');
  const subS = c.subStyle ?? 'titan';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.80 : st === 1 ? 0.92 : 1.04;
  const bob = f ? -1.4 : 0;
  const side = view === 'left';

  if (subS === 'crab') {
    // 게 / 전갈 / 집게갑주: 납작 단단한 등껍질 + 거대한 양 집게발 (전갈이면 꼬리 침!)
    const isScorp = (c.id ?? '').startsWith('sol_m2');
    const by = 40 + bob;
    // 전갈 꼬리
    if (isScorp) {
      paint(img, N, chain([[34, by - 4], [48, by - 12], [46, 16 + bob], [34, 14 + bob + (f ? -2 : 1)]], 4.2 * sc, 2.2 * sc), pal);
      paint(img, N, poly([[34, 14 + bob], [26, 17 + bob + (f ? -2 : 1)], [34, 19 + bob]]), acc);
    }
    // 옆 다리 3쌍
    for (const s of side ? [-1, 1] : [-1, 1]) {
      for (const [ox, oy] of [[10, 4], [13, 8], [9, 11]]) {
        paint(img, N, chain([[32 + s * ox * 0.7, by + oy * 0.5], [32 + s * (ox + 7) * sc, by + oy + (f ? -1 : 1)], [32 + s * (ox + 9) * sc, 56]], 1.8, 1.3), pal.d);
      }
    }
    // 거대 등껍질
    paint(img, N, ell(32, by - 2, 15.5 * sc, 11.2 * sc), pal);
    paint(img, N, poly([[32 - 14 * sc, by - 6], [32, by - 16 * sc], [32 + 14 * sc, by - 6], [32 + 10 * sc, by + 2], [32 - 10 * sc, by + 2]]), acc);
    if (view !== 'up') paint(img, N, ell(32, by + 3, 10.2 * sc, 5.4 * sc), belPal, { inner: false });
    // 거대한 두 집게발 (앞으로 힘차게 치켜듦!)
    const clLift = f ? -3 : 1;
    for (const s of side ? [-1] : [-1, 1]) {
      const cx = 32 + s * 17 * sc, cy = 27 + bob + clLift;
      paint(img, N, chain([[32 + s * 11 * sc, by - 1], [cx, cy + 5]], 3.2 * sc, 3.6 * sc), pal);
      paint(img, N, ell(cx, cy, 6.8 * sc, 6.2 * sc), acc);
      // 집게 가위 틈
      paint(img, N, poly([[cx, cy - 1], [cx - s * 4.5, cy - 8], [cx - s * 1, cy - 5]]), pal.d, { flat: true });
      paint(img, N, poly([[cx - s * 3, cy - 6], [cx + s * 5, cy - 9], [cx + s * 3, cy - 1]]), acc);
    }
    drawFace(img, N, c, 32, by - 1, view, f, { eyeSpread: 5.0 * sc, eyeStyle: 'sharp', mouth: 'fangs' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'turtle') {
    // 거북 / 암초거북 / 조개탑 / 황금풍뎅이: 거대한 돔형 갑옷 등껍질 + 4다리!
    const by = 41 + bob;
    const isScarab = (c.id ?? '').startsWith('sol_f2');
    // 등껍질 위 장식 (산호/이끼/태양구슬/진주)
    if (isScarab) {
      paint(img, N, ell(32, 16 + bob, 7.5 * sc, 7.5 * sc), tone('#c84010', '#ffd848', '#fffce0'));
    } else if ((c.extras ?? []).includes('moss')) {
      for (const [dx, dy, r] of [[-7, -14, 5], [0, -17, 6], [8, -13, 5]]) {
        paint(img, N, ell(32 + dx * sc, by + dy * sc, r * sc, r * 0.72 * sc), acc);
      }
    }
    // 4다리
    for (const s of side ? [-1, 1] : [-1, 1]) {
      paint(img, N, ell(32 + s * 12 * sc, 54 + (f && s < 0 ? -1.5 : 0), 4.8 * sc, 5.2 * sc), pal);
    }
    // 거대 돔 등껍질
    paint(img, N, ell(32 + (side ? 4 : 0), by - 3, 17.5 * sc, 13.5 * sc), acc);
    // 육각 등껍질 무늬 선
    seg(img, N, 20, by - 3, 44, by - 3, acc.d);
    seg(img, N, 26, by - 12, 24, by + 4, acc.d);
    seg(img, N, 38, by - 12, 40, by + 4, acc.d);
    // 등껍질 하단 테두리
    paint(img, N, ell(32 + (side ? 4 : 0), by + 6, 17.0 * sc, 4.2 * sc), belPal, { inner: false });
    // 앞으로 쭉 내민 거북 머리
    const hx = side ? 15 : 22, hy = by + 1;
    if (view !== 'up') {
      paint(img, N, ell(hx, hy, 7.8 * sc, 6.8 * sc), pal);
      drawFace(img, N, c, hx, hy - 0.5, view, f, { eyeSpread: 3.6, eyeStyle: st >= 2 ? 'sharp' : 'cute', mouth: 'smile' });
    }
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'clock') {
    // 시계골렘 / 크로노스기어: 등 뒤 거대한 황금 톱니바퀴 후광 + 시계 다이얼 몸통!
    const cx = 32, cy = 34 + bob;
    const rot = f ? 0.22 : 0;
    // 거대 톱니바퀴 링
    const ring = sub(ell(cx, cy - 2, 22 * sc, 22 * sc), ell(cx, cy - 2, 16.5 * sc, 16.5 * sc));
    paint(img, N, ring, acc);
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      paint(img, N, ell(cx + Math.cos(a) * 23 * sc, cy - 2 + Math.sin(a) * 23 * sc, 3.2 * sc, 3.2 * sc), acc);
    }
    // 몸통 (시계 문자판)
    paint(img, N, ell(cx, cy, 13.5 * sc, 14.0 * sc), pal);
    if (view !== 'up') {
      paint(img, N, ell(cx, cy + 1, 9.6 * sc, 9.6 * sc), belPal, { inner: false });
      // 시계 바늘 (눈 아래 중앙 다이얼에 깔끔히 배치)
      seg(img, N, cx, cy + 3, cx, cy - 1.5, '#2a2038');
      seg(img, N, cx, cy + 3, cx + 5.5, cy + 4 + (f ? 1.5 : -1.5), acc.d);
      dot(img, N, cx, cy + 3, 1.2, acc.d);
    }
    // 튼튼한 팔다리
    for (const s of [-1, 1]) {
      paint(img, N, ell(cx + s * 16 * sc, cy + 3 + (f ? -2 : 1), 4.6 * sc, 6.2 * sc), pal);
      paint(img, N, ell(cx + s * 8 * sc, 55, 4.8 * sc, 4.2 * sc), pal);
    }
    drawFace(img, N, c, cx, cy - 6, view, f, { eyeStyle: 'visor', eyeSpread: 4.6, mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'titan': 자수정 거신 / 오로라 타이탄 / 숲거인 / 바위거인 — 초광폭 어깨 + 거대 팔 + 발광 코어!
  const bx = 32, by = 34 + bob;
  if ((c.extras ?? []).includes('wings')) drawWings(img, N, c, bx, by - 4, view, f, 'bat', sc * 1.0);
  // 기둥 같은 굵은 두 다리
  const legOff = f ? 1.5 : 0;
  for (const s of side ? [-1, 1] : [-1, 1]) {
    const lx = bx + s * (side ? 5 : 9.5 * sc);
    paint(img, N, poly([[lx - 4.8 * sc, by + 8], [lx + 4.8 * sc, by + 8], [lx + 5.8 * sc, 58 - (s < 0 ? legOff : 0)], [lx - 5.8 * sc, 58 - (s < 0 ? legOff : 0)]]), pal);
  }
  // 역삼각형 초중장갑 상체
  paint(img, N, poly([
    [bx - 16 * sc, by - 12 * sc],
    [bx + 16 * sc, by - 12 * sc],
    [bx + 11 * sc, by + 11 * sc],
    [bx - 11 * sc, by + 11 * sc],
  ]), pal);
  // 어깨 거대 수정/바위 견갑
  for (const s of side ? [-1, 1] : [-1, 1]) {
    paint(img, N, poly([
      [bx + s * 10 * sc, by - 14 * sc],
      [bx + s * 22 * sc, by - 19 * sc],
      [bx + s * 22 * sc, by - 6 * sc],
      [bx + s * 12 * sc, by - 4 * sc],
    ]), acc);
    // 거대한 주먹 팔
    const armY = by + 6 + (s < 0 ? (f ? -3 : 1) : (f ? 1 : -3));
    paint(img, N, chain([[bx + s * 17 * sc, by - 7 * sc], [bx + s * 21 * sc, armY]], 4.4 * sc, 6.0 * sc), pal);
    paint(img, N, ell(bx + s * 21 * sc, armY + 3, 6.2 * sc, 5.6 * sc), acc);
  }
  // 가슴 발광 코어 (크리스탈 다이아몬드)
  if (view !== 'up') {
    paint(img, N, poly([[bx, by - 5], [bx + 6 * sc, by + 1], [bx, by + 7], [bx - 6 * sc, by + 1]]), tone(acc.d, acc.l, '#ffffff'));
  }
  // 투구/갑주 머리
  const hx = bx, hy = by - 15 * sc;
  paint(img, N, poly([[hx - 8 * sc, hy - 5], [hx, hy - 11 * sc], [hx + 8 * sc, hy - 5], [hx + 7 * sc, hy + 6], [hx - 7 * sc, hy + 6]]), pal);
  drawHeadgear(img, N, c, hx, hy, 7.5 * sc, view, f);
  drawFace(img, N, c, hx, hy + 0.5, view, f, { eyeStyle: 'visor', eyeSpread: 3.8 * sc, mouth: 'none' });
  drawSparkles(img, N, c, f);
}

// ── 7. BIPED (warrior / siren / rabbit) ────────────────────────
function drawBiped(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff8f0', 0.14), c.belly ?? '#fff8f0', '#ffffff');
  const subS = c.subStyle ?? 'warrior';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.82 : st === 1 ? 0.92 : 1.02;
  const bob = f ? -1.5 : 0;
  const side = view === 'left';

  if (subS === 'siren') {
    // 코랄리아 · 사쿠라야 · 세이렌 · 꽃여왕 · 빙결발키리: 우아한 드레스/인어 실루엣 + 리본 날개!
    const bx = 32, by = 37 + bob, hx = 32, hy = 18 + bob;
    const sway = f ? 2.2 : -1.8;
    if ((c.extras ?? []).includes('wings') || (c.extras ?? []).includes('clearwings')) {
      drawWings(img, N, c, bx, by - 6, view, f, (c.extras ?? []).includes('clearwings') ? 'clear' : 'feather', sc * 1.02);
    }
    // 흐르는 리본 스카프
    for (const s of [-1, 1]) {
      paint(img, N, chain([[bx + s * 6, by - 8], [bx + s * 17, by - 12 + sway], [bx + s * 22, by - 2 - sway]], 2.6, 1.5), acc);
    }
    // 우아한 드레스/인어꼬리 하체
    paint(img, N, poly([
      [bx - 6 * sc, by - 9 * sc],
      [bx + 6 * sc, by - 9 * sc],
      [bx + 15 * sc + sway * 0.4, 57],
      [bx, 59],
      [bx - 15 * sc + sway * 0.4, 57],
    ]), pal);
    // 드레스 앞면 밝은 패널 + 꽃잎/파도 장식
    if (view !== 'up') {
      paint(img, N, poly([[bx - 4 * sc, by - 8], [bx + 4 * sc, by - 8], [bx + 8 * sc, 56], [bx - 8 * sc, 56]]), belPal, { inner: false });
      paint(img, N, poly([[bx - 12 * sc, 48], [bx, 42], [bx + 12 * sc, 48], [bx, 53]]), acc, { inner: false });
    }
    // 우아한 양팔
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, chain([[bx + s * 6, by - 7], [bx + s * 13, by + 1 + (f ? -2 : 1)]], 2.2, 1.8), belPal);
    }
    // 머리 + 우아한 긴 머리카락/왕관
    paint(img, N, ell(hx, hy, 8.2 * sc, 7.6 * sc), pal);
    if (view !== 'up') paint(img, N, ell(hx, hy + 1.5, 6.2 * sc, 5.4 * sc), belPal, { rim: false, inner: false });
    drawHeadgear(img, N, c, hx, hy, 7.8 * sc, view, f);
    drawFace(img, N, c, hx, hy + 0.5, view, f, { eyeStyle: 'mystic', eyeSpread: 3.6 * sc });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'rabbit') {
    // 모락 2/3 · 달토끼 · 벚떡마도사 · 사막캥거루: 긴 직립 귀 + 강한 뒷다리 도약 포즈!
    const bx = 32, by = 38 + bob, hx = side ? 28 : 32, hy = 22 + bob;
    drawCapeBehind(img, N, c, bx, by, 9 * sc, 11 * sc, view, f);
    if (view !== 'up') drawTail(img, N, c, bx + 9, by + 7, view, f, sc);
    // 강력한 도약 뒷다리
    for (const s of side ? [-1, 1] : [-1, 1]) {
      const lx = bx + s * (side ? 4 : 7.5 * sc);
      paint(img, N, ell(lx, by + 9, 4.4 * sc, 6.4 * sc, s * 0.2), pal);
      paint(img, N, ell(lx + (side ? -3 : s * 2), 57 + (f && s < 0 ? -2 : 0), 5.4 * sc, 2.8 * sc), pal);
    }
    // 날렵한 상체
    paint(img, N, ell(bx, by, 8.4 * sc, 11.0 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 1, 5.4 * sc, 8.2 * sc), belPal, { inner: false });
    if (view === 'up') drawTail(img, N, c, bx, by + 8, 'up', f, sc);
    // 역동적 앞팔
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, chain([[bx + s * 7, by - 4], [bx + s * 13, by + 2 + (f ? -3 : 1)]], 2.4, 2.0), pal);
    }
    drawCollarOrMane(img, N, c, bx, by - 8, 7 * sc, view, f);
    paint(img, N, ell(hx, hy, 8.2 * sc, 7.6 * sc), pal);
    drawHeadgear(img, N, c, hx, hy, 7.6 * sc, view, f, { ears: c.ears === 'none' ? 'long' : c.ears });
    drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 3.8 * sc });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'warrior': 벚잎무사 / 화풍검성 / 아누비스솔라 / 사막권사 / 태양투신 — 무사·격투가 영웅 포즈!
  const bx = 32, by = 36 + bob, hx = side ? 29 : 32, hy = 18 + bob;
  const isBlade = (c.id ?? '').startsWith('sol_g2');
  const stride = f ? 2.5 : -1.5;
  drawCapeBehind(img, N, c, bx, by, 9 * sc, 11 * sc, view, f);
  if (view !== 'up') drawTail(img, N, c, bx + 9, by + 8, view, f, sc);
  // 와이드 무술 다리 자세
  for (const s of side ? [-1, 1] : [-1, 1]) {
    const lx = bx + s * (side ? 5 + stride * 0.5 : 7.5 * sc);
    paint(img, N, chain([[bx + s * 4, by + 7], [lx, by + 14], [lx + s * 2, 57]], 3.6 * sc, 2.8 * sc), pal);
    paint(img, N, ell(lx + s * 2, 57.5, 4.2 * sc, 2.2 * sc), acc);
  }
  // 역삼각형 무사 몸통 + 허리띠
  paint(img, N, poly([[bx - 9 * sc, by - 9 * sc], [bx + 9 * sc, by - 9 * sc], [bx + 6 * sc, by + 9 * sc], [bx - 6 * sc, by + 9 * sc]]), pal);
  if (view !== 'up') {
    paint(img, N, poly([[bx - 5 * sc, by - 8], [bx + 5 * sc, by - 8], [bx + 3.5 * sc, by + 6], [bx - 3.5 * sc, by + 6]]), belPal, { inner: false });
  }
  paint(img, N, box(bx - 7.5 * sc, by + 3, bx + 7.5 * sc, by + 6.5), acc);
  if (view === 'up') drawTail(img, N, c, bx, by + 9, 'up', f, sc);
  // 전투 팔 + 무기(벚꽃 검 / 황금 지팡이 / 격투 글러브)
  const punch = f ? -3.0 : 1.0;
  for (const s of side ? [-1] : [-1, 1]) {
    const ax = bx + s * 15 * sc, ay = by - 1 + (s < 0 ? punch : -punch * 0.5);
    paint(img, N, chain([[bx + s * 8 * sc, by - 7], [ax, ay]], 2.8 * sc, 2.6 * sc), pal);
    if (isBlade && s === 1) {
      // 벚꽃 카타나 검날!
      paint(img, N, poly([[ax, ay], [ax + 12, ay - 16], [ax + 14, ay - 13], [ax + 2, ay + 2]]), tone('#c84878', '#ffd0e4', '#ffffff'));
    } else {
      // 권법 글러브 / 황금 팔찌
      paint(img, N, ell(ax, ay, 4.2 * sc, 3.8 * sc), acc);
    }
  }
  drawCollarOrMane(img, N, c, bx, by - 9, 8 * sc, view, f);
  paint(img, N, ell(hx, hy, 8.0 * sc, 7.6 * sc), pal);
  drawHeadgear(img, N, c, hx, hy, 7.6 * sc, view, f);
  drawFace(img, N, c, hx, hy, view, f, { eyeStyle: 'sharp', eyeSpread: 3.8 * sc, mouth: st >= 2 ? 'fangs' : 'cute' });
  drawSparkles(img, N, c, f);
}

// ── 8. FLOAT (blade / butterfly / crystal / lantern / seraph) ───
function drawFloat(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#ffffff', 0.14), c.belly ?? '#ffffff', '#ffffff');
  const subS = c.subStyle ?? 'crystal';
  const st = c.stage ?? 1;
  const sc = st === 0 ? 0.80 : st === 1 ? 0.92 : 1.04;
  const hover = f ? -3.0 : 1.0;
  const side = view === 'left';

  if (subS === 'blade') {
    // 에테르단검 / 성좌장검 / 아스트랄성검 (킬가르도 스타일 살아있는 성검!)
    const cx = 32, cy = 32 + hover;
    // 떠다니는 영혼 리본/오라
    for (const s of [-1, 1]) {
      paint(img, N, chain([[cx + s * 6, cy - 11], [cx + s * 18, cy - 6 + (f ? -3 : 2)], [cx + s * 22, cy + 8]], 2.8 * sc, 1.4), acc);
    }
    // 칼날 (양날 강철 크리스탈 검신)
    const bw = (st === 0 ? 5.2 : st === 1 ? 6.6 : 8.0) * sc;
    const bh = (st === 0 ? 22 : st === 1 ? 26 : 30) * sc;
    paint(img, N, poly([[cx - bw, cy - 8], [cx + bw, cy - 8], [cx + bw * 0.72, cy + bh * 0.52], [cx, cy + bh * 0.88], [cx - bw * 0.72, cy + bh * 0.52]]), pal);
    // 칼날 중앙 능선 하이라이트
    paint(img, N, poly([[cx - 1.4, cy - 6], [cx + 1.4, cy - 6], [cx, cy + bh * 0.72]]), lighten(pal.l, 0.35), { rim: false, inner: false });
    // 날개 달린 크로스가드 (검 코등이)
    paint(img, N, poly([
      [cx - 16 * sc, cy - 13],
      [cx - 6 * sc, cy - 6],
      [cx + 6 * sc, cy - 6],
      [cx + 16 * sc, cy - 13],
      [cx + 12 * sc, cy - 4],
      [cx - 12 * sc, cy - 4],
    ]), acc);
    // 검 자루 & 폼멜 보석
    paint(img, N, box(cx - 2.6, cy - 22 * sc, cx + 2.6, cy - 8), tone('#2c2440', '#504470', '#8474a8'));
    paint(img, N, starShape(cx, cy - 23 * sc, 4.6 * sc), acc);
    // 크로스가드 중앙 발광하는 살아있는 외눈!
    if (view !== 'up') {
      paint(img, N, ell(cx, cy - 9, 4.4 * sc, 3.8 * sc), tone('#120c20', '#1e1634', '#2c2448'), { flat: true });
      dot(img, N, cx, cy - 9, 2.2 * sc, c.eyeColor ?? '#ffe458');
      dot(img, N, cx - 0.8, cy - 9.8, 0.9, '#ffffff');
    }
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'butterfly') {
    // 벚꽃나방 / 무지개나비 / 반딧불 / 방울꽃 요정: 거대 4장 화려한 나비날개!
    const cx = 32, cy = 34 + hover;
    const flap = f ? -4.5 : 3.0;
    const wPal = normPal(c.wingPal ?? pal);
    // 4장 대칭 나비 날개 (윗날개 크게 + 아랫날개 둥글게 + 눈알무늬!)
    for (const s of side ? [1] : [-1, 1]) {
      paint(img, N, ell(cx + s * 15 * sc, cy - 7 + flap, 12.5 * sc, 9.2 * sc, s * -0.35), wPal);
      paint(img, N, ell(cx + s * 12 * sc, cy + 7 - flap * 0.4, 9.2 * sc, 7.6 * sc, s * 0.25), wPal);
      // 날개 안쪽 무늬(아이스팟)
      paint(img, N, ell(cx + s * 16 * sc, cy - 7 + flap, 5.2 * sc, 4.0 * sc), acc, { rim: false, inner: false });
      dot(img, N, cx + s * 17 * sc, cy - 8 + flap, 1.8, '#ffffff');
      paint(img, N, ell(cx + s * 12 * sc, cy + 7 - flap * 0.4, 3.8 * sc, 3.2 * sc), belPal, { rim: false, inner: false });
    }
    // 가냘픈 요정/나비 몸통 + 머리
    paint(img, N, ell(cx, cy + 5, 5.6 * sc, 8.8 * sc), pal);
    if (view !== 'up') paint(img, N, ell(cx, cy + 5, 3.4 * sc, 6.2 * sc), belPal, { inner: false });
    paint(img, N, ell(cx, cy - 7, 7.2 * sc, 6.6 * sc), pal);
    drawHeadgear(img, N, c, cx, cy - 7, 6.6 * sc, view, f, { ears: 'antenna' });
    drawFace(img, N, c, cx, cy - 7, view, f, { eyeSpread: 3.4, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'lantern') {
    // 초롱이 / 등불령 (샹델라 스타일 부유 등불 정령!)
    const cx = 32, cy = 34 + hover;
    // 머리 위 불꽃 고리
    paint(img, N, poly([[cx - 5, cy - 12], [cx + (f ? 2 : -2), cy - 26 * sc], [cx + 5, cy - 12]]), tone('#d03810', '#ff8020', '#ffe860'));
    // 양옆 유령 팔
    for (const s of [-1, 1]) {
      paint(img, N, chain([[cx + s * 10, cy - 2], [cx + s * 19, cy - 8 + (f ? -3 : 2)], [cx + s * 22, cy - 2]], 2.2, 1.4), acc);
    }
    // 등불 윗갓 + 유리 몸통 + 아랫받침
    paint(img, N, ell(cx, cy, 11.5 * sc, 12.5 * sc), tone('#e09820', '#ffe470', '#fffce0'));
    paint(img, N, poly([[cx - 13 * sc, cy - 9], [cx, cy - 16 * sc], [cx + 13 * sc, cy - 9]]), pal);
    paint(img, N, poly([[cx - 9 * sc, cy + 10], [cx + 9 * sc, cy + 10], [cx, cy + 17 * sc]]), pal);
    drawFace(img, N, c, cx, cy, view, f, { eyeStyle: 'mystic', eyeSpread: 4.4 });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'seraph') {
    // 아스트랄 세라핌 / 천체 천사 / 몽실천사: 황금 후광 + 4장 천사 날개 + 성좌 리본!
    const cx = 32, cy = 33 + hover;
    // 머리 위 떠 있는 황금 후광 링
    paint(img, N, sub(ell(cx, 10 + hover, 10.5 * sc, 3.2), ell(cx, 10 + hover, 7.5 * sc, 1.4)), tone('#c88818', '#ffe458', '#fffce0'), { inner: false });
    drawWings(img, N, c, cx, cy - 4, view, f, 'feather', sc * 1.1);
    drawWings(img, N, c, cx, cy + 5, view, f, 'clear', sc * 0.85);
    // 천사 로브 몸통
    paint(img, N, poly([[cx - 6, cy - 4], [cx + 6, cy - 4], [cx + 11, cy + 19], [cx, cy + 23], [cx - 11, cy + 19]]), pal);
    if (view !== 'up') paint(img, N, poly([[cx - 4, cy - 2], [cx + 4, cy - 2], [cx + 6, cy + 18], [cx - 6, cy + 18]]), belPal, { inner: false });
    paint(img, N, ell(cx, cy - 10, 7.6 * sc, 7.2 * sc), pal);
    drawFace(img, N, c, cx, cy - 10, view, f, { eyeStyle: 'mystic', eyeSpread: 3.6 });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'crystal': 프리즘 / 펄서 드론 / 별사탕 / 유성 — 다면체 결정 + 공전 위성 링!
  const cx = 32, cy = 33 + hover;
  const orbAng = f ? 0.55 : 0;
  // 공전 궤도 링 + 위성 수정 3개
  paint(img, N, sub(ell(cx, cy, 23 * sc, 10 * sc, -0.25), ell(cx, cy, 20.5 * sc, 8.0 * sc, -0.25)), acc, { inner: false });
  for (let i = 0; i < 3; i++) {
    const a = orbAng + (i * Math.PI * 2) / 3;
    const ox = cx + Math.cos(a) * 22 * sc, oy = cy + Math.sin(a) * 9 * sc;
    paint(img, N, starShape(ox, oy, 3.8 * sc), i === 0 ? tone('#c88818', '#ffe458', '#fffce0') : acc);
  }
  // 중앙 다면체 크리스탈 / 별 본체
  paint(img, N, poly([
    [cx, cy - 17 * sc],
    [cx + 13 * sc, cy - 3 * sc],
    [cx + 9 * sc, cy + 14 * sc],
    [cx, cy + 18 * sc],
    [cx - 9 * sc, cy + 14 * sc],
    [cx - 13 * sc, cy - 3 * sc],
  ]), pal);
  // 중앙 프리즘 빛 반사면
  paint(img, N, poly([[cx, cy - 13 * sc], [cx + 7 * sc, cy - 2], [cx, cy + 11 * sc], [cx - 7 * sc, cy - 2]]), lighten(pal.l, 0.25), { rim: false, inner: false });
  drawFace(img, N, c, cx, cy - 1, view, f, { eyeStyle: st >= 1 ? 'visor' : 'cute', eyeSpread: 4.2 });
  drawSparkles(img, N, c, f);
}

// ── 9. SLIME (droplet / sandcastle / sprout) ───────────────────
function drawSlime(img, N, c, view, f) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const subS = c.subStyle ?? 'droplet';
  const st = c.stage ?? 0;
  const sc = st === 0 ? 0.84 : st === 1 ? 0.94 : 1.04;
  const sq = f ? 1.8 : 0;

  if (subS === 'sandcastle') {
    // 모래성 / 사막왕: 성벽 탑 + 깃발 + 빛나는 사막 눈!
    const by = 40;
    paint(img, N, ell(32, 54, 21 * sc, 6.5), pal); // 모래 언덕 기단
    paint(img, N, box(17, 30, 47, 54), pal); // 중앙 성벽
    // 좌·중·우 성채 탑 + 총안(crenellations)
    for (const [tx, ty, tw] of [[18, 22, 8], [32, 16 - st * 2, 10], [46, 22, 8]]) {
      paint(img, N, box(tx - tw * 0.5, ty, tx + tw * 0.5, 42), pal);
      for (const cx of [-tw * 0.35, tw * 0.35]) paint(img, N, box(tx + cx - 2, ty - 4, tx + cx + 2, ty), pal);
    }
    // 꼭대기 깃발
    paint(img, N, cap(32, 16 - st * 2, 32, 5, 1.0, 1.0), '#5a3a20');
    paint(img, N, poly([[32, 6], [44, 9 + (f ? -1.5 : 1)], [32, 13]]), acc);
    // 성문 아치 + 눈
    if (view !== 'up') {
      paint(img, N, ell(32, 47, 5.2, 6.5), tone('#1e1424', '#38243c', '#523858'), { flat: true });
      drawFace(img, N, c, 32, 34, view, f, { eyeStyle: st >= 2 ? 'visor' : 'sharp', eyeSpread: 5.8, mouth: 'none' });
    }
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'sprout') {
    // 새싹 / 꽃봉오리 / 벚새싹: 통통한 씨앗 구근 + 거대 2장 새싹 잎 + 작은 발!
    const by = 41 + (f ? 1 : 0);
    // 작은 발
    for (const s of [-1, 1]) paint(img, N, ell(32 + s * 6, 56, 3.8, 2.5), pal.d);
    // 통통한 씨앗 본체
    paint(img, N, ell(32, by, (13.5 + sq) * sc, (12.0 - sq * 0.6) * sc), pal);
    if (view !== 'up') paint(img, N, ell(32, by + 3, 8.5 * sc, 6.5 * sc), tone(darken(c.belly ?? '#f4fce0', 0.14), c.belly ?? '#f4fce0', '#ffffff'), { inner: false });
    // 머리 위 거대한 쌍잎/꽃봉오리!
    paint(img, N, cap(32, by - 10 * sc, 32, by - 20 * sc, 2.0, 1.4), P.bark.l1);
    paint(img, N, ell(21, by - 21 * sc + (f ? -1.5 : 1), 9.5 * sc, 4.8 * sc, -0.35), acc);
    paint(img, N, ell(43, by - 21 * sc + (f ? 1 : -1.5), 9.5 * sc, 4.8 * sc, 0.35), acc);
    if (st >= 1) paint(img, N, ell(32, by - 24 * sc, 4.8, 4.6), tone('#c84478', '#ff88b8', '#ffe4f2'));
    drawFace(img, N, c, 32, by - 1, view, f, { eyeSpread: 4.8, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'droplet': 말랑이 / 물방울 — 탱글탱글 물방울 슬라임!
  const cy = 40 + (f ? 1.5 : 0);
  paint(img, N, ell(32, 55, 16 * sc, 3.2), pal.d, { rim: false, inner: false, alpha: 0.45 });
  paint(img, N, any(
    ell(32, cy + 2, (16.5 + sq) * sc, (13.5 - sq * 0.7) * sc),
    poly([[32 - 11 * sc, cy - 4], [32 + (f ? 2 : -1), cy - 22 * sc], [32 + 11 * sc, cy - 4]]),
  ), pal);
  // 탱글한 반투명 광택
  paint(img, N, ell(25, cy - 4, 4.6 * sc, 2.8 * sc, -0.45), lighten(pal.l, 0.45), { rim: false, inner: false });
  dot(img, N, 23, cy - 7, 1.5, '#ffffff');
  drawFace(img, N, c, 32, cy + 2, view, f, { eyeSpread: 5.2, eyeStyle: 'cute', mouth: 'cute' });
  drawSparkles(img, N, c, f);
}

// ── 10. CUTE (starter / mushroom / frog / mole / squirrel / sheep) ─
function drawCute(img, N, c, view, f, coordId = '', coordFns = null) {
  const pal = normPal(c.pal), acc = normPal(c.accent ?? c.pal);
  const belPal = tone(darken(c.belly ?? '#fff8ec', 0.14), c.belly ?? '#fff8ec', '#ffffff');
  const subS = c.subStyle ?? 'starter';
  const st = c.stage ?? 0;
  const sc = subS === 'starter' ? (st === 0 ? 0.94 : st === 1 ? 1.0 : 1.06) : (st === 0 ? 0.86 : st === 1 ? 0.96 : 1.05);
  const bob = f ? 1.6 : 0;
  const side = view === 'left';

  if (subS === 'mushroom') {
    // 포실이 / 버섯돌: 거대 빨간 도트 버섯 갓 + 아기자기한 줄기 몸! (뒷모습도 완벽한 버섯머리!)
    const bx = 32, by = 43 + bob, hx = 32, hy = 31 + bob;
    for (const s of side ? [-3, 3] : [-6, 6]) paint(img, N, ell(bx + s, 56 + (f && s < 0 ? -1.5 : 0), 4.0 * sc, 2.8 * sc), pal.d);
    paint(img, N, ell(bx, by, 9.8 * sc, 10.5 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 2 : bx, by + 2, 6.2 * sc, 7.2 * sc), belPal, { inner: false });
    // 작은 손
    for (const s of side ? [-1] : [-1, 1]) paint(img, N, ell(bx + s * 10 * sc, by, 3.2, 2.6), pal);
    // 거대한 버섯 갓 (머리 전체를 예쁘게 덮음)
    paint(img, N, ell(hx, hy - 5, 19.5 * sc, 13.5 * sc), acc);
    paint(img, N, ell(hx, hy + 5.5, 17.0 * sc, 4.4 * sc), belPal, { rim: false });
    for (const [dx, dy, sr] of [[-10, -8, 3.4], [2, -12, 3.8], [11, -5, 3.0], [-4, -1, 2.6]]) {
      if (view === 'up' && dy > -2) continue;
      paint(img, N, ell(hx + dx * sc, hy + dy * sc, sr, sr * 0.82), '#fff8ee', { rim: false, inner: false });
    }
    drawFace(img, N, c, side ? bx - 3 : bx, by - 3, view, f, { eyeSpread: 4.4, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'frog') {
    // 퐁퐁이 / 개굴랑 / 늪대장: 낮게 웅크린 개구리 + 툭 튀어나온 큰 눈 + 넓은 미소 + 연잎 모자!
    const bx = 32, by = 41 + bob;
    // 개구리 뒷다리 (양옆으로 접힌 뒷다리 + 물갈퀴 발)
    for (const s of side ? [-1, 1] : [-1, 1]) {
      paint(img, N, ell(bx + s * 14 * sc, by + 7, 6.2 * sc, 6.6 * sc, s * 0.3), pal);
      paint(img, N, ell(bx + s * 16 * sc, 56, 6.0 * sc, 2.6 * sc), acc);
    }
    // 펑퍼짐한 개구리 몸
    paint(img, N, ell(bx, by, 14.5 * sc, 12.0 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 3, 10.5 * sc, 7.6 * sc), belPal, { inner: false });
    // 머리 위 툭 튀어나온 두 눈 혹 + 연잎
    for (const s of side ? [-1] : [-1, 1]) {
      paint(img, N, ell(bx + s * 7.5 * sc, by - 11 * sc, 5.2 * sc, 5.2 * sc), pal);
    }
    drawHeadgear(img, N, c, bx, by - 10 * sc, 9 * sc, view, f, { ears: 'lilypad' });
    drawFace(img, N, c, side ? bx - 4 : bx, by - 10 * sc, view, f, { eyeSpread: 7.5 * sc, eyeStyle: 'cute', mouth: 'smile', mouthY: 8.5 });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'mole') {
    // 두더지 / 자수정두더 / 수정드릴러: 흙/수정 더미 + 거대 파기 발톱 + 뾰족 드릴 코!
    const bx = 32, by = 37 + bob;
    paint(img, N, ell(32, 54, 19 * sc, 6.5), tone('#5c4028', '#8c6440', '#b88c60'));
    paint(img, N, ell(bx, by, 12.5 * sc, 15.0 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 3, 8.2 * sc, 9.8 * sc), belPal, { inner: false });
    // 거대 굴착 발톱 앞발 2개
    for (const s of side ? [-1] : [-1, 1]) {
      const fx = bx + s * 14 * sc, fy = by + 4 + (f ? -2 : 1);
      paint(img, N, ell(fx, fy, 5.8 * sc, 4.6 * sc), acc);
      for (const dy of [-2.2, 0, 2.2]) paint(img, N, poly([[fx + s * 3, fy + dy - 1], [fx + s * 9, fy + dy], [fx + s * 3, fy + dy + 1]]), '#f4f8ff', { inner: false });
    }
    if (view !== 'up') {
      // 분홍/수정 드릴 코
      paint(img, N, ell(side ? bx - 10 : bx, by - 2, 4.2, 3.0), acc);
    }
    drawHeadgear(img, N, c, bx, by - 11, 9 * sc, view, f);
    drawFace(img, N, c, side ? bx - 3 : bx, by - 6, view, f, { eyeSpread: 5.0, eyeStyle: st >= 1 ? 'sharp' : 'cute', mouth: 'none' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'squirrel') {
    // 다람쥐 / 콩콩이 / 자기다람: 몸보다 큰 말린 거대 꼬리 + 볼주머니!
    const bx = side ? 30 : 28, by = 40 + bob, hx = side ? 24 : 28, hy = 24 + bob;
    // 몸보다 큰 거대 S자 꼬리!
    paint(img, N, chain([[bx + 7, by + 6], [bx + 20, by], [bx + 22, 18 + bob + (f ? -2 : 1)], [bx + 14, 15 + bob]], 5.5 * sc, 7.6 * sc), acc);
    paint(img, N, ell(bx + 19, 21 + bob, 4.2, 4.8), belPal, { rim: false, inner: false });
    for (const s of [-1, 1]) paint(img, N, ell(bx + s * 6, 56 + (f && s < 0 ? -1.5 : 0), 4.0, 2.6), pal.d);
    paint(img, N, ell(bx, by, 10.2 * sc, 11.2 * sc), pal);
    if (view !== 'up') paint(img, N, ell(side ? bx - 3 : bx, by + 2, 6.8 * sc, 8.2 * sc), belPal, { inner: false });
    for (const s of side ? [-1] : [-1, 1]) paint(img, N, ell(bx + s * 9, by - 1, 3.2, 2.6), pal);
    paint(img, N, ell(hx, hy, 9.6 * sc, 8.6 * sc), pal);
    drawHeadgear(img, N, c, hx, hy, 8.5 * sc, view, f);
    drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.4, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  if (subS === 'sheep') {
    // 솜구름 / 구름양 / 별빛양 / 솜사탕: 몽글몽글 구름 양털 실루엣!
    const bx = 32, by = 38 + bob, hx = side ? 22 : 32, hy = 25 + bob;
    for (const s of [-1, 1]) paint(img, N, ell(bx + s * 8, 56 + (f && s < 0 ? -1.5 : 0), 3.6, 4.2), acc);
    // 겹겹이 몽글 구름 털
    const puffs = [[-11, -2, 8], [11, -2, 8], [-9, 7, 7.5], [9, 7, 7.5], [0, -8, 9], [0, 8, 8.5], [0, 0, 12]];
    for (const [dx, dy, r] of puffs) paint(img, N, ell(bx + dx * sc, by + dy * sc, r * sc, r * 0.9 * sc), pal);
    if ((c.extras ?? []).includes('wings')) drawWings(img, N, c, bx, by - 4, view, f, 'feather', sc * 0.9);
    // 귀여운 얼굴 (털 사이로 쏙!)
    paint(img, N, ell(hx, hy, 8.0 * sc, 7.2 * sc), tone(darken(c.belly ?? '#fff2e8', 0.14), c.belly ?? '#fff2e8', '#ffffff'));
    // 머리 위 구름 앞머리
    for (const dx of [-4, 0, 4]) paint(img, N, ell(hx + dx, hy - 6.5, 4.2, 3.4), pal);
    drawHeadgear(img, N, c, hx, hy, 7.4 * sc, view, f);
    drawFace(img, N, c, hx, hy + 0.5, view, f, { eyeSpread: 3.6, eyeStyle: 'cute' });
    drawSparkles(img, N, c, f);
    return;
  }

  // 'starter' (새록·찰랑·모락 + 귀여운 1단계 스타터들 — 치장 coord 100% 호환!)
  const r = (c.head ?? 7) * 2 * sc;
  const bw = (c.body?.[0] ?? 6) * 2 * sc, bh = (c.body?.[1] ?? 5) * 2 * sc;
  const bx = side ? 35 : 32, by = 43 + bob;
  const hx = side ? 27 : 32, hy = 25 + bob + (c.headY ?? 0) * 2;
  if (coordId && coordFns?.behind) coordFns.behind(img, N, c, bx, by, bw, bh, hx, hy, r, view, f, coordId);
  drawCapeBehind(img, N, c, bx, by, bw, bh, view, f);
  if ((c.extras ?? []).includes('wings')) drawWings(img, N, c, bx, by - 4, view, f, 'feather', sc * 0.95);
  if ((c.extras ?? []).includes('clearwings')) drawWings(img, N, c, bx, by - 4, view, f, 'clear', sc * 0.95);
  if (view !== 'up') drawTail(img, N, c, bx + bw * 0.85, by + 2, view, f, sc);
  if (view === 'up' || side) drawHeadgear(img, N, c, hx, hy, r * 0.82, view, f);

  // 통통하고 균형 잡힌 스타터 몸통 + 귀여운 앞팔!
  paint(img, N, ell(bx, by, bw * 0.92, bh * 0.98), pal);
  if (view !== 'up') {
    paint(img, N, ell(side ? bx - 4.5 : bx, by + 2, bw * 0.60, bh * 0.68), belPal, { inner: false });
  }
  // 목 아래 음영
  paint(img, N, ell(bx + (side ? -2 : 0), by - bh * 0.72, bw * 0.58, 2.8), darken(pal.d, 0.3), { flat: true, alpha: 0.45 });
  // 귀여운 팔 (포켓몬 스타터 느낌!)
  if (side) {
    paint(img, N, ell(bx - bw * 0.78, by - 2 + (f ? -1.5 : 1), 3.6, 2.8, -0.3), pal);
  } else {
    for (const s of [-1, 1]) {
      paint(img, N, ell(bx + s * (bw * 0.92), by - 2 + (s < 0 ? (f ? -2 : 0) : (f ? 0 : -2)), 3.8, 3.0, s * 0.45), pal);
    }
  }
  // 발
  const footPts = side ? [[bx - 5, f ? -2 : 0], [bx + 5, f ? 0 : -2]] : [[bx - 7.5, f ? -2 : 0], [bx + 7.5, f ? 0 : -2]];
  for (const [fx, lift] of footPts) {
    paint(img, N, ell(fx, 55.5 + lift, 4.4 * sc, 3.0 * sc), tone(darken(pal.d, 0.18), pal.d, pal.b));
  }
  if (view === 'up') drawTail(img, N, c, bx, by + 3, 'up', f, sc);
  // 머리
  paint(img, N, ell(hx, hy, r * 0.88, r * 0.84), pal);
  if (view === 'down' && c.faceMask) {
    paint(img, N, ell(hx, hy + 3.2, r * 0.58, r * 0.44), belPal, { rim: false, inner: false });
  }
  drawCollarOrMane(img, N, c, hx, hy + r * 0.74, bw * 0.65, view, f);
  if (view === 'down' || view === 'up') drawHeadgear(img, N, c, hx, hy, r * 0.82, view, f);
  drawFace(img, N, c, hx, hy, view, f, { eyeSpread: 4.8 * sc, sideEyeShift: 4.5, mouthY: 4.2 });
  // 수염
  if ((c.extras ?? []).includes('whiskers') && view === 'down') {
    for (const s of [-1, 1]) {
      seg(img, N, hx + s * 9, hy + 2.5, hx + s * 13.5, hy + 1.8, '#ffffff');
      seg(img, N, hx + s * 9, hy + 4.5, hx + s * 13.5, hy + 5.2, '#ffffff');
    }
  }
  if (coordId && coordFns?.front) coordFns.front(img, N, c, bx, by, bw, bh, hx, hy, r, view, f, coordId);
  drawSparkles(img, N, c, f);
}

// ── 메인 엔트리: N=64 또는 N=32 픽셀아트 루미 렌더 ─────────────
export function renderCreaturePixel(c, view, f, N = 64, coordId = '', coordFns = null) {
  const img = new Img(N, N);
  const bt = c.bodyType ?? (c.extras?.includes('jelly') ? 'slime' : 'cute');

  drawMotifBehind(img, N, c, view, f);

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

  pixelOutline(img, c.pal?.d ?? P.outline);
  return img;
}
