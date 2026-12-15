import { createHash } from 'node:crypto';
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
    updateQuota: (b, fn) => db.runTransaction(async t => { const cur = (await t.get(q(b))).data() || {}, next = await fn(structuredClone(cur)); if (next) t.set(q(b), next); return next || cur; }),
    // 추천 설명용 차량 읽기(공개 여부 판단은 tasks.js의 sellable)
    vehicles: async ids => (await db.getAll(...ids.map(id => db.doc(`vehicles/${id}`)))).map(d => d.exists ? { ...d.data(), id: d.id } : null),
    cache: async h => (await c(h).get()).data() || null,
    saveCache: (h, v) => c(h).set(v),
    log: x => db.collection('aiUsageLogs').add({ ...x, at: FieldValue.serverTimestamp() }),
    // 많이 묻는 질문: insights/faqAsk-YYYYMM 한 문서에 질문별 횟수만(관리자 읽기, 업무앱이 월 1~3문서만 읽음)
    noteAsk: ({ q, car }, at) => q ? db.doc(`insights/faqAsk-${month(at)}`).set({ qs: { [qid(q)]: { q, car, n: FieldValue.increment(1), at: new Date(at) } }, updatedAt: FieldValue.serverTimestamp() }, { merge: true }) : Promise.resolve(),
  };
}
const month = at => new Date(at + 9 * 3600e3).toISOString().slice(0, 7).replace('-', '');
const qid = q => createHash('sha256').update(q.replace(/[\s?？!.,~·]/g, '').toLowerCase()).digest('hex').slice(0, 16);
export function memoryAiStore(settings = {}, cars = {}) {
  const m = new Map(), logs = []; let chain = Promise.resolve(), s = settings;
  return {
    settings: async () => structuredClone(s), setSettings: x => { s = x; },
    quota: async b => structuredClone(m.get(b) || {}),
    // 트랜잭션처럼 한 번에 하나씩 처리한다(동시 요청 시험용)
    updateQuota: (b, fn) => chain = chain.catch(() => {}).then(async () => { const cur = structuredClone(m.get(b) || {}), next = await fn(cur); if (next) m.set(b, next); return next || cur; }),
    vehicles: async ids => ids.map(id => cars[id] ? { ...structuredClone(cars[id]), id } : null),
    cache: async h => structuredClone(m.get('c:' + h) || null), saveCache: async (h, v) => { m.set('c:' + h, structuredClone(v)); },
    log: async x => { logs.push({ ...x, at: Date.now() }); }, logs, raw: m,
    noteAsk: async ({ q, car }, at) => { const k = `a:${month(at)}:${qid(q)}`, o = m.get(k) || { q, car, n: 0 }; o.n++; m.set(k, o); },
  };
}
