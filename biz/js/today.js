// 오늘(Business HOME): 매일 무엇을 해야 매출이 오르는지 보여 주는 영업 대시보드.
// 모든 숫자는 기존 원본(차량·상담·고객·손익·이용 기록)에서 계산한다. 자료가 없으면 '미집계', 실제 0건은 0으로 구분한다.
// 집계는 PC 관리자와 같은 함수(tasks·loadBiz·aggregate·gaps·radarData)를 쓴다. 상단 지표 먼저, 이용 기록·매입 분석은 나중에 읽는다.
import { html, raw, set, $, toMs, man, num, toast } from '../../js/core/util.js';
import { fullName, LEAD_TYPES, STAGES } from '../../js/core/model.js';
import * as api from '../../admin/js/api.js';
import { list, listLeads, listEvents, loadBiz, addLead, today as todayKey } from '../../admin/js/data.js';
import { tasks } from '../../admin/js/today.js';
import { aggregate, hotOf } from '../../admin/js/interest-calc.js';
import { gaps } from '../../admin/js/demandcalc.js';
import { ic, ago, dayKey, sheet, busy } from './ui.js';
import { state, logout } from './app.js';
import { read, write } from '../../admin/js/suite.js';
import { guessRate, bumpRate, rateAge, RATE_STALE_DAYS } from '../../js/core/calc.js';

const DAY = 864e5, OPEN = l => !['done', 'lost'].includes(l.status);
export const visitDay = l => l.detail?.slotDate || l.detail?.visitDate || '';
const visitTime = l => l.detail?.slotTime || l.detail?.visitTime || '';
// 분석 기준 기본값(관리자가 HOME에서 바꿀 수 있다)
const OPP = { followDays: 3, wantPeople: 2, minEvents: 30 };
const CLICK = ['tel', 'kakao', 'consult', 'chat'];
const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
// 만원 단위 금액을 억 단위로 줄여 보인다
const eok = n => { n = Math.round(n); const e = Math.floor(Math.abs(n) / 1e4), r = Math.abs(n) % 1e4, s = n < 0 ? '-' : ''; return e ? `${s}${e}억${r ? ` ${num(r)}` : ''}` : `${s}${num(r)}`; };
const NA = html`<span class="dh-na">미집계</span>`;

// 상담 채팅 목록을 한 번만 읽는다(실시간 구독은 바로 끊는다)
async function chatsOnce() {
  const c = await import('../../js/core/chat.js');
  return new Promise(res => { let stop, got = null; c.watchAll(l => { got = l || []; res(got); stop?.(); }).then(s => { stop = s; if (got) s(); }).catch(() => res([])); });
}

