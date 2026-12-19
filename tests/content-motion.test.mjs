// CONTENT STUDIO MOTION ENGINE(v4.73): 장면별 방식 결정, 실제 매물 AI 영상 금지(서버), 비동기 작업·이어서·실패 장면만 다시, AI 영상 중복 과금 방지, 재사용, 비용
import assert from 'node:assert/strict';
import { createMotion, timeline, decide, estimate, numOf, cmpOf, isListing, presetOf, VID_MODELS, VID_DEFAULT, MLIM } from '../functions/lib/content-motion.js';

import { memDb } from './helpers/memdb.mjs';

/* ----- 순수 계산 ----- */
assert.deepEqual(numOf('20만 km에도 유지'), { from: 0, to: 20, suf: '만km', pre: '' });
assert.equal(numOf('SOH 97%').to, 97); assert.equal(numOf('숫자 없음'), null);
assert.equal(cmpOf('겨울 320km vs 여름 480km').length, 2); assert.equal(cmpOf('그냥 문장 10km'), null);
assert.equal(isListing({ vid: 'v' }), true); assert.equal(isListing({ type: 'price_drop' }), true); assert.equal(isListing({ type: 'guide' }), false);
assert.ok(presetOf('viral').trans.sec < presetOf('cinematic').trans.sec); assert.equal(presetOf('nope'), presetOf('minimal'));
const pic = { src: 'listing', url: 'https://firebasestorage.googleapis.com/x.jpg' };
// 실제 매물: ai_vid 장면이어도 생성 영상 금지 → 사진·그래픽
assert.equal(decide({ vid: 'v1' }, { vis: 'ai_vid', asset: pic }, { aiVideo: true, vidLeft: 3 }), 'photo');
assert.equal(decide({ type: 'price_drop' }, { vis: 'ai_vid' }, { aiVideo: true, vidLeft: 3 }), 'graphic');
assert.equal(decide({ type: 'brand' }, { vis: 'ai_vid' }, { aiVideo: true, vidLeft: 1 }), 'ai_video');
assert.equal(decide({ type: 'brand' }, { vis: 'ai_vid' }, { aiVideo: false, vidLeft: 1 }), 'graphic');
assert.equal(decide({ type: 'guide' }, { vis: 'motion', asset: { src: 'ai', path: 'content/p/a.png' } }), 'graphic');
assert.equal(decide({ type: 'guide' }, { vis: 'ai_img', asset: { src: 'ai', path: 'content/p/a.png' } }), 'photo');

const sc = (id, role, dur, vis, sub, extra = {}) => ({ id, role, dur, vis, sub, say: '', ...extra });
const L = { type: 'price_drop', vid: 'v1', style: 'cinematic', car: { facts: ['주행 4만km', '배터리 건강도 96%'], price: 3890, priceWas: 4030 }, plan: { cta: '' } };
const lb = { k: 'vert', scenes: [sc('a', 'hook', 3, 'real', '140만원 내렸어요', { asset: pic }), sc('b', 'body', 4.4, 'ai_vid', '배터리 96%', { asset: pic }), sc('c', 'proof', 3, 'typo', '완충 480km'), sc('d', 'ending', 3, 'typo', '지금 확인하세요')] };
const T = timeline(L, lb, { aiVideo: true });
assert.deepEqual(T.map(x => [x.engine, x.kind, x.dur]), [['photo', 'price', 3], ['photo', 'specs', 4], ['graphic', 'count', 3], ['graphic', 'cta', 3]]);
assert.ok(T.every(x => x.engine !== 'ai_video')); assert.deepEqual([T[0].w, T[0].h, T[0].ratio], [1080, 1920, '9:16']);
assert.equal(T[0].price.was, 4030); assert.equal(T[3].cta, 'PARTNERS에서 확인하기'); assert.equal(estimate(T).vidWon, 0);
assert.throws(() => timeline(L, { k: 'carousel', scenes: [] }), /영상 단위/);
const G = { type: 'brand', style: 'viral', plan: { cta: '구독' } };
const gb = { k: 'vert', scenes: [sc('a', 'hook', 3, 'typo', '테슬라의 다음 10년'), ...[1, 2, 3, 4].map(i => sc(`v${i}`, 'body', 5, 'ai_vid', `장면 ${i}`, { vidP: `scene ${i}` })), sc('z', 'ending', 3, 'typo', '끝')] };
const GT = timeline(G, gb, { aiVideo: true });
assert.equal(GT.filter(x => x.engine === 'ai_video').length, MLIM.vidPer.brand); // 전체를 생성 영상으로 만들지 않는다(유형별 상한)
assert.equal(GT[0].kind, 'kinetic'); assert.equal(GT[1].vid.secs, 6);
const e = estimate(GT, { fx: 1400 }); assert.equal(e.vidSecs, 18); assert.equal(e.vidWon, Math.ceil(18 * VID_MODELS[VID_DEFAULT].usd['720p'] * 1400)); assert.ok(e.renderWon >= 1);
assert.notEqual(timeline(G, gb)[0].key, timeline({ ...G, style: 'minimal' }, gb)[0].key); // 조건이 바뀌면 재사용 키도 바뀐다

