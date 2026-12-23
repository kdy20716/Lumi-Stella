import Phaser from 'phaser';
import { SPECIES } from '@shared/data';
import { STARTER_LUMI_SET } from '@shared/bmShop';
import type { BattleLog, BattleUpdate, CreatureView } from '@shared/types';
import type { Authority } from '../net/Authority';
import { BattleUI } from '../ui/BattleUI';
import { sfx } from '../audio/Sfx';
import { MoveFx, shakePx } from '../battle/MoveFx';
import {
  attachIdleMotion,
  attachLegendAura,
  isLegendSpecies,
  playLegendEntrance,
  type IdleMotionHandle,
  type LegendAuraHandle,
} from '../battle/LumiMotion';
import { music } from '../audio/Music';
import { attachOmniForm, type OmniFormHandle } from '../battle/OmniFormFx';

export interface BattleData { auth: Authority; update: BattleUpdate; onEnd: (ended: NonNullable<BattleUpdate['ended']>) => void }

const W = 240, H = 135;
/** 배틀용 고해상도 루미 시트 정보 (manifest.lumiHd) */
interface HdInfo { path: string; frameWidth: number; frameHeight: number; frames: number; legend?: boolean; back?: boolean }
const hdKey = (id: string) => `lumihd_${id}`;
/** 스프라이트에 입힐 모습: 텍스처 · 애니 · 배율 · 발끝 기준 */
interface Look { key: string; frame: number; anim: string; scale: number; originY: number; legend: boolean }
const FOE = { x: 172, y: 88 }, ME = { x: 62, y: 124 };

/** 배틀 씬: 배경/루미 스프라이트 연출은 2D Phaser, 체력·메뉴·메시지는 DOM(BattleUI) */
export class BattleScene extends Phaser.Scene {
  private ui!: BattleUI;
  private data_!: BattleData;
  private foe!: Phaser.GameObjects.Sprite;
  private me!: Phaser.GameObjects.Sprite;
  private trainerSprite?: Phaser.GameObjects.Sprite;
  private foeShadow!: Phaser.GameObjects.Ellipse;
  private meShadow!: Phaser.GameObjects.Ellipse;
  private busy = false;
  private moveFx!: MoveFx;
  private motionPaused = false;
  private foeMotion?: IdleMotionHandle;
  private meMotion?: IdleMotionHandle;
  private foeAura?: LegendAuraHandle;
  private meAura?: LegendAuraHandle;

  constructor() { super('Battle'); }

