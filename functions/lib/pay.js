// 계약금 온라인 결제(토스페이먼츠 결제위젯, 카드·간편결제). 지금은 테스트 키만 받는다(실제 돈이 나가지 않음).
// 비밀 키는 Secret Manager(pay-toss-key)에만 둔다. 금액·주문번호는 서버가 만들고 서버가 검증한다.
// 결제 기록(payments)·잠금(payLocks)은 서버만 쓴다. 환불은 관리자만.
import { randomBytes } from 'node:crypto';
import { ID_RE } from './share.js';

export class PayError extends Error { constructor(grpc, message, code = grpc) { super(message); this.grpc = grpc; this.code = code; } }
// 토스페이먼츠 문서의 공개 테스트 클라이언트 키(결제위젯). 계약 후 관리자 설정에서 바꾼다
export const DOCS_CLIENT_KEY = 'test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm';
const TEST_CK = /^test_gck_[A-Za-z0-9_]{6,80}$/, TEST_SK = /^test_gsk_[A-Za-z0-9_]{6,80}$/;
const ORDER_RE = /^pt[A-Za-z0-9_-]{22}$/, KEY_RE = /^[A-Za-z0-9_-]{6,200}$/;
const LOCK_MS = 15 * 60e3, DAY_MAX = 10;
const s = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const carName = v => [v.year, v.model, v.trim].filter(Boolean).join(' ').slice(0, 80);
const sellable = v => !!v && v.published === true && v.status === 'available' && !v.deletedAt && v.isTest !== true;

export function settingsOf(d = {}) {
  const deposit = Number.isInteger(d.deposit) && d.deposit >= 1 && d.deposit <= 1000 ? d.deposit : 100;
  const clientKey = TEST_CK.test(d.clientKey || '') ? d.clientKey : DOCS_CLIENT_KEY;
  return { enabled: d.enabled === true, deposit, amount: deposit * 10000, refundText: s(d.refundText, 600), clientKey };
}

// 매물별 계약금(만원)이 있으면 그 값, 비어 있으면 관리자 기본값
export const depositOf = (vd, c) => { const d = vd?.deposit; return Number.isInteger(d) && d >= 1 && d <= 1000 ? d : c.deposit; };

