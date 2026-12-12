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
import { youtubeSettings } from './youtube.js';

// 서버 functions/lib/ai/tasks.js 의 작업 이름
const TASK = { copy: '판매 문구', talk: '상담 답장', caption: '사진 설명', photos: '사진 분류', docs: '서류 읽기', demand: '수요 분석', recommend: '고객 추천 설명', ping: '연결 확인' };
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
    set(box, bar('개발 미리보기', { back }));
    box.append(panel);
    return preview(panel, { alive });
  }
  if (sub === 'profile') return (await import('./profile.js')).profile(box, { parts, me, alive });
  if (sub === 'ai') return aiView(box, me, alive);
  if (sub === 'aiset') return aiSet(box, me, alive, parts[2] || 'conn');
  if (sub === 'consult') return consultView(box, alive);
  if (sub === 'trust') return trustView(box, alive);
  if (sub === 'loan') return loanView(box, alive);
  if (sub === 'pay') return payView(box, alive);
  if (sub === 'youtube') return youtubeSettings(box, me, alive);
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
  set(box, html`${bar('운영관리')}<section class="pad ops">
    <h2 class="ops-h">홈페이지</h2>
    <ul class="dh-list">
      ${row('#/ops/dev-preview', 'eye', '개발 미리보기', '매물 상세조회 · 가상 차량')}
      ${row('#/ops/profile', 'userplus', '대표 프로필', '소개 · 판매 철학 · AI 페르소나')}
      ${sw('formsOpen', 'userplus', '온라인 접수', '상담·판매·방문 신청 받기')}
      ${sw('analytics', 'trend', '이용 통계', '조회·검색·클릭 기록')}
      ${row('#/ops/consult', 'msg', '상담 버튼·약속 문구', `${cta} · ${h.ctaLabel || '상담 버튼'}`)}
      ${row('#/ops/trust', 'check', '안심 구매 안내', trustOn ? `${trustOn}개 표시 중` : '표시 중인 항목 없음')}
      ${row('#/ops/pay', 'doc', '계약금 결제', '금액·환불 안내·결제 내역·환불')}
      ${row('#/ops/loan', 'pct', '할부 금리', `연 ${guessRate(cost || {})}% · ${age == null ? '확인 기록 없음' : `${age}일 전 확인`}`, '')}
    </ul>
    <h2 class="ops-h">AI · 데이터</h2>
    <ul class="dh-list">
      ${row('#/ops/youtube', 'shoot', '외부 서비스 연동', 'YouTube 공개 데이터 · 채널 소유자 승인')}
      <li><a href="#/ops/ai">${ic('spark')}<span>AI 사용량<small>${AI.ready(A.s) ? (A.spent == null ? '기록을 읽지 못함' : `이번 달 ${won(A.spent)}${A.limit ? ` / 한도 ${won(A.limit)}` : ''}`) : 'AI 꺼짐'}</small>${A.limit && A.spent != null ? html`<i class="ops-meter ${pct(A.spent, A.limit) >= 80 ? 'is-warn' : ''}"><b style="width:${pct(A.spent, A.limit)}%"></b></i>` : ''}</span>${ic('chev')}</a></li>
      ${row('#/ops/aiset', 'edit', 'AI 설정', `${AI.ready(A.s) ? '켜짐' : '꺼짐'} · 고객 AI ${A.s.customer.enabled ? '켜짐' : '꺼짐'} · ASK 자유 질문 ${h.askLive === true ? '켜짐' : '꺼짐'}`)}
      <li><button type="button" id="bk">${ic('doc')}<span>데이터 백업<small>차량·고객·손익·설정 파일 내려받기</small></span>${ic('chev')}</button></li>
    </ul>
    <p class="muted small ops-foot">메뉴·배너·콘텐츠·계정은 <a class="ops-link" href="../admin/#/settings">PC 관리자</a>에서 바꿉니다.</p>
  </section>`);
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
    ${AI.ready(s) ? '' : html`<p class="note">AI가 꺼져 있습니다. <a class="ops-link" href="#/ops/aiset">AI 설정</a>에서 켜고 키를 등록합니다.</p>`}
    <h2 class="ops-h">작업별</h2>
    ${rows.length ? html`<ul class="dh-list">${rows.map(([k, x]) => html`<li><div class="ops-task"><span>${TASK[k] || k}<small>${x.n}회${x.e ? ` · 오류 ${x.e}` : ''}</small></span><small>${won(x.w)}</small></div></li>`)}</ul>` : html`<p class="note">이번 달 AI 사용 기록이 없습니다.</p>`}
    <h2 class="ops-h">예산별 한도</h2>
    <ul class="dh-list ops-buds">${bud('admin', '관리자 작업', qa)}${bud('customer', '고객 화면', qc, s.customer.enabled)}</ul>
    <p class="muted small ops-foot">${me.owner ? '오른쪽 위 연필로 월 한도와 하루 횟수를 바꿉니다.' : '한도는 대표 계정만 바꿀 수 있습니다.'} 한도를 넘으면 AI 없이 기존 기능으로 동작합니다.${st ? '' : ' AI 서버에 연결하지 못해 오늘 횟수는 보이지 않습니다.'}</p>
  </section>`);
  const lb = $('#lim', box); if (lb) lb.onclick = () => limitSheet(s);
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
      <label class="f"><span>내용</span><textarea id="ttx" rows="${k === 'steps' ? 6 : 4}" maxlength="400" placeholder="${ph}">${T[k].text}</textarea></label>
      <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-save>저장</button></div>`);
    $('[data-save]', d).onclick = ev => busy(ev.target, '저장 중…', async () => {
      const next = { ...T, [k]: { on: $('#ton', d).checked, text: $('#ttx', d).value.trim() } };
      if (next[k].on && !next[k].text) return toast('내용을 적어야 고객에게 보입니다', 'bad');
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
