// 관리용 사이드바(v4.70): 왼쪽 검정 아이콘 바(그룹) + 흰 하위 메뉴 판(타일). 메뉴 정의(menu.js)만 읽어 그린다.
// 타일 안의 세부 화면은 본문 위 탭(ptabs)으로 보인다. 접기 = 하위 메뉴 판을 숨기고 아이콘 바만 남긴다.
import { $, $$, html, raw, set } from '../../js/core/util.js';
import { MENU, ICON, SVG, tileOf, PERM_OF } from './menu.js';
import { isBoss, can } from './api.js';

const FOLD_KEY = 'partners-side-fold';
const EXT = 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5';
const ico = d => SVG[d] ? raw(SVG[d]) : html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const seen = g => !g.hide && (!g.boss || isBoss()) && can(PERM_OF[g.label]); // v5.3 직원은 대표가 켠 메뉴만
const tiles = g => g.items.filter(i => !Array.isArray(i) || i[1] != null).map(tileOf).filter(t => !t.boss || isBoss());

export const sideHtml = end => html`<aside class="side" id="side">
  <div class="rail">
    <a class="rail__logo" href="#/" aria-label="관리자 HOME" title="PARTNERS BUSINESS"><span class="wordmark">P</span></a>
    <nav class="rail__nav" aria-label="관리자 메뉴">${MENU.map((g, i) => seen(g) ? html`<a class="rail__g" href="#/${tileOf(g.items[0]).to}" data-g="${i}" aria-label="${g.label}">${ico(g.icon)}<b class="rail__lbl">${g.short || g.label}</b><span class="rail__tip">${g.label}</span></a>` : '')}</nav>
    <div class="rail__end"><a class="rail__g" href="../?view=customer" target="_blank" rel="noopener" aria-label="고객용 홈페이지 (새 탭)">${ico(EXT)}<b class="rail__lbl">고객 화면</b><span class="rail__tip">고객용 홈페이지</span></a>
      <button class="rail__g" type="button" id="fold" aria-label="하위 메뉴 접기" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM9 5v14M15 10l-2 2 2 2"/></svg><b class="rail__lbl" id="foldl">메뉴 접기</b><span class="rail__tip">하위 메뉴 접기</span></button></div>
  </div>
  <div class="pane" id="pane">
    <div class="pane__top"><p class="pane__brand"><span class="wordmark">PARTNERS</span><small>BUSINESS</small></p><h2 id="pgt"></h2></div>
    <div class="pane__tiles" id="ptiles"></div>
    <div class="pane__end">${end}</div>
  </div>
</aside>`;

const folded = () => document.body.classList.contains('side-fold');
export function bindSide() {
  const fb = $('#fold');
  const setFold = on => {
    document.body.classList.toggle('side-fold', on); fb.setAttribute('aria-pressed', on); const l = on ? '하위 메뉴 펼치기' : '하위 메뉴 접기';
    fb.setAttribute('aria-label', l); $('.rail__tip', fb).textContent = l; $('#foldl', fb).textContent = on ? '메뉴 열기' : '메뉴 접기';
    try { localStorage.setItem(FOLD_KEY, on ? '1' : '0'); } catch {}
  };
  let saved = false; try { saved = localStorage.getItem(FOLD_KEY) === '1'; } catch {}
  setFold(saved);
  fb.onclick = () => setFold(!folded());
  // v5.11 사용자: 메뉴를 누르면 항상 그 메뉴의 첫 화면부터. 지금 보는 주소와 같아도(화면 안에서 단계가 바뀐 경우) 처음 상태로 다시 연다
  $('#side').addEventListener('click', e => {
    const a = e.target.closest('a.rail__g[data-g], a.tile'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (a.getAttribute('href') === location.hash) { e.preventDefault(); dispatchEvent(new CustomEvent('admin:reenter')); }
  });
}
// 현재 화면의 그룹·타일을 표시하고 하위 메뉴 판을 그 그룹 타일로 다시 그린다
let lastG = -1;
export function markSide(r) {
  const gi = MENU.findIndex(m => m.label === r.group && seen(m)), g = MENU[gi];
  $$('.rail__g[data-g]').forEach(a => { const on = +a.dataset.g === gi; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (gi !== lastG) {
    lastG = gi; $('#pgt').textContent = g ? g.label : '';
    document.body.classList.toggle('side-home', g?.label === 'HOME'); // v4.90 PC: HOME은 하위 메뉴 판 없이 아이콘 바만
    // HOME은 하위 메뉴가 없으므로 다른 메뉴로 바로 가는 타일을 보여 준다
    const list = g?.label === 'HOME' ? MENU.filter(m => seen(m) && m !== g).map(m => ({ t: m.label, to: tileOf(m.items[0]).to, d: m.icon })) : g ? tiles(g).map(t => ({ ...t, d: SVG[t.i] ? t.i : ICON[t.i] || g.icon })) : [];
    set($('#ptiles'), html`${list.map(t => html`<a class="tile" href="#/${t.to}" data-t="${t.t}">${ico(t.d)}<span>${t.t}</span></a>`)}`);
  }
  $$('#ptiles .tile').forEach(a => { const on = a.dataset.t === r.tile; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
// 화면 위 탭: 같은 타일 안의 세부 화면(대표 전용은 대표에게만)
export function pageTabs(r) {
  const k = (r.kids || []).filter(x => !x[3]?.boss || isBoss());
  return k.length > 1 ? html`<nav class="ptabs" aria-label="${r.tile} 세부 화면">${k.map(x => x[1] === r.path ? html`<a href="#/${x[1]}" aria-current="page">${x[0]}</a>` : html`<a href="#/${x[1]}">${x[0]}</a>`)}</nav>` : '';
}
