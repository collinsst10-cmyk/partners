// 운영관리(사용자 요청 2026-12-09): 홈페이지 기반 설정·데이터·AI 사용량을 휴대폰에서 관리한다.
// 새 데이터를 만들지 않고 PC 관리자와 같은 문서를 읽고 쓴다(homepageSettings/main·cost, appSettings/ai, aiUsageLogs).
// 화면마다 한 화면 분량으로 묶는다: 첫 화면은 목록, 항목을 누르면 그 묶음만 연다.
import { html, raw, set, $, $$, num, toast } from '../../js/core/util.js';
import { TRUST_ITEMS } from '../../js/core/model.js';
import { loanTerms, monthlyGuess, rateAge, guessRate, LOAN_MONTHS, LOAN_GUESS } from '../../js/core/calc.js';
import * as api from '../../admin/js/api.js';
import * as AI from '../../admin/js/ai-service.js';
import { read, write } from '../../admin/js/suite.js';
import { today } from '../../admin/js/data.js';
import { bar, ic, sheet, ask, busy } from './ui.js';
import { fps } from './fps.js';
import { youtubeSettings } from './youtube.js';
import { KINDS, DOMAINS, NOTICE, allSvcs, clean, okUrl, okLogo } from '../../js/core/extsvc.js';
import { SHOW } from '../../js/core/show.js';
import { perCar, carsPerDay } from './aiuse-calc.js';

// 서버 functions/lib/ai/tasks.js 의 작업 이름
const TASK = { story: '소개글', checksum: '점검 의견', reply: '채팅 답장 초안', leadnote: '통화 포인트', qa: '상세 질문 답변', mscan: '회원 화면 사진', tnews: '테슬라 소식', copy: '판매 문구', talk: '상담 답장', caption: '사진 설명', photos: '사진 분류', docs: '서류 읽기', demand: '수요 분석', recommend: '고객 추천 설명', faq: '질문 묶기', ping: '연결 확인' };
const won = n => `${num(Math.round(n || 0))}원`;
const pct = (a, b) => b > 0 ? Math.min(100, Math.round(a / b * 100)) : 0;
const back = '#/ops';

export default async function (box, { parts, me, alive }) {
  const sub = parts[1] || '';
  if (sub === 'dev-preview') {
    const { default: preview } = await import('../../admin/js/dev-preview.js');
    if (!alive()) return;
    const panel = document.createElement('div');
    panel.className = 'biz-dev-preview';
    set(box, bar('고객 앱 미리보기', { back }));
    box.append(panel);
    return preview(panel, { alive });
  }
  if (sub === 'profile') return (await import('./profile.js')).profile(box, { parts, me, alive });
  if (sub === 'updates') return (await import('./updates.js')).default(box, { parts, alive });
  if (sub === 'promo') return (await import('./promo.js')).default(box, { parts, alive });
  if (sub === 'faq') return (await import('./faq.js')).default(box, me, alive);
  if (sub === 'ai') return aiView(box, me, alive);
  if (sub === 'aiset') return aiSet(box, me, alive, parts[2] || 'conn');
  if (sub === 'consult') return consultView(box, alive);
  if (sub === 'trust') return trustView(box, alive);
  if (sub === 'loan') return loanView(box, alive);
  if (sub === 'pay') return payView(box, alive);
  if (sub === 'ext') return extView(box, alive);
  if (sub === 'youtube') return youtubeSettings(box, me, alive);
  if (sub === 'push' || sub === 'notify') return (await import('./notify.js'))[sub](box, me, alive);
  return main(box, me, alive);
}

// 이번 달 AI 기록과 서버 한도(서버 함수에 연결되지 않으면 기록만)
async function aiData() {
  const [s, U, st] = await Promise.all([AI.settings(), AI.usage().catch(() => null), AI.status().catch(() => null)]);
  const spent = U ? U.reduce((a, u) => a + (u.won || 0), 0) : null, limit = (+s.admin.monthWon || 0) + (s.customer.enabled ? +s.customer.monthWon || 0 : 0);
  return { s, U, st, spent, limit };
}

