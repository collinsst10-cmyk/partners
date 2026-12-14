import { $, $$, html, set, num, toMs } from '../../js/core/util.js';
import { fullName } from '../../js/core/model.js';
import { demo } from '../../js/core/firebase.js';
import * as api from '../../admin/js/api.js';
import { listLeads } from '../../admin/js/data.js';
import { allEvents } from '../../admin/js/evcache.js';
import { coverImg, fillCovers, sheet } from './ui.js';
import { logout, state as app } from './app.js';
import { audience, inventory, koreaDay, callDue } from './home-data.js';
import { businessHome } from './youtube.js';
import { bindVideos } from '../../js/core/ytplay.js';

export const visitDay = l => l.detail?.slotDate || l.detail?.visitDate || '';
const TITLES = ['Overview', 'Inventory', 'Audience', 'YouTube'];
const PERIODS = [[1, '오늘'], [7, '7일'], [30, '30일']];
const NOT_COLLECTED = '데이터 미수집', NOT_LINKED = 'API 미연동';
// 운영관리 › 이용 통계가 꺼져 있으면 고객 사이트가 방문을 기록하지 않는다
const OFF = '방문 기록 꺼짐 · 운영관리 › 이용 통계를 켜 주세요';
const STATUS = { unlinked: NOT_LINKED, uncollected: NOT_COLLECTED, approval: '권한 승인 필요', error: '일시적 오류', loading: '불러오는 중' };
const cache = new Map();
// 예시 모드에서도 문의·차량 숫자는 예시 데이터로 보여 준다(방문 기록·YouTube는 예시 모드에서 비운다)
const TODO_KEYS = ['vehicles', 'leads'];
// 새 문의가 오면(app.js) 상담 현황을 바로 다시 불러온다
addEventListener('biz:leads', () => { for (const d of cache.values()) if (d.leads) d.leads.updated = 0; });
const card = (body, tone = '') => html`<div class="bh-card ${tone}">${body}</div>`;
const info = (label, value, unit = '') => html`<div class="bh-metric"><small>${label}</small><strong>${value == null ? '—' : num(value)}${value != null && unit ? html`<small>${unit}</small>` : ''}</strong></div>`;
const message = text => html`<p class="bh-note">${text}</p>`;
const checkedAt = ts => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ts);
const group = (label, body, link = '') => html`<div class="bh-group"><h3>${label}${link}</h3>${body}</div>`;
const youtubeMark = html`<svg class="bh-youtube" viewBox="0 0 24 24" aria-hidden="true"><rect y="4" width="24" height="16" rx="5"/><path d="m10 8 6 4-6 4z" fill="white"/></svg>`;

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
function todoCard(leads, date, now) {
  const open = leads?.filter(l => !l.isTest && l.type !== 'sell' && !['done', 'lost', 'contract'].includes(l.status));
  const visits = open?.filter(l => visitDay(l) === date).length;
  const chats = app.me?.owner && app.chats ? app.chats.filter(c => c.ownerNew && c.status !== 'closed').length : null;
  const calls = open?.filter(l => callDue(l, date)).length;
  const total = (visits || 0) + (chats || 0) + (calls || 0);
  const hm = new Date(now + 9 * 36e5).toISOString().slice(11, 16);
  const next = open?.filter(l => visitDay(l) > date || visitDay(l) === date && (!timeOf(l) || timeOf(l) >= hm))
    .sort((a, b) => (visitDay(a) + timeOf(a)).localeCompare(visitDay(b) + timeOf(b)))[0];
  return html`<section class="bh-card bh-dark ov-todo" aria-label="오늘 할 일">
    <div class="ov-head"><h3>오늘 할 일</h3><span>${leads ? total ? html`처리할 업무 <b>${total}</b>건` : '' : '불러오는 중'}</span></div>
    ${leads && !total ? html`<p class="ov-done"><svg class="ov-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>오늘 처리할 업무를 모두 마쳤어요</p>`
      : html`<div class="ov-3">${cell('#/talk/leads/visit', '방문 예약', visits, svg(IC.visit))}${cell('#/talk/c', '미답변 채팅', chats, svg(IC.chat))}${cell('#/talk/leads/call', '연락할 고객', calls, svg(IC.call))}</div>`}
    ${next ? html`<a class="ov-next" href="#/talk/l/${next.id}"><span>다음 방문</span><b>${dayLabel(visitDay(next), date)} ${timeOf(next)}</b><span class="ov-next__who">${next.name || '고객'}</span>${chev}</a>` : ''}
  </section>`;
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

function publicCard(stock) {
  if (!stock) return card(message('매물 집계 대기'));
  const { rate, published, hidden } = stock;
  return card(html`<div class="bh-public"><div class="bh-ring"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16"/><circle cx="20" cy="20" r="16" pathLength="100" stroke-dasharray="${rate ?? 0} 100"/></svg><b>${rate == null ? '—' : rate + '%'}</b></div><div><small>공개율</small><span>공개 ${num(published)}대</span><span>미공개 ${num(hidden)}대</span></div></div>`);
}

