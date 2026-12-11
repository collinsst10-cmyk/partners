// 시세 차트(주식 차트처럼): 날짜별 기록(서버가 조회한 날마다 남긴 통계)만 그린다. 기록이 없는 날은 비워 두고 잇지 않는다(중앙값 선은 기록이 있는 날끼리만 연결).
// 위: 최저~최고(심지) + 가운데 50%(몸통) + 중앙값 선. 몸통 색 = 전 기록 대비 중앙값 상승(빨강)·하락(파랑)·같음(회색). 아래: 그날 비교 매물 수(거래량 자리)
import { html, raw, num } from '../../js/core/util.js';

export const RANGES = [[30, '1개월'], [90, '3개월'], [180, '6개월'], [365, '1년']];
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const T = d => Date.parse(d + 'T00:00:00Z');

/* rows: [{ day:'YYYY-MM-DD', n, med, q1, q3, min, max }] 날짜 오름차순 */
export function candle(rows, { label = '', min = 3 } = {}) {
  if (!rows.length) return '';
  const W = 760, L = 64, R = 70, top = 14, PH = 210, gap = 26, VH = 54, H = top + PH + gap + VH + 22;
  const t0 = T(rows[0].day), t1 = T(rows.at(-1).day), span = Math.max(t1 - t0, 864e5);
  const X = d => rows.length < 2 ? L + (W - L - R) / 2 : L + (T(d) - t0) / span * (W - L - R);
  const lo = Math.min(...rows.map(r => r.min)), hi = Math.max(...rows.map(r => r.max)), pad = (hi - lo || hi * .05 || 10) * .08, a = lo - pad, b = hi + pad;
  const Y = v => top + (b - v) / (b - a) * PH, vmax = Math.max(...rows.map(r => r.n), 1), VY = n => top + PH + gap + VH - n / vmax * VH;
  const cw = Math.max(3, Math.min(14, (W - L - R) / Math.max(rows.length, (t1 - t0) / 864e5 + 1) * .62));
  const ticks = [0, 1, 2, 3].map(i => a + (b - a) * (i + .5) / 4);
  const days = Math.round((t1 - t0) / 864e5), step = Math.max(1, Math.ceil(rows.length / 6));
  const xl = rows.filter((r, i) => i % step === 0 || i === rows.length - 1).filter((r, i, l) => i === l.length - 1 || X(l.at(-1).day) - X(r.day) > 50);
  let path = '', prev = null;
  const body = rows.map((r, i) => {
    const k = prev == null ? 'flat' : r.med > prev ? 'up' : r.med < prev ? 'down' : 'flat', x = X(r.day), thin = r.n < min;
    path += `${i ? 'L' : 'M'}${x.toFixed(1)},${Y(r.med).toFixed(1)}`; prev = r.med;
    const tip = `${r.day} · 중앙값 ${num(Math.round(r.med))}만원 · 가운데 50% ${num(Math.round(r.q1))}~${num(Math.round(r.q3))} · 최저 ${num(r.min)} · 최고 ${num(r.max)} · ${r.n}대${thin ? ' (표본 부족)' : ''}`;
    return `<g class="cd cd--${k}${thin ? ' is-thin' : ''}" data-tip="${tip}"><rect class="hit" x="${x - Math.max(cw, 8) / 2}" y="${top}" width="${Math.max(cw, 8)}" height="${PH + gap + VH}"/>`
      + `<line x1="${x}" x2="${x}" y1="${Y(r.max)}" y2="${Y(r.min)}"/><rect x="${x - cw / 2}" y="${Y(r.q3)}" width="${cw}" height="${Math.max(1.5, Y(r.q1) - Y(r.q3))}" rx="1"/>`
      + `<rect class="vol" x="${x - cw / 2}" y="${VY(r.n)}" width="${cw}" height="${top + PH + gap + VH - VY(r.n)}"/></g>`;
  }).join('');
  const last = rows.at(-1), first = rows[0], ch = last.med - first.med;
  return html`<figure class="chart mk-candle"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label} 날짜별 시세 ${rows.length}일, 최근 중앙값 ${num(Math.round(last.med))}만원">
    ${raw(ticks.map(v => `<line class="gr" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${num(Math.round(v))}</text>`).join(''))}
    <line class="ax" x1="${L}" x2="${W - R}" y1="${top + PH + gap + VH}" y2="${top + PH + gap + VH}"/><text x="${L - 8}" y="${top + PH + gap + 10}" text-anchor="end">매물 수</text><text x="${L - 8}" y="${top + PH + gap + 24}" text-anchor="end">${vmax}대</text>
    ${raw(body)}<path class="md" d="${path}"/>
    <line class="now" x1="${L}" x2="${W - R}" y1="${Y(last.med)}" y2="${Y(last.med)}"/><g class="tag"><rect x="${W - R + 4}" y="${Y(last.med) - 11}" width="${R - 6}" height="22" rx="4"/><text x="${W - R / 2 + 1}" y="${Y(last.med) + 4}" text-anchor="middle">${num(Math.round(last.med))}</text></g>
    ${raw(xl.map(r => `<text x="${X(r.day)}" y="${H - 4}" text-anchor="middle">${md(r.day)}</text>`).join(''))}</svg>
    <figcaption><b>${num(Math.round(last.med))}만원</b> <span class="${ch > 0 ? 'up' : ch < 0 ? 'down' : 'flat'}">${ch > 0 ? '▲' : ch < 0 ? '▼' : '='} ${num(Math.abs(Math.round(ch)))}만원</span><small>${md(first.day)} 대비 · 기록 ${rows.length}일(${days + 1}일 중) · 몸통 = 가운데 50%, 심지 = 최저~최고, 선 = 중앙값${rows.some(r => r.n < min) ? ` · 흐린 날은 표본 ${min}대 미만` : ''}</small></figcaption></figure>`;
}
