// 96x96 고품질 일체형 도트 일러스트 조각 엔진 (True SDF Smooth-Union + 통합 2.5D 음영 + 림라이트)
//   - 다리·몸통·목·머리가 꼭두각시처럼 끊어지지 않고 하나의 유기적 덩어리(dSmoothUnion)로 매끄럽게 융합!
//   - 강한 명암 대비(키라이트 + 깊은 그림자 + 발광 림라이트)로 '딱 처음 봤을 때 격이 다른 초전설' 위엄 구현
import { Img, rgba, mix, darken, lighten, hash2 } from './img.mjs';

const BAYER2 = [
  [0.12, 0.62],
  [0.87, 0.37],
];

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export function ramp(hexList) {
  return hexList.map((h) => rgba(h));
}

// ═══════════════════════════════════════════════════════════════
// TRUE SIGNED DISTANCE FIELDS (내부 < 0, 경계 = 0, 외부 > 0)
// ═══════════════════════════════════════════════════════════════

/** 회전 타원 SDF (근사 유클리드 거리) */
export function dEll(cx, cy, rx, ry, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const avgR = Math.sqrt(rx * ry);
  return (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * c + dy * s) / rx;
    const v = (-dx * s + dy * c) / ry;
    const k = Math.hypot(u, v);
    return (k - 1) * avgR;
  };
}

/** 테이퍼드 캡슐 SDF (다리·목·꼬리·근육 덩어리용) */
export function dCap(x1, y1, x2, y2, r1, r2) {
  const vx = x2 - x1, vy = y2 - y1;
  const L2 = vx * vx + vy * vy || 1;
  return (x, y) => {
    const t = clamp(((x - x1) * vx + (y - y1) * vy) / L2);
    const r = r1 + (r2 - r1) * t;
    return Math.hypot(x - (x1 + vx * t), y - (y1 + vy * t)) - r;
  };
}

/** 유려한 곡선 체인 SDF (용의 몸통·꼬리·다리·뿔·리본) */
export function dChain(pts, r0, r1, exp = 1) {
  const segs = [];
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const t0 = Math.pow(i / n, exp), t1 = Math.pow((i + 1) / n, exp);
    segs.push(dCap(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1));
  }
  return (x, y) => {
    let m = 1e9;
    for (let i = 0; i < segs.length; i++) {
      const d = segs[i](x, y);
      if (d < m) m = d;
    }
    return m;
  };
}

/** 다각형 정확한 SDF (내부 음수, 외부 양수) */
export function dPoly(pts) {
  const n = pts.length;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const [px, py] of pts) {
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  return (x, y) => {
    let inside = false;
    let minD2 = 1e9;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      const vx = xj - xi, vy = yj - yi;
      const L2 = vx * vx + vy * vy || 1;
      const t = clamp(((x - xi) * vx + (y - yi) * vy) / L2);
      const dx = x - (xi + vx * t), dy = y - (yi + vy * t);
      const d2 = dx * dx + dy * dy;
      if (d2 < minD2) minD2 = d2;
    }
    const d = Math.sqrt(minD2);
    return inside ? -d : d;
  };
}

/** 다항식 스무스 합집합 (Polynomial Smooth-Min) — 몸통·어깨·다리·목이 완전히 하나의 근육/실루엣으로 자연스럽게 융합! */
export function dSmoothUnion(k, ...fns) {
  return (x, y) => {
    let d = fns[0](x, y);
    for (let i = 1; i < fns.length; i++) {
      const b = fns[i](x, y);
      const h = clamp(0.5 + (0.5 * (b - d)) / k, 0, 1);
      d = b * (1 - h) + d * h - k * h * (1 - h);
    }
    return d;
  };
}

/** 날카로운 합집합 */
export function dUnion(...fns) {
  return (x, y) => {
    let d = fns[0](x, y);
    for (let i = 1; i < fns.length; i++) {
      const b = fns[i](x, y);
      if (b < d) d = b;
    }
    return d;
  };
}

/** 차집합 (노치·깎아내기) */
export function dSub(baseFn, cutFn) {
  return (x, y) => Math.max(baseFn(x, y), -cutFn(x, y));
}

/** SDF → 2.5D 부드러운 볼륨 높이장 (0..1) 변환 */
export function dToHeight(dFn, bevel = 7.5) {
  return (x, y) => {
    const d = dFn(x, y);
    if (d >= 0) return 0;
    const u = clamp(-d / bevel, 0, 1);
    return Math.sqrt(1 - (1 - u) * (1 - u));
  };
}

