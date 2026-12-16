// MEMBERS 직원·개발자 ID 로그인(v3.83): 업무앱 방식으로 ID 계정 생성 → 회원 문서 → /club/ 'ID로 로그인' → MY TESLA. 에뮬레이터 데이터를 지운다
// 실행: 에뮬레이터(auth 9099, firestore 8080) + node tests/serve.cjs 후 FB_DIR=<firebase@13.4.0 설치 폴더> OUT=<스크린샷 폴더> node tests/e2e-club-id.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const OUT = process.env.OUT || '.', SITE = 'http://localhost:5520';
let fail = 0; const ck = (n, ok, x = '') => { if (!ok) fail++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x); };
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) };
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) }).then(r => r.status);
(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AU}/emulator/v1/projects/${P}/accounts`, { method: 'DELETE' });
  const br = await chromium.launch(), errs = [];
  const page = async (w, h) => { const p = await br.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); p.on('pageerror', e => errs.push(e.message));
    await p.route(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/, r => { const f = r.request().url().match(/\/([^/]+\.js)$/)[1]; r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync((process.env.FB_DIR || '.') + '/node_modules/firebase/' + f) }); });
    await p.route(/googleapis\.com\/css|jsdelivr|google\.com\/recaptcha/, r => r.abort());
    await p.addInitScript(() => { try { sessionStorage.setItem('intro', '1'); localStorage.setItem('installGuideOff', '1'); } catch {} }); return p; };
  const p = await page(390, 844);
  await p.goto(`${SITE}/club/#login`, { waitUntil: 'networkidle' }); await p.waitForSelector('[data-mode=id]', { timeout: 15000 });
  await p.screenshot({ path: OUT + '/login-390.png' });
  /* 1) 업무앱과 같은 방법(별도 로그인 앱에서 생성 후 로그아웃)으로 ID 계정을 만든다 */
  const uid = await p.evaluate(async () => {
    const { SDK, namedApp } = await import('/js/core/firebase.js'), M = await import('/js/core/member.js');
    const am = await import(SDK + 'firebase-auth.js'), au = am.getAuth(await namedApp('staff-id'));
    am.connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true });
    const c = await am.createUserWithEmailAndPassword(au, M.idEmail('dev01'), 'pass1234'); await am.signOut(au); return c.user.uid;
  });
  ck('ID 계정 생성', !!uid);
  ck('회원 문서(관리자 쓰기)', await put(`members/${uid}`, { name: '개발자', phone: '', note: '', loginId: 'dev01', status: 'verified', memberNo: 'DEV-TEST', refCode: 'ABC123', cars: [{ id: 'v1', name: 'Model Y Long Range', model: 'Model Y', year: '2023' }] }) === 200);
  /* 2) 틀린 비밀번호 → 안내, 맞는 비밀번호 → MY TESLA */
  await p.click('[data-mode=id]'); await p.waitForSelector('.club__form--id'); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/id-390.png' });
  await p.fill('[name=id]', 'dev01'); await p.fill('[name=pw]', 'wrongpw1'); await p.click('.club__form--id .club__go');
  await p.waitForFunction(() => document.querySelector('.club__err')?.textContent, null, { timeout: 10000 });
  ck('틀린 비밀번호 안내', /ID 또는 비밀번호/.test(await p.textContent('.club__err')), await p.textContent('.club__err'));
  await p.fill('[name=pw]', 'pass1234'); await p.click('.club__form--id .club__go');
  await p.waitForSelector('.mnav', { timeout: 15000 }).catch(() => {});
  ck('ID 로그인 → MY TESLA', !!(await p.$('.mnav')), await p.textContent('body').then(t => t.slice(0, 200)));
  await p.goto(`${SITE}/club/#/my`, { waitUntil: 'networkidle' }); await p.waitForSelector('.mme', { timeout: 15000 }).catch(() => {});
  ck('MY에 ID 표시', /dev01/.test(await p.textContent('.mme').catch(() => '')));
  await p.screenshot({ path: OUT + '/my-390.png' });
  /* 3) 사용 중지(회원 문서 삭제) → 중지 안내 */
  await fetch(`${FS}/members/${uid}`, { method: 'DELETE', headers: owner });
  await p.goto(`${SITE}/club/`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  ck('중지된 ID 안내', /사용이 멈춘 ID/.test(await p.textContent('.club').catch(() => '')));
  /* 4) 기기 폭: 320×568 ~ 430×932, ID 화면이 하단 탭에 가리지 않는다 */
  for (const [w, h] of [[320, 568], [360, 640], [430, 932]]) {
    const q = await page(w, h); await q.goto(`${SITE}/club/#id`, { waitUntil: 'networkidle' }); await q.waitForSelector('.club__form--id', { timeout: 15000 }); await q.waitForTimeout(400);
    const r = await q.evaluate(() => { const b = document.querySelector('.club__form--id .club__go').getBoundingClientRect(), t = document.querySelector('.tabbar')?.getBoundingClientRect(); return { bot: b.bottom, tab: t ? t.top : innerHeight, sw: document.documentElement.scrollWidth, w: innerWidth }; });
    ck(`${w}×${h} 로그인 버튼이 탭바 위·가로 넘침 없음`, r.bot <= r.tab && r.sw <= r.w, JSON.stringify(r));
    await q.screenshot({ path: `${OUT}/id-${w}.png` }); await q.close();
  }
  ck('페이지 오류 없음', !errs.length, errs.join(' | '));
  await br.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