export default async function (box, { me, alive }) {
  const errs = [], soft = (p, name, d = null) => p.catch(e => { console.error(e); errs.push(name); return d; });
  const vsP = api.listVehicles();
  const [vs, L, C, A, cost, cfg, homeTasks, strat, home, chats, biz] = await Promise.all([vsP, listLeads(), soft(list('customers'), '고객 관리'), soft(list('auctionListings'), '매입 후보'),
    read('homepageSettings', 'cost').catch(() => null), read('appSettings', 'bizHome').catch(() => null), read('appSettings', 'homeTasks').catch(() => null), read('appSettings', 'purchaseStrategy').catch(() => null),
    soft(api.getHome(), '홈페이지 설정'), me.owner ? chatsOnce() : [], soft(vsP.then(loadBiz), '손익 자료')]);
  if (!alive()) return;
  const G = cfg || {}, O = { ...OPP, ...G.opp }, staleDays = O.staleDays || homeTasks?.staleDays || strat?.targetDays || 60;
  const T = await tasks({ staleDays, data: [vs, L, C || [], A || []] });
  const t = todayKey(), mon = t.slice(0, 7), live = vs.filter(v => !v.isTest && !v.deletedAt);

  /* ---------- 오늘 할 일 ---------- */
  const newChat = chats.filter(c => c.ownerNew && c.status !== 'closed');
  const newSell = T.fresh.filter(l => l.type === 'sell'), fresh = T.fresh.filter(l => l.type !== 'sell');
  const visits = L.filter(l => OPEN(l) && visitDay(l) === t).sort((a, b) => visitTime(a).localeCompare(visitTime(b)));
  const follow = T.call.filter(x => !x.lead || !visits.includes(x.lead));
  const contractCars = live.filter(v => v.status === 'contract');
  const crm = id => `../admin/#/crm?id=${id}`;
  const late = d => d < t ? `${Math.round((+new Date(t) - +new Date(d)) / DAY)}일 지남` : '오늘';
  const todo = [
    ...newSell.map(l => { const d = l.detail || {}; return { ic: 'carf', hot: 1, t: `${l.name} · ${[d.model, d.year && `${d.year}년`].filter(Boolean).join(' ') || '차량'} ${d.kind === '대차' ? '대차' : '매입'} 문의`, r: ago(l.createdAt), href: `#/talk/l/${l.id}` }; }),
    ...newChat.map(c => ({ ic: 'talk', hot: 1, t: `${c.name || '고객'} 새 채팅`, r: ago(c.lastAt), href: `#/talk/c/${c.id}` })),
    ...fresh.filter(l => !visits.includes(l)).map(l => ({ ic: 'msg', hot: 1, t: `${l.name} ${LEAD_TYPES[l.type] || '문의'} 응답`, r: ago(l.createdAt), href: `#/talk/l/${l.id}` })),
    ...visits.map(l => ({ ic: 'cal', t: `${l.name} 방문${l.vehicleName ? ` · ${l.vehicleName}` : ''}`, r: visitTime(l) || '오늘', href: `#/talk/l/${l.id}` })),
    ...follow.map(x => ({ ic: 'phone', t: `${x.name} 후속 연락`, r: late(x.at), href: x.lead ? `#/talk/l/${x.lead.id}` : x.href.replace('#/crm?id=', '../admin/#/crm?id=') })),
    ...T.deal.map(c => ({ ic: 'doc', t: `${c.name} ${STAGES[c.stage]}`, r: c.nextAt || '', href: crm(c.id) })),
    ...contractCars.map(v => ({ ic: 'doc', t: `${fullName(v)} 계약 진행`, r: `${Math.floor((Date.now() - (toMs(v.statusAt) || toMs(v.createdAt))) / DAY)}일째`, href: `#/car/${v.id}` })),
  ];

  /* ---------- 이번 달 판매 실적: 확정 매출(판매 완료·최종 판매가)과 예상(계약 진행)을 나눈다 ---------- */
  const rows = biz?.rows || [], soldM = rows.filter(r => r.sold && r.month === mon);
  const rev = sum(soldM, r => r.sale), noSale = soldM.filter(r => r.sale == null).length;
  const profR = soldM.filter(r => r.profit != null), prof = sum(profR, r => r.profit), profMiss = soldM.length - profR.length;
  const expect = sum(contractCars, v => v.price), goal = +G.goals?.[mon] || 0, done = soldM.length, rate = goal ? Math.min(100, Math.round(done / goal * 100)) : 0;
  const selling = live.filter(v => v.status === 'available');
  const bell = newChat.length + newSell.length + fresh.length;

  // 판매 대수·매출·이익은 대표 계정만 본다. 개발자 계정은 같은 자리에 매물 현황을 보여 준다(금액 없음)
  const newM = live.filter(v => toMs(v.createdAt) && dayKey(v.createdAt) >= `${mon}-01`).length, pub = selling.filter(v => v.published).length;
  const stockCard = html`<section class="dh-sales" aria-label="이번 달 매물 현황">
        <div class="dh-sales__top"><span>${new Date().getMonth() + 1}월 매물 현황</span></div>
        <p class="dh-rev">${selling.length}<small>대 판매 중</small></p>
        <dl class="dh-sales__kv"><div><dt>이번 달 등록</dt><dd>${newM}<small>대</small></dd></div>
          <div><dt>홈페이지 공개</dt><dd>${pub}<small>대</small></dd></div>
          <div><dt>계약 진행</dt><dd>${contractCars.length}<small>대</small></dd></div></dl>
      </section>`;
  const d = new Date(), dateText = d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
  const K = [['msg', '새 문의', bell, newChat.length ? '#/talk' : '#/talk/leads/new'], ['cal', '오늘 방문', visits.length, '#/talk/leads/visit'], ['phone', '후속 연락', follow.length, '#/talk/leads'], ['carf', '판매 중', selling.length, '#/cars/live', 1]];
  const Q = [['shoot', '사진 촬영', '#/shoot'], ['plus', '차량 등록', '#/new'], ['userplus', '고객 등록', '', 'cust'], ['send', '차량 추천', '', 'rec']];

  set(box, html`<header class="bar bar--top dh-top"><span class="wordmark">PARTNERS<small>BUSINESS</small></span>
      <a class="bar__btn dh-bell" href="${K[0][3]}" aria-label="알림 ${bell}건">${ic('bell')}${bell ? html`<b>${bell > 9 ? '9+' : bell}</b>` : ''}</a>
      <button class="bar__btn" type="button" id="me" aria-label="계정">${ic('more')}</button></header>
    <section class="pad dh">
      <p class="dh-date">${dateText} <b>오늘의 영업</b></p>
      <div class="dh-main">
      ${me.owner ? html`<section class="dh-sales" aria-label="이번 달 판매 실적">
        <div class="dh-sales__top"><span>${d.getMonth() + 1}월 누적 매출</span>${noSale ? html`<em>판매가 미입력 ${noSale}대</em>` : ''}</div>
        <p class="dh-rev">${biz ? html`${eok(rev)}<small>만원</small>` : NA}</p>
        <dl class="dh-sales__kv"><div><dt>판매</dt><dd>${biz ? html`${done}<small>대</small>` : NA}</dd></div>
          <div><dt>차량 거래 이익</dt><dd>${!biz || (done && !profR.length) ? NA : html`${eok(prof)}<small>만원</small>`}${profMiss && profR.length ? html`<i>${profMiss}대 미집계</i>` : ''}</dd></div>
          <div><dt>달성률</dt><dd>${goal ? html`${rate}<small>%</small>` : html`<span class="dh-na">목표 없음</span>`}</dd></div></dl>
        ${goal ? html`<button class="dh-goal" type="button" data-goal aria-label="월 판매 목표 ${goal}대 중 ${done}대, 목표 수정">
            ${goal <= 12 ? html`<span class="dh-goal__cars">${Array.from({ length: goal }, (_, i) => html`<i class="${i < done ? 'on' : ''}">${ic('carf')}</i>`)}</span>` : ''}
            <span class="dh-prog"><i style="width:${rate}%"></i></span><small>목표 ${goal}대 중 ${done}대${done < goal ? ` · ${goal - done}대 남음` : ' · 달성'}</small></button>`
          : html`<button class="dh-goal dh-goal--set" type="button" data-goal>${ic('plus')} 월 판매 목표 설정</button>`}
        ${contractCars.length ? html`<p class="dh-expect">예상 · 계약 진행 ${contractCars.length}대 ${eok(expect)}만원 <small>(표시가 기준, 매출 미포함)</small></p>` : ''}
      </section>` : stockCard}
      <nav class="dh-kpis" aria-label="핵심 업무">${K.map(([i, l, n, h, calm]) => html`<a class="dh-kpi ${n && !calm ? 'is-hot' : ''}" href="${h}">${ic(i)}<b>${n}</b><span>${l}</span></a>`)}</nav>
      <nav class="dh-quick" aria-label="빠른 업무">${Q.map(([i, l, h, a]) => h ? html`<a href="${h}"><span>${ic(i)}</span>${l}</a>` : html`<button type="button" data-q="${a}"><span>${ic(i)}</span>${l}</button>`)}</nav>
      </div>
      <div class="dh-cols"><div class="dh-col">
        <section class="dh-sec"><h2 class="dh-h">오늘 할 일 ${todo.length ? html`<b>${todo.length}</b>` : ''}</h2>
          ${todo.length ? html`<ul class="dh-list">${todo.slice(0, 7).map(x => html`<li><a href="${x.href}" class="${x.hot ? 'is-hot' : ''}">${ic(x.ic)}<span>${x.t}</span><small>${x.r}</small></a></li>`)}${todo.length > 7 ? html`<li><a href="#/talk/leads" class="dh-more">외 ${todo.length - 7}건</a></li>` : ''}</ul>`
            : html`<p class="dh-ok">${ic('check')} 오늘 할 일 완료</p>`}</section>
        <section class="dh-sec"><h2 class="dh-h">영업 기회 <button class="dh-h__r" type="button" data-opt aria-label="분석 기준">${ic('tune')}</button></h2><div id="opp"><p class="dh-wait">분석 중…</p></div></section>
      </div><div class="dh-col">
        <section class="dh-sec"><h2 class="dh-h">고객 반응 <span class="dh-per" role="group" aria-label="기간" id="per">${[['today', '오늘'], ['7', '7일'], ['30', '30일']].map(([k, l]) => html`<button type="button" data-per="${k}" aria-pressed="${k === '7'}">${l}</button>`)}</span></h2><div id="react"><p class="dh-wait">불러오는 중…</p></div></section>
        <section class="dh-sec"><h2 class="dh-h">판매 차량 현황 ${me.owner ? html`<span class="dh-per" role="group" aria-label="판매 완료 기간" id="sper">${[['month', '이번 달'], ['7', '7일'], ['30', '30일']].map(([k, l]) => html`<button type="button" data-sper="${k}" aria-pressed="${k === 'month'}">${l}</button>`)}</span>` : ''}</h2><div id="stock"></div></section>
        <section class="dh-sec"><h2 class="dh-h">운영 점검 <button class="dh-h__r dh-rate" type="button" id="rate">금리 ${guessRate(cost || {})}%</button></h2><div id="ops"></div></section>
      </div></div>
    </section>`);
  state.unread = newChat.length;

  /* ---------- 판매 차량 현황 ---------- */
  const soldDay = r => r.f?.saleDate || (toMs(r.v.statusAt) ? dayKey(r.v.statusAt) : '');
  const stock = per => {
    const n = s => live.filter(v => v.status === s).length, [av, ct, pr] = ['available', 'contract', 'preparing'].map(n), all = av + ct + pr || 1;
    const cut = per === 'month' ? `${mon}-01` : dayKey(Date.now() - (+per - 1) * DAY);
    const sold = biz ? rows.filter(r => r.sold && soldDay(r) >= cut).length : live.filter(v => v.status === 'sold' && dayKey(v.statusAt) >= cut).length;
    const open = rows.filter(r => !r.sold), withBuy = open.filter(r => r.buy != null), inv = sum(withBuy, r => r.buy + r.cost);
    set($('#stock', box), html`<div class="dh-ratio" aria-hidden="true"><i class="a" style="flex:${av / all}"></i><i class="c" style="flex:${ct / all}"></i><i class="p" style="flex:${pr / all}"></i></div>
      <div class="dh-stats ${me.owner ? '' : 'dh-stats--2'}">
        <a href="#/cars/live"><i class="a"></i><span>판매 가능</span><b>${av}</b></a><a href="#/cars/contract"><i class="c"></i><span>계약 진행</span><b>${ct}</b></a>
        <a href="#/cars/preparing"><i class="p"></i><span>준비 중</span><b>${pr}</b></a>${me.owner ? html`<a href="#/cars/sold"><span>판매 완료</span><b>${sold}</b></a>` : ''}
        <a href="#/cars/old/${staleDays}" class="${T.old.length ? 'is-warn' : ''}"><span>장기 재고 <small>${staleDays}일+</small></span><b>${T.old.length}</b></a>
        ${me.owner ? html`<a href="../admin/#/vehicles/purchase"><span>총 재고 투입금</span><b>${!biz || (open.length && !withBuy.length) ? NA : html`${eok(inv)}<small>만원</small>`}</b>${biz && withBuy.length < open.length && withBuy.length ? html`<small class="dh-na">매입가 미입력 ${open.length - withBuy.length}대 제외</small>` : ''}</a>` : ''}
      </div>`);
  };
  stock('month');

  /* ---------- 운영 점검: 확인이 필요한 것만 ---------- */
  const info = live.filter(v => v.status !== 'sold').map(v => ({ v, w: [!(v.price > 0) && '가격', v.condition?.accident?.v === 'unknown' && '사고 이력', v.status === 'available' && !v.published && '비공개'].filter(Boolean) })).filter(x => x.w.length);
  const media = live.filter(v => v.status !== 'sold').map(v => ({ v, w: [(!v.cover || (v.photoCount || 0) < 8) && `사진 ${v.photoCount || 0}장`, v.ev?.soh == null && '배터리 진단'].filter(Boolean) })).filter(x => x.w.length);
  const carList = (title, arr) => () => sheet(html`<h2>${title}</h2><ul class="dh-list dh-list--sheet">${arr.map(x => html`<li><a href="#/car/${x.v.id}" data-close>${ic('carf')}<span>${fullName(x.v)}<small>${x.v.stockNo || ''}</small></span><small>${x.w.join(' · ')}</small></a></li>`)}</ul>`);
  const ops = () => {
    const age = rateAge(cost || {}), oldRate = age == null || age > RATE_STALE_DAYS;
    const I = [
      oldRate && { ic: 'pct', t: `할부 금리 연 ${guessRate(cost || {})}% 확인`, r: age == null ? '미검증' : `${age}일 전 확인`, act: 'rate' },
      info.length && { ic: 'doc', t: '차량 정보 누락', r: `${info.length}대`, fn: carList('차량 정보 누락', info) },
      media.length && { ic: 'shoot', t: '사진·진단 자료 누락', r: `${media.length}대`, fn: carList('사진·진단 자료 누락', media) },
      home && home.analytics !== true && { ic: 'plug', t: '이용 통계 꺼짐', r: '고객 반응 미집계', href: '../admin/#/settings/data' },
      home && home.formsOpen !== true && { ic: 'plug', t: '온라인 접수 꺼짐', r: '홈페이지 문의 불가', href: '../admin/#/settings/data' },
      errs.length && { ic: 'alert', t: '불러오지 못한 자료', r: errs.join(', '), act: 'reload' },
    ].filter(Boolean);
    set($('#ops', box), I.length ? html`<ul class="dh-list">${I.map((x, i) => html`<li>${x.href ? html`<a href="${x.href}" class="is-warn">${ic(x.ic)}<span>${x.t}</span><small>${x.r}</small></a>` : html`<button type="button" class="is-warn" data-op="${i}">${ic(x.ic)}<span>${x.t}</span><small>${x.r}</small></button>`}</li>`)}</ul>` : html`<p class="dh-ok">${ic('check')} 확인할 항목 없음</p>`);
    $('#ops', box).onclick = e => { const b = e.target.closest('[data-op]'); if (!b) return; const x = I[+b.dataset.op]; if (x.fn) x.fn(); else if (x.act === 'rate') rateSheet(cost || {}, reload); else reload(); };
  };
  ops();

  /* ---------- 버튼 ---------- */
  const reload = () => dispatchEvent(new HashChangeEvent('hashchange'));
  const saveCfg = async patch => { const { updatedAt, ...keep } = G; await write(['appSettings', 'bizHome'], { ...keep, ...patch }); };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'me') return account(me);
    if (b.id === 'rate') return rateSheet(cost || {}, reload);
    if ('goal' in b.dataset) return goalSheet(goal, mon, async n => { await saveCfg({ goals: { ...G.goals, [mon]: n } }); reload(); });
    if ('opt' in b.dataset) return optSheet(O, staleDays, async o => { await saveCfg({ opp: o }); reload(); });
    if (b.dataset.q === 'cust') return customerSheet();
    if (b.dataset.q === 'rec') return recSheet(selling.filter(v => v.published));
    if (b.dataset.sper) { $$p(box, '[data-sper]').forEach(x => x.setAttribute('aria-pressed', x === b)); return stock(b.dataset.sper); }
    if (b.dataset.per) { $$p(box, '[data-per]').forEach(x => x.setAttribute('aria-pressed', x === b)); return react(b.dataset.per); }
  });

  /* ---------- 나중에 읽는 것: 이용 기록(30일), 매입 후보 평가 ---------- */
  let events = null, evErr = false, react = () => {};
  const evOn = () => home?.analytics === true || (events && events.length > 0);
  try { events = await listEvents(30); } catch (e) { console.error(e); evErr = true; }
  if (!alive()) return;
  const active = (A || []).filter(a => !['excluded', 'bought', 'passed'].includes(a.state) && (!a.endAt || +new Date(a.endAt) > Date.now()));
  const radar = active.length ? await import('../../admin/js/radar.js').then(m => m.radarData()).catch(e => { console.error(e); errs.push('매입 분석'); return null; }) : null;
  if (!alive()) return;

  /* ---------- 고객 반응: 방문자(사람 수)와 조회수, 상담 클릭과 실제 문의를 나눈다 ---------- */
  react = per => {
    const sod = new Date(); sod.setHours(0, 0, 0, 0);
    const n = per === 'today' ? 24 : +per, size = per === 'today' ? 36e5 : DAY, start = per === 'today' ? +sod : +sod - (n - 1) * DAY;
    const idx = ms => Math.floor((ms - start) / size), E = (events || []).filter(e => toMs(e.at) >= start);
    const series = (arr, f, uniq) => { const b = Array.from({ length: n }, () => uniq ? new Set() : 0); arr.forEach(x => { const i = idx(f(x)); if (i >= 0 && i < n) uniq ? b[i].add(uniq(x)) : b[i]++; }); return uniq ? b.map(s => s.size) : b; };
    const who = e => e.vid || e.sid;
    const ev = (k, f, uniq) => ({ k, v: uniq ? new Set(E.filter(f).map(uniq)).size : E.filter(f).length, s: series(E.filter(f), e => toMs(e.at), uniq) });
    const web = L.filter(l => l.origin !== 'admin' && toMs(l.createdAt) >= start);
    const M = [ev('방문자', e => e.t === 'visit', who), ev('차량 조회', e => e.t === 'view'), ev('관심 등록', e => e.t === 'wish'), ev('공유', e => e.t === 'share'), ev('상담 클릭', e => CLICK.includes(e.t)),
      { k: '실제 문의', v: web.length, s: series(web, l => toMs(l.createdAt)), real: 1 }];
    const off = evErr || !evOn();
    set($('#react', box), html`<div class="dh-react">${M.map(m => html`<div class="dh-m"><span>${m.k}</span>${off && !m.real ? html`<b>${NA}</b>` : html`<b>${num(m.v)}</b>${spark(m.s)}`}</div>`)}</div>
      <p class="dh-note">${evErr ? '이용 기록을 불러오지 못했습니다' : off ? '이용 통계가 꺼져 있어 홈페이지 지표는 미집계' : '홈페이지 내부 기록 기준'} · GA4 미연동 · 실제 문의는 접수 기준</p>`);
  };
  react('7');

  /* ---------- 영업 기회: 근거가 있는 것만 규칙으로 뽑는다 ---------- */
  const stale = ms => Date.now() - ms > O.followDays * DAY;
  const lastC = c => Math.max(+c.stageAt || 0, toMs(c.updatedAt) || 0, toMs(c.createdAt) || 0);
  const fc = (C || []).filter(c => ['review', 'visit', 'seen', 'deal'].includes(c.stage) && !c.nextAt && stale(lastC(c)));
  const fl = L.filter(l => l.type !== 'sell' && OPEN(l) && l.status !== 'new' && !l.nextAt && !(visitDay(l) >= t) && stale(toMs(l.updatedAt) || toMs(l.createdAt)));
  const days = ms => `${Math.floor((Date.now() - ms) / DAY)}일 연락 없음`;
  const Ag = events ? aggregate(events) : new Map(), enough = !evErr && evOn() && (events?.length || 0) >= O.minEvents;
  const rising = enough ? live.filter(v => v.status !== 'sold' && hotOf(Ag.get(v.id)) === 'rising') : [];
  const wants = L.filter(l => l.type === 'want' && OPEN(l) && !T.want.some(x => x.w.id === l.id));
  const finds = (events || []).filter(e => e.t === 'find' && e.c && typeof e.c === 'object');
  const gap = enough ? gaps(finds, live).filter(g => g.buy && g.ppl >= O.wantPeople) : [];
  const good = (radar?.rows || []).filter(x => ['strong', 'buy'].includes(x.r.verdict) && active.some(a => a.id === x.x.id));
  const held = evErr ? '이용 기록 오류' : !evOn() ? '이용 통계 꺼짐' : `이용 기록 ${events.length}/${O.minEvents}건`;
  const OPS = [
    { ic: 'msg', t: '구매 검토 고객', act: '후속 상담', items: [...fc.map(c => ({ t: `${c.name} · ${STAGES[c.stage]}`, s: days(lastC(c)), href: crm(c.id) })), ...fl.map(l => ({ t: `${l.name} · ${LEAD_TYPES[l.type]}`, s: days(toMs(l.updatedAt) || toMs(l.createdAt)), href: `#/talk/l/${l.id}` }))] },
    { ic: 'trend', t: '관심 급증 차량', act: '판매 전략 검토', hold: !enough && held, items: rising.map(v => { const s = Ag.get(v.id); return { t: fullName(v), s: `7일 관심 +${s.wk[0]} (이전 ${s.wk[1]}) · 조회 ${s.view7}`, href: `#/car/${v.id}` }; }) },
    { ic: 'search', t: '미충족 희망 차량', act: '신규 매입 검토', items: [...wants.map(l => ({ t: `${l.name} · ${[l.detail?.model, l.detail?.budget && `${num(l.detail.budget)}만원`].filter(Boolean).join(' ') || '희망 매물'}`, s: '맞는 재고 없음', href: `#/talk/l/${l.id}` })), ...gap.map(g => ({ t: g.label, s: `희망 ${g.ppl}명 · 판매 중 ${g.stock}대 (익명 집계)`, href: '../admin/#/demand' }))] },
    { ic: 'clock', t: '장기 재고', act: '가격·사진·홍보 점검', items: T.old.map(v => { const s = Ag.get(v.id); return { t: fullName(v), s: [`${Math.floor((Date.now() - (toMs(v.statusAt) || toMs(v.createdAt))) / DAY)}일`, enough && `7일 조회 ${s?.view7 || 0}`, (v.photoCount || 0) < 8 && `사진 ${v.photoCount || 0}장`].filter(Boolean).join(' · '), href: `#/car/${v.id}` }; }) },
    { ic: 'coin', t: '수익성 높은 매입 후보', act: '매입 분석', items: good.map(x => ({ t: `${x.x.model} ${x.x.trim || ''} ${x.x.year || ''}`.replace(/\s+/g, ' '), s: `${x.r.score}점${x.r.profit?.low ? ` · 보수적 이익 ${eok(x.r.profit.low.profit)}만원` : ''}`, href: `../admin/#/radar?id=${x.x.id}` })) },
  ];
  const showO = OPS.filter(o => o.items.length), holdO = OPS.filter(o => o.hold && !o.items.length);
  set($('#opp', box), html`${showO.length ? html`<ul class="dh-list dh-opp">${showO.map(o => html`<li><button type="button" data-o="${OPS.indexOf(o)}">${ic(o.ic)}<span>${o.t}<small>${o.act}</small></span><b>${o.items.length}</b></button></li>`)}</ul>` : html`<p class="dh-ok">${ic('check')} 지금 근거가 있는 영업 기회 없음</p>`}
    ${holdO.length ? html`<p class="dh-note">분석 보류: ${holdO.map(o => `${o.t}(${o.hold})`).join(', ')}</p>` : ''}`);
  $('#opp', box).onclick = e => { const b = e.target.closest('[data-o]'); if (!b) return; const o = OPS[+b.dataset.o];
    sheet(html`<h2>${o.t}</h2><p class="muted">제안: ${o.act}</p><ul class="dh-list dh-list--sheet">${o.items.map(x => html`<li><a href="${x.href}" data-close>${ic(o.ic)}<span>${x.t}<small>${x.s}</small></span>${ic('chev')}</a></li>`)}</ul>`); };
  if (errs.length) ops();
}
const $$p = (box, s) => [...box.querySelectorAll(s)];

