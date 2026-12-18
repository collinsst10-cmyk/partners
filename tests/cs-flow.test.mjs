// CONTENT STUDIO 전체 흐름(v4.79) 통합 테스트: 한 저장소 위에서 PHASE 01~12 모듈을 순서대로 잇는다.
// 소재 수집 → 아이디어 → 자동 운영 예약 → 프로젝트 → 예산 → 이미지 → 영상·음성 → 검수·수정 → 승인 → 게시 → 성과 → 다음 기획.
// 외부 통신·유료 호출 없음. AI 응답·이미지·음성·영상 렌더·YouTube 응답은 모두 모의(mock)다. 실제 품질·비용은 운영 검증이 필요하다.
import assert from 'node:assert/strict';
import { collectSources } from '../functions/lib/content-sources.js';
import { createVisual, IMG_MODELS, IMG_DEFAULT } from '../functions/lib/content-visual.js';
import { createMotion } from '../functions/lib/content-motion.js';
import { createPublish } from '../functions/lib/content-publish.js';
import { createStats, SLIM } from '../functions/lib/content-stats.js';
import { createPilot } from '../functions/lib/content-pilot.js';
import * as E from '../admin/js/cs-edit.js';
import * as U from '../admin/js/cs-pub.js';
import * as A from '../admin/js/cs-stats.js';
import * as O from '../admin/js/cs-opt.js';
import { memDb } from './helpers/memdb.mjs';

const db = memDb(), M0 = db.m, MON = Date.UTC(2026, 11, 21, 0); let T = MON; // 2026-12-21 월요일 09:00 KST
const P = id => M0.get(`contentProjects/${id}`), keys = pre => [...M0.keys()].filter(k => k.startsWith(pre));
const calls = { img: 0, tts: 0, veo: 0, render: [], concat: 0, post: 0, yt: 0, fetch: 0 };

/* ---------- 1. 소재 수집(모의 뉴스 응답) ---------- */
{
  const snap = p => ({ id: p.split('/').pop(), exists: M0.has(p), data: () => M0.get(p) && structuredClone(M0.get(p)) });
  const col = (c, w = []) => ({ doc: id => ({ path: `${c}/${id}` }), where: (f, op, v) => col(c, [...w, [f, op, v]]),
    get: async () => ({ docs: [...M0.keys()].filter(k => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).filter(k => w.every(([f, op, v]) => op === 'in' ? v.includes(M0.get(k)[f]) : M0.get(k)[f] === v)).map(snap) }) });
  const sdb = { collection: c => col(c), doc: p => ({ path: p, get: async () => snap(p) }), batch: () => { const ops = []; return { set: (r, d) => ops.push(() => M0.set(r.path, structuredClone(d))), delete: r => ops.push(() => M0.delete(r.path)), commit: async () => ops.forEach(f => f()) }; } };
  const rss = `<rss><channel><item><title>테슬라 배터리 10년 수명 연구 발표</title><link>https://news.example/battery</link><description>요약</description><pubDate>${new Date(T - 36e5).toUTCString()}</pubDate><source>매체</source></item></channel></rss>`;
  const r = await collectSources({ db: sdb, now: T, fetch: async url => { calls.fetch++; return url.includes('trends.google') ? { ok: true, text: async () => '<rss><channel></channel></rss>' } : { ok: true, text: async () => rss }; } });
  const S = keys('contentSources/').map(k => M0.get(k));
  assert.ok(r.added >= 1 && S.length >= 1); assert.ok(S.every(s => s.url && s.src), '소재마다 출처·원문');
}

/* ---------- 2. AI 아이디어(모의: 받아서 저장해 둔 상태) ---------- */
M0.set('contentIdeas/b1', { at: T, ideas: [{ id: 'i1', title: '테슬라 배터리, 10년 뒤엔?', cat: 'tesla_tech', state: 'saved', style: 'infographic', score: { fit: 8, fresh: 7 } }] });

