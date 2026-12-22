import { $, $$, html, set, num, toMs } from '../../js/core/util.js';
import { demo } from '../../js/core/firebase.js';
import * as api from '../../admin/js/api.js';
import { listLeads } from '../../admin/js/data.js';
import { allEvents } from '../../admin/js/evcache.js';
import { sheet } from './ui.js';
import { logout, state as app } from './app.js';
import { audience, inventory, koreaDay, callDue } from './home-data.js';
import { businessHome } from './youtube.js';
import * as MT from './match.js';
import * as SW from './switch.js';
import { list } from '../../admin/js/data.js';
import * as G from '../../admin/js/agent-api.js';

export const visitDay = l => l.detail?.slotDate || l.detail?.visitDate || '';
const TITLES = ['Overview', 'Inventory', 'Audience', 'YouTube'];
const PERIODS = [[1, '오늘'], [7, '7일'], [30, '30일']];
const NOT_COLLECTED = '데이터 미수집', NOT_LINKED = 'API 미연동';
// 운영관리 › 이용 통계가 꺼져 있으면 고객 사이트가 방문을 기록하지 않는다
const OFF = '방문 기록 꺼짐 · 운영관리 › 이용 통계를 켜 주세요';
const STATUS = { unlinked: NOT_LINKED, uncollected: NOT_COLLECTED, approval: '권한 승인 필요', error: '일시적 오류', loading: '불러오는 중' };
const cache = new Map();
// 예시 모드에서도 문의·차량 숫자는 예시 데이터로 보여 준다(방문 기록·YouTube는 예시 모드에서 비운다)
// 새 문의가 오면(app.js) 상담 현황을 바로 다시 불러온다
addEventListener('biz:leads', () => { for (const d of cache.values()) if (d.leads) d.leads.updated = 0; });
const card = (body, tone = '') => html`<div class="bh-card ${tone}">${body}</div>`;
const info = (label, value, unit = '') => html`<div class="bh-metric"><small>${label}</small><strong>${value == null ? '—' : num(value)}${value != null && unit ? html`<small>${unit}</small>` : ''}</strong></div>`;
const message = text => html`<p class="bh-note">${text}</p>`;
const checkedAt = ts => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ts);
const group = (label, body, link = '') => html`<div class="bh-group"><h3>${label}${link}</h3>${body}</div>`;
const youtubeMark = html`<svg class="bh-youtube" viewBox="0 0 24 24" aria-hidden="true"><rect y="4" width="24" height="16" rx="5"/><path d="m10 8 6 4-6 4z" fill="white"/></svg>`;

