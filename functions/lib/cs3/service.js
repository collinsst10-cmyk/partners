// CONTENT STUDIO 3.0 서버 동작(v5.140). 서버 함수 'studio'(cs2/service.js)에 이어 붙는다: 같은 권한(관리자만, 대표 전용은 owner 확인)·같은 저장소.
// 새 저장: studioSeries/{id}(시리즈) · studioRefs/{id}(참고 영상 분석) · studioRadar/_snap(레지스트리 지문) · appSettings/studio2.brand(BRAND KIT)
//          contentProjects/{pid}.studio.{tier, series, check, timeline, gate, marks, exports, brandV}
// 이 파일의 동작은 모두 무료다(외부 유료 호출 없음). 유일한 외부 호출은 YouTube 공식 oEmbed(메타데이터, 무료·키 없음)와 기존 ElevenLabs 모델 목록.
import { registry, modelByKey } from '../cs2/registry.js';
import { snapOf, diff, manualOf, replacementsOf } from './radar.js';
import { compare, families } from './offers.js';
import { TIERS, processOf, tierOf } from './tiers.js';
import { DEFAULTS, seriesOf, dupCheck, repeatScenes, nextBrief } from './series.js';
import { CUT_ARGS, LUMA_ARGS, parseCuts, parseDur, parseLuma, measure, linkKind, refOf, presetOf, NOTES } from './reference.js';
import { brandOf, linksOf, stampOf, ASSETS, SCOPES } from './brand.js';
import { review, carMark, CAR_CHECK } from './directorpro.js';
import { plan as tlPlan, confirm as tlConfirm } from './timeline.js';
import { gate, markOf, GROUPS, STATES as GSTATES, ITEMS } from './gate.js';
import { exportPlan, CHANNELS } from './export.js';
import { learn, suggest, DIMS } from './learn.js';
import { TESTS, quoteTest } from './testlab.js';
import { parseSilence, parseLoud } from '../cs2/qc.js';

