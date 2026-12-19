// PC HOME 운영 대시보드(v5.150) 계산. 서버가 만든 homeStats/summary(일별 묶음)만 받아 기간별 숫자를 고른다(화면·저장 없음 → node로 시험).
// 원칙: 수집 시작(since) 전 날짜는 null(산출 불가), 비교는 앞 기간이 모두 수집된 경우만. 0과 '자료 없음'을 구분한다.
export const DAY = 864e5, KST = 9 * 3600e3;
export const RANGES = [7, 30, 90];
export const kday = ms => new Date(ms + KST).toISOString().slice(0, 10);
export const khour = ms => new Date(ms + KST).getUTCHours();
const ds = d => Date.parse(d + 'T00:00:00+09:00');
export const addDay = (d, n) => kday(ds(d) + n * DAY + 3600e3);
export const span = (end, n) => Array.from({ length: n }, (_, i) => addDay(end, i - n + 1));
export const delta = (a, b) => a == null || b == null ? null : b === 0 ? (a === 0 ? 0 : null) : Math.round(100 * (a - b) / b);
const sumOf = (sum, days, f) => days.reduce((a, d) => a + (f(sum.days?.[d]) || 0), 0);

// 기간: 오늘 포함 n일. 앞 기간 = 바로 앞 n일. since 이전이 섞이면 partial / 앞 기간이 since 이전이면 prev 없음
export function period(sum, n, today) {
  const days = span(today, n), prevDays = span(addDay(today, -n), n), since = sum?.since || null;
  return { n, days, prevDays, since, partial: !since || days[0] < since, prevOk: !!since && prevDays[0] >= since };
}

/* ROW 01: 오늘의 방문자, 어제 같은 시각까지와 비교(마지막 집계 시각 기준) */
export function todayVisit(sum, today) {
  if (!sum?.at || !sum.days) return null;
  const t = sum.days[today], y = sum.days[addDay(today, -1)], h = kday(sum.at) === today ? khour(sum.at) : 23;
  const n = t?.uv || 0, yn = y && sum.since && sum.since <= addDay(today, -1) ? y.hn.slice(0, h + 1).reduce((a, b) => a + b, 0) : null;
  return { n, y: yn, change: yn == null ? null : n - yn, h };
}

/* ROW 03 WEBSITE */
export function web(sum, n, today) {
  const P = period(sum, n, today), U = sum?.uniq?.day === today ? sum.uniq['w' + n] : null;
  const line = P.days.map(d => ({ d, v: P.since && d >= P.since ? (sum.days?.[d]?.uv ?? 0) : null }));
  const tot = days => ({ views: sumOf(sum, days, x => x?.views), wish: sumOf(sum, days, x => x?.wish), consult: sumOf(sum, days, x => x?.consult) });
  const cur = tot(P.days), prev = P.prevOk ? tot(P.prevDays) : null;
  const uv = U ? U.uv : sumOf(sum, P.days, x => x?.uv), puv = P.prevOk ? (U ? U.puv : sumOf(sum, P.prevDays, x => x?.uv)) : null;
  return { P, line, uv, puv, change: delta(uv, puv), nv: U?.nv ?? null, rv: U?.rv ?? null, ...cur,
    d: prev ? { views: delta(cur.views, prev.views), wish: delta(cur.wish, prev.wish), consult: delta(cur.consult, prev.consult) } : {} };
}

