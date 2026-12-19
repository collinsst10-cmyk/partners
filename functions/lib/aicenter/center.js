// AI CENTER 서버 동작(v5.30). 서버 함수 ai의 'c.<동작>'으로 부른다(관리자만). 저장 문서:
// appSettings/aiCenter(설정 원본, 서버만 씀) · aiCenter/h-YYYYMM(모델·업무·날짜별 기록, ai/store.js가 씀) · aiCenterHistory(설정 변경 이력)
// aiCompare(같은 입력 모델 비교) · aiKnowledge(PARTNERS 지식, 관리자 읽기·대표 승인)
// 유료 호출(verify·compareRun)은 화면에서 예상 비용을 확인한 뒤에만 부른다(confirm 값이 서버 계산과 맞아야 실행).
import { randomUUID } from 'node:crypto';
import { AiError } from '../ai/errors.js';
import * as B from '../ai/budget.js';
import { catalog, modelOf, statusOf, GROUPS, PROVIDERS, textModels } from './catalog.js';
import { normalizeCenter, OWNER_KEYS, TIERS, AUTOMATION, LEVELS, LOCKED_AUTO, tierOf } from './policy.js';
import { totals, projection, level, anomaly, ledgerMonthId, ledgerDayId } from './gate.js';
import { summarize, suggest } from './stats.js';
import { TEMPLATES } from './pipeline.js';
import { redact } from './redact.js';

const owner = me => { if (!me?.owner) throw new AiError('denied', '대표 계정만 바꿀 수 있습니다.'); };
const KN_KINDS = { voice: '상담·브랜드 문체', check: '차량 점검 기준', model: '모델별 특징', faq: '검증된 FAQ', guide: '구매 가이드', factor: '구매 결정 요인', case: '상담·계약 사례(개인정보 제거)', ban: '과장·허위·금지 표현' };
export { KN_KINDS };
const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const day = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10);

