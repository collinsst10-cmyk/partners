// CONTENT STUDIO 3.0 PERFORMANCE LEARNING(v5.140, PHASE 14). 실제로 모인 성과만 제작 조합별로 묶는다.
// 기준: 시리즈·제작 등급·사용 모델·성우·영상 길이·Hook 유형·편집 스타일·게시 채널. 묶음마다 표본 수를 보이고 3편 미만은 '표본 부족'.
// 인과를 말하지 않는다: '이 조합의 평균이 이렇다'만. 매출 금액은 다루지 않는다(상담·방문 예약 수와 제작비만).
export const DIMS = { series: '시리즈', tier: '제작 등급', model: '사용 모델', voice: '성우', len: '영상 길이', hook: 'Hook 유형', style: '편집 스타일', channel: '게시 채널' };
export const MIN_N = 3;
const lenOf = s => !s ? null : s < 20 ? '20초 미만' : s < 45 ? '20~45초' : s < 90 ? '45~90초' : '90초 이상';
// 프로젝트 → 묶음 값. 모델은 채택된 장면 중 가장 많이 쓴 것
export function tagsOf(P) {
  const st = P.studio || {}, m = {}; for (const s of st.scenes || []) if (s.take && s.model) m[s.model] = (m[s.model] || 0) + (+s.secs || 0);
  return { series: st.series || P.series || null, tier: st.tier || null, model: Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || null, voice: st.voice?.model || null,
    len: lenOf(+P.motion?.dur || +P.secs || 0), hook: st.hookType || null, style: st.brief?.style || P.plan?.style || null, channel: P.publish?.channel || P.publish?.ch || null };
}
// rows: [{ P, stats(contentStats), perf(perfOf 결과) }]. 숫자 지표: 조회·시청 유지율·구독 증가·반응·홈페이지 유입·매물 조회·상담·방문 예약·제작비
export function learn(rows = []) {
  const M = { views: r => r.stats?.views, retention: r => r.perf?.retention, subs: r => r.stats?.subs, likes: r => r.stats?.likes, shares: r => r.stats?.shares, saves: r => r.stats?.saves, comments: r => r.stats?.comments,
    clicks: r => r.perf?.clicks, carViews: r => r.perf?.carViews, consults: r => r.perf?.consults, visits: r => r.perf?.visits, cost: r => r.perf?.cost };
  const out = {};
  for (const d of Object.keys(DIMS)) {
    const G = {};
    for (const r of rows) { const v = tagsOf(r.P)[d]; if (v == null) continue; (G[v] ||= []).push(r); }
    out[d] = Object.entries(G).map(([v, L]) => {
      const agg = Object.fromEntries(Object.entries(M).map(([k, f]) => { const xs = L.map(f).filter(x => x != null && Number.isFinite(+x)).map(Number); return [k, xs.length ? { avg: Math.round(xs.reduce((a, b) => a + b, 0) / xs.length), n: xs.length } : null]; }));
      const c = agg.consults?.avg ? Math.round((agg.cost?.avg || 0) / agg.consults.avg) : null;
      return { v, n: L.length, enough: L.length >= MIN_N, agg, perConsult: c };
    }).sort((a, b) => b.n - a.n);
  }
  return out;
}
// 다음 기획 추천: 표본이 충분한 묶음 중 상담 → 시청 유지율 → 조회 순으로 높은 값. 표본 부족이면 추천하지 않는다(이유 표시)
export function suggest(L) {
  const pick = (d, k) => (L[d] || []).filter(g => g.enough && g.agg[k]?.n >= MIN_N).sort((a, b) => b.agg[k].avg - a.agg[k].avg)[0] || null;
  return Object.keys(DIMS).map(d => { const g = pick(d, 'consults') || pick(d, 'retention') || pick(d, 'views'); return g ? { dim: d, label: DIMS[d], v: g.v, n: g.n, by: g.agg.consults?.n >= MIN_N ? '상담' : g.agg.retention?.n >= MIN_N ? '시청 유지율' : '조회수' } : { dim: d, label: DIMS[d], v: null, why: `표본 부족(묶음마다 ${MIN_N}편 이상 필요)` }; });
}
