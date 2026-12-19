// 직원 관리(v4.100, 회원관리 › 직원 관리, 대표만). 왼쪽 직원 목록 + 오른쪽 고른 직원의 구분·메뉴 권한·중지를 한 화면에서.
// 직원 추가 = 새 직원 ID 만들기(ID·비밀번호 계정) 또는 MEMBERS 가입 계정 지정(v4.64). 대표 지정은 보안을 위해 Firebase 콘솔에서만.
// 권한(users.perm)은 화면에서만 숨긴다. 매출·대표 채팅·직원 관리는 firestore.rules 가 대표만 허용한다(직원은 개발 기간 예외 없음)
import { $, html, set, toast, toMs, copyText } from '../../js/core/util.js';
import * as api from './api.js';
import { list } from './data.js';
import { head, act, confirmBox, busy, modal } from './kit.js';

export const roleName = api.roleOf;
const LOCK = ['매출·이익', '대표 채팅', '직원 관리'];
const how = (u, m) => u.loginId ? `ID ${u.loginId}` : m ? viaOf(m) : '이메일';
let pick = '';
// 로그인 방법(biz/js/members.js viaOf와 같은 기준)
const VIA = { 'oidc.kakao': '카카오', 'google.com': '구글', 'twitter.com': 'X', password: 'ID', phone: '휴대폰' };
const viaOf = m => VIA[m.via] || (m.loginId ? 'ID' : '휴대폰');

export default async function render(box, ctx) {
  const [us, ms] = await Promise.all([api.listUsers(), list('members').catch(() => [])]), me = api.currentUser(), boss = api.isBoss(), redo = () => render(box, ctx);
  const mOf = id => ms.find(m => m.id === id);
  const rows = us.filter(u => u.role === 'admin').sort((a, b) => (b.owner === true) - (a.owner === true) || (b.active === true) - (a.active === true) || (a.name || '').localeCompare(b.name || ''));
  if (!rows.some(u => u.id === pick)) pick = (rows.find(u => u.owner !== true && u.id !== me.uid) || rows[0])?.id || '';
  const u = rows.find(x => x.id === pick), fixed = !u || u.owner === true || u.id === me.uid, staff = u?.kind === 'staff', P = api.permOf(u);
  const name = x => x.name || mOf(x.id)?.name || '이름 없음';
  box.classList.add('fit');
  set(box, html`${head(ctx.label, '직원 ID를 만들고 직원마다 볼 수 있는 메뉴를 켜고 끕니다.', boss ? html`<button class="btn btn--main" type="button" id="add">직원 추가</button>` : '')}
    <div class="fit__main stf">
      <section class="stf__list" aria-label="직원 목록"><ul>${rows.map(x => html`<li><button type="button" data-u="${x.id}" ${x.id === pick ? 'aria-current="true"' : ''}>
        <span class="stf__av">${name(x)[0]}</span><span class="stf__m"><b>${name(x)}${x.id === me.uid ? html` <small class="tag">나</small>` : ''}</b><small>${roleName(x)} · ${how(x, mOf(x.id))}</small></span>
        <i class="stf__st ${x.active === true ? 'is-on' : ''}">${x.active === true ? '사용 중' : '중지'}</i></button></li>`)}</ul></section>
      <section class="stf__det">${!u ? html`<div class="nodata"><b>아직 직원이 없습니다</b><p>오른쪽 위 '직원 추가'로 직원 ID를 만들어 주세요.</p></div>` : html`
        <div class="stf__h"><div><h2>${name(u)}</h2><p class="muted">${roleName(u)} · ${how(u, mOf(u.id))}${u.active === true ? '' : ' · 중지됨'}</p></div>
          ${fixed || !boss ? '' : html`<button class="btn" type="button" id="onoff">${u.active === true ? '사용 중지' : '다시 사용'}</button>`}</div>
        ${fixed ? html`<p class="note">${u.owner === true ? '대표는 모든 메뉴를 씁니다. 대표 지정은 보안을 위해 Firebase 콘솔에서만 바꿉니다.' : '내 계정의 권한은 스스로 바꿀 수 없습니다.'}</p>` : html`
        <div class="stf__kind"><span>구분</span><div class="seg" role="group" aria-label="구분">${[['staff', '직원'], ['dev', '개발자']].map(([k, t]) => html`<button type="button" data-kind="${k}" aria-pressed="${(u.kind || 'dev') === k}" ${boss ? '' : 'disabled'}>${t}</button>`)}</div>
          <small class="muted">${staff ? '켠 메뉴만 보입니다.' : api.DEV_FULL ? '개발 기간에는 대표와 같은 권한입니다.' : '개발자 권한입니다.'}</small></div>
        <ul class="stf__perm">${api.PERMS.map(([k, t, d]) => html`<li><span><b>${t}</b><small>${d}</small></span><label class="sw"><input type="checkbox" data-perm="${k}" ${!staff || P[k] ? 'checked' : ''} ${staff && boss ? '' : 'disabled'} aria-label="${t}"><i></i></label></li>`)}
          ${LOCK.map(t => html`<li class="is-lock"><span><b>${t}</b><small>대표 전용</small></span><span class="muted">${staff ? '잠김' : api.DEV_FULL ? '개발 기간 허용' : '잠김'}</span></li>`)}</ul>`}`}
      </section>
    </div>`);

  box.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { pick = b.dataset.u; redo(); });
  $('#onoff', box)?.addEventListener('click', async () => {
    const on = u.active !== true;
    if (!on && !await confirmBox('직원 사용 중지', `${name(u)} 계정은 바로 업무앱과 관리자 화면에 들어올 수 없게 됩니다. 다시 사용으로 되돌릴 수 있습니다.`, '중지', true)) return;
    if (await act(() => api.saveStaff(u.id, { active: on }), on ? '다시 사용합니다' : '중지했습니다')) redo();
  });
  box.querySelectorAll('[data-kind]').forEach(b => b.onclick = async () => {
    const k = b.dataset.kind; if (k === (u.kind || 'dev')) return;
    if (k === 'dev' && !await confirmBox('개발자로 바꾸기', api.DEV_FULL ? '개발 기간에는 개발자가 매출·대표 채팅까지 대표와 같은 권한을 받습니다.' : '개발자는 모든 업무 메뉴를 봅니다.', '바꾸기')) return;
    if (await act(() => api.saveStaff(u.id, k === 'staff' ? { kind: k, perm: api.permOf(u) } : { kind: k }), '구분을 바꿨습니다')) redo();
  });
  box.querySelectorAll('[data-perm]').forEach(c => c.onchange = async () => {
    const next = { ...api.permOf(u), [c.dataset.perm]: c.checked };
    if (!await act(() => api.saveStaff(u.id, { perm: next }))) { c.checked = !c.checked; return; }
    u.perm = next; toast(c.checked ? '켰습니다' : '껐습니다', 'good');
  });
  $('#add', box)?.addEventListener('click', () => addStaff(us, ms, id => { pick = id; redo(); }));
}

