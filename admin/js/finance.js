// 매출 및 손익. 금액 단위는 만원, 세전 기준
import { html, set, man } from '../../js/core/util.js';
import { fullName } from '../../js/core/model.js';
import { loadBiz, save, remove, months, today, median, count, pct } from './data.js';
import { isBoss } from './api.js';
import { head, empty, table, formBox, act, won, signed, sec, kpis, columns, hbars } from './kit.js';

// v5.50: '상품화(기타)'·'금융·보유'를 끝에 더했다(기존 항목·자료는 그대로). 판매 관리 화면은 inv-calc.js COST_GROUP 으로 묶어 보여 준다
export const COST_CATS = ['상품화(외관)', '상품화(내부·세차)', '상품화(기타)', '정비·소모품', '타이어·휠', '성능점검·진단', '이전·등록', '탁송', '주차·보관', '금융·보유', '광고', '판매 수수료', '기타'];
export async function costBox(init, biz, reload) {
  const cars = Object.fromEntries(biz.rows.map(r => [r.v.id, `${fullName(r.v)} (${r.v.stockNo})`]));
  const o = await formBox({ title: init.id ? '비용 수정' : '비용 추가', data: { date: today(), ...init }, del: !!init.id, fields: [{ k: 'vehicleId', label: '차량', type: 'select', first: '공통 비용(차량 없음)', opts: cars, w: 1 }, { k: 'category', label: '항목', type: 'select', opts: COST_CATS, req: 1 }, { k: 'amount', label: '금액', type: 'num', unit: '만원', req: 1 }, { k: 'date', label: '날짜', type: 'date', req: 1 }, { k: 'note', label: '메모', w: 1 }] });
  if (!o) return;
  if (await act(() => o === 'delete' ? remove('expenses', init.id) : save('expenses', init.id, o), o === 'delete' ? '삭제했습니다' : '저장했습니다')) reload();
}
const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);

