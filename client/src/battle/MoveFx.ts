// 배틀 기술 연출 — 기술마다 실제로 쓰는 것처럼 (moves.json 의 fx 로 고름)
//  모든 좌표는 배틀 월드(240×135) 기준. 연출 하나는 0.5~1.4초, 끝나면 Promise 가 풀림
//  빛 · 불꽃 · 연기 · 파편은 Vfx(부드러운 파티클, 가산 합성)로 겹쳐 그림
import Phaser from 'phaser';
import { MOVES, TYPE_COLORS } from '@shared/data';
import { sfx } from '../audio/Sfx';
import { Vfx, type BurstOpt } from './Vfx';

type Pt = { x: number; y: number };
type Spr = Phaser.GameObjects.Sprite;
type Movable = Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject & { alpha: number };

const col = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;
const rnd = Phaser.Math.Between, rf = Phaser.Math.FloatBetween;
const deg = (a: Pt, b: Pt) => Phaser.Math.RadToDeg(Phaser.Math.Angle.Between(a.x, a.y, b.x, b.y));

/** 확대된 카메라에서도 화면에서 px 만큼만 흔들리게 */
export function shakePx(cam: Phaser.Cameras.Scene2D.Camera, ms: number, px: number) {
  cam.shake(ms, px / Math.max(1, cam.width * cam.zoom * cam.zoom));
}

export class MoveFx {
  private v: Vfx;
  constructor(private s: Phaser.Scene) { this.v = new Vfx(s); }