// ---------- Inventory ----------
// 비율 막대: 칸 안에는 충분히 넓을 때만 이름·%를 쓰고, 나머지는 아래 칸(같은 색 점)이 범례가 된다
const pct = (n, total) => total ? Math.round(100 * n / total) : 0;
const stack = (rows, total, label) => html`<div class="iv-stack" role="img" aria-label="${label}: ${rows.map(r => `${r.name} ${r.n}대`).join(', ')}">${total ? rows.filter(r => r.n).map(r => html`<i class="iv-c${r.c}" style="flex:${r.n}">${pct(r.n, total) >= (r.inside || 12) ? html`<span>${r.tag ? r.tag + ' ' : ''}${pct(r.n, total)}%</span>` : ''}</i>`) : html`<i class="iv-c0" style="flex:1"></i>`}</div>`;
const MODEL_IMG = { S: 's', 3: '3', X: 'x', Y: 'y' };
const IVI = { hidden: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.5.9-1.5 2.4-3 3.7M6.6 7.6C4.6 8.9 3.2 10.8 2.5 12c1 1.8 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-1M9.9 9.9a3 3 0 0 0 4.2 4.2', long: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', hot: 'M3 17l6-6 4 4 8-8M15 7h6v6', cold: 'M3 7l6 6 4-4 8 8M15 17h6v-6', fix: 'M9 4h6M9 4a1 1 0 0 0-1 1v1h8V5a1 1 0 0 0-1-1M8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 12h6M9 16h4' };
function inventoryPage(st) {
  const T = st.total, A = Object.fromEntries(st.ages.map(([, n], i) => [['0', '30', '60', 'none'][i], n]));
  const models = st.models.map(([m, n], i) => ({ m, n, name: 'Model ' + m, tag: m, c: [1, 2, 3, 4][i], inside: 12 }));
  const ages = [['0', '30일 미만', 1], ['30', '30~59일', 2], ['60', '60일 이상', 5]].map(([k, name, c]) => ({ k, name, n: A[k], c }));
  // 판매 관리: 조치가 필요한 항목(1대 이상)만 한 줄씩, 0건·미수집은 아래 한 줄로 요약
  const items = [['hidden', '홈페이지 미공개', '공개 준비 상태를 확인하세요', st.hidden, '#/cars/hidden', '미공개'],
    ['long', '장기 보유 차량', '30일 이상 · 가격과 노출을 점검하세요', st.long, '#/cars/age/30+', '장기 보유'],
    ['fix', '차량 정보 보완 필요', '사진·법정 게재·증빙 항목이 비었어요', st.fix, '#/cars/fix', '정보 보완'],
    ['hot', '고객 반응 높은 매물', '', null, ''], ['cold', '고객 반응 낮은 매물', '', null, '']];
  const row = ([k, t, d, n, h]) => html`<a class="iv-row ${k === 'long' ? 'is-warn' : ''}" href="${h}">${svg(IVI[k])}<span><b>${t}</b><small>${d}</small></span><strong>${num(n)}<small>대</small></strong>${chev}</a>`;
  const act = items.filter(x => x[3] > 0), zero = items.filter(x => x[3] === 0), wait = items.filter(x => x[3] == null);
  return html`
    <section class="bh-card bh-lime iv-sale" aria-label="판매 현황">
      <div class="iv-sale__top">
        <a href="#/cars/live"><small>판매 중인 차량</small><strong>${num(st.selling)}<small>대</small></strong></a>
        <a href="#/cars/all" class="iv-sale__rate"><small>홈페이지 공개율</small><span class="iv-sale__pct"><span>공개 ${num(st.published)} / 보유 ${num(T)}대</span><strong>${st.rate == null ? '—' : st.rate}${st.rate == null ? '' : html`<small>%</small>`}</strong></span></a>
      </div>
      <div class="iv-bar" role="progressbar" aria-label="홈페이지 공개율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${st.rate ?? 0}"><i style="width:${st.rate ?? 0}%"></i></div>
      <div class="iv-3">${[['#/cars/month', '이달 신규', st.added], ['#/cars/contract', '계약 진행', st.contract], ['#/cars/hidden', '미공개', st.hidden]].map(([h, l, n]) => html`<a href="${h}"><strong>${num(n)}</strong><small>${l}</small></a>`)}</div>
    </section>
    <section class="bh-card iv-card" aria-label="모델별 보유 현황">
      <div class="ov-head"><h3>모델별 보유</h3><span>보유 ${num(T)}대 기준</span></div>
      ${stack(models, T, '모델별 보유 비율')}
      <div class="iv-4">${models.map(r => html`<a href="#/cars/model/${r.m}" class="${r.n ? '' : 'is-off'}"><img src="../assets/lineup/model-${MODEL_IMG[r.m]}.webp?v=2" alt="" width="480" height="360" loading="lazy" decoding="async"><span><i class="iv-dot iv-c${r.c}"></i>${r.name}</span><strong>${num(r.n)}<small>대</small></strong></a>`)}</div>
    </section>
    <section class="bh-card iv-card" aria-label="재고 보유 기간">
      <div class="ov-head"><h3>재고 보유 기간</h3>${A.none ? html`<a class="iv-none" href="#/cars/age/none"><i class="iv-dot iv-c4"></i>등록일 미상 ${num(A.none)}대 포함 · 등록일 기준${chev}</a>` : html`<span>등록일 기준</span>`}</div>
      ${stack([...ages, { name: '등록일 미상', n: A.none, c: 4 }], T, '보유 기간 비율')}
      <div class="iv-3 iv-3--age">${ages.map(r => html`<a href="#/cars/age/${r.k}" class="${r.n ? '' : 'is-off'}"><span><i class="iv-dot iv-c${r.c}"></i>${r.name}</span><strong>${num(r.n)}<small>대</small></strong></a>`)}</div>
    </section>
    <section class="bh-card iv-card iv-mgmt" aria-label="판매 관리">
      <div class="ov-head"><h3>판매 관리</h3><span>${act.length ? html`확인할 항목 <b>${act.length}</b>개` : T ? '모두 정상' : ''}</span></div>
      ${act.slice(0, 2).map(row)}${act.length > 2 ? html`<details class="iv-more"><summary>더 보기 · ${act.slice(2).map(x => x[1]).join(' · ')}</summary>${act.slice(2).map(row)}</details>` : ''}
      ${zero.length ? html`<p class="iv-sum"><span>0대</span>${zero.map(x => x[5]).join(' · ')}</p>` : ''}
      ${wait.length ? html`<p class="iv-sum"><span>준비 중</span>고객 반응 높음·낮음 (분석 데이터 확보 후)</p>` : ''}
    </section>`;
}

