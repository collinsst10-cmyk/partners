// 매입 관리: 매입 상담 → 매입 확정(보유 차량 초안 + 매입 원가) · 매입가·매입처·차량별 비용
// v5.50: 매입 확정 버튼(중복 생성 방지), 매입 정보 입력 대화상자를 판매 관리와 함께 쓴다(buyBox), 권장 매입 상한가(기존 매입 전략 계산 재사용)
import { html, set, man, uid, toast } from '../../js/core/util.js';
import { fullName, LEAD_STATUS, newVehicle, newPrivate } from '../../js/core/model.js';
import { bidCap } from '../../js/core/calc.js';
import * as api from './api.js';
import { loadBiz, listLeads, list, save, updateLead, today, getInv } from './data.js';
import { head, empty, table, formBox, act, won, signed, sec, confirmBox } from './kit.js';
import { costBox } from './finance.js';
import { openLead, detailText, phone } from './customers.js';
import { draftFromLead, buyRisk, invSettings } from './inv-calc.js';

const FROM = ['개인 고객', '경매', '매매상사', '위탁', '기타'];
// 매입 정보 입력(매입가·매입일·매입처·판매 고객). 판매 관리 상세 패널도 같은 대화상자를 쓴다
export async function buyBox(r, leads, reload) {
  const S = leads.filter(l => l.type === 'sell');
  const o = await formBox({ title: '매입 정보', sub: fullName(r.v), data: r.f, fields: [{ k: 'purchasePrice', label: '매입가', type: 'num', unit: '만원', req: 1 }, { k: 'purchaseDate', label: '매입일', type: 'date', req: 1, hint: '보유 기간은 이 날부터 계산합니다.' }, { k: 'purchaseFrom', label: '매입처', type: 'select', first: '선택', opts: FROM }, { k: 'sellerLeadId', label: '판매 고객(상담)', type: 'select', first: '연결 안 함', opts: Object.fromEntries(S.map(l => [l.id, `${l.name} (${String(l.phone || '').slice(-4)})`])), hint: '연결하면 상담이 매입 완료로 바뀝니다.' }, { k: 'purchaseNote', label: '메모', type: 'area', rows: 2 }] });
  if (!o) return false;
  const ok = await act(async () => {
    await save('vehicleFinance', r.v.id, { ...o, name: fullName(r.v), stockNo: r.v.stockNo });
    const l = S.find(x => x.id === o.sellerLeadId); if (l && l.status !== 'done') await updateLead(l.id, { status: 'done', boughtVehicleId: r.v.id }, `매입: ${fullName(r.v)} (${r.v.stockNo})`);
  }, '저장했습니다');
  if (ok) await reload?.();
  return ok;
}

// 매입 확정: 상담 고객 정보와 차량 정보를 다시 쓰고, 보유 차량(판매 준비 중·비공개)과 매입 원가를 한 번에 만든다.
// 이미 확정한 상담(boughtVehicleId) 또는 같은 상담으로 연결된 매입 기록이 있으면 새로 만들지 않고 그 차량을 연다
export async function confirmBuy(l, { rows, fin }, reload) {
  const done = l.boughtVehicleId || fin.find(f => f.sellerLeadId === l.id)?.id;
  if (done && rows.some(r => r.v.id === done)) {
    if (await confirmBox('이미 매입 확정한 상담입니다', '같은 차량을 다시 만들지 않습니다. 연결된 보유 차량을 열까요?', '차량 열기')) location.hash = `#/vehicles/${done}`;
    return;
  }
  const d = draftFromLead(l), free = rows.filter(r => !r.sold && r.buy == null && !r.v.deletedAt);
  const o = await formBox({ title: '매입 확정', sub: `${l.name} · ${detailText(l) || '차량 정보 없음'}`, ok: '매입 확정',
    data: { link: '', purchasePrice: null, purchaseDate: today(), purchaseFrom: '개인 고객' },
    fields: [{ k: 'link', label: '보유 차량', type: 'select', first: '새 차량 초안 만들기', opts: Object.fromEntries(free.map(r => [r.v.id, `${fullName(r.v)} · ${r.v.stockNo}`])), w: 1, hint: '이미 등록한 차량이면 골라 주세요. 새 초안은 판매 준비 중·비공개로 만들어집니다.' },
      { k: 'purchasePrice', label: '확정 매입가', type: 'num', unit: '만원', req: 1 }, { k: 'purchaseDate', label: '매입일', type: 'date', req: 1 },
      { k: 'purchaseFrom', label: '매입처', type: 'select', opts: FROM }, { k: 'purchaseNote', label: '메모(관리자 전용)', type: 'area', rows: 2 }] });
  if (!o) return;
  let vid = o.link;
  const ok = await act(async () => {
    if (!vid) {
      vid = uid();
      const data = Object.assign(newVehicle(), d, { stage: 'draft', status: 'preparing', published: false });
      await api.saveVehicle({ id: vid, isNew: true, data, priv: newPrivate(), media: [], removed: [] });
    }
    const v = (await api.listVehicles()).find(x => x.id === vid) || { id: vid, stockNo: '' };
    await save('vehicleFinance', vid, { purchasePrice: o.purchasePrice, purchaseDate: o.purchaseDate, purchaseFrom: o.purchaseFrom || '개인 고객', purchaseNote: o.purchaseNote || '', sellerLeadId: l.id, name: fullName(v) || [d.model, d.trim].filter(Boolean).join(' '), stockNo: v.stockNo || '' });
    await updateLead(l.id, { status: 'done', boughtVehicleId: vid }, `매입 확정: ${o.purchasePrice}만원`);
  }, '매입을 확정했습니다. 차량 등록 화면으로 이동합니다');
  if (ok) { await reload?.(); location.hash = `#/vehicles/${vid}`; }
}