// 기존 호환 헬퍼 (단일 도형용)
export const sdfEll = (cx, cy, rx, ry, rot = 0) => dToHeight(dEll(cx, cy, rx, ry, rot), Math.min(rx, ry));
export const sdfPoly = (pts, bulge = 6) => dToHeight(dPoly(pts), bulge);
export const sdfCap = (x1, y1, x2, y2, r1, r2) => dToHeight(dCap(x1, y1, x2, y2, r1, r2), Math.max(r1, r2));
export const sdfChain = (pts, r0, r1, exp = 1) => dToHeight(dChain(pts, r0, r1, exp), Math.max(r0, r1));
export const unionH = (...fns) => (x, y) => {
  let m = 0;
  for (let i = 0; i < fns.length; i++) { const h = fns[i](x, y); if (h > m) m = h; }
  return m;
};
export const subH = (baseFn, cutFn) => (x, y) => (cutFn(x, y) > 0.15 ? 0 : baseFn(x, y));

/** 베지어 곡선 점 샘플러 */
export function bezierPts(p0, p1, p2, steps = 10) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

export function cubicPts(p0, p1, p2, p3, steps = 14) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

/**
 * 96x96 일체형 도트 일러스트 캔버스 조각기
 * - 통합 SDF 덩어리 음영 + 극적인 키라이트/림라이트 명암 대비 + 재질 셰이더 + 깔끔한 1px 셀아웃
 */
export class PxCanvas {
  constructor(size = 96, lightDir = [-0.58, -0.68, 0.45]) {
    this.N = size;
    this.img = new Img(size, size);
    this.partId = new Uint16Array(size * size);
    this.curPart = 0;
    const L = Math.hypot(lightDir[0], lightDir[1], lightDir[2]) || 1;
    this.L = [lightDir[0] / L, lightDir[1] / L, lightDir[2] / L];
  }

  /**
   * 2.5D 높이장(또는 SDF 변환 높이장)을 통합 일러스트 감성으로 렌더링
   */
  sculpt(heightFn, palHex, opts = {}) {
    const {
      mat = 'smooth',
      rim = null,          // 외곽 발광 림 색
      rimPow = 0.52,
      backRim = null,      // 오른쪽/하단 역광 림 색 (위엄 있는 극적 대비!)
      dither = 0.14,       // 깔끔한 셀-클러스터 도트 감성
      seam = false,        // 기본 false → 부위끼리 꼭두각시처럼 검은 선으로 갈라지지 않고 매끄럽게 이어짐!
      outline = false,     // 갑주/왕관/산맥 등 의도적으로 분리할 장식 파츠에만 선별 적용
      seamCol = null,
      seed = 1,
      band = null,
      spec = 0,
      bias = 0,
      ridge = 0,
      gradY = 0.22,        // 위쪽 밝고 아래쪽 묵직한 일러스트 글로벌 명암 그라데이션
    } = opts;

    const N = this.N;
    const pal = ramp(palHex);
    const maxI = pal.length - 1;
    const rimC = rim ? rgba(rim) : null;
    const backRimC = backRim ? rgba(backRim) : null;
    const seamC = seamCol ? rgba(seamCol) : darken(pal[0], 0.35);
    const pid = ++this.curPart;

    const H = new Float32Array(N * N);
    let x0 = N, y0 = N, x1 = -1, y1 = -1;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let h = heightFn(x + 0.5, y + 0.5);
        if (h > 0) {
          if (ridge > 0) h = clamp(h * (1 - ridge) + Math.min(1, h * 1.48) * ridge);
          H[y * N + x] = h;
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < x0) return this;

    const [lx, ly, lz] = this.L;
    const hAt = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? H[y * N + x] : 0);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = y * N + x;
        const h = H[idx];
        if (h <= 0) continue;

        const gx = (hAt(x + 1, y) - hAt(x - 1, y)) * 2.1;
        const gy = (hAt(x, y + 1) - hAt(x, y - 1)) * 2.1;
        const nz0 = Math.max(0.28, h * 0.96);
        const nl = Math.hypot(-gx, -gy, nz0) || 1;
        const nx = -gx / nl, ny = -gy / nl, nz = nz0 / nl;

