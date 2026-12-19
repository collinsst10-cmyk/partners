// CONTENT STUDIO 촬영 영상 AI 편집(v5.2): 자막 단위·남길 구간·상태 설명 보호·시각 변환, 서버 작업 흐름(승인액·한도·과금 불확실 시 재호출 안 함), AI 편집안 검사, 화면 계산과 서버 계산 대조
import assert from 'node:assert/strict';
import * as S from '../functions/lib/content-cut.js';
import * as B from '../admin/js/cs-cutcalc.js';
import { TASKS } from '../functions/lib/ai/tasks.js';
import { memDb } from './helpers/memdb.mjs';

const W = [['안녕하세요', 0.2, 0.9], ['파트너스', 1.0, 1.6], ['대표입니다.', 1.6, 2.8], ['어', 5.2, 5.4], ['오늘은', 5.6, 6.1], ['모델', 6.2, 6.5], ['Y', 6.5, 6.7], ['보여드릴게요.', 6.8, 7.9], ['앞', 9.1, 9.3], ['범퍼에', 9.3, 9.8], ['작은', 9.8, 10.1], ['흠집이', 10.1, 10.6], ['있어요.', 10.6, 11.2]].map(([w, s, e]) => ({ w, s, e }));
const U = S.unitsOf(W);
assert.deepEqual(U.map(u => u.t), ['안녕하세요 파트너스 대표입니다.', '어', '오늘은 모델 Y 보여드릴게요.', '앞 범퍼에 작은 흠집이 있어요.']);
assert.deepEqual([U[1].keep, U[1].why], [false, '군말']); // 군말은 기본으로 뺀다
assert.equal(U[3].protect, true); assert.equal(U[0].protect, false); // 차량 상태를 말하는 구간
assert.ok(!S.FILLER_RE.test('그') && !S.FILLER_RE.test('이제') && S.FILLER_RE.test('음...'));

// 남길 구간: 뺀 단위와 긴 쉼이 빠지고, 상태 설명은 꺼도 남는다
const off = U.map(u => ({ ...u, keep: u.i === 3 ? false : u.keep }));
const R = S.rangesOf(off, 12);
assert.equal(R.length, 3); assert.ok(R[2][0] <= 9.1 && R[2][1] >= 11.2); assert.ok(S.lenOf(R) < 12 * 0.72);
assert.equal(S.checkRanges(R, U, 12), ''); assert.match(S.checkRanges([[0, 8]], U, 12), /차량 상태/); assert.match(S.checkRanges([[3, 2]], U, 12), /올바르지/); assert.match(S.checkRanges([[0, 99]], U, 12), /올바르지/);
assert.equal(S.rangesOf(U, 12, { trimRest: false }).length, 1); // 긴 쉼 줄이기를 끄면 처음~끝 하나
assert.equal(S.mapT(R, R[1][0]), +(R[0][1] - R[0][0]).toFixed(2)); assert.equal(S.mapT(R, 4), null);
assert.deepEqual(S.mapSpan(R, 0.2, 2.8), [+(0.2 - R[0][0]).toFixed(2), +(2.8 - R[0][0]).toFixed(2)]); assert.equal(S.mapSpan(R, 3.5, 4.5), null);
// 화면 계산 = 서버 계산
for (const o of [{}, { trimRest: false }]) assert.deepEqual(B.rangesOf(off, 12, o), S.rangesOf(off, 12, o));
assert.equal(B.lenOf(R), S.lenOf(R)); assert.deepEqual(B.mapSpan(R, 5, 11), S.mapSpan(R, 5, 11));

