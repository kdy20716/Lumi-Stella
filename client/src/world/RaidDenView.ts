// 도로 빛기둥(맥스 레이드): 하늘로 솟는 빛기둥 + 다가가면 [레이드 파티] 로비 (최대 4명)
//  - 빛기둥 위치 · 보스는 shared/sim/championsContent.raidDenFor (서버와 같은 계산)
//  - 파티장 = 처음 참가한 사람 → [레이드 시작] → 파티원 각자 6턴씩 출격해 공유 HP를 깎음
//  - HP 0 → 모두 경험치 · 파티장은 루미볼을 던져 포획 (성공 시 나머지는 레벨대 골드)
import Phaser from 'phaser';
import { ENCOUNTERS, ITEMS, TYPE_COLORS } from '@shared/data';
import { RAID_BALL_RATE, RAID_DEN_MAX_MEMBERS, raidDenFor, type RaidDenSpec } from '@shared/sim/championsContent';
import type { MapInfo } from '@shared/sim/MapInfo';
import type { ActionIntent, ActionResult, BattleUpdate, PlayerState, RaidDenSnapshot } from '@shared/types';
import { sfx } from '../audio/Sfx';

const TILE = 16;
const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' })[c]!);
const root = () => document.getElementById('ui') ?? document.body;

export interface RaidDenCtx {
  scene: Phaser.Scene;
  mapId: string;
  info: MapInfo;
  me(): PlayerState;
  request(a: ActionIntent): Promise<ActionResult>;
  startBattle(up: BattleUpdate): void;
  toast(msg: string, icon?: string): void;
  beam3d?(color: number, x: number, y: number): unknown;
  unbeam3d?(handle: unknown): void;
  /** 지금 3D 무대 (늦게 생기거나 다시 만들어지면 빛기둥도 다시 세움) */
  stage?(): unknown;
}

const REASON: Record<string, string> = {
  far: '빛기둥 가까이 다가가 주세요!',
  'den-closed': '빛기둥이 사라졌어요… 다음 정각을 기다려 주세요.',
  'den-started': '이미 레이드가 시작된 파티예요.',
  'den-full': `파티가 가득 찼어요! (최대 ${RAID_DEN_MAX_MEMBERS}명)`,
  'not-leader': '파티장만 할 수 있어요.',
  'not-member': '먼저 레이드 파티에 참가해 주세요.',
  'den-not-started': '파티장이 레이드를 시작하기를 기다려 주세요.',
  'raid-defeated': '보스는 이미 쓰러졌어요!',
  'no-party': '싸울 수 있는 루미가 없어요!',
  'in-battle': '이미 배틀 중이에요.',
  'no-ball': '그 루미볼이 가방에 없어요!',
  'not-defeated': '먼저 보스의 HP를 0으로 만들어야 해요.',
  'already-claimed': '이미 포획했어요!',
  'no-den': '여기에는 빛기둥이 없어요.',
};

export class RaidDenView {
  private spec: RaidDenSpec | null = null;
  private beam?: Phaser.GameObjects.Container;
  private beam3?: unknown;
  private timer?: Phaser.Time.TimerEvent;
  private timer3?: Phaser.Time.TimerEvent;
  private beamColor = 0xffffff;
  private stageRef: unknown = null;
  private modal: HTMLDivElement | null = null;
  private poll = 0;
  private snap: RaidDenSnapshot | null = null;
  private busy = false;
  constructor(private ctx: RaidDenCtx) {}

  get open() { return !!this.modal; }

  build() {
    if (!this.ctx.mapId.startsWith('route')) return;
    this.refreshBeam();
    this.timer = this.ctx.scene.time.addEvent({ delay: 15_000, loop: true, callback: () => this.refreshBeam() });
    // 3D 무대는 이 뒤에 만들어짐: 1초마다 확인해 3D 빛기둥을 세움
    this.timer3 = this.ctx.scene.time.addEvent({ delay: 1000, loop: true, callback: () => this.ensureBeam3d() });
  }

