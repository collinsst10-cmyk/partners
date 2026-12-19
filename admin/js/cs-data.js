// CONTENT STUDIO 데이터(v4.68): contentProjects(관리자 전용)와 appSettings/contentStudio(예산은 대표만 저장, 보안 규칙).
// 예시 미리보기에서는 fs()가 탭 메모리 저장소로 바뀌어 실제 서버에 쓰지 않는다.
import { SDK, fs, getApp, demo, emulator } from '../../js/core/firebase.js';
import { uid, toMs } from '../../js/core/util.js';
import * as api from './api.js';
import * as S from './suite.js';
import { DEFAULTS, capOf, IDEA_MAX_OUT } from './cs-config.js';
import * as AI from './ai-service.js';

const C = 'contentProjects';
const D = (f, id) => f.doc(f.db, C, id);
export const ms = t => t ? toMs(t) : 0;

export async function list() {
  const f = await fs();
  return (await f.getDocs(f.collection(f.db, C))).docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt));
}
export async function get(id) { const f = await fs(), s = await f.getDoc(D(f, id)); return s.exists() ? { ...s.data(), id } : null; }
// 새 프로젝트. 아이디어 단계에서 제목·분류가 정해지면 만든다
export async function create(data) {
  const f = await fs(), id = uid(20);
  await f.setDoc(D(f, id), { stage: 'idea', step: 'topic', outs: [], cost: { estWon: null, approvedWon: null, actualWon: 0 }, ...data, createdBy: api.currentUser()?.uid || '', createdAt: f.serverTimestamp(), updatedAt: f.serverTimestamp() });
  return id;
}
// 자동 저장: 바뀐 칸만 합쳐 쓴다
export async function save(id, patch) { const f = await fs(); await f.setDoc(D(f, id), { ...patch, updatedAt: f.serverTimestamp() }, { merge: true }); }
export async function remove(id) { const f = await fs(); await f.deleteDoc(D(f, id)); }
// 복제 제작: 기획 내용만 가져오고 비용·게시 기록은 비운다
export async function duplicate(p) {
  const keep = ['title', 'topic', 'cat', 'idea', 'outs', 'style', 'budget', 'plan', 'vid'];
  return create({ ...Object.fromEntries(keep.filter(k => p[k] != null).map(k => [k, p[k]])), title: `${p.title || '제목 없음'} (복제)`, stage: p.outs?.length ? 'planning' : 'idea', step: 'topic' });
}

export async function settings() { const r = await S.read('appSettings', 'contentStudio') || {}; return { ...DEFAULTS, ...r, tiers: { ...DEFAULTS.tiers, ...(r.tiers || {}) } }; }
export const saveSettings = s => S.write(['appSettings', 'contentStudio'], s);

// HOME·ANALYTICS용 집계. 모두 실제 저장된 프로젝트에서만 계산한다
export function stats(L, set) {
  const m = new Date(); m.setDate(1); m.setHours(0, 0, 0, 0);
  const live = L.filter(p => p.stage !== 'archived');
  const by = Object.fromEntries(live.reduce((a, p) => a.set(p.stage, (a.get(p.stage) || 0) + 1), new Map()));
  // 실제 비용은 서버 비용 원장(PHASE 05)이 생기기 전까지 프로젝트의 actualWon 합계(지금은 유료 제작이 없어 0)
  const month = live.filter(p => ms(p.updatedAt) >= +m).reduce((s, p) => s + (+p.cost?.actualWon || 0), 0);
  const total = L.reduce((s, p) => s + (+p.cost?.actualWon || 0), 0);
  return { by, month, total, left: set.monthWon > 0 ? set.monthWon - month : null, live };
}
export const cap = (p, set) => capOf(p.budget, set);

/* ---------- 소재(PHASE 02): 서버가 모은 contentSources를 읽기만 한다 ---------- */
export async function sources() {
  const f = await fs();
  return (await f.getDocs(f.collection(f.db, 'contentSources'))).docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => (b.pubAt || b.at || 0) - (a.pubAt || a.at || 0));
}
// 마지막 수집 상태 { at, added, ok{출처:건수}, err{출처:이유} }
export const collectState = async () => { const f = await fs(), s = await f.getDoc(f.doc(f.db, 'appSettings', 'contentCollect')); return s.exists() ? s.data() : null; };
// 대표·개발자가 원문을 확인했다고 표시(이 칸만 바꿀 수 있다, 보안 규칙)
export async function checkSource(id, on) { const f = await fs(); await f.updateDoc(f.doc(f.db, 'contentSources', id), { verify: on ? 'checked' : 'link', checkedBy: on ? api.currentUser()?.uid || '' : '', checkedAt: on ? f.serverTimestamp() : null }); }
// 지금 모으기(서버 함수, AI 없음·무료). 예시 미리보기에서는 실제 서버를 부르지 않는다
let colP;
export async function collectNow() {
  if (demo) throw new Error('예시 미리보기에서는 실제 소재를 모으지 않아요');
  colP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'contentCollect', { timeout: 130000 }); })().catch(e => { colP = null; throw e; });
  try { return (await (await colP)()).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '소재를 모으지 못했습니다'); }
}

