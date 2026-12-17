// 3D 시험판 (?3d): 포켓몬 4세대(디아루가 · 펄기아)식 화면
//  - 비스듬히 내려다보는 원근 카메라 + 높이가 있는 3D 지형 + 2D 캐릭터 · 나무 빌보드 + 상자형 건물
//  - 지금 쓰는 2D 타일맵 · 그림을 그대로 읽어서 3D 로 세움 (맵 파일을 새로 만들 필요 없음)
//  - 게임 진행 · 서버 연결 없이 맵을 걸어 다니며 "느낌"만 확인하는 용도
import * as THREE from 'three';
import { MapInfo, prop, type TiledMap, type TiledObject } from '@shared/sim/MapInfo';
import { INTERIOR_OF } from '@shared/types';
import { RUN_SPEED, WALK_SPEED, type CharacterMeta, type Manifest } from '../config';
import { touch } from '../ui/Touch';
import { buildInteriorRoom3D, hasInteriorProp3D, makeInteriorProp3D } from './Interior3D';
import { buildTerrainMesh, computeHeights, type Heights } from './Terrain';
import region from '@shared/data/region.json';
import { NPCS } from '@shared/data';

const T = 16;
type Dir = 'down' | 'left' | 'right' | 'up';
type MapWithProps = TiledMap & { properties?: { name: string; value: string | number | boolean }[] };

// ── 불러오기 ─────────────────────────────────────────────
const imgCache = new Map<string, Promise<HTMLImageElement>>();
const loadImg = (src: string) => {
  let p = imgCache.get(src);
  if (!p) { p = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(`그림을 못 불러옴: ${src}`)); i.src = src; }); imgCache.set(src, p); }
  return p;
};
const texCache = new Map<string, THREE.Texture>();
/** 픽셀 그림용 텍스처 (보간 없음) */
export function pixelTex(img: HTMLImageElement | HTMLCanvasElement, key?: string) {
  if (key && texCache.has(key)) return texCache.get(key)!;
  const t = new THREE.Texture(img);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  if (key) texCache.set(key, t);
  return t;
}

// ── 빌보드 (서 있는 2D 그림) ────────────────────────────
//  카메라를 향해 똑바로 선 판. 카메라가 45° 로 내려다보면 2D 3/4 시점 그림과 같은 비율로 보임
export class Billboard {
  readonly mesh: THREE.Mesh;
  private tex: THREE.Texture;
  constructor(base: THREE.Texture, readonly fw: number, readonly fh: number, readonly cols: number, readonly rows: number, originY: number, originX = 0.5) {
    this.tex = base.clone(); this.tex.needsUpdate = true;
    this.tex.repeat.set(1 / cols, 1 / rows);
    // 기준점(발밑 = 위에서 originY 위치)이 원점(땅)에 오도록 판을 옮김 → 그 아래 부분은 땅에 묻힘
    const g = new THREE.PlaneGeometry(fw / T, fh / T);
    g.translate((0.5 - originX) * fw / T, (originY - 0.5) * fh / T, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.tex, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mesh.userData.billboard = { h: fh / T };   // 해 그림자(SunShadows)가 찾는 표시
    this.setFrame(0);
  }
  setFrame(i: number) {
    const c = i % this.cols, r = Math.floor(i / this.cols);
    this.tex.offset.set(c / this.cols, 1 - (r + 1) / this.rows);
  }
}

// ── 캐릭터 (플레이어 · NPC 공용) ─────────────────────────
class Actor {
  readonly bb: Billboard;
  readonly shadow: THREE.Mesh;
  x = 0; y = 0; dir: Dir = 'down'; anim = 'idle';
  private t = 0;
  constructor(readonly meta: CharacterMeta, tex: THREE.Texture, shadowTex: THREE.Texture, rows: number) {
    this.bb = new Billboard(tex, meta.frameWidth, meta.frameHeight, meta.columns, rows, meta.originY, meta.originX);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.55, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
  }
  play(anim: string, dir: Dir) { if (anim !== this.anim || dir !== this.dir) this.t = 0; this.anim = anim; this.dir = dir; }
  update(dt: number, hts: Heights) {
    const a = this.meta.anims[`${this.anim}-${this.dir}`] ?? this.meta.anims[`idle-${this.dir}`];
    this.t += dt;
    if (a) { const n = a.end - a.start + 1; this.bb.setFrame(a.start + (Math.floor((this.t / 1000) * a.fps) % n)); }
    const h = hts.sample(this.x / T, this.y / T);
    this.bb.mesh.position.set(this.x / T, h, this.y / T);
    this.shadow.position.set(this.x / T, h + 0.03, this.y / T - 0.02);
  }
}

// ── 맵 하나를 3D 로 ─────────────────────────────────────
interface Built { group: THREE.Group; info: MapInfo; hts: Heights; interior: boolean; waterTex: THREE.Texture[]; waterMat?: THREE.MeshBasicMaterial; sway: { tex: THREE.Texture; frames: number }[]; buildings: (TiledObject & { door: [number, number] })[]; actors: Actor[]; tall: Tall[] }

async function buildMap(id: string, man: Manifest, maps: Record<string, MapWithProps>): Promise<Built> {
  const raw = maps[id];
  const info = new MapInfo(raw);
  const W = raw.width, H = raw.height;
  const group = new THREE.Group();
  const interior = String(prop(raw, 'interior', '')) === 'true';
  const biome = String(prop(raw, 'biome', ''));
  const biomes = (man as Manifest & { biomes?: Record<string, { tileset: string }> }).biomes ?? {};
  const tilesetImg = await loadImg(biomes[biome]?.tileset ?? man.tileset.path);

  // 1) 바닥 그림: 2D 와 똑같이 타일 레이어를 한 장의 캔버스에 그림
  const cv = document.createElement('canvas'); cv.width = W * T; cv.height = H * T;
  const cx = cv.getContext('2d')!;
  const bg = String(prop(raw, 'bg', ''));
  const bgImg = bg && man.images[bg] ? await loadImg(man.images[bg].path) : null;
  if (bgImg) cx.drawImage(bgImg, 0, 0);
  const off = Number(prop(raw, 'groundOffset', 8));
  const drawLayer = (name: string, o: number, oy = o) => {
    const l = raw.layers.find((x) => x.name === name); if (!l?.data) return;
    l.data.forEach((g0, i) => {
      const g = g0 & 0x1fffffff; if (!g) return;
      const sx = ((g - 1) % 16) * T, sy = Math.floor((g - 1) / 16) * T;
      cx.drawImage(tilesetImg, sx, sy, T, T, (i % W) * T + o, Math.floor(i / W) * T + oy, T, T);
    });
  };
  // 바닥 레이어는 반 칸 밀려 있어서(오토타일) 맨 왼쪽 · 위쪽 가장자리(0..off)만 겹쳐 메움
  if (off) {
    cx.save();
    cx.beginPath();
    cx.rect(0, 0, off, H * T);
    cx.rect(0, 0, W * T, off);
    cx.clip();
    drawLayer('Ground', off - T, off - T);
    drawLayer('Ground', off - T, off);
    drawLayer('Ground', off, off - T);
    cx.restore();
  }
  drawLayer('Ground', off); drawLayer('Decor', 0); drawLayer('Bridge', 0); drawLayer('Cliff', 0);
  // 도시: 차도 · 인도 · 횡단보도 · 광장 바닥을 칸마다 직접 그림 (2D 타일셋엔 없는 무늬)
  const surface = String(prop(raw, 'surface', ''));
  const surf = surface ? surface.split('|') : null;
  if (surf) paintUrban(cx, surf);
  const groundTex = pixelTex(cv);

  // 2) 지형 (실내는 바닥 + 뒷벽)
  const spawn = info.spawns.get('player') ?? info.spawns.get('entry');
  let hts: Heights;
  if (interior) {
    let k = 0; while (k < H && Array.from({ length: W }, (_, x) => info.isBlocked(x, k)).every(Boolean)) k++;
    k = Math.min(k, 4);
    hts = computeHeights({ ...raw, layers: raw.layers.filter((l) => l.name !== 'Cliff') }, undefined);
    group.add(buildInteriorRoom3D(info, groundTex, bgImg, k, T, hts));
  } else {
    hts = computeHeights(raw, spawn ? { x: spawn.x / T, y: spawn.y / T } : undefined);
    // 일반 절벽 무늬: 타일셋 11번째 줄의 절벽 앞면 타일
    const faceTex = pixelTex(tilesetImg, `ts:${biome}`);
    const fu = 1 * T / tilesetImg.width, fv = 11 * T / tilesetImg.height;
    group.add(buildTerrainMesh(hts, groundTex, faceTex, [fu, 1 - fv, fu + T / tilesetImg.width, 1 - fv - T / tilesetImg.height]));
  }

  // 3) 물: 바닥 그림의 빈 곳 아래에서 출렁임
  const waterTex: THREE.Texture[] = [];
  let waterMat: THREE.MeshBasicMaterial | undefined;
  const cave = String(prop(raw, 'cave', '')) === 'true';
  if (cave) group.add(makeCaveWalls(info, W, H, groundTex));
  if (surf) group.add(makeCaveWalls(info, W, H, groundTex, 1.3, (x, y) => surf[y]?.[x] === 'x'));   // 도시 외벽
  if (!interior && !cave) {
    const wk = man.images[`water_${biome}0`] ? `water_${biome}` : 'water';
    for (let f = 0; f < 4; f++) {
      const im = man.images[`${wk}${f}`]; if (!im) continue;
      const t = pixelTex(await loadImg(im.path)).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W, H); t.needsUpdate = true;
      waterTex.push(t);
    }
    if (waterTex.length) {
      waterMat = new THREE.MeshBasicMaterial({ map: waterTex[0] });
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(W, H), waterMat);
      wm.rotation.x = -Math.PI / 2; wm.position.set(W / 2, -0.12, H / 2);
      group.add(wm);
    }
  }

  // 4) 물건: 건물은 상자, 나머지는 서 있는 그림
  const sway: Built['sway'] = [];
  const swayTex = new Map<string, THREE.Texture>();
  const buildings: Built['buildings'] = [];
  const tall: Tall[] = [];
  const shadowTex = pixelTex(await loadImg(man.images.shadow.path), 'shadow');
  for (const o of info.objects) {
    // 비전 기술 장애물: 그림이 생기기 전까지 비슷한 그림을 빌려 씀 (가시덩굴 = 덤불을 짙게)
    const ALIAS: Record<string, string> = { vine: 'bush', boulder: 'rock_big' };
    const type = man.images[o.type] || man.spritesheets[o.type] ? o.type : ALIAS[o.type] ?? o.type;
    const cellX = Number(prop(o, 'cellX', 0)), cellY = Number(prop(o, 'cellY', 0)), cellW = Number(prop(o, 'cellW', 1)), cellH = Number(prop(o, 'cellH', 1));
    const im = man.images[type], sh = man.spritesheets[type];
    const base = hts.at(cellX, cellY).sw;
    const isBuilding = !!man.buildings?.[type] || type === 'house';
    if (type === 'vend' || type === 'tlight') { group.add(makeStreetProp(type, o.x / T, o.y / T, base)); continue; }
    if (String(prop(o, 'blockout', '')) === '1') {
      // 그림이 아직 없는 건물(고층 빌딩 · 백화점 · 아파트) → 층수만큼 솟은 회색 상자
      const t = makeBlockout(o, type, cellX, cellY, cellW, cellH, base);
      group.add(t.mesh); tall.push(t);
      // 들어갈 수 있는 도시형 시설 (센터 · 마트 · 체육관): 1층 가운데 문
      if (prop(o, 'interact', '') || prop(o, 'interior', '')) buildings.push(Object.assign(o, { door: [Number(prop(o, 'doorCellX', cellX + Math.floor(cellW / 2))), cellY + 1] as [number, number] }));
      continue;
    }
    if (im && isBuilding && im.h / T > cellH) {
      const bimg = await loadImg(im.path);
      const tex = pixelTex(bimg, `img:${type}`);
      group.add(makeBuilding(bimg, tex, type, cellX, cellY, cellW, cellH, base, man.buildings?.[type]?.chimneyX));
      const doorX = Number(prop(o, 'doorCellX', cellX + (man.buildings?.[type]?.doorCell ?? Math.floor(cellW / 2))));
      buildings.push(Object.assign(o, { door: [doorX, cellY + 1] as [number, number] }));
      continue;
    }
    // 동서남북의 탑: 납작한 그림 대신 진짜 돌탑 (팔각 기둥 + 톱니 난간 + 빛받이 수정)
    if (type === 'spire') {
      const cx = cellX + cellW / 2, cz = cellY + 1 - cellH / 2, y0 = hts.sample(cx, Math.min(H - 0.01, cellY + 0.5));
      group.add(makeSpire(cx, y0, cz));
      continue;
    }
    if (interior && hasInteriorProp3D(type) && im) {
      const pimg = await loadImg(im.path);
      const ptex = pixelTex(pimg, `img:${type}`);
      const prop3d = makeInteriorProp3D(type, o, ptex, im.w, im.h, W, shadowTex, T);
      if (prop3d) { group.add(prop3d); continue; }
    }
    let bb: Billboard | null = null;
    if (sh) {
      const img = await loadImg(sh.path);
      let t = swayTex.get(type);
      if (!t) { t = pixelTex(img, `sheet:${type}`); swayTex.set(type, t); }
      bb = new Billboard(t, sh.frameWidth, sh.frameHeight, sh.frames, Math.max(1, Math.round(img.height / sh.frameHeight)), sh.originY);
      bb.setFrame(Number(prop(o, 'frameOffset', 0)) % sh.frames);
      if (sh.frames > 1 && type !== 'fence') sway.push({ tex: (bb.mesh.material as THREE.MeshBasicMaterial).map!, frames: sh.frames });
    } else if (im) {
      const t = pixelTex(await loadImg(im.path), `img:${type}`);
      bb = new Billboard(t, im.w, im.h, 1, 1, im.originY);
    }
    if (!bb) continue;
    if (o.type === 'vine' && type !== 'vine') (bb.mesh.material as THREE.MeshBasicMaterial).color.set(0x6a8a4a);
    const gx = o.x / T, gz = interior && cellY === 3 && cellH === 1 ? 3.16 : o.y / T;
    bb.mesh.position.set(gx, hts.sample(gx, Math.min(H - 0.01, gz - 0.01)), gz);
    group.add(bb.mesh);
    if (['oak', 'oak_apple', 'pine', 'oak_autumn', 'pine_snow', 'palm', 'rock', 'bush', 'lamp'].includes(type)) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(type.startsWith('oak') || type === 'pine' ? 2.2 : 1, type.startsWith('oak') || type === 'pine' ? 0.8 : 0.4), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }));
      s.rotation.x = -Math.PI / 2; s.position.set(gx, bb.mesh.position.y + 0.02, gz - 0.1);
      group.add(s);
    }
  }

  // 5) 이 맵에 사는 사람만 (일정표에 이 맵이 있는 주민을 그 자리에) — 다른 마을 주민을 빌려 오지 않음
  const actors: Actor[] = [];
  for (const n of Object.values(NPCS)) {
    const at = (n.schedule ?? []).map((e) => e.map === id && info.spawnList.find((s) => s.name === e.to)).find(Boolean);
    const meta = at && man.characters[n.sprite]; if (!at || !meta) continue;
    const img = await loadImg(meta.path);
    const a = new Actor(meta, pixelTex(img, `char:${n.sprite}`), shadowTex, Math.round(img.height / meta.frameHeight));
    a.x = at.x; a.y = at.y + 5; a.play('idle', 'down');
    group.add(a.bb.mesh, a.shadow); actors.push(a);
  }
  // 마을 텃밭: 옅은 흙빛 바닥 + 나무 말뚝
  for (const z of info.farmZones) {
    if (id === 'farm') break;
    const y0 = hts.sample(z.x + z.w / 2, z.y + z.h / 2) + 0.03;
    const soil = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.h), new THREE.MeshBasicMaterial({ color: 0x7a5230, transparent: true, opacity: 0.45, depthWrite: false }));
    soil.rotation.x = -Math.PI / 2; soil.position.set(z.x + z.w / 2, y0, z.y + z.h / 2); group.add(soil);
    const post = new THREE.BoxGeometry(0.16, 0.5, 0.16), pm = new THREE.MeshBasicMaterial({ color: 0x8a5a32 });
    const put = (x: number, zz: number) => { const p = new THREE.Mesh(post, pm); p.position.set(x, y0 + 0.25, zz); group.add(p); };
    for (let i = 0; i <= z.w; i++) { put(z.x + i, z.y); put(z.x + i, z.y + z.h); }
    for (let j = 1; j < z.h; j++) { put(z.x, z.y + j); put(z.x + z.w, z.y + j); }
  }
  return { group, info, hts, interior, waterTex, waterMat, sway, buildings, actors, tall };
}

