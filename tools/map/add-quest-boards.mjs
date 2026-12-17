// 도시가 아닌 마을마다 「의뢰 게시판」(board) 설치: 마을 이름 표지판 옆 빈 칸에 2칸짜리 게시판
//   node tools/map/add-quest-boards.mjs
import fs from 'node:fs';
const region = JSON.parse(fs.readFileSync('shared/data/region.json', 'utf8'));
const P = (o, n) => o.properties?.find((p) => p.name === n)?.value;
for (const [id, meta] of Object.entries(region.maps)) {
  if (meta.kind !== 'town' || meta.biome === 'city') continue;
  const file = `client/public/assets/maps/${id}.json`;
  const m = JSON.parse(fs.readFileSync(file, 'utf8'));
  const W = m.width, H = m.height;
  const objLayer = m.layers.find((l) => l.name === 'Objects');
  if (objLayer.objects.some((o) => o.type === 'board')) { console.log(id, 'already has board'); continue; }
  const col = m.layers.find((l) => l.name === 'Collision');
  const ground = m.layers.find((l) => l.name === 'Ground');
  const used = new Set();
  for (const l of m.layers) for (const o of l.objects ?? []) {
    const cx = P(o, 'cellX'), cy = P(o, 'cellY'); if (cx == null) continue;
    const w = P(o, 'cellW') ?? 1, h = P(o, 'cellH') ?? 1;
    for (let dx = -1; dx <= w; dx++) for (let dy = -1; dy <= h; dy++) used.add(`${cx + dx},${cy - dy}`);
  }
  for (const w of m.layers.find((l) => l.name === 'Warps')?.objects ?? []) for (let x = Math.floor(w.x / 16) - 2; x <= Math.ceil((w.x + w.width) / 16) + 2; x++) for (let y = Math.floor(w.y / 16) - 2; y <= Math.ceil((w.y + w.height) / 16) + 2; y++) used.add(`${x},${y}`);
  const free = (x, y) => x > 1 && y > 1 && x < W - 2 && y < H - 2 && !col.data[y * W + x] && ground.data[y * W + x] && !used.has(`${x},${y}`);
  const signs = objLayer.objects.filter((o) => o.type === 'sign' && !/[←→↑↓]/.test(String(P(o, 'text') ?? '')));
  let placed = null;
  for (const s of signs) {
    const sx = P(s, 'cellX'), sy = P(s, 'cellY');
    for (const [dx, dy] of [[2, 0], [-3, 0], [2, -1], [-3, -1], [3, 1], [-4, 1], [0, -3], [0, 3], [4, 0], [-5, 0]]) {
      const x = sx + dx, y = sy + dy;
      if (free(x, y) && free(x + 1, y) && free(x, y + 1) && free(x + 1, y + 1)) { placed = [x, y]; break; }
    }
    if (placed) break;
  }
  if (!placed) { console.log(id, 'NO SPOT'); continue; }
  const [x, y] = placed;
  const nid = Math.max(...m.layers.flatMap((l) => (l.objects ?? []).map((o) => o.id))) + 1;
  objLayer.objects.push({ id: nid, name: 'board', type: 'board', x: x * 16 + 16, y: y * 16 + 16, width: 0, height: 0, rotation: 0, visible: true, point: true,
    properties: [{ name: 'cellX', type: 'int', value: x }, { name: 'cellY', type: 'int', value: y }, { name: 'cellW', type: 'int', value: 2 }, { name: 'cellH', type: 'int', value: 1 }, { name: 'interact', type: 'string', value: 'board' }] });
  col.data[y * W + x] = 129; col.data[y * W + x + 1] = 129;
  if (m.nextobjectid <= nid) m.nextobjectid = nid + 1;
  fs.writeFileSync(file, JSON.stringify(m));
  console.log(id, 'board at', x, y);
}
