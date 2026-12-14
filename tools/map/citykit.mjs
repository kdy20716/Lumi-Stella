// 도시 글자 판 그리기 도구 (layouts/*.mjs 가 GRID · PLACED 를 코드로 만들 때 씀)
//   글자 뜻은 layouts/lumina.mjs 맨 위 설명과 같아요.
//   - : 큰길(돌 포장 대로)   = : 인도   : : 광장   . : 풀밭   ~ : 물   % : 외벽
//   t 가로수  l 가로등  p 화분  b_ 벤치  @ 일반 빌딩(PLACED)  대문자 = 이름 있는 건물  숫자 = 출구

/** 결정적 난수 (같은 씨앗이면 같은 도시) */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export class CityGrid {
  constructor(W, H, fill = '=') {
    this.W = W; this.H = H;
    this.g = Array.from({ length: H }, () => Array(W).fill(fill));
    this.placed = [];
  }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  get(x, y) { return this.inb(x, y) ? this.g[y][x] : '%'; }
  set(x, y, c) { if (this.inb(x, y)) this.g[y][x] = c; }
  rect(x0, y0, x1, y1, c, only = null) {
    for (let y = Math.max(0, y0); y <= Math.min(this.H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(this.W - 1, x1); x++) if (!only || only.includes(this.g[y][x])) this.g[y][x] = c;
  }
  /** 원판 / 고리 (타원 비율 ry/rx 를 줄 수 있음) */
  ring(cx, cy, r0, r1, c, only = null, sy = 1) {
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) / sy);
      if (d >= r0 && d < r1 && (!only || only.includes(this.g[y][x]))) this.g[y][x] = c;
    }
  }
  /** 두 점을 잇는 굵은 길 (대각선도 계단 없이 매끈하게) */
  line(x0, y0, x1, y1, wdt, c, only = null) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (x1 - x0) / len, ny = (y1 - y0) / len;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0, t = px * nx + py * ny;
      if (t < -wdt / 2 || t > len + wdt / 2) continue;
      if (Math.abs(px * ny - py * nx) <= wdt / 2 && (!only || only.includes(this.g[y][x]))) this.g[y][x] = c;
    }
  }
  /** 길(-) 둘레 w칸을 인도(=)로 */
  sidewalks(w = 2, road = '-', walk = '=', into = ['#', '.']) {
    const mark = [];
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      if (!into.includes(this.g[y][x])) continue;
      let near = false;
      for (let dy = -w; dy <= w && !near; dy++) for (let dx = -w; dx <= w; dx++) if (this.get(x + dx, y + dy) === road) { near = true; break; }
      if (near) mark.push([x, y]);
    }
    for (const [x, y] of mark) this.g[y][x] = walk;
  }
  /** (x0,y0)~(x1,y1) 이 모두 cells 중 하나인지 */
  all(x0, y0, x1, y1, cells) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!this.inb(x, y) || !cells.includes(this.g[y][x])) return false;
    return true;
  }
  /** 이름 있는 건물: target 가까이에서 w×h 가 lot 글자에 다 들어가고 문 앞(아래 가운데)이 걸을 수 있는 곳 */
  named(letter, w, h, [tx, ty], lot = ['#'], front = ['=', '-', ':']) {
    let best = null, bd = Infinity;
    for (let y = 1; y + h < this.H - 1; y++) for (let x = 1; x + w < this.W - 1; x++) {
      if (!this.all(x, y, x + w - 1, y + h - 1, lot)) continue;
      const dx = x + Math.floor(w / 2), dy = y + h;
      if (!front.includes(this.get(dx, dy)) || !front.includes(this.get(dx, dy + 1))) continue;
      const d = Math.hypot(dx - tx, dy - ty);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (!best) throw new Error(`이름 있는 건물 ${letter} 자리가 없어요`);
    this.rect(best[0], best[1], best[0] + w - 1, best[1] + h - 1, letter);
    // 둘레 한 칸은 인도
    for (let y = best[1] - 1; y <= best[1] + h; y++) for (let x = best[0] - 1; x <= best[0] + w; x++) if (this.get(x, y) === '#') this.set(x, y, '=');
    return { x: best[0], y: best[1], w, h, door: [best[0] + Math.floor(w / 2), best[1] + h] };
  }
  /** 남은 블록(#)을 빌딩으로 빼곡하게: 큰 것부터, 빌딩 사이는 한 칸 골목(=) */
  pack(R, make, { minW = 3, minH = 3, maxW = 9, maxH = 7, lot = '#', gap = 1 } = {}) {
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      if (this.g[y][x] !== lot) continue;
      let done = false;
      for (let h = maxH; h >= minH && !done; h--) for (let w = maxW; w >= minW && !done; w--) {
        if (!this.all(x, y, x + w - 1, y + h - 1, [lot])) continue;
        // 문 앞이 걸을 수 있어야 (아래 가운데)
        const fx = x + Math.floor(w / 2), fc = this.get(fx, y + h);
        if (!['=', '-', ':', lot].includes(fc)) continue;
        this.rect(x, y, x + w - 1, y + h - 1, '@');
        this.placed.push({ x, y, w, h, ...make(x, y, w, h, R) });
        for (let yy = y - gap; yy <= y + h - 1 + gap; yy++) for (let xx = x - gap; xx <= x + w - 1 + gap; xx++) if (this.get(xx, yy) === lot) this.set(xx, yy, '=');
        done = true;
      }
      if (!done) this.g[y][x] = R() < 0.35 ? 'p' : '=';   // 빌딩이 안 들어가는 자투리: 화분 · 인도
    }
  }
  /** 인도 위 가로수 · 가로등: 길에 붙은 인도 칸에 간격을 두고 */
  streetTrees(R, { every = 5, tree = 't', lamp = 'l' } = {}) {
    for (let y = 1; y < this.H - 1; y++) for (let x = 1; x < this.W - 1; x++) {
      if (this.g[y][x] !== '=') continue;
      const touchRoad = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => this.get(x + dx, y + dy) === '-');
      if (!touchRoad) continue;
      // 문 앞(건물 바로 아래 칸)은 비움
      if (/[A-Z@]/.test(this.get(x, y - 1))) continue;
      const k = (x * 3 + y * 7) % every;
      if (k === 0 && R() < 0.85) this.g[y][x] = tree;
      else if (k === 2 && R() < 0.5) this.g[y][x] = lamp;
    }
  }
  border(c = '%', w = 2) {
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (x < w || y < w || x >= this.W - w || y >= this.H - w) this.g[y][x] = c;
  }
  /** 가장자리 출구: side 쪽 가장자리에서 [a, b] 칸을 숫자로, 안쪽으로 길(-)을 이어 줌 */
  exit(digit, side, a, b, depth = 3) {
    for (let k = a; k <= b; k++) for (let d = 0; d < depth; d++) {
      const [x, y] = side === 'N' ? [k, d] : side === 'S' ? [k, this.H - 1 - d] : side === 'W' ? [d, k] : [this.W - 1 - d, k];
      this.set(x, y, d === 0 ? String(digit) : '-');
    }
  }
  text() { return '\n' + this.g.map((r) => r.join('')).join('\n') + '\n'; }
}

/** 도시 빌딩 하나의 모양 (층수 · 벽 색 · 종류) */
export const PALETTE = {
  stone: ['#e2d6c2', '#d2c6b4', '#cfb79a', '#c7b9a3', '#e6d3ae', '#d8b48f', '#efe6d0'],
  glass: ['#8fb4cf', '#9fb0c2', '#a9b4bf', '#b9c3cf', '#7fa6c8', '#c9d0dc', '#6f93b5'],
  brick: ['#b8735a', '#a8644e', '#c98a66', '#9c5a48'],
};
