// 매물관리 계산(admin/js/inv-calc.js) 확인: node tests/inventory.test.mjs
import assert from 'node:assert/strict';
import * as I from '../admin/js/inv-calc.js';

const DAY = 864e5, now = new Date('2026-12-19T03:00:00Z').getTime();
const d = n => { const t = new Date(now - n * DAY); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const S = I.invSettings({ minProfit: 200 });
let n = 0; const t = (name, fn) => { fn(); n++; };

t('설정 기본값·잘못된 값 보정', () => {
  assert.deepEqual(I.invSettings({}), I.INV_DEFAULT);
  const s = I.invSettings({ warnDays: 50, badDays: 40, minProfit: '' });
  assert.equal(s.badDays, 51); assert.equal(s.minProfit, null);
});
t('중복 비용은 한 번만 더한다', () => {
  const c = [{ vehicleId: 'v', category: '탁송', amount: 15, date: '2026-12-01', note: '' }, { vehicleId: 'v', category: '탁송', amount: 15, date: '2026-12-01', note: ' ' }, { vehicleId: 'v', category: '탁송', amount: 15, date: '2026-12-02' }];
  const r = I.dedupeCosts(c); assert.equal(r.keep.length, 2); assert.equal(r.dup.length, 1);
  assert.equal(I.costSum(r.keep), 30);
});
t('비용 묶음', () => {
  const g = I.costByGroup([{ category: '탁송', amount: 10 }, { category: '상품화(외관)', amount: 20 }, { category: '모르는 항목', amount: 5 }, { category: '주차·보관', amount: 3 }]);
  assert.equal(g['운송비'], 10); assert.equal(g['광택·세차'], 20); assert.equal(g['기타 비용'], 5); assert.equal(g['금융·보유 비용'], 3);
});
t('판매 전 손익·보유 기간(매입일 기준)', () => {
  const m = I.money({ status: 'available', price: 4500, createdAt: now - 10 * DAY }, { purchasePrice: 4000, purchaseDate: d(20) }, [{ amount: 100, category: '탁송' }], now);
  assert.equal(m.total, 4100); assert.equal(m.expected, 400); assert.equal(m.margin, 8.9); assert.equal(m.hold, 20); assert.equal(m.basis, 'buy'); assert.equal(m.breakEven, 4100);
});
t('매입가 없으면 수익 계산 안 함, 보유 기간은 등록일 기준으로 표시', () => {
  const m = I.money({ status: 'available', price: 4500, createdAt: now - 10 * DAY }, {}, [], now);
  assert.equal(m.total, null); assert.equal(m.expected, null); assert.equal(m.margin, null); assert.equal(m.hold, 10); assert.equal(m.basis, 'reg');
});
t('날짜가 없으면 보유 기간 null', () => {
  assert.equal(I.money({ status: 'available', price: 1 }, {}, [], now).hold, null);
});
t('판매 완료 확정 수익·수익률(판매가 대비)', () => {
  const m = I.money({ status: 'sold', price: 4500, statusAt: now }, { purchasePrice: 4000, purchaseDate: d(40), salePrice: 4400, saleDate: d(5) }, [{ amount: 100 }], now);
  assert.equal(m.profit, 300); assert.equal(m.expected, null); assert.equal(m.margin, 6.8); assert.equal(m.hold, 35);
});
t('보유 기간 등급', () => {
  assert.equal(I.ageLevel(29, S), ''); assert.equal(I.ageLevel(30, S), 'warn'); assert.equal(I.ageLevel(44, S), 'warn'); assert.equal(I.ageLevel(45, S), 'bad'); assert.equal(I.ageLevel(null, S), '');
});
t('가격 시뮬레이션: 목표 미달·손실·손익분기', () => {
  const m = I.money({ status: 'available', price: 4500 }, { purchasePrice: 4000 }, [{ amount: 100 }], now);
  let s = I.simulate(m, 4250, S); assert.equal(s.diff, -250); assert.equal(s.e0, 400); assert.equal(s.e1, 150); assert.equal(s.gap, -50); assert.equal(s.warn, 'below'); assert.equal(s.targetPrice, 4300); assert.equal(s.breakEven, 4100);
  s = I.simulate(m, 4000, S); assert.equal(s.warn, 'loss');
  s = I.simulate(m, 4600, S); assert.equal(s.warn, ''); assert.equal(s.m1, 10.9);
  s = I.simulate(I.money({ status: 'available', price: 4500 }, {}, [], now), 4400, S); assert.equal(s.e1, null); assert.equal(s.warn, ''); assert.equal(s.diff, -100);
});
t('고객 반응: 미수집과 0건 구분, 7일만', () => {
  assert.equal(I.reaction(null, [], { on: false }).known, false);
  assert.equal(I.reaction(null, [], { everPublic: false }).known, false);
  const r0 = I.reaction(null, [], { now }); assert.equal(r0.known, true); assert.equal(r0.view, 0);
  const agg = { views: [now - DAY, now - 8 * DAY], adds: [now - 2 * DAY], now: 1, view30: 2 };
  const r = I.reaction(agg, [{ createdAt: now - DAY }, { createdAt: now - 9 * DAY }], { now });
  assert.deepEqual([r.view, r.wish, r.ask, r.askAll], [1, 1, 1, 2]);
});
t('진단: 매입가 누락·판매 가능 비공개·장기 재고', () => {
  const v = { status: 'available', published: false };
  const m = I.money(v, { purchaseDate: d(50) }, [], now);
  const k = I.diagnose({ v, m, r: { known: false } }, S, now).map(x => x.k);
  assert.deepEqual(k.sort(), ['buy', 'long', 'private']);
});
t('진단: 표본이 적으면 가격 판단 보류, 많이 보고 관심 0이면 가격 검토', () => {
  const v = { status: 'available', published: true }, m = I.money(v, { purchasePrice: 1, purchaseDate: d(3) }, [], now);
  assert.equal(I.diagnose({ v, m, r: { known: true, view: 10, wish: 0, ask: 0 }, publicDays: 3 }, S, now).length, 0);
  assert.deepEqual(I.diagnose({ v, m, r: { known: true, view: 25, wish: 0, ask: 0 }, publicDays: 10 }, S, now).map(x => x.k), ['price']);
  assert.deepEqual(I.diagnose({ v, m, r: { known: true, view: 25, wish: 4, ask: 0 }, publicDays: 10 }, S, now).map(x => x.k), ['anxiety']);
  assert.deepEqual(I.diagnose({ v, m, r: { known: true, view: 2, wish: 0, ask: 0 }, publicDays: 10 }, S, now).map(x => x.k), ['expose']);
});
t('진단: 미진행 상담 재상담, 판매 완료는 진단 없음', () => {
  const v = { status: 'available', published: true }, m = I.money(v, { purchasePrice: 1, purchaseDate: d(3) }, [], now);
  const leads = [{ status: 'talk', createdAt: now - 10 * DAY }, { status: 'done', createdAt: now - 10 * DAY }];
  assert.deepEqual(I.diagnose({ v, m, r: { known: false }, leads }, S, now).map(x => x.k), ['recontact']);
  assert.equal(I.diagnose({ v: { status: 'sold' }, m, r: {} }, S, now).length, 0);
});
t('핵심 지표: 매입가 미입력은 합산 제외하고 수 표시', () => {
  const rows = [
    { v: { status: 'available' }, m: I.money({ status: 'available', price: 5000 }, { purchasePrice: 4500, purchaseDate: d(50) }, [], now) },
    { v: { status: 'preparing' }, m: I.money({ status: 'preparing', price: 4000, createdAt: now - 5 * DAY }, {}, [], now) },
    { v: { status: 'sold' }, m: I.money({ status: 'sold' }, {}, [], now) },
  ];
  const k = I.kpi(rows, S);
  assert.deepEqual([k.stock, k.available, k.cost, k.costMissing, k.expected, k.expMissing, k.long, k.avgHold], [2, 1, 4500, 1, 500, 1, 1, 28]);
});
t('오늘의 판매 제안 요약', () => {
  const s = I.todaySummary([{ vid: 'a', label: '가격 검토' }, { vid: 'a', label: '재상담' }, { vid: 'b', label: '가격 검토' }]);
  assert.equal(s.cars, 2); assert.deepEqual(s.by[0], ['가격 검토', 2]);
});
t('매입 확정 초안: 확인 가능한 값만, 교체 희망 매물 이름은 쓰지 않음', () => {
  const x = I.draftFromLead({ vehicleName: 'Model S Plaid', detail: { model: 'Model Y', year: '2022', km: '45,000 km', trim: 'Long Range', color: '흰색 / 내장 검정' } });
  assert.deepEqual([x.model, x.year, x.km, x.trim, x.extColor, x.status, x.published], ['Model Y', 2022, 45000, 'Long Range', '흰색', 'preparing', false]);
  const y = I.draftFromLead({ vehicleName: 'Model S Plaid', detail: { model: '', year: '모름', km: '주행거리 모름' } });
  assert.deepEqual([y.model, y.year, y.km], ['', null, null]);
});
t('자체 거래 통계: 판매 완료만, 매입일 있는 것만 판매 기간', () => {
  const sold = (buy, sale, pd, sd) => ({ v: { model: 'Model Y', status: 'sold' }, m: I.money({ status: 'sold' }, { purchasePrice: buy, salePrice: sale, purchaseDate: pd, saleDate: sd }, [], now) });
  const s = I.tradeStats([sold(4000, 4300, d(40), d(10)), sold(3800, 4000, '', d(5)), { v: { model: 'Model Y', status: 'available' }, m: I.money({ status: 'available' }, {}, [], now) }]);
  assert.equal(s[0].n, 2); assert.equal(s[0].profit, 250); assert.equal(s[0].hold, 30); assert.equal(s[0].nHold, 1);
});
console.log(`inventory: ${n}개 통과`);

// v5.51 등록 완성도·입력 시간
{
  const { quality, dur, PHOTO_MIN } = await import('../admin/js/inv-calc.js');
  const empty = quality({ make: 'Tesla', fuel: '전기', condition: {}, ev: {}, tesla: {} });
  assert.equal(empty.pct, 0); assert.equal(empty.rec.length, 8); assert.equal(empty.unk.length, 5);
  const full = quality({ make: 'Tesla', fuel: '전기', extColor: '흰색', firstReg: '2023-01-01', intro: '소개', photoCount: PHOTO_MIN,
    condition: { options: 'FSD', flaws: '휠 흠집', accident: { v: 'none' }, frame: { v: 'none' }, flood: { v: 'yes' } }, ev: { range: 480, soh: 0 }, tesla: { hw: 'HW4', ap: 'basic' } });
  assert.equal(full.pct, 100, 'SOH 0 같은 실제 값도 입력으로 본다'); assert.equal(full.rec.length + full.unk.length, 0);
  const gas = quality({ make: 'BMW', fuel: '가솔린', condition: {}, ev: {}, tesla: {} });
  assert.ok(!gas.rec.some(q => q.key.startsWith('ev.')) && !gas.unk.some(q => q.key.startsWith('tesla.')));
  assert.equal(quality({ make: 'Tesla', condition: {}, ev: {}, tesla: {} }, { photos: 3 }).rec[0].label, `사진 ${PHOTO_MIN}장 이상 (지금 3장)`);
  assert.equal(dur(0), ''); assert.equal(dur(30e3), '1분 미만'); assert.equal(dur(12 * 60e3), '12분'); assert.equal(dur(125 * 60e3), '2시간 5분');
  console.log('ok quality');
}

// 매입 위험 점검: 상담 정보·자체 기록만, 추정 값 없음
{
  const { buyRisk } = await import('../admin/js/inv-calc.js');
  const now = new Date('2026-12-19T03:00:00Z').getTime();
  const row = (sold, days, extra = {}) => ({ v: { model: 'Model Y' }, sold, days, hasBuyDate: true, f: { saleDate: sold ? '2026-12-01' : '' }, ...extra });
  const lead = { detail: { model: 'Model Y', year: '2019', km: '120,000 km', options: 'HW3 · SOH 82%', accident: '앞범퍼 교환' } };
  const r = buyRisk(lead, [row(false, 50), row(false, 10), row(true, 40)], undefined, now);
  const t = r.map(x => x.t).join('|');
  assert.match(t, /같은 모델 재고 2대, 그중 1대/); assert.match(t, /평균 판매 기간 40일/); assert.match(t, /7년차/); assert.match(t, /120,000km/); assert.match(t, /82%/); assert.match(t, /앞범퍼/);
  assert.ok(r.every((x, i) => i === 0 || !(x.lv === 'warn' && r[i - 1].lv === 'info')), '경고가 먼저');
  const q = buyRisk({ detail: { model: 'Model 3', year: '2024', km: '10,000 km' } }, [row(false, 5)], undefined, now).map(x => x.t).join('|');
  assert.match(q, /자체 판매 기록 없음/); assert.match(q, /배터리 건강도 미확인/); assert.doesNotMatch(q, /재고/);
  console.log('ok buyRisk');
}

// 차량별 고객 흐름 30일
{
  const { carFlow } = await import('../admin/js/inv-calc.js');
  const now = new Date('2026-12-19T03:00:00Z').getTime(), d = n => now - n * 864e5;
  const ev = [{ t: 'view', v: 'a', vid: 'x', at: d(1), src: { source: 'naver', medium: 'blog' } }, { t: 'view', v: 'a', vid: 'x', at: d(2), src: { source: 'naver', medium: 'blog' } }, { t: 'view', v: 'a', vid: 'y', at: d(3) },
    { t: 'share', v: 'a', at: d(1) }, { t: 'tel', v: 'a', at: d(1) }, { t: 'kakao', v: 'a', at: d(40) }, { t: 'share', v: 'b', at: d(1) }];
  const f = carFlow(ev, [{ type: 'visit', createdAt: d(2) }, { type: 'buy', createdAt: d(2) }], 'a', now);
  assert.deepEqual(f, { share: 1, contact: 1, visit: 1, src: [['naver / blog', 1], ['직접 접속', 1]] });
  console.log('ok carFlow');
}
