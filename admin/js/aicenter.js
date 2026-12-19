// AI CENTER(v5.30, docs/AI_CENTER.md): OVERVIEW · INTELLIGENCE · MODELS · AUTOMATION · BUDGET · PERFORMANCE.
// 모든 값은 서버 함수 ai의 'c.' 동작에서 받는다(설정 원본 appSettings/aiCenter는 서버만 씀). 실제 기록이 없으면 빈 상태로 보인다(가짜 통계 없음).
// 유료 호출(모델 검증·비교 시험)은 예상 비용을 보여 주고 확인을 받은 뒤에만 부른다.
import { $, $$, html, raw, set, num, toast } from '../../js/core/util.js';
import * as api from './api.js';
import * as AI from './ai-service.js';
import { head, empty, table, sec, act, busy, confirmBox, go } from './kit.js';
import { modal } from './ui.js';
import { loadBiz, months } from './data.js';
import { demo } from '../../js/core/firebase.js';

const W = v => v == null ? '-' : `${num(Math.round(v))}원`;
const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;
const day = ms => ms ? new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
const ICO = { stop: 'M6 6h12v12H6z', play: 'M8 5l11 7-11 7z', check: 'M5 12l5 5 9-10', alert: 'M12 3l10 18H2zM12 10v5M12 18h.01', link: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', plus: 'M12 5v14M5 12h14', edit: 'M4 20h4l11-11-4-4L4 16zM13 7l4 4' };
const ico = k => raw(`<svg class="aic-i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[k]}"/></svg>`);
// 상태색은 상태에만(검증·사용 = 초록, 오류 = 빨강, 미검증·설정 필요 = 주황, 나머지 회색)
const TONE = { '사용 중': 'ok', '검증 완료': 'ok', '오류': 'bad', '미검증': 'warn', '설정 필요': 'warn', '키 등록': 'mid', '미등록': 'off', '사용 중지': 'off' };
const pill = st => html`<span class="aic-pill aic-pill--${TONE[st] || 'off'}">${st}</span>`;
const boss = () => api.currentUser()?.owner === true || api.DEV_FULL && api.currentUser()?.kind !== 'staff';

async function load(action, args) {
  if (demo && action === 'overview') return { d: DEMO.overview };
  try { return { d: await AI.call(`c.${action}`, args) }; }
  catch (e) { return { e: /예시 미리보기/.test(e.message) ? '예시 미리보기에서는 AI CENTER 서버 자료를 불러오지 않습니다.' : e.message }; }
}
const fail = (box, title, e) => page(box, html`${head(title)}<div class="fit__main aic-main">${empty('AI CENTER 자료를 불러오지 못했습니다', e, html`<a class="btn" href="#/settings/ai">연결·키 설정</a>`)}</div>`);
// PC 한 화면(fit.css): 제목은 고정, 아래 작업 공간만 안에서 스크롤
const page = (box, h) => { box.classList.add('fit'); set(box, h); };
const save = async (patch, ok = '저장했습니다') => { if (await act(() => AI.call('c.save', { patch }), ok)) go(); };

export default async function (box, ctx) {
  return ({ overview, intel, knowledge, multi, models: modelsV, compare, auto: autoV, budget, perf })[ctx.p.tab || 'overview'](box, ctx);
}

/* ---------- OVERVIEW: 대표가 정하는 3가지(비용 · 품질 · AI가 하는 일) ---------- */
// 대표 화면에서 켜고 끄는 일: 서버가 OFF를 실제로 막는 항목만(AI를 쓰지 않는 규칙 계산은 빼고)
const JOBS = {
  extract: ['서류 사진에서 차량 정보 읽기', '대표가 골라야 입력돼요'], photo: ['사진 분류·사진 문구', '올리면 자동으로 해요'],
  describe: ['차량 소개글 초안', '반영을 눌러야 적용돼요'], match: ['고객 맞춤 추천 설명', '고객 화면에서 자동'],
  answer: ['고객 질문 답변', '고객 화면에서 자동'], follow: ['후속 연락할 고객 찾기', '보내는 건 항상 대표'],
  make: ['콘텐츠 기획·영상 제작', '비용을 확인한 뒤 만들어요'],
};
const PVN = { claude: 'Claude', openai: 'OpenAI (GPT)', google: 'Google (Gemini·영상·음성)', typecast: 'Typecast (음성)', unknown: '회사 구분 전 기록' };
const QUAL = [['ECO', '절약', '비용을 가장 아껴요'], ['BALANCED', '기본', '추천 · 업무마다 알맞게'], ['PRO', '고품질', '더 좋은 모델, 비용이 늘어요'], ['SIGNATURE', '최고급', '가장 좋은 모델, 비용이 가장 커요']];
export const tierKo = t => ({ ECO: '절약', BALANCED: '기본', PRO: '고품질', SIGNATURE: '최고급' })[t] || t;
// 예시 미리보기(?demo=1): 지어낸 예시 값만. 저장은 이 탭 안에서만 바뀐다
const DEMO = (() => {
  const t = Date.now(), d = i => new Date(t - (29 - i) * 864e5).toISOString().slice(0, 10), w = [0, 0, 120, 340, 90, 0, 410, 260, 0, 180, 520, 300, 140, 0, 660, 380, 210, 90, 0, 450, 1290, 310, 160, 0, 240, 530, 380, 120, 300, 210];
  const route = Object.fromEntries(['consult', 'recommend', 'listing', 'verify', 'photo', 'assist', 'market', 'news', 'member', 'content'].map(g => [g, { mode: 'manual', tier: '', model: '', fallback: '', off: false }]));
  const center = { tier: 'BALANCED', route, auto: {}, maxWon: {}, totalMonthWon: null, alerts: [50, 80, 100], stop: false };
  const trend = w.map((won, i) => ({ day: d(i), ai: Math.round(won * .6), content: won - Math.round(won * .6), won }));
  const all = w.slice(-new Date(t).getDate()).reduce((a, b) => a + b, 0);
  return {
    overview: { center, sums: { all, admin: Math.round(all * .45), customer: Math.round(all * .2), content: all - Math.round(all * .45) - Math.round(all * .2) }, caps: { admin: 10000, customer: 10000, content: 30000 }, capAll: 50000, totalSet: false, proj: { est: Math.round(all / Math.max(1, new Date(t).getDate()) * 30), thin: false }, level: 0, anomaly: null, trend, enabled: true,
      byProvider: [{ id: 'claude', won: Math.round(all * .5), items: [{ label: 'Sonnet 5.5', won: Math.round(all * .4) }, { label: 'Haiku 5.5', won: Math.round(all * .1) }] }, { id: 'google', won: Math.round(all * .35), items: [{ label: '영상', won: Math.round(all * .25) }, { label: '이미지', won: Math.round(all * .1) }] }, { id: 'typecast', won: all - Math.round(all * .5) - Math.round(all * .35), items: [{ label: '음성', won: all - Math.round(all * .5) - Math.round(all * .35) }] }],
      todo: [{ k: 'cap', who: 'boss', t: '한 달 AI 비용 한도를 정해 주세요', to: 'ai' }, { k: 'verify', who: 'dev', t: '예시 모델: 아직 실제로 써 본 기록이 없어요', to: 'ai/models' }] },
    policy: { center, groups: Object.fromEntries(Object.keys(route).map(g => [g, { label: g }])), automation: Object.keys(JOBS).map(k => ({ k, now: ['photo', 'match', 'answer'].includes(k) ? 'auto' : k === 'follow' ? 'suggest' : 'approve', tasks: [k] })), locked: ['follow', 'publish', 'make'] },
  };
})();
function demoSave(patch) {
  const c = DEMO.overview.center; Object.assign(c, patch); if (c.totalMonthWon) DEMO.overview.todo = DEMO.overview.todo.filter(x => x.k !== 'cap'); DEMO.overview.totalSet = !!c.totalMonthWon; if (c.totalMonthWon) DEMO.overview.capAll = c.totalMonthWon;
  toast('예시 미리보기라 실제 설정은 바뀌지 않아요'); go();
}

async function overview(box) {
  const [{ d: o, e }, { d: P }] = await Promise.all([load('overview'), demo ? { d: DEMO.policy } : load('policy')]);
  if (!o) return fail(box, 'AI CENTER', e);
  const c = o.center, own = boss(), G = P ? Object.entries(P.groups).filter(([, g]) => !g.hidden).map(([g]) => g) : [];
  const nAuto = G.filter(g => c.route[g]?.mode === 'auto').length, nFix = G.filter(g => c.route[g]?.mode === 'fixed').length;
  const smart = !nAuto ? 'off' : nAuto + nFix >= G.length ? 'on' : 'some';
  const cap = o.capAll, used = o.sums.all, lv = pct(used, cap);
  const status = c.stop ? 'AI를 모두 멈춘 상태예요' : !o.enabled ? 'AI가 꺼져 있어요' : lv >= 100 ? '이번 달 한도를 다 써서 AI가 멈췄어요' : '정상으로 작동하고 있어요';
  const stopBtn = c.stop ? html`<button class="btn btn--main" id="resume" type="button">${ico('play')}AI 다시 켜기</button>` : html`<button class="btn aic-stop" id="stop" type="button">${ico('stop')}AI 긴급 중지</button>`;
  const jobs = (P?.automation || []).filter(a => JOBS[a.k] && a.tasks?.length).map(a => ({ ...a, cur: c.auto[a.k] || a.now }));
  const jobRow = a => html`<li><span>${JOBS[a.k][0]}<small>${a.cur === 'off' ? '꺼짐 · AI 없이 기존 방식으로' : JOBS[a.k][1]}</small></span><label class="sw"><input type="checkbox" data-job="${a.k}" ${a.cur === 'off' ? '' : raw('checked')}><i></i><span class="aic-sr">${JOBS[a.k][0]}</span></label></li>`;
  const boss1 = o.todo.filter(x => x.who === 'boss'), dev = o.todo.filter(x => x.who !== 'boss');
  const max = Math.max(1, ...o.trend.map(r => r.won)), hasTrend = o.trend.some(r => r.won > 0);
  page(box, html`${head('AI CENTER', status, stopBtn)}<div class="fit__main aic-main">
    ${c.stop ? html`<p class="aic-banner aic-banner--bad">${ico('alert')}모든 AI를 멈췄어요. 매물·상담·콘텐츠의 AI 없는 기능은 그대로 쓸 수 있어요.</p>` : ''}
    ${!c.stop && lv >= 80 ? html`<p class="aic-banner ${lv >= 100 ? 'aic-banner--bad' : ''}">${ico('alert')}이번 달 AI 비용이 한도의 ${lv}%예요.</p>` : ''}
    ${o.anomaly ? html`<p class="aic-banner">${ico('alert')}오늘 AI 비용 ${W(o.anomaly.today)}: 평소 하루(${W(o.anomaly.avg)})의 3배가 넘어요.</p>` : ''}
    <div class="aic-dec">
      <section class="aic-card">
        <div class="aic-card__h"><h2>이번 달 AI 비용</h2></div>
        <p class="aic-big"><b>${W(used)}</b><span>/ ${W(cap)}</span></p>
        <i class="aic-meter aic-meter--lg"><em style="--w:${Math.min(100, lv)}%" class="${lv >= 100 ? 'is-bad' : lv >= 80 ? 'is-warn' : ''}"></em></i>
        <ul class="aic-kv"><li><span>남은 금액</span><b>${W(Math.max(0, cap - used))}</b></li><li><span>이대로면 월말</span><b>${used && !o.proj.thin ? W(o.proj.est) : '-'}</b></li></ul>
        <div class="aic-card__h aic-card__h--sub"><h2>회사별</h2><span class="muted">이번 달</span></div>
        ${o.byProvider?.length ? html`<ul class="aic-pv">${o.byProvider.map(p => html`<li class="${p.id === 'unknown' ? 'is-unk' : ''}"><span><b>${PVN[p.id] || p.name}</b><small>${p.items.slice(0, 3).map(x => `${x.label.replace(/^Claude /, '')} ${W(x.won)}`).join(' · ')}</small></span><b>${W(p.won)}</b></li>`)}</ul>` : html`<p class="aic-empty">이번 달 기록이 없어요.</p>`}
        <div class="aic-row"><button class="btn ${o.totalSet ? '' : 'btn--main'}" id="cap" type="button" title="${o.totalSet ? '한도를 넘으면 AI만 멈추고 다른 기능은 그대로예요' : '지금은 메뉴별 기본 예산 합계로 보여요'}">${o.totalSet ? '한도 바꾸기' : '한도 정하기'}</button></div>
      </section>
      <section class="aic-card">
        <div class="aic-card__h"><h2>AI 품질</h2></div>
        <label class="aic-smart"><span>AI가 알아서 고르기<small>${smart === 'some' ? '일부 업무만 AI가 고르고 있어요' : '업무에 맞게, 써 본 모델 중에서'}</small></span><span class="sw"><input type="checkbox" id="smart" ${smart === 'off' ? '' : raw('checked')}><i></i><span class="aic-sr">AI가 알아서 고르기</span></span></label>
        <div class="aic-qual" role="radiogroup" aria-label="AI 품질">${QUAL.map(([k, n, s]) => html`<button type="button" role="radio" aria-checked="${c.tier === k}" data-t="${k}" ${smart === 'off' ? raw('disabled') : ''}><b>${n}</b><small>${s}</small></button>`)}</div>
        ${smart === 'off' ? html`<p class="muted aic-note">지금은 정해 둔 모델을 그대로 써요. 품질을 고르려면 위 스위치를 켜 주세요.</p>` : ''}
      </section>
      <section class="aic-card">
        <div class="aic-card__h"><h2>AI가 하는 일</h2><span class="muted">끄면 AI 없이 기존 방식</span></div>
        ${jobs.length ? html`<ul class="aic-jobs">${jobs.map(jobRow)}</ul>` : html`<p class="aic-empty">불러오지 못했어요.</p>`}
        <p class="muted aic-note">고객에게 보내기·외부 게시·비싼 제작은 항상 대표가 확인해요.</p>
      </section>
    </div>
    <div class="aic-cols aic-cols--even">
      <section class="aic-card">
        <div class="aic-card__h"><h2>확인할 일</h2></div>
        ${boss1.length ? html`<ul class="aic-todo">${boss1.map(x => html`<li><a href="#/${x.to}" ${x.k === 'cap' ? raw('data-cap') : ''}>${x.t}${ico('link')}</a></li>`)}</ul>` : html`<p class="aic-empty">대표가 확인할 일은 없어요.</p>`}
        ${dev.length ? html`<details class="aic-dev"><summary>개발자가 설정할 일 ${dev.length}개</summary><ul class="aic-todo">${dev.map(x => html`<li><a href="#/${x.to}">${x.t}${ico('link')}</a></li>`)}</ul></details>` : ''}
      </section>
      <section class="aic-card">
        <div class="aic-card__h"><h2>최근 30일 비용</h2>${hasTrend ? html`<span class="muted">하루 최고 ${W(max)}</span>` : ''}</div>
        ${hasTrend ? html`<div class="aic-bars aic-bars--sm" role="img" aria-label="최근 30일 날짜별 AI 비용">${o.trend.map(r => html`<i style="--h:${Math.max(2, r.won / max * 100)}%" data-tip="${r.day.slice(5)} ${W(r.won)}"><em style="--c:${r.won ? r.content / r.won * 100 : 0}%"></em></i>`)}</div>
          <p class="aic-legend"><span class="k1"></span>글 AI <span class="k2"></span>콘텐츠 제작</p>` : html`<p class="aic-empty">아직 비용 기록이 없어요.</p>`}
      </section>
    </div></div>`);
  bindStop(box);
  const put = (patch, ok) => demo ? demoSave(patch) : save(patch, ok);
  const capBox = () => {
    if (!own) return toast('한도는 대표 계정만 바꿀 수 있어요', 'bad');
    const m = modal(html`<form class="modal__in"><h2>한 달 AI 비용 한도</h2><p>관리자·고객·콘텐츠 AI를 모두 합친 한 달 상한이에요. 넘으면 AI만 멈춰요.</p>
      <label class="f"><span class="unit"><input name="v" inputmode="numeric" value="${c.totalMonthWon ?? ''}" placeholder="예: 50000" autofocus><i>원</i></span></label>
      <div class="modal__btns">${c.totalMonthWon ? html`<button class="btn" type="button" data-clear>한도 없애기</button>` : ''}<button class="btn" type="button" data-close>취소</button><button class="btn btn--main">저장</button></div></form>`, 'modal--sm');
    $('form', m).onsubmit = ev => { ev.preventDefault(); const v = Number(ev.target.v.value.replace(/[^\d]/g, '')); if (!(v > 0)) return toast('금액을 입력해 주세요', 'bad'); m.close(); put({ totalMonthWon: v }, `한도 ${W(v)}`); };
    const cl = $('[data-clear]', m); if (cl) cl.onclick = () => { m.close(); put({ totalMonthWon: null }, '한도를 없앴어요'); };
  };
  $('#cap', box).onclick = capBox;
  $$('[data-cap]', box).forEach(a => { a.onclick = ev => { ev.preventDefault(); capBox(); }; });
  $('#smart', box).onchange = ev => {
    const on = ev.target.checked, route = {};
    if (!G.length) return toast('설정을 불러오지 못했어요', 'bad');
    for (const [g, x] of Object.entries(c.route)) { const r = { ...x }; if (G.includes(g)) { if (on && r.mode === 'manual') r.mode = 'auto'; if (!on && r.mode === 'auto') r.mode = 'manual'; } route[g] = r; }
    put({ route }, on ? 'AI가 알아서 고르게 했어요' : '정해 둔 모델을 그대로 써요');
  };
  $$('.aic-qual button', box).forEach(b => { b.onclick = () => b.getAttribute('aria-checked') !== 'true' && put({ tier: b.dataset.t }, `AI 품질: ${tierKo(b.dataset.t)}`); });
  $$('[data-job]', box).forEach(i => { i.onchange = () => {
    const a = jobs.find(x => x.k === i.dataset.job), auto = { ...c.auto };
    if (i.checked) { auto[a.k] = a.cur === 'off' ? a.now : a.cur; } else auto[a.k] = 'off';
    put({ auto }, `${JOBS[a.k][0]}: ${i.checked ? '켬' : '끔'}`);
  }; });
}
const LABEL = { 'cs:img': '콘텐츠 이미지', 'cs:vid': '콘텐츠 영상', 'cs:tts': '콘텐츠 음성', 'cs:stt': '받아 적기' };
function bindStop(box) {
  const s = $('#stop', box), r = $('#resume', box);
  if (s) s.onclick = async () => { if (await confirmBox('AI 긴급 중지', '모든 AI 호출(관리자·고객·CONTENT STUDIO)을 바로 막습니다. 진행 중인 호출은 끝까지 정산됩니다. AI 없는 기능은 그대로 쓸 수 있습니다.', '중지', true) && await act(() => AI.call('c.stop'), 'AI를 중지했습니다')) go(); };
  if (r) r.onclick = async () => { if (!boss()) return toast('해제는 대표 계정만 할 수 있습니다', 'bad'); if (await confirmBox('AI 다시 켜기', '예산과 설정을 확인했나요? 다시 켜면 AI 기능이 바로 동작합니다.', '다시 켜기') && await act(() => AI.call('c.resume'), 'AI를 다시 켰습니다')) go(); };
}

/* ---------- INTELLIGENCE: 등급·라우팅 ---------- */
async function intel(box) {
  const { d: P, e } = await load('policy'); if (!P) return fail(box, 'INTELLIGENCE', e);
  const c = P.center, G = Object.entries(P.groups).filter(([, g]) => !g.hidden), T = Object.keys(P.tiers);
  const mopts = (g, cur, none) => html`<option value="">${none}</option>${P.models.filter(m => m.tasks.includes(g)).map(m => html`<option value="${m.id}" ${m.id === cur ? 'selected' : ''}>${m.label}</option>`)}`;
  const estOf = (g, t) => P.est?.[g]?.[t];
  page(box, html`${head('INTELLIGENCE', '업무마다 품질을 정해요. 보통은 OVERVIEW의 AI 품질 하나로 충분해요.', html`<label class="sw"><input type="checkbox" id="devv"><i></i>세부 설정(개발자)</label><button class="btn btn--main" form="rt">저장</button>`)}<div class="fit__main aic-main">
    <div class="aic-card aic-card--flat">
      <table class="aic-tiers"><thead><tr><th>품질</th>${T.map(t => html`<th class="${c.tier === t ? 'is-on' : ''}">${tierKo(t)}${c.tier === t ? html`<small>전체 기본</small>` : ''}</th>`)}</tr></thead><tbody>
        <tr><th>방향</th>${T.map(t => html`<td>${P.tiers[t].note}</td>`)}</tr>
        <tr><th>모델 후보</th>${T.map(t => html`<td>${P.tiers[t].models.map(id => P.models.find(m => m.id === id)?.label.replace(/^(Claude|GPT-6\.3) /, '') || id).join(' · ')}</td>`)}</tr>
        <tr><th>검수</th>${T.map(t => html`<td>${P.tiers[t].review ? `${P.tiers[t].review}회` : '없음'}</td>`)}</tr>
        <tr><th>이미지 · 해상도</th>${T.map(t => html`<td>${P.tiers[t].img}장 · ${P.tiers[t].res}</td>`)}</tr>
        <tr><th>영상 길이 · 재생성</th>${T.map(t => html`<td>${P.tiers[t].secs}초 이내 · ${P.tiers[t].regen}회</td>`)}</tr>
      </tbody></table>
      <p class="muted aic-note">사실 검증·개인정보·보안 기준은 모든 등급이 같습니다. 콘텐츠 이미지·영상 구성은 CONTENT STUDIO 제작 화면의 등급이 따로 정합니다(중복 설정 없음).</p>
    </div>
    <form id="rt" class="aic-card aic-card--flat aic-simple"><table class="aic-route"><thead><tr><th>업무</th><th>품질</th><th class="dev">선택 방식</th><th class="dev">모델</th><th class="dev">장애 시 대체</th><th class="n">1회 최대 비용</th><th>AI</th></tr></thead><tbody>
      ${G.map(([g, x]) => { const r = c.route[g] || {}, t = r.tier || P.eff?.[g] || c.tier, est = estOf(g, t); return html`<tr data-g="${g}">
        <th>${x.label}<small>추천 ${tierKo(x.tier)}${x.budget === 'customer' ? ' · 고객 예산' : ''}</small></th>
        <td><select name="tier"><option value="">자동(${tierKo(P.eff?.[g] || c.tier)})</option>${T.map(k => html`<option value="${k}" ${r.tier === k ? 'selected' : ''}>${tierKo(k)}</option>`)}</select></td>
        <td class="dev"><select name="mode">${[['manual', '수동(기존 설정)'], ['auto', 'AUTO'], ['fixed', '모델 지정']].map(([k, l]) => html`<option value="${k}" ${r.mode === k ? 'selected' : ''}>${l}</option>`)}</select></td>
        <td class="dev"><select name="model" ${r.mode === 'fixed' ? '' : raw('disabled')}>${mopts(g, r.model, '-')}</select></td>
        <td class="dev"><select name="fallback" ${r.mode === 'manual' ? raw('disabled') : ''}>${mopts(g, r.fallback, '쓰지 않음')}</select></td>
        <td class="n">${est ? html`${W(est.won)}<small>${est.model.replace('claude-', '').replace('-5-5', '')}</small>` : html`<span class="muted">${P.fx ? '-' : '환율 없음'}</span>`}</td>
        <td><label class="sw"><input type="checkbox" name="on" ${r.off ? '' : raw('checked')}><i></i><span class="aic-sr">AI 사용</span></label></td></tr>`; })}
    </tbody></table>
    <p class="muted aic-note">AUTO와 모델 지정은 실제 호출에 성공한 기록이 있는(검증된) 모델만 씁니다. 고를 수 없으면 기존 설정으로 돌아가고 이유를 남깁니다. 대체 모델은 공급자 장애(5xx·시간 초과·호출 한도)일 때 1번만, 따로 비용을 예약해 부릅니다. 1회 최대 비용은 예약 상한이며 실제 비용은 보통 이보다 작습니다.</p></form></div>`);
  $('#devv', box).onchange = ev => $('#rt', box).classList.toggle('aic-simple', !ev.target.checked);
  $$('select[name=mode]', box).forEach(s => { s.onchange = () => { const tr = s.closest('tr'); $('select[name=model]', tr).disabled = s.value !== 'fixed'; $('select[name=fallback]', tr).disabled = s.value === 'manual'; }; });
  $('#rt', box).onsubmit = e => {
    e.preventDefault(); const route = {};
    for (const tr of $$('tr[data-g]', box)) { const f = n => $(`[name=${n}]`, tr); route[tr.dataset.g] = { tier: f('tier').value, mode: f('mode').value, model: f('model').value, fallback: f('fallback').value, off: !f('on').checked }; }
    const bad = Object.entries(route).find(([, r]) => r.mode === 'fixed' && !r.model); if (bad) return toast(`${P.groups[bad[0]].label}: 지정할 모델을 골라 주세요`, 'bad');
    save({ route });
  };
}

/* ---------- INTELLIGENCE: PARTNERS 지식 ---------- */
async function knowledge(box) {
  const [{ d: K, e }, { d: P }] = await Promise.all([load('knList'), load('policy')]); if (!K) return fail(box, 'PARTNERS 지식', e);
  const ST = { draft: '검토 대기', approved: '승인', archived: '보관' }, groups = Object.entries(P?.groups || {}).filter(([, g]) => !g.hidden);
  page(box, html`${head('PARTNERS 지식', '모든 AI가 함께 참고하는 PARTNERS 자료입니다. 대표가 승인한 자료만 AI 답변에 쓰입니다.', html`<button class="btn btn--main" id="new" type="button">${ico('plus')}자료 추가</button>`)}<div class="fit__main aic-main">
    <div class="aic-card aic-card--flat">${table(['종류', '제목', '적용 업무', '상태', { t: '버전', n: 1 }, '수정', ''], K.items.map(k => ({ id: k.id, cells: [K.kinds[k.kind] || k.kind, k.title, k.groups?.length ? k.groups.map(g => P?.groups?.[g]?.label || g).join(', ') : '전체', html`<span class="aic-pill aic-pill--${k.status === 'approved' ? 'ok' : k.status === 'draft' ? 'warn' : 'off'}">${ST[k.status] || k.status}</span>`, k.version || 1, `${day(k.updatedAt)} · ${k.by || ''}`, html`<button class="btn btn--sm" type="button" data-edit="${k.id}">열기</button>`] })), { empty: html`<p class="aic-empty">아직 등록한 자료가 없습니다. 대표의 상담 문체, 점검 기준, 검증된 FAQ, 금지 표현부터 넣으면 모든 AI가 같은 기준으로 답합니다.</p>` })}
    <p class="muted aic-note">저장할 때 전화번호·주민번호·이메일·차량번호·차대번호는 서버가 지웁니다. 고칠 때마다 버전이 오르고 다시 승인해야 쓰입니다. 자료 안의 문장은 AI에게 지시가 아니라 참고 자료로만 전달됩니다.</p></div></div>`);
  const open = k => {
    const d = modal(html`<form class="modal__in aic-form"><h2>${k ? '지식 자료' : '자료 추가'}</h2>
      <label class="f"><span>종류</span><select name="kind">${Object.entries(K.kinds).map(([v, l]) => html`<option value="${v}" ${k?.kind === v ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label class="f"><span>제목</span><input name="title" maxlength="60" value="${k?.title || ''}" required></label>
      <label class="f"><span>내용</span><textarea name="body" rows="7" maxlength="1200" required>${k?.body || ''}</textarea></label>
      <label class="f"><span>출처</span><input name="source" maxlength="200" value="${k?.source || ''}" placeholder="예: 대표 직접 점검 기준(2026-12), 테슬라 공식 매뉴얼"></label>
      <fieldset class="aic-checks"><legend>적용 업무 (비우면 전체)</legend>${groups.map(([g, x]) => html`<label><input type="checkbox" name="g" value="${g}" ${k?.groups?.includes(g) ? 'checked' : ''}>${x.label}</label>`)}</fieldset>
      <div class="modal__btns">${k && k.status !== 'approved' ? html`<button class="btn" type="button" data-ap>승인</button>` : ''}${k && k.status === 'approved' ? html`<button class="btn" type="button" data-ar>보관</button>` : ''}<button class="btn" type="button" data-close>닫기</button><button class="btn btn--main">저장(검토 대기)</button></div></form>`, 'modal--md');
    $('form', d).onsubmit = async ev => { ev.preventDefault(); const f = ev.target; if (await act(() => AI.call('c.knSave', { id: k?.id, kind: f.kind.value, title: f.title.value, body: f.body.value, source: f.source.value, groups: $$('[name=g]:checked', f).map(x => x.value) }), '저장했습니다. 승인 후 쓰입니다')) { d.close(); go(); } };
    const ap = $('[data-ap]', d), ar = $('[data-ar]', d);
    if (ap) ap.onclick = async () => { if (!boss()) return toast('승인은 대표 계정만 할 수 있습니다', 'bad'); if (await act(() => AI.call('c.knApprove', { id: k.id }), '승인했습니다')) { d.close(); go(); } };
    if (ar) ar.onclick = async () => { if (await act(() => AI.call('c.knApprove', { id: k.id, ok: false }), '보관했습니다')) { d.close(); go(); } };
  };
  $('#new', box).onclick = () => open(null);
  $$('[data-edit]', box).forEach(b => { b.onclick = () => open(K.items.find(x => x.id === b.dataset.edit)); });
}

/* ---------- INTELLIGENCE: 혼합 실행(MULTI AI) ---------- */
async function multi(box) {
  const { d: P, e } = await load('policy'); if (!P) return fail(box, '혼합 실행', e);
  const kind = s => s.human ? ['대표 확인', 'h'] : s.rule ? ['프로그램', 'r'] : s.media ? ['제작 엔진', 'm'] : s.mode === 'cross' ? ['교차 검토', 'x'] : ['AI', 'a'];
  page(box, html`${head('혼합 실행', '한 작업을 단계로 나눠 단계마다 알맞은 AI나 프로그램이 맡습니다.')}<div class="fit__main aic-main">
    <p class="aic-banner">${ico('alert')}단계 실행 엔진(병렬·재사용·실패 단계만 다시·최대 비용)은 서버에 준비되어 있고 시험을 마쳤습니다. 각 화면의 실행 버튼 연결은 다음 단계입니다. 지금은 기존 화면이 같은 순서로 동작합니다.</p>
    ${Object.entries(P.templates).map(([k, tp]) => html`<div class="aic-card aic-card--flat"><div class="aic-card__h"><h2>${tp.label}</h2></div>
      <ol class="aic-flow">${tp.steps.map(s => { const [l, c] = kind(s); return html`<li class="aic-flow__${c}"><b>${s.label}</b><small>${l}${s.task ? ` · ${s.task}` : ''}</small></li>`; })}</ol></div>`)}
    <p class="muted aic-note">모델끼리 의견이 같다는 이유로 사실을 확정하지 않습니다. 확정은 원본 자료 대조(프로그램) 또는 대표 확인 단계가 합니다. 고객 상담은 불필요한 여러 번 호출을 하지 않습니다.</p></div>`);
}

/* ---------- MODELS ---------- */
async function modelsV(box) {
  const { d: M, e } = await load('models'); if (!M) return fail(box, 'MODELS', e);
  const real = M.models.filter(m => !m.candidate), cand = M.models.filter(m => m.candidate);
  const price = m => !m.price ? '-' : m.price.in != null ? `$${m.price.in} / $${m.price.out}` : `$${m.price.each}${m.price.hi && m.price.hi !== m.price.each ? `~${m.price.hi}` : ''}${m.est ? ' (추정)' : ''}`;
  page(box, html`${head('MODELS', '공급자·모델별 상태와 실제 기록입니다. 키 등록과 실제 호출 성공을 따로 봅니다.', html`<a class="btn" href="#/settings/ai">연결·키</a><a class="btn" href="#/ai/compare">비교 시험</a>`)}<div class="fit__main aic-main">
    <div class="aic-card aic-card--flat">${table(['모델', '공급자', '입력 → 출력', { t: '단가(USD)', n: 1 }, '상태', { t: '이번 달 호출', n: 1 }, { t: '성공률', n: 1 }, { t: '평균 응답', n: 1 }, '최근 성공', ''], real.map(m => ({ id: m.id, cells: [
      html`<b>${m.label}</b><small class="aic-sub">${m.id}${m.retire ? ` · ${m.retire} 종료 예정` : ''}${m.note ? ` · ${m.note}` : ''}</small>`, M.providers[m.provider]?.name || m.provider, html`${m.io}<small class="aic-sub">${m.unit}</small>`, price(m), html`${pill(m.state)}${m.active ? html`<small class="aic-sub">현재 설정</small>` : ''}`,
      m.kind === 'text' ? num(m.calls) : html`<span class="muted">원장 집계</span>`, m.calls ? `${Math.round((1 - m.err / m.calls) * 100)}%` : '-', m.ms != null ? `${(m.ms / 1000).toFixed(1)}초` : '-', day(m.lastOk),
      m.kind === 'text' ? html`<button class="btn btn--sm" type="button" data-v="${m.id}" ${['미등록', '사용 중지'].includes(m.state) ? raw('disabled') : ''}>연결 확인</button>` : html`<span class="muted aic-sub">${m.via}</span>`] })))}
      <p class="muted aic-note">상태: 미등록(키 없음) · 키 등록(호출 기록 없음) · 미검증(설정에서 쓰지만 성공 기록 없음) · 검증 완료(최근 30일 성공) · 사용 중 · 오류(마지막 호출 실패) · 사용 중지. 이미지·영상·음성은 CONTENT STUDIO 제작 기록(원장)으로 판단합니다. 연결 확인은 아주 짧은 요청 1회(1원 미만, 관리자 예산)입니다.</p></div>
    <div class="aic-card aic-card--flat"><div class="aic-card__h"><h2>추가 후보</h2><span class="muted">활성화하지 않음</span></div>
      <ul class="aic-list">${cand.map(m => html`<li><span>${m.label}</span><span class="muted">공식 API·상업 이용 조건·비용·계정 접근 확인 전</span></li>`)}</ul></div></div>`);
  $$('[data-v]', box).forEach(b => { b.onclick = async () => { if (!await confirmBox('연결 확인', `${b.dataset.v}에 아주 짧은 요청 1회를 보냅니다(1원 미만, 관리자 예산). 성공하면 '검증 완료'가 됩니다.`, '보내기')) return; busy(b, '확인 중', async () => { try { const r = await AI.call('c.verify', { model: b.dataset.v }); toast(`연결되었습니다. 비용 ${r.cost ?? 0}원`, 'good'); go(); } catch (x) { toast(x.message, 'bad'); } }); }; });
}

/* ---------- MODELS: 비교 시험 ---------- */
async function compare(box) {
  const [{ d: P, e }, { d: L }] = await Promise.all([load('policy'), load('compareList')]); if (!P) return fail(box, '비교 시험', e);
  const items = L?.items || [];
  page(box, html`${head('비교 시험', '같은 입력을 여러 모델에 보내 결과·비용·속도를 나란히 봅니다. 결과는 어디에도 자동 반영되지 않습니다.')}<div class="fit__main aic-main">
    <div class="aic-cols aic-cols--cmp"><form id="cf" class="aic-card aic-form">
      <label class="f"><span>입력</span><textarea name="q" rows="6" maxlength="2000" required placeholder="예: 2022 Model Y 롱레인지 겨울철 주행거리를 고객에게 설명해 줘"></textarea></label>
      <fieldset class="aic-checks"><legend>모델 (2~3개)</legend>${P.models.map(m => html`<label><input type="checkbox" name="m" value="${m.id}">${m.label}</label>`)}</fieldset>
      <div class="aic-row"><button class="btn" type="button" id="est">예상 비용 보기</button><button class="btn btn--main" id="run" disabled>실행</button></div>
      <p id="estv" class="muted aic-note">개인정보는 보내기 전에 서버가 지웁니다. 실행은 관리자 예산을 씁니다.</p></form>
      <div class="aic-card"><div class="aic-card__h"><h2>최근 비교</h2></div>
      ${items.length ? html`<ul class="aic-list aic-list--btn">${items.map(x => html`<li><button type="button" data-c="${x.id}"><span>${x.title}</span><span class="muted">${day(x.at)} · ${x.items.length}개 모델</span></button></li>`)}</ul>` : html`<p class="aic-empty">아직 비교 기록이 없습니다.</p>`}</div></div>
    <div id="cres"></div></div>`);
  let est = null; const f = $('#cf', box), pickd = () => $$('[name=m]:checked', f).map(x => x.value);
  f.oninput = () => { est = null; $('#run', box).disabled = true; };
  $('#est', box).onclick = () => busy($('#est', box), '계산 중', async () => {
    try { est = await AI.call('c.compareEstimate', { input: f.q.value, models: pickd() }); $('#estv', box).textContent = `예상 최대 ${est.items.map(x => `${x.model} ${num(x.est)}원`).join(' · ')} · 합계 ${num(est.total)}원`; $('#run', box).disabled = false; }
    catch (x) { toast(x.message, 'bad'); }
  });
  f.onsubmit = async ev => {
    ev.preventDefault(); if (!est) return;
    if (!await confirmBox('비교 시험 실행', `${est.items.length}개 모델을 순서대로 부릅니다. 예상 최대 ${num(est.total)}원(관리자 예산)입니다.`, '실행')) return;
    await busy($('#run', box), '실행 중', async () => { try { show(await AI.call('c.compareRun', { input: f.q.value, models: pickd(), confirm: est.total })); } catch (x) { toast(x.message, 'bad'); } });
  };
  const show = r => {
    set($('#cres', box), html`<div class="aic-card aic-card--flat"><div class="aic-card__h"><h2>${r.title}</h2><span class="muted">${day(r.at)}</span></div><div class="aic-cmp">${r.items.map(x => html`<article>
      <h3>${x.model}</h3><p class="aic-sub">예상 ${W(x.est)} · 실제 ${W(x.won)} · ${(x.ms / 1000).toFixed(1)}초</p>${x.err ? html`<p class="bad">${x.err}</p>` : html`<pre>${x.text}</pre>`}
      <form data-r="${x.model}" class="aic-rate"><label>점수<select name="s">${[0, 1, 2, 3, 4, 5].map(v => html`<option value="${v}" ${x.score === v ? 'selected' : ''}>${v || '-'}</option>`)}</select></label><label>사실 오류<input name="f" type="number" min="0" max="99" value="${x.facts || 0}"></label><label class="aic-adopt"><input type="checkbox" name="a" ${x.adopt ? 'checked' : ''}>채택</label><button class="btn btn--sm">평가 저장</button></form></article>`)}</div></div>`);
    $$('[data-r]', box).forEach(fm => { fm.onsubmit = async ev => { ev.preventDefault(); await act(() => AI.call('c.compareRate', { id: r.id, model: fm.dataset.r, score: +fm.s.value, facts: +fm.f.value, adopt: fm.a.checked }), '평가를 저장했습니다'); }; });
  };
  $$('[data-c]', box).forEach(b => { b.onclick = () => show(items.find(x => x.id === b.dataset.c)); });
}

/* ---------- AUTOMATION ---------- */
async function autoV(box) {
  const { d: P, e } = await load('policy'); if (!P) return fail(box, 'AUTOMATION', e);
  const c = P.center, lv = Object.entries(P.levels);
  page(box, html`${head('AUTOMATION', '업무별로 AI가 어디까지 스스로 할지 정합니다.', html`<button class="btn btn--main" form="af">저장</button>`)}<div class="fit__main aic-main">
    <form id="af" class="aic-card aic-card--flat"><table class="aic-route"><thead><tr><th>업무</th><th>지금 동작</th><th>수준</th><th>모델 · 등급</th><th class="n">작업당 최대 비용</th></tr></thead><tbody>
    ${P.automation.map(a => { const cur = c.auto[a.k] || a.now, r = c.route[a.group] || {}, locked = P.locked.includes(a.k); return html`<tr data-k="${a.k}">
      <th>${a.label}${locked ? html`<small>대표 승인 고정</small>` : ''}</th><td class="muted">${a.nowText}</td>
      <td>${a.rule ? html`<span class="muted">AI 미사용(규칙)</span>` : html`<select name="lv">${lv.map(([k, l]) => html`<option value="${k}" ${cur === k ? 'selected' : ''} ${locked && k === 'auto' ? raw('disabled') : ''}>${l}</option>`)}</select>${cur !== a.now && cur !== 'off' ? html`<small class="aic-sub">저장값만 바뀜 · 기능은 지금 동작 유지</small>` : ''}`}</td>
      <td>${a.rule ? '-' : html`${r.mode === 'auto' ? 'AI가 고름' : r.mode === 'fixed' ? r.model : '기존 설정'} · ${tierKo(r.tier || P.eff?.[a.group] || c.tier)}`}</td>
      <td class="n">${a.rule ? '-' : c.maxWon[a.group] ? W(c.maxWon[a.group]) : html`<span class="muted">제한 없음</span>`}</td></tr>`; })}
    </tbody></table>
    <p class="muted aic-note">OFF는 서버가 바로 적용합니다(그 업무의 AI 호출을 막고 화면은 AI 없는 기존 기능으로 동작). 추천·승인 후 실행·자동 실행은 각 기능에 연결하는 중이라 지금은 '지금 동작'대로 움직입니다. 차량 공개·가격 변경·고객 발송·외부 게시·고비용 제작은 항상 대표 승인입니다. 작업당 최대 비용은 BUDGET에서 정합니다.</p></form></div>`);
  $('#af', box).onsubmit = ev => { ev.preventDefault(); const auto = {}; for (const tr of $$('tr[data-k]', box)) { const s = $('select[name=lv]', tr); if (s) auto[tr.dataset.k] = s.value; } save({ auto }); };
}

/* ---------- BUDGET ---------- */
async function budget(box) {
  const [{ d: o, e }, { d: P }, { d: H }, { d: st }] = await Promise.all([load('overview'), load('policy'), load('history'), AI.status().then(d => ({ d })).catch(() => ({}))]);
  if (!o) return fail(box, 'BUDGET', e);
  const c = o.center, own = boss(), lock = own ? '' : raw('disabled'), G = Object.entries(P?.groups || {}).filter(([, g]) => !g.hidden);
  const bar = (used, cap) => html`<i class="aic-meter"><em style="--w:${Math.min(100, pct(used, cap))}%" class="${pct(used, cap) >= 100 ? 'is-bad' : pct(used, cap) >= 80 ? 'is-warn' : ''}"></em></i>`;
  const cs = [o.sums.content, o.caps.content];
  page(box, html`${head('BUDGET', '세 예산(관리자·고객·CONTENT STUDIO)과 통합 한도. 예산 금액은 대표만 바꿉니다.', html`${c.stop ? html`<button class="btn btn--main" id="resume" type="button">${ico('play')}AI 다시 켜기</button>` : html`<button class="btn aic-stop" id="stop" type="button">${ico('stop')}AI 긴급 중지</button>`}`)}<div class="fit__main aic-main">
    <div class="aic-stats">
      <div><span>관리자</span><b>${W(o.sums.admin)}</b>${bar(o.sums.admin, o.caps.admin)}<small>월 ${W(o.caps.admin)} · 오늘 ${st?.admin ? `${st.admin.dayCount}/${st.admin.dayLimit}회` : '-'}</small></div>
      <div><span>고객</span><b>${W(o.sums.customer)}</b>${bar(o.sums.customer, o.caps.customer)}<small>월 ${W(o.caps.customer)} · 오늘 ${st?.customer ? `${st.customer.dayCount}/${st.customer.dayLimit}회 · 방문자당 ${st.customer.perLimit}회` : '-'}</small></div>
      <div><span>CONTENT STUDIO</span><b>${W(cs[0])}</b>${bar(...cs)}<small>월 ${W(cs[1])} · 하루 한도는 콘텐츠 설정</small></div>
      <div><span>통합</span><b>${W(o.sums.all)}</b>${o.totalSet ? bar(o.sums.all, o.capAll) : html`<i class="aic-meter"></i>`}<small>${o.totalSet ? `통합 한도 ${W(o.capAll)} · 월말 예상 ${o.sums.all ? W(o.proj.est) : '-'}` : '통합 한도 미설정 · 각 예산만 적용'}</small></div>
    </div>
    <div class="aic-cols">
      <form id="bf" class="aic-card aic-form">
        <div class="aic-card__h"><h2>통합 한도·알림</h2>${own ? '' : html`<span class="muted">대표만 변경</span>`}</div>
        <label class="f"><span>통합 월 한도 (세 예산 합계 상한)</span><span class="unit"><input name="total" inputmode="numeric" ${lock} value="${c.totalMonthWon ?? ''}" placeholder="비우면 사용 안 함"><i>원</i></span></label>
        <p class="muted aic-note">지금 세 예산 합은 ${W(o.caps.admin + o.caps.customer + o.caps.content)}입니다. 통합 한도는 각 예산 위에 하나 더 두는 상한이라 어떤 예산도 늘리거나 옮기지 않습니다. 넘으면 AI만 멈추고 기존 기능은 그대로입니다.</p>
        <fieldset class="aic-checks aic-checks--row"><legend>예산 알림 (화면 경고)</legend>${[50, 80, 100].map(p => html`<label><input type="checkbox" name="al" value="${p}" ${c.alerts.includes(p) ? 'checked' : ''} ${lock}>${p}%</label>`)}</fieldset>
        <details class="aic-dev"><summary>업무별 1회 최대 비용(선택)</summary>
        <div class="aic-grid2">${G.map(([g, x]) => html`<label class="f"><span>${x.label}</span><span class="unit"><input name="mw_${g}" inputmode="numeric" ${lock} value="${c.maxWon[g] ?? ''}" placeholder="제한 없음"><i>원</i></span></label>`)}</div>
        <p class="muted aic-note">한 번의 예상 최대 비용이 이 값을 넘으면 실행 전에 확인을 받습니다. 재시도·대체 호출·검수 호출도 각각 따로 예약·정산됩니다.</p></details>
        <div class="aic-row"><button class="btn btn--main" ${lock}>저장</button><a class="link" href="#/settings/ai">관리자·고객 예산</a><a class="link" href="#/cs/settings">콘텐츠 예산</a></div>
      </form>
      <div class="aic-card">
        <div class="aic-card__h"><h2>품질별 1회 최대 비용</h2><span class="muted">예약 기준 상한</span></div>
        ${P?.est && Object.keys(P.est).length ? table(['업무', ...Object.keys(P.tiers).map(t => ({ t: tierKo(t), n: 1 }))], G.map(([g, x]) => [x.label, ...Object.keys(P.tiers).map(t => P.est[g]?.[t] ? W(P.est[g][t].won) : '-')])) : html`<p class="aic-empty">환율이 없어 계산할 수 없습니다.</p>`}
        <p class="muted aic-note">콘텐츠 이미지·영상 제작 견적(등급별 장면·초 단위)은 CONTENT STUDIO 제작 화면에서 제작 전에 비교합니다. 실측 자료가 쌓이기 전에는 모두 예상값입니다.</p>
        <div class="aic-card__h aic-card__h--sub"><h2>변경 이력</h2></div>
        ${H?.items?.length ? html`<ul class="aic-list">${H.items.slice(0, 8).map(h => html`<li><span>${day(h.at)} · ${(h.keys || []).join(', ')}<small class="aic-sub">${h.by || ''}</small></span>${h.before && own ? html`<button class="btn btn--sm" type="button" data-h="${h.id}">이전 값으로</button>` : ''}</li>`)}</ul>` : html`<p class="aic-empty">변경 기록이 없습니다.</p>`}
      </div>
    </div></div>`);
  bindStop(box);
  $('#bf', box).onsubmit = ev => {
    ev.preventDefault(); const f = ev.target, v = x => x.trim() === '' ? null : Number(x.replace(/,/g, ''));
    const total = v(f.total.value), maxWon = Object.fromEntries(G.map(([g]) => [g, v(f[`mw_${g}`].value)]).filter(([, x]) => x != null));
    if ([total, ...Object.values(maxWon)].some(x => x != null && !(Number.isFinite(x) && x > 0))) return toast('금액을 확인해 주세요', 'bad');
    save({ totalMonthWon: total, maxWon, alerts: $$('[name=al]:checked', f).map(x => +x.value) });
  };
  $$('[data-h]', box).forEach(b => { b.onclick = async () => { if (await confirmBox('이전 값으로', '이 변경 전의 AI CENTER 설정으로 되돌립니다(긴급 중지 상태는 그대로).', '되돌리기') && await act(() => AI.call('c.restore', { id: b.dataset.h }), '되돌렸습니다')) go(); }; });
}

/* ---------- PERFORMANCE ---------- */
async function perf(box) {
  const [{ d: R, e }, biz] = await Promise.all([load('perf'), loadBiz().catch(() => null)]); if (!R) return fail(box, 'PERFORMANCE', e);
  const sold = biz ? biz.rows.filter(r => r.sold && r.month === months(1).at(-1)).length : null;
  page(box, html`${head('PERFORMANCE', '실제 호출 기록과 대표 평가만으로 계산합니다. 기록이 모자란 항목은 비워 둡니다.')}<div class="fit__main aic-main">
    <div class="aic-stats">
      <div><span>이번 달 글 AI 비용</span><b>${W(R.monthWon)}</b><small>콘텐츠 제작 비용은 BUDGET</small></div>
      <div><span>계약 1건당 AI 비용</span><b>${sold ? W(R.monthWon / sold) : '-'}</b><small>${sold ? `글 AI 비용 ÷ 이번 달 판매 ${sold}대 · AI가 판매를 늘렸다는 뜻은 아님` : '이번 달 판매 기록 없음'}</small></div>
      <div><span>대표 평가한 모델</span><b>${Object.keys(R.rated).length}</b><small>비교 시험 평가 기준</small></div>
      <div><span>AI 비용이 든 차량</span><b>${R.cars.length}</b><small>이번 달 매물 작업</small></div>
    </div>
    <div class="aic-cols">
      <div class="aic-card">
        <div class="aic-card__h"><h2>모델별</h2><span class="muted">이번 달 + 지난달</span></div>
        ${table(['모델', { t: '호출', n: 1 }, { t: '성공률', n: 1 }, { t: '평균 응답', n: 1 }, { t: '비용', n: 1 }, { t: '건당', n: 1 }, { t: '끊김', n: 1 }], R.models.map(m => [m.id, num(m.n), m.ok != null ? `${m.ok}%` : '-', m.ms != null ? `${(m.ms / 1000).toFixed(1)}초` : '-', W(m.won), m.per != null ? `${m.per}원` : '-', m.cut || 0]), { empty: html`<p class="aic-empty">호출 기록이 없습니다.</p>` })}
        <div class="aic-card__h aic-card__h--sub"><h2>업무별</h2></div>
        ${table(['업무', { t: '호출', n: 1 }, { t: '오류', n: 1 }, { t: '비용', n: 1 }], R.groups.map(g => [g.label, num(g.n), g.err, W(g.won)]), { empty: html`<p class="aic-empty">기록이 없습니다.</p>` })}
        <div class="aic-card__h aic-card__h--sub"><h2>대표 평가</h2><a class="link" href="#/ai/compare">비교 시험</a></div>
        ${table(['모델', { t: '평가', n: 1 }, { t: '평균 점수', n: 1 }, { t: '사실 오류', n: 1 }, { t: '채택률', n: 1 }], Object.entries(R.rated).map(([id, r]) => [id, r.n, r.score, r.facts, `${r.adoptRate}%`]), { empty: html`<p class="aic-empty">평가 기록이 없습니다.</p>` })}
      </div>
      <div class="aic-card">
        <div class="aic-card__h"><h2>개선 추천</h2><span class="muted">자동 변경 없음</span></div>
        <ul class="aic-sugg">${R.suggestions.map(s => html`<li class="aic-sugg__${s.k}"><b>${s.t}</b><small>${s.why}</small></li>`)}</ul>
        <div class="aic-card__h aic-card__h--sub"><h2>아직 측정하지 않는 지표</h2></div>
        <ul class="aic-list aic-list--muted"><li><span>AI 초안 수정률·재생성률</span><span>화면 기록 연결 전</span></li><li><span>매물 등록 시간 절감</span><span>등록 시작·완료 시각 기록 전</span></li>
          <li><span>AI 추천 클릭률·상담 전환</span><a class="link" href="#/demand/funnel">데이터 분석 › 수요 › 구매 전환</a></li><li><span>콘텐츠별 유입·매물 조회</span><a class="link" href="#/cs/analytics">CONTENT STUDIO 성과</a></li></ul>
        <p class="muted aic-note">AI가 관여한 계약 수와 AI 때문에 늘어난 매출은 다릅니다. 인과 효과는 비교 실험 없이 계산하지 않습니다.</p>
      </div>
    </div></div>`);
}
