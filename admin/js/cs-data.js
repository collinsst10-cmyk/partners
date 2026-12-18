// CONTENT STUDIO 데이터(v4.68): contentProjects(관리자 전용)와 appSettings/contentStudio(예산은 대표만 저장, 보안 규칙).
// 예시 미리보기에서는 fs()가 탭 메모리 저장소로 바뀌어 실제 서버에 쓰지 않는다.
import { fs } from '../../js/core/firebase.js';
import { uid, toMs } from '../../js/core/util.js';
import * as api from './api.js';
import * as S from './suite.js';
import { DEFAULTS, capOf } from './cs-config.js';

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
