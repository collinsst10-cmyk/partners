// 고객 화면의 읽기 전용 데이터 접근
import { fs, fileUrl, mediaPath, configured } from './firebase.js';
import { withDefaults, isListed, DEFAULT_HOME } from './model.js';

const val = s => s.exists() ? s.data() : null;
export async function getListed() {
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'vehicles'), f.where('published', '==', true), f.where('status', 'in', ['available', 'contract'])));
  return s.docs.map(d => ({ ...withDefaults(d.data()), id: d.id })).filter(isListed);
}
export async function getVehicle(id) {
  const f = await fs();
  let v;
  try { v = val(await f.getDoc(f.doc(f.db, 'vehicles', id))); }
  catch (e) { if (e.code === 'permission-denied') return null; throw e; }
  if (!v || v.published !== true) return null;
  const m = v.status === 'sold' ? { docs: [] } : await f.getDocs(f.collection(f.db, 'vehicles', id, 'vehicleMedia'));
  const media = m.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order).map(x => ({ ...x, ...urls(id, x.id) }));
  return { vehicle: { ...withDefaults(v), id }, media };
}
export const urls = (vid, mid) => ({ s: fileUrl(mediaPath(vid, mid, 's')), m: fileUrl(mediaPath(vid, mid, 'm')), l: fileUrl(mediaPath(vid, mid, 'l')) });
export async function getFeatured() {
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'featuredVehicles'), f.where('active', '==', true)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order);
}
export async function getDealer() {
  const f = await fs(); const d = val(await f.getDoc(f.doc(f.db, 'dealerProfiles', 'main')));
  return d && { ...d, photoUrl: d.photoPath ? fileUrl(d.photoPath) : '' };
}
export async function getHome() {
  if (!configured) return { ...DEFAULT_HOME };
  const f = await fs(); const h = { ...DEFAULT_HOME, ...val(await f.getDoc(f.doc(f.db, 'homepageSettings', 'main'))) };
  h.logoUrl = h.logoPath ? fileUrl(h.logoPath) : '';
  return h;
}
export async function getBanners() {
  const f = await fs();
  const s = await f.getDocs(f.query(f.collection(f.db, 'homepageSettings', 'main', 'banners'), f.where('visible', '==', true)));
  return s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order).map(b => ({ m: fileUrl(`site/banner_${b.id}_m.jpg`), l: fileUrl(`site/banner_${b.id}_l.jpg`) }));
}
