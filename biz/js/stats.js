// 시장분석: 최근 30일 문의·조회·관심, 관심 많은 차량, 문의 많은 모델, 시세 비교, AI 전략 분석 요약.
// 자세한 분석과 자료 입력은 PC 관리자의 수요분석·중고차 시장분석·차량별 관심도에서 한다.
import { html, set, $, toMs, man, num } from '../../js/core/util.js';
import { fullName } from '../../js/core/model.js';
import * as api from '../../admin/js/api.js';
import { list, listLeads, listEvents, median, count } from '../../admin/js/data.js';
import { aggregate, hotOf } from '../../admin/js/interest-calc.js';
import { bar, empty, ago, busy, ic } from './ui.js';
import * as D from '../../admin/js/mkdata.js';
import { priceLine, RANGES } from '../../admin/js/mkchart.js';

const DAY = 864e5;
const within = (t, d) => Date.now() - toMs(t) < d * DAY;
const modelOf = s => (String(s || '').match(/Model [3SXY]/) || [])[0] || '';

export async function market(alive) {
  const [vs, leads, ev, ins, mk] = await Promise.all([api.listVehicles(), listLeads(), listEvents(30), list('insights').catch(() => []), list('marketListings').catch(() => []), D.ensure().catch(() => {})]);
  if (!alive()) return;
  const cars = vs.filter(v => !v.isTest && !v.deletedAt), A = aggregate(ev);
  const L30 = leads.filter(l => within(l.createdAt, 30)), L7 = leads.filter(l => within(l.createdAt, 7));
  const sold30 = cars.filter(v => v.status === 'sold' && within(v.statusAt, 30));
  const views = ev.filter(e => e.t === 'view').length, wishes = ev.filter(e => e.t === 'wish').length;
  const top = cars.filter(v => v.status !== 'sold').map(v => ({ v, s: A.get(v.id), n: L30.filter(l => l.vehicleId === v.id).length }))
    .filter(x => x.s || x.n).sort((a, b) => (b.s?.view30 || 0) + b.n * 10 - (a.s?.view30 || 0) - a.n * 10).slice(0, 5);
  const byModel = count(L30, l => modelOf(l.detail?.model || l.vehicleName));
  const maxM = Math.max(1, ...byModel.map(x => x[1]));
  // 시세: 최근 30일 직접 입력한 호가의 모델별 중앙값과 우리 판매 중 차량 가격 비교
  const cut = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10);
  const ask30 = mk.filter(x => x.kind === 'ask' && (x.date || '') >= cut && x.price > 0);
  const mkt = ['Model 3', 'Model Y', 'Model S', 'Model X'].map(m => {
    const a = ask30.filter(x => modelOf(x.model) === m).map(x => +x.price), mine = cars.filter(v => v.model === m && v.status === 'available' && v.price > 0).map(v => v.price);
    return { m, n: a.length, med: median(a), mine: median(mine), k: mine.length };
  }).filter(x => x.n || x.k);
  const ai = ins.filter(x => x.section === 'strategy').sort((a, b) => toMs(b.createdAt || b.updatedAt) - toMs(a.createdAt || a.updatedAt)).slice(0, 3);
  const HOT = { rising: '관심 증가', steady: '꾸준한 관심' };
  // 관심차량 화면의 반응(익명 집계). '상담 클릭'은 버튼을 누른 것, '문구 보내기'는 문자 앱 열기·문구 복사이며 실제 문의는 위 '문의' 수다
  const W = ['wish', 'compare'], wf = [['관심 해제', e => e.t === 'unwish'], ['비교', e => e.t === 'compare'], ['공유', e => e.t === 'share' && W.includes(e.page)],
    ['상담 클릭', e => e.t === 'cta' && e.page === 'wish' && ['ask', 'wish-car'].includes(e.v) || e.t === 'cta' && e.page === 'compare' && e.v === 'ask'], ['문구 보내기', e => e.t === 'consult' && W.includes(e.page)], ['알림 신청', e => e.t === 'cta' && e.v === 'alert']].map(([l, f]) => [l, ev.filter(f).length]);
  // 차량 상세 구매 준비(대출한도·보험료 공식 조회) 반응. 조회 결과는 받지 않으며 창 열기·공식 서비스 이동만 센다
  const pg = p => e => e.t === 'cta' && String(e.page || '').startsWith(p);
  const ps = [['대출한도 창', pg('loan_service_open')], ['보험료 창', pg('insurance_service_open')], ['공식 서비스 이동', pg('external_service_click')]].map(([l, f]) => [l, ev.filter(f).length]);

  // 내 차 판매 단계(익명 이벤트, 번호 없음) + 최근 30일 신청 분포(leads type sell)
  const sv = k => ev.filter(e => e.t === 'cta' && e.page === 'sell_' + k).length;
  const sellL = L30.filter(l => l.type === 'sell' && l.origin === 'web');
  const funnel = [['내 차 판매 진입', sv('view')], ['STEP 01 시작', sv('s1')], ['STEP 01 완료', sv('s1_done')], ['STEP 02 완료(신청 버튼)', sv('s2_done')], ['인증번호 발송', sv('code')], ['인증 성공', sv('code_ok')], ['신청 완료', ev.filter(e => e.t === 'lead' && e.page === 'sell').length]];
  const visits = ev.filter(e => e.t === 'visit').length, base = funnel[0][1];
  const ERR = { 'auth/invalid-verification-code': '인증번호 틀림', 'auth/code-expired': '인증번호 만료', 'auth/too-many-requests': '요청 많음', 'auth/quota-exceeded': '문자 한도', 'auth/captcha-check-failed': 'reCAPTCHA 실패', 'auth/network-request-failed': '네트워크', 'auth/operation-not-allowed': '전화 인증 꺼짐', 'auth/invalid-phone-number': '번호 오류', 'sell/wait': '재발송 대기', 'sell/tries': '입력 횟수 초과', 'permission-denied': '저장 거부' };
  const errs = count(ev.filter(e => e.t === 'cta' && ['sell_auth_err', 'sell_save_err'].includes(e.page)), e => (e.page === 'sell_save_err' ? '저장 · ' : '') + (ERR[e.v] || e.v || '기타'));
  const wantM = count(sellL.flatMap(l => (String(l.detail?.summary || '').match(/희망 모델: ([^·]+)/)?.[1] || '').split(',').map(x => x.trim()).filter(Boolean).map(x => ({ x }))), o => o.x);
  const chips = (t, list) => html`<p class="small"><b>${t}</b> ${list.length ? list.map(([k, n]) => `${k} ${n}`).join(' · ') : '—'}</p>`;
  // 데이터 분석 › 시장(한 화면 = 한 주제). 기존 시장분석 내용 그대로, 화면만 나눴다
  const secs = [
    ['테슬라 시세', html`<div class="market-quote-head"><p class="muted small">엔카 판매 희망가 중앙값 · 날마다 쌓인 기록</p>
      <button id="mk-refresh" class="btn btn--main" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/></svg><span>시세 조회</span></button></div>
      <p id="mk-status" class="muted small" role="status"></p><div id="mkc"></div>`],
    ['시세 비교', html`<p class="muted small">최근 30일 직접 입력한 호가 중앙값과 우리 판매 중 가격</p>${mkt.length ? html`<table class="tbl"><thead><tr><th>모델</th><th>시장 호가</th><th>우리 가격</th></tr></thead><tbody>${mkt.map(x => html`<tr><td>${x.m}</td><td>${x.med != null ? man(Math.round(x.med)) : '-'} <small class="muted">${x.n}건</small></td><td>${x.mine != null ? man(Math.round(x.mine)) : '-'} <small class="muted">${x.k}대</small></td></tr>`)}</tbody></table>` : empty('최근 30일 시세 자료가 없습니다', 'PC 관리자 › 중고차 시장분석에서 입력하거나 불러옵니다.')}`],
    ['최근 30일 반응', html`<div class="kpis market-kpis">
      <div class="kpi"><b>${num(views)}</b><span>차량 조회</span></div><div class="kpi"><b>${num(wishes)}</b><span>관심 추가</span></div>
      <div class="kpi"><b>${L30.length}</b><span>문의 <small>(7일 ${L7.length})</small></span></div><div class="kpi"><b>${sold30.length}</b><span>판매 완료</span></div></div>
      <h3 class="h">관심차량 반응 <small class="muted">상담 클릭과 실제 문의는 따로 셉니다</small></h3>
      <div class="kpis">${wf.map(([l, n]) => html`<div class="kpi"><b>${num(n)}</b><span>${l}</span></div>`)}</div>`],
    ['구매 준비 조회', html`<p class="muted small">최근 30일 · 차량 상세에서 창을 연 수와 공식 서비스로 이동한 수</p>
      <div class="kpis">${ps.map(([l, n]) => html`<div class="kpi"><b>${num(n)}</b><span>${l}</span></div>`)}</div>`],
    ['내 차 판매 단계', html`<p class="muted small">최근 30일 · 이용 통계가 켜져 있을 때 모은 익명 기록(번호·인증번호 없음). 비율은 진입 대비${visits ? ` · 방문 대비 진입 ${Math.round(base / visits * 100)}%` : ''}</p>
      <ul class="bars">${funnel.map(([l, n]) => html`<li><span>${l}</span><i style="width:${base ? Math.round(n / base * 100) : 0}%"></i><b>${num(n)}${base ? ` · ${Math.round(n / base * 100)}%` : ''}</b></li>`)}</ul>
`],
    // 한 화면에 넘치던 신청 분포는 다음 화면으로 나눴다(v4.36, 스크롤 지양)
    ['내 차 판매 신청 분포', html`<p class="muted small">최근 30일 ${sellL.length}건</p>
      ${chips('모델', count(sellL, l => modelOf(l.detail?.model)))}${chips('목적', count(sellL, l => l.detail?.kind))}${chips('희망 시기', count(sellL, l => l.detail?.timing || '미선택'))}${chips('교체 희망 모델', wantM)}
      <h3 class="h">인증 오류 유형</h3>${errs.length ? chips('', errs) : empty('최근 30일 인증 오류가 없습니다')}`],
    ['관심 많은 차량', html`${top.length ? html`<ol class="rank">${top.map((x, i) => html`<li><a href="#/car/${x.v.id}"><span class="rank__n">${i + 1}</span><span class="row__m"><b>${fullName(x.v)}</b><small class="muted">조회 ${x.s?.view30 || 0} · 관심 ${x.s?.now || 0} · 문의 ${x.n}${hotOf(x.s) ? html` · <em class="hot">${HOT[hotOf(x.s)]}</em>` : ''}</small></span><span class="price">${man(x.v.price)}</span></a></li>`)}</ol>` : empty('아직 조회 기록이 없습니다')}
`],
    ['문의 많은 모델', html`${byModel.length ? html`<ul class="bars">${byModel.map(([m, n]) => html`<li><span>${m}</span><i style="width:${Math.round(n / maxM * 100)}%"></i><b>${n}</b></li>`)}</ul>` : empty('최근 30일 문의가 없습니다')}`],
    ['AI 전략 분석', html`${ai.length ? ai.map((x, i) => html`<details class="card ai" ${i === 0 ? 'open' : ''}><summary><b>${x.title || '전략 분석'}</b> <small class="muted">${ago(x.createdAt || x.updatedAt)}</small></summary><div class="ai__b">${String(x.body || '').split('\n').filter(Boolean).map(p => html`<p>${p}</p>`)}</div></details>`) : empty('저장된 AI 전략 분석이 없습니다', 'PC 관리자 › 수요분석에서 ‘AI 전략 분석’을 실행하고 저장하면 여기서 볼 수 있습니다.')}
      <a class="btn btn--block" href="../admin/#/demand">PC 관리자에서 자세히 보기</a>`],
  ];
  return { secs, after: box => {
  const chartBox = $('#mkc', box);
  const button = $('#mk-refresh', box);
  const status = $('#mk-status', box);
  const updateChart = chart(chartBox, cars);
  button.onclick = () => busy(button, '조회 중…', async () => {
    status.textContent = '';
    try {
      const result = await D.refresh();
      if (!button.isConnected) return;
      updateChart();
      status.textContent = result.cached ? '최근 조회 자료를 표시했습니다.' : '시세를 조회하고 저장했습니다.';
    } catch (error) {
      status.textContent = error.message || '시세를 조회하지 못했습니다. 다시 눌러 주세요.';
    }
  });
  } };
}
// 예전 주소(#/stats)는 데이터 분석 › 시장으로
export default () => { location.replace('#/data/market'); };