  /** 고해상도 그림은 전설 · 환상만 (일반 루미는 32px 설계를 키운 거라 도형이 그대로 드러나서 예전 도트 그림을 씀) */
  private hdTable(): Record<string, HdInfo> {
    const all = ((this.cache.json.get('manifest') as { lumiHd?: Record<string, HdInfo> } | undefined)?.lumiHd) ?? {};
    return Object.fromEntries(Object.entries(all).filter(([, i]) => i.legend));
  }
  /** 고해상도 시트를 불러온 뒤: 부드러운 필터 + 애니 등록 */
  private readyHd(id: string) {
    const key = hdKey(id), info = this.hdTable()[id];
    if (!info || !this.textures.exists(key)) return;
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    const loop = (k: string, frames: number[], fps: number) => { if (!this.anims.exists(k)) this.anims.create({ key: k, frames: frames.map((f) => ({ key, frame: f })), frameRate: fps, repeat: -1 }); };
    if (info.legend) loop(`${key}:idle`, Array.from({ length: info.frames }, (_, i) => i), 5);
    else { loop(`${key}:down`, [0, 1], 4); loop(`${key}:left`, [2, 3], 4); loop(`${key}:up`, [4, 5], 4); }
  }
  private queueHd(id: string): boolean {
    const info = this.hdTable()[id], key = hdKey(id);
    if (!info || this.textures.exists(key)) return false;
    this.load.spritesheet(key, info.path, { frameWidth: info.frameWidth, frameHeight: info.frameHeight });
    return true;
  }
  /** 배틀 시작 전에 상대 · 내 파티 루미의 고해상도 그림을 미리 받음 (초전설은 전용 뒷모습 시트도 함께 프리로드) */
  preload() {
    const data = this.sys.settings.data as BattleData | undefined;
    if (!data?.update) return;
    const v = data.update.view, coord = data.auth.me.lumiCoord ?? '';
    const ids = new Set<string>([v.foe.species, v.me.species, ...(v.party ?? []).map((m) => m.species)]);
    const myIds = [v.me.species, ...(v.party ?? []).map((m) => m.species)];
    for (const sp of myIds) if (this.hdTable()[`${sp}_back`]) ids.add(`${sp}_back`);
    if (coord) for (const sp of [...ids]) if (STARTER_LUMI_SET.has(sp)) ids.add(`${sp}_${coord}`);
    for (const id of ids) this.queueHd(id);
    this.load.once('complete', () => { for (const id of ids) this.readyHd(id); });
  }
  /** 도중에 새로 나온 루미(트레이너의 다음 루미 등): 뒤에서 받아 오고, 다 받으면 그림 교체 */
  private ensureHd(id: string, then: () => void) {
    if (!this.queueHd(id)) return;
    const key = hdKey(id);
    this.load.once(`filecomplete-spritesheet-${key}`, () => { this.readyHd(id); if (this.scene.isActive()) then(); });
    this.load.start();
  }
  /** 시트 키(lumi_xxx) → 실제로 쓸 모습 (내 초전설은 전용 뒷모습 96px/192px 시트 우선 사용!) */
  private look(sheetKey: string, side: 'me' | 'foe'): Look {
    const id = sheetKey.replace(/^lumi_/, '');
    const table = this.hdTable();
    const baseScale = side === 'me' ? 2 : 1.6;
    const isSemi = SPECIES[id]?.legend === 'semi';
    // 내 편 초전설은 전용 뒷모습(back) 고해상도 시트 우선 적용
    if (side === 'me') {
      const backId = `${id}_back`;
      const backInfo = table[backId], bhk = hdKey(backId);
      if (backInfo && this.textures.exists(bhk)) {
        return { key: bhk, frame: 0, anim: backInfo.frames > 1 ? `${bhk}:idle` : '', scale: (baseScale * 38) / backInfo.frameWidth, originY: 92 / 96, legend: true };
      }
      const bigBackKey = `lumi_big_${id}_back`;
      if (this.textures.exists(bigBackKey)) {
        return { key: bigBackKey, frame: 0, anim: this.anims.exists(`${bigBackKey}:idle`) ? `${bigBackKey}:idle` : '', scale: 0.79, originY: 92 / 96, legend: true };
      }
    }
    const info = table[id], hk = hdKey(id);
    if (info && this.textures.exists(hk)) {
      // 전설·환상(90px) > 준전설(72px) > 일반 루미(51px) 단계별 크기 차등 적용
      if (info.legend) return { key: hk, frame: 0, anim: info.frames > 1 ? `${hk}:idle` : '', scale: side === 'foe' ? (isSemi ? 72 : 90) / info.frameWidth : (baseScale * (isSemi ? 33 : 36)) / info.frameWidth, originY: info.frames === 1 ? 0.94 : 92 / 96, legend: true };
      return { key: hk, frame: side === 'me' ? 4 : 0, anim: `${hk}:${side === 'me' ? 'up' : 'down'}`, scale: (baseScale * 32) / info.frameWidth, originY: 30 / 32, legend: false };
    }
    const bigKey = `lumi_big_${id}`;
    if (side === 'foe' && this.textures.exists(bigKey)) return { key: bigKey, frame: 0, anim: `${bigKey}:idle`, scale: isSemi ? 0.74 : 0.92, originY: 92 / 96, legend: true };
    return { key: sheetKey, frame: side === 'me' ? 4 : 0, anim: `${sheetKey}:${side === 'me' ? 'up' : 'down'}`, scale: baseScale, originY: 30 / 32, legend: false };
  }
  private wear(s: Phaser.GameObjects.Sprite, l: Look) {
    s.setTexture(l.key, l.frame).setOrigin(0.5, l.originY).setScale(l.scale);
    if (this.anims.exists(l.anim)) s.play(l.anim);
  }

