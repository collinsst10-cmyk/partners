// PARTNERS INSIGHT 계산(화면과 분리해 시험한다). 통계·규칙만 쓰고 AI·외부 호출은 하지 않는다.
// 입력 D = { ev: 이용 기록(at=ms, 관리자·미리보기 제외된 채 수집됨), leads: 접수(실제 저장 성공분), vs: 차량, fin?: 판매 금액(대표만) }
import { toMs } from '../../js/core/util.js';
import { DW_KEYS } from '../../js/core/model.js';

export const DAY = 864e5, KST = 9 * 3600e3;
export const dayStart = ms => Math.floor((ms + KST) / DAY) * DAY - KST;
export const kday = ms => new Date(ms + KST).toISOString().slice(0, 10);
const fromDay = s => Date.parse(s + 'T00:00:00+09:00');
export const MIN = { sessions: 30, car: 20, section: 30, demand: 20, price: 3 }; // 이보다 적으면 판단하지 않는다

/* ---------- 기간: 한국 시간 하루 경계. 비교 기간은 바로 앞의 같은 길이(오늘은 어제 같은 시각까지) ---------- */
export const PERIODS = [['1', '오늘'], ['7', '7일'], ['30', '30일'], ['all', '전체'], ['custom', '기간']];
export function period(key, now, first, custom) {
  const today = dayStart(now);
  let start, end = now;
  if (key === 'custom' && custom?.from && custom?.to) { start = fromDay(custom.from); end = Math.min(now, fromDay(custom.to) + DAY - 1); }
  else if (key === 'all') start = dayStart(first || now);
  else start = today - ((+key || 7) - 1) * DAY;
  if (!(end >= start)) end = start + DAY - 1;
  const days = Math.round((dayStart(end) - start) / DAY) + 1;
  const prev = key === 'all' ? null : { start: start - days * DAY, end: end - days * DAY };
  return { key, start, end, days, prev: prev && first && prev.end >= first ? prev : null };
}
const inP = (t, p) => !!p && t >= p.start && t <= p.end;
const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : null;
export const delta = (a, b) => a == null || b == null || !b ? null : Math.round(100 * (a - b) / b);

/* ---------- 분류 기준(한 곳에서만 정한다) ---------- */
const who = e => e.vid || e.sid;
// 구매 행동 버튼(상담·방문예약·바로 구매·전화·카카오톡·채팅·신청서 열기). 클릭은 관심의 표시일 뿐 신청·계약이 아니다
export const isCta = e => ['tel', 'kakao', 'consult', 'chat', 'form'].includes(e.t)
  // 외부 조회에서 돌아와 구매 계획 창이 다시 열린 것(purchase_plan_resume)은 고객이 누른 버튼이 아니라 세지 않는다
  || e.t === 'cta' && /^(car:(consult|visit|buy|deposit)|purchase_(?!plan_resume))/.test(e.page || '');
export const ctaKind = e => e.t === 'tel' ? 'tel' : e.t === 'kakao' ? 'kakao' : /visit/.test(e.page || '') ? 'visit' : /buy|deposit|slider/.test(e.page || '') ? 'direct' : 'consult';
export const leadKind = l => l.type === 'visit' ? 'visit' : l.type === 'want' ? 'want' : l.type === 'sell' ? 'sell' : l.detail?.kind === '구매 의사' ? 'direct' : 'consult';
const realLead = l => !l.isTest && l.type !== 'sell';
const leadAt = l => toMs(l.createdAt);
const won = l => ['contract', 'done'].includes(l.status);
// 유입 채널: UTM 우선, 없으면 이전 사이트 주소. 카카오톡 인앱처럼 주소가 안 넘어오면 '직접·미확인'
export const CHANNELS = ['카카오톡', '문자', '유튜브', '검색', '광고', 'SNS', '지인 추천', '기타 사이트', '직접·미확인'];
export function channel(src) {
  const s = String(src?.source || '').toLowerCase(), m = String(src?.medium || '').toLowerCase(), r = String(src?.ref || '').toLowerCase();
  if (s === 'referral' && m === 'member') return '지인 추천';
  if (/cpc|ppc|paid|^ads?$|display|banner/.test(m)) return '광고';
  const x = s || r;
  if (!x) return '직접·미확인';
  if (/kakao|kko\.to/.test(x)) return '카카오톡';
  if (/^(sms|lms|mms|문자|text)$/.test(s) || m === 'sms') return '문자';
  if (/youtu/.test(x)) return '유튜브';
  if (/naver|google|daum|bing|zum|yahoo/.test(x)) return '검색';
  if (/instagram|facebook|threads|tiktok|blog|band/.test(x)) return 'SNS';
  return '기타 사이트';
}

