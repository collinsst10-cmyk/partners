// 시장분석 서버 로직 테스트(외부 통신 없음). 실행: node tests/market.test.mjs
import assert from 'node:assert';
import { createService } from '../functions/lib/service.js';
import { memoryStore } from '../functions/lib/store.js';
import { memorySecrets, secretManager } from '../functions/lib/secrets.js';
import { encarapi } from '../functions/lib/providers/encarapi.js';
import { listing, trimOf, genOf, modelOf } from '../functions/lib/normalize.js';
import { stats, peers, confidence, buyCalc, compete, gapOf, diff, valueCompare } from '../admin/js/mkcalc.js';
let n = 0, bad = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.message); } };
const KEY = 'test_key_SECRET_0001', ME = { uid: 'a', email: 'admin@partners.test' };
const car = (i, o = {}) => ({ Id: String(38000000 + i), Manufacturer: '테슬라', Model: '모델 Y', Badge: 'Long Range AWD', Price: 4000 + i, Year: 202303, Mileage: 30000, SellType: '일반', OfficeCityState: '경기', ...o });
function make({ total = 1016, size = 500, handler, gen = car, store: shared } = {}) {
  let T = Date.UTC(2026, 11, 2, 5), calls = []; const store = shared || memoryStore(), secrets = memorySecrets();
  const fetch = async (u, o) => {
    calls.push({ u: String(u), h: o.headers }); const p = u.searchParams, page = +p.get('page'), count = Math.min(size, +p.get('count'));
    const r = handler?.(calls.length, page, count); if (r instanceof Error) throw r; if (r) return r;
    const from = page * count, items = Array.from({ length: Math.max(0, Math.min(count, total - from)) }, (_, i) => gen(from + i)).filter(Boolean);
    return new Response(JSON.stringify({ total, page, count: items.length, results: items }), { headers: { 'x-ratelimit-limit': '100', 'x-ratelimit-remaining': String(100 - calls.length) } });
  };
  const svc = createService({ store, secrets, fetch, now: () => T });
  return { svc, store, secrets, calls, run: (a, x) => svc.run(a, x, ME), tick: ms => { T += ms; } };
}
const code = async (p, c) => assert.equal(await p.then(() => 'none', e => e.code), c);
const res = (s, b = {}, h) => new Response(JSON.stringify(b), { status: s, headers: h });

console.log('[연결과 키]');
await t('키 없이 조회하면 외부 호출 없이 거절', async () => { const m = make(); await code(m.run('refresh', {}), 'no-key'); assert.equal(m.calls.length, 0); });
await t('키는 응답과 저장 기록 어디에도 남지 않음', async () => { const m = make(); await m.run('setKey', { provider: 'encarapi', key: KEY }); const r = await m.run('test', {}); assert.ok(!JSON.stringify([r, await m.run('status'), await m.store.config(), await m.store.quota('encarapi')]).includes(KEY)); assert.equal(m.calls[0].h['x-api-key'], KEY); assert.ok(!m.calls[0].u.includes(KEY)); });
await t('잘못된 키 형식 거절', async () => { const m = make(); for (const k of ['', 'a b c d e f g h i', 'x'.repeat(300), null]) await code(m.run('setKey', { provider: 'encarapi', key: k }), 'bad-request'); });
await t('준비되지 않은 업체·없는 동작 거절', async () => { const m = make(); await code(m.run('setKey', { provider: 'xapi', key: KEY }), 'not-ready'); await code(m.run('constructor', {}), 'bad-request'); await code(m.run('setAuto', { on: true }), 'policy'); });
await t('연결 테스트는 1회만 쓰고 응답 구조를 돌려줌', async () => { const m = make(); await m.run('setKey', { provider: 'encarapi', key: KEY }); const r = await m.run('test', {}); assert.equal(r.total, 1016); assert.deepEqual(r.missing, []); assert.equal(m.calls.length, 1); assert.ok(m.calls[0].u.includes('manufacturer=Tesla') && m.calls[0].u.includes('count=1')); });
await t('상태: 미연결 → 확인 전 → 연결 → 실패', async () => { let f = false; const m = make({ handler: () => f ? res(500) : null }); const st = async () => (await m.run('status')).providers[0].state; assert.equal(await st(), 'none'); await m.run('setKey', { provider: 'encarapi', key: KEY }); assert.equal(await st(), 'untested'); await m.run('test', {}); assert.equal(await st(), 'ok'); f = true; m.tick(1000); await code(m.run('test', {}), 'upstream'); assert.equal(await st(), 'fail'); });

