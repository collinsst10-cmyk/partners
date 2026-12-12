// PARTNERS Business: 대표·직원용 모바일 업무 앱. PC 관리자(/admin/)의 로그인·권한·데이터를 그대로 쓴다.
// 권한은 firestore.rules 가 지킨다(관리자: users.role == admin, active == true / 상담 채팅: users.owner == true).
import { $, html, set, toast } from '../../js/core/util.js';
import { configured, demo } from '../../js/core/firebase.js';
import * as api from '../../admin/js/api.js';
import { loading, fail } from './ui.js';

const app = $('#app');
const VIEWS = { today: () => import('./today.js'), talk: () => import('./talk.js'), cars: () => import('./cars.js'), reg: () => import('./cars.js'), car: () => import('./cars.js'), new: () => import('./cars.js'), shoot: () => import('./shoot.js'), stats: () => import('./stats.js'), ops: () => import('./ops.js') };
const TABS = [
  ['today', 'HOME', 'M3 10l9-7 9 7v10H3z'],
  ['cars', '매물관리', 'M2 16v-4l4-1 3-4h7l4 4 2 1v4h-3m-4 0H9m-4 0H2m7 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0m10 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0'],
  ['talk', '상담문의', 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4A8.5 8.5 0 1 1 21 11.5z'],
  ['stats', '시장분석', 'M4 4v16h16M7 15l4-4 3 2 6-7m-4 0h4v4'],
  ['ops', '운영관리', 'M3 8h5m4 0h9M3 16h11m4 0h3M8 5v6m10 2v6'],
];
const TAB_OF = { car: 'cars', new: 'cars', shoot: 'cars', reg: 'cars' };
export const state = { me: null, unread: 0 };

let token = 0, cleanup = null, stopChat = null;

// 시작 화면: 로그인 화면이나 첫 화면 자료가 준비되면 바로 걷는다(인위적 대기 없음). 서버가 늦어도 10초 뒤엔 걷는다
function splashDone() { const s = $('#splash'); if (!s || s.dataset.out) return; s.dataset.out = 1; s.classList.add('splash--out'); setTimeout(() => s.remove(), 400); }
setTimeout(splashDone, 10000);

function shell() {
  set(app, html`<main id="view" class="view"></main>
    <div class="tab-dock"><nav class="tabbar" aria-label="메뉴">${TABS.map(([k, t, d]) => html`<a href="#/${k === 'cars' ? 'reg' : k}" data-tab="${k}" aria-label="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span aria-hidden="true">${t}</span>${k === 'talk' ? html`<b id="unread" hidden></b>` : ''}</a>`)}</nav></div>`);
  $('.tabbar').addEventListener('click', e => {
    const home = e.target.closest('[data-tab="today"][aria-current]');
    if (!home || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const dashboard = $('.business-home');
    if (!dashboard) return;
    e.preventDefault();
    dashboard.dispatchEvent(new Event('reset-home'));
  });
}
function badge() { const b = $('#unread'); if (b) { b.hidden = !state.unread; b.textContent = state.unread > 9 ? '9+' : state.unread || ''; } }

async function route() {
  const my = ++token, parts = (location.hash.replace(/^#\/?/, '') || 'today').split('/').map(decodeURIComponent);
  const name = VIEWS[parts[0]] ? parts[0] : 'today', tab = TAB_OF[name] || name;
  document.querySelectorAll('.tabbar a').forEach(a => a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try { cleanup?.(); } catch {} cleanup = null;
  // 화면마다 새 상자를 써서 이전 화면의 이벤트가 남지 않게 한다
  const old = $('#view'), box = old.cloneNode(false); old.replaceWith(box); set(box, loading()); box.className = 'view view--' + name; scrollTo(0, 0);
  splashDone();
  try {
    const m = await VIEWS[name]();
    if (my !== token) return;
    const r = await m.default(box, { parts, name, me: state.me, alive: () => my === token });
    if (my === token) cleanup = typeof r === 'function' ? r : null; else if (typeof r === 'function') r();
  } catch (e) { console.error(e); if (my === token) set(box, fail(e)); }
  if (my === token) splashDone();
}

// 새 상담 채팅 수(대표 계정만 읽을 수 있다)
async function watchUnread() {
  if (!state.me?.owner) return;
  const chat = await import('../../js/core/chat.js');
  let seen = null;
  stopChat = await chat.watchAll(list => {
    if (!list) return;
    state.chats = list; // HOME이 상담 목록을 다시 구독하지 않고 이것을 쓴다
    const wait = list.filter(c => c.ownerNew && c.status !== 'closed');
    // 앱을 켜 둔 동안 새 상담 요청·새 메시지가 오면 바로 알린다(휴대폰 푸시는 다음 단계)
    if (seen) { const fresh = wait.filter(c => !seen.has(c.id + ':' + (c.lastAt?.seconds || 0))); if (fresh.length && !location.hash.includes(fresh[0].id)) { toast(`새 상담: ${fresh[0].name || '고객'} · ${String(fresh[0].lastText || '').slice(0, 30)}`); navigator.vibrate?.(200); } }
    seen = new Set(wait.map(c => c.id + ':' + (c.lastAt?.seconds || 0)));
    state.unread = wait.length; badge();
  }).catch(() => null);
}

function login(msg = '') {
  ++token;
  cleanup?.(); cleanup = null; state.me = null; state.unread = 0; state.chats = null;
  removeEventListener('hashchange', route);
  stopChat?.(); stopChat = null;
  set(app, html`<section class="login">
    <img src="../assets/icons/icon-192.png?v=4" alt="" width="64" height="64">
    <h1>PARTNERS <b>Business</b></h1><p class="muted">대표·직원 전용 업무 앱입니다. PC 관리자와 같은 계정으로 로그인하세요.</p>
    ${msg ? html`<p class="note note--bad">${msg}</p>` : ''}
    ${configured ? html`<form id="lf" class="card form">
      <label class="f"><span>이메일</span><input name="email" type="email" autocomplete="username" required inputmode="email"></label>
      <label class="f"><span>비밀번호</span><input name="pw" type="password" autocomplete="current-password" required></label>
      <button class="btn btn--main btn--block" type="submit">로그인</button>
      <button class="btn btn--text" type="button" id="reset">비밀번호를 잊었어요</button></form>` : html`<p class="note note--bad">서버 설정 전입니다.</p>`}
  </section>`);
  splashDone();
  const f = $('#lf'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('button[type=submit]', f); b.disabled = true; b.textContent = '확인 중…';
    try { await api.login(f.email.value.trim(), f.pw.value); } catch (err) { b.disabled = false; b.textContent = '로그인'; toast(api.errText(err), 'bad'); }
  };
  $('#reset').onclick = async () => { const em = f.email.value.trim(); if (!em) return toast('이메일을 먼저 입력해 주세요', 'bad'); try { await api.resetPassword(em); toast('비밀번호 재설정 메일을 보냈습니다'); } catch (err) { toast(api.errText(err), 'bad'); } };
}

export async function logout() { stopChat?.(); stopChat = null; await api.logout(); }

api.watchUser(me => {
  if (!me) return login();
  if (me.denied) return login(`${me.email} 계정에는 관리자 권한이 없습니다. 대표에게 권한을 요청해 주세요.`);
  if (me.error) return login('계정 정보를 확인하지 못했습니다. 인터넷 연결을 확인해 주세요.');
  const first = !state.me; state.me = me;
  if (first) { shell(); watchUnread(); addEventListener('hashchange', route); setTimeout(() => api.fixPhotoCache().catch(e => console.warn('사진 보관 기간 정리 실패', e)), 8000); }
  route();
}).catch(e => { console.error(e); login('서버에 연결하지 못했습니다.'); });

if ('serviceWorker' in navigator && !demo && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