/** 건물 그림 분석 결과 (그림 한 장에서 벽 · 지붕 · 처마 위치를 찾아냄) */
interface BldShape {
  data: ImageData; w: number; h: number;
  wallL: number; wallR: number;          // 벽 좌우 (px)
  roofTop: number; roofBottom: number;   // 지붕 위 · 아래 줄 (px). 지붕이 없으면 roofBottom = 벽 시작
  eaveL: number; eaveR: number;          // 처마 (지붕 맨 아래 줄) 좌우
  topL: number; topR: number;            // 지붕 꼭대기 줄 좌우 → 용마루 길이
  pitched: boolean;                      // 경사 지붕을 찾았는지 (못 찾으면 평지붕 + 앞면 장식판)
}
const shapeCache = new Map<HTMLImageElement, BldShape>();
function analyzeBuilding(img: HTMLImageElement): BldShape {
  const hit = shapeCache.get(img); if (hit) return hit;
  const w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d')!; cx.drawImage(img, 0, 0);
  const data = cx.getImageData(0, 0, w, h);
  const span: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    let L = -1, R = -1;
    for (let x = 0; x < w; x++) if (data.data[(y * w + x) * 4 + 3] > 128) { if (L < 0) L = x; R = x; }
    span.push([L, R]);
  }
  const med = (a: number[]) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
  const low = span.slice(Math.floor(h * 0.65)).filter(([L]) => L >= 0);
  const wallL = med(low.map((s) => s[0])), wallR = med(low.map((s) => s[1]));
  const wallW = wallR - wallL + 1;
  let roofTop = span.findIndex(([L, R]) => L >= 0 && R - L + 1 >= wallW * 0.5);
  if (roofTop < 0) roofTop = 0;
  // 지붕 = 위가 좁고 아래로 갈수록 넓어지는 사다리꼴. 폭이 벽 폭만큼 꽉 차는 첫 줄(처마 들보)부터 벽
  let roofBottom = -1;
  for (let y = roofTop + 1; y < h - 3; y++) if (span[y][0] >= 0 && span[y][0] <= wallL + 1 && span[y][1] >= wallR - 1) { roofBottom = y; break; }
  const eave = [wallL, wallR];
  const topW = span[roofTop][1] - span[roofTop][0] + 1;
  // 지붕 줄마다 빈틈 없이 꽉 차 있어야 경사 지붕 (체육관처럼 탑 두 개 사이가 빈 그림은 평지붕으로)
  const filled = (yy: number) => { const [L, R] = span[yy]; if (L < 0) return false; let n = 0; for (let x = L; x <= R; x++) if (data.data[(yy * w + x) * 4 + 3] > 128) n++; return n >= (R - L + 1) * 0.85; };
  let roofSolid = true; for (let y = roofTop; y < roofBottom; y++) if (!filled(y)) { roofSolid = false; break; }
  const pitched = roofSolid && roofBottom - roofTop >= 8 && roofBottom < h - 8 && topW < wallW - 4;
  let s: BldShape;
  if (pitched) {
    s = { data, w, h, wallL, wallR, roofTop, roofBottom, eaveL: eave[0], eaveR: eave[1], topL: span[roofTop][0], topR: span[roofTop][1], pitched };
  } else {
    // 평지붕: 아래에서부터 벽 폭이 꽉 찬 줄까지를 벽 상자로, 그 위는 앞면 장식판(탑 · 돔 등)
    const solid = (yy: number) => { let n = 0; for (let x = wallL; x <= wallR; x++) if (data.data[(yy * w + x) * 4 + 3] > 128) n++; return n >= wallW * 0.92; };
    let y = h - 1; while (y > 0 && !solid(y)) y--;   // 맨 아래 계단처럼 덜 찬 줄은 건너뜀
    while (y > 0 && solid(y - 1)) y--;
    s = { data, w, h, wallL, wallR, roofTop, roofBottom: y, eaveL: wallL, eaveR: wallR, topL: wallL, topR: wallR, pitched };
  }
  shapeCache.set(img, s);
  return s;
}

/** 한 줄에서 가장 많이 쓰인 색 (창문 · 문을 빼고 벽 바탕색을 얻는 용도) */
function rowMode(s: BldShape, y: number, x0: number, x1: number) {
  const cnt = new Map<number, number>(); let best = 0, bestN = 0;
  for (let x = x0; x <= x1; x++) {
    const i = (y * s.w + x) * 4, d = s.data.data;
    if (d[i + 3] < 128) continue;
    const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    const n = (cnt.get(k) ?? 0) + 1; cnt.set(k, n);
    if (n > bestN) { bestN = n; best = k; }
  }
  return bestN ? `#${best.toString(16).padStart(6, '0')}` : '';
}

/** 옆벽 · 뒷벽 그림: 앞벽의 줄별 바탕색(띠 무늬 · 토대 · 처마 밑 장식)을 이어 칠하고, 양 끝에 앞벽 모서리 기둥을 그대로 복사 */
function sideWallTex(s: BldShape, widthPx: number, key: string) {
  const hit = texCache.get(key); if (hit) return hit;
  const y0 = s.roofBottom, hh = s.h - y0;
  const cv = document.createElement('canvas'); cv.width = Math.max(8, widthPx); cv.height = Math.max(1, hh);
  const cx = cv.getContext('2d')!;
  for (let y = 0; y < hh; y++) { const c = rowMode(s, y0 + y, s.wallL, s.wallR); if (c) { cx.fillStyle = c; cx.fillRect(0, y, cv.width, 1); } }
  const src = document.createElement('canvas'); src.width = s.w; src.height = s.h; src.getContext('2d')!.putImageData(s.data, 0, 0);
  const post = 3;
  cx.drawImage(src, s.wallL, y0, post, hh, 0, 0, post, hh);
  cx.drawImage(src, s.wallR - post + 1, y0, post, hh, cv.width - post, 0, post, hh);
  return pixelTex(cv, key);
}

/** 건물: 4세대처럼 벽 네 면이 다 막힌 상자 + 처마가 튀어나온 경사 지붕(앞 · 뒤 경사면 + 양옆 삼각 경사면)
 *  - 앞벽 · 앞 지붕 = 원래 2D 그림, 옆벽 · 뒷벽 = 앞벽 무늬로 만든 그림, 옆 지붕 = 지붕 그림 가운데를 늘려 씀
 *  - 해는 왼쪽 위: 왼쪽 면은 조금, 오른쪽 · 뒤쪽 면은 더 어둡게 */
