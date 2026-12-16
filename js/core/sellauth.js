// 내 차 판매: 비회원 휴대전화 인증(Firebase 전화 로그인)과 본인 견적(sellQuotes) 읽기·쓰기.
// 관리자 로그인과 섞이지 않게 이름 붙인 별도 앱('sell')을 쓴다. MEMBERS도 이 로그인을 같이 쓴다. 권한은 firestore.rules 의 sellQuotes·leads가 지킨다.
// 같은 기기에서는 인증이 유지되어 '내 견적 조회'를 다시 인증 없이 연다.
import { SDK, namedApp, emulator, demo } from './firebase.js';
import { quoteId } from './sellspec.js';

let rtP;
// MEMBERS(member.js)도 같은 전화 로그인을 쓴다: /sell/에서 인증한 기기는 회원 화면에서도 다시 인증하지 않는다
export function rt() {
  return rtP ??= (async () => {
    const a = await namedApp('sell');
    const [m, am] = await Promise.all([import(SDK + 'firebase-firestore-lite.js'), import(SDK + 'firebase-auth.js')]);
    const db = m.getFirestore(a), au = am.getAuth(a);
    au.languageCode = 'ko';
    if (emulator) { m.connectFirestoreEmulator(db, '127.0.0.1', 8080); am.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true }); au.settings.appVerificationDisabledForTesting = true; }
    return { ...m, a, db, au, am };
  })().catch(e => { rtP = null; throw e; });
}

// 010-1234-5678 → +821012345678
export const e164 = p => { const d = String(p || '').replace(/\D/g, ''); return /^01\d{8,9}$/.test(d) ? '+82' + d.slice(1) : ''; };
export const local = p => String(p || '').replace(/^\+82/, '0');
export const mask = p => local(p).replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-****-$3');

// 지금 인증된 번호(전화 로그인만 인정)
export async function me() {
  if (demo) return null;
  const f = await rt(); await f.au.authStateReady();
  const u = f.au.currentUser;
  if (!(u && u.phoneNumber && u.providerData.some(p => p.providerId === 'phone'))) return null;
  const t = await u.getIdTokenResult().catch(() => null);
  // MEMBERS 간편 로그인(구글·카카오)으로 들어온 세션은 서버 규칙상 전화 로그인이 아니다: 내 차 판매는 문자 인증을 다시 받는다
  if (t && t.claims?.firebase?.sign_in_provider !== 'phone') return null;
  return { uid: u.uid, phone: u.phoneNumber, authAt: +t?.claims?.auth_time || 0 };
}
// 접수는 최근에 문자 인증한 경우만 받는다(서버 규칙: 1시간). 여유를 두어 50분이 지나면 다시 인증한다
export const fresh = w => !!w?.authAt && Date.now() / 1000 - w.authAt < 50 * 60;
export async function signOut() { const f = await rt(); await f.am.signOut(f.au); }

