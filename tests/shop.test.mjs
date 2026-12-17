// 제휴 매장 예약 서버 로직(v4.29): 링크 key 권한, 다른 매장 요청 차단, 확정·제안, 알림 대상. 에뮬레이터 불필요(메모리 DB)
// node tests/shop.test.mjs
import assert from 'node:assert/strict';
import { createShopService, shopView, shopPush } from '../functions/lib/shop-service.js';
import { pushFor } from '../functions/lib/notify.js';

const store = new Map(), sent = [];
const ref = p => ({
  id: p.split('/').pop(), path: p,
  get: async () => ({ exists: store.has(p), data: () => store.get(p) && { ...store.get(p) } }),
  update: async x => { const o = { ...store.get(p) }; for (const [k, v] of Object.entries(x)) v === 'DEL' ? delete o[k] : (o[k] = v); store.set(p, o); },
});
const db = {
  doc: ref,
  collection: c => { const q = { f: [], where(k, _op, v) { this.f.push([k, v]); return this; }, limit() { return this; },
    async get() { const docs = [...store].filter(([p, d]) => p.startsWith(c + '/') && p.split('/').length === 2 && this.f.every(([k, v]) => d[k] === v)).map(([p, d]) => ({ id: p.split('/')[1], ref: ref(p), data: () => ({ ...d }) })); return { empty: !docs.length, docs }; } };
    return { where: (...a) => ({ ...q, f: [] }).where.call(Object.assign(Object.create(q), { f: [] }), ...a) }; },
};
const FieldValue = { serverTimestamp: () => 'TS', delete: () => 'DEL' };
const messaging = { send: async m => { if (m.token === 'dead') throw Object.assign(new Error('x'), { code: 'messaging/registration-token-not-registered' }); sent.push(m); return 'id'; } };
const D = t => new Date(Date.parse('2026-12-17T00:00:00Z') + t * 864e5).toISOString().slice(0, 10);
const svc = createShopService({ db, FieldValue, messaging, site: 'https://x/', now: () => Date.parse('2026-12-17T03:00:00Z') });

const K1 = 'a'.repeat(24), K2 = 'b'.repeat(24);
store.set('memberCatalog/s1', { kind: 'shop', name: '매장1', area: '지역' });
store.set('memberCatalog/s2', { kind: 'shop', name: '매장2' });
store.set('shopAccess/s1', { key: K1 });
store.set('shopAccess/s2', { key: K2, token: 'dead' });
store.set('members/u1', { notify: true, pushToken: 'mtok' });
store.set('memberRequests/r1', { uid: 'u1', kind: 'tire', shopId: 's1', shopName: '매장1', date: D(2), time: '14:00', name: '김', phone: '01012345678', carName: 'Model Y', status: 'new' });
store.set('memberRequests/r2', { uid: 'u1', kind: 'care', shopId: 's2', date: D(3), time: '10:00', status: 'new' });
store.set('memberRequests/r3', { uid: 'u1', kind: 'care', shopId: 's1', date: D(-20), time: '10:00', status: 'done' });

// key 형식·없는 key
await assert.rejects(svc.run('view', { key: 'short' }), e => e.grpc === 'permission-denied');
await assert.rejects(svc.run('view', { key: 'c'.repeat(24) }), e => e.grpc === 'permission-denied');
// 자기 매장 요청만, 지난 7일 이전은 빠진다
const v = await svc.run('view', { key: K1 });
assert.equal(v.shop.name, '매장1'); assert.deepEqual(v.reqs.map(r => r.id), ['r1']); assert.equal(v.push, false);
// 다른 매장 요청은 확정할 수 없다
await assert.rejects(svc.run('answer', { key: K1, id: 'r2', ok: true }), e => e.grpc === 'not-found');
// 제안은 내용이 있어야
await assert.rejects(svc.run('answer', { key: K1, id: 'r1', ok: false }), e => e.grpc === 'invalid-argument');
await svc.run('answer', { key: K1, id: 'r1', ok: false, reply: '금요일 3시' });
assert.equal(store.get('memberRequests/r1').status, 'doing'); assert.equal(store.get('memberRequests/r1').shopState, 'change');
assert.equal((await svc.run('view', { key: K1 })).reqs[0].status, 'change');
// 확정 → 회원 알림
await svc.run('answer', { key: K1, id: 'r1', ok: true });
assert.equal(store.get('memberRequests/r1').status, 'booked');
assert.equal(sent.at(-1).token, 'mtok'); assert.match(sent.at(-1).data.title, /확정/);
// 끝난 요청은 못 바꾼다
await assert.rejects(svc.run('answer', { key: K1, id: 'r3', ok: true }), e => e.grpc === 'failed-precondition');
// 알림 켜기
await svc.run('token', { key: K1, token: 't'.repeat(40) });
assert.equal(store.get('shopAccess/s1').token, 't'.repeat(40));
// 새 요청 → 그 매장 기기로, 링크에 key
assert.equal(await svc.onRequest('r1', store.get('memberRequests/r1')), true);
assert.equal(sent.at(-1).data.link, `https://x/shop/?k=${K1}`);
// 쓸 수 없는 토큰은 지운다
assert.equal(await svc.onRequest('r2', store.get('memberRequests/r2')), false);
assert.equal(store.get('shopAccess/s2').token, undefined);
// 매장 없는 요청은 보내지 않는다
assert.equal(await svc.onRequest('x', { kind: 'talk' }), false);
// 문구
assert.equal(shopPush({ kind: 'tire', carName: 'Model Y', date: '2026-12-19', time: '14:00', name: '김' }).body, 'Model Y · 12/19 14:00 · 김');
assert.equal(shopView('z', { status: 'cancel' }).status, 'new');
assert.match(pushFor('mreq', { shopId: 's1', shopName: '매장1', name: '김', date: '2026-12-19', time: '14:00' }).title, /매장1/);
assert.equal(pushFor('mreq', { name: '김' }).title, '새 회원 요청');
console.log('shop.test 통과');
