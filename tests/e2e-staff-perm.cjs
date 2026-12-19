// 직원 관리(v4.100): PC에서 직원 ID 만들기·메뉴 권한 → 그 ID로 PC·업무앱 로그인 시 꺼진 메뉴 숨김·주소 차단, 업무앱 대표 권한 스위치. 에뮬레이터 데이터를 지운다
// 실행: 에뮬레이터(auth 9099, firestore 8080) + node tests/serve.cjs 후 FB_DIR=<firebase@13.4.0 설치 폴더> node tests/e2e-staff-perm.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', AU = 'http://127.0.0.1:9099', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, SITE = 'http://localhost:5520';
let fail = 0; const ck = (n, ok, x = '') => { if (!ok) fail++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x); };
const H = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
const acct = async (email) => (await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: H, body: JSON.stringify({ email, password: 'pw123456', returnSecureToken: true }) })).json()).localId;
const val = v => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : { stringValue: v };
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)])) }) });
const q = async () => (await (await fetch(`${FS}/users?pageSize=50`, { headers: H })).json()).documents || [];
(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AU}/emulator/v1/projects/${P}/accounts`, { method: 'DELETE' });
  const boss = await acct('boss@test.kr');
  await put(`users/${boss}`, { role: 'admin', active: true, owner: true, name: '대표' });
  const b = await chromium.launch();
  const ctx = async (vp) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 1 });
    await c.route(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/, r => { const f = r.request().url().match(/\/([^/]+\.js)$/)[1]; r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync((process.env.FB_DIR || '.') + '/node_modules/firebase/' + f) }); });
    await c.route(/google\.com|recaptcha|jsdelivr|googletagmanager/, r => r.abort()); return c; };
  const pg = await (await ctx({ width: 1440, height: 900 })).newPage(); pg.on('pageerror', e => console.log('ERR', e.message)); pg.on('dialog', d => d.accept());
  await pg.goto(`${SITE}/admin/`); await pg.fill('[name=email]', 'boss@test.kr'); await pg.fill('[name=pw]', 'pw123456'); await pg.click('#lf .btn--main');
  await pg.waitForSelector('.rail', { timeout: 20000 }); await pg.goto(`${SITE}/admin/#/customers/staff`);
  await pg.waitForSelector('.stf', { timeout: 15000 });
  ck('PC 회원관리에 직원 관리 타일', await pg.isVisible('#ptiles .tile[data-t="직원 관리"]'));
  await pg.click('#add'); await pg.fill('.stf-add [name=name]', '김직원'); await pg.fill('.stf-add [name=id]', 'staff01');
  const pw = await pg.inputValue('.stf-add [name=pw]');
  await pg.click('.stf-add .btn--main'); await pg.waitForSelector('#cp', { timeout: 15000 });
  await pg.screenshot({ path: '/tmp/staff-pc-made.png' }); await pg.click('.modal [data-close]');
  await pg.waitForTimeout(800); await pg.screenshot({ path: '/tmp/staff-pc-staff.png' });
  const users = await q(), st = users.find(d => d.fields.loginId?.stringValue === 'staff01');
  ck('직원 문서 kind staff + perm', st?.fields.kind?.stringValue === 'staff' && st.fields.perm?.mapValue.fields.cars.booleanValue === true, JSON.stringify(st?.fields));
  ck('한 화면(스크롤 없음)', await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1));
  // 데이터 분석 켜기, 매물관리 끄기
  await pg.click('.stf__perm input[data-perm="data"]', { force: true }); await pg.waitForTimeout(700);
  await pg.click('.stf__perm input[data-perm="cars"]', { force: true }); await pg.waitForTimeout(1200);
  const st2 = (await q()).find(d => d.fields.loginId?.stringValue === 'staff01').fields.perm.mapValue.fields;
  ck('권한 저장', st2.data.booleanValue === true && st2.cars.booleanValue === false, JSON.stringify(st2));
  await pg.screenshot({ path: '/tmp/staff-pc-staff2.png' });
  // 직원 ID로 PC 로그인
  const p2 = await (await ctx({ width: 1440, height: 900 })).newPage(); p2.on('pageerror', e => console.log('ERR2', e.message));
  await p2.goto(`${SITE}/admin/`); await p2.fill('[name=email]', 'staff01'); await p2.fill('[name=pw]', pw); await p2.click('#lf .btn--main');
  await p2.waitForSelector('.rail', { timeout: 20000 }); await p2.waitForTimeout(800);
  const rail = await p2.$$eval('.rail__nav .rail__lbl', e => e.map(x => x.textContent));
  ck('PC 직원: 매물관리 숨김·데이터 보임', !rail.includes('매물관리') && rail.includes('데이터') && !rail.includes('운영'), rail.join(','));
  await p2.goto(`${SITE}/admin/#/vehicles`); await p2.waitForTimeout(800);
  ck('PC 직원: 꺼진 메뉴 주소 차단', (await p2.textContent('#page')).includes('권한이 없습니다'));
  await p2.goto(`${SITE}/admin/#/customers/staff`); await p2.waitForTimeout(800);
  ck('PC 직원: 직원 관리 차단', (await p2.textContent('#page')).includes('권한이 없습니다'));
  ck('PC 직원: 직원 관리 타일 없음', !(await p2.goto(`${SITE}/admin/#/crm`), await p2.waitForTimeout(800), await p2.isVisible('#ptiles .tile[data-t="직원 관리"]')));
  await p2.screenshot({ path: '/tmp/staff-pc-as-staff.png' });
  // 업무앱: 직원 ID 로그인
  const p3 = await (await ctx({ width: 390, height: 844 })).newPage(); p3.on('pageerror', e => console.log('ERR3', e.message));
  await p3.goto(`${SITE}/biz/`); await p3.waitForSelector('.login__mail'); await p3.click('.login__mail summary');
  await p3.fill('[name=email]', 'staff01'); await p3.fill('[name=pw]', pw); await p3.click('#lf [type=submit]');
  await p3.waitForSelector('.tabbar', { timeout: 20000 }); await p3.waitForTimeout(1500);
  const tabs = await p3.$$eval('.tabbar a', e => e.filter(a => !a.hidden).map(a => a.dataset.tab));
  ck('업무앱 직원: 매물관리·운영 탭 숨김', !tabs.includes('cars') && !tabs.includes('ops') && tabs.includes('talk') && tabs.includes('data'), tabs.join(','));
  await p3.goto(`${SITE}/biz/#/reg`); await p3.waitForTimeout(1500);
  ck('업무앱 직원: 꺼진 탭 주소 → HOME', await p3.evaluate(() => !!document.querySelector('.view--today')));
  await p3.screenshot({ path: '/tmp/staff-biz-as-staff.png' });
  await p3.goto(`${SITE}/biz/#/members`); await p3.waitForTimeout(2500);
  ck('업무앱 직원: 직원 관리 줄 없음', !(await p3.$('[data-crew]')));
  // 업무앱 대표: 직원 관리 시트
  const p4 = await (await ctx({ width: 390, height: 844 })).newPage(); p4.on('pageerror', e => console.log('ERR4', e.message)); p4.on('dialog', d => d.accept());
  await p4.goto(`${SITE}/biz/`); await p4.waitForSelector('.login__mail'); await p4.click('.login__mail summary');
  await p4.fill('[name=email]', 'boss@test.kr'); await p4.fill('[name=pw]', 'pw123456'); await p4.click('#lf [type=submit]');
  await p4.waitForSelector('.tabbar', { timeout: 20000 }); await p4.goto(`${SITE}/biz/#/members`);
  await p4.waitForSelector('[data-crew]', { state: 'attached', timeout: 15000 }); await p4.evaluate(() => document.querySelector('[data-crew]').click());
  await p4.waitForSelector('[data-crew-open]'); await p4.waitForTimeout(500); await p4.screenshot({ path: '/tmp/staff-biz-crew.png' });
  await p4.click('[data-crew-open]'); await p4.waitForSelector('[data-perm="ops"]', { state: 'attached' }); await p4.waitForTimeout(500);
  await p4.screenshot({ path: '/tmp/staff-biz-crew-one.png' });
  await p4.click('label.sw:has([data-perm="ops"])'); await p4.waitForTimeout(1200);
  const st3 = (await q()).find(d => d.fields.loginId?.stringValue === 'staff01').fields.perm.mapValue.fields;
  ck('업무앱에서 권한 저장', st3.ops.booleanValue === true, JSON.stringify(st3));
  await b.close(); console.log(fail ? `FAIL ${fail}` : 'ALL PASS'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
