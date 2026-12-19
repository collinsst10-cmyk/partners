// 차량 등록 화면(미리보기 창, 색상, 사진) 통합 테스트. 에뮬레이터의 테스트 데이터를 초기화한다. 실행: tests/README.md
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:5520', OUT = process.env.OUT || '.';
const FS = `http://127.0.0.1:${process.env.FS_PORT || 8080}`, AU = `http://127.0.0.1:${process.env.AU_PORT || 9099}`, ST = `http://127.0.0.1:${process.env.ST_PORT || 9199}`;
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const DOCS = `${FS}/v1/projects/demo-partners/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: v };
const put = (p, d) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
const doc = async p => (await (await fetch(`${DOCS}/${p}`, { headers: OWN })).json()).fields;
const stFile = async (p, h = {}) => (await fetch(`${ST}/v0/b/demo-partners.appspot.com/o/${encodeURIComponent(p)}?alt=media`, { headers: h })).status;

await fetch(`${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
const su = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@partners.test', password: 'test-pass-1', returnSecureToken: true }) })).json();
await put(`users/${su.localId}`, { role: 'admin', active: true, name: '테스트' });
await put('dealerProfiles/main', { name: '테스트 딜러', title: '대표', phone: '010-0000-0000', kakao: 'https://pf.kakao.com/_test', hours: '10:00-19:00', address: '테스트 주소', company: '테스트 상사', companyAddress: 'a', companyPhone: '02-000-0000', employeeNo: '1' });
await put('homepageSettings/main', { analytics: true, formsOpen: true });

const br = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run', '--window-size=1600,1000'] });
const errs = [], watch = (p, t) => { p.on('pageerror', e => errs.push(`${t}: ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FAILED|ytimg|40[034]|bad.jpg|retry-limit-exceeded|UploadError/.test(m.text())) errs.push(`${t}: ${m.text()}`); }); };
const A = await br.newPage(); await A.setViewport({ width: 1600, height: 1000 }); watch(A, '관리자');
const shot = (p, n, o = {}) => p.screenshot({ path: path.join(OUT, n + '.png'), ...o });
const txt = (p, s) => p.$eval(s, e => e.textContent.trim()).catch(() => null);
const toast = async re => { for (let i = 0; i < 75; i++) { const t = await txt(A, '#toast'); if (t && re.test(t)) return true; await wait(200); } return false; };
const fire = (sel, v, p = A) => p.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const ok = async () => { await A.waitForSelector('dialog [data-ok]'); await A.$$eval('dialog [data-ok]', b => b.at(-1).click()); await wait(350); };
const ids = () => A.$$eval('#photos .ph-i[data-id]', e => e.map(x => x.dataset.id));
const ready = n => A.waitForFunction(n => document.querySelectorAll('#photos .ph-i[data-id]').length === n && !document.querySelector('#save').disabled, { timeout: 60000 }, n);

/* 테스트 사진: 실제 차량 그림을 얹은 4:3, 16:9, 세로 사진 */
await A.goto(BASE + '/cars/'); const files = [];
for (const [i, w, h] of [[1, 2400, 1800], [2, 2400, 1800], [3, 2400, 1350], [4, 1500, 2000], [5, 2400, 1800], [6, 2400, 1800]]) {
  const b = await A.evaluate(async (i, w, h) => { const im = new Image(); im.src = '/assets/hero/hero-car-1710.webp'; await im.decode().catch(() => {}); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = ['#5d6b78', '#746a5b', '#59705f', '#6a5d75', '#80705f', '#4f6675'][i - 1]; x.fillRect(0, 0, w, h); if (im.naturalWidth) { const k = w * .94 / im.naturalWidth; x.drawImage(im, w * .03, (h - im.naturalHeight * k) / 2, w * .94, im.naturalHeight * k); } x.fillStyle = '#fff'; x.font = '600 110px sans-serif'; x.fillText('TEST ' + i, 60, 150); return c.toDataURL('image/jpeg', .92).split(',')[1]; }, i, w, h);
  const f = path.resolve(OUT, `p${i}.jpg`); fs.writeFileSync(f, Buffer.from(b, 'base64')); files.push(f);
}
const bad = path.resolve(OUT, 'bad.jpg'); fs.writeFileSync(bad, 'not an image');

await A.goto(BASE + '/admin/#/vehicles/new'); await A.waitForSelector('#lf'); await A.$eval('#lf', f => { f.email.value = 'admin@partners.test'; f.pw.value = 'test-pass-1'; f.requestSubmit(); });
await A.waitForSelector('#t-basic', { timeout: 20000 }); await wait(500);

console.log('\n[등록 화면과 기본 정보]');
ck('우측 고정 미리보기 제거', !(await A.$('.ed__pv')) && !(await A.$('.ed iframe')));
ck('버튼 순서: 미리보기, 임시 저장, 등록 완료', (await A.$$eval('.ph--ed .btn', b => b.filter(x => !x.hidden).map(x => x.textContent.trim()).join())) === '미리보기,임시 저장,등록 완료' && !!(await A.$('#pvbtn svg')), await A.$$eval('.ph--ed .btn', b => b.map(x => x.textContent)));
ck('테슬라는 연료 유형 입력 없음', !(await A.$('[data-k=fuel]')));
await fire('#make', '__other'); ck('다른 제조사는 연료 선택 가능', !!(await A.$('[data-k=fuel]'))); await fire('[data-k=fuel]', '가솔린'); ck('다른 연료면 전기차 정보 숨김', await A.$eval('#evBox', e => e.hidden));
await fire('#make', 'Tesla'); ck('테슬라로 되돌리면 전기차', !(await A.$('[data-k=fuel]')) && await A.$eval('#evBox', e => !e.hidden));
await fire('#model', 'Model Y'); await fire('#trim', 'Long Range AWD'); for (const [k, v] of [['year', '2023'], ['km', '21000'], ['price', '4380']]) await fire(`[data-k=${k}]`, v);
const chip = (k, c) => A.click(`[data-color=${k}][data-code="${c}"]`);
ck('외장 7개, 내장 6개 색상 칩', (await A.$$('[data-color=ext]')).length === 7 && (await A.$$('[data-color=int]')).length === 6);
await chip('ext', 'white'); await chip('int', 'black-white'); ck('색상은 하나만 선택', (await A.$$('[data-color=ext][aria-checked=true]')).length === 1 && (await A.$$('[data-color=int][aria-checked=true]')).length === 1);
// v4.94 한 화면 맞춤(fit.css)에서 칩이 작아지며 모서리 8px가 됐다. 둥근 사각형(원형 아님)인지만 본다
ck('칩은 둥근 사각형, 두 색은 나누어 표시', await A.$eval('[data-code="black-white"] i', e => { const r = parseFloat(getComputedStyle(e).borderRadius); return /gradient/.test(getComputedStyle(e).backgroundImage) && r >= 6 && r <= 12; }));
await chip('ext', 'other'); ck('기타는 직접 입력', !!(await A.$('[data-k=extColor]'))); await fire('[data-k=extColor]', '퀵실버');
await A.keyboard.press('Escape'); await shot(A, 'ed-basic');
await chip('ext', 'white'); ck('목록 색으로 바꾸면 입력칸 사라짐', !(await A.$('[data-k=extColor]')));
await chip('ext', 'other'); await fire('[data-k=extColor]', '퀵실버');

console.log('\n[미리보기 창]');
const popup = async () => { const t = new Promise(r => A.once('popup', r)); await A.click('#pvbtn'); return Promise.race([t, wait(2500).then(() => null)]); };
const V = await popup(); ck('별도 브라우저 창으로 열림', !!V); watch(V, '미리보기 창');
const frame = async () => { for (let i = 0; i < 60; i++) { const f = V.frames().find(x => x.url().includes('preview=1')); if (f && await f.$('.price').catch(() => null)) return f; await wait(200); } return V.frames().at(-1); };
const F = await frame(), ft = () => F.evaluate(() => document.body.innerText);
ck('저장하지 않아도 실제 상세 화면 표시', /Model Y/.test(await ft()) && /4,380/.test(await ft()) && /퀵실버/.test(await ft()), await ft());
ck('기본은 스마트폰, 너비 390px', await V.$eval('[data-m=phone]', e => e.getAttribute('aria-pressed') === 'true') && await F.evaluate(() => innerWidth) === 390, await F.evaluate(() => innerWidth));
ck('창 제목에 차량명', /Model Y Long Range AWD/.test(await txt(V, '#name')));
ck('고객용 컴포넌트를 그대로 사용', V.frames().some(f => /\/car\/\?preview=1$/.test(f.url())));
// 차량 상세 개편(v3) 뒤 '연료' 줄은 전체 정보에만 있다. 테슬라는 다른 연료가 보이지 않고 배터리 정보 영역이 있는지 본다
ck('전기 차량으로 표시', await F.evaluate(() => !/가솔린|디젤|하이브리드/.test(document.body.textContent) && /배터리/.test(document.body.textContent)));
await A.bringToFront(); await fire('[data-k=price]', '4150'); await wait(900); ck('입력 즉시 반영', /4,150/.test(await ft()));
const before = (await br.pages()).length; await popup(); await wait(800); ck('다시 눌러도 같은 창 재사용', (await br.pages()).length === before);
await V.bringToFront(); await V.setViewport({ width: 520, height: 900 }); await wait(400); await shot(V, 'pv-phone');
await V.click('[data-m=pc]'); await V.setViewport({ width: 1480, height: 900 }); await wait(700); ck('PC는 창 너비를 그대로 사용', await F.evaluate(() => innerWidth) === 1480 && !(await V.$('.pvw__dv--phone')), await F.evaluate(() => innerWidth)); await shot(V, 'pv-pc');
const ev0 = (await (await fetch(`${DOCS}/events`, { headers: OWN })).json()).documents?.length || 0;
// 개편된 상세는 상담을 시트 버튼으로 연다. 화면에 링크가 없을 수 있어, 없으면 같은 종류의 링크를 넣고 눌러 차단 처리를 확인한다
for (const [s, h] of [['a[href^="tel:"]', 'tel:01000000000'], ['a[href*="kakao"]', 'https://pf.kakao.com/_test'], ['a[href*="contact/"]', '../contact/?car=x']]) { if (!(await F.$$(s)).length) await F.evaluate(h => { const a = document.createElement('a'); a.href = h; a.textContent = 'x'; document.body.append(a); }, h); await F.$eval(s, e => e.click()); }
await wait(600); ck('전화·카카오톡·접수·이동 차단', (await br.pages()).length === before && F.url().includes('preview=1') && await F.evaluate(() => /미리보기에서는/.test(document.querySelector('#toast')?.textContent || '')));
ck('이용 기록을 남기지 않음', ((await (await fetch(`${DOCS}/events`, { headers: OWN })).json()).documents?.length || 0) === ev0);
await V.reload(); await wait(3500); ck('미리보기 창을 새로고침해도 다시 연결', /4,150/.test(await (await frame()).evaluate(() => document.body.innerText)));
{ const p = await (await br.createBrowserContext()).newPage(); await p.goto(BASE + '/admin/preview.html'); await wait(800); ck('미리보기 주소만으로는 아무 정보도 없음', !/Model Y|4,150/.test(await p.evaluate(() => document.body.innerText)) && p.frames().every(f => !f.url().includes('/car/'))); await p.goto(BASE + '/car/?preview=1'); await wait(1200); ck('고객이 preview 주소로 열어도 미등록 차량 없음', !/Model Y/.test(await p.evaluate(() => document.body.innerText))); await p.browserContext().close(); }

console.log('\n[사진 추가]');
await A.bringToFront(); await A.click('#t-photo'); await wait(300); ck('빈 상태는 업로드 영역', !!(await A.$('#drop'))); await shot(A, 'ph-empty');
await (await A.$('#files')).uploadFile(...files.slice(0, 5)); await ready(5); ck('여러 장 동시 추가', true);
ck('첫 사진이 대표', await A.$eval('#photos .ph-i:first-child .ph-i__cover', e => e.textContent === '대표') && await A.$eval('#cov img', e => e.src.startsWith('blob:')));
await (await A.$('#files')).uploadFile(files[1], files[5]); await ready(6); ck('같은 사진은 제외하고 알림', await toast(/이미 등록된 사진 1장/) && (await ids()).length === 6);
await (await A.$('#files')).uploadFile(bad); await A.waitForSelector('.ph-p [data-pp=retry]'); ck('열 수 없는 사진은 재시도와 제외 제공', true); await A.click('.ph-p [data-pp=drop]'); await wait(200); ck('제외하면 사라짐', !(await A.$('.ph-p')));
await A.evaluate(async () => { const b = await (await fetch('/assets/hero/hero-car-900.webp')).blob(), dt = new DataTransfer(); dt.items.add(new File([b], 'drop.webp', { type: 'image/webp' })); const t = document.querySelector('[data-shot=rear]'); for (const n of ['dragenter', 'dragover', 'drop']) t.dispatchEvent(new DragEvent(n, { bubbles: true, cancelable: true, dataTransfer: dt })); });
await ready(7); ck('끌어다 놓은 구도로 분류', await A.$eval('[data-shot=rear]', e => e.classList.contains('is-done')));
let o = await ids(); ck('미리보기 창에 사진 추가 반영', await (async () => { for (let i = 0; i < 20; i++) { const f = V.frames().find(x => x.url().includes('preview=1')); if (await f.$$eval('.gal__item', e => e.length) === 7) return true; await wait(200); } return false; })());

console.log('\n[사진 정리]');
const nth = i => `#photos .ph-i[data-id="${o[i]}"]`;
await A.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), nth(3)); await wait(200);
{ const a = await (await A.$(nth(3) + ' .ph-i__zoom')).boundingBox(), b = await (await A.$(nth(1))).boundingBox(); await A.mouse.move(a.x + 90, a.y + 70); await A.mouse.down(); await A.mouse.move(b.x + b.width * .5, b.y + b.height * .5, { steps: 14 }); await wait(250); await A.mouse.up(); await wait(400); }
const o2 = await ids(); ck('사진을 끌어 순서 변경', o2[1] === o[3], [o, o2]); ck('끌기 뒤 확대 창이 열리지 않음', !(await A.$('dialog.pz')));
o = o2; await A.focus(nth(2) + ' .ph-i__drag'); await A.keyboard.press('ArrowRight'); await wait(200); ck('키보드로 순서 변경', (await ids())[3] === o[2]);
o = await ids(); await A.hover(nth(1) + ' .ph-i__img'); await wait(250); await shot(A, 'ph-hover'); await A.click(nth(1) + ' [data-pa=cover]'); await wait(300); ck('대표 사진 지정', (await ids())[0] === o[1]);
o = await ids(); ck('미리보기 창에 대표 사진 변경 반영', await (async () => { const want = await A.$eval(nth(0) + ' img', e => e.src); for (let i = 0; i < 20; i++) { const f = V.frames().find(x => x.url().includes('preview=1')); if ((await f.$eval('.gal__item img', e => e.srcset)).includes(want)) return true; await wait(200); } return false; })());
await A.click('[data-change]'); await A.waitForSelector('.cpick'); await A.click(`.cpick [data-id="${o[2]}"]`); await wait(300); ck('대표 사진 변경 창', (await ids())[0] === o[2]);
o = await ids(); const wh = () => A.$eval(nth(0) + ' img', async i => { await i.decode().catch(() => {}); return i.naturalWidth / i.naturalHeight; }); const r0 = await wh();
await A.hover(nth(0) + ' .ph-i__img'); await A.click(nth(0) + ' [data-pa=rotate]'); await A.waitForFunction(x => document.querySelector('#photos .ph-i').dataset.id !== x, { timeout: 15000 }, o[0]); await wait(300); o = await ids(); ck('회전', Math.abs(await wh() - 1 / r0) < .02, [r0, await wh()]);
for (let i = 0; i < 3; i++) { const x = (await ids())[0]; await A.hover(nth(0) + ' .ph-i__img'); await A.click(nth(0) + ' [data-pa=rotate]'); await A.waitForFunction(x => document.querySelector('#photos .ph-i').dataset.id !== x, { timeout: 15000 }, x); await wait(250); o = await ids(); }
ck('미분류가 있으면 권장 정렬 꺼짐', await A.$eval('#psort', e => e.disabled));
const CLS = ['s:f45', 's:scratch', 's:trunk', 's:dash', 's:display', 's:wheel', 's:r45'];
for (let i = 0; i < 7; i++) { await fire(nth(i) + ' [data-mk=class]', CLS[i]); await wait(80); }
ck('구도별 완료 표시', await A.$eval('[data-shot=f45]', e => e.classList.contains('is-done') && !!e.querySelector('img')) && !(await A.$('[data-shot=front].is-done')));
await fire(nth(1) + ' [data-mn]', '조수석 문 하단 2cm'); await A.click('#psort'); await wait(400);
const cls = () => A.$$eval('#photos [data-mk=class]', e => e.map(x => x.value)); ck('권장 순서로 정렬', (await cls()).join() === 's:f45,s:r45,s:dash,s:display,s:trunk,s:wheel,s:scratch', await cls()); o = await ids();
await A.evaluate(() => scrollTo(0, 0)); await wait(300); await shot(A, 'ph-full', { fullPage: true });
ck('차량 상태 공개 영역', (await A.$$('.flw .flw__i')).length === 6 && /1장 공개/.test(await txt(A, '.flw__h')));
ck('작업 현황: 업로드·정리 완료, 다음은 개인정보 확인', (await A.$$eval('.pst__flow li', l => l.map(x => x.className))).slice(0, 2).every(c => c.includes('is-done')) && /개인정보 확인 0\/7/.test(await txt(A, '.pst__flow li:nth-child(3)')) && /번호판·얼굴 확인/.test(await txt(A, '.pst__next')));
const pcat = k => A.$eval(`#pcats [data-filter="${k}"]`, e => e.click());
ck('구도별 등록 개수', /1장/.test(await txt(A, '[data-shot=f45] .gd__t')) && /없음/.test(await txt(A, '[data-shot=front] .gd__t')));
await pcat('int'); await wait(200); ck('분류별 보기', (await A.$$('#photos .ph-i[data-id]')).length === 2 && /실내 2장 \/ 전체 7장/.test(await txt(A, '#pcount')));
{ const v = await A.$$eval('#photos .ph-i[data-id]', e => e.map(x => x.dataset.id)); await A.focus(`#photos .ph-i[data-id="${v[1]}"] .ph-i__drag`); await A.keyboard.press('ArrowLeft'); await wait(200); await pcat(''); await wait(200);
  ck('분류 안에서 순서 변경(다른 분류 위치 유지)', (await cls()).join() === 's:f45,s:r45,s:display,s:dash,s:trunk,s:wheel,s:scratch', await cls());
  await pcat('int'); await wait(200); await A.focus(`#photos .ph-i[data-id="${v[1]}"] .ph-i__drag`); await A.keyboard.press('ArrowRight'); await wait(200); await pcat(''); await wait(200); o = await ids(); }
await A.click('[data-gd=int]'); await wait(200); await shot(A, 'ph-guide-int'); await A.click('[data-gd=ext]');
await A.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), nth(1)); await A.click(nth(1) + ' .ph-i__zoom'); await A.waitForSelector('dialog.pz'); await wait(500); ck('확대 보기와 세부 조작', /2 \/ 7/.test(await txt(A, '.pz__h b'))); await shot(A, 'ph-zoom'); await A.keyboard.press('ArrowRight'); await wait(200); ck('확대에서 다음 사진', /3 \/ 7/.test(await txt(A, '.pz__h b'))); await A.keyboard.press('Escape'); await wait(300);
for (const i of [4, 5]) { await A.hover(nth(i) + ' .ph-i__img'); await A.click(nth(i) + ' [data-pick]'); } ck('다중 선택', /2장 선택/.test(await txt(A, '#selbar'))); await A.evaluate(() => document.querySelector('#selbar').scrollIntoView({ block: 'center' })); await shot(A, 'ph-select'); await A.click('[data-sel=del]'); await ok(); ck('일괄 삭제', (await ids()).length === 5);
o = await ids(); for (const i of [1, 2]) { await A.hover(nth(i) + ' .ph-i__img'); await A.click(nth(i) + ' [data-pick]'); }
await fire('#selst', 'premium'); await A.click('[data-sel=look]'); await ok(); ck('일괄 보정 적용', await toast(/2장에 ‘(Premium|고급스러운)’ 보정/)); await ready(5); o = await ids();
await A.click('#chkall'); await ok(); o = await ids();

