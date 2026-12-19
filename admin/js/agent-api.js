// AI AGENT(v5.60) 화면 ↔ 서버 함수 agentApi. PC(AI CENTER › AI AGENT·HOME)와 업무앱 HOME이 함께 쓴다.
// 예시 미리보기(?demo=1)는 서버를 부르지 않는다: 아래 가짜 업무와 모의 AI 결과만 쓰고, 바꾼 내용은 이 탭 메모리에만 남는다(운영 DB·큐·과금·푸시 없음)
import { SDK, getApp, emulator, demo } from '../../js/core/firebase.js';
import * as api from './api.js';

let fnP;
const fn = () => fnP ??= (async () => {
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]);
  const f = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'agentApi', { timeout: 125000 });
})().catch(e => { fnP = null; throw e; });
export async function call(action, args = {}) {
  if (demo) return mock(action, args);
  try { return (await (await fn())({ action, ...args })).data; }
  catch (e) { throw new Error(e?.code === 'functions/internal' || !e?.message ? 'AI AGENT 서버에서 처리하지 못했습니다' : e.message); }
}
// HOME 요약은 1분 동안 다시 묻지 않는다(PC HOME·업무앱 HOME이 열릴 때마다 서버를 부르지 않게)
let homeAt = 0, homeP = null;
export const home = () => { if (!homeP || Date.now() - homeAt > 60e3) { homeAt = Date.now(); homeP = call('home').catch(() => ({ on: false, err: true })); } return homeP; };
export const dropHome = () => { homeP = null; };

export const TYPE = { reply: '미응답 문의', follow: '후속 연락' };
export const CLS = { late: '기한 지남', today: '오늘', later: '예정' };
export const RUN = { idle: '', running: 'AI 정리 중', ok: 'AI 정리됨', approval: '비용 승인 필요', blocked: '실행 안 됨', failed: 'AI 실패', check: '과금 확인 대기' };
export const ERR = { setup: '단가·환율 미설정', stopped: 'AI 긴급 중지', approval: '저비용 기준 초과', quota: '월 한도', off: 'AI 꺼짐' };
// 원문 주소: 문의(L)는 상담 접수 창, 고객 관리(C)는 고객 카드
export const srcHref = (k, biz = false) => k.kind === 'C' ? (biz ? '#/talk/leads/call' : `#/crm?id=${k.sid}`) : biz ? `#/talk/l/${k.sid}` : '';

/* ---------- 예시 미리보기용 자료(탭 메모리) ---------- */
// 예시 상담 접수·고객 관리 자료(이미 탭 메모리에 있는 예시 데이터)에 서버와 같은 규칙(functions/lib/agent/rules.js)을 적용해 업무를 만든다
const H = 36e5;
let D = null;
const seed = () => D ??= (async () => {
  const R = await import('../../functions/lib/agent/rules.js'), { listLeads, list } = await import('./data.js');
  const [L, C, V] = await Promise.all([listLeads().catch(() => []), list('customers').catch(() => []), api.listVehicles().catch(() => [])]);
  const conf = R.normalize({ enabled: true }), now = Date.now(), tasks = [];
  const add = (kind, x) => { for (const w of R.wanted(kind, x.id, x, conf, now)) tasks.push({ id: w.id, type: w.type, kind, sid: x.id, due: w.due, who: '', run: 'idle', est: 0, won: 0, err: '', name: x.name || '예시 고객' }); };
  L.forEach(x => add('L', { ...x, createdAt: x.createdAt?.toMillis?.() ?? (Date.parse(x.createdAt) || now - 3 * H) })); C.forEach(x => add('C', x));
  const r2 = tasks.filter(k => k.type === 'reply')[1]; if (r2) Object.assign(r2, { run: 'check', err: 'timeout', est: 1, won: 1 }); // 검토 대기 예시 1건
  return { R, L, V, tasks, conf: { ...conf, aiMonthWon: 15000, srvMonthWon: 5000 }, spent: 0, log: tasks.slice(0, 3).map(k => ({ at: now - H, task: k.id, type: k.type, what: 'open', by: 'system' })) };
})();
const vw = (R, k) => ({ ...k, cls: R.dueClass(k, Date.now()) });
async function mock(action, a) {
  const S = await seed(), R = S.R, now = Date.now(), open = () => S.tasks.filter(k => !k.end).sort((x, y) => R.order(x, y, now)).map(k => vw(R, k));
  const k = a.id && S.tasks.find(x => x.id === a.id), note = (what, extra = {}) => S.log.unshift({ at: Date.now(), task: a.id || '', type: k?.type || '', what, by: '예시 관리자', ...extra });
  switch (action) {
    case 'home': { const L = open().filter(x => x.cls !== 'later'), b = { late: 0, today: 0, reply: 0, follow: 0 }; for (const x of L) { b[x.cls]++; b[x.type]++; } return { on: S.conf.enabled, demo: true, ...b, top: L.slice(0, 5) }; }
    case 'list': return a.view === 'log' ? { log: S.log } : { items: a.view === 'review' ? open().filter(x => ['check', 'approval', 'failed', 'blocked'].includes(x.run)) : open() };
    case 'get': { const l = S.L.find(x => x.id === k.sid), v = l && S.V.find(x => x.id === l.vehicleId); return { task: vw(R, k), draft: k.type === 'reply' && l ? R.draft(l, v || null, `${location.origin}${location.pathname.replace(/admin\/.*|biz\/.*/, '')}`, k.ai || l.aiNote) : null }; }
    case 'assign': k.who = a.who || ''; note('assign'); return {};
    case 'done': k.end = 'manual'; note('done', { why: 'manual' }); dropHome(); return {};
    case 'snooze': k.end = 'snooze'; note('snooze'); return {};
    case 'stop': k.end = 'optout'; note('void', { why: 'optout' }); return {};
    case 'clear': k.run = 'idle'; note('clear'); return {};
    // 모의 AI: 실제 공급자·예산을 쓰지 않는다
    case 'ai': k.ai = { need: '(모의 AI) 차량 상태와 구매 절차를 먼저 확인하려는 문의', first: ['등록된 사실부터 안내', '확인 필요 항목은 확인 후 안내'] }; k.run = 'ok'; note('ai', { won: 0 }); return { ok: true, won: 0, mock: true };
    case 'settings': return { conf: S.conf, owner: true, spent: S.spent, cheap: 10, demo: true };
    case 'save': Object.assign(S.conf, a.conf || {}); note('settings'); return { conf: S.conf };
    case 'staff': return { users: [{ uid: 'demo', name: '예시 관리자', staff: false }, { uid: 'demo-staff', name: '예시 직원', staff: true }] };
    default: throw new Error('지원하지 않는 요청입니다');
  }
}
