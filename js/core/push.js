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
  if (!(await navigator.serviceWorker.getRegistration(to('') || './'))) await navigator.serviceWorker.register(to('sw.js'), { scope: to('') || './' });
  // 활성화된 등록을 쓴다(설치 중인 등록으로 구독하면 iPhone에서 실패하는 경우가 있다)
  const reg = await navigator.serviceWorker.ready;
  const [app, m] = await Promise.all([getApp(), import(SDK + 'firebase-messaging.js')]);
  if (!(await m.isSupported())) throw new Error('이 브라우저는 알림을 지원하지 않아요');
  const get = () => m.getToken(m.getMessaging(app), { vapidKey: siteKeys.vapid, serviceWorkerRegistration: reg });
  // iPhone 홈 화면 앱은 허용 직후 첫 구독이 'push service error'로 실패하는 경우가 있어 한 번 더 시도한다(v4.59)
  try { return await get(); } catch (e) { console.warn('push token retry', e); await new Promise(r => setTimeout(r, 1200)); return get(); }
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

// 알림 켜기 실패 이유를 고객이 할 일로 바꾼다(코드는 괄호로 남겨 문의 때 확인)
export function pushErr(e) {
  const c = String(e?.code || e?.name || '').replace(/^messaging\//, ''), m = String(e?.message || '');
  if (/알림|브라우저/.test(m)) return m;
  if (/permission|denied|blocked/i.test(c + m)) return '휴대폰 설정 › 알림에서 PARTNERS 알림을 허용해 주세요';
  if (/network|offline|fetch/i.test(c + m)) return '인터넷 연결을 확인하고 다시 눌러 주세요';
  return `알림을 켜지 못했어요. 잠시 후 다시 눌러 주세요${c ? ` (${c.slice(0, 30)})` : ''}`;
}
