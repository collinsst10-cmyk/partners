// 판매 관리: 가격·상태는 차량 원본을, 최종 판매가는 관리자 전용 손익 자료를 바꾼다
import { $, html, set, num, man } from '../../js/core/util.js';
import { STATUS, fullName, priceWarning } from '../../js/core/model.js';
import * as api from './api.js';
import { loadBiz, list, listLeads, save, today } from './data.js';
import { saveCustomer } from './suite.js';
import { head, empty, table, formBox, act, signed, confirmBox, go } from './kit.js';
import { opts } from './ui.js';
import { confirmStatus } from './vehicles.js';

export default async function (box, { label, alive }) {
  let biz, leads, custs = [], f = 'open';
  const load = async () => { [biz, leads, custs] = await Promise.all([loadBiz(), listLeads().catch(() => []), list('customers').catch(() => [])]); };
  await load();
  const reload = async () => { await load(); if (alive()) draw(); };
  const T = { open: '판매 중', need: '판매가 입력 필요', sold: '판매 완료' };
  const inT = { open: r => !r.sold, need: r => r.sold && r.sale == null, sold: r => r.sold };
  set(box, html`${head(label, '가격과 상태는 고객용 홈페이지에 바로 반영됩니다. 매입가와 수익은 관리자만 볼 수 있습니다.')}<div class="tabs" id="tabs" role="group" aria-label="분류"></div><div class="sec" id="list"></div>`);
  function draw() {
    set($('#tabs', box), html`${Object.entries(T).map(([k, l]) => html`<button type="button" data-f="${k}" aria-pressed="${f === k}">${l} <b>${biz.rows.filter(inT[k]).length}</b></button>`)}`);
    const R = biz.rows.filter(inT[f]);
    set($('#list', box), table(['차량', '판매 상태', '공개', { t: '판매 가격', n: 1 }, { t: f === 'open' ? '예상 수익' : '확정 수익', n: 1 }, { t: '보유', n: 1 }, ''], R.map(r => ({ id: r.v.id, cells: [html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b><small>${r.v.stockNo}</small></a>`,
      html`<select data-st aria-label="${fullName(r.v)} 판매 상태">${opts(STATUS, r.v.status)}</select>`, r.v.published ? html`<span class="good">공개 중</span>` : html`<span class="muted">비공개</span>`,
      r.sold ? html`${r.sale != null ? man(r.sale) : html`<span class="warn">미입력</span>`}<small>표시가 ${man(r.v.price)}</small>` : html`<button class="btn" type="button" data-a="price">${man(r.v.price)}</button>`,
      r.sold ? signed(r.profit) : r.expected == null ? html`<span class="muted">매입가 미입력</span>` : signed(r.expected), `${r.days}일`,
      r.sold ? html`<button class="btn" type="button" data-a="sale">판매 정보</button>` : ''] })), { empty: empty(f === 'need' ? '입력할 차량이 없습니다' : '해당하는 차량이 없습니다') }));
  }
  const R = e => biz.rows.find(r => r.v.id === e.target.closest('[data-id]')?.dataset.id);
  async function saleBox(r) {
    const buyers = leads.filter(l => l.type !== 'sell');
    const o = await formBox({ title: '판매 정보', sub: fullName(r.v), data: { salePrice: r.f.salePrice ?? r.v.price, saleDate: r.f.saleDate || today(), buyerLeadId: r.f.buyerLeadId || '', customerId: r.f.customerId || '', contractDate: r.f.contractDate || '', saleNote: r.f.saleNote || '' },
      fields: [{ k: 'contractDate', label: '계약일', type: 'date' }, { k: 'customerId', label: '구매 고객', type: 'select', first: '연결 안 함', opts: Object.fromEntries(custs.map(c => [c.id, `${c.name} (${String(c.phone || '').slice(-4) || '번호 없음'})`])), hint: '연결하면 고객 단계가 출고 완료로 바뀝니다.' }, { k: 'salePrice', label: '최종 판매가', type: 'num', unit: '만원', req: 1 }, { k: 'saleDate', label: '출고일', type: 'date', req: 1 }, { k: 'buyerLeadId', label: '구매 고객(상담)', type: 'select', first: '연결 안 함', opts: Object.fromEntries(buyers.map(l => [l.id, `${l.name} (${l.phone.slice(-4)})`])), w: 1, hint: '연결하면 유입 경로별 계약 성과에 반영되고, 상담 상태가 출고 완료로 바뀝니다.' }, { k: 'saleNote', label: '메모', type: 'area', rows: 2 }] });
    if (!o) return;
    await act(async () => {
      await save('vehicleFinance', r.v.id, { ...o, name: fullName(r.v), stockNo: r.v.stockNo });
      const l = buyers.find(x => x.id === o.buyerLeadId); if (l && l.status !== 'done') await (await import('./data.js')).updateLead(l.id, { status: 'done' }, `출고: ${fullName(r.v)}`);
      const c = custs.find(x => x.id === o.customerId); if (c && c.stage !== 'delivered') await saveCustomer(c.id, { stage: 'delivered', stageAt: Date.now() }, { text: `출고: ${fullName(r.v)} (${r.v.stockNo})`, kind: 'stage', from: c.stage, to: 'delivered' });
    }, '저장했습니다'); reload();
  }
  box.addEventListener('change', async e => {
    if (!('st' in e.target.dataset)) return; const r = R(e), to = e.target.value;
    if (!await confirmStatus(r.v, to) || !await act(() => api.quick(r.v.id, { status: to }), `${STATUS[to]}(으)로 변경했습니다`)) return draw();
    await reload(); if (to === 'sold') { const x = biz.rows.find(y => y.v.id === r.v.id); if (x) saleBox(x); }
  });
  box.addEventListener('click', async e => {
    const t = e.target.closest('[data-f]'); if (t) { f = t.dataset.f; return draw(); }
    const a = e.target.closest('[data-a]')?.dataset.a, r = a && R(e); if (!r) return;
    if (a === 'sale') return saleBox(r);
    const o = await formBox({ title: '판매 가격 수정', sub: fullName(r.v), data: { p: r.v.price }, fields: [{ k: 'p', label: '판매 가격', type: 'num', unit: '만원', req: 1, check: v => v > 0 ? '' : '가격을 입력해 주세요.' }, { k: 'why', label: '변경 이유(관리자 전용)', w: 1 }] });
    if (!o) return; const w = priceWarning(o.p);
    if (w && !await confirmBox('가격을 확인해 주세요', `${num(o.p)}만원. ${w}`, '이 가격으로 저장')) return;
    if (await act(() => api.quick(r.v.id, { price: o.p }, undefined, o.why), '가격을 수정했습니다')) reload();
  });
  draw();
}
