// CONTENT STUDIO 2.0 BUDGET(v5.70). 두 예산 묶음:
// - standard: 기존 콘텐츠 예산(contentLedger, 하루 3,000원·월 30,000원 기본, 값은 그대로). 바꾸지 않는다
// - premium: 프리미엄 영상 전용 예산(studioLedger, 기본 꺼짐·한도 0). 대표만 켜고 한도를 정한다(자동 상향 없음)
// 모든 유료 요청은 보내기 전에 '예상 최대 비용'을 예약하고(동시 요청은 한 트랜잭션에서 함께), 같은 요청 키는 두 번 예약·과금하지 않는다.
// 결과에 따라 정산: 과금 없음 → 환불, 과금 확인 → 실제액, 불명확 → 최대액 유지 + 자동 재시도 금지 표시.
import { createHash } from 'node:crypto';
import { check, totals } from '../aicenter/gate.js';
import { normalizeCenter } from '../aicenter/policy.js';
import { LIMITS } from '../content-visual.js';

export const PREMIUM_DEFAULT = { on: false, monthWon: 0, projectWon: 0, sceneWon: 0, provider: {} };
const W = v => Math.max(0, Math.min(Math.round(+v || 0), 10_000_000));
export function premiumOf(x = {}) {
  const p = { ...PREMIUM_DEFAULT, ...(x || {}) };
  return { on: p.on === true, monthWon: W(p.monthWon), projectWon: W(p.projectWon), sceneWon: W(p.sceneWon), provider: Object.fromEntries(Object.entries(p.provider || {}).filter(([k]) => /^[a-z]{2,20}$/.test(k)).map(([k, v]) => [k, W(v)])) };
}
// 같은 프로젝트·장면·모델·입력·시도 번호면 같은 키 → 중복 예약·중복 제출 방지(공급자 Idempotency-Key로도 보낸다)
export const idemKey = ({ pid, scene, model, input, attempt = 0 }) => createHash('sha256').update(JSON.stringify([pid, scene, model, input, attempt])).digest('hex').slice(0, 32);
const kst = t => new Date(t + 9 * 36e5).toISOString();
const ym = t => kst(t).slice(0, 7).replace('-', ''), ymd = t => kst(t).slice(0, 10).replace(/-/g, '');

