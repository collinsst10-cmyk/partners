// 계약금 결제 서버 함수(pay) 테스트: 승인·실패·취소·환불·금액 위조·동시 결제. 모의 결제사(5597)만 부른다(실제 결제 없음)
// 실행: functions 폴더에서 npm ci 후, 에뮬레이터(firestore) 안에서 FS_PORT=<포트> node tests/pay-server.test.mjs
import assert from 'node:assert';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), MOCK = 5597 + (+process.env.PORT_SHIFT || 0);
Object.assign(process.env, { FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-partners', FIRESTORE_EMULATOR_HOST: `127.0.0.1:${process.env.FS_PORT || 8080}`, PAY_MOCK_URL: `http://127.0.0.1:${MOCK}` });
const SK = 'test_gsk_mock_only_000000', calls = [];
// 모의 토스페이먼츠: paymentKey가 fail로 시작하면 카드사 거절
const mock = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
  const j = b ? JSON.parse(b) : {}, out = (s, x) => { r.statusCode = s; r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); };
  calls.push({ url: q.url, body: j, idem: q.headers['idempotency-key'] });
  if (q.headers.authorization !== 'Basic ' + Buffer.from(SK + ':').toString('base64')) return out(401, { code: 'UNAUTHORIZED_KEY', message: '인증되지 않은 키' });
  if (q.url === '/v1/payments/confirm') return j.paymentKey.startsWith('fail') ? out(400, { code: 'REJECT_CARD_COMPANY', message: '카드사에서 승인을 거절했어요.' })
    : out(200, { status: 'DONE', orderId: j.orderId, paymentKey: j.paymentKey, totalAmount: j.amount, method: '간편결제', easyPay: { provider: '토스페이' }, approvedAt: '2026-12-12T10:00:00+09:00', receipt: { url: 'https://example.test/r' } });
  if (/^\/v1\/payments\/[^/]+\/cancel$/.test(q.url)) return out(200, { status: 'CANCELED' });
  out(404, { code: 'NOT_FOUND', message: '없음' });
}); }).listen(MOCK, '127.0.0.1');
const { pay } = await import(pathToFileURL(path.join(root, 'functions/index.js')));
const { createRequire } = await import('node:module');
const { getFirestore } = await import(pathToFileURL(createRequire(path.join(root, 'functions/package.json')).resolve('firebase-admin/firestore')));
const db = getFirestore();
let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.message); } };
const auth = uid => ({ uid, token: { email: `${uid}@partners.test`, firebase: { sign_in_provider: 'password' } } });
const call = (data, a) => pay.run({ data, auth: a, rawRequest: {} });
const code = async (p, c) => assert.equal(await p.then(() => 'none', e => e.code), c);
const car = (id, x = {}) => db.doc(`vehicles/${id}`).set({ published: true, status: 'available', isTest: false, deletedAt: null, stage: 'complete', rev: 3, year: 2023, model: 'Model Y', trim: 'Long Range', stockNo: 'P-' + id.slice(-3), price: 4500, ...x });
const who = { name: '홍길동', phone: '010-1234-5678', sid: 'sidtest01' };
const get = async p => (await db.doc(p).get()).data();

await Promise.all([db.doc('users/boss').set({ role: 'admin', active: true }), car('caraaa111'), car('carbbb222'), car('carccc333'), car('cardraft1', { published: false }), db.doc('featuredVehicles/caraaa111').set({ active: true })]);

console.log('[설정·키]');
await t('기본은 꺼짐(결제 단계 안 보임)', async () => { const r = await call({ action: 'info', vehicleId: 'caraaa111' }); assert.equal(r.enabled, false); assert.equal(r.amount, 1000000); assert.ok(r.clientKey.startsWith('test_gck_')); });
await t('고객은 키·내역·환불 불가', async () => { for (const a of ['setKey', 'status', 'list', 'refund']) await code(call({ action: a, key: SK, orderId: 'x' }), 'permission-denied'); });
await t('실키(live_)는 등록 거절, 테스트 키만', async () => { await code(call({ action: 'setKey', key: 'live_gsk_abcdefgh123' }, auth('boss')), 'invalid-argument'); await call({ action: 'setKey', key: SK }, auth('boss')); const s = await call({ action: 'status' }, auth('boss')); assert.equal(s.hasKey, true); assert.ok(!JSON.stringify(s).includes(SK)); });
await t('켜기 전에는 주문을 만들지 않음', async () => { await code(call({ action: 'prepare', vehicleId: 'caraaa111', ...who }), 'failed-precondition'); });
await db.doc('appSettings/payment').set({ enabled: true, deposit: 50, refundText: '' });
await t('켜면 금액은 관리자 설정값(50만원)', async () => { const r = await call({ action: 'info', vehicleId: 'caraaa111' }); assert.equal(r.enabled, true); assert.equal(r.amount, 500000); assert.equal(r.open, true); });