/* ---------- AI 아이디어(PHASE 03): 결과 묶음은 contentIdeas에 저장해 다시 열 때 비용이 들지 않게 한다 ---------- */
export async function ideaBatches() {
  const f = await fs();
  return (await f.getDocs(f.collection(f.db, 'contentIdeas'))).docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => ms(b.at) - ms(a.at));
}
export async function saveBatch(b) { const f = await fs(), id = uid(16); await f.setDoc(f.doc(f.db, 'contentIdeas', id), { ...b, by: api.currentUser()?.uid || '', at: f.serverTimestamp() }); return id; }
export async function setIdeas(id, ideas) { const f = await fs(); await f.setDoc(f.doc(f.db, 'contentIdeas', id), { ideas }, { merge: true }); }
// AI 설정·환율·오늘 사용량(무료 확인). 예상 비용 = 서버 budget.estimate와 같은 식(글자 수를 토큰으로 보는 보수적 계산)
export async function aiInfo() {
  const [st, s] = await Promise.all([AI.status().catch(e => ({ err: e.message })), AI.settings()]);
  const set = st.settings || s, m = AI.MODELS[set.model], pin = m ? m[0] : +set.priceIn, pout = m ? m[1] : +set.priceOut, fx = +set.usdKrw;
  const ok = AI.ready(set) && pin > 0 && pout > 0 && fx > 0;
  return { ok, err: st.err || '', model: set.model, fx: fx > 0 ? fx : 1450, quota: st.admin || null, est: (chars, out = IDEA_MAX_OUT) => ok ? Math.ceil(((chars + 400) * pin + out * pout) / 1e6 * fx) : null };
}
export const runIdeas = data => AI.call('run', { task: 'cs_ideas', data });
// 제작 계획(v4.71 PHASE 04): 전체 계획과 장면·장 하나 재기획. 서버 tasks.js cs_plan·cs_scene
export const runPlan = data => AI.call('run', { task: 'cs_plan', data });
export const runScene = data => AI.call('run', { task: 'cs_scene', data });

/* ---------- VISUAL ENGINE(v4.72): AI 이미지는 서버(contentVisual)가 만들고 contentJobs/{pid}에 진행을 남긴다 ---------- */
let visP;
export async function runVisual(data) {
  if (demo) throw new Error('예시 미리보기에서는 실제 이미지를 만들지 않아요');
  visP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'contentVisual', { timeout: 545000 }); })().catch(e => { visP = null; throw e; });
  try { return (await (await visP)(data)).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '이미지를 만들지 못했습니다'); }
}
/* MOTION ENGINE(v4.73): 영상은 서버가 장면마다 따로 만든다(앱을 닫아도 계속). action: start|status|cancel|retry. 진행은 contentJobs/m_{pid} */
let motP;
export async function runMotion(data) {
  if (demo) throw new Error('예시 미리보기에서는 실제 영상을 만들지 않아요');
  motP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'contentMotion', { timeout: 60000 }); })().catch(e => { motP = null; throw e; });
  try { return (await (await motP)(data)).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '영상 작업을 처리하지 못했습니다'); }
}
export async function job(pid) { const f = await fs(), s = await f.getDoc(f.doc(f.db, 'contentJobs', pid)); return s.exists() ? s.data() : null; }
export async function jobs() { const f = await fs(), s = await f.getDocs(f.collection(f.db, 'contentJobs')); return s.docs.map(d => ({ ...d.data(), id: d.id })); }
export async function assets() { const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'contentAssets'), f.orderBy('at', 'desc'), f.limit(200))).catch(() => null); return s ? s.docs.map(d => ({ ...d.data(), id: d.id })) : []; }
export async function ledger() { const f = await fs(), t = new Date(Date.now() + 9 * 3600e3).toISOString(), [d, m] = await Promise.all([`d${t.slice(0, 10).replace(/-/g, '')}`, `m${t.slice(0, 7).replace('-', '')}`].map(id => f.getDoc(f.doc(f.db, 'contentLedger', id)).catch(() => null))); return { day: d?.exists() ? d.data().won || 0 : 0, month: m?.exists() ? m.data().won || 0 : 0 }; }
export const fileUrl = path => api.adminUrl(path);
export const me = () => api.currentUser()?.uid || '';

