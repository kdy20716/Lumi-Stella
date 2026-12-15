// 전설 루미 사이드 스토리: 맵 위 인물 · 비문 · 화로 · 수호자 · 전설을 그리고, E 상호작용을 서버 요청으로 이어 줌
//   자리 · 진행도 · 조건은 shared/sim/legendQuest.ts (서버와 같은 규칙)
import Phaser from 'phaser';
import { ITEMS, SPECIES } from '@shared/data';
import type { MapInfo } from '@shared/sim/MapInfo';
import { LEGEND_QUESTS, lqProgress, lqSpotsFor, lqTimeOk, lqUnlocked, type LQSpot, type LQStep, type LegendQuest } from '@shared/sim/legendQuest';
import type { ActionResult, BattleUpdate, PlayerState } from '@shared/types';
import { DEPTH, TILE, type Manifest } from '../config';
import { sfx } from '../audio/Sfx';
import { attachLegendAura } from '../battle/LumiMotion';
import { ui, type DialogueChoice } from '../ui/UI';
import { t } from '../i18n';
import { lqLoc, lqNeedLoc, lqTimeLoc } from '../i18n/legendQuests';

export interface LQHost {
  scene: Phaser.Scene;
  mapId: string;
  info: MapInfo;
  manifest: Manifest;
  me(): PlayerState;
  minutes(): number;
  request(a: { kind: 'legendQuest'; quest: string; step: number; sub?: number; answer?: number }): Promise<ActionResult>;
  startBattle(b: BattleUpdate, after?: () => void): void;
  setPlaying(v: boolean): void;
  pop(x: number, y: number, color: number): void;
  caught(sp: string): boolean;
  /** 전설과 싸운 뒤 (잡았으면 마을 스토리로 이어짐) */
  afterLegend?(q: LegendQuest): void;
}
type Act = { label: string; run: () => void };
interface Placed { spot: LQSpot; q: LegendQuest; s: LQStep; x: number; y: number; objs: Phaser.GameObjects.GameObject[]; reach: number; act: () => Act | null }

const label = (t: string) => `<b class="text-[#ffe58a]">E</b> ${t}`;
const hex = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;

export class LegendQuestView {
  private placed: Placed[] = [];
  private lit = new Set<string>();
  constructor(private h: LQHost) {}

  destroy() { for (const p of this.placed) for (const o of p.objs) o.destroy(); this.placed = []; }
  /** 3D 화면에도 그리도록 넘겨줄 것들 */
  *objects(): Iterable<Phaser.GameObjects.GameObject> { for (const p of this.placed) yield* p.objs; }

  /** 진행도에 맞게 다시 그림 (단계를 깰 때마다) */
  build() {
    this.destroy();
    const { info, mapId } = this.h, me = this.h.me();
    const spots = lqSpotsFor(mapId, info);
    const seenCell = new Set<string>();
    // 같은 칸에 있는 인물(이야기 · 물건 바치기)은 한 명만: 지금 할 단계가 있으면 그 단계로
    const sorted = [...spots].sort((a, b) => {
      const cur = (s: LQSpot) => (lqProgress(me, s.quest) === s.step ? 0 : 1);
      return cur(a) - cur(b) || a.step - b.step;
    });
    for (const spot of sorted) {
      const q = lqLoc(LEGEND_QUESTS[spot.quest]), s = q.steps[spot.step];
      const prog = lqProgress(me, q.id), cur = prog === spot.step, done = prog > spot.step;
      const x = spot.x * TILE + 8, y = spot.y * TILE + 12;
      const cell = `${spot.x},${spot.y}`;
      if (s.sprite) {
        if (seenCell.has(cell)) continue;
        seenCell.add(cell);
        this.person(spot, q, s, x, y, cur);
        continue;
      }
      if (s.kind === 'guardian') { if (cur) this.guardian(spot, q, s, x, y); continue; }
      if (s.kind === 'legend') { if ((cur || done) && !this.h.caught(q.species)) this.legend(spot, q, s, x, y); continue; }
      if (s.kind === 'wild') { if (cur && lqUnlocked(me, q.id)) this.blocker(spot, q, s, x, y); continue; }
      if (!cur && !done) continue; // 아직 차례가 아닌 조사 지점은 숨김
      this.thing(spot, q, s, x, y, cur, done);
    }
  }

