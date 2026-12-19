// CONTENT STUDIO 2.0 서버 로직 테스트(v5.70). 외부 통신·유료 호출 없음(모의 fetch·Mock 공급자·메모리 DB). 실행: node tests/cs2.test.mjs
import assert from 'node:assert';
import { registry, modelByKey, usable, view, PROVIDERS, routesOf } from '../functions/lib/cs2/registry.js';
import { estimateCost, validateInput, normalizeError, falAdapter, higgsfieldAdapter, elevenAdapter, replicateAdapter, mockAdapter, AdapterError } from '../functions/lib/cs2/adapters.js';
import { recommend, MODES, modeOf } from '../functions/lib/cs2/router.js';
import { boardOf, editScene, sceneType } from '../functions/lib/cs2/director.js';
import { refsFor, consistency, assetsOf } from '../functions/lib/cs2/stylelock.js';
import { applyDict, dictOf, retime, capsFromAlign, mixPlan, settingsFor, presetOf } from '../functions/lib/cs2/voice.js';
import { createBudget, idemKey, summary, premiumOf } from '../functions/lib/cs2/budget.js';
import { parseFreeze, parseBlack, parseLoud, parseSilence, inspect } from '../functions/lib/cs2/qc.js';
import { quote, addRating, addRun, avg } from '../functions/lib/cs2/arena.js';
import { perfOf, linkOf } from '../functions/lib/cs2/perf.js';
import { createStudio } from '../functions/lib/cs2/service.js';
import { memorySecrets } from '../functions/lib/secrets.js';
import { memDb } from './helpers/memdb.mjs';

let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.stack?.split('\n').slice(0, 3).join(' ')); } };
const OWNER = { email: 'boss@p.test', owner: true }, DEV = { email: 'dev@p.test', owner: false };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });

