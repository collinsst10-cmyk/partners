// 판매 관리(v5.50 매물관리 통합): 핵심 지표 → 오늘의 판매 제안 → 상태·조건·정렬 → 차량 목록 → 우측 상세 패널.
// 가격·상태·공개는 차량 원본(고객 화면 반영), 매입가·비용·판매 정보는 관리자 전용(vehicleFinance·expenses, 보안 규칙 isAdmin)에 둔다.
// 계산은 모두 일반 코드(inv-calc.js). AI 호출 없음
import { $, $$, html, raw, set, num, man, km, toast, copyText, toMs, dateText } from '../../js/core/util.js';
import { STATUS, fullName, priceWarning } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { list, listLeads, listEvents, save, today, updateLead, getInv, saveInv } from './data.js';
import { saveCustomer, priceHistory } from './suite.js';
import { empty, formBox, act, confirmBox, modal, busy } from './kit.js';
import { hydrate, guard, opts } from './ui.js';
import { confirmStatus, previewSaved, publicLink } from './vehicles.js';
import { costBox } from './finance.js';
import { buyBox } from './purchase.js';
import { openLead } from './customers.js';
import { aggregate } from './interest-calc.js';
import * as I from './inv-calc.js';

const TABS = { stock: '판매 중', preparing: '판매 준비 중', available: '판매 가능', contract: '계약 진행', sold: '판매 완료', need: '판매가 입력 필요' };
const inTab = { stock: x => !x.m.sold, preparing: x => x.v.status === 'preparing', available: x => x.v.status === 'available', contract: x => x.v.status === 'contract', sold: x => x.m.sold, need: x => x.m.sold && x.m.sale == null };
const CONDS = { '': '조건 전체', dx: '오늘 확인할 차량', noprice: '판매가 미입력', nobuy: '매입가 미입력', long: '장기 재고', hidden: '판매 가능·비공개', weak: '고객 반응 부족' };
const SORTS = { new: '최신순', hold: '보유 기간순', price: '가격순', profit: '수익순', ask: '문의순' };
const HIDE = 'partners.invHide';
const dash = html`<span class="muted">-</span>`;
const svg = p => raw(`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`);
const IC = { pen: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'), eyeOff: svg('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), car: svg('<path d="M5 16l1.6-5.2A2 2 0 0 1 8.5 9.4h7a2 2 0 0 1 1.9 1.4L19 16"/><rect x="3.5" y="15" width="17" height="4" rx="1.5"/><circle cx="7.5" cy="17" r=".6"/><circle cx="16.5" cy="17" r=".6"/>') };