// ---------- Overview ----------
// 값 표시: 실제 0건은 0, 수집 안 됨·조회 실패는 — (이유는 카드 아래 한 줄로만)
const val = v => v == null ? '—' : num(v);
const timeOf = l => l.detail?.slotTime || l.detail?.visitTime || '';
const OPEN = l => !['done', 'lost'].includes(l.status); // 상담문의 '진행 중' 목록과 같은 기준(매입 문의는 매입 탭이라 뺀다)
const svg = d => html`<svg class="ov-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IC = { visit: 'M4 6h16v14H4zM4 10h16M8 3v5m8-5v5', chat: 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4A8.5 8.5 0 1 1 21 11.5z', call: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2' };
const cell = (href, label, value, icon = '') => html`<a class="ov-cell" href="${href}"><span class="ov-cell__top"><strong>${val(value)}</strong>${icon}</span><small>${label}</small></a>`;
const dayLabel = (d, date) => d === date ? '오늘' : `${+d.slice(5, 7)}/${+d.slice(8)}(${'일월화수목금토'[new Date(d + 'T00:00:00').getDay()]})`;

// 오늘 할 일: 오늘 방문 예약 · 미답변 채팅 · 연락할 고객(다음 연락일 오늘·지남). 누르면 그 업무 목록으로
// 맨 위 두 줄(있을 때만): 바로구매 '구매 신청'(신규) · 희망 매물 고객에게 안내할 새 매물
function todoCard(leads, date, now, vehicles, members, ag) {
  const open = leads?.filter(l => !l.isTest && l.type !== 'sell' && !['done', 'lost', 'contract'].includes(l.status));
  const visits = open?.filter(l => visitDay(l) === date).length;
  const chats = app.me?.owner && app.chats ? app.chats.filter(c => c.ownerNew && c.status !== 'closed').length : null;
  const calls = open?.filter(l => callDue(l, date)).length;
  const buys = (open || []).filter(l => l.type === 'buy' && l.detail?.kind === '구매 의사' && l.status === 'new').sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  const pairs = leads && vehicles ? MT.pending(leads, vehicles) : [];
  // 교체·재구매 연락할 오너(v4.37): 회원 탭 목록과 같은 기준
  const sw = members && vehicles ? SW.due(members, vehicles, now).length : 0;
  const three = buys.length && pairs.length && sw; // 세 칸이면 줄여서 한 줄에(가로 넘침 없음)
  const total = (visits || 0) + (chats || 0) + (calls || 0) + buys.length + pairs.length + sw;
  const hm = new Date(now + 9 * 36e5).toISOString().slice(11, 16);
  const next = open?.filter(l => visitDay(l) > date || visitDay(l) === date && (!timeOf(l) || timeOf(l) >= hm))
    .sort((a, b) => (visitDay(a) + timeOf(a)).localeCompare(visitDay(b) + timeOf(b)))[0];
  return html`<section class="bh-card bh-dark ov-todo" aria-label="오늘 할 일">
    <div class="ov-head"><h3>오늘 할 일</h3><span>${leads ? total ? html`처리할 업무 <b>${total}</b>건` : '' : '불러오는 중'}</span></div>
    ${buys.length || pairs.length || sw ? html`<div class="ov-hots ${three ? 'ov-hots--3' : ''}">${buys.length ? html`<a class="ov-hot" href="#/talk/l/${buys[0].id}"><span>구매 신청</span><b>${buys.length}</b>${chev}</a>` : ''}${pairs.length ? html`<a class="ov-hot ov-hot--m" href="#/car/${pairs[0].v.id}"><span>${three ? '희망 고객' : '희망 고객 안내'}</span><b>${pairs.length}</b>${chev}</a>` : ''}${sw ? html`<a class="ov-hot ov-hot--s" href="#/members"><span>교체 연락</span><b>${sw}</b>${chev}</a>` : ''}</div>` : ''}
    ${leads && !total ? html`<p class="ov-done"><svg class="ov-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>오늘 처리할 업무를 모두 마쳤어요</p>`
      : html`<div class="ov-3">${cell('#/talk/leads/visit', '방문 예약', visits, svg(IC.visit))}${cell('#/talk/c', '미답변 채팅', chats, svg(IC.chat))}${cell('#/talk/leads/call', '연락할 고객', calls, svg(IC.call))}</div>`}
    ${agRow(ag, leads)}
    ${next ? html`<a class="ov-next" href="#/talk/l/${next.id}"><span>다음 방문</span><b>${dayLabel(visitDay(next), date)} ${timeOf(next)}</b><span class="ov-next__who">${next.name || '고객'}</span>${chev}</a>` : ''}
  </section>`;
}
// AI AGENT 요약(v5.60, 켜진 경우만): 먼저 연락할 고객 한 줄 → 누르면 그 원문(문의 상세)으로 바로
function agRow(g, leads) {
  if (!g?.on || !(g.late || g.reply)) return '';
  const k = g.top[0], l = k && k.kind === 'L' ? leads?.find(x => x.id === k.sid) : null;
  return html`<a class="ov-next ov-ag" href="${k ? G.srcHref(k, true) : '#/talk/leads'}"><span>${k?.cls === 'late' ? '기한 지남' : G.TYPE[k?.type] || '연락'}</span><b>${[g.late && `지남 ${g.late}`, g.reply && `미응답 ${g.reply}`].filter(Boolean).join(' · ')}</b><span class="ov-next__who">${l?.name || (g.demo ? k?.name : '') || ''}</span>${chev}</a>`;
}
const chev = html`<svg class="bh-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;

