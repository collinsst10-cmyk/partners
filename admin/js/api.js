import { SDK, getApp, fs, emulator, mediaPath, fileUrl, demo, demoStore, cached, clearCache, namedApp, projectId } from '../../js/core/firebase.js';
import { newVehicle, newPrivate, withDefaults, canFeature, publishProblems, DEFAULT_HOME, isListed } from '../../js/core/model.js';
import { uid, clone, toMs } from '../../js/core/util.js';
import { ADMIN_HINT } from '../../js/core/track.js';

/* ---------- 로그인 ---------- */
let authP;
export function auth() {
  return authP ??= (async () => {
    const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-auth.js')]);
    const au = m.getAuth(a); au.languageCode = 'ko';
    if (emulator) m.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true });
    return { ...m, au };
  })().catch(e => { authP = null; throw e; });
}
let me = null;
// 고객 화면에서 전환 바를 확인할지 정하는 표시일 뿐이며 권한이 아니다
const hint = on => { try { on ? localStorage.setItem(ADMIN_HINT, '1') : localStorage.removeItem(ADMIN_HINT); } catch {} };
export const currentUser = () => me;
// 판매 대수·매출·수익 같은 사업 실적 숫자는 대표 계정만 본다(개발자 계정은 화면에서 숨김)
// 임시(사용자 2026-12-19 "개발자는 우선 다 접근 가능하게"): 대표가 아닌 관리자(개발자·직원)도 대표와 같은 화면·권한.
// 되돌릴 때는 이 값과 firestore.rules 의 devOn(), functions/lib/notify-service.js DEV_FULL을 함께 false로 바꾼다. 직원(kind staff)은 예외 없음(v5.3)
export const DEV_FULL = true;
export const isBoss = () => me?.owner === true;
/* 직원 권한(v5.3): users/{uid}.kind = 'staff'(직원) | 'dev'(개발자, 없으면 개발자). 직원은 개발 기간 예외(DEV_FULL)를 받지 않는다.
   perm = 메뉴별 켜고 끔. 화면에서만 숨긴다(사용자 선택). 매출·대표 채팅·직원 관리는 보안 규칙이 대표만 허용한다 */
export const PERMS = [['cars', '매물관리', '보유 차량·판매·매입·옵션 사진'], ['talk', '상담·회원', '고객·상담 접수·방문 예약·MEMBERS'], ['data', '데이터 분석', '매물 성과·수요·시장·유입'], ['cs', 'CONTENT STUDIO', '콘텐츠 만들기·게시'], ['ops', '운영 관리', '홈페이지·업체 정보·설정']];
export const PERM_DEF = { cars: true, talk: true, data: false, cs: false, ops: false };
export const permOf = u => ({ ...PERM_DEF, ...(u?.perm || {}) });
export const roleOf = u => u?.owner === true ? '대표' : u?.kind === 'staff' ? '직원' : '개발자';
// 이 메뉴를 볼 수 있는지(k가 없으면 누구나). 대표(개발 기간 개발자 포함)는 전부
export const can = k => !k || !me || me.owner === true || permOf(me)[k] === true;
// fast(업무 앱): 이 기기에서 지난번 확인된 계정(이름·대표 여부만)으로 화면을 먼저 열고, 로그인 복원과 권한 확인은 뒤에서 한다.
// 자료 읽기는 Firestore가 로그인 복원을 기다렸다가 보내므로 그대로 보안 규칙이 지킨다. 다른 계정·로그아웃·권한 없음이면 바로 로그인 화면으로 바꾼다.
// 고객 화면에서 잘리면 안 되는 영역(위 ft·아래 fb, 사진 높이 %). AI가 사진을 올릴 때 정하고, 나중에 넣은 문구 줄도 넓혀 포함한다
const frameOf = m => {
  if (!(m.ft >= 0 && m.fb <= 100)) return {};
  let t = m.ft, b = m.fb;
  for (const L of m.ed?.tx || []) if (L.kind === 'text' && !L.hide && L.y >= 0 && L.y <= 1) { t = Math.min(t, Math.max(0, Math.round(L.y * 100 - 4))); b = Math.max(b, Math.min(100, Math.round(L.y * 100 + 4))); }
  return { ft: t, fb: b };
};
const ME_KEY = 'partners-biz-me';
const lastMe = () => { try { const c = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); return c?.uid ? c : null; } catch { return null; } };
const keepMe = v => { try { v ? localStorage.setItem(ME_KEY, JSON.stringify(v)) : localStorage.removeItem(ME_KEY); } catch {} };
export async function watchUser(cb, { fast = false } = {}) {
  // 예시 미리보기: 로그인도 서버도 쓰지 않는다. 실제 자료에 접근하지 않으므로 권한이 필요 없다
  if (demo) { me = { uid: 'demo', email: '예시 관리자', name: '예시 관리자', owner: true, kind: 'owner' }; return cb(me); }
  const m = await auth(), early = fast ? lastMe() : null;
  if (early) { me = early; cb(me); }
  m.onAuthStateChanged(m.au, async u => {
    const same = early && me && u?.uid === me.uid;
    if (!same) { me = null; clearCache(); }
    if (!u) { hint(false); keepMe(null); return cb(null); }
    try {
      const f = await fs(), s = await f.getDoc(f.doc(f.db, 'users', u.uid)), d = s.exists() ? s.data() : null;
      if (d?.role === 'admin' && d.active === true) {
        const next = { uid: u.uid, email: u.email, name: d.name || '', owner: d.owner === true || (DEV_FULL && d.kind !== 'staff'), kind: d.owner === true ? 'owner' : d.kind || 'dev', ...(d.kind === 'staff' ? { perm: permOf(d) } : {}) },
          changed = !same || next.owner !== me.owner || next.name !== me.name || next.email !== me.email || JSON.stringify(next.perm) !== JSON.stringify(me.perm);
        me = next; hint(true); if (fast) keepMe(me);
        return changed && cb(me);
      }
      me = null; hint(false); keepMe(null);
      cb({ denied: true, email: u.email, uid: u.uid });
    } catch (e) { console.error(e); if (same) return; cb({ error: true, email: u.email }); }
  });
}
// 직원 ID(v5.3): '@'가 없으면 직원 ID로 보고 이 프로젝트의 ID 주소로 바꾼다(js/core/member.js idEmail과 같은 형식)
export const ID_RE = /^[a-z][a-z0-9]{3,19}$/;
export const idEmail = id => `${String(id).trim().toLowerCase()}@id.${projectId}.firebaseapp.com`;
export const idOf = email => String(email || '').match(/^([a-z0-9]+)@id\./)?.[1] || '';
export async function login(email, pw) { const m = await auth(); await m.signInWithEmailAndPassword(m.au, email.includes('@') ? email : idEmail(email), pw); }
// 직원 ID 계정 만들기: 이 탭의 별도 로그인 앱에서 만들고 바로 로그아웃한다(대표 로그인은 그대로). 비밀번호는 저장하지 않는다.
// 계정만 만들어지고 권한 저장이 실패했던 ID는 같은 비밀번호면 그 계정을 이어 쓴다(reuse)
export async function createIdAccount(id, pw, reuse = true) {
  const am = await import(SDK + 'firebase-auth.js'), au = am.getAuth(await namedApp('staff-id'));
  if (emulator && !au.emulatorConfig) am.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true });
  let c;
  try { c = await am.createUserWithEmailAndPassword(au, idEmail(id), pw); }
  catch (x) { if (x?.code !== 'auth/email-already-in-use' || !reuse) throw x; try { c = await am.signInWithEmailAndPassword(au, idEmail(id), pw); } catch { throw x; } }
  const u = c.user.uid; await am.signOut(au); return u;
}
export const idErr = x => x?.code === 'auth/email-already-in-use' ? '이미 있는 ID입니다. 다른 ID를 넣어 주세요.'
  : ['auth/operation-not-allowed', 'auth/admin-restricted-operation'].includes(x?.code) ? 'Firebase 콘솔에서 이메일/비밀번호 로그인과 가입 허용을 켜야 합니다.'
  : x?.code === 'auth/weak-password' ? '비밀번호는 8자 이상으로 넣어 주세요.' : errText(x);
