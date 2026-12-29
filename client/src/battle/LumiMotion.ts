// 루미 종별 개성 모션(비행 · 부유 · 울부짖기 · 발구르기 등) + 전설 루미 전용 다층 아우라 시스템
import Phaser from 'phaser';
import { SPECIES } from '@shared/data';
import { sfx } from '../audio/Sfx';
import { shakePx } from './MoveFx';

export type IdleMotion = 'fly' | 'float' | 'bounce' | 'heavy' | 'agile';
export type ActionMotion = 'roar' | 'soar' | 'stomp' | 'sparkle' | 'splash' | 'hop';

export interface LumiMotionProfile {
  idle: IdleMotion;
  action: ActionMotion;
  hoverHeight: number; // 비행/부유 시 기본 공중 높이(px)
  bobAmp: number;      // 상하 진폭(px)
  bobSpeed: number;    // 진동 속도(rad/s)
}

export interface LegendAuraConfig {
  core: number;
  outer: number;
  accent: number;
  flashRgb: [number, number, number];
  style: 'star' | 'divine' | 'aurora' | 'abyss' | 'flame' | 'storm' | 'moon' | 'quake' | 'forest';
  roarSfx: 'roar' | 'sparkle';
}

export const LEGEND_AURA_CONFIG: Record<string, LegendAuraConfig> = {
  byeolmuri: { core: 0x5ee8ff, outer: 0x3a46c8, accent: 0xffe58a, flashRgb: [160, 235, 255], style: 'star', roarSfx: 'roar' },
  onnuri:    { core: 0xfff6c8, outer: 0xd294ff, accent: 0xffd65a, flashRgb: [255, 248, 210], style: 'divine', roarSfx: 'roar' },
  stella:    { core: 0xff92e4, outer: 0x6a52d8, accent: 0x88f4ff, flashRgb: [255, 175, 240], style: 'aurora', roarSfx: 'sparkle' },
  haerang:   { core: 0x6ef0ff, outer: 0x1558b8, accent: 0xffe878, flashRgb: [130, 235, 255], style: 'abyss', roarSfx: 'roar' },
  hwaryun:   { core: 0xffae38, outer: 0xd8280a, accent: 0xfff4b0, flashRgb: [255, 165, 85], style: 'flame', roarSfx: 'roar' },
  hwiram:    { core: 0xb6ecff, outer: 0x2468a8, accent: 0xffe14a, flashRgb: [195, 238, 255], style: 'storm', roarSfx: 'roar' },
  narin:     { core: 0xffc2e6, outer: 0xa848c0, accent: 0xfff4b0, flashRgb: [255, 200, 235], style: 'moon', roarSfx: 'sparkle' },
  banseok:   { core: 0xffd050, outer: 0x8a4c10, accent: 0xfff4c0, flashRgb: [255, 210, 110], style: 'quake', roarSfx: 'roar' },
  cheongyeop:{ core: 0xa8f888, outer: 0x247a3a, accent: 0xffe08a, flashRgb: [175, 255, 160], style: 'forest', roarSfx: 'roar' },
  mirim:     { core: 0x86ffd4, outer: 0x1d8a64, accent: 0xfff08a, flashRgb: [155, 255, 220], style: 'forest', roarSfx: 'sparkle' },
  nyxion:    { core: 0xd884ff, outer: 0x3a1a7a, accent: 0x70e8ff, flashRgb: [215, 150, 255], style: 'abyss', roarSfx: 'roar' },
  // 솔라리스 신대륙 전설 · 신화 6종 + 아스트라 전용 아우라
  coralia:   { core: 0x70f4ff, outer: 0x127c98, accent: 0xff94c8, flashRgb: [150, 244, 255], style: 'abyss', roarSfx: 'sparkle' },
  sakuraya:  { core: 0xffb8dc, outer: 0xc84888, accent: 0x98f8c0, flashRgb: [255, 200, 232], style: 'moon', roarSfx: 'sparkle' },
  amethion:  { core: 0xc08cff, outer: 0x421c88, accent: 0x78f4ff, flashRgb: [200, 165, 255], style: 'quake', roarSfx: 'roar' },
  eclipsa:   { core: 0xff5898, outer: 0x26124c, accent: 0xc08cff, flashRgb: [255, 120, 175], style: 'abyss', roarSfx: 'roar' },
  aurorion:  { core: 0x78f4ff, outer: 0x2468b8, accent: 0x68ffd8, flashRgb: [150, 245, 255], style: 'aurora', roarSfx: 'roar' },
  solarion:  { core: 0xffe860, outer: 0xd86814, accent: 0xb878ff, flashRgb: [255, 238, 145], style: 'divine', roarSfx: 'roar' },
  astra:     { core: 0x98b8ff, outer: 0x2a3488, accent: 0xffe460, flashRgb: [175, 205, 255], style: 'star', roarSfx: 'roar' },
  // 솔라리스 신규 전설 5종 (인공 실험체 3 + 실험체 001(ZENITH) + 공존 전설 하모니아)
  proto_alpha:    { core: 0xff78d8, outer: 0x6c2898, accent: 0x68f4ff, flashRgb: [255, 160, 235], style: 'aurora', roarSfx: 'sparkle' },
  proto_venom:    { core: 0x58f080, outer: 0x481878, accent: 0xc068ff, flashRgb: [140, 255, 175], style: 'abyss', roarSfx: 'roar' },
  proto_mecha:    { core: 0xff78d8, outer: 0x2c4888, accent: 0xffe060, flashRgb: [200, 190, 255], style: 'star', roarSfx: 'roar' },
  nyx_aether:     { core: 0xd870ff, outer: 0x4a1688, accent: 0xff78e8, flashRgb: [225, 155, 255], style: 'abyss', roarSfx: 'roar' },
  harmony_celest: { core: 0xffe878, outer: 0xd868a8, accent: 0x68f0c8, flashRgb: [255, 235, 210], style: 'divine', roarSfx: 'sparkle' },
};