        let litMod = 0;
        let forceCol = null;
        if (mat === 'rock') {
          const cell = hash2(Math.floor((x + y * 0.4) / 4), Math.floor((y - x * 0.3) / 4), seed + 11);
          litMod += (cell - 0.5) * 0.38;
          if (hash2(Math.floor(x / 2), Math.floor(y / 2), seed + 37) > 0.92 && h > 0.25) litMod -= 0.32;
        } else if (mat === 'crystal') {
          const side = ((x * 0.7 + y * 0.35 + seed) % 7) / 7;
          litMod += side < 0.42 ? 0.3 : -0.22;
          if (h > 0.72 && (x + y) % 5 === 0) litMod += 0.36;
        } else if (mat === 'scale') {
          const sx = (x + (Math.floor(y / 3) % 2) * 2) % 4;
          const sy = y % 3;
          if (sy === 0 && sx === 0) litMod += 0.14;
          else if (sy === 2 && sx === 3) litMod -= 0.14;
        } else if (mat === 'feather') {
          const barb = ((x + y * 2) % 5 === 0) ? -0.11 : ((x + y * 2) % 5 === 2 ? 0.1 : 0);
          litMod += barb;
        } else if (mat === 'bark') {
          const grain = hash2(Math.floor(x / 2), Math.floor(y / 5), seed + 19);
          litMod += (grain - 0.5) * 0.28;
        } else if (mat === 'foliage') {
          const lx2 = (x + (Math.floor(y / 4) % 2) * 2) % 5;
          const ly2 = y % 4;
          const cl = hash2(Math.floor(x / 5), Math.floor(y / 4), seed + 7);
          const distC = Math.hypot(lx2 - 2, ly2 - 1.5);
          litMod += (1 - distC / 2.6) * 0.26 + (cl - 0.5) * 0.18;
        } else if (mat === 'nebula') {
          const sw = Math.sin(x * 0.18 + y * 0.12 + seed) * 0.24 + Math.cos(x * 0.11 - y * 0.20) * 0.18;
          litMod += sw;
          const st = hash2(x, y, seed + 101);
          if (st > 0.966 && h > 0.2) forceCol = st > 0.986 ? rgba('#ffffff') : rgba('#ffe890');
          else if (st > 0.950 && h > 0.25) forceCol = rgba('#7ef2ff');
        } else if (mat === 'flame') {
          litMod += (h - 0.42) * 0.72 + Math.sin(x * 0.35 + seed) * 0.12;
        } else if (mat === 'gold') {
          litMod += Math.sin((x * 0.25 - y * 0.22) + seed) * 0.28;
        } else if (mat === 'silk') {
          litMod += Math.sin((x * 0.16 + y * 0.22) + seed) * 0.15;
        } else if (mat === 'water') {
          litMod += Math.sin(x * 0.22 - y * 0.15 + seed) * 0.18;
          if (hash2(Math.floor(x / 2), Math.floor(y / 2), seed + 53) > 0.92 && h > 0.4) litMod += 0.24;
        }

        const ndl = nx * lx + ny * ly + nz * lz;
        const vy = (y - y0) / Math.max(1, y1 - y0);
        // 입체 형태가 선명하게 읽히는 일러스트 명암 커브 (하이라이트가 과하게 하얗게 날아가지 않도록 정밀 조율)
        let lit = clamp(0.41 + ndl * 0.62 + (0.40 - vy) * gradY + litMod + bias);
        if (spec > 0 && ndl > 0.72) lit = clamp(lit + (ndl - 0.72) * 1.35 * spec);

        const custom = band ? band(x, y, lit, h) : null;

        let col;
        if (custom) {
          col = typeof custom === 'string' ? rgba(custom) : custom;
        } else if (forceCol) {
          col = forceCol;
        } else {
          const scaled = lit * maxI;
          const lo = Math.floor(scaled);
          const hi = Math.min(maxI, lo + 1);
          const frac = scaled - lo;
          const thr = BAYER2[y & 1][x & 1];
          const pick = frac > (0.5 + (thr - 0.5) * (dither * 2.2)) ? hi : lo;
          col = pal[clamp(pick, 0, maxI)];
        }

        const isEdge = hAt(x - 1, y) <= 0 || hAt(x + 1, y) <= 0 || hAt(x, y - 1) <= 0 || hAt(x, y + 1) <= 0;
        const isEdgeTL = hAt(x - 1, y) <= 0 || hAt(x, y - 1) <= 0;
        const isEdgeBR = hAt(x + 1, y) <= 0 || hAt(x, y + 1) <= 0;

