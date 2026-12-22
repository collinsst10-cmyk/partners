// 관리자 전용 데이터 접근. 서버 규칙이 관리자 계정만 허용한다.
import { fs, cached } from '../../js/core/firebase.js';
import { uid, toMs } from '../../js/core/util.js';
import { withDefaults } from '../../js/core/model.js';
import * as api from './api.js';
import { allEvents } from './evcache.js';
import { dedupeCosts } from './inv-calc.js';

// 상담·고객은 새 문의가 늦게 보이면 안 되므로 1분만, 나머지(매입 후보·시세·손익 등)는 2분 + 10분까지 저장본 먼저
const LIVE = ['leads', 'customers'];
export function list(col, opt = {}) {
  return cached(`list:${col}:${opt.since || ''}:${opt.field || ''}`, async () => {
    const f = await fs(); let q = f.collection(f.db, col);
    if (opt.since) q = f.query(q, f.where(opt.field || 'createdAt', '>=', new Date(opt.since)));
    return (await f.getDocs(q)).docs.map(d => ({ ...d.data(), id: d.id }));
  }, LIVE.includes(col) ? { ttl: 60e3 } : { ttl: 120e3, swr: 10 * 60e3 });
}
export async function save(col, id, data) {
  const f = await fs(), x = { ...data, updatedAt: f.serverTimestamp() }; delete x.id;
  if (!id) { id = uid(16); x.createdAt = f.serverTimestamp(); }
  for (const k in x) if (x[k] === undefined) delete x[k];
  await f.setDoc(f.doc(f.db, col, id), x, { merge: true });
  return id;
}
export async function remove(col, id) { const f = await fs(); await f.deleteDoc(f.doc(f.db, col, id)); }

/* ---------- 상담 ---------- */
export const listLeads = async () => (await list('leads')).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
export async function addLead(d) {
  const f = await fs(), id = uid(20), x = { ...d, origin: 'admin', status: d.status || 'new', createdAt: f.serverTimestamp() }; delete x.id;
  await f.setDoc(f.doc(f.db, 'leads', id), x); return id;
}
export async function updateLead(id, patch, note) {
  const f = await fs(), u = { ...patch, updatedAt: f.serverTimestamp() };
  if (note) u.log = f.arrayUnion({ at: Date.now(), by: api.currentUser()?.email || '', text: note });
  // 내 차 판매 접수는 고객이 보는 견적(sellQuotes, 같은 번호)의 진행 상태도 함께 바꾼다. 다른 종류의 상담은 이 문서가 없다
  const sq = f.doc(f.db, 'sellQuotes', id);
  if (!patch.status || !(await f.getDoc(sq)).exists()) return f.updateDoc(f.doc(f.db, 'leads', id), u);
  const b = f.writeBatch(f.db);
  b.update(f.doc(f.db, 'leads', id), u); b.update(sq, { status: patch.status, updatedAt: f.serverTimestamp() });
  await b.commit();
}
export async function removeLead(id, photos) {
  // 내 차 판매 접수는 고객용 견적과 그 사진까지 함께 지운다(개인정보가 남지 않게)
  const f = await fs(), sq = f.doc(f.db, 'sellQuotes', id), s = await f.getDoc(sq), n = s.exists() ? +s.data().photos || 0 : 0;
  if (n) await api.removeSellPhotos(id, n); else if (photos) await api.removeLeadPhotos(id, photos);
  const b = f.writeBatch(f.db);
  if (s.exists()) b.delete(sq);
  b.delete(f.doc(f.db, 'leads', id));
  await b.commit();
}

/* ---------- 이용 기록 ---------- */
// 이용 기록은 기기 보관본에 새 기록만 더해 쓴다(evcache.js)
export const listEvents = async days => { const since = Date.now() - days * 864e5; return (await allEvents()).filter(e => e.at >= since); };

