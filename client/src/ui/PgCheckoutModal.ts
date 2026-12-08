import { formatCash, formatUsd, type BmCashPack } from '@shared/bmShop';
import {
  cancelBankOrder,
  createCashTopupOrder,
  fetchCashOrderStatus,
  fetchShopConfig,
  type CashOrderCreated,
  type CashPayProvider,
  type ShopConfigInfo,
  type VbankInfo,
} from '../net/bmApi';
import type { Authority } from '../net/Authority';
import { sfx } from '../audio/Sfx';

const root = () => document.getElementById('ui')!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const formatKrw = (n: number) => `₩${Math.round(n).toLocaleString('ko-KR')}`;

/** 화면에 보이는 결제 수단 */
type PayOpt = 'toss_card' | 'toss_vbank' | 'bank' | 'paypal';

const PROVIDER_UI: Record<PayOpt, {
  provider: CashPayProvider;
  brand: string;
  label: string;
  sub: string;
  icon: string;
  color: string;
  price: (p: BmCashPack) => string;
}> = {
  toss_card: { provider: 'toss', brand: '토스페이먼츠', label: '카드 · 간편결제', sub: '국내 카드 · 토스페이 · 카카오페이 · 네이버페이', icon: '💳', color: '#3182f6', price: (p) => formatKrw(p.priceKrw) },
  toss_vbank: { provider: 'toss', brand: '토스페이먼츠', label: '가상계좌 입금', sub: '내 전용 계좌로 입금하면 바로 자동 충전', icon: '🏧', color: '#1b64da', price: (p) => formatKrw(p.priceKrw) },
  bank: { provider: 'bank', brand: '무통장 입금', label: '계좌이체 (무통장 입금)', sub: '안내된 계좌로 입금 → 운영자 확인 후 지급', icon: '🏦', color: '#2f8a5a', price: (p) => formatKrw(p.priceKrw) },
  paypal: { provider: 'paypal', brand: 'PayPal', label: 'PayPal (해외)', sub: '해외 카드 · PayPal 계정', icon: '🅿️', color: '#0070ba', price: (p) => formatUsd(p.priceUsd) },
};

/** 결제 창 이름 (같은 이름이면 이미 열린 결제 창을 다시 씀) */
const CHECKOUT_WINDOW = 'lumi_pg_checkout';
/** 결제 창을 닫은 뒤에도 서버 결과를 잠시 더 기다리는 시간 (닫는 순간 승인 처리 중일 수 있음) */
const LATE_RESULT_MS = 60_000;

/**
 * 캐쉬 충전 모달.
 * 결제 수단 선택 → [결제하기] → 로딩(결제 창 진행) → 서버 지급 확인 시 보상 모달 / 취소 시 '결제가 취소되었습니다'.
 * 금액 검증과 캐쉬 지급은 모두 서버가 하고, 이 모달은 결과만 기다립니다.
 */