await t('레지스트리: 기존 카탈로그 합침 + 새 공급자, 기본은 모두 비활성', () => {
  const R = registry();
  assert.ok(R.some(m => m.key === 'google:veo-3.1-generate-001' && m.kind === 'video'));
  assert.ok(R.some(m => m.provider === 'typecast' && m.kind === 'voice'));
  assert.ok(R.some(m => m.key === 'fal:seedance-2.5-r2v'));
  for (const m of R.filter(x => !x.mock)) assert.equal(usable(m, { keys: { fal: true, elevenlabs: true, higgsfield: true, typecast: true, openai: true, anthropic: true } }).ok, false, m.key);
  assert.equal(new Set(R.map(m => m.key)).size, R.length);
});
await t('레지스트리: 후보·단가 미확인·연결 코드 없음은 켜도 실행 불가', () => {
  const k = { fal: true, higgsfield: true, elevenlabs: true };
  assert.match(usable(modelByKey('cand:runway'), { over: { state: 'active' }, keys: k }).why, /API ID/);
  assert.match(usable(modelByKey('higgsfield:soul-v2-standard'), { over: { state: 'active' }, keys: k }).why, /단가/);
  assert.match(usable(modelByKey('elevenlabs:sfx'), { over: { state: 'active' }, keys: k }).why, /연결 코드/);
  assert.match(usable(modelByKey('fal:seedance-2.5-r2v'), { over: { state: 'active' }, keys: {} }).why, /키 미등록/);
  assert.equal(usable(modelByKey('fal:seedance-2.5-r2v'), { over: { state: 'test' }, keys: k }).ok, true);
  assert.equal(usable(modelByKey('mock:video-a'), {}).ok, false);
  assert.equal(usable(modelByKey('mock:video-a'), { mock: true }).ok, true);
  const v = view(modelByKey('fal:seedance-2.5-r2v'), { over: { state: 'active', okAt: 5, errAt: 9 }, keys: k });
  assert.equal(v.verified, false); // 오류가 더 최근이면 미검증
});
await t('비용 계산: 초·글자·분 단위, 해상도 단가 없으면 null', () => {
  const s = modelByKey('fal:seedance-2.5-r2v');
  assert.equal(estimateCost(s, { res: '1080p', secs: 10 }, 1400).won, Math.ceil(1.164 * 10 * 1400));
  assert.equal(estimateCost(s, { res: '8k', secs: 10 }), null);
  assert.equal(estimateCost(modelByKey('elevenlabs:multilingual-v2'), { text: 'a'.repeat(1000) }, 1000).won, 80);
  assert.equal(estimateCost(modelByKey('higgsfield:soul-v2-standard'), {}), null);
});
await t('입력 확인: 미지원 조건은 낮추지 않고 오류', () => {
  const k = modelByKey('fal:kling-v3-4k-i2v');
  assert.ok(validateInput(k, { prompt: 'x', res: '1080p', secs: 5 }).some(e => /해상도/.test(e)));
  assert.ok(validateInput(k, { prompt: 'x', res: '4k', secs: 5 }).some(e => /시작 이미지/.test(e)));
  assert.deepEqual(validateInput(k, { prompt: 'x', res: '4k', secs: 5, start: { url: 'u' } }), []);
  const v = modelByKey('google:veo-3.1-generate-001');
  assert.ok(validateInput(v, { prompt: 'x', res: '1080p', ratio: '9:16', secs: 5 }).some(e => /길이/.test(e)));
  assert.ok(validateInput(v, { prompt: 'x', res: '1080p', ratio: '9:16', secs: 8, videoRefs: ['a'] }).some(e => /참고 영상/.test(e)));
});
await t('오류 정리: 4xx 과금 없음, 5xx·시간 초과는 과금 불명확(재시도 금지)', () => {
  assert.equal(normalizeError({ status: 401 }).free, true);
  assert.equal(normalizeError({ status: 429 }).retry, true);
  const u = normalizeError({ status: 502 }); assert.equal(u.free, false); assert.equal(u.retry, false);
  assert.equal(normalizeError({ name: 'TimeoutError' }).code, 'unknown');
});
await t('fal 어댑터: 공식 큐 모양(제출·상태·결과·취소 주소)', async () => {
  const calls = [], fetch = async (u, o = {}) => { calls.push([o.method || 'GET', String(u), o.headers?.Authorization, o.body && JSON.parse(o.body)]);
    if (/queue.fal.run\/bytedance/.test(u) && o.method === 'POST') return json({ request_id: 'r1', status_url: 'https://queue.fal.run/bytedance/seedance-2.5/requests/r1/status', response_url: 'https://queue.fal.run/bytedance/seedance-2.5/requests/r1', cancel_url: 'https://queue.fal.run/bytedance/seedance-2.5/requests/r1/cancel' });
    if (/status$/.test(u)) return json({ status: calls.length > 2 ? 'COMPLETED' : 'IN_PROGRESS' });
    if (/cancel$/.test(u)) return json({});
    return json({ video: { url: 'https://v.fal.media/x.mp4' }, seed: 3 }); };
  const a = falAdapter({ fetch, key: async () => 'k1' }), m = modelByKey('fal:seedance-2.5-r2v');
  const s = await a.submitJob(m, { prompt: 'car', res: '1080p', ratio: '9:16', secs: 6, refs: [{ url: 'https://s/1.jpg' }] });
  assert.equal(calls[0][2], 'Key k1'); assert.equal(calls[0][3].duration, '6'); assert.deepEqual(calls[0][3].image_urls, ['https://s/1.jpg']); assert.equal(calls[0][3].task, 'reference');
  assert.equal((await a.getJobStatus(m, s)).state, 'running');
  const d = await a.getJobStatus(m, s); assert.equal(d.state, 'done'); assert.equal(d.out.url, 'https://v.fal.media/x.mp4');
  assert.equal(await a.cancelJob(m, s), true); assert.equal(calls.at(-1)[0], 'PUT');
  await assert.rejects(falAdapter({ fetch, key: async () => '' }).submitJob(m, {}), e => e.code === 'auth' && e.free);
});
await t('Higgsfield 어댑터: Key id:secret, Idempotency-Key, nsfw·취소 상태', async () => {
  const H = [], fetch = async (u, o = {}) => { H.push([String(u), o.headers]); if (o.method === 'POST' && /soul/.test(u)) return json({ status: 'queued', request_id: 'q9', status_url: 'https://api.higgsfield.ai/requests/q9/status', cancel_url: 'https://api.higgsfield.ai/requests/q9/cancel' }); if (/cancel/.test(u)) return new Response(null, { status: 400 }); return json({ status: 'nsfw' }); };
  const a = higgsfieldAdapter({ fetch, key: async () => 'id1:sec1' }), m = modelByKey('higgsfield:soul-v2-standard');
  const s = await a.submitJob(m, { prompt: 'p' }, { idem: 'abc' });
  assert.equal(H[0][1].Authorization, 'Key id1:sec1'); assert.equal(H[0][1]['Idempotency-Key'], 'abc');
  assert.equal((await a.getJobStatus(m, s)).state, 'blocked');
  assert.equal(await a.cancelJob(m, s), false); // 이미 시작(400)
  await assert.rejects(higgsfieldAdapter({ fetch, key: async () => 'nocolon' }).submitJob(m, {}), e => e.code === 'auth');
});
await t('ElevenLabs 어댑터: with-timestamps, xi-api-key, 발음 사전 3개까지, 글자 시각', async () => {
  let B, Hd; const fetch = async (u, o) => { B = JSON.parse(o.body); Hd = o.headers; assert.match(String(u), /\/v1\/text-to-speech\/v123\/with-timestamps$/); return json({ audio_base64: Buffer.from('mp3data').toString('base64'), alignment: { characters: ['안', '녕', '.'], character_start_times_seconds: [0, 0.2, 0.4], character_end_times_seconds: [0.2, 0.4, 0.5] } }); };
  const r = await elevenAdapter({ fetch, key: async () => 'xk' }).submitJob(modelByKey('elevenlabs:multilingual-v2'), { text: '안녕.', voice: 'v123', settings: { stability: 0.4, speed: 1.05 }, dict: [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }, { id: 'd4' }] });
  assert.equal(Hd['xi-api-key'], 'xk'); assert.equal(B.model_id, 'eleven_multilingual_v2'); assert.equal(B.pronunciation_dictionary_locators.length, 3); assert.equal(B.voice_settings.stability, 0.4);
  assert.equal(r.done.out.dur, 0.5); assert.equal(r.done.billed, 'yes');
});
await t('Replicate 어댑터: 공식 모델 경로·Bearer·succeeded', async () => {
  const fetch = async (u, o = {}) => /predictions$/.test(u) ? json({ id: 'p1', urls: { get: 'https://api.replicate.com/v1/predictions/p1', cancel: 'https://api.replicate.com/v1/predictions/p1/cancel' } }) : json({ status: 'succeeded', output: ['https://r/x.mp4'] });
  const a = replicateAdapter({ fetch, key: async () => 'rk' }), m = { api: 'owner/name' }, s = await a.submitJob(m, { prompt: 'x' });
  assert.equal((await a.getJobStatus(m, s)).out.url, 'https://r/x.mp4');
});