export function isLegendSpecies(species: string): boolean {
  return species in LEGEND_AURA_CONFIG;
}

const FLY_IDS = new Set([
  'poreureu', 'hwaryun', 'hwiram', 'narin', 'byeolmuri', 'onnuri', 'astra', 'mirim', 'nyxion',
  'a1a', 'a1b', 'a1c', 'a3a', 'a3b', 'a3c', 'a5a', 'a5b', 'a5c',
  'f1a', 'f1b', 'f1c', 'l5a', 'l5b', 'l5c', 'g5c', 'w4c', 'e5c', 'a4b', 'a4c', 'l2c',
  'skydrake', 'celestdrake', 'sunfalcon', 'starowl', 'blossomoth', 'eclipsa', 'aurorion', 'solarion',
  'sol_a1a', 'sol_a1b', 'sol_a1c', 'sol_a2a', 'sol_a2b', 'sol_a2c', 'sol_d1a', 'sol_d1b', 'sol_d1c',
  'sol_d2a', 'sol_d2b', 'sol_d2c', 'sol_d3b', 'sol_d3c', 'sol_k1a', 'sol_k1b', 'sol_k1c',
  'sol_l2c', 'sol_l3c', 'sol_n2b', 'sol_f2c', 'sol_i3a',
]);
const FLOAT_IDS = new Set([
  'banjjak', 'stella', 'haerang', 'coralia', 'sakuraya', 'amethion', 'abyssray',
  'proto_alpha', 'proto_mecha', 'nyx_aether', 'harmony_celest',
  'f3a', 'f3b', 'f3c', 'l1a', 'l1b', 'l1c', 'l2a', 'l2b', 'a2a', 'a2b', 'a2c',
  'sol_w2a', 'sol_w2b', 'sol_w2c', 'sol_y1a', 'sol_y1b', 'sol_y1c', 'sol_y2a', 'sol_y2b', 'sol_y2c',
  'sol_t1a', 'sol_t1b', 'sol_t1c', 'sol_t3a', 'sol_t3b', 'sol_t3c',
  'sol_s3a', 'sol_s3b', 'sol_s3c', 'sol_l1a', 'sol_l1b', 'sol_l1c', 'sol_l3a', 'sol_l3b',
  'sol_k3a', 'sol_k3b', 'sol_i3b', 'sol_i3c',
]);
const BOUNCE_IDS = new Set([
  'mallang', 'pongpong', 'morak', 'morak2', 'morak3', 'posil', 'coralin',
  'w1a', 'w1b', 'w1c', 'w3a', 'w3b', 'w3c', 'e1a', 'e1b', 'e1c', 'l3a', 'l3b', 'l3c',
  'sol_w1a', 'sol_w1b', 'sol_g1a', 'sol_g2a', 'sol_y3a', 'sol_y3b', 'sol_y3c',
  'sol_m3a', 'sol_m3b', 'sol_i1a', 'sol_i1b', 'sol_i1c', 'sol_i2a', 'sol_i2b', 'sol_i2c',
]);
const HEAVY_IDS = new Set([
  'banseok', 'ikkigom', 'jagal', 'amethgolem', 'auratitan', 'prismcrab',
  'g1c', 'g3a', 'g3b', 'g3c', 'f2a', 'f2b', 'f2c',
  'e2a', 'e2b', 'e2c', 'e3a', 'e3b', 'e3c', 'e4a', 'e4b', 'e4c',
  'n1a', 'n1b', 'n1c', 'n4a', 'n4b', 'n4c', 'w5b', 'w5c',
  'sol_s1a', 'sol_s1b', 'sol_s1c', 'sol_s2b', 'sol_s2c', 'sol_e1a', 'sol_e1b', 'sol_e1c',
  'sol_e2c', 'sol_e3a', 'sol_e3c', 'sol_g3a', 'sol_g3b', 'sol_g3c', 'sol_m2a', 'sol_m2b', 'sol_m2c',
]);
const ROAR_IDS = new Set([
  'saerok3', 'chalang3', 'morak3', 'solsphinx', 'aurorawolf', 'celestdrake', 'coralking',
  'eclipsa', 'aurorion', 'solarion', 'amethion', 'astra',
  'busit', 'byeolmuri', 'onnuri', 'haerang', 'hwaryun', 'banseok', 'cheongyeop', 'nyxion',
  'f4a', 'f4b', 'f4c', 'f2c', 'e5a', 'e5b', 'e5c', 'w4b', 'w4c', 'g5c', 'n5b', 'n5c', 'n1c', 'n3c',
  'sol_d1c', 'sol_d2c', 'sol_d3c', 'sol_f1c', 'sol_f3c', 'sol_k2c', 'sol_t2c', 'sol_n2c',
]);

