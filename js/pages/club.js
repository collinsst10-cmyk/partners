// PARTNERS MEMBERS: 비회원은 소개(로그인 창 없이 혜택 먼저), 휴대전화 인증 후 미인증은 구매 고객 인증 요청, 구매 인증 회원은 MY TESLA(club-member.js).
// 회원 자료(members/{uid})는 본인과 관리자만 읽는다(firestore.rules). 확정되지 않은 혜택·서비스는 보여주지 않는다.
// 일회용 초대 주소(?invite=)로 들어오면 초대받은 번호로 인증한 뒤 바로 인증 회원이 된다.
import { $, set, html, raw, toast } from '../core/util.js';
import * as M from '../core/member.js';
import { sendCode, smsWait, authText } from '../core/sellauth.js';
const errText = e => M.errText(e, authText);
import { redrawMember, to, setNavBack, navLeave } from '../core/site.js';
import { onBack } from '../core/back.js';
import { demo } from '../core/firebase.js';

// 두 문장 설명은 문장마다 줄을 바꾼다(사용자 2026-12-17)
const two = t => { const [a, ...r] = String(t).split(/(?<=\.)\s/); return r.length ? html`${a}<br>${r.join(' ')}` : t; };
// 가입 안내(v4.38): 회원 서비스에 꼭 필요한 정보만 쓴다는 한 줄과 처리방침. 체크 칸을 더하지 않아 가입은 그대로 가볍다
export const joinNote = () => html`<p class="club__fine club__pv">가입하면 휴대전화 번호·로그인 정보·관심차량을 회원 서비스에만 써요. 만 14세 이상 가입할 수 있어요. <a href="${to('privacy/')}">개인정보 처리방침</a></p>`;
/* 회원 탈퇴 확인 창(v4.38). 오너 회원은 지워지는 것과 남는 것을 함께 알린다. done: 탈퇴 뒤 화면 정리 */
export async function openLeave(verified, done) {
  const { sheet } = await import('../core/asksheet.js');
  let busy = false;
  sheet('회원 탈퇴', b => set(b, html`<div class="cl-leave"><p>탈퇴하면 계정에 저장한 관심차량, 입고 알림, 알림 설정이 바로 지워져요.${verified ? ' MY TESLA와 오너 혜택도 더는 볼 수 없어요.' : ''}</p>
    <p class="cl-leave__s">${verified ? '구매·정비 기록과 지난 상담·예약 기록은 사후관리와 법령에 따른 기간 동안 대표가 보관해요. 지우고 싶으면 대표에게 말씀해 주세요.' : '지난 상담·예약 기록은 처리방침의 보관 기간이 지나면 지워져요.'} 이 기기에 담아 둔 관심차량은 그대로 남아요.</p>
    <p class="club__err" role="alert"></p>
    <div class="cl-leave__go"><button type="button" class="club__ghost" data-x>취소</button><button type="button" class="club__go cl-leave__ok" data-leave-ok>탈퇴하기</button></div></div>`),
  async (e, { d, close }) => {
    const ok = e.target.closest('[data-leave-ok]'); if (!ok || busy) return;
    busy = true; ok.disabled = true; ok.textContent = '처리 중';
    try { await M.leave(); close(); toast('탈퇴했어요. 그동안 고마웠어요.'); done?.(); }
    catch (x) { console.error(x); busy = false; ok.disabled = false; ok.textContent = '탈퇴하기'; $('.club__err', d).textContent = '지금은 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'; }
  });
}
const svg = d => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
export const I = {
  lock: svg('<rect x="4" y="10.500" width="16" height="10.500" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>'),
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
  eye: svg('<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M10.600 5.100A10 10 0 0 1 12 5c6.400 0 10 7 10 7a17 17 0 0 1-2.900 3.900M6.600 6.600A17 17 0 0 0 2 12s3.600 7 10 7a9.700 9.700 0 0 0 5.400-1.600M9.900 9.900a3 3 0 0 0 4.200 4.200M3 3l18 18"/>'),
  swap: svg('<path d="M4 8h15l-4-4M20 16H5l4 4"/>'),
  // MY TESLA 탭: 고객 하단 메뉴와 같은 T 로고(채움). 앱 전환: 네모 넷
  tesla: svg('<path fill="currentColor" stroke="none" d="M2.6 4.6C8.2 2.3 15.8 2.3 21.4 4.6L20.9 5.6C15.5 3.6 8.5 3.6 3.1 5.6ZM3.3 6.5C5.6 5.7 8.2 5.3 10.4 5.3L12 8.1 13.6 5.3C15.8 5.3 18.4 5.7 20.7 6.5 19.6 6.9 18.6 7.7 18 8.7 16.8 8.1 15.4 7.9 14.2 8L12 21.6 9.8 8C8.6 7.9 7.2 8.1 6 8.7 5.4 7.7 4.4 6.9 3.3 6.5Z"/>'),
  house: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
  apps: svg('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
};
// 비회원 첫 화면 사진. 고해상도 사진이 준비되면 이 경로만 바꾼다(브리프: project-files members/club-hero-brief.md)
const HERO = 'assets/lineup/model-s.webp?v=2';
// 간편 로그인 표식(각 회사 표기 지침의 기본 모양)
export const KAKAO = raw('<svg class="club__ssoi" viewBox="0 0 24 24" aria-hidden="true"><path fill="#000" d="M12 3.5C6.750 3.500 2.500 6.850 2.500 11c0 2.650 1.750 4.980 4.400 6.320l-.9 3.300c-.08.300.25.540.51.370l3.920-2.600c.5.050 1.020.080 1.570.080 5.250 0 9.500-3.350 9.500-7.500S17.250 3.500 12 3.500z"/></svg>');
export const GOOGLE = raw('<svg class="club__ssoi" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z"/><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z"/><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z"/><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z"/></svg>');
// X 로그인: 콘솔(X 개발자 앱·Firebase Twitter) 설정 전이라 숨겨 둔다(사용자 2026-12-16 'X는 다음에'). 설정 후 true
const X_ON = false;
const XLOGO = raw('<svg class="club__ssoi" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M18.240 2.250h3.310l-7.230 8.260 8.500 11.240h-6.660l-5.210-6.820-5.970 6.820H1.680l7.730-8.840L1.250 2.250h6.830l4.710 6.230zm-1.160 17.520h1.830L7.080 4.130H5.120z"/></svg>');
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6);
const INV = 'pc.invite';
const ss = { get: () => { try { return sessionStorage.getItem(INV) || ''; } catch { return ''; } }, set: v => { try { v ? sessionStorage.setItem(INV, v) : sessionStorage.removeItem(INV); } catch {} } };

