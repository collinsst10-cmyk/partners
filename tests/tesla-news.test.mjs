// 회원 NEWS 소식 모으기(functions/lib/tesla-news.js)·AI 결과 검사(tnews)·타임라인 합치기(js/core/fsd.js). 에뮬레이터 불필요: node tests/tesla-news.test.mjs
import assert from 'node:assert';
import { parseRss, collect, FEEDS } from '../functions/lib/tesla-news.js';
import { TASKS } from '../functions/lib/ai/tasks.js';
let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.message); } };
const NOW = Date.UTC(2026, 11, 16, 0), H = 36e5;
const G = `<rss><channel><title>"테슬라" - Google 뉴스</title>
<item><title>테슬라, FSD v15 배포 시작 - 전자신문</title><link>https://news.google.com/rss/articles/a1</link><pubDate>Tue, 15 Dec 2026 01:00:00 GMT</pubDate><description>&lt;a href="x"&gt;테슬라, FSD v15 배포 시작&lt;/a&gt;&amp;nbsp;&lt;font&gt;전자신문&lt;/font&gt;</description><source url="https://etnews.com">전자신문</source></item>
<item><title>Tesla stock jumps - Reuters</title><link>https://news.google.com/rss/articles/a2</link><pubDate>Tue, 15 Dec 2026 02:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item>
<item><title>옛날 기사 - 한겨레</title><link>https://news.google.com/rss/articles/a3</link><pubDate>Tue, 01 Dec 2026 02:00:00 GMT</pubDate><source url="https://hani.co.kr">한겨레</source></item>
<item><title>링크 없음</title></item></channel></rss>`;
const E = `<rss><channel><title>Tesla – Electrek</title><item><title><![CDATA[Tesla FSD v15 rolls out to HW4 owners]]></title><link>https://electrek.co/2026/12/15/fsd</link><pubDate>Tue, 15 Dec 2026 03:00:00 +0000</pubDate><description><![CDATA[<p>Tesla has started &#8230; rolling out</p>]]></description></item></channel></rss>`;

await t('RSS: 제목 끝 매체 떼기·HTML 벗기기·링크 없는 항목 빼기', () => {
  const g = parseRss(G);
  assert.equal(g.length, 3); assert.equal(g[0].t, '테슬라, FSD v15 배포 시작'); assert.equal(g[0].s, '전자신문');
  assert.ok(!g[0].d.includes('<')); assert.equal(g[0].at, Date.parse('Tue, 15 Dec 2026 01:00:00 GMT'));
  const e = parseRss(E, 'Electrek'); assert.equal(e[0].s, 'Electrek'); assert.equal(e[0].t, 'Tesla FSD v15 rolls out to HW4 owners'); assert.ok(e[0].d.startsWith('Tesla has started'));
});
const D = { items: [{ t: 'a', s: '전자신문' }, { t: 'b', s: 'Reuters' }, { t: 'c', s: 'Tesla' }, { t: 'd', s: 'Tesla' }] };
await t('tnews 검사: 없는 번호·중복 빼고 6개까지, 추천·느낌표 다듬기', () => {
  const o = TASKS.tnews.check({ items: [{ i: 0, t: 'FSD v15 배포 시작.', s: '추천 기능이 좋아요!', pts: ['미국 HW4부터!', '', 'b', 'c', 'd'], own: '한국은 아직', tag: 'FSD' }, { i: 0, t: '중복', s: 'x', tag: 'FSD' }, { i: 9, t: '없음', s: 'x', tag: 'FSD' }, { i: 2, t: 'x', s: 'y', tag: '이상한' }], tl: [], krcn: [] }, D);
  assert.equal(o.items.length, 2); assert.equal(o.items[0].t, 'FSD v15 배포 시작'); assert.ok(!/추천|!/.test(o.items[0].s)); assert.equal(o.items[1].tag, '회사');
  assert.deepEqual(o.items[0].pts, ['미국 HW4부터.', 'b']); assert.equal(o.items[0].own, '한국은 아직'); assert.deepEqual(o.items[1].pts, []);
});
await t('tnews 검사: 이정표·중국산 승인은 서로 다른 매체 2곳 이상일 때만', () => {
  const o = TASKS.tnews.check({ items: [], tl: [{ d: '2027.03', v: 'v16', t: '새 버전', kr: false, i: [2, 3] }, { d: '2027.03', v: 'v16', t: '새 버전', kr: false, i: [0, 2] }, { d: '2027-3', v: '', t: '날짜 틀림', kr: true, i: [0, 1] }], krcn: [2, 3] }, D);
  assert.equal(o.tl.length, 1); assert.deepEqual(o.tl[0].i, [0, 2]); assert.deepEqual(o.krcn, []);
  assert.deepEqual(TASKS.tnews.check({ items: [], tl: [], krcn: [0, 1] }, D).krcn, [0, 1]);
});

