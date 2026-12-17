// 멀티플레이어 전용 오버레이: 아이템 교환창 · 실시간 골드 베팅 PvP 배틀창 · 베팅 금액 입력창 · 루미 양도 선택창
import { ITEMS, SPECIES, TYPE_COLORS } from '@shared/data';
import type { PvpSessionView, TradeSessionView } from '@shared/protocol';
import type { CreatureInst, PlayerState } from '@shared/types';
import { iconStyle } from './UI';
import { sfx } from '../audio/Sfx';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

let styleInjected = false;
function ensureStyle() {
  if (styleInjected) return;
  styleInjected = true;
  const st = document.createElement('style');
  st.textContent = `
    .mo-backdrop { position: fixed; inset: 0; z-index: 8600; background: rgba(10, 12, 22, 0.72); display: flex; align-items: center; justify-content: center; padding: 14px; pointer-events: auto; font-family: inherit; }
    .mo-card { width: min(860px, 96vw); max-height: 90vh; display: flex; flex-direction: column; background: #1e1e2c; color: #f1f5f9; border: 2px solid #6d59a8; border-radius: 14px; box-shadow: 0 20px 55px rgba(0,0,0,0.65); overflow: hidden; }
    .mo-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; background: #27253a; border-bottom: 1px solid #3f3b5c; }
    .mo-head h2 { margin: 0; font-size: 16px; font-weight: 800; }
    .mo-body { padding: 14px 16px; overflow-y: auto; flex: 1; }
    .mo-btn { border: 1px solid #524d74; background: #33304d; color: #f8fafc; border-radius: 8px; padding: 7px 14px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .mo-btn:hover { background: #433f66; }
    .mo-btn.ok { background: #257a4a; border-color: #36b36c; }
    .mo-btn.ok:hover { background: #2d945a; }
    .mo-btn.ok.on { background: #15803d; box-shadow: 0 0 0 2px #86efac; }
    .mo-btn.danger { background: #7f1d1d; border-color: #dc2626; }
    .mo-btn.danger:hover { background: #991b1b; }
    .mo-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .mo-trade-grid { display: grid; grid-template-columns: 1.05fr 1.35fr; gap: 12px; }
    @media (max-width: 720px) { .mo-trade-grid { grid-template-columns: 1fr; } }
    .mo-pane { background: #151520; border: 1px solid #34324c; border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .mo-pane-title { font-size: 12px; font-weight: 800; color: #c4b5fd; display: flex; justify-content: space-between; align-items: center; }
    .mo-bag-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 6px; max-height: 320px; overflow-y: auto; padding-right: 2px; }
    .mo-item { display: flex; align-items: center; gap: 6px; background: #232236; border: 1px solid #3d3a5c; border-radius: 8px; padding: 6px 8px; color: #f8fafc; cursor: pointer; text-align: left; font-size: 12px; }
    .mo-item:hover { border-color: #8b74d8; background: #2d2b46; }
    .mo-item.offer { background: #24304a; border-color: #5b84d4; }
    .mo-item.partner { background: #2e2442; border-color: #8a64c8; cursor: default; }
    .mo-item b { font-size: 11.5px; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mo-item small { font-size: 10.5px; color: #a5b4fc; }
    .mo-offer-box { min-height: 112px; display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 6px; align-content: start; padding: 8px; background: #101018; border-radius: 8px; border: 1px dashed #3f3d5e; }
    .mo-badge { font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: 999px; }
    .mo-badge.yes { background: #14532d; color: #86efac; border: 1px solid #22c55e; }
    .mo-badge.no { background: #37304a; color: #cbd5e1; border: 1px solid #524b6e; }
    .mo-warn { font-size: 11.5px; color: #fde68a; background: rgba(234,179,8,0.12); border: 1px solid rgba(234,179,8,0.35); border-radius: 8px; padding: 7px 10px; }
    .mo-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; background: #252336; border-top: 1px solid #3f3b5c; }
    .mo-pvp-stage { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: linear-gradient(180deg, #1b2844, #171a2d); border: 1px solid #3c4d7a; border-radius: 12px; padding: 14px; }
    @media (max-width: 640px) { .mo-pvp-stage { grid-template-columns: 1fr; } }
    .mo-pvp-unit { background: rgba(12, 16, 30, 0.72); border: 1px solid #3d4b73; border-radius: 10px; padding: 10px 12px; display: flex; gap: 10px; align-items: center; }
    .mo-lumi-ico { width: 64px; height: 64px; image-rendering: pixelated; background-repeat: no-repeat; background-size: 384px 64px; flex-shrink: 0; }
    .mo-hp-bar { width: 100%; height: 9px; background: #1e293b; border-radius: 999px; overflow: hidden; margin: 4px 0; }
    .mo-hp-bar > i { display: block; height: 100%; transition: width .25s ease; }
    .mo-log { background: #0e111d; border: 1px solid #303752; border-radius: 10px; padding: 10px 12px; height: 118px; overflow-y: auto; font-size: 12.5px; line-height: 1.55; margin: 10px 0; }
    .mo-moves { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .mo-move-btn { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 9px 12px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.2); color: #fff; font-weight: 800; font-size: 13px; cursor: pointer; text-shadow: 0 1px 2px rgba(0,0,0,0.45); }
    .mo-move-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .mo-switch-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .mo-wager-card { width: min(390px, 94vw); background: #1e1e2c; color: #f8fafc; border: 2px solid #8b68d8; border-radius: 14px; padding: 16px 18px; box-shadow: 0 18px 48px rgba(0,0,0,0.65); }
    .mo-wager-card input { width: 100%; background: #11111a; color: #fde047; border: 1px solid #524d74; border-radius: 8px; padding: 8px 10px; font-size: 16px; font-weight: 800; box-sizing: border-box; }
  `;
  document.head.appendChild(st);
}

