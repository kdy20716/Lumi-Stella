// 배틀 기술 연출 — 기술마다 실제로 쓰는 것처럼 (moves.json 의 fx 로 고름)
//  모든 좌표는 배틀 월드(240×135) 기준. 연출 하나는 0.5~1.2초, 끝나면 Promise 가 풀림
import Phaser from 'phaser';
import { MOVES, TYPE_COLORS } from '@shared/data';
import { sfx } from '../audio/Sfx';

type Pt = { x: number; y: number };
type Spr = Phaser.GameObjects.Sprite;

const col = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;
const rnd = Phaser.Math.Between, rf = Phaser.Math.FloatBetween;

/** 확대된 카메라에서도 화면에서 px 만큼만 흔들리게 */
export function shakePx(cam: Phaser.Cameras.Scene2D.Camera, ms: number, px: number) {
  cam.shake(ms, px / Math.max(1, cam.width * cam.zoom * cam.zoom));
}

export class MoveFx {
  constructor(private s: Phaser.Scene) {}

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
  /** 충격 · 터짐: 링 + 별 + 파편 */
  private impact(p: Pt, c: number, size = 1) {
    const ring = this.s.add.circle(p.x, p.y, 4 * size).setStrokeStyle(2, c, 1).setFillStyle(0xffffff, 0.0);
    this.fade(ring, 320, { scale: 3.2 });
    const star = this.s.add.star(p.x, p.y, 4, 2 * size, 9 * size, 0xffffff, 1);
    this.fade(star, 240, { scale: 1.6, angle: 45 });
    for (let i = 0; i < 6 + size * 2; i++) {
      const a = rf(0, Math.PI * 2), d = rf(10, 20) * size;
      const dot = this.s.add.circle(p.x, p.y, rf(1, 2.2), c, 1);
      this.fade(dot, 380, { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * 0.7 });
    }
  }
  /** 대상 흔들림 */
  private shudder(t: Spr, amp = 3, times = 3) {
    const x0 = t.x;
    return this.tw({ targets: t, x: x0 + amp, duration: 45, yoyo: true, repeat: times, onComplete: () => { t.x = x0; } });
  }
  /** 몸 던지기 (앞으로 돌진했다 복귀) */
  private lunge(a: Spr, to: Pt, k = 0.35, ms = 120) {
    const x0 = a.x, y0 = a.y;
    return this.tw({ targets: a, x: x0 + (to.x - x0) * k, y: y0 + (to.y - y0) * k * 0.6, duration: ms, yoyo: true, ease: 'Quad.Out', onComplete: () => { a.x = x0; a.y = y0; } });
  }
  /** 능력 오름(▲) · 내림(▼) 화살표 */
  private arrows(o: Spr, up: boolean, c: number) {
    const p = this.center(o);
    for (let i = 0; i < 5; i++) {
      const x = p.x + rnd(-14, 14), y = p.y + (up ? 10 : -14);
      const tri = up ? this.s.add.triangle(x, y, 0, 6, 4, 0, 8, 6, c, 0.95) : this.s.add.triangle(x, y, 0, 0, 8, 0, 4, 6, c, 0.95);
      tri.setAlpha(0);
      this.s.tweens.add({ targets: tri, alpha: 1, y: y + (up ? -16 : 16), duration: 420, delay: i * 70, ease: 'Sine.InOut', onComplete: () => this.fade(tri, 160) });
    }
  }
  /** 화면 전체 색 덮기 */
  private tint(c: number, a = 0.3, ms = 420) {
    const cam = this.s.cameras.main;
    const r = this.s.add.rectangle(cam.midPoint.x, cam.midPoint.y, 400, 260, c, a).setDepth(50);
    this.fade(r, ms);
  }
  /** 한 점에서 다른 점으로 날아가는 탄 */
  private projectile(o: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject & { alpha: number }, from: Pt, to: Pt, ms: number, arc = 0, spin = 0, delay = 0) {
    return new Promise<void>((r) => {
      o.setPosition(from.x, from.y);
      this.s.tweens.addCounter({
        from: 0, to: 1, duration: ms, delay,
        onUpdate: (tw: Phaser.Tweens.Tween) => {
          const k = tw.getValue() ?? 0;
          o.setPosition(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * arc);
          if (spin) o.setRotation(k * spin);
        },
        onComplete: () => { o.destroy(); r(); },
      });
    });
  }

