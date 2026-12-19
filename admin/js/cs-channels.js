// CONTENT STUDIO 채널 연결 관리(v5.100 SNS PHASE 01, docs/SNS_OPERATIONS.md). 주소 #/cs/channels (설정 아이콘 안)
// 관리자 로그인과 SNS 계정은 별개: 연결한 사람(관리자)과 연결된 SNS 계정을 따로 보여 준다. 연결 전·확인 전은 숫자 대신 상태로 표시.
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { confirmBox, busy } from './ui.js';
import * as api from './api.js';
import { sec } from './kit.js';
import * as D from './cs-data.js';

// 자리(slot) 정의는 서버 functions/lib/sns/accounts.js SLOTS와 같다
export const SLOTS = [
  ['youtube_main', 'youtube', 'owner', '대표 채널', '대표가 운영하는 기존 채널이에요. 이 채널만 연결돼요.'],
  ['instagram_test', 'instagram', 'test', '테스트 계정', '개발자 계정으로 기능을 먼저 확인해요. 자동 게시는 항상 꺼져 있고, 게시할 때마다 따로 승인해요.'],
  ['instagram_main', 'instagram', 'owner', '사업용 계정', '사업용 계정이 준비되면 연결해요. 테스트 계정과 기록이 섞이지 않아요.'],
];
const ICON = {
  youtube: html`<svg class="snc-ico" viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5.5" fill="#FF0000"/><path d="M11.2 5.6v8.8l7.4-4.4z" fill="#fff"/></svg>`,
  instagram: html`<svg class="snc-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><radialGradient id="snig" cx="30%" cy="107%" r="150%"><stop offset="0" stop-color="#FDF497"/><stop offset=".05" stop-color="#FDF497"/><stop offset=".45" stop-color="#FD5949"/><stop offset=".6" stop-color="#D6249F"/><stop offset=".9" stop-color="#285AEB"/></radialGradient></defs><rect width="24" height="24" rx="6.5" fill="url(#snig)"/><rect x="5.2" y="5.2" width="13.6" height="13.6" rx="4" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" stroke-width="1.7"/><circle cx="16.4" cy="7.6" r="1" fill="#fff"/></svg>`,
};
const NAME = { youtube: 'YouTube', instagram: 'Instagram' };
const STATE = { connected: ['연결됨', 'on'], reauth: ['재승인 필요', 'bad'], limited: ['API 한도', 'warn'], error: ['확인 실패', 'warn'], disconnected: ['연결 해제됨', 'off'], none: ['연결 전', 'off'] };
const RESULT = { connected: ['연결했어요', 'good'], swapped: ['계정을 바꿨어요. 예전 계정의 예약 게시는 멈췄어요', 'good'], denied: ['승인을 취소했거나 권한이 없어요', 'bad'], scope: ['필요한 권한이 모두 허용되지 않았어요. 다시 연결해 모두 허용해 주세요', 'bad'], channel: ['대표 채널이 아닌 계정이에요. 채널을 소유한 Google 계정(브랜드 계정)을 골라 주세요', 'bad'], type: ['Instagram 프로페셔널(비즈니스·크리에이터) 계정만 연결할 수 있어요', 'bad'], dup: ['이미 다른 자리에 연결된 계정이에요', 'bad'], expired: ['연결 시간이 지났어요. 다시 눌러 주세요', 'bad'], error: ['연결하지 못했어요. 잠시 뒤 다시 시도해 주세요', 'bad'] };
const STAGE = { read: '정보·성과', publish: '정보·성과·게시', manage: '전체 관리' };
const when = t => { if (!t) return '-'; const d = new Date(+t); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const left = t => { if (!t) return ''; const d = Math.floor((+t - Date.now()) / 86400e3); return d < 0 ? '권한 만료' : `권한 ${d}일 남음 · 자동 연장`; };
const n = v => v == null ? '-' : num(v);

// 설정 화면 맨 위 한 줄 요약에도 쓴다
export async function channelSummary() {
  const A = await D.snsAccounts().catch(() => ({}));
  return html`<div class="snc-sum">${SLOTS.map(([k, p, , l]) => { const a = A[k], s = STATE[a?.extId ? a.state : 'none'] || STATE.none; return html`<a href="#/cs/channels" class="snc-chip">${ICON[p]}<span>${l}</span><i class="snc-st snc-st--${s[1]}">${a?.extId && a.state === 'connected' ? a.handle || a.name : s[0]}</i></a>`; })}<a class="btn" href="#/cs/channels">채널 연결 관리</a></div>`;
}

export async function channelsScreen(box, { nav, lead }) {
  const u = api.currentUser() || {}, owner = u.kind === 'owner', staff = u.kind === 'staff';
  const may = role => !staff && (owner || role === 'test');
  const [A, setup] = await Promise.all([D.snsAccounts().catch(() => ({})), D.runSns({ action: 'setup' }).catch(() => null)]);
  const card = ([k, p, role, label, desc]) => {
    const a = A[k], on = !!a?.extId && a.state !== 'disconnected', st = STATE[on ? a.state : a?.state === 'disconnected' ? 'disconnected' : 'none'] || STATE.error, ok = setup?.[p], can = may(role);
    return html`<article class="snc" data-slot="${k}">
      <header>${ICON[p]}<div><b>${label}</b><small>${NAME[p]}</small></div><i class="snc-st snc-st--${st[1]}">${st[0]}</i></header>
      ${on ? html`<div class="snc-who">${a.avatar ? html`<img src="${a.avatar}" alt="" width="44" height="44" referrerpolicy="no-referrer" loading="lazy">` : html`<span class="snc-av" aria-hidden="true">${(a.name || '?').slice(0, 1)}</span>`}<div><b>${a.name || '이름 없음'}</b><small>${a.handle || a.extId}</small></div></div>
        <dl class="snc-num"><div><dt>${p === 'youtube' ? '구독자' : '팔로워'}</dt><dd>${a.followers == null ? html`<span class="cs-off">${p === 'youtube' ? '비공개' : '받기 전'}</span>` : n(a.followers)}</dd></div><div><dt>${p === 'youtube' ? '영상' : '게시물'}</dt><dd>${n(a.media)}</dd></div><div><dt>권한</dt><dd>${STAGE[a.stage] || '-'}</dd></div></dl>
        <p class="muted small snc-meta">마지막 확인 ${when(a.lastSync)}${can ? html` <button class="snc-link" type="button" data-a="check">지금 확인</button>` : ''}${a.tokenExp ? html`<br>${left(a.tokenExp)}` : ''}${a.state === 'limited' ? html`<br>잠시 뒤 자동으로 다시 확인해요` : a.err && a.state !== 'connected' ? html`<br>${a.err}` : ''}${a.scopesUnsure ? html`<br>허용 범위 확인 필요` : ''}</p>`
      : html`<p class="muted small snc-desc">${desc}</p>${ok === false ? html`<p class="snc-need">${p === 'youtube' ? 'Google OAuth 클라이언트 설정이 필요해요(설정 안내 참고).' : '아래에 Instagram 앱 ID·시크릿을 먼저 등록해 주세요.'}</p>` : ''}`}
      <div class="snc-btns">${!can ? html`<span class="muted small">${staff ? '직원 계정은 볼 수만 있어요' : '대표 계정만 연결할 수 있어요'}</span>`
        : on ? html`${a.state === 'connected' && a.stage !== 'publish' ? html`<button class="btn" type="button" data-a="publish" title="게시 기능을 쓸 때 추가로 허용해요">게시 권한 추가</button>` : ''}<button class="btn ${a.state === 'connected' ? '' : 'btn--main'}" type="button" data-a="again">${a.state !== 'connected' ? '다시 승인' : k === 'youtube_main' ? '재승인' : '계정 바꾸기'}</button><button class="btn btn--text snc-off" type="button" data-a="off">연결 해제</button>`
        : html`<button class="btn btn--main" type="button" data-a="read" ${ok === false ? 'disabled' : ''}>연결하기</button>`}</div>
      ${a?.history?.length ? html`<details class="snc-hist"><summary>예전 연결 ${a.history.length}</summary><ul>${a.history.map(h => html`<li>${h.name || h.extId}<small>${when(h.from)} ~ ${when(h.to)}</small></li>`)}</ul></details>` : ''}
    </article>`;
  };
  set(box, html`${nav('channels')}${lead('관리자 로그인과 SNS 계정은 따로예요. 필요한 권한만 단계별로 받고, 토큰은 서버에만 암호화해 보관해요.')}
    <div class="snc-grid">${SLOTS.map(card)}</div>
    ${sec('앱 설정', html`<div class="snc-setup"><div><b>${ICON.youtube} Google OAuth 클라이언트</b><span class="${setup?.youtube ? 'good' : 'cs-off'}">${setup ? setup.youtube ? '등록됨' : '등록 전' : '확인 전'}</span><small class="muted">기존 업무앱 YouTube 연결과 같은 클라이언트를 써요. 승인된 리디렉션 URI 추가가 필요해요.</small></div>
      <div><b>${ICON.instagram} Instagram 앱</b><span class="${setup?.instagram ? 'good' : 'cs-off'}">${setup ? setup.instagram ? '등록됨' : '등록 전' : '확인 전'}</span>${!staff ? html`<form id="sncapp" class="snc-app"><input name="appId" inputmode="numeric" autocomplete="off" placeholder="Instagram 앱 ID" aria-label="Instagram 앱 ID"><input name="appSecret" type="password" autocomplete="off" placeholder="Instagram 앱 시크릿" aria-label="Instagram 앱 시크릿"><button class="btn">등록</button></form>` : ''}<small class="muted">값은 서버 비밀 저장소에만 보관하고 화면·DB에 남기지 않아요.</small></div></div>
      <p class="muted small">연결 해제는 PARTNERS에 저장한 권한만 지워요. 앱 권한까지 완전히 끊으려면 <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">Google 계정의 연결된 앱</a> 또는 Instagram 설정 › 웹사이트 권한에서 지워 주세요(YouTube는 업무앱 통계도 함께 끊겨요). 계정을 바꾸거나 해제하면 그 계정의 예약 게시는 자동으로 멈추고 다시 승인해야 올라가요.</p>`)}`);
  // 공급자에서 돌아온 결과
  const q = new URLSearchParams(location.search), r = q.get('sns');
  if (r) { const m = RESULT[r] || RESULT.error; toast(m[0], m[1]); history.replaceState(null, '', location.pathname + location.hash); }
  const reload = () => channelsScreen(box, { nav, lead });
  $$('[data-a]', box).forEach(b => b.onclick = () => busy(b, '처리 중', async () => {
    const slot = b.closest('[data-slot]').dataset.slot, a = b.dataset.a;
    try {
      if (a === 'check') { const x = await D.runSns({ action: 'check', slot }); toast(x.state === 'connected' ? '정상 연결이에요' : (STATE[x.state] || STATE.error)[0], x.state === 'connected' ? 'good' : 'bad'); return reload(); }
      if (a === 'off') { if (!await confirmBox('연결을 해제할까요?', '저장한 권한을 지우고, 이 계정의 예약 게시를 멈춰요. 게시 기록과 성과 기록은 남아요.', '해제', true)) return; await D.runSns({ action: 'disconnect', slot }); toast('연결을 해제했어요', 'good'); return reload(); }
      if (a === 'again' && slot !== 'youtube_main' && A[slot]?.state === 'connected' && !await confirmBox('다른 계정으로 바꿀까요?', '다른 계정을 고르면 예전 계정의 예약 게시는 멈추고, 기록은 계정별로 따로 남아요. 같은 계정을 고르면 권한만 새로 받아요.', '계속')) return;
      if (a === 'publish' && !await confirmBox('게시 권한을 추가할까요?', '게시 기능(PHASE 06)을 쓸 때 필요한 권한이에요. 권한을 받아도 대표 승인 없이는 아무것도 올라가지 않아요.', '계속')) return;
      const x = await D.runSns({ action: 'start', slot, stage: a === 'publish' || A[slot]?.stage === 'publish' ? 'publish' : 'read' });
      if (x.status === 'unset') return toast('앱 설정을 먼저 해 주세요', 'bad');
      if (x.url) location.assign(x.url);
    } catch (e) { toast(e.message, 'bad'); }
  }));
  const f = $('#sncapp', box);
  if (f) f.onsubmit = e => { e.preventDefault(); busy($('.btn', f), '저장 중', async () => {
    try { await D.runSns({ action: 'appKey', appId: f.elements.appId.value.trim(), appSecret: f.elements.appSecret.value.trim() }); f.reset(); toast('Instagram 앱을 등록했어요', 'good'); reload(); } catch (er) { toast(er.message, 'bad'); }
  }); };
}
