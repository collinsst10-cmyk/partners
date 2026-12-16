// PARTNERS CLUB 회원. 휴대전화 인증(Firebase 전화 로그인)으로 들어온다. /sell/과 같은 로그인(sellauth.js 의 'sell' 앱)을 같이 써서 한 번 인증하면 두 화면 모두 열린다.
// 구매 고객 인증(status: verified)과 구매 차량(cars)은 관리자만 바꿀 수 있다. 권한은 firestore.rules 의 members 가 지킨다.
// 헤더 버튼은 매 화면 로그인 SDK를 받지 않도록 이 기기에 남긴 상태(KEY)만 본다. 실제 접근은 서버 규칙이 막는다.
import { SDK, emulator, demo, projectId } from './firebase.js';
// 전화 로그인 모듈은 회원 화면을 열 때만 받는다(헤더 버튼은 cached()만 쓴다). 인증번호 보내기·오류 문구는 club.js 가 sellauth.js 를 직접 쓴다
const P = () => import('./sellauth.js');
const local = p => String(p || '').replace(/^\+82/, '0');

const KEY = 'pc.member';
// 예시 미리보기: 'MEMBERS 회원 입장'(verified, 기본) / '일반 고객 입장'(guest)을 이 탭에 기억해 모든 고객 화면에 같이 적용한다.
// 고르는 곳: 업무앱 고객 앱 미리보기 › 입장, 예시 띠·떠 있는 '예시' 메뉴(js/core/demo.js 가 같은 키를 쓴다), /club/ MY › 로그아웃
const DM = 'demo-member', X = () => import('./demo-member.js');
const dmState = () => { try { return sessionStorage.getItem(DM) || 'verified'; } catch { return 'verified'; } };
export const demoMember = on => { try { sessionStorage.setItem(DM, on ? 'verified' : 'guest'); } catch { /* 저장 불가 */ } };
export const cached = () => { if (demo) return dmState() === 'verified' ? 'verified' : ''; try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const remember = s => { try { s ? localStorage.setItem(KEY, s) : localStorage.removeItem(KEY); } catch { /* 저장 불가 기기 */ } };
const rt = async () => (await P()).rt();

// 개발자·직원 ID: 업무앱이 만든 'ID + 비밀번호' 계정(Firebase 이메일 로그인). 이메일 칸에는 ID를 이 프로젝트 주소 아래 가짜 주소로 바꿔 넣는다(메일은 보내지 않음)
export const ID_RE = /^[a-z][a-z0-9]{3,19}$/;
export const idEmail = id => `${String(id).trim().toLowerCase()}@id.${projectId}.firebaseapp.com`;
const idOf = email => { const m = String(email || '').match(/^([a-z0-9]+)@id\./); return m ? m[1] : ''; };
export async function loginId(id, pw) {
  const f = await rt(); await f.am.signInWithEmailAndPassword(f.au, idEmail(id), pw);
}

// ID 로그인 실패를 원인별로. Firebase는 보안상(이메일 열거 보호) 'ID 없음'과 '비밀번호 틀림'을 구분해 주지 않아 둘은 한 문구로 묶는다
export function idErrText(e) {
  const c = e?.code || '';
  if (['auth/operation-not-allowed', 'auth/admin-restricted-operation'].includes(c)) return 'ID 로그인이 아직 켜지지 않았습니다. 관리자에게 알려 주세요.';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'auth/invalid-login-credentials'].includes(c)) return '맞는 ID·비밀번호가 없습니다. 업무앱 회원 › ID 발급 목록에 이 ID가 있는지, 비밀번호를 정확히 넣었는지 확인해 주세요.';
  if (c === 'auth/too-many-requests') return '여러 번 틀려 잠시 막혔습니다. 몇 분 뒤 다시 시도해 주세요.';
  if (c === 'auth/network-request-failed') return '인터넷 연결을 확인해 주세요.';
  if (c === 'auth/user-disabled') return '사용이 중지된 ID입니다.';
  return '';
}

// 지금 상태: { user, doc, state: 'guest' | 'member' | 'pending' | 'verified' }
export async function current() {
  if (demo) { if (dmState() !== 'verified') return { state: 'guest' }; const m = await X(); return { user: m.user, doc: m.doc(), state: 'verified' }; }
  const f = await rt(); await f.au.authStateReady();
  const u = f.au.currentUser;
  const id = idOf(u?.email);
  if (!u || !(u.phoneNumber || id)) { remember(''); return { state: 'guest' }; }
  const s = await f.getDoc(f.doc(f.db, 'members', u.uid));
  const doc = s.exists() ? s.data() : null;
  const state = doc?.status === 'verified' ? 'verified' : doc?.status === 'pending' ? 'pending' : 'member';
  remember(state === 'verified' ? 'verified' : 'member');
  return { user: { uid: u.uid, phone: local(u.phoneNumber) || doc?.phone || '', id }, doc, state };
}
export async function signOut() { if (demo) return demoMember(false); const f = await rt(); await f.am.signOut(f.au); remember(''); }

