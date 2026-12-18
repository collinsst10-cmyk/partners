// PARTNERS CLUB: 회원 권한(비인가 차단)과 화면 분기(비회원 → 가입 → 인증 요청 → 승인 → MY TESLA). 에뮬레이터 데이터를 지운다
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const ck = (n, ok, x = '') => console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x);
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const sv = v => ({ stringValue: v });
// 자바스크립트 값 → Firestore REST 값
const enc = v => v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : { stringValue: String(v) };
const put = (path, o) => fetch(`${FS}/${path}?${Object.keys(o).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) }).then(r => r.status);
const OUT = process.env.OUT || '.';
const code = async n => { const r = await (await fetch(`${AU}/emulator/v1/projects/${P}/verificationCodes`)).json(); return r.verificationCodes.filter(x => x.phoneNumber === n).at(-1)?.code; };
// 휴대전화 인증(v3.33): 번호 → 인증번호 받기 → 에뮬레이터 코드 입력
const phoneIn = async (q, num) => { await q.waitForSelector('[name=phone]'); await q.fill('[name=phone]', num); await q.click('[data-send]'); await q.waitForSelector('[name=code]', { state: 'visible', timeout: 10000 }).catch(async () => { throw new Error('인증번호 받기 실패: ' + await q.textContent('.club__err')); }); await q.waitForTimeout(300); await q.fill('[name=code]', await code('+82' + num.replace(/\D/g, '').slice(1))); await q.waitForSelector('.club-sh', { state: 'detached', timeout: 10000 }); };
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
  /* 2) 화면: 소개 → 구매 고객 인증(가입) → 요청 → 관리자 승인 → MY TESLA */
  const br = await chromium.launch(), errs = [];
  const page = async (w, h = 800) => { const p = await br.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); p.on('console', m => m.type() === 'error' && process.env.DBG && console.log('CONSOLE', m.text().slice(0, 300))); p.on('pageerror', e => errs.push(e.message));
    await p.route(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/, r => { const f = r.request().url().match(/\/([^/]+\.js)$/)[1]; r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync((process.env.FB_DIR || '.') + '/node_modules/firebase/' + f) }); });
    await p.route(/googleapis\.com\/css|jsdelivr|google\.com\/recaptcha/, r => r.abort());
    await p.addInitScript(() => { try { sessionStorage.setItem('intro', '1'); localStorage.setItem('installGuideOff', '1'); } catch {} }); return p; };
  const p = await page(390, 844);
  await p.goto('http://localhost:5520/club/', { waitUntil: 'networkidle' }); await p.waitForSelector('.club__acts', { timeout: 15000 }); await p.waitForTimeout(500);
  ck('비회원: 소개 먼저(로그인 창 없음)', /구매 이후에도, 함께/.test(await p.textContent('.club')) && !(await p.$('.club__form')) && /MEMBERS/.test(await p.textContent('.nav__member')));
  ck('비회원: 일반 하단 메뉴 유지', await p.isVisible('.tabbar') && !(await p.$('.mnav')));
  await p.screenshot({ path: OUT + '/guest-390.png' });
  await p.click('[data-mode=login]'); await p.click('[data-mode=phone]'); await p.waitForSelector('.club__form'); await p.waitForTimeout(600); await p.screenshot({ path: OUT + '/phone-390.png' }); await phoneIn(p, '010-3333-4444');
  // 오너 인증은 로그인한 뒤 회원 메뉴 › 오너 인증에서(2026-12-17 결정, v4.61 메뉴)
  await p.waitForSelector('.mnav', { timeout: 10000 }); await p.click('.mnav a[href="#/owners"]'); await p.click('.cg__oc [data-verify]');
  await p.waitForSelector('[name=name]', { timeout: 10000 }); await p.waitForTimeout(400);
  ck('로그인 후 오너 인증 탭 → 인증 요청 화면', /오너 인증 요청/.test(await p.textContent('.club__h')));
  await p.fill('[name=name]', '이회원'); await p.fill('[name=note]', '12가3456'); await p.click('.club__go');
  await p.waitForSelector('.mnav', { timeout: 10000 }).catch(() => {}); await p.evaluate(() => { location.hash = '#/owners'; });
  await p.waitForFunction(() => /확인하고 있어요/.test(document.querySelector('.cg__oc')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ck('요청 후: 일반 회원 메뉴 › 오너 인증 카드에 확인 중', /확인하고 있어요/.test(await p.textContent('.cg__oc')));
  /* 2-1) 일반 회원(v4.10): 회원 로그인 → 자동 가입 → 회원 HOME, 이 기기 관심차량이 계정으로 */
  {
    const g = await page(390, 844);
    await g.goto('http://localhost:5520/club/', { waitUntil: 'networkidle' }); await g.evaluate(() => { localStorage.setItem('wish', JSON.stringify(['carW000001'])); localStorage.setItem('wish-meta', JSON.stringify({ carW000001: { p: 5000, t: Date.now(), n: '예시' } })); });
    await g.waitForSelector('.club__acts'); await g.click('[data-mode=login]'); await g.click('[data-mode=phone]'); await phoneIn(g, '010-5555-6666');
    await g.waitForSelector('.cg', { timeout: 10000 }).catch(() => {}); await g.waitForTimeout(1500);
    ck('일반 회원(v4.61): 로그인하면 MY PAGE(관심차량) + 회원 메뉴 5칸, 고객 하단 바 숨김', !!(await g.$('.cg__list, .cg__empty')) && (await g.$$('.mnav a')).length === 5 && !(await g.isVisible('.tabbar')), (await g.textContent('.mview').catch(() => '')).slice(0, 200));
    const fit = await g.evaluate(() => { const s = document.querySelector('.mstage'); return s && s.scrollHeight <= s.clientHeight + 1; }); ck('일반 회원: MY PAGE 한 화면', fit);
    ck('일반 회원: 헤더 MY PAGE', /MY PAGE/.test(await g.textContent('.nav__member').catch(() => '')));
    const l2 = await (await fetch(`${FS}/members`, { headers: owner })).json(), gm = l2.documents.find(d => d.fields.phone?.stringValue === '01055556666');
    ck('일반 회원: 문서 status member + 관심차량 저장', gm?.fields.status.stringValue === 'member' && gm.fields.wish?.arrayValue?.values?.[0]?.mapValue.fields.i.stringValue === 'carW000001', JSON.stringify(gm?.fields || {}).slice(0, 300));
    await g.screenshot({ path: OUT + '/general-390.png' });
    await g.click('.mnav a[href="#/settings"], .mtop a[href="#/settings"]'); await g.waitForSelector('.cg__set [data-out]', { timeout: 5000 }).catch(() => {});
    ck('일반 회원: 설정에 로그아웃·탈퇴·사업자 정보', !!(await g.$('.cg__set [data-out]')) && !!(await g.$('.cg__set [data-leave]')) && !!(await g.$('.cg__set [data-info]')));
    await g.click('.cg__set [data-info]'); await g.waitForTimeout(500); ck('일반 회원: 설정 › 사업자 정보 열림', await g.isVisible('#contact.is-open')); await g.screenshot({ path: OUT + '/general-info-390.png' }); await g.click('#contact .foot__x').catch(() => {});
    await g.click('.mnav a[href="#/owners"]'); await g.waitForSelector('.cg__oc [data-verify]', { timeout: 5000 }).catch(() => {});
    await g.click('.cg__oc [data-verify]'); await g.waitForSelector('[name=name]', { timeout: 5000 }).catch(() => {});
    ck('일반 회원: 오너 인증 요청 화면 열림', /오너 인증 요청/.test(await g.textContent('.club__h').catch(() => '')));
    await g.close();
  }
  const list = await (await fetch(`${FS}/members`, { headers: owner })).json(); const m = list.documents.find(d => d.fields.phone?.stringValue === '01033334444');
  ck('인증 요청 저장', m?.fields.status.stringValue === 'pending' && m.fields.phone.stringValue === '01033334444');
  const uid = m.name.split('/').pop(), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const car = { id: 'car1', name: 'Model Y Long Range', model: 'Model Y', trim: 'Long Range AWD', year: '2023', stockNo: 'P26-0011', purchasedAt: day(-128), price: 4890, km: 21400,
    tire: { front: '255/45R19', at: day(-128) }, battery: { soh: 96, at: day(-130), method: '서비스센터 진단' }, next: [{ t: '타이어 위치 교환', due: day(23), from: day(-128) }] };
  await put(`members/${uid}`, { status: 'verified', cars: [car, { id: 'car2', name: 'Model 3 RWD', model: 'Model 3', year: '2021' }], memberNo: 'OC-0001', refCode: 'K7Q2PM', verifiedAt: Date.now() });
  await put('memberCatalog/config', { referOn: true, referText: '소개한 분이 계약하면 감사 혜택을 드립니다.', sellText: '회원 차량 매입 시 50만원 더' });
  await put('memberCatalog/t1', { kind: 'tire', on: true, name: 'Pilot Sport EV', brand: 'MICHELIN', size: '255/45R19', price: 420000, memberPrice: 378000 });
  await put('memberCatalog/t2', { kind: 'tire', on: true, name: 'Other size', brand: 'X', size: '235/45R18', price: 1 });
  await put('memberCatalog/t3', { kind: 'tire', on: false, name: 'Hidden tire', brand: 'X', size: '255/45R19', price: 1 });
  await put('memberCatalog/b1', { kind: 'benefit', on: true, name: '세차 쿠폰', desc: '연 2회', req: true });
  await put(`members/${uid}/care/r1`, { carId: 'car1', kind: 'battery', date: day(-10), soh: 95, method: '정밀 진단' });
  const shots = {};
  for (const w of [360, 390, 430]) {
    const q = await page(w, w === 360 ? 740 : w === 390 ? 844 : 932); await q.goto('http://localhost:5520/club/', { waitUntil: 'networkidle' });
    await q.evaluate(() => 0); shots[w] = q;
  }
  // 로그인은 첫 페이지(p) 세션에만 있으므로 p 로 확인하고, 다른 폭은 같은 저장소 상태를 다시 로그인으로
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('.mhero', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(800);
  ck('승인 후: MY TESLA·헤더 골드 기억', /Model Y/.test(await p.textContent('.mhero__m')) && (await p.evaluate(() => localStorage.getItem('pc.member'))) === 'verified');
  ck('회원 전용 4칸 메뉴, 일반 메뉴 숨김', (await p.$$eval('.mnav a', a => a.map(x => x.textContent.trim()))).join() === 'MY TESLA,CARE,BENEFITS,MY' && !(await p.isVisible('.tabbar')) && !(await p.isVisible('#nav')));
  ck('핵심 정보 3칸', (await p.$$('.mfig div')).length === 3 && /D\+12[78]/.test(await p.textContent('.mfig')));
  ck('NEXT CARE', /타이어 위치 교환/.test(await p.textContent('.mnext')) && /D-2[23]/.test(await p.textContent('.mnext')));
  ck('시세 미연동: 시세 숫자 없이 가치 상담', /차량 가치 상담/.test(await p.textContent('#value')) && !/참고 시세/.test(await p.textContent('#value')));
  ck('차량 2대: 선택 칩', (await p.$$('.mchips button')).length === 2);
  await p.screenshot({ path: OUT + '/mytesla-390.png' });
  await p.evaluate(() => document.querySelector('#value').scrollIntoView()); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/value-390.png' });
  await p.click('.mnav a[data-tab=care]'); await p.waitForSelector('.mtabs'); await p.waitForTimeout(400);
  const prods = await p.$$eval('.mprod__n b', b => b.map(x => x.textContent));
  ck('타이어: 장착 규격 맞는 공개 제품만', prods.includes('Pilot Sport EV') && !prods.includes('Other size') && !prods.includes('Hidden tire') && /378,000/.test(await p.textContent('.mprod')));
  await p.screenshot({ path: OUT + '/care-tire-390.png' });
  await p.click('[data-req=tire][data-item=t1]'); await p.waitForSelector('.mask'); await p.fill('.mask textarea', '다음 주 토요일 가능'); await p.click('.mask button.mbtn'); await p.waitForTimeout(1200);
  const rq = await (await fetch(`${FS}/memberRequests`, { headers: owner })).json();
  ck('타이어 견적 요청 저장', rq.documents?.some(d => d.fields.uid.stringValue === uid && d.fields.kind.stringValue === 'tire' && d.fields.itemName?.stringValue === 'Pilot Sport EV'));
  await p.goto('http://localhost:5520/club/#/care/battery'); await p.waitForSelector('.mbat', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
  ck('배터리: 최신 진단 기록', /95/.test(await p.textContent('.mbat')));
  await p.goto('http://localhost:5520/club/#/benefits'); await p.waitForSelector('.mcard', { timeout: 8000 }); await p.waitForTimeout(400);
  ck('BENEFITS: 카드·혜택·추천 링크', /OC-0001/.test(await p.textContent('.mcard')) && /세차 쿠폰/.test(await p.textContent('.mtiles')) && /ref=K7Q2PM/.test(await p.textContent('#refer')) && /회원 매입 우대/.test(await p.textContent('.mfeat')));
  await p.screenshot({ path: OUT + '/benefits-390.png' });
  await p.goto('http://localhost:5520/club/#/my'); await p.waitForSelector('.mme', { timeout: 8000 }); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/my-390.png' });
  await p.goto('http://localhost:5520/club/#/my/settings'); await p.waitForSelector('.mtog', { timeout: 8000 }); await p.click('.mtog'); await p.waitForTimeout(1500);
  const nm = await (await fetch(`${FS}/members/${uid}`, { headers: owner })).json();
  ck('MY: 관리 일정 알림 켜기 저장(기기 알림 불가면 이유 안내)', nm.fields?.notify?.booleanValue === true && (!!nm.fields.pushToken || !!(await p.textContent('#toast').catch(() => ''))), JSON.stringify(nm.fields?.notify));
  await p.goto('http://localhost:5520/club/#/my/history'); await p.waitForSelector('.mrec', { timeout: 8000 }).catch(() => {}); ck('MY: 요청 이력', /타이어/.test(await p.textContent('.mview')));
  // 폭별 첫 화면: 같은 계정으로 로그인
  for (const w of [360, 430]) {
    const q = shots[w]; await q.click('[data-mode=login]'); await q.click('[data-mode=phone]'); await phoneIn(q, '010-3333-4444');
    await q.waitForSelector('.mhero', { timeout: 10000 }).catch(() => {}); await q.waitForTimeout(800);
    const over = await q.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    ck(`${w}px: 가로 넘침 없음`, !over); await q.screenshot({ path: `${OUT}/mytesla-${w}.png` });
  }
  await shots[390].close();
  await p.goto('http://localhost:5520/club/#/my/settings'); await p.waitForSelector('[data-out]', { timeout: 8000 }); await p.click('[data-out]'); await p.waitForTimeout(800);
  ck('로그아웃: 비회원·일반 메뉴 복귀', /MEMBERS/.test(await p.textContent('.nav__member')) && !(await p.$('.mnav')) && await p.isVisible('.tabbar'));
  /* 3) 일회용 초대 링크: 초대받은 번호로 인증하면 바로 MY TESLA (다른 번호는 거절) */
  const tok = 'abcdefghijkmnpqrstuvwxyz2';
  await put(`memberInvites/${tok}`, { name: '박초대', phone: '01099990000', cars: [car], memberNo: 'OC-0002', refCode: 'ZZ88AA', used: false, exp: new Date(Date.now() + 864e5) });
  const iv = await page(390, 844); await iv.goto(`http://localhost:5520/club/?invite=${tok}`, { waitUntil: 'networkidle' }); await iv.waitForSelector('[data-mode=phone]', { timeout: 10000 }); await iv.click('[data-mode=phone]');
  await phoneIn(iv, '010-9999-0000');
  await iv.waitForSelector('.mhero', { timeout: 10000 }).catch(() => {}); await iv.waitForTimeout(600);
  ck('초대: 인증 즉시 MY TESLA', !!(await iv.$('.mhero')));
  const ivd = await (await fetch(`${FS}/memberInvites/${tok}`, { headers: owner })).json(); ck('초대: 사용 처리', ivd.fields.used.booleanValue === true);
  console.log('errors', errs); await br.close();
})();
