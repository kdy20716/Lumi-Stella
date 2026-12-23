import Phaser from 'phaser';
import { STARTER_LUMI_SET } from '@shared/bmShop';
import { SPECIES } from '@shared/data';
import type { Dir } from '@shared/types';
import { DEPTH } from '../config';
import { sfx } from '../audio/Sfx';
import { attachLegendAura, getMotionProfile, isLegendSpecies, type LegendAuraHandle } from '../battle/LumiMotion';

/** 플레이어 뒤를 졸졸 따라다니는 파트너 루미 (발자취 큐를 따라감) */
/** 플레이어(약 26px) 대비 루미 그림(약 29px)을 절반 키로 */
export const PARTNER_SCALE = 0.48;
/** 준전설 · 초전설(환상 포함)은 존재감 있게 더 크게 따라다님 */
export function partnerSizeMul(species: string): number {
  const rank = SPECIES[species]?.legend;
  return rank === 'semi' ? 1.5 : rank ? 2.5 : 1;
}
export function partnerScaleFor(species: string): number {
  return baseScaleFor(species) * partnerSizeMul(species);
}
function baseScaleFor(species: string): number {
  if (species === 'saerok3' || species === 'chalang3' || species === 'morak3') return 0.72;
  if (species === 'mirim' || species === 'nyxion') return 0.62;
  if (species === 'saerok2' || species === 'chalang2' || species === 'morak2') return 0.58;
  return PARTNER_SCALE;
}

export class Partner {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  private trail: { x: number; y: number }[] = [];
  private dir: Dir = 'down';
  private hopT = 0;
  species: string;
  coordId = '';
  shiny = false;
  coordSprite?: Phaser.GameObjects.Image;
  emote?: Phaser.GameObjects.Sprite;
  private legendAura?: LegendAuraHandle;
  private flyPhase = 0;
  private shinySparkT = 0;

  constructor(private scene: Phaser.Scene, species: string, x: number, y: number, coordId = '', shiny = false) {
    this.species = species;
    this.coordId = coordId;
    this.shiny = shiny;
    this.shadow = scene.add.image(x, y, 'shadow').setScale(0.3, 0.32).setDepth(DEPTH.cursor - 1).setAlpha(0.85);
    const key = this.sheetKey();
    // 필드에서는 플레이어 키의 절반 정도 (배틀 · 휴대폰 그림은 원래 크기)
    this.sprite = scene.add.sprite(x, y, key, 0).setOrigin(0.5, 30 / 32).setScale(partnerScaleFor(species));
    if (shiny) this.sprite.setTint(0xffe896);
    this.sprite.play(`${key}:down`);
    this.refreshLegendAura();
    this.teleport(x, y);
  }
  /** 크기 배율 (1 · 1.5 · 2.5) — 그림자 · 후광 · 말풍선 · 따라오는 간격도 같이 커짐 */
  get size() { return partnerSizeMul(this.species); }
  /** 발자취에서 몇 칸 뒤를 따라갈지: 몸집이 클수록 멀리 (플레이어를 가리지 않게) */
  private get gap() { return Math.round(6 * this.size); }
  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  /** 기본 스타팅 루미 3종(새록·찰랑·모락)은 치장이 직접 그려진 전용 스프라이트 시트를 사용 */
  private sheetKey(): string {
    if (this.coordId && STARTER_LUMI_SET.has(this.species)) {
      const k = `lumi_${this.species}_${this.coordId}`;
      if (this.scene.textures.exists(k)) return k;
    }
    return `lumi_${this.species}`;
  }

  setCoord(coordId = '') {
    if (coordId === this.coordId) return;
    this.coordId = coordId;
    const key = this.sheetKey();
    this.sprite.setTexture(key, 0);
    this.sprite.setScale(partnerScaleFor(this.species));
    this.play();
  }