console.log('\n[저장과 업로드 오류]');
await A.setRequestInterception(true); let block = true; A.on('request', r => { if (block && r.method() === 'POST' && r.url().startsWith(ST)) r.abort(); else r.continue(); });
await A.click('#save'); await A.waitForSelector('.ph-i.is-fail [data-retryup]', { timeout: 60000 }); ck('업로드 실패 사진 표시와 다시 시도', true); ck('실패하면 차량이 만들어지지 않음', !((await (await fetch(`${DOCS}/vehicles`, { headers: OWN })).json()).documents?.length)); await shot(A, 'ph-fail');
block = false; await A.click('[data-retryup]'); ck('다시 시도로 저장 완료', await toast(/저장했습니다/)); await wait(1500);
const vid = await A.evaluate(() => location.hash.split('/').pop()), v = await doc(`vehicles/${vid}`), mids = ((await (await fetch(`${DOCS}/vehicles/${vid}/vehicleMedia`, { headers: OWN })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields).map(([k, x]) => [k, Object.values(x)[0]])) })).sort((a, b) => a.order - b.order);
ck('연료·색상 저장', v.fuel.stringValue === '전기' && v.extColor.stringValue === '퀵실버' && v.extColorCode.stringValue === 'other' && v.intColor.stringValue === '블랙 & 화이트' && v.intColorCode.stringValue === 'black-white');
ck('사진 순서·구도·설명 저장', mids.map(m => m.shot).join() === 'f45,r45,dash,display,scratch' && mids[4].note === '조수석 문 하단 2cm' && mids[4].category === '차량 상태 및 흠집', mids);
ck('원본과 최적화 사진을 따로 보관', mids.every(m => m.orig) && await stFile(`originals/${vid}/${mids[0].orig}`, OWN) === 200 && await stFile(`vehicles/${vid}/${mids[0].id}_m.jpg`, OWN) === 200);
ck('비로그인은 사진·원본 모두 차단', await stFile(`vehicles/${vid}/${mids[0].id}_m.jpg`) === 403 && await stFile(`originals/${vid}/${mids[0].orig}`) === 403);
{ const s = async z => (await (await fetch(`${ST}/v0/b/demo-partners.appspot.com/o/${encodeURIComponent(`vehicles/${vid}/${mids[0].id}_${z}.jpg`)}?alt=media`, { headers: OWN })).arrayBuffer()).byteLength; const [a, b, c] = [await s('s'), await s('m'), await s('l')]; ck('모바일용 사진은 가볍게', a < 60000 && b < 260000 && a < b && b < c, [a, b, c]); }