export function createPayService({ db, FieldValue, secrets, fetch, baseUrl, test }) {
  const base = baseUrl || 'https://api.tosspayments.com';
  const now = () => FieldValue.serverTimestamp();
  const P = id => db.doc(`payments/${id}`);
  const settings = async () => settingsOf((await db.doc('appSettings/payment').get()).data());

  async function toss(path, body, idem) {
    const sk = await secrets.get('toss');
    if (!sk || !TEST_SK.test(sk)) throw new PayError('failed-precondition', '결제 키가 준비되지 않았어요.', 'no-key');
    let r;
    try {
      r = await fetch(base + path, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
        headers: { Authorization: 'Basic ' + Buffer.from(sk + ':').toString('base64'), 'Content-Type': 'application/json', ...(idem ? { 'Idempotency-Key': idem } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}) });
    } catch { throw new PayError('unavailable', '결제사와 연결되지 않았어요. 잠시 뒤 다시 확인해 주세요.', 'network'); }
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, j };
  }

  // 결제 화면에 필요한 공개 값(금액·환불 안내·공개 클라이언트 키). 차량을 주면 지금 결제할 수 있는지도
  async function info({ vehicleId }) {
    const c = await settings();
    let open = null, deposit = c.deposit;
    if (ID_RE.test(vehicleId || '')) {
      const [v, l] = await Promise.all([db.doc(`vehicles/${vehicleId}`).get(), db.doc(`payLocks/${vehicleId}`).get()]);
      open = sellable(v.data()) && !(l.exists && Date.now() - l.data().at < LOCK_MS);
      if (sellable(v.data())) deposit = depositOf(v.data(), c);
    }
    return { enabled: c.enabled && await secrets.has('toss'), deposit, amount: deposit * 10000, refundText: c.refundText, clientKey: c.clientKey, test: true, open };
  }

  // 주문 만들기: 금액은 서버 설정값, 주문번호는 서버가 만든다
  async function prepare(a) {
    const vehicleId = s(a.vehicleId, 40), name = s(a.name, 40), phone = String(a.phone || '').replace(/\D/g, ''), sid = s(a.sid, 24), leadId = s(a.leadId, 40);
    if (!ID_RE.test(vehicleId) || !name || !/^[0-9]{9,12}$/.test(phone) || (leadId && !/^[A-Za-z0-9]+$/.test(leadId))) throw new PayError('invalid-argument', '이름과 연락처를 확인해 주세요.');
    const c = await settings();
    if (!c.enabled || !(await secrets.has('toss'))) throw new PayError('failed-precondition', '지금은 온라인 결제를 받지 않아요. 대표와 통화로 진행해 주세요.', 'off');
    const orderId = 'pt' + randomBytes(16).toString('base64url');
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    return db.runTransaction(async tx => {
      const vr = db.doc(`vehicles/${vehicleId}`), qr = db.doc(`payQuota/${(sid || phone).replace(/[^A-Za-z0-9]/g, '')}-${day}`);
      const [v, l, q] = await Promise.all([tx.get(vr), tx.get(db.doc(`payLocks/${vehicleId}`)), tx.get(qr)]);
      if (!sellable(v.data()) || (l.exists && Date.now() - l.data().at < LOCK_MS)) throw new PayError('failed-precondition', '다른 고객이 계약을 진행 중인 차량이에요.', 'taken');
      if ((q.data()?.n || 0) >= DAY_MAX) throw new PayError('resource-exhausted', '오늘은 결제 시도가 너무 많아요. 대표에게 연락해 주세요.');
      const vd = v.data(), vehicleName = carName(vd), deposit = depositOf(vd, c), amount = deposit * 10000;
      tx.set(qr, { n: (q.data()?.n || 0) + 1, at: now() });
      tx.set(P(orderId), { orderId, vehicleId, vehicleName, stockNo: vd.stockNo || '', amount, deposit, name, phone, sid, leadId, status: 'ready', test: true, createdAt: now(), updatedAt: now() });
      return { orderId, amount, orderName: `${vehicleName} 계약금`.slice(0, 100) };
    });
  }

  const fail = (orderId, code, msg, status = 'failed') => db.runTransaction(async tx => {
    const p = await tx.get(P(orderId)); if (!p.exists) return;
    const l = await tx.get(db.doc(`payLocks/${p.data().vehicleId}`));
    tx.update(P(orderId), { status, failCode: s(code, 60), failMsg: s(msg, 200), updatedAt: now() });
    if (l.exists && l.data().orderId === orderId) tx.delete(l.ref);
  });

  // 결제 승인: 서버에 저장한 주문과 금액이 같고, 차량이 아직 판매 중일 때만 결제사에 승인을 요청한다
  async function confirm(a) {
    const orderId = String(a.orderId || ''), paymentKey = String(a.paymentKey || ''), amount = Number(a.amount);
    if (!ORDER_RE.test(orderId) || !KEY_RE.test(paymentKey) || !Number.isInteger(amount)) throw new PayError('invalid-argument', '결제 정보가 올바르지 않아요.');
    const pre = await db.runTransaction(async tx => {
      const pr = await tx.get(P(orderId)); if (!pr.exists) throw new PayError('not-found', '주문을 찾지 못했어요.');
      const p = pr.data();
      if (p.status === 'paid' && p.paymentKey === paymentKey) return { done: p };
      const retry = p.status === 'confirming' && p.paymentKey === paymentKey;
      if (p.status !== 'ready' && !retry) throw new PayError('failed-precondition', '이미 처리된 주문이에요.', 'used');
      if (amount !== p.amount) { tx.update(P(orderId), { status: 'failed', failCode: 'amount-mismatch', updatedAt: now() }); return { bad: '결제 금액이 주문과 달라 승인하지 않았어요.' }; }
      const lr = db.doc(`payLocks/${p.vehicleId}`), [v, l] = await Promise.all([tx.get(db.doc(`vehicles/${p.vehicleId}`)), tx.get(lr)]);
      const held = l.exists && l.data().orderId !== orderId && Date.now() - l.data().at < LOCK_MS;
      if (!retry && (!sellable(v.data()) || held)) { tx.update(P(orderId), { status: 'failed', failCode: 'taken', updatedAt: now() }); return { bad: '다른 고객이 먼저 계약을 진행해 결제하지 않았어요.', taken: true }; }
      tx.set(lr, { orderId, at: Date.now() });
      tx.update(P(orderId), { status: 'confirming', paymentKey, updatedAt: now() });
      return { p };
    });
    if (pre.done) return view(pre.done);
    if (pre.bad) throw new PayError('failed-precondition', pre.bad, pre.taken ? 'taken' : 'amount');
    const p = pre.p;
    let { ok, j } = await toss('/v1/payments/confirm', { paymentKey, orderId, amount: p.amount }, `cf-${orderId}`);
    if (!ok && j.code === 'ALREADY_PROCESSED_PAYMENT') ({ ok, j } = await toss(`/v1/payments/${encodeURIComponent(paymentKey)}`));
    if (!ok || j.status !== 'DONE' || j.orderId !== orderId || j.totalAmount !== p.amount) {
      await fail(orderId, j.code || 'not-done', j.message || '');
      throw new PayError('failed-precondition', s(j.message, 120) || '결제가 승인되지 않았어요.', 'declined');
    }
    const paid = { status: 'paid', method: s(j.easyPay?.provider ? `${j.method} · ${j.easyPay.provider}` : j.method, 40), approvedAt: s(j.approvedAt, 40), receiptUrl: s(j.receipt?.url, 300) };
    await db.runTransaction(async tx => {
      const vr = db.doc(`vehicles/${p.vehicleId}`), fr = db.doc(`featuredVehicles/${p.vehicleId}`), [v, f] = await Promise.all([tx.get(vr), tx.get(fr)]), vd = v.data() || {};
      const lead = db.collection('leads').doc();
      tx.update(P(orderId), { ...paid, leadRef: lead.id, updatedAt: now() });
      // 다른 손님이 바로구매하지 못하게 '계약 진행 중'으로 바꾼다
      if (vd.status === 'available') {
        tx.update(vr, { status: 'contract', rev: (vd.rev || 0) + 1, statusAt: now(), updatedAt: now() });
        tx.set(db.collection('vehicleStatusHistory').doc(), { vehicleId: p.vehicleId, stockNo: vd.stockNo || '', from: 'available', to: 'contract', at: now(), by: 'pay' });
        if (f.exists && f.data().active) tx.update(fr, { active: false });
      }
      tx.delete(db.doc(`payLocks/${p.vehicleId}`));
      // 업무 앱(/biz/) 새 문의로 알린다
      tx.set(lead, { type: 'buy', origin: 'pay', status: 'new', name: p.name, phone: p.phone, vehicleId: p.vehicleId, vehicleName: p.vehicleName,
        message: `계약금 ${p.deposit}만원 온라인 결제 완료${p.test ? '(테스트 결제)' : ''}. 차량은 계약 진행 중으로 바뀌었어요.`,
        detail: { purpose: '계약금 결제 완료', summary: `주문번호 ${orderId} · ${paid.method}${p.leadId ? ` · 구매 신청 ${p.leadId}` : ''}` }, payId: orderId, createdAt: now() });
    });
    return view({ ...p, ...paid });
  }

  // 결제창에서 실패·취소하고 돌아온 경우 기록만 남긴다(승인 전이라 돈은 나가지 않음)
  async function abort(a) {
    const orderId = String(a.orderId || ''); if (!ORDER_RE.test(orderId)) throw new PayError('invalid-argument', '주문번호가 올바르지 않아요.');
    const p = (await P(orderId).get()).data();
    if (p?.status === 'ready') await fail(orderId, a.code, a.message, a.code === 'PAY_PROCESS_CANCELED' ? 'canceled' : 'failed');
    return { status: p?.status === 'ready' ? (a.code === 'PAY_PROCESS_CANCELED' ? 'canceled' : 'failed') : p?.status || 'none' };
  }

  // 관리자: 환불(결제 취소). reopen이면 차량을 다시 판매 중으로
  async function refund(a, me) {
    const orderId = String(a.orderId || ''), reason = s(a.reason, 200) || '관리자 환불';
    if (!ORDER_RE.test(orderId)) throw new PayError('invalid-argument', '주문번호가 올바르지 않아요.');
    const p = (await P(orderId).get()).data();
    if (!p) throw new PayError('not-found', '주문을 찾지 못했어요.');
    if (p.status === 'refunded') return { status: 'refunded' };
    if (p.status !== 'paid') throw new PayError('failed-precondition', '결제 완료된 주문만 환불할 수 있어요.');
    const { ok, j } = await toss(`/v1/payments/${encodeURIComponent(p.paymentKey)}/cancel`, { cancelReason: reason }, `rf-${orderId}`);
    if (!ok || j.status !== 'CANCELED') throw new PayError('failed-precondition', s(j.message, 120) || '환불하지 못했어요.', 'refund');
    await db.runTransaction(async tx => {
      const vr = db.doc(`vehicles/${p.vehicleId}`), v = (await tx.get(vr)).data();
      const lr = p.leadRef ? db.doc(`leads/${p.leadRef}`) : null, l = lr ? await tx.get(lr) : null;
      tx.update(P(orderId), { status: 'refunded', refund: { at: Date.now(), by: me.email || me.uid, reason }, updatedAt: now() });
      if (a.reopen === true && v?.status === 'contract') {
        tx.update(vr, { status: 'available', rev: (v.rev || 0) + 1, statusAt: now(), updatedAt: now() });
        tx.set(db.collection('vehicleStatusHistory').doc(), { vehicleId: p.vehicleId, stockNo: v.stockNo || '', from: 'contract', to: 'available', at: now(), by: me.uid });
      }
      if (l?.exists) tx.update(lr, { log: FieldValue.arrayUnion({ at: Date.now(), by: me.email || '관리자', text: `계약금 환불 완료(${reason})${a.reopen === true ? ' · 차량 다시 판매 중' : ''}` }) });
    });
    return { status: 'refunded' };
  }

  async function list() {
    const q = await db.collection('payments').orderBy('createdAt', 'desc').limit(50).get();
    return { items: q.docs.map(d => { const x = d.data(); return { ...view(x), name: x.name, phone: x.phone, failCode: x.failCode || '', refund: x.refund || null, createdAt: x.createdAt?.toMillis?.() || 0 }; }) };
  }
  async function status() { const c = await settings(); return { ...c, hasKey: await secrets.has('toss'), test: !!test }; }
  async function setKey(a) {
    const k = String(a.key || '').trim();
    if (!TEST_SK.test(k)) throw new PayError('invalid-argument', '지금은 테스트 비밀 키(test_gsk_로 시작)만 등록할 수 있어요.');
    await secrets.set('toss', k); return { hasKey: true };
  }
  const view = p => ({ status: p.status, orderId: p.orderId, vehicleId: p.vehicleId, vehicleName: p.vehicleName, amount: p.amount, deposit: p.deposit, method: p.method || '', approvedAt: p.approvedAt || '', receiptUrl: p.receiptUrl || '', test: p.test === true });

  const PUBLIC = { info, prepare, confirm, abort }, ADMIN = { refund, list, status, setKey, removeKey: async () => { await secrets.remove('toss'); return { hasKey: false }; } };
  return {
    async run(action, args = {}, me) {
      if (PUBLIC[action]) return PUBLIC[action](args, me);
      if (!ADMIN[action]) throw new PayError('invalid-argument', '지원하지 않는 동작입니다.');
      if (me.role !== 'admin') throw new PayError('permission-denied', '관리자만 사용할 수 있습니다.');
      return ADMIN[action](args, me);
    },
  };
}
