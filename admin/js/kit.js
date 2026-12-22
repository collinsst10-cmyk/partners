// 관리용 화면 부품: 표, 빈 상태, 입력 대화상자, 그래프
import { $, $$, html, raw, set, num, toast, esc } from '../../js/core/util.js';
import { modal, opts, confirmBox, busy } from './ui.js';
import * as api from './api.js';
import { mark as markField, eul } from './guide.js';

export const won = n => n == null ? '-' : `${num(Math.round(n))}만원`;
export const signed = n => n == null ? html`<span class="muted">-</span>` : html`<span class="${n < 0 ? 'bad' : ''}">${n > 0 ? '+' : ''}${num(Math.round(n))}만원</span>`;
export const head = (title, sub, btns) => html`<div class="ph"><div><h1>${title}</h1>${sub ? html`<p class="muted">${sub}</p>` : ''}</div>${btns ? html`<div class="ph__btns">${btns}</div>` : ''}</div>`;
export const empty = (title, text = '', action = '') => html`<div class="nodata"><b>${title}</b>${text ? html`<p>${text}</p>` : ''}${action}</div>`;
export const sec = (title, body, side = '') => html`<section class="sec"><div class="sec__h"><h2>${title}</h2>${side}</div>${body}</section>`;
export const kpis = list => html`<nav class="kpi kpi--auto">${list.map(([l, v, to, sub]) => html`<${raw(to ? `a href="${esc(to)}"` : 'div')}><span>${l}</span><b>${v}</b>${sub ? html`<small>${sub}</small>` : ''}</${raw(to ? 'a' : 'div')}>`)}</nav>`;
export const table = (cols, rows, opt = {}) => rows.length ? html`<div class="tblw"><table class="tbl ${opt.cls || ''}"><thead><tr>${cols.map(c => html`<th scope="col" class="${c.n ? 'n' : c.nw ? 'nw' : ''}">${c.t ?? c}</th>`)}</tr></thead><tbody>${rows.map(r => html`<tr ${r.id ? html`data-id="${r.id}"` : ''}>${(r.cells || r).map((c, i) => html`<td class="${cols[i]?.n ? 'n' : cols[i]?.nw ? 'nw' : ''}" data-l="${cols[i]?.t ?? cols[i] ?? ''}">${c}</td>`)}</tr>`)}</tbody>${opt.foot || ''}</table></div>` : (opt.empty || html`<p class="muted">자료가 없습니다.</p>`);
export const go = () => dispatchEvent(new HashChangeEvent('hashchange'));
export const act = async (fn, ok) => { try { await fn(); if (ok) toast(ok, 'good'); return true; } catch (e) { console.error(e); toast(api.errText(e), 'bad'); return false; } };

/* 입력 대화상자. 저장하면 값, 닫으면 null, 삭제하면 'delete' */
export function formBox({ title, sub, fields, data = {}, ok = '저장', del }) {
  return new Promise(res => {
    let out = null;
    const F = f => {
      const v = data[f.k] ?? f.def ?? '';
      const label = html`<span>${f.label}${f.req ? html` <i class="req">*</i>` : ''}</span>`;
      if (f.type === 'check') return html`<label class="chk f--w"><input type="checkbox" name="${f.k}" ${v ? raw('checked') : ''}> ${f.label}</label>`;
      const inp = f.type === 'select' ? html`<select name="${f.k}">${f.first != null ? html`<option value="">${f.first}</option>` : ''}${opts(f.opts, v)}</select>`
        : f.type === 'area' ? html`<textarea name="${f.k}" rows="${f.rows || 4}">${v}</textarea>`
        : f.type === 'num' ? html`<span class="unit"><input name="${f.k}" inputmode="numeric" value="${v}"><i>${f.unit || ''}</i></span>`
        : html`<input name="${f.k}" type="${f.type || 'text'}" value="${v}" maxlength="${f.max || 300}" placeholder="${f.ph || ''}" ${f.list ? html`list="${f.list}"` : ''}>`;
      return html`<label class="f ${f.type === 'area' || f.w ? 'f--w' : ''}">${label}${inp}${f.hint ? html`<small class="hint">${f.hint}</small>` : ''}</label>`;
    };
    const d = modal(html`<form class="modal__in" novalidate><h2>${title}</h2>${sub ? html`<p class="muted">${sub}</p>` : ''}<div class="grid grid--2">${fields.map(F)}</div><p class="fneed" aria-live="polite"></p><p class="err" role="alert"></p><div class="modal__btns">${del ? html`<button class="btn btn--bad" type="button" data-del style="margin-right:auto">삭제</button>` : ''}<button class="btn" type="button" data-close>취소</button><button class="btn btn--main">${ok}</button></div></form>`, 'modal--form');
    const f = $('form', d); let tried = false;
    const val = x => { const el = f.elements[x.k]; let v = x.type === 'check' ? el.checked : el.value.trim(); if (x.type === 'num') v = v === '' ? null : Number(v.replace(/,/g, '')); return v; };
    const blank = v => v === '' || v == null;
    const wrong = x => { const v = val(x); if (x.type === 'num' && v != null && !Number.isFinite(v)) return '숫자로 입력해 주세요.'; if (x.req && blank(v)) return `${x.label}${eul(x.label)} ${x.type === 'select' ? '선택' : '입력'}해 주세요.`; return x.check?.(v) || ''; };
    // 남은 필수 항목과 지금 입력할 칸을 보여 준다. 저장을 눌러 본 뒤에는 칸마다 무엇이 부족한지 적는다
    const reqs = fields.filter(x => x.req);
    const guide = () => {
      const left = reqs.filter(x => blank(val(x))), cur = fields.find(x => f.elements[x.k] === document.activeElement && x.req) || left[0];
      $('.fneed', f).textContent = !reqs.length ? '' : left.length ? `남은 필수 항목 ${left.length}개: ${left.map(x => x.label).join(', ')}` : '필수 항목을 모두 입력했습니다';
      $('.fneed', f).classList.toggle('good', !left.length);
      for (const x of fields) markField(f.elements[x.k], { need: !!x.req && blank(val(x)), now: x === cur && (x !== left[0] || left.length > 0), ok: !!x.req && !blank(val(x)) && !wrong(x), msg: tried ? wrong(x) : '' });
    };
    for (const n of ['input', 'change', 'focusin']) f.addEventListener(n, guide);
    f.onsubmit = e => {
      e.preventDefault(); tried = true; guide();
      const bad = fields.filter(wrong);
      $('.err', f).textContent = bad.length ? bad.length > 1 ? `확인할 항목이 ${bad.length}개 있습니다: ${bad.map(x => x.label).join(', ')}` : wrong(bad[0]) : '';
      if (bad.length) return f.elements[bad[0].k].focus();
      out = Object.fromEntries(fields.map(x => [x.k, val(x)])); d.close();
    };
    guide();
    const x = $('[data-del]', d); if (x) x.onclick = async () => { if (await confirmBox('삭제', '이 자료를 삭제합니다. 되돌릴 수 없습니다.', '삭제', true)) { out = 'delete'; d.close(); } };
    d.addEventListener('close', () => res(out));
  });
}

