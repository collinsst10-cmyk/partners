// 수요 분석 월간 자동 조사(v5.110) 테스트(외부 통신 없음, 모의 공급자). 실행: node tests/demand-research.test.mjs
import assert from 'node:assert';
import { finish, nums, found, research } from '../functions/lib/demand-research.js';
import { createAiService } from '../functions/lib/ai/service.js';
import { memoryAiStore } from '../functions/lib/ai/store.js';
import { memorySecrets } from '../functions/lib/secrets.js';
import { TASKS } from '../functions/lib/ai/tasks.js';
let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.stack?.split('\n').slice(0, 2).join(' ')); } };
const cite = (url, q) => ({ type: 'web_search_result_location', url, title: '기사', cited_text: q, encrypted_index: 'x' });
const T = (text, citations) => ({ type: 'text', text, ...(citations ? { citations } : {}) });
const A = 'https://news.example.kr/a', B = 'https://news.example.kr/b';
// 응답 모양: 형식 줄과 인용 붙은 문장이 여러 text 블록으로 나뉘어 온다
const blocks = [
  { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: '테슬라 중고 이전등록' } },
  { type: 'web_search_tool_result', tool_use_id: 's1', content: [] },
  T('### ITEM\nsection: models\ntitle: 중고 테슬라 이전등록 (2026년 11월)\nperiod: 2026년 11월\nsample: 국내 중고 테슬라 이전등록\nsource: 오토뉴스\nasOf: 2026-12-12\nurl: ' + A + '\nbody: '),
  T('중고 테슬라 이전등록은 1,512대로 전월보다 3.1% 늘었습니다.', [cite(A, '11월 테슬라 중고차 이전등록 대수는 1,512대로 전월 대비 3.1% 증가했다')]),
  T('\nseries: 모델Y:812, 모델3:540\nunit: 대\n'), T('모델Y 812대, 모델3 540대.', [cite(A, '모델Y가 812대, 모델3가 540대로 뒤를 이었다')]),
  T('\n### ITEM\nsection: segments\ntitle: 지어낸 숫자 자료\nperiod: 2026년\nsample: 구매자\nsource: 어딘가\nasOf: 2026-12-01\nurl: ' + B + '\nbody: '),
  T('30대가 45.5%입니다.', [cite(B, '30대 구매자가 가장 많았다')]),
  T('\n### ITEM\nsection: psychology\ntitle: 인용 없는 자료\nperiod: 2026년\nsample: 설문\nsource: 모름\nasOf: 2026-12-01\nbody: 배터리를 걱정합니다.\n'),
  T('### ITEM\nsection: models\ntitle: 이미 있는 자료\nperiod: 2026년 10월\nsample: 이전등록\nsource: 오토뉴스\nasOf: 2026-11-10\nurl: ' + A + '\nbody: '), T('10월 1,467대.', [cite(A, '10월 1,467대')]),
  T('\n### SUMMARY\nbody: 이전등록이 1,512대로 늘었습니다.\nbody: 50대가 20%로 늘었습니다.\nbody: 모델Y 매입을 늘립니다.\n'),
];
const have = [{ id: 'old1', title: '중고 테슬라 이전등록 (2026년 10월)', source: '오토뉴스', asOf: '2026-11-10' }];

