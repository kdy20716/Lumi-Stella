// 스타일 공방 외형(av:...)을 브라우저에서 바로 그려 Phaser 스프라이트 시트 · 애니메이션으로 등록
// 한 번 그린 외형은 텍스처 키 = look 문자열로 재사용 → 기존 manifest.characters[look] 조회가 그대로 동작
import type Phaser from 'phaser';
import { ANIMS, buildCharacterSheet, type CharImg } from '../../../tools/art/char.mjs';
import { avatarLookObject, isAvatarLook, parseAvatar, type AvatarSpec } from '@shared/style';
import type { Manifest } from '../config';

function toCanvas(img: CharImg) {
  const cv = document.createElement('canvas');
  cv.width = img.w; cv.height = img.h;
  cv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.d), img.w, img.h), 0, 0);
  return cv;
}

/** look 이 스타일 공방 외형이면 시트를 만들어 등록. 이미 있거나 일반 외형이면 그대로 true/false */
export function ensureLookSheet(scene: Phaser.Scene, manifest: Manifest, look: string | undefined): boolean {
  if (!look) return false;
  if (manifest.characters[look]) return true;
  if (!isAvatarLook(look)) return false;
  const spec = parseAvatar(look);
  if (!spec) return false;
  const { img, meta } = buildCharacterSheet(avatarLookObject(spec));
  if (!scene.textures.exists(look)) scene.textures.addSpriteSheet(look, toCanvas(img) as unknown as HTMLImageElement, { frameWidth: meta.frameWidth, frameHeight: meta.frameHeight });
  for (const [name, a] of Object.entries(meta.anims)) {
    const key = `${look}:${name}`;
    if (!scene.anims.exists(key)) scene.anims.create({ key, frames: scene.anims.generateFrameNumbers(look, { start: a.start, end: a.end }), frameRate: a.fps, repeat: a.repeat });
  }
  manifest.characters[look] = { path: '', ...meta };
  return true;
}

/** 공방 미리보기용 가벼운 시트 (가만히 · 걷기만) */
const PREVIEW_ANIMS = ANIMS.filter((a) => a.key === 'idle' || a.key === 'walk');
export interface AvatarPreview { canvas: HTMLCanvasElement; frame: (anim: 'idle' | 'walk', dir: 'down' | 'left' | 'right' | 'up', t: number) => { sx: number; sy: number } }
export function buildAvatarPreview(spec: AvatarSpec): AvatarPreview {
  const { img, meta } = buildCharacterSheet(avatarLookObject(spec), { anims: PREVIEW_ANIMS });
  return {
    canvas: toCanvas(img),
    frame: (anim, dir, t) => {
      const a = meta.anims[`${anim}-${dir}`];
      const n = a.end - a.start + 1, fi = a.start + (Math.floor(t * a.fps) % n);
      return { sx: (fi % meta.columns) * meta.frameWidth, sy: Math.floor(fi / meta.columns) * meta.frameHeight };
    },
  };
}

/** 정면 첫 프레임 이미지 (프로필 · 로스터 초상용) — 외형별 캐시 */
const portraitCache = new Map<string, string>();
export function avatarPortraitUrl(look: string): string {
  const hit = portraitCache.get(look);
  if (hit !== undefined) return hit;
  const spec = parseAvatar(look);
  let url = '';
  if (spec) {
    const pv = buildAvatarPreview(spec), { sx, sy } = pv.frame('idle', 'down', 0);
    const cv = document.createElement('canvas'); cv.width = 48; cv.height = 48;
    cv.getContext('2d')!.drawImage(pv.canvas, sx, sy, 48, 48, 0, 0, 48, 48);
    url = cv.toDataURL();
  }
  portraitCache.set(look, url);
  return url;
}
