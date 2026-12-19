// CONTENT STUDIO 3.0 서버 로직 테스트(v5.140). 외부 통신·유료 호출 없음(모의 fetch·ffmpeg 로그·메모리 DB). 실행: node tests/cs3.test.mjs
import assert from 'node:assert';
import { registry, modelByKey, usable, view } from '../functions/lib/cs2/registry.js';
import { falAdapter, hfBody, estimateCost } from '../functions/lib/cs2/adapters.js';
import { NEW3 } from '../functions/lib/cs3/catalog.js';
import { snapOf, diff, manualOf, approveCheck, replacementsOf } from '../functions/lib/cs3/radar.js';
import { compare, families, evidenceOf } from '../functions/lib/cs3/offers.js';
import { TIERS, processOf, tierOf } from '../functions/lib/cs3/tiers.js';
import { seriesOf, similarity, dupCheck, repeatScenes, nextBrief, DEFAULTS } from '../functions/lib/cs3/series.js';
import { parseCuts, parseDur, measure, linkKind, presetOf, refOf } from '../functions/lib/cs3/reference.js';
import { brandOf, usableAssets, linksOf } from '../functions/lib/cs3/brand.js';
import { review } from '../functions/lib/cs3/directorpro.js';
import { plan, confirm } from '../functions/lib/cs3/timeline.js';
import { gate, markOf } from '../functions/lib/cs3/gate.js';
import { cropOf, cropFilter, exportPlan } from '../functions/lib/cs3/export.js';
import { learn, suggest } from '../functions/lib/cs3/learn.js';
import { TESTS, quoteTest } from '../functions/lib/cs3/testlab.js';
import { createStudio } from '../functions/lib/cs2/service.js';
import { directorTask } from '../functions/lib/aicenter/storyboard.js';
import { memorySecrets } from '../functions/lib/secrets.js';
import { memDb } from './helpers/memdb.mjs';

let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.stack?.split('\n').slice(0, 3).join(' ')); } };
const OWNER = { email: 'boss@p.test', owner: true }, DEV = { email: 'dev@p.test', owner: false };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });
const V = (keys = {}) => registry().map(m => view(m, { over: {}, keys }));

