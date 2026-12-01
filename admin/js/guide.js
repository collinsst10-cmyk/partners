// 단계 안내와 필수 항목 안내. 색과 모양은 editor.css 의 '단계 안내'에서 정한다
import { $, $$, html, set, raw } from '../../js/core/util.js';

/* 단계 막대. state: done(끝남) now(지금 할 차례) todo(아직, 희미하게) */
export const track = (items, label) => html`<ol class="trk" aria-label="${label}">${items.map((s, i) => html`<li class="is-${s.state}" ${s.state === 'now' ? raw('aria-current="step"') : ''}><i aria-hidden="true">${s.state === 'done' ? raw('<svg viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>') : i + 1}</i><div><b>${s.label}<span class="sr">${{ done: ' 완료', now: ' 지금 할 차례', todo: ' 아직' }[s.state]}</span></b>${s.sub ? html`<small>${s.sub}</small>` : ''}${s.body || ''}</div></li>`)}</ol>`;
// 앞에서부터 처음으로 끝나지 않은 단계가 지금 할 차례다
export const order = list => { const at = list.findIndex(s => !s.done); return list.map((s, i) => ({ ...s, state: s.done ? 'done' : i === at ? 'now' : 'todo' })); };

/* 남은 항목 목록. 누르면 그 입력칸으로 간다 */
export const needs = (list, title, cls = '') => list.length ? html`<div class="need-l ${cls}"><span>${title}</span><div class="need">${list.map(q => html`<button type="button" data-need="${q.key || q.tab}">${q.label}</button>`)}</div></div>` : '';

/* 입력칸 하나의 안내 상태: need(필수인데 비어 있음) now(지금 입력할 차례) ok(입력함), msg(무엇이 부족한지) */
export function mark(el, { need = false, now = false, ok = false, msg = '' }) {
  const f = el?.closest('.f,.sw'); if (!f) return;
  f.classList.toggle('is-need', need); f.classList.toggle('is-now', now); f.classList.toggle('is-ok', ok);
  let m = $('.miss', f);
  if (!msg) { m?.remove(); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); return; }
  if (!m) { m = document.createElement('small'); m.className = 'miss'; m.id = 'miss-' + Math.random().toString(36).slice(2, 8); f.append(m); }
  if (m.textContent !== msg) m.textContent = msg;
  el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', m.id);
}
export function goTo(el) {
  if (!el) return;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'instant' : 'smooth' });
  el.focus({ preventScroll: true });
}
// 받침에 맞는 조사: 연식을, 주행거리를
export const eul = s => { const c = s.replace(/\(.*?\)/g, '').trim().charCodeAt(s.replace(/\(.*?\)/g, '').trim().length - 1) - 0xac00; return c >= 0 && c < 11172 ? (c % 28 ? '을' : '를') : '을(를)'; };
