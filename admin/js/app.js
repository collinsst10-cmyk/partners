import { withPageDeadline } from '../../js/core/page-loading.js';
import { $, $$, set, html, toast } from '../../js/core/util.js';
import { configured, emulator, demo, demoStore } from '../../js/core/firebase.js';
import * as api from './api.js';
import { guard, confirmBox, busy } from './ui.js';
import { resolve, PERM_OF } from './menu.js';
import { sideHtml, bindSide, markSide, pageTabs } from './side.js';
import { listLeads } from './data.js';
import { canDemo } from '../../js/core/demo-flag.js';

const app = $('#app');
// 고객용은 실제 고객 홈페이지로, 관리용은 이 화면으로
const modeSwitch = () => html`<div class="seg mode" role="group" aria-label="화면 전환"><a href="../?view=customer">고객용</a><a href="#/" aria-current="true">관리용</a></div>`;

function loginView(msg = '') {
  set(app, html`<main class="login"><p class="wordmark">PARTNERS</p><h1>관리자 로그인</h1>${emulator ? html`<p class="warnline">테스트 서버에 연결되어 있습니다</p>` : ''}
    <form id="lf"><label class="f"><span>이메일 또는 직원 ID</span><input name="email" type="text" inputmode="email" autocapitalize="none" spellcheck="false" autocomplete="username" required></label>
    <label class="f"><span>비밀번호</span><input name="pw" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert">${msg}</p><button class="btn btn--main">로그인</button><button class="btn btn--text" type="button" id="reset">비밀번호 재설정 메일 받기</button>${canDemo ? html`<a class="btn btn--text" href="?demo=1#/">예시로 둘러보기</a>` : ''}</form></main>`);
  const f = $('#lf'), err = $('.err', f);
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = '';
    await busy($('.btn--main', f), '확인 중', async () => {
      try { await api.login(f.email.value.trim(), f.pw.value); }
      catch (x) { err.textContent = /too-many/.test(x.code) ? '시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.' : /network/.test(x.code) ? '인터넷 연결을 확인해 주세요.' : '이메일(ID) 또는 비밀번호가 맞지 않습니다.'; }
    });
  };
  $('#reset').onclick = async () => {
    const em = f.email.value.trim(); if (!em) { err.textContent = '이메일을 먼저 입력해 주세요.'; return f.email.focus(); }
    try { await api.resetPassword(em); toast('등록된 이메일이면 재설정 메일이 전송됩니다'); } catch { toast('요청하지 못했습니다. 이메일 주소를 확인해 주세요.', 'bad'); }
  };
}
function shell(u) {
  set(app, html`<header class="hd"><button class="icon hd__menu" type="button" id="mbtn" aria-label="메뉴" aria-expanded="false" aria-controls="side"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
      <p class="hd__crumb"><span id="mgroup"></span><b id="mtitle"></b></p>${demo ? html`<span class="demobar"><b>예시 미리보기</b><a href="#" data-demo-reset>처음 상태로</a><a href="?demo=0#/" data-demo-end>끝내기</a></span>` : html`${emulator ? html`<span class="warnline">테스트 서버</span>` : ''}${canDemo ? html`<a class="demolink" data-demolink href="?demo=1#/" title="등록한 자료가 없어도 이 화면이 어떻게 보이는지 예시로 확인합니다">예시로 보기</a>` : ''}`}
      <a class="hd__new" id="newleads" href="#/customers/buy" hidden></a>${modeSwitch()}
      ${api.can('cars') ? html`<a class="icon" href="#/vehicles/new" aria-label="신규 차량 등록" title="신규 차량 등록"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></a>` : ''}</header>
    ${sideHtml(html`${!demo && canDemo ? html`<a class="side__lnk" data-demolink href="?demo=1#/">이 화면 예시로 보기</a>` : ''}<p>${api.idOf(u.email) || u.email} · ${u.kind === 'owner' ? '대표' : u.kind === 'staff' ? '직원' : u.owner ? '개발자(대표 권한)' : '개발자'}</p><button class="btn btn--text" type="button" id="out">로그아웃</button>`)}
    <div class="scrim" id="scrim"></div><main class="page" id="page" tabindex="-1"></main>`);
  bindSide();
  if (demo) demoStore().then(m => m.bindEnd($('.hd')));
  newLeads();
  const tog = o => { document.body.classList.toggle('menu-open', o); $('#mbtn').setAttribute('aria-expanded', o); };
  $('#mbtn').onclick = () => tog(!document.body.classList.contains('menu-open'));
  $('#scrim').onclick = () => tog(false); $('#side').addEventListener('click', e => { if (e.target.closest('a')) tog(false); });
  $('#out').onclick = async () => { if (guard.dirty?.() && !await confirmBox('저장하지 않은 내용이 있습니다', '로그아웃하면 변경한 내용이 사라집니다.', '로그아웃', true)) return; guard.dirty = null; api.logout(); };
}
// 상단 헤더의 신규 접수 알림. 화면을 옮길 때 확인한다
async function newLeads() {
  if (!api.can('talk')) return;
  try {
    const n = (await listLeads()).filter(l => l.status === 'new'), a = $('#newleads'); if (!a) return;
    a.hidden = !n.length; a.textContent = `신규 접수 ${n.length}`; if (n.length) a.href = `#/customers/${n[0].type}`;
  } catch {}
}
let shown = '', seq = 0, back = false, checked = Date.now();
async function route() {
  const h = location.hash || '#/';
  if (back) { back = false; return; }
  if (guard.dirty?.() && shown !== h) {
    back = true; location.hash = shown;
    if (!await confirmBox('저장하지 않은 내용이 있습니다', '이 화면을 떠나면 변경한 내용이 사라집니다.', '나가기', true)) return;
    guard.dirty = null; location.hash = h; return;
  }
  guard.dirty = null; shown = h;
  // v5.13: 배포로 파일이 바뀌었으면 새로 받아 다시 연다(예전 화면과 새 메뉴가 섞이지 않게)
  import('./fresh.js').then(m => m.check(() => !!guard.dirty?.())).catch(() => {});
  const r = resolve(h);
  const my = ++seq, page = $('#page'); if (!page) return;
  markSide(r);
  // v5.3 직원 권한: 꺼진 메뉴·대표 전용 화면은 주소로 들어와도 열지 않는다(매출·채팅·직원 관리는 보안 규칙도 막는다)
  if (!api.can(PERM_OF[r.group]) || (r.p?.boss && !api.isBoss())) {
    $('#mgroup').textContent = ''; $('#mtitle').textContent = r.label;
    return set(page, html`<div class="view"><div class="nodata"><b>이 메뉴는 권한이 없습니다</b><p>필요하면 대표에게 회원관리 › 직원 관리에서 켜 달라고 요청해 주세요.</p><a class="btn" href="#/">HOME으로</a></div></div>`);
  }
  $('#mgroup').textContent = r.group === 'HOME' || r.group === r.label ? '' : r.kids ? `${r.group} / ${r.tile}` : r.group; $('#mtitle').textContent = r.label;
  // 특정 차량이나 고객을 보던 중이면 그 목록의 예시로 보낸다
  const dh = /^#\/vehicles\/[a-z0-9]{12}$/.test(h) ? '#/vehicles' : h.replace(/\?(id|new)=.*/, '');
  $$('[data-demolink]').forEach(a => { a.href = `?demo=1${dh}`; });
  if (Date.now() - checked > 60000) { checked = Date.now(); newLeads(); }
  document.title = `${$('#mtitle').textContent} | PARTNERS BUSINESS`;
  // 다음 화면이 준비될 때까지 이전 화면을 조작할 수 없는 상태로 남겨 깜빡임을 막는다
  const prev = page.querySelector('.view');
  if (prev) { prev.className = 'view-prev'; prev.inert = true; page.setAttribute('aria-busy', 'true'); }
  else if (!page.querySelector('.view-prev')) set(page, html`<partners-loading layout="admin" route="${performance.now()}"></partners-loading>`);
  try {
    const alive = () => my === seq && page.isConnected;
    const box = document.createElement('div'); box.className = 'view';
    await withPageDeadline((async () => {
      const mod = await import(`./${r.mod}.js`);
      if (alive()) await mod.default(box, { id: r.id, q: r.q, p: r.p, label: r.label, alive });
    })());
    if (!alive()) return;
    const tb = pageTabs(r); if (tb) { const t = document.createElement('div'); set(t, tb); box.prepend(...t.childNodes); }
    page.removeAttribute('aria-busy');
    page.replaceChildren(box);
    scrollTo(0, 0);
    // HOME은 화면 단위 스크롤이라 떠날 때 스냅이 풀리며 조금 밀린다 → 그린 다음 다시 맨 위로(스냅이 늦게 풀리는 경우까지 두 번)
    const top = () => { if (alive() && scrollY < 80) scrollTo(0, 0); };
    requestAnimationFrame(top); setTimeout(top, 120);
  } catch (e) {
    console.error(e);
    if (my !== seq || !page.isConnected) return;
    ++seq;
    page.removeAttribute('aria-busy');
    set(page, html`<div class="note note--bad" role="alert"><b>화면을 불러오지 못했습니다</b><p>${api.errText(e)}</p><button class="btn" type="button" onclick="location.reload()">다시 시도</button></div>`);
  }
}
addEventListener('hashchange', () => { if (api.currentUser()) route(); });
// v5.14 같은 메뉴를 다시 누르면 그 화면을 처음 상태로(저장 안 한 내용이 있으면 먼저 묻는다)
addEventListener('admin:reenter', async () => {
  if (!api.currentUser()) return;
  if (guard.dirty?.() && !await confirmBox('저장하지 않은 내용이 있습니다', '이 화면을 떠나면 변경한 내용이 사라집니다.', '나가기', true)) return;
  guard.dirty = null; shown = ''; route();
});