export default async function (box, { p, label, alive }) {
  if (!isBoss()) return set(box, html`${head(label)}${empty('대표 계정만 볼 수 있습니다', '매출과 손익은 대표 계정에만 보입니다.')}`);
  let biz = await loadBiz(), year = String(new Date().getFullYear());
  const reload = async () => { biz = await loadBiz(); if (alive()) draw(); };
  const car = r => html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b><small>${r.v.stockNo}</small></a>`;
  const V = {
    sales() {
      const sold = biz.rows.filter(r => r.sold && r.month), ys = [...new Set([year, ...sold.map(r => r.month.slice(0, 4)), ...biz.expenses.map(e => (e.date || '').slice(0, 4))].filter(Boolean))].sort().reverse();
      const M = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map(m => { const R = sold.filter(r => r.month === m), ex = sum(biz.expenses.filter(e => !e.vehicleId && (e.date || '').startsWith(m)), e => +e.amount), pr = R.filter(r => r.profit != null); return { m, n: R.length, rev: sum(R, r => r.sale), miss: R.filter(r => r.profit == null).length, ex, prof: sum(pr, r => r.profit) - ex }; });
      const t = { n: sum(M, x => x.n), rev: sum(M, x => x.rev), miss: sum(M, x => x.miss), ex: sum(M, x => x.ex), prof: sum(M, x => x.prof) };
      return html`${head(label, '출고일 기준, 세전 금액입니다.', html`<select data-y aria-label="연도" style="width:auto">${ys.map(y => html`<option ${y === year ? 'selected' : ''}>${y}</option>`)}</select>`)}
        ${kpis([['판매 대수', `${t.n}대`], ['매출', won(t.rev)], ['공통 비용', won(t.ex)], ['확정 수익', won(t.prof)], ['수익 미확정', `${t.miss}대`, '', t.miss ? '매입가 또는 판매가 미입력' : '']])}
        ${t.n ? html`<div class="cols">${sec('월별 매출 (만원)', columns(M.map(x => [x.m, x.rev]), { fmt: won, label: '월별 매출' }))}${sec('월별 확정 수익 (만원)', columns(M.map(x => [x.m, x.prof]), { fmt: won, label: '월별 확정 수익' }))}</div>` : ''}
        ${sec(`${year}년 월별 실적`, t.n || t.ex ? html`${table(['월', { t: '판매', n: 1 }, { t: '매출', n: 1 }, { t: '대당 평균', n: 1 }, { t: '공통 비용', n: 1 }, { t: '확정 수익', n: 1 }, { t: '수익 미확정', n: 1 }], M.filter(x => x.n || x.ex || x.miss).map(x => [x.m, `${x.n}대`, won(x.rev), x.n ? won(x.rev / x.n) : '-', x.ex ? won(x.ex) : '-', signed(x.prof), x.miss ? `${x.miss}대` : '-']))}${M.some(x => !(x.n || x.ex || x.miss)) ? html`<p class="muted" style="margin-top:8px">판매·비용이 없는 달은 숨겼습니다.</p>` : ''}` : empty('판매 실적이 없습니다', '차량을 판매 완료로 바꾸고 최종 판매가를 입력하면 집계됩니다.', html`<a class="btn" href="#/vehicles/sales">판매 관리</a>`))}`;
    },
    vehicles() {
      const R = [...biz.rows].sort((a, b) => b.sold - a.sold || (b.month || '').localeCompare(a.month || '')), md = count(R.filter(r => r.profit != null), r => r.v.model).map(([m, n]) => [m, sum(R.filter(r => r.v.model === m && r.profit != null), r => r.profit) / n, `${n}대`]);
      const C = ['차량', '구분', { t: '매입가', n: 1 }, { t: '차량 비용', n: 1 }, { t: '판매가', n: 1 }, { t: '예상 수익', n: 1 }, { t: '확정 수익', n: 1 }, { t: '수익률', n: 1 }, { t: '보유', n: 1 }];
      return html`${head(label, '확정 수익 = 최종 판매가 - 매입가 - 차량 비용. 판매 전 차량은 표시 가격으로 예상합니다.')}
        ${md.length ? sec('모델별 대당 평균 확정 수익', hbars(md.sort((a, b) => b[1] - a[1]), { fmt: won })) : ''}
        ${sec('차량별 수익', table(C, R.map(r => [car(r), r.sold ? html`판매 완료<small>${r.f.saleDate || r.month}</small>` : '보유', r.buy != null ? man(r.buy) : html`<span class="warn">미입력</span>`, r.costs.length ? won(r.cost) : '-', r.sold ? (r.sale != null ? man(r.sale) : html`<span class="warn">미입력</span>`) : html`${man(r.v.price)}<small>표시가</small>`, r.sold ? '-' : signed(r.expected), signed(r.profit), r.profit != null && r.buy ? pct(r.profit, r.buy + r.cost) : '-', `${r.days}일`]), { empty: empty('등록된 차량이 없습니다') }))}`;
    },
    turnover() {
      const sold = biz.rows.filter(r => r.sold && r.hasBuyDate && r.f.saleDate), stock = biz.rows.filter(r => !r.sold), long = stock.filter(r => r.days >= 60).sort((a, b) => b.days - a.days), y = sold.filter(r => Date.now() - +new Date(r.f.saleDate) < 365 * 864e5);
      const md = count(sold, r => r.v.model).map(([m, n]) => [m, Math.round(sum(sold.filter(r => r.v.model === m), r => r.days) / n), `${n}대`]);
      const B = [['30일 미만', r => r.days < 30], ['30~59일', r => r.days >= 30 && r.days < 60], ['60~89일', r => r.days >= 60 && r.days < 90], ['90일 이상', r => r.days >= 90]].map(([l, f]) => [l, stock.filter(f).length]);
      const tied = stock.filter(r => r.buy != null);
      return html`${head(label, '판매 소요 기간은 매입일과 출고일을 모두 입력한 차량만 계산합니다.')}
        ${kpis([['보유 재고', `${stock.length}대`], ['평균 판매 소요', sold.length ? `${Math.round(sum(sold, r => r.days) / sold.length)}일` : '-', '', sold.length ? `${sold.length}대 기준` : '자료 없음'], ['최근 1년 회전율', y.length && stock.length ? `${(y.length / stock.length).toFixed(1)}회` : '-', '', '최근 1년 판매 / 현재 재고'], ['60일 이상 보유', `${long.length}대`], ['재고에 묶인 금액', tied.length ? won(sum(tied, r => r.buy + r.cost)) : '-', '', tied.length < stock.length ? `매입가 입력 ${tied.length}/${stock.length}대` : '']])}
        <div class="cols">${sec('보유 기간별 재고', stock.length ? hbars(B, { fmt: v => `${v}대` }) : empty('보유 차량이 없습니다'))}${sec('모델별 평균 판매 소요', md.length ? hbars(md.sort((a, b) => a[1] - b[1]), { fmt: v => `${v}일` }) : empty('데이터 수집 전', '매입일과 출고일이 입력된 판매 차량이 필요합니다.'))}</div>
        ${sec('장기 보유 재고', table(['차량', { t: '보유', n: 1 }, { t: '표시 가격', n: 1 }, { t: '매입가+비용', n: 1 }, { t: '예상 수익', n: 1 }, ''], long.map(r => [car(r), html`${r.days}일${r.hasBuyDate ? '' : html`<small>등록일 기준</small>`}`, man(r.v.price), r.buy != null ? won(r.buy + r.cost) : '-', signed(r.expected), html`<a class="btn" href="#/vehicles/sales">가격 조정</a>`]), { empty: empty('60일 이상 보유한 차량이 없습니다') }))}`;
    },
    costs() {
      const E = biz.expenses.filter(e => (e.date || '').startsWith(year)), ys = [...new Set([year, ...biz.expenses.map(e => (e.date || '').slice(0, 4))].filter(Boolean))].sort().reverse(), name = id => { const r = biz.rows.find(x => x.v.id === id); return r ? car(r) : id ? '삭제된 차량' : '공통'; };
      const cat = [...new Set(E.map(e => e.category))].map(c => [c, sum(E.filter(e => e.category === c), e => +e.amount)]).sort((a, b) => b[1] - a[1]);
      return html`${head(label, '차량에 연결한 비용은 차량별 수익에, 공통 비용은 월 손익에 반영됩니다.', html`<select data-y aria-label="연도" style="width:auto">${ys.map(y => html`<option ${y === year ? 'selected' : ''}>${y}</option>`)}</select><button class="btn btn--main" type="button" data-add>비용 추가</button>`)}
        ${kpis([['합계', won(sum(E, e => +e.amount))], ['차량 비용', won(sum(E.filter(e => e.vehicleId), e => +e.amount))], ['공통 비용', won(sum(E.filter(e => !e.vehicleId), e => +e.amount))], ['이번 달', won(sum(E.filter(e => e.date.startsWith(months(1)[0])), e => +e.amount))]])}
        ${cat.length ? sec('항목별 비용', hbars(cat, { fmt: won })) : ''}
        ${sec('비용 내역', table(['날짜', '항목', '대상', '메모', { t: '금액', n: 1 }, ''], E.map(e => [e.date, e.category, name(e.vehicleId), e.note || '', won(+e.amount), html`<button class="btn" type="button" data-e="${e.id}">수정</button>`]), { empty: empty('등록된 비용이 없습니다') }))}`;
    },
  };
  const draw = () => set(box, V[p.tab]());
  box.addEventListener('change', e => { if ('y' in e.target.dataset) { year = e.target.value; draw(); } });
  box.addEventListener('click', e => { if (e.target.closest('[data-add]')) costBox({}, biz, reload); const x = e.target.closest('[data-e]'); if (x) costBox(biz.expenses.find(y => y.id === x.dataset.e), biz, reload); });
  draw();
}
