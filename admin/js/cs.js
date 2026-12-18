// CONTENT STUDIO(v4.68, PHASE 01 기반). 계획: docs/CONTENT_STUDIO.md
// 하위 화면: HOME·CREATE·LIBRARY·PUBLISH·ANALYTICS·SETTINGS (menu.js의 p.tab). 이번 단계는 비용이 드는 호출을 하지 않는다.
// 연결 전인 지표·기능은 가짜 수치나 누를 수 있는 버튼 대신 '연결 전'과 연결 단계(PHASE)를 적는다.
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { confirmBox, busy, guard } from './ui.js';
import * as api from './api.js';
import { sec, empty, act } from './kit.js';
import * as C from './cs-config.js';
import * as D from './cs-data.js';
import { insights, bindChecks, ideaScreen, lastSources } from './cs-ideas.js';

const won = n => n == null ? '-' : `${num(Math.round(n))}원`;
const day = t => { const m = D.ms(t); if (!m) return '-'; const d = new Date(m); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const outs = p => (p.outs || []).map(k => C.OUT[k]?.label).filter(Boolean);
const catLabel = k => C.catOf(k)?.[1] || '';
const stageTag = s => html`<span class="cs-st cs-st--${s || 'idea'}">${C.STAGE[s] || C.STAGE.idea}</span>`;
const thumb = p => html`<span class="cs-th" aria-hidden="true">${(catLabel(p.cat) || 'P').split(' ')[0].slice(0, 1)}</span>`;
const go = h => { location.hash = h; };
const later = (t, ph) => html`<p class="cs-later"><b>${t}</b><span>${ph}</span></p>`;
const nav = (tab, right = '') => html`<div class="cs-bar"><nav class="cs-nav" aria-label="CONTENT STUDIO">${[['', 'HOME'], ['create', 'CREATE'], ['library', 'LIBRARY'], ['publish', 'PUBLISH'], ['analytics', 'ANALYTICS'], ['settings', 'SETTINGS']].map(([k, l]) => html`<a href="#/cs${k ? `/${k}` : ''}" ${(tab || 'home') === (k || 'home') ? html`aria-current="page"` : ''}>${l}</a>`)}</nav>${right}</div>`;
// 메뉴 이름은 위 탭이 보여 주므로 제목을 반복하지 않고 설명만 둔다
const lead = t => html`<p class="muted cs-lead">${t}</p>`;
const newBtn = () => html`<a class="btn btn--main cs-new" href="#/cs/create">+ 새 콘텐츠 제작</a>`;

export default async function (box, ctx) {
  const tab = ctx.p.tab || 'home';
  const V = { home, create, library, publish, analytics, settings }[tab] || home;
  box.classList.add('cst');
  await V(box, ctx);
}

/* ---------- HOME ---------- */
async function home(box) {
  const [L, set_] = await Promise.all([D.list(), D.settings()]), st = D.stats(L, set_);
  const recent = st.live.slice(0, 6), pub = publishLists(st.live);
  set(box, html`${nav('', newBtn())}
    <nav class="kpi kpi--auto cs-kpi">
      <div><span>조회수</span><b class="cs-off">연결 전</b><small>채널 성과 · PHASE 10</small></div>
      <div><span>구독자·팔로워</span><b class="cs-off">연결 전</b><small>YouTube·Instagram</small></div>
      <div><span>채널 성장률</span><b class="cs-off">연결 전</b><small>PHASE 10</small></div>
      <a href="#/cs/analytics"><span>이번 달 제작비</span><b>${won(st.month)}</b><small>기록된 실제 비용</small></a>
      <a href="#/cs/settings"><span>월 예산 잔액</span><b>${st.left == null ? '미설정' : won(st.left)}</b><small>${set_.monthWon > 0 ? `월 예산 ${won(set_.monthWon)}` : 'SETTINGS에서 설정'}</small></a>
    </nav>
    ${sec('AI INSIGHTS', await insights())}
    ${sec('제작 현황', html`<div class="cs-stages">${C.STAGES.map(([k, l]) => html`<a href="#/cs/library?stage=${k}" class="${st.by[k] ? '' : 'is-0'}"><span>${l}</span><b>${st.by[k] || 0}</b></a>`)}</div>`)}
    ${sec('최근 프로젝트', recent.length ? html`<ul class="cs-list">${recent.map(p => html`<li>${thumb(p)}<div class="cs-list__t"><b>${p.title || '제목 없음'}</b><small>${[catLabel(p.cat), outs(p).join(' · ')].filter(Boolean).join(' · ')}</small></div>${stageTag(p.stage)}<span class="cs-list__n">${won(p.cost?.actualWon || 0)}</span><span class="cs-list__d">${day(p.updatedAt)}</span><a class="btn" href="#/cs/create?id=${p.id}">이어서 작업</a></li>`)}</ul>`
      : empty('아직 만든 콘텐츠가 없습니다', '첫 콘텐츠의 주제를 정해 보세요.', newBtn()), recent.length ? html`<a class="link" href="#/cs/library">전체 ${st.live.length}개</a>` : '')}
    ${sec('게시 일정', schedule(pub))}`);
  bindChecks(box, lastSources, () => home(box));
}
function publishLists(L) {
  const now = Date.now(), t0 = new Date().setHours(0, 0, 0, 0), t1 = t0 + 864e5, at = p => D.ms(p.publish?.at);
  return {
    today: L.filter(p => p.stage === 'scheduled' && at(p) >= t0 && at(p) < t1),
    next: L.filter(p => p.stage === 'scheduled' && at(p) >= t1).sort((a, b) => at(a) - at(b)).slice(0, 5),
    done: L.filter(p => p.stage === 'published').sort((a, b) => at(b) - at(a)).slice(0, 5), now,
  };
}
const schedule = s => html`<div class="cs-cols3">${[['오늘 게시 예정', s.today], ['다가오는 예약', s.next], ['최근 게시', s.done]].map(([t, l]) => html`<div><h3>${t}</h3>${l.length ? html`<ul class="cs-mini">${l.map(p => html`<li><a href="#/cs/create?id=${p.id}">${p.title}</a><small>${day(p.publish?.at)}</small></li>`)}</ul>` : html`<p class="muted small">없음</p>`}</div>`)}</div>`;

/* ---------- CREATE ---------- */
async function create(box, ctx) {
  const id = ctx.q.get('id');
  // 새 콘텐츠는 AI 아이디어 화면부터(직접 입력은 ?custom=1)
  if (!id && !ctx.q.get('custom')) return ideaScreen(box, ctx, nav);
  const set_ = await D.settings();
  let P = id ? await D.get(id) : null;
  if (id && !P) return set(box, html`${nav('create')}${empty('프로젝트를 찾지 못했습니다', '삭제되었을 수 있습니다.', html`<a class="btn" href="#/cs/library">LIBRARY</a>`)}`);
  const vehicles = (await api.listVehicles().catch(() => [])).filter(v => !v.deletedAt && !v.isTest);
  P ||= { title: '', topic: '', cat: '', outs: [], step: 'topic', stage: 'idea', budget: { tier: set_.tier } };
  P.budget ||= { tier: set_.tier };
  let step = ctx.q.get('step') || P.step || 'topic', timer = 0, pend = {}, savedAt = 0;
  if (!C.STEPS.find(s => s[0] === step && s[2])) step = 'topic';

  // 자동 저장: 입력은 0.6초 뒤, 선택은 바로. 화면을 떠나면 남은 저장을 바로 보낸다
  const status = t => { const el = $('#cssave', box); if (el) el.textContent = t; };
  const flush = async () => {
    clearTimeout(timer); timer = 0; if (!P.id || !Object.keys(pend).length) return;
    const patch = pend; pend = {}; status('저장 중');
    try { await D.save(P.id, patch); savedAt = Date.now(); status(`저장됨 ${day(savedAt)}`); }
    catch (e) { pend = { ...patch, ...pend }; status('저장 실패'); toast(api.errText(e), 'bad'); }
  };
  const put = (patch, now) => { Object.assign(P, patch); Object.assign(pend, patch); if (!P.id) return; clearTimeout(timer); timer = now ? 0 : setTimeout(flush, 600); if (now) flush(); else status('입력 중'); };
  const leave = () => { flush(); removeEventListener('hashchange', leave); };
  addEventListener('hashchange', leave);
  guard.dirty = null;

  const valid = { topic: () => P.title.trim() && P.cat, format: () => P.outs.length, style: () => P.style, budget: () => C.capOf(P.budget, set_) };
  const reach = k => { const i = C.STEPS.findIndex(s => s[0] === k); return C.STEPS.slice(0, i).every(s => !valid[s[0]] || valid[s[0]]()); };
  const stepper = () => html`<ol class="cs-steps">${C.STEPS.map(([k, l, on, ph], i) => html`<li>${on && (P.id || k === 'topic') && reach(k)
    ? html`<button type="button" data-step="${k}" ${k === step ? html`aria-current="step"` : ''} class="${valid[k]?.() ? 'is-done' : ''}"><i>${i + 1}</i>${l}</button>`
    : html`<span class="is-off" title="${ph || '앞 단계를 먼저 정해 주세요'}"><i>${i + 1}</i>${l}${ph ? html`<small>${ph}</small>` : ''}</span>`}</li>`)}</ol>`;

  const body = {
    topic: () => html`<section class="cs-pane"><h2>무엇을 다룰까요?</h2>
      ${P.idea?.hook ? html`<div class="csx-from"><span class="csx-ai">AI</span><div><b>AI 기획</b><p>Hook “${P.idea.hook}”</p>${P.idea.flow?.length ? html`<p class="muted small">전개: ${P.idea.flow.join(' → ')}</p>` : ''}${P.idea.checks?.length ? html`<p class="muted small">사실 확인 필요: ${P.idea.checks.join(' / ')}</p>` : ''}</div></div>` : html`<p class="muted">직접 주제를 정합니다. AI 아이디어는 <a href="#/cs/create">CREATE 첫 화면</a>에서 받을 수 있어요.</p>`}
      <div class="cs-pick cs-pick--cat" role="group" aria-label="소재 분류">${C.CATS.map(([k, l, d]) => html`<button type="button" data-cat="${k}" aria-pressed="${P.cat === k}"><b>${l}</b><small>${d}</small></button>`)}</div>
      ${P.cat === 'partners' ? html`<label class="f"><span>연결할 매물 (선택)</span><select id="csvid"><option value="">매물 없이</option>${vehicles.map(v => html`<option value="${v.id}" ${P.vid === v.id ? 'selected' : ''}>${[v.model, v.trim, v.year && `${v.year}년`].filter(Boolean).join(' ')}</option>`)}</select><small class="hint">매물 콘텐츠는 실제 사진·확인된 정보만 씁니다.</small></label>` : ''}
      <label class="f"><span>콘텐츠 제목</span><input id="cstitle" maxlength="80" value="${P.title}" placeholder="예: 테슬라 배터리, 10년 타면 얼마나 줄까?"></label>
      <label class="f"><span>핵심 아이디어 (선택)</span><textarea id="cstopic" rows="3" maxlength="600" placeholder="다루고 싶은 내용, 꼭 넣을 사실, 참고 링크">${P.topic || ''}</textarea></label></section>`,
    format: () => html`<section class="cs-pane"><h2>어디에, 어떤 형식으로?</h2><p class="muted">여러 개를 고를 수 있어요. 대본·이미지·음성은 형식끼리 같이 써서 비용을 줄입니다.</p>
      <div class="cs-plat">${C.PLATFORMS.map(p => html`<div><h3>${p.label}</h3><div class="cs-pick" role="group" aria-label="${p.label}">${p.items.map(([k, l, kind]) => html`<button type="button" data-out="${k}" aria-pressed="${P.outs.includes(k)}"><b>${l}</b><small>${{ video: '영상', image: '이미지', text: '글' }[kind]}</small></button>`)}</div></div>`)}</div></section>`,
    style: () => html`<section class="cs-pane"><h2>어떤 느낌으로?</h2><p class="muted">스타일에 따라 길이·장면 수·색감·편집 속도가 정해집니다(자동 구성은 PHASE 04).</p>
      <div class="cs-pick cs-pick--style" role="group" aria-label="제작 스타일">${C.STYLES.map(([k, l, d]) => html`<button type="button" data-style="${k}" aria-pressed="${P.style === k}"><span class="cs-sw cs-sw--${k}" aria-hidden="true"><i></i></span><b>${l}</b><small>${d}</small></button>`)}</div></section>`,
    budget: () => html`<section class="cs-pane"><h2>제작 예산 상한</h2><p class="muted">아래 금액은 등급별 <b>상한 가안</b>이며 실제 API 가격이 아닙니다. 실제 예상 비용과 등급별 구성은 PHASE 05에서 모델 단가로 계산합니다.</p>
      <div class="cs-pick cs-pick--tier" role="group" aria-label="예산 등급">${C.TIERS.map(([k, l, , d]) => html`<button type="button" data-tier="${k}" aria-pressed="${P.budget?.tier === k}"><b>${l}</b><em>${k === 'custom' ? '직접 입력' : `최대 ${won(set_.tiers[k])}`}</em><small>${d}</small></button>`)}</div>
      ${P.budget?.tier === 'custom' ? html`<label class="f cs-custom"><span>상한 금액</span><span class="unit"><input id="cscap" inputmode="numeric" value="${P.budget.capWon || ''}"><i>원</i></span></label>` : ''}</section>`,
    plan: () => html`<section class="cs-pane"><h2>제작 계획</h2>
      <dl class="cs-sum">
        <div><dt>제목</dt><dd>${P.title}</dd><button type="button" class="link" data-step="topic">수정</button></div>
        ${P.idea?.hook ? html`<div><dt>오프닝 Hook</dt><dd>${P.idea.hook}</dd><button type="button" class="link" data-step="topic">보기</button></div>` : ''}
        <div><dt>분류</dt><dd>${catLabel(P.cat)}${P.vid ? html` · <a href="#/vehicles/${P.vid}">연결 매물</a>` : ''}</dd><button type="button" class="link" data-step="topic">수정</button></div>
        <div><dt>플랫폼·유형</dt><dd>${outs(P).join(', ')}</dd><button type="button" class="link" data-step="format">수정</button></div>
        <div><dt>스타일</dt><dd>${C.styleOf(P.style)?.[1]} · ${C.styleOf(P.style)?.[2]}</dd><button type="button" class="link" data-step="style">수정</button></div>
        <div><dt>예산 상한</dt><dd>${C.tierOf(P.budget.tier)?.[1]} · 최대 ${won(C.capOf(P.budget, set_))}</dd><button type="button" class="link" data-step="budget">수정</button></div>
      </dl>
      ${later('AI 제작 계획(대본·장면별 스토리보드·사용 모델·예상 비용)은 아직 연결 전입니다', 'PHASE 04~05에서 이 자리에 나타나고, 확인·승인한 뒤에만 유료 제작이 시작됩니다. 지금은 비용이 들지 않습니다.')}</section>`,
  };

  function draw() {
    set(box, html`${nav('create')}<div class="cs-top"><div><h1>${P.title || '새 콘텐츠'}</h1></div><span class="cs-save muted small" id="cssave" aria-live="polite">${P.id ? (savedAt ? `저장됨 ${day(savedAt)}` : '자동 저장') : '제목과 분류를 정하면 자동 저장을 시작합니다'}</span>${P.id ? stageTag(P.stage) : ''}</div>
      <div class="cs-create">${stepper()}<div class="cs-work">${body[step]()}
        <div class="cs-foot">${step !== 'topic' ? html`<button class="btn" type="button" id="csprev">이전</button>` : html`<span></span>`}${step !== 'plan' ? html`<button class="btn btn--main" type="button" id="csnext" ${valid[step]?.() ? '' : 'disabled'}>다음</button>` : html`<a class="btn" href="#/cs/library">LIBRARY로</a>`}</div></div></div>`);
    bind();
  }
  const refreshNext = () => { const b = $('#csnext', box); if (b) b.disabled = !valid[step]?.(); };
  const goStep = async k => { await flush(); step = k; if (P.id) put({ step: k }, true); history.replaceState(null, '', `#/cs/create${P.id ? `?id=${P.id}` : ''}`); draw(); $('.cs-work', box)?.scrollIntoView({ block: 'nearest' }); };
  function bind() {
    $$('[data-step]', box).forEach(b => b.onclick = () => goStep(b.dataset.step));
    $$('[data-cat]', box).forEach(b => b.onclick = () => { put({ cat: b.dataset.cat, ...(b.dataset.cat !== 'partners' && P.vid ? { vid: null } : {}) }, true); draw(); });
    $$('[data-out]', box).forEach(b => b.onclick = () => { const k = b.dataset.out, o = P.outs.includes(k) ? P.outs.filter(x => x !== k) : [...P.outs, k]; put({ outs: o, ...(o.length && P.stage === 'idea' ? { stage: 'planning' } : {}) }, true); b.setAttribute('aria-pressed', o.includes(k)); refreshNext(); });
    $$('[data-style]', box).forEach(b => b.onclick = () => { put({ style: b.dataset.style }, true); $$('[data-style]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); refreshNext(); });
    $$('[data-tier]', box).forEach(b => b.onclick = () => { put({ budget: { tier: b.dataset.tier, capWon: P.budget?.capWon ?? null } }, true); draw(); });
    const cap = $('#cscap', box); if (cap) cap.oninput = () => { const v = +cap.value.replace(/[^0-9]/g, '') || null; put({ budget: { tier: 'custom', capWon: v } }); refreshNext(); };
    const t = $('#cstitle', box); if (t) t.oninput = () => { put({ title: t.value }); $('.cs-top h1', box).textContent = t.value || '새 콘텐츠'; refreshNext(); };
    const tp = $('#cstopic', box); if (tp) tp.oninput = () => put({ topic: tp.value });
    const vs = $('#csvid', box); if (vs) vs.onchange = () => put({ vid: vs.value || null }, true);
    const pv = $('#csprev', box); if (pv) pv.onclick = () => goStep(C.STEPS[C.STEPS.findIndex(s => s[0] === step) - 1][0]);
    const nx = $('#csnext', box); if (nx) nx.onclick = () => busy(nx, '저장 중', async () => {
      if (!P.id) { // 첫 단계를 마치면 프로젝트를 만든다
        const ok = await act(async () => { P.id = await D.create({ title: P.title.trim(), topic: P.topic || '', cat: P.cat, vid: P.vid || null, budget: P.budget, step: 'format' }); pend = {}; });
        if (!ok) return; savedAt = Date.now(); history.replaceState(null, '', `#/cs/create?id=${P.id}`);
      }
      await goStep(C.STEPS[C.STEPS.findIndex(s => s[0] === step) + 1][0]);
    });
  }
  draw();
}

/* ---------- LIBRARY ---------- */
async function library(box, ctx) {
  let L = await D.list(), q = '', f = ctx.q.get('stage') || 'live', sort = 'upd';
  const F = [['live', '진행 중'], ['published', '게시 완료'], ['archived', '보관함'], ['all', '전체']];
  const match = p => (f === 'all' || (f === 'live' ? !['archived', 'published'].includes(p.stage) : p.stage === f))
    &&(!q || `${p.title} ${p.topic} ${catLabel(p.cat)}`.toLowerCase().includes(q));
  const rows = () => L.filter(match).sort((a, b) => sort === 'new' ? D.ms(b.createdAt) - D.ms(a.createdAt) : sort === 'title' ? (a.title || '').localeCompare(b.title || '', 'ko') : D.ms(b.updatedAt) - D.ms(a.updatedAt));
  set(box, html`${nav('library', newBtn())}${lead('프로젝트를 찾아 이어서 작업하거나 복제해 새로 만듭니다. 이미지·영상·음성 결과물 보관은 제작 단계(PHASE 06~07)와 함께 열립니다.')}
    <div class="cs-tools"><input type="search" id="csq" placeholder="제목·주제 검색" aria-label="검색"><div class="seg" role="group" aria-label="상태">${F.map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${f === k}">${l}</button>`)}${C.STAGE[f] && !F.some(x => x[0] === f) ? html`<button type="button" data-f="${f}" aria-pressed="true">${C.STAGE[f]}</button>` : ''}</div>
      <select id="cssort" aria-label="정렬"><option value="upd">최근 수정순</option><option value="new">만든 날순</option><option value="title">제목순</option></select></div>
    <div id="cslib"></div>`);
  const draw = () => {
    const R = rows();
    set($('#cslib', box), R.length ? html`<ul class="cs-list cs-list--lib">${R.map(p => html`<li data-id="${p.id}">${thumb(p)}<div class="cs-list__t"><b>${p.title || '제목 없음'}</b><small>${[catLabel(p.cat), outs(p).join(' · '), C.styleOf(p.style)?.[1]].filter(Boolean).join(' · ')}</small></div>${stageTag(p.stage)}<span class="cs-list__n">${won(p.cost?.actualWon || 0)}</span><span class="cs-list__d">${day(p.updatedAt)}</span>
      <span class="cs-acts">${p.stage === 'archived' ? html`<button class="btn" type="button" data-a="restore">복원</button><button class="btn btn--text" type="button" data-a="del">삭제</button>` : html`<a class="btn" href="#/cs/create?id=${p.id}">이어서 작업</a><button class="btn btn--text" type="button" data-a="dup">복제</button><button class="btn btn--text" type="button" data-a="arch">보관</button>`}</span></li>`)}</ul>`
      : empty(L.length ? '조건에 맞는 프로젝트가 없습니다' : '아직 만든 콘텐츠가 없습니다', '', L.length ? '' : newBtn()));
  };
  $('#csq', box).oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
  $('#cssort', box).onchange = e => { sort = e.target.value; draw(); };
  $$('[data-f]', box).forEach(b => b.onclick = () => { f = b.dataset.f; $$('[data-f]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
  $('#cslib', box).onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('[data-id]').dataset.id, p = L.find(x => x.id === id);
    if (b.dataset.a === 'dup') { if (await act(async () => { const n = await D.duplicate(p); go(`#/cs/create?id=${n}`); })) return; }
    if (b.dataset.a === 'arch') await act(() => D.save(id, { stage: 'archived', prevStage: p.stage }), '보관함으로 옮겼습니다');
    if (b.dataset.a === 'restore') await act(() => D.save(id, { stage: p.prevStage || 'idea' }), '복원했습니다');
    if (b.dataset.a === 'del') { if (!await confirmBox('프로젝트를 삭제할까요?', `'${p.title || '제목 없음'}'을 완전히 지웁니다. 되돌릴 수 없습니다.`, '삭제', true)) return; await act(() => D.remove(id), '삭제했습니다'); }
    L = await D.list(); draw();
  };
  draw();
}

/* ---------- PUBLISH ---------- */
async function publish(box) {
  const L = (await D.list()).filter(p => p.stage !== 'archived'), s = publishLists(L);
  set(box, html`${nav('publish')}${lead('최종 승인된 결과물만 게시합니다. 처음에는 사람이 확인한 뒤에만 외부에 올립니다.')}
    ${sec('게시 일정', schedule(s))}
    ${sec('채널 연결', html`<div class="cs-conn"><div><b>YouTube</b><span class="muted small">채널 분석 연결은 데이터 분석 › 유튜브 분석에서 관리합니다. 업로드 권한은 PHASE 09에서 따로 동의받습니다.</span></div><a class="btn" href="#/marketing/youtube">유튜브 분석</a></div>
      <div class="cs-conn"><div><b>Instagram</b><span class="muted small">비즈니스 계정·앱 검수 확인 후 PHASE 09에서 연결합니다.</span></div><span class="cs-off">연결 전</span></div>
      ${later('자동 게시·예약 게시는 아직 연결 전입니다', '그 전까지는 완성된 결과물을 내려받아 직접 올리는 방식으로 씁니다(결과물 제작 PHASE 06~07).')}`)}`);
}

/* ---------- ANALYTICS ---------- */
async function analytics(box) {
  const [L, set_] = await Promise.all([D.list(), D.settings()]), st = D.stats(L, set_);
  const pub = L.filter(p => p.stage === 'published').length, made = L.filter(p => ['review', 'revising', 'scheduled', 'published'].includes(p.stage)).length;
  set(box, html`${nav('analytics')}${lead('추적한 값만 보여 줍니다. 받을 수 없는 SNS 지표는 만들지 않습니다.')}
    ${sec('제작 효율', html`<nav class="kpi kpi--auto"><div><span>전체 프로젝트</span><b>${st.live.length}</b></div><div><span>제작 완료</span><b>${made}</b></div><div><span>게시 완료</span><b>${pub}</b></div><div><span>이번 달 제작비</span><b>${won(st.month)}</b></div><div><span>누적 제작비</span><b>${won(st.total)}</b></div></nav><p class="muted small">비용은 실제로 기록된 금액입니다. 유료 제작은 PHASE 05부터 기록됩니다.</p>`)}
    ${sec('브랜드 성장·콘텐츠 성과', html`${later('YouTube·Instagram 성과 수집은 아직 연결 전입니다', 'PHASE 10에서 조회수·구독자·시청 지속 시간·저장·공유를 공식 API로 받습니다. 채널 전체 지표는 지금도 기존 화면에서 볼 수 있습니다.')}<a class="btn" href="#/marketing/youtube">유튜브 분석 열기</a>`)}
    ${sec('사업 전환', html`${later('콘텐츠별 홈페이지 유입·가입·상담 전환은 PHASE 10에서 연결합니다', '콘텐츠마다 PARTNERS 링크에 출처 표시(?s=)를 붙여 기존 유입 분석으로 잽니다.')}<a class="btn" href="#/marketing/traffic">홈페이지 유입 분석 열기</a>`)}`);
}

/* ---------- SETTINGS ---------- */
async function settings(box) {
  const s = await D.settings(), boss = api.isBoss();
  set(box, html`${nav('settings')}${lead('콘텐츠 예산과 기본값을 정합니다. 예산은 대표만 바꿀 수 있습니다.')}
    <form id="csset" class="sec"><div class="sec__h"><h2>예산</h2></div>
      <div class="grid grid--2"><label class="f"><span>월간 콘텐츠 예산</span><span class="unit"><input name="monthWon" inputmode="numeric" value="${s.monthWon ?? ''}" ${boss ? '' : 'disabled'} placeholder="미설정"><i>원</i></span><small class="hint">관리자 AI 예산(AI 서비스 설정)과 따로 셉니다. 초과 차단은 PHASE 05에서 서버가 맡습니다.</small></label>
      <label class="f"><span>새 프로젝트 기본 등급</span><select name="tier" ${boss ? '' : 'disabled'}>${C.TIERS.filter(t => t[2]).map(([k, l]) => html`<option value="${k}" ${s.tier === k ? 'selected' : ''}>${l}</option>`)}</select></label></div>
      <h3 class="cs-h3">등급별 상한 (가안)</h3><div class="cs-tiers">${C.TIERS.filter(t => t[2]).map(([k, l]) => html`<label class="f"><span>${l}</span><span class="unit"><input name="t_${k}" inputmode="numeric" value="${s.tiers[k]}" ${boss ? '' : 'disabled'}><i>원</i></span></label>`)}</div>
      ${boss ? html`<div class="modal__btns"><button class="btn btn--main">저장</button></div>` : html`<p class="muted small">개발자 계정은 볼 수만 있습니다.</p>`}</form>
    ${sec('AI 서비스', html`<div class="cs-conn"><div><b>AI 모델·단가·키</b><span class="muted small">기존 AI 서비스 설정을 함께 씁니다(Claude 우선, 교체 가능).</span></div><a class="btn" href="#/settings/ai">AI 서비스 설정</a></div>`)}
    ${sec('자동화 수준', html`<p><b>LEVEL 1</b> · 직접 주제 입력 후 제작 <span class="muted small">— LEVEL 2~5는 AI 기획(PHASE 03)과 운영 자동화(PHASE 12) 뒤에 고릅니다.</span></p>`)}`);
  const f = $('#csset', box);
  f.onsubmit = async e => {
    e.preventDefault(); if (!boss) return;
    const n = k => { const v = f.elements[k].value.replace(/[^0-9]/g, ''); return v ? +v : null; };
    const tiers = Object.fromEntries(C.TIERS.filter(t => t[2]).map(([k]) => [k, n(`t_${k}`) ?? s.tiers[k]]));
    await busy($('.btn--main', f), '저장 중', () => act(() => D.saveSettings({ monthWon: n('monthWon'), tier: f.elements.tier.value, tiers }), '저장했습니다'));
  };
}