export const pwGen = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(8)); return [...r].map(x => a[x % a.length]).join(''); };
// 구글·카카오 로그인(v4.64): 고객 MEMBERS와 같은 계정. 업무앱 권한은 대표가 회원 관리 › 업무앱 직원에서 지정한다(users/{uid})
export async function socialLogin(k) {
  const m = await auth(), p = k === 'google' ? new m.GoogleAuthProvider() : new m.OAuthProvider('oidc.kakao');
  if (k === 'google') p.setCustomParameters({ prompt: 'select_account' }); else p.addScope('openid');
  try { await m.signInWithPopup(m.au, p); }
  catch (e) { if (e?.code !== 'auth/popup-blocked') throw e; await m.signInWithRedirect(m.au, p); }
}
export function loginErr(e) {
  const c = e?.code || '';
  if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(c)) return '';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email', 'auth/invalid-login-credentials'].includes(c)) return '이메일 또는 비밀번호가 맞지 않습니다. 구글·카카오로 가입했다면 그 버튼으로 로그인해 주세요.';
  if (c === 'auth/too-many-requests') return '여러 번 틀려 잠시 막혔습니다. 몇 분 뒤 다시 시도해 주세요.';
  if (c === 'auth/account-exists-with-different-credential') return '다른 방법으로 가입된 계정입니다. 처음 쓴 방법으로 로그인해 주세요.';
  if (c === 'auth/network-request-failed') return '인터넷 연결을 확인해 주세요.';
  if (['auth/operation-not-allowed', 'auth/unauthorized-domain', 'auth/configuration-not-found', 'auth/invalid-provider-id'].includes(c)) return '이 로그인 방법은 아직 켜지지 않았습니다.';
  return errText(e);
}
// 업무앱 직원 지정·해제(v4.64, 대표만: 보안 규칙이 막는다). 처음이면 만들고, 있으면 사용 여부만 바꾼다
export async function setStaff(uid, on, name = '', extra = {}) {
  const f = await fs(), d = f.doc(f.db, 'users', uid), s = await f.getDoc(d);
  if (s.exists()) await f.updateDoc(d, { active: on });
  else if (on) await f.setDoc(d, { role: 'admin', active: true, kind: 'staff', perm: { ...PERM_DEF }, ...(name ? { name } : {}), ...extra });
}
// 직원 구분·권한·이름 바꾸기(대표만, 보안 규칙이 막는다)
export async function saveStaff(uid, patch) { const f = await fs(); await f.updateDoc(f.doc(f.db, 'users', uid), patch); }
export async function logout() { clearCache(); if (demo) { await (await demoStore()).clear(); location.href = '?demo=0#/'; return; } const m = await auth(); await m.signOut(m.au); }
export async function resetPassword(email) { const m = await auth(); await m.sendPasswordResetEmail(m.au, email); }