/* 인증번호 요청 제한(이 기기): 다시 보내기 60초, 30분에 3번. 서버(Firebase)도 번호·기기별로 자체 제한한다 */
const SK = 'sell.sms', WAIT = 60e3, WIN = 30 * 60e3, MAX = 3;
const sent = () => { try { return JSON.parse(localStorage.getItem(SK) || '[]').filter(t => Date.now() - t < WIN); } catch { return []; } };
export function smsWait() {
  const s = sent(); if (!s.length) return 0;
  if (s.length >= MAX) return Math.max(0, s[0] + WIN - Date.now());
  return Math.max(0, s.at(-1) + WAIT - Date.now());
}
let verifier = null;
// link: 간편 로그인(구글·카카오)한 계정에 이 번호를 붙인다(처음 한 번). 아니면 전화 로그인
export async function sendCode(phone, link = false) {
  if (demo) throw Object.assign(new Error('demo'), { code: 'sell/demo' });
  const n = e164(phone); if (!n) throw Object.assign(new Error('bad phone'), { code: 'auth/invalid-phone-number' });
  if (smsWait()) throw Object.assign(new Error('wait'), { code: 'sell/wait' });
  const f = await rt();
  if (!verifier) {
    let el = document.getElementById('sell-rc'); if (!el) { el = document.createElement('div'); el.id = 'sell-rc'; document.body.append(el); }
    verifier = new f.am.RecaptchaVerifier(f.au, el, { size: 'invisible' });
  }
  try {
    const c = link ? await f.am.linkWithPhoneNumber(f.au.currentUser, n, verifier) : await f.am.signInWithPhoneNumber(f.au, n, verifier);
    try { localStorage.setItem(SK, JSON.stringify([...sent(), Date.now()])); } catch { /* 저장 불가 기기 */ }
    let tries = 0;
    // 인증번호 입력은 5번까지
    return { async confirm(code) { if (++tries > 5) throw Object.assign(new Error('tries'), { code: 'sell/tries' }); const r = await c.confirm(String(code).replace(/\D/g, '')); const t = await r.user.getIdTokenResult().catch(() => null); return { uid: r.user.uid, phone: r.user.phoneNumber, authAt: +t?.claims?.auth_time || Math.floor(Date.now() / 1000) }; } };
  } catch (e) { try { verifier.clear(); } catch { /* 이미 정리됨 */ } verifier = null; throw e; }
}
// 인증 서비스가 아직 켜지지 않았거나 설정이 맞지 않는 경우(이때는 접수 완료처럼 처리하지 않는다)
const SETUP = ['auth/operation-not-allowed', 'auth/invalid-app-credential', 'auth/app-not-authorized', 'auth/unauthorized-domain', 'auth/billing-not-enabled', 'auth/captcha-check-failed', 'auth/missing-app-credential', 'auth/internal-error', 'auth/admin-restricted-operation', 'sell/demo', 'not-configured'];
export const isSetup = e => SETUP.includes(e?.code) || e?.message === 'not-configured';
export function authText(e) {
  const c = e?.code || '';
  if (isSetup(e)) return '휴대전화 인증을 준비하고 있습니다. 지금은 전화나 카카오톡으로 접수해 주세요.';
  return { 'auth/invalid-phone-number': '휴대전화 번호를 확인해 주세요.', 'auth/too-many-requests': '요청이 많습니다. 잠시 후 다시 시도해 주세요.', 'auth/quota-exceeded': '오늘 인증 요청이 많습니다. 잠시 후 다시 시도해 주세요.',
    'auth/invalid-verification-code': '인증번호가 맞지 않습니다.', 'auth/code-expired': '인증번호 시간이 지났습니다. 다시 받아 주세요.', 'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
    'sell/wait': '인증번호를 방금 보냈습니다. 잠시 후 다시 받을 수 있어요.', 'sell/tries': '입력 횟수를 넘었습니다. 인증번호를 다시 받아 주세요.' }[c] || '인증하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

/* 본인 견적: 내 번호로 접수한 것만(규칙이 uid로 막는다). 화면을 열 때 한 번만 읽는다 */
export async function myQuotes() {
  const f = await rt(), u = f.au.currentUser; if (!u) return [];
  const s = await f.getDocs(f.query(f.collection(f.db, 'sellQuotes'), f.where('uid', '==', u.uid), f.limit(20)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}
// 접수: 고객용 견적 문서와 관리자용 상담(leads)을 한 번에 쓴다. 문서 번호 = 번호·모델·연식이라 같은 차는 한 번만 저장된다(멱등, 중복 접수 방지).
// 서버 규칙이 인증 번호와 신청 번호 일치, 최근 인증(auth_time), 동의 시각을 확인한다. 인증 없이 Firestore에 직접 쓰는 것은 막힌다
export async function submit(quote, lead) {
  const f = await rt(), u = f.au.currentUser; if (!u) throw Object.assign(new Error('login'), { code: 'sell/login' });
  const t = await u.getIdTokenResult(), authAt = +t.claims.auth_time;
  const id = quoteId(u.uid, quote.car.model, quote.car.year), now = f.serverTimestamp(), phone = local(u.phoneNumber), b = f.writeBatch(f.db);
  b.set(f.doc(f.db, 'sellQuotes', id), { ...quote, uid: u.uid, phone, status: 'new', photos: 0, authAt, consentAt: now, createdAt: now, updatedAt: now });
  b.set(f.doc(f.db, 'leads', id), { ...lead, type: 'sell', origin: 'web', status: 'new', phone, verified: 'phone', authAt, consentAt: now, createdAt: now });
  await b.commit();
  return id;
}
// 고객이 바꿀 수 있는 것: 상세 정보·사진 수·재견적 요청
export async function update(id, patch) {
  const f = await rt(), x = { ...patch, updatedAt: f.serverTimestamp() };
  if (patch.reqAt) x.reqAt = f.serverTimestamp();
  await f.updateDoc(f.doc(f.db, 'sellQuotes', id), x);
}
// 사진·증빙: 비공개 저장(관리자만 열람). 번호 0~11
export async function uploadPhoto(id, n, blob) {
  const f = await rt(), m = await import(SDK + 'firebase-storage.js'), st = m.getStorage(f.a);
  if (emulator && !st._ep) { m.connectStorageEmulator(st, '127.0.0.1', 9199); st._ep = true; }
  await m.uploadBytes(m.ref(st, `sellQuotes/${id}/${n}.jpg`), blob, { contentType: 'image/jpeg' });
}