/* PUBLISH(v4.76): 게시 기록은 서버만 쓴다(같은 콘텐츠·플랫폼 한 번). 읽기는 Firestore에서 바로(함수 호출 없음) */
let pubP;
export async function runPublish(data) {
  if (demo) throw new Error('예시 미리보기에서는 게시를 기록하지 않아요');
  pubP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'contentPublish', { timeout: 300000 }); })().catch(e => { pubP = null; throw e; });
  try { return (await (await pubP)(data)).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '게시를 처리하지 못했습니다'); }
}
export async function pubs(pid) { const f = await fs(), out = {}; for (const k of ['youtube', 'instagram']) { const s = await f.getDoc(f.doc(f.db, 'contentPublish', `${pid}_${k}`)); if (s.exists()) out[k] = s.data(); } return out; }
export async function allPubs() { const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'contentPublish'), f.limit(300))).catch(() => null); return s ? s.docs.map(d => ({ ...d.data(), id: d.id })) : []; }
export async function pubConn() { const r = await S.read('appSettings', 'contentPublish') || {}; return { live: r.live === true, youtube: r.youtube === true, instagram: r.instagram === true }; }
export const runMeta = data => AI.call('run', { task: 'cs_meta', data });

/* ANALYTICS(v4.77): 성과는 서버(contentStats)만 쓴다. 읽기는 Firestore에서 바로 */
let stP;
export async function runStats(data) {
  if (demo) throw new Error('예시 미리보기에서는 성과를 받지 않아요');
  stP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'contentStats', { timeout: 60000 }); })().catch(e => { stP = null; throw e; });
  try { return (await (await stP)(data)).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '성과를 처리하지 못했습니다'); }
}
export async function perf() { const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'contentStats'), f.limit(300))).catch(() => null); return s ? s.docs.map(d => ({ ...d.data(), id: d.id })) : []; }
export const perfState = () => S.read('appSettings', 'contentStats');
// 콘텐츠 링크로 들어와 가입한 회원 수만 센다(이름·연락처는 읽은 뒤 쓰지 않는다)
export async function csMembers() { const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'members'), f.where('src.campaign', '==', 'cs'), f.limit(300))).catch(() => null); return s ? s.docs.map(d => ({ src: d.data().src })) : []; }

/* AUTO PILOT(v4.79): 운영 방향은 대표만 저장(appSettings/contentPilot), 예약 작업·실행 기록은 서버만 쓴다 */
let plP;
export async function runPilot(data) {
  if (demo) throw new Error('예시 미리보기에서는 자동 운영을 실행하지 않아요');
  plP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'contentPilot', { timeout: 120000 }); })().catch(e => { plP = null; throw e; });
  try { return (await (await plP)(data)).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '자동 운영을 처리하지 못했습니다'); }
}
const raw = async id => { const f = await fs(), s = await f.getDoc(f.doc(f.db, 'appSettings', id)); return s.exists() ? s.data() : null; }; // 저장 직후에도 바로 보이게 캐시 없이 읽는다
export const pilot = () => raw('contentPilot');
export const savePilot = s => S.write(['appSettings', 'contentPilot'], s);
export const pilotState = () => raw('contentPilotState');
export async function pilotTasks() { const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'contentPilot'), f.limit(60))).catch(() => null); return s ? s.docs.map(d => ({ ...d.data(), id: d.id })) : []; }

/* SNS 채널 연결(v5.100 PHASE 01): 계정 정보는 Firestore에서 바로 읽고(토큰 없음), 연결·해제·확인은 서버 함수 snsAuth */
let snsP;
export async function runSns(data) {
  if (demo) throw new Error('예시 미리보기에서는 채널을 연결하지 않아요');
  snsP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'snsAuth', { timeout: 30000 }); })().catch(e => { snsP = null; throw e; });
  try { return (await (await snsP)(data)).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '채널 연결을 처리하지 못했습니다'); }
}
export async function snsAccounts() { const f = await fs(), s = await f.getDocs(f.collection(f.db, 'snsAccounts')).catch(() => null); const o = {}; s?.docs.forEach(d => { o[d.id] = { ...d.data(), id: d.id }; }); return o; }
// v5.130 CHANNEL: 동기화한 영상·댓글(서버만 씀)
export async function snsMedia(slot) { const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'snsMedia'), f.where('slot', '==', slot))); return s.docs.map(d => ({ ...d.data(), docId: d.id })); }
export async function snsComments(slot) { const f = await fs(), s = await f.getDocs(f.query(f.collection(f.db, 'snsComments'), f.where('slot', '==', slot))); return s.docs.map(d => ({ ...d.data(), docId: d.id })); }
