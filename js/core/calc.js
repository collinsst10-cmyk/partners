// 계산 로직. 화면과 분리된 순수 함수이며 tests/calc.test.mjs 로 검증한다. 금액 단위는 만원(에너지 비용만 원).
const n0 = x => Number.isFinite(+x) ? +x : 0;

/* ---------- 할부: 원리금 균등 ---------- */
export function loan(principal, ratePct, months) {
  const p = Math.max(0, n0(principal)), m = Math.max(1, Math.round(n0(months))), r = Math.max(0, n0(ratePct)) / 1200;
  const pay = r === 0 ? p / m : p * r / (1 - Math.pow(1 + r, -m));
  return { principal: p, months: m, pay, total: pay * m, interest: pay * m - p };
}
// 선수금이 (차량가 + 포함 부대비용)을 넘으면 할부 원금은 0이고 초과분을 알린다
export function loanPlan({ price, down, rate, months, extra = 0, includeExtra = false }) {
  const base = n0(price) + (includeExtra ? n0(extra) : 0), d = Math.max(0, n0(down)), over = Math.max(0, d - base);
  const l = loan(base - Math.min(d, base), rate, months);
  return { ...l, over, initial: Math.min(d, base) + (includeExtra ? 0 : n0(extra)) };
}
// 목록·상세에 보이는 월 납입 예상액. 구매 비용 계산 화면의 처음 값과 같은 가정을 쓴다
export const LOAN_GUESS = { down: 30, months: 48, rate: 6.5 };
export const LOAN_MONTHS = [24, 36, 48, 60];
const okN = x => x !== '' && x != null && Number.isFinite(+x);
// 관리자 '할부 기준'(homepageSettings/cost): rate 기본 금리, rates 기간별 금리, down 기본 선수금 %, months 기본 기간
export const guessRate = D => okN(D?.rate) ? +D.rate : LOAN_GUESS.rate;
export function loanTerms(D) {
  const base = guessRate(D), rates = Object.fromEntries(LOAN_MONTHS.map(m => [m, okN(D?.rates?.[m]) ? +D.rates[m] : base]));
  const down = okN(D?.down) ? Math.min(100, Math.max(0, +D.down)) : LOAN_GUESS.down, months = LOAN_MONTHS.includes(+D?.months) ? +D?.months : LOAN_GUESS.months;
  return { down, months, rates, rate: rates[months] };
}
// 기본 금리를 바꾸면 기간별 금리도 같은 폭만큼 옮겨 기간 차이를 유지한다. rateAt = 마지막 확인일(YYYY-MM-DD)
export const RATE_STALE_DAYS = 30;
export function bumpRate(D, rate, day) {
  const d = +rate - guessRate(D), r2 = x => Math.round(x * 100) / 100;
  return { ...D, rate: r2(+rate), rates: Object.fromEntries(Object.entries(D?.rates || {}).map(([m, x]) => [m, r2(+x + d)])), rateAt: day };
}
export const rateAge = (D, now = Date.now()) => /^\d{4}-\d{2}-\d{2}$/.test(D?.rateAt || '') ? Math.max(0, Math.floor((now - Date.parse(D.rateAt + 'T00:00:00')) / 864e5)) : null;
// t: 금리 숫자(예전 방식) 또는 loanTerms() 결과. pick으로 선수금·기간을 바꿔 볼 수 있다
const terms = t => t && typeof t === 'object' ? t : loanTerms({ rate: t });
export function monthlyGuess(price, t, pick = {}) {
  const p = n0(price); if (!(p > 0)) return null; const T = terms(t), down = pick.down ?? T.down, months = pick.months ?? T.months;
  return Math.round(loanPlan({ price: p, down: p * down / 100, rate: T.rates[months] ?? T.rate, months }).pay);
}
export const guessNote = (t, pick = {}) => { const T = terms(t), m = pick.months ?? T.months; return `선수금 ${pick.down ?? T.down}%, ${m}개월, 연 ${T.rates[m] ?? T.rate}% 가정`; };
/* ---------- 총 구매 비용 ---------- */
export function totalCost({ price, items = [], tradeIn = 0 }) {
  const extra = items.reduce((s, i) => s + n0(i.amount), 0);
  return { price: n0(price), extra, tradeIn: n0(tradeIn), total: n0(price) + extra, need: Math.max(0, n0(price) + extra - n0(tradeIn)) };
}
/* ---------- 에너지 비용(원/년) ---------- */
export function energy({ kmYear, kmpl, fuelPrice, eff, homePrice, publicPrice, homeRatio, loss }) {
  const km = Math.max(0, n0(kmYear)); if (!(n0(kmpl) > 0) || !(n0(eff) > 0)) return null;
  const h = Math.min(100, Math.max(0, n0(homeRatio))) / 100, unit = n0(homePrice) * h + n0(publicPrice) * (1 - h);
  const fuel = km / kmpl * n0(fuelPrice), kwh = km / eff * (1 + Math.max(0, n0(loss)) / 100), ev = kwh * unit;
  return { fuel, ev, diff: fuel - ev, month: (fuel - ev) / 12, unit, kwh };
}
/* ---------- 소유 비용. 만원, 잔존 가치는 이용자가 입력한 가정 ---------- */
export function ownership({ years, buy, interest = 0, energyYear = 0, insuranceYear = 0, taxYear = 0, maintYear = 0, residual = 0 }) {
  const y = Math.max(0, n0(years)), run = (n0(energyYear) + n0(insuranceYear) + n0(taxYear) + n0(maintYear)) * y;
  const total = n0(buy) + n0(interest) + run - n0(residual);
  return { run, total, month: y ? total / (y * 12) : 0 };
}
/* ---------- 시세 ---------- */
export const MIN_COMPS = 3;
export function stats(list) {
  const a = list.filter(x => Number.isFinite(x) && x > 0).sort((x, y) => x - y), n = a.length; if (!n) return { n: 0 };
  const m = n >> 1;
  return { n, lo: a[0], hi: a[n - 1], med: n % 2 ? a[m] : (a[m - 1] + a[m]) / 2, avg: a.reduce((s, x) => s + x, 0) / n };
}
// 같은 모델이고 등급·연식·주행거리가 비슷한 자료만 비교한다
export function comparables(rows, c, opt = {}) {
  const dy = opt.year ?? 1, dk = opt.km ?? 20000;
  return rows.filter(x => x.kind === (opt.kind || 'ask') && x.model === c.model && (!c.trim || !x.trim || x.trim === c.trim)
    && (!c.year || Math.abs(x.year - c.year) <= dy) && (c.km == null || x.km == null || Math.abs(x.km - c.km) <= dk) && (!opt.since || (x.date || '') >= opt.since));
}

