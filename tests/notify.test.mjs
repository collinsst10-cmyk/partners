// 알림 판정·문구·발송 형식 단위 테스트: node tests/notify.test.mjs (에뮬레이터 불필요)
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { careTargets, careMsg, kstDay, becameListed, stockTargets, stockText, stockVars, priceDropped, priceTargets, priceText, solapiAuth, solapiMessage, pushFor, pushKind, freshMsg, freshReply, replyMsg, canSend, TEMPLATES } from '../functions/lib/notify.js';
import { createNotify } from '../functions/lib/notify-service.js';
import { sitemap } from '../functions/lib/share.js';

const v = { model: 'Model Y', trim: 'Long Range', year: 2022, km: 32000, price: 4350, published: true, status: 'available' };
const now = Date.parse('2026-12-14T00:00:00Z'), day = 864e5;

// 입고: 비공개 → 공개 판매 가능일 때만
assert.ok(becameListed({ ...v, published: false }, v));
assert.ok(!becameListed(v, v));
assert.ok(!becameListed({ ...v, published: false }, { ...v, status: 'contract' }));
const L = (o = {}) => ({ type: 'want', status: 'new', consent: true, phone: '01012345678', detail: { model: 'Model Y' }, createdAt: now - day, ...o });
assert.equal(stockTargets(v, 'car1', [L()], now).length, 1);
assert.equal(stockTargets(v, 'car1', [L({ detail: { model: 'Model 3' } })], now).length, 0, '다른 모델');
assert.equal(stockTargets(v, 'car1', [L({ status: 'lost' })], now).length, 0, '종료된 문의');
assert.equal(stockTargets(v, 'car1', [L({ alerted: ['car1'] })], now).length, 0, '같은 차 두 번');
assert.equal(stockTargets(v, 'car1', [L({ createdAt: now - 200 * day })], now).length, 0, '180일 지난 문의');
assert.equal(stockTargets(v, 'car1', [L({ phone: '021234567' })], now).length, 0, '휴대폰 아님');
{ const t = stockText(v, 'https://s/car/?id=car1', 'PARTNERS'); assert.ok(t.includes('Model Y Long Range 2022년식\n32,000km · 4,350만원') && t.includes('https://s/car/?id=car1') && !t.includes('#{'), t); }
// 템플릿 변수는 모두 채운다(알림톡 승인 문구와 같아야 함)
for (const k of TEMPLATES.stock.match(/#\{[^}]+\}/g)) assert.ok(k in stockVars(v, 'L', 'P'), k);

// 가격 인하: 내려갈 때, 희망 가격 이상이면 보내지 않음, 3번까지
assert.ok(priceDropped({ ...v, price: 4500 }, v));
assert.ok(!priceDropped(v, { ...v, price: 4500 }));
assert.ok(!priceDropped({ ...v, price: 4500 }, { ...v, published: false }));
const S = (o = {}) => ({ phone: '01012345678', consent: true, ...o });
assert.equal(priceTargets(v, [S()]).length, 1);
assert.equal(priceTargets(v, [S({ want: 4000 })]).length, 0, '희망 가격 전');
assert.equal(priceTargets(v, [S({ want: 4400 })]).length, 1, '희망 가격 도달');
assert.equal(priceTargets(v, [S({ sent: 3 })]).length, 0, '3번 보냄');
assert.equal(priceTargets(v, [S({ active: false })]).length, 0);
assert.equal(priceTargets(v, [S({ lastPrice: 4350 })]).length, 0, '이미 알린 가격');
assert.ok(priceText(v, 4500, 'L', 'P', 4400).includes('4,500만원 → 4,350만원(희망 가격 도달)'));

// 솔라피 인증 헤더·메시지 형식
const h = solapiAuth({ key: 'K', secret: 'S' }, '2026-12-14T00:00:00.000Z', 'abc');
assert.equal(h, `HMAC-SHA256 apiKey=K, date=2026-12-14T00:00:00.000Z, salt=abc, signature=${createHmac('sha256', 'S').update('2026-12-14T00:00:00.000Zabc').digest('hex')}`);
assert.deepEqual(solapiMessage({ from: '0212345678' }, 'stock', '01012345678', 't'), { to: '01012345678', from: '0212345678', text: 't', type: 'LMS', subject: '입고 안내' });
assert.equal(solapiMessage({ from: '0212345678', pfId: 'PF', tpl: { price: 'T1' } }, 'price', '010', 't').kakaoOptions.templateId, 'T1');
// 알림톡만(발신번호 없음): 문자 대체 발송 끔, from 없음
{ const m = solapiMessage({ from: '', pfId: 'PF', tpl: { stock: 'T2' } }, 'stock', '010', 't'); assert.equal(m.kakaoOptions.disableSms, true); assert.ok(!('from' in m)); }
assert.ok(canSend({ on: true, pfId: 'PF', tpl: { stock: 'T2' } }, 'stock'));
assert.ok(!canSend({ on: true, pfId: 'PF', tpl: { stock: 'T2' } }, 'price'), '가격 템플릿 없고 발신번호 없음');
assert.ok(!canSend({ on: false, from: '0212345678' }, 'stock'));

// 푸시 문구: 이름·연락처는 넣지 않는다
const p = pushFor('lead', { type: 'visit', name: '홍길동', phone: '01012345678', vehicleName: 'Model Y LR', detail: { visitDate: '2026-12-20', visitTime: '14:00' } }, 'L1');
assert.equal(pushFor('lead', { type: 'buy', detail: { kind: '구매 의사' }, vehicleName: 'Model 3' }).title, '새 구매 신청'); // 바로구매
assert.equal(p.title, '새 방문 예약'); assert.equal(p.body, 'Model Y LR · 2026-12-20 14:00'); assert.equal(p.path, '#/talk/l/L1');
assert.ok(!JSON.stringify(p).includes('홍길동') && !JSON.stringify(p).includes('0101234'));

// 관심차량 문의·이어진 메시지·알림 종류
assert.equal(pushFor('consult', { topic: 'wish', vehicleName: 'Model Y 외 2대', name: '홍길동' }, 'c1').title, '새 관심차량 문의');
assert.equal(pushFor('msg', { vehicleName: 'Model 3' }, 'c1').path, '#/talk/c/c1');
assert.deepEqual(['msg', 'consult'].map(k => pushKind(k, {})).concat(['want', 'buy', 'visit', 'sell'].map(type => pushKind('lead', { type }))), ['consult', 'consult', 'buy', 'buy', 'visit', 'sell']);
assert.ok(freshMsg({ ownerNew: false }, { status: 'open', lastFrom: 'c', ownerNew: true }));
assert.ok(!freshMsg({ ownerNew: true }, { status: 'open', lastFrom: 'c', ownerNew: true }), '연달아 보낸 글은 한 번만');
assert.ok(!freshMsg({ ownerNew: false }, { status: 'open', lastFrom: 'o', ownerNew: false }), '대표 답장은 알리지 않음');
// 고객 답장 알림(v4.46)
const tk = 'tok-' + 'x'.repeat(40);
assert.ok(freshReply({ custNew: false }, { status: 'open', lastFrom: 'o', custNew: true, pushToken: tk }), '읽은 뒤 첫 답장');
assert.ok(!freshReply({ custNew: true }, { status: 'open', lastFrom: 'o', custNew: true, pushToken: tk }), '연달아 보낸 답장은 한 번만');
assert.ok(!freshReply({ custNew: false }, { status: 'open', lastFrom: 'o', custNew: true }), '알림을 켜지 않은 대화');
assert.ok(!freshReply({ custNew: false }, { status: 'open', lastFrom: 'o', custNew: true, pushToken: '' }), '알림을 끈 대화');
assert.ok(!freshReply({ custNew: false }, { status: 'closed', lastFrom: 'o', custNew: true, pushToken: tk }), '마친 대화');
assert.ok(!freshReply({ custNew: false }, { status: 'open', lastFrom: 'c', custNew: false, pushToken: tk }), '고객 글');
assert.equal(replyMsg({ lastText: '네 \n판매 중입니다' }, 'PARTNERS', 'L').body, '네 판매 중입니다');
assert.equal(replyMsg({ lastText: 'x'.repeat(200) }, 'P', 'L').body.length, 80);

// sitemap: 공개 판매 중 차량만
const xml = sitemap('https://s/', [{ id: 'abc123', ...v }, { id: 'hidden1', ...v, published: false }]);
assert.ok(xml.includes('<loc>https://s/car/?id=abc123</loc>') && !xml.includes('hidden1'));

// 발송 흐름(메모리 DB): 꺼져 있으면 보내지 않고 skipped 기록, 켜고 키가 있으면 솔라피로
function memDb(init) {
  const D = new Map(Object.entries(init)), logs = [];
  const snap = (path) => ({ id: path.split('/').pop(), exists: D.has(path), data: () => D.get(path), ref: { delete: async () => D.delete(path), update: async x => D.set(path, { ...D.get(path), ...x }) } });
  const col = name => ({
    doc: id => ({ _p: `${name}/${id ?? Math.random().toString(36).slice(2)}` }),
    where() { return this; }, limit() { return this; },
    add: async x => { const k = `${name}/${Math.random().toString(36).slice(2)}`; D.set(k, x); if (name === 'notifyLogs') logs.push(x); },
    get: async () => ({ docs: [...D.keys()].filter(k => k.startsWith(name + '/')).map(snap) }),
  });
  return { D, logs, doc: p => ({ get: async () => snap(p), update: async x => D.set(p, Object.fromEntries(Object.entries({ ...D.get(p), ...x }).filter(([, y]) => y !== 'DEL'))), _p: p }), collection: col,
    batch: () => { const ops = []; return { set: (r, x) => ops.push(() => { D.set(r._p, x); if (r._p.startsWith('notifyLogs')) logs.push(x); }), update: (r, x) => ops.push(() => D.set(r._p, { ...D.get(r._p), ...x })), commit: async () => ops.forEach(f => f()) }; } };
}
const FV = { serverTimestamp: () => 'TS', delete: () => 'DEL', arrayUnion: x => [x], increment: n => n };
const sec = s => ({ get: async () => s });
{
  const db = memDb({ 'leads/a': L({ createdAt: now }), 'appSettings/notify': { on: false } });
  const n = createNotify({ db, FieldValue: FV, secrets: sec(null), fetch: () => assert.fail('보내면 안 됨'), site: 'https://s/' });
  await n.onVehicle('car1', { ...v, published: false }, v);
  assert.equal(db.logs.length, 1); assert.equal(db.logs[0].status, 'skipped'); assert.equal(db.logs[0].to, '010-****-5678');
  assert.deepEqual(db.D.get('leads/a').alerted, ['car1']);
}
{
  const db = memDb({ 'priceAlerts/x': S({ vehicleId: 'car1' }), 'appSettings/notify': { on: true, from: '02-1234-5678' } });
  let body;
  const n = createNotify({ db, FieldValue: FV, secrets: sec('{"key":"K","secret":"S"}'), site: 'https://s/',
    fetch: async (url, o) => { assert.equal(url, 'https://api.solapi.com/messages/v4/send-many/detail'); body = JSON.parse(o.body); return { ok: true, json: async () => ({ groupInfo: { _id: 'G1' } }) }; } });
  await n.onVehicle('car1', { ...v, price: 4500 }, v);
  assert.equal(body.messages[0].from, '0212345678'); assert.equal(body.messages[0].to, '01012345678');
  assert.equal(db.logs[0].status, 'sent'); assert.equal(db.D.get('priceAlerts/x').lastPrice, 4350);
}
// 고객 푸시: 입고는 보내고 신청 삭제, 가격 인하는 희망 가격 전이면 보내지 않음, 쓸 수 없는 토큰 신청 삭제
{
  const T = 't'.repeat(30), sent = [];
  const messaging = { sendEachForMulticast: async m => { sent.push(m); return { successCount: m.tokens.length, failureCount: 0, responses: m.tokens.map(() => ({ success: true })) }; } };
  const db = memDb({ 'pushAlerts/s1': { kind: 'stock', model: 'Model Y', token: T }, 'appSettings/notify': {} });
  const n = createNotify({ db, FieldValue: FV, secrets: sec(null), fetch: () => assert.fail(), site: 'https://s/', messaging });
  await n.onVehicle('car1', { ...v, published: false }, v);
  assert.equal(sent.length, 1); assert.equal(sent[0].data.title, 'Model Y 입고 안내'); assert.equal(sent[0].data.link, 'https://s/car/?id=car1');
  assert.ok(!db.D.has('pushAlerts/s1'), '입고 신청은 한 번 보내고 삭제');
}
{
  const T = 't'.repeat(30), sent = [];
  const messaging = { sendEachForMulticast: async m => { sent.push(m); return { successCount: 0, failureCount: 1, responses: m.tokens.map(() => ({ success: false, error: { code: 'messaging/registration-token-not-registered' } })) }; } };
  const db = memDb({ 'pushAlerts/p1': { kind: 'price', vehicleId: 'car1', token: T }, 'pushAlerts/p2': { kind: 'price', vehicleId: 'car1', token: T + 'b', want: 4000 }, 'appSettings/notify': {} });
  const n = createNotify({ db, FieldValue: FV, secrets: sec(null), fetch: () => assert.fail(), site: 'https://s/', messaging });
  await n.onVehicle('car1', { ...v, price: 4500 }, v);
  assert.equal(sent.length, 1, '희망 가격 4000 신청은 아직 안 보냄'); assert.ok(sent[0].data.body.includes('4,500만원 → 4,350만원'));
  assert.ok(!db.D.has('pushAlerts/p1'), '쓸 수 없는 토큰은 삭제'); assert.ok(db.D.has('pushAlerts/p2'));
}
// 회원 관리 일정: 7일 전·하루 전만, 알림 동의·인증·토큰 있는 회원만, 한 회원 한 건
{
  const T = 't'.repeat(30), car = (due, t = '타이어 교체') => ({ name: 'Model Y Long Range', next: [{ t, due }] });
  const M = (o = {}) => ({ id: 'm1', status: 'verified', notify: true, pushToken: T, cars: [car('2026-12-21')], ...o });
  assert.equal(kstDay(Date.parse('2026-12-14T15:30:00Z')), '2026-12-15', '한국 날짜');
  assert.equal(careTargets([M()], '2026-12-14').length, 1);
  assert.equal(careTargets([M({ cars: [car('2026-12-15')] })], '2026-12-14')[0].items[0].d, 1);
  for (const due of ['2026-12-14', '2026-12-16', '2026-12-20', '2026-12-22', '']) assert.equal(careTargets([M({ cars: [car(due)] })], '2026-12-14').length, 0, due);
  assert.equal(careTargets([M({ notify: false })], '2026-12-14').length, 0, '동의 안 함');
  assert.equal(careTargets([M({ status: 'pending' })], '2026-12-14').length, 0, '미인증');
  assert.equal(careTargets([M({ pushToken: undefined })], '2026-12-14').length, 0, '토큰 없음');
  const two = careTargets([M({ cars: [car('2026-12-21'), { name: 'Model 3', next: [{ t: '배터리 진단', due: '2026-12-15' }] }] })], '2026-12-14');
  assert.equal(two.length, 1); const m = careMsg(two[0].items, 'L');
  assert.equal(m.title, '내일 관리 일정이 있어요'); assert.equal(m.body, 'Model 3 · 배터리 진단 12/15 외 1건');
  assert.equal(careMsg(careTargets([M()], '2026-12-14')[0].items, 'L').title, '관리 일정 7일 전이에요');
  const sent = [], messaging = { sendEach: async ms => { sent.push(...ms); return { successCount: 1, responses: ms.map((_, i) => i ? { success: false, error: { code: 'messaging/registration-token-not-registered' } } : { success: true }) }; } };
  const D0 = o => { const { id, ...x } = M(o); return x; };
  const db = memDb({ 'members/a': D0(), 'members/b': D0({ pushToken: T + 'b' }), 'members/c': D0({ cars: [car('2027-01-30')] }) });
  const n = createNotify({ db, FieldValue: FV, secrets: sec(null), fetch: () => assert.fail(), site: 'https://s/', messaging });
  assert.equal(await n.careReminders(Date.parse('2026-12-14T01:00:00Z')), 1);
  assert.equal(sent.length, 2); assert.equal(sent[0].data.link, 'https://s/club/#/care/maint'); assert.equal(sent[0].token, T);
  assert.ok(!('pushToken' in db.D.get('members/b')), '쓸 수 없는 토큰은 회원 문서에서 지움'); assert.equal(db.logs.at(-1).to, '푸시 2명');
}
console.log('notify tests passed');