/* ---------- 세션: 기록을 세션별로 한 번 묶어 여러 화면이 같이 쓴다 ---------- */
export function sessions(ev, p) {
  const S = new Map();
  for (const e of ev) {
    if (!inP(e.at, p) || !e.sid) continue;
    let s = S.get(e.sid);
    if (!s) S.set(e.sid, s = { sid: e.sid, who: who(e), at: e.at, end: e.at, src: e.src, dev: e.dev, view: 0, cta: 0, lead: 0, cars: new Set() });
    if (e.at < s.at) { s.at = e.at; s.src = e.src || s.src; }
    if (e.at > s.end) s.end = e.at;
    if (e.t === 'view') { s.view++; if (e.v) s.cars.add(e.v); }
    if (isCta(e)) s.cta++;
    if (e.t === 'lead') s.lead++;
  }
  return [...S.values()];
}

/* ---------- 01 종합 현황 ---------- */
function counts(D, p) {
  const E = D.ev.filter(e => inP(e.at, p)), L = D.leads.filter(l => realLead(l) && inP(leadAt(l), p));
  const wish = new Set(E.filter(e => e.t === 'wish' && e.v).map(e => who(e) + e.v));
  return {
    visitors: new Set(E.map(who).filter(Boolean)).size, views: E.filter(e => e.t === 'view').length, wishes: wish.size,
    consults: L.filter(l => l.type === 'buy').length, visits: L.filter(l => l.type === 'visit').length,
    deals: D.vs.filter(v => !v.isTest && ['contract', 'sold'].includes(v.status) && inP(toMs(v.statusAt), p)).length,
  };
}
export const KPI = [['visitors', '방문자', 'ev'], ['views', '매물 조회', 'ev'], ['wishes', '관심 등록', 'ev'], ['consults', '상담 신청', 'lead'], ['visits', '방문 예약', 'lead'], ['deals', '계약·판매', 'car']];
export function overview(D, p) {
  const c = counts(D, p), b = p.prev ? counts(D, p.prev) : null;
  return KPI.map(([k, label, src]) => ({ k, label, src, n: c[k], prev: b ? b[k] : null, change: b ? delta(c[k], b[k]) : null }));
}
// 방문자 추이: 오늘은 시간대별, 62일까지 일별, 그 이상은 주별. 비교 기간도 같은 칸으로
export function trend(D, p) {
  const step = p.days === 1 ? 3600e3 : p.days <= 62 ? DAY : 7 * DAY;
  const n = Math.max(1, Math.ceil((p.days === 1 ? DAY : p.days * DAY) / step));
  const fill = (q, off) => { const B = Array.from({ length: n }, () => new Set()); if (!q) return null;
    for (const e of D.ev) if (inP(e.at, q) && who(e)) B[Math.floor((e.at - q.start) / step)]?.add(who(e));
    return B.map(s => s.size).slice(0, off); };
  const upto = Math.min(n, Math.floor((p.end - p.start) / step) + 1);
  return { step, cur: fill(p, upto), prev: fill(p.prev, n), labels: [p.start, p.start + (n - 1) * step] };
}
// 구매 전환 퍼널. 방문~버튼 클릭은 세션, 신청 이후는 실제 저장된 접수(같은 기간 웹 접수와 그 진행 상태)
export function funnel(D, p, S = sessions(D.ev, p)) {
  const L = D.leads.filter(l => realLead(l) && l.origin === 'web' && inP(leadAt(l), p));
  const steps = [['방문', S.length], ['상세 조회', S.filter(s => s.view).length], ['구매 버튼 클릭', S.filter(s => s.cta).length],
    ['신청 완료', L.length], ['계약', L.filter(won).length], ['출고', L.filter(l => l.status === 'done' && l.type !== 'visit').length]];
  // 앞 단계보다 많으면(추적 꺼진 기기·전화 접수 등 다른 경로) 비율을 내지 않는다
  const ok = i => i && steps[i - 1][1] && steps[i][1] <= steps[i - 1][1];
  return steps.map(([label, n], i) => ({ label, n, rate: ok(i) ? pct(n, steps[i - 1][1]) : null, drop: ok(i) ? Math.round(100 - pct(n, steps[i - 1][1])) : null }));
}
// 차량별 반응: 조회(기기·차량 24시간 1회), 재조회(같은 기기가 다른 날 다시 본 차), 관심, 상담·예약·구매 신청
export function carStats(D, p) {
  const M = new Map(), get = id => M.get(id) || M.set(id, { id, views: 0, viewers: new Map(), wishes: new Set(), consult: 0, visit: 0, direct: 0, cta: 0 }).get(id);
  for (const e of D.ev) {
    if (!e.v || !inP(e.at, p)) continue;
    if (e.t === 'view') { const r = get(e.v); r.views++; const w = who(e); if (w) { const d = r.viewers.get(w) || new Set(); d.add(kday(e.at)); r.viewers.set(w, d); } }
    else if (e.t === 'wish') get(e.v).wishes.add(who(e));
    else if (isCta(e)) get(e.v).cta++;
  }
  for (const l of D.leads) if (realLead(l) && l.vehicleId && inP(leadAt(l), p)) { const k = leadKind(l); if (k in { consult: 1, visit: 1, direct: 1 }) get(l.vehicleId)[k]++; }
  const V = new Map(D.vs.map(v => [v.id, v]));
  return [...M.values()].filter(r => V.has(r.id)).map(r => {
    const v = V.get(r.id), viewers = r.viewers.size, leads = r.consult + r.visit + r.direct;
    return { v, id: r.id, views: r.views, viewers, reviews: [...r.viewers.values()].filter(d => d.size > 1).length, wishes: r.wishes.size,
      consult: r.consult, visit: r.visit, direct: r.direct, leads, cta: r.cta, rate: viewers >= MIN.car ? pct(leads, viewers) : null,
      age: toMs(v.createdAt) ? Math.floor((D.now - toMs(v.createdAt)) / DAY) : null };
  });
}
const inStock = v => !v.isTest && !v.deletedAt && ['available', 'contract'].includes(v.status);
export function stockRows(D, p) {
  const R = new Map(carStats(D, p).map(r => [r.id, r]));
  return D.vs.filter(inStock).map(v => R.get(v.id) || { v, id: v.id, views: 0, viewers: 0, reviews: 0, wishes: 0, consult: 0, visit: 0, direct: 0, leads: 0, cta: 0, rate: null,
    age: toMs(v.createdAt) ? Math.floor((D.now - toMs(v.createdAt)) / DAY) : null });
}
export const popular = (D, p) => carStats(D, p).filter(r => r.views || r.wishes || r.leads)
  .sort((a, b) => b.leads * 10 + b.wishes * 3 + b.views - (a.leads * 10 + a.wishes * 3 + a.views)).slice(0, 5);

