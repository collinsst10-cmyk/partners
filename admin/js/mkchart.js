// 시세 차트(주식 앱의 선 차트처럼): 날짜별 기록(서버가 조회한 날마다 남긴 통계)의 중앙값만 선으로 잇는다. 기록이 있는 날만 점이 되고 임의로 채우지 않는다.
// 선 색 = 기간 첫 기록 대비 지금 상승(빨강)·하락(파랑)·같음(회색), 아래는 옅은 채움. 마지막 값 표시, 마우스를 올리면 그날 값
import { html, raw, num } from '../../js/core/util.js';

export const RANGES = [[30, '1개월'], [90, '3개월'], [180, '6개월'], [365, '1년']];
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const T = d => Date.parse(d + 'T00:00:00Z');

/* rows: [{ day:'YYYY-MM-DD', n, med, q1, q3, min, max }] 날짜 오름차순 */
// 크기: PC 기본, 모바일(업무앱)은 { W: 360, L: 42, R: 56, PH: 170 }
export function priceLine(rows, { label = '', min = 3, W = 760, L = 64, R = 70, PH = 240 } = {}) {
  if (!rows.length) return '';
  const top = 14, H = top + PH + 26, gid = 'mkfill' + W;
  const t0 = T(rows[0].day), t1 = T(rows.at(-1).day), span = Math.max(t1 - t0, 864e5);
  const X = d => rows.length < 2 ? L + (W - L - R) / 2 : L + (T(d) - t0) / span * (W - L - R);
  const vs = rows.map(r => r.med), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo || hi * .02 || 10) * .25, a = lo - pad, b = hi + pad;
  const Y = v => top + (b - v) / (b - a) * PH, bot = top + PH;
  const last = rows.at(-1), first = rows[0], ch = last.med - first.med, k = ch > 0 ? 'up' : ch < 0 ? 'down' : 'flat';
  const pts = rows.map(r => `${X(r.day).toFixed(1)},${Y(r.med).toFixed(1)}`), line = 'M' + pts.join('L'), area = `${line}L${X(last.day).toFixed(1)},${bot}L${X(first.day).toFixed(1)},${bot}Z`;
  const ticks = [0, 1, 2, 3].map(i => a + (b - a) * (i + .5) / 4), step = Math.max(1, Math.ceil(rows.length / 6));
  const xl = rows.filter((r, i) => i % step === 0 || i === rows.length - 1).filter((r, i, l) => i === l.length - 1 || X(l.at(-1).day) - X(r.day) > (W < 500 ? 40 : 50));
  const w = Math.max(6, (W - L - R) / rows.length);
  const hits = rows.map(r => `<g class="pt${r.n < min ? ' is-thin' : ''}" data-tip="${r.day} · 중앙값 ${num(Math.round(r.med))}만원 · ${r.n}대${r.n < min ? ' (표본 부족)' : ''} · 최저 ${num(r.min)} · 최고 ${num(r.max)}"><rect x="${X(r.day) - w / 2}" y="${top}" width="${w}" height="${PH}"/><line x1="${X(r.day)}" x2="${X(r.day)}" y1="${top}" y2="${bot}"/><circle cx="${X(r.day)}" cy="${Y(r.med)}" r="3.5"/></g>`).join('');
  return html`<figure class="chart mk-line mk-line--${k}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} 날짜별 중앙값 ${rows.length}일, 최근 ${num(Math.round(last.med))}만원">
    <defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".18"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    ${raw(ticks.map(v => `<line class="gr" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${num(Math.round(v))}</text>`).join(''))}
    <path class="ar" d="${area}" fill="url(#${gid})"/><path class="ln2" d="${line}"/>
    <line class="now" x1="${L}" x2="${W - R}" y1="${Y(last.med)}" y2="${Y(last.med)}"/><circle class="end" cx="${X(last.day)}" cy="${Y(last.med)}" r="4.5"/>
    <g class="tag"><rect x="${W - R + 4}" y="${Y(last.med) - 11}" width="${R - 6}" height="22" rx="4"/><text x="${W - R / 2 + 1}" y="${Y(last.med) + 4}" text-anchor="middle">${num(Math.round(last.med))}</text></g>
    ${raw(hits)}${raw(xl.map(r => `<text x="${X(r.day)}" y="${H - 4}" text-anchor="middle">${md(r.day)}</text>`).join(''))}</svg>
    <figcaption><b>${num(Math.round(last.med))}만원</b> <span class="${k}">${ch > 0 ? '▲' : ch < 0 ? '▼' : '='} ${num(Math.abs(Math.round(ch)))}만원${first.med ? ` (${ch > 0 ? '+' : ''}${(ch / first.med * 100).toFixed(1)}%)` : ''}</span><small>${md(first.day)} 대비 · 중앙 희망가 · 기록 ${rows.length}일</small></figcaption></figure>`;
}
