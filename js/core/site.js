// 고객용 공통 틀: 상단 메뉴, 모바일 하단 바, 하단 정보, 관리자 전환 바
import { onBack } from './back.js';
import { $, $$, set, html, raw } from './util.js';
import { configured, demo, demoStore } from './firebase.js';
import * as api from './public-api.js';
import { SITE_MENU, menuOn, DEFAULT_HOME, fullName } from './model.js';
import { sellerRows, contactLinks } from './detail.js';
import { startTracking, adminHint } from './track.js';
import { cached, syncWish } from './member.js';

export const ROOT = new URL('../../', import.meta.url).href;
// 화면 사이 전환이 건너뛰어져도(지원 안 함, 너무 빠른 이동) 오류로 남지 않게 한다
for (const ev of ['pageswap', 'pagereveal']) addEventListener(ev, e => { const t = e.viewTransition; if (t) [t.ready, t.finished, t.updateCallbackDone].forEach(x => x?.catch(() => {})); });
export const to = p => ROOT + p;
/* 고객 화면은 두 번 탭·두 손가락으로 확대되지 않게 한다(사진 크게 보기 창은 자체 확대 기능이 있어 그대로).
   touch-action은 두 번 탭 확대를, gesture 막기는 iOS 사파리의 두 손가락 확대를 막는다(iOS는 viewport의 user-scalable을 무시) */
document.documentElement.style.touchAction = 'manipulation';
/* 메뉴 전환 효과(아이폰 홈 화면 앱 등 화면 전환 기능이 없는 브라우저에서도 보이게): 메뉴를 누르면 내용이 살짝 사라진 뒤 이동하고,
   새 화면은 내용이 은은하게 나타난다(pages.css). 이때는 브라우저 자체 전환은 건너뛰어 효과가 겹치지 않게 한다 */
{
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches; let leaving = false;
  document.addEventListener('click', e => {
    const a = e.target.closest?.('.tabbar a, #navLinks a'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target || calm()) return;
    const u = new URL(a.href, location.href); if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
    e.preventDefault(); leaving = true; document.documentElement.classList.add('is-leaving'); setTimeout(() => { location.href = u.href; }, 150);
  });
  addEventListener('pageswap', e => { if (leaving) e.viewTransition?.skipTransition(); });
  addEventListener('pageshow', () => { leaving = false; document.documentElement.classList.remove('is-leaving'); });
}
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => { if (!e.target.closest?.('.viewer')) e.preventDefault(); }, { passive: false });