/** 모든 289종 루미의 대기/특기 모션 프로필 반환 */
export function getMotionProfile(species: string): LumiMotionProfile {
  const sp = SPECIES[species];
  const type = sp?.type ?? '노말';
  const kind = sp?.kind ?? '';

  let idle: IdleMotion = 'agile';
  if (FLY_IDS.has(species) || /새|나비|박쥐|매|올빼미|학|봉황|와이번|비룡|그리폰|페가수스/.test(kind)) idle = 'fly';
  else if (FLOAT_IDS.has(species) || /반딧불|등불|구름|별|프리즘|검|가오리|해파리|해마|세라핌|천사|여신|세이렌/.test(kind)) idle = 'float';
  else if (BOUNCE_IDS.has(species) || /개구리|물방울|토끼|펭귄|돌고래|고래|물범|캥거/.test(kind)) idle = 'bounce';
  else if (HEAVY_IDS.has(species) || /곰|판다|거북|바위|두더지|거인|거신|골렘|타이탄|집게|전갈|문어/.test(kind)) idle = 'heavy';

  let action: ActionMotion = 'hop';
  if (ROAR_IDS.has(species) || type === '드래곤' || type === '암흑' || /사자|늑대|용|룡/.test(kind)) action = 'roar';
  else if (idle === 'fly') action = 'soar';
  else if (idle === 'heavy' || type === '땅' || type === '격투' || type === '강철') action = 'stomp';
  else if (type === '빛' || type === '요정' || type === '얼음' || type === '전기' || species === 'stella' || species === 'narin') action = 'sparkle';
  else if (type === '물') action = 'splash';

  const hoverHeight = idle === 'fly' ? (isLegendSpecies(species) ? 10 : 9) : idle === 'float' ? 5 : 0;
  const bobAmp = idle === 'fly' ? 4.2 : idle === 'float' ? 3.2 : idle === 'bounce' ? 3.0 : idle === 'heavy' ? 0.9 : 1.3;
  const bobSpeed = idle === 'fly' ? 4.6 : idle === 'float' ? 2.8 : idle === 'bounce' ? 5.2 : idle === 'heavy' ? 2.0 : 3.4;

  return { idle, action, hoverHeight, bobAmp, bobSpeed };
}

/** 배틀 대기 중 종별 모션 컨트롤러 (비행 부유 · 그림자 축소 · 탄성 호흡 · 주기적 울부짖기/날갯짓) */
export interface IdleMotionHandle {
  update: (timeSec: number, paused: boolean) => void;
  setBase: (x: number, y: number, scale: number) => void;
  playSignature: () => void;
  destroy: () => void;
}

