import type { ItemDef } from '../types';

/**
 * 물뿌리개가 적시는 칸 (겨냥한 칸이 가운데, 첫 번째). 서버 판정과 화면 미리 보기가 같이 씀.
 * 옆 · 앞뒤는 플레이어 칸에서 겨냥한 칸을 보는 방향 기준.
 */
export function wateringCells(item: ItemDef | undefined, from: [number, number], target: [number, number]): [number, number][] {
  const [side, deep] = item?.waterArea ?? [1, 1];
  const [tx, ty] = target;
  const sideways = Math.abs(tx - from[0]) > Math.abs(ty - from[1]);
  const rx = ((sideways ? deep : side) - 1) / 2, ry = ((sideways ? side : deep) - 1) / 2;
  const cells: [number, number][] = [[tx, ty]];
  for (let y = ty - ry; y <= ty + ry; y++) for (let x = tx - rx; x <= tx + rx; x++) if (x !== tx || y !== ty) cells.push([x, y]);
  return cells;
}