await t('PHASE 01 재조사 모델: 키 중복 없음, 모두 꺼진 채, 단가 미확인·연결 코드 없음은 켜도 실행 불가', () => {
  const R = registry(); assert.equal(new Set(R.map(m => m.key)).size, R.length);
  for (const m of NEW3) { assert.ok(m.checked && m.access, m.key); assert.equal(usable(modelByKey(m.key), { keys: { fal: true, higgsfield: true, runway: true, byteplus: true, alibaba: true, luma: true } }).ok, false, m.key); }
  const k = { fal: true, higgsfield: true, runway: true };
  assert.match(usable(modelByKey('higgsfield:seedance-2.5-r2v'), { over: { state: 'active' }, keys: k }).why, /단가/);
  assert.match(usable(modelByKey('runway:kling_4_5'), { over: { state: 'active' }, keys: k }).why, /연결 코드/);
  assert.equal(usable(modelByKey('fal:kling-4.5p-i2v'), { over: { state: 'test' }, keys: k }).ok, true);
  assert.ok(!R.some(m => /cand:(wan|seedance)-higgsfield/.test(m.key))); // 확인된 후보는 실제 모델로
  assert.equal(modelByKey('google:veo-3.1-generate-001').family, 'veo-3.1');
  // Runway 1 credit = $0.01: Kling 4.5 1080p 24.6 credits = $0.246/초
  assert.equal(modelByKey('runway:kling_4_5').price.usd['1080p'], 0.246);
});
await t('PHASE 01 요청 본문: Kling 4.5(fal)·Seedance 2.5/Kling 4.5(Higgsfield) 공식 항목', async () => {
  let body; const f = falAdapter({ fetch: async (u, o) => { body = JSON.parse(o.body); assert.match(u, /queue\.fal\.run\/kling\/v4\.5-preview\/image-to-video$/); return json({ request_id: 'r1', status_url: 's', response_url: 'r', cancel_url: 'c' }); }, key: async () => 'k' });
  await f.submitJob(modelByKey('fal:kling-4.5p-i2v'), { prompt: 'p', start: { url: 'https://a/s.jpg' }, secs: 10, res: '1080p' });
  assert.deepEqual(body, { prompt: 'p', start_image_url: 'https://a/s.jpg', duration: 10, resolution: '1080p' });
  assert.deepEqual(hfBody(modelByKey('higgsfield:seedance-2.5-r2v'), { prompt: 'p', secs: 8, res: '720p', ratio: '9:16', refs: [{ url: 'u1' }] }), { prompt: 'p', duration: 8, resolution: '720p', aspect_ratio: '9:16', generate_audio: false, image_urls: ['u1'] });
  assert.equal(hfBody(modelByKey('higgsfield:kling-4.5p-t2v'), { prompt: 'p', secs: 5, res: '480p' }).draft, true);
});
await t('PHASE 02 RADAR: 처음은 기준만, 이후 새 모델·단가 변경·사라짐을 찾음, 수동 등록은 공식 출처 필수', () => {
  const cur = snapOf(registry()); assert.deepEqual(diff(null, cur), []);
  const prev = structuredClone(cur); delete prev['fal:kling-4.5p-i2v']; prev['runway:wan3'].price = '{"480p":0.04}'; prev['x:old'] = { api: 'old' };
  const d = diff(prev, cur); assert.ok(d.some(x => x.kind === 'new' && x.key === 'fal:kling-4.5p-i2v')); assert.ok(d.some(x => x.kind === 'price' && x.key === 'runway:wan3' && x.before.price)); assert.ok(d.some(x => x.kind === 'gone' && x.key === 'x:old'));
  assert.ok(manualOf({ provider: 'kling', name: 'Kling 5', src: 'http://x' }).err.length);
  assert.deepEqual(manualOf({ provider: 'kling', name: 'Kling 5', src: 'https://klingai.com/docs', usd: 0.3 }).err, []);
  assert.match(approveCheck(modelByKey('fal:kling-4.5p-i2v'), {}), /테스트 생성/);
  assert.equal(approveCheck(modelByKey('fal:kling-4.5p-i2v'), {}, { force: true }), '');
  assert.equal(approveCheck(modelByKey('fal:kling-4.5p-i2v'), { okAt: 5 }), '');
  assert.match(approveCheck(modelByKey('runway:wan3'), {}, { force: true }), /연결 코드/);
  assert.ok(replacementsOf(modelByKey('fal:kling-v3-4k-i2v'), V()).some(x => x.key === 'fal:kling-o3-4k-i2v'));
});
await t('PHASE 03 공급자 비교: 같은 조건만 비교·최소 과금·나눠 생성·가격 미확인 계산 안 함·재생성은 기록 있을 때만', () => {
  const L = V({ fal: true, higgsfield: true }).map(m => m.key === 'fal:kling-4.5p-t2v' ? { ...m, usable: true } : m);
  const c = compare(L, { family: 'kling-4.5-preview', gen: 't2v', res: '1080p' }, { fx: 1000 });
  const fal = c.rows.find(r => r.key === 'fal:kling-4.5p-t2v'), hf = c.rows.find(r => r.key === 'higgsfield:kling-4.5p-t2v'), rw = c.rows.find(r => r.key === 'runway:kling_4_5');
  assert.equal(fal.cost[10].won, estimateCost(modelByKey('fal:kling-4.5p-t2v'), { res: '1080p', secs: 10 }, 1000).won); assert.equal(hf.cost[10].won, fal.cost[10].won);
  assert.equal(rw.same, false); assert.match(rw.why, /생성 방식 미확인/); // Runway는 방식 미확인 → 비교에서 빠짐
  assert.equal(c.best, 'fal:kling-4.5p-t2v'); assert.equal(fal.regen30, null); // 기록 없음
  const s2 = compare(L, { family: 'seedance-2.5', res: '1080p' }, { fx: 1000 }), hfS = s2.rows.find(r => r.key === 'higgsfield:seedance-2.5-r2v'), rwS = s2.rows.find(r => r.key === 'runway:seedance2_5');
  assert.equal(hfS.cost[10], null); assert.ok(hfS.priceRef); // 가격 미확인
  assert.equal(rwS.cost[5].won, estimateCost(modelByKey('runway:seedance2_5'), { res: '1080p', secs: 5 }, 1000).won);
  const fake = { key: 'z:f', family: 'zf', gen: 't2v', kind: 'video', provider: 'z', res: ['720p'], price: { unit: 'sec', usd: { '720p': 0.01 } }, min: { credits: 128, usdPerCredit: 0.01 } };
  const fz = compare([fake], { family: 'zf', gen: 't2v', res: '720p' }, { fx: 1000 }).rows[0]; assert.equal(fz.cost[5].won, 1280); assert.ok(fz.cost[5].min); // 최소 128 credits
  const k30 = compare(L, { family: 'kling-o3-4k', gen: 'i2v', res: '4k' }, { fx: 1000 }).rows[0]; assert.equal(k30.cost[30].split, 2);
  assert.deepEqual(evidenceOf({ all: { ok: 4, fail: 2, adopt: 2, ms: 8000 } }), { runs: 6, ok: 67, ms: 2000, adopt: 2, perAdopt: 3, enough: true });
  assert.ok(families(V()).some(f => f.family === 'seedance-2.5' && f.providers.length >= 3));
});
await t('PHASE 04 등급: 과정 단계가 다르고 ULTRA FHD 허용, 기존 hq 카드 → 등급', () => {
  assert.ok(TIERS.ULTRA.res.includes('1080p')); assert.ok(TIERS.ULTRA.steps.length > TIERS.PRO.steps.length && TIERS.PRO.steps.length > TIERS.LITE.steps.length);
  assert.equal(tierOf({ hq: 'mas1' }), 'ULTRA'); assert.equal(tierOf({ hq: 'pro2' }), 'PRO'); assert.equal(tierOf({}), 'LITE');
  const p = processOf({ tier: 'PRO', scenes: [{ id: 's1', gen: 'ai_video', model: 'x', sound: 'whoosh' }], voice: { locked: true, low: true } });
  assert.equal(p.items.find(i => i.k === 'voice').state, 'todo'); // Google 기본 음성은 전용 성우가 아님
  assert.equal(p.items.find(i => i.k === 'sfx').state, 'done');
});
await t('PHASE 07 시리즈: 기본 6개·매물 시리즈는 AI 생성 없음·중복 감지·다음 편 기획 입력', () => {
  assert.equal(DEFAULTS.length, 6); assert.equal(seriesOf(DEFAULTS.find(d => d.id === 'pick')).real, true);
  assert.ok(similarity('겨울철 테슬라 주행거리 지키는 법', '겨울 테슬라 주행거리 지키는 방법') >= 0.5);
  assert.equal(dupCheck({ title: '겨울철 테슬라 주행거리 지키는 법' }, [{ id: 'a', title: '겨울 테슬라 주행거리 지키는 방법' }, { id: 'b', title: 'FSD 한국 출시 정리' }])[0].id, 'a');
  assert.deepEqual(repeatScenes([{ id: 's1', cam: 'wide', move: 'push', prompt: 'car' }, { id: 's2', cam: 'wide', move: 'push', prompt: 'car' }]), [{ id: 's2', same: 's1' }]);
  const b = nextBrief({ ...seriesOf(DEFAULTS[0]), character: '흰 SUV 캐릭터' }, [{ title: '1편 눈길 배틀', hook: '누가 이길까' }]);
  assert.match(b.seriesNote, /캐릭터 유지/); assert.match(b.seriesNote, /1편 눈길 배틀/); assert.equal(b.tierP, 'PRO');
});
await t('PHASE 05 REFERENCE: ffmpeg 측정값만 영상 분석, 링크는 메타데이터, 프리셋에 원본 고유 요소 없음', () => {
  const log = 'Duration: 00:00:20.00, start\n[Parsed_showinfo_2] n:0 pts:1 pts_time:1.2 \n pts_time:2.5 \n pts_time:6.0 \n pts_time:12.0';
  assert.deepEqual(parseCuts(log), [1.2, 2.5, 6, 12]); assert.equal(parseDur(log), 20);
  const m = measure({ cuts: parseCuts(log), dur: 20, luma: 40 }); assert.equal(m.shots, 5); assert.equal(m.avgShot, 4); assert.equal(m.hookCuts, 2); assert.equal(m.tone, '어두운 톤');
  assert.equal(linkKind('https://youtu.be/abc').kind, 'youtube'); assert.equal(linkKind('http://x.com'), null);
  const r = refOf({ name: '참고', level: 'video', m, notes: { hook: '빛으로 시작', bogus: 'x' }, script: '원본 대사' }), p = presetOf(r);
  assert.match(p.text, /평균 장면 4초/); assert.match(p.text, /빛으로 시작/); assert.ok(!/원본 대사/.test(p.text)); assert.equal(r.notes.bogus, undefined);
  assert.equal(refOf({ path: '../etc/passwd' }).path, '');
});
await t('PHASE 06 BRAND KIT: 색·자막 정리, 권리 미확인 자산은 자동 사용 안 함, 연결 정보는 업체 정보에서', () => {
  const b = brandOf({ colors: { primary: 'red', accent: '#AABBCC' }, caption: { size: 999 }, assets: [{ id: 'lg1', kind: 'logo', path: 'brand/logo.png', rights: { ok: true, src: '자체 제작', scope: 'all' } }, { id: 'm1', kind: 'sfx', path: 'brand/s.wav', rights: { ok: true, scope: 'all' } }] });
  assert.equal(b.colors.primary, '#111111'); assert.equal(b.colors.accent, '#aabbcc'); assert.equal(b.caption.size, 96);
  assert.deepEqual(usableAssets(b, 'youtube').map(a => a.id), ['lg1']); // 출처 없으면 ok=false
  assert.equal(linksOf({ phone: '010', kakao: 'https://pf.kakao.com/x' }).phone, '010');
});
await t('PHASE 08 DIRECTOR PRO: Hook·목적·AI 생성 이유·확대축소 반복·사진 나열·자동차 검수 목록', () => {
  const sc = [1, 2, 3].map(i => ({ id: `s${i}`, gen: 'image', move: 'push', secs: 4 })).concat([{ id: 's4', gen: 'ai_video', secs: 3, goal: '숫자 설명', cam: 'wide' }]);
  const r = review({ scenes: sc }, { tier: 'PRO' });
  assert.ok(r.warns.some(w => w.k === 'hook' && w.lv === 'fail')); assert.ok(r.warns.some(w => w.k === 'zoom')); assert.ok(r.warns.some(w => w.k === 'slides')); assert.ok(r.warns.some(w => w.k === 'needless'));
  assert.equal(r.car[0].items.length, 9); assert.ok(r.car[0].items.every(i => i.state === 'manual'));
});
await t('PHASE 09 타임라인: 58초 계획이 81초가 되면 확인 필요 + 줄일 글자 수, 확인 전 진행 안 함', () => {
  const scenes = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, secs: 9, say: '가'.repeat(60) }));
  const p = plan(scenes, Object.fromEntries(scenes.map(s => [s.id, 12.8])), 58);
  assert.ok(p.total > 80); assert.equal(p.needConfirm, true); assert.ok(p.cut.length && p.cut.every(c => c.chars > 0)); assert.ok(p.cps > 4);
  assert.equal(confirm(p, 'shorten').ok, false); assert.ok(confirm(p, 'shorten').scenes.some(s => s.shorten)); assert.equal(confirm(p, 'accept').target, Math.ceil(p.total));
  assert.equal(plan(scenes.slice(0, 1), { s0: 3 }, 30).needConfirm, false);
});
await t('PHASE 13 QUALITY GATE: 네 묶음·미검증 구분·실패 하나면 수정 필요·전부 통과해도 승인 전엔 게시 가능까지', () => {
  const qc = { items: [{ k: 'freeze', label: '정지', by: 'tech', state: 'pass' }, { k: 'facts', label: '사실', by: 'owner', state: 'manual' }] };
  const g0 = gate(qc, {}); assert.equal(g0.state, 'review'); assert.ok(g0.groups.tech.length === 1 && g0.groups.fact.some(x => x.k === 'qc_facts'));
  assert.equal(gate(qc, {}, { rules: { slides: '사진 나열' } }).state, 'fix');
  const all = {}; for (const [g, L] of Object.entries({ direct: ['motion', 'car', 'link', 'repeat', 'voice'], fact: ['spec', 'fresh', 'claim', 'rights'], content: ['hook', 'value', 'brand', 'cta'] })) for (const k of L) Object.assign(all, markOf(g, k, { state: 'pass', by: 'owner' }));
  const q2 = { items: [{ k: 'freeze', label: '정지', by: 'tech', state: 'pass' }] };
  assert.equal(gate(q2, all).state, 'ready'); assert.equal(gate(q2, all, { approved: true }).state, 'approved');
  assert.equal(markOf('fact', 'nope', { state: 'pass' }), null);
});
await t('PHASE 12 내보내기: 피사체 위치로 자르기, 없으면 확인 필요, 넓으면 새로 생성 알림, 추적 링크', () => {
  assert.equal(cropOf({ subject: { x: 0.7, w: 0.2 } }, '16:9', '9:16').mode, 'subject');
  assert.equal(cropOf({}, '16:9', '9:16').check, true);
  assert.equal(cropOf({ subject: { x: 0.5, w: 0.9 } }, '16:9', '9:16').mode, 'regen');
  assert.equal(cropOf({}, '9:16', '16:9').mode, 'pad');
  assert.match(cropFilter({ mode: 'subject', keep: 0.316, cx: 0.7 }, 1080, 1920), /^crop=/);
  const e = exportPlan({ id: 'p1', studio: { ratio: '16:9', scenes: [{ id: 's1', secs: 70 }] } }, ['shorts', 'youtube', 'nope']);
  assert.equal(e.length, 2); assert.match(e[0].link, /utm_content=cs_p1/); assert.match(e[0].lenWarn, /권장 60초/); assert.equal(e[0].check, 1);
});
await t('PHASE 14 성과 학습: 표본 3편 미만은 추천 안 함, 매출 없음', () => {
  const P = i => ({ P: { id: `p${i}`, studio: { series: 'news', tier: 'LITE' }, motion: { dur: 30 } }, stats: { views: 100 * i }, perf: { consults: i, cost: 1000 } });
  const L = learn([P(1), P(2)]); assert.equal(L.series[0].enough, false); assert.ok(suggest(L).every(s => s.v === null));
  const L3 = learn([P(1), P(2), P(3)]); assert.equal(suggest(L3).find(s => s.dim === 'series').v, 'news');
  assert.ok(!JSON.stringify(L3).includes('revenue'));
});
await t('PHASE 16 테스트 A~E: 견적만(생성 없음), 쓸 수 없는 모델은 이유와 함께', () => {
  const L = V({ fal: true }).map(m => m.key === 'fal:kling-4.5p-t2v' ? { ...m, usable: true, why: '' } : m);
  const qa = quoteTest(TESTS.A, L, 1000); assert.equal(qa.secs, 13); assert.ok(qa.rows.some(r => r.key === 'fal:kling-4.5p-t2v' && r.won === Math.ceil(0.197 * 5 * 1000) + Math.ceil(0.197 * 8 * 1000)));
  assert.equal(qa.maxWon, qa.rows.find(r => r.usable).won);
  const qd = quoteTest(TESTS.D, L, 1000); assert.equal(qd.kind, 'voice'); assert.ok(qd.rows.length);
  assert.equal(Object.keys(TESTS).join(''), 'ABCDE');
});
await t('감독 스키마: goal·genWhy·viewer·value·twist 필수, 시리즈·프리셋 지시', () => {
  const T = directorTask(class extends Error {}), s = T.json.schema;
  assert.ok(s.required.includes('viewer') && s.properties.scenes.items.required.includes('goal') && s.properties.scenes.items.required.includes('genWhy'));
  const b = T.build({ topic: 'x', seriesNote: '시리즈 A', preset: '평균 장면 2초', tierP: 'ULTRA' });
  assert.match(b.instructions, /seriesNote/); assert.match(b.instructions, /preset/); assert.match(b.instructions, /대표 콘텐츠/);
  const out = JSON.parse(T.check({ viewer: 'v', value: 'a', twist: 't', concept: 'c', hook: 'h', story: [], cta: 'c', scenes: [{ title: 'a', secs: 4, gen: 'motion', goal: 'g', genWhy: 'w' }] }, {}));
  assert.equal(out.viewer, 'v'); assert.equal(out.scenes[0].goal, 'g');
});
await t('서버 흐름: 레이더·활성 승인·시리즈·레퍼런스(oEmbed)·브랜드·점검·타임라인·게이트·내보내기·테스트 프로젝트', async () => {
  const db = memDb(), secrets = memorySecrets(); let id = 0, calls = [];
  const fetch = async u => { calls.push(String(u)); if (/youtube\.com\/oembed/.test(u)) return json({ title: '참고 영상', author_name: '채널', thumbnail_url: 'https://i.ytimg.com/x.jpg' }); return json({}, 404); };
  const S = createStudio({ db, FieldValue: db.FieldValue, secrets, fetch, newId: () => `id${++id}abcdefgh`, now: () => Date.UTC(2026, 11, 19), fx: async () => 1000,
    ff: async args => args.join(' ').includes('select') ? 'Duration: 00:00:10.00\n pts_time:2.0\n pts_time:5.0' : 'YAVG=120', fetchFile: async p => `/tmp/${p.split('/').pop()}` });
  assert.equal((await S.radarScan({}, OWNER)).first, true); assert.equal((await S.radarScan({}, OWNER)).changes, 0);
  await assert.rejects(S.model({ key: 'fal:kling-4.5p-i2v', state: 'active' }, OWNER), /테스트 생성/);
  await S.model({ key: 'fal:kling-4.5p-i2v', state: 'active', force: true }, OWNER); assert.equal(db.m.get('studioModels/fal~kling-4.5p-i2v').forced, true);
  await assert.rejects(S.model({ key: 'runway:kling_4_5', state: 'test' }, OWNER), /연결 코드/);
  assert.equal((await S.seriesList()).list.length, 6);
  await S.seriesSave({ name: 'TESLA NEWS', id: 'news', kind: 'news', tier: 'LITE' }, DEV); assert.equal((await S.seriesList()).list.length, 6);
  await db.doc('contentProjects/pj1').set({ title: '겨울 주행거리', series: 'news', plan: { title: '겨울 테슬라 주행거리 지키는 법' } });
  const nx = await S.seriesNext({ id: 'news', topic: '겨울철 테슬라 주행거리 지키는 방법' }); assert.equal(nx.dup[0].id, 'pj1'); assert.match(nx.brief.seriesNote, /겨울/);
  const r1 = await S.refAdd({ name: 'YT', url: 'https://www.youtube.com/watch?v=abc' }, DEV); assert.equal(r1.level, 'metadata'); assert.equal(r1.meta.title, '참고 영상');
  const r2 = await S.refAdd({ name: '파일', path: 'content/refs/raw/rabcdefgh1.mp4' }, DEV); assert.equal(r2.level, 'video'); assert.equal(r2.m.shots, 3);
  assert.ok(!calls.some(u => /googlevideo|download/.test(u))); // 링크로 영상을 내려받지 않음
  const br = await S.brandSave({ brand: { colors: { accent: '#123456' } } }, DEV); assert.equal(br.brand.v, 1);
  await db.doc('dealerProfiles/main').set({ phone: '010-0000-0000' }); assert.equal((await S.brandGet()).links.phone, '010-0000-0000');
  await db.doc('contentProjects/pj2').set({ title: 't', studio: { tier: 'PRO', hook: 'h', ratio: '16:9', brief: { secs: 20 }, scenes: [{ id: 's1', gen: 'ai_video', secs: 10, say: '가'.repeat(40), cam: 'wide', move: 'push', lens: '35mm', light: 'l', goal: 'g', genWhy: 'w' }, { id: 's2', gen: 'motion', secs: 10, say: '나'.repeat(40) }] } });
  await db.doc('contentJobs/m_pj2').set({ voice: { s1: { dur: 12 }, s2: { dur: 12 } } });
  const dc = await S.directCheck({ pid: 'pj2' }); assert.ok(dc.car.length === 1);
  const tl = await S.timeline({ pid: 'pj2' }); assert.equal(tl.needConfirm, true);
  await S.timeline({ pid: 'pj2', choice: 'accept' }); assert.equal(db.m.get('contentProjects/pj2').studio.timeline.target, Math.ceil(tl.total));
  await assert.rejects(S.voiceLock({ pid: 'pj2', model: 'google:neural2' in {} ? '' : registry().find(m => m.lowQuality).key }), /Google/);
  const g = await S.gate({ pid: 'pj2' }, DEV); assert.equal(g.state, 'review');
  await S.gate({ pid: 'pj2', mark: { g: 'content', k: 'hook', state: 'pass' } }, OWNER); assert.equal(db.m.get('contentProjects/pj2').studio.marks['content.hook'].by, 'owner');
  const ex = await S.exportPlan({ pid: 'pj2', channels: ['shorts'] }); assert.equal(ex.plan[0].ratio, '9:16'); assert.equal(ex.plan[0].check, 2);
  const ts = await S.tests(); assert.equal(ts.tests.length, 5);
  const tp = await S.testSetup({ k: 'A' }, DEV); assert.match(tp.id, /^test_a_/); assert.equal(db.m.get(`contentProjects/${tp.id}`).test, true);
  const of = await S.offers({ family: 'seedance-2.5', res: '1080p' }); assert.ok(of.rows.length >= 3);
  assert.ok(!calls.some(u => /fal\.run|higgsfield\.ai|runwayml|byteplus/.test(u))); // 유료 공급자 호출 0
});
console.log(`\n${n}개 통과, ${bad}개 실패`); if (bad) process.exit(1);
