// CONTENT STUDIO AI QUALITY DIRECTOR(v4.80): 100점 기준 점검, 확인 못 하는 항목은 평가 안 됨으로 남김, 사람 검수 항목 구분
import assert from 'node:assert/strict';
import * as Q from '../admin/js/cs-quality.js';

assert.equal(Q.RUBRIC.reduce((a, r) => a + r[2], 0), 100);
const sc = (id, role, dur, vis, sub, say, x = {}) => ({ id, role, dur, vis, sub, say, fact: 'none', ...x });
const good = { outs: ['yt_shorts', 'ig_reels'], idea: { score: { pop: 5, cur: 4, share: 4, diff: 3, eff: 1 } }, plan: { boards: [{ k: 'vert', scenes: [sc('a', 'hook', 3, 'typo', '배터리 10년 뒤엔?', '테슬라 배터리, 10년 뒤에는 어떨까요?'), sc('b', 'body', 4, 'ai_img', '주행거리 변화', '조금 줄어듭니다.'), sc('c', 'proof', 5, 'motion', '20만 km에도 유지', '유지됩니다.'), sc('d', 'ending', 3, 'typo', '지금 확인하세요', '')] }] } };
const vid = { audio: true, voiced: 3, voiceNeed: 3, music: true, caps: 9, w: 1080, h: 1920, qc: { ok: true, notes: [] } };

// 잘 만든 콘텐츠: 100점 만점 기준, 사람이 볼 항목은 따로
let r = Q.quality(good, 'vert', vid);
assert.equal(r.max, 100); assert.equal(r.items.find(x => x.k === 'topic').score, 12); assert.equal(r.items.find(x => x.k === 'topic').basis, 'ai');
assert.equal(r.total, 97); assert.equal(r.human.length, 5, '주제·화면·움직임·목소리·사실은 직접 확인 대상'); assert.deepEqual(r.skipped, []);
assert.deepEqual(r.items.filter(x => x.basis === 'part').map(x => x.k), ['visual', 'motion', 'audio', 'fact']);

// 영상이 아직 없으면 화면·음성은 평가하지 않는다(분석 완료로 표시하지 않음)
r = Q.quality(good, 'vert', null);
assert.deepEqual(r.skipped, ['시각적 완성도', '모션 디자인', '음향 품질']); assert.equal(r.max, 60); assert.equal(r.items.find(x => x.k === 'audio').score, null);
// 기획 평가가 없으면 주제 점수도 만들지 않는다
r = Q.quality({ ...good, idea: null }, 'vert', vid); assert.equal(r.items[0].score, null); assert.equal(r.max, 85);

// 문제가 있는 콘텐츠: 항목별 감점과 고칠 방법
const bad = { outs: [], plan: { boards: [{ k: 'vert', scenes: [sc('a', 'hook', 6, 'typo', '안녕하세요 파트너스입니다 오늘은 배터리 이야기', ''), sc('b', 'body', 6, 'typo', '', '말만 있고 글자가 없는 장면입니다', { fact: 'need' }), sc('c', 'body', 6, 'typo', '세 번째', '', { asset: { failed: 'x' } }), sc('d', 'body', 6, 'typo', '네 번째', '')] }] } };
r = Q.quality(bad, 'vert', { audio: false, voiced: 0, voiceNeed: 1, music: false, caps: 0, w: 1080, h: 1920, qc: { ok: false, notes: ['오디오 클리핑 위험(최대 0dB)', '검은 화면 구간'] } });
const it = k => r.items.find(x => x.k === k);
assert.equal(it('open').score, 0); assert.ok(it('open').notes.some(n => /인사/.test(n.t)) && it('open').notes.some(n => n.fix));
assert.equal(it('flow').score, 10 - 3); assert.equal(it('motion').score, 10 - 3 - 3); assert.equal(it('visual').score, 20 - 4 - 4); assert.equal(it('audio').score, 10 - 6 - 2 - 1);
assert.equal(it('caps').score, 5 - 1 - 1 - 3); assert.equal(it('fact').score, 6); assert.equal(it('fit').score, 5 - 2 - 1);
assert.ok(r.total < 50); assert.deepEqual(Q.freeFixes(r), ['첫 장면을 3초로']);

// 이미지 콘텐츠: 음성 항목은 해당 없음
const car = { outs: ['ig_carousel'], plan: { boards: [{ k: 'carousel', scenes: [], pages: [{ id: 'p1', role: 'cover', head: '겨울 주행거리, 얼마나 줄까?' }, { id: 'p2', role: 'info', head: '평균 20% 감소' }, { id: 'p3', role: 'cta', head: '저장해 두세요' }] }] } };
r = Q.quality(car, 'carousel'); assert.deepEqual(r.skipped, ['주제 흥미도', '모션 디자인', '음향 품질']); assert.equal(r.total, r.max);
assert.equal(Q.quality({ plan: { boards: [] } }, 'vert').max, 0);
console.log('cs-quality: 100점 기준·항목별 감점·평가 안 됨 구분·사람 검수 항목·무료 수정 제안 OK');