/* ---------- 파일 ---------- */
let stP;
function storage() {
  return stP ??= (async () => {
    if (demo) return (await demoStore()).storage;
    const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-storage.js'), auth()]);
    const st = m.getStorage(a); st.maxUploadRetryTime = 20000; /* 끊긴 연결을 10분 동안 붙잡지 않고 다시 시도를 안내한다 */ if (emulator) m.connectStorageEmulator(st, '127.0.0.1', 9199);
    return { ...m, st };
  })().catch(e => { stP = null; throw e; });
}
const urlCache = new Map();
export function adminUrl(path) { // 비공개 사진도 볼 수 있는 관리자용 주소
  if (!urlCache.has(path)) urlCache.set(path, storage().then(s => s.getDownloadURL(s.ref(s.st, path))).catch(e => { urlCache.delete(path); throw e; }));
  return urlCache.get(path);
}
export const coverUrl = v => v.cover ? adminUrl(mediaPath(v.id, v.cover.mid, 's')) : null;
// 회원 MY TESLA 첫 화면용 대표 사진: 큰 사진(m) 주소 + AI가 정한 차 위치(ft·fb). 회원 화면은 이 값으로 글자가 차를 가리지 않게 배치한다
export async function coverPhoto(v) {
  if (!v?.cover) return {};
  const f = await fs(), [img, d] = await Promise.all([adminUrl(mediaPath(v.id, v.cover.mid, 'm')), f.getDoc(f.doc(f.db, 'vehicles', v.id, 'vehicleMedia', v.cover.mid)).catch(() => null)]);
  return { img, mid: v.cover.mid, ...(d?.exists() ? frameOf(d.data()) : {}) };
}
// 회원 MY TESLA 스튜디오 사진(v4.27): 대표 사진(m)을 서버 AI(carStudio)로 보내 배경만 어두운 스튜디오로 바꾸고,
// 결과를 JPEG로 줄여 vehicles/{차}/{사진}_studio.jpg 에 한 번만 올린다. 이미 있으면 AI를 다시 부르지 않는다
let studioFn;
export async function studioPhoto(vid, mid) {
  if (demo) return '';
  const s = await storage(), path = `vehicles/${vid}/${mid}_studio.jpg`;
  try { return await s.getDownloadURL(s.ref(s.st, path)); } catch (e) { if (e.code !== 'storage/object-not-found') throw e; }
  const src = await (await fetch(await adminUrl(mediaPath(vid, mid, 'm')))).blob();
  const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(src); });
  studioFn ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), auth()]); const f = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001); return m.httpsCallable(f, 'carStudio', { timeout: 125000 }); })().catch(e => { studioFn = null; throw e; });
  const { data } = await (await studioFn)({ image: b64 });
  const img = await createImageBitmap(await (await fetch(`data:${data.mime};base64,${data.data}`)).blob());
  const k = Math.min(1, 1600 / img.width), c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  await upload(path, await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9)), 'private,max-age=2592000,immutable');
  return s.getDownloadURL(s.ref(s.st, path));
}
// 차량 사진은 고칠 때마다 새 번호로 올라가 같은 주소의 내용이 바뀌지 않는다 → 고객 기기에 30일 보관(다시 받지 않아 다운로드 요금 절약)
async function upload(path, blob, cache = 'public,max-age=3600') {
  const s = await storage();
  await s.uploadBytes(s.ref(s.st, path), blob, { contentType: blob.type, cacheControl: cache });
}
async function removeFile(path) { try { const s = await storage(); await s.deleteObject(s.ref(s.st, path)); } catch (e) { if (e.code !== 'storage/object-not-found') console.warn('파일 삭제 실패', path, e); } }
// 예전에 올린 차량 사진(작은·목록·상세 크기)의 브라우저 보관 기간을 새 사진과 같게(30일) 한 번만 맞춘다.
// 관리자 앱을 열면 뒤에서 조용히 실행하고, 다 끝나면 appSettings/maint.photoCache 에 표시해 다시 하지 않는다. 원본과 다른 폴더는 건드리지 않는다
export async function fixPhotoCache() {
  if (demo || !me) return;
  const f = await fs(), D = f.doc(f.db, 'appSettings', 'maint'), cur = await f.getDoc(D);
  if (cur.exists() && cur.data().photoCache === 1) return;
  const s = await storage(), vs = await listVehicles();
  const ms = await Promise.all(vs.map(v => f.getDocs(f.collection(f.db, 'vehicles', v.id, 'vehicleMedia')).then(r => r.docs.map(d => [v.id, d.id]))));
  const files = ms.flat().flatMap(([vid, mid]) => ['s', 'm', 'l'].map(z => s.ref(s.st, mediaPath(vid, mid, z))));
  // 파일이 없는 사진 기록(지운 사진 등)은 건너뛴다. 하나라도 바뀌었으면(또는 사진이 없으면) 끝난 것으로 표시한다
  let ok = 0, bad = 0;
  for (let i = 0; i < files.length; i += 6) await Promise.all(files.slice(i, i + 6).map(r => s.updateMetadata(r, { cacheControl: 'private,max-age=2592000,immutable' }).then(() => ok++, () => bad++)));
  if (ok || !files.length) await f.raw.setDoc(D, { photoCache: 1, photoCacheN: ok, photoCacheAt: f.serverTimestamp() }, { merge: true });
  return { ok, bad };
}
export const removeLeadPhotos = (id, n) => Promise.all(Array.from({ length: n }, (_, i) => removeFile(`leads/${id}/${i}.jpg`)));
export const removeSellPhotos = (id, n) => Promise.all(Array.from({ length: n }, (_, i) => removeFile(`sellQuotes/${id}/${i}.jpg`)));
export const removeMediaFiles = (vid, mid) => Promise.all(['s', 'm', 'l'].map(z => removeFile(mediaPath(vid, mid, z))));

