// 매물관리 통합 흐름(v5.50): 매입 접수 → 매입 확정 → 차량 생성 → 가격 변경(비교·사유) → 판매 완료 → 손익 확정 → 오너 초대(중복 방지).
// 에뮬레이터(auth·firestore·storage)와 사이트(node tests/serve.cjs)를 켜고 실행. 에뮬레이터 데이터를 지운다.
// BASE FS_PORT AU_PORT BROWSER OUT, 브라우저가 Firebase SDK 를 못 받는 환경은 FB_DIR(firebase@13.4.0 설치 폴더)로 대신 준다
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.env.BASE || 'http://127.0.0.1:5520', OUT = process.env.OUT || '.';
const FS = `http://127.0.0.1:${process.env.FS_PORT || 8080}`, AU = `http://127.0.0.1:${process.env.AU_PORT || 9099}`;
const DOCS = `${FS}/v1/projects/demo-partners/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x).slice(0, 300)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: v } : { doubleValue: v }) : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: v };
const un = f => f == null ? f : 'stringValue' in f ? f.stringValue : 'integerValue' in f ? +f.integerValue : 'doubleValue' in f ? f.doubleValue : 'booleanValue' in f ? f.booleanValue : 'nullValue' in f ? null : 'mapValue' in f ? Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, x]) => [k, un(x)])) : 'arrayValue' in f ? (f.arrayValue.values || []).map(un) : f.timestampValue || f;
const put = (p, d) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
const doc = async p => { const j = await (await fetch(`${DOCS}/${p}`, { headers: OWN })).json(); return j.fields ? un({ mapValue: { fields: j.fields } }) : null; };
const col = async p => ((await (await fetch(`${DOCS}/${p}?pageSize=300`, { headers: OWN })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...un({ mapValue: { fields: d.fields || {} } }) }));

await fetch(`${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
const su = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'boss@partners.test', password: 'test-pass-1', returnSecureToken: true }) })).json();
await put(`users/${su.localId}`, { role: 'admin', active: true, owner: true, name: '대표' });
await put('dealerProfiles/main', { name: '테스트 딜러', title: '대표', phone: '010-0000-0000', hours: '10:00-19:00', address: '주소', company: '상사', companyAddress: 'a', companyPhone: '02-000-0000', employeeNo: '1' });
await put('homepageSettings/main', { analytics: true, formsOpen: true });
await put('appSettings/inventory', { minProfit: 200 });
const now = new Date();
await put('leads/sellLead01', { type: 'sell', status: 'talk', name: '김매도', phone: '01012345678', origin: 'site', createdAt: now, detail: { model: 'Model Y', year: '2022', km: '45,000 km', trim: 'Long Range', color: '흰색 / 내장 검정', price: '3,900만원' } });
await put('customers/cust01', { name: '박구매', phone: '01099998888', stage: 'contract', createdAt: now });

const FB = process.env.FB_DIR;
const br = await puppeteer.launch({ executablePath: process.env.BROWSER || '/opt/pw-browsers/chromium', headless: true, args: ['--no-sandbox', '--window-size=1440,900'] });
const A = await br.newPage(); await A.setViewport({ width: 1440, height: 900 });
const errs = []; A.on('pageerror', e => errs.push(e.message));
if (FB) { await A.setRequestInterception(true); A.on('request', r => { const u = r.url(), m = u.match(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/); if (m) return r.respond({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(path.join(FB, 'node_modules/firebase', m[1])) }); if (/^https:\/\/[^/]*(jsdelivr|googleapis|googletagmanager|gvt1)/.test(u)) return r.abort(); r.continue(); }); }
const ok = async () => { await A.waitForSelector('dialog[open] [data-ok]'); await A.$$eval('dialog[open] [data-ok]', b => b.at(-1).click()); await wait(400); };
const form = async (vals) => { await A.waitForSelector('dialog[open] form'); await A.evaluate(v => { const f = [...document.querySelectorAll('dialog[open] form')].at(-1); for (const [k, x] of Object.entries(v)) { f.elements[k].value = x; f.elements[k].dispatchEvent(new Event('input', { bubbles: true })); } f.requestSubmit(); }, vals); await wait(700); };
const txt = s => A.$eval(s, e => e.innerText).catch(() => '');
const toast = async re => { for (let i = 0; i < 60; i++) { const t = await txt('#toast'); if (re.test(t)) return true; await wait(200); } return false; };

await A.goto(`${BASE}/admin/#/vehicles/purchase`); await A.waitForSelector('#lf');
await A.$eval('#lf', f => { f.email.value = 'boss@partners.test'; f.pw.value = 'test-pass-1'; f.requestSubmit(); });
await A.waitForSelector('[data-buy]', { timeout: 20000 });