console.log('[출처 확인]');
await t('숫자 읽기: 쉼표·연도·달·모델3 제외', () => {
  assert.deepEqual(nums('2026년 9월 모델3 1,467대, 58.2% 증가'), ['1467', '58.2']);
  assert.ok(found('이전등록 1,467대', '1467')); assert.ok(!found('11467대', '1467')); assert.ok(!found('58.21%', '58.2')); assert.ok(found('40대 남성', '40'));
});
await t('인용으로 숫자가 확인된 자료만 검토 대기로, 나머지는 이유와 함께 뺀다', () => {
  const o = finish(blocks, have);
  assert.equal(o.items.length, 1); const x = o.items[0];
  assert.equal(x.section, 'models'); assert.equal(x.kind, 'external'); assert.equal(x.url, A); assert.equal(x.series, '모델Y:812, 모델3:540'); assert.equal(x.unit, '대'); assert.ok(x.body.includes('1,512대'));
  assert.ok(x.cites.length >= 1 && x.cites.every(c => c.url === A));
  const why = Object.fromEntries(o.dropped.map(d => [d.title, d.why]));
  assert.match(why['지어낸 숫자 자료'], /확인 안 된 숫자\(45.5\)/); assert.equal(why['인용 없는 자료'], '출처 인용 없음'); assert.equal(why['이미 있는 자료'], '이미 있는 자료');
});
await t('결론은 통과한 자료에 있는 숫자만 남긴다', () => {
  const o = finish(blocks, have);
  assert.equal(o.summary, '이전등록이 1,512대로 늘었습니다.\n모델Y 매입을 늘립니다.');
});
await t('AI가 적은 링크가 인용 주소가 아니면 인용 주소로, replaces는 있는 자료 id만', () => {
  const b = [T('### ITEM\nsection: models\ntitle: 새 자료\nperiod: 11월\nsample: 등록\nsource: 기관\nasOf: 2026-12-10\nurl: https://evil.example/x\nreplaces: old1\nbody: '), T('1,512대.', [cite(A, '1,512대')]),
    T('\n### ITEM\nsection: models\ntitle: 새 자료2\nperiod: 11월\nsample: 등록\nsource: 기관2\nasOf: 2026-12-11\nreplaces: nope\nbody: '), T('812대.', [cite(B, '812대')])];
  const o = finish(b, have); assert.equal(o.items[0].url, A); assert.equal(o.items[0].replaces, 'old1'); assert.equal(o.items[1].replaces, undefined);
});
await t('새 자료 없음(NONE)이면 결과 없음', () => { const o = finish([T('### NONE')], have); assert.deepEqual([o.items.length, o.summary, o.dropped.length], [0, null, 0]); });

console.log('[AI 호출·비용]');
const SET = { enabled: true, provider: 'claude', model: 'claude-haiku-5-5', usdKrw: 1000, admin: { day: 5, monthWon: 5000, userDay: 5 } };
const ADMIN = { role: 'admin', email: 'system', who: 'dresearch' };
async function make(settings, handler) {
  const calls = [], store = memoryAiStore(structuredClone(settings)), secrets = memorySecrets(); await secrets.set(settings.provider, 'sk-test_SECRET_key_000000001');
  const fetch = async (u, o) => { const b = JSON.parse(o.body); calls.push(b); return new Response(JSON.stringify(handler(calls.length, b)), { status: 200 }); };
  return { calls, store, svc: createAiService({ store, secrets, fetch, now: () => Date.UTC(2026, 11, 16, 0), tasks: TASKS, baseUrl: 'http://mock' }) };
}
const usage = (i, o, s) => ({ input_tokens: i, output_tokens: o, server_tool_use: { web_search_requests: s } });
const data = { today: '2026-12-16', month: '2026-12', have };
await t('Opus·웹 검색 도구로 요청, 멈춤(pause_turn)이면 한 번 이어 받기, 검색 비용까지 정산', async () => {
  const half = blocks.slice(0, 4), rest = blocks.slice(4);
  const m = await make(SET, k => k === 1 ? { content: half, stop_reason: 'pause_turn', container: { id: 'c1' }, usage: usage(30000, 1000, 4) } : { content: rest, stop_reason: 'end_turn', usage: usage(20000, 1500, 2) });
  const r = await m.svc.run('run', { task: 'dresearch', data }, ADMIN);
  assert.equal(m.calls.length, 2); assert.equal(m.calls[0].model, 'claude-opus-5-5'); assert.equal(m.calls[0].tools[0].type, 'web_search_20260318');
  assert.equal(m.calls[1].messages.length, 2); assert.equal(m.calls[1].messages[1].role, 'assistant'); assert.equal(m.calls[1].container, 'c1');
  assert.equal(r.text.items.length, 1); assert.equal(r.text.searches, 6);
  // 토큰: 50,000×$4 + 2,500×$20 = $0.25, 검색 6×$0.01 = $0.06 → 310원
  assert.equal(r.cost, 310);
});
await t('예상 최대 비용에 검색·입력 여유가 들어가 월 한도가 작으면 호출 전에 막는다', async () => {
  const m = await make({ ...SET, admin: { day: 5, monthWon: 300, userDay: 5 } }, () => ({ content: [], usage: usage(1, 1, 0) }));
  await assert.rejects(m.svc.run('run', { task: 'dresearch', data }, ADMIN), e => e.code === 'quota'); assert.equal(m.calls.length, 0);
});
await t('OpenAI 설정이어도 이 작업은 Claude 키로만(없으면 호출 없이 안내)', async () => {
  const m = await make({ ...SET, provider: 'openai', model: 'gpt-6.3-astra' }, () => ({}));
  await assert.rejects(m.svc.run('run', { task: 'dresearch', data }, ADMIN), e => e.code === 'no-key'); assert.equal(m.calls.length, 0);
});