/* ---------- 매입 ---------- */
export const DEFAULT_STRATEGY = { maxBuy: null, fund: null, minProfit: null, minRoi: null, models: [], trims: '', minYear: null, maxKm: null, targetDays: 45, refurb: null, delivery: null, fee: null, reserve: null, excludeAccident: false, excludeFlood: true, excludeTotal: true, needSoh: false, minSoh: null, hw: [],
  weights: { profit: 35, turnover: 25, condition: 20, market: 10, refurb: 5, delivery: 5 } };
export const WEIGHT_LABEL = { profit: '예상 수익성', turnover: '판매 가능성 및 회전율', condition: '차량 상태 및 사고 이력', market: '시장 가격 경쟁력', refurb: '상품화 비용', delivery: '탁송 및 지역 조건' };
export const costOf = (x, s) => ({ fee: x.fee ?? s.fee ?? 0, delivery: x.delivery ?? s.delivery ?? 0, refurb: x.refurb ?? s.refurb ?? 0, maint: x.maint ?? 0, reg: x.reg ?? 0, hold: x.hold ?? 0, etc: x.etc ?? 0 });
export const sumCost = c => Object.values(c).reduce((a, b) => a + n0(b), 0);
// 추천 입찰 상한가 = 보수적 예상 판매가 - 예상 부대비용 - 목표 이익 - 위험 대비 여유금
export function bidCap({ sale, cost, target, reserve }) { if (sale == null || target == null) return null; return n0(sale) - n0(cost) - n0(target) - n0(reserve); }
// 예상 거래 이익 = 예상 판매가 - 매입가 - 차량별 전체 비용
export function dealProfit({ sale, buy, cost }) {
  if (sale == null || buy == null) return null;
  const profit = n0(sale) - n0(buy) - n0(cost), invest = n0(buy) + n0(cost);
  return { profit, invest, roi: invest > 0 ? profit / invest * 100 : null };
}
const clamp = x => Math.max(0, Math.min(1, x));
export const VERDICT = { strong: '적극 검토', buy: '매입 추천', cond: '조건부 추천', no: '추천 제외', lack: '자료 부족' };
/* x: 매입 후보, s: 전략, m: { comps(stats), ownDays, ownN, wants, stock } */
export function evaluate(x, s, m) {
  const S = { ...DEFAULT_STRATEGY, ...s, weights: { ...DEFAULT_STRATEGY.weights, ...s?.weights } };
  const costs = costOf(x, S), cost = sumCost(costs), reasons = [], risks = [], missing = [], excluded = [];
  const basis = x.saleLow != null ? { v: x.saleLow, from: '직접 입력한 보수적 예상 판매가' } : m.comps?.n >= MIN_COMPS ? { v: m.comps.lo, from: `비교 자료 ${m.comps.n}건의 최저값` } : null;
  const mid = x.saleMid ?? (m.comps?.n >= MIN_COMPS ? m.comps.med : null), high = x.saleHigh ?? (m.comps?.n >= MIN_COMPS ? m.comps.hi : null);
  if (!basis) missing.push('예상 판매가(비교 자료 3건 이상 또는 직접 입력)');
  const buy = x.buyPrice ?? null; if (buy == null) missing.push('예상 매입가(현재 입찰가)');
  if (S.minProfit == null) missing.push('매입 전략의 목표 이익');
  const cap = bidCap({ sale: basis?.v ?? null, cost, target: S.minProfit, reserve: S.reserve ?? 0 });
  const P = { low: dealProfit({ sale: basis?.v ?? null, buy, cost }), mid: dealProfit({ sale: mid, buy, cost }), high: dealProfit({ sale: high, buy, cost }) };
  // 필수 제외 조건은 점수와 관계없이 우선한다
  const ex = (c, t) => c && excluded.push(t);
  ex(S.excludeFlood && x.flood === 'yes', '침수 이력'); ex(S.excludeTotal && x.total === 'yes', '전손 이력'); ex(S.excludeAccident && x.accident === 'yes', '사고 이력');
  ex(S.maxBuy != null && buy != null && buy > S.maxBuy, '차량당 최대 매입 예산 초과'); ex(S.minYear != null && x.year && x.year < S.minYear, '희망 연식보다 오래됨'); ex(S.maxKm != null && x.km != null && x.km > S.maxKm, '최대 주행거리 초과');
  ex(S.models?.length && x.model && !S.models.includes(x.model), '선호 모델 아님'); ex(S.minSoh != null && x.soh != null && x.soh < S.minSoh, '배터리 건강도 기준 미달'); ex(S.hw?.length && x.hw && x.hw !== 'unknown' && !S.hw.includes(x.hw), '희망 하드웨어 아님');
  if (S.needSoh && x.soh == null) missing.push('배터리 진단 자료');
  if (!x.accident || x.accident === 'unknown') missing.push('사고 이력 확인');
  if (!x.flood || x.flood === 'unknown') risks.push('침수 이력 미확인'); if (!x.total || x.total === 'unknown') risks.push('전손 이력 미확인');
  if (x.soh == null) risks.push('배터리 건강도 미확인'); if (!x.hw || x.hw === 'unknown') risks.push('주행 보조 하드웨어 미확인');
  if (cap != null && buy != null && buy > cap) risks.push('현재가가 추천 입찰 상한가보다 높음');
  // 확인되지 않은 항목은 0점으로 둔다. 임의의 점수를 주지 않는다
  const f = {}, set = (k, v, why) => { f[k] = { v, why }; };
  const pr = P.low;
  set('profit', pr && S.minProfit > 0 ? clamp((clamp(pr.profit / S.minProfit) + (S.minRoi ? clamp((pr.roi ?? 0) / S.minRoi) : clamp(pr.profit / S.minProfit))) / 2) : null, pr ? `보수적 예상 이익 ${Math.round(pr.profit)}만원, 수익률 ${pr.roi == null ? '-' : pr.roi.toFixed(1)}%` : '예상 판매가 또는 매입가 없음');
  const dayF = m.ownN >= MIN_COMPS ? clamp(1.5 - m.ownDays / (2 * (S.targetDays || 45))) : null, want = m.wants > 0 ? clamp((m.wants - (m.stock || 0) + 1) / 3) : null;
  set('turnover', dayF != null ? clamp(dayF * .7 + (want ?? 0) * .3) : want != null ? want * .5 : null, [dayF != null ? `같은 모델 평균 판매 ${Math.round(m.ownDays)}일 (${m.ownN}대)` : `자체 판매 이력 ${m.ownN || 0}대로 부족`, `희망 매물 ${m.wants || 0}건, 보유 ${m.stock || 0}대`].join(', '));
  const acc = { none: 1, minor: .7, yes: .3 }[x.accident];
  set('condition', acc == null ? null : clamp(acc - (x.repair ? .15 : 0)), acc == null ? '사고 이력 미확인' : `사고 이력: ${{ none: '없음 확인', minor: '단순 교환', yes: '있음' }[x.accident]}`);
  set('market', m.comps?.n >= MIN_COMPS && buy != null ? clamp((m.comps.med - buy - cost) / m.comps.med / .15) : null, m.comps?.n >= MIN_COMPS ? `비교 자료 중앙값 ${Math.round(m.comps.med)}만원 (${m.comps.n}건)` : `비교 자료 ${m.comps?.n || 0}건으로 부족`);
  set('refurb', x.refurb != null && S.refurb > 0 ? clamp(1.5 - x.refurb / S.refurb) : null, x.refurb != null ? `상품화 비용 ${x.refurb}만원` : '상품화 비용 미입력');
  set('delivery', x.delivery != null && S.delivery > 0 ? clamp(1.5 - x.delivery / S.delivery) : null, x.delivery != null ? `탁송 비용 ${x.delivery}만원` : '탁송 비용 미입력');
  const W = S.weights, tw = Object.values(W).reduce((a, b) => a + n0(b), 0) || 100;
  const parts = Object.keys(WEIGHT_LABEL).map(k => ({ k, label: WEIGHT_LABEL[k], max: n0(W[k]), v: f[k].v, score: f[k].v == null ? 0 : f[k].v * n0(W[k]), why: f[k].why }));
  const score = Math.round(parts.reduce((a, p) => a + p.score, 0) / tw * 100), known = parts.filter(p => p.v != null).reduce((a, p) => a + p.max, 0) / tw;
  const conf = known >= .85 ? '높음' : known >= .6 ? '보통' : '낮음';
  let verdict = excluded.length ? 'no' : missing.length ? 'lack' : score >= 80 ? 'strong' : score >= 65 ? 'buy' : score >= 50 ? 'cond' : 'no';
  if (['strong', 'buy'].includes(verdict) && cap != null && buy > cap) verdict = 'cond';
  return { score, parts, verdict, excluded, missing, risks, conf, cap, profit: P, costs, cost, basis, mid, high, reasons };
}