console.log('[주문·승인]');
let A;
await t('주문: 서버가 번호·금액을 만든다, 잘못된 연락처·비공개 차량은 거절', async () => {
  await code(call({ action: 'prepare', vehicleId: 'caraaa111', ...who, phone: '12' }), 'invalid-argument');
  await code(call({ action: 'prepare', vehicleId: 'cardraft1', ...who }), 'failed-precondition');
  A = await call({ action: 'prepare', vehicleId: 'caraaa111', ...who, amount: 1 }); assert.match(A.orderId, /^pt/); assert.equal(A.amount, 500000);
  const p = await get(`payments/${A.orderId}`); assert.equal(p.status, 'ready'); assert.equal(p.amount, 500000); assert.equal(p.phone, '01012345678');
});
await t('금액을 바꿔 보내면 결제사에 승인 요청하지 않음', async () => {
  const B = await call({ action: 'prepare', vehicleId: 'carbbb222', ...who }), h = calls.length;
  await code(call({ action: 'confirm', orderId: B.orderId, paymentKey: 'pk_tamper01', amount: 1000 }), 'failed-precondition');
  assert.equal(calls.length, h); assert.equal((await get(`payments/${B.orderId}`)).status, 'failed'); assert.equal((await get('vehicles/carbbb222')).status, 'available');
});
let A2;
await t('같은 차를 다른 손님도 주문(승인 전)', async () => { A2 = await call({ action: 'prepare', vehicleId: 'caraaa111', name: '김철수', phone: '01099998888', sid: 'sidtest02' }); });
await t('승인 성공 → 결제 기록, 차량 계약 진행 중, 추천 내림, 업무 앱 새 문의', async () => {
  const r = await call({ action: 'confirm', orderId: A.orderId, paymentKey: 'pk_ok_0001', amount: 500000 });
  assert.equal(r.status, 'paid'); assert.equal(r.method, '간편결제 · 토스페이'); assert.equal(r.test, true);
  const c = calls.at(-1); assert.equal(c.url, '/v1/payments/confirm'); assert.equal(c.body.amount, 500000); assert.equal(c.idem, `cf-${A.orderId}`);
  const p = await get(`payments/${A.orderId}`), v = await get('vehicles/caraaa111'); assert.equal(p.status, 'paid'); assert.equal(v.status, 'contract'); assert.equal(v.rev, 4);
  assert.equal((await get('featuredVehicles/caraaa111')).active, false); assert.equal((await db.doc('payLocks/caraaa111').get()).exists, false);
  const l = await get(`leads/${p.leadRef}`); assert.equal(l.origin, 'pay'); assert.equal(l.status, 'new'); assert.equal(l.vehicleId, 'caraaa111'); assert.match(l.message, /계약금 50만원/);
  const h = (await db.collection('vehicleStatusHistory').where('vehicleId', '==', 'caraaa111').get()).docs.map(d => d.data()); assert.equal(h.length, 1); assert.equal(h[0].to, 'contract');
});
await t('같은 승인을 다시 보내도 한 번만(결제사 재호출 없음)', async () => { const h = calls.length; const r = await call({ action: 'confirm', orderId: A.orderId, paymentKey: 'pk_ok_0001', amount: 500000 }); assert.equal(r.status, 'paid'); assert.equal(calls.length, h); });
await t('먼저 결제된 차는 다른 손님 승인 막음(결제사 호출 없음), 새 주문도 막음', async () => {
  const h = calls.length; const e = await call({ action: 'confirm', orderId: A2.orderId, paymentKey: 'pk_ok_0002', amount: 500000 }).catch(x => x);
  assert.equal(e.code, 'failed-precondition'); assert.equal(e.details.code, 'taken'); assert.equal(calls.length, h);
  await code(call({ action: 'prepare', vehicleId: 'caraaa111', ...who }), 'failed-precondition');
  assert.equal((await call({ action: 'info', vehicleId: 'caraaa111' })).open, false);
});

