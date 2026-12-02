// STEP 01 업무 흐름 통합 테스트 (에뮬레이터 + 실제 브라우저). 실행: tests/README.md
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:5520', OUT = process.env.OUT || '.';
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x)); };
const wait = ms => new Promise(r => setTimeout(r, ms));

/* 초기화 + 관리자 계정 */
await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-partners/databases/(default)/documents', { method: 'DELETE' });
await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-partners/accounts', { method: 'DELETE' });
const signUp = async (email, password) => (await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) })).json()).localId;
const adm = await signUp('admin@partners.test', 'test-pass-1'); await signUp('visitor@partners.test', 'test-pass-2');
// 기본으로 꺼져 있는 '대표 매물' 구역을 켠 상태에서 확인한다
await fetch('http://127.0.0.1:8080/v1/projects/demo-partners/databases/(default)/documents/homepageSettings/main', { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { homeVer: { integerValue: 2 }, sections: { arrayValue: { values: [{ mapValue: { fields: { id: { stringValue: 'select' }, on: { booleanValue: true } } } }] } } } }) });
await fetch(`http://127.0.0.1:8080/v1/projects/demo-partners/databases/(default)/documents/users/${adm}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { role: { stringValue: 'admin' }, active: { booleanValue: true } } }) });

const br = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run', '--window-size=1500,950'] });
const errs = [];
const watch = (p, tag) => { p.on('pageerror', e => errs.push(`${tag}: ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/favicon|40[034]|ERR_FAILED/.test(m.text())) errs.push(`${tag}: ${m.text()}`); }); };
const A = await br.newPage(); await A.setViewport({ width: 1500, height: 950 }); watch(A, '관리자');
await br.defaultBrowserContext().overridePermissions(BASE, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
const ctx = await br.createBrowserContext();
const mobile = async (w = 390, h = 844) => { const p = await ctx.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'); watch(p, '고객'); return p; };
const txt = (p, s) => p.$eval(s, e => e.textContent.trim()).catch(() => null);
const has = (p, s) => p.waitForSelector(s, { timeout: 12000 }).then(() => true).catch(() => false);
const body = p => p.evaluate(() => document.body.innerText);
const go = async (p, u) => { await p.goto(BASE + u, { waitUntil: 'networkidle0' }); };
const ahash = async h => { await A.evaluate(x => { location.hash = x; }, h); await wait(300); await A.waitForSelector('.page .view', { timeout: 12000 }); await wait(400); };
const clickText = async (p, sel, t) => { const ok = await p.evaluate((s, t) => { const e = [...document.querySelectorAll(s)].filter(x => x.offsetParent !== null || x.closest('dialog')).find(x => x.textContent.trim().startsWith(t)); e?.click(); return !!e; }, sel, t); if (!ok) throw new Error(`버튼 없음: ${t}`); await wait(350); };
const fill = async (k, v) => { await A.$eval(`[data-k="${k}"]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v); };
const pick = (sel, v) => A.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const toast = async re => { for (let i = 0; i < 60; i++) { const t = await txt(A, '#toast'); if (t && re.test(t)) return true; await wait(200); } return false; };
const confirmOk = async () => { await A.waitForSelector('dialog [data-ok]', { timeout: 6000 }); await A.$$eval('dialog [data-ok]', b => b.at(-1).click()); await wait(350); };
const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full });

/* 테스트 사진 */
await A.goto('about:blank'); const files = [];
for (let i = 1; i <= 4; i++) {
  const b = await A.evaluate(async i => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2250; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 3000, 2250); g.addColorStop(0, ['#465', '#546', '#645', '#456'][i - 1]); g.addColorStop(1, '#14161a'); x.fillStyle = g; x.fillRect(0, 0, 3000, 2250); x.fillStyle = '#fff'; x.font = '600 300px sans-serif'; x.fillText('TEST ' + i, 900, 1200); return c.toDataURL('image/jpeg', .9).split(',')[1]; }, i);
  const f = path.resolve(OUT, `t${i}.jpg`); fs.writeFileSync(f, Buffer.from(b, 'base64')); files.push(f);
}

console.log('\n[빈 상태와 접근 권한]');
let C = await mobile(); await go(C, '/'); ck('차량이 없을 때 허위 매물 대신 안내', /현재 등록된 판매 차량이 없습니다/.test(await body(C)), await body(C));
ck('예시 매물이 고객 화면에 없음', !/Plaid|9,480/.test(await body(C)));
await go(A, '/admin/'); ck('비로그인은 로그인 화면만 표시', await has(A, '#lf') && !(await A.$('.side')));
const login = async (e, p) => { await A.waitForSelector('#lf'); await A.$eval('#lf', (f, e, p) => { f.email.value = e; f.pw.value = p; f.requestSubmit(); }, e, p); await wait(2200); };
await login('visitor@partners.test', 'test-pass-2'); ck('일반 계정은 관리자 화면 차단', /관리자 권한이 없습니다/.test(await body(A))); await A.click('#o'); await wait(800);
await login('admin@partners.test', 'wrong'); ck('틀린 비밀번호 거부', /맞지 않습니다/.test(await body(A)));
await login('admin@partners.test', 'test-pass-1'); ck('1. 관리자 로그인', await has(A, '.kpi'));

console.log('\n[딜러 정보]');
await ahash('#/dealer');
for (const [k, v] of Object.entries({ name: '테스트 딜러', title: '팀장', specialty: '테슬라 전문', phone: '010-0000-0000', kakao: 'https://pf.kakao.com/_test', address: '테스트 주소', hours: '10:00-19:00', company: '테스트 상사', companyAddress: '테스트 상사 주소', companyPhone: '055-000-0000', employeeNo: 'T-0001' })) await fill(k, v);
await A.click('#save'); ck('딜러 정보 저장', await toast(/저장했습니다/));

console.log('\n[차량 등록]');
await ahash('#/vehicles/new');
await pick('#model', 'Model 3'); await wait(150);
ck('모델에 맞는 등급만 표시', await A.$$eval('#trim option', o => { const t = o.map(x => x.value); return t.includes('Performance') && !t.includes('Plaid'); }));
await pick('#trim', 'Long Range AWD'); await wait(150);
await A.click('#draft'); ck('2. 필수 정보가 부족해도 임시 저장', await toast(/임시 저장했습니다/)); await wait(900);
const vid = await A.evaluate(() => location.hash.split('/').pop()); ck('저장 후 고유 주소 부여', /^[a-z0-9]{12}$/.test(vid), vid);
C = await mobile(); await go(C, `/car/?id=${vid}`); ck('임시 저장 차량은 고객이 볼 수 없음', /차량을 볼 수 없습니다/.test(await body(C)));
await A.click('#save'); ck('등록 완료는 필수 항목 요구', await toast(/필수 항목/));
await A.click("[data-color=ext][data-code=other]"); for (const [k, v] of Object.entries({ year: '2023', km: '21000', extColor: '퀵실버' })) await fill(k, v);
await fill('price', '39800000'); ck('가격 단위 혼동 경고', /원 단위/.test(await A.$eval('[data-k=price]', e => e.closest('.f').querySelector('.hint').textContent)));
await fill('price', '3980'); ck('가격 환산 표시', /39,800,000원/.test(await A.$eval('[data-k=price]', e => e.closest('.f').querySelector('.hint').textContent)));
await A.$eval('[data-p=plate]', e => { e.value = '12가3456'; e.dispatchEvent(new Event('input', { bubbles: true })); });
await A.click('#t-photo'); const up = await A.$('#files'); await up.uploadFile(...files);
await A.waitForFunction(() => document.querySelectorAll('.ph-i').length === 4 && !document.querySelector('#save').disabled, { timeout: 40000 }); ck('3. 사진 여러 장 동시 추가', true);
await A.click('.ph-i:nth-child(3) [data-pa=cover]'); await wait(200); const order = await A.$$eval('.ph-i', e => e.map(x => x.dataset.id));
ck('대표 사진 지정', await A.$eval('.ph-i:first-child .ph-i__cover', e => e.textContent === '대표'));
await A.$eval('.ph-i:nth-child(2)', e => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await wait(200);
/* 끌어서 순서 변경 */
{ const a = await (await A.$('.ph-i:nth-child(4) .ph-i__drag')).boundingBox(), b = await (await A.$('.ph-i:nth-child(2)')).boundingBox(); await A.mouse.move(a.x + 20, a.y + 20); await A.mouse.down(); await A.mouse.move(b.x + 40, b.y + 60, { steps: 12 }); await wait(200); await A.mouse.up(); await wait(300); }
const order2 = await A.$$eval('.ph-i', e => e.map(x => x.dataset.id)); ck('끌어서 사진 순서 변경', order2[1] === order[3] && order2[0] === order[0], [order, order2]);
/* 가리기 */
await A.click('.ph-i:nth-child(1) .ph-i__zoom'); await A.waitForSelector('dialog.pz'); await A.click('dialog.pz [data-e=mask]'); await A.waitForSelector('.mask canvas'); await wait(500);
{ const c = await (await A.$('.mask canvas')).boundingBox(); await A.mouse.move(c.x + c.width * .3, c.y + c.height * .7); await A.mouse.down(); await A.mouse.move(c.x + c.width * .7, c.y + c.height * .9, { steps: 5 }); await A.mouse.up(); await shot(A, 'a-mask'); await A.click('.mask [data-ok]'); await wait(1800); }
ck('가린 영역이 실제로 덮임', await A.$eval('.ph-i:nth-child(1) img', async i => { await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(c.width * .5, c.height * .8, 1, 1).data; return Math.abs(d[0] - 32) < 6 && Math.abs(d[1] - 34) < 6 && Math.abs(d[2] - 37) < 6; }));
ck('번호판 가리기 적용', (await A.$$eval('.ph-i', e => e.map(x => x.dataset.id)))[0] !== order2[0]);
await A.$$eval('dialog', d => d.forEach(x => x.close())); await wait(400); await A.click('.ph-i:nth-child(2) .ph-i__zoom'); await A.waitForSelector('dialog.pz'); await pick('dialog.pz [data-e=actual]', 'false'); await A.keyboard.press('Escape'); await wait(400);
await A.click('#t-basic'); ck('탭을 옮겨도 입력 유지', await A.$eval('[data-k=km]', e => e.value === '21000')); await A.click('#t-photo');
await shot(A, 'a-editor-photo');
await A.click('#t-sale'); await A.$eval('[data-k=intro]', e => { e.value = '<img src=x onerror=alert(1)> 소개 문구'; e.dispatchEvent(new Event('input', { bubbles: true })); });
await fill('dealerNote', '장거리 출퇴근에 적합합니다'); await A.$eval('[data-p=memo]', e => { e.value = '비밀메모-9999'; e.dispatchEvent(new Event('input', { bubbles: true })); });
await wait(600); const needs = await A.$$eval('.need button', b => b.map(x => x.textContent)); ck('공개에 부족한 항목 안내', needs.some(n => /제시신고번호/.test(n)) && needs.some(n => /번호판/.test(n)) && needs.some(n => /판매 가능/.test(n)), needs);
await A.click('label:has(#pub)'); await wait(200); await A.click('#save'); ck('조건이 부족하면 공개 차단', await toast(/부족|필요/));
await A.click('#t-sale'); await A.click('label:has(#pub)'); await wait(200);

await A.click('#save'); ck('4. 가격과 정보 저장(비공개)', await toast(/저장했습니다/)); await wait(1200);
console.log('\n[미리보기]');
const PV = await (async () => { const t = new Promise(r => A.once('popup', r)); await A.click('#pvbtn'); return t; })(); await wait(3500); const fr = PV.frames().find(f => f.url().includes('preview=1')); ck('5. 스마트폰 미리보기에 실제 고객 화면 표시', !!fr && /Model 3/.test(await fr.evaluate(() => document.body.innerText)) && await fr.evaluate(() => innerWidth) < 500);
await A.click('#t-basic'); await fill('price', '4100'); await wait(900);
ck('저장 전 값이 미리보기에만 반영', /4,100/.test(await PV.frames().find(f => f.url().includes('preview=1')).evaluate(() => document.body.innerText)));
await fill('price', '3980'); await wait(300); await PV.close(); await A.bringToFront(); await shot(A, 'a-editor');

console.log('\n[공개]');
await A.click('#t-photo'); await A.click('#chkall'); await confirmOk();
await A.click('#t-sale'); await pick('#status', 'available'); await wait(300);
await fill('legal.lien', 'none'); await fill('legal.presentationNo', 'TEST-1'); await fill('legal.inspectionNo', 'TEST-2'); await fill('legal.saleType', 'direct'); await wait(300);
ck('공개 조건 충족 표시', /모두 충족/.test(await txt(A, '#pubinfo') || ''), await txt(A, '#pubinfo'));
await A.click('label:has(#pub)'); await A.click('label:has(#feat)'); await wait(200); await shot(A, 'a-editor-sale');
await A.click('#save'); await confirmOk(); ck('6. 차량 공개', await toast(/홈페이지에 반영/)); await wait(800);
C = await mobile(); await go(C, '/'); const hb = await body(C);
ck('7. 고객 HOME에 차량 표시', /Model 3 Long Range AWD/.test(hb) && /3,980만원/.test(hb)); ck('추천 영역에 표시', await C.$eval('#select', e => !e.hidden && /Model 3/.test(e.textContent)));
ck('HOME 사진 로딩', await C.$eval('.card img', async e => { e.scrollIntoView(); for (let i = 0; i < 40 && !e.naturalWidth; i++) await new Promise(r => setTimeout(r, 100)); return e.naturalWidth > 0; }));
ck('딜러·상담 정보 HOME 연동', /테스트 딜러/.test(hb) && !!(await C.$('#dealer a[href="tel:01000000000"]'))); await shot(C, 'm-home', true);

console.log('\n[공유 링크와 고객 상세]');
await ahash('#/vehicles'); await A.click('[data-a=copy]'); await wait(500); const link = await A.evaluate(() => navigator.clipboard.readText()); ck('8. 링크 복사', link === `${BASE}/car/?id=${vid}`, link); await shot(A, 'a-list');
C = await mobile(); const r = await C.goto(link, { waitUntil: 'networkidle0' }); ck('9. 링크 직접 접속(404 없음)', r.status() === 200);
let cb = await body(C); ck('10. 로그인 없이 정보 확인', /3,980/.test(cb) && /21,000s*km/.test(cb) && /테스트 딜러/.test(cb)); ck('미확인 항목을 미확인으로 표시', /배터리 건강도\s*미확인/.test(cb) && /침수 이력\s*미확인/.test(cb));
ck('입력한 HTML이 실행되지 않음', /<img src=x/.test(cb)); ck('관리자 메모 비노출', !/비밀메모/.test(await C.content()));
ck('사진 4장이 같은 순서로 표시', await C.$$eval('.gal__item img', i => i.length === 4)); const pubOrder = await C.$$eval('.gal__item img', i => i.map(x => decodeURIComponent(x.src).match(/\/([a-z0-9]{12})_m/)[1]));
await ahash(`#/vehicles/${vid}`); await A.click('#t-photo'); await wait(500); ck('관리자와 고객 사진 순서 일치', JSON.stringify(await A.$$eval('.ph-i', e => e.map(x => x.dataset.id))) === JSON.stringify(pubOrder), pubOrder);
ck('예시 이미지 표시', await C.$$eval('.gal__item:nth-child(2) .tag', e => e.length === 1));
ck('첫 화면에서 사진·이름·가격 확인', await C.evaluate(() => document.querySelector('.price').getBoundingClientRect().bottom < innerHeight - 70)); await shot(C, 'm-car');
await C.reload({ waitUntil: 'networkidle0' }); ck('새로고침', /3,980/.test(await body(C)));
await C.$eval('.gal__track', e => { e.scrollTo({ left: e.clientWidth, behavior: 'instant' }); }); await wait(500); ck('사진 넘기기와 순번', await txt(C, '.gal__count b') === '2');
await C.evaluate(() => document.querySelector('.gal__item[data-i="1"]').click()); await wait(900); ck('전체 화면 보기', await C.$eval('.viewer', e => e.open)); await shot(C, 'm-viewer');
{ const cdp = await C.createCDPSession(); const T = (t, p) => cdp.send('Input.dispatchTouchEvent', { type: t, touchPoints: p });
  const sc = () => C.$eval('.viewer img', e => new DOMMatrix(getComputedStyle(e).transform).a);
  await T('touchStart', [{ x: 160, y: 420, id: 1 }, { x: 230, y: 420, id: 2 }]); for (let i = 1; i <= 8; i++) await T('touchMove', [{ x: 160 - i * 12, y: 420, id: 1 }, { x: 230 + i * 12, y: 420, id: 2 }]); await T('touchEnd', []); await wait(400); ck('두 손가락 확대', await sc() > 1.8, await sc());
  await C.keyboard.press('ArrowRight'); await wait(400); ck('확대 중 다음 사진 이동', /^3/.test(await txt(C, '.viewer__top b')));
  await T('touchStart', [{ x: 300, y: 420, id: 1 }]); for (let i = 1; i <= 8; i++) await T('touchMove', [{ x: 300 - i * 25, y: 420, id: 1 }]); await T('touchEnd', []); await wait(500); ck('좌우 스와이프', /^4/.test(await txt(C, '.viewer__top b')), await txt(C, '.viewer__top b')); }
await C.goBack().catch(() => {}); await wait(600); ck('뒤로 가기는 사진만 닫음', !(await C.$('.viewer')) && C.url() === link);
await C.evaluate(() => document.querySelector('[data-cta]').click()); await wait(400); ck('11. 상담: 전화·카카오톡 연결', await C.$eval('.sheet', s => s.open && !!s.querySelector('a[href="tel:01000000000"]') && s.querySelector('a[href^="https://pf.kakao.com/"]').target === '_blank')); await shot(C, 'm-sheet'); await C.$eval('.sheet', s => s.close());
for (const w of [360, 390, 430]) for (const [n, u] of [['HOME', '/'], ['상세', `/car/?id=${vid}`]]) { const p = await mobile(w, 780); await go(p, u); await wait(400); const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, small: [...document.querySelectorAll('a,button,select,summary')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.height < 40 && !e.closest('p,dd,.foot') && getComputedStyle(e).visibility !== 'hidden'; }).map(e => e.outerHTML.slice(0, 70)) })); ck(`${n} ${w}px 가로 스크롤 없음`, m.sw <= w, m); if (m.small.length) console.log('    작은 터치 영역:', m.small.slice(0, 5)); if (n === '상세') { await p.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' })); await wait(300); ck(`상세 ${w}px 하단 고정 영역이 본문을 가리지 않음`, await p.evaluate(() => document.querySelector('.rels:not([hidden]), .sec--dealer').getBoundingClientRect().bottom <= document.querySelector('.bar').getBoundingClientRect().top + 1)); if (w === 390) await shot(p, 'm-car-full', true); } await p.close(); }

console.log('\n[가격·상태 연동]');
await ahash('#/vehicles'); await A.click('[data-a=more]'); await wait(300); await clickText(A, 'dialog button', '판매 가격 수정'); await A.$eval('dialog [name=p]', e => { e.value = '3880'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await A.click('dialog .btn--main'); ck('12. 가격 수정', await toast(/가격을 수정/));
C = await mobile(); await go(C, `/car/?id=${vid}`); ck('13. 상세 가격 갱신', /3,880/.test(await body(C)) && !/3,980/.test(await body(C))); await go(C, '/'); ck('HOME·추천 가격 갱신', /3,880만원/.test(await txt(C, '#select')) && /3,880만원/.test(await txt(C, '#cards')));
const setSt = async s => { await ahash('#/vehicles'); await A.click('[data-a=status]'); await wait(300); await A.click(`dialog [data-s=${s}]`); await wait(300); if (s === 'contract' || s === 'sold') await confirmOk(); const ok = await toast(/변경했습니다/); await wait(900); await A.$$eval('dialog', d => d.forEach(x => x.close())); return ok; };
ck('계약 진행 변경', await setSt('contract')); C = await mobile(); await go(C, `/car/?id=${vid}`); ck('계약 진행 안내와 대기 문의', /바로 구매할 수 없으며/.test(await body(C)) && /대기 문의/.test(await body(C))); await go(C, '/'); ck('계약 진행 차량은 추천에서 노출 중단', await C.$eval('#select', e => e.hidden));
ck('판매 가능으로 복귀', await setSt('available')); C = await mobile(); await go(C, '/'); ck('추천 자동 복귀', await C.$eval('#select', e => !e.hidden));
await ahash('#/featured'); await fill('title', '합리적인 첫 테슬라'); await A.click('#save'); ck('추천 제목 저장', await toast(/HOME에 반영/)); C = await mobile(); await go(C, '/'); ck('추천 제목 HOME 반영', /합리적인 첫 테슬라/.test(await txt(C, '#select'))); await shot(A, 'a-featured');
ck('14. 판매 완료 처리', await setSt('sold')); C = await mobile(); await go(C, '/'); ck('판매 목록·추천에서 제외', /등록된 판매 차량이 없습니다/.test(await txt(C, '#cards')) && await C.$eval('#select', e => e.hidden));
await go(C, `/car/?id=${vid}`); cb = await body(C); ck('15. 기존 링크에서 판매 완료 안내', /판매가 완료된 차량/.test(cb) && /다른 차량 보기/.test(cb) && !(await C.$('.bar')) && !/12가3456/.test(await C.content())); await shot(C, 'm-sold');
await ahash('#/vehicles?f=sold'); ck('관리자 판매 이력 유지', /Model 3/.test(await body(A)));
ck('판매 취소(판매 가능)', await (async () => { await A.click('[data-a=status]'); await wait(300); await A.click('dialog [data-s=available]'); const ok = await toast(/변경했습니다|필요|부족/); await A.$$eval('dialog', d => d.forEach(x => x.close())); return ok; })());

console.log('\n[비공개·삭제·검색·보안]');
await ahash('#/vehicles'); await A.type('#q', '12가3456'); await wait(1500); ck('관리자 차량번호 검색', (await A.$$('.vc')).length === 1);
const pubNow = /공개 중/.test(await txt(A, '.vc__tags'));
if (pubNow) { await A.click('[data-a=more]'); await wait(300); await clickText(A, 'dialog button', '비공개로'); await confirmOk(); ck('비공개 전환', await toast(/비공개로 전환/)); }
C = await mobile(); await go(C, `/car/?id=${vid}`); ck('비공개 차량은 링크로도 차단', /차량을 볼 수 없습니다/.test(await body(C)));
const raw_ = await C.evaluate(async (vid, mid) => { const g = u => fetch(u).then(r => r.status); const D = 'http://127.0.0.1:8080/v1/projects/demo-partners/databases/(default)/documents/'; return { v: await g(D + 'vehicles/' + vid), p: await g(D + `vehicles/${vid}/private/data`), all: await g(D + 'vehicles'), img: await g(`http://127.0.0.1:9199/v0/b/demo-partners.appspot.com/o/${encodeURIComponent(`vehicles/${vid}/${mid}_m.jpg`)}?alt=media`) }; }, vid, pubOrder[0]);
ck('16. API 직접 호출로도 비공개 정보·사진 차단', Object.values(raw_).every(s => s === 403), raw_);
await ahash('#/vehicles'); await A.click('[data-a=more]'); await wait(300); await clickText(A, 'dialog button', '삭제'); ck('삭제 전 확인 절차', await has(A, 'dialog [data-ok]')); await confirmOk(); ck('휴지통 이동', await toast(/휴지통/)); await wait(800);
await ahash('#/vehicles?f=trash'); await A.click('[data-a=restore]'); ck('복원은 비공개로', await toast(/비공개 상태로 복원/)); await wait(600);
await ahash('#/settings'); await A.click('#add'); ck('테스트 차량 9대', await toast(/테스트 차량을 넣었/)); await wait(1200); C = await mobile(); await go(C, '/'); ck('테스트 차량은 고객에게 비노출', /등록된 판매 차량이 없습니다/.test(await txt(C, '#cards')));
await ahash('#/'); await wait(600); await A.evaluate(() => document.querySelectorAll('details[data-more]').forEach(d => { d.open = true; })); ck('운영 현황 집계에서 테스트 제외', await A.$$eval('.kpi b', b => b[0].textContent) === '1'); await shot(A, 'a-dash'); await A.click('.kpi a:nth-child(3)'); await wait(900); ck('지표 클릭 시 해당 조건 목록', await A.$eval('#tabs [aria-pressed=true]', e => /판매 가능/.test(e.textContent)));
await ahash('#/vehicles'); await shot(A, 'a-list2');
await ahash('#/vehicles/new'); await fill('km', '5'); await A.evaluate(() => { location.hash = '#/'; }); await wait(600); ck('저장하지 않고 이동하면 확인', await has(A, 'dialog [data-ok]')); await A.$$eval('dialog', d => d.forEach(x => x.close())); await wait(300); ck('취소하면 입력 유지', await A.$eval('[data-k=km]', e => e.value === '5'));
await A.evaluate(() => { location.hash = '#/settings'; }); await wait(500); await confirmOk(); await wait(900); await A.click('#del'); await confirmOk(); ck('테스트 차량 삭제', await toast(/삭제했습니다/));
console.log('\n[홈페이지 관리]');
await ahash('#/home'); await fill('heroTitle', '바뀐 제목'); await A.click('#save'); ck('HOME 문구 저장', await toast(/저장했습니다/)); await wait(800); await ahash('#/site/banners'); await (await A.$('#bf')).uploadFile(files[0], files[1]); await A.waitForFunction(() => document.querySelectorAll('.bn').length === 2, { timeout: 20000 }); await A.click('#save'); ck('배너 저장', await toast(/홈페이지에 반영/)); await shot(A, 'a-home');
C = await mobile(); await go(C, '/'); await wait(1500); ck('배너와 제목 HOME 반영', await txt(C, '#heroTitle') === '바뀐 제목' && await C.$eval('#top', e => e.classList.contains('has-banner'))); await shot(C, 'm-banner');
console.log('\n[관리자 모바일]');
const AM = await br.newPage(); await AM.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); watch(AM, '관리자 모바일');
for (const [n, h] of [['list', '#/vehicles'], ['dash', '#/'], ['edit', `#/vehicles/${vid}`], ['featured', '#/featured'], ['dealer', '#/dealer']]) { await AM.goto(`${BASE}/admin/${h}`, { waitUntil: 'networkidle0' }); await AM.reload({ waitUntil: 'networkidle0' }); await AM.waitForSelector('.view'); await wait(600); const w = await AM.evaluate(() => document.documentElement.scrollWidth); ck(`관리자 ${n} 390px 가로 스크롤 없음`, w <= 390, w); await shot(AM, 'am-' + n); }
for (const t of ['photo', 'cond', 'sale']) { await AM.goto(`${BASE}/admin/#/vehicles/${vid}`); await AM.waitForSelector('#t-' + t); await AM.evaluate(t => document.querySelector('#t-' + t).click(), t); await wait(400); const w = await AM.evaluate(() => document.documentElement.scrollWidth); ck(`관리자 편집 ${t} 가로 스크롤 없음`, w <= 390, w); await shot(AM, 'am-' + t); }
ck('브라우저 오류 없음', errs.length === 0, errs);
console.log(`\n통과 ${pass}, 실패 ${fail}`); await br.close(); process.exit(fail ? 1 : 0);
