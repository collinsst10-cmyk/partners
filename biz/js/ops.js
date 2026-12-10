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

// 서버 functions/lib/ai/tasks.js 의 작업 이름
const TASK = { copy: '판매 문구', talk: '상담 답장', caption: '사진 설명', photos: '사진 분류', docs: '서류 읽기', demand: '수요 분석', recommend: '고객 추천 설명', ping: '연결 확인' };
const won = n => `${num(Math.round(n || 0))}원`;
const pct = (a, b) => b > 0 ? Math.min(100, Math.round(a / b * 100)) : 0;
const back = '#/ops';

export default async function (box, { parts, me, alive }) {
  const sub = parts[1] || '';
  if (sub === 'ai') return aiView(box, me, alive);
  if (sub === 'consult') return consultView(box, alive);
  if (sub === 'trust') return trustView(box, alive);
  if (sub === 'loan') return loanView(box, alive);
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
      ${sw('formsOpen', 'userplus', '온라인 접수', '상담·판매·방문 신청 받기')}
      ${sw('analytics', 'trend', '이용 통계', '조회·검색·클릭 기록')}
      ${row('#/ops/consult', 'msg', '상담 버튼·약속 문구', `${cta} · ${h.ctaLabel || '상담 버튼'}`)}
      ${row('#/ops/trust', 'check', '안심 구매 안내', trustOn ? `${trustOn}개 표시 중` : '표시 중인 항목 없음')}
      ${row('#/ops/loan', 'pct', '할부 금리', `연 ${guessRate(cost || {})}% · ${age == null ? '확인 기록 없음' : `${age}일 전 확인`}`, '')}
    </ul>
    <h2 class="ops-h">AI · 데이터</h2>
    <ul class="dh-list">
      <li><a href="#/ops/ai">${ic('spark')}<span>AI 사용량<small>${AI.ready(A.s) ? (A.spent == null ? '기록을 읽지 못함' : `이번 달 ${won(A.spent)}${A.limit ? ` / 한도 ${won(A.limit)}` : ''}`) : 'AI 꺼짐'}</small>${A.limit && A.spent != null ? html`<i class="ops-meter ${pct(A.spent, A.limit) >= 80 ? 'is-warn' : ''}"><b style="width:${pct(A.spent, A.limit)}%"></b></i>` : ''}</span>${ic('chev')}</a></li>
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
    ${AI.ready(s) ? '' : html`<p class="note">AI가 꺼져 있습니다. 켜기와 키 등록은 PC 관리자 › AI 서비스 설정에서 합니다.</p>`}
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
