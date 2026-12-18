// PARTNERS CLUB 회원. 휴대전화 인증(Firebase 전화 로그인)으로 들어온다. /sell/과 같은 로그인(sellauth.js 의 'sell' 앱)을 같이 써서 한 번 인증하면 두 화면 모두 열린다.
// 구매 고객 인증(status: verified)과 구매 차량(cars)은 관리자만 바꿀 수 있다. 권한은 firestore.rules 의 members 가 지킨다.
// 헤더 버튼은 매 화면 로그인 SDK를 받지 않도록 이 기기에 남긴 상태(KEY)만 본다. 실제 접근은 서버 규칙이 막는다.
import { SDK, emulator, demo, projectId } from './firebase.js';
import { PRIVACY_VER } from './model.js';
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

/* 구글·카카오·X 간편 로그인(v4.5). 회원 확인은 휴대전화 번호로 하므로 처음 한 번만 문자 인증으로 번호를 이 계정에 붙인다(state 'link').
   그 번호로 이미 가입한 회원이면(예전 문자 로그인) 방금 만든 빈 계정을 지우고 그 회원 계정에 간편 로그인을 붙인다.
   카카오 = Firebase Identity Platform OIDC 공급자 'oidc.kakao'(콘솔 설정 필요). 구글은 카카오톡 등 앱 안 브라우저에서 막혀 club.js 가 숨긴다 */
export const SOCIAL = { google: 'google.com', kakao: 'oidc.kakao', x: 'twitter.com' };
let socialCred = null;
const credOf = (am, r) => am.GoogleAuthProvider.credentialFromResult(r) || am.TwitterAuthProvider.credentialFromResult(r) || am.OAuthProvider.credentialFromResult(r);
// fake: 에뮬레이터 테스트 전용(가짜 구글 토큰 JSON). 클라우드 테스트 환경은 로그인 창 스크립트를 받지 못해 팝업 대신 쓴다
export async function socialLogin(k, fake) {
  const f = await rt(), p = k === 'google' ? new f.am.GoogleAuthProvider() : k === 'x' ? new f.am.TwitterAuthProvider() : new f.am.OAuthProvider(SOCIAL.kakao);
  if (emulator) fake ??= window.__fakeSso; // 테스트가 버튼을 그대로 누를 수 있게
  if (emulator && fake) { const r = await f.am.signInWithCredential(f.au, f.am.GoogleAuthProvider.credential(fake)); socialCred = credOf(f.am, r) || f.am.GoogleAuthProvider.credential(fake); return; }
  if (k === 'google') p.setCustomParameters({ prompt: 'select_account' }); else if (k === 'kakao') p.addScope('openid');
  try { const r = await f.am.signInWithPopup(f.au, p); socialCred = credOf(f.am, r); }
  catch (e) { if (e?.code !== 'auth/popup-blocked') throw e; try { sessionStorage.setItem('pc.redir', '1'); } catch { /* */ } return f.am.signInWithRedirect(f.au, p); } // 팝업이 막힌 브라우저는 페이지 이동 방식
}
// 처음 한 번 번호 확인: sellauth.sendCode(phone, true)의 confirm 결과를 받는다. 이미 그 번호의 회원이 있으면 합친다
export async function linkConfirm(c, code) {
  try { return await c.confirm(code); }
  catch (e) {
    if (!['auth/credential-already-in-use', 'auth/account-exists-with-different-credential'].includes(e?.code)) throw e;
    const f = await rt(), pc = f.am.PhoneAuthProvider.credentialFromError(e); if (!pc) throw e;
    await f.au.currentUser.delete().catch(() => {}); // 방금 만든 빈 간편 로그인 계정
    const r = await f.am.signInWithCredential(f.au, pc);
    // 간편 로그인 정보가 이 탭에 남아 있으면 붙인다(앱을 닫았다 다시 온 경우엔 없음: 다음 간편 로그인 때 다시 붙는다)
    if (socialCred) await f.am.linkWithCredential(r.user, socialCred).catch(x => console.error(x));
    socialCred = null; return r;
  }
}
export function socialErr(e) {
  const c = e?.code || '';
  if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(c)) return '';
  if (['auth/operation-not-allowed', 'auth/invalid-provider-id', 'auth/configuration-not-found', 'auth/unauthorized-domain', 'auth/admin-restricted-operation'].includes(c)) return '이 간편 로그인은 준비 중입니다. 휴대전화 번호로 로그인해 주세요.';
  if (c === 'auth/account-exists-with-different-credential') return '다른 방법으로 가입된 계정입니다. 처음 쓰신 방법으로 로그인해 주세요.';
  if (c === 'auth/network-request-failed') return '인터넷 연결을 확인해 주세요.';
  return '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

