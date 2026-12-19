// PC HOME 운영 통계(v5.150) 서버 집계 시험: 가짜 저장소로 중복 방지·신규/재방문·유입 경로·접수·SNS·브리핑 규칙을 확인한다(외부 호출 없음)
// 실행: node tests/homestats.test.mjs
import assert from 'node:assert';
import * as H from '../functions/lib/homestats.js';
import { createAiService } from '../functions/lib/ai/service.js';
import { memoryAiStore } from '../functions/lib/ai/store.js';
import { memorySecrets } from '../functions/lib/secrets.js';
import { TASKS } from '../functions/lib/ai/tasks.js';

let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.stack?.split('\n').slice(0, 3).join(' ')); } };
const at = (d, h, m = 0) => Date.parse(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+09:00`);

function fakeIo({ events = [], leads = [], docs = {} } = {}) {
  const D = new Map(Object.entries(docs)), calls = { events: 0, ai: 0 };
  return { D, calls, list: events, leads,
    get: async p => D.has(p) ? structuredClone(D.get(p)) : null, set: async (p, v) => { D.set(p, structuredClone(v)); }, del: async p => { D.delete(p); },
    async events(from, after, lim) { calls.events++; const all = events.filter(e => e.at >= from).sort((a, b) => a.at - b.at), i = after ? all.indexOf(after) + 1 : 0, rows = all.slice(i, i + lim); return { rows, last: rows.at(-1) || null }; },
    leads: async f => leads.filter(l => +l.createdAt >= f), unanswered: async () => leads.filter(l => l.status === 'new' && !l.isTest).length, visits: async () => 1,
    snsAll: async slot => [...D].filter(([k]) => k.startsWith(`snsDays/${slot}__`)).map(([, v]) => v), snsMedia: async () => [],
    vehicles: async ids => ids.map(id => ({ id, model: 'Model Y', trim: id === 'c1' ? '롱레인지' : '퍼포먼스', status: 'available' })),
  };
}
const ev = (id, d, h, x) => ({ id, at: at(d, h), t: 'visit', ...x });

await t('srcKey: 확인된 출처만 분류, 없으면 직접·미확인', () => {
  assert.equal(H.srcKey({ source: 'youtube', medium: 'share' }), 'youtube');
  assert.equal(H.srcKey({ ref: 'm.youtube.com' }), 'youtube');
  assert.equal(H.srcKey({ ref: 'l.instagram.com' }), 'instagram');
  assert.equal(H.srcKey({ ref: 'm.search.naver.com' }), 'naver');
  assert.equal(H.srcKey({ ref: 'www.google.co.kr' }), 'google');
  assert.equal(H.srcKey({ ref: 'mail.google.com' }), 'other');
  assert.equal(H.srcKey({ source: 'kakao', medium: 'inapp' }), 'kakao');
  assert.equal(H.srcKey({ source: 'sms', medium: 'share' }), 'other');
  assert.equal(H.srcKey({}), 'direct');
  assert.equal(H.srcKey(undefined), 'direct');
});

await t('집계: 같은 기기는 하루 한 번, 관심 등록 중복 제외, 시간대별 방문', async () => {
  const io = fakeIo({ events: [
    ev('a', '2026-12-18', 10, { vid: 'aaa', src: { source: 'youtube' } }), ev('b', '2026-12-18', 11, { vid: 'aaa', t: 'view', v: 'c1' }), ev('c', '2026-12-18', 11, { vid: 'aaa', t: 'wish', v: 'c1' }), ev('d', '2026-12-18', 12, { vid: 'aaa', t: 'wish', v: 'c1' }),
    ev('e', '2026-12-18', 15, { vid: 'bbb' }), ev('f', '2026-12-19', 9, { vid: 'aaa', src: { ref: 'www.google.com' } }), ev('g', '2026-12-19', 9, { vid: 'ccc', t: 'view', v: 'c2' }),
  ], leads: [{ createdAt: new Date(at('2026-12-19', 9)), origin: 'web', type: 'buy' }, { createdAt: new Date(at('2026-12-19', 9)), origin: 'web', type: 'sell' }, { createdAt: new Date(at('2026-12-19', 9)), origin: 'web', type: 'visit', isTest: true }] });
  const S = H.createHomeStats({ io, now: () => at('2026-12-19', 10) });
  await S.run({ brief: false });
  const s = io.D.get('homeStats/summary'), y = s.days['2026-12-18'], d = s.days['2026-12-19'];
  assert.equal(s.since, '2026-12-18');
  assert.deepEqual([y.uv, y.nv, y.rv, y.views, y.wish], [2, 2, 0, 1, 1]);
  assert.equal(y.hn[10], 1); assert.equal(y.hn[15], 1);
  assert.deepEqual(y.src, { youtube: 1, direct: 1 });
  assert.deepEqual(y.cars.c1, [1, 1]);
  assert.deepEqual([d.uv, d.nv, d.rv], [2, 1, 1], '어제 본 기기는 재방문');
  assert.deepEqual([d.lead, d.consult, d.visit], [1, 1, 0], '시험·내 차 판매 접수 제외');
  // 다시 실행해도(겹침 구간을 다시 읽어도) 숫자가 늘지 않는다
  await H.createHomeStats({ io, now: () => at('2026-12-19', 10, 30) }).run({ brief: false });
  const s2 = io.D.get('homeStats/summary');
  assert.deepEqual([s2.days['2026-12-19'].uv, s2.days['2026-12-19'].views, s2.days['2026-12-18'].wish], [2, 1, 1]);
  // 새 기록만 더한다
  io.list.push(ev('h', '2026-12-19', 10, { vid: 'ddd', t: 'view', v: 'c1', src: { source: 'instagram' } }), ev('i', '2026-12-19', 10, { vid: 'ccc', t: 'view', v: 'c1' }));
  await H.createHomeStats({ io, now: () => at('2026-12-19', 11) }).run({ brief: false });
  const s3 = io.D.get('homeStats/summary').days['2026-12-19'];
  assert.deepEqual([s3.uv, s3.views, s3.src.instagram], [3, 3, 1]);
  const u = io.D.get('homeStats/summary').uniq;
  assert.deepEqual(u.w7, { uv: 4, nv: 4, puv: 0, rv: 0 }, '기간 순방문자는 기기 기준 한 번');
  assert.ok(!io.D.has('homeWork/d-2026-12-10'));
});

await t('SNS 스냅숏: 사업용 채널만, 값 없으면 null', async () => {
  const io = fakeIo({ docs: { 'snsDays/youtube_main__20261218': { slot: 'youtube_main', d: '20261218', followers: 120, views: 5000, watchMin: null }, 'snsDays/instagram_test__20261218': { slot: 'instagram_test', d: '20261218', followers: 9 } } });
  await H.createHomeStats({ io, now: () => at('2026-12-19', 10) }).run({ brief: false });
  const s = io.D.get('homeStats/summary');
  assert.deepEqual(s.sns.youtube_main.days['2026-12-18'], { f: 120, v: 5000, w: null, r: null, e: null, m: null });
  assert.ok(!s.sns.instagram_test);
});

await t('브리핑: 07시 전에는 만들지 않고, AI 실패·꺼짐이면 규칙형 문장', async () => {
  const evs = []; for (let i = 0; i < 12; i++) evs.push(ev('v' + i, '2026-12-18', 10, { vid: 'x' + i, t: 'view', v: 'c1' }));
  const io = fakeIo({ events: evs, leads: [{ createdAt: new Date(at('2026-12-18', 9)), origin: 'web', type: 'buy', status: 'new' }] });
  await H.createHomeStats({ io, now: () => at('2026-12-19', 6), ai: async () => ({ text: 'x' }) }).run();
  assert.ok(!io.D.get('homeStats/summary').brief);
  const off = async () => { const e = new Error('off'); e.code = 'off'; throw e; };
  await H.createHomeStats({ io, now: () => at('2026-12-19', 7, 5), ai: off }).run();
  const b = io.D.get('homeStats/summary').brief;
  assert.equal(b.src, 'rule'); assert.equal(b.retry, false);
  assert.match(b.text, /어제 홈페이지 방문자는 12명입니다\./);
  assert.match(b.text, /Model Y 롱레인지\(조회 12회\)/);
  assert.match(b.text, /미응답 문의 1건과 예약 1건/);
  assert.ok(!/매출|수익|목표/.test(b.text));
});

await t('브리핑 AI 문장 검사: 자료에 없는 숫자·압박 표현은 버린다', () => {
  const F = { yUv: 12, avg7: 10, unanswered: 2 };
  assert.ok(H.checkBrief('어제 방문자는 12명으로 평균 10명보다 많았습니다. 미응답 문의 2건을 확인해 주세요.', F));
  assert.equal(H.checkBrief('어제 방문자는 13명입니다.', F), '');
  assert.equal(H.checkBrief('이번 달 매출 목표를 달성하려면 서둘러야 합니다.', F), '');
  assert.equal(H.checkBrief('하나. 둘. 셋. 넷.', F), '');
});

await t('AI 문장이 맞으면 그대로 쓴다(숫자는 서버 계산)', async () => {
  const io = fakeIo({ events: [ev('a', '2026-12-18', 10, { vid: 'q1' })] });
  let got = null;
  await H.createHomeStats({ io, now: () => at('2026-12-19', 8), ai: async d => { got = d; return { text: `어제 홈페이지에 ${d.facts.yUv}명이 다녀갔습니다.` }; } }).run();
  const b = io.D.get('homeStats/summary').brief;
  assert.equal(b.src, 'ai'); assert.equal(b.text, '어제 홈페이지에 1명이 다녀갔습니다.'); assert.equal(got.facts.yUv, 1);
});

await t('기간 순방문자: 앞 기간에 처음 온 기기는 재방문', () => {
  const N = d => H.dnum(d), u = H.uniqWindows([{ f: '2026-12-01', d: [N('2026-12-01'), N('2026-12-18')] }, { f: '2026-12-18', d: [N('2026-12-18')] }, { f: '2026-12-10', d: [N('2026-12-10')] }], '2026-12-19');
  assert.deepEqual(u.w7, { uv: 2, nv: 1, puv: 1, rv: 1 });
});

await t('실제 AI 서비스 경로(모의 공급자): homebrief 작업이 관리자 예산으로 돌고, 규칙 위반 문장은 버린다', async () => {
  const SET = { enabled: true, provider: 'openai', model: 'test-mini', priceIn: 1, priceOut: 4, usdKrw: 1400, admin: { day: 5, monthWon: 1000, userDay: 5 }, customer: { enabled: false } };
  const secrets = memorySecrets(); await secrets.set('openai', 'sk-test_SECRET_key_000000001');
  let reply = '어제 홈페이지 방문자는 12명입니다.';
  const fetch = async () => new Response(JSON.stringify({ output_text: JSON.stringify({ text: reply }), usage: { input_tokens: 300, output_tokens: 60 }, status: 'completed' }), { status: 200 });
  const svc = createAiService({ store: memoryAiStore(structuredClone(SET)), secrets, fetch, tasks: { ...TASKS, ...H.HOME_TASKS }, baseUrl: 'http://mock' });
  const ai = async data => (await svc.run('run', { task: 'homebrief', data }, { role: 'admin', email: 'system', who: 'homebrief' })).text;
  assert.equal((await ai({ facts: { yUv: 12 } })).text, '어제 홈페이지 방문자는 12명입니다.');
  reply = '이번 달 매출 목표 달성이 필요합니다.';
  await assert.rejects(ai({ facts: { yUv: 12 } }));
});

console.log(bad ? `실패 ${bad}건` : `모두 통과 ${n}건`); if (bad) process.exit(1);
