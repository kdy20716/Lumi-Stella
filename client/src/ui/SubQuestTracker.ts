// 왼쪽 위 작은 서브 퀘스트 창: 게시판 · 길드에서 수락한 의뢰의 진행도
//  - 창을 클릭하면 사라짐 → 휴대폰 [퀘스트] 앱의 [📍 안내] 버튼으로 다시 표시
import type { PlayerState } from '@shared/types';
import { sfx } from '../audio/Sfx';

const HIDE_KEY = 'sf:subquest-hidden';
const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' })[c]!);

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
    if (!list.length || this.hidden) { this.node?.remove(); this.node = null; this.last = ''; return; }
    const html = list.map((q) => {
      const done = q.progress >= q.goal;
      return `<div class="flex items-center gap-1.5"><span>${done ? '✅' : '▫️'}</span><span class="truncate ${done ? 'text-[#86efac]' : ''}">${esc(q.title)}</span><b class="ml-auto tabular-nums">${Math.min(q.progress, q.goal)}/${q.goal}</b></div>`;
    }).join('');
    if (html === this.last && this.node) return;
    this.last = html;
    if (!this.node) {
      const n = document.createElement('div');
      n.className = 'absolute left-2 top-11 z-30 pointer-events-auto cursor-pointer select-none';
      n.title = '클릭하면 숨겨져요 · 휴대폰 [퀘스트] 앱의 [📍 안내]로 다시 볼 수 있어요';
      n.onclick = () => { sfx.play('tap'); this.hide(); };
      (document.getElementById('ui') ?? document.body).appendChild(n);
      this.node = n;
    }
    this.node.innerHTML = `
      <div class="w-[min(230px,46cqw)] rounded-lg border-2 border-[#d8b06a] bg-[#1f1430]/85 text-[#fff4d8] px-2 py-1.5 text-[11px] leading-snug shadow-lg">
        <div class="font-bold text-[#ffd76a] mb-0.5">📋 서브 퀘스트 <span class="font-normal text-[#c9b8e6]">· 클릭해서 숨기기</span></div>
        <div class="flex flex-col gap-0.5">${html}</div>
      </div>`;
  },
};
