import { BM_PRODUCTS, type BmCashPack, type BmProduct } from '@shared/bmShop';
import type { Authority } from './Authority';

export type ShopPgMode = 'paypal' | 'paypal-link' | 'unconfigured';

export interface ShopConfigInfo {
  mode: ShopPgMode;
  paypalEnv?: 'sandbox' | 'live';
  currency?: 'USD' | 'KRW';
  /** 토스페이먼츠(국내 카드 · 간편결제) 사용 가능 여부 */
  /** card: 카드 · 간편결제 사용 여부 (꺼져 있으면 선택 불가로 표시) */
  toss?: { enabled: boolean; env: 'test' | 'live'; ready?: boolean; card?: boolean };
  totalCatalogKrw?: number;
  cashPacks?: BmCashPack[];
}

export type CashPayProvider = 'paypal' | 'toss';

export interface CashOrderCreated {
  ok: boolean;
  mode?: ShopPgMode | 'toss';
  paypalEnv?: 'sandbox' | 'live';
  orderId?: string;
  paypalOrderId?: string;
  packId?: string;
  orderName?: string;
  currency?: 'USD' | 'KRW';
  amountValue?: string;
  cashAmount?: number;
  checkoutUrl?: string;
  code?: string;
  error?: string;
}

/** 토스 가상계좌: 이 주문 전용으로 발급된 입금 계좌 */
export interface VbankInfo {
  bankName: string;
  accountNumber: string;
  holder?: string;
  dueDate?: string;
}

export interface CashOrderStatus {
  status: 'pending' | 'paid' | 'failed';
  cash?: number;
  cashAdded?: number;
  error?: string;
  /** 가상계좌가 발급돼 입금을 기다리는 중이면 계좌 정보 */
  vbank?: VbankInfo;
  amountKrw?: number;
  expiresAt?: number;
}

export interface PgSystemTestStep {
  name: string;
  ok: boolean;
  detail: string;
}

export interface PgSystemTestResult {
  ok: boolean;
  mode: ShopPgMode;
  paypalEnv?: 'sandbox' | 'live';
  isAdmin: boolean;
  cash: number;
  allCatalogKrw: number;
  remainingCostKrw?: number;
  steps: PgSystemTestStep[];
  checkedAt?: number;
  error?: string;
}

/** 서버에서 PayPal / PG 연결 상태 조회 */
export async function fetchShopConfig(auth: Authority): Promise<ShopConfigInfo> {
  const base = auth.shopServerUrl();
  if (!base) return { mode: 'unconfigured' };
  try {
    const res = await fetch(`${base}/api/shop/config`);
    if (!res.ok) return { mode: 'unconfigured' };
    return (await res.json()) as ShopConfigInfo;
  } catch {
    return { mode: 'unconfigured' };
  }
}

/** 실결제 주문 생성 → 결제 페이지 주소(checkoutUrl) 반환 (PayPal · 토스) */
export async function createCashTopupOrder(
  auth: Authority,
  pack: BmCashPack,
  provider: CashPayProvider = 'paypal',
  tossMethod?: 'CARD' | 'VIRTUAL_ACCOUNT',
): Promise<CashOrderCreated> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    return { ok: false, error: '캐쉬 충전은 게임 서버에 접속한 상태에서 이용할 수 있어요.' };
  }
  try {
    const res = await fetch(`${base}/api/shop/cash-orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: JSON.stringify({ packId: pack.id, provider, tossMethod }),
    });
    const data = (await res.json()) as CashOrderCreated & { error?: string; code?: string };
    if (!res.ok || !data.checkoutUrl) {
      return {
        ok: false,
        code: data.code,
        error: data.error ?? '결제 페이지를 준비하지 못했어요.',
      };
    }
    return { ...data, ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message || '결제 서버와 통신할 수 없어요.' };
  }
}

/** PayPal 결제 승인 완료 여부 폴링 조회 */
export async function fetchCashOrderStatus(
  auth: Authority,
  orderId: string,
): Promise<CashOrderStatus | null> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) return null;
  try {
    const res = await fetch(`${base}/api/shop/cash-order-status?orderId=${encodeURIComponent(orderId)}`, {
      headers: await auth.shopHeaders(),
    });
    if (!res.ok) return null;
    return (await res.json()) as CashOrderStatus;
  } catch {
    return null;
  }
}

/** 보유 캐쉬로 상점 상품(UI·의상·루미 코디) 구매 → 모든 마을 밭 우편함 배송 */
export async function purchaseBmItemWithCash(
  auth: Authority,
  product: BmProduct,
): Promise<{ ok: boolean; orderId?: string; cashRemaining?: number; error?: string }> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    const orderId = `local_cash_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const r = await auth.request({ kind: 'bmDeliver', productId: product.id, orderId, provider: 'cash-shop', useCash: true });
    return r.ok
      ? { ok: true, orderId, cashRemaining: auth.me.cash ?? 0 }
      : { ok: false, error: r.reason === 'no-cash' ? '보유 캐쉬가 부족해요!' : r.reason === 'locked' ? product.unlock.label : '구매 실패' };
  }
  try {
    const headers = { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) };
    const res = await fetch(`${base}/api/shop/cash-buy`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ productId: product.id }),
    });
    const data = (await res.json()) as { ok?: boolean; orderId?: string; cashRemaining?: number; error?: string };
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? '캐쉬 구매에 실패했어요.' };
    if (typeof data.cashRemaining === 'number') auth.me.cash = data.cashRemaining;
    return { ok: true, orderId: data.orderId, cashRemaining: data.cashRemaining };
  } catch (e) {
    return { ok: false, error: (e as Error).message || '상점 서버 통신 오류' };
  }
}

