// 시장분석 화면 통합 테스트 (에뮬레이터 + functions + 모의 제공업체). 실행: tests/README.md
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:5520', OUT = process.env.OUT || '.', MOCK = 'http://127.0.0.1:5599';
const FS = 'http://127.0.0.1:8080', AU = 'http://127.0.0.1:9099', FN = 'http://127.0.0.1:5001/demo-partners/asia-northeast3/market';
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', KEY = 'mock-key-for-test-only';
const DOCS = `${FS}/v1/projects/demo-partners/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x).slice(0, 600)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: v };
const put = (p, d) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
const user = async email => (await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'test-pass-1', returnSecureToken: true }) })).json());
await fetch(`${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
await fetch(`${MOCK}/_set?mode=ok&gen=0&cut=0`);
const ad = await user('admin@partners.test'), cu = await user('cust@partners.test'), off = await user('off@partners.test');
await put(`users/${ad.localId}`, { role: 'admin', active: true, name: '테스트' }); await put(`users/${cu.localId}`, { role: 'customer', active: true }); await put(`users/${off.localId}`, { role: 'admin', active: false });
const CARS = [['Model Y', 'Long Range AWD', 2023, 35000, 3900], ['Model Y', 'RWD', 2023, 34000, 4800], ['Model X', 'Plaid', 2024, 1000, 14000]];
for (let i = 0; i < CARS.length; i++) { const [model, trim, year, km, price] = CARS[i]; await put(`vehicles/stk${i}`, { stockNo: `S-${i}`, isTest: false, stage: 'complete', make: 'Tesla', model, trim, year, km, price, status: 'available', published: false, deletedAt: null, rev: 1, createdAt: new Date(), updatedAt: new Date() }); }
await put('vehicleFinance/stk0', { purchasePrice: 3500, purchaseDate: '2026-11-01' });
const fn = async (data, tok) => { const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ data }) }); return { s: r.status, j: await r.json().catch(() => null) }; };
console.log('[서버 권한]');
for (const [n, t, e] of [['비로그인', null, 'UNAUTHENTICATED'], ['일반 계정', cu.idToken, 'PERMISSION_DENIED'], ['중지된 관리자', off.idToken, 'PERMISSION_DENIED']]) for (const a of ['status', 'refresh', 'setKey', 'get']) { const r = await fn({ action: a, provider: 'encarapi', key: 'x'.repeat(20) }, t); ck(`${n}: ${a} 차단`, r.j?.error?.status === e, r); }
ck('관리자: status 허용', (await fn({ action: 'status' }, ad.idToken)).s === 200);
await fn({ action: 'removeKey', provider: 'encarapi' }, ad.idToken);

