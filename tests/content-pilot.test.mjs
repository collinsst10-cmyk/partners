// CONTENT STUDIO PHASE 12(v4.79) AUTO PILOT: 운영 방향 정리·주제 비중·예약 조건(요일·목표·예산·중지)·무료 소재 선택·하루 한 건·작업 처리·기록, 유료 호출 없음
import assert from 'node:assert/strict';
import { createPilot, normalize, nextTopics, due, dayId, PDEF, TOPICS } from '../functions/lib/content-pilot.js';
import * as UI from '../admin/js/cs-pilot.js';
import { memDb } from './helpers/memdb.mjs';

// 설정 정리: 범위 밖 값·모르는 형식 제거, 기본은 꺼짐
let s = normalize({ on: 'yes', monthGoal: 999, perWon: 99999, days: [1, 1, 9, '3'], platforms: ['yt_shorts', 'tiktok'], topics: { guide: 500, nope: 3 } });
assert.equal(s.on, false); assert.equal(s.monthGoal, 60); assert.equal(s.perWon, 15000); assert.deepEqual(s.days, [1, 3]); assert.deepEqual(s.platforms, ['yt_shorts']); assert.equal(s.topics.guide, 100); assert.equal(s.topics.nope, undefined);
assert.equal(normalize().on, false); assert.equal(normalize().autoIdeas, false); assert.deepEqual(Object.keys(UI.TOPICS), Object.keys(TOPICS)); assert.deepEqual(UI.PDEF.topics, PDEF.topics);
// 주제 비중: 덜 만든 주제부터, 비중 0은 제외
s = normalize({ on: true, topics: { listing: 50, guide: 50, care: 0, tesla_news: 0, brand: 0, market: 0 } });
assert.deepEqual(nextTopics(s, {}), ['listing', 'guide']); assert.deepEqual(nextTopics(s, { listing: 2 }), ['guide', 'listing']); assert.deepEqual(nextTopics(normalize({ topics: Object.fromEntries(Object.keys(TOPICS).map(k => [k, 0])) }), {}), []);
// 예약 조건
const MON = Date.UTC(2026, 11, 21, 0), TUE = MON + 864e5; // 2026-12-21 월요일 09:00 KST
s = normalize({ on: true, days: [1, 3, 5], monthGoal: 2, monthWon: 5000, perWon: 2000 });
assert.equal(due(s, { now: MON }).ok, true); assert.match(due(s, { now: TUE }).why, /요일/); assert.match(due({ ...s, on: false }, { now: MON }).why, /꺼짐/); assert.match(due({ ...s, paused: true }, { now: MON }).why, /중지/);
assert.match(due(s, { now: MON, made: 2 }).why, /목표/); assert.match(due(s, { now: MON, spent: 3500 }).why, /예산/); assert.match(due(s, { now: MON, hasToday: true }).why, /이미/); assert.equal(dayId(MON), '20261221');
assert.equal(UI.nextDay({ days: [new Date().getDay()] }), '오늘'); assert.equal(UI.nextDay({ days: [] }), '');

