// 관리용 사이드바: 메뉴 정의(menu.js)만 읽어 그린다. 메뉴를 늘려도 이 파일은 고치지 않는다.
import { $, $$, html, set } from '../../js/core/util.js';
import { MENU } from './menu.js';
import { isBoss } from './api.js';

const FOLD_KEY = 'partners-side-fold';
const wide = matchMedia('(min-width:861px)');
const EXT = 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5';
// 하위 메뉴: ['#글자']는 작은 구분 제목(아래 항목이 모두 대표 전용으로 빠지면 제목도 뺀다), boss:1 항목은 대표에게만
const subItems = items => { const L = items.filter(s => !s[3]?.boss || isBoss()); return L.map((s, k) => s[1] == null ? (L[k + 1] && L[k + 1][1] != null ? html`<p class="side__h">${s[0].slice(1)}</p>` : '') : html`<a href="#/${s[1]}">${s[0]}</a>`); };
const ico = d => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

export const sideHtml = end => html`<aside class="side" id="side">
  <div class="side__top"><a class="side__brand" href="#/" aria-label="관리자 HOME" title="관리자 HOME"><span class="wordmark">PARTNERS</span><small>BUSINESS</small><span class="side__mono wordmark" aria-hidden="true">P</span></a>
    <button class="side__fold" type="button" id="fold" aria-label="메뉴 접기" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM9 5v14M15 10l-2 2 2 2"/></svg></button></div>
  <nav aria-label="관리자 메뉴">${MENU.map((m, i) => m.hide || (m.boss && !isBoss()) ? '' : html`${m.section && m.section !== MENU[i - 1]?.section ? html`<p class="side__sec">${m.section}</p>` : ''}${m.items.length === 1
    ? html`<a class="side__g" href="#/${m.items[0][1]}" data-g="${i}" data-name="${m.label}">${ico(m.icon)}<span>${m.label}</span></a>`
    : html`<button class="side__g" type="button" data-g="${i}" data-name="${m.label}" aria-expanded="false" aria-controls="sg${i}">${ico(m.icon)}<span>${m.label}</span></button><div class="side__sub" id="sg${i}"><div>${subItems(m.items)}</div></div>`}`)}</nav>
  <div class="side__end"><a class="side__g side__ext" href="../?view=customer" target="_blank" rel="noopener" data-name="고객용 홈페이지 (새 탭)">${ico(EXT)}<span>고객용 홈페이지</span></a>${end}</div>
</aside><div class="side__fly" id="sidefly" hidden></div>`;

// 펼친 그룹은 하나만 둔다
const openGroup = i => $$('.side button[data-g]').forEach(b => b.setAttribute('aria-expanded', +b.dataset.g === i));
const folded = () => wide.matches && document.body.classList.contains('side-fold');

export function bindSide() {
  const side = $('#side'), fly = $('#sidefly'), fb = $('#fold');
  let flyFor = null;
  const hideFly = () => { fly.hidden = true; fly.className = 'side__fly'; flyFor?.setAttribute('aria-expanded', 'false'); flyFor = null; };
  const place = (el, cls) => { const r = el.getBoundingClientRect(); fly.className = `side__fly ${cls}`; fly.hidden = false; fly.style.top = `${Math.max(8, Math.min(r.top, innerHeight - fly.offsetHeight - 8))}px`; fly.style.left = `${r.right + 8}px`; };
  const setFold = on => {
    document.body.classList.toggle('side-fold', on); fb.setAttribute('aria-pressed', on); fb.setAttribute('aria-label', on ? '메뉴 펼치기' : '메뉴 접기'); fb.title = fb.getAttribute('aria-label');
    try { localStorage.setItem(FOLD_KEY, on ? '1' : '0'); } catch {}
    hideFly(); if (!on) sync();
  };
  let saved = false; try { saved = localStorage.getItem(FOLD_KEY) === '1'; } catch {}
  document.body.classList.toggle('side-fold', saved); fb.setAttribute('aria-pressed', saved); fb.setAttribute('aria-label', saved ? '메뉴 펼치기' : '메뉴 접기'); fb.title = fb.getAttribute('aria-label');
  fb.onclick = () => setFold(!document.body.classList.contains('side-fold'));

  side.addEventListener('click', e => {
    const b = e.target.closest('button[data-g]'); if (!b) return;
    // 접힌 상태: 하위 메뉴를 옆에 띄운다. 펼친 상태: 그 자리에서 펼치고 다른 그룹은 접는다
    if (folded()) {
      if (flyFor === b) return hideFly();
      hideFly(); const sub = $(`#${b.getAttribute('aria-controls')}`);
      set(fly, html`<p class="side__fly-t">${b.dataset.name}</p>`); fly.append(...[...$$('a, .side__h', sub)].map(a => a.cloneNode(true)));
      fly.setAttribute('role', 'menu'); flyFor = b; b.setAttribute('aria-expanded', 'true'); place(b, 'is-menu'); $('a', fly)?.focus({ preventScroll: true });
      return;
    }
    openGroup(b.getAttribute('aria-expanded') === 'true' ? -1 : +b.dataset.g);
  });
  // 접힌 상태에서는 아이콘에 마우스를 올리거나 초점을 주면 메뉴 이름을 보여 준다
  const tip = e => { const g = e.target.closest?.('.side__g'); if (!g || !folded() || flyFor) return; fly.removeAttribute('role'); set(fly, g.dataset.name); place(g, 'is-tip'); };
  const untip = () => { if (!flyFor) hideFly(); };
  side.addEventListener('mouseover', tip); side.addEventListener('focusin', tip);
  side.addEventListener('mouseleave', untip); side.addEventListener('focusout', e => { if (!side.contains(e.relatedTarget) && !fly.contains(e.relatedTarget)) untip(); });
  fly.addEventListener('click', e => { if (e.target.closest('a')) hideFly(); });
  document.addEventListener('pointerdown', e => { if (flyFor && !fly.contains(e.target) && !flyFor.contains(e.target)) hideFly(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && flyFor) { const b = flyFor; hideFly(); b.focus(); } });
  addEventListener('resize', hideFly); side.addEventListener('scroll', hideFly);
}
let cur = { gi: -1, path: null };
// 현재 화면에 맞춰 선택 표시와 펼침 상태를 맞춘다(새로고침 때도 같다)
function sync() {
  const { gi, path } = cur;
  if (!folded()) openGroup(MENU[gi]?.items.length > 1 ? gi : -1);
  $$('.side nav a, #sidefly a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href').slice(2) === path));
  $$('.side__g[data-g]').forEach(b => b.classList.toggle('is-on', +b.dataset.g === gi));
}
export function markSide(r) {
  cur = { gi: MENU.findIndex(m => m.label === r.group), path: r.home ? '' : r.path };
  sync();
}
