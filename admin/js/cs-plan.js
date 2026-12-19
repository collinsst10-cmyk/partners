// CONTENT STUDIO PHASE 04 AI CREATIVE DIRECTOR(v4.71): FORMAT·STYLE 고도화와 PLAN 작업공간.
// 실제 이미지·영상·음성은 만들지 않는다. 미리보기는 정적 틀(자막·문구·제작 방식 표시)이며 생성 결과처럼 보이지 않게 한다.
// 데이터: contentProjects.lens(보드별 길이), contentProjects.plan(스키마 PLAN_V). 계획 AI는 서버 cs_plan·cs_scene.
import { $, $$, html, num, toast } from '../../js/core/util.js';
import { confirmBox, busy } from './ui.js';
import { waitBar } from './cs-prog.js';
import * as C from './cs-config.js';
import * as D from './cs-data.js';
import { lensFrom, boardsOf, retime, resources, normItem, fromAi, blank, readiness, VIDEO, chars, sec } from './cs-board.js';

const won = n => n == null ? '-' : `${num(Math.round(n))}원`;
const lenTxt = b => b.unit === 's' ? sec(b.len) : `${b.len}장`;
const recTxt = f => f.unit === 's' ? `${sec(f.rec[0])}~${sec(f.rec[1])}` : f.rec[0] === f.rec[1] ? `${f.rec[0]}장` : `${f.rec[0]}~${f.rec[1]}장`;
const FACT = [['none', '해당 없음'], ['need', '확인 필요'], ['ok', '확인 완료']];

/* ---------- FORMAT ---------- */
export function formatPane(P) {
  const ai = new Set(P.idea?.outs?.length ? P.idea.outs : []), B = boardsOf(P);
  const card = k => { const o = C.OUT[k], f = C.FMT[k], on = P.outs.includes(k);
    return html`<button type="button" class="csf-card" data-out="${k}" aria-pressed="${on}">
      <span class="csf-ratio csf-ratio--${f.ratio.replace(':', 'x')}" aria-hidden="true"></span>
      <span class="csf-main"><b>${o.short}</b><small>${f.ratio} · ${recTxt(f)} · 난이도 ${f.level}</small><small class="csf-why">${ai.has(k) ? html`<span class="csx-ai">AI</span> ` : ''}${f.fit}</small></span></button>`; };
  return html`<section class="cs-pane"><h2>어디에, 어떤 형식으로?</h2><p class="muted">여러 개를 고를 수 있어요. ${ai.size ? html`<span class="csx-ai">AI</span> 표시는 이 아이디어에 AI가 고른 형식이에요${P.idea?.len ? ` (AI 기획 길이 ${P.idea.len})` : ''}.` : '같은 스토리보드를 쓰는 형식은 함께 만들어 비용을 줄입니다.'}</p>
    <div class="csf-plat">${C.PLATFORMS.map(p => html`<div><h3>${p.label}</h3><div class="csf-grid" role="group" aria-label="${p.label}">${p.items.map(([k]) => card(k))}</div></div>`)}</div>
    ${B.length ? html`<div class="csf-boards"><h3>함께 만드는 단위 <small class="muted">길이는 바꿀 수 있어요</small></h3>${B.map(b => html`<div class="csf-board"><b>${b.label}</b><span class="muted small">${b.outs.map(k => C.OUT[k].label).join(' · ')}${b.outs.length > 1 ? ' — 한 번 만들어 같이 씁니다' : ''}</span>
      <label class="csf-len"><span class="unit"><input type="number" data-len="${b.k}" min="${b.unit === 's' ? 5 : 1}" ${b.max ? html`max="${b.max}"` : ''} value="${b.len}" aria-label="${b.label} 길이"><i>${b.unit === 's' ? '초' : '장'}</i></span></label><small class="muted">권장 ${recTxt(b)}${b.max ? ` · 최대 ${b.unit === 's' ? sec(b.max) : `${b.max}장`}` : ''}</small></div>`)}
      <p class="muted small">공통 자원: 대본·내레이션은 모든 형식이 같이 쓰고, ${B.some(b => b.kind === 'image') && B.some(b => b.kind === 'video') ? '이미지 형식은 영상 장면의 그래픽·사진을 다시 씁니다.' : '같은 단위의 형식은 한 스토리보드를 씁니다.'} 규격: ${[...new Set(P.outs.map(k => `${C.OUT[k].short} ${C.FMT[k].px}`))].join(', ')}</p></div>` : ''}
    <details class="csf-spec"><summary>플랫폼 공식 규격</summary><ul>${Object.entries(C.FMT).map(([k, f]) => html`<li><b>${C.OUT[k].label}</b> ${f.ratio} · ${f.limit}</li>`)}</ul><p class="muted small">공식 문서에서 확인한 값(2026-12-18). 권장 길이는 PARTNERS 제작 가안입니다.</p></details></section>`;
}
export const formatValid = P => P.outs.length > 0;

