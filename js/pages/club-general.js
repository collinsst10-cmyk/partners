// 일반 회원 앱(v4.61, 사용자 결정): 오너 MY TESLA처럼 회원 전용 하단 메뉴 5칸 — 매물조회 · 내 차 판매 · 테슬라 뉴스 · MY PAGE · 오너 인증.
// 매물조회·내 차 판매는 고객 화면으로 나가고, 나머지 셋은 이 안에서 한 화면씩. 설정(계정·알림·사업자 정보·개인정보·앱 설치·로그아웃·탈퇴)은 MY PAGE 톱니.
// 관심차량은 이 기기 목록(계정과 동기화됨)에 지금 매물 가격을 붙여 보여 준다. 실제 가격 변동만 표시한다.
import { $, $$, set, html, raw, num, man, km } from '../core/util.js';
import * as api from '../core/public-api.js';
import { fullName } from '../core/model.js';
import { wish, wishMeta, to } from '../core/site.js';
import { I } from './club.js';
import { SHOW } from '../core/show.js';

const OWNER_IMG = 'assets/lineup/owners-card.webp';
const tel = p => String(p || '').replace(/^\+?82/, '0').replace(/^(01\d)(\d{3,4})(\d{4})$/, '$1-$2-$3');
const rd = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const ic = d => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
const G = {
  search: ic('<path d="M10.500 4a6.500 6.500 0 1 1 0 13a6.500 6.500 0 1 1 0-13zM15.300 15.300L20 20"/>'),
  news: ic('<path d="M5 4.500h11v15H6.500A1.500 1.500 0 0 1 5 18zM16 8.500h3v9.500a1.500 1.500 0 0 1-3 0M8 8h5M8 11.500h5M8 15h3"/>'),
  badge: ic('<path d="M12 3l7 3v5.500c0 4.300-3 7.800-7 9.500-4-1.700-7-5.200-7-9.500V6z"/><path d="M8.800 12.200l2.200 2.200 4.300-4.600"/>'),
};
// [주소, 이름, 아이콘, 밖으로 나가는 주소]
const TABS = [['cars', '매물조회', G.search, 'cars/'], ['sell', '내 차 판매', I.swap, 'sell/'], ['news', '테슬라 뉴스', G.news], ['', 'MY PAGE', I.user], ['owners', '오너 인증', G.badge]];