// 지금 상태: { user, doc, state: 'guest' | 'link'(간편 로그인, 번호 확인 전) | 'member' | 'pending' | 'verified' }
export async function current() {
  if (demo) { if (dmState() !== 'verified') return { state: 'guest' }; const m = await X(); return { user: m.user, doc: m.doc(), state: 'verified' }; }
  const f = await rt();
  // 페이지 이동 방식 간편 로그인에서 돌아온 경우에만 결과(합칠 때 쓰는 로그인 정보)를 받는다
  let rd = ''; try { rd = sessionStorage.getItem('pc.redir'); sessionStorage.removeItem('pc.redir'); } catch { /* */ }
  if (rd) { const r = await f.am.getRedirectResult(f.au).catch(e => (console.error(e), null)); if (r) socialCred = credOf(f.am, r); }
  await f.au.authStateReady();
  const u = f.au.currentUser;
  const id = idOf(u?.email);
  if (u && !u.phoneNumber && !id && u.providerData.some(p => Object.values(SOCIAL).includes(p.providerId))) { remember(''); return { user: { uid: u.uid, phone: '', id: '', via: u.providerData[0]?.providerId }, state: 'link' }; }
  if (!u || !(u.phoneNumber || id)) { remember(''); return { state: 'guest' }; }
  const ref = f.doc(f.db, 'members', u.uid), s = await f.getDoc(ref);
  let doc = s.exists() ? s.data() : null;
  // 처음 로그인한 고객은 일반 회원으로 가입(v4.10). 이 기기에 담아 둔 관심차량을 같이 올린다. 직원 ID는 업무앱이 만든다
  if (!doc && !id) {
    const d = { phone: local(u.phoneNumber), status: 'member', email: '', createdAt: f.serverTimestamp(), via: await via(u), wish: localWish(), want: localWant(), privacyVer: PRIVACY_VER };
    // 가입 경로(v4.36): 이 기기의 유입 출처(카카오톡·문자·유튜브·소개 링크 등). 이름·연락처는 담지 않는다
    try { const { src } = await import('./track.js'); if (Object.keys(src).length) d.src = src; } catch { /* */ }
    try { await f.setDoc(ref, d); doc = { ...d, createdAt: null }; } catch (e) { console.error(e); }
  }
  const state = doc?.status === 'verified' ? 'verified' : doc?.status === 'pending' ? 'pending' : 'member';
  remember(state === 'verified' ? 'verified' : 'member');
  // 계정에 둔 관심차량을 이 기기에 합치고, 이 기기에만 있던 차는 계정에 올린다
  if (doc && !id) { mergeWish(doc); if (!sameWish(doc.wish || [], localWish()) || (doc.want || []).length !== localWant().length) syncWish(); }
  return { user: { uid: u.uid, phone: local(u.phoneNumber) || doc?.phone || '', id }, doc, state };
}
/* 회원 탈퇴(v4.38): 본인이 바로 한다. 회원 문서(관심차량·알림 설정 포함)를 지우고 로그인 계정도 지운다.
   계정 삭제가 '최근 로그인 필요'로 막히면 회원 문서만 지우고 로그아웃한다(다시 로그인하면 새 일반 회원으로 시작).
   구매·정비 기록(care)과 상담·예약 기록은 처리방침의 보관 기간 동안 관리자 쪽에 남는다 */
export async function leave() {
  if (demo) return demoMember(false);
  const f = await rt(), u = f.au.currentUser; if (!u) return;
  // 같은 계정이 업무앱 관리자(대표·직원)이면 로그인 계정은 지우지 않는다(지우면 관리자 권한이 함께 사라진다, v4.64)
  const staff = await f.getDoc(f.doc(f.db, 'users', u.uid)).then(s => s.exists() && s.data().role === 'admin').catch(() => false);
  await f.deleteDoc(f.doc(f.db, 'members', u.uid));
  if (staff) { await f.am.signOut(f.au).catch(() => {}); remember(''); return; }
  try { await f.am.deleteUser(u); } catch (e) { console.warn('계정 삭제는 다음 로그인 때', e?.code); await f.am.signOut(f.au).catch(() => {}); }
  remember('');
}
export async function signOut() { if (demo) return demoMember(false); const f = await rt(); await f.am.signOut(f.au); remember(''); }

/* 관심차량 동기화(v4.10): 로그인한 회원은 관심차량·입고 알림 모델을 계정에 둔다. 휴대폰·브라우저를 바꿔도 남는다.
   이 기기 목록(site.js wish, wish-meta)과 계정 목록을 합쳐 양쪽에 같은 내용을 둔다 */
