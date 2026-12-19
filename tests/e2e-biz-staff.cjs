// 업무앱 직원 지정(v4.64): 대표가 회원 관리 › 업무앱 직원에서 회원을 직원으로 지정 → 그 계정이 업무앱에 들어온다.
// 관리자 계정은 MEMBERS 회원 탈퇴로 로그인 계정이 지워지지 않는다. 에뮬레이터 데이터를 지운다
// 실행: 에뮬레이터(auth 9099, firestore 8080) + node tests/serve.cjs 후 FB_DIR=<firebase@13.4.0 설치 폴더> node tests/e2e-biz-staff.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', AU = 'http://127.0.0.1:9099', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, SITE = 'http://localhost:5520';
let fail = 0; const ck = (n, ok, x = '') => { if (!ok) fail++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x); };
const H = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
const acct = async (email) => (await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, { method: 'POST', headers: H, body: JSON.stringify({ email, password: 'pw123456', returnSecureToken: true }) })).json()).localId;
const val = v => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : { stringValue: v };
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)])) }) });
const get = async path => (await (await fetch(`${FS}/${path}`, { headers: H })).json()).fields;
(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AU}/emulator/v1/projects/${P}/accounts`, { method: 'DELETE' });
  const boss = await acct('boss@test.kr'), crew = await acct('crew@test.kr');
  await put(`users/${boss}`, { role: 'admin', active: true, owner: true, name: '대표' });
  await put(`members/${crew}`, { status: 'member', name: '직원후보', phone: '01055556666', createdAt: Date.now() });
  const b = await chromium.launch();
  const ctx = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    await c.route(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/, r => { const f = r.request().url().match(/\/([^/]+\.js)$/)[1]; r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync((process.env.FB_DIR || '.') + '/node_modules/firebase/' + f) }); });
    await c.route(/google\.com|recaptcha|jsdelivr/, r => r.abort()); return c; };
  const login = async (pg, email) => {
    await pg.goto(`${SITE}/biz/`); await pg.waitForSelector('.login__mail'); await pg.click('.login__mail summary');
    await pg.fill('[name=email]', email); await pg.fill('[name=pw]', 'pw123456'); await pg.click('#lf [type=submit]');
  };
  const pg = await (await ctx()).newPage(); pg.on('pageerror', e => console.log('ERR', e.message)); pg.on('dialog', d => d.accept());
  await login(pg, 'boss@test.kr'); await pg.waitForFunction(() => !document.querySelector('.login'), null, { timeout: 15000 });
  await pg.goto(`${SITE}/biz/#/members`); await pg.waitForSelector('[data-crew]', { state: 'attached', timeout: 15000 });
  await pg.evaluate(() => document.querySelector('[data-crew]').click());
  await pg.click('[data-crew-mem]'); // v4.100 직원 관리 › 회원에서 지정
  await pg.waitForSelector(`[data-crew-set="${crew}"]`); await pg.screenshot({ path: '/tmp/crew-sheet.png' });
  await pg.click(`[data-crew-set="${crew}"]`); await pg.waitForTimeout(1500);
  const u = await get(`users/${crew}`); ck('직원 지정 → users 문서(직원 구분)', u?.role?.stringValue === 'admin' && u?.active?.booleanValue === true && u?.kind?.stringValue === 'staff', JSON.stringify(u));
  const p2 = await (await ctx()).newPage();
  await login(p2, 'crew@test.kr'); await p2.waitForTimeout(4000);
  ck('지정된 직원이 업무앱에 들어옴', await p2.evaluate(() => !document.querySelector('.login')));
  // 중지
  await pg.waitForSelector(`[data-crew-open="${crew}"]`, { timeout: 8000 }); await pg.click(`[data-crew-open="${crew}"]`);
  await pg.waitForSelector('[data-act]'); await pg.click('[data-act]'); await pg.waitForTimeout(1500);
  ck('중지 → active false', (await get(`users/${crew}`))?.active?.booleanValue === false);
  await put(`users/${crew}`, { role: 'admin', active: true, name: '직원후보' });
  // 관리자 계정의 회원 탈퇴: 회원 문서만 지우고 로그인 계정은 남긴다
  const p3 = await (await ctx()).newPage(); await p3.goto(`${SITE}/club/`); await p3.waitForTimeout(1500);
  await p3.evaluate(async () => { const S = await import('/js/core/sellauth.js'), f = await S.rt(); await f.am.signInWithEmailAndPassword(f.au, 'crew@test.kr', 'pw123456'); const M = await import('/js/core/member.js'); await M.leave(); });
  const left = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:lookup?key=x`, { method: 'POST', headers: H, body: JSON.stringify({ localId: [crew] }) })).json();
  ck('관리자 계정은 탈퇴해도 로그인 계정 유지', left.users?.length === 1, JSON.stringify(left));
  ck('회원 문서는 삭제', !(await get(`members/${crew}`)));
  await b.close(); console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