/* ---------- STYLE ---------- */
export function stylePane(P) {
  const ai = P.idea?.style, s = C.STYLE_SET[P.style];
  return html`<section class="cs-pane"><h2>어떤 느낌으로?</h2><p class="muted">${ai ? html`<span class="csx-ai">AI</span> 표시가 AI가 고른 스타일이에요. 바꿔도 됩니다.` : '콘텐츠에 맞는 스타일을 고르세요.'} 브랜드 색(검정·골드)을 모든 콘텐츠에 강제하지 않아요.</p>
    <div class="cs-pick cs-pick--style" role="group" aria-label="제작 스타일">${C.STYLES.map(([k, l, d]) => html`<button type="button" data-style="${k}" aria-pressed="${P.style === k}"><span class="cs-sw cs-sw--${k}" aria-hidden="true"><i></i></span><b>${l}${ai === k ? html` <span class="csx-ai">AI</span>` : ''}</b><small>${d}</small></button>`)}</div>
    ${s ? html`<div class="css-set"><h3>${C.styleOf(P.style)[1]} 연출</h3><dl>${C.STYLE_KEYS.map(([k, l]) => html`<div><dt>${l}</dt><dd>${s[k]}</dd></div>`)}<div><dt>주로 쓰는 제작 방식</dt><dd>${s.vis.map(v => C.visOf(v)[1]).join(' · ')}</dd></div></dl>
      ${ai === P.style && P.idea?.styleHow?.length ? html`<p class="small"><span class="csx-ai">AI</span> 이 아이디어의 연출: ${P.idea.styleHow.join(' · ')}</p>` : ''}</div>` : ''}</section>`;
}