function chart(values, label = '방문 추이') {
  if (!values?.length) return '';
  const bottom = Math.min(0, ...values), span = Math.max(1, Math.max(0, ...values) - bottom);
  const pts = values.map((v, i) => `${8 + 144 * i / Math.max(1, values.length - 1)},${47 - (v - bottom) / span * 42}`);
  const [x, y] = pts[pts.length - 1].split(',');
  return html`<svg class="bh-chart" viewBox="0 0 160 52" role="img" aria-label="${label}"><polyline points="${pts.join(' ')}"/><circle cx="${x}" cy="${y}" r="3"/></svg>`;
}

function bars(rows, label) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return html`<ul class="bh-bars" aria-label="${label}">${rows.map(([key, n]) => html`<li><span>${key}</span><meter min="0" max="${max}" value="${n}" aria-label="${key}"></meter><b>${num(n)}</b></li>`)}</ul>`;
}

function visitCard(stats, status, label, live) {
  const delta = stats?.change;
  return card(html`<div class="bh-visit-head"><b>${label}</b><span>LIVE · 최근 30분</span></div>
    ${stats ? html`<div class="bh-visit-main">${info('방문자', stats.total, '명')}${chart(stats.series)}</div>
      <p class="bh-change">${delta == null ? '비교 기간 데이터 부족' : `${delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : ''}${Math.abs(delta)}% · 이전 동일 기간 대비`}</p>
      <div class="bh-visit-minor">${info('방문 횟수', stats.sessions, '회')}${info('활성 방문자', live, '명')}</div>`
      : html`${message(status)}${live == null ? '' : info('활성 방문자', live, '명')}`}`, 'bh-dark');
}