  setShiny(shiny: boolean) {
    if (this.shiny === shiny) return;
    this.shiny = shiny;
    if (shiny) this.sprite.setTint(0xffe896);
    else this.sprite.clearTint();
  }

  setSpecies(species: string) {
    if (species === this.species) return;
    this.species = species;
    const key = this.sheetKey();
    this.sprite.setTexture(key, 0);
    this.sprite.setScale(partnerScaleFor(this.species));
    this.play();
    this.refreshLegendAura();
    this.poof();
  }
  private refreshLegendAura() {
    this.legendAura?.destroy();
    this.legendAura = isLegendSpecies(this.species)
      ? attachLegendAura(this.scene, this.sprite, this.species, { x: this.x, y: this.y, scale: 0.42 * this.size, baseDepth: this.sprite.depth, compact: true })
      : undefined;
  }
  teleport(x: number, y: number) {
    if (this.size > 1) y -= 14;   // 큰 루미는 플레이어 뒤쪽(위)에 나타나야 플레이어가 안 가려짐
    this.trail = Array.from({ length: this.gap + 6 }, () => ({ x, y }));
    this.sprite.setPosition(x, y);
  }

  private play() {
    const v = this.dir === 'right' ? 'left' : this.dir;
    const key = this.sheetKey();
    this.sprite.setFlipX(this.dir === 'right');
    if (this.scene.anims.exists(`${key}:${v}`)) {
      this.sprite.play(`${key}:${v}`, true);
    }
  }

  /** 기쁨 점프 + 감정 말풍선 + 고유 울음소리 (도움을 줄 때) */
  cheer(emote = 4) {
    sfx.cry(this.species);
    const st = { t: 0 };
    const y0 = this.sprite.y;
    this.scene.tweens.add({ targets: st, t: 1, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.Out',
      onUpdate: () => {
        const lift = st.t * 4;
        this.sprite.setData('groundY', y0);
        this.sprite.setData('lift', lift);
        this.sprite.y = y0 - lift;
      },
      onComplete: () => { this.sprite.setData('groundY', undefined); this.sprite.setData('lift', 0); this.sprite.y = y0; } });
    this.emote?.destroy();
    const e = this.scene.add.sprite(this.x, this.y - 12 * this.size, 'emotes', emote).setOrigin(0.5, 1).setDepth(DEPTH.overlay - 1).setScale(0);
    e.setData('groundY', this.sprite.y);
    this.emote = e;
    this.scene.tweens.add({ targets: e, scale: 1, duration: 160, ease: 'Back.Out' });
    this.scene.time.delayedCall(1400, () => { if (this.emote === e) { this.scene.tweens.add({ targets: e, scale: 0, duration: 120, onComplete: () => e.destroy() }); this.emote = undefined; } });
  }
  poof() {
    for (let i = 0; i < 6; i++) {
      const s = this.scene.add.image(this.x, this.y - 5, 'sparkle').setDepth(DEPTH.overlay - 2);
      const a = (i / 6) * Math.PI * 2;
      this.scene.tweens.add({ targets: s, x: s.x + Math.cos(a) * 12, y: s.y + Math.sin(a) * 10, alpha: 0, scale: 0.4, duration: 450, onComplete: () => s.destroy() });
    }
  }

