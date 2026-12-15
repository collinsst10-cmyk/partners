// 고객용·관리용 분리와 데이터 연동 통합 테스트 (에뮬레이터 + 실제 브라우저). 실행: tests/README.md
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:5520', OUT = process.env.OUT || '.';
const FS = `http://127.0.0.1:${process.env.FS_PORT || 8080}`, AU = `http://127.0.0.1:${process.env.AU_PORT || 9099}`, ST = `http://127.0.0.1:${process.env.ST_PORT || 9199}`;
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const DOCS = `${FS}/v1/projects/demo-partners/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x).slice(0, 500)); };
const day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: v } : { doubleValue: v }) : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: v };
const put = (p, d) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
const rows = async c => ((await (await fetch(`${DOCS}/${c}?pageSize=300`, { headers: OWN })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), f: d.fields }));

/* 준비: 관리자 계정, 딜러, 공개 차량 8대 */
await fetch(`${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
const su = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@partners.test', password: 'test-pass-1', returnSecureToken: true }) })).json();
await put(`users/${su.localId}`, { role: 'admin', active: true, name: '테스트' });
await put('dealerProfiles/main', { name: '테스트 딜러', title: '대표', phone: '010-0000-0000', kakao: 'https://pf.kakao.com/_test', hours: '10:00-19:00', address: '테스트 주소 1', company: '테스트 상사', companyAddress: 'a', companyPhone: '02-000-0000', employeeNo: '1', specialty: '테슬라', intro: '소개', youtube: '', instagram: '', otherSns: '' });

const br = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run', '--window-size=1500,950'] });
const errs = []; const watch = (p, t) => { p.on('pageerror', e => errs.push(`${t}: ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FAILED|ERR_CONNECTION_REFUSED|ytimg|40[34]/.test(m.text())) errs.push(`${t}: ${m.text()}`); }); };
const A = await br.newPage(); await A.setViewport({ width: 1500, height: 950 }); watch(A, '관리자');
await br.defaultBrowserContext().overridePermissions(BASE, ['clipboard-read', 'clipboard-write']);
await A.goto('about:blank');
const jpg = async hue => Buffer.from(await A.evaluate(h => { const c = document.createElement('canvas'); c.width = 1080; c.height = 810; const x = c.getContext('2d'); x.fillStyle = `hsl(${h} 12% 38%)`; x.fillRect(0, 0, 1080, 810); x.fillStyle = '#ddd'; x.font = '60px sans-serif'; x.fillText('TEST PHOTO', 340, 420); return c.toDataURL('image/jpeg', .7).split(',')[1]; }, hue), 'base64');
const CARS = [['Model 3', 'Long Range AWD', 2024, 18000, 4390], ['Model 3', 'RWD', 2022, 61000, 2990], ['Model Y', 'Long Range AWD', 2023, 41000, 4680], ['Model Y', 'RWD', 2024, 22000, 3890], ['Model Y', 'Performance', 2022, 58000, 4250], ['Model S', 'Plaid', 2023, 27000, 8950], ['Model X', 'AWD', 2023, 33000, 9480], ['Model 3', 'Performance', 2022, 48000, 3980]];
const H = { v: 'unknown', note: '' };
for (let i = 0; i < CARS.length; i++) {
  const [model, trim, year, km, price] = CARS[i], id = `testcar0000${i}`, b = await jpg(i * 40);
  await put(`vehicles/${id}`, { stockNo: `T-${i}`, isTest: false, stage: 'complete', make: 'Tesla', model, trim, year, km, price, fuel: '전기', status: i === 4 ? 'contract' : 'available', published: true, arrival: i < 2, deletedAt: null, rev: 1, cover: { mid: 'cover', actual: true }, photoCount: 1, photosChecked: true, extColor: '화이트', createdAt: new Date(Date.now() - i * 864e5 * 10), updatedAt: new Date(), statusAt: new Date(), condition: { accident: H, frame: H, flood: H, total: H, insurance: H, usage: H }, ev: { soh: i === 0 ? 97 : null }, legal: { showPlate: true, plate: '12가3456', lien: 'none', presentationNo: '1', inspectionNo: '1', inspectionUrl: '', saleType: 'direct' } });
  await put(`vehicles/${id}/private/data`, { plate: '12가3456', memo: '비밀메모-9999' });
  await put(`vehicles/${id}/vehicleMedia/cover`, { order: 0, category: '외관 전면', actual: true, checked: true, w: 1080, h: 810 });
  for (const z of ['s', 'm', 'l']) await fetch(`${ST}/v0/b/demo-partners.appspot.com/o?name=${encodeURIComponent(`vehicles/${id}/cover_${z}.jpg`)}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'image/jpeg' }, body: b });
}
await put('featuredVehicles/testcar00000', { order: 0, title: '합리적인 첫 테슬라', copy: '', visible: true, active: true });

