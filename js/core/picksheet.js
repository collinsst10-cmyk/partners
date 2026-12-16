// 고객 화면 기본 select 대신 쓰는 선택 UI: 값 버튼 + 짧은 다크 바텀시트(같은 너비 칸 그리드).
// 원래 <select>는 숨겨 둔 채 값·change 이벤트를 그대로 쓰므로 폼 데이터와 기존 흐름은 바뀌지 않는다.
import { onBack } from './back.js';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DOWN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const X = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
// 빈 값 안내 문구(선택·먼저)는 고를 항목이 아니다. '상관없음' 같은 빈 값은 항목으로 둔다.
const isHint = o => !o.value && /선택|먼저/.test(o.text);
const title = s => s.getAttribute('aria-label') || s.closest('label')?.querySelector('span')?.firstChild?.textContent?.trim() || '선택';
// 글자 길이에 맞춰 4·2·1열
const cols = list => { const n = Math.max(...list.map(o => o.text.length)); return n <= 6 && list.length > 2 ? Math.min(4, list.length) : n <= 14 ? 2 : 1; };

function label(s, b) {
  const o = s.selectedOptions[0];
  b.disabled = s.disabled;
  b.classList.toggle('is-empty', !s.value && (!o || isHint(o)));
  b.querySelector('span').textContent = o?.text || '선택';
}

export function openPick(s) {
  const btn = s?._pk; if (!btn || s.disabled) return;
  const list = [...s.options].filter(o => !isHint(o) && !o.disabled); if (!list.length) return;
  const host = s.closest('dialog') || document.body, el = document.createElement('div');
  el.className = 'pks';
  el.innerHTML = `<div class="pks__bg" data-x></div><div class="pks__p" role="dialog" aria-modal="true" aria-label="${esc(title(s))}" tabindex="-1">
    <header class="pks__hd"><b>${esc(title(s))}</b><button type="button" class="pks__x" data-x aria-label="닫기">${X}</button></header>
    <div class="pks__g" role="listbox" style="--n:${cols(list)}">${list.map(o => `<button type="button" role="option" class="pks__o" data-v="${esc(o.value)}" aria-selected="${o.selected && s.value === o.value ? 'true' : 'false'}">${esc(o.text)}</button>`).join('')}</div></div>`;
  // 휴대폰 뒤로 버튼으로도 닫힌다
  let rel = null;
  const close = () => { rel?.(); rel = null; el.remove(); removeEventListener('keydown', key); btn.focus({ preventScroll: true }); };
  const key = e => { if (e.key === 'Escape') close(); };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return close();
    const o = e.target.closest('[data-v]'); if (!o) return;
    const same = s.value === o.dataset.v;
    s.value = o.dataset.v; label(s, btn); close();
    if (!same) s.dispatchEvent(new Event('change', { bubbles: true }));
  });
  addEventListener('keydown', key);
  host.append(el); rel = onBack(() => { rel = null; close(); });
  (el.querySelector('[aria-selected=true]') || el.querySelector('.pks__p')).focus({ preventScroll: true });
}

// root 안의 select를 모두 바꾼다. 다시 그린 화면에 또 불러도 된다(이미 바꾼 것은 건너뜀).
export function pickSelects(root) {
  root.querySelectorAll('select:not([data-pk])').forEach(s => {
    s.dataset.pk = '1'; s.classList.add('pk-sel'); s.tabIndex = -1; s.setAttribute('aria-hidden', 'true');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pk'; b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', title(s));
    b.innerHTML = `<span></span>${s.parentElement.classList.contains('sq-sel') ? '' : DOWN}`;
    s.after(b); s._pk = b; label(s, b);
    b.addEventListener('click', () => openPick(s));
    s.addEventListener('focus', () => b.focus());        // 필수 항목 안내가 select에 focus를 줄 때
    s.addEventListener('change', () => label(s, b));
    // 옵션이 바뀌는 경우(모델 → 세부 등급)·코드로 value를 넣는 경우
    new MutationObserver(() => label(s, b)).observe(s, { childList: true, attributes: true, attributeFilter: ['disabled'] });
    const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    Object.defineProperty(s, 'value', { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); label(this, b); } });
  });
}
