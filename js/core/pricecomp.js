// 가격 경쟁력(시세 비교)과 가격 변동 이력. 관리자가 공개한 시세 비교(report/value)와 실제 가격 변경 기록(priceHistory)만 쓴다
import { html, raw, num, toMs } from './util.js';
import { MIN_COMPS } from './calc.js';

// 평가 기준(중앙값 대비 %). 근거가 부족하면 평가하지 않는다
export const PRICE_EVAL = { great: -5, good: -2, high: 3, maxAgeDays: 60, minComps: Math.max(3, MIN_COMPS) };
export const EVAL_LABEL = { great: '매우 매력적인 가격', good: '매력적인 가격', fair: '합리적인 가격대', high: '평균 시세보다 높은 가격', none: '시세 비교 데이터 부족' };

export function evaluate(price, val, now = Date.now()) {
  const E = PRICE_EVAL, age = val?.asOf ? (now - Date.parse(val.asOf + 'T00:00:00+09:00')) / 864e5 : Infinity;
  if (!(price > 0) || !val || !(val.n >= E.minComps) || !(val.med > 0) || !(age <= E.maxAgeDays)) return { level: 'none', label: EVAL_LABEL.none };
  const ref = val.med, diff = Math.round(price - ref), pct = Math.round((price - ref) / ref * 1000) / 10;
  const level = pct <= E.great ? 'great' : pct <= E.good ? 'good' : pct < E.high ? 'fair' : 'high';
  return { level, label: EVAL_LABEL[level], diff, pct, ref, lo: val.lo, hi: val.hi, n: val.n, asOf: val.asOf, kind: val.kind, sources: val.sources, cond: val.cond, scope: val.scope };
}

/* 가로 게이지: 낮음(민트)·평균(그레이)·높음(앰버) 구간과 이 차 가격 표시 */
export function gauge(price, e) {
  const lo = Math.min(e.lo, price), hi = Math.max(e.hi, price), span = hi - lo || 1, x = p => Math.max(2, Math.min(98, (p - lo) / span * 100));
  const a = x(e.ref * (1 + PRICE_EVAL.good / 100)), b = x(e.ref * (1 + PRICE_EVAL.high / 100)), m = x(price);
  return html`<div class="pg" role="img" aria-label="비교 매물 ${num(e.lo)}만원부터 ${num(e.hi)}만원, 중앙값 ${num(Math.round(e.ref))}만원, 이 차량 ${num(price)}만원">
    <p class="pg__tip" style="left:${m}%"><b>${num(price)}</b>만원</p><i class="pg__mk" style="left:${m}%"></i>
    <div class="pg__bar"><span class="is-lo" style="width:${a}%"></span><span class="is-mid" style="width:${b - a}%"></span><span class="is-hi" style="width:${100 - b}%"></span></div>
    <p class="pg__lb"><span>시세보다 낮음</span><span>평균 ${num(Math.round(e.ref))}만</span><span>시세보다 높음</span></p></div>`;
}

/* 가격 변동: 실제 기록만. 첫 가격 = 가장 오래된 기록의 이전 가격(없으면 등록 시 저장한 값) */
export function priceSteps(v, hist) {
  const h = [...(hist || [])].filter(x => x.from > 0 && x.to > 0).sort((a, b) => toMs(a.at) - toMs(b.at));
  const first = h.length ? h[0].from : v.priceFirst > 0 ? v.priceFirst : v.price, start = toMs(v.createdAt) || (h[0] ? toMs(h[0].at) - 864e5 : Date.now());
  const pts = [{ t: start, p: first }, ...h.map(x => ({ t: toMs(x.at), p: x.to }))];
  return { pts, first, now: v.price, diff: v.price - first, pct: first ? Math.round((v.price - first) / first * 1000) / 10 : 0, changes: h };
}
// 계단 그래프: 가로축에 등록일·변동일(월/일), 오른쪽에 가격
const md = t => { const d = new Date(t + 9 * 36e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
export function stepChart(s, w = 320, h = 118) {
  const ps = [...s.pts, { t: Date.now(), p: s.now }], t0 = ps[0].t, t1 = Math.max(ps.at(-1).t, t0 + 1), lo = Math.min(...ps.map(x => x.p)), hi = Math.max(...ps.map(x => x.p)), pad = (hi - lo) * .25 || 50;
  const X = t => 6 + (t - t0) / (t1 - t0) * (w - 60), Y = p => 10 + (hi + pad - p) / (hi - lo + pad * 2) * (h - 40);
  let d = `M${X(ps[0].t)},${Y(ps[0].p)}`; for (let i = 1; i < ps.length; i++) d += `H${X(ps[i].t)}V${Y(ps[i].p)}`;
  const labels = [...new Map(ps.map(x => [x.p, x])).values()];
  // 날짜: 등록일과 변동일(겹치면 앞의 것만)
  let lastX = -99; const dates = s.pts.flatMap(x => { const xx = X(x.t); if (xx - lastX < 34) return []; lastX = xx; return [`<line x1="${xx}" y1="${h - 26}" x2="${xx}" y2="${h - 21}"/><text class="ph__d" x="${xx}" y="${h - 8}" text-anchor="${xx < 20 ? 'start' : 'middle'}">${md(x.t)}</text>`]; });
  return html`<svg class="ph" viewBox="0 0 ${w} ${h}" role="img" aria-label="가격 변동 ${s.pts.map(x => `${md(x.t)} ${num(x.p)}만원`).join(', ')}"><path d="${d}"/><line class="ph__ax" x1="6" y1="${h - 26}" x2="${w - 54}" y2="${h - 26}"/>${raw(dates.join(''))}${raw(labels.map(x => `<text x="${w - 50}" y="${Y(x.p) + 4}">${num(x.p)}</text>`).join(''))}<circle cx="${X(ps.at(-1).t)}" cy="${Y(s.now)}" r="3.5"/></svg>`;
}
export const mdText = md;
