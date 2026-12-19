// PC HOME 작은 차트(v5.150): 검정 선 하나 + 옅은 채움, 격자선 없음(기준선 하나), 마우스를 올리면 그날 값.
// 자료가 없는 날(null, 수집 전·스냅숏 없음)은 선을 끊고 0으로 채우지 않는다
import { html, raw } from '../../js/core/util.js';

const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
// pts: [{ d:'YYYY-MM-DD', v:number|null }]
export function line(pts, { W = 560, H = 150, unit = '', label = '' } = {}) {
  const ok = pts.filter(p => p.v != null);
  if (!ok.length) return '';
  const top = 10, bot = 22, ph = H - top - bot, max = Math.max(1, ...ok.map(p => p.v)), n = pts.length;
  const X = i => n < 2 ? W / 2 : 4 + i * (W - 8) / (n - 1), Y = v => top + ph - v / max * ph;
  const segs = []; let cur = [];
  pts.forEach((p, i) => { if (p.v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([X(i), Y(p.v)]); }); if (cur.length) segs.push(cur);
  const path = segs.map(s => 'M' + s.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')).join(''), base = top + ph;
  const fill = segs.filter(s => s.length > 1).map(s => `M${s[0][0].toFixed(1)} ${base}L${s.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}L${s.at(-1)[0].toFixed(1)} ${base}Z`).join('');
  const dots = segs.filter(s => s.length === 1).map(([[x, y]]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.5"/>`).join('');
  const ticks = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i);
  return html`<div class="hc" data-hc='${JSON.stringify({ pts: pts.map(p => [md(p.d), p.v]), unit, W, n })}' role="img" aria-label="${label}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="hc__f" d="${fill}"/><line class="hc__b" x1="0" x2="${W}" y1="${base}" y2="${base}"/><path class="hc__l" d="${path}" vector-effect="non-scaling-stroke"/>${raw(dots)}<line class="hc__x" x1="0" x2="0" y1="${top}" y2="${base}" vector-effect="non-scaling-stroke"/></svg>
    <div class="hc__t">${ticks.map(i => html`<span style="left:${(X(i) / W * 100).toFixed(2)}%">${md(pts[i].d)}</span>`)}</div><i class="hc__dot"></i><p class="hc__tip" hidden></p></div>`;
}
// 차트 위 마우스: 가장 가까운 날의 값(자료 없는 날은 '자료 없음')
export function bindCharts(root) {
  root.addEventListener('pointermove', e => {
    const c = e.target.closest?.('.hc'); if (!c) return;
    const o = JSON.parse(c.dataset.hc), r = c.getBoundingClientRect(), i = Math.max(0, Math.min(o.n - 1, Math.round((e.clientX - r.left - 4 * r.width / o.W) / ((r.width - 8 * r.width / o.W) / Math.max(1, o.n - 1)))));
    const [d, v] = o.pts[i], x = o.n < 2 ? r.width / 2 : (4 + i * (o.W - 8) / (o.n - 1)) / o.W * r.width, tip = c.querySelector('.hc__tip'), dot = c.querySelector('.hc__dot'), svg = c.querySelector('svg');
    const ok = o.pts.filter(p => p[1] != null).map(p => p[1]), max = Math.max(1, ...ok), H = svg.viewBox.baseVal.height, ph = H - 32;
    tip.hidden = false; tip.textContent = `${d} · ${v == null ? '자료 없음' : `${v.toLocaleString('ko-KR')}${o.unit}`}`;
    tip.style.left = `${Math.min(Math.max(x, 50), r.width - 50)}px`;
    c.querySelector('.hc__x').setAttribute('x1', x / r.width * o.W); c.querySelector('.hc__x').setAttribute('x2', x / r.width * o.W); c.classList.add('is-on');
    dot.hidden = v == null; if (v != null) { dot.style.left = `${x}px`; dot.style.top = `${(10 + ph - v / max * ph) / H * svg.getBoundingClientRect().height}px`; }
  });
  root.addEventListener('pointerout', e => { const c = e.target.closest?.('.hc'); if (c && !c.contains(e.relatedTarget)) { c.classList.remove('is-on'); c.querySelector('.hc__tip').hidden = true; } });
}
