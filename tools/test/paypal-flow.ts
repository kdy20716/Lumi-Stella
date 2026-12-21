// PayPal 실결제 흐름 검증 (가짜 PayPal API · 실제 돈/네트워크 없음): npx tsx tools/test/paypal-flow.ts
//  1. 주문 생성 → 승인 복귀(/pg-success) → 서버 capture → 캐쉬 지급
//  2. 복귀 페이지를 다시 열어도 두 번 지급되지 않음
//  3. 결제는 됐는데 지급이 실패하면 주문을 지우지 않고, 다시 접속할 때 한 번만 지급
//  4. 이미 capture 된 주문(ORDER_ALREADY_CAPTURED)은 조회로 확인 후 지급
//  5. 금액이 다르면 지급하지 않음
//  6~10. 토스페이먼츠: 결제창 페이지 → 승인(confirm) → 지급, 중복 없음, 금액 조작 차단, 이미 승인된 결제, 취소
//  11. 카드 · 간편결제 끄기(기본) → 서버 차단
//  12~16. 토스 가상계좌: 계좌 발급 → 입금 웹훅(위조 차단) → 자동 지급 1회, 웹훅 없이 상태 조회로도 반영, 만료 시 취소
//  10b. 토스 결제 취소 · 부분 취소 웹훅(PAYMENT_STATUS_CHANGED) → 캐쉬 회수 1회, 위조 본문 무시
//  17~21. PayPal 웹훅: 서명 위조 차단 · 환불 시 캐쉬 회수 1회 · 부분 환불 · 이미 쓴 캐쉬는 신고함 · 창 닫힌 결제 지급
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

process.env.DEV_AUTH = '1';
process.env.PAYPAL_CLIENT_ID = 'test-client';
process.env.PAYPAL_CLIENT_SECRET = 'test-secret';
process.env.PAYPAL_ENV = 'sandbox';
process.env.PAYPAL_CURRENCY = 'USD';
process.env.TOSS_CLIENT_KEY = 'test_ck_fakeClientKey';
process.env.TOSS_SECRET_KEY = 'test_sk_fakeSecretKey';
process.env.TOSS_API_BASE = 'https://toss.fake';
// 카드 · 간편결제 흐름(6~10) 검증용으로 켜 둠. 실서버 기본값은 꺼짐
process.env.TOSS_CARD_ENABLED = '1';
process.env.PAYPAL_WEBHOOK_ID = 'WH-TEST';

const { MapInfo } = await import('../../shared/sim/MapInfo');
const { FarmSimulation } = await import('../../shared/sim/FarmSimulation');
const { MAP_IDS } = await import('../../shared/types');
const { BM_CASH_PACK_MAP, BM_PRODUCT_MAP } = await import('../../shared/bmShop');
const { handleShopHttp, retryCapturedOrders } = await import('../../server/payment');
import type { MapId, SaveData } from '../../shared/types';
import type { Storage, CashOrderStoreData } from '../../server/storage';
import type { TiledMap } from '../../shared/sim/MapInfo';

const MAPS = Object.fromEntries(
  MAP_IDS.map((id) => [id, new MapInfo(JSON.parse(readFileSync(`client/public/assets/maps/${id}.json`, 'utf8')) as TiledMap)]),
) as Record<MapId, InstanceType<typeof MapInfo>>;

// ── 메모리 저장소 ──
const saves = new Map<string, SaveData>();
let orderStore: CashOrderStoreData = { pending: {}, finished: {} };
const storage = {
  kind: 'memory',
  load: async (uid: string) => saves.get(uid) ?? null,
  save: async (uid: string, d: SaveData) => { saves.set(uid, structuredClone(d)); },
  loadWorld: async () => null, saveWorld: async () => {},
  bans: async () => ({}), ban: async () => {}, unban: async () => {},
  reports: async () => [], addReport: async () => {}, resolveReport: async () => {},
  loadCashOrders: async () => structuredClone(orderStore),
  saveCashOrders: async (d: CashOrderStoreData) => { orderStore = structuredClone(d); },
} as unknown as Storage;