// 미니 라인차트(값 그대로, 꾸밈 없이)
function spark(a) {
  const max = Math.max(1, ...a), w = 72, h = 22, step = a.length > 1 ? w / (a.length - 1) : w;
  const pts = a.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - v / max * (h - 4)).toFixed(1)}`).join(' ');
  return raw(`<svg class="dh-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}"/></svg>`);
}

function account(me) {
  const s = sheet(html`<h2>${me.name || me.email}</h2><p class="muted">${me.email}${me.owner ? ' · 대표' : ''}</p>
    <div class="sheet__list"><a class="btn btn--block" href="../admin/">PC 관리자 열기</a><a class="btn btn--block" href="../" target="_blank" rel="noopener">고객 홈페이지 보기</a><button class="btn btn--block btn--bad" type="button" id="out">로그아웃</button></div>`);
  $('#out', s).onclick = () => { s.close(); logout(); };
}
// 월 판매 목표: 관리자가 직접 정한다. 비우면 목표 없음(임의 목표를 쓰지 않는다)
function goalSheet(cur, mon, done) {
  const s = sheet(html`<h2>${+mon.slice(5)}월 판매 목표</h2><p class="muted">판매 완료 대수 기준. 비우면 목표 없이 실적만 보입니다.</p>
    <label class="f"><span>목표 대수</span><input id="gv" type="number" inputmode="numeric" min="1" max="99" value="${cur || ''}"></label>
    <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-save>저장</button></div>`);
  $('[data-save]', s).onclick = e => busy(e.target, '저장 중…', async () => {
    const x = $('#gv', s).value.trim(), n = x === '' ? 0 : Math.round(+x);
    if (!(n >= 0 && n <= 99)) return toast('0~99대 사이로 입력해 주세요', 'bad');
    try { await done(n || null); toast('저장했습니다'); s.close(); } catch (err) { toast(api.errText(err), 'bad'); }
  });
}
// 영업 기회 분석 기준
function optSheet(O, staleDays, done) {
  const F = [['followDays', '후속 상담: 연락 없이 지난 일수', O.followDays, '일'], ['staleDays', '장기 재고: 판매 가능 상태로 지난 일수', staleDays, '일'], ['wantPeople', '미충족 희망: 같은 조건 최소 인원(익명 집계)', O.wantPeople, '명'], ['minEvents', '관심도 분석 최소 이용 기록(30일)', O.minEvents, '건']];
  const s = sheet(html`<h2>영업 기회 분석 기준</h2><p class="muted">기준을 넘는 실제 기록이 있을 때만 제안합니다. 관심 급증은 차량별 관심도와 같은 기준입니다.</p>
    ${F.map(([k, l, v, u]) => html`<label class="f"><span>${l}</span><span class="unit"><input data-k="${k}" type="number" inputmode="numeric" min="1" max="999" value="${v}"><i>${u}</i></span></label>`)}
    <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-save>저장</button></div>`);
  $('[data-save]', s).onclick = e => busy(e.target, '저장 중…', async () => {
    const o = {}; for (const i of s.querySelectorAll('[data-k]')) { const n = Math.round(+i.value); if (!(n >= 1 && n <= 999)) return toast('1~999 사이로 입력해 주세요', 'bad'); o[i.dataset.k] = n; }
    try { await done(o); toast('저장했습니다'); s.close(); } catch (err) { toast(api.errText(err), 'bad'); }
  });
}
// 고객 등록: PC 관리자와 같은 상담 접수(origin admin)로 남기고 상담 화면을 연다
function customerSheet() {
  const s = sheet(html`<h2>고객 등록</h2><p class="muted">전화·방문으로 만난 고객을 상담 목록에 남깁니다.</p>
    <form id="cf"><label class="f"><span>이름</span><input name="name" required maxlength="40" autocomplete="off"></label>
    <label class="f"><span>연락처</span><input name="phone" required inputmode="tel" autocomplete="off" placeholder="01012345678"></label>
    <label class="f"><span>구분</span><select name="type">${Object.entries(LEAD_TYPES).map(([k, l]) => html`<option value="${k}">${l}</option>`)}</select></label>
    <label class="f"><span>메모</span><textarea name="message" rows="2" maxlength="1000"></textarea></label>
    <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="submit">등록</button></div></form>`);
  $('#cf', s).onsubmit = e => { e.preventDefault(); const f = e.target, phone = f.phone.value.replace(/\D/g, '');
    if (phone.length < 9 || phone.length > 12) return toast('연락처를 확인해 주세요', 'bad');
    busy($('[type=submit]', f), '등록 중…', async () => { try { const id = await addLead({ type: f.type.value, name: f.name.value.trim(), phone, message: f.message.value.trim(), status: 'talk', channel: '직접 등록', detail: {} }); toast('등록했습니다'); s.close(); location.hash = `#/talk/l/${id}`; } catch (err) { toast(api.errText(err), 'bad'); } }); };
}
// 차량 추천: 공개 중인 판매 차량을 골라 고객에게 링크를 보낸다(차량 화면의 링크 보내기와 같은 기능)
function recSheet(cars) {
  const s = sheet(html`<h2>차량 추천</h2><p class="muted">고객에게 보낼 차량을 고르세요. 공개 중인 판매 차량만 보입니다.</p>
    ${cars.length ? html`<ul class="dh-list dh-list--sheet">${cars.map(v => html`<li><button type="button" data-id="${v.id}">${ic('carf')}<span>${fullName(v)}<small>${man(v.price)}${v.ev?.soh != null ? ` · SOH ${v.ev.soh}%` : ''}</small></span>${ic('send')}</button></li>`)}</ul>` : html`<p class="dh-ok">공개 중인 판매 차량이 없습니다</p>`}`);
  s.onclick = async e => { const b = e.target.closest('[data-id]'); if (!b) return; const { shareCar } = await import('./cars.js'); await shareCar(cars.find(v => v.id === b.dataset.id)); };
}

