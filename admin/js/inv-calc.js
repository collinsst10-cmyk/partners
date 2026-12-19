// 매물관리 계산(v5.50): 원가·손익·보유 기간·가격 시뮬레이션·고객 반응·판매 진단. 화면과 분리해 시험한다(tests/inventory.test.mjs)
// 금액 단위는 만원, 세전. 부가세·법인세·사무실 임대료 같은 공통 간접비는 차량 손익에 넣지 않는다(공통 비용은 매출·손익 화면에서 따로 본다)
export const DAY = 864e5;

// 기준값. 관리자가 appSettings/inventory 에서 바꾼다. 목표 수익이 비어 있으면 목표 대비 판단을 하지 않는다
export const INV_DEFAULT = { warnDays: 30, badDays: 45, minProfit: null, staleLeadDays: 7, minView: 20 };
export const invSettings = s => {
  const o = { ...INV_DEFAULT, ...(s || {}) };
  for (const k of ['warnDays', 'badDays', 'staleLeadDays', 'minView']) o[k] = Number.isFinite(+o[k]) && +o[k] > 0 ? +o[k] : INV_DEFAULT[k];
  if (o.badDays <= o.warnDays) o.badDays = o.warnDays + 1;
  o.minProfit = o.minProfit === '' || o.minProfit == null || !Number.isFinite(+o.minProfit) ? null : +o.minProfit;
  return o;
};

// 비용 묶음. 기존 비용 항목(finance.js COST_CATS)을 그대로 쓰고 화면에서만 묶는다. 기존 자료 변환 없음
export const COST_GROUP = {
  '탁송': '운송비', '정비·소모품': '정비비', '타이어·휠': '정비비', '성능점검·진단': '정비비',
  '상품화(외관)': '광택·세차', '상품화(내부·세차)': '광택·세차', '상품화(기타)': '상품화 비용',
  '광고': '광고비', '주차·보관': '금융·보유 비용', '금융·보유': '금융·보유 비용',
  '이전·등록': '기타 비용', '판매 수수료': '기타 비용', '기타': '기타 비용',
};
export const GROUPS = ['운송비', '정비비', '광택·세차', '상품화 비용', '광고비', '금융·보유 비용', '기타 비용'];
export const groupOf = cat => COST_GROUP[cat] || '기타 비용';

// 같은 차량·항목·금액·날짜·메모가 두 번 들어간 비용은 한 번만 더한다(중복 저장 방지). 빠진 것은 dup 으로 알린다
export function dedupeCosts(costs) {
  const seen = new Set(), keep = [], dup = [];
  for (const c of costs || []) {
    const k = [c.vehicleId || '', c.category || '', +c.amount || 0, c.date || '', (c.note || '').trim()].join('|');
    (seen.has(k) ? dup : keep).push(c); seen.add(k);
  }
  return { keep, dup };
}
export const costSum = costs => (costs || []).reduce((s, c) => s + (Number.isFinite(+c.amount) ? +c.amount : 0), 0);
export function costByGroup(costs) {
  const m = Object.fromEntries(GROUPS.map(g => [g, 0]));
  for (const c of costs || []) m[groupOf(c.category)] += +c.amount || 0;
  return m;
}