// ── 가짜 PayPal API ──
type PpOrder = { id: string; value: string; currency: string; captured: boolean; capturedValue?: string };
const ppOrders = new Map<string, PpOrder>();
let captureCalls = 0;
let tamperAmount = false;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.startsWith('https://toss.fake')) return fakeToss(url, init, json);
  if (!url.startsWith('https://api-m.sandbox.paypal.com')) return realFetch(input, init);
  if (url.endsWith('/v1/oauth2/token')) return json(200, { access_token: 'tok', expires_in: 3600 });
  if (url.endsWith('/v1/notifications/verify-webhook-signature')) {
    const b = JSON.parse(String(init?.body));
    // 진짜 알림 = 서명 'good' + 우리 웹훅 ID
    return json(200, { verification_status: b.transmission_sig === 'good' && b.webhook_id === 'WH-TEST' ? 'SUCCESS' : 'FAILURE' });
  }
  if (url.endsWith('/v2/checkout/orders') && init?.method === 'POST') {
    const body = JSON.parse(String(init.body));
    const id = `PP${ppOrders.size + 1}`;
    const amt = body.purchase_units[0].amount;
    ppOrders.set(id, { id, value: amt.value, currency: amt.currency_code, captured: false });
    return json(201, { id, status: 'CREATED', links: [{ rel: 'approve', href: `https://www.sandbox.paypal.com/checkoutnow?token=${id}` }] });
  }
  const m = url.match(/\/v2\/checkout\/orders\/([^/]+)(\/capture)?$/);
  if (m) {
    const o = ppOrders.get(decodeURIComponent(m[1]))!;
    const done = () => ({ id: o.id, status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: `CAP-${o.id}`, status: 'COMPLETED', amount: { currency_code: o.currency, value: o.capturedValue } }] } }] });
    if (m[2]) {
      captureCalls++;
      if (o.captured) return json(422, { name: 'UNPROCESSABLE_ENTITY', details: [{ issue: 'ORDER_ALREADY_CAPTURED' }] });
      o.captured = true;
      o.capturedValue = tamperAmount ? '0.01' : o.value;
      return json(201, done());
    }
    return json(200, o.captured ? done() : { id: o.id, status: 'APPROVED' });
  }
  return json(404, {});
}) as typeof fetch;

// ── 가짜 토스페이먼츠 API ──
type TossPay = { paymentKey: string; orderId: string; totalAmount: number; status: string; currency: string; secret?: string; virtualAccount?: Record<string, unknown>; cancels?: { cancelAmount: number; transactionKey: string; cancelStatus: string }[] };
/** 가상계좌로 만든 주문번호 (승인하면 입금 대기 상태로 응답) */
const vbankOrderIds = new Set<string>();
const tossPays = new Map<string, TossPay>();
let tossConfirmCalls = 0;
function fakeToss(url: string, init: RequestInit | undefined, json: (s: number, b: unknown) => Response): Response {
  const auth = String((init?.headers as Record<string, string>)?.Authorization ?? '');
  assert.equal(auth, `Basic ${Buffer.from(`${process.env.TOSS_SECRET_KEY}:`).toString('base64')}`, '시크릿 키로 Basic 인증');
  if (url.endsWith('/v1/payments/confirm')) {
    tossConfirmCalls++;
    assert.ok((init?.headers as Record<string, string>)['Idempotency-Key'], '멱등 키 포함');
    const b = JSON.parse(String(init?.body)) as { paymentKey: string; orderId: string; amount: number };
    if (tossPays.has(b.paymentKey)) return json(400, { code: 'ALREADY_PROCESSED_PAYMENT', message: '이미 처리된 결제 입니다.' });
    const pay: TossPay = vbankOrderIds.has(b.orderId)
      ? { paymentKey: b.paymentKey, orderId: b.orderId, totalAmount: b.amount, status: 'WAITING_FOR_DEPOSIT', currency: 'KRW', secret: `sec_${b.orderId}`,
          virtualAccount: { accountNumber: '12345678901234', bankCode: '20', customerName: '루미스텔라', dueDate: '2026-12-10T12:00:00+09:00', expired: false } }
      : { paymentKey: b.paymentKey, orderId: b.orderId, totalAmount: b.amount, status: 'DONE', currency: 'KRW' };
    tossPays.set(b.paymentKey, pay);
    return json(200, pay);
  }
  const m = url.match(/\/v1\/payments\/([^/]+)$/);
  if (m) {
    const pay = tossPays.get(decodeURIComponent(m[1]));
    return pay ? json(200, pay) : json(404, { code: 'NOT_FOUND_PAYMENT' });
  }
  return json(404, {});
}

