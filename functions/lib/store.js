// Firestore 저장. 이 문서들은 서버만 읽고 쓴다(firestore.rules에서 고객과 관리자 브라우저 모두 차단)
// marketApi/config: 연결 상태와 오류 기록, marketQuota/{업체}: 호출량
// marketData/{업체}: 누적 매물 요약, marketData/{업체}/parts/{n}: 매물 묶음, marketDaily/{업체}_{YYYY-MM}: 날짜별 시세 통계
export const PART = 400; // 문서 하나(1MB 제한)에 넣는 매물 수
export function createStore(db) {
  const cfg = db.doc('marketApi/config'), q = p => db.doc(`marketQuota/${p}`), meta = p => db.doc(`marketData/${p}`), part = (p, i) => db.doc(`marketData/${p}/parts/${i}`), mon = (p, m) => db.doc(`marketDaily/${p}_${m}`);
  const tx = (ref, fn) => db.runTransaction(async t => { const cur = (await t.get(ref)).data() || {}, next = await fn(structuredClone(cur)); if (next) t.set(ref, next); return next || cur; });
  return {
    config: async () => (await cfg.get()).data() || {},
    updateConfig: fn => tx(cfg, fn),
    quota: async p => (await q(p).get()).data() || {},
    updateQuota: (p, fn) => tx(q(p), fn),
    async data(p) {
      const m = (await meta(p).get()).data(); if (!m) return null;
      const ps = await Promise.all(Array.from({ length: m.parts || 0 }, (_, i) => part(p, i).get()));
      return { meta: m, items: ps.flatMap(d => d.data()?.items || []) };
    },
    // 요약과 매물 묶음을 한 번에 바꾼다(중간 상태가 보이지 않음)
    async saveData(p, m, items) {
      const old = (await meta(p).get()).data()?.parts || 0, n = Math.ceil(items.length / PART), b = db.batch();
      for (let i = 0; i < n; i++) b.set(part(p, i), { items: items.slice(i * PART, (i + 1) * PART) });
      for (let i = n; i < old; i++) b.delete(part(p, i));
      b.set(meta(p), { ...m, parts: n }); await b.commit();
    },
    async daily(p, months) { const ds = await Promise.all(months.map(m => mon(p, m).get())); return ds.flatMap(d => Object.entries(d.data()?.days || {}).map(([day, r]) => ({ day, ...r }))); },
    updateDay: (p, day, fn) => tx(mon(p, day.slice(0, 7)), async c => { c.days ??= {}; c.days[day] = await fn(c.days[day] || null); return c; }),
  };
}
export function memoryStore() {
  const m = new Map(); let chain = Promise.resolve();
  const upd = (k, fn) => chain = chain.catch(() => {}).then(async () => { const cur = structuredClone(m.get(k) || {}), n = await fn(cur); if (n) m.set(k, n); return n || cur; });
  return {
    config: async () => m.get('c') || {}, updateConfig: fn => upd('c', fn), quota: async p => m.get(p) || {}, updateQuota: (p, fn) => upd(p, fn),
    data: async p => structuredClone(m.get(`d:${p}`) || null),
    saveData: async (p, meta, items) => { m.set(`d:${p}`, structuredClone({ meta: { ...meta, parts: Math.ceil(items.length / PART) }, items })); },
    daily: async (p, months) => months.flatMap(x => Object.entries(m.get(`m:${p}_${x}`)?.days || {}).map(([day, r]) => ({ day, ...structuredClone(r) }))),
    updateDay: (p, day, fn) => upd(`m:${p}_${day.slice(0, 7)}`, async c => { c.days ??= {}; c.days[day] = await fn(c.days[day] || null); return c; }),
    raw: m,
  };
}
