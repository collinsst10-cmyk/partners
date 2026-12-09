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

// 로그인 오류를 고객이 이해할 말로
export function errText(e) {
  const c = e?.code || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return '이메일 또는 비밀번호를 확인해 주세요.';
  if (/email-already-in-use/.test(c)) return '이미 가입한 이메일입니다. 로그인해 주세요.';
  if (/weak-password/.test(c)) return '비밀번호는 6자 이상으로 정해 주세요.';
  if (/too-many-requests/.test(c)) return '잠시 후 다시 시도해 주세요.';
  if (/operation-not-allowed|admin-restricted/.test(c)) return '회원 가입이 아직 열리지 않았습니다. 대표에게 문의해 주세요.';
  if (/network/.test(c)) return '인터넷 연결을 확인해 주세요.';
  return '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
