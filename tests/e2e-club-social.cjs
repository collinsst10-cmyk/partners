// MEMBERS 구글·카카오 간편 로그인(v4.5): 간편 로그인 → 처음 한 번 휴대전화 확인(번호 연결) → 인증 요청 화면.
// 이미 문자 로그인으로 가입한 번호면 그 회원 계정으로 합쳐진다(uid 유지). 에뮬레이터 데이터를 지운다
// 실행: 에뮬레이터(auth 9099, firestore 8080) + node tests/serve.cjs 후 FB_DIR=<firebase@13.4.0 설치 폴더> OUT=<스크린샷 폴더> node tests/e2e-club-social.cjs
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', AU = 'http://127.0.0.1:9099', OUT = process.env.OUT || '.', SITE = 'http://localhost:5520';
let fail = 0; const ck = (n, ok, x = '') => { if (!ok) fail++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x); };
const code = async n => { const r = await (await fetch(`${AU}/emulator/v1/projects/${P}/verificationCodes`)).json(); return r.verificationCodes.filter(x => x.phoneNumber === n).at(-1)?.code; };
const phoneIn = async (q, num) => { await q.waitForSelector('[name=phone]'); await q.fill('[name=phone]', num); await q.click('[data-send]'); await q.waitForSelector('[name=code]', { state: 'visible', timeout: 10000 }).catch(async () => { throw new Error('인증번호 받기 실패: ' + await q.textContent('.club__err')); }); await q.waitForTimeout(300); await q.fill('[name=code]', await code('+82' + num.replace(/\D/g, '').slice(1))); await q.waitForSelector('.club-sh', { state: 'detached', timeout: 10000 }).catch(async () => { throw new Error('인증 실패: ' + await q.textContent('.club-sh .club__err')); }); };
// 구글 로그인: 클라우드 테스트 환경은 로그인 창 스크립트(apis.google.com)를 받지 못해, 에뮬레이터용 가짜 구글 토큰(window.__fakeSso)을 넣고 버튼을 그대로 누른다
const idp = async (pg, email) => {
  await pg.evaluate(e => { window.__fakeSso = JSON.stringify({ sub: 'g-' + e, email: e, email_verified: true }); }, email);
  await pg.click('[data-sso=google]');
};
(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AU}/emulator/v1/projects/${P}/accounts`, { method: 'DELETE' });
  const br = await chromium.launch(), errs = [];
  const page = async () => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await c.route(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/, r => { const f = r.request().url().match(/\/([^/]+\.js)$/)[1]; r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync((process.env.FB_DIR || '.') + '/node_modules/firebase/' + f) }); });
    await c.route(/googleapis\.com\/css|jsdelivr|google\.com\/recaptcha|apis\.google\.com/, r => r.abort());
    await c.addInitScript(() => { try { sessionStorage.setItem('intro', '1'); localStorage.setItem('installGuideOff', '1'); } catch {} }); return p; };
  const uidOf = p => p.evaluate(async () => (await (await import('/js/core/sellauth.js')).rt()).au.currentUser?.uid || '');
  const h = p => p.textContent('.club__h').catch(() => ''), body = p => p.textContent('.club').catch(() => '');
  /* 1) 새 회원: 구글 → 휴대전화 확인 → 인증 요청 화면 */
  let p = await page();
  await p.goto(`${SITE}/club/#login`, { waitUntil: 'networkidle' }); await p.waitForSelector('[data-sso=google]', { timeout: 15000 });
  ck('회원 로그인: 카카오·구글·휴대전화 순서(X는 설정 전 숨김)', (await p.$$eval('.club__sns button', b => b.map(x => x.dataset.sso || x.dataset.mode).join())) === 'kakao,google,phone');
  await idp(p, 'new@g.com');
  await p.waitForSelector('[name=phone]', { timeout: 15000 }).catch(() => {});
  ck('구글 로그인 후: 처음 한 번 휴대전화 확인', /휴대전화 확인/.test(await h(p)), await body(p));
  await p.screenshot({ path: OUT + '/social-link-390.png' });
  await phoneIn(p, '010-4444-5555'); await p.waitForTimeout(1000);
  await p.waitForSelector('.cg', { timeout: 10000 }).catch(() => {});
  ck('번호 연결 후: 일반 회원 HOME(자동 가입)', !!(await p.$('.cg__oc')), await body(p));
  await p.click('.cg__oc [data-verify]'); await p.waitForSelector('[name=name]', { timeout: 5000 }).catch(() => {});
  await p.fill('[name=name]', '구글회원'); await p.click('.club__go'); await p.waitForTimeout(1500);
  ck('간편 로그인 회원: 오너 인증 요청 저장(규칙 통과)', /확인하고 있어요/.test(await body(p)), await body(p));
  await p.context().close();
  /* 2) 예전 문자 로그인 회원이 구글로 → 같은 번호 확인 → 그 회원 계정으로 합쳐짐 */
  p = await page();
  await p.goto(`${SITE}/club/#phone`, { waitUntil: 'networkidle' }); await phoneIn(p, '010-6666-7777'); await p.waitForTimeout(1000);
  const old = await uidOf(p);
  await p.evaluate(async () => { const f = await (await import('/js/core/sellauth.js')).rt(); await f.am.signOut(f.au); localStorage.removeItem('pc.member'); localStorage.removeItem('sell.sms'); });
  await p.goto(`${SITE}/club/#login`, { waitUntil: 'networkidle' }); await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('[data-sso=google]');
  await idp(p, 'old@g.com');
  await p.waitForSelector('[name=phone]', { timeout: 15000 }); await phoneIn(p, '010-6666-7777'); await p.waitForTimeout(1500);
  const now = await uidOf(p), provs = await p.evaluate(async () => (await (await import('/js/core/sellauth.js')).rt()).au.currentUser?.providerData.map(x => x.providerId).sort().join());
  ck('기존 번호 회원과 합침(같은 계정)', old && now === old, `${old} → ${now}`);
  ck('합친 계정에 구글 로그인 연결', provs === 'google.com,phone', provs);
  ck('페이지 오류 없음', !errs.length, errs.join(' | '));
  await br.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