export function makeBuilding(img: HTMLImageElement, tex: THREE.Texture, key: string, cellX: number, cellY: number, cellW: number, cellH: number, base: number, chimneyX?: number | null, glowTex?: THREE.Texture | null) {
  const s = analyzeBuilding(img);
  const { w, h } = s;
  const grp = new THREE.Group();
  const D = cellH;
  const sx0 = cellX + cellW / 2 - w / T / 2;            // 그림 왼쪽 끝의 월드 x
  const X = (px: number) => sx0 + px / T;
  const U = (px: number) => px / w, V = (py: number) => 1 - py / h;
  const z1 = cellY + 1, z0 = z1 - D, y0 = base;
  const wx0 = X(s.wallL), wx1 = X(s.wallR + 1);
  const Hw = (h - s.roofBottom) / T, y1 = y0 + Hw;

  type Buf = { pos: number[]; uv: number[]; col: number[] };
  const mk = (): Buf => ({ pos: [], uv: [], col: [] });
  const quad = (b: Buf, p: number[][], q: number[][], c: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { b.pos.push(...p[i]); b.uv.push(...q[i]); b.col.push(c, c, c); } };
  const tri = (b: Buf, p: number[][], q: number[][], c: number) => { for (const i of [0, 1, 2]) { b.pos.push(...p[i]); b.uv.push(...q[i]); b.col.push(c, c, c); } };
  const toMesh = (b: Buf, map: THREE.Texture, alpha = true) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: alpha ? 0.5 : 0, side: THREE.DoubleSide }));
  };

  // ── 벽 상자 ──
  const front = mk(), sides = mk();
  const fv0 = V(s.h), fv1 = V(s.roofBottom);
  quad(front, [[wx0, y1, z1], [wx0, y0, z1], [wx1, y0, z1], [wx1, y1, z1]], [[U(s.wallL), fv1], [U(s.wallL), fv0], [U(s.wallR + 1), fv0], [U(s.wallR + 1), fv1]], 1);
  const sideTex = sideWallTex(s, Math.round(D * T), `side:${key}:${D}`);
  const backTex = sideWallTex(s, s.wallR - s.wallL + 1, `back:${key}`);
  quad(sides, [[wx0, y1, z0], [wx0, y0, z0], [wx0, y0, z1], [wx0, y1, z1]], [[0, 1], [0, 0], [1, 0], [1, 1]], 0.82);   // 왼쪽 (해 쪽)
  quad(sides, [[wx1, y1, z1], [wx1, y0, z1], [wx1, y0, z0], [wx1, y1, z0]], [[0, 1], [0, 0], [1, 0], [1, 1]], 0.66);   // 오른쪽
  const back = mk();
  quad(back, [[wx1, y1, z0], [wx1, y0, z0], [wx0, y0, z0], [wx0, y1, z0]], [[0, 1], [0, 0], [1, 0], [1, 1]], 0.6);
  grp.add(toMesh(sides, sideTex, false), toMesh(back, backTex, false));

  const roof = mk();
  if (s.pitched) {
    // ── 경사 지붕 ──
    const ov = 0.28;                                   // 앞뒤 처마 길이
    const ex0 = X(s.eaveL) - 0.14, ex1 = X(s.eaveR + 1) + 0.14;   // 좌우 처마 (벽보다 살짝 튀어나옴)
    const zf = z1 + ov, zb = z0 - ov, zc = (z0 + z1) / 2;
    const rp = (s.roofBottom - s.roofTop) / T;         // 그림 속 지붕 높이 (칸)
    // 세로 보정 45° 화면에서 앞 경사면의 화면 높이 = 솟은 높이 + 깊이 → 그림 속 지붕 높이와 같아지게
    const R = Math.max(0.6, rp - (zf - zc));
    const yr = y1 + R;
    let rx0 = X(s.topL), rx1 = X(s.topR + 1);
    if (rx1 - rx0 < 0.2) { const m = (rx0 + rx1) / 2; rx0 = m - 0.1; rx1 = m + 0.1; }
    const vT = V(s.roofTop), vB = V(s.roofBottom);
    // 앞 경사면 (원래 지붕 그림)
    quad(roof, [[rx0, yr, zc], [ex0, y1, zf], [ex1, y1, zf], [rx1, yr, zc]], [[U(s.topL), vT], [U(s.eaveL), vB], [U(s.eaveR + 1), vB], [U(s.topR + 1), vT]], 1);
    // 뒤 경사면 (거의 안 보임, 같은 그림)
    quad(roof, [[rx1, yr, zc], [ex1, y1, zb], [ex0, y1, zb], [rx0, yr, zc]], [[U(s.topR + 1), vT], [U(s.eaveR + 1), vB], [U(s.eaveL), vB], [U(s.topL), vT]], 0.62);
    // 양옆 삼각 경사면: 지붕 그림 가운데 띠(기와 줄무늬)를 씀
    const um = U((s.topL + s.topR) / 2), du = 6 / w;
    tri(roof, [[ex0, y1, zb], [ex0, y1, zf], [rx0, yr, zc]], [[um - du, vB], [um + du, vB], [um, vT]], 0.8);
    tri(roof, [[ex1, y1, zf], [ex1, y1, zb], [rx1, yr, zc]], [[um - du, vB], [um + du, vB], [um, vT]], 0.64);
    // 처마 밑 그늘 (아래에서 보이는 판 - 벽과 지붕 사이 틈 막기)
    quad(roof, [[ex0, y1 - 0.008, zb], [ex0, y1 - 0.008, zf], [ex1, y1 - 0.008, zf], [ex1, y1 - 0.008, zb]], [[um - du, vB], [um - du, vB], [um + du, vB], [um + du, vB]], 0.35);
    // 굴뚝: 그림의 굴뚝 위치에 작은 상자
    if (chimneyX != null) {
      const cxw = X(chimneyX), cz = zc + 0.35, cw = 0.42, ch = R * 0.75 + 0.7;
      const cy0 = y1 + R * (1 - (cz - zc) / (zf - zc)) - 0.2;
      const cu = U(chimneyX), cvv = V(Math.max(0, s.roofTop - 3));
      const c = mk();
      const box = (x0: number, x1: number, zA: number, zB: number, ya: number, yb: number) => {
        const q = [[cu, cvv], [cu, cvv], [cu, cvv], [cu, cvv]];
        quad(c, [[x0, yb, zB], [x0, ya, zB], [x1, ya, zB], [x1, yb, zB]], q, 0.95);
        quad(c, [[x0, yb, zA], [x0, ya, zA], [x0, ya, zB], [x0, yb, zB]], q, 0.8);
        quad(c, [[x1, yb, zB], [x1, ya, zB], [x1, ya, zA], [x1, yb, zA]], q, 0.65);
        quad(c, [[x0, yb, zA], [x0, yb, zB], [x1, yb, zB], [x1, yb, zA]], q, 0.5);
      };
      box(cxw - cw / 2, cxw + cw / 2, cz - cw / 2, cz + cw / 2, cy0, cy0 + ch);
      grp.add(toMesh(c, tex, false));
      grp.userData.chimney = { x: cxw, y: cy0 + ch + 0.08, z: cz };
    }
  } else {
    // ── 평지붕 + 앞면 장식판 (체육관 · 풍차처럼 경사 지붕이 아닌 그림) ──
    const topC = rowMode(s, s.roofBottom + 1, s.wallL, s.wallR) || '#888888';
    const flat = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, D), new THREE.MeshBasicMaterial({ color: new THREE.Color(topC).multiplyScalar(0.85), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    flat.rotation.x = -Math.PI / 2; flat.position.set((wx0 + wx1) / 2, y1 + 0.02, (z0 + z1) / 2);
    grp.add(flat);
    // 벽 위로 솟은 부분(탑 · 돔 · 깃발)은 앞벽 위에 서 있는 판으로
    if (s.roofBottom > 0) {
      const top = (s.roofBottom - Math.max(0, s.roofTop - 10)) / T;
      const ty = Math.max(0, s.roofTop - 10);
      quad(roof, [[X(0), y1 + top, z1], [X(0), y1, z1], [X(w), y1, z1], [X(w), y1 + top, z1]], [[0, V(ty)], [0, V(s.roofBottom)], [1, V(s.roofBottom)], [1, V(ty)]], 1);
    }
  }
  const frontMesh = toMesh(front, tex), roofMesh = toMesh(roof, tex);
  grp.add(frontMesh, roofMesh);

  if (glowTex) {
    const gm = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    gm.userData = { noTint: true, isWindowGlow: true };
    const gw = toMesh(front, glowTex);
    gw.material = gm;
    gw.position.z = 0.025;
    grp.add(gw);
    grp.userData.glowMat = gm;
  }

  // 바닥 그늘: 건물 둘레가 땅에 붙어 보이게 (polygonOffset으로 Z-파이팅 방지)
  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(wx1 - wx0 + 0.5, D + 0.45),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  ao.rotation.x = -Math.PI / 2; ao.position.set((wx0 + wx1) / 2 + 0.12, y0 + 0.024, (z0 + z1) / 2 + 0.1);
  grp.add(ao);

  const fadeMats: THREE.MeshBasicMaterial[] = [];
  grp.traverse((obj) => { if (obj instanceof THREE.Mesh && obj !== ao && obj.material instanceof THREE.MeshBasicMaterial && !obj.material.userData?.isWindowGlow) fadeMats.push(obj.material); });
  grp.userData.tall = { mesh: grp, x0: wx0, x1: wx1, z0: z1, z1, h: Math.max(3.5, h / T), mats: fadeMats, faded: false } satisfies Tall;
  // 앞벽 윗변 (풍차 날개처럼 앞벽에 붙이는 장식의 기준)
  grp.userData.front = { x: (wx0 + wx1) / 2, y: y1, z: z1 };
  return grp;
}

/** 블록아웃 건물 (그림이 생기기 전 규모 확인용): 층마다 창문 띠가 있는 상자 + 옥상 난간 · 1층 입구 · 이름판
 *  한 층 = 0.75칸. 플레이어를 가리면 반투명해짐 (Tall.mats 로 투명도 조절) */
