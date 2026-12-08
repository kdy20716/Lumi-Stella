import { formatCash, formatUsd, type BmCashPack } from '@shared/bmShop';
import { createCashTopupOrder, fetchCashOrderStatus } from '../net/bmApi';
import type { Authority } from '../net/Authority';
import { sfx } from '../audio/Sfx';

const root = () => document.getElementById('ui')!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * 실제 PayPal 결제 링크(checkoutnow / PayPal Payment Link) 연결 및 승인 대기 모달.
 * 자체 가짜 결제창을 띄우지 않고 실제 PayPal URL로 바로 연결합니다.
 */
export const pgCheckoutModal = {
  node: null as HTMLDivElement | null,
  timer: 0 as number,
  onMsg: null as ((ev: MessageEvent) => void) | null,
  openSeq: 0,
  get open() { return !!this.node || !!document.querySelector('[data-pg-modal]'); },

  async openCashPack(auth: Authority, pack: BmCashPack, onComplete: () => void) {
    // 먼저 이전 창을 닫고(close 가 openSeq 를 올림) 그다음 이번 요청 번호를 받아야
    // 응답이 왔을 때 '이미 취소된 요청'으로 버려지지 않음
    this.close();
    const seq = ++this.openSeq;

    // 클릭 직후(아직 await 전)에 빈 창을 먼저 열어 둬야 브라우저가 팝업으로 막지 않음.
    // 주문이 만들어지면 이 창을 PayPal 결제 페이지로 보냄
    let popup: Window | null = null;
    try {
      popup = window.open('', 'lumi_paypal_checkout', 'width=520,height=760');
      popup?.document.write('<!doctype html><meta charset="utf-8"><title>PayPal 결제 준비 중</title><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;background:#f2f4f6;color:#4e5968">PayPal 결제 페이지를 여는 중이에요…</body>');
    } catch { popup = null; }

    // 비동기 주문 생성 중에도 즉시 모달을 띄워 중복 클릭을 막고 닫기 동작을 보장
    const n = document.createElement('div');
    n.dataset.pgModal = '1';
    n.className = 'fixed inset-0 flex items-center justify-center bg-[#0b0d18]/75 pointer-events-auto';
    n.style.zIndex = '999';
    n.innerHTML = `<div class="px-panel bm-pay-box w-[min(450px,95cqw)] text-center">
      <div class="text-xl text-[#8a5a32] font-bold">🅿️ PayPal 결제</div>
      <div class="text-sm mt-3">PayPal 결제 링크를 준비하고 있어요…</div>
      <div class="flex justify-end mt-4">
        <button data-pg="close" type="button" class="ph-btn ghost">창 닫기</button>
      </div>
    </div>`;

    const bindClose = () => {
      n.querySelectorAll<HTMLElement>('[data-pg="close"], [data-pg="done"]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const shouldComplete = btn.dataset.pg === 'done' && btn.dataset.pgSuccess === '1';
          this.close();
          try { sfx.play('tap'); } catch { /* 무시 */ }
          if (shouldComplete) onComplete();
        });
      });
    };

    // 백드롭 클릭이나 모달 내부 이벤트가 뒤쪽 캔버스/휴대폰으로 새지 않도록 차단
    n.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    n.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.target === n) {
        sfx.play('tap');
        this.close();
      }
    });
    bindClose();
    root().style.zIndex = '60';
    root().appendChild(n);
    this.node = n;

    const res = await createCashTopupOrder(auth, pack);
    if (seq !== this.openSeq || !this.node || this.node !== n) { try { popup?.close(); } catch { /* 무시 */ } return; }

    if (!res.ok || !res.checkoutUrl) {
      try { popup?.close(); } catch { /* 무시 */ }
      sfx.play('error');
      const setupHint = res.code === 'PAYPAL_NOT_CONFIGURED'
        ? `<div class="mt-3 p-2.5 rounded-lg bg-[#fff8ec] border-2 border-[#d8b67c] text-left text-xs leading-relaxed">
            <b>📌 PayPal 실결제 링크 연결 방법 (.env)</b><br>
            1) <b>자동 승인·즉시 지급</b>: PayPal Developer Dashboard에서 발급받은 <code>PAYPAL_CLIENT_ID</code>, <code>PAYPAL_CLIENT_SECRET</code> 입력<br>
            2) <b>직접 결제 링크</b>: <code>PAYPAL_ME_URL</code> 또는 <code>PAYPAL_LINK_${esc(pack.id.toUpperCase())}</code> 입력 후 서버 재시작
          </div>`
        : '';
      n.innerHTML = `<div class="px-panel bm-pay-box w-[min(450px,94cqw)] text-center">
        <div class="text-xl text-[#8a5a32] font-bold">🅿️ PayPal 결제 연결 안내</div>
        <div class="text-sm mt-2 leading-relaxed">${esc(res.error ?? 'PayPal 결제 링크를 열 수 없어요.')}</div>
        ${setupHint}
        <div class="flex justify-end mt-4">
          <button data-pg="close" type="button" class="ph-btn ghost">창 닫기</button>
        </div>
      </div>`;
      bindClose();
      return;
    }

    const checkoutUrl = res.checkoutUrl;
    const isDirectLink = res.mode === 'paypal-link';
    const orderId = res.orderId ?? '';
    const ppLabel = isDirectLink ? 'PayPal 직접 결제 링크' : 'PayPal 결제';

    // 미리 열어 둔 창을 실제 PayPal 공식 URL(paypal.com)로 보냄 (창이 막혔으면 아래 버튼으로 열기)
    let opened = false;
    try {
      if (popup && !popup.closed) { popup.location.href = checkoutUrl; opened = true; }
      else opened = !!window.open(checkoutUrl, 'lumi_paypal_checkout', 'width=520,height=760');
    } catch { opened = false; }

    n.innerHTML = `<div class="px-panel bm-pay-box w-[min(450px,95cqw)]">
      <div class="text-xl text-[#8a5a32] font-bold">🅿️ ${esc(ppLabel)}</div>
      <div class="bm-pay-summary mt-2">
        <div>
          <div class="text-sm font-bold">${esc(pack.name)}</div>
          <div class="text-xs opacity-75">지급 예정: <b>${formatCash(pack.totalCash)}</b></div>
        </div>
        <div class="text-xl font-bold text-[#0070ba]">${esc(formatUsd(pack.priceUsd))}</div>
      </div>

      <div class="mt-3 p-3 rounded-lg bg-[#f3f6ff] border-2 border-[#8ca2d8] text-xs leading-relaxed">
        <div>${opened ? '새 창에서 PayPal 결제 페이지가 열렸어요. 결제를 마치면 이 화면에 보상이 나타나요.' : '브라우저가 결제 창을 막았어요. 아래 버튼을 눌러 PayPal 결제 페이지를 열어 주세요.'}</div>
        <div class="opacity-75 mt-1">${isDirectLink
          ? '직접 PayPal 결제 링크로 이동합니다. 결제를 마치신 뒤 확인해 주세요.'
          : 'PayPal 결제를 승인하시면 이 화면에 자동으로 캐쉬가 즉시 지급됩니다.'}</div>
      </div>

      <div class="flex flex-col gap-2 mt-3">
        <a data-pg="open" href="${esc(checkoutUrl)}" target="lumi_paypal_checkout" class="px-btn green text-center text-sm no-underline">↗ PayPal 결제 링크 바로 열기</a>
        <div class="flex gap-2 justify-end mt-1">
          <button data-pg="close" type="button" class="ph-btn ghost">창 닫기</button>
        </div>
      </div>
    </div>`;
    bindClose();

    const finishSuccess = (newCash: number) => {
      if (seq !== this.openSeq) return;
      this.cleanupWatchers();
      if (newCash > 0) auth.me.cash = newCash;
      try { if (popup && !popup.closed) popup.close(); } catch { /* 결제 창이 다른 사이트면 못 닫을 수 있음 */ }
      this.close();
      this.showReward(pack, auth.me.cash ?? newCash, onComplete);
    };

    const finishFail = (msg: string) => {
      if (seq !== this.openSeq) return;
      this.cleanupWatchers();
      try { if (popup && !popup.closed) popup.close(); } catch { /* 무시 */ }
      sfx.play('error');
      const box = n.querySelector<HTMLDivElement>('.bm-pay-box');
      if (!box) return;
      box.innerHTML = `<div class="text-center py-3">
        <div class="text-3xl mb-1">⚠️</div>
        <div class="text-xl text-[#c8453c] font-bold">결제가 취소되었어요</div>
        <div class="text-xs opacity-80 mt-2">${esc(msg)}</div>
        <button data-pg="done" type="button" class="ph-btn mt-4">닫기</button>
      </div>`;
      bindClose();
    };

    if (!isDirectLink && orderId) {
      this.onMsg = (ev: MessageEvent) => {
        const d = ev.data as { type?: string; ok?: boolean; orderId?: string; cash?: number; reason?: string } | null;
        if (!d || d.type !== 'lumi-pg-done' || d.orderId !== orderId) return;
        if (d.ok) finishSuccess(d.cash ?? 0);
        else finishFail(d.reason || 'PayPal 결제가 완료되지 않았습니다.');
      };
      window.addEventListener('message', this.onMsg);

      this.timer = window.setInterval(() => {
        void fetchCashOrderStatus(auth, orderId).then((st) => {
          if (!st || seq !== this.openSeq) return;
          if (st.status === 'paid') finishSuccess(st.cash ?? 0);
          else if (st.status === 'failed') finishFail(st.error ?? 'PayPal 결제가 취소되었습니다.');
        });
      }, 1000);
    }
  },

  /** 결제 완료 보상 모달: 결제 창과 별개로 뜨는 축하 화면 (확인을 누르면 상점 새로고침) */
  showReward(pack: BmCashPack, balance: number, onComplete: () => void) {
    document.querySelectorAll('[data-pg-reward]').forEach((el) => el.remove());
    try { sfx.play('confirm'); } catch { /* 무시 */ }
    const r = document.createElement('div');
    r.dataset.pgReward = '1';
    r.className = 'fixed inset-0 flex items-center justify-center bg-[#0b0d18]/80 pointer-events-auto';
    r.style.zIndex = '1000';
    const sparks = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2, d = 90 + (i % 3) * 22;
      return `<span class="pg-spark" style="--dx:${Math.round(Math.cos(a) * d)}px;--dy:${Math.round(Math.sin(a) * d)}px;animation-delay:${(i % 4) * 60}ms">✦</span>`;
    }).join('');
    r.innerHTML = `<div class="px-panel pg-reward-box w-[min(380px,92cqw)] text-center">
      <div class="pg-reward-burst">${sparks}<div class="pg-reward-gem">💎</div></div>
      <div class="text-xs tracking-widest text-[#8a5a32] font-bold mt-1">PURCHASE REWARD</div>
      <div class="text-xl text-[#2f7a3a] font-bold mt-1">캐쉬 충전 완료!</div>
      <div class="text-sm mt-1 opacity-80">${esc(pack.name)} · ${esc(formatUsd(pack.priceUsd))}</div>
      <div class="pg-reward-amount mt-3">+${esc(formatCash(pack.totalCash))}</div>
      <div class="pg-reward-rows mt-3">
        <div><span>기본 지급</span><b>${esc(formatCash(pack.baseCash))}</b></div>
        ${pack.bonusCash > 0 ? `<div class="bonus"><span>🎁 보너스</span><b>+${esc(formatCash(pack.bonusCash))}</b></div>` : ''}
        <div class="total"><span>현재 보유 캐쉬</span><b>${esc(formatCash(balance))}</b></div>
      </div>
      <button data-pg-reward-ok type="button" class="px-btn green text-base mt-4 w-full">받기</button>
    </div>`;
    const done = () => { r.remove(); if (!document.querySelector('[data-pg-modal]')) root().style.zIndex = ''; try { sfx.play('tap'); } catch { /* 무시 */ } onComplete(); };
    r.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    r.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.target === r) done(); });
    r.querySelector<HTMLButtonElement>('[data-pg-reward-ok]')!.addEventListener('click', (ev) => { ev.stopPropagation(); done(); });
    root().style.zIndex = '60';
    root().appendChild(r);
  },

  cleanupWatchers() {
    if (this.timer) { clearInterval(this.timer); this.timer = 0; }
    if (this.onMsg) { window.removeEventListener('message', this.onMsg); this.onMsg = null; }
  },

  close() {
    this.openSeq++;
    this.cleanupWatchers();
    this.node?.remove();
    this.node = null;
    root().style.zIndex = '';
    document.querySelectorAll('[data-pg-modal]').forEach((el) => el.remove());
  },
};
