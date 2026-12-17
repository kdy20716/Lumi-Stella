// 포켓몬 챔피언스 통합 허브 모달:
//  1) 🐉 협동 레이드  2) 🗼 배틀 타워 & BP · 테라  3) 🥚 루미 부화장  4) 📋 일일 의뢰 & 🛡️ 길드  5) 🎆 시즌 축제 & 🏡 하우징
import { SPECIES, TYPE_COLORS } from '@shared/data';
import {
  ALL_TERA_TYPES,
  BP_SHOP,
  HOUSING_CATALOG,
  SEASONAL_FESTIVALS,
  ensureDailyQuests,
  tierForStreak,
  todayKey,
} from '@shared/sim/championsContent';
import type { ActionIntent, ActionResult, BattleUpdate, ChampionsHubSnapshot, LumiType, PlayerState } from '@shared/types';
import { sfx } from '../audio/Sfx';
import { subQuestTracker } from './SubQuestTracker';

export type HubTab = 'raid' | 'tower' | 'breed' | 'quest' | 'festival' | 'housing';

/** 장소마다 열리는 창 제목 (탭 전환 없이 그 장소 콘텐츠만) */
const PLACE_TITLE: Record<HubTab, [string, string, string]> = {
  raid: ['🐉', '협동 레이드', '도로의 빛기둥에서 파티와 함께 도전해요'],
  tower: ['🗼', '배틀 타워', '챔피언스 룰 · 등급이 오를수록 더 똑똑한 AI'],
  breed: ['🥚', '루미 부화장', '루미 두 마리를 맡기고 알을 받아요'],
  quest: ['📋', '의뢰 · 길드', '의뢰를 수락하면 서브 퀘스트로 추가돼요'],
  festival: ['❄️', '눈꽃 축제', '서리 마을 겨울 축제'],
  housing: ['🏡', '하우징', '벽지 · 바닥 · 가구 꾸미기'],
};

export interface HubCtx {
  me(): PlayerState;
  request(a: ActionIntent): Promise<ActionResult>;
  startBattle(up: BattleUpdate): void;
  toast(msg: string, icon?: string): void;
}

const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' })[c]!);
const root = () => document.getElementById('ui') ?? document.body;

