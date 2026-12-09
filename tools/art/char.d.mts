// char.mjs 타입 선언 (클라이언트 스타일 공방이 브라우저에서 직접 캐릭터 시트를 그릴 때 사용)
export interface CharAnimDef { key: string; fps: number; repeat: number; gen: (dir: string) => unknown[] }
export interface CharSheetMeta {
  frameWidth: number; frameHeight: number; originX: number; originY: number; columns: number;
  anims: Record<string, { start: number; end: number; fps: number; repeat: number }>;
}
export interface CharImg { w: number; h: number; d: Uint8ClampedArray }
export const FW: number;
export const FH: number;
export const ANIMS: CharAnimDef[];
export function buildCharacterSheet(look: object, opts?: { anims?: CharAnimDef[] }): { img: CharImg; meta: CharSheetMeta };