/* 직원 추가: 새 ID 만들기 | MEMBERS 가입 계정에서 고르기 */
function addStaff(us, ms, done) {
  const on = new Set(us.filter(u => u.role === 'admin' && u.active === true).map(u => u.id));
  const cand = ms.filter(m => !m.loginId && !m.isTest && !on.has(m.id)).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)).slice(0, 40);
  const who = m => m.name || m.email || m.phone || '회원';
  const d = modal(html`<div class="modal__in stf-add"><h2>직원 추가</h2>
    <div class="seg" role="tablist"><button type="button" data-tab="id" aria-pressed="true">새 직원 ID</button><button type="button" data-tab="mem" aria-pressed="false">MEMBERS 가입 계정</button></div>
    <form data-pane="id" autocomplete="off"><div class="grid"><label class="f"><span>이름</span><input name="name" maxlength="20" required></label>
      <label class="f"><span>ID <small class="muted">영문 소문자·숫자 4~20자</small></span><input name="id" maxlength="20" autocapitalize="none" spellcheck="false" placeholder="예: staff01" required></label>
      <label class="f"><span>비밀번호 <small class="muted">8자 이상, 자동 생성</small></span><input name="pw" maxlength="40" value="${api.pwGen()}" required></label></div>
      <p class="muted">처음 켜지는 메뉴: 매물관리 · 상담·회원. 만든 뒤 오른쪽에서 바꿀 수 있어요.</p>
      <div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">ID 만들기</button></div></form>
    <div data-pane="mem" hidden><p class="muted">직원이 고객 화면 MEMBERS에 구글·카카오로 먼저 가입하면 여기에 보여요. 지정하면 업무앱·관리자 화면에 같은 방법으로 로그인해요.</p>
      ${cand.length ? html`<ul class="stf-add__mem">${cand.map(m => html`<li><span><b>${who(m)}</b><small class="muted">${viaOf(m)} · ${m.status === 'verified' ? '오너' : '일반'}</small></span><button class="btn btn--sm" type="button" data-m="${m.id}">직원으로</button></li>`)}</ul>` : html`<p class="nodata">지정할 회원이 없습니다.</p>`}</div></div>`, 'modal--form');
  d.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    d.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', x === b));
    d.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== b.dataset.tab; });
  });
  d.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
    const m = ms.find(x => x.id === b.dataset.m);
    await busy(b, '저장 중', async () => { if (await act(() => api.setStaff(m.id, true, m.name || ''), '직원으로 지정했습니다')) { d.close(); done(m.id); } });
  });
  const f = $('form', d);
  f.onsubmit = async e => {
    e.preventDefault(); const name = f.name.value.trim(), id = f.id.value.trim().toLowerCase(), pw = f.pw.value;
    if (!api.ID_RE.test(id)) return toast('ID는 영문 소문자로 시작하는 4~20자(영문·숫자)로 넣어 주세요', 'bad');
    if (us.some(u => u.loginId === id)) return toast('이미 있는 ID입니다', 'bad');
    if (pw.length < 8) return toast('비밀번호는 8자 이상으로 넣어 주세요', 'bad');
    await busy($('.btn--main', f), '만드는 중', async () => {
      try {
        const uid = await api.createIdAccount(id, pw); await api.setStaff(uid, true, name, { loginId: id });
        d.close(); done(uid); shown(name, id, pw);
      } catch (x) { console.error(x); toast(api.idErr(x), 'bad'); }
    });
  };
}
// 만든 ID·비밀번호는 이 창에서만 보인다(저장하지 않음)
export function shown(name, id, pw) {
  const site = new URL('../biz/', location.href).href, text = `[PARTNERS] 업무앱 직원 ID\n${name}님\nID: ${id}\n비밀번호: ${pw}\n${site}\n(이메일로 로그인 칸에 ID를 그대로 넣어 주세요)`;
  const d = modal(html`<div class="modal__in"><h2>직원 ID를 만들었습니다</h2><p class="muted">이 창을 닫으면 비밀번호를 다시 볼 수 없습니다. 지금 복사해서 직원에게 보내 주세요.</p>
    <dl class="stf-id"><dt>ID</dt><dd>${id}</dd><dt>비밀번호</dt><dd>${pw}</dd><dt>업무앱</dt><dd>${site}</dd></dl>
    <div class="modal__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" id="cp">ID·비밀번호 복사</button></div></div>`, 'modal--sm');
  $('#cp', d).onclick = async () => { await copyText(text); toast('복사했습니다', 'good'); };
}
