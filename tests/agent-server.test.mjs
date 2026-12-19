// AI AGENT 서버(v5.60) 시험: 실제 Firestore 트랜잭션(에뮬레이터) + 실제 AI 서비스 코드(예산 예약·정산·기록) + 모의 공급자(fetch 가로채기, 실제 AI 호출 없음).
// 실행: functions 폴더에서 npm ci 후, 에뮬레이터(firestore) 안에서
//   FS_PORT=8080 node tests/agent-server.test.mjs   (emulators:exec 로 감싸 실행, 데이터를 지움)
import assert from 'node:assert';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
Object.assign(process.env, { FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-partners', FIRESTORE_EMULATOR_HOST: `127.0.0.1:${process.env.FS_PORT || 8080}` });
const req = createRequire(path.join(root, 'functions/package.json')), imp = p => import(pathToFileURL(p));
const { getFirestore, FieldValue } = await imp(req.resolve('firebase-admin/firestore'));
const idx = await imp(path.join(root, 'functions/index.js')); // 앱 초기화 + agentApi(권한 시험)
const { createAgent } = await imp(path.join(root, 'functions/lib/agent/service.js'));
const { createAiService } = await imp(path.join(root, 'functions/lib/ai/service.js'));
const { createAiStore } = await imp(path.join(root, 'functions/lib/ai/store.js'));
const { memorySecrets } = await imp(path.join(root, 'functions/lib/secrets.js'));
const R = await imp(path.join(root, 'functions/lib/agent/rules.js'));
const db = getFirestore();

let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.stack?.split('\n').slice(0, 2).join(' ')); } };
// 모의 공급자: mode = ok | 503 | 429 | hang(시간 초과) | net(연결 실패) | badjson
let mode = 'ok', hits = 0, plan = [];
const fetch = async (url, o) => {
  hits++; const m = plan.length ? plan.shift() : mode;
  if (m === 'net') throw new TypeError('fetch failed');
  if (m === 'hang') { const e = new Error('timeout'); e.name = 'TimeoutError'; throw e; }
  if (m === '503' || m === '429') return { ok: false, status: +m, json: async () => ({}) };
  const out = m === 'badjson' ? '이건 JSON이 아님' : JSON.stringify({ need: '배터리 상태와 보증 확인', first: ['배터리 건강도 안내'] });
  return { ok: true, status: 200, json: async () => ({ output_text: out, usage: { input_tokens: 900, output_tokens: 120 }, status: 'completed' }) };
};
const secrets = memorySecrets(); await secrets.set('openai', 'sk-test_SECRET_key_000000001');
let clock = Date.parse('2026-12-19T10:00:00+09:00'); const now = () => clock;
const ai = createAiService({ store: createAiStore(db, FieldValue), secrets, fetch, test: true, now: Date.now });
const pushes = []; const push = async (to, m) => { pushes.push({ to, ...m }); return 1; };
const agent = createAgent({ db, FieldValue, ai, site: 'https://x/', push, now, sleep: async () => {} });
const boss = { role: 'owner', uid: 'boss', email: 'boss@t', who: 'a:boss', talk: true }, dev = { role: 'admin', uid: 'dev', email: 'dev@t', talk: true };
const tasks = async src => (await db.collection('agentTasks').where('src', '==', src).get()).docs.map(d => ({ id: d.id, ...d.data() }));
const AI_ON = { enabled: true, provider: 'openai', model: 'test-mini', priceIn: 0.1, priceOut: 0.4, usdKrw: 1400, admin: { day: 100, monthWon: 10000, userDay: 100 } };
async function reset(agentConf = { enabled: true }) {
  const cols = ['agentTasks', 'agentLog', 'agentBrief', 'agentLedger', 'leads', 'customers', 'aiQuota', 'aiUsageLogs', 'appSettings', 'users', 'vehicles', 'aiCenter'];
  for (const c of cols) { const q = await db.collection(c).get(); await Promise.all(q.docs.map(d => d.ref.delete())); }
  await Promise.all([db.doc('appSettings/agent').set(agentConf), db.doc('appSettings/ai').set(AI_ON),
    db.doc('users/boss').set({ role: 'admin', active: true, owner: true }), db.doc('users/dev').set({ role: 'admin', active: true }),
    db.doc('users/st1').set({ role: 'admin', active: true, kind: 'staff', perm: { talk: true } }), db.doc('users/st2').set({ role: 'admin', active: true, kind: 'staff', perm: { talk: true } })]);
  await agent.conf(true); mode = 'ok'; hits = 0; plan = []; pushes.length = 0;
}
const newLead = (id, x = {}) => db.doc(`leads/${id}`).set({ type: 'buy', origin: 'web', status: 'new', createdAt: clock, detail: { summary: '배터리 궁금', model: 'Model Y' }, ...x });

