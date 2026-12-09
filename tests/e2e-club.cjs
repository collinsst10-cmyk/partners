// PARTNERS CLUB: 회원 권한(비인가 차단)과 화면 분기(비회원 → 가입 → 인증 요청 → 승인 → MY TESLA). 에뮬레이터 데이터를 지운다
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const ck = (n, ok, x = '') => console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x);
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const sv = v => ({ stringValue: v });
async function user(email, anon) { const r = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(anon ? { returnSecureToken: true } : { email, password: 'secret12', returnSecureToken: true }) })).json(); return { uid: r.localId, tok: r.idToken }; }
const req = (tok, method, path, body) => fetch(`${FS}/${path}`, { method, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).then(r => r.status);
(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AU}/emulator/v1/projects/${P}/accounts`, { method: 'DELETE' });
  /* 1) 규칙: 비인가 차단 */
  const a = await user('a@x.com'), b = await user('b@x.com'), an = await user(null, true);
  ck('본인이 승인 상태로 직접 만들기 차단', await req(a.tok, 'PATCH', `members/${a.uid}`, { fields: { name: sv('김'), phone: sv('01011112222'), note: sv(''), status: sv('verified'), email: sv('a@x.com') } }) === 403);
  ck('익명 로그인은 회원 문서 못 만듦', await req(an.tok, 'PATCH', `members/${an.uid}`, { fields: { name: sv('김'), phone: sv('01011112222'), note: sv(''), status: sv('pending') } }) === 403);
  await fetch(`${FS}/members/${a.uid}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: { name: sv('김구매'), phone: sv('01011112222'), status: sv('verified'), cars: { arrayValue: { values: [{ mapValue: { fields: { name: sv('Model Y Long Range'), model: sv('Model Y'), year: sv('2023'), stockNo: sv('P26-0001') } } }] } } } }) });
  ck('다른 회원 문서 읽기 차단', await req(b.tok, 'GET', `members/${a.uid}`) === 403);
  ck('비로그인 읽기 차단', (await fetch(`${FS}/members/${a.uid}`)).status === 403);
  ck('회원 목록 조회 차단', await req(a.tok, 'GET', 'members') === 403);
  ck('본인 문서 읽기 허용', await req(a.tok, 'GET', `members/${a.uid}`) === 200);
  ck('인증 회원이 차량 목록 직접 수정 차단', await req(a.tok, 'PATCH', `members/${a.uid}?updateMask.fieldPaths=name`, { fields: { name: sv('바꿈') } }) === 403);
  /* 2) 화면: 가입 → 인증 요청 → 관리자 승인 → MY TESLA */
  const br = await chromium.launch(), p = await br.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/, r => { const f = r.request().url().match(/\/([^/]+\.js)$/)[1]; r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync((process.env.FB_DIR || '.') + '/node_modules/firebase/' + f) }); });
  await p.route(/googleapis\.com\/css|jsdelivr/, r => r.abort());
  await p.addInitScript(() => { try { sessionStorage.setItem('intro', '1'); localStorage.setItem('installGuideOff', '1'); } catch {} });
  await p.goto('http://localhost:5520/club/', { waitUntil: 'networkidle' }); await p.waitForSelector('.club__form', { timeout: 15000 }); await p.waitForTimeout(500);
  ck('비회원: 소개·로그인', /구매 이후에도 함께합니다/.test(await p.textContent('.club')) && /MEMBERS/.test(await p.textContent('.nav__member')));
  await p.screenshot({ path: './club-guest.png' });
  await p.click('[data-mode=join]'); await p.fill('[name=email]', 'new@x.com'); await p.fill('[name=pw]', 'secret12'); await p.click('.club__go');
  await p.waitForSelector('[name=name]', { timeout: 10000 }); await p.waitForTimeout(400);
  ck('가입 후: 구매 인증 안내', /구매 고객 인증/.test(await p.textContent('.club__h')));
  await p.fill('[name=name]', '이회원'); await p.fill('[name=phone]', '010-3333-4444'); await p.fill('[name=note]', '12가3456'); await p.click('.club__go');
  await p.waitForFunction(() => /확인하고 있습니다/.test(document.querySelector('.club__h')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ck('요청 후: 승인 대기', /확인하고 있습니다/.test(await p.textContent('.club__h'))); await p.screenshot({ path: './club-pending.png' });
  const list = await (await fetch(`${FS}/members`, { headers: owner })).json(); const m = list.documents.find(d => d.fields.email?.stringValue === 'new@x.com');
  ck('인증 요청 저장', m?.fields.status.stringValue === 'pending' && m.fields.phone.stringValue === '01033334444');
  const uid = m.name.split('/').pop();
  await fetch(`${FS}/members/${uid}?updateMask.fieldPaths=status&updateMask.fieldPaths=cars`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: { status: sv('verified'), cars: { arrayValue: { values: [{ mapValue: { fields: { name: sv('Model 3 Long Range AWD'), model: sv('Model 3'), year: sv('2022'), stockNo: sv('P26-0011') } } }] } } } }) });
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('.club__car', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(600);
  ck('승인 후: MY TESLA·헤더 골드', /MY TESLA/.test(await p.textContent('.club__en')) && /MY TESLA/.test(await p.textContent('.nav__member')) && !!(await p.$('.nav__member.is-verified')));
  ck('미구현 메뉴 숨김', (await p.$$eval('.club__menu a', a => a.map(x => x.textContent.trim()))).join() === '차량 관리');
  await p.screenshot({ path: './club-mytesla.png' });
  await p.goto('http://localhost:5520/', { waitUntil: 'networkidle' }); await p.waitForTimeout(3600); await p.screenshot({ path: './club-home-verified.png' });
  await p.goto('http://localhost:5520/club/', { waitUntil: 'networkidle' }); await p.waitForSelector('[data-out]'); await p.click('[data-out]'); await p.waitForTimeout(600);
  ck('로그아웃: 비회원으로', /MEMBERS/.test(await p.textContent('.nav__member')));
  console.log('errors', errs); await br.close();
})();
