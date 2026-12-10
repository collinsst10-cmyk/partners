// PARTNERS CLUB 회원. 기존 Firebase 로그인(이메일)을 쓰되, 관리자 로그인과 섞이지 않게 이름 붙인 별도 앱('member')을 쓴다.
// 구매 고객 인증(status: verified)과 구매 차량(cars)은 관리자만 바꿀 수 있다. 권한은 firestore.rules 의 members 가 지킨다.
// 헤더 버튼은 매 화면 로그인 SDK를 받지 않도록 이 기기에 남긴 상태(KEY)만 본다. 실제 접근은 서버 규칙이 막는다.
import { SDK, namedApp, emulator, demo } from './firebase.js';

const KEY = 'pc.member';
export const cached = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const remember = s => { try { s ? localStorage.setItem(KEY, s) : localStorage.removeItem(KEY); } catch { /* 저장 불가 기기 */ } };

let rtP;
function rt() {
  return rtP ??= (async () => {
    const a = await namedApp('member');
    const [m, am] = await Promise.all([import(SDK + 'firebase-firestore-lite.js'), import(SDK + 'firebase-auth.js')]);
    const db = m.getFirestore(a), au = am.getAuth(a);
    if (emulator) { m.connectFirestoreEmulator(db, '127.0.0.1', 8080); am.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true }); }
    return { ...m, db, au, am };
  })().catch(e => { rtP = null; throw e; });
}

// 지금 상태: { user, doc, state: 'guest' | 'member' | 'pending' | 'verified' }
export async function current() {
  if (demo) return { state: 'guest' };
  const f = await rt(); await f.au.authStateReady();
  const u = f.au.currentUser;
  if (!u || u.isAnonymous) { remember(''); return { state: 'guest' }; }
  const s = await f.getDoc(f.doc(f.db, 'members', u.uid));
  const doc = s.exists() ? s.data() : null;
  const state = doc?.status === 'verified' ? 'verified' : doc?.status === 'pending' ? 'pending' : 'member';
  remember(state === 'verified' ? 'verified' : 'member');
  return { user: { uid: u.uid, email: u.email }, doc, state };
}
export async function signIn(email, pw) { const f = await rt(); await f.am.signInWithEmailAndPassword(f.au, email, pw); }
export async function signUp(email, pw) { const f = await rt(); await f.am.createUserWithEmailAndPassword(f.au, email, pw); }
export async function resetPw(email) { const f = await rt(); await f.am.sendPasswordResetEmail(f.au, email); }
export async function signOut() { const f = await rt(); await f.am.signOut(f.au); remember(''); }

// 구매 고객 인증 요청. 관리자가 판매 기록을 확인하고 승인한다
export async function requestVerify({ name, phone, note }) {
  const f = await rt(), u = f.au.currentUser, ref = f.doc(f.db, 'members', u.uid);
  const s = await f.getDoc(ref), d = { name, phone, note, status: 'pending', requestedAt: f.serverTimestamp() };
  if (s.exists()) await f.updateDoc(ref, d);
  else await f.setDoc(ref, { ...d, email: u.email || '', createdAt: f.serverTimestamp() });
}

// 구매 인증 초대 주소(?invite=)로 들어온 회원: 초대를 '사용함'으로 바꾸면서 같은 일괄 쓰기로 인증 회원 문서를 만든다(firestore.rules inviteClaim)
export async function claimInvite(t) {
  const f = await rt(), u = f.au.currentUser; if (!u) throw new Error('login');
  const s = await f.getDoc(f.doc(f.db, 'memberInvites', t)); if (!s.exists()) throw Object.assign(new Error('없는 초대'), { code: 'invite/none' });
  const inv = s.data();
  if (inv.used) throw Object.assign(new Error('사용한 초대'), { code: 'invite/used' });
  if ((inv.exp?.toMillis?.() || 0) < Date.now()) throw Object.assign(new Error('지난 초대'), { code: 'invite/expired' });
  const ref = f.doc(f.db, 'members', u.uid), old = await f.getDoc(ref), b = f.writeBatch(f.db), now = f.serverTimestamp();
  const d = { name: inv.name, phone: inv.phone, status: 'verified', email: u.email || '', cars: inv.cars, memberNo: inv.memberNo, refCode: inv.refCode, invite: t, verifiedAt: now };
  if (inv.customerId) d.customerId = inv.customerId;
  if (old.exists()) b.update(ref, d); else b.set(ref, { ...d, note: '', createdAt: now });
  b.update(f.doc(f.db, 'memberInvites', t), { used: true, usedBy: u.uid, usedAt: now });
  await b.commit();
}

/* 인증 회원 전용 자료. 서버 규칙이 본인·인증 여부를 다시 확인한다 */
export async function careRecords(uid) {
  const f = await rt(), s = await f.getDocs(f.collection(f.db, 'members', uid, 'care'));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
export async function catalog() {
  const f = await rt(), s = await f.getDocs(f.collection(f.db, 'memberCatalog'));
  return s.docs.map(d => ({ ...d.data(), id: d.id }));
}
export async function myRequests(uid) {
  const f = await rt(), s = await f.getDocs(f.query(f.collection(f.db, 'memberRequests'), f.where('uid', '==', uid)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
}
// 견적·예약·상담 요청. 이름·연락처는 인증 때 확인한 것을 같이 보내 대표가 바로 연락한다
export async function request(doc, r) {
  const f = await rt(), u = f.au.currentUser;
  const d = { uid: u.uid, status: 'new', at: f.serverTimestamp(), name: doc.name || '', phone: doc.phone || '' };
  for (const k of ['kind', 'carId', 'carName', 'itemId', 'itemName', 'note']) if (r[k]) d[k] = String(r[k]).slice(0, k === 'note' ? 300 : 80);
  await f.addDoc(f.collection(f.db, 'memberRequests'), d);
}
export async function setMine(patch) { const f = await rt(); await f.updateDoc(f.doc(f.db, 'members', f.au.currentUser.uid), patch); }
// 내 차량 서류: 본인만 열 수 있는 임시 주소
export async function docUrl(path) {
  const [a, m] = await Promise.all([namedApp('member'), import(SDK + 'firebase-storage.js')]);
  const st = m.getStorage(a); if (emulator && !st._em) { m.connectStorageEmulator(st, '127.0.0.1', 9199); st._em = 1; }
  return m.getDownloadURL(m.ref(st, path));
}

// 로그인 오류를 고객이 이해할 말로
export function errText(e) {
  const c = e?.code || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return '이메일 또는 비밀번호를 확인해 주세요.';
  if (/email-already-in-use/.test(c)) return '이미 가입한 이메일입니다. 로그인해 주세요.';
  if (/weak-password/.test(c)) return '비밀번호는 6자 이상으로 정해 주세요.';
  if (/too-many-requests/.test(c)) return '잠시 후 다시 시도해 주세요.';
  if (/operation-not-allowed|admin-restricted/.test(c)) return '회원 가입이 아직 열리지 않았습니다. 대표에게 문의해 주세요.';
  if (c === 'invite/used') return '이미 사용한 초대 링크입니다. 대표에게 새 링크를 받아 주세요.';
  if (c === 'invite/expired') return '기한이 지난 초대 링크입니다. 대표에게 새 링크를 받아 주세요.';
  if (c === 'invite/none') return '초대 링크를 확인해 주세요.';
  if (/network/.test(c)) return '인터넷 연결을 확인해 주세요.';
  return '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
