// PayPal 실결제 흐름 검증 (가짜 PayPal API · 실제 돈/네트워크 없음): npx tsx tools/test/paypal-flow.ts
//  1. 주문 생성 → 승인 복귀(/pg-success) → 서버 capture → 캐쉬 지급
//  2. 복귀 페이지를 다시 열어도 두 번 지급되지 않음
//  3. 결제는 됐는데 지급이 실패하면 주문을 지우지 않고, 다시 접속할 때 한 번만 지급
//  4. 이미 capture 된 주문(ORDER_ALREADY_CAPTURED)은 조회로 확인 후 지급
//  5. 금액이 다르면 지급하지 않음
//  6~10. 토스페이먼츠: 결제창 페이지 → 승인(confirm) → 지급, 중복 없음, 금액 조작 차단, 이미 승인된 결제, 취소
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
type TossPay = { paymentKey: string; orderId: string; totalAmount: number; status: string; currency: string };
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
    const pay: TossPay = { paymentKey: b.paymentKey, orderId: b.orderId, totalAmount: b.amount, status: 'DONE', currency: 'KRW' };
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

} finally {
  server.close();
}
