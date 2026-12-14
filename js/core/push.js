// 고객 휴대폰 알림(무료 푸시): 관심차량 가격 인하·희망 모델 입고. 이름·연락처 없이 이 기기의 알림 토큰만 서버(pushAlerts)에 남긴다.
// 발송은 서버 함수 notifyVehicle. iPhone은 홈 화면에 설치한 앱에서만 받을 수 있다
import { SDK, getApp, fs, configured, demo } from './firebase.js';
import { siteKeys } from '../config.js';
import { to } from './site.js';

const ios = /iP(hone|ad|od)/.test(navigator.userAgent);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// 이 기기에서 쓸 수 있는지: 'ok' | 'install'(iPhone 홈 화면 설치 필요) | 'no'
export function pushState() {
  if (!configured || !siteKeys.vapid || !('serviceWorker' in navigator)) return 'no';
  if (ios && !standalone()) return 'install';
  return 'Notification' in window && 'PushManager' in window ? 'ok' : 'no';
}
let tokP;
async function token() {
  if (demo) return 'demo-token-' + 'x'.repeat(20);
  if (await Notification.requestPermission() !== 'granted') throw new Error('알림을 허용해야 받을 수 있어요. 휴대폰 설정에서 허용해 주세요');
  const reg = await navigator.serviceWorker.getRegistration(to('') || './') || await navigator.serviceWorker.register(to('sw.js'), { scope: to('') || './' });
  await navigator.serviceWorker.ready;
  const [app, m] = await Promise.all([getApp(), import(SDK + 'firebase-messaging.js')]);
  if (!(await m.isSupported())) throw new Error('이 브라우저는 알림을 지원하지 않아요');
  return m.getToken(m.getMessaging(app), { vapidKey: siteKeys.vapid, serviceWorkerRegistration: reg });
}
// 이 기기의 알림 토큰(회원 관리 일정 알림용). quiet: 권한을 묻지 않고 이미 허용된 경우에만
export async function deviceToken(quiet = false) {
  if (pushState() !== 'ok' || (quiet && Notification.permission !== 'granted')) return '';
  return tokP ??= token().catch(e => { tokP = null; throw e; });
}
// list: [{ kind: 'price', vehicleId, vehicleName, want? } | { kind: 'stock', model }]
export async function subscribeAlerts(list) {
  const t = await (tokP ??= token().catch(e => { tokP = null; throw e; }));
  if (demo) return;
  const f = await fs(), { sid } = await import('./track.js');
  await Promise.all(list.map(x => f.addDoc(f.collection(f.db, 'pushAlerts'), { ...x, token: t, sid, createdAt: f.serverTimestamp() })));
}
