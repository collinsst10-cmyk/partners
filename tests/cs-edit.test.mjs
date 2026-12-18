// CONTENT STUDIO PHASE 08(v4.75) AUTO EDITOR: 자동 점검, 수정 요청 해석, 부분 수정, 비용, 버전·비교
import assert from 'node:assert/strict';
import * as E from '../admin/js/cs-edit.js';

const sc = (id, role, dur, say, sub, x = {}) => ({ id, role, dur, say, sub, vis: 'typo', fact: 'none', asset: { src: 'graphic' }, ...x });
const mk = () => ({ id: 'p1', style: 'infographic', type: 'guide', audio: { voice: 'ko-KR-Neural2-A' }, plan: { title: '배터리', message: 'm', boards: [
  { k: 'vert', len: 20, scenes: [sc('a', 'hook', 5, '', '테슬라 배터리는 오래 쓰면 어떻게 될지 알아봅니다'), sc('b', 'body', 4, '주행거리가 조금 줄어듭니다.', '주행거리 변화', { fact: 'need' }), sc('c', 'body', 2, '이 장면은 말이 아주 길어서 두 초 안에는 다 읽을 수가 없습니다 정말로', '긴 말'), sc('d', 'info', 4, '끝', '끝')], pages: [] },
  { k: 'carousel', len: 2, scenes: [], pages: [{ id: 'x', role: 'cover', head: '표지 문구', sub: '설명' }, { id: 'y', role: 'info', head: '', sub: '' }] }] } });

// 자동 점검: 확인 필요가 맨 앞, 훅·말 길이·마무리·사실 확인
let P = mk(), A = E.analyze(P, { audio: false, music: null, qc: { notes: ['음성 누락 장면 1개'] } });
assert.equal(A[0].lv, 'bad'); assert.ok(A.some(c => /사실 확인/.test(c.t) && c.i === 1));
assert.ok(A.some(c => /첫 장면이 5초/.test(c.t))); assert.ok(A.some(c => /16자/.test(c.t))); assert.ok(A.some(c => /질문이나 숫자/.test(c.t)));
assert.ok(A.some(c => /3번 장면: 말이/.test(c.t))); assert.ok(A.some(c => /마무리 장면/.test(c.t))); assert.ok(A.some(c => /빈 장/.test(c.t) && c.bk === 'carousel'));
assert.ok(A.some(c => /음성이 없어요/.test(c.t))); assert.ok(A.some(c => /자동 검사: 음성 누락/.test(c.t)));
assert.equal(E.analyze({ plan: { boards: [{ k: 'vert', scenes: [sc('a', 'hook', 3, '10년 뒤엔?', '10년 뒤엔?'), sc('b', 'ending', 3, '확인하세요', '확인')], pages: [] }] } }).length, 0);

// 수정 요청 해석(무료 규칙) → 못 푸는 문장 수정은 AI 작업
const b = P.plan.boards[0];
let ops = E.parseEdit("3번 장면 5초로, '주행거리'를 '주행 가능 거리'로, 음악 빼줘, 첫 장면을 질문으로 시작하게", { b, cur: 1 });
assert.deepEqual(ops.map(o => o.k), ['dur', 'text', 'audio', 'ai']);
assert.equal(ops[0].i, 2); assert.equal(ops[0].dur, 5); assert.equal(ops[1].from, '주행거리'); assert.equal(ops[1].all, true); assert.equal(ops[2].patch.music, 'none'); assert.equal(ops[3].i, 0);
assert.equal(E.parseEdit('마지막 장면 삭제', { b, cur: 0 })[0].i, 3); assert.equal(E.parseEdit('더 쉽게 말해줘', { b, cur: 2 })[0].i, 2);
assert.deepEqual(E.parseEdit('자막 크게. 효과음 빼줘. 다른 목소리로 바꿔줘', { b }).map(o => o.patch), [{ cap: 'VIRAL' }, { sfx: false }, { voice: 'next' }]);
assert.equal(E.parseEdit('2번 장면 그래픽으로', { b })[0].k, 'graphic'); assert.equal(E.parseEdit('   ', { b }).length, 0);
assert.equal(E.parseEdit('자막 짧게 바꿔줘', { b, cur: 1 })[0].k, 'ai', '문장을 고치는 자막 요청은 AI');