/* 시세 차트: 시장분석 서버에 날마다 쌓인 기록(불러온 날만)으로 그린 선 차트. 외부 API는 부르지 않는다(저장 자료만 읽음) */
const MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'];
function chart(el, cars) {
  const dailyRows = () => D.S.snap?.daily || [];
  const available = m => dailyRows().some(r => r.models?.[m]);
  const preferred = () => MODELS.find(m => cars.some(v => v.model === m && v.status === 'available') && available(m)) || MODELS.find(available) || 'Model Y';
  const st = { m: preferred(), t: '', d: 90 };
  const draw = () => {
    const daily = dailyRows(), min = D.conf.min;
    const trims = [...new Set(daily.flatMap(r => Object.keys(r.trims || {})).filter(k => k.startsWith(st.m + '|')).map(k => k.split('|')[1]))].sort();
    if (st.t && !trims.includes(st.t)) st.t = '';
    const cut = new Date(Date.now() + 9 * 36e5 - (st.d - 1) * 864e5).toISOString().slice(0, 10), pk = r => st.t ? r.trims?.[`${st.m}|${st.t}`] : r.models?.[st.m];
    const rows = daily.filter(r => r.day >= cut && Number.isFinite(pk(r)?.med) && pk(r).med > 0).map(r => ({ day: r.day, ...pk(r) })).sort((a, b) => a.day.localeCompare(b.day));
    const mine = cars.filter(v => v.model === st.m && (!st.t || v.trim === st.t) && v.status === 'available' && v.price > 0);
    const last = rows.at(-1), first = rows[0], pct = rows.length > 1 ? (last.med / first.med - 1) * 100 : null;
    const noHistory = empty(D.S.serverErr || !D.active()?.hasKey ? '시세 자료가 아직 없습니다' : '쌓인 시세 기록이 없습니다', '시세를 조회한 날마다 차트에 기록이 쌓입니다.');
    set(el, html`${daily.length ? '' : html`<div class="market-desktop">${noHistory}</div>`}<div class="market-chart" data-empty="${!daily.length}">
      <div class="mkc__p">${MODELS.map(m => html`<button type="button" data-mm="${m}" aria-pressed="${st.m === m}" ${!daily.length || available(m) ? '' : 'disabled'}>${m}</button>`)}</div>
      <div class="market-filters"><select class="mkc__t${trims.length ? '' : ' market-mobile'}" data-mt aria-label="트림" ${trims.length ? '' : 'disabled'}><option value="">전체 트림</option>${trims.map(t => html`<option value="${t}" ${st.t === t ? 'selected' : ''}>${t}</option>`)}</select>
      <select class="market-mobile mkc__t" data-range aria-label="차트 기간">${RANGES.map(([d, l]) => html`<option value="${d}" ${st.d === d ? 'selected' : ''}>최근 ${l}</option>`)}</select></div>
      <div class="market-mobile market-value">${last ? html`<div><b>${num(Math.round(last.med))}</b> <span>만원</span>${pct !== null ? html` <small class="market-delta" data-direction="${Math.sign(pct)}">${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct).toFixed(1)}% <span>기간 대비</span></small>` : ''}</div>` : ''}<small>엔카 판매 희망가 중앙값${last ? ` · ${last.day.slice(5).replace('-', '/')} 기준` : ''}</small></div>
      <div class="mkc__c">${last ? priceLine(rows, { label: `${st.m} ${st.t}`, min, W: 360, L: 42, R: 56, PH: 170 }) : daily.length ? empty('이 기간에 기록이 없습니다') : noHistory}<p class="mkc__tip muted small" aria-live="polite"><span class="market-desktop">점을 누르면 그날 값을 보여 줘요</span></p></div>
      <div class="mkc__p mkc__p--r">${RANGES.map(([d, l]) => html`<button type="button" data-md="${d}" aria-pressed="${st.d === d}">${l}</button>`)}</div>
      ${mine.length && last ? html`<p class="market-own muted small">우리 판매 중 ${mine.length}대 · 중앙값 ${man(Math.round(median(mine.map(v => v.price))))} <span class="market-desktop">(차트 최근 ${man(Math.round(last.med))})</span></p>` : ''}</div>`);
  };
  el.onclick = e => {
    const b = e.target.closest('button'), pt = e.target.closest('.pt');
    if (pt) { $('.mkc__tip', el).textContent = pt.dataset.tip; el.querySelectorAll('.pt.is-on').forEach(x => x.classList.remove('is-on')); return pt.classList.add('is-on'); }
    if (!b) return; if (b.dataset.mm) { st.m = b.dataset.mm; st.t = ''; } else if (b.dataset.md) st.d = +b.dataset.md; else return;
    draw();
    $(b.dataset.mm ? `[data-mm="${st.m}"]` : `[data-md="${st.d}"]`, el)?.focus({ preventScroll: true });
  };
  el.onchange = e => {
    const filter = e.target.matches('[data-mt]') ? '[data-mt]' : '[data-range]';
    if (filter === '[data-mt]') st.t = e.target.value;
    else st.d = +e.target.value;
    draw();
    $(filter, el)?.focus({ preventScroll: true });
  };
  draw();
  return () => { if (!available(st.m)) st.m = preferred(); draw(); };
}
