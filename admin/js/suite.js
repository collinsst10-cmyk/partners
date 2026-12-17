// 맞춤 추천·리포트·예약·고객·매입의 관리자 데이터 접근
import { SDK, getApp, fs, emulator, demo, demoStore, cached } from '../../js/core/firebase.js';
import { uid } from '../../js/core/util.js';
import * as api from './api.js';

const D = (f, ...p) => f.doc(f.db, ...p);
// 설정 문서는 2분 동안 저장본을 쓴다(저장하면 바로 비움)
export const read = (...p) => cached('doc:' + p.join('/'), async () => { const f = await fs(), s = await f.getDoc(D(f, ...p)); return s.exists() ? s.data() : null; }, { ttl: 120e3 });
export const write = async (path, data) => { const f = await fs(); await f.setDoc(D(f, ...path), { ...data, updatedAt: f.serverTimestamp() }); };
export async function audit(kind, text, ref = {}) {
  try { const f = await fs(); await f.setDoc(D(f, 'auditLogs', uid(20)), { kind, text, ...ref, by: api.currentUser().uid, at: f.serverTimestamp() }); } catch (e) { console.warn('기록 실패', e); }
}

/* ---------- 파일 ---------- */
async function st() {
  if (demo) return (await demoStore()).storage;
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-storage.js'), api.auth()]); const s = m.getStorage(a);
  if (emulator) try { m.connectStorageEmulator(s, '127.0.0.1', 9199); } catch {}
  return { ...m, s };
}
export async function putFile(path, blob) { const x = await st(); await x.uploadBytes(x.ref(x.s, path), blob, { contentType: blob.type, cacheControl: 'public,max-age=600' }); }
export async function delFile(path) { try { const x = await st(); await x.deleteObject(x.ref(x.s, path)); } catch (e) { if (e.code !== 'storage/object-not-found') throw e; } }

/* ---------- 맞춤 추천 ---------- */
export async function listProposals() {
  const f = await fs(), [p, n] = await Promise.all([f.getDocs(f.collection(f.db, 'proposals')), f.getDocs(f.collection(f.db, 'proposalNotes'))]), N = new Map(n.docs.map(d => [d.id, d.data()]));
  return p.docs.map(d => ({ ...d.data(), id: d.id, note: N.get(d.id) || {} })).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
}
export async function saveProposal(id, p, note) {
  const f = await fs(), b = f.writeBatch(f.db), isNew = !id; id ||= uid(20);
  // 공개 문서에는 아래 항목만 들어간다. 고객 정보는 proposalNotes에만 둔다
  const pub = { active: p.active !== false, title: p.title || '', message: p.message || '', items: p.items.map((i, n) => ({ vid: i.vid, reason: i.reason || '', order: n })), mainId: p.mainId || p.items[0]?.vid || '', expiresAt: p.expiresAt || null, createdAt: p.createdAt || f.serverTimestamp(), updatedAt: f.serverTimestamp() };
  b.set(D(f, 'proposals', id), pub); b.set(D(f, 'proposalNotes', id), { ...note, updatedAt: f.serverTimestamp() }, { merge: true });
  await b.commit(); return { id, isNew };
}
export async function setProposal(id, patch) { const f = await fs(); await f.updateDoc(D(f, 'proposals', id), { ...patch, updatedAt: f.serverTimestamp() }); }
export async function noteProposal(id, patch) { const f = await fs(); await f.setDoc(D(f, 'proposalNotes', id), patch, { merge: true }); }
export async function removeProposal(id) { const f = await fs(), b = f.writeBatch(f.db); b.delete(D(f, 'proposals', id)); b.delete(D(f, 'proposalNotes', id)); await b.commit(); }

