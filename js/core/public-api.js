// 고객 화면의 읽기 전용 데이터 접근
import { SDK, getApp, emulator, fs, fileUrl, mediaPath, configured, demo } from './firebase.js';
import { withDefaults, isListed, DEFAULT_HOME } from './model.js';
import { adminHint } from './track.js';

const val = s => s.exists() ? s.data() : null;
// 매물 관련 공개 자료는 같은 방문 안에서 2분 동안 다시 쓴다. 앱을 켜고 바로 매물조회를 열 때 HOME에서 받은 것을 그대로 써서 기다리지 않게
const MEMO_MS = 120e3;
const memo = (k, fn) => async () => {
  const key = 'partners-c:' + k, on = configured && !demo && !adminHint(); // 관리자 기기는 늘 새로 받는다(고친 내용이 바로 보이게)
  if (on) try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.at < MEMO_MS) return c.v; } catch {}
  const v = await fn();
  if (on) try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), v })); } catch {}
  return v;
};
export const getListed = memo('listed', async () => {
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'vehicles'), f.where('published', '==', true), f.where('status', 'in', ['available', 'contract'])));
  return s.docs.map(d => ({ ...withDefaults(d.data()), id: d.id })).filter(isListed);
});
// onVehicle: 사진 목록을 기다리지 않고 대표 사진을 먼저 불러오기 위한 알림
export async function getVehicle(id, onVehicle) {
  const f = await fs(), none = e => { if (e.code === 'permission-denied') return null; throw e; };
  // 차량과 사진 목록을 함께 요청한다. 비공개 차량은 서버 규칙이 둘 다 막는다
  const mediaP = f.getDocs(f.collection(f.db, 'vehicles', id, 'vehicleMedia')).catch(none); mediaP.catch(() => {});
  const d = await f.getDoc(f.doc(f.db, 'vehicles', id)).catch(none), v = d && val(d);
  if (!v || v.published !== true) return null;
  if (v.status !== 'sold') onVehicle?.({ ...v, id });
  const m = v.status === 'sold' ? { docs: [] } : await mediaP || { docs: [] };
  const media = m.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order).map(x => ({ ...x, ...urls(id, x.id) }));
  return { vehicle: { ...withDefaults(v), id }, media };
}
export const urls = (vid, mid) => ({ s: fileUrl(mediaPath(vid, mid, 's')), m: fileUrl(mediaPath(vid, mid, 'm')), l: fileUrl(mediaPath(vid, mid, 'l')) });
export const getFeatured = memo('featured', async () => {
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'featuredVehicles'), f.where('active', '==', true)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order);
});
// 관리자 화면이 실제 관심 기록으로 정한 배지(관심 증가·꾸준한 관심). 집계 후 8일이 지나면 표시하지 않는다. 숫자는 담지 않는다
export const getInterest = memo('interest', async () => {
  if (!configured || demo) return {};
  try {
    const f = await fs(), d = val(await f.getDoc(f.doc(f.db, 'homepageSettings', 'interest'))), o = {};
    if (!d || !(Date.now() - (+d.at || 0) < 8 * 864e5)) return o;
    for (const k of ['steady', 'rising']) for (const id of Array.isArray(d[k]) ? d[k] : []) o[id] = k;
    return o;
  } catch { return {}; }
});
export const getCost = memo('cost', async () => (await import('./suite-api.js')).getCostDefaults());
export async function getDealer() {
  const f = await fs(); const d = val(await f.getDoc(f.doc(f.db, 'dealerProfiles', 'main')));
  return d && { ...d, photoUrl: d.photoPath ? fileUrl(d.photoPath) : '' };
}
export async function getHome() {
  if (!configured) return { ...DEFAULT_HOME };
  const f = await fs(); const h = { ...DEFAULT_HOME, ...val(await f.getDoc(f.doc(f.db, 'homepageSettings', 'main'))) };
  h.logoUrl = h.logoPath ? fileUrl(h.logoPath) : '';
  h.heroM = h.heroImgM ? fileUrl(h.heroImgM) : ''; h.heroPc = h.heroImgPc ? fileUrl(h.heroImgPc) : '';
  return h;
}
export async function getBanners() {
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'homepageSettings', 'main', 'banners'), f.where('visible', '==', true)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order).map(b => ({ m: fileUrl(`site/banner_${b.id}_m.jpg`), l: fileUrl(`site/banner_${b.id}_l.jpg`) }));
}
export async function getContents(type, max = 100) {
  if (!configured) return [];
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'contents'), f.where('published', '==', true), f.where('type', '==', type)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).slice(0, max)
    .map(c => ({ ...c, photoUrl: c.photoPath ? fileUrl(c.photoPath) : '' }));
}
// 접수 문서를 만들고 번호를 돌려준다. 고객은 만든 뒤 다시 읽을 수 없다
// 관리자 미리보기에서는 접수하지 않는다
const noWrite = () => { if (document.body.classList.contains('is-preview')) throw new Error('preview'); };
export async function createLead(id, lead) {
  noWrite();
  const f = await fs();
  await f.setDoc(f.doc(f.db, 'leads', id), { ...lead, origin: 'web', status: 'new', createdAt: f.serverTimestamp() });
}
export async function uploadLeadPhoto(id, n, blob) {
  noWrite();
  if (demo) return;
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-storage.js')]);
  const st = m.getStorage(a); if (emulator && !st._ep) { m.connectStorageEmulator(st, '127.0.0.1', 9199); st._ep = true; }
  await m.uploadBytes(m.ref(st, `leads/${id}/${n}.jpg`), blob, { contentType: 'image/jpeg' });
}
// 유튜브 주소에서 영상 ID만 꺼낸다
export const ytId = u => (String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/) || [])[1] || '';
