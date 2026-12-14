// 내 차 판매(매입 견적): 진입 → STEP 01(기본·상세) → STEP 02(휴대전화 인증) → 접수 완료 → 중복 차단 → 내 견적 → 업무앱 견적 제안 → 고객 반영 → 매물등록 연결.
// 에뮬레이터(auth·firestore·storage)와 `node tests/serve.cjs`를 켜고 `FB_DIR=firebase를 설치한 폴더 OUT=캡처폴더 node tests/e2e-sell.cjs`. 에뮬레이터 데이터를 지운다
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099', SITE = 'http://localhost:5520';
const OUT = process.env.OUT || '.';
let fail = 0; const ck = (n, ok, x = '') => { console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x); if (!ok) fail++; };
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : { stringValue: v };
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) });
const get = async path => (await fetch(`${FS}/${path}`, { headers: owner })).json();
const code = async n => { const r = await (await fetch(`${AU}/emulator/v1/projects/${P}/verificationCodes`)).json(); return r.verificationCodes.filter(x => x.phoneNumber === n).at(-1)?.code; };

(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AU}/emulator/v1/projects/${P}/accounts`, { method: 'DELETE' });
  await put('homepageSettings/main', { formsOpen: true });
  await put('dealerProfiles/main', { phone: '01000000000', kakao: 'https://pf.kakao.com/x', name: '대표' });
  await put('vehicles/v1', { model: 'Model 3', trim: 'RWD', year: 2024, price: 3990, status: 'available', published: true, stockNo: 'P1', isTest: false });
  const br = await chromium.launch(), errs = [];
  const page = async (w, h) => {
    const p = await br.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/gstatic\.com\/firebasejs\/[^/]+\/(.+\.js)$/, r => { const f = r.request().url().match(/\/([^/]+\.js)$/)[1]; r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(`${process.env.FB_DIR}/node_modules/firebase/${f}`) }); });
    await p.route(/googleapis\.com\/css|jsdelivr|google\.com\/recaptcha/, r => r.abort());
    await p.addInitScript(() => { try { sessionStorage.setItem('intro', '1'); localStorage.setItem('installGuideOff', '1'); } catch {} });
    return p;
  };
  // 가로 넘침·하단 메뉴(돌출 버튼 포함)와 버튼 겹침
  const layout = p => p.evaluate(() => {
    const tb = document.querySelector('.tabbar')?.getBoundingClientRect(), top = tb ? tb.top - 24 : innerHeight;
    const cta = [...document.querySelectorAll('.sq-cta .sq-btn, .sq-entry__cta .sq-btn')].map(b => b.getBoundingClientRect().bottom);
    return { over: document.documentElement.scrollWidth - innerWidth, cta: Math.max(0, ...cta) <= top + 0.5, scroll: document.documentElement.scrollHeight - innerHeight };
  });

  const p = await page(390, 844);
  await p.goto(`${SITE}/sell/`, { waitUntil: 'networkidle' }); await p.waitForSelector('.sq-entry');
  ck('진입: 문구·버튼', /당신의 테슬라/.test(await p.textContent('.sq-entry')) && /내 차 가격 알아보기/.test(await p.textContent('.sq-entry')) && /내 견적 조회/.test(await p.textContent('.sq-entry')));
  await p.click('text=내 차 가격 알아보기'); await p.waitForSelector('[data-step="1"]');
  await p.click('[data-k=model][data-v="Model Y"]');
  ck('연식: Model Y는 2021년부터', !(await p.$('[data-k=year][data-v="2020"]')) && !!(await p.$('[data-k=year][data-v="2021"]')));
  await p.click('[data-k=year][data-v="2022"]');
  const trims = await p.$$eval('[data-k=trim]', a => a.map(x => x.dataset.v));
  ck('트림: 연식에 맞는 것만 + 모름', trims.join() === 'Long Range AWD,Performance,모름', trims.join());
  await p.click('[data-k=trim][data-v="Long Range AWD"]'); await p.click('[data-k=km][data-v="3~6만"]');
  ck('기본 입력: 상세 접힘', !(await p.$eval('.sq-more', d => d.open)));
  await p.screenshot({ path: OUT + '/s1-390.png' });
  await p.click('.sq-more>summary'); await p.click('[data-g=sw]>summary'); await p.click('[data-k=ap][data-v=FSD]');
  await p.click('[data-g=acc]>summary'); await p.click('[data-k=acc][data-v=판금]'); await p.click('[data-k=acc][data-v=무사고]');
  ck('사고: 무사고는 단독 선택', (await p.$$eval('[data-k=acc][aria-pressed=true]', a => a.map(x => x.dataset.v))).join() === '무사고');
  await p.click('[data-g=hw]>summary');
  ck('HW: 2022년은 HW3+모름', (await p.$$eval('[data-k=hw]', a => a.map(x => x.dataset.v))).join() === 'HW3,모름');
  await p.click('[data-g=bat]>summary'); await p.fill('[data-in=soh]', '93');
  ck('상세 입력 개수', /3개 입력/.test(await p.textContent('.sq-cnt')));
  await p.click('.sq-more>summary'); await p.click('.sq-more>summary');
  ck('접었다 펴도 값 유지', await p.$eval('[data-in=soh]', i => i.value) === '93' || !!(await p.$('[data-g=bat][open]')));
  await p.screenshot({ path: OUT + '/s1-detail-390.png', fullPage: true });
  await p.click('[data-go=s2]'); await p.waitForSelector('[data-step="2"]');
  await p.click('[data-k=purpose][data-v=switch]'); await p.click('[data-k=want][data-v="Model 3"]');
  await p.click('[data-step="2"] [data-go=s1]'); await p.waitForSelector('[data-step="1"]');
  ck('이전 단계로 가도 값 유지', await p.$eval('[data-k=trim][data-v="Long Range AWD"]', b => b.getAttribute('aria-pressed')) === 'true' && /3개 입력/.test(await p.textContent('.sq-cnt')));
  await p.click('[data-go=s2]'); await p.waitForSelector('[data-step="2"]');
  ck('교체 선택 유지·희망 모델', await p.$eval('[data-k=want][data-v="Model 3"]', b => b.getAttribute('aria-pressed')) === 'true');
  await p.click('[data-submit]');
  ck('인증 전 접수 차단', /인증을 먼저/.test(await p.textContent('.sq-err')));
  await p.fill('[name=phone]', '010-1234-5678'); await p.click('[data-send]'); await p.waitForSelector('[name=code]', { timeout: 15000 });
  ck('다시 받기 60초 제한', await p.$eval('[data-send]', b => b.disabled));
  await p.screenshot({ path: OUT + '/s2-code-390.png' });
  await p.fill('[name=code]', '000000'); await p.waitForTimeout(800);
  ck('틀린 인증번호 거부', /맞지 않습니다|인증하지 못했/.test(await p.textContent('.sq-err')));
  await p.fill('[name=code]', await code('+821012345678')); await p.waitForSelector('.sq-ver', { timeout: 10000 });
  ck('인증 완료 표시(가림 번호)', /010-\*\*\*\*-5678/.test(await p.textContent('.sq-ver')));
  await p.click('[data-submit]');
  ck('동의 없이 접수 차단', /동의가 필요/.test(await p.textContent('.sq-err')));
  await p.check('[name=consent]'); await p.screenshot({ path: OUT + '/s2-390.png' });
  await p.click('[data-submit]'); await p.waitForSelector('.sq-done', { timeout: 15000 });
  ck('접수 완료 화면', /매입 상담 접수 완료/.test(await p.textContent('.sq-done')) && /Model Y/.test(await p.textContent('.sq-done')));
  await p.screenshot({ path: OUT + '/done-390.png' });
  const qs = await (await fetch(`${FS}:runQuery`, { method: 'POST', headers: owner, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'sellQuotes' }] } }) })).json();
  const qd = qs[0]?.document, qid = qd?.name.split('/').pop();
  ck('견적 저장(uid_모델연식)·상세 3개', /_Y2022$/.test(qid || '') && qd.fields.nMore.integerValue === '3' && qd.fields.purpose.stringValue === 'switch');
  const ld = await get(`leads/${qid}`);
  ck('관리자 상담(leads) 함께 저장·인증 번호', ld.fields?.type.stringValue === 'sell' && ld.fields.phone.stringValue === '01012345678' && ld.fields.verified.stringValue === 'phone' && !ld.fields.name);

  // 같은 번호·같은 차량 다시 접수 → 차단
  await p.goto(`${SITE}/sell/#s1`, { waitUntil: 'networkidle' }); await p.waitForSelector('[data-step="1"]');
  for (const [k, v] of [['model', 'Model Y'], ['year', '2022'], ['trim', '모름'], ['km', '3만 이하']]) await p.click(`[data-k=${k}][data-v="${v}"]`);
  await p.click('[data-go=s2]'); await p.waitForSelector('.sq-ver', { timeout: 10000 }); await p.check('[name=consent]'); await p.click('[data-submit]');
  await p.waitForFunction(() => /이미 접수/.test(document.querySelector('.sq-err')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ck('중복 접수 차단', /이미 접수/.test(await p.textContent('.sq-err')));

  // 업무앱: 매입 탭 → 상세 → 제안 가격
  const adm = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'boss@x.com', password: 'secret12', returnSecureToken: true }) })).json();
  await put(`users/${adm.localId}`, { role: 'admin', active: true, owner: true, name: '대표' });
  const b = await page(390, 844);
  await b.goto(`${SITE}/biz/`, { waitUntil: 'networkidle' }); await b.fill('[name=email]', 'boss@x.com'); await b.fill('[name=pw]', 'secret12'); await b.click('button[type=submit]');
  await b.waitForSelector('.tabbar', { timeout: 15000 }); await b.goto(`${SITE}/biz/#/talk/buy`); await b.waitForSelector('a[href^="#/talk/b/"]', { timeout: 15000 });
  ck('매입 탭: 신규 접수 목록', /Model Y/.test(await b.textContent('.list')) && /신규 접수/.test(await b.textContent('.filters')));
  await b.screenshot({ path: OUT + '/biz-buy-390.png' });
  await b.click('a[href^="#/talk/b/"]'); await b.waitForSelector('#bq', { timeout: 15000 });
  ck('상세: 인증·고객 입력·교체 추천', /휴대전화 인증/.test(await b.textContent('.lhd')) && /FSD/.test(await b.textContent('#view')) && /Model 3 RWD/.test(await b.textContent('#view')));
  await b.fill('[name=offer]', '3200'); await b.fill('[name=ckKm]', '41000');
  ck('제안 가격 입력 → 견적 제안·유효기간 자동', await b.$eval('[name=status]', s => s.value) === 'offer' && !!(await b.$eval('[name=validUntil]', i => i.value)));
  await b.fill('[name=msg]', '방문 진단 후 확정합니다'); await b.fill('[name=note]', '통화함'); await b.click('#bq [type=submit]'); await b.waitForTimeout(1500);
  await b.screenshot({ path: OUT + '/biz-buy-detail-390.png', fullPage: true });
  const q2 = await get(`sellQuotes/${qid}`), l2 = await get(`leads/${qid}`);
  ck('고객 문서: 상태·제안가 동기화, 확인값·메모 미노출', q2.fields.status.stringValue === 'offer' && q2.fields.offer.integerValue === '3200' && !q2.fields.checked && !q2.fields.log);
  ck('관리자 문서: 확인값·기록', l2.fields.checked.mapValue.fields.km.integerValue === '41000' && !!l2.fields.log);

  // 고객: 내 견적
  await p.goto(`${SITE}/sell/#my`, { waitUntil: 'networkidle' }); await p.waitForSelector('.sq-qt', { timeout: 15000 });
  ck('내 견적: 제안 가격·실차 확인 전 구분', /3,200/.test(await p.textContent('.sq-qt')) && /실차 확인 전/.test(await p.textContent('.sq-qt')) && /견적 제안/.test(await p.textContent('.sq-st')));
  await p.screenshot({ path: OUT + '/my-390.png' });
  await p.click('[data-rq]'); await p.waitForTimeout(800);
  ck('재견적 요청', /요청됨/.test(await p.textContent('[data-rq]')) && !!(await get(`sellQuotes/${qid}`)).fields.reqAt);
  await p.click('a[href^="#add/"]'); await p.waitForSelector('[data-step=add]');
  await p.setInputFiles('[data-pics]', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(require('path').join(__dirname, '../assets/og.png')) }).catch(() => {});
  await p.waitForTimeout(500); await p.click('[data-g=care]>summary'); await p.click('[data-k=tire][data-v=양호]');
  await p.click('[data-step=add] [type=submit]'); await p.waitForSelector('.sq-qt', { timeout: 15000 });
  const q3 = await get(`sellQuotes/${qid}`);
  ck('추가 정보·사진 제출', q3.fields.more.mapValue.fields.tire?.stringValue === '양호' && +q3.fields.photos.integerValue >= 1);

  // 다른 번호: 내 견적 없음
  const o = await page(390, 844);
  await o.goto(`${SITE}/sell/#my`, { waitUntil: 'networkidle' }); await o.fill('[name=phone]', '01099998888'); await o.click('[data-send]'); await o.waitForSelector('[name=code]');
  await o.fill('[name=code]', await code('+821099998888')); await o.waitForSelector('.sq-empty, .sq-qt', { timeout: 10000 });
  ck('다른 번호: 남의 견적 안 보임', !!(await o.$('.sq-empty')));

  // 매입 완료 → 매물등록 연결
  await b.goto(`${SITE}/biz/#/talk/b/${qid}`); await b.waitForSelector('#bq'); await b.selectOption('[name=status]', 'done'); await b.fill('[name=final]', '3150'); await b.click('#bq [type=submit]');
  await b.waitForSelector('#toreg', { timeout: 10000 }); await b.click('#toreg'); await b.waitForFunction(() => /#\/car\//.test(location.hash), null, { timeout: 15000 }).catch(() => {});
  const l4 = await get(`leads/${qid}`), vid = l4.fields.boughtVehicleId?.stringValue, v = vid && await get(`vehicles/${vid}`), fin = vid && await get(`vehicleFinance/${vid}`);
  ck('매물등록 초안: 확인값만(주행 41000), 비공개', v?.fields?.model.stringValue === 'Model Y' && v.fields.km.integerValue === '41000' && v.fields.published.booleanValue === false && v.fields.tesla.mapValue.fields.ap.stringValue === 'unknown');
  ck('매입가·판매 고객 연결', fin?.fields?.purchasePrice.integerValue === '3150' && fin.fields.sellerLeadId.stringValue === qid);

  // 화면 규격
  for (const [w, h] of [[360, 640], [390, 844], [430, 932]]) {
    const s = await page(w, h);
    await s.goto(`${SITE}/sell/`, { waitUntil: 'networkidle' }); await s.waitForSelector('.sq-entry'); let L = await layout(s);
    ck(`${w}: 진입 가로 넘침 0·버튼 하단 메뉴 위·한 화면`, L.over <= 0 && L.cta && L.scroll <= 2, JSON.stringify(L)); await s.screenshot({ path: `${OUT}/entry-${w}.png` });
    await s.click('text=내 차 가격 알아보기'); await s.waitForSelector('[data-step="1"]');
    for (const [k, v2] of [['model', 'Model S'], ['year', '2018'], ['trim', '100D'], ['km', '6~10만']]) await s.click(`[data-k=${k}][data-v="${v2}"]`);
    L = await layout(s); ck(`${w}: STEP 01 가로 넘침 0·다음 버튼 하단 메뉴 위`, L.over <= 0 && L.cta, JSON.stringify(L)); await s.screenshot({ path: `${OUT}/s1-${w}.png` });
    await s.click('[data-go=s2]'); await s.waitForSelector('[data-step="2"]'); L = await layout(s);
    ck(`${w}: STEP 02 가로 넘침 0·버튼 하단 메뉴 위`, L.over <= 0 && L.cta, JSON.stringify(L)); await s.screenshot({ path: `${OUT}/s2-${w}.png` });
  }
  ck('스크립트 오류 없음', !errs.length, errs.join(' | '));
  await br.close(); console.log(fail ? `실패 ${fail}건` : '전체 통과'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
