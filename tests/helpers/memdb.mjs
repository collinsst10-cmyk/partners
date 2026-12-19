// 테스트용 작은 Firestore 흉내(CONTENT STUDIO 서버 모듈 공용)
// 작은 Firestore 흉내(깊은 merge·increment·트랜잭션·where==·하위 컬렉션 문서 쓰기를 작업 대기열로)
export function memDb() {
  const m = new Map(), inc = Symbol('inc'), queue = [];
  const plain = v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && v[inc] == null;
  const merge = (a, b) => { const o = { ...(a || {}) }; for (const [k, v] of Object.entries(b)) o[k] = v && v[inc] != null ? (+o[k] || 0) + v[inc] : plain(v) && plain(o[k]) ? merge(o[k], v) : plain(v) ? merge({}, v) : v; return o; };
  const ref = p => ({ p, get: async () => ({ exists: m.has(p), data: () => m.has(p) ? structuredClone(m.get(p)) : undefined }), set: async (v, o) => { m.set(p, o?.merge ? merge(m.get(p), v) : merge({}, v)); if (/\/(scenes|cuts)\//.test(p)) queue.push([p.split('/')[1].slice(2), v]); }, delete: async () => { m.delete(p); } });
  return { m, queue, FieldValue: { increment: n => ({ [inc]: n }), serverTimestamp: () => new Date() }, doc: ref,
    collection: c => ({ doc: id => ref(`${c}/${id}`), limit: n => ({ get: async () => { const docs = [...m].filter(([k]) => k.startsWith(c + '/') && k.split('/').length === 2).slice(0, n).map(([k, d]) => ({ id: k.split('/')[1], data: () => structuredClone(d) })); return { empty: !docs.length, docs }; } }), where: (f, _, v) => ({ limit: () => ({ get: async () => { const docs = [...m].filter(([k, d]) => k.startsWith(c + '/') && k.split('/').length === 2 && d[f] === v).map(([k, d]) => ({ id: k.split('/')[1], data: () => d })); return { empty: !docs.length, docs }; } }) }) }),
    runTransaction: async fn => fn({ get: r => r.get(), set: (r, v, o) => { m.set(r.p, o?.merge ? merge(m.get(r.p), v) : merge({}, v)); } }) };
}