const br = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run'] }), errs = [];
const A = await br.newPage(); await A.setViewport({ width: 1500, height: 950 }); A.on('pageerror', e => errs.push(e.message)); A.on('console', m => { if (m.type() === 'error' && !/favicon|status of 4|status of 5/.test(m.text())) errs.push(m.text()); });
const ext = []; A.on('request', r => { if (/encar|5599/.test(r.url())) ext.push(r.url()); });
const body = () => A.evaluate(() => document.querySelector('#page').innerText), shot = n => A.screenshot({ path: path.join(OUT, n + '.png'), fullPage: true });
const ahash = async h => { await A.evaluate(x => { location.hash = x; }, h); await wait(300); await A.waitForFunction(() => document.querySelector('.page:not([aria-busy]) .view, .page .note--bad'), { timeout: 20000 }); await wait(300); };
const until = async (re, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (re.test(await body())) return true; await wait(200); } return false; };
const click = async s => { await A.waitForSelector(s); await A.$eval(s, e => e.click()); };
const pick = async (s, v) => { await A.select(s, v); await wait(250); };
await A.goto(`${BASE}/admin/`, { waitUntil: 'networkidle0' }); await A.type('[name=email]', 'admin@partners.test'); await A.type('[name=pw]', 'test-pass-1'); await A.click('.btn--main'); await A.waitForSelector('.side', { timeout: 15000 }); await wait(1200);
console.log('[미연결 상태]');
ck('시장분석 상위 메뉴는 하나', await A.$$eval('.side__g', b => b.filter(x => /시장/.test(x.innerText)).length) === 1);
for (const [h, n] of [['market', '시장 현황'], ['market/prices', '시세 분석'], ['market/rivals', '경쟁 매물'], ['market/stock', '재고 경쟁력']]) { await ahash('#/' + h); const b = await body(); ck(`${n}: API 연결 필요, 가짜 시세 없음`, b.startsWith(n) && /API 연결 필요/.test(b) && (h === 'market/stock' || !/[0-9]{3,}만원/.test(b.split('직접 입력한')[0])), b.slice(0, 400)); }
await ahash('#/market'); await shot('mk0-none'); ck('직접 입력 기능 유지', !!await A.$('[data-add]'));
await ahash('#/market/buying'); ck('매입 전략: 미연결이어도 계산 가능', /API 매물 조회 필요|권장 매입 상한가/.test(await body()));
console.log('[키와 연결]');
await ahash('#/market/api'); ck('미연결 표시', /미연결/.test(await body())); await shot('mk1-api-none');
await A.type('[name=key]', 'wrong-key-000000'); await click('[data-keyform] button'); ck('키 등록됨(확인 전)', await until(/연결 확인 전/)); await wait(500);
await click('[data-test]'); ck('잘못된 키: 연결 실패와 원인', await until(/연결 실패[\s\S]*거부/), await body()); await wait(500);
await A.type('[name=key]', KEY); await click('[data-keyform] button'); ck('키 변경', await until(/연결 확인 전/)); await wait(500);
await click('[data-test]'); ck('연결 테스트 성공', await until(/연결됨/) && /필요한 항목이 모두/.test(await body())); ck('오류 기록 남음', /거부/.test(await body()));
ck('키가 화면에 없음', !(await A.content()).includes(KEY)); ck('테스트 서버 표시', /테스트 서버/.test(await body()));
const used = async () => +(await A.$eval('[aria-label="오늘 사용량"]', e => e.getAttribute('aria-valuenow'))); ck('호출량 2회 집계', await used() === 2, await used());
console.log('[조회와 분석]');
await ahash('#/market'); ck('조회 전에는 시세 없음', /조회한 매물이 없습니다/.test(await body())); await click('[data-refresh]'); ck('1,016대 조회', await until(/매물 1,016대 조회/)); await wait(400); const ov = await body();
ck('테스트 데이터 표시', /테스트 데이터입니다/.test(ov)); ck('출처와 마지막 갱신', /출처 엔카\(encar-api\.com\)/.test(ov) && /마지막 갱신/.test(ov)); ck('희망가와 실거래 구분', /실거래가가 아닙니다/.test(ov)); ck('기록 없는 변동은 표시하지 않음', /기록이 쌓인 뒤/.test(ov)); ck('기간 선택 5개', await A.$$eval('[aria-label="조회 기간"] button', b => b.length === 5)); ck('날짜별 기록 1일', /시장 변화[\s\S]*\d{4}-\d{2}-\d{2}\s+1,016대/.test(ov), ov.slice(ov.indexOf('시장 변화'), ov.indexOf('시장 변화') + 300));
const m1 = await A.$eval('.mk-card b', e => e.innerText); await click('[data-avg="1"]'); await wait(200); ck('중앙값·평균 전환', m1 !== await A.$eval('.mk-card b', e => e.innerText)); await click('[data-avg=""]'); await wait(200); await shot('mk2-overview');
await ahash('#/market/prices'); ck('모델·트림 미선택 안내', /모두 선택해야 동급/.test(await body())); await pick('[data-f=model]', 'Model Y'); await pick('[data-f=trim]', 'RWD'); ck('동급 통계', /비교 매물[\s\S]*최저 희망가[\s\S]*중앙 희망가/.test(await body()) && /표본 충분/.test(await body())); ck('미제공 항목 안내', /미확인인 항목.*사고 이력/.test(await body())); await shot('mk3-prices');
await pick('[data-f=gen]', '-'); await A.$eval('[data-f=y1]', e => { e.value = '2030'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(200); ck('결과 없음: 데이터 부족', /데이터 부족/.test(await body()));
await ahash('#/market/rivals'); ck('매물 목록 50대씩', await A.$$eval('.mk-tbl tbody tr', r => r.length) === 50); ck('매입 추천 아님 안내', /매입을 추천하는 것이 아닙니다/.test(await body())); await click('[data-only=cut]'); await wait(300); ck('가격 인하만', /▼/.test(await body())); await click('[data-only=low]'); await wait(300); await pick('[data-sort]', 'gap'); ck('동급보다 저렴한 매물', await A.$$eval('.mk-tbl tbody tr', r => r.length > 0 && r.every(x => /▼/.test(x.querySelector('[data-l="동급 대비"]').innerText)))); ck('원본 링크', await A.$$eval('.mk-tbl a', a => a.every(x => /^https:\/\/fem\.encar\.com\/cars\/detail\/\d+$/.test(x.href) && x.rel.includes('noopener')))); await shot('mk4-rivals');
await ahash('#/market/stock'); const sk = await body(); ck('재고 경쟁력 평가', /Model Y Long Range AWD[\s\S]*가격 경쟁력 우수/.test(sk) && /시장 가격보다 높음/.test(sk) && /비교 데이터 부족/.test(sk), sk); ck('예상 수익과 조정', /400만원/.test(sk) && /300만원/.test(sk), sk); ck('반영하지 않은 차이 명시', /반영되지 않았습니다/.test(sk)); await shot('mk5-stock');
await ahash('#/market/buying'); await pick('[data-c=model]', 'Model Y'); await pick('[data-c=trim]', 'RWD'); for (const [k, v] of [['year', 2023], ['km', 35000], ['sale', 4000], ['buy', 3600], ['repair', 50], ['prep', 60], ['ship', 20], ['tax', 70], ['margin', 200]]) { await A.$eval(`[data-c=${k}]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v); await wait(80); }
const by = await body(); ck('상한가 4,000-200-200=3,600, 이익 200, 수익률 5.3%', /3,600만원/.test(by) && /예상 이익\s*200만원/.test(by) && /5\.3%/.test(by), by.slice(0, 900)); ck('비교 대상 매물 표시', /비교 대상 매물 \d+대/.test(by) && /테스트 데이터/.test(by)); await shot('mk6-buying');
console.log('[갱신과 오류]');
await ahash('#/market/api'); const u1 = await used(); ck('전체 조회는 21회(50대씩)', u1 === 23, u1); await ahash('#/market'); await click('[data-refresh]'); await wait(1500); await ahash('#/market/api'); ck('5분 안의 재조회는 호출 없음', await used() === u1, await used());
for (let i = 0; i < 5; i++) { await ahash('#/market/rivals'); await ahash('#/market'); } await ahash('#/market/api'); ck('화면 이동은 호출 없음', await used() === u1); await shot('mk7-api-ok');
await A.reload({ waitUntil: 'networkidle0' }); await A.waitForSelector('.side', { timeout: 15000 }); await ahash('#/market/prices'); const kb = await body(); ck('새로고침 뒤에도 저장 자료 표시', /매물 1,016대 조회/.test(kb) && /서버에 저장된 자료/.test(kb), kb.slice(0, 300)); ck('저장 자료 요약 4항목', /누적 수집 매물\s*1,016대/.test(kb) && /현재 판매 확인 매물\s*1,016대/.test(kb) && /데이터 축적 기간\s*1일/.test(kb) && /마지막 갱신/.test(kb), kb.slice(0, 700)); ck('최신 데이터 불러오기 버튼(호출 수 표시)', /최신 데이터 불러오기 \(약 \d+회\)/.test(kb)); ck('날짜별 시세 표시', /날짜별 시세: 전체[\s\S]*\d{4}-\d{2}-\d{2}/.test(kb)); await ahash('#/market/api'); ck('새로고침은 호출 없음', await used() === u1, await used());
await A.evaluate(async () => { const D = await import('/admin/js/mkdata.js'); D.S.snap.at -= 6e5; }); await fetch(`${MOCK}/_set?mode=500`); await A.type('[name=key]', KEY); await click('[data-keyform] button'); await until(/연결 확인 전/); await wait(400); // 키를 다시 등록하면 서버 캐시가 비워진다
await ahash('#/market'); await click('[data-refresh]'); ck('조회 실패 원인 표시, 저장 자료 유지', await until(/갱신 실패. 이전에 확인한 자료[\s\S]*제공업체 오류\(500\)/), (await body()).slice(0, 300)); ck('실패해도 화면 유지', /모델별 시장 현황/.test(await body()) && !!await A.$('[data-refresh]'));
await fetch(`${MOCK}/_set?mode=ok&gen=0`); await click('[data-refresh]'); ck('다시 시도하면 복구', await until(/매물 1,016대 조회/));
await fetch(`${MOCK}/_set?mode=503`); await A.evaluate(async () => { const D = await import('/admin/js/mkdata.js'); D.S.err = { msg: '시험', at: 1 }; }); await ahash('#/market/rivals'); ck('갱신 실패 시 이전 자료 유지', /갱신 실패. 이전에 확인한 자료/.test(await body()) && await A.$$eval('.mk-tbl tbody tr', r => r.length) === 50);
await fetch(`${MOCK}/_set?mode=ok&gen=1&cut=2000`); await A.evaluate(async () => { (await import('/admin/js/mkdata.js')).S.err = null; }); await ahash('#/market/api'); await A.type('[name=key]', KEY); await click('[data-keyform] button'); await until(/연결 확인 전/); await wait(400); await click('[data-refresh]'); await until(/매물을? 1,016대/); await ahash('#/market/rivals'); const rv = await body(); ck('판매 종료 추정 4대, 중복 없이 누적 1,020대', /판매 종료 추정 4대/.test(rv) && /판매 완료로 확정할 수 없습니다/.test(rv), rv.slice(0, 300));
await ahash('#/market/prices'); ck('누적·현재 매물 구분', /누적 수집 매물\s*1,020대/.test(await body()) && /현재 판매 확인 매물\s*1,016대/.test(await body()), (await body()).slice(0, 600)); await ahash('#/market/rivals'); await click('[data-only=cut]'); await wait(300); const cb = await body(); ck('가격 인하만 보기', /매물 (1[0-9]|[2-9]\d)대/.test(cb)); ck('가격 이력 표시(첫 가격 → 인하)', /1회 변경/.test(cb) && await A.$$eval('.mk-hist', d => d.length > 0)); await A.$eval('.mk-hist summary', e => e.click()); await wait(200); ck('이력 펼치면 날짜별 가격', await A.$eval('.mk-hist', d => d.open && d.querySelectorAll('li').length === 2 && /▼/.test(d.innerText))); await shot('mk8-history'); await click('[data-only=""]'); await wait(200); await click('[data-only=new]'); await wait(300); ck('신규만 보기', /매물 4대/.test(await body()));
console.log('[한도와 노출]');
await fetch(`${MOCK}/_set?mode=ok&gen=0`); await fn({ action: 'setCap', provider: 'encarapi', day: 10 }, ad.idToken); await ahash('#/market/api'); ck('한도 단계 표시', /90% 도달|한도 도달|70% 도달/.test(await body()), (await body()).slice(0, 500));
const h0 = (await (await fetch(`${MOCK}/_set`)).json()).hits; for (let i = 0; i < 15; i++) await fn({ action: 'test', provider: 'encarapi' }, ad.idToken); const over = await fn({ action: 'test', provider: 'encarapi' }, ad.idToken); ck('한도를 넘으면 서버가 거절', over.j?.error?.details?.code === 'quota', over); const h1 = (await (await fetch(`${MOCK}/_set`)).json()).hits; ck('한도를 넘는 외부 호출 없음', h1 - h0 <= 10, h1 - h0);
await ahash('#/market'); await ahash('#/market/api'); ck('100% 표시', /한도 도달/.test(await body())); await shot('mk8-limit'); ck('브라우저가 외부 API를 직접 부르지 않음', ext.filter(u => !/detail/.test(u)).length === 0, ext);
ck('호출량 문서는 관리자 브라우저도 접근 불가', (await fetch(`${DOCS}/marketQuota/encarapi`, { headers: { Authorization: `Bearer ${ad.idToken}` } })).status === 403); ck('설정 문서에 키 없음', !(await (await fetch(`${DOCS}/marketApi/config`, { headers: OWN })).text()).includes(KEY)); ck('저장 매물·통계는 관리자 브라우저도 직접 접근 불가', (await fetch(`${DOCS}/marketData/encarapi/parts/0`, { headers: { Authorization: `Bearer ${ad.idToken}` } })).status === 403 && (await fetch(`${DOCS}/marketDaily/encarapi_${new Date(Date.now() + 324e5).toISOString().slice(0, 7)}`, { headers: { Authorization: `Bearer ${ad.idToken}` } })).status === 403); const sd = await (await fetch(`${DOCS}/marketData/encarapi/parts/0`, { headers: OWN })).text(); ck('매물은 서버 DB에 저장, 키는 없음', sd.includes('38000') && !sd.includes(KEY));
console.log('[모바일]');
await A.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); for (const h of ['market', 'market/prices', 'market/rivals', 'market/stock', 'market/buying', 'market/api']) { await ahash('#/' + h); const w = await A.evaluate(() => document.documentElement.scrollWidth); ck(`${h} 가로 넘침 없음`, w <= 390, w); if (/rivals|market$/.test(h)) await A.screenshot({ path: path.join(OUT, `mk9-m-${h.replace('/', '-')}.png`) }); }
ck('브라우저 오류 없음', errs.length === 0, [...new Set(errs)]);
console.log(`\n${pass}개 통과, ${fail}개 실패`); await br.close(); process.exit(fail ? 1 : 0);
