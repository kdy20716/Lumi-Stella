// 별빛 테라스탈(14속성 픽셀 보석 왕관 + 프리즘 파셋) & 별빛 각성(황금·보라 성좌 날개 + 헤일로 + 오라) 배틀 외형 변신 연출
import Phaser from 'phaser';
import type { LumiType, OmniMode } from '@shared/types';

export interface OmniFormHandle {
  destroy(): void;
}

const TERA_PALETTE: Record<LumiType, { main: string; hi: string; dark: string; hex: number }> = {
  노말: { main: '#e2e8f0', hi: '#ffffff', dark: '#94a3b8', hex: 0xe2e8f0 },
  풀: { main: '#4ade80', hi: '#dcfce7', dark: '#15803d', hex: 0x4ade80 },
  물: { main: '#38bdf8', hi: '#e0f2fe', dark: '#0369a1', hex: 0x38bdf8 },
  불: { main: '#fb923c', hi: '#fef08a', dark: '#c2410c', hex: 0xfb923c },
  땅: { main: '#d97706', hi: '#fde68a', dark: '#78350f', hex: 0xd97706 },
  바람: { main: '#2dd4bf', hi: '#ccfbf1', dark: '#0f766e', hex: 0x2dd4bf },
  빛: { main: '#facc15', hi: '#fef9c3', dark: '#a16207', hex: 0xfacc15 },
  요정: { main: '#f472b6', hi: '#fce7f3', dark: '#be185d', hex: 0xf472b6 },
  격투: { main: '#ef4444', hi: '#fecaca', dark: '#991b1b', hex: 0xef4444 },
  암흑: { main: '#a855f7', hi: '#f3e8ff', dark: '#4c1d95', hex: 0xa855f7 },
  드래곤: { main: '#818cf8', hi: '#e0e7ff', dark: '#3730a3', hex: 0x818cf8 },
  얼음: { main: '#67e8f9', hi: '#ecfeff', dark: '#0e7490', hex: 0x67e8f9 },
  전기: { main: '#fde047', hi: '#ffffff', dark: '#ca8a04', hex: 0xfde047 },
  강철: { main: '#cbd5e1', hi: '#ffffff', dark: '#475569', hex: 0xcbd5e1 },
  에스퍼: { main: '#e879f9', hi: '#fdf4ff', dark: '#a21caf', hex: 0xe879f9 },
  독: { main: '#a855f7', hi: '#dcfce7', dark: '#581c87', hex: 0x9442c8 },
};

/** 32x28 픽셀 아트 테라스탈 보석 왕관 텍스처 생성 (속성별 고유 크레스트) */
function ensureTeraCrownTex(scene: Phaser.Scene, type: LumiType): string {
  const key = `omni_tera_${type}`;
  if (scene.textures.exists(key)) return key;
  const pal = TERA_PALETTE[type] ?? TERA_PALETTE['빛'];
  const c = scene.textures.createCanvas(key, 32, 28);
  if (!c) return key;
  const ctx = c.getContext();
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  const outline = '#1e162e';

  // 하단 보석 링 받침대 (크리스탈 티아라 베이스)
  px(6, 20, 20, 6, outline);
  px(7, 21, 18, 4, pal.dark);
  px(8, 21, 16, 2, pal.main);
  px(10, 21, 4, 1, pal.hi);
  px(18, 21, 4, 1, pal.hi);

  // 중앙 거대 다이아몬드 크리스탈 젬 (속성별 상단 실루엣 포인트)
  // 외곽 다이아
  px(13, 4, 6, 2, outline);
  px(10, 6, 12, 3, outline);
  px(8, 9, 16, 6, outline);
  px(10, 15, 12, 4, outline);
  px(12, 19, 8, 2, outline);
  // 내부 파셋 (크리스탈 면 분할)
  px(14, 5, 4, 2, pal.hi);
  px(11, 7, 10, 2, pal.hi);
  px(9, 9, 7, 6, pal.hi);
  px(16, 9, 7, 6, pal.main);
  px(11, 15, 5, 4, pal.main);
  px(16, 15, 5, 4, pal.dark);
  px(14, 10, 4, 4, '#ffffff'); // 중앙 프리즘 하이라이트

  // 좌우 보조 크리스탈 뿔/날개 (속성별 특징 강조)
  const wingH = (type === '드래곤' || type === '바람' || type === '요정') ? 8 : 5;
  px(3, 19 - wingH, 5, wingH + 2, outline);
  px(4, 20 - wingH, 3, wingH, pal.main);
  px(4, 20 - wingH, 2, 2, pal.hi);
  px(24, 19 - wingH, 5, wingH + 2, outline);
  px(25, 20 - wingH, 3, wingH, pal.main);
  px(26, 20 - wingH, 2, 2, pal.hi);

  // 상단 별빛 팁
  px(15, 1, 2, 3, pal.hi);
  px(14, 2, 4, 1, '#ffffff');
  // 반짝이 점
  px(5, 6, 1, 1, '#ffffff');
  px(26, 7, 1, 1, '#ffffff');

  c.refresh();
  return key;
}

