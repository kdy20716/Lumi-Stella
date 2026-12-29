// 왼쪽 위 작은 서브 퀘스트 창: 게시판 · 길드에서 수락한 의뢰의 진행도
//  - 창을 클릭하면 사라짐 → 휴대폰 [퀘스트] 앱의 [📍 안내] 버튼으로 다시 표시
import { MAP_META, type PlayerState } from '@shared/types';
import { solarisApprovalRating, solarisTownApprovals, solarisTownForMap } from '@shared/sim/solarisSideStory';
import { sfx } from '../audio/Sfx';

const HIDE_KEY = 'sf:subquest-hidden';
const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' })[c]!);
const isSolarisMap = (mapId: string | undefined) =>
  !!mapId && (MAP_META[mapId as keyof typeof MAP_META]?.region === 'solaris' || mapId.startsWith('sol_') || mapId.startsWith('in_sol_') || mapId.startsWith('trial_sol_'));

export const subQuestTracker = {
  node: null as HTMLDivElement | null,
  getMe: null as (() => PlayerState | null) | null,
  timer: 0,
  last: '',

  get hidden() { try { return localStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } },

  bind(getMe: () => PlayerState | null) {
    this.getMe = getMe;
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.render(), 1000);
    this.render();
  },

  /** 휴대폰 [안내] 버튼 · 의뢰 수락 시: 다시 보이게 */
  show() {
    try { localStorage.removeItem(HIDE_KEY); } catch { /* 저장 불가 브라우저 */ }
    this.last = '';
    this.render();
  },

  hide() {
    try { localStorage.setItem(HIDE_KEY, '1'); } catch { /* 저장 불가 브라우저 */ }
    this.render();
  },

  /** 수락했고 아직 보상을 안 받은 의뢰 */
  active(me: PlayerState | null) {
    return (me?.dailyQuests?.items ?? []).filter((q) => q.accepted && !q.claimed);
  },

  render() {
    const me = this.getMe?.() ?? null;
    const list = this.active(me);
    const inSolaris = isSolarisMap(me?.map);
    if ((!list.length && !inSolaris) || this.hidden) { this.node?.remove(); this.node = null; this.last = ''; return; }
    const questHtml = list.map((q) => {
      const done = q.progress >= q.goal;
      return `<div class="flex items-center gap-1.5"><span>${done ? '✅' : '▫️'}</span><span class="truncate ${done ? 'text-[#86efac]' : ''}">${esc(q.title)}</span><b class="ml-auto tabular-nums">${Math.min(q.progress, q.goal)}/${q.goal}</b></div>`;
    }).join('');
    let approvalHtml = '';
    if (inSolaris && me) {
      const r = solarisApprovalRating(me.flags);
      const towns = solarisTownApprovals(me.flags);
      const resolvedCnt = towns.filter((t) => t.resolved).length;
      const curTownId = solarisTownForMap(me.map);
      const curTown = curTownId ? towns.find((t) => t.id === curTownId) : null;
      const townLine = curTown
        ? `<div class="mt-1 pt-1 border-t border-[#ffffff]/12 flex items-center justify-between gap-1 text-[9.5px]">
             <span class="truncate ${curTown.resolved ? 'text-[#86efac]' : 'text-[#fde68a]'}">📍 ${esc(curTown.name)} · ${esc(curTown.statusLabel)}</span>
             <b class="shrink-0 tabular-nums text-[#58e8c8]">${curTown.pct}%</b>
           </div>`
        : '';
      approvalHtml = `
        <div class="${list.length ? 'mt-1.5 pt-1.5 border-t border-[#d8b06a]/30' : ''}">
          <div class="flex items-center justify-between text-[10.5px] font-bold">
            <span class="text-[#58e8c8]">🗳️ 공명회 ${r.resonancePct}%</span>
            <span class="text-[#ff8585]">지배연맹 ${r.dominionPct}%</span>
          </div>
          <div class="mt-0.5 h-2 rounded-full overflow-hidden bg-[#ff5a6e]/65 border border-[#ffffff]/25">
            <div class="h-full bg-gradient-to-r from-[#2dd4bf] to-[#58e8c8]" style="width:${r.resonancePct}%"></div>
          </div>
          <div class="mt-0.5 flex items-center justify-between text-[9.5px] text-[#d8cef0] gap-1">
            <span class="truncate">${esc(r.stage)}</span>
            <span class="shrink-0 text-[#fde68a]">${resolvedCnt}/8마을</span>
          </div>
          ${townLine}
        </div>`;
    }
    const key = `${questHtml}|${approvalHtml}`;
    if (key === this.last && this.node) return;
    this.last = key;
    if (!this.node) {
      const n = document.createElement('div');
      n.className = 'absolute left-2 top-11 z-30 pointer-events-auto cursor-pointer select-none';
      n.title = '클릭하면 숨겨져요 · 휴대폰 [퀘스트] 앱의 [📍 안내]로 다시 볼 수 있어요';
      n.onclick = () => { sfx.play('tap'); this.hide(); };
      (document.getElementById('ui') ?? document.body).appendChild(n);
      this.node = n;
    }
    this.node.innerHTML = `
      <div class="w-[min(238px,48cqw)] rounded-lg border-2 border-[#d8b06a] bg-[#1f1430]/88 text-[#fff4d8] px-2.5 py-1.5 text-[11px] leading-snug shadow-lg">
        ${list.length ? `<div class="font-bold text-[#ffd76a] mb-0.5">📋 서브 퀘스트 <span class="font-normal text-[#c9b8e6]">· 클릭 숨김</span></div><div class="flex flex-col gap-0.5">${questHtml}</div>` : `<div class="font-bold text-[#58e8c8] mb-0.5">⛵ 솔라리스 지지율 현황</div>`}
        ${approvalHtml}
      </div>`;
  },
};