/* ---------- 02 고객 분석(자체 기록) ---------- */
export function customers(D, p, S = sessions(D.ev, p)) {
  const firstSeen = new Map();
  for (const e of D.ev) { const w = e.vid; if (w && (!firstSeen.has(w) || e.at < firstSeen.get(w))) firstSeen.set(w, e.at); }
  const devices = new Set(S.map(s => s.who).filter(Boolean));
  const known = [...devices].filter(w => firstSeen.has(w)), back = known.filter(w => firstSeen.get(w) < p.start).length;
  const hours = Array(24).fill(0); for (const s of S) hours[new Date(s.at + KST).getUTCHours()]++;
  const dev = [['휴대폰', S.filter(s => s.dev === 'm').length], ['PC', S.filter(s => s.dev === 'pc').length]];
  const ch = new Map(CHANNELS.map(c => [c, 0])); for (const s of S) ch.set(channel(s.src), ch.get(channel(s.src)) + 1);
  // 상담으로 이어진 방문(같은 세션 번호로 저장된 웹 접수). 이름·연락처는 쓰지 않고 세션 번호로만 잇는다
  const leadSid = new Set(D.leads.filter(l => realLead(l) && l.sid && inP(leadAt(l), p)).map(l => l.sid));
  const repeat = S.filter(s => s.cars.size).length ? (() => { const C = carStats(D, p); return { cars: C.filter(r => r.reviews).sort((a, b) => b.reviews - a.reviews).slice(0, 3), viewers: C.reduce((a, r) => a + r.reviews, 0) }; })() : { cars: [], viewers: 0 };
  return { sessions: S.length, devices: devices.size, fresh: known.length - back, back, unknown: devices.size - known.length,
    hours, dev, channels: [...ch].filter(([, n]) => n), linked: S.filter(s => leadSid.has(s.sid)).length, repeat,
    multi: [...S.reduce((m, s) => m.set(s.who, (m.get(s.who) || 0) + 1), new Map()).values()].filter(n => n > 1).length };
}
// 차량 상세 섹션: 진입(세션당 1회 'sec'), 체류·이탈('sec' page 'dw.<초.초…>', n=마지막 섹션 번호, 상세 한 번에 1건)
export function sectionStats(D, p) {
  const R = DW_KEYS.map(k => ({ k, enter: 0, dwell: 0, dwN: 0, exit: 0 }));
  const views = new Set(D.ev.filter(e => e.t === 'view' && inP(e.at, p)).map(e => e.sid + e.v));
  R[0].enter = views.size; let dws = 0;
  for (const e of D.ev) {
    if (e.t !== 'sec' || !inP(e.at, p)) continue;
    const pg = e.page || '';
    if (pg.startsWith('dw.')) {
      dws++; pg.slice(3).split('.').forEach((x, i) => { const s = +x; if (R[i] && s > 0) { R[i].dwell += s; R[i].dwN++; } });
      if (R[e.n - 1]) R[e.n - 1].exit++;
    } else { const r = R.find(x => 'car:' + x.k === pg); if (r && r.k !== 'first') r.enter++; }
  }
  return { rows: R.map(r => ({ ...r, avg: r.dwN ? Math.round(r.dwell / r.dwN) : null, exitRate: dws >= MIN.section ? pct(r.exit, dws) : null })), dwells: dws, details: views.size };
}