        if (rimC && isEdge) {
          col = mix(col, rimC, isEdgeTL ? rimPow : rimPow * 0.65);
        } else if (backRimC && isEdgeBR && !isEdgeTL) {
          col = mix(col, backRimC, 0.55);
        }

        if (outline && !rimC && isEdge && this.partId[idx] > 0 && this.partId[idx] !== pid) {
          col = mix(col, seamC, 0.78);
        } else if (seam && !rimC && this.partId[idx] > 0 && this.partId[idx] !== pid && isEdgeBR && h < 0.45) {
          col = mix(col, seamC, 0.62);
        }

        this.img.put(x, y, [col[0], col[1], col[2], 255]);
        this.partId[idx] = pid;
      }
    }
    return this;
  }

  /** 다층 웅장한 날개 깃털 부채꼴 (유기적 겹침) */
  featherFan(ox, oy, count, startAng, endAng, len0, len1, width, palHex, opts = {}) {
    const { tipHex = null, mat = 'feather', curve = 0.14, seed = 1, rim = null, backRim = null } = opts;
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0.5 : i / (count - 1);
      const ang = startAng + (endAng - startAng) * u;
      const len = len0 + (len1 - len0) * Math.sin(u * Math.PI * 0.85 + 0.15);
      const midX = ox + Math.cos(ang + curve) * len * 0.55;
      const midY = oy + Math.sin(ang + curve) * len * 0.55;
      const tipX = ox + Math.cos(ang) * len;
      const tipY = oy + Math.sin(ang) * len;
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      const w = width * (0.85 + 0.3 * Math.sin(u * Math.PI));
      const pts = [
        [ox + nx * w * 0.45, oy + ny * w * 0.45],
        [midX + nx * w, midY + ny * w],
        [tipX, tipY],
        [midX - nx * w * 0.75, midY - ny * w * 0.75],
        [ox - nx * w * 0.45, oy - ny * w * 0.45],
      ];
      this.sculpt(sdfPoly(pts, Math.max(2.6, w * 0.9)), palHex, {
        mat, seed: seed + i * 7, rim, backRim, seam: true,
        band: tipHex ? (x, y) => (Math.hypot(x - tipX, y - tipY) < len * 0.24 ? tipHex : null) : null,
      });
    }
    return this;
  }

  /** 다면 수정 기둥/크리스탈 */
  crystal(bx, by, tx, ty, halfW, palHex, rim = '#ffffff') {
    const dx = tx - bx, dy = ty - by;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L;
    const nx = -uy, ny = ux;
    const mx = bx + dx * 0.68, my = by + dy * 0.68;
    const pts = [
      [bx - nx * halfW * 0.75, by - ny * halfW * 0.75],
      [mx - nx * halfW, my - ny * halfW],
      [tx, ty],
      [mx + nx * halfW, my + ny * halfW],
      [bx + nx * halfW * 0.75, by + ny * halfW * 0.75],
    ];
    this.sculpt(sdfPoly(pts, Math.max(2.2, halfW)), palHex, {
      mat: 'crystal', rim, rimPow: 0.42, spec: 0.95,
      band: (x, y, lit) => {
        const side = (x - bx) * nx + (y - by) * ny;
        const pal = ramp(palHex);
        if (Math.abs(side) < 0.9 && (x - bx) * ux + (y - by) * uy > L * 0.25) return pal[pal.length - 1];
        if (side < -0.5) return lit > 0.55 ? pal[Math.min(pal.length - 1, 3)] : pal[2];
        return lit > 0.6 ? pal[1] : pal[0];
      },
    });
    return this;
  }

  /**
   * 수작업 픽셀 패턴 기반 정밀 초전설 눈 (포켓몬 5세대 도트 감성: 흐린 타원/검은 덩어리 완전 제거!)
   * @param {'fierce'|'noble'|'fairy'|'small'} style
   */
  pxEye(cx, cy, irisHex, { style = 'fierce', flip = false, browHex = '#100c1c', glowHex = null } = {}) {
    const x0 = Math.round(cx), y0 = Math.round(cy);
    const dir = flip ? -1 : 1;
    const D = rgba(browHex);
    const I = rgba(irisHex);
    const G = glowHex ? rgba(glowHex) : lighten(I, 0.45);
    const S = darken(I, 0.48);
    const W = [255, 255, 255, 255];
    const map = { D, I, G, S, W };

    // 정면(왼쪽을 보는 기준) 1px 수작업 도트 패턴; flip=true면 좌우 반전
    let pat;
    if (style === 'fierce') {
      // 날카롭고 위엄 있는 용·신수·불사조 눈 (5x3): 사선 눈썹 + 빛나는 홍채 + 세로 동공 + 캐치라이트
      pat = [
        '.DDD.',
        'WIGDS',
        '.ISS.',
      ];
    } else if (style === 'noble') {
      // 우아하고 기품 있는 아몬드형 사슴·여우신수 눈 (4x3)
      pat = [
        '.DDD',
        'WIGD',
        '.GIS',
      ];
    } else if (style === 'fairy') {
      // 영롱하고 사랑스러운 요정 여왕 눈 (3x4)
      pat = [
        'DDD',
        'WIG',
        'IGD',
        '.S.',
      ];
    } else {
      // 뒷모습 3/4 옆얼굴용 간결한 안광 눈 (3x2)
      pat = [
        'DDD',
        'WIG',
      ];
    }

    const h = pat.length, w = pat[0].length;
    const ox = Math.floor(w / 2), oy = Math.floor(h / 2);
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        const ch = pat[r][c];
        if (ch === '.') continue;
        const dx = flip ? (w - 1 - c - ox) : (c - ox);
        const dy = r - oy;
        this.img.put(x0 + dx, y0 + dy, map[ch]);
      }
    }
    return this;
  }

  /** 하위 호환용 alias → pxEye로 자동 매핑 */
  eye(cx, cy, rx, _ry, irisHex, { angry = 0, glowHex = null, flip = false } = {}) {
    const style = rx <= 2.3 ? 'small' : angry >= 0.5 ? 'fierce' : 'noble';
    return this.pxEye(cx, cy, irisHex, { style, flip, glowHex });
  }

  /** 초전설 위엄 백라이트 후광 (스프라이트 뒤쪽에 은은한 신성 원형 광륜/기운 — 첫눈에 압도적 격차!) */
  backHalo(cx, cy, rad, coreHex, outerHex, f = 0, rays = 8) {
    const cCore = rgba(coreHex), cOut = rgba(outerHex);
    const N = this.N;
    const pulse = 0.88 + 0.12 * Math.cos((f * Math.PI) / 2);
    const rMax = rad * pulse;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = (y * N + x) * 4;
        if (this.img.d[i + 3] > 200) continue; // 본체 위에는 덮지 않음 (뒤쪽에만!)
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > rMax) continue;
        const u = 1 - d / rMax;
        const ang = Math.atan2(dy, dx);
        const rayBoost = rays > 0 ? Math.pow(Math.max(0, Math.cos(ang * rays + f * 0.22)), 6) * 0.32 : 0;
        const ringBoost = Math.abs(d - rMax * 0.72) < 1.3 ? 0.24 : 0;
        const alpha = clamp((u * u * 0.34 + rayBoost * u + ringBoost * 0.8) * 255, 0, 145);
        if (alpha < 14) continue;
        const col = mix(cOut, cCore, clamp(u * 1.2 + rayBoost, 0, 1));
        this.img.set(x, y, [col[0], col[1], col[2], Math.round(alpha)]);
      }
    }
    return this;
  }

  pxLine(x0, y0, x1, y1, hex, thick = 1) {
    const c = rgba(hex);
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t);
      this.img.put(x, y, c);
      if (thick > 1) { this.img.put(x + 1, y, c); this.img.put(x, y + 1, c); }
    }
    return this;
  }

  pxStar(cx, cy, r, hex, coreHex = '#ffffff') {
    const c = rgba(hex), w = rgba(coreHex);
    const x = Math.round(cx), y = Math.round(cy);
    this.img.put(x, y, w);
    for (let k = 1; k <= r; k++) {
      const col = k === 1 ? mix(w, c, 0.5) : c;
      this.img.put(x - k, y, col); this.img.put(x + k, y, col);
      this.img.put(x, y - k, col); this.img.put(x, y + k, col);
    }
    return this;
  }

  pxBlossom(cx, cy, petalHex, centerHex = '#fff29c') {
    const p = rgba(petalHex), pHi = lighten(p, 0.28), c = rgba(centerHex);
    const x = Math.round(cx), y = Math.round(cy);
    this.img.put(x, y, c);
    this.img.put(x - 1, y, p); this.img.put(x + 1, y, p);
    this.img.put(x, y - 1, pHi); this.img.put(x, y + 1, p);
    this.img.put(x - 1, y - 1, pHi);
    return this;
  }

  /** 1px 셀아웃 외곽선 (불투명 본체 픽셀만 선명하게 감쌈) */
  finishOutline(baseHex = '#100c1c', strength = 0.78) {
    this.img.outline(baseHex, strength);
    return this.img;
  }
}

