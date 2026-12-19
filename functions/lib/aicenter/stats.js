// PERFORMANCE & OPTIMIZATION(v5.30, PHASE 14·15). 실제 기록(aiCenter/h-YYYYMM, aiCompare)만 쓴다. 기록이 모자라면 추천하지 않는다.
import { GROUPS, groupOf, modelOf, verified } from './catalog.js';

export const MIN_CALLS = 30, MIN_RATED = 3; // 추천을 내기 위한 최소 표본
const add = (a, b) => { for (const [k, v] of Object.entries(b || {})) { const o = a[k] ??= { n: 0, err: 0, ms: 0, won: 0, cut: 0 }; for (const f of ['n', 'err', 'ms', 'won', 'cut']) o[f] += +v[f] || 0; } return a; };
// h1 = 이번 달, h0 = 지난달 기록 문서. cmp = 비교 기록(대표 평가 포함)
export function summarize(h1 = {}, h0 = {}, cmp = []) {
  const models = add(add({}, h0.m), h1.m), tasks = add(add({}, h0.t), h1.t), month = add({}, h1.m);
  const row = (id, x) => ({ id, n: x.n, err: x.err, ok: x.n ? Math.round((1 - x.err / x.n) * 1000) / 10 : null, ms: x.n ? Math.round(x.ms / x.n) : null, won: Math.round(x.won), per: x.n ? Math.round(x.won / x.n * 10) / 10 : null, cut: x.cut });
  const groups = {}; for (const [t, x] of Object.entries(tasks)) { const g = groupOf(t), o = groups[g] ??= { n: 0, err: 0, won: 0 }; o.n += x.n; o.err += x.err; o.won += x.won; }
  // 대표 평가: 모델별 평균 점수·사실 오류·채택률
  const rated = {}; for (const c of cmp) for (const it of c.items || []) if (it.score) { const r = rated[it.model] ??= { n: 0, score: 0, facts: 0, adopt: 0 }; r.n++; r.score += it.score; r.facts += +it.facts || 0; r.adopt += it.adopt ? 1 : 0; }
  for (const r of Object.values(rated)) { r.score = Math.round(r.score / r.n * 10) / 10; r.adoptRate = Math.round(r.adopt / r.n * 100); }
  const cars = Object.entries(h1.v || {}).map(([id, w]) => ({ id, won: Math.round(+w || 0) })).sort((a, b) => b.won - a.won);
  return {
    models: Object.entries(models).map(([id, x]) => row(id, x)).sort((a, b) => b.won - a.won), month: Object.entries(month).map(([id, x]) => row(id, x)),
    groups: Object.entries(groups).map(([g, x]) => ({ g, label: GROUPS[g]?.label || g, n: x.n, err: x.err, won: Math.round(x.won) })).sort((a, b) => b.won - a.won),
    rated, cars, monthWon: Math.round(Object.values(month).reduce((a, x) => a + x.won, 0)),
  };
}
// 개선 추천(자동 변경 없음). 근거와 표본 수를 함께 돌려준다
export function suggest(sum, center, states = {}) {
  const out = [];
  // 1) 같은 업무에 더 싼 검증 모델이 있고, 대표 평가가 비슷하거나(±0.3) 더 높으면
  for (const m of sum.models) {
    const cur = modelOf(m.id); if (!cur || cur.kind !== 'text' || m.n < MIN_CALLS) continue;
    for (const alt of cur.alt || []) {
      const a = modelOf(alt), ra = sum.rated[alt], rc = sum.rated[m.id];
      if (!a || !verified(states[alt]) || a.price.out >= cur.price.out) continue;
      if (!ra || !rc || ra.n < MIN_RATED || rc.n < MIN_RATED) { out.push({ k: 'test', t: `${cur.label} → ${a.label} 비교 시험 권장`, why: `${cur.label} ${m.n}회 사용, 더 싼 ${a.label}의 대표 평가가 아직 ${ra?.n || 0}건`, sample: m.n }); continue; }
      if (ra.score >= rc.score - 0.3 && ra.facts <= rc.facts) out.push({ k: 'cheaper', t: `${cur.label} 대신 ${a.label}`, why: `대표 평가 ${ra.score} vs ${rc.score}(각 ${ra.n}·${rc.n}건), 출력 단가 ${a.price.out} < ${cur.price.out} USD`, sample: m.n });
    }
  }
  // 2) 오류·끊김이 잦은 모델
  for (const m of sum.models) if (m.n >= 10 && (m.err / m.n > 0.15 || m.cut / m.n > 0.1)) out.push({ k: 'errors', t: `${modelOf(m.id)?.label || m.id} 오류 ${m.err}회 · 끊김 ${m.cut}회 / ${m.n}회`, why: '대체 모델 지정 또는 출력 길이 조정 검토', sample: m.n });
  // 3) 예산 대비: 이번 달 사용이 통합 한도의 30% 미만이면 적정 예산 안내(줄이라는 자동 변경 없음)
  if (center.totalMonthWon && sum.monthWon < center.totalMonthWon * 0.3) out.push({ k: 'budget', t: '통합 한도에 여유가 큽니다', why: `이번 달 ${sum.monthWon}원 / 한도 ${center.totalMonthWon}원`, sample: null });
  if (!out.length) out.push({ k: 'none', t: '아직 추천할 근거가 부족합니다', why: `모델별 ${MIN_CALLS}회 이상 기록과 대표 평가 ${MIN_RATED}건 이상이 쌓이면 추천합니다`, sample: null });
  return out;
}