console.log('[조회와 캐시]');
const ready = async o => { const m = make(o); await m.run('setKey', { provider: 'encarapi', key: KEY }); return m; };
await t('1,016대는 3회로 전부 조회', async () => { const m = await ready(); const r = await m.run('refresh', {}); assert.equal(r.items.length, 1016); assert.equal(r.calls, 3); assert.equal(r.source, '엔카'); });
await t('같은 날 재요청과 동시 요청은 외부 호출 없음(전부 받은 자료는 그날 하루 사용)', async () => { const m = await ready(); await Promise.all([m.run('refresh', {}), m.run('refresh', {}), m.run('refresh', {})]); assert.equal(m.calls.length, 3); m.tick(299e3); assert.equal((await m.run('refresh', {})).cached, true); assert.equal(m.calls.length, 3); m.tick(8 * 36e5); assert.equal((await m.run('refresh', {})).cached, true); assert.equal((await m.run('get', {})).items.length, 1016); assert.equal(m.calls.length, 3); m.tick(864e5); await m.run('refresh', {}); assert.equal(m.calls.length, 6); });
await t('화면 열기(get)는 외부 호출 없음', async () => { const m = await ready(); await m.run('get', {}); assert.equal(m.calls.length, 0); });
await t('페이지가 밀려 겹친 매물은 한 번만', async () => { const m = await ready({ total: 600, handler: (c, page) => page === 1 ? res(200, { total: 600, page, results: Array.from({ length: 100 }, (_, i) => car(i)) }) : null }); assert.equal((await m.run('refresh', {})).items.length, 500); });
await t('오류가 나도 앞선 결과를 지우지 않고 기록', async () => { let f = false; const m = await ready({ handler: () => f ? res(500) : null }); await m.run('refresh', {}); f = true; await m.run('test', {}).catch(() => {}); assert.equal((await m.run('get', {})).items.length, 1016); const e = (await m.run('status')).providers[0].errors; assert.equal(e.length, 1); assert.equal(e[0].code, 'upstream'); });

await t('업체가 50대씩만 줘도 전부 조회(1,114대 23회)', async () => { const m = await ready({ total: 1114, size: 50 }); const r = await m.run('refresh', {}); assert.equal(r.items.length, 1114); assert.equal(r.calls, 23); assert.equal(r.complete, true); assert.equal((await m.run('status')).providers[0].perRefresh, 23); });
await t('일부만 확보하면 완전하지 않음으로 표시', async () => { const m = await ready({ total: 1114, size: 50, handler: (c, page) => page >= 3 ? res(200, { total: 1114, page, results: [] }) : null }); const r = await m.run('refresh', {}); assert.equal(r.items.length, 150); assert.equal(r.complete, false); });
await t('중간에 실패하면 받은 페이지부터 이어서 조회', async () => { let f = true; const m = await ready({ total: 500, size: 50, handler: (c, page) => f && page === 6 ? res(500) : null }); await code(m.run('refresh', {}), 'upstream'); f = false; const r = await m.run('refresh', {}); assert.equal(r.items.length, 500); assert.equal(m.calls.length, 11); });
await t('진단은 원문과 키 없이 1회', async () => { const m = await ready(); const r = await m.run('probe', { page: 0 }); assert.equal(r.len, 50); assert.equal(m.calls.length, 1); assert.ok(!JSON.stringify(r).includes(KEY)); });