const rd = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const MODELS = ['Model 3', 'Model Y', 'Model S', 'Model X'];
function localWish() {
  const ids = rd('wish') || [], meta = rd('wish-meta') || {};
  return ids.filter(i => /^[A-Za-z0-9]{6,40}$/.test(i)).slice(-60).map(i => ({ i, p: +meta[i]?.p > 0 ? Math.round(+meta[i].p) : 0 }));
}
// 입고 알림을 신청한 모델(buy.js가 'stock-want'에 남긴다)
const localWant = () => [...new Set(rd('stock-want') || [])].filter(m => MODELS.includes(m));
export function addWant(m) { const a = rd('stock-want') || []; if (!MODELS.includes(m) || a.includes(m)) return; a.push(m); try { localStorage.setItem('stock-want', JSON.stringify(a)); } catch { /* */ } syncWish(); }
export const sameWish = (a = [], b = []) => JSON.stringify(a.map(x => x.i).sort()) === JSON.stringify(b.map(x => x.i).sort());
// 계정에 있고 이 기기에 없는 차를 이 기기에 넣는다(로그인할 때 한 번). 빼는 건 기기에서 한 것만 따른다
export function mergeWish(doc) {
  if (demo || !Array.isArray(doc?.wish)) return;
  const ids = rd('wish') || [], meta = rd('wish-meta') || {}; let ch = false;
  for (const w of doc.wish) if (w?.i && !ids.includes(w.i)) { ids.push(w.i); meta[w.i] = { p: w.p || null, t: Date.now(), n: '' }; ch = true; }
  const want = [...new Set([...(rd('stock-want') || []), ...(doc.want || [])])].filter(m => MODELS.includes(m));
  try { if (ch) { localStorage.setItem('wish', JSON.stringify(ids)); localStorage.setItem('wish-meta', JSON.stringify(meta)); } localStorage.setItem('stock-want', JSON.stringify(want)); } catch { /* */ }
}
let syncT = 0;
// 관심 담기·빼기 뒤에 부른다(site.js). 로그인한 회원 기기에서만, 1초 모아서 한 번 쓴다
export function syncWish() {
  if (demo || !cached()) return;
  clearTimeout(syncT); syncT = setTimeout(async () => {
    try { const f = await rt(), u = f.au.currentUser; if (!u) return; await f.updateDoc(f.doc(f.db, 'members', u.uid), { wish: localWish(), want: localWant() }); }
    catch (e) { console.error(e); }
  }, 1000);
}

// 로그인 방식(업무앱 회원 목록 표시): 'oidc.kakao' | 'google.com' | 'twitter.com' | 'phone' | 'password'. 규칙이 지금 토큰의 공급자와 같은지 확인한다
const via = async u => (await u.getIdTokenResult()).claims?.firebase?.sign_in_provider || '';

// 구매 고객 인증 요청. 관리자가 판매 기록을 확인하고 승인한다
// 연락처는 인증한 휴대전화 번호 그대로(규칙도 같은 번호만 받는다)
export async function requestVerify({ name, note }) {
  const f = await rt(), u = f.au.currentUser, ref = f.doc(f.db, 'members', u.uid);
  const s = await f.getDoc(ref), d = { name, phone: local(u.phoneNumber), note, status: 'pending', requestedAt: f.serverTimestamp(), via: await via(u) };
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
  const d = { name: inv.name, phone: inv.phone, status: 'verified', email: '', cars: inv.cars, memberNo: inv.memberNo, refCode: inv.refCode, invite: t, verifiedAt: now, via: await via(u) };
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
  for (const k of ['kind', 'carId', 'carName', 'itemId', 'itemName', 'note', 'shopId', 'shopName', 'date', 'time', 'consent']) if (r[k]) d[k] = String(r[k]).slice(0, k === 'note' ? 300 : k === 'shopName' ? 60 : k === 'shopId' ? 40 : 80);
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

// 회원 화면 촬영: 서버(memberScan)가 사진을 AI로 읽고, 회원이 확인하면 서버가 보관한 값만 저장한다. 횟수 제한도 서버에서
let scanFn;
const scanCall = () => scanFn ??= (async () => {
  const f = await rt(), m = await import(SDK + 'firebase-functions.js'), fns = m.getFunctions(f.a, 'asia-northeast3');
  if (emulator) m.connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  return m.httpsCallable(fns, 'memberScan', { timeout: 60000 });
})().catch(e => { scanFn = null; throw e; });
export async function scanRead(carId, images) {
  if (demo) return (await X()).scan(images.length);
  return (await (await scanCall())({ action: 'read', carId, images })).data.vals;
}
export async function scanSave(carId) {
  if (demo) return { ok: true, at: Date.now() };
  return (await (await scanCall())({ action: 'save', carId })).data;
}