// 조각 나누기(55초, 무음 한가운데), 비용
assert.deepEqual(S.chunksOf(40), [[0, 40]]);
const ch = S.chunksOf(130, [[50, 52], [100, 101]]); assert.deepEqual(ch[0], [0, 51]); assert.ok(ch.every(([a, b]) => b - a <= 55.01)); assert.equal(ch[ch.length - 1][1], 130);
assert.equal(S.sttWon(60, 1450), 35); assert.equal(S.sttWon(1, 1450), 1);
assert.equal(S.secOf('1.230s'), 1.23);
// 자막 파일: 한글·줄 시각·위험 문자 제거
const ass = S.assOf({ caps: [{ s: 0.1, e: 2.5, t: '주행 {\\b1}4만 km' }], texts: [{ s: 0, e: 2.6, t: '핵심' }], W: 1080, H: 1920 });
assert.match(ass, /Dialogue: 0,0:00:00\.10,0:00:02\.50,Cap/); assert.ok(!/\\b1/.test(ass)); assert.match(ass, /Style: Key,Pretendard ExtraBold/); assert.match(ass, /PlayResY: 1920/);
assert.ok(S.SRC_RE.test('content/abcdefgh12/raw/src.mov') && !S.SRC_RE.test('content/abcdefgh12/raw/../x.mp4') && !S.SRC_RE.test('vehicles/a/raw/src.mp4'));

// AI 편집안 화면 반영: 상태 설명·대표가 손댄 줄은 그대로
const ai = B.applyAi(U.map(u => ({ ...u, touched: u.i === 0 })), { title: '모델 Y', drops: [{ i: 0, why: '반복' }, { i: 2, why: '말실수' }, { i: 3, why: '주제 밖' }], caps: [{ i: 2, t: '오늘은 모델 Y를 보여 드릴게요.' }], texts: [{ i: 2, t: '모델 Y' }, { i: 99, t: 'x' }] });
assert.deepEqual(ai.units.map(u => u.keep), [true, false, false, true]); assert.equal(ai.units[2].cap, '오늘은 모델 Y를 보여 드릴게요.'); assert.equal(ai.texts.length, 1);
const pl = B.payload(ai.units, [{ i: 3, t: '흠집 직접 확인' }, { i: 2, t: '빠진 줄' }], 12, {});
assert.equal(pl.caps.length, 2); assert.deepEqual(pl.texts.map(t => t.t), ['흠집 직접 확인']); assert.equal(S.checkRanges(pl.ranges, U, 12), '');
assert.equal(B.payload(ai.units, [], 12, { cap: false }).caps.length, 0);

// AI 작업 검사(cs_cut): 잠긴 줄 빼기·바뀐 숫자·말하지 않은 숫자·과장 문구를 거른다
const T = TASKS.cs_cut, d = { units: [{ t: '주행거리는 4만 2천 km입니다', s: 0, e: 3 }, { t: '주행거리는 4만 2000 km입니다', s: 4, e: 7 }, { t: '앞 범퍼에 흠집이 있어요', s: 8, e: 10, lock: true }, { t: '감사합니다', s: 11, e: 12 }], car: '2022년식 Model Y, 판매가 4,150만원' };
assert.equal(T.build(d).data.units[2].lock, true);
const o = T.check({ title: '모델 Y 소개!', drops: [{ i: 0, why: '반복' }, { i: 2, why: '주제 밖' }, { i: 9, why: '반복' }], caps: [{ i: 1, t: '주행거리는 5만 km입니다' }, { i: 3, t: '감사합니다.' }], texts: [{ i: 1, t: '4150만원' }, { i: 1, t: '주행 9만 km' }, { i: 3, t: '강력 추천' }, { i: 0, t: '뺀 줄 문구' }, { i: 3, t: '2022년식' }] }, d);
assert.deepEqual(o.drops, [{ i: 0, why: '반복' }]); assert.equal(o.caps.find(c => c.i === 1).t, '주행거리는 4만 2000 km입니다'); assert.equal(o.caps.find(c => c.i === 3).t, '감사합니다.');
assert.deepEqual(o.texts.map(t => t.t), ['4150만원', '2022년식']); assert.ok(!o.title.includes('!'));
assert.deepEqual(T.check({ drops: [0, 1, 3].map(i => ({ i, why: '반복' })), caps: [], texts: [] }, d).drops, []); // 절반 넘게 빼라는 답은 버린다
assert.throws(() => T.check({}, { units: [] }), /받아 적은/);

