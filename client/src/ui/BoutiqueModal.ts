// 별빛 옷가게 전용 피팅룸 모달: 왼쪽에서 캐릭터 의상 / 루미 의상을 하나씩 눌러 시착하고,
// 오른쪽 거울 미리보기에서 4방향(앞/왼/오른/뒤) 착용 모습 확인 + 바로 구매/장착
import {
  BM_LUMI_FX,
  BM_OUTFIT_FX,
  BM_PRODUCTS,
  LUMI_COORDS,
  STARTER_LUMI_IDS,
  STARTER_LUMI_SET,
  formatCash,
  isBmUnlocked,
  type BmCategory,
  type BmProduct,
} from '@shared/bmShop';
import { SPECIES } from '@shared/data';
import type { PlayerState } from '@shared/types';
import { sfx } from '../audio/Sfx';
import { lumiSheetUrl } from './LumiCoord';

export type BoutiqueTab = 'outfit' | 'lumi';
type PreviewDir = 'down' | 'left' | 'right' | 'up';

export interface BoutiqueCtx {
  me(): PlayerState;
  buyBm(product: BmProduct): Promise<boolean>;
  equipBm(category: BmCategory, itemId: string): void;
  openCashShop(): void;
}

const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;' })[c]!);
const root = () => document.getElementById('ui') ?? document.body;

const DIR_ROW: Record<PreviewDir, number> = { down: 4, left: 5, right: 6, up: 7 }; // walk rows (start 32,40,48,56 -> 8cols)
const LUMI_FRAME: Record<'down' | 'left' | 'up', [number, number]> = { down: [0, 1], left: [2, 3], up: [4, 5] };

