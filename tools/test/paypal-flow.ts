// PayPal 실결제 흐름 검증 (가짜 PayPal API · 실제 돈/네트워크 없음): npx tsx tools/test/paypal-flow.ts
//  1. 주문 생성 → 승인 복귀(/pg-success) → 서버 capture → 캐쉬 지급
//  2. 복귀 페이지를 다시 열어도 두 번 지급되지 않음
//  3. 결제는 됐는데 지급이 실패하면 주문을 지우지 않고, 다시 접속할 때 한 번만 지급
//  4. 이미 capture 된 주문(ORDER_ALREADY_CAPTURED)은 조회로 확인 후 지급
//  5. 금액이 다르면 지급하지 않음
//  6~10. 토스페이먼츠: 결제창 페이지 → 승인(confirm) → 지급, 중복 없음, 금액 조작 차단, 이미 승인된 결제, 취소
//  16~20. 토스 가상계좌: 계좌 발급 → 입금 웹훅(위조 차단) → 자동 지급 1회, 웹훅 없이 상태 조회로도 반영, 만료 시 취소
//  11~15. 무통장 입금: 입금자명 필수 · 운영자만 목록/승인 · 승인 시 한 번만 지급 · 거절/취소 · 1인 대기 3건 제한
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
process.env.BANK_NAME = '테스트은행';
process.env.BANK_ACCOUNT = '000-0000-0000';
process.env.BANK_HOLDER = '테스트';