// ai: createAiService 결과(exec·center·states·hasKey·run), db: Firestore(admin)
export function createCenter({ db, FieldValue, ai, tasks = {}, now = Date.now, newId = () => randomUUID().replace(/-/g, '').slice(0, 20) }) {
  const S = db.doc('appSettings/aiCenter');
  const csConf = async () => (await db.doc('appSettings/contentStudio').get()).data() || {};
  const health = async t => (await db.doc(`aiCenter/h-${new Date(t + 9 * 36e5).toISOString().slice(0, 7).replace('-', '')}`).get()).data() || {};

  // 미디어 모델(이미지·영상·음성·받아 적기): 지금 CONTENT STUDIO 설정에서 쓰는 모델인지, 이번 달 그 종류 비용이 있는지
  function mediaActive(m, cs) {
    if (m.kind === 'image') return (cs.imgModel || 'gemini-2.5-flash-image') === m.id;
    if (m.kind === 'video') return cs.aiVideo === true && (cs.vidModel || 'veo-3.1-lite-generate-001') === m.id;
    if (m.kind === 'voice') return (cs.voiceEngine === 'typecast') === (m.provider === 'typecast');
    return false; // 받아 적기는 영상 편집에서 필요할 때만 쓴다
  }
  async function models(me) {
    const t = now(), c = await ai.center(), [st, cs, led, h1] = await Promise.all([ai.states(c), csConf(), db.doc(`contentLedger/${ledgerMonthId(t)}`).get().then(d => d.data() || {}), health(t)]);
    const s = (await ai.run('status', {}, me)).settings, using = new Set([s.model, s.customer?.model, s.csModel].filter(Boolean));
    const kindWon = { image: 'img', video: 'vid', voice: 'tts', stt: 'stt' };
    return Promise.all(catalog().map(async m => {
      let state = m.kind === 'text' ? st.states[m.id] : null;
      if (m.kind === 'text' && state !== '오류' && using.has(m.id)) state = state === '검증 완료' ? '사용 중' : state === '키 등록' ? '미검증' : state;
      if (m.kind !== 'text') {
        const active = mediaActive(m, cs), used = (active || m.kind === 'stt') && (+led[kindWon[m.kind]] || 0) > 0;
        state = statusOf(m, { hasKey: PROVIDERS[m.provider]?.key ? await ai.hasKey(PROVIDERS[m.provider].key) : true, use: used ? { lastOk: t } : null, off: c.off.includes(m.id), active });
      }
      const x = h1.m?.[m.id] || {};
      return { ...m, state, active: m.kind === 'text' ? using.has(m.id) : mediaActive(m, cs), calls: +x.n || 0, err: +x.err || 0, ms: x.n ? Math.round(x.ms / x.n) : null, won: Math.round(+x.won || 0), lastOk: +x.lastOk || 0, lastErr: +x.lastErr || 0, cut: +x.cut || 0 };
    }));
  }
  async function overview(me) {
    const t = now(), c = await ai.center(), st = await ai.run('status', {}, me), cs = await csConf();
    const ids = Array.from({ length: 30 }, (_, i) => t - (29 - i) * 864e5);
    const [qa, qc, led, h1, h0, days] = await Promise.all([
      db.doc('aiQuota/admin').get().then(d => d.data()), db.doc('aiQuota/customer').get().then(d => d.data()), db.doc(`contentLedger/${ledgerMonthId(t)}`).get().then(d => d.data() || {}),
      health(t), health(t - 31 * 864e5), db.getAll(...ids.map(x => db.doc(`contentLedger/${ledgerDayId(x)}`))).then(r => r.map(d => d.data() || {})),
    ]);
    const sum = totals({ admin: qa, customer: qc, ledger: led }, t);
    const csCap = +cs.monthWon > 0 ? +cs.monthWon : 30000, caps = { admin: st.admin.monthLimit, customer: st.customer.monthLimit, content: csCap };
    const capAll = c.totalMonthWon || caps.admin + caps.customer + caps.content, proj = projection(sum.all, t);
    // 최근 30일: 글 AI(기록 문서의 날짜별 합) + 콘텐츠 원장(날짜 문서). 기록이 없는 날은 0(가짜 값 없음)
    const trend = ids.map((x, i) => { const d = day(x), hm = d.slice(0, 7) === day(t).slice(0, 7) ? h1 : h0; return { day: d, ai: Math.round(+hm.d?.[d.slice(8)] || 0), content: Math.round(+days[i].won || 0) }; }).map(r => ({ ...r, won: r.ai + r.content }));
    const byTask = {}; for (const [k, v] of Object.entries(h1.t || {})) byTask[k] = Math.round(+v.won || 0);
    for (const k of ['img', 'vid', 'tts', 'stt']) if (+led[k] > 0) byTask[`cs:${k}`] = Math.round(+led[k]);
    const byGroup = {}; for (const [k, v] of Object.entries(byTask)) { const g = k.startsWith('cs:') ? 'make' : Object.keys(GROUPS).find(x => GROUPS[x].tasks.includes(k)) || 'system'; byGroup[g] = (byGroup[g] || 0) + v; }
    const errs = Object.values(h1.m || {}).reduce((a, x) => a + (+x.err || 0), 0), calls = Object.values(h1.m || {}).reduce((a, x) => a + (+x.n || 0), 0);
    // 회사별 비용(v5.31): 글 AI = 기록 문서의 모델별 합(aiCenter/h-YYYYMM), 콘텐츠 제작 = 한 달 원장의 회사별 합(pv, v5.31부터 기록).
    // 회사를 알 수 없는 금액(이전 기록·기록 문서가 없는 AI 기능)은 '회사 구분 전'으로 따로 둔다(지어내지 않음)
    const KIND = { img: '이미지', vid: '영상', tts: '음성', stt: '받아 적기' }, pv = {};
    const addP = (p, label, won) => { if (!(won > 0)) return; const x = pv[p] ??= { won: 0, items: {} }; x.won += won; x.items[label] = (x.items[label] || 0) + won; };
    let textKnown = 0, mediaKnown = 0;
    for (const [id, x] of Object.entries(h1.m || {})) { const m = modelOf(id), w = +x.won || 0; textKnown += w; addP(m?.provider || 'other', m?.label || id, w); }
    for (const [p, ks] of Object.entries(led.pv || {})) for (const [k, w] of Object.entries(ks || {})) { mediaKnown += +w || 0; addP(p, KIND[k] || k, +w || 0); }
    const rest = Math.max(0, Math.round(sum.admin + sum.customer - textKnown)) + Math.max(0, Math.round(sum.content - mediaKnown)); if (rest > 0) addP('unknown', '회사 구분 전 기록', rest);
    const byProvider = Object.entries(pv).map(([id, x]) => ({ id, name: PROVIDERS[id]?.name || (id === 'unknown' ? '회사 구분 전' : '기타'), won: Math.round(x.won), items: Object.entries(x.items).map(([label, w]) => ({ label, won: Math.round(w) })).sort((a, b) => b.won - a.won) })).sort((a, b) => (a.id === 'unknown') - (b.id === 'unknown') || b.won - a.won);
    const ms = await models(me), todo = [];
    // 확인할 일: 쉬운 문장 + 누가 할 일인지(boss = 대표가 정함, dev = 개발자가 설정)
    if (!st.settings.enabled) todo.push({ k: 'off', who: 'dev', t: 'AI가 꺼져 있어요', to: 'settings/ai' });
    for (const p of st.providers) if (!p.hasKey) todo.push({ k: 'key', who: 'dev', t: `${p.name} 연결 키가 없어요`, to: 'settings/ai' });
    if (!st.fx && st.settings.fxAuto) todo.push({ k: 'fx', who: 'dev', t: '환율을 받지 못해 비용 계산이 부정확해요', to: 'settings/ai' });
    for (const m of ms) if (m.active && ['미등록', '미검증', '키 등록', '설정 필요'].includes(m.state)) todo.push({ k: 'verify', who: 'dev', t: m.state === '미등록' ? `${m.label}: 연결 키가 없어요` : `${m.label}: 아직 실제로 써 본 기록이 없어요`, to: m.state === '미등록' ? (m.kind === 'voice' ? 'cs/settings' : 'settings/ai') : 'ai/models' });
    if (!c.totalMonthWon) todo.push({ k: 'cap', who: 'boss', t: '한 달 AI 비용 한도를 정해 주세요', to: 'ai' });
    const routeAuto = Object.values(c.route).filter(r => r.mode === 'auto').length;
    return {
      at: t, center: c, test: st.test, sums: sum, caps, capAll, totalSet: !!c.totalMonthWon, proj, level: level(sum.all, capAll, c.alerts), anomaly: anomaly(trend.slice(0, -1).map(r => ({ day: r.day, won: r.won })), trend[trend.length - 1]),
      trend, byGroup, byProvider, labels: { ...Object.fromEntries(Object.entries(GROUPS).map(([k, g]) => [k, g.label])), make: '콘텐츠 제작(이미지·영상·음성)' }, calls, errs,
      // 공급자 상태: 키 + 그 공급자 모델의 실제 성공 기록(정적 표시값 대신)
      providers: st.providers.map(p => ({ id: p.id, name: p.name, hasKey: p.hasKey, state: !p.hasKey ? '미등록' : ms.some(m => m.provider === p.id && ['사용 중', '검증 완료'].includes(m.state)) ? '검증 완료' : '키 등록' })), fx: st.fx, enabled: st.settings.enabled, customerOn: st.settings.customer?.enabled === true, todo,
      routing: { auto: routeAuto, fixed: Object.values(c.route).filter(r => r.mode === 'fixed').length, total: Object.keys(c.route).length },
      models: ms.filter(m => m.active).map(m => ({ id: m.id, label: m.label, kind: m.kind, state: m.state })),
    };
  }
  // 설정 저장: 서버가 정리하고 이력을 남긴다. 예산 값·중지 해제는 대표만
  async function save({ patch }, me) {
    if (!patch || typeof patch !== 'object') throw new AiError('bad-request', '바꿀 값이 없습니다.');
    const cur = (await S.get()).data() || {}, next = { ...cur };
    for (const k of ['tier', 'route', 'auto', 'off', 'retries', ...OWNER_KEYS]) if (Object.hasOwn(patch, k)) { if (OWNER_KEYS.includes(k)) owner(me); next[k] = patch[k]; }
    // 자동 실행 잠금 항목(고객 발송·외부 게시·고비용 제작)은 서버가 승인 후 실행으로 되돌린다
    const n = normalizeCenter(next); delete n.stop; delete n.stopAt; delete n.stopBy;
    const keep = { stop: cur.stop === true, ...(cur.stop ? { stopAt: cur.stopAt, stopBy: cur.stopBy } : {}) };
    await S.set({ ...n, ...keep, updatedAt: FieldValue.serverTimestamp(), updatedBy: me.email || me.uid || '' });
    await db.collection('aiCenterHistory').add({ at: FieldValue.serverTimestamp(), by: me.email || '', keys: Object.keys(patch).slice(0, 10), before: normalizeCenter(cur), after: n });
    return { center: { ...n, ...keep } };
  }
  return {
    overview: (_, me) => overview(me),
    models: async (_, me) => ({ models: await models(me), providers: PROVIDERS }),
    // 등급별 1회 최대 비용(예약 기준): 업무의 작업 중 가장 큰 입력·출력 한도 × 그 등급 첫 후보 모델 단가. 실측이 아니라 상한이다
    policy: async (_, me) => {
      const c = await ai.center(), st = await ai.run('status', {}, me), s = st.settings, fx = s.fxAuto ? st.fx?.rate || s.usdKrw : s.usdKrw, est = {};
      if (fx) for (const g of Object.keys(GROUPS)) for (const [k, tp] of Object.entries(TIERS)) {
        const m = tp.models.find(id => (modelOf(id)?.tasks || []).includes(g)); if (!m) continue;
        const pad = /opus/.test(m) ? 4000 : /astra/.test(m) ? 8000 : 0, sm = B.forModel({ ...s, usdKrw: fx }, m);
        const won = Math.max(0, ...GROUPS[g].tasks.filter(x => tasks[x]).map(x => B.estimate(sm, tasks[x].maxIn, tasks[x].images ? 1 : 0, tasks[x].maxOut + pad)));
        (est[g] ??= {})[k] = { model: m, won: Math.ceil(won) };
      }
      return { center: c, eff: Object.fromEntries(Object.keys(GROUPS).map(g => [g, tierOf(c, g)])), groups: GROUPS, tiers: TIERS, automation: AUTOMATION, levels: LEVELS, locked: [...LOCKED_AUTO], templates: TEMPLATES, kinds: KN_KINDS, est, fx: fx || null, models: textModels().map(m => ({ id: m.id, label: m.label, tasks: m.tasks })) };
    },
    save,
    // 긴급 중지: 관리자 누구나 켤 수 있고, 해제는 대표만. 켜는 즉시 모든 AI 예약이 막힌다(진행 중인 호출은 끝까지 정산)
    stop: async (_, me) => { await S.set({ stop: true, stopAt: now(), stopBy: me.email || '' }, { merge: true }); await db.collection('aiCenterHistory').add({ at: FieldValue.serverTimestamp(), by: me.email || '', keys: ['stop'] }); return { stop: true }; },
    resume: async (_, me) => { owner(me); await S.set({ stop: false, stopAt: 0, stopBy: '' }, { merge: true }); await db.collection('aiCenterHistory').add({ at: FieldValue.serverTimestamp(), by: me.email || '', keys: ['resume'] }); return { stop: false }; },
    history: async () => ({ items: (await db.collection('aiCenterHistory').orderBy('at', 'desc').limit(30).get()).docs.map(d => ({ id: d.id, ...d.data(), at: d.data().at?.toMillis?.() || 0 })) }),
    restore: async ({ id }, me) => { const h = (await db.doc(`aiCenterHistory/${str(id, 40)}`).get()).data(); if (!h?.before) throw new AiError('bad-request', '되돌릴 수 없는 기록입니다.'); const { stop, stopAt, stopBy, ...b } = h.before; return save({ patch: b }, me); },
    // 모델 검증: 아주 짧은 요청 1회(관리자 예산, 1원 미만). 성공하면 기록 문서에 lastOk가 남아 '검증 완료'가 된다
    verify: async ({ model }, me) => {
      const m = modelOf(model); if (!m || m.kind !== 'text') throw new AiError('bad-request', '글 모델만 이 화면에서 확인할 수 있습니다. 이미지·영상·음성은 CONTENT STUDIO 제작으로 확인합니다.');
      const r = await ai.exec({ task: 'ping', data: {} }, me, { model: m.id }); return { ok: true, cost: r.cost ?? 0 };
    },
    // 같은 입력 모델 비교: 먼저 견적(무료), 화면 확인 후 confirm(견적 합계)과 함께 실행
    compareEstimate: async ({ input, models: list }, me) => estimateCompare(input, list, me),
    compareRun: async ({ input, models: list, confirm, title }, me) => {
      const e = await estimateCompare(input, list, me); if (!(+confirm >= e.total)) throw new AiError('approval', `예상 비용 ${e.total}원을 확인해 주세요.`);
      const id = newId(), res = [];
      for (const m of e.items) { // 순서대로(동시에 부르면 같은 예산을 겹쳐 잡는다)
        const t0 = now();
        try { const r = await ai.exec({ task: 'ac_compare', data: { q: e.input }, approve: true }, me, { model: m.model }); res.push({ model: m.model, est: m.est, won: r.cost ?? 0, ms: now() - t0, text: r.text.slice(0, 3000) }); }
        catch (x) { res.push({ model: m.model, est: m.est, won: 0, ms: now() - t0, err: String(x.message || x).slice(0, 120) }); }
      }
      const doc = { title: str(title, 60) || e.input.slice(0, 40), input: e.input, at: now(), by: me.email || '', items: res };
      await db.doc(`aiCompare/${id}`).set(doc); return { id, ...doc };
    },
    // 대표 평가: 점수(1~5)·사실 오류 수·채택 여부·메모
    compareRate: async ({ id, model, score, facts, adopt, note }) => {
      const ref = db.doc(`aiCompare/${str(id, 40)}`), d = (await ref.get()).data(); if (!d) throw new AiError('bad-request', '비교 기록이 없습니다.');
      const items = d.items.map(x => x.model !== model ? (adopt === true ? { ...x, adopt: false } : x) : { ...x, score: Math.min(Math.max(Math.round(+score) || 0, 0), 5), facts: Math.min(Math.max(Math.round(+facts) || 0, 0), 99), adopt: adopt === true, note: str(note, 200) });
      await ref.update({ items }); return { items };
    },
    compareList: async () => ({ items: (await db.collection('aiCompare').orderBy('at', 'desc').limit(20).get()).docs.map(d => ({ id: d.id, ...d.data() })) }),
    // PARTNERS KNOWLEDGE: 저장하면 초안(draft, 버전 +1). 고객 답변에는 대표가 승인한 것만 쓰인다
    knList: async () => ({ items: (await db.collection('aiKnowledge').orderBy('updatedAt', 'desc').limit(200).get()).docs.map(d => ({ id: d.id, ...d.data(), updatedAt: d.data().updatedAt?.toMillis?.() || 0 })), kinds: KN_KINDS }),
    knSave: async ({ id, kind, title, body, source, groups }, me) => {
      if (!Object.hasOwn(KN_KINDS, kind)) throw new AiError('bad-request', '종류를 골라 주세요.'); const t = str(title, 60), b = redact(str(body, 1200)); if (!t || !b) throw new AiError('bad-request', '제목과 내용을 넣어 주세요.');
      const ref = id ? db.doc(`aiKnowledge/${str(id, 40)}`) : db.collection('aiKnowledge').doc(), old = id ? (await ref.get()).data() : null; if (id && !old) throw new AiError('bad-request', '없는 자료입니다.');
      const gs = (Array.isArray(groups) ? groups : []).filter(g => Object.hasOwn(GROUPS, g) && !GROUPS[g].hidden).slice(0, 10);
      const doc = { kind, title: t, body: b, source: str(source, 200), groups: gs, status: 'draft', version: (old?.version || 0) + 1, updatedAt: FieldValue.serverTimestamp(), by: me.email || '', ...(old ? { prev: { body: old.body, version: old.version || 1 } } : {}) };
      await ref.set(doc); return { id: ref.id };
    },
    knApprove: async ({ id, ok }, me) => { owner(me); await db.doc(`aiKnowledge/${str(id, 40)}`).update({ status: ok === false ? 'archived' : 'approved', approvedBy: me.email || '', approvedAt: FieldValue.serverTimestamp() }); return {}; },
    perf: async (_, me) => {
      const t = now(), [h1, h0, cmp] = await Promise.all([health(t), health(t - 31 * 864e5), db.collection('aiCompare').orderBy('at', 'desc').limit(50).get().then(r => r.docs.map(d => d.data()))]);
      const sum = summarize(h1, h0, cmp), c = await ai.center();
      return { ...sum, suggestions: suggest(sum, c, (await models(me)).reduce((a, m) => (a[m.id] = m.state, a), {})) };
    },
  };
  async function estimateCompare(input, list, me) {
    const q = redact(str(input, 2000)); if (!q) throw new AiError('bad-request', '비교할 입력을 넣어 주세요.');
    const ids = [...new Set((Array.isArray(list) ? list : []).filter(id => modelOf(id)?.kind === 'text'))].slice(0, 3); if (ids.length < 2) throw new AiError('bad-request', '비교할 모델을 2개 이상 골라 주세요.');
    const st = await ai.run('status', {}, me), s = st.settings, fx = s.fxAuto ? st.fx?.rate || s.usdKrw : s.usdKrw; if (!fx) throw new AiError('setup', '환율이 없어 예상 비용을 계산할 수 없습니다.');
    const items = ids.map(id => { const sm = B.forModel({ ...s, usdKrw: fx }, id), pad = /^claude-opus/.test(id) ? 4000 : /astra/.test(id) ? 8000 : 0; return { model: id, est: Math.ceil(B.estimate(sm, q.length + 300, 0, 1500 + pad)) }; });
    return { input: q, items, total: items.reduce((a, x) => a + x.est, 0) };
  }
}
export { tierOf, textModels };