console.log('[업무 생성·중복·순서]');
await t('꺼져 있으면 업무를 만들지 않음(설정 한 번만 읽음)', async () => { await reset({ enabled: false }); await newLead('l0'); await agent.onLead('l0'); assert.equal((await tasks('L:l0')).length, 0); });
await t('같은 문의 이벤트가 동시에 2번 와도 업무 1건, (자동 AI 켠 경우) 유료 호출 최대 1회', async () => {
  await reset({ enabled: true, aiAuto: true }); await newLead('l1');
  await Promise.all([agent.onLead('l1'), agent.onLead('l1'), agent.sync('L', 'l1')]);
  const T = await tasks('L:l1'); assert.equal(T.length, 1); assert.ok(hits <= 1, `호출 ${hits}`); assert.equal(hits, 1);
  assert.equal((await db.doc('leads/l1').get()).data().aiNote.need, '배터리 상태와 보증 확인');
  await agent.runAi(T[0].id, dev, {}); assert.equal(hits, 1, '이미 정리된 문의는 다시 부르지 않음');
});
await t('순서가 바뀐 이벤트: 연락일 A→B로 바뀐 뒤 A 이벤트가 늦게 와도 B 업무만 열림', async () => {
  await reset(); await newLead('l2', { status: 'talk', nextAt: '2026-12-20' }); await agent.sync('L', 'l2');
  await db.doc('leads/l2').update({ nextAt: '2026-12-22' }); await agent.sync('L', 'l2'); await agent.sync('L', 'l2'); // 늦게 온 예전 이벤트도 현재 문서로 판단
  const open = (await tasks('L:l2')).filter(x => x.st === 'open'); assert.equal(open.length, 1); assert.equal(open[0].ver, '2026-12-22');
  assert.equal((await tasks('L:l2')).find(x => x.ver === '2026-12-20').why, 'moved');
});
await t('응대 기록이 생기면 응답 업무 완료(초안 열람만으로는 완료 아님)', async () => {
  await reset(); await newLead('l3'); await agent.sync('L', 'l3'); const [k] = await tasks('L:l3');
  await agent.run('get', { id: k.id }, boss); assert.equal((await db.doc(`agentTasks/${k.id}`).get()).data().st, 'open');
  await db.doc('leads/l3').update({ log: FieldValue.arrayUnion({ at: 1, by: 'boss', text: '통화함' }) }); await agent.sync('L', 'l3');
  const x = (await db.doc(`agentTasks/${k.id}`).get()).data(); assert.equal(x.st, 'done'); assert.equal(x.why, 'record'); assert.equal(x.openDue, undefined);
});