/* 관심 차량, 비교 차량은 이 기기에만 저장한다 */
const store = name => {
  const key = demo ? 'demo-' + name : name; // 예시 차량이 실제 관심 목록에 섞이지 않게 한다
  // 예시 미리보기를 처음 열면 관심차량 3대를 담아 둔다(그중 1대는 담은 뒤 가격이 내렸다)
  if (demo && name === 'wish') try { if (localStorage.getItem(key) === null) { localStorage.setItem(key, '["demo0car05","demo0car01","demo0car00"]'); localStorage.setItem('demo-wish-meta', JSON.stringify({ demo0car05: { p: 4120, t: Date.now() - 12 * 864e5 }, demo0car01: { p: 4680, t: Date.now() - 5 * 864e5 }, demo0car00: { p: 4390, t: Date.now() - 2 * 864e5 } })); } } catch {}
  const read = () => { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]').filter(x => typeof x === 'string')); } catch { return new Set(); } };
  let s = read();
  const save = () => { try { localStorage.setItem(key, JSON.stringify([...s])); } catch {} };
  return { has: i => s.has(i), list: () => [...s], size: () => s.size, set: (i, on) => { on ? s.add(i) : s.delete(i); save(); }, reload: () => { s = read(); } };
};
export const wish = store('wish'), compare = store('compare');
/* 관심 등록 당시 가격·시각(p: 만원, t: ms), 희망 가격(want). 차량 번호별로 이 기기에만 둔다. 예전에 담은 차는 처음 볼 때 그때 가격으로 채운다 */
const MK = (demo ? 'demo-' : '') + 'wish-meta';
export const wishMeta = {
  all: () => { try { const o = JSON.parse(localStorage.getItem(MK) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } },
  save: o => { try { localStorage.setItem(MK, JSON.stringify(o)); } catch {} },
  put(id, x) { const o = this.all(); o[id] = { ...o[id], ...x }; this.save(o); },
};
// 관심 담기·빼기. 담을 때 그 순간의 가격을 함께 남겨 나중에 실제 가격 변동을 보여 준다
export const setWish = (id, on, v) => { wish.set(id, on); const o = wishMeta.all(); if (on) o[id] = { p: Number.isFinite(+v?.price) && v.price > 0 ? +v.price : null, t: Date.now(), n: v ? fullName(v) : '' }; else delete o[id]; wishMeta.save(o);
  // 로그인한 회원이면 계정에도 저장(휴대폰을 바꿔도 남게). 회원 기록이 없는 기기는 아무것도 하지 않는다
  syncWish(); };
export const drawWishCount = () => $$('[data-wishcount]').forEach(e => { e.textContent = wish.size(); e.hidden = !wish.size(); });

const I = {
  // 하단 메뉴 아이콘: 홈=집, 매물조회=돋보기, 관심차량=하트, 내 차 판매=맞바꿈 화살표, 문의=테슬라 T 로고 (사후관리는 구매 고객용이라 상단 메뉴에만)
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  buy: 'M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 1 1 0-13zM15.300 15.300L20 20',
  wish: 'M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.7c0 6.2-8.5 11.2-8.5 11.2z',
  sell: 'M4 8h15l-4-4M20 16H5l4 4',
  contact: 'M2.6 4.6C8.200 2.300 15.800 2.300 21.400 4.600L20.900 5.600C15.500 3.600 8.500 3.600 3.100 5.600ZM3.300 6.500C5.600 5.700 8.200 5.300 10.400 5.300L12 8.100 13.600 5.300C15.800 5.300 18.400 5.700 20.700 6.500 19.600 6.900 18.600 7.700 18 8.700 16.800 8.100 15.400 7.900 14.200 8L12 21.600 9.800 8C8.600 7.900 7.200 8.100 6 8.700 5.400 7.700 4.400 6.900 3.300 6.500Z',
};
const icon = k => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;
const brand = h => h.logoUrl ? html`<img src="${h.logoUrl}" alt="${h.brandName}">` : html`${h.brandName}`;
export const menuLabel = (m, h) => m.id === 'story' ? `${h.brandName} 이야기` : m.label;

// 회원 버튼. 상태는 이 기기에 남긴 값만 본다(매 화면 로그인 SDK를 받지 않게). 실제 회원 자료는 서버 규칙이 지킨다
const MI = {
  lock: '<rect x="4" y="10.500" width="16" height="10.500" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.300" r="1.100"/><path d="M12 16.400v1.600"/>',
  user: '<circle cx="12" cy="8" r="4.500"/><path d="M20 21a8 8 0 0 0-16 0"/>',
};
// 오너(구매 인증) = 금색 MY TESLA, 일반 회원 = 흰 MY PAGE(v4.10), 비회원 = MEMBERS
const memberBtn = page => { const c = cached(), v = c === 'verified', g = c === 'member'; return html`<a class="nav__member ${v ? 'is-verified' : g ? 'is-general' : ''}" href="${to('club/')}" ${page === 'club' ? raw('aria-current="page"') : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${raw(MI[v || g ? 'user' : 'lock'])}</svg><span>${v ? 'MY TESLA' : g ? 'MY PAGE' : 'MEMBERS'}</span></a>`; };
export const redrawMember = () => { const a = $('.nav__member'); if (a) a.outerHTML = String(memberBtn(document.body.dataset.page)); };

/* 헤더 왼쪽 뒤로 화살표(차량 상세와 같은 모양). 하단 탭 첫 화면(홈·매물조회·관심차량·상담문의·내 차 판매)에는 없다.
   화면 안에서 단계가 바뀌는 곳은 setNavBack(할 일)로 바꾸고, null이면 숨긴다 */
const TAB_ROOTS = ['home', 'buy', 'contact', 'sell'];
// 사이트 안에서 왔으면 온 곳으로, 바로 들어왔으면 홈으로(앱 밖으로 나가지 않게)
export const navLeave = () => {
  let inner = false; try { const r = new URL(document.referrer); inner = r.origin === location.origin && r.pathname.startsWith(new URL(ROOT).pathname) && r.href !== location.href; } catch {}
  if (inner && history.length > 1) history.back(); else location.href = ROOT;
};
let navBackFn;
export function setNavBack(fn) { navBackFn = fn || null; const b = $('.nav__back'); if (b) b.hidden = !navBackFn; }
const backIcon = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8"/></svg>`;

let navScroll = null;
function drawNav(page, h) {
  const nav = $('#nav'); if (!nav) return;
  // 사후관리는 회원(구매 고객) 전용이라 목록 대신 오른쪽 위 MEMBERS 버튼으로 연다
  const items = SITE_MENU.filter(m => menuOn(h, m.id) && m.id !== 'care');
  if (navBackFn === undefined) navBackFn = TAB_ROOTS.includes(page) ? null : navLeave;
  const mark = html`<a class="wordmark" href="${ROOT}" data-brand>${brand(h)}</a>`;
  set(nav, html`${page === 'home' ? mark : html`<div class="nav__start"><button type="button" class="nav__back" aria-label="뒤로 가기" ${navBackFn ? '' : raw('hidden')}>${backIcon}</button>${mark}</div>`}
    <nav class="nav__links" id="navLinks" aria-label="주요 메뉴">${items.map(m => html`<a href="${to(m.path)}" ${m.id === page ? html`aria-current="page"` : ''}>${menuLabel(m, h)}</a>`)}<button type="button" class="nav__info nav__ins" data-ins-open hidden>앱 설치 방법</button><button type="button" class="nav__info" data-info>사업자 정보</button></nav>
    <div class="nav__end">${memberBtn(page)}<a class="nav__wish" href="${to('cars/?wish=1')}">관심 <b data-wishcount hidden>0</b></a><button class="nav__menu" id="menuBtn" type="button" aria-expanded="false" aria-controls="navLinks" aria-label="메뉴 열기"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="mb1" d="M4 8.500h16"/><path class="mb2" d="M10 15.500h10"/></svg><span>메뉴</span></button></div>`);
  const bb = $('.nav__back', nav); if (bb) bb.onclick = () => navBackFn?.();
  const btn = $('#menuBtn');
  let menuRel = null; // 열린 메뉴는 휴대폰 뒤로 버튼으로 닫힌다
  const open = o => { if (o && !menuRel) menuRel = onBack(() => { menuRel = null; open(false); }); else if (!o && menuRel) { menuRel(); menuRel = null; } nav.classList.toggle('is-open', o); btn.setAttribute('aria-expanded', o); btn.setAttribute('aria-label', o ? '메뉴 닫기' : '메뉴 열기'); $('span', btn).textContent = o ? '닫기' : '메뉴'; document.body.style.overflow = o ? 'hidden' : ''; };
  btn.onclick = () => open(!nav.classList.contains('is-open'));
  $('#navLinks').onclick = e => { if (e.target.closest('a,[data-info],[data-ins-open]')) open(false); };
  nav.onkeydown = e => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { open(false); btn.focus(); } };
  matchMedia('(min-width:981px)').onchange = e => { if (e.matches) open(false); };
  if (navScroll) removeEventListener('scroll', navScroll);
  navScroll = () => nav.classList.toggle('is-solid', page !== 'home' || scrollY > 40);
  addEventListener('scroll', navScroll, { passive: true }); navScroll();
}
/* 하단 메뉴: 홈·매물조회·문의·관심차량·내 차 팔기. 화면 HTML에 미리 넣어 두어 화면을 옮길 때 사라졌다 나타나지 않게 한다 */
// 가운데(3번째)는 상담문의: 가장 눈에 띄는 큰 원 버튼
const TABS = [['home', '홈', ''], ['buy', '매물조회', 'cars/'], ['contact', '상담문의', 'contact/'], ['wish', '관심차량', 'cars/?wish=1'], ['sell', '내 차 판매', 'sell/']];
export function tabCurrent(k) { $$('.tabbar a').forEach(a => a.classList.contains('tabbar__' + k) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); }
function drawTabbar(page) {
  const cur = page === 'buy' && new URLSearchParams(location.search).get('wish') === '1' ? 'wish' : page === 'chat' ? 'contact' : page;
  let el = $('.tabbar');
  if (!el) {
    el = document.createElement('nav'); el.className = 'tabbar'; el.setAttribute('aria-label', '빠른 메뉴');
    set(el, html`${TABS.map(([k, l, p]) => html`<a href="${to(p)}" class="tabbar__${k}">${icon(k)}<span>${l}</span>${k === 'wish' ? html`<b data-wishcount hidden>0</b>` : ''}</a>`)}`);
    document.body.append(el); document.body.classList.add('has-tabbar');
  }
  tabCurrent(cur);
  // 대표 답장이 와 있으면 가운데 상담문의 버튼에 표시(v4.59). 채팅을 연 적 있는 기기만 확인한다
  if (page !== 'chat') { let has = false; try { has = !!localStorage.getItem('pc.chat'); } catch { /* */ }
    if (has) import('./chat.js').then(C => C.replyWaiting()).then(on => { const a = $('.tabbar__contact', el); if (!a) return; a.classList.toggle('has-reply', on); on ? a.setAttribute('aria-label', '상담문의, 대표 답장 도착') : a.removeAttribute('aria-label'); }).catch(() => {}); }
  // 누르는 즉시 선택 모양으로 바꿔 반응이 바로 보이게 한다
  // 지금 보고 있는 화면을 다시 누르면 새로 불러오지 않고 맨 위로만 올린다(다시 그리며 버벅이지 않게)
  el.onclick = e => {
    const a = e.target.closest('a'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (a.href.split('#')[0] === location.href.split('#')[0]) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    tabCurrent(a.className.replace('tabbar__', ''));
  };
  // 하단 메뉴 화면을 미리 받아 두어 바로 열리게 한다(지원 브라우저만)
  if (HTMLScriptElement.supports?.('speculationrules') && !$('#tabPrefetch')) {
    const r = document.createElement('script'); r.type = 'speculationrules'; r.id = 'tabPrefetch';
    r.textContent = JSON.stringify({ prefetch: [{ urls: TABS.map(([, , p]) => to(p)), eagerness: 'eager' }] });
    document.head.append(r);
  }
}
function drawFoot(h, d, page) {
  const el = $('#contact'); if (!el) return;
  const c = contactLinks(d, h), row = (k, v) => v ? html`<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
  set(el, html`<div class="foot__top"><p class="wordmark" data-brand>${brand(h)}</p>
    <dl class="rows" id="footRows">${d?.phone ? row('상담 전화', c.tel ? html`<a href="${c.tel}">${d.phone}</a>` : d.phone) : ''}${row('상담 시간', d?.hours)}${row('전시장', d?.address)}${sellerRows(d)}</dl></div>
    ${page === 'contact' ? '' : html`<p class="foot__app"><button type="button" class="link" id="insLink">앱 설치 방법</button></p>`}
    <p class="foot__app"><a class="link" href="${to('privacy/')}">개인정보 처리방침</a></p>
    <p class="fine">${h.brandName}는 독립적인 중고차 판매 서비스이며 Tesla, Inc. 및 그 계열사와 제휴 관계가 없습니다. Tesla, Model 3, Model Y, Model S, Model X는 Tesla, Inc.의 상표입니다.</p>`);
  homeFoot(el);
}
/* 하단 정보는 모든 화면에서 시트로 둔다(목록 끝을 길게 차지하지 않게). 하단 정보(상사·종사원, 상표 안내, 앱 설치 방법)는 메뉴(모바일)나 왼쪽 아래 '사업자 정보'(PC)로 여는 아래 시트에 둔다 */
function homeFoot(el) {
  el.classList.add('foot--sheet'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '사업자 정보');
  if (!$('.foot__x', el)) { const x = document.createElement('button'); x.type = 'button'; x.className = 'foot__x'; x.textContent = '닫기'; el.prepend(x); }
  if (!$('.foot__pc')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'foot__pc'; b.dataset.info = ''; b.textContent = '사업자 정보'; document.body.append(b); }
  let rel = null; // 휴대폰 뒤로 버튼으로 닫힌다
  const show = o => { if (o && !rel) rel = onBack(() => { rel = null; show(false); }); else if (!o && rel) { rel(); rel = null; } el.classList.toggle('is-open', o); if (o) $('.foot__x', el).focus({ preventScroll: true }); };
  document.addEventListener('click', e => {
    if (e.target.closest('[data-info]')) { e.preventDefault(); show(true); }
    else if (e.target.closest('.foot__x') || (el.classList.contains('is-open') && !e.target.closest('#contact'))) show(false);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
}
// 관리자에게만 보이는 전환 바. 이 기기에서 관리자 로그인을 한 적이 있을 때만 확인하며, 서버가 관리자로 인정해야 표시된다
export async function adminBar() {
  if (demo) { if (window.parent === window) try { const [m, device] = await Promise.all([demoStore(), import('./device-view.js')]); m.bar(device); } catch (e) { console.error(e); } return; }
  if (!configured || window.parent !== window || !adminHint()) return;
  try {
    const [admin, device] = await Promise.all([import('../../admin/js/api.js'), import('./device-view.js')]);
    admin.watchUser(u => {
      $('.adminbar')?.remove(); document.body.classList.remove('has-adminbar'); device.closeMobile();
      if (!u || u.denied || u.error) return;
      // 고객 화면을 보는 동안에는 HOME에서 관리자 화면으로 자동 이동하지 않는다
      try { sessionStorage.setItem('partners-view', 'customer'); } catch {}
      const el = document.createElement('div'); el.className = 'adminbar';
      set(el, html`<span>관리자로 보는 중 <a class="link" href="${ROOT}?view=customer&demo=1">예시 보기</a></span><div class="switch" role="group" aria-label="화면 전환"><a href="${ROOT}?view=customer" aria-current="true">고객용</a><a href="${to('admin/')}">관리용</a></div>`);
      document.body.prepend(el); document.body.classList.add('has-adminbar');
      device.deviceSwitch(el);
    });
  } catch (e) { console.error(e); }
}
// 모든 고객 화면의 시작점
/* PARTNERS 앱(PWA): 홈 화면에 설치할 수 있게 서비스 워커를 등록한다. 관리자 미리보기 프레임 안에서는 하지 않는다 */
function registerApp() {
  if (!('serviceWorker' in navigator) || window.parent !== window || !isSecureContext) return;
  // 첫 방문에 이미 받은 화면 부품을 앱 저장소에 넣어 두어 다음 메뉴부터 바로 열리게 한다
  const warm = () => navigator.serviceWorker.ready.then(r => r.active?.postMessage({ type: 'warm', urls: performance.getEntriesByType('resource').map(x => x.name).filter(u => u.startsWith(location.origin)) })).catch(() => {});
  const go = () => navigator.serviceWorker.register(to('sw.js'), { scope: to('') || './' }).then(warm, e => console.error(e));
  if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
}
export async function boot(page) {
  registerApp();
  const safe = (p, d) => p.catch(e => { console.error(e); return d; });
  const ready = configured ? Promise.all([safe(api.getHome(), { ...DEFAULT_HOME }), safe(api.getDealer(), null)]) : Promise.resolve([{ ...DEFAULT_HOME }, null]);
  const draw = h => drawNav(page, h);
  drawTabbar(page);
  draw(DEFAULT_HOME); drawWishCount(); adminBar();
  if (!configured) { const b = document.createElement('p'); b.className = 'beta'; b.textContent = '판매 준비 중입니다.'; document.body.prepend(b); document.body.classList.add('has-beta'); }
  const [home, dealer] = await ready;
  // 기본 화면과 다를 때만 다시 그린다
  if (Object.keys(home.menus || {}).length || home.logoUrl || home.brandName !== DEFAULT_HOME.brandName) draw(home);
  drawFoot(home, dealer, page); drawWishCount(); startTracking(home, page);
  // 상담문의 첫 화면에 쓰는 대표 프로필을 한가할 때 미리 받아 둔다(이 기기에 없을 때만 1번). 탭을 누르면 '불러오는' 대기 없이 바로 열린다(v4.31)
  if (configured && page !== 'contact') { let has = true; try { has = !!localStorage.getItem('partners-c:rep'); } catch { /* */ }
    if (!has) (window.requestIdleCallback || setTimeout)(() => api.getRepresentativeProfile().catch(() => {}), { timeout: 4000 }); }
  // 앱 설치 안내: 상세·리포트(구매 바를 가리지 않게)에서는 저절로 띄우지 않는다. '앱 설치 방법'으로는 어디서든 연다
  import('./install.js').then(m => { if (!['car', 'report'].includes(page)) m.autoInstall(); const l = $('#insLink'); if (!m.phone) l?.closest('.foot__app')?.setAttribute('hidden', ''); const mi = $('[data-ins-open]'); if (mi && m.phone) { mi.hidden = false; mi.onclick = () => m.showInstall(true); } l?.addEventListener('click', () => m.showInstall(true)); }).catch(e => console.error(e));
  return { home, dealer };
}
export const ctaButtons = (d, h, words = ['전화 상담', '카카오톡 상담']) => {
  const c = contactLinks(d, h);
  return html`${c.kakao ? html`<a class="btn btn--light" href="${c.kakao}" target="_blank" rel="noopener">${words[1]}</a>` : ''}${c.tel ? html`<a class="btn btn--line" href="${c.tel}">${words[0]}</a>` : ''}`;
};
export const noContact = (d, h) => { const c = contactLinks(d, h); return !c.tel && !c.kakao; };