export default async function general(root, { st, verify, dev }) {
  const wait = st.state === 'pending'; let cars = null, failed = false;
  document.documentElement.classList.add('club-member');
  let nav = $('.mnav'); if (!nav) { nav = document.createElement('nav'); nav.className = 'mnav'; nav.setAttribute('aria-label', '회원 메뉴'); document.body.append(nav); }
  set(nav, html`${TABS.map(([k, t, i, out]) => html`<a href="${out ? to(out) : `#/${k}`}" data-tab="${k}">${i}<span>${t}</span></a>`)}`);

  // 머리줄: 첫 화면은 왼쪽 위 'PARTNERS 홈' 버튼(오너 화면과 같은 모양), 하위 화면은 뒤로 화살표. MY PAGE 오른쪽 = 설정 톱니
  const top = (title, back, gear) => html`<header class="mtop">${back ? html`<a class="mtop__b" href="${back}" aria-label="뒤로">${I.back}</a><h1 class="mtop__t">${title}</h1>`
    : html`<a class="mtop__home" href="${to('')}" aria-label="PARTNERS 홈으로">${I.house}<b>PARTNERS</b><span>홈</span></a>`}
    <span class="mtop__end">${gear ? html`<a class="mtop__i" href="#/settings" aria-label="설정">${I.gear}</a>` : html`<i class="mtop__i" aria-hidden="true"></i>`}</span></header>`;
  const stage = pages => html`<div class="mstage">${pages.filter(Boolean).map(([id, h]) => html`<section class="mpg" ${id ? raw(`id="${id}"`) : ''}>${h}</section>`)}</div>`;
  const empty = t => html`<p class="mempty">${t}</p>`;

  /* MY PAGE: 인사 → 관심차량(화면 높이만큼 최대 5대, CSS가 넘치는 줄을 숨김) → 입고·가격 알림 */
  function myPage() {
    wish.reload(); // 로그인 때 계정 목록을 이 기기에 합쳤을 수 있다
    const ids = wish.list().slice().reverse(), meta = wishMeta.all(), by = new Map((cars || []).map(v => [v.id, v]));
    const rows = ids.map(id => ({ id, v: by.get(id), m: meta[id] || {} }));
    const drops = rows.filter(r => r.v && r.m.p > 0 && r.v.price < r.m.p).length;
    const want = rd('stock-want') || [], al = rd('wish-alert') || {};
    const row = r => {
      const v = r.v, down = v && r.m.p > 0 && v.price < r.m.p ? r.m.p - v.price : 0, img = v ? api.coverOf(v) : '';
      return html`<li><a class="cg__car" href="${to(v ? `car/?id=${r.id}` : 'cars/?wish=1')}">
        <span class="cg__th">${img ? html`<img src="${img}" alt="" loading="lazy" width="96" height="64">` : ''}</span>
        <span class="cg__nm"><b>${v ? fullName(v) : r.m.n || '판매가 끝난 차량'}</b><small>${v ? [v.year ? `${v.year}년` : '', v.km != null ? km(v.km) : ''].filter(Boolean).join(' · ') : '목록에서 내려갔어요'}</small></span>
        ${v ? html`<span class="cg__pr">${man(v.price)}${down ? html`<i>${num(down)}만원 ↓</i>` : ''}</span>` : ''}</a></li>`;
    };
    return html`${top('', '', true)}${stage([['', html`<div class="cg__my">
      <header class="cg__hi"><p class="club__en">MY PAGE</p><h1 class="cg__h">회원님, 반가워요</h1><p class="cg__sub">${drops ? `관심차량 ${drops}대의 가격이 내렸어요` : rows.length ? '관심 두신 차를 지켜보고 있어요' : '마음에 드는 차를 담아 두면 여기서 지켜봐요'}</p></header>
      <div class="cg__sec"><b>관심차량 ${rows.length}</b><a href="${to('cars/?wish=1')}">전체 보기${I.next}</a></div>
      ${rows.length ? html`<ul class="cg__list">${rows.slice(0, 5).map(row)}</ul>`
        : html`<a class="cg__empty" href="${to('cars/')}">${failed ? '차량 정보를 불러오지 못했어요' : '아직 담은 차가 없어요'}<span>매물 보러 가기${I.next}</span></a>`}
      <div class="cg__tiles">
        <a href="${to('cars/')}"><small>입고 알림</small><b>${want.length ? want.join(' · ') : '신청 없음'}</b></a>
        ${SHOW.want ? html`<a href="${to('cars/?wish=1')}"><small>가격 알림</small><b>${al.on ? '받는 중' : '꺼짐'}</b></a>` : ''}
      </div></div>`]])}`;
  }

  /* 오너 인증: OWNERS CLUB 소개 카드가 한 화면을 채우고, 아래 금색 버튼으로 인증 요청(#verify) */
  const owners = () => html`${top('', '', false)}${stage([['', html`<section class="cg__oc cg__oc--full" style="--oc:url('${to(OWNER_IMG)}')">
    <p class="cg__k">OWNERS CLUB</p><h2>구매 이후에도, 함께.</h2>
    <ul class="cg__bn"><li>${I.wrench}전용 케어</li><li>${I.gift}오너 혜택</li><li>${I.talk}전용 상담</li></ul>
    <div class="cg__go">${wait ? html`<small>판매 기록을 확인하고 있어요</small><button type="button" class="cg__btn cg__btn--line" data-verify>정보 수정</button>`
      : html`<small>PARTNERS에서 구매하셨나요?</small><button type="button" class="cg__btn" data-verify>오너 인증 요청</button>`}</div></section>`]])}`;

  /* 설정: 흩어져 있던 바닥 링크를 한곳에(오너 설정 화면과 같은 모양). 계정 → 알림 → PARTNERS → 로그아웃·탈퇴(작게) */
  async function settings() {
    const want = rd('stock-want') || [], al = rd('wish-alert') || {}, ph = tel(st.user?.phone);
    const ins = await import('../core/install.js').then(m => m.phone && m).catch(() => null);
    const go = (h, t, v = '') => html`<li><a href="${h}"><span><b>${t}</b></span>${v ? html`<em class="cg__v">${v}</em>` : ''}${I.next}</a></li>`;
    return html`${top('설정', '#/')}${stage([['', html`<div class="cg__set">
      ${ph ? html`<p class="mgl">계정</p><ul class="mlist"><li><div class="mkv"><b>로그인</b><em>휴대전화 ${ph}</em></div></li></ul>` : ''}
      <p class="mgl">알림</p><ul class="mlist">${go(to('cars/'), '입고 알림', want.length ? want.join(' · ') : '신청 없음')}${SHOW.want ? go(to('cars/?wish=1'), '가격 알림', al.on ? '받는 중' : '꺼짐') : ''}</ul>
      <p class="mgl">PARTNERS</p><ul class="mlist">${ins ? html`<li><button type="button" data-ins><span><b>앱 설치 방법</b></span>${I.next}</button></li>` : ''}<li><button type="button" data-info><span><b>사업자 정보</b></span>${I.next}</button></li>${go(to('privacy/'), '개인정보 처리방침')}</ul>
      <div class="mouts"><button type="button" class="mout" data-out>로그아웃</button><button type="button" class="mout mout--leave" data-leave>회원 탈퇴</button></div></div>`]])}`;
  }

  async function news(box) {
    const N = await import('./club-news.js');
    set(box, await N.default({ top: t => top(t, ''), stage, empty, I })); N.wire(box);
  }

  /* 화면 이동: #/ MY PAGE · #/news · #/owners · #/settings. 오너 인증 요청(#verify) 화면이 떠 있으면 손대지 않는다 */
  async function route() {
    if (location.hash && !location.hash.startsWith('#/')) return;
    if (root.firstElementChild && !root.querySelector(':scope>.mview[data-g]')) return;
    const k = location.hash.replace(/^#\/?/, '').split('/')[0];
    const tab = ['news', 'owners', 'settings'].includes(k) ? k : '';
    $$('a', nav).forEach(a => a.dataset.tab === (tab === 'settings' ? '' : tab) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    const box = document.createElement('div'); box.className = 'mview is-in'; box.dataset.g = '';
    set(root, ''); root.append(box); scrollTo(0, 0);
    try { if (tab === 'news') await news(box); else set(box, tab === 'owners' ? owners() : tab === 'settings' ? await settings() : myPage()); }
    catch (e) { console.error(e); set(box, html`${top('', '', true)}${empty('불러오지 못했어요. 잠시 후 다시 시도해 주세요.')}`); }
    dev?.(); // 개발자 보기(일반·오너) 전환을 머리줄에 다시 붙인다
    requestAnimationFrame(() => box.classList.remove('is-in'));
  }
  if (root._gc) removeEventListener('hashchange', root._gc);
  root._gc = route; addEventListener('hashchange', route);

  root.onclick = e => {
    if (e.target.closest('[data-verify]')) return verify();
    if (e.target.closest('[data-ins]')) return import('../core/install.js').then(m => m.showInstall(true));
    const d = e.target.closest('[data-down]'); if (d) d.closest('.mpg')?.nextElementSibling?.scrollIntoView({ behavior: 'smooth' });
  };
  set(root, ''); // 첫 그리기는 route가 맡는다(로딩 화면을 비우고)
  await route();
  // 사진·가격 없이 먼저 그리고, 매물 정보가 오면 MY PAGE만 다시 그린다
  try { cars = await api.getListed(); } catch (e) { console.error(e); failed = true; }
  if (!location.hash.replace(/^#\/?/, '')) route();
}