/* ---------- 04 수요 분석 ---------- */
const band = p => !(p > 0) ? '' : p < 3000 ? '3천만 미만' : p < 4000 ? '3천만원대' : p < 5000 ? '4천만원대' : p < 6000 ? '5천만원대' : p < 8000 ? '6~7천만원대' : '8천만 이상';
export const BANDS = ['3천만 미만', '3천만원대', '4천만원대', '5천만원대', '6~7천만원대', '8천만 이상'];
const top = (m, n = 6) => [...m].filter(([k, c]) => k && c).sort((a, b) => b[1] - a[1]).slice(0, n);
const add = (m, k, n = 1) => k && m.set(k, (m.get(k) || 0) + n);
// 관심 점수: 조회 1, 관심 3, 상담·예약·구매 신청 10(차량 속성으로 묶는다). 검색·찾기·희망 매물은 고객이 직접 고른 조건
export function demand(D, p) {
  const V = new Map(D.vs.map(v => [v.id, v])), C = carStats(D, p);
  const by = { model: new Map(), trim: new Map(), year: new Map(), band: new Map(), color: new Map(), option: new Map() };
  for (const r of C) {
    const v = r.v, s = r.views + r.wishes * 3 + r.leads * 10; if (!s) continue;
    add(by.model, v.model, s); add(by.trim, [v.model?.replace('Model ', ''), trimShort(v.trim)].filter(Boolean).join(' '), s); add(by.year, v.year && String(v.year), s);
    add(by.band, band(v.price), s); add(by.color, v.extColor, s); if (v.tesla?.ap === 'fsd') add(by.option, 'FSD', s); else if (v.tesla?.ap === 'eap') add(by.option, 'EAP', s);
  }
  const E = D.ev.filter(e => inP(e.at, p));
  const search = E.filter(e => e.t === 'search'), empty = E.filter(e => e.t === 'empty'), finds = E.filter(e => e.t === 'find');
  const cond = q => [q?.model, q?.trim, q?.year && `${q.year}년`, q?.price && priceLabel(q.price)].filter(Boolean).join(' · ') || '조건 없음';
  const emptyTop = top(empty.reduce((m, e) => (add(m, cond(e.q)), m), new Map()), 5);
  const want = D.leads.filter(l => !l.isTest && l.type === 'want' && inP(leadAt(l), p));
  const stock = new Map(); for (const v of D.vs) if (inStock(v)) add(stock, v.model);
  // 보유 매물이 없는 수요: 검색 결과 없음·찾기 결과 0·희망 매물의 모델 중 현재 재고 0
  const asked = new Map();
  for (const e of [...empty, ...finds.filter(e => e.n === 0)]) add(asked, modelName(e.q?.model || e.c?.model));
  for (const l of want) add(asked, modelName(l.detail?.model || l.vehicleName));
  const unmet = top(asked).filter(([m]) => !stock.get(m));
  const filters = new Map(); for (const e of search) for (const k of ['model', 'trim', 'price', 'year', 'km']) if (e.q?.[k]) add(filters, FILTER[k]);
  // 기간별 변화: 모델별 조회 수를 기간을 4칸으로 나눠 본다
  const parts = 4, w = (p.end - p.start + 1) / parts, series = {};
  for (const e of E) if (e.t === 'view' && V.get(e.v)?.model) { const m = V.get(e.v).model; (series[m] ||= Array(parts).fill(0))[Math.min(parts - 1, Math.floor((e.at - p.start) / w))]++; }
  const total = [...by.model.values()].reduce((a, b) => a + b, 0);
  return { by: Object.fromEntries(Object.entries(by).map(([k, m]) => [k, top(m)])), total, search: search.length, filters: top(filters), empty: empty.length, emptyTop,
    finds: finds.length, want: want.length, unmet, stock: [...stock], series, enough: total >= MIN.demand };
}
const trimShort = t => String(t || '').replace('Standard Range Plus', 'SR+').replace('Standard Range', 'SR').replace('Long Range', 'LR').replace('Performance', '퍼포먼스');
const FILTER = { model: '모델', trim: '트림', price: '가격', year: '연식', km: '주행거리' };
const modelName = s => (String(s || '').match(/Model [3SXY]/) || [])[0] || (/^[3SXY]$/.test(s) ? 'Model ' + s : '');
const priceLabel = s => { const [a, b] = String(s).split('-').map(Number); return b ? `${a ? Math.round(a / 1000) / 10 + '천~' : ''}${Math.round(b / 1000) / 10}천만` : s; };