const msOf = d => { if (!d) return 0; if (typeof d === 'number') return d; if (d.toMillis) return d.toMillis(); if (d.seconds != null) return d.seconds * 1000; const t = +new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T00:00:00' : d); return Number.isFinite(t) ? t : 0; };
const days = (a, b) => Math.max(0, Math.floor((b - a) / DAY));

// 차량 한 대의 손익. f = vehicleFinance 문서, costs = 그 차량 비용(중복 제거 전), now = 기준 시각
// 보유 기간은 매입일이 있을 때만 확정값. 없으면 등록일 기준으로 계산하고 basis 로 알린다(화면에 '등록일 기준' 표시). 둘 다 없으면 null
export function money(v, f = {}, costs = [], now = Date.now()) {
  const { keep, dup } = dedupeCosts(costs);
  const cost = costSum(keep), buy = f.purchasePrice ?? null, sold = v.status === 'sold';
  const total = buy == null ? null : buy + cost;
  const price = v.price > 0 ? +v.price : null, sale = f.salePrice ?? null;
  const expected = !sold && total != null && price != null ? price - total : null;
  const profit = sold && total != null && sale != null ? sale - total : null;
  const base = sold ? sale : price, gain = sold ? profit : expected;
  const margin = gain != null && base > 0 ? Math.round(gain / base * 1000) / 10 : null;
  const start = msOf(f.purchaseDate) || msOf(v.createdAt), basis = msOf(f.purchaseDate) ? 'buy' : msOf(v.createdAt) ? 'reg' : '';
  const end = sold ? msOf(f.saleDate) || msOf(v.statusAt) : now;
  const hold = start && end ? days(start, end) : null;
  return { buy, cost, costs: keep, dup, total, price, sale, sold, expected, profit, margin, hold, basis, breakEven: total };
}

// 보유 기간 등급: '' 기본, warn 주황, bad 빨강
export const ageLevel = (d, s = INV_DEFAULT) => d == null ? '' : d >= s.badDays ? 'bad' : d >= s.warnDays ? 'warn' : '';

// 가격 변경 시뮬레이션(저장 전 비교). total 이 없으면(매입가 미입력) 수익 비교 없이 가격만 비교한다
export function simulate(m, next, s = INV_DEFAULT) {
  const p0 = m.price, p1 = next > 0 ? +next : null, t = m.total;
  const e0 = t != null && p0 != null ? p0 - t : null, e1 = t != null && p1 != null ? p1 - t : null;
  const r = (e, p) => e != null && p > 0 ? Math.round(e / p * 1000) / 10 : null;
  const target = s.minProfit, gap = e1 != null && target != null ? e1 - target : null;
  const warn = e1 == null ? '' : e1 < 0 ? 'loss' : gap != null && gap < 0 ? 'below' : '';
  return { p0, p1, diff: p0 != null && p1 != null ? p1 - p0 : null, e0, e1, m0: r(e0, p0), m1: r(e1, p1), target, gap, breakEven: t, targetPrice: t != null && target != null ? t + target : null, warn };
}

// 고객 반응(최근 7일). agg = interest-calc aggregate() 결과의 차량 항목, leads = 그 차량 상담(vehicleId 일치)
// 수집이 꺼져 있거나 한 번도 공개되지 않은 차량은 '미수집'(0건과 구분)
export function reaction(agg, leads, { on = true, everPublic = true, now = Date.now() } = {}) {
  if (!on || !everPublic) return { known: false };
  const in7 = t => now - t < 7 * DAY;
  const L = (leads || []).filter(l => in7(msOf(l.createdAt)));
  return { known: true, view: agg ? agg.views.filter(in7).length : 0, wish: agg ? agg.adds.filter(in7).length : 0, wishNow: agg ? agg.now : 0, ask: L.length, view30: agg ? agg.view30 : 0, askAll: (leads || []).length };
}

/* ---------- 판매 진단(일반 코드 규칙). 원인을 단정하지 않고 '검토'로 제안한다. 표본이 적으면 내지 않는다 ---------- */
export const DX = {
  price: '가격 검토', expose: '노출 개선', recontact: '재상담', anxiety: '구매 불안 요인', close: '상담 과정', long: '집중 판매', private: '공개 확인', buy: '매입가 입력', alert: '관심 고객 알림',
};
// rows: [{ v, m(money), r(reaction), leads, priceDropAt, publicDays }], s = invSettings
export function diagnose(row, s = INV_DEFAULT, now = Date.now()) {
  const { v, m, r } = row, out = [], add = (k, pr, fact, why, todo, go) => out.push({ k, label: DX[k], pr, fact, why, todo, go });
  if (v.status === 'sold' || v.deletedAt) return out;
  if (m.buy == null) add('buy', 2, '매입가가 없습니다', '예상 수익과 손익분기 판매가를 계산할 수 없습니다', '매입 정보를 입력해 주세요', 'buy');
  if (v.status === 'available' && !v.published) add('private', 1, '판매 가능인데 비공개입니다', '고객이 볼 수 없는 상태입니다', '공개 여부를 확인해 주세요', 'publish');
  if (m.hold != null && m.hold >= s.badDays) add('long', 1, `보유 ${m.hold}일`, `장기 재고 기준(${s.badDays}일) 이상`, '홍보 콘텐츠·가격·노출을 함께 검토해 주세요', 'content');
  const pd = row.publicDays;
  if (r?.known && v.published) {
    const enough = r.view >= s.minView;
    if (pd != null && pd >= 7 && r.view < Math.max(5, s.minView / 4)) add('expose', 2, `최근 7일 조회 ${r.view}회`, `공개 ${pd}일째, 조회가 적습니다`, '대표 사진과 노출(추천·신규 입고)을 검토해 주세요', 'edit');
    else if (enough && r.wish === 0 && r.ask === 0) add('price', 2, `조회 ${r.view}회 · 관심 0`, '많이 보지만 관심 등록이 없습니다', '가격과 옵션 경쟁력을 검토해 주세요', 'price');
    else if (enough && r.wish >= 3 && r.ask === 0) add('anxiety', 3, `관심 ${r.wish} · 문의 0`, '관심은 있지만 문의로 이어지지 않습니다', '사고·배터리·보증 등 구매 불안 정보를 보완해 주세요', 'edit');
  }
  const open = (row.leads || []).filter(l => !['done', 'lost', 'contract'].includes(l.status));
  if ((row.leads || []).length >= 3 && v.status === 'available' && r?.known && r.ask >= 3) add('close', 3, `최근 7일 문의 ${r.ask}건 · 계약 없음`, '문의는 많지만 계약이 없습니다', '상담 과정을 점검해 주세요', 'leads');
  const stale = open.filter(l => now - (msOf(l.updatedAt) || msOf(l.createdAt)) >= s.staleLeadDays * DAY);
  if (stale.length) add('recontact', 2, `미진행 상담 ${stale.length}건`, `${s.staleLeadDays}일 이상 진행이 없습니다`, '다시 연락해 주세요', 'leads');
  if (row.priceDropAt && now - row.priceDropAt < 7 * DAY && (r?.wishNow || 0) > 0) add('alert', 3, `최근 가격 인하 · 관심 ${r.wishNow}명`, '관심 고객이 있습니다', '알림 동의 고객에게 안내할지 검토해 주세요(자동 발송 없음)', 'alert');
  return out.sort((a, b) => a.pr - b.pr);
}
// 오늘의 판매 제안 요약: 차량 수 + 종류별 건수(보류·다시 알림으로 숨긴 것 제외)
export function todaySummary(list) {
  const cars = new Set(), by = {};
  for (const x of list) { cars.add(x.vid); by[x.label] = (by[x.label] || 0) + 1; }
  return { cars: cars.size, by: Object.entries(by).sort((a, b) => b[1] - a[1]) };
}

/* ---------- 핵심 지표 ---------- */
export function kpi(rows, s = INV_DEFAULT) {
  const stock = rows.filter(x => !x.m.sold && !x.v.deletedAt), avail = stock.filter(x => x.v.status === 'available');
  const withCost = stock.filter(x => x.m.total != null), withExp = stock.filter(x => x.m.expected != null), withHold = stock.filter(x => x.m.hold != null);
  return {
    stock: stock.length, available: avail.length,
    cost: withCost.reduce((a, x) => a + x.m.total, 0), costMissing: stock.length - withCost.length,
    expected: withExp.reduce((a, x) => a + x.m.expected, 0), expMissing: stock.length - withExp.length,
    avgHold: withHold.length ? Math.round(withHold.reduce((a, x) => a + x.m.hold, 0) / withHold.length) : null,
    long: stock.filter(x => x.m.hold != null && x.m.hold >= s.badDays).length,
  };
}

/* ---------- 매입 확정: 상담(내 차 판매 접수)에서 보유 차량 초안 만들기 ---------- */
// 고객이 적은 값 중 확인 가능한 것만 옮긴다. 차량번호·사진 같은 개인정보는 옮기지 않는다
export function draftFromLead(l) {
  const d = l.detail || {}, n = x => { const k = +String(x ?? '').replace(/[^\d.]/g, ''); return Number.isFinite(k) && k > 0 ? k : null; };
  // vehicleName 은 고객이 '교체'로 고른 우리 매물이라 쓰지 않는다
  const model = /model\s*([s3xy])/i.exec(d.model || '')?.[1], km = /^[\d,]+\s*km$/i.test(String(d.km || '').trim()) ? n(d.km) : null;
  return {
    make: 'Tesla', model: model ? `Model ${model.toUpperCase()}` : '', trim: d.trim || '', year: n(d.year) >= 2010 && n(d.year) <= 2100 ? n(d.year) : null, km,
    extColor: String(d.color || '').split('/')[0].trim(), status: 'preparing', published: false,
  };
}

/* ---------- 자체 거래 데이터(판매 완료 차량만). 표본이 적으면 집계만 ---------- */
export function tradeStats(rows, key = x => x.v.model) {
  const sold = rows.filter(x => x.m.sold), M = new Map();
  for (const x of sold) { const k = key(x) || '미상'; (M.get(k) || M.set(k, []).get(k)).push(x); }
  const avg = a => a.length ? Math.round(a.reduce((s, y) => s + y, 0) / a.length) : null;
  return [...M].map(([k, a]) => {
    const p = a.filter(x => x.m.profit != null), h = a.filter(x => x.m.hold != null && x.m.basis === 'buy');
    return { k, n: a.length, buy: avg(a.filter(x => x.m.buy != null).map(x => x.m.buy)), sale: avg(a.filter(x => x.m.sale != null).map(x => x.m.sale)),
      profit: avg(p.map(x => x.m.profit)), margin: p.length ? Math.round(p.reduce((s, x) => s + (x.m.margin || 0), 0) / p.length * 10) / 10 : null,
      hold: avg(h.map(x => x.m.hold)), nProfit: p.length, nHold: h.length, drops: avg(a.map(x => x.drops || 0)) };
  }).sort((a, b) => b.n - a.n);
}

/* ---------- 등록 완성도: 필수(공개 조건)는 publishProblems 가 맡고, 여기서는 권장·미확인만 ---------- */
// 고객이 가장 많이 묻는 것(완충 주행거리·배터리 건강도)과 신뢰에 필요한 것(단점·이력)을 먼저 둔다
export const PHOTO_MIN = 10;
const HIST_KEYS = { accident: '사고 이력', frame: '주요 골격 사고', flood: '침수 이력' };
export function quality(v, { photos = v?.photoCount || 0 } = {}) {
  const rec = [], unk = [], has = x => x != null && String(x).trim() !== '';
  const R = (ok, tab, label, key) => ok || rec.push({ tab, label, key, rec: true });
  const ev = (v.fuel || '전기') === '전기', c = v.condition || {}, e = v.ev || {}, t = v.tesla || {};
  R(photos >= PHOTO_MIN, 'photo', `사진 ${PHOTO_MIN}장 이상 (지금 ${photos}장)`, 'photos');
  R(has(v.extColor), 'basic', '외장 색상', 'extColor');
  R(has(v.firstReg), 'basic', '최초 등록일', 'firstReg');
  if (ev) { R(has(e.range), 'cond', '완충 주행거리', 'ev.range'); R(has(e.soh), 'cond', '배터리 건강도(SOH)', 'ev.soh'); }
  R(has(c.options), 'cond', '주요 옵션', 'condition.options');
  R(has(c.flaws), 'cond', '단점·사용 흔적', 'condition.flaws');
  R(has(v.intro), 'sale', '차량 소개글', 'intro');
  for (const [k, n] of Object.entries(HIST_KEYS)) if (!c[k] || c[k].v === 'unknown') unk.push({ tab: 'cond', label: n, key: `condition.${k}.v`, unk: true });
  if (v.make === 'Tesla') { if (!t.hw || t.hw === 'unknown') unk.push({ tab: 'cond', label: '주행 보조 하드웨어', key: 'tesla.hw', unk: true }); if (!t.ap || t.ap === 'unknown') unk.push({ tab: 'cond', label: '오토파일럿 등급', key: 'tesla.ap', unk: true }); }
  const total = 8 - (ev ? 0 : 2) + Object.keys(HIST_KEYS).length + (v.make === 'Tesla' ? 2 : 0);
  return { rec, unk, total, done: total - rec.length - unk.length, pct: Math.round((total - rec.length - unk.length) / total * 100) };
}
// 입력에 쓴 시간(활동 중인 시간만). 1분 미만은 '1분 미만'
export const dur = ms => !ms ? '' : ms < 60e3 ? '1분 미만' : ms < 3600e3 ? `${Math.round(ms / 60e3)}분` : `${Math.floor(ms / 3600e3)}시간 ${Math.round(ms % 3600e3 / 60e3)}분`;

/* ---------- 매입 위험 점검(PHASE 06): 상담에 적힌 정보와 자체 재고·판매 기록만 쓴다. 외부 시세·추정 값은 만들지 않는다 ---------- */
// rows: loadBiz().rows. 같은 모델은 draftFromLead 가 읽은 모델명으로 비교한다
export function buyRisk(l, rows, s = INV_DEFAULT, now = Date.now()) {
  const d = l?.detail || {}, car = draftFromLead(l || {}), out = [], add = (lv, t) => out.push({ lv, t });
  const same = car.model ? rows.filter(r => r.v.model === car.model && !r.v.deletedAt && !r.v.isTest) : [];
  const stock = same.filter(r => !r.sold), sold = same.filter(r => r.sold), long = stock.filter(r => r.days >= s.warnDays);
  if (stock.length) add(stock.length >= 2 || long.length ? 'warn' : 'info', `같은 모델 재고 ${stock.length}대${long.length ? `, 그중 ${long.length}대는 ${s.warnDays}일 넘게 보유 중` : ''}`);
  const held = sold.filter(r => r.hasBuyDate && r.f?.saleDate && r.days != null), avgDays = held.length ? Math.round(held.reduce((a, r) => a + r.days, 0) / held.length) : null;
  if (avgDays != null && avgDays >= s.warnDays) add('warn', `같은 모델 평균 판매 기간 ${avgDays}일(${held.length}건)`);
  if (car.model && !sold.length) add('info', '같은 모델 자체 판매 기록 없음: 예상 판매가 근거를 따로 확인');
  const age = car.year ? new Date(now).getFullYear() - car.year : null;
  if (age != null && age >= 6) add(age >= 7 ? 'warn' : 'info', `출고 약 ${age}년차: 배터리·구동장치 보증 남은 기간 확인(테슬라 배터리 보증 8년, 주행거리 한도는 모델별)`);
  if (car.km != null && car.km >= 100000) add('warn', `주행거리 ${car.km.toLocaleString('ko-KR')}km`);
  const soh = +(/SOH\s*(\d+(?:\.\d+)?)/i.exec(d.options || '')?.[1] ?? NaN);
  if (Number.isFinite(soh)) { if (soh < 85) add('warn', `고객이 알린 배터리 건강도 ${soh}%`); } else add('info', '배터리 건강도 미확인: 매입 전 진단 권장');
  const acc = String(d.accident || '').trim(); if (acc && !/^없음/.test(acc)) add('warn', `고객이 알린 사고·수리: ${acc}`);
  if (!car.model || !car.year || car.km == null) add('info', '모델·연식·주행거리 중 상담에 없는 정보가 있습니다');
  return out.sort((a, b) => (a.lv === 'warn' ? 0 : 1) - (b.lv === 'warn' ? 0 : 1));
}

/* ---------- 차량별 고객 흐름 30일(PHASE 05): 공유·연락 시도·방문 예약·유입 경로. 기존 events·leads 만 센다 ---------- */
export const srcName = s => s?.source ? [s.source, s.medium].filter(Boolean).join(' / ') : s?.ref || '직접 접속';
export function carFlow(events, leads, vid, now = Date.now()) {
  const in30 = t => now - t < 30 * DAY, E = (events || []).filter(e => e.v === vid && in30(msOf(e.at)));
  const n = (...ts) => E.filter(e => ts.includes(e.t)).length;
  const by = new Map(), seen = new Set();
  for (const e of E) if (e.t === 'view') { const who = e.vid || e.sid; if (seen.has(who)) continue; seen.add(who); const k = srcName(e.src); by.set(k, (by.get(k) || 0) + 1); }
  const visit = (leads || []).filter(l => l.type === 'visit' && in30(msOf(l.createdAt))).length;
  return { share: n('share'), contact: n('tel', 'kakao', 'chat'), visit, src: [...by].sort((a, b) => b[1] - a[1]).slice(0, 3) };
}
