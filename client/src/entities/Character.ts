import Phaser from 'phaser';
import { josa } from '@shared/josa';
import type { Dir } from '@shared/types';
import { DEPTH, type CharacterMeta } from '../config';

/** 스프라이트 + 그림자 + 방향/애니메이션 상태를 가진 캐릭터 공통 베이스 */
export class Character {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  dir: Dir = 'down';
  anim = 'idle';
  /** 일회성 애니메이션(도구 등) 재생 중이면 true */
  busy = false;
  emote?: Phaser.GameObjects.Sprite;
  label?: Phaser.GameObjects.Text;
  bubble?: Phaser.GameObjects.Text;
  bubbleSkin = 'default';
  private bubbleTimer?: Phaser.Time.TimerEvent;
  private onceCleanup?: () => void;

  constructor(protected scene: Phaser.Scene, readonly sheet: string, x: number, y: number, meta: CharacterMeta) {
    this.shadow = scene.add.image(x, y, 'shadow').setScale(0.55, 0.6).setDepth(DEPTH.cursor - 1).setAlpha(0.9);
    this.sprite = scene.add.sprite(x, y, sheet, 0).setOrigin(meta.originX, meta.originY);
    this.play('idle', 'down');
  }
  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }
  setPosition(x: number, y: number) { this.sprite.setPosition(x, y); }

  /** 씬 재시작 없이 즉시 캐릭터 외형 스프라이트 시트 교체 */
  setSheet(sheet: string, meta: CharacterMeta) {
    (this as { sheet: string }).sheet = sheet;
    this.sprite.setTexture(sheet, 0).setOrigin(meta.originX, meta.originY);
    this.play(this.anim || 'idle', this.dir, false);
  }

  /** 행동(도구 · 걷기 애니메이션) 속도 배율 — 허기 · 기력이 바닥나면 느려짐 */
  actionScale = 1;

  play(anim: string, dir: Dir = this.dir, ignoreIfPlaying = true) {
    if (this.onceCleanup && anim !== this.anim) {
      this.onceCleanup();
    }
    this.anim = anim; this.dir = dir;
    const key = `${this.sheet}:${anim}-${dir}`;
    if (this.scene.anims.exists(key)) { this.sprite.play(key, ignoreIfPlaying); this.sprite.anims.timeScale = this.actionScale; }
  }
  /** 일회성 애니메이션 → 완료 시 콜백, 지정 프레임에서 impact 콜백 (대화창 등으로 중간에 끊겨도 busy가 영구 고정되지 않도록 보장) */
  playOnce(anim: string, dir: Dir, onImpact?: () => void, impactFrame = 3, onDone?: () => void) {
    this.onceCleanup?.();
    this.busy = true;
    this.anim = anim; this.dir = dir;
    const key = `${this.sheet}:${anim}-${dir}`;
    if (!this.scene.anims.exists(key)) {
      this.busy = false;
      onImpact?.();
      onDone?.();
      return;
    }
    let fired = false;
    let finished = false;
    const upd = (a: Phaser.Animations.Animation, f: Phaser.Animations.AnimationFrame) => {
      if (!fired && a.frames.indexOf(f) >= impactFrame) { fired = true; onImpact?.(); }
    };
    const cleanup = () => {
      if (finished) return;
      finished = true;
      this.onceCleanup = undefined;
      this.sprite.off(Phaser.Animations.Events.ANIMATION_UPDATE, upd);
      this.sprite.off(Phaser.Animations.Events.ANIMATION_COMPLETE, onComplete);
      safetyTimer.remove(false);
      if (!fired) { fired = true; onImpact?.(); }
      this.busy = false;
      onDone?.();
    };
    const onComplete = () => {
      this.scene.time.delayedCall(60, () => {
        if (finished) return;
        cleanup();
        this.play('idle', this.dir);
      });
    };
    const safetyTimer = this.scene.time.delayedCall(550 / this.actionScale, () => {
      if (!finished) {
        cleanup();
        this.play('idle', this.dir);
      }
    });
    this.onceCleanup = cleanup;
    this.sprite.on(Phaser.Animations.Events.ANIMATION_UPDATE, upd);
    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, onComplete);
    this.sprite.play(key, false);
    this.sprite.anims.timeScale = this.actionScale;
  }

  showEmote(index: number, duration = 1600) {
    this.emote?.destroy();
    const e = this.scene.add.sprite(this.x, this.y - 26, 'emotes', index).setOrigin(0.5, 1).setDepth(DEPTH.overlay - 1).setScale(0);
    e.setData('groundY', this.sprite.y);
    this.emote = e;
    this.scene.tweens.add({ targets: e, scale: 1, duration: 160, ease: 'Back.Out' });
    if (duration > 0) this.scene.time.delayedCall(duration, () => { if (this.emote === e) this.hideEmote(); });
  }
  hideEmote() {
    const e = this.emote; this.emote = undefined;
    if (e) this.scene.tweens.add({ targets: e, scale: 0, duration: 120, onComplete: () => e.destroy() });
  }

  /** 채팅 말풍선 */
  say(text: string, zoom: number) {
    this.bubble?.destroy(); this.bubbleTimer?.remove();
    const s = josa(text), t = s.length > 40 ? s.slice(0, 39) + '…' : s;
    this.bubble = this.scene.add.text(this.x, this.y - 40, t, {
      fontFamily: 'Galmuri11, Galmuri9, sans-serif', fontSize: '8px', color: '#3b2414', backgroundColor: '#fff8ec',
      padding: { x: 4, y: 3 }, resolution: zoom, wordWrap: { width: 110, useAdvancedWrap: true }, align: 'center',
    }).setOrigin(0.5, 1).setDepth(DEPTH.overlay + 5);
    const b = this.bubble;
    b.setScale(0.6); this.scene.tweens.add({ targets: b, scale: 1, duration: 140, ease: 'Back.Out' });
    this.bubbleTimer = this.scene.time.delayedCall(5000, () => { this.scene.tweens.add({ targets: b, alpha: 0, duration: 300, onComplete: () => { b.destroy(); if (this.bubble === b) this.bubble = undefined; } }); });
  }

  update() {
    this.sprite.setDepth(this.sprite.y);
    this.shadow.setPosition(this.sprite.x, this.sprite.y - 1);
    if (this.emote) {
      this.emote.setPosition(this.sprite.x, this.sprite.y - 26 + Math.sin(this.scene.time.now / 250) * 1);
      this.emote.setData('groundY', this.sprite.y);
    }
    if (this.label) this.label.setPosition(this.sprite.x, this.sprite.y - 30).setDepth(DEPTH.overlay - 2);
    if (this.bubble) this.bubble.setPosition(this.sprite.x, this.sprite.y - (this.label ? 40 : 34));
  }
  destroy() { this.sprite.destroy(); this.shadow.destroy(); this.emote?.destroy(); this.label?.destroy(); this.bubble?.destroy(); this.bubbleTimer?.remove(); }
}

export const facingFromVector = (vx: number, vy: number, current: Dir): Dir => {
  if (!vx && !vy) return current;
  if (Math.abs(vx) > Math.abs(vy) + 0.01) return vx < 0 ? 'left' : 'right';
  if (Math.abs(vy) > Math.abs(vx) + 0.01) return vy < 0 ? 'up' : 'down';
  // 대각선: 현재 방향 유지 가능하면 유지
  if ((current === 'left' && vx < 0) || (current === 'right' && vx > 0) || (current === 'up' && vy < 0) || (current === 'down' && vy > 0)) return current;
  return vx < 0 ? 'left' : 'right';
};
