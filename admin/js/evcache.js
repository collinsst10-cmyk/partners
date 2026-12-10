// 이용 기록(events) 보관. 고객이 쌓기만 하고 고치지 않는 기록이므로, 한 번 받은 것은 이 기기에 두고 다음부터는 새로 생긴 것만 받는다.
// 화면마다 30~90일치 전체를 다시 읽던 것을 없애 Firestore 읽기 요금을 줄인다. 고객을 식별하는 정보는 원래 담기지 않는다
import { fs, demo, emulator } from '../../js/core/firebase.js';
import { firebaseConfig } from '../../js/config.js';
import { toMs } from '../../js/core/util.js';

const DB = 'partners-admin', ST = 'events', KEY = 'p:' + (firebaseConfig.projectId || '');
const OVERLAP = 5 * 60e3; // 마지막 기록 5분 전부터 다시 확인한다(늦게 저장된 기록 대비, 중복은 번호로 거른다)
const FRESH = 30e3; // 30초 안에 다시 부르면 서버에 묻지 않는다(한 화면에서 여러 번 부를 때)
const keep = () => !emulator && !demo && typeof indexedDB !== 'undefined'; // 테스트 서버·예시 모드는 기기에 남기지 않는다

const idb = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx(mode, fn) {
  const d = await idb();
  return new Promise((ok, no) => { const t = d.transaction(ST, mode), r = fn(t.objectStore(ST)); t.oncomplete = () => { d.close(); ok(r?.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; });
}

let mem = null, P = null, t0 = 0;
async function sync() {
  if (!mem) { mem = new Map(); if (keep()) try { for (const r of (await tx('readonly', o => o.get(KEY)))?.rows || []) mem.set(r.id, r); } catch {} }
  const f = await fs(); let max = 0, n = 0;
  for (const r of mem.values()) if (r.at > max) max = r.at;
  let q = f.collection(f.db, 'events'); if (max) q = f.query(q, f.where('at', '>=', new Date(max - OVERLAP)));
  for (const d of (await f.getDocs(q)).docs) if (!mem.has(d.id)) { const x = d.data(); mem.set(d.id, { ...x, at: toMs(x.at), id: d.id }); n++; }
  if (n && keep()) try { await tx('readwrite', o => o.put({ rows: [...mem.values()] }, KEY)); } catch {}
  return [...mem.values()];
}
export function allEvents() {
  if (P && Date.now() - t0 < FRESH) return P;
  t0 = Date.now();
  return P = sync().catch(e => { P = null; throw e; });
}
