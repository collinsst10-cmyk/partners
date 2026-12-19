// CONTENT STUDIO(v4.68, PHASE 01 기반). 계획: docs/CONTENT_STUDIO.md
// 하위 화면: HOME·CREATE·LIBRARY·PUBLISH·ANALYTICS·SETTINGS (menu.js의 p.tab). 이번 단계는 비용이 드는 호출을 하지 않는다.
// 연결 전인 지표·기능은 가짜 수치나 누를 수 있는 버튼 대신 '연결 전'과 연결 단계(PHASE)를 적는다.
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { confirmBox, busy, guard } from './ui.js';
import * as api from './api.js';
import { sec, empty, act } from './kit.js';
import * as C from './cs-config.js';
import * as D from './cs-data.js';
import { pickPlan, GROUPS as BANDS } from './cs-pick.js';
import { insights, bindChecks, ideaScreen, lastSources } from './cs-ideas.js';
import { formatPane, stylePane, planPane, bindPlan } from './cs-plan.js';
import { publishScreen } from './cs-pubui.js';
import { pilotHome, pilotSettings } from './cs-pilotui.js';
import { analyticsScreen, load as loadPerf } from './cs-statsui.js';
import { cutScreen } from './cs-cut.js';
import { channelsScreen, channelSummary } from './cs-channels.js';
import { recommend, recThumbs, estimate, createFrom, make, review, applyJob, b64Of } from './cs-visual.js';