const mobile = async (w = 390, h = 844, ua) => { const c = await br.createBrowserContext(), p = await c.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await p.setUserAgent(ua || 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'); watch(p, '고객'); return p; };
const go = async (p, u) => { await p.goto(BASE + u, { waitUntil: 'networkidle0' }); await wait(300); };
const body = p => p.evaluate(() => document.body.innerText);
const txt = (p, s) => p.$eval(s, e => e.textContent.trim()).catch(() => null);
const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full });
const ahash = async h => { await A.evaluate(x => { location.hash = x; }, h); await wait(250); await A.waitForFunction(() => document.querySelector('.page .view, .page .note--bad'), { timeout: 12000 }); await wait(450); };
const toast = async (p, re) => { for (let i = 0; i < 50; i++) { const t = await txt(p, '#toast'); if (t && re.test(t)) return true; await wait(150); } return false; };
const confirmOk = async () => { await A.waitForSelector('dialog [data-ok]', { timeout: 6000 }); await A.$$eval('dialog [data-ok]', b => b.at(-1).click()); await wait(400); };
const setF = (p, o) => p.evaluate(o => { const f = [...document.querySelectorAll('dialog form, form.lead, form.sl')].at(-1); for (const [k, v] of Object.entries(o)) { const e = f.elements[k]; if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }, o);
const submit = p => p.evaluate(() => [...document.querySelectorAll('dialog form, form.lead, form.sl')].at(-1).requestSubmit());

console.log('\n[고객용: 메뉴와 화면]');
const PAGES = ['/', '/cars/', '/sell/', '/guide/', '/story/', '/contact/', '/car/?id=testcar00000'];
let C = await mobile(); await go(C, '/');
ck('HOME 하단 메뉴 5개', await C.$$eval('.tabbar a', a => a.map(x => x.innerText.trim()).join()) === '홈,매물조회,상담문의,관심차량,내 차 판매', await C.$$eval('.tabbar a', a => a.map(x => x.innerText)));
await C.click('#menuBtn'); await wait(400); ck('전체 메뉴(후기는 기본 꺼짐)', await C.$$eval('#navLinks a', a => a.map(x => x.innerText.trim()).join()) === '매물조회,내 차 판매,테슬라 가이드,PARTNERS 이야기,대표와 상담하기,사후 관리,상담', await C.$$eval('#navLinks a', a => a.map(x => x.innerText)));
await shot(C, 'm1-menu'); await C.click('#menuBtn'); await wait(300);
ck('추천 차량이 첫 카드, 신규 입고 표시', /합리적인 첫 테슬라/.test(await txt(C, '#cards .card')) && await C.$$eval('#cards .newtag', e => e.length) === 2); ck('대표 매물·신규 입고 구역은 기본 꺼짐', await C.$eval('#select', e => e.hidden) && await C.$eval('#arrival', e => e.hidden));
for (const [w, h] of [[360, 560], [390, 664], [430, 800]]) { const p = await mobile(w, h); await go(p, '/'); const r = await p.evaluate(() => { const t = document.querySelector('.tabbar').getBoundingClientRect().top, b = s => document.querySelector(s).getBoundingClientRect(), L = b('.hero__lamps'); return { cta: b('.cta').bottom < t, c2: b('.cta2').bottom < t && b('.cta2').right <= innerWidth, lamps: L.left + L.width * .06 >= 0 && L.right - L.width * .06 <= innerWidth, over: b('#heroSub').bottom <= b('.hero__body').top + 14, h: [b('.cta').height, b('.cta2').height] }; }); ck(`${w}x${h} 첫 화면에 버튼 2개와 양쪽 헤드라이트`, r.cta && r.c2 && r.lamps && r.over && Math.min(...r.h) >= 44, r); await p.browserContext().close(); }
{ const p = await mobile(); await go(p, '/'); const first = await p.evaluate(() => document.documentElement.classList.contains('intro')); const end = await p.evaluate(() => Math.max(...document.getAnimations({ subtree: true }).map(a => a.effect.getComputedTiming().endTime), 0)); await go(p, '/cars/'); await go(p, '/'); ck('점등 연출은 첫 방문만, 1.2초 이내', first && end <= 1200 && !(await p.evaluate(() => document.documentElement.classList.contains('intro'))), end); await p.evaluate(() => document.querySelector('#consultBtn').click()); await wait(300); ck('대표와 상담하기: 카카오톡과 전화', await p.$eval('#consult', d => d.open && !!d.querySelector('a[href^="tel:"]') && !!d.querySelector('a[href*="pf.kakao"]'))); ck('모델별 목록 연결', await p.$$eval('#heroModels a', a => a.length === 4 && a.every(x => /cars\/\?model=Model%20/.test(x.href)))); await shot(p, 'm1-consult'); await p.browserContext().close(); }
ck('HOME은 6대만, 전체 보기 연결', await C.$$eval('#cards .card', e => e.length) === 6 && /전체 차량 8대/.test(await txt(C, '#allCars'))); await shot(C, 'm1-home'); await shot(C, 'm1-home-full', true);
ck('고객 화면에 관리자 전환·메뉴 없음', !(await C.$('.adminbar')) && !/관리용|관리자/.test(await body(C)));
for (const w of [360, 390, 430]) for (const u of PAGES) { const p = await mobile(w, 780); await go(p, u); const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, small: [...document.querySelectorAll('button,a.btn,.tabbar a,select,.lead input')].filter(e => e.offsetParent && !e.closest('.gal,.finder') && e.getBoundingClientRect().height < 40 && e.getBoundingClientRect().height > 0 && e.type !== 'checkbox' && !e.classList.contains('hp') && e.type !== 'file').map(e => e.outerHTML.slice(0, 80)) })); ck(`${w}px ${u} 가로 넘침 없음`, m.sw <= w && m.iw <= w, m); if (w === 390) ck(`${u} 누르기 쉬운 크기`, !m.small.length, m.small); await p.browserContext().close(); }
for (const [n, ua] of [['카카오톡 인앱', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.0.0'], ['Android Chrome', 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36']]) { const p = await mobile(390, 700, ua); await go(p, '/cars/'); ck(`${n} UA 차량 목록`, await p.$$eval('.car', e => e.length) === 8); await p.browserContext().close(); }