export interface Tall { mesh: THREE.Group; x0: number; x1: number; z0: number; z1: number; h: number; mats: THREE.MeshBasicMaterial[]; faded: boolean }
const FLOOR_H = 0.75;
type Ctx2D = CanvasRenderingContext2D;
const AWNINGS = ['#d8473d', '#2f8f5b', '#2f6fb3', '#e0a02a', '#8a4fb0', '#d06a2c', '#3a9aa0'];
/** 빌딩 벽면 (style: glass 유리 커튼월 · stone 돌 벽 + 창틀 · 코니스 · 발코니 · brick 벽돌 + 흰 창틀) */
function paintFacade(cx: Ctx2D, style: string, base: THREE.Color, Wp: number, Hf: number, nF: number, fh: number, rnd: () => number, hex: (c: THREE.Color) => string, front: boolean) {
  if (style === 'glass') {
    const pane = base.clone().lerp(new THREE.Color('#3f6f9a'), 0.55);
    const grad = cx.createLinearGradient(0, 0, 0, Hf);
    grad.addColorStop(0, hex(pane.clone().multiplyScalar(1.18))); grad.addColorStop(1, hex(pane.clone().multiplyScalar(0.82)));
    cx.fillStyle = grad; cx.fillRect(0, 0, Wp, Hf);
    // 하늘 반사 줄기 (비스듬한 밝은 띠)
    cx.save(); cx.globalAlpha = 0.16; cx.fillStyle = '#ffffff';
    for (let k = 0; k < 3; k++) { const x0 = (rnd() * Wp * 1.4) - Wp * 0.2; cx.beginPath(); cx.moveTo(x0, 0); cx.lineTo(x0 + 6 + rnd() * 6, 0); cx.lineTo(x0 - Hf * 0.5 + 6, Hf); cx.lineTo(x0 - Hf * 0.5, Hf); cx.fill(); }
    cx.restore();
    // 멀리언(세로 창살) · 층 띠
    const mull = hex(base.clone().multiplyScalar(0.55));
    for (let x = 0; x < Wp; x += 4) { cx.fillStyle = mull; cx.fillRect(x, 0, 1, Hf); }
    for (let f = 0; f <= nF; f++) { const y = f * fh; cx.fillStyle = hex(base.clone().multiplyScalar(1.05)); cx.fillRect(0, y, Wp, 2); cx.fillStyle = mull; cx.fillRect(0, y + 2, Wp, 1); }
    // 불 켜진 사무실 몇 칸
    for (let i = 0; i < (Wp * nF) / 40; i++) { const x = Math.floor(rnd() * (Wp / 4)) * 4 + 1, y = Math.floor(rnd() * nF) * fh + 3; cx.fillStyle = 'rgba(255,236,170,.35)'; cx.fillRect(x, y, 3, fh - 4); }
    // 모서리 기둥
    cx.fillStyle = hex(base.clone().multiplyScalar(0.7)); cx.fillRect(0, 0, 2, Hf); cx.fillRect(Wp - 2, 0, 2, Hf);
    return;
  }
  const brick = style === 'brick';
  if (brick) {   // 벽돌 줄눈
    cx.fillStyle = hex(base.clone().multiplyScalar(0.82));
    for (let y = 0; y < Hf; y += 3) { cx.fillRect(0, y, Wp, 1); for (let x = ((y / 3) % 2) * 3; x < Wp; x += 6) cx.fillRect(x, y, 1, 3); }
    // 모서리 돌 (흰 퀸)
    cx.fillStyle = '#e8e2d6'; for (let y = 0; y < Hf; y += 6) { cx.fillRect(0, y, y % 12 ? 2 : 4, 3); cx.fillRect(Wp - (y % 12 ? 2 : 4), y, y % 12 ? 2 : 4, 3); }
  }
  const light = hex(base.clone().multiplyScalar(1.14)), shade = hex(base.clone().multiplyScalar(0.7));
  const frame = brick ? '#efe9dc' : light, glassC = '#4f6f8d', glassH = '#9cc0dc';
  const n = Math.max(1, Math.floor((Wp - 4) / 7)), step = (Wp - 4) / n;
  const balcony = !brick && front && rnd() < 0.6;
  for (let f = 0; f < nF; f++) {
    const y = f * fh;
    for (let i = 0; i < n; i++) {
      const x = Math.round(2 + i * step + step / 2 - 2.5);
      cx.fillStyle = frame; cx.fillRect(x - 1, y + 2, 7, 9);
      cx.fillStyle = glassC; cx.fillRect(x, y + 3, 5, 7);
      cx.fillStyle = glassH; cx.fillRect(x, y + 3, 5, 1); cx.fillRect(x, y + 3, 1, 7);
      if (rnd() < 0.18) { cx.fillStyle = 'rgba(255,226,150,.55)'; cx.fillRect(x + 1, y + 4, 4, 5); }   // 불 켜진 창
      cx.fillStyle = shade; cx.fillRect(x + 2, y + 3, 1, 7);   // 창살
      if (!brick && f % 2 === 0) { cx.fillStyle = light; cx.fillRect(x - 1, y + 1, 7, 1); }   // 창 위 장식
    }
    if (balcony && f % 2 === 1 && f < nF - 1) {   // 발코니 난간
      cx.fillStyle = '#3d3f46'; cx.fillRect(3, y + 10, Wp - 6, 1);
      for (let x = 3; x < Wp - 3; x += 2) cx.fillRect(x, y + 8, 1, 2);
    }
    if (f % 3 === 2) { cx.fillStyle = shade; cx.fillRect(0, y + fh - 1, Wp, 1); cx.fillStyle = light; cx.fillRect(0, y + fh - 2, Wp, 1); }   // 코니스
  }
  // 맨 위 처마 (두꺼운 코니스)
  cx.fillStyle = light; cx.fillRect(0, 0, Wp, 2); cx.fillStyle = shade; cx.fillRect(0, 2, Wp, 1);
}
/** 1층: 앞면은 색색 차양 상점가 + 진열창 + 가운데 입구, 이름판 */
function paintLobby(cx: Ctx2D, front: boolean, accent: string, label: string, base: THREE.Color, Wp: number, Hp: number, lobby: number, rnd: () => number, hex: (c: THREE.Color) => string, style: string) {
  const ly = Hp - lobby, wall = style === 'glass' ? new THREE.Color('#5b6470') : base.clone().multiplyScalar(0.8);
  cx.fillStyle = hex(wall); cx.fillRect(0, ly, Wp, lobby);
  cx.fillStyle = hex(wall.clone().multiplyScalar(0.7)); cx.fillRect(0, ly, Wp, 1);
  if (!front) { for (let x = 3; x + 5 <= Wp - 3; x += 8) { cx.fillStyle = '#4f6f8d'; cx.fillRect(x, ly + 4, 5, 7); } return; }
  const shops = Math.max(1, Math.round(Wp / 22)), sw = Wp / shops, mid = Math.floor(shops / 2);
  for (let i = 0; i < shops; i++) {
    const x0 = Math.round(i * sw) + 1, w = Math.round(sw) - 2, col = accent || AWNINGS[Math.floor(rnd() * AWNINGS.length)];
    // 진열창 · 문
    cx.fillStyle = '#3c5266'; cx.fillRect(x0 + 1, ly + 6, w - 2, lobby - 6);
    cx.fillStyle = '#9cc0dc'; cx.fillRect(x0 + 1, ly + 6, w - 2, 1);
    for (let k = 0; k < 4; k++) { cx.fillStyle = AWNINGS[Math.floor(rnd() * AWNINGS.length)]; cx.fillRect(x0 + 2 + Math.floor(rnd() * (w - 5)), ly + 10 + Math.floor(rnd() * 3), 2, 2); }   // 진열 상품
    if (i === mid) { const dw = Math.min(8, w - 4), dx = Math.round(x0 + w / 2 - dw / 2); cx.fillStyle = '#2a3440'; cx.fillRect(dx, ly + 6, dw, lobby - 6); cx.fillStyle = '#e8c070'; cx.fillRect(dx + dw - 2, ly + 11, 1, 1); }
    // 줄무늬 차양
    for (let x = x0; x < x0 + w; x++) { cx.fillStyle = ((x - x0) >> 1) % 2 ? '#f4f1ea' : col; cx.fillRect(x, ly + 2, 1, 4); }
    cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(x0, ly + 6, w, 1);
    for (let x = x0; x < x0 + w; x += 2) { cx.fillStyle = col; cx.fillRect(x, ly + 6, 1, 1); }
  }
  if (label) {
    cx.font = 'bold 7px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const tw = Math.min(Wp - 4, cx.measureText(label).width + 6);
    cx.fillStyle = accent || 'rgba(20,24,32,.88)'; cx.fillRect(Wp / 2 - tw / 2, ly - 10, tw, 9);
    cx.fillStyle = '#fff6d8'; cx.fillText(label, Wp / 2, ly - 5.5, Wp - 6);
  }
}
export function blockoutTex(kind: string, color: string, wCells: number, floors: number, front: boolean, label: string, key: string, accent = '', style = '') {
  const hit = texCache.get(key); if (hit) return hit;
  const fh = 12, lobby = 16, Wp = Math.max(16, Math.round(wCells * 16)), Hp = floors * fh + lobby - fh;
  // 2배 해상도로 그림: 무늬는 같고 이름판 글자만 또렷해짐
  const cv = document.createElement('canvas'); cv.width = Wp * 2; cv.height = Hp * 2;
  const cx = cv.getContext('2d')!; cx.scale(2, 2);
  const base = new THREE.Color(color), dark = base.clone().multiplyScalar(0.72), glass = kind === 'apart' ? '#5f7c93' : '#4e6f8c', glassHi = '#8fb1cc';
  cx.fillStyle = `#${base.getHexString()}`; cx.fillRect(0, 0, Wp, Hp);
  const seed = [...key].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = (() => { let s = seed || 1; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); })();
  const hex = (c: THREE.Color) => `#${c.getHexString()}`;
  if (style && kind !== 'factory') {
    paintFacade(cx, style, base, Wp, Hp - lobby, floors - 1, fh, rnd, hex, front);
    paintLobby(cx, front, accent, label, base, Wp, Hp, lobby, rnd, hex, style);
    return pixelTex(cv, key);
  }
  // 층 띠 + 창문
  for (let f = 0; f < floors - 1; f++) {
    const y = f * fh;
    cx.fillStyle = `#${dark.getHexString()}`; cx.fillRect(0, y + fh - 1, Wp, 1);
    if (kind === 'factory') {   // 공장: 층마다 위쪽 가로 띠창
      cx.fillStyle = glass; cx.fillRect(3, y + 2, Wp - 6, 3); cx.fillStyle = glassHi; cx.fillRect(3, y + 2, Wp - 6, 1);
      for (let x = 3; x < Wp - 3; x += 8) { cx.fillStyle = `#${dark.getHexString()}`; cx.fillRect(x, y + 2, 1, 3); }
      continue;
    }
    const step = kind === 'apart' ? 10 : 6, ww = kind === 'apart' ? 6 : 4;
    for (let x = 3; x + ww <= Wp - 3; x += step) {
      cx.fillStyle = glass; cx.fillRect(x, y + 3, ww, 6);
      cx.fillStyle = glassHi; cx.fillRect(x, y + 3, ww, 1);
      if (kind === 'apart') { cx.fillStyle = `#${dark.getHexString()}`; cx.fillRect(x - 1, y + 9, ww + 2, 1); }
    }
  }
  // 1층(로비): 앞면엔 유리문 + 이름판
  const ly = Hp - lobby;
  cx.fillStyle = `#${dark.getHexString()}`; cx.fillRect(0, ly, Wp, 2);
  if (front && kind === 'factory') {   // 공장 정면: 큰 셔터문 두 개
    for (const fx of [0.3, 0.7]) { const dw = Math.min(22, Math.floor(Wp * 0.22)), dx = Math.floor(Wp * fx - dw / 2); cx.fillStyle = '#5d5e62'; cx.fillRect(dx, ly + 2, dw, lobby - 2); cx.fillStyle = '#6f7075'; for (let yy = ly + 4; yy < Hp; yy += 3) cx.fillRect(dx, yy, dw, 1); }
    if (label) { cx.font = 'bold 7px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; const tw = Math.min(Wp - 4, cx.measureText(label).width + 6); cx.fillStyle = 'rgba(20,24,32,.85)'; cx.fillRect(Wp / 2 - tw / 2, ly - 9, tw, 9); cx.fillStyle = '#fff6d8'; cx.fillText(label, Wp / 2, ly - 4.5, Wp - 6); }
  } else if (front && accent) {
    // 도시형 시설 (센터 · 마트 · 호텔 · 체육관): 1층 전면 유리 + 색 띠 차양 + 색 이름판
    cx.fillStyle = accent; cx.fillRect(0, ly - 4, Wp, 6);
    cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(0, ly - 4, Wp, 1);
    cx.fillStyle = glass; cx.fillRect(3, ly + 4, Wp - 6, lobby - 5);
    cx.fillStyle = glassHi; cx.fillRect(3, ly + 4, Wp - 6, 1);
    for (let x = 3; x < Wp - 3; x += 12) { cx.fillStyle = `#${dark.getHexString()}`; cx.fillRect(x, ly + 4, 1, lobby - 5); }
    const dw = Math.min(16, Wp - 8), dx = Math.floor(Wp / 2 - dw / 2);
    cx.fillStyle = '#2f3d4a'; cx.fillRect(dx, ly + 5, dw, lobby - 5); cx.fillStyle = glassHi; cx.fillRect(dx + 1, ly + 6, dw / 2 - 2, lobby - 7); cx.fillRect(dx + dw / 2 + 1, ly + 6, dw / 2 - 2, lobby - 7);
    if (label) {
      cx.font = 'bold 8px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const tw = Math.min(Wp - 4, cx.measureText(label).width + 8), py = Math.max(1, ly - 16);
      cx.fillStyle = accent; cx.fillRect(Wp / 2 - tw / 2, py, tw, 11);
      cx.fillStyle = '#ffffff'; cx.fillRect(Wp / 2 - tw / 2, py, tw, 1);
      cx.fillStyle = '#ffffff'; cx.fillText(label, Wp / 2, py + 6, Wp - 6);
    }
  } else if (front) {
    const dw = Math.min(16, Wp - 8), dx = Math.floor(Wp / 2 - dw / 2);
    cx.fillStyle = '#3b4b5a'; cx.fillRect(dx, ly + 4, dw, lobby - 4);
    cx.fillStyle = glassHi; cx.fillRect(dx + 1, ly + 5, dw - 2, 1);
    for (let x = 3; x < dx - 6; x += 9) { cx.fillStyle = glass; cx.fillRect(x, ly + 5, 6, 7); }
    for (let x = dx + dw + 3; x < Wp - 6; x += 9) { cx.fillStyle = glass; cx.fillRect(x, ly + 5, 6, 7); }
    if (label) {
      cx.font = 'bold 7px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const tw = Math.min(Wp - 4, cx.measureText(label).width + 6);
      cx.fillStyle = 'rgba(20,24,32,.85)'; cx.fillRect(Wp / 2 - tw / 2, ly - 9, tw, 9);
      cx.fillStyle = '#fff6d8'; cx.fillText(label, Wp / 2, ly - 4.5, Wp - 6);
    }
  } else for (let x = 3; x + 4 <= Wp - 3; x += 6) { cx.fillStyle = glass; cx.fillRect(x, ly + 5, 4, 6); }
  return pixelTex(cv, key);
}
/** 옥상 바닥: 자갈 방수층 무늬 + 가장자리 그늘 + 배수구 (칸당 16px) */
function rooftopTex(color: string, wCells: number, dCells: number) {
  const key = `roof:${color}:${wCells}:${dCells}`;
  const hit = texCache.get(key); if (hit) return hit;
  const Wp = Math.max(16, Math.round(wCells * 16)), Hp = Math.max(16, Math.round(dCells * 16));
  const cv = document.createElement('canvas'); cv.width = Wp; cv.height = Hp;
  const c = cv.getContext('2d')!;
  const base = new THREE.Color(color);
  c.fillStyle = `#${base.getHexString()}`; c.fillRect(0, 0, Wp, Hp);
  let s = (Wp * 31 + Hp * 17) | 0;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < (Wp * Hp) / 6; i++) {
    const k = rnd();
    c.fillStyle = `#${base.clone().multiplyScalar(k < 0.5 ? 0.9 : 1.1).getHexString()}`;
    c.fillRect(Math.floor(rnd() * Wp), Math.floor(rnd() * Hp), 1, 1);
  }
  // 방수 시트 이음매
  c.fillStyle = `#${base.clone().multiplyScalar(0.82).getHexString()}`;
  for (let y = 16; y < Hp - 2; y += 16) c.fillRect(2, y, Wp - 4, 1);
  // 가장자리 그늘 (난간 안쪽)
  c.fillStyle = 'rgba(0,0,0,.18)';
  c.fillRect(0, 0, Wp, 2); c.fillRect(0, 0, 2, Hp); c.fillRect(Wp - 2, 0, 2, Hp); c.fillRect(0, Hp - 2, Wp, 2);
  // 배수구
  c.fillStyle = '#3c4048';
  for (const [x, y] of [[4, 4], [Wp - 7, Hp - 7]]) c.fillRect(x, y, 3, 3);
  return pixelTex(cv, key);
}
export function makeBlockout(o: TiledObject, kind: string, cellX: number, cellY: number, cellW: number, cellH: number, base: number): Tall {
  const floors = Math.max(1, Number(prop(o, 'floors', 3))), color = String(prop(o, 'color', '#c8c8c8')), label = String(prop(o, 'label', ''));
  const h = floors * FLOOR_H + 0.25;
  const grp = new THREE.Group();
  const geo = new THREE.BoxGeometry(cellW, h, cellH);
  const mk = (tex: THREE.Texture | null, shade: number, col = color) => new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(tex ? '#ffffff' : col).multiplyScalar(shade), transparent: false, opacity: 1 });
  const accent = String(prop(o, 'accent', ''));
  if (String(prop(o, 'landmark', '')) === 'spire') return makeLandmarkSpire(o, cellX, cellY, cellW, cellH, base, color, label);
  // 벽면 모양: 맵에 적힌 style, 없으면 종류로 (고층 = 유리 · 백화점 = 돌)
  const style = String(prop(o, 'style', '')) || (kind === 'dept' ? 'stone' : kind === 'tower' && floors >= 10 && !accent ? 'glass' : kind === 'apart' ? 'stone' : '');
  const key = `bo:${kind}:${color}:${floors}:${accent}:${style}`;
  const front = blockoutTex(kind, color, cellW, floors, true, label, `${key}:f:${cellW}:${label}:${cellX},${cellY}`, accent, style);
  const side = blockoutTex(kind, color, cellH, floors, false, '', `${key}:s:${cellH}`, '', style);
  const back = blockoutTex(kind, color, cellW, floors, false, '', `${key}:b:${cellW}`, '', style);
  // BoxGeometry 면 순서: +x(오른쪽) -x(왼쪽) +y(옥상) -y(바닥) +z(앞) -z(뒤)
  const roofCol = `#${new THREE.Color(color).multiplyScalar(0.62).getHexString()}`;
  const roofTex = rooftopTex(roofCol, cellW, cellH);
  const mats = [mk(side, 0.68), mk(side, 0.86), mk(roofTex, 1), mk(null, 0.5), mk(front, 1), mk(back, 0.6)];
  const box = new THREE.Mesh(geo, mats);
  box.position.set(cellX + cellW / 2, base + h / 2, cellY + 1 - cellH / 2);
  grp.add(box);
  // 옥상 난간 · 기계실 · (방송국) 안테나
  const rim = mk(null, 0.8, color);
  const parapet = (w: number, d: number, x: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), rim); m.position.set(x, base + h + 0.135, z); grp.add(m); };
  const cx = cellX + cellW / 2, cz = cellY + 1 - cellH / 2;
  const sideD = Math.max(0.1, cellH - 0.304);
  parapet(cellW - 0.01, 0.15, cx, cellY + 1 - 0.08); parapet(cellW - 0.01, 0.15, cx, cellY + 1 - cellH + 0.08);
  parapet(0.15, sideD, cellX + 0.08, cz); parapet(0.15, sideD, cellX + cellW - 0.08, cz);
  const mats2 = [rim];
  const addBox = (w: number, hh: number, d: number, x: number, y: number, z: number, col: string, shade = 1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mk(null, shade, col)); m.position.set(x, y, z); grp.add(m); mats2.push(m.material as THREE.MeshBasicMaterial); return m;
  };
  // 옥상 설비: 고층은 기계실 + 물탱크, 중층은 실외기 몇 대 → 위에서 내려다볼 때 밋밋한 판때기처럼 보이지 않게
  const seed = Math.abs(Math.round(cellX * 7 + cellY * 13 + floors * 3));
  if (floors >= 5 && cellW >= 3 && cellH >= 3) {
    const rw = Math.min(3, cellW * 0.35), rd = Math.min(2, cellH * 0.4);
    const rx = cx + (seed % 2 ? 1 : -1) * cellW * 0.15, rz = cz - cellH * 0.1;
    addBox(rw, 0.8, rd, rx, base + h + 0.4, rz, color, 0.7);
    addBox(rw + 0.1, 0.08, rd + 0.1, rx, base + h + 0.84, rz, '#4a4f58');
    // 물탱크(원통) + 다리
    const tx = cx - (seed % 2 ? 1 : -1) * cellW * 0.22, tz = cz + cellH * 0.12;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 10), mk(null, 1, '#9aa3ae'));
    tank.position.set(tx, base + h + 0.75, tz); grp.add(tank); mats2.push(tank.material as THREE.MeshBasicMaterial);
    addBox(0.9, 0.05, 0.9, tx, base + h + 1.12, tz, '#6d7680');
    for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) addBox(0.06, 0.4, 0.06, tx + lx, base + h + 0.2, tz + lz, '#4a4f58');
  }
  if (cellW >= 2 && cellH >= 2) {
    const n = Math.min(4, Math.max(1, Math.floor((cellW * cellH) / 10)));
    for (let i = 0; i < n; i++) {
      const fx = ((seed * (i + 3) * 37) % 100) / 100, fz = ((seed * (i + 5) * 53) % 100) / 100;
      const ax = cellX + 0.6 + fx * Math.max(0.1, cellW - 1.2), az = cellY + 1 - cellH + 0.6 + fz * Math.max(0.1, cellH - 1.2);
      addBox(0.55, 0.32, 0.4, ax, base + h + 0.16, az, '#c9ced4');
      addBox(0.36, 0.02, 0.3, ax, base + h + 0.33, az, '#5b6068');
    }
  }
  // 고층 유리 빌딩: 꼭대기를 한 단 들여 쌓은 왕관부 + 가는 첨탑 (위에서 봐도 상자가 아니라 마천루처럼)
  if (style === 'glass' && floors >= 13 && cellW >= 4 && cellH >= 4) {
    const cw = cellW - 1.3, cd = cellH - 1.3, chh = FLOOR_H * 2.2;
    const top = new THREE.Mesh(new THREE.BoxGeometry(cw, chh, cd), [mk(side, 0.62), mk(side, 0.8), mk(roofTex, 0.95), mk(null, 0.5), mk(front, 0.95), mk(back, 0.55)]);
    top.position.set(cx, base + h + chh / 2, cz); grp.add(top); mats2.push(...(top.material as THREE.MeshBasicMaterial[]));
    addBox(cw + 0.12, 0.1, cd + 0.12, cx, base + h + chh + 0.05, cz, '#e9eef4');
    if (seed % 3 === 0) { addBox(0.14, 2.4, 0.14, cx, base + h + chh + 1.2, cz, '#c9d0dc'); addBox(0.3, 0.12, 0.3, cx, base + h + chh + 2.45, cz, '#ff6a50'); }
  }
  // 공장 굴뚝: 지붕 뒤쪽에 줄지어 선 원기둥 (위쪽 빨강 · 흰 띠)
  const chim = Number(prop(o, 'chimney', 0));
  for (let i = 0; i < chim; i++) {
    const ch = 3.2 + i * 0.4, cxp = cellX + (cellW * (i + 1)) / (chim + 1), czp = cellY + 1 - cellH * 0.7;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, ch, 10), mk(null, 0.95, '#8d5a46')); body.position.set(cxp, base + h + ch / 2, czp); grp.add(body); mats2.push(body.material as THREE.MeshBasicMaterial);
    for (const [k, col] of [[0, '#d24a3a'], [1, '#eeeeea']] as const) { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.35, 10), mk(null, 1, col)); band.position.set(cxp, base + h + ch - 0.2 - k * 0.38, czp); grp.add(band); mats2.push(band.material as THREE.MeshBasicMaterial); }
  }
  if (String(prop(o, 'antenna', '')) === '1') {
    // 방송탑: 받침 + 회색 철탑(빨강/흰 띠) + 꼭대기 경고등 (예전엔 빨간 막대 하나라 화면 오류처럼 보였음)
    const ax = cx - cellW * 0.2;
    addBox(0.9, 0.3, 0.9, ax, base + h + 0.15, cz, '#5b6068');
    for (let k = 0; k < 4; k++) addBox(0.16 - k * 0.02, 1, 0.16 - k * 0.02, ax, base + h + 0.8 + k, cz, k % 2 ? '#eeeeea' : '#d84a3a');
    addBox(0.6, 0.05, 0.05, ax, base + h + 2.2, cz, '#8a9099');
    addBox(0.05, 0.05, 0.6, ax, base + h + 3.2, cz, '#8a9099');
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5040 }));
    lamp.material.userData = { noTint: true };
    lamp.position.set(ax, base + h + 4.4, cz); grp.add(lamp); mats2.push(lamp.material);
  }
  // 바닥 그늘
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(cellW + 0.6, cellH + 0.5), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  ao.rotation.x = -Math.PI / 2; ao.position.set(cx + 0.15, base + 0.025, cz + 0.1); grp.add(ao);
  return { mesh: grp, x0: cellX, x1: cellX + cellW, z0: cellY + 1 - cellH, z1: cellY + 1, h, mats: [...mats, ...mats2], faded: false };
}