export default async function (root, ctx) {
  const { home } = ctx;
  document.documentElement.classList.add('club-on');
  const q = new URLSearchParams(location.search), inv = q.get('invite');
  if (inv && /^[a-z0-9]{20,40}$/.test(inv)) { ss.set(inv); history.replaceState(null, '', location.pathname + location.hash); }
  let st = { state: 'guest' }, mode = '', early = false, toVerify = false; // toVerify: '오너 인증'으로 들어와 로그인하면 바로 인증 요청 화면
  const show = (h, k = '') => { document.documentElement.classList.remove('club-member'); set(root, html`<section class="club ${k} is-in">${h}<p class="club__info"><button type="button" class="infolink" data-info>사업자 정보</button><button type="button" class="infolink" data-ins hidden>앱 설치 방법</button></p></section>`); requestAnimationFrame(() => $('.club', root)?.classList.remove('is-in'));
    // 앱 설치 방법은 휴대폰에서만(사업자 정보와 나란히 따로)
    import('../core/install.js').then(m => { const b = $('[data-ins]', root); if (b && m.phone) { b.hidden = false; b.onclick = () => m.showInstall(true); } }).catch(() => {}); };
  const load = async () => {
    // 로그인 확인이 멈추면(통신·저장소 문제) 8초 뒤 비회원 소개로 넘어간다. '불러오는 중'에 갇히지 않게
    const late = new Promise((_, no) => setTimeout(() => no(new Error('member timeout')), 8000));
    try { st = await Promise.race([M.current(), late]); } catch (e) { console.error(e); st = { state: 'guest', fail: true }; }
    // 초대 주소로 들어와 로그인한 회원: 바로 인증
    if (st.user && !['verified', 'link'].includes(st.state) && ss.get()) {
      try { await M.claimInvite(ss.get()); ss.set(''); toast('구매 인증이 완료되었습니다'); st = await M.current(); }
      catch (x) { console.error(x); ss.set(''); toast(errText(x), 'bad'); }
    }
    redrawMember();
    // 관심차량 화면 등에서 로그인하러 왔으면 로그인이 끝난 뒤 그 화면으로 돌아간다
    if (['member', 'pending', 'verified'].includes(st.state)) { let r = ''; try { r = sessionStorage.getItem('pc.ret') || ''; sessionStorage.removeItem('pc.ret'); } catch { /* */ } if (r.startsWith(location.origin)) return location.replace(r); }
    if (early && st.state === 'guest' && !mode) { early = false; return; } // 이미 소개가 떠 있으면 다시 그리지 않는다
    early = false; draw();
  };

  // 로그인 단계는 주소(#login·#join·#id)에 남겨 휴대폰 뒤로 버튼·헤더 뒤로 화살표로 한 단계씩 돌아간다
  let hops = 0, newsOn = false;
  const modeBack = () => { if (hops) return history.back(); history.replaceState(history.state, '', location.pathname + location.search); mode = ''; scrollTo(0, 0); draw(); };
  const goMode = m => { if (!m) return modeBack(); if (location.hash !== '#' + m) location.hash = m; else { mode = m; draw(); } };
  addEventListener('hashchange', () => {
    hops++; if (['member', 'pending'].includes(st.state) && (location.hash === '#/news' || newsOn)) return draw(); // 일반 회원 NEWS(v4.19)
    if (location.hash.startsWith('#/') || !['guest', 'member', 'pending'].includes(st.state)) return;
    const m = (st.state === 'guest' ? ['#login', '#join', '#id', '#phone'] : ['#verify']).includes(location.hash) ? location.hash.slice(1) : '';
    if (m !== mode) { mode = m; scrollTo(0, 0); draw(); }
  });
  function draw() {
    setNavBack(mode && ['guest', 'member', 'pending'].includes(st.state) ? modeBack : navLeave);
    devBar();
    if (st.state === 'verified' && !asGeneral()) return import('./club-member.js').then(m => m.default(root, { ...ctx, st, signOut, dev: devBar }))
      .catch(e => { console.error(e); show(html`<p class="club__wait" role="status">MY TESLA를 열지 못했습니다.</p><button type="button" class="club__ghost" data-retry>다시 시도</button>`); });
    if (st.state === 'link') return login(true);
    if (st.state === 'guest') return mode === 'id' ? idLogin() : mode === 'phone' ? login() : mode ? social() : intro();
    // 일반 회원(구매 인증 전·확인 중): 회원 HOME, 오너 인증 요청은 #verify
    if (toVerify && st.state === 'member') { toVerify = false; mode = 'verify'; history.replaceState(history.state, '', location.pathname + location.search + '#verify'); }
    if (mode === 'verify' || (st.user?.id && !asGeneral())) return verify();
    newsOn = location.hash === '#/news';
    if (newsOn) { setNavBack(() => history.back()); return import('./club-news.js').then(m => m.solo(root, { I, back: () => hops ? history.back() : (location.hash = '') })).catch(e => { console.error(e); location.hash = ''; }); }
    return import('./club-general.js').then(m => m.default(root, { st: asGeneral() ? { ...st, state: 'member' } : st, show, verify: () => goMode('verify') }))
      .catch(e => { console.error(e); verify(); });
  }
  /* 개발자·직원 ID(v4.38): 같은 계정으로 일반 회원 화면과 오너(MY TESLA) 화면을 바꿔 본다. 이 탭에만 기억, 서버에는 아무것도 쓰지 않는다 */
  function asGeneral() { if (!(st.user?.id && st.state === 'verified')) return false; try { return sessionStorage.getItem('pc.as') === 'general'; } catch { return false; } }
  function devBar() {
    let b = document.querySelector('.club-dev');
    if (!(st.user?.id && st.state === 'verified')) return b?.remove();
    if (!b) { b = document.createElement('div'); b.className = 'club-dev'; b.setAttribute('role', 'group'); b.setAttribute('aria-label', '개발자 화면 보기: 일반 회원 또는 오너');
      b.onclick = e => { const v = e.target.closest('[data-as]')?.dataset.as; if (!v || v === (asGeneral() ? 'general' : 'owner')) return;
        try { v === 'general' ? sessionStorage.setItem('pc.as', 'general') : sessionStorage.removeItem('pc.as'); } catch { /* */ }
        location.hash = ''; location.reload(); }; }
    const g = asGeneral();
    set(b, html`<button type="button" data-as="general" aria-pressed="${g}">일반</button><button type="button" data-as="owner" aria-pressed="${!g}">오너</button>`);
    // v4.60: 떠 있는 상자 대신 머리줄 오른쪽 빈자리에 넣는다(본문·바닥 링크와 겹치지 않게). 오너 화면은 회원 머리줄(알림 왼쪽)
    const slot = document.querySelector('.mview .mtop__end') || document.querySelector('#nav .nav__end');
    if (slot && b.parentNode !== slot) slot.prepend(b);
  }
  async function signOut() { await M.signOut().catch(() => {}); st = { state: 'guest' }; mode = ''; redrawMember(); draw(); scrollTo(0, 0); }

  /* 비회원: 혜택 소개가 먼저, 한 화면. 주 버튼은 '회원 로그인'(단골 회원이 먼저, 사용자 결정 2026-12-16). 오너 인증은 로그인한 뒤 MY에서만(사용자 2026-12-17), 초대 주소는 예외.
     직원·개발자 ID 로그인은 고객 화면에 보이지 않는다. 업무앱이 ID를 발급할 때 보내는 전용 주소(club/#id)로만 연다(v4.38) */
  function intro() {
    const perks = lines(home.clubBenefits), invited = !!ss.get();
    show(html`<div class="club__hero"><img src="${to(HERO)}" alt="" width="480" height="360" fetchpriority="high"></div>
      <div class="club__cap"><p class="club__en">PARTNERS OWNERS CLUB</p><h1 class="club__h">구매 이후에도, 함께.</h1></div>
      <ul class="club__icons"><li>${I.wrench}<b>전용 케어</b><small>점검일 알림·기록</small></li><li>${I.gift}<b>오너 혜택</b><small>회원 전용 우대</small></li><li>${I.talk}<b>전용 상담</b><small>대표와 바로 연결</small></li></ul>
      ${perks.length ? html`<ul class="club__perks">${perks.map(p => html`<li>${I.check}<span>${p}</span></li>`)}</ul>` : ''}
      ${demo ? html`<div class="club__acts"><button type="button" class="club__go" data-demo-member>예시 회원 화면 보기</button><p class="club__fine">예시 미리보기에서는 실제 로그인을 하지 않습니다.</p></div>` : html`<div class="club__acts">
        ${invited ? html`<button type="button" class="club__go" data-mode="join">초대받은 번호로 인증</button>` : html`<button type="button" class="club__go" data-mode="login">회원 로그인 · 가입</button>`}</div>`}`, 'club--intro');
  }

  /* 회원 로그인(v4.5, 사용자 결정 카카오·구글·X): 간편 로그인이 먼저, 휴대전화 번호는 아래 보조.
     간편 로그인 처음 한 번만 휴대전화를 확인하고(state 'link' → login(true)), 다음부터는 바로 들어온다.
     구글은 카카오톡·네이버 등 앱 안 브라우저에서 구글이 막으므로 그때는 숨긴다 */
  function social() {
    const invited = !!ss.get(), join = invited || mode === 'join', inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\)/.test(navigator.userAgent);
    show(html`<h1 class="club__h club__h--c">${invited ? '구매 고객 인증' : join ? '오너 인증' : '회원 로그인 · 가입'}</h1>
      <p class="club__sub club__sub--c">${two(invited ? '초대받은 번호로 확인하면 바로 MY TESLA가 열립니다.' : join ? '먼저 로그인해 주세요. 처음이면 자동으로 가입됩니다.' : '처음이면 자동으로 가입됩니다. 휴대전화는 처음 한 번만 확인해요.')}</p>
      <div class="club__sns">
        <button type="button" class="club__sso club__sso--kakao" data-sso="kakao">${KAKAO}<span>카카오로 계속하기</span></button>
        ${inApp ? '' : html`<button type="button" class="club__sso club__sso--google" data-sso="google">${GOOGLE}<span>Google로 계속하기</span></button>`}
        ${X_ON ? html`<button type="button" class="club__sso club__sso--x" data-sso="x">${XLOGO}<span>X로 계속하기</span></button>` : ''}
        <p class="club__err" role="alert"></p>
        <button type="button" class="club__ghost" data-mode="phone">휴대전화 번호로 ${join ? '인증' : '로그인'}</button>
      </div>
      ${joinNote()}
      `);
    const err = $('.club__err', root);
    root.querySelectorAll('[data-sso]').forEach(b => b.onclick = async () => {
      if (b.disabled) return; err.textContent = ''; b.disabled = true;
      try { await M.socialLogin(b.dataset.sso); history.replaceState(null, '', location.pathname + location.search); mode = ''; await load(); }
      catch (x) { console.error(x); err.textContent = M.socialErr(x); b.disabled = false; }
    });
  }

  /* 로그인 = 휴대전화 인증(비밀번호 없음). 처음이면 가입, 이미 회원이면 로그인이 된다.
     /sell/ 인증과 같은 흐름: 번호 한 칸 → 아래 큰 버튼이 문자를 보내고 → 6자리 입력 시트(다 채우면 바로 확인) */
  function login(link = false) {
    const invited = !!ss.get(), join = invited;
    let conf = null, tm = 0, busy = false;
    const via = st.user?.via === M.SOCIAL.kakao ? '카카오' : '구글';
    show(html`<h1 class="club__h club__h--c">${link ? '휴대전화 확인' : '휴대전화로 로그인'}</h1>
      <p class="club__sub club__sub--c">${two(link ? `처음 한 번만 확인해요. 다음부터는 ${via}로 바로 들어옵니다.` : invited ? '초대받은 번호로 인증하면 바로 MY TESLA가 열립니다.' : '가입한 휴대전화 번호로 들어갑니다.')}</p>
      <form class="club__form club__form--auth" novalidate>
        <label class="club__in"><span>휴대전화 번호</span><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="010-0000-0000" required></label>
        <p class="club__err" role="alert"></p>
        <button class="club__go" data-send>인증번호 받기</button>
        ${link ? html`<button type="button" class="club__lk club__alt" data-out>다른 방법으로 로그인</button>` : joinNote()}
      </form><div class="club__shbox"></div>`);
    const f = $('.club__form', root), box = $('.club__shbox', root), send = $('[data-send]', f);
    const err = t => { const e = $('.club-sh .club__err', root) || $('.club__err', f); if (e) e.textContent = t; };
    const fmt = v => { const d = v.replace(/\D/g, '').slice(0, 11); return d.length < 4 ? d : d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` : `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`; };
    f.phone.oninput = () => { f.phone.value = fmt(f.phone.value); err(''); };
    // 다시 받기까지 남은 시간(이 기기 제한: 60초, 30분에 3번)
    const tick = () => {
      clearTimeout(tm); const w = Math.ceil(smsWait() / 1000), r = $('[data-resend]', root), t = $('[data-timer]', root);
      send.disabled = busy || !!w; send.textContent = busy ? '보내는 중' : w ? `${w}초 뒤 다시 받기` : '인증번호 받기';
      if (r) r.disabled = !!w || busy; if (t) t.textContent = w ? `${w}초 뒤 다시 받을 수 있어요` : '문자가 오지 않았나요?';
      if (w && root.contains(f)) tm = setTimeout(tick, 1000);
    };
    // 키보드가 올라와도 시트가 보이는 높이 안에 있게
    const vv = window.visualViewport, fit = () => { if (!vv) return; const r = document.documentElement.style; r.setProperty('--vvh', `${vv.height}px`); r.setProperty('--vvt', `${vv.offsetTop}px`); };
    let shRel = null; // 휴대폰 뒤로 버튼으로 인증 시트만 닫는다
    const close = () => { shRel?.(); shRel = null; set(box, ''); conf = null; document.documentElement.classList.remove('club-sh-on'); vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); tick(); f.phone.focus(); };
    const paint = () => { const i = $('.club-otp input', box); if (!i) return; const v = i.value; box.querySelectorAll('.club-otp i').forEach((x, k) => { x.textContent = v[k] || ''; x.classList.toggle('is-cur', k === Math.min(v.length, 5) && document.activeElement === i); }); $('[data-verify]', box).disabled = busy || v.length !== 6; };
    function openCode(phone) {
      set(box, html`<div class="club-sh"><div class="club-sh__bg" data-shx></div><div class="club-sh__p" role="dialog" aria-modal="true" aria-label="인증번호 입력">
        <header class="club-sh__hd"><b>인증번호 입력</b><button type="button" class="club-sh__x" data-shx aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
        <div class="club-sh__in"><p class="club-sh__sent"><b>${phone}</b>로 보낸 6자리를 입력해 주세요 <button type="button" class="club__lk" data-shx>번호 수정</button></p>
          <label class="club-otp"><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" aria-label="인증번호 6자리"><span aria-hidden="true">${[0, 1, 2, 3, 4, 5].map(() => html`<i></i>`)}</span></label>
          <p class="club-sh__meta"><span data-timer></span><button type="button" class="club__lk" data-resend>다시 받기</button></p><p class="club__err" role="alert"></p></div>
        <footer class="club-sh__ft"><button type="button" class="club__go" data-verify disabled>${join ? '인증하고 시작하기' : '로그인'}</button></footer></div></div>`);
      shRel ??= onBack(() => { shRel = null; close(); });
      document.documentElement.classList.add('club-sh-on'); vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit); fit();
      const i = $('.club-otp input', box);
      i.oninput = () => { i.value = i.value.replace(/\D/g, '').slice(0, 6); err(''); paint(); if (i.value.length === 6) verify(); };
      i.onfocus = i.onblur = paint; paint(); tick(); setTimeout(() => i.focus(), 60);
    }
    async function sendSms() {
      if (busy) return; err('');
      if (!/^01\d{8,9}$/.test(f.phone.value.replace(/\D/g, ''))) { err('휴대전화 번호를 확인해 주세요.'); return f.phone.focus(); }
      busy = true; tick();
      try { const c = await sendCode(f.phone.value, link); busy = false; const had = !!conf; conf = c; had ? (toast('인증번호를 다시 보냈습니다'), ($('.club-otp input', box).value = ''), paint()) : openCode(f.phone.value); }
      catch (x) { console.error(x); busy = false; err(errText(x)); }
      tick();
    }
    async function verify() {
      const i = $('.club-otp input', box); if (!conf || busy || !i || i.value.length !== 6) return;
      busy = true; paint(); const b = $('[data-verify]', box); b.textContent = '확인 중';
      try { await (link ? M.linkConfirm(conf, i.value) : conf.confirm(i.value)); busy = false; close(); mode = ''; history.replaceState(null, '', location.pathname + location.search); await load(); }
      catch (x) { console.error(x?.code, x); busy = false; b.textContent = join ? '인증하고 시작하기' : '로그인'; err(errText(x)); i.value = ''; paint(); i.focus(); }
    }
    f.onsubmit = e => { e.preventDefault(); sendSms(); };
    box.onclick = e => { if (e.target.closest('[data-shx]')) return close(); if (e.target.closest('[data-resend]')) return sendSms(); if (e.target.closest('[data-verify]')) return verify(); };
    box.onkeydown = e => { if (e.key === 'Escape') close(); };
    tick();
  }

  /* 직원·개발자 ID 로그인: 업무앱(상담문의 › 회원)에서 만든 ID와 비밀번호. 고객은 위 휴대전화 로그인을 쓴다 */
  function idLogin() {
    show(html`<h1 class="club__h">ID 로그인</h1>
      <p class="club__sub">업무앱에서 발급받은 직원·개발자 ID</p>
      <form class="club__form club__form--auth club__form--id" novalidate>
        <label class="club__in"><span>ID</span><input name="id" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" placeholder="영문 소문자·숫자" required></label>
        <label class="club__in"><span>비밀번호</span><span class="club__pw"><input name="pw" type="password" autocomplete="current-password" maxlength="40" required><button type="button" class="club__eye" data-eye aria-label="비밀번호 보기" aria-pressed="false">${I.eye}</button></span></label>
        <p class="club__err" role="alert"></p>
        <button class="club__go">로그인</button>
        <p class="club__fine">구매 고객은 휴대전화 번호로 시작해 주세요.</p>
      </form>`);
    const f = $('.club__form', root), err = $('.club__err', f), b = $('.club__go', f);
    f.id.oninput = f.pw.oninput = () => { err.textContent = ''; };
    // 비밀번호 보기: 눈 아이콘을 누르면 글자로 보이고, 다시 누르면 가린다
    const eye = $('[data-eye]', f); eye.onclick = () => { const on = f.pw.type === 'password'; f.pw.type = on ? 'text' : 'password'; eye.setAttribute('aria-pressed', on); eye.setAttribute('aria-label', on ? '비밀번호 가리기' : '비밀번호 보기'); set(eye, on ? I.eyeOff : I.eye); f.pw.focus(); };
    f.onsubmit = async e => {
      e.preventDefault(); const id = f.id.value.trim().toLowerCase();
      if (!M.ID_RE.test(id)) { err.textContent = 'ID를 확인해 주세요.'; return f.id.focus(); }
      if (!f.pw.value) { err.textContent = '비밀번호를 입력해 주세요.'; return f.pw.focus(); }
      b.disabled = true; b.textContent = '확인 중';
      try { await M.loginId(id, f.pw.value); mode = ''; history.replaceState(null, '', location.pathname + location.search); await load(); }
      catch (x) { console.error(x); err.textContent = M.idErrText(x) || errText(x); b.disabled = false; b.textContent = '로그인'; }
    };
    setTimeout(() => f.id.focus(), 60);
  }

  /* 로그인했지만 인증 전: 구매 고객 인증 요청, 승인 대기 */
  function verify() {
    // 업무앱에서 사용을 멈춘 직원·개발자 ID
    if (st.user?.id) return show(html`<p class="club__en">PARTNERS OWNERS CLUB</p><h1 class="club__h">사용이 멈춘 ID입니다</h1>
      <p class="club__sub">업무앱 상담문의 › 회원에서 새 ID를 발급받아 주세요.</p>
      <button type="button" class="club__link club__out" data-out>${I.out}<span>로그아웃 · ${st.user.id}</span></button>`);
    const d = st.doc || {}, wait = st.state === 'pending';
    show(html`<p class="club__en">PARTNERS OWNERS CLUB</p><h1 class="club__h">${wait ? '확인하고 있습니다' : '오너 인증 요청'}</h1>
      <p class="club__sub">${wait ? '판매 기록을 확인하면 MY TESLA가 열립니다.' : '대표가 판매 기록과 이 번호를 확인하면, 지금 계정이 그대로 오너로 올라갑니다.'}</p>
      <form class="club__form" novalidate>
        <label class="club__in"><span>구매자 이름</span><input name="name" maxlength="40" autocomplete="name" value="${d.name || ''}" required></label>
        <label class="club__in"><span>차량 번호 <small>선택</small></span><input name="note" maxlength="40" value="${d.note || ''}" placeholder="예: 12가 3456"></label>
        <p class="club__err" role="alert"></p>
        <button class="club__go">${wait ? '정보 고쳐 다시 요청' : '구매 인증 요청'}</button>
      </form>
      <button type="button" class="club__link club__out" data-out>${I.out}<span>로그아웃 · ${st.user?.phone || ''}</span></button>`);
    const f = $('.club__form', root);
    f.onsubmit = async e => {
      e.preventDefault(); const err = $('.club__err', f), name = f.name.value.trim();
      if (!name) { err.textContent = '구매자 이름을 입력해 주세요.'; return f.name.focus(); }
      const b = $('.club__go', f); b.disabled = true;
      try { await M.requestVerify({ name, note: f.note.value.trim() }); toast('인증을 요청했습니다'); mode = ''; history.replaceState(null, '', location.pathname + location.search); await load(); }
      catch (x) { console.error(x); err.textContent = '요청하지 못했습니다. 잠시 후 다시 시도해 주세요.'; b.disabled = false; }
    };
  }

  root.addEventListener('click', async e => {
    if (st.state === 'verified' && !asGeneral()) return;
    if (e.target.closest('[data-retry]')) return location.reload();
    if (e.target.closest('[data-demo-member]')) { M.demoMember(true); scrollTo(0, 0); return load(); }
    const m = e.target.closest('[data-mode]'); if (m) { scrollTo(0, 0); if (m.dataset.mode === 'join') toVerify = true; return goMode(m.dataset.mode); }
    if (e.target.closest('[data-out]')) return signOut();
    if (e.target.closest('[data-leave]')) return openLeave(false, () => { scrollTo(0, 0); load(); });
  });
  if (ss.get() && !demo) mode = 'join';
  // club/#login: 바로 로그인 화면(헤더·안내 링크, 기기 점검용)
  else if (['#login', '#join', '#id', '#phone', '#verify'].includes(location.hash)) mode = location.hash.slice(1);
  // 이 기기에 회원 기록이 없으면 확인을 기다리지 않고 소개부터 보여 준다(로그인돼 있으면 확인 뒤 바뀐다)
  if (!M.cached() && !mode) { early = true; intro(); } else show(html`<partners-loading layout="member"></partners-loading>`);
  await load();
}
