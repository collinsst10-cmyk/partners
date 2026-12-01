import { $, $$, set, html, toast } from '../../js/core/util.js';
import { configured, emulator } from '../../js/core/firebase.js';
import * as api from './api.js';
import { guard, confirmBox, busy } from './ui.js';

// 메뉴를 추가하려면 이 목록과 pages에 항목을 더하면 된다
const MENU = [
  { to: '#/', label: '운영 현황' },
  { to: '#/vehicles', label: '판매 차량 관리', sub: [{ to: '#/vehicles', label: '전체 차량' }, { to: '#/vehicles/new', label: '신규 차량 등록' }, { to: '#/vehicles?f=sold', label: '판매 완료 차량' }] },
  { to: '#/featured', label: '추천 차량 관리' },
  { to: '#/home', label: '홈페이지 관리' },
  { to: '#/dealer', label: '딜러 정보 관리' },
  { to: '#/settings', label: '환경 설정' },
];
const pages = {
  '': () => import('./dashboard.js'), vehicles: () => import('./vehicles.js'), new: () => import('./editor.js'), edit: () => import('./editor.js'),
  featured: () => import('./featured.js'), home: () => import('./home.js'), dealer: () => import('./dealer.js'), settings: () => import('./settings.js'),
};
const app = $('#app');

function loginView(msg = '') {
  set(app, html`<main class="login"><p class="wordmark">PARTNERS</p><h1>관리자 로그인</h1>${emulator ? html`<p class="warnline">테스트 서버에 연결되어 있습니다</p>` : ''}
    <form id="lf"><label class="f"><span>이메일</span><input name="email" type="email" autocomplete="username" required></label>
    <label class="f"><span>비밀번호</span><input name="pw" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert">${msg}</p><button class="btn btn--main">로그인</button><button class="btn btn--text" type="button" id="reset">비밀번호 재설정 메일 받기</button></form></main>`);
  const f = $('#lf'), err = $('.err', f);
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    await busy($('.btn--main', f), '확인 중', async () => {
      try { await api.login(f.email.value.trim(), f.pw.value); }
      catch (x) { err.textContent = /too-many/.test(x.code) ? '시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.' : /network/.test(x.code) ? '인터넷 연결을 확인해 주세요.' : '이메일 또는 비밀번호가 맞지 않습니다.'; }
    });
  };
  $('#reset').onclick = async () => {
    const em = f.email.value.trim(); if (!em) { err.textContent = '이메일을 먼저 입력해 주세요.'; return f.email.focus(); }
    try { await api.resetPassword(em); toast('등록된 이메일이면 재설정 메일이 전송됩니다'); } catch { toast('요청하지 못했습니다. 이메일 주소를 확인해 주세요.', 'bad'); }
  };
}
function shell(u) {
  set(app, html`<header class="mtop"><button class="icon" type="button" id="mbtn" aria-label="메뉴" aria-expanded="false" aria-controls="side"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><b id="mtitle">PARTNERS</b><a class="icon" href="#/vehicles/new" aria-label="신규 차량 등록"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></a></header>
    <aside class="side" id="side"><p class="wordmark">PARTNERS</p>${emulator ? html`<p class="warnline">테스트 서버</p>` : ''}
      <nav aria-label="관리자 메뉴">${MENU.map(m => html`<a href="${m.to}">${m.label}</a>${m.sub ? html`<div class="side__sub">${m.sub.map(s => html`<a href="${s.to}">${s.label}</a>`)}</div>` : ''}`)}</nav>
      <div class="side__end"><a href="../" target="_blank" rel="noopener">고객용 홈페이지 열기</a><p>${u.email}</p><button class="btn btn--text" type="button" id="out">로그아웃</button></div></aside>
    <div class="scrim" id="scrim"></div><main class="page" id="page" tabindex="-1"></main>`);
  const tog = o => { document.body.classList.toggle('menu-open', o); $('#mbtn').setAttribute('aria-expanded', o); };
  $('#mbtn').onclick = () => tog(!document.body.classList.contains('menu-open'));
  $('#scrim').onclick = () => tog(false); $('#side').addEventListener('click', e => { if (e.target.closest('a')) tog(false); });
  $('#out').onclick = async () => { if (guard.dirty?.() && !await confirmBox('저장하지 않은 내용이 있습니다', '로그아웃하면 변경한 내용이 사라집니다.', '로그아웃', true)) return; guard.dirty = null; api.logout(); };
}
let shown = '', seq = 0, back = false;
async function route() {
  const h = location.hash || '#/';
  if (back) { back = false; return; }
  if (guard.dirty?.() && shown !== h) {
    back = true; location.hash = shown;
    if (!await confirmBox('저장하지 않은 내용이 있습니다', '이 화면을 떠나면 변경한 내용이 사라집니다.', '나가기', true)) return;
    guard.dirty = null; location.hash = h; return;
  }
  guard.dirty = null; shown = h;
  const [path, qs] = h.slice(2).split('?'), seg = path.split('/').filter(Boolean), q = new URLSearchParams(qs || '');
  const key = seg[0] === 'vehicles' && seg[1] === 'new' ? 'new' : seg[0] === 'vehicles' && seg[1] ? 'edit' : seg[0] || '';
  const my = ++seq, page = $('#page'); if (!page) return;
  $$('.side nav a').forEach(a => { const t = a.getAttribute('href'); a.toggleAttribute('aria-current', t === h || (t === '#/vehicles' && !a.closest('.side__sub') && seg[0] === 'vehicles')); });
  const item = MENU.find(m => m.to === '#/' + (seg[0] || '')); $('#mtitle').textContent = key === 'new' ? '신규 차량 등록' : key === 'edit' ? '차량 수정' : item?.label || 'PARTNERS';
  document.title = `${$('#mtitle').textContent} | PARTNERS 관리자`;
  set(page, html`<p class="boot" role="status">불러오는 중입니다</p>`); scrollTo(0, 0);
  try {
    const mod = await (pages[key] || pages[''])(); if (my !== seq) return;
    const box = document.createElement('div'); box.className = 'view';
    await mod.default(box, { id: key === 'edit' ? seg[1] : null, q, alive: () => my === seq });
    if (my === seq) page.replaceChildren(box);
  } catch (e) { console.error(e); if (my === seq) set(page, html`<div class="note note--bad"><b>화면을 불러오지 못했습니다</b><p>${api.errText(e)}</p><button class="btn" onclick="location.reload()">다시 시도</button></div>`); }
}
addEventListener('hashchange', () => { if (api.currentUser()) route(); });