/** 도시 한가운데 랜드마크 탑 (빛누리 타워): 돌 받침 + 강철 격자 팔각 몸통 + 전망대 고리 세 개 + 빛나는 수정 꼭대기 */
export function makeLandmarkSpire(o: TiledObject, cellX: number, cellY: number, cellW: number, cellH: number, base: number, color: string, label: string): Tall {
  void o; void label;
  const grp = new THREE.Group(), mats: THREE.MeshBasicMaterial[] = [];
  const mat = (col: string, shade = 1, map: THREE.Texture | null = null) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(map ? '#ffffff' : col).multiplyScalar(shade), map, transparent: false, opacity: 1 });
    mats.push(m); return m;
  };
  const cx = cellX + cellW / 2, cz = cellY + 1 - cellH / 2;
  // 강철 격자 무늬 (X자 가새 + 불 켜진 창)
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const c = cv.getContext('2d')!;
  const steel = new THREE.Color(color), hx = (k: number) => `#${steel.clone().multiplyScalar(k).getHexString()}`;
  c.fillStyle = hx(0.55); c.fillRect(0, 0, 64, 256);
  c.strokeStyle = hx(1.15); c.lineWidth = 2;
  for (let y = 0; y < 256; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(64, y + 16); c.moveTo(64, y); c.lineTo(0, y + 16); c.stroke(); c.fillStyle = hx(1.25); c.fillRect(0, y, 64, 2); }
  for (let x = 0; x < 64; x += 16) { c.fillStyle = hx(1.05); c.fillRect(x, 0, 3, 256); }
  let s = 99; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(255,230,160,.5)'; c.fillRect(Math.floor(rnd() * 60), Math.floor(rnd() * 250), 3, 3); }
  const lattice = new THREE.CanvasTexture(cv);
  lattice.magFilter = THREE.NearestFilter; lattice.colorSpace = THREE.SRGBColorSpace; lattice.wrapS = THREE.RepeatWrapping; lattice.repeat.set(3, 1);
  // 받침 (돌 두 단) + 앞면 문
  const podH = 1.4;
  const pod = new THREE.Mesh(new THREE.BoxGeometry(cellW, podH, cellH), [mat('#cdbfa6', 0.7), mat('#cdbfa6', 0.85), mat('#d9ccb3', 1), mat('#cdbfa6', 0.5), mat('#e2d6bf', 1), mat('#cdbfa6', 0.6)]);
  pod.position.set(cx, base + podH / 2, cz); grp.add(pod);
  const pod2 = new THREE.Mesh(new THREE.BoxGeometry(cellW - 1.6, 1, cellH - 1.6), mat('#bfb096', 0.95)); pod2.position.set(cx, base + podH + 0.5, cz); grp.add(pod2);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), mat('#2c3440')); door.position.set(cx, base + 0.55, cellY + 1 + 0.01); grp.add(door);
  // 팔각 몸통 (아래가 넓고 위로 갈수록 가늘게)
  const shaftH = 17, y0 = base + podH + 1;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.6, shaftH, 8, 1, true), mat(color, 1, lattice)); shaft.position.set(cx, y0 + shaftH / 2, cz); grp.add(shaft);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.6, shaftH, 8), mat(color, 0.6)); core.position.copy(shaft.position); grp.add(core);
  // 전망대 고리 (금빛 테두리)
  for (const t of [0.32, 0.62, 0.86]) {
    const yy = y0 + shaftH * t, rr = 2.6 + (0.9 - 2.6) * t + 0.5;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.45, 12), mat('#e9eef4', 0.95)); deck.position.set(cx, yy, cz); grp.add(deck);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.06, rr + 0.06, 0.12, 12), mat('#d9a83a', 1)); rim.position.set(cx, yy + 0.25, cz); grp.add(rim);
  }
  // 꼭대기: 바늘 + 빛나는 수정
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 3, 6), mat('#e9eef4')); needle.position.set(cx, y0 + shaftH + 1.5, cz); grp.add(needle);
  const gemMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.95 }); gemMat.userData = { noTint: true }; mats.push(gemMat);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.75), gemMat); gem.position.set(cx, y0 + shaftH + 0.2, cz); grp.add(gem);
  // 바닥 그늘
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(cellW + 1, cellH + 1), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  ao.rotation.x = -Math.PI / 2; ao.position.set(cx + 0.2, base + 0.025, cz + 0.2); grp.add(ao);
  return { mesh: grp, x0: cellX, x1: cellX + cellW, z0: cellY + 1 - cellH, z1: cellY + 1, h: podH + 1 + shaftH * 0.4, mats, faded: false };
}
/** 동서남북의 탑: 팔각 돌기둥 + 톱니 난간 + 빛받이 수정 + 입구 + 바닥 그늘 */
export function makeSpire(cx: number, y0: number, cz: number): THREE.Group {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 96;
  const c2 = cv.getContext('2d')!;
  c2.fillStyle = '#8e94aa'; c2.fillRect(0, 0, 64, 96);
  for (let r = 0; r < 16; r++) for (let k = 0; k < 9; k++) {
    c2.fillStyle = (r * 7 + k * 3) % 5 === 0 ? '#6a6e84' : (r + k) % 3 === 0 ? '#a6acc0' : '#8e94aa';
    c2.fillRect(k * 8 - (r % 2 ? 4 : 0), r * 6, 7, 5);
  }
  c2.fillStyle = '#3a3c4c';
  for (const yy of [30, 62]) c2.fillRect(0, yy, 64, 3);
  const st = pixelTex(cv, 'spire:wall');
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.5, 6.4, 8), new THREE.MeshBasicMaterial({ map: st }));
  body.position.y = 3.2; g.add(body);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.2, 0.5, 8), new THREE.MeshBasicMaterial({ color: 0x6a6e84 }));
  rim.position.y = 6.6; g.add(rim);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xa6acc0 }));
    m2.position.set(Math.cos(a) * 1.15, 7.05, Math.sin(a) * 1.15); g.add(m2);
  }
  const gemMat = new THREE.MeshBasicMaterial({ color: 0x8aecff });
  gemMat.userData = { noTint: true };
  const gem = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1, 4), gemMat);
  gem.position.y = 7.5; g.add(gem);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), new THREE.MeshBasicMaterial({ color: 0x1c1826 }));
  door.position.set(0, 0.66, 1.44); door.rotation.x = -0.07; g.add(door);
  const aoMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  aoMat.userData = { noTint: true };
  const ao = new THREE.Mesh(new THREE.CircleGeometry(2, 16), aoMat);
  ao.rotation.x = -Math.PI / 2; ao.position.y = 0.03; g.add(ao);
  g.position.set(cx, y0, cz);
  g.userData.gem = gem;
  return g;
}