/* ----- 서버 작업 흐름 ----- */
function world({ sttFail = null, dur = 100, audio = true, partFail = null } = {}) {
  const db = memDb(), log = { stt: 0, cut: [], put: [], audio: 0, acut: [], join: [], del: [], delp: [] }; let t = 1e12; const clock = { add: ms => { t += ms; } };
  const ff = { probe: async f => typeof f === 'string' ? { ok: true, dur: 40, w: 1080, h: 1920 } : { ok: true, dur, w: 1080, h: 1920, fps: 59.94, acodec: audio ? 'aac' : null, hdr: false }, fit: i => ({ w: i.w, h: i.h }), fpsOf: () => 60, rateOf: () => 14, audio: async () => { log.audio++; }, silences: async () => [[30, 32]], slice: async () => {}, read: async () => Buffer.from('x'), thumb: async () => {},
    part: async a => { if (partFail && a.tag === partFail.i && log.cut.filter(x => x.tag === a.tag).length < partFail.times) { log.cut.push(a); throw new Error('boom'); } log.cut.push(a); }, audioCut: async a => { log.acut.push(a); }, join: async a => { log.join.push(a); } };
  const stt = () => ({ id: 'mock', recognize: async () => { log.stt++; if (sttFail && log.stt === sttFail.at) throw Object.assign(new Error('x'), { free: sttFail.free }); return [{ w: '주행거리는', s: 1, e: 2 }, { w: '흠집이', s: 2.1, e: 2.6 }, { w: '있어요.', s: 2.6, e: 3 }]; } });
  const c = S.createCut({ db, FieldValue: db.FieldValue, ff, stt, fx: async () => 1450, tmp: n => `/tmp/x/${n}`, now: () => t += 1000, store: { url: async p => ({ url: `https://x/${p}`, headers: {} }), get: async () => {}, put: async p => { log.put.push(p); }, del: async p => { log.del.push(p); }, delPrefix: async p => { log.delp.push(p); } } });
  const drain = async () => { const r = []; while (db.queue.length) { const [, d] = db.queue.shift(); r.push(await c.work('proj0001', d)); } return r; };
  return { db, log, c, drain, clock, J: async () => (await db.doc('contentJobs/c_proj0001').get()).data(), led: async () => (await db.doc(`contentLedger/m${new Date(t + 9 * 3600e3).toISOString().slice(0, 7).replace('-', '')}`).get()).data() };
}
const proj = (db, cut = {}) => db.doc('contentProjects/proj0001').set({ kind: 'cut', title: 't', cut: { src: 'content/proj0001/raw/src.mp4', dur: 100, ...cut } });
{ // 시작 조건
  const w = world(); await assert.rejects(w.c.start({ pid: 'proj0001', approvedWon: 99 }), /촬영 영상 편집 프로젝트/);
  await proj(w.db, { src: 'content/other001/raw/src.mp4' }); await assert.rejects(w.c.start({ pid: 'proj0001', approvedWon: 99 }), /원본 영상/);
  await proj(w.db, { dur: 1900 }); await assert.rejects(w.c.start({ pid: 'proj0001', approvedWon: 9999 }), /30분까지/);
  await proj(w.db); await assert.rejects(w.c.start({ pid: 'proj0001', approvedWon: 10 }), /승인/);
  const r = await w.c.start({ pid: 'proj0001', approvedWon: 58, by: 'u' }); assert.equal(r.est, 58);
  await assert.rejects(w.c.start({ pid: 'proj0001', approvedWon: 58 }), /이미 처리 중/);
  // 받아 적기: 100초 → 조각 2개, 원장·프로젝트 비용, 단위 생성
  assert.deepEqual(await w.drain(), ['heard']);
  const j = await w.J(); assert.equal(w.log.stt, 2); assert.equal(j.status, 'heard'); assert.ok(j.spentWon <= 60 && j.spentWon >= 58);
  assert.equal(j.units.length, 2); assert.ok(j.units.every(u => u.protect)); assert.equal(j.units[1].s, +(j.chunks[1].a + 1).toFixed(2));
  assert.equal((await w.led()).stt, j.spentWon); assert.equal((await w.db.doc('contentProjects/proj0001').get()).data().cost.actualWon, j.spentWon);
  // 편집본: 상태 설명을 자르면 거절, 맞으면 무료 렌더
  await assert.rejects(w.c.render({ pid: 'proj0001', ranges: [[10, 20]], caps: [], texts: [] }), /차량 상태/);
  await w.c.render({ pid: 'proj0001', ranges: [[0.5, 3.5], [j.units[1].s - 0.2, j.units[1].e + 0.2]], caps: [{ s: 1, e: 3, t: ' 주행거리는  흠집이 있어요 ' }], texts: [{ s: 1, e: 3.6, t: '직접 확인' }], style: 'bold', by: 'u' });
  assert.deepEqual(await w.drain(), ['planned', 'part', 'rendered']);
  const k = await w.J(); assert.equal(k.status, 'done'); assert.match(k.out.path, /^content\/proj0001\/cut\/final-\d+\.mp4$/); assert.equal(w.log.stt, 2); assert.equal((await w.led()).stt, j.spentWon);
  assert.match(w.log.cut[0].ass, /주행거리는 흠집이 있어요/); assert.match(w.log.cut[0].ass, /0:00:00\.50,0:00:02\.50,Cap/); assert.equal(w.log.cut[0].ranges.length, 2); assert.equal(w.log.cut[0].fps, 60); assert.equal(w.log.cut[0].src.url, 'https://x/content/proj0001/raw/src.mp4');
  assert.equal(w.log.cut[0].frames, Math.round(S.lenOf(w.log.cut[0].ranges) * 60)); assert.equal(w.log.acut.length, 1); assert.equal(w.log.join[0].parts.length, 1); assert.equal(w.log.del.length, 1); assert.equal(w.log.audio, 1);
  assert.equal((await w.db.doc('contentProjects/proj0001').get()).data().stage, 'review');
  assert.equal(w.log.put.filter(x => /final/.test(x)).length, 1); assert.equal((await w.db.doc(`contentAssets/cut_proj0001_${k.render.id}`).get()).exists, false); // 서버 보관함에 쌓지 않는다
  // 3일 안에는 그대로, 3일 뒤 자동 삭제(원본·편집본), 편집 기록은 남는다
  assert.deepEqual(await w.c.sweep(), []); w.clock.add(3 * 86400e3 + 60e3); assert.deepEqual(await w.c.sweep(), ['proj0001']);
  assert.deepEqual(w.log.delp, ['content/proj0001/raw/', 'content/proj0001/cut/']); const g = (await w.db.doc('contentProjects/proj0001').get()).data(); assert.equal(g.cut.gone, true); assert.equal(g.cut.src, ''); assert.equal((await w.J()).status, 'cleaned'); assert.equal((await w.J()).units.length, 2);
  assert.deepEqual(await w.c.sweep(), []); await assert.rejects(w.c.start({ pid: 'proj0001', approvedWon: 58 }), /원본 영상/);
}
{ // 처리 중에는 지울 수 없다, 끝나면 바로 지울 수 있다
  const w = world(); await proj(w.db); await w.c.start({ pid: 'proj0001', approvedWon: 58 }); await assert.rejects(w.c.clean({ pid: 'proj0001' }), /처리 중/); await w.drain(); await w.c.clean({ pid: 'proj0001' }); assert.equal(w.log.delp.length, 2);
}
{ // 받아 적기 거절(4xx) → 환불, 다시 시작 가능
  const w = world({ sttFail: { at: 1, free: true } }); await proj(w.db); await w.c.start({ pid: 'proj0001', approvedWon: 58 });
  assert.deepEqual(await w.drain(), ['failed']); assert.equal((await w.led()).stt, 0); assert.equal((await w.J()).status, 'failed');
  await w.c.start({ pid: 'proj0001', approvedWon: 58 });
}
{ // 응답 없음 → 과금 불확실: 멈추고, 다시 돌려도 받아 적기를 부르지 않는다
  const w = world({ sttFail: { at: 2, free: false } }); await proj(w.db); await w.c.start({ pid: 'proj0001', approvedWon: 58 });
  assert.deepEqual(await w.drain(), ['unknown']); const j = await w.J(); assert.equal(j.unknown, true); assert.equal(j.chunks[1].st, 'calling'); assert.ok((await w.led()).stt >= 58);
  await w.db.doc('contentJobs/c_proj0001').set({ status: 'queued' }, { merge: true });
  assert.equal(await w.c.work('proj0001', { op: 'hear' }), 'unknown'); assert.equal(w.log.stt, 2);
}
{ // 하루 한도 · 소리 없는 영상
  const w = world(); await proj(w.db); await w.db.doc('appSettings/contentStudio').set({ dayWon: 20 }); await w.c.start({ pid: 'proj0001', approvedWon: 58 });
  assert.deepEqual(await w.drain(), ['limit']); assert.equal(w.log.stt, 0);
  const m = world({ audio: false }); await proj(m.db); await m.c.start({ pid: 'proj0001', approvedWon: 58 }); await m.drain(); assert.match((await m.J()).err, /소리가 없는/);
}
// 조각 나누기: 화면이 크고 프레임이 많을수록 짧게, 조각 길이 합 = 편집본 길이, 구간이 조각 경계에서 나뉨
assert.equal(S.partSecOf({ w: 1080, h: 1920 }, 30, false), 120); assert.equal(S.partSecOf({ w: 3840, h: 2160 }, 30, false), 30); assert.equal(S.partSecOf({ w: 3840, h: 2160 }, 60, true), 8);
const PP = S.partsOf([[0, 50], [60, 200], [300, 310]], 30, 60);
assert.deepEqual(PP.map(x => x.len), [60, 60, 60, 20]); assert.deepEqual(PP[0].ranges, [[0, 50], [60, 70]]); assert.deepEqual(PP.map(x => x.off), [0, 60, 120, 180]); assert.equal(PP[3].frames, 600);
{ // 긴 영상: 받아 적기를 시간 제한 전에 끊고 이어서(소리는 다시 뽑지 않음), 조각 여러 개 + 실패한 조각 한 번 다시
  const w = world({ dur: 400, partFail: { i: 1, times: 1 } }); await proj(w.db, { dur: 400 }); S.CUT.budgetMs = 20e3; await w.c.start({ pid: 'proj0001', approvedWon: 240 });
  const r = await w.drain(); S.CUT.budgetMs = 380e3; assert.ok(r.filter(x => x === 'more').length >= 1); assert.equal(r[r.length - 1], 'heard'); assert.equal(w.log.audio, 1); assert.equal(w.log.stt, 8);
  const j = await w.J(), U = j.units; assert.equal(U.length, 8);
  await w.c.render({ pid: 'proj0001', ranges: [[0, 130], [140, 399]], caps: [{ s: 125, e: 128, t: '경계 자막' }], texts: [] });
  const r2 = await w.drain(); assert.deepEqual(r2.filter(x => x === 'retry').length, 1); assert.equal(r2[r2.length - 1], 'rendered'); assert.equal(r2.filter(x => x === 'rendered').length, 1);
  const k = await w.J(); assert.equal(k.render.n, 7); assert.equal(w.log.join[0].parts.length, 7); assert.equal(k.status, 'done');
  const p2 = w.log.cut.filter(x => x.tag === 2).pop(); assert.match(p2.ass, /경계 자막/); assert.match(p2.ass, /0:00:05\.00,0:00:08\.00,Cap/); // 120초부터 시작하는 조각 안에서는 5초
  assert.ok(w.log.cut.filter(x => x.tag === 0).every(x => !/경계 자막/.test(x.ass)));
}
{ // 조각이 두 번 실패하면 작업 실패
  const w = world({ partFail: { i: 0, times: 2 } }); await proj(w.db); await w.c.start({ pid: 'proj0001', approvedWon: 58 }); await w.drain();
  const j = await w.J(); await w.c.render({ pid: 'proj0001', ranges: [[0.5, 3.5], [j.units[1].s - 0.2, j.units[1].e + 0.2]], caps: [], texts: [] });
  assert.deepEqual(await w.drain(), ['planned', 'retry', 'failed']); assert.equal((await w.J()).status, 'failed');
}
console.log('content-cut ok');
