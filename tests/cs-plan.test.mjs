// CONTENT STUDIO PHASE 04(v4.71): 제작 계획 AI 작업(cs_plan·cs_scene) 입력·검증, 보드 묶기, 시간·리소스·준비 상태 계산
import assert from 'node:assert/strict';
import { TASKS } from '../functions/lib/ai/tasks.js';
import * as C from '../admin/js/cs-config.js';

// 보드 묶기: Shorts·Reels는 한 세로 영상, 길이는 둘 다 맞는 권장 범위·더 짧은 최대
const B = C.boardsOf(['yt_shorts', 'ig_reels', 'ig_carousel', 'yt_post'], { vert: 999, carousel: 7 });
assert.deepEqual(B.map(b => b.k), ['vert', 'carousel', 'post']);
assert.equal(B[0].max, 180); assert.equal(B[0].len, 180, '최대 길이로 자름'); assert.equal(B[1].len, 7);
for (const k of Object.keys(C.FMT)) assert.ok(C.OUT[k] && C.BOARDS[C.FMT[k].board], k);
for (const [k] of C.STYLES) assert.ok(C.STYLE_SET[k]?.vis.every(v => C.visOf(v)), k);

const P = TASKS.cs_plan, d = { idea: { title: '배터리 10년', core: '테슬라 배터리 수명', hook: '10년 뒤 배터리는?' }, refs: [{ t: '배터리 기사', src: 'Electrek', at: '2026-12-10' }], style: 'infographic', preset: C.STYLE_SET.infographic,
  boards: [{ k: 'vert', outs: ['yt_shorts', 'ig_reels'], len: 40 }, { k: 'carousel', outs: ['ig_carousel'], len: 5 }, { k: 'bad', len: 3 }], vis: ['typo', 'motion', 'ai_vid', 'nope'], cap: 2000 };
const b = P.build(d);
assert.equal(b.data.boards.length, 2, '모르는 보드 제외'); assert.match(b.instructions, /ai_vid=/); assert.doesNotMatch(b.instructions, /nope/);
assert.ok(JSON.stringify(b.data).length < P.maxIn, '입력 한도 안');
const raw = { title: '배터리, 10년 뒤엔?!', goal: '목표', message: '메시지', hook: 'Hook', script: '대본', ending: '끝', cta: '', music: '피아노', refs: [0, 5], checks: ['수치 확인'],
  boards: [{ k: 'vert', scenes: [{ role: 'hook', dur: 3.4, shot: '숫자 화면', vis: 'ai_img', imgP: 'battery', vidP: '', say: '추천합니다!', sub: '10년', fx: '컷', sfx: '', refs: [0, 9], fact: true }, { role: 'x', dur: 0, vis: 'zzz', say: '설명' }], pages: [{ head: 'x' }], text: 'no' },
    { k: 'carousel', scenes: [{ say: 'x' }], pages: [{ role: 'cover', head: '표지', sub: '', layout: '중앙', img: '', imgP: '', vis: 'typo', refs: [], fact: false }], text: '' }, { k: 'long', scenes: [{ say: 'x' }] }] };
const o = P.check(raw, d);
assert.equal(o.title, '배터리, 10년 뒤엔?'); assert.deepEqual(o.refs, [0]);
assert.equal(o.boards.length, 2); const v = o.boards[0];
assert.equal(v.pages.length, 0, '영상 보드는 장 없음'); assert.equal(v.scenes[0].dur, 3); assert.deepEqual(v.scenes[0].refs, [0]); assert.equal(v.scenes[0].say, '권합니다.');
assert.equal(v.scenes[0].vis, 'typo', '등급 밖 방식(ai_img)은 첫 허용 방식으로'); assert.equal(v.scenes[1].role, 'body'); assert.equal(v.scenes[1].dur, 5, '0초는 기본 5초'); assert.equal(v.scenes[1].vis, 'typo');
assert.equal(o.boards[1].scenes.length, 0); assert.equal(o.boards[1].pages[0].head, '표지');
assert.throws(() => P.check({ boards: [] }, d), /제작 계획/);

const S = TASKS.cs_scene, sd = { kind: 'page', index: 2, item: { head: '전', role: 'info' }, note: '짧게', plan: { title: 't', board: 'carousel' }, style: 'news', vis: ['typo'] };
assert.match(S.build(sd).instructions, /이미지 한 장/);
const so = S.check({ scene: { say: '' }, page: { role: 'info', head: '새 문구', sub: '', layout: '', img: '', imgP: '', vis: 'ai_vid', refs: [], fact: false } }, sd);
assert.equal(so.page.head, '새 문구'); assert.equal(so.page.vis, 'typo');
assert.throws(() => S.check({ scene: {}, page: { head: '' } }, sd), /장면/);

// 화면 계산(cs-board.js): 순서·길이 변경 → 시간 재계산, 리소스, 준비 상태
const M = await import('../admin/js/cs-board.js');
{
  const plan = M.fromAi(o, [{ t: '배터리 기사' }], { est: 100, actual: 40, cached: false });
  const vb = plan.boards[0]; assert.equal(vb.scenes[1].s, 3); assert.equal(vb.scenes[1].e, 8); assert.equal(vb.scenes[0].fact, 'need');
  vb.scenes.reverse(); assert.equal(M.retime(vb), 8); assert.equal(vb.scenes[0].e, 5);
  const r = M.resources(plan); assert.equal(r.vis.typo, 3); assert.equal(r.scenes, 2); assert.equal(r.pages, 1);
  const R = M.readiness(plan); assert.ok(R.some(([ok, t]) => !ok && /길이 8초 \/ 목표 40초/.test(t))); assert.ok(R.some(([ok, t]) => !ok && /사실 확인 남음 2건/.test(t)));
}

// v4.72 VISUAL ENGINE 출처 배정: 매물 콘텐츠는 AI 이미지 금지(실제 사진·그래픽만), 일반 콘텐츠는 aiMax까지만 AI
{
  const M = await import('../admin/js/cs-board.js');
  const mk = vis => ({ boards: [{ k: 'carousel', scenes: [], pages: vis.map((v, i) => ({ id: `x${i}`, vis: v })) }] });
  const L = M.pickSources(mk(['real', 'ai_img', 'typo', 'ai_img']), { photos: [{ id: 'a', url: 'u1' }, { id: 'b', url: 'u2' }], listing: true, aiMax: 5 });
  assert.deepEqual(L.map(z => z[2].src), ['listing', 'listing', 'graphic', 'listing']);
  assert.ok(!L.some(z => z[2].src === 'ai'));
  const G = M.pickSources(mk(['ai_img', 'ai_img', 'licensed', 'real']), { aiMax: 1, assets: [{ id: 's1', reusable: true, ratio: '4:5', path: 'content/p/s1.png' }] });
  assert.deepEqual(G.map(z => z[2].src), ['ai', 'graphic', 'asset', 'graphic']);
  assert.equal(G[3][2].need, '실제 사진 필요');
  const S = M.autoSetup({ type: 'listing_new' }); assert.equal(S.aiMax, 0); assert.equal(M.autoSetup({ type: 'nope' }).type, 'guide');
  assert.equal(M.typeOf({ cat: 'market' }), 'market');
  assert.equal(M.imgWon(2, 'gemini-2.5-flash-image', 1400), Math.ceil(2 * 0.039 * 1400));
}
console.log('cs-plan: 제작 계획 AI 작업·보드·시간·리소스 OK');
