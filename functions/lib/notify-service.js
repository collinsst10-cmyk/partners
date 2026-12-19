// 알림 처리: Firestore 변경(새 문의·상담, 차량 공개·가격 변경)에 반응하고, 업무앱 운영관리의 설정·키·시험 발송을 맡는다
import { pushPriceTargets, pushStockMsg, pushPriceMsg, stockTargets, stockText, stockVars, priceVars, canSend, becameListed, priceTargets, priceText, priceDropped, solapiMessage, solapiSend, pushFor, pushKind, replyMsg, PHONE_RE, careTargets, careMsg, kstDay } from './notify.js';

const DEV_FULL = true;
export class NotifyError extends Error { constructor(grpc, msg) { super(msg); this.grpc = grpc; } }

export function createNotify({ db, FieldValue, secrets, fetch, messaging, site, test = false, log = () => {} }) {
  const settings = async () => (await db.doc('appSettings/notify').get()).data() || {};
  const brand = async () => (await db.doc('homepageSettings/main').get()).data()?.brandName || 'PARTNERS';
  const creds = async () => { try { const j = JSON.parse(await secrets.get('solapi') || 'null'); return j?.key && j?.secret ? j : null; } catch { return null; } };
  const mask = p => String(p).replace(/^(\d{3})\d+(\d{4})$/, '$1-****-$2');

  // 보내고 기록한다. 꺼져 있거나 키·발신번호가 없으면 보내지 않고 'skipped'로 기록
  async function send(kind, items) {
    if (!items.length) return { sent: 0, skipped: 0 };
    const [raw, c] = await Promise.all([settings(), creds()]);
    const cfg = { ...raw, from: String(raw.from || '').replace(/\D/g, '') }, ready = canSend(cfg, kind);
    let status = 'skipped', err = '', res = null;
    if (ready && c && !test) {
      try { res = await solapiSend(fetch, c, items.map(x => solapiMessage(cfg, kind, x.to, x.text, x.vars))); status = 'sent'; }
      catch (e) { status = 'failed'; err = String(e.message).slice(0, 200); log('notify 발송 실패', { kind, code: e.code }); }
    } else err = !cfg.on ? '발송 꺼짐' : !c ? '발송 키 없음' : test ? '테스트 서버' : '알림톡 템플릿·발신번호 없음';
    const b = db.batch();
    for (const x of items) b.set(db.collection('notifyLogs').doc(), { kind, to: mask(x.to), text: x.text, ref: x.ref || '', status, err, groupId: res?.groupInfo?._id || '', at: FieldValue.serverTimestamp() });
    await b.commit();
    return { sent: status === 'sent' ? items.length : 0, skipped: status === 'sent' ? 0 : items.length, status, err };
  }

  async function onVehicle(id, before, after) {
    if (!before || !after) return;
    const link = `${site}car/?id=${id}`, name = await brand();
    if (becameListed(before, after) && after.model) {
      const q = await db.collection('leads').where('type', '==', 'want').where('detail.model', '==', after.model).limit(200).get();
      const T = stockTargets(after, id, q.docs.map(d => ({ id: d.id, ...d.data() }))).slice(0, 50);
      if (T.length) {
        await send('stock', T.map(l => ({ to: l.phone, text: stockText(after, link, name), ref: `lead:${l.id}`, vars: stockVars(after, link, name) })));
        const b = db.batch(); for (const l of T) b.update(db.doc(`leads/${l.id}`), { alerted: FieldValue.arrayUnion(id) }); await b.commit();
      }
    }
    if (becameListed(before, after) && after.model) {
      // 고객 푸시 입고 알림: 한 번 보내면 신청을 지운다
      const q = await db.collection('pushAlerts').where('kind', '==', 'stock').where('model', '==', after.model).limit(500).get();
      if (q.docs.length) { await pushOut('stock', q.docs, () => pushStockMsg(after, link)); await Promise.all(q.docs.map(d => d.ref.delete().catch(() => {}))); }
    }
    if (priceDropped(before, after)) {
      const pq = await db.collection('pushAlerts').where('vehicleId', '==', id).limit(500).get();
      const PT = pushPriceTargets(after, pq.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() })));
      for (const s of PT) if (await pushOut('price', [s], () => pushPriceMsg(after, before.price, link, s.want))) await s.ref.update({ sent: FieldValue.increment(1), lastPrice: after.price, ...(s.want > 0 && after.price <= s.want ? { active: false } : {}) }).catch(() => {});
      const q = await db.collection('priceAlerts').where('vehicleId', '==', id).limit(300).get();
      const T = priceTargets(after, q.docs.map(d => ({ id: d.id, ...d.data() })));
      if (T.length) {
        await send('price', T.map(s => ({ to: s.phone, text: priceText(after, before.price, link, name, s.want), ref: `price:${s.id}`, vars: priceVars(after, before.price, link, name, s.want) })));
        const b = db.batch();
        for (const s of T) b.update(db.doc(`priceAlerts/${s.id}`), { sent: FieldValue.increment(1), lastPrice: after.price, ...(s.want > 0 && after.price <= s.want ? { active: false } : {}) });
        await b.commit();
      }
    }
  }

  // 고객 푸시 발송: 신청(문서)마다 토큰 하나. 같은 문구는 한 번에 보낸다. 쓸 수 없는 토큰의 신청은 지운다. 기록은 notifyLogs(몇 대)
  async function pushOut(kind, docs, msg) {
    const list = docs.map(d => ({ ref: d.ref, token: (d.data?.() || d).token })).filter(x => typeof x.token === 'string');
    if (!list.length || !messaging) {
      await db.collection('notifyLogs').add({ kind, to: `푸시 ${list.length}대`, text: `${msg().title}\n${msg().body}`, ref: 'push', status: 'skipped', err: messaging ? '' : '테스트 서버', at: FieldValue.serverTimestamp() });
      return 0;
    }
    const m = msg(), r = await messaging.sendEachForMulticast({ tokens: list.map(x => x.token), data: { title: m.title, body: m.body, link: m.link }, webpush: { headers: { Urgency: 'high', TTL: '172800' } } });
    await Promise.all(r.responses.map((x, i) => !x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error?.code || '') ? list[i].ref.delete().catch(() => {}) : null));
    await db.collection('notifyLogs').add({ kind, to: `푸시 ${list.length}대`, text: `${m.title}\n${m.body}`, ref: 'push', status: r.successCount ? 'sent' : 'failed', err: r.failureCount ? `${r.failureCount}대 실패` : '', at: FieldValue.serverTimestamp() });
    return r.successCount;
  }

  // 회원 관리 일정 알림(하루 한 번, 예약 함수): 알림 동의 회원만 읽는다. 쓸 수 없는 토큰은 회원 문서에서 지운다
  async function careReminders(now = Date.now()) {
    const today = kstDay(now), link = `${site}club/#/care/maint`;
    const q = await db.collection('members').where('notify', '==', true).limit(1000).get();
    const T = careTargets(q.docs.map(d => ({ id: d.id, ...d.data() })), today);
    if (!T.length) return 0;
    const msgs = T.map(x => ({ m: careMsg(x.items, link), x }));
    if (!messaging) {
      await db.collection('notifyLogs').add({ kind: 'care', to: `푸시 ${T.length}명`, text: `${msgs[0].m.title}\n${msgs[0].m.body}`, ref: 'push', status: 'skipped', err: '테스트 서버', at: FieldValue.serverTimestamp() });
      return 0;
    }
    let ok = 0;
    for (let i = 0; i < msgs.length; i += 500) {
      const part = msgs.slice(i, i + 500);
      const r = await messaging.sendEach(part.map(({ m, x }) => ({ token: x.token, data: { title: m.title, body: m.body, link: m.link }, webpush: { headers: { Urgency: 'normal', TTL: '86400' } } })));
      ok += r.successCount;
      await Promise.all(r.responses.map((y, j) => !y.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(y.error?.code || '')
        ? db.doc(`members/${part[j].x.id}`).update({ pushToken: FieldValue.delete() }).catch(() => {}) : null));
    }
    await db.collection('notifyLogs').add({ kind: 'care', to: `푸시 ${T.length}명`, text: `${msgs[0].m.title}\n${msgs[0].m.body}${T.length > 1 ? ` 외 ${T.length - 1}명` : ''}`, ref: 'push', status: ok ? 'sent' : 'failed', err: ok < T.length ? `${T.length - ok}명 실패` : '', at: FieldValue.serverTimestamp() });
    return ok;
  }

  // 중국산 모델 3·Y FSD 국내 승인이 확인된 날 한 번(v4.33): 알림을 켠 회원 기기에. 승인 표시(teslaNews/feed.krcn)는 서로 다른 매체 2곳 이상일 때만 생긴다
  async function fsdApproved() {
    const q = await db.collection('members').where('notify', '==', true).limit(1000).get();
    const T = q.docs.map(d => ({ id: d.id, token: d.data().pushToken })).filter(x => typeof x.token === 'string' && x.token.length >= 20);
    const m = { title: '중국산 모델 3·Y, FSD 국내 승인', body: '회원 NEWS에서 내 차 FSD 현황을 확인해 보세요.', link: `${site}club/#/news/kr` };
    if (!T.length) return 0;
    if (!messaging) { await db.collection('notifyLogs').add({ kind: 'fsd', to: `푸시 ${T.length}명`, text: `${m.title}\n${m.body}`, ref: 'push', status: 'skipped', err: '테스트 서버', at: FieldValue.serverTimestamp() }); return 0; }
    let ok = 0;
    for (let i = 0; i < T.length; i += 500) {
      const part = T.slice(i, i + 500), r = await messaging.sendEach(part.map(x => ({ token: x.token, data: m, webpush: { headers: { Urgency: 'normal', TTL: '86400' } } })));
      ok += r.successCount;
      await Promise.all(r.responses.map((y, j) => !y.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(y.error?.code || '')
        ? db.doc(`members/${part[j].id}`).update({ pushToken: FieldValue.delete() }).catch(() => {}) : null));
    }
    await db.collection('notifyLogs').add({ kind: 'fsd', to: `푸시 ${T.length}명`, text: `${m.title}\n${m.body}`, ref: 'push', status: ok ? 'sent' : 'failed', at: FieldValue.serverTimestamp() });
    return ok;
  }

  // 업무앱 푸시: 켜 둔 관리자 기기에(대표 상담은 대표 계정만)
  async function push(kind, d, id) {
    const p = pushFor(kind, d, id); if (!p || !messaging) return 0;
    const [tq, uq] = await Promise.all([db.collection('pushTokens').limit(100).get(), db.collection('users').where('role', '==', 'admin').get()]);
    // 임시(2026-12-19, firestore.rules devFull과 함께): 대표가 아닌 관리자도 상담 채팅 알림을 받는다
    const ok = new Map(uq.docs.filter(u => u.data().active === true).map(u => [u.id, u.data().owner === true || (DEV_FULL && u.data().kind !== 'staff')]));
    const g = pushKind(kind, d), toks = tq.docs.filter(t => ok.has(t.data().uid) && (g !== 'consult' || ok.get(t.data().uid)) && !(t.data().off || []).includes(g));
    if (!toks.length) return 0;
    const link = `${site}biz/${p.path}`;
    const r = await messaging.sendEachForMulticast({ tokens: toks.map(t => t.data().token), data: { title: p.title, body: p.body, link }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
    // 더는 쓸 수 없는 기기 토큰은 지운다
    const dead = r.responses.map((x, i) => !x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error?.code || '') ? toks[i].ref : null).filter(Boolean);
    await Promise.all(dead.map(ref => ref.delete()));
    return r.successCount;
  }

  // AI AGENT(v5.60): 대표(owner == true인 계정만, 개발 기간 예외 없음) 또는 지정한 관리자 기기에. 본문은 숫자만(고객 정보 없음). 기기에서 'agent' 알림을 끌 수 있다
  async function pushTo(target, m) {
    if (!messaging) return 0;
    const [tq, uq] = await Promise.all([db.collection('pushTokens').limit(100).get(), db.collection('users').where('role', '==', 'admin').get()]);
    const ok = new Set(uq.docs.filter(u => u.data().active === true && (target === 'owner' ? u.data().owner === true : u.id === target)).map(u => u.id));
    const toks = tq.docs.filter(t => ok.has(t.data().uid) && !(t.data().off || []).includes('agent'));
    if (!toks.length) return 0;
    const r = await messaging.sendEachForMulticast({ tokens: toks.map(t => t.data().token), data: { title: String(m.title).slice(0, 60), body: String(m.body).slice(0, 120), link: `${site}biz/${m.path || '#/'}` }, webpush: { headers: { Urgency: 'normal', TTL: '43200' } } });
    await Promise.all(r.responses.map((x, i) => !x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error?.code || '') ? toks[i].ref.delete() : null));
    return r.successCount;
  }

  // 고객 답장 알림(v4.46): 고객이 켠 기기 한 대에. 쓸 수 없는 토큰은 대화에서 지운다(빈 값). 기록은 notifyLogs(내용 없이)
  async function reply(d, id) {
    const m = replyMsg(d, await brand(), `${site}chat/`);
    if (!messaging) { await db.collection('notifyLogs').add({ kind: 'reply', to: '푸시 1대', text: m.title, ref: id, status: 'skipped', err: '테스트 서버', at: FieldValue.serverTimestamp() }); return 0; }
    let ok = false, err = '';
    try { await messaging.send({ token: d.pushToken, data: { title: m.title, body: m.body, link: m.link }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } }); ok = true; }
    catch (e) { err = String(e?.code || e?.message || '').slice(0, 80); if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(err)) await db.doc(`consults/${id}`).update({ pushToken: '' }).catch(() => {}); }
    await db.collection('notifyLogs').add({ kind: 'reply', to: '푸시 1대', text: m.title, ref: id, status: ok ? 'sent' : 'failed', err, at: FieldValue.serverTimestamp() });
    return ok ? 1 : 0;
  }

  // 운영관리 화면(대표만): 상태·키 등록/삭제·시험 발송
  const ADMIN = {
    async status() { return { hasKey: !!(await creds()), test }; },
    async setKey(a) {
      const key = String(a.key || '').trim(), secret = String(a.secret || '').trim();
      if (!/^[A-Za-z0-9]{8,64}$/.test(key) || !/^[A-Za-z0-9]{16,128}$/.test(secret)) throw new NotifyError('invalid-argument', 'API Key와 API Secret을 확인해 주세요.');
      await secrets.set('solapi', JSON.stringify({ key, secret })); return { hasKey: true };
    },
    async removeKey() { await secrets.remove('solapi'); return { hasKey: false }; },
    async test(a) {
      const to = String(a.to || '').replace(/\D/g, '');
      if (!PHONE_RE.test(to)) throw new NotifyError('invalid-argument', '휴대폰 번호를 확인해 주세요.');
      // 문자 발신번호가 없으면(알림톡만) 입고 안내 템플릿에 예시 값을 넣어 시험한다
      const cfg = await settings(), name = await brand();
      if (!/^0\d{8,10}$/.test(String(cfg.from || '').replace(/\D/g, ''))) {
        const ex = { model: 'Model Y', trim: '시험 발송', year: 2024, km: 10000, price: 5000 }, link = site;
        return send('stock', [{ to, text: stockText(ex, link, name), ref: 'test', vars: stockVars(ex, link, name) }]);
      }
      return send('test', [{ to, text: `[${name}] 알림 발송 시험입니다.`, ref: 'test' }]);
    },
  };
  return {
    onVehicle, push, pushTo, reply, careReminders, fsdApproved,
    async run(action, args, me) {
      if (!me?.owner) throw new NotifyError('permission-denied', '대표 계정만 사용할 수 있습니다.');
      if (!ADMIN[action]) throw new NotifyError('invalid-argument', '지원하지 않는 동작입니다.');
      return ADMIN[action](args || {});
    },
  };
}