console.log('\n[고객 상세 연동]');
await A.waitForSelector('#t-sale'); await A.click('#t-sale'); await fire('#status', 'available'); await A.$eval('[data-p=plate]', e => { e.value = '12가3456'; e.dispatchEvent(new Event('input', { bubbles: true })); });
for (const [k, x] of [['legal.lien', 'none'], ['legal.presentationNo', 'T1'], ['legal.inspectionNo', 'T2'], ['legal.saleType', 'direct']]) await fire(`[data-k="${k}"]`, x);
await A.click('label:has(#pub)'); await wait(200); await A.click('#save'); await ok(); ck('공개', await toast(/홈페이지에 반영/)); await wait(800);
const UA = { 'iOS Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Android Chrome': 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', '카카오톡 인앱': 'Mozilla/5.0 (Linux; Android 15; SM-S921N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36;KAKAOTALK 2511080' };
for (const [n, ua] of Object.entries(UA)) for (const w of [360, 390, 430]) {
  const c = await br.createBrowserContext(), p = await c.newPage(); watch(p, n); await p.setUserAgent(ua); await p.setViewport({ width: w, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.evaluateOnNewDocument(() => { window.__cls = 0; new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); });
  await p.goto(`${BASE}/car/?id=${vid}`, { waitUntil: 'networkidle0' }); await wait(500);
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, n: document.querySelectorAll('.gal__item').length, pr: document.querySelector('.gal__item img').fetchPriority, lz: [...document.querySelectorAll('.gal__item img')].slice(2).every(i => i.loading === 'lazy'), nw: document.querySelector('.gal__item img').naturalWidth, cls: window.__cls, flaw: document.querySelector('.flaws')?.innerText || '' }));
  ck(`${n} ${w}px 사진 5장·가로 스크롤 없음·대표 우선 로딩·화면 밀림 없음`, m.sw <= w && m.n === 5 && m.pr === 'high' && m.lz && m.nw > 0 && m.cls < .1, m);
  if (w === 390) { ck(`${n} 흠집 사진과 설명`, /스크래치/.test(m.flaw) && /조수석 문 하단 2cm/.test(m.flaw), m.flaw); const r = await p.$$eval('.gal__item img', i => i.map(x => decodeURIComponent(x.src).match(/\/([a-z0-9]{12})_/)[1])); ck(`${n} 관리자와 같은 순서`, r.join() === mids.map(x => x.id).join(), [r, mids.map(x => x.id)]); await p.$eval('.flaws button', e => e.click()); await wait(700); ck(`${n} 흠집 사진 확대`, !!(await p.$('dialog.viewer[open]'))); await p.keyboard.press('Escape'); await wait(400); if (n === 'iOS Safari') { await shot(p, 'm-car'); await p.evaluate(() => document.querySelector('.flaws').scrollIntoView({ block: 'center' })); await wait(700); await shot(p, 'm-flaw'); } }
  await c.close();
}
{ const p = await (await br.createBrowserContext()).newPage(); await p.setViewport({ width: 1440, height: 900 }); await p.goto(`${BASE}/car/?id=${vid}`, { waitUntil: 'networkidle0' }); await p.evaluate(() => document.querySelector('.flaws').scrollIntoView({ block: 'center' })); await wait(700); await shot(p, 'pc-flaw'); ck('PC 상세 가로 스크롤 없음', await p.evaluate(() => document.documentElement.scrollWidth) <= 1440); }

