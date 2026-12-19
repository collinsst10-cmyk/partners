// AI CENTER 예산 게이트(v5.30). 세 예산(관리자 aiQuota/admin, 고객 aiQuota/customer, CONTENT STUDIO contentLedger)을 합쳐 본다.
// 각 예산의 예약 트랜잭션 안에서 이 함수로 '긴급 중지'와 '통합 월 한도'를 함께 확인한다 → 동시 호출에도 합계가 한도를 넘지 않는다.
// 통합 한도가 비어 있으면(기본) 기존 예산만 적용된다.
import { roll, HOLD_MS } from '../ai/budget.js';

export const ymOf = t => new Date(t + 9 * 36e5).toISOString().slice(0, 7);
export const ledgerMonthId = t => `m${ymOf(t).replace('-', '')}`;
export const ledgerDayId = t => `d${new Date(t + 9 * 36e5).toISOString().slice(0, 10).replace(/-/g, '')}`;
// aiQuota 문서의 이번 달 사용액 + 아직 정산 안 된 예약(만료된 예약은 roll이 최대 비용으로 확정)
export function quotaMonth(q, now) {
  if (!q) return 0; const x = roll(structuredClone(q), now);
  return x.monthWon + Object.values(x.held).reduce((a, h) => a + (now - h.at <= HOLD_MS ? h.won : 0), 0);
}
// 합계: parts = { admin, customer, content }(원)
export function totals({ admin, customer, ledger }, now) {
  const a = quotaMonth(admin, now), c = quotaMonth(customer, now), s = +ledger?.won || 0;
  return { admin: a, customer: c, content: s, all: a + c + s };
}
// 예약 전에 확인. 통과하면 null, 막히면 { code, msg }
export function check(center, sums, est) {
  if (center?.stop === true) return { code: 'stop', msg: 'AI 긴급 중지 중입니다. AI CENTER에서 해제할 수 있습니다.' };
  const cap = +center?.totalMonthWon || 0;
  if (cap > 0 && sums.all + est > cap) return { code: 'total', msg: '이번 달 AI 통합 한도에 도달했습니다.' };
  return null;
}
// 월말 예상 지출: 이번 달 하루 평균 × 그 달 일수(1일 차는 표본이 적어 표시만, 판단에 쓰지 않음)
export function projection(spent, now) {
  const d = new Date(now + 9 * 36e5), day = d.getUTCDate(), days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return { day, days, est: Math.round(spent / day * days), thin: day < 3 };
}
// 알림 단계: 넘은 가장 높은 단계(50·80·100), 한도 없으면 0
export const level = (spent, cap, steps = [50, 80, 100]) => cap > 0 ? steps.filter(p => spent >= cap * p / 100).pop() || 0 : 0;
// 이상 지출: 오늘 사용액이 지난 7일(오늘 제외) 하루 평균의 3배 이상이고 1,000원 이상. 지난 기록이 3일 미만이면 판단하지 않음
export function anomaly(days, today) {
  const past = days.filter(d => d.day !== today.day).slice(-7), t = +today.won || 0;
  if (past.length < 3) return null;
  const avg = past.reduce((a, d) => a + (+d.won || 0), 0) / past.length;
  return t >= 1000 && t >= avg * 3 ? { today: t, avg: Math.round(avg) } : null;
}
