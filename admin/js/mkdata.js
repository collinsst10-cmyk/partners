// 시장분석 서버 함수 호출과 조회 결과. 조회 결과는 서버 DB에 누적되며, 화면은 저장 자료를 먼저 읽고 '최신 데이터 불러오기'를 눌렀을 때만 외부 API를 부른다
import { SDK, getApp, emulator, demo, clearCache } from '../../js/core/firebase.js';
import { toast } from '../../js/core/util.js';
import * as api from './api.js';
import { list } from './data.js';
import { keyOf } from './mkcalc.js';

let fnP;
const fn = () => fnP ??= (async () => {
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]);
  const f = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'market', { timeout: 125000 });
})().catch(e => { fnP = null; throw e; });
export class MarketFail extends Error { constructor(code, msg) { super(msg); this.code = code; } }
export async function call(action, args = {}) {
  if (demo) throw new MarketFail('demo', '예시 미리보기에서는 외부 시세를 조회하지 않습니다.');
  // 시세 서버가 Firestore에 직접 쓰므로, 끝나면 읽기 저장본을 비워 새 결과가 바로 보이게 한다
  try { const r = (await (await fn())({ action, ...args })).data; clearCache(); return r; }
  catch (e) {
    clearCache();
    const c = e?.details?.code; if (c) throw new MarketFail(c, e.message);
    if (/unauthenticated/.test(e?.code)) throw new MarketFail('auth', '로그인이 만료되었습니다. 다시 로그인해 주세요.');
    if (/permission-denied/.test(e?.code)) throw new MarketFail('auth', '관리자만 사용할 수 있습니다.');
    // 함수가 배포되지 않았거나 인터넷이 끊긴 경우
    throw new MarketFail('server', '시장분석 서버에 연결하지 못했습니다. 서버 함수 배포와 인터넷 연결을 확인해 주세요.');
  }
}
export const S = { status: null, serverErr: null, snap: null, prev: null, diff: null, first: new Map(), err: null, read: 0 };
export const DEF = { min: 5, low: -3, high: 3 };
export let conf = { ...DEF };
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new MarketFail('server', '시장분석 서버가 응답하지 않습니다.')), ms))]);

export async function loadStatus() {
  try { S.status = await within(call('status'), 12000); S.serverErr = null; warn(); } catch (e) { S.status = null; S.serverErr = e; }
  return S.status;
}
export const active = () => S.status?.providers.find(p => p.id === S.status.active) || null;
// 저장 자료에서 신규·가격 인하·판매 종료와 첫 확인 값을 꺼낸다(마지막 조회 기준)
function take(r) {
  if (!r || r.empty || (S.snap?.provider === r.provider && r.at < S.snap.at)) return;
  const L = r.items.filter(x => x.active), last = x => x.hist?.at(-1), before = x => x.hist?.at(-2);
  S.snap = r; S.prev = r.prevAt ? { at: r.prevAt } : null;
  S.first = new Map(r.items.map(x => [keyOf(x), { at: x.first, price: x.firstPrice }]));
  S.diff = r.prevAt ? { added: new Set(L.filter(x => x.first === r.at).map(keyOf)), gone: r.items.filter(x => !x.active && x.goneAt === r.at), cut: new Map(L.flatMap(x => last(x)?.at === r.at && before(x) && last(x).p < before(x).p ? [[keyOf(x), before(x).p]] : [])) } : null;
}
// 지금 판매 중으로 확인된 매물(판매 종료로 표시된 매물 제외)
export const live = () => (S.snap?.items || []).filter(x => x.active !== false);
// 화면을 열 때: 상태와 서버가 잠시 보관 중인 결과만 확인한다(외부 호출 없음)
// 새 시장 자료가 들어오면 판매 중 차량의 고객용 '가격 경쟁력'을 뒤에서 한 번 맞춘다(외부 호출 없음)
export let lastSync = null;
function valueSync(r) { import('./mkvalue.js').then(m => m.syncValues(r)).then(x => { if (x) lastSync = x; }).catch(e => console.warn('가격 경쟁력 반영 실패', e)); }
export async function ensure() {
  // 예시 미리보기: 서버를 부르지 않고 예시 시세 기록을 쓴다
  if (demo) { if (!S.snap) { const { marketSnap } = await import('../../js/core/demo-data.js'); S.status = { active: 'demo', providers: [{ id: 'demo', name: '엔카', hasKey: true, state: 'ok', perRefresh: 23, quota: { day: { used: 0, limit: 100, left: 100, level: 0 }, month: { used: 0, limit: 3000, left: 3000, level: 0 } }, provides: {} }] }; S.serverErr = null; take(marketSnap()); } return; }
  const [, saved] = await Promise.all([loadStatus(), list('appSettings').catch(() => [])]);
  conf = { ...DEF, ...saved.find(x => x.id === 'market') };
  try { localStorage.removeItem('mkSnap:v1'); } catch {} // 예전 브라우저 보관분 정리
  if (!active()?.hasKey || Date.now() - S.read < 6e4) return; // 메뉴를 옮길 때마다 DB를 다시 읽지 않는다
  try { const r = await within(call('get'), 15000); take(r); S.read = Date.now(); valueSync(r); } catch {}
}
export async function refresh() {
  try { const r = await call('refresh'); take(r); S.read = Date.now(); S.err = null; valueSync(r); return r; }
  catch (e) { S.err = { msg: e.message, code: e.code, at: Date.now() }; throw e; } // 앞서 확인한 결과는 지우지 않는다
  finally { await loadStatus(); }
}
export function drop() { S.snap = S.prev = S.diff = S.err = null; S.first = new Map(); S.read = 0; }
// 같은 단계의 호출량 경고는 하루(월 한도는 한 달)에 한 번만 알린다
function warn() {
  for (const p of S.status?.providers || []) for (const [k, l] of [['day', '오늘'], ['month', '이번 달']]) {
    const q = p.quota?.[k]; if (!q?.level) continue;
    const id = `mkWarn:${p.id}:${k}:${q.reset}`; let seen = 0; try { seen = +localStorage.getItem(id) || 0; } catch {}
    if (seen >= q.level) continue; try { localStorage.setItem(id, q.level); } catch {}
    toast(`${l} API 호출 한도의 ${q.level === 100 ? '100%를 모두 사용했습니다' : `${q.level}%를 넘었습니다`} (${q.used}/${q.limit}회)`, q.level >= 90 ? 'bad' : '');
  }
}
export const setConf = c => { conf = { ...DEF, ...c }; };