  destroy() {
    this.timer?.remove();
    this.timer3?.remove();
    this.beam?.destroy();
    this.beam = undefined;
    this.ctx.unbeam3d?.(this.beam3);
    this.beam3 = undefined;
    this.closeModal();
  }

  private refreshBeam() {
    const spec = raidDenFor(this.ctx.mapId, this.ctx.info.objects, ENCOUNTERS.grass[this.ctx.mapId]);
    if (spec?.key === this.spec?.key && !!spec === !!this.beam) return;
    this.spec = spec;
    this.beam?.destroy();
    this.beam = undefined;
    this.ctx.unbeam3d?.(this.beam3);
    this.beam3 = undefined;
    if (!spec) return;
    const sc = this.ctx.scene;
    const x = spec.cellX * TILE + 8, y = spec.cellY * TILE + 12;
    const color = Phaser.Display.Color.HexStringToColor(TYPE_COLORS[spec.type] ?? '#ff4fd8').color;
    const c = sc.add.container(x, y).setDepth(y + 2000);
    const glow = sc.add.ellipse(0, 0, 34, 14, color, 0.55).setBlendMode(Phaser.BlendModes.ADD);
    const ring = sc.add.ellipse(0, 0, 22, 9, 0xffffff, 0.8).setBlendMode(Phaser.BlendModes.ADD);
    const outer = sc.add.rectangle(0, -170, 22, 340, color, 0.28).setBlendMode(Phaser.BlendModes.ADD);
    const core = sc.add.rectangle(0, -170, 8, 340, 0xffffff, 0.75).setBlendMode(Phaser.BlendModes.ADD);
    const mid = sc.add.rectangle(0, -170, 14, 340, color, 0.5).setBlendMode(Phaser.BlendModes.ADD);
    c.add([glow, outer, mid, core, ring]);
    sc.tweens.add({ targets: [outer, mid], scaleX: { from: 0.75, to: 1.25 }, alpha: { from: 0.25, to: 0.55 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    sc.tweens.add({ targets: [glow, ring], scaleX: { from: 0.9, to: 1.3 }, scaleY: { from: 0.9, to: 1.3 }, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    // 위로 떠오르는 빛 알갱이
    sc.time.addEvent({
      delay: 220, loop: true, callback: () => {
        if (!c.active) return;
        const p = sc.add.rectangle(Phaser.Math.Between(-7, 7), -4, 2, 2, 0xffffff, 0.9).setBlendMode(Phaser.BlendModes.ADD);
        c.add(p);
        sc.tweens.add({ targets: p, y: -120 - Math.random() * 120, alpha: 0, duration: 1400, onComplete: () => p.destroy() });
      },
    });
    this.beam = c;
    this.beamColor = color;
    this.stageRef = null;
    this.ensureBeam3d();
  }

  private ensureBeam3d() {
    if (!this.spec || !this.beam) return;
    const stage = this.ctx.stage?.() ?? null;
    if (!stage || (this.beam3 && stage === this.stageRef)) return;
    this.ctx.unbeam3d?.(this.beam3);
    this.stageRef = stage;
    this.beam3 = this.ctx.beam3d?.(this.beamColor, this.spec.cellX * TILE + 8, this.spec.cellY * TILE + 12);
  }

  /** 플레이어가 바라보는 지점 근처에 빛기둥이 있으면 상호작용 */
  interaction(fx: number, fy: number): { label: string; run: () => void } | null {
    const s = this.spec;
    if (!s || Date.now() >= s.closesAt) return null;
    if (Math.hypot(s.cellX * TILE + 8 - fx, s.cellY * TILE + 10 - fy) > 26) return null;
    return { label: `🌟 빛기둥 레이드 (폭주 ${s.name} Lv.${s.level})`, run: () => void this.openLobby() };
  }

  async openLobby() {
    this.closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e1a]/70 pointer-events-auto p-2.5';
    wrap.onclick = (e) => { if (e.target === wrap && !this.busy) this.closeModal(); };
    root().appendChild(wrap);
    this.modal = wrap;
    await this.act({ kind: 'denInfo' }, true);
    this.poll = window.setInterval(() => void this.act({ kind: 'denInfo' }, true), 2000);
  }

  closeModal() {
    window.clearInterval(this.poll);
    this.modal?.remove();
    this.modal = null;
  }

  private async act(a: ActionIntent, quiet = false) {
    if (this.busy && !quiet) return;
    if (!quiet) this.busy = true;
    try {
      const r = await this.ctx.request(a);
      if (r.battle) { this.closeModal(); this.ctx.startBattle(r.battle); return; }
      if (r.ok) {
        if (r.data && 'den' in r.data) this.snap = r.data.den ?? null;
        if (!quiet) sfx.play('confirm');
        if (r.data?.msg) this.ctx.toast(r.data.msg, 'star');
      } else if (!quiet) {
        sfx.play('error');
        this.ctx.toast(REASON[r.reason ?? ''] ?? `할 수 없어요 (${r.reason ?? '오류'})`, 'heart');
      }
    } finally {
      if (!quiet) this.busy = false;
      this.render();
    }
  }

  private render() {
    if (!this.modal) return;
    const d = this.snap;
    const me = this.ctx.me();
    if (!d) {
      this.modal.innerHTML = `<div class="px-panel w-[min(420px,94cqw)] p-4 text-center" style="background:#fdf3e7"><div class="text-sm text-[#5e3620]">빛기둥이 사라졌어요… 다음 정각에 다시 솟아올라요!</div><button data-x class="px-btn mt-3">닫기</button></div>`;
      this.modal.querySelector('[data-x]')?.addEventListener('click', () => this.closeModal());
      return;
    }
    const inParty = d.members.some((m) => m.uid === me.id);
    const leader = d.leader === me.id;
    const pct = Math.max(0, Math.min(100, (d.hp / Math.max(1, d.maxHp)) * 100));
    const left = Math.max(0, d.closesAt - Date.now());
    const mm = Math.floor(left / 60_000), ss = Math.floor((left % 60_000) / 1000);
    const slots = Array.from({ length: RAID_DEN_MAX_MEMBERS }, (_, i) => {
      const m = d.members[i];
      return `<div class="flex items-center justify-between px-2 py-1.5 rounded-lg ${m ? 'bg-white/15' : 'bg-black/20 border border-dashed border-white/25'} text-xs">
        <span>${m ? `${m.uid === d.leader ? '👑' : '🧑'} ${esc(m.name)}${m.uid === me.id ? ' (나)' : ''}` : '빈 자리 — 근처 트레이너를 기다리는 중'}</span>
        ${m ? `<b class="tabular-nums text-[#fde68a]">${m.damage.toLocaleString()} DMG</b>` : ''}
      </div>`;
    }).join('');
    const balls = Object.entries(me.bag ?? {}).filter(([id, n]) => n > 0 && RAID_BALL_RATE[id] != null);
    let actions = '';
    if (d.failed) actions = '<div class="text-sm text-[#fca5a5] font-bold">⏱️ 시간 초과! 빛기둥이 사라졌어요.</div>';
    else if (d.caught) actions = `<div class="text-sm text-[#86efac] font-bold">🎉 포획 성공! 레이드 완료!</div>`;
    else if (d.defeated) {
      actions = leader
        ? (balls.length
          ? `<div class="text-xs text-[#fde68a] mb-1">파티장만 던질 수 있어요! 볼을 골라 던지세요 (실패하면 다시 던질 수 있어요)</div><div class="flex flex-wrap gap-1.5">${balls.map(([id, n]) => `<button data-ball="${id}" class="ph-btn sm">${esc(ITEMS[id]?.name ?? id)} ×${n} · ${Math.round(RAID_BALL_RATE[id] * 100)}%</button>`).join('')}</div>`
          : '<div class="text-sm text-[#fca5a5]">가방에 루미볼이 없어요!</div>')
        : '<div class="text-sm text-[#fde68a]">파티장이 루미볼을 던지는 중… 포획에 성공하면 레벨대 골드를 받아요!</div>';
    } else if (!inParty) {
      actions = d.started
        ? '<div class="text-sm text-[#fca5a5]">이미 레이드가 진행 중인 파티예요.</div>'
        : `<button data-a="join" class="ph-btn flex-1" ${d.members.length >= RAID_DEN_MAX_MEMBERS ? 'disabled' : ''}>🤝 ${d.leader ? '파티 참가하기' : '파티장으로 레이드 열기'}</button>`;
    } else if (!d.started) {
      actions = leader
        ? `<button data-a="start" class="ph-btn flex-1" style="background:linear-gradient(#ef4444,#b91c1c);border-color:#450a0a">⚔️ 레이드 시작! (${d.members.length}명)</button><button data-a="leave" class="ph-btn ghost">나가기</button>`
        : '<div class="text-sm text-[#fde68a] flex-1">파티장이 시작하기를 기다리는 중…</div><button data-a="leave" class="ph-btn ghost">나가기</button>';
    } else {
      actions = `<button data-a="battle" class="ph-btn flex-1" style="background:linear-gradient(#ef4444,#b91c1c);border-color:#450a0a">⚔️ 출격! (6턴 집중 공략)</button>`;
    }
    this.modal.innerHTML = `
      <div class="px-panel w-[min(460px,94cqw)] max-h-[92cqh] overflow-y-auto" style="background:linear-gradient(160deg,#2d1240,#160b26);color:#fff;border-color:#a855f7">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-12 h-12 rounded-xl bg-white/10 border border-white/25 flex items-center justify-center"><span class="lumi-icon scale-150" style="background-image:url(assets/lumi/${esc(d.species)}.png)"></span></div>
            <div>
              <div class="text-[11px] text-[#e9d5ff] font-bold">🌟 빛기둥 레이드 · 최대 ${RAID_DEN_MAX_MEMBERS}인 파티</div>
              <div class="text-lg font-bold">폭주 ${esc(d.name)} <span class="text-xs px-1.5 py-0.5 rounded" style="background:${TYPE_COLORS[d.type] ?? '#666'}">${esc(d.type)}</span> Lv.${d.level}</div>
            </div>
          </div>
          <div class="text-right">
            <div class="text-[10px] text-[#e9d5ff]">빛기둥 남은 시간</div>
            <div class="text-lg font-bold tabular-nums ${left < 5 * 60_000 ? 'text-[#fca5a5]' : 'text-[#fde68a]'}">${mm}:${String(ss).padStart(2, '0')}</div>
          </div>
        </div>
        <div class="mt-3">
          <div class="flex justify-between text-xs mb-1"><span>파티 공유 HP</span><span class="tabular-nums">${d.hp.toLocaleString()} / ${d.maxHp.toLocaleString()}</span></div>
          <div class="h-3.5 rounded-full bg-black/50 border border-[#c084fc]/60 overflow-hidden"><div class="h-full" style="width:${pct}%;background:linear-gradient(90deg,#a855f7,#ec4899,#facc15)"></div></div>
        </div>
        <div class="mt-3 flex flex-col gap-1.5">${slots}</div>
        <div class="mt-3 flex gap-2 flex-wrap items-center">${actions}</div>
        <div class="text-[11px] text-[#e9d5ff]/80 mt-2.5 leading-relaxed">💡 HP를 0으로 만들면 파티원 모두 경험치! 파티장은 루미볼로 포획하고, 포획에 성공하면 나머지 파티원은 레벨대에 맞는 골드를 받아요.</div>
        <div class="text-right mt-2"><button data-x class="px-btn text-sm !py-1 !px-3">닫기</button></div>
      </div>`;
    this.modal.querySelector('[data-x]')?.addEventListener('click', () => this.closeModal());
    const on = (k: string, a: ActionIntent) => this.modal?.querySelector(`[data-a="${k}"]`)?.addEventListener('click', () => void this.act(a));
    on('join', { kind: 'denJoin' });
    on('leave', { kind: 'denLeave' });
    on('start', { kind: 'denStart' });
    on('battle', { kind: 'denBattle' });
    this.modal.querySelectorAll<HTMLButtonElement>('[data-ball]').forEach((b) => { b.onclick = () => void this.act({ kind: 'denCatch', ball: b.dataset.ball! }); });
  }
}