/** 스타일 공방: 미보유 유료 파츠 여러 개를 캐쉬로 한 번에 구매 (서버가 합계·보유·해금 검증) */
export async function purchaseStyleSet(
  auth: Authority,
  products: BmProduct[],
): Promise<{ ok: boolean; cashRemaining?: number; error?: string }> {
  if (!products.length) return { ok: true };
  const total = products.reduce((s, p) => s + p.priceKrw, 0);
  const done = `스타일 파츠 ${products.length}개 구매 완료! 바로 입어 볼게요.`;
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    if ((auth.me.cash ?? 0) < total) return { ok: false, error: '보유 캐쉬가 부족해요!' };
    for (let i = 0; i < products.length; i++) {
      const last = i === products.length - 1;
      const orderId = `local_style_${Date.now().toString(36)}_${i}`;
      const r = await auth.request({ kind: 'bmDeliver', productId: products[i].id, orderId, provider: 'cash-shop', useCash: true, silent: !last, toastText: last ? done : undefined });
      if (!r.ok) return { ok: false, error: r.reason === 'no-cash' ? '보유 캐쉬가 부족해요!' : r.reason === 'locked' ? products[i].unlock.label : '구매 실패' };
    }
    return { ok: true, cashRemaining: auth.me.cash ?? 0 };
  }
  try {
    const res = await fetch(`${base}/api/shop/cash-buy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: JSON.stringify({ productIds: products.map((p) => p.id) }),
    });
    const data = (await res.json()) as { ok?: boolean; cashRemaining?: number; error?: string };
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? '캐쉬 구매에 실패했어요.' };
    if (typeof data.cashRemaining === 'number') auth.me.cash = data.cashRemaining;
    return { ok: true, cashRemaining: data.cashRemaining };
  } catch (e) {
    return { ok: false, error: (e as Error).message || '상점 서버 통신 오류' };
  }
}

/** 어드민 테스트용: 미보유 전 품목 보유 캐쉬로 일괄 구매 */
export async function purchaseAllWithAdminCash(
  auth: Authority,
): Promise<{ ok: boolean; boughtCount?: number; totalSpent?: number; cashRemaining?: number; error?: string }> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    const me = auth.me;
    const owned = new Set([
      ...(me.ownedThemes ?? []),
      ...(me.ownedOutfits ?? []),
      ...(me.ownedLumiCoords ?? []),
      ...(me.ownedBubbles ?? []),
    ]);
    const unowned = BM_PRODUCTS.filter((p) => !p.repeatable && !owned.has(p.id));
    let count = 0;
    for (const prod of unowned) {
      const orderId = `local_all_${Date.now().toString(36)}_${prod.id}`;
      const r = await auth.request({ kind: 'bmDeliver', productId: prod.id, orderId, provider: 'cash-shop', useCash: true });
      if (r.ok) count++;
    }
    return count > 0
      ? { ok: true, boughtCount: count, cashRemaining: me.cash ?? 0 }
      : { ok: false, error: '이미 모든 코스메틱 상품을 보유 중이거나 캐쉬가 부족해요.' };
  }
  try {
    const res = await fetch(`${base}/api/shop/cash-buy-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: '{}',
    });
    const data = (await res.json()) as { ok?: boolean; boughtCount?: number; totalSpent?: number; cashRemaining?: number; error?: string };
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? '일괄 구매에 실패했어요.' };
    if (typeof data.cashRemaining === 'number') auth.me.cash = data.cashRemaining;
    return { ok: true, boughtCount: data.boughtCount, totalSpent: data.totalSpent, cashRemaining: data.cashRemaining };
  } catch (e) {
    return { ok: false, error: (e as Error).message || '결제 서버 통신 오류' };
  }
}

/** PayPal 실결제 연동 · 어드민 캐쉬 진단 점검 */
export async function runPgSystemTest(auth: Authority): Promise<PgSystemTestResult> {
  const base = auth.shopServerUrl();
  if (!auth.online || !base) {
    return {
      ok: false, mode: 'unconfigured', isAdmin: false, cash: 0, allCatalogKrw: 0,
      steps: [{ name: '서버 연결 확인', ok: false, detail: '구글 로그인으로 게임 서버(2567)에 접속해야 PayPal 연동을 점검할 수 있어요.' }],
      error: '오프라인 상태입니다.',
    };
  }
  try {
    const res = await fetch(`${base}/api/shop/test-connection`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await auth.shopHeaders()) },
      body: '{}',
    });
    const data = (await res.json()) as PgSystemTestResult;
    if (!res.ok) return { ...data, ok: false, steps: data.steps ?? [{ name: '요청 실패', ok: false, detail: data.error ?? '점검 실패' }] };
    return data;
  } catch (e) {
    return {
      ok: false, mode: 'unconfigured', isAdmin: false, cash: 0, allCatalogKrw: 0,
      steps: [{ name: '네트워크 오류', ok: false, detail: (e as Error).message || '결제 서버와 통신할 수 없어요.' }],
      error: (e as Error).message,
    };
  }
}