  /** 기술 연출 재생 */
  async play(moveId: string, attacker: Spr, target: Spr) {
    const m = MOVES[moveId];
    const kind = m?.fx ?? 'tackle';
    const c = col(TYPE_COLORS[m?.type ?? '노말'] ?? '#ffffff');
    const A = this.center(attacker), T = this.center(target);
    const fn = (this as unknown as Record<string, (a: Spr, t: Spr, A: Pt, T: Pt, c: number) => Promise<void>>)[`fx_${kind}`];
    await (fn ? fn.call(this, attacker, target, A, T, c) : this.fx_tackle(attacker, target, A, T));
    // 능력 변화 기술은 화살표로 보여 줌
    if (m?.category.startsWith('buff')) this.arrows(attacker, true, 0xff7a3a);
    else if (m?.category.startsWith('debuff')) this.arrows(target, false, 0x3a8ad8);
  }

  // ── 노말 ──
  async fx_tackle(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('dash');
    await this.lunge(a, T, 0.55, 130);
    this.impact(T, 0xffffff, 1.2);
    this.shake(140, 5);
    await this.shudder(t);
  }
  async fx_slash(a: Spr, t: Spr, _A: Pt, T: Pt) {
    void this.lunge(a, T, 0.25, 100);
    await this.wait(90);
    for (let i = 0; i < 3; i++) {
      sfx.play('axe');
      const g = this.s.add.graphics();
      g.lineStyle(2.5, 0xffffff, 1);
      const ox = (i - 1) * 6;
      g.lineBetween(T.x - 11 + ox, T.y - 13, T.x + 7 + ox, T.y + 12);
      g.lineStyle(1, 0xff6a6a, 1);
      g.lineBetween(T.x - 10 + ox, T.y - 12, T.x + 8 + ox, T.y + 13);
      this.fade(g, 260);
      await this.wait(70);
    }
    await this.shudder(t);
  }
  async fx_roar(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('roar');
    void this.tw({ targets: a, scaleX: a.scaleX * 1.12, scaleY: a.scaleY * 1.12, duration: 140, yoyo: true });
    for (let i = 0; i < 4; i++) {
      const ring = this.s.add.ellipse(A.x, A.y, 10, 14).setStrokeStyle(2, 0xfff4c0, 0.95);
      this.s.tweens.add({ targets: ring, x: T.x, y: T.y, scaleX: 3, scaleY: 3, alpha: 0, duration: 520, delay: i * 90, onComplete: () => ring.destroy() });
    }
    await this.wait(420);
    await this.shudder(t, 2, 4);
  }
  async fx_dash(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('dash');
    for (let i = 0; i < 4; i++) {
      const ghost = this.s.add.sprite(a.x, a.y, a.texture.key, a.frame.name).setOrigin(a.originX, a.originY).setScale(a.scaleX, a.scaleY).setAlpha(0.45).setTintFill(0xffffff);
      ghost.setFlipX(a.flipX);
      this.s.tweens.add({ targets: ghost, x: a.x + (T.x - A.x) * (0.2 + i * 0.15), y: a.y + (T.y - A.y) * (0.2 + i * 0.15) * 0.6, alpha: 0, duration: 260, delay: i * 30, onComplete: () => ghost.destroy() });
    }
    for (let i = 0; i < 5; i++) {
      const y = T.y + rnd(-14, 14);
      const line = this.s.add.rectangle(T.x - 30, y, rnd(10, 18), 1.2, 0xffffff, 0.9);
      this.fade(line, 220, { x: T.x + 20 });
    }
    await this.lunge(a, T, 0.7, 90);
    this.impact(T, 0xfff4c0, 1);
    await this.shudder(t, 3, 2);
  }
  async fx_roll(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('hop');
    const x0 = a.x, y0 = a.y, ang = a.angle;
    for (let i = 0; i < 4; i++) { const p = this.feet(a); const d = this.s.add.circle(p.x + rnd(-6, 6), p.y, rf(2, 4), 0xc8b090, 0.7); this.fade(d, 420, { y: p.y - 6, scale: 2 }); }
    await this.tw({ targets: a, x: x0 + (T.x - x0) * 0.6, y: y0 + (T.y - y0) * 0.35, angle: ang + 360, duration: 260, ease: 'Quad.In' });
    this.impact(T, 0xc8b090, 1.3);
    this.shake(160, 6);
    void this.shudder(t);
    await this.tw({ targets: a, x: x0, y: y0, angle: ang + 720, duration: 260, ease: 'Quad.Out', onComplete: () => { a.angle = ang; } });
  }
  async fx_peck(a: Spr, t: Spr, _A: Pt, T: Pt) {
    for (let i = 0; i < 3; i++) {
      sfx.play('tap');
      await this.lunge(a, T, 0.4, 60);
      this.impact({ x: T.x + rnd(-8, 8), y: T.y + rnd(-8, 6) }, 0xffe58a, 0.6);
    }
    await this.shudder(t, 2, 2);
  }
  async fx_puff(a: Spr) {
    sfx.play('sparkle');
    await this.tw({ targets: a, scaleX: a.scaleX * 1.22, scaleY: a.scaleY * 1.22, duration: 220, yoyo: true, hold: 120, ease: 'Back.Out' });
  }
  async fx_genesis(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('laser_hit');
    this.s.cameras.main.flash(260, 255, 250, 220);
    for (let i = 0; i < 4; i++) {
      const ring = this.s.add.circle(A.x, A.y, 6).setStrokeStyle(2, 0xffe58a, 1);
      this.fade(ring, 700, { scale: 9, delay: i * 110 });
    }
    await this.wait(260);
    const beam = this.s.add.rectangle((A.x + T.x) / 2, (A.y + T.y) / 2, Phaser.Math.Distance.Between(A.x, A.y, T.x, T.y), 9, 0xfff8e0, 1).setRotation(Phaser.Math.Angle.Between(A.x, A.y, T.x, T.y));
    beam.setScale(1, 0.1);
    await this.tw({ targets: beam, scaleY: 1.4, duration: 160, yoyo: true, hold: 260 });
    beam.destroy();
    this.impact(T, 0xffe58a, 2.2);
    this.shake(380, 13);
    await this.shudder(t, 4, 5);
  }