export function studio3({ db, now, newId, fetch, ff, fetchFile, fx, views, conf, putConf, project, isListing, owner, bad, A }) {
  const save = (pid, studio) => db.doc(`contentProjects/${pid}`).set({ studio }, { merge: true });
  const sid = v => /^[a-z0-9_-]{2,30}$/.test(v || '') ? v : null;
  return {
    // ── PHASE 02 MODEL RADAR: 레지스트리 지문 비교(새 모델·버전·단가·사라짐) + 기존 ElevenLabs 목록 확인 ──
    async radarScan(_, me) {
      const cur = snapOf(registry()), ref = db.doc('studioRadar/_snap'), prev = (await ref.get()).data()?.snap || null, ch = diff(prev, cur), at = new Date(now());
      for (const c of ch) await db.doc(`studioRadar/r_${c.kind}_${c.key.replace(/[^\w-]/g, '_')}`.slice(0, 140)).set({ ...c, name: modelByKey(c.key)?.label || c.key, provider: c.key.split(':')[0], at, seen: false, src: 'registry' }, { merge: true });
      await ref.set({ snap: cur, at, n: Object.keys(cur).length });
      const el = await A.radar({}, me).catch(() => ({ found: [] }));
      return { first: !prev, changes: ch.length, found: el.found?.length || 0 };
    },
    async radarManual(x, me) {
      const { o, err } = manualOf(x); if (err.length) throw bad(`확인해 주세요: ${err.join(', ')}`);
      const id = `m_${o.provider}_${(o.api || o.name).replace(/[^\w-]/g, '_')}`.slice(0, 120);
      await db.doc(`studioRadar/${id}`).set({ ...o, id, src: o.src, manual: true, state: 'review', by: me.email || '', at: new Date(now()), seen: false }, { merge: true });
      return { id };
    },
    async radarSeen({ ids = [] }) { for (const id of ids.slice(0, 60)) if (/^[\w~-]{2,140}$/.test(id) && id !== '_snap') await db.doc(`studioRadar/${id}`).set({ seen: true }, { merge: true }); return { ok: true }; },
    // 지원 종료 → 대체 모델 지정(대표). 기존 프로젝트의 모델 선택은 그대로 두고(자동 교체 없음) 추천에서만 빠진다
    async retire({ key, replacedBy = '' }, me) {
      owner(me); const m = modelByKey(key); if (!m || m.mock) throw bad('모델이 없습니다.');
      if (replacedBy && !modelByKey(replacedBy)) throw bad('대체 모델이 없습니다.');
      await db.doc(`studioModels/${key.replace(/[:/]/g, '~')}`).set({ state: 'retired', replacedBy, at: new Date(now()), by: me.email || '' }, { merge: true });
      const { list } = await views(); return { alts: replacementsOf(m, list) };
    },
    // ── PHASE 03 공급자 비교 ──
    async offers({ family, gen, res, audio = false, refs = 0, mode = 'eco' }) {
      const { list } = await views(); if (!family) return { families: families(list) };
      const L = await db.collection('studioLedger').limit(1).get().then(() => true).catch(() => false), led = {};
      if (L) for (const m of list.filter(x => x.family === family)) { const r = await db.collection('studioLedger').where('model', '==', m.key).limit(300).get().catch(() => ({ docs: [] })); const rows = r.docs.map(d => d.data()).filter(d => d.state === 'settled'); if (rows.length) led[m.key] = { spent: rows.reduce((a, d) => a + (+d.won || 0), 0), adoptedN: rows.filter(d => d.adopted === true).length }; }
      return compare(list, { family, gen, res, audio: !!audio, refs: +refs || 0 }, { fx: await fx(), ledger: led, mode: mode === 'quality' ? 'quality' : 'eco' });
    },
    // ── PHASE 04 제작 등급 과정 ──
    async tier({ pid, tier }) {
      const P = await project(pid), st = P.studio || {};
      if (tier) { if (!TIERS[tier]) throw bad('등급이 맞지 않습니다.'); if (tier !== 'LITE' && isListing(P)) { /* 매물도 PRO 과정은 쓸 수 있으나 AI 영상은 서버가 막는다 */ } await save(pid, { tier }); st.tier = tier; }
      return { ...processOf(st, P), tiers: Object.fromEntries(Object.entries(TIERS).map(([k, t]) => [k, { label: t.label, goal: t.goal, steps: t.steps }])) };
    },
    // ── PHASE 07 시리즈 ──
    async seriesList() {
      const r = await db.collection('studioSeries').limit(60).get(), have = r.docs.map(d => ({ ...d.data(), id: d.id }));
      const L = have.length ? have : DEFAULTS.map(x => ({ ...seriesOf(x), id: x.id, preset: true }));
      return { list: L, seeded: !!have.length };
    },
    async seriesSave(x, me) {
      const se = seriesOf(x), id = sid(x.id) || sid(se.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')) || newId().slice(0, 12).toLowerCase();
      if (!se.name) throw bad('시리즈 이름을 적어 주세요.');
      // 처음 저장할 때 기본 6개도 함께 저장(목록이 비어 보이지 않게)
      const r = await db.collection('studioSeries').limit(1).get(); if (r.empty) for (const d of DEFAULTS) if (d.id !== id) await db.doc(`studioSeries/${d.id}`).set({ ...seriesOf(d), id: d.id, at: new Date(now()) });
      await db.doc(`studioSeries/${id}`).set({ ...se, id, at: new Date(now()), by: me.email || '' }); return { id };
    },
    async seriesRemove({ id }) { if (!sid(id)) throw bad('시리즈가 없습니다.'); await db.doc(`studioSeries/${id}`).delete(); return { ok: true }; },
    async seriesAttach({ pid, id }) { await project(pid); if (!sid(id)) throw bad('시리즈가 없습니다.'); await db.doc(`contentProjects/${pid}`).set({ series: id, studio: { series: id } }, { merge: true }); return { ok: true }; },
    // 다음 편: 이전 편 목록(제목·Hook·대본) → 중복 경고 + 감독 입력(brief). 감독 호출(유료)은 기존 direct가 확인 창 뒤에서 한다
    async seriesNext({ id, topic = '' }) {
      if (!sid(id)) throw bad('시리즈가 없습니다.');
      const d = await db.doc(`studioSeries/${id}`).get(), se = d.exists ? { ...seriesOf(d.data()), id } : DEFAULTS.find(x => x.id === id); if (!se) throw bad('시리즈가 없습니다.');
      const r = await db.collection('contentProjects').where('series', '==', id).limit(60).get(), eps = r.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => (+b.at?.toMillis?.() || 0) - (+a.at?.toMillis?.() || 0))
        .map(p => ({ id: p.id, title: p.plan?.title || p.title || '', hook: p.studio?.hook || p.plan?.hook || '', script: (p.studio?.scenes || p.plan?.scenes || []).map(s => s.say || '').join(' ') }));
      const b = nextBrief(se, eps, topic);
      return { brief: b, dup: topic ? dupCheck({ title: topic }, eps) : [], episodes: eps.slice(0, 10).map(e => ({ id: e.id, title: e.title })), noAI: !!se.real };
    },
    // ── PHASE 05 REFERENCE STUDIO ──
    async refAdd(x, me) {
      const r = refOf(x); if (!r.url && !r.path && !Object.keys(r.notes).length) throw bad('참고 영상 파일·링크·메모 중 하나가 필요합니다.');
      if (r.path) {
        if (!ff || !fetchFile) throw new Error('영상 분석 도구가 없습니다.');
        const f = await fetchFile(r.path), log = await ff(CUT_ARGS(f)), lum = await ff(LUMA_ARGS(f)).catch(() => '');
        r.m = measure({ cuts: parseCuts(log), dur: parseDur(log), silence: parseSilence(log), lufs: parseLoud(log).lufs, luma: parseLuma(lum) }); r.level = 'video';
      } else if (r.url) {
        const k = linkKind(r.url); if (!k) throw bad('https 주소만 넣을 수 있어요.');
        if (k.kind === 'youtube') { try { const o = await fetch(k.oembed, { signal: AbortSignal.timeout(10e3) }); if (o.ok) { const j = await o.json(); r.meta = { title: String(j.title || '').slice(0, 120), author: String(j.author_name || '').slice(0, 60), thumb: /^https:\/\//.test(j.thumbnail_url || '') ? j.thumbnail_url : '' }; } } catch { /* 메타데이터 없음 */ } }
        r.level = Object.keys(r.notes).length ? 'manual' : 'metadata';
      }
      const id = newId(); await db.doc(`studioRefs/${id}`).set({ ...r, id, preset: presetOf({ ...r, id }), by: me.email || '', at: new Date(now()) });
      return { id, level: r.level, m: r.m || null, meta: r.meta || null };
    },
    async refList() { const r = await db.collection('studioRefs').limit(40).get(); return { list: r.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (+b.at?.toMillis?.() || +new Date(b.at) || 0) - (+a.at?.toMillis?.() || +new Date(a.at) || 0)), notes: NOTES }; },
    async refNote({ id, notes = {}, name }) { const ref = db.doc(`studioRefs/${String(id).slice(0, 40)}`), d = (await ref.get()).data(); if (!d) throw bad('참고 자료가 없습니다.'); const r = refOf({ ...d, notes: { ...d.notes, ...notes }, ...(name ? { name } : {}) }); r.level = d.level === 'video' ? 'video' : Object.keys(r.notes).length ? 'manual' : d.level; r.m = d.m; r.meta = d.meta; await ref.set({ ...r, preset: presetOf({ ...r, id }) }, { merge: true }); return { preset: presetOf({ ...r, id }) }; },
    async refRemove({ id }) { await db.doc(`studioRefs/${String(id).slice(0, 40)}`).delete(); return { ok: true }; },
    // ── PHASE 06 BRAND KIT ──
    async brandGet() { const [s, d] = await Promise.all([db.doc('appSettings/studio2').get(), db.doc('dealerProfiles/main').get()]); return { brand: brandOf(s.data()?.brand), links: linksOf(d.data()), assets: ASSETS, scopes: SCOPES }; },
    async brandSave({ brand }, me) {
      const cur = brandOf((await db.doc('appSettings/studio2').get()).data()?.brand), next = brandOf({ ...brand, v: cur.v + 1 });
      await putConf({ brand: next }, me); return { brand: next };
    },
    async brandStamp({ pid }) { await project(pid); const b = brandOf((await db.doc('appSettings/studio2').get()).data()?.brand); await save(pid, { brandV: stampOf(b) }); return { v: b.v }; },
    // ── PHASE 08 AI DIRECTOR PRO 점검(무료) ──
    async directCheck({ pid }) {
      const P = await project(pid), st = P.studio || {}; if (!st.scenes) throw bad('스토리보드가 없습니다.');
      const r = review(st, { tier: tierOf(st) }), rep = repeatScenes(st.scenes);
      await save(pid, { check: { fails: r.fails, n: r.warns.length, at: new Date(now()) } });
      return { ...r, repeat: rep, carItems: CAR_CHECK };
    },
    async carMark({ pid, id, k, state }) {
      const P = await project(pid), sc = (P.studio?.scenes || []).map(s => s.id === id ? carMark(s, k, state) : s);
      await save(pid, { scenes: sc }); return { ok: true };
    },
    // ── PHASE 09 음성 확정 → 타임라인 다시 계산(목표 길이 초과면 대표 확인) ──
    async timeline({ pid, choice }) {
      const P = await project(pid), st = P.studio || {}; if (!st.scenes) throw bad('스토리보드가 없습니다.');
      const J = (await db.doc(`contentJobs/m_${pid}`).get()).data() || {}, durs = { ...Object.fromEntries(Object.entries(J.voice || {}).map(([k, v]) => [k, +v?.dur || 0])), ...(st.voice?.durs || {}) };
      const target = +st.timeline?.target || +st.brief?.secs || +P.plan?.secs || 0, p = tlPlan(st.scenes, durs, target);
      if (!Object.values(durs).some(Boolean)) return { ...p, noVoice: true, note: '아직 만든 음성이 없어 계획 길이 그대로예요.' };
      if (choice) { const c = tlConfirm(p, choice); await save(pid, { scenes: c.scenes, timeline: { target: c.target, total: p.total, ok: c.ok, choice, at: new Date(now()) } }); return { ...p, ...c }; }
      await save(pid, { timeline: { target, total: p.total, ok: !p.needConfirm, at: new Date(now()) } });
      return p;
    },
    async voiceLock({ pid, model = '', voice = '', on = true }) {
      const P = await project(pid), m = model ? modelByKey(model) : null, t = tierOf(P.studio || {});
      if (on && t !== 'LITE' && m?.lowQuality) throw bad('PRO·ULTRA는 Google 기본 음성으로 확정하지 않아요. 전용 성우를 골라 주세요.');
      await save(pid, { voice: { ...(P.studio?.voice || {}), model, voice: String(voice).slice(0, 60), locked: !!on, low: !!m?.lowQuality, at: new Date(now()) } }); return { ok: true };
    },
    // ── PHASE 13 QUALITY GATE(기존 qc 결과 + 사람·AI 기록 + 규칙) ──
    async gate({ pid, mark }, me) {
      const P = await project(pid), st = P.studio || {};
      if (mark) { const g = String(mark.g || ''), m = markOf(g, String(mark.k || ''), { ...mark, by: me?.owner ? 'owner' : 'admin' }); if (!m) throw bad('검수 항목이 맞지 않습니다.'); await save(pid, { marks: m }); st.marks = { ...(st.marks || {}), ...m }; }
      const r = st.scenes ? review(st, { tier: tierOf(st) }) : { warns: [] }, carFail = (st.scenes || []).some(s => Object.values(s.carCheck || {}).includes('fail')) ? '자동차 검수에서 실패 항목이 있어요' : '';
      const res = gate(st.qc || {}, st.marks || {}, { rules: { zoom: r.warns.some(w => w.k === 'zoom'), slides: r.warns.find(w => w.k === 'slides')?.msg || '', carFail }, approved: !!st.qc?.approved, listing: isListing(P) });
      await save(pid, { gate: { state: res.state, fail: res.fail, manual: res.manual, passes: (+st.gate?.passes || 0) + (mark ? 0 : 1), at: new Date(now()) } });
      return { ...res, groups_: GROUPS, states: GSTATES, items: ITEMS };
    },
    // ── PHASE 12 채널별 내보내기 계획(게시는 기존 contentPublish) ──
    async exportPlan({ pid, channels = [] }) {
      const P = await project(pid), b = brandOf((await db.doc('appSettings/studio2').get()).data()?.brand), plan = exportPlan(P, channels.length ? channels : ['shorts', 'reels', 'youtube'], { brand: b, regenWon: null });
      await save(pid, { exports: plan.map(x => ({ ch: x.ch, ratio: x.ratio, regen: x.regen, check: x.check, link: x.link, at: new Date(now()) })) });
      return { plan, channels: Object.fromEntries(Object.entries(CHANNELS).map(([k, c]) => [k, c.label])) };
    },
    // ── PHASE 14 성과 학습(실제 수집값만, 매출 없음) ──
    async learn() {
      const r = await db.collection('contentProjects').limit(300).get(), Ps = r.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => ['published'].includes(p.stage));
      const rows = []; for (const P of Ps.slice(0, 120)) { const s = await db.doc(`contentStats/${P.id}`).get().catch(() => null); rows.push({ P, stats: s?.exists ? s.data() : null, perf: { cost: +P.cost?.actualWon || 0, retention: null, consults: null } }); }
      const L = learn(rows); return { n: rows.length, groups: L, suggest: suggest(L), dims: DIMS };
    },
    // ── PHASE 16 테스트 시나리오: 견적(무료) + 테스트 프로젝트 만들기(생성 없음) ──
    async tests() { const { list } = await views(), rate = await fx(); return { tests: Object.entries(TESTS).map(([k, T]) => ({ k, name: T.name, what: T.what, kind: T.kind, res: T.res || '', ratio: T.ratio || '', ...quoteTest(T, list, rate) })) }; },
    async testSetup({ k }, me) {
      const T = TESTS[k]; if (!T || T.voice) throw bad('영상 테스트만 프로젝트로 만들어요(음성 테스트는 AI 설정 › 음성 비교).');
      const id = `test_${k.toLowerCase()}_${newId().slice(0, 8)}`, { list } = await views();
      await db.doc(`contentProjects/${id}`).set({ title: T.name, type: T.kind === 'battle' ? 'battle' : 'brand', stage: 'draft', test: true, by: me.email || '', at: new Date(now()), updatedAt: new Date(now()),
        studio: { v: 2, test: k, concept: T.what, hook: T.scenes[0]?.title || '', viewer: '내부 비교 테스트', value: '모델 비교', ratio: T.ratio, mode: 'CUSTOM', tier: T.kind === 'battle' ? 'ULTRA' : 'PRO', brief: { kind: T.kind, secs: T.scenes.reduce((a, s) => a + s.secs, 0), ratio: T.ratio }, scenes: T.scenes.map(s => ({ state: 'todo', lock: false, est: 0, won: 0, ver: 0, transition: 'cut', ...s })) } });
      return { id, models: quoteTest(T, list, await fx()).rows.filter(r => r.usable).length };
    },
  };
}