const models = (over = {}, mock = true) => registry().filter(m => mock || !m.mock).map(m => view(m, { over: over[m.key] || {}, keys: { fal: true, elevenlabs: true, typecast: true }, mock }));
await t('라우터: 품질 바닥 아래 모델 제외, 검증 자료 없으면 미검증 표시', () => {
  const r = recommend({ kind: 'video', res: '1080p', ratio: '9:16', secs: 6, refs: 0, type: 'scenic' }, models(), { mode: 'STANDARD' });
  assert.ok(r.excluded.some(x => x.key === 'mock:video-a' && /품질 바닥/.test(x.why)));
  assert.ok(r.alts.length && r.alts.every(a => a.unverified)); assert.match(r.reason, /미검증/);
  const e = recommend({ kind: 'video', res: '720p', ratio: '9:16', secs: 6, type: 'scenic' }, models(), { mode: 'ECO' });
  assert.equal(e.pick, 'mock:video-a'); // 절약 = 비용 낮은 순
});
await t('라우터: 실제 평가 3회 이상 모델이 앞, 채택률 순', () => {
  const st = (n, adopt) => ({ stats: { scenic: { n, adopt, discard: n - adopt, ok: n, fail: 0, sum: {}, cnt: {} } } });
  const r = recommend({ kind: 'video', res: '1080p', ratio: '9:16', secs: 6, type: 'scenic' }, models({ 'mock:video-c': st(4, 1), 'mock:video-b': st(5, 4) }), { mode: 'STANDARD' });
  assert.equal(r.pick, 'mock:video-b'); assert.match(r.reason, /실제 평가 5회 · 채택 80%/);
  assert.equal(r.alts[1].key, 'mock:video-c');
});
await t('라우터: 시네마틱은 참고 이미지 필수, 고품질 모드는 Google 기본 음성 제외', () => {
  const r = recommend({ kind: 'video', res: '1080p', ratio: '9:16', secs: 6, refs: 3, type: 'scenic' }, models(), { mode: 'CINEMATIC' });
  assert.ok(r.excluded.some(x => x.key === 'mock:video-b' && /참고 이미지는 2장까지/.test(x.why)));
  assert.equal(r.pick, 'mock:video-c');
  const ov = { 'google:google-tts': { state: 'active' } };
  const v = recommend({ kind: 'voice', type: 'all' }, models(ov), { mode: 'STANDARD' });
  assert.ok(v.excluded.some(x => x.key === 'google:google-tts' && /Google 기본 음성/.test(x.why)));
  assert.equal(modeOf('AUTO', 'battle'), 'CINEMATIC'); assert.equal(MODES.ECO.pool, 'standard'); assert.equal(MODES.SIGNATURE.pool, 'premium');
});
await t('AI DIRECTOR → 스토리보드: 장면 연출·추천 이유, 실제 매물은 AI 영상 금지', () => {
  const dir = { concept: 'c', hook: 'h', story: ['a'], cta: 'go', scenes: [{ title: '도입', secs: 5, gen: 'ai_video', cam: 'wide', move: 'push', lens: '35mm', emotion: '기대', prompt: 'p' }, { title: '실차', secs: 4, gen: 'real' }] };
  const b = boardOf(dir, { kind: 'guide', mode: 'ECO', ratio: '9:16' }, models());
  assert.equal(b.scenes[0].model, 'mock:video-a'); assert.ok(b.scenes[0].why); assert.equal(b.scenes[0].lens, '35mm'); assert.equal(b.scenes[1].model, '');
  const L = boardOf(dir, { kind: 'listing', mode: 'ECO' }, models()); assert.equal(L.scenes[0].gen, 'real'); assert.equal(L.scenes[0].model, '');
  const e = editScene([{ ...b.scenes[0], lock: true }, b.scenes[1]], b.scenes[0].id, { title: 'x' }); assert.equal(e[0].title, '도입');
  assert.equal(sceneType({ cam: 'detail' }), 'detail');
});
await t('STYLE LOCK: 모델별 참고 이미지 변환(@Image, 시작 프레임, 장수 제한)', () => {
  const refs = [1, 2, 3, 4, 5].map(i => ({ url: `u${i}`, name: `r${i}` }));
  const s = refsFor(modelByKey('fal:seedance-2.5-r2v'), refs, { prompt: 'run' }); assert.match(s.input.prompt, /@Image1 \(r1\)/); assert.equal(s.input.refs.length, 5);
  const v = refsFor(modelByKey('google:veo-3.1-generate-001'), refs, { prompt: 'run' }); assert.equal(v.input.refs.length, 3); assert.equal(v.dropped, 2);
  const k = refsFor(modelByKey('fal:kling-v3-4k-i2v'), refs, { prompt: 'run', prev: { url: 'last' } }); assert.equal(k.input.start.url, 'last');
  assert.equal(consistency({ refsUsed: 0, prompt: '' }, null).find(x => x.k === 'look').state, 'manual');
  assert.deepEqual(assetsOf([{ path: '../x' }, { path: 'content/a/ref.jpg', ok: true }]).map(a => a.path), ['content/a/ref.jpg']);
});
await t('음성: 발음 사전(긴 말 먼저·단어 경계), 실제 길이로 장면 재배치, 자막·ducking', () => {
  assert.equal(applyDict('Model Y FSD와 HW4, kWh'), '모델 와이 에프에스디와 하드웨어 포, 킬로와트시');
  assert.equal(applyDict('MODELY'), 'MODELY');
  const sc = retime([{ id: 'a', secs: 3 }, { id: 'b', secs: 4, transition: 'whip' }], { a: 4.1 });
  assert.equal(sc[0].secs, 4.8); assert.equal(sc[1].start, 4.8); assert.equal(sc[1].secs, 4);
  const mp = mixPlan(sc); assert.equal(mp.duck.ranges.length, 1); assert.equal(mp.hits[0].kind, 'whoosh');
  const c = capsFromAlign('', { chars: [...'안녕. 반가워'], s: [0, .1, .2, .3, .4, .5, .6], e: [.1, .2, .3, .4, .5, .6, .7] }); assert.equal(c.length, 2); assert.equal(c[0].t, '안녕.');
  assert.deepEqual(settingsFor(modelByKey('typecast:ssfm-v30') || { controls: [] }, presetOf({ speed: 1.1, stability: 0.3 })), { speed: 1.1 }); // 타입캐스트는 속도만
  assert.equal(dictOf([['x', 'y'], [1, 2]]).length, 1);
});
await t('예산: 프리미엄 기본 꺼짐, 승인액 부족 차단, 동시 예약 한 번에, 같은 키 중복 과금 없음', async () => {
  const db = memDb(), B = createBudget({ db, FieldValue: db.FieldValue, now: () => Date.UTC(2026, 11, 19) });
  const it = (k, won, pool = 'premium') => ({ key: k, pool, won, pid: 'p1', scene: 's1', provider: 'fal', model: 'm' });
  assert.equal((await B.reserveMany([it('a', 1000)], { approvedWon: 500 })).code, 'approve');
  assert.equal((await B.reserveMany([it('a', 1000)], { approvedWon: 1000 })).code, 'premium-off');
  await db.doc('appSettings/studio2').set({ premium: { on: true, monthWon: 5000, projectWon: 2500, sceneWon: 2000 } });
  assert.equal((await B.reserveMany([it('a', 2100)], { approvedWon: 9999 })).code, 'premium-scene');
  assert.equal((await B.reserveMany([it('a', 1500), it('b', 1500)], { approvedWon: 3000 })).code, 'premium-project'); // 합쳐서 2,500 넘음 → 둘 다 안 됨
  assert.equal(db.m.has('studioLedger/r_a'), false);
  assert.equal((await B.reserveMany([it('a', 1200), it('b', 1200)], { approvedWon: 2400 })).ok, true);
  const d = await B.reserveMany([it('a', 1200)], { approvedWon: 1200 }); assert.deepEqual(d.dup, ['a']);
  assert.equal(db.m.get('studioLedger/p202612').won, 2400);
  await B.settle('a', { billed: 'no', outcome: 'failed' }); assert.equal(db.m.get('studioLedger/p202612').won, 1200);
  await B.settle('a', { billed: 'yes', actualWon: 999 }); assert.equal(db.m.get('studioLedger/p202612').won, 1200); // 중복 정산 없음
  const u = await B.settle('b', { billed: 'unknown', outcome: 'failed' }); assert.equal(u.noRetry, true); assert.equal(u.won, 1200);
  assert.equal(premiumOf({}).on, false); assert.notEqual(idemKey({ pid: 1, attempt: 1 }), idemKey({ pid: 1, attempt: 2 }));
});
await t('예산: 기존 콘텐츠 예산(하루 3,000원) 그대로 적용, AI CENTER 긴급 중지 반영', async () => {
  const db = memDb(), B = createBudget({ db, FieldValue: db.FieldValue, now: () => Date.UTC(2026, 11, 19) });
  const it = (k, won) => ({ key: k, pool: 'standard', won, pid: 'p1', provider: 'google', model: 'm' });
  assert.equal((await B.reserveMany([it('x', 3001)], { approvedWon: 9999 })).code, 'day');
  assert.equal((await B.reserveMany([it('x', 3000)], { approvedWon: 3000 })).ok, true);
  await db.doc('appSettings/aiCenter').set({ stop: true });
  assert.equal((await B.reserveMany([it('y', 1)], { approvedWon: 1 })).code, 'stop');
});
await t('비용 요약: 실패·취소·폐기·채택 영상당', () => {
  const s = summary([{ state: 'settled', won: 1000, outcome: 'done', adopted: true }, { state: 'settled', won: 500, outcome: 'failed', billed: 'unknown' }, { state: 'settled', won: 700, outcome: 'done', adopted: false }, { state: 'held', hold: 300 }]);
  assert.equal(s.spent, 2200); assert.equal(s.failed, 500); assert.equal(s.discarded, 700); assert.equal(s.perAdopted, 2200); assert.equal(s.held, 300);
});
await t('품질 검사: ffmpeg 로그 읽기, 측정 안 한 항목은 수동, 검사 없이 점수 없음', () => {
  const log = '[freezedetect] lavfi.freezedetect.freeze_start: 1.5\n[freezedetect] lavfi.freezedetect.freeze_end: 6.5\n[blackdetect] black_start:0 black_end:0.5 black_duration:0.5\n[silencedetect] silence_start: 10\n[silencedetect] silence_end: 14 | silence_duration: 4\n  Integrated loudness:\n    I:         -20.3 LUFS\n  True peak:\n    Peak:       -0.2 dBFS';
  assert.deepEqual(parseFreeze(log), [{ s: 1.5, e: 6.5 }]); assert.deepEqual(parseBlack(log), [{ s: 0, e: 0.5 }]); assert.deepEqual(parseSilence(log), [{ s: 10, e: 14 }]); assert.deepEqual(parseLoud(log), { lufs: -20.3, peak: -0.2 });
  const none = inspect({}); assert.equal(none.score, null); assert.equal(none.coverage, 0); assert.equal(none.publishable, false);
  const r = inspect({ dur: 40, plan: 30, freeze: parseFreeze(log), black: parseBlack(log), silence: parseSilence(log), ...parseLoud(log), aiGen: true, disclosure: false });
  assert.equal(r.items.find(x => x.k === 'clip').state, 'fail'); assert.equal(r.items.find(x => x.k === 'disclose').state, 'fail'); assert.equal(r.items.find(x => x.k === 'length').state, 'warn');
  assert.equal(r.items.find(x => x.k === 'look').state, 'manual'); assert.ok(r.score < 100);
  assert.equal(inspect({}, { owner: { ok: true } }).approved, true);
});
await t('ARENA: 같은 조건 견적, 못 받는 모델은 이유와 함께 빠짐, 평가 누적', () => {
  const q = quote(models(), { prompt: 'x', res: '1080p', ratio: '9:16', secs: 6, refs: [] }, { fx: 1000 });
  assert.ok(q.skipped.some(s => s.key === 'mock:video-a')); assert.deepEqual(q.items.map(i => i.key), ['mock:video-b', 'mock:video-c']);
  assert.equal(q.total, q.items.reduce((a, i) => a + i.est, 0));
  let st = addRating({}, 'driving', { scores: { look: 5, motion: 3, bogus: 9 }, verdict: 'adopt' }); st = addRun(st, 'driving', { ok: true, won: 100 });
  assert.equal(st.driving.adopt, 1); assert.equal(st.all.n, 1); assert.equal(avg(st.driving, 'look'), 5); assert.equal(st.driving.ok, 1); assert.equal(st.driving.sum.bogus, undefined);
});
await t('성과: 콘텐츠 링크 꼬리표, 모인 값만(없으면 null)', () => {
  assert.match(linkOf('https://partners.example/car/1', 'abc'), /utm_content=cs_abc/);
  const p = perfOf({ id: 'abc', cost: { actualWon: 10000 } }, { leads: [{ src: { content: 'cs_abc' }, status: 'contract' }, { src: { content: 'cs_abc' } }, { src: { content: 'x' } }] });
  assert.equal(p.consults, 2); assert.equal(p.contracts, 1); assert.equal(p.perConsult, 5000); assert.equal(p.views, null); assert.equal(p.clicks, null);
});

