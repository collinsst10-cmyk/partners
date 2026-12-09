// PARTNERS CLUB: 비회원은 소개·로그인, 로그인했지만 인증 전이면 구매 고객 인증 안내, 구매 인증 회원은 MY TESLA.
// 회원 자료(members/{uid})는 본인과 관리자만 읽는다(firestore.rules). 확정되지 않은 혜택·서비스는 보여주지 않는다.
import { $, set, html, raw, toast } from '../core/util.js';
import * as M from '../core/member.js';
import { redrawMember, to } from '../core/site.js';
import { demo } from '../core/firebase.js';

const svg = d => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
const I = {
  lock: svg('<rect x="4" y="10.500" width="16" height="10.500" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.300" r="1.100"/>'),
  car: svg('<path d="M5 17h14v-4l-2-5H7l-2 5zM5 13h14M7.500 17v2M16.500 17v2"/><circle cx="8" cy="14.500" r=".6"/><circle cx="16" cy="14.500" r=".6"/>'),
  shield: svg('<path d="M12 3l7 3v5c0 4.500-3 8.200-7 10-4-1.800-7-5.500-7-10V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>'),
  doc: svg('<path d="M7 3h7l4 4v14H7zM14 3v4h4M9.500 12h6M9.500 16h6"/>'),
  check: svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>'),
  out: svg('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'),
};
// MY TESLA 메뉴 구조. 확정·구현된 항목(ready)만 보인다. 나머지는 서비스가 정해지면 ready 와 주소만 채운다
const CLUB_MENU = [
  { k: 'car', t: '내 차량', ready: false },
  { k: 'care', t: '차량 관리', ready: true, href: 'care/', icon: 'shield' },
  { k: 'tire', t: '타이어', ready: false },
  { k: 'battery', t: '배터리', ready: false },
  { k: 'docs', t: '내 차량 서류', ready: false },
  { k: 'perks', t: '회원 혜택', ready: false },
  { k: 'talk', t: '전용 상담', ready: false },
  { k: 'value', t: '내 차 시세', ready: false },
  { k: 'switch', t: '차량 교체·재구매', ready: false },
  { k: 'refer', t: '지인 추천', ready: false },
];
const LINEUP = { 'Model S': 'model-s', 'Model 3': 'model-3', 'Model X': 'model-x', 'Model Y': 'model-y' };
const carImg = c => c.img || (LINEUP[c.model] ? to(`assets/lineup/${LINEUP[c.model]}.webp?v=2`) : '');
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6);

