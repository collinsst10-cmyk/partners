// 대표와 상담하기: 고객과 대표가 실시간으로 대화한다.
// 고객은 이 기기의 익명 로그인으로 자기 대화만, 대표(users.owner == true)는 모든 대화를 읽고 답한다. 권한은 firestore.rules가 지킨다.
import { SDK, getApp, namedApp, emulator, demo, demoStore } from './firebase.js';
import { uid, toMs } from './util.js';
import { CONSENT } from './model.js';
import { cached as cachedMember } from './member.js';

// 상담 종류(v5.80): 고객이 채팅 시작 화면에서 고른다(선택). buy·wish는 예전 대화·관심차량 문의용으로 이름만 남긴다
export const TOPICS = { find: '차량 찾기', cond: '차량 상태', pay: '가격·할부', visit: '방문·시승', sell: '내 차 판매', other: '기타', buy: '차량 구매', wish: '관심차량 문의' };
export const PICK = ['find', 'cond', 'pay', 'visit', 'sell', 'other'];
// 고른 상담에 맞춘 입력창 예시 문구
export const HINT = {
  find: '예: 예산 5천만원, 가족용으로 탈 모델Y를 찾고 있어요',
  cond: '예: 배터리 상태와 사고 이력이 궁금해요',
  pay: '예: 선수금 30%로 할부하면 월 얼마인가요?',
  visit: '예: 이번 주 토요일 오후에 보러 가도 될까요?',
  sell: '예: 2021년 모델3 롱레인지, 6만km 타던 차 팔고 싶어요',
  other: '예: 궁금한 점을 편하게 적어 주세요'
};
// 고르지 않았으면 첫 메시지 낱말로 짐작한다(대표 화면에 '추정'으로만 보인다. 확정하지 않는다)
const GUESS = [
  ['sell', /내\s?차|타던\s?차|매입|팔(고|려|아)|처분/],
  ['visit', /방문|시승|보러|실차|직접\s?보|위치|주소/],
  ['pay', /할부|리스|대출|금리|월\s?납|선수금|가격|얼마|할인|네고|견적/],
  ['cond', /배터리|soh|주행\s?거리|사고|수리|이력|상태|타이어|보증|침수|하자/i],
  ['find', /예산|찾(고|아|는)|어떤\s?차|모델\s?[3ysx]|가족|출퇴근|입고/i]
];
export const guessTopic = t => GUESS.find(([, r]) => r.test(String(t || '')))?.[0] || '';
// 대표 화면 표시: 고객이 고른 것은 그대로, 짐작한 것은 '(추정)'
export const topicText = c => TOPICS[c?.topic] ? `${TOPICS[c.topic]}${c.topicGuess ? ' (추정)' : ''}` : '';
const DEMO_UID = 'demo-guest';

const rtP = {};
// who: 'guest'(고객, 별도 앱과 익명 로그인) | 'owner'(관리자 화면의 로그인을 그대로 쓴다)
function rt(who) {
  return rtP[who] ??= (async () => {
    if (demo) return { ...(await demoStore()).lite, demo: true };
    const [m, am] = await Promise.all([import(SDK + 'firebase-firestore.js'), import(SDK + 'firebase-auth.js')]);
    // 회원 연결(v4.46): MEMBERS에 로그인한 고객은 회원 계정(전화·간편 로그인, 'sell' 앱)으로 대화한다.
    // 대화가 계정에 묶여 다른 기기·브라우저(카카오톡 안 브라우저 ↔ 크롬)에서도 이어진다. 로그인이 풀렸으면 이 기기의 익명 번호로
    if (who === 'guest' && cachedMember()) {
      try {
        const s = await (await import('./sellauth.js')).rt(); await s.au.authStateReady();
        if (s.au.currentUser && !s.au.currentUser.isAnonymous) {
          const db = m.getFirestore(s.a); if (emulator) try { m.connectFirestoreEmulator(db, '127.0.0.1', 8080); } catch { /* 이미 연결 */ }
          return { ...m, db, au: s.au, am, member: true };
        }
      } catch (e) { console.warn('chat member', e); }
    }
    const a = who === 'guest' ? await namedApp('chat') : await getApp();
    const db = m.getFirestore(a), au = am.getAuth(a);
    if (emulator) {
      m.connectFirestoreEmulator(db, '127.0.0.1', 8080);
      if (who === 'guest') am.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true });
    }
    return { ...m, db, au, am };
  })().catch(e => { delete rtP[who]; throw e; });
}
const rows = s => s.docs.map(d => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }));
const byTime = (a, b) => toMs(a.at) - toMs(b.at);