console.log('[누적 저장]');
const D0 = Date.UTC(2026, 11, 2, 5), keyed = async o => { const m = make(o); await m.run('setKey', { provider: 'encarapi', key: KEY }); return m; };
await t('서버를 다시 띄워도 저장 자료를 호출 없이 보여줌', async () => { const m = await ready(); await m.run('refresh', {}); const n = make({ store: m.store }), r = await n.run('get', {}); assert.equal(r.items.length, 1016); assert.equal(r.stored.count, 1016); assert.equal(r.stored.active, 1016); assert.equal(r.stored.firstAt, D0); assert.equal(n.calls.length, 0); });
await t('같은 매물은 한 번만 저장(출처+고유번호)', async () => { const m = await ready(); await m.run('refresh', {}); m.tick(864e5); await m.run('refresh', {}); const d = await m.store.data('encarapi'); assert.equal(d.items.length, 1016); assert.equal(new Set(d.items.map(x => x.provider + x.id)).size, 1016); assert.equal(d.meta.prevAt, D0); });
await t('가격이 바뀔 때만 이력을 더함', async () => { let cut = 0; const m = await ready({ gen: i => car(i, { Price: 4000 + i - (i < 10 ? cut : 0) }) }); await m.run('refresh', {}); m.tick(864e5); await m.run('refresh', {}); cut = 100; m.tick(864e5); const r = await m.run('refresh', {}); const a = r.items.find(x => x.id === '38000000'), b = r.items.find(x => x.id === '38000500'); assert.deepEqual(a.hist.map(h => h.p), [4000, 3900]); assert.equal(a.firstPrice, 4000); assert.equal(a.first, D0); assert.equal(b.hist.length, 1); assert.equal(r.daily.at(-1).cut, 10); });
await t('전부 받은 조회에서 빠진 매물만 판매 종료로 표시', async () => { let n = 1016, part = false; const m = await ready({ handler: (c, page) => part && page > 0 ? res(200, { total: 1016, page, results: [] }) : null, gen: i => i < n ? car(i) : null }); await m.run('refresh', {}); n = 1000; m.tick(864e5); let r = await m.run('refresh', {}); assert.equal(r.stored.active, 1000); assert.equal(r.items.find(x => x.id === '38001010').goneAt, r.at); n = 1016; part = true; m.tick(864e5); r = await m.run('refresh', {}); assert.equal(r.complete, false); assert.equal(r.stored.active, 1000); assert.equal(r.items.filter(x => !x.active).length, 16); n = 1016; part = false; m.tick(864e5); r = await m.run('refresh', {}); assert.equal(r.stored.active, 1016); assert.equal(r.items.find(x => x.id === '38001010').goneAt, null); });
await t('보관 기한(30일)이 지나면 매물은 지우고 날짜별 통계는 남김', async () => { const m = await ready(); await m.run('refresh', {}); m.tick(31 * 864e5); const r = await m.run('get', {}); assert.equal(r.items.length, 0); assert.equal((await m.store.data('encarapi')).items.length, 0); assert.equal(r.daily.length, 1); assert.equal(r.daily[0].models['Model Y'].n, 1016); assert.ok(!JSON.stringify(r.daily).includes('38000')); assert.equal(m.calls.length, 3); });
await t('날짜별 통계: 같은 날은 하나로, 모델·트림별 시세', async () => { const m = await ready(); await m.run('refresh', {}); m.tick(36e5); const r = await m.run('refresh', {}); assert.equal(r.cached, true); assert.equal(r.daily.length, 1); const d = r.daily[0]; assert.equal(d.day, '2026-12-02'); assert.equal(d.runs, 1); assert.equal(d.added, 0); assert.equal(d.trims['Model Y|Long Range AWD'].n, 1016); assert.equal(d.all.med, 4507.5); m.tick(864e5); assert.equal((await m.run('refresh', {})).daily.length, 2); });
await t('조회에 실패해도 저장 자료 유지', async () => { let f = false; const m = await ready({ handler: () => f ? res(500) : null }); await m.run('refresh', {}); f = true; m.tick(864e5); await code(m.run('refresh', {}), 'upstream'); const r = await m.run('get', {}); assert.equal(r.items.length, 1016); assert.equal(r.at, D0); });
await t('키를 바꾸면 5분 안이라도 새로 조회', async () => { const m = await ready(); await m.run('refresh', {}); m.tick(1e3); await m.run('setKey', { provider: 'encarapi', key: KEY }); m.tick(1e3); assert.equal((await m.run('refresh', {})).cached, false); assert.equal(m.calls.length, 6); });
await t('저장 자료에 키 없음', async () => { const m = await ready(); await m.run('refresh', {}); assert.ok(!JSON.stringify([...m.store.raw]).includes(KEY)); });

