// 호출량: 외부 요청을 보내기 전에 먼저 1회를 차감한다. 실패한 요청도 사용한 것으로 센다(보수적)
import { MarketError } from './errors.js';
// 업체 문서 기준으로 일 한도는 UTC 자정에 초기화된다. 월 초기화 시점은 문서에 없어 UTC 매월 1일로 가정한다
export const dayKey = t => new Date(t).toISOString().slice(0, 10);
export const monthKey = t => dayKey(t).slice(0, 7);
export const nextDay = t => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
export const nextMonth = t => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); };

// 관리자가 정한 한도와 응답 머리글은 문서에서 확인한 무료 한도를 낮출 수만 있다
export function limits(def, q) {
  const min = (...a) => Math.min(...a.filter(x => Number.isFinite(x) && x >= 0));
  return { day: min(def.day, q.cap?.day ?? NaN, q.header && q.header.day === q.day && q.header.limit != null ? q.header.limit : NaN), month: min(def.month, q.cap?.month ?? NaN) };
}
export function roll(q, now) {
  if (q.day !== dayKey(now)) { q.day = dayKey(now); q.dayUsed = 0; }
  if (q.month !== monthKey(now)) { q.month = monthKey(now); q.monthUsed = 0; }
  return q;
}
export async function reserve(store, p, now) {
  await store.updateQuota(p.id, q => {
    roll(q, now); const L = limits(p.quota, q);
    if (q.dayUsed >= L.day) throw new MarketError('quota', '오늘 사용할 수 있는 호출을 모두 썼습니다. 한도가 초기화된 뒤 다시 시도해 주세요.');
    if (q.monthUsed >= L.month) throw new MarketError('quota', '이번 달 사용할 수 있는 호출을 모두 썼습니다.');
    q.dayUsed++; q.monthUsed++; return q;
  });
}
// 응답 머리글의 잔여량이 우리 기록보다 적으면(다른 곳에서 같은 키 사용) 적은 쪽에 맞춘다
export async function observe(store, p, h, now, exhausted) {
  if (!exhausted && !Number.isFinite(h?.remaining)) return;
  await store.updateQuota(p.id, q => {
    roll(q, now);
    if (Number.isFinite(h?.remaining)) {
      const known = Number.isFinite(h.limit) ? h.limit : null;
      q.header = { day: q.day, remaining: h.remaining, at: now, ...(known != null ? { limit: known } : {}), ...(Number.isFinite(h.reset) ? { reset: h.reset } : {}) };
      const seen = Math.max(0, (known ?? p.quota.day) - h.remaining);
      if (seen > q.dayUsed) { q.monthUsed += seen - q.dayUsed; q.dayUsed = seen; }
    }
    if (exhausted) q.dayUsed = Math.max(q.dayUsed, limits(p.quota, q).day);
    return q;
  });
}
export function view(p, q, now) {
  q = roll(structuredClone(q), now); const L = limits(p.quota, q);
  const bar = (used, limit, reset) => ({ used, limit, left: Math.max(0, limit - used), reset, level: used >= limit ? 100 : used >= limit * .9 ? 90 : used >= limit * .7 ? 70 : 0 });
  return { day: bar(q.dayUsed, L.day, nextDay(now)), month: bar(q.monthUsed, L.month, nextMonth(now)), documented: p.quota, cap: q.cap || null, header: q.header?.day === q.day ? q.header : null };
}