  update(dt: number, leader: { x: number; y: number }, moving: boolean) {
    const last = this.trail[this.trail.length - 1];
    if (Math.hypot(leader.x - last.x, leader.y - last.y) > 2) { this.trail.push({ x: leader.x, y: leader.y }); while (this.trail.length > this.gap + 6) this.trail.shift(); }
    // 플레이어와 약 12px (큰 루미는 더 멀리) 떨어진 발자취 지점으로 이동
    const target = this.trail[Math.max(0, this.trail.length - 1 - this.gap)];
    const dx = target.x - this.x, dy = target.y - this.y, d = Math.hypot(dx, dy);
    const far = Math.hypot(leader.x - this.x, leader.y - this.y);
    if (far > 120) this.teleport(leader.x, leader.y + 2);
    else if (d > 1) {
      const step = Math.min(d, (Math.max(60, d * 6) * dt) / 1000);
      this.sprite.setPosition(this.x + (dx / d) * step, this.y + (dy / d) * step);
      const nd: Dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
      if (nd !== this.dir) { this.dir = nd; }
      this.play();
      this.sprite.anims.timeScale = moving ? 1.6 : 1;
    } else {
      this.hopT += dt;
      this.sprite.anims.timeScale = 0.6;
      // 멈춰 있으면 플레이어 쪽을 바라봄
      const fx = leader.x - this.x, fy = leader.y - this.y;
      const nd: Dir = Math.abs(fx) > Math.abs(fy) ? (fx < 0 ? 'left' : 'right') : fy < 0 ? 'up' : 'down';
      if (nd !== this.dir && Math.hypot(fx, fy) > 4) { this.dir = nd; this.play(); }
    }
    this.flyPhase += dt / 1000;
    const prof = getMotionProfile(this.species);
    const cheerLift = (this.sprite.getData('lift') as number | undefined) ?? 0;
    const hoverLift = prof.idle === 'fly'
      ? 3.8 + Math.sin(this.flyPhase * 5.2) * 1.8
      : prof.idle === 'float'
        ? 2.2 + Math.sin(this.flyPhase * 3.0) * 1.2
        : 0;
    this.sprite.setData('hoverLift', hoverLift);
    const totalLift = cheerLift + hoverLift;
    this.sprite.setDepth(this.sprite.y - 0.5);
    if (this.coordSprite) {
      const gy = this.sprite.getData('groundY') as number | undefined;
      this.coordSprite.setPosition(this.x, this.sprite.y - hoverLift).setFlipX(this.dir === 'right').setDepth(this.sprite.depth + 0.1);
      this.coordSprite.setData('groundY', gy);
      this.coordSprite.setData('lift', totalLift);
    }
    const shScale = Math.max(0.2, 0.3 - totalLift * 0.012) * this.size;
    this.shadow.setPosition(this.x, this.y - 1).setScale(shScale, shScale * 1.05);
    if (hoverLift > 0 && !this.sprite.getData('groundY')) {
      this.sprite.setOrigin(0.5, (30 + hoverLift * 2) / 32);
    } else if (hoverLift === 0) {
      this.sprite.setOrigin(0.5, 30 / 32);
    }
    this.legendAura?.setPosition(this.x, this.y);
    // 이로치 파트너: 몸 주변에서 작고 은은하게 샤방샤방 반짝임
    if (this.shiny && this.scene.textures.exists('sparkle')) {
      this.shinySparkT += dt;
      if (this.shinySparkT >= 920) {
        this.shinySparkT = 0;
        const ox = (Math.random() - 0.5) * 12 * this.size;
        const oy = -3 - Math.random() * 7 * this.size - hoverLift;
        const cols = [0xfff2a8, 0xffffff, 0xc2f5ff];
        const sp = this.scene.add.image(this.x + ox, this.y + oy, 'sparkle')
          .setTint(cols[Math.floor(Math.random() * cols.length)])
          .setScale(0.2 + Math.random() * 0.12)
          .setAlpha(0.85)
          .setDepth(this.sprite.depth + 0.5)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.scene.tweens.add({
          targets: sp,
          y: sp.y - 3,
          alpha: 0,
          scale: sp.scaleX * 1.12,
          duration: 520,
          ease: 'Sine.easeOut',
          onComplete: () => sp.destroy(),
        });
      }
    }
    if (this.emote) {
      this.emote.setPosition(this.x, this.y - 12 * this.size - hoverLift);
      this.emote.setData('groundY', this.sprite.y);
    }
  }
  destroy() { this.legendAura?.destroy(); this.sprite.destroy(); this.coordSprite?.destroy(); this.shadow.destroy(); this.emote?.destroy(); }
}
