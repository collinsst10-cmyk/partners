// 예시 미리보기 확인. 에뮬레이터가 없어도 된다(서버에 요청하지 않는 것까지 확인한다)
// SITE=http://localhost:5520 OUT=화면저장폴더 node e2e-demo.mjs
import puppeteer from 'puppeteer-core';
const BASE = process.env.SITE || 'http://localhost:5520', OUT = process.env.OUT, CH = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const wait = t => new Promise(r => setTimeout(r, t)); let n = 0, bad = 0;
const ck = (t, ok, x) => { n++; if (!ok) bad++; console.log(ok ? '  ok  ' : '  NG  ', t, ok ? '' : x ?? ''); };
const br = await puppeteer.launch({ executablePath: CH, headless: true, args: ['--no-sandbox'] });
const errs = [], calls = [];
const page = async (w = 1440, h = 900, mobile = false) => {
  const p = await br.newPage(); await p.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
  p.on('pageerror', e => errs.push(`${p.url()} ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/ytimg|ERR_FAILED|404|ERR_CONNECTION/.test(m.text() + (m.location()?.url || ''))) errs.push(`${p.url()} ${m.text()}`); });
  p.on('request', r => { if (/:8080|:9099|:9199|googleapis\.com\/(v1|v0)|firestore\.googleapis|firebasestorage|identitytoolkit/.test(r.url())) calls.push(`${p.url()} → ${r.url().slice(0, 100)}`); });
  return p;
};
const go = async (p, u, t = 900) => { await p.goto(BASE + u, { waitUntil: 'load' }); await wait(t); };
const txt = p => p.evaluate(() => document.body.innerText);
const shot = async (p, f, full) => { if (OUT) await p.screenshot({ path: `${OUT}/${f}.png`, fullPage: !!full }); };
const click = (p, s) => p.evaluate(q => document.querySelector(q)?.click(), s);

console.log('\n[고객 화면]');
const C = await page(); let b;
await go(C, '/?view=customer&demo=1', 3200); b = await txt(C);
ck('안내 띠', /예시 미리보기/.test(b) && /실제 판매 차량이 아닙니다/.test(b)); ck('HOME 판매 차량', /Model 3 Long Range AWD/.test(b) && (await C.$$('#cards .card')).length === 6, (await C.$$('#cards .card')).length);
ck('HOME 대표·영상·후기', /한도윤/.test(b) && /Model 3 롱레인지, 1만km대/.test(b) && /설명 들은 그대로였어요/.test(b)); await shot(C, 'home');
await C.evaluate(() => document.querySelector('#inventory').scrollIntoView({ behavior: 'instant' })); await wait(1500); await shot(C, 'home-inv');
await go(C, '/cars/'); b = await txt(C); ck('페이지를 옮겨도 이어짐, 목록 7대', /예시 미리보기/.test(b) && (await C.$$('.car')).length === 7, (await C.$$('.car')).length); ck('가격 인하·신규 입고·계약 진행 표시', /가격 인하/.test(b) && /신규 입고/.test(b) && /계약 진행/.test(b)); await shot(C, 'cars');
await go(C, '/car/?id=demo0car00', 1500); b = await txt(C); ck('상세: 리포트, 가격 비교, 증빙, 고른 이유', ['PARTNERS REPORT', '가격 비교', '점검·증빙 자료', '대표가 고른 이유', '실제 차량의 흠집'].every(t => b.includes(t)));
await C.evaluate(() => document.querySelector('[data-sh="cost"]').click()); await wait(500); ck('구매비용 전체 화면', await C.evaluate(() => { const d = document.querySelector('.wsh--full'); return !!d && /총 예상 구매비용/.test(d.textContent) && /별도 비용/.test(d.textContent) && d.getBoundingClientRect().height >= innerHeight - 1; })); await C.keyboard.press('Escape'); await wait(400);
ck('사진이 열림', await C.$$eval('.gal__item img', a => a[0].complete && a[0].naturalWidth > 0)); await shot(C, 'car'); await shot(C, 'car-full', true);
await click(C, '[data-cmp]'); await C.evaluate(() => { localStorage.getItem('x'); }); ck('비교 목록은 실제와 따로 저장', await C.evaluate(() => localStorage.getItem('demo-compare')?.includes('demo0car00') && !localStorage.getItem('compare')));
await go(C, '/contact/?car=demo0car00', 1500); await C.evaluate(() => document.querySelector('#cxsb a[href^="tel:"]').click()); await wait(300); ck('전화를 걸지 않음', /전화나 문자를 실행하지 않습니다/.test(await txt(C)));
await go(C, '/car/?id=demo0car08'); ck('판매 완료 화면', /판매가 완료된 차량/.test(await txt(C)));
await go(C, '/report/?id=demo0car00'); ck('리포트 상세', /이 차의 아쉬운 점/.test(await txt(C))); await shot(C, 'report');
await go(C, '/compare/?ids=demo0car00,demo0car01,demo0car04'); ck('비교', /배터리 보증/.test(await txt(C))); await shot(C, 'compare');
await go(C, '/cost/?id=demo0car00'); ck('비용 계산', /4,390만원/.test(await txt(C)));
await go(C, '/for/?p=demo0proposal0001'); ck('맞춤 추천', /가족을 위한 추천/.test(await txt(C)) && (await C.$$('.fcar')).length === 3); await shot(C, 'for');
await go(C, '/reviews/'); ck('후기', /설명 들은 그대로였어요/.test(await txt(C))); await go(C, '/guide/'); ck('가이드', /배터리 건강도는 어떻게 보나요/.test(await txt(C))); await go(C, '/story/'); ck('이야기', /확인한 것만 말합니다/.test(await txt(C))); await go(C, '/find/'); await click(C, '[data-v="4500"]'); await wait(200); await click(C, '[data-now]'); await wait(400); ck('차 찾기 결과', /조건에 맞는 차량/.test(await txt(C))); await go(C, '/sell/'); ck('내 차 판매', /매입 상담 접수/.test(await txt(C)));
await go(C, '/contact/?type=buy&v=demo0car00', 2200);
await C.evaluate(() => { const f = document.querySelector('form.lead'); f.name.value = '예시신청'; f.phone.value = '01099990000'; f.consent.checked = true; f.requestSubmit(); }); await wait(900); ck('상담 신청이 끝까지 진행', /상담을 접수했습니다/.test(await txt(C)), (await txt(C)).slice(0, 300));
await go(C, '/contact/?type=visit&v=demo0car00'); await C.waitForSelector('.visit-calendar', { timeout: 8000 }).catch(() => {}); ck('방문 예약 날짜', (await C.$$('.visit-calendar button:not([disabled])')).length > 5);

console.log('\n[관리 화면]');
await go(C, '/admin/', 1800); b = await txt(C); ck('로그인 없이 예시 관리자', /예시 관리자/.test(b) && /끝내기/.test(b), b.slice(0, 200)); await shot(C, 'admin');
await C.evaluate(() => { location.hash = '#/customers/buy'; }); await wait(900); ck('고객 화면에서 남긴 접수가 관리 화면에 보임', /예시신청/.test(await txt(C)));
const R = await C.evaluate(async () => (await import('/admin/js/menu.js')).ROUTES.map(r => r.path)), fail = [], blank = [];
for (const r of [...R, 'vehicles/demo0car00', 'report?id=demo0car00', 'proposals?id=demo0proposal0001', 'crm?id=demo0cust02', 'radar?id=demo0auc01']) {
  await C.evaluate(h => { location.hash = '#/' + h; }, r); await wait(550); const t = await C.evaluate(() => [document.querySelector('.page')?.innerText || '', document.querySelector('.page .view') ? 1 : 0]);
  if (!t[1] || /불러오지 못했습니다/.test(t[0])) fail.push(r); if (/데이터 수집 전|등록한 .{0,12}없습니다|등록된 .{0,12}없습니다/.test(t[0])) blank.push(r + ':' + t[0].match(/데이터 수집 전|등록한 .{0,12}없습니다|등록된 .{0,12}없습니다/)[0]); await C.evaluate(() => document.querySelectorAll('dialog').forEach(d => d.close()));
}
ck(`관리 메뉴 ${R.length}개와 상세 화면이 열림`, !fail.length, fail); if (blank.length) console.log('   참고: 빈 안내가 남은 화면', blank.join(', '));
for (const [h, f] of [['', 'a-dash'], ['vehicles', 'a-vehicles'], ['vehicles/demo0car00', 'a-editor'], ['crm', 'a-crm'], ['radar', 'a-radar'], ['finance', 'a-finance'], ['demand/models', 'a-demand'], ['site/preview', 'a-preview']]) { await C.evaluate(x => { location.hash = '#/' + x; }, h); await wait(1600); await shot(C, f); }
ck('홈페이지 미리보기 안에도 예시가 나옴', await C.evaluate(() => /Model 3/.test(document.querySelector('.cust iframe')?.contentDocument.body.innerText)));
// 가격을 바꾸면 고객 화면에 이어서 반영된다
await C.evaluate(async () => { const a = await import('/admin/js/api.js'); await a.quick('demo0car00', { price: 4290 }); }); await go(C, '/car/?id=demo0car00'); ck('관리 화면에서 바꾼 가격이 고객 화면에 반영', /4,290/.test(await txt(C)));
// 새 차량을 사진과 함께 등록해 고객 화면에서 본다
await go(C, '/admin/', 1200);
const nid = await C.evaluate(async () => {
  const a = await import('/admin/js/api.js'), M = await import('/js/core/model.js'), v = M.newVehicle(), id = 'testnew00001', cv = document.createElement('canvas'); cv.width = 400; cv.height = 300; cv.getContext('2d').fillRect(0, 0, 400, 300);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg')); Object.assign(v, { model: 'Model Y', trim: 'RWD', year: 2024, km: 100, price: 4000, stage: 'complete', status: 'available', published: true, extColorCode: 'red' }); Object.assign(v.legal, { lien: 'none', presentationNo: '1', inspectionNo: '1', saleType: 'direct' });
  await a.saveVehicle({ id, isNew: true, data: v, priv: { plate: '00가0000', memo: '' }, media: [{ id: 'newpic1', actual: true, checked: true, category: '외관 전면', shot: 'f45', blobs: { s: blob, m: blob, l: blob }, w: 400, h: 300 }], removed: [] }); return id;
}).catch(e => e.message);
await go(C, '/car/?id=' + nid, 1500); ck('예시 안에서 새 차량 등록 → 고객 화면에 올린 사진으로 표시', /Model Y/.test(await txt(C)) && await C.$eval('.gal__item img', async i => (await (await fetch(i.src)).blob()).type === 'image/jpeg').catch(() => false), nid);

console.log('\n[모바일, 시작과 끝]');
const m = await page(390, 844, true), wide = []; for (const u of ['/?view=customer&demo=1', '/cars/', '/car/?id=demo0car01', '/report/?id=demo0car00', '/compare/?ids=demo0car00,demo0car01', '/admin/']) { await go(m, u, 1500); const w = await m.evaluate(() => document.documentElement.scrollWidth); if (w > 390) wide.push([u, w]); await shot(m, 'm' + u.replace(/\W+/g, '-')); } ck('모바일 가로 넘침 없음', !wide.length, wide);
ck('예시 중 서버 요청 없음', !calls.length, calls.slice(0, 5)); ck('화면 오류 없음', !errs.length, errs.slice(0, 6));
await go(C, '/admin/', 1200); await click(C, '[data-demo-reset]'); await wait(2500); await go(C, '/car/?id=demo0car00'); ck('처음 상태로', /4,390/.test(await txt(C)));
await click(C, '[data-demo-end]'); await wait(2500); ck('끝내면 실제 화면으로', !/예시 미리보기/.test(await txt(C)) && await C.evaluate(() => window.name === '' && !sessionStorage.getItem('partners-demo-db')));
// 공개 주소에서는 관리자 표시가 없는 기기에서 켜지지 않는다
const P = await page(); await P.setRequestInterception(true); P.on('request', r => { const u = new URL(r.url()); if (u.hostname !== 'partners.example') return r.continue(); const f = fetch(BASE + u.pathname + u.search); f.then(async x => r.respond({ status: x.status, contentType: x.headers.get('content-type'), body: Buffer.from(await x.arrayBuffer()) })).catch(() => r.abort()); });
await P.goto('http://partners.example/cars/?demo=1', { waitUntil: 'domcontentloaded' }); await wait(2500); ck('일반 고객 기기에서는 켜지지 않음', await P.evaluate(() => window.name !== 'partners-demo') && !/예시 미리보기/.test(await txt(P)));
console.log(`\n${n}개 중 실패 ${bad}`); await br.close(); process.exit(bad ? 1 : 0);
