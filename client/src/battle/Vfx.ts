// 배틀 VFX 도구 — 부드러운 빛 · 불꽃 · 연기 · 파편 파티클 (텍스처는 실행 중에 캔버스로 만들고 LINEAR 필터)
//   픽셀 아트 몸체 위에 겹쳐지는 '빛'은 매끄럽게 보여야 고급스러워 보이므로 pixelArt(NEAREST) 대신 LINEAR 로 그림
import Phaser from 'phaser';

type Pt = { x: number; y: number };
export type VfxTex = 'vfx_glow' | 'vfx_dot' | 'vfx_flare' | 'vfx_smoke' | 'vfx_ring' | 'vfx_flame' | 'vfx_leaf' | 'vfx_drop' | 'vfx_shard' | 'vfx_petal' | 'vfx_streak' | 'vfx_star';

/** 캔버스 텍스처 한 번만 생성 */
function ensureTextures(s: Phaser.Scene) {
  if (s.textures.exists('vfx_star')) return;
  const make = (key: VfxTex, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const t = s.textures.createCanvas(key, w, h); if (!t) return;
    draw(t.getContext()); t.refresh(); t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  };
  const radial = (g: CanvasRenderingContext2D, cx: number, cy: number, r: number, stops: [number, string][]) => {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); for (const [o, c] of stops) gr.addColorStop(o, c); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  };
  make('vfx_glow', 64, 64, (g) => radial(g, 32, 32, 32, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.65)'], [0.6, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']]));
  make('vfx_dot', 16, 16, (g) => radial(g, 8, 8, 8, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]));
  make('vfx_flare', 64, 64, (g) => {
    radial(g, 32, 32, 14, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    for (const [w, h] of [[64, 5], [5, 64]]) { const gr = g.createLinearGradient(32 - w / 2, 32 - h / 2, 32 + w / 2, 32 + h / 2); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(32 - w / 2, 32 - h / 2, w, h); }
  });
  make('vfx_smoke', 64, 64, (g) => {
    for (const [x, y, r, a] of [[32, 34, 22, 0.55], [22, 28, 14, 0.4], [42, 26, 15, 0.4], [30, 20, 12, 0.35], [40, 40, 13, 0.35]] as const) radial(g, x, y, r, [[0, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)']]);
  });
  make('vfx_ring', 64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 20, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  make('vfx_flame', 32, 48, (g) => {
    const gr = g.createRadialGradient(16, 34, 1, 16, 30, 18); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(16, 2); g.bezierCurveTo(24, 16, 30, 26, 28, 36); g.bezierCurveTo(26, 46, 6, 46, 4, 36); g.bezierCurveTo(2, 26, 8, 16, 16, 2); g.fill();
  });
  make('vfx_leaf', 20, 10, (g) => { g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath(); g.ellipse(10, 5, 9, 4, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(160,160,160,0.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(2, 5); g.lineTo(18, 5); g.stroke(); });
  make('vfx_drop', 12, 16, (g) => { const gr = g.createRadialGradient(5, 10, 0, 6, 10, 7); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.5)'); g.fillStyle = gr; g.beginPath(); g.moveTo(6, 0); g.quadraticCurveTo(12, 9, 11, 11); g.arc(6, 10.5, 5, 0.2, Math.PI - 0.2); g.quadraticCurveTo(0, 9, 6, 0); g.fill(); });
  make('vfx_shard', 14, 14, (g) => { g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath(); g.moveTo(2, 9); g.lineTo(6, 1); g.lineTo(13, 4); g.lineTo(11, 12); g.lineTo(4, 13); g.closePath(); g.fill(); g.fillStyle = 'rgba(120,120,120,0.55)'; g.beginPath(); g.moveTo(11, 12); g.lineTo(13, 4); g.lineTo(8, 8); g.closePath(); g.fill(); });
  make('vfx_petal', 14, 12, (g) => { g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath(); g.moveTo(7, 11); g.bezierCurveTo(0, 7, 1, 1, 5, 2); g.quadraticCurveTo(7, 3, 9, 2); g.bezierCurveTo(13, 1, 14, 7, 7, 11); g.fill(); });
  make('vfx_streak', 64, 8, (g) => { const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 2, 64, 4); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(8, 0, 52, 8); });
  make('vfx_star', 32, 32, (g) => {
    radial(g, 16, 16, 16, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
    g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4 : 11; g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); }
    g.closePath(); g.fill();
  });
}

export interface BurstOpt {
  tex?: VfxTex; count?: number; speed?: [number, number]; angle?: [number, number]; life?: [number, number] | number;
  scale?: [number, number]; alpha?: [number, number]; color?: number[]; add?: boolean; gravity?: number;
  rotate?: [number, number] | boolean; spread?: number; spreadY?: number; delay?: number; depth?: number;
}

export class Vfx {
  constructor(private s: Phaser.Scene) { ensureTextures(s); }

  /** 한 번 터지는 파티클 */
  burst(x: number, y: number, o: BurstOpt = {}) {
    const life = typeof o.life === 'number' ? o.life : o.life ?? [280, 520];
    const lifeMax = typeof life === 'number' ? life : life[1];
    const fire = () => {
      const em = this.s.add.particles(x, y, o.tex ?? 'vfx_dot', {
        speed: { min: o.speed?.[0] ?? 20, max: o.speed?.[1] ?? 60 },
        angle: { min: o.angle?.[0] ?? 0, max: o.angle?.[1] ?? 360 },
        lifespan: typeof life === 'number' ? life : { min: life[0], max: life[1] },
        scale: { start: o.scale?.[0] ?? 0.25, end: o.scale?.[1] ?? 0 },
        alpha: { start: o.alpha?.[0] ?? 1, end: o.alpha?.[1] ?? 0 },
        ...(o.color && o.color.length > 1 ? { color: o.color, colorEase: 'Quad.Out' } : o.color ? { tint: o.color[0] } : {}),
        blendMode: o.add === false ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD,
        gravityY: o.gravity ?? 0,
        rotate: o.rotate === true ? { min: 0, max: 360 } : o.rotate ? { min: o.rotate[0], max: o.rotate[1] } : 0,
        ...(o.spread ? { emitZone: { type: 'random', source: new Phaser.Geom.Ellipse(0, 0, o.spread * 2, (o.spreadY ?? o.spread) * 2) } as Phaser.Types.GameObjects.Particles.EmitZoneData } : {}),
        emitting: false,
      }).setDepth(o.depth ?? 30);
      em.explode(o.count ?? 12);
      this.s.time.delayedCall(lifeMax + 80, () => em.destroy());
    };
    if (o.delay) this.s.time.delayedCall(o.delay, fire); else fire();
  }
  /** 따라다니는 꼬리 (탄 · 돌진). 멈추면 남은 파티클만 사라짐 */
  trail(target: Phaser.GameObjects.Components.Transform, o: BurstOpt & { freq?: number } = {}) {
    const life = typeof o.life === 'number' ? o.life : o.life ?? [200, 360];
    const em = this.s.add.particles(0, 0, o.tex ?? 'vfx_dot', {
      follow: target as never,
      speed: { min: o.speed?.[0] ?? 2, max: o.speed?.[1] ?? 12 },
      angle: { min: o.angle?.[0] ?? 0, max: o.angle?.[1] ?? 360 },
      lifespan: typeof life === 'number' ? life : { min: life[0], max: life[1] },
      scale: { start: o.scale?.[0] ?? 0.22, end: o.scale?.[1] ?? 0 },
      alpha: { start: o.alpha?.[0] ?? 0.9, end: o.alpha?.[1] ?? 0 },
      ...(o.color && o.color.length > 1 ? { color: o.color, colorEase: 'Quad.Out' } : o.color ? { tint: o.color[0] } : {}),
      blendMode: o.add === false ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD,
      gravityY: o.gravity ?? 0,
      rotate: o.rotate === true ? { min: 0, max: 360 } : 0,
      frequency: o.freq ?? 16,
      ...(o.spread ? { emitZone: { type: 'random', source: new Phaser.Geom.Circle(0, 0, o.spread) } as Phaser.Types.GameObjects.Particles.EmitZoneData } : {}),
    }).setDepth(o.depth ?? 29);
    const lifeMax = typeof life === 'number' ? life : life[1];
    return () => { em.stop(); this.s.time.delayedCall(lifeMax + 60, () => em.destroy()); };
  }
  /** 부드러운 빛 번쩍 */
  glow(x: number, y: number, color: number, size = 1, ms = 320, alpha = 0.95, depth = 31) {
    const g = this.s.add.image(x, y, 'vfx_glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.25 * size).setAlpha(alpha).setDepth(depth);
    this.s.tweens.add({ targets: g, scale: 0.75 * size, alpha: 0, duration: ms, ease: 'Quad.Out', onComplete: () => g.destroy() });
    return g;
  }
  /** 십자 렌즈 플레어 */
  flare(x: number, y: number, color: number, size = 1, ms = 280) {
    const f = this.s.add.image(x, y, 'vfx_flare').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.15 * size).setDepth(32);
    this.s.tweens.add({ targets: f, scale: 0.55 * size, alpha: 0, angle: 30, duration: ms, ease: 'Cubic.Out', onComplete: () => f.destroy() });
  }
  /** 퍼지는 충격파 고리 */
  ring(x: number, y: number, color: number, size = 1, ms = 380, flatten = 0.75) {
    const r = this.s.add.image(x, y, 'vfx_ring').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.1 * size, 0.1 * size * flatten).setDepth(31);
    this.s.tweens.add({ targets: r, scaleX: 0.7 * size, scaleY: 0.7 * size * flatten, alpha: 0, duration: ms, ease: 'Cubic.Out', onComplete: () => r.destroy() });
  }
  /** 사방으로 뻗는 빛줄기 */
  rays(x: number, y: number, color: number, n = 8, len = 1, ms = 420, spin = 20) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360 + Phaser.Math.Between(-8, 8);
      const r = this.s.add.image(x, y, 'vfx_streak').setOrigin(0, 0.5).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAngle(a).setScale(0.05, 0.5).setDepth(31);
      this.s.tweens.add({ targets: r, scaleX: 0.55 * len, alpha: 0, angle: a + spin, duration: ms, ease: 'Cubic.Out', onComplete: () => r.destroy() });
    }
  }
  /** 맞는 순간: 빛 + 플레어 + 충격파 + 불티 */
  hit(p: Pt, color: number, power = 1) {
    this.glow(p.x, p.y, color, 1.1 * power, 260);
    this.glow(p.x, p.y, 0xffffff, 0.55 * power, 160);
    this.flare(p.x, p.y, 0xffffff, power);
    this.ring(p.x, p.y, color, 1.1 * power, 360);
    this.burst(p.x, p.y, { tex: 'vfx_dot', count: Math.round(10 + power * 8), speed: [40 * power, 110 * power], life: [180, 420], scale: [0.22, 0], color: [0xffffff, color], gravity: 60 });
  }
  /** 피어오르는 연기 (보통 섞기) */
  smoke(x: number, y: number, color = 0x8a8078, count = 6, size = 1) {
    this.burst(x, y, { tex: 'vfx_smoke', count, speed: [6, 22], angle: [200, 340], life: [500, 900], scale: [0.18 * size, 0.42 * size], alpha: [0.55, 0], color: [color], add: false, gravity: -18, rotate: true, spread: 6 });
  }
  /** 불길: 타오르며 올라가는 불꽃 + 불티 */
  fire(x: number, y: number, power = 1, spread = 10) {
    this.burst(x, y, { tex: 'vfx_flame', count: Math.round(14 * power), speed: [6, 26], angle: [250, 290], life: [320, 620], scale: [0.42 * power, 0.05], alpha: [1, 0], color: [0xfff6c8, 0xffb43a, 0xf0561c, 0x6a1a08], gravity: -90, spread, spreadY: 3 });
    this.burst(x, y - 4, { tex: 'vfx_dot', count: Math.round(10 * power), speed: [30, 80], angle: [230, 310], life: [300, 700], scale: [0.14, 0], color: [0xfff4c0, 0xff7a2a], gravity: -40, spread });
  }
  /** 화면 가장자리 어둡게 / 색 비네트 */
  vignette(color: number, alpha = 0.5, ms = 600) {
    const cam = this.s.cameras.main;
    const v = this.s.add.image(cam.midPoint.x, cam.midPoint.y, 'vfx_ring').setTint(color).setScale(9, 5.6).setAlpha(0).setDepth(49);
    this.s.tweens.add({ targets: v, alpha, duration: ms * 0.3, yoyo: true, hold: ms * 0.4, onComplete: () => v.destroy() });
  }
  /** 기 모으기: 주위에서 빛 알갱이가 빨려 들어옴 */
  charge(p: Pt, color: number, ms = 420) {
    for (let i = 0; i < 14; i++) {
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2), d = Phaser.Math.FloatBetween(18, 30);
      const dot = this.s.add.image(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 'vfx_dot').setTint(i % 3 ? color : 0xffffff).setBlendMode(Phaser.BlendModes.ADD).setScale(0.2).setDepth(30).setAlpha(0);
      this.s.tweens.add({ targets: dot, x: p.x, y: p.y, alpha: { from: 0, to: 1 }, scale: 0.08, duration: ms * 0.8, delay: (i * ms * 0.2) / 14, ease: 'Quad.In', onComplete: () => dot.destroy() });
    }
    const g = this.s.add.image(p.x, p.y, 'vfx_glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.05).setAlpha(0.9).setDepth(30);
    this.s.tweens.add({ targets: g, scale: 0.4, duration: ms, ease: 'Quad.In', onComplete: () => { g.destroy(); this.glow(p.x, p.y, color, 0.9, 200); } });
    return new Promise<void>((r) => this.s.time.delayedCall(ms, r));
  }
}
