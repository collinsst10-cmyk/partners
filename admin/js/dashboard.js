// HOME 운영 대시보드(v5.150): 현황 요약만. 심층 분석은 데이터 분석, 처리는 좌측 메뉴.
// ROW 01 운영 현황 · 02 AI BRIEFING · 03 채널 운영 통계(WEBSITE·SOCIAL) · 04 고객 관심 · 05 오늘의 업무·확인 사항.
// 통계는 서버(homeStats, 30분마다)가 만든 homeStats/summary 한 문서만 읽는다(접속마다 이용 기록 전체·외부 API를 읽지 않음).
// 각 영역은 따로 불러와 하나가 실패해도 나머지는 보인다. 매출·수익·목표 같은 지표는 두지 않는다
import { $, $$, html, raw, set, toMs, toast } from '../../js/core/util.js';
import { fs } from '../../js/core/firebase.js';
import { LEAD_TYPES, fullName, publishProblems } from '../../js/core/model.js';
import * as api from './api.js';
import { hydrate } from './ui.js';
import * as S from './suite.js';
import { tasks, bindLeads } from './today.js';
import { loadBiz, listLeads, today, dayOf } from './data.js';
import { formBox, act, go } from './kit.js';
import { order } from './guide.js';
import * as G from './agent-api.js';
import * as C from './home-calc.js';
import { line, bindCharts } from './hmchart.js';
// 이름 없이 들어온 문의(전화번호만 등)는 'undefined' 대신 끝번호로 보여 준다(v4.90.1)
const who = l => l.name || (l.phone ? `끝번호 ${String(l.phone).slice(-4)}` : '이름 없는 고객');

const DAY = 864e5;
export const statusChecks = v => {
  const days = Math.floor((Date.now() - (toMs(v.statusAt) || toMs(v.createdAt))) / DAY);
  if (v.status === 'available' && !v.published) return '판매 가능이지만 비공개';
  if (v.status === 'contract' && days >= 14) return `계약 진행 ${days}일째`;
  if (v.status === 'preparing' && days >= 30) return `판매 준비 ${days}일째`;
  if (v.status === 'available' && days >= 90) return `판매 가능 ${days}일째`;
  return '';
};
const N = n => n == null ? '–' : Number(n).toLocaleString('ko-KR');
const hm = ms => ms ? new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '';
const when = ms => !ms ? '' : C.kday(ms) === C.kday(Date.now()) ? `오늘 ${hm(ms)}` : `${new Date(ms).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} ${hm(ms)}`;
// 증감 표시: 숫자가 없으면 '비교 불가'(수집 전), 같으면 '변동 없음'. 색은 쓰지 않고 화살표만(압박 없이)
const chg = (p, unit = '%') => p == null ? html`<span class="hm__d is-na">비교 불가</span>` : p === 0 ? html`<span class="hm__d">변동 없음</span>` : html`<span class="hm__d ${p > 0 ? 'is-up' : 'is-down'}">${p > 0 ? '▲' : '▼'} ${N(Math.abs(p))}${unit}</span>`;
const SK = (h = 120) => html`<div class="hm__sk" style="height:${h}px" aria-hidden="true"></div>`;
const YT = raw('<svg class="hm__yt" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8z"/><path fill="#fff" d="M10 15.2 15.2 12 10 8.8z"/></svg>');

