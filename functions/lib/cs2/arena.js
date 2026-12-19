// CONTENT STUDIO 2.0 MODEL ARENA(v5.70). 같은 장면을 여러 AI로 같은 조건에서 만들어 나란히 비교한다.
// 순서: 견적(모델별 예상 최대 비용 + 합계 + 재생성 1회 예상) → 대표 승인(합계 이상) → 한 번에 예약 → 제출 → 비교·평가 → 채택·폐기·재생성·잠금.
// 평가는 장면 유형별로 누적되어 라우터의 근거가 된다(실제 평가만 집계, 임의 점수 없음).
import { estimateCost, validateInput } from './adapters.js';
import { createHash } from 'node:crypto';

export const CRIT = { look: '외형 유지', motion: '움직임', direction: '연출', real: '사실성' };
export const VERDICTS = ['adopt', 'discard', 'regen', 'lock'];
// 견적: models = registry view, x = 공통 입력(prompt·res·ratio·secs·refs). 같은 조건을 쓰되 모델이 못 받는 조건은 그 모델을 빼고 이유를 적는다
export function quote(models, x, { fx = 1450, max = 4 } = {}) {
  const items = [], skipped = [];
  for (const m of models.filter(m => m.kind === 'video')) {
    if (!m.usable) { skipped.push({ key: m.key, why: m.why }); continue; }
    const res = (m.res || []).includes(x.res) ? x.res : null;
    const bad = res ? validateInput(m, { ...x, res }) : [`해상도 ${x.res} 미지원(낮춰서 비교하지 않음)`];
    const c = bad.length ? null : estimateCost(m, { ...x, res }, fx);
    if (bad.length || !c) { skipped.push({ key: m.key, why: bad.join(' · ') || '비용 계산 불가' }); continue; }
    if (items.length >= max) { skipped.push({ key: m.key, why: `한 번에 ${max}개까지` }); continue; }
    items.push({ key: m.key, label: m.label, provider: m.provider, res, est: m.mock ? 0 : c.won, regen: m.mock ? 0 : c.won, sim: c.won, mock: !!m.mock, unverified: !m.verified }); // 시험 모델은 0원(sim = 실제라면 들 비용)
  }
  const total = items.reduce((a, i) => a + i.est, 0);
  return { items, skipped, total, regenMax: total, token: createHash('sha256').update(JSON.stringify([items.map(i => [i.key, i.est]), x])).digest('hex').slice(0, 24) };
}
// 평가 누적: stats[type] = { n(평가 수), adopt, discard, ok(생성 성공), fail, sum: { look, motion, direction, real }, won, secs }
export function addRating(stats = {}, type, { scores = {}, verdict } = {}) {
  const s = structuredClone(stats), add = k => { const x = s[k] ||= { n: 0, adopt: 0, discard: 0, ok: 0, fail: 0, sum: {}, cnt: {} }; x.n++; if (verdict === 'adopt' || verdict === 'lock') x.adopt++; if (verdict === 'discard') x.discard++; for (const c of Object.keys(CRIT)) { const v = +scores[c]; if (v >= 1 && v <= 5) { x.sum[c] = (x.sum[c] || 0) + v; x.cnt[c] = (x.cnt[c] || 0) + 1; } } };
  add(type || 'scenic'); add('all'); return s;
}
export function addRun(stats = {}, type, { ok, won = 0, ms = 0 }) {
  const s = structuredClone(stats); for (const k of [type || 'scenic', 'all']) { const x = s[k] ||= { n: 0, adopt: 0, discard: 0, ok: 0, fail: 0, sum: {}, cnt: {} }; ok ? x.ok++ : x.fail++; x.won = (x.won || 0) + won; x.ms = (x.ms || 0) + ms; }
  return s;
}
export const avg = (st, c) => st?.cnt?.[c] ? +(st.sum[c] / st.cnt[c]).toFixed(1) : null;