console.log('[예약 작업·재확인]');
await t('종료된 상담: 매시 작업이 기한 도래 업무만 조회해 닫음, AI 실행 직전에도 재확인(호출 없음)', async () => {
  await reset(); await newLead('l4'); await newLead('l5'); await agent.sync('L', 'l4'); await agent.sync('L', 'l5');
  await db.doc('leads/l4').update({ status: 'lost' }); clock += 2 * 36e5; const r = await agent.sweep(); assert.ok(r.checked >= 1);
  assert.equal((await tasks('L:l4'))[0].why, 'closed');
  await db.doc('leads/l5').update({ status: 'lost' }); const [k5] = await tasks('L:l5'); const h = hits; const x = await agent.runAi(k5.id, boss, {}); assert.equal(x.skip, 'recheck'); assert.equal(hits, h);
});
await t('브리핑: 설정 시각에 하루 한 번(두 번 돌아도 1건), 푸시는 숫자만, 꺼져 있으면 푸시 없음', async () => {
  await reset({ enabled: true, briefHour: 9, briefPush: true }); clock = Date.parse('2026-12-19T09:00:00+09:00');
  await newLead('l6', { name: '홍길동', phone: '010-1111-2222', createdAt: clock - 5 * 36e5 }); // 켜기 전 접수 → 브리핑 시각에 채움
  await db.doc('customers/c1').set({ name: '김고객', stage: 'talk', nextAt: '2026-12-18' });
  await agent.run('assign', { id: (await (async () => { await agent.sync('C', 'c1'); return (await tasks('C:c1'))[0].id; })()), who: 'st1' }, boss);
  await agent.sweep(); await agent.sweep();
  const b = (await db.doc('agentBrief/2026-12-19').get()).data(); assert.equal(b.reply, 1); assert.equal(b.follow, 1); assert.equal(b.late, 2);
  assert.equal(pushes.filter(p => p.to === 'owner').length, 1); assert.ok(pushes.every(p => !/홍길동|김고객|010|Model/.test(p.title + p.body)));
  assert.equal(pushes.filter(p => p.to === 'st1').length, 1);
  await reset({ enabled: true, briefHour: 9 }); clock = Date.parse('2026-12-20T09:00:00+09:00'); await agent.sweep(); assert.equal(pushes.length, 0);
  clock = Date.parse('2026-12-19T10:00:00+09:00');
});