/* ---------- 그래프: 한 가지 색, 값은 마우스를 올리거나 표에서 확인 ---------- */
const nice = m => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)), k = m / p; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * p; };
export function columns(data, { fmt = num, h = 190, label = '' } = {}) {
  const max = nice(Math.max(...data.map(d => d[1]), 0)), min = Math.min(...data.map(d => d[1]), 0) < 0 ? -nice(-Math.min(...data.map(d => d[1]))) : 0;
  const W = 640, L = 52, B = 24, T = 10, ph = h - B - T, y = v => T + (max - v) / (max - min || 1) * ph, bw = (W - L) / data.length, w = Math.min(30, bw * .6);
  const ticks = [...new Set([max, max / 2, 0, min])].filter(t => t >= 0 || y(t) - y(0) > 14);
  return html`<figure class="chart"><svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${label}">
    ${ticks.map(t => html`<line x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}" class="${t === 0 ? 'ax' : 'gr'}"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${num(t)}</text>`)}
    ${data.map(([k, v], i) => { const x = L + bw * i + (bw - w) / 2, a = y(Math.max(v, 0)), H = Math.abs(y(v) - y(0)), r = Math.min(4, H, w / 2); return html`<g class="col" data-tip="${k}: ${fmt(v)}"><rect x="${L + bw * i}" y="${T}" width="${bw}" height="${ph}" fill="transparent"/>${H ? html`<path class="${v < 0 ? 'neg' : 'bar'}" d="${v >= 0 ? `M${x},${a + H}v${-(H - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${H - r}z` : `M${x},${a}v${H - r}q0,${r} ${r},${r}h${w - 2 * r}q${r},0 ${r},${-r}v${-(H - r)}z`}"/>` : ''}<text x="${x + w / 2}" y="${h - 6}" text-anchor="middle">${data.length > 6 ? k.slice(-2).replace(/^0/, '') + '월' : k}</text></g>`; })}
  </svg></figure>`;
}
export const hbars = (data, { fmt = num, max } = {}) => { const m = max || Math.max(...data.map(d => d[1]), 1); return html`<ul class="hbars">${data.map(([k, v, note]) => html`<li data-tip="${k}: ${fmt(v)}${note ? `, ${note}` : ''}"><span>${k}</span><i><em style="width:${Math.max(0, v / m * 100)}%"></em></i><b>${fmt(v)}</b></li>`)}</ul>`; };
// 선 그래프: series 1개
export function line(data, { fmt = num, h = 200, label = '' } = {}) {
  const vs = data.map(d => d[1]), hi = Math.max(...vs), lo = Math.min(...vs), pad = (hi - lo || hi * .1 || 1) * .2, mx = hi + pad, mn = Math.max(0, lo - pad), W = 640, L = 60, B = 24, T = 10, ph = h - B - T;
  const x = i => L + (W - L - 16) * (data.length < 2 ? .5 : i / (data.length - 1)), y = v => T + (mx - v) / (mx - mn || 1) * ph;
  return html`<figure class="chart"><svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${label}">${[mx, (mx + mn) / 2, mn].map(t => html`<line class="gr" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${num(Math.round(t))}</text>`)}
    <polyline class="ln" points="${data.map((d, i) => `${x(i)},${y(d[1])}`).join(' ')}"/>${data.map(([k, v, n], i) => html`<g class="col" data-tip="${k}: ${fmt(v)}${n ? ` (${n}건)` : ''}"><rect x="${x(i) - 20}" y="${T}" width="40" height="${ph}" fill="transparent"/><circle class="pt" cx="${x(i)}" cy="${y(v)}" r="4.500"/><text x="${x(i)}" y="${h - 6}" text-anchor="middle">${k.slice(2).replace('-', '.')}</text></g>`)}</svg></figure>`;
}
// 그래프 값 풍선
let tip;
document.addEventListener('pointermove', e => {
  const t = e.target.closest?.('[data-tip]'); if (!t) { if (tip) tip.hidden = true; return; }
  if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; document.body.append(tip); }
  tip.hidden = false; tip.textContent = t.dataset.tip; tip.style.left = Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = e.clientY + 14 + 'px';
});
export { $, $$, html, raw, set, num, toast, confirmBox, busy, modal };
