// PARTNERS CLUB 회원 인증: 구매 고객 인증 요청을 판매 기록과 맞춰 승인하고 구매 차량을 연결한다.
// 승인(status verified)·차량(cars)·고객 연결(customerId)은 관리자만 쓸 수 있다(firestore.rules members).
import { html, set, toast } from '../../js/core/util.js';
import { fullName } from '../../js/core/model.js';
import { list, save } from './data.js';
import * as api from './api.js';
import { head, empty, table, formBox, act, sec, confirmBox } from './kit.js';
import { phone } from './customers.js';

const ST = { pending: '승인 대기', verified: '구매 인증', revoked: '해제' };
const digits = s => String(s || '').replace(/\D/g, '');

export default async function (box, { label, alive }) {
  let M = [], V = [], C = [];
  const load = async () => { [M, V, C] = await Promise.all([list('members'), api.listVehicles(), list('customers').catch(() => [])]); };
  const reload = async () => { await load(); if (alive()) draw(); };
  await load();
  function draw() {
    const pend = M.filter(m => m.status === 'pending'), ok = M.filter(m => m.status === 'verified');
    const row = m => ({ id: m.id, cells: [html`<b>${m.name || '-'}</b><small>${m.email || ''}</small>`, phone(m.phone || ''), m.note || '-', (m.cars || []).map(c => c.name).join(', ') || '-', ST[m.status] || '가입만',
      html`<span class="ph__btns">${m.status === 'verified' ? html`<button class="btn" type="button" data-a="car">차량 추가</button><button class="btn" type="button" data-a="off">해제</button>` : html`<button class="btn btn--main" type="button" data-a="ok">확인 후 승인</button>`}</span>`] });
    const cols = ['회원', '연락처', '요청 메모', '구매 차량', '상태', ''];
    set(box, html`${head(label, '판매 기록과 이름·연락처가 맞는지 확인한 뒤 승인하세요. 승인한 회원만 MY TESLA에 들어갈 수 있습니다.')}
      ${sec(`승인 대기 ${pend.length}`, table(cols, pend.map(row), { empty: empty('승인 대기 중인 요청이 없습니다') }))}
      ${sec(`구매 인증 회원 ${ok.length}`, table(cols, ok.map(row), { empty: empty('아직 인증한 회원이 없습니다') }))}`);
  }
  // 구매 차량 선택: 판매 완료 차량 우선
  const carOpts = () => Object.fromEntries([...V].sort((a, b) => (b.status === 'sold') - (a.status === 'sold')).map(v => [v.id, `${fullName(v)} · ${v.stockNo || ''}${v.status === 'sold' ? ' (판매 완료)' : ''}`]));
  async function snap(vid) {
    const v = V.find(x => x.id === vid); if (!v) return null;
    let img = ''; try { img = v.cover ? await api.coverUrl(v) : ''; } catch { /* 사진 없이 */ }
    return { id: v.id, name: fullName(v), model: v.model || '', year: String(v.year || ''), stockNo: v.stockNo || '', img };
  }
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const m = M.find(x => x.id === e.target.closest('[data-id]').dataset.id); if (!m) return;
    if (a === 'off') {
      if (await confirmBox('구매 인증 해제', `${m.name} 회원의 MY TESLA 이용을 멈춥니다.`, '해제', true) && await act(() => save('members', m.id, { status: 'revoked' }), '해제했습니다')) reload();
      return;
    }
    const cust = C.find(c => digits(c.phone) && digits(c.phone) === digits(m.phone));
    const o = await formBox({ title: a === 'ok' ? '구매 고객 승인' : '구매 차량 추가', sub: `${m.name} · ${phone(m.phone || '')}${cust ? ` · 고객 관리의 '${cust.name}'과 연결됩니다` : ''}`,
      fields: [{ k: 'vid', label: '구매 차량', type: 'select', first: '선택', opts: carOpts(), req: 1 }], ok: a === 'ok' ? '승인' : '추가' });
    if (!o) return;
    const car = await snap(o.vid); if (!car) return toast('차량을 찾지 못했습니다', 'bad');
    const cars = [...(m.cars || []).filter(c => c.id !== car.id), car];
    const patch = { cars, status: 'verified', verifiedAt: Date.now(), verifiedBy: api.currentUser()?.email || '' };
    if (cust) patch.customerId = cust.id;
    if (await act(() => save('members', m.id, patch), a === 'ok' ? '승인했습니다' : '차량을 추가했습니다')) reload();
  });
  draw();
}