  // ── 기본 도구 ──
  /** 화면 흔들림 — 화면 픽셀 기준 (Phaser 는 줌을 두 번 곱하므로 보정) */
  private shake(ms: number, px: number) { shakePx(this.s.cameras.main, ms, px); }
  private wait(ms: number) { return new Promise<void>((r) => this.s.time.delayedCall(ms, r)); }
  private tw(cfg: Phaser.Types.Tweens.TweenBuilderConfig) {
    return new Promise<void>((r) => { this.s.tweens.add({ ...cfg, onComplete: (...a) => { (cfg.onComplete as ((...x: unknown[]) => void) | undefined)?.(...a); r(); } }); });
  }
  private center(o: Spr): Pt { const b = o.getBounds(); return { x: b.centerX, y: b.centerY + b.height * 0.08 }; }
  private feet(o: Spr): Pt { const b = o.getBounds(); return { x: b.centerX, y: b.bottom - 2 }; }
  private fade(o: Phaser.GameObjects.GameObject & { alpha: number }, ms: number, extra: Record<string, unknown> = {}) {
    this.s.tweens.add({ targets: o, alpha: 0, duration: ms, ...extra, onComplete: () => o.destroy() });
  }
  private img(x: number, y: number, tex: string, tint: number, scale: number, add = true) {
    const i = this.s.add.image(x, y, tex).setTint(tint).setScale(scale).setDepth(30);
    if (add) i.setBlendMode(Phaser.BlendModes.ADD);
    return i;
  }
  /** 충격 · 터짐: 빛 + 플레어 + 충격파 + 불티 + 파편 */
  private impact(p: Pt, c: number, size = 1) {
    this.v.hit(p, c, size);
    for (let i = 0; i < 3 + Math.round(size * 2); i++) {
      const a = rf(0, Math.PI * 2), d = rf(10, 22) * size;
      const dot = this.s.add.circle(p.x, p.y, rf(0.8, 1.6), c, 1).setDepth(30);
      this.fade(dot, 380, { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * 0.7 });
    }
  }
  /** 대상 흔들림 + 맞는 순간 하얗게 번쩍 */
  private shudder(t: Spr, amp = 3, times = 3) {
    const x0 = t.x;
    t.setTintFill(0xffffff);
    this.s.time.delayedCall(70, () => t.clearTint());
    return this.tw({ targets: t, x: x0 + amp, duration: 45, yoyo: true, repeat: times, onComplete: () => { t.x = x0; } });
  }
  /** 몸 던지기 (앞으로 돌진했다 복귀) */
  private lunge(a: Spr, to: Pt, k = 0.35, ms = 120) {
    const x0 = a.x, y0 = a.y;
    return this.tw({ targets: a, x: x0 + (to.x - x0) * k, y: y0 + (to.y - y0) * k * 0.6, duration: ms, yoyo: true, ease: 'Quad.Out', onComplete: () => { a.x = x0; a.y = y0; } });
  }
  /** 능력 오름(▲) · 내림(▼): 빛 기둥 + 화살표 + 알갱이 */
  private arrows(o: Spr, up: boolean, c: number) {
    const p = this.center(o), f = this.feet(o);
    const pillar = this.s.add.image(p.x, f.y, 'vfx_glow').setTint(c).setBlendMode(Phaser.BlendModes.ADD).setOrigin(0.5, 0.85).setScale(0.35, 0.05).setAlpha(0.8).setDepth(29);
    this.s.tweens.add({ targets: pillar, scaleY: 0.9, alpha: 0, duration: 700, ease: 'Cubic.Out', onComplete: () => pillar.destroy() });
    this.v.burst(p.x, up ? f.y - 2 : p.y - 18, { tex: 'vfx_dot', count: 18, speed: [14, 34], angle: up ? [262, 278] : [82, 98], life: [450, 750], scale: [0.16, 0], color: [0xffffff, c], spread: 12, spreadY: 3 });
    for (let i = 0; i < 5; i++) {
      const x = p.x + rnd(-14, 14), y = p.y + (up ? 10 : -14);
      const tri = up ? this.s.add.triangle(x, y, 0, 6, 4, 0, 8, 6, c, 0.95) : this.s.add.triangle(x, y, 0, 0, 8, 0, 4, 6, c, 0.95);
      tri.setAlpha(0).setDepth(31);
      this.s.tweens.add({ targets: tri, alpha: 1, y: y + (up ? -16 : 16), duration: 420, delay: i * 70, ease: 'Sine.InOut', onComplete: () => this.fade(tri, 160) });
    }
  }
  /** 화면 전체 색 덮기 */
  private tint(c: number, a = 0.3, ms = 420) {
    const cam = this.s.cameras.main;
    const r = this.s.add.rectangle(cam.midPoint.x, cam.midPoint.y, 400, 260, c, a).setDepth(50);
    this.fade(r, ms);
  }
  /** 한 점에서 다른 점으로 날아가는 탄 (꼬리 파티클 선택) */
  private projectile(o: Movable, from: Pt, to: Pt, ms: number, arc = 0, spin = 0, delay = 0, trail?: BurstOpt & { freq?: number }) {
    return new Promise<void>((r) => {
      o.setPosition(from.x, from.y);
      let stop: (() => void) | null = null;
      this.s.tweens.addCounter({
        from: 0, to: 1, duration: ms, delay,
        onStart: () => { if (trail) stop = this.v.trail(o, trail); },
        onUpdate: (tw: Phaser.Tweens.Tween) => {
          const k = tw.getValue() ?? 0;
          o.setPosition(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * arc);
          if (spin) o.setRotation(k * spin);
        },
        onComplete: () => { (stop as (() => void) | null)?.(); o.destroy(); r(); },
      });
    });
  }
  /** 빛나는 탄 (가운데 흰 심 + 색 빛) */
  private orb(c: number, size = 1) {
    return this.s.add.container(0, 0, [
      this.s.add.image(0, 0, 'vfx_glow').setTint(c).setBlendMode(Phaser.BlendModes.ADD).setScale(0.32 * size),
      this.s.add.image(0, 0, 'vfx_glow').setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.12 * size),
    ]).setDepth(31);
  }

  /** 기술 연출 재생 */
  async play(moveId: string, attacker: Spr, target: Spr) {
    const m = MOVES[moveId];
    const kind = m?.fx ?? 'tackle';
    const c = col(TYPE_COLORS[m?.type ?? '노말'] ?? '#ffffff');
    const A = this.center(attacker), T = this.center(target);
    // 강한 공격기(위력 90+)는 기를 모으는 예비 동작
    if (m?.category === 'atk' && m.power >= 90 && !['meteor', 'genesis', 'inferno', 'skylance', 'tectonic', 'worldtree', 'mooncharm'].includes(kind)) await this.v.charge(A, c, 360);
    const fn = (this as unknown as Record<string, (a: Spr, t: Spr, A: Pt, T: Pt, c: number) => Promise<void>>)[`fx_${kind}`];
    await (fn ? fn.call(this, attacker, target, A, T, c) : this.fx_tackle(attacker, target, A, T));
    // 능력 변화 기술은 화살표로 보여 줌
    if (m?.category.startsWith('buff')) this.arrows(attacker, true, 0xff7a3a);
    else if (m?.category.startsWith('debuff')) this.arrows(target, false, 0x3a8ad8);
  }

  // ── 노말 ──
  async fx_tackle(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('dash');
    const f = this.feet(a);
    this.v.smoke(f.x, f.y, 0xc8b8a0, 4, 0.8);
    const stop = this.v.trail(a, { tex: 'vfx_dot', color: [0xffffff], scale: [0.2, 0], life: 180, spread: 6, freq: 12 });
    await this.lunge(a, T, 0.55, 130);
    stop();
    this.impact(T, 0xffffff, 1.2);
    this.v.burst(T.x, T.y, { tex: 'vfx_streak', count: 6, speed: [60, 120], angle: [deg(A, T) - 30, deg(A, T) + 30], life: 220, scale: [0.18, 0.05], rotate: [deg(A, T) - 30, deg(A, T) + 30], color: [0xffffff] });
    this.shake(140, 5);
    await this.shudder(t);
  }
  async fx_slash(a: Spr, t: Spr, _A: Pt, T: Pt) {
    void this.lunge(a, T, 0.25, 100);
    await this.wait(90);
    for (let i = 0; i < 3; i++) {
      sfx.play('axe');
      const ox = (i - 1) * 6;
      const sl = this.s.add.image(T.x + ox, T.y, 'vfx_streak').setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAngle(55).setScale(0.05, 0.7).setDepth(32);
      this.s.tweens.add({ targets: sl, scaleX: 0.5, duration: 90, ease: 'Cubic.Out', onComplete: () => this.fade(sl, 200, { scaleY: 0.1 }) });
      const red = this.s.add.image(T.x + ox + 1, T.y + 1, 'vfx_streak').setTint(0xff5a5a).setBlendMode(Phaser.BlendModes.ADD).setAngle(55).setScale(0.45, 0.35).setAlpha(0.7).setDepth(31);
      this.fade(red, 260);
      this.v.burst(T.x + ox, T.y, { count: 6, speed: [30, 70], angle: [10, 90], life: 240, scale: [0.12, 0], color: [0xffffff, 0xff8a8a] });
      await this.wait(70);
    }
    this.v.glow(T.x, T.y, 0xffffff, 0.8, 200);
    await this.shudder(t);
  }
  async fx_roar(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('roar');
    void this.tw({ targets: a, scaleX: a.scaleX * 1.12, scaleY: a.scaleY * 1.12, duration: 140, yoyo: true });
    for (let i = 0; i < 5; i++) {
      const ring = this.img(A.x, A.y, 'vfx_ring', 0xfff4c0, 0.12).setScale(0.12, 0.16);
      this.s.tweens.add({ targets: ring, x: T.x, y: T.y, scaleX: 0.6, scaleY: 0.75, alpha: 0, duration: 540, delay: i * 80, onComplete: () => ring.destroy() });
    }
    this.v.burst(A.x, A.y, { tex: 'vfx_streak', count: 8, speed: [50, 90], angle: [deg(A, T) - 35, deg(A, T) + 35], life: 300, scale: [0.2, 0.05], rotate: [deg(A, T) - 35, deg(A, T) + 35], color: [0xfff4c0] });
    await this.wait(420);
    await this.shudder(t, 2, 4);
  }
  async fx_dash(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('dash');
    for (let i = 0; i < 4; i++) {
      const ghost = this.s.add.sprite(a.x, a.y, a.texture.key, a.frame.name).setOrigin(a.originX, a.originY).setScale(a.scaleX, a.scaleY).setAlpha(0.45).setTintFill(i % 2 ? 0xbfe6ff : 0xffffff).setBlendMode(Phaser.BlendModes.ADD);
      ghost.setFlipX(a.flipX);
      this.s.tweens.add({ targets: ghost, x: a.x + (T.x - A.x) * (0.2 + i * 0.15), y: a.y + (T.y - A.y) * (0.2 + i * 0.15) * 0.6, alpha: 0, duration: 260, delay: i * 30, onComplete: () => ghost.destroy() });
    }
    this.v.burst((A.x + T.x) / 2, (A.y + T.y) / 2, { tex: 'vfx_streak', count: 10, speed: [120, 200], angle: [deg(A, T) - 4, deg(A, T) + 4], life: 200, scale: [0.25, 0.05], rotate: [deg(A, T) - 4, deg(A, T) + 4], color: [0xffffff], spread: 20, spreadY: 14 });
    await this.lunge(a, T, 0.7, 90);
    this.impact(T, 0xfff4c0, 1);
    await this.shudder(t, 3, 2);
  }
  async fx_roll(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('hop');
    const x0 = a.x, y0 = a.y, ang = a.angle;
    const f = this.feet(a);
    this.v.smoke(f.x, f.y, 0xc8b090, 5, 0.9);
    const stop = this.v.trail(a, { tex: 'vfx_smoke', color: [0xc8b090], add: false, scale: [0.12, 0.25], alpha: [0.5, 0], life: 360, gravity: -10, freq: 30 });
    await this.tw({ targets: a, x: x0 + (T.x - x0) * 0.6, y: y0 + (T.y - y0) * 0.35, angle: ang + 360, duration: 260, ease: 'Quad.In' });
    this.impact(T, 0xc8b090, 1.3);
    this.v.burst(T.x, T.y + 8, { tex: 'vfx_shard', count: 8, speed: [40, 90], angle: [200, 340], life: [300, 520], scale: [0.4, 0.2], color: [0xa8865a], add: false, gravity: 260, rotate: true });
    this.shake(160, 6);
    void this.shudder(t);
    await this.tw({ targets: a, x: x0, y: y0, angle: ang + 720, duration: 260, ease: 'Quad.Out', onComplete: () => { a.angle = ang; } });
    stop();
  }
  async fx_peck(a: Spr, t: Spr, _A: Pt, T: Pt) {
    for (let i = 0; i < 3; i++) {
      sfx.play('tap');
      await this.lunge(a, T, 0.4, 60);
      const p = { x: T.x + rnd(-8, 8), y: T.y + rnd(-8, 6) };
      this.impact(p, 0xffe58a, 0.6);
      this.v.flare(p.x, p.y, 0xffe58a, 0.7, 180);
    }
    await this.shudder(t, 2, 2);
  }
  async fx_puff(a: Spr) {
    sfx.play('sparkle');
    const p = this.center(a);
    this.v.glow(p.x, p.y, 0xffd0e8, 1.6, 520, 0.6);
    this.v.ring(p.x, p.y, 0xffe0f0, 1.4, 520);
    await this.tw({ targets: a, scaleX: a.scaleX * 1.22, scaleY: a.scaleY * 1.22, duration: 220, yoyo: true, hold: 120, ease: 'Back.Out' });
  }
  async fx_genesis(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('laser_hit');
    await this.v.charge(A, 0xffe58a, 420);
    this.s.cameras.main.flash(260, 255, 250, 220);
    this.v.rays(A.x, A.y, 0xfff4c0, 12, 1.4, 700, 40);
    for (let i = 0; i < 4; i++) this.s.time.delayedCall(i * 110, () => this.v.ring(A.x, A.y, 0xffe58a, 2.4, 700, 1));
    await this.wait(220);
    const len = Phaser.Math.Distance.Between(A.x, A.y, T.x, T.y) / 64;
    const beam = this.s.add.image(A.x, A.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xfff8e0).setBlendMode(Phaser.BlendModes.ADD).setRotation(Phaser.Math.Angle.Between(A.x, A.y, T.x, T.y)).setScale(len * 1.1, 0.3).setDepth(32);
    const core = this.s.add.image(A.x, A.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setRotation(beam.rotation).setScale(len * 1.1, 0.12).setDepth(33);
    await this.tw({ targets: [beam, core], scaleY: '*=4', duration: 160, yoyo: true, hold: 260 });
    beam.destroy(); core.destroy();
    this.impact(T, 0xffe58a, 2.4);
    this.v.rays(T.x, T.y, 0xffe58a, 10, 1.2, 600);
    this.shake(380, 13);
    await this.shudder(t, 4, 5);
  }

  // ── 풀 ──
  async fx_leaves(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('forage');
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 8; i++) {
      const leaf = this.s.add.image(A.x, A.y, 'vfx_leaf').setTint(i % 2 ? 0x5fc84a : 0x9ae06a).setScale(0.5).setDepth(31);
      shots.push(this.projectile(leaf, { x: A.x, y: A.y + rnd(-6, 6) }, { x: T.x + rnd(-8, 8), y: T.y + rnd(-8, 8) }, 380, rnd(8, 22), Math.PI * 6, i * 45, { tex: 'vfx_dot', color: [0xc8ffa0], scale: [0.1, 0], life: 200, freq: 30 }));
    }
    await Promise.all(shots);
    this.impact(T, 0x5fc84a, 0.9);
    this.v.burst(T.x, T.y, { tex: 'vfx_leaf', count: 10, speed: [30, 70], life: [400, 700], scale: [0.45, 0.2], color: [0x7ad05a], add: false, gravity: 40, rotate: true });
    await this.shudder(t);
  }
  async fx_whip(_a: Spr, t: Spr, A: Pt, T: Pt) {
    for (let i = 0; i < 2; i++) {
      sfx.play('cast');
      const g = this.s.add.graphics().setDepth(30);
      const mid = new Phaser.Math.Vector2((A.x + T.x) / 2, Math.min(A.y, T.y) - 26 + i * 14);
      const end = new Phaser.Math.Vector2(T.x + (i ? 6 : -6), T.y);
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(A.x, A.y), mid, end);
      g.lineStyle(3.2, 0x2f7a22, 1); curve.draw(g, 28);
      g.lineStyle(1.2, 0x9ae06a, 1); curve.draw(g, 28);
      for (const k of [0.3, 0.5, 0.7]) { const p = curve.getPoint(k); g.fillStyle(0x5fc84a, 1); g.fillEllipse(p.x, p.y - 2, 4, 2); }
      this.fade(g, 280);
      this.impact(end, 0x5fc84a, 0.8);
      this.v.burst(end.x, end.y, { tex: 'vfx_leaf', count: 5, speed: [30, 60], life: 420, scale: [0.35, 0.15], color: [0x8ae05a], add: false, gravity: 60, rotate: true });
      void this.shudder(t, 3, 1);
      await this.wait(200);
    }
  }
  async fx_sunheal(a: Spr) {
    sfx.play('potion');
    const p = this.center(a);
    for (let i = 0; i < 5; i++) {
      const ray = this.s.add.image(p.x + (i - 2) * 8, p.y - 60, 'vfx_streak').setTint(0xffe58a).setBlendMode(Phaser.BlendModes.ADD).setAngle(78).setScale(0.9, 0.6).setAlpha(0).setDepth(30);
      this.s.tweens.add({ targets: ray, alpha: 0.85, y: p.y - 30, duration: 300, delay: i * 60, yoyo: true, hold: 200, onComplete: () => ray.destroy() });
    }
    this.v.glow(p.x, p.y - 8, 0xffe58a, 1.8, 900, 0.5);
    await this.healSparkles(a, 0x9aff9a);
  }
  async fx_lightheal(a: Spr) {
    sfx.play('potion');
    const p = this.center(a), f = this.feet(a);
    const pillar = this.s.add.image(p.x, f.y + 4, 'vfx_glow').setOrigin(0.5, 0.9).setTint(0xfff4c0).setBlendMode(Phaser.BlendModes.ADD).setScale(0.3, 1.6).setAlpha(0).setDepth(29);
    this.s.tweens.add({ targets: pillar, alpha: 0.85, duration: 220, yoyo: true, hold: 360, onComplete: () => pillar.destroy() });
    this.v.rays(p.x, p.y, 0xfff4b0, 8, 0.8, 700, 30);
    await this.healSparkles(a, 0xfff4b0);
  }
  private async healSparkles(a: Spr, c: number) {
    const p = this.center(a), f = this.feet(a);
    this.v.ring(f.x, f.y, c, 1.6, 700, 0.35);
    this.v.burst(p.x, f.y, { tex: 'vfx_dot', count: 26, speed: [10, 30], angle: [255, 285], life: [600, 1000], scale: [0.16, 0], color: [0xffffff, c], gravity: -30, spread: 14, spreadY: 4 });
    this.v.burst(p.x, p.y, { tex: 'vfx_star', count: 6, speed: [6, 18], angle: [240, 300], life: [600, 900], scale: [0.22, 0], color: [c], spread: 12, rotate: true });
    for (let i = 0; i < 9; i++) {
      const plus = this.s.add.text(p.x + rnd(-14, 14), p.y + rnd(0, 12), '+', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: Phaser.Display.Color.IntegerToColor(c).rgba, strokeThickness: 2 }).setOrigin(0.5).setResolution(4).setDepth(32);
      this.fade(plus, 620, { y: plus.y - 20, delay: i * 45 });
    }
    await this.wait(680);
  }
  async fx_spore(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('plop');
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 10, speed: [10, 34], life: [500, 800], scale: [0.12, 0.4], alpha: [0.75, 0], color: [0xb88ad8], add: false, rotate: true, gravity: -12 });
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 6, speed: [8, 26], life: [500, 800], scale: [0.1, 0.32], alpha: [0.6, 0], color: [0x9ae06a], add: false, rotate: true, gravity: -12, delay: 80 });
    this.v.burst(T.x, T.y, { tex: 'vfx_dot', count: 16, speed: [20, 50], life: [400, 800], scale: [0.12, 0], color: [0xffe0ff, 0xb88ad8] });
    this.shake(120, 4);
    await this.wait(300);
    await this.shudder(t);
  }
  async fx_powder(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sparkle');
    this.v.burst(T.x, T.y - 34, { tex: 'vfx_dot', count: 30, speed: [4, 14], angle: [70, 110], life: [700, 1000], scale: [0.12, 0.04], color: [0xffffff, 0xd8c8ff, 0xc8f0a0], gravity: 40, spread: 18, spreadY: 4 });
    await this.wait(600);
    await this.shudder(t, 1.5, 2);
  }

  // ── 물 ──
  async fx_bubbles(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('splash');
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 6; i++) {
      const b = this.s.add.circle(A.x, A.y, rf(2.5, 4), 0x9ad8ff, 0.35).setStrokeStyle(1, 0xffffff, 0.95).setDepth(31);
      const end = { x: T.x + rnd(-10, 10), y: T.y + rnd(-10, 8) };
      shots.push(this.projectile(b, A, end, 480, rnd(-10, 10), 0, i * 60, { tex: 'vfx_dot', color: [0xbfe6ff], scale: [0.08, 0], life: 160, freq: 40 }).then(() => {
        this.v.ring(end.x, end.y, 0xbfe6ff, 0.35, 200, 1);
        this.v.burst(end.x, end.y, { tex: 'vfx_drop', count: 4, speed: [20, 45], life: 280, scale: [0.3, 0.1], color: [0x9ad8ff], gravity: 160 });
      }));
    }
    await Promise.all(shots);
    await this.shudder(t, 2, 2);
  }
  async fx_jet(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('splash');
    const len = Phaser.Math.Distance.Between(A.x, A.y, T.x, T.y) / 64, rot = Phaser.Math.Angle.Between(A.x, A.y, T.x, T.y);
    const stream = this.s.add.image(A.x, A.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0x5ab0e8).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(0, 0.5).setDepth(30);
    const core = this.s.add.image(A.x, A.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xe0f6ff).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(0, 0.18).setDepth(31);
    void this.tw({ targets: [stream, core], scaleX: len * 1.05, duration: 160, ease: 'Quad.Out' });
    for (let i = 0; i < 14; i++) {
      const d = this.s.add.image(A.x, A.y, 'vfx_drop').setTint(i % 2 ? 0x3f8fc8 : 0x9ad8ff).setScale(0.35).setRotation(rot + Math.PI / 2).setDepth(31);
      void this.projectile(d, { x: A.x, y: A.y + rnd(-1, 1) }, { x: T.x, y: T.y + rnd(-2, 2) }, 240, 2, 0, i * 20);
    }
    await this.wait(320);
    this.fade(stream, 200); this.fade(core, 200);
    this.v.burst(T.x, T.y, { tex: 'vfx_drop', count: 14, speed: [40, 90], angle: [190, 350], life: [300, 520], scale: [0.35, 0.12], color: [0x9ad8ff], gravity: 240 });
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 5, speed: [8, 20], life: 500, scale: [0.15, 0.35], alpha: [0.5, 0], color: [0xd8f0ff], add: false });
    this.v.glow(T.x, T.y, 0x9ad8ff, 1, 260);
    this.shake(120, 4);
    await this.shudder(t);
  }
  async fx_shield(a: Spr) {
    sfx.play('sparkle');
    const p = this.center(a);
    const dome = this.s.add.ellipse(p.x, p.y, 40, 44, 0x6ac0ff, 0.18).setStrokeStyle(1.5, 0xe0f6ff, 0.95).setScale(0.3).setDepth(31);
    const glow = this.img(p.x, p.y, 'vfx_glow', 0x6ac0ff, 0.2).setAlpha(0.6);
    void this.tw({ targets: glow, scale: 0.8, duration: 260, ease: 'Back.Out' });
    await this.tw({ targets: dome, scale: 1, duration: 260, ease: 'Back.Out' });
    this.v.burst(p.x, p.y, { tex: 'vfx_star', count: 8, speed: [4, 12], life: [500, 800], scale: [0.18, 0], color: [0xe0f6ff], spread: 18, spreadY: 20, rotate: true });
    await this.tw({ targets: dome, alpha: 0.6, duration: 160, yoyo: true, repeat: 1 });
    this.fade(dome, 260); this.fade(glow, 260);
  }
  async fx_wave(_a: Spr, t: Spr, A: Pt, T: Pt, _c: number, dark = false) {
    sfx.play('waves');
    const c1 = dark ? 0x1a3a6a : 0x3f8fc8, c2 = dark ? 0x4a2a8a : 0x9ad8ff;
    if (dark) this.v.vignette(0x081838, 0.8, 900);
    const g = this.s.add.graphics().setDepth(40);
    const state = { k: 0 };
    let crest = { x: 0, y: 0 };
    const spray = this.s.add.container(0, 0).setDepth(41);
    const stopSpray = this.v.trail(spray, { tex: 'vfx_drop', color: [0xe0f6ff], scale: [0.3, 0.1], life: [260, 420], speed: [20, 50], angle: [200, 300], gravity: 200, freq: 14, depth: 41 });
    await this.tw({
      targets: state, k: 1, duration: 620, ease: 'Sine.InOut',
      onUpdate: () => {
        g.clear();
        // 왼쪽에서 밀려와 마루가 말리는 파도 (뒤 물결 + 앞 물결 + 하얀 물보라)
        const x = A.x - 60 + (T.x - A.x + 110) * state.k, h = 46 + Math.sin(state.k * Math.PI) * 26, base = 142, W = 130;
        const layer = (dx: number, hh: number, color: number, alpha: number) => {
          const pts: Phaser.Types.Math.Vector2Like[] = [{ x: x - W + dx, y: base }];
          for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push({ x: x - W + dx + u * W, y: base - hh * Math.pow(u, 1.6) + Math.sin(u * 9 + state.k * 12) * 2 }); }
          pts.push({ x: x + dx + 6, y: base - hh + 8 }, { x: x + dx + 10, y: base - hh + 18 }, { x: x + dx + 4, y: base });
          g.fillStyle(color, alpha); g.fillPoints(pts, true);
        };
        layer(-14, h * 0.8, c1, 0.55);
        layer(0, h, c1, 0.8);
        g.fillStyle(c2, 0.9);
        for (let i = 0; i < 6; i++) g.fillCircle(x - i * 7 + 3, base - h * Math.pow(1 - i * 0.05, 1.6) + i * 1.5, 4.5 - i * 0.5);
        g.fillStyle(0xffffff, 0.85); g.fillCircle(x + 6, base - h + 6, 2.5); g.fillCircle(x - 4, base - h - 2, 2);
        crest = { x: x + 4, y: base - h + 4 };
        spray.setPosition(crest.x, crest.y);
      },
    });
    stopSpray(); spray.destroy();
    g.destroy();
    this.tint(c1, dark ? 0.4 : 0.25, 380);
    this.v.burst(T.x, T.y + 6, { tex: 'vfx_drop', count: 22, speed: [50, 120], angle: [200, 340], life: [400, 700], scale: [0.4, 0.15], color: [c2], gravity: 260 });
    this.v.burst(T.x, T.y + 10, { tex: 'vfx_smoke', count: 8, speed: [10, 30], life: [600, 900], scale: [0.2, 0.5], alpha: [0.55, 0], color: [0xe0f6ff], add: false });
    this.impact(T, c2, dark ? 1.8 : 1.3);
    this.shake(220, dark ? 11 : 7);
    await this.shudder(t, 3, 4);
  }
  fx_abyss(a: Spr, t: Spr, A: Pt, T: Pt, c: number) { return this.fx_wave(a, t, A, T, c, true); }

  // ── 불 ──
  async fx_fireball(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('craft_fire');
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 3; i++) {
      const ball = this.orb(0xff7a2a, 1);
      shots.push(this.projectile(ball as unknown as Movable, { x: A.x, y: A.y + (i - 1) * 4 }, { x: T.x + (i - 1) * 5, y: T.y }, 330, 10, 0, i * 90,
        { tex: 'vfx_flame', color: [0xfff4c0, 0xff8a2a, 0xc83a0a], scale: [0.22, 0.02], life: [160, 280], speed: [4, 14], gravity: -40, freq: 12 }));
    }
    await Promise.all(shots);
    this.flames(T, 6);
    this.v.smoke(T.x, T.y - 4, 0x5a4a40, 5);
    this.impact(T, 0xff9a3a, 1);
    await this.shudder(t);
  }
  async fx_flameslash(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('craft_fire');
    void this.lunge(a, T, 0.3, 110);
    await this.wait(100);
    const g = this.s.add.graphics().setDepth(31).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(6, 0xe8642e, 0.85); g.beginPath(); g.arc(T.x - 8, T.y + 4, 18, -1.2, 0.6); g.strokePath();
    g.lineStyle(2.5, 0xfff4c0, 1); g.beginPath(); g.arc(T.x - 8, T.y + 4, 18, -1.2, 0.6); g.strokePath();
    this.fade(g, 320);
    for (let k = 0; k <= 4; k++) { const a_ = -1.2 + (1.8 * k) / 4; this.v.fire(T.x - 8 + Math.cos(a_) * 18, T.y + 4 + Math.sin(a_) * 18, 0.45, 3); }
    this.impact(T, 0xff7a2a, 1);
    await this.shudder(t);
  }
  async fx_heat(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('craft_fire');
    this.tint(0xff7a2a, 0.25, 800);
    this.v.vignette(0xff5a1a, 0.7, 800);
    for (let k = 0; k < 3; k++) { this.flames({ x: T.x, y: T.y + 10 }, 7, 22); this.v.burst(T.x, T.y + 14, { tex: 'vfx_smoke', count: 3, speed: [10, 24], angle: [250, 290], life: 700, scale: [0.2, 0.45], alpha: [0.35, 0], color: [0xffb080], add: false, gravity: -20, spread: 20 }); await this.wait(140); }
    this.shake(200, 7);
    await this.shudder(t, 3, 4);
  }
  private flames(p: Pt, n: number, spread = 14) {
    this.v.fire(p.x, p.y, n / 6, spread);
  }

  // ── 땅 ──
  async fx_rocks(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    for (let i = 0; i < 4; i++) {
      const r = this.s.add.image(0, 0, 'vfx_shard').setTint(i % 2 ? 0x8a6a4a : 0xa8865a).setScale(rf(0.55, 0.8)).setDepth(31);
      const end = { x: T.x + rnd(-10, 10), y: T.y + rnd(-6, 8) };
      void this.projectile(r, { x: end.x + 20, y: T.y - 60 }, end, 300, 0, 3, i * 90, { tex: 'vfx_smoke', color: [0xb8a080], add: false, scale: [0.08, 0.16], alpha: [0.4, 0], life: 260, freq: 30 }).then(() => {
        sfx.play('rock_break');
        this.impact(end, 0xc8b090, 0.6);
        this.v.burst(end.x, end.y, { tex: 'vfx_shard', count: 5, speed: [30, 70], angle: [200, 340], life: [300, 500], scale: [0.3, 0.15], color: [0x9a805e], add: false, gravity: 300, rotate: true });
      });
    }
    await this.wait(620);
    this.v.smoke(T.x, T.y + 8, 0xb8a080, 5);
    this.shake(140, 5);
    await this.shudder(t);
  }
  async fx_sand(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('forage');
    this.v.burst(A.x, A.y, { tex: 'vfx_dot', count: 40, speed: [90, 150], angle: [deg(A, T) - 12, deg(A, T) + 12], life: [400, 600], scale: [0.12, 0.05], color: [0xebd08e, 0xc8a060], add: false, gravity: 30 });
    this.v.burst(A.x, A.y, { tex: 'vfx_smoke', count: 6, speed: [60, 100], angle: [deg(A, T) - 10, deg(A, T) + 10], life: [500, 700], scale: [0.12, 0.4], alpha: [0.5, 0], color: [0xd8b46e], add: false });
    await this.wait(560);
    await this.shudder(t, 2, 2);
  }
  async fx_quake(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('rock_break');
    this.shake(620, 16);
    const f = this.feet(t);
    const g = this.s.add.graphics().setDepth(29);
    g.lineStyle(1.5, 0x3a2a1a, 1);
    for (let i = 0; i < 6; i++) { const a = rf(-Math.PI, 0) + Math.PI, len = rnd(10, 26); g.lineBetween(f.x, f.y, f.x + Math.cos(a) * len, f.y + Math.sin(a) * len * 0.3); }
    g.lineStyle(1, 0xffb060, 0.9);
    for (let i = 0; i < 3; i++) { const a = rf(0, Math.PI), len = rnd(6, 14); g.lineBetween(f.x, f.y, f.x + Math.cos(a) * len, f.y + Math.sin(a) * len * 0.3); }
    this.fade(g, 900);
    this.v.burst(f.x, f.y, { tex: 'vfx_smoke', count: 12, speed: [20, 50], angle: [180, 360], life: [600, 900], scale: [0.18, 0.5], alpha: [0.6, 0], color: [0xb8a080], add: false, gravity: -10, spread: 20, spreadY: 3 });
    this.v.burst(f.x, f.y, { tex: 'vfx_shard', count: 12, speed: [60, 130], angle: [230, 310], life: [500, 800], scale: [0.4, 0.2], color: [0x8a6a4a], add: false, gravity: 380, rotate: true, spread: 14, spreadY: 2 });
    this.v.ring(f.x, f.y, 0xc8a070, 2.2, 600, 0.3);
    const y0 = t.y;
    await this.tw({ targets: t, y: y0 - 8, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.Out', onComplete: () => { t.y = y0; } });
  }

  // ── 바람 ──
  async fx_gust(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('dash');
    const d = deg(A, T);
    this.v.burst(A.x, A.y, { tex: 'vfx_streak', count: 16, speed: [140, 220], angle: [d - 8, d + 8], life: [300, 420], scale: [0.28, 0.1], alpha: [0.8, 0], rotate: [d - 8, d + 8], color: [0xe8f6ff], spread: 6, spreadY: 14 });
    for (let i = 0; i < 4; i++) {
      const g = this.s.add.graphics().setDepth(31);
      g.lineStyle(1.5, 0xe8f6ff, 0.95); g.beginPath(); g.arc(0, 0, 7 + i, 0.3, 4.6); g.strokePath();
      g.setPosition(A.x, A.y + (i - 1.5) * 6);
      this.s.tweens.add({ targets: g, x: T.x + rnd(-6, 6), y: T.y + (i - 1.5) * 5, rotation: 6, alpha: 0.2, duration: 380, delay: i * 60, onComplete: () => g.destroy() });
    }
    await this.wait(460);
    this.v.burst(T.x, T.y, { tex: 'vfx_leaf', count: 6, speed: [40, 80], angle: [d - 40, d + 40], life: 500, scale: [0.35, 0.15], color: [0xc8e8a0], add: false, rotate: true });
    await this.shudder(t, 3, 3);
  }
  async fx_tornado(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('dash');
    const rings: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < 7; i++) rings.push(this.img(T.x, T.y + 16 - i * 6, 'vfx_ring', 0xd8f0ff, 1).setScale((10 + i * 5) / 64, (4 + i) / 64).setAlpha(0.8));
    const swirl = this.s.add.container(T.x, T.y).setDepth(31);
    const stop = this.v.trail(swirl, { tex: 'vfx_dot', color: [0xffffff, 0xbfe6ff], scale: [0.12, 0], life: 400, speed: [10, 30], angle: [250, 290], freq: 10 });
    const stopDust = this.v.trail(swirl, { tex: 'vfx_smoke', color: [0xd8e8f0], add: false, alpha: [0.3, 0], scale: [0.1, 0.3], life: 500, speed: [10, 26], angle: [250, 290], freq: 50 });
    const st = { k: 0 };
    await this.tw({ targets: st, k: 1, duration: 760, onUpdate: () => {
      rings.forEach((r, i) => { r.scaleX = ((10 + i * 5) / 64) * (0.6 + Math.abs(Math.sin(st.k * 14 + i)) * 0.6); r.x = T.x + Math.sin(st.k * 10 + i) * 3; });
      swirl.setPosition(T.x + Math.cos(st.k * 30) * 14, T.y + 14 - st.k * 34);
    } });
    stop(); stopDust(); swirl.destroy();
    rings.forEach((r) => this.fade(r, 200, { y: r.y - 10 }));
    this.shake(160, 6);
    await this.shudder(t, 3, 3);
  }

  // ── 빛 ──
  async fx_flash(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sparkle');
    this.s.cameras.main.flash(220, 255, 255, 230);
    this.v.flare(T.x, T.y, 0xffffff, 2.2, 420);
    this.v.rays(T.x, T.y, 0xfff4b0, 10, 1, 380, 15);
    this.impact(T, 0xfff4b0, 1);
    await this.shudder(t);
  }
  async fx_stars(_a: Spr, t: Spr, _A: Pt, T: Pt, _c: number, n = 7, big = false) {
    sfx.play('sparkle');
    if (big) this.v.vignette(0x1a1a5a, 0.85, 900);
    for (let i = 0; i < n; i++) {
      const end = { x: T.x + rnd(-14, 14), y: T.y + rnd(-10, 10) };
      const star = this.img(0, 0, 'vfx_star', i % 2 ? 0xffe58a : 0xfff8d0, big ? 0.34 : 0.26);
      void this.projectile(star, { x: end.x + 30, y: end.y - 60 }, end, 300, 0, 4, i * (big ? 45 : 60), { tex: 'vfx_dot', color: [0xffffff, 0xffe58a], scale: [0.12, 0], life: 220, freq: 14 }).then(() => { this.impact(end, 0xffe58a, 0.4); this.v.flare(end.x, end.y, 0xffe58a, 0.6, 200); });
    }
    await this.wait(300 + n * (big ? 45 : 60));
    if (big) { this.shake(260, 10); this.tint(0x2a2a6a, 0.3, 500); }
    await this.shudder(t, 3, big ? 4 : 2);
  }
  fx_starstorm(a: Spr, t: Spr, A: Pt, T: Pt, c: number) { return this.fx_stars(a, t, A, T, c, 18, true); }
  async fx_meteor(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('cast');
    this.tint(0x14143a, 0.35, 900);
    this.v.vignette(0x0a0a2a, 0.8, 900);
    const rock = this.orb(0xff8a2a, 1.5);
    rock.add(this.s.add.image(0, 0, 'vfx_shard').setTint(0x5a3a2a).setScale(0.6));
    const from = { x: T.x + 70, y: T.y - 90 };
    await this.projectile(rock as unknown as Movable, from, T, 460, 0, 0, 0, { tex: 'vfx_flame', color: [0xfff4c0, 0xff8a2a, 0x8a2a0a], scale: [0.4, 0.05], life: [220, 380], speed: [6, 20], freq: 8 });
    sfx.play('rock_break');
    this.s.cameras.main.flash(180, 255, 220, 160);
    this.shake(320, 14);
    this.impact(T, 0xffb03a, 2);
    this.v.rays(T.x, T.y, 0xffb03a, 10, 1.3, 500);
    this.flames(T, 9, 18);
    this.v.smoke(T.x, T.y, 0x4a3a34, 8, 1.3);
    await this.shudder(t, 4, 4);
  }

  // ── 전설 전용 기술 ──
  /** 업화 (화륜): 화면이 붉어지고 대상 밑에서 불기둥이 솟구침 */
  async fx_inferno(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('craft_fire');
    await this.v.charge(A, 0xff6a1a, 420);
    this.v.vignette(0xff3a0a, 0.9, 1300);
    this.tint(0x8a1a00, 0.25, 1200);
    const f = this.feet(t);
    this.v.ring(f.x, f.y, 0xff7a2a, 2.4, 500, 0.3);
    const pillar = this.s.add.image(f.x, f.y + 4, 'vfx_glow').setOrigin(0.5, 0.92).setTint(0xff6a1a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.45, 0.1).setDepth(30);
    const core = this.s.add.image(f.x, f.y + 4, 'vfx_glow').setOrigin(0.5, 0.92).setTint(0xfff0b0).setBlendMode(Phaser.BlendModes.ADD).setScale(0.18, 0.1).setDepth(31);
    sfx.play('rock_break');
    void this.tw({ targets: [pillar, core], scaleY: 2.6, duration: 260, ease: 'Cubic.Out' });
    for (let k = 0; k < 6; k++) { this.v.fire(f.x + rnd(-6, 6), f.y - k * 8, 1.1, 10); await this.wait(70); }
    this.shake(500, 12);
    this.v.burst(f.x, f.y - 20, { tex: 'vfx_dot', count: 40, speed: [60, 150], angle: [220, 320], life: [500, 900], scale: [0.18, 0], color: [0xfff4c0, 0xff5a1a], gravity: 60 });
    this.impact(T, 0xff7a2a, 2.2);
    this.fade(pillar, 400); this.fade(core, 400);
    this.v.smoke(f.x, f.y - 30, 0x3a2a24, 10, 1.5);
    await this.shudder(t, 4, 5);
  }
  /** 천공창 (휘람): 하늘에서 바람의 창이 내리꽂힘 */
  async fx_skylance(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('dash');
    const y0 = a.y;
    void this.tw({ targets: a, y: y0 - 10, duration: 200, yoyo: true, hold: 300, ease: 'Quad.Out', onComplete: () => { a.y = y0; } });
    this.v.burst(A.x, A.y + 10, { tex: 'vfx_streak', count: 14, speed: [80, 140], angle: [262, 278], life: 300, scale: [0.25, 0.05], rotate: [262, 278], color: [0xe0f6ff] });
    this.v.vignette(0x0a2a4a, 0.7, 900);
    await this.wait(260);
    const from = { x: T.x + 26, y: T.y - 110 };
    const rot = Phaser.Math.Angle.Between(from.x, from.y, T.x, T.y);
    const lance = this.s.add.container(from.x, from.y, [
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(1, 0.5).setTint(0x7ac8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.9, 0.9),
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(1, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.8, 0.35),
      this.s.add.image(0, 0, 'vfx_glow').setTint(0xe0f6ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.3),
    ]).setRotation(rot).setDepth(32);
    await this.projectile(lance as unknown as Movable, from, T, 220, 0, 0, 0, { tex: 'vfx_dot', color: [0xffffff, 0x7ac8ff], scale: [0.16, 0], life: 260, speed: [10, 30], freq: 8 });
    sfx.play('laser_hit');
    this.s.cameras.main.flash(160, 220, 240, 255);
    this.impact(T, 0x9adcff, 2);
    for (let i = 0; i < 3; i++) this.s.time.delayedCall(i * 90, () => this.v.ring(T.x, T.y + 10, 0xbfe6ff, 2 + i * 0.6, 500, 0.35));
    this.v.burst(T.x, T.y, { tex: 'vfx_streak', count: 18, speed: [100, 180], life: 360, scale: [0.25, 0.05], rotate: true, color: [0xe0f6ff] });
    this.shake(360, 12);
    await this.shudder(t, 4, 4);
  }
  /** 요정바람 (나린): 꽃잎 · 반짝이가 섞인 분홍 바람 */
  async fx_fairywind(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sparkle');
    const d = deg(A, T);
    this.v.burst(A.x, A.y, { tex: 'vfx_petal', count: 18, speed: [90, 150], angle: [d - 10, d + 10], life: [450, 650], scale: [0.45, 0.25], color: [0xffb0d8, 0xffe0f0], add: false, rotate: true, spread: 4, spreadY: 10 });
    this.v.burst(A.x, A.y, { tex: 'vfx_dot', count: 24, speed: [90, 160], angle: [d - 12, d + 12], life: [400, 600], scale: [0.14, 0], color: [0xffffff, 0xff9ccc], spread: 4, spreadY: 10 });
    this.v.burst(A.x, A.y, { tex: 'vfx_streak', count: 8, speed: [140, 200], angle: [d - 6, d + 6], life: 320, scale: [0.25, 0.08], rotate: [d - 6, d + 6], color: [0xffc0e0] });
    await this.wait(420);
    this.impact(T, 0xff9ccc, 1);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 6, speed: [20, 50], life: 500, scale: [0.2, 0], color: [0xffe0f2], rotate: true });
    await this.shudder(t, 2, 3);
  }
  /** 달빛매혹 (나린): 밤이 내리고 달이 떠서 빛줄기를 내리꽂음 */
  async fx_mooncharm(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('cast');
    this.tint(0x14143a, 0.4, 1300);
    this.v.vignette(0x1a0a3a, 0.9, 1300);
    const mx = T.x - 6, my = T.y - 62;
    const moon = this.img(mx, my, 'vfx_glow', 0xfff0d0, 0.05).setAlpha(0);
    const halo = this.img(mx, my, 'vfx_ring', 0xffc0e8, 0.05).setAlpha(0);
    await this.tw({ targets: [moon, halo], scale: 0.55, alpha: 1, duration: 420, ease: 'Back.Out' });
    this.v.rays(mx, my, 0xffe0f0, 10, 0.8, 500, 25);
    sfx.play('laser_hit');
    const beam = this.s.add.image(T.x, my, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffd0ec).setBlendMode(Phaser.BlendModes.ADD).setAngle(90).setScale((T.y - my) / 64 * 1.1, 0.1).setDepth(32);
    await this.tw({ targets: beam, scaleY: 0.9, duration: 140, yoyo: true, hold: 200 });
    beam.destroy();
    this.impact(T, 0xff9ccc, 2);
    this.v.burst(T.x, T.y, { tex: 'vfx_petal', count: 14, speed: [40, 90], life: [500, 800], scale: [0.4, 0.2], color: [0xffb0d8], add: false, gravity: 50, rotate: true });
    this.fade(moon, 300); this.fade(halo, 300, { scale: 0.9 });
    this.shake(300, 10);
    await this.shudder(t, 3, 4);
  }
  /** 요정의 춤 (나린): 꽃잎이 몸 주위를 맴돌며 반짝임 */
  async fx_fairydance(a: Spr) {
    sfx.play('sparkle');
    const p = this.center(a);
    const petals = Array.from({ length: 8 }, (_, i) => this.s.add.image(p.x, p.y, 'vfx_petal').setTint(i % 2 ? 0xffb0d8 : 0xffe0f2).setScale(0.45).setDepth(31));
    const st = { k: 0 };
    await this.tw({ targets: st, k: 1, duration: 760, ease: 'Sine.InOut', onUpdate: () => petals.forEach((pt, i) => {
      const ang = st.k * Math.PI * 4 + (i / petals.length) * Math.PI * 2, r = 22 - st.k * 6;
      pt.setPosition(p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r * 0.45 - st.k * 10).setRotation(ang);
    }) });
    petals.forEach((pt) => this.fade(pt, 220, { scale: 0.1 }));
    this.v.glow(p.x, p.y, 0xff9ccc, 1.6, 500, 0.7);
    this.v.burst(p.x, p.y, { tex: 'vfx_star', count: 10, speed: [20, 50], life: [400, 700], scale: [0.2, 0], color: [0xffe0f2], rotate: true });
  }
  /** 대지가르기 (반석): 땅이 갈라지며 바위 기둥이 솟구침 */
  async fx_tectonic(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('rock_break');
    await this.v.charge(A, 0xd0a060, 360);
    this.shake(900, 14);
    const f = this.feet(t), g = this.s.add.graphics().setDepth(28);
    // 공격자 쪽에서 대상까지 갈라지는 균열
    const crack = this.s.add.graphics().setDepth(28);
    crack.lineStyle(2, 0x2a1a0a, 1);
    let px = A.x, py = this.feet(_a).y;
    for (let i = 1; i <= 8; i++) { const nx = A.x + ((f.x - A.x) * i) / 8 + rnd(-3, 3), ny = py + ((f.y - py) * i) / 8 + rnd(-2, 2); crack.lineBetween(px, py, nx, ny); px = nx; py = ny; }
    crack.lineStyle(1, 0xffb060, 0.9); crack.strokePath();
    this.fade(crack, 1200);
    await this.wait(200);
    const spires = [[-14, 30], [0, 44], [13, 34]] as const;
    const st = { k: 0 };
    sfx.play('rock_break');
    await this.tw({ targets: st, k: 1, duration: 220, ease: 'Back.Out', onUpdate: () => {
      g.clear();
      for (const [dx, h] of spires) {
        const hh = h * st.k, x = f.x + dx;
        g.fillStyle(0x6a5440, 1); g.fillTriangle(x - 7, f.y + 2, x + 7, f.y + 2, x + 1, f.y + 2 - hh);
        g.fillStyle(0x9a805e, 1); g.fillTriangle(x - 7, f.y + 2, x + 1, f.y + 2 - hh, x - 1, f.y + 2);
        g.fillStyle(0xffc850, 0.9); g.fillTriangle(x - 1, f.y + 2 - hh * 0.6, x + 2, f.y + 2 - hh * 0.6, x + 1, f.y + 2 - hh);
      }
    } });
    this.v.burst(f.x, f.y, { tex: 'vfx_shard', count: 20, speed: [80, 160], angle: [220, 320], life: [600, 900], scale: [0.5, 0.25], color: [0x8a6a4a], add: false, gravity: 400, rotate: true, spread: 14, spreadY: 2 });
    this.v.burst(f.x, f.y, { tex: 'vfx_smoke', count: 14, speed: [20, 60], angle: [180, 360], life: [700, 1000], scale: [0.25, 0.6], alpha: [0.6, 0], color: [0xb8a080], add: false, spread: 20, spreadY: 3 });
    this.impact(T, 0xd0a060, 2);
    await this.shudder(t, 4, 5);
    this.fade(g, 400);
  }
  /** 세계수의 분노 (청엽): 땅에서 뿌리가 솟아 감고 잎 폭풍 */
  async fx_worldtree(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('forage');
    await this.v.charge(A, 0x6cc050, 380);
    this.v.vignette(0x0a3a0a, 0.7, 1200);
    const f = this.feet(t), g = this.s.add.graphics().setDepth(32);
    const roots = [-18, -8, 6, 16].map((dx, i) => new Phaser.Curves.CubicBezier(
      new Phaser.Math.Vector2(f.x + dx * 1.6, f.y + 4), new Phaser.Math.Vector2(f.x + dx * 1.4, f.y - 18), new Phaser.Math.Vector2(f.x - dx * 0.8, f.y - 30 - i * 3), new Phaser.Math.Vector2(f.x - dx * 0.3, f.y - 40 + i * 4)));
    const st = { k: 0 };
    sfx.play('cast');
    await this.tw({ targets: st, k: 1, duration: 420, ease: 'Quad.Out', onUpdate: () => {
      g.clear();
      for (const c of roots) {
        const pts = c.getPoints(20).slice(0, Math.max(2, Math.round(20 * st.k)));
        g.lineStyle(4, 0x4a2c14, 1); g.strokePoints(pts);
        g.lineStyle(1.5, 0x8a6a3a, 1); g.strokePoints(pts);
        const tip = pts[pts.length - 1]; g.fillStyle(0x6cc050, 1); g.fillEllipse(tip.x, tip.y, 5, 3);
      }
    } });
    this.v.burst(f.x, f.y - 14, { tex: 'vfx_leaf', count: 26, speed: [50, 120], life: [500, 900], scale: [0.5, 0.25], color: [0x6cc050, 0xc8f0a0], add: false, gravity: 40, rotate: true, spread: 10 });
    this.v.burst(T.x, T.y, { tex: 'vfx_dot', count: 24, speed: [30, 80], life: [500, 800], scale: [0.16, 0], color: [0xe0ffc0, 0x6cc050] });
    this.impact(T, 0x6cc050, 2);
    this.shake(380, 11);
    await this.shudder(t, 4, 5);
    this.fade(g, 400);
  }
}