async function main(box, me, alive) {
  const [h, cost, A] = await Promise.all([api.getHome(), read('homepageSettings', 'cost').catch(() => null), aiData()]);
  if (!alive()) return;
  const trustOn = TRUST_ITEMS.filter(([k]) => h.trust?.[k]?.on && String(h.trust[k].text || '').trim()).length;
  const age = rateAge(cost || {}), cta = { both: '전화·카카오톡', phone: '전화만', kakao: '카카오톡만' }[h.ctaMode] || '전화·카카오톡';
  const row = (href, i, t, s, r = '') => html`<li><a href="${href}">${ic(i)}<span>${t}<small>${s}</small></span>${r ? html`<small>${r}</small>` : ''}${ic('chev')}</a></li>`;
  const sw = (k, i, t, s) => html`<li><label class="ops-sw">${ic(i)}<span>${t}<small>${s}</small></span><span class="sw ops-sw__in"><input type="checkbox" data-k="${k}" ${h[k] === true ? raw('checked') : ''} aria-label="${t}"></span></label></li>`;
  // 화면 단위 넘김(v4.52): 홈페이지 → 알림·AI·데이터 → 앱·개발자, 한 화면 = 한 묶음
  const scr = (t, body) => html`<section data-t="${t}"><div class="fps__sc pad ops">${body}</div></section>`;
  set(box, html`${bar('운영관리')}<div class="fps ops-fps"><div class="fps__tr">${scr('홈페이지', html`
    <h2 class="ops-h">홈페이지</h2>
    <ul class="dh-list">
      ${row('#/ops/profile', 'userplus', '대표 프로필', '소개 · 판매 철학 · AI 페르소나')}
      ${sw('formsOpen', 'userplus', '온라인 접수', '상담·판매·방문 신청 받기')}
      ${sw('analytics', 'trend', '이용 통계', '조회·검색·클릭 기록')}
      ${row('#/ops/consult', 'msg', '상담 버튼·약속 문구', `${cta} · ${h.ctaLabel || '상담 버튼'}`)}
      ${row('#/ops/trust', 'check', '안심 구매 안내', trustOn ? `${trustOn}개 표시 중` : '표시 중인 항목 없음')}
      ${row('#/ops/pay', 'doc', '계약금 결제', '금액·환불 안내·결제 내역·환불')}
      ${row('#/ops/ext', 'plug', '구매 준비 외부 조회', SHOW.fin ? '대출한도·보험료 공식 서비스 연결' : '고객 화면에서 숨김 · 설정은 보관 중')}
      ${row('#/ops/loan', 'pct', '할부 금리', `연 ${guessRate(cost || {})}% · ${age == null ? '확인 기록 없음' : `${age}일 전 확인`}`, '')}
    </ul>`)}${scr('알림·AI', html`
    <h2 class="ops-h">알림</h2>
    <ul class="dh-list">
      ${row('#/ops/push', 'bell', '휴대폰 알림', '새 문의·예약·상담 · 앱을 닫아도')}
      ${row('#/ops/notify', 'msg', '고객 문자·알림톡', '입고·가격 인하 안내 · 대표만')}
    </ul>
    <h2 class="ops-h">AI · 데이터</h2>
    <ul class="dh-list">
      ${row('#/ops/faq', 'talk', '많이 묻는 질문', '고객 질문을 주제별로 · 보강할 곳', html`<b id="faqN"></b>`)}
      ${row('#/ops/youtube', 'shoot', '외부 서비스 연동', 'YouTube 공개 데이터 · 채널 소유자 승인')}
      <li><a href="#/ops/ai">${ic('spark')}<span>AI 사용량<small>${AI.ready(A.s) ? (A.spent == null ? '기록을 읽지 못함' : `이번 달 ${won(A.spent)}${A.limit ? ` / 한도 ${won(A.limit)}` : ''}`) : 'AI 꺼짐'}</small>${A.limit && A.spent != null ? html`<i class="ops-meter ${pct(A.spent, A.limit) >= 80 ? 'is-warn' : ''}"><b style="width:${pct(A.spent, A.limit)}%"></b></i>` : ''}</span>${ic('chev')}</a></li>
      ${row('#/ops/aiset', 'edit', 'AI 설정', `${AI.ready(A.s) ? '켜짐' : '꺼짐'} · 고객 AI ${A.s.customer.enabled ? '켜짐' : '꺼짐'} · ASK 자유 질문 ${h.askLive === true ? '켜짐' : '꺼짐'}`)}
      <li><button type="button" id="bk">${ic('doc')}<span>데이터 백업<small>차량·고객·손익·설정 파일 내려받기</small></span>${ic('chev')}</button></li>
    </ul>`)}${scr('앱', html`
    <h2 class="ops-h">홍보</h2>
    <ul class="dh-list">
      ${row('#/ops/promo', 'spark', '홍보 만들기', '카드뉴스 · 인스타·블로그·당근 글 · 쇼츠 대본 · PC 권장')}
    </ul>
    <h2 class="ops-h">앱</h2>
    <ul class="dh-list">
      ${row('#/ops/updates', 'clock', '업데이트 사항', '버전별로 바뀐 점', html`<b id="updN"></b>`)}
    </ul>
    <h2 class="ops-h">개발자</h2>
    <ul class="dh-list">
      ${row('#/ops/dev-preview', 'eye', '고객 앱 미리보기', '예시 자료 · 휴대폰 기종별 화면')}
    </ul>
    <p class="muted small ops-foot">메뉴·배너·콘텐츠·계정은 <a class="ops-link" href="../admin/#/settings">PC 관리자</a>에서 바꿉니다.</p>`)}</div><nav class="fps__dots" aria-label="화면 이동"></nav></div>`);
  fps($('.ops-fps', box));
  // 최근 90일 질문 수(상담문의 저장본 재사용). 실패해도 메뉴는 그대로
  // 업데이트 사항: 최신 버전·날짜, 아직 안 본 새 업데이트가 있으면 작은 점(CHANGELOG.md 재사용)
  import('./updates.js').then(m => m.newCount()).then(({ n, top }) => {
    const b = $('#updN', box); if (!b || !alive() || !top) return;
    b.textContent = `v${top.v}`; b.closest('a').querySelector('span small').textContent = `${+top.d.slice(5, 7)}월 ${+top.d.slice(8, 10)}일 · 버전별로 바뀐 점`;
    if (n) { b.classList.add('upd-new'); b.setAttribute('aria-label', `v${top.v}, 새 업데이트 ${n}개`); }
  }).catch(() => {});
  import('./faq.js').then(m => m.faqCount()).then(n => { const b = $('#faqN', box); if (b && alive() && n) b.textContent = `${num(n)}건`; }).catch(() => {});
  box.addEventListener('change', async e => {
    const k = e.target.dataset.k; if (!k) return; const on = e.target.checked;
    const q = k === 'formsOpen' ? ['온라인 접수 시작', '고객의 이름과 연락처를 받습니다. 개인정보 처리방침이 준비된 상태에서 켜 주세요.'] : ['이용 통계 수집 시작', '고객 화면의 이용 기록을 저장합니다. 개인정보 처리방침에 안내된 상태에서 켜 주세요.'];
    if (on && !await ask(q[0], q[1], '켜기')) { e.target.checked = false; return; }
    e.target.disabled = true;
    try { await api.patchHome({ [k]: on }); toast(on ? '켰습니다' : '껐습니다'); } catch (err) { e.target.checked = !on; toast(api.errText(err), 'bad'); }
    e.target.disabled = false;
  });
  $('#bk', box).onclick = e => busy(e.currentTarget, '준비 중…', async () => {
    if (!await ask('데이터 백업', '고객 연락처와 내부 정보가 들어 있는 파일입니다. 안전한 곳에만 보관해 주세요. 사진은 포함되지 않습니다.', '내려받기')) return;
    try {
      const b = new Blob([JSON.stringify(await api.backup(), null, 1)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `partners-backup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (err) { toast(api.errText(err), 'bad'); }
  });
}

/* ---------- AI 사용량: 이번 달 비용·작업별 횟수·한도. 한도 변경은 대표만 ---------- */
async function aiView(box, me, alive) {
  const { s, U, st, spent, limit } = await aiData();
  if (!alive()) return;
  const L = U || [], by = new Map();
  for (const u of L) { const k = u.task || '기타', x = by.get(k) || { n: 0, w: 0, e: 0 }; x.n++; x.w += u.won || 0; if (u.err) x.e++; by.set(k, x); }
  const rows = [...by].sort((a, b) => b[1].w - a[1].w);
  const errs = L.filter(u => u.err).length, mon = new Date().getMonth() + 1;
  const q = (b, lim) => { const used = b ? b.monthWon + b.held : null; return { used, lim: b ? b.monthLimit : lim, day: b ? `오늘 ${b.dayCount} / ${b.dayLimit}회` : '' }; };
  const qa = q(st?.admin, s.admin.monthWon), qc = q(st?.customer, s.customer.monthWon);
  const wonBy = k => L.filter(u => (u.budget || 'admin') === k).reduce((a, u) => a + (u.won || 0), 0);
  const bud = (k, t, Q, on = true) => html`<li class="ops-bud"><div><b>${t}</b>${on ? '' : html`<em class="dh-na">꺼짐</em>`}<small>${won(Q.used ?? wonBy(k))} / ${won(Q.lim)}</small></div><i class="ops-meter ops-meter--lg ${pct(Q.used ?? wonBy(k), Q.lim) >= 80 ? 'is-warn' : ''}"><b style="width:${pct(Q.used ?? wonBy(k), Q.lim)}%"></b></i>${Q.day ? html`<small class="muted">${Q.day}</small>` : ''}</li>`;
  set(box, html`${bar('AI 사용량', { back, right: me.owner ? html`<button class="bar__btn" type="button" id="lim" aria-label="한도 바꾸기">${ic('edit')}</button>` : '' })}<section class="pad ops">
    <div class="ops-big"><small>${mon}월 AI 비용</small><b>${spent == null ? '미확인' : won(spent)}</b><span class="muted">${L.length}회 요청${errs ? ` · 오류 ${errs}회` : ''}${limit ? ` · 월 한도 ${won(limit)}` : ''}</span>
      ${limit && spent != null ? html`<i class="ops-meter ops-meter--lg ${pct(spent, limit) >= 80 ? 'is-warn' : ''}"><b style="width:${pct(spent, limit)}%"></b></i>` : ''}</div>
    ${carBox(L, s.admin.day)}
    ${AI.ready(s) ? '' : html`<p class="note">AI가 꺼져 있습니다. <a class="ops-link" href="#/ops/aiset">AI 설정</a>에서 켜고 키를 등록합니다.</p>`}
    <h2 class="ops-h">작업별</h2>
    ${rows.length ? html`<ul class="dh-list">${rows.map(([k, x]) => html`<li><div class="ops-task"><span>${TASK[k] || k}<small>${x.n}회${x.e ? ` · 오류 ${x.e}` : ''}</small></span><small>${won(x.w)}</small></div></li>`)}</ul>` : html`<p class="note">이번 달 AI 사용 기록이 없습니다.</p>`}
    <h2 class="ops-h">예산별 한도</h2>
    <ul class="dh-list ops-buds">${bud('admin', '관리자 작업', qa)}${bud('customer', '고객 화면', qc, s.customer.enabled)}</ul>
    <p class="muted small ops-foot">${me.owner ? '오른쪽 위 연필로 월 한도와 하루 횟수를 바꿉니다.' : '한도는 대표 계정만 바꿀 수 있습니다.'} 한도를 넘으면 AI 없이 기존 기능으로 동작합니다.${st ? '' : ' AI 서버에 연결하지 못해 오늘 횟수는 보이지 않습니다.'}</p>
  </section>`);
  const lb = $('#lim', box); if (lb) lb.onclick = () => limitSheet(s);
}
// 차량 1대당(v4.41): 이번 달 기록 중 차량이 적힌 관리자 작업만. 하루 횟수 한도로 하루 몇 대 등록할 수 있는지 실측 평균으로 보여 준다
function carBox(L, day) {
  const c = perCar(L), k = carsPerDay(+day, c.calls);
  if (!c.cars) return html`<p class="muted small ops-foot">차량 1대당 비용은 매물 등록에 AI를 쓰면 이번 달부터 쌓여요.</p>`;
  return html`<h2 class="ops-h">차량 1대당 <small class="muted">${c.cars}대 평균</small></h2><ul class="dh-list">
    <li><div class="ops-task"><span>AI 비용<small>작업 ${c.calls}회${c.sec ? ` · 한 번에 ${c.sec}초` : ''}</small></span><b>${won(c.won)}</b></div></li>
    ${k != null ? html`<li><div class="ops-task"><span>하루에 AI로 등록할 수 있는 차량<small>하루 한도 ${day}회 기준</small></span><b class="${k < 3 ? 'bad' : ''}">${k}대</b></div></li>` : ''}</ul>
    ${k != null && k < 3 ? html`<p class="note note--bad small">하루 한도가 낮아 ${k + 1}번째 차부터 AI가 멈출 수 있어요. 대표 계정에서 오른쪽 위 연필로 하루 횟수를 올릴 수 있어요.</p>` : ''}`;
}
function limitSheet(s) {
  const f = (n, l, v, u) => html`<label class="f"><span>${l}</span><span class="unit"><input name="${n}" inputmode="numeric" value="${v}"><i>${u}</i></span></label>`;
  const d = sheet(html`<h2>AI 한도</h2><p class="muted">서버가 요청마다 이 한도 안에서만 AI를 부릅니다.</p>
    <form id="lf"><div class="grid2">${f('aMonth', '관리자 월 비용', s.admin.monthWon, '원')}${f('aDay', '관리자 하루', s.admin.day, '회')}${f('cMonth', '고객 월 비용', s.customer.monthWon, '원')}${f('cDay', '고객 하루', s.customer.day, '회')}</div>
    <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">저장</button></div></form>`);
  $('#lf', d).onsubmit = async e => {
    e.preventDefault(); if (!api.currentUser()?.owner) return toast('대표 계정만 바꿀 수 있습니다', 'bad'); const F = e.target, v = k => +String(F[k].value).replace(/,/g, '').trim();
    const x = { aMonth: v('aMonth'), aDay: v('aDay'), cMonth: v('cMonth'), cDay: v('cDay') };
    if (Object.keys(x).some(k => F[k].value.trim() === '' || !Number.isFinite(x[k]) || x[k] < 0)) return toast('숫자를 확인해 주세요', 'bad');
    // 저장 직전에 다시 읽어 PC에서 바꾼 다른 설정을 덮지 않는다
    try { const cur = await AI.settings(); await write(['appSettings', 'ai'], { ...strip(cur), admin: { ...cur.admin, monthWon: x.aMonth, day: x.aDay }, customer: { ...cur.customer, monthWon: x.cMonth, day: x.cDay } }); toast('저장했습니다'); d.close(); dispatchEvent(new HashChangeEvent('hashchange')); }
    catch (err) { toast(api.errText(err), 'bad'); }
  };
}
const strip = ({ updatedAt, dailyLimit, monthlyWon, ...x }) => x;

/* ---------- AI 설정(PC 관리자 'AI 서비스 설정'과 같은 값): 연결 · 예산 · API 키, 화면 하나에 한 묶음 ----------
   예산·고객 AI·ASK 자유 질문은 대표 계정만(보안 규칙도 막는다). 개발자는 연결·모델·단가와 고객용 모델·App Check만 */
const MODEL_OPTS = cur => { const m = Object.fromEntries(Object.entries(AI.MODELS).map(([k, v]) => [k, v[2].split(' · ')[0]])); if (cur && !m[cur]) m[cur] = cur; return m; };
const sel = (name, o, cur) => html`<select name="${name}">${Object.entries(o).map(([k, t]) => html`<option value="${k}" ${k === cur ? raw('selected') : ''}>${t}</option>`)}</select>`;
async function aiSet(box, me, alive, tab) {
  const [s, home, st] = await Promise.all([AI.settings(), api.getHome(), AI.status().catch(() => null)]);
  if (!alive()) return;
  const boss = me.owner === true, lock = boss ? '' : raw('disabled'), on = v => v ? raw('checked') : '';
  const nv = v => String(v ?? '').trim() === '' ? null : +String(v).replace(/,/g, '');
  const f = (n, l, v, u, dis = '') => html`<label class="f"><span>${l}</span><span class="unit"><input name="${n}" inputmode="decimal" value="${v ?? ''}" ${dis}><i>${u}</i></span></label>`;
  const sw = (n, t, sub, v, dis = '') => html`<label class="sw"><input type="checkbox" name="${n}" ${on(v)} ${dis}><span><b>${t}</b>${sub ? html`<small class="muted">${sub}</small>` : ''}</span></label>`;
  const tabs = html`<div class="seg" role="tablist">${[['conn', '연결'], ['cust', '고객 화면'], ['admin', '관리자'], ['key', 'API 키']].map(([k, t]) => html`<a href="#/ops/aiset${k === 'conn' ? '' : `/${k}`}" role="tab" aria-selected="${tab === k}">${t}</a>`)}</div>`;
  let body;
  const foot = html`<p class="muted small ops-foot">${boss ? '예산은 요청마다 서버가 먼저 확인합니다. 넘으면 AI 없이 기존 기능으로 동작합니다.' : '예산·고객 AI·자유 질문은 대표 계정만 바꿀 수 있습니다.'}</p>`;
  if (tab === 'admin') body = html`<form id="af"><h2 class="ops-h">관리자 작업 예산</h2><div class="grid2">${f('aDay', '하루 요청', s.admin.day, '회', lock)}${f('aMonth', '월 비용', s.admin.monthWon, '원', lock)}</div>${f('aUser', '관리자 1명 하루', s.admin.userDay, '회', lock)}
      <button class="btn btn--main btn--block">저장</button>${foot}</form>`;
  else if (tab === 'cust') body = html`<form id="af">
      ${sw('cOn', '고객 화면 AI 사용', '정해진 횟수·예산 안에서만', s.customer.enabled, lock)}
      ${sw('cAsk', 'ASK PARTNERS 자유 질문 받기', '고객 화면 AI가 켜져 있을 때만. 끄면 직접 질문은 상담으로 갑니다', home.askLive === true, lock)}
      <label class="f"><span>고객용 모델</span>${sel('cModel', { '': '기본 모델과 같게', ...MODEL_OPTS(s.customer.model) }, s.customer.model || 'claude-haiku-5-5')}</label>
      <div class="grid2">${f('cDay', '하루 전체 요청', s.customer.day, '회', lock)}${f('cMonth', '월 비용', s.customer.monthWon, '원', lock)}</div>${f('cSes', '방문 1회 하루', s.customer.sessionDay, '회', lock)}
      ${sw('cApp', 'App Check 확인된 요청만', 'App Check 설정 후 켜기', s.customer.appCheck)}
      <button class="btn btn--main btn--block">저장</button>${foot}</form>`;
  else if (tab === 'key') body = html`<ul class="dh-list">${st ? st.providers.map(p => html`<li><div class="ops-task"><span>${p.name}${p.verified ? '' : html`<small>실제 연결 미확인</small>`}</span><small>${p.hasKey ? '등록됨' : '없음'}</small></div></li>`) : html`<li><div class="ops-task"><span>서버에 연결하지 못해 확인할 수 없습니다</span></div></li>`}</ul>
      <form id="kf" autocomplete="off"><label class="f"><span>공급자</span>${sel('p', { claude: 'Claude (Anthropic)', openai: 'OpenAI' }, s.provider)}</label>
      <label class="f"><span>새 API 키</span><input name="key" type="password" autocomplete="new-password" spellcheck="false" placeholder="서버 비밀 저장소로만 보냅니다"></label>
      <button class="btn btn--main btn--block">키 등록·교체</button><div class="sheet__btns"><button class="btn" type="button" id="kd">키 삭제</button><button class="btn" type="button" id="kt">연결 확인</button></div></form>
      <p class="muted small ops-foot">키는 이 화면·데이터베이스·코드에 남지 않습니다. 대화나 메일에 남기지 마세요. 연결 확인은 짧은 요청 1회(관리자 예산)를 씁니다.</p>`;
  else body = html`<form id="af">
      ${sw('enabled', 'AI 사용', AI.ready(s) ? '사용 중' : '모델과 환율이 있어야 켜집니다', s.enabled)}
      <label class="f"><span>공급자</span>${sel('provider', { claude: 'Claude (Anthropic)', openai: 'OpenAI' }, s.provider)}</label>
      <label class="f"><span>기본 모델 (관리자 작업)</span>${sel('model', MODEL_OPTS(s.model), s.model || 'claude-sonnet-5-5')}</label>
      <label class="f"><span>추론 강도</span>${sel('effort', { '': '보내지 않음', minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' }, s.effort || '')}</label>
      <div class="grid2">${f('priceIn', '입력 단가', s.priceIn, '$')}${f('priceOut', '출력 단가', s.priceOut, '$')}</div>
      ${sw('fxAuto', '환율 자동', '매일 공개 환율', s.fxAuto)}${f('usdKrw', s.fxAuto ? '환율 (자동 실패 때)' : '환율', s.usdKrw, '원')}
      <button class="btn btn--main btn--block">저장</button>
      <p class="muted small ops-foot">목록의 Claude 모델은 공식 단가를 서버가 쓰므로 단가 칸은 비워도 됩니다(100만 토큰당 USD). ${st?.fx ? `오늘 환율 ${num(Math.round(st.fx.rate))}원(자동).` : ''}</p></form>`;
  set(box, html`${bar('AI 설정', { back })}<section class="pad ops">${tabs}${body}</section>`);
  const reload = () => dispatchEvent(new HashChangeEvent('hashchange'));
  const af = $('#af', box);
  if (af) af.onsubmit = async e => {
    e.preventDefault(); const F = e.target, cur = await AI.settings();
    // 대표가 아니면 예산 값(옛 필드 포함)을 그대로 둬야 보안 규칙을 통과한다
    const base = boss ? strip(cur) : (({ updatedAt, ...x }) => x)(cur); let x, askOn = home.askLive === true;
    if (tab === 'admin') {
      if (!boss) return toast('대표 계정만 바꿀 수 있습니다', 'bad');
      x = { ...base, admin: { day: nv(F.aDay.value) ?? 0, monthWon: nv(F.aMonth.value) ?? 0, userDay: nv(F.aUser.value) ?? 0 } };
      if (Object.values(x.admin).some(v => !(Number.isFinite(v) && v >= 0))) return toast('숫자를 확인해 주세요', 'bad');
    } else if (tab === 'cust') {
      x = { ...base, customer: { ...cur.customer, model: F.cModel.value.trim(), appCheck: F.cApp.checked } };
      if (boss) {
        Object.assign(x.customer, { enabled: F.cOn.checked, day: nv(F.cDay.value) ?? 0, monthWon: nv(F.cMonth.value) ?? 0, sessionDay: nv(F.cSes.value) ?? 0 });
        askOn = x.customer.enabled && F.cAsk.checked;
        if (F.cAsk.checked && !x.customer.enabled) toast('자유 질문은 고객 화면 AI를 켜야 동작합니다', 'bad');
      }
      if ([x.customer.day, x.customer.monthWon, x.customer.sessionDay].some(v => !(Number.isFinite(v) && v >= 0))) return toast('숫자를 확인해 주세요', 'bad');
      if (x.customer.enabled && !cur.customer.enabled && !await ask('고객 화면 AI 사용', '로그인하지 않은 고객도 정해진 횟수 안에서 AI 답을 받습니다. 고객 예산을 확인했나요?', '켜기')) return;
    } else {
      x = { ...base, enabled: F.enabled.checked, provider: F.provider.value, model: F.model.value.trim(), effort: F.effort.value, priceIn: nv(F.priceIn.value), priceOut: nv(F.priceOut.value), usdKrw: nv(F.usdKrw.value), fxAuto: F.fxAuto.checked };
      if ([x.priceIn, x.priceOut, x.usdKrw].some(v => v != null && !(Number.isFinite(v) && v >= 0))) return toast('숫자를 확인해 주세요', 'bad');
      if (x.enabled && !AI.ready(x)) return toast('AI를 켜려면 모델과 환율(자동 또는 직접)이 필요합니다', 'bad');
      if (x.enabled && !cur.enabled && !await ask('AI 사용 시작', '요청마다 비용이 생깁니다. 예산 한도를 확인했나요?', '시작')) return;
    }
    busy($('button.btn--main', F), '저장 중…', async () => {
      try { await write(['appSettings', 'ai'], x); if (askOn !== (home.askLive === true)) await api.patchHome({ askLive: askOn }); toast('저장했습니다'); reload(); }
      catch (err) { toast(api.errText(err), 'bad'); }
    });
  };
  const kf = $('#kf', box);
  if (kf) {
    kf.onsubmit = e => { e.preventDefault(); const k = kf.key.value.trim(); if (!k) return toast('키를 입력해 주세요', 'bad'); busy($('button.btn--main', kf), '등록 중…', async () => { try { await AI.setKey(kf.p.value, k); kf.key.value = ''; toast('키를 등록했습니다'); reload(); } catch (err) { kf.key.value = ''; toast(err.message, 'bad'); } }); };
    $('#kd', box).onclick = async () => { if (!await ask('키 삭제', '서버에 보관한 키를 폐기합니다. AI는 문구 틀로만 동작합니다.', '삭제')) return; try { await AI.removeKey(kf.p.value); toast('키를 삭제했습니다'); reload(); } catch (err) { toast(err.message, 'bad'); } };
    $('#kt', box).onclick = e => busy(e.currentTarget, '확인 중…', async () => { try { const r = await AI.test(); toast(`연결되었습니다. 비용 ${r.cost ?? 0}원`); } catch (err) { toast(err.message, 'bad'); } });
  }
}

/* ---------- 상담 버튼·약속 문구(homepageSettings/main, PC '상담 설정'과 같은 값) ---------- */
async function consultView(box, alive) {
  const h = await api.getHome(); if (!alive()) return;
  set(box, html`${bar('상담 버튼·약속 문구', { back })}<form class="pad ops" id="cf">
    <fieldset class="f"><legend>상담 방식</legend><div class="segs segs--3">${[['both', '전화·카카오톡'], ['phone', '전화만'], ['kakao', '카카오톡만']].map(([v, l]) => html`<label><input type="radio" name="ctaMode" value="${v}" ${(h.ctaMode || 'both') === v ? raw('checked') : ''}><span>${l}</span></label>`)}</div></fieldset>
    <label class="f"><span>버튼 문구</span><input name="ctaLabel" maxlength="12" value="${h.ctaLabel || ''}"></label>
    <label class="f"><span>내 차 판매 약속 (한 줄에 하나, 최대 3줄)</span><textarea name="sellPromise" rows="2" maxlength="90" placeholder="대표가 직접 매입합니다&#10;실차 확인 후 가격을 제안합니다">${h.sellPromise || ''}</textarea></label>
    <label class="f"><span>CLUB 회원 혜택 (한 줄에 하나, 최대 6줄)</span><textarea name="clubBenefits" rows="2" maxlength="300">${h.clubBenefits || ''}</textarea></label>
    <p class="muted small">약속·혜택은 실제로 지킬 수 있는 것만 적어 주세요. 전화번호·카카오톡 주소는 PC 관리자 › 상담 채널 설정에서 바꿉니다.</p>
    <button class="btn btn--main btn--block ops-save">저장</button></form>`);
  $('#cf', box).onsubmit = e => {
    e.preventDefault(); const F = e.target, lines = (t, n) => t.split('\n').map(x => x.trim()).filter(Boolean).slice(0, n).join('\n');
    busy($('.ops-save', F), '저장 중…', async () => {
      try { await api.patchHome({ ctaMode: F.ctaMode.value, ctaLabel: F.ctaLabel.value.trim(), sellPromise: lines(F.sellPromise.value, 3), clubBenefits: lines(F.clubBenefits.value, 6) }); toast('저장했습니다'); location.hash = back; }
      catch (err) { toast(api.errText(err), 'bad'); }
    });
  };
}

/* ---------- 안심 구매 안내: 항목은 목록, 내용은 하나씩 시트에서 ---------- */
// 초안(대표 검토용): [ ] 안은 대표가 정할 값. 괄호가 남아 있으면 저장하지 않는다
const TRUST_DRAFT = {
  warranty: '제조사 보증이 남은 차량은 남은 기간과 거리를 그대로 이어받습니다.\n제조사 보증이 끝난 차량은 인도 후 [1개월 또는 2,000km] 안에 생긴 배터리·구동 모터·고전압 부품 결함을 무상으로 수리합니다.\n사고·침수·임의 개조와 소모품은 제외합니다.',
  refund: '인도 전에는 [계약 후 3일 안에] 취소하면 계약금을 모두 돌려드립니다.\n인도 후 [7일·300km] 안에 알리지 않은 사고·침수·주요 결함이 확인되면 차량 대금을 모두 환불합니다.\n단순 변심은 이전 등록 전까지 탁송비 등 실제 든 비용만 빼고 환불합니다.',
  delivery: '전국 어디든 탁송합니다.\n비용: [수도권 무료, 그 외 지역 ○만원]\n이전 등록 후 [1~3일] 안에 보험에 든 탁송 기사가 원하는 곳까지 가져다드립니다.',
  steps: '상담\n실차 확인·시승\n계약(계약금)\n잔금·이전 등록\n인도·출고 점검',
};
async function trustView(box, alive) {
  const h = await api.getHome(); if (!alive()) return;
  const T = Object.fromEntries(TRUST_ITEMS.map(([k]) => [k, { on: h.trust?.[k]?.on === true, text: String(h.trust?.[k]?.text || '') }]));
  const draw = () => set(box, html`${bar('안심 구매 안내', { back })}<section class="pad ops">
    <p class="muted small">차량 상세 마지막 화면에 아이콘으로 보입니다. 켜고 내용을 적은 항목만 고객에게 보입니다.</p>
    <ul class="dh-list">${TRUST_ITEMS.map(([k, l]) => html`<li><button type="button" data-t="${k}">${ic(T[k].on && T[k].text.trim() ? 'check' : 'edit')}<span>${l}<small>${T[k].text.trim() ? T[k].text.trim().split('\n')[0] : '내용 없음'}</small></span><small class="${T[k].on && T[k].text.trim() ? 'ops-on' : ''}">${T[k].on ? (T[k].text.trim() ? '표시 중' : '내용 필요') : '꺼짐'}</small>${ic('chev')}</button></li>`)}</ul>
    <p class="muted small ops-foot">실제로 제공하는 조건만, 계약서와 같은 내용으로 적어 주세요.</p></section>`);
  draw();
  box.addEventListener('click', e => {
    const k = e.target.closest('[data-t]')?.dataset.t; if (!k) return;
    const [, l, ph] = TRUST_ITEMS.find(x => x[0] === k);
    const d = sheet(html`<h2>${l}</h2><label class="sw sw--sm"><input type="checkbox" id="ton" ${T[k].on ? raw('checked') : ''}><span><b>고객 화면에 표시</b></span></label>
      <label class="f"><span>내용</span><textarea id="ttx" rows="${k === 'steps' ? 6 : 5}" maxlength="400" placeholder="${ph}">${T[k].text}</textarea></label>
      ${TRUST_DRAFT[k] ? html`<button class="btn btn--line btn--block" type="button" data-draft>초안 넣기</button><p class="muted small">초안의 [ ] 안 조건을 정해 고친 뒤 저장해 주세요. 계약서와 같은 내용이어야 합니다.</p>` : ''}
      <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-save>저장</button></div>`);
    const dr = $('[data-draft]', d); if (dr) dr.onclick = () => { const t = $('#ttx', d); if (t.value.trim() && !confirm('지금 내용을 초안으로 바꿀까요?')) return; t.value = TRUST_DRAFT[k]; t.focus(); };
    $('[data-save]', d).onclick = ev => busy(ev.target, '저장 중…', async () => {
      const next = { ...T, [k]: { on: $('#ton', d).checked, text: $('#ttx', d).value.trim() } };
      if (next[k].on && !next[k].text) return toast('내용을 적어야 고객에게 보입니다', 'bad');
      if (/[[\]]/.test(next[k].text)) return toast('[ ] 안의 조건을 정해 고쳐 주세요', 'bad');
      try { await api.patchHome({ trust: next }); Object.assign(T, next); toast('저장했습니다'); d.close(); draw(); } catch (err) { toast(api.errText(err), 'bad'); }
    });
  });
}

/* ---------- 할부 금리·처음 조건(homepageSettings/cost, PC '할부·구매 비용 기준'과 같은 값) ---------- */
async function loanView(box, alive) {
  const D = await read('homepageSettings', 'cost').catch(() => null) || {}; if (!alive()) return;
  const { updatedAt, ...keep } = D, age = rateAge(D);
  const f = (n, l, v, ph, u = '%') => html`<label class="f"><span>${l}</span><span class="unit"><input name="${n}" inputmode="decimal" value="${v ?? ''}" placeholder="${ph}"><i>${u}</i></span></label>`;
  set(box, html`${bar('할부 금리', { back })}<form class="pad ops" id="lf">
    <p class="muted small">거래 금융사 기준. 고객에게는 ‘예상’으로만 보입니다. ${age == null ? '확인 기록 없음.' : `${age}일 전 확인.`}</p>
    <div class="grid2">${f('rate', '기본 금리', D.rate, String(LOAN_GUESS.rate))}${LOAN_MONTHS.map(m => f(`r${m}`, `${m}개월`, D.rates?.[m], '기본'))}${f('down', '선수금', D.down, String(LOAN_GUESS.down))}</div>
    <fieldset class="f"><legend>처음 보여 줄 기간</legend><div class="segs segs--4">${LOAN_MONTHS.map(m => html`<label><input type="radio" name="months" value="${m}" ${(+D.months || LOAN_GUESS.months) === m ? raw('checked') : ''}><span>${m}개월</span></label>`)}</div></fieldset>
    <p class="note small" id="pv"></p>
    <button class="btn btn--main btn--block ops-save">저장</button></form>`);
  const F = $('#lf', box), nv = x => { const t = String(x).trim(); return t === '' || !Number.isFinite(+t) ? null : +t; };
  const collect = () => {
    const rates = {}; for (const m of LOAN_MONTHS) { const x = nv(F[`r${m}`].value); if (x != null) rates[m] = x; }
    const o = { ...keep, rate: nv(F.rate.value), rates, down: nv(F.down.value), months: +F.months.value, rateAt: today() };
    for (const k of Object.keys(o)) if (o[k] == null) delete o[k];
    return o;
  };
  const pv = () => { const T = loanTerms(collect()); $('#pv', box).textContent = `예: 5,000만원 차량 · 선수금 ${T.down}% · ${T.months}개월 · 연 ${T.rate}% → 월 약 ${num(monthlyGuess(5000, T))}만원`; };
  F.addEventListener('input', pv); pv();
  F.onsubmit = e => {
    e.preventDefault(); if (!api.currentUser()?.owner) return toast('대표 계정만 바꿀 수 있습니다', 'bad'); const o = collect();
    if ([o.rate, ...Object.values(o.rates)].some(x => x != null && (x < 0 || x > 30)) || (o.down != null && (o.down < 0 || o.down > 100))) return toast('금리 0~30%, 선수금 0~100% 사이로 입력해 주세요', 'bad');
    busy($('.ops-save', F), '저장 중…', async () => { try { await write(['homepageSettings', 'cost'], o); toast('저장했습니다'); location.hash = back; } catch (err) { toast(api.errText(err), 'bad'); } });
  };
}

/* ---------- 계약금 결제(토스페이먼츠, 지금은 테스트 키만) ----------
   설정은 appSettings/payment(금액은 만원, 환불 안내, 공개 클라이언트 키). 비밀 키는 서버(Secret Manager)에만 등록하고 다시 보여 주지 않는다.
   결제 내역·환불은 서버 함수(pay)를 거친다(결제 기록은 서버만 쓴다) */
let payFnP;
const payFn = () => payFnP ??= (async () => {
  const [{ SDK, getApp, emulator }, a] = await Promise.all([import('../../js/core/firebase.js'), api.auth()]);
  const [app, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js')]);
  const f = m.getFunctions(app, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'pay', { timeout: 45000 });
})().catch(e => { payFnP = null; throw e; });
const payCall = async (action, args = {}) => { try { return (await (await payFn())({ action, ...args })).data; } catch (e) { throw new Error(e?.code === 'functions/internal' || !e?.message ? '결제 서버에서 처리하지 못했습니다' : e.message); } };
const PST = { ready: ['결제 전', 'gray'], confirming: ['확인 필요', 'red'], paid: ['결제 완료', 'blue'], failed: ['실패', 'gray'], canceled: ['고객 취소', 'gray'], refunded: ['환불 완료', 'gray'] };
async function payView(box, alive) {
  const [D, st, L] = await Promise.all([read('appSettings', 'payment').catch(() => null), payCall('status').catch(e => ({ err: e.message })), payCall('list').catch(() => ({ items: [] }))]);
  if (!alive()) return;
  const C = D || {};
  const draw = () => set(box, html`${bar('계약금 결제', { back })}<form class="pad ops" id="pf">
    <p class="muted small">고객 바로구매 마지막 단계에서 계약금을 카드·간편결제로 받습니다. <b>지금은 테스트 결제만</b> 됩니다(실제 돈이 나가지 않음). 실제 결제는 결제대행사 계약 후 키를 바꿔야 합니다.</p>
    <label class="sw sw--sm"><input type="checkbox" name="enabled" ${C.enabled === true ? raw('checked') : ''}><span><b>고객 화면에서 결제 받기</b></span></label>
    <label class="f"><span>기본 계약금(만원) <small class="muted">매물별로 바꾸지 않으면 이 금액</small></span><span class="unit"><input name="deposit" inputmode="numeric" value="${C.deposit ?? 100}"><i>만원</i></span></label>
    <label class="f"><span>환불 조건 안내 <small class="muted">비워 두면 고객에게 '세부 조건 미정'으로 보입니다</small></span><textarea name="refundText" rows="4" maxlength="600" placeholder="예: 실차 확인 후 취소하면 전액 환불해 드려요.">${C.refundText || ''}</textarea></label>
    <label class="f"><span>클라이언트 키(공개 키) <small class="muted">비우면 토스 문서용 테스트 키</small></span><input name="clientKey" value="${C.clientKey || ''}" placeholder="test_gck_…" autocomplete="off" spellcheck="false"></label>
    <p class="note small">비밀 키: ${st.err ? `확인 못 함(${st.err})` : st.hasKey ? '등록됨' : '등록 안 됨 — 결제를 받으려면 등록해야 합니다'}${st.test ? ' · 개발 서버(모의 결제사)' : ''}</p>
    <div class="acts"><button type="button" class="btn" data-key>비밀 키 ${st.hasKey ? '바꾸기' : '등록'}</button></div>
    <button class="btn btn--main btn--block ops-save">저장</button>
    <h2 class="ops-h">결제 내역 <small class="muted">최근 50건</small></h2>
    ${L.items.length ? html`<ul class="list">${L.items.map(p => html`<li><div class="row"><span class="tag tag--${PST[p.status]?.[1] || 'gray'}">${PST[p.status]?.[0] || p.status}</span><span class="row__m"><b>${p.name} · ${num(p.deposit)}만원${p.test ? ' <small class="muted">테스트</small>' : ''}</b><small>${p.vehicleName} · ${p.method || p.failCode || ''} · ${p.createdAt ? new Date(p.createdAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}${p.refund ? ` · 환불: ${p.refund.reason}` : ''}</small></span>${p.status === 'paid' ? html`<button type="button" class="btn" data-refund="${p.orderId}">환불</button>` : ''}</div></li>`)}</ul>` : html`<p class="muted small">결제 내역이 없습니다.</p>`}
  </form>`);
  draw();
  box.addEventListener('submit', e => {
    if (e.target.id !== 'pf') return; e.preventDefault(); const F = e.target, dep = +F.deposit.value.trim(), ck = F.clientKey.value.trim();
    if (!Number.isInteger(dep) || dep < 1 || dep > 1000) return toast('계약금은 1~1,000만원 사이 정수로 입력해 주세요', 'bad');
    if (ck && !/^test_gck_[A-Za-z0-9_]{6,80}$/.test(ck)) return toast('지금은 테스트 클라이언트 키(test_gck_)만 쓸 수 있습니다', 'bad');
    const o = { enabled: F.enabled.checked, deposit: dep, refundText: F.refundText.value.trim() }; if (ck) o.clientKey = ck;
    busy($('.ops-save', F), '저장 중…', async () => { try { await write(['appSettings', 'payment'], o); Object.assign(C, o); toast('저장했습니다'); } catch (err) { toast(api.errText(err), 'bad'); } });
  });
  box.addEventListener('click', async e => {
    if (e.target.closest('[data-key]')) {
      const d = sheet(html`<h2>토스페이먼츠 비밀 키</h2><p class="muted small">서버 비밀 저장소에만 보관하고 다시 보여 주지 않습니다. 지금은 테스트 키(test_gsk_)만 받습니다.</p>
        <label class="f"><span>비밀 키</span><input id="psk" type="password" autocomplete="off" placeholder="test_gsk_…"></label>
        <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-save>등록</button></div>`);
      $('[data-save]', d).onclick = ev => busy(ev.target, '등록 중…', async () => { try { await payCall('setKey', { key: $('#psk', d).value.trim() }); $('#psk', d).value = ''; toast('등록했습니다'); d.close(); st.hasKey = true; draw(); } catch (err) { toast(err.message, 'bad'); } });
      return;
    }
    const rb = e.target.closest('[data-refund]'); if (!rb) return;
    const p = L.items.find(x => x.orderId === rb.dataset.refund); if (!p) return;
    const d = sheet(html`<h2>계약금 환불</h2><p>${p.name} · ${p.vehicleName} · <b>${num(p.deposit)}만원</b>을 결제 취소합니다. 되돌릴 수 없습니다.</p>
      <label class="f"><span>환불 사유</span><input id="rfr" maxlength="200" placeholder="예: 실차 확인 후 고객 취소"></label>
      <label class="sw sw--sm"><input type="checkbox" id="rfo" checked><span><b>차량을 다시 판매 중으로</b></span></label>
      <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-save>환불하기</button></div>`);
    $('[data-save]', d).onclick = ev => busy(ev.target, '환불 중…', async () => {
      try { await payCall('refund', { orderId: p.orderId, reason: $('#rfr', d).value.trim(), reopen: $('#rfo', d).checked }); p.status = 'refunded'; p.refund = { reason: $('#rfr', d).value.trim() || '관리자 환불' }; toast('환불했습니다'); d.close(); draw(); }
      catch (err) { toast(err.message, 'bad'); }
    });
  });
}

/* ---------- 구매 준비 외부 조회(homepageSettings/extsvc): 고객 차량 상세 '대출한도·보험료' 창에 보이는 공식 서비스 ----------
   HTTPS + 승인 도메인(js/core/extsvc.js DOMAINS)만 저장된다. 고객 화면은 켜진 것만, 분류별 순서대로 보여 준다 */
async function extView(box, alive) {
  const doc = await read('homepageSettings', 'extsvc').catch(() => null); if (!alive()) return;
  let L = allSvcs(doc), tab = 'loan';
  const save = async next => { await write(['homepageSettings', 'extsvc'], { items: next.map((x, i) => clean(x, i)) }); L = allSvcs({ items: next }); };
  const reorder = (kind, list) => { let n = 1; return list.map(x => x.kind === kind ? { ...x, order: n++ } : x); };
  const logoTile = x => html`<i class="ext-lg" aria-hidden="true">${okLogo(x.logo) ? html`<img src="${okLogo(x.logo)}" alt="">` : x.name.replace(/\s/g, '').slice(0, 2)}</i>`;
  const draw = () => {
    const mine = L.filter(x => x.kind === tab);
    set(box, html`${bar('구매 준비 외부 조회', { back, right: html`<button class="bar__btn" type="button" data-add aria-label="서비스 추가">${ic('plus')}</button>` })}<section class="pad ops">
      <div class="segs ext-tabs" role="tablist">${KINDS.map(([k, l]) => html`<label><input type="radio" name="kind" value="${k}" ${tab === k ? raw('checked') : ''}><span>${l} ${L.filter(x => x.kind === k && x.on).length}/${L.filter(x => x.kind === k).length}</span></label>`)}</div>
      ${mine.length ? html`<ul class="dh-list ext-list">${mine.map((x, i) => html`<li class="${x.on && okUrl(x.url) ? '' : 'is-off'}">
        <button type="button" class="ext-row" data-ed="${x.id}">${logoTile(x)}<span>${x.name}<small>${x.svc || '서비스명 없음'} · ${!okUrl(x.url) ? '주소 미확인' : x.on ? '고객에게 보임' : '숨김'}</small></span></button>
        <span class="ext-ord"><button type="button" data-up="${x.id}" aria-label="위로" ${i ? '' : raw('disabled')}>▲</button><button type="button" data-dn="${x.id}" aria-label="아래로" ${i < mine.length - 1 ? '' : raw('disabled')}>▼</button></span></li>`)}</ul>`
        : html`<p class="note">등록된 서비스가 없습니다. 오른쪽 위 +로 추가합니다.</p>`}
      <a class="btn ext-pv" href="../car/?demo=1&id=demo0car00&ps=${tab}" target="_blank" rel="noopener">${ic('eye')} 고객 화면 미리보기</a>
      <p class="muted small ops-foot">미리보기는 예시 차량으로 열립니다. 켜 둔 서비스가 없으면 등록된 서비스 전체를 '연결된 모습'으로 보여 주고, 실제 이동은 하지 않습니다.</p>
      <p class="muted small ops-foot">고객 화면에는 켜 둔 서비스만 보입니다. 공식 조회 페이지만 연결하고, 상품 추천·중개 표현은 쓰지 않습니다. 고객에게 보이는 안내: “${NOTICE.join(' ')}”</p>
      <p class="muted small ops-foot">연결 가능한 공식 도메인: ${Object.entries(DOMAINS).map(([d, n]) => `${n}(${d})`).join(', ')}</p></section>`);
  };
  const edit = id => {
    const x = L.find(y => y.id === id) || clean({ kind: tab, on: false, order: L.filter(y => y.kind === tab).length + 1 });
    const f = (n, l, v, ph, sub = '') => html`<label class="f"><span>${l}${sub ? html` <small class="muted">${sub}</small>` : ''}</span><input name="${n}" value="${v}" placeholder="${ph}" autocomplete="off" spellcheck="false"></label>`;
    const d = sheet(html`<h2>${id ? '서비스 수정' : '서비스 추가'}</h2><form id="xf">
      <div class="segs">${KINDS.map(([k, l]) => html`<label><input type="radio" name="kind" value="${k}" ${x.kind === k ? raw('checked') : ''}><span>${l}</span></label>`)}</div>
      <div class="grid2">${f('name', '기관 이름', x.name, '예: 삼성화재')}${f('svc', '서비스명', x.svc, '예: 다이렉트 자동차보험')}</div>
      ${f('desc', '설명', x.desc, '예: 내 조건으로 보험료 계산', '40자 이내')}
      ${f('url', '연결 주소', x.url, 'https://', 'HTTPS·공식 도메인만')}
      ${f('logo', '로고 이미지 주소', x.logo, '비우면 이름 글자', '사용 허락을 확인한 공식 로고만')}
      <label class="sw sw--sm"><input type="checkbox" name="on" ${x.on ? raw('checked') : ''}><span><b>고객 화면에 표시</b></span></label>
      <div class="acts"><button type="button" class="btn" data-test>연결 테스트</button>${id ? html`<button type="button" class="btn btn--bad" data-del>삭제</button>` : ''}</div>
      <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">저장</button></div></form>`);
    const F = $('#xf', d), val = () => ({ ...x, kind: F.kind.value, name: F.name.value, svc: F.svc.value, desc: F.desc.value, url: F.url.value.trim(), logo: F.logo.value.trim(), on: F.on.checked });
    // 연결 테스트: 주소 형식·도메인 확인 후 새 창으로 열어 직접 확인한다(다른 사이트의 응답은 브라우저에서 읽을 수 없다)
    $('[data-test]', d).onclick = () => { const u = okUrl(F.url.value); if (!u) return toast('HTTPS와 승인된 공식 도메인 주소만 연결할 수 있습니다', 'bad'); open(u, '_blank', 'noopener'); toast('새 창에서 조회 페이지가 열리는지 확인해 주세요'); };
    const del = $('[data-del]', d); if (del) del.onclick = async () => { if (!await ask('서비스 삭제', `${x.name}을(를) 목록에서 지웁니다.`, '삭제', true)) return; try { await save(reorder(x.kind, L.filter(y => y.id !== id))); toast('삭제했습니다'); d.close(); draw(); } catch (err) { toast(api.errText(err), 'bad'); } };
    F.onsubmit = e => { e.preventDefault(); const y = val();
      if (!y.name.trim()) return toast('기관 이름을 적어 주세요', 'bad');
      if (y.url && !okUrl(y.url)) return toast('HTTPS와 승인된 공식 도메인 주소만 저장할 수 있습니다', 'bad');
      if (y.on && !y.url) return toast('연결 주소가 있어야 고객에게 보입니다', 'bad');
      if (y.logo && !okLogo(y.logo)) return toast('로고는 공식 도메인 또는 사이트 저장소의 HTTPS 이미지만 됩니다', 'bad');
      if (y.kind !== x.kind) y.order = L.filter(z => z.kind === y.kind).length + 1;
      const next = id ? L.map(z => z.id === id ? y : z) : [...L, y];
      busy($('.btn--main', F), '저장 중…', async () => { try { await save(reorder(x.kind, next)); tab = y.kind; toast('저장했습니다'); d.close(); draw(); } catch (err) { toast(api.errText(err), 'bad'); } });
    };
  };
  draw();
  box.addEventListener('change', e => { if (e.target.name === 'kind' && e.target.closest('.ext-tabs')) { tab = e.target.value; draw(); } });
  box.addEventListener('click', async e => {
    const t = e.target; if (t.closest('[data-add]')) return edit('');
    const ed = t.closest('[data-ed]'); if (ed) return edit(ed.dataset.ed);
    const mv = t.closest('[data-up],[data-dn]'); if (!mv) return;
    const id = mv.dataset.up || mv.dataset.dn, mine = L.filter(x => x.kind === tab), i = mine.findIndex(x => x.id === id), j = i + (mv.dataset.up ? -1 : 1);
    if (j < 0 || j >= mine.length) return; [mine[i], mine[j]] = [mine[j], mine[i]];
    mine.forEach((x, k) => { x.order = k + 1; }); mv.disabled = true;
    try { await save([...L.filter(x => x.kind !== tab), ...mine]); draw(); } catch (err) { toast(api.errText(err), 'bad'); draw(); }
  });
}