/* ---------- 05 매출·전환 ---------- */
export function sales(D, p, S = sessions(D.ev, p)) {
  const L = D.leads.filter(l => realLead(l) && inP(leadAt(l), p));
  const ev = D.ev.filter(e => inP(e.at, p) && isCta(e));
  const kinds = [['consult', '상담'], ['visit', '방문예약'], ['direct', '바로 구매']].map(([k, label]) => {
    const rows = L.filter(l => leadKind(l) === k);
    return { k, label, clicks: ev.filter(e => ctaKind(e) === k).length, saved: rows.length, won: rows.filter(won).length };
  });
  const sold = D.vs.filter(v => !v.isTest && v.status === 'sold' && inP(toMs(v.statusAt), p));
  const F = D.fin && new Map(D.fin.map(f => [f.id, f]));
  const daysTo = sold.map(v => { const f = F?.get(v.id); const a = f?.purchaseDate ? fromDay(f.purchaseDate) : toMs(v.createdAt), b = f?.saleDate ? fromDay(f.saleDate) : toMs(v.statusAt); return a && b ? Math.max(0, Math.round((b - a) / DAY)) : null; }).filter(x => x != null);
  const amount = F ? sold.reduce((a, v) => a + (+F.get(v.id)?.salePrice || 0), 0) : null;
  const missing = F ? sold.filter(v => !(+F.get(v.id)?.salePrice)).length : null;
  // 채널별: 세션의 첫 유입 → 같은 세션 번호의 접수 → 그 접수의 계약
  const bySid = new Map(L.filter(l => l.sid).map(l => [l.sid, l]));
  const ch = new Map(CHANNELS.map(c => [c, { c, sessions: 0, leads: 0, won: 0 }]));
  for (const s of S) { const r = ch.get(channel(s.src)); r.sessions++; const l = bySid.get(s.sid); if (l) { r.leads++; if (won(l)) r.won++; } }
  for (const l of L) if (l.src && !S.some(s => s.sid === l.sid)) { const r = ch.get(channel(l.src)); r.leads++; if (won(l)) r.won++; }
  return { kinds, sold: sold.length, amount, missing, avgDays: daysTo.length ? Math.round(daysTo.reduce((a, b) => a + b, 0) / daysTo.length) : null,
    channels: [...ch.values()].filter(r => r.sessions || r.leads), funnel: funnel(D, p, S) };
}

/* ---------- 03 가격 변경 전후(가격 변경 기록이 있는 재고만, 전후 같은 일수 비교) ---------- */
export function priceEffect(D, v, hist) {
  const h = (hist || []).map(x => ({ ...x, t: toMs(x.at) })).filter(x => x.t).sort((a, b) => b.t - a.t)[0];
  if (!h) return null;
  const after = Math.floor((D.now - h.t) / DAY), span = Math.min(14, after);
  if (span < MIN.price) return { h, span, wait: true };
  const win = (a, b) => ({ start: a, end: b });
  const pre = win(h.t - span * DAY, h.t - 1), post = win(h.t, h.t + span * DAY);
  const n = (q, f) => D.ev.filter(e => e.v === v.id && inP(e.at, q) && f(e)).length;
  const l = q => D.leads.filter(x => realLead(x) && x.vehicleId === v.id && inP(leadAt(x), q)).length;
  return { h, span, before: { views: n(pre, e => e.t === 'view'), wishes: n(pre, e => e.t === 'wish'), leads: l(pre) }, after: { views: n(post, e => e.t === 'view'), wishes: n(post, e => e.t === 'wish'), leads: l(post) } };
}