const { MapInfo } = await import('../../shared/sim/MapInfo');
const { FarmSimulation } = await import('../../shared/sim/FarmSimulation');
const { MAP_IDS } = await import('../../shared/types');
const { BM_CASH_PACK_MAP } = await import('../../shared/bmShop');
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
    const done = () => ({ id: o.id, status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ status: 'COMPLETED', amount: { currency_code: o.currency, value: o.capturedValue } }] } }] });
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
type TossPay = { paymentKey: string; orderId: string; totalAmount: number; status: string; currency: string; secret?: string; virtualAccount?: Record<string, unknown> };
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
// 운영자 화면 검증용 서버: x-test-admin 헤더가 있으면 관리자로 취급 (테스트 전용 훅)
const adminServer = createServer((req, res) => {
  void handleShopHttp(req, res, sim, storage, {
    resolveActor: async (r) => ({ uid: `dev-${String(r.headers['x-dev-user'] ?? 'op')}`, isAdmin: r.headers['x-test-admin'] === '1' }),
  });
});
await new Promise<void>((ok) => adminServer.listen(0, '127.0.0.1', ok));
const adminBase = `http://127.0.0.1:${(adminServer.address() as AddressInfo).port}`;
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
  process.env.PAYPAL_LIVE_CLIENT_ID = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
  process.env.PAYPAL_LIVE_CLIENT_SECRET = '여기에 붙여 넣기';
  assert.equal(await ppEnv(), 'sandbox');
  process.env.PAYPAL_LIVE_CLIENT_SECRET = 'EfGhIjKlMnOpQrStUvWxYz0123456789AbCd';
  assert.equal(await ppEnv(), 'live');
  delete process.env.PAYPAL_LIVE_CLIENT_ID;
  delete process.env.PAYPAL_LIVE_CLIENT_SECRET;
  log('PayPal Live 키 두 개를 모두 넣으면 자동으로 실결제(live) 전환');

  // ── 토스페이먼츠 ──
  const getCfg = async () => ((await (await realFetch(`${base}/api/shop/config`)).json()) as { toss?: { enabled: boolean; env: string; ready: boolean } }).toss;
  assert.deepEqual(await getCfg(), { enabled: true, env: 'test', ready: false });

  // 테스트 키(돈 없이 캐쉬 지급)로는 일반 유저 결제를 서버가 막음 → 화면에는 '준비 중'
  const blocked = await realFetch(`${base}/api/shop/cash-orders`, { method: 'POST', headers: { 'x-dev-user': 'alice', 'Content-Type': 'application/json' }, body: JSON.stringify({ packId: 'cash_5000', provider: 'toss' }) });
  assert.equal(blocked.status, 403);
  assert.equal(((await blocked.json()) as { code?: string }).code, 'TOSS_PREPARING');
  log('토스 테스트 키: 일반 유저 결제 요청은 서버가 차단 (준비 중)');

  // 정식(live) 키로 바뀌면 모든 유저에게 열림
  process.env.TOSS_CLIENT_KEY = 'live_ck_fakeClientKey';
  process.env.TOSS_SECRET_KEY = 'live_sk_fakeSecretKey';
  assert.deepEqual(await getCfg(), { enabled: true, env: 'live', ready: true });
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

  // ── 무통장 입금 ──
  const bcfg = (await (await realFetch(`${base}/api/shop/config`)).json()) as { bank?: { enabled: boolean } };
  assert.equal(bcfg.bank?.enabled, true);

  // 11. 입금자명 없으면 주문 불가, 있으면 계좌 안내
  assert.equal((await post(base, '/api/shop/cash-orders', 'alice', { packId: 'cash_5000', provider: 'bank' })).status, 400);
  const b1 = await post(base, '/api/shop/cash-orders', 'alice', { packId: 'cash_5000', provider: 'bank', depositor: '  앨<리>스  ' });
  assert.equal(b1.status, 200);
  assert.equal(b1.data.mode, 'bank');
  assert.equal(b1.data.depositor, '앨리스');
  assert.deepEqual(b1.data.bank, { bankName: '테스트은행', account: '000-0000-0000', holder: '테스트' });
  const bId = String(b1.data.orderId);
  log('무통장 주문: 입금자명 필수 · 계좌 안내 응답');

  // 12. 일반 유저는 입금 목록 조회 · 승인 불가
  assert.equal((await realFetch(`${base}/api/shop/admin/bank-orders`, { headers: { 'x-dev-user': 'alice' } })).status, 403);
  assert.equal((await post(base, '/api/shop/admin/bank-orders/approve', 'alice', { orderId: bId })).status, 403);
  assert.equal((await post(adminBase, '/api/shop/admin/bank-orders/approve', 'alice', { orderId: bId })).status, 403);
  log('일반 유저는 무통장 목록/승인 불가 (403)');

  // 13. 운영자 승인 → 한 번만 지급, 상태 paid
  const list = (await (await realFetch(`${adminBase}/api/shop/admin/bank-orders`, { headers: { 'x-test-admin': '1' } })).json()) as { orders: { orderId: string; depositor: string; amountKrw: number }[] };
  const row = list.orders.find((o) => o.orderId === bId);
  assert.ok(row && row.depositor === '앨리스' && row.amountKrw === pack.priceKrw);
  const bc0 = a.cash ?? 0;
  const ap = await post(adminBase, '/api/shop/admin/bank-orders/approve', 'op', { orderId: bId }, true);
  assert.equal(ap.status, 200);
  assert.equal(a.cash, bc0 + pack.totalCash);
  assert.equal((await post(adminBase, '/api/shop/admin/bank-orders/approve', 'op', { orderId: bId }, true)).status, 404);
  assert.equal(a.cash, bc0 + pack.totalCash);
  assert.equal(orderStore.finished[bId]?.status, 'paid');
  log(`운영자 입금 확인 → +${pack.totalCash} 캐쉬 1회 지급, 재승인 불가`);

  // 14. 거절 / 본인 취소 / 남의 주문 취소 불가
  const bk2 = await post(base, '/api/shop/cash-orders', 'alice', { packId: 'cash_1500', provider: 'bank', depositor: '앨리스' });
  const bk3 = await post(base, '/api/shop/cash-orders', 'alice', { packId: 'cash_1500', provider: 'bank', depositor: '앨리스' });
  assert.equal((await post(adminBase, '/api/shop/admin/bank-orders/reject', 'op', { orderId: bk2.data.orderId }, true)).status, 200);
  assert.equal(orderStore.finished[String(bk2.data.orderId)]?.status, 'failed');
  assert.equal((await post(base, '/api/shop/bank-cancel', 'bob', { orderId: bk3.data.orderId })).status, 404);
  assert.equal((await post(base, '/api/shop/bank-cancel', 'alice', { orderId: bk3.data.orderId })).status, 200);
  assert.equal(orderStore.finished[String(bk3.data.orderId)]?.status, 'failed');
  assert.equal(a.cash, bc0 + pack.totalCash);
  log('무통장 거절 · 본인 취소 → 실패 처리, 남의 주문은 취소 불가');

  // 15. 1인 입금 대기 3건 제한
  for (let i = 0; i < 3; i++) assert.equal((await post(base, '/api/shop/cash-orders', 'alice', { packId: 'cash_1500', provider: 'bank', depositor: '앨리스' })).status, 200);
  assert.equal((await post(base, '/api/shop/cash-orders', 'alice', { packId: 'cash_1500', provider: 'bank', depositor: '앨리스' })).status, 429);
  log('입금 대기 주문은 1인 3건까지');

  console.log('\n🎉 무통장 입금 흐름 검증 통과');
} finally {
  server.close();
  adminServer.close();
}