export function createBudget({ db, FieldValue, now = Date.now }) {
  const rRef = k => db.doc(`studioLedger/r_${k}`), pm = t => db.doc(`studioLedger/p${ym(t)}`), pj = pid => db.doc(`studioLedger/j_${pid}`);
  const cd = t => db.doc(`contentLedger/d${ymd(t)}`), cm = t => db.doc(`contentLedger/m${ym(t)}`);
  // items: [{ key, pool, won, pid, scene, provider, model, kind }], approvedWon: 이번 요청에 대표가 승인한 총액
  // 돌려줌: { ok, code, msg, dup: [이미 예약된 키] }
  async function reserveMany(items, { approvedWon = 0 } = {}) {
    const t0 = now(), list = items.filter(x => x.won > 0 || x.pool === 'mock');
    const total = list.reduce((a, x) => a + x.won, 0);
    if (total > approvedWon) return { ok: false, code: 'approve', msg: `예상 최대 ${total.toLocaleString()}원 승인이 필요합니다.` };
    return db.runTransaction(async t => {
      const docs = await Promise.all([...list.map(x => t.get(rRef(x.key))), t.get(db.doc('appSettings/studio2')), t.get(db.doc('appSettings/contentStudio')), t.get(pm(t0)), t.get(cd(t0)), t.get(cm(t0)), t.get(db.doc('appSettings/aiCenter')), t.get(db.doc('aiQuota/admin')), t.get(db.doc('aiQuota/customer')), ...[...new Set(list.map(x => x.pid))].map(p => t.get(pj(p)))]);
      const R = docs.slice(0, list.length), [s2, cs, P, D, M, cen, qa, qc, ...J] = docs.slice(list.length);
      const dup = list.filter((x, i) => R[i].exists).map(x => x.key), fresh = list.filter((x, i) => !R[i].exists);
      if (!fresh.length) return { ok: true, dup };
      const prem = premiumOf(s2.data()?.premium), csd = cs.data() || {};
      const add = pool => fresh.filter(x => x.pool === pool).reduce((a, x) => a + x.won, 0), sp = add('premium'), ss = add('standard');
      const pMonth = +P.data()?.won || 0, cMonth = +M.data()?.won || 0, cDay = +D.data()?.won || 0;
      const g = check(normalizeCenter(cen.data() || {}), totals({ admin: qa.data(), customer: qc.data(), ledger: { won: cMonth + pMonth } }, t0), sp + ss);
      if (g) return { ok: false, code: g.code, msg: g.msg };
      if (ss) {
        const day = +csd.dayWon > 0 ? +csd.dayWon : LIMITS.dayWon, mon = +csd.monthWon > 0 ? +csd.monthWon : LIMITS.monthWon;
        if (cDay + ss > day) return { ok: false, code: 'day', msg: '오늘 콘텐츠 예산을 넘습니다.' };
        if (cMonth + ss > mon) return { ok: false, code: 'month', msg: '이번 달 콘텐츠 예산을 넘습니다.' };
      }
      if (sp) {
        if (!prem.on) return { ok: false, code: 'premium-off', msg: '프리미엄 영상 예산이 꺼져 있습니다. 대표가 AI 설정 › 예산 관리에서 켜야 합니다.' };
        if (pMonth + sp > prem.monthWon) return { ok: false, code: 'premium-month', msg: '이번 달 프리미엄 영상 예산을 넘습니다.' };
        for (const x of fresh.filter(x => x.pool === 'premium')) {
          if (prem.sceneWon && x.won > prem.sceneWon) return { ok: false, code: 'premium-scene', msg: '장면 1개 한도를 넘습니다.' };
          if (Object.hasOwn(prem.provider, x.provider) && (+P.data()?.provider?.[x.provider] || 0) + fresh.filter(y => y.pool === 'premium' && y.provider === x.provider).reduce((a, y) => a + y.won, 0) > prem.provider[x.provider]) return { ok: false, code: 'premium-provider', msg: `${x.provider} 공급자 한도를 넘습니다.` };
        }
        const pids = [...new Set(list.map(x => x.pid))];
        for (const [i, pid] of pids.entries()) if (prem.projectWon && (+J[i].data()?.won || 0) + fresh.filter(x => x.pool === 'premium' && x.pid === pid).reduce((a, x) => a + x.won, 0) > prem.projectWon) return { ok: false, code: 'premium-project', msg: '이 콘텐츠의 프리미엄 한도를 넘습니다.' };
      }
      const at = new Date(t0);
      for (const x of fresh) t.set(rRef(x.key), { pool: x.pool, won: x.won, hold: x.won, pid: x.pid, scene: x.scene || '', provider: x.provider, model: x.model, kind: x.kind || 'video', state: 'held', at, ym: ym(t0) });
      if (sp) { const prov = { ...(P.data()?.provider || {}) }; for (const x of fresh.filter(x => x.pool === 'premium')) prov[x.provider] = (+prov[x.provider] || 0) + x.won; t.set(pm(t0), { won: pMonth + sp, provider: prov, at }, { merge: true }); }
      if (ss) { t.set(cd(t0), { won: cDay + ss, v2: (+D.data()?.v2 || 0) + ss, at }, { merge: true }); t.set(cm(t0), { won: cMonth + ss, v2: (+M.data()?.v2 || 0) + ss, at }, { merge: true }); }
      const pids = [...new Set(list.map(x => x.pid))];
      for (const [i, pid] of pids.entries()) { const add2 = fresh.filter(x => x.pid === pid).reduce((a, x) => a + x.won, 0); if (add2) t.set(pj(pid), { won: (+J[i].data()?.won || 0) + add2, at }, { merge: true }); }
      return { ok: true, dup };
    });
  }
  // 정산. billed: 'yes'(actualWon 없으면 예약액) | 'no'(환불) | 'unknown'(최대액 유지, 재시도 금지 표시). outcome: done·failed·canceled·blocked·discarded
  async function settle(key, { billed = 'unknown', actualWon = null, outcome = 'done' } = {}) {
    const r = await rRef(key).get(); if (!r.exists) return null; const x = r.data();
    if (x.state !== 'held') return x; // 이미 정산(중복 정산 방지)
    const fin = billed === 'no' ? 0 : billed === 'yes' && actualWon != null ? W(actualWon) : x.hold, diff = fin - x.hold, t0 = now();
    const inc = v => FieldValue.increment(v);
    if (diff) {
      if (x.pool === 'premium') await pm(Date.parse(`${x.ym.slice(0, 4)}-${x.ym.slice(4)}-15`)).set({ won: inc(diff), provider: { [x.provider]: inc(diff) } }, { merge: true });
      if (x.pool === 'standard') await Promise.all([cd(t0).set({ won: inc(diff), v2: inc(diff) }, { merge: true }), cm(t0).set({ won: inc(diff), v2: inc(diff) }, { merge: true })]);
      await pj(x.pid).set({ won: inc(diff) }, { merge: true });
    }
    const out = { state: 'settled', won: fin, billed, outcome, noRetry: billed === 'unknown', doneAt: new Date(t0) };
    await rRef(key).set(out, { merge: true });
    return { ...x, ...out };
  }
  // 채택·폐기 기록(비용은 그대로, 채택 영상당 비용 계산용)
  const mark = (key, adopted) => rRef(key).set({ adopted: !!adopted }, { merge: true });
  return { reserveMany, reserve: (x, o) => reserveMany([x], o), settle, mark };
}
// 비용 요약(화면용): 예약 기록 목록 → 실패·취소·폐기 비용, 채택 영상당 비용
export function summary(rows) {
  const s = { held: 0, spent: 0, failed: 0, canceled: 0, discarded: 0, unknown: 0, adopted: 0, adoptedN: 0, n: rows.length };
  for (const r of rows) {
    const w = r.state === 'held' ? r.hold : +r.won || 0;
    if (r.state === 'held') { s.held += w; continue; }
    s.spent += w;
    if (['failed', 'blocked'].includes(r.outcome)) s.failed += w; if (r.outcome === 'canceled') s.canceled += w; if (r.billed === 'unknown') s.unknown += w;
    if (r.adopted === false) s.discarded += w; if (r.adopted === true) { s.adopted += w; s.adoptedN++; }
  }
  s.perAdopted = s.adoptedN ? Math.round(s.spent / s.adoptedN) : null;
  return s;
}