console.log('[AI 비용·재시도·장애]');
await t('일시 오류(503) 2번 뒤 성공: 호출 3회, 비용 1회 정산, 원장 예약 남지 않음', async () => {
  await reset(); await newLead('l7'); await agent.sync('L', 'l7'); const [k] = await tasks('L:l7'); plan = ['503', '503', 'ok'];
  await db.doc('appSettings/aiCenter').set({ retries: 0 }); // 기존 서비스 내부 재시도는 끄고 에이전트 재시도만 센다
  const r = await agent.runAi(k.id, boss, {}); assert.equal(r.ok, true); assert.equal(hits, 3);
  const L = (await db.doc(`agentLedger/${R.ledgerId(clock)}`).get()).data(); assert.deepEqual(L.held, {}); assert.equal(+L.won.toFixed(4), +r.won.toFixed(4));
});
await t('일시 오류가 계속되면 총 3회에서 멈춤(실패 표시)', async () => {
  await reset(); await db.doc('appSettings/aiCenter').set({ retries: 0 }); await newLead('l8'); await agent.sync('L', 'l8'); const [k] = await tasks('L:l8'); mode = '503';
  const r = await agent.runAi(k.id, boss, {}); assert.equal(r.failed, 'upstream'); assert.equal(hits, 3);
  const h = hits; await agent.runAi(k.id, boss, {}); assert.equal(hits, h, '3회 시도 뒤 다시 부르지 않음');
});
await t('과금 여부 불명(연결 끊김): 재호출 없이 확인 대기, 최대 예상액으로 정산, 대표가 해제해야 다시 가능', async () => {
  await reset(); await newLead('l9'); await agent.sync('L', 'l9'); const [k] = await tasks('L:l9'); mode = 'net';
  const r = await agent.runAi(k.id, boss, {}); assert.equal(r.check, true); assert.equal(hits, 1);
  const x = (await db.doc(`agentTasks/${k.id}`).get()).data(); assert.equal(x.run.st, 'check'); assert.ok(x.won > 0);
  assert.equal((await agent.runAi(k.id, boss, {})).skip, 'check'); assert.equal(hits, 1);
  await assert.rejects(agent.run('clear', { id: k.id }, dev)); mode = 'ok'; await agent.run('clear', { id: k.id }, boss); assert.equal((await agent.runAi(k.id, boss, {})).ok, true);
});
await t('공급자 장애 중에도 접수·업무·직접 응대(연락 완료)는 정상', async () => {
  await reset({ enabled: true, aiAuto: true }); mode = '503'; await db.doc('appSettings/aiCenter').set({ retries: 0 }); await newLead('l10'); await agent.onLead('l10');
  const [k] = await tasks('L:l10'); assert.equal(k.st, 'open'); await agent.run('done', { id: k.id, note: '전화 안내' }, boss);
  const L = (await db.doc('leads/l10').get()).data(); assert.equal(L.status, 'talk'); assert.ok(L.log[0].text.includes('연락 완료')); assert.equal((await db.doc(`agentTasks/${k.id}`).get()).data().why, 'manual');
});
await t('단가·환율 불명이면 차단(호출 없음)', async () => {
  await reset(); await db.doc('appSettings/ai').update({ usdKrw: null }); await newLead('l11'); await agent.sync('L', 'l11'); const [k] = await tasks('L:l11');
  assert.equal((await agent.runAi(k.id, boss, {})).blocked, 'setup'); assert.equal(hits, 0);
});
await t('저비용 기준 초과 예상은 무인 실행 안 함, 사람이 예상 비용 확인 후 승인해야 실행', async () => {
  await reset({ enabled: true, aiAuto: true }); await db.doc('appSettings/ai').update({ priceIn: 20, priceOut: 80 }); await newLead('l12'); await agent.onLead('l12');
  const [k] = await tasks('L:l12'); assert.equal(hits, 0); assert.equal(k.run.st, 'approval');
  const a = await agent.runAi(k.id, boss, {}); assert.equal(a.blocked, 'approval'); assert.ok(a.est > 10); assert.equal((await agent.runAi(k.id, boss, { approve: true })).ok, true); assert.equal(hits, 1);
});
await t('긴급 정지: 큐 실행 직전에 차단(호출 없음)', async () => {
  await reset(); await db.doc('appSettings/aiCenter').set({ stop: true }); await newLead('l13'); await agent.sync('L', 'l13'); const [k] = await tasks('L:l13');
  assert.equal((await agent.runAi(k.id, boss, {})).blocked, 'stopped'); assert.equal(hits, 0);
});
await t('동시 예산 경쟁: 남은 한도로 1건만 가능할 때 5건 동시 실행 → 호출 1회, 원장 합계 ≤ 한도', async () => {
  await reset({ enabled: true, aiMonthWon: 3 }); await db.doc('appSettings/ai').update({ priceIn: 0.4, priceOut: 1.6 }); // 1건 예상 ≈ 2.69원 → 한도 3원에 1건만
  const ids = []; for (let i = 0; i < 5; i++) { await newLead(`r${i}`); await agent.sync('L', `r${i}`); ids.push((await tasks(`L:r${i}`))[0].id); }
  const rs = await Promise.all(ids.map(id => agent.runAi(id, boss, {}))); assert.equal(rs.filter(r => r.ok).length, 1); assert.equal(hits, 1);
  const L = (await db.doc(`agentLedger/${R.ledgerId(clock)}`).get()).data(); assert.ok(R.spent(L) <= 3); assert.equal(rs.filter(r => r.blocked === 'quota').length, 4);
});
await t('월 경계: 12월 원장이 가득 차도 1월 1일 0시(한국)부터 새 원장', async () => {
  await reset({ enabled: true, aiMonthWon: 1 }); clock = Date.parse('2026-12-31T23:59:00+09:00'); await db.doc(`agentLedger/m202612`).set({ won: 1, held: {} });
  await newLead('m1'); await agent.sync('L', 'm1'); const [k] = await tasks('L:m1'); assert.equal((await agent.runAi(k.id, boss, {})).blocked, 'quota');
  await db.doc(`agentTasks/${k.id}`).update({ run: { st: 'idle' } }); clock = Date.parse('2027-01-01T00:00:30+09:00'); assert.equal((await agent.runAi(k.id, boss, {})).ok, true);
  assert.ok((await db.doc('agentLedger/m202701').get()).data().won > 0); clock = Date.parse('2026-12-19T10:00:00+09:00');
});
await t('70·90% 알림은 단계마다 한 번, 대표에게 숫자만', async () => {
  await reset({ enabled: true, aiMonthWon: 10 }); await db.doc(`agentLedger/${R.ledgerId(clock)}`).set({ won: 6.5, held: {} }); // 1건 정산 ≈ 0.19원, 예약 ≈ 0.67원
  for (let i = 0; i < 18; i++) { await newLead(`p${i}`); await agent.sync('L', `p${i}`); await agent.runAi((await tasks(`L:p${i}`))[0].id, boss, {}); }
  const a = pushes.filter(p => /비용/.test(p.title)); assert.deepEqual(a.map(p => p.title), ['AI AGENT 비용 70%', 'AI AGENT 비용 90%']); assert.ok(a.every(p => p.to === 'owner' && !/Model|010/.test(p.body)));
});
console.log('[권한]');
const callApi = (data, uid) => idx.agentApi.run({ data, auth: uid ? { uid, token: { email: `${uid}@t`, firebase: { sign_in_provider: 'password' } } } : null, rawRequest: {} });
const code = async (p, c) => assert.equal(await p.then(() => 'none', e => e.code), c);
await t('직원: 배정된 업무만(미배정은 상담 권한 있으면), 담당 지정·설정·AI 실행·활동 기록 불가', async () => {
  await reset(); await newLead('s1'); await newLead('s2'); await agent.sync('L', 's1'); await agent.sync('L', 's2');
  const [a] = await tasks('L:s1'), [b] = await tasks('L:s2'); await callApi({ action: 'assign', id: a.id, who: 'st1' }, 'boss'); await callApi({ action: 'assign', id: b.id, who: 'st2' }, 'boss');
  const L = await callApi({ action: 'list' }, 'st1'); assert.deepEqual(L.items.map(x => x.id), [a.id]);
  await code(callApi({ action: 'get', id: b.id }, 'st1'), 'permission-denied');
  for (const x of [{ action: 'assign', id: a.id, who: 'st1' }, { action: 'save', conf: { enabled: false } }, { action: 'ai', id: a.id }, { action: 'list', view: 'log' }, { action: 'stop', id: a.id }]) await code(callApi(x, 'st1'), 'permission-denied');
  await callApi({ action: 'done', id: a.id }, 'st1');
});
await t('권한 회수: 상담 권한을 끄거나 계정을 중지하면 다음 요청부터 바로 거절', async () => {
  await db.doc('users/st2').update({ perm: { talk: false } }); await code(callApi({ action: 'list' }, 'st2'), 'permission-denied');
  await db.doc('users/st1').update({ active: false }); await code(callApi({ action: 'list' }, 'st1'), 'permission-denied');
});
await t('개발자(owner 아님): 업무는 보지만 설정 저장·담당 지정·연락 거부는 대표만(개발 기간 예외 없음)', async () => {
  await code(callApi({ action: 'save', conf: { enabled: false } }, 'dev'), 'permission-denied'); await code(callApi({ action: 'assign', id: 'x', who: '' }, 'dev'), 'permission-denied');
  const s = await callApi({ action: 'settings' }, 'dev'); assert.equal(s.owner, false); assert.equal(s.spent, undefined);
  const o = await callApi({ action: 'save', conf: { enabled: true, aiMonthWon: 99999 } }, 'boss'); assert.equal(o.conf.aiMonthWon, 15000);
});
await t('예시 미리보기(demo) 요청은 서버가 읽기·쓰기 없이 거절, 비로그인 거절', async () => {
  const before = (await db.collection('agentLog').get()).size; await code(callApi({ action: 'list', demo: true }, 'boss'), 'failed-precondition'); await code(callApi({ action: 'list' }), 'unauthenticated');
  assert.equal((await db.collection('agentLog').get()).size, before);
});
console.log(`\n${n}건 통과, ${bad}건 실패`); process.exit(bad ? 1 : 0);
