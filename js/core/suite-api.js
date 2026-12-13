// 맞춤 추천, 리포트, 시세, 예약 시간 등 고객 화면의 추가 읽기
import { fs, fileUrl } from './firebase.js';
import { withDefaults } from './model.js';

const val = s => s.exists() ? s.data() : null;
const open = async (...p) => { const f = await fs(); try { return val(await f.getDoc(f.doc(f.db, ...p))); } catch (e) { if (e.code === 'permission-denied') return null; throw e; } };

export async function getVehicleLite(id) {
  const v = await open('vehicles', id);
  return v && v.published === true ? { ...withDefaults(v), id } : null;
}
export const getVehicles = async ids => (await Promise.all(ids.map(getVehicleLite))).filter(Boolean);
export const getProposal = id => open('proposals', id);
export const getReport = id => open('vehicles', id, 'report', 'main');
export const getValue = id => open('vehicles', id, 'report', 'value');
// ASK PARTNERS 검토·공개한 답(관리자 PARTNERS REPORT에서 관리)
export const getQa = id => open('vehicles', id, 'report', 'qa');
export async function getDocs(id) {
  const f = await fs();
  try { return (await f.getDocs(f.query(f.collection(f.db, 'vehicles', id, 'documents'), f.where('pub', '==', true)))).docs.map(d => ({ ...d.data(), id: d.id })).map(d => ({ ...d, url: fileUrl(d.path) })); }
  catch (e) { if (e.code === 'permission-denied') return []; throw e; }
}
export async function getPriceHistory(id) {
  const f = await fs();
  try { return (await f.getDocs(f.collection(f.db, 'vehicles', id, 'priceHistory'))).docs.map(d => d.data()).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)); }
  catch (e) { if (e.code === 'permission-denied') return []; throw e; }
}
export const getBooking = () => open('homepageSettings', 'booking');
export const getCostDefaults = () => open('homepageSettings', 'cost');
// 주요 옵션 공통 실사 이미지(모델|세대|옵션 → 경로)
export const getOptionArt = () => open('homepageSettings', 'optionArt');
// 확정된 시각(taken)과 다른 고객이 요청 중인 시각(req)을 함께 막는다. 이름·연락처는 없다
export const getTaken = async day => { const x = await open('bookingSlots', day); return [...(x?.taken || []), ...(x?.req || [])]; };
// 예약 요청한 시각을 잡아 둔다(실패해도 접수는 그대로)
export const holdSlot = async (day, t) => { const f = await fs(); await f.setDoc(f.doc(f.db, 'bookingSlots', day), { req: f.arrayUnion(t) }, { merge: true }); };

/* 방문 예약 가능한 시각 계산(한국 시간) */
export const seoulToday = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const weekday = d => new Date(d + 'T00:00:00Z').getUTCDay();
export function bookingDays(b) {
  const t = seoulToday(), closed = new Set(b.closed || []), out = [];
  for (let i = Math.max(0, +b.lead || 0); i <= (+b.horizon || 21); i++) { const d = addDays(t, i); if ((b.days || []).includes(weekday(d)) && !closed.has(d)) out.push(d); }
  return out;
}
export function bookingTimes(b) {
  const m = s => { const [h, x] = String(s || '').split(':').map(Number); return h * 60 + (x || 0); }, out = [], step = Math.max(10, +b.step || 60);
  for (let i = m(b.from); i + step <= m(b.to); i += step) out.push(`${String(i / 60 | 0).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`);
  return out;
}
export const dayLabel = d => { const [, mo, da] = d.split('-').map(Number); return `${mo}월 ${da}일 (${'일월화수목금토'[weekday(d)]})`; };

/* 문의 문구. 차량명과 관리번호를 함께 넣는다 */
export const TOPICS = [
  ['avail', '이 차량이 아직 판매 가능한가요?'], ['see', '실제 차량을 보고 싶어요.'], ['battery', '배터리 상태가 궁금해요.'], ['photo', '추가 사진이나 영상이 필요해요.'], ['cost', '차량 구매 비용이 궁금해요.'],
  ['loan', '할부 조건을 알아보고 싶어요.'], ['sell', '기존 차량을 판매하고 싶어요.'], ['other', '다른 차량도 추천받고 싶어요.'], ['buy', '구매하고 싶어요.'],
];
export const INTENTS = [['buy', '구매를 희망합니다.'], ['terms', '가격 및 구매 조건을 협의하고 싶습니다.'], ['process', '계약 절차를 안내받고 싶습니다.'], ['trade', '대차를 포함하여 상담받고 싶습니다.']];
export const askText = (name, stockNo, topic, url) => `[차량 문의] ${name}${stockNo ? ` (관리번호 ${stockNo})` : ''}\n${topic}${url ? `\n${url}` : ''}`;
export const leadNo = id => id.slice(0, 8).toUpperCase();