if (!configured) set(app, html`<main class="login"><p class="wordmark">PARTNERS</p><h1>서버 연결이 필요합니다</h1><p class="muted">Firebase 프로젝트를 만든 뒤 js/config.js 에 웹 앱 설정을 입력하면 관리자 기능을 사용할 수 있습니다. 순서는 프로젝트의 SETUP.md 에 있습니다.</p></main>`);
else api.watchUser(u => {
  if (!u) { ++seq; guard.dirty = null; shown = ''; return loginView(); }
  if (u.error) return set(app, html`<main class="login"><h1>연결하지 못했습니다</h1><p class="muted">인터넷 연결을 확인해 주세요.</p><button class="btn btn--main" onclick="location.reload()">다시 시도</button></main>`);
  if (u.denied) { set(app, html`<main class="login"><p class="wordmark">PARTNERS</p><h1>관리자 권한이 없습니다</h1><p class="muted">${u.email} 계정은 관리자로 등록되어 있지 않습니다.</p><p class="muted">사용자 UID: ${u.uid}</p><p class="muted">대표가 회원관리 › 직원 관리에서 직원 ID를 만들어 주거나, MEMBERS 가입 계정을 직원으로 지정하면 들어올 수 있습니다.</p><button class="btn btn--main" id="o">다른 계정으로 로그인</button></main>`); $('#o').onclick = () => api.logout(); return; }
  shell(u); route();
  // PC에서 올린 사진도 업무앱과 같이 AI가 고객 화면 구도(잘림 방지 영역)를 뒤에서 맞춘다
  setTimeout(() => import('./autoframe.js').then(m => m.autoFrame()).catch(e => console.warn('사진 구도 자동 맞춤 실패', e)), 5000);
}).catch(e => { console.error(e); set(app, html`<main class="login"><h1>연결하지 못했습니다</h1><p class="muted">${api.errText(e)}</p><button class="btn btn--main" onclick="location.reload()">다시 시도</button></main>`); });