export function downsample96to32(src96) {
  const dst = new Img(32, 32);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      let r = 0, g = 0, b = 0, cnt = 0;
      let darkR = 255, darkG = 255, darkB = 255, minLum = 999;
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          const sx = x * 3 + dx, sy = y * 3 + dy;
          const i = (sy * 96 + sx) * 4;
          if (src96.d[i + 3] >= 180) {
            const pr = src96.d[i], pg = src96.d[i + 1], pb = src96.d[i + 2];
            r += pr; g += pg; b += pb; cnt++;
            const lum = pr * 0.3 + pg * 0.59 + pb * 0.11;
            if (lum < minLum) { minLum = lum; darkR = pr; darkG = pg; darkB = pb; }
          }
        }
      }
      if (cnt >= 3) {
        if (cnt <= 4) {
          dst.put(x, y, [Math.round((r / cnt) * 0.55 + darkR * 0.45), Math.round((g / cnt) * 0.55 + darkG * 0.45), Math.round((b / cnt) * 0.55 + darkB * 0.45), 255]);
        } else {
          dst.put(x, y, [Math.round(r / cnt), Math.round(g / cnt), Math.round(b / cnt), 255]);
        }
      }
    }
  }
  return dst;
}

export function flipH(src) {
  const dst = new Img(src.w, src.h);
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      if (src.d[i + 3] > 0) dst.put(src.w - 1 - x, y, [src.d[i], src.d[i + 1], src.d[i + 2], src.d[i + 3]]);
    }
  }
  return dst;
}

