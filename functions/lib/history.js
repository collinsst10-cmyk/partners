// 조회 결과 누적: 같은 매물(출처+고유번호)은 하나로 합치고 가격이 바뀔 때만 이력을 더한다
// 영구 저장이 확인되지 않은 업체는 마지막 확인 뒤 retainDays가 지나면 지운다. 날짜별 통계는 매물 번호 없는 집계만 남긴다
export const HIST_MAX = 30;
export const keyOf = x => `${x.provider}:${x.id}`;
export const kstDay = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10);

export function merge(old, fresh, { at, complete }) {
  const M = new Map((old || []).map(x => [keyOf(x), x])), seen = new Set(), n = { added: 0, cut: 0, raised: 0, back: 0, gone: 0 };
  for (const x of fresh) {
    const k = keyOf(x), o = M.get(k); seen.add(k);
    if (!o) { M.set(k, { ...x, first: at, firstPrice: x.price, last: at, active: true, goneAt: null, hist: [{ at, p: x.price }] }); n.added++; continue; }
    const moved = o.price !== x.price;
    if (moved && x.price != null && o.price != null) x.price < o.price ? n.cut++ : n.raised++;
    if (!o.active) n.back++;
    M.set(k, { ...x, first: o.first, firstPrice: o.firstPrice ?? null, last: at, active: true, goneAt: null, hist: moved ? [...(o.hist || []), { at, p: x.price }].slice(-HIST_MAX) : o.hist || [] });
  }
  // 일부만 받은 조회로는 판매 종료를 판단하지 않는다
  if (complete) for (const [k, o] of M) if (!seen.has(k) && o.active) { M.set(k, { ...o, active: false, goneAt: at }); n.gone++; }
  return { items: [...M.values()], ...n };
}
export const prune = (items, at, days) => items.filter(x => x.last >= at - days * 864e5);

const mid = s => { const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quant = (s, q) => { const i = (s.length - 1) * q, a = Math.floor(i); return s[a] + (s[Math.min(a + 1, s.length - 1)] - s[a]) * (i - a); };
// 화면(admin/js/mkcalc.js)과 같은 기준: 상담가 표시용 가격과 리스·렌트 표기 매물은 시세에서 뺀다
export const usable = x => x.price > 0 && !x.priceOdd && !x.deal;
const r1 = v => Math.round(v * 10) / 10;
export function stat(list) {
  const s = list.filter(usable).map(x => x.price).sort((a, b) => a - b);
  return s.length ? { n: s.length, med: r1(mid(s)), q1: r1(quant(s, .25)), q3: r1(quant(s, .75)), min: s[0], max: s.at(-1), avg: r1(s.reduce((a, b) => a + b, 0) / s.length) } : null;
}
// 하루 기록: 그날 마지막 조회의 시세와 그날 누적 변화 수
export function dayRecord(fresh, run, prev) {
  const by = key => { const g = new Map(); for (const x of fresh) { const k = key(x); if (k) (g.get(k) || g.set(k, []).get(k)).push(x); } return Object.fromEntries([...g].map(([k, v]) => [k, stat(v)]).filter(e => e[1])); };
  const add = k => (prev?.[k] || 0) + run[k];
  return { at: run.at, total: run.total, got: fresh.length, complete: run.complete, runs: (prev?.runs || 0) + 1, added: add('added'), cut: add('cut'), raised: add('raised'), gone: add('gone'),
    all: stat(fresh), models: by(x => x.model), trims: by(x => x.trim ? `${x.model}|${x.trim}` : null) };
}