const won = n => n == null ? '-' : `${num(Math.round(n))}원`;
const day = t => { const m = D.ms(t); if (!m) return '-'; const d = new Date(m); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const outs = p => (p.outs || []).map(k => C.OUT[k]?.label).filter(Boolean);
const catLabel = k => C.catOf(k)?.[1] || '';
const stageTag = s => html`<span class="cs-st cs-st--${s || 'idea'}">${C.STAGE[s] || C.STAGE.idea}</span>`;
const thumb = p => html`<span class="cs-th" aria-hidden="true">${(catLabel(p.cat) || 'P').split(' ')[0].slice(0, 1)}</span>`;
const go = h => { location.hash = h; };
const later = (t, ph) => html`<p class="cs-later"><b>${t}</b><span>${ph}</span></p>`;
// v4.70부터 왼쪽 타일이 HOME·CREATE… 이동을 맡는다. 화면 안에는 오른쪽 행동 버튼만 둔다(겹치는 탭 제거, v4.71)
const GEAR = html`<a class="cs-gear" href="#/cs/settings" aria-label="설정" title="설정"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M10.30 4.90L10.57 2.51L13.43 2.51L13.70 4.90L15.81 5.78L17.70 4.28L19.72 6.30L18.22 8.19L19.10 10.30L21.49 10.57L21.49 13.43L19.10 13.70L18.22 15.81L19.72 17.70L17.70 19.72L15.81 18.22L13.70 19.10L13.43 21.49L10.57 21.49L10.30 19.10L8.19 18.22L6.30 19.72L4.28 17.70L5.78 15.81L4.90 13.70L2.51 13.43L2.51 10.57L4.90 10.30L5.78 8.19L4.28 6.30L6.30 4.28L8.19 5.78z"/><circle cx="12" cy="12" r="3.1"/></svg></a>`;
const nav = (tab, right = '') => html`<div class="cs-bar cs-bar--end">${right}${tab === 'settings' ? '' : GEAR}</div>`;
// 메뉴 이름은 위 탭이 보여 주므로 제목을 반복하지 않고 설명만 둔다
const lead = t => html`<p class="muted cs-lead">${t}</p>`;
const newBtn = () => html`<a class="btn btn--main cs-new" href="#/cs/create">+ 새 콘텐츠 제작</a>`;

export default async function (box, ctx) {
  const tab = ctx.p.tab || 'home';
  if (tab === 'channel') { box.classList.add('cst'); return (await import('./cs-channel.js')).channelScreen(box, ctx, { nav }); } // v5.130 CHANNEL: 실제 SNS 계정·게시물 관리
  if (tab === 'cut') { box.classList.add('cst'); return cutTab(box, ctx); } // 영상 편집(v5.2): 촬영한 영상 AI 편집
  // CONTENT STUDIO 2.0(v5.70): 장면별 멀티 AI 제작(studio)·AI 설정(ai). 처음 열 때만 불러온다
  if (tab === 'studio' || tab === 'ai') { box.classList.add('cst'); const m = await import('./cs2.js'); return tab === 'ai' ? m.aiSettings(box, ctx, { nav }) : m.studio(box, ctx, { nav }); }
  // CONTENT STUDIO 3.0(v5.140): AI CREATE 안 시리즈·레퍼런스, 설정 안 브랜드 킷
  if (['series', 'refs', 'brand'].includes(tab)) { box.classList.add('cst'); const m = await import('./cs3.js'); return m[tab](box, ctx, { nav }); }
  const V = { home, create, library, publish, analytics, settings, channels }[tab] || home;
  box.classList.add('cst');
  await V(box, ctx);
}

async function cutTab(box, ctx) {
  const id = ctx.q.get('id'), P = id ? await D.get(id) : null;
  if (id && (!P || P.kind !== 'cut')) return set(box, html`${nav('cut')}${empty('영상을 찾지 못했습니다', '삭제되었을 수 있습니다.', html`<a class="btn" href="#/cs/cut">영상 편집</a>`)}`);
  return cutScreen(box, ctx, { nav, P, recent: P ? [] : (await D.list()).filter(p => p.kind === 'cut' && p.stage !== 'archived').slice(0, 4) });
}
/* ---------- HOME (v4.72 AI 마케팅 직원): 검토할 콘텐츠 → 오늘의 추천 → 만드는 중 → 최근 성과 ---------- */
async function home(box) {
  const [L, set_, J] = await Promise.all([D.list(), D.settings(), D.jobs().catch(() => [])]), st = D.stats(L, set_), info = D.aiInfo().catch(() => null);
  const live = st.live, rev = live.filter(p => p.stage === 'review'), run = live.filter(p => p.stage === 'producing' || J.some(j => (j.id === p.id && j.status === 'running' && j.leaseUntil > Date.now()) || (j.id === `m_${p.id}` && ['running', 'assembling'].includes(j.status) && Date.now() - D.ms(j.at) < 20 * 60e3)));
  const pub = live.filter(p => p.stage === 'published').length, perf = pub ? await loadPerf(L).catch(() => null) : null; // 게시한 콘텐츠가 있을 때만 성과를 읽는다(읽기 절약)
  const R = await recommend(L, perf?.R), I = await info, LG = await D.ledger().catch(() => null);
  // AI 사용 현황(v4.85): 지금 쓰는 모델과 쓴 금액. 글·기획은 관리자 AI 예산(다른 관리자 AI 기능 포함), 이미지·음성·영상은 CONTENT STUDIO 원장
  const q = I?.quota, txt = I?.model ? String(I.model).replace(/^claude-/, 'Claude ').replace(/-(\d)-(\d)$/, ' $1.$2').replace(/\b[a-z]/g, c => c.toUpperCase()) : '', mm = k => String(k || '').replace(/-/g, ' ');
  const use = html`<section class="csu" aria-label="AI 사용 현황"><div class="csu-models"><span><small>글·기획</small><b>${txt || 'AI 설정 필요'}</b></span><span><small>이미지</small><b>${mm(set_.imgModel || C.IMG_DEFAULT)}</b></span><span><small>음성</small><b>${set_.voiceEngine === 'typecast' && set_.tcVoice ? `타입캐스트 · ${set_.tcName || '선택한 목소리'}` : 'Google Neural2'}</b></span><span><small>AI 영상</small><b>${set_.aiVideo ? mm(set_.vidModel || 'Veo') : '꺼짐'}</b></span></div>
    <div class="csu-cost"><span><small>오늘 제작</small><b>${LG ? won(LG.day) : '확인 전'}</b><i>한도 ${won(set_.dayWon > 0 ? set_.dayWon : C.IMG_LIMITS.dayWon)}</i></span><span><small>이번 달 제작</small><b>${LG ? won(LG.month) : '확인 전'}</b><i>한도 ${won(set_.monthWon > 0 ? set_.monthWon : C.IMG_LIMITS.monthWon)}</i></span><span><small>이번 달 글·기획</small><b>${q ? won(Math.round(q.monthWon || 0)) : '확인 전'}</b><i>${q ? `한도 ${won(q.monthLimit)}` : ''}</i></span><span><small>누적 제작비</small><b>${won(st.total || 0)}</b><i>전체 기간</i></span></div></section>`;
  const PH = await pilotHome().catch(() => ({ html: '', bind() {} }));
  set(box, html`${nav('', newBtn())}
    ${use}${PH.html}${rev.length ? sec(`검토할 콘텐츠 ${rev.length}`, html`<ul class="csh-list">${rev.map(p => html`<li><a href="#/cs/create?id=${p.id}"><b>${p.plan?.title || p.title}</b><small>${outs(p).join(' · ')} · 제작비 ${won(p.cost?.actualWon || 0)}</small><span class="btn btn--main">확인하기</span></a></li>`)}</ul>`) : ''}
    ${sec('오늘의 추천', R.length ? html`<div class="csh-recs">${R.map((r, i) => { const e = estimate(r.type, I, set_); return html`<article class="csh-rec"><span class="csh-img ${r.vid ? '' : `csh-img--${r.idea?.style || C.TYPES[r.type]?.style}`}" ${r.vid ? html`data-cover="${r.vid}"` : ''}>${r.vid ? '' : html`<i>${C.TYPES[r.type]?.label || ''}</i>`}</span>
        <div><b>${r.title}</b><p>${r.why}</p><small>${e.total == null ? 'AI 설정 확인 필요' : `예상 ${won(e.total)} 이하`}</small></div><button class="btn btn--main" type="button" data-rec="${i}" ${e.total == null ? 'disabled' : ''}>제작</button></article>`; })}</div>`
      : empty('지금 추천할 콘텐츠가 없어요', 'AI 아이디어를 받거나 새 매물을 올리면 여기에 나타나요.', html`<a class="btn" href="#/cs/create?ideas=1">AI 아이디어 받기</a>`))}
    ${run.length ? sec('만드는 중', html`<ul class="csh-list">${run.map(p => html`<li><a href="#/cs/create?id=${p.id}"><b>${p.title}</b><small><span class="csv-dot"></span>${C.STAGE[p.stage] || ''}</small></a></li>`)}</ul>`) : ''}
    ${sec('최근 성과', html`<nav class="kpi kpi--auto cs-kpi"><a href="#/cs/library"><span>이번 달 제작비</span><b>${won(st.month)}</b><small>${set_.monthWon > 0 ? `월 예산 ${won(set_.monthWon)}` : '월 예산 미설정'}</small></a><a href="#/cs/library?stage=published"><span>게시 완료</span><b>${pub}</b></a><a href="#/cs/analytics"><span>조회수 · 상담</span><b>${perf?.T.views != null ? `${num(perf.T.views)} · ${num(perf.T.lead)}` : html`<span class="cs-off">연결 전</span>`}</b><small>${perf?.T.views != null ? `게시 ${perf.T.n}개 · 성과 자세히` : perf?.T.n ? '성과 받기 전 · 성과 자세히' : '게시 후 표시 · 성과 자세히'}</small></a></nav>`)}`);
  recThumbs(box);
  PH.bind(box, { set_, reload: () => home(box) });
  $$('[data-rec]', box).forEach(b => b.onclick = () => busy(b, '준비 중', async () => {
    const r = R[+b.dataset.rec]; let id; const p = await (await import('./cs-pick.js')).pickPlan(r, set_, I); if (!p) return; // v5.70: 스타일·예산을 고른 뒤 시작
    if (!await act(async () => { id = await createFrom(r, set_, p.tier || ''); if (p.capWon) await D.save(id, { studio: { mode: p.mode, capWon: p.capWon, hq: p.hq } }); })) return;
    go(p.studio ? `#/cs/studio?id=${id}` : `#/cs/create?id=${id}&go=1`);
  }));
}
// CREATE 첫 화면: 무엇을 만들지 한 줄로 요청하거나 추천에서 고른다. AI가 형식·스타일·길이를 정한다
async function request(box, q) {
  const [L, set_] = await Promise.all([D.list(), D.settings()]), info = await D.aiInfo().catch(() => null), R = await recommend(L);
  // v5.50 판매 관리에서 차량을 골라 들어오면 그 차량 콘텐츠를 맨 위에 두고 예상 비용을 함께 보여 준다(제작은 대표가 눌러야 시작)
  const cv = q?.get('car') && (await api.listVehicles().catch(() => [])).find(v => v.id === q.get('car')), ct = C.TYPES[q?.get('type')] ? q.get('type') : 'listing_new';
  if (cv) { const e = estimate(ct, info, set_); R.unshift({ k: `${ct}:${cv.id}`, type: ct, vid: cv.id, v: cv, title: `${[cv.year && `${cv.year}년식`, cv.model, cv.trim].filter(Boolean).join(' ')} ${C.TYPES[ct].label}`, why: e.total == null ? 'AI 설정 확인 필요' : `판매 관리에서 선택 · 예상 ${num(e.total)}원 이하` }); }
  // v5.70: 완성 전 콘텐츠는 여기서 골라 이어서 끝낸다(완성본만 LIBRARY). 촬영 영상은 '영상 편집'에서
  const W = L.filter(p => p.stage !== 'archived' && p.kind !== 'cut' && !C.isDone(p)); const tab = (sessionStorage.getItem('csqTab') === 'wip' && W.length) || !R.length ? 'wip' : 'rec';
  const types = Object.entries(C.TYPES).filter(([k, t]) => !['listing_new', 'price_drop', 'long_stock', 'review'].includes(k) && (!t.anime || (set_.anime?.on === true && +set_.anime.capWon > 0)));
  const { createTabs, bindTabs } = await import('./cs3.js');
  set(box, html`${nav('create', createTabs(tab === 'wip' ? 'wip' : 'new'))}<div class="csq-page"><section class="csq"><h1>무엇을 만들까요?</h1>
    <a class="csq-auto" href="#/cs/create?ideas=1&auto=1"><span class="csx-ai">AI</span><span><b>AI 아이디어 받기</b><small>주제 없이 시작 · AI가 6개 제안</small></span><i aria-hidden="true">→</i></a>
    <div class="csq-in"><input id="csreq" maxlength="120" placeholder="예: 겨울에 전기차 주행거리 지키는 법" aria-label="만들 콘텐츠"><button class="btn" type="button" id="csreqgo">이 주제로 만들기</button></div>
    <div class="csq-types" role="group" aria-label="종류">${types.map(([k, t], i) => html`<button type="button" data-type="${k}" aria-pressed="${i === 0}">${t.label}</button>`)}</div>
    <div class="csq-tiers csq-bands" role="radiogroup" aria-label="비용대">${['lite', 'pro', 'master'].map(g => BANDS.find(x => x.g === g)).map(x => html`<button type="button" role="radio" class="${x.big ? 'is-big' : ''}" data-band="${x.g}" aria-checked="${x.g === 'pro'}"><b>${x.l}</b><small>${x.g === 'lite' ? '테스트용' : x.d}</small><i>${x.g === 'pro' ? '8,700원부터 · 상한 60,000원' : x.g === 'master' ? '36,600원부터 · 상한 150,000원' : '최대 3,000원'}</i></button>`)}</div>
    </section>
    ${R.length || W.length ? html`<aside class="csq-rec"><div class="csq-rec__h">${W.length ? html`<div class="csq-tab" role="tablist">${R.length ? html`<button type="button" role="tab" data-tab="rec" aria-selected="${tab === 'rec'}">추천에서 고르기</button>` : ''}<button type="button" role="tab" data-tab="wip" aria-selected="${tab === 'wip'}">만드는 중 <em>${W.length}</em></button></div>` : html`<h2>추천에서 고르기</h2>`}<span class="csq-pg" hidden><button type="button" class="csq-pg__b" data-pg="-1" aria-label="이전">‹</button><em></em><button type="button" class="csq-pg__b" data-pg="1" aria-label="다음">›</button></span></div><ul class="csh-list">${tab === 'wip' ? W.map(p => html`<li><a href="${C.openOf(p)}"><b>${p.title || '제목 없음'}</b><small>${[C.STAGE[p.stage], day(p.updatedAt)].filter(Boolean).join(' · ')}</small><span class="btn">이어서</span></a></li>`) : R.map((r, i) => html`<li><button type="button" data-rec="${i}"><b>${r.title}</b><small>${r.why}</small><span class="btn">제작</span></button></li>`)}</ul></aside>` : ''}</div>`);
  let type = types[0][0], band = 'pro'; // v5.70.1: 비용대(PRO·ULTRA·LITE)를 고르고, 만들기를 누르면 세부 선택 창이 뜬다
  const showEst = () => {};
  $$('[data-band]', box).forEach(b => b.onclick = () => { band = b.dataset.band; $$('[data-band]', box).forEach(x => x.setAttribute('aria-checked', x === b)); });
  $$('[data-type]', box).forEach(b => b.onclick = () => { type = b.dataset.type; $$('[data-type]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); showEst(); });
  showEst();
  const start = r => busy($('#csreqgo', box), '준비 중', async () => { const p = await pickPlan(r, set_, info, { g: band }); if (!p) return; let id; if (!await act(async () => { id = await createFrom(r, set_, p.tier || ''); if (p.capWon) await D.save(id, { studio: { mode: p.mode, capWon: p.capWon, hq: p.hq } }); })) return; go(p.studio ? `#/cs/studio?id=${id}` : `#/cs/create?id=${id}&go=1`); });
  $('#csreqgo', box).onclick = () => { const t = $('#csreq', box).value.trim(); if (!t) return $('#csreq', box).focus(); start({ type, title: t, text: t, cat: Object.keys(C.TYPE_OF_CAT).find(c => C.TYPE_OF_CAT[c] === type) || 'auto_know' }); };
  $('#csreq', box).onkeydown = e => { if (e.key === 'Enter') $('#csreqgo', box).click(); };
  $$('[data-rec]', box).forEach(b => b.onclick = () => start(R[+b.dataset.rec]));
  $$('[data-tab]', box).forEach(b => b.onclick = () => { sessionStorage.setItem('csqTab', b.dataset.tab); request(box, q); });
  bindTabs(box); $$('[data-ct=new],[data-ct=wip]', box).forEach(a => a.addEventListener('click', e => { if (location.hash.split('?')[0] === '#/cs/create') { e.preventDefault(); request(box, q); } }));
  recPager(box);
}
// 추천이 칸보다 많으면 스크롤 대신 들어가는 만큼씩 넘겨 본다(‹ 1 / 2 ›). 창 크기가 바뀌면 다시 나눈다
function recPager(box) {
  const ul = $('.csq-rec .csh-list', box), pg = $('.csq-pg', box); if (!ul || !pg) return;
  let page = 0, per = 0;
  const show = () => { const li = [...ul.children], n = Math.max(1, Math.ceil(li.length / per)); page = Math.min(Math.max(0, page), n - 1); li.forEach((x, i) => { x.hidden = Math.floor(i / per) !== page; }); pg.hidden = n < 2; $('em', pg).textContent = `${page + 1} / ${n}`; $$('[data-pg]', pg).forEach(b => { b.disabled = +b.dataset.pg < 0 ? page === 0 : page === n - 1; }); };
  const fit = () => { if (!ul.isConnected) return removeEventListener('resize', fit); const li = [...ul.children]; li.forEach(x => { x.hidden = false; }); const h = box.querySelector('.csq-page').getBoundingClientRect().bottom - ul.getBoundingClientRect().top - 16, rh = (li[0]?.offsetHeight || 60) + 8; per = matchMedia('(min-width:861px) and (min-height:600px)').matches ? Math.max(1, Math.floor((h + 8) / rh)) : li.length; show(); };
  $$('[data-pg]', pg).forEach(b => b.onclick = () => { page += +b.dataset.pg; show(); });
  addEventListener('resize', fit); requestAnimationFrame(fit); document.fonts?.ready.then(fit);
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
  if (!id && ctx.q.get('ideas')) return ideaScreen(box, ctx, nav);
  if (!id && !ctx.q.get('custom')) return request(box, ctx.q);
  const set_ = await D.settings();
  let P = id ? await D.get(id) : null;
  if (P?.kind === 'cut') { location.replace(`#/cs/cut?id=${P.id}`); return; } // 촬영 영상은 '영상 편집' 메뉴에서 연다
  if (id && !P) return set(box, html`${nav('create')}${empty('프로젝트를 찾지 못했습니다', '삭제되었을 수 있습니다.', html`<a class="btn" href="#/cs/library">LIBRARY</a>`)}`);
  // 기본 화면은 결과 검토. 상세 편집(edit=1)·직접 만든 프로젝트는 기존 단계 화면(PHASE 04 PLAN 작업공간)
  if (P && !ctx.q.get('edit') && (P.plan?.boards?.some(b => [...b.scenes, ...b.pages].some(x => x.asset)) || P.auto)) {
    const info = D.aiInfo().catch(() => null), reload = () => { history.replaceState(null, '', `#/cs/create?id=${P.id}`); return create(box, { ...ctx, q: new URLSearchParams(`id=${P.id}`) }); };
    if (P.plan && ctx.q.get('pub')) return publishScreen(box, P, { nav, info });
    if (P.plan) { await applyJob(P).catch(() => {}); return review(box, P, { nav, set_, info, reload }); }
    set(box, html`${nav('create')}<div class="csv-start"><span class="csx-ai">AI</span><h1>${P.title}</h1><p class="muted">${C.TYPES[P.type]?.label || ''} · ${outs(P).join(' · ')} · ${C.styleOf(P.style)?.[1] || ''}</p><div><button class="btn btn--main" type="button" id="csgo">제작 시작</button><a class="btn btn--text" href="#/cs/create?id=${P.id}&edit=1">직접 정하기</a><a class="btn btn--text" href="#/cs/studio?id=${P.id}">장면별 AI로 만들기</a></div></div>`);
    const startIt = async () => make(P, { box, set_, info: await info, onDone: reload });
    $('#csgo', box).onclick = startIt; if (ctx.q.get('go')) startIt();
    return;
  }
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
    format: () => formatPane(P),
    style: () => stylePane(P),
    budget: () => html`<section class="cs-pane"><h2>제작 예산 상한</h2><p class="muted">아래 금액은 등급별 <b>상한 가안</b>이며 실제 API 가격이 아닙니다. 실제 예상 비용과 등급별 구성은 PHASE 05에서 모델 단가로 계산합니다.</p>
      <div class="cs-pick cs-pick--tier" role="group" aria-label="예산 등급">${C.TIERS.map(([k, l, , d]) => html`<button type="button" data-tier="${k}" aria-pressed="${P.budget?.tier === k}"><b>${l}</b><em>${k === 'custom' ? '직접 입력' : `최대 ${won(set_.tiers[k])}`}</em><small>${d}</small></button>`)}</div>
      <p class="muted small">이 등급에서 AI가 고르는 제작 방식: ${(C.TIER_VIS[P.budget?.tier] || []).map(v => C.visOf(v)[1]).join(', ') || '-'}</p>
      ${P.budget?.tier === 'custom' ? html`<label class="f cs-custom"><span>상한 금액</span><span class="unit"><input id="cscap" inputmode="numeric" value="${P.budget.capWon || ''}"><i>원</i></span></label>` : ''}</section>`,
    plan: () => planPane(env),
  };

  const env = { P, put, box, set_, get info() { return infoP ||= D.aiInfo(); }, draw: () => draw() };
  let infoP = null;
  function draw() {
    set(box, html`${nav('create', P.id ? html`<a class="btn" href="#/cs/studio?id=${P.id}">장면별 AI로 만들기</a>` : '')}<div class="cs-top"><div><h1>${P.title || '새 콘텐츠'}</h1></div><span class="cs-save muted small" id="cssave" aria-live="polite">${P.id ? (savedAt ? `저장됨 ${day(savedAt)}` : '자동 저장') : '제목과 분류를 정하면 자동 저장을 시작합니다'}</span>${P.id ? stageTag(P.stage) : ''}</div>
      <div class="cs-create ${step === 'plan' && P.plan ? 'cs-create--wide' : ''}">${stepper()}<div class="cs-work">${body[step]()}
        <div class="cs-foot">${step !== 'topic' ? html`<button class="btn" type="button" id="csprev">이전</button>` : html`<span></span>`}${step !== 'plan' ? html`<button class="btn btn--main" type="button" id="csnext" ${valid[step]?.() ? '' : 'disabled'}>다음</button>` : html`<a class="btn" href="#/cs/library">LIBRARY로</a>`}</div></div></div>`);
    bind();
  }
  const refreshNext = () => { const b = $('#csnext', box); if (b) b.disabled = !valid[step]?.(); };
  const goStep = async k => { await flush(); step = k; if (P.id) put({ step: k }, true); history.replaceState(null, '', `#/cs/create${P.id ? `?id=${P.id}` : ''}`); draw(); $('.cs-work', box)?.scrollIntoView({ block: 'nearest' }); };
  function bind() {
    $$('[data-step]', box).forEach(b => b.onclick = () => goStep(b.dataset.step));
    $$('[data-cat]', box).forEach(b => b.onclick = () => { put({ cat: b.dataset.cat, ...(b.dataset.cat !== 'partners' && P.vid ? { vid: null } : {}) }, true); draw(); });
    $$('[data-out]', box).forEach(b => b.onclick = () => { const k = b.dataset.out, o = P.outs.includes(k) ? P.outs.filter(x => x !== k) : [...P.outs, k]; put({ outs: o, ...(o.length && P.stage === 'idea' ? { stage: 'planning' } : {}) }, true); draw(); });
    $$('[data-len]', box).forEach(i => i.onchange = () => { const v = Math.max(1, Math.round(+i.value || 0)); put({ lens: { ...(P.lens || {}), [i.dataset.len]: v } }, true); draw(); });
    $$('[data-style]', box).forEach(b => b.onclick = () => { put({ style: b.dataset.style }, true); draw(); });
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
    if (step === 'plan') bindPlan(env);
  }
  draw();
}

/* ---------- LIBRARY ---------- */
async function library(box, ctx) {
  // v5.70: LIBRARY는 완성본만 보관한다. 만드는 중인 것은 AI CREATE(촬영 영상은 영상 편집)에서 이어서 끝낸다
  let L = await D.list(), q = '', f = ['published', 'archived'].includes(ctx.q.get('stage')) ? ctx.q.get('stage') : 'done', sort = 'upd';
  const F = [['done', '완성'], ['published', '게시 완료'], ['archived', '보관함']], wip = L.filter(p => p.stage !== 'archived' && !C.isDone(p) && p.kind !== 'cut').length;
  const match = p => (f === 'done' ? C.isDone(p) : p.stage === f)
    &&(!q || `${p.title} ${p.topic} ${catLabel(p.cat)}`.toLowerCase().includes(q));
  const rows = () => L.filter(match).sort((a, b) => sort === 'new' ? D.ms(b.createdAt) - D.ms(a.createdAt) : sort === 'title' ? (a.title || '').localeCompare(b.title || '', 'ko') : D.ms(b.updatedAt) - D.ms(a.updatedAt));
  const set_ = await D.settings(), st = D.stats(L, set_), pub = L.filter(p => p.stage === 'published').length;
  const perf = pub ? await loadPerf(L).catch(() => null) : null;
  set(box, html`${nav('library', newBtn())}
    <nav class="kpi kpi--auto cs-kpi"><div><span>완성한 콘텐츠</span><b>${L.filter(C.isDone).length}</b></div><div><span>게시 완료</span><b>${pub}</b></div><div><span>이번 달 제작비</span><b>${won(st.month)}</b></div><a href="#/cs/analytics"><span>조회수 · 상담</span><b>${perf?.T.views != null ? `${num(perf.T.views)} · ${num(perf.T.lead)}` : html`<span class="cs-off">연결 전</span>`}</b><small>성과 자세히</small></a></nav>
    <div class="cs-tools"><input type="search" id="csq" placeholder="제목·주제 검색" aria-label="검색"><div class="seg" role="group" aria-label="상태">${F.map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${f === k}">${l}</button>`)}${C.STAGE[f] && !F.some(x => x[0] === f) ? html`<button type="button" data-f="${f}" aria-pressed="true">${C.STAGE[f]}</button>` : ''}</div>
      ${wip ? html`<a class="cs-wip" href="#/cs/create">만드는 중 ${wip}개는 AI CREATE에서</a>` : ''}<select id="cssort" aria-label="정렬"><option value="upd">최근 수정순</option><option value="new">만든 날순</option><option value="title">제목순</option></select></div>
    <div id="cslib"></div>`);
  const draw = () => {
    const R = rows();
    set($('#cslib', box), R.length ? html`<ul class="cs-list cs-list--lib">${R.map(p => html`<li data-id="${p.id}">${thumb(p)}<div class="cs-list__t"><b>${p.title || '제목 없음'}</b><small>${[catLabel(p.cat), outs(p).join(' · '), C.styleOf(p.style)?.[1]].filter(Boolean).join(' · ')}</small></div>${C.isDone(p) && !['scheduled', 'published'].includes(p.stage) ? html`<span class="cs-st cs-st--ready">완성</span>` : stageTag(p.stage)}<span class="cs-list__n">${won(p.cost?.actualWon || 0)}</span><span class="cs-list__d">${day(p.updatedAt)}</span>
      <span class="cs-acts">${p.stage === 'archived' ? html`<button class="btn" type="button" data-a="restore">복원</button><button class="btn btn--text" type="button" data-a="del">삭제</button>` : html`<a class="btn" href="${C.openOf(p)}">열기</a><button class="btn btn--text" type="button" data-a="dup">복제</button><button class="btn btn--text" type="button" data-a="arch">보관</button>`}</span></li>`)}</ul>`
      : empty(f === 'done' && !L.some(C.isDone) ? '아직 완성한 콘텐츠가 없어요' : '조건에 맞는 콘텐츠가 없어요', f === 'done' && !L.some(C.isDone) ? '최종 검토를 마치면 여기에 모여요.' : '', f === 'done' && wip ? html`<a class="btn" href="#/cs/create">만드는 중 이어서 하기</a>` : ''));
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
  const ready = L.filter(p => p.approved?.at && p.stage !== 'published').slice(0, 8);
  set(box, html`${nav('publish')}${lead('최종 승인된 결과물만 게시합니다. 처음에는 사람이 확인한 뒤에만 외부에 올립니다.')}
    ${sec('게시 일정', schedule(s))}
    ${sec('채널 연결', html`${await channelSummary()}
      ${ready.length ? html`<h3>게시 준비할 콘텐츠</h3><ul class="cs-mini">${ready.map(p => html`<li><a href="#/cs/create?id=${p.id}&pub=1">${p.title}</a><small>검토 완료</small></li>`)}</ul>` : ''}`)}`);
}

/* ---------- 채널 연결 관리(v5.100 SNS PHASE 01, 설정 아이콘 안) ---------- */
const channels = box => channelsScreen(box, { nav, lead });

/* ---------- ANALYTICS ---------- */
const analytics = box => analyticsScreen(box, { nav, lead });

/* ---------- SETTINGS (오른쪽 위 설정 아이콘): 자동화 방식·이미지 예산·모델. 저장은 대표만 ---------- */
async function settings(box) {
  const [s, U] = await Promise.all([D.settings(), D.ledger().catch(() => ({ day: 0, month: 0 }))]), boss = api.isBoss();
  const dis = boss ? '' : 'disabled', cap = (v, d) => +v > 0 ? +v : d, model = C.IMG_PRICE[s.imgModel] ? s.imgModel : C.IMG_DEFAULT;
  const dayCap = cap(s.dayWon, C.IMG_LIMITS.dayWon), monCap = cap(s.monthWon, C.IMG_LIMITS.monthWon);
  const PS = await pilotSettings(boss);
  set(box, html`${nav('settings', html`<a class="btn" href="#/cs/brand">브랜드 킷</a><a class="btn" href="#/cs/ai">AI 설정(공급자·모델·예산)</a><a class="btn" href="#/cs">HOME</a>`)}${lead('평소에는 바꿀 필요가 없는 고급 설정입니다. 저장은 대표만 할 수 있습니다.')}
    <form id="csset">
    ${sec('제작 방식', html`<div class="cs-pick cs-pick--mode" role="radiogroup" aria-label="제작 방식">${C.AUTO.map(([k, l, d, on]) => html`<label class="${on ? '' : 'is-off'}"><input type="radio" name="mode" value="${k}" ${s.mode === k ? 'checked' : ''} ${on && boss ? '' : 'disabled'}><b>${l}</b><small>${d}</small></label>`)}</div>`)}
    ${sec('AI 이미지·영상 예산', html`<div class="cs-use"><div><span>오늘 사용</span><b>${won(U.day)}</b><small>하루 한도 ${won(dayCap)}</small><i style="--v:${Math.min(100, U.day / dayCap * 100)}%"></i></div><div><span>이번 달 사용</span><b>${won(U.month)}</b><small>월 한도 ${won(monCap)}</small><i style="--v:${Math.min(100, U.month / monCap * 100)}%"></i></div></div>
      <div class="cs-grid3"><label class="f"><span>하루 한도</span><span class="unit"><input name="dayWon" inputmode="numeric" value="${s.dayWon ?? ''}" placeholder="${C.IMG_LIMITS.dayWon}" ${dis}><i>원</i></span></label>
      <label class="f"><span>월 한도</span><span class="unit"><input name="monthWon" inputmode="numeric" value="${s.monthWon ?? ''}" placeholder="${C.IMG_LIMITS.monthWon}" ${dis}><i>원</i></span></label>
      <label class="f"><span>콘텐츠 1개 최대</span><span class="unit"><input name="t_signature" inputmode="numeric" value="${s.tiers.signature}" ${dis}><i>원</i></span></label></div>
      <p class="muted small">한도는 서버가 지킵니다. 넘을 것 같으면 만들기 전에 멈추고 물어봐요. AI 글 기획 비용은 AI 서비스 설정의 관리자 한도로 따로 셉니다.</p>`)}
    ${sec('이미지 모델', html`<label class="f"><span>AI 이미지 모델 (gemini = Google, gpt-image = OpenAI)</span><select name="imgModel" ${dis}>${Object.entries(C.IMG_PRICE).map(([k, usd]) => html`<option value="${k}" ${model === k ? 'selected' : ''}>${k} · 장당 약 $${usd}</option>`)}</select><small class="hint">공식 가격표 기준(1024px 1장). gemini-2.5-flash-image는 2027-03-15 종료 예정입니다. 실제 매물 사진은 어떤 모델로도 바꾸지 않습니다.</small></label>`)}
    ${sec('음성', html`<div class="grid grid--2"><label class="f"><span>내레이션 음성</span><select name="voiceEngine" ${dis}><option value="google" ${s.voiceEngine !== 'typecast' ? 'selected' : ''}>Google 기본 음성</option><option value="typecast" ${s.voiceEngine === 'typecast' ? 'selected' : ''}>타입캐스트 (사람 같은 음성)</option></select></label>
      <label class="f"><span>타입캐스트 목소리</span><select name="tcVoice" ${dis}>${s.tcVoice ? html`<option value="${s.tcVoice}" selected>${s.tcName || s.tcVoice}</option>` : html`<option value="">목소리 불러오기를 눌러 주세요</option>`}</select></label></div>
      <div class="cs-links" id="csvo" style="margin-top:10px;align-items:center"><span class="muted small" id="csvostate">확인 중</span>${boss ? html`<input type="password" id="csvokey" autocomplete="off" placeholder="타입캐스트 API 키" aria-label="타입캐스트 API 키" style="flex:1;min-width:180px"><button class="btn" type="button" data-vo="key">키 등록</button>` : ''}<button class="btn" type="button" data-vo="list">목소리 불러오기</button><button class="btn" type="button" data-vo="test">미리 듣기</button></div>
      <audio id="csvoau" controls hidden style="width:100%;margin-top:8px"></audio>
      <p class="muted small">키는 서버 비밀 저장소에만 보관하고 화면이나 DB에 남기지 않아요. 타입캐스트를 고르면 내레이션 비용이 1,000자당 약 $0.09로 계산돼요(30초 영상 한 편 약 20~30원). 대표 직접 스타일은 계속 실제 녹음만 써요. 미리 듣기는 한 문장을 실제로 만들어 몇 원이 들어요.</p>`)}
    ${sec('애니메이션 제작 (고품질 AI 영상)', html`<label class="cs-check"><input type="checkbox" name="animeOn" ${s.anime?.on === true ? 'checked' : ''} ${dis}><span><b>차 배틀 같은 애니메이션 만들기</b><small>모든 장면을 최상위 AI 영상 모델(Veo 3.1, 1초 약 $0.20)로 만들어요. 8초 장면 8개면 한 편에 약 ${won(Math.ceil(C.ANIME.scenes * C.ANIME.secs * C.ANIME.usd * 1450))}이고, 다시 뽑으면 그만큼 더 들어요. 실제 브랜드 로고·엠블럼은 넣지 않고, 실제 매물 콘텐츠에는 쓰지 않아요.</small></span></label>
      <div class="grid grid--2"><label class="f"><span>애니메이션 1편 최대</span><span class="unit"><input name="animeCap" inputmode="numeric" value="${s.anime?.capWon ?? ''}" placeholder="예: 60000" ${dis}><i>원</i></span></label></div>
      <p class="muted small">켜고 1편 최대 금액을 적어야만 CREATE에 '차 배틀 애니메이션'이 나타나요. 위의 하루·월 한도도 그대로 적용되니, 한도가 1편 금액보다 작으면 만들다 멈춰요. 캐릭터 기준 그림 만들기 화면은 준비 중이라 아직 실제 제작은 시작되지 않아요.</p>`)}
    ${sec('AI 영상 (선택)', html`<label class="cs-check"><input type="checkbox" name="aiVideo" ${s.aiVideo === true ? 'checked' : ''} ${dis}><span><b>꼭 필요한 장면에만 AI 영상 쓰기</b><small>꺼 두면 모든 영상을 사진 움직임과 그래픽으로만 만들어요(추가 비용 없음). 켜도 실제 매물 콘텐츠에는 쓰지 않고, 구매 가이드·관리법 1장면, 브랜드 3장면까지만 써요.</small></span></label>
      <div class="grid grid--2"><label class="f"><span>AI 영상 모델 (Google Vertex AI)</span><select name="vidModel" ${dis}>${Object.entries(C.VID_PRICE).map(([k, [l, a, b]]) => html`<option value="${k}" ${(C.VID_PRICE[s.vidModel] ? s.vidModel : C.VID_DEFAULT) === k ? 'selected' : ''}>${l} · 1초 $${a}(720p) / $${b}(1080p)</option>`)}</select></label>
      <label class="f"><span>AI 영상 화질</span><select name="vidRes" ${dis}><option value="720p" ${s.vidRes !== '1080p' ? 'selected' : ''}>720p (완성본은 1080×1920로 맞춤)</option><option value="1080p" ${s.vidRes === '1080p' ? 'selected' : ''}>1080p</option></select></label></div>
      <p class="muted small">공식 요금표 기준(소리 없이 생성, 확인 2026-12-18). 한 장면은 4·6·8초 단위로 과금돼요. 이미지와 같은 하루·월 한도를 함께 써요.</p>`)}
    ${boss ? html`<div class="modal__btns"><button class="btn btn--main">저장</button></div>` : html`<p class="muted small">개발자 계정은 볼 수만 있습니다.</p>`}</form>
    ${PS.html}
    ${sec('배경음악', html`<p class="muted small">사용 권한을 확인한 음악만 영상에 넣어요. 유튜브와 인스타그램 두 곳 모두 쓸 수 있다고 표시한 음악만 자동으로 고르고, 없으면 음악 없이 만들어요. 인터넷 음원을 자동으로 가져오지 않아요.</p>
      <ul class="cs-mlist" id="csmlist"><li class="muted small">불러오는 중</li></ul>
      ${boss ? html`<form id="csmusic" class="cs-mform"><div class="grid grid--2"><label class="f"><span>음악 파일 (MP3·WAV·M4A, 7MB까지)</span><input type="file" name="file" accept="audio/mpeg,audio/wav,audio/mp4,audio/x-m4a,.mp3,.wav,.m4a" required></label><label class="f"><span>이름</span><input name="name" maxlength="60" placeholder="예: 차분한 피아노" required></label>
        <label class="f"><span>출처·사용 허가 근거</span><input name="src" maxlength="120" placeholder="예: 구매한 사이트 이름과 라이선스 종류" required></label><label class="f"><span>분위기</span><select name="mood">${C.MOODS.map(([v, t]) => html`<option value="${v}">${t}</option>`)}</select></label></div>
        <label class="cs-check"><input type="checkbox" name="yt"><span><b>유튜브에서 사용할 수 있어요</b></span></label><label class="cs-check"><input type="checkbox" name="ig"><span><b>인스타그램에서 사용할 수 있어요</b></span></label>
        <div class="modal__btns"><button class="btn">음악 등록</button></div></form>` : ''}`)}
    ${sec('다른 도구', html`<div class="cs-links"><a class="btn" href="#/cs/publish">게시 일정</a><a class="btn" href="#/cs/analytics">성과 자세히</a><a class="btn" href="#/video">매물 세로 영상</a><a class="btn" href="#/cs/create?custom=1">단계별로 직접 만들기</a><a class="btn" href="#/settings/ai">AI 서비스 설정</a></div>`)}`);
  const f = $('#csset', box);
  // 음성 서비스(v4.97): 키 등록·목소리 목록·미리 듣기는 서버가 처리한다
  const vo = (op, x = {}) => D.runMotion({ action: 'voice', op, ...x }), voState = async () => { const el = $('#csvostate', box); try { const r = await vo('state'); el.textContent = r.hasKey ? '타입캐스트 키 등록됨' : '타입캐스트 키 없음'; return r; } catch (e) { el.textContent = e.message; return null; } };
  voState();
  $$('[data-vo]', box).forEach(b => b.onclick = () => busy(b, '처리 중', async () => {
    const op = b.dataset.vo, sel = f.elements.tcVoice;
    try {
      if (op === 'key') { const i = $('#csvokey', box), k = i.value.trim(); if (!k) return i.focus(); await vo('key', { key: k }); i.value = ''; toast('키를 등록했습니다', 'good'); await voState(); }
      if (op === 'list') { const { voices } = await vo('list'), cur = sel.value; sel.innerHTML = voices.map(v => `<option value="${v.id}"${v.id === cur ? ' selected' : ''}>${[v.name, v.gender, v.age].filter(Boolean).join(' · ').replace(/[<>&"]/g, '')}</option>`).join(''); toast(`목소리 ${voices.length}개를 불러왔어요. 고른 뒤 미리 듣고 저장해 주세요`, 'good'); }
      if (op === 'test') { if (!sel.value) return toast('목소리를 먼저 골라 주세요', 'bad'); const st = await vo('state'); if (!await confirmBox('이 목소리로 한 문장을 들어 볼까요?', `약 ${won(st.testWon)} (타입캐스트 크레딧 ${st.testChars}자). 콘텐츠 한도에서 차감돼요.`, '듣기')) return; const r = await vo('test', { voice: sel.value }), au = $('#csvoau', box); au.src = `data:${r.mime};base64,${r.b64}`; au.hidden = false; au.play().catch(() => {}); }
    } catch (e) { toast(e.message, 'bad'); }
  }));
  PS.bind(box, () => settings(box));
  // 배경음악(v4.74): 등록은 서버가 받는다(권리 정보 없으면 거절). 목록은 자산 보관함의 music
  const mlist = async () => { const L = (await D.assets().catch(() => [])).filter(a => a.kind === 'music'), el = $('#csmlist', box); if (el) el.innerHTML = String(L.length ? L.map(m => html`<li><b>${m.name}</b><span class="muted small">${[m.rights?.src, m.rights?.youtube ? '유튜브' : '', m.rights?.instagram ? '인스타그램' : ''].filter(Boolean).join(' · ')}${m.rights?.youtube && m.rights?.instagram ? '' : ' · 두 곳 모두 확인되지 않아 자동 선택에서 빠져요'}</span></li>`).join('') : html`<li class="muted small">등록된 음악이 없어요. 지금은 음악 없이 만들어요.</li>`); };
  mlist();
  const mf = $('#csmusic', box);
  if (mf) mf.onsubmit = async e => {
    e.preventDefault(); const file = mf.elements.file.files?.[0]; if (!file) return;
    if (file.size > 7 * 1024 * 1024) return toast('파일은 7MB까지 올릴 수 있어요', 'bad');
    await busy($('.btn', mf), '올리는 중', () => act(async () => { await D.runMotion({ action: 'addAudio', kind: 'music', name: mf.elements.name.value, mood: mf.elements.mood.value, mime: file.type || 'audio/mpeg', b64: await b64Of(file), rights: { src: mf.elements.src.value, youtube: mf.elements.yt.checked, instagram: mf.elements.ig.checked } }); mf.reset(); await mlist(); }, '등록했습니다'));
  };
  f.onsubmit = async e => {
    e.preventDefault(); if (!boss) return;
    const n = k => { const v = f.elements[k].value.replace(/[^0-9]/g, ''); return v ? +v : null; };
    const mode = f.querySelector('[name=mode]:checked')?.value || 'oneclick';
    await busy($('.btn--main', f), '저장 중', () => act(() => D.saveSettings({ mode, dayWon: n('dayWon'), monthWon: n('monthWon'), imgModel: f.elements.imgModel.value, aiVideo: f.elements.aiVideo.checked, anime: { on: f.elements.animeOn.checked && n('animeCap') > 0, capWon: n('animeCap') ?? null }, voiceEngine: f.elements.voiceEngine.value === 'typecast' && f.elements.tcVoice.value ? 'typecast' : 'google', tcVoice: f.elements.tcVoice.value || null, tcName: f.elements.tcVoice.selectedOptions[0]?.textContent?.slice(0, 60) || null, vidModel: f.elements.vidModel.value, vidRes: f.elements.vidRes.value, tier: s.tier, tiers: { ...s.tiers, signature: n('t_signature') ?? s.tiers.signature } }), '저장했습니다'));
  };
}
