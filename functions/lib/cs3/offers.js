// CONTENT STUDIO 3.0 공급자별 비용 비교(v5.140, PHASE 03). 같은 모델을 여러 공급자가 팔 때 '같은 조건'에서만 나란히 놓는다.
// 같은 조건 = family(실제 모델 버전) + 생성 방식(gen) + 해상도 + 길이 + 소리 + 참고 이미지 + 초안/확정(native). 조건이 확인되지 않은 공급자는
// '조건 미확인'으로 따로 보이고 추천 대상에서 빠진다. 가격 미확인 모델은 계산하지 않는다(자동 결제 금지).
// 재생성 비용은 실제 기록(생성 3회 이상)이 있을 때만 '채택 1편당 평균 생성 횟수'로 계산하고, 없으면 '기록 없음'이다(가정값을 쓰지 않음).
import { estimateCost, capabilities } from '../cs2/adapters.js';

export const SECS = [5, 10, 30];
// 최소 과금: 공급자 표의 최소 credits(Runway 등) 또는 최소 길이. 1회 요청 비용 = max(초 × 단가, 최소 금액)
function billed(m, res, secs, fx) {
  const c = estimateCost(m, { res, secs }, fx); if (!c) return null;
  const minUsd = m.min?.credits ? m.min.credits * (m.min.usdPerCredit || 0.01) : 0, minS = m.secs?.min || 0;
  if (minS && secs < minS) return { usd: null, won: null, why: `${minS}초 미만은 만들 수 없음` };
  if (m.secs?.max && secs > m.secs.max) { const n = Math.ceil(secs / m.secs.max), one = estimateCost(m, { res, secs: m.secs.max }, fx); return { usd: +(one.usd * n).toFixed(4), won: one.won * n, split: n, why: `${m.secs.max}초 × ${n}번 나눠 생성` }; }
  const min = minUsd > c.usd; return { usd: +(min ? minUsd : c.usd).toFixed(4), won: min ? Math.max(1, Math.ceil(minUsd * fx)) : c.won, min }; // 견적(estimateCost)과 같은 원 단위
}
// 실제 기록(stats.all: ok·fail·adopt·ms) → 성공률·평균 시간·채택당 생성 횟수(표본 수와 함께)
export function evidenceOf(st) {
  const a = st?.all; if (!a) return { runs: 0 };
  const runs = (a.ok || 0) + (a.fail || 0);
  return { runs, ok: runs ? Math.round(a.ok / runs * 100) : null, ms: a.ok ? Math.round((a.ms || 0) / a.ok) : null, adopt: a.adopt || 0, perAdopt: a.adopt && runs >= 3 ? +(runs / a.adopt).toFixed(1) : null, enough: runs >= 3 };
}
// list: registry view 목록, cond: { family, gen, res, audio, refs }, ledger: { [modelKey]: { spent, adoptedN } }(studioLedger 집계)
export function compare(list, cond = {}, { fx = 1450, ledger = {}, mode = 'eco' } = {}) {
  const fam = list.filter(m => m.kind === 'video' && m.family === cond.family && !m.mock);
  const rows = fam.map(m => {
    const same = cond.gen ? m.gen === cond.gen : true, hasRes = !cond.res || (m.res || []).includes(cond.res) || (m.price?.usd && Object.keys(m.price.usd).length === 1 && m.price.usd.any != null);
    const c = capabilities(m), why = [];
    if (!same) why.push(m.gen === '?' ? '생성 방식 미확인' : `생성 방식 다름(${m.gen})`);
    if (!hasRes) why.push(`${cond.res} 미지원`);
    if (cond.audio && !c.audio) why.push('소리 생성 미지원');
    if (cond.refs && c.refs < cond.refs) why.push(`참고 이미지 ${cond.refs}장 미지원`);
    const ok = !why.length, res = cond.res || (m.res || [])[0];
    const per = m.price ? estimateCost(m, { res, secs: 1 }, fx) : null;
    const cost = Object.fromEntries(SECS.map(s => [s, m.price && ok ? billed(m, res, s, fx) : null]));
    const ev = evidenceOf(m.stats), L = ledger[m.key];
    return { key: m.key, label: m.label, provider: m.provider, api: m.api, gen: m.gen, res, native: m.native?.[res] || '', preview: !!m.preview, same: ok, why: why.join(' · '),
      perSec: per ? { usd: m.price.usd[res] ?? m.price.usd.any ?? null, won: per.won } : null, priceRef: m.priceRef || null, min: m.min || null, minSecs: m.secs?.min || null, cost,
      regen30: ok && ev.perAdopt && cost[30]?.won ? Math.round(cost[30].won * ev.perAdopt) : null, perAdopted: L?.adoptedN ? Math.round(L.spent / L.adoptedN) : null, adoptedN: L?.adoptedN || 0, ev,
      runnable: !!m.usable, runWhy: m.usable ? '' : m.why, src: m.priceSrc || '', checked: m.checked || '', noAdapter: !!m.noAdapter };
  });
  const cmp = rows.filter(r => r.same && r.cost[10]?.won), won = r => r.cost[10].won;
  // 추천: 절약(eco) = 같은 조건에서 가장 싼 곳. 품질(quality) = 실제 기록 3회 이상 + 채택이 있는 곳 우선, 그다음 싼 곳. 실행 불가 공급자는 '참고'로만
  const pool = cmp.filter(r => r.runnable), byCost = [...(pool.length ? pool : cmp)].sort((a, b) => won(a) - won(b));
  const best = mode === 'quality' ? ([...pool].filter(r => r.ev.enough && r.ev.adopt).sort((a, b) => (b.ev.adopt / b.ev.runs) - (a.ev.adopt / a.ev.runs) || won(a) - won(b))[0] || byCost[0]) : byCost[0];
  const reason = !best ? '같은 조건으로 비교할 수 있는 공급자가 없음' : !best.runnable ? `가장 싸지만 지금은 쓸 수 없음(${best.runWhy})` : mode === 'quality' && best.ev.enough ? `실제 기록 ${best.ev.runs}회 · 채택 ${best.ev.adopt}회` : '같은 조건에서 가장 경제적';
  return { cond, rows: rows.sort((a, b) => (b.same - a.same) || ((a.cost[10]?.won ?? 1e12) - (b.cost[10]?.won ?? 1e12))), best: best?.key || null, reason, fx };
}
// 비교할 만한 묶음(공급자 2곳 이상이 같은 family를 파는 것)
export const families = list => Object.entries(list.filter(m => m.kind === 'video' && !m.mock && !m.candidate).reduce((a, m) => ((a[m.family] ||= []).push(m), a), {}))
  .filter(([, L]) => new Set(L.map(m => m.provider)).size > 1).map(([f, L]) => ({ family: f, providers: [...new Set(L.map(m => m.provider))], gens: [...new Set(L.map(m => m.gen).filter(g => g && g !== '?'))], res: [...new Set(L.flatMap(m => m.res || []))] }));
