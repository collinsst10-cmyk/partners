// 전체 화면 사진 보기: 좌우 넘기기, 두 손가락 확대, 두 번 탭 확대, 휴대폰 뒤로 가기로 닫기
import { html, set, $ } from './util.js';

export function openViewer(items, start = 0, onMove, groups = []) {
  const dlg = document.createElement('dialog');
  dlg.className = 'viewer'; dlg.dataset.nohist = ''; // 뒤로 가기는 아래에서 직접 다룬다 dlg.setAttribute('aria-label', '사진 크게 보기');
  set(dlg, html`<div class="viewer__stage"><img alt="" draggable="false"></div>
    <div class="viewer__top"><p><b></b><span></span></p><button type="button" data-x aria-label="닫기">✕</button></div>
    <button type="button" class="viewer__nav viewer__nav--p" aria-label="이전 사진">‹</button><button type="button" class="viewer__nav viewer__nav--n" aria-label="다음 사진">›</button>
    ${groups.length > 1 ? html`<div class="viewer__cats" role="group" aria-label="사진 분류">${groups.map(g => html`<button type="button" data-g="${g.name}" aria-pressed="false">${g.name}</button>`)}</div>` : ''}`);
  document.body.append(dlg);
  const stage = $('.viewer__stage', dlg), img = $('img', dlg);
  let i = start, s = 1, x = 0, y = 0;
  const draw = (anim = false) => { img.style.transition = anim ? 'transform .22s ease-out' : 'none'; img.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
  const clamp = () => { const mx = Math.max(0, (img.clientWidth * s - stage.clientWidth) / 2), my = Math.max(0, (img.clientHeight * s - stage.clientHeight) / 2); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function show(n) {
    const dir = Math.sign(n - i); i = n; s = 1; x = y = 0; draw();
    // 넘긴 방향에서 짧게 밀려 들어오며 바뀐다
    if (dir && !calm) img.animate([{ opacity: .2, transform: `translateX(${dir * 48}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
    const it = items[i]; img.src = it.low || it.src; img.alt = it.label || `사진 ${i + 1}`;
    if (it.low && it.low !== it.src) { const big = new Image(); big.onload = () => { if (items[i] === it) img.src = it.src; }; big.src = it.src; }
    $('.viewer__top b', dlg).textContent = `${i + 1} / ${items.length}`; $('.viewer__top span', dlg).textContent = it.label || '';
    $('.viewer__nav--p', dlg).hidden = i === 0; $('.viewer__nav--n', dlg).hidden = i === items.length - 1;
    // 양옆 사진을 미리 받아 둔다
    for (const k of [i + 1, i - 1]) if (items[k]) new Image().src = items[k].low || items[k].src;
    dlg.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === it.group));
    onMove?.(i);
  }
  const step = d => { const n = i + d; if (n < 0 || n >= items.length) { x = y = 0; draw(true); return; } show(n); };
  const zoomAt = (ns, cx, cy) => { const r = stage.getBoundingClientRect(), px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2; ns = Math.max(1, Math.min(5, ns)); x = px - (px - x) * ns / s; y = py - (py - y) * ns / s; s = ns; if (s === 1) x = y = 0; clamp(); };

  const P = new Map(); let base = null, lastTap = 0, moved = false;
  stage.addEventListener('pointerdown', e => {
    stage.setPointerCapture(e.pointerId); P.set(e.pointerId, e); moved = false;
    const p = [...P.values()];
    base = p.length === 2 ? { d: Math.hypot(p[0].clientX - p[1].clientX, p[0].clientY - p[1].clientY), s } : { px: e.clientX, py: e.clientY, x, y };
  });
  stage.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, e);
    const p = [...P.values()];
    if (p.length === 2 && base.d) { moved = true; zoomAt(base.s * Math.hypot(p[0].clientX - p[1].clientX, p[0].clientY - p[1].clientY) / base.d, (p[0].clientX + p[1].clientX) / 2, (p[0].clientY + p[1].clientY) / 2); draw(); }
    else if (p.length === 1 && base.px != null) {
      const dx = e.clientX - base.px, dy = e.clientY - base.py; if (Math.hypot(dx, dy) > 6) moved = true;
      if (s > 1) { x = base.x + dx; y = base.y + dy; clamp(); } else { x = dx; y = Math.max(0, dy); } draw();
    }
  });
  const up = e => {
    if (!P.delete(e.pointerId)) return;
    if (P.size) { const r = [...P.values()][0]; base = { px: r.clientX, py: r.clientY, x, y }; return; }
    if (s === 1) {
      if (moved && e.type === 'pointerup') {
        if (Math.abs(x) > 50 && Math.abs(x) > y) return step(x < 0 ? 1 : -1);
        if (y > 120) return close();
      }
      x = y = 0; draw(true);
    }
    if (!moved) { const now = Date.now(); if (now - lastTap < 300) { zoomAt(s > 1 ? 1 : 2.5, e.clientX, e.clientY); draw(true); lastTap = 0; } else lastTap = now; }
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); zoomAt(s * (e.deltaY < 0 ? 1.15 : .87), e.clientX, e.clientY); draw(); }, { passive: false });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
  $('[data-x]', dlg).onclick = () => close();
  $('.viewer__nav--p', dlg).onclick = () => step(-1); $('.viewer__nav--n', dlg).onclick = () => step(1);

  dlg.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => { const g = groups.find(z => z.name === b.dataset.g).idx, k = g.indexOf(i); show(k < 0 ? g[0] : g[(k + 1) % g.length]); }; });

  // 뒤로 가기를 누르면 페이지를 떠나지 않고 사진만 닫는다
  const framed = window.parent !== window;
  let byPop = false, done = false;
  const onPop = () => { byPop = true; close(); };
  if (!framed) { history.pushState({ viewer: 1 }, ''); addEventListener('popstate', onPop); }
  function close() { if (dlg.open) dlg.close(); else finish(); }
  function finish() { if (done) return; done = true; removeEventListener('popstate', onPop); dlg.remove(); if (!framed && !byPop) history.back(); }
  dlg.addEventListener('close', finish);
  dlg.showModal(); show(start);
}