const sim = new FarmSimulation(MAPS);
const server = createServer((req, res) => { void handleShopHttp(req, res, sim, storage); });
await new Promise<void>((r) => server.listen(0, r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const log = (msg: string) => console.log(`✓ ${msg}`);

async function order(user: string, packId: string, provider: 'paypal' | 'toss' = 'paypal') {
  const r = await realFetch(`${base}/api/shop/cash-orders`, { method: 'POST', headers: { 'x-dev-user': user, 'Content-Type': 'application/json' }, body: JSON.stringify({ packId, provider }) });
  const d = (await r.json()) as { ok?: boolean; orderId: string; paypalOrderId: string; checkoutUrl: string; error?: string };
  assert.equal(r.status, 200, d.error);
  return d;
}
const back = (o: { orderId: string; paypalOrderId: string }) =>
  realFetch(`${base}/pg-success?orderId=${o.orderId}&token=${o.paypalOrderId}`).then(async (r) => ({ status: r.status, html: await r.text() }));

try {
  const pack = BM_CASH_PACK_MAP.cash_5000;

  // 1. 정상 결제
  const a = sim.addPlayer('dev-alice', '앨리스', 'f1');
  const cash0 = a.cash ?? 0;
  const o1 = await order('alice', 'cash_5000');
  assert.match(o1.checkoutUrl, /^https:\/\/www\.sandbox\.paypal\.com\/checkoutnow/);
  const r1 = await back(o1);
  assert.equal(r1.status, 200);
  assert.equal(a.cash, cash0 + pack.totalCash);
  log(`정상 결제: capture 후 +${pack.totalCash} 캐쉬 지급`);

  // 2. 복귀 페이지 재방문 → 중복 지급 없음
  await back(o1);
  await back(o1);
  assert.equal(a.cash, cash0 + pack.totalCash);
  log('복귀 페이지를 다시 열어도 중복 지급 없음');

  // 3. 결제 완료 후 지급 실패(접속 끊김 + 저장 데이터 없음) → 주문 보존 → 재접속 시 1회 지급
  const b = sim.addPlayer('dev-bob', '밥', 'm1');
  const o2 = await order('bob', 'cash_5000');
  const bobSave = sim.exportSave(b.id)!;
  sim.removePlayer(b.id);
  const r2 = await back(o2);
  assert.equal(r2.status, 202, '지급 지연 안내');
  assert.ok(!r2.html.includes('postMessage'), '지연 페이지는 게임에 실패를 알리지 않음');
  assert.equal(orderStore.pending[o2.orderId]?.captured, true, 'capture 된 주문이 저장소에 보존됨');
  const b2 = sim.addPlayer('dev-bob', '밥', 'm1', bobSave);
  const before = b2.cash ?? 0;
  await retryCapturedOrders(b2.id, sim, storage);
  await retryCapturedOrders(b2.id, sim, storage);
  assert.equal(b2.cash, before + pack.totalCash);
  assert.equal(orderStore.finished[o2.orderId]?.status, 'paid');
  log('결제 후 지급 실패 → 주문 보존 → 재접속 시 한 번만 지급');

  // 4. 이미 capture 된 주문 (서버가 capture 응답을 잃은 경우)
  const o3 = await order('alice', 'cash_1500');
  ppOrders.get(o3.paypalOrderId)!.captured = true;
  ppOrders.get(o3.paypalOrderId)!.capturedValue = ppOrders.get(o3.paypalOrderId)!.value;
  const cashBefore3 = a.cash ?? 0;
  assert.equal((await back(o3)).status, 200);
  assert.equal(a.cash, cashBefore3 + BM_CASH_PACK_MAP.cash_1500.totalCash);
  log('ORDER_ALREADY_CAPTURED → 주문 조회로 확인 후 지급');

  // 5. 금액 위변조 → 지급 안 함
  tamperAmount = true;
  const o4 = await order('alice', 'cash_10000');
  const cashBefore4 = a.cash ?? 0;
  assert.equal((await back(o4)).status, 400);
  assert.equal(a.cash, cashBefore4);
  tamperAmount = false;
  log('결제 금액이 주문과 다르면 지급하지 않음');

  console.log(`\n🎉 PayPal 결제 흐름 검증 통과 (capture 호출 ${captureCalls}회)`);

  // PayPal Live 키 칸: 안내 문구 · 한쪽만 있으면 그대로 sandbox, 둘 다 붙여 넣으면 live
  const ppEnv = async () => ((await (await realFetch(`${base}/api/shop/config`)).json()) as { paypalEnv: string }).paypalEnv;
  // 실제 키처럼 소문자 s · 하이픈 · 밑줄이 섞인 값
  process.env.PAYPAL_LIVE_CLIENT_ID = 'Absdefs-sbToXsmKs_sss0123456789sabcdefs';
  process.env.PAYPAL_LIVE_CLIENT_SECRET = '여기에 붙여 넣기';
  assert.equal(await ppEnv(), 'sandbox');
  process.env.PAYPAL_LIVE_CLIENT_SECRET = 'EFsecret-ssKey_sss0123456789\nsecondLine';
  assert.equal(await ppEnv(), 'sandbox', '중간에 줄바꿈이 섞인 키는 무시');
  process.env.PAYPAL_LIVE_CLIENT_SECRET = 'EFsecret-ssKey_sss0123456789secondLines';
  assert.equal(await ppEnv(), 'live');
  delete process.env.PAYPAL_LIVE_CLIENT_ID;
  delete process.env.PAYPAL_LIVE_CLIENT_SECRET;
  log('PayPal Live 키 두 개를 모두 넣으면 자동으로 실결제(live) 전환');

  // ── 토스페이먼츠 ──
  const getCfg = async () => ((await (await realFetch(`${base}/api/shop/config`)).json()) as { toss?: { enabled: boolean; env: string; ready: boolean; card?: boolean } }).toss;
  assert.deepEqual(await getCfg(), { enabled: true, env: 'test', ready: false, card: true });

  // 테스트 키(돈 없이 캐쉬 지급)로는 일반 유저 결제를 서버가 막음 → 화면에는 '준비 중'
  const blocked = await realFetch(`${base}/api/shop/cash-orders`, { method: 'POST', headers: { 'x-dev-user': 'alice', 'Content-Type': 'application/json' }, body: JSON.stringify({ packId: 'cash_5000', provider: 'toss' }) });
  assert.equal(blocked.status, 403);
  assert.equal(((await blocked.json()) as { code?: string }).code, 'TOSS_PREPARING');
  log('토스 테스트 키: 일반 유저 결제 요청은 서버가 차단 (준비 중)');

  // 정식(live) 키로 바뀌면 모든 유저에게 열림
  process.env.TOSS_CLIENT_KEY = 'live_ck_fakeClientKey';
  process.env.TOSS_SECRET_KEY = 'live_sk_fakeSecretKey';
  assert.deepEqual(await getCfg(), { enabled: true, env: 'live', ready: true, card: true });
  const tossBack = (orderId: string, paymentKey: string, amount: number) =>
    realFetch(`${base}/pg-toss-success?orderId=${orderId}&paymentKey=${paymentKey}&amount=${amount}`).then(async (r) => ({ status: r.status, html: await r.text() }));

  // 6. 정상 결제
  const t1 = await order('alice', 'cash_5000', 'toss');
  assert.match(t1.checkoutUrl, /\/pg-toss-checkout\?orderId=ts_/);
  const page = await (await realFetch(t1.checkoutUrl.replace(/^https?:\/\/[^/]+/, base))).text();
  assert.ok(page.includes('live_ck_fakeClientKey') && page.includes('js.tosspayments.com/v2/standard'), '결제창 페이지에 클라이언트 키 · SDK');
  assert.ok(!page.includes('live_sk_fakeSecretKey'), '시크릿 키는 브라우저로 나가지 않음');
  assert.ok(page.includes('"method":"CARD"'), '기본은 카드 · 간편결제');
  assert.ok(page.includes(`"value":${pack.priceKrw}`), '서버가 정한 원화 금액');
  const tc0 = a.cash ?? 0;
  const tr1 = await tossBack(t1.orderId, 'tpk_1', pack.priceKrw);
  assert.equal(tr1.status, 200, tr1.html.slice(0, 300));
  assert.equal(a.cash, tc0 + pack.totalCash);
  assert.equal(orderStore.finished[t1.orderId]?.provider, 'toss:live');
  log(`토스 정상 결제: 승인 후 +${pack.totalCash} 캐쉬 지급`);

  // 7. 복귀 페이지 재방문 → 중복 지급 · 중복 승인 없음
  const callsAfter1 = tossConfirmCalls;
  await tossBack(t1.orderId, 'tpk_1', pack.priceKrw);
  assert.equal(a.cash, tc0 + pack.totalCash);
  assert.equal(tossConfirmCalls, callsAfter1);
  log('토스 복귀 페이지를 다시 열어도 중복 승인 · 지급 없음');

  // 8. 복귀 주소 금액 조작 → 승인 요청 자체를 안 함
  const t2 = await order('alice', 'cash_10000', 'toss');
  const tc2 = a.cash ?? 0;
  assert.equal((await tossBack(t2.orderId, 'tpk_2', 100)).status, 400);
  assert.equal(a.cash, tc2);
  assert.equal(tossConfirmCalls, callsAfter1);
  log('토스 복귀 금액이 주문과 다르면 승인하지 않음');

  // 9. 이미 승인된 결제 (서버가 승인 응답을 잃은 경우) → 조회로 확인 후 지급
  tossPays.set('tpk_3', { paymentKey: 'tpk_3', orderId: t2.orderId, totalAmount: BM_CASH_PACK_MAP.cash_10000.priceKrw, status: 'DONE', currency: 'KRW' });
  assert.equal((await tossBack(t2.orderId, 'tpk_3', BM_CASH_PACK_MAP.cash_10000.priceKrw)).status, 200);
  assert.equal(a.cash, tc2 + BM_CASH_PACK_MAP.cash_10000.totalCash);
  log('토스 ALREADY_PROCESSED_PAYMENT → 결제 조회로 확인 후 지급');

  // 10. 결제창에서 취소 → 주문 실패 처리, 이후 성공 복귀로도 지급 안 됨
  const t3 = await order('alice', 'cash_1500', 'toss');
  const tc3 = a.cash ?? 0;
  assert.equal((await realFetch(`${base}/pg-toss-fail?orderId=${t3.orderId}&code=PAY_PROCESS_CANCELED&message=x`)).status, 200);
  assert.equal(orderStore.finished[t3.orderId]?.status, 'failed');
  assert.equal((await tossBack(t3.orderId, 'tpk_4', BM_CASH_PACK_MAP.cash_1500.priceKrw)).status, 400);
  assert.equal(a.cash, tc3);
  log('토스 결제 취소 → 실패 처리, 지급 없음');

  // 10b. 지급 끝난 토스 결제가 취소 · 부분 취소됨 → PAYMENT_STATUS_CHANGED 웹훅으로 캐쉬 회수 (1회만, 토스 조회 결과 기준)
  const tossHook = (paymentKey: string, status: string) => realFetch(`${base}/api/shop/toss-webhook`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType: 'PAYMENT_STATUS_CHANGED', createdAt: '2026-12-21T00:00:00.000000', data: { paymentKey, orderId: t1.orderId, status } }),
  });
  const led1 = orderStore.ledger?.['toss:tpk_1'];
  assert.ok(led1 && led1.provider === 'toss' && led1.uid === 'dev-alice', '토스 결제도 장부에 기록');
  const tcA = a.cash ?? 0;
  assert.equal((await tossHook('tpk_1', 'CANCELED')).status, 200);
  assert.equal(a.cash, tcA, '토스에서는 아직 정상 결제 → 위조 웹훅으로는 회수 안 함');
  const tHalf = Math.round(pack.priceKrw / 2);
  tossPays.get('tpk_1')!.status = 'PARTIAL_CANCELED';
  tossPays.get('tpk_1')!.cancels = [{ cancelAmount: tHalf, transactionKey: 'tx_c1', cancelStatus: 'DONE' }];
  assert.equal((await tossHook('tpk_1', 'PARTIAL_CANCELED')).status, 200);
  await tossHook('tpk_1', 'PARTIAL_CANCELED');
  const tHalfCash = Math.round(led1!.cashAmount * (tHalf / pack.priceKrw));
  assert.equal(a.cash, tcA - tHalfCash, '부분 취소 → 비율만큼 1회 회수');
  tossPays.get('tpk_1')!.status = 'CANCELED';
  tossPays.get('tpk_1')!.cancels!.push({ cancelAmount: pack.priceKrw - tHalf, transactionKey: 'tx_c2', cancelStatus: 'DONE' });
  assert.equal((await tossHook('tpk_1', 'CANCELED')).status, 200);
  assert.equal(a.cash, tcA - led1!.cashAmount, '나머지 취소 → 남은 캐쉬 회수, 합계는 지급액까지만');
  assert.equal(orderStore.ledger?.['toss:tpk_1']?.revokedCash, led1!.cashAmount);
  log('토스 결제 취소 웹훅: 부분 · 전체 취소 회수 1회, 위조 본문 무시');


  console.log(`\n🎉 토스페이먼츠 결제 흐름 검증 통과 (승인 호출 ${tossConfirmCalls}회)`);

  const post = (b: string, path: string, user: string, body: unknown, admin = false) =>
    realFetch(`${b}${path}`, { method: 'POST', headers: { 'x-dev-user': user, 'Content-Type': 'application/json', ...(admin ? { 'x-test-admin': '1' } : {}) }, body: JSON.stringify(body) })
      .then(async (r) => ({ status: r.status, data: (await r.json()) as Record<string, unknown> }));
  const statusOf = async (orderId: string) =>
    (await (await realFetch(`${base}/api/shop/cash-order-status?orderId=${orderId}`, { headers: { 'x-dev-user': 'alice' } })).json()) as { status: string; vbank?: { bankName: string; accountNumber: string }; error?: string };
  const hook = (orderId: string, secret: string, status = 'DONE') => post(base, '/api/shop/toss-webhook', 'nobody', { orderId, secret, status, transactionKey: 'tx', createdAt: '2026-12-09T00:00:00.000000' });
  const vbankOrder = async (packId: string) => {
    const r = await post(base, '/api/shop/cash-orders', 'alice', { packId, provider: 'toss', tossMethod: 'VIRTUAL_ACCOUNT' });
    assert.equal(r.status, 200);
    vbankOrderIds.add(String(r.data.orderId));
    return { orderId: String(r.data.orderId), checkoutUrl: String(r.data.checkoutUrl) };
  };

  // ── 토스 가상계좌 ──
  // 11. 카드 · 간편결제 끄기 (실서버 기본) → 설정에 card:false, 직접 요청해도 차단
  delete process.env.TOSS_CARD_ENABLED;
  const ccfg = (await (await realFetch(`${base}/api/shop/config`)).json()) as { toss?: { card?: boolean } };
  assert.equal(ccfg.toss?.card, false);
  const cardTry = await post(base, '/api/shop/cash-orders', 'alice', { packId: 'cash_1500', provider: 'toss' });
  assert.equal(cardTry.status, 403);
  assert.equal(cardTry.data.code, 'TOSS_CARD_DISABLED');
  log('카드 · 간편결제 비활성화: 설정 card:false, 서버가 주문 차단');

  // 16. 가상계좌 결제창 페이지
  const v1 = await vbankOrder('cash_5000');
  const vpage = await (await realFetch(v1.checkoutUrl.replace(/^https?:\/\/[^/]+/, base))).text();
  assert.ok(vpage.includes('"method":"VIRTUAL_ACCOUNT"') && vpage.includes('"validHours":24'), '가상계좌 결제창');

  // 17. 발급(승인) → 입금 대기, 아직 지급 없음, 게임은 계좌 정보를 받음
  const vc0 = a.cash ?? 0;
  const iss = await tossBack(v1.orderId, 'vpk_1', pack.priceKrw);
  assert.equal(iss.status, 200);
  assert.ok(iss.html.includes('12345678901234') && iss.html.includes('입금 계좌가 발급됐어요'));
  const st1 = await statusOf(v1.orderId);
  assert.equal(st1.status, 'pending');
  assert.deepEqual(st1.vbank && { b: st1.vbank.bankName, n: st1.vbank.accountNumber }, { b: '우리', n: '12345678901234' });
  assert.equal(a.cash, vc0);
  assert.equal((await tossBack(v1.orderId, 'vpk_1', pack.priceKrw)).status, 200, '복귀 페이지 새로고침도 안전');
  log('토스 가상계좌 발급 → 입금 대기, 계좌 정보 전달, 지급 없음');

  // 18. 위조 웹훅(secret 불일치) · 아직 입금 전 웹훅 → 지급 없음
  tossPays.get('vpk_1')!.status = 'DONE'; // 토스에서는 입금 완료지만…
  assert.equal((await hook(v1.orderId, 'forged')).data.ignored, true);
  assert.equal(a.cash, vc0);
  tossPays.get('vpk_1')!.status = 'WAITING_FOR_DEPOSIT';
  assert.equal((await hook(v1.orderId, `sec_${v1.orderId}`)).data.result, 'waiting');
  assert.equal(a.cash, vc0);
  log('가상계좌 웹훅: secret 위조 · 입금 전 알림으로는 지급 안 됨');

  // 19. 입금 완료 웹훅 → 자동 지급, 같은 웹훅이 또 와도 1회만
  tossPays.get('vpk_1')!.status = 'DONE';
  assert.equal((await hook(v1.orderId, `sec_${v1.orderId}`)).data.result, 'paid');
  assert.equal(a.cash, vc0 + pack.totalCash);
  assert.equal((await hook(v1.orderId, `sec_${v1.orderId}`)).data.ignored, true);
  assert.equal(a.cash, vc0 + pack.totalCash);
  assert.equal((await statusOf(v1.orderId)).status, 'paid');
  log(`가상계좌 입금 → 웹훅으로 +${pack.totalCash} 캐쉬 자동 지급 (1회)`);

  // 20. 웹훅이 안 와도 게임의 상태 조회로 입금 반영 / 입금 기한 만료 → 취소
  const v2 = await vbankOrder('cash_1500');
  await tossBack(v2.orderId, 'vpk_2', BM_CASH_PACK_MAP.cash_1500.priceKrw);
  const vc1 = a.cash ?? 0;
  tossPays.get('vpk_2')!.status = 'DONE';
  assert.equal((await statusOf(v2.orderId)).status, 'paid');
  assert.equal(a.cash, vc1 + BM_CASH_PACK_MAP.cash_1500.totalCash);
  const v3 = await vbankOrder('cash_1500');
  await tossBack(v3.orderId, 'vpk_3', BM_CASH_PACK_MAP.cash_1500.priceKrw);
  tossPays.get('vpk_3')!.virtualAccount!.expired = true;
  assert.equal((await hook(v3.orderId, `sec_${v3.orderId}`, 'WAITING_FOR_DEPOSIT')).data.result, 'failed');
  assert.equal((await statusOf(v3.orderId)).status, 'failed');
  assert.equal(a.cash, vc1 + BM_CASH_PACK_MAP.cash_1500.totalCash);
  log('웹훅 없이 상태 조회로도 입금 반영 · 기한 만료 시 주문 취소');
  console.log('\n🎉 토스 가상계좌 자동 지급 흐름 검증 통과');

  // ── PayPal 웹훅 ──
  const ppReports: { text: string }[] = [];
  (storage as unknown as { addReport: (r: { text: string }) => Promise<void> }).addReport = async (r) => { ppReports.push(r); };
  let evSeq = 0;
  const ppHook = (event: Record<string, unknown>, sig = 'good') => realFetch(`${base}/api/shop/paypal-webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'paypal-auth-algo': 'SHA256withRSA', 'paypal-cert-url': 'https://api.paypal.com/cert', 'paypal-transmission-id': `T${++evSeq}`, 'paypal-transmission-sig': sig, 'paypal-transmission-time': new Date().toISOString() },
    body: JSON.stringify({ id: `WH-EV-${evSeq}`, ...event }),
  });
  const refundEv = (capId: string, refundId: string, value: string) => ({ event_type: 'PAYMENT.CAPTURE.REFUNDED', resource: { id: refundId, status: 'COMPLETED', amount: { value, currency_code: 'USD' }, links: [{ rel: 'up', href: `https://api.paypal.com/v2/payments/captures/${capId}` }] } });

  // 17. 서명 위조 → 무시
  const w = sim.addPlayer('dev-wendy', '웬디', 'f1');
  const ow = await order('wendy', 'cash_5000');
  await back(ow);
  const capW = `CAP-${ow.paypalOrderId}`;
  const wCash = w.cash ?? 0;
  assert.equal((await ppHook(refundEv(capW, 'R-fake', pack.priceUsd.toFixed(2)), 'forged')).status, 400, '위조 서명 거부');
  assert.equal(w.cash, wCash, '위조 알림으로는 회수 안 됨');
  log('PayPal 웹훅: 서명 위조 알림 거부');

  // 18. 부분 환불(절반) → 절반 회수, 같은 알림 재전송 → 한 번만
  const half = (pack.priceUsd / 2).toFixed(2);
  assert.equal((await ppHook(refundEv(capW, 'R-1', half))).status, 200);
  const halfCash = Math.round(pack.totalCash * Number(half) / pack.priceUsd);
  assert.equal(w.cash, wCash - halfCash, '부분 환불 비율만큼 회수');
  await ppHook(refundEv(capW, 'R-1', half));
  assert.equal(w.cash, wCash - halfCash, '같은 환불 알림은 한 번만');
  log(`PayPal 웹훅: 부분 환불 → ${halfCash} 캐쉬 회수 · 재전송 중복 없음`);

  // 19. 나머지 환불 → 남은 만큼만 회수 (지급량을 넘지 않음)
  await ppHook(refundEv(capW, 'R-2', pack.priceUsd.toFixed(2)));
  assert.equal(w.cash, wCash - pack.totalCash, '합계 회수는 지급한 캐쉬까지만');
  assert.equal(orderStore.ledger?.[capW]?.revokedCash, pack.totalCash);
  log('PayPal 웹훅: 전체 환불 누적 → 지급한 캐쉬까지만 회수');

  // 20. 이미 캐쉬를 써 버린 뒤 지불 거절(오프라인) → 남은 만큼 회수 · 신고함 기록
  const z = sim.addPlayer('dev-zed', '제드', 'm1');
  const oz = await order('zed', 'cash_5000');
  await back(oz);
  z.cash = 100;
  const zSave = sim.exportSave(z.id)!;
  sim.removePlayer(z.id);
  saves.set('dev-zed', structuredClone(zSave));
  const capZ = `CAP-${oz.paypalOrderId}`;
  assert.equal((await ppHook({ event_type: 'PAYMENT.CAPTURE.REVERSED', resource: { id: capZ, status: 'REVERSED', amount: { value: pack.priceUsd.toFixed(2), currency_code: 'USD' } } })).status, 200);
  assert.equal(saves.get('dev-zed')?.cash, 0, '오프라인 세이브에서 남은 캐쉬 회수');
  assert.equal(orderStore.ledger?.[capZ]?.unrecoveredCash, pack.totalCash - 100);
  assert.ok(ppReports.some((r) => r.text.includes('못 회수')), '못 회수한 캐쉬는 운영자 신고함에');
  log('PayPal 웹훅: 지불 거절 → 오프라인 세이브 회수 · 이미 쓴 캐쉬는 신고함 기록');

  // 21. 복귀 페이지 없이 창이 닫힌 결제 → CAPTURE.COMPLETED 알림으로 지급 (1회)
  const v = sim.addPlayer('dev-vic', '빅', 'm1');
  const ov = await order('vic', 'cash_1500');
  const ppv = ppOrders.get(ov.paypalOrderId)!;
  ppv.captured = true; ppv.capturedValue = ppv.value;
  const vCash = v.cash ?? 0;
  const doneEv = { event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: `CAP-${ppv.id}`, status: 'COMPLETED', amount: { value: ppv.value, currency_code: 'USD' }, supplementary_data: { related_ids: { order_id: ppv.id } } } };
  assert.equal((await ppHook(doneEv)).status, 200);
  await ppHook(doneEv);
  assert.equal(v.cash, vCash + BM_CASH_PACK_MAP.cash_1500.totalCash, '창 닫힌 결제도 웹훅으로 한 번 지급');
  log('PayPal 웹훅: 복귀 없이 끝난 결제 → 결제 완료 알림으로 1회 지급');

  console.log('\n🎉 PayPal 웹훅(환불 · 지불 거절 · 결제 완료) 검증 통과');



  // 22. 스타일 공방 묶음 구매: 전부 검증한 뒤에만 차감 · 보유 파츠 · 일반 상품 섞기 · 캐쉬 부족은 아무것도 안 줌
  const st = sim.addPlayer('dev-sty', '스타', 'f1');
  st.story = 5;
  const buyStyle = (ids: string[]) => realFetch(`${base}/api/shop/cash-buy`, { method: 'POST', headers: { 'x-dev-user': 'sty', 'Content-Type': 'application/json' }, body: JSON.stringify({ productIds: ids }) })
    .then(async (r) => ({ status: r.status, body: (await r.json()) as { ok?: boolean; error?: string; cashRemaining?: number } }));
  const set = ['st_face_pretty', 'st_hair_twin', 'st_top_blouse'];
  const setCost = set.reduce((s, id) => s + BM_PRODUCT_MAP[id].priceKrw, 0);
  st.cash = setCost - 1;
  assert.equal((await buyStyle(set)).status, 400, '캐쉬 부족');
  assert.equal((st.ownedOutfits ?? []).length, 0, '캐쉬 부족이면 하나도 안 줌');
  assert.equal(st.cash, setCost - 1, '캐쉬 부족이면 차감 없음');
  st.cash = setCost + 500;
  assert.equal((await buyStyle([...set, 'bm_starlight'])).status, 404, '스타일 파츠가 아닌 상품은 묶음 불가');
  const okBuy = await buyStyle(set);
  assert.equal(okBuy.status, 200, okBuy.body.error);
  assert.equal(st.cash, 500, '합계만큼 정확히 차감');
  assert.deepEqual([...(st.ownedOutfits ?? [])].sort(), [...set].sort());
  st.cash = 99999;
  assert.equal((await buyStyle(['st_face_pretty', 'st_hat_ribbon'])).status, 409, '이미 산 파츠가 섞이면 거부');
  assert.equal(st.cash, 99999, '거부되면 차감 없음');
  log('스타일 공방 묶음 구매: 합계 검증 · 중복 · 타 상품 차단');
} finally {
  server.close();
}