/* ---------- 차량 ---------- */
const snap = d => ({ ...withDefaults(d.data()), id: d.id });
// 차량 목록은 메뉴마다 쓰므로 1분 동안 저장본을 쓰고, 10분까지는 저장본을 먼저 보이며 뒤에서 새로 받는다(이 탭에서 저장하면 바로 비움)
export const listVehicles = () => cached('vehicles', async () => {
  const f = await fs(), all = (await f.getDocs(f.collection(f.db, 'vehicles'))).docs.map(snap);
  syncListed(all).catch(e => console.warn('판매 목록 묶음 갱신 실패', e));
  return all;
}, { ttl: 60e3, swr: 10 * 60e3 });

/* ---------- 고객용 판매 목록 묶음 ---------- */
// 고객 화면이 방문마다 판매 중인 차량을 한 대씩 모두 읽지 않도록, 목록에 필요한 값만 묶어 homepageSettings/listed(+listed1, listed2…)에 둔다.
// 방문자당 읽기 = 묶음 수(150대당 1건). 관리자가 차량 목록을 서버에서 받을 때마다 실제 차량과 비교해 다르면 다시 쓴다(빠진 갱신도 스스로 맞춰짐).
// 상세 화면·상담 연결은 여전히 차량 문서를 직접 읽어 최신 가격·상태를 확인한다. 공개 차량의 공개 값만 담는다(비공개 정보는 private 아래라 애초에 없음)
const PACK = 150;
const slim = v => { const x = { ...v }; delete x.intro; delete x.legal; delete x.photosChecked; if (x.dealerNote) x.dealerNote = String(x.dealerNote).slice(0, 160); return x; };
const hash = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + t.length.toString(36); };
let syncAt = 0;
async function syncListed(all) {
  if (demo || !me || Date.now() - syncAt < 60e3) return; syncAt = Date.now();
  const cars = all.filter(isListed).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)).map(slim), sig = hash(JSON.stringify(cars));
  const f = await fs(), D = id => f.doc(f.db, 'homepageSettings', id), cur = await f.getDoc(D('listed'));
  if (cur.exists() && cur.data().sig === sig) return;
  const parts = []; for (let i = 0; i < cars.length; i += PACK) parts.push(cars.slice(i, i + PACK));
  // 저장본을 비우지 않는 원래 쓰기 함수(방금 받은 차량 목록을 다시 읽지 않게)
  const b = f.raw.writeBatch(f.db);
  b.set(D('listed'), { v: 1, sig, n: cars.length, parts: Math.max(1, parts.length), cars: parts[0] || [], at: f.serverTimestamp() });
  for (let i = 1; i < parts.length; i++) b.set(D('listed' + i), { sig, cars: parts[i] });
  await b.commit();
}
// 차량을 저장·삭제한 뒤: 목록을 새로 받아 묶음을 바로 맞춘다(다음 화면도 이 결과를 쓰므로 읽기가 늘지 않는다)
const afterVehicleWrite = () => { syncAt = 0; setTimeout(() => listVehicles().catch(() => {}), 0); };
export async function loadVehicle(id) {
  const f = await fs();
  const [v, p, m, ft, ph] = await Promise.all([f.getDoc(f.doc(f.db, 'vehicles', id)), f.getDoc(f.doc(f.db, 'vehicles', id, 'private', 'data')),
    f.getDocs(f.collection(f.db, 'vehicles', id, 'vehicleMedia')), f.getDoc(f.doc(f.db, 'featuredVehicles', id)), f.getDoc(f.doc(f.db, 'vehicles', id, 'private', 'photos')).catch(() => null)]);
  if (!v.exists()) return null;
  // PHOTO STUDIO 보정 기록(관리자 전용). 원본이 없는 사진은 보정이 이미 사진에 들어 있으므로 기록만 남기고 값은 비운다
  const pd = ph?.exists() ? ph.data() : {}, eds = pd.ed || {};
  const edOf = (x, e) => !e ? null : e.base === 'screen' && !x.orig ? { ...e, st: null, ao: false, mn: {}, rot: 0, tilt: 0, crop: null, masks: [] } : e;
  const media = m.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order).map(x => ({ ...x, ed: edOf(x, eds[x.id]) }));
  return { vehicle: snap(v), priv: { ...newPrivate(), ...(p.exists() ? p.data() : {}) }, media, featured: ft.exists() ? ft.data() : null, look: { style: pd.style || '', tpl: pd.tpl || '' } };
}
export async function mediaWithUrls(vid, media) {
  return Promise.all(media.map(async m => m.local ? { ...m, s: m.local.s, m: m.local.m, l: m.local.l } : { ...m, ...Object.fromEntries(await Promise.all(['s', 'm', 'l'].map(async z => [z, await adminUrl(mediaPath(vid, m.id, z)).catch(() => '')]))) }));
}
export class ConflictError extends Error {}
export class PublishError extends Error { constructor(p) { super('공개에 필요한 정보가 부족합니다'); this.problems = p; } }