/** 64x44 픽셀 아트 별빛 각성 코스믹 날개 텍스처 생성 */
function ensureAwakenWingsTex(scene: Phaser.Scene): string {
  const key = 'omni_awaken_wings';
  if (scene.textures.exists(key)) return key;
  const c = scene.textures.createCanvas(key, 64, 44);
  if (!c) return key;
  const ctx = c.getContext();
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  // 좌우 대칭 3단 별빛 성좌 날개
  const drawSide = (mirror: boolean) => {
    const p = (x: number, y: number, w: number, h: number, col: string) => {
      px(mirror ? 64 - x - w : x, y, w, h, col);
    };
    // 외곽선 (깊은 우주 보라)
    p(2, 4, 12, 5, '#2b124c');
    p(4, 8, 16, 7, '#2b124c');
    p(8, 14, 18, 9, '#2b124c');
    p(12, 22, 16, 8, '#2b124c');
    p(6, 24, 12, 6, '#2b124c');
    p(14, 29, 12, 6, '#2b124c');
    // 상단 날개 깃 (황금 → 라벤더 그라데이션)
    p(3, 5, 10, 3, '#fde047');
    p(5, 8, 13, 5, '#facc15');
    p(6, 9, 6, 2, '#fef9c3');
    // 중단 성좌 깃 (아메시스트 퍼플 + 시안 빛줄기)
    p(9, 14, 15, 7, '#a855f7');
    p(10, 15, 11, 3, '#d8b4fe');
    p(12, 18, 8, 2, '#38bdf8');
    // 하단 날개 깃
    p(7, 25, 10, 4, '#c084fc');
    p(13, 23, 13, 6, '#9333ea');
    p(15, 30, 10, 4, '#facc15');
    p(16, 30, 6, 2, '#fef9c3');
  };
  drawSide(false);
  drawSide(true);
  // 중앙 별빛 코어 아크
  px(28, 18, 8, 8, '#fef08a');
  px(30, 20, 4, 4, '#ffffff');
  c.refresh();
  return key;
}

/** 32x12 픽셀 아트 별빛 각성 황금 헤일로 텍스처 */
function ensureAwakenHaloTex(scene: Phaser.Scene): string {
  const key = 'omni_awaken_halo';
  if (scene.textures.exists(key)) return key;
  const c = scene.textures.createCanvas(key, 32, 12);
  if (!c) return key;
  const ctx = c.getContext();
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  // 타원 황금 링 + 중앙 별
  px(6, 3, 20, 6, '#581c87');
  px(8, 2, 16, 8, '#581c87');
  px(8, 3, 16, 2, '#facc15');
  px(8, 7, 16, 2, '#eab308');
  px(6, 5, 3, 2, '#fde047');
  px(23, 5, 3, 2, '#fde047');
  px(10, 5, 12, 2, '#00000000');
  ctx.clearRect(10, 5, 12, 2);
  // 중앙 십자 별빛
  px(15, 0, 2, 6, '#ffffff');
  px(13, 2, 6, 2, '#fef08a');
  c.refresh();
  return key;
}

