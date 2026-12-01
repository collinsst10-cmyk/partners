import { html, set, $, $$, raw } from '../../js/core/util.js';
import { adminUrl } from './api.js';

// <img data-src-path="..."> 를 관리자 주소로 채운다
export function hydrate(root) {
  $$('img[data-path]', root).forEach(async i => { const p = i.dataset.path; i.removeAttribute('data-path'); try { i.src = await adminUrl(p); } catch { i.classList.add('is-missing'); } });
}
export function modal(content, cls = '') {
  const d = document.createElement('dialog'); d.className = 'modal ' + cls; set(d, content); document.body.append(d);
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => setTimeout(() => d.remove()));
  d.showModal(); return d;
}
export function confirmBox(title, text, okLabel = '확인', danger = false) {
  return new Promise(r => {
    let ok = false;
    const d = modal(html`<div class="modal__in"><h2>${title}</h2><p>${text}</p><div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn ${danger ? 'btn--bad' : 'btn--main'}" type="button" data-ok>${okLabel}</button></div></div>`, 'modal--sm');
    $('[data-ok]', d).onclick = () => { ok = true; d.close(); };
    d.addEventListener('close', () => r(ok));
  });
}
// 마우스·터치 공용 순서 변경. handle을 누른 채 움직인다
export function sortable(list, itemSel, handleSel, onEnd) {
  let el = null, raf = 0, last = null;
  list.addEventListener('pointerdown', e => {
    const h = e.target.closest(handleSel); if (!h || !list.contains(h)) return;
    e.preventDefault(); el = h.closest(itemSel); el.classList.add('is-drag'); last = null;
    // 요소를 옮기면 포인터 캡처가 풀리므로 문서 전체에서 같은 포인터를 따라간다
    const move = ev => { if (ev.pointerId !== e.pointerId) return; last = ev; raf ||= requestAnimationFrame(tick); };
    const tick = () => {
      raf = 0; if (!el || !last) return;
      if (last.clientY < 90) scrollBy(0, -14); else if (last.clientY > innerHeight - 90) scrollBy(0, 14);
      const o = document.elementsFromPoint(last.clientX, last.clientY).map(x => x.closest?.(itemSel)).find(x => x && x !== el && x.parentNode === list);
      if (o) { const items = $$(itemSel, list); list.insertBefore(el, items.indexOf(el) < items.indexOf(o) ? o.nextSibling : o); }
    };
    const up = ev => { if (ev.pointerId !== e.pointerId) return; document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); if (raf) { cancelAnimationFrame(raf); tick(); } el?.classList.remove('is-drag'); el = null; onEnd($$(itemSel, list).map(x => x.dataset.id)); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  });
}
export const opts = (o, sel) => (Array.isArray(o) ? o.map(x => [x, x]) : Object.entries(o)).map(([v, t]) => html`<option value="${v}" ${String(v) === String(sel ?? '') ? raw('selected') : ''}>${t}</option>`);
export const busy = async (btn, label, fn) => { const t = btn.innerHTML; btn.disabled = true; btn.textContent = label; try { return await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } } };
// 저장하지 않은 화면을 떠날 때 확인
export const guard = { dirty: null };
addEventListener('beforeunload', e => { if (guard.dirty?.()) { e.preventDefault(); e.returnValue = ''; } });

/* 고객용 미리보기: 실제 상세 페이지를 그대로 띄우고 값을 넘긴다 */
export function previewFrame(box, getData, mode = 'phone') {
  set(box, html`<div class="pv pv--${mode}"><iframe title="고객 화면 미리보기" src="../car/?preview=1"></iframe></div>`);
  const fr = $('iframe', box); let ready = false, T;
  const push = async () => { if (!ready || !fr.isConnected) return; const d = await getData(); fr.contentWindow.postMessage({ type: 'partners-preview', ...JSON.parse(JSON.stringify(d)) }, location.origin); };
  const onMsg = e => { if (!fr.isConnected) return removeEventListener('message', onMsg); if (e.source === fr.contentWindow && e.origin === location.origin && e.data?.type === 'partners-preview-ready') { ready = true; push(); } };
  addEventListener('message', onMsg);
  const fit = () => { const pv = $('.pv', box); if (pv.classList.contains('pv--pc')) { const k = Math.min(1, pv.clientWidth / 1280); fr.style.transform = `scale(${k})`; fr.style.height = `${pv.clientHeight / k}px`; } else fr.style.cssText = ''; };
  new ResizeObserver(fit).observe($('.pv', box));
  return { update: () => { clearTimeout(T); T = setTimeout(push, 200); }, mode: m => { $('.pv', box).className = `pv pv--${m}`; fit(); } };
}
export function openPreview(title, getData) {
  const d = modal(html`<div class="pvm__top"><h2>${title}</h2><div class="seg" role="group" aria-label="미리보기 화면"><button type="button" data-m="phone" aria-pressed="true">스마트폰</button><button type="button" data-m="pc" aria-pressed="false">PC</button></div><button class="icon" type="button" data-close aria-label="닫기">✕</button></div><div class="pvm__body"></div>`, 'pvm');
  const p = previewFrame($('.pvm__body', d), getData);
  $$('[data-m]', d).forEach(b => b.onclick = () => { $$('[data-m]', d).forEach(x => x.setAttribute('aria-pressed', x === b)); p.mode(b.dataset.m); });
}
