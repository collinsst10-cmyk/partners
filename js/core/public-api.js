// 고객 화면의 읽기 전용 데이터 접근
import { SDK, getApp, emulator, fs, fileUrl, mediaPath, configured, demo, cached } from './firebase.js';
import { withDefaults, isListed, DEFAULT_HOME } from './model.js';
import { adminHint } from './track.js';

const val = s => s.exists() ? s.data() : null;
// 공개 자료를 같은 방문(탭) 안에서 다시 쓴다. 메뉴를 옮길 때마다 서버를 기다리지 않게.
// 매물·가격은 2분이 지나면 새로 받는다. 화면 설정·연락처·안내 글(swr)은 하루까지 저장본을 바로 쓰고 뒤에서 새로 받아 다음 화면부터 반영한다
const MEMO_MS = 120e3, SWR_MS = 24 * 3600e3;
const memo = (k, fn, swr) => async (...a) => {
  const key = 'partners-c:' + [k, ...a].join(':'), on = configured && !demo && !adminHint(); // 관리자 기기는 늘 새로 받는다(고친 내용이 바로 보이게)
  // 화면 설정·연락처(swr)는 다음 방문에도 바로 보이게 기기에(localStorage), 매물·가격은 이번 방문(sessionStorage)에만 둔다
  const st = swr ? localStorage : sessionStorage;
  let c = null; if (on) try { c = JSON.parse(st.getItem(key) || 'null'); } catch {}
  const get = () => fn(...a).then(v => { if (on) try { st.setItem(key, JSON.stringify({ at: Date.now(), v })); } catch {} return v; });
  const age = c ? Date.now() - c.at : Infinity;
  if (age < MEMO_MS) return c.v;
  if (swr && age < SWR_MS) { get().catch(() => {}); return c.v; }
  return get();
};
// 판매 목록: 관리자 화면이 만들어 둔 묶음 문서(homepageSettings/listed, 150대당 1건)를 먼저 읽는다. 없거나 맞지 않으면 예전처럼 차량을 직접 조회한다
async function fromPack(f) {
  const D = id => f.getDoc(f.doc(f.db, 'homepageSettings', id)).then(val), i = await D('listed').catch(() => null);
  if (i?.v !== 1 || !Array.isArray(i.cars)) return null;
  const rest = await Promise.all(Array.from({ length: Math.max(0, (i.parts || 1) - 1) }, (_, k) => D('listed' + (k + 1)).catch(() => null)));
  if (rest.some(r => !r || r.sig !== i.sig || !Array.isArray(r.cars))) return null;
  return [i.cars, ...rest.map(r => r.cars)].flat().map(v => withDefaults(v)).filter(isListed);
}
export const getListed = memo('listed', async () => {
  const f = await fs(), pack = await fromPack(f);
  if (pack) return pack;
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
    o['#top'] = (Array.isArray(d.top) ? d.top : []).filter(x => typeof x === 'string').slice(0, 3); // 최근 7일 조회 많은 순(차량 번호만)
    return o;
  } catch { return {}; }
});
export const getCost = memo('cost', async () => (await import('./suite-api.js')).getCostDefaults());
// 구매 준비 외부 조회 서비스(관리자 운영관리에서 수정). 없으면 null → 기본값
export const getExtSvc = memo('extsvc', async () => { if (!configured) return null; const f = await fs(); return val(await f.getDoc(f.doc(f.db, 'homepageSettings', 'extsvc'))); });
export const getDealer = memo('dealer', async () => {
  const f = await fs(); const d = val(await f.getDoc(f.doc(f.db, 'dealerProfiles', 'main')));
  return d && { ...d, photoUrl: d.photoPath ? fileUrl(d.photoPath) : '' };
}, true);
export const getRepresentativeProfile = () => cached('representativeProfiles/public', async () => {
  if (!configured) return null;
  const f = await fs(), d = val(await f.getDoc(f.doc(f.db, 'representativeProfiles', 'public')));
  if (!d?.fields || !Object.keys(d.fields).length) return null;
  const { photoPath, mascotPath, ...fields } = d.fields;
  const image = (key, path) => {
    const preview = d.images?.[key];
    return path && preview?.path === path && ['image/webp', 'image/jpeg', 'image/png'].includes(preview.contentType)
      ? `data:${preview.contentType};base64,${preview.data}` : '';
  };
  const photoUrl = image('photoPath', photoPath), mascotUrl = image('mascotPath', mascotPath);
  return { ...fields, ...(photoUrl ? { photoUrl } : {}), ...(mascotUrl ? { mascotUrl } : {}) };
}, { ttl: 30000 });
export const getHome = memo('home', async () => {
  if (!configured) return { ...DEFAULT_HOME };
  const f = await fs(); const h = { ...DEFAULT_HOME, ...val(await f.getDoc(f.doc(f.db, 'homepageSettings', 'main'))) };
  h.logoUrl = h.logoPath ? fileUrl(h.logoPath) : '';
  h.heroM = h.heroImgM ? fileUrl(h.heroImgM) : ''; h.heroPc = h.heroImgPc ? fileUrl(h.heroImgPc) : '';
  return h;
}, true);
export const getBanners = memo('banners', async () => {
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'homepageSettings', 'main', 'banners'), f.where('visible', '==', true)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order).map(b => ({ m: fileUrl(`site/banner_${b.id}_m.jpg`), l: fileUrl(`site/banner_${b.id}_l.jpg`) }));
}, true);
// 이름·대표 사진만 필요한 화면(상담·내 차 판매·채팅): 사진 목록은 읽지 않는다. 방금 받은 판매 목록 저장본에 있으면 서버에 묻지 않는다
export async function getCarInfo(id) {
  try { const c = JSON.parse(sessionStorage.getItem('partners-c:listed') || 'null'), hit = c && Date.now() - c.at < MEMO_MS && !adminHint() && c.v.find(v => v.id === id); if (hit) return hit; } catch {}
  const f = await fs(), d = await f.getDoc(f.doc(f.db, 'vehicles', id)).catch(e => { if (e.code === 'permission-denied') return null; throw e; }), v = d && val(d);
  return v && v.published === true ? { ...withDefaults(v), id } : null;
}
export const coverOf = v => v?.cover?.mid ? fileUrl(mediaPath(v.id, v.cover.mid, 's')) : '';
export const getContents = memo('contents', async (type, max = 100) => {
  if (!configured) return [];
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'contents'), f.where('published', '==', true), f.where('type', '==', type)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).slice(0, max)
    .map(c => ({ ...c, photoUrl: c.photoPath ? fileUrl(c.photoPath) : '' }));
}, true);
// 접수 문서를 만들고 번호를 돌려준다. 고객은 만든 뒤 다시 읽을 수 없다
// 관리자 미리보기에서는 접수하지 않는다
const noWrite = () => { if (document.body.classList.contains('is-preview')) throw new Error('preview'); };
export async function createLead(id, lead) {
  noWrite();
  const f = await fs();
  await f.setDoc(f.doc(f.db, 'leads', id), { ...lead, origin: 'web', status: 'new', createdAt: f.serverTimestamp() });
}
// 관심차량 가격 인하 알림 신청(차량마다 한 건). 서버 함수가 가격이 내려가면 문자·알림톡을 보낸다
export async function createPriceAlerts(list) {
  noWrite(); if (demo) return;
  const f = await fs(), { sid } = await import('./track.js'), { CONSENT } = await import('./model.js');
  await Promise.all(list.map(x => f.addDoc(f.collection(f.db, 'priceAlerts'), { ...x, consent: true, consentVer: CONSENT.ver, sid, createdAt: f.serverTimestamp() })));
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
