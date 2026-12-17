// 제휴 매장 예약(v4.26): 회원이 CARE에서 매장·날짜·시간을 골라 보낸 요청(memberRequests.shopId)을 매장이 전용 링크(/shop/?k=)로 보고 확정한다.
// 매장은 로그인이 없다. 링크의 key(shopAccess/{shopId}.key, 관리자만 읽는 문서)가 곧 권한이며, 그 매장 요청만 보이고 바꿀 수 있다.
// 매장 휴대폰 알림 토큰도 shopAccess에만 둔다(회원·매장 다른 곳에서 읽을 수 없음)
export class ShopError extends Error {
  constructor(grpc, message) { super(message); this.grpc = grpc; }
}
const KEY_RE = /^[A-Za-z0-9]{20,40}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const DAY = 864e5;
const kstDay = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10);
const LABEL = { tire: '타이어 교체·위치 교환', care: '점검·정비' };
const ms = v => v?.toMillis?.() ?? (typeof v === 'number' ? v : 0);

// 매장에 보이는 요청 한 건: 매장 일에 필요한 것만(회원 메모·연락처·차량·일정)
export const shopView = (id, r) => ({
  id, kind: LABEL[r.kind] || r.itemName || '예약', item: r.itemName || '', car: r.carName || '', name: r.name || '', phone: r.phone || '',
  date: r.date || '', time: r.time || '', note: r.note || '', status: r.status === 'booked' || r.status === 'done' ? r.status : r.shopState === 'change' ? 'change' : 'new',
  reply: r.shopReply || '', at: ms(r.at),
});
// 매장·업무앱 알림 문구
export const shopPush = r => ({ title: `새 예약 요청 · ${LABEL[r.kind] || '정비'}`, body: [r.carName, r.date && r.time ? `${r.date.slice(5).replace('-', '/')} ${r.time}` : '', r.name].filter(Boolean).join(' · ') });
export const memberPush = (shopName, r, ok) => ok
  ? { title: '예약이 확정됐어요', body: [shopName, r.date && r.time ? `${r.date.slice(5).replace('-', '/')} ${r.time}` : ''].filter(Boolean).join(' · ') }
  : { title: '매장이 다른 시간을 제안했어요', body: shopName || '예약 내용을 확인해 주세요' };

export function createShopService({ db, FieldValue, messaging, site, now = () => Date.now(), log = () => {} }) {
  async function access(key) {
    if (!KEY_RE.test(String(key || ''))) throw new ShopError('permission-denied', '링크를 다시 확인해 주세요.');
    const q = await db.collection('shopAccess').where('key', '==', key).limit(1).get();
    if (q.empty) throw new ShopError('permission-denied', '쓸 수 없는 링크입니다. PARTNERS 대표에게 새 링크를 받아 주세요.');
    const a = q.docs[0], shop = (await db.doc(`memberCatalog/${a.id}`).get()).data();
    if (!shop || shop.kind !== 'shop') throw new ShopError('permission-denied', '등록이 끝난 매장입니다.');
    return { ref: a.ref, id: a.id, shop, acc: a.data() };
  }
  // 토큰 하나로 보낸다. 쓸 수 없는 토큰이면 지운다
  async function sendTo(token, m, link, onDead) {
    if (!messaging || typeof token !== 'string' || !token) return false;
    try { await messaging.send({ token, data: { title: m.title, body: m.body, link }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } }); return true; }
    catch (e) { if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(e?.code || '')) await onDead?.().catch(() => {}); else log('shop push', { code: e?.code }); return false; }
  }

  const ACT = {
    // 지난 7일~앞으로의 요청. 새 요청·변경 요청이 먼저
    async view(a) {
      const { id, shop, acc } = await access(a.key);
      const q = await db.collection('memberRequests').where('shopId', '==', id).limit(200).get();
      const from = kstDay(now() - 7 * DAY), order = { new: 0, change: 1, booked: 2, done: 3 };
      const reqs = q.docs.map(d => d.data().status === 'cancel' ? null : shopView(d.id, d.data())).filter(r => r && (!r.date || r.date >= from))
        .sort((x, y) => order[x.status] - order[y.status] || (x.date + x.time).localeCompare(y.date + y.time));
      return { shop: { name: shop.name || '', area: shop.area || '' }, push: !!acc.token, reqs };
    },
    // 확정(ok) 또는 다른 시간 제안(reply). 회원에게 알림, 업무앱에도 기록이 남는다(같은 요청 문서)
    async answer(a) {
      const { id, shop } = await access(a.key);
      if (!ID_RE.test(String(a.id || ''))) throw new ShopError('invalid-argument', '요청을 찾지 못했습니다.');
      const ref = db.doc(`memberRequests/${a.id}`), s = await ref.get(), r = s.data();
      if (!r || r.shopId !== id) throw new ShopError('not-found', '요청을 찾지 못했습니다.');
      if (r.status === 'cancel' || r.status === 'done') throw new ShopError('failed-precondition', '이미 끝난 요청입니다.');
      const ok = a.ok === true, reply = String(a.reply || '').trim().slice(0, 120);
      if (!ok && !reply) throw new ShopError('invalid-argument', '가능한 날짜·시간을 적어 주세요.');
      await ref.update(ok ? { status: 'booked', shopState: 'ok', shopReply: reply, shopAt: FieldValue.serverTimestamp() }
        : { status: 'doing', shopState: 'change', shopReply: reply, shopAt: FieldValue.serverTimestamp() });
      // 회원 휴대폰(알림을 켠 회원만)
      const m = (await db.doc(`members/${r.uid}`).get()).data();
      if (m?.notify === true && m.pushToken) await sendTo(m.pushToken, memberPush(shop.name, r, ok), `${site}club/#/care/${r.kind === 'tire' ? 'tire' : 'maint'}`);
      return { ok: true };
    },
    // 매장 휴대폰 알림 켜기: 이 기기의 토큰을 shopAccess에(한 매장 한 기기, 새로 켠 기기로 바뀜)
    async token(a) {
      const { ref } = await access(a.key), t = String(a.token || '');
      if (t.length < 20 || t.length > 400) throw new ShopError('invalid-argument', '알림을 켜지 못했습니다.');
      await ref.update({ token: t, tokenAt: FieldValue.serverTimestamp() });
      return { push: true };
    },
  };
  async function run(action, a = {}) {
    const f = ACT[action]; if (!f) throw new ShopError('invalid-argument', '알 수 없는 요청입니다.');
    return f(a);
  }
  // 새 회원 요청에 매장이 있으면 그 매장 휴대폰으로(업무앱 알림은 notify.push)
  async function onRequest(id, r) {
    if (!r?.shopId || !ID_RE.test(r.shopId)) return false;
    const aRef = db.doc(`shopAccess/${r.shopId}`), acc = await aRef.get(), t = acc.data()?.token, key = acc.data()?.key;
    if (!t || !key) return false;
    return sendTo(t, shopPush(r), `${site}shop/?k=${key}`, () => aRef.update({ token: FieldValue.delete() }));
  }
  return { run, onRequest };
}