console.log('[오류 처리]');
for (const [s, c] of [[401, 'bad-key'], [403, 'bad-key'], [429, 'rate-limited'], [400, 'upstream'], [502, 'upstream']]) await t(`${s} → ${c}`, async () => { const m = await ready({ handler: () => res(s, { error: KEY }) }); await code(m.run('refresh', {}), c); assert.equal(m.calls.length, 1); assert.ok(!JSON.stringify(await m.run('status')).includes(KEY)); });
await t('503은 한 번만 다시 시도', async () => { const m = await ready({ handler: () => res(503) }); await code(m.run('refresh', {}), 'upstream'); assert.equal(m.calls.length, 2); });
await t('시간 초과·통신 실패', async () => { const e = new Error('x'); e.name = 'TimeoutError'; await code((await ready({ handler: () => e })).run('refresh', {}), 'timeout'); await code((await ready({ handler: () => new Error(KEY) })).run('refresh', {}), 'upstream'); });
await t('429 뒤에는 그날 더 호출하지 않음', async () => { const m = await ready({ handler: () => res(429) }); await code(m.run('refresh', {}), 'rate-limited'); await code(m.run('refresh', {}), 'quota'); assert.equal(m.calls.length, 1); m.tick(864e5); await code(m.run('refresh', {}), 'rate-limited'); });
await t('형식이 다른 응답·다른 브랜드 응답은 쓰지 않음', async () => { for (const b of [{}, [], { total: 1 }, { total: 2, results: [{ a: 1 }, { b: 2 }] }, { total: 1, results: [car(1, { Manufacturer: '현대' })] }]) await code((await ready({ handler: () => res(200, b) })).run('refresh', {}), 'format'); });
await t('매물 수가 비정상적으로 많으면 중단', async () => { const m = await ready({ total: 100000 }); await code(m.run('refresh', {}), 'format'); assert.equal(m.calls.length, 1); });

console.log('[호출량]');
await t('일 한도 100회를 넘지 않음', async () => { const m = await ready({ handler: () => res(500) }); let ok = 0; for (let i = 0; i < 130; i++) await m.run('test', {}).catch(e => e.code === 'upstream' && ok++); assert.equal(m.calls.length, 100); assert.equal(ok, 100); });
await t('동시에 요청해도 한도를 넘지 않음', async () => { const m = await ready({ handler: () => res(500) }); await Promise.allSettled(Array.from({ length: 150 }, () => m.run('test', {}))); assert.equal(m.calls.length, 100); });
await t('월 한도 3,000회를 넘지 않음', async () => { const m = await ready({ handler: () => res(500) }); for (let d = 0; d < 31; d++) { for (let i = 0; i < 101; i++) await m.run('test', {}).catch(() => {}); m.tick(864e5); } const q = await m.store.quota('encarapi'); assert.ok(m.calls.length <= 3100); m.tick(0); assert.ok(q.monthUsed <= 3000); });
await t('자정(UTC)에 일 사용량 초기화', async () => { const m = await ready(); await m.run('test', {}); assert.equal((await m.run('status')).providers[0].quota.day.used, 1); m.tick(864e5); const q = (await m.run('status')).providers[0].quota; assert.equal(q.day.used, 0); assert.equal(q.month.used, 1); });
await t('한도는 낮출 수만 있음', async () => { const m = await ready({ handler: () => res(500) }); await code(m.run('setCap', { day: 101 }), 'bad-request'); await m.run('setCap', { day: 4 }); for (let i = 0; i < 9; i++) await m.run('test', {}).catch(() => {}); assert.equal(m.calls.length, 4); });
await t('응답 머리글의 잔여량이 적으면 그 값에 맞춤', async () => { const m = await ready({ handler: () => res(200, { total: 1, results: [car(1)] }, { 'x-ratelimit-limit': '100', 'x-ratelimit-remaining': '20' }) }); await m.run('test', {}); const q = (await m.run('status')).providers[0].quota; assert.equal(q.day.used, 80); assert.equal(q.day.level, 70); });
await t('남은 호출로 끝까지 못 받으면 1회만 쓰고 중단', async () => { const m = await ready(); await m.run('setCap', { day: 2 }); await code(m.run('refresh', {}), 'quota'); assert.equal(m.calls.length, 1); });
await t('70·90·100% 구분', async () => { const m = await ready({ handler: () => res(500) }); await m.run('setCap', { day: 10 }); const L = []; for (let i = 0; i < 10; i++) { await m.run('test', {}).catch(() => {}); L.push((await m.run('status')).providers[0].quota.day.level); } assert.deepEqual(L, [0, 0, 0, 0, 0, 0, 70, 70, 90, 100]); });

