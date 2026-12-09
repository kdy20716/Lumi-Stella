// 스타일 공방: 캐쉬 전용 파츠형 커스터마이징 (얼굴 · 헤어 · 상의 · 하의 · 신발 · 모자 · 액세서리 + 무료 색상)
// 외형은 문자열 하나로 주고받음 → 기존 look 동기화(멀티 · 저장 · 로스터)를 그대로 사용
//   av:<얼굴>.<헤어>.<머리색>.<눈색>.<피부>.<상의>.<상의색>.<하의>.<하의색>.<신발>.<신발색>.<모자>.<액세서리>.<포인트색>
import STYLE from './data/style.json';

export type StyleSlot = 'face' | 'hair' | 'top' | 'bottom' | 'shoes' | 'hat' | 'acc';
export interface StylePart { id: string; name: string; price: number; desc?: string; gender?: 'm' | 'f'; sleeves?: 'short' | 'long' }
export interface Tone { d: string; b: string; l: string }

export const STYLE_SLOTS = STYLE.slots as { id: StyleSlot; name: string; icon: string }[];
export const STYLE_PARTS = STYLE.parts as Record<StyleSlot, StylePart[]>;
export const STYLE_COLORS = STYLE.colors as { skin: (Tone & { name: string })[]; hair: (Tone & { name: string })[]; eye: { name: string; c: string }[]; cloth: (Tone & { name: string })[] };

export interface AvatarSpec {
  face: string; hair: string; hc: number; eye: number; skin: number;
  top: string; tc: number; bottom: string; bc: number; shoes: string; sc: number;
  hat: string; acc: string; ac: number;
}
const FIELDS: (keyof AvatarSpec)[] = ['face', 'hair', 'hc', 'eye', 'skin', 'top', 'tc', 'bottom', 'bc', 'shoes', 'sc', 'hat', 'acc', 'ac'];
const COLOR_RANGE: Partial<Record<keyof AvatarSpec, keyof typeof STYLE_COLORS>> = { hc: 'hair', eye: 'eye', skin: 'skin', tc: 'cloth', bc: 'cloth', sc: 'cloth', ac: 'cloth' };
const PART_SLOT: Partial<Record<keyof AvatarSpec, StyleSlot>> = { face: 'face', hair: 'hair', top: 'top', bottom: 'bottom', shoes: 'shoes', hat: 'hat', acc: 'acc' };

export const isAvatarLook = (look: string | undefined): boolean => !!look && look.startsWith('av:');
export const stylePart = (slot: StyleSlot, id: string) => STYLE_PARTS[slot].find((p) => p.id === id);
/** 캐쉬 상점 상품 id (유료 파츠만) */
export const styleProductId = (slot: StyleSlot, id: string) => `st_${slot}_${id}`;

export function encodeAvatar(s: AvatarSpec): string {
  return `av:${FIELDS.map((f) => String(s[f])).join('.')}`;
}

/** 형식 · 범위가 올바를 때만 AvatarSpec (보유 여부는 따로) */
export function parseAvatar(look: string | undefined): AvatarSpec | null {
  if (!isAvatarLook(look) || look!.length > 120) return null;
  const v = look!.slice(3).split('.');
  if (v.length !== FIELDS.length) return null;
  const out: Record<string, string | number> = {};
  for (let i = 0; i < FIELDS.length; i++) {
    const f = FIELDS[i], raw = v[i];
    const pal = COLOR_RANGE[f];
    if (pal) {
      if (!/^\d{1,2}$/.test(raw)) return null;
      const n = Number(raw);
      if (n >= STYLE_COLORS[pal].length) return null;
      out[f] = n;
    } else {
      const slot = PART_SLOT[f]!;
      if (!stylePart(slot, raw)) return null;
      out[f] = raw;
    }
  }
  return out as unknown as AvatarSpec;
}

/** 이 외형에 쓰인 유료 파츠 상품 id 목록 */
export function avatarPaidProducts(s: AvatarSpec): string[] {
  const ids: string[] = [];
  for (const f of FIELDS) {
    const slot = PART_SLOT[f];
    if (!slot) continue;
    const part = stylePart(slot, String(s[f]));
    if (part && part.price > 0) ids.push(styleProductId(slot, part.id));
  }
  return ids;
}

/** 형식이 맞고 유료 파츠를 모두 보유했을 때만 착용 가능 (얼굴은 반드시 유료) */
export function isValidAvatarLook(look: string, owned: readonly string[] | undefined): boolean {
  const s = parseAvatar(look);
  if (!s) return false;
  const have = new Set(owned ?? []);
  return avatarPaidProducts(s).every((id) => have.has(id));
}

export const avatarGender = (look: string): 'm' | 'f' => (stylePart('face', parseAvatar(look)?.face ?? '')?.gender ?? 'm');

/** 처음 공방에 들어왔을 때 보여 줄 기본 코디 (현재 외형의 성별을 따라감) */
export function defaultAvatar(curLook: string): AvatarSpec {
  const cur = parseAvatar(curLook);
  if (cur) return cur;
  const girl = curLook.startsWith('f');
  return girl
    ? { face: 'pretty', hair: 'long', hc: 2, eye: 2, skin: 0, top: 'tee', tc: 9, bottom: 'pants', bc: 2, shoes: 'basic', sc: 0, hat: 'none', acc: 'none', ac: 9 }
    : { face: 'handsome', hair: 'short', hc: 1, eye: 0, skin: 1, top: 'tee', tc: 0, bottom: 'pants', bc: 3, shoes: 'basic', sc: 1, hat: 'none', acc: 'none', ac: 2 };
}

/** tools/art/char.mjs 의 look 객체로 변환 (클라이언트 실시간 스프라이트 생성용) */
export function avatarLookObject(s: AvatarSpec) {
  const C = STYLE_COLORS, t = (x: Tone) => ({ d: x.d, b: x.b, l: x.l });
  const top = stylePart('top', s.top);
  const hairStyle = s.hair;
  return {
    avatar: true,
    face: s.face,
    skin: t(C.skin[s.skin]),
    hair: t(C.hair[s.hc]),
    hairStyle,
    eye: C.eye[s.eye].c,
    shirt: t(C.cloth[s.tc]),
    pants: t(C.cloth[s.bc]),
    shoes: t(C.cloth[s.sc]),
    accent: t(C.cloth[s.ac]),
    top: s.top,
    outfit: s.top === 'onepiece' ? 'dress' : 'shirt',
    sleeves: top?.sleeves ?? 'short',
    bottom: s.bottom,
    shoeStyle: s.shoes,
    hat: s.hat === 'none' ? undefined : s.hat,
    acc: s.acc,
    glasses: s.acc === 'glasses',
  };
}