const strip = v => { const x = { ...v }; delete x.id; return x; };
// 판매 상태·공개 여부에 따라 자동으로 정해지는 값을 한곳에서 계산한다
function derive(v, priv) {
  if (v.status === 'preparing' || v.deletedAt || v.isTest) v.published = false;
  v.legal.plate = v.status !== 'sold' && v.legal.showPlate ? (priv.plate || '') : '';
  return v;
}
async function commit(o) { const r = await commit0(o); afterVehicleWrite(); return r; }
async function commit0({ id, isNew, change, privChange, media, look, featuredWish, reason }) {
  const f = await fs(), D = (...p) => f.doc(f.db, ...p), now = f.serverTimestamp();
  return f.runTransaction(f.db, async tx => {
    const [vs, ps, fs_, ds, cs] = await Promise.all([tx.get(D('vehicles', id)), tx.get(D('vehicles', id, 'private', 'data')), tx.get(D('featuredVehicles', id)), tx.get(D('dealerProfiles', 'main')), isNew ? tx.get(D('appSettings', 'counter')) : null]);
    if (!isNew && !vs.exists()) throw new ConflictError('이미 삭제된 차량입니다.');
    const old = vs.exists() ? withDefaults(vs.data()) : null;
    const v = change(old ? structuredCloneSafe(old) : newVehicle(), old);
    const priv = { ...newPrivate(), ...(ps.exists() ? ps.data() : {}), ...privChange };
    derive(v, priv);
    // 공개 중인 가격을 내린 기록. 고객 화면 표시는 관리자가 따로 켜야 하며, 가격을 바꿀 때마다 다시 꺼진다
    if (old && old.price > 0 && v.price > 0 && v.price !== old.price) {
      const down = old.published && old.status !== 'sold' && v.price < old.price;
      v.priceWas = down ? old.price : null; v.priceDropAt = down ? now : null; v.showDrop = false;
    }
    if (v.published) { const p = publishProblems(v, ds.exists() ? ds.data() : null, media || null, priv); if (p.length) throw new PublishError(p); }
    v.rev = (old?.rev || 0) + 1; v.updatedAt = now;
    if (isNew) {
      const year = String(new Date().getFullYear()).slice(2), c = cs.exists() ? cs.data() : {}, n = (c['y' + year] || 0) + 1;
      v.stockNo = `P${year}-${String(n).padStart(4, '0')}`; v.createdAt = now;
      tx.set(D('appSettings', 'counter'), { ['y' + year]: n }, { merge: true });
    } else { v.stockNo = old.stockNo; v.createdAt = old.createdAt; v.isTest = old.isTest; }
    if (!old || old.status !== v.status) {
      v.statusAt = now;
      tx.set(D('vehicleStatusHistory', uid(20)), { vehicleId: id, stockNo: v.stockNo, from: old?.status || null, to: v.status, at: now, by: me.uid });
    }
    // 가격 변경 이력: 공개 가능한 값만 차량 아래에, 이유와 담당자는 관리자 전용 기록에 남긴다
    if (old && old.price > 0 && v.price > 0 && old.price !== v.price) {
      tx.set(D('vehicles', id, 'priceHistory', `r${v.rev}`), { from: old.price, to: v.price, at: now });
      tx.set(D('auditLogs', uid(20)), { kind: 'price', vehicleId: id, stockNo: v.stockNo, text: `${old.price} → ${v.price}만원`, reason: reason || '', by: me.uid, at: now });
    }
    // 최초 등록가격: 처음 가격을 넣은 저장에서 한 번만 정한다(이전 값을 모르는 기존 차량은 이번 저장 전 가격)
    v.priceFirst = old?.priceFirst > 0 ? old.priceFirst : old?.price > 0 ? old.price : v.price > 0 ? v.price : null;
    if (isNew) v.published = false;
    tx.set(D('vehicles', id), strip(v));
    if (privChange || !ps.exists()) tx.set(D('vehicles', id, 'private', 'data'), priv);
    if (media) media.forEach((m, i) => tx.set(D('vehicles', id, 'vehicleMedia', m.id), { order: i, category: m.category || '기타', shot: m.shot || '', note: (m.note || '').slice(0, 200), hash: m.hash || '', orig: m.orig || '', actual: m.actual === true, checked: m.checked === true, w: m.w || 0, h: m.h || 0, ...frameOf(m) }));
    // 사진별 보정 기록과 이 차량의 스타일은 고객이 읽을 수 없는 private 아래에 둔다
    if (media && look) tx.set(D('vehicles', id, 'private', 'photos'), { style: look.style || '', tpl: look.tpl || '', ed: clone(Object.fromEntries(media.filter(m => m.ed).map(m => [m.id, m.ed]))) });
    // 사진별 보정 기록과 이 차량의 스타일은 고객이 읽을 수 없는 private 아래에 둔다
    if (media && look) tx.set(D('vehicles', id, 'private', 'photos'), { style: look.style || '', tpl: look.tpl || '', ed: clone(Object.fromEntries(media.filter(m => m.ed).map(m => [m.id, m.ed]))) });
    // 추천: 판매 완료·삭제되면 목록에서 제외, 비공개·계약 진행이면 노출만 중단
    const of = fs_.exists() ? fs_.data() : null;
    if (v.status === 'sold' || v.deletedAt || featuredWish === false) { if (of) tx.delete(D('featuredVehicles', id)); }
    else if (of || featuredWish) {
      const n = { order: of?.order ?? Date.now(), title: of?.title || '', copy: of?.copy || '', visible: of?.visible ?? true };
      tx.set(D('featuredVehicles', id), { ...n, active: n.visible && canFeature(v) });
    }
    return { id, stockNo: v.stockNo, rev: v.rev, priceWas: v.priceWas ?? null, showDrop: v.showDrop === true };
  });
}
const structuredCloneSafe = v => { const c = clone(v); for (const k of ['createdAt', 'updatedAt', 'statusAt', 'deletedAt', 'priceDropAt']) if (v[k]) c[k] = v[k]; return c; };
const EDITABLE = Object.keys(newVehicle()).filter(k => !['stockNo', 'isTest', 'deletedAt', 'rev', 'priceWas', 'priceDropAt'].includes(k));

