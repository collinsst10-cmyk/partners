// 관리자 전환 바의 PC·모바일 화면 전환. 관리자로 확인된 뒤에만 불러오므로 고객은 내려받지 않는다.
import { $, $$, set, html } from './util.js';
import { demo } from './demo-flag.js';

const CSS = `
.devsw{display:flex;margin-left:auto;padding:3px;border-radius:7px;background:rgba(255,255,255,.14)}
.devsw button{padding:4px 14px;border:0;border-radius:5px;background:none;color:inherit;font:inherit;line-height:24px;white-space:nowrap;cursor:pointer}
.devsw [aria-pressed=true]{background:#fff;color:#14203a;font-weight:600}
.mpv{position:fixed;inset:44px 0 0;z-index:29;display:grid;place-items:center;padding:16px;background:#e9edf3}
.mpv__dv{overflow:hidden;box-sizing:border-box;border:9px solid #1b1d21;border-radius:34px;background:#101113}
.mpv iframe{display:block;width:390px;border:0;max-width:none;transform-origin:0 0;background:#101113}
.is-mpv,.is-mpv body{overflow:hidden}
.is-mpv .adminbar{position:fixed;inset:0 0 auto;z-index:30}
.is-mpv body>:not(.adminbar,.mpv){visibility:hidden}
@media(max-width:860px){.devsw{display:none}}`;

const W = 390, B = 9;
let ro = null;
export function closeMobile() {
  ro?.disconnect(); ro = null; $('.mpv')?.remove(); document.documentElement.classList.remove('is-mpv');
}
function openMobile() {
  const u = new URL(location.href); u.searchParams.delete('view'); u.searchParams.set('pv', '1'); if (demo) u.searchParams.set('demo', '1');
  const el = document.createElement('div'); el.className = 'mpv';
  set(el, html`<div class="mpv__dv"><iframe title="모바일 화면 미리보기" src="${u.href}"></iframe></div>`);
  document.body.append(el); document.documentElement.classList.add('is-mpv');
  const dv = $('.mpv__dv', el), fr = $('iframe', el);
  const fit = () => {
    const ch = el.clientHeight - 32 - B * 2, h = Math.min(844, Math.max(640, ch)), k = Math.min(1, ch / h);
    dv.style.cssText = `width:${W * k + B * 2}px;height:${h * k + B * 2}px`;
    fr.style.height = `${h}px`; fr.style.transform = `scale(${k})`;
  };
  // 실제 휴대폰처럼 스크롤 막대가 너비를 차지하지 않게 한다
  fr.addEventListener('load', () => { try { fr.contentDocument.documentElement.style.scrollbarWidth = 'none'; } catch {} });
  ro = new ResizeObserver(fit); ro.observe(el); fit();
}
// 모바일 화면에서 다른 페이지로 옮겨 갔으면 PC 화면도 그 페이지로 맞춘다
function backToPc() {
  let next = '';
  try {
    const u = new URL($('.mpv iframe').contentWindow.location.href); u.searchParams.delete('pv'); u.searchParams.delete('demo');
    if (u.origin === location.origin && (u.pathname !== location.pathname || u.searchParams.get('id') !== new URLSearchParams(location.search).get('id'))) next = u.href;
  } catch {}
  if (next) location.href = next; else closeMobile();
}
export function deviceSwitch(bar) {
  if (!$('#devcss')) { const s = document.createElement('style'); s.id = 'devcss'; s.textContent = CSS; document.head.append(s); }
  closeMobile();
  const sw = document.createElement('div'); sw.className = 'devsw'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', '화면 크기');
  set(sw, html`<button type="button" data-dv="pc" aria-pressed="true">PC 화면</button><button type="button" data-dv="phone" aria-pressed="false">모바일 화면</button>`);
  const pick = m => {
    if ((m === 'phone') === !!$('.mpv')) return;
    $$('button', sw).forEach(b => b.setAttribute('aria-pressed', b.dataset.dv === m));
    m === 'phone' ? openMobile() : backToPc();
  };
  $$('button', sw).forEach(b => { b.onclick = () => pick(b.dataset.dv); });
  // 창을 휴대폰 너비로 줄이면 전환 버튼이 사라지므로 원래 화면으로 돌린다
  matchMedia('(max-width:860px)').onchange = e => { if (e.matches) pick('pc'); };
  $('.switch', bar).before(sw);
}
