// PARTNERS 앱 설치 안내. 작은 띠로 보이고, 누르면 지금 쓰는 기기·브라우저에 맞는 방법을 펼친다.
// - 처음부터 단계를 펼쳐 보여 준다. ✕는 이번 방문에만 닫고, '다시 보지 않기'로 이 기기에서 끈다. 이미 앱으로 연 경우, 관리자 미리보기 안, 고객이 끈 경우에는 저절로 보이지 않는다('앱 설치 방법'으로 다시 열 수 있다)
// - Chrome(안드로이드·PC)은 브라우저가 허락하면 '설치' 버튼 한 번으로 설치한다
// - 구글 앱·카카오톡·네이버 등 앱 안의 브라우저에서는 설치가 되지 않으므로 Chrome·Safari로 여는 방법을 안내한다
import { $, html, raw, set } from './util.js';
import { onBack } from './back.js';

const KEY = 'partners-install';
const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);
const mac = !ios && /Macintosh/.test(ua);
// 앱 안의 브라우저: 구글 앱(GSA), 카카오톡, 네이버 앱, 인스타그램, 페이스북, 라인, 다음, 안드로이드 웹뷰
const inApp = /GSA\/|KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\)/.test(ua);
const appName = /GSA\//.test(ua) ? '구글 앱' : /KAKAOTALK/.test(ua) ? '카카오톡' : /NAVER/.test(ua) ? '네이버 앱' : /Instagram/.test(ua) ? '인스타그램' : /FBAN|FBAV/.test(ua) ? '페이스북' : '이 앱';
const crios = /CriOS/.test(ua), safari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS|EdgiOS|Android/.test(ua);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// 앱 안의 브라우저(카카오톡 등)에서는 설치가 안 되므로 안내가 꼭 필요하다. 그곳에서 ✕는 이번 방문에만 숨기고, 예전에 다른 곳에서 끈 기록도 따르지 않는다
const off = () => { try { return (!inApp && localStorage.getItem(KEY) === 'off') || sessionStorage.getItem(KEY) === 'off'; } catch { return false; } };
// ✕: 이번 방문에만 닫는다. '다시 보지 않기'(Safari·Chrome에서만 보임): 이 기기에서 계속 끈다
const hideNow = () => { try { sessionStorage.setItem(KEY, 'off'); } catch {} };
const setOff = () => { try { localStorage.setItem(KEY, 'off'); } catch {} };

let prompt = null; // Chrome이 주는 설치 창
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; draw(); });
addEventListener('appinstalled', () => { setOff(); close(); });

const I = {
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>',
  dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
};
const ic = k => raw(I[k]);
// 기기별 단계. 지금 기기를 먼저 보여주고, 다른 기기 방법도 고를 수 있다
const TABS = { iphone: 'iPhone', android: 'Android' };
// iPhone은 Safari·Chrome 둘 다 보여 준다(지금 쓰는 브라우저를 먼저)
const IOS = {
  safari: ['Safari', () => [html`아래(또는 위) 주소창 옆 <b>공유</b> ${ic('share')} 버튼을 누릅니다`, html`목록을 내려 <b>홈 화면에 추가</b> ${ic('plus')}를 누릅니다`, html`오른쪽 위 <b>추가</b>를 누르면 끝`]],
  chrome: ['Chrome', () => [html`주소창 오른쪽 <b>공유</b> ${ic('share')} 버튼을 누릅니다 (없으면 ${ic('dots')} → <b>공유</b>)`, html`<b>홈 화면에 추가</b> ${ic('plus')}를 누릅니다`, html`오른쪽 위 <b>추가</b>를 누르면 끝`]],
};
const steps = list => html`<ol class="ins__steps">${list.map(x => html`<li>${x}</li>`)}</ol>`;
const STEPS = {
  iphone: () => (crios ? ['chrome', 'safari'] : ['safari', 'chrome']).map(k => html`<p class="ins__br">${IOS[k][0]}</p>${steps(IOS[k][1]())}`),
  android: () => steps([html`Chrome 오른쪽 위 <b>메뉴</b> ${ic('dots')}를 누릅니다`, html`<b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누릅니다`, html`<b>설치</b>를 누르면 홈 화면에 생깁니다`]),
};
let tab = ios ? 'iphone' : 'android', box = null, open = false;
// 스마트폰에서만 안내한다(PC는 안내하지 않음)
export const phone = ios || android;

// 다른 브라우저로 넘길 때 ins=1을 붙여, 열린 쪽에서 설치 방법을 바로 펼친다
function openOutside() {
  const x = new URL(location.href); x.searchParams.set('ins', '1'); const u = x.href;
  if (/KAKAOTALK/.test(ua)) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(u);
  else if (android) location.href = `intent://${x.host}${x.pathname}${x.search}#Intent;scheme=https;package=com.android.chrome;end`;
  else if (ios) location.href = u.replace(/^https:/, 'googlechromes:');
}
async function copy(btn) {
  try { await navigator.clipboard.writeText(location.href); btn.textContent = '복사했습니다'; }
  catch { btn.textContent = '주소창의 주소를 길게 눌러 복사해 주세요'; }
}