console.log('\n[고객용: 차량 찾기]');
await go(C, '/cars/'); ck('전체 8대', /7대, 계약 진행 1대/.test(await txt(C, '#cnt'))); await shot(C, 'm2-cars');
await C.click('#filter [data-model="Model Y"]'); await wait(200); ck('모델 필터', await C.$$eval('.car', e => e.length) === 3 && /model=Model/.test(C.url()));
await C.click('#fopen'); await wait(400); ck('등급은 해당 모델 것만', await C.$$eval('.fs [data-k=trim]', o => o.length) === 3);
await C.$eval('.fs [data-r=lo]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, 5); await wait(100); await C.$eval('.fs [data-r=hi]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, 7); await wait(100); await C.click('.fs [data-go]'); await wait(500); ck('가격대 필터', await C.$$eval('.car', e => e.length) === 2, await txt(C, '#cnt'));
await C.reload({ waitUntil: 'networkidle0' }); ck('새로고침해도 조건 유지', await C.$$eval('.car', e => e.length) === 2);
await go(C, '/cars/?model=Model%20Y&price=4000-5000&year=2024'); ck('결과 없음 안내', /조건에 맞는 차가 없습니다/.test(await txt(C, '#cards'))); await C.click('[data-reset]'); await wait(200);
await C.evaluate(() => document.querySelectorAll('[data-cmp]')[0].click()); await wait(150); await C.evaluate(() => document.querySelectorAll('[data-cmp]')[2].click()); await wait(200); await shot(C, 'm2-cmpbar');
await C.click('[data-cmpopen]'); await C.waitForSelector('.cmpg', { timeout: 9000 }); await wait(400); ck('차량 비교', await C.$eval('.cmpg', d => d.querySelectorAll('.cmpg__head > a').length === 2 && /미확인/.test(d.innerText))); await shot(C, 'm2-compare'); await C.goBack({ waitUntil: 'networkidle0' }); await C.waitForSelector('[data-cmpclear]'); await wait(400); await C.click('[data-cmpclear]');
await C.evaluate(() => document.querySelector('[data-wish]').click()); await wait(200); ck('관심 개수 표시', await txt(C, '.tabbar [data-wishcount]') === '1'); await go(C, '/cars/?wish=1'); ck('관심 차량만 보기', await C.$$eval('.car', e => e.length) === 1);
await go(C, '/'); await C.evaluate(() => { const f = document.querySelector('#finder'); f.model.value = 'Model 3'; f.budget.value = '4500'; f.requestSubmit(); }); await wait(2500); ck('HOME 검색이 차량 구매로 연결', /cars\/\?model=Model/.test(C.url()) && await C.$$eval('.car', e => e.length) === 3, C.url());
await go(C, '/car/?id=testcar00000'); ck('상세 관심 버튼', !!(await C.$('#wish'))); await shot(C, 'm3-car');
ck('비공개 정보 미노출', !/비밀메모|12가3456.*메모/.test(await C.content()));