console.log('\n[매입 확정]');
await A.click('[data-buy="sellLead01"]'); await form({ purchasePrice: '3700', purchaseDate: '2026-11-01' });
await A.waitForFunction(() => /#\/vehicles\/[a-z0-9]{12}$/.test(location.hash), { timeout: 20000 }).catch(() => {});
const vid = await A.evaluate(() => location.hash.split('/').pop());
ck('매입 확정 후 차량 등록 화면으로 이동', /^[a-z0-9]{12}$/.test(vid), vid);
const v0 = await doc(`vehicles/${vid}`), f0 = await doc(`vehicleFinance/${vid}`), l0 = await doc('leads/sellLead01');
ck('보유 차량 초안: 판매 준비 중·비공개, 상담 차량 정보 재사용', v0?.status === 'preparing' && v0?.published === false && v0?.model === 'Model Y' && v0?.year === 2022 && v0?.km === 45000, v0 && [v0.status, v0.published, v0.model, v0.year, v0.km]);
ck('매입 원가 자동 등록(관리자 전용)', f0?.purchasePrice === 3700 && f0?.purchaseDate === '2026-11-01' && f0?.sellerLeadId === 'sellLead01', f0);
ck('상담은 매입 완료, 차량 연결', l0?.status === 'done' && l0?.boughtVehicleId === vid, l0 && [l0.status, l0.boughtVehicleId]);
ck('고객용 공개 문서에 매입가 없음', !JSON.stringify(v0).includes('3700'));
// 같은 상담을 다시 확정해도 차량을 새로 만들지 않는다(완료된 상담은 목록에서 빠지므로 다시 열어 확인)
await put('leads/sellLead01', { ...l0, status: 'talk' });
await A.goto(`${BASE}/admin/#/vehicles/purchase`); await A.evaluate(() => location.reload()); await A.waitForSelector('[data-buy="sellLead01"]', { timeout: 20000 }); await A.click('[data-buy="sellLead01"]');
await A.waitForSelector('dialog[open] [data-ok]'); const dupTxt = await txt('dialog[open]');
ck('중복 매입 확정 방지', /이미 매입 확정/.test(dupTxt), dupTxt); await A.$$eval('dialog[open] [data-close], dialog[open] .btn:not([data-ok])', b => b.at(-1)?.click()); await wait(300);
ck('차량은 한 대만', (await col('vehicles')).length === 1);

console.log('\n[등록 → 공개 → 비용]');
await put(`vehicles/${vid}`, { ...v0, price: 4300, status: 'available', stage: 'complete' });
await put('expenses/exp01', { vehicleId: vid, category: '탁송', amount: 20, date: '2026-11-02', note: '' });
await put('expenses/exp02', { vehicleId: vid, category: '탁송', amount: 20, date: '2026-11-02', note: '' });
await put('expenses/exp03', { vehicleId: vid, category: '상품화(외관)', amount: 60, date: '2026-11-03', note: '광택' });
await A.goto(`${BASE}/admin/#/vehicles/sales`); await A.evaluate(() => location.reload()); await A.waitForSelector('.iv-tbl tbody tr', { timeout: 20000 });
const kp = await txt('#ivk');
ck('핵심 지표: 판매 가능 1, 총 재고 원가(중복 비용 1건 제외) 3,780', /판매 가능\s*1/.test(kp) && /3,780/.test(kp), kp);
ck('예상 수익 = 4,300 - 3,780 = 520', /520/.test(kp), kp);
await A.click(`.iv-tbl tr[data-id="${vid}"]`); await A.waitForSelector('#ivp:not([hidden]) h2');
const pv = await txt('#ivp');
ck('상세 패널: 원가 항목·중복 제외·손익분기', /운송비/.test(pv) && /광택·세차/.test(pv) && /중복 1건 제외/.test(pv) && /3,780/.test(pv), pv.slice(0, 400));
ck('목록 위치 유지(페이지 이동 없음)', (await A.evaluate(() => location.hash)) === '#/vehicles/sales');

console.log('\n[가격 변경: 저장 전 비교·사유 기록]');
await A.click(`.iv-tbl tr[data-id="${vid}"] .iv-price`); await A.waitForSelector('.iv-pb');
await A.evaluate(() => { const i = document.querySelector('.iv-pb [name=p]'); i.value = '3950'; i.dispatchEvent(new Event('input')); });
const sim = await txt('#ivsim');
ck('비교: 기존·변경 예상 수익, 목표 미달 경고', /520/.test(sim) && /170/.test(sim) && /목표 수익보다 30만원 적습니다/.test(sim), sim);
await A.keyboard.press('Escape'); await wait(300);
ck('입력 중 닫기 → 확인', /저장하지 않은 가격/.test(await txt('dialog[open]:last-of-type')));
await A.$$eval('dialog[open] [data-ok]', b => b.at(-1).click()); await wait(400);
await A.click(`.iv-tbl tr[data-id="${vid}"] .iv-price`); await A.waitForSelector('.iv-pb');
await A.evaluate(() => { const f = document.querySelector('.iv-pb'); f.p.value = '4100'; f.p.dispatchEvent(new Event('input')); f.why.value = '장기 재고 집중 판매'; f.requestSubmit(); });
ck('가격 저장', await toast(/가격을 수정했습니다/));
const ph = await col(`vehicles/${vid}/priceHistory`), au = (await col('auditLogs')).filter(a => a.kind === 'price');
ck('가격 이력(이전 가격) + 사유·변경자', ph.some(h => h.from === 4300 && h.to === 4100) && au.some(a => a.reason === '장기 재고 집중 판매' && a.by === su.localId), [ph, au]);

console.log('\n[판매 완료 → 손익 확정 → 오너 연결]');
await A.waitForSelector(`.iv-tbl tr[data-id="${vid}"] select[data-st]`);
await A.select(`.iv-tbl tr[data-id="${vid}"] select[data-st]`, 'sold'); await ok();
await form({ salePrice: '4050', contractDate: '2026-12-10', saleDate: '2026-12-15', customerId: 'cust01' });
await A.waitForSelector('.iv-done'); const done = await txt('.iv-done');
ck('판매 완료 한 화면: 최종 판매가·비용·확정 수익(270)', /4,050/.test(done) && /3,780/.test(done) && /270만원/.test(done), done);
const v1 = await doc(`vehicles/${vid}`), f1 = await doc(`vehicleFinance/${vid}`), c1 = await doc('customers/cust01');
ck('차량 판매 완료 · 판매 정보 저장 · 고객 출고 완료', v1.status === 'sold' && f1.salePrice === 4050 && f1.saleDate === '2026-12-15' && f1.customerId === 'cust01' && c1.stage === 'delivered', [v1.status, f1, c1.stage]);
await A.click('.iv-done [data-inv]'); await A.waitForSelector('dialog[open] form [name=name]', { timeout: 20000 });
const pre = await A.evaluate(() => { const f = [...document.querySelectorAll('dialog[open] form')].at(-1); return [f.name.value, f.phone.value, f.vid.value]; });
ck('OWNERS CLUB 초대: 구매 고객·차량 미리 채움', pre[0] === '박구매' && pre[1] === '01099998888' && pre[2] === vid, pre);
await A.evaluate(() => [...document.querySelectorAll('dialog[open] form')].at(-1).requestSubmit()); await wait(1200);
const inv = await col('memberInvites');
ck('초대 1건 생성(구매 차량 스냅숏, 판매가·출고일)', inv.length === 1 && inv[0].cars?.[0]?.id === vid && inv[0].cars[0].price === 4050 && inv[0].cars[0].purchasedAt === '2026-12-15', inv);
await A.evaluate(v => { sessionStorage.setItem('partners.invitePre', JSON.stringify({ vid: v, name: '박구매', phone: '01099998888' })); location.hash = '#/customers/members?invite=1&x=2'; }, vid);
await A.waitForSelector('dialog[open]', { timeout: 15000 }); const again = await txt('dialog[open]');
ck('같은 차량 중복 초대 방지', /이미 보낸 초대/.test(again), again);

console.log('\n[판매 취소·정정]');
await A.goto(`${BASE}/admin/#/vehicles/sales?tab=sold`); await A.evaluate(() => location.reload()); await A.waitForSelector(`.iv-tbl tr[data-id="${vid}"]`, { timeout: 20000 });
const soldRow = await txt(`.iv-tbl tr[data-id="${vid}"]`);
ck('판매 완료 탭: 최종 판매가·확정 수익', /4,050/.test(soldRow) && /\+270/.test(soldRow), soldRow);
await A.select(`.iv-tbl tr[data-id="${vid}"] select[data-st]`, 'available'); await wait(300); await ok(); await wait(1500);
const f2 = await doc(`vehicleFinance/${vid}`), v2 = await doc(`vehicles/${vid}`);
ck('판매 취소: 상태만 되돌리고 판매 정보는 보관', v2.status === 'available' && f2.salePrice === 4050, [v2.status, f2.salePrice]);

console.log('\n[보안 규칙: 고객은 원가를 읽지 못함]');
const anon = await (await fetch(`${DOCS}/vehicleFinance/${vid}`)).status;
ck('로그인 없이 vehicleFinance 읽기 차단', anon === 403, anon);
ck('페이지 오류 없음', !errs.length, errs);
await A.screenshot({ path: path.join(OUT, 'inv-final.png') });
await br.close();
console.log(`\n통과 ${pass} / 실패 ${fail}`); process.exit(fail ? 1 : 0);