function body() {
  if (inApp) return html`<p class="ins__warn"><b>${appName} 안에서는 설치되지 않습니다.</b> ${ios ? 'Safari 또는 Chrome' : 'Chrome'}에서 열어 주세요.</p>
    <p class="ins__how">${ios ? html`오른쪽 아래(또는 위) ${ic('dots')}·${ic('share')} 버튼 → <b>Safari로 열기</b> 또는 <b>브라우저로 열기</b>` : html`오른쪽 위 ${ic('dots')} → <b>다른 브라우저로 열기</b> 또는 <b>Chrome으로 열기</b>`}</p>
    <div class="ins__acts"><button class="btn btn--light" type="button" data-ins="out">Chrome으로 열기</button><button class="btn btn--line" type="button" data-ins="copy">주소 복사</button></div>`;
  return html`<div class="ins__tabs" role="tablist" aria-label="기기">${Object.entries(TABS).map(([k, l]) => html`<button type="button" role="tab" data-ins-tab="${k}" aria-selected="${k === tab}">${l}</button>`)}</div>
    ${prompt && tab !== 'iphone' ? html`<button class="btn btn--light ins__one" type="button" data-ins="prompt">지금 설치하기</button><p class="ins__or">또는 직접 설치</p>` : ''}
    ${STEPS[tab]()}
    <p class="ins__note">구글 앱·카카오톡·네이버 앱 안에서 열면 설치되지 않습니다. ${tab === 'iphone' ? 'Safari 또는 Chrome' : 'Chrome'}에서 열어 주세요.</p>`;
}
let rel = null; // 펼친 안내는 휴대폰 뒤로 버튼으로 접힌다
function draw() {
  if (!box) return;
  if (open && !rel) rel = onBack(() => { rel = null; open = false; draw(); });
  else if (!open && rel) { rel(); rel = null; }
  const one = prompt && !inApp && !ios;
  set(box, html`<div class="ins__bar"><img src="${new URL('../../assets/icons/icon-192.png?v=4', import.meta.url).href}" alt="" width="40" height="40">
      <p><b>PARTNERS 앱</b><span>${inApp ? `${appName}에서는 설치 불가` : '홈 화면에 설치하기'}</span></p>
      ${one && !open ? html`<button class="ins__go" type="button" data-ins="prompt">설치</button>` : html`<button class="ins__go" type="button" data-ins="toggle" aria-expanded="${open}" aria-controls="insBody">${open ? '접기' : '방법 보기'}</button>`}
      <button class="ins__x" type="button" data-ins="close" aria-label="설치 안내 닫기">✕</button></div>
    <div class="ins__body" id="insBody" ${open ? '' : html`hidden`}>${open ? body() : ''}</div>
    ${inApp ? '' : html`<div class="ins__foot"><button class="ins__off" type="button" data-ins="off">다시 보지 않기</button></div>`}`);
}
function close() { rel?.(); rel = null; box?.remove(); box = null; document.body.classList.remove('has-ins'); }

// expand: 하단 '앱 설치 방법'에서 열 때는 바로 펼친다
export function showInstall(expand = false) {
  if (!phone || standalone() || window.parent !== window) return;
  open = expand;
  if (!box) {
    box = document.createElement('aside'); box.className = 'ins'; box.setAttribute('aria-label', '앱 설치 안내');
    box.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.ins;
      if (b.dataset.insTab) { tab = b.dataset.insTab; draw(); $(`[data-ins-tab="${tab}"]`, box)?.focus(); }
      else if (a === 'toggle') { open = !open; draw(); }
      // ✕는 이번 방문에만, 다시 보지 않기는 이 기기에 기억한다. 메뉴의 '앱 설치 방법'으로 언제든 다시 연다
      else if (a === 'close') { hideNow(); close(); }
      else if (a === 'off') { setOff(); close(); }
      else if (a === 'prompt' && prompt) { const p = prompt; prompt = null; p.prompt(); const r = await p.userChoice.catch(() => null); if (r?.outcome === 'accepted') { setOff(); close(); } else draw(); }
      else if (a === 'out') openOutside();
      else if (a === 'copy') copy(b);
    });
    document.body.append(box); document.body.classList.add('has-ins');
  }
  draw();
}
// 처음 몇 초는 화면을 보게 두고 띄운다
// 설치 방법(단계)은 펼친 채로 보여 준다. ✕로 끈다
export function autoInstall() {
  // 카카오톡 등에서 'Chrome으로 열기'로 넘어온 경우: 예전에 닫았어도 바로 펼친다
  const q = new URLSearchParams(location.search);
  if (q.get('ins') === '1') { q.delete('ins'); history.replaceState(history.state, '', location.pathname + (String(q) ? '?' + q : '') + location.hash); if (!standalone()) return setTimeout(() => showInstall(true), 600); }
  if (standalone() || off() || window.parent !== window) return;
  setTimeout(() => showInstall(true), 1500);
}
