// 시장분석 계산. 화면과 무관한 순수 함수. 판매 희망가만 다루며 실거래가와 섞지 않는다
const mid = s => { const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quant = (s, q) => { const i = (s.length - 1) * q, a = Math.floor(i); return s[a] + (s[Math.min(a + 1, s.length - 1)] - s[a]) * (i - a); };
// 시세에 쓸 수 있는 가격만: 상담가 표시용 값, 리스·렌트 표기 매물 제외
export const usable = x => x.price > 0 && !x.priceOdd && !x.deal;
export function stats(list) {
  const s = list.filter(usable).map(x => x.price).sort((a, b) => a - b);
  return s.length ? { n: s.length, min: s[0], max: s.at(-1), avg: s.reduce((a, b) => a + b, 0) / s.length, med: mid(s), q1: quant(s, .25), q3: quant(s, .75) } : { n: 0 };
}
export const NEAR = { year: 1, km: 20000 };
// 동급: 모델·등급·세대 표기가 같고 연식과 주행거리가 가까운 매물. 등급을 모르면 비교하지 않는다
export function peers(all, x, near = NEAR) {
  if (!x.model || !x.trim || x.year == null || x.km == null) return [];
  return all.filter(y => !(y.id === x.id && y.provider === x.provider) && usable(y) && y.model === x.model && y.trim === x.trim && (y.gen || null) === (x.gen || null)
    && y.year != null && Math.abs(y.year - x.year) <= near.year && y.km != null && Math.abs(y.km - x.km) <= near.km);
}
export const confidence = (n, min = 5) => n === 0 ? { k: 'none', t: '비교 매물 없음' } : n < min ? { k: 'low', t: '표본 부족, 신뢰도 낮음' } : n < min * 3 ? { k: 'mid', t: '신뢰도 보통' } : { k: 'high', t: '표본 충분' };
export function gapOf(all, x, min = 5) {
  if (!usable(x)) return null; const s = stats(peers(all, x)); if (s.n < min) return null;
  return { ...s, diff: x.price - s.med, rate: (x.price - s.med) / s.med };
}
// 권장 매입 상한가 = 예상 판매가 - 매입 외 총비용 - 목표 수익 / 예상 이익 = 예상 판매가 - 매입가 - 매입 외 총비용
export const COSTS = ['repair', 'prep', 'ship', 'tax'];
export function buyCalc(c) {
  const cost = COSTS.reduce((s, k) => s + (c[k] || 0), c.cost || 0), has = c.sale != null;
  const cap = has && c.target != null ? c.sale - cost - c.target : null, profit = has && c.buy != null ? c.sale - c.buy - cost : null;
  return { cost, cap, profit, rate: profit != null && c.buy + cost > 0 ? profit / (c.buy + cost) : null };
}
export const GRADE = { good: '가격 경쟁력 우수', even: '시장 가격 수준', high: '시장 가격보다 높음', none: '비교 데이터 부족' };
export function compete(price, s, c) {
  if (!(price > 0) || s.n < c.min) return { k: 'none' };
  const rate = (price - s.med) / s.med * 100;
  return { k: rate <= c.low ? 'good' : rate > c.high ? 'high' : 'even', rate, diff: price - s.med };
}
// 직전 조회와 비교. 사라진 매물은 판매 완료가 아니라 '조회되지 않음'이다
export function diff(prev, cur) {
  const k = x => `${x.provider}:${x.id}`, P = new Map(prev.map(x => [k(x), x])), C = new Set(cur.map(k));
  return { added: new Set(cur.filter(x => !P.has(k(x))).map(k)), gone: prev.filter(x => !C.has(k(x))), cut: new Map(cur.flatMap(x => { const p = P.get(k(x)); return p && x.price < p.price ? [[k(x), p.price]] : []; })) };
}
export const keyOf = x => `${x.provider}:${x.id}`;

// 고객 차량 상세 '가격 경쟁력' 자동 비교(admin/js/mkvalue.js). 같은 모델·트림·연식 ±1년·주행 ±2만 km, 3대 미만이면 같은 모델·연식 ±1년
const MIN_VALUE = 3;
const kmText = n => n >= 10000 ? `${Math.round(n / 1000) / 10}만km` : `${n.toLocaleString()}km`;
export function valueCompare(items, v) {
  if (!v.model || v.year == null) return null;
  const near = y => usable(y) && y.model === v.model && y.year != null && Math.abs(y.year - v.year) <= NEAR.year;
  const byTrim = v.trim ? items.filter(y => near(y) && y.trim === v.trim && (v.km == null || (y.km != null && Math.abs(y.km - v.km) <= NEAR.km))) : [];
  let list = byTrim, scope = 'trim';
  if (stats(list).n < MIN_VALUE) { list = items.filter(near); scope = 'model'; }
  const s = stats(list); if (s.n < MIN_VALUE) return null;
  const yr = `${v.year - NEAR.year}~${v.year + NEAR.year}년`;
  const kmOn = scope === 'trim' && v.km != null, cond = scope === 'trim' ? `${v.model} ${v.trim}, ${yr}${kmOn ? `, ${kmText(Math.max(0, v.km - NEAR.km))}~${kmText(v.km + NEAR.km)}` : ''}` : `${v.model} 전체 트림, ${yr}`;
  const use = list.filter(usable), kms = use.map(y => y.km).filter(x => x != null).sort((a, b) => a - b), yrs = use.map(y => y.year).sort((a, b) => a - b);
  // 비교표용 매물 3대: 가격이 아니라 조건(연식·주행거리·트림)이 가장 가까운 순. 식별 정보(번호·주소·링크)는 넣지 않는다
  const gap = y => Math.abs(y.year - v.year) + (v.km != null && y.km != null ? Math.abs(y.km - v.km) / NEAR.km : 1) + (v.trim && y.trim !== v.trim ? 1 : 0);
  const comps = [...use].sort((a, b) => gap(a) - gap(b) || a.price - b.price).slice(0, 3).map(y => ({ price: y.price, year: y.year, month: y.month || null, km: y.km ?? null, trim: y.trim || y.rawTrim || null }));
  return { n: s.n, lo: s.min, hi: s.max, med: s.med, avg: Math.round(s.avg), cond, scope, model: v.model, trim: scope === 'trim' ? v.trim : null, years: [v.year - NEAR.year, v.year + NEAR.year], kms: kmOn ? [Math.max(0, v.km - NEAR.km), v.km + NEAR.km] : null,
    kmMed: kms.length >= MIN_VALUE ? mid(kms) : null, yearMed: yrs.length >= MIN_VALUE ? mid(yrs) : null, comps };
}
