// CONTENT STUDIO 2.0 서버 동작(v5.70). 서버 함수 'studio'가 부른다(관리자만, 예산·키·모델 켜기는 대표만).
// 저장: appSettings/studio2(설정, 서버만 씀) · studioModels/{모델}(관리자 상태·검증·평가 누적) · studioArena/{id}(비교) · studioJobs/{id}(생성 작업)
//       studioLedger/*(프리미엄 예산·예약) · studioRadar/{id}(새 모델·가격·종료 알림) · contentProjects/{pid}.studio(스토리보드·STYLE LOCK·음성·검수)
// 유료 호출은 '견적 → 대표 승인 → 예약 → 제출' 순서로만 일어난다. 과금이 불명확한 실패는 자동으로 다시 부르지 않는다.
import { randomUUID } from 'node:crypto';
import { PROVIDERS, registry, modelByKey, view, STATES, COMMERCIAL } from './registry.js';
import { adapterFor, AdapterError, normalizeError, downloadResult, estimateCost } from './adapters.js';
import { MODES, recommend } from './router.js';
import { boardOf, editScene, editAll, sceneType, normScene } from './director.js';
import { brief as briefOf } from '../aicenter/storyboard.js';
import { assetsOf, refsFor, consistency } from './stylelock.js';
import { quote, addRating, addRun, VERDICTS, CRIT } from './arena.js';
import { createBudget, premiumOf, idemKey, summary } from './budget.js';
import { dictOf, presetOf, PRESET_KINDS, DICT } from './voice.js';
import { inspect, probe } from './qc.js';
import { perfOf, tagOf } from './perf.js';
import { studio3 } from '../cs3/service.js';
import { approveCheck } from '../cs3/radar.js';

export class StudioError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = m => new StudioError('bad-request', m);
const owner = me => { if (!me?.owner) throw new StudioError('denied', '대표 계정만 할 수 있습니다.'); };
const id40 = v => /^[\w-]{3,40}$/.test(v || '') ? v : null;
const S2 = x => ({ mock: x.mock === true, mode: Object.hasOwn(MODES, x.mode) ? x.mode : 'AUTO', fixed: x.fixed && typeof x.fixed === 'object' ? x.fixed : {}, premium: premiumOf(x.premium), dict: Array.isArray(x.dict) ? dictOf(x.dict) : dictOf(DICT), presets: Object.fromEntries(Object.keys(PRESET_KINDS).map(k => [k, presetOf(x.presets?.[k] || {})])), radarAt: x.radarAt || 0 });