// 예시 미리보기: 지어낸 채널 수치(실제 채널을 부르지 않는다)
const DEMO_V = [['demo0000001', 'Model 3 롱레인지, 1만km대 차를 구석구석', 48200, 'model-3'], ['demo0000002', 'Model Y, 아이 둘 가족이 타 보면', 39100, 'model-y'], ['demo0000003', '새 주인을 찾은 Model Y 퍼포먼스', 27600, 'model-y'], ['demo0000004', 'Model S 플래드, 중고로 사도 될까', 8400, 'model-s']]
  .map(([id, title, views, img]) => ({ id, title, views, thumb: new URL(`../assets/lineup/${img}.webp`, location.href).href }));
const DEMO_YT = { youtube: { subscribers: 12400, views: 186000, hours: 6120, subscriberChange: 640, subscriberTrend: [0, 80, 150, 260, 330, 410, 520, 640], publicStatus: 'ok', privateStatus: 'ok',
  popular: DEMO_V.slice(0, 3), popularStatus: 'ok', latest: [DEMO_V[3]], latestStatus: 'ok' } };
async function external() {
  if (demo) return DEMO_YT;
  try { return await businessHome(); }
  catch (e) {
    if (/permission-denied|unauthenticated/.test(e.code)) return { status: 'approval' };
    if (/not-found/.test(e.code)) return { status: 'unlinked' };
    throw e;
  }
}

