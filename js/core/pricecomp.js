// 가격 경쟁력(시세 비교)과 가격 변동 이력. 관리자가 공개한 시세 비교(report/value)와 실제 가격 변경 기록(priceHistory)만 쓴다
import { html, raw, num, toMs } from './util.js';
import { MIN_COMPS } from './calc.js';

// 평가 기준(중앙값 대비 %). 근거가 부족하면 평가하지 않는다
export const PRICE_EVAL = { great: -5, good: -2, high: 3, maxAgeDays: 60, minComps: Math.max(3, MIN_COMPS) };
export const EVAL_LABEL = { great: '매우 매력적인 가격', good: '매력적인 가격', fair: '합리적인 가격대', high: '평균 시세보다 높은 가격', none: '시세 비교 데이터 부족' };

export function evaluate(price, val, now = Date.now()) {
  const E = PRICE_EVAL, age = val?.asOf ? (now - Date.parse(val.asOf + 'T00:00:00+09:00')) / 864e5 : Infinity;
  const selling = Number(price), ref = Number(val?.med);
  if (!Number.isFinite(selling) || !(selling > 0) || !Number.isFinite(ref) || !(ref > 0) || !(val?.n >= E.minComps) || !(age <= E.maxAgeDays)) return { level: 'none', label: EVAL_LABEL.none };
  const delta = selling - ref, diff = Math.round(delta), pct = Math.round(delta / ref * 1000) / 10;
  const level = pct <= E.great ? 'great' : pct <= E.good ? 'good' : pct < E.high ? 'fair' : 'high';
  return { level, label: EVAL_LABEL[level], delta, diff, pct, ref, lo: val.lo, hi: val.hi, n: val.n, asOf: val.asOf, kind: val.kind, sources: val.sources, cond: val.cond, scope: val.scope, val };
}

/* 경계 판정에는 표시용으로 반올림한 비율을 쓰지 않는다. */
export function diffText(e) {
  const { delta, ref } = e;
  const same = Math.abs(delta) * 100 <= ref;
  const sign = delta < 0 ? '−' : delta > 0 ? '+' : '';
  const pct = Math.round(Math.abs(delta) / ref * 10000) / 100;
  return {
    k: same ? 'mid' : delta < 0 ? 'lo' : 'hi',
    text: same ? '유사 매물 중앙값과 비슷한 가격이에요.' : `유사 매물 중앙값보다 ${num(Math.abs(delta))}만원 ${delta < 0 ? '낮아요' : '높아요'}.`,
    detail: `중앙값 대비 ${sign}${num(Math.abs(delta))}만원 (${sign}${num(pct)}%)`,
  };
}
/* 가격대 구분(사용자 결정 2026-12-15): 중앙값 대비 +3% 초과 PREMIUM, −3% 미만 SMART, 그 사이 BALANCED. 기준은 이 상수만 바꾼다 */
export const PRICE_TIER_PCT = 3;
export const TIERS = {
  premium: { en: 'PREMIUM', why: 'WHY PREMIUM', title: '이 차량이 가진 특별한 가치' },
  balanced: { en: 'BALANCED', why: 'WHY BALANCED', title: '가격과 가치의 균형' },
  smart: { en: 'SMART', why: 'WHY SMART', title: '더 합리적으로 만나는 테슬라' },
};
export function tierOf(e) {
  if (!e || e.level === 'none' || !(e.ref > 0)) return '';
  const p = e.delta / e.ref * 100;
  return p > PRICE_TIER_PCT ? 'premium' : p < -PRICE_TIER_PCT ? 'smart' : 'balanced';
}
/* 시세 그래프: 중앙값을 언제나 가운데(50%)에 둔다. 왼쪽 절반 = 최저~중앙값, 오른쪽 절반 = 중앙값~최고(각 절반 안에서는 가격에 비례).
   판매가격 = 빛나는 원형 마커 + '이 차량' 태그. 화면에 들어오면 마커가 중앙값에서 출발해 판매가격까지 차오른다(v3.78).
   판매가격이 범위 밖이면 끝 12%를 비워 그 자리에 둔다. 라벨은 눈금 바로 아래 3칸(왼쪽·가운데·오른쪽) */
