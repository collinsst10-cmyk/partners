// HOME: 사업 대시보드와 오늘의 업무를 한 화면에 모은다. 모든 숫자는 각 메뉴의 원본 데이터에서 계산하며, 자료가 없으면 빈 상태로 둔다
import { $, $$, html, set, toMs, toast, copyText } from '../../js/core/util.js';
import { LEAD_TYPES, fullName, publishProblems, isListed } from '../../js/core/model.js';
import * as api from './api.js';
import { hydrate, modal } from './ui.js';
import * as S from './suite.js';
import { tasks, bindLeads } from './today.js';
import { publicLink } from './vehicles.js';
import { loadBiz, listLeads, months, today, dayOf } from './data.js';
import { won, formBox, act, go } from './kit.js';
import { order } from './guide.js';
import * as G from './agent-api.js';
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

export default async function (box, { alive = () => true } = {}) {
  const soft = p => p.catch(e => { console.error(e); return null; });
  // 장기 미판매 기준: HOME에서 정한 값, 없으면 매입 전략의 목표 판매 기간, 둘 다 없으면 기존 기준(60일)
  const confP = Promise.all([S.read('appSettings', 'homeTasks').catch(() => null), S.read('appSettings', 'purchaseStrategy').catch(() => null)]);
  const [[homeConf, strategy], tasksRes, biz, dealer, featured, leads, home] = await Promise.all([confP, soft(confP.then(([c, st]) => tasks({ staleDays: c?.staleDays || st?.targetDays || 60 }))), loadBiz(), api.getDealer(), api.listFeatured(), soft(listLeads()), api.getHome()]);
  const all = biz.vehicles, vs = all.filter(v => !v.deletedAt), real = vs.filter(v => !v.isTest), n = f => real.filter(f).length;
  const L = leads || [], td = today();

  /* 오늘 할 일 */
  const lack = real.filter(v => v.status !== 'sold' && !v.published).map(v => [v, publishProblems({ ...v, status: v.status === 'preparing' ? 'available' : v.status }, dealer, null, { plate: v.legal.showPlate ? v.legal.plate : '' })]).filter(x => x[1].length);
  const checks = real.map(v => [v, statusChecks(v)]).filter(x => x[1]);
  const noSale = biz.rows.filter(r => r.sold && r.sale == null), noBuy = biz.rows.filter(r => !r.sold && r.buy == null);
  /* 확인이 필요한 업무: 공개에 꼭 필요한 업체 정보 */
  const D = dealer || {}, must = [[D.phone || D.kakao, '상담 전화번호 또는 카카오톡', 'settings/channels'], [D.name, '담당 딜러 이름', 'site/about'], [D.employeeNo, '종사원증 번호', 'settings/company'], [D.company, '소속 매매상사', 'settings/company'], [D.companyAddress, '매매상사 주소', 'settings/company'], [D.companyPhone, '매매상사 전화번호', 'settings/company']].filter(x => !x[0]);
  const feat = featured.map(f => [f, vs.find(v => v.id === f.id)]).filter(x => x[1]);
  /* 판매 시작 순서: 모두 끝나면 나오지 않는다 */
  const first = real.find(v => !v.published && v.status !== 'sold'), go = (h, t) => html`<a class="btn btn--main" href="#/${h}">${t}</a>`;
  const start = order([
    { label: '업체 정보 입력', href: 'dealer', done: !must.length, sub: must.length ? `${must.map(m => m[1]).join(', ')}` : '입력했습니다', body: go('dealer', '딜러 정보 입력') },
    { label: '차량 등록', href: 'vehicles/new', done: real.length > 0, sub: real.length ? `${real.length}대 등록` : '기본 정보와 사진을 등록합니다', body: go('vehicles/new', '신규 차량 등록') },
    { label: '홈페이지 공개', href: first ? `vehicles/${first.id}` : 'vehicles', done: real.some(v => v.published || v.status === 'sold'), sub: '부족한 항목을 채우고 공개를 켭니다', body: go(first ? `vehicles/${first.id}` : 'vehicles', '공개 준비하기') },
    { label: 'HOME 추천 지정', href: 'featured', done: feat.length > 0, sub: 'HOME 첫 화면에 보일 차량을 고릅니다', body: go('featured', '추천 차량 고르기') },
    { label: '온라인 접수 켜기', href: 'settings/data', done: home.formsOpen === true, sub: '상담과 예약을 홈페이지에서 받습니다', body: go('settings/data', '데이터 연동 설정') },
  ]).map(s => s.state === 'now' ? s : { ...s, body: '' });

  /* ---------- 통합 HOME ---------- */
  const T = tasksRes, conf = homeConf || {}, td0 = td;
  const staleDays = T?.staleDays, staleFrom = conf.staleDays ? 'HOME에서 정한 기준' : strategy?.targetDays ? '매입 전략의 목표 판매 기간' : '기본 기준';
  const slotDay = l => l.detail?.slotDate || l.detail?.visitDate || '';
  const booked = L.filter(l => l.type === 'visit' && ['new', 'confirm'].includes(l.status) && slotDay(l) >= td0), bookedToday = booked.filter(l => slotDay(l) === td0);
  const newAll = L.filter(l => l.status === 'new'), selling = real.filter(v => v.status === 'available'), nowRows = biz.rows.filter(r => r.sold && r.month === months(1).at(-1)), soldNow = nowRows.length, hasRev = biz.rows.some(r => r.sold && r.month && r.sale != null), revNow = nowRows.reduce((a, r) => a + (r.sale || 0), 0);
  const leadHref = newAll.length ? `#/customers/${newAll[0].type}` : '#/crm';
  const top = [
    ['판매 중인 차량', selling.length, '#/vehicles?f=available&real=1', `홈페이지 공개 ${selling.filter(v => v.published).length}대`],
    ['신규 고객 문의', newAll.length, leadHref, newAll.length ? `오늘 접수 ${newAll.filter(l => toMs(l.createdAt) && dayOf(toMs(l.createdAt)) === td0).length}건` : '응답할 문의 없음'],
    ['오늘의 상담 예약', bookedToday.length, '#/booking', `앞으로 예정 ${booked.length - bookedToday.length}건`],
    api.isBoss() ? ['이번 달 판매 차량', soldNow, '#/finance', hasRev ? `매출 ${won(revNow)}` : '판매가 입력 전']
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
  // v4.94 판매 시작 순서는 큰 칸 대신 확인 사항 한 줄(다 끝나면 나오지 않는다)
  const nowStep = start.find(x => x.state === 'now') || start.find(x => !x.done), left = start.filter(x => !x.done).length;
  if (nowStep) alerts.push([2, `판매 시작: ${nowStep.label}`, `${start.length}단계 중 ${left}단계 남음 · ${nowStep.sub}`, left, `#/${nowStep.href}`, '단계']);
  // v5.20 장기 미판매 기준은 그 항목 옆 설정 아이콘(항목이 없으면 확인 사항 제목 줄)에서 바꾼다
  const gear = cls => html`<button class="${cls}" type="button" id="hsd" aria-label="장기 미판매 기준 바꾸기, 지금 ${staleDays}일" title="장기 미판매 기준 ${staleDays}일 (${staleFrom})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button>`;
  const hasStale = T && alerts.some(a => a[4] === '#/vehicles/perf');
  const alertRow = ([lv, t, s, n, h, u = '건']) => html`<li><a class="al al--${lv}" href="${h}"><i aria-hidden="true"></i><span><b>${t}</b><small>${s}</small></span><em>${n}<small>${u}</small></em></a>${h === '#/vehicles/perf' ? gear('al__set') : ''}</li>`;
  // v5.20 두 칸은 기본 5개까지, 넘으면 '전체 보기'로 펼친다
  const MAX = 5, more = (n, id) => n > MAX ? html`<button class="hm__more" type="button" data-more="${id}" aria-expanded="false">전체 보기 <span>${n}</span></button>` : '';
  const quick = [['차량 등록', '#/vehicles/new', 'M3 15l2-6h14l2 6v4H3zM7 19v2M17 19v2M12 3v4M10 5h4'], ['고객 등록', '#/crm?new=1', 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21c0-4 3-6 7-6M18 14v6M15 17h6'], ['상담 예약', '#/booking?new=1', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15h2'], ['매물 공유', '', 'M16 6l-4-3-4 3M12 3v12M6 11H4v9h16v-9h-2']];
  const ico = d => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  // v5.20 HOME은 화면 높이를 강제로 채우지 않는다: 내용만큼의 높이, 남는 공간은 바깥 여백으로
  set(box, html`<div class="hm">
    <div class="hm__head"><h1>HOME</h1><p>${new Date().toLocaleDateString('ko-KR', { dateStyle: 'full' })}</p></div>
    <nav class="hm__kpi" aria-label="핵심 사업 지표">${top.map(([l, v, h, s]) => html`<a href="${h}" class="${h === leadHref && v > 0 ? 'is-hot' : ''}"><span>${l}</span><b>${v}</b><small>${s}</small></a>`)}</nav>
    ${leads ? '' : html`<p class="note">상담 자료를 읽지 못했습니다. 새 보안 규칙이 서버에 배포되었는지 확인해 주세요.</p>`}
    <div class="hm__pair">
      <section class="hm__box hm__work" aria-labelledby="hwT"><div class="hm__bh"><h2 id="hwT">오늘의 업무</h2><p class="hm__stat" id="hwS"></p></div>
        <div class="hm__bar" role="progressbar" aria-labelledby="hwT" aria-valuemin="0" aria-valuemax="100"><i id="hwB"></i></div>
        ${T ? work.length ? html`<ul class="tks hm__l" id="hwL">${work.map(workRow)}</ul>${more(work.length, 'hwL')}` : html`<p class="hm__none">오늘 처리할 업무가 없습니다. 새 문의와 예약이 들어오면 여기에 나옵니다.</p>` : html`<p class="hm__none">업무 자료를 읽지 못했습니다.</p>`}
        <p class="hm__done" id="hwD" hidden>오늘 업무를 모두 마쳤습니다</p></section>
      <section class="hm__box hm__alert" aria-labelledby="haT"><div class="hm__bh"><h2 id="haT">확인이 필요한 사항</h2>${alerts.length ? html`<p class="hm__stat">${alerts.length}가지</p>` : ''}${T && !hasStale ? gear('hm__set') : ''}</div>
        ${alerts.length ? html`<ul class="als hm__l" id="haL">${alerts.sort((a, b) => b[0] - a[0]).map(alertRow)}</ul>${more(alerts.length, 'haL')}` : html`<p class="hm__none">${T ? '지금 확인할 사항이 없습니다.' : '자료를 읽지 못했습니다.'}</p>`}</section>
    </div>
    <section class="hm__quick" aria-label="빠른 업무 실행">${quick.map(([l, h, d]) => h ? html`<a href="${h}">${ico(d)}<span>${l}</span></a>` : html`<button type="button" id="hshare">${ico(d)}<span>${l}</span></button>`)}</section>
  </div>`);
  hydrate(box);
  if (T) bindLeads(box, T, alive);
  // AI AGENT(v5.60, 켜진 경우만): 같은 업무 줄에 '기한 지남' 표시를 붙이고 맨 위로 올린다(새 줄을 만들지 않아 중복 없음) + 전체 보기
  if (T) G.home().then(g => {
    if (!g?.on || !alive()) return; const L = $('#hwL', box), bh = $('.hm__work .hm__bh', box);
    if (bh && !$('.hm__ag', box)) bh.insertAdjacentHTML('afterend', `<p class="hm__ag">AI AGENT · 기한 지남 <b>${g.late}</b> · 미응답 문의 <b>${g.reply}</b> · 후속 연락 <b>${g.follow}</b> <a class="link" href="#/ai/agent">전체 보기</a></p>`);
    if (!L) return;
    for (const k of [...g.top].reverse()) {
      if (k.cls !== 'late') continue;
      const li = L.querySelector(`[data-k="${k.kind === 'C' ? `call:#/crm?id=${k.sid}` : `lead:${k.sid}`}"]`); if (!li) continue;
      const b = li.querySelector('.tk__b b'); if (b && !b.querySelector('.tk__late')) b.insertAdjacentHTML('beforeend', '<span class="tk__late">기한 지남</span>');
      L.prepend(li);
    }
  }).catch(() => {});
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
    const m = e.target.closest('[data-more]');
    if (m) { const open = m.getAttribute('aria-expanded') !== 'true', l = $(`#${m.dataset.more}`, box); l.classList.toggle('is-all', open); m.setAttribute('aria-expanded', open); m.firstChild.textContent = open ? '접기 ' : '전체 보기 '; m.lastElementChild.hidden = open; return; }
    if (e.target.closest('#hshare')) return shareBox(real);
    if (e.target.closest('#hsd')) {
      const o = await formBox({ title: '장기 미판매 기준', sub: '판매 가능 상태로 이 기간을 넘긴 차량을 확인이 필요한 사항에 표시합니다.', ok: '저장', data: { d: staleDays }, fields: [{ k: 'd', label: '기준 일수', type: 'num', unit: '일', req: 1, check: v => v < 7 || v > 365 ? '7일에서 365일 사이로 입력해 주세요.' : '' }] });
      if (o && await act(() => saveConf({ staleDays: Math.round(o.d) }), '기준을 저장했습니다')) go();
    }
  });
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