// 권장 매입 상한가 = 예상 판매가 - 예상 상품화 비용 - 예상 보유 비용 - 기타 - 목표 수익(기존 매입 전략 계산 bidCap 재사용).
// 예상 판매가는 대표가 직접 넣는다. 외부 시세가 연동되지 않은 상태에서 임의 시세를 만들지 않는다
export async function capBox(l, rows) {
  const same = rows.filter(r => r.sold && r.v.model && new RegExp(r.v.model, 'i').test(l.detail?.model || ''));
  const ref = same.filter(r => r.sale != null), hold = same.filter(r => r.hasBuyDate && r.f.saleDate);
  const avg = a => a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null;
  const note = ref.length ? `자체 거래 ${ref.length}건(같은 모델 판매 완료): 평균 판매가 ${man(avg(ref.map(r => r.sale)))}${hold.length ? `, 평균 판매 기간 ${avg(hold.map(r => r.days))}일` : ''}. 연식·주행거리 차이는 반영되지 않은 단순 평균입니다.` : '같은 모델의 자체 판매 기록이 없습니다. 예상 판매가를 직접 넣어 주세요.';
  const o = await formBox({ title: '권장 매입 상한가', sub: `${detailText(l) || ''}${l.detail?.price ? ` · 고객 희망가 ${l.detail.price}` : ''}`, ok: '계산',
    fields: [{ k: 'sale', label: '예상 판매가', type: 'num', unit: '만원', req: 1, hint: note, w: 1 }, { k: 'refurb', label: '예상 상품화 비용', type: 'num', unit: '만원' }, { k: 'hold', label: '예상 보유 비용', type: 'num', unit: '만원' }, { k: 'etc', label: '기타 예상 비용', type: 'num', unit: '만원' }, { k: 'target', label: '목표 수익', type: 'num', unit: '만원', req: 1 }, { k: 'want', label: '고객 희망가', type: 'num', unit: '만원' }] });
  if (!o) return;
  const cost = (o.refurb || 0) + (o.hold || 0) + (o.etc || 0), cap = bidCap({ sale: o.sale, cost, target: o.target, reserve: 0 });
  const sc = k => bidCap({ sale: Math.round(o.sale * k), cost, target: o.target, reserve: 0 });
  const gap = o.want != null && cap != null ? o.want - cap : null;
  const risk = buyRisk(l, rows, invSettings(await getInv().catch(() => null)));
  await confirmBox('권장 매입 상한가', html`${`기준 ${man(cap)} (보수적: 판매가 -3% ${man(sc(0.97))} · 낙관적: +2% ${man(sc(1.02))}).${gap != null ? gap > 0 ? ` 고객 희망가보다 ${man(gap)} 낮습니다. 협상이 필요합니다.` : ' 고객 희망가가 상한가 안에 있습니다.' : ''} 근거: 직접 입력한 예상 판매가·비용·목표 수익${ref.length ? `, 참고 자체 거래 ${ref.length}건` : ''}. 외부 시세는 연동되지 않아 쓰지 않았습니다. 최종 판단은 대표가 합니다.`}${risk.length ? html`<b class="iv-rk__h">매입 전 확인할 점</b><ul class="iv-rk">${risk.map(x => html`<li class="${x.lv === 'warn' ? 'warn' : 'muted'}">${x.t}</li>`)}</ul>` : ''}`, '확인');
  toast('계산만 했습니다. 저장된 값은 없습니다');
}