/* ---------- 조건에 맞는 차량 ---------- */
export function matchWant(d, v) {
  // 희망 조건(d)과 차량(v)을 비교한다. 값이 없는 조건은 따지지 않는다
  if (d.model && d.model !== v.model) return null;
  const why = [], miss = [], num = s => { const x = String(s ?? '').replace(/[^\d]/g, ''); return x ? +x : null; };
  if (d.model) why.push(v.model);
  if (d.trim) (d.trim === v.trim ? why : miss).push(`등급 ${v.trim}`);
  const b = num(d.budget); if (b) (v.price <= b ? why : miss).push(v.price <= b ? '예산 이내' : `예산보다 ${v.price - b}만원 높음`);
  const y = num(d.year); if (y) (v.year >= y ? why : miss).push(`${v.year}년`);
  let k = num(d.km); if (k) { if (k < 1000) k *= 10000; (v.km <= k ? why : miss).push(`${v.km.toLocaleString()}km`); }
  if (d.color) (String(v.extColor).includes(d.color) ? why : miss).push(v.extColor || '색상 미입력');
  return { why, miss, fit: why.length - miss.length * 1.5 };
}
/* 나에게 맞는 테슬라 찾기: 규칙 기반. 실제 재고에서만 고른다 */
export function findFit(a, cars) {
  const R = [];
  for (const v of cars) {
    const why = [], note = []; let s = 0;
    if (a.budget) { if (v.price > a.budget * 1.05) continue; if (v.price > a.budget) { note.push(`예산보다 ${v.price - a.budget}만원 높음`); s -= 1; } else { why.push('예산 이내'); s += 2; } }
    const suv = ['Model Y', 'Model X'].includes(v.model), big = ['Model S', 'Model X'].includes(v.model), long = /long range|plaid|performance|100d|90d/i.test(v.trim), perf = /performance|plaid|p100d/i.test(v.trim);
    if (a.people === 'many') { if (suv) { why.push('SUV 차체로 가족 탑승에 알맞음'); s += 2; } else { note.push('세단 차체'); s -= 1; } }
    if (a.people === 'few' && v.model === 'Model 3') { why.push('혼자 또는 둘이 타기 알맞은 크기'); s += 1; }
    if (a.purpose === 'commute' && ['Model 3', 'Model Y'].includes(v.model)) { why.push('출퇴근용으로 많이 찾는 모델'); s += 1; }
    if (a.purpose === 'family' && suv) { why.push('적재 공간이 넓은 편'); s += 1; }
    if (a.distance === 'long') { if (long) { why.push('장거리 등급'); s += 2; } else { note.push('장거리 등급이 아님'); s -= 1; } }
    if (a.charge === 'none') note.push('집이나 직장 충전이 어려우면 가까운 급속 충전소를 먼저 확인해 주세요');
    if (a.taste === 'space' && (suv || big)) { why.push('공간을 우선한 선택'); s += 1; }
    if (a.taste === 'perf' && perf) { why.push('고성능 등급'); s += 2; }
    if (a.model && a.model !== 'any' && a.model !== v.model) continue;
    if (a.prio === 'km' && Number.isFinite(v.km) && v.km < 60000) { why.push('주행거리 6만km 미만'); s += 1; }
    if (a.prio === 'year' && v.year >= new Date().getFullYear() - 3) { why.push('최근 3년 이내 연식'); s += 1; }
    if (why.length) R.push({ v, s, why, note });
  }
  return R.sort((x, y) => y.s - x.s || x.v.price - y.v.price);
}