/* ---------- 손익: 차량·매입 판매·비용 원본을 한곳에서 합친다 ---------- */
const DAY = 864e5, ms = d => d ? +new Date(d + 'T00:00:00') : 0;
// 날짜는 항상 이 기기의 시간대로 만든다
export const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const today = () => dayOf(Date.now());
// vehicles: 이미 읽은 차량 목록이 있으면 넘겨 다시 읽지 않는다
export async function loadBiz(vehicles) {
  const [vs, fin, exp] = await Promise.all([vehicles || api.listVehicles(), list('vehicleFinance'), list('expenses')]);
  const F = new Map(fin.map(x => [x.id, x]));
  const rows = vs.filter(v => !v.isTest && !(v.deletedAt && !F.has(v.id))).map(v => row(v, F.get(v.id), exp));
  return { rows, expenses: exp.sort((a, b) => (b.date || '').localeCompare(a.date || '')), vehicles: vs };
}
function row(v, f = {}, exp) {
  v = withDefaults(v);
  // v5.50: 같은 비용이 두 번 저장된 경우 한 번만 더한다(inv-calc.js dedupeCosts)
  const costs = dedupeCosts(exp.filter(e => e.vehicleId === v.id)).keep, cost = costs.reduce((s, e) => s + (+e.amount || 0), 0);
  const buy = f.purchasePrice ?? null, sale = f.salePrice ?? null, sold = v.status === 'sold';
  const start = ms(f.purchaseDate) || toMs(v.createdAt), end = sold ? ms(f.saleDate) || toMs(v.statusAt) : Date.now();
  return { v, f, costs, cost, buy, sale, sold, days: Math.max(0, Math.round((end - start) / DAY)), hasBuyDate: !!f.purchaseDate,
    expected: !sold && buy != null && v.price ? v.price - buy - cost : null,
    profit: sold && buy != null && sale != null ? sale - buy - cost : null,
    month: sold ? (f.saleDate || (toMs(v.statusAt) ? dayOf(toMs(v.statusAt)) : '')).slice(0, 7) : '' };
}
export const months = n => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (n - 1 - i)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
export const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const count = (arr, key) => { const m = new Map(); arr.forEach(x => { const k = key(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]); };
export const pct = (a, b) => b ? `${Math.round(a / b * 1000) / 10}%` : '-';

// 회원 구매 차량 요약(MEMBERS): 판매 기록(vehicleFinance)의 출고일·판매가, 차량의 연식·주행거리·배터리 진단을 그대로 옮긴다. PC 관리자·업무앱이 같이 쓴다
// img: 주소 문자열 또는 api.coverPhoto() 결과({ img, mid, ft, fb })
export function memberCar(v, f = {}, img = '', name = '') {
  const ph = typeof img === 'object' && img ? img : { img: img || '' };
  const c = { id: v.id, name: name || [v.model, v.trim].filter(Boolean).join(' '), model: v.model || '', trim: v.trim || '', year: String(v.year || ''), stockNo: v.stockNo || '', img: ph.img || '' };
  if (ph.mid) c.imgMid = ph.mid; if (ph.ft >= 0 && ph.fb <= 100) { c.ft = ph.ft; c.fb = ph.fb; }
  if (f.saleDate) c.purchasedAt = f.saleDate; if (f.salePrice) c.price = +f.salePrice; if (v.km != null) c.km = +v.km;
  if (v.ev?.soh) c.battery = { soh: +v.ev.soh, at: v.ev.sohDate || '', method: v.ev.sohMethod || '' };
  if (v.ev?.warranty) c.warranty = v.ev.warranty;
  if (v.firstReg) c.firstReg = v.firstReg; // 보증 남은 기간 계산(CARE)
  return c;
}

/* ---------- 매물관리 기준(v5.50): appSettings/inventory — 보유 기간 기준일·목표 수익·진단 처리 상태 ---------- */
export const getInv = () => cached('doc:appSettings/inventory', async () => { const f = await fs(), s = await f.getDoc(f.doc(f.db, 'appSettings', 'inventory')); return s.exists() ? s.data() : {}; }, { ttl: 60e3 });
export const saveInv = patch => save('appSettings', 'inventory', patch);

// 다음 회원 번호: 지금까지 쓴 가장 큰 OC- 번호 + 1. 개수로 세면 회원을 지웠을 때 같은 번호가 두 번 나온다. 개발자·직원 ID(DEV-)는 세지 않는다
export const nextMemberNo = (...lists) => `OC-${String(Math.max(0, ...lists.flat().map(x => +(/^OC-(\d+)$/.exec(x.memberNo || '')?.[1] || 0))) + 1).padStart(4, '0')}`;
