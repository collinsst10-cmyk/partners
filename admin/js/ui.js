import { html, set, $, $$, raw } from '../../js/core/util.js';
import { adminUrl } from './api.js';
import { demo } from '../../js/core/demo-flag.js';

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
// 마우스·터치 공용 순서 변경. handle을 누른 채 움직인다. bodySel을 주면 마우스로는 그 부분을 끌어도 된다
export function sortable(list, itemSel, handleSel, onEnd, bodySel) {
  let el = null, raf = 0, last = null;
  if (bodySel) list.addEventListener('pointerdown', e => {
    const b = e.pointerType === 'mouse' && e.button === 0 && !e.target.closest(handleSel) && e.target.closest(bodySel); if (!b) return;
    // 조금 움직인 뒤에야 끌기로 보고, 그때는 이어지는 클릭(확대)을 막는다
    const move = v => { if (Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) < 7) return; off(); addEventListener('pointerup', () => { const k = c => { c.preventDefault(); c.stopImmediatePropagation(); }; addEventListener('click', k, true); setTimeout(() => removeEventListener('click', k, true), 60); }, { once: true, capture: true }); start(e, b); };
    const off = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', off); };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', off);
  });
  list.addEventListener('pointerdown', e => { const h = e.target.closest(handleSel); if (h && list.contains(h)) { e.preventDefault(); start(e, h); } });
  function start(e, h) {
    el = h.closest(itemSel); el.classList.add('is-drag'); last = null;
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
  }
}
export const opts = (o, sel) => (Array.isArray(o) ? o.map(x => [x, x]) : Object.entries(o)).map(([v, t]) => html`<option value="${v}" ${String(v) === String(sel ?? '') ? raw('selected') : ''}>${t}</option>`);
export const busy = async (btn, label, fn) => { const t = btn.innerHTML; btn.disabled = true; btn.textContent = label; try { return await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = t; } } };
// 저장하지 않은 화면을 떠날 때 확인
export const guard = { dirty: null };
addEventListener('beforeunload', e => { if (guard.dirty?.()) { e.preventDefault(); e.returnValue = ''; } });

/* 고객용 미리보기: 실제 고객 화면을 PC와 모바일 크기의 창 안에 그대로 띄운다 */
const DEVICES = { pc: { label: 'PC 화면', w: 1440 }, phone: { label: '모바일 화면', w: 390 } };
const PV_KEY = 'partners-pv';
// 마지막에 고른 화면을 이 기기에서 기억한다. 처음에는 지금 쓰는 기기에 맞춘다
const savedMode = () => { let m; try { m = localStorage.getItem(PV_KEY); } catch {} return DEVICES[m] ? m : matchMedia('(max-width:860px)').matches ? 'phone' : 'pc'; };
export const deviceSeg = () => html`<div class="seg seg--dv" role="group" aria-label="미리보기 화면">${Object.entries(DEVICES).map(([m, d]) => html`<button type="button" data-m="${m}" aria-pressed="false">${d.label}</button>`)}</div>`;
export function deviceFrame(box, seg, src, { mode } = {}) {
  if (demo) src += (src.includes('?') ? '&' : '?') + 'demo=1';
  set(box, html`<div class="pv"><p class="pv__cap" aria-live="polite"></p><div class="pv__stage"><div class="dv"><iframe title="고객 화면 미리보기" src="${src}"></iframe></div></div></div>`);
  const stage = $('.pv__stage', box), dv = $('.dv', box), fr = $('iframe', box), cap = $('.pv__cap', box);
  let m = mode || savedMode();
  // 실제 휴대폰처럼 모바일 화면에서는 스크롤 막대가 너비를 차지하지 않게 한다
  const bars = () => { try { fr.contentDocument.documentElement.style.scrollbarWidth = m === 'phone' ? 'none' : ''; } catch {} };
  const fit = () => {
    const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
    // 휴대폰에서 모바일 화면을 볼 때는 기기 테두리 없이 화면을 가득 채운다
    const bare = m === 'phone' && W <= 480 && matchMedia('(max-width:860px)').matches;
    const b = bare ? 0 : m === 'phone' ? 9 : 1, cw = W - b * 2, ch = H - b * 2;
    const w = bare ? cw : DEVICES[m].w, k0 = Math.min(1, cw / w);
    const [lo, hi] = bare ? [ch, ch] : m === 'phone' ? [640, 844] : [700, 1000];
    const h = Math.round(Math.min(hi, Math.max(lo, ch / k0))), k = Math.min(k0, ch / h);
    dv.className = `dv dv--${m}${bare ? ' dv--bare' : ''}`;
    dv.style.cssText = `width:${w * k + b * 2}px;height:${h * k + b * 2}px`;
    fr.style.cssText = `width:${w}px;height:${h}px;transform:scale(${k})`;
    cap.textContent = `${DEVICES[m].label}, 너비 ${w}px 기준${k < .995 ? `, ${Math.round(k * 100)}% 크기로 표시` : ''}`;
    bars();
  };
  const pick = x => { m = x; $$('[data-m]', seg).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); fit(); };
  $$('[data-m]', seg).forEach(b => { b.onclick = () => { if (!mode) try { localStorage.setItem(PV_KEY, b.dataset.m); } catch {} pick(b.dataset.m); }; });
  fr.addEventListener('load', bars);
  new ResizeObserver(fit).observe(stage);
  pick(m);
  return fr;
}
// 차량 상세: 저장하지 않은 값을 넘겨 그린다
export function previewFrame(box, seg, getData, opt) {
  const fr = deviceFrame(box, seg, '../car/?preview=1', opt); let ready = false, T;
  const push = async () => { if (!ready || !fr.isConnected) return; const d = await getData(); fr.contentWindow.postMessage({ type: 'partners-preview', ...JSON.parse(JSON.stringify(d)) }, location.origin); };
  const onMsg = e => { if (!fr.isConnected) return removeEventListener('message', onMsg); if (e.source === fr.contentWindow && e.origin === location.origin && e.data?.type === 'partners-preview-ready') { ready = true; push(); } };
  addEventListener('message', onMsg);
  return { update: () => { clearTimeout(T); T = setTimeout(push, 200); } };
}
export function openPreview(title, getData) {
  const d = modal(html`<div class="pvm__top"><h2>${title}</h2>${deviceSeg()}<button class="icon" type="button" data-close aria-label="닫기">✕</button></div><div class="pvm__body"></div>`, 'pvm');
  previewFrame($('.pvm__body', d), $('.seg', d), getData);
}