export default async function (root, { home }) {
  document.documentElement.classList.add('club-on');
  let st = { state: 'guest' }, mode = 'login';
  const show = h => { set(root, html`<section class="club is-in">${h}<button type="button" class="infolink" data-info>사업자 정보 · 앱 설치 방법</button></section>`); requestAnimationFrame(() => $('.club', root)?.classList.remove('is-in')); };
  const load = async () => { try { st = await M.current(); } catch (e) { console.error(e); st = { state: 'guest', fail: true }; } redrawMember(); draw(); };

  function draw() {
    if (st.state === 'verified') return myTesla();
    if (st.state === 'guest') return intro();
    return verify();
  }

  /* 비회원: 소개와 로그인 */
  function intro() {
    const perks = lines(home.clubBenefits);
    show(html`<div class="club__hero"><img src="${to('assets/lineup/model-y.webp?v=2')}" alt="" width="480" height="360"></div>
      <p class="club__en">PARTNERS CLUB</p><h1 class="club__h">구매 이후에도 함께합니다.</h1>
      ${perks.length ? html`<ul class="club__perks">${perks.map(p => html`<li>${I.check}<span>${p}</span></li>`)}</ul>` : ''}
      <ol class="club__flow" aria-label="이용 순서"><li>${I.lock}<span>로그인</span></li><li>${I.doc}<span>구매 인증</span></li><li>${I.car}<span>MY TESLA</span></li></ol>
      ${demo ? html`<p class="club__note">예시 미리보기에서는 로그인할 수 없습니다.</p>` : html`<form class="club__form" novalidate>
        <div class="club__seg" role="tablist"><button type="button" role="tab" data-mode="login" aria-selected="${mode === 'login'}">로그인</button><button type="button" role="tab" data-mode="join" aria-selected="${mode === 'join'}">회원 가입</button></div>
        <label class="club__in"><span>이메일</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="club__in"><span>비밀번호</span><input name="pw" type="password" autocomplete="${mode === 'join' ? 'new-password' : 'current-password'}" minlength="6" required placeholder="${mode === 'join' ? '6자 이상' : ''}"></label>
        <p class="club__err" role="alert"></p>
        <button class="club__go">${mode === 'join' ? '가입하고 구매 인증하기' : '로그인'}</button>
        ${mode === 'login' ? html`<button type="button" class="club__link" data-reset>비밀번호를 잊으셨나요?</button>` : html`<p class="club__note">가입 후 구매 고객 인증을 요청하면, 판매 기록을 확인해 승인합니다.</p>`}
      </form>`}`);
    const f = $('.club__form', root); if (!f) return;
    f.onsubmit = async e => {
      e.preventDefault(); const err = $('.club__err', f), email = f.email.value.trim(), pw = f.pw.value;
      if (!email || pw.length < 6) { err.textContent = '이메일과 6자 이상 비밀번호를 입력해 주세요.'; return; }
      const b = $('.club__go', f); b.disabled = true;
      try { await (mode === 'join' ? M.signUp(email, pw) : M.signIn(email, pw)); await load(); }
      catch (x) { err.textContent = M.errText(x); b.disabled = false; }
    };
  }

  /* 로그인했지만 인증 전: 구매 고객 인증 요청, 승인 대기 */
  function verify() {
    const d = st.doc || {}, wait = st.state === 'pending';
    show(html`<p class="club__en">PARTNERS CLUB</p><h1 class="club__h">${wait ? '확인하고 있습니다' : '구매 고객 인증'}</h1>
      <p class="club__sub">${wait ? '판매 기록을 확인한 뒤 승인하면 MY TESLA가 열립니다.' : 'PARTNERS에서 차량을 구매하신 분만 이용할 수 있습니다.'}</p>
      <ol class="club__flow"><li class="is-done">${I.check}<span>로그인</span></li><li class="${wait ? 'is-now' : ''}">${I.doc}<span>${wait ? '승인 대기' : '구매 인증'}</span></li><li>${I.car}<span>MY TESLA</span></li></ol>
      <form class="club__form" novalidate>
        <label class="club__in"><span>구매자 이름</span><input name="name" maxlength="40" autocomplete="name" value="${d.name || ''}" required></label>
        <label class="club__in"><span>구매 때 남긴 연락처</span><input name="phone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" value="${d.phone || ''}" placeholder="010-0000-0000" required></label>
        <label class="club__in"><span>차량 번호 <small>선택</small></span><input name="note" maxlength="40" value="${d.note || ''}" placeholder="예: 12가 3456"></label>
        <p class="club__err" role="alert"></p>
        <button class="club__go">${wait ? '정보 고쳐 다시 요청' : '구매 인증 요청'}</button>
      </form>
      <button type="button" class="club__link club__out" data-out>${I.out}<span>로그아웃 · ${st.user?.email || ''}</span></button>`);
    const f = $('.club__form', root);
    f.onsubmit = async e => {
      e.preventDefault(); const err = $('.club__err', f), name = f.name.value.trim(), phone = f.phone.value.replace(/\D/g, '');
      if (!name) { err.textContent = '구매자 이름을 입력해 주세요.'; return f.name.focus(); }
      if (!/^0\d{8,11}$/.test(phone)) { err.textContent = '연락처를 확인해 주세요.'; return f.phone.focus(); }
      const b = $('.club__go', f); b.disabled = true;
      try { await M.requestVerify({ name, phone, note: f.note.value.trim() }); toast('인증을 요청했습니다'); await load(); }
      catch (x) { console.error(x); err.textContent = '요청하지 못했습니다. 잠시 후 다시 시도해 주세요.'; b.disabled = false; }
    };
  }

  /* 구매 인증 회원: 구매 차량 중심 */
  function myTesla() {
    const cars = st.doc?.cars || [], menu = CLUB_MENU.filter(m => m.ready);
    show(html`<p class="club__en">MY TESLA</p><h1 class="club__h club__h--me">${st.doc?.name || ''}님</h1>
      ${cars.length ? html`<div class="club__cars">${cars.map(c => html`<article class="club__car">${carImg(c) ? html`<img src="${carImg(c)}" alt="${c.name}" loading="lazy">` : ''}<h2>${c.name}</h2><p>${[c.year && `${c.year}년`, c.stockNo].filter(Boolean).join(' · ')}</p></article>`)}</div>`
        : html`<p class="club__sub">구매 차량을 연결하고 있습니다.</p>`}
      ${menu.length ? html`<nav class="club__menu" aria-label="회원 메뉴">${menu.map(m => html`<a href="${to(m.href)}">${I[m.icon]}<span>${m.t}</span>${I.next}</a>`)}</nav>` : ''}
      <button type="button" class="club__link club__out" data-out>${I.out}<span>로그아웃</span></button>`);
  }

  root.addEventListener('click', async e => {
    const m = e.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; return intro(); }
    if (e.target.closest('[data-out]')) { await M.signOut().catch(() => {}); st = { state: 'guest' }; redrawMember(); return draw(); }
    if (e.target.closest('[data-reset]')) {
      const email = $('[name=email]', root)?.value.trim(); if (!email) return toast('이메일을 먼저 입력해 주세요');
      try { await M.resetPw(email); toast('비밀번호 재설정 메일을 보냈습니다'); } catch (x) { toast(M.errText(x), 'bad'); }
    }
  });
  show(html`<p class="club__wait" role="status">불러오는 중</p>`);
  await load();
}