  /** 플레이어 앞 (fx, fy) 에 있는 상호작용 */
  interaction(fx: number, fy: number): Act | null {
    let best: Placed | null = null, bd = Infinity;
    for (const p of this.placed) { const d = Math.hypot(p.x - fx, p.y - 6 - fy); if (d < p.reach && d < bd) { bd = d; best = p; } }
    return best?.act() ?? null;
  }

  // ── 그리기 ──
  private marker(x: number, y: number, color: string, objs: Phaser.GameObjects.GameObject[]) {
    const sc = this.h.scene;
    const glow = sc.add.image(x, y - 2, 'glow').setDepth(y - 1).setTint(hex(color)).setAlpha(0.55).setScale(0.9).setBlendMode(Phaser.BlendModes.ADD);
    sc.tweens.add({ targets: glow, alpha: { from: 0.25, to: 0.7 }, scale: { from: 0.7, to: 1.05 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const mark = sc.add.text(x, y - 30, '!', { fontFamily: 'Galmuri9, Galmuri11, sans-serif', fontSize: '11px', color: '#ffe14a', stroke: '#3a2400', strokeThickness: 3, resolution: 6 }).setOrigin(0.5, 1).setDepth(DEPTH.glow).setData('groundY', y);
    sc.tweens.add({ targets: mark, y: y - 33, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    objs.push(glow, mark);
  }
  private person(spot: LQSpot, q: LegendQuest, s: LQStep, x: number, y: number, cur: boolean) {
    const sc = this.h.scene, key = s.sprite!, meta = this.h.manifest.characters[key];
    const objs: Phaser.GameObjects.GameObject[] = [];
    if (meta && sc.textures.exists(key)) {
      const spr = sc.add.sprite(x, y, key, 0).setOrigin(meta.originX, meta.originY).setDepth(y);
      if (sc.anims.exists(`${key}:idle-down`)) spr.play(`${key}:idle-down`);
      objs.push(spr);
    }
    const me = this.h.me();
    if (cur && lqUnlocked(me, q.id)) this.marker(x, y, q.color, objs);
    this.placed.push({ spot, q, s, x, y, objs, reach: 18, act: () => this.personAct(spot, q, s) });
  }
  private thing(spot: LQSpot, q: LegendQuest, s: LQStep, x: number, y: number, cur: boolean, done: boolean) {
    const sc = this.h.scene, objs: Phaser.GameObjects.GameObject[] = [];
    const key = s.look ?? 'altar_stone';
    const litKey = `${q.id}:${spot.step}:${spot.sub}`;
    const isLit = done || this.lit.has(litKey);
    if (sc.textures.exists(key)) {
      const img = sc.add.sprite(x, y + 2, key, 0).setOrigin(0.5, 1).setDepth(y);
      if (key === 'campfire' && isLit && sc.anims.exists('campfire:sway')) img.play('campfire:sway');
      if (s.kind === 'order' && !isLit) img.setTint(0x6a6a7a);
      objs.push(img);
    }
    if (isLit && s.kind === 'order') {
      const g = sc.add.image(x, y - 6, 'glow').setDepth(y + 1).setTint(hex(q.color)).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD);
      sc.tweens.add({ targets: g, alpha: { from: 0.45, to: 0.85 }, duration: 600, yoyo: true, repeat: -1 });
      objs.push(g);
    }
    if (cur && !isLit) this.marker(x, y, q.color, objs);
    else if (done && s.kind !== 'order') for (const o of objs) (o as Phaser.GameObjects.Sprite).setAlpha?.(0.85);
    this.placed.push({ spot, q, s, x, y, objs, reach: 18, act: () => this.thingAct(spot, q, s, done) });
  }
  private guardian(spot: LQSpot, q: LegendQuest, s: LQStep, x: number, y: number) {
    const sc = this.h.scene, key = s.trainer?.sprite ?? 'ace_m', meta = this.h.manifest.characters[key];
    const objs: Phaser.GameObjects.GameObject[] = [];
    if (meta && sc.textures.exists(key)) {
      const spr = sc.add.sprite(x, y, key, 0).setOrigin(meta.originX, meta.originY).setDepth(y);
      if (sc.anims.exists(`${key}:idle-down`)) spr.play(`${key}:idle-down`);
      objs.push(spr);
    }
    this.marker(x, y, q.color, objs);
    this.placed.push({ spot, q, s, x, y, objs, reach: 18, act: () => ({ label: label(t('lq.guardianTalk', { name: s.name })), run: () => void this.guardianAct(q, s, spot) }) });
  }
  /** 길을 막은 야생 루미: 갱도 한가운데 버티고 서 있음 → 말을 걸면 싸움 */
  private blocker(spot: LQSpot, q: LegendQuest, s: LQStep, x: number, y: number) {
    const sc = this.h.scene, sp = s.foe?.[0] ?? '', key = `lumi_${sp}`, objs: Phaser.GameObjects.GameObject[] = [];
    if (sc.textures.exists(key)) {
      const spr = sc.add.sprite(x, y + 2, key, 0).setOrigin(0.5, 30 / 32).setScale(1.25).setDepth(y);
      sc.tweens.add({ targets: spr, y: y - 1, scaleY: 1.32, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      objs.push(spr);
    }
    this.marker(x, y, q.color, objs);
    this.placed.push({ spot, q, s, x, y, objs, reach: 22, act: () => ({
      label: label(`${q.icon} ${t('lq.fightBlocker', { name: s.name })}`),
      run: () => void this.blockerAct(q, s, spot),
    }) });
  }
  private async blockerAct(q: LegendQuest, s: LQStep, spot: LQSpot) {
    if (!this.h.me().party.some((c) => c.hp > 0)) { this.fail('no-lumi', s, q); return; }
    this.h.setPlaying(false);
    this.h.scene.cameras.main.shake(260, 0.004);
    const r = await this.h.request({ kind: 'legendQuest', quest: q.id, step: spot.step });
    if (!r.ok || !r.battle) { this.h.setPlaying(true); this.fail(r.reason, s, q); return; }
    this.h.startBattle(r.battle, () => this.refresh(q));
  }
  private legend(spot: LQSpot, q: LegendQuest, s: LQStep, x: number, y: number) {
    const sc = this.h.scene, key = `lumi_big_${q.species}`, objs: Phaser.GameObjects.GameObject[] = [];
    const awake = lqTimeOk(s.time, this.h.minutes());
    const aura = sc.add.image(x, y - 14, 'glow').setDepth(y - 1).setTint(hex(q.color)).setScale(2.4).setAlpha(awake ? 0.65 : 0.25).setBlendMode(Phaser.BlendModes.ADD);
    sc.tweens.add({ targets: aura, scale: { from: 1.9, to: 2.7 }, alpha: { from: awake ? 0.42 : 0.15, to: awake ? 0.8 : 0.3 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    objs.push(aura);
    if (sc.textures.exists(key)) {
      const big = sc.add.sprite(x, y, key, 0).setOrigin(0.5, 92 / 96).setScale(0.65).setDepth(y).setAlpha(awake ? 1 : 0.35);
      if (sc.anims.exists(`${key}:idle`)) big.play(`${key}:idle`);
      sc.tweens.add({ targets: big, y: y - 4, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      objs.push(big);
      if (awake) {
        const la = attachLegendAura(sc, big, q.species, { x, y, scale: 0.72, baseDepth: y, compact: true });
        if (la) big.once('destroy', () => la.destroy());
      }
    }
    this.placed.push({ spot, q, s, x, y, objs, reach: 28, act: () => ({
      label: label(awake ? t('lq.approachLegend', { icon: q.icon, name: SPECIES[q.species]?.name ?? '' }) : t('lq.examine', { name: s.name })),
      run: () => void this.legendAct(q, s, spot),
    }) });
  }

  // ── 상호작용 ──
  private say(pages: string[], name = '', sprite?: string, choices?: DialogueChoice[]): Promise<void> {
    return new Promise((res) => ui.dialogue.show({ name, pages, sprite, choices }, () => res()));
  }
  private toastNext(q: LegendQuest) {
    const me = this.h.me(), n = lqProgress(me, q.id);
    const nx = q.steps[n];
    if (nx) ui.toast.push(t('lq.nextToast', { title: q.title, n, total: q.steps.length, hint: nx.hint }), 'heart');
  }
  private refresh(q?: LegendQuest) { this.h.scene.time.delayedCall(260, () => { this.build(); if (q) this.toastNext(q); }); }
  private fail(reason: string | undefined, s: LQStep, q: LegendQuest) {
    sfx.play('error');
    if (reason === 'time') return void this.say([s.wait ?? t('lq.timeWait', { time: s.time ? lqTimeLoc(s.time) : '' })]);
    if (reason === 'need-items') return void this.say([s.wait ?? t('lq.needItems')], s.name, s.sprite);
    if (reason === 'need-party') return void this.say([s.wait ?? t('lq.needParty')]);
    if (reason === 'wrong') return void this.say([s.fail ?? t('lq.wrong')]);
    if (reason === 'far') return void ui.toast.push(t('lq.far'), 'heart');
    if (reason === 'no-lumi') return void this.say([t('lq.noLumi')]);
    if (reason === 'locked') return void this.say([t('lq.locked', { need: lqNeedLoc(q) })]);
    if (reason === 'need-badge' || reason === 'need-item' || reason === 'need-skill') return void this.say([s.wait ?? t('lq.needItems')]);
    if (reason === 'full') return void this.say([t('lq.bagFull')]);
  }
  private personAct(spot: LQSpot, q: LegendQuest, s: LQStep): Act {
    const me = this.h.me(), prog = lqProgress(me, q.id);
    // 이 자리에서 지금 할 단계 (같은 인물이 여러 단계를 맡음)
    const here = q.steps.findIndex((st, i) => i === prog && st.map === s.map && st.sprite === s.sprite && st.at?.join() === s.at?.join());
    return {
      label: label(`${here >= 0 && lqUnlocked(me, q.id) ? `${q.icon} ` : ''}${t('lq.talk', { name: s.name })}`),
      run: () => {
        if (!lqUnlocked(me, q.id)) { void this.say([t('lq.tooEarly'), t('lq.lockedRetry', { need: lqNeedLoc(q) })], s.name, s.sprite); return; }
        if (here < 0) {
          const done = prog >= q.steps.length;
          void this.say([done ? t('lq.doneTalk', { name: SPECIES[q.species]?.name ?? '' }) : q.steps[prog].hint], s.name, s.sprite);
          return;
        }
        const st = q.steps[here];
        if (st.kind === 'offer') {
          const need = Object.entries(st.items ?? {}).map(([it, n]) => `${ITEMS[it]?.name ?? it} ×${n}`).join(', ');
          void this.say([`${st.hint}\n${t('lq.needList', { list: need })}`], st.name, st.sprite, [
            { label: t('lq.give'), primary: true, run: () => void this.send(q, st, here, 0, undefined, () => this.say(st.lines ?? [], st.name, st.sprite)) },
            { label: t('lq.later'), run: () => {} },
          ]);
          return;
        }
        void this.say(st.lines ?? [], st.name, st.sprite).then(() => this.send(q, st, here));
      },
    };
  }
  private thingAct(spot: LQSpot, q: LegendQuest, s: LQStep, done: boolean): Act {
    const verb = s.kind === 'order' ? (s.look === 'campfire' ? t('lq.verb.light') : s.look === 'planter' ? t('lq.verb.wake') : t('lq.verb.ring')) : s.kind === 'riddle' ? t('lq.verb.face') : s.kind === 'skill' ? t('lq.verb.smash') : t('lq.verb.investigate');
    const nm = s.kind === 'order' ? s.names?.[spot.sub] ?? s.name : s.name;
    return {
      label: label(`${done ? '' : `${q.icon} `}${done ? t('lq.examine', { name: nm }) : `${nm} ${verb}`}`),
      run: () => {
        if (done) { void this.say([`${nm}. ${s.kind === 'order' ? t('lq.stillGlow') : (s.lines ?? [])[0] ?? ''}`]); return; }
        if (s.kind === 'riddle') {
          const choices = (s.choices ?? []).map((c, i) => ({ label: c, run: () => void this.send(q, s, spot.step, 0, i, () => this.say(s.lines ?? [])) }));
          void this.say([s.q ?? '…'], s.name, undefined, choices);
          return;
        }
        if (s.kind === 'order') { void this.orderAct(q, s, spot); return; }
        // visit · party · skill: 서버가 확인하면 이야기 (skill 은 바위가 부서지는 연출)
        void this.send(q, s, spot.step, 0, undefined, () => {
          if (s.kind === 'skill') { this.h.scene.cameras.main.shake(700, 0.012); sfx.play('rock_break'); }
          return this.say(s.lines ?? []);
        });
      },
    };
  }
  private async orderAct(q: LegendQuest, s: LQStep, spot: LQSpot) {
    const r = await this.h.request({ kind: 'legendQuest', quest: q.id, step: spot.step, sub: spot.sub });
    const nm = s.names?.[spot.sub] ?? s.name;
    const total = s.order?.length ?? 0;
    if (!r.ok) {
      this.lit.clear();
      this.build();
      this.h.pop(spot.x * TILE + 8, spot.y * TILE + 6, 0x6a6a7a);
      this.fail(r.reason, s, q);
      return;
    }
    this.lit.add(`${q.id}:${spot.step}:${spot.sub}`);
    sfx.play(r.data?.item === 'opened' ? 'sparkle' : 'confirm');
    this.h.pop(spot.x * TILE + 8, spot.y * TILE + 4, hex(q.color));
    if (r.data?.item === 'opened') {
      this.lit.clear();
      this.h.scene.cameras.main.flash(500, 255, 230, 180);
      await this.say(s.lines ?? []);
      this.refresh(q);
    } else {
      ui.toast.push(t('lq.reacted', { icon: q.icon, name: nm, n: r.data?.qty ?? 0, total }), 'heart');
      this.build();
    }
  }
  /** 서버에 한 단계 요청 → 성공하면 이야기 · 갱신, 실패하면 이유 안내 */
  private async send(q: LegendQuest, s: LQStep, step: number, sub = 0, answer?: number, onOk?: () => Promise<void> | void) {
    const r = await this.h.request({ kind: 'legendQuest', quest: q.id, step, sub, answer });
    if (!r.ok) { this.fail(r.reason, s, q); return; }
    sfx.play('sparkle');
    const sp = this.placed.find((p) => p.spot.quest === q.id && p.spot.step === step);
    if (sp) this.h.pop(sp.x, sp.y - 8, hex(q.color));
    if (step === 0) ui.toast.push(t('lq.started', { title: q.title }), 'heart');
    await onOk?.();
    this.refresh(q);
  }
  private async guardianAct(q: LegendQuest, s: LQStep, spot: LQSpot) {
    const tr = s.trainer!;
    await this.say(tr.intro.map((t) => t), `${tr.title} ${tr.name}`);
    this.h.setPlaying(false);
    const r = await this.h.request({ kind: 'legendQuest', quest: q.id, step: spot.step });
    if (!r.ok || !r.battle) { this.h.setPlaying(true); this.fail(r.reason, s, q); return; }
    this.h.startBattle(r.battle, () => this.refresh(q));
  }
  private async legendAct(q: LegendQuest, s: LQStep, spot: LQSpot) {
    if (!lqTimeOk(s.time, this.h.minutes())) { this.fail('time', s, q); return; }
    if (!this.h.me().party.some((c) => c.hp > 0)) { this.fail('no-lumi', s, q); return; }
    this.h.setPlaying(false);
    const sc = this.h.scene, cam = sc.cameras.main, col = Phaser.Display.Color.HexStringToColor(q.color);
    sfx.play('sparkle');
    this.h.pop(spot.x * TILE + 8, spot.y * TILE, hex(q.color));
    cam.shake(800, 0.004); cam.flash(900, col.red, col.green, col.blue);
    sc.time.delayedCall(950, async () => {
      const r = await this.h.request({ kind: 'legendQuest', quest: q.id, step: spot.step });
      if (!r.ok || !r.battle) { this.h.setPlaying(true); this.fail(r.reason, s, q); if (r.reason === 'caught') this.refresh(); return; }
      this.h.startBattle(r.battle, () => { this.refresh(); this.h.afterLegend?.(q); });
    });
  }
}