export default async function (box, { label, alive }) {
  let biz, leads, fin;
  const load = async () => { [biz, leads, fin] = await Promise.all([loadBiz(), listLeads().catch(() => []), list('vehicleFinance').catch(() => [])]); };
  await load();
  const reload = async () => { await load(); if (alive()) draw(); };
  function draw() {
    const open = leads.filter(l => l.type === 'sell' && !['done', 'lost'].includes(l.status)), R = biz.rows.filter(r => !r.sold);
    // v5.50 PC 한 화면: 제목은 고정, 두 목록은 각자 안에서 스크롤
    box.classList.add('fit');
    set(box, html`${head(label, '매입가와 비용은 관리자 전용 자료에만 저장되며 고객 화면으로 전달되지 않습니다.')}
      <div class="fit__main pu-b">${sec(`진행 중인 매입 상담 ${open.length}건`, table([{ t: '고객', nw: 1 }, '차량', { t: '상태', nw: 1 }, { t: '다음 연락', nw: 1 }, ''], open.map(l => ({ id: l.id, cells: [html`<b>${l.name}</b><small>${phone(l.phone)}</small>`, detailText(l) || '-', LEAD_STATUS.sell[l.status], l.nextAt || '-', html`<span class="ph__btns" style="flex-wrap:nowrap"><button class="btn" type="button" data-lead="${l.id}">열기</button><button class="btn" type="button" data-cap="${l.id}">상한가 계산</button><button class="btn btn--main" type="button" data-buy="${l.id}">매입 확정</button></span>`] })), { empty: empty('진행 중인 매입 상담이 없습니다') }), html`<a class="link muted" href="#/customers/sell">판매 상담 전체</a>`)}
      ${sec(`보유 차량 매입 정보 ${R.length}대`, table(['차량', '매입일', '매입처', { t: '매입가', n: 1 }, { t: '차량 비용', n: 1 }, { t: '판매 가격', n: 1 }, { t: '예상 수익', n: 1 }, { t: '보유', n: 1 }, ''], R.map(r => ({ id: r.v.id, cells: [html`<a href="#/vehicles/${r.v.id}"><b>${fullName(r.v)}</b><small>${r.v.stockNo}</small></a>`, r.f.purchaseDate || '-', r.f.purchaseFrom || '-', r.buy != null ? man(r.buy) : html`<span class="warn">미입력</span>`, r.costs.length ? won(r.cost) : '-', man(r.v.price), signed(r.expected), r.hasBuyDate ? `${r.days}일` : html`${r.days}일<small>등록일 기준</small>`,
        html`<span class="ph__btns" style="flex-wrap:nowrap"><button class="btn" type="button" data-a="buy">매입 정보</button><button class="btn" type="button" data-a="cost">비용 추가</button></span>`] })), { empty: empty('보유 차량이 없습니다') }))}</div>`);
  }
  box.addEventListener('click', async e => {
    const ld = e.target.closest('[data-lead]'); if (ld) return openLead(leads.find(l => l.id === ld.dataset.lead), reload);
    const bu = e.target.closest('[data-buy]'); if (bu) return confirmBuy(leads.find(l => l.id === bu.dataset.buy), { rows: biz.rows, fin }, reload);
    const cp = e.target.closest('[data-cap]'); if (cp) return capBox(leads.find(l => l.id === cp.dataset.cap), biz.rows);
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; const r = biz.rows.find(x => x.v.id === e.target.closest('[data-id]').dataset.id);
    if (a === 'cost') return costBox({ vehicleId: r.v.id }, biz, reload);
    buyBox(r, leads, reload);
  });
  draw();
}