export class UploadError extends Error { constructor(list) { super(`사진 ${list.length}장을 올리지 못했습니다. 인터넷 연결을 확인한 뒤 ‘다시 시도’를 눌러 주세요.`); this.list = list; } }
// 화면용 3종은 vehicles/, 원본은 관리자만 볼 수 있는 originals/ 에 둔다
export const originalPath = (vid, oid) => `originals/${vid}/${oid}`;
async function uploadPhoto(id, m, onStep) {
  m.sent ??= {};
  const put = async (k, path, blob) => { if (!m.sent[k]) { await upload(path, blob, k === 'o' ? undefined : 'private,max-age=2592000,immutable'); m.sent[k] = true; } onStep(); };
  await Promise.all(['s', 'm', 'l'].map(z => put(z, mediaPath(id, m.id, z), m.blobs[z])));
  // 원본 보관은 판매에 필수가 아니므로, 실패해도 저장을 막지 않고 원본 없음으로 남긴다
  if (m.file && m.orig) try { await put('o', originalPath(id, m.orig), m.file); } catch (e) { console.warn('원본 보관 실패', e); m.orig = ''; m.origFail = true; }
}
async function uploadPhotos(id, list, onProgress) {
  const queue = [...list], failed = []; let done = 0;
  const work = async () => {
    for (let m; m = queue.shift();) {
      const n = m.file && m.orig ? 4 : 3; let k = 0; m.up = 'up'; onProgress?.(done, list.length, m, 0);
      try { await uploadPhoto(id, m, () => onProgress?.(done, list.length, m, ++k / n)); m.up = 'done'; done++; }
      catch (e) { console.error(e); m.up = 'fail'; failed.push(m); }
      onProgress?.(done, list.length, m, 1);
    }
  };
  await Promise.all([work(), work(), work()]);
  if (failed.length) throw new UploadError(failed);
}
// 등록·수정 화면의 저장. media는 화면의 순서 그대로, 새 사진은 blobs를 가진다
export async function saveVehicle({ id, isNew, data, priv, media, look, removed, baseRev, featuredWish, isTest }, onProgress) {
  // 사진을 먼저 올린다. 중간에 실패하면 차량 정보는 바뀌지 않는다
  await uploadPhotos(id, media.filter(m => m.blobs), onProgress);
  const wantPublished = data.published;
  const put = pub => (v, old) => {
    if (old && old.rev !== baseRev) throw new ConflictError('다른 기기나 창에서 먼저 수정했습니다. 새로 불러온 뒤 다시 수정해 주세요.');
    for (const k of EDITABLE) v[k] = clone(data[k] ?? null);
    v.published = pub; v.isTest = old ? old.isTest : !!isTest;
    v.cover = media[0] ? { mid: media[0].id, actual: media[0].actual === true } : null; v.photoCount = media.length; v.photosChecked = media.every(m => m.checked === true);
    return v;
  };
  let r = await commit({ id, isNew, change: put(isNew ? false : wantPublished), privChange: priv, media, look, featuredWish });
  // 서버 규칙상 신규 차량은 비공개로만 만들어진다. 공개를 요청했다면 이어서 공개한다
  if (isNew && wantPublished) try { r = await commit({ id, change: v => { v.published = true; return v; }, media, featuredWish }); } catch (e) { e.saved = r; throw e; }
  const f = await fs();
  for (const x of removed) {
    await f.deleteDoc(f.doc(f.db, 'vehicles', id, 'vehicleMedia', x.id)); await removeMediaFiles(id, x.id);
    // 회전·가리기로 바꾼 사진은 같은 원본을 이어서 쓴다
    if (x.orig && !media.some(m => m.orig === x.orig)) await removeFile(originalPath(id, x.orig));
  }
  return r;
}
// 목록에서 바로 바꾸는 값(가격, 상태, 공개, 추천)
export function quick(id, patch, featuredWish, reason, privChange) {
  return commit({ id, change: v => Object.assign(v, patch), featuredWish, reason, privChange });
}
// 여러 대를 차례로 공개한다(판매 준비 중은 판매 가능으로). 한 대가 안 되어도 나머지는 계속하고, 목록 갱신은 끝에 한 번만 한다
export async function publishMany(ids, onStep) {
  const done = [], failed = [];
  for (const id of ids) {
    onStep?.(done.length + failed.length + 1, ids.length);
    try {
      await commit0({ id, change: v => {
        if (v.status === 'sold' || v.deletedAt) throw new ConflictError('이미 판매 완료되었거나 삭제된 차량입니다.');
        v.published = true; if (v.status === 'preparing') v.status = 'available'; return v;
      } });
      done.push(id);
    } catch (error) {
      console.error(error); failed.push({ id, error });
      if (error.code === 'unavailable') { for (const x of ids.slice(done.length + failed.length)) failed.push({ id: x, error }); break; } // 연결이 끊기면 나머지는 시도하지 않는다
    }
  }
  if (done.length) afterVehicleWrite();
  return { done, failed };
}
export const trash = id => fs().then(f => quick(id, { deletedAt: f.serverTimestamp(), published: false }));
export const restore = id => quick(id, { deletedAt: null, published: false });
export async function destroy(id) {
  const f = await fs(), ms = await f.getDocs(f.collection(f.db, 'vehicles', id, 'vehicleMedia'));
  for (const m of ms.docs) { await removeMediaFiles(id, m.id); const o = m.data().orig; if (o) await removeFile(originalPath(id, o)); await f.deleteDoc(m.ref); }
  await f.deleteDoc(f.doc(f.db, 'vehicles', id, 'private', 'data'));
  await f.deleteDoc(f.doc(f.db, 'vehicles', id, 'private', 'photos'));
  await f.deleteDoc(f.doc(f.db, 'vehicles', id, 'private', 'work'));
  await f.deleteDoc(f.doc(f.db, 'featuredVehicles', id));
  await f.deleteDoc(f.doc(f.db, 'vehicles', id));
  afterVehicleWrite();
}
export async function history(id) {
  const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'vehicleStatusHistory'), f.where('vehicleId', '==', id)));
  return s.docs.map(d => d.data()).sort((a, b) => toMs(b.at) - toMs(a.at));
}

