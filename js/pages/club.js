// PARTNERS MEMBERS: 비회원은 소개(로그인 창 없이 혜택 먼저), 로그인·미인증은 구매 고객 인증, 구매 인증 회원은 MY TESLA(club-member.js).
// 회원 자료(members/{uid})는 본인과 관리자만 읽는다(firestore.rules). 확정되지 않은 혜택·서비스는 보여주지 않는다.
// 일회용 초대 주소(?invite=)로 들어오면 로그인·가입 뒤 바로 인증 회원이 된다.
import { $, set, html, raw, toast } from '../core/util.js';
import * as M from '../core/member.js';
import { redrawMember, to } from '../core/site.js';
import { demo } from '../core/firebase.js';

const svg = d => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
export const I = {
  lock: svg('<rect x="4" y="10.500" width="16" height="10.500" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>'),
  car: svg('<path d="M19 17h2v-4.200a2 2 0 0 0-.6-1.400L18 9l-1.700-3.400A1 1 0 0 0 15.400 5H8.600a1 1 0 0 0-.9.600L6 9l-2.400 2.400a2 2 0 0 0-.6 1.400V17h2"/><path d="M5 17v2M19 17v2M6 9h12M7 13h.01M17 13h.01M9 17h6"/>'),
  wrench: svg('<path d="M14.700 6.300a1 1 0 0 0 0 1.400l1.600 1.600a1 1 0 0 0 1.400 0l3.800-3.800a6 6 0 0 1-7.900 7.900l-6.900 6.900a2.100 2.100 0 0 1-3-3l6.900-6.900a6 6 0 0 1 7.900-7.900z"/>'),
  gift: svg('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.500 8a2.500 2.500 0 0 1 0-5C10 3 12 8 12 8s2-5 4.500-5a2.500 2.500 0 0 1 0 5"/>'),
  user: svg('<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>'),
  talk: svg('<path d="M21 12a8 8 0 0 1-11.600 7.100L4 20l1-4.600A8 8 0 1 1 21 12z"/><path d="M8.500 12h.01M12 12h.01M15.500 12h.01"/>'),
  doc: svg('<path d="M7 3h7l4 4v14H7zM14 3v4h4M9.500 12h6M9.500 16h6"/>'),
  check: svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>'),
  back: svg('<path d="m15 18-6-6 6-6"/>'),
  out: svg('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'),
  tire: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.500"/><path d="M12 3v5.500M12 15.500V21M3 12h5.500M15.500 12H21"/>'),
  battery: svg('<rect x="2.500" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M6.500 10v4M10 10v4"/>'),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.300 21a1.900 1.900 0 0 0 3.400 0"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/>'),
  down: svg('<path d="m7 6 5 5 5-5M7 13l5 5 5-5"/>'),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
  swap: svg('<path d="M4 8h15l-4-4M20 16H5l4 4"/>'),
};
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6);
const INV = 'pc.invite';
const ss = { get: () => { try { return sessionStorage.getItem(INV) || ''; } catch { return ''; } }, set: v => { try { v ? sessionStorage.setItem(INV, v) : sessionStorage.removeItem(INV); } catch {} } };

