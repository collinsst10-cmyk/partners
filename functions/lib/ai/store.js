import { createHash } from 'node:crypto';
import { normalizeCenter } from '../aicenter/policy.js';
import { check, totals, ledgerMonthId } from '../aicenter/gate.js';
// AI CENTER(v5.30): 예약 트랜잭션에서 긴급 중지·통합 월 한도를 함께 본다(appSettings/aiCenter + 다른 예산 + 이번 달 콘텐츠 원장)
const guardOf = (b, center, other, ledger, now) => (q, est) => check(normalizeCenter(center || {}), totals({ [b]: q, [b === 'admin' ? 'customer' : 'admin']: other, ledger }, now), est);
// 모델·업무별 이번 달 기록(aiCenter/h-YYYYMM 한 문서, 서버만). 화면 통계·자동 선택 근거
export const healthPatch = (x, at, inc) => {
  const ok = !x.err, d = new Date(at + 9 * 36e5).toISOString().slice(8, 10), m = String(x.model || '-'), t = String(x.task || '-');
  return { m: { [m]: { n: inc(1), err: inc(ok ? 0 : 1), ms: inc(+x.ms || 0), won: inc(+x.won || 0), [ok ? 'lastOk' : 'lastErr']: at, ...(x.cut ? { cut: inc(1) } : {}) } }, t: { [t]: { n: inc(1), err: inc(ok ? 0 : 1), won: inc(+x.won || 0) } }, d: { [d]: inc(+x.won || 0) }, ...(x.vid ? { v: { [x.vid]: inc(+x.won || 0) } } : {}) };
};
export const healthId = at => `h-${new Date(at + 9 * 36e5).toISOString().slice(0, 7).replace('-', '')}`;
// AI 저장. aiQuota·aiCache는 서버만 읽고 쓰며, aiUsageLogs는 서버가 쓰고 관리자가 읽는다(firestore.rules)
// appSettings/ai: 관리자가 화면에서 정한 설정(서버는 읽기만), aiQuota/{admin|customer}: 사용량·예약, aiCache/{hash}: 같은 자료 결과
export function createAiStore(db, FieldValue) {
  const q = b => db.doc(`aiQuota/${b}`), c = h => db.doc(`aiCache/${h}`);
  let style, styleAt = 0;
  return {
    representativeStyle() {
      const now = Date.now();
      if (style && now - styleAt < 30000) return style;
      styleAt = now;
      return style = db.doc('representativeProfiles/private').get().then(d => d.data()?.fields || {}).catch(() => { style = null; return {}; });
    },
    settings: async () => (await db.doc('appSettings/ai').get()).data() || {},
    quota: async b => (await q(b).get()).data() || {},
    updateQuota: (b, fn, opt = {}) => db.runTransaction(async t => {
      const now = Date.now(), refs = [q(b), ...(opt.guard ? [db.doc('appSettings/aiCenter'), q(b === 'admin' ? 'customer' : 'admin'), db.doc(`contentLedger/${ledgerMonthId(now)}`)] : [])];
      const [cur = {}, center, other, ledger] = (await Promise.all(refs.map(r => t.get(r)))).map(d => d.data());
      const next = await fn(structuredClone(cur), opt.guard ? { guard: guardOf(b, center, other, ledger, now) } : null); if (next) t.set(q(b), next); return next || cur;
    }),
    center: async () => (await db.doc('appSettings/aiCenter').get()).data() || {},
    // 승인된 지식만(업무 묶음 g). 60초 동안 서버 메모리에 둔다
    knowledge: (() => { let at = 0, all = null; return async g => { if (!all || Date.now() - at > 60e3) { at = Date.now(); all = (await db.collection('aiKnowledge').where('status', '==', 'approved').limit(200).get()).docs.map(d => d.data()); } return all.filter(k => !k.groups?.length || k.groups.includes(g)); }; })(),
    health: async at => (await db.doc(`aiCenter/${healthId(at)}`).get()).data() || {},
    ledgerDays: async ids => (await db.getAll(...ids.map(id => db.doc(`contentLedger/${id}`)))).map(d => d.data() || null),
    ledger: async at => (await db.doc(`contentLedger/${ledgerMonthId(at)}`).get()).data() || {},
    // 추천 설명용 차량 읽기(공개 여부 판단은 tasks.js의 sellable)
    vehicles: async ids => (await db.getAll(...ids.map(id => db.doc(`vehicles/${id}`)))).map(d => d.exists ? { ...d.data(), id: d.id } : null),
    cache: async h => (await c(h).get()).data() || null,
    saveCache: (h, v) => c(h).set(v),
    log: x => Promise.all([db.collection('aiUsageLogs').add({ ...x, at: FieldValue.serverTimestamp() }), db.doc(`aiCenter/${healthId(Date.now())}`).set(healthPatch(x, Date.now(), FieldValue.increment), { merge: true }).catch(() => {})]),
    // 많이 묻는 질문: insights/faqAsk-YYYYMM 한 문서에 질문별 횟수만(관리자 읽기, 업무앱이 월 1~3문서만 읽음)
    noteAsk: ({ q, car }, at) => q ? db.doc(`insights/faqAsk-${month(at)}`).set({ qs: { [qid(q)]: { q, car, n: FieldValue.increment(1), at: new Date(at) } }, updatedAt: FieldValue.serverTimestamp() }, { merge: true }) : Promise.resolve(),
  };
}
const month = at => new Date(at + 9 * 3600e3).toISOString().slice(0, 7).replace('-', '');
const qid = q => createHash('sha256').update(q.replace(/[\s?？!.,~·]/g, '').toLowerCase()).digest('hex').slice(0, 16);
export function memoryAiStore(settings = {}, cars = {}) {
  const m = new Map(), logs = [], H = {}, KN = []; let chain = Promise.resolve(), s = settings, C = {}, L = {}, now = () => Date.now();
  const inc = n => ({ __inc: n }), mergeInc = (a, b) => { for (const [k, v] of Object.entries(b)) { if (v && typeof v === 'object' && '__inc' in v) a[k] = (+a[k] || 0) + v.__inc; else if (v && typeof v === 'object') mergeInc(a[k] ??= {}, v); else a[k] = v; } return a; };
  return {
    settings: async () => structuredClone(s), setSettings: x => { s = x; },
    center: async () => structuredClone(C), setCenter: x => { C = x; }, setLedger: x => { L = x; }, setClock: f => { now = f; },
    knowledge: async g => KN.filter(k => k.status === 'approved' && (!k.groups?.length || k.groups.includes(g))), kn: KN,
    health: async at => structuredClone(H[healthId(at)] || {}), H,
    ledger: async () => structuredClone(L), ledgerDays: async ids => ids.map(() => null),
    quota: async b => structuredClone(m.get(b) || {}),
    // 트랜잭션처럼 한 번에 하나씩 처리한다(동시 요청 시험용)
    updateQuota: (b, fn, opt = {}) => chain = chain.catch(() => {}).then(async () => { const cur = structuredClone(m.get(b) || {}), t = now(), next = await fn(cur, opt.guard ? { guard: guardOf(b, C, m.get(b === 'admin' ? 'customer' : 'admin'), L, t) } : null); if (next) m.set(b, next); return next || cur; }),
    vehicles: async ids => ids.map(id => cars[id] ? { ...structuredClone(cars[id]), id } : null),
    cache: async h => structuredClone(m.get('c:' + h) || null), saveCache: async (h, v) => { m.set('c:' + h, structuredClone(v)); },
    log: async x => { const t = now(); logs.push({ ...x, at: t }); mergeInc(H[healthId(t)] ??= {}, healthPatch(x, t, inc)); }, logs, raw: m,
    noteAsk: async ({ q, car }, at) => { const k = `a:${month(at)}:${qid(q)}`, o = m.get(k) || { q, car, n: 0 }; o.n++; m.set(k, o); },
  };
}