const fakeDb = init => { const st = { ...init }; return { st, doc: () => ({ get: async () => ({ data: () => st.v }), set: async (p, o) => { st.v = o?.merge ? { ...st.v, ...p } : p; } }) }; };
const fetchOk = async u => ({ ok: true, text: async () => (u.includes('electrek') ? E : u === FEEDS[0].url ? G : '<rss></rss>') });
await t('모으기: 4일 넘은 기사 빼고 AI에 넘김 → 소식·이정표·승인 저장, 같은 기사는 다음에 다시 안 부름', async () => {
  const db = fakeDb({ v: { v: 2, items: [{ id: 'old', t: '예전', at: NOW - 30 * 24 * H }] } }); let sent = null, calls = 0;
  const ai = async d => { calls++; sent = d; return { items: [{ i: 0, t: 'FSD v15 배포', s: '미국 HW4부터', pts: ['핵심 하나', '핵심 둘'], own: '오너 한 줄', tag: 'FSD' }], tl: [{ d: '2027.01', v: 'v16', t: '새 버전', kr: false, i: [0, 1] }], krcn: [0, 1] }; };
  const r = await collect({ db, fetch: fetchOk, ai, now: NOW });
  assert.equal(sent.items.length, 3); assert.ok(!sent.items.some(x => x.t === '옛날 기사')); assert.ok(sent.known.length >= 9);
  assert.equal(r.added, 1); const v = db.st.v; assert.equal(v.items[0].t, 'FSD v15 배포'); assert.ok(v.items[0].url.startsWith('https://'));
  assert.equal(v.items.length, 2); assert.deepEqual(v.items[0].pts, ['핵심 하나', '핵심 둘']); assert.equal(v.items[0].own, '오너 한 줄'); assert.equal(v.v, 2); assert.equal(v.tl[0].v, 'v16'); assert.equal(v.tl[0].src.length, 2); assert.ok(v.krcn);
  await collect({ db, fetch: fetchOk, ai, now: NOW + H }); assert.equal(calls, 1); assert.equal(db.st.v.checkedAt, NOW + H);
});
await t('모으기: 피드가 막혀도 나머지로 계속', async () => {
  const db = fakeDb({}), logs = [];
  await collect({ db, fetch: async u => { if (u.includes('google')) throw new Error('blocked'); return fetchOk(u); }, ai: async d => ({ items: [{ i: 0, t: 'x', s: 'y', tag: 'FSD' }], tl: [], krcn: [] }), now: NOW, log: (m, d) => logs.push(d.host) });
  assert.deepEqual(logs, Array(4).fill('news.google.com')); assert.equal(db.st.v.items[0].src, 'Electrek');
});
await t('모으기: 예전 판(핵심 정리 없음)이면 본 기사 목록을 버리고 다시 만들되 이정표·승인은 유지', async () => {
  const db = fakeDb({ v: { items: [{ id: 'old', t: '정리 없는 예전 소식', at: NOW - H }], seen: ['테슬라fsdv15배포시작'], tl: [{ d: '2027.01', v: 'v16', t: '새 버전' }], krcn: { at: 1 } } }); let n = 0;
  await collect({ db, fetch: fetchOk, ai: async d => { n = d.items.length; return { items: [{ i: 0, t: 'x', s: 'y', pts: ['p'], own: '', tag: 'FSD' }], tl: [], krcn: [] }; }, now: NOW });
  assert.equal(n, 3); assert.equal(db.st.v.items.length, 1); assert.equal(db.st.v.tl.length, 1); assert.ok(db.st.v.krcn); assert.equal(db.st.v.v, 2);
});
await t('한국 승인 절차: 새 단계·현황 문장은 다른 매체 2곳 이상일 때만, 이미 있는 단계는 다시 안 넣음', async () => {
  const one = TASKS.tnews.check({ items: [], tl: [], krcn: [], kr: { steps: [{ t: '추가 보완', d: '2027.01' }], note: '국토부가 추가 자료를 요청했어요!', i: [2, 3] } }, D);
  assert.equal(one.kr, null);
  const two = TASKS.tnews.check({ items: [], tl: [], krcn: [], kr: { steps: [{ t: '추가 보완', d: '2027.01' }, { t: '날짜 틀림', d: '2027' }], note: '국토부가 추가 자료를 요청했어요!', i: [0, 1] } }, D);
  assert.deepEqual(two.kr.steps, [{ t: '추가 보완', d: '2027.01' }]); assert.equal(two.kr.note, '국토부가 추가 자료를 요청했어요.');
  const db = fakeDb({ v: { v: 2 } }); let sent;
  const ai = async d => { sent = d; return { items: [], tl: [], krcn: [], kr: { steps: [{ t: '보완 자료', d: '2026.12' }, { t: '추가 보완', d: '2027.01' }], note: '추가 자료를 검토하고 있어요', i: [0, 1] } }; };
  const r = await collect({ db, fetch: fetchOk, ai, now: NOW });
  assert.deepEqual(sent.krSteps, ['특례 신청 2026.10', '보완 자료 2026.12']); assert.equal(r.kr, true);
  assert.deepEqual(db.st.v.kr.steps, [{ t: '추가 보완', d: '2027.01' }]); assert.equal(db.st.v.kr.note, '추가 자료를 검토하고 있어요'); assert.equal(db.st.v.kr.src.length, 2);
});
await t('소프트웨어 업데이트: 다른 매체 2곳 이상·버전 모양 맞을 때만, 글은 짧게, 이미 있는 버전은 다시 안 넣음', async () => {
  const S = { v: '2027.2.1', d: '2027.01.10', t: '새해 업데이트.', pts: ['하나', '둘', '셋', '넷'], cars: ['HW3', 'HW4', 'a', 'b'], own: '', terms: [{ k: 'HW4', d: '새 주행 컴퓨터' }, { k: '', d: 'x' }], sum: '새해 첫 업데이트예요.', more: [{ t: '하나', d: '풀이' }, { t: '', d: 'x' }], kr: false };
  assert.equal(TASKS.tnews.check({ items: [], tl: [], krcn: [], sw: [{ ...S, i: [2, 3] }] }, D).sw.length, 0);
  const ok = TASKS.tnews.check({ items: [], tl: [], krcn: [], sw: [{ ...S, i: [0, 1] }, { ...S, v: '소문', i: [0, 1] }, { ...S, i: [0, 1] }] }, D).sw;
  assert.equal(ok.length, 1); assert.equal(ok[0].t, '새해 업데이트'); assert.equal(ok[0].pts.length, 3); assert.equal(ok[0].cars.length, 3); assert.equal(ok[0].terms.length, 1); assert.equal(ok[0].more.length, 1); assert.equal(ok[0].sum, '새해 첫 업데이트예요.');
  const db = fakeDb(); let sent;
  const r = await collect({ db, fetch: fetchOk, ai: async d => { sent = d; return { items: [], tl: [], krcn: [], sw: [{ ...S, i: [0, 1] }, { ...S, v: 'FSD v14.2 Lite', i: [0, 1] }] }; }, now: NOW });
  assert.ok(sent.sw.includes('2026.44.25')); assert.equal(r.sw, 1); assert.equal(db.st.v.sw.length, 1); assert.equal(db.st.v.sw[0].v, '2027.2.1'); assert.equal(db.st.v.sw[0].i, undefined); assert.ok(db.st.v.sw[0].src.length);
});
// 화면 쪽 합치기(브라우저 모듈이지만 firebase.js 는 demo 값만 쓰므로 가짜 location 으로 읽는다)
globalThis.location = { hostname: 'example.com', search: '' }; globalThis.sessionStorage = { getItem: () => null }; globalThis.localStorage = { getItem: () => null };
await t('타임라인: 서버 이정표 중 기존 버전은 빼고 날짜순, 중국산 승인 반영', async () => {
  const F = await import('../js/core/fsd.js').catch(e => ({ err: e }));
  if (F.err) { console.log('  건너뜀 (브라우저 전용 모듈):', F.err.message.slice(0, 60)); return; }
  const tl = F.timeline({ tl: [{ d: '2026.11', v: 'v15', t: '중복' }, { d: '2027.02', v: 'v16', t: '새' }] });
  assert.equal(tl.filter(x => x.v === 'v15').length, 1); assert.equal(tl.at(-1).v, 'v16');
  assert.equal(F.software({ sw: [{ v: '2027.2.1', d: '2027.01.10', t: 'x' }, { v: '2026.44.25', d: '2020.01', t: '중복' }] })[0].v, '2027.2.1'); assert.equal(F.software({}).length, 2);
  assert.equal(F.korea({}).at(-1).on, false); assert.equal(F.korea({ krcn: { at: 1 } }).at(-1).on, true);
});
console.log(`${n}개 통과, ${bad}개 실패`); process.exit(bad ? 1 : 0);
