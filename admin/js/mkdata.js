// 시장분석 서버 함수 호출과 조회 결과. 결과는 이 탭이 열려 있는 동안만 메모리에 둔다
import { SDK, getApp, emulator, demo } from '../../js/core/firebase.js';
import { toast } from '../../js/core/util.js';
import * as api from './api.js';
import { list } from './data.js';
import { diff, keyOf } from './mkcalc.js';

let fnP;
const fn = () => fnP ??= (async () => {
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]);
  const f = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'market', { timeout: 125000 });
})().catch(e => { fnP = null; throw e; });
export class MarketFail extends Error { constructor(code, msg) { super(msg); this.code = code; } }
export async function call(action, args = {}) {
  if (demo) throw new MarketFail('demo', '예시 미리보기에서는 외부 시세를 조회하지 않습니다.');
  try { return (await (await fn())({ action, ...args })).data; }
  catch (e) {
    const c = e?.details?.code; if (c) throw new MarketFail(c, e.message);
    if (/unauthenticated/.test(e?.code)) throw new MarketFail('auth', '로그인이 만료되었습니다. 다시 로그인해 주세요.');
    if (/permission-denied/.test(e?.code)) throw new MarketFail('auth', '관리자만 사용할 수 있습니다.');
    // 함수가 배포되지 않았거나 인터넷이 끊긴 경우
    throw new MarketFail('server', '시장분석 서버에 연결하지 못했습니다. 서버 함수 배포와 인터넷 연결을 확인해 주세요.');
  }
}
export const S = { status: null, serverErr: null, snap: null, prev: null, diff: null, first: new Map(), err: null };
export const DEF = { min: 5, low: -3, high: 3 };
export let conf = { ...DEF };
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new MarketFail('server', '시장분석 서버가 응답하지 않습니다.')), ms))]);

export async function loadStatus() {
  try { S.status = await within(call('status'), 12000); S.serverErr = null; warn(); } catch (e) { S.status = null; S.serverErr = e; }
  return S.status;
}
export const active = () => S.status?.providers.find(p => p.id === S.status.active) || null;
function take(r) {
  if (!r || r.empty || S.snap?.at === r.at) return;
  if (S.snap && S.snap.provider === r.provider) { S.prev = S.snap; S.diff = diff(S.prev.items, r.items); } else { S.prev = S.diff = null; S.first = new Map(); }
  for (const x of r.items) if (!S.first.has(keyOf(x))) S.first.set(keyOf(x), { at: r.at, price: x.price });
  S.snap = r;
}
// 화면을 열 때: 상태와 서버가 잠시 보관 중인 결과만 확인한다(외부 호출 없음)
export async function ensure() {
  const [, saved] = await Promise.all([loadStatus(), list('appSettings').catch(() => [])]);
  conf = { ...DEF, ...saved.find(x => x.id === 'market') };
  if (active()?.hasKey && !S.snap) try { take(await within(call('get'), 12000)); } catch {}
}
export async function refresh() {
  try { const r = await call('refresh'); take(r); S.err = null; return r; }
  catch (e) { S.err = { msg: e.message, code: e.code, at: Date.now() }; throw e; } // 앞서 확인한 결과는 지우지 않는다
  finally { await loadStatus(); }
}
export function drop() { S.snap = S.prev = S.diff = S.err = null; S.first = new Map(); }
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