await t('전체 흐름(Mock): 시험 모드 → 기획 → 추천 → 견적 → 승인 → 상태 → 평가 → 추천 근거 반영', async () => {
  const db = memDb(), secrets = memorySecrets(); let id = 0;
  const S = createStudio({ db, FieldValue: db.FieldValue, secrets, newId: () => `ar${++id}x`, now: () => Date.UTC(2026, 11, 19), fx: async () => 1000,
    ai: async (task, d) => ({ text: JSON.stringify({ concept: '겨울 배틀', hook: 'h', story: ['a'], cta: 'c', scenes: [{ title: '출발', secs: 6, gen: 'ai_video', cam: 'tracking', move: 'push', prompt: 'two cars race in snow' }, { title: '정리', secs: 4, gen: 'motion' }] }), won: 40 }) });
  await db.doc('contentProjects/pj0001').set({ title: 't', type: 'guide' });
  await assert.rejects(S.settings({ premium: { on: true, monthWon: 1 } }, DEV), /대표/);
  await S.settings({ mock: true }, DEV);
  const st0 = await S.state({}, DEV); assert.ok(st0.models.some(m => m.key === 'mock:video-c' && m.usable)); assert.ok(st0.providers.every(p => !('key' in p)));
  const d = await S.direct({ pid: 'pj0001', brief: { topic: '겨울', kind: 'guide', mode: 'STANDARD', secs: 10 } }, DEV);
  assert.equal(d.board.scenes[0].model, 'mock:video-b'); assert.match(d.board.scenes[0].why, /미검증/);
  const q = await S.quote({ pid: 'pj0001', scene: 's1', models: ['mock:video-b', 'mock:video-c', 'fal:seedance-2.5-r2v'], res: '1080p' });
  assert.equal(q.pool, 'mock'); assert.equal(q.items.length, 2); assert.ok(q.skipped.some(s => s.key === 'fal:seedance-2.5-r2v'));
  await assert.rejects(S.approve({ id: q.id, token: 'bad', approvedWon: q.total }, DEV), /견적이 바뀌었/);
  const a = await S.approve({ id: q.id, token: q.token, approvedWon: q.total }, DEV); assert.equal(a.state, 'running');
  let p = await S.poll({ id: q.id }); p = await S.poll({ id: q.id });
  assert.ok(p.jobs.every(j => j.state === 'done' && j.mock));
  const jb = `${q.id}_mock~video-b`;
  for (let i = 0; i < 3; i++) await S.rate({ job: jb, scores: { look: 4 }, verdict: 'adopt' }, DEV);
  const P = db.m.get('contentProjects/pj0001'); assert.equal(P.studio.scenes[0].take, jb);
  await S.edit({ pid: 'pj0001', id: 's1', op: 'lock' }); await S.edit({ pid: 'pj0001', id: 's1', patch: { title: '바뀜' } });
  assert.equal(db.m.get('contentProjects/pj0001').studio.scenes[0].title, '출발'); // 잠긴 장면
  const qc = await S.qc({ pid: 'pj0001' }, DEV); assert.equal(qc.approved, false); assert.ok(qc.manual > 0);
  await assert.rejects(S.qc({ pid: 'pj0001', owner: { ok: true } }, DEV), /대표/);
  assert.equal((await S.qc({ pid: 'pj0001', owner: { ok: true } }, OWNER)).approved, true);
  assert.equal(db.m.get('contentProjects/pj0001').approved.via, 'studio'); assert.equal(db.m.get('contentProjects/pj0001').stage, 'ready'); // 완성본 → LIBRARY
  await S.qc({ pid: 'pj0001', owner: { ok: false } }, OWNER); assert.equal(db.m.get('contentProjects/pj0001').approved, null); // 승인 거두면 다시 만드는 중
});
await t('전체 흐름: 프리미엄 견적은 대표 승인 + 예산 꺼짐이면 서버 차단, 키는 대표만·값 반환 없음', async () => {
  const db = memDb(), secrets = memorySecrets(); let id = 0, called = 0;
  const S = createStudio({ db, FieldValue: db.FieldValue, secrets, newId: () => `pr${++id}x`, now: () => Date.UTC(2026, 11, 19), fx: async () => 1000, fetch: async () => { called++; return json({}); } });
  await db.doc('contentProjects/pj0002').set({ type: 'battle', studio: { mode: 'CINEMATIC', ratio: '9:16', brief: { kind: 'battle' }, scenes: [{ id: 's1', secs: 6, prompt: 'battle', gen: 'ai_video' }] } });
  await assert.rejects(S.key({ provider: 'fal', key: 'abcdefghij' }, DEV), /대표/);
  assert.deepEqual(await S.key({ provider: 'fal', key: 'abcdefghij' }, OWNER), { has: true });
  await assert.rejects(S.key({ provider: 'higgsfield', key: 'abcdefghij' }, OWNER), /ID:비밀/);
  await assert.rejects(S.model({ key: 'fal:seedance-2.5-r2v', state: 'active' }, DEV), /대표/);
  await S.model({ key: 'fal:seedance-2.5-r2v', state: 'test' }, OWNER);
  const q = await S.quote({ pid: 'pj0002', scene: 's1', models: ['fal:seedance-2.5-r2v'], res: '1080p' });
  assert.equal(q.pool, 'premium'); assert.equal(q.total, Math.ceil(1.164 * 6 * 1000));
  await assert.rejects(S.approve({ id: q.id, token: q.token, approvedWon: q.total }, DEV), /대표/);
  await assert.rejects(S.approve({ id: q.id, token: q.token, approvedWon: q.total }, OWNER), /프리미엄 영상 예산이 꺼져/);
  assert.equal(called, 0); // 유료 호출 없음
  await db.doc('contentProjects/pj0003').set({ type: 'listing_new', studio: { scenes: [{ id: 's1', secs: 6, prompt: 'x', gen: 'ai_video' }] } });
  await assert.rejects(S.quote({ pid: 'pj0003', scene: 's1', models: ['mock:video-c'] }), /매물/);
  // 고품질 카드 상한(capWon): 예산이 켜져 있어도 이 영상 상한을 넘으면 서버 차단
  await db.doc('appSettings/studio2').set({ premium: { on: true, monthWon: 100000 } });
  await db.doc('contentProjects/pj0005').set({ type: 'battle', studio: { mode: 'CINEMATIC', capWon: 5000, ratio: '9:16', brief: { kind: 'battle' }, scenes: [{ id: 's1', secs: 6, prompt: 'battle', gen: 'ai_video' }] } });
  const q5 = await S.quote({ pid: 'pj0005', scene: 's1', models: ['fal:seedance-2.5-r2v'], res: '1080p' });
  await assert.rejects(S.approve({ id: q5.id, token: q5.token, approvedWon: q5.total }, OWNER), /이 영상 상한 5,000원/);
  assert.equal(called, 0);
});
await t('전체 흐름: 제출 중 연결 오류(과금 불명확) → 최대액 유지·재시도 금지', async () => {
  const db = memDb(), secrets = memorySecrets(); await secrets.set('fal', 'k');
  const S = createStudio({ db, FieldValue: db.FieldValue, secrets, newId: () => 'pr9xyz', now: () => Date.UTC(2026, 11, 19), fx: async () => 1000, fetch: async () => { throw Object.assign(new Error('reset'), { name: 'TypeError' }); } });
  await db.doc('appSettings/studio2').set({ premium: { on: true, monthWon: 100000 } });
  await db.doc('contentProjects/pj0004').set({ type: 'battle', studio: { mode: 'CINEMATIC', ratio: '9:16', brief: { kind: 'battle' }, scenes: [{ id: 's1', secs: 6, prompt: 'battle', gen: 'ai_video' }] } });
  await S.model({ key: 'fal:seedance-2.5-r2v', state: 'test' }, OWNER);
  const q = await S.quote({ pid: 'pj0004', scene: 's1', models: ['fal:seedance-2.5-r2v'], res: '1080p' });
  const a = await S.approve({ id: q.id, token: q.token, approvedWon: q.total }, OWNER);
  assert.equal(a.jobs[0].state, 'failed'); assert.equal(a.jobs[0].noRetry, true);
  const r = [...db.m].find(([k]) => k.startsWith('studioLedger/r_'))[1]; assert.equal(r.billed, 'unknown'); assert.equal(r.won, q.total);
});

console.log(`\n${n}개 통과, ${bad}개 실패`); if (bad) process.exit(1);