/* ---------- 06 영업 인사이트(규칙 기반). 상관관계만 말하고 원인으로 단정하지 않는다 ---------- */
export function insights(D, p) {
  const out = [], S = sessions(D.ev, p), dm = demand(D, p), rows = stockRows(D, p), F = funnel(D, p, S);
  const say = (k, title, body, go, data) => out.push({ k, title, body, go, data });
  // 1) 매입 검토 모델·가격대: 관심 점수 비중이 재고 비중보다 15%p 이상 높은 모델
  if (dm.enough) {
    const stock = new Map(); let st = 0; for (const v of D.vs) if (inStock(v)) { add(stock, v.model); st++; }
    const gaps = dm.by.model.map(([m, s]) => ({ m, share: Math.round(100 * s / dm.total), stock: st ? Math.round(100 * (stock.get(m) || 0) / st) : 0 })).filter(x => x.share - x.stock >= 15);
    const b = dm.by.band[0];
    if (gaps.length) say('buy', '매입 검토 모델', gaps.map(x => `${x.m}: 관심 ${x.share}% · 재고 ${x.stock}%`).join('\n') + (b ? `\n관심이 가장 많은 가격대: ${b[0]}` : ''), '#/data/demand');
    else say('buy', '매입 검토 모델', `관심 비중과 재고 비중 차이가 15%p 이상인 모델이 없습니다.${b ? `\n관심이 가장 많은 가격대: ${b[0]}` : ''}`, '#/data/demand');
  } else say('buy', '매입 검토 모델', null, '#/data/demand', { need: `관심 기록 ${MIN.demand}점 이상` });
  // 2) 수요 대비 없는 매물
  say('short', '수요 대비 부족한 매물', dm.unmet.length ? dm.unmet.map(([m, n]) => `${m}: 찾았지만 재고 없음 ${n}건`).join('\n') : (dm.empty || dm.want ? '찾는 모델의 재고는 모두 있습니다.' : null), '#/data/demand', dm.empty || dm.want ? null : { need: '검색 결과 없음·희망 매물 기록' });
  // 3) 가격 경쟁력 점검: 30일 이상 + 조회자 기준 이상 + 신청 0
  const price = rows.filter(r => r.age >= 30 && r.viewers >= MIN.car && !r.leads);
  say('price', '가격 경쟁력 점검 대상', price.length ? price.slice(0, 3).map(r => `${name(r.v)}: 조회자 ${r.viewers}명, 신청 0건 · ${r.age}일`).join('\n') : (rows.some(r => r.viewers >= MIN.car) ? '조회가 충분한데 신청이 없는 30일 이상 매물이 없습니다.' : null), '#/data/cars', rows.some(r => r.viewers >= MIN.car) ? null : { need: `차량별 조회자 ${MIN.car}명 이상` });
  // 4) 판매 전략 개선: 60일 이상 + 조회 적음
  const slow = rows.filter(r => r.age >= 60 && r.views < 10);
  say('slow', '판매 전략 개선 대상', slow.length ? slow.slice(0, 3).map(r => `${name(r.v)}: ${r.age}일 · 기간 조회 ${r.views}회`).join('\n') + '\n노출(사진·영상·홍보) 점검을 검토해 보세요.' : '60일 이상이면서 조회가 적은 매물이 없습니다.', '#/data/cars');
  // 5) 상담 우선순위: 진행 중 접수를 방문 임박·관심 차량 반응·접수 최신순으로
  const today = kday(D.now), A = new Map(carStats(D, { start: D.now - 30 * DAY, end: D.now }).map(r => [r.id, r]));
  const open = D.leads.filter(l => realLead(l) && !['done', 'lost', 'contract'].includes(l.status)).map(l => {
    const d = l.detail || {}, vd = d.slotDate || d.visitDate, r = A.get(l.vehicleId), score = (l.status === 'new' ? 30 : 0) + (vd && vd >= today && fromDay(vd) - D.now < 3 * DAY ? 40 : 0) + (leadKind(l) === 'direct' ? 25 : 0) + Math.min(20, (r?.wishes || 0) * 4) - Math.min(30, Math.floor((D.now - leadAt(l)) / DAY));
    const why = [l.status === 'new' && '미확인', vd && vd >= today && `방문 ${vd.slice(5).replace('-', '/')}`, leadKind(l) === 'direct' && '바로 구매 신청', r?.wishes >= 3 && `차량 관심 ${r.wishes}명`].filter(Boolean);
    return { l, score, why };
  }).sort((a, b) => b.score - a.score).slice(0, 3);
  say('lead', '상담 우선순위', open.length ? null : '진행 중인 상담이 없습니다.', '#/talk', { leads: open });
  // 6) 홈페이지 이탈: 퍼널에서 가장 크게 줄어드는 구간 + 이탈이 많은 상세 섹션
  if (S.length >= MIN.sessions) {
    const web = F.slice(1, 4).filter(x => x.drop != null).sort((a, b) => b.drop - a.drop)[0], sec = sectionStats(D, p);
    const ex = sec.dwells >= MIN.section ? sec.rows.filter(r => r.exitRate != null).sort((a, b) => b.exitRate - a.exitRate)[0] : null;
    say('drop', '홈페이지 구매 이탈 개선점', [web && `'${F[F.indexOf(web) - 1].label} → ${web.label}' 구간에서 ${web.drop}%가 다음 단계로 가지 않았습니다.`, ex && `차량 상세는 '${SECTION_LABEL[ex.k]}' 화면에서 가장 많이 나갑니다(${ex.exitRate}%).`].filter(Boolean).join('\n') + '\n함께 나타난 현상이며 원인은 따로 확인이 필요합니다.', '#/data/sales');
  } else say('drop', '홈페이지 구매 이탈 개선점', null, '#/data/sales', { need: `방문 세션 ${MIN.sessions}회 이상` });
  // 7) 유튜브·홍보: 관심 많은데 영상이 없는 매물, 상담 성과가 가장 좋은 유입 채널
  const pop = popular(D, p).filter(r => r.views >= 10 && inStock(r.v) && !(r.v.videos?.length || r.v.youtube || r.v.video));
  const ch = sales(D, p, S).channels.filter(r => r.sessions >= 10).map(r => ({ ...r, rate: pct(r.leads, r.sessions) })).sort((a, b) => b.rate - a.rate)[0];
  say('promo', '유튜브·홍보 콘텐츠', [pop[0] && `영상이 없는데 조회가 많은 매물: ${name(pop[0].v)}(조회 ${pop[0].views}회)`, ch && ch.leads ? `상담 비율이 가장 높은 유입: ${ch.c} ${ch.rate}%(세션 ${ch.sessions})` : ''].filter(Boolean).join('\n') || null, '#/data/sales', pop[0] || ch ? null : { need: '매물 조회·유입 기록' });
  return out;
}
const name = v => [v.year, v.model?.replace('Model ', 'Model '), v.trim].filter(Boolean).join(' ');
export const SECTION_LABEL = { first: '첫인상', why: '대표가 고른 이유', opts: '주요 옵션', price: '시세', video: '영상', check: '대표 점검', hist: '과거이력', docs: '증빙자료', spec: '상세정보' };