/* ---------- 추천 ---------- */
export async function listFeatured() {
  const f = await fs();
  return (await f.getDocs(f.collection(f.db, 'featuredVehicles'))).docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order);
}
export async function saveFeatured(rows, removedIds) {
  const f = await fs(), D = (...p) => f.doc(f.db, ...p);
  await f.runTransaction(f.db, async tx => {
    const vs = await Promise.all(rows.map(r => tx.get(D('vehicles', r.id))));
    rows.forEach((r, i) => {
      const v = vs[i].exists() ? vs[i].data() : null;
      if (!v || v.status === 'sold' || v.deletedAt) { tx.delete(D('featuredVehicles', r.id)); return; }
      tx.set(D('featuredVehicles', r.id), { order: i, title: r.title || '', copy: r.copy || '', visible: r.visible !== false, active: r.visible !== false && canFeature(v) });
    });
    removedIds.forEach(id => tx.delete(D('featuredVehicles', id)));
  });
}

/* ---------- 홈페이지, 딜러 ---------- */
const one = (...p) => cached('doc:' + p.join('/'), async () => { const f = await fs(), s = await f.getDoc(f.doc(f.db, ...p)); return s.exists() ? s.data() : null; }, { ttl: 5 * 60e3 });
export const getDealer = () => one('dealerProfiles', 'main');
export const getHome = async () => ({ ...DEFAULT_HOME, ...await one('homepageSettings', 'main') });
export async function dealerWithUrl() { const d = await getDealer(); return d && { ...d, photoUrl: d.photoPath ? fileUrl(d.photoPath) : '' }; }
export async function saveDealer(d, photo) {
  const f = await fs(), data = { ...d }; delete data.photoUrl;
  // 값이 없는(undefined) 칸이 있으면 Firestore가 invalid-argument로 저장을 거절한다(v4.97.1)
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  const old = data.photoPath;
  if (photo) { data.photoPath = `site/dealer_${uid()}.jpg`; await upload(data.photoPath, photo); }
  await f.setDoc(f.doc(f.db, 'dealerProfiles', 'main'), { ...data, updatedAt: f.serverTimestamp() });
  if (photo && old) removeFile(old);
  return data;
}
export async function saveHome(h, logo, imgs = {}) {
  // 다른 메뉴에서 저장한 값(메뉴, 접수, 통계)을 덮어쓰지 않도록 이 화면의 값만 합친다
  const f = await fs(), cur = await one('homepageSettings', 'main') || {}, data = { ...h }, old = cur.logoPath;
  if (logo) { data.logoPath = `site/logo_${uid()}.${logo.type === 'image/png' ? 'png' : 'jpg'}`; await upload(data.logoPath, logo); }
  // 메인 이미지: 스마트폰용(heroImgM)과 PC용(heroImgPc)
  for (const [k, b] of Object.entries(imgs)) if (b) { data[k] = `site/${k}_${uid()}.${b.type === 'image/webp' ? 'webp' : 'jpg'}`; await upload(data[k], b); }
  await f.setDoc(f.doc(f.db, 'homepageSettings', 'main'), { ...data, updatedAt: f.serverTimestamp() }, { merge: true });
  for (const k of ['heroImgM', 'heroImgPc']) if (k in data && cur[k] && cur[k] !== data[k]) removeFile(cur[k]);
  if (old && old !== data.logoPath) removeFile(old);
  return data;
}
export async function listBanners() {
  const f = await fs(), s = await f.getDocs(f.collection(f.db, 'homepageSettings', 'main', 'banners'));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order);
}
export async function saveBanners(list, removed) {
  const f = await fs();
  for (const b of list) if (b.blobs) await Promise.all(['m', 'l'].map(z => upload(`site/banner_${b.id}_${z}.jpg`, b.blobs[z])));
  const w = f.writeBatch(f.db), D = id => f.doc(f.db, 'homepageSettings', 'main', 'banners', id);
  list.forEach((b, i) => w.set(D(b.id), { order: i, visible: b.visible !== false }));
  removed.forEach(id => w.delete(D(id)));
  await w.commit();
  for (const id of removed) for (const z of ['m', 'l']) removeFile(`site/banner_${id}_${z}.jpg`);
}

