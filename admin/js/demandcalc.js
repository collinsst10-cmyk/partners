// 찾기(추천) 기록 집계. 화면(demand.js)과 테스트가 함께 쓴다(의존성 없음, AI 미사용)
// 요청 건수(find 기록 수)와 실제 고객 수(방문자 vid 기준, 없으면 세션 sid)를 나눠 센다
export const LABELS = {
  model: { 'Model 3': 'Model 3', 'Model Y': 'Model Y', 'Model S': 'Model S', 'Model X': 'Model X', any: '모델 미정' },
  budget: { 3500: '3,500만원 이하', 4500: '4,500만원 이하', 6000: '6,000만원 이하', 9000: '9,000만원 이하' },
  purpose: { commute: '출퇴근', family: '가족용', trip: '여행·주말' },
  timing: { now: '한 달 안에', soon: '3개월 안에', later: '천천히' },
  prio: { price: '가격', km: '짧은 주행거리', year: '최근 연식' },
};
const who = e => e.vid || e.sid || '';
const sell = v => v.published === true && v.status === 'available' && !v.isTest && !v.deletedAt;
// 같은 사람이 같은 조건으로 여러 번 남긴 기록은 고객 수에서 한 번만 센다
function tally(F, key) {
  const m = new Map();
  for (const e of F) { const v = e.c?.[key]; if (!v || !Object.hasOwn(LABELS[key], v)) continue; const o = m.get(v) || { req: 0, ppl: new Set() }; o.req++; o.ppl.add(who(e)); m.set(v, o); }
  return [...m].map(([v, o]) => ({ v, label: LABELS[key][v], req: o.req, ppl: o.ppl.size })).sort((a, b) => b.ppl - a.ppl || b.req - a.req);
}
// 희망 조건(모델×예산)과 지금 판매 중인 재고 비교. 재고보다 희망 고객이 많거나 재고가 없으면 매입 검토
export function gaps(F, cars) {
  const m = new Map();
  for (const e of F) {
    const model = e.c?.model && e.c.model !== 'any' && Object.hasOwn(LABELS.model, e.c.model) ? e.c.model : '', budget = Object.hasOwn(LABELS.budget, e.c?.budget || '') ? +e.c.budget : 0;
    if (!model && !budget) continue;
    const k = `${model}|${budget}`, o = m.get(k) || { model, budget, req: 0, ppl: new Set(), none: new Set(), hot: new Set() };
    o.req++; o.ppl.add(who(e)); if (e.n === 0) o.none.add(who(e)); if (['now', 'soon'].includes(e.c?.timing)) o.hot.add(who(e)); m.set(k, o);
  }
  const S = cars.filter(sell);
  return [...m.values()].map(o => {
    const stock = S.filter(v => (!o.model || v.model === o.model) && (!o.budget || v.price <= o.budget)).length, ppl = o.ppl.size;
    return { label: [o.model || '모델 미정', o.budget ? LABELS.budget[o.budget] : '예산 미정'].join(' · '), req: o.req, ppl, none: o.none.size, hot: o.hot.size, stock, buy: stock === 0 || ppl > stock };
  }).sort((a, b) => b.buy - a.buy || b.none - a.none || b.ppl - a.ppl);
}
// 방문 → 추천 시작 → 추천 완료 → 상담(버튼·접수) → 계약. 세션(sid) 기준
export function recFunnel(ev, leads) {
  const S = t => new Set(ev.filter(e => (Array.isArray(t) ? t.includes(e.t) : e.t === t) && e.sid).map(e => e.sid));
  const visit = S('visit'), rs = S('rs'), done = S('find'), talk = new Set([...S(['tel', 'kakao', 'consult', 'lead', 'chat'])].filter(s => done.has(s)));
  for (const l of leads) if (l.sid && done.has(l.sid)) talk.add(l.sid);
  const deal = new Set(leads.filter(l => l.sid && done.has(l.sid) && ['contract', 'done'].includes(l.status)).map(l => l.sid));
  return { visit: visit.size, start: rs.size, done: done.size, talk: talk.size, deal: deal.size };
}
export function findStats(ev, leads, cars) {
  const F = ev.filter(e => e.t === 'find' && e.c && typeof e.c === 'object');
  return {
    req: F.length, ppl: new Set(F.map(who)).size, none: F.filter(e => e.n === 0).length,
    by: Object.fromEntries(Object.keys(LABELS).map(k => [k, tally(F, k)])),
    gaps: gaps(F, cars), funnel: recFunnel(ev, leads),
    // 명시적 구매 희망: 찾기에서 한 달·3개월 안 구매라고 답한 고객 + 희망 매물 접수
    intent: new Set(F.filter(e => ['now', 'soon'].includes(e.c.timing)).map(who)).size + leads.filter(l => l.type === 'want').length,
  };
}
