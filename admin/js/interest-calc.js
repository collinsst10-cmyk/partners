// 차량별 관심도 계산(화면과 분리해 시험할 수 있게 둔다)
import { toMs } from '../../js/core/util.js';

export const DAY = 864e5;
// 판단 기준. 표본이 적으면 진단과 배지를 내지 않는다
export const RULE = { minView: 20, rising: 3, steady: 3, lowView: 10, lowDays: 14, idleWish: 5, weakWish: 0.03 };

// 조회·관심 기록을 차량별로 모은다. 관심은 기기(vid, 예전 기록은 세션)별 마지막 상태로 현재 인원을 계산하고,
// 해제 없이 다시 등록한 중복 기록은 한 번만 센다
export function aggregate(events, now = Date.now()) {
  const M = new Map(), get = id => M.get(id) || M.set(id, { views: [], adds: [], on: new Map() }).get(id);
  for (const e of [...events].sort((a, b) => toMs(a.at) - toMs(b.at))) {
    if (!e.v) continue; const r = get(e.v), t = toMs(e.at), who = e.vid || e.sid;
    if (e.t === 'view') r.views.push(t);
    else if (e.t === 'wish') { if (!r.on.get(who)) { r.on.set(who, true); r.adds.push(t); } }
    else if (e.t === 'unwish') r.on.set(who, false);
  }
  const out = new Map();
  for (const [id, r] of M) {
    const since = d => t => now - t < d * DAY, wk = i => r.adds.filter(t => now - t >= i * 7 * DAY && now - t < (i + 1) * 7 * DAY).length;
    out.set(id, { views: r.views, adds: r.adds, view: r.views.length, view7: r.views.filter(since(7)).length, view30: r.views.filter(since(30)).length,
      now: [...r.on.values()].filter(Boolean).length, wk: [wk(0), wk(1), wk(2)] });
  }
  return out;
}
// 공개 배지 판정. 관심 증가: 최근 7일 신규 관심이 기준 이상이고 그 전 7일의 2배 이상. 꾸준한 관심: 3주 연속 신규 관심이 있고 현재 인원이 기준 이상
export const hotOf = s => !s ? '' : s.wk[0] >= RULE.rising && s.wk[0] >= 2 * s.wk[1] ? 'rising' : s.wk.every(n => n > 0) && s.now >= RULE.steady ? 'steady' : '';