/* ----- 작업 흐름 ----- */
function setup({ veoFail = 0, sceneFail = {}, ttsFail = 0 } = {}) {
  const db = memDb(), log = { render: [], veoStart: 0, veoPoll: 0, put: [], tts: 0, mix: [], sfx: [] }; let t = 1e12, n = 0;
  const render = {
    scene: async (s, out) => { log.render.push(s.id); if (sceneFail[s.id] > 0) { sceneFail[s.id]--; throw new Error('boom'); } return { frames: 10, clipped: false, notes: [] }; },
    probe: async f => ({ ok: true, codec: 'h264', pix: 'yuv420p', w: 1080, h: 1920, fps: 30, dur: /final/.test(f) ? log.total : log.durOf?.(f) ?? 0, black: [] }),
    thumb: async () => {}, concat: async () => { log.concat = (log.concat || 0) + 1; },
    trimVoice: async () => {}, audioDur: async () => log.voiceDur ?? 2.4, sfx: async k => { log.sfx.push(k); }, bed: async (m, d) => { (log.bed ||= []).push([m, d]); }, mix: async o => { log.mix.push(o); },
    audioStats: async () => log.stats || { max: -3, mean: -16, silent: [] } };
  render.probe = (p0 => async f => ({ ...(await p0(f)), acodec: 'aac', arate: 48000 }))(render.probe);
  const tts = () => ({ synth: async ({ ssml }) => { log.tts++; log.ssml = ssml; if (ttsFail === 'hang') throw new Error('timeout'); if (ttsFail === 'reject') throw Object.assign(new Error('x'), { free: true }); return { bytes: Buffer.from('wav'), marks: log.noMarks ? [] : [...ssml.matchAll(/<mark name="(c\d+)"/g)].map((m, i) => ({ name: m[1], t: i * 0.8 })) }; } });
  const veo = () => ({ start: async () => { log.veoStart++; if (veoFail === 'hang') throw new Error('timeout'); if (veoFail === 'reject') throw Object.assign(new Error('x'), { free: true }); return `op${log.veoStart}`; }, poll: async () => { log.veoPoll++; return { done: true, bytes: Buffer.from('v') }; } });
  const M = createMotion({ db, FieldValue: db.FieldValue, render, veo, tts, fx: async () => 1400, now: () => (t += 10), newId: () => `id${String(++n).padStart(18, '0')}`, tmp: x => `/tmp/x/${x}`,
    store: { image: async () => Buffer.from('i'), put: async p => log.put.push(p), get: async () => {}, write: async () => {}, putBytes: async p => log.put.push(p) } });
  const drain = async (max = 50) => { for (let i = 0; i < max && db.queue.length; i++) { const [pid, body] = db.queue.shift(); await M.work(pid, body); } };
  return { db, M, log, drain };
}
{ // 1 실제 매물: 사진 2 + 그래픽 2 → 장면 4번 렌더, 합치기 1번, 비용 0(렌더 비용만 따로)
  const { db, M, log, drain } = setup(); log.total = 13; log.durOf = f => ({ a: 3.7, b: 4.7, c: 3.7, d: 3 })[f.match(/\/(\w)\.mp4/)?.[1]];
  await db.doc('contentProjects/proj01').set({ ...L, plan: { ...L.plan, boards: [lb] } });
  await db.doc('appSettings/contentStudio').set({ aiVideo: true });
  const r = await M.start({ pid: 'proj01', approvedWon: 5000, by: 'u1' });
  assert.equal(r.status, 'running'); assert.equal(r.scenes.length, 4); assert.equal(r.est.vidWon, 0);
  await assert.rejects(M.start({ pid: 'proj01', approvedWon: 5000 }), /이미 영상을 만드는 중/);
  await drain();
  const J = await M.status({ pid: 'proj01' });
  assert.equal(J.status, 'done'); assert.equal(log.render.length, 4); assert.equal(log.concat, 1); assert.equal(log.veoStart, 0);
  assert.equal(J.final.audio, false); assert.equal(J.final.qc.ok, true); assert.equal(J.spentWon, 0);
  const P = db.m.get('contentProjects/proj01'); assert.ok(P.video.vert.path.endsWith('.mp4')); assert.equal(P.video.vert.audio, false); assert.ok(P.cost.renderWon >= 1); assert.equal(P.cost.actualWon, 0);
  const clips = [...db.m].filter(([k, d]) => k.startsWith('contentAssets/') && d.kind === 'clip');
  assert.equal(clips.length, 4); assert.ok(clips.every(([, d]) => d.rights && d.qc.auto && d.key)); assert.equal(clips.filter(([, d]) => d.origin === 'listing').length, 2);
  // 다시 시작: 같은 조건 장면은 다시 렌더하지 않는다
  await M.start({ pid: 'proj01', approvedWon: 5000 }); await drain();
  assert.equal(log.render.length, 4); assert.equal(log.concat, 2);
  // 그 사이 매물 가격이 바뀌면 자동 검사가 알린다
  await db.doc('vehicles/v1').set({ price: 3790 }); await M.start({ pid: 'proj01', approvedWon: 0 }); await drain();
  const J2 = await M.status({ pid: 'proj01' }); assert.equal(J2.final.qc.ok, false); assert.match(J2.final.qc.notes.join(), /가격 불일치/);
}
{ // 2 장면 실패: 1회 실패는 자동 재시도, 2회 실패면 그 장면만 failed → retry로 그 장면만 다시
  const { db, M, log, drain } = setup({ sceneFail: { c: 4 } }); log.total = 13; log.durOf = f => ({ a: 3.7, b: 4.7, c: 3.7, d: 3 })[f.match(/\/(\w)\.mp4/)?.[1]];
  await db.doc('contentProjects/proj02').set({ ...L, plan: { ...L.plan, boards: [lb] } });
  await M.start({ pid: 'proj02', approvedWon: 0 }); await drain();
  let J = await M.status({ pid: 'proj02' });
  assert.equal(J.status, 'failed'); assert.deepEqual(J.scenes.map(s => s.state), ['ready', 'ready', 'failed', 'ready']); assert.equal(log.render.filter(x => x === 'c').length, 2);
  await M.retry({ pid: 'proj02' }); await drain(); J = await M.status({ pid: 'proj02' });
  assert.equal(J.status, 'failed'); assert.equal(log.render.filter(x => x === 'a').length, 1); // 된 장면은 건드리지 않음
  await M.retry({ pid: 'proj02' }); await drain(); J = await M.status({ pid: 'proj02' });
  assert.equal(J.status, 'done'); assert.equal(log.render.filter(x => x === 'a').length, 1);
}
{ // 3 AI 영상: 설정이 꺼져 있으면 0번, 켜면 승인액·한도 안에서만, 응답 없이 끊기면 다시 부르지 않음
  const mk = async (o, set, approved) => { const z = setup(o); z.log.total = 26; z.log.durOf = () => null; z.M0 = z.M;
    await z.db.doc('contentProjects/proj03').set({ ...G, plan: { ...G.plan, boards: [gb] } }); await z.db.doc('appSettings/contentStudio').set(set);
    z.r = await z.M.start({ pid: 'proj03', approvedWon: approved }); await z.drain(); z.J = await z.M.status({ pid: 'proj03' }); return z; };
  const price6 = Math.ceil(6 * 0.03 * 1400);
  let z = await mk({}, {}, 9000); assert.equal(z.log.veoStart, 0); assert.equal(z.J.scenes.filter(s => s.engine === 'ai_video').length, 0);
  z = await mk({}, { aiVideo: true }, 9000); assert.equal(z.log.veoStart, 3); assert.equal(z.J.spentWon, price6 * 3);
  assert.equal(z.db.m.get(`contentLedger/d${new Date(1e12 + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '')}`).vid, price6 * 3);
  assert.equal(z.db.m.get('contentProjects/proj03').cost.vidWon, price6 * 3);
  z = await mk({}, { aiVideo: true }, 100); assert.equal(z.log.veoStart, 0); assert.equal(z.r.est.vidWon, 0); // 승인액 부족 → 저비용 방식으로 대체
  z = await mk({}, { aiVideo: true, dayWon: price6 }, 9000); assert.equal(z.log.veoStart, 1); assert.equal(z.J.status, 'done'); // 하루 한도 → 남은 장면은 그래픽
  z = await mk({ veoFail: 'reject' }, { aiVideo: true }, 9000); assert.equal(z.J.spentWon, 0); assert.equal(z.J.status, 'done'); // 거절(과금 없음) → 환불 + 그래픽
  z = await mk({ veoFail: 'hang' }, { aiVideo: true }, 9000);
  assert.equal(z.log.veoStart, 3); assert.equal(z.J.status, 'failed'); assert.equal(z.J.scenes.filter(s => s.state === 'unknown').length, 3); assert.equal(z.J.spentWon, price6 * 3);
  await z.M.retry({ pid: 'proj03' }); await z.drain(); assert.equal(z.log.veoStart, 3); // 과금 불확실 장면은 자동으로 다시 부르지 않는다
  // 요청 직전 끊긴 경우(calling만 남음): 상태 조회가 다시 부르지 않고 멈춘다
  z = await mk({}, { aiVideo: true }, 9000); const jr = z.db.doc('contentJobs/m_proj03'), j = (await jr.get()).data();
  j.status = 'running'; j.scenes.v1 = { ...j.scenes.v1, state: 'running', leaseUntil: 0, calling: true, op: null }; await jr.set(j);
  const s2 = await z.M.status({ pid: 'proj03' }); assert.equal(s2.scenes.find(s => s.id === 'v1').state, 'unknown'); assert.equal(z.log.veoStart, 3);
}
{ // 4 취소·잘못된 요청
  const { db, M, drain, log } = setup(); await db.doc('contentProjects/proj04').set({ ...L, plan: { ...L.plan, boards: [lb] } });
  await M.start({ pid: 'proj04', approvedWon: 0 }); await M.cancel({ pid: 'proj04' }); await drain(); assert.equal(log.render.length, 0); assert.equal((await M.status({ pid: 'proj04' })).status, 'canceled');
  await assert.rejects(M.start({ pid: 'nope', approvedWon: 0 }), /프로젝트/); await assert.rejects(M.start({ pid: 'proj04', board: 'carousel' }), /스토리보드/);
  await assert.rejects(M.start({ pid: 'proj04', approvedWon: 9e6 }), /승인액/);
}
{ // 5 AUDIO(v4.74): 장면별 음성 → 실제 길이로 장면 길이 조정 → 자막(실제 타이밍) → 믹스. 같은 음성은 재사용, 비용은 한 번만
  const { db, M, log, drain } = setup(); log.total = 0; log.durOf = () => null;
  const say = sc2 => ({ ...sc2, say: `${sc2.sub}. 테슬라 Model 3는 75kWh 배터리를 씁니다.` });
  const ab = { k: 'vert', scenes: [say(sc('a', 'hook', 3, 'typo', '10년 탄 테슬라')), say(sc('b', 'body', 3, 'motion', '20만 km에도 88% 유지')), sc('c', 'ending', 3, 'typo', '끝')] };
  await db.doc('contentProjects/proj05').set({ type: 'guide', style: 'infographic', plan: { cta: '', boards: [ab] } });
  log.voiceDur = 4.2; log.total = 5.2 + 5.2 + 3; const probe0 = log.total;
  const r0 = await M.start({ pid: 'proj05', approvedWon: 100 }); assert.equal(r0.status, 'voicing'); assert.ok(r0.est.ttsWon > 0);
  await drain(); let J = await M.status({ pid: 'proj05' });
  assert.equal(J.status, 'done'); assert.equal(log.tts, 2); assert.match(log.ssml, /모델 쓰리/); assert.match(log.ssml, /킬로와트시/); assert.match(log.ssml, /<mark name="c0"\/>/);
  const j = db.m.get('contentJobs/m_proj05'); assert.deepEqual(j.tl.map(x => x.dur), [4.9, 4.9, 3]); // 음성 4.2초 + 앞뒤 여유 → 장면 길이
  assert.ok(j.tl[0].caps.length >= 2 && j.tl[0].caps[0].by === 'mark' && j.tl[0].capStyle === 'NUMBER'); assert.ok(j.tl[0].caps.every(c => !/모델 쓰리/.test(c.t))); // 자막은 표시용 원문
  const mx = log.mix[0]; assert.equal(mx.narr.length, 2); assert.equal(mx.narr[1].at, 4.9 + 0.25); assert.equal(mx.music, null); assert.ok(mx.fx.length >= 1); assert.equal(mx.lufs, -14);
  assert.equal(J.final.audio, true); assert.equal(J.final.voiced, 2); assert.ok(J.final.srt.endsWith('.srt') && J.final.vtt.endsWith('.vtt')); assert.match(J.final.qc.notes.join(), /배경음악 없음/);
  const kinds = [...db.m].filter(([k]) => k.startsWith('contentAssets/')).map(([, d]) => d.kind);
  for (const k of ['narration', 'clip', 'finalVideo', 'audioMix', 'caption']) assert.ok(kinds.includes(k), k);
  const P5 = db.m.get('contentProjects/proj05'), tts1 = P5.cost.ttsWon; assert.ok(tts1 > 0 && P5.cost.actualWon === tts1); assert.equal(P5.plan.audio.captionStyle, 'NUMBER'); assert.equal(P5.plan.audio.voicePreset, 'ko-KR-Neural2-B'); assert.equal(P5.video.vert.audio, true);
  const day = db.m.get(`contentLedger/d${new Date(1e12 + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '')}`); assert.equal(day.tts, tts1);
  // 자막 스타일만 바꾸기: 음성은 재사용(추가 비용 0), 장면만 다시 렌더
  const r1 = log.render.length; await db.doc('contentProjects/proj05').set({ audio: { cap: 'VIRAL' } }, { merge: true });
  await M.start({ pid: 'proj05', approvedWon: 100 }); await drain(); J = await M.status({ pid: 'proj05' });
  assert.equal(log.tts, 2); // 자막 스타일을 바꿔도 음성은 다시 만들지 않는다
  assert.ok(log.render.length > r1); assert.equal(J.final.capStyle, 'VIRAL');
  // 같은 설정으로 다시: 음성·장면 모두 재사용, 비용 그대로
  const t2 = log.tts, r2 = log.render.length, c2 = db.m.get('contentProjects/proj05').cost.actualWon;
  await M.start({ pid: 'proj05', approvedWon: 100 }); await drain();
  assert.equal(log.tts, t2); assert.equal(log.render.length, r2); assert.equal(db.m.get('contentProjects/proj05').cost.actualWon, c2);
  // 음성 없음 선택 → TTS 호출 없음, 장면 길이는 스토리보드 그대로
  await db.doc('contentProjects/proj05').set({ audio: { voice: 'none', cap: 'none' } }, { merge: true }); await M.start({ pid: 'proj05', approvedWon: 100 }); await drain();
  assert.equal(log.tts, t2); assert.deepEqual(db.m.get('contentJobs/m_proj05').tl.map(x => x.dur), [3, 3, 3]); assert.equal((await M.status({ pid: 'proj05' })).final.audio, false);
  // 배경음악: 양쪽 플랫폼 권리가 확인된 등록 음원만 쓴다
  await assert.rejects(M.addAudio({ kind: 'music', b64: Buffer.alloc(3000).toString('base64'), mime: 'audio/mpeg', rights: {} }), /출처/);
  await assert.rejects(M.addAudio({ kind: 'music', b64: Buffer.alloc(3000).toString('base64'), mime: 'video/mp4', rights: { src: 'x' } }), /MP3/);
  await assert.rejects(M.addAudio({ kind: 'voice', pid: 'proj05', scene: 'a', b64: Buffer.alloc(3000).toString('base64'), mime: 'audio/wav' }), /동의/);
  await M.addAudio({ kind: 'music', name: '유튜브만', b64: Buffer.alloc(3000).toString('base64'), mime: 'audio/mpeg', rights: { src: 'YouTube 오디오 보관함', youtube: true } });
  await db.doc('contentProjects/proj05').set({ audio: { voice: 'auto', cap: 'auto', music: 'auto' } }, { merge: true }); await M.start({ pid: 'proj05', approvedWon: 100 }); await drain();
  assert.equal(log.mix.at(-1).music, null); // 한쪽 권리만 있으면 쓰지 않는다
  // 자체 배경음(v4.82): 고른 경우에만 합성해서 깐다. 등록 음원으로 기록하지 않는다
  await db.doc('contentProjects/proj05').set({ audio: { music: 'bed' } }, { merge: true }); await M.start({ pid: 'proj05', approvedWon: 100 }); await drain(); J = await M.status({ pid: 'proj05' });
  assert.ok(log.bed?.length === 1 && log.mix.at(-1).music?.vol > 0); assert.ok(/자체 합성 배경음/.test(J.final.qc.notes.join())); assert.ok(!J.final.music);
  await db.doc('contentProjects/proj05').set({ audio: { music: 'auto' } }, { merge: true });
  const m2 = await M.addAudio({ kind: 'music', name: '구매 음원', mood: 'light', b64: Buffer.alloc(3000).toString('base64'), mime: 'audio/mpeg', rights: { src: '구매 라이선스 A-1', youtube: true, instagram: true, won: 12000 } });
  await db.doc('contentProjects/proj05').set({ audio: { vol: 0.5 } }, { merge: true }); await M.start({ pid: 'proj05', approvedWon: 100 }); await drain(); J = await M.status({ pid: 'proj05' });
  assert.ok(log.mix.at(-1).music && log.mix.at(-1).music.vol === 0.09); assert.equal(J.final.music.id, m2.id); assert.ok(!/배경음악 없음/.test(J.final.qc.notes.join()));
}
{ // 6 음성 실패: 거절은 환불 후 음성 없이, 응답 없음은 'unknown'으로 멈추고 다시 부르지 않음. 대표 스타일은 합성하지 않음
  const body = { k: 'vert', scenes: [{ ...sc('a', 'hook', 3, 'typo', '안녕하세요'), say: '안녕하세요 테슬라입니다' }, sc('c', 'ending', 3, 'typo', '끝')] };
  let z = setup({ ttsFail: 'reject' }); z.log.total = 6; z.log.durOf = () => null; await z.db.doc('contentProjects/proj06').set({ type: 'guide', style: 'minimal', plan: { boards: [body] } });
  await z.M.start({ pid: 'proj06', approvedWon: 100 }); await z.drain(); let J = await z.M.status({ pid: 'proj06' });
  assert.equal(J.status, 'done'); assert.equal(J.spentWon, 0); assert.match(J.final.qc.notes.join(), /음성 누락 장면 1개/); assert.equal(J.final.audio, false);
  z = setup({ ttsFail: 'hang' }); z.log.total = 6; z.log.durOf = () => null; await z.db.doc('contentProjects/proj06').set({ type: 'guide', style: 'minimal', plan: { boards: [body] } });
  await z.M.start({ pid: 'proj06', approvedWon: 100 }); await z.drain(); J = await z.M.status({ pid: 'proj06' });
  assert.equal(z.log.tts, 1); assert.ok(J.spentWon > 0); assert.match(J.final.qc.notes.join(), /요청 결과 미확인/);
  z = setup(); z.log.total = 6; z.log.durOf = () => null; await z.db.doc('contentProjects/proj06').set({ type: 'guide', style: 'minimal', plan: { boards: [body] } });
  await z.M.start({ pid: 'proj06', approvedWon: 0 }); await z.drain(); assert.equal(z.log.tts, 0); // 승인액 0 → 음성 생략
  z = setup(); z.log.total = 6; z.log.durOf = () => null; await z.db.doc('contentProjects/proj06').set({ type: 'guide', style: 'ceo', plan: { boards: [body] } });
  await z.M.start({ pid: 'proj06', approvedWon: 100 }); await z.drain(); assert.equal(z.log.tts, 0); assert.equal((await z.M.status({ pid: 'proj06' })).final.audio, false);
  await z.M.addAudio({ kind: 'voice', pid: 'proj06', scene: 'a', consent: true, b64: Buffer.alloc(3000).toString('base64'), mime: 'audio/mp4' }); z.log.voiceDur = 3;
  await z.M.start({ pid: 'proj06', approvedWon: 0 }); await z.drain(); J = await z.M.status({ pid: 'proj06' });
  assert.equal(z.log.tts, 0); assert.equal(J.final.audio, true); assert.equal(z.db.m.get('contentJobs/m_proj06').tl[0].caps[0].by, 'ratio'); // 실제 녹음: 합성 없음, 자막은 글자 비율로
}
{ // 애니메이션(v4.98): 꺼져 있으면 시작 불가, 기준 그림 필수, 모든 장면 AI 영상 + 최상위 모델, 승인액이 모자라면 그래픽으로 낮추지 않고 멈춘다
  const { db, M } = setup(); const A = { type: 'battle', style: 'cinematic', plan: {}, cast: [{ name: 'A', path: 'content/p/cast-a.png' }] };
  const ab = { k: 'vert', scenes: [1, 2, 3].map(i => sc(`b${i}`, 'body', 8, 'typo', `대결 ${i}`, { vidP: `battle ${i}` })) };
  const T = timeline(A, ab, { aiVideo: true }); assert.ok(T.every(x => x.engine === 'ai_video')); assert.match(T[0].vid.prompt, /anime/); assert.deepEqual(T[0].vid.cast, ['content/p/cast-a.png']);
  await db.doc('contentProjects/anime1').set({ ...A, plan: { boards: [ab] } });
  await assert.rejects(M.start({ pid: 'anime1', approvedWon: 50000 }), /설정에서 켜고/);
  await db.doc('appSettings/contentStudio').set({ anime: { on: true, capWon: 60000 } });
  await assert.rejects(M.start({ pid: 'anime1', approvedWon: 100 }), /AI 영상 장면이 꼭 필요/);
  await assert.rejects(M.start({ pid: 'anime1', approvedWon: 70000 }), /60,000원까지/);
  const r = await M.start({ pid: 'anime1', approvedWon: 50000 }); assert.equal(r.est.model, 'veo-3.1-generate-001'); assert.equal(r.est.vidWon, Math.ceil(24 * 0.20 * 1400));
  await db.doc('contentProjects/anime2').set({ ...A, cast: [], plan: { boards: [ab] } }); await assert.rejects(M.start({ pid: 'anime2', approvedWon: 50000 }), /기준 그림/);
}
console.log('content-motion: 방식 결정·매물 AI 영상 금지·이어서·실패 장면만 다시·중복 과금 방지·재사용·비용·음성·자막·믹스 OK');
