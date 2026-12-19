// AI 설정과 예산. 관리자(admin)와 고객(customer) 예산을 따로 센다. 날짜는 한국 기준
// 요청 전에 최대 비용을 예약(held)하고, 응답을 받으면 실제 비용으로 정산한다. 정산되지 않은 예약은 HOLD_MS 뒤 최대 비용으로 확정한다(보수적)
import { AiError } from './errors.js';

export const HOLD_MS = 5 * 60e3, IMG_TOK = 3000, BASE_TOK = 400;
// Claude 공식 단가(USD/100만 토큰, Anthropic 문서 2026-11 기준, Haiku는 10만 토큰 이하 요청 단가). 표에 있는 모델은 이 값을 쓰고, 없으면 관리자가 넣은 단가를 쓴다
// admin/js/ai-service.js의 MODELS와 같게 유지한다
export const PRICES = Object.freeze({ 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20], 'gpt-6.3-astra': [8, 40] }); // gpt-6.3-astra: OpenAI 공식 모델 문서 확인 2026-12-19(입력 $8, 출력 $40)
// 콘텐츠 기획(cs_ 작업)만 다른 모델로 돌릴 수 있다(v5.5). 공급자는 모델 이름으로 정한다
export const providerOfModel = (model, fallback) => /^gpt-/.test(model) ? 'openai' : /^claude-/.test(model) ? 'claude' : fallback;
export const forModel = (s, model) => Object.hasOwn(PRICES, model) ? { ...s, model, priceIn: PRICES[model][0], priceOut: PRICES[model][1] } : { ...s, model };
// 금액은 사업주 확정 전 임시값. 관리자 'AI 설정'에서 바꾼다. 단가·환율은 확인한 값을 직접 넣어야 하며 없으면 호출하지 않는다
export const DEFAULTS = Object.freeze({
  enabled: false, provider: 'claude', model: '', effort: '', priceIn: null, priceOut: null, usdKrw: null, fxAuto: false,
  admin: { day: 30, monthWon: 10000, userDay: 30 },
  customer: { enabled: false, model: '', day: 300, monthWon: 20000, sessionDay: 10, appCheck: false },
});
const n = (v, d, max) => Number.isFinite(+v) && v !== null && v !== '' && +v >= 0 ? Math.min(+v, max) : d;
const p = v => Number.isFinite(+v) && v !== null && v !== '' && +v > 0 ? +v : null;
export function normalize(raw = {}) {
  const r = raw || {}, a = { ...DEFAULTS.admin, ...(r.admin || {}) }, c = { ...DEFAULTS.customer, ...(r.customer || {}) };
  // 예전 설정(dailyLimit, monthlyWon)은 관리자 예산으로 읽는다
  if (!r.admin) { if (r.dailyLimit != null) a.day = r.dailyLimit; if (r.monthlyWon != null) a.monthWon = r.monthlyWon; }
  return {
    enabled: r.enabled === true, provider: typeof r.provider === 'string' && r.provider ? r.provider : DEFAULTS.provider,
    model: typeof r.model === 'string' ? r.model.trim().slice(0, 80) : '', effort: ['minimal', 'low', 'medium', 'high'].includes(r.effort) ? r.effort : '', csModel: typeof r.csModel === 'string' && Object.hasOwn(PRICES, r.csModel) ? r.csModel : '',
    priceIn: p(r.priceIn), priceOut: p(r.priceOut), usdKrw: p(r.usdKrw), fxAuto: r.fxAuto === true,
    admin: { day: n(a.day, 30, 10000), monthWon: n(a.monthWon, 10000, 1e7), userDay: n(a.userDay, 30, 10000) },
    customer: { enabled: c.enabled === true, model: typeof c.model === 'string' ? c.model.trim().slice(0, 80) : '', day: n(c.day, 300, 100000), monthWon: n(c.monthWon, 20000, 1e7), sessionDay: n(c.sessionDay, 10, 50), appCheck: c.appCheck === true },
  };
}
export const priced = s => !!(s.priceIn && s.priceOut && s.usdKrw);
export const limitsOf = (s, budget) => budget === 'admin' ? { day: s.admin.day, monthWon: s.admin.monthWon, per: s.admin.userDay } : { day: s.customer.day, monthWon: s.customer.monthWon, per: s.customer.sessionDay };

const won = x => Math.ceil(+(x * 100).toFixed(6)) / 100; // 원 단위 소수 둘째 자리 올림(부동소수 오차 제거)
export const costOf = (s, inTok, outTok) => won((inTok * s.priceIn + outTok * s.priceOut) / 1e6 * s.usdKrw);
// 최대 비용: 입력 토큰은 글자 수 이하라고 보고(한글 기준 보수적) 기본·이미지 몫을 더한다. 출력은 상한 전부
export const estimate = (s, chars, images, maxOut) => costOf(s, chars + BASE_TOK + images * IMG_TOK, maxOut);

export const kstDay = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10);
export function roll(q, now) {
  const d = kstDay(now), m = d.slice(0, 7);
  q.held ??= {}; q.who ??= {}; q.monthWon ??= 0; q.dayCount ??= 0;
  if (q.day !== d) { q.day = d; q.dayCount = 0; q.who = {}; }
  if (q.month !== m) { q.month = m; q.monthWon = 0; }
  for (const [id, h] of Object.entries(q.held)) if (now - h.at > HOLD_MS) { q.monthWon = won(q.monthWon + h.won); delete q.held[id]; }
  return q;
}
const heldSum = q => Object.values(q.held).reduce((a, h) => a + h.won, 0);

// ctx.guard(q, est): AI CENTER 긴급 중지·통합 월 한도(같은 트랜잭션에서 다른 예산도 읽어 확인, functions/lib/aicenter/gate.js). 막히면 { code, msg }
export async function reserve(store, budget, lim, { id, who, hash, est }, now) {
  await store.updateQuota(budget, (q, ctx) => {
    roll(q, now);
    const g = ctx?.guard?.(q, est); if (g) throw new AiError(g.code === 'stop' ? 'stopped' : 'quota', g.msg);
    if (Object.values(q.held).some(h => h.hash === hash && h.who === who)) throw new AiError('busy', '같은 요청을 처리하고 있습니다. 잠시 후 다시 확인해 주세요.');
    if (q.dayCount >= lim.day) throw new AiError('quota', '오늘 AI 사용 한도에 도달했습니다.');
    if (who && (q.who[who] || 0) >= lim.per) throw new AiError('quota', '오늘 사용할 수 있는 횟수를 모두 썼습니다.');
    if (q.monthWon + heldSum(q) + est > lim.monthWon) throw new AiError('quota', '이번 달 AI 비용 한도에 도달했습니다.');
    q.dayCount++; if (who) q.who[who] = (q.who[who] || 0) + 1; q.held[id] = { won: est, at: now, who: who || '', hash };
    return q;
  }, { guard: true });
}
// 실제 비용으로 정산. 예약이 이미 만료돼 최대 비용으로 확정됐다면 다시 더하지 않는다
export async function settle(store, budget, id, cost, now) {
  await store.updateQuota(budget, q => { roll(q, now); if (!q.held[id]) return q; delete q.held[id]; q.monthWon = won(q.monthWon + cost); return q; });
}
export function view(q, lim, now) {
  q = roll(structuredClone(q || {}), now); const held = won(heldSum(q));
  return { day: q.day, dayCount: q.dayCount, dayLimit: lim.day, monthWon: q.monthWon, held, monthLimit: lim.monthWon, perLimit: lim.per, level: Math.max(q.dayCount / (lim.day || 1), (q.monthWon + held) / (lim.monthWon || 1)) };
}