export function attachIdleMotion(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  shadow: Phaser.GameObjects.Ellipse,
  species: string,
  baseX: number,
  baseY: number,
  baseScale: number,
): IdleMotionHandle {
  const prof = getMotionProfile(species);
  let bx = baseX, by = baseY, bs = baseScale;
  let phaseOff = Math.random() * Math.PI * 2;
  let activeSig = false;
  let destroyed = false;

  const baseShadowSx = shadow.scaleX;
  const baseShadowSy = shadow.scaleY;

  const playSignature = () => {
    if (destroyed || activeSig || !sprite.visible || sprite.alpha < 0.5) return;
    activeSig = true;
    const done = () => { activeSig = false; };
    playActionMotion(scene, sprite, shadow, species, bx, by - prof.hoverHeight, bs, done);
  };

  // 배틀 중 7~11초마다 자연스럽게 울부짖거나 날아오르는 대기 연출
  const idleTimer = scene.time.addEvent({
    delay: Phaser.Math.Between(7500, 11500),
    loop: true,
    callback: () => {
      if (!destroyed && !activeSig && sprite.visible && sprite.alpha > 0.8 && Math.random() < 0.55) {
        playSignature();
      }
    },
  });

  return {
    setBase(x: number, y: number, scale: number) { bx = x; by = y; bs = scale; },
    playSignature,
    update(timeSec: number, paused: boolean) {
      if (destroyed || paused || activeSig || !sprite.visible || sprite.alpha < 0.1) return;
      const t = timeSec * prof.bobSpeed + phaseOff;
      const s = Math.sin(t);
      const c = Math.cos(t);

      if (prof.idle === 'fly') {
        const lift = prof.hoverHeight + s * prof.bobAmp;
        sprite.y = by - lift;
        sprite.x = bx + c * 2.2;
        sprite.angle = c * 3.5;
        const shK = Math.max(0.58, 1 - lift * 0.025);
        shadow.setScale(baseShadowSx * shK, baseShadowSy * shK);
        shadow.setAlpha(0.35 * shK);
      } else if (prof.idle === 'float') {
        const lift = prof.hoverHeight + s * prof.bobAmp;
        sprite.y = by - lift;
        sprite.x = bx + Math.sin(t * 0.5) * 1.8;
        sprite.angle = Math.sin(t * 0.5) * 2.0;
        const shK = Math.max(0.68, 1 - lift * 0.02);
        shadow.setScale(baseShadowSx * shK, baseShadowSy * shK);
      } else if (prof.idle === 'bounce') {
        const hop = Math.max(0, s) * prof.bobAmp;
        sprite.y = by - hop;
        const sq = s < 0 ? Math.abs(s) * 0.07 : -Math.abs(s) * 0.04;
        sprite.setScale(bs * (1 + sq), bs * (1 - sq));
        const shK = Math.max(0.75, 1 - hop * 0.03);
        shadow.setScale(baseShadowSx * shK, baseShadowSy * shK);
      } else if (prof.idle === 'heavy') {
        const breathe = (s + 1) * 0.5;
        sprite.y = by;
        sprite.setScale(bs * (1 + breathe * 0.035), bs * (1 - breathe * 0.025));
      } else {
        const breathe = (s + 1) * 0.5;
        sprite.y = by - breathe * prof.bobAmp;
        sprite.setScale(bs * (1 + breathe * 0.02), bs * (1 - breathe * 0.015));
      }
    },
    destroy() {
      destroyed = true;
      idleTimer.remove(false);
    },
  };
}