/* ---------- 서버 모듈(한 저장소 공유, 외부 호출은 전부 모의) ---------- */
const png = (w, h) => { const b = Buffer.alloc(20000); b[0] = 0x89; b[1] = 0x50; b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const V = createVisual({ db, FieldValue: db.FieldValue, save: async () => {}, fx: async () => 1400, gen: () => ({ generate: async () => { calls.img++; return { bytes: png(1080, 1920), mime: 'image/png', usage: { candidatesTokenCount: 1290, promptTokenCount: 100 } }; } }) });
const fail = {}; let mt = 1e12, mn = 0, total = 0;
const render = { scene: async s => { calls.render.push(s.id); if (fail[s.id] > 0) { fail[s.id]--; throw new Error('boom'); } return { frames: 10, clipped: false, notes: [] }; },
  probe: async f => ({ ok: true, codec: 'h264', pix: 'yuv420p', w: 1080, h: 1920, fps: 30, dur: /final/.test(f) ? total : 3, black: [], acodec: 'aac', arate: 48000 }),
  thumb: async () => {}, concat: async () => { calls.concat++; }, trimVoice: async () => {}, audioDur: async () => 2.4, sfx: async () => {}, mix: async () => {}, audioStats: async () => ({ max: -3, mean: -16, silent: [] }) };
const M = createMotion({ db, FieldValue: db.FieldValue, render, fx: async () => 1400, now: () => (mt += 10), newId: () => `id${String(++mn).padStart(18, '0')}`, tmp: x => `/tmp/x/${x}`,
  veo: () => ({ start: async () => { calls.veo++; return 'op'; }, poll: async () => ({ done: true, bytes: Buffer.from('v') }) }),
  tts: () => ({ synth: async ({ ssml }) => { calls.tts++; return { bytes: Buffer.from('wav'), marks: [...ssml.matchAll(/<mark name="(c\d+)"/g)].map((m, i) => ({ name: m[1], t: i * 0.8 })) }; } }),
  store: { image: async () => Buffer.from('i'), put: async () => {}, get: async () => {}, write: async () => {}, putBytes: async () => {} } });
const drain = async () => { for (let i = 0; i < 80 && db.queue.length; i++) { const [pid, body] = db.queue.shift(); await M.work(pid, body); } };
const PUB = createPublish({ db, adapters: { youtube: { name: 'youtube', post: async () => { calls.post++; return { id: 'x', url: 'https://www.youtube.com/watch?v=x' }; } } }, settings: async () => ({ live: false, youtube: true }), now: () => T });
let views = 1840;
const ST = createStats({ db, now: () => T, yt: async ids => { if (!ids.length) return null; calls.yt++; return Object.fromEntries(ids.map(id => [id, { views, likes: 62, comments: 5 }])); } });
const PL = createPilot({ db, now: () => T, hooks: { publish: () => PUB.tick(), stats: () => ST.collect() }, ideas: null });

/* ---------- 3. 자동 운영: 오늘 만들 콘텐츠 예약(무료 소재만) ---------- */
M0.set('appSettings/contentPilot', { on: true, days: [0, 1, 2, 3, 4, 5, 6], monthGoal: 4, monthWon: 3000, perWon: 1500, platforms: ['yt_shorts', 'ig_reels'], topics: { listing: 0, guide: 100, care: 0, tesla_news: 0, brand: 0, market: 0 } });
M0.set('appSettings/contentStudio', { dayWon: 150, monthWon: 3000, aiVideo: false });
let r = await PL.tick();
assert.equal(r.task.type, 'guide'); assert.deepEqual(r.task.idea, { bid: 'b1', id: 'i1' }); assert.equal(r.task.capWon, 1500); assert.equal(r.task.state, 'proposed');
assert.equal((await PL.tick()).task, null, '하루 한 건: 같은 날 다시 돌려도 새로 예약하지 않는다'); assert.equal(keys('contentPilot/').length, 1);

/* ---------- 4. 콘텐츠 선택 → 프로젝트·제작 기획(모의 AI 기획) ---------- */
const sc = (id, role, dur, vis, sub, say, x = {}) => ({ id, role, dur, vis, sub, say, fact: 'none', ...x });
const plan = { title: '테슬라 배터리, 10년 뒤엔?', cta: 'PARTNERS에서 확인하기', boards: [
  { k: 'vert', scenes: [sc('a', 'hook', 3, 'typo', '배터리 10년 뒤엔?', '테슬라 배터리, 10년 뒤에는 어떨까요?'), sc('b', 'body', 4, 'ai_img', '주행거리 변화', '주행거리가 조금 줄어듭니다.', { prompt: 'battery cells macro' }), sc('c', 'proof', 3, 'ai_img', '20만 km에도 유지', '이십만 킬로미터에도 유지됩니다.', { prompt: 'highway at dusk' }), sc('d', 'ending', 3, 'typo', '지금 확인하세요', '')] },
  { k: 'carousel', scenes: [], pages: [{ id: 'p1', head: '배터리 10년 뒤엔?', body: '' }, { id: 'p2', head: '주행거리 변화', body: '' }] }] };
M0.set('contentProjects/proj01', { title: plan.title, type: 'guide', cat: 'tesla_tech', style: 'infographic', outs: ['yt_shorts', 'ig_reels', 'ig_carousel'], stage: 'planning', idea: { from: 'b1.i1' }, pilot: r.task.day, plan, audio: { voice: 'auto' }, cost: { actualWon: 0 }, createdAt: new Date(T), updatedAt: new Date(T) });
await PL.mark({ day: r.task.day, state: 'made', projectId: 'proj01' });
assert.equal(M0.get(`contentPilot/${r.task.day}`).state, 'made');

/* ---------- 5. 제작 예산 → 이미지: 승인액·하루 한도 안에서만, 같은 조건은 다시 과금하지 않음 ---------- */
const price = Math.ceil(IMG_MODELS[IMG_DEFAULT].usd * 1400), items = plan.boards[0].scenes.filter(s => s.vis === 'ai_img').map(s => ({ id: s.id, prompt: s.prompt, ratio: '9:16' }));
let v = await V.run({ pid: 'proj01', items, approvedWon: price }); // 승인액이 1장 값이면 1장만
assert.equal(v.status, 'over'); assert.equal(v.stop, 'approved'); assert.equal(calls.img, 1);
v = await V.run({ pid: 'proj01', items, approvedWon: price * 2 + 10 }); assert.equal(v.status, 'done'); assert.equal(calls.img, 2, '남은 1장만 이어서');
v = await V.run({ pid: 'proj01', items, approvedWon: price * 2 + 10 }); assert.equal(calls.img, 2, '중복 과금 방지: 같은 조건은 다시 만들지 않는다');
v = await V.run({ pid: 'proj01', items: [{ id: 'z', prompt: 'another scene', ratio: '9:16' }], approvedWon: 5000 }); // 하루 한도 150원(2장 110원 사용) → 차단
assert.equal(calls.img, 2, '예산 초과 차단: 하루 한도를 넘으면 호출하지 않는다'); assert.notEqual(v.status, 'done');

/* ---------- 6. 영상 + 음성·자막: 실패 장면만 재시도, 창을 닫아도 서버 작업은 이어짐 ---------- */
fail.c = 4; total = 13;
let j = await M.start({ pid: 'proj01', approvedWon: 500, by: 'boss' });
assert.equal(j.status, 'voicing'); await drain(); // 화면(브라우저)과 무관하게 서버 대기열이 처리한다
j = await M.status({ pid: 'proj01' }); assert.notEqual(j.status, 'done', '실패한 장면이 있으면 끝났다고 하지 않는다');
assert.ok(calls.tts >= 1); const before = calls.render.length, ttsBefore = calls.tts;
fail.c = 0; await M.retry({ pid: 'proj01' }); await drain(); j = await M.status({ pid: 'proj01' });
assert.equal(j.status, 'done'); assert.deepEqual(calls.render.slice(before), ['c'], '실패 단계 재시도: 실패한 장면만 다시 렌더'); assert.equal(calls.tts, ttsBefore, '음성은 다시 만들지 않는다');
assert.ok(P('proj01').video.vert.path.endsWith('.mp4')); assert.equal(calls.veo, 0, 'AI 영상은 기본 꺼짐');
await assert.rejects(M.start({ pid: 'nope', approvedWon: 0 }));

/* ---------- 7. 결과 검수 → 수정(부분 재생성) → 버전 ---------- */
M0.set('contentProjects/proj01', { ...P('proj01'), stage: 'review' });
const b = P('proj01').plan.boards[0], ops = E.parseEdit("3번 장면 5초로, '주행거리'를 '주행 가능 거리'로", { b, cur: 0 }), ed = E.applyOps(P('proj01'), 'vert', ops);
assert.deepEqual([...ed.changed].sort(), ['b', 'c', 'p2']); // 같은 낱말이 있는 카드뉴스 장도 함께 바뀐다 assert.equal(ed.ai.length, 0, '규칙으로 처리되는 수정은 AI를 부르지 않는다');
M0.set('contentProjects/proj01', { ...P('proj01'), vers: E.withVer(P('proj01'), '수정 전'), plan: ed.plan, approved: null });
const rb = calls.render.length; await M.start({ pid: 'proj01', approvedWon: 500 }); await drain();
assert.equal((await M.status({ pid: 'proj01' })).status, 'done'); assert.deepEqual([...new Set(calls.render.slice(rb))].sort(), ['b', 'c'], '부분 재생성: 바뀐 장면만 다시 렌더');
assert.equal(P('proj01').vers.length, 1); assert.equal(P('proj01').vers[0].plan.boards[0].scenes[2].dur, 3, '수정 전 버전 보관');
assert.ok(E.diff(P('proj01').vers[0].plan, P('proj01').plan).length >= 1);

/* ---------- 8. 최종 승인 → 게시 준비·게시 기록 ---------- */
const PJ = { ...P('proj01'), id: 'proj01' }, link = U.linkOf(PJ, 'youtube'), meta = { ...U.metaDraft(PJ, 'youtube'), link };
assert.match(link, /utm_source=youtube&utm_medium=content&utm_campaign=cs&utm_content=proj01/);
await assert.rejects(PUB.request({ pid: 'proj01', platform: 'youtube', meta, mode: 'manual', url: 'https://www.youtube.com/shorts/abcdefghijk' }), /최종 검토/); // 승인 전 게시 차단
M0.set('contentProjects/proj01', { ...P('proj01'), approved: { at: T, by: 'boss', vers: 1 } });
await assert.rejects(PUB.request({ pid: 'proj01', platform: 'youtube', meta, owner: true }), /꺼져/); // 자동 게시는 기본 꺼짐
r = await PUB.request({ pid: 'proj01', platform: 'youtube', meta, mode: 'manual', url: 'https://www.youtube.com/shorts/abcdefghijk', by: 'boss' });
assert.equal(r.state, 'posted'); assert.equal(P('proj01').stage, 'published');
await assert.rejects(PUB.request({ pid: 'proj01', platform: 'youtube', meta, mode: 'manual' }), /이미 YouTube/); // 중복 게시 방지
assert.equal(calls.post, 0, '실제 외부 게시 호출 없음');

/* ---------- 9. 성과 수집(모의 YouTube 응답) + PARTNERS 유입 ---------- */
T += 864e5; r = await PL.tick(); // 다음 날 아침: 게시 예약 처리 + 성과 수집 + 새 예약
assert.equal(calls.yt, 1); assert.equal(M0.get('contentStats/proj01_youtube').views, 1840); assert.equal(M0.get('contentStats/proj01_youtube').watchMin, null, '받지 못한 값은 0이 아니라 null');
assert.equal(r.task.needIdea, true, '이미 쓴 아이디어는 다시 쓰지 않고, 없으면 유료 생성 대신 대표에게 알린다');
const src = { source: 'youtube', medium: 'content', campaign: 'cs', content: 'proj01' };
const conv = A.convOf([{ t: 'visit', sid: 's1', src }, { t: 'view', sid: 's1', src }], [{ src }], []);
const stats = keys('contentStats/').map(k => M0.get(k)), L = keys('contentProjects/').map(k => ({ ...M0.get(k), id: k.split('/')[1] }));
const R = A.rowsOf(L, stats, conv), tot = A.totals(R);
assert.equal(R.length, 1); assert.equal(R[0].views, 1840); assert.equal(R[0].lead, 1); assert.equal(R[0].visit, 1); assert.equal(tot.views, 1840); assert.equal(R[0].hookQ, true);
assert.equal(R[0].cost, P('proj01').cost.actualWon); assert.ok(R[0].cost <= 150, '실제 비용은 하루 한도 안');

/* ---------- 10. 다음 기획 반영: 표본이 적으면 말하지 않고, 쌓이면 조언·후속편·AI 입력 ---------- */
assert.deepEqual(O.advise(R), []); assert.equal(O.perfBrief(R), null);
const more = [...R, ...[2600, 2900].map((n, i) => ({ ...R[0], id: `g${i}`, views: n })), ...[300, 400, 350].map((n, i) => ({ ...R[0], id: `c${i}`, type: 'care', style: 'news', views: n, hookQ: false, hook: '겨울 관리' }))];
assert.ok(O.advise(more).length >= 1); assert.ok(O.perfBrief(more).best.length >= 1); assert.ok(O.followUps(more, L).length >= 1);

/* ---------- 11. 목표·예산에 닿으면 자동 운영이 멈춘다 ---------- */
M0.set('appSettings/contentPilot', { ...M0.get('appSettings/contentPilot'), monthGoal: 1 });
T += 864e5; r = await PL.tick(); assert.equal(r.task, null); assert.match(r.why, /목표/);
assert.equal(T - MON, 2 * 864e5); assert.ok(SLIM.minGapMs > 0);
console.log(`cs-flow: 소재 ${keys('contentSources/').length}건 → 아이디어 → 예약 → 기획 → 이미지 ${calls.img}장 → 영상(렌더 ${calls.render.length}회·음성 ${calls.tts}회) → 수정 → 승인 → 게시 기록 → 성과 → 다음 기획 OK (모의 응답, 외부·유료 호출 0)`);