export const boutiqueModal = {
  node: null as HTMLDivElement | null,
  ctx: null as BoutiqueCtx | null,
  tab: 'outfit' as BoutiqueTab,
  selectedId: '' as string,
  dir: 'down' as PreviewDir,
  lumiSp: 'morak' as string,
  animTimer: 0 as number,
  animTick: 0,
  busy: false,

  get open() { return !!this.node; },

  show(ctx: BoutiqueCtx, initialTab: BoutiqueTab = 'outfit') {
    this.close(false);
    this.ctx = ctx;
    this.tab = initialTab;
    this.dir = 'down';
    const me = ctx.me();
    const leadStarter = me.party.find((c) => STARTER_LUMI_SET.has(c.species))?.species;
    this.lumiSp = leadStarter ?? STARTER_LUMI_IDS[0];
    this.pickDefaultSelection();

    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d18]/70 pointer-events-auto p-3';
    wrap.onclick = (e) => { if (e.target === wrap && !this.busy) this.close(); };
    root().appendChild(wrap);
    this.node = wrap;
    this.render();
    this.startAnim();
  },

  pickDefaultSelection() {
    const me = this.ctx?.me();
    const list = BM_PRODUCTS.filter((p) => p.category === this.tab);
    if (!list.length) { this.selectedId = ''; return; }
    if (this.tab === 'outfit' && me?.look && list.some((p) => p.id === me.look)) {
      this.selectedId = me.look;
    } else if (this.tab === 'lumi' && me?.lumiCoord && list.some((p) => p.id === me.lumiCoord)) {
      this.selectedId = me.lumiCoord;
    } else {
      this.selectedId = list[0].id;
    }
  },

  startAnim() {
    clearInterval(this.animTimer);
    this.animTimer = window.setInterval(() => {
      if (!this.node) { clearInterval(this.animTimer); return; }
      this.animTick = (this.animTick + 1) % 4;
      this.updatePreviewFrame();
    }, 240);
  },

  updatePreviewFrame() {
    if (!this.node) return;
    const sp = this.node.querySelector<HTMLElement>('[data-bq-sprite]');
    if (!sp) return;
    if (this.tab === 'outfit') {
      const col = this.animTick % 4;
      const row = DIR_ROW[this.dir];
      const size = 144; // 48px * 3
      sp.style.backgroundPosition = `${-col * size}px ${-row * size}px`;
    } else {
      const ldir: 'down' | 'left' | 'up' = this.dir === 'right' ? 'left' : this.dir;
      const frames = LUMI_FRAME[ldir];
      const f = frames[this.animTick % 2];
      const size = 128; // 32px * 4
      sp.style.backgroundPosition = `${-f * size}px 0px`;
      sp.style.transform = this.dir === 'right' ? 'scaleX(-1)' : '';
    }
  },

  close(playSfx = true) {
    clearInterval(this.animTimer);
    this.animTimer = 0;
    if (this.node) {
      this.node.remove();
      this.node = null;
      if (playSfx) sfx.play('tap');
    }
  },

  render() {
    if (!this.node || !this.ctx) return;
    const me = this.ctx.me();
    const list = BM_PRODUCTS.filter((p) => p.category === this.tab);
    const sel = list.find((p) => p.id === this.selectedId) ?? list[0];
    if (sel) this.selectedId = sel.id;

    const ownedSet = new Set(this.tab === 'outfit' ? (me.ownedOutfits ?? []) : (me.ownedLumiCoords ?? []));
    const equippedId = this.tab === 'outfit' ? (me.look ?? '') : (me.lumiCoord ?? '');
    const cash = Math.max(0, Math.round(me.cash ?? 0));

    const itemCards = list.map((p) => {
      const active = sel?.id === p.id;
      const owned = ownedSet.has(p.id);
      const eq = equippedId === p.id;
      const unlock = isBmUnlocked(p, me);
      const badge = eq
        ? '<span class="px-1.5 py-0.5 text-[10px] rounded bg-[#4f9a45] text-white font-bold">착용 중</span>'
        : owned
          ? '<span class="px-1.5 py-0.5 text-[10px] rounded bg-[#3b6ea5] text-white font-bold">보유</span>'
          : !unlock.unlocked
            ? '<span class="px-1.5 py-0.5 text-[10px] rounded bg-[#7a6452] text-white">🔒 잠금</span>'
            : `<span class="px-1.5 py-0.5 text-[10px] rounded bg-[#d94a8c] text-white font-bold">💎 ${p.priceKrw.toLocaleString()}</span>`;

      const thumb = this.tab === 'outfit'
        ? `<div class="w-11 h-11 rounded-lg border-2 border-[#c8a282] bg-[#fffaf4] shrink-0 overflow-hidden flex items-center justify-center">
             <div style="width:48px;height:48px;background-image:url(assets/characters/${esc(p.id)}.png);background-size:384px auto;background-position:0 0;image-rendering:pixelated;transform:scale(0.95)"></div>
           </div>`
        : `<div class="w-11 h-11 rounded-lg border-2 border-[#c8a282] bg-[#fffaf4] shrink-0 overflow-hidden flex items-center justify-center">
             <div style="width:32px;height:32px;background-image:url(${esc(lumiSheetUrl(this.lumiSp, p.id))});background-size:192px 32px;background-position:0 0;image-rendering:pixelated;transform:scale(1.25)"></div>
           </div>`;

      return `<button type="button" data-bq-pick="${esc(p.id)}"
        class="w-full text-left flex items-center gap-2.5 p-2 rounded-xl border-2 transition-all cursor-pointer ${active ? 'bg-[#fff0f6] border-[#d94a8c] shadow-[0_3px_0_#a83268]' : 'bg-[#fffaf2] border-[#d8b694] hover:border-[#d94a8c]/70'}">
        ${thumb}
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-1">
            <span class="text-sm font-bold text-[#3b2414] truncate">${esc(p.name)}</span>
            ${badge}
          </div>
          <div class="text-[11px] text-[#7a5a42] truncate mt-0.5">${esc((this.tab === 'outfit' ? BM_OUTFIT_FX[p.id]?.label : BM_LUMI_FX[p.id]?.label) ?? `${p.town} · 눌러서 입어보기`)}</div>
        </div>
      </button>`;
    }).join('');

    // 오른쪽 피팅 거울 미리보기
    let previewHtml = '';
    if (sel) {
      const owned = ownedSet.has(sel.id);
      const eq = equippedId === sel.id;
      const unlock = isBmUnlocked(sel, me);
      const canAfford = cash >= sel.priceKrw;

      const spriteBox = this.tab === 'outfit'
        ? `<div data-bq-sprite style="width:144px;height:144px;background-image:url(assets/characters/${esc(sel.id)}.png);background-size:1152px auto;background-repeat:no-repeat;image-rendering:pixelated;"></div>`
        : `<div data-bq-sprite style="width:128px;height:128px;background-image:url(${esc(lumiSheetUrl(this.lumiSp, sel.id))});background-size:768px 128px;background-repeat:no-repeat;image-rendering:pixelated;"></div>`;

      const dirBtns: { d: PreviewDir; label: string }[] = [
        { d: 'down', label: '앞 ↓' },
        { d: 'left', label: '왼 ←' },
        { d: 'right', label: '오른 →' },
        { d: 'up', label: '뒤 ↑' },
      ];

      const starterRow = this.tab === 'lumi'
        ? `<div class="flex items-center justify-center gap-1.5 mt-1">
            ${STARTER_LUMI_IDS.map((sp) => `<button type="button" data-bq-sp="${sp}" class="px-2 py-0.5 text-xs rounded-md border-2 cursor-pointer ${this.lumiSp === sp ? 'bg-[#d94a8c] text-white border-[#7a1e4a] font-bold' : 'bg-[#fff8ec] text-[#5e3620] border-[#c8a282]'}">${esc(SPECIES[sp]?.name ?? sp)}</button>`).join('')}
           </div>`
        : '';

      let actionBtns = '';
      if (eq) {
        actionBtns = `<div class="flex gap-2">
          <button type="button" disabled class="ph-btn flex-1 opacity-70 cursor-default">✓ 현재 착용 중</button>
          <button type="button" data-bq-reset class="ph-btn ghost text-xs">기본 외형</button>
        </div>`;
      } else if (owned) {
        actionBtns = `<button type="button" data-bq-equip class="ph-btn w-full">✨ 이 의상 바로 입기</button>`;
      } else if (!unlock.unlocked) {
        actionBtns = `<div class="text-xs text-[#a8324a] bg-[#ffeef2] border border-[#e8a8b8] rounded-lg px-2.5 py-2 text-center font-bold">🔒 ${esc(unlock.reason)}<br><span class="font-normal text-[#7a4a58]">(지금은 미리 입어보기만 가능해요)</span></div>`;
      } else if (canAfford) {
        actionBtns = `<button type="button" data-bq-buy class="ph-btn w-full" style="background:linear-gradient(#ec64a0,#c43676);border-color:#68143a">${this.busy ? '구매 처리 중...' : `💎 ${formatCash(sel.priceKrw)} 구매 & 입기`}</button>`;
      } else {
        actionBtns = `<div class="flex flex-col gap-1.5">
          <div class="text-[11px] text-[#a8324a] text-center">캐쉬가 부족해요 (보유 ${formatCash(cash)} / 필요 ${formatCash(sel.priceKrw)})</div>
          <button type="button" data-bq-topup class="ph-btn w-full" style="background:linear-gradient(#f0b840,#c87d1c);border-color:#5e3610">💎 캐쉬 충전하러 가기</button>
        </div>`;
      }

      const coordMeta = this.tab === 'lumi' ? LUMI_COORDS[sel.id] : null;
      const fxMeta = this.tab === 'outfit' ? BM_OUTFIT_FX[sel.id] : BM_LUMI_FX[sel.id];
      const fxRing = fxMeta
        ? `<div class="absolute inset-4 rounded-full pointer-events-none animate-pulse" style="background:radial-gradient(circle, ${esc(fxMeta.cssGlow)} 0%, transparent 70%);"></div>
           <div class="absolute top-3 left-5 text-lg pointer-events-none animate-bounce" style="color:${esc(fxMeta.cssColor)};text-shadow:0 0 8px ${esc(fxMeta.cssGlow)}">✦</div>
           <div class="absolute top-7 right-5 text-sm pointer-events-none animate-pulse" style="color:${esc(fxMeta.cssColor)};text-shadow:0 0 8px ${esc(fxMeta.cssGlow)}">✧</div>
           <div class="absolute bottom-7 left-7 text-sm pointer-events-none animate-pulse" style="color:${esc(fxMeta.cssColor)};text-shadow:0 0 8px ${esc(fxMeta.cssGlow)}">✦</div>
           <div class="absolute bottom-6 right-6 text-base pointer-events-none animate-bounce" style="color:${esc(fxMeta.cssColor)};text-shadow:0 0 8px ${esc(fxMeta.cssGlow)}">✨</div>`
        : '';
      const fxBadge = fxMeta
        ? `<div class="w-full text-[11px] font-bold text-center rounded-lg px-2 py-1 border" style="background:linear-gradient(90deg, ${esc(fxMeta.cssGlow)}, rgba(255,255,255,0.85), ${esc(fxMeta.cssGlow)});border-color:${esc(fxMeta.cssColor)};color:#3b2414;">${esc(fxMeta.label)} <span class="font-normal opacity-80">(걷기·달리기·대기 발동)</span></div>`
        : '';
      previewHtml = `
        <div class="flex flex-col items-center justify-between h-full gap-2">
          <div class="text-center">
            <div class="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold text-white mb-1" style="background:${esc(sel.previewColor)}">👗 시착 미리보기 · ${esc(sel.town)}</div>
            <div class="text-lg font-bold text-[#3b2414]">${esc(sel.name)}</div>
          </div>
          <div class="relative w-full max-w-[240px] aspect-square rounded-2xl border-4 border-[#c89a4a] flex flex-col items-center justify-center overflow-hidden shadow-inner"
            style="background:radial-gradient(circle at 50% 38%, #ffffff 0%, #fff0f6 52%, #ead4e0 100%);">
            ${fxRing}
            <div class="absolute bottom-5 w-28 h-5 rounded-full bg-[#3b2414]/15"></div>
            <div class="relative z-10">${spriteBox}</div>
          </div>
          ${fxBadge}
          <div class="flex items-center justify-center gap-1 flex-wrap">
            ${dirBtns.map((b) => `<button type="button" data-bq-dir="${b.d}" class="px-2 py-1 text-xs rounded-md border-2 cursor-pointer ${this.dir === b.d ? 'bg-[#3b2414] text-[#ffe58a] border-[#1e1008] font-bold' : 'bg-[#fff8ec] text-[#5e3620] border-[#c8a282]'}">${b.label}</button>`).join('')}
          </div>
          ${starterRow}
          <div class="w-full text-xs text-[#6a4830] bg-[#fff8ec] border border-[#d8b694] rounded-lg px-2.5 py-2 leading-relaxed">
            ${esc(sel.desc)}${coordMeta ? '' : ''}
          </div>
          <div class="w-full mt-auto pt-1">${actionBtns}</div>
        </div>`;
    }

    this.node.innerHTML = `
      <div class="px-panel w-[min(820px,96cqw)] max-h-[92cqh] flex flex-col overflow-hidden" style="background:#fdf3e7">
        <div class="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#d8b694] shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-2xl">👗</span>
            <div>
              <div class="text-xl font-bold text-[#7a1e4a] leading-tight">별빛 옷가게 · 피팅룸</div>
              <div class="text-[11px] text-[#8a5a42]">왼쪽에서 의상을 눌러 오른쪽 거울에서 바로 입어보세요!</div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-1 rounded-lg bg-[#fff4d8] border-2 border-[#d49a3a] text-xs font-bold text-[#7a4a12]">💎 ${formatCash(cash)}</span>
            <button type="button" data-bq-close class="px-btn text-sm !py-1 !px-3">닫기</button>
          </div>
        </div>

        <div class="flex gap-2 mt-2 shrink-0">
          <button type="button" data-bq-tab="outfit" class="flex-1 py-1.5 rounded-lg border-2 text-sm font-bold cursor-pointer ${this.tab === 'outfit' ? 'bg-[#d94a8c] text-white border-[#7a1e4a]' : 'bg-[#fff8ec] text-[#6e4024] border-[#c8a282]'}">👤 캐릭터 의상 (${BM_PRODUCTS.filter((p) => p.category === 'outfit').length})</button>
          <button type="button" data-bq-tab="lumi" class="flex-1 py-1.5 rounded-lg border-2 text-sm font-bold cursor-pointer ${this.tab === 'lumi' ? 'bg-[#d94a8c] text-white border-[#7a1e4a]' : 'bg-[#fff8ec] text-[#6e4024] border-[#c8a282]'}">🐾 루미 의상 (${BM_PRODUCTS.filter((p) => p.category === 'lumi').length})</button>
        </div>

        <div class="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[1.15fr_1fr] gap-3 mt-2.5 overflow-hidden">
          <div class="min-h-0 overflow-y-auto pr-1 flex flex-col gap-1.5 overscroll-contain" style="-webkit-overflow-scrolling:touch">
            ${itemCards}
          </div>
          <div class="min-h-0 overflow-y-auto bg-[#fffaf5] border-2 border-[#d8b694] rounded-xl p-3 overscroll-contain" style="-webkit-overflow-scrolling:touch">
            ${previewHtml}
          </div>
        </div>
      </div>`;

    this.updatePreviewFrame();

    this.node.querySelector<HTMLButtonElement>('[data-bq-close]')!.onclick = () => this.close();
    this.node.querySelectorAll<HTMLButtonElement>('[data-bq-tab]').forEach((b) => {
      b.onclick = () => {
        const next = b.dataset.bqTab as BoutiqueTab;
        if (next === this.tab) return;
        sfx.play('blip');
        this.tab = next;
        this.dir = 'down';
        this.pickDefaultSelection();
        this.render();
      };
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-bq-pick]').forEach((b) => {
      b.onclick = () => {
        sfx.play('tap');
        this.selectedId = b.dataset.bqPick!;
        this.render();
      };
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-bq-dir]').forEach((b) => {
      b.onclick = () => {
        sfx.play('tap');
        this.dir = b.dataset.bqDir as PreviewDir;
        this.render();
      };
    });
    this.node.querySelectorAll<HTMLButtonElement>('[data-bq-sp]').forEach((b) => {
      b.onclick = () => {
        sfx.play('tap');
        this.lumiSp = b.dataset.bqSp!;
        this.render();
      };
    });
    this.node.querySelector<HTMLButtonElement>('[data-bq-equip]')?.addEventListener('click', () => {
      if (!sel) return;
      sfx.play('confirm');
      this.ctx!.equipBm(this.tab, sel.id);
      this.render();
    });
    this.node.querySelector<HTMLButtonElement>('[data-bq-reset]')?.addEventListener('click', () => {
      sfx.play('tap');
      this.ctx!.equipBm(this.tab, this.tab === 'outfit' ? 'm1' : '');
      this.render();
    });
    this.node.querySelector<HTMLButtonElement>('[data-bq-buy]')?.addEventListener('click', async () => {
      if (!sel || this.busy) return;
      this.busy = true;
      this.render();
      try {
        const ok = await this.ctx!.buyBm(sel);
        if (ok) {
          sfx.play('levelup');
          this.ctx!.equipBm(this.tab, sel.id);
        }
      } finally {
        this.busy = false;
        this.render();
      }
    });
    this.node.querySelector<HTMLButtonElement>('[data-bq-topup]')?.addEventListener('click', () => {
      sfx.play('blip');
      const openShop = this.ctx!.openCashShop;
      this.close(false);
      openShop();
    });
  },
};