export function gauge(price, e) {
  const low = Number(e.lo), high = Number(e.hi), mid = e.ref;
  if (!Number.isFinite(low) || !Number.isFinite(high) || !(low > 0 && low <= mid && mid <= high)) return '';
  const a = [[low, 0], [mid, 50], [high, 100]];
  if (price < low) a.splice(0, 1, [price, 0], [low, 12]); else if (price > high) a.splice(2, 1, [high, 88], [price, 100]);
  const x = p => { if (p === mid) return 50; for (let i = 1; i < a.length; i++) { const [p0, x0] = a[i - 1], [p1, x1] = a[i];
    if (p <= p1 || i === a.length - 1) return Math.round((p1 > p0 ? x0 + (p - p0) / (p1 - p0) * (x1 - x0) : (x0 + x1) / 2) * 10) / 10; } return 50; };
  const unit = e.kind === 'deal' ? '거래가' : '호가';
  const refs = [[`최저 ${unit}`, low], ['중앙값', mid], [`최고 ${unit}`, high]];
  const out = price < low ? '최저가보다 낮음' : price > high ? '최고가보다 높음' : '';
  return html`<div class="pc-gauge">
    <div class="pc-gauge__track" role="img" aria-label="최저 ${num(low)}만원, 중앙값 ${num(mid)}만원, 최고 ${num(high)}만원, 이 차량 ${num(price)}만원${out ? `(${out})` : ''}">
      <span class="pc-gauge__tag" style="left:${x(price)}%;transform:translateX(-${x(price)}%);--x:${x(price)}%" aria-hidden="true"><small>이 차량</small>${num(price)}만원</span>
      <i class="pc-gauge__range" style="left:${x(low)}%;width:${Math.round((x(high) - x(low)) * 10) / 10}%" aria-hidden="true"></i>
      <i class="pc-gauge__gap${price < mid ? ' is-down' : ''}" style="left:${Math.min(50, x(price))}%;width:${Math.round(Math.abs(x(price) - 50) * 10) / 10}%" aria-hidden="true"></i>
      ${refs.map(([, value], i) => html`<i class="pc-gauge__tick pc-gauge__tick--${i}" style="left:${x(value)}%" aria-hidden="true"></i>`)}
      <i class="pc-gauge__car" style="left:${x(price)}%;--x:${x(price)}%" aria-hidden="true"></i>
    </div>
    <dl class="pc-gauge__labels">${refs.map(([label, value]) => html`<div><dt>${label}</dt><dd>${num(value)}<small>만원</small></dd></div>`)}</dl>
  </div>`;
}
/* 가격 변동: 실제 기록만. 첫 가격 = 가장 오래된 기록의 이전 가격(없으면 등록 시 저장한 값) */
export function priceSteps(v, hist) {
  const h = [...(hist || [])].filter(x => x.from > 0 && x.to > 0).sort((a, b) => toMs(a.at) - toMs(b.at));
  const first = h.length ? h[0].from : v.priceFirst > 0 ? v.priceFirst : v.price, start = toMs(v.createdAt) || (h[0] ? toMs(h[0].at) - 864e5 : Date.now());
  const pts = [{ t: start, p: first }, ...h.map(x => ({ t: toMs(x.at), p: x.to }))];
  return { pts, first, now: v.price, diff: v.price - first, pct: first ? Math.round((v.price - first) / first * 1000) / 10 : 0, changes: h };
}
// 계단 그래프(관심차량): 가로축 = 실제 변경 날짜, 세로 = 실제 가격. 내림 민트·올림 골드·변동 없음 실버. 시작(관심 등록)·현재 강조. 기록이 없으면 보간하지 않는다
const md = t => { const d = new Date(t + 9 * 36e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
export function stepChart(s, w = 320, h = 112) {
  const ps = [...s.pts, { t: Math.max(Date.now(), s.pts.at(-1).t + 1), p: s.now }], t0 = ps[0].t, t1 = ps.at(-1).t, lo = Math.min(...ps.map(x => x.p)), hi = Math.max(...ps.map(x => x.p)), pad = (hi - lo) * .3 || 50;
  const X = t => 8 + (t - t0) / (t1 - t0 || 1) * (w - 16), Y = p => 18 + (hi + pad - p) / (hi - lo + pad * 2) * (h - 48);
  const dir = (a, b) => b.p < a.p ? 'down' : b.p > a.p ? 'up' : 'flat';
  let seg = '';
  for (let i = 1; i < ps.length; i++) { const a = ps[i - 1], b = ps[i], k = i > 1 ? dir(ps[i - 2], a) : 'flat';
    seg += `<path class="ph__${k}" d="M${X(a.t)},${Y(a.p)}H${X(b.t)}"/>`;
    if (b.p !== a.p) seg += `<path class="ph__${dir(a, b)}" d="M${X(b.t)},${Y(a.p)}V${Y(b.p)}"/>`; }
  let lastX = -99; const dates = s.pts.map(x => x.t).concat(Date.now()).flatMap((t, i, all) => { const xx = X(t), end = i === all.length - 1; if (!end && xx - lastX < 40) return []; if (end && xx - lastX < 40) return []; lastX = xx; return [`<text class="ph__d" x="${xx}" y="${h - 6}" text-anchor="${i === 0 ? 'start' : end ? 'end' : 'middle'}">${end ? '현재' : md(t)}</text>`]; });
  const f = ps[0], e = ps.at(-1), dn = s.now < s.first ? 'down' : s.now > s.first ? 'up' : 'flat';
  return html`<svg class="ph" viewBox="0 0 ${w} ${h}" role="img" aria-label="가격 변동 ${s.pts.map(x => `${md(x.t)} ${num(x.p)}만원`).join(', ')}, 현재 ${num(s.now)}만원">${raw(seg)}<line class="ph__ax" x1="8" y1="${h - 22}" x2="${w - 8}" y2="${h - 22}"/>${raw(dates.join(''))}
    <circle class="ph__s" cx="${X(f.t)}" cy="${Y(f.p)}" r="3.5"/><text class="ph__v" x="${X(f.t)}" y="${Y(f.p) - 8}">${num(f.p)}</text>
    <circle class="ph__e ph__${dn}" cx="${X(e.t)}" cy="${Y(e.p)}" r="4"/><text class="ph__v ph__${dn}" x="${X(e.t)}" y="${Y(e.p) - 8}" text-anchor="end">${num(e.p)}</text></svg>`;
}
export const mdText = md;
/* 관심 등록 이후만: 시작 = 담을 때 저장한 가격·시각(없으면 그래프 없음, 복원하지 않는다), 이후 실제 변경 기록 */
export function sinceSteps(m, v, hist) {
  if (!(m?.p > 0) || !m.t || !(v?.price > 0)) return null;
  const h = (hist || []).filter(x => x.from > 0 && x.to > 0 && toMs(x.at) > m.t).sort((a, b) => toMs(a.at) - toMs(b.at));
  return { pts: [{ t: m.t, p: m.p }, ...h.map(x => ({ t: toMs(x.at), p: x.to }))], first: m.p, now: v.price, diff: v.price - m.p, changes: h };
}