// 할부 금리: 캐피탈사 안내가 바뀌었을 때 숫자 하나만 고치거나, 그대로면 '맞음'으로 확인일만 남긴다
function rateSheet(D, done) {
  const age = rateAge(D);
  const s = sheet(html`<h2>할부 금리</h2><p class="muted">거래 캐피탈사 기준 금리. 고객 화면에는 ‘예상’으로만 보입니다. ${age == null ? '아직 확인한 기록이 없습니다(미검증).' : `${age}일 전 확인.`}</p>
    <label class="f"><span>연 금리(%)</span><input id="rv" inputmode="decimal" value="${guessRate(D)}"></label>
    <div class="sheet__btns"><button class="btn" type="button" data-same>그대로 맞음</button><button class="btn btn--main" type="button" data-save>저장</button></div>`);
  const { updatedAt, ...keep } = D, day = todayKey();
  const save = async rate => { if (!api.currentUser()?.owner) return toast('대표 계정만 바꿀 수 있습니다', 'bad'); if (!(rate >= 0 && rate <= 30)) return toast('0~30% 사이로 입력해 주세요', 'bad'); try { await write(['homepageSettings', 'cost'], bumpRate(keep, rate, day)); toast('저장했습니다'); s.close(); done(); } catch (e) { toast(api.errText(e), 'bad'); } };
  $('[data-same]', s).onclick = () => save(guessRate(D));
  $('[data-save]', s).onclick = () => { const x = $('#rv', s).value.trim(); save(x === '' ? NaN : +x); };
}