export function upscaleNearest(src, factor = 2) {
  const dst = new Img(src.w * factor, src.h * factor);
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      const a = src.d[i + 3];
      if (!a) continue;
      const c = [src.d[i], src.d[i + 1], src.d[i + 2], a];
      for (let dy = 0; dy < factor; dy++) for (let dx = 0; dx < factor; dx++) dst.put(x * factor + dx, y * factor + dy, c);
    }
  }
  return dst;
}

/** 4프레임 절제된 픽셀 별빛 반짝이 */
export function addPixelLegendSparkles(img, f, accentCols, seed = 1) {
  const out = new Img(img.w, img.h);
  out.blit(img, 0, 0);
  const N = img.w;
  const cols = accentCols.map((h) => rgba(h));
  const isOpaque = (x, y) => x >= 0 && y >= 0 && x < N && y < N && img.d[(y * N + x) * 4 + 3] > 210;
  let placed = 0;
  for (let k = 0; k < 44 && placed < 9; k++) {
    const px = Math.floor(6 + hash2(k, f + 1, seed + 17) * (N - 12));
    const py = Math.floor(6 + hash2(k, f + 9, seed + 31) * (N - 14));
    if (isOpaque(px, py)) continue;
    let near = false;
    for (let dy = -8; dy <= 8 && !near; dy += 4) for (let dx = -8; dx <= 8; dx += 4) if (isOpaque(px + dx, py + dy)) { near = true; break; }
    if (!near) continue;
    const c = cols[(k + f) % cols.length];
    const phase = (k + f) % 4;
    if (phase === 0) {
      out.put(px, py, [255, 255, 255, 245]);
      out.put(px - 1, py, [c[0], c[1], c[2], 220]); out.put(px + 1, py, [c[0], c[1], c[2], 220]);
      out.put(px, py - 1, [c[0], c[1], c[2], 220]); out.put(px, py + 1, [c[0], c[1], c[2], 220]);
    } else if (phase === 1) {
      out.put(px, py, [255, 255, 255, 230]);
      out.put(px - 1, py, [c[0], c[1], c[2], 170]); out.put(px + 1, py, [c[0], c[1], c[2], 170]);
    } else {
      out.put(px, py, [c[0], c[1], c[2], 210]);
    }
    placed++;
  }
  return out;
}