console.log('[정규화]');
await t('모델·등급·세대', () => { assert.equal(modelOf('모델 3'), 'Model 3'); assert.equal(modelOf('Model Y'), 'Model Y'); assert.equal(modelOf('사이버트럭'), 'Cybertruck'); assert.equal(trimOf('Performance AWD'), 'Performance'); assert.equal(trimOf('롱 레인지 AWD'), 'Long Range AWD'); assert.equal(trimOf('Standard Range Plus RWD'), 'Standard Range Plus'); assert.equal(trimOf('RWD'), 'RWD'); assert.equal(trimOf('100D'), '100D'); assert.equal(trimOf('P100D'), 'P100D'); assert.equal(trimOf('Plaid'), 'Plaid'); assert.equal(trimOf('기본형'), null); assert.equal(trimOf('프리미엄 RWD'), 'Premium RWD'); assert.equal(trimOf('프리미엄 롱 레인지 AWD'), 'Premium Long Range AWD'); assert.equal(trimOf('L AWD'), 'L AWD'); assert.equal(trimOf('스탠다드 RWD'), 'Standard RWD'); assert.equal(trimOf('스탠다드 레인지 RWD'), 'Standard Range'); assert.equal(listing({ id: 1, price: 4000, sellType: '리스' }).deal, 'lease'); assert.equal(listing({ id: 1, price: 4000, sellType: '일반' }).deal, null); assert.equal(genOf('모델 3 하이랜드'), '하이랜드'); assert.equal(genOf('모델 Y'), null); });
await t('없는 값은 추정하지 않음', () => { const x = listing({ provider: 'p', id: 1, model: '모델 3', yearMonth: 202405, price: 4000 }); assert.equal(x.gen, null); assert.equal(x.trim, null); assert.equal(x.km, null); assert.equal(x.listedAt, null); assert.equal(x.year, 2024); assert.equal(x.month, 5); });
await t('상담가 표시용 가격 구분', () => { for (const p of [0, 9999, 99999, 100]) assert.equal(listing({ id: 1, price: p }).priceOdd, true); assert.equal(listing({ id: 1, price: 4390 }).priceOdd, false); });
await t('가격 인하 값은 객체와 문자열 모두 처리', () => { for (const d of [{ previousPrice: 4500, droppedAt: '2026-11-29T20:00:00.000Z' }, JSON.stringify({ previousPrice: 4500, droppedAt: '2026-11-30' })]) { const x = encarapi.parse({ total: 1, results: [car(1, { priceDrop: d })] }).items[0]; assert.equal(x.prevPrice, 4500); assert.equal(x.dropAt, '2026-11-30'); } assert.equal(encarapi.parse({ total: 1, results: [car(1, { priceDrop: 'yes' })] }).items[0].prevPrice, null); });
await t('이상한 매물 번호로 링크를 만들지 않음', () => { assert.equal(encarapi.parse({ total: 1, results: [car(1, { Id: '"><script>' })] }).items[0].url, null); });

console.log('[분석]');
const L = (o = {}) => ({ provider: 'e', id: String(Math.random()), model: 'Model Y', trim: 'RWD', gen: null, year: 2023, km: 30000, price: 4000, ...o });
await t('중앙값·평균·사분위', () => { const s = stats([1, 2, 3, 4, 100].map(price => L({ price }))); assert.equal(s.med, 3); assert.equal(s.avg, 22); assert.equal(s.q1, 2); assert.equal(s.q3, 4); assert.equal(stats([]).n, 0); });
await t('이상 가격·리스·렌트는 시세에서 제외', () => { assert.equal(stats([L(), L({ priceOdd: true }), L({ deal: 'lease' }), L({ price: null })]).n, 1); });
await t('동급 비교: 모델·등급·세대·연식·주행거리', () => { const me = L({ id: 'me' }), all = [me, L(), L({ trim: 'Performance' }), L({ gen: '주니퍼' }), L({ year: 2021 }), L({ km: 90000 }), L({ km: null }), L({ model: 'Model 3' }), L({ year: 2024 })]; assert.equal(peers(all, me).length, 2); });
await t('등급이 미확인이면 비교하지 않음', () => assert.equal(peers([L({ trim: null }), L({ trim: null })], L({ trim: null })).length, 0));
await t('표본 신뢰도', () => assert.deepEqual([0, 2, 4, 5, 14, 15, 30].map(x => confidence(x, 5).k), ['none', 'low', 'low', 'mid', 'mid', 'high', 'high']));
await t('매입 상한가와 예상 이익', () => { const r = buyCalc({ sale: 4500, buy: 4000, repair: 50, prep: 60, ship: 20, tax: 70, target: 200 }); assert.equal(r.cost, 200); assert.equal(r.cap, 4100); assert.equal(r.profit, 300); assert.ok(Math.abs(r.rate - 300 / 4200) < 1e-9); assert.equal(buyCalc({ sale: null, buy: 1, target: 1 }).cap, null); });
await t('경쟁력: 표본이 부족하면 평가하지 않음', () => { const C = { min: 5, low: -3, high: 3 }, s = (n, med) => ({ n, med }); assert.equal(compete(3800, s(4, 4000), C).k, 'none'); assert.equal(compete(3800, s(5, 4000), C).k, 'good'); assert.equal(compete(4000, s(5, 4000), C).k, 'even'); assert.equal(compete(4300, s(5, 4000), C).k, 'high'); assert.equal(compete(null, s(9, 4000), C).k, 'none'); });
await t('동급 대비 차이', () => { const all = [1, 2, 3, 4, 5].map(i => L({ price: 4000 })), x = L({ price: 3600 }); assert.equal(gapOf([...all, x], x, 5).diff, -400); assert.equal(gapOf([x], x, 5), null); });
await t('직전 조회와 비교: 신규, 조회되지 않음, 가격 변화', () => { const a = [L({ id: '1' }), L({ id: '2', price: 4000 })], b = [L({ id: '2', price: 3900 }), L({ id: '3' })], d = diff(a, b); assert.deepEqual([d.added.size, d.gone.length, d.cut.size], [1, 1, 1]); });