export const championsHub = {
  node: null as HTMLDivElement | null,
  ctx: null as HubCtx | null,
  tab: 'raid' as HubTab,
  hub: null as ChampionsHubSnapshot | null,
  busy: false,
  breedA: 'party:0',
  breedB: 'party:1',
  guildName: '',
  guildEmblem: '⭐',
  locked: true,
  questMode: 'guild' as 'board' | 'guild',

  get open() { return !!this.node; },

  placeTitle(): [string, string, string] {
    if (this.tab === 'quest' && this.questMode === 'board') return ['📋', '마을 게시판', '오늘의 의뢰 · 수락하면 서브 퀘스트로 추가돼요'];
    if (this.tab === 'quest') return ['🛡️', '트레이너 길드 회관', '의뢰 수락 · 길드 가입 · 주간 공동 미션'];
    return PLACE_TITLE[this.tab];
  },
  async show(ctx: HubCtx, initialTab: HubTab = 'raid', locked = true, questMode: 'board' | 'guild' = 'guild') {
    this.close(false);
    this.ctx = ctx;
    this.tab = initialTab;
    this.locked = locked;
    this.questMode = questMode;
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e1a]/75 pointer-events-auto p-2.5';
    wrap.onclick = (e) => { if (e.target === wrap && !this.busy) this.close(); };
    root().appendChild(wrap);
    this.node = wrap;
    this.render();
    await this.refresh();
  },

  async refresh() {
    if (!this.ctx || !this.node) return;
    const r = await this.ctx.request({ kind: 'championsHub' });
    if (r.ok && r.data?.hub) this.hub = r.data.hub;
    this.render();
  },

  close(playSfx = true) {
    if (this.node) {
      this.node.remove();
      this.node = null;
      if (playSfx) sfx.play('tap');
    }
  },

  async runAction(a: ActionIntent, okMsg?: string) {
    if (!this.ctx || this.busy) return;
    this.busy = true;
    try {
      const r = await this.ctx.request(a);
      if (r.battle) {
        this.close(false);
        this.ctx.startBattle(r.battle);
        return;
      }
      if (r.ok) {
        sfx.play('confirm');
        if (r.data?.hub) this.hub = r.data.hub;
        else await this.refresh();
        if (okMsg) this.ctx.toast(okMsg, 'star');
      } else {
        sfx.play('error');
        const map: Record<string, string> = {
          gold: '골드가 부족해요!',
          'no-bp': '배틀 포인트(BP)가 부족해요!',
          'no-party': '싸울 수 있는 루미가 파티에 없어요!',
          'raid-defeated': '이번 시간 레이드 보스는 이미 토벌되었어요! 보상을 수령하세요.',
          'no-damage': '레이드 보스에게 먼저 출격해 데미지를 입혀야 보상을 받을 수 있어요.',
          'already-claimed': '이미 보상을 수령했어요!',
          'egg-full': '알은 최대 3개까지 동시에 품을 수 있어요!',
          'no-legend-breed': '전설·환상 루미는 교배할 수 없어요.',
          'egg-group': '두 루미의 알 그룹이 달라 알이 생기지 않아요. (같은 계열이거나 같은 알 그룹이어야 해요)',
          'no-breed-species': '이 루미는 교배할 수 없는 종이에요.',
          'no-hatchery': '아직 부화장이 없어요! (5장을 마치면 이장님이 집 오른편에 지어 주세요)',
          'festival-locked': '서리 마을 사이드 퀘스트 [눈꽃 축제 준비]를 먼저 끝내야 축제가 열려요!',
          'same-or-missing': '서로 다른 두 마리의 루미를 골라 주세요!',
          'not-ready': '아직 걸음 수가 부족해요! 필드를 조금 더 걸어 주세요.',
          'already-known': '선두 루미가 이미 그 기술을 알고 있어요!',
          'already-in-guild': '이미 길드에 가입되어 있어요.',
          'already-accepted': '이미 수락한 의뢰예요!',
          'not-accepted': '먼저 의뢰를 수락해 주세요!',
          'short-name': '길드 이름은 2글자 이상 입력해 주세요.',
          'already-liked': '오늘 이미 이 집에 좋아요를 눌렀어요!',
          self: '내 집에는 좋아요를 누를 수 없어요!',
          owned: '이미 보유한 하우징 아이템이에요!',
        };
        this.ctx.toast(map[r.reason ?? ''] ?? `실행할 수 없어요 (${r.reason ?? '오류'})`, 'heart');
      }
    } finally {
      this.busy = false;
      if (this.node) this.render();
    }
  },

  render() {
    if (!this.node || !this.ctx) return;
    const me = this.ctx.me();
    const hub = this.hub;
    const bp = me.bp ?? 0;
    const gold = me.gold ?? 0;

    const tabs: { id: HubTab; label: string }[] = [
      { id: 'raid', label: '🐉 협동 레이드' },
      { id: 'tower', label: '🗼 배틀 타워·BP' },
      { id: 'breed', label: `🥚 부화장 (${me.eggs?.length ?? 0}/3)` },
      { id: 'quest', label: '📋 의뢰·길드' },
      { id: 'festival', label: '🎆 축제' },
      { id: 'housing', label: '🏡 하우징' },
    ];

    let body = '<div class="text-center py-8 text-sm text-[#7a5a42]">데이터를 불러오는 중...</div>';

    if (this.tab === 'raid') {
      const r = hub?.raid;
      if (r) {
        const pct = Math.max(0, Math.min(100, (r.hp / Math.max(1, r.maxHp)) * 100));
        const remMin = Math.max(0, Math.ceil((r.expiresAt - Date.now()) / 60_000));
        const rows = r.contributors.length
          ? r.contributors.map((c, idx) => `<div class="flex items-center justify-between text-xs py-1 border-b border-[#e8d8c0]"><span><b>#${idx + 1}</b> ${esc(c.name)}</span><span class="font-bold text-[#c8453c] tabular-nums">${c.damage.toLocaleString()} DMG</span></div>`).join('')
          : '<div class="text-xs text-[#8a6a4a] text-center py-3">아직 출격한 트레이너가 없어요. 첫 번째 도전자에 도전하세요!</div>';
        body = `
          <div class="rounded-xl border-2 border-[#c8453c] bg-gradient-to-br from-[#2d1218] to-[#1a0d16] text-white p-3.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2.5">
                <div class="w-12 h-12 rounded-xl bg-white/10 border border-white/25 flex items-center justify-center"><span class="lumi-icon scale-150" style="background-image:url(assets/lumi/${esc(r.species)}.png)"></span></div>
                <div>
                  <div class="text-xs text-[#fca5a5] font-bold">매시 정각 로테이션 · 남은 시간 약 ${remMin}분</div>
                  <div class="text-lg font-bold">🐉 폭주 ${esc(r.name)} <span class="text-xs px-1.5 py-0.5 rounded ml-1" style="background:${TYPE_COLORS[r.type] ?? '#666'}">${esc(r.type)}</span> Lv.${r.level}</div>
                </div>
              </div>
              <div class="text-right">
                <div class="text-xs text-[#fde68a]">내 누적 기여도</div>
                <div class="text-lg font-bold text-[#fde68a] tabular-nums">${r.myDamage.toLocaleString()} DMG</div>
              </div>
            </div>
            <div class="mt-3">
              <div class="flex justify-between text-xs mb-1"><span>서버 공유 보스 HP</span><span class="font-bold tabular-nums">${r.hp.toLocaleString()} / ${r.maxHp.toLocaleString()} (${pct.toFixed(1)}%)</span></div>
              <div class="h-3.5 rounded-full bg-black/50 border border-[#f87171]/60 overflow-hidden">
                <div class="h-full transition-all" style="width:${pct}%;background:linear-gradient(90deg,#ef4444,#f97316,#facc15)"></div>
              </div>
            </div>
            <div class="flex gap-2 mt-3 flex-wrap">
              <button data-hub="raidGo" ${r.defeated ? 'disabled' : ''} class="ph-btn flex-1 ${r.defeated ? 'opacity-50' : ''}" style="background:linear-gradient(#ef4444,#b91c1c);border-color:#450a0a">${r.defeated ? '✅ 이번 시간 토벌 완료!' : '⚔️ 레이드 출격! (6턴 집중 공략)'}</button>
              <button data-hub="raidClaim" ${r.myDamage <= 0 || r.claimed ? 'disabled' : ''} class="ph-btn ${r.myDamage <= 0 || r.claimed ? 'opacity-50' : ''}" style="background:linear-gradient(#eab308,#a16207);border-color:#422006">${r.claimed ? '✓ 보상 수령 완료' : '🎁 기여도 보상 받기'}</button>
            </div>
            <div class="text-[11px] text-[#fcd34d]/90 mt-2">💡 토벌 완료 + 1위 또는 600 DMG 이상 기여 시 <b>랜덤 이로치 루미 볼 + 별빛 루미볼 + 대량 BP/골드</b> 지급!</div>
          </div>
          <div class="mt-3 bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-3">
            <div class="text-sm font-bold text-[#5e3620] mb-1.5">🏆 실시간 레이드 기여도 TOP 10</div>
            ${rows}
          </div>`;
      }
    } else if (this.tab === 'tower') {
      const tw = me.tower ?? { streak: 0, bestStreak: 0, tier: '⚪ 비기너급', wins: 0 };
      const tier = tierForStreak(tw.bestStreak);
      const lead = me.party[0];
      const rankHtml = (hub?.towerRanking ?? []).length
        ? hub!.towerRanking.map((r, i) => `<div class="flex justify-between text-xs py-1 border-b border-[#e8d8c0]"><span><b>#${i + 1}</b> ${esc(r.name)} <span class="text-[#7a5a42]">(${esc(r.tier)})</span></span><b class="text-[#4f46e5]">${r.bestStreak}연승</b></div>`).join('')
        : '<div class="text-xs text-[#8a6a4a] text-center py-2">아직 연승 기록이 없어요!</div>';
      const bpCards = BP_SHOP.map((it) => `
        <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#fffaf2] border border-[#d8b694]">
          <div class="min-w-0">
            <div class="text-xs font-bold text-[#3b2414]">${esc(it.name)}</div>
            <div class="text-[10px] text-[#7a5a42] leading-snug">${esc(it.desc)}</div>
          </div>
          <button data-bp-buy="${esc(it.id)}" class="ph-btn sm shrink-0 ${bp < it.cost ? 'opacity-50' : ''}">${it.cost} BP</button>
        </div>`).join('');
      const teraBtns = lead
        ? ALL_TERA_TYPES.map((tt) => `<button data-tera="${esc(tt)}" class="px-2 py-0.5 text-[11px] rounded font-bold text-white cursor-pointer border border-black/25" style="background:${TYPE_COLORS[tt] ?? '#666'};${(lead.teraType ?? SPECIES[lead.species]?.type) === tt ? 'outline:2px solid #ffe066' : ''}">${esc(tt)}</button>`).join('')
        : '';
      body = `
        <div class="rounded-xl border-2 border-[#6366f1] bg-gradient-to-br from-[#1e1b4b] to-[#312e81] text-white p-3.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div class="text-xs text-[#c7d2fe]">포켓몬 챔피언스 룰 · Lv.50 고정 · 옴니 링 허용 · 10연승마다 보스</div>
              <div class="text-xl font-bold mt-0.5">${esc(tier.name)} · 현재 ${tw.streak}연승 <span class="text-sm text-[#fde68a]">(최고 ${tw.bestStreak}연승)</span></div>
            </div>
            <button data-hub="towerStart" class="ph-btn" style="background:linear-gradient(#f59e0b,#b45309);border-color:#451a03">⚔️ ${tw.streak + 1}연승전 도전!</button>
          </div>
        </div>
        ${lead ? `<div class="mt-2.5 bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-2.5">
          <div class="text-xs font-bold text-[#3b2414] mb-1">💎 선두 루미 [${esc(SPECIES[lead.species]?.name ?? lead.species)}] 테라 타입 변경 (15 BP) · 현재: <b>${esc(lead.teraType ?? SPECIES[lead.species]?.type ?? '')}</b></div>
          <div class="flex flex-wrap gap-1">${teraBtns}</div>
        </div>` : ''}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-2.5">
          <div class="bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-2.5">
            <div class="text-sm font-bold text-[#5e3620] mb-1.5">🏆 주간 배틀 타워 연승 TOP 10</div>
            ${rankHtml}
          </div>
          <div class="bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-2.5">
            <div class="text-sm font-bold text-[#5e3620] mb-1.5">🛍️ BP 교환소 · 챔피언스 기술머신 (보유 ${bp} BP)</div>
            <div class="flex flex-col gap-1.5 max-h-[260px] overflow-y-auto pr-1">${bpCards}</div>
          </div>
        </div>`;
    } else if (this.tab === 'breed') {
      const allLumis = [
        ...me.party.map((c, i) => ({ key: `party:${i}`, label: `[파티] ${c.shiny ? '✨' : ''}${SPECIES[c.species]?.name ?? c.species} Lv.${c.level} (${c.ivs ? Object.values(c.ivs).filter((v) => v >= 31).length : 0}V)` })),
        ...me.box.map((c, i) => ({ key: `box:${i}`, label: `[PC] ${c.shiny ? '✨' : ''}${SPECIES[c.species]?.name ?? c.species} Lv.${c.level} (${c.ivs ? Object.values(c.ivs).filter((v) => v >= 31).length : 0}V)` })),
      ];
      const opts = (sel: string) => allLumis.map((o) => `<option value="${o.key}" ${sel === o.key ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
      const eggsHtml = (me.eggs ?? []).length
        ? me.eggs!.map((eg) => {
          const pct = Math.min(100, Math.round((eg.steps / Math.max(1, eg.needSteps)) * 100));
          const ready = eg.steps >= eg.needSteps;
          return `<div class="p-2.5 rounded-xl border-2 ${ready ? 'border-[#eab308] bg-[#fefce8]' : 'border-[#d8b694] bg-[#fffaf2]'} flex items-center justify-between gap-2">
            <div class="flex-1 min-w-0">
              <div class="text-sm font-bold text-[#3b2414]">🥚 ${esc(eg.parents[0])} × ${esc(eg.parents[1])}의 알 ${eg.eggMove ? '<span class="text-[10px] px-1 rounded bg-[#7c3aed] text-white">유전기 보유</span>' : ''}</div>
              <div class="mt-1 h-2.5 bg-[#e8d8c0] rounded-full overflow-hidden"><div class="h-full bg-[#4f9a45]" style="width:${pct}%"></div></div>
              <div class="text-[11px] text-[#7a5a42] mt-0.5">${eg.steps} / ${eg.needSteps} 걸음 (${pct}%) · 필드를 걸으면 자동으로 부화 게이지가 올라요!</div>
            </div>
            <button data-hatch="${esc(eg.id)}" ${ready ? '' : 'disabled'} class="ph-btn sm ${ready ? '' : 'opacity-45'}">${ready ? '🐣 부화!' : '품는 중'}</button>
          </div>`;
        }).join('')
        : '<div class="text-xs text-[#8a6a4a] text-center py-4">아직 맡겨 둔 알이 없어요. 아래에서 루미 두 마리를 골라 교배해 보세요!</div>';
      body = `
        <div class="bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-3">
          <div class="text-sm font-bold text-[#5e3620] mb-1">🥚 루미 부화장 (교배비 300G)</div>
          <div class="text-xs text-[#7a5a42] mb-2">부모의 <b>개체치(IV) 4개 유전 · 성격 계승 · 챔피언스 유전기 계승 · 이로치 확률 2배(부모 이로치 시 4배!)</b></div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label class="text-xs font-bold text-[#5e3620]">부모 1 (종족 결정)<select data-breed="a" class="mt-1 w-full p-1.5 rounded border-2 border-[#c8a282] bg-white text-xs">${opts(this.breedA)}</select></label>
            <label class="text-xs font-bold text-[#5e3620]">부모 2 (개체치·유전기)<select data-breed="b" class="mt-1 w-full p-1.5 rounded border-2 border-[#c8a282] bg-white text-xs">${opts(this.breedB)}</select></label>
          </div>
          <button data-hub="breedGo" class="ph-btn w-full mt-2.5">🥚 교배해서 알 받기 (300G)</button>
        </div>
        <div class="mt-2.5 flex flex-col gap-2">${eggsHtml}</div>`;
    } else if (this.tab === 'quest') {
      const dq = ensureDailyQuests(me);
      const dqHtml = dq.items.map((q) => {
        const done = q.progress >= q.goal;
        return `<div class="p-2 rounded-lg border border-[#d8b694] bg-[#fffaf2] flex items-center justify-between gap-2">
          <div class="flex-1 min-w-0">
            <div class="text-xs font-bold text-[#3b2414]">${esc(q.title)} <span class="text-[#4f9a45]">(${q.progress}/${q.goal})</span></div>
            <div class="text-[10px] text-[#7a5a42]">보상: ${q.gold.toLocaleString()}G · ${q.bp} BP</div>
          </div>
          ${q.accepted
            ? `<button data-dq-claim="${esc(q.id)}" ${!done || q.claimed ? 'disabled' : ''} class="ph-btn sm ${!done || q.claimed ? 'opacity-45' : ''}">${q.claimed ? '완료' : done ? '🎁 수령' : '진행중'}</button>`
            : `<button data-dq-accept="${esc(q.id)}" class="ph-btn sm" style="background:linear-gradient(#22c55e,#15803d);border-color:#14532d">✅ 수락</button>`}
        </div>`;
      }).join('');

      const g = hub?.myGuild;
      let guildHtml = '';
      if (g) {
        const gmHtml = g.missions.map((m) => {
          const done = m.progress >= m.goal;
          const claimed = (g.claimedBy[m.id] ?? []).includes(me.id);
          return `<div class="p-2 rounded-lg border border-[#d8b694] bg-white flex items-center justify-between gap-2">
            <div class="flex-1 min-w-0">
              <div class="text-xs font-bold text-[#3b2414]">${esc(m.title)} (${m.progress}/${m.goal})</div>
              <div class="text-[10px] text-[#7a5a42]">주간 공동 보상: ${m.gold.toLocaleString()}G · ${m.bp} BP</div>
            </div>
            <button data-gm-claim="${esc(m.id)}" ${!done || claimed ? 'disabled' : ''} class="ph-btn sm ${!done || claimed ? 'opacity-45' : ''}">${claimed ? '완료' : done ? '🎁 수령' : '협동중'}</button>
          </div>`;
        }).join('');
        guildHtml = `
          <div class="flex items-center justify-between mb-2">
            <div class="text-sm font-bold text-[#3b2414]">${esc(g.emblem)} ${esc(g.name)} <span class="text-xs text-[#7a5a42]">(${g.members.length}/20명 · 길드장 ${esc(g.leaderName)})</span></div>
            <button data-hub="guildLeave" class="ph-btn sm ghost">탈퇴</button>
          </div>
          <div class="flex flex-col gap-1.5">${gmHtml}</div>`;
      } else {
        const list = (hub?.guilds ?? []).map((gx) => `<div class="flex items-center justify-between text-xs py-1 border-b border-[#e8d8c0]"><span>${esc(gx.emblem)} <b>${esc(gx.name)}</b> (${gx.memberCount}/20)</span><button data-g-join="${esc(gx.id)}" class="ph-btn sm">가입</button></div>`).join('') || '<div class="text-xs text-[#8a6a4a]">아직 창설된 길드가 없어요. 첫 길드를 만들어 보세요!</div>';
        guildHtml = `
          <div class="flex gap-1.5 mb-2 flex-wrap">
            <select data-g-emblem class="p-1.5 rounded border-2 border-[#c8a282] bg-white text-sm">
              ${['⭐', '🔥', '🌊', '🌿', '❄️', '👑', '⚡'].map((e) => `<option value="${e}" ${this.guildEmblem === e ? 'selected' : ''}>${e}</option>`).join('')}
            </select>
            <input data-g-name type="text" maxlength="16" value="${esc(this.guildName)}" placeholder="새 길드 이름 (2~16자)" class="flex-1 min-w-[140px] px-2 py-1 rounded border-2 border-[#c8a282] bg-white text-xs" />
            <button data-hub="guildCreate" class="ph-btn sm">🛡️ 창설 (1,000G)</button>
          </div>
          <div class="max-h-[140px] overflow-y-auto">${list}</div>`;
      }
      const board = `
          <div class="bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-2.5">
            <div class="text-sm font-bold text-[#5e3620] mb-0.5">📋 오늘의 의뢰 (${esc(dq.dateKey)})</div>
            <div class="text-[11px] text-[#7a5a42] mb-1.5">✅ 수락한 의뢰는 서브 퀘스트로 화면 왼쪽 위에 표시되고, 수락한 뒤부터 진행도가 쌓여요.</div>
            <div class="flex flex-col gap-1.5">${dqHtml}</div>
          </div>`;
      body = this.questMode === 'board'
        ? `${board}<div class="text-[11px] text-[#7a5a42] mt-2 text-center">🛡️ 길드 가입 · 주간 공동 미션은 도시(빛누리 · 왕관 시티)의 길드 회관에서 할 수 있어요.</div>`
        : `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${board}
          <div class="bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-2.5">
            <div class="text-sm font-bold text-[#5e3620] mb-1.5">🛡️ 길드 & 주간 공동 미션</div>
            ${guildHtml}
          </div>
        </div>`;
    } else if (this.tab === 'festival') {
      const season = 'winter' as const;
      const fest = SEASONAL_FESTIVALS[season];
      const fTasks = fest.tasks.map((tk) => {
        const st = tk.check(me);
        const done = st.cur >= st.goal;
        const claimed = (me.festivalClaims ?? []).includes(`${season}:${tk.id}`);
        return `<div class="p-2 rounded-lg bg-white/95 border border-[#d8b694] flex items-center justify-between gap-2 text-[#3b2414]">
          <div class="min-w-0">
            <div class="text-xs font-bold">${esc(tk.title)} (${Math.min(st.cur, st.goal)}/${st.goal})</div>
            <div class="text-[10px] text-[#7a5a42]">${esc(tk.desc)} · ${tk.gold.toLocaleString()}G + ${tk.bp} BP</div>
          </div>
          <button data-fest-claim="${esc(tk.id)}" ${!done || claimed ? 'disabled' : ''} class="ph-btn sm ${!done || claimed ? 'opacity-45' : ''}">${claimed ? '완료' : done ? '🎁 수령' : '진행중'}</button>
        </div>`;
      }).join('');

      body = `
        <div class="rounded-xl border-2 p-3 text-white" style="border-color:${fest.themeColor};background:linear-gradient(135deg,${fest.themeColor},#1e1b4b)">
          <div class="text-lg font-bold">${fest.emoji} 현재 시즌 축제: ${esc(fest.name)}</div>
          <div class="text-xs opacity-90 mt-0.5 mb-2">${esc(fest.banner)}</div>
          <div class="flex flex-col gap-1.5">${fTasks}</div>
        </div>`;
    } else if (this.tab === 'housing') {
      const owned = new Set(me.housing?.ownedFurniture ?? []);
      const hCards = HOUSING_CATALOG.map((it) => {
        const has = owned.has(it.id);
        return `<div class="p-2 rounded-lg bg-[#fffaf2] border border-[#d8b694] flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-bold text-[#3b2414]">${esc(it.name)}</div>
            <div class="text-[10px] text-[#7a5a42]">${esc(it.desc)}</div>
          </div>
          ${has
            ? (it.kind !== 'furniture' ? `<button data-h-style="${it.kind}:${esc(it.name)}" class="ph-btn sm ghost">적용</button>` : '<span class="text-[10px] font-bold text-[#4f9a45]">보유중</span>')
            : `<button data-h-buy="${esc(it.id)}" class="ph-btn sm">${it.price.toLocaleString()}G</button>`}
        </div>`;
      }).join('');
      const tkToday = todayKey();
      const hRank = (hub?.houseRanking ?? []).map((r, i) => {
        const liked = (me.likedHouses ?? []).includes(`${tkToday}:${r.uid}`);
        const isMe = r.uid === me.id;
        return `<div class="flex items-center justify-between text-xs py-1 border-b border-[#e8d8c0]">
          <span><b>#${i + 1}</b> ${esc(r.name)} <span class="text-[#7a5a42]">(${esc(r.style)})</span></span>
          <div class="flex items-center gap-1.5">
            <b class="text-[#e11d48]">❤️ ${r.likes}</b>
            ${!isMe ? `<button data-h-like="${esc(r.uid)}" ${liked ? 'disabled' : ''} class="px-1.5 py-0.5 text-[10px] rounded border border-[#e11d48] ${liked ? 'opacity-40' : 'bg-[#ffe4e6] text-[#be123c] cursor-pointer'}">${liked ? '완료' : '좋아요'}</button>` : ''}
          </div>
        </div>`;
      }).join('') || '<div class="text-xs text-[#8a6a4a] text-center py-2">등록된 하우징이 없어요!</div>';

      body = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div class="bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-2.5">
            <div class="text-sm font-bold text-[#5e3620] mb-1">🏡 하우징 가구 · 벽지 · 바닥 (${owned.size}/${HOUSING_CATALOG.length})</div>
            <div class="text-[11px] text-[#7a5a42] mb-1.5">내 집 스타일: <b>${esc(me.housing?.wall ?? '기본 원목')}</b> · 누적 좋아요 <b class="text-[#e11d48]">❤️ ${me.housing?.likes ?? 0}</b></div>
            <div class="flex flex-col gap-1.5 max-h-[210px] overflow-y-auto pr-1">${hCards}</div>
          </div>
          <div class="bg-[#fffaf2] border-2 border-[#d8b694] rounded-xl p-2.5">
            <div class="text-sm font-bold text-[#5e3620] mb-1.5">🏆 주간 베스트 하우스 TOP 10 (방문 좋아요 +100G)</div>
            ${hRank}
          </div>
        </div>`;
    }

    this.node.innerHTML = `
      <div class="px-panel w-[min(880px,96cqw)] max-h-[92cqh] flex flex-col overflow-hidden" style="background:#fdf3e7">
        <div class="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#d8b694] shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-2xl">${this.locked ? this.placeTitle()[0] : '🏆'}</span>
            <div>
              <div class="text-xl font-bold text-[#3b2414] leading-tight">${this.locked ? this.placeTitle()[1] : '루미 챔피언스 허브'}</div>
              <div class="text-[11px] text-[#8a5a42]">${this.locked ? this.placeTitle()[2] : '레이드 · 배틀 타워 · 루미 부화장 · 일일 의뢰 & 길드 · 시즌 축제 · 하우징'}</div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="px-2 py-1 rounded-lg bg-[#eef2ff] border-2 border-[#6366f1] text-xs font-bold text-[#312e81]">🏆 ${bp.toLocaleString()} BP</span>
            <span class="px-2 py-1 rounded-lg bg-[#fff4d8] border-2 border-[#d49a3a] text-xs font-bold text-[#7a4a12]">🪙 ${gold.toLocaleString()}G</span>
            <button data-hub-close class="px-btn text-sm !py-1 !px-3">닫기</button>
          </div>
        </div>
        <div class="${this.locked ? 'hidden' : 'flex'} gap-1.5 mt-2 overflow-x-auto shrink-0 pb-1">
          ${tabs.map((tb) => `<button data-hub-tab="${tb.id}" class="px-2.5 py-1.5 rounded-lg border-2 text-xs font-bold whitespace-nowrap cursor-pointer ${this.tab === tb.id ? 'bg-[#3b2414] text-[#ffe58a] border-[#1e1008]' : 'bg-[#fff8ec] text-[#6e4024] border-[#c8a282]'}">${tb.label}</button>`).join('')}
        </div>
        <div class="flex-1 min-h-0 overflow-y-auto mt-2 pr-1 overscroll-contain" style="-webkit-overflow-scrolling:touch">
          ${body}
        </div>
      </div>`;

    this.bindEvents();
  },

  bindEvents() {
    if (!this.node) return;
    this.node.querySelector('[data-hub-close]')?.addEventListener('click', () => this.close());
    this.node.querySelectorAll<HTMLButtonElement>('[data-hub-tab]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.tab = b.dataset.hubTab as HubTab; this.render(); };
    });
    this.node.querySelector('[data-hub="raidGo"]')?.addEventListener('click', () => void this.runAction({ kind: 'raidChallenge' }));
    this.node.querySelector('[data-hub="raidClaim"]')?.addEventListener('click', () => void this.runAction({ kind: 'raidClaim' }));
    this.node.querySelector('[data-hub="towerStart"]')?.addEventListener('click', () => void this.runAction({ kind: 'towerStart' }));
    this.node.querySelectorAll<HTMLButtonElement>('[data-bp-buy]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'towerBuyBp', itemId: b.dataset.bpBuy! });
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-tera]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'changeTera', where: 'party', index: 0, teraType: b.dataset.tera as LumiType });
    });
    this.node.querySelector<HTMLSelectElement>('[data-breed="a"]')?.addEventListener('change', (e) => { this.breedA = (e.target as HTMLSelectElement).value; });
    this.node.querySelector<HTMLSelectElement>('[data-breed="b"]')?.addEventListener('change', (e) => { this.breedB = (e.target as HTMLSelectElement).value; });
    this.node.querySelector('[data-hub="breedGo"]')?.addEventListener('click', () => {
      const [aw, ai] = this.breedA.split(':');
      const [bw, bi] = this.breedB.split(':');
      void this.runAction({ kind: 'breedStart', aWhere: aw === 'box' ? 'box' : 'party', aIdx: Number(ai || 0), bWhere: bw === 'box' ? 'box' : 'party', bIdx: Number(bi || 0) });
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-hatch]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'eggHatch', eggId: b.dataset.hatch! });
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-dq-accept]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'dailyAccept', questId: b.dataset.dqAccept! }).then(() => subQuestTracker.show());
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-dq-claim]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'dailyClaim', questId: b.dataset.dqClaim! });
    });
    this.node.querySelector<HTMLInputElement>('[data-g-name]')?.addEventListener('input', (e) => { this.guildName = (e.target as HTMLInputElement).value; });
    this.node.querySelector<HTMLSelectElement>('[data-g-emblem]')?.addEventListener('change', (e) => { this.guildEmblem = (e.target as HTMLSelectElement).value; });
    this.node.querySelector('[data-hub="guildCreate"]')?.addEventListener('click', () => void this.runAction({ kind: 'guildCreate', name: this.guildName, emblem: this.guildEmblem }));
    this.node.querySelector('[data-hub="guildLeave"]')?.addEventListener('click', () => void this.runAction({ kind: 'guildLeave' }));
    this.node.querySelectorAll<HTMLButtonElement>('[data-g-join]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'guildJoin', guildId: b.dataset.gJoin! });
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-gm-claim]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'guildClaim', missionId: b.dataset.gmClaim! });
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-fest-claim]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'festivalClaim', taskId: b.dataset.festClaim! });
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-h-buy]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'housingBuy', itemId: b.dataset.hBuy! });
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-h-style]').forEach((b) => {
      b.onclick = () => {
        const [k, name] = b.dataset.hStyle!.split(':');
        void this.runAction({ kind: 'housingStyle', ...(k === 'wall' ? { wall: name } : { floor: name }) }, `🏡 ${name} 스타일을 적용했어요!`);
      };
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-h-like]').forEach((b) => {
      b.onclick = () => void this.runAction({ kind: 'likeHouse', targetUid: b.dataset.hLike! });
    });
  },
};
