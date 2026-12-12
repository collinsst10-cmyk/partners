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
  return { level, label: EVAL_LABEL[level], diff, pct, ref, lo: val.lo, hi: val.hi, n: val.n, asOf: val.asOf, kind: val.kind, sources: val.sources, cond: val.cond, scope: val.scope, val };
}

/* 시세 차이 한 줄: 1% 미만이면 '비슷한 가격'. 색은 저렴(민트)·비슷(화이트)·높음(골드) */
export function diffText(e) {
  if (e.pct <= -1) return { k: 'lo', big: `${num(Math.abs(e.diff))}`, unit: '만원 저렴', title: '시세보다 낮은 가격' };
  // 비쌀 때(사용자 결정 2026-12-12): 숨기지 않고 보통 크기 문장으로, 제목은 '이 가격인 이유'. 아래 카드는 확인된 장점(이유)을 먼저
  if (e.pct >= 1) return { k: 'hi', big: '', unit: '', small: `유사 매물 중앙값보다 ${num(e.diff)}만원 높아요`, why: true, title: '이 가격인 이유' };
  return { k: 'mid', big: '', unit: '시세와 비슷한 가격', title: '시세와 비슷한 가격대' };
}
/* 가로 게이지: 모든 위치는 실제 가격에 비례. 구간 = 중앙값 −2% 아래 민트, ±까지 실버, +3% 위 골드. 최저·중앙값·최고 라벨, 이 차는 흰 라벨+선 */
export function gauge(price, e) {
  const lo = Math.min(e.lo, price), hi = Math.max(e.hi, price), span = hi - lo || 1, x = p => (p - lo) / span * 100, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const a = cl(x(e.ref * (1 + PRICE_EVAL.good / 100)), 0, 100), b = cl(x(e.ref * (1 + PRICE_EVAL.high / 100)), a, 100), m = x(price), md = x(e.ref);
  const out = price < e.lo ? '비교 매물 최저가보다 낮아요' : price > e.hi ? '비교 매물 최고가보다 높아요' : '';
  return html`<div class="pg" role="img" aria-label="비교 매물 최저 ${num(e.lo)}만원, 중앙값 ${num(Math.round(e.ref))}만원, 최고 ${num(e.hi)}만원, 이 차량 ${num(price)}만원">
    <p class="pg__tip" style="left:${cl(m, 9, 91)}%"><b>${num(price)}</b>만원</p><i class="pg__mk" style="left:${cl(m, .5, 99.5)}%"></i>
    <div class="pg__bar"><span class="is-lo" style="width:${a}%"></span><span class="is-mid" style="width:${b - a}%"></span><span class="is-hi" style="width:${100 - b}%"></span></div>
    <p class="pg__lb"><span style="left:${x(e.lo)}%">${num(e.lo)}만원<small>최저</small></span><span class="is-md" style="left:${cl(md, 30, 70)}%">${num(Math.round(e.ref))}만원<small>중앙값</small></span><span style="left:${x(e.hi)}%">${num(e.hi)}만원<small>최고</small></span></p>
    ${out ? html`<p class="pg__out">${out}</p>` : ''}</div>`;
}
/* 가격 이상의 구매 가치: 확인된 값만. 강조 문구는 비교 매물 중앙값이 있을 때만(짧은 주행·최근 연식), 유료 옵션은 사실 */
export function valueCards(v, val, { rep = null, why = false } = {}) {
  const kmMed = val?.kmMed, yMed = val?.yearMed, ap = v.tesla?.ap, applied = v.tesla?.applied === 'yes', soh = v.ev?.soh;
  const c = [
    v.km != null && { k: 'km', l: '주행거리', t: `${num(v.km)}km`, tag: kmMed > 0 && v.km <= kmMed * .8 ? '비교 매물보다 짧은 주행' : '' },
    v.year && { k: 'year', l: '연식', t: `${v.year}년식`, tag: yMed > 0 && v.year > yMed ? '비교 매물보다 최근 연식' : '' },
    soh != null && { k: 'bat', l: '배터리 상태', t: `${soh}% SOH`, tag: why && v.ev.sohDate ? '진단으로 확인' : '', sub: v.ev.sohDate ? `${v.ev.sohDate.slice(2).replace(/-/g, '.')} 측정` : '' },
    ['fsd', 'eap'].includes(ap) && applied && { k: 'opt', l: '주요 옵션', t: ap === 'fsd' ? 'FSD 포함' : 'EAP 포함', tag: '유료 옵션' },
    v.condition?.accident?.v === 'none' && { k: 'ok', l: '사고 이력', t: '무사고', tag: why ? '이력 확인' : '' },
    why && rep && { k: 'ok', l: '대표 점검', t: '직접 점검 완료', tag: '' },
    ['HW3', 'HW4'].includes(v.tesla?.hw) && { k: 'hw', l: '자율주행 컴퓨터', t: v.tesla.hw, tag: '' },
  ].filter(Boolean);
  // 비쌀 때는 비교 근거가 있는 장점(태그)을 먼저
  if (why) c.sort((a, b) => !!b.tag - !!a.tag);
  return c.slice(0, 4);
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