export default async function (root, ctx) {
  const { home } = ctx;
  document.documentElement.classList.add('club-on');
  const q = new URLSearchParams(location.search), inv = q.get('invite');
  if (inv && /^[a-z0-9]{20,40}$/.test(inv)) { ss.set(inv); history.replaceState(null, '', location.pathname + location.hash); }
  let st = { state: 'guest' }, mode = '', early = false;
  const show = h => { document.documentElement.classList.remove('club-member'); set(root, html`<section class="club is-in">${h}<button type="button" class="infolink" data-info>사업자 정보 · 앱 설치 방법</button></section>`); requestAnimationFrame(() => $('.club', root)?.classList.remove('is-in')); };
  const load = async () => {
    // 로그인 확인이 멈추면(통신·저장소 문제) 8초 뒤 비회원 소개로 넘어간다. '불러오는 중'에 갇히지 않게
    const late = new Promise((_, no) => setTimeout(() => no(new Error('member timeout')), 8000));
    try { st = await Promise.race([M.current(), late]); } catch (e) { console.error(e); st = { state: 'guest', fail: true }; }
    // 초대 주소로 들어와 로그인한 회원: 바로 인증
    if (st.user && st.state !== 'verified' && ss.get()) {
      try { await M.claimInvite(ss.get()); ss.set(''); toast('구매 인증이 완료되었습니다'); st = await M.current(); }
      catch (x) { console.error(x); ss.set(''); toast(M.errText(x), 'bad'); }
    }
    redrawMember();
    if (early && st.state === 'guest' && !mode) { early = false; return; } // 이미 소개가 떠 있으면 다시 그리지 않는다
    early = false; draw();
  };

  function draw() {
    if (st.state === 'verified') return import('./club-member.js').then(m => m.default(root, { ...ctx, st, signOut }))
      .catch(e => { console.error(e); show(html`<p class="club__wait" role="status">MY TESLA를 열지 못했습니다.</p><button type="button" class="club__ghost" data-retry>다시 시도</button>`); });
    if (st.state === 'guest') return mode ? login() : intro();
    return verify();
  }
  async function signOut() { await M.signOut().catch(() => {}); st = { state: 'guest' }; mode = ''; redrawMember(); draw(); scrollTo(0, 0); }

  /* 비회원: 혜택 소개가 먼저. 로그인 창은 버튼을 누른 뒤에 */
  function intro() {
    const perks = lines(home.clubBenefits), invited = !!ss.get();
    show(html`<div class="club__hero"><img src="${to('assets/lineup/model-s.webp?v=2')}" alt="" width="480" height="360"></div>
      <p class="club__en">PARTNERS OWNERS CLUB</p><h1 class="club__h">구매 이후에도, 함께.</h1>
      <ul class="club__icons"><li>${I.wrench}<span>전용 케어</span></li><li>${I.gift}<span>오너 혜택</span></li><li>${I.talk}<span>전용 상담</span></li></ul>
      ${perks.length ? html`<ul class="club__perks">${perks.map(p => html`<li>${I.check}<span>${p}</span></li>`)}</ul>` : ''}
      ${demo ? html`<p class="club__note">예시 미리보기에서는 로그인할 수 없습니다.</p>` : html`<div class="club__acts">
        <button type="button" class="club__go" data-mode="join">${invited ? '초대 받은 구매 고객 인증' : '구매 고객 인증'}</button>
        <button type="button" class="club__ghost" data-mode="login">회원 로그인</button></div>`}`);
  }

  /* 로그인·가입(기존 인증 화면) */
  function login() {
    const join = mode === 'join';
    show(html`<button type="button" class="club__back" data-mode="">${I.back}<span>MEMBERS</span></button>
      <p class="club__en">PARTNERS OWNERS CLUB</p><h1 class="club__h">${join ? '구매 고객 인증' : '회원 로그인'}</h1>
      ${join ? html`<ol class="club__flow" aria-label="이용 순서"><li class="is-now">${I.lock}<span>가입</span></li><li>${I.doc}<span>구매 확인</span></li><li>${I.car}<span>MY TESLA</span></li></ol>` : ''}
      <form class="club__form" novalidate>
        <div class="club__seg" role="tablist"><button type="button" role="tab" data-mode="login" aria-selected="${!join}">로그인</button><button type="button" role="tab" data-mode="join" aria-selected="${join}">회원 가입</button></div>
        <label class="club__in"><span>이메일</span><input name="email" type="email" autocomplete="email" required></label>
        <label class="club__in"><span>비밀번호</span><input name="pw" type="password" autocomplete="${join ? 'new-password' : 'current-password'}" minlength="6" required placeholder="${join ? '6자 이상' : ''}"></label>
        <p class="club__err" role="alert"></p>
        <button class="club__go">${join ? (ss.get() ? '가입하고 인증 완료' : '가입하고 구매 인증하기') : '로그인'}</button>
        ${join ? '' : html`<button type="button" class="club__link" data-reset>비밀번호를 잊으셨나요?</button>`}
      </form>`);
    const f = $('.club__form', root);
    f.onsubmit = async e => {
      e.preventDefault(); const err = $('.club__err', f), email = f.email.value.trim(), pw = f.pw.value;
      if (!email || pw.length < 6) { err.textContent = '이메일과 6자 이상 비밀번호를 입력해 주세요.'; return; }
      const b = $('.club__go', f); b.disabled = true;
      try { await (join ? M.signUp(email, pw) : M.signIn(email, pw)); mode = ''; await load(); }
      catch (x) { err.textContent = M.errText(x); b.disabled = false; }
    };
  }

  /* 로그인했지만 인증 전: 구매 고객 인증 요청, 승인 대기 */
  function verify() {
    const d = st.doc || {}, wait = st.state === 'pending';
    show(html`<p class="club__en">PARTNERS OWNERS CLUB</p><h1 class="club__h">${wait ? '확인하고 있습니다' : '구매 고객 인증'}</h1>
      <p class="club__sub">${wait ? '판매 기록을 확인하면 MY TESLA가 열립니다.' : 'PARTNERS에서 구매하신 분만 이용할 수 있습니다.'}</p>
      <ol class="club__flow"><li class="is-done">${I.check}<span>가입</span></li><li class="${wait ? 'is-now' : ''}">${I.doc}<span>${wait ? '확인 중' : '구매 확인'}</span></li><li>${I.car}<span>MY TESLA</span></li></ol>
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

  root.addEventListener('click', async e => {
    if (st.state === 'verified') return;
    if (e.target.closest('[data-retry]')) return location.reload();
    const m = e.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; scrollTo(0, 0); return draw(); }
    if (e.target.closest('[data-out]')) return signOut();
    if (e.target.closest('[data-reset]')) {
      const email = $('[name=email]', root)?.value.trim(); if (!email) return toast('이메일을 먼저 입력해 주세요');
      try { await M.resetPw(email); toast('비밀번호 재설정 메일을 보냈습니다'); } catch (x) { toast(M.errText(x), 'bad'); }
    }
  });
  if (ss.get() && !demo) mode = 'join';
  // 이 기기에 회원 기록이 없으면 확인을 기다리지 않고 소개부터 보여 준다(로그인돼 있으면 확인 뒤 바뀐다)
  if (!M.cached() && !mode) { early = true; intro(); } else show(html`<p class="club__wait" role="status">불러오는 중</p>`);
  await load();
}