// 구매 고객 인증 요청. 관리자가 판매 기록을 확인하고 승인한다
// 연락처는 인증한 휴대전화 번호 그대로(규칙도 같은 번호만 받는다)
export async function requestVerify({ name, note }) {
  const f = await rt(), u = f.au.currentUser, ref = f.doc(f.db, 'members', u.uid);
  const s = await f.getDoc(ref), d = { name, phone: local(u.phoneNumber), note, status: 'pending', requestedAt: f.serverTimestamp() };
  if (s.exists()) await f.updateDoc(ref, d);
  else await f.setDoc(ref, { ...d, email: '', createdAt: f.serverTimestamp() });
}

// 구매 인증 초대 주소(?invite=)로 들어온 회원: 초대를 '사용함'으로 바꾸면서 같은 일괄 쓰기로 인증 회원 문서를 만든다(firestore.rules inviteClaim)
export async function claimInvite(t) {
  const f = await rt(), u = f.au.currentUser; if (!u) throw new Error('login');
  const s = await f.getDoc(f.doc(f.db, 'memberInvites', t)); if (!s.exists()) throw Object.assign(new Error('없는 초대'), { code: 'invite/none' });
  const inv = s.data();
  if (inv.used) throw Object.assign(new Error('사용한 초대'), { code: 'invite/used' });
  if ((inv.exp?.toMillis?.() || 0) < Date.now()) throw Object.assign(new Error('지난 초대'), { code: 'invite/expired' });
  const ref = f.doc(f.db, 'members', u.uid), old = await f.getDoc(ref), b = f.writeBatch(f.db), now = f.serverTimestamp();
  if (inv.phone !== local(u.phoneNumber)) throw Object.assign(new Error('다른 번호'), { code: 'invite/phone' });
  const d = { name: inv.name, phone: inv.phone, status: 'verified', email: '', cars: inv.cars, memberNo: inv.memberNo, refCode: inv.refCode, invite: t, verifiedAt: now };
  if (inv.customerId) d.customerId = inv.customerId;
  if (old.exists()) b.update(ref, d); else b.set(ref, { ...d, note: '', createdAt: now });
  b.update(f.doc(f.db, 'memberInvites', t), { used: true, usedBy: u.uid, usedAt: now });
  await b.commit();
}

/* 인증 회원 전용 자료. 서버 규칙이 본인·인증 여부를 다시 확인한다 */
export async function careRecords(uid) {
  if (demo) return (await X()).care();
  const f = await rt(), s = await f.getDocs(f.collection(f.db, 'members', uid, 'care'));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
export async function catalog() {
  if (demo) return (await X()).catalog();
  const f = await rt(), s = await f.getDocs(f.collection(f.db, 'memberCatalog'));
  return s.docs.map(d => ({ ...d.data(), id: d.id }));
}
export async function myRequests(uid) {
  if (demo) return (await X()).requests();
  const f = await rt(), s = await f.getDocs(f.query(f.collection(f.db, 'memberRequests'), f.where('uid', '==', uid)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0));
}
// 견적·예약·상담 요청. 이름·연락처는 인증 때 확인한 것을 같이 보내 대표가 바로 연락한다
export async function request(doc, r) {
  if (demo) return (await X()).addRequest(r);
  const f = await rt(), u = f.au.currentUser;
  const d = { uid: u.uid, status: 'new', at: f.serverTimestamp(), name: doc.name || '', phone: doc.phone || '' };
  for (const k of ['kind', 'carId', 'carName', 'itemId', 'itemName', 'note']) if (r[k]) d[k] = String(r[k]).slice(0, k === 'note' ? 300 : 80);
  await f.addDoc(f.collection(f.db, 'memberRequests'), d);
}
export async function setMine(patch) { if (demo) return; const f = await rt(); await f.updateDoc(f.doc(f.db, 'members', f.au.currentUser.uid), patch); }
// 내 차량 서류: 본인만 열 수 있는 임시 주소
export async function docUrl(path) {
  if (demo) throw new Error('예시 서류는 열 수 없습니다');
  const [{ a }, m] = await Promise.all([rt(), import(SDK + 'firebase-storage.js')]);
  const st = m.getStorage(a); if (emulator && !st._em) { m.connectStorageEmulator(st, '127.0.0.1', 9199); st._em = 1; }
  return m.getDownloadURL(m.ref(st, path));
}

// 초대 오류를 고객이 이해할 말로. 그 밖(인증번호 등)은 sellauth.authText
export function errText(e, fallback = x => '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.') {
  const c = e?.code || '';
  if (c === 'invite/used') return '이미 사용한 초대 링크입니다. 대표에게 새 링크를 받아 주세요.';
  if (c === 'invite/expired') return '기한이 지난 초대 링크입니다. 대표에게 새 링크를 받아 주세요.';
  if (c === 'invite/none') return '초대 링크를 확인해 주세요.';
  if (c === 'invite/phone') return '초대받은 휴대전화 번호로 인증해 주세요.';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'auth/invalid-login-credentials'].includes(c)) return 'ID 또는 비밀번호를 확인해 주세요.';
  if (c === 'auth/user-disabled') return '사용이 중지된 ID입니다.';
  return fallback(e);
}
