// 풀 페이지 섹션 스크롤: 한 번의 휠·스와이프·키 = 정확히 한 화면. 자유 스크롤로 위치를 찾지 않는다.
// 구조: <div class="fps"><div class="fps__tr"><section>…<div class="fps__sc">내용</div></section>…</div><nav class="fps__dots"></nav></div>
// 내용이 넘치는 화면은 안쪽(.fps__sc)을 끝까지 스크롤한 뒤에만 다음 화면으로 넘어간다. 높이 = 창 높이 − 위쪽 머리 − 하단 메뉴
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function fps(vp, { start = 0, onChange } = {}) {
  const tr = vp.querySelector('.fps__tr'), secs = [...tr.children], dots = vp.querySelector('.fps__dots');
  let cur = Math.min(start, secs.length - 1), lock = 0, t0 = null;
  if (dots) dots.innerHTML = secs.length > 1 ? secs.map((s, i) => `<button type="button" aria-label="${i + 1}번째 화면: ${s.dataset.t || ''}"></button>`).join('') : '';
  const place = anim => {
    tr.style.transition = anim && !calm() ? 'transform .42s cubic-bezier(.22,.7,.2,1)' : 'none';
    tr.style.transform = `translate3d(0,${-cur * vp.clientHeight}px,0)`;
    secs.forEach((s, i) => { s.inert = i !== cur; s.setAttribute('aria-hidden', i !== cur); });
    dots?.querySelectorAll('button').forEach((d, i) => d.setAttribute('aria-current', i === cur));
  };
  const size = () => {
    if (!vp.isConnected) return;
    const top = vp.getBoundingClientRect().top + scrollY, dock = document.querySelector('.tab-dock')?.offsetHeight || 0;
    const h = Math.max(300, Math.floor(innerHeight - top - dock));
    vp.style.height = h + 'px'; secs.forEach(s => { s.style.height = h + 'px'; });
    place(false);
  };
  const go = n => {
    n = Math.max(0, Math.min(secs.length - 1, n)); if (n === cur) return;
    cur = n; lock = Date.now(); place(true); onChange?.(cur);
  };
  const busy = () => Date.now() - lock < 700 || document.querySelector('dialog[open]');
  const inner = t => t?.closest?.('.fps__sc');
  const room = (el, dir) => !!el && el.scrollHeight > el.clientHeight + 1 && (dir < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  vp.addEventListener('wheel', e => {
    const d = Math.sign(e.deltaY); if (!d || room(inner(e.target), d)) return;
    e.preventDefault(); if (busy() || Math.abs(e.deltaY) < 12) return; go(cur + d);
  }, { passive: false });
  vp.addEventListener('touchstart', e => { const p = e.touches[0], sc = inner(e.target); t0 = { x: p.clientX, y: p.clientY, sc, top: sc?.scrollTop ?? 0 }; }, { passive: true });
  vp.addEventListener('touchmove', e => {
    if (!t0) return; const dy = t0.y - e.touches[0].clientY;
    if (Math.abs(dy) > 4 && !room(t0.sc, Math.sign(dy))) e.preventDefault(); // 안쪽 스크롤 여유가 없으면 화면 바운스·당겨서 새로고침을 막는다
  }, { passive: false });
  vp.addEventListener('touchend', e => {
    if (!t0) return; const p = e.changedTouches[0], dx = t0.x - p.clientX, dy = t0.y - p.clientY, moved = t0.sc && t0.sc.scrollTop !== t0.top; t0 = null;
    if (moved || Math.abs(dy) < 50 || Math.abs(dy) < Math.abs(dx) || busy()) return; go(cur + Math.sign(dy));
  });
  const key = e => {
    if (!vp.isConnected) return removeEventListener('keydown', key);
    if (e.target.closest?.('input,select,textarea,dialog') || busy()) return;
    const k = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (k) { e.preventDefault(); go(cur + k); } else if (e.key === 'Home') go(0); else if (e.key === 'End') go(secs.length - 1);
  };
  addEventListener('keydown', key);
  dots?.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go([...dots.children].indexOf(b)); });
  const ro = new ResizeObserver(size); ro.observe(document.documentElement);
  size();
  return { go, size, get cur() { return cur; }, destroy() { removeEventListener('keydown', key); ro.disconnect(); } };
}
