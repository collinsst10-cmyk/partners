// PARTNERS MEMBERS 관리: 구매 고객 인증·초대, 회원별 구매 차량·서류·관리 기록, 회원 요청(견적·예약·상담), 회원 상품·혜택, 지인 추천, 회원 사업 분석.
// 승인(status verified)·차량(cars)·서류·기록·상품은 관리자만 쓸 수 있다(firestore.rules members·memberCatalog·memberRequests, storage.rules memberDocs).
// 고객 화면에는 여기서 넣은 확인된 값만 보인다. 시세·추천 보상·회원가도 여기서 넣은 것만.
import { html, set, toast, uid, toMs, copyText, num } from '../../js/core/util.js';
import { fullName, LEAD_STATUS } from '../../js/core/model.js';
import { isBoss } from './api.js';
import { list, save, remove, listLeads, updateLead, dayOf, today, memberCar, nextMemberNo } from './data.js';
import * as api from './api.js';
import { head, empty, table, formBox, act, sec, confirmBox, kpis } from './kit.js';
import { phone } from './customers.js';

const ST = { pending: '승인 대기', verified: '구매 인증', revoked: '해제' };
const KIND = { tire: '타이어', care: '차량 관리', battery: '배터리', talk: '전용 상담', value: '차량 가치 상담', sell: '내 차 판매', switch: '교체·재구매', service: '서비스', benefit: '혜택' };
const RS = { new: '접수', doing: '진행 중', booked: '예약 확정', done: '완료', cancel: '취소' };
import { CARE as CARE_KIND, NEXT_M } from '../../js/core/caresched.js'; // 테슬라 공식 관리 주기(회원 CARE·업무앱과 같은 기준)
const addMonths = (d, m) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + m); return x.toISOString().slice(0, 10); };
const CAT_KIND = { tire: '타이어 제품', service: '관리·제휴 서비스', benefit: '회원 혜택' };
const SVC_CAT = { wash: '세차·디테일링', coat: '광택·코팅', goods: '차량용품', partner: '협력 정비·제휴' };
const digits = s => String(s || '').replace(/\D/g, '');
const SITE = new URL('../../', import.meta.url).href;
const d8 = t => t ? dayOf(toMs(t) || Date.parse(t)) : '-';