/** 도시 바닥 무늬 (칸 = 16px). a 차도 · h/v 가운데 점선 · z/y 횡단보도 · w 인도 · p 광장 · x 외벽 윗면. g(풀) · o(물)은 원래 그림 그대로 */
export function paintUrban(cx: CanvasRenderingContext2D, surf: string[]) {
  const H = surf.length, W = surf[0]?.length ?? 0;
  const road = (c: string | undefined) => !!c && 'ahvzy'.includes(c);
  const noise = (x: number, y: number, i: number) => ((x * 73856093) ^ (y * 19349663) ^ (i * 83492791)) >>> 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = surf[y][x], px = x * 16, py = y * 16;
    if (c === 'g') continue;
    if (c === 'o') {
      // 분수 · 연못: 바닥 그림을 비워 물이 보이게 + 돌 테두리
      cx.clearRect(px, py, 16, 16);
      cx.fillStyle = '#8f8c86';
      if (surf[y - 1]?.[x] !== 'o') cx.fillRect(px, py, 16, 3);
      if (surf[y + 1]?.[x] !== 'o') cx.fillRect(px, py + 13, 16, 3);
      if (surf[y]?.[x - 1] !== 'o') cx.fillRect(px, py, 3, 16);
      if (surf[y]?.[x + 1] !== 'o') cx.fillRect(px + 13, py, 3, 16);
      continue;
    }
    if (road(c)) {
      // 보행 대로: 차도 · 차선 · 횡단보도 없이, 따뜻한 회갈색 돌을 엇갈려 깐 큰길 (유럽풍 광장 도시)
      cx.fillStyle = '#a89c8b'; cx.fillRect(px, py, 16, 16);
      for (let r = 0; r < 4; r++) {
        const off = (r + y * 4) % 2 ? 4 : 0;
        for (let k = -1; k < 2; k++) {
          const sx = px + off + k * 8, n = noise(x, y, r * 3 + k + 2);
          cx.fillStyle = ['#b3a796', '#9f9381', '#ab9f8d', '#a49884'][n % 4];
          cx.fillRect(Math.max(px, sx + 1), py + r * 4 + 1, Math.min(7, px + 16 - Math.max(px, sx + 1)), 3);
        }
        cx.fillStyle = '#8b7f6e'; cx.fillRect(px, py + r * 4, 16, 1);
      }
      // 큰길 가운데 장식 줄 (밝은 돌 두 줄): 가로 · 세로 대로의 중심선 자리에만
      if (c === 'h' || c === 'v') { cx.fillStyle = '#d6cdbd'; if (c === 'h') cx.fillRect(px, py + 7, 16, 2); else cx.fillRect(px + 7, py, 2, 16); }
      continue;
    }
    if (c === 'w') {
      // 인도: 밝은 사각 판석 + 큰길과 맞닿은 쪽 화강암 경계석
      cx.fillStyle = '#ddd6c8'; cx.fillRect(px, py, 16, 16);
      cx.fillStyle = (x + y) % 2 ? '#e6e0d3' : '#d4ccbc'; cx.fillRect(px + 1, py + 1, 7, 7); cx.fillRect(px + 9, py + 9, 6, 6);
      cx.fillStyle = '#c4bba9'; cx.fillRect(px, py + 8, 16, 1); cx.fillRect(px + 8, py, 1, 16);
      cx.fillStyle = '#8f8574';
      if (road(surf[y - 1]?.[x])) cx.fillRect(px, py, 16, 2);
      if (road(surf[y + 1]?.[x])) cx.fillRect(px, py + 14, 16, 2);
      if (road(surf[y]?.[x - 1])) cx.fillRect(px, py, 2, 16);
      if (road(surf[y]?.[x + 1])) cx.fillRect(px + 14, py, 2, 16);
      continue;
    }
    if (c === 'p') {
      cx.fillStyle = '#dcc9a6'; cx.fillRect(px, py, 16, 16);
      cx.fillStyle = (x + y) % 2 ? '#d0bb94' : '#e4d3b3'; cx.fillRect(px + 2, py + 2, 12, 12);
      cx.fillStyle = '#c4ad86'; cx.fillRect(px, py, 16, 1); cx.fillRect(px, py, 1, 16);
      continue;
    }
    if (c === 'd') {   // 자갈 · 흙 마당
      cx.fillStyle = '#8e826f'; cx.fillRect(px, py, 16, 16);
      for (let i = 0; i < 9; i++) { const n = noise(x, y, i + 9); cx.fillStyle = ['#7a6f5e', '#a3977f', '#6c6253'][i % 3]; cx.fillRect(px + (n % 14), py + ((n >>> 6) % 14), 2, 1 + (i % 2)); }
      continue;
    }
    if (c === 'x') {
      cx.fillStyle = '#9d9ca2'; cx.fillRect(px, py, 16, 16);
      cx.fillStyle = '#8a8990'; cx.fillRect(px, py + 15, 16, 1); cx.fillRect(px + (y % 2 ? 0 : 8), py + 8, 1, 7); cx.fillRect(px, py + 7, 16, 1);
    }
  }
}

let _softPropGlowTex: THREE.CanvasTexture | undefined;
function getSoftPropGlowTex(): THREE.CanvasTexture {
  if (_softPropGlowTex) return _softPropGlowTex;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const cx = cv.getContext('2d')!;
  const g = cx.createRadialGradient(64, 64, 1, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 240, 195, 1)');
  g.addColorStop(0.25, 'rgba(255, 212, 128, 0.52)');
  g.addColorStop(0.55, 'rgba(255, 190, 96, 0.16)');
  g.addColorStop(0.82, 'rgba(255, 172, 78, 0.03)');
  g.addColorStop(1, 'rgba(255, 165, 70, 0)');
  cx.fillStyle = g;
  cx.fillRect(0, 0, 128, 128);
  _softPropGlowTex = new THREE.CanvasTexture(cv);
  _softPropGlowTex.colorSpace = THREE.SRGBColorSpace;
  return _softPropGlowTex;
}