  // ── 풀 ──
  async fx_leaves(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('forage');
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 7; i++) {
      const leaf = this.s.add.ellipse(A.x, A.y, 7, 3.5, i % 2 ? 0x5fc84a : 0x9ae06a, 1);
      shots.push(this.projectile(leaf, { x: A.x, y: A.y + rnd(-6, 6) }, { x: T.x + rnd(-8, 8), y: T.y + rnd(-8, 8) }, 380, rnd(8, 22), Math.PI * 4, i * 50));
    }
    await Promise.all(shots);
    this.impact(T, 0x5fc84a, 0.9);
    await this.shudder(t);
  }
  async fx_whip(_a: Spr, t: Spr, A: Pt, T: Pt) {
    for (let i = 0; i < 2; i++) {
      sfx.play('cast');
      const g = this.s.add.graphics();
      const mid = new Phaser.Math.Vector2((A.x + T.x) / 2, Math.min(A.y, T.y) - 26 + i * 14);
      const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(A.x, A.y), mid, new Phaser.Math.Vector2(T.x + (i ? 6 : -6), T.y));
      g.lineStyle(3, 0x3f8a2a, 1); curve.draw(g, 24);
      g.lineStyle(1.2, 0x9ae06a, 1); curve.draw(g, 24);
      this.fade(g, 280);
      this.impact({ x: T.x + (i ? 6 : -6), y: T.y }, 0x5fc84a, 0.8);
      void this.shudder(t, 3, 1);
      await this.wait(200);
    }
  }
  async fx_sunheal(a: Spr) {
    sfx.play('potion');
    const p = this.center(a);
    for (let i = 0; i < 5; i++) {
      const ray = this.s.add.rectangle(p.x + (i - 2) * 7, p.y - 40, 3, 50, 0xffe58a, 0.55).setAngle(-12);
      this.fade(ray, 700, { y: p.y - 10, delay: i * 50 });
    }
    await this.healSparkles(a, 0x9aff9a);
  }
  async fx_lightheal(a: Spr) {
    sfx.play('potion');
    const p = this.center(a);
    const col_ = this.s.add.rectangle(p.x, p.y - 20, 26, 70, 0xffffff, 0.45);
    this.fade(col_, 700, { scaleX: 0.2 });
    await this.healSparkles(a, 0xfff4b0);
  }
  private async healSparkles(a: Spr, c: number) {
    const p = this.center(a);
    for (let i = 0; i < 9; i++) {
      const plus = this.s.add.text(p.x + rnd(-14, 14), p.y + rnd(0, 12), '+', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: Phaser.Display.Color.IntegerToColor(c).rgba, strokeThickness: 2 }).setOrigin(0.5).setResolution(4);
      this.fade(plus, 620, { y: plus.y - 20, delay: i * 45 });
    }
    await this.wait(620);
  }
  async fx_spore(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('plop');
    for (let i = 0; i < 12; i++) {
      const puff = this.s.add.circle(T.x + rnd(-6, 6), T.y + rnd(-6, 6), rf(2, 4), i % 3 ? 0xb88ad8 : 0x9ae06a, 0.85);
      const a = rf(0, Math.PI * 2), d = rf(8, 22);
      this.fade(puff, 620, { x: puff.x + Math.cos(a) * d, y: puff.y + Math.sin(a) * d - 6, scale: 2.4, delay: i * 18 });
    }
    this.shake(120, 4);
    await this.wait(300);
    await this.shudder(t);
  }
  async fx_powder(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sparkle');
    for (let i = 0; i < 16; i++) {
      const d = this.s.add.circle(T.x + rnd(-16, 16), T.y - 30, rf(0.8, 1.6), i % 2 ? 0xe8d8ff : 0xc8f0a0, 1);
      this.fade(d, 700, { y: T.y + rnd(-4, 14), delay: i * 25 });
    }
    await this.wait(500);
    await this.shudder(t, 1.5, 2);
  }

  // ── 물 ──
  async fx_bubbles(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('splash');
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 6; i++) {
      const b = this.s.add.circle(A.x, A.y, rf(2.5, 4), 0x9ad8ff, 0.45).setStrokeStyle(1, 0xffffff, 0.9);
      const end = { x: T.x + rnd(-10, 10), y: T.y + rnd(-10, 8) };
      shots.push(this.projectile(b, A, end, 480, rnd(-10, 10), 0, i * 60).then(() => {
        const pop = this.s.add.circle(end.x, end.y, 3).setStrokeStyle(1, 0xffffff, 1);
        this.fade(pop, 160, { scale: 2.2 });
      }));
    }
    await Promise.all(shots);
    await this.shudder(t, 2, 2);
  }
  async fx_jet(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('splash');
    for (let i = 0; i < 14; i++) {
      const d = this.s.add.circle(A.x, A.y, 3.2 - (i % 3) * 0.6, i % 2 ? 0x3f8fc8 : 0x9ad8ff, 1);
      void this.projectile(d, { x: A.x, y: A.y + rnd(-1, 1) }, { x: T.x, y: T.y + rnd(-2, 2) }, 260, 2, 0, i * 22);
    }
    await this.wait(300);
    for (let i = 0; i < 8; i++) {
      const s_ = this.s.add.circle(T.x, T.y, rf(1, 2), 0xbfe6ff, 1);
      const a = rf(-Math.PI, 0), d = rf(10, 18);
      this.fade(s_, 360, { x: T.x + Math.cos(a) * d, y: T.y + Math.sin(a) * d });
    }
    this.shake(120, 4);
    await this.shudder(t);
  }
  async fx_shield(a: Spr) {
    sfx.play('sparkle');
    const p = this.center(a);
    const dome = this.s.add.ellipse(p.x, p.y, 40, 44, 0x6ac0ff, 0.22).setStrokeStyle(2, 0xbfe6ff, 0.95).setScale(0.3);
    await this.tw({ targets: dome, scale: 1, duration: 260, ease: 'Back.Out' });
    await this.tw({ targets: dome, alpha: 0.6, duration: 160, yoyo: true, repeat: 1 });
    this.fade(dome, 260);
  }
  async fx_wave(_a: Spr, t: Spr, A: Pt, T: Pt, _c: number, dark = false) {
    sfx.play('waves');
    const c1 = dark ? 0x1a3a6a : 0x3f8fc8, c2 = dark ? 0x4a2a8a : 0x9ad8ff;
    const g = this.s.add.graphics().setDepth(40);
    const state = { k: 0 };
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
      },
    });
    g.destroy();
    this.tint(c1, dark ? 0.4 : 0.25, 380);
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
      const ball = this.s.add.container(0, 0, [this.s.add.circle(0, 0, 4, 0xe8642e, 0.95), this.s.add.circle(0, 0, 2, 0xffe58a, 1)]);
      shots.push(this.projectile(ball as never, { x: A.x, y: A.y + (i - 1) * 4 }, { x: T.x + (i - 1) * 5, y: T.y }, 330, 10, 0, i * 90));
    }
    await Promise.all(shots);
    this.flames(T, 6);
    this.impact(T, 0xff9a3a, 1);
    await this.shudder(t);
  }
  async fx_flameslash(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('craft_fire');
    void this.lunge(a, T, 0.3, 110);
    await this.wait(100);
    const g = this.s.add.graphics();
    g.lineStyle(5, 0xe8642e, 0.9); g.beginPath(); g.arc(T.x - 8, T.y + 4, 18, -1.2, 0.6); g.strokePath();
    g.lineStyle(2, 0xffe58a, 1); g.beginPath(); g.arc(T.x - 8, T.y + 4, 18, -1.2, 0.6); g.strokePath();
    this.fade(g, 320);
    this.flames(T, 7);
    await this.shudder(t);
  }
  async fx_heat(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('craft_fire');
    this.tint(0xff7a2a, 0.3, 700);
    for (let k = 0; k < 3; k++) { this.flames({ x: T.x, y: T.y + 10 }, 6, 22); await this.wait(140); }
    this.shake(200, 7);
    await this.shudder(t, 3, 4);
  }
  private flames(p: Pt, n: number, spread = 14) {
    for (let i = 0; i < n; i++) {
      const x = p.x + rnd(-spread, spread), y = p.y + rnd(-4, 8);
      const f = this.s.add.triangle(x, y, 0, 8, 3, 0, 6, 8, i % 2 ? 0xe8642e : 0xffb03a, 1);
      this.fade(f, 460, { y: y - rnd(10, 18), scaleY: 1.6, delay: i * 30 });
    }
  }

  // ── 땅 ──
  async fx_rocks(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    for (let i = 0; i < 4; i++) {
      const r = this.s.add.rectangle(0, 0, rnd(5, 8), rnd(4, 7), i % 2 ? 0x8a6a4a : 0xa8865a, 1).setStrokeStyle(1, 0x4a3a2a, 1);
      const end = { x: T.x + rnd(-10, 10), y: T.y + rnd(-6, 8) };
      void this.projectile(r, { x: end.x + 20, y: T.y - 60 }, end, 300, 0, 3, i * 90).then(() => { sfx.play('rock_break'); this.impact(end, 0xc8b090, 0.6); });
    }
    await this.wait(620);
    this.shake(140, 5);
    await this.shudder(t);
  }
  async fx_sand(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('forage');
    for (let i = 0; i < 18; i++) {
      const d = this.s.add.circle(A.x, A.y, rf(0.8, 1.8), i % 2 ? 0xd8b46e : 0xebd08e, 1);
      void this.projectile(d, A, { x: T.x + rnd(-14, 14), y: T.y + rnd(-10, 10) }, 320, rnd(4, 14), 0, i * 14);
    }
    await this.wait(560);
    await this.shudder(t, 2, 2);
  }
  async fx_quake(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('rock_break');
    this.shake(620, 16);
    const f = this.feet(t);
    const g = this.s.add.graphics();
    g.lineStyle(1.5, 0x3a2a1a, 1);
    for (let i = 0; i < 5; i++) { const a = rf(-Math.PI, 0) + Math.PI, len = rnd(10, 22); g.lineBetween(f.x, f.y, f.x + Math.cos(a) * len, f.y + Math.sin(a) * len * 0.3); }
    this.fade(g, 900);
    for (let i = 0; i < 10; i++) { const d = this.s.add.circle(f.x + rnd(-24, 24), f.y, rf(2, 5), 0xb8a080, 0.7); this.fade(d, 700, { y: f.y - rnd(8, 20), scale: 2, delay: i * 40 }); }
    const y0 = t.y;
    await this.tw({ targets: t, y: y0 - 8, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.Out', onComplete: () => { t.y = y0; } });
  }

  // ── 바람 ──
  async fx_gust(_a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('dash');
    for (let i = 0; i < 4; i++) {
      const g = this.s.add.graphics();
      g.lineStyle(1.5, 0xe8f6ff, 0.95); g.beginPath(); g.arc(0, 0, 7 + i, 0.3, 4.6); g.strokePath();
      g.setPosition(A.x, A.y + (i - 1.5) * 6);
      this.s.tweens.add({ targets: g, x: T.x + rnd(-6, 6), y: T.y + (i - 1.5) * 5, rotation: 6, alpha: 0.2, duration: 380, delay: i * 60, onComplete: () => g.destroy() });
    }
    await this.wait(460);
    await this.shudder(t, 3, 3);
  }
  async fx_tornado(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('dash');
    const rings: Phaser.GameObjects.Ellipse[] = [];
    for (let i = 0; i < 6; i++) rings.push(this.s.add.ellipse(T.x, T.y + 14 - i * 6, 10 + i * 5, 4 + i, 0xffffff, 0).setStrokeStyle(1.5, 0xd8f0ff, 0.9));
    const st = { k: 0 };
    await this.tw({ targets: st, k: 1, duration: 760, onUpdate: () => rings.forEach((r, i) => { r.scaleX = 0.6 + Math.abs(Math.sin(st.k * 14 + i)) * 0.6; r.x = T.x + Math.sin(st.k * 10 + i) * 3; }) });
    rings.forEach((r) => this.fade(r, 200, { y: r.y - 10 }));
    this.shake(160, 6);
    await this.shudder(t, 3, 3);
  }

  // ── 빛 ──
  async fx_flash(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sparkle');
    this.s.cameras.main.flash(220, 255, 255, 230);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ray = this.s.add.rectangle(T.x, T.y, 14, 1.5, 0xffffff, 1).setRotation(a).setOrigin(0, 0.5);
      this.fade(ray, 320, { scaleX: 2 });
    }
    this.impact(T, 0xfff4b0, 1);
    await this.shudder(t);
  }
  async fx_stars(_a: Spr, t: Spr, _A: Pt, T: Pt, _c: number, n = 7, big = false) {
    sfx.play('sparkle');
    for (let i = 0; i < n; i++) {
      const end = { x: T.x + rnd(-14, 14), y: T.y + rnd(-10, 10) };
      const star = this.s.add.star(0, 0, 5, big ? 2 : 1.5, big ? 5 : 4, i % 2 ? 0xffe58a : 0xfff8d0, 1);
      void this.projectile(star, { x: end.x + 30, y: end.y - 60 }, end, 300, 0, 4, i * (big ? 45 : 60)).then(() => this.impact(end, 0xffe58a, 0.4));
    }
    await this.wait(300 + n * (big ? 45 : 60));
    if (big) { this.shake(260, 10); this.tint(0x2a2a6a, 0.3, 500); }
    await this.shudder(t, 3, big ? 4 : 2);
  }
  fx_starstorm(a: Spr, t: Spr, A: Pt, T: Pt, c: number) { return this.fx_stars(a, t, A, T, c, 18, true); }
  async fx_meteor(_a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('cast');
    this.tint(0x14143a, 0.35, 900);
    const rock = this.s.add.container(0, 0, [this.s.add.circle(0, 0, 9, 0xe8642e, 0.6), this.s.add.circle(0, 0, 6, 0xffb03a, 1), this.s.add.circle(-1, -1, 3, 0xfff4c0, 1)]);
    const from = { x: T.x + 70, y: T.y - 90 };
    const trail = this.s.time.addEvent({ delay: 25, repeat: 16, callback: () => { const d = this.s.add.circle(rock.x, rock.y, rf(2, 4), 0xffb03a, 0.8); this.fade(d, 260, { scale: 0.2 }); } });
    await this.projectile(rock as never, from, T, 460);
    trail.remove();
    sfx.play('rock_break');
    this.s.cameras.main.flash(180, 255, 220, 160);
    this.shake(320, 14);
    this.impact(T, 0xffb03a, 2);
    this.flames(T, 8, 18);
    await this.shudder(t, 4, 4);
  }
}