export default async function (box, { label, alive, p = {}, q }) {
  const tab = p.tab || 'members';
  let M = [], V = [], C = [], F = [], R = [], CAT = [], L = [], INV = [], sel = null;
  const load = async () => {
    const safe = (x, d = []) => x.catch(e => { console.error(e); return d; });
    [M, V, C, F, R, CAT, L, INV] = await Promise.all([list('members'), api.listVehicles(), safe(list('customers')), safe(list('vehicleFinance')), safe(list('memberRequests')), safe(list('memberCatalog')),
      tab === 'ref' || tab === 'stat' ? safe(listLeads()) : [], tab === 'members' ? safe(list('memberInvites')) : []]);
    R.sort((a, b) => toMs(b.at) - toMs(a.at));
  };
  const reload = async () => { await load(); if (alive()) draw(); };
  await load();
  const name = id => M.find(m => m.id === id)?.name || '-';
  const nextNo = () => nextMemberNo(M, INV);
  const refCode = () => uid(6).toUpperCase();

  // 구매 차량 요약: 판매 기록(vehicleFinance)의 출고일·판매가, 차량의 연식·주행거리·배터리 진단을 그대로 옮긴다
  async function snap(vid) {
    const v = V.find(x => x.id === vid); if (!v) return null; const f = F.find(x => x.id === vid) || {};
    let img = ''; try { img = await api.coverPhoto(v); } catch { /* 사진 없이 */ }
    return memberCar(v, f, img, fullName(v));
  }
  const carOpts = () => Object.fromEntries([...V].sort((a, b) => (b.status === 'sold') - (a.status === 'sold')).map(v => [v.id, `${fullName(v)} · ${v.stockNo || ''}${v.status === 'sold' ? ' (판매 완료)' : ''}`]));
  // 연락처가 같은 고객의 판매 기록 차량을 먼저 고른다
  const guessCar = ph => { const cu = C.find(c => digits(c.phone) && digits(c.phone) === digits(ph)); return cu && F.find(f => f.customerId === cu.id)?.id || ''; };

  function draw() {
    if (tab === 'members') return sel ? detail(M.find(m => m.id === sel)) : members();
    ({ req: requests, cat: catalog, ref: referrals, stat: stats })[tab]?.();
  }

  /* ---------- 회원 인증 ---------- */
  function members() {
    const pend = M.filter(m => m.status === 'pending'), ok = M.filter(m => m.status === 'verified'), open = INV.filter(i => !i.used && toMs(i.exp) > Date.now());
    const row = m => ({ id: m.id, cells: [html`<b>${m.name || '-'}</b><small>${[m.email, m.memberNo].filter(Boolean).join(' · ')}</small>`, phone(m.phone || ''), m.note || '-', (m.cars || []).map(c => c.name).join(', ') || '-', ST[m.status] || '가입만',
      html`<span class="ph__btns">${m.status === 'verified' ? html`<button class="btn btn--main" type="button" data-a="open">관리</button>` : html`<button class="btn btn--main" type="button" data-a="ok">확인 후 승인</button>`}</span>`] });
    const cols = ['회원', '연락처', '요청 메모', '구매 차량', '상태', ''];
    set(box, html`${head(label, '판매 기록과 이름·연락처가 맞는지 확인한 뒤 승인하세요. 초대 링크를 보내면 고객이 휴대전화 인증만으로 바로 인증됩니다.', html`<button class="btn btn--main" type="button" data-a="invite">구매 인증 초대 링크</button>`)}
      ${sec(`승인 대기 ${pend.length}`, table(cols, pend.map(row), { empty: empty('승인 대기 중인 요청이 없습니다') }))}
      ${sec(`구매 인증 회원 ${ok.length}`, table(cols, ok.map(row), { empty: empty('아직 인증한 회원이 없습니다') }))}
      ${open.length ? sec(`사용 전 초대 ${open.length}`, table(['고객', '차량', '기한', ''], open.map(i => ({ id: i.id, cells: [html`<b>${i.name}</b><small>${phone(i.phone)}</small>`, (i.cars || []).map(c => c.name).join(', '), d8(i.exp), html`<span class="ph__btns"><button class="btn" type="button" data-a="invcopy">링크 복사</button><button class="btn" type="button" data-a="invdel">취소</button></span>`] })))) : ''}`);
  }

  /* 회원 한 명: 차량별 정보·다음 일정·기록·서류 */
  async function detail(m) {
    if (!m) { sel = null; return members(); }
    let recs = []; try { recs = (await list(`members/${m.id}/care`)).sort((a, b) => String(b.date).localeCompare(String(a.date))); } catch (e) { console.error(e); }
    if (!alive()) return;
    const carBox = c => html`<article class="card" data-car="${c.id}" style="padding:16px;display:grid;gap:6px">
      <b>${c.name}</b><small class="muted">${[c.year && `${c.year}년식`, c.stockNo, c.purchasedAt && `구매 ${c.purchasedAt}`, c.price && `${num(c.price)}만원`, c.km != null && `${num(c.km)}km`].filter(Boolean).join(' · ')}</small>
      <small>타이어 ${[c.tire?.front, c.tire?.rear].filter(Boolean).join(' / ') || '<미확인>'} · 배터리 ${c.battery?.soh ? `SOH ${c.battery.soh}%` : '<미확인>'}${c.tradeEst ? ` · 예상 매입가 ${num(c.tradeEst)}만원` : ''}${c.value?.price ? ` · 참고 시세 ${num(c.value.price)}만원(${c.value.source})` : ''}</small>
      <small>다음 일정: ${(c.next || []).map(n => `${n.t} ${n.due}`).join(', ') || '없음'}${m.odo?.[c.id] ? ` · 고객 입력 주행거리 ${num(m.odo[c.id].km)}km` : ''}</small>
      <span class="ph__btns"><button class="btn" type="button" data-a="carinfo">차량 정보</button><button class="btn" type="button" data-a="next">다음 일정</button><button class="btn" type="button" data-a="rec">기록 추가</button><button class="btn" type="button" data-a="doc">서류 올리기</button><button class="btn" type="button" data-a="value">시세·매입가</button></span></article>`;
    set(box, html`${head(`${m.name} 회원`, [m.email, phone(m.phone || ''), m.memberNo || '회원번호 없음', `추천 코드 ${m.refCode || '-'}`, m.notify && '알림 동의'].filter(Boolean).join(' · '),
      html`<button class="btn" type="button" data-a="back">목록</button><button class="btn" type="button" data-a="car">차량 추가</button><button class="btn" type="button" data-a="off">인증 해제</button>`)}
      ${sec('구매 차량', html`<div style="display:grid;gap:12px">${(m.cars || []).map(carBox)}</div>`)}
      ${sec(`서류 ${(m.docs || []).length}`, table(['서류', '차량', '등록일', ''], (m.docs || []).map((d, i) => ({ id: String(i), cells: [d.name, (m.cars || []).find(c => c.id === d.carId)?.name || '-', d8(d.at), html`<span class="ph__btns"><button class="btn" type="button" data-a="docopen">열기</button><button class="btn" type="button" data-a="docdel">삭제</button></span>`] })), { empty: empty('등록한 서류가 없습니다', '계약서·성능점검기록부 등은 이 회원만 열 수 있습니다.') }))}
      ${sec(`관리·정비 기록 ${recs.length}`, table(['날짜', '차량', '종류', '내용', ''], recs.map(r => ({ id: r.id, cells: [r.date || '-', (m.cars || []).find(c => c.id === r.carId)?.name || '-', r.title || CARE_KIND[r.kind] || '-', [r.km && `${num(r.km)}km`, r.soh && `SOH ${r.soh}%`, r.method, r.note].filter(Boolean).join(' · ') || '-', html`<button class="btn" type="button" data-a="recdel">삭제</button>`] })), { empty: empty('기록이 없습니다') }))}
      <input type="file" id="docFile" accept="application/pdf,image/jpeg,image/png,image/webp" hidden>`);
    box._m = m;
  }
  const saveCars = (m, cars) => act(() => save('members', m.id, { cars }), '저장했습니다');
  const patchCar = (m, id, patch) => (m.cars || []).map(c => c.id === id ? Object.fromEntries(Object.entries({ ...c, ...patch }).filter(([, v]) => v !== '' && v != null)) : c);

  /* ---------- 회원 요청 ---------- */
  function requests() {
    const open = R.filter(r => !['done', 'cancel'].includes(r.status)), rest = R.filter(r => ['done', 'cancel'].includes(r.status)).slice(0, 50);
    const row = r => ({ id: r.id, cells: [d8(r.at), html`<b>${r.name || name(r.uid)}</b><small>${phone(r.phone || '')}</small>`, KIND[r.kind] || r.kind, [r.carName, r.itemName].filter(Boolean).join(' · ') || '-', r.note || '-',
      html`${RS[r.status] || r.status}${r.amount ? html`<small>확정 ${num(r.amount)}만원</small>` : r.quote ? html`<small>예상 ${num(r.quote)}만원</small>` : ''}`, html`<button class="btn ${r.status === 'new' ? 'btn--main' : ''}" type="button" data-a="rq">처리</button>`] });
    const cols = ['접수일', '회원', '종류', '차량·상품', '내용', '상태', ''];
    set(box, html`${head(label, '회원이 MY TESLA에서 보낸 견적·예약·상담 요청입니다. 처리 결과와 답변은 회원의 상담·예약 이력에 보입니다.')}
      ${sec(`처리할 요청 ${open.length}`, table(cols, open.map(row), { empty: empty('처리할 요청이 없습니다') }))}${sec('처리 끝난 요청', table(cols, rest.map(row), { empty: empty('아직 없습니다') }))}`);
  }

  /* ---------- 회원 상품·혜택 ---------- */
  function catalog() {
    const cfg = CAT.find(c => c.id === 'config') || {}, items = CAT.filter(c => c.id !== 'config');
    const sub = c => [c.brand, c.size, c.kind === 'service' && SVC_CAT[c.cat], c.desc].filter(Boolean).join(' · ');
    set(box, html`${head(label, '켠 항목만 인증 회원에게 보입니다. 확정된 상품·가격·혜택만 켜 주세요. 타이어는 회원 차량의 실제 장착 규격과 같은 규격만 보입니다.',
      html`<button class="btn" type="button" data-a="cfg">지인 추천 설정</button><button class="btn btn--main" type="button" data-a="catnew">항목 추가</button>`)}
      <p class="note">지인 추천: <b>${cfg.referOn ? '켜짐' : '꺼짐'}</b>${cfg.referText ? ` · ${cfg.referText}` : ''}</p>
      ${Object.entries(CAT_KIND).map(([k, t]) => sec(t, table(['이름', '내용', '정가', '회원가', '공개', ''], items.filter(c => c.kind === k).map(c => ({ id: c.id, cells: [html`<b>${c.name}</b>${c.img ? html`<small>사진 있음</small>` : ''}`, sub(c) || '-', c.price ? `${num(c.price)}원` : '-', c.memberPrice ? `${num(c.memberPrice)}원` : '-', c.on ? '공개' : '숨김',
        html`<span class="ph__btns"><button class="btn" type="button" data-a="catedit">수정</button><button class="btn" type="button" data-a="catimg">사진</button></span>`] })), { empty: empty('등록한 항목이 없습니다') })))}
      <input type="file" id="catFile" accept="image/jpeg,image/png,image/webp" hidden>`);
  }

  /* ---------- 지인 추천: 추천 링크(?ref=코드)로 들어온 상담 ---------- */
  function referrals() {
    const by = Object.fromEntries(M.filter(m => m.refCode).map(m => [m.refCode, m]));
    const rows = L.filter(l => l.src?.source === 'referral' && l.src.content);
    const RF = { contract: '계약 확인', paid: '혜택 지급' };
    set(box, html`${head(label, '회원 추천 링크로 들어온 상담입니다. 실제 계약을 확인한 뒤 혜택을 지급하세요. 같은 고객(연락처)에는 한 번만 지급됩니다.')}
      ${kpis([['추천 상담', rows.length], ['계약 확인', rows.filter(l => l.refState).length], ['혜택 지급', rows.filter(l => l.refState === 'paid').length]])}
      ${sec('추천 상담', table([{ t: '접수일', nw: 1 }, '추천 회원', { t: '상담 고객', nw: 1 }, { t: '상담 상태', nw: 1 }, '추천 처리', ''], rows.map(l => ({ id: l.id, cells: [d8(l.createdAt), by[l.src.content] ? `${by[l.src.content].name} (${l.src.content})` : `${l.src.content} (회원 없음)`, html`<b>${l.name}</b><small>${phone(l.phone)}</small>`, LEAD_STATUS[l.type]?.[l.status] || l.status || '-', RF[l.refState] || '-',
        html`<span class="ph__btns">${!l.refState ? html`<button class="btn" type="button" data-a="refok">계약 확인</button>` : l.refState === 'contract' ? html`<button class="btn btn--main" type="button" data-a="refpay">혜택 지급</button>` : ''}</span>`] })), { empty: empty('추천 링크로 들어온 상담이 없습니다') }))}`);
  }

  /* ---------- 회원 사업 분석: 확정(완료·금액 입력)과 예상(견적)을 나눈다 ---------- */
  function stats() {
    const ok = M.filter(m => m.status === 'verified'), act90 = new Set(R.filter(r => toMs(r.at) > Date.now() - 90 * 864e5).map(r => r.uid));
    const isP = r => r.itemId && CAT.find(c => c.id === r.itemId)?.cat === 'partner';
    const sum = a => a.reduce((s, r) => s + (+r.amount || 0), 0), done = R.filter(r => r.status === 'done');
    const svc = done.filter(r => ['tire', 'care', 'battery', 'service', 'benefit'].includes(r.kind) && !isP(r)), part = done.filter(isP);
    const est = R.filter(r => !['done', 'cancel'].includes(r.status)).reduce((s, r) => s + (+r.quote || 0), 0);
    const refs = L.filter(l => l.src?.source === 'referral');
    set(box, html`${head(label, isBoss() ? '실제 처리 기록만 셉니다. 확정 매출 = 완료 요청에 입력한 금액, 예상 = 진행 중 요청의 견적 금액.' : '실제 처리 기록만 셉니다.')}
      ${kpis([['구매 인증 회원', ok.length], ['활성 회원 (90일 요청)', act90.size], ...(isBoss() ? [['서비스 매출 (확정)', `${num(sum(svc))}만원`], ['서비스 매출 (예상)', `${num(est)}만원`], ['제휴 수익 (확정)', `${num(sum(part))}만원`]] : []),
        ['재매입·가치 상담', R.filter(r => ['value', 'sell'].includes(r.kind)).length], ['교체·재구매 상담', R.filter(r => r.kind === 'switch').length], ['재구매 회원 (차량 2대 이상)', ok.filter(m => (m.cars || []).length > 1).length], ['지인 추천 계약', refs.filter(l => l.refState).length]])}
      ${sec('요청 종류별', table(['종류', '전체', '완료', ...(isBoss() ? ['확정 금액'] : [])], Object.entries(KIND).map(([k, t]) => { const a = R.filter(r => r.kind === k); return { id: k, cells: [t, a.length, a.filter(r => r.status === 'done').length, ...(isBoss() ? [`${num(sum(a.filter(r => r.status === 'done')))}만원`] : [])] }; })))}`);
  }

  // 구매 인증 초대. pre = 판매 관리에서 넘긴 { vid, name, phone }(v5.50 판매 완료 → 오너 연결). 같은 차량의 사용 전 초대·인증 회원이 있으면 새로 만들지 않는다
  async function invite(pre = {}) {
    if (pre.vid) {
      const has = INV.find(i => !i.used && toMs(i.exp) > Date.now() && (i.cars || []).some(c => c.id === pre.vid)), mem = M.find(m => m.status === 'verified' && (m.cars || []).some(c => c.id === pre.vid));
      if (mem) return toast(`이미 ${mem.name || ''} 회원의 구매 차량으로 인증되어 있습니다`, '');
      if (has) { if (await confirmBox('이미 보낸 초대가 있습니다', `${has.name} 고객에게 만든 초대(14일 안에 사용)가 있습니다. 링크를 다시 복사할까요?`, '링크 복사')) { await copyText(`${SITE}club/?invite=${has.id}`); toast('복사했습니다', 'good'); } return; }
    }
    const o = await formBox({ title: '구매 인증 초대 링크', sub: '고객이 링크에서 이 번호로 휴대전화 인증하면 아래 차량으로 바로 인증됩니다. 한 번만, 14일 안에 쓸 수 있습니다.', data: { name: pre.name || '', phone: pre.phone || '', vid: pre.vid || '' },
      fields: [{ k: 'name', label: '구매자 이름', req: 1, max: 40 }, { k: 'phone', label: '연락처', req: 1, ph: '010-0000-0000' }, { k: 'vid', label: '구매 차량', type: 'select', first: '선택', opts: carOpts(), req: 1, w: 1 }], ok: '링크 만들기' });
    if (!o) return; const ph = digits(o.phone); if (!/^0\d{8,11}$/.test(ph)) return toast('연락처를 확인해 주세요', 'bad');
    const car = await snap(o.vid); if (!car) return; const cu = C.find(c => digits(c.phone) === ph), t = uid(24);
    const d = { name: o.name, phone: ph, cars: [car], memberNo: nextNo(), refCode: refCode(), used: false, exp: new Date(Date.now() + 14 * 864e5) }; if (cu) d.customerId = cu.id;
    if (await act(() => save('memberInvites', t, d))) { await copyText(`${SITE}club/?invite=${t}`); toast('초대 링크를 복사했습니다. 문자·카카오톡으로 보내 주세요', 'good'); reload(); }
  }

  /* ---------- 클릭 ---------- */
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const rid = e.target.closest('[data-id]')?.dataset.id, cid = e.target.closest('[data-car]')?.dataset.car, m = box._m && sel ? box._m : M.find(x => x.id === rid);
    if (a === 'back') { sel = null; return draw(); }
    if (a === 'open') { sel = rid; return draw(); }
    if (a === 'invite') return invite();
    if (a === 'invcopy') { await copyText(`${SITE}club/?invite=${rid}`); return toast('복사했습니다', 'good'); }
    if (a === 'invdel') { if (await act(() => remove('memberInvites', rid), '취소했습니다')) reload(); return; }
    if (a === 'off') { if (await confirmBox('구매 인증 해제', `${m.name} 회원의 MY TESLA 이용을 멈춥니다.`, '해제', true) && await act(() => save('members', m.id, { status: 'revoked' }), '해제했습니다')) { sel = null; reload(); } return; }
    if (a === 'ok' || a === 'car') {
      const cust = C.find(c => digits(c.phone) && digits(c.phone) === digits(m.phone));
      const o = await formBox({ title: a === 'ok' ? '구매 고객 승인' : '구매 차량 추가', sub: `${m.name} · ${phone(m.phone || '')}${cust ? ` · 고객 관리의 '${cust.name}'과 연결됩니다` : ''}`,
        fields: [{ k: 'vid', label: '구매 차량', type: 'select', first: '선택', opts: carOpts(), req: 1 }], data: { vid: guessCar(m.phone) }, ok: a === 'ok' ? '승인' : '추가' });
      if (!o) return;
      const car = await snap(o.vid); if (!car) return toast('차량을 찾지 못했습니다', 'bad');
      const patch = { cars: [...(m.cars || []).filter(c => c.id !== car.id), car], status: 'verified', verifiedBy: api.currentUser()?.email || '' };
      if (!m.verifiedAt) patch.verifiedAt = Date.now(); if (!m.memberNo) patch.memberNo = nextNo(); if (!m.refCode) patch.refCode = refCode(); if (cust) patch.customerId = cust.id;
      if (await act(() => save('members', m.id, patch), a === 'ok' ? '승인했습니다' : '차량을 추가했습니다')) reload();
      return;
    }
    const c = (m?.cars || []).find(x => x.id === cid);
    if (a === 'carinfo') {
      const o = await formBox({ title: '구매 차량 정보', sub: `${c.name} · 고객 MY TESLA에 보이는 값입니다. 확인한 값만 넣어 주세요.`, data: { purchasedAt: c.purchasedAt, deliveredAt: c.deliveredAt, price: c.price, km: c.km, trim: c.trim, tf: c.tire?.front, tr: c.tire?.rear, tat: c.tire?.at, soh: c.battery?.soh, sat: c.battery?.at, sm: c.battery?.method, warranty: c.warranty },
        fields: [{ k: 'purchasedAt', label: '구매일', type: 'date' }, { k: 'deliveredAt', label: '출고일', type: 'date' }, { k: 'price', label: '구매 가격', type: 'num', unit: '만원' }, { k: 'km', label: '구매 당시 주행거리', type: 'num', unit: 'km' }, { k: 'trim', label: '세부 등급' },
          { k: 'tf', label: '타이어 규격 (앞)', ph: '255/45R19', hint: '실제 장착 타이어에서 확인한 규격' }, { k: 'tr', label: '타이어 규격 (뒤)', ph: '앞과 같으면 비움' }, { k: 'tat', label: '타이어 규격 확인일', type: 'date' },
          { k: 'soh', label: '배터리 SOH', type: 'num', unit: '%' }, { k: 'sat', label: '배터리 진단일', type: 'date' }, { k: 'sm', label: '진단 방법', ph: '예: 서비스센터 진단' }, { k: 'warranty', label: '확인된 배터리 보증', w: 1, ph: '예: 2031-05까지 또는 192,000km' }] });
      if (!o) return;
      const tire = o.tf ? { front: o.tf, ...(o.tr && o.tr !== o.tf ? { rear: o.tr } : {}), ...(o.tat ? { at: o.tat } : {}) } : null, battery = o.soh ? { soh: o.soh, at: o.sat || '', method: o.sm || '' } : null;
      if (await saveCars(m, patchCar(m, cid, { purchasedAt: o.purchasedAt, deliveredAt: o.deliveredAt, price: o.price, km: o.km, trim: o.trim, tire, battery, warranty: o.warranty }))) reload();
      return;
    }
    if (a === 'value') {
      const v = c.value || {};
      const o = await formBox({ title: '시세·예상 매입가', sub: '시세는 실제 출처가 있을 때만 넣어 주세요. 비우면 고객에게 시세 대신 가치 상담만 보입니다.', data: { tradeEst: c.tradeEst, vp: v.price, va: v.at, vs: v.source, vc: v.cond, vh: (v.hist || []).map(h => h.join(' ')).join('\n') },
        fields: [{ k: 'tradeEst', label: '내 차 예상 매입가', type: 'num', unit: '만원', hint: '교체 차량의 예상 추가 비용 계산에 쓰고, 고객에게는 예상 금액으로 표시됩니다.' }, { k: 'vp', label: '현재 참고 시세', type: 'num', unit: '만원' }, { k: 'va', label: '시세 기준일', type: 'date' }, { k: 'vs', label: '시세 출처', ph: '예: 시장분석 같은 모델 평균' }, { k: 'vc', label: '비교 조건', ph: '예: 같은 연식·주행 ±1만km' },
          { k: 'vh', label: '기간별 시세 (한 줄에 날짜 금액)', type: 'area', rows: 3, hint: '예: 2026-10-01 4200' }] });
      if (!o) return;
      if (o.vp && !(o.va && o.vs)) return toast('시세는 기준일과 출처를 함께 넣어 주세요', 'bad');
      const hist = String(o.vh || '').split('\n').map(l => l.trim().split(/\s+/)).filter(x => Date.parse(x[0]) && +x[1] > 0).map(x => [x[0], +x[1]]);
      if (await saveCars(m, patchCar(m, cid, { tradeEst: o.tradeEst, value: o.vp ? { price: o.vp, at: o.va, source: o.vs, ...(o.vc ? { cond: o.vc } : {}), ...(hist.length ? { hist } : {}) } : null }))) reload();
      return;
    }
    if (a === 'next') {
      const o = await formBox({ title: '다음 관리 일정', sub: `${c.name} · 제조사 권장 기준이나 실제 점검 결과로 정한 일정만 넣어 주세요.`, data: { t: (c.next || []).map(n => `${n.t} | ${n.due}`).join('\n') },
        fields: [{ k: 't', label: '한 줄에 하나: 항목 | 예정일', type: 'area', rows: 5, hint: '예: 타이어 위치 교환 | 2027-03-15' }] });
      if (!o) return;
      const old = Object.fromEntries((c.next || []).map(n => [n.t, n.from]));
      const next = String(o.t || '').split('\n').map(l => l.split('|').map(s => s.trim())).filter(x => x[0] && Date.parse(x[1])).slice(0, 8).map(([t, due]) => ({ t, due, from: old[t] || today() }));
      if (await saveCars(m, patchCar(m, cid, { next }))) reload();
      return;
    }
    if (a === 'rec') {
      const o = await formBox({ title: '관리·정비 기록 추가', sub: c.name, data: { date: today() },
        fields: [{ k: 'kind', label: '종류', type: 'select', opts: CARE_KIND, req: 1 }, { k: 'date', label: '날짜', type: 'date', req: 1 }, { k: 'title', label: '제목 (비우면 종류)' }, { k: 'km', label: '주행거리', type: 'num', unit: 'km' },
          { k: 'soh', label: '배터리 SOH (배터리 진단)', type: 'num', unit: '%' }, { k: 'method', label: '진단·작업 방법' }, { k: 'note', label: '메모 (회원에게 보임)', type: 'area', rows: 2 }, { k: 'due', label: '다음 예정일 (같은 항목 일정 갱신)', type: 'date' }] });
      if (!o) return;
      const r = { carId: cid, kind: o.kind, date: o.date, ...(o.title ? { title: o.title } : {}), ...(o.km ? { km: o.km } : {}), ...(o.soh ? { soh: o.soh } : {}), ...(o.method ? { method: o.method } : {}), ...(o.note ? { note: o.note } : {}) };
      const t = o.title || CARE_KIND[o.kind], patch = {};
      const nm = NEXT_M[o.kind], nt = o.title || CARE_KIND[nm?.t || o.kind], due = o.due || (nm ? addMonths(o.date, nm.m) : ''); // 비우면 테슬라 주기로 자동
      if (due) patch.next = [...(c.next || []).filter(n => n.t !== nt), { t: nt, due, from: o.date }];
      if (o.kind === 'battery' && o.soh) patch.battery = { soh: o.soh, at: o.date, method: o.method || '' };
      if (await act(async () => { await save(`members/${m.id}/care`, null, r); if (Object.keys(patch).length) await save('members', m.id, { cars: patchCar(m, cid, patch) }); }, '기록했습니다')) reload();
      return;
    }
    if (a === 'recdel') { if (await confirmBox('기록 삭제', '이 기록을 지웁니다.', '삭제', true) && await act(() => remove(`members/${m.id}/care`, rid), '지웠습니다')) reload(); return; }
    if (a === 'doc') {
      const inp = box.querySelector('#docFile'); inp.value = '';
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return; if (f.size > 10 * 1024 * 1024) return toast('10MB 이하 파일만 올릴 수 있습니다', 'bad');
        const o = await formBox({ title: '서류 이름', sub: `${c.name} · 이 회원만 열 수 있습니다.`, fields: [{ k: 'name', label: '서류 이름', req: 1, ph: '예: 매매 계약서, 성능점검기록부' }] }); if (!o) return;
        if (await act(async () => { const path = await api.uploadMemberDoc(m.id, f); await save('members', m.id, { docs: [...(m.docs || []), { name: o.name, path, carId: cid, at: Date.now() }] }); }, '올렸습니다')) reload();
      };
      return inp.click();
    }
    if (a === 'docopen') { const w = window.open('', '_blank'); try { const u = await api.adminUrl(m.docs[+rid].path); if (w) w.location.href = u; } catch (x) { w?.close(); toast('열지 못했습니다', 'bad'); } return; }
    if (a === 'docdel') {
      const d = m.docs[+rid]; if (!(await confirmBox('서류 삭제', `${d.name}을(를) 지웁니다. 회원도 더 볼 수 없습니다.`, '삭제', true))) return;
      if (await act(async () => { await save('members', m.id, { docs: m.docs.filter((_, i) => i !== +rid) }); await api.removeMemberDoc(d.path); }, '지웠습니다')) reload();
      return;
    }
    if (a === 'rq') {
      const r = R.find(x => x.id === rid);
      const o = await formBox({ title: `${KIND[r.kind] || '요청'} 처리`, sub: `${r.name} · ${phone(r.phone || '')} · ${[r.carName, r.itemName].filter(Boolean).join(' · ')}${r.note ? ` · "${r.note}"` : ''}`, data: { status: r.status, reply: r.reply, quote: r.quote, amount: r.amount },
        fields: [{ k: 'status', label: '상태', type: 'select', opts: RS, req: 1 }, { k: 'reply', label: '회원에게 보일 답변', type: 'area', rows: 2 }, { k: 'quote', label: '견적 (예상 매출)', type: 'num', unit: '만원' }, { k: 'amount', label: '확정 매출 (완료 시)', type: 'num', unit: '만원', hint: '실제 결제·정산된 금액만 넣어 주세요.' }] });
      if (!o) return;
      if (await act(() => save('memberRequests', rid, { status: o.status, reply: o.reply || '', quote: o.quote ?? null, amount: o.amount ?? null, doneAt: o.status === 'done' ? Date.now() : null }), '저장했습니다')) reload();
      return;
    }
    if (a === 'cfg') {
      const cfg = CAT.find(x => x.id === 'config') || {};
      const o = await formBox({ title: '지인 추천 설정', sub: '켜면 회원 BENEFITS에 추천 링크가 보입니다.', data: { referOn: cfg.referOn, referText: cfg.referText },
        fields: [{ k: 'referOn', label: '지인 추천 켜기', type: 'check' }, { k: 'referText', label: '추천 혜택 안내 (확정된 조건만)', type: 'area', rows: 2 }] });
      if (o && await act(() => save('memberCatalog', 'config', { referOn: !!o.referOn, referText: o.referText || '' }), '저장했습니다')) reload();
      return;
    }
    if (a === 'catnew' || a === 'catedit') {
      const it = a === 'catedit' ? CAT.find(x => x.id === rid) : { on: false };
      const o = await formBox({ title: a === 'catnew' ? '회원 상품·혜택 추가' : '회원 상품·혜택 수정', data: it, del: a === 'catedit',
        fields: [{ k: 'kind', label: '분류', type: 'select', opts: CAT_KIND, req: 1 }, { k: 'name', label: '이름', req: 1 }, { k: 'brand', label: '제조사 (타이어)' }, { k: 'size', label: '규격 (타이어)', ph: '255/45R19' },
          { k: 'cat', label: '서비스 종류', type: 'select', first: '-', opts: SVC_CAT }, { k: 'desc', label: '짧은 설명', w: 1 }, { k: 'price', label: '정가', type: 'num', unit: '원' }, { k: 'memberPrice', label: '회원가', type: 'num', unit: '원' },
          { k: 'req', label: '회원이 신청 버튼으로 요청 (혜택)', type: 'check' }, { k: 'on', label: '회원에게 공개', type: 'check' }] });
      if (o === 'delete') { if (await act(() => remove('memberCatalog', rid), '지웠습니다')) reload(); return; }
      if (o && await act(() => save('memberCatalog', a === 'catedit' ? rid : null, { ...o, size: (o.size || '').replace(/\s+/g, '').toUpperCase(), on: !!o.on, req: !!o.req }), '저장했습니다')) reload();
      return;
    }
    if (a === 'catimg') {
      const inp = box.querySelector('#catFile'); inp.value = '';
      inp.onchange = async () => { const f = inp.files[0]; if (!f) return; if (await act(async () => { const p = await api.uploadSite('member', f); await save('memberCatalog', rid, { img: api.siteFileUrl(p) }); }, '사진을 올렸습니다')) reload(); };
      return inp.click();
    }
    if (a === 'refok' || a === 'refpay') {
      const l = L.find(x => x.id === rid);
      if (a === 'refpay' && L.some(x => x.id !== l.id && x.refState === 'paid' && digits(x.phone) === digits(l.phone))) return toast('이 연락처는 이미 추천 혜택을 지급했습니다', 'bad');
      const mem = M.find(x => x.refCode === l.src.content);
      if (!(await confirmBox(a === 'refok' ? '계약 확인' : '혜택 지급', a === 'refok' ? `${l.name} 고객의 실제 계약을 확인했습니다.` : `${mem?.name || '추천 회원'}에게 추천 혜택을 지급했습니다. 다시 지급할 수 없습니다.`, '확인'))) return;
      if (await act(() => updateLead(rid, { refState: a === 'refok' ? 'contract' : 'paid', refMember: mem?.id || '', [a === 'refok' ? 'refContractAt' : 'refPaidAt']: Date.now() }, a === 'refok' ? '추천 계약 확인' : '추천 혜택 지급'), '저장했습니다')) reload();
    }
  });
  draw();
  // 판매 관리의 판매 완료 → 오너 연결: 고객 이름·번호는 주소에 남기지 않고 이 탭 저장소로 넘겨받는다
  if (tab === 'members' && q?.get('invite')) { let pre = {}; try { pre = JSON.parse(sessionStorage.getItem('partners.invitePre') || '{}'); sessionStorage.removeItem('partners.invitePre'); } catch { /* 없음 */ } invite(pre); }
}