/** 마을 감성 소품 (그림 없이 3D 로 짓는 것): 눈사람 · 장작더미 · 종이 등불 · 파라솔 · 그물 건조대 · 낙엽 더미 · 호박 · 버섯 · 항아리 · 망원경 · 벌통 */
export const TOWN_PROPS = new Set(['snowman', 'firewood', 'lantern', 'parasol', 'netrack', 'leafpile', 'pumpkin', 'mushroom', 'pottery', 'telescope', 'beehive', 'sled', 'minecart', 'mine_post']);
export function makeTownProp(type: string, gx: number, gz: number, base: number, seed = 0) {
  const g = new THREE.Group();
  const cz = gz - 0.5;
  let s = (seed * 2654435761) >>> 0 || 7; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const M = (col: number | string) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col as THREE.ColorRepresentation) });
  const add = (geo: THREE.BufferGeometry, col: number | string, x: number, y: number, z: number, ry = 0) => { const m = new THREE.Mesh(geo, M(col)); m.position.set(x, base + y, z); m.rotation.y = ry; g.add(m); return m; };
  const box = (w: number, h: number, d: number, col: number | string, x: number, y: number, z: number, ry = 0) => add(new THREE.BoxGeometry(w, h, d), col, x, y, z, ry);
  const ball = (r: number, col: number | string, x: number, y: number, z: number) => add(new THREE.SphereGeometry(r, 10, 8), col, x, y, z);
  const cyl = (rt: number, rb: number, h: number, col: number | string, x: number, y: number, z: number, seg = 10) => add(new THREE.CylinderGeometry(rt, rb, h, seg), col, x, y, z);
  let glow: THREE.MeshBasicMaterial | null = null;
  const addGlow = (x: number, y: number, z: number, size: number, col = 0xffc87a) => {
    // 밤에만 켜지는 따뜻한 빛: 부드러운 방사형 그라데이션 바닥 빛 + 은은한 등불 후광
    glow = new THREE.MeshBasicMaterial({
      map: getSoftPropGlowTex(),
      color: col,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    glow.userData = { noTint: true };
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(size * 2.4, size * 2.4), glow); pool.rotation.x = -Math.PI / 2; pool.position.set(x, base + 0.03, z); pool.renderOrder = 2; g.add(pool);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.9, size * 0.9), glow); halo.position.set(x, base + y, z + 0.08); halo.rotation.x = -0.22; halo.renderOrder = 2; g.add(halo);
  };
  if (type === 'snowman') {
    ball(0.36, 0xf4f7fb, gx, 0.34, cz); ball(0.27, 0xffffff, gx, 0.84, cz); ball(0.19, 0xf7f9fc, gx, 1.22, cz);
    cyl(0.03, 0.0, 0.2, 0xf08a2a, gx, 1.22, cz + 0.27, 6).rotation.x = Math.PI / 2;
    for (const dx of [-0.07, 0.07]) ball(0.025, 0x222222, gx + dx, 1.28, cz + 0.17);
    for (const dy of [0.72, 0.86, 1.0]) ball(0.025, 0x222222, gx, dy, cz + 0.26);
    box(0.5, 0.07, 0.07, ['#d8473d', '#2f6fb3', '#2f8f5b'][seed % 3], gx, 1.05, cz + 0.05);   // 목도리
    box(0.07, 0.3, 0.07, ['#d8473d', '#2f6fb3', '#2f8f5b'][seed % 3], gx + 0.14, 0.92, cz + 0.18);
    cyl(0.12, 0.12, 0.22, 0x2a2a30, gx, 1.48, cz); cyl(0.2, 0.2, 0.03, 0x2a2a30, gx, 1.37, cz);   // 모자
    for (const sx of [-1, 1]) box(0.4, 0.03, 0.03, 0x6a4a2a, gx + sx * 0.42, 0.95, cz, 0).rotation.z = sx * 0.5;   // 나뭇가지 팔
  } else if (type === 'firewood') {
    box(0.95, 0.05, 0.55, 0x5a3e24, gx, 0.03, cz);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) {
      const lg = cyl(0.11, 0.11, 0.5, rnd() < 0.5 ? 0x8a5a32 : 0x7a4e2a, gx - 0.33 + r * 0.11 + i * 0.22, 0.16 + r * 0.19, cz, 8);
      lg.rotation.x = Math.PI / 2;
      const end = new THREE.Mesh(new THREE.CircleGeometry(0.1, 8), M(0xd9b07a)); end.position.set(lg.position.x, lg.position.y, cz + 0.26); g.add(end);
    }
    box(0.04, 0.3, 0.04, 0x6a6a70, gx + 0.38, 0.75, cz + 0.05).rotation.z = -0.5;   // 꽂아 둔 도끼 자루
  } else if (type === 'lantern') {
    // 나무 기둥 + 가로대에 매단 종이 등불 (밤에 따뜻하게 빛남)
    box(0.09, 1.7, 0.09, 0x5a3e24, gx - 0.2, 0.85, cz);
    box(0.55, 0.06, 0.06, 0x5a3e24, gx + 0.02, 1.66, cz);
    box(0.012, 0.18, 0.012, 0x222222, gx + 0.2, 1.54, cz);
    const col = ['#e8503a', '#f0a030', '#f4e0b0'][seed % 3];
    const paper = cyl(0.15, 0.15, 0.32, col, gx + 0.2, 1.3, cz, 10); paper.scale.set(1, 1, 1);
    (paper.material as THREE.MeshBasicMaterial).userData = { noTint: true };
    cyl(0.1, 0.1, 0.04, 0x2a2420, gx + 0.2, 1.48, cz); cyl(0.1, 0.1, 0.04, 0x2a2420, gx + 0.2, 1.12, cz);
    addGlow(gx + 0.2, 1.3, cz, 1.5);
  } else if (type === 'parasol') {
    // 해변 파라솔 + 접이식 의자 두 개
    box(0.05, 1.6, 0.05, 0xe8e2d6, gx, 0.8, cz);
    const cols = [['#e0473b', '#f4f1ea'], ['#2f7fc8', '#f4f1ea'], ['#e8b830', '#f4f1ea'], ['#2f9f8b', '#f4f1ea']][seed % 4];
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.38, 8, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), new THREE.MeshBasicMaterial({ color: cols[i % 2], side: THREE.DoubleSide }));
      seg.position.set(gx, base + 1.62, cz); g.add(seg);
    }
    for (const sx of [-1, 1]) { box(0.3, 0.05, 0.55, ['#f4f1ea', cols[0]][(sx + 1) / 2], gx + sx * 0.45, 0.2, cz + 0.15).rotation.x = -0.25; }
  } else if (type === 'netrack') {
    // 생선 · 그물 말리는 대
    for (const sx of [-1, 1]) box(0.07, 1.2, 0.07, 0x6a4a2a, gx + sx * 0.45, 0.6, cz);
    box(1.0, 0.05, 0.05, 0x6a4a2a, gx, 1.18, cz);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.75), new THREE.MeshBasicMaterial({ color: 0x9a8a6a, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    net.position.set(gx, base + 0.78, cz); g.add(net);
    for (let i = 0; i < 4; i++) { const f = box(0.08, 0.26, 0.04, 0x9fb4c0, gx - 0.3 + i * 0.2, 0.98, cz + 0.04); f.rotation.z = 0.1; }
  } else if (type === 'leafpile') {
    for (let i = 0; i < 7; i++) { const b = ball(0.18 + rnd() * 0.12, ['#d8742a', '#c8542a', '#e8a03a', '#b8442a'][i % 4], gx + (rnd() - 0.5) * 0.6, 0.08 + rnd() * 0.1, cz + (rnd() - 0.5) * 0.4); b.scale.y = 0.55; }
    box(0.04, 0.9, 0.04, 0x8a6a3a, gx + 0.38, 0.45, cz - 0.1).rotation.z = 0.35;   // 갈퀴
  } else if (type === 'pumpkin') {
    for (let i = 0; i < 3; i++) { const px = gx - 0.28 + i * 0.28 + (rnd() - 0.5) * 0.08, r = 0.15 + rnd() * 0.08; const p = ball(r, i === 1 ? 0xe88a2a : 0xd8742a, px, r * 0.8, cz + (rnd() - 0.5) * 0.25); p.scale.y = 0.75; cyl(0.025, 0.03, 0.1, 0x4a6a2a, px, r * 1.5, p.position.z, 5); }
  } else if (type === 'mushroom') {
    for (let i = 0; i < 4; i++) { const mx = gx + (rnd() - 0.5) * 0.7, mz = cz + (rnd() - 0.5) * 0.5, h = 0.12 + rnd() * 0.22; cyl(0.04, 0.05, h, 0xf2ead8, mx, h / 2, mz, 6); const cap = ball(0.09 + h * 0.4, i % 2 ? 0xd8473d : 0xb85a8a, mx, h, mz); cap.scale.y = 0.55; }
  } else if (type === 'pottery') {
    for (let i = 0; i < 3; i++) { const px = gx - 0.3 + i * 0.3, h = 0.3 + rnd() * 0.25, col = ['#c8743a', '#b8623a', '#d89a5a'][i]; const p = ball(h * 0.55, col, px, h * 0.5, cz + (rnd() - 0.5) * 0.2); p.scale.y = 1.1; cyl(h * 0.2, h * 0.28, 0.1, col, px, h, p.position.z, 8); }
  } else if (type === 'telescope') {
    for (const a of [0, 2.1, 4.2]) { const l = box(0.04, 0.9, 0.04, 0x8a6a3a, gx + Math.sin(a) * 0.18, 0.42, cz + Math.cos(a) * 0.18); l.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3); }
    const tube = cyl(0.07, 0.11, 0.9, 0xc9a23a, gx + 0.1, 1.0, cz - 0.05, 10); tube.rotation.z = -0.9; tube.rotation.x = -0.3;
  } else if (type === 'beehive') {
    box(0.5, 0.5, 0.5, 0x5a3e24, gx, 0.25, cz);
    for (let i = 0; i < 4; i++) { const r = cyl(0.3 - i * 0.04, 0.3 - i * 0.03, 0.14, i % 2 ? 0xe8b83a : 0xd8a02a, gx, 0.56 + i * 0.13, cz, 12); r.scale.z = 1; }
    box(0.12, 0.05, 0.02, 0x2a1a0a, gx, 0.6, cz + 0.29);
  } else if (type === 'sled') {
    for (const sx of [-1, 1]) { box(0.05, 0.05, 0.9, 0x8a2a2a, gx + sx * 0.22, 0.05, cz); box(0.05, 0.2, 0.05, 0x8a2a2a, gx + sx * 0.22, 0.12, cz + 0.42); }
    box(0.55, 0.05, 0.8, 0xc8743a, gx, 0.2, cz);
    for (let i = 0; i < 4; i++) box(0.55, 0.02, 0.06, 0x8a5a32, gx, 0.235, cz - 0.3 + i * 0.2);
  } else if (type === 'minecart') {
    // 광차: 레일 두 줄 + 침목 위에 광석을 가득 실은 쇠 수레
    for (const sx of [-1, 1]) box(0.04, 0.03, 1.0, 0x6a6e76, gx + sx * 0.24, 0.03, cz);
    for (let i = 0; i < 4; i++) box(0.68, 0.03, 0.09, 0x5d3d22, gx, 0.015, cz - 0.38 + i * 0.25);
    box(0.62, 0.32, 0.58, 0x5a4a3c, gx, 0.3, cz);
    box(0.66, 0.05, 0.62, 0x7a6a5a, gx, 0.47, cz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), 0x2e2e34, gx + sx * 0.3, 0.1, cz + sz * 0.2).rotation.z = Math.PI / 2;
    const ore = [0x8f8a84, 0xb86a3a, 0xc8ccd6, 0x6f6a66];
    for (let i = 0; i < 6; i++) add(new THREE.DodecahedronGeometry(0.1 + rnd() * 0.05), ore[i % ore.length], gx - 0.18 + (i % 3) * 0.18, 0.52 + rnd() * 0.05, cz - 0.1 + Math.floor(i / 3) * 0.2);
  } else if (type === 'mine_post') {
    // 갱목: 굵은 나무 기둥 두 개 + 들보 (갱도 버팀목) · 가운데 매달린 작은 등
    for (const sx of [-1, 1]) box(0.14, 1.3, 0.14, 0x6b4526, gx + sx * 0.45, 0.65, cz);
    box(1.1, 0.16, 0.18, 0x5d3d22, gx, 1.32, cz);
    for (const sx of [-1, 1]) box(0.08, 0.36, 0.08, 0x5d3d22, gx + sx * 0.32, 1.12, cz, 0).rotation.z = sx * 0.8;
    box(0.12, 0.16, 0.12, 0xffd27a, gx, 1.1, cz + 0.02);
  }
  const ao = new THREE.Mesh(new THREE.CircleGeometry(0.55, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  ao.rotation.x = -Math.PI / 2; ao.position.set(gx + 0.08, base + 0.024, cz + 0.05); g.add(ao);
  if (glow) g.userData.glowMat = glow;
  return g;
}

/** 도시 소품 (그림 전 블록아웃): 자판기 · 신호등 */
export function makeStreetProp(type: string, gx: number, gz: number, base: number) {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, col: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: col })); m.position.set(x, y, z); g.add(m); return m; };
  if (type === 'vend') {
    box(0.8, 1.4, 0.6, 0xd8463a, gx, base + 0.7, gz - 0.35);
    box(0.62, 0.55, 0.02, 0xbfe3f2, gx, base + 0.95, gz - 0.04);
    box(0.62, 0.12, 0.02, 0x2a2a30, gx, base + 0.35, gz - 0.04);
  } else if (type === 'tlight') {
    box(0.12, 2.4, 0.12, 0x4a4d55, gx, base + 1.2, gz - 0.3);
    box(0.36, 0.9, 0.3, 0x2b2d33, gx, base + 2.3, gz - 0.3);
    box(0.18, 0.18, 0.02, 0xe0453a, gx, base + 2.56, gz - 0.14);
    box(0.18, 0.18, 0.02, 0x7a6a2a, gx, base + 2.3, gz - 0.14);
    box(0.18, 0.18, 0.02, 0x2a5a3a, gx, base + 2.04, gz - 0.14);
  }
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.6), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  ao.rotation.x = -Math.PI / 2; ao.position.set(gx + 0.1, base + 0.024, gz - 0.25); g.add(ao);
  return g;
}

/** 동굴 벽 / 도시 외벽: 2단 층위 암벽 + 수직 앰비언트 오클루전 명암으로 입체감 강화 */
export function makeCaveWalls(info: MapInfo, W: number, H: number, tex: THREE.Texture, hgt = 1.6, isWall?: (x: number, y: number) => boolean) {
  const pos: number[] = [], uv: number[] = [], col: number[] = [];
  const quad = (p: number[][], q: number[][], c: number[]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...p[i]);
      uv.push(...q[i]);
      col.push(c[i], c[i], c[i]);
    }
  };
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && (isWall ? !isWall(x, y) : !info.isBlocked(x, y));
  const rim = (x: number, y: number) => open(x, y + 1) || open(x, y - 1) || open(x - 1, y) || open(x + 1, y);
  const hAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H || open(x, y)) return 0;
    if (rim(x, y)) return hgt;
    const bump = ((x * 7 + y * 13) & 3) === 0 ? 0.35 : 0;
    return hgt + 0.55 + bump;
  };
  const drawFace = (p0: number[], p1: number[], p2: number[], p3: number[], q: number[][], topC: number, botC: number) => {
    // 수직 면을 상·하 2단으로 정확히 분할(왼쪽 p0-p1, 오른쪽 p3-p2 중점)하여 벽 깨짐·투명 삼각형 원천 차단
    const mid01 = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
    const mid32 = [(p3[0] + p2[0]) / 2, (p3[1] + p2[1]) / 2, (p3[2] + p2[2]) / 2];
    const midC = (topC + botC) * 0.54;
    if (Math.abs(p0[1] - p1[1]) > 0.7) {
      quad([p0, mid01, mid32, p3], q, [topC, midC, midC, topC]);
      quad([mid01, p1, p2, mid32], q, [midC, botC, botC, midC]);
    } else {
      quad([p0, p1, p2, p3], q, [topC, botC, botC, topC]);
    }
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const top = hAt(x, y);
    if (top <= 0) continue;
    const u0 = x / W, u1 = (x + 1) / W, v0 = 1 - (y + 1) / H, v1 = 1 - y / H;
    const q = [[u0, v1], [u0, v0], [u1, v0], [u1, v1]];
    const topShade = rim(x, y) ? 0.82 : 0.72;
    quad([[x, top, y], [x, top, y + 1], [x + 1, top, y + 1], [x + 1, top, y]], q, [topShade, topShade, topShade, topShade]);

    const hs = hAt(x, y + 1);
    if (top > hs + 0.01) drawFace([x, top, y + 1], [x, hs, y + 1], [x + 1, hs, y + 1], [x + 1, top, y + 1], q, 0.64, 0.28);
    const hn = hAt(x, y - 1);
    if (top > hn + 0.01) drawFace([x + 1, top, y], [x + 1, hn, y], [x, hn, y], [x, top, y], q, 0.42, 0.18);
    const hw = hAt(x - 1, y);
    if (top > hw + 0.01) drawFace([x, top, y], [x, hw, y], [x, hw, y + 1], [x, top, y + 1], q, 0.48, 0.22);
    const he = hAt(x + 1, y);
    if (top > he + 0.01) drawFace([x + 1, top, y + 1], [x + 1, he, y + 1], [x + 1, he, y], [x + 1, top, y], q, 0.48, 0.22);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      map: tex,
      vertexColors: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
}