// 홈페이지 설정 중 일부 값만 바꾼다
export async function patchHome(p) { const f = await fs(); await f.setDoc(f.doc(f.db, 'homepageSettings', 'main'), { ...p, updatedAt: f.serverTimestamp() }, { merge: true }); }
export async function uploadSite(name, blob) { const p = `site/${name}_${uid()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`; await upload(p, blob); return p; }
export const removeSite = removeFile;
// 주요 옵션 공통 사진(고객 상세 03 화면). 바꾼 사진의 이전 파일은 지운다
export const getOptionArt = () => one('homepageSettings', 'optionArt');
export async function saveOptionArt(items, oldPath) { const f = await fs(); await f.setDoc(f.doc(f.db, 'homepageSettings', 'optionArt'), { items, updatedAt: f.serverTimestamp() }); clearCache(); [].concat(oldPath || []).forEach(removeFile); } // oldPath: 경로 하나 또는 여러 개
export async function listUsers() { const f = await fs(); return (await f.getDocs(f.collection(f.db, 'users'))).docs.map(d => ({ id: d.id, ...d.data() })); }

/* ---------- 설정 ---------- */
export async function addSamples(list) {
  const COLORS = { silver: '실버', white: '화이트', red: '레드', black: '블랙', blue: '블루' };
  for (const s of list) {
    const d = newVehicle();
    Object.assign(d, { model: s.model, trim: s.trim, year: s.year, firstReg: `${s.year}-${String(s.month).padStart(2, '0')}-01`, km: s.km, price: s.price, extColor: s.colorName || COLORS[s.color], stage: 'complete', intro: '관리자 기능 확인용 테스트 차량입니다. 실제 판매 차량이 아닙니다.' });
    await saveVehicle({ id: uid(), isNew: true, data: d, priv: newPrivate(), media: [], removed: [], isTest: true });
  }
}
export async function backup() {
  const f = await fs(), vs = await listVehicles(), out = { exportedAt: new Date().toISOString(), vehicles: [] };
  for (const v of vs) { const x = await loadVehicle(v.id); out.vehicles.push(x); }
  out.featured = await listFeatured(); out.dealer = await getDealer(); out.home = await getHome(); out.banners = await listBanners();
  for (const c of ['leads', 'vehicleFinance', 'expenses', 'marketListings', 'insights', 'contents']) out[c] = (await f.getDocs(f.collection(f.db, c))).docs.map(d => ({ id: d.id, ...d.data() }));
  out.history = (await f.getDocs(f.collection(f.db, 'vehicleStatusHistory'))).docs.map(d => d.data());
  return out;
}
export function errText(e) {
  const c = e?.code || '';
  if (demo && /예시 미리보기/.test(e?.message)) return e.message;
  if (e instanceof ConflictError || e instanceof UploadError) return e.message;
  if (e instanceof PublishError) return `공개할 수 없습니다. 부족한 항목: ${e.problems.map(p => p.label).join(', ')}`;
  if (/permission-denied|unauthorized/.test(c)) return '저장 권한이 없거나 공개 조건을 충족하지 못했습니다. 다시 로그인한 뒤 시도해 주세요.';
  if (/unavailable|network|retry-limit|failed-precondition/.test(c) || e instanceof TypeError) return '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 저장해 주세요. 입력한 내용은 그대로 남아 있습니다.';
  if (/aborted/.test(c)) return '동시에 다른 저장이 진행되었습니다. 다시 시도해 주세요.';
  if (/quota|resource-exhausted/.test(c)) return '저장 한도를 초과했습니다. Firebase 요금제 사용량을 확인해 주세요.';
  return `처리하지 못했습니다. ${c || e?.message || ''}`;
}
// v5.50 차량별 입력 시간(관리자 전용 private/work): 활동 중인 시간만 더한다. 고객 화면·공개 문서에는 쓰지 않는다
export async function loadWork(id) { const f = await fs(), s = await f.getDoc(f.doc(f.db, 'vehicles', id, 'private', 'work')); return s.exists() ? s.data() : null; }
export async function saveWork(id, w) { const f = await fs(); await f.setDoc(f.doc(f.db, 'vehicles', id, 'private', 'work'), { ...w, at: f.serverTimestamp() }, { merge: true }); }
export async function loadPlate(id) { return (await one('vehicles', id, 'private', 'data'))?.plate || ''; }
// 회원 서류(계약서·성능점검기록부 등): 본인 회원과 관리자만 여는 곳에 올린다(storage.rules memberDocs)
export async function uploadMemberDoc(mid, blob) {
  const ext = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp' }[blob.type] || 'jpg', p = `memberDocs/${mid}/${uid()}.${ext}`, s = await storage();
  await s.uploadBytes(s.ref(s.st, p), blob, { contentType: blob.type || 'image/jpeg', cacheControl: 'private,max-age=0' }); return p;
}
export const removeMemberDoc = p => removeFile(p);
export const siteFileUrl = p => fileUrl(p);
