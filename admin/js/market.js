// 중고차 시장분석. 관리자가 확인해 입력한 자료만 사용하며 호가(판매 희망가), 실거래가, 신차 가격을 섞지 않는다
import { $, html, set, man, km, num } from '../../js/core/util.js';
import { TESLA, fullName } from '../../js/core/model.js';
import { safeUrl } from '../../js/core/util.js';
import { list, save, remove, loadBiz, listLeads, median, months, count, today, dayOf } from './data.js';
import { head, empty, table, formBox, act, sec, kpis, hbars, line, won, signed } from './kit.js';
import { opts } from './ui.js';
import * as D from './mkdata.js';
import { buyCalc, peers, stats as askStats, confidence } from './mkcalc.js';

const KIND = { ask: '호가', deal: '실거래', new: '신차' };
const tag = k => html`<span class="tag ${k === 'deal' ? 'tag--own' : k === 'ask' ? 'tag--ext' : ''}">${KIND[k]}</span>`;
const MIN = 3; // 이보다 적으면 시세로 보지 않는다
const kmBand = k => k == null ? '' : k < 20000 ? '2만 km 미만' : k < 50000 ? '2~5만 km' : k < 80000 ? '5~8만 km' : k < 120000 ? '8~12만 km' : '12만 km 이상';
const priceBand = p => p < 3000 ? '3,000만원 미만' : p < 4000 ? '3,000만원대' : p < 5000 ? '4,000만원대' : p < 7000 ? '5,000~6,000만원대' : '7,000만원 이상';
const stat = a => { const s = a.map(x => x.price).sort((x, y) => x - y); return { n: s.length, med: median(s), lo: s[0], hi: s.at(-1) }; };