// ── 시작 ───────────────────────────────────────────────
export async function start(first = 'town') {
  document.getElementById('game')?.remove();
  const man = await (await fetch('assets/manifest.json')).json() as Manifest;
  const maps: Record<string, MapWithProps> = {};
  const getMap = async (id: string) => (maps[id] ??= await (await fetch(`assets/maps/${id}.json`)).json() as MapWithProps);

  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setClearColor(0x14201a);
  Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', imageRendering: 'pixelated' });
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 400);
  const cam = { el: 45, fov: 20, dist: 30, pixel: false, stretch: true };
  // 확인용: ?dist=거리&el=각도 → 맵 전체를 내려다보는 화면 (지도 검수)
  { const q = new URLSearchParams(location.search), d = Number(q.get('dist')), e = Number(q.get('el')); if (d > 0) { cam.dist = d; camera.far = Math.max(400, d * 3); } if (e > 0) cam.el = e; }
  const resize = () => {
    renderer.setPixelRatio(cam.pixel ? 0.5 : Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    // 세로 보정: 2D 그림은 바닥과 앞면을 둘 다 1:1 로 그린 그림이라, 비스듬한 카메라로 보면 화면이 위아래로 눌려 보임
    //  → 화면 세로를 1/sin(각도) 만큼 늘려서 바닥 타일이 정사각형으로 보이게 (45° 에선 서 있는 그림도 원래 비율)
    const squash = cam.stretch ? 1 / Math.sin((cam.el * Math.PI) / 180) : 1;
    camera.aspect = (window.innerWidth / window.innerHeight) * squash; camera.fov = cam.fov; camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize); resize();

  // 플레이어
  const pMeta = man.characters.m1;
  const pImg = await loadImg(pMeta.path);
  const shadowTex = pixelTex(await loadImg(man.images.shadow.path), 'shadow');
  const player = new Actor(pMeta, pixelTex(pImg, 'char:m1'), shadowTex, Math.round(pImg.height / pMeta.frameHeight));
  scene.add(player.bb.mesh, player.shadow);

  let cur: Built | null = null, curId = '';
  const back: { map: string; x: number; y: number }[] = [];
  let busy = false;
  /** 도착 지점이 워프 위여도 바로 되돌아가지 않게: 워프 밖으로 한 번 나가야 다시 작동 */
  let warpLock = true;
  const fade = document.createElement('div');
  Object.assign(fade.style, { position: 'fixed', inset: '0', background: '#000', opacity: '0', transition: 'opacity .25s', pointerEvents: 'none', zIndex: '5' });
  document.body.appendChild(fade);

  async function go(id: string, at?: { x: number; y: number } | string) {
    if (busy) return; busy = true;
    fade.style.opacity = '1'; await new Promise((r) => setTimeout(r, 250));
    try {
      const raw = await getMap(id);
      const b = await buildMap(id, man, { [id]: raw });
      if (cur) scene.remove(cur.group);
      cur = b; curId = id; scene.add(b.group);
      const sp = typeof at === 'string' ? b.info.spawns.get(at) ?? b.info.spawns.get('player') ?? b.info.spawns.get('entry') : at;
      const p = sp ?? b.info.spawns.get('player') ?? { x: raw.width * 8, y: raw.height * 8 };
      player.x = p.x; player.y = p.y + (typeof at === 'object' ? 0 : 5);
      warpLock = true;
      scene.background = new THREE.Color(b.interior || String(prop(raw, 'cave', '')) === 'true' ? 0x0d0a0c : 0x14201a);
      panel.querySelector<HTMLElement>('[data-c=where]')!.textContent = String(prop(raw, 'title', '') || NAMES[id] || regionMaps[id]?.name || id);
      history.replaceState(null, '', `?3d=${id}`);
    } catch (e) { console.error(e); }
    fade.style.opacity = '0'; busy = false;
  }

  // 입력
  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); if (e.key === 'e' || e.key === 'E' || e.key === ' ') tryDoor(); });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  touch.mount(); touch.onKey = (k) => { if (k === 'e' || k === ' ') tryDoor(); };
  renderer.domElement.addEventListener('wheel', (e) => { cam.dist = Math.max(10, Math.min(120, cam.dist + Math.sign(e.deltaY) * 2)); }, { passive: true });

  function tryDoor() {
    if (!cur || busy) return;
    const px = player.x / T, py = player.y / T;
    const b = cur.buildings.find((o) => Math.hypot(o.door[0] + 0.5 - px, o.door[1] + 0.3 - py) < 1.4);
    if (!b) return;
    const to = String(prop(b, 'interior', '') || INTERIOR_OF[b.type] || '');
    if (!to) return;
    back.push({ map: curId, x: (b.door[0] + 0.5) * T, y: (b.door[1] + 0.9) * T });
    void go(to, 'entry');
  }

  // 화면 패널: 장소 이동 · 카메라 조절 (느낌 비교용)
  const NAMES: Record<string, string> = { town: '별빛 마을', home: '나의 집', farm: '별빛 농장', route1: '1번 도로', windvale: '바람골' };
  const KIND: Record<string, string> = { farm: '농장', town: '마을', route: '도로', cave: '동굴', area: '명소', room: '실내' };
  const regionMaps = (region as { maps: Record<string, { name: string; kind?: string }> }).maps;
  const ALL = [...Object.entries(regionMaps).map(([k, m]) => [k, `${KIND[m.kind ?? ''] ? `[${KIND[m.kind ?? '']}] ` : ''}${m.name} (${k})`] as [string, string]),
    ...(region as { interior: string[] }).interior.filter((k) => !regionMaps[k]).map((k) => [k, `[실내] ${k}`] as [string, string])];
  const panel = document.createElement('div');
  Object.assign(panel.style, { position: 'fixed', left: '10px', top: '10px', zIndex: '10', padding: '10px 12px', background: 'rgba(32,24,20,.85)', color: '#fff8ec', border: '3px solid #5e3620', borderRadius: '12px', fontFamily: 'Galmuri9, sans-serif', fontSize: '12px', lineHeight: '1.6', maxWidth: '260px' });
  panel.innerHTML = `<div style="font-size:15px;color:#ffe58a">3D 시험판 · <span data-c="where"></span></div>
    <div>${Object.entries(NAMES).map(([k, v]) => `<button data-go="${k}" style="margin:2px;padding:2px 6px;border:2px solid #a8683a;background:#fff8ec;color:#3b2414;border-radius:6px">${v}</button>`).join('')}</div>
    <select data-c="all" style="margin:2px 0 4px;max-width:236px;background:#fff8ec;color:#3b2414;border:2px solid #a8683a;border-radius:6px"><option value="">― 모든 장소 (${ALL.length}곳) ―</option>${ALL.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <label>카메라 각도 <input data-r="el" type="range" min="25" max="70" value="45"> <b data-v="el">45°</b></label><br>
    <label>시야(FOV) <input data-r="fov" type="range" min="5" max="60" value="20"> <b data-v="fov">20</b></label><br>
    <label><input data-r="stretch" type="checkbox" checked> 세로 보정 (찌그러짐 방지)</label><br>
    <label><input data-r="pixel" type="checkbox"> DS 도트 느낌 (낮은 해상도)</label>
    <div style="opacity:.75">WASD · 방향키 이동, Shift 달리기, E 문 열기, 휠 확대</div>`;
  document.body.appendChild(panel);
  panel.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => { b.onclick = () => { back.length = 0; void go(b.dataset.go!); }; });
  const sel = panel.querySelector<HTMLSelectElement>('[data-c=all]')!;
  sel.onchange = () => { if (sel.value) { back.length = 0; void go(sel.value); sel.blur(); } };
  panel.querySelectorAll<HTMLInputElement>('[data-r]').forEach((r) => {
    r.oninput = () => {
      if (r.dataset.r === 'pixel') cam.pixel = r.checked;
      else if (r.dataset.r === 'stretch') cam.stretch = r.checked;
      else { (cam as Record<string, number | boolean>)[r.dataset.r!] = Number(r.value); panel.querySelector(`[data-v=${r.dataset.r}]`)!.textContent = r.dataset.r === 'el' ? `${r.value}°` : r.value; }
      resize();
    };
  });

  const at = new URLSearchParams(location.search).get('at')?.split(',').map(Number);
  await go(NAMES[first] || regionMaps[first] || (region as { interior: string[] }).interior.includes(first) ? first : 'town');
  // ?at=칸x,칸y : 시작 위치 지정 (확인용)
  if (at && at.length === 2 && at.every(Number.isFinite)) { player.x = (at[0] + 0.5) * T; player.y = (at[1] + 0.8) * T; }

  /** 카메라가 (0, gy, 0) 을 볼 때 화면 네 모서리가 땅(높이 gy)에 닿는 범위 → 맵 밖이 안 보이게 붙잡는 데 씀 */
  const tmpV = new THREE.Vector3();
  function frameOffsets(gy: number) {
    const el = (cam.el * Math.PI) / 180;
    camera.position.set(0, gy + Math.sin(el) * cam.dist, Math.cos(el) * cam.dist);
    camera.lookAt(0, gy, 0); camera.updateMatrixWorld();
    const hit = (nx: number, ny: number) => {
      tmpV.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
      const t = tmpV.y < -1e-3 ? (0 - camera.position.y) / tmpV.y : 1e4;   // 가장 낮은 땅(높이 0) 기준 → 높은 길 위에 있어도 맵 밖이 안 보임
      return { x: camera.position.x + tmpV.x * t, z: camera.position.z + tmpV.z * t };
    };
    const tl = hit(-1, 1), tr = hit(1, 1), bl = hit(-1, -1);
    return { minX: tl.x, maxX: tr.x, minZ: tl.z, maxZ: bl.z };
  }

  // 루프
  let last = performance.now(), waterT = 0, swayT = 0;
  const camTarget = new THREE.Vector3(player.x / T, 0, player.y / T);
  const loop = (now: number) => {
    const dt = Math.min(50, now - last); last = now;
    if (cur) {
      // 이동: 막힌 칸 · 절벽(높이 차이) 은 못 지나감, 계단(경사로) 은 지나감
      const k = (a: string, b: string) => (keys.has(a) || keys.has(b) ? 1 : 0);
      let vx = k('d', 'arrowright') - k('a', 'arrowleft') + touch.vx, vy = k('s', 'arrowdown') - k('w', 'arrowup') + touch.vy;
      const len = Math.hypot(vx, vy);
      if (len > 0.05 && !busy) {
        vx /= len; vy /= len;
        const run = keys.has('shift') || touch.run;
        const dist = ((run ? RUN_SPEED : WALK_SPEED) * dt) / 1000;
        const ok = (nx: number, ny: number) => {
          if (!cur!.info.canStand(nx, ny)) return false;
          return Math.abs(cur!.hts.sample(nx / T, ny / T) - cur!.hts.sample(player.x / T, player.y / T)) < 0.3;
        };
        if (ok(player.x + vx * dist, player.y)) player.x += vx * dist;
        if (ok(player.x, player.y + vy * dist)) player.y += vy * dist;
        const dir: Dir = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up';
        player.play(run ? 'run' : 'walk', dir);
        // 워프 (길 끝 · 실내 출구)
        const w = cur.info.warpAt(player.x, player.y);
        if (!w) warpLock = false;
        else if (!warpLock) {
          warpLock = true;
          if (w.to === '@exit') { const r = back.pop(); void go(r?.map ?? 'farm', r ?? undefined); }
          else void go(w.to, w.spawn);
        }
      } else player.play('idle', player.dir);
      player.update(dt, cur.hts);
      // 플레이어를 가리는 높은 건물은 반투명하게 (건물이 플레이어보다 앞(남쪽)에 있고 화면에서 겹칠 때)
      { const px = player.x / T, pz = player.y / T;
        for (const b of cur.tall) {
          const hide = px > b.x0 - 0.5 && px < b.x1 + 0.5 && pz < b.z0 + 0.2 && pz > b.z0 - b.h - 1;
          if (hide !== b.faded) { b.faded = hide; for (const m of b.mats) { m.opacity = hide ? 0.32 : 1; m.depthWrite = !hide; } }
        } }
      for (const a of cur.actors) a.update(dt, cur.hts);

      waterT += dt; swayT += dt;
      if (cur.waterMat && cur.waterTex.length && waterT > 260) { waterT = 0; const i = (cur.waterTex.indexOf(cur.waterMat.map!) + 1) % cur.waterTex.length; cur.waterMat.map = cur.waterTex[i]; }
      if (swayT > 320) { swayT = 0; for (const s of cur.sway) s.tex.offset.x = (s.tex.offset.x + 1 / s.frames) % 1; }

      // 카메라: 플레이어를 부드럽게 따라감 (실내는 방 가운데 고정에 가깝게)
      const gy = player.bb.mesh.position.y;
      let tx = player.x / T, tz = player.y / T;
      // 화면 밖(맵 바깥)이 보이지 않게 카메라를 맵 안쪽에 붙잡음. 작은 실내는 방 가운데 고정 (4세대처럼)
      const W = cur.info.width, H = cur.info.height;
      const f = frameOffsets(gy);
      tx = W <= f.maxX - f.minX ? W / 2 : Math.max(-f.minX, Math.min(W - f.maxX, tx));
      tz = H <= f.maxZ - f.minZ ? (H - f.minZ - f.maxZ) / 2 : Math.max(-f.minZ, Math.min(H - f.maxZ, tz));
      camTarget.lerp(new THREE.Vector3(tx, gy, tz), 1 - Math.pow(0.001, dt / 1000));
      const el = (cam.el * Math.PI) / 180;
      camera.position.set(camTarget.x, camTarget.y + Math.sin(el) * cam.dist, camTarget.z + Math.cos(el) * cam.dist);
      camera.lookAt(camTarget.x, camTarget.y, camTarget.z);
    }
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