console.log('\n[기존 데이터]');
await put('vehicles/oldcar000001', { stockNo: 'P25-0001', isTest: false, stage: 'complete', make: 'Tesla', model: 'Model 3', trim: 'RWD', year: 2022, km: 5000, price: 2990, fuel: '전기', status: 'preparing', published: false, rev: 1, extColor: '딥 블루', intColor: '블랙', cover: { mid: 'oldphoto0001', actual: true }, photoCount: 1, createdAt: null, updatedAt: null, statusAt: null });
await put('vehicles/oldcar000001/vehicleMedia/oldphoto0001', { order: 0, category: '외관 전면', actual: true, checked: true, w: 1080, h: 810 });
await A.goto(BASE + '/admin/#/vehicles/oldcar000001'); await A.reload(); await A.waitForSelector('#t-basic', { timeout: 20000 }); await wait(700);
ck('예전 색상명 유지', await A.$eval('[data-k=extColor]', e => e.value) === '딥 블루' && await A.$eval('[data-color=int][data-code=black]', e => e.getAttribute('aria-checked')) === 'true');
await A.click('#t-photo'); await wait(300); ck('예전 사진 분류 유지', await A.$eval('#photos [data-mk=class]', e => e.value) === 'c:외관 전면');
await A.click('#save'); ck('예전 차량 저장', await toast(/저장했습니다/)); const old = await doc('vehicles/oldcar000001/vehicleMedia/oldphoto0001'); ck('예전 사진 정보 손실 없음', old.category.stringValue === '외관 전면' && old.actual.booleanValue && (await doc('vehicles/oldcar000001')).extColor.stringValue === '딥 블루');

console.log('\n[관리자 모바일]');
const M = await br.newPage(); await M.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); watch(M, '관리자 모바일');
await M.goto(`${BASE}/admin/#/vehicles/${vid}`); await M.waitForSelector('#t-photo', { timeout: 20000 }); await wait(600); await shot(M, 'am-basic'); await M.evaluate(() => document.querySelector('#t-photo').click()); await wait(1200);
ck('스마트폰 사진 관리 가로 스크롤 없음', await M.evaluate(() => document.documentElement.scrollWidth) <= 390, await M.evaluate(() => document.documentElement.scrollWidth)); await shot(M, 'am-photo', { fullPage: true });
ck('브라우저 오류 없음', errs.length === 0, errs);
console.log(`\n통과 ${pass}, 실패 ${fail}`); await br.close(); process.exit(fail ? 1 : 0);