/* ---------- 고객 ---------- */
// 이 기기의 고객 번호. 처음이면 익명으로 로그인한다(이름·연락처와 무관)
export async function guest() {
  const f = await rt('guest');
  if (f.demo) return DEMO_UID;
  await f.au.authStateReady();
  if (!f.au.currentUser) await f.am.signInAnonymously(f.au);
  return f.au.currentUser.uid;
}
// 이미 로그인한 고객이면 번호를, 아니면 null(새로 로그인하지 않는다)
export async function peek() {
  const f = await rt('guest');
  if (f.demo) return DEMO_UID;
  await f.au.authStateReady();
  return f.au.currentUser?.uid || null;
}
// 회원으로 대화하는지(이름·연락처 미리 채우기, 안내 문구). phone: 전화 로그인 번호(010…)
export async function account() {
  const f = await rt('guest'); if (f.demo || !f.member) return null;
  return { phone: String(f.au.currentUser?.phoneNumber || '').replace(/^\+82/, '0') };
}
// 답장 알림(v4.46): 고객이 '받기'를 누른 경우에만 이 기기의 알림 토큰을 대화에 남긴다(빈 값이면 끈다). 서버 함수가 대표 답장 때 한 번 보낸다
export async function setPush(cid, token) {
  const f = await rt('guest');
  await f.updateDoc(f.doc(f.db, 'consults', cid), { pushToken: token || '' });
}
// 이 기기에서 시작한 상담 중 가장 최근 것
export async function myConsult(me) {
  const f = await rt('guest'), s = await f.getDocs(f.query(f.collection(f.db, 'consults'), f.where('uid', '==', me)));
  return rows(s).sort((a, b) => toMs(b.lastAt) - toMs(a.lastAt))[0] || null;
}
export async function start(me, d, text) {
  const f = await rt('guest'), id = uid(20), now = f.serverTimestamp(), b = f.writeBatch(f.db);
  const c = { uid: me, name: d.name, status: 'open', consent: true, consentVer: CONSENT.ver, createdAt: now, lastAt: now, lastText: text.slice(0, 200), lastFrom: 'c', ownerNew: true, custNew: false };
  for (const k of ['phone', 'topic', 'vehicleId', 'vehicleName', 'sid']) if (d[k]) c[k] = d[k];
  if (!c.topic) { const g = guessTopic(text); if (g) { c.topic = g; c.topicGuess = true; } }
  b.set(f.doc(f.db, 'consults', id), c);
  b.set(f.doc(f.db, 'consults', id, 'messages', uid(20)), { from: 'c', text, at: now });
  await b.commit();
  if (f.demo) demoReply(f, id);
  return id;
}
// 예시 미리보기: 대표 답장을 흉내 낸다(실제 서버에는 보내지 않는다)
function demoReply(f, id) {
  setTimeout(() => send('owner', id, '예시 답변입니다. 안녕하세요, 대표입니다. 문의하신 내용 확인했습니다. 편하신 시간에 차량 상태와 조건을 자세히 안내해 드릴게요.').catch(() => {}), 1500);
}