console.log('[가격 경쟁력 자동 비교]');
{ const it = (trim, year, km, price, x = {}) => ({ model: 'Model 3', trim, year, km, price, priceOdd: false, deal: null, ...x }), car = { model: 'Model 3', trim: 'Long Range', year: 2022, km: 50000 };
  await t('같은 트림·연식 ±1·주행 ±2만 km 3대 이상이면 트림 기준', () => { const r = valueCompare([it('Long Range', 2022, 40000, 3800), it('Long Range', 2023, 60000, 4000), it('Long Range', 2021, 55000, 3600), it('Long Range', 2022, 90000, 3000), it('Performance', 2022, 50000, 4500)], car); assert.equal(r.scope, 'trim'); assert.equal(r.n, 3); assert.equal(r.med, 3800); assert.ok(r.cond.includes('Long Range')); });
  await t('트림 기준이 3대 미만이면 같은 모델·연식으로 넓힘', () => { const r = valueCompare([it('Long Range', 2022, 40000, 3800), it('Performance', 2022, 50000, 4500), it('Standard', 2023, 30000, 3300)], car); assert.equal(r.scope, 'model'); assert.equal(r.n, 3); assert.ok(r.cond.includes('전체 트림')); });
  await t('넓혀도 3대 미만·상담가·다른 연식은 비교하지 않음', () => { assert.equal(valueCompare([it('Long Range', 2022, 40000, 3800), it('Long Range', 2022, 40000, 9999, { priceOdd: true }), it('Long Range', 2019, 40000, 2500)], car), null); });
}
console.log('[비밀 저장소]');
await t('새 키를 추가한 뒤 예전 버전을 폐기', async () => {
  const log = []; let vs = [{ name: 'projects/p/secrets/s/versions/1' }];
  const f = async (u, o = {}) => { u = String(u); log.push(`${o.method || 'GET'} ${u.split('/secrets')[1] || 'token'}`); if (u.includes('metadata')) return res(200, { access_token: 't', expires_in: 3600 }); if (u.includes(':addVersion')) { vs = [...vs, { name: 'projects/p/secrets/s/versions/2' }]; return res(200, {}); } if (u.includes(':destroy')) { const k = u.match(/versions\/(\d+)/)[1]; vs = vs.filter(v => !v.name.endsWith('/' + k)); return res(200, {}); } if (u.includes(':access')) return res(200, { payload: { data: Buffer.from('k2').toString('base64') } }); return res(200, { versions: vs }); };
  const s = secretManager('p', { fetch: f }); await s.set('encarapi', 'k2'); assert.equal(await s.get('encarapi'), 'k2'); assert.deepEqual(vs.map(v => v.name.slice(-1)), ['2']); assert.ok(log.findIndex(x => x.includes(':addVersion')) < log.findIndex(x => x.includes(':destroy')));
});
await t('보관함이 없으면 설정 안내', async () => { const f = async u => String(u).includes('metadata') ? res(200, { access_token: 't', expires_in: 3600 }) : res(404); await code(secretManager('p', { fetch: f }).set('encarapi', 'k'), 'secret-setup'); });
console.log(`\n${n}개 통과, ${bad}개 실패`); process.exitCode = bad ? 1 : 0;