if (!configured) set(app, html`<main class="login"><p class="wordmark">PARTNERS</p><h1>서버 연결이 필요합니다</h1><p class="muted">Firebase 프로젝트를 만든 뒤 js/config.js 에 웹 앱 설정을 입력하면 관리자 기능을 사용할 수 있습니다. 순서는 프로젝트의 SETUP.md 에 있습니다.</p></main>`);
else api.watchUser(u => {
  if (!u) { guard.dirty = null; shown = ''; return loginView(); }
  if (u.error) return set(app, html`<main class="login"><h1>연결하지 못했습니다</h1><p class="muted">인터넷 연결을 확인해 주세요.</p><button class="btn btn--main" onclick="location.reload()">다시 시도</button></main>`);
  if (u.denied) { set(app, html`<main class="login"><p class="wordmark">PARTNERS</p><h1>관리자 권한이 없습니다</h1><p class="muted">${u.email} 계정은 관리자로 등록되어 있지 않습니다.</p><p class="muted">사용자 UID: ${u.uid}</p><button class="btn btn--main" id="o">다른 계정으로 로그인</button></main>`); $('#o').onclick = () => api.logout(); return; }
  shell(u); route();
}).catch(e => { console.error(e); set(app, html`<main class="login"><h1>연결하지 못했습니다</h1><p class="muted">${api.errText(e)}</p><button class="btn btn--main" onclick="location.reload()">다시 시도</button></main>`); });