let tradeRoot: HTMLElement | null = null;
let pvpRoot: HTMLElement | null = null;
let wagerRoot: HTMLElement | null = null;
let giftRoot: HTMLElement | null = null;

export const multiOverlay = {
  isOpen() {
    return !!(tradeRoot || pvpRoot || wagerRoot || giftRoot);
  },

  /** 루미 양도(선물) 선택 모달 (파티 · PC 보관함) */
  openLumiGiftPicker(
    targetName: string,
    me: PlayerState,
    onPick: (where: 'party' | 'box', index: number) => void,
    onCancel: () => void,
  ) {
    ensureStyle();
    giftRoot?.remove();
    const wrap = document.createElement('div');
    wrap.className = 'mo-backdrop';

    const cardFor = (c: CreatureInst, where: 'party' | 'box', idx: number) => {
      const sp = SPECIES[c.species];
      const name = sp?.name ?? c.species;
      const ivs = c.ivs;
      const vCnt = ivs ? [ivs.hp, ivs.atk, ivs.def, ivs.spa, ivs.spd, ivs.spe].filter((v) => v >= 31).length : 0;
      const blockedLast = where === 'party' && me.party.length <= 1;
      const shinyCss = c.shiny ? 'filter:hue-rotate(38deg) saturate(1.3);' : '';
      return `<button type="button" class="mo-item" data-gpick="${where}:${idx}" ${blockedLast ? 'disabled title="파티의 마지막 1마리는 양도할 수 없어요"' : ''} style="padding:8px 10px;gap:8px;${blockedLast ? 'opacity:.45;cursor:not-allowed' : ''}">
        <span style="width:40px;height:40px;background-image:url(assets/lumi/${esc(c.species)}.png);background-size:240px 40px;background-repeat:no-repeat;image-rendering:pixelated;flex-shrink:0;${shinyCss}"></span>
        <div style="min-width:0;flex:1">
          <b>${c.shiny ? '✨ ' : ''}${esc(name)} <span style="color:#93c5fd;font-weight:700">Lv.${c.level}</span></b>
          <small>${esc(sp?.type ?? '')}${vCnt > 0 ? ` · ${vCnt}V` : ''}${c.teraType ? ` · 💎${esc(c.teraType)}` : ''}${blockedLast ? ' (마지막 1마리 불가)' : ''}</small>
        </div>
      </button>`;
    };

    const partyHtml = me.party.length
      ? me.party.map((c, i) => cardFor(c, 'party', i)).join('')
      : '<div style="font-size:12px;color:#94a3b8;padding:6px">파티에 루미가 없어요.</div>';
    const boxHtml = me.box.length
      ? me.box.map((c, i) => cardFor(c, 'box', i)).join('')
      : '<div style="font-size:12px;color:#94a3b8;padding:6px">PC 보관함에 루미가 없어요.</div>';

    wrap.innerHTML = `<div class="mo-card" style="width:min(680px,95vw)">
      <div class="mo-head">
        <h2>🎁 ${esc(targetName)}님에게 루미 양도하기</h2>
        <button type="button" class="mo-btn" data-gclose>닫기</button>
      </div>
      <div class="mo-body" style="display:flex;flex-direction:column;gap:12px">
        <div class="mo-warn">🎁 선택한 루미를 <b>${esc(targetName)}</b>님에게 영구 양도(선물)합니다. 상대방이 수락하면 즉시 이동하며, 파티의 마지막 1마리는 양도할 수 없어요!</div>
        <div class="mo-pane">
          <div class="mo-pane-title"><span>⭐ 내 파티 (${me.party.length}/6)</span><span style="font-weight:400;color:#94a3b8">클릭해서 양도 제안</span></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px">${partyHtml}</div>
        </div>
        <div class="mo-pane">
          <div class="mo-pane-title"><span>💻 PC 보관함 (${me.box.length}마리)</span><span style="font-weight:400;color:#94a3b8">보관함 루미도 바로 양도 가능</span></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;max-height:220px;overflow-y:auto">${boxHtml}</div>
        </div>
      </div>
      <div class="mo-foot">
        <button type="button" class="mo-btn" data-gclose>취소</button>
      </div>
    </div>`;
    document.body.appendChild(wrap);
    giftRoot = wrap;

    const close = (notifyCancel: boolean) => {
      wrap.remove();
      giftRoot = null;
      if (notifyCancel) onCancel();
    };
    wrap.querySelectorAll<HTMLButtonElement>('[data-gclose]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); close(true); };
    });
    wrap.querySelectorAll<HTMLButtonElement>('[data-gpick]').forEach((b) => {
      b.onclick = () => {
        const [w, idxStr] = (b.dataset.gpick ?? '').split(':');
        sfx.play('confirm');
        close(false);
        onPick(w === 'box' ? 'box' : 'party', Number(idxStr));
      };
    });
  },

  /** 골드 베팅 금액 선택 팝업 */
  openWagerPrompt(targetName: string, myGold: number, onConfirm: (wager: number) => void, onCancel: () => void) {
    ensureStyle();
    wagerRoot?.remove();
    const wrap = document.createElement('div');
    wrap.className = 'mo-backdrop';
    wrap.innerHTML = `<div class="mo-wager-card">
      <h2 style="margin:0 0 6px;font-size:16px">⚔️ ${esc(targetName)}님에게 배틀 신청</h2>
      <p style="margin:0 0 10px;font-size:12.5px;color:#cbd5e1;line-height:1.45">원한다면 골드를 걸고 승부할 수 있어요! (0G = 친선전 · 보유 ${myGold.toLocaleString()}G)</p>
      <label style="font-size:12px;color:#a5b4fc;font-weight:700;display:block;margin-bottom:4px">베팅 골드 (G)</label>
      <input type="number" min="0" max="${Math.max(0, Math.floor(myGold))}" step="100" value="0" data-wager-inp />
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 14px">
        ${[0, 500, 1000, 5000, 10000].map((v) => `<button type="button" class="mo-btn" style="padding:4px 9px;font-size:11.5px" data-q="${v}">${v === 0 ? '친선(0G)' : `${v.toLocaleString()}G`}</button>`).join('')}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" class="mo-btn" data-cancel>취소</button>
        <button type="button" class="mo-btn ok" data-go>⚔️ 배틀 신청</button>
      </div>
    </div>`;
    document.body.appendChild(wrap);
    wagerRoot = wrap;
    const inp = wrap.querySelector<HTMLInputElement>('[data-wager-inp]')!;
    wrap.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); inp.value = String(Math.min(myGold, Number(b.dataset.q) || 0)); };
    });
    const finish = (ok: boolean) => {
      const val = Math.max(0, Math.min(Math.floor(myGold), Math.floor(Number(inp.value) || 0)));
      wrap.remove();
      wagerRoot = null;
      if (ok) onConfirm(val); else onCancel();
    };
    wrap.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick = () => { sfx.play('tap'); finish(false); };
    wrap.querySelector<HTMLButtonElement>('[data-go]')!.onclick = () => { sfx.play('tap'); finish(true); };
    inp.focus();
  },

  /** 실시간 아이템 교환창 렌더/갱신 */
  renderTrade(
    state: TradeSessionView,
    me: PlayerState,
    handlers: {
      onAdd: (itemId: string, qty: number) => void;
      onRemove: (itemId: string, qty: number) => void;
      onApprove: (approved: boolean) => void;
      onCancel: () => void;
    },
  ) {
    ensureStyle();
    const prevScroll = tradeRoot?.querySelector<HTMLElement>('.mo-bag-grid')?.scrollTop ?? 0;
    if (!tradeRoot) {
      tradeRoot = document.createElement('div');
      tradeRoot.className = 'mo-backdrop';
      document.body.appendChild(tradeRoot);
    }
    // 거래 가능 아이템 집계 (가방 + 모험 가방, 도구/키/비전머신 제외)
    const ownedMap = new Map<string, number>();
    for (const s of me.inventory) {
      if (!s.itemId || s.quantity <= 0) continue;
      const def = ITEMS[s.itemId];
      if (!def || def.type === 'key' || def.hm || def.tool) continue;
      ownedMap.set(s.itemId, (ownedMap.get(s.itemId) ?? 0) + s.quantity);
    }
    for (const [id, q] of Object.entries(me.bag ?? {})) {
      if (q <= 0) continue;
      const def = ITEMS[id];
      if (!def || def.type === 'key' || def.hm || def.tool) continue;
      ownedMap.set(id, (ownedMap.get(id) ?? 0) + q);
    }
    const offeredMap = new Map(state.me.items.map((x) => [x.itemId, x.qty]));
    const bagItems = [...ownedMap.entries()]
      .map(([itemId, total]) => ({ itemId, remain: total - (offeredMap.get(itemId) ?? 0) }))
      .filter((x) => x.remain > 0);

    const bagHtml = bagItems.length
      ? bagItems.map(({ itemId, remain }) => {
        const def = ITEMS[itemId];
        return `<button type="button" class="mo-item" data-tadd="${esc(itemId)}" title="클릭: 1개 올리기 · Shift+클릭: 5개 올리기">
          <span class="px-icon" style="${iconStyle(def?.icon ?? 'gold', 24)}"></span>
          <div style="min-width:0;flex:1"><b>${esc(def?.name ?? itemId)}</b><small>보유 ${remain}개</small></div>
        </button>`;
      }).join('')
      : `<div style="color:#94a3b8;font-size:12px;padding:10px">올릴 수 있는 아이템이 없어요.</div>`;

    const myOfferHtml = state.me.items.length
      ? state.me.items.map(({ itemId, qty }) => {
        const def = ITEMS[itemId];
        return `<button type="button" class="mo-item offer" data-trem="${esc(itemId)}" title="클릭: 1개 빼기 · Shift+클릭: 5개 빼기">
          <span class="px-icon" style="${iconStyle(def?.icon ?? 'gold', 24)}"></span>
          <div style="min-width:0;flex:1"><b>${esc(def?.name ?? itemId)}</b><small>×${qty} (클릭해 빼기)</small></div>
        </button>`;
      }).join('')
      : `<div style="color:#64748b;font-size:12px;padding:12px;grid-column:1/-1;text-align:center">왼쪽 내 가방에서 아이템을 클릭해 올려 주세요</div>`;

    const otherOfferHtml = state.other.items.length
      ? state.other.items.map(({ itemId, qty }) => {
        const def = ITEMS[itemId];
        return `<div class="mo-item partner">
          <span class="px-icon" style="${iconStyle(def?.icon ?? 'gold', 24)}"></span>
          <div style="min-width:0;flex:1"><b>${esc(def?.name ?? itemId)}</b><small>×${qty}</small></div>
        </div>`;
      }).join('')
      : `<div style="color:#64748b;font-size:12px;padding:12px;grid-column:1/-1;text-align:center">상대방이 올린 아이템이 아직 없어요</div>`;

    tradeRoot.innerHTML = `<div class="mo-card">
      <div class="mo-head">
        <h2>🤝 아이템 교환 — ${esc(state.me.name)} ⇄ ${esc(state.other.name)}</h2>
        <button type="button" class="mo-btn danger" data-tcancel>✕ 거래 취소</button>
      </div>
      <div class="mo-body">
        <div class="mo-warn" style="margin-bottom:10px">⚠️ 양쪽 모두 <b>승인</b>을 눌러야 교환이 체결됩니다. 아이템을 넣거나 빼면 <b>양쪽 승인이 모두 해제</b>됩니다. (Shift+클릭 시 5개씩)</div>
        <div class="mo-trade-grid">
          <div class="mo-pane">
            <div class="mo-pane-title"><span>🎒 내 가방 (클릭해서 가운데 교환창에 넣기)</span><span>${bagItems.length}종</span></div>
            <div class="mo-bag-grid">${bagHtml}</div>
          </div>
          <div class="mo-pane">
            <div class="mo-pane-title">
              <span>📦 내가 올린 아이템 (${esc(state.me.name)})</span>
              <span class="mo-badge ${state.me.approved ? 'yes' : 'no'}">${state.me.approved ? '✅ 승인 완료' : '대기 중'}</span>
            </div>
            <div class="mo-offer-box">${myOfferHtml}</div>
            <div class="mo-pane-title" style="margin-top:6px">
              <span>🎁 상대가 올린 아이템 (${esc(state.other.name)})</span>
              <span class="mo-badge ${state.other.approved ? 'yes' : 'no'}">${state.other.approved ? '✅ 승인 완료' : '대기 중'}</span>
            </div>
            <div class="mo-offer-box">${otherOfferHtml}</div>
          </div>
        </div>
      </div>
      <div class="mo-foot">
        <button type="button" class="mo-btn" data-tcancel>거래 취소</button>
        <button type="button" class="mo-btn ok ${state.me.approved ? 'on' : ''}" data-tapprove>
          ${state.me.approved ? '↩️ 승인 취소' : '✅ 교환 승인'}
        </button>
      </div>
    </div>`;

    const bagEl = tradeRoot.querySelector<HTMLElement>('.mo-bag-grid');
    if (bagEl && prevScroll) bagEl.scrollTop = prevScroll;

    tradeRoot.querySelectorAll<HTMLButtonElement>('[data-tadd]').forEach((b) => {
      b.onclick = (e) => { sfx.play('tap'); handlers.onAdd(b.dataset.tadd!, e.shiftKey ? 5 : 1); };
    });
    tradeRoot.querySelectorAll<HTMLButtonElement>('[data-trem]').forEach((b) => {
      b.onclick = (e) => { sfx.play('tap'); handlers.onRemove(b.dataset.trem!, e.shiftKey ? 5 : 1); };
    });
    tradeRoot.querySelectorAll<HTMLButtonElement>('[data-tcancel]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); handlers.onCancel(); };
    });
    tradeRoot.querySelector<HTMLButtonElement>('[data-tapprove]')!.onclick = () => {
      sfx.play('tap');
      handlers.onApprove(!state.me.approved);
    };
  },

  closeTrade() {
    tradeRoot?.remove();
    tradeRoot = null;
  },

  /** 실시간 PvP 배틀 오버레이 렌더/갱신 */
  renderPvp(
    state: PvpSessionView,
    myUid: string,
    handlers: {
      onMove: (idx: number) => void;
      onSwitch: (idx: number) => void;
      onForfeit: () => void;
      onCloseFinished: () => void;
    },
  ) {
    ensureStyle();
    if (!pvpRoot) {
      pvpRoot = document.createElement('div');
      pvpRoot.className = 'mo-backdrop';
      document.body.appendChild(pvpRoot);
    }
    const meU = state.myTeam[state.myIdx];
    const oppU = state.otherActive;
    const hpColor = (hp: number, max: number) => {
      const r = max > 0 ? hp / max : 0;
      return r > 0.5 ? '#22c55e' : r > 0.2 ? '#facc15' : '#ef4444';
    };
    const hpPct = (hp: number, max: number) => Math.max(0, Math.min(100, Math.round((hp / Math.max(1, max)) * 100)));
    const dots = (alive: number, total: number) => Array.from({ length: total }, (_, i) => `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${i < alive ? '#4ade80' : '#475569'};margin-right:3px"></span>`).join('');
    const myAlive = state.myTeam.filter((u) => u.hp > 0).length;

    const movesHtml = meU.moves.map((mv, i) => {
      const col = (TYPE_COLORS as Record<string, string>)[mv.type] ?? '#64748b';
      const disabled = !!state.over || state.waiting || state.mustSwitch;
      return `<button type="button" class="mo-move-btn" style="background:${col}" data-pmove="${i}" ${disabled ? 'disabled' : ''}>
        <span>${esc(mv.name)}</span>
        <small style="opacity:.9">${esc(mv.type)} · ${mv.power > 0 ? mv.power : '변화(선공)'}</small>
      </button>`;
    }).join('');

    const switchHtml = state.myTeam.map((u, i) => {
      const can = !state.over && !state.waiting && i !== state.myIdx && u.hp > 0;
      return `<button type="button" class="mo-btn" style="padding:5px 10px;font-size:12px;${i === state.myIdx ? 'border-color:#facc15' : ''}" data-pswitch="${i}" ${can ? '' : 'disabled'}>
        ${esc(u.name)} Lv.${u.level} (${u.hp}/${u.maxHp})
      </button>`;
    }).join('');

    const resultHtml = state.over
      ? `<div style="text-align:center;padding:12px;background:#162038;border:1px solid #4f70c8;border-radius:10px;margin-top:8px">
          <div style="font-size:18px;font-weight:800;margin-bottom:4px">${state.winnerUid === myUid ? '🏆 승리했습니다!' : state.winnerUid ? '💫 패배했습니다…' : '🤝 무승부!'}</div>
          ${state.wager > 0 && state.winnerUid ? `<div style="font-size:13px;color:#fde047;margin-bottom:8px">${state.winnerUid === myUid ? `+${state.wager.toLocaleString()}G 획득!` : `-${state.wager.toLocaleString()}G 차감`}</div>` : ''}
          <button type="button" class="mo-btn ok" data-pclose>배틀 종료하고 돌아가기</button>
        </div>`
      : '';

    pvpRoot.innerHTML = `<div class="mo-card">
      <div class="mo-head">
        <h2>⚔️ 실시간 배틀 (${state.turn}턴) — ${esc(state.myName)} vs ${esc(state.otherName)}${state.wager > 0 ? ` <span style="color:#fde047">· 💰 판돈 ${state.wager.toLocaleString()}G</span>` : ''}</h2>
        ${!state.over ? `<button type="button" class="mo-btn danger" data-pforfeit>🏳️ 기권</button>` : ''}
      </div>
      <div class="mo-body">
        <div class="mo-pvp-stage">
          <div class="mo-pvp-unit">
            <span class="mo-lumi-ico" style="background-image:url(assets/lumi/${esc(meU.species)}.png)"></span>
            <div style="flex:1;min-width:0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b>${esc(meU.name)}${meU.shiny ? ' ✨' : ''} <small style="color:#93c5fd">Lv.${meU.level}</small></b>
                <span>${dots(myAlive, state.myTeam.length)}</span>
              </div>
              <div class="mo-hp-bar"><i style="width:${hpPct(meU.hp, meU.maxHp)}%;background:${hpColor(meU.hp, meU.maxHp)}"></i></div>
              <div style="font-size:11.5px;color:#cbd5e1">HP ${meU.hp} / ${meU.maxHp} · ${esc(state.myName)}</div>
            </div>
          </div>
          <div class="mo-pvp-unit">
            <span class="mo-lumi-ico" style="background-image:url(assets/lumi/${esc(oppU.species)}.png)"></span>
            <div style="flex:1;min-width:0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <b>${esc(oppU.name)}${oppU.shiny ? ' ✨' : ''} <small style="color:#fda4af">Lv.${oppU.level}</small></b>
                <span>${dots(state.otherAlive, state.otherTotal)}</span>
              </div>
              <div class="mo-hp-bar"><i style="width:${hpPct(oppU.hp, oppU.maxHp)}%;background:${hpColor(oppU.hp, oppU.maxHp)}"></i></div>
              <div style="font-size:11.5px;color:#cbd5e1">HP ${oppU.hp} / ${oppU.maxHp} · ${esc(state.otherName)}</div>
            </div>
          </div>
        </div>
        <div class="mo-log" data-plog>${state.logs.map((l) => `<div>${esc(l)}</div>`).join('')}</div>
        ${state.over ? resultHtml : state.mustSwitch
          ? `<div class="mo-warn">💫 내 루미가 쓰러졌습니다! 아래에서 다음 루미를 선택해 주세요.</div><div class="mo-switch-row">${switchHtml}</div>`
          : state.waiting
            ? `<div class="mo-warn">⏳ 상대방의 행동을 기다리고 있어요…</div>`
            : `<div class="mo-moves">${movesHtml}</div><div class="mo-switch-row">${switchHtml}</div>`}
      </div>
    </div>`;

    const logEl = pvpRoot.querySelector<HTMLElement>('[data-plog]');
    if (logEl) logEl.scrollTop = logEl.scrollHeight;

    pvpRoot.querySelectorAll<HTMLButtonElement>('[data-pmove]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); handlers.onMove(Number(b.dataset.pmove)); };
    });
    pvpRoot.querySelectorAll<HTMLButtonElement>('[data-pswitch]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); handlers.onSwitch(Number(b.dataset.pswitch)); };
    });
    pvpRoot.querySelector<HTMLButtonElement>('[data-pforfeit]')?.addEventListener('click', () => {
      sfx.play('tap');
      handlers.onForfeit();
    });
    pvpRoot.querySelector<HTMLButtonElement>('[data-pclose]')?.addEventListener('click', () => {
      sfx.play('tap');
      this.closePvp();
      handlers.onCloseFinished();
    });
  },

  closePvp() {
    pvpRoot?.remove();
    pvpRoot = null;
  },
};