/* ---------- 함께 쓰는 기능 ---------- */
export async function send(who, cid, text) {
  const f = await rt(who), now = f.serverTimestamp(), b = f.writeBatch(f.db), o = who === 'owner';
  b.set(f.doc(f.db, 'consults', cid, 'messages', uid(20)), { from: o ? 'o' : 'c', text, at: now });
  b.update(f.doc(f.db, 'consults', cid), { lastText: text.slice(0, 200), lastAt: now, lastFrom: o ? 'o' : 'c', ownerNew: !o, custNew: o });
  await b.commit();
}
export async function watchMessages(who, cid, cb) {
  const f = await rt(who);
  return f.onSnapshot(f.collection(f.db, 'consults', cid, 'messages'), s => cb(rows(s).sort(byTime)), e => cb(null, e));
}
export async function watchConsult(who, cid, cb) {
  const f = await rt(who);
  return f.onSnapshot(f.doc(f.db, 'consults', cid), s => cb(s.exists() ? { ...s.data({ serverTimestamps: 'estimate' }), id: s.id } : null), e => cb(null, e));
}
// 하단 상담문의 버튼 표시(v4.59): 이 기기에서 연 대화(pc.chat)에 읽지 않은 대표 답장이 있는지. 대화가 없는 기기는 아무것도 읽지 않는다.
// 화면을 옮길 때마다 읽지 않게 1분 동안은 이 탭에 기억한 값을 쓴다
const RW = 'pc.chatnew';
export async function replyWaiting() {
  let id = ''; try { id = localStorage.getItem('pc.chat') || ''; } catch { /* */ }
  if (!id || demo) return false;
  try { const c = JSON.parse(sessionStorage.getItem(RW) || 'null'); if (c?.id === id && Date.now() - c.t < 60e3) return c.v; } catch { /* */ }
  const me = await peek(); if (!me) return false;
  const f = await rt('guest'), s = await f.getDoc(f.doc(f.db, 'consults', id)).catch(() => null), x = s?.exists() ? s.data() : null;
  const v = !!(x && x.uid === me && x.status === 'open' && x.custNew === true);
  try { sessionStorage.setItem(RW, JSON.stringify({ id, t: Date.now(), v })); } catch { /* */ }
  return v;
}
// 읽음 표시. 고객은 대표의 새 답장만, 대표는 고객의 새 글만 지운다
export async function seen(who, cid) {
  if (who === 'guest') try { sessionStorage.removeItem(RW); } catch { /* */ }
  const f = await rt(who);
  await f.updateDoc(f.doc(f.db, 'consults', cid), who === 'owner' ? { ownerNew: false } : { custNew: false });
}

/* ---------- 대표 ---------- */
export async function watchAll(cb) {
  const f = await rt('owner');
  if (f.demo) await demoSeed(f);
  return f.onSnapshot(f.collection(f.db, 'consults'), s => cb(rows(s).sort((a, b) => toMs(b.lastAt) - toMs(a.lastAt))), e => cb(null, e));
}
// 새 문의·예약(진행 상태 '신규')만 지켜본다. 관리자 화면 로그인을 그대로 쓴다
export async function watchNewLeads(cb) {
  const f = await rt('owner');
  if (f.demo) return () => {};
  return f.onSnapshot(f.query(f.collection(f.db, 'leads'), f.where('status', '==', 'new')), s => cb(rows(s)), e => cb(null, e));
}
// 채팅 고객이 회원인지(업무앱 채팅방 머리에 '회원'·'오너' 표시). 익명 고객은 회원 문서가 없다
export async function memberOf(uid) {
  const f = await rt('owner'); if (f.demo || !uid) return '';
  const s = await f.getDoc(f.doc(f.db, 'members', uid)).catch(() => null), st = s?.exists() ? s.data().status : '';
  return st === 'verified' ? '오너' : st ? '회원' : '';
}
export async function setStatus(cid, status) {
  const f = await rt('owner');
  await f.updateDoc(f.doc(f.db, 'consults', cid), { status, ownerNew: false });
}
export async function remove(cid) {
  const f = await rt('owner'), s = await f.getDocs(f.collection(f.db, 'consults', cid, 'messages')), b = f.writeBatch(f.db);
  s.docs.forEach(d => b.delete(d.ref)); b.delete(f.doc(f.db, 'consults', cid)); await b.commit();
}
async function demoSeed(f) {
  if ((await f.getDocs(f.collection(f.db, 'consults'))).size) return;
  const t = Date.now(), at = m => new Date(t - m * 60000), id = 'demochat0001';
  await f.setDoc(f.doc(f.db, 'consults', id), { uid: 'demo-other', name: '예시 고객', phone: '01000000000', topic: 'buy', vehicleName: '예시 차량', status: 'open', consent: true, consentVer: CONSENT.ver,
    createdAt: at(30), lastAt: at(2), lastText: '배터리 상태 자료도 볼 수 있을까요?', lastFrom: 'c', ownerNew: true, custNew: false, pushToken: 'demo-token-' + 'x'.repeat(20) });
  for (const [m, from, text] of [[30, 'c', '안녕하세요. 이 차량 아직 판매 중인가요?'], [25, 'o', '예시 답변입니다. 네, 판매 중입니다. 궁금하신 점 편하게 물어보세요.'], [2, 'c', '배터리 상태 자료도 볼 수 있을까요?']])
    await f.setDoc(f.doc(f.db, 'consults', id, 'messages', `m${m}`), { from, text, at: at(m) });
}