export default async function (box, { p, label, alive }) {
  let L, biz, leads; const st = { kind: 'ask', model: '', days: 90 }, calc = {};
  const load = async () => { [L, biz, leads] = await Promise.all([list('marketListings'), loadBiz(), listLeads().catch(() => [])]); L.sort((a, b) => (b.date || '').localeCompare(a.date || '')); };
  await Promise.all([load(), p.tab === 'buying' ? D.ensure() : 0]);
  const reload = async () => { await load(); if (alive()) draw(); };
  const recent = d => { const c = dayOf(Date.now() - d * 864e5); return L.filter(x => (x.date || '') >= c); };
  const noData = empty('데이터 수집 전', '직접 확인한 매물과 거래를 입력하면 분석합니다.', html`<button class="btn" type="button" data-add>시장 자료 입력</button>`);
  const filt = (kinds = ['ask', 'deal']) => html`<div class="seg" role="group" aria-label="가격 구분">${kinds.map(k => html`<button type="button" data-k="${k}" aria-pressed="${st.kind === k}">${KIND[k]}</button>`)}</div><select data-m aria-label="모델" style="width:auto">${opts({ '': '전체 모델', ...Object.fromEntries(Object.keys(TESLA).map(m => [m, m])) }, st.model)}</select>`;
  const addBtn = html`<button class="btn btn--main" type="button" data-add>시장 자료 입력</button>`;
  async function edit(x = {}) {
    const o = await formBox({ title: x.id ? '시장 자료 수정' : '시장 자료 입력', sub: '호가는 판매 희망 가격, 실거래는 계약이 확인된 가격입니다.', del: !!x.id, data: { kind: 'ask', date: today(), ...x }, fields: [{ k: 'kind', label: '구분', type: 'select', opts: KIND, req: 1 }, { k: 'date', label: '확인일', type: 'date', req: 1 }, { k: 'model', label: '모델', type: 'select', opts: Object.keys(TESLA), req: 1 }, { k: 'trim', label: '등급' }, { k: 'year', label: '연식', type: 'num', unit: '년', req: 1 }, { k: 'km', label: '주행거리', type: 'num', unit: 'km' }, { k: 'price', label: '가격', type: 'num', unit: '만원', req: 1, check: v => v > 0 ? '' : '가격을 확인해 주세요.' }, { k: 'source', label: '출처', req: 1, ph: '예: 엔카, 자사 계약, 테슬라 홈페이지' }, { k: 'url', label: '링크', w: 1, check: v => !v || safeUrl(v) ? '' : '링크는 https:// 로 시작해야 합니다.' }, { k: 'note', label: '메모', w: 1 }] });
    if (o && await act(() => o === 'delete' ? remove('marketListings', x.id) : save('marketListings', x.id, o), o === 'delete' ? '삭제했습니다' : '저장했습니다')) reload();
  }
  const V = {
    listings() {
      const R = recent(st.days).filter(x => x.kind === 'ask'), stock = biz.rows.filter(r => !r.sold), M = Object.keys(TESLA), wants = leads.filter(l => l.type === 'want' && !['done', 'lost'].includes(l.status));
      return html`${head(label, `최근 ${st.days}일 동안 확인한 호가 매물`, addBtn)}${R.length ? kpis([['확인한 매물', `${R.length}건`], ['출처', `${new Set(R.map(x => x.source)).size}곳`], ['최근 확인일', R[0].date]]) : ''}
        ${R.length ? html`<div class="cols">${sec('모델별 매물 수', hbars(count(R, x => x.model), { fmt: v => `${v}건` }))}${sec('가격대별 매물 분포', hbars(['3,000만원 미만', '3,000만원대', '4,000만원대', '5,000~6,000만원대', '7,000만원 이상'].map(b => [b, R.filter(x => priceBand(x.price) === b).length]), { fmt: v => `${v}건` }))}</div>` : ''}
        ${sec('시장 매물, 보유 재고, 희망 수요 비교', table(['모델', { t: '시장 호가 매물', n: 1 }, { t: '자사 보유', n: 1 }, { t: '희망 매물 등록', n: 1 }], M.map(m => [m, R.filter(x => x.model === m).length || '-', stock.filter(r => r.v.model === m).length || '-', wants.filter(l => l.detail?.model === m).length || '-'])))}
        ${sec('입력한 시장 자료', table(['확인일', '구분', '차량', { t: '주행거리', n: 1 }, { t: '가격', n: 1 }, '출처', ''], L.slice(0, 200).map(x => [x.date, tag(x.kind), html`<b>${x.model} ${x.trim || ''}</b><small>${x.year}년</small>`, x.km != null ? km(x.km) : '-', man(x.price), safeUrl(x.url) ? html`<a class="link" href="${safeUrl(x.url)}" target="_blank" rel="noopener noreferrer">${x.source}</a>` : x.source, html`<button class="btn" type="button" data-e="${x.id}">수정</button>`]), { empty: noData }))}`;
    },
    prices() {
      const R = recent(180).filter(x => x.kind === st.kind && (!st.model || x.model === st.model));
      const grp = key => { const ks = count(R, key).map(x => x[0]).sort(); return table(['구분', { t: '건수', n: 1 }, { t: '중앙값', n: 1 }, { t: '최저', n: 1 }, { t: '최고', n: 1 }], ks.map(k => { const s = stat(R.filter(x => key(x) === k)); return [k, s.n, s.n >= MIN ? html`<b>${won(s.med)}</b>` : html`<span class="muted">${MIN}건 미만</span>`, won(s.lo), won(s.hi)]; })); };
      const nw = L.filter(x => x.kind === 'new'), cmp = []; const seen = new Set();
      for (const n of nw) { const k = `${n.model}|${n.trim || ''}`; if (seen.has(k)) continue; seen.add(k); const u = recent(180).filter(x => x.kind === st.kind && x.model === n.model && (!n.trim || x.trim === n.trim)); const s = stat(u); cmp.push([html`<b>${n.model} ${n.trim || ''}</b>`, html`${man(n.price)}<small>${n.date}</small>`, s.n >= MIN ? won(s.med) : html`<span class="muted">${MIN}건 미만</span>`, s.n >= MIN ? `${Math.round((s.med - n.price) / n.price * 100)}%` : '-']); }
      return html`${head(label, `최근 180일 ${KIND[st.kind]} 기준. ${MIN}건 미만은 시세로 표시하지 않습니다.`, html`${filt()}${addBtn}`)}
        ${R.length ? html`<div class="cols">${sec('모델·연식별', grp(x => `${x.model} ${x.year}년`))}${sec('등급별', grp(x => `${x.model} ${x.trim || '등급 미입력'}`))}${sec('주행거리별', grp(x => kmBand(x.km)))}${sec('신차 가격과 비교', cmp.length ? table(['모델', { t: '신차 가격', n: 1 }, { t: `중고 ${KIND[st.kind]} 중앙값`, n: 1 }, { t: '차이', n: 1 }], cmp) : empty('신차 가격 자료 없음', '구분을 신차로 선택해 입력하면 비교합니다.'))}</div>` : sec('시세', noData)}`;
    },
    trend() {
      const ms = months(12), M = st.model ? [st.model] : Object.keys(TESLA);
      const S = M.map(m => [m, ms.map(x => { const a = L.filter(y => y.kind === st.kind && y.model === m && (y.date || '').startsWith(x)); return a.length >= MIN ? [x, median(a.map(y => y.price)), a.length] : null; }).filter(Boolean)]);
      return html`${head(label, `월별 ${KIND[st.kind]} 중앙값(만원). 한 달에 ${MIN}건 이상인 달만 표시합니다.`, filt())}
        <div class="cols">${S.map(([m, d]) => sec(m, d.length ? html`${line(d, { fmt: won, label: `${m} 가격 추이` })}${table(['월', { t: '중앙값', n: 1 }, { t: '건수', n: 1 }], d.map(x => [x[0], won(x[1]), x[2]]))}` : empty('데이터 수집 전', `월 ${MIN}건 이상 입력한 자료가 없습니다.`)))}</div>`;
    },
    buying() {
      const c = calc, R = c.model ? L.filter(x => x.kind !== 'new' && x.model === c.model && (!c.trim || x.trim === c.trim) && (!c.year || Math.abs(x.year - c.year) <= 1) && (!c.km || x.km == null || Math.abs(x.km - c.km) <= 20000)) : [];
      const deal = stat(R.filter(x => x.kind === 'deal')), ask = stat(R.filter(x => x.kind === 'ask')), own = biz.rows.filter(r => r.sold && r.sale != null && r.v.model === c.model && (!c.trim || r.v.trim === c.trim));
      const base = c.sale || (deal.n >= MIN ? deal.med : null), calcd = buyCalc({ ...c, sale: base, target: c.margin }), cap = calcd.cap;
      const near = D.S.snap ? peers(D.S.snap.items, { model: c.model, trim: c.trim, gen: c.gen || null, year: c.year, km: c.km }) : [], mk = askStats(near), gens = [...new Set((D.S.snap?.items || []).filter(x => x.model === c.model && x.gen).map(x => x.gen))];
      const wants = leads.filter(l => l.type === 'want' && l.detail?.model === c.model && !['done', 'lost'].includes(l.status)).length, stock = biz.rows.filter(r => !r.sold && r.v.model === c.model).length, days = own.filter(r => r.hasBuyDate && r.f.saleDate).map(r => r.days);
      const f = (k, l, u, ph) => html`<label class="f"><span>${l}</span><span class="unit"><input data-c="${k}" inputmode="numeric" value="${c[k] ?? ''}" placeholder="${ph || ''}"><i>${u}</i></span></label>`;
      const M = Object.keys(TESLA);
      const opp = M.map(m => { const w = leads.filter(l => l.type === 'want' && l.detail?.model === m && !['done', 'lost'].includes(l.status)).length, s = biz.rows.filter(r => !r.sold && r.v.model === m).length, pr = biz.rows.filter(r => r.profit != null && r.v.model === m); return [m, w, s, pr.length ? pr.reduce((a, r) => a + r.profit, 0) / pr.length : null, pr.length]; });
      return html`${head(label, '권장 매입 상한가 = 예상 판매가 - 매입 외 총비용 - 목표 수익. 참고값이며 계약 가격이 아닙니다.')}
        <div class="cols">${sec('매입가 계산', html`<div class="grid grid--2"><label class="f"><span>모델</span><select data-c="model">${opts({ '': '선택', ...Object.fromEntries(M.map(m => [m, m])) }, c.model)}</select></label><label class="f"><span>등급</span><select data-c="trim">${opts({ '': '전체', ...Object.fromEntries((TESLA[c.model] || []).map(t => [t, t])) }, c.trim)}</select></label><label class="f"><span>세대</span><select data-c="gen">${opts({ '': '표기 없음', ...Object.fromEntries(gens.map(g => [g, g])) }, c.gen || '')}</select></label>${f('year', '연식', '년')}${f('km', '주행거리', 'km')}${f('sale', '예상 판매가', '만원', deal.n >= MIN ? `실거래 중앙값 ${num(deal.med)}` : '직접 입력')}${f('buy', '제안받은 매입가', '만원')}${f('repair', '정비 비용', '만원')}${f('prep', '상품화 비용', '만원')}${f('ship', '운송 비용', '만원')}${f('tax', '세금', '만원')}${f('cost', '기타 비용', '만원')}${f('margin', '목표 수익', '만원')}<label class="f f--w"><span>차량 상태</span><input data-c="state" maxlength="100" value="${c.state || ''}" placeholder="확인한 내용(계산에는 반영되지 않음)"></label></div>
          <div class="funnel" style="margin-top:14px"><div><span>권장 매입 상한가</span><b>${cap != null ? won(cap) : '-'}</b><small>${base == null ? '예상 판매가가 필요합니다' : c.margin == null ? '목표 수익을 입력하세요' : c.sale ? '입력한 예상 판매가 기준' : '비슷한 실거래 중앙값 기준'}</small></div><div><span>매입 외 총비용</span><b>${won(calcd.cost)}</b><small>정비·상품화·운송·세금·기타</small></div><div><span>예상 이익</span><b class="${calcd.profit > 0 ? 'ok' : calcd.profit < 0 ? 'bad' : ''}">${calcd.profit != null ? won(calcd.profit) : '-'}</b><small>${c.buy == null ? '제안받은 매입가를 입력하세요' : cap != null ? c.buy > cap ? `상한가보다 ${num(c.buy - cap)}만원 높음` : '상한가 이내' : '제안받은 매입가 기준'}</small></div><div><span>예상 수익률</span><b>${calcd.rate != null ? `${(calcd.rate * 100).toFixed(1)}%` : cap > 0 ? `${Math.round(c.margin / (cap + calcd.cost) * 100)}%` : '-'}</b><small>${calcd.rate != null ? '투입 금액 대비' : '상한가에 매입할 때'}</small></div></div>`)}
        ${sec('판단 근거', c.model ? table(['항목', { t: '값', n: 1 }, '기준'], [['비슷한 실거래', deal.n >= MIN ? won(deal.med) : `${deal.n}건`, deal.n >= MIN ? `${deal.n}건, ${won(deal.lo)}~${won(deal.hi)}` : `${MIN}건 이상 필요`], ['동급 시장 판매 희망가', mk.n >= D.conf.min ? won(mk.med) : `${mk.n}대`, D.S.snap ? html`${mk.n ? `${num(mk.min)}~${num(mk.max)}만원, ${D.S.snap.source} ${mk.n}대. ` : '등급, 연식, 주행거리를 입력하면 비교. '}${confidence(mk.n, D.conf.min).t}${D.S.snap.test ? html` <b class="warn">테스트 데이터</b>` : ''}` : 'API 매물 조회 필요'], ['비슷한 호가(직접 입력)', ask.n >= MIN ? won(ask.med) : `${ask.n}건`, ask.n >= MIN ? `${ask.n}건. 실제 거래가보다 높을 수 있음` : `${MIN}건 이상 필요`], ['자사 판매가 중앙값', own.length ? won(median(own.map(r => r.sale))) : '-', own.length ? `${own.length}대` : '판매 이력 없음'], ['자사 평균 판매 소요', days.length ? `${Math.round(days.reduce((a, b) => a + b, 0) / days.length)}일` : '-', days.length ? `${days.length}대` : '자료 없음'], ['희망 매물 등록', `${wants}건`, '진행 중인 고객'], ['현재 보유', `${stock}대`, '판매 전 차량']]) : empty('모델을 선택하세요'))}</div>
        ${near.length ? sec(`비교 대상 매물 ${near.length}대`, table(['차량', '연식', { t: '주행거리', n: 1 }, { t: '희망가', n: 1 }, '출처'], near.slice(0, 50).map(x => [html`<b>${x.model} ${x.trim}</b>`, x.year, km(x.km), won(x.price), safeUrl(x.url) ? html`<a class="link" href="${safeUrl(x.url)}" target="_blank" rel="noopener noreferrer">${x.source}</a>` : x.source]))) : ''}
        ${sec('모델별 매입 우선순위 참고', table(['모델', { t: '희망 매물', n: 1 }, { t: '보유', n: 1 }, { t: '부족', n: 1 }, { t: '대당 평균 확정 수익', n: 1 }], opp.map(([m, w, s, pr, n]) => [m, w, s, w > s ? html`<b class="warn">${w - s}</b>` : '-', pr != null ? html`${signed(pr)}<small>${n}대</small>` : '-'])))}`;
    },
  };
  const draw = () => set(box, V[p.tab]());
  box.addEventListener('click', e => { if (e.target.closest('[data-add]')) return edit(); const x = e.target.closest('[data-e]'); if (x) return edit(L.find(y => y.id === x.dataset.e)); const k = e.target.closest('[data-k]'); if (k) { st.kind = k.dataset.k; draw(); } });
  box.addEventListener('change', e => {
    if ('m' in e.target.dataset) { st.model = e.target.value; return draw(); }
    const k = e.target.dataset.c; if (!k) return;
    if (['model', 'trim', 'gen', 'state'].includes(k)) { calc[k] = e.target.value; if (k === 'model') calc.trim = calc.gen = ''; } else { const s = e.target.value.replace(/[^\d]/g, ''); calc[k] = s === '' ? null : +s; }
    draw(); $(`[data-c="${k}"]`, box)?.focus();
  });
  draw();
}