export const pgCheckoutModal = {
  node: null as HTMLDivElement | null,
  timer: 0 as number,
  onMsg: null as ((ev: MessageEvent) => void) | null,
  openSeq: 0,
  cfgCache: null as { at: number; cfg: ShopConfigInfo } | null,
  /** 마지막으로 쓴 입금자명 (다음 주문 때 미리 채움) */
  lastDepositor: '',
  get open() { return !!this.node || !!document.querySelector('[data-pg-modal]'); },

  async loadConfig(auth: Authority): Promise<ShopConfigInfo> {
    if (this.cfgCache && Date.now() - this.cfgCache.at < 60_000) return this.cfgCache.cfg;
    const cfg = await fetchShopConfig(auth);
    this.cfgCache = { at: Date.now(), cfg };
    return cfg;
  },

  async openCashPack(auth: Authority, pack: BmCashPack, onComplete: () => void) {
    // 먼저 이전 창을 닫고(close 가 openSeq 를 올림) 그다음 이번 요청 번호를 받아야
    // 응답이 왔을 때 '이미 취소된 요청'으로 버려지지 않음
    this.close();
    const seq = ++this.openSeq;

    const n = document.createElement('div');
    n.dataset.pgModal = '1';
    n.className = 'fixed inset-0 flex items-center justify-center bg-[#0b0d18]/75 pointer-events-auto';
    n.style.zIndex = '999';
    n.innerHTML = `<div class="px-panel bm-pay-box w-[min(450px,95cqw)]">
      ${this.header(pack)}
      <div class="text-sm mt-3 text-center opacity-80">결제 수단을 불러오는 중…</div>
      <div class="flex justify-end mt-4"><button data-pg="close" type="button" class="ph-btn ghost">창 닫기</button></div>
    </div>`;
    this.mount(n);

    const cfg = await this.loadConfig(auth);
    if (seq !== this.openSeq || this.node !== n) return;

    const providers: PayOpt[] = [];
    if (cfg.toss?.enabled) providers.push('toss_card', 'toss_vbank');
    if (cfg.bank?.enabled) providers.push('bank');
    if (cfg.mode === 'paypal' || cfg.mode === 'paypal-link') providers.push('paypal');
    // 토스가 아직 정식 오픈 전(테스트 키)이면 일반 유저에게는 '준비 중'으로 보이고 고를 수 없음 (운영자는 점검용으로 사용 가능)
    const preparing = (pv: PayOpt) => PROVIDER_UI[pv].provider === 'toss' && !cfg.toss?.ready && !auth.isAdmin;
    this.renderSelect(auth, pack, onComplete, n, seq, cfg, providers, providers.find((pv) => !preparing(pv)), preparing);
  },

  header(pack: BmCashPack): string {
    return `<div class="text-xl text-[#8a5a32] font-bold text-center">💎 캐쉬 충전</div>
      <div class="bm-pay-summary mt-2">
        <div>
          <div class="text-sm font-bold">${esc(pack.name)}</div>
          <div class="text-xs opacity-75">지급 예정: <b>${formatCash(pack.totalCash)}</b>${pack.bonusCash > 0 ? ` (보너스 +${formatCash(pack.bonusCash)})` : ''}</div>
        </div>
      </div>`;
  },

  /** 1단계: 결제 수단 고르기 + [결제하기] */
  renderSelect(
    auth: Authority,
    pack: BmCashPack,
    onComplete: () => void,
    n: HTMLDivElement,
    seq: number,
    cfg: ShopConfigInfo,
    providers: PayOpt[],
    selected: PayOpt | undefined,
    preparing: (pv: PayOpt) => boolean,
  ) {
    const box = n.querySelector<HTMLDivElement>('.bm-pay-box')!;
    if (!providers.length) {
      box.innerHTML = `${this.header(pack)}
        <div class="text-sm mt-3 text-center leading-relaxed">지금은 캐쉬 충전을 이용할 수 없어요. 잠시 후 다시 시도해 주세요.</div>
        <div class="flex justify-end mt-4"><button data-pg="close" type="button" class="ph-btn ghost">창 닫기</button></div>`;
      this.bindClose(n);
      return;
    }
    let choice: PayOpt | undefined = selected;
    const opts = providers.map((pv) => {
      const ui = PROVIDER_UI[pv];
      const prep = preparing(pv);
      const test = !prep && (ui.provider === 'toss' ? cfg.toss?.env === 'test' : cfg.paypalEnv === 'sandbox');
      const brand = ui.provider === 'toss' ? `${ui.label} <span class="pg-pay-brand">${esc(ui.brand)}</span>` : esc(ui.label);
      return `<button data-pg-pay="${pv}" type="button" role="radio" class="pg-pay-opt${prep ? ' off' : ''}" style="--pg-c:${ui.color}" ${prep ? 'disabled aria-disabled="true"' : ''}>
        <span class="pg-pay-radio"></span>
        <span class="pg-pay-ico">${ui.icon}</span>
        <span class="pg-pay-txt"><b>${brand}${prep ? ' <i class="pg-pay-prep">준비 중</i>' : test ? ' <i class="pg-pay-test">테스트</i>' : ''}</b><small>${prep ? '곧 이용할 수 있어요' : ui.sub}</small></span>
        <span class="pg-pay-price">${esc(ui.price(pack))}</span>
      </button>`;
    }).join('');
    box.innerHTML = `${this.header(pack)}
      <div class="text-xs font-bold text-[#8a5a32] mt-3 mb-1">결제 수단</div>
      <div class="flex flex-col gap-2" role="radiogroup">${opts}</div>
      <label data-pg-depositor-row class="pg-depositor" hidden>
        <span>입금자명</span>
        <input data-pg-depositor type="text" maxlength="20" placeholder="통장에 찍힐 이름 (예: 홍길동)" />
      </label>
      <button data-pg-go type="button" class="px-btn green text-base mt-4 w-full"></button>
      <div class="flex justify-end mt-2"><button data-pg="close" type="button" class="ph-btn ghost">창 닫기</button></div>`;

    const goBtn = box.querySelector<HTMLButtonElement>('[data-pg-go]')!;
    const depRow = box.querySelector<HTMLLabelElement>('[data-pg-depositor-row]')!;
    const depInput = box.querySelector<HTMLInputElement>('[data-pg-depositor]')!;
    depInput.value = this.lastDepositor;
    // 입력 중 키가 게임 조작(이동 · 단축키)으로 새지 않게
    depInput.addEventListener('keydown', (ev) => ev.stopPropagation());
    depInput.addEventListener('input', () => paint());
    const paint = () => {
      box.querySelectorAll<HTMLButtonElement>('[data-pg-pay]').forEach((b) => {
        const on = b.dataset.pgPay === choice;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      });
      const isBank = choice === 'bank';
      depRow.hidden = !isBank;
      goBtn.disabled = !choice || (isBank && !depInput.value.trim());
      goBtn.textContent = !choice
        ? '이용 가능한 결제 수단이 없어요'
        : isBank
          ? (depInput.value.trim() ? `${PROVIDER_UI[choice].price(pack)} 입금 안내 받기` : '입금자명을 입력해 주세요')
          : `${PROVIDER_UI[choice].price(pack)} 결제하기`;
    };
    box.querySelectorAll<HTMLButtonElement>('[data-pg-pay]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (b.disabled) return;
        choice = b.dataset.pgPay as PayOpt;
        try { sfx.play('tap'); } catch { /* 무시 */ }
        paint();
      });
    });
    goBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const opt = choice;
      if (!opt) return;
      const back = () => this.renderSelect(auth, pack, onComplete, n, seq, cfg, providers, opt, preparing);
      if (opt === 'bank') {
        const dep = depInput.value.trim();
        if (!dep) { depInput.focus(); return; }
        this.lastDepositor = dep;
        void this.startBank(auth, pack, dep, onComplete, n, seq, back);
        return;
      }
      // 이 클릭 안에서(await 전에) 결제 창을 열어야 브라우저가 팝업으로 막지 않음
      void this.startCheckout(auth, pack, opt, onComplete, n, seq, back);
    });
    paint();
    this.bindClose(n);
  },

  /** 모달을 화면에 붙이고 배경 클릭 처리 연결 */
  mount(n: HTMLDivElement) {
    // 백드롭 클릭이나 모달 내부 이벤트가 뒤쪽 캔버스/휴대폰으로 새지 않도록 차단
    n.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    n.addEventListener('click', (ev) => {
      ev.stopPropagation();
      // 결제 진행 중(로딩)에는 배경을 눌러도 닫히지 않음
      if (ev.target === n && !n.dataset.busy) {
        sfx.play('tap');
        this.close();
      }
    });
    this.bindClose(n);
    root().style.zIndex = '60';
    root().appendChild(n);
    this.node = n;
  },

  bindClose(n: HTMLDivElement) {
    n.querySelectorAll<HTMLElement>('[data-pg="close"]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.close();
        try { sfx.play('tap'); } catch { /* 무시 */ }
      });
    });
  },

  /** 2단계: 로딩 → 결제 창 → 서버 결과(지급 완료 / 취소) */
  async startCheckout(
    auth: Authority,
    pack: BmCashPack,
    opt: PayOpt,
    onComplete: () => void,
    n: HTMLDivElement,
    seq: number,
    backToSelect: () => void,
  ) {
    const ui = PROVIDER_UI[opt];
    const priceLabel = ui.price(pack);

    // 클릭 직후(아직 await 전)에 빈 창을 먼저 열어 두고, 주문이 만들어지면 결제 페이지로 보냄
    let popup: Window | null = null;
    try {
      popup = window.open('', CHECKOUT_WINDOW, 'width=520,height=760');
      popup?.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(ui.brand)} 결제 준비 중</title><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;background:#f2f4f6;color:#4e5968">${esc(ui.brand)} 결제 페이지를 여는 중이에요…</body>`);
    } catch { popup = null; }
    const closePopup = () => { try { if (popup && !popup.closed) popup.close(); } catch { /* 다른 사이트면 못 닫을 수 있음 */ } };

    const box = n.querySelector<HTMLDivElement>('.bm-pay-box')!;
    n.dataset.busy = '1';
    const showLoading = (msg: string, link?: string) => {
      box.innerHTML = `<div class="text-center py-2">
        <div class="pg-spinner" style="--pg-c:${ui.color}"></div>
        <div class="text-base font-bold mt-3" style="color:${ui.color}">${ui.icon} ${esc(ui.label)} 결제 중</div>
        <div class="text-sm mt-1">${esc(pack.name)} · <b>${esc(priceLabel)}</b></div>
        <div class="text-xs opacity-75 mt-2 leading-relaxed">${msg}</div>
        ${link ? `<div class="mt-2"><a data-pg-open href="${esc(link)}" target="${CHECKOUT_WINDOW}" class="text-xs underline" style="color:${ui.color}">결제 창이 안 보이면 여기를 눌러 열기</a></div>` : ''}
        <div class="mt-4"><button data-pg-cancel type="button" class="ph-btn ghost">결제 취소</button></div>
      </div>`;
      box.querySelector<HTMLAnchorElement>('[data-pg-open]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        // 사용자가 직접 연 결제 창도 닫힘 감지 · 자동 닫기 대상으로
        ev.preventDefault();
        try { popup = window.open(link, CHECKOUT_WINDOW, 'width=520,height=760'); } catch { /* 무시 */ }
      });
      box.querySelector<HTMLButtonElement>('[data-pg-cancel]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        finishCancel('결제를 취소했어요.');
      });
    };

    let settled = false;
    let lateUntil = 0;

    const finishSuccess = (newCash: number) => {
      if (seq !== this.openSeq) return;
      settled = true;
      this.cleanupWatchers();
      if (newCash > 0) auth.me.cash = newCash;
      closePopup();
      this.close();
      this.showReward(pack, auth.me.cash ?? newCash, onComplete, priceLabel);
    };

    const showCancelled = (msg: string) => {
      delete n.dataset.busy;
      sfx.play('error');
      box.innerHTML = `<div class="text-center py-3">
        <div class="text-3xl mb-1">⚠️</div>
        <div class="text-xl text-[#c8453c] font-bold">상품 결제가 취소되었습니다</div>
        <div class="text-xs opacity-80 mt-2">${esc(msg)}</div>
        <div class="flex gap-2 justify-center mt-4">
          <button data-pg-retry type="button" class="ph-btn">다시 결제하기</button>
          <button data-pg="close" type="button" class="ph-btn ghost">닫기</button>
        </div>
      </div>`;
      box.querySelector<HTMLButtonElement>('[data-pg-retry]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.cleanupWatchers();
        backToSelect();
      });
      this.bindClose(n);
    };

    /** 취소 안내를 띄우되, 결제 창을 닫는 순간 서버가 승인 중이었을 수 있어 잠시 결과를 더 기다림 */
    const finishCancel = (msg: string) => {
      if (seq !== this.openSeq || settled) return;
      settled = true;
      closePopup();
      lateUntil = Date.now() + LATE_RESULT_MS;
      if (!orderId) this.cleanupWatchers();
      showCancelled(msg);
    };

    /** 서버가 결제 실패를 확정한 경우 (취소 · 승인 실패) */
    const finishFail = (msg: string) => {
      if (seq !== this.openSeq) return;
      settled = true;
      this.cleanupWatchers();
      closePopup();
      showCancelled(msg);
    };

    let orderId = '';
    showLoading('결제 페이지를 준비하고 있어요…');

    const res = await createCashTopupOrder(auth, pack, ui.provider, undefined, opt === 'toss_vbank' ? 'VIRTUAL_ACCOUNT' : undefined);
    if (seq !== this.openSeq || this.node !== n) { closePopup(); return; }
    if (settled) { closePopup(); return; }

    if (!res.ok || !res.checkoutUrl) {
      settled = true;
      closePopup();
      delete n.dataset.busy;
      sfx.play('error');
      box.innerHTML = `<div class="text-center py-3">
        <div class="text-3xl mb-1">⚠️</div>
        <div class="text-lg text-[#c8453c] font-bold">결제를 시작하지 못했어요</div>
        <div class="text-xs opacity-80 mt-2 leading-relaxed">${esc(res.error ?? '결제 페이지를 열 수 없어요.')}</div>
        <div class="flex gap-2 justify-center mt-4">
          <button data-pg-retry type="button" class="ph-btn">돌아가기</button>
          <button data-pg="close" type="button" class="ph-btn ghost">닫기</button>
        </div>
      </div>`;
      box.querySelector<HTMLButtonElement>('[data-pg-retry]')?.addEventListener('click', (ev) => { ev.stopPropagation(); backToSelect(); });
      this.bindClose(n);
      return;
    }

    const checkoutUrl = res.checkoutUrl;
    const isDirectLink = res.mode === 'paypal-link';
    orderId = res.orderId ?? '';

    // 미리 열어 둔 창을 실제 결제 페이지로 보냄 (창이 막혔으면 로딩 화면의 링크로 열기)
    let opened = false;
    try {
      if (popup && !popup.closed) { popup.location.href = checkoutUrl; opened = true; }
      else { popup = window.open(checkoutUrl, CHECKOUT_WINDOW, 'width=520,height=760'); opened = !!popup; }
    } catch { opened = false; }

    showLoading(
      opened
        ? '새 창에서 결제를 마쳐 주세요. 결제가 확인되면 바로 캐쉬가 지급돼요.'
        : '브라우저가 결제 창을 막았어요. 아래 링크를 눌러 결제 창을 열어 주세요.',
      checkoutUrl,
    );

    // 직접 결제 링크(자동 지급 없음)는 결과를 알 수 없어서 안내만
    if (isDirectLink || !orderId) return;

    this.onMsg = (ev: MessageEvent) => {
      const d = ev.data as { type?: string; ok?: boolean; orderId?: string; cash?: number; reason?: string } | null;
      if (!d || d.type !== 'lumi-pg-done' || d.orderId !== orderId) return;
      if (d.ok) finishSuccess(d.cash ?? 0);
      else finishFail(d.reason || '결제가 완료되지 않았습니다.');
    };
    window.addEventListener('message', this.onMsg);

    let checking = false;
    this.timer = window.setInterval(() => {
      if (seq !== this.openSeq) { this.cleanupWatchers(); return; }
      if (settled && lateUntil && Date.now() > lateUntil) { this.cleanupWatchers(); return; }
      if (checking) return;
      checking = true;
      const popupClosed = !!popup && (() => { try { return popup!.closed; } catch { return false; } })();
      void fetchCashOrderStatus(auth, orderId).then((st) => {
        checking = false;
        if (seq !== this.openSeq) return;
        if (st?.status === 'paid') { finishSuccess(st.cash ?? 0); return; }
        // 가상계좌 발급 완료 → 결제 창 대신 게임 안에 계좌를 보여 주고 입금을 기다림
        if (st?.status === 'pending' && st.vbank) {
          settled = true;
          this.cleanupWatchers();
          closePopup();
          this.showVbankWait(auth, pack, orderId, st.vbank, st.vbank.dueDate ? Date.parse(st.vbank.dueDate) : st.expiresAt, onComplete, n, seq, backToSelect);
          return;
        }
        if (settled) return;
        if (st?.status === 'failed') { finishFail(st.error ?? '결제가 취소되었습니다.'); return; }
        // 결제를 끝내지 않고 결제 창을 닫음 → 취소로 보고 로딩 해제
        if (popupClosed) finishCancel('결제 창이 닫혔어요.');
      }, () => { checking = false; });
    }, 1000);
  },

  /**
   * 무통장 입금: 주문 생성 → 입금 안내(계좌 · 금액 · 입금자명) → 운영자가 입금을 확인하면 보상 모달.
   * 창을 닫아도 주문은 남아 있고, 승인되면 접속 중이든 아니든 캐쉬가 지급됨.
   */
  async startBank(
    auth: Authority,
    pack: BmCashPack,
    depositor: string,
    onComplete: () => void,
    n: HTMLDivElement,
    seq: number,
    backToSelect: () => void,
  ) {
    const ui = PROVIDER_UI.bank;
    const priceLabel = ui.price(pack);
    const box = n.querySelector<HTMLDivElement>('.bm-pay-box')!;
    n.dataset.busy = '1';
    box.innerHTML = `<div class="text-center py-2">
      <div class="pg-spinner" style="--pg-c:${ui.color}"></div>
      <div class="text-sm mt-3">입금 안내를 준비하고 있어요…</div>
    </div>`;

    const res: CashOrderCreated = await createCashTopupOrder(auth, pack, 'bank', depositor);
    if (seq !== this.openSeq || this.node !== n) return;
    delete n.dataset.busy;

    if (!res.ok || !res.bank || !res.orderId) {
      sfx.play('error');
      box.innerHTML = `<div class="text-center py-3">
        <div class="text-3xl mb-1">⚠️</div>
        <div class="text-lg text-[#c8453c] font-bold">입금 안내를 받지 못했어요</div>
        <div class="text-xs opacity-80 mt-2 leading-relaxed">${esc(res.error ?? '잠시 후 다시 시도해 주세요.')}</div>
        <div class="flex gap-2 justify-center mt-4">
          <button data-pg-retry type="button" class="ph-btn">돌아가기</button>
          <button data-pg="close" type="button" class="ph-btn ghost">닫기</button>
        </div>
      </div>`;
      box.querySelector<HTMLButtonElement>('[data-pg-retry]')?.addEventListener('click', (ev) => { ev.stopPropagation(); backToSelect(); });
      this.bindClose(n);
      return;
    }

    const orderId = res.orderId;
    const bank = res.bank;
    const until = res.expiresAt ? new Date(res.expiresAt) : null;
    const untilLabel = until ? `${until.getMonth() + 1}월 ${until.getDate()}일 ${String(until.getHours()).padStart(2, '0')}:${String(until.getMinutes()).padStart(2, '0')}` : '';
    box.innerHTML = `<div class="text-xl font-bold text-center" style="color:${ui.color}">🏦 입금 안내</div>
      <div class="text-xs text-center opacity-75 mt-1">${esc(pack.name)} · 지급 ${formatCash(pack.totalCash)}</div>
      <div class="pg-bank-card mt-3">
        <div><span>은행</span><b>${esc(bank.bankName)}</b></div>
        <div><span>계좌번호</span><b data-pg-acct>${esc(bank.account)}</b><button data-pg-copy type="button" class="ph-btn sm">복사</button></div>
        <div><span>예금주</span><b>${esc(bank.holder)}</b></div>
        <div class="amt"><span>입금 금액</span><b>${esc(priceLabel)}</b></div>
        <div><span>입금자명</span><b>${esc(res.depositor ?? depositor)}</b></div>
      </div>
      <div class="text-xs leading-relaxed mt-3 p-2.5 rounded-lg bg-[#f3fbf6] border-2 border-[#9fd0b2]">
        <b>입금자명과 금액을 정확히</b> 맞춰 보내 주세요. 운영자가 입금을 확인하면 캐쉬가 지급돼요.<br>
        ${untilLabel ? `<b>${esc(untilLabel)}</b>까지 입금이 확인되지 않으면 주문이 자동으로 취소돼요.<br>` : ''}
        이 창을 닫아도 괜찮아요. 확인되면 게임 안에서 알려 드려요.
      </div>
      <div data-pg-bank-status class="text-center text-xs mt-3 opacity-80"><span class="pg-dot"></span> 입금 확인을 기다리는 중</div>
      <div class="flex gap-2 justify-center mt-3">
        <button data-pg-bank-cancel type="button" class="ph-btn ghost">주문 취소</button>
        <button data-pg="close" type="button" class="ph-btn">닫기</button>
      </div>`;
    this.bindClose(n);

    box.querySelector<HTMLButtonElement>('[data-pg-copy]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const btn = ev.currentTarget as HTMLButtonElement;
      void navigator.clipboard?.writeText(bank.account).then(
        () => { btn.textContent = '복사됨'; },
        () => { btn.textContent = '직접 복사'; },
      );
    });

    let settled = false;
    const showCancelled = (msg: string) => {
      settled = true;
      this.cleanupWatchers();
      sfx.play('error');
      box.innerHTML = `<div class="text-center py-3">
        <div class="text-3xl mb-1">⚠️</div>
        <div class="text-xl text-[#c8453c] font-bold">상품 결제가 취소되었습니다</div>
        <div class="text-xs opacity-80 mt-2">${esc(msg)}</div>
        <div class="flex gap-2 justify-center mt-4">
          <button data-pg-retry type="button" class="ph-btn">다시 결제하기</button>
          <button data-pg="close" type="button" class="ph-btn ghost">닫기</button>
        </div>
      </div>`;
      box.querySelector<HTMLButtonElement>('[data-pg-retry]')?.addEventListener('click', (e2) => { e2.stopPropagation(); backToSelect(); });
      this.bindClose(n);
    };

    box.querySelector<HTMLButtonElement>('[data-pg-bank-cancel]')?.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const btn = ev.currentTarget as HTMLButtonElement;
      btn.disabled = true;
      const r = await cancelBankOrder(auth, orderId);
      if (seq !== this.openSeq || settled) return;
      if (r.ok) showCancelled('계좌이체 주문을 취소했어요.');
      else { btn.disabled = false; const st = box.querySelector('[data-pg-bank-status]'); if (st) st.textContent = r.error ?? '취소하지 못했어요.'; }
    });

    // 운영자 확인을 기다리는 동안 결과 확인 (확인은 몇 분~몇 시간 걸릴 수 있어 5초 간격)
    let checking = false;
    this.timer = window.setInterval(() => {
      if (seq !== this.openSeq || settled) { this.cleanupWatchers(); return; }
      if (checking) return;
      checking = true;
      void fetchCashOrderStatus(auth, orderId).then((st) => {
        checking = false;
        if (seq !== this.openSeq || settled || !st) return;
        if (st.status === 'paid') {
          settled = true;
          this.cleanupWatchers();
          if ((st.cash ?? 0) > 0) auth.me.cash = st.cash;
          this.close();
          this.showReward(pack, auth.me.cash ?? st.cash ?? 0, onComplete, priceLabel);
        } else if (st.status === 'failed') {
          showCancelled(st.error ?? '입금이 확인되지 않아 주문이 취소되었어요.');
        }
      }, () => { checking = false; });
    }, 5000);
  },

  /**
   * 토스 가상계좌: 발급된 내 전용 계좌를 보여 주고 입금을 기다림.
   * 입금되면 토스가 서버에 알려(웹훅) 서버가 바로 지급 → 이 화면이 보상 모달로 바뀜. 창을 닫아도 지급은 그대로 됨.
   */
  showVbankWait(
    auth: Authority,
    pack: BmCashPack,
    orderId: string,
    vb: VbankInfo,
    due: number | undefined,
    onComplete: () => void,
    n: HTMLDivElement,
    seq: number,
    backToSelect: () => void,
  ) {
    const ui = PROVIDER_UI.toss_vbank;
    const priceLabel = ui.price(pack);
    const box = n.querySelector<HTMLDivElement>('.bm-pay-box')!;
    delete n.dataset.busy;
    const d = due && Number.isFinite(due) ? new Date(due) : null;
    const dueLabel = d ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
    box.innerHTML = `<div class="text-xl font-bold text-center" style="color:${ui.color}">🏧 입금 계좌가 발급됐어요</div>
      <div class="text-xs text-center opacity-75 mt-1">${esc(pack.name)} · 지급 ${formatCash(pack.totalCash)}</div>
      <div class="pg-bank-card mt-3" style="--pg-c:${ui.color}">
        <div><span>은행</span><b>${esc(vb.bankName)}</b></div>
        <div><span>계좌번호</span><b>${esc(vb.accountNumber)}</b><button data-pg-copy type="button" class="ph-btn sm">복사</button></div>
        ${vb.holder ? `<div><span>예금주</span><b>${esc(vb.holder)}</b></div>` : ''}
        <div class="amt"><span>입금 금액</span><b>${esc(priceLabel)}</b></div>
      </div>
      <div class="text-xs leading-relaxed mt-3 p-2.5 rounded-lg bg-[#eef5ff] border-2 border-[#a9c8f5]">
        이 계좌는 <b>이번 주문 전용</b>이에요. <b>금액을 정확히</b> 입금하면 확인 즉시 <b>자동으로</b> 캐쉬가 지급돼요.<br>
        ${dueLabel ? `<b>${esc(dueLabel)}</b>까지 입금하지 않으면 계좌가 사라지고 주문이 취소돼요.<br>` : ''}
        이 창을 닫아도 괜찮아요. 입금되면 게임 안에서 바로 반영돼요.
      </div>
      <div data-pg-vb-status class="text-center text-xs mt-3 opacity-80"><span class="pg-dot"></span> 입금을 기다리는 중 (입금하면 자동으로 넘어가요)</div>
      <div class="flex justify-center mt-3"><button data-pg="close" type="button" class="ph-btn">닫기</button></div>`;
    this.bindClose(n);
    box.querySelector<HTMLButtonElement>('[data-pg-copy]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const btn = ev.currentTarget as HTMLButtonElement;
      void navigator.clipboard?.writeText(vb.accountNumber).then(
        () => { btn.textContent = '복사됨'; },
        () => { btn.textContent = '직접 복사'; },
      );
    });

    let settled = false;
    let checking = false;
    this.timer = window.setInterval(() => {
      if (seq !== this.openSeq || settled) { this.cleanupWatchers(); return; }
      if (checking) return;
      checking = true;
      void fetchCashOrderStatus(auth, orderId).then((st) => {
        checking = false;
        if (seq !== this.openSeq || settled || !st) return;
        if (st.status === 'paid') {
          settled = true;
          this.cleanupWatchers();
          if ((st.cash ?? 0) > 0) auth.me.cash = st.cash;
          this.close();
          this.showReward(pack, auth.me.cash ?? st.cash ?? 0, onComplete, priceLabel);
        } else if (st.status === 'failed') {
          settled = true;
          this.cleanupWatchers();
          sfx.play('error');
          box.innerHTML = `<div class="text-center py-3">
            <div class="text-3xl mb-1">⚠️</div>
            <div class="text-xl text-[#c8453c] font-bold">상품 결제가 취소되었습니다</div>
            <div class="text-xs opacity-80 mt-2">${esc(st.error ?? '입금 기한이 지나 주문이 취소되었어요.')}</div>
            <div class="flex gap-2 justify-center mt-4">
              <button data-pg-retry type="button" class="ph-btn">다시 결제하기</button>
              <button data-pg="close" type="button" class="ph-btn ghost">닫기</button>
            </div>
          </div>`;
          box.querySelector<HTMLButtonElement>('[data-pg-retry]')?.addEventListener('click', (e2) => { e2.stopPropagation(); backToSelect(); });
          this.bindClose(n);
        }
      }, () => { checking = false; });
    }, 3000);
  },

  /** 결제 완료 보상 모달: 결제 창과 별개로 뜨는 축하 화면 (확인을 누르면 상점 새로고침) */
  showReward(pack: BmCashPack, balance: number, onComplete: () => void, priceLabel = formatUsd(pack.priceUsd)) {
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
      <div class="text-sm mt-1 opacity-80">${esc(pack.name)} · ${esc(priceLabel)}</div>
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
