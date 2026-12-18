// CONTENT STUDIO ANALYTICS(v4.77 PHASE 10) 순수 계산: 콘텐츠별 성과(contentStats) + 제작비 + PARTNERS 유입·상담(기존 events·leads의 src)을 합친다.
// 받지 못한 값은 null로 두고 화면은 '연결 전'으로 보여 준다. 여기서 숫자를 추정하지 않는다. PHASE 11(최적화)이 이 결과를 쓴다.
export const M = ['views', 'likes', 'comments', 'shares', 'saves', 'reach', 'watchMin', 'avgViewSec', 'subs'];
const add = (a, b) => a == null && b == null ? null : (a || 0) + (b || 0);

// 콘텐츠 출처 링크(utm_campaign=cs, utm_content=프로젝트ID)로 들어온 방문·차량 조회·상담 클릭·상담·가입
export function convOf(events = [], leads = [], members = []) {
  const out = new Map(), row = id => { if (!out.has(id)) out.set(id, { visit: new Set(), view: new Set(), click: new Set(), lead: 0, join: 0, by: {} }); return out.get(id); };
  const mine = s => s && s.campaign === 'cs' && s.content ? String(s.content) : '';
  for (const e of events) { const id = mine(e.src); if (!id) continue; const r = row(id); if (e.t === 'visit') { r.visit.add(e.sid); r.by[e.src.source] = (r.by[e.src.source] || 0) + 1; } else if (e.t === 'view') r.view.add(e.sid); else if (['tel', 'kakao', 'consult', 'ask', 'chat', 'lead'].includes(e.t)) r.click.add(e.sid); }
  for (const l of leads) { const id = mine(l.src); if (id) row(id).lead++; }
  for (const m of members) { const id = mine(m.src); if (id) row(id).join++; }
  return new Map([...out].map(([k, r]) => [k, { visit: r.visit.size, view: r.view.size, click: r.click.size, lead: r.lead, join: r.join, by: r.by }]));
}
// 게시한 콘텐츠 한 줄씩: 플랫폼 합계(받은 값만) + 비용 + 전환
export function rowsOf(projects = [], stats = [], conv = new Map()) {
  const by = new Map(); for (const s of stats) { if (!by.has(s.pid)) by.set(s.pid, []); by.get(s.pid).push(s); }
  return projects.filter(p => p.stage === 'published' || by.has(p.id)).map(p => {
    const S = by.get(p.id) || [], sum = Object.fromEntries(M.map(k => [k, k === 'avgViewSec' ? (S.find(s => s[k] != null)?.[k] ?? null) : S.reduce((a, s) => s[k] == null ? a : add(a, s[k]), null)]));
    const cost = +p.cost?.actualWon || 0, c = conv.get(p.id) || { visit: 0, view: 0, click: 0, lead: 0, join: 0 }, v = (p.plan?.boards || []).find(b => b.k === 'vert' || b.k === 'long'), h = v?.scenes?.[0];
    return { id: p.id, title: p.plan?.title || p.title || '', type: p.type || '', style: p.style || '', cat: p.cat || '', cost, ...sum, ...c, platforms: Object.fromEntries(S.map(s => [s.platform, s])), manual: S.some(s => s.src === 'manual'),
      len: v ? v.scenes.reduce((a, x) => a + (+x.dur || 0), 0) : 0, hook: h ? String(h.sub || h.say || '').slice(0, 40) : '', hookQ: h ? /[?？]/.test(`${h.sub}${h.say}`) : false, hookN: h ? /\d/.test(`${h.sub}${h.say}`) : false,
      at: Math.max(0, ...S.map(s => +new Date(s.at?.seconds ? s.at.seconds * 1000 : s.at || 0))), wonPerView: sum.views > 0 && cost > 0 ? cost / sum.views : null };
  });
}
export function totals(R) {
  const t = { n: R.length, measured: R.filter(r => r.views != null).length, cost: R.reduce((a, r) => a + r.cost, 0), visit: 0, view: 0, click: 0, lead: 0, join: 0 };
  for (const k of M) t[k] = k === 'avgViewSec' ? null : R.reduce((a, r) => r[k] == null ? a : add(a, r[k]), null);
  for (const r of R) for (const k of ['visit', 'view', 'click', 'lead', 'join']) t[k] += r[k] || 0;
  t.wonPerView = t.views > 0 && t.cost > 0 ? t.cost / t.views : null; t.leadRate = t.visit > 0 ? t.lead / t.visit : null;
  return t;
}
// 주제·스타일·플랫폼별 묶음. 조회수를 받은 콘텐츠만 평균에 넣는다(n: 전체, m: 측정된 수)
export function groups(R, key) {
  const g = new Map();
  for (const r of R) for (const k of [].concat(typeof key === 'function' ? key(r) : r[key] || '기타')) { if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  return [...g].map(([k, L]) => { const W = L.filter(r => r.views != null), views = W.reduce((a, r) => a + r.views, 0), cost = W.reduce((a, r) => a + r.cost, 0);
    return { k, n: L.length, m: W.length, views: W.length ? views : null, avg: W.length ? Math.round(views / W.length) : null, cost: L.reduce((a, r) => a + r.cost, 0), per1000: W.length && cost > 0 ? Math.round(views / cost * 1000) : null, lead: L.reduce((a, r) => a + (r.lead || 0), 0), visit: L.reduce((a, r) => a + (r.visit || 0), 0) }; })
    .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
}
export const byPlatform = stats => groups(stats.map(s => ({ ...s, cost: 0, plat: s.platform })), 'plat');
// 최근 7일 조회수 증가(일별 기록이 2개 이상일 때만)
export function growth(stats, days = 7) {
  let d = null; const cut = new Date(Date.now() + 9 * 3600e3 - days * 864e5).toISOString().slice(0, 10);
  for (const s of stats) { const H = s.hist || []; if (H.length < 2) continue; const base = [...H].reverse().find(h => h.d <= cut) || H[0], last = H[H.length - 1]; if (last.d !== base.d) d = (d || 0) + Math.max(0, last.views - base.views); }
  return d;
}