export default async function (box, { label, alive, q }) {
  const st = { tab: inTab[q?.get('tab')] ? q.get('tab') : 'stock', cond: CONDS[q?.get('c')] != null ? q.get('c') || '' : '', pub: '', sort: 'new', text: '', sel: q?.get('id') || null, hide: localStorage.getItem(HIDE) === '1', dxOpen: false };
  let D, S, plates = null;
  async function load() {
    const safe = (p, d = []) => p.catch(e => { console.error(e); return d; });
    const [vs, fin, exp, leads, evs, home, inv, custs] = await Promise.all([api.listVehicles(), safe(list('vehicleFinance')), safe(list('expenses')), safe(listLeads()), safe(listEvents(30)), safe(api.getHome(), {}), safe(getInv(), {}), safe(list('customers'))]);
    S = I.invSettings(inv);
    const F = new Map(fin.map(x => [x.id, x])), agg = aggregate(evs), now = Date.now(), on = home?.analytics !== false, dxs = inv?.dx || {};
    const rows = vs.filter(v => !v.isTest && !v.deletedAt).map(v => {
      const f = F.get(v.id) || {}, L = leads.filter(l => l.vehicleId === v.id && l.type !== 'sell'), a = agg.get(v.id), m = I.money(v, f, exp.filter(e => e.vehicleId === v.id), now);
      const first = a?.views?.length ? Math.min(...a.views) : 0, r = I.reaction(a, L, { on, everPublic: v.published || !!a, now });
      const row = { v, f, m, r, leads: L, publicDays: first ? Math.floor((now - first) / I.DAY) : null, priceDropAt: v.priceWas > v.price ? toMs(v.priceDropAt) : 0 };
      row.flow = r.known ? I.carFlow(evs, L, v.id, now) : null;
      row.dx = I.diagnose(row, S, now).filter(d => { const s = dxs[`${v.id}:${d.k}`]; return !s || (s.until || 0) < now; });
      return row;
    });
    D = { rows, leads, custs, fin, exp, on };
  }
  await load();
  const reload = async () => { await load(); if (alive()) draw(); };
  const money = (n, opt = {}) => n == null ? dash : st.hide && !opt.show ? html`<span class="iv-mask" aria-label="숨김">••••</span>` : html`<span class="${n < 0 ? 'bad' : ''}">${opt.sign && n > 0 ? '+' : ''}${num(Math.round(n))}${opt.unit === false ? '' : '만원'}</span>`;

  set(box, html`<div class="iv">
    <div class="iv-h"><div class="iv-h__t"><h1>${label}</h1><small id="ivbase"></small></div><label class="search iv-q"><span class="sr">차량 검색</span><input id="ivq" type="search" placeholder="모델·트림·연식·색상·차량번호·관리번호" autocomplete="off"></label>
      <div class="iv-h__btns"><button class="btn btn--text iv-ic" type="button" id="ivhide" aria-pressed="${st.hide}" title="매입가·원가·수익 숨기기"></button><button class="btn btn--text iv-ic" type="button" id="ivset" title="판매 관리 기준 설정" aria-label="판매 관리 기준 설정">${IC.gear}</button><a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a></div></div>
    <div class="iv-k" id="ivk"></div>
    <div class="iv-dx" id="ivdx"></div>
    <div class="iv-t"><div class="iv-tabs" role="group" aria-label="판매 상태" id="ivtabs"></div>
      <label><span class="sr">공개 여부</span><select id="ivpub">${opts({ '': '공개 전체', on: '공개 중', off: '비공개' }, st.pub)}</select></label>
      <label><span class="sr">조건</span><select id="ivc">${opts(CONDS, st.cond)}</select></label>
      <label><span class="sr">정렬</span><select id="ivsort">${opts(SORTS, st.sort)}</select></label></div>
    <div class="iv-b"><div class="iv-list" id="ivl"></div><aside class="iv-p" id="ivp" hidden aria-label="차량 상세"></aside></div></div>`);
  box.classList.add('fit');

  /* ---------- 목록 ---------- */
  const words = () => st.text.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = v => [v.model, v.trim, v.year, v.extColor, v.intColor, v.stockNo, plates?.get(v.id)?.replace(/\s/g, '')].filter(Boolean).join(' ').toLowerCase();
  const weak = x => x.r.known && x.v.published && (x.publicDays ?? 0) >= 7 && x.r.view < 5 && !x.r.wish && !x.r.ask;
  const condOk = { '': () => true, dx: x => x.dx.length > 0, noprice: x => !(x.v.price > 0), nobuy: x => x.m.buy == null, long: x => x.m.hold != null && x.m.hold >= S.badDays, hidden: x => x.v.status === 'available' && !x.v.published, weak };
  const CMP = { new: (a, b) => toMs(b.v.createdAt) - toMs(a.v.createdAt), hold: (a, b) => (b.m.hold ?? -1) - (a.m.hold ?? -1), price: (a, b) => (b.v.price || 0) - (a.v.price || 0),
    ask: (a, b) => (b.r.ask || 0) - (a.r.ask || 0) || (b.leads.length - a.leads.length) };
  CMP.profit = (a, b) => ((b.m.sold ? b.m.profit : b.m.expected) ?? -1e9) - ((a.m.sold ? a.m.profit : a.m.expected) ?? -1e9);
  const shown = () => { const w = words(); return D.rows.filter(inTab[st.tab]).filter(condOk[st.cond]).filter(x => !st.pub || (st.pub === 'on') === !!x.v.published)
    .filter(x => { const h = hay(x.v), flat = h.replace(/\s/g, ''); return w.every(k => h.includes(k) || flat.includes(k)); }).sort((a, b) => CMP[st.sort](a, b) || toMs(b.v.createdAt) - toMs(a.v.createdAt)); };

  const hold = m => m.hold == null ? html`<span class="muted">날짜 없음</span>` : html`<span class="iv-age iv-age--${I.ageLevel(m.hold, S) || 'ok'}">${m.hold}일</span>${m.basis === 'reg' ? html`<small>등록일 기준</small>` : ''}`;
  const rx = r => !r.known ? html`<span class="muted" title="이용 기록 수집이 꺼져 있거나 공개된 적이 없습니다">미수집</span>` : html`<span class="iv-rx"><b>${r.view}</b><i>조회</i><b>${r.wish}</b><i>관심</i><b>${r.ask}</b><i>문의</i></span>`;
  const gain = x => {
    if (x.m.sold) return x.m.profit == null ? html`<span class="muted">${x.m.buy == null ? '매입가 없음' : '판매가 없음'}</span>` : html`${money(x.m.profit, { sign: 1 })}${x.m.margin != null && !st.hide ? html`<small>${x.m.margin}%</small>` : ''}`;
    if (x.m.buy == null) return html`<button class="iv-link" type="button" data-a="buy">매입가 입력</button>`;
    return x.m.expected == null ? dash : html`${money(x.m.expected, { sign: 1 })}${x.m.margin != null && !st.hide ? html`<small>${x.m.margin}%</small>` : ''}`;
  };
  const photo = v => v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="" loading="lazy">` : html`<span class="iv-ph0">${IC.car}</span>`;
  const row = x => { const v = x.v; return html`<tr data-id="${v.id}" class="${st.sel === v.id ? 'is-sel' : ''}" tabindex="0" aria-label="${fullName(v)} 상세 열기">
    <td class="iv-car"><span class="iv-ph">${photo(v)}</span><span><b>${fullName(v)}</b><small>${[v.year && `${v.year}년`, v.km != null && km(v.km), v.stockNo].filter(Boolean).join(' · ')}</small></span></td>
    <td><span class="iv-st"><i class="dot dot--${v.status}"></i><select data-st aria-label="${fullName(v)} 판매 상태">${opts(STATUS, v.status)}</select></span><small class="${v.published ? '' : 'muted'}">${v.published ? '공개 중' : '비공개'}</small></td>
    <td class="n">${x.m.sold ? html`<b class="iv-num">${x.m.sale != null ? num(x.m.sale) : html`<span class="warn">미입력</span>`}</b><small>표시가 ${num(v.price || 0)}</small>` : html`<button class="iv-price" type="button" data-a="price" aria-label="${fullName(v)} 판매가 수정, 현재 ${v.price ? `${num(v.price)}만원` : '미입력'}">${v.price ? num(v.price) : html`<span class="warn">미입력</span>`}${IC.pen}</button>`}</td>
    <td class="n">${gain(x)}</td><td class="n iv-rxc">${rx(x.r)}</td><td class="n">${hold(x.m)}</td>
    <td class="n">${x.dx.length ? html`<span class="iv-flag" title="${x.dx.map(d => d.label).join(', ')}">${x.dx.length}</span>` : ''}<button class="iv-more" type="button" data-a="open" aria-label="상세">›</button></td></tr>`; };

  function drawList() {
    const R = shown();
    set($('#ivl', box), R.length ? html`<div class="iv-scroll"><table class="iv-tbl"><thead><tr><th scope="col">차량</th><th scope="col">판매 상태</th><th scope="col" class="n">${st.tab === 'sold' || st.tab === 'need' ? '최종 판매가' : '판매가'}<small>만원</small></th><th scope="col" class="n">${st.tab === 'sold' || st.tab === 'need' ? '확정 수익' : '예상 수익'}</th><th scope="col" class="n iv-rxc">고객 반응<small>7일</small></th><th scope="col" class="n">보유 기간</th><th scope="col" class="n"><span class="sr">관리</span></th></tr></thead>
      <tbody>${R.map(row)}</tbody></table></div><p class="iv-cnt">${R.length}대 · 보유 기간 ${S.warnDays}일부터 주황, ${S.badDays}일부터 빨강</p>`
      : empty(st.text ? '검색 결과가 없습니다' : st.tab === 'need' ? '판매가를 입력할 차량이 없습니다' : '해당하는 차량이 없습니다'));
    hydrate($('#ivl', box));
  }
  function drawTop() {
    const k = I.kpi(D.rows, S), n = D.rows.filter(x => !x.m.sold).length;
    set($('#ivk', box), html`<button type="button" data-kpi="available"><span>판매 가능</span><b>${num(k.available)}<i>대</i></b><small>보유 ${n}대</small></button>
      <button type="button" data-kpi="nobuy"><span>총 재고 원가</span><b>${st.hide ? '••••' : num(Math.round(k.cost))}<i>만원</i></b><small>${k.costMissing ? `매입가 미입력 ${k.costMissing}대 제외` : '전체 반영'}</small></button>
      <button type="button" data-kpi="profit"><span>예상 수익</span><b class="${k.expected < 0 ? 'bad' : ''}">${st.hide ? '••••' : num(Math.round(k.expected))}<i>만원</i></b><small>${k.expMissing ? `${k.expMissing}대 계산 제외` : '현재 판매가 기준'}</small></button>
      <button type="button" data-kpi="hold"><span>평균 보유 기간</span><b>${k.avgHold ?? '-'}<i>일</i></b><small>매입일, 없으면 등록일</small></button>
      <button type="button" data-kpi="long" class="${k.long ? 'is-bad' : ''}"><span>장기 재고</span><b>${num(k.long)}<i>대</i></b><small>${S.badDays}일 이상</small></button>
`);
    $('#ivbase', box).textContent = `${today()} 기준 · 판매 중 차량 · 세전, 공통 간접비 제외`;
    const all = D.rows.flatMap(x => x.dx.map(d => ({ ...d, vid: x.v.id, x }))), s = I.todaySummary(all);
    set($('#ivdx', box), s.cars ? html`<button type="button" class="iv-dx__b" id="dxt" aria-expanded="${st.dxOpen}"><b>오늘 확인할 차량 ${s.cars}대</b><span>${s.by.map(([l, c]) => `${l} ${c}`).join(' · ')}</span><i>${st.dxOpen ? '접기' : '보기'}</i></button>
      ${st.dxOpen ? html`<ul class="iv-dx__l">${all.sort((a, b) => a.pr - b.pr).map(d => html`<li data-id="${d.vid}"><b>${fullName(d.x.v)}</b><span class="iv-tag">${d.label}</span><span class="iv-dx__f">${d.fact} · ${d.why}</span><span class="iv-dx__t">${d.todo}</span>
        <span class="iv-dx__a">${goBtn(d)}<button type="button" class="btn btn--sm" data-dx="done" data-k="${d.k}">완료</button><button type="button" class="btn btn--sm btn--text" data-dx="hold" data-k="${d.k}">보류</button><button type="button" class="btn btn--sm btn--text" data-dx="snooze" data-k="${d.k}">3일 뒤</button></span></li>`)}</ul>` : ''}`
      : html`<p class="iv-dx__none">오늘 확인할 차량이 없습니다${D.on ? '' : ' · 이용 기록 수집이 꺼져 있어 고객 반응 진단은 쉬고 있습니다'}</p>`);
    set($('#ivtabs', box), html`${Object.entries(TABS).map(([t, l]) => html`<button type="button" data-tab="${t}" aria-pressed="${st.tab === t}">${l} <b>${D.rows.filter(inTab[t]).length}</b></button>`)}`);
    const hb = $('#ivhide', box); hb.setAttribute('aria-pressed', st.hide); set(hb, html`${st.hide ? IC.eyeOff : IC.eye}<span class="sr">${st.hide ? '금액 보이기' : '금액 숨기기'}</span>`); hb.title = st.hide ? '매입가·원가·수익 보이기' : '매입가·원가·수익 숨기기';
  }
  const GO = { buy: '매입가 입력', publish: '공개 설정', content: '콘텐츠 만들기', edit: '차량 수정', price: '가격 수정', leads: '상담 보기', alert: '관심 고객 보기' };
  const goBtn = d => html`<button type="button" class="btn btn--sm btn--main" data-go="${d.go}">${GO[d.go] || '열기'}</button>`;
  function draw() { drawTop(); drawList(); drawPanel(); }

  /* ---------- 상세 패널 ---------- */
  const X = id => D.rows.find(x => x.v.id === id);
  function drawPanel() {
    const p = $('#ivp', box), x = st.sel && X(st.sel);
    $('.iv-b', box).classList.toggle('has-p', !!x); p.hidden = !x; if (!x) return set(p, '');
    const v = x.v, m = x.m, g = I.costByGroup(m.costs), r = x.r;
    set(p, html`<div class="iv-p__h"><span class="iv-p__img">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 'm')}" alt="">` : html`<span class="iv-ph0">${IC.car}</span>`}</span>
        <button class="iv-p__x" type="button" data-a="close" aria-label="상세 닫기">${IC.x}</button></div>
      <div class="iv-p__in">
        <h2>${fullName(v)}</h2><p class="iv-p__m">${[v.year && `${v.year}년식`, v.km != null && km(v.km), v.extColor, v.stockNo].filter(Boolean).join(' · ')}<span id="ivplate"></span></p>
        <div class="iv-p__btns"><a class="btn btn--sm" href="#/vehicles/${v.id}">차량 수정</a><button class="btn btn--sm" type="button" data-a="preview">고객 화면</button><button class="btn btn--sm" type="button" data-a="copy">링크 복사</button></div>
        <section><h3>판매 상태</h3><div class="iv-p__row"><span class="iv-st"><i class="dot dot--${v.status}"></i><select data-st aria-label="판매 상태">${opts(STATUS, v.status)}</select></span>
          ${v.status === 'sold' ? '' : html`<label class="iv-sw"><input type="checkbox" data-a="pub" ${v.published ? raw('checked') : ''} ${v.status === 'preparing' ? raw('disabled') : ''}> <span>${v.published ? '공개 중' : v.status === 'preparing' ? '비공개(판매 준비 중)' : '비공개'}</span></label>`}</div></section>
        ${(() => { const Q = I.quality(v), left = [...Q.rec, ...Q.unk]; return html`<section><h3>등록 완성도 <small>${Q.pct}%</small></h3>${left.length ? html`<p class="iv-q">${left.map(q => html`<span class="${q.unk ? 'is-unk' : ''}">${q.unk ? `${q.label} 미확인` : q.label}</span>`)}</p>` : html`<p class="good small">권장 항목을 모두 채웠습니다</p>`}<p class="muted small" id="ivwork"></p></section>`; })()}
        <section><h3>손익 <small>세전 · 만원</small></h3><dl class="iv-dl">
          <div><dt>매입가</dt><dd>${m.buy == null ? html`<button class="iv-link" type="button" data-a="buy">매입가 입력</button>` : html`${money(m.buy, { unit: false })} <button class="iv-link" type="button" data-a="buy">수정</button>`}</dd></div>
          ${I.GROUPS.filter(k => g[k]).map(k => html`<div class="iv-dl__s"><dt>${k}</dt><dd>${money(g[k], { unit: false })}</dd></div>`)}
          <div class="iv-dl__s"><dt>비용 ${m.costs.length}건${m.dup.length ? html` <span class="warn">중복 ${m.dup.length}건 제외</span>` : ''}</dt><dd><button class="iv-link" type="button" data-a="cost">비용 추가</button></dd></div>
          <div class="iv-dl__t"><dt>총원가</dt><dd>${money(m.total, { unit: false })}</dd></div>
          <div><dt>${m.sold ? '최종 판매가' : '판매가'}</dt><dd>${m.sold ? money(m.sale, { unit: false, show: 1 }) : html`<button class="iv-price iv-price--p" type="button" data-a="price">${v.price ? num(v.price) : '미입력'}${IC.pen}</button>`}</dd></div>
          <div class="iv-dl__t"><dt>${m.sold ? '확정 수익' : '예상 수익'}</dt><dd>${money(m.sold ? m.profit : m.expected, { unit: false, sign: 1 })}${m.margin != null && !st.hide ? html`<small> ${m.margin}%</small>` : ''}</dd></div>
          ${m.total != null && !m.sold ? html`<div class="iv-dl__s"><dt>손익분기 판매가${S.minProfit != null ? ` · 목표(${num(S.minProfit)}) 판매가` : ''}</dt><dd>${money(m.total, { unit: false })}${S.minProfit != null ? html` · ${money(m.total + S.minProfit, { unit: false })}` : ''}</dd></div>` : ''}
          <div class="iv-dl__s"><dt>보유 기간</dt><dd>${hold(m)}</dd></div></dl></section>
        <section><h3>가격 변경 이력</h3><div id="ivph" class="iv-ph-l"><p class="muted">불러오는 중</p></div></section>
        <section><h3>고객 반응·상담 <small>최근 7일</small></h3>${r.known ? html`<p class="iv-rx iv-rx--p"><b>${r.view}</b><i>조회</i><b>${r.wish}</b><i>관심 등록</i><b>${r.ask}</b><i>문의</i><b>${r.wishNow}</b><i>현재 관심</i></p><p class="muted small">30일 조회 ${r.view30} · 공유 ${x.flow.share} · 전화·카카오톡·채팅 ${x.flow.contact} · 방문 예약 ${x.flow.visit} · ${x.publicDays != null ? `첫 조회 ${x.publicDays}일 전` : '조회 기록 없음'}</p>${x.flow.src.length ? html`<p class="muted small">유입(30일, 기기 기준): ${x.flow.src.map(([k, n]) => `${k} ${n}`).join(' · ')}</p>` : ''}` : html`<p class="muted">미수집: ${D.on ? '공개된 적이 없어 기록이 없습니다' : '이용 기록 수집이 꺼져 있습니다'}</p>`}
          ${x.leads.length ? html`<ul class="iv-leads">${x.leads.slice(0, 5).map(l => html`<li><button type="button" data-lead="${l.id}"><b>${l.name || '이름 없음'}</b><span>${{ buy: '구매', visit: '방문', want: '찾는 차' }[l.type] || l.type} · ${dateText(l.createdAt)}</span></button></li>`)}</ul>` : html`<p class="muted small">이 차량 상담 없음</p>`}</section>
        ${x.dx.length ? html`<section><h3>판매 진단</h3><ul class="iv-dxp">${x.dx.map(d => html`<li><b>${d.label}</b><span>${d.fact} · ${d.why}</span><em>${d.todo}</em><span class="iv-dx__a">${goBtn(d)}<button type="button" class="btn btn--sm" data-dx="done" data-k="${d.k}">완료</button><button type="button" class="btn btn--sm btn--text" data-dx="hold" data-k="${d.k}">보류</button><button type="button" class="btn btn--sm btn--text" data-dx="snooze" data-k="${d.k}">3일 뒤</button></span></li>`)}</ul><p class="muted small">숫자 규칙으로 고른 검토 제안입니다. 원인을 단정하지 않으며 가격 변경·고객 연락은 자동으로 하지 않습니다.</p></section>` : ''}
        <section><h3>콘텐츠</h3><div class="iv-p__btns">${[['listing_new', '신규 입고 소개'], ['price_drop', '가격 인하 홍보'], ['long_stock', '다시 소개']].map(([t, l]) => html`<a class="btn btn--sm" href="#/cs/create?car=${v.id}&type=${t}">${l}</a>`)}</div><p class="muted small">CONTENT STUDIO에서 예상 비용을 확인한 뒤 제작합니다. 매입가·원가는 전달하지 않습니다.</p></section>
        <div class="iv-p__end">${m.sold ? html`<button class="btn" type="button" data-a="sale">판매 정보 수정</button>` : html`<button class="btn btn--main" type="button" data-a="sold">판매 완료 처리</button>`}</div>
      </div>`);
    hydrate(p); if (p.dataset.id !== v.id) { p.scrollTop = 0; p.dataset.id = v.id; }
    api.loadWork(v.id).then(w => { const e = $('#ivwork', p); if (!e || st.sel !== v.id || !w?.ms) return; e.textContent = [`입력 시간 ${I.dur(w.ms)}`, w.doneMs && `등록 완료까지 ${I.dur(w.doneMs)}`, w.pubMs && `공개까지 ${I.dur(w.pubMs)}`, w.sessions > 1 && `${w.sessions}회 작업`].filter(Boolean).join(' · '); }).catch(() => {});
    api.loadPlate(v.id).then(pl => { const e = $('#ivplate', p); if (e && pl) e.textContent = ` · ${pl}`; }).catch(() => {});
    Promise.all([priceHistory(v.id).catch(() => []), reasons(v.id)]).then(([h, rs]) => {
      const e = $('#ivph', p); if (!e || st.sel !== v.id) return;
      set(e, h.length ? html`<ol>${h.slice(0, 6).map(y => { const why = rs.find(a => Math.abs(toMs(a.at) - toMs(y.at)) < 5000); return html`<li><span>${dateText(y.at)}</span><b>${num(y.from || 0)} → ${num(y.to || 0)}</b><small class="${y.to < y.from ? 'good' : ''}">${y.to < y.from ? `−${num(y.from - y.to)}` : `+${num(y.to - y.from)}`}</small>${why?.reason ? html`<em>${why.reason}</em>` : ''}</li>`; })}</ol>` : html`<p class="muted small">가격 변경 없음</p>`);
    });
  }
  // 가격 변경 사유·변경자(auditLogs, 관리자 전용)
  async function reasons(id) { try { const { fs } = await import('../../js/core/firebase.js'), f = await fs(); return (await f.getDocs(f.query(f.collection(f.db, 'auditLogs'), f.where('vehicleId', '==', id)))).docs.map(d => d.data()).filter(a => a.kind === 'price'); } catch { return []; } }

  /* ---------- 가격 변경: 저장 전 비교 ---------- */
  function priceBox(x) {
    const v = x.v, m = x.m, d = modal(html`<form class="modal__in iv-pb"><h2>판매가 변경</h2><p class="muted">${fullName(v)} · ${v.stockNo}</p>
      <label class="f"><span>변경 판매가</span><span class="unit"><input name="p" inputmode="numeric" value="${v.price ?? ''}" required aria-describedby="ivsim"><i>만원</i></span></label>
      <div id="ivsim" class="iv-sim" aria-live="polite"></div>
      <label class="f"><span>변경 사유 <small class="muted">관리자 전용 기록</small></span><input name="why" maxlength="200" placeholder="예: 장기 재고 집중 판매, 시세 하락"></label>
      <div class="modal__btns"><button class="btn" type="button" data-cancel>취소</button><button class="btn btn--main">저장</button></div></form>`, 'modal--sm');
    const f = $('form', d), read = () => { const n = f.p.value.replace(/[^\d]/g, ''); return n === '' ? null : +n; };
    const dirty = () => read() !== (v.price ?? null) || !!f.why.value.trim();
    guard.dirty = () => d.open && dirty();
    const cmp = (a, b, unit = '') => html`<td class="n">${a ?? '-'}${a != null ? unit : ''}</td><td class="n"><b>${b ?? '-'}${b != null ? unit : ''}</b></td>`;
    const draw = () => {
      const s = I.simulate(m, read(), S), f1 = n => n == null ? null : num(Math.round(n));
      set($('#ivsim', d), html`<table class="iv-simt"><thead><tr><th></th><th class="n">기존</th><th class="n">변경</th></tr></thead><tbody>
        <tr><th>판매가</th>${cmp(f1(s.p0), f1(s.p1))}</tr>
        ${m.total != null ? html`<tr><th>예상 수익</th>${cmp(f1(s.e0), f1(s.e1))}</tr><tr><th>수익률</th>${cmp(s.m0, s.m1, '%')}</tr>` : ''}</tbody></table>
        ${m.total == null ? html`<p class="muted small">매입가가 없어 수익 비교를 하지 않습니다.</p>` : html`<p class="iv-sim__n">손익분기 판매가 <b>${num(s.breakEven)}</b>${s.target != null ? html` · 목표 수익 ${num(s.target)} 기준 판매가 <b>${num(s.targetPrice)}</b>` : html` · <span class="muted">목표 수익 미설정</span>`}</p>`}
        ${s.warn === 'loss' ? html`<p class="iv-sim__w bad">이 가격이면 ${num(-s.e1)}만원 손실입니다.</p>` : s.warn === 'below' ? html`<p class="iv-sim__w warn">목표 수익보다 ${num(-s.gap)}만원 적습니다.</p>` : ''}
        ${priceWarning(read()) ? html`<p class="iv-sim__w warn">${priceWarning(read())}</p>` : ''}`);
    };
    f.p.oninput = draw; draw(); f.p.select();
    // 바깥을 누르거나 Esc 로 닫을 때 입력한 내용이 있으면 먼저 묻는다
    const ask = async () => !dirty() || await confirmBox('저장하지 않은 가격이 있습니다', '닫으면 입력한 가격과 사유가 사라집니다.', '닫기', true);
    d.addEventListener('click', async e => { if (e.target === d || e.target.closest('[data-cancel]')) { e.stopImmediatePropagation(); if (await ask()) d.close(); } }, true);
    d.addEventListener('cancel', async e => { e.preventDefault(); if (await ask()) d.close(); });
    d.addEventListener('close', () => { if (guard.dirty && !d.open) guard.dirty = null; });
    f.onsubmit = async e => {
      e.preventDefault(); const n = read(); if (!n) return toast('가격을 입력해 주세요', 'bad');
      if (n === v.price) return d.close();
      const s = I.simulate(m, n, S);
      if (s.warn === 'loss' && !await confirmBox('손실이 나는 가격입니다', `${num(n)}만원이면 총원가보다 ${num(-s.e1)}만원 낮습니다. 저장할까요?`, '이 가격으로 저장', true)) return;
      const w = priceWarning(n); if (w && !await confirmBox('가격을 확인해 주세요', `${num(n)}만원. ${w}`, '이 가격으로 저장')) return;
      if (await busy($('.btn--main', f), '저장 중', () => act(() => api.quick(v.id, { price: n }, undefined, f.why.value.trim()), '가격을 수정했습니다'))) { guard.dirty = null; d.close(); reload(); }
    };
  }

  /* ---------- 판매 완료·판매 정보(관리자 전용 vehicleFinance) ---------- */
  async function saleBox(x) {
    const f0 = x.f, buyers = D.leads.filter(l => l.type !== 'sell');
    const o = await formBox({ title: '판매 정보', sub: `${fullName(x.v)} · 총원가 ${x.m.total != null ? `${num(x.m.total)}만원` : '매입가 미입력'}`, data: { salePrice: f0.salePrice ?? x.v.price, saleDate: f0.saleDate || today(), buyerLeadId: f0.buyerLeadId || '', customerId: f0.customerId || '', contractDate: f0.contractDate || '', delivery: f0.delivery || 'done', saleNote: f0.saleNote || '' },
      fields: [{ k: 'salePrice', label: '최종 판매가', type: 'num', unit: '만원', req: 1 }, { k: 'contractDate', label: '계약일', type: 'date' }, { k: 'saleDate', label: '판매일(출고일)', type: 'date', req: 1 }, { k: 'delivery', label: '인도 상태', type: 'select', opts: { wait: '인도 전', done: '인도 완료' } },
        { k: 'customerId', label: '구매 고객', type: 'select', first: '연결 안 함', opts: Object.fromEntries(D.custs.map(c => [c.id, `${c.name} (${String(c.phone || '').slice(-4) || '번호 없음'})`])), hint: '연결하면 고객 단계가 출고 완료(인도 전이면 계약 완료)로 바뀌고 구매 이력이 남습니다.' },
        { k: 'buyerLeadId', label: '구매 상담', type: 'select', first: '연결 안 함', opts: Object.fromEntries(buyers.map(l => [l.id, `${l.name} (${String(l.phone || '').slice(-4)})`])), hint: '유입 경로별 계약 성과에 반영됩니다.' }, { k: 'saleNote', label: '메모', type: 'area', rows: 2 }] });
    if (!o) return null;
    const ok = await act(async () => {
      await save('vehicleFinance', x.v.id, { ...o, name: fullName(x.v), stockNo: x.v.stockNo });
      // 인도 전이면 '계약'까지만, 인도를 마치면 '출고 완료'로 바꾼다(이미 더 나아간 단계는 되돌리지 않는다)
      const wait = o.delivery === 'wait', word = wait ? '계약(인도 전)' : '출고';
      const l = buyers.find(y => y.id === o.buyerLeadId); if (l && l.status !== 'done' && !(wait && l.status === 'contract')) await updateLead(l.id, { status: wait ? 'contract' : 'done' }, `${word}: ${fullName(x.v)}`);
      const c = D.custs.find(y => y.id === o.customerId); if (c && c.stage !== 'delivered' && !(wait && c.stage === 'contract')) await saveCustomer(c.id, { stage: wait ? 'contract' : 'delivered', stageAt: Date.now() }, { text: `${word}: ${fullName(x.v)} (${x.v.stockNo})`, kind: 'stage', from: c.stage, to: wait ? 'contract' : 'delivered' });
    }, '판매 정보를 저장했습니다');
    return ok ? o : null;
  }
  // 판매 완료 한 화면: 확정 손익 확인 → 오너 연결(초대·관리 일정·후기·소개는 제안만)
  async function soldFlow(x, fresh) {
    const o = await saleBox(x); if (!o) return;
    const profit = x.m.total != null ? o.salePrice - x.m.total : null, c = D.custs.find(y => y.id === o.customerId), l = D.leads.find(y => y.id === o.buyerLeadId);
    const who = c || l, d = modal(html`<div class="modal__in iv-done"><h2>${fresh ? '판매 완료' : '판매 정보 저장'}</h2><p class="muted">${fullName(x.v)} · ${x.v.stockNo}</p>
      <dl class="iv-dl"><div><dt>최종 판매가</dt><dd>${num(o.salePrice)}만원</dd></div><div><dt>계약일 · 판매일</dt><dd>${o.contractDate || '-'} · ${o.saleDate}</dd></div><div><dt>구매 고객</dt><dd>${who ? who.name : '연결 안 함'}</dd></div>
        <div><dt>최종 비용(총원가)</dt><dd>${x.m.total != null ? `${num(x.m.total)}만원` : '매입가 미입력'}</dd></div><div class="iv-dl__t"><dt>확정 수익</dt><dd>${profit == null ? '계산 불가' : html`<span class="${profit < 0 ? 'bad' : ''}">${num(profit)}만원</span> <small>${Math.round(profit / o.salePrice * 1000) / 10}%</small>`}</dd></div>
        <div><dt>인도</dt><dd>${o.delivery === 'wait' ? '인도 전' : '인도 완료'}</dd></div></dl>
      <h3>다음 할 일</h3><ul class="iv-next"><li><span>OWNERS CLUB 초대(구매 인증 링크)</span><button class="btn btn--sm btn--main" type="button" data-inv>초대 만들기</button></li>
        <li><span>출고 후 관리 일정·후기·지인 소개 요청은 인증 회원이 되면 MEMBERS에서 이어집니다</span><a class="btn btn--sm" href="#/customers/members">MEMBERS</a></li></ul>
      <p class="muted small">고객용 판매 목록에서는 자동으로 빠집니다. 판매를 취소하려면 판매 상태를 바꾸면 되고, 판매 정보는 그대로 보관됩니다.</p>
      <div class="modal__btns"><button class="btn" data-close type="button">닫기</button></div></div>`, 'modal--sm');
    $('[data-inv]', d).onclick = () => { try { sessionStorage.setItem('partners.invitePre', JSON.stringify({ vid: x.v.id, name: who?.name || '', phone: who?.phone || '' })); } catch { /* 없음 */ } d.close(); location.hash = '#/customers/members?invite=1'; };
    d.addEventListener('close', reload);
  }

  async function setStatus(x, to, sel) {
    if (!await confirmStatus(x.v, to)) { if (sel) sel.value = x.v.status; return; }
    if (x.v.status === 'sold' && to !== 'sold' && !await confirmBox('판매 완료 취소', '판매 정보(최종 판매가·출고일)는 지우지 않고 보관합니다. 수익 집계에서는 빠집니다. 다시 판매 완료로 바꾸면 이어서 씁니다.', '변경')) { if (sel) sel.value = x.v.status; return; }
    if (!await act(() => api.quick(x.v.id, { status: to }), `${STATUS[to]}(으)로 변경했습니다`)) { if (sel) sel.value = x.v.status; return; }
    await load(); if (!alive()) return; draw();
    if (to === 'sold') { const y = X(x.v.id); if (y) soldFlow(y, true); }
  }
  async function setPub(x, on, el) {
    const okc = on ? await confirmBox('홈페이지에 공개', '누구나 이 차량을 볼 수 있게 됩니다. 고객 화면으로 확인한 뒤 공개해 주세요.', '공개') : await confirmBox('비공개로 전환', '고객 화면과 공유 링크에서 볼 수 없게 됩니다.', '비공개');
    if (!okc) { el.checked = !on; return; }
    try { await api.quick(x.v.id, { published: on }); toast(on ? '공개했습니다' : '비공개로 전환했습니다', 'good'); reload(); }
    catch (e) { el.checked = !on; toast(e instanceof api.PublishError ? `공개하려면 먼저 채워야 합니다: ${e.problems.map(p => p.label).join(', ')}` : api.errText(e), 'bad'); }
  }
  async function dxSet(vid, k, how) {
    const until = Date.now() + ({ done: 30, hold: 14, snooze: 3 }[how]) * I.DAY;
    if (await act(() => saveInv({ dx: { [`${vid}:${k}`]: { st: how, until, at: Date.now(), by: api.currentUser()?.email || '' } } }), { done: '완료로 표시했습니다', hold: '보류했습니다(14일)', snooze: '3일 뒤 다시 알려 드립니다' }[how])) reload();
  }
  async function settings() {
    const o = await formBox({ title: '판매 관리 기준', sub: '보유 기간 색, 목표 수익, 진단 기준입니다. 모든 관리자에게 같이 적용됩니다.', data: S,
      fields: [{ k: 'warnDays', label: '주의(주황) 시작', type: 'num', unit: '일', req: 1 }, { k: 'badDays', label: '장기 재고(빨강) 시작', type: 'num', unit: '일', req: 1 }, { k: 'minProfit', label: '최소 목표 수익', type: 'num', unit: '만원', hint: '비우면 목표 대비 경고를 하지 않습니다.' }, { k: 'staleLeadDays', label: '재상담 제안', type: 'num', unit: '일', hint: '상담이 이 기간 이상 진행되지 않으면 제안합니다.' }, { k: 'minView', label: '가격 판단 최소 조회 수', type: 'num', unit: '회', hint: '최근 7일 조회가 이보다 적으면 가격·관심 판단을 보류합니다.' }] });
    if (!o) return; const s = I.invSettings(o);
    if (await act(() => saveInv({ warnDays: s.warnDays, badDays: s.badDays, minProfit: s.minProfit, staleLeadDays: s.staleLeadDays, minView: s.minView }), '기준을 저장했습니다')) reload();
  }
  const runGo = (x, go) => {
    if (go === 'buy') return buyBox({ v: x.v, f: x.f }, D.leads, reload);
    if (go === 'price') return priceBox(x);
    if (go === 'edit') { location.hash = `#/vehicles/${x.v.id}`; return; }
    if (go === 'content') { location.hash = `#/cs/create?car=${x.v.id}&type=${x.priceDropAt ? 'price_drop' : 'long_stock'}`; return; }
    if (go === 'leads' || go === 'alert') { st.sel = x.v.id; drawList(); drawPanel(); $('#ivp .iv-leads, #ivp .iv-rx--p', box)?.scrollIntoView({ block: 'center' }); if (go === 'alert') toast('관심 고객 알림은 자동으로 보내지 않습니다. 알림 동의 고객에게 직접 안내해 주세요'); return; }
    if (go === 'publish') { st.sel = x.v.id; drawList(); drawPanel(); $('#ivp [data-a=pub]', box)?.focus(); }
  };

  /* ---------- 이벤트 ---------- */
  box.addEventListener('change', e => {
    const t = e.target;
    if ('st' in t.dataset) { const id = t.closest('[data-id]')?.dataset.id || st.sel, x = X(id); if (x) setStatus(x, t.value, t); return; }
    if (t.dataset.a === 'pub') { const x = X(st.sel); if (x) setPub(x, t.checked, t); return; }
    if (t.id === 'ivpub') { st.pub = t.value; drawList(); }
    if (t.id === 'ivc') { st.cond = t.value; drawList(); }
    if (t.id === 'ivsort') { st.sort = t.value; drawList(); }
  });
  box.addEventListener('click', async e => {
    const tb = e.target.closest('[data-tab]'); if (tb) { st.tab = tb.dataset.tab; drawTop(); return drawList(); }
    const kp = e.target.closest('[data-kpi]')?.dataset.kpi;
    if (kp) { Object.assign(st, { tab: 'stock', pub: '', cond: '' }); if (kp === 'available') st.tab = 'available'; else if (kp === 'nobuy' || kp === 'long') st.cond = kp; else st.sort = kp === 'hold' ? 'hold' : 'profit'; $('#ivpub', box).value = ''; $('#ivc', box).value = st.cond; $('#ivsort', box).value = st.sort; drawTop(); return drawList(); }
    if (e.target.closest('#dxt')) { st.dxOpen = !st.dxOpen; return drawTop(); }
    if (e.target.closest('#ivhide')) { st.hide = !st.hide; localStorage.setItem(HIDE, st.hide ? '1' : '0'); return draw(); }
    if (e.target.closest('#ivset')) return settings();
    const ld = e.target.closest('[data-lead]'); if (ld) { const l = D.leads.find(y => y.id === ld.dataset.lead); return l && openLead(l, reload); }
    const id = e.target.closest('[data-id]')?.dataset.id || (e.target.closest('#ivp') ? st.sel : null), x = id && X(id);
    const dx = e.target.closest('[data-dx]'); if (dx && x) return dxSet(x.v.id, dx.dataset.k, dx.dataset.dx);
    const go = e.target.closest('[data-go]'); if (go && x) return runGo(x, go.dataset.go);
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'close') { st.sel = null; drawList(); return drawPanel(); }
    if (!x) return;
    if (a === 'price') return priceBox(x);
    if (a === 'buy') return buyBox({ v: x.v, f: x.f }, D.leads, reload);
    if (a === 'cost') return costBox({ vehicleId: x.v.id }, { rows: D.rows.map(y => ({ v: y.v })) }, reload);
    if (a === 'sale') return soldFlow(x, false);
    if (a === 'sold') return setStatus(x, 'sold');
    if (a === 'preview') return busy(e.target.closest('button'), '여는 중', () => previewSaved(x.v.id)).catch(err => toast(api.errText(err), 'bad'));
    if (a === 'copy') { const l = publicLink(x.v.id); if (!await copyText(l)) return toast(`복사하지 못했습니다. ${l}`, 'bad'); return toast(x.v.published ? '고객용 링크를 복사했습니다' : '링크를 복사했습니다. 비공개 차량이라 공개 전까지 고객은 볼 수 없습니다', x.v.published ? 'good' : ''); }
    if (a === 'pub') return;
    // 행 누르기 = 상세 열기(목록 위치·검색·필터 유지)
    if (e.target.closest('tr[data-id]') && !e.target.closest('select,button,a,input')) { st.sel = st.sel === x.v.id ? null : x.v.id; $$('#ivl tr', box).forEach(t => t.classList.toggle('is-sel', t.dataset.id === st.sel)); return drawPanel(); }
    if (a === 'open') { st.sel = x.v.id; $$('#ivl tr', box).forEach(t => t.classList.toggle('is-sel', t.dataset.id === st.sel)); drawPanel(); }
  });
  box.addEventListener('keydown', e => {
    const tr = e.target.closest?.('tr[data-id]');
    if (tr && e.target === tr && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); st.sel = tr.dataset.id; $$('#ivl tr', box).forEach(t => t.classList.toggle('is-sel', t.dataset.id === st.sel)); drawPanel(); }
    if (tr && e.target === tr && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); (e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling)?.focus(); }
    if (e.key === 'Escape' && st.sel && !document.querySelector('dialog[open]')) { st.sel = null; drawList(); drawPanel(); }
  });
  let T; $('#ivq', box).oninput = e => { st.text = e.target.value; clearTimeout(T); T = setTimeout(async () => {
    if (st.text && !plates) { plates = new Map(await Promise.all(D.rows.map(x => api.loadPlate(x.v.id).then(p => [x.v.id, p]).catch(() => [x.v.id, ''])))); }
    if (alive()) drawList(); }, 180); };
  draw();
}
