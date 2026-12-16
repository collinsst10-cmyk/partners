// 내 차 판매(매입 견적): 진입 → STEP 01(기본·상세 시트) → STEP 02(번호·동의 → 인증 시트 → 자동 신청) → 신청 완료 → 중복 차단 → 내 견적 → 업무앱 견적 제안 → 고객 반영 → 매물등록 연결.
// 에뮬레이터(auth·firestore·storage)와 `node tests/serve.cjs`를 켜고 `FB_DIR=firebase를 설치한 폴더 OUT=캡처폴더 node tests/e2e-sell.cjs`. 에뮬레이터 데이터를 지운다
const { chromium } = require('playwright'); const fs = require('fs');
const P = 'demo-partners', FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099', SITE = 'http://localhost:5520';
const OUT = process.env.OUT || '.';
let fail = 0; const ck = (n, ok, x = '') => { console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : x); if (!ok) fail++; };
const owner = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : { stringValue: v };
const put = (path, o) => fetch(`${FS}/${path}`, { method: 'PATCH', headers: owner, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) }) });
const get = async path => (await fetch(`${FS}/${path}`, { headers: owner })).json();
// 연식·트림: 값 버튼 → 바텀시트에서 고른다(기본 select 팝업 대신)
const pick = async (p, n, v) => { if (!await p.$('.pks')) await p.click(`select[name=${n}] + .pk`); await p.click(`.pks [data-v="${v}"]`); await p.waitForSelector(`.pks [data-v="${v}"]`, { state: 'detached' }); };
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
  ck('신청 화면: 공통 메뉴·MEMBERS 숨김, 닫기 버튼', await p.$eval('.tabbar', e => getComputedStyle(e).display) === 'none' && await p.$eval('#nav', e => getComputedStyle(e).display) === 'none' && !!(await p.$('[data-close]')));
  ck('다음: 필수 입력 전 비활성 표시', await p.$eval('[data-go=s2]', b => b.getAttribute('aria-disabled')) === 'true');
  ck('연식·트림: 모델 전 비활성', await p.$eval('[name=year]', s => s.disabled) && await p.$eval('[name=trim]', s => s.disabled));
  await p.click('[data-k=model][data-v="Model Y"]');
  const years = await p.$$eval('[name=year] option', a => a.map(x => x.value).filter(Boolean));
  ck('연식: Model Y는 2021년부터', !years.includes('2020') && years.includes('2021'), years.join());
  await pick(p, 'year', '2022');
  const trims = await p.$$eval('[name=trim] option', a => a.map(x => x.value).filter(Boolean));
  ck('트림: 연식에 맞는 것만 + 잘 모르겠어요', trims.join() === 'Long Range AWD,Performance,모름', trims.join());
  await pick(p, 'trim', 'Long Range AWD'); await p.click('[data-k=km][data-v="3~6만"]');
  ck('주행거리 6칸(잘 모르겠어요 포함)', (await p.$$('[data-k=km]')).length === 6);
  await p.screenshot({ path: OUT + '/s1-390.png' });
  await p.click('[data-sheet=more]'); await p.waitForSelector('.sf-sh[data-sh=more]');
  await p.click('[data-g=sw]>summary'); await p.click('[data-k=ap][data-v=FSD]');
  await p.click('[data-g=acc]>summary'); await p.click('[data-k=acc][data-v=판금]'); await p.click('[data-k=acc][data-v=무사고]');
  ck('사고: 무사고는 단독 선택', (await p.$$eval('[data-k=acc][aria-pressed=true]', a => a.map(x => x.dataset.v))).join() === '무사고');
  await p.click('[data-g=hw]>summary');
  ck('HW: 2022년은 HW3+모름', (await p.$$eval('[data-k=hw]', a => a.map(x => x.dataset.v))).join() === 'HW3,모름');
  await p.click('[data-g=bat]>summary'); await p.fill('[data-in=soh]', '93');
  await p.screenshot({ path: OUT + '/s1-sheet-390.png' });
  await p.click('.sf-sh__ft [data-shx]'); await p.waitForTimeout(200);
  ck('상세 정보: 시트 닫으면 한 줄 요약', /3개/.test(await p.textContent('.sq-row')) && /FSD/.test(await p.textContent('.sq-row')));
  await p.click('[data-go=s2]'); await p.waitForSelector('[data-step="2"]');
  ck('STEP 02: 차량 요약·목적 3개·시기 4개', /Model Y/.test(await p.textContent('.sq-car2')) && (await p.$$('[data-k=purpose]')).length === 3 && (await p.$$('[data-k=timing]')).length === 4);
  await p.click('[data-k=purpose][data-v=switch]'); await p.click('[data-k=want][data-v="Model 3"]');
  ck('목적별 버튼: 교체', /차량 교체 상담받기/.test(await p.textContent('[data-submit]')));
  await p.click('[data-step="2"] [data-go=s1], .sf-ft [data-go=s1]'); await p.waitForSelector('[data-step="1"]');
  ck('이전 단계로 가도 값 유지', await p.$eval('[name=trim]', s => s.value) === 'Long Range AWD' && /3개/.test(await p.textContent('.sq-row')));
  // 중간에 닫고 다시 들어와도 복원(번호는 저장 안 함)
  await p.click('[data-close]'); await p.waitForSelector('.sq-entry');
  await p.reload({ waitUntil: 'networkidle' }); await p.click('text=내 차 가격 알아보기'); await p.waitForSelector('[data-step="1"]');
  ck('재진입: 차량 정보 복원', await p.$eval('[name=year]', s => s.value) === '2022');
  await p.click('[data-go=s2]'); await p.waitForSelector('[data-step="2"]');
  ck('재진입: 판매 계획 복원', await p.$eval('[data-k=want][data-v="Model 3"]', b => b.getAttribute('aria-pressed')) === 'true');
  await p.fill('[name=phone]', '01012345678');
  ck('번호 하이픈 자동', await p.$eval('[name=phone]', i => i.value) === '010-1234-5678');
  await p.click('[data-submit]');
  ck('동의 없이 신청 차단', /동의해 주세요/.test(await p.textContent('.sq-err')));
  await p.check('[name=consent]');
  ck('번호·인증번호 저장 안 함', !(await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes('1234'));
  await p.screenshot({ path: OUT + '/s2-390.png' });
  await p.click('[data-submit]'); await p.waitForSelector('.sf-sh[data-sh=code]', { timeout: 15000 });
  ck('인증 시트: 번호 표시·재발송 대기', /010-1234-5678/.test(await p.textContent('.sq-sent')) && await p.$eval('[data-resend]', b => b.disabled) && /후 다시/.test(await p.textContent('[data-timer]')));
  await p.screenshot({ path: OUT + '/s2-code-390.png' });
  await p.fill('[name=code]', '000000'); await p.waitForTimeout(1200);
  ck('틀린 인증번호 거부·입력값 유지', /맞지 않습니다|인증하지 못했/.test(await p.textContent('#sqsheet .sq-err')) && !!(await p.$('.sf-sh[data-sh=code]')));
  const n0 = (await (await fetch(`${AU}/emulator/v1/projects/${P}/verificationCodes`)).json()).verificationCodes.length;
  await p.fill('[name=code]', await code('+821012345678')); await p.waitForSelector('.sq-done', { timeout: 15000 });
  ck('인증 성공 즉시 신청 완료(버튼 다시 누르지 않음)', /견적 신청 완료/.test(await p.textContent('.sq-done')) && /Model Y/.test(await p.textContent('.sq-done')) && /테슬라 교체/.test(await p.textContent('.sq-done')));
  ck('완료: 교체 고객은 매물 둘러보기, 공통 메뉴 복원', /매물 둘러보기/.test(await p.textContent('.sq-acts')) && await p.$eval('.tabbar', e => getComputedStyle(e).display) !== 'none');
  ck('문자 한 번만 발송', (await (await fetch(`${AU}/emulator/v1/projects/${P}/verificationCodes`)).json()).verificationCodes.length <= n0);
  await p.screenshot({ path: OUT + '/done-390.png' });
  const qs = await (await fetch(`${FS}:runQuery`, { method: 'POST', headers: owner, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'sellQuotes' }] } }) })).json();
  const qd = qs[0]?.document, qid = qd?.name.split('/').pop();
  ck('견적 저장(uid_모델연식)·상세 3개', /_Y2022$/.test(qid || '') && qd.fields.nMore.integerValue === '3' && qd.fields.purpose.stringValue === 'switch');
  const ld = await get(`leads/${qid}`);
  ck('관리자 상담(leads) 함께 저장·인증 번호', ld.fields?.type.stringValue === 'sell' && ld.fields.phone.stringValue === '01012345678' && ld.fields.verified.stringValue === 'phone' && !ld.fields.name);
  ck('인증 시각·동의 시각·광고 동의 저장', !!ld.fields.authAt?.integerValue && !!ld.fields.consentAt?.timestampValue && ld.fields.ad?.booleanValue === false && !!qd.fields.authAt?.integerValue);
  ck('초안 지움', !(await p.evaluate(() => localStorage.getItem('sell.draft2'))));

  // 같은 번호·같은 차량 다시 접수 → 차단
  await p.goto(`${SITE}/sell/#s1`, { waitUntil: 'networkidle' }); await p.waitForSelector('[data-step="1"]');
  await p.click('[data-k=model][data-v="Model Y"]'); await pick(p, 'year', '2022'); await pick(p, 'trim', '모름'); await p.click('[data-k=km][data-v="모름"]');
  await p.click('[data-go=s2]'); await p.waitForSelector('.sq-ver', { timeout: 10000 });
  ck('인증된 기기: 번호 입력 없이 바로 신청', /010-\*\*\*\*-5678/.test(await p.textContent('.sq-ver')) && !(await p.$('[name=phone]')));
  await p.check('[name=consent]'); await p.click('[data-submit]');
  await p.waitForFunction(() => /이미 신청/.test(document.querySelector('.sq-err')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
  ck('중복 신청 차단(문자 없이)', /이미 신청/.test(await p.textContent('.sq-err')) && !(await p.$('.sf-sh')));

  // 인증 성공 뒤 저장만 실패 → 문자 다시 보내지 않고 '다시 신청하기'로 저장만 재시도
  const r = await page(375, 667);
  await r.goto(`${SITE}/sell/#s1`, { waitUntil: 'networkidle' }); await r.waitForSelector('[data-step="1"]');
  await r.click('[data-k=model][data-v="Model 3"]'); await pick(r, 'year', '2023'); await pick(r, 'trim', 'RWD'); await r.click('[data-k=km][data-v="3만 이하"]');
  await r.click('[data-go=s2]'); await r.waitForSelector('[data-step="2"]');
  ck('판매 목적 기본: 매입 견적 요청하기', /매입 견적 요청하기/.test(await r.textContent('[data-submit]')));
  await r.click('[data-k=purpose][data-v=price]'); ck('목적별 버튼: 가격 확인', /내 차 견적 알아보기/.test(await r.textContent('[data-submit]')));
  await r.fill('[name=phone]', '010-5555-6666'); await r.check('[name=consent]'); await r.check('[name=ad]');
  await r.click('[data-submit]'); await r.waitForSelector('.sf-sh[data-sh=code]', { timeout: 15000 });
  await put('homepageSettings/main', { formsOpen: false });
  await r.fill('[name=code]', await code('+821055556666')); await r.waitForSelector('[data-retry]', { timeout: 15000 });
  ck('저장 실패: 입력 유지·다시 신청하기·상담 경로', !!(await r.$('.sf-sh[data-sh=code]')) && /저장하지 못했/.test(await r.textContent('#sqsheet .sq-err')) && !!(await r.$('#sqsheet .sq-alt')));
  await r.screenshot({ path: OUT + '/save-fail-375.png' });
  await put('homepageSettings/main', { formsOpen: true });
  const n1 = (await (await fetch(`${AU}/emulator/v1/projects/${P}/verificationCodes`)).json()).verificationCodes.length;
  await r.click('[data-retry]'); await r.waitForSelector('.sq-done', { timeout: 15000 });
  ck('재시도로 신청 완료(문자 재발송 없음)·가격 확인 고객은 홈·매물조회', (await (await fetch(`${AU}/emulator/v1/projects/${P}/verificationCodes`)).json()).verificationCodes.length <= n1 && /홈으로/.test(await r.textContent('.sq-acts')) && /매물조회/.test(await r.textContent('.sq-acts')));
  const rq = await (await fetch(`${FS}:runQuery`, { method: 'POST', headers: owner, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'leads' }], where: { fieldFilter: { field: { fieldPath: 'phone' }, op: 'EQUAL', value: { stringValue: '01055556666' } } } } }) })).json();
  ck('광고 동의 저장', rq[0]?.document?.fields?.ad?.booleanValue === true);
  await r.close();

  // 업무앱: 매입 탭 → 상세 → 제안 가격
  const adm = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'boss@x.com', password: 'secret12', returnSecureToken: true }) })).json();
  await put(`users/${adm.localId}`, { role: 'admin', active: true, owner: true, name: '대표' });
  const b = await page(390, 844);
  await b.goto(`${SITE}/biz/`, { waitUntil: 'networkidle' }); await b.fill('[name=email]', 'boss@x.com'); await b.fill('[name=pw]', 'secret12'); await b.click('button[type=submit]');
  await b.waitForSelector('.tabbar', { timeout: 15000 }); await b.goto(`${SITE}/biz/#/talk/buy`); await b.waitForSelector('a[href^="#/talk/b/"]', { timeout: 15000 });
  ck('매입 탭: 신규 접수 목록', /Model Y/.test(await b.textContent('.list')) && /신규 접수/.test(await b.textContent('.filters')));
  await b.screenshot({ path: OUT + '/biz-buy-390.png' });
  await b.click(`a[href="#/talk/b/${qid}"]`); await b.waitForSelector("#bq", { timeout: 15000 });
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

  // 화면 규격: 진입 한 화면, STEP 01·02 본문 스크롤 없음(일반 화면), 아래 버튼이 본문을 가리지 않음
  const fit = p => p.evaluate(() => { const b = document.querySelector('.sf-body'), f = document.querySelector('.sf-ft').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, scroll: b.scrollHeight - b.clientHeight, ft: Math.round(f.bottom - innerHeight) }; });
  for (const [w, h] of [[360, 640], [375, 667], [390, 844], [393, 852], [430, 932]]) {
    const s = await page(w, h);
    await s.goto(`${SITE}/sell/`, { waitUntil: 'networkidle' }); await s.waitForSelector('.sq-entry'); let L = await layout(s);
    ck(`${w}×${h}: 진입 가로 넘침 0·버튼 하단 메뉴 위·한 화면`, L.over <= 0 && L.cta && L.scroll <= 2, JSON.stringify(L)); await s.screenshot({ path: `${OUT}/entry-${w}.png` });
    await s.evaluate(() => localStorage.removeItem('sell.draft2'));
    await s.click('text=내 차 가격 알아보기'); await s.waitForSelector('[data-step="1"]');
    await s.click('[data-k=model][data-v="Model S"]'); await pick(s, 'year', '2018'); await pick(s, 'trim', '100D'); await s.click('[data-k=km][data-v="6~10만"]');
    L = await fit(s); ck(`${w}×${h}: STEP 01 스크롤 없음·가로 넘침 0`, L.over <= 0 && L.scroll <= 1 && L.ft <= 0, JSON.stringify(L)); await s.screenshot({ path: `${OUT}/s1-${w}.png` });
    await s.click('[data-go=s2]'); await s.waitForSelector('[data-step="2"]'); await s.waitForTimeout(400); L = await fit(s);
    ck(`${w}×${h}: STEP 02 스크롤 없음·가로 넘침 0`, L.over <= 0 && L.scroll <= 1 && L.ft <= 0, JSON.stringify(L)); await s.screenshot({ path: `${OUT}/s2-${w}.png` });
    await s.close();
  }
  ck('스크립트 오류 없음', !errs.length, errs.join(' | '));
  await br.close(); console.log(fail ? `실패 ${fail}건` : '전체 통과'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
