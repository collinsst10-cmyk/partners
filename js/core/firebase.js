import { firebaseConfig } from '../config.js';
import { demo } from './demo-flag.js';
export { demo };
export const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';

// 내 PC(localhost)에서는 항상 에뮬레이터만 쓴다. 테스트가 실제 서버 데이터를 건드리지 못하게 하기 위해서다.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const emulator = local;
export const configured = emulator || demo || !!firebaseConfig.projectId;
const cfg = emulator ? { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-partners', storageBucket: 'demo-partners.appspot.com', appId: 'demo' } : firebaseConfig;

// 예시 미리보기: 서버 대신 이 탭의 예시 저장소를 쓴다. 켜지 않은 화면에서는 내려받지도 않는다
let D = null, demoP;
export const demoStore = () => demoP ??= import('./demo.js').then(async m => { await m.start(); return D = m; }).catch(e => { demoP = null; throw e; });

let app;
export async function getApp() {
  if (demo) throw new Error('예시 미리보기에서는 사용할 수 없습니다');
  if (!configured) throw new Error('not-configured');
  const { initializeApp } = await import(SDK + 'firebase-app.js');
  return app ??= initializeApp(cfg);
}
// 대표와 상담하기는 고객 쪽 로그인(익명)이 관리자 로그인과 섞이지 않게 이름을 붙인 별도 앱을 쓴다
let named = {};
export async function namedApp(name) {
  if (demo) throw new Error('예시 미리보기에서는 사용할 수 없습니다');
  if (!configured) throw new Error('not-configured');
  const { initializeApp } = await import(SDK + 'firebase-app.js');
  return named[name] ??= initializeApp(cfg, name);
}
let fsP;
export function fs() {
  return fsP ??= (async () => {
    if (demo) return (await demoStore()).lite;
    const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-firestore-lite.js')]);
    const db = m.getFirestore(a);
    if (emulator) m.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    return { ...m, db };
  })().catch(e => { fsP = null; throw e; });
}

// 공개 파일 주소. 토큰을 쓰지 않으므로 공개를 취소하면 서버 규칙에 의해 바로 막힌다.
const host = emulator ? 'http://127.0.0.1:9199' : 'https://firebasestorage.googleapis.com';
export const fileUrl = path => D ? D.file(path) : `${host}/v0/b/${cfg.storageBucket}/o/${encodeURIComponent(path)}?alt=media`;
export const mediaPath = (vid, mid, size) => `vehicles/${vid}/${mid}_${size}.jpg`;
