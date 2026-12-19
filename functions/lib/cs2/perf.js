// CONTENT STUDIO 2.0 사업 성과(v5.70). 콘텐츠 ID(utm_content=cs_<프로젝트 id>) → 기존 유입 기록(events.src)·상담(leads.src)·판매로 잇는다.
// 실제로 모인 값만 쓴다: 받을 수 없는 값은 null('연결 전'), 추정·보정 없음. 기존 contentStats(YouTube 공개·분석 API) 재사용.
export const tagOf = pid => `cs_${pid}`;
export const linkOf = (url, pid, source = 'youtube') => { const u = new URL(url); u.searchParams.set('utm_source', source); u.searchParams.set('utm_medium', 'content'); u.searchParams.set('utm_content', tagOf(pid)); return u.toString(); };
const has = (x, tag) => x?.src?.content === tag || x?.src?.campaign === tag;
// P: 프로젝트(cost.actualWon), stats: contentStats 문서, events·leads: 기간 내 기록. 상태 이름은 기존 leads 진행 상태
export function perfOf(P, { stats = null, events = [], leads = [] } = {}) {
  const tag = tagOf(P.id), cost = +P.cost?.actualWon || 0, ev = events.filter(e => has(e, tag)), ld = leads.filter(l => has(l, tag));
  const n = v => v == null ? null : +v;
  const out = { id: P.id, cost, views: n(stats?.views), retention: stats?.avgViewSec != null && P.secs ? Math.round(stats.avgViewSec / P.secs * 100) : null, clicks: ev.length ? ev.filter(e => e.t === 'visit').length : (events.length ? 0 : null),
    carViews: events.length ? ev.filter(e => e.t === 'car' || e.page === 'car').length : null, consults: leads.length ? ld.length : null, visits: leads.length ? ld.filter(l => l.type === 'visit' || l.kind === 'visit').length : null,
    contracts: leads.length ? ld.filter(l => ['contract', 'sold', 'delivered'].includes(l.status)).length : null };
  out.perConsult = out.consults ? Math.round(cost / out.consults) : null; out.perContract = out.contracts ? Math.round(cost / out.contracts) : null;
  return out;
}