/* ---------- 고객 순환(v4.36): 방문 → 일반 회원 → 관심 → 상담·방문 → 구매 → 오너 → 재매입·재구매 → 소개 ----------
   입력 D.mem = 회원(members). 직원 ID 계정(loginId)·예시는 뺀다. 이름·연락처는 화면에 내지 않고, 같은 사람 판별(번호 일치)에만 쓴다 */
const digits = s => String(s || '').replace(/\D/g, '');
const realMem = m => !m.loginId && !m.isTest && !String(m.memberNo || '').startsWith('DEV-');
const step = (label, n, note) => ({ label, n, note });
export function loop(D, p) {
  const M = (D.mem || []).filter(realMem), c = counts(D, p);
  const L = D.leads.filter(l => !l.isTest), inL = l => inP(leadAt(l), p);
  const owners = M.filter(m => m.status === 'verified'), oPhone = new Map(owners.map(m => [digits(m.phone), m]).filter(([k]) => k));
  const ownerOf = l => { const m = oPhone.get(digits(l.phone)); return m && leadAt(l) > (toMs(m.verifiedAt) || 0) ? m : null; };
  const ask = L.filter(l => inL(l) && ['consult', 'visit', 'direct'].includes(leadKind(l)));
  const rebuy = ask.filter(ownerOf), resell = L.filter(l => inL(l) && l.type === 'sell' && ownerOf(l));
  // 소개: 소개 링크(?ref=)로 들어온 문의. 소개한 회원 본인의 번호는 빼고, 같은 번호는 한 명으로 센다. 구매 = 문의가 계약·출고 또는 그 번호가 구매 인증 회원(biz/js/refer.js referStats와 같은 기준)
  const byRef = new Map(M.filter(m => m.refCode).map(m => [m.refCode, m])), refs = new Map();
  for (const l of L) if (inL(l) && l.type !== 'sell' && l.src?.source === 'referral' && digits(byRef.get(l.src.content)?.phone) !== digits(l.phone)) {
    const k = digits(l.phone) || l.id, r = refs.get(k) || { code: l.src.content, won: false, paid: false };
    r.won ||= won(l) || oPhone.has(digits(l.phone)); r.paid ||= !!l.referPaid; refs.set(k, r);
  }
  const R = [...refs.values()];
  const steps = [
    step('방문', c.visitors, '기기 기준'),
    step('회원 가입', M.filter(m => inP(toMs(m.createdAt), p)).length, '새로 가입'),
    step('관심 등록', c.wishes, '기기·차량 기준'),
    step('상담·방문', ask.length, '실제 접수'),
    step('구매', c.deals, '계약 · 판매 완료'),
    step('오너 회원', owners.filter(m => inP(toMs(m.verifiedAt), p)).length, '구매 인증'),
    step('재매입·재구매', rebuy.length + resell.length, '오너의 새 문의'),
    step('소개', R.length, '소개 링크 문의'),
  ];
  // 비율 기준: 가입·관심·상담은 방문 대비, 구매는 상담 대비, 오너는 구매 대비. 재매입·소개는 비율 없음. 기준보다 많으면 내지 않는다
  const BASE = [null, 0, 0, 0, 3, 4, null, null];
  steps.forEach((s, i) => { const a = steps[BASE[i]]?.n; s.rate = BASE[i] != null && a && s.n <= a ? pct(s.n, a) : null; s.base = BASE[i]; });
  return {
    steps, owners: owners.length, members: M.filter(m => m.status !== 'verified').length,
    notify: owners.filter(m => m.notify).length, multi: owners.filter(m => (m.cars || []).length > 1).length,
    rebuy: { asks: rebuy.length, won: rebuy.filter(won).length }, resell: { asks: resell.length, won: resell.filter(l => l.status === 'done').length },
    refer: { asks: R.length, won: R.filter(r => r.won).length, paid: R.filter(r => r.paid).length, members: new Set(R.map(r => r.code)).size },
  };
}
// 경로별 순환: 방문(세션) · 가입(회원 src) · 신청 · 구매(신청의 계약). 회원 가입 경로는 v4.36부터 남는다
export function loopChannels(D, p, S = sessions(D.ev, p)) {
  const R = new Map(CHANNELS.map(c => [c, { c, sessions: 0, joins: 0, leads: 0, won: 0 }])), add = (src, k) => R.get(channel(src))[k]++;
  for (const s of S) add(s.src, 'sessions');
  for (const m of (D.mem || []).filter(realMem)) if (inP(toMs(m.createdAt), p)) add(m.src, 'joins');
  for (const l of D.leads) if (realLead(l) && inP(leadAt(l), p)) { add(l.src, 'leads'); if (won(l)) add(l.src, 'won'); }
  return [...R.values()].filter(r => r.sessions || r.joins || r.leads);
}
// 회원 매출 · 생애가치(대표 전용): 구매 인증 회원의 구매 차량 판매가(회원 차량 price, 없으면 판매 금액 기록)
export function memberValue(D) {
  const F = new Map((D.fin || []).map(f => [f.id, f])), owners = (D.mem || []).filter(m => realMem(m) && m.status === 'verified');
  const price = c => +c.price || +F.get(c.id)?.salePrice || 0;
  const per = owners.map(m => ({ n: (m.cars || []).length, sum: (m.cars || []).reduce((a, c) => a + price(c), 0), miss: (m.cars || []).filter(c => !price(c)).length }));
  const total = per.reduce((a, x) => a + x.sum, 0), withSum = per.filter(x => x.sum), repeat = per.filter(x => x.n > 1);
  const codes = new Set((D.mem || []).map(m => m.refCode).filter(Boolean));
  const refWon = D.leads.filter(l => !l.isTest && l.src?.source === 'referral' && codes.has(l.src.content) && won(l) && l.vehicleId);
  return { owners: owners.length, total, avg: withSum.length ? Math.round(total / withSum.length) : null, missing: per.reduce((a, x) => a + x.miss, 0),
    repeatOwners: repeat.length, repeatSum: repeat.reduce((a, x) => a + x.sum, 0), referSum: refWon.reduce((a, l) => a + (+F.get(l.vehicleId)?.salePrice || 0), 0), referN: refWon.length };
}