// 적용: 원본은 그대로, 바뀐 장면만 표시, 시간 다시 계산
let r = E.applyOps(P, 'vert', ops);
assert.equal(P.plan.boards[0].scenes[2].dur, 2, '원본 유지'); assert.equal(r.plan.boards[0].scenes[2].dur, 5);
assert.equal(r.plan.boards[0].scenes[1].say, '주행 가능 거리가 조금 줄어듭니다.'); assert.equal(r.plan.boards[0].scenes[1].sub, '주행 가능 거리 변화');
assert.deepEqual(r.changed.sort(), ['b', 'c']); assert.equal(r.audio.music, 'none'); assert.equal(r.audioChanged, true); assert.equal(r.ai.length, 1);
assert.equal(r.plan.boards[0].scenes[3].s, 14, '시작 시각 재계산');
assert.equal(E.applyOps(P, 'vert', [{ k: 'audio', patch: { voice: 'next' } }]).audio.voice, 'ko-KR-Neural2-B');
const del = E.applyOps(P, 'vert', E.parseEdit('2번 장면 삭제, 4번 장면 삭제', { b }));
assert.deepEqual(del.plan.boards[0].scenes.map(x => x.id), ['a', 'c'], '뒤에서부터 지워 번호가 밀리지 않는다');
// AI 결과 넣기: id·이미지 유지, 확인했던 사실은 다시 확인으로
const p2 = E.applyOps(P, 'vert', []).plan; p2.boards[0].scenes[0].fact = 'ok';
assert.equal(E.applyAi(p2, 'vert', 0, { say: '10년 탄 테슬라, 배터리는?', sub: '10년 뒤엔?', dur: 3 }), 'a');
assert.equal(p2.boards[0].scenes[0].id, 'a'); assert.equal(p2.boards[0].scenes[0].sub, '10년 뒤엔?'); assert.equal(p2.boards[0].scenes[0].fact, 'need'); assert.equal(p2.boards[0].scenes[0].asset.src, 'graphic');

// 비용: AI 다시 쓰기 수 × 단가 + (영상) 음성·렌더. 음악만 바꾸면 음성 비용 없음
assert.deepEqual(E.editCost(ops, { sceneWon: 30, ttsWon: 40, renderWon: 10, video: true }), { ai: 30, tts: 40, render: 10, total: 80 });
assert.equal(E.editCost([{ k: 'audio', patch: { music: 'none' } }], { sceneWon: 30, ttsWon: 40, renderWon: 10, video: true }).total, 10);
assert.equal(E.editCost(ops, { sceneWon: 30, ttsWon: 40, renderWon: 10, video: false }).total, 30);
assert.match(E.opLabel(ops[0]), /3번 장면: 5초로/); assert.match(E.opLabel(ops[1]), /전체/);

// 버전: 최근 6개, 비교, 되돌릴 재료가 온전하다
let vers = []; for (let i = 0; i < 8; i++) { vers = E.withVer({ ...P, vers }, `v${i}`, 1000 + i); }
assert.equal(vers.length, E.VER_MAX); assert.equal(vers[0].note, 'v2'); assert.notEqual(vers[5].plan, P.plan); assert.deepEqual(vers[5].plan, P.plan);
const d = E.diff(P.plan, r.plan);
assert.ok(d.some(x => /2번 장면 말: 주행거리가/.test(x))); assert.ok(d.some(x => /3번 장면 길이: 2 → 5/.test(x))); assert.equal(E.diff(P.plan, P.plan).length, 0);
assert.ok(E.diff(P.plan, del.plan).some(x => /이전 2번 장면 삭제/.test(x)));
assert.deepEqual(E.audioDiff(P.audio, r.audio), ['배경음악']);
console.log('cs-edit: 자동 점검·수정 요청 해석·부분 수정·비용·버전·비교 OK');