  create(data: BattleData) {
    this.data_ = data;
    this.moveFx = new MoveFx(this);
    // 개발 서버 전용: 기술 연출 미리보기 (__battleFx('meteor'))
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__battleScene = this;
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__battleFx = (move: string, side: 'me' | 'foe' = 'me') => this.moveFx.play(move, side === 'me' ? this.me : this.foe, side === 'me' ? this.foe : this.me);
    const v = data.update.view;
    const cam = this.cameras.main;
    const bgImg = this.add.image(W / 2, H / 2, `battle_${v.bg}`).setOrigin(0.5, 0.5);
    const fit = () => {
      const vv = window.visualViewport;
      const vw = Math.max(1, Math.round(vv?.width || window.innerWidth));
      const vh = Math.max(1, Math.round(vv?.height || window.innerHeight));
      if (Math.round(this.scale.width) !== vw || Math.round(this.scale.height) !== vh) {
        this.scale.resize(vw, vh);
      }
      const sw = Math.max(1, this.scale.width || vw);
      const sh = Math.max(1, this.scale.height || vh);
      cam.setViewport(0, 0, sw, sh);
      // 가로가 긴 모바일(20:9 등)에서도 내/상대 루미와 기술 연출이 화면 중앙에 깔끔히 잡히고 좌우 검은 여백이 없도록 배경 확장
      const z = Math.max(1, Math.min(sw / W, (sh + 28) / H));
      cam.setZoom(z);
      cam.centerOn(W / 2, H / 2 + 12);
      const bgScale = Math.max(1, sw / (W * z), (sh / z) / H);
      bgImg.setScale(bgScale);
    };
    fit();
    const rafId = requestAnimationFrame(fit);
    const onWinResize = () => { fit(); window.setTimeout(fit, 140); };
    this.scale.on('resize', fit);
    window.addEventListener('resize', onWinResize);
    window.addEventListener('orientationchange', onWinResize);
    window.visualViewport?.addEventListener('resize', onWinResize);
    this.events.once('shutdown', () => {
      cancelAnimationFrame(rafId);
      this.scale.off('resize', fit);
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('orientationchange', onWinResize);
      window.visualViewport?.removeEventListener('resize', onWinResize);
    });
    cam.setBackgroundColor('#0b0d18');
    this.foeShadow = this.add.ellipse(FOE.x, FOE.y + 1, 34, 7, 0x203018, 0.35);
    this.meShadow = this.add.ellipse(ME.x, ME.y + 1, 42, 9, 0x203018, 0.35);
    this.foe = this.add.sprite(FOE.x + 140, FOE.y, `lumi_${v.foe.species}`, 0);
    this.skinFoe(v.foe.species, !!v.foe.shiny);
    this.me = this.add.sprite(ME.x - 140, ME.y, this.mySheetKey(v.me.species), 4);
    this.wearMe(v.me.species);
    this.setupMeVisual(v.me.species, !!v.me.shiny);

    this.trainerSprite = undefined;
    if (v.trainer) {
      this.trainerSprite = this.add.sprite(FOE.x + 30, FOE.y, v.trainer.sprite, 0).setOrigin(0.5, 39 / 48).setScale(1.4);
      this.foe.setAlpha(0);
    }

    this.ui = new BattleUI();
    this.ui.setView(v);
    this.ui.hideSide('foe'); this.ui.hideSide('me');
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if ([' ', 'Enter', 'e', 'E', 'z', 'Z'].includes(e.key)) this.ui.advance();
    });
    this.input.on('pointerdown', () => this.ui.advance());
    this.events.once('shutdown', () => {
      this.ui.destroy();
      this.foeMotion?.destroy(); this.meMotion?.destroy();
      this.foeAura?.destroy(); this.meAura?.destroy();
      this.meOmniForm?.destroy(); this.foeOmniForm?.destroy();
      this.meShinyTimer?.remove(false); this.foeShinyTimer?.remove(false);
      this.input.keyboard?.off('keydown'); this.input.off('pointerdown');
    });

    // 등장 연출
    this.motionPaused = true;
    cam.flash(250, 255, 255, 255);
    this.tweens.add({ targets: this.foe, x: FOE.x, duration: this.big ? 1100 : 700, ease: 'Cubic.Out' });
    if (this.big) playLegendEntrance(this, this.foe, v.foe.species, FOE.x, FOE.y);
    this.tweens.add({ targets: this.me, x: ME.x, duration: 700, ease: 'Cubic.Out' });
    this.time.delayedCall(720, async () => {
      try {
        if (this.trainerSprite) {
          await this.ui.say(data.update.log[0] && data.update.log[0].t === 'text' ? data.update.log[0].text : '', 600);
          this.tweens.add({ targets: this.trainerSprite, x: FOE.x + 140, alpha: 0, duration: 450 });
          this.foe.setAlpha(1); this.popIn(this.foe);
          if (this.big) playLegendEntrance(this, this.foe, v.foe.species, FOE.x, FOE.y);
          else { sfx.cry(v.foe.species); this.foeMotion?.playSignature(); }
          this.time.delayedCall(650, () => sfx.cry(v.me.species));   // 이어서 내 루미도 한 번 울음
          await this.run(data.update.log.slice(1));
        } else {
          // 야생 루미 등장 울음 (몸짓이 건너뛰어져도 반드시 울리게 직접 호출 · 겹치면 Sfx 가 한 번만 울림)
          if (!this.big) { sfx.cry(v.foe.species); this.foeMotion?.playSignature(); }
          this.time.delayedCall(this.big ? 1400 : 650, () => sfx.cry(v.me.species));
          await this.run(data.update.log);
        }
      } catch (err) {
        console.warn('[battle] intro error:', err);
      }
      this.motionPaused = false;
      this.ui.setSide('foe', v.foe); this.ui.setSide('me', v.me);
      this.next(data.update);
    });
  }

  update(time: number) {
    const t = time / 1000;
    this.foeMotion?.update(t, this.motionPaused);
    this.meMotion?.update(t, this.motionPaused);
  }

  /** 상대 그림: 전설 · 환상은 큰 그림(96px 4프레임) + 다층 전설 아우라 + 종별 대기 모션 */
  private big = false;
  private foeScale = 1.6;
  private meScale = 2;
  private wearMe(species: string) {
    const sk = this.mySheetKey(species);
    const rawId = sk.replace(/^lumi_/, '');
    const l = this.look(sk, 'me');
    this.meScale = l.scale; this.wear(this.me, l);
    const needId = this.hdTable()[`${rawId}_back`] ? `${rawId}_back` : rawId;
    if (!l.key.startsWith('lumihd_') || (needId.endsWith('_back') && !l.key.endsWith('_back'))) {
      this.ensureHd(needId, () => { if (this.meSpecies === species) { this.wearMe(species); this.setupMeVisual(species, this.meShiny); } });
    }
  }
  private meShiny = false;
  private foeSpecies = '';
  private meSpecies = '';
  private meShinyTimer?: Phaser.Time.TimerEvent;
  private foeShinyTimer?: Phaser.Time.TimerEvent;
  private meOmniForm?: OmniFormHandle;
  private foeOmniForm?: OmniFormHandle;
  /** 이로치 루미: 배틀 내내 황금·무지개 별빛 반짝이 파티클을 지속적으로 뿜어냄 */
  private startShinyLoop(side: 'me' | 'foe', on: boolean) {
    if (side === 'me') { this.meShinyTimer?.remove(false); this.meShinyTimer = undefined; }
    else { this.foeShinyTimer?.remove(false); this.foeShinyTimer = undefined; }
    if (!on || !this.textures.exists('sparkle')) return;
    const base = side === 'me' ? ME : FOE;
    const cols = [0xffe066, 0xfff6a8, 0x9ef0ff, 0xffb8e6];
    const timer = this.time.addEvent({
      delay: 740,
      loop: true,
      callback: () => {
        const target = side === 'me' ? this.me : this.foe;
        if (!target.active || !target.visible) return;
        const ox = (Math.random() - 0.5) * 34;
        const oy = -8 - Math.random() * 26;
        const sp = this.add.image(base.x + ox, base.y + oy, 'sparkle')
          .setTint(cols[Math.floor(Math.random() * cols.length)])
          .setScale(0.22 + Math.random() * 0.18)
          .setAlpha(0.85)
          .setDepth(4)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({
          targets: sp,
          y: sp.y - (3 + Math.random() * 4),
          x: sp.x + (Math.random() - 0.5) * 4,
          scale: sp.scaleX * 1.15,
          alpha: 0,
          duration: 560 + Math.random() * 180,
          ease: 'Sine.easeOut',
          onComplete: () => sp.destroy(),
        });
      },
    });
    if (side === 'me') this.meShinyTimer = timer;
    else this.foeShinyTimer = timer;
  }
  private setupMeVisual(species: string, shiny = false) {
    this.meSpecies = species; this.meShiny = shiny;
    if (shiny) this.me.setTint(0xffe896);
    else this.me.clearTint();
    this.startShinyLoop('me', shiny);
    this.me.setDepth(2);
    this.meMotion?.destroy();
    this.meMotion = attachIdleMotion(this, this.me, this.meShadow, species, ME.x, ME.y, this.meScale);
    this.meAura?.destroy();
    this.meAura = isLegendSpecies(species)
      ? attachLegendAura(this, this.me, species, { x: ME.x, y: ME.y, scale: SPECIES[species]?.legend === 'semi' ? 0.72 : 0.9, baseDepth: 2 })
      : undefined;
  }
  private skinFoe(species: string, shiny = false, quiet = false) {
    this.foeSpecies = species;
    const l = this.look(`lumi_${species}`, 'foe');
    this.big = l.legend;
    this.foeScale = l.scale;
    this.wear(this.foe, l);
    if (!l.key.startsWith('lumihd_')) this.ensureHd(species, () => { if (this.foeSpecies === species && this.foe.visible) this.skinFoe(species, shiny, true); });
    if (shiny) {
      this.foe.setTint(0xffe896);
      if (!quiet && this.textures.exists('sparkle')) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const sp = this.add.image(FOE.x, FOE.y - 18, 'sparkle').setTint(0xffe066).setScale(0.9).setDepth(3).setBlendMode(Phaser.BlendModes.ADD);
          this.tweens.add({ targets: sp, x: FOE.x + Math.cos(a) * 28, y: FOE.y - 18 + Math.sin(a) * 20, alpha: 0, duration: 900, delay: 450, onComplete: () => sp.destroy() });
        }
      }
    } else {
      this.foe.clearTint();
    }
    this.startShinyLoop('foe', shiny);
    const isSemi = SPECIES[species]?.legend === 'semi';
    this.foeShadow.setScale(this.big ? (isSemi ? 1.55 : 2.1) : 1, this.big ? (isSemi ? 1.3 : 1.7) : 1);
    this.foe.setDepth(2);
    this.foeMotion?.destroy();
    this.foeMotion = attachIdleMotion(this, this.foe, this.foeShadow, species, FOE.x, FOE.y, this.foeScale);
    this.foeAura?.destroy();
    this.foeAura = (this.big || isLegendSpecies(species))
      ? attachLegendAura(this, this.foe, species, { x: FOE.x, y: FOE.y, scale: isSemi ? 0.8 : 1.05, baseDepth: 2 })
      : undefined;
  }

  private popIn(s: Phaser.GameObjects.Sprite) {
    // 튀어나오는 도중에 고해상도 그림으로 바뀌면 배율도 달라지므로, 목표 크기를 매번 지금 그림 기준으로 계산
    const goal = () => (s === this.me ? this.meScale : this.foeScale);
    s.setScale(0.2);
    this.tweens.addCounter({
      from: 0.2 / goal(), to: 1, duration: 280, ease: 'Back.Out',
      onUpdate: (tw: Phaser.Tweens.Tween) => { if (s.active) s.setScale(goal() * (tw.getValue() ?? 1)); },
      onComplete: () => { if (s.active) s.setScale(goal()); },
    });
    for (let i = 0; i < 6; i++) {
      const p = this.add.image(s.x, s.y - 16, 'sparkle');
      const a = (i / 6) * Math.PI * 2;
      this.tweens.add({ targets: p, x: p.x + Math.cos(a) * 22, y: p.y + Math.sin(a) * 16, alpha: 0, duration: 420, onComplete: () => p.destroy() });
    }
  }

  private next(up: BattleUpdate) {
    if (up.ended) { this.finish(up.ended); return; }
    this.ui.setView(up.view);
    if (up.view.mustSwitch) {
      this.ui.showSwitchPicker((i) => this.act({ kind: 'battleSwitch', index: i }));
      return;
    }
    this.ui.showMenu({
      move: (i, omni) => this.act({ kind: 'battleMove', index: i, omni }),
      item: (id) => this.act({ kind: 'battleItem', itemId: id }),
      swap: (i) => this.act({ kind: 'battleSwitch', index: i }),
      run: () => this.act({ kind: 'battleRun' }),
    });
  }

  private async act(a: Parameters<Authority['request']>[0]) {
    if (this.busy) return;
    this.busy = true; this.ui.hideMenu();
    try {
      const r = await this.data_.auth.request(a);
      if (r.battle) { await this.run(r.battle.log, r.battle.ended); this.busy = false; this.next(r.battle); return; }
      if (r.reason === 'no-battle') { this.busy = false; this.finish('run'); return; }
    } catch (err) {
      console.warn('[battle] action error:', err);
    }
    this.busy = false;
    this.next({ view: this.ui.view!, log: [] });
  }

  private finish(ended: NonNullable<BattleUpdate['ended']>) {
    let done = false;
    const endNow = () => { if (done) return; done = true; this.data_.onEnd(ended); this.scene.stop(); };
    this.cameras.main.fadeOut(400, 10, 12, 20);
    this.cameras.main.once('camerafadeoutcomplete', endNow);
    window.setTimeout(endNow, 700);
  }

  // ── 로그 재생 ──────────────────────────────────────
  private async run(log: BattleLog[], ended?: BattleUpdate['ended']) {
    // 이긴 배틀이면 마지막 상대가 쓰러지는 순간 승리 음악
    const lastFaint = ended === 'win' ? log.map((e) => e.t === 'faint' && e.side === 'foe').lastIndexOf(true) : -1;
    for (const [i, e] of log.entries()) {
      await this.play(e);
      if (i === lastFaint) music.play('victory');
      if (ended === 'caught' && e.t === 'throw' && e.success) music.play('victory');
    }
  }
  private wait(ms: number) { return new Promise<void>((r) => this.time.delayedCall(ms, r)); }

  private async play(e: BattleLog) {
    switch (e.t) {
      case 'text':
        if (/올라갔다|올랐다/.test(e.text)) sfx.play('buff'); else if (/떨어졌다/.test(e.text)) sfx.play('debuff'); else if (/레벨이/.test(e.text)) sfx.play('levelup'); else if (/승부에서 이겼다/.test(e.text)) sfx.play('win');
        await this.ui.say(e.text); break;
      case 'attack': await this.attackFx(e.side, e.move); break;
      case 'omni': {
        const s = e.side === 'me' ? this.me : this.foe;
        const base = e.side === 'me' ? ME : FOE;
        const bScale = e.side === 'me' ? this.meScale : this.foeScale;
        const col = e.mode === 'tera' ? 0x38bdf8 : 0xc084fc;
        sfx.play('levelup');
        shakePx(this.cameras.main, 260, 8);
        if (e.side === 'me') { this.meOmniForm?.destroy(); this.meOmniForm = undefined; }
        else { this.foeOmniForm?.destroy(); this.foeOmniForm = undefined; }
        const type = e.teraType ?? (e.side === 'me' ? this.ui.view?.me.type : this.ui.view?.foe.type) ?? '빛';
        const handle = attachOmniForm(this, s, e.side, e.mode, type, base.x, base.y, bScale);
        if (e.side === 'me') this.meOmniForm = handle;
        else this.foeOmniForm = handle;
        if (this.textures.exists('sparkle')) {
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2;
            const sp = this.add.image(s.x, s.y - 18, 'sparkle').setTint(col).setScale(1.15).setDepth(5.5).setBlendMode(Phaser.BlendModes.ADD);
            this.tweens.add({ targets: sp, x: s.x + Math.cos(a) * 38, y: s.y - 18 + Math.sin(a) * 28, alpha: 0, scale: 0.2, duration: 680, onComplete: () => sp.destroy() });
          }
        }
        await this.wait(620);
        break;
      }
      case 'status': {
        if (this.ui.view) {
          this.ui.view[e.side].status = e.status;
          this.ui.setSide(e.side, this.ui.view[e.side]);
        }
        if (e.status) sfx.play('debuff');
        break;
      }
      case 'field': {
        if (this.ui.view) {
          if (e.weather !== undefined) this.ui.view.weather = e.weather;
          if (e.trickRoom !== undefined) this.ui.view.trickRoom = e.trickRoom;
          if (e.tailwind !== undefined) this.ui.view.tailwind = e.tailwind;
          this.ui.renderField();
        }
        break;
      }
      case 'hp': {
        const target = e.side === 'me' ? this.me : this.foe;
        this.ui.hp(e.side, e.hp, e.maxHp);
        sfx.play(e.eff === undefined ? 'heal' : e.eff > 1 || e.crit ? 'superHit' : e.eff < 1 ? 'weakHit' : 'hit');
        if (e.eff !== undefined) {
          this.tweens.add({ targets: target, alpha: 0.2, duration: 70, yoyo: true, repeat: 2 });
          shakePx(this.cameras.main, e.eff > 1 || e.crit ? 220 : 120, e.eff > 1 || e.crit ? 9 : 4);
        } else {
          for (let i = 0; i < 5; i++) { const p = this.add.image(target.x + Phaser.Math.Between(-12, 12), target.y - Phaser.Math.Between(4, 30), 'sparkle').setTint(0x9aff9a); this.tweens.add({ targets: p, y: p.y - 12, alpha: 0, duration: 600, onComplete: () => p.destroy() }); }
        }
        await this.wait(520);
        break;
      }
      case 'faint': {
        if (e.side === 'me') { this.meOmniForm?.destroy(); this.meOmniForm = undefined; }
        else { this.foeOmniForm?.destroy(); this.foeOmniForm = undefined; }
        const s = e.side === 'me' ? this.me : this.foe;
        const sp = e.side === 'me' ? this.meSpecies : this.foeSpecies;
        if (sp) sfx.cry(sp, true);
        sfx.play('faint');
        this.tweens.add({ targets: s, y: s.y + 20, alpha: 0, duration: 450, ease: 'Quad.In' });
        this.tweens.add({ targets: e.side === 'me' ? this.meShadow : this.foeShadow, alpha: 0, duration: 450 });
        await this.wait(500); this.ui.hideSide(e.side);
        break;
      }
      case 'send': await this.send(e.side, e.view); break;
      case 'recall': {
        if (e.side === 'me') { this.meOmniForm?.destroy(); this.meOmniForm = undefined; }
        else { this.foeOmniForm?.destroy(); this.foeOmniForm = undefined; }
        // 돌아와! — 빛이 되어 줄어들며 사라짐
        const s = e.side === 'me' ? this.me : this.foe;
        sfx.play('send');
        this.tweens.add({ targets: s, scale: 0.05, alpha: 0, duration: 320, ease: 'Quad.In' });
        this.tweens.add({ targets: e.side === 'me' ? this.meShadow : this.foeShadow, alpha: 0, duration: 320 });
        await this.wait(360); this.ui.hideSide(e.side);
        s.setScale(e.side === 'me' ? this.meScale : this.foeScale);
        break;
      }
      case 'throw': await this.throwJar(e.shakes, e.success); break;
      case 'exp': this.ui.exp(e.exp, e.expNext, e.level); await this.wait(e.leveled ? 300 : 150); break;
    }
  }

  private mySheetKey(species: string): string {
    const coord = this.data_.auth.me.lumiCoord ?? '';
    if (coord && STARTER_LUMI_SET.has(species)) {
      const k = `lumi_${species}_${coord}`;
      if (this.textures.exists(k)) return k;
    }
    return `lumi_${species}`;
  }

  private async send(side: 'me' | 'foe', v: CreatureView) {
    const s = side === 'me' ? this.me : this.foe;
    const pos = side === 'me' ? ME : FOE;
    sfx.play('send');
    s.setPosition(pos.x, pos.y).setAlpha(1).setAngle(0);
    (side === 'me' ? this.meShadow : this.foeShadow).setAlpha(0.35);
    if (side === 'foe') { this.skinFoe(v.species, !!v.shiny); }
    else { this.meSpecies = v.species; this.wearMe(v.species); this.setupMeVisual(v.species, !!v.shiny); }
    this.popIn(s);
    this.ui.setSide(side, v);
    await this.wait(260);
    // 내보낸 루미는 언제나 한 번 울음 (전설은 등장 연출이 자체 울음을 냄)
    if (!(side === 'foe' && this.big)) sfx.cry(v.species);
    if (side === 'foe') {
      if (this.big) playLegendEntrance(this, this.foe, v.species, FOE.x, FOE.y);
      else this.foeMotion?.playSignature();
    } else {
      if (isLegendSpecies(v.species)) this.meAura?.surge();
      this.meMotion?.playSignature();
    }
    await this.wait(220);
  }

  /** 기술 연출: 기술마다 다른 이펙트 (moves.json 의 fx → MoveFx) */
  private async attackFx(side: 'me' | 'foe', move: string) {
    this.motionPaused = true;
    const a = side === 'me' ? this.me : this.foe, t = side === 'me' ? this.foe : this.me;
    const posA = side === 'me' ? ME : FOE, posT = side === 'me' ? FOE : ME;
    a.setPosition(posA.x, posA.y).setAngle(0);
    t.setPosition(posT.x, posT.y).setAngle(0);
    if (side === 'me') this.meAura?.surge();
    else this.foeAura?.surge();
    // 기술 쓰기 직전 짧은 기합 울음 (조금 작게 · 울부짖기처럼 자체 울음이 있는 기술은 Sfx 가 한 번만 울림)
    sfx.cry(side === 'me' ? this.meSpecies : this.foeSpecies, false, 0.65);
    await this.moveFx.play(move, a, t, side === 'me' ? this.meSpecies : this.foeSpecies);
    await this.wait(120);
    this.motionPaused = false;
  }

  private async throwJar(shakes: number, success: boolean) {
    const jar = this.add.image(ME.x, ME.y - 30, 'jar_throw').setScale(1.4);
    sfx.play('throw');
    await new Promise<void>((r) => {
      const start = { x: jar.x, y: jar.y }, end = { x: FOE.x, y: FOE.y - 20 };
      this.tweens.addCounter({ from: 0, to: 1, duration: 520, onUpdate: (tw: Phaser.Tweens.Tween) => { const k = tw.getValue() ?? 0; jar.setPosition(start.x + (end.x - start.x) * k, start.y + (end.y - start.y) * k - Math.sin(k * Math.PI) * 40); jar.setAngle(k * 540); }, onComplete: () => r() });
    });
    // 루미가 병 속으로
    this.tweens.add({ targets: this.foe, scale: 0.1, alpha: 0, duration: 260 });
    this.cameras.main.flash(120, 255, 250, 210);
    jar.setAngle(0);
    await new Promise<void>((r) => this.tweens.add({ targets: jar, y: FOE.y - 6, duration: 300, ease: 'Bounce.Out', onComplete: () => r() }));
    for (let i = 0; i < Math.min(3, shakes); i++) {
      await this.wait(350);
      sfx.play('shake');
      await new Promise<void>((r) => this.tweens.add({ targets: jar, angle: { from: -18, to: 18 }, duration: 110, yoyo: true, onComplete: () => { jar.setAngle(0); r(); } }));
    }
    await this.wait(350);
    if (success) {
      sfx.play('catch');
      for (let i = 0; i < 8; i++) { const p = this.add.image(jar.x, jar.y - 4, 'sparkle'); const a = (i / 8) * Math.PI * 2; this.tweens.add({ targets: p, x: p.x + Math.cos(a) * 20, y: p.y + Math.sin(a) * 14, alpha: 0, duration: 600, onComplete: () => p.destroy() }); }
      this.tweens.add({ targets: jar, y: jar.y - 3, duration: 200, yoyo: true, repeat: 1 });
    } else {
      jar.destroy();
      this.foe.setAlpha(1); this.foe.setScale(this.foeScale); this.popIn(this.foe);
    }
  }
}
