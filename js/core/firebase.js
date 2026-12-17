import { firebaseConfig, siteKeys } from '../config.js';
import { demo } from './demo-flag.js';
export { demo };
export const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';

// 내 PC(localhost)에서는 항상 에뮬레이터만 쓴다. 테스트가 실제 서버 데이터를 건드리지 못하게 하기 위해서다.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const emulator = local;
export const configured = emulator || demo || !!firebaseConfig.projectId;
const cfg = emulator ? { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-partners', storageBucket: 'demo-partners.appspot.com', appId: 'demo' } : firebaseConfig;
export const projectId = cfg.projectId || 'partners';

// 예시 미리보기: 서버 대신 이 탭의 예시 저장소를 쓴다. 켜지 않은 화면에서는 내려받지도 않는다
let D = null, demoP;
export const demoStore = () => demoP ??= import('./demo.js').then(async m => { await m.start(); return D = m; }).catch(e => { demoP = null; throw e; });

let app;
export async function getApp() {
  if (demo) throw new Error('예시 미리보기에서는 사용할 수 없습니다');
  if (!configured) throw new Error('not-configured');
  const { initializeApp } = await import(SDK + 'firebase-app.js');
  if (!app) { app = initializeApp(cfg); await appCheck(app); }
  return app;
}
// 예시 미리보기에서 AI만 실제 서버로 보낸다(v4.45). 자료는 예시 저장소 그대로, AI 호출에는 이 기기의 업무앱 로그인을 쓴다
export async function liveApp() {
  if (!demo) return getApp();
  const { initializeApp, getApps } = await import(SDK + 'firebase-app.js');
  if (!app) { app = getApps().find(x => x.name === '[DEFAULT]') || initializeApp(cfg); await appCheck(app); }
  return app;
}
// App Check(reCAPTCHA Enterprise = Fraud Defense): 이 사이트에서 보낸 요청인지 확인하는 토큰을 붙인다(봇의 가짜 접수·과금 공격 방어). 키가 없거나 에뮬레이터면 건너뛴다.
// 실제 차단(적용)은 콘솔에서 '확인된 요청' 비율을 본 뒤 켠다
async function appCheck(a) {
  if (emulator || !siteKeys.appCheck) return;
  try {
    const m = await import(SDK + 'firebase-app-check.js');
    m.initializeAppCheck(a, { provider: new m.ReCaptchaEnterpriseProvider(siteKeys.appCheck), isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check', e); }
}
// 대표와 상담하기는 고객 쪽 로그인(익명)이 관리자 로그인과 섞이지 않게 이름을 붙인 별도 앱을 쓴다
let named = {};
export async function namedApp(name) {
  if (demo) throw new Error('예시 미리보기에서는 사용할 수 없습니다');
  if (!configured) throw new Error('not-configured');
  const { initializeApp } = await import(SDK + 'firebase-app.js');
  if (!named[name]) { named[name] = initializeApp(cfg, name); await appCheck(named[name]); }
  return named[name];
}
// 관리자·업무 앱 읽기 저장본: 메뉴를 옮길 때마다 같은 자료를 서버에서 다시 받지 않게 이 탭 메모리에 잠시 둔다.
// ttl 안에서는 저장본을 그대로, swr 안에서는 저장본을 먼저 보여 주고 뒤에서 새로 받는다. 같은 요청이 겹치면 한 번만 보낸다.
// 이 탭에서 저장·삭제가 일어나면(아래 wrapWrites) 모두 비워 고친 내용이 바로 보이게 한다. 로그아웃 때도 비운다(clearCache)
const C = new Map();
const copy = v => Array.isArray(v) ? v.map(x => x && typeof x === 'object' && !Array.isArray(x) ? { ...x } : x) : v && typeof v === 'object' ? { ...v } : v;
export function clearCache() { C.clear(); }
export function cached(key, fn, { ttl = 60e3, swr = 0 } = {}) {
  const c = C.get(key), age = c ? Date.now() - c.at : Infinity;
  const load = () => { const e = { at: Date.now(), p: fn() }; C.set(key, e); e.p.then(() => { e.ok = true; }, () => { if (C.get(key) === e) C.delete(key); }); return e; };
  let e = c;
  if (!c || (age >= ttl && !(c.ok && age < swr))) e = load();
  else if (age >= ttl && !c.bg) { c.bg = true; const n = { at: Date.now(), p: fn() }; n.p.then(() => { n.ok = true; if (C.get(key) === c) C.set(key, n); }, () => { c.bg = false; }); }
  return e.p.then(copy);
}
const wrapWrites = m => {
  const o = {}, done = p => p.finally(clearCache);
  for (const k of ['setDoc', 'updateDoc', 'deleteDoc', 'addDoc']) if (m[k]) o[k] = (...a) => done(m[k](...a));
  if (m.runTransaction) o.runTransaction = (...a) => done(m.runTransaction(...a));
  if (m.writeBatch) o.writeBatch = (...a) => { const b = m.writeBatch(...a), c = b.commit.bind(b); b.commit = () => done(c()); return b; };
  return o;
};
let fsP;
export function fs() {
  return fsP ??= (async () => {
    if (demo) { const l = (await demoStore()).lite; return { ...l, ...wrapWrites(l), raw: l }; }
    const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-firestore-lite.js')]);
    const db = m.getFirestore(a);
    if (emulator) m.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    return { ...m, ...wrapWrites(m), raw: m, db };
  })().catch(e => { fsP = null; throw e; });
}

// 공개 파일 주소. 토큰을 쓰지 않으므로 공개를 취소하면 서버 규칙에 의해 바로 막힌다.
const host = emulator ? 'http://127.0.0.1:9199' : 'https://firebasestorage.googleapis.com';
export const fileUrl = path => D ? D.file(path) : `${host}/v0/b/${cfg.storageBucket}/o/${encodeURIComponent(path)}?alt=media`;
export const mediaPath = (vid, mid, size) => `vehicles/${vid}/${mid}_${size}.jpg`;