/* ---------- PLAN ---------- */
// env: { P, put(patch, now), draw(), box, set_, info(AI 상태 Promise) }
const ui = {}; // 프로젝트별 선택 상태(다시 그려도 유지)
export function planPane(env) {
  const { P } = env;
  if (!P.plan) return intro(env);
  const st = ui[P.id] ||= { b: P.plan.boards[0]?.k || 'all', i: 0 };
  if (st.b !== 'all' && !P.plan.boards.find(b => b.k === st.b)) st.b = P.plan.boards[0]?.k || 'all';
  const b = P.plan.boards.find(x => x.k === st.b), items = b ? (VIDEO(b.k) ? b.scenes : b.pages) : [];
  if (st.i >= items.length) st.i = Math.max(0, items.length - 1);
  const it = items[st.i], R = readiness(P.plan), res = P.plan.res || resources(P.plan), tier = C.tierOf(P.budget?.tier);
  return html`<section class="cs-pane csp">
    <div class="csp-top"><div class="csp-chips"><span>${P.outs.map(k => C.OUT[k]?.label).join(' · ')}</span><span>${C.styleOf(P.style)?.[1] || ''}</span>${P.plan.boards.map(x => html`<span>${C.BOARDS[x.k][0]} ${VIDEO(x.k) ? sec(x.scenes.reduce((a, s) => a + (+s.dur || 0), 0)) : x.k === 'post' ? '글' : `${x.pages.length}장`}</span>`)}<span>${tier?.[1] || ''} 상한 ${won(C.capOf(P.budget, env.set_))} <small>(가안)</small></span><span>${P.plan.manual ? '직접 작성' : `AI 계획 ${P.plan.cost?.cached ? '재사용' : won(P.plan.cost?.actual)}`}</span></div>
      <button type="button" class="btn" data-p="regen">전체 다시 기획</button></div>
    <nav class="csp-tabs" role="tablist">${[['all', '개요']].concat(P.plan.boards.map(x => [x.k, C.BOARDS[x.k][0]])).map(([k, l]) => html`<button type="button" role="tab" data-tab="${k}" aria-selected="${st.b === k}">${l}</button>`)}</nav>
    ${st.b === 'all' || !b ? overview(P) : b.k === 'post' && !b.pages.length ? postBoard(b) : html`<div class="csp-ws">
      <ol class="csp-list">${items.map((x, i) => html`<li><button type="button" data-i="${i}" aria-current="${i === st.i}"><span class="csp-n">${i + 1}</span><span class="csp-t"><b>${C.ROLES[x.role] || x.role}</b>${VIDEO(b.k) ? html`<small>${sec(x.s)}–${sec(x.e)}</small>` : ''}<em>${x.sub || x.head || x.say || x.shot || '비어 있음'}</em></span><span class="csp-v csp-v--${x.vis}" title="${C.visOf(x.vis)?.[2] || ''}">${C.visOf(x.vis)?.[1] || ''}</span>${x.fact === 'need' ? html`<i class="csp-dot" title="사실 확인 필요"></i>` : ''}</button></li>`)}</ol>
      <div class="csp-add"><button type="button" class="btn" data-p="add">+ ${VIDEO(b.k) ? '장면' : '장'} 추가</button></div>
      ${it ? preview(b, it, st.i, items.length) : html`<div class="csp-pv"></div>`}
      ${it ? editor(b, it, st.i, items.length, P, env) : html`<div class="csp-ed"><p class="muted">${VIDEO(b.k) ? '장면' : '장'}을 추가하세요.</p></div>`}
      ${b.k === 'post' ? postBoard(b) : ''}</div>`}
    <div class="csp-foot">
      ${b && VIDEO(b.k) ? html`<div class="csp-flow" aria-label="전체 흐름">${b.scenes.map((x, i) => html`<button type="button" data-i="${i}" class="csp-v--${x.vis} ${i === st.i ? 'is-on' : ''}" style="flex:${x.dur}" title="${i + 1}. ${C.ROLES[x.role] || ''} ${x.dur}초"></button>`)}</div>` : ''}
      <div class="csp-ready"><div><h3>제작 준비 상태</h3><ul>${R.map(([ok, t]) => html`<li class="${ok ? 'is-ok' : 'is-warn'}">${t}</li>`)}</ul></div>
        <div><h3>필요한 리소스</h3><ul class="csp-res">${C.VIS.filter(v => res.vis[v[0]]).map(([k, l]) => html`<li><span class="csp-v csp-v--${k}">${l}</span><b>${res.vis[k]}</b>${res.secs[k] ? html`<small>${sec(res.secs[k])}</small>` : ''}</li>`)}<li><span>내레이션</span><b>${num(res.sayChars)}자</b></li>${res.imgPrompts ? html`<li><span>이미지 프롬프트</span><b>${res.imgPrompts}</b></li>` : ''}${res.vidPrompts ? html`<li><span>영상 프롬프트</span><b>${res.vidPrompts}</b></li>` : ''}</ul></div>
        <div class="csp-go"><a class="btn btn--main" href="#/cs/create?id=${P.id}&go=1">제작 시작</a><small class="muted">예상 비용을 확인한 뒤 이미지·영상·음성을 만들기 시작해요.</small></div></div></div></section>`;
}
function intro(env) {
  const { P } = env, B = boardsOf(P), cap = C.capOf(P.budget, env.set_), vis = C.TIER_VIS[P.budget?.tier] || C.TIER_VIS.standard;
  return html`<section class="cs-pane"><h2>제작 계획</h2>
    <dl class="cs-sum">
      <div><dt>제목</dt><dd>${P.title}</dd><button type="button" class="link" data-step="topic">수정</button></div>
      ${P.idea?.hook ? html`<div><dt>오프닝 Hook</dt><dd>${P.idea.hook}</dd><button type="button" class="link" data-step="topic">보기</button></div>` : ''}
      <div><dt>만들 단위</dt><dd>${B.map(b => `${b.label} ${lenTxt(b)}`).join(' · ')}</dd><button type="button" class="link" data-step="format">수정</button></div>
      <div><dt>스타일</dt><dd>${C.styleOf(P.style)?.[1]} · ${C.styleOf(P.style)?.[2]}</dd><button type="button" class="link" data-step="style">수정</button></div>
      <div><dt>예산 상한 (가안)</dt><dd>${C.tierOf(P.budget.tier)?.[1]} · 최대 ${won(cap)} · 쓸 수 있는 제작 방식 ${vis.map(v => C.visOf(v)[1]).join(', ')}</dd><button type="button" class="link" data-step="budget">수정</button></div>
    </dl>
    <div class="csp-make"><span class="csx-ai">AI</span><div><b>AI 크리에이티브 디렉터</b><p class="muted small">대본, 장면별 스토리보드(시간·화면·자막·내레이션·전환·음향), 이미지 장별 기획, 장면별 제작 방식과 필요한 리소스, 사실 확인 목록을 만듭니다. 이미지·영상·음성은 만들지 않아요.</p><p class="small" id="csplanest">예상 비용 확인 중</p></div>
      <div class="csp-make__b"><button type="button" class="btn btn--main" data-p="plan" disabled>AI 제작 계획 만들기</button><button type="button" class="btn btn--text" data-p="blank">직접 작성</button></div></div></section>`;
}
function overview(P) {
  const p = P.plan, src = p.src || [];
  const f = (k, l, rows = 2) => html`<label class="f"><span>${l}</span><textarea data-pf="${k}" rows="${rows}">${p[k] || ''}</textarea></label>`;
  return html`<div class="csp-ov"><div>${f('goal', '기획 목표', 2)}${f('message', '핵심 메시지', 2)}${f('hook', 'Hook', 2)}${f('script', '전체 대본', 10)}${f('ending', '마무리', 2)}${f('cta', 'CTA (없으면 비움)', 1)}${f('music', '음악·효과음 방향', 2)}</div>
    <div><h3>사실 확인</h3>${p.checks?.length ? html`<ul class="csp-checks">${p.checks.map((c, i) => html`<li><label><input type="checkbox" data-chk="${i}" ${c.ok ? 'checked' : ''}> ${c.t}</label></li>`)}</ul>` : html`<p class="muted small">확인할 항목이 없습니다.</p>`}
      <h3>참고 자료</h3>${src.length ? html`<ul class="csp-src">${src.map((s, i) => html`<li class="${p.refs?.includes(i) ? 'is-used' : ''}">${s.url ? html`<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.t}</a>` : s.t}<small>${[s.src, s.at && String(s.at).slice(0, 10)].filter(Boolean).join(' · ')}${p.refs?.includes(i) ? ' · 계획에 사용' : ''}</small></li>`)}</ul>` : html`<p class="muted small">연결된 자료 없이 일반 지식으로 만든 계획입니다. 숫자·사실은 직접 확인하세요.</p>`}
      ${p.log?.length ? html`<h3>AI 기록</h3><ul class="csp-log">${p.log.map(l => html`<li>${{ plan: '전체 계획', scene: '부분 재기획' }[l.t] || l.t} · ${l.cached ? '저장된 결과(비용 없음)' : won(l.won)} · ${new Date(l.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</li>`)}</ul>` : ''}</div></div>`;
}
const postBoard = b => html`<div class="csp-post"><label class="f"><span>커뮤니티 글</span><textarea data-post="1" rows="8">${b.text || ''}</textarea></label></div>`;
function preview(b, x, i, n) {
  const f = C.FMT[b.outs?.[0]] || {}, r = (f.ratio || '9:16').replace(':', 'x');
  return html`<div class="csp-pv"><div class="csp-frame csp-frame--${r}"><span class="csp-badge csp-v--${x.vis}">${C.visOf(x.vis)?.[1]}</span>
      ${VIDEO(b.k) ? html`<p class="csp-shot">${x.shot || '화면 구성 미정'}</p>${x.sub ? html`<p class="csp-sub">${x.sub}</p>` : ''}` : html`<div class="csp-page csp-page--${x.role}"><b>${x.head || '핵심 문구'}</b>${x.sub ? html`<p>${x.sub}</p>` : ''}<small>${x.img || x.layout || ''}</small></div>`}</div>
    <p class="muted small csp-pvcap">${i + 1}/${n} · ${f.ratio || ''} 정적 미리보기 — 실제 생성 결과가 아닙니다</p></div>`;
}
function editor(b, x, i, n, P, env) {
  const video = VIDEO(b.k), allow = C.TIER_VIS[P.budget?.tier] || C.TIER_VIS.standard, cps = video && x.dur ? chars(x.say) / x.dur : 0, src = P.plan.src || [];
  const ta = (k, l, rows = 2, ph = '') => html`<label class="f"><span>${l}</span><textarea data-f="${k}" rows="${rows}" placeholder="${ph}">${x[k] || ''}</textarea></label>`;
  return html`<div class="csp-ed">
    <div class="csp-ed__h"><b>${video ? '장면' : '장'} ${i + 1}</b>${x.edited ? html`<small class="muted">직접 수정함</small>` : ''}<span class="csp-mv"><button type="button" class="btn btn--text" data-p="up" ${i ? '' : 'disabled'} aria-label="위로">↑</button><button type="button" class="btn btn--text" data-p="down" ${i < n - 1 ? '' : 'disabled'} aria-label="아래로">↓</button><button type="button" class="btn btn--text" data-p="del">삭제</button></span></div>
    <div class="csp-row"><label class="f"><span>역할</span><select data-f="role">${Object.entries(C.ROLES).map(([k, l]) => html`<option value="${k}" ${x.role === k ? 'selected' : ''}>${l}</option>`)}</select></label>
      ${video ? html`<label class="f"><span>길이</span><span class="unit"><input type="number" min="1" max="600" data-f="dur" value="${x.dur}"><i>초</i></span></label>` : ''}</div>
    <label class="f"><span>제작 방식</span><select data-f="vis">${C.VIS.map(([k, l, d]) => html`<option value="${k}" ${x.vis === k ? 'selected' : ''}>${l} — ${d}${allow.includes(k) ? '' : ' (예산 등급 밖)'}</option>`)}</select></label>
    ${video ? html`${ta('shot', '화면 구성·연출', 2)}${ta('say', '내레이션', 3)}<small class="csp-cps ${cps > C.SAY_CPS[1] ? 'is-warn' : ''}">${chars(x.say)}자 · 초당 ${cps.toFixed(1)}자 ${cps > C.SAY_CPS[1] ? '— 길이에 비해 깁니다' : ''}</small>${ta('sub', '자막', 1)}<div class="csp-row">${ta('fx', '전환', 1)}${ta('sfx', '음향', 1)}</div>`
      : html`${ta('head', '핵심 문구', 1)}${ta('sub', '보조 문구', 2)}${ta('layout', '레이아웃', 1)}${ta('img', '이미지 설명', 2)}`}
    ${['ai_img', 'img_anim'].includes(x.vis) || x.imgP ? ta('imgP', '이미지 생성 프롬프트 (영문)', 3) : ''}${video && (x.vis === 'ai_vid' || x.vidP) ? ta('vidP', '영상 생성 프롬프트 (영문)', 3) : ''}
    <div class="f"><span>사실 확인</span><div class="seg" role="group">${FACT.map(([k, l]) => html`<button type="button" data-fact="${k}" aria-pressed="${(x.fact || 'none') === k}">${l}</button>`)}</div></div>
    ${src.length ? html`<details class="csp-refs" ${x.refs?.length ? 'open' : ''}><summary>참고 자료 ${x.refs?.length || 0}</summary>${src.map((s, k) => html`<label><input type="checkbox" data-ref="${k}" ${x.refs?.includes(k) ? 'checked' : ''}> ${s.t}</label>`)}</details>` : ''}
    <div class="csp-re"><input type="text" id="csrenote" maxlength="200" placeholder="재기획 요청 (선택) 예: 더 짧게, 비교 그래픽으로"><button type="button" class="btn" data-p="scene">이 ${video ? '장면' : '장'}만 재기획</button></div></div>`;
}

