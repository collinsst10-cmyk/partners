// 계약금 온라인 결제(토스페이먼츠 결제위젯). 금액·주문번호는 서버(pay 함수)가 만들고 승인도 서버가 한다.
// 브라우저에는 공개 클라이언트 키만 온다. 예시 모드·설정 전에는 결제 단계를 보이지 않는다
import { SDK, getApp, emulator, demo, configured } from './firebase.js';
import { sid } from './track.js';

let fnP;
const fn = () => fnP ??= (async () => {
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js')]);
  const f = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'pay', { timeout: 45000 });
})().catch(e => { fnP = null; throw e; });
export const payCall = async (action, data = {}) => (await (await fn())({ action, sid, ...data })).data;
// 결제를 받을 수 있으면 { amount, deposit, refundText, clientKey, open }, 아니면 null
export const payInfo = vehicleId => demo || !configured ? Promise.resolve(null) : payCall('info', { vehicleId }).then(r => r?.enabled ? r : null).catch(() => null);
export const errMsg = e => e?.message && !/^internal$/i.test(e.message) ? e.message : '결제를 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.';

let sdkP;
const loadSdk = () => sdkP ??= window.TossPayments ? Promise.resolve(window.TossPayments) : new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'https://js.tosspayments.com/v2/standard';
  s.onload = () => window.TossPayments ? ok(window.TossPayments) : no(new Error('sdk')); s.onerror = () => { sdkP = null; no(new Error('결제창을 불러오지 못했어요.')); };
  document.head.append(s);
});
// 결제수단·약관 영역을 그린다. pay()를 부르면 결제창으로 이동(성공·실패 주소로 돌아옴)
export async function mountWidget(box, agree, info) {
  const T = await loadSdk(), w = T(info.clientKey).widgets({ customerKey: T.ANONYMOUS });
  await w.setAmount({ currency: 'KRW', value: info.amount });
  await Promise.all([w.renderPaymentMethods({ selector: box, variantKey: 'DEFAULT' }), w.renderAgreement({ selector: agree, variantKey: 'AGREEMENT' })]);
  return {
    async pay({ vehicleId, name, phone, leadId }) {
      const o = await payCall('prepare', { vehicleId, name, phone, leadId });
      if (o.amount !== info.amount) await w.setAmount({ currency: 'KRW', value: o.amount });
      const back = k => { const u = new URL(location.href); u.search = ''; u.searchParams.set('id', vehicleId); u.searchParams.set('pay', k); return u.href; };
      await w.requestPayment({ orderId: o.orderId, orderName: o.orderName, successUrl: back('ok'), failUrl: back('fail'), customerName: name, customerMobilePhone: phone });
    },
  };
}
// 결제창에서 돌아온 주소(?pay=ok|fail)를 읽고 주소에서 지운다
export function takeReturn() {
  const q = new URLSearchParams(location.search), k = q.get('pay'); if (!k) return null;
  const r = { ok: k === 'ok', orderId: q.get('orderId') || '', paymentKey: q.get('paymentKey') || '', amount: +q.get('amount') || 0, code: q.get('code') || '', message: q.get('message') || '' };
  const u = new URL(location.href); for (const x of ['pay', 'orderId', 'paymentKey', 'amount', 'code', 'message', 'paymentType']) u.searchParams.delete(x);
  history.replaceState(history.state, '', u.href);
  return r;
}