function visitCard(stats, status, label, live) {
  const delta = stats?.change;
  return card(html`<div class="bh-visit-head"><b>${label}</b><span>LIVE · 최근 30분</span></div>
    ${stats ? html`<div class="bh-visit-main">${info('방문자', stats.total, '명')}${chart(stats.series)}</div>
      <p class="bh-change">${delta == null ? '비교 기간 데이터 부족' : `${delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : ''}${Math.abs(delta)}% · 이전 동일 기간 대비`}</p>
      <div class="bh-visit-minor">${info('방문 횟수', stats.sessions, '회')}${info('활성 방문자', live, '명')}</div>`
      : html`${message(status)}${live == null ? '' : info('활성 방문자', live, '명')}`}`, 'bh-dark');
}

async function external() {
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
  const link = html`<a href="#/cars">매물 조회 ↗</a>`;
  set(box, html`<div class="business-home">
    <header class="bh-header"><p class="wordmark">PARTNERS <small>BUSINESS</small></p><time datetime="${date}">${date.replaceAll('-', '.')}</time><button type="button" class="bh-account" aria-label="계정"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/></svg></button></header>
    <div class="bh-scroller" tabindex="0" role="region" aria-label="HOME 페이지">
      ${TITLES.map((title, i) => html`<section class="bh-page ${i ? '' : 'bh-page--ov'}" aria-labelledby="bh-title-${i}">
        <header class="bh-title"><h2 id="bh-title-${i}">${title}.</h2>${i ? '' : html`<p class="bh-meta"><time datetime="${date}">${date.replaceAll('-', '.')} (${'일월화수목금토'[new Date(date + 'T00:00:00').getDay()]})</time><span class="bh-upd"></span></p>`}
          ${i ? html`<p>${['', '매물 현황', '고객 방문과 반응', '채널 및 홍보 현황'][i]}</p>` : ''}</header><div class="bh-content"></div>
      </section>`)}
    </div>
    <div class="bh-indicators" role="group" aria-label="HOME 페이지 이동">${TITLES.map((title, i) => html`<button type="button" data-page="${i}" aria-label="${title}" aria-current="${i === 0}"><i></i></button>`)}</div>
  </div>`);
  const root = $('.business-home', box), scroller = $('.bh-scroller', root);
  const pages = $$('.bh-page', root), contents = $$('.bh-content', root);
  const dots = $$('[data-page]', root);
  let stats = new Map(), stock, analytics;
  const visit = n => analytics?.periods?.[n]?.status === 'ok' ? analytics.periods[n] : stats.get(n);
  const live = () => {
    const now = Date.now();
    const local = state('events').error || now - state('events').updated >= 30 * 60e3 ? null : stats.get(1)?.recent;
    return analytics?.updated && now - analytics.updated < 30 * 60e3 ? analytics.recent ?? local : local;
  };
  function render() {
    const events = state('events').value, vehicles = state('vehicles').value, leads = state('leads').value;
    const tracked = !demo && state('settings').value?.analytics === true && Array.isArray(events);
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
      ${todoCard(leads, date, Date.now())}
      <section class="bh-card ov-box" aria-label="영업 현황"><div class="ov-head"><h3>영업 현황</h3><button type="button" class="ov-link" data-page="1">전체 현황 ${chev}</button></div>
        <div class="ov-3">${cell('#/cars/live', '판매 중', stock ? stock.selling : null)}${cell('#/talk/leads/open', '상담 진행', leads ? leads.filter(l => l.type !== 'sell' && OPEN(l)).length : null)}${cell('#/cars/sold', '판매 완료', sold)}</div>
        ${!vehicles && state('vehicles').error || !leads && state('leads').error ? message('조회 실패 · 잠시 후 다시 열어 주세요') : ''}</section>
      <section class="bh-card ov-box" aria-label="고객 유입"><div class="ov-head"><h3>고객 유입</h3><span>오늘</span></div>
        <div class="ov-2">${info('홈페이지 방문', vToday?.total)}${html`<div class="bh-metric"><small><i class="ov-live ${live() == null ? '' : 'is-on'}" aria-hidden="true"></i>실시간 방문 · 30분</small><strong>${val(live())}</strong></div>`}${info('매물 조회', stats.get(1)?.actions[0])}${info('신규 문의', newToday)}</div>
        ${inflowNote ? message(inflowNote) : ''}</section>
      <section class="bh-card ov-yt" aria-label="YouTube"><div class="ov-head">${youtubeMark}<h3>YouTube</h3><span>${ytState}</span></div>
        <div class="ov-2 ov-2--row">${info('구독자', yt.subscribers, '명')}${info('최근 30일 조회', yt.views, '회')}</div></section>`);
    set(contents[1], html`
      <div class="bh-grid bh-grid--inventory">${card(html`${info('판매 중', stock?.selling, '대')}<div class="bh-grid">${info('계약 진행', stock?.contract, '대')}${info('월 신규', stock?.added, '대')}</div>`, 'bh-lime')}${publicCard(stock)}</div>
      ${stock ? html`<div class="bh-grid">${group('모델별 보유', card(bars(stock.models, '모델별 보유')))}${group('보유 기간', card(bars(stock.ages, '재고 보유 기간')))}</div>`
        : message(status('vehicles'))}
      ${group('관심 차량 TOP 3', card(stock?.favorites?.length ? html`<div class="bh-cars">${stock.favorites.map(({ v, n }) => html`<a href="#/car/${v.id}">${coverImg(v)}<b>${fullName(v)}</b><small>관심 ${num(n)}명</small></a>`)}</div>`
        : message(stock?.favorites ? '관심 등록 0건' : audStatus)), link)}
    `);
    if (stock?.favorites?.length) fillCovers(contents[1], stock.favorites.map(x => x.v));
    renderAudience();
    const videos = (list, failure, top = false) => list?.length ? html`<div class="bh-videos ${top ? 'bh-videos--top' : ''}">${list.map(v => html`<a href="https://www.youtube.com/watch?v=${v.id}" data-video="${v.id}" target="_blank" rel="noopener noreferrer"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" width="80" height="45" loading="lazy"><b>${v.title}</b><small>${v.views == null ? '—' : num(v.views) + '회'}</small></a>`)}</div>` : message(list ? '영상 0개' : STATUS[failure] || ytStatus);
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
  bindVideos(root);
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

  const loads = { vehicles: api.listVehicles, leads: listLeads, settings: api.getHome,
    events: () => allEvents().then(rows => rows.filter(e => e.dev === 'm').sort((a, b) => a.at - b.at)), external };
  cache.set(me.uid, data);
  render();
  for (const [key, load] of Object.entries(loads)) {
    if (demo && !TODO_KEYS.includes(key) || data[key]?.promise || Date.now() - (data[key]?.updated || 0) < 60000 && !data[key]?.error) continue;
    const entry = data[key] ||= {};
    entry.pending = true;
    entry.promise = Promise.resolve().then(load).then(value => Object.assign(entry, { value, updated: Date.now(), error: false }),
      () => { entry.error = true; }).finally(() => { entry.pending = false; entry.promise = null; });
  }
  if (demo) {
    for (const key of Object.keys(loads)) if (!TODO_KEYS.includes(key)) data[key] = { value: null };
    render();
  }
  for (const { promise } of Object.values(data)) promise?.then(() => { if (alive()) render(); });
  // 채팅·새 문의 숫자가 바뀌면 '오늘 할 일'도 다시 그린다
  const onBadge = () => { if (alive()) render(); };
  addEventListener('biz:badge', onBadge);
  return () => removeEventListener('biz:badge', onBadge);
}