// 이벤트. 글자 입력은 다시 그리지 않고 저장만, 선택·구조 변경은 다시 그린다
export function bindPlan(env) {
  const { box, P } = env;
  const save = now => { P.plan.res = resources(P.plan); env.put({ plan: P.plan }, now); };
  const st = () => ui[P.id] ||= { b: 'all', i: 0 };
  const board = () => P.plan?.boards.find(b => b.k === st().b);
  const items = b => VIDEO(b.k) ? b.scenes : b.pages;
  if (!P.plan) {
    const btn = $('[data-p="plan"]', box), el = $('#csplanest', box);
    env.info.then(info => { const est = info.est(JSON.stringify(payload(P, env)).length + 3200, C.PLAN_MAX_OUT); if (!btn) return;
      btn.disabled = !info.ok; el.textContent = info.ok ? `예상 최대 약 ${won(est)} · 관리자 AI 예산에서 차감 · 같은 조건은 24시간 동안 저장된 결과 재사용(비용 없음)${info.quota ? ` · 오늘 AI ${info.quota.dayCount || 0}/${info.quota.dayLimit}회` : ''}` : `AI를 쓸 수 없어요: ${info.err || 'AI 서비스 설정을 확인해 주세요'}`;
      btn.onclick = () => runPlan(btn, est); });
    const bl = $('[data-p="blank"]', box); if (bl) bl.onclick = () => { P.plan = blank(P); save(true); ui[P.id] = { b: P.plan.boards[0]?.k || 'all', i: 0 }; env.draw(); };
    return;
  }
  async function runPlan(btn, est) {
    if (!await confirmBox('AI 제작 계획을 만들까요?', `최대 약 ${won(est)} (실제 비용은 보통 더 적어요). 관리자 AI 예산에서 차감되고, 같은 조건은 24시간 동안 저장된 결과를 다시 써요. 이미지·영상·음성은 만들지 않아요.${P.plan ? ' 지금 계획과 직접 고친 내용은 새 계획으로 바뀝니다.' : ''}`, '만들기')) return;
    const wb = waitBar($('#csplanest', box), [['자료 정리', 5], ['AI 제작 계획 작성', 90], ['계획 저장', 100]], 80); setTimeout(() => wb.step(1), 600);
    await busy(btn, 'AI가 기획 중', async () => {
      try {
        const r = await D.runPlan(payload(P, env)); wb.step(2); const cost = { est, actual: r.cached ? 0 : (r.cost ?? null), cached: !!r.cached, at: Date.now() };
        P.plan = fromAi(r.text, P.idea?.sources || [], cost); if (r.text.title && !P.title) P.title = r.text.title;
        env.put({ plan: P.plan, stage: P.stage === 'idea' ? 'planning' : P.stage, cost: { ...(P.cost || {}), actualWon: (P.cost?.actualWon || 0) + (cost.actual || 0) } }, true);
        ui[P.id] = { b: P.plan.boards[0]?.k || 'all', i: 0 }; toast(r.cached ? '같은 조건의 저장된 계획을 다시 썼어요(비용 없음)' : `제작 계획 완성 · 비용 ${won(r.cost)}`, 'good'); env.draw();
      } catch (e) { wb.done(); toast(e.message || 'AI 제작 계획을 만들지 못했습니다', 'bad'); env.draw(); }
    });
  }
  const act = (k, fn) => { const el = $(`[data-p="${k}"]`, box); if (el) el.onclick = () => fn(el); };
  $$('[data-tab]', box).forEach(t => t.onclick = () => { st().b = t.dataset.tab; st().i = 0; env.draw(); });
  $$('[data-i]', box).forEach(t => t.onclick = () => { st().i = +t.dataset.i; env.draw(); });
  $$('[data-pf]', box).forEach(t => t.oninput = () => { P.plan[t.dataset.pf] = t.value; save(); });
  $$('[data-chk]', box).forEach(t => t.onchange = () => { P.plan.checks[+t.dataset.chk].ok = t.checked; save(true); env.draw(); });
  const post = $('[data-post]', box); if (post) post.oninput = () => { board().text = post.value; save(); };
  function bindTop() { act('regen', async el => { const info = await env.info; if (!info.ok) return toast(info.err || 'AI를 쓸 수 없어요', 'bad'); runPlan(el, info.est(JSON.stringify(payload(P, env)).length + 3200, C.PLAN_MAX_OUT)); }); }
  const b = board(); if (!b) return bindTop();
  const L = items(b), x = L[st().i];
  const touch = () => { if (x) x.edited = true; };
  $$('[data-f]', box).forEach(t => {
    const k = t.dataset.f, redraw = ['role', 'vis', 'dur'].includes(k);
    t[redraw ? 'onchange' : 'oninput'] = () => { x[k] = k === 'dur' ? Math.max(1, Math.min(600, +t.value || 1)) : t.value; touch(); if (k === 'dur') retime(b); save(redraw); if (redraw) env.draw(); };
    if (!redraw) t.onchange = () => env.draw(); // 입력을 마치면 목록·미리보기 갱신
  });
  $$('[data-fact]', box).forEach(t => t.onclick = () => { x.fact = t.dataset.fact; touch(); save(true); env.draw(); });
  $$('[data-ref]', box).forEach(t => t.onchange = () => { const k = +t.dataset.ref; x.refs = t.checked ? [...new Set([...(x.refs || []), k])] : (x.refs || []).filter(v => v !== k); touch(); save(true); });
  act('add', () => { const i = L.length ? st().i + 1 : 0, n = normItem(VIDEO(b.k) ? { role: 'body', dur: 4, vis: 'typo', shot: '', say: '', sub: '', fx: '', sfx: '', imgP: '', vidP: '', refs: [] } : { role: 'info', head: '', sub: '', layout: '', img: '', imgP: '', vis: 'typo', refs: [] }); n.edited = true; L.splice(i, 0, n); st().i = i; retime(b); save(true); env.draw(); });
  act('del', async () => { if (!await confirmBox(`${VIDEO(b.k) ? '장면' : '장'}을 지울까요?`, '계획에서 빠집니다.', '삭제', true)) return; L.splice(st().i, 1); st().i = Math.max(0, st().i - 1); retime(b); save(true); env.draw(); });
  act('up', () => { const i = st().i; [L[i - 1], L[i]] = [L[i], L[i - 1]]; st().i = i - 1; retime(b); save(true); env.draw(); });
  act('down', () => { const i = st().i; [L[i + 1], L[i]] = [L[i], L[i + 1]]; st().i = i + 1; retime(b); save(true); env.draw(); });
  act('scene', async el => {
    const info = await env.info, page = !VIDEO(b.k), i = st().i, data = { kind: page ? 'page' : 'scene', index: i, item: x, prev: L[i - 1] || null, next: L[i + 1] || null, note: $('#csrenote', box)?.value || '', plan: { title: P.title, message: P.plan.message, board: b.k }, ...common(P) };
    const est = info.est(JSON.stringify(data).length + 1500, C.SCENE_MAX_OUT);
    if (!info.ok) return toast(info.err || 'AI를 쓸 수 없어요', 'bad');
    if (!await confirmBox(`이 ${page ? '장' : '장면'}만 다시 기획할까요?`, `최대 약 ${won(est)}. 직접 고친 내용은 새 내용으로 바뀝니다. 같은 요청은 6시간 동안 저장된 결과를 다시 써요.`, '재기획')) return;
    await busy(el, '재기획 중', async () => {
      try {
        const r = await D.runScene(data), n = r.text[page ? 'page' : 'scene'], won_ = r.cached ? 0 : (r.cost ?? 0);
        L[i] = { ...normItem(n), id: x.id, ...(page ? {} : { dur: n.dur || x.dur }) }; retime(b);
        P.plan.log = [...(P.plan.log || []), { t: 'scene', won: won_, cached: !!r.cached, at: Date.now() }];
        P.plan.res = resources(P.plan); env.put({ plan: P.plan, cost: { ...(P.cost || {}), actualWon: (P.cost?.actualWon || 0) + won_ } }, true);
        toast(r.cached ? '저장된 결과를 다시 썼어요(비용 없음)' : `재기획 완료 · 비용 ${won(r.cost)}`, 'good'); env.draw();
      } catch (e) { toast(e.message || '재기획하지 못했습니다', 'bad'); }
    });
  });
  bindTop();
}
const common = P => ({ style: P.style, preset: C.STYLE_SET[P.style], refs: (P.idea?.sources || P.plan?.src || []).map(s => ({ t: s.t, src: s.src, at: s.at ? String(s.at).slice(0, 10) : '' })), vis: C.TIER_VIS[P.budget?.tier] || C.TIER_VIS.standard });
function payload(P, env) {
  return { idea: { title: P.title, core: P.idea?.core || P.topic || '', hook: P.idea?.hook || '', flow: P.idea?.flow || [], diff: P.idea?.diff || '', aud: P.idea?.aud || '', checks: P.idea?.checks || [], note: P.idea ? (P.topic !== P.idea.core ? P.topic || '' : '') : P.topic || '' },
    boards: boardsOf(P).map(b => ({ k: b.k, outs: b.outs, len: b.len })), cap: C.capOf(P.budget, env.set_), ...common(P) };
}