function setup(settings, { ideas = null } = {}) {
  const db = memDb(); let t = MON; const calls = { publish: 0, stats: 0, ideas: 0 };
  db.m.set('appSettings/contentPilot', settings);
  const P = createPilot({ db, now: () => t, hooks: { publish: async () => { calls.publish++; return { posted: 0, unknown: 0 }; }, stats: async () => { calls.stats++; return { youtube: 2, instagram: 0 }; } }, ideas: ideas && (async x => { calls.ideas++; return ideas(x); }) });
  return { db, P, calls, go: ms => { t += ms; }, now: () => t };
}
const day = n => new Date(MON - n * 864e5);
// 1) 꺼져 있으면 예약하지 않지만 게시 예약 처리·성과 수집은 돈다
{
  const { db, P, calls } = setup({ on: false });
  const r = await P.tick(); assert.equal(r.task, null); assert.match(r.why, /꺼짐/); assert.deepEqual(calls, { publish: 1, stats: 1, ideas: 0 });
  assert.ok(db.m.get('appSettings/contentPilotState').log.some(l => /성과 수집: 2건/.test(l.t))); assert.equal([...db.m.keys()].filter(k => k.startsWith('contentPilot/')).length, 0);
}
// 2) 매물 주제: 가격 인하 > 신규 > 장기. 이미 만든 매물은 건너뛴다. 하루 한 건
{
  const { db, P, go } = setup({ on: true, days: [1, 2], platforms: ['yt_shorts'], perWon: 1500, topics: { listing: 100, guide: 0, care: 0, tesla_news: 0, brand: 0, market: 0 } });
  db.m.set('vehicles/v1', { published: true, status: 'available', year: 2022, model: 'Model 3', trim: 'Long Range', showDrop: true, priceWas: 4000, price: 3890, priceDropAt: day(2), publishedAt: day(40) });
  db.m.set('vehicles/v2', { published: true, status: 'available', model: 'Model Y', publishedAt: day(3) });
  db.m.set('vehicles/v3', { published: true, status: 'sold', model: 'Model S', publishedAt: day(1) }); db.m.set('vehicles/v4', { published: true, status: 'available', isTest: true, model: 'X', publishedAt: day(1) });
  let r = await P.tick(); assert.equal(r.task.type, 'price_drop'); assert.equal(r.task.vid, 'v1'); assert.match(r.task.title, /2022년식 Model 3 Long Range 가격 인하/); assert.equal(r.task.capWon, 1500); assert.deepEqual(r.task.outs, ['yt_shorts']); assert.equal(r.task.state, 'proposed');
  assert.equal((await P.tick()).task, null, '같은 날 두 번 돌아도 한 건');
  await P.mark({ day: '20261221', state: 'made', projectId: 'proj1' }); db.m.set('contentProjects/proj1', { type: 'price_drop', vid: 'v1', stage: 'planning' });
  await assert.rejects(P.mark({ day: '20261221', state: 'made' }), /이미 처리/); await assert.rejects(P.mark({ day: 'x', state: 'made' }), /잘못된/);
  go(864e5); r = await P.tick(); assert.equal(r.task.type, 'listing_new'); assert.equal(r.task.vid, 'v2'); assert.equal(r.made, 1);
  const st = db.m.get('appSettings/contentPilotState'); assert.ok(st.log.some(l => /제작 시작: 2022년식/.test(l.t))); assert.ok(st.log.some(l => /오늘 작업 예약: Model Y/.test(l.t))); assert.ok(st.log.length <= 40);
}
// 3) 아이디어 주제: 저장한 아이디어 우선, 이미 쓴 아이디어 제외. 없으면 '아이디어 필요'(자동 유료 생성 없음). 지난 작업은 정리
{
  const { db, P, calls, go } = setup({ on: true, days: [1, 2, 3, 4, 5], topics: { listing: 0, guide: 100, care: 0, tesla_news: 0, brand: 0, market: 0 }, autoIdeas: true });
  db.m.set('contentIdeas/b1', { ideas: [{ id: 'i1', title: '배터리 10년', cat: 'tesla_tech', state: 'new', score: { a: 5, b: 5 } }, { id: 'i2', title: '충전 요금 아끼기', cat: 'tesla_guide', state: 'saved', score: { a: 3, b: 3 } }, { id: 'i3', title: '관리법', cat: 'tesla_life', state: 'new' }, { id: 'i4', title: '버린 것', cat: 'tesla_tech', state: 'dismissed' }] });
  let r = await P.tick(); assert.deepEqual(r.task.idea, { bid: 'b1', id: 'i2' }); assert.match(r.task.why, /저장해 둔/);
  db.m.set('contentProjects/pa', { idea: { from: 'b1.i2' }, stage: 'review' }); db.m.set('contentProjects/pb', { idea: { from: 'b1.i1' }, stage: 'review' });
  go(864e5); r = await P.tick(); assert.equal(r.task.needIdea, true); assert.match(r.task.why, /AI 아이디어를 받아/); assert.equal(calls.ideas, 0, 'ideas 어댑터가 없으면 autoIdeas를 켜도 호출 없음');
  go(4 * 864e5); await P.tick(); assert.equal(db.m.get('contentPilot/20261221').state, 'expired'); assert.equal(db.m.get('contentPilot/20261222').state, 'expired');
}
// 4) AI 아이디어 자동 생성은 어댑터가 연결되고 autoIdeas를 켠 경우에만(모의)
{
  const a = setup({ on: true, days: [1], topics: { listing: 0, guide: 100 }, autoIdeas: true }, { ideas: async () => ({ idea: { bid: 'bx', id: 'n1' }, title: '새 아이디어' }) });
  const r = await a.P.tick(); assert.equal(a.calls.ideas, 1); assert.equal(r.task.title, '새 아이디어'); assert.equal(r.task.needIdea, false);
  const b = setup({ on: true, days: [1], topics: { listing: 0, guide: 100 }, autoIdeas: false }, { ideas: async () => ({ idea: { bid: 'bx', id: 'n1' }, title: 'x' }) });
  assert.equal((await b.P.tick()).task.needIdea, true); assert.equal(b.calls.ideas, 0);
}
// 5) 뉴스 주제는 최근 3일 소식, 목표·예산에 닿으면 멈춤, 일시 중지·다시 시작
{
  const { db, P, go } = setup({ on: true, days: [1, 2, 3], monthGoal: 1, monthWon: 3000, perWon: 2000, topics: { listing: 0, guide: 0, tesla_news: 100 } });
  db.m.set('contentSources/s1', { kind: 'news', t: '오래된 소식', pubAt: day(9) }); db.m.set('contentSources/s2', { kind: 'news', t: 'FSD 새 버전 배포', url: 'https://example.com/a', pubAt: day(1) }); db.m.set('contentSources/s3', { kind: 'trend', t: '트렌드', pubAt: day(0) });
  let r = await P.tick(); assert.equal(r.task.src.id, 's2'); assert.match(r.task.why, /원문을 확인/);
  await P.mark({ day: r.day, state: 'dismissed' }); go(864e5);
  db.m.set('contentLedger/m202612', { won: 1500 }); r = await P.tick(); assert.equal(r.task, null); assert.match(r.why, /예산/);
  db.m.set('contentLedger/m202612', { won: 0 }); db.m.set('appSettings/contentPilot', { ...db.m.get('appSettings/contentPilot'), paused: true }); assert.match((await P.tick()).why, /중지/);
  db.m.set('appSettings/contentPilot', { ...db.m.get('appSettings/contentPilot'), paused: false }); r = await P.tick(); assert.ok(r.task); await P.mark({ day: r.day, state: 'made', projectId: 'p9' });
  go(864e5); r = await P.tick(); assert.match(r.why, /목표 1개 달성/);
}
// 6) 훅이 실패해도 예약은 계속된다
{
  const db = memDb(); db.m.set('appSettings/contentPilot', { on: true, days: [1], topics: { listing: 0, guide: 100 } });
  const P = createPilot({ db, now: () => MON, hooks: { publish: async () => { throw new Error('x'); }, stats: async () => ({ skipped: true }) } });
  const r = await P.tick(); assert.ok(r.task); assert.ok(r.log.some(l => /게시 예약: 실패/.test(l))); assert.ok(r.log.some(l => /최근에 받음/.test(l)));
}
console.log('content-pilot: 운영 방향·주제 비중·예약 조건·무료 소재·하루 한 건·작업 처리·기록·유료 호출 없음 OK');
