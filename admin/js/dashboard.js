// 사업 대시보드: 모든 숫자는 각 메뉴의 원본 데이터에서 계산하며, 자료가 없으면 빈 상태로 둔다
import { html, set, man, dateText, toMs } from '../../js/core/util.js';
import { STATUS, LEAD_TYPES, fullName, publishProblems, isArrival } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { hydrate } from './ui.js';
import { loadBiz, listLeads, listEvents, list, months, today, median, count } from './data.js';
import { kpis, columns, hbars, empty, sec, won } from './kit.js';
import { track, order } from './guide.js';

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

export default async function (box) {
  const soft = p => p.catch(e => { console.error(e); return null; });
  const [biz, dealer, featured, leads, events, market, home] = await Promise.all([loadBiz(), api.getDealer(), api.listFeatured(), soft(listLeads()), soft(listEvents(30)), soft(list('marketListings')), api.getHome()]);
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
    ...visits.filter(l => l.detail.visitDate === td).map(l => [`오늘 방문: ${l.name}`, l.detail.visitTime || '', 'customers/visit']),
    ...L.filter(l => l.nextAt && l.nextAt <= td && !['done', 'lost'].includes(l.status)).map(l => [`연락 예정: ${l.name}`, `${LEAD_TYPES[l.type]}, ${l.nextAt}`, `customers/${l.type}`]),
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

  set(box, html`<div class="ph"><div><h1>사업 대시보드</h1><p class="muted">${new Date().toLocaleDateString('ko-KR', { dateStyle: 'full' })}</p></div><a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a></div>
    ${startBox}
    <nav class="kpi" aria-label="차량 현황">${K.map(([l, k, c]) => html`<a href="#/vehicles?f=${k}&real=1"><span>${l}</span><b>${c}</b></a>`)}</nav>
    ${kpis([['신규 구매 상담', isNew('buy'), '#/customers/buy'], ['신규 매입 상담', isNew('sell'), '#/customers/sell'], ['예정된 방문', visits.length, '#/customers/visit'], ['신규 입고 표시', n(isArrival), '#/featured'], ['이번 달 판매', cnt.at(-1)[1], '#/finance'], ['이번 달 매출', hasRev ? won(rev.at(-1)[1]) : '-', '#/finance', hasRev ? '' : '판매가 입력 전']])}
    ${leads ? '' : html`<p class="note">상담 자료를 읽지 못했습니다. 새 보안 규칙이 서버에 배포되었는지 확인해 주세요.</p>`}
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
      ${sec('월별 판매량', soldRows.length ? columns(cnt, { fmt: v => `${v}대`, label: '월별 판매량' }) : none('판매 완료 차량이 생기면 표시합니다.'), html`<a class="link muted" href="#/finance">매출 현황</a>`)}
      ${sec('월별 매출 (만원)', hasRev ? columns(rev, { fmt: won, label: '월별 매출' }) : none('판매 관리에서 최종 판매가를 입력하면 표시합니다.', html`<a class="btn" href="#/vehicles/sales">판매 관리</a>`))}
      ${sec('월별 확정 수익 (만원)', hasProf ? html`${columns(prof, { fmt: won, label: '월별 확정 수익' })}<p class="muted">판매가에서 매입가, 차량 비용, 공통 비용을 뺀 세전 금액</p>` : none('매입가와 판매가를 모두 입력하면 표시합니다.', html`<a class="btn" href="#/vehicles/purchase">매입 관리</a>`))}
      ${sec('주요 고객 수요', wants.length || searches.length ? html`${wants.length ? html`<p class="muted">희망 매물 등록</p>${hbars(wants.slice(0, 5), { fmt: v => `${v}건` })}` : ''}${searches.length ? html`<p class="muted" style="margin-top:10px">최근 30일 모델 검색</p>${hbars(searches.slice(0, 5), { fmt: v => `${v}회` })}` : ''}` : none(home.analytics ? '고객이 검색하거나 희망 매물을 등록하면 표시합니다.' : '이용 통계 수집이 꺼져 있습니다.', home.analytics ? '' : html`<a class="btn" href="#/settings/data">데이터 연동 설정</a>`), html`<a class="link muted" href="#/demand/models">모델별 수요</a>`)}
      ${sec('주요 시장 변화', moves.length ? html`<ul class="todo">${moves.slice(0, 6).map(([a, b]) => html`<li><a href="#/market/trend"><b>${a}</b><span>${b}</span></a></li>`)}</ul><p class="muted">지난달 대비, 직접 입력한 시장 자료 기준</p>` : none('두 달 연속 모델별 자료가 3건 이상 쌓이면 변화를 표시합니다.', html`<a class="btn" href="#/market">시장 매물 입력</a>`))}
    </div>`);
  hydrate(box);
}