console.log('[실패·취소]');
await t('카드사 거절 → 실패 기록, 차량 그대로, 잠금 풀림', async () => {
  const C = await call({ action: 'prepare', vehicleId: 'carccc333', ...who });
  const e = await call({ action: 'confirm', orderId: C.orderId, paymentKey: 'fail_card01', amount: 500000 }).catch(x => x);
  assert.equal(e.code, 'failed-precondition'); assert.match(e.message, /거절/);
  const p = await get(`payments/${C.orderId}`); assert.equal(p.status, 'failed'); assert.equal(p.failCode, 'REJECT_CARD_COMPANY');
  assert.equal((await get('vehicles/carccc333')).status, 'available'); assert.equal((await db.doc('payLocks/carccc333').get()).exists, false);
});
await t('결제창에서 고객 취소 → 취소 기록', async () => {
  const C = await call({ action: 'prepare', vehicleId: 'carccc333', ...who });
  assert.equal((await call({ action: 'abort', orderId: C.orderId, code: 'PAY_PROCESS_CANCELED', message: '취소' })).status, 'canceled');
  assert.equal((await get(`payments/${C.orderId}`)).status, 'canceled');
  await code(call({ action: 'confirm', orderId: C.orderId, paymentKey: 'pk_ok_late', amount: 500000 }), 'failed-precondition');
});

console.log('[매물별 계약금]');
await t('매물에 계약금(30만원)을 넣으면 그 금액, 비우면 기본값', async () => {
  await car('cardep030', { deposit: 30 }); await car('cardepnul', { deposit: null });
  const a = await call({ action: 'info', vehicleId: 'cardep030' }), b = await call({ action: 'info', vehicleId: 'cardepnul' });
  assert.equal(a.deposit, 30); assert.equal(a.amount, 300000); assert.equal(b.deposit, 50); assert.equal(b.amount, 500000);
  const o = await call({ action: 'prepare', vehicleId: 'cardep030', ...who, sid: 'sidtest03' }); assert.equal(o.amount, 300000);
  const p = await get(`payments/${o.orderId}`); assert.equal(p.deposit, 30); assert.equal(p.amount, 300000);
});

console.log('[환불]');
await t('관리자 환불 → 결제 취소 요청, 환불 기록, 차량 다시 판매 중, 문의에 기록', async () => {
  const r = await call({ action: 'refund', orderId: A.orderId, reason: '실차 확인 후 취소', reopen: true }, auth('boss')); assert.equal(r.status, 'refunded');
  const c = calls.at(-1); assert.equal(c.url, '/v1/payments/pk_ok_0001/cancel'); assert.equal(c.body.cancelReason, '실차 확인 후 취소'); assert.equal(c.idem, `rf-${A.orderId}`);
  const p = await get(`payments/${A.orderId}`); assert.equal(p.status, 'refunded'); assert.equal(p.refund.by, 'boss@partners.test');
  assert.equal((await get('vehicles/caraaa111')).status, 'available'); assert.match((await get(`leads/${p.leadRef}`)).log[0].text, /환불/);
});
await t('환불은 한 번만, 결제 전 주문은 환불 불가', async () => { const h = calls.length; assert.equal((await call({ action: 'refund', orderId: A.orderId }, auth('boss'))).status, 'refunded'); assert.equal(calls.length, h); await code(call({ action: 'refund', orderId: A2.orderId }, auth('boss')), 'failed-precondition'); });
await t('결제 내역(관리자): 상태가 보인다', async () => { const L = await call({ action: 'list' }, auth('boss')); assert.ok(L.items.length >= 5); assert.ok(L.items.some(x => x.status === 'refunded')); });

console.log(`\n${n}건 통과, ${bad}건 실패`);
mock.close(); process.exit(bad ? 1 : 0);