/* ---------- 리포트·문서·시세 ---------- */
export const getReport = id => read('vehicles', id, 'report', 'main');
export const saveReport = (id, r) => write(['vehicles', id, 'report', 'main'], r);
export const getValue = id => read('vehicles', id, 'report', 'value');
export const saveValue = (id, v) => write(['vehicles', id, 'report', 'value'], v);
export async function listDocs(id) { const f = await fs(); return (await f.getDocs(f.collection(f.db, 'vehicles', id, 'documents'))).docs.map(d => ({ ...d.data(), id: d.id })); }
export async function addDoc(vid, blob, meta) {
  const id = uid(12), pdf = blob.type === 'application/pdf', path = meta.pub ? `vehicles/${vid}/doc_${id}.${pdf ? 'pdf' : 'jpg'}` : `privateDocs/${vid}/doc_${id}.${pdf ? 'pdf' : 'jpg'}`;
  await putFile(path, blob); const f = await fs();
  await f.setDoc(D(f, 'vehicles', vid, 'documents', id), { ...meta, pdf, path, createdAt: f.serverTimestamp() });
  return id;
}
export async function removeDoc(vid, d) { const f = await fs(); await f.deleteDoc(D(f, 'vehicles', vid, 'documents', d.id)); await delFile(d.path); }
export async function priceHistory(id) { const f = await fs(); return (await f.getDocs(f.collection(f.db, 'vehicles', id, 'priceHistory'))).docs.map(d => d.data()).sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0)); }

/* ---------- 예약 ---------- */
export const getBooking = async () => ({ on: false, days: [1, 2, 3, 4, 5, 6], from: '10:00', to: '19:00', step: 60, lead: 1, horizon: 21, closed: [], testDrive: false, ...await read('homepageSettings', 'booking') });
export const saveBooking = b => write(['homepageSettings', 'booking'], b);
export class SlotTaken extends Error {}
// 확정·변경·취소를 한 번에 처리한다. 같은 시각에 다른 예약이 있으면 저장하지 않는다
export async function bookLead(lead, next, patch, log) {
  const f = await fs(), prev = lead.detail?.slotDate && lead.detail?.slotTime ? { d: lead.detail.slotDate, t: lead.detail.slotTime } : null;
  // 고객이 요청하며 잡아 둔 시각(req). 확정·변경·취소하면 풀어 준다
  const ask = lead.detail?.visitDate && /^\d\d:\d\d$/.test(lead.detail?.visitTime || '') ? { d: lead.detail.visitDate, t: lead.detail.visitTime } : null;
  await f.runTransaction(f.db, async tx => {
    const days = [...new Set([prev?.d, next?.d, ask?.d].filter(Boolean))], S = {}, O = {}, R = {};
    for (const d of days) { const [a, b] = await Promise.all([tx.get(D(f, 'bookingSlots', d)), tx.get(D(f, 'bookingOwners', d))]); S[d] = new Set(a.exists() ? a.data().taken || [] : []); R[d] = new Set(a.exists() ? a.data().req || [] : []); O[d] = b.exists() ? { ...b.data() } : {}; }
    if (prev && O[prev.d][prev.t] === lead.id) { S[prev.d].delete(prev.t); delete O[prev.d][prev.t]; }
    if (ask) R[ask.d].delete(ask.t);
    if (next) { if (S[next.d].has(next.t)) throw new SlotTaken(`${next.d} ${next.t}에는 이미 확정된 예약이 있습니다.`); S[next.d].add(next.t); R[next.d].delete(next.t); O[next.d][next.t] = lead.id; }
    for (const d of days) { tx.set(D(f, 'bookingSlots', d), { taken: [...S[d]].sort(), req: [...R[d]].sort() }); tx.set(D(f, 'bookingOwners', d), O[d]); }
    const detail = { ...lead.detail }; delete detail.slotDate; delete detail.slotTime;
    if (next) { detail.slotDate = next.d; detail.slotTime = next.t; }
    tx.update(D(f, 'leads', lead.id), { ...patch, detail, updatedAt: f.serverTimestamp(), log: f.arrayUnion({ at: Date.now(), by: api.currentUser()?.email || '', text: log }) });
  });
}

/* ---------- 고객 ---------- */
export async function saveCustomer(id, data, log) {
  const f = await fs(), x = { ...data, updatedAt: f.serverTimestamp() }; delete x.id; delete x.log;
  for (const k in x) if (x[k] === undefined) delete x[k];
  if (!id) { id = uid(16); x.createdAt = f.serverTimestamp(); x.stageAt = Date.now(); }
  if (log) x.log = f.arrayUnion({ at: Date.now(), by: api.currentUser()?.email || '', ...log });
  await f.setDoc(D(f, 'customers', id), x, { merge: true }); return id;
}