export default function (box, { me, alive }) {
  const date = koreaDay(Date.now());
  const data = cache.get(me.uid) || {};
  let days = 1, current = 0;
  const state = key => data[key] || { value: null, pending: true };
  const status = key => state(key).error ? '일시적 오류' : state(key).pending ? '불러오는 중' : key === 'events' && state('settings').value && state('settings').value.analytics !== true ? OFF : NOT_COLLECTED;
  set(box, html`<div class="business-home">
    <header class="bh-header"><p class="wordmark">PARTNERS <small>BUSINESS</small></p><time datetime="${date}">${date.replaceAll('-', '.')}</time><button type="button" class="bh-account" aria-label="계정"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/></svg></button></header>
    <div class="bh-scroller" tabindex="0" role="region" aria-label="HOME 페이지">
      ${TITLES.map((title, i) => html`<section class="bh-page ${['bh-page--ov', 'bh-page--inv'][i] || ''}" aria-labelledby="bh-title-${i}">
        <header class="bh-title"><h2 id="bh-title-${i}">${title}.</h2>${i ? '' : html`<p class="bh-meta"><time datetime="${date}">${date.replaceAll('-', '.')} (${'일월화수목금토'[new Date(date + 'T00:00:00').getDay()]})</time><span class="bh-upd"></span></p>`}
          ${i ? html`<p>${['', '매물 현황', '고객 방문과 반응', '채널 및 홍보 현황'][i]}</p>` : ''}</header><div class="bh-content"></div>
      </section>`)}
    </div>
    <div class="bh-indicators" role="group" aria-label="HOME 페이지 이동">${TITLES.map((title, i) => html`<button type="button" data-page="${i}" aria-label="${title}" aria-current="${i === 0}"><i></i></button>`)}</div>
  </div>`);
  const root = $('.business-home', box), scroller = $('.bh-scroller', root);
  setTimeout(() => import('./updates.js').then(m => m.homeNotice(root, alive)).catch(() => {}), 600); // 새 업데이트 알림(v4.0)
  const pages = $$('.bh-page', root), contents = $$('.bh-content', root);
  let agent = null; G.home().then(g => { agent = g; if (alive()) render(); }).catch(() => {}); // AI AGENT 요약(꺼져 있으면 아무것도 안 그림)
  const dots = $$('[data-page]', root);
  let stats = new Map(), stock, analytics, lastInv = '';
  const visit = n => analytics?.periods?.[n]?.status === 'ok' ? analytics.periods[n] : stats.get(n);
  const live = () => {
    const now = Date.now();
    const local = state('events').error || now - state('events').updated >= 30 * 60e3 ? null : stats.get(1)?.recent;
    return analytics?.updated && now - analytics.updated < 30 * 60e3 ? analytics.recent ?? local : local;
  };
  function render() {
    const events = state('events').value, vehicles = state('vehicles').value, leads = state('leads').value;
    const tracked = state('settings').value?.analytics === true && Array.isArray(events);
    const now = Math.min(Date.now(), state('events').error ? state('events').updated || Date.now() : Date.now());
    const today = tracked ? audience(events, 1, now) : null;
    stats = new Map(PERIODS.map(([n]) => [n, n === 1 ? today : tracked ? audience(events, n, now) : null]));
    stock = vehicles ? inventory(vehicles, tracked ? events : null, Date.now()) : null;
    const integrated = state('external').value || {};
    analytics = integrated.analytics;
    const yt = integrated.youtube || {};
    const audStatus = state('settings').error ? status('settings') : state('events').pending || state('settings').pending ? '불러오는 중' : status('events');
    const dated = ['vehicles', 'leads', 'events'].filter(k => state(k).updated && state(k).value);
    const updated = dated.length && Math.min(...dated.map(k => state(k).updated));
    const stale = dated.some(k => state(k).error);
    const ytStatus = STATUS[yt.publicStatus || integrated.status] || (state('external').error || state('external').pending ? status('external') : NOT_LINKED);
    // 고객 유입(오늘): 방문·실시간은 방문 기록, 매물 조회는 view 기록, 신규 문의는 오늘 접수된 문의
    const vToday = visit(1), inflowNote = state('settings').error || state('events').error && !vToday ? '조회 실패' : !vToday && !analytics?.periods?.[1] && audStatus === OFF ? '방문 기록 꺼짐 · 운영관리 › 이용 통계에서 켜기' : '';
    const newToday = leads ? leads.filter(l => !l.isTest && toMs(l.createdAt) && koreaDay(toMs(l.createdAt)) === date).length : null;
    const sold = vehicles ? vehicles.filter(v => !v.isTest && !v.deletedAt && v.status === 'sold').length : null;
    const ytState = yt.subscribers != null || yt.views != null ? (yt.publicStatus === 'error' || yt.privateStatus === 'error' ? '일부 조회 실패' : '연동됨') : ytStatus === NOT_LINKED ? '미연동' : ytStatus;
    $('.bh-upd', root).textContent = (updated ? `${stale ? '마지막 정상 ' : '갱신 '}${new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(updated)}` : '');
    set(contents[0], html`
      ${todoCard(leads, date, Date.now(), vehicles, state('members').value, agent)}
      <section class="bh-card ov-box" aria-label="영업 현황"><div class="ov-head"><h3>영업 현황</h3><button type="button" class="ov-link" data-page="1">전체 현황 ${chev}</button></div>
        <div class="ov-3">${cell('#/cars/live', '판매 중', stock ? stock.selling : null)}${cell('#/talk/leads/open', '상담 진행', leads ? leads.filter(l => l.type !== 'sell' && OPEN(l)).length : null)}${cell('#/cars/sold', '판매 완료', sold)}</div>
        ${!vehicles && state('vehicles').error || !leads && state('leads').error ? message('조회 실패 · 잠시 후 다시 열어 주세요') : ''}</section>
      <section class="bh-card ov-box" aria-label="고객 유입"><div class="ov-head"><h3>고객 유입</h3><span>오늘</span></div>
        <div class="ov-2">${info('홈페이지 방문', vToday?.total)}${html`<div class="bh-metric"><small><i class="ov-live ${live() == null ? '' : 'is-on'}" aria-hidden="true"></i>실시간 방문<span class="ov-x"> · 30분</span></small><strong>${val(live())}</strong></div>`}${info('매물 조회', stats.get(1)?.actions[0])}${info('신규 문의', newToday)}</div>
        ${inflowNote ? message(inflowNote) : ''}</section>
      <section class="bh-card ov-yt" aria-label="YouTube"><div class="ov-head">${youtubeMark}<h3>YouTube</h3><span>${ytState}</span></div>
        <div class="ov-2 ov-2--row">${info('구독자', yt.subscribers, '명')}${info('최근 30일 조회', yt.views, '회')}</div></section>`);
    // Inventory: 같은 값이면 다시 그리지 않는다(데이터가 하나씩 도착할 때마다 render가 불린다)
    const inv = stock ? inventoryPage(stock) : html`<div class="bh-card iv-card">${message(status('vehicles'))}</div>`;
    if (String(inv) !== lastInv) { lastInv = String(inv); set(contents[1], inv); }
    renderAudience();
    const videos = (list, failure, top = false) => list?.length ? html`<div class="bh-videos ${top ? 'bh-videos--top' : ''}">${list.map(v => html`<a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener noreferrer"><img src="${v.thumb || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}" alt="" width="80" height="45" loading="lazy"><b>${v.title}</b><small>${v.views == null ? '—' : num(v.views) + '회'}</small></a>`)}</div>` : message(list ? '영상 0개' : STATUS[failure] || ytStatus);
    const month = stats.get(30);
    set(contents[3], html`
      ${card(html`<div class="bh-visit-head"><b>중고차파트너강대표</b>${youtubeMark}</div><div class="bh-visit-main">${info('전체 구독자', yt.subscribers, '명')}${chart(yt.subscriberTrend, '누적 구독자 증감 추이')}</div>
        ${yt.subscribers == null ? message(yt.subscribersHidden ? '채널에서 구독자 수 비공개' : ytStatus) : ''}
        ${message(yt.subscriberChange == null ? STATUS[yt.privateStatus] || ytStatus : `최근 30일 ${yt.subscriberChange > 0 ? '+' : ''}${num(yt.subscriberChange)}명`)}`, 'bh-dark')}
      <div class="bh-grid">${card(info('최근 30일 조회', yt.views, '회'))}${card(info('최근 30일 시청 시간', yt.hours, '시간'))}</div>
      ${group('인기 영상 TOP 3', card(videos(yt.popular, yt.popularStatus, true)))}
      ${group('최근 업로드', card(videos(yt.latest == null ? null : yt.latest.slice(0, 1), yt.latestStatus)))}
      ${card(html`<div class="bh-grid">${info('홈페이지 유입 · 30일', visit(30)?.youtube ?? month?.youtube, '세션')}${info('상담 접수 · 30일', month?.youtubeConsults, '건')}</div>${!month ? message(audStatus) : ''}`, 'bh-lime')}
      ${yt.publicStatus === 'error' && yt.publicUpdated || yt.privateStatus === 'error' && yt.privateUpdated ? message('일시적 오류 · 마지막 정상 데이터 표시') : ''}
    `);
  }

  function renderAudience() {
    const s = stats.get(days), sources = visit(days)?.sources, active = contents[2].contains(document.activeElement);
    const fallback = state('settings').error ? status('settings') : state('settings').pending || state('events').pending ? '불러오는 중' : status('events');
    set(contents[2], html`
      <div class="bh-period" role="group" aria-label="집계 기간">${PERIODS.map(([n, name]) => html`<button type="button" data-period="${n}" aria-pressed="${n === days}">${name}</button>`)}</div>
      ${visitCard(visit(days), STATUS[analytics?.periods?.[days]?.status] || fallback, '홈페이지 방문', live())}
      ${group('고객 반응', card(html`<div class="bh-grid bh-actions">${['매물 상세 조회', '관심 차량 등록', '상담 버튼 클릭', '구매 슬라이드 실행'].map((label, i) => info(label, s?.actions[i], '회'))}</div>`))}
      ${group('유입 경로', card(sources?.length ? bars(sources, '유입 경로별 방문 세션') : message(sources ? '유입 0세션' : fallback)))}
      ${card(html`<div class="bh-grid">${info('처음 확인된 방문자', s?.fresh, '명')}${info('재방문 고객', s?.returning, '명')}</div>`)}
      ${state('events').error && s ? message('일시적 오류 · ' + checkedAt(state('events').updated) + ' 데이터') : ''}
    `);
    if (active) $(`[data-period="${days}"]`, contents[2])?.focus({ preventScroll: true });
  }

  function markPage(i) {
    if (current === i) return;
    dots[current].setAttribute('aria-current', 'false');
    dots[i].setAttribute('aria-current', 'true');
    current = i;
  }
  const go = (i, animate = false) => {
    const left = pages[i].offsetLeft;
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      scroller.scrollTo({ left, behavior: 'smooth' });
    } else {
      scroller.scrollLeft = left;
      markPage(i);
    }
  };
  scroller.addEventListener('scroll', () => {
    const middle = scroller.scrollLeft + scroller.clientWidth / 2;
    markPage(pages.reduce((index, p, n) => p.offsetLeft <= middle ? n : index, 0));
  }, { passive: true });
  root.addEventListener('reset-home', () => go(0));
  root.addEventListener('click', e => {
    const dot = e.target.closest('[data-page]'), period = e.target.closest('[data-period]');
    if (dot) go(+dot.dataset.page, true);
    if (period && days !== +period.dataset.period) { days = +period.dataset.period; renderAudience(); }
    if (e.target.closest('.bh-account')) {
      const s = sheet(html`<h2>${me.name || me.email}</h2><p class="muted">${me.email}${me.owner ? ' · 대표' : ''}</p>
        <div class="sheet__list"><a class="btn btn--block" href="../admin/">PC 관리자 열기</a><a class="btn btn--block" href="../" target="_blank" rel="noopener">고객 홈페이지 보기</a>
        <button class="btn btn--block btn--bad" type="button" data-logout>로그아웃</button></div>`);
      $('[data-logout]', s).onclick = () => { s.close(); cache.delete(me.uid); logout(); };
    }
  });

  const loads = { vehicles: api.listVehicles, leads: listLeads, settings: api.getHome, members: () => list('members'),
    events: () => allEvents().then(rows => rows.filter(e => e.dev === 'm').sort((a, b) => a.at - b.at)), external };
  cache.set(me.uid, data);
  render();
  for (const [key, load] of Object.entries(loads)) {
    if (data[key]?.promise || Date.now() - (data[key]?.updated || 0) < 60000 && !data[key]?.error) continue;
    const entry = data[key] ||= {};
    entry.pending = true;
    entry.promise = Promise.resolve().then(load).then(value => Object.assign(entry, { value, updated: Date.now(), error: false }),
      () => { entry.error = true; }).finally(() => { entry.pending = false; entry.promise = null; });
  }
  for (const { promise } of Object.values(data)) promise?.then(() => { if (alive()) render(); });
  // 채팅·새 문의 숫자가 바뀌면 '오늘 할 일'도 다시 그린다
  const onBadge = () => { if (alive()) render(); };
  addEventListener('biz:badge', onBadge);
  return () => removeEventListener('biz:badge', onBadge);
}
