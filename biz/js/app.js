// PARTNERS Business: 대표·직원용 모바일 업무 앱. PC 관리자(/admin/)의 로그인·권한·데이터를 그대로 쓴다.
// 권한은 firestore.rules 가 지킨다(관리자: users.role == admin, active == true / 상담 채팅: users.owner == true).
import '../../js/core/back.js';
import { $, html, set, toast } from '../../js/core/util.js';
import { configured, demo, clearCache } from '../../js/core/firebase.js';
import * as api from '../../admin/js/api.js';
import { fail } from './ui.js';
import { withPageDeadline } from '../../js/core/page-loading.js';

const app = $('#app');
const VIEWS = { today: () => import('./today.js'), talk: () => import('./talk.js'), cars: () => import('./cars.js'), reg: () => import('./cars.js'), car: () => import('./cars.js'), new: () => import('./cars.js'), shoot: () => import('./shoot.js'), stats: () => import('./stats.js'), data: () => import('./analysis.js'), ops: () => import('./ops.js'), members: () => import('./members.js') };
const TABS = [
  ['today', 'HOME', 'M3 10l9-7 9 7v10H3z'],
  ['cars', '매물관리', 'M2.6 4.6C8.2 2.3 15.8 2.3 21.4 4.6L20.9 5.6C15.5 3.6 8.5 3.6 3.1 5.6ZM3.3 6.5C5.6 5.7 8.2 5.3 10.4 5.3L12 8.1 13.6 5.3C15.8 5.3 18.4 5.7 20.7 6.5 19.6 6.9 18.6 7.7 18 8.7 16.8 8.1 15.4 7.9 14.2 8L12 21.6 9.8 8C8.6 7.9 7.2 8.1 6 8.7 5.4 7.7 4.4 6.9 3.3 6.5Z'], // 테슬라 T(차 모양 아이콘 금지)
  ['talk', '상담문의', 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4A8.5 8.5 0 1 1 21 11.5z'],
  ['data', '데이터 분석', 'M4 4v16h16M7 15l4-4 3 2 6-7m-4 0h4v4'], // 시장분석을 합침(v3.53): 시장분석 아이콘 사용
  ['ops', '운영관리', 'M3 8h5m4 0h9M3 16h11m4 0h3M8 5v6m10 2v6'],
];
const PERM_TAB = { cars: 'cars', talk: 'talk', data: 'data', ops: 'ops' };
const TAB_OF = { car: 'cars', new: 'cars', shoot: 'cars', reg: 'cars', members: 'talk', stats: 'data' };
export const state = { me: null, unread: 0 };

let token = 0, cleanup = null, stopChat = null, stopLeads = null;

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
function badge() { dispatchEvent(new Event('biz:badge')); const n = (state.unread || 0) + (state.newLeads || 0), b = $('#unread'); if (b) { b.hidden = !n; b.textContent = n > 9 ? '9+' : n || ''; } document.querySelectorAll('.seg__n').forEach(x => { const k = { chat: state.unread, leads: (state.newLeads || 0) - (state.newBuy || 0), buy: state.newBuy }[x.dataset.n] || 0; x.hidden = !k; x.textContent = k > 9 ? '9+' : k || ''; }); }

async function route() {
  const my = ++token, parts = (location.hash.replace(/^#\/?/, '') || 'today').split('/').map(decodeURIComponent);
  // v4.100 직원 권한: 대표가 끈 메뉴는 탭에서 숨기고 주소로 들어와도 HOME을 연다(today = 누구나)
  let name = VIEWS[parts[0]] ? parts[0] : 'today', tab = TAB_OF[name] || name;
  if (!api.can(PERM_TAB[tab])) { name = 'today'; tab = 'today'; }
  document.querySelectorAll('.tabbar a').forEach(a => { a.hidden = !api.can(PERM_TAB[a.dataset.tab]); a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const old = $('#view'), started = performance.now();
  if (!old.children.length || old.querySelector('partners-loading')) {
    set(old, html`<partners-loading layout="business" route="${started}"></partners-loading>`);
  }
  let box = old;
  // 화면 파일을 처음 받을 때 0.2초 넘게 걸리면 앞 화면을 그대로 두지 않고 로딩을 띄운다(v4.57)
  const slow = setTimeout(() => { if (my === token && !old.querySelector('partners-loading')) { try { cleanup?.(); } catch {} cleanup = null; set(old, html`<partners-loading layout="business" route="${started}"></partners-loading>`); } }, 200);
  try {
    const m = await withPageDeadline(VIEWS[name]()).finally(() => clearTimeout(slow));
    if (my !== token) return;
    try { cleanup?.(); } catch {} cleanup = null;
    box = old.cloneNode(false);
    box.className = 'view view--' + name;
    set(box, html`<partners-loading layout="business" route="${started}"></partners-loading>`);
    old.replaceWith(box);
    scrollTo(0, 0);
    const r = await withPageDeadline(m.default(box, { parts, name, me: state.me, alive: () => my === token }));
    if (my === token) {
      box.querySelector('partners-loading')?.remove();
      cleanup = typeof r === 'function' ? r : null;
    } else if (typeof r === 'function') r();
  } catch (e) {
    console.error(e);
    if (my !== token) return;
    ++token;
    try { cleanup?.(); } catch {} cleanup = null;
    // Detach the failed view so a late response cannot overwrite the retry screen.
    const error = box.cloneNode(false);
    box.replaceWith(error);
    set(error, fail(e));
  }
}

// 열어 본 새 문의는 이 기기에서 숫자에서 뺀다(상태는 대표가 바꿀 때까지 '신규' 그대로)
const READ = 'biz-read-leads';
let newList = [];
const readSet = () => { try { return new Set(JSON.parse(localStorage.getItem(READ) || '[]')); } catch { return new Set(); } };
function countNew() { const r = readSet(), u = newList.filter(l => !r.has(l.id)); state.newLeads = u.length; state.newBuy = u.filter(l => l.type === 'sell').length; badge(); }
export function markLeadRead(id) {
  const r = readSet(); if (r.has(id)) return; r.add(id);
  const live = new Set(newList.map(l => l.id)); // 신규가 아닌 것은 지워 작게 유지
  try { localStorage.setItem(READ, JSON.stringify([...r].filter(x => x === id || live.has(x)))); } catch { /* 저장 불가 */ }
  countNew();
}
// 새 문의·방문 예약: 앱을 켜 둔 동안 바로 알리고, 현황·목록을 새로 불러온다(휴대폰 푸시는 다음 단계)
async function watchLeads() {
  const chat = await import('../../js/core/chat.js'), { LEAD_TYPES } = await import('../../js/core/model.js');
  let seen = null;
  stopLeads = await chat.watchNewLeads(list => {
    if (!list) return;
    const fresh = seen ? list.filter(l => !seen.has(l.id)) : [];
    seen = new Set(list.map(l => l.id)); newList = list; countNew();
    if (!fresh.length) return;
    const l = fresh[0], d = l.detail || {}, when = [d.visitDate && d.visitDate.slice(5).replace('-', '/'), d.visitTime].filter(Boolean).join(' ');
    toast(`새 ${l.type === 'buy' && l.detail?.kind === '구매 의사' ? '구매 신청' : LEAD_TYPES[l.type] || '문의'}: ${l.name || '고객'}${when ? ` · ${when}` : ''}`); navigator.vibrate?.(200);
    clearCache(); dispatchEvent(new Event('biz:leads'));
    if (/^#?\/?(today|talk)?(\/(leads|buy).*)?$/.test(location.hash) || location.hash === '') route();
  }).catch(() => null);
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
  stopChat?.(); stopChat = null; stopLeads?.(); stopLeads = null; state.newLeads = 0;
  set(app, html`<section class="login">
    <img src="../assets/icons/icon-192.png?v=4" alt="" width="64" height="64">
    <h1>PARTNERS <b>Business</b></h1><p class="muted">대표·직원 전용 업무 앱입니다. MEMBERS에 가입한 계정으로 로그인하세요.</p>
    ${msg ? html`<p class="note note--bad">${msg}</p>` : ''}
    ${configured ? html`<div class="login__sso"><button class="btn btn--block" type="button" data-sso="kakao">카카오로 로그인</button><button class="btn btn--block" type="button" data-sso="google">구글로 로그인</button></div>
    <details class="login__mail"><summary>이메일·직원 ID로 로그인</summary><form id="lf" class="card form">
      <label class="f"><span>이메일 또는 직원 ID</span><input name="email" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required inputmode="email"></label>
      <label class="f"><span>비밀번호</span><input name="pw" type="password" autocomplete="current-password" required></label>
      <button class="btn btn--main btn--block" type="submit">로그인</button>
      <button class="btn btn--text" type="button" id="reset">비밀번호를 잊었어요</button></form></details>` : html`<p class="note note--bad">서버 설정 전입니다.</p>`}
  </section>`);
  const f = $('#lf'); if (!f) return;
  app.querySelectorAll('[data-sso]').forEach(b => b.onclick = async () => {
    b.disabled = true; try { await api.socialLogin(b.dataset.sso); } catch (err) { const t = api.loginErr(err); if (t) toast(t, 'bad'); } b.disabled = false;
  });
  f.onsubmit = async e => {
    e.preventDefault(); const b = $('button[type=submit]', f); b.disabled = true; b.textContent = '확인 중…';
    try { await api.login(f.email.value.trim(), f.pw.value); } catch (err) { b.disabled = false; b.textContent = '로그인'; toast(api.loginErr(err), 'bad'); }
  };
  $('#reset').onclick = async () => { const em = f.email.value.trim(); if (!em) return toast('이메일을 먼저 입력해 주세요', 'bad'); try { await api.resetPassword(em); toast('비밀번호 재설정 메일을 보냈습니다'); } catch (err) { toast(api.loginErr(err), 'bad'); } };
}

export async function logout() { stopChat?.(); stopChat = null; stopLeads?.(); stopLeads = null; await api.logout(); }

api.watchUser(me => {
  if (!me) return login();
  if (me.denied) return login(`${me.email || '이 계정'}은 아직 업무앱 직원이 아닙니다. 대표가 상담문의 › 회원 › 직원 관리에서 지정하면 들어올 수 있어요. 계정 번호: ${me.uid}`);
  if (me.error) return login('계정 정보를 확인하지 못했습니다. 인터넷 연결을 확인해 주세요.');
  const first = !state.me; state.me = me;
  if (first) { setTimeout(() => (window.requestIdleCallback || setTimeout)(() => new Set(Object.values(VIEWS)).forEach(f => f().catch(() => {}))), 2500); shell(); watchUnread(); watchLeads(); addEventListener('hashchange', route); setTimeout(() => import('../../admin/js/autoframe.js').then(m => m.autoFrame()).then(n => { if (n) toast(`AI가 사진 ${n}장의 고객 화면 구도를 맞췄어요`); }).catch(e => console.warn('사진 구도 자동 맞춤 실패', e)), 4000); setTimeout(() => api.fixPhotoCache().catch(e => console.warn('사진 보관 기간 정리 실패', e)), 8000); }
  else if (me.owner && !stopChat) watchUnread(); // 뒤에서 확인한 대표 여부가 바뀌었으면 상담 알림을 켜거나 끈다
  else if (!me.owner && stopChat) { stopChat(); stopChat = null; state.unread = 0; badge(); }
  route();
}, { fast: true }).catch(e => { console.error(e); login('서버에 연결하지 못했습니다.'); });

if ('serviceWorker' in navigator && !demo && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (demo) import('../../js/core/demo.js').then(m => m.bizMark()).catch(() => {}); // 예시 미리보기 표시(v4.30)