/** 배틀 스프라이트에 별빛 테라스탈 또는 별빛 각성 외형 변신 부착 */
export function attachOmniForm(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Sprite,
  side: 'me' | 'foe',
  mode: OmniMode,
  type: LumiType,
  baseX: number,
  baseY: number,
  baseScale: number,
): OmniFormHandle {
  const objs: Phaser.GameObjects.GameObject[] = [];
  const tweens: Phaser.Tweens.Tween[] = [];
  const timers: Phaser.Time.TimerEvent[] = [];
  const pal = TERA_PALETTE[type] ?? TERA_PALETTE['빛'];
  const sprH = Math.max(28, Math.min(72, target.displayHeight || 42));

  if (mode === 'tera') {
    // 1) 속성별 픽셀 보석 왕관을 루미 머리 위에 장착
    const crownKey = ensureTeraCrownTex(scene, type);
    const crownY = baseY - sprH - 6;
    const crown = scene.add.image(baseX, crownY - 14, crownKey)
      .setDepth(5)
      .setScale(0.1)
      .setOrigin(0.5, 0.85);
    objs.push(crown);
    tweens.push(scene.tweens.add({
      targets: crown,
      y: crownY,
      scale: side === 'me' ? 1.15 : 1.05,
      duration: 360,
      ease: 'Back.Out',
      onComplete: () => {
        if (!crown.active) return;
        tweens.push(scene.tweens.add({
          targets: crown,
          y: crownY - 3,
          duration: 950,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }));
      },
    }));

    // 2) 발밑 크리스탈 프리즘 링
    const ring = scene.add.ellipse(baseX, baseY + 2, 46, 15, pal.hex, 0.28)
      .setStrokeStyle(2, 0xffffff, 0.85)
      .setDepth(1.6);
    objs.push(ring);
    tweens.push(scene.tweens.add({
      targets: ring,
      scaleX: 1.14,
      scaleY: 1.14,
      alpha: 0.45,
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    }));

    // 3) 루미 몸체에 맑은 크리스탈 광택 틴트 + 지속 파셋 반짝임
    target.setTint(Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xffffff),
      Phaser.Display.Color.ValueToColor(pal.hex),
      100,
      36,
    ).color);
    if (scene.textures.exists('sparkle')) {
      timers.push(scene.time.addEvent({
        delay: 420,
        loop: true,
        callback: () => {
          if (!target.active || !target.visible) return;
          const sp = scene.add.image(
            baseX + (Math.random() - 0.5) * 38,
            baseY - 6 - Math.random() * (sprH + 10),
            'sparkle',
          ).setTint(Math.random() < 0.45 ? 0xffffff : pal.hex)
            .setScale(0.32 + Math.random() * 0.25)
            .setDepth(5.2)
            .setBlendMode(Phaser.BlendModes.ADD);
          scene.tweens.add({
            targets: sp,
            y: sp.y - 8,
            alpha: 0,
            scale: 0.1,
            duration: 620,
            onComplete: () => sp.destroy(),
          });
        },
      }));
    }
  } else {
    // ── ⚡ 별빛 각성 (Mega-style Awakening Form) ──
    // 1) 등 뒤에 펼쳐지는 대형 픽셀 성좌 날개
    const wingsKey = ensureAwakenWingsTex(scene);
    const wingsY = baseY - sprH * 0.55;
    const wings = scene.add.image(baseX, wingsY, wingsKey)
      .setDepth(1.85)
      .setScale(0.15)
      .setOrigin(0.5, 0.5);
    objs.push(wings);
    const wScale = side === 'me' ? 1.55 : 1.38;
    tweens.push(scene.tweens.add({
      targets: wings,
      scaleX: wScale,
      scaleY: wScale,
      duration: 420,
      ease: 'Back.Out',
      onComplete: () => {
        if (!wings.active) return;
        tweens.push(scene.tweens.add({
          targets: wings,
          scaleX: wScale * 1.09,
          scaleY: wScale * 0.94,
          y: wingsY - 2.5,
          duration: 680,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }));
      },
    }));

    // 2) 머리 위 황금 별빛 헤일로
    const haloKey = ensureAwakenHaloTex(scene);
    const haloY = baseY - sprH - 9;
    const halo = scene.add.image(baseX, haloY, haloKey)
      .setDepth(5)
      .setScale(0.1)
      .setOrigin(0.5, 0.5);
    objs.push(halo);
    tweens.push(scene.tweens.add({
      targets: halo,
      scale: side === 'me' ? 1.25 : 1.15,
      duration: 380,
      ease: 'Back.Out',
      onComplete: () => {
        if (!halo.active) return;
        tweens.push(scene.tweens.add({
          targets: halo,
          y: haloY - 3,
          duration: 820,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }));
      },
    }));

    // 3) 발밑 황금-아메시스트 각성 마법진 링 + 루미 크기 1.14배 확장
    const ring = scene.add.ellipse(baseX, baseY + 2, 54, 17, 0xa855f7, 0.28)
      .setStrokeStyle(2, 0xfde047, 0.9)
      .setDepth(1.5);
    objs.push(ring);
    tweens.push(scene.tweens.add({
      targets: ring,
      scaleX: 1.18,
      scaleY: 1.18,
      alpha: 0.48,
      duration: 720,
      yoyo: true,
      repeat: -1,
    }));
    target.setTint(0xfff1c8);
    tweens.push(scene.tweens.add({
      targets: target,
      scaleX: baseScale * 1.14,
      scaleY: baseScale * 1.14,
      duration: 320,
      ease: 'Back.Out',
    }));

    if (scene.textures.exists('sparkle')) {
      timers.push(scene.time.addEvent({
        delay: 320,
        loop: true,
        callback: () => {
          if (!target.active || !target.visible) return;
          const sp = scene.add.image(
            baseX + (Math.random() - 0.5) * 44,
            baseY - 4 - Math.random() * (sprH + 6),
            'sparkle',
          ).setTint(Math.random() < 0.5 ? 0xfde047 : 0xc084fc)
            .setScale(0.36 + Math.random() * 0.28)
            .setDepth(5.2)
            .setBlendMode(Phaser.BlendModes.ADD);
          scene.tweens.add({
            targets: sp,
            y: sp.y - 14,
            alpha: 0,
            duration: 680,
            onComplete: () => sp.destroy(),
          });
        },
      }));
    }
  }

  return {
    destroy() {
      for (const t of timers) t.remove(false);
      for (const tw of tweens) tw.stop();
      for (const o of objs) o.destroy();
    },
  };
}
