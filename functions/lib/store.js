// Firestore 저장. 이 문서들은 서버만 읽고 쓴다(firestore.rules에서 고객과 관리자 브라우저 모두 차단)
// marketApi/config: 연결 상태와 오류 기록, marketQuota/{업체}: 호출량
export function createStore(db) {
  const cfg = db.doc('marketApi/config'), q = p => db.doc(`marketQuota/${p}`);
  const tx = (ref, fn) => db.runTransaction(async t => { const cur = (await t.get(ref)).data() || {}, next = await fn(structuredClone(cur)); if (next) t.set(ref, next); return next || cur; });
  return {
    config: async () => (await cfg.get()).data() || {},
    updateConfig: fn => tx(cfg, fn),
    quota: async p => (await q(p).get()).data() || {},
    updateQuota: (p, fn) => tx(q(p), fn),
  };
}
export function memoryStore() {
  const m = new Map(); let chain = Promise.resolve();
  const upd = (k, fn) => chain = chain.catch(() => {}).then(async () => { const cur = structuredClone(m.get(k) || {}), n = await fn(cur); if (n) m.set(k, n); return n || cur; });
  return { config: async () => m.get('c') || {}, updateConfig: fn => upd('c', fn), quota: async p => m.get(p) || {}, updateQuota: (p, fn) => upd(p, fn) };
}