console.log('\n[접수 꺼짐 상태]');
await go(C, '/sell/'); ck('접수 꺼짐: 전화·카카오만 안내', !(await C.$('form.lead')) && !!(await C.$('.formoff a[href^="tel:"]'))); await go(C, '/contact/'); ck('상담: 전화·카카오 연결', !!(await C.$('.cx__direct a[href^="sms:"]')) && !!(await C.$('.cx__direct a[href^="tel:"]'))); await shot(C, 'm4-contact-off');
ck('통계 꺼짐: 기록 없음', (await rows('events')).length === 0);

console.log('\n[관리용: 로그인과 메뉴]');
await go(A, '/admin/'); await A.waitForSelector('#lf', { timeout: 15000 }).catch(() => 0); ck('비로그인 차단', !!(await A.$('#lf')) && !(await A.$('.side')));
await A.$eval('#lf', f => { f.email.value = 'admin@partners.test'; f.pw.value = 'test-pass-1'; f.requestSubmit(); }); await A.waitForSelector('.kpi', { timeout: 15000 }); await wait(800);
ck('10개 상위 메뉴', await A.$$eval('.side nav .side__g', b => b.map(x => x.innerText.trim()).join()) === 'HOME,차량 관리,고객 관리,매입 레이더,매출 및 손익,수요분석,중고차 시장분석,마케팅 분석,홈페이지 관리,사업 설정', await A.$$eval('.side nav .side__g', b => b.map(x => x.innerText)));
ck('그룹 구분 3개', await A.$$eval('.side__sec', b => b.map(x => x.innerText.trim()).join()) === '영업 관리,사업 분석,운영 관리');
ck('전환: 관리용 선택 표시', await A.$eval('.hd .mode [aria-current]', e => e.textContent) === '관리용'); await shot(A, 'p1-dash', true);
const links = await A.$$eval('.side nav a', a => [...new Set(a.map(x => x.getAttribute('href')))]); ck('하위 메뉴 수', links.length >= 43, links.length);
for (const l of links) { await ahash(l); const r = await A.evaluate(() => ({ bad: !!document.querySelector('.note--bad'), title: document.querySelector('#mtitle').textContent, cur: document.querySelector('.side a[aria-current]')?.textContent || '', over: document.documentElement.scrollWidth > innerWidth, undef: /undefined|NaN|\[object/.test(document.querySelector('.page').innerText) })); ck(`메뉴 ${l} ${r.title}`, !r.bad && !r.over && !r.undef && (r.cur.trim() === r.title || l === '#/'), r); }
await ahash('#/'); await A.evaluate(() => document.querySelectorAll('details[data-more]').forEach(d => { d.open = true; })); ck('데이터 없으면 빈 상태', /데이터 수집 전/.test(await body(A)));

console.log('\n[데이터 연동: 접수와 통계 켜기]');
await ahash('#/settings/data'); await shot(A, 'p-integrations'); await A.click('label:has([data-k=formsOpen])'); await confirmOk(); ck('접수 시작', await toast(A, /시작했습니다/)); await wait(400); await A.click('label:has([data-k=analytics])'); await confirmOk(); await wait(700);
C = await mobile(); await go(C, '/?utm_source=youtube&utm_medium=video&utm_content=dQw4w9WgXcQ'); await go(C, '/sell/'); await shot(C, 'm5-sell', true);
await wait(1600); await submit(C); await wait(200); ck('필수 항목 안내', /모델, 연식, 주행거리/.test(await txt(C, '.sl__err')));
for (const s of ['.sl__m:nth-child(4)', '.sl__ch:has(input[value="RWD"])', '.sl__ch:has(input[value="2023"])', '.sl__ch:has(input[value="3~6만"])', '.sl__ch:has(input[value="FSD"])']) await C.click(s);
await setF(C, { soh: '92', price: '3500', name: '김판매', phone: '010-1111-2222' }); await submit(C); await wait(200); ck('동의 없이는 접수 불가', /동의/.test(await txt(C, '.sl__err')));
{ const fs = await import('node:fs'); const f = path.resolve(OUT, 'lead.jpg'); fs.writeFileSync(f, await jpg(10)); for (const n of [0, 4]) { await (await C.$(`[data-slot="${n}"]`)).uploadFile(f); await wait(800); } }
ck('사진 미리보기', await C.$$eval('.sl__pic img', e => e.length) === 2); await setF(C, { consent: true }); await submit(C); ck('판매 접수 완료', !!(await C.waitForSelector('.sl--done', { timeout: 12000 }).catch(() => 0)) && /접수했습니다/.test(await txt(C, '.sl--done'))); await shot(C, 'm5-sell-done');
await go(C, '/car/?id=testcar00000'); await C.evaluate(() => document.querySelector('[data-cta]').click()); await wait(400); ck('상세에서 방문 예약 연결', !!(await C.$('.bar a[href*="type=visit"]'))); await shot(C, 'm3-sheet');
await go(C, '/contact/?type=visit&v=testcar00000'); await C.waitForSelector('.visit-calendar', { timeout: 10000 }); ck('문의 차량 표시', /Model 3 Long Range AWD/.test(await txt(C, '.visit-car'))); const tm = day(2); if (!(await C.$(`[data-act="date:${tm}"]`))) { await C.click('[data-act="month:1"]'); await wait(200); } await C.click(`[data-act="date:${tm}"]`); await wait(800); await C.click('.visit-times button:not([disabled])'); await C.click('[data-act=next]'); await wait(300);
await C.type('[name=name]', '이방문'); await C.type('[name=phone]', '01033334444'); await C.click('[data-act=next]'); await wait(300); await C.click('[name=consent]'); await wait(1600); await shot(C, 'm4-visit', true); await C.click('[data-act=next]'); await C.waitForSelector('.visit-done', { timeout: 10000 }); ck('방문 예약은 확정이 아님을 안내', /예약 확인 대기 중/.test(await txt(C, '.visit-done')));
await go(C, '/contact/?type=want'); await wait(1600); await setF(C, { model: 'Model Y' }); await setF(C, { budget: '4,000만원 이하', name: '박희망', phone: '01055556666', consent: true }); await submit(C); await C.waitForSelector('.done', { timeout: 10000 }); ck('희망 매물 등록', true);
await go(C, '/contact/?type=buy&v=testcar00000'); await wait(1600); await setF(C, { name: '이방문', phone: '01033334444', message: '구매 문의', consent: true }); await submit(C); await C.waitForSelector('.done', { timeout: 10000 });
await go(C, '/cars/?model=Model%20X&year=2023'); await wait(2200); await go(C, '/cars/?model=Model%20S&km=20000'); await wait(2200); await C.evaluate(() => { const a = document.querySelector('a[href^="tel:"]'); a.addEventListener('click', e => e.preventDefault()); a.click(); }); await wait(700);
const ev = await rows('events'), T = ev.map(e => e.f.t.stringValue); ck('이용 기록: 방문·조회·검색·없음·클릭·접수', ['visit', 'view', 'search', 'empty', 'tel', 'lead', 'form'].every(t => T.includes(t)), T); ck('HOME 방문 기록', T.includes('home'), T); ck('유입 경로 기록', ev.some(e => e.f.src?.mapValue.fields.content?.stringValue === 'dQw4w9WgXcQ')); ck('기록에 개인정보 없음', !JSON.stringify(ev).match(/0101111|김판매/));
const ld = await rows('leads'); ck('접수 4건, 유입 경로 포함', ld.length === 4 && ld.every(l => l.f.src.mapValue.fields.source.stringValue === 'youtube'), ld.length);

console.log('\n[관리용: 고객·매입·판매·손익]');
await ahash('#/'); await A.evaluate(() => document.querySelectorAll('details[data-more]').forEach(d => { d.open = true; })); ck('대시보드 신규 접수 반영', /신규 구매 상담\s*1/.test(await body(A)) && /신규 매입 상담\s*1/.test(await body(A)) && /예정된 방문\s*1/.test(await body(A)), (await body(A)).slice(0, 500)); await shot(A, 'p1-dash2', true);
await A.reload({ waitUntil: 'networkidle0' }); await wait(800); ck('헤더 신규 접수 알림', /신규 접수 4/.test(await txt(A, '#newleads')));
await A.evaluate(() => [...document.querySelectorAll('.kpi--auto a')].find(a => /매입 상담/.test(a.textContent)).click()); await wait(1200); ck('요약 카드 → 해당 메뉴', /customers\/sell/.test(A.url()) && /김판매/.test(await body(A))); await shot(A, 'p2-leads');
await A.click('[data-open]'); await wait(1500); ck('상담 상세: 사진과 입력 내용', await A.$$eval('.lead-pics img', async i => { await Promise.all(i.map(x => x.decode().catch(() => 0))); return i.length === 2 && i.every(x => x.naturalWidth > 0); }) && /42,000km/.test(await txt(A, 'dialog')) && !(await A.$('dialog dd b')), await txt(A, 'dialog')); await shot(A, 'p2-lead');
await A.select('#st', 'offer'); await A.type('#nt', '3,300 제안'); await A.click('#sv'); ck('상태·기록 저장', await toast(A, /저장했습니다/)); await wait(700); ck('상태 반영', /가격 제안/.test(await txt(A, '.tbl')));
await ahash('#/customers/buy'); await A.click('#add'); await wait(300); await setF(A, { name: '최전화', phone: '010-7777-8888', vehicleId: 'testcar00005' }); await submit(A); ck('전화 상담 직접 등록', await toast(A, /등록했습니다/)); await wait(800);
await ahash('#/customers/history'); ck('같은 연락처는 한 고객', /구매 상담 1, 방문 예약 1/.test(await body(A)), (await body(A)).slice(0, 600));
await ahash('#/vehicles/purchase'); await A.click('[data-id=testcar00005] [data-a=buy]'); await wait(300); await setF(A, { purchasePrice: '8000', purchaseDate: day(-20), purchaseFrom: '경매' }); await submit(A); ck('매입 정보 저장', await toast(A, /저장했습니다/)); await wait(900);
await A.click('[data-id=testcar00005] [data-a=cost]'); await wait(300); await setF(A, { category: '정비·소모품', amount: '50' }); await submit(A); await wait(1200); ck('예상 수익 = 8,950-8,000-50', /\+900만원/.test(await A.$eval('[data-id=testcar00005]', e => e.innerText)), await A.$eval('[data-id=testcar00005]', e => e.innerText)); await shot(A, 'p3-purchase');
const buyer = (await rows('leads')).find(l => l.f.name.stringValue === '이방문' && l.f.type.stringValue === 'buy').id;
await ahash('#/vehicles/sales'); await A.select('[data-id=testcar00005] [data-st]', 'sold'); await confirmOk(); await A.waitForSelector('dialog [name=salePrice]', { timeout: 8000 }); await setF(A, { salePrice: '8800', buyerLeadId: buyer }); await submit(A); await wait(1500);
await ahash('#/finance/vehicles'); ck('확정 수익 = 8,800-8,000-50', /\+750만원/.test(await body(A))); await shot(A, 'p4-finance');
await ahash('#/finance'); ck('월 매출 반영', /8,800만원/.test(await body(A))); await shot(A, 'p4-sales'); await ahash('#/finance/turnover'); ck('판매 소요 20일', /20일/.test(await body(A))); await shot(A, 'p4-turnover');
await ahash('#/marketing/youtube'); ck('영상별 계약·매출 기여', /8,800만원/.test(await body(A)), (await body(A)).slice(0, 700)); await shot(A, 'p5-youtube');
await ahash('#/demand/models'); ck('검색·희망·없는 매물 반영', /Model Y/.test(await body(A)) && /Model S/.test(await body(A))); await shot(A, 'p6-models'); await ahash('#/demand/funnel'); ck('전환 단계', /구매 전환 단계/.test(await body(A))); await shot(A, 'p6-funnel');
C = await mobile(); await go(C, '/cars/'); ck('판매 완료 차량은 고객 목록에서 제외', /판매 중 6대, 계약 진행 1대/.test(await txt(C, '#cnt')));
await ahash('#/vehicles/sales'); await A.click('[data-id=testcar00001] [data-a=price]'); await wait(300); await setF(A, { p: '2890' }); await submit(A); await wait(1200); await go(C, '/cars/'); ck('가격 변경이 고객 화면에 반영', /2,890만원/.test(await body(C)));
const leak = await C.evaluate(async D => { const o = {}; for (const c of ['vehicleFinance/testcar00005', 'expenses', 'leads', 'events', 'insights', 'marketListings', 'vehicles/testcar00000/private/data', 'users', 'vehicleStatusHistory', 'appSettings']) o[c] = (await fetch(`${D}/${c}`)).status; return o; }, DOCS); ck('고객이 내부 데이터를 직접 호출해도 차단', Object.values(leak).every(s => s === 403), leak);

console.log('\n[관리용: 시장·수요 자료]');
await ahash('#/market'); for (let i = 0; i < 3; i++) { await A.click('[data-add]'); await wait(250); await setF(A, { kind: 'deal', model: 'Model Y', trim: 'RWD', year: '2023', km: '40000', price: String(3600 + i * 100), source: '테스트' }); await submit(A); await wait(900); }
ck('시장 자료 3건', /3,700만원/.test(await body(A))); await ahash('#/market/prices'); await A.click('[data-k=deal]'); await wait(200); ck('실거래 중앙값', /3,700만원/.test(await body(A))); await shot(A, 'p7-prices');
await ahash('#/market/buying'); await A.select('[data-c=model]', 'Model Y'); await wait(200); for (const [k, v] of [['cost', '100'], ['margin', '200']]) { await A.$eval(`[data-c=${k}]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v); await wait(150); } ck('적정 매입가 = 3,700-100-200', /3,400만원/.test(await txt(A, '.funnel')), await txt(A, '.funnel')); await shot(A, 'p7-buying');
if (process.env.SEED) { await ahash('#/demand'); const f = await A.$('#impf'); await f.uploadFile(process.env.SEED); await confirmOk(); ck('수요분석 자료 불러오기', await toast(A, /추가했습니다/)); await wait(900); for (const t of ['', '/segments', '/psychology', '/models']) { await ahash('#/demand' + t); await shot(A, 'p6-demand' + t.replace('/', '-'), true); } ck('출처·기준일 표시', /조사 기간/.test(await body(A)) && /기준일/.test(await body(A))); }
await ahash('#/demand/segments'); await A.click('[data-add]'); await wait(250); await setF(A, { kind: 'external', title: '출처 없는 통계' }); await submit(A); ck('출처 없는 외부 통계는 저장 불가', await toast(A, /모두 필요합니다/));

console.log('\n[관리용: 홈페이지 관리]');
await ahash('#/home'); await shot(A, 'p8-home', true); await A.evaluate(() => { const r = document.querySelector('.secrow[data-id=battery]'); r.querySelector('[data-sv]').click(); for (let i = 0; i < 4; i++) document.querySelector('.secrow[data-id=finance] [data-up="-1"]').click(); }); await A.click('#save'); ck('HOME 순서 저장', await toast(A, /반영/)); await wait(600);
await go(C, '/'); ck('영역 끄기 반영', await C.$eval('#battery', e => e.hidden)); ck('영역 순서 반영', await C.evaluate(() => { const o = [...document.querySelectorAll('#secs>[data-sec]')].map(e => e.dataset.sec); return o.indexOf('finance') === 2; }), await C.evaluate(() => [...document.querySelectorAll('#secs>[data-sec]')].map(e => e.dataset.sec)));
ck('다른 설정은 그대로', (await rows('homepageSettings'))[0].f.formsOpen?.booleanValue === true);
await ahash('#/site/menus'); await A.click('label:has([data-m=sell])'); await wait(900); await go(C, '/'); ck('메뉴 끄기 반영', !/내 차 판매/.test(await C.$eval('#navLinks', e => e.textContent))); await go(C, '/sell/'); ck('꺼진 메뉴 주소 접속 안내', /준비 중인 화면/.test(await body(C))); await A.click('label:has([data-m=sell])'); await wait(700);
for (const [h, d] of [['guide', { category: '배터리', title: '배터리 가이드', body: '본문 <script>x</script>' }], ['youtube', { title: '테스트 영상', url: 'https://youtu.be/dQw4w9WgXcQ' }], ['reviews', { title: '만족합니다', author: '김**', body: '좋아요' }]]) { await ahash('#/site/' + h); await A.click('[data-add]'); await wait(300); await setF(A, d); await submit(A); await wait(1000); await A.click('label:has([data-pub])'); await wait(900); }
ck('동의 없는 후기는 공개 불가', !(await A.$eval('[data-pub]', e => e.checked))); await A.click('[data-e]'); await wait(300); await setF(A, { permit: true }); await submit(A); await wait(900); await A.click('label:has([data-pub])'); await wait(900); await ahash('#/site/menus'); await A.click('label:has([data-m=reviews])'); await wait(800);
await go(C, '/guide/'); ck('가이드 반영', /배터리 가이드/.test(await body(C))); await C.evaluate(() => document.querySelector('.art').open = true); await shot(C, 'm6-guide', true); await go(C, '/reviews/'); ck('후기 반영', /만족합니다/.test(await body(C))); await shot(C, 'm6-reviews'); await go(C, '/story/'); ck('이야기: 대표 소개와 영상', /테스트 딜러/.test(await body(C)) && /테스트 영상/.test(await body(C))); await shot(C, 'm6-story', true); await go(C, '/'); ck('HOME에 영상·후기', await C.$eval('#youtube', e => !e.hidden) && await C.$eval('#reviews', e => !e.hidden)); ck('관리자가 만든 글의 HTML은 실행되지 않음', !(await C.$('script:not([src])')));
await ahash('#/site/youtube'); await A.click('[data-e]'); await wait(300); await setF(A, { vehicleId: 'testcar00000' }); await submit(A); await wait(1000); await go(C, '/'); ck('영상 속 차량 연결', /car\/\?id=testcar00000/.test(await C.$eval('.vidcar', e => e.href)));
await put('contents/ytsold', { type: 'youtube', published: true, order: 9, title: '팔린 차 영상', url: 'https://youtu.be/dQw4w9WgXcQ', vehicleId: 'gonecar00001', vehicleModel: 'Model Y' }); await go(C, '/'); ck('판매된 영상 차량은 같은 모델 안내', /판매 완료/.test(await C.$$eval('.vidcar', e => e.at(-1).innerText)) && /Model Y/.test(await C.$$eval('.vidcar', e => e.at(-1).innerText)));
await ahash('#/home'); await A.$eval('[data-k=heroEn]', e => { e.value = 'SECOND OWNER'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await A.click('label:has([data-hm="Model X"])'); await A.click('label:has([data-k=heroIntro])'); { const fs = await import('node:fs'), f = path.resolve(OUT, 'hero.jpg'); fs.writeFileSync(f, await jpg(220)); await (await A.$('[data-img=heroImgM]')).uploadFile(f); await wait(900); } await A.click('#save'); ck('첫 화면 설정 저장', await toast(A, /반영/)); await wait(700);
{ const p = await mobile(); await go(p, '/'); await wait(800); ck('영문 제목·모델·연출 끄기·스마트폰 이미지 반영', await p.evaluate(() => document.querySelector('#heroEn').textContent === 'SECOND OWNER' && document.querySelectorAll('#heroModels a').length === 3 && !document.documentElement.classList.contains('intro') && document.querySelector('#top').classList.contains('has-photo'))); await p.browserContext().close(); }
await A.click('[data-imgx=heroImgM]'); await A.click('#save'); await toast(A, /반영/); await wait(700); { const p = await mobile(); await go(p, '/'); ck('기본 차량 화면으로 복귀', await p.$eval('#top', e => !e.classList.contains('has-photo'))); await p.browserContext().close(); }
await ahash('#/site/preview'); await wait(2000); const fr = A.frames().find(f => f !== A.mainFrame()); ck('미리보기는 실제 고객 화면, 기본 PC', !!fr && await fr.evaluate(() => innerWidth) === 1440 && !(await fr.$('.adminbar'))); await shot(A, 'p8-preview'); await A.select('#pvp', 'cars/'); await wait(2000); ck('미리보기 화면 선택', /cars\//.test(fr.url())); await A.click('[data-m=phone]'); await wait(600); ck('모바일 미리보기', await fr.evaluate(() => innerWidth) === 390);

console.log('\n[전환]');
const before = (await rows('events')).length;
await A.evaluate(() => document.querySelector('.hd .mode a').click()); await A.waitForSelector('.adminbar', { timeout: 10000 }); ck('고객용 → 실제 홈페이지와 전환 바', /view=customer/.test(A.url()) && await A.$eval('.adminbar [aria-current]', e => e.textContent) === '고객용'); await shot(A, 'p9-customer');
await go(A, '/cars/'); await A.waitForSelector('.adminbar'); await go(A, '/car/?id=testcar00000'); await A.waitForSelector('.adminbar'); ck('모든 고객 화면에 전환 바', true); await go(A, '/'); await wait(600); ck('고객 화면을 보는 동안 HOME 유지', !/admin/.test(A.url()), A.url());
ck('관리자 접속은 통계에서 제외', (await rows('events')).length === before); await A.evaluate(() => document.querySelector('.adminbar .switch a:last-child').click()); await A.waitForSelector('.kpi', { timeout: 12000 }); ck('관리용으로 복귀', true);
const F = await mobile(); await F.goto(BASE + '/cars/'); await F.evaluate(() => localStorage.setItem('partners-admin', '1')); await go(F, '/cars/'); await wait(2500); ck('표시값을 위조해도 전환 바 없음', !(await F.$('.adminbar')));

console.log('\n[관리용 모바일]');
const AM = await br.newPage(); await AM.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); watch(AM, '관리자 모바일');
for (const h of ['#/', '#/customers/buy', '#/vehicles/sales', '#/vehicles/purchase', '#/finance', '#/demand', '#/market', '#/home', '#/settings/data']) { await AM.goto(`${BASE}/admin/${h}`, { waitUntil: 'networkidle0' }); await AM.reload({ waitUntil: 'networkidle0' }); await wait(500); const w = await AM.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); ck(`모바일 ${h} 가로 넘침 없음`, w[0] <= w[1], w); if (['#/', '#/vehicles/sales', '#/customers/buy'].includes(h)) await shot(AM, 'am' + h.replace(/\W/g, '-')); }
for (const [n, u] of [['pc-home', '/'], ['pc-cars', '/cars/'], ['pc-sell', '/sell/'], ['pc-contact', '/contact/']]) { const c = await br.createBrowserContext(), p = await c.newPage(); await p.setViewport({ width: 1440, height: 1000 }); await go(p, u); await shot(p, n); ck(`PC ${u} 하단 바 숨김`, await p.$eval('.tabbar', e => getComputedStyle(e).display === 'none')); }
ck('브라우저 오류 없음', errs.length === 0, [...new Set(errs)]);
console.log(`\n통과 ${pass}, 실패 ${fail}`); await br.close(); process.exit(fail ? 1 : 0);
