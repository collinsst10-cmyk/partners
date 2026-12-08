// AI 서버 함수(ai) 권한·기록 테스트. 실제 functions/index.js를 에뮬레이터 Firestore와 모의 공급자로 실행한다(실제 AI 호출 없음)
// 실행: functions 폴더에서 npm ci 후, 에뮬레이터(auth, firestore) 안에서
//   FS_PORT=8080 node tests/ai-server.test.mjs   (emulators:exec 로 감싸 실행)
import assert from 'node:assert';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), MOCK = 5598 + (+process.env.PORT_SHIFT || 0);
Object.assign(process.env, { FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-partners', FIRESTORE_EMULATOR_HOST: `127.0.0.1:${process.env.FS_PORT || 8080}`, AI_MOCK_URL: `http://127.0.0.1:${MOCK}` });
let hits = 0;
const mock = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { hits++; const j = JSON.parse(b); r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ output_text: j.text?.format ? JSON.stringify({ items: JSON.parse(j.input[0].content[0].text.slice(5)).cars.map(c => ({ id: c.id, text: `모의 설명 ${c.name}` })) }) : `모의 응답(${j.model})`, usage: { input_tokens: 120, output_tokens: 40 }, status: 'completed' })); }); }).listen(MOCK, '127.0.0.1');
const { ai } = await import(pathToFileURL(path.join(root, 'functions/index.js')));
const { createRequire } = await import('node:module');
const { getFirestore } = await import(pathToFileURL(createRequire(path.join(root, 'functions/package.json')).resolve('firebase-admin/firestore')));
const db = getFirestore();
let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.message); } };
const KEY = 'sk-test_SECRET_key_000000001';
const auth = (uid, provider = 'password') => ({ uid, token: { email: `${uid}@partners.test`, firebase: { sign_in_provider: provider } } });
const call = (data, a, app) => ai.run({ data, auth: a, app, rawRequest: {} });
const code = async (p, c) => assert.equal(await p.then(() => 'none', e => e.code), c);

await Promise.all([
  db.doc('users/boss').set({ role: 'admin', active: true }), db.doc('users/off').set({ role: 'admin', active: false }), db.doc('users/staff').set({ role: 'staff', active: true }),
  db.doc('appSettings/ai').set({ enabled: true, provider: 'openai', model: 'test-mini', priceIn: 1, priceOut: 4, usdKrw: 1400, admin: { day: 3, monthWon: 1000, userDay: 3 }, customer: { enabled: true, day: 5, monthWon: 1000, sessionDay: 2 } }),
]);
const copy = { action: 'run', task: 'copy', data: { kind: 'detail', name: 'Model 3', price: '3,000만원', facts: ['2022년식'] } };

console.log('[권한]');
await t('비로그인 고객: 설정·키·사용량 거부', async () => { for (const a of ['status', 'setKey', 'removeKey', 'test']) await code(call({ action: a, provider: 'openai', key: KEY }), 'permission-denied'); });
await t('비로그인 고객: 관리자 작업 거부', async () => { await code(call(copy), 'permission-denied'); });
await t('익명 로그인·비활성 관리자·일반 직원은 고객으로 처리', async () => { for (const a of [auth('boss', 'anonymous'), auth('off'), auth('staff'), auth('nobody')]) { await code(call({ action: 'status' }, a), 'permission-denied'); await code(call(copy, a), 'permission-denied'); } });
await t('관리자: 키 없으면 준비 안 됨 안내(호출 없음)', async () => { await code(call(copy, auth('boss')), 'failed-precondition'); assert.equal(hits, 0); });
await t('관리자: 키 등록 → 상태에 등록됨, 키 원문은 응답·DB에 없음', async () => {
  await call({ action: 'setKey', provider: 'openai', key: KEY }, auth('boss')); const s = await call({ action: 'status' }, auth('boss'));
  assert.equal(s.providers.find(p => p.id === 'openai').hasKey, true); assert.equal(s.test, true);
  const dump = JSON.stringify([s, ...(await db.collection('aiQuota').get()).docs.map(d => d.data()), (await db.doc('appSettings/ai').get()).data()]); assert.ok(!dump.includes(KEY));
});

console.log('[호출과 기록]');
await t('관리자 문구: 모의 공급자 응답, 비용 정산, 서버가 사용 기록', async () => {
  const r = await call(copy, auth('boss')); assert.equal(r.text, '모의 응답(test-mini)'); assert.equal(hits, 1); assert.ok(r.cost > 0);
  const q = (await db.doc('aiQuota/admin').get()).data(); assert.equal(q.dayCount, 1); assert.equal(q.monthWon, r.cost); assert.deepEqual(q.held, {});
  const L = (await db.collection('aiUsageLogs').get()).docs.map(d => d.data()); assert.equal(L.length, 1); assert.equal(L[0].by, 'boss@partners.test'); assert.equal(L[0].budget, 'admin'); assert.ok(L[0].at);
});
await t('관리자 하루 한도(3회) 넘으면 거절, 고객 예산은 그대로', async () => { await call({ ...copy, data: { ...copy.data, name: 'a' } }, auth('boss')); await call({ ...copy, data: { ...copy.data, name: 'b' } }, auth('boss')); await code(call({ ...copy, data: { ...copy.data, name: 'c' } }, auth('boss')), 'resource-exhausted'); assert.equal(hits, 3); assert.equal((await db.doc('aiQuota/customer').get()).exists, false); });
await t('지원하지 않는 동작·작업은 거절', async () => { await code(call({ action: 'nope' }, auth('boss')), 'invalid-argument'); await code(call({ action: 'run', task: 'x' }, auth('boss')), 'invalid-argument'); await code(call({ action: 'run', task: 'x', sid: 'abcdefg' }), 'invalid-argument'); });
await t('AI가 꺼지면 바로 거절(호출 없음)', async () => { await db.doc('appSettings/ai').update({ enabled: false }); const h = hits; await code(call({ action: 'test' }, auth('boss')), 'failed-precondition'); assert.equal(hits, h); });

console.log('[고객 추천 설명]');
await t('고객 추천: 서버가 DB에서 판매 중 차량만 읽고 설명을 돌려줌, 세션 정보 없으면 거절', async () => {
  await db.doc('appSettings/ai').update({ enabled: true }); await Promise.all([db.doc('vehicles/ok1').set({ published: true, status: 'available', model: 'Model Y', trim: 'Long Range', year: 2023, km: 30000, price: 4200 }), db.doc('vehicles/hid1').set({ published: false, status: 'available', model: 'Model 3', price: 1 })]);
  const h = hits, r = await call({ action: 'run', task: 'recommend', sid: 'sess-rec-01', data: { cond: { budget: '4500' }, ids: ['hid1', 'ok1'] } });
  assert.deepEqual(r.text.items.map(x => x.id), ['ok1']); assert.equal(hits, h + 1); assert.equal(r.cost, undefined);
  await code(call({ action: 'run', task: 'recommend', data: { ids: ['ok1'] } }), 'invalid-argument');
});

mock.close(); console.log(`\n${n}건 통과, ${bad}건 실패`); process.exit(bad ? 1 : 0);