/* ROW 03 SOCIAL: snsDays 스냅숏. 구독·팔로워 증감 = 기간 끝 값 - 기간 시작 전날 값(둘 다 있을 때만). 조회 추이 = 총 조회수의 하루 차이 */
export function sns(sum, slot, n, today) {
  const S = sum?.sns?.[slot], P = period(sum, n, today), get = d => S?.days?.[d] || null;
  if (!S) return { P, has: false };
  const all = [addDay(P.days[0], -1), ...P.days], snaps = all.map(get);
  const has = snaps.some(Boolean), last = [...P.days].reverse().map(get).find(x => x?.f != null);
  const base = get(addDay(P.days[0], -1)), pbase = get(addDay(P.prevDays[0], -1));
  const fd = last && base?.f != null ? last.f - base.f : null;
  const line = P.days.map((d, i) => { const a = snaps[i], b = snaps[i + 1]; return { d, v: S.platform === 'instagram' || slot.startsWith('instagram') ? (b?.r ?? null) : (a?.v != null && b?.v != null ? Math.max(0, b.v - a.v) : null) }; });
  const total = (f, days) => { const v = days.map(get).map(x => x?.[f]); return v.every(x => x == null) ? null : v.reduce((a, b) => a + (b || 0), 0); };
  const site = sumOf(sum, P.days, x => x?.src?.[slot.split('_')[0]]), psite = P.prevOk ? sumOf(sum, P.prevDays, x => x?.src?.[slot.split('_')[0]]) : null;
  const views = line.every(x => x.v == null) ? null : line.reduce((a, x) => a + (x.v || 0), 0);
  const pv = pbase?.v != null && base?.v != null ? base.v - pbase.v : null;
  return { P, has, followers: last?.f ?? null, fd, line, views, viewsChange: delta(views, pv), watch: total('w', P.days), reach: total('r', P.days), eng: total('e', P.days), site, siteChange: delta(site, psite), recent: S.recent || [] };
}

/* ROW 04 고객 관심 */
export const MODELS = ['Model Y', 'Model 3', 'Model X', 'Model S', '기타'];
const modelOf = v => { const m = String(v?.model || ''); return MODELS.slice(0, 4).find(x => m.replace(/\s+/g, '').toLowerCase() === x.replace(/\s+/g, '').toLowerCase()) || '기타'; };
export function carTotals(sum, days) {
  const M = {};
  for (const d of days) for (const [id, [v, w]] of Object.entries(sum?.days?.[d]?.cars || {})) { const r = M[id] ||= { id, views: 0, wish: 0 }; r.views += v; r.wish += w; }
  return M;
}
// vs: 관리 화면이 이미 받은 차량 목록. 시험 차량·삭제 차량은 뺀다. 판매 완료 차량도 TOP 5에는 넣지 않는다(관심 모델 집계에는 포함)
export function interest(sum, n, today, vs, by = 'wish') {
  const P = period(sum, n, today), M = carTotals(sum, P.days), V = new Map(vs.filter(v => !v.isTest && !v.deletedAt).map(v => [v.id, v]));
  const rows = Object.values(M).filter(r => V.has(r.id)).map(r => ({ ...r, v: V.get(r.id) }));
  const top = rows.filter(r => r.v.status !== 'sold' && r.views + r.wish > 0).sort((a, b) => b.views - a.views || b.wish - a.wish).slice(0, 5);
  const cnt = Object.fromEntries(MODELS.map(m => [m, 0]));
  for (const r of rows) cnt[modelOf(r.v)] += r[by === 'views' ? 'views' : 'wish'];
  const tot = Object.values(cnt).reduce((a, b) => a + b, 0);
  return { P, top, models: MODELS.map(m => ({ k: m, n: cnt[m], pct: tot ? Math.round(100 * cnt[m] / tot) : 0 })), total: tot };
}
// 유입 경로: 하루 첫 방문 기준 기기 수. 직접·미확인과 기타 사이트는 한 줄(나눠서 툴팁에)
export const INFLOW = [['youtube', 'YouTube'], ['instagram', 'Instagram'], ['naver', '네이버'], ['google', '구글'], ['kakao', '카카오톡'], ['rest', '직접 방문·기타']];
export function inflow(sum, n, today) {
  const P = period(sum, n, today), c = {};
  for (const d of P.days) for (const [k, v] of Object.entries(sum?.days?.[d]?.src || {})) c[k] = (c[k] || 0) + v;
  const rest = (c.direct || 0) + (c.other || 0), rows = INFLOW.map(([k, label]) => ({ k, label, n: k === 'rest' ? rest : c[k] || 0, ...(k === 'rest' ? { direct: c.direct || 0, other: c.other || 0 } : {}) }));
  const tot = rows.reduce((a, r) => a + r.n, 0);
  return { P, rows: rows.map(r => ({ ...r, pct: tot ? Math.round(100 * r.n / tot) : 0 })), total: tot };
}
// 사업용 채널 자리(개발자 시험 계정 instagram_test는 HOME에 넣지 않는다): [자리, 탭 키, 이름]
export const SLOTS_UI = [['youtube_main', 'youtube', 'YouTube'], ['instagram_main', 'instagram', 'Instagram']];
