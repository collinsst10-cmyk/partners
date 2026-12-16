// 고객 AI: 찾기 결과의 차량별 맞춤 설명만 받는다. 실패·꺼짐·한도 초과면 조용히 규칙 추천만 보인다
import { SDK, getApp, emulator, demo, configured } from './firebase.js';
import { sid } from './track.js';

const ss = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };
let fnP;
const fn = () => fnP ??= (async () => {
  const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js')]);
  const f = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'ai', { timeout: 30000 });
})().catch(e => { fnP = null; throw e; });
// 같은 조건·차량은 이 탭에서 다시 부르지 않는다. 꺼짐·한도 초과를 한 번 받으면 이 탭에서는 더 부르지 않는다
export async function explain(cond, ids) {
  if (demo || !configured || !ids.length || ss.get('ai:off')) return null;
  const k = 'ai:rec:' + JSON.stringify([cond, ids]), c = ss.get(k); if (c) return JSON.parse(c);
  try {
    const items = (await (await fn())({ action: 'run', task: 'recommend', sid, data: { cond, ids } })).data?.text?.items || [], m = {};
    for (const x of items) if (typeof x?.text === 'string') m[x.id] = x.text;
    ss.set(k, JSON.stringify(m)); return m;
  } catch (e) { if (/failed-precondition|resource-exhausted|permission-denied|unavailable/.test(e?.code || '')) ss.set('ai:off', 1); return null; }
}

// ASK PARTNERS 자유 질문(관리자가 고객 AI와 질문 기능을 켠 경우만). 같은 질문은 이 탭에서 다시 부르지 않는다
// h: 이 차량에서 앞서 나눈 대화 [{q, c}] 최대 2개(이어서 묻기)
export async function askCar(id, q, h = []) {
  if (demo || !configured || ss.get('ai:off')) return null;
  h = h.slice(-2).map(t => ({ q: String(t.q).slice(0, 200), c: String(t.c).slice(0, 200) }));
  const k = 'ai:ask:' + id + ':' + JSON.stringify([q, h]), c = ss.get(k); if (c) return JSON.parse(c);
  try { const r = (await (await fn())({ action: 'run', task: 'ask', sid, data: { id, q, ...(h.length ? { h } : {}) } })).data?.text; if (!r?.c) return null; ss.set(k, JSON.stringify(r)); return r; }
  catch (e) { if (/failed-precondition|resource-exhausted|permission-denied|unavailable/.test(e?.code || '')) ss.set('ai:off', 1); return null; }
}
// 상담문의 ASK PARTNERS 일반 질문(차량 없음). ids: 화면이 고른 판매 중 차량 번호(서버가 다시 확인)
// h: 앞선 대화 [{q, c}] 최대 2개(이어서 묻기)
export async function askGeneral(q, ids, h = []) {
  if (demo || !configured || ss.get('ai:off')) return null;
  h = h.slice(-2).map(t => ({ q: String(t.q).slice(0, 200), c: String(t.c).slice(0, 200) }));
  const k = 'ai:askg:' + JSON.stringify([q, h]), c = ss.get(k); if (c) return JSON.parse(c);
  try { const r = (await (await fn())({ action: 'run', task: 'askg', sid, data: { q, ids, ...(h.length ? { h } : {}) } })).data?.text; if (!r?.c) return null; ss.set(k, JSON.stringify(r)); return r; }
  catch (e) { if (/failed-precondition|resource-exhausted|permission-denied|unavailable/.test(e?.code || '')) ss.set('ai:off', 1); return null; }
}