// 문자 앱을 여는 주소. 받는 번호와 내용을 미리 채운다(문자 요금은 보내는 사람 휴대폰 요금제)
export const smsHref = (phone, body = '') => { const d = String(phone || '').replace(/\D/g, ''); return d.length >= 8 ? `sms:${d}${body ? `?&body=${encodeURIComponent(body)}` : ''}` : ''; };
export const clock = t => { const m = toMs(t); if (!m) return ''; const d = new Date(m), today = new Date().toDateString() === d.toDateString(); return d.toLocaleString('ko-KR', today ? { hour: 'numeric', minute: '2-digit' } : { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };

/* ---------- 지금 상담 가능(대표가 켜고 끈다) ---------- */
// homepageSettings/live = { on, until }: 누구나 읽고 관리자만 쓴다(기존 규칙). until이 지나면 꺼진 것으로 본다
export const liveOn = x => !!x?.on && toMs(x.until) > Date.now();
export async function watchLive(cb, who = 'guest') {
  const f = await rt(who);
  return f.onSnapshot(f.doc(f.db, 'homepageSettings', 'live'), s => cb(s.exists() ? s.data() : null), () => cb(null));
}
// 켜면 오늘 밤 9시까지(이미 지났으면 2시간) 상담 가능으로 보인다. 관리자 화면과 업무 앱에서 함께 쓴다
export async function setLive(on) {
  const f = await rt('owner'), end = new Date(); end.setHours(21, 0, 0, 0);
  const until = on ? new Date(Math.max(end.getTime(), Date.now() + 2 * 36e5)) : new Date();
  await f.setDoc(f.doc(f.db, 'homepageSettings', 'live'), { on: !!on, until, at: f.serverTimestamp() });
}
// 자주 묻는 질문: 누르면 이 문장으로 채팅을 시작한다(상담문의 화면과 채팅 화면이 함께 쓴다)
export const QUICK = {
  soh: ['배터리 SOH', '배터리 상태(SOH)가 궁금합니다.'],
  range: ['완충 주행거리', '완충 시 실제 주행거리가 궁금합니다.'],
  hist: ['사고·수리 이력', '사고·수리 이력이 궁금합니다.'],
  visit: ['실차 보러 가기', '실차를 직접 보고 싶습니다. 가능한 날짜를 알려 주세요.'],
  fin: ['할부·리스', '할부·리스 조건이 궁금합니다.'],
  sell: ['내 차 판매', '타던 차 판매 상담을 받고 싶습니다.']
};
// 전화 예약: 고객이 고른 시간대(첫 질문 문장에 넣어 대표에게 보낸다)
export const CALLBACK = { am: '오전', pm: '오후', eve: '저녁' };
