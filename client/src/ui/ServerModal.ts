// 타이틀 화면 › 멀티플레이 서버 선택 모달
//  - 실시간 서버 인원(예: 0/10) 확인 및 정원 초과 시 입장 차단 + 싱글플레이 안내
//  - 상단에 서버 증설 후원 문구 + 캐쉬 상점(BM · PayPal/토스) 바로 열기 버튼 제공
import { BM_CASH_PACKS, formatCash, formatKrw, formatUsd, type BmCashPack } from '@shared/bmShop';
import { sfx } from '../audio/Sfx';

export interface ServerChannelInfo {
  id: string;
  name: string;
  online: number;
  max: number;
  state: 'ready' | 'sleeping' | 'waking' | 'offline';
}

export interface ServerModalOpts {
  serverUrl: string;
  onJoinServer: (ch: ServerChannelInfo) => void;
  onStartSolo: () => void;
  onBuyCashPack: (pack: BmCashPack) => Promise<void>;
}

const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&gt;', '&amp;': '&amp;', '"': '&quot;' })[c] ?? c);
const root = () => document.getElementById('ui') ?? document.body;

async function fetchServers(baseUrl: string): Promise<{ ok: boolean; servers: ServerChannelInfo[]; error?: string }> {
  const clean = baseUrl.replace(/\/+$/, '');
  const tryUrl = async (path: string) => {
    const ac = new AbortController();
    const timer = window.setTimeout(() => ac.abort(), 5000);
    try {
      const res = await fetch(`${clean}${path}`, { cache: 'no-store', signal: ac.signal });
      if (!res.ok) return null;
      return (await res.json()) as {
        ok?: boolean;
        online?: number;
        maxPlayers?: number;
        state?: 'ready' | 'sleeping' | 'waking';
        servers?: ServerChannelInfo[];
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const data = (await tryUrl('/api/servers')) ?? (await tryUrl('/health?format=json'));
  if (!data) {
    return {
      ok: false,
      servers: [{ id: 'asia-1', name: '루미나 1서버 (아시아)', online: 0, max: 10, state: 'offline' }],
      error: '서버 상태를 불러오지 못했어요. 잠시 후 새로고침하거나 싱글플레이를 이용해 주세요.',
    };
  }
  const servers: ServerChannelInfo[] = Array.isArray(data.servers) && data.servers.length
    ? data.servers
    : [{
        id: 'asia-1',
        name: '루미나 1서버 (아시아)',
        online: Number(data.online ?? 0),
        max: Math.max(1, Number(data.maxPlayers ?? 10)),
        state: data.state ?? 'ready',
      }];
  return { ok: true, servers };
}

export const serverModal = {
  node: null as HTMLDivElement | null,
  opts: null as ServerModalOpts | null,
  servers: [] as ServerChannelInfo[],
  loading: false,
  error: '',
  view: 'servers' as 'servers' | 'bm',

  get open() { return !!this.node; },

  show(opts: ServerModalOpts) {
    this.close(false);
    this.opts = opts;
    this.view = 'servers';
    this.loading = true;
    this.error = '';
    this.servers = [];

    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d18]/75 pointer-events-auto p-3';
    wrap.onclick = (e) => { if (e.target === wrap) this.close(); };
    root().appendChild(wrap);
    this.node = wrap;
    this.render();
    void this.refresh();
  },

  async refresh() {
    if (!this.opts || !this.node) return;
    this.loading = true;
    this.error = '';
    this.render();
    const res = await fetchServers(this.opts.serverUrl);
    if (!this.node) return;
    this.loading = false;
    this.servers = res.servers;
    this.error = res.error ?? '';
    this.render();
  },

  close(playSfx = true) {
    if (this.node) {
      this.node.remove();
      this.node = null;
      if (playSfx) sfx.play('tap');
    }
  },

  render() {
    if (!this.node || !this.opts) return;

    const allFull = this.servers.length > 0 && this.servers.every((s) => s.online >= s.max);

    const sponsorBanner = `
      <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl border-2 border-[#d49a3a] bg-gradient-to-r from-[#fff5dc] to-[#ffe9c2]">
        <div class="flex items-center gap-2 min-w-0 flex-1">
          <span class="text-xl shrink-0">💝</span>
          <div class="min-w-0">
            <div class="text-sm font-bold text-[#6e3a10]">후원을 통해 서버 증설을 도와주세요!</div>
            <div class="text-[11px] text-[#8a5a32]">서버 안정화를 위해 정원을 10명으로 제한해 운영 중이에요.</div>
          </div>
        </div>
        <button type="button" data-sm-bm class="px-btn text-xs !py-1.5 !px-3 shrink-0" style="background:linear-gradient(#f0b840,#c87d1c);border-color:#5e3610">
          ${this.view === 'bm' ? '← 서버 목록으로' : '💎 캐쉬 충전 (후원 · BM)'}
        </button>
      </div>`;

    let bodyHtml = '';
    if (this.view === 'bm') {
      bodyHtml = `
        <div class="flex flex-col gap-2 mt-2 min-h-0 overflow-y-auto pr-1 overscroll-contain" style="-webkit-overflow-scrolling:touch">
          <div class="text-xs text-[#6e4024] bg-[#fffaf0] border border-[#d8b67c] rounded-lg px-3 py-2 leading-relaxed">
            💎 <b>별빛 캐쉬</b>를 충전하면 서버 증설에 큰 힘이 되며, 인게임 <b>캐쉬 상점 · 별빛 옷가게</b>에서 UI 테마·캐릭터 의상·루미 코디를 바로 구매할 수 있어요!
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${BM_CASH_PACKS.map((p) => `
              <button type="button" data-sm-pack="${p.id}" class="text-left p-2.5 rounded-xl border-2 border-[#d49a3a] bg-[#fffaf0] hover:bg-[#fff2d6] transition-all cursor-pointer flex flex-col gap-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-sm font-bold text-[#3b2414]">💎 ${esc(p.name)}</span>
                  ${p.badge ? `<span class="px-1.5 py-0.5 text-[10px] rounded bg-[#d94a8c] text-white font-bold">${esc(p.badge)}</span>` : ''}
                </div>
                <div class="text-[11px] text-[#7a5430]">지급: <b>${formatCash(p.totalCash)}</b>${p.bonusCash > 0 ? ` (+${formatCash(p.bonusCash)})` : ''}</div>
                <div class="flex items-center justify-between mt-1 pt-1 border-t border-[#e8d2a8]">
                  <span class="text-xs font-bold text-[#2f6ac0]">${formatKrw(p.priceKrw)} / ${formatUsd(p.priceUsd)}</span>
                  <span class="text-[11px] font-bold text-[#4f9a45]">충전하기 ›</span>
                </div>
              </button>`).join('')}
          </div>
        </div>`;
    } else {
      const listHtml = this.loading
        ? `<div class="py-8 text-center text-sm text-[#7a5430]">서버 인원수를 확인하는 중...</div>`
        : this.servers.map((s) => {
            const full = s.online >= s.max;
            const offline = s.state === 'offline';
            const disabled = full || offline;
            const ratio = Math.min(100, Math.round((s.online / Math.max(1, s.max)) * 100));
            const statusPill = offline
              ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#6e6a66] text-white">⚪ 연결 확인 필요</span>'
              : full
                ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#c8453c] text-white">🔴 정원 마감 (만원)</span>'
                : s.state === 'sleeping'
                  ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#4a5c8a] text-white">🌙 절전 대기 (입장 시 자동 기동)</span>'
                  : '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#4f9a45] text-white">🟢 입장 가능</span>';
            const barColor = full ? '#c8453c' : ratio >= 70 ? '#e09a32' : '#5fc04a';

            return `
              <button type="button" data-sm-join="${esc(s.id)}" ${disabled ? 'disabled' : ''}
                class="w-full text-left p-3 rounded-xl border-2 transition-all ${disabled ? 'bg-[#eee4d4] border-[#b8a48c] opacity-75 cursor-not-allowed' : 'bg-[#fffaf0] border-[#6ea858] hover:bg-[#f2fae8] hover:-translate-y-0.5 cursor-pointer shadow-[0_3px_0_#3a6e34]'}">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-xl">🌟</span>
                    <div class="min-w-0">
                      <div class="text-base font-bold text-[#3b2414] truncate">${esc(s.name)}</div>
                      <div class="mt-0.5">${statusPill}</div>
                    </div>
                  </div>
                  <div class="text-right shrink-0">
                    <div class="text-xl font-bold tabular-nums ${full ? 'text-[#c8453c]' : 'text-[#2f7a3a]'}">${s.online} / ${s.max}</div>
                    <div class="text-[11px] text-[#7a5430]">${full ? '입장 불가' : offline ? '응답 없음' : '클릭하여 입장 ›'}</div>
                  </div>
                </div>
                <div class="mt-2 h-2 rounded-full bg-[#3b2414]/20 overflow-hidden">
                  <div class="h-full transition-all" style="width:${ratio}%;background:${barColor}"></div>
                </div>
              </button>`;
          }).join('');

      bodyHtml = `
        <div class="flex flex-col gap-2.5 mt-2.5 min-h-0 overflow-y-auto overscroll-contain">
          <div class="flex items-center justify-between">
            <span class="text-sm font-bold text-[#5e3620]">🌐 멀티플레이 서버 목록</span>
            <button type="button" data-sm-refresh class="ph-btn ghost sm">🔄 새로고침</button>
          </div>
          ${this.error ? `<div class="text-xs text-[#c8453c] bg-[#ffeef0] border border-[#e8a8b0] rounded-lg px-2.5 py-1.5">${esc(this.error)}</div>` : ''}
          ${listHtml}
          ${allFull ? `
            <div class="p-3 rounded-xl border-2 border-[#c8453c] bg-[#fff0ef] text-center flex flex-col gap-2">
              <div class="text-xs font-bold text-[#a82c24]">서버 정원(${this.servers[0].online}/${this.servers[0].max})이 모두 찼습니다!<br>지금은 멀티플레이 입장이 불가능해요. 싱글플레이(스토리 모드)로 즐겨 주세요.</div>
              <button type="button" data-sm-solo class="px-btn green text-sm !py-2 w-full">📖 싱글플레이 (스토리 모드) 시작하기</button>
            </div>` : `
            <div class="text-[11px] text-[#7a5430] text-center pt-0.5">
              서버를 클릭하면 구글 계정 로그인 후 멀티플레이에 입장해요.
            </div>`}
        </div>`;
    }

    this.node.innerHTML = `
      <div class="px-panel w-[min(560px,95cqw)] max-h-[90cqh] flex flex-col overflow-hidden" style="background:#fdf6e8">
        <div class="flex items-center justify-between gap-2 pb-2 mb-2 border-b-2 border-[#d8b67c] shrink-0">
          <div class="text-lg font-bold text-[#3b2414]">🌐 멀티플레이 서버 선택</div>
          <button type="button" data-sm-close class="px-btn text-xs !py-1 !px-3">닫기</button>
        </div>
        ${sponsorBanner}
        ${bodyHtml}
      </div>`;

    this.node.querySelector<HTMLButtonElement>('[data-sm-close]')!.onclick = () => this.close();
    this.node.querySelector<HTMLButtonElement>('[data-sm-bm]')!.onclick = () => {
      sfx.play('blip');
      this.view = this.view === 'bm' ? 'servers' : 'bm';
      this.render();
    };
    this.node.querySelector<HTMLButtonElement>('[data-sm-refresh]')?.addEventListener('click', () => {
      sfx.play('tap');
      void this.refresh();
    });
    this.node.querySelector<HTMLButtonElement>('[data-sm-solo]')?.addEventListener('click', () => {
      sfx.play('confirm');
      const fn = this.opts!.onStartSolo;
      this.close(false);
      fn();
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-sm-join]').forEach((b) => {
      b.onclick = () => {
        const ch = this.servers.find((s) => s.id === b.dataset.smJoin);
        if (!ch || ch.online >= ch.max || ch.state === 'offline') return;
        sfx.play('confirm');
        const fn = this.opts!.onJoinServer;
        this.close(false);
        fn(ch);
      };
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-sm-pack]').forEach((b) => {
      b.onclick = () => {
        const pack = BM_CASH_PACKS.find((p) => p.id === b.dataset.smPack);
        if (!pack) return;
        sfx.play('confirm');
        void this.opts!.onBuyCashPack(pack);
      };
    });
  },
};