export default async function (box, { alive = () => true } = {}) {
  const soft = p => p.catch(e => { console.error(e); return null; });
  let range = 7, tab = 'youtube', by = 'wish';
  const td0 = today(), tdK = C.kday(Date.now());

  /* ---------- 틀 먼저(Skeleton), 영역별로 채운다 ---------- */
  // v5.150.1 풀 페이지 스크롤(사용자 규칙: 자유 스크롤 없이 한 화면씩): 1 운영 현황·브리핑·채널 통계 / 2 고객 관심 / 3 오늘의 업무·확인 사항
  set(box, html`<div class="hm">
    <section class="hm__pg hm__pg--1" aria-label="운영 현황">
    <div class="hm__head"><h1>HOME</h1><p>${new Date().toLocaleDateString('ko-KR', { dateStyle: 'full' })}</p></div>
    <nav class="hm__kpi" id="hK" aria-label="운영 현황">${[1, 2, 3, 4].map(() => html`<div class="hm__card">${SK(88)}</div>`)}</nav>
    <section class="hm__brief" id="hB" aria-label="AI BRIEFING">${SK(44)}</section>
    <div class="hm__sh"><h2>채널 운영</h2><div class="seg hm__seg" role="group" aria-label="기간">${C.RANGES.map(n => html`<button type="button" data-range="${n}" aria-pressed="${n === range}">${n}일</button>`)}</div></div>
    <div class="hm__ch"><section class="hm__card hm__web" id="hW" aria-label="WEBSITE">${SK(300)}</section><section class="hm__card hm__soc" id="hS" aria-label="SOCIAL MEDIA">${SK(300)}</section></div>
    </section>
    <section class="hm__pg hm__pg--2" aria-label="고객 관심">
    <div class="hm__sh"><h2>고객 관심</h2><p class="hm__sub" id="hIs"></p></div>
    <div class="hm__int" id="hI">${[1, 2, 3].map(() => html`<section class="hm__card">${SK(230)}</section>`)}</div>
    </section>
    <section class="hm__pg hm__pg--3" aria-label="오늘의 업무">
    <div class="hm__pair" id="hP"><section class="hm__box">${SK(200)}</section><section class="hm__box">${SK(200)}</section></div>
    </section>
  </div>`);
  bindCharts(box);

  /* ---------- 자료: 서로 기다리지 않는다 ---------- */
  const confP = Promise.all([S.read('appSettings', 'homeTasks').catch(() => null), S.read('appSettings', 'purchaseStrategy').catch(() => null)]);
  const sumP = soft(S.read('homeStats', 'summary'));
  const accP = Promise.all(C.SLOTS_UI.map(([s]) => soft(S.read('snsAccounts', s))));
  const pubP = soft(fs().then(async f => (await f.getDocs(f.query(f.collection(f.db, 'contentPublish'), f.where('state', 'in', ['scheduled', 'queued', 'failed', 'unknown', 'held']), f.limit(40)))).docs.map(d => ({ ...d.data(), id: d.id }))));
  const coreP = Promise.all([confP, soft(confP.then(([c, st]) => tasks({ staleDays: c?.staleDays || st?.targetDays || 60 }))), loadBiz(), api.getDealer(), api.listFeatured(), soft(listLeads()), api.getHome()]);

  const guard = (id, fn) => async (...a) => { try { if (alive()) await fn(...a); } catch (e) { console.error(e); const el = $(id, box); if (el && alive()) set(el, html`<p class="hm__err">이 영역을 불러오지 못했습니다. 다른 영역은 그대로 쓸 수 있습니다.</p>`); } };
  let sum = null, core = null, acc = [], pubs = [];

  /* ROW 01 운영 현황 */
  const drawKpi = guard('#hK', () => {
    const { real, L } = core, newAll = L.filter(l => l.status === 'new' && !l.isTest), selling = real.filter(v => v.status === 'available');
    const slotDay = l => l.detail?.slotDate || l.detail?.visitDate || '';
    const todays = L.filter(l => l.type === 'visit' && ['new', 'confirm'].includes(l.status) && slotDay(l) === td0), talk = todays.filter(l => /상담/.test(l.detail?.kind || '')).length;
    const tv = C.todayVisit(sum, tdK), leadHref = newAll.length ? `#/customers/${newAll[0].type}` : '#/crm';
    const cards = [
      ['판매 중인 차량', selling.length, '대', '#/vehicles?f=available&real=1', html`홈페이지 공개 <b>${selling.filter(v => v.published).length}</b>대`],
      ['신규 고객 문의', newAll.length, '건', leadHref, newAll.length ? html`미응답 · 오늘 접수 <b>${newAll.filter(l => toMs(l.createdAt) && dayOf(toMs(l.createdAt)) === td0).length}</b>건` : '응답할 문의 없음', newAll.length > 0],
      ['오늘의 예약', todays.length, '건', '#/booking', todays.length ? html`방문 <b>${todays.length - talk}</b> · 상담 <b>${talk}</b>` : `앞으로 예정 ${L.filter(l => l.type === 'visit' && ['new', 'confirm'].includes(l.status) && slotDay(l) > td0).length}건`],
      ['오늘의 방문자', tv ? tv.n : null, '명', '#/marketing/traffic', !sum ? '집계 전' : !core.home.analytics ? '방문 기록 수집 꺼짐' : tv?.y == null ? `${tv?.h ?? 0}시까지 · 어제 비교 불가` : html`어제 같은 시간 대비 ${chg(tv.change, '명')}`],
    ];
    set($('#hK', box), html`${cards.map(([l, v, u, h, s, hot]) => html`<a class="hm__card hm__k ${hot ? 'is-hot' : ''}" href="${h}"><span>${l}</span><b>${N(v)}<small>${v == null ? '' : u}</small></b><em>${s}</em></a>`)}`);
  });

  /* ROW 02 AI BRIEFING: 서버가 하루 한 번 만든 문장. 없으면(첫 집계 전·07시 전) 화면에 있는 숫자로 짧은 규칙 문장 */
  const drawBrief = guard('#hB', () => {
    const B = sum?.brief, fresh = B?.day === tdK, src = fresh ? B.src : 'local';
    let text = fresh ? B.text : '';
    if (!text && core) { const u = core.L.filter(l => l.status === 'new' && !l.isTest).length, b = core.L.filter(l => l.type === 'visit' && l.status === 'confirm' && l.detail?.slotDate === td0).length; text = u || b ? `오늘은 ${[u ? `미응답 문의 ${u}건` : '', b ? `확정 예약 ${b}건` : ''].filter(Boolean).join('과 ')}을 먼저 확인해 주세요.` : '오늘 예정된 예약과 미응답 문의는 없습니다.'; }
    const meta = src === 'ai' ? `AI 작성 · ${when(B.at)}` : src === 'rule' ? `운영 데이터 요약 · ${when(B.at)}${B.why && B.why !== 'off' ? ' (AI 대신)' : ''}` : '오늘 브리핑은 07시 이후 만들어집니다';
    set($('#hB', box), html`<span class="hm__bl">AI BRIEFING</span><p class="hm__bt">${text}</p><span class="hm__bm">${meta}</span>`);
  });

  /* ROW 03 WEBSITE */
  const drawWeb = guard('#hW', () => {
    const el = $('#hW', box), head = html`<div class="hm__ct"><h3>WEBSITE</h3><span class="hm__sync">${sum?.at ? `집계 ${when(sum.at)}` : ''}</span></div>`;
    if (!core.home.analytics && !sum?.since) return set(el, html`${head}<div class="hm__none2"><b>홈페이지 방문 기록 수집이 꺼져 있습니다</b><p>켜면 다음 방문부터 집계됩니다.</p><a class="btn" href="#/settings/data">데이터 연동 설정</a></div>`);
    if (!sum) return set(el, html`${head}<div class="hm__none2"><b>아직 집계되지 않았습니다</b><p>서버가 30분마다 방문 기록을 모읍니다. 첫 집계 뒤 여기에 나옵니다.</p></div>`);
    const w = C.web(sum, range, tdK), since = w.P.partial && w.P.since ? html`<p class="hm__note">${+w.P.since.slice(5, 7)}월 ${+w.P.since.slice(8)}일부터 수집한 기록만 셉니다</p>` : '';
    const st = (l, v, p) => html`<div><span>${l}</span><b>${N(v)}</b>${p === undefined ? '' : chg(p)}</div>`;
    set(el, html`${head}<div class="hm__big"><b>${N(w.uv)}<small>명</small></b><span>순방문자 · 최근 ${range}일</span>${chg(w.change)}</div>
      ${line(w.line, { unit: '명', label: `최근 ${range}일 일별 방문자` }) || html`<p class="hm__none">이 기간 방문 기록이 없습니다.</p>`}
      <div class="hm__stats">${st('신규 방문자', w.nv)}${st('재방문자', w.rv)}${st('매물 상세 조회', w.views, w.d.views ?? null)}${st('관심 차량 등록', w.wish, w.d.wish ?? null)}${st('상담 신청', w.consult, w.d.consult ?? null)}</div>${since}`);
  });

  /* ROW 03 SOCIAL MEDIA: SNS 연결(CONTENT STUDIO 채널 연결)과 서버 동기화 결과만. 사업용 채널만 */
  const drawSoc = guard('#hS', () => {
    const el = $('#hS', box), i = C.SLOTS_UI.findIndex(([, k]) => k === tab), [slot, , label] = C.SLOTS_UI[i], a = acc[i];
    const tabs = html`<div class="hm__tabs" role="tablist">${C.SLOTS_UI.map(([, k, l]) => html`<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`)}</div>`;
    const head = html`<div class="hm__ct"><h3>SOCIAL MEDIA</h3><span class="hm__sync hm__sync--soc">${a?.lastSync && a?.extId ? `동기화 ${when(toMs(a.lastSync))}` : ''}</span>${tabs}</div>`;
    const ok = a?.extId && ['connected', 'limited'].includes(a.state);
    if (!ok) {
      const why = !a?.extId ? `${label} ${tab === 'instagram' ? '사업용 계정' : '채널'}이 아직 연결되지 않았습니다` : a.state === 'reauth' ? `${label} 인증이 만료되었습니다` : `${label} 연결에 문제가 있습니다`;
      return set(el, html`${head}<div class="hm__none2"><b>${why}</b><p>${a?.extId ? '다시 승인하면 통계 수집이 이어집니다.' : '연결하면 다음 동기화부터 통계가 나옵니다. 개발자 시험 계정은 HOME에 표시하지 않습니다.'}</p><a class="btn" href="#/cs/channels">채널 연결</a></div>`);
    }
    const s = C.sns(sum, slot, range, tdK), yt = tab === 'youtube';
    const st = (l, v, x = '') => html`<div><span>${l}</span><b>${v == null ? html`<i class="hm__na">미제공</i>` : N(v)}</b>${x}</div>`;
    const rec = (s.recent || []).slice(0, 4);
    set(el, html`${head}<div class="hm__prof">${a.avatar ? html`<img src="${a.avatar}" alt="" loading="lazy" referrerpolicy="no-referrer">` : html`<i class="hm__av">${yt ? YT : ''}</i>`}<span><b>${a.name || label}</b><small>${a.handle || ''}</small></span><div class="hm__big hm__big--r"><b>${N(s.followers ?? a.followers ?? null)}<small>${yt ? '구독자' : '팔로워'}</small></b>${s.fd == null ? html`<span class="hm__d is-na">${s.has ? '비교 불가' : '스냅숏 수집 전'}</span>` : html`<span class="hm__d ${s.fd > 0 ? 'is-up' : s.fd < 0 ? 'is-down' : ''}">${s.fd > 0 ? '▲ ' : s.fd < 0 ? '▼ ' : ''}${s.fd === 0 ? '변동 없음' : `${N(Math.abs(s.fd))}명`}</span>`}</div></div>
      ${line(s.line, { unit: yt ? '회' : '', label: yt ? `최근 ${range}일 일별 조회수` : `최근 ${range}일 도달` }) || html`<p class="hm__none">${yt ? '일별 조회 스냅숏이 쌓이면 추이가 나옵니다.' : '도달·조회 지표는 Instagram 통계 연동 뒤 나옵니다.'}</p>`}
      <div class="hm__stats">${yt ? html`${st('조회수', s.views, s.views == null ? '' : chg(s.viewsChange))}${st('시청 시간(분)', s.watch)}` : html`${st('도달', s.reach)}${st('콘텐츠 반응', s.eng)}`}${st('홈페이지 유입', s.site, chg(s.siteChange))}</div>
      ${rec.length ? html`<ul class="hm__rec">${rec.map(r => html`<li><a href="${yt ? `https://www.youtube.com/watch?v=${encodeURIComponent(r.id)}` : r.url || '#/cs/analytics'}" target="_blank" rel="noopener" title="${r.title || ''}">${r.thumb ? html`<img src="${r.thumb}" alt="" loading="lazy" referrerpolicy="no-referrer">` : html`<i></i>`}<span>${r.title || '제목 없음'}</span><small>${r.views == null ? '조회 미제공' : `조회 ${N(r.views)}`}</small></a></li>`)}</ul>` : ''}`);
  });

  /* ROW 04 고객 관심 */
  const drawInt = guard('#hI', () => {
    const el = $('#hI', box);
    $('#hIs', box).textContent = `최근 ${range}일 · 홈페이지 기록 기준`;
    if (!sum) return set(el, html`<section class="hm__card hm__i1"><h3>인기 매물 TOP 5</h3><p class="hm__none">집계 뒤 나옵니다.</p></section><section class="hm__card"><h3>관심 모델</h3><p class="hm__none">집계 뒤 나옵니다.</p></section><section class="hm__card"><h3>홈페이지 유입 경로</h3><p class="hm__none">집계 뒤 나옵니다.</p></section>`);
    const I = C.interest(sum, range, tdK, core.all, by), F = C.inflow(sum, range, tdK);
    const bars = (rows, tip) => html`<ul class="hm__bars">${rows.map(r => html`<li data-tip="${tip(r)}"><span>${r.label || r.k}</span><i><em style="width:${r.pct}%"></em></i><b>${r.pct}%</b><small>${N(r.n)}</small></li>`)}</ul>`;
    set(el, html`<section class="hm__card hm__i1"><div class="hm__ct"><h3>인기 매물 TOP 5</h3><a class="hm__more2" href="#/vehicles/interest">관심도 전체</a></div>
        ${I.top.length ? html`<ol class="hm__top">${I.top.map((r, i) => html`<li><a href="#/vehicles/${r.id}"><em>${i + 1}</em><span class="hm__th" data-cover="${r.id}"></span><span class="hm__tn"><b>${r.v.model || ''}</b><small>${r.v.trim || fullName(r.v)}${r.v.year ? ` · ${r.v.year}년식` : ''}</small></span><span class="hm__tv"><b>${N(r.views)}</b><small>조회</small></span><span class="hm__tv"><b>${N(r.wish)}</b><small>관심</small></span></a></li>`)}</ol>` : html`<p class="hm__none">이 기간 조회된 판매 차량이 없습니다.</p>`}</section>
      <section class="hm__card"><div class="hm__ct"><h3>관심 모델</h3><div class="hm__tabs" role="group" aria-label="기준">${[['wish', '관심 등록'], ['views', '조회수']].map(([k, l]) => html`<button type="button" data-by="${k}" aria-pressed="${k === by}">${l}</button>`)}</div></div>
        ${I.total ? bars(I.models, r => `${r.k}: ${by === 'wish' ? '관심 등록' : '조회'} ${N(r.n)}건 (${r.pct}%)`) : html`<p class="hm__none">이 기간 ${by === 'wish' ? '관심 등록' : '조회'} 기록이 없습니다.</p>`}${I.total ? html`<p class="hm__tot">${by === 'wish' ? '관심 등록' : '매물 조회'} 합계 <b>${N(I.total)}</b>건 · 판매 완료 차량 포함</p>` : ''}</section>
      <section class="hm__card"><div class="hm__ct"><h3>홈페이지 유입 경로</h3><a class="hm__more2" href="#/marketing/traffic">자세히</a></div>
        ${F.total ? bars(F.rows, r => r.k === 'rest' ? `직접 방문·출처 미확인 ${N(r.direct)}명, 기타 사이트 ${N(r.other)}명` : `${r.label}: ${N(r.n)}명 (${r.pct}%)`) : html`<p class="hm__none">이 기간 방문 기록이 없습니다.</p>`}
        <p class="hm__tot">출처 표시(공유 링크·UTM)와 이전 사이트 주소로 확인된 것만 나눕니다. 표시가 없으면 직접 방문으로 셉니다.</p></section>`);
    // 썸네일: 이미 받은 차량 정보의 대표 사진(관리자 주소)
    for (const t of $$('[data-cover]', el)) { const v = core.all.find(x => x.id === t.dataset.cover); const u = v && api.coverUrl(v); if (u) Promise.resolve(u).then(s => { if (s) t.style.backgroundImage = `url("${s}")`; }).catch(() => {}); }
  });

  /* ROW 05 오늘의 업무 · 확인이 필요한 사항(기존 처리 기능 유지, 매출·수익 안내 제외, 각 4개 + 펼쳐보기) */
  const drawPair = guard('#hP', () => {
    const { T, conf, strategy, real, L, dealer, featured, home, vs } = core;
    const staleDays = T?.staleDays, staleFrom = conf.staleDays ? 'HOME에서 정한 기준' : strategy?.targetDays ? '매입 전략의 목표 판매 기간' : '기본 기준';
    const lack = real.filter(v => v.status !== 'sold' && !v.published).map(v => [v, publishProblems({ ...v, status: v.status === 'preparing' ? 'available' : v.status }, dealer, null, { plate: v.legal.showPlate ? v.legal.plate : '' })]).filter(x => x[1].length);
    const checks = real.map(v => [v, statusChecks(v)]).filter(x => x[1]);
    const D = dealer || {}, must = [[D.phone || D.kakao, '상담 전화번호 또는 카카오톡', 'settings/channels'], [D.name, '담당 딜러 이름', 'site/about'], [D.employeeNo, '종사원증 번호', 'settings/company'], [D.company, '소속 매매상사', 'settings/company'], [D.companyAddress, '매매상사 주소', 'settings/company'], [D.companyPhone, '매매상사 전화번호', 'settings/company']].filter(x => !x[0]);
    const feat = featured.map(f => [f, vs.find(v => v.id === f.id)]).filter(x => x[1]);
    const first = real.find(v => !v.published && v.status !== 'sold'), gb = (h, t) => html`<a class="btn btn--main" href="#/${h}">${t}</a>`;
    const start = order([
      { label: '업체 정보 입력', href: 'dealer', done: !must.length, sub: must.length ? `${must.map(m => m[1]).join(', ')}` : '입력했습니다', body: gb('dealer', '딜러 정보 입력') },
      { label: '차량 등록', href: 'vehicles/new', done: real.length > 0, sub: real.length ? `${real.length}대 등록` : '기본 정보와 사진을 등록합니다', body: gb('vehicles/new', '신규 차량 등록') },
      { label: '홈페이지 공개', href: first ? `vehicles/${first.id}` : 'vehicles', done: real.some(v => v.published || v.status === 'sold'), sub: '부족한 항목을 채우고 공개를 켭니다', body: gb(first ? `vehicles/${first.id}` : 'vehicles', '공개 준비하기') },
      { label: 'HOME 추천 지정', href: 'featured', done: feat.length > 0, sub: 'HOME 첫 화면에 보일 차량을 고릅니다', body: gb('featured', '추천 차량 고르기') },
      { label: '온라인 접수 켜기', href: 'settings/data', done: home.formsOpen === true, sub: '상담과 예약을 홈페이지에서 받습니다', body: gb('settings/data', '데이터 연동 설정') },
    ]);
    /* 오늘의 업무: 미응답 → 오늘 예약 → 후속 연락 → 게시 예정 콘텐츠(같은 고객은 한 줄) */
    const tm = a => new Date(a.endAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const work = [], seen = new Set(), add = x => { if (!seen.has(x.k)) { seen.add(x.k); work.push(x); } };
    const todayPubs = pubs.filter(p => ['scheduled', 'queued'].includes(p.state) && (!p.at || C.kday(toMs(p.at)) <= tdK));
    if (T) {
      T.fresh.forEach(l => add({ k: `lead:${l.id}`, t: `${who(l)} 문의 응답`, s: LEAD_TYPES[l.type], lead: l.id }));
      T.visit.forEach(l => add({ k: `lead:${l.id}`, t: `${l.detail.slotTime || ''} ${who(l)} 방문 맞이`.trim(), s: l.vehicleName || '방문 예약', lead: l.id }));
      T.call.forEach(x => add({ k: x.lead ? `lead:${x.lead.id}` : `call:${x.href}`, t: `${x.name} 연락`, s: `${x.kind}, ${x.at === td0 ? '오늘' : `${x.at} 예정분`}`, lead: x.lead?.id, href: x.href }));
      todayPubs.forEach(p => add({ k: `pub:${p.id}`, t: `${p.platform === 'youtube' ? 'YouTube' : 'Instagram'} 게시 예정`, s: p.at ? `${hm(toMs(p.at))} 예약` : '게시 대기', href: '#/cs/publish' }));
      T.auction.forEach(a => add({ k: `auc:${a.id}`, t: `${a.model} ${a.trim || ''} 매입 검토`.replace(/\s+/g, ' '), s: `오늘 ${tm(a)} 마감`, href: `#/radar?id=${a.id}` }));
    }
    const done = { ...(conf.done?.[td0] || {}) };
    for (const [k, t] of Object.entries(done)) if (!seen.has(k)) work.push({ k, t, s: '처리 완료', gone: true });
    core.work = work; core.done = done;
    const workRow = x => html`<li class="tk ${done[x.k] ? 'is-done' : ''}" data-k="${x.k}"><button class="tk__c" type="button" role="checkbox" aria-checked="${!!done[x.k]}" aria-label="${x.t} 완료" ${x.gone ? html`disabled` : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>
      ${x.lead ? html`<button class="tk__b" type="button" data-lead="${x.lead}"><b>${x.t}</b><small>${x.s}</small></button>` : x.href ? html`<a class="tk__b" href="${x.href}"><b>${x.t}</b><small>${x.s}</small></a>` : html`<span class="tk__b"><b>${x.t}</b><small>${x.s}</small></span>`}</li>`;
    /* 확인이 필요한 사항: 오늘의 업무와 겹치는 항목(미응답·예약·연락)은 넣지 않는다 */
    const failed = pubs.filter(p => ['failed', 'unknown', 'held'].includes(p.state));
    const badAcc = C.SLOTS_UI.map(([s, , l], i) => [l, acc[i]]).filter(([, a]) => a?.extId && ['reauth', 'error', 'disconnected'].includes(a.state));
    const alerts = T ? [
      [3, 'SNS 채널 인증·연결 확인', badAcc.map(([l, a]) => `${l} ${a.state === 'reauth' ? '인증 만료' : '연결 오류'}`).join(', '), badAcc.length, '#/cs/channels'],
      [3, 'SNS 게시 실패', '게시 기록을 확인하고 다시 시도하세요', failed.length, '#/cs/publish'],
      [2, '필수 업체 정보 누락', '입력해야 차량을 공개할 수 있습니다', must.length, `#/${must[0]?.[2] || 'dealer'}`],
      [2, '장기 보유 차량', `${staleDays}일 넘게 판매 중`, T.old.length, '#/vehicles/perf'],
      [2, '공개 정보가 부족한 차량', '채우면 홈페이지에 올릴 수 있습니다', lack.length, '#/vehicles?f=private&real=1'],
      [2, '판매 상태 확인', '오래 머문 상태를 점검하세요', checks.length, '#/vehicles?real=1'],
      [1, '계약·출고 예정', '서류와 출고 일정을 확인하세요', T.deal.length, '#/crm'],
      [1, '희망 조건과 맞는 매물', '희망 고객에게 안내할 수 있습니다', T.want.length, '#/customers/want'],
      [1, '2주 넘게 진행이 없는 고객', '다음 연락을 정해 두세요', T.stale.length, '#/crm'],
    ].filter(a => a[3] > 0) : [];
    const nowStep = start.find(x => x.state === 'now') || start.find(x => !x.done), left = start.filter(x => !x.done).length;
    if (nowStep) alerts.push([2, `판매 시작: ${nowStep.label}`, `${start.length}단계 중 ${left}단계 남음 · ${nowStep.sub}`, left, `#/${nowStep.href}`, '단계']);
    alerts.sort((a, b) => b[0] - a[0]);
    const gear = cls => html`<button class="${cls}" type="button" id="hsd" aria-label="장기 보유 기준 바꾸기, 지금 ${staleDays}일" title="장기 보유 기준 ${staleDays}일 (${staleFrom})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>`;
    const hasStale = T && alerts.some(a => a[4] === '#/vehicles/perf');
    const alertRow = ([lv, t, s, n, h, u = '건']) => html`<li><a class="al al--${lv}" href="${h}"><i aria-hidden="true"></i><span><b>${t}</b><small>${s}</small></span><em>${n}<small>${u}</small></em></a>${h === '#/vehicles/perf' ? gear('al__set') : ''}</li>`;
    const MAX = 4, more = (n, id) => n > MAX ? html`<button class="hm__more" type="button" data-more="${id}" aria-expanded="false">펼쳐보기 <span>${n - MAX}</span></button>` : '';
    const doneIco = raw('<svg class="hm__ok" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.7 2.7L16 9.7"/></svg>');
    set($('#hP', box), html`<section class="hm__box hm__work" aria-labelledby="hwT"><div class="hm__bh"><h2 id="hwT">오늘의 업무</h2><p class="hm__stat" id="hwS"></p></div>
        <div class="hm__bar" role="progressbar" aria-labelledby="hwT" aria-valuemin="0" aria-valuemax="100"><i id="hwB"></i></div>
        ${T ? work.length ? html`<ul class="tks hm__l" id="hwL">${work.map(workRow)}</ul>${more(work.length, 'hwL')}` : html`<p class="hm__none">${doneIco}오늘 처리할 업무가 없습니다</p>` : html`<p class="hm__none">업무 자료를 읽지 못했습니다.</p>`}
        <p class="hm__done" id="hwD" hidden>오늘 업무를 모두 마쳤습니다</p></section>
      <section class="hm__box hm__alert" aria-labelledby="haT"><div class="hm__bh"><h2 id="haT">확인이 필요한 사항</h2>${alerts.length ? html`<p class="hm__stat">${alerts.length}가지</p>` : ''}${T && !hasStale ? gear('hm__set') : ''}</div>
        ${alerts.length ? html`<ul class="als hm__l" id="haL">${alerts.map(alertRow)}</ul>${more(alerts.length, 'haL')}` : html`<p class="hm__none">${T ? html`${doneIco}지금 확인할 사항이 없습니다` : '자료를 읽지 못했습니다.'}</p>`}</section>`);
    hydrate($('#hP', box));
    if (T) bindLeads($('#hP', box), T, alive);
    if (T) G.home().then(g => {
      if (!g?.on || !alive()) return; const Lw = $('#hwL', box), bh = $('.hm__work .hm__bh', box);
      if (bh && !$('.hm__ag', box)) bh.insertAdjacentHTML('afterend', `<p class="hm__ag">AI AGENT · 기한 지남 <b>${g.late}</b> · 미응답 문의 <b>${g.reply}</b> · 후속 연락 <b>${g.follow}</b> <a class="link" href="#/ai/agent">전체 보기</a></p>`);
      if (!Lw) return;
      for (const k of [...g.top].reverse()) {
        if (k.cls !== 'late') continue;
        const li = Lw.querySelector(`[data-k="${k.kind === 'C' ? `call:#/crm?id=${k.sid}` : `lead:${k.sid}`}"]`); if (!li) continue;
        const b = li.querySelector('.tk__b b'); if (b && !b.querySelector('.tk__late')) b.insertAdjacentHTML('beforeend', '<span class="tk__late">기한 지남</span>');
        Lw.prepend(li);
      }
      fitRows();
    }).catch(() => {});
    stat(); requestAnimationFrame(fitRows);
  });
  // PC 풀 페이지: 칸 높이에 들어가는 만큼 보여 준다(최소 4개). 넘치는 것만 '펼쳐보기'(펼치면 칸 안에서 스크롤)
  const snapMq = matchMedia('(min-width:861px) and (min-height:600px)');
  const fitRows = () => {
    for (const l of $$('.hm__l', box)) {
      const bx = l.closest('.hm__box'), m = bx.querySelector('[data-more]'), li = [...l.children];
      if (!snapMq.matches || l.classList.contains('is-all')) { l.classList.remove('is-fit'); li.forEach(x => x.classList.remove('is-off')); continue; }
      l.classList.add('is-fit'); li.forEach(x => x.classList.remove('is-off'));
      if (m) m.hidden = true;
      let n = li.length; while (n > 4 && bx.scrollHeight > bx.clientHeight + 1) li[--n].classList.add('is-off');
      if (m) { m.hidden = n >= li.length; if (n < li.length) { m.hidden = false; while (n > 4 && bx.scrollHeight > bx.clientHeight + 1) li[--n].classList.add('is-off'); m.lastElementChild.textContent = li.length - n; } }
    }
  };
  addEventListener('resize', () => { if (alive()) fitRows(); });
  const stat = () => {
    const rows = $$('.tk', box), d = rows.filter(x => x.classList.contains('is-done')).length, p = rows.length ? Math.round(d / rows.length * 100) : 0;
    if (!$('#hwS', box)) return;
    $('#hwS', box).textContent = rows.length ? `${rows.length}건 중 ${d}건 완료` : '';
    $('#hwB', box).style.width = `${p}%`; $('.hm__bar', box).setAttribute('aria-valuenow', p);
    $('#hwD', box).hidden = !(rows.length && d === rows.length);
  };

  /* ---------- 불러오기: 각자 끝나는 대로 그린다 ---------- */
  const coreDone = coreP.then(([[homeConf, strategy], T, biz, dealer, featured, leads, home]) => {
    const all = biz.vehicles, vs = all.filter(v => !v.deletedAt), real = vs.filter(v => !v.isTest);
    core = { T, conf: homeConf || {}, strategy, all: vs, vs, real, dealer, featured, L: leads || [], home };
    if (!leads) toast('상담 자료를 읽지 못했습니다. 보안 규칙 배포를 확인해 주세요.', 'bad');
  });
  coreDone.catch(e => { console.error(e); for (const id of ['#hK', '#hP']) set($(id, box), html`<p class="hm__err">자료를 불러오지 못했습니다.</p>`); });
  const [s0, a0, p0] = await Promise.all([sumP, accP, pubP]); sum = s0; acc = a0 || []; pubs = p0 || [];
  try { await coreDone; } catch { core = null; }
  if (!alive()) return;
  if (core) { drawKpi(); drawPair(); drawWeb(); drawInt(); } else for (const id of ['#hW', '#hI']) set($(id, box), html`<p class="hm__err">자료를 불러오지 못했습니다.</p>`);
  drawBrief(); drawSoc();

  /* ---------- 동작 ---------- */
  const saveConf = (extra = {}) => S.write(['appSettings', 'homeTasks'], { ...(core.conf.staleDays ? { staleDays: core.conf.staleDays } : {}), done: { [td0]: core.done }, ...extra });
  box.addEventListener('click', async e => {
    const r = e.target.closest('[data-range]'); if (r) { range = +r.dataset.range; $$('[data-range]', box).forEach(b => b.setAttribute('aria-pressed', b === r)); if (core) { drawWeb(); drawInt(); } drawSoc(); return; }
    const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; drawSoc(); return; }
    const bb = e.target.closest('[data-by]'); if (bb) { by = bb.dataset.by; drawInt(); return; }
    const c = e.target.closest('.tk__c');
    if (c) {
      const li = c.closest('.tk'), k = li.dataset.k, on = !core.done[k];
      if (on) core.done[k] = core.work.find(w => w.k === k).t; else delete core.done[k];
      li.classList.toggle('is-done', on); c.setAttribute('aria-checked', on); stat();
      try { await saveConf(); } catch (er) { console.error(er); toast('완료 표시를 저장하지 못했습니다', 'bad'); }
      return;
    }
    const m = e.target.closest('[data-more]');
    if (m) { const open = m.getAttribute('aria-expanded') !== 'true', l = $(`#${m.dataset.more}`, box); l.classList.toggle('is-all', open); m.setAttribute('aria-expanded', open); m.firstChild.textContent = open ? '접기 ' : '펼쳐보기 '; m.lastElementChild.hidden = open; fitRows(); return; }
    if (e.target.closest('#hsd')) {
      const staleDays = core.T?.staleDays;
      const o = await formBox({ title: '장기 보유 기준', sub: '판매 가능 상태로 이 기간을 넘긴 차량을 확인이 필요한 사항에 표시합니다.', ok: '저장', data: { d: staleDays }, fields: [{ k: 'd', label: '기준 일수', type: 'num', unit: '일', req: 1, check: v => v < 7 || v > 365 ? '7일에서 365일 사이로 입력해 주세요.' : '' }] });
      if (o && await act(() => saveConf({ staleDays: Math.round(o.d) }), '기준을 저장했습니다')) go();
    }
  });
}
