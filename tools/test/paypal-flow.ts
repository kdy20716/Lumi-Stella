// PayPal 실결제 흐름 검증 (가짜 PayPal API · 실제 돈/네트워크 없음): npx tsx tools/test/paypal-flow.ts
//  1. 주문 생성 → 승인 복귀(/pg-success) → 서버 capture → 캐쉬 지급
//  2. 복귀 페이지를 다시 열어도 두 번 지급되지 않음
//  3. 결제는 됐는데 지급이 실패하면 주문을 지우지 않고, 다시 접속할 때 한 번만 지급
//  4. 이미 capture 된 주문(ORDER_ALREADY_CAPTURED)은 조회로 확인 후 지급
//  5. 금액이 다르면 지급하지 않음
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

process.env.DEV_AUTH = '1';
process.env.PAYPAL_CLIENT_ID = 'test-client';
process.env.PAYPAL_CLIENT_SECRET = 'test-secret';
process.env.PAYPAL_ENV = 'sandbox';
process.env.PAYPAL_CURRENCY = 'USD';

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
  if (!url.startsWith('https://api-m.sandbox.paypal.com')) return realFetch(input, init);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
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

const sim = new FarmSimulation(MAPS);
const server = createServer((req, res) => { void handleShopHttp(req, res, sim, storage); });
await new Promise<void>((r) => server.listen(0, r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const log = (msg: string) => console.log(`✓ ${msg}`);

async function order(user: string, packId: string) {
  const r = await realFetch(`${base}/api/shop/cash-orders`, { method: 'POST', headers: { 'x-dev-user': user, 'Content-Type': 'application/json' }, body: JSON.stringify({ packId }) });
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
} finally {
  server.close();
}
