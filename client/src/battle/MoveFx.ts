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
  /** 몸 던지기 (앞으로 돌진했다 복귀 — 웅크림 + 기울임 탄성 포함) */
  private lunge(a: Spr, to: Pt, k = 0.35, ms = 120) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    const dir = to.x >= x0 ? 1 : -1;
    return new Promise<void>((r) => {
      this.s.tweens.add({
        targets: a, scaleX: sx0 * 1.08, scaleY: sy0 * 0.9, x: x0 - dir * 3, duration: 55, ease: 'Quad.Out',
        onComplete: () => {
          this.s.tweens.add({
            targets: a,
            x: x0 + (to.x - x0) * k,
            y: y0 + (to.y - y0) * k * 0.6,
            angle: dir * 10,
            scaleX: sx0 * 1.06,
            scaleY: sy0 * 0.96,
            duration: ms,
            yoyo: true,
            ease: 'Quad.Out',
            onComplete: () => { a.setPosition(x0, y0).setAngle(0).setScale(sx0, sy0); r(); },
          });
        },
      });
    });
  }
  /** 원거리·빔 시전 모션: 살짝 뒤로 기 모으기 → 앞으로 내밀며 발사 반동 */
  private castRecoil(a: Spr, to: Pt, tintCol?: number) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    const dir = to.x >= x0 ? 1 : -1;
    if (tintCol) this.afterimage(a, tintCol, 240, 1.06);
    return new Promise<void>((r) => {
      this.s.tweens.add({
        targets: a, x: x0 - dir * 5, y: y0 + 2, scaleX: sx0 * 0.92, scaleY: sy0 * 1.08, angle: -dir * 7, duration: 95, ease: 'Quad.Out',
        onComplete: () => {
          this.s.tweens.add({
            targets: a, x: x0 + dir * 7, y: y0 - 3, scaleX: sx0 * 1.1, scaleY: sy0 * 0.93, angle: dir * 8, duration: 110, yoyo: true, ease: 'Back.Out',
            onComplete: () => { a.setPosition(x0, y0).setAngle(0).setScale(sx0, sy0); r(); },
          });
        },
      });
    });
  }
  /** 회전 시전 모션: 제자리 도약하며 경쾌하게 스핀 + 잔상 */
  private castSpin(a: Spr, tintCol: number, dir = 1) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    this.afterimage(a, tintCol, 280, 1.08);
    return this.tw({
      targets: a, y: y0 - 11, angle: dir * 360, scaleX: sx0 * 1.06, scaleY: sy0 * 1.06, duration: 280, ease: 'Cubic.Out',
      onComplete: () => {
        a.setAngle(0);
        this.s.tweens.add({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 140, ease: 'Bounce.Out' });
      },
    });
  }
  /** 발구르기 시전 모션: 떠올랐다 바닥에 쿵 내려찍으며 스쿼시 */
  private castStomp(a: Spr, tintCol?: number) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (tintCol) this.afterimage(a, tintCol, 260, 1.08);
    return new Promise<void>((r) => {
      this.s.tweens.add({
        targets: a, y: y0 - 12, scaleX: sx0 * 0.94, scaleY: sy0 * 1.08, duration: 130, ease: 'Quad.Out',
        onComplete: () => {
          this.s.tweens.add({
            targets: a, y: y0 + 2, scaleX: sx0 * 1.16, scaleY: sy0 * 0.85, duration: 85, ease: 'Quad.In',
            onComplete: () => {
              this.s.tweens.add({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 130, ease: 'Back.Out', onComplete: () => r() });
            },
          });
        },
      });
    });
  }
  /** 버프/회복 시전 모션: 우아하게 살짝 떠올랐다 빛을 발하며 착지 */
  private castRise(a: Spr, tintCol: number) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    this.afterimage(a, tintCol, 340, 1.12);
    return this.tw({
      targets: a, y: y0 - 10, scaleX: sx0 * 1.09, scaleY: sy0 * 1.09, duration: 220, yoyo: true, hold: 110, ease: 'Sine.InOut',
      onComplete: () => { a.setPosition(x0, y0).setAngle(0).setScale(sx0, sy0); },
    });
  }
  /** 대상 맞춤 피격 연출 (속성 색 번쩍임 + 뒤로 젖혀짐) */
  private hitReact(t: Spr, tintCol = 0xffffff, amp = 3.5, times = 3) {
    const x0 = t.x, y0 = t.y;
    const dir = x0 > 120 ? 1 : -1;
    t.setTintFill(tintCol);
    this.s.time.delayedCall(80, () => { if (t.active) t.clearTint(); });
    void this.tw({ targets: t, angle: dir * 7, y: y0 - 2, duration: 75, yoyo: true, ease: 'Quad.Out', onComplete: () => { t.setAngle(0); t.y = y0; } });
    return this.tw({ targets: t, x: x0 + amp, duration: 45, yoyo: true, repeat: times, onComplete: () => { t.x = x0; } });
  }
  /** 초전설 고유기 시네마틱 컷인: 레터박스 + 속성 스피드라인 배너 + 실루엣 섬광 + 기술명 */
  private async legendCutIn(a: Spr, title: string, accent: number, bg: number) {
    const cam = this.s.cameras.main;
    const cx = cam.midPoint.x, cy = cam.midPoint.y;
    const topBar = this.s.add.rectangle(cx, cy - 82, 320, 18, 0x05060e, 0.92).setDepth(55);
    const botBar = this.s.add.rectangle(cx, cy + 82, 320, 18, 0x05060e, 0.92).setDepth(55);
    const band = this.s.add.rectangle(cx, cy - 2, 320, 26, bg, 0.88).setDepth(56).setScale(1, 0.05);
    const lineT = this.s.add.rectangle(cx, cy - 15, 320, 1.5, accent, 0.95).setDepth(57).setAlpha(0);
    const lineB = this.s.add.rectangle(cx, cy + 11, 320, 1.5, accent, 0.95).setDepth(57).setAlpha(0);
    // 컷인 배너 속 전설 루미 실루엣 글로우
    const ghost = this.s.add.sprite(cx - 56, cy + 14, a.texture.key, a.frame.name)
      .setOrigin(0.5, 0.65).setScale(a.scaleX * 0.9, a.scaleY * 0.9)
      .setTintFill(accent).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(57);
    const label = this.s.add.text(cx + 8, cy - 2, `✦ ${title} ✦`, {
      fontFamily: '"DungGeunMo", "Galmuri11", monospace',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#090916',
      strokeThickness: 3,
    }).setOrigin(0.5).setResolution(4).setAlpha(0).setDepth(58);

    // 스피드라인 파티클
    const streaks: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < 6; i++) {
      const sy = cy - 11 + i * 4.2;
      const st = this.s.add.image(cx - 130, sy, 'vfx_streak').setTint(i % 2 ? 0xffffff : accent)
        .setBlendMode(Phaser.BlendModes.ADD).setScale(0.9, 0.14).setAlpha(0.75).setDepth(56);
      streaks.push(st);
      this.s.tweens.add({ targets: st, x: cx + 150, duration: 240 + i * 30, repeat: 1, onComplete: () => st.destroy() });
    }

    const Ac = this.center(a);
    this.v.ring(Ac.x, Ac.y, accent, 2.4, 420, 0.75);
    this.afterimage(a, accent, 380, 1.18);

    await Promise.all([
      this.tw({ targets: topBar, y: cy - 64, duration: 150, ease: 'Cubic.Out' }),
      this.tw({ targets: botBar, y: cy + 64, duration: 150, ease: 'Cubic.Out' }),
      this.tw({ targets: band, scaleY: 1, duration: 150, ease: 'Back.Out' }),
      this.tw({ targets: [lineT, lineB], alpha: 1, duration: 150 }),
      this.tw({ targets: ghost, x: cx - 42, alpha: 0.72, duration: 180, ease: 'Cubic.Out' }),
      this.tw({ targets: label, x: cx + 4, alpha: 1, duration: 180, ease: 'Cubic.Out' }),
    ]);
    await this.wait(210);
    this.fade(topBar, 180, { y: cy - 82 });
    this.fade(botBar, 180, { y: cy + 82 });
    this.fade(band, 160, { scaleY: 0.05 });
    this.fade(lineT, 140); this.fade(lineB, 140);
    this.fade(ghost, 160, { x: cx - 22 });
    this.fade(label, 160, { x: cx + 22 });
    streaks.forEach((st) => { if (st.active) this.fade(st, 120); });
  }
  /** 전설 전용 모션 잔상 (빛나는 실루엣 복제) */
  private afterimage(a: Spr, tint: number, ms = 320, scaleMul = 1.05) {
    const g = this.s.add.sprite(a.x, a.y, a.texture.key, a.frame.name)
      .setOrigin(a.originX, a.originY)
      .setScale(a.scaleX * scaleMul, a.scaleY * scaleMul)
      .setFlipX(a.flipX)
      .setAngle(a.angle)
      .setTintFill(tint)
      .setAlpha(0.55)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(a.depth - 1);
    this.fade(g, ms, { scaleX: a.scaleX * (scaleMul + 0.12), scaleY: a.scaleY * (scaleMul + 0.12) });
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

  private curSpecies = '';
  /** 기술 연출 재생 */
  async play(moveId: string, attacker: Spr, target: Spr, attackerSpecies = '') {
    this.curSpecies = attackerSpecies;
    const m = MOVES[moveId];
    const kind = m?.fx ?? 'tackle';
    const c = col(TYPE_COLORS[m?.type ?? '노말'] ?? '#ffffff');
    const A = this.center(attacker), T = this.center(target);
    // 강한 공격기(위력 90+)는 기를 모으는 예비 동작 (자체 컷인이 있는 전설 고유기 제외)
    if (m?.category === 'atk' && m.power >= 90 && !['meteor', 'genesis', 'inferno', 'skylance', 'tectonic', 'worldtree', 'mooncharm', 'abyss', 'starstorm', 'auroranova', 'eclipsenova', 'aurorabeam', 'solarcataclysm', 'psychonova', 'biocataclysm', 'harmonysymphony', 'psyoverdrive', 'omegacannon'].includes(kind)) await this.v.charge(A, c, 360);
    const fn = (this as unknown as Record<string, (a: Spr, t: Spr, A: Pt, T: Pt, c: number) => Promise<void>>)[`fx_${kind}`];
    await (fn ? fn.call(this, attacker, target, A, T, c) : this.fx_tackle(attacker, target, A, T));
    // 능력 변화 기술은 화살표로 보여 줌
    if (m?.category.startsWith('buff')) this.arrows(attacker, true, 0xff7a3a);
    else if (m?.category.startsWith('debuff')) this.arrows(target, false, 0x3a8ad8);
  }

  // ── 노말 ──
  async fx_tackle(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_tackle');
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
      sfx.play('sk_slash');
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
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('sk_roar');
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
    sfx.play('sk_dash');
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
    sfx.play('sk_roll');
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
      sfx.play('sk_peck');
      await this.lunge(a, T, 0.4, 60);
      const p = { x: T.x + rnd(-8, 8), y: T.y + rnd(-8, 6) };
      this.impact(p, 0xffe58a, 0.6);
      this.v.flare(p.x, p.y, 0xffe58a, 0.7, 180);
    }
    await this.shudder(t, 2, 2);
  }
  async fx_puff(a: Spr) {
    sfx.play('sk_puff');
    const p = this.center(a);
    this.v.glow(p.x, p.y, 0xffd0e8, 1.6, 520, 0.6);
    this.v.ring(p.x, p.y, 0xffe0f0, 1.4, 520);
    await this.tw({ targets: a, scaleX: a.scaleX * 1.22, scaleY: a.scaleY * 1.22, duration: 220, yoyo: true, hold: 120, ease: 'Back.Out' });
  }
  /** 태초의 빛 (제네시스): 컷인 + 공중 부양 + 신성 마법진 · 7속성 구슬 수렴 + 창세의 거대 빛줄기 */
  async fx_genesis(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x1a0e3a, 0.92, 1800);
    await this.legendCutIn(a, '태초의 빛', 0xffe880, 0x24144a);
    // 1) 신성하게 공중으로 부양하며 황금 마법진 + 잔상 발산
    const fA = this.feet(a);
    this.v.ring(fA.x, fA.y, 0xffe880, 2.8, 920, 0.32);
    await this.tw({ targets: a, y: y0 - 18, scaleX: sx0 * 1.1, scaleY: sy0 * 1.1, duration: 300, ease: 'Cubic.Out' });
    this.afterimage(a, 0xfff4b0, 420, 1.14);
    const Ac = this.center(a);
    // 2) 일곱 속성 구슬이 주위를 빠르게 공전하며 중앙으로 수렴
    const orbCols = [0xff5252, 0x5fae4a, 0x3f8fc8, 0xe8642e, 0xd0a060, 0xd072ff, 0xffe066];
    const orbs = orbCols.map((oc) => this.orb(oc, 0.85));
    const st = { k: 0 };
    await this.tw({
      targets: st, k: 1, duration: 520, ease: 'Quad.In',
      onUpdate: () => orbs.forEach((o, i) => {
        const ang = st.k * Math.PI * 5.5 + (i / orbs.length) * Math.PI * 2;
        const rad = 32 * (1 - st.k * 0.88);
        o.setPosition(Ac.x + Math.cos(ang) * rad, Ac.y + Math.sin(ang) * rad * 0.65);
      }),
    });
    orbs.forEach((o) => o.destroy());
    // 3) 창세의 섬광 폭발 + 거대 빛줄기 발사
    sfx.play('sk_genesis');
    this.s.cameras.main.flash(300, 255, 250, 220);
    this.v.rays(Ac.x, Ac.y, 0xfff4c0, 16, 1.6, 760, 45);
    for (let i = 0; i < 4; i++) this.s.time.delayedCall(i * 95, () => this.v.ring(Ac.x, Ac.y, orbCols[i * 2 % orbCols.length], 2.8, 700, 1));
    await this.wait(150);
    const len = Phaser.Math.Distance.Between(Ac.x, Ac.y, T.x, T.y) / 64;
    const beam = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xfff8e0).setBlendMode(Phaser.BlendModes.ADD).setRotation(Phaser.Math.Angle.Between(Ac.x, Ac.y, T.x, T.y)).setScale(len * 1.15, 0.42).setDepth(32);
    const core = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setRotation(beam.rotation).setScale(len * 1.15, 0.18).setDepth(33);
    void this.tw({ targets: a, x: x0 + (A.x < T.x ? -6 : 6), duration: 120, yoyo: true });
    await this.tw({ targets: [beam, core], scaleY: '*=4.4', duration: 160, yoyo: true, hold: 260 });
    beam.destroy(); core.destroy();
    this.impact(T, 0xffe58a, 2.8);
    this.v.rays(T.x, T.y, 0xffe58a, 14, 1.4, 640);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 16, speed: [50, 140], life: [450, 750], scale: [0.32, 0], color: [0xffffff, 0xffe880, 0x9ef4ff, 0xffa8e8], rotate: true });
    this.shake(440, 15);
    await Promise.all([
      this.shudder(t, 4, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 260, ease: 'Sine.InOut' }),
    ]);
  }

  // ── 풀 ──
  async fx_leaves(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_leaves');
    void this.castSpin(a, 0x7ad05a, A.x < T.x ? 1 : -1);
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 8; i++) {
      const leaf = this.s.add.image(A.x, A.y, 'vfx_leaf').setTint(i % 2 ? 0x5fc84a : 0x9ae06a).setScale(0.5).setDepth(31);
      shots.push(this.projectile(leaf, { x: A.x, y: A.y + rnd(-6, 6) }, { x: T.x + rnd(-8, 8), y: T.y + rnd(-8, 8) }, 380, rnd(8, 22), Math.PI * 6, i * 45, { tex: 'vfx_dot', color: [0xc8ffa0], scale: [0.1, 0], life: 200, freq: 30 }));
    }
    await Promise.all(shots);
    this.impact(T, 0x5fc84a, 0.9);
    this.v.burst(T.x, T.y, { tex: 'vfx_leaf', count: 10, speed: [30, 70], life: [400, 700], scale: [0.45, 0.2], color: [0x7ad05a], add: false, gravity: 40, rotate: true });
    await this.hitReact(t, 0xc8ffa0);
  }
  async fx_whip(a: Spr, t: Spr, A: Pt, T: Pt) {
    for (let i = 0; i < 2; i++) {
      sfx.play('sk_whip');
      void this.castRecoil(a, T, 0x6ce058);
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
    sfx.play('sk_sunheal');
    void this.castRise(a, 0xffe58a);
    const p = this.center(a);
    for (let i = 0; i < 5; i++) {
      const ray = this.s.add.image(p.x + (i - 2) * 8, p.y - 60, 'vfx_streak').setTint(0xffe58a).setBlendMode(Phaser.BlendModes.ADD).setAngle(78).setScale(0.9, 0.6).setAlpha(0).setDepth(30);
      this.s.tweens.add({ targets: ray, alpha: 0.85, y: p.y - 30, duration: 300, delay: i * 60, yoyo: true, hold: 200, onComplete: () => ray.destroy() });
    }
    this.v.glow(p.x, p.y - 8, 0xffe58a, 1.8, 900, 0.5);
    await this.healSparkles(a, 0x9aff9a);
  }
  async fx_lightheal(a: Spr) {
    sfx.play('sk_lightheal');
    void this.castRise(a, 0xfff4b0);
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
  async fx_spore(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_spore');
    void this.castSpin(a, 0xb88ad8, 1);
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 10, speed: [10, 34], life: [500, 800], scale: [0.12, 0.4], alpha: [0.75, 0], color: [0xb88ad8], add: false, rotate: true, gravity: -12 });
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 6, speed: [8, 26], life: [500, 800], scale: [0.1, 0.32], alpha: [0.6, 0], color: [0x9ae06a], add: false, rotate: true, gravity: -12, delay: 80 });
    this.v.burst(T.x, T.y, { tex: 'vfx_dot', count: 16, speed: [20, 50], life: [400, 800], scale: [0.12, 0], color: [0xffe0ff, 0xb88ad8] });
    this.shake(120, 4);
    await this.wait(300);
    await this.hitReact(t, 0xd8a8ff);
  }
  async fx_powder(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_powder');
    void this.castSpin(a, 0xd8c8ff, -1);
    this.v.burst(T.x, T.y - 34, { tex: 'vfx_dot', count: 30, speed: [4, 14], angle: [70, 110], life: [700, 1000], scale: [0.12, 0.04], color: [0xffffff, 0xd8c8ff, 0xc8f0a0], gravity: 40, spread: 18, spreadY: 4 });
    await this.wait(600);
    await this.shudder(t, 1.5, 2);
  }

  // ── 물 ──
  async fx_bubbles(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_bubbles');
    void this.castRecoil(a, T, 0x9ad8ff);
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
    await this.hitReact(t, 0x9ad8ff, 2.5, 2);
  }
  async fx_jet(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_jet');
    void this.castRecoil(a, T, 0x5ab0e8);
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
    await this.hitReact(t, 0x9ad8ff);
  }
  async fx_shield(a: Spr) {
    sfx.play('sk_shield');
    void this.castRise(a, 0x6ac0ff);
    const p = this.center(a);
    const dome = this.s.add.ellipse(p.x, p.y, 40, 44, 0x6ac0ff, 0.18).setStrokeStyle(1.5, 0xe0f6ff, 0.95).setScale(0.3).setDepth(31);
    const glow = this.img(p.x, p.y, 'vfx_glow', 0x6ac0ff, 0.2).setAlpha(0.6);
    void this.tw({ targets: glow, scale: 0.8, duration: 260, ease: 'Back.Out' });
    await this.tw({ targets: dome, scale: 1, duration: 260, ease: 'Back.Out' });
    this.v.burst(p.x, p.y, { tex: 'vfx_star', count: 8, speed: [4, 12], life: [500, 800], scale: [0.18, 0], color: [0xe0f6ff], spread: 18, spreadY: 20, rotate: true });
    await this.tw({ targets: dome, alpha: 0.6, duration: 160, yoyo: true, repeat: 1 });
    this.fade(dome, 260); this.fade(glow, 260);
  }
  async fx_wave(a: Spr, t: Spr, A: Pt, T: Pt, _c: number, dark = false) {
    sfx.play('sk_wave');
    void this.castRise(a, dark ? 0x4a2a8a : 0x6ac0ff);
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

  // ── 불 ──
  async fx_fireball(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_fireball');
    void this.castRecoil(a, T, 0xff7a2a);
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
    await this.hitReact(t, 0xff9a3a);
  }
  async fx_flameslash(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_flameslash');
    void this.lunge(a, T, 0.35, 110);
    await this.wait(100);
    const g = this.s.add.graphics().setDepth(31).setBlendMode(Phaser.BlendModes.ADD);
    g.lineStyle(6, 0xe8642e, 0.85); g.beginPath(); g.arc(T.x - 8, T.y + 4, 18, -1.2, 0.6); g.strokePath();
    g.lineStyle(2.5, 0xfff4c0, 1); g.beginPath(); g.arc(T.x - 8, T.y + 4, 18, -1.2, 0.6); g.strokePath();
    this.fade(g, 320);
    for (let k = 0; k <= 4; k++) { const a_ = -1.2 + (1.8 * k) / 4; this.v.fire(T.x - 8 + Math.cos(a_) * 18, T.y + 4 + Math.sin(a_) * 18, 0.45, 3); }
    this.impact(T, 0xff7a2a, 1);
    await this.hitReact(t, 0xff8a3a);
  }
  async fx_heat(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_heat');
    void this.castRise(a, 0xff7a2a);
    this.tint(0xff7a2a, 0.25, 800);
    this.v.vignette(0xff5a1a, 0.7, 800);
    for (let k = 0; k < 3; k++) { this.flames({ x: T.x, y: T.y + 10 }, 7, 22); this.v.burst(T.x, T.y + 14, { tex: 'vfx_smoke', count: 3, speed: [10, 24], angle: [250, 290], life: 700, scale: [0.2, 0.45], alpha: [0.35, 0], color: [0xffb080], add: false, gravity: -20, spread: 20 }); await this.wait(140); }
    this.shake(200, 7);
    await this.hitReact(t, 0xff8838, 3.5, 4);
  }
  private flames(p: Pt, n: number, spread = 14) {
    this.v.fire(p.x, p.y, n / 6, spread);
  }

  // ── 땅 ──
  async fx_rocks(a: Spr, t: Spr, _A: Pt, T: Pt) {
    await this.castStomp(a, 0xc8a070);
    for (let i = 0; i < 4; i++) {
      const r = this.s.add.image(0, 0, 'vfx_shard').setTint(i % 2 ? 0x8a6a4a : 0xa8865a).setScale(rf(0.55, 0.8)).setDepth(31);
      const end = { x: T.x + rnd(-10, 10), y: T.y + rnd(-6, 8) };
      void this.projectile(r, { x: end.x + 20, y: T.y - 60 }, end, 300, 0, 3, i * 90, { tex: 'vfx_smoke', color: [0xb8a080], add: false, scale: [0.08, 0.16], alpha: [0.4, 0], life: 260, freq: 30 }).then(() => {
        sfx.play('sk_rocks');
        this.impact(end, 0xc8b090, 0.6);
        this.v.burst(end.x, end.y, { tex: 'vfx_shard', count: 5, speed: [30, 70], angle: [200, 340], life: [300, 500], scale: [0.3, 0.15], color: [0x9a805e], add: false, gravity: 300, rotate: true });
      });
    }
    await this.wait(620);
    this.v.smoke(T.x, T.y + 8, 0xb8a080, 5);
    this.shake(140, 5);
    await this.hitReact(t, 0xd8b888);
  }
  async fx_sand(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_sand');
    void this.castRecoil(a, T, 0xebd08e);
    this.v.burst(A.x, A.y, { tex: 'vfx_dot', count: 40, speed: [90, 150], angle: [deg(A, T) - 12, deg(A, T) + 12], life: [400, 600], scale: [0.12, 0.05], color: [0xebd08e, 0xc8a060], add: false, gravity: 30 });
    this.v.burst(A.x, A.y, { tex: 'vfx_smoke', count: 6, speed: [60, 100], angle: [deg(A, T) - 10, deg(A, T) + 10], life: [500, 700], scale: [0.12, 0.4], alpha: [0.5, 0], color: [0xd8b46e], add: false });
    await this.wait(560);
    await this.shudder(t, 2, 2);
  }
  async fx_quake(a: Spr, t: Spr, _A: Pt, T: Pt) {
    await this.castStomp(a, 0xd8b070);
    sfx.play('sk_quake');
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
  async fx_gust(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_gust');
    void this.castRecoil(a, T, 0xd8f4ff);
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
    await this.hitReact(t, 0xd8f4ff, 3, 3);
  }
  async fx_tornado(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_tornado');
    void this.castSpin(a, 0xd8f0ff, 1);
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
    await this.hitReact(t, 0xd8f4ff, 3, 3);
  }

  // ── 빛 ──
  async fx_flash(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_flash');
    void this.castRise(a, 0xfff4b0);
    this.s.cameras.main.flash(220, 255, 255, 230);
    this.v.flare(T.x, T.y, 0xffffff, 2.2, 420);
    this.v.rays(T.x, T.y, 0xfff4b0, 10, 1, 380, 15);
    this.impact(T, 0xfff4b0, 1);
    await this.hitReact(t, 0xfff8c8);
  }
  async fx_stars(a: Spr, t: Spr, _A: Pt, T: Pt, _c: number, n = 7, big = false) {
    sfx.play(big ? 'sk_starstorm' : 'sk_stars');
    if (!big) void this.castRise(a, 0xffe58a);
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
  async fx_starstorm(a: Spr, t: Spr, A: Pt, T: Pt, c: number) {
    // 별무리 고유기 (별빛 폭우): 컷인 + 밤하늘 성좌선 전개 + 유성 폭우 & 중앙 거대 혜성 강타!
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x0c0e3e, 0.92, 1700);
    await this.legendCutIn(a, '별빛 폭우', 0x7ef2ff, 0x10184a);
    await this.tw({ targets: a, y: y0 - 16, scaleX: sx0 * 1.12, scaleY: sy0 * 1.12, angle: -8, duration: 220, ease: 'Cubic.Out' });
    this.afterimage(a, 0x7ef2ff, 380, 1.16);
    // 하늘에 반짝이는 성좌선 그리기
    const g = this.s.add.graphics().setDepth(31).setBlendMode(Phaser.BlendModes.ADD);
    const pts = [[T.x - 42, 22], [T.x - 18, 12], [T.x + 8, 26], [T.x + 34, 14], [T.x + 14, 38]];
    g.lineStyle(1.4, 0x7ef2ff, 0.85);
    for (let i = 0; i < pts.length - 1; i++) g.lineBetween(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    for (const [sx, sy] of pts) this.v.flare(sx, sy, 0xffe880, 0.75, 520);
    this.fade(g, 760);
    this.v.ring(A.x, A.y - 16, 0xffe58a, 2.4, 520, 0.7);
    this.v.rays(A.x, A.y - 16, 0x7ef2ff, 12, 1.2, 480, 20);
    // 20발 별빛 폭우 + 마무리 거대 혜성 낙하
    await this.fx_stars(a, t, A, T, c, 20, true);
    const comet = this.orb(0x7ef2ff, 1.7);
    await this.projectile(comet as unknown as Movable, { x: T.x + 65, y: T.y - 88 }, T, 280, 0, 0, 0, {
      tex: 'vfx_star', color: [0xffffff, 0x7ef2ff, 0xffe880], scale: [0.34, 0.05], life: 260, freq: 8,
    });
    sfx.play('sk_meteor_hit');
    this.s.cameras.main.flash(200, 180, 240, 255);
    this.impact(T, 0x7ef2ff, 2.4);
    this.v.rays(T.x, T.y, 0xffe880, 12, 1.3, 520);
    this.shake(360, 13);
    await Promise.all([
      this.shudder(t, 4, 4),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, angle: 0, duration: 240, ease: 'Sine.InOut' }),
    ]);
  }
  /** 오로라 노바 (스텔라 고유기): 컷인 + 다색 오로라 커튼 + 6각 프리즘 별 결계 + 무지개 노바 폭발 */
  async fx_auroranova(a: Spr, t: Spr, _A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('cast');
    this.v.vignette(0x1a0c3e, 0.92, 1750);
    await this.legendCutIn(a, '오로라 노바', 0xff94e4, 0x26124e);
    // 1) 스텔라가 우아하게 도약하며 화면 전체에 3겹 오로라 비단 커튼 전개
    await this.tw({ targets: a, y: y0 - 16, scaleX: sx0 * 1.1, scaleY: sy0 * 1.1, duration: 240, ease: 'Cubic.Out' });
    this.afterimage(a, 0xff94e4, 420, 1.15);
    this.afterimage(a, 0x7ef2ff, 340, 1.08);
    sfx.play('sk_auroranova');
    const ribbonCols = [0x6ee8ff, 0xff8ce0, 0xb88cff];
    const g = this.s.add.graphics().setDepth(30).setBlendMode(Phaser.BlendModes.ADD);
    const st = { k: 0 };
    await this.tw({
      targets: st, k: 1, duration: 540, ease: 'Sine.InOut',
      onUpdate: () => {
        g.clear();
        ribbonCols.forEach((rc, r) => {
          g.lineStyle(5 - r, rc, 0.45 + Math.sin(st.k * Math.PI) * 0.4);
          g.beginPath();
          for (let i = 0; i <= 20; i++) {
            const u = i / 20;
            const rx = -10 + u * 260;
            const ry = 28 + r * 14 + Math.sin(u * 7 + st.k * 8 + r * 1.4) * 9;
            if (i === 0) g.moveTo(rx, ry); else g.lineTo(rx, ry);
          }
          g.strokePath();
        });
      },
    });
    // 2) 대상 주위에 6개 프리즘 별빛 결정이 육망성 결계로 수렴
    const pCols = [0x7ef2ff, 0xff94e4, 0xffe880, 0xb896ff, 0x7ef2ff, 0xff94e4];
    const prisms = pCols.map((pc) => this.orb(pc, 0.72));
    const st2 = { k: 0 };
    await this.tw({
      targets: st2, k: 1, duration: 420, ease: 'Cubic.In',
      onUpdate: () => {
        prisms.forEach((p, i) => {
          const ang = st2.k * Math.PI * 3.5 + (i / 6) * Math.PI * 2;
          const rad = 34 * (1 - st2.k * 0.9);
          p.setPosition(T.x + Math.cos(ang) * rad, T.y + Math.sin(ang) * rad * 0.75);
        });
      },
    });
    prisms.forEach((p) => p.destroy());
    this.fade(g, 380);
    // 3) 눈부신 오로라 노바 대폭발!
    sfx.play('sk_flash');
    this.s.cameras.main.flash(260, 255, 220, 255);
    this.v.rays(T.x, T.y, 0xff94e4, 14, 1.5, 620, 35);
    this.v.rays(T.x, T.y, 0x7ef2ff, 10, 1.3, 560, -25);
    for (let i = 0; i < 3; i++) this.s.time.delayedCall(i * 80, () => this.v.ring(T.x, T.y, ribbonCols[i], 2.2 + i * 0.7, 560, 0.8));
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 22, speed: [45, 140], life: [480, 820], scale: [0.34, 0], color: [0xffffff, 0xff94e4, 0x7ef2ff, 0xffe880], rotate: true });
    this.impact(T, 0xff94e4, 2.5);
    this.shake(380, 12);
    await Promise.all([
      this.shudder(t, 4, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 260, ease: 'Sine.InOut' }),
    ]);
  }
  async fx_meteor(a: Spr, t: Spr, _A: Pt, T: Pt) {
    void this.castRise(a, 0xffb03a);
    sfx.play('sk_meteor_fall');
    this.tint(0x14143a, 0.35, 900);
    this.v.vignette(0x0a0a2a, 0.8, 900);
    const rock = this.orb(0xff8a2a, 1.5);
    rock.add(this.s.add.image(0, 0, 'vfx_shard').setTint(0x5a3a2a).setScale(0.6));
    const from = { x: T.x + 70, y: T.y - 90 };
    await this.projectile(rock as unknown as Movable, from, T, 460, 0, 0, 0, { tex: 'vfx_flame', color: [0xfff4c0, 0xff8a2a, 0x8a2a0a], scale: [0.4, 0.05], life: [220, 380], speed: [6, 20], freq: 8 });
    sfx.play('sk_meteor_hit');
    this.s.cameras.main.flash(180, 255, 220, 160);
    this.shake(320, 14);
    this.impact(T, 0xffb03a, 2);
    this.v.rays(T.x, T.y, 0xffb03a, 10, 1.3, 500);
    this.flames(T, 9, 18);
    this.v.smoke(T.x, T.y, 0x4a3a34, 8, 1.3);
    await this.shudder(t, 4, 4);
  }

  // ── 전기 ──
  /** 하늘에서 to 로 떨어지는 지그재그 번개 한 줄기 (굵은 색 빛 + 흰 심 + 곁가지) */
  private bolt(to: Pt, w = 1, ms = 260) {
    const pts: Pt[] = [{ x: to.x + rnd(-14, 14), y: to.y - 100 }];
    for (let i = 1; i < 8; i++) pts.push({ x: to.x + (pts[0].x - to.x) * (1 - i / 8) + rnd(-8, 8), y: to.y - 100 + (100 * i) / 8 });
    pts.push(to);
    const g = this.s.add.graphics().setDepth(33);
    const line = (width: number, c: number, al: number) => {
      g.lineStyle(width * w, c, al);
      for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    };
    line(6, 0xffc81e, 0.4); line(3, 0xffe24a, 1); line(1.2, 0xffffff, 1);
    for (const i of [3, 5]) { g.lineStyle(1.2 * w, 0xffe24a, 0.9); g.lineBetween(pts[i].x, pts[i].y, pts[i].x + rnd(8, 16) * (i % 2 ? 1 : -1), pts[i].y + rnd(8, 14)); }
    this.s.tweens.add({ targets: g, alpha: 0.35, duration: 45, yoyo: true, onComplete: () => this.fade(g, ms) });
  }
  /** 몸에 감전된 듯 튀는 잔전기 */
  private sparks(p: Pt, n = 6) {
    for (let i = 0; i < n; i++) this.s.time.delayedCall(i * 55, () => {
      const g = this.s.add.graphics().setDepth(33).lineStyle(1.3, i % 2 ? 0xffffff : 0xffe24a, 1);
      let x = p.x + rnd(-18, 18), y = p.y + rnd(-16, 14);
      for (let k = 0; k < 3; k++) { const nx = x + rnd(-7, 7), ny = y + rnd(-7, 7); g.lineBetween(x, y, nx, ny); x = nx; y = ny; }
      this.fade(g, 130);
    });
  }
  /** 백만볼트: 몸에 전기를 모았다가 큰 벼락 한 방 + 감전 */
  async fx_thunderbolt(a: Spr, t: Spr, A: Pt, T: Pt) {
    this.v.vignette(0x1c1a30, 0.8, 1000);
    this.sparks(A, 6);
    await this.v.charge(A, 0xffe24a, 340);
    this.afterimage(a, 0xffe24a, 260, 1.08);
    sfx.play('sk_thunderbolt');
    this.bolt(T, 1.5, 320);
    this.s.cameras.main.flash(130, 255, 250, 200);
    this.impact(T, 0xffe24a, 1.8);
    this.v.ring(T.x, T.y + 12, 0xffe24a, 2.4, 420, 0.35);
    this.shake(260, 10);
    this.sparks(T, 8);
    await this.shudder(t, 3, 5);
    await this.wait(120);
  }
  /** 번개폭풍: 먹구름이 몰려와 벼락이 여러 번 떨어짐 */
  async fx_voltstorm(a: Spr, t: Spr, _A: Pt, T: Pt) {
    void this.castRise(a, 0xffe24a);
    this.v.vignette(0x14142a, 0.9, 1700);
    this.tint(0x101024, 0.4, 1700);
    sfx.play('sk_tornado');
    const top = this.s.cameras.main.worldView.top;   // 화면 맨 위에 걸리는 먹구름
    for (let i = 0; i < 7; i++) {
      const x = T.x - 42 + i * 14, side = i % 2 ? 1 : -1;
      const cloud = this.s.add.image(x + side * 50, top + 12 + rnd(-4, 5), 'vfx_smoke').setTint(i % 2 ? 0x3c3c58 : 0x55557a).setScale(rf(0.6, 0.85)).setAlpha(0).setDepth(32);
      this.s.tweens.add({ targets: cloud, x, alpha: 0.95, duration: 340, ease: 'Sine.Out', onComplete: () => this.s.tweens.add({ targets: cloud, x: x + side * 6, duration: 850, onComplete: () => this.fade(cloud, 280) }) });
    }
    await this.wait(380);
    for (const dx of [-24, 20, -8, 12]) {
      sfx.play('sk_thunder');
      const p = { x: T.x + dx, y: T.y + rnd(2, 12) };
      this.bolt(p, 1, 200);
      this.impact(p, 0xffe24a, 0.7);
      this.shake(100, 6);
      await this.wait(130);
    }
    await this.wait(90);
    sfx.play('sk_thunder');
    this.bolt(T, 2, 340);
    this.bolt({ x: T.x + 3, y: T.y }, 1.2, 280);
    this.s.cameras.main.flash(170, 255, 250, 210);
    this.impact(T, 0xffe24a, 2.2);
    this.v.ring(T.x, T.y + 12, 0xfff4b0, 3, 480, 0.35);
    this.shake(340, 13);
    this.sparks(T, 8);
    await this.shudder(t, 4, 5);
  }

  // ── 강철 ──
  /** 유성철권: 하늘로 뛰어올라 강철 주먹이 유성처럼 내리꽂힘 */
  async fx_meteormash(a: Spr, t: Spr, _A: Pt, T: Pt) {
    const y0 = a.y;
    sfx.play('sk_dash');
    this.v.vignette(0x141a2a, 0.75, 1000);
    this.afterimage(a, 0xc8dcf0, 300, 1.05);
    await this.tw({ targets: a, y: y0 - 22, duration: 180, ease: 'Quad.Out' });
    sfx.play('sk_meteor_fall');
    // 주먹: 손목 보호대 + 손등 + 손가락 넷 + 엄지 (떨어지는 방향이 손가락 쪽)
    const from = { x: T.x - (T.x > a.x ? 62 : -62), y: T.y - 84 };
    const g = this.s.add.graphics();
    g.fillStyle(0x2c3444).fillRoundedRect(-23, -10, 10, 20, 2).fillRoundedRect(-15, -13, 32, 26, 5);
    g.fillStyle(0x7488a4).fillRect(-21, -8, 6, 16);
    g.fillStyle(0xa8bacf).fillRoundedRect(-13, -11, 18, 22, 3);
    for (let i = 0; i < 4; i++) g.fillStyle(i ? 0xc4d4e4 : 0xf2f8ff).fillRoundedRect(4, -11 + i * 5.6, 11, 4.8, 1.5);
    g.fillStyle(0xe2ecf6).fillRoundedRect(-7, 3, 13, 5, 2);
    g.fillStyle(0xffffff).fillRect(-11, -9, 11, 2);
    const fist = this.s.add.container(from.x, from.y, [
      this.s.add.image(0, 0, 'vfx_glow').setTint(0x8ac4ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.95), g,
    ]).setRotation(Phaser.Math.Angle.Between(from.x, from.y, T.x, T.y)).setDepth(33);
    await this.projectile(fist as unknown as Movable, from, T, 340, 0, 0, 0, { tex: 'vfx_star', color: [0xffffff, 0x9ad0ff, 0xffd870], scale: [0.32, 0.04], life: [240, 400], speed: [6, 24], freq: 8 });
    sfx.play('sk_meteormash');
    this.s.cameras.main.flash(140, 225, 238, 255);
    this.impact(T, 0xc8e0ff, 2);
    this.v.rays(T.x, T.y, 0xeaf4ff, 12, 1.2, 460);
    this.v.burst(T.x, T.y, { tex: 'vfx_shard', count: 14, speed: [50, 120], life: [380, 640], scale: [0.45, 0.15], color: [0xe8f0f8, 0x8a9cb4], add: false, gravity: 130, rotate: true });
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 8, speed: [40, 90], life: 520, scale: [0.3, 0], color: [0xffe88a, 0xffffff], rotate: true });
    this.shake(300, 13);
    await Promise.all([this.shudder(t, 4, 4), this.tw({ targets: a, y: y0, duration: 220, ease: 'Quad.In' })]);
  }

  // ── 능력 · 공간 변화 ──
  /** 트릭룸: 보랏빛 격자 방이 전장을 감싸고 시계가 거꾸로 돌며 공간이 뒤틀림 (피해 없음 — 상대를 때리지 않음) */
  async fx_trickroom(a: Spr) {
    const cam = this.s.cameras.main, cx = cam.midPoint.x, cy = cam.midPoint.y;
    sfx.play('sk_trickroom');
    this.afterimage(a, 0xd08aff, 420, 1.1);
    const veil = this.s.add.rectangle(cx, cy, 400, 260, 0x2a0f52, 1).setAlpha(0).setDepth(28);
    void this.tw({ targets: veil, alpha: 0.6, duration: 240 });
    const room = this.s.add.graphics().setDepth(30);
    const W = 116, H = 66;   // 앞쪽 방 틀의 반너비 · 반높이
    const draw = (k: number, twist: number) => {
      room.clear();
      const at = (u: number, v: number, z: number): Pt => {   // z 0 = 앞, 1 = 안쪽 벽 (깊을수록 더 비틀림)
        const s = k * (1 - z * 0.62), r = twist * z, x = u * W * s, y = v * H * s;
        return { x: cx + x * Math.cos(r) - y * Math.sin(r), y: cy + x * Math.sin(r) + y * Math.cos(r) };
      };
      const seg = (p: Pt, q: Pt) => room.lineBetween(p.x, p.y, q.x, q.y);
      for (let i = 0; i <= 5; i++) {   // 안쪽 틀 → 앞쪽 틀
        const z = 1 - i / 5, c = [at(-1, -1, z), at(1, -1, z), at(1, 1, z), at(-1, 1, z)];
        room.lineStyle(i === 5 || i === 0 ? 1.8 : 1, i % 2 ? 0xff9cf0 : 0xc89cff, 0.95);
        c.forEach((p, j) => seg(p, c[(j + 1) % 4]));
      }
      room.lineStyle(0.9, 0xb48aff, 0.8);
      for (let i = 0; i <= 6; i++) {
        const u = -1 + i / 3;
        for (const [x, y] of [[u, -1], [u, 1], [-1, u], [1, u]]) for (let j = 0; j < 4; j++) seg(at(x, y, j / 4), at(x, y, (j + 1) / 4));
        seg(at(u, -1, 1), at(u, 1, 1)); seg(at(-1, u, 1), at(1, u, 1));
      }
    };
    const st = { k: 0.05, tw: 0 };
    await this.tw({ targets: st, k: 1, duration: 380, ease: 'Back.Out', onUpdate: () => draw(st.k, st.tw) });
    // 거꾸로 도는 시계
    const face = this.s.add.graphics().setPosition(cx, cy).setDepth(31);
    face.fillStyle(0x1c0a3c, 0.85).fillCircle(0, 0, 19).lineStyle(1.8, 0xffe08a, 1).strokeCircle(0, 0, 19);
    for (let i = 0; i < 12; i++) { const r = (i * Math.PI) / 6; face.lineBetween(Math.cos(r) * 15, Math.sin(r) * 15, Math.cos(r) * 17.5, Math.sin(r) * 17.5); }
    const hand = (len: number, w: number, ang: number) => this.s.add.rectangle(cx, cy, w, len, 0xffffff).setOrigin(0.5, 1).setAngle(ang).setDepth(32);
    const long = hand(14, 1.5, 0), short = hand(9, 2.2, 120);
    this.v.ring(cx, cy, 0xd08aff, 3.4, 620, 0.7);
    this.v.burst(cx, cy, { tex: 'vfx_star', count: 16, speed: [20, 70], life: [600, 1000], scale: [0.24, 0], color: [0xffffff, 0xe0a8ff], spread: 60, spreadY: 34, rotate: true });
    await Promise.all([
      this.tw({ targets: st, tw: -0.9, duration: 780, ease: 'Sine.InOut', onUpdate: () => draw(st.k, st.tw) }),
      this.tw({ targets: long, angle: -1080, duration: 780, ease: 'Sine.InOut' }),
      this.tw({ targets: short, angle: 120 - 270, duration: 780, ease: 'Sine.InOut' }),
    ]);
    cam.flash(160, 190, 130, 255);
    this.v.ring(cx, cy, 0xffc8ff, 4.2, 520, 0.6);
    for (const o of [room, face, long, short, veil]) this.fade(o, 280);
    await this.wait(240);
  }
  /** 용의춤: 용의 기운 두 줄기가 몸을 휘감아 오르고, 몸을 흔들며 춤춤 (자기 강화 — 상대를 때리지 않음) */
  async fx_dragondance(a: Spr) {
    const f = this.feet(a), p = this.center(a), x0 = a.x, y0 = a.y, ang0 = a.angle;
    sfx.play('sk_dragondance');
    this.v.vignette(0x1a1048, 0.7, 1100);
    this.v.ring(f.x, f.y, 0x8a6aff, 2.2, 520, 0.35);
    const tall = Math.max(40, f.y - p.y + 26);
    const spiral = [0, Math.PI].map((phase, i) => {
      const c = i ? 0xff5a2a : 0x5a48ff;
      const head = this.orb(c, 0.75);
      const stop = this.v.trail(head, { tex: 'vfx_dot', color: [c], scale: [0.42, 0.05], alpha: [0.9, 0], life: [300, 420], freq: 9, add: false });
      return this.tw({ targets: { k: 0 }, k: 1, duration: 860, ease: 'Sine.InOut', onUpdate: (tw: Phaser.Tweens.Tween) => {
        const k = tw.progress, r = phase + k * Math.PI * 5;
        head.setPosition(f.x + Math.cos(r) * (24 - k * 8), f.y - k * tall + Math.sin(r) * 5).setDepth(Math.sin(r) > 0 ? 31 : a.depth - 1);
      }, onComplete: () => { stop(); head.destroy(); } });
    });
    const dance = (async () => {
      for (const d of [-1, 1, -1, 1]) { this.afterimage(a, d > 0 ? 0xff7a5a : 0x7a6aff, 260, 1.04); await this.tw({ targets: a, x: x0 + d * 5, y: y0 - 4, angle: ang0 + d * 7, duration: 105, yoyo: true, ease: 'Sine.InOut' }); }
      a.setPosition(x0, y0).setAngle(ang0);
    })();
    await Promise.all([...spiral, dance]);
    this.v.flare(p.x, p.y, 0xc8b8ff, 1.8, 380);
    this.v.rays(p.x, p.y, 0x9a7aff, 10, 1, 420);
    this.shake(140, 4);
    await this.wait(120);
  }

  // ── 전설 전용 기술 (고유 모션 + 시네마틱 연출) ──
  /** 심해의 해일 (해랑): 컷인 + 해룡 비상 + 심해 거대 해일 강타 & 이중 해수 간헐천 폭발 */
  async fx_abyss(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x062048, 0.92, 1750);
    await this.legendCutIn(a, '심해의 해일', 0x6ef0ff, 0x08224c);
    // 1) 해룡이 소용돌이치며 솟아오름 (잔상 2회)
    await this.tw({ targets: a, y: y0 - 16, angle: -10, scaleX: sx0 * 1.12, scaleY: sy0 * 1.12, duration: 240, ease: 'Cubic.Out' });
    this.afterimage(a, 0x6ef0ff, 380, 1.16);
    this.v.ring(A.x, A.y - 14, 0x6ef0ff, 2.5, 520, 0.45);
    this.v.burst(A.x, A.y - 10, { tex: 'vfx_dot', count: 28, speed: [40, 110], life: [420, 680], scale: [0.22, 0], color: [0xffffff, 0x6ef0ff, 0x1e88e5] });
    await this.wait(140);
    // 2) 앞으로 급강하하며 거대 심해 해일 파도 발사
    sfx.play('sk_abyss');
    void this.tw({ targets: a, x: x0 + (T.x - x0) * 0.28, y: y0 - 4, angle: 8, duration: 180, ease: 'Quad.In' });
    this.afterimage(a, 0x3ab4e0, 320, 1.1);
    const wave = this.s.add.container(A.x, A.y, [
      this.s.add.image(0, 0, 'vfx_glow').setTint(0x1565c0).setBlendMode(Phaser.BlendModes.ADD).setScale(0.95, 0.65),
      this.s.add.image(4, -8, 'vfx_streak').setTint(0x6ef0ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.85, 0.65),
      this.s.add.image(8, -12, 'vfx_streak').setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.65, 0.3),
    ]).setDepth(32);
    await this.projectile(wave as unknown as Movable, { x: A.x, y: A.y - 6 }, T, 340, 16, 0, 0, {
      tex: 'vfx_drop', color: [0xffffff, 0x6ef0ff, 0x2684d4], scale: [0.34, 0.1], life: 360, speed: [25, 70], freq: 10,
    });
    // 3) 심해 소용돌이 + 이중 물기둥 간헐천 폭출!
    sfx.play('sk_wave');
    const f = this.feet(t);
    const geyser = this.s.add.image(f.x, f.y + 4, 'vfx_glow').setOrigin(0.5, 0.92).setTint(0x4ee8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5, 0.1).setDepth(31);
    void this.tw({ targets: geyser, scaleY: 2.5, duration: 220, ease: 'Cubic.Out', onComplete: () => this.fade(geyser, 340) });
    this.s.cameras.main.flash(200, 140, 235, 255);
    for (let i = 0; i < 4; i++) this.s.time.delayedCall(i * 75, () => this.v.ring(T.x, T.y + 8, 0x6ef0ff, 2.2 + i * 0.6, 540, 0.35));
    this.v.burst(T.x, T.y, { tex: 'vfx_drop', count: 38, speed: [60, 160], angle: [200, 340], life: [500, 820], scale: [0.42, 0.12], color: [0xffffff, 0x6ef0ff, 0x1976d2], gravity: 180 });
    this.impact(T, 0x6ef0ff, 2.5);
    this.shake(440, 13);
    await Promise.all([
      this.shudder(t, 4, 5),
      this.tw({ targets: a, x: x0, y: y0, angle: 0, scaleX: sx0, scaleY: sy0, duration: 260, ease: 'Sine.InOut' }),
    ]);
  }
  /** 업화 (화륜): 컷인 + 태양 코로나 비상 + 화염 급강하로 삼중 화산 불기둥 폭발 */
  async fx_inferno(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0xff3a0a, 0.92, 1800);
    await this.legendCutIn(a, '업화', 0xffaa30, 0x4a1006);
    // 1) 화륜 공중 비상 + 태양 코로나 발산
    await this.tw({ targets: a, y: y0 - 20, scaleX: sx0 * 1.14, scaleY: sy0 * 1.14, angle: -8, duration: 240, ease: 'Cubic.Out' });
    this.afterimage(a, 0xff9a2a, 420, 1.2);
    this.v.rays(A.x, A.y - 18, 0xffc840, 12, 1.2, 520, 30);
    sfx.play('sk_fireball');
    await this.v.charge({ x: A.x, y: A.y - 18 }, 0xff6a1a, 280);
    this.tint(0x8a1a00, 0.28, 1200);
    // 2) 날개를 내리치며 화염 급강하 모션 → 삼중 화산 불기둥 폭출
    void this.tw({ targets: a, y: y0 + 2, angle: 6, scaleX: sx0 * 1.05, scaleY: sy0 * 0.95, duration: 150, ease: 'Quad.In' });
    this.afterimage(a, 0xffd040, 320, 1.12);
    const f = this.feet(t);
    this.v.ring(f.x, f.y, 0xff7a2a, 2.6, 520, 0.3);
    const pillars: Phaser.GameObjects.Image[] = [];
    for (const [dx, sy] of [[-18, 2.0], [0, 2.8], [18, 2.1]] as const) {
      const p1 = this.s.add.image(f.x + dx, f.y + 4, 'vfx_glow').setOrigin(0.5, 0.92).setTint(0xff5a12).setBlendMode(Phaser.BlendModes.ADD).setScale(dx === 0 ? 0.52 : 0.34, 0.1).setDepth(30);
      const p2 = this.s.add.image(f.x + dx, f.y + 4, 'vfx_glow').setOrigin(0.5, 0.92).setTint(0xfff4b0).setBlendMode(Phaser.BlendModes.ADD).setScale(dx === 0 ? 0.22 : 0.14, 0.1).setDepth(31);
      pillars.push(p1, p2);
      void this.tw({ targets: [p1, p2], scaleY: sy, duration: 240, delay: Math.abs(dx) * 4, ease: 'Cubic.Out' });
    }
    sfx.play('sk_inferno');
    this.s.cameras.main.flash(200, 255, 190, 110);
    for (let k = 0; k < 6; k++) { this.v.fire(f.x + rnd(-12, 12), f.y - k * 8, 1.25, 14); await this.wait(65); }
    this.shake(520, 14);
    this.v.burst(f.x, f.y - 20, { tex: 'vfx_dot', count: 44, speed: [60, 160], angle: [210, 330], life: [500, 900], scale: [0.2, 0], color: [0xfff4c0, 0xffaa28, 0xff420a], gravity: 60 });
    this.impact(T, 0xff7a2a, 2.5);
    pillars.forEach((p) => this.fade(p, 380));
    this.v.smoke(f.x, f.y - 30, 0x3a2a24, 10, 1.5);
    await Promise.all([
      this.shudder(t, 4, 5),
      this.tw({ targets: a, x: x0, y: y0, angle: 0, scaleX: sx0, scaleY: sy0, duration: 240, ease: 'Sine.InOut' }),
    ]);
  }
  /** 천공창 (휘람): 컷인 + 초음속 수직 비상 + 뇌전 낙뢰 & 거대 천공창 급강하 강타 */
  async fx_skylance(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('sk_dash');
    this.v.vignette(0x0a264a, 0.88, 1600);
    await this.legendCutIn(a, '천공창', 0x9ce8ff, 0x0c2444);
    // 1) 음속 링을 남기며 하늘 높이 수직 비상
    this.v.ring(A.x, A.y + 8, 0x9adcff, 2.4, 420, 0.35);
    this.v.burst(A.x, A.y + 10, { tex: 'vfx_streak', count: 18, speed: [95, 170], angle: [262, 278], life: 320, scale: [0.3, 0.05], rotate: [262, 278], color: [0xe0f6ff] });
    this.afterimage(a, 0xb6ecff, 340, 1.08);
    await this.tw({ targets: a, y: y0 - 78, alpha: 0.15, angle: -15, duration: 220, ease: 'Quad.In' });
    // 2) 하늘을 가르는 황금 픽셀 번개 2줄기 선행 낙뢰!
    const bolt = this.s.add.graphics().setDepth(32).setBlendMode(Phaser.BlendModes.ADD);
    for (const bx of [T.x - 16, T.x + 16]) {
      bolt.lineStyle(2.4, 0xffe458, 0.95);
      let px = bx + 12, py = 0;
      for (let s = 1; s <= 6; s++) {
        const nx = bx + rnd(-7, 7), ny = (T.y * s) / 6;
        bolt.lineBetween(px, py, nx, ny); px = nx; py = ny;
      }
    }
    this.fade(bolt, 320);
    await this.wait(110);
    // 3) 거대 천공창이 내리꽂힘
    const from = { x: T.x + 28, y: T.y - 115 };
    const rot = Phaser.Math.Angle.Between(from.x, from.y, T.x, T.y);
    const lance = this.s.add.container(from.x, from.y, [
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(1, 0.5).setTint(0x7ac8ff).setBlendMode(Phaser.BlendModes.ADD).setScale(1.15, 1.1),
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(1, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(1.0, 0.44),
      this.s.add.image(0, 0, 'vfx_glow').setTint(0xffe458).setBlendMode(Phaser.BlendModes.ADD).setScale(0.38),
    ]).setRotation(rot).setDepth(33);
    await this.projectile(lance as unknown as Movable, from, T, 210, 0, 0, 0, { tex: 'vfx_dot', color: [0xffffff, 0x7ac8ff, 0xffe458], scale: [0.18, 0], life: 280, speed: [12, 34], freq: 8 });
    sfx.play('sk_skylance');
    this.s.cameras.main.flash(180, 220, 245, 255);
    this.impact(T, 0x9adcff, 2.5);
    for (let i = 0; i < 4; i++) this.s.time.delayedCall(i * 80, () => this.v.ring(T.x, T.y + 10, i % 2 ? 0xffe458 : 0xbfe6ff, 2 + i * 0.65, 520, 0.35));
    this.v.burst(T.x, T.y, { tex: 'vfx_streak', count: 22, speed: [110, 195], life: 380, scale: [0.28, 0.05], rotate: true, color: [0xe0f6ff, 0xffe458] });
    this.shake(380, 13);
    a.setPosition(x0, y0 - 52).setAlpha(1).setAngle(10);
    await Promise.all([
      this.shudder(t, 4, 4),
      this.tw({ targets: a, x: x0, y: y0, angle: 0, scaleX: sx0, scaleY: sy0, duration: 260, ease: 'Back.Out' }),
    ]);
  }
  /** 요정바람 (나린): 꽃잎 · 반짝이가 섞인 분홍 바람 */
  async fx_fairywind(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_fairywind');
    void this.castSpin(a, 0xffb0d8, 1);
    const d = deg(A, T);
    this.v.burst(A.x, A.y, { tex: 'vfx_petal', count: 18, speed: [90, 150], angle: [d - 10, d + 10], life: [450, 650], scale: [0.45, 0.25], color: [0xffb0d8, 0xffe0f0], add: false, rotate: true, spread: 4, spreadY: 10 });
    this.v.burst(A.x, A.y, { tex: 'vfx_dot', count: 24, speed: [90, 160], angle: [d - 12, d + 12], life: [400, 600], scale: [0.14, 0], color: [0xffffff, 0xff9ccc], spread: 4, spreadY: 10 });
    this.v.burst(A.x, A.y, { tex: 'vfx_streak', count: 8, speed: [140, 200], angle: [d - 6, d + 6], life: 320, scale: [0.25, 0.08], rotate: [d - 6, d + 6], color: [0xffc0e0] });
    await this.wait(420);
    this.impact(T, 0xff9ccc, 1);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 6, speed: [20, 50], life: 500, scale: [0.2, 0], color: [0xffe0f2], rotate: true });
    await this.shudder(t, 2, 3);
  }
  /** 달빛매혹 (나린): 컷인 + 우아한 8자 요정 비행 + 거대 달빛 소환 & 벚꽃 별빛 폭풍 광선 */
  async fx_mooncharm(a: Spr, t: Spr, _A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('cast');
    this.tint(0x14143a, 0.42, 1650);
    this.v.vignette(0x1e0a3e, 0.92, 1750);
    await this.legendCutIn(a, '달빛매혹', 0xffb8e6, 0x2c0e3e);
    const dance = { k: 0 };
    let lastGhost = 0;
    await this.tw({
      targets: dance, k: 1, duration: 380, ease: 'Sine.InOut',
      onUpdate: () => {
        a.setPosition(x0 + Math.sin(dance.k * Math.PI * 2) * 10, y0 - dance.k * 16);
        a.setAngle(Math.sin(dance.k * Math.PI * 2) * 10);
        if (dance.k - lastGhost > 0.24) { lastGhost = dance.k; this.afterimage(a, 0xffb0e0, 340, 1.1); }
      },
    });
    const mx = T.x - 4, my = T.y - 62;
    const moon = this.img(mx, my, 'vfx_glow', 0xfff2c8, 0.05).setAlpha(0);
    const halo = this.img(mx, my, 'vfx_ring', 0xffc0e8, 0.05).setAlpha(0);
    await this.tw({ targets: [moon, halo], scale: 0.65, alpha: 1, duration: 360, ease: 'Back.Out' });
    this.v.rays(mx, my, 0xffe0f0, 12, 0.95, 560, 28);
    sfx.play('sk_mooncharm');
    const beam = this.s.add.image(T.x, my, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffd0ec).setBlendMode(Phaser.BlendModes.ADD).setAngle(90).setScale((T.y - my) / 64 * 1.15, 0.12).setDepth(32);
    const core = this.s.add.image(T.x, my, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAngle(90).setScale((T.y - my) / 64 * 1.15, 0.05).setDepth(33);
    await this.tw({ targets: [beam, core], scaleY: '*=7.5', duration: 150, yoyo: true, hold: 210 });
    beam.destroy(); core.destroy();
    this.s.cameras.main.flash(180, 255, 220, 245);
    this.impact(T, 0xff9ccc, 2.3);
    this.v.burst(T.x, T.y, { tex: 'vfx_petal', count: 24, speed: [45, 110], life: [520, 860], scale: [0.46, 0.22], color: [0xffb0d8, 0xffe4f5], add: false, gravity: 45, rotate: true });
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 14, speed: [30, 90], life: [480, 760], scale: [0.28, 0], color: [0xfff0a0, 0xffb8e6], rotate: true });
    this.fade(moon, 320); this.fade(halo, 320, { scale: 1.0 });
    this.shake(320, 11);
    await Promise.all([
      this.shudder(t, 3, 4),
      this.tw({ targets: a, x: x0, y: y0, angle: 0, scaleX: sx0, scaleY: sy0, duration: 240, ease: 'Sine.InOut' }),
    ]);
  }
  /** 요정의 춤 (나린): 꽃잎과 함께 공중 선회 춤 */
  async fx_fairydance(a: Spr) {
    const x0 = a.x, y0 = a.y;
    sfx.play('sk_fairydance');
    const p = this.center(a);
    const petals = Array.from({ length: 8 }, (_, i) => this.s.add.image(p.x, p.y, 'vfx_petal').setTint(i % 2 ? 0xffb0d8 : 0xffe0f2).setScale(0.45).setDepth(31));
    const st = { k: 0 };
    let lastG = 0;
    await this.tw({ targets: st, k: 1, duration: 760, ease: 'Sine.InOut', onUpdate: () => {
      a.setPosition(x0 + Math.sin(st.k * Math.PI * 2) * 8, y0 - Math.sin(st.k * Math.PI) * 10);
      a.setAngle(Math.sin(st.k * Math.PI * 2) * 8);
      if (st.k - lastG > 0.25) { lastG = st.k; this.afterimage(a, 0xffc0e8, 280, 1.05); }
      petals.forEach((pt, i) => {
        const ang = st.k * Math.PI * 4 + (i / petals.length) * Math.PI * 2, r = 22 - st.k * 6;
        pt.setPosition(p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r * 0.45 - st.k * 10).setRotation(ang);
      });
    } });
    a.setPosition(x0, y0).setAngle(0);
    petals.forEach((pt) => this.fade(pt, 220, { scale: 0.1 }));
    this.v.glow(p.x, p.y, 0xff9ccc, 1.6, 500, 0.7);
    this.v.burst(p.x, p.y, { tex: 'vfx_star', count: 10, speed: [20, 50], life: [400, 700], scale: [0.2, 0], color: [0xffe0f2], rotate: true });
  }
  /** 대지가르기 (반석): 컷인 + 산악 거신 발구르기 + 마그마 대지 균열 & 5연 호박 수정 바위기둥 폭출 */
  async fx_tectonic(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x3a1c06, 0.88, 1750);
    await this.legendCutIn(a, '대지가르기', 0xffcc48, 0x3a2008);
    await this.v.charge(A, 0xd0a060, 260);
    // 1) 묵직하게 몸을 일으켰다 공중 정지 후 강하게 내려찍기!
    await this.tw({ targets: a, y: y0 - 15, scaleX: sx0 * 1.09, scaleY: sy0 * 1.09, duration: 220, ease: 'Quad.Out' });
    this.afterimage(a, 0xffc850, 340, 1.14);
    await this.wait(80);
    await this.tw({ targets: a, y: y0 + 2, scaleX: sx0 * 1.18, scaleY: sy0 * 0.84, duration: 95, ease: 'Quad.In' });
    sfx.play('sk_tectonic');
    this.shake(960, 16);
    const fA = this.feet(a);
    this.v.ring(fA.x, fA.y, 0xffc850, 2.6, 460, 0.35);
    void this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 220, ease: 'Back.Out' });
    const f = this.feet(t), g = this.s.add.graphics().setDepth(28);
    // 공격자 발밑에서 대상까지 갈라지는 마그마 균열
    const crack = this.s.add.graphics().setDepth(28);
    crack.lineStyle(3.2, 0x2a1408, 1);
    let px = A.x, py = fA.y;
    const pts: [number, number][] = [[px, py]];
    for (let i = 1; i <= 9; i++) {
      const nx = A.x + ((f.x - A.x) * i) / 9 + rnd(-4, 4), ny = py + ((f.y - py) * i) / 9 + rnd(-2, 2);
      crack.lineBetween(px, py, nx, ny); px = nx; py = ny; pts.push([px, py]);
    }
    crack.lineStyle(1.4, 0xffcc48, 0.95);
    for (let i = 0; i < pts.length - 1; i++) crack.lineBetween(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    this.fade(crack, 1300);
    await this.wait(160);
    // 5연 암석 + 호박 수정 기둥 솟구침!
    const spires = [[-22, 26], [-11, 38], [0, 50], [11, 40], [22, 28]] as const;
    const st = { k: 0 };
    sfx.play('sk_rocks');
    this.s.cameras.main.flash(180, 255, 215, 130);
    await this.tw({ targets: st, k: 1, duration: 230, ease: 'Back.Out', onUpdate: () => {
      g.clear();
      for (const [dx, h] of spires) {
        const hh = h * st.k, x = f.x + dx;
        g.fillStyle(0x524034, 1); g.fillTriangle(x - 7, f.y + 2, x + 7, f.y + 2, x + 1, f.y + 2 - hh);
        g.fillStyle(0x8e7258, 1); g.fillTriangle(x - 7, f.y + 2, x + 1, f.y + 2 - hh, x - 1, f.y + 2);
        g.fillStyle(0xffd048, 0.95); g.fillTriangle(x - 1.5, f.y + 2 - hh * 0.55, x + 2.5, f.y + 2 - hh * 0.55, x + 1, f.y + 2 - hh);
      }
    } });
    this.v.burst(f.x, f.y, { tex: 'vfx_shard', count: 26, speed: [85, 175], angle: [215, 325], life: [620, 940], scale: [0.54, 0.25], color: [0x8a6a4a, 0xffcc48], add: false, gravity: 400, rotate: true, spread: 18, spreadY: 2 });
    this.v.burst(f.x, f.y, { tex: 'vfx_smoke', count: 16, speed: [22, 66], angle: [180, 360], life: [700, 1000], scale: [0.25, 0.65], alpha: [0.6, 0], color: [0xb8a080], add: false, spread: 24, spreadY: 3 });
    this.impact(T, 0xffcc48, 2.4);
    await this.shudder(t, 4, 5);
    this.fade(g, 420);
  }
  /** 세계수의 분노 (청엽): 컷인 + 숲의 성광 마법진 + 거대 세계수 뿌리 휘감기 & 사계절 꽃잎·단풍 폭풍 */
  async fx_worldtree(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x0a3a0e, 0.88, 1750);
    await this.legendCutIn(a, '세계수의 분노', 0x8ef278, 0x0c3416);
    // 1) 앞발을 들어올리며 에메랄드 성광 + 발밑 숲 마법진
    await this.tw({ targets: a, y: y0 - 11, angle: -10, scaleX: sx0 * 1.1, scaleY: sy0 * 1.1, duration: 220, ease: 'Cubic.Out' });
    this.afterimage(a, 0xa8f888, 380, 1.15);
    const fA = this.feet(a);
    this.v.ring(fA.x, fA.y, 0x8ae05a, 2.8, 560, 0.35);
    await this.v.charge(A, 0x6cc050, 260);
    // 2) 힘차게 발구르기!
    await this.tw({ targets: a, y: y0 + 1, angle: 4, duration: 95, ease: 'Quad.In' });
    sfx.play('sk_worldtree');
    void this.tw({ targets: a, x: x0, y: y0, angle: 0, scaleX: sx0, scaleY: sy0, duration: 220, ease: 'Back.Out' });
    const f = this.feet(t), g = this.s.add.graphics().setDepth(32);
    this.v.ring(f.x, f.y, 0x9eff80, 2.5, 620, 0.35);
    const roots = [-22, -12, 0, 12, 22].map((dx, i) => new Phaser.Curves.CubicBezier(
      new Phaser.Math.Vector2(f.x + dx * 1.5, f.y + 4), new Phaser.Math.Vector2(f.x + dx * 1.35, f.y - 20), new Phaser.Math.Vector2(f.x - dx * 0.75, f.y - 34 - (i % 3) * 4), new Phaser.Math.Vector2(f.x - dx * 0.25, f.y - 46 + (i % 2) * 5)));
    const st = { k: 0 };
    sfx.play('sk_leaves');
    await this.tw({ targets: st, k: 1, duration: 420, ease: 'Quad.Out', onUpdate: () => {
      g.clear();
      for (const c of roots) {
        const pts = c.getPoints(22).slice(0, Math.max(2, Math.round(22 * st.k)));
        g.lineStyle(4.5, 0x3c2210, 1); g.strokePoints(pts);
        g.lineStyle(1.8, 0x9c7240, 1); g.strokePoints(pts);
        const tip = pts[pts.length - 1];
        g.fillStyle(0x6ee05c, 1); g.fillEllipse(tip.x, tip.y, 6, 3.5);
        g.fillStyle(0xffe880, 0.9); g.fillCircle(tip.x, tip.y - 2, 1.8);
      }
    } });
    // 사계절 잎사귀 + 벚꽃 + 단풍 + 황금 별열매 폭풍!
    this.s.cameras.main.flash(180, 180, 255, 175);
    this.v.burst(f.x, f.y - 16, { tex: 'vfx_leaf', count: 24, speed: [55, 130], life: [520, 920], scale: [0.52, 0.25], color: [0x6cc050, 0xc8f0a0, 0xff9230], add: false, gravity: 40, rotate: true, spread: 14 });
    this.v.burst(f.x, f.y - 18, { tex: 'vfx_petal', count: 16, speed: [45, 110], life: [520, 860], scale: [0.44, 0.2], color: [0xffb8dc, 0xffe888], add: false, gravity: 35, rotate: true, spread: 14 });
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 14, speed: [35, 95], life: [500, 800], scale: [0.26, 0], color: [0xffe880, 0xa8ff90], rotate: true });
    this.impact(T, 0x70e860, 2.4);
    this.shake(400, 12);
    await this.shudder(t, 4, 5);
    this.fade(g, 420);
  }

  // ══════════════════════════════════════════════════════════
  //  신규 전용 스킬 애니메이션 29종 (얼음·암흑·드래곤·격투·강철·상태·날씨·솔라리스 고유기!)
  // ══════════════════════════════════════════════════════════

  // ── 얼음 ──
  /** 얼음조각: 회전 도약 후 날카로운 얼음 결정 5개 연사 */
  async fx_iceshard(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_stars');
    void this.castRecoil(a, T, 0x8ef4ff);
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 5; i++) {
      const shard = this.s.add.image(A.x, A.y, 'vfx_shard').setTint(i % 2 ? 0x70e8ff : 0xe4fcff).setScale(0.55).setDepth(32);
      const end = { x: T.x + rnd(-10, 10), y: T.y + rnd(-8, 8) };
      shots.push(this.projectile(shard, A, end, 260, rnd(4, 14), Math.PI * 5, i * 45, { tex: 'vfx_dot', color: [0xffffff, 0x8ef4ff], scale: [0.1, 0], life: 180, freq: 20 }).then(() => {
        this.impact(end, 0x9ef8ff, 0.55);
      }));
    }
    await Promise.all(shots);
    await this.hitReact(t, 0x9ef8ff, 3, 3);
  }
  /** 냉동광선 / 냉동빔: 시전 반동 + 지그재그 빙결 광선 + 대상 주위 얼음 결정 빙결! */
  async fx_icebeam(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_jet');
    void this.castRecoil(a, T, 0x80ecff);
    const g = this.s.add.graphics().setDepth(32).setBlendMode(Phaser.BlendModes.ADD);
    const st = { k: 0 };
    await this.tw({
      targets: st, k: 1, duration: 360,
      onUpdate: () => {
        g.clear();
        const steps = 10;
        const pts: Pt[] = [];
        for (let i = 0; i <= steps; i++) {
          const u = (i / steps) * st.k;
          const zig = i > 0 && i < steps ? (i % 2 ? 4 : -4) : 0;
          pts.push({ x: A.x + (T.x - A.x) * u, y: A.y + (T.y - A.y) * u + zig });
        }
        g.lineStyle(5, 0x48c8ff, 0.55);
        for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
        g.lineStyle(2, 0xe8ffff, 1);
        for (let i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      },
    });
    this.fade(g, 240);
    // 대상 빙결 결정 감싸기!
    const ice = this.s.add.polygon(T.x, T.y, [0, -18, 14, -6, 11, 14, -11, 14, -14, -6], 0x9ef4ff, 0.45).setStrokeStyle(1.5, 0xffffff, 0.95).setDepth(33).setScale(0.2);
    await this.tw({ targets: ice, scale: 1.05, duration: 150, ease: 'Back.Out' });
    this.v.burst(T.x, T.y, { tex: 'vfx_shard', count: 14, speed: [40, 100], life: [320, 560], scale: [0.42, 0.12], color: [0xffffff, 0x70e8ff], rotate: true });
    this.shake(160, 5);
    this.fade(ice, 260, { scale: 1.3 });
    await this.hitReact(t, 0x8ef4ff, 3, 4);
  }
  /** 눈보라폭풍: 공중 도약 + 전장을 뒤덮는 눈보라 입자 + 차가운 빙결 충격 */
  async fx_blizzard(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_tornado');
    void this.castSpin(a, 0xb8f4ff, 1);
    this.v.vignette(0x143a5a, 0.78, 1050);
    this.tint(0x88dcff, 0.28, 900);
    for (let k = 0; k < 3; k++) {
      this.v.burst(T.x + 55, T.y - 24, { tex: 'vfx_dot', count: 24, speed: [130, 210], angle: [155, 195], life: [420, 620], scale: [0.18, 0.05], color: [0xffffff, 0xa8f0ff], spread: 16, spreadY: 36 });
      this.v.burst(T.x + 48, T.y - 18, { tex: 'vfx_shard', count: 7, speed: [120, 180], angle: [158, 192], life: [380, 560], scale: [0.4, 0.18], color: [0xe8fcff, 0x60d8ff], rotate: true, spreadY: 30 });
      await this.wait(160);
    }
    this.impact(T, 0x9ef4ff, 1.8);
    this.shake(260, 8);
    await this.hitReact(t, 0x9ef4ff, 3.5, 4);
  }
  /** 빙하붕괴: 묵직한 발구르기 + 대상 아래서 거대 푸른 빙하 기둥 3개 솟구쳐 붕괴 */
  async fx_glacier(a: Spr, t: Spr, _A: Pt, T: Pt) {
    await this.castStomp(a, 0x70e8ff);
    sfx.play('sk_rocks');
    this.v.vignette(0x0c2848, 0.75, 900);
    const f = this.feet(t), g = this.s.add.graphics().setDepth(32);
    const st = { k: 0 };
    await this.tw({
      targets: st, k: 1, duration: 240, ease: 'Back.Out',
      onUpdate: () => {
        g.clear();
        for (const [dx, h] of [[-16, 30], [0, 44], [16, 32]] as const) {
          const hh = h * st.k, x = f.x + dx;
          g.fillStyle(0x2888c8, 0.9); g.fillTriangle(x - 7, f.y + 2, x + 7, f.y + 2, x, f.y + 2 - hh);
          g.fillStyle(0xb8f8ff, 0.95); g.fillTriangle(x - 4, f.y + 2, x, f.y + 2 - hh, x + 1, f.y + 2);
        }
      },
    });
    this.s.cameras.main.flash(140, 180, 245, 255);
    this.impact(T, 0x98f4ff, 2.0);
    this.v.burst(T.x, T.y, { tex: 'vfx_shard', count: 22, speed: [60, 145], angle: [210, 330], life: [480, 780], scale: [0.5, 0.2], color: [0xffffff, 0x70e8ff, 0x3898d8], gravity: 300, rotate: true });
    this.shake(320, 11);
    this.fade(g, 320);
    await this.hitReact(t, 0x9ef4ff, 4, 4);
  }
  /** 극광창: 공중 도약 + 오로라빛 얼음 창이 회전하며 관통! */
  async fx_auroralance(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_dash');
    await this.castSpin(a, 0x68f4e0, 1);
    const rot = Phaser.Math.Angle.Between(A.x, A.y, T.x, T.y);
    const lance = this.s.add.container(A.x, A.y, [
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(0.8, 0.5).setTint(0x52f0dc).setBlendMode(Phaser.BlendModes.ADD).setScale(0.95, 0.8),
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(0.8, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.85, 0.3),
    ]).setRotation(rot).setDepth(33);
    await this.projectile(lance as unknown as Movable, A, T, 210, 0, 0, 0, { tex: 'vfx_star', color: [0xffffff, 0x68f4e0, 0xa894ff], scale: [0.24, 0], life: 240, freq: 10 });
    sfx.play('sk_skylance');
    this.impact(T, 0x68f4e0, 1.9);
    this.v.rays(T.x, T.y, 0x8ef8ff, 10, 1.1, 420);
    this.shake(220, 9);
    await this.hitReact(t, 0x78f8ff, 3.5, 4);
  }

  // ── 암흑 ──
  /** 그림자물기 / 심연의송곳니 / 월식아: 검은 잔상 돌진 + 상하 암흑 송곳니가 콰직 깨물기! */
  async fx_darkbite(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_dash');
    this.afterimage(a, 0x5c2c98, 280, 1.1);
    void this.lunge(a, T, 0.5, 115);
    await this.wait(85);
    const topJaw = this.s.add.graphics().setDepth(33);
    const botJaw = this.s.add.graphics().setDepth(33);
    const drawJaw = (g: Phaser.GameObjects.Graphics, dir: number) => {
      g.fillStyle(0x281048, 0.95);
      for (const dx of [-12, -4, 4, 12]) g.fillTriangle(dx - 4, 0, dx + 4, 0, dx, dir * 11);
      g.fillStyle(0xe8d4ff, 1);
      for (const dx of [-12, -4, 4, 12]) g.fillTriangle(dx - 2, 0, dx + 2, 0, dx, dir * 8);
    };
    drawJaw(topJaw, 1); drawJaw(botJaw, -1);
    topJaw.setPosition(T.x, T.y - 20);
    botJaw.setPosition(T.x, T.y + 20);
    await Promise.all([
      this.tw({ targets: topJaw, y: T.y - 3, duration: 110, ease: 'Quad.In' }),
      this.tw({ targets: botJaw, y: T.y + 3, duration: 110, ease: 'Quad.In' }),
    ]);
    sfx.play('sk_slash');
    this.impact(T, 0x9850e8, 1.5);
    this.v.burst(T.x, T.y, { tex: 'vfx_dot', count: 16, speed: [40, 95], life: 320, scale: [0.18, 0], color: [0x2a1048, 0xb870ff, 0xff68a8] });
    this.shake(180, 7);
    this.fade(topJaw, 200); this.fade(botJaw, 200);
    await this.hitReact(t, 0xb870ff, 3.5, 3);
  }
  /** 악몽파동: 암흑 차지 후 검은 보랏빛 충격파 고리 연쇄 발산 */
  async fx_darkpulse(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_roar');
    void this.castRecoil(a, T, 0x6c30a8);
    this.v.vignette(0x16082c, 0.8, 760);
    for (let i = 0; i < 4; i++) {
      const ring = this.img(A.x, A.y, 'vfx_ring', i % 2 ? 0x9848e8 : 0x381868, 0.14);
      this.s.tweens.add({ targets: ring, x: T.x, y: T.y, scale: 0.72, alpha: 0, duration: 420, delay: i * 75, onComplete: () => ring.destroy() });
    }
    await this.wait(340);
    this.impact(T, 0x9848e8, 1.6);
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 8, speed: [20, 60], life: 480, scale: [0.15, 0.42], alpha: [0.7, 0], color: [0x281048], add: false });
    this.shake(200, 7);
    await this.hitReact(t, 0xa860f0, 3.5, 4);
  }

  // ── 드래곤 ──
  /** 용의발톱: 민첩 돌진 + 에메랄드-청록 3연 용의 발톱 참격! */
  async fx_dragonclaw(a: Spr, t: Spr, _A: Pt, T: Pt) {
    this.afterimage(a, 0x48e8c0, 260, 1.1);
    void this.lunge(a, T, 0.42, 110);
    await this.wait(85);
    for (let i = 0; i < 3; i++) {
      sfx.play('sk_slash');
      const ox = (i - 1) * 7;
      const cl = this.s.add.image(T.x + ox, T.y, 'vfx_streak').setTint(0x48f0c8).setBlendMode(Phaser.BlendModes.ADD).setAngle(48).setScale(0.06, 0.85).setDepth(32);
      const hi = this.s.add.image(T.x + ox, T.y, 'vfx_streak').setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAngle(48).setScale(0.04, 0.4).setDepth(33);
      this.s.tweens.add({ targets: [cl, hi], scaleX: 0.58, duration: 85, ease: 'Cubic.Out', onComplete: () => { this.fade(cl, 220); this.fade(hi, 180); } });
      this.v.burst(T.x + ox, T.y, { count: 8, speed: [35, 85], life: 260, scale: [0.15, 0], color: [0x48f0c8, 0x8868ff, 0xffffff] });
      await this.wait(65);
    }
    this.impact(T, 0x58f0d0, 1.4);
    this.shake(170, 6);
    await this.hitReact(t, 0x68f8d8, 3.5, 3);
  }
  /** 용의숨결: 고개를 뒤로 젖혔다 청보라 용의 화염 브레스 분사! */
  async fx_dragonbreath(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_fireball');
    void this.castRecoil(a, T, 0x6878ff);
    const d = deg(A, T);
    for (let k = 0; k < 4; k++) {
      this.v.burst(A.x, A.y, { tex: 'vfx_flame', count: 10, speed: [120, 195], angle: [d - 10, d + 10], life: [280, 420], scale: [0.34, 0.08], color: [0x9ef8ff, 0x6878ff, 0xa850ff], spread: 5 });
      await this.wait(85);
    }
    this.impact(T, 0x7888ff, 1.6);
    this.v.ring(T.x, T.y, 0x68e8ff, 1.8, 360, 0.5);
    this.shake(200, 7);
    await this.hitReact(t, 0x8898ff, 3.5, 4);
  }
  /** 유성룡격 / 성룡성운파: 용의 포효 도약 + 성좌 유성 5발 연쇄 낙하! */
  async fx_dracometeor(a: Spr, t: Spr, _A: Pt, T: Pt) {
    if (this.curSpecies) sfx.cry(this.curSpecies);
    void this.castRise(a, 0x8868ff);
    this.v.vignette(0x120c38, 0.85, 1150);
    for (let i = 0; i < 4; i++) {
      const end = { x: T.x + rnd(-16, 16), y: T.y + rnd(-10, 10) };
      const orb = this.orb(i % 2 ? 0x9868ff : 0x58d8ff, 1.25);
      void this.projectile(orb as unknown as Movable, { x: end.x + 56, y: end.y - 84 }, end, 340, 0, 0, i * 100, { tex: 'vfx_flame', color: [0xffffff, 0x88d8ff, 0x9858ff], scale: [0.32, 0.04], life: 240, freq: 10 }).then(() => {
        sfx.play('sk_meteor_hit');
        this.impact(end, 0xa878ff, 1.3);
      });
    }
    await this.wait(680);
    this.s.cameras.main.flash(160, 210, 190, 255);
    this.v.rays(T.x, T.y, 0x98b8ff, 12, 1.3, 480);
    this.shake(320, 12);
    await this.hitReact(t, 0xb898ff, 4, 4);
  }

  // ── 격투 & 강철 ──
  /** 당수치기: 민첩 도약 후 대각선 강타 + 충격파 링 */
  async fx_karatechop(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_dash');
    await this.lunge(a, T, 0.48, 105);
    sfx.play('sk_tackle');
    const chop = this.s.add.image(T.x, T.y, 'vfx_streak').setTint(0xffb858).setBlendMode(Phaser.BlendModes.ADD).setAngle(65).setScale(0.55, 0.55).setDepth(32);
    this.fade(chop, 220, { scaleX: 0.9 });
    this.impact(T, 0xff9848, 1.35);
    this.v.ring(T.x, T.y, 0xffd078, 1.6, 300, 0.65);
    this.shake(150, 6);
    await this.hitReact(t, 0xffc878);
  }
  /** 기합권 / 유성파동권: 푸른 파동 기 모으기 → 고속 파동구/연타 강타! */
  async fx_aurastrike(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_dash');
    void this.castRecoil(a, T, 0x48b8ff);
    const sphere = this.orb(0x3898ff, 1.35);
    await this.projectile(sphere as unknown as Movable, A, T, 260, 6, 0, 0, { tex: 'vfx_dot', color: [0xffffff, 0x58c8ff, 0x3878ff], scale: [0.22, 0], life: 200, freq: 10 });
    sfx.play('sk_meteormash');
    this.impact(T, 0x58c8ff, 1.7);
    this.v.ring(T.x, T.y, 0x88e0ff, 2.0, 360, 0.7);
    this.shake(220, 9);
    await this.hitReact(t, 0x78d8ff, 3.5, 4);
  }
  /** 강철칼날 / 오리할콘베기: 은빛·프리즘 X자 교차 고속 참격 + 금속 불꽃! */
  async fx_steelblade(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_dash');
    this.afterimage(a, 0xd0e8ff, 260, 1.1);
    void this.lunge(a, T, 0.45, 100);
    await this.wait(80);
    for (const ang of [42, -42]) {
      sfx.play('sk_slash');
      const sl = this.s.add.image(T.x, T.y, 'vfx_streak').setTint(0xe8f4ff).setBlendMode(Phaser.BlendModes.ADD).setAngle(ang).setScale(0.06, 0.75).setDepth(32);
      const core = this.s.add.image(T.x, T.y, 'vfx_streak').setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAngle(ang).setScale(0.04, 0.3).setDepth(33);
      this.s.tweens.add({ targets: [sl, core], scaleX: 0.78, duration: 95, ease: 'Cubic.Out', onComplete: () => { this.fade(sl, 220); this.fade(core, 180); } });
      await this.wait(75);
    }
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 12, speed: [50, 120], life: 360, scale: [0.24, 0], color: [0xffffff, 0xffe880, 0x98d8ff], rotate: true });
    this.impact(T, 0xd8ecff, 1.6);
    this.shake(200, 8);
    await this.hitReact(t, 0xe8f4ff, 3.5, 3);
  }

  // ── 버프 · 상태이상 · 날씨 ──
  /** 칼춤: 시전자 주위를 빛나는 검 6자루가 회전하며 공격력 상승! */
  async fx_swordsdance(a: Spr) {
    sfx.play('sk_slash');
    const p = this.center(a);
    void this.castSpin(a, 0xffe480, 1);
    const swords = Array.from({ length: 6 }, () => this.s.add.image(p.x, p.y, 'vfx_streak').setTint(0xe8f4ff).setBlendMode(Phaser.BlendModes.ADD).setAngle(90).setScale(0.32, 0.25).setDepth(32));
    const st = { k: 0 };
    await this.tw({
      targets: st, k: 1, duration: 640, ease: 'Sine.InOut',
      onUpdate: () => {
        swords.forEach((sw, i) => {
          const ang = st.k * Math.PI * 4 + (i / 6) * Math.PI * 2;
          sw.setPosition(p.x + Math.cos(ang) * 22, p.y + Math.sin(ang) * 10 - st.k * 6);
          sw.setDepth(Math.sin(ang) > 0 ? 32 : a.depth - 1);
        });
      },
    });
    swords.forEach((sw) => this.fade(sw, 180, { y: sw.y - 10 }));
    this.v.flare(p.x, p.y, 0xffe880, 1.5, 340);
  }
  /** 나쁜음모: 시전자 주위에 보랏빛 음모 오라 & 번뜩이는 아이디어 스파크! */
  async fx_nastyplot(a: Spr) {
    sfx.play('sk_roar');
    const p = this.center(a);
    void this.castRise(a, 0x9848e8);
    this.v.ring(p.x, p.y, 0x8838d8, 1.8, 520, 0.6);
    this.v.burst(p.x, p.y - 10, { tex: 'vfx_star', count: 10, speed: [20, 55], life: 520, scale: [0.22, 0], color: [0xff78c8, 0xb870ff, 0xffe460], rotate: true });
    await this.wait(420);
  }
  /** 도깨비불: 푸른 보라 유령 불꽃 3구가 공전하다 대상에게 강하! */
  async fx_willowisp(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_fireball');
    void this.castSpin(a, 0x7098ff, 1);
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 3; i++) {
      const orb = this.orb(0x6888ff, 0.9);
      shots.push(this.projectile(orb as unknown as Movable, { x: A.x + (i - 1) * 10, y: A.y - 8 }, { x: T.x + (i - 1) * 7, y: T.y }, 460, 18 + i * 5, 0, i * 100, { tex: 'vfx_flame', color: [0xd0e8ff, 0x6888ff, 0x9848e8], scale: [0.22, 0.03], life: 240, freq: 14 }));
    }
    await Promise.all(shots);
    this.v.burst(T.x, T.y, { tex: 'vfx_flame', count: 14, speed: [20, 55], life: 420, scale: [0.28, 0.05], color: [0xb0d8ff, 0x7858ff] });
    await this.hitReact(t, 0x88a8ff, 2.5, 3);
  }
  /** 전기자석파: 노란 스파크 전기 고리가 대상을 휘감아 마비! */
  async fx_thunderwave(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_thunderbolt');
    void this.castRecoil(a, T, 0xffe24a);
    for (let i = 0; i < 3; i++) {
      const ring = this.img(T.x, T.y, 'vfx_ring', 0xffe24a, 0.9 - i * 0.15).setAlpha(0.9);
      this.s.tweens.add({ targets: ring, scale: 0.25, alpha: 0, duration: 360, delay: i * 95, onComplete: () => ring.destroy() });
    }
    this.sparks(T, 9);
    await this.wait(380);
    await this.hitReact(t, 0xffe860, 2.5, 4);
  }
  /** 맹독: 보글보글 독성 보라 액체구 폭발! */
  async fx_toxic(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_bubbles');
    void this.castRecoil(a, T, 0xa848d8);
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 5; i++) {
      const blob = this.s.add.circle(A.x, A.y, rf(3, 5), 0x8828b8, 0.9).setStrokeStyle(1, 0xe098ff, 0.95).setDepth(32);
      shots.push(this.projectile(blob, A, { x: T.x + rnd(-10, 10), y: T.y + rnd(-8, 8) }, 340, 16, 0, i * 55));
    }
    await Promise.all(shots);
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 12, speed: [15, 45], life: 600, scale: [0.16, 0.44], alpha: [0.8, 0], color: [0x8828b8, 0xc058f0], add: false, gravity: -18 });
    await this.hitReact(t, 0xc058f0, 2.5, 3);
  }
  /** 하늘날기 / 천공강하: 시전자가 하늘 끝까지 솟구쳤다가 음속 급강하 강타! */
  async fx_skyfly(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    sfx.play('sk_dash');
    this.v.ring(A.x, A.y + 8, 0xc8f0ff, 1.8, 360, 0.35);
    this.afterimage(a, 0xd8f4ff, 280, 1.06);
    await this.tw({ targets: a, y: y0 - 75, alpha: 0.15, angle: -14, duration: 220, ease: 'Quad.In' });
    await this.wait(100);
    // 하늘에서 대상으로 급강하!
    sfx.play('sk_gust');
    a.setPosition(T.x + (x0 < T.x ? -35 : 35), T.y - 65).setAlpha(1).setAngle(x0 < T.x ? 18 : -18);
    const stop = this.v.trail(a, { tex: 'vfx_streak', color: [0xffffff, 0x98dcff], scale: [0.22, 0.04], life: 220, freq: 14 });
    await this.tw({ targets: a, x: T.x + (x0 < T.x ? -10 : 10), y: T.y - 4, duration: 150, ease: 'Quad.In' });
    stop();
    sfx.play('sk_tackle');
    this.impact(T, 0xc8f4ff, 1.8);
    this.v.ring(T.x, T.y + 8, 0xe0f8ff, 2.2, 420, 0.4);
    this.shake(240, 9);
    await Promise.all([
      this.hitReact(t, 0xd8f4ff, 4, 4),
      this.tw({ targets: a, x: x0, y: y0, angle: 0, scaleX: sx0, scaleY: sy0, duration: 240, ease: 'Back.Out' }),
    ]);
  }
  /** 쾌청: 화면 상단에 눈부신 태양이 떠오르며 따스한 햇살이 전장에 내리쬠 */
  async fx_sunnyday(a: Spr) {
    sfx.play('sk_sunheal');
    void this.castRise(a, 0xffd848);
    const cam = this.s.cameras.main, cx = cam.midPoint.x, ty = cam.worldView.top + 22;
    const sun = this.orb(0xffaa28, 2.2).setPosition(cx, ty).setScale(0.2);
    await this.tw({ targets: sun, scale: 1.15, duration: 300, ease: 'Back.Out' });
    this.v.rays(cx, ty, 0xffe870, 14, 1.5, 700, 25);
    this.tint(0xffb830, 0.25, 700);
    await this.wait(420);
    this.fade(sun as unknown as Movable, 280);
  }
  /** 비바라기: 먹구름 + 전장 전체에 대각선 빗줄기와 물보라! */
  async fx_raindance(a: Spr) {
    sfx.play('sk_wave');
    void this.castRise(a, 0x58b8ff);
    const cam = this.s.cameras.main, cx = cam.midPoint.x, ty = cam.worldView.top + 8;
    this.tint(0x2868b8, 0.28, 780);
    for (let k = 0; k < 3; k++) {
      this.v.burst(cx, ty, { tex: 'vfx_streak', count: 22, speed: [140, 200], angle: [102, 108], life: 520, scale: [0.22, 0.08], rotate: [102, 108], color: [0x98dcff, 0xffffff], spread: 120 });
      await this.wait(170);
    }
    await this.wait(200);
  }

  // ── 솔라리스 전용 고유 기술 ──
  /** 벚꽃난무: 회전 돌진 + 분홍 벚꽃잎 칼날 폭풍 참격! */
  async fx_petalslash(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_fairywind');
    void this.castSpin(a, 0xff94c8, 1);
    const d = deg(A, T);
    this.v.burst(A.x, A.y, { tex: 'vfx_petal', count: 24, speed: [110, 175], angle: [d - 14, d + 14], life: [380, 560], scale: [0.5, 0.24], color: [0xff94c8, 0xffd8ec, 0xffffff], add: false, rotate: true, spread: 8 });
    await this.wait(220);
    for (const ang of [50, -35, 15]) {
      sfx.play('sk_slash');
      const sl = this.s.add.image(T.x + rnd(-5, 5), T.y + rnd(-5, 5), 'vfx_streak').setTint(0xff94c8).setBlendMode(Phaser.BlendModes.ADD).setAngle(ang).setScale(0.6, 0.4).setDepth(32);
      this.fade(sl, 220);
      await this.wait(70);
    }
    this.impact(T, 0xff94c8, 1.6);
    this.v.burst(T.x, T.y, { tex: 'vfx_petal', count: 18, speed: [40, 95], life: 600, scale: [0.46, 0.2], color: [0xff88bc, 0xffe4f2], add: false, gravity: 40, rotate: true });
    this.shake(200, 7);
    await this.hitReact(t, 0xffa8d4, 3.5, 4);
  }
  /** 자수정강타: 도약 후 거대 빛나는 자수정 해머로 대상 강타! */
  async fx_amethysthammer(a: Spr, t: Spr, _A: Pt, T: Pt) {
    await this.castStomp(a, 0xb878ff);
    sfx.play('sk_meteormash');
    const ham = this.s.add.polygon(T.x, T.y - 54, [-16, -10, 16, -10, 20, 4, 0, 14, -20, 4], 0x8c48e8, 0.95).setStrokeStyle(1.8, 0xe8c8ff, 1).setDepth(33);
    await this.tw({ targets: ham, y: T.y - 2, duration: 150, ease: 'Quad.In' });
    this.s.cameras.main.flash(140, 210, 175, 255);
    this.impact(T, 0xc080ff, 2.0);
    this.v.burst(T.x, T.y, { tex: 'vfx_shard', count: 20, speed: [60, 140], life: 580, scale: [0.48, 0.18], color: [0xc080ff, 0x70f0ff, 0xffffff], gravity: 240, rotate: true });
    this.shake(300, 11);
    this.fade(ham, 200, { scale: 1.3 });
    await this.hitReact(t, 0xc890ff, 4, 4);
  }
  /** 에테르프리즘 / 에테르노바: 공중 프리즘 결정에서 무지개 성좌 광선 폭발! */
  async fx_prismbeam(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_flash');
    void this.castRise(a, 0x98f0ff);
    const cols = [0xff70b8, 0xffe460, 0x68f4d8, 0x8898ff];
    const len = Phaser.Math.Distance.Between(A.x, A.y, T.x, T.y) / 64;
    const rot = Phaser.Math.Angle.Between(A.x, A.y, T.x, T.y);
    const beams = cols.map((bc, i) =>
      this.s.add.image(A.x, A.y + (i - 1.5) * 2.5, 'vfx_streak').setOrigin(0, 0.5).setTint(bc).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.05, 0.18).setDepth(32),
    );
    await this.tw({ targets: beams, scaleY: 0.72, duration: 150, yoyo: true, hold: 160 });
    beams.forEach((b) => b.destroy());
    this.s.cameras.main.flash(160, 240, 240, 255);
    this.impact(T, 0xffa8e8, 2.0);
    this.v.rays(T.x, T.y, 0x88f4ff, 12, 1.3, 460);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 16, speed: [45, 115], life: 520, scale: [0.28, 0], color: [0xffffff, 0xff94d8, 0x70f4ff, 0xffe460], rotate: true });
    this.shake(260, 9);
    await this.hitReact(t, 0xffffff, 3.5, 4);
  }
  /** 뇌신창: 도약 후 거대 황금 번개창 투척 + 벼락 연쇄 폭발! */
  async fx_thunderspear(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_dash');
    await this.castRise(a, 0xffe448);
    const rot = Phaser.Math.Angle.Between(A.x, A.y, T.x, T.y);
    const spear = this.s.add.container(A.x, A.y, [
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(0.8, 0.5).setTint(0xffe038).setBlendMode(Phaser.BlendModes.ADD).setScale(1.05, 0.85),
      this.s.add.image(0, 0, 'vfx_streak').setOrigin(0.8, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.95, 0.3),
    ]).setRotation(rot).setDepth(33);
    await this.projectile(spear as unknown as Movable, A, T, 200, 0, 0, 0, { tex: 'vfx_dot', color: [0xffffff, 0xffe448], scale: [0.18, 0], life: 200, freq: 8 });
    sfx.play('sk_thunderbolt');
    this.bolt(T, 1.6, 260);
    this.s.cameras.main.flash(140, 255, 250, 180);
    this.impact(T, 0xffe448, 2.0);
    this.sparks(T, 8);
    this.shake(260, 10);
    await this.hitReact(t, 0xffe860, 4, 4);
  }
  /** 유성극돌파: 무지개 별빛 잔상 6겹을 남기며 초고속 돌진 관통! */
  async fx_hyperrush(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_dash');
    const cols = [0xff78b8, 0xffe458, 0x68f4e0, 0x88a8ff, 0xc888ff, 0xffffff];
    for (let i = 0; i < 6; i++) {
      const ghost = this.s.add.sprite(a.x, a.y, a.texture.key, a.frame.name).setOrigin(a.originX, a.originY).setScale(a.scaleX, a.scaleY).setAlpha(0.6).setTintFill(cols[i]).setBlendMode(Phaser.BlendModes.ADD).setFlipX(a.flipX);
      this.s.tweens.add({ targets: ghost, x: a.x + (T.x - A.x) * (0.15 + i * 0.14), y: a.y + (T.y - A.y) * (0.15 + i * 0.14) * 0.6, alpha: 0, duration: 280, delay: i * 24, onComplete: () => ghost.destroy() });
    }
    await this.lunge(a, T, 0.78, 100);
    sfx.play('sk_meteormash');
    this.s.cameras.main.flash(150, 255, 250, 230);
    this.impact(T, 0xffe460, 2.1);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 18, speed: [55, 145], life: 480, scale: [0.3, 0], color: cols, rotate: true });
    this.shake(280, 11);
    await this.hitReact(t, 0xfff4c0, 4, 4);
  }

  // ── 솔라리스 초전설 · 신화 3종 시네마틱 고유기 ──
  /** 개기월식파 (이클립사 고유기): 컷인 + 거대 개기월식 소환 + 암흑 크림슨 초신성 폭발! */
  async fx_eclipsenova(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x100422, 0.95, 1850);
    await this.legendCutIn(a, '개기월식파', 0xff5898, 0x1e0838);
    await this.tw({ targets: a, y: y0 - 16, scaleX: sx0 * 1.12, scaleY: sy0 * 1.12, duration: 240, ease: 'Cubic.Out' });
    this.afterimage(a, 0xff5898, 420, 1.18);
    // 하늘 위 거대 개기월식 (검은 달 + 진홍 코로나 링)
    const ex = T.x, ey = T.y - 52;
    const corona = this.img(ex, ey, 'vfx_ring', 0xff4888, 0.08).setAlpha(0);
    const moon = this.s.add.circle(ex, ey, 16, 0x0a0418, 0.96).setStrokeStyle(2.2, 0xff68a8, 1).setScale(0.1).setDepth(32);
    await this.tw({ targets: [corona, moon], scale: 1.0, alpha: 1, duration: 360, ease: 'Back.Out' });
    sfx.play('sk_auroranova');
    this.v.rays(ex, ey, 0xff4888, 14, 1.3, 560, 30);
    // 암흑 진홍 파동 광선 낙하 + 대폭발!
    const beam = this.s.add.image(T.x, ey, 'vfx_streak').setOrigin(0, 0.5).setTint(0xff4888).setBlendMode(Phaser.BlendModes.ADD).setAngle(90).setScale((T.y - ey) / 64 * 1.2, 0.16).setDepth(32);
    const core = this.s.add.image(T.x, ey, 'vfx_streak').setOrigin(0, 0.5).setTint(0x280c4c).setAngle(90).setScale((T.y - ey) / 64 * 1.2, 0.08).setDepth(33);
    await this.tw({ targets: [beam, core], scaleY: '*=6.5', duration: 150, yoyo: true, hold: 200 });
    beam.destroy(); core.destroy();
    this.s.cameras.main.flash(220, 255, 110, 170);
    this.impact(T, 0xff5898, 2.6);
    for (let i = 0; i < 3; i++) this.s.time.delayedCall(i * 80, () => this.v.ring(T.x, T.y, i % 2 ? 0xc070ff : 0xff5898, 2.2 + i * 0.7, 520, 0.7));
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 22, speed: [55, 150], life: 680, scale: [0.34, 0], color: [0xff5898, 0xc070ff, 0xffffff], rotate: true });
    this.fade(corona, 300); this.fade(moon, 300);
    this.shake(420, 14);
    await Promise.all([
      this.hitReact(t, 0xff70b0, 4.5, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 260, ease: 'Sine.InOut' }),
    ]);
  }
  /** 극광천성포 (오로리온 고유기): 컷인 + 하늘 극광 커튼 전개 + 거대 극광 별빛 빔! */
  async fx_aurorabeam(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x0a2244, 0.92, 1850);
    await this.legendCutIn(a, '극광천성포', 0x68f4ff, 0x0c284c);
    await this.tw({ targets: a, y: y0 - 18, scaleX: sx0 * 1.12, scaleY: sy0 * 1.12, duration: 260, ease: 'Cubic.Out' });
    this.afterimage(a, 0x68f4ff, 420, 1.18);
    const Ac = this.center(a);
    await this.v.charge(Ac, 0x52f0dc, 340);
    sfx.play('sk_genesis');
    const len = Phaser.Math.Distance.Between(Ac.x, Ac.y, T.x, T.y) / 64;
    const rot = Phaser.Math.Angle.Between(Ac.x, Ac.y, T.x, T.y);
    const b1 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0x4cf0cc).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.36).setDepth(32);
    const b2 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0x88d8ff).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.24).setDepth(33);
    const b3 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.12).setDepth(34);
    void this.tw({ targets: a, x: x0 + (A.x < T.x ? -7 : 7), duration: 130, yoyo: true });
    await this.tw({ targets: [b1, b2, b3], scaleY: '*=4.5', duration: 160, yoyo: true, hold: 240 });
    b1.destroy(); b2.destroy(); b3.destroy();
    this.s.cameras.main.flash(240, 160, 250, 255);
    this.impact(T, 0x68f4ff, 2.7);
    this.v.rays(T.x, T.y, 0x68ffd8, 16, 1.5, 620);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 24, speed: [55, 150], life: 720, scale: [0.34, 0], color: [0xffffff, 0x68f4ff, 0x52f0dc, 0xffe870], rotate: true });
    this.shake(420, 14);
    await Promise.all([
      this.hitReact(t, 0x88f8ff, 4.5, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 260, ease: 'Sine.InOut' }),
    ]);
  }
  /** 솔라리스성좌포 (솔라리온 신화 고유기): 컷인 + 6성좌 태양 구슬 수렴 + 황금 성좌 대폭발 빔! */
  async fx_solarcataclysm(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x3a1804, 0.94, 1950);
    await this.legendCutIn(a, '솔라리스성좌포', 0xffe458, 0x4a2206);
    await this.tw({ targets: a, y: y0 - 20, scaleX: sx0 * 1.14, scaleY: sy0 * 1.14, duration: 280, ease: 'Cubic.Out' });
    this.afterimage(a, 0xffe860, 460, 1.2);
    const Ac = this.center(a);
    // 솔라리스 6성좌 구슬 수렴!
    const sealCols = [0x38d8e8, 0xff8cc0, 0x9c68f4, 0xff9830, 0x68f4e0, 0xffe858];
    const orbs = sealCols.map((sc) => this.orb(sc, 0.9));
    const st = { k: 0 };
    await this.tw({
      targets: st, k: 1, duration: 480, ease: 'Quad.In',
      onUpdate: () => orbs.forEach((o, i) => {
        const ang = st.k * Math.PI * 5 + (i / 6) * Math.PI * 2;
        const rad = 34 * (1 - st.k * 0.88);
        o.setPosition(Ac.x + Math.cos(ang) * rad, Ac.y + Math.sin(ang) * rad * 0.7);
      }),
    });
    orbs.forEach((o) => o.destroy());
    sfx.play('sk_genesis');
    this.s.cameras.main.flash(280, 255, 240, 170);
    this.v.rays(Ac.x, Ac.y, 0xffe860, 16, 1.7, 740, 40);
    const len = Phaser.Math.Distance.Between(Ac.x, Ac.y, T.x, T.y) / 64;
    const rot = Phaser.Math.Angle.Between(Ac.x, Ac.y, T.x, T.y);
    const b1 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xff9820).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.44).setDepth(32);
    const b2 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffe860).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.28).setDepth(33);
    const b3 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.14).setDepth(34);
    void this.tw({ targets: a, x: x0 + (A.x < T.x ? -8 : 8), duration: 140, yoyo: true });
    await this.tw({ targets: [b1, b2, b3], scaleY: '*=4.8', duration: 170, yoyo: true, hold: 260 });
    b1.destroy(); b2.destroy(); b3.destroy();
    this.impact(T, 0xffe458, 3.0);
    this.v.rays(T.x, T.y, 0xffe860, 16, 1.6, 680);
    for (let i = 0; i < 4; i++) this.s.time.delayedCall(i * 75, () => this.v.ring(T.x, T.y, sealCols[i % sealCols.length], 2.4 + i * 0.65, 580, 0.8));
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 28, speed: [60, 165], life: 780, scale: [0.36, 0], color: [0xffffff, 0xffe860, 0xff9830, 0xb878ff, 0x68f4ff], rotate: true });
    this.shake(480, 16);
    await Promise.all([
      this.hitReact(t, 0xffe878, 5, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 280, ease: 'Sine.InOut' }),
    ]);
  }

  // ══════════════════════════════════════════════════════════
  //  신규 2대 속성(에스퍼 · 독) & 신규 5대 전설 전용 애니메이션 14종!
  // ══════════════════════════════════════════════════════════

  // ── 에스퍼 (Psychic) ──
  /** 염동파: 핑크·보라 동심원 염동 링이 날아가 대상을 공중에 띄웠다 내리침 */
  async fx_psypulse(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_psy');
    void this.castRise(a, 0xe868d0);
    for (let i = 0; i < 4; i++) {
      const r = this.img(A.x, A.y, 'vfx_ring', i % 2 ? 0xff80e0 : 0x9868ff, 0.14);
      this.s.tweens.add({ targets: r, x: T.x, y: T.y, scale: 0.72, alpha: 0, duration: 400, delay: i * 75, onComplete: () => r.destroy() });
    }
    await this.wait(280);
    const y0 = t.y;
    await this.tw({ targets: t, y: y0 - 12, angle: 12, duration: 150, ease: 'Sine.Out' });
    this.impact(T, 0xff78e0, 1.4);
    await this.tw({ targets: t, y: y0, angle: 0, duration: 120, ease: 'Quad.In' });
    await this.hitReact(t, 0xff94e8, 3, 3);
  }
  /** 환상광선: 무지개 사이킥 웨이브 빔! */
  async fx_psybeam(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_psy');
    void this.castRecoil(a, T, 0xff78d8);
    const g = this.s.add.graphics().setDepth(32).setBlendMode(Phaser.BlendModes.ADD);
    const cols = [0xff68c8, 0x9870ff, 0x68f0ff];
    const st = { k: 0 };
    await this.tw({
      targets: st, k: 1, duration: 380,
      onUpdate: () => {
        g.clear();
        cols.forEach((cc, ci) => {
          g.lineStyle(3.2 - ci * 0.6, cc, 0.9);
          g.beginPath();
          for (let i = 0; i <= 18; i++) {
            const u = (i / 18) * st.k;
            const px = A.x + (T.x - A.x) * u;
            const py = A.y + (T.y - A.y) * u + Math.sin(u * 14 + st.k * 12 + ci * 2.1) * 5;
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.strokePath();
        });
      },
    });
    this.fade(g, 220);
    this.impact(T, 0xff78e0, 1.65);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 12, speed: [35, 95], life: 420, scale: [0.24, 0], color: cols, rotate: true });
    this.shake(180, 6);
    await this.hitReact(t, 0xff98e8, 3.5, 4);
  }
  /** 사이코브레이크: 대상 주위 시공간이 안으로 압축됐다가 초능력 대폭발! */
  async fx_psycrush(a: Spr, t: Spr, _A: Pt, T: Pt) {
    sfx.play('sk_psy');
    void this.castRise(a, 0xd858f0);
    this.v.vignette(0x280c42, 0.8, 920);
    const rings = [0xff78e0, 0x9858ff, 0x70f0ff].map((rc, i) => this.img(T.x, T.y, 'vfx_ring', rc, 1.5 - i * 0.2).setAlpha(0.85));
    await Promise.all(rings.map((r, i) => this.tw({ targets: r, scale: 0.14, duration: 280, delay: i * 55, ease: 'Quad.In', onComplete: () => r.destroy() })));
    sfx.play('sk_flash');
    this.s.cameras.main.flash(160, 255, 185, 255);
    this.impact(T, 0xe868ff, 2.2);
    this.v.rays(T.x, T.y, 0xff80e8, 12, 1.3, 460);
    this.shake(280, 10);
    await this.hitReact(t, 0xff90f0, 4, 4);
  }
  /** 명상: 공중 부양 + 고요한 핑크·보라 만다라 집중 링 */
  async fx_calmmind(a: Spr) {
    sfx.play('sk_psy');
    const p = this.center(a);
    void this.castRise(a, 0xff94e8);
    for (let i = 0; i < 3; i++) {
      this.s.time.delayedCall(i * 110, () => this.v.ring(p.x, p.y, i % 2 ? 0xff94e8 : 0x98d8ff, 1.9 - i * 0.3, 520, 0.7));
    }
    this.v.burst(p.x, p.y, { tex: 'vfx_star', count: 10, speed: [12, 36], life: 600, scale: [0.22, 0], color: [0xffffff, 0xff94e8, 0xb888ff], rotate: true });
    await this.wait(480);
  }
  /** 사이코 오버드라이브 (알파제로 전용기): 컷인 + 3중 공전 결정 링 전개 + 사이킥 광선 폭주! */
  async fx_psyoverdrive(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    this.v.vignette(0x280c44, 0.9, 1650);
    await this.legendCutIn(a, '사이코 오버드라이브', 0xff78d8, 0x30104a);
    await this.tw({ targets: a, y: y0 - 16, scaleX: sx0 * 1.1, scaleY: sy0 * 1.1, duration: 220, ease: 'Cubic.Out' });
    this.afterimage(a, 0xff78d8, 380, 1.16);
    await this.fx_psybeam(a, t, A, T);
    await this.fx_psycrush(a, t, A, T);
    await this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 240, ease: 'Sine.InOut' });
  }
  /** 오메가 성좌포 (크로노메카 전용기): 컷인 + 성좌 레일캐논 록온 + 거대 입자 빔! */
  async fx_omegacannon(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    this.v.vignette(0x10183c, 0.92, 1750);
    await this.legendCutIn(a, '오메가 성좌포', 0xff80d8, 0x162452);
    // 록온 십자 조준선
    const lock = this.img(T.x, T.y, 'vfx_ring', 0xff58a8, 1.6);
    await this.tw({ targets: lock, scale: 0.45, angle: 180, duration: 260, ease: 'Cubic.Out' });
    lock.destroy();
    const Ac = this.center(a);
    sfx.play('sk_genesis');
    const len = Phaser.Math.Distance.Between(Ac.x, Ac.y, T.x, T.y) / 64;
    const rot = Phaser.Math.Angle.Between(Ac.x, Ac.y, T.x, T.y);
    const b1 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xff68c8).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.42).setDepth(32);
    const b2 = this.s.add.image(Ac.x, Ac.y, 'vfx_streak').setOrigin(0, 0.5).setTint(0xffffff).setBlendMode(Phaser.BlendModes.ADD).setRotation(rot).setScale(len * 1.15, 0.16).setDepth(33);
    void this.tw({ targets: a, x: x0 + (A.x < T.x ? -8 : 8), duration: 140, yoyo: true });
    await this.tw({ targets: [b1, b2], scaleY: '*=4.4', duration: 160, yoyo: true, hold: 220 });
    b1.destroy(); b2.destroy();
    this.s.cameras.main.flash(220, 255, 195, 240);
    this.impact(T, 0xff70d0, 2.7);
    this.v.rays(T.x, T.y, 0xffe460, 14, 1.4, 580);
    this.shake(400, 14);
    await Promise.all([
      this.hitReact(t, 0xff94e0, 4.5, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 240, ease: 'Sine.InOut' }),
    ]);
  }
  /** 사이코 제네시스 (실험체 001 · 진명 ZENITH 고유기!): 컷인 + 거대 초능력 특이점 구체 투척 & 시공간 대폭발! */
  async fx_psychonova(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    else sfx.play('roar');
    this.v.vignette(0x18042c, 0.96, 1950);
    await this.legendCutIn(a, '사이코 제네시스', 0xe070ff, 0x280848);
    await this.tw({ targets: a, y: y0 - 20, scaleX: sx0 * 1.14, scaleY: sy0 * 1.14, duration: 260, ease: 'Cubic.Out' });
    this.afterimage(a, 0xe070ff, 460, 1.2);
    const Ac = { x: A.x, y: A.y - 22 };
    // 거대 사이킥 에너지 구체 응축 (뮤츠 사이코브레이크 오마주!)
    sfx.play('sk_psy');
    const nova = this.orb(0xd858ff, 0.3).setPosition(Ac.x, Ac.y);
    await this.tw({ targets: nova, scale: 2.3, duration: 420, ease: 'Back.Out' });
    this.v.ring(Ac.x, Ac.y, 0xff78f0, 2.8, 420, 0.7);
    await this.projectile(nova as unknown as Movable, Ac, T, 280, 12, 0, 0, { tex: 'vfx_star', color: [0xffffff, 0xff78f0, 0x9858ff], scale: [0.34, 0.04], life: 280, freq: 8 });
    sfx.play('sk_genesis');
    this.s.cameras.main.flash(260, 240, 160, 255);
    for (let i = 0; i < 4; i++) this.s.time.delayedCall(i * 75, () => this.v.ring(T.x, T.y, i % 2 ? 0xff78f0 : 0x70f0ff, 2.4 + i * 0.75, 560, 0.8));
    this.v.rays(T.x, T.y, 0xe870ff, 16, 1.6, 680, 35);
    this.v.burst(T.x, T.y, { tex: 'vfx_star', count: 28, speed: [60, 165], life: 780, scale: [0.36, 0], color: [0xffffff, 0xff78f0, 0x9858ff, 0x68f4ff], rotate: true });
    this.impact(T, 0xe870ff, 3.0);
    this.shake(480, 16);
    await Promise.all([
      this.hitReact(t, 0xf088ff, 5, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 280, ease: 'Sine.InOut' }),
    ]);
  }

  // ── 독 (Poison) ──
  /** 독침: 민첩 반동 + 보라 독침 6발 고속 연사! */
  async fx_poisonsting(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_poison');
    void this.castRecoil(a, T, 0xb858e8);
    const rot = Phaser.Math.Angle.Between(A.x, A.y, T.x, T.y);
    const shots: Promise<void>[] = [];
    for (let i = 0; i < 6; i++) {
      const needle = this.s.add.image(A.x, A.y, 'vfx_streak').setTint(i % 2 ? 0xc058f0 : 0x68f080).setRotation(rot).setScale(0.24, 0.14).setDepth(32);
      const end = { x: T.x + rnd(-10, 10), y: T.y + rnd(-8, 8) };
      shots.push(this.projectile(needle, A, end, 220, 4, 0, i * 40).then(() => this.impact(end, 0xb858e8, 0.45)));
    }
    await Promise.all(shots);
    await this.hitReact(t, 0xc068f0, 2.5, 3);
  }
  /** 독엄니: 독성 녹보라 잔상 돌진 + 맹독 송곳니 깨물기! */
  async fx_venomfang(a: Spr, t: Spr, _A: Pt, T: Pt) {
    this.afterimage(a, 0x58e878, 260, 1.1);
    void this.lunge(a, T, 0.48, 110);
    await this.wait(85);
    sfx.play('sk_poison');
    const topJaw = this.s.add.graphics().setDepth(33);
    const botJaw = this.s.add.graphics().setDepth(33);
    const drawJaw = (g: Phaser.GameObjects.Graphics, dir: number) => {
      g.fillStyle(0x4a1878, 0.95);
      for (const dx of [-10, 0, 10]) g.fillTriangle(dx - 4, 0, dx + 4, 0, dx, dir * 11);
      g.fillStyle(0x68ff88, 1);
      for (const dx of [-10, 0, 10]) g.fillTriangle(dx - 1.8, 0, dx + 1.8, 0, dx, dir * 8);
    };
    drawJaw(topJaw, 1); drawJaw(botJaw, -1);
    topJaw.setPosition(T.x, T.y - 18); botJaw.setPosition(T.x, T.y + 18);
    await Promise.all([this.tw({ targets: topJaw, y: T.y - 3, duration: 105 }), this.tw({ targets: botJaw, y: T.y + 3, duration: 105 })]);
    this.impact(T, 0x68f088, 1.45);
    this.v.burst(T.x, T.y, { tex: 'vfx_drop', count: 14, speed: [35, 85], life: 380, scale: [0.35, 0.12], color: [0xb858f0, 0x58f078], gravity: 180 });
    this.fade(topJaw, 200); this.fade(botJaw, 200);
    await this.hitReact(t, 0x70f888, 3, 3);
  }
  /** 오물파도: 보랏빛 독성 해일이 전장을 휩쓸고 거품 폭발! */
  async fx_sludgewave(a: Spr, t: Spr, A: Pt, T: Pt) {
    sfx.play('sk_poison');
    await this.fx_wave(a, t, A, T, 0x9442c8, true);
    this.v.burst(T.x, T.y, { tex: 'vfx_smoke', count: 10, speed: [18, 52], life: 560, scale: [0.2, 0.48], alpha: [0.75, 0], color: [0x9442c8, 0x58d878], add: false });
  }
  /** 녹기방벽: 시전자가 보랏빛 액체막으로 일렁이며 방어력 대폭 상승! */
  async fx_acidarmor(a: Spr) {
    sfx.play('sk_poison');
    const p = this.center(a), sx0 = a.scaleX, sy0 = a.scaleY;
    const shield = this.s.add.ellipse(p.x, p.y, 42, 46, 0x9c48d8, 0.25).setStrokeStyle(1.6, 0x68f888, 0.95).setDepth(32);
    await this.tw({ targets: a, scaleX: sx0 * 1.16, scaleY: sy0 * 0.86, duration: 180, yoyo: true, repeat: 1, onComplete: () => a.setScale(sx0, sy0) });
    this.v.burst(p.x, p.y, { tex: 'vfx_dot', count: 14, speed: [12, 34], life: 480, scale: [0.18, 0], color: [0xc870ff, 0x68f888] });
    this.fade(shield, 260);
  }
  /** 바이오해저드: 독성 가스 구름 + 3연 맹독 간헐천 폭출! */
  async fx_biohazard(a: Spr, t: Spr, _A: Pt, T: Pt) {
    await this.castStomp(a, 0x68f080);
    sfx.play('sk_poison');
    this.v.vignette(0x200a34, 0.82, 1050);
    const f = this.feet(t);
    for (const dx of [-18, 0, 18]) {
      const geyser = this.s.add.image(f.x + dx, f.y + 4, 'vfx_glow').setOrigin(0.5, 0.92).setTint(dx === 0 ? 0x58f080 : 0xa848e0).setBlendMode(Phaser.BlendModes.ADD).setScale(0.42, 0.1).setDepth(31);
      void this.tw({ targets: geyser, scaleY: 2.4, duration: 200, ease: 'Cubic.Out', onComplete: () => this.fade(geyser, 320) });
      this.v.burst(f.x + dx, f.y - 12, { tex: 'vfx_smoke', count: 7, speed: [22, 65], life: 580, scale: [0.18, 0.48], alpha: [0.75, 0], color: [0x9442c8, 0x58e878], add: false, gravity: -20 });
      await this.wait(85);
    }
    this.impact(T, 0x68f080, 2.0);
    this.shake(280, 10);
    await this.hitReact(t, 0x70f888, 4, 4);
  }
  /** 바이오 멜트다운 (바이오닉스 전용기): 컷인 + 실험실 경고 섬광 + 맹독 초폭발! */
  async fx_biocataclysm(a: Spr, t: Spr, A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    sfx.play('alarm');
    this.v.vignette(0x180828, 0.94, 1850);
    await this.legendCutIn(a, '바이오 멜트다운', 0x58f080, 0x260c3c);
    await this.fx_biohazard(a, t, A, T);
    this.s.cameras.main.flash(200, 140, 255, 165);
    this.v.rays(T.x, T.y, 0x68f088, 14, 1.5, 560);
    this.shake(380, 14);
    await Promise.all([
      this.hitReact(t, 0x68ff88, 4.5, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 240, ease: 'Sine.InOut' }),
    ]);
  }
  /** 공존의 교향곡 (하모니아 고유기): 컷인 + 황금 오선지 선율 + 일곱 빛깔 축복의 광휘 폭발! */
  async fx_harmonysymphony(a: Spr, t: Spr, _A: Pt, T: Pt) {
    const x0 = a.x, y0 = a.y, sx0 = a.scaleX, sy0 = a.scaleY;
    if (this.curSpecies) sfx.cry(this.curSpecies);
    this.v.vignette(0x281038, 0.88, 1850);
    await this.legendCutIn(a, '공존의 교향곡', 0xffe468, 0x3a1844);
    await this.tw({ targets: a, y: y0 - 18, scaleX: sx0 * 1.12, scaleY: sy0 * 1.12, duration: 260, ease: 'Cubic.Out' });
    this.afterimage(a, 0xffb8e0, 420, 1.18);
    sfx.play('sk_mooncharm');
    const noteCols = [0xff94c8, 0xffe468, 0x68f0c8, 0x88c8ff];
    for (let i = 0; i < 4; i++) {
      this.s.time.delayedCall(i * 95, () => {
        this.v.ring(T.x, T.y, noteCols[i], 2.2 + i * 0.6, 560, 0.75);
        this.v.burst(T.x, T.y, { tex: 'vfx_petal', count: 10, speed: [40, 100], life: 640, scale: [0.46, 0.2], color: [noteCols[i], 0xffffff], add: false, rotate: true });
      });
    }
    await this.wait(420);
    sfx.play('sk_genesis');
    this.s.cameras.main.flash(240, 255, 235, 245);
    this.v.rays(T.x, T.y, 0xffe878, 16, 1.6, 660, 30);
    this.impact(T, 0xffb8e0, 2.8);
    this.shake(380, 12);
    await Promise.all([
      this.hitReact(t, 0xffe8f4, 4.5, 5),
      this.tw({ targets: a, x: x0, y: y0, scaleX: sx0, scaleY: sy0, duration: 260, ease: 'Sine.InOut' }),
    ]);
  }
}
