// 단계 안내와 필수 항목 안내(차량 등록, 딜러 정보, 입력창, 고객 상담 양식) 통합 테스트. 에뮬레이터의 테스트 데이터를 초기화한다. 실행: tests/README.md
import puppeteer from 'puppeteer-core';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:5520', OUT = process.env.OUT || '.';
const FS = `http://127.0.0.1:${process.env.FS_PORT || 8080}`, AU = `http://127.0.0.1:${process.env.AU_PORT || 9099}`;
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const DOCS = `${FS}/v1/projects/demo-partners/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: v };
const put = (p, d) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: val(d).mapValue.fields }) });

await fetch(`${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
const su = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@partners.test', password: 'test-pass-1', returnSecureToken: true }) })).json();
await put(`users/${su.localId}`, { role: 'admin', active: true, name: '테스트' });
await put('dealerProfiles/main', { name: '테스트 딜러', phone: '010-0000-0000', company: '테스트 상사', companyAddress: 'a', employeeNo: '1' });
await put('homepageSettings/main', { formsOpen: true });

const br = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run', '--window-size=1500,1000'] });
const errs = [], watch = (p, t) => { p.on('pageerror', e => errs.push(`${t}: ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FAILED|ytimg|40[034]/.test(m.text())) errs.push(`${t}: ${m.text()}`); }); };
const A = await br.newPage(); await A.setViewport({ width: 1440, height: 950 }); watch(A, '관리자');
const shot = (p, n, o = {}) => p.screenshot({ path: path.join(OUT, 'g-' + n + '.png'), ...o });
const txt = (p, s) => p.$eval(s, e => e.textContent.trim()).catch(() => null);
const cls = (p, s) => p.$eval(s, e => e.className).catch(() => null);
const all = (p, s) => p.$$eval(s, e => e.map(x => x.textContent.trim()));
const active = p => p.evaluate(() => document.activeElement.dataset.k || document.activeElement.dataset.p || document.activeElement.name || document.activeElement.id);
const fire = (p, sel, v) => p.$eval(sel, (e, v) => { if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const go = async (p, h) => { await p.goto(`${BASE}/admin/#/`); await p.evaluate(h => { location.hash = h; }, h); await wait(1800); };

await A.goto(BASE + '/admin/'); await A.waitForSelector('#lf'); await A.$eval('#lf', f => { f.email.value = 'admin@partners.test'; f.pw.value = 'test-pass-1'; f.requestSubmit(); }); await A.waitForSelector('.kpi', { timeout: 20000 }); await wait(800);
console.log('\n[판매 시작 순서]');
ck('첫 할 일만 진하게, 나머지는 희미하게', (await A.$$eval('.startbox li', e => e.map(x => x.className).join())) === 'is-now,is-todo,is-todo,is-todo,is-done', await A.$$eval('.startbox li', e => e.map(x => x.className)));
ck('무엇이 빠졌는지와 바로 가기', /매매상사 전화번호/.test(await txt(A, '.startbox .is-now')) && (await all(A, '.startbox .btn')).join() === '딜러 정보 입력'); await shot(A, 'dash');

console.log('\n[딜러 정보]');
await A.click('.startbox .btn'); await A.waitForSelector('#gbar .need button');
ck('남은 항목 안내', (await all(A, '#gbar .need button')).join() === '매매상사 전화번호' && /6개 중 5개/.test(await txt(A, '#gbar')), await txt(A, '#gbar'));
await A.click('#gbar .need button'); await wait(700); ck('누르면 입력칸으로 이동', await active(A) === 'companyPhone' && /is-now/.test(await A.$eval('[data-k=companyPhone]', e => e.closest('.f').className))); await shot(A, 'dealer');
await A.keyboard.type('02-000-0000'); await wait(100); ck('채우면 완료로 바뀜', /모두 입력/.test(await txt(A, '#gbar'))); await A.click('#save'); await wait(1500);

console.log('\n[차량 등록 단계]');
await go(A, '#/vehicles/new'); await A.waitForSelector('#t-basic');
const st = () => A.$$eval('.stp', e => e.map(x => x.className.replace(/stp |is-/g, '')));
ck('1단계만 활성, 2~4단계는 희미하게', (await st()).join() === 'now,todo,todo,todo', await st());
ck('희미한 단계의 투명도', await A.$eval('#t-photo .stp__t', e => +getComputedStyle(e).opacity) < .6 && await A.$eval('#t-basic .stp__t', e => +getComputedStyle(e).opacity) === 1);
ck('번호 표시', (await A.$$eval('.stp__n', e => e.slice(0, 4).map(x => x.textContent).join(''))) === '1234');
ck('등록 필수와 공개 필수를 구분', (await all(A, '.need-l--reg .need button')).join() === '모델명,세부 등급,연식,주행거리,판매 가격' && (await all(A, '.need-l:not(.need-l--reg) .need button')).join() === '차량번호(법정 게재)', await all(A, '#gbar button'));
ck('지금 입력할 칸은 모델', await A.$$eval('.f.is-now', e => e.length === 1 && !!e[0].querySelector('#model')));
ck('다음 묶음은 희미하게', /is-now/.test(await cls(A, '#p-basic .stg:nth-of-type(1)')) && /is-wait/.test(await cls(A, '#p-basic .stg:nth-of-type(2)')));
await wait(300); await shot(A, 'ed-1');
console.log('\n[필수 누락]');
await A.click('#save'); await wait(800);
ck('저장을 누르면 빠진 칸마다 이유 표시', (await all(A, '#p-basic .miss')).join() === '모델을 선택해 주세요,연식을 입력해 주세요,주행거리를 입력해 주세요,판매 가격을 입력해 주세요,세부 등급을 선택해 주세요' || (await all(A, '#p-basic .miss')).length >= 4, await all(A, '#p-basic .miss'));
ck('첫 빠진 칸으로 이동', await active(A) === 'model', await active(A)); ck('화면 낭독기용 표시', await A.$eval('#model', e => e.getAttribute('aria-invalid') === 'true' && !!document.getElementById(e.getAttribute('aria-describedby'))));
await shot(A, 'ed-miss');
await A.select('#model', 'Model 3'); await A.select('#trim', await A.$eval('#trim option:nth-child(2)', e => e.value)); await wait(200);
ck('채운 칸은 안내가 사라지고 다음 묶음이 켜짐', /is-done/.test(await cls(A, '#p-basic .stg:nth-of-type(1)')) && /is-now/.test(await cls(A, '#p-basic .stg:nth-of-type(2)')) && !(await all(A, '#p-basic .miss')).some(t => /모델/.test(t)));
ck('지금 입력할 칸이 연식으로 이동', await A.$$eval('.f.is-now', e => e.length === 1 && !!e[0].querySelector('[data-k=year]')));
await A.click('[data-k=year]'); await A.keyboard.type('2'); await wait(100); ck('입력하는 동안 표시가 옮겨가지 않음', await A.$$eval('.f.is-now', e => e.length === 1 && !!e[0].querySelector('[data-k=year]')) && await active(A) === 'year'); await A.keyboard.type('023');
await A.click('.need [data-need=km]'); await wait(600); ck('남은 항목을 누르면 그 칸으로 이동', await active(A) === 'km'); await A.keyboard.type('21000');
await fire(A, '#p-basic [data-k=price]', '4380'); await wait(100); ck('1단계에 공개 필수만 남음', !(await A.$('.need-l--reg')) && (await all(A, '#gbar .need button')).join() === '차량번호(법정 게재)');
await fire(A, '[data-p=plate]', '12가3456'); await wait(100);
ck('1단계 완료, 2단계 차례', /has-done/.test(await cls(A, '#t-basic')) && /is-next/.test(await cls(A, '#t-photo')) && /is-todo/.test(await cls(A, '#t-sale')) && await A.$eval('#t-photo .stp__t', e => +getComputedStyle(e).opacity) === 1, await st()); await wait(300); await shot(A, 'ed-1-done');
await A.click('#ednav .btn--main'); await wait(400); ck('다음 버튼으로 2단계', /is-now/.test(await cls(A, '#t-photo')) && (await all(A, '#gbar .need button')).join() === '대표 사진'); await shot(A, 'ed-2');
await A.click('#ednav [data-step=cond]'); await wait(300); ck('3단계는 선택 입력, 남은 앞 단계 안내', /필수 항목은 없습니다/.test(await txt(A, '#gbar')) && /2단계 차량 사진에 필수 항목 1개/.test(await txt(A, '#gbar')), await txt(A, '#gbar'));
await A.click('#ednav [data-step=sale]'); await wait(300); ck('3단계를 지나면 완료', /has-done/.test(await cls(A, '#t-cond')));
ck('4단계 남은 항목', (await all(A, '#gbar .need button')).length === 5, await all(A, '#gbar .need button')); await wait(300); await shot(A, 'ed-4', { fullPage: true });
await A.click('label:has(#pub)'); await A.click('#save'); await wait(900); ck('공개 조건이 부족하면 빠진 단계로 이동', /is-now/.test(await cls(A, '#t-photo')) && /is-tried/.test(await cls(A, '#gbar')), await st());
await A.click('#t-sale'); await wait(300); ck('공개에 빠진 칸 이유 표시', (await all(A, '#p-sale .miss')).length === 5, await all(A, '#p-sale .miss')); await shot(A, 'ed-4-miss', { fullPage: true });
await A.click('#gbar [data-need="legal.presentationNo"]'); await wait(700); ck('법정 항목으로 이동', await active(A) === 'legal.presentationNo');
await fire(A, '#status', 'available'); await wait(200); for (const [k, v] of [['legal.lien', 'none'], ['legal.presentationNo', 'T1'], ['legal.inspectionUrl', 'https://a.kr/1'], ['legal.saleType', 'direct']]) await fire(A, `[data-k="${k}"]`, v); await wait(200);
ck('4단계를 채우면 완료', /has-done/.test(await cls(A, '#t-sale')) && !(await all(A, '#p-sale .miss')).length, await all(A, '#p-sale .miss'));
ck('링크만 넣어도 점검기록부 충족', !(await all(A, '#gbar .need button')).some(t => /점검/.test(t)));
await A.click('label:has(#pub)'); await A.click('#ednav [data-save]'); await wait(2500); ck('마지막 단계에서 등록 완료', /#\/vehicles\/[a-z0-9]+$/.test(await A.evaluate(() => location.hash)) && !/new/.test(await A.evaluate(() => location.hash)), await A.evaluate(() => location.hash));
ck('등록한 차량도 남은 단계 표시', /is-next/.test(await cls(A, '#t-photo')) || /is-now/.test(await cls(A, '#t-photo')), await st());

console.log('\n[관리자 입력창]');
await go(A, '#/customers/buy'); await A.click('#add'); await A.waitForSelector('dialog form'); await wait(300);
ck('남은 필수 항목 표시', /남은 필수 항목 2개: 이름, 연락처/.test(await txt(A, '.fneed'))); await A.$eval('dialog form', f => f.requestSubmit()); await wait(200);
ck('빠진 항목을 한꺼번에 표시', (await all(A, 'dialog .miss')).join() === '이름을 입력해 주세요.,연락처를 입력해 주세요.' && await active(A) === 'name', await all(A, 'dialog .miss')); await shot(A, 'form');
await fire(A, 'dialog [name=name]', '홍길동'); await fire(A, 'dialog [name=phone]', '123'); await wait(100); ck('잘못된 값은 바로 안내', (await all(A, 'dialog .miss')).join() === '연락처를 확인해 주세요.');
await fire(A, 'dialog [name=phone]', '010-1234-5678'); await wait(100); ck('모두 채우면 완료', /모두 입력/.test(await txt(A, '.fneed'))); await A.$eval('dialog form', f => f.requestSubmit()); await wait(1500);
await A.click('[data-open]'); await wait(500); ck('상담 진행 순서', (await A.$$eval('#flow li', e => e.map(x => x.className).join())) === 'is-now,is-todo,is-todo,is-todo,is-todo', await A.$$eval('#flow li', e => e.map(x => x.className)));
await fire(A, '#st', 'visit'); await wait(100); ck('상태를 바꾸면 순서도 바뀜', (await A.$$eval('#flow li', e => e.map(x => x.className).join())) === 'is-done,is-done,is-now,is-todo,is-todo'); await shot(A, 'flow'); await A.keyboard.press('Escape');

console.log('\n[고객 상담 양식]');
for (const w of [360, 390, 1280]) {
  const p = await (await br.createBrowserContext()).newPage(); watch(p, `고객 ${w}`); await p.setViewport({ width: w, height: 844, isMobile: w < 800, hasTouch: w < 800, deviceScaleFactor: w < 800 ? 2 : 1 });
  await p.goto(`${BASE}/sell/`); await p.waitForSelector('form.lead'); await wait(700);
  const S = () => p.$$eval('.ls', e => e.map(x => x.className.replace('ls is-', '')));
  ck(`${w} 1단계만 켜짐`, (await S()).join() === 'now,todo,todo,todo', await S());
  ck(`${w} 다음 단계는 희미하고 입력 잠금`, await p.$$eval('.ls', e => e.slice(1).every(x => x.querySelector('.ls__b').inert && +getComputedStyle(x.querySelector('.ls__b')).opacity < .5)));
  ck(`${w} 가로 스크롤 없음`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.$eval('.lead', e => e.scrollIntoView()); await wait(300); await shot(p, `sell-${w}-1`);
  await p.$eval('.ls:nth-of-type(3)', e => e.scrollIntoView({ block: 'center' })); await p.click('.ls:nth-of-type(3) .ls__h'); await wait(800); ck(`${w} 잠긴 단계를 누르면 먼저 채울 칸으로`, await active(p) === 'model', await active(p));
  await p.select('[name=model]', 'Model Y'); await p.select('[name=year]', '2023'); await wait(100); ck(`${w} 남은 항목이 줄어듦`, (await all(p, '.ls__left button')).join() === '주행거리,이름,연락처,개인정보 동의', await all(p, '.ls__left button'));
  await p.type('[name=km]', '42000'); await wait(150); ck(`${w} 1단계를 채우면 다음 단계가 켜짐`, (await S()).join() === 'done,now,now,todo' && !(await p.$eval('[name=name]', e => e.closest('.ls__b').inert)), await S()); await shot(p, `sell-${w}-2`);
  await wait(1200); await p.$eval('form.lead', f => f.requestSubmit()); await wait(900); ck(`${w} 보내기를 누르면 빠진 칸마다 이유`, (await all(p, '.fld__m')).length === 3 && /필수 항목/.test(await txt(p, '.lead__err')) && await active(p) === 'name', [await all(p, '.fld__m'), await active(p)]); await shot(p, `sell-${w}-miss`);
  await p.type('[name=name]', '김판매'); await p.type('[name=phone]', '123'); await p.focus('[name=name]'); await wait(150); ck(`${w} 연락처 형식 안내, 동의는 아직`, (await all(p, '.fld__m')).some(t => /연락처를 확인/.test(t)) && (await S())[3] === 'todo');
  await p.$eval('[name=phone]', e => { e.value = ''; }); await p.type('[name=phone]', '01012345678'); await wait(150); ck(`${w} 동의 단계가 켜짐`, (await S())[3] === 'now', await S());
  await p.$eval('[name=km]', e => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(150); ck(`${w} 앞 단계를 지워도 켜진 단계는 유지`, (await S()).join() === 'now,now,done,now', await S()); await p.type('[name=km]', '42000');
  await p.click('[name=consent]'); await wait(150); ck(`${w} 모두 채우면 보내기 안내`, /모두 입력/.test(await txt(p, '.ls__left')) && !/is-wait/.test(await cls(p, '.lead__go'))); await shot(p, `sell-${w}-ready`);
  await p.$eval('.lead__go', e => e.scrollIntoView({ block: 'center' })); await wait(400); await p.click('.lead__go'); ck(`${w} 접수 완료`, !!(await p.waitForSelector('.done', { timeout: 10000 }).catch(() => null)));
  for (const [t, n] of [['visit', '방문 일정,연락처,동의'], ['want', '원하는 차량,연락처,동의']]) { await p.goto(`${BASE}/contact/?type=${t}`); await p.waitForSelector('form.lead'); await wait(500); ck(`${w} ${t} 단계`, (await all(p, '.lsbar span')).join() === n, await all(p, '.lsbar span')); if (t === 'visit') await shot(p, `visit-${w}`); }
  await p.browserContext().close();
}
console.log('\n[관리자 모바일]');
{ const M = await br.newPage(); await M.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); watch(M, '관리자 모바일');
  await go(M, '#/vehicles/new'); await M.waitForSelector('.stp'); await wait(600); ck('단계 4개가 한 화면에', await M.$$eval('.stp', e => e.every(x => x.getBoundingClientRect().right <= innerWidth && x.getBoundingClientRect().left >= 0)) && await M.evaluate(() => document.documentElement.scrollWidth <= 390)); await shot(M, 'm-ed'); await go(M, '#/'); ck('시작 순서 가로 스크롤 없음', await M.evaluate(() => document.documentElement.scrollWidth <= 390)); await shot(M, 'm-dash'); }
ck('브라우저 오류 없음', errs.length === 0, errs);
console.log(`\n통과 ${pass}, 실패 ${fail}`); await br.close(); process.exit(fail ? 1 : 0);
