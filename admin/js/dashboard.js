// HOME: 사업 대시보드와 오늘의 업무를 한 화면에 모은다. 모든 숫자는 각 메뉴의 원본 데이터에서 계산하며, 자료가 없으면 빈 상태로 둔다
import { $, $$, html, set, man, dateText, toMs, toast, copyText } from '../../js/core/util.js';
import { STATUS, LEAD_TYPES, fullName, publishProblems, isArrival, isListed } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { hydrate, modal } from './ui.js';
import * as S from './suite.js';
import { tasks, detailBlocks, bindLeads } from './today.js';
import { publicLink } from './vehicles.js';
import { loadBiz, listLeads, listEvents, list, months, today, dayOf, median, count } from './data.js';
import { kpis, columns, hbars, empty, sec, won, formBox, act, go } from './kit.js';
import { track, order } from './guide.js';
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
const line = (v, sub, href = `#/vehicles/${v.id}`) => html`<li><a href="${href}">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : html`<i class="noimg"></i>`}<span><b>${fullName(v)}</b><small>${v.stockNo}</small></span><em>${sub}</em></a></li>`;
// 확인할 것이 있을 때만 건수를 강조한다
const block = (title, items, none, n = 0) => html`<section class="dash"><h2>${title}${n ? html` <span class="tag tag--new">${n}건</span>` : ''}</h2>${items.length ? html`<ul class="lines">${items}</ul>` : html`<p class="muted">${none}</p>`}</section>`;
const monthOf = t => { const d = new Date(toMs(t)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

export default async function (box, { alive = () => true } = {}) {
  const soft = p => p.catch(e => { console.error(e); return null; });
  // 장기 미판매 기준: HOME에서 정한 값, 없으면 매입 전략의 목표 판매 기간, 둘 다 없으면 기존 기준(60일)
  const confP = Promise.all([S.read('appSettings', 'homeTasks').catch(() => null), S.read('appSettings', 'purchaseStrategy').catch(() => null)]);
  const [[homeConf, strategy], tasksRes, biz, dealer, featured, leads, events, market, home] = await Promise.all([confP, soft(confP.then(([c, st]) => tasks({ staleDays: c?.staleDays || st?.targetDays || 60 }))), loadBiz(), api.getDealer(), api.listFeatured(), soft(listLeads()), soft(listEvents(30)), soft(list('marketListings')), api.getHome()]);
  const all = biz.vehicles, vs = all.filter(v => !v.deletedAt), real = vs.filter(v => !v.isTest), n = f => real.filter(f).length, tests = vs.length - real.length;
  const L = leads || [], isNew = t => L.filter(l => l.type === t && l.status === 'new').length, td = today();
  const visits = L.filter(l => l.type === 'visit' && ['new', 'confirm'].includes(l.status) && (l.detail?.visitDate || '') >= td).sort((a, b) => a.detail.visitDate.localeCompare(b.detail.visitDate));
  const ms = months(12), cur = ms.at(-1), soldRows = biz.rows.filter(r => r.sold && r.month);
  const K = [['전체 등록', 'all', real.length], ['판매 준비 중', 'preparing', n(v => v.status === 'preparing')], ['판매 가능', 'available', n(v => v.status === 'available')], ['계약 진행', 'contract', n(v => v.status === 'contract')], ['판매 완료', 'sold', n(v => v.status === 'sold')], ['홈페이지 공개', 'public', n(v => v.published)]];

  /* 오늘 할 일 */
  const lack = real.filter(v => v.status !== 'sold' && !v.published).map(v => [v, publishProblems({ ...v, status: v.status === 'preparing' ? 'available' : v.status }, dealer, null, { plate: v.legal.showPlate ? v.legal.plate : '' })]).filter(x => x[1].length);
  const checks = real.map(v => [v, statusChecks(v)]).filter(x => x[1]);
  const noSale = biz.rows.filter(r => r.sold && r.sale == null), noBuy = biz.rows.filter(r => !r.sold && r.buy == null);
  const todo = [
    ...Object.keys(LEAD_TYPES).filter(isNew).map(t => [`신규 ${LEAD_TYPES[t]} ${isNew(t)}건`, '연락이 필요합니다', `customers/${t}`]),
    ...visits.filter(l => l.detail.visitDate === td).map(l => [`오늘 방문: ${who(l)}`, l.detail.visitTime || '', 'customers/visit']),
    ...L.filter(l => l.nextAt && l.nextAt <= td && !['done', 'lost'].includes(l.status)).map(l => [`연락 예정: ${who(l)}`, `${LEAD_TYPES[l.type]}, ${l.nextAt}`, `customers/${l.type}`]),
    ...(noSale.length ? [[`최종 판매가 미입력 ${noSale.length}대`, '매출에 반영되지 않았습니다', 'vehicles/sales']] : []),
    ...(noBuy.length ? [[`매입가 미입력 ${noBuy.length}대`, '예상 수익을 계산할 수 없습니다', 'vehicles/purchase']] : []),
  ];
  /* 확인이 필요한 업무: 공개에 꼭 필요한 업체 정보 */
  const D = dealer || {}, must = [[D.phone || D.kakao, '상담 전화번호 또는 카카오톡', 'settings/channels'], [D.name, '담당 딜러 이름', 'site/about'], [D.employeeNo, '종사원증 번호', 'settings/company'], [D.company, '소속 매매상사', 'settings/company'], [D.companyAddress, '매매상사 주소', 'settings/company'], [D.companyPhone, '매매상사 전화번호', 'settings/company']].filter(x => !x[0]);
  const more = (n, href) => n > 5 ? html`<li><a class="muted" href="${href}">외 ${n - 5}건 보기</a></li>` : '';
  const feat = featured.map(f => [f, vs.find(v => v.id === f.id)]).filter(x => x[1]);
  /* 판매 시작 순서: 모두 끝나면 나오지 않는다 */
  const first = real.find(v => !v.published && v.status !== 'sold'), go = (h, t) => html`<a class="btn btn--main" href="#/${h}">${t}</a>`;
  const start = order([
    { label: '업체 정보 입력', done: !must.length, sub: must.length ? `${must.map(m => m[1]).join(', ')}` : '입력했습니다', body: go('dealer', '딜러 정보 입력') },
    { label: '차량 등록', done: real.length > 0, sub: real.length ? `${real.length}대 등록` : '기본 정보와 사진을 등록합니다', body: go('vehicles/new', '신규 차량 등록') },
    { label: '홈페이지 공개', done: real.some(v => v.published || v.status === 'sold'), sub: '부족한 항목을 채우고 공개를 켭니다', body: go(first ? `vehicles/${first.id}` : 'vehicles', '공개 준비하기') },
    { label: 'HOME 추천 지정', done: feat.length > 0, sub: 'HOME 첫 화면에 보일 차량을 고릅니다', body: go('featured', '추천 차량 고르기') },
    { label: '온라인 접수 켜기', done: home.formsOpen === true, sub: '상담과 예약을 홈페이지에서 받습니다', body: go('settings/data', '데이터 연동 설정') },
  ]).map(s => s.state === 'now' ? s : { ...s, body: '' });
  const startBox = start.some(s => !s.done) ? html`<section class="sec startbox"><div class="sec__h"><h2>판매 시작 순서</h2><span class="muted">${start.length}단계 중 ${start.filter(s => s.done).length}단계 완료</span></div>${track(start, '판매 시작 순서')}</section>` : '';
  /* 월별 */
  const cnt = ms.map(m => [m, soldRows.filter(r => r.month === m).length]), rev = ms.map(m => [m, soldRows.filter(r => r.month === m).reduce((s, r) => s + (r.sale || 0), 0)]);
  const etc = m => biz.expenses.filter(e => !e.vehicleId && (e.date || '').startsWith(m)).reduce((s, e) => s + (+e.amount || 0), 0);
  const prof = ms.map(m => [m, soldRows.filter(r => r.month === m && r.profit != null).reduce((s, r) => s + r.profit, 0) - etc(m)]);
  const hasRev = soldRows.some(r => r.sale != null), hasProf = soldRows.some(r => r.profit != null);
  /* 수요: 희망 매물과 조건 검색을 따로 센다 */
  const wants = count(L.filter(l => l.type === 'want'), l => l.detail?.model), searches = count((events || []).filter(e => e.t === 'search'), e => e.q?.model);
  /* 시장: 같은 구분끼리 두 달의 중앙값을 비교 */
  const mk = market || [], moves = [];
  for (const kind of ['deal', 'ask']) for (const [model] of count(mk.filter(x => x.kind === kind), x => x.model)) {
    const [a, b] = [ms.at(-2), cur].map(m => mk.filter(x => x.kind === kind && x.model === model && (x.date || '').startsWith(m) && x.price > 0).map(x => x.price));
    if (a.length >= 3 && b.length >= 3) { const d = (median(b) - median(a)) / median(a) * 100; moves.push([`${model} (${kind === 'deal' ? '실거래' : '호가'})`, `${d > 0 ? '+' : ''}${d.toFixed(1)}%, 중앙값 ${won(median(b))}`]); }
  }
  const by = k => [...real].sort((a, b) => toMs(b[k]) - toMs(a[k])).slice(0, 5);
  const none = (t, x) => empty('데이터 수집 전', t, x);

  /* ---------- 통합 HOME ---------- */
  const T = tasksRes, conf = homeConf || {}, td0 = td;
  const staleDays = T?.staleDays, staleFrom = conf.staleDays ? 'HOME에서 정한 기준' : strategy?.targetDays ? '매입 전략의 목표 판매 기간' : '기본 기준';
  const slotDay = l => l.detail?.slotDate || l.detail?.visitDate || '';
  const booked = L.filter(l => l.type === 'visit' && ['new', 'confirm'].includes(l.status) && slotDay(l) >= td0), bookedToday = booked.filter(l => slotDay(l) === td0);
  const newAll = L.filter(l => l.status === 'new'), selling = real.filter(v => v.status === 'available'), soldNow = cnt.at(-1)[1];
  const leadHref = newAll.length ? `#/customers/${newAll[0].type}` : '#/crm';
  const top = [
    ['판매 중인 차량', selling.length, '#/vehicles?f=available&real=1', `홈페이지 공개 ${selling.filter(v => v.published).length}대`],
    ['신규 고객 문의', newAll.length, leadHref, newAll.length ? `오늘 접수 ${newAll.filter(l => toMs(l.createdAt) && dayOf(toMs(l.createdAt)) === td0).length}건` : '응답할 문의 없음'],
    ['오늘의 상담 예약', bookedToday.length, '#/booking', `앞으로 예정 ${booked.length - bookedToday.length}건`],
    api.isBoss() ? ['이번 달 판매 차량', soldNow, '#/finance', hasRev ? `매출 ${won(rev.at(-1)[1])}` : '판매가 입력 전']
      : ['계약 진행 차량', real.filter(v => v.status === 'contract').length, '#/vehicles?f=contract&real=1', `준비 중 ${real.filter(v => v.status === 'preparing').length}대`],
  ];
  /* 오늘 처리할 업무: 실제 접수와 기록에서 뽑고, 완료 표시는 날짜별로 저장한다 */
  const tm = a => new Date(a.endAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  const work = [], seen = new Set(), add = x => { if (!seen.has(x.k)) { seen.add(x.k); work.push(x); } };
  if (T) {
    T.visit.forEach(l => add({ k: `lead:${l.id}`, t: `${l.detail.slotTime || ''} ${who(l)} 방문 맞이`.trim(), s: l.vehicleName || '방문 예약', lead: l.id }));
    T.fresh.forEach(l => add({ k: `lead:${l.id}`, t: `${who(l)} 문의 응답`, s: LEAD_TYPES[l.type], lead: l.id }));
    T.call.forEach(x => add({ k: x.lead ? `lead:${x.lead.id}` : `call:${x.href}`, t: `${x.name} 연락`, s: `${x.kind}, ${x.at === td0 ? '오늘' : `${x.at} 예정분`}`, lead: x.lead?.id, href: x.href }));
    T.auction.forEach(a => add({ k: `auc:${a.id}`, t: `${a.model} ${a.trim || ''} 매입 검토`.replace(/\s+/g, ' '), s: `오늘 ${tm(a)} 마감`, href: `#/radar?id=${a.id}` }));
  }
  if (noSale.length) add({ k: 'nosale', t: `최종 판매가 입력 ${noSale.length}대`, s: '매출에 반영되지 않았습니다', href: '#/vehicles/sales' });
  if (noBuy.length) add({ k: 'nobuy', t: `매입가 입력 ${noBuy.length}대`, s: '예상 수익을 계산할 수 없습니다', href: '#/vehicles/purchase' });
  const done = { ...(conf.done?.[td0] || {}) };
  // 처리하고 나서 목록에서 빠진 업무도 오늘 한 일로 남긴다
  for (const [k, t] of Object.entries(done)) if (!seen.has(k)) work.push({ k, t, s: '처리 완료', gone: true });
  const workRow = x => html`<li class="tk ${done[x.k] ? 'is-done' : ''}" data-k="${x.k}"><button class="tk__c" type="button" role="checkbox" aria-checked="${!!done[x.k]}" aria-label="${x.t} 완료" ${x.gone ? html`disabled` : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>
    ${x.lead ? html`<button class="tk__b" type="button" data-lead="${x.lead}"><b>${x.t}</b><small>${x.s}</small></button>` : x.href ? html`<a class="tk__b" href="${x.href}"><b>${x.t}</b><small>${x.s}</small></a>` : html`<span class="tk__b"><b>${x.t}</b><small>${x.s}</small></span>`}</li>`;
  /* 확인이 필요한 사항: 놓치면 매출이나 신뢰에 영향을 주는 순서 */
  const alerts = T ? [
    [3, '미응답 고객 문의', '빨리 답할수록 상담으로 이어집니다', T.fresh.length, leadHref],
    [3, '연락 예정인 고객', '약속한 연락 시점이 되었습니다', T.call.length, '#/crm'],
    [3, '오늘 상담·방문 예약', '방문 전에 차량 준비를 확인하세요', bookedToday.length, '#/booking'],
    [2, '마감 임박 매입 기회', '24시간 안에 마감되는 후보', T.auction.length, '#/radar/closing'],
    [2, '장기 미판매 차량', `${staleDays}일 넘게 판매 중`, T.old.length, '#/vehicles/perf'],
    [2, '계약·출고 예정', '서류와 출고 일정을 확인하세요', T.deal.length, '#/crm'],
    [2, '필수 업체 정보 누락', '입력해야 차량을 공개할 수 있습니다', must.length, `#/${must[0]?.[2] || 'dealer'}`],
    [2, '다가오는 방문 예약', '내일 이후 예정', booked.length - bookedToday.length, '#/booking'],
    [1, '희망 조건과 맞는 매물', '희망 고객에게 안내할 수 있습니다', T.want.length, '#/customers/want'],
    [1, '공개 정보가 부족한 차량', '채우면 홈페이지에 올릴 수 있습니다', lack.length, '#/vehicles?f=private&real=1'],
    [1, '판매 상태 확인', '오래 머문 상태를 점검하세요', checks.length, '#/vehicles?real=1'],
    [1, '2주 넘게 진행이 없는 고객', '다음 연락을 정해 두세요', T.stale.length, '#/crm'],
  ].filter(a => a[3] > 0) : [];
  const alertRow = ([lv, t, s, n, h]) => html`<li><a class="al al--${lv}" href="${h}"><i aria-hidden="true"></i><span><b>${t}</b><small>${s}</small></span><em>${n}<small>건</small></em></a></li>`;
  const quick = [['차량 등록', '#/vehicles/new', 'M3 15l2-6h14l2 6v4H3zM7 19v2M17 19v2M12 3v4M10 5h4'], ['고객 등록', '#/crm?new=1', 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21c0-4 3-6 7-6M18 14v6M15 17h6'], ['상담 예약', '#/booking?new=1', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15h2'], ['매물 공유', '', 'M16 6l-4-3-4 3M12 3v12M6 11H4v9h16v-9h-2']];
  const ico = d => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const open = k => { try { return localStorage.getItem(`partners-home-${k}`) === '1'; } catch { return false; } };

  // v4.94 PC 한 화면: 업무·확인 사항 두 칸이 남은 높이를 채운다(아래 접는 칸을 열면 길이만큼 내려간다)
  box.classList.add('fit');
  set(box, html`<div class="hm">
    <div class="hm__head"><h1>HOME</h1><p>${new Date().toLocaleDateString('ko-KR', { dateStyle: 'full' })}</p></div>
    <nav class="hm__kpi" aria-label="핵심 사업 지표">${top.map(([l, v, h, s]) => html`<a href="${h}"><span>${l}</span><b>${v}</b><small>${s}</small></a>`)}</nav>
    ${leads ? '' : html`<p class="note">상담 자료를 읽지 못했습니다. 새 보안 규칙이 서버에 배포되었는지 확인해 주세요.</p>`}
    <div class="hm__pair">
      <section class="hm__box hm__work" aria-labelledby="hwT"><div class="hm__bh"><h2 id="hwT">오늘의 업무</h2><p class="hm__stat" id="hwS"></p></div>
        <div class="hm__bar" role="progressbar" aria-labelledby="hwT" aria-valuemin="0" aria-valuemax="100"><i id="hwB"></i></div>
        ${T ? work.length ? html`<ul class="tks" id="hwL">${work.map(workRow)}</ul>` : html`<p class="hm__none">오늘 처리할 업무가 없습니다. 새 문의와 예약이 들어오면 여기에 나옵니다.</p>` : html`<p class="hm__none">업무 자료를 읽지 못했습니다.</p>`}
        <p class="hm__done" id="hwD" hidden>오늘 업무를 모두 마쳤습니다</p></section>
      <section class="hm__box hm__alert" aria-labelledby="haT"><div class="hm__bh"><h2 id="haT">확인이 필요한 사항</h2>${alerts.length ? html`<p class="hm__stat">${alerts.length}가지</p>` : ''}</div>
        ${alerts.length ? html`<ul class="als">${alerts.sort((a, b) => b[0] - a[0]).map(alertRow)}</ul>` : html`<p class="hm__none">${T ? '지금 확인할 사항이 없습니다.' : '자료를 읽지 못했습니다.'}</p>`}
        ${T ? html`<p class="hm__rule">장기 미판매 기준 ${staleDays}일 (${staleFrom}) <button class="link" type="button" id="hsd">바꾸기</button></p>` : ''}</section>
    </div>
    <section class="hm__quick" aria-label="빠른 업무 실행">${quick.map(([l, h, d]) => h ? html`<a href="${h}">${ico(d)}<span>${l}</span></a>` : html`<button type="button" id="hshare">${ico(d)}<span>${l}</span></button>`)}</section>
    ${startBox}
    <details class="hm__more" data-more="work" ${open('work') ? html`open` : ''}><summary>업무 상세</summary>${T ? detailBlocks(T) : ''}</details>
    <details class="hm__more" data-more="biz" ${open('biz') ? html`open` : ''}><summary>사업 현황</summary>
    <nav class="kpi" aria-label="차량 현황">${K.map(([l, k, c]) => html`<a href="#/vehicles?f=${k}&real=1"><span>${l}</span><b>${c}</b></a>`)}</nav>
    ${kpis([['신규 구매 상담', isNew('buy'), '#/customers/buy'], ['신규 매입 상담', isNew('sell'), '#/customers/sell'], ['예정된 방문', visits.length, '#/customers/visit'], ['신규 입고 표시', n(isArrival), '#/featured'], ...(api.isBoss() ? [['이번 달 판매', cnt.at(-1)[1], '#/finance'], ['이번 달 매출', hasRev ? won(rev.at(-1)[1]) : '-', '#/finance', hasRev ? '' : '판매가 입력 전']] : [])])}
    ${tests ? html`<p class="muted">테스트 차량 ${tests}대는 집계에서 제외했습니다.</p>` : ''}
    <h3 class="area">확인이 필요한 업무</h3>
    <div class="dashes dashes--3">
      ${block('공개에 필요한 정보가 부족한 차량', lack.length ? [...lack.slice(0, 5).map(([v, p]) => line(v, html`${p.length}개 부족`)), more(lack.length, '#/vehicles?f=private&real=1')] : [], '부족한 차량이 없습니다', lack.length)}
      ${block('판매 상태 확인이 필요한 차량', checks.length ? [...checks.slice(0, 5).map(([v, t]) => line(v, t)), more(checks.length, '#/vehicles?real=1')] : [], '확인할 차량이 없습니다', checks.length)}
      ${block('필수 정보 누락', must.map(([, l, h]) => html`<li><a href="#/${h}"><span><b>${l}</b><small>등록해야 차량을 공개할 수 있습니다</small></span><em>입력</em></a></li>`), '상담 연락처와 업체 정보가 모두 등록되어 있습니다', must.length)}
    </div>
    <h3 class="area">최근 활동 및 홈페이지 운영</h3>
    <div class="dashes dashes--3">
      ${block('최근 등록 차량', by('createdAt').map(v => line(v, html`<span class="st st--${v.status}">${STATUS[v.status]}</span>`)), '등록된 차량이 없습니다')}
      ${block('최근 수정 차량', by('updatedAt').map(v => line(v, html`${man(v.price)}<small>${dateText(v.updatedAt)}</small>`)), '수정한 차량이 없습니다')}
      ${block('HOME 추천 차량', feat.slice(0, 5).map(([f, v]) => line(v, f.active ? html`<span class="good">노출 중</span>` : '노출 안 됨', '#/featured')), '추천 차량이 없습니다')}
    </div>
    <h3 class="area">업무와 실적</h3>
    <div class="cols">
      ${sec('오늘 확인할 업무', todo.length ? html`<ul class="todo">${todo.slice(0, 9).map(([a, b, h]) => html`<li><a href="#/${h}"><b>${a}</b><span>${b}</span></a></li>`)}</ul>${todo.length > 9 ? html`<p class="muted">외 ${todo.length - 9}건</p>` : ''}` : empty('확인할 업무가 없습니다'))}
      ${api.isBoss() ? html`${sec('월별 판매량', soldRows.length ? columns(cnt, { fmt: v => `${v}대`, label: '월별 판매량' }) : none('판매 완료 차량이 생기면 표시합니다.'), html`<a class="link muted" href="#/finance">매출 현황</a>`)}
      ${sec('월별 매출 (만원)', hasRev ? columns(rev, { fmt: won, label: '월별 매출' }) : none('판매 관리에서 최종 판매가를 입력하면 표시합니다.', html`<a class="btn" href="#/vehicles/sales">판매 관리</a>`))}
      ${sec('월별 확정 수익 (만원)', hasProf ? html`${columns(prof, { fmt: won, label: '월별 확정 수익' })}<p class="muted">판매가에서 매입가, 차량 비용, 공통 비용을 뺀 세전 금액</p>` : none('매입가와 판매가를 모두 입력하면 표시합니다.', html`<a class="btn" href="#/vehicles/purchase">매입 관리</a>`))}` : ''}
      ${sec('주요 고객 수요', wants.length || searches.length ? html`${wants.length ? html`<p class="muted">희망 매물 등록</p>${hbars(wants.slice(0, 5), { fmt: v => `${v}건` })}` : ''}${searches.length ? html`<p class="muted" style="margin-top:10px">최근 30일 모델 검색</p>${hbars(searches.slice(0, 5), { fmt: v => `${v}회` })}` : ''}` : none(home.analytics ? '고객이 검색하거나 희망 매물을 등록하면 표시합니다.' : '이용 통계 수집이 꺼져 있습니다.', home.analytics ? '' : html`<a class="btn" href="#/settings/data">데이터 연동 설정</a>`), html`<a class="link muted" href="#/demand/models">모델별 수요</a>`)}
      ${sec('주요 시장 변화', moves.length ? html`<ul class="todo">${moves.slice(0, 6).map(([a, b]) => html`<li><a href="#/market/trend"><b>${a}</b><span>${b}</span></a></li>`)}</ul><p class="muted">지난달 대비, 직접 입력한 시장 자료 기준</p>` : none('두 달 연속 모델별 자료가 3건 이상 쌓이면 변화를 표시합니다.', html`<a class="btn" href="#/market">시장 매물 입력</a>`))}
    </div></details></div>`);
  hydrate(box);
  if (T) bindLeads(box, T, alive);
  // 완료 개수와 진행률
  const stat = () => {
    const rows = $$('.tk', box), d = rows.filter(x => x.classList.contains('is-done')).length, p = rows.length ? Math.round(d / rows.length * 100) : 0;
    $('#hwS', box).textContent = rows.length ? `${rows.length}건 중 ${d}건 완료, ${p}%` : '';
    $('#hwB', box).style.width = `${p}%`; $('.hm__bar', box).setAttribute('aria-valuenow', p);
    $('#hwD', box).hidden = !(rows.length && d === rows.length);
  };
  stat();
  // 완료 표시는 오늘 날짜만 남긴다(지난 날짜는 저장할 때 지워진다)
  const saveConf = (extra = {}) => S.write(['appSettings', 'homeTasks'], { ...(conf.staleDays ? { staleDays: conf.staleDays } : {}), done: { [td0]: done }, ...extra });
  box.addEventListener('click', async e => {
    const c = e.target.closest('.tk__c');
    if (c) {
      const li = c.closest('.tk'), k = li.dataset.k, on = !done[k];
      if (on) done[k] = work.find(w => w.k === k).t; else delete done[k];
      li.classList.toggle('is-done', on); c.setAttribute('aria-checked', on); stat();
      try { await saveConf(); } catch (er) { console.error(er); toast('완료 표시를 저장하지 못했습니다', 'bad'); }
      return;
    }
    if (e.target.closest('#hshare')) return shareBox(real);
    if (e.target.closest('#hsd')) {
      const o = await formBox({ title: '장기 미판매 기준', sub: '판매 가능 상태로 이 기간을 넘긴 차량을 확인이 필요한 사항에 표시합니다.', ok: '저장', data: { d: staleDays }, fields: [{ k: 'd', label: '기준 일수', type: 'num', unit: '일', req: 1, check: v => v < 7 || v > 365 ? '7일에서 365일 사이로 입력해 주세요.' : '' }] });
      if (o && await act(() => saveConf({ staleDays: Math.round(o.d) }), '기준을 저장했습니다')) go();
    }
  });
  $$('details[data-more]', box).forEach(d => d.addEventListener('toggle', () => { try { localStorage.setItem(`partners-home-${d.dataset.more}`, d.open ? '1' : '0'); } catch {} }));
}
// 매물 공유: 공개된 판매 차량의 고객용 링크를 보낸다
function shareBox(cars) {
  const L = cars.filter(isListed), canShare = !!navigator.share;
  const d = modal(html`<div class="modal__in"><h2>매물 공유</h2><p class="muted">홈페이지에 공개된 판매 차량만 나옵니다.</p>
    ${L.length ? html`<ul class="shl">${L.map(v => html`<li><span><b>${fullName(v)}</b><small>${v.stockNo} · ${man(v.price)}</small></span><span class="shl__b">${canShare ? html`<button class="btn" type="button" data-sh="${v.id}">공유</button>` : ''}<button class="btn" type="button" data-cp="${v.id}">링크 복사</button></span></li>`)}</ul>`
      : empty('공유할 수 있는 차량이 없습니다', '차량을 판매 가능으로 바꾸고 홈페이지에 공개하면 여기에 나옵니다.')}
    <div class="modal__btns"><a class="btn" href="#/proposals?new=1" data-close>여러 대 묶어 추천하기</a><button class="btn btn--main" type="button" data-close>닫기</button></div></div>`, 'modal--form');
  d.addEventListener('click', async e => {
    const b = e.target.closest('[data-cp],[data-sh]'); if (!b) return;
    const v = L.find(x => x.id === (b.dataset.cp || b.dataset.sh)), url = publicLink(v.id);
    if (b.dataset.sh) { try { await navigator.share({ title: fullName(v), url }); } catch {} return; }
    toast(await copyText(url) ? '고객용 링크를 복사했습니다' : url);
  });
}
