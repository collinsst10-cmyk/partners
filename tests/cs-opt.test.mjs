// CONTENT STUDIO PHASE 11(v4.78) AI OPTIMIZATION: 실제 성과 비교(최소 표본)·조언·후속 추천·저성과 개선·AI 아이디어 입력
import assert from 'node:assert/strict';
import * as O from '../admin/js/cs-opt.js';
import { TASKS } from '../functions/lib/ai/tasks.js';

const row = (id, type, style, views, x = {}) => ({ id, title: `콘텐츠 ${id}`, type, style, views, cost: 200, len: 30, hook: '첫 장면', hookQ: false, hookN: false, avgViewSec: 15, lead: 0, visit: 0, ...x });
// 표본이 부족하면 아무 말도 하지 않는다
assert.deepEqual(O.advise([]), []); assert.deepEqual(O.advise([row('a', 'guide', 'viral', 100), row('b', 'care', 'news', 9000)]), []);
assert.equal(O.perfBrief([row('a', 'guide', 'viral', 100)]), null); assert.equal(O.insights([row('a', 'guide', 'viral', null)]).measured, 0);
assert.equal(O.lenOf(20), '20초 이하'); assert.equal(O.lenOf(41), '41~60초'); assert.equal(O.lenOf(300), '60초 넘음');

const R = [
  row('g1', 'guide', 'viral', 3000, { hookQ: true, hook: '10년 뒤 배터리는?', len: 18 }), row('g2', 'guide', 'viral', 2600, { hookN: true, hook: '3가지만 기억하세요', len: 20 }), row('g3', 'guide', 'viral', 2800, { hookQ: true, len: 19 }),
  row('c1', 'care', 'news', 400, { len: 55, cost: 600 }), row('c2', 'care', 'news', 500, { len: 50, cost: 600 }), row('c3', 'care', 'news', 300, { len: 58, cost: 600, hook: '겨울철 배터리 관리 방법을 차근차근 알려 드립니다', avgViewSec: 8 }),
  row('x1', 'brand', 'news', null), // 성과를 받지 못한 콘텐츠는 비교에서 빠진다
];
const I = O.insights(R);
assert.equal(I.n, 7); assert.equal(I.measured, 6); assert.equal(I.enough, true);
assert.equal(I.type.best.k, 'guide'); assert.equal(I.type.worst.k, 'care'); assert.equal(I.style.best.k, 'viral'); assert.ok(I.type.r > 6);
assert.deepEqual(I.hook.n, [3, 3]); assert.equal(I.hook.with, 2800); assert.equal(I.hook.without, 400); assert.equal(I.hook.ex[0], '10년 뒤 배터리는?');
assert.equal(I.len.best.k, '20초 이하'); assert.equal(I.value.best.k, 'viral'); assert.ok(I.value.best.per1000 > I.value.worst.per1000);
assert.deepEqual(I.top.map(r => r.id), ['g1', 'g3', 'g2']); assert.deepEqual(I.low.map(r => r.id), ['c3', 'c1', 'c2']);
const fix = I.low[0].fix; assert.ok(fix.some(f => /질문이나 숫자/.test(f))); assert.ok(fix.some(f => /16자/.test(f))); assert.ok(fix.length <= 3);
// 조언: 이름으로 바꿔 보여 주고, 저성과 콘텐츠는 링크용 pid를 단다
const name = { type: k => ({ guide: '구매 가이드', care: '차량 관리법' })[k] || k, style: k => k.toUpperCase() };
const A = O.advise(R, name);
assert.ok(A.some(a => /'구매 가이드' 주제가 가장 많이/.test(a.t) && /차량 관리법/.test(a.why))); assert.ok(A.some(a => /VIRAL/.test(a.t))); assert.ok(A.some(a => /질문·숫자로 시작한/.test(a.t)));
assert.ok(A.some(a => /20초 이하/.test(a.t))); assert.ok(A.length <= 6); assert.ok(!A.some(a => /예상|보장|될 거/.test(`${a.t}${a.why}`)), '예측 표현 없음');
assert.ok(O.advise([...R, row('z', 'care', 'news', 100)], name).some(a => a.pid));
// 차이가 작으면(15% 이내) 말하지 않는다
const flat = ['a', 'b', 'c'].map(k => row(k, 'guide', 'viral', 1000)).concat(['d', 'e', 'f'].map(k => row(k, 'care', 'news', 1050)));
assert.ok(!O.advise(flat, name).some(a => /주제가 가장/.test(a.t)));
// 후속 추천: 잘 된 콘텐츠만, 이미 후속을 만든 것은 제외
const F = O.followUps(R, [{ follow: 'g1', stage: 'planning' }, { follow: 'g3', stage: 'archived' }]);
assert.deepEqual(F.map(f => f.follow), ['g3', 'g2']); assert.match(F[0].title, /후속편$/); assert.equal(F[0].style, 'viral'); assert.match(F[0].why, /조회 2,800회/); assert.equal(O.followUps([row('a', 'guide', 'viral', 10)]).length, 0);
// AI 아이디어 입력: 짧은 요약만, 서버가 다시 걸러 낸다
const B = O.perfBrief(R, name); assert.equal(B.n, 6); assert.equal(B.best.length, 3); assert.equal(B.weak.length, 3); assert.ok(B.notes.length >= 3); assert.ok(JSON.stringify(B).length < 2500);
const T = TASKS.cs_ideas, b1 = T.build({ dir: 'auto', n: 3, perf: { ...B, best: [{ title: 'x'.repeat(200), views: '3000', evil: '<script>' }], notes: ['a'.repeat(500), 5] } }), b0 = T.build({ dir: 'auto', n: 3 });
assert.match(b1.instructions, /data\.perf는 우리 채널의 실제 성과/); assert.doesNotMatch(b0.instructions, /data\.perf/); assert.equal(b0.data.perf, undefined);
assert.equal(b1.data.perf.best[0].title.length, 60); assert.equal(b1.data.perf.best[0].views, 3000); assert.equal(b1.data.perf.best[0].evil, undefined); assert.equal(b1.data.perf.notes.length, 1); assert.equal(b1.data.perf.notes[0].length, 140);
assert.equal(T.build({ perf: { n: 0 } }).data.perf, undefined); assert.ok(JSON.stringify(b1.data).length < T.maxIn);
console.log('cs-opt: 최소 표본·주제/스타일/첫 장면/길이/비용 비교·저성과 개선·후속 추천·AI 아이디어 입력 OK');