// deps: db, FieldValue, secrets({has,get,set,remove}), fetch, put(path, bytes, mime), ai(task, data) → { text, won }, fx(), now, newId, veo, tcast, ff(args) → stderr, fetchFile(path, tmp) → 로컬 파일
export function createStudio({ db, FieldValue, secrets, fetch = globalThis.fetch, put = async () => {}, ai = null, fx = async () => 1450, now = Date.now, newId = () => randomUUID().replace(/-/g, '').slice(0, 20), veo = null, tcast = null, mockAdapter = null, ff = null, fetchFile = null, signUrl = async () => '' }) {
  const B = createBudget({ db, FieldValue, now });
  const conf = async () => S2((await db.doc('appSettings/studio2').get()).data() || {});
  const putConf = (patch, me) => db.doc('appSettings/studio2').set({ ...patch, updatedAt: new Date(now()), updatedBy: me?.email || '' }, { merge: true });
  const keys = async () => Object.fromEntries(await Promise.all(Object.entries(PROVIDERS).filter(([, p]) => p.secret).map(async ([k, p]) => [k, await secrets.has(p.secret).catch(() => false)])));
  const overs = async () => { const out = {}; for (const m of registry()) { const d = await db.doc(`studioModels/${m.key.replace(/[:/]/g, '~')}`).get(); if (d.exists) out[m.key] = d.data(); } return out; };
  const mref = k => db.doc(`studioModels/${k.replace(/[:/]/g, '~')}`);
  async function views() { const [K, O, s] = await Promise.all([keys(), overs(), conf()]); return { K, s, list: registry().filter(m => s.mock || !m.mock).sort((a, b) => !!a.mock - !!b.mock).map(m => view(m, { over: O[m.key] || {}, keys: K, mock: s.mock })) }; }
  const adapter = p => adapterFor(p, { fetch, keys: pp => secrets.get(PROVIDERS[pp].secret), veo, tcast, mock: mockAdapter });
  const project = async pid => { if (!id40(pid)) throw bad('콘텐츠가 없습니다.'); const d = await db.doc(`contentProjects/${pid}`).get(); if (!d.exists) throw bad('콘텐츠가 없습니다.'); return { ...d.data(), id: pid }; };
  const isListing = P => !!P?.vid || ['listing_new', 'price_drop', 'long_stock', 'review'].includes(P?.type) || P?.studio?.kind === 'listing';

  const A = {
    // 전체 상태(키 값은 절대 돌려주지 않는다: 등록 여부만)
    async state(_, me) {
      const { K, s, list } = await views(), t0 = now(), ym = new Date(t0 + 9 * 36e5).toISOString().slice(0, 7).replace('-', '');
      const [pm, radar] = await Promise.all([db.doc(`studioLedger/p${ym}`).get(), db.collection('studioRadar').limit(30).get().catch(() => ({ docs: [] }))]);
      return { owner: !!me?.owner, providers: Object.entries(PROVIDERS).filter(([k]) => s.mock || k !== 'mock').map(([k, p]) => ({ id: k, name: p.name, doc: p.doc, checked: p.checked, signup: p.signup || '', price: p.price || '', keyForm: p.keyForm || '', secret: !!p.secret, has: p.secret ? !!K[k] : null, existing: !!p.existing })),
        models: list, states: STATES, commercial: COMMERCIAL, modes: MODES, settings: { mock: s.mock, mode: s.mode, fixed: s.fixed, premium: s.premium, dict: s.dict, presets: s.presets, radarAt: s.radarAt }, premiumMonth: +pm.data()?.won || 0, radar: radar.docs.map(d => ({ id: d.id, ...d.data() })) };
    },
    // 키 등록·삭제(대표만). Secret Manager 보관함(ai-<공급자>-key)이 먼저 있어야 한다(만드는 것은 배포 때 승인)
    async key({ provider, key }, me) {
      owner(me); const p = PROVIDERS[provider]; if (!p?.secret) throw bad('키가 필요 없는 공급자입니다.');
      const k = String(key || '').trim(); if (k.length < 8 || k.length > 400 || /\s/.test(k)) throw bad('키 형식이 맞지 않습니다.');
      if (p.keyForm === 'id:secret' && !/^[^:]+:[^:]+$/.test(k)) throw bad('Higgsfield 키는 "ID:비밀" 모양입니다.');
      await secrets.set(p.secret, k); await db.doc(`aiCenterHistory/${newId()}`).set({ at: new Date(now()), by: me.email || '', keys: [`studio.key.${provider}`] }); return { has: true };
    },
    async removeKey({ provider }, me) { owner(me); const p = PROVIDERS[provider]; if (!p?.secret) throw bad('키가 필요 없는 공급자입니다.'); await secrets.remove(p.secret); return { has: false }; },
    // 모델 상태(활성·테스트로 켜기는 대표만, 끄기·지원 종료·상업 조건 기록은 관리자). 가격 수동 갱신(공식 목록 API가 없는 공급자)
    async model({ key, state, commercial, price, src, force = false }, me) {
      const m = modelByKey(key); if (!m || m.mock) throw bad('모델이 없습니다.');
      const patch = { at: new Date(now()), by: me.email || '' };
      if (state != null) { if (!STATES[state]) throw bad('상태가 맞지 않습니다.'); if (['active', 'test'].includes(state)) owner(me); patch.state = state; }
      // v5.140 MODEL RADAR: 운영(활성) 반영은 테스트 성공 기록이 있거나 대표가 한 번 더 확인(force)했을 때만. 승인 기록을 남긴다
      if (state === 'active') { const why = approveCheck(m, (await mref(key).get()).data() || {}, { force: force === true }); if (why) throw new StudioError('busy', why); patch.approvedAt = new Date(now()); patch.approvedBy = me.email || ''; patch.forced = force === true; }
      if (state === 'test' && (m.noAdapter || m.candidate)) throw bad('연결 코드가 없는 모델은 테스트할 수 없습니다.');
      if (commercial != null) { if (!COMMERCIAL[commercial]) throw bad('상업 조건 값이 맞지 않습니다.'); patch.commercial = commercial; }
      if (price != null) { owner(me); const u = +price; if (!(u > 0 && u < 1000)) throw bad('단가가 맞지 않습니다.'); if (!/^https:\/\//.test(src || '')) throw bad('공식 가격 페이지 주소가 필요합니다.'); patch.price = { usd: u, src: String(src).slice(0, 300), at: new Date(now()) }; }
      await mref(key).set(patch, { merge: true }); return { ok: true };
    },
    // 설정: 시험 모드·기본 모드·직접 지정·발음 사전·성우 프리셋(관리자) / 프리미엄 예산(대표만, 자동 상향 없음)
    async settings(x, me) {
      const p = {};
      if (x.mock != null) p.mock = x.mock === true;
      if (x.mode != null) { if (!MODES[x.mode]) throw bad('모드가 맞지 않습니다.'); p.mode = x.mode; }
      if (x.fixed != null) p.fixed = Object.fromEntries(Object.entries(x.fixed || {}).filter(([k, v]) => ['video', 'image', 'voice'].includes(k) && modelByKey(v)).map(([k, v]) => [k, v]));
      if (x.dict != null) p.dict = dictOf(x.dict);
      if (x.presets != null) p.presets = Object.fromEntries(Object.keys(PRESET_KINDS).filter(k => x.presets[k]).map(k => [k, presetOf(x.presets[k])]));
      if (x.premium != null) { owner(me); p.premium = premiumOf(x.premium); }
      await putConf(p, me); return (await A.state({}, me)).settings;
    },
    // MODEL RADAR: 공식 목록 API가 있는 공급자만 확인(현재 ElevenLabs GET /v1/models, 키가 있을 때). 새 모델은 알림만(자동 활성화·자동 유료 테스트 없음)
    async radar(_, me) {
      const out = [], K = await keys(), at = new Date(now());
      if (K.elevenlabs) {
        try {
          const r = await fetch('https://api.elevenlabs.io/v1/models', { headers: { 'xi-api-key': await secrets.get('elevenlabs') }, signal: AbortSignal.timeout(15e3) });
          if (r.ok) { const L = await r.json(), have = new Set(registry().filter(m => m.provider === 'elevenlabs').map(m => m.api)); for (const m of (Array.isArray(L) ? L : []).slice(0, 80)) if (m?.model_id && !have.has(m.model_id)) out.push({ id: `el_${m.model_id}`.replace(/[^\w-]/g, '_').slice(0, 60), provider: 'elevenlabs', api: m.model_id, name: String(m.name || m.model_id).slice(0, 60), kind: 'new' }); for (const k of have) if (!['sound-generation', 'music'].includes(k) && !(Array.isArray(L) && L.some(m => m.model_id === k))) out.push({ id: `el_gone_${k}`.replace(/[^\w-]/g, '_'), provider: 'elevenlabs', api: k, name: k, kind: 'gone' }); }
          else out.push({ id: 'el_err', provider: 'elevenlabs', kind: 'error', name: `목록 확인 실패(${r.status})` });
        } catch { out.push({ id: 'el_err', provider: 'elevenlabs', kind: 'error', name: '목록 확인 실패(연결)' }); }
      }
      for (const a of out) await db.doc(`studioRadar/${a.id}`).set({ ...a, at, seen: false }, { merge: true });
      await putConf({ radarAt: now() }, me);
      return { found: out, manual: Object.entries(PROVIDERS).filter(([k, p]) => p.secret && k !== 'elevenlabs').map(([k, p]) => ({ provider: k, name: p.name, doc: p.doc, why: k === 'elevenlabs' ? '' : '공식 모델 목록 API 미확인 → 관리자 수동 갱신' })) };
    },
    // AI DIRECTOR: 기획(AI CENTER cs_direct, 관리자 AI 예산·확인 창 뒤) → 장면별 연출 + 추천 AI → contentProjects/{pid}.studio
    async direct({ pid, brief, approvedWon = 0 }, me) {
      const P = await project(pid); if (!ai) throw new StudioError('unavailable', 'AI 연결이 없습니다.');
      const b = briefOf({ ...brief, kind: isListing(P) ? 'listing' : brief?.kind }), mode = Object.hasOwn(MODES, brief?.mode) ? brief.mode : (await conf()).mode;
      const r = await ai('cs_direct', { ...b, approvedWon }, me), dir = JSON.parse(r.text);
      const { list } = await views(), board = boardOf(dir, { ...b, mode }, list, { fx: await fx() });
      await db.doc(`contentProjects/${pid}`).set({ studio: { ...board, brief: b, by: me.email || '', at: new Date(now()) } }, { merge: true });
      return { board, won: r.won || 0 };
    },
    // 추천 다시 계산(무료): 모드를 바꾸거나 모델 상태가 바뀌었을 때
    async route({ pid, mode }) {
      const P = await project(pid), st = P.studio; if (!st?.scenes) throw bad('스토리보드가 없습니다.');
      const { list, s } = await views(), m = Object.hasOwn(MODES, mode) ? mode : st.mode || s.mode, rate = await fx(), refs = Object.keys(st.brief?.lock?.refs || {}).length + (st.assets || []).filter(a => a.ok).length;
      const recs = {}, scenes = st.scenes.map(x => {
        if (x.lock || !['ai_video', 'image'].includes(x.gen)) return x;
        const r = recommend({ kind: x.gen === 'image' ? 'image' : 'video', res: m === 'SIGNATURE' ? '4k' : '1080p', ratio: st.ratio, secs: x.secs, refs, type: sceneType(x) }, list, { mode: m, kind: st.brief?.kind, fixed: s.fixed, fx: rate });
        recs[x.id] = { alts: r.alts.slice(0, 4), excluded: r.excluded.slice(0, 8), pool: r.pool };
        return { ...x, model: r.pick || '', why: r.reason, est: r.alts[0]?.cost?.won || 0, unverified: !!r.alts[0]?.unverified };
      });
      await db.doc(`contentProjects/${pid}`).set({ studio: { scenes, mode: m } }, { merge: true });
      return { scenes, mode: m, recs };
    },
    // 대표 수정(전체 또는 장면별). 잠긴 장면은 바뀌지 않는다
    async edit({ pid, id, patch, all = false, op }) {
      const P = await project(pid), st = P.studio; if (!st?.scenes) throw bad('스토리보드가 없습니다.');
      let sc = st.scenes;
      if (op === 'lock') sc = sc.map(s => s.id === id ? { ...s, lock: !s.lock } : s);
      else sc = all ? editAll(sc, patch || {}) : editScene(sc, id, patch || {});
      sc = sc.map(normScene);
      await db.doc(`contentProjects/${pid}`).set({ studio: { scenes: sc } }, { merge: true }); return { scenes: sc };
    },
    // STYLE LOCK 기준 자료(경로만 저장, 대표 승인 표시)
    async assets({ pid, list }) { await project(pid); const a = assetsOf(list); await db.doc(`contentProjects/${pid}`).set({ studio: { assets: a } }, { merge: true }); return { assets: a }; },
    // MODEL ARENA 견적(무료). 저장해 두고 승인 때 같은 견적인지 확인한다
    async quote({ pid, scene, models: keysIn = [], res = '1080p', secs, ratio }) {
      const P = await project(pid), st = P.studio || {}, sc = (st.scenes || []).find(s => s.id === scene); if (!sc) throw bad('장면이 없습니다.');
      if (isListing(P)) throw bad('실제 매물 콘텐츠는 AI 영상을 만들지 않습니다.');
      if (sc.lock) throw bad('잠긴 장면입니다. 잠금을 풀고 비교하세요.');
      const { list } = await views(), pick = list.filter(m => keysIn.includes(m.key)), x = { prompt: sc.prompt, res, ratio: ratio || st.ratio || '9:16', secs: +secs || sc.secs, refs: [] };
      const q = quote(pick, x, { fx: await fx() }), id = newId();
      const pool = q.items.length && q.items.every(i => i.mock) ? 'mock' : (MODES[st.mode || 'AUTO'] ? (['CINEMATIC', 'SIGNATURE', 'CUSTOM'].includes(st.mode) || st.brief?.kind === 'battle' || st.brief?.kind === 'brand' ? 'premium' : 'standard') : 'standard');
      await db.doc(`studioArena/${id}`).set({ pid, scene, type: sceneType(sc), input: x, items: q.items, skipped: q.skipped, total: q.total, token: q.token, pool, state: 'quote', at: new Date(now()) });
      return { id, ...q, pool };
    },
    // 승인 → 한 번에 예약 → 제출. 프리미엄 묶음은 대표만 승인. approvedWon ≥ 합계여야 한다
    async approve({ id, token, approvedWon }, me) {
      const ref = db.doc(`studioArena/${id40(id) || '_'}`), a = (await ref.get()).data(); if (!a) throw bad('비교 견적이 없습니다.');
      if (a.token !== token) throw bad('견적이 바뀌었습니다. 다시 확인해 주세요.');
      if (a.state !== 'quote') return { state: a.state };
      if (a.pool === 'premium') owner(me);
      const P = await project(a.pid), st = P.studio || {};
      // v5.70: 고품질 카드로 정한 이 영상의 상한(capWon). 이미 예약·사용한 금액 + 이번 견적이 넘으면 막는다(고품질 예산의 영상당 한도도 따로 적용)
      const cap = Math.round(+st.capWon || 0), add = a.items.filter(i => !i.mock).reduce((s, i) => s + (+i.est || 0), 0);
      if (cap > 0 && add > 0) { const used = +(await db.doc(`studioLedger/j_${a.pid}`).get()).data()?.won || 0; if (used + add > cap) throw new StudioError('busy', `이 영상 상한 ${cap.toLocaleString('ko-KR')}원을 넘어요(사용 ${used.toLocaleString('ko-KR')}원 + 이번 ${add.toLocaleString('ko-KR')}원).`); }
      const lock = st.brief?.lock, refsRaw = await Promise.all((st.assets || []).filter(x => x.ok).slice(0, 30).map(async x => ({ url: await signUrl(x.path), name: x.name, path: x.path })));
      const items = a.items.map(i => ({ ...i, key2: idemKey({ pid: a.pid, scene: a.scene, model: i.key, input: a.input, attempt: id }) }));
      const R = await B.reserveMany(items.map(i => ({ key: i.key2, pool: i.mock ? 'mock' : a.pool, won: i.mock ? 0 : i.est, pid: a.pid, scene: a.scene, provider: i.provider, model: i.key })), { approvedWon: Math.round(+approvedWon || 0) });
      if (!R.ok) { await ref.set({ state: 'quote', err: R.msg }, { merge: true }); throw new StudioError(R.code === 'approve' ? 'bad-request' : 'busy', R.msg); }
      const jobs = [];
      for (const i of items) {
        const m = modelByKey(i.key), ad = adapter(m.provider), conv = refsFor(m, refsRaw.filter(r => r.url), { prompt: a.input.prompt }), input = { ...a.input, ...conv.input, res: i.res, audio: false, wantLast: true };
        const j = { arena: id, type: a.type, pid: a.pid, scene: a.scene, model: i.key, provider: m.provider, est: i.est, ledger: i.key2, mock: !!m.mock, refsUsed: (conv.input.refs || []).length, refNote: conv.note, at: new Date(now()), t0: now() };
        try {
          if (!ad) throw new AdapterError('unsupported', '연결 코드 없음', { free: true });
          const s = await ad.submitJob(m, input, { idem: i.key2 });
          if (s.done) Object.assign(j, await finish(m, j, s.done)); else Object.assign(j, { state: 'running', jobId: s.jobId, urls: s.urls || {} });
        } catch (e) {
          const n = normalizeError(e); await B.settle(i.key2, { billed: n.free ? 'no' : 'unknown', outcome: 'failed' });
          Object.assign(j, { state: 'failed', err: n.message, code: n.code, noRetry: !n.free });
          await mref(i.key).set({ stats: addRun((await mref(i.key).get()).data()?.stats, a.type, { ok: false }), errAt: now() }, { merge: true });
        }
        const jid = `${id}_${i.key.replace(/[:/]/g, '~')}`; await db.doc(`studioJobs/${jid}`).set(j); jobs.push({ id: jid, ...j });
      }
      await ref.set({ state: 'running', approvedWon: Math.round(+approvedWon || 0), by: me.email || '', jobs: jobs.map(j => j.id) }, { merge: true });
      return { state: 'running', jobs: jobs.map(pub) };
    },
    // 상태 확인(화면이 몇 초마다 부른다). 끝난 결과는 바로 Storage로 옮기고 정산한다
    async poll({ id }) {
      const a = (await db.doc(`studioArena/${id40(id) || '_'}`).get()).data(); if (!a) throw bad('비교가 없습니다.');
      const out = [];
      for (const jid of a.jobs || []) {
        const ref = db.doc(`studioJobs/${jid}`); let j = (await ref.get()).data(); if (!j) continue;
        if (['running', 'queued'].includes(j.state)) {
          const m = modelByKey(j.model), ad = adapter(m.provider);
          try { const s = await ad.getJobStatus(m, { ...j, input: a.input }); j.polled = (+j.polled || 0) + 1; if (['queued', 'running'].includes(s.state)) j = { ...j, state: s.state }; else j = { ...j, ...(await finish(m, j, s)) }; }
          catch (e) { j = { ...j, pollErr: normalizeError(e).message }; }
          await ref.set(j);
        }
        out.push({ id: jid, ...pub(j) });
      }
      if (out.length && out.every(j => !['running', 'queued'].includes(j.state))) await db.doc(`studioArena/${id}`).set({ state: 'done' }, { merge: true });
      return { jobs: out, input: a.input, items: a.items, scene: a.scene, pid: a.pid };
    },
    // 취소(대기 중일 때, 지원하는 공급자만)
    async cancel({ job }) {
      const ref = db.doc(`studioJobs/${String(job || '').slice(0, 120)}`), j = (await ref.get()).data(); if (!j) throw bad('작업이 없습니다.');
      const m = modelByKey(j.model), ad = adapter(m.provider);
      if (!ad?.cancel || !ad.cancelJob) return { ok: false, why: '이 공급자는 취소를 지원하지 않습니다.' };
      const ok = await ad.cancelJob(m, j).catch(() => false);
      if (ok) { await B.settle(j.ledger, { billed: j.provider === 'higgsfield' ? 'no' : 'unknown', outcome: 'canceled' }); await ref.set({ state: 'canceled' }, { merge: true }); }
      return { ok, why: ok ? '' : '이미 만들기 시작해 취소할 수 없습니다.' };
    },
    // 평가·채택·폐기·재생성 요청·잠금. 평가는 장면 유형별로 모델 기록에 쌓인다(라우터 근거)
    async rate({ job, scores = {}, verdict }, me) {
      const ref = db.doc(`studioJobs/${String(job || '').slice(0, 120)}`), j = (await ref.get()).data(); if (!j) throw bad('작업이 없습니다.');
      if (!VERDICTS.includes(verdict)) throw bad('결정이 맞지 않습니다.');
      const a = (await db.doc(`studioArena/${j.arena}`).get()).data() || {}, sc = Object.fromEntries(Object.keys(CRIT).filter(k => +scores[k] >= 1 && +scores[k] <= 5).map(k => [k, Math.round(+scores[k])]));
      if (!j.mock) await mref(j.model).set({ stats: addRating((await mref(j.model).get()).data()?.stats, a.type, { scores: sc, verdict }) }, { merge: true });
      await ref.set({ verdict, scores: sc, ratedBy: me.email || '', ratedAt: new Date(now()) }, { merge: true });
      if (['adopt', 'discard', 'lock'].includes(verdict) && j.ledger) await B.mark(j.ledger, verdict !== 'discard');
      if (['adopt', 'lock'].includes(verdict)) {
        const P = await project(j.pid), scenes = (P.studio?.scenes || []).map(s => s.id === j.scene ? { ...s, take: job, model: j.model, state: 'done', won: (+s.won || 0) + (+j.won || 0), lock: verdict === 'lock' ? true : s.lock } : s);
        await db.doc(`contentProjects/${j.pid}`).set({ studio: { scenes } }, { merge: true });
      }
      return { ok: true };
    },
    // 품질 검사: 최종 파일이 있으면 ffmpeg로 측정, 계획·자막·장면 자료와 함께 판정. AI·대표 평가는 따로
    async qc({ pid, owner: ow = null, ai: aiEval = null }, me) {
      const P = await project(pid), st = P.studio || {}; let m = {};
      const path = P.motion?.final || P.final?.path || '';
      if (path && ff && fetchFile) { try { const f = await fetchFile(path); m = await probe(f, ff); } catch (e) { m = { probeErr: String(e?.message || e).slice(0, 80) }; } }
      const scenes = st.scenes || [], caps = (P.motion?.caps || []).map(c => ({ t: c.t }));
      const aiGen = scenes.some(s => s.gen === 'ai_video' && s.take);
      Object.assign(m, { dur: +P.motion?.dur || 0, plan: scenes.reduce((a, s) => a + (+s.secs || 0), 0) || +P.plan?.secs || 0, ...(caps.length ? { caps, maxCap: 18 } : {}), ...(scenes.length ? { scenes: scenes.map(s => ({ id: s.id, hash: s.take || '', voiceSec: s.voiceSec || 0, secs: s.secs })) } : {}), disclosure: P.studio?.disclose === true, aiGen });
      if (ow) owner(me);
      const prev = P.studio?.qc || {}, res = inspect(m, { ai: aiEval || prev.ai || null, owner: ow || prev.owner || null });
      const cons = scenes.filter(s => s.take).map(s => ({ id: s.id, items: consistency(s, st.brief?.lock) }));
      // v5.70: 대표 최종 승인이면 완성본(approved)으로 표시 → LIBRARY로 간다. 승인을 거두면 다시 만드는 중
      const fin = ow ? (res.approved ? { approved: { at: now(), by: me?.uid || '', via: 'studio' }, stage: P.stage === 'published' || P.stage === 'scheduled' ? P.stage : 'ready' } : P.approved?.via === 'studio' ? { approved: null, stage: 'review' } : {}) : {};
      await db.doc(`contentProjects/${pid}`).set({ ...fin, studio: { qc: { ...res, ai: aiEval || prev.ai || null, owner: ow || prev.owner || null, at: new Date(now()), cons } } }, { merge: true });
      return { ...res, cons };
    },
    // 비용 요약(프로젝트): 예약·실패·취소·폐기·채택 영상당
    async cost({ pid }) {
      await project(pid); const r = await db.collection('studioLedger').where('pid', '==', pid).limit(500).get();
      return summary(r.docs.map(d => d.data()));
    },
    // 사업 성과(기존 기록 재사용, 실제 값만)
    async perf({ pid }) {
      const P = await project(pid), tag = tagOf(pid);
      const [st, ev, ld] = await Promise.all([db.doc(`contentStats/${pid}`).get().catch(() => null), db.collection('events').where('src.content', '==', tag).limit(2000).get().catch(() => ({ docs: [] })), db.collection('leads').where('src.content', '==', tag).limit(500).get().catch(() => ({ docs: [] }))]);
      const evs = ev.docs.map(d => d.data()), lds = ld.docs.map(d => d.data());
      return perfOf(P, { stats: st?.exists ? st.data() : null, events: evs.length ? evs : [], leads: lds.length ? lds : [] });
    },
    // 음성 비교 견적(무료): 같은 대사를 여러 목소리로. 실제 생성은 arena와 같은 승인·예약 흐름(다음 단계에서 화면 연결)
    async voiceQuote({ text, models: keysIn = [] }) {
      const { list, s } = await views(), t = String(text || '').slice(0, 300); if (!t.trim()) throw bad('대사가 없습니다.');
      const rate = await fx(), spoken = t; // 발음 사전 적용은 생성 직전(voice.applyDict)
      return { items: list.filter(m => m.kind === 'voice' && keysIn.includes(m.key)).map(m => ({ key: m.key, label: m.label, usable: m.usable, why: m.why, cost: estimateCost(m, { text: spoken }, rate), lowQuality: !!m.lowQuality })), dict: s.dict.length };
    },
  };
  // 결과 정리: 받자마자 Storage로(공급자 주소는 만료됨) → 정산 → 모델 기록
  async function finish(m, j, s) {
    const won = s.billed === 'no' ? 0 : j.est, path = `content/${j.pid}/arena/${j.arena}-${m.key.replace(/[:/]/g, '~')}.mp4`;
    if (s.state === 'done') {
      let saved = '';
      if (!m.mock) { try { const f = await downloadResult(s.out, { fetch }); await put(path, f.bytes, f.mime); saved = path; } catch (e) { await B.settle(j.ledger, { billed: s.billed === 'no' ? 'no' : 'yes', outcome: 'failed' }); return { state: 'failed', err: `결과 저장 실패: ${normalizeError(e).message}`, won, noRetry: true }; } }
      await B.settle(j.ledger, { billed: m.mock ? 'no' : s.billed, outcome: 'done' });
      const ms = now() - (j.t0 || now());
      await mref(m.key).set({ stats: addRun((await mref(m.key).get()).data()?.stats, j.type, { ok: true, won, ms }), okAt: now() }, { merge: true });
      return { state: 'done', file: saved, mock: !!m.mock, won, ms, last: s.out?.last || '' };
    }
    await B.settle(j.ledger, { billed: s.billed || 'unknown', outcome: s.state });
    await mref(m.key).set({ stats: addRun((await mref(m.key).get()).data()?.stats, j.type, { ok: false }), errAt: now() }, { merge: true });
    return { state: s.state, err: s.err || '', won: s.billed === 'no' ? 0 : j.est, noRetry: s.billed !== 'no' };
  }
  Object.assign(A, studio3({ db, now, newId, fetch, ff, fetchFile, fx, views, conf, putConf, project, isListing, owner, bad, A }));
  const pub = j => ({ model: j.model, provider: j.provider, state: j.state, err: j.err || '', file: j.file || '', mock: !!j.mock, est: j.est, won: j.won ?? null, ms: j.ms || null, noRetry: !!j.noRetry, verdict: j.verdict || '', refNote: j.refNote || '' });
  return A;
}
