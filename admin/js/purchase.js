// 매입 관리: 매입가, 매입처, 차량별 비용
import { $, html, set, man } from '../../js/core/util.js';
import { fullName, LEAD_STATUS } from '../../js/core/model.js';
import { loadBiz, listLeads, save, updateLead } from './data.js';
import { head, empty, table, formBox, act, won, signed, sec } from './kit.js';
import { costBox } from './finance.js';
import { openLead, detailText, phone } from './customers.js';

export default async function (box, { label, alive }) {
  let biz, leads;
  const load = async () => { [biz, leads] = await Promise.all([loadBiz(), listLeads().catch(() => [])]); };
  await load();
  const reload = async () => { await load(); if (alive()) draw(); };
  function draw() {
    const open = leads.filter(l => l.type === 'sell' && !['done', 'lost'].includes(l.status)), R = biz.rows.filter(r => !r.sold);
    set(box, html`${head(label, '매입가와 비용은 관리자 전용 자료에만 저장되며 고객 화면으로 전달되지 않습니다.')}
      ${sec('진행 중인 매입 상담', table(['고객', '차량', '상태', '다음 연락', ''], open.map(l => [html`<b>${l.name}</b><small>${phone(l.phone)}</small>`, detailText(l) || '-', LEAD_STATUS.sell[l.status], l.nextAt || '-', html`<button class="btn" type="button" data-lead="${l.id}">열기</button>`]), { empty: empty('진행 중인 매입 상담이 없습니다') }), html`<a class="link muted" href="#/customers/sell">판매 상담 전체</a>`)}
      ${sec('보유 차량 매입 정보', table(['차량', '매입일', '매입처', { t: '매입가', n: 1 }, { t: '차량 비용', n: 1 }, { t: '판매 가격', n: 1 }, { t: '예상 수익', n: 1 }, { t: '보유', n: 1 }, ''], R.map(r => ({ id: r.v.id, cells: [html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b><small>${r.v.stockNo}</small></a>`, r.f.purchaseDate || '-', r.f.purchaseFrom || '-', r.buy != null ? man(r.buy) : html`<span class="warn">미입력</span>`, r.costs.length ? won(r.cost) : '-', man(r.v.price), signed(r.expected), r.hasBuyDate ? `${r.days}일` : html`${r.days}일<small>등록일 기준</small>`,
        html`<span class="ph__btns" style="flex-wrap:nowrap"><button class="btn" type="button" data-a="buy">매입 정보</button><button class="btn" type="button" data-a="cost">비용 추가</button></span>`] })), { empty: empty('보유 차량이 없습니다') }))}`);
  }
  box.addEventListener('click', async e => {
    const ld = e.target.closest('[data-lead]'); if (ld) return openLead(leads.find(l => l.id === ld.dataset.lead), reload);
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; const r = biz.rows.find(x => x.v.id === e.target.closest('[data-id]').dataset.id);
    if (a === 'cost') return costBox({ vehicleId: r.v.id }, biz, reload);
    const S = leads.filter(l => l.type === 'sell');
    const o = await formBox({ title: '매입 정보', sub: fullName(r.v), data: r.f, fields: [{ k: 'purchasePrice', label: '매입가', type: 'num', unit: '만원', req: 1 }, { k: 'purchaseDate', label: '매입일', type: 'date', req: 1 }, { k: 'purchaseFrom', label: '매입처', type: 'select', first: '선택', opts: ['개인 고객', '경매', '매매상사', '위탁', '기타'] }, { k: 'sellerLeadId', label: '판매 고객(상담)', type: 'select', first: '연결 안 함', opts: Object.fromEntries(S.map(l => [l.id, `${l.name} (${l.phone.slice(-4)})`])), hint: '연결하면 상담이 매입 완료로 바뀝니다.' }, { k: 'purchaseNote', label: '메모', type: 'area', rows: 2 }] });
    if (!o) return;
    await act(async () => {
      await save('vehicleFinance', r.v.id, { ...o, name: fullName(r.v), stockNo: r.v.stockNo });
      const l = S.find(x => x.id === o.sellerLeadId); if (l && l.status !== 'done') await updateLead(l.id, { status: 'done' }, `매입: ${fullName(r.v)} (${r.v.stockNo})`);
    }, '저장했습니다'); reload();
  });
  draw();
}