console.log('[저장]');
// 아주 작은 Firestore 흉내(문서 읽기·쓰기·일괄 처리)
function fakeDb(init) {
  const D = new Map(Object.entries(init)); let seq = 0;
  const doc = p => ({ path: p, id: p.split('/').pop(), get: async () => ({ data: () => D.get(p) }), set: async (v, o) => { D.set(p, o?.merge ? { ...(D.get(p) || {}), ...v } : v); } });
  const col = c => ({ doc: id => doc(`${c}/${id || `n${++seq}`}`), get: async () => ({ docs: [...D].filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.split('/')[1], data: () => v })) }) });
  return { D, doc, collection: col, batch: () => { const ops = []; return { set: (r, v, o) => ops.push(() => r.set(v, o)), delete: r => ops.push(() => D.delete(r.path)), commit: async () => { for (const f of ops) await f(); } }; } };
}
await t('지난 검토 대기는 지우고 새 결과를 검토 대기로, 상태 기록', async () => {
  const db = fakeDb({ 'insights/old1': { title: '중고 테슬라 이전등록 (2026년 10월)', source: '오토뉴스', asOf: '2026-11-10', kind: 'external', section: 'models' }, 'insights/d0': { title: '지난달 대기', draft: true } });
  let sent;
  const r = await research({ db, now: Date.UTC(2026, 11, 16, 0), ai: async d => { sent = d; return { ...finish(blocks, d.have), searches: 6, won: 310 }; } });
  assert.deepEqual(r, { added: 2, dropped: 3 }); assert.equal(sent.have.length, 1); assert.equal(sent.month, '2026-12');
  assert.ok(!db.D.has('insights/d0')); assert.ok(db.D.has('insights/old1'));
  const drafts = [...db.D].filter(([k, v]) => k.startsWith('insights/') && v.draft).map(([, v]) => v);
  assert.equal(drafts.length, 2); assert.ok(drafts.some(x => x.kind === 'hypothesis' && x.section === 'strategy' && x.title === '이번 달 수요 정리 (2026-12)'));
  const st = db.D.get('appSettings/demandResearch'); assert.equal(st.added, 2); assert.equal(st.won, 310); assert.equal(st.running, 0); assert.equal(st.dropped.length, 3);
});
await t('실패하면 기존 자료는 그대로, 오류만 기록', async () => {
  const db = fakeDb({ 'insights/d0': { title: '대기', draft: true } });
  await assert.rejects(research({ db, ai: async () => { throw new Error('AI 서비스가 꺼져 있습니다.'); } }));
  assert.ok(db.D.has('insights/d0')); assert.equal(db.D.get('appSettings/demandResearch').err, 'AI 서비스가 꺼져 있습니다.');
});

console.log(`\n${n}건 통과, ${bad}건 실패`); if (bad) process.exit(1);