/** 종별 특기 모션 1회 재생 (울부짖기 · 공중 비상 · 발구르기 · 반짝임 · 물보라 · 점프) */
export function playActionMotion(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  shadow: Phaser.GameObjects.Ellipse,
  species: string,
  baseX: number,
  baseY: number,
  baseScale: number,
  onDone?: () => void,
) {
  const prof = getMotionProfile(species);
  const b = sprite.getBounds();
  const cx = b.centerX, cy = b.centerY;

  switch (prof.action) {
    case 'roar': {
      // 울부짖기: 몸을 뒤로 젖혔다 크게 부풀며 종별 고유 울음소리 + 포효 파동!
      sfx.cry(species);
      scene.tweens.add({
        targets: sprite,
        scaleX: baseScale * 1.14,
        scaleY: baseScale * 1.12,
        y: baseY - 3,
        duration: 150,
        yoyo: true,
        repeat: 1,
        ease: 'Back.Out',
        onComplete: () => { sprite.setScale(baseScale); sprite.setPosition(baseX, baseY); onDone?.(); },
      });
      const col = LEGEND_AURA_CONFIG[species]?.core ?? 0xfff0b0;
      for (let i = 0; i < 3; i++) {
        scene.time.delayedCall(i * 95, () => {
          if (!scene.sys.isActive()) return;
          const ring = scene.add.circle(cx, cy - 2, 5).setStrokeStyle(1.6, col, 0.85).setDepth(sprite.depth + 2);
          scene.tweens.add({ targets: ring, scale: 4.2, alpha: 0, duration: 420, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
        });
      }
      if (isLegendSpecies(species)) shakePx(scene.cameras.main, 260, 5);
      break;
    }
    case 'soar': {
      // 하늘 날기: 공중으로 크게 솟아오르며 고유 울음소리 + 바람 링 & 날갯짓
      sfx.cry(species);
      sfx.play('sk_gust');
      scene.tweens.add({
        targets: sprite,
        y: baseY - 14,
        angle: -6,
        duration: 240,
        yoyo: true,
        hold: 120,
        ease: 'Sine.InOut',
        onComplete: () => { sprite.setAngle(0); sprite.setPosition(baseX, baseY); onDone?.(); },
      });
      const windCol = LEGEND_AURA_CONFIG[species]?.core ?? 0xd8f4ff;
      const gust = scene.add.ellipse(baseX, baseY + 6, 26, 6).setStrokeStyle(1.5, windCol, 0.85).setDepth(sprite.depth - 1);
      scene.tweens.add({ targets: gust, scaleX: 2.1, scaleY: 1.6, alpha: 0, duration: 420, ease: 'Cubic.Out', onComplete: () => gust.destroy() });
      break;
    }
    case 'stomp': {
      // 발구르기: 묵직하게 울부짖고 떠올랐다 내려찍으며 흙먼지 + 화면 진동
      sfx.cry(species);
      scene.tweens.add({
        targets: sprite,
        y: baseY - 8,
        duration: 150,
        ease: 'Quad.Out',
        onComplete: () => {
          scene.tweens.add({
            targets: sprite,
            y: baseY,
            scaleX: baseScale * 1.12,
            scaleY: baseScale * 0.88,
            duration: 90,
            ease: 'Quad.In',
            onComplete: () => {
              sfx.play('rock_break');
              shakePx(scene.cameras.main, 160, isLegendSpecies(species) ? 6 : 3);
              const ring = scene.add.ellipse(baseX, baseY + 2, 24, 6).setStrokeStyle(1.8, 0xd8b888, 0.85).setDepth(sprite.depth - 1);
              scene.tweens.add({ targets: ring, scaleX: 2.3, scaleY: 1.8, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
              scene.tweens.add({ targets: sprite, scaleX: baseScale, scaleY: baseScale, duration: 140, ease: 'Back.Out', onComplete: () => onDone?.() });
            },
          });
        },
      });
      break;
    }
    case 'sparkle': {
      // 빛/요정: 우아하게 반짝이며 고유 울음소리 + 회전 성광
      sfx.cry(species);
      const col = LEGEND_AURA_CONFIG[species]?.core ?? 0xffe896;
      scene.tweens.add({
        targets: sprite,
        y: baseY - 6,
        scaleX: baseScale * 1.08,
        scaleY: baseScale * 1.08,
        duration: 220,
        yoyo: true,
        ease: 'Sine.InOut',
        onComplete: () => { sprite.setScale(baseScale); sprite.setPosition(baseX, baseY); onDone?.(); },
      });
      if (scene.textures.exists('sparkle')) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const sp = scene.add.image(cx, cy, 'sparkle').setTint(col).setScale(0.7).setBlendMode(Phaser.BlendModes.ADD).setDepth(sprite.depth + 2);
          scene.tweens.add({ targets: sp, x: cx + Math.cos(a) * 20, y: cy + Math.sin(a) * 14, alpha: 0, duration: 480, onComplete: () => sp.destroy() });
        }
      }
      break;
    }
    case 'splash': {
      // 물 루미: 경쾌하게 튀어오르며 고유 울음소리 + 물방울 파문
      sfx.cry(species);
      sfx.play('splash');
      scene.tweens.add({
        targets: sprite,
        y: baseY - 7,
        duration: 160,
        yoyo: true,
        ease: 'Quad.Out',
        onComplete: () => { sprite.setPosition(baseX, baseY); onDone?.(); },
      });
      const ring = scene.add.ellipse(baseX, baseY + 1, 20, 6).setStrokeStyle(1.5, 0x70d8ff, 0.85).setDepth(sprite.depth - 1);
      scene.tweens.add({ targets: ring, scaleX: 2.2, scaleY: 1.7, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      break;
    }
    default: {
      // 기민한 점프 + 고유 울음소리
      sfx.cry(species);
      scene.tweens.add({
        targets: sprite,
        y: baseY - 6,
        duration: 130,
        yoyo: true,
        repeat: 1,
        ease: 'Quad.Out',
        onComplete: () => { sprite.setPosition(baseX, baseY); onDone?.(); },
      });
      break;
    }
  }
  void shadow;
}

/** 전설 루미 전용 다층 배틀/필드 아우라 (바닥 마법진 링 + 이중 후광 + 속성별 고유 입자) */
export interface LegendAuraHandle {
  surge: () => void;
  setPosition: (x: number, y: number) => void;
  destroy: () => void;
}

export function attachLegendAura(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  species: string,
  opts: { x: number; y: number; scale?: number; baseDepth?: number; compact?: boolean } = { x: 0, y: 0 },
): LegendAuraHandle | undefined {
  const cfg = LEGEND_AURA_CONFIG[species];
  if (!cfg) return undefined;

  const sc = opts.scale ?? 1;
  const baseDepth = opts.baseDepth ?? sprite.depth;
  const compact = !!opts.compact;
  let ax = opts.x, ay = opts.y;
  let destroyed = false;
  const objs: Phaser.GameObjects.GameObject[] = [];

  // 1) 바닥 신성한 링 (원근감 있는 타원 에너지 링 2겹)
  const groundOuter = scene.add.ellipse(ax, ay + 2 * sc, 54 * sc, 15 * sc)
    .setStrokeStyle(1.8, cfg.core, 0.72)
    .setFillStyle(cfg.outer, 0.14)
    .setDepth(baseDepth - 2);
  const groundInner = scene.add.ellipse(ax, ay + 2 * sc, 36 * sc, 10 * sc)
    .setStrokeStyle(1.2, cfg.accent, 0.85)
    .setDepth(baseDepth - 2);
  objs.push(groundOuter, groundInner);
  scene.tweens.add({ targets: groundOuter, scaleX: 1.14, scaleY: 1.12, alpha: 0.4, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  scene.tweens.add({ targets: groundInner, scaleX: 0.88, scaleY: 0.9, alpha: 0.5, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

  // 2) 이중 발광 코로나 후광 (바깥 속성색 + 안쪽 밝은 핵심색)
  let outerGlow: Phaser.GameObjects.Image | undefined;
  let innerGlow: Phaser.GameObjects.Image | undefined;
  if (scene.textures.exists('glow')) {
    outerGlow = scene.add.image(ax, ay - 30 * sc, 'glow')
      .setScale(1.25 * sc)
      .setTint(cfg.outer)
      .setAlpha(0.68)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(baseDepth - 2);
    innerGlow = scene.add.image(ax, ay - 28 * sc, 'glow')
      .setScale(0.75 * sc)
      .setTint(cfg.core)
      .setAlpha(0.52)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(baseDepth - 1);
    objs.push(outerGlow, innerGlow);
    scene.tweens.add({ targets: outerGlow, scale: 1.48 * sc, alpha: 0.36, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    scene.tweens.add({ targets: innerGlow, scale: 0.94 * sc, alpha: 0.72, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }

  // 3) 전설별 고유 실시간 에너지 파티클
  const hasSparkle = scene.textures.exists('sparkle');
  const partTimer = scene.time.addEvent({
    delay: compact ? 340 : 155,
    loop: true,
    callback: () => {
      if (destroyed || !sprite.visible || sprite.alpha < 0.4) return;
      const spreadX = (compact ? 18 : 38) * sc;
      const spreadY = (compact ? 16 : 36) * sc;
      const ox = Phaser.Math.FloatBetween(-spreadX, spreadX);
      const oy = Phaser.Math.FloatBetween(0, spreadY);
      const px = ax + ox, py = ay - oy;

      if (cfg.style === 'flame') {
        // 화륜: 타오르는 불꽃 불티 상승
        const p = scene.add.circle(px, py, Phaser.Math.FloatBetween(1.2, 2.4) * sc, Math.random() < 0.5 ? cfg.core : cfg.accent, 0.95)
          .setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1);
        scene.tweens.add({ targets: p, x: px + Phaser.Math.Between(-10, 10) * sc, y: py - Phaser.Math.Between(28, 56) * sc, scale: 0.1, alpha: 0, duration: 950, onComplete: () => p.destroy() });
      } else if (cfg.style === 'storm') {
        // 휘람: 회오리치는 바람 줄기 + 간헐적 번개 섬광
        const bar = scene.add.rectangle(px, py - 8 * sc, Phaser.Math.Between(8, 16) * sc, 1.3 * sc, Math.random() < 0.28 ? cfg.accent : cfg.core, 0.9)
          .setAngle(Phaser.Math.Between(-25, 15)).setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1);
        scene.tweens.add({ targets: bar, x: bar.x + Phaser.Math.Between(18, 36) * sc, y: bar.y - Phaser.Math.Between(10, 24) * sc, alpha: 0, duration: 480, onComplete: () => bar.destroy() });
      } else if (cfg.style === 'abyss') {
        // 해랑: 심해 물방울 링 + 청록빛 거품 상승
        const bub = scene.add.circle(px, py, Phaser.Math.FloatBetween(1.4, 2.8) * sc)
          .setStrokeStyle(1, cfg.core, 0.95).setFillStyle(0xffffff, 0.25)
          .setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1);
        scene.tweens.add({ targets: bub, x: px + Math.sin(scene.time.now / 200 + ox) * 10 * sc, y: py - Phaser.Math.Between(26, 52) * sc, alpha: 0, duration: 1200, onComplete: () => bub.destroy() });
      } else if (cfg.style === 'quake') {
        // 반석: 공중 부양하는 호박 바위 파편 + 황금 파동
        const shard = scene.add.rectangle(px, ay + 2 * sc, 2.8 * sc, 2.8 * sc, Math.random() < 0.5 ? cfg.core : 0x9a805e, 0.95)
          .setAngle(45).setDepth(baseDepth + 1);
        scene.tweens.add({ targets: shard, y: ay - Phaser.Math.Between(24, 46) * sc, angle: 225, alpha: 0, duration: 1150, ease: 'Sine.Out', onComplete: () => shard.destroy() });
      } else if (cfg.style === 'forest') {
        // 청엽: 사계절 잎사귀가 바람에 흩날림
        const leafCols = [0x8ae05a, 0xffb0d0, 0xf29a3a, 0xfff08a];
        const col = leafCols[Phaser.Math.Between(0, leafCols.length - 1)];
        const lf = scene.add.ellipse(px, py - 10 * sc, 3.6 * sc, 2 * sc, col, 0.92).setDepth(baseDepth + 1);
        scene.tweens.add({ targets: lf, x: px + Phaser.Math.Between(-22, 22) * sc, y: py - Phaser.Math.Between(16, 40) * sc, angle: 180, alpha: 0, duration: 1350, onComplete: () => lf.destroy() });
      } else if (cfg.style === 'moon') {
        // 나린: 분홍 꽃잎 + 달빛 반짝이
        const pt = scene.add.ellipse(px, py - 8 * sc, 3.2 * sc, 2 * sc, Math.random() < 0.5 ? cfg.core : cfg.accent, 0.92)
          .setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1);
        scene.tweens.add({ targets: pt, x: px + Math.sin(scene.time.now / 220) * 18 * sc, y: py - Phaser.Math.Between(20, 44) * sc, angle: 200, alpha: 0, duration: 1300, onComplete: () => pt.destroy() });
      } else if (cfg.style === 'divine') {
        // 제네시스(온누리): 일곱 속성 프리즘 빛구슬 상승
        const orbs = [0xffffff, 0x5fae4a, 0x3f8fc8, 0xe8642e, 0xd0a060, 0x7ab8d8, 0xffe066];
        const col = orbs[Phaser.Math.Between(0, orbs.length - 1)];
        const p = hasSparkle
          ? scene.add.image(px, py, 'sparkle').setTint(col).setScale(0.7 * sc).setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1)
          : scene.add.circle(px, py, 2 * sc, col, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1);
        scene.tweens.add({ targets: p, x: px + ox * 0.35, y: py - Phaser.Math.Between(30, 58) * sc, alpha: 0, duration: 1350, onComplete: () => p.destroy() });
      } else {
        // 별무리 · 스텔라: 성광/오로라 입자 상승
        const col = Math.random() < 0.5 ? cfg.core : cfg.accent;
        const p = hasSparkle
          ? scene.add.image(px, py, 'sparkle').setTint(col).setScale(0.68 * sc).setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1)
          : scene.add.circle(px, py, 1.8 * sc, col, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(baseDepth + 1);
        const dx = cfg.style === 'star' ? -20 * sc : Math.sin(scene.time.now / 240) * 24 * sc;
        scene.tweens.add({ targets: p, x: px + dx, y: py - Phaser.Math.Between(26, 56) * sc, alpha: 0, duration: 1300, onComplete: () => p.destroy() });
      }
    },
  });

  return {
    surge() {
      if (destroyed) return;
      const ring = scene.add.circle(ax, ay - 24 * sc, 8 * sc)
        .setStrokeStyle(2.2, cfg.core, 0.95)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(baseDepth + 2);
      scene.tweens.add({ targets: ring, scale: 5.5, alpha: 0, duration: 520, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
    },
    setPosition(x: number, y: number) {
      ax = x; ay = y;
      groundOuter.setPosition(ax, ay + 2 * sc);
      groundInner.setPosition(ax, ay + 2 * sc);
      outerGlow?.setPosition(ax, ay - 30 * sc);
      innerGlow?.setPosition(ax, ay - 28 * sc);
    },
    destroy() {
      destroyed = true;
      partTimer.remove(false);
      for (const o of objs) o.destroy();
    },
  };
}

/** 전설 루미 배틀장 등장 시 압도적인 위압감/아우라 폭발 연출 (9종 모두 고유 색·파동·포효) */
export function playLegendEntrance(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  species: string,
  x: number,
  y: number,
) {
  const cfg = LEGEND_AURA_CONFIG[species];
  if (!cfg) return;
  const cam = scene.cameras.main;
  const [r, g, b] = cfg.flashRgb;
  const ringCol = Phaser.Display.Color.GetColor(r, g, b);

  // 어두운 시네마틱 암전 베일로 전설의 포스를 강조
  const veil = scene.add.rectangle(cam.midPoint.x, cam.midPoint.y, 420, 260, cfg.outer, 0.28).setDepth(-2);
  scene.tweens.add({ targets: veil, alpha: 0, duration: 1500, delay: 400, onComplete: () => veil.destroy() });

  scene.time.delayedCall(680, () => {
    if (!scene.sys.isActive()) return;
    shakePx(cam, 760, species === 'onnuri' || species === 'banseok' ? 14 : 10);
    cam.flash(440, r, g, b);
    sfx.cry(species);

    // 전설 실루엣 플래시 + 위압감 확대 펄스
    const s0 = sprite.scaleX;
    sprite.setTintFill(0xffffff);
    scene.time.delayedCall(120, () => { if (scene.sys.isActive()) sprite.clearTint(); });
    scene.tweens.add({ targets: sprite, scale: s0 * 1.15, duration: 220, yoyo: true, ease: 'Back.Out' });

    // 3중 방사형 아우라 충격파 + 수직 빛기둥
    if (scene.textures.exists('glow')) {
      const pillar = scene.add.image(x, y + 6, 'glow')
        .setOrigin(0.5, 0.88).setTint(cfg.core)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.7, 0.1).setAlpha(0.85).setDepth(sprite.depth - 1);
      scene.tweens.add({ targets: pillar, scaleY: 2.6, alpha: 0, duration: 750, ease: 'Cubic.Out', onComplete: () => pillar.destroy() });
    }
    for (let k = 0; k < 3; k++) {
      scene.time.delayedCall(k * 140, () => {
        if (!scene.sys.isActive()) return;
        const ring = scene.add.circle(x, y - 26, 8)
          .setStrokeStyle(k === 0 ? 2.6 : 1.6, k === 1 ? cfg.accent : ringCol, 0.95)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(sprite.depth + 2);
        scene.tweens.add({ targets: ring, scale: 7.2, alpha: 0, duration: 640, ease: 'Cubic.Out', onComplete: () => ring.destroy() });
      });
    }
  });
}
