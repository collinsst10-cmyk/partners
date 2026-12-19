// AI ROUTER(v5.30): 업무별 모델 선택. 실행 방식 = 수동(기존 설정) / 모델 지정 / AUTO.
// AUTO는 '실제 성공 기록이 있는(검증된) 활성 글 모델'만 고른다. 고를 수 없으면 기존 설정으로 돌아가고 이유를 남긴다.
// 단순 조회·계산·조건 검색은 기존 프로그램이 하고(여기 오지 않음), 고객 상담은 한 번만 부른다(교차 검증 없음).
import { GROUPS, modelOf, verified } from './catalog.js';
import { TIERS, tierOf } from './policy.js';

// ctx: { center(정리된 설정), states: {모델 id: 상태}, stats: {모델 id: { n, err }}, budget: { spent, cap, est }(통합 또는 업무 예산), images: 이미지 포함 여부 }
// 돌려줌: { model: ''(기존 설정 사용) | id, mode, tier, reason, fallbacks: [id] }
export function pick(group, base, ctx) {
  const c = ctx.center, r = c.route?.[group] || { mode: 'manual' }, tier = tierOf(c, group);
  if (r.mode === 'manual') return { model: '', mode: 'manual', tier, reason: '수동: 기존 AI 설정의 모델', fallbacks: [] };
  const usable = id => { const m = modelOf(id); return !!m && m.kind === 'text' && !c.off.includes(id) && verified(ctx.states[id]) && (m.tasks || []).includes(group); };
  const fb = r.fallback && usable(r.fallback) ? [r.fallback] : [];
  if (r.mode === 'fixed') return usable(r.model) ? { model: r.model, mode: 'fixed', tier, reason: '대표가 지정한 모델', fallbacks: fb } : { model: '', mode: 'fixed', tier, reason: `지정 모델(${r.model || '-'})이 검증되지 않아 기존 설정 사용`, fallbacks: [] };
  // AUTO: 등급 후보 중 검증된 것 → 오류율 30% 넘는 것(5회 이상 기록) 제외 → 예산 압박이면 가장 싼 것
  const bad = id => { const s = ctx.stats?.[id]; return s && s.n >= 5 && s.err / s.n > 0.3; };
  let list = TIERS[tier].models.filter(id => usable(id) && !bad(id));
  if (!list.length) return { model: '', mode: 'auto', tier, reason: `${tier} 후보 중 검증된 모델이 없어 기존 설정 사용`, fallbacks: [] };
  const b = ctx.budget || {}, tight = b.cap > 0 && (b.spent / b.cap >= 0.8 || (b.est || 0) > b.cap);
  const cost = id => { const p = modelOf(id).price; return p.in + p.out * 4; };
  if (tight) list = [...list].sort((x, y) => cost(x) - cost(y));
  const model = list[0], why = tight ? `${tier} · 예산 80% 이상 사용 → 가장 낮은 비용 모델` : `${tier} 우선 후보(검증 완료)`;
  const alts = [...new Set([...fb, ...list.slice(1)])].filter(id => id !== model).slice(0, 1);
  return { model, mode: 'auto', tier, reason: why + (base && base !== model ? ` · 기존 ${base} 대신` : ''), fallbacks: alts };
}
// 대체 호출을 해도 되는 오류인지(키·요청 형식 문제는 다른 모델로도 안 되므로 제외)
export const canFallback = e => ['upstream', 'timeout', 'rate-limited'].includes(e?.code);
export const groupBudget = g => GROUPS[g]?.budget || 'admin';
