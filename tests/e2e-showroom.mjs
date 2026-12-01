// STEP 03 디지털 쇼룸 통합 테스트 (에뮬레이터 + 실제 브라우저). 실행: tests/README.md
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:5520', OUT = process.env.OUT || '.';
const FS = `http://127.0.0.1:${process.env.FS_PORT || 8080}`, AU = `http://127.0.0.1:${process.env.AU_PORT || 9099}`, ST = `http://127.0.0.1:${process.env.ST_PORT || 9199}`;
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const DOCS = `${FS}/v1/projects/demo-partners/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x)?.slice(0, 500)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: v } : { doubleValue: v }) : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: v };
const put = (p, d) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
const up = (p, b, t) => fetch(`${ST}/v0/b/demo-partners.appspot.com/o?name=${encodeURIComponent(p)}`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': t }, body: b });

await fetch(`${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
const su = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@partners.test', password: 'test-pass-1', returnSecureToken: true }) })).json();
await put(`users/${su.localId}`, { role: 'admin', active: true, name: '테스트' });
await put('dealerProfiles/main', { name: '테스트 딜러', title: '대표', phone: '010-0000-0000', kakao: 'https://pf.kakao.com/_test', hours: '10:00-19:00', address: '테스트 주소 1', company: '테스트 상사', companyAddress: 'a', companyPhone: '02-000-0000', employeeNo: '1', specialty: '테슬라 전문', intro: '테스트 소개 문구입니다.', youtube: 'https://www.youtube.com/@test', instagram: '', otherSns: '' });

const br = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run', '--window-size=1500,950'] });
// 일부러 막은 연결의 오류는 세지 않는다
const errs = []; const watch = (p, t) => { p.on('pageerror', e => errs.push(`${t}: ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FAILED|ERR_BLOCKED|ytimg|youtube|firestore.*RPC|40[34]/.test(m.text())) errs.push(`${t}: ${m.text()}`); }); };

/* 시험용 사진: 크기별로 실제와 비슷한 용량 */
const G = await br.newPage(); await G.goto(BASE + '/css/base.css');
const src = process.env.PHOTO || '/assets/hero/hero-car-1710.webp';
const photo = async (n, hue, name, wh = [4, 3]) => {
  const out = await G.evaluate(async (src, hue, name, wh) => {
    const i = new Image(); i.src = src; await i.decode(); const R = {};
    for (const [z, max] of [['s', 480], ['m', 1080], ['l', 2048]]) {
      const c = document.createElement('canvas'), k = max / Math.max(...wh); c.width = wh[0] * k; c.height = wh[1] * k; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, c.height);
      g.addColorStop(0, `hsl(${hue} 14% 46%)`); g.addColorStop(.62, `hsl(${hue} 12% 26%)`); g.addColorStop(.63, `hsl(${hue} 6% 16%)`); g.addColorStop(1, `hsl(${hue} 6% 9%)`); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      const w = c.width * .92, h = w * i.height / i.width; x.filter = `hue-rotate(${hue}deg) brightness(1.5)`; x.drawImage(i, (c.width - w) / 2, c.height * .56 - h / 2, w, h); x.filter = 'none';
      for (let k = 0; k < c.width * c.height / 60; k++) { x.fillStyle = `rgba(${Math.random() > .5 ? '255,255,255' : '0,0,0'},.05)`; x.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
      x.fillStyle = 'rgba(255,255,255,.6)'; x.font = `${c.width / 34}px sans-serif`; x.fillText('TEST ' + name, c.width * .03, c.height * .07);
      R[z] = [c.toDataURL(z === 'l' ? 'image/jpeg' : 'image/webp', z === 'l' ? .86 : .82), c.width, c.height];
    }
    return R;
  }, src, hue, name, wh);
  for (const z of ['s', 'm', 'l']) await up(`${n}_${z}.jpg`, Buffer.from(out[z][0].split(',')[1], 'base64'), z === 'l' ? 'image/jpeg' : 'image/webp');
  return out.l.slice(1);
};
const H = (v = 'unknown', note = '') => ({ v, note });
const CARS = [
  ['Model Y', 'Long Range AWD', 2023, 32400, 3490, '화이트', '블랙', '사륜(AWD)', ['family', 'long'], '가족과 함께 이용하기 좋은 테슬라.\n넉넉한 실내 공간과 장거리 주행의 편리함을 함께 원하는 분께 추천드립니다.'],
  ['Model 3', 'RWD', 2022, 61000, 2990, '블랙', '블랙', '후륜(RWD)', ['first', 'commute'], '첫 테슬라를 고민하신다면 먼저 보셔도 좋은 차량입니다.'],
  ['Model Y', 'RWD', 2024, 22000, 3890, '블루', '화이트', '후륜(RWD)', ['first'], ''],
  ['Model Y', 'Performance', 2022, 58000, 4250, '레드', '블랙', '사륜(AWD)', ['drive'], ''],
  ['Model 3', 'Long Range AWD', 2024, 18000, 4390, '그레이', '블랙', '사륜(AWD)', ['long'], ''],
  ['Model S', 'Plaid', 2023, 27000, 8950, '화이트', '블랙', '사륜(AWD)', ['drive', 'premium'], ''],
];
const CATS = ['외관 전면', '외관 측면', '실내', '외관 후면', '디스플레이', '글라스 루프', '차량 상태 및 흠집'];
for (let i = 0; i < CARS.length; i++) {
  const [model, trim, year, km, price, ext, int, drive, purposes, note] = CARS[i], id = `showcar0000${i}`, n = i ? 1 : CATS.length + 1;
  for (let k = 0; k < n; k++) { const cat = CATS[k] || '기타', [w, h] = await photo(`vehicles/${id}/p${k}`, i * 55 + k * 18, `${i}-${k} ${cat}`, k === 7 ? [3, 4] : [4, 3]); await put(`vehicles/${id}/vehicleMedia/p${k}`, { order: k, category: cat, actual: true, checked: true, w, h }); }
  await put(`vehicles/${id}`, { stockNo: `T-${i}`, isTest: false, stage: 'complete', make: 'Tesla', model, trim, year, km, price, fuel: '전기', drive, status: i === 3 ? 'contract' : 'available', published: true, arrival: i < 2, deletedAt: null, rev: 1, cover: { mid: 'p0', actual: true }, photoCount: n, photosChecked: true, extColor: ext, intColor: int, purposes, dealerNote: note, related: i ? [] : ['showcar00005'],
    intro: i ? '' : '시험용 소개 문구입니다.', videoUrl: i ? '' : 'https://youtu.be/aaaaaaaaaaa', videoTitle: i ? '' : '시험용 영상 제목', videoKind: 'car', fees: i ? [] : [{ name: '매도비', amount: 44 }],
    ...(i === 4 ? { showDrop: true, priceWas: 4590, priceDropAt: new Date() } : {}), createdAt: new Date(Date.now() - (i === 1 ? 45 : i) * 864e5), updatedAt: new Date(), statusAt: new Date(),
    condition: { accident: H(i ? 'unknown' : 'none'), frame: H(i ? 'unknown' : 'none'), flood: H(i ? 'unknown' : 'none'), total: H(), insurance: H(i ? 'unknown' : 'yes', i ? '' : '앞 범퍼 교환 1회'), usage: H(), flaws: i ? '' : '운전석 문에 작은 흠집이 있습니다.', options: i ? '' : '프리미엄 오디오, 열선 시트, 견인고리', maintenance: i ? '' : '와이퍼 교체' },
    ev: { soh: i ? null : 95, sohDate: '2026-11-20', sohMethod: '진단기 측정' }, tesla: { hw: i ? 'unknown' : 'HW3', ap: i ? 'unknown' : 'basic' }, legal: { showPlate: true, plate: '12가3456', lien: 'none', presentationNo: '1', inspectionNo: '1', inspectionUrl: '', saleType: 'direct' } });
  await put(`vehicles/${id}/private/data`, { plate: '12가3456', memo: '비밀메모-9999' });
}
await put('featuredVehicles/showcar00002', { order: 0, title: '추천', copy: '', visible: true, active: true });
await G.close();

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const mobile = async (w = 390, h = 844, ua = IOS) => { const c = await br.createBrowserContext(), p = await c.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 3, isMobile: true, hasTouch: true }); await p.setUserAgent(ua); watch(p, '고객'); return p; };
const go = async (p, u) => { await p.goto(BASE + u, { waitUntil: 'networkidle0' }); await wait(300); };
const body = p => p.evaluate(() => document.body.innerText);
const txt = (p, s) => p.$eval(s, e => e.textContent.trim()).catch(() => null);
const cnt = (p, s) => p.$$eval(s, e => e.length);
const shot = (p, n, full) => p.screenshot({ path: path.join(OUT, n + '.png'), fullPage: !!full });
const click = async (p, s) => { await p.$eval(s, e => e.click()); await wait(250); };

console.log('\n[판매 차량 목록]');
let C = await mobile(); await go(C, '/cars/'); await shot(C, 's1-list'); await shot(C, 's1-list-full', true);
ck('구매 가능 대수와 계약 진행을 구분', /판매 중 5대, 계약 진행 1대/.test(await txt(C, '#cnt')), await txt(C, '#cnt'));
ck('한 줄에 한 대, 사진이 화면 너비', await C.$$eval('.car__img', a => a.every(e => Math.round(e.getBoundingClientRect().width) === 390)));
ck('카드: 이름, 등급, 연식·주행거리·색상, 가격, 추천 문구', /Model Y\s*Long Range AWD/.test(await txt(C, '.car')) && /2023년식 · 32,400km · 화이트/.test(await txt(C, '.car')) && /3,490만원/.test(await txt(C, '.car')) && /가족과 함께/.test(await txt(C, '.car__note')));
ck('추천 문구가 없으면 만들지 않음', await cnt(C, '.car__note') === 2);
const tags = id => C.$$eval(`[data-car=${id}] .car__tags span`, e => e.map(x => x.textContent).join());
ck('신규 입고는 등록 30일 이내만', await tags('showcar00000') === '신규 입고' && await tags('showcar00001') === '');
ck('가격 인하, 추천, 계약 진행 표시', await tags('showcar00004') === '가격 인하' && await tags('showcar00002') === '추천 차량' && await tags('showcar00003') === '계약 진행');
ck('모델 선택: 기본 4종', await C.$$eval('#models button', b => b.map(x => x.textContent).join()) === '전체,Model 3,Model Y,Model S,Model X');
await click(C, '[data-model="Model Y"]'); ck('모델 선택', await cnt(C, '.car') === 3 && /model=Model/.test(C.url())); await click(C, '[data-model=""]');
const order = async v => { await C.select('#sort', v); await wait(250); return C.$$eval('.car', e => e.map(x => x.dataset.car.slice(-1)).join('')); };
ck('정렬 6가지(계약 진행은 뒤로)', await order('low') === '102453' && await order('high') === '542013' && await order('km') === '425013' && (await order('year')).startsWith('24') && await order('pick') === '204513' && await order('new') === '024513', [await order('low'), await order('high'), await order('km'), await order('year'), await order('pick'), await order('new')]);

console.log('\n[구매 목적과 상세 필터]');
ck('태그가 있는 구매 목적만 표시', await C.$$eval('.purp button', b => b.map(x => x.textContent).join()) === '나의 첫 테슬라2,출퇴근용1,가족과 함께1,장거리 주행2,운전의 즐거움2,프리미엄 라이프1', await C.$$eval('.purp button', b => b.map(x => x.textContent)));
await click(C, '[data-purpose=long]'); ck('구매 목적 조회', await cnt(C, '.car') === 2 && /먼 길/.test(await txt(C, '.purp__d'))); await shot(C, 's2-purpose'); await click(C, '[data-purpose=long]');
await click(C, '#fopen'); await wait(350); ck('필터가 아래에서 열림', await C.$eval('.fs', d => d.open && Math.abs(d.getBoundingClientRect().bottom - innerHeight) < 2)); await shot(C, 's2-filter');
ck('필터 항목', await C.$$eval('.fs h3', h => h.map(x => x.textContent).join()) === '차량 모델,세부 등급,판매 가격,연식,주행거리,구매 목적,외장 색상,내장 색상,구동 방식,확인된 주요 옵션,판매 상태', await C.$$eval('.fs h3', h => h.map(x => x.textContent)));
await click(C, '.fs [data-k=drive][data-v="사륜(AWD)"]'); ck('결과 수 실시간 계산', /차량 4대 보기/.test(await txt(C, '.fs [data-go]')), await txt(C, '.fs [data-go]')); ck('적용 전에는 목록 유지', await cnt(C, '.car') === 6);
await C.select('.fs [data-s=hi]', '4500'); await wait(250); ck('가격 조건 함께 계산', /차량 3대 보기/.test(await txt(C, '.fs [data-go]')), await txt(C, '.fs [data-go]'));
await click(C, '.fs [data-k=status][data-v=available]'); await click(C, '.fs [data-go]'); await wait(300); ck('필터 적용과 조건 표시', await cnt(C, '.car') === 2 && await cnt(C, '#act button') === 3 && await txt(C, '#fopen b') === '3'); await shot(C, 's2-applied');
await C.reload({ waitUntil: 'networkidle0' }); await wait(300); ck('새로고침해도 조건 유지', await cnt(C, '.car') === 2);
await click(C, '[data-clear=price]'); ck('조건 개별 해제', await cnt(C, '.car') === 3); await click(C, '#fopen'); await wait(300); await click(C, '.fs [data-init]'); ck('초기화', /차량 6대 보기/.test(await txt(C, '.fs [data-go]'))); await click(C, '.fs [data-go]'); await wait(300);
await click(C, '#fopen'); await click(C, '.fs [data-k=opt][data-v=HW3]'); ck('확인된 옵션 필터', /차량 1대 보기/.test(await txt(C, '.fs [data-go]'))); await C.keyboard.press('Escape'); await wait(400); ck('닫으면 적용하지 않음', !(await C.$('.fs')) && await cnt(C, '.car') === 6);
await go(C, '/cars/?price=0-4000&model=Model%203'); ck('HOME 검색 주소 호환', await cnt(C, '.car') === 1);

console.log('\n[목록과 상세 이동]');
await go(C, '/cars/'); await C.evaluate(() => scrollTo({ top: 1400, behavior: 'instant' })); await wait(200);
const y0 = await C.evaluate(() => scrollY); await C.$eval('[data-car=showcar00004] [data-wish]', e => e.click()); await wait(200); ck('관심 버튼은 상세로 이동하지 않음', /cars\/$/.test(C.url()));
await Promise.all([C.waitForNavigation({ waitUntil: 'networkidle0' }), C.$eval('[data-car=showcar00004] .car__link', e => e.click())]); await wait(400); ck('카드를 누르면 상세로 이동', /id=showcar00004/.test(C.url())); ck('상세에서도 관심 유지', await C.$eval('#wish', e => e.getAttribute('aria-pressed')) === 'true');
await Promise.all([C.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), C.$eval('#back', e => e.click())]); await wait(700); ck('뒤로 가기: 목록의 같은 위치', /cars\//.test(C.url()) && Math.abs(await C.evaluate(() => scrollY) - y0) < 4, [C.url(), y0, await C.evaluate(() => scrollY)]);
await go(C, '/cars/?model=Model%20Y'); await Promise.all([C.waitForNavigation({ waitUntil: 'networkidle0' }), C.$eval('.car__link', e => e.click())]); await Promise.all([C.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), C.$eval('#back', e => e.click())]); await wait(500); ck('뒤로 가기: 조건 유지', await cnt(C, '.car') === 3);
let D = await mobile(); await go(D, '/car/?id=showcar00000'); await Promise.all([D.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), D.$eval('#back', e => e.click())]); await wait(300); ck('공유 링크로 바로 왔으면 판매 차량으로', /\/cars\/$/.test(D.url()), D.url());

console.log('\n[차량 상세]');
await go(D, '/car/?id=showcar00000'); await shot(D, 's3-car'); await shot(D, 's3-car-full', true);
ck('상단은 뒤로, 로고, 관심, 공유만', await D.$$eval('.top button,.top a', e => e.map(x => x.id || 'logo').join()) === 'back,logo,wish,share');
const pos = s => D.$eval(s, e => e.getBoundingClientRect().top + scrollY); const ys = []; for (const s of ['.name', '.gal', '.stats', '.price', '.why', '.cks', '.explore', '.vid__box', '.folds', '.sec--dealer', '.rels']) ys.push(await pos(s)); ck('콘텐츠 순서', ys.every((y, i) => !i || y > ys[i - 1]), ys);
ck('핵심 수치: 연식, 주행거리, 배터리', await D.$$eval('.stats div', e => e.map(x => x.innerText.replace(/\s+/g, ' ')).join('|')) === '2023 연식|32,400km 주행거리|95% 배터리 SOH', await D.$$eval('.stats div', e => e.map(x => x.innerText)));
ck('첫 화면에 사진과 가격', await D.evaluate(() => document.querySelector('.price').getBoundingClientRect().bottom < document.querySelector('.bar').getBoundingClientRect().top));
let t = await body(D); ck('사고·보험·흠집은 접지 않고 노출', /보험 이력\s*있음\s*앞 범퍼 교환/.test(t) && /작은 흠집/.test(t) && /매도비 44만원/.test(t) && /용도 이력\s*미확인/.test(t));
ck('추천 이유와 딜러', /이 차량을 추천하는 이유/.test(t) && /넉넉한 실내/.test(t) && /테스트 딜러/.test(t) && !/비밀메모/.test(await D.content()));
ck('세부 정보는 접힘', await D.$$eval('.fold', e => e.length === 5 && e.every(x => !x.open))); await D.$$eval('.fold summary', e => e.forEach(x => x.click())); await wait(400); ck('펼치면 표시', /진단기 측정/.test(await body(D)) && /HW3/.test(await body(D)) && /12가3456/.test(await body(D)));

console.log('\n[갤러리]');
ck('등록된 분류만 표시', await D.$$eval('.gal__cats button', b => b.map(x => x.textContent).join()) === '외관,실내,디스플레이,글라스 루프,차량 상태 및 흠집'); ck('세로 사진은 자르지 않음', await D.$eval('.gal__item:nth-child(8)', e => e.classList.contains('is-tall')));
await D.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
{ const c = await D.createCDPSession(), T = (t, p) => c.send('Input.dispatchTouchEvent', { type: t, touchPoints: p }); await T('touchStart', [{ x: 330, y: 330 }]); for (let i = 1; i <= 10; i++) { await T('touchMove', [{ x: 330 - i * 28, y: 330 }]); await wait(16); } await T('touchEnd', []); await wait(900); ck('손가락으로 좌우 넘기기', await txt(D, '.gal__count b') === '2', await txt(D, '.gal__count b')); }
await click(D, '[data-g=실내]'); await wait(900); ck('분류를 누르면 해당 사진으로', await txt(D, '.gal__count b') === '3' && await D.$eval('[data-g=실내]', e => e.getAttribute('aria-pressed')) === 'true', await txt(D, '.gal__count b'));
await click(D, '[data-g=외관]'); await wait(900); await click(D, '[data-g=외관]'); await wait(900); await click(D, '[data-g=외관]'); await wait(900); ck('같은 분류를 다시 누르면 다음 사진', await txt(D, '.gal__count b') === '4', await txt(D, '.gal__count b'));
const yv = await D.evaluate(() => { document.querySelector('.explore__g button:nth-child(2)').scrollIntoView({ block: 'center', behavior: 'instant' }); return scrollY; }); await wait(400); await shot(D, 's4-explore'); await click(D, '.explore__g button:nth-child(2)'); await wait(700); ck('살펴보기에서 전체 화면', /^3/.test(await txt(D, '.viewer__top b'))); await shot(D, 's4-viewer');
await click(D, '.viewer [data-g=디스플레이]'); await wait(300); ck('전체 화면에서 분류 이동', /^5/.test(await txt(D, '.viewer__top b')));
await click(D, '.viewer [data-x]'); await wait(500); ck('닫으면 원래 위치', !(await D.$('.viewer')) && Math.abs(await D.evaluate(() => scrollY) - yv) < 4);

console.log('\n[영상, 관련 차량, 상담]');
ck('누르기 전에는 재생기 없음', !(await D.$('.vid__box iframe'))); await click(D, '[data-play]'); ck('누르면 화면 안에서 재생', /youtube-nocookie\.com\/embed\/aaaaaaaaaaa/.test(await D.$eval('.vid__box iframe', f => f.src)) && /유튜브에서 보기/.test(await body(D)));
ck('관련 차량: 지정 차량 먼저, 자신과 계약 진행 제외', await D.$$eval('.rel', e => e.map(x => x.dataset.car.slice(-1)).join('')) === '5214' || (await D.$$eval('.rel', e => e.map(x => x.dataset.car.slice(-1)).join(''))).startsWith('5') && !/[03]/.test(await D.$$eval('.rel', e => e.map(x => x.dataset.car.slice(-1)).join(''))), await D.$$eval('.rel', e => e.map(x => x.dataset.car.slice(-1)).join('')));
ck('하단: 가격, 카카오톡, 실차 확인 문의', /3,490만원\s*카카오톡 상담\s*실차 확인 문의/.test(await D.$eval('.bar', e => e.innerText)), await D.$eval('.bar', e => e.innerText)); ck('카카오톡 연결', await D.$eval('.sheet .quick a', a => a.href) === 'https://pf.kakao.com/_test');
await click(D, '[data-cta]'); await wait(350); ck('실차 확인: 전화·카카오톡', await D.$eval('.sheet', s => s.open && !!s.querySelector('a[href="tel:01000000000"]') && !!s.querySelector('a[href^="https://pf.kakao"]')) && !/예약이 완료/.test(await body(D))); await shot(D, 's5-sheet'); await click(D, '.sheet [data-close]');
await go(D, '/car/?id=showcar00002'); ck('영상과 추천 이유가 없으면 영역도 없음', !(await D.$('.vid')) && !(await D.$('.why')) && !(await D.$('.explore')) && !(await D.$('.gal__cats'))); ck('확인 안 된 배터리는 수치로 쓰지 않음', !/SOH/.test(await txt(D, '.stats')) && /배터리 건강도\s*미확인/.test(await body(D))); await shot(D, 's3-car-min');
await go(D, '/car/?id=showcar00003'); ck('계약 진행 안내', /바로 구매할 수 없으며/.test(await body(D)) && /대기 문의/.test(await txt(D, '.bar'))); await shot(D, 's3-wait');
await go(D, '/car/?id=showcar00004'); ck('가격 인하 근거 표시', /4,590만원/.test(await txt(D, '.price')) && /가격을 내렸습니다/.test(await body(D)));
await go(D, '/?calc=3490#finance'); ck('할부 계산에 가격 연결', await D.$eval('#finForm', f => f.price.value) === '3490');

console.log('\n[예외 상황]');
await put('vehicles/showcar00001', { ...{ stockNo: 'T-1', isTest: false, stage: 'complete', make: 'Tesla', model: 'Model 3', trim: 'RWD', year: 2022, km: 61000, price: 2990, fuel: '전기', status: 'sold', published: true, rev: 2, cover: { mid: 'p0', actual: true }, createdAt: new Date() } });
await go(D, '/car/?id=showcar00001'); ck('판매 완료: 안내와 구매 가능한 차량', /판매가 완료된 차량/.test(await body(D)) && await cnt(D, '.rel') > 0 && !(await D.$('.bar')) && !!(await D.$('a[href*="type=want"]'))); await shot(D, 's6-sold');
await go(D, '/cars/'); ck('판매 완료 차량은 목록에서 제외', await cnt(D, '.car') === 5);
await go(D, '/car/?id=nonexist0000'); ck('없는 차량', /차량을 볼 수 없습니다/.test(await body(D)) && !!(await D.$('a[href="../cars/"]')));
{ const n = errs.length, p = await mobile(); await p.setRequestInterception(true); p.on('request', r => r.url().startsWith(FS) ? r.abort() : r.continue()); await p.goto(BASE + '/car/?id=showcar00000'); await wait(2500); ck('불러오지 못하면 다시 시도', /다시 시도/.test(await body(p)), (await body(p)).slice(0, 200)); await p.browserContext().close(); errs.length = n; }
{ const p = await mobile(); await p.evaluateOnNewDocument(() => sessionStorage.setItem('car-pic', JSON.stringify({ id: 'showcar00005', src: location.origin + '/wrong.jpg' }))); await p.goto(BASE + '/car/?id=showcar00000', { waitUntil: 'networkidle0' }); ck('다른 차량의 사진을 이어 쓰지 않음', !/wrong/.test(await p.content())); await p.browserContext().close(); }

console.log('\n[화면 너비와 접속 환경]');
for (const w of [360, 390, 430]) for (const u of ['/cars/', '/car/?id=showcar00000', '/car/?id=showcar00005']) {
  const p = await mobile(w, 780); await go(p, u);
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, small: [...document.querySelectorAll('a,button,select,summary')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.height < 44 && e.checkVisibility() && !e.closest('.foot,h2,.rows,.nav') && !e.classList.contains('skip'); }).map(e => e.outerHTML.slice(0, 70) + e.getBoundingClientRect().height) }));
  ck(`${w}px ${u} 가로 넘침 없음`, m.sw <= w, m); ck(`${w}px ${u} 누르기 쉬운 크기(44px)`, !m.small.length, m.small);
  if (/id=/.test(u)) { await p.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' })); await wait(500); const r = await p.evaluate(() => { const B = document.querySelector('.bar'), k = [...B.querySelectorAll('b,.btn,small')]; return { cover: document.querySelector('.rels').getBoundingClientRect().bottom <= B.getBoundingClientRect().top + 1, over: k.some((e, i) => k.some((f, j) => i < j && e.getBoundingClientRect().right > f.getBoundingClientRect().left + 1 && e.getBoundingClientRect().left < f.getBoundingClientRect().right - 1 && e.tagName !== 'SMALL' && f.tagName !== 'SMALL')), right: Math.max(...k.map(e => e.getBoundingClientRect().right)), h: B.offsetHeight }; }); ck(`${w}px 하단 영역이 본문을 가리지 않음, 겹침 없음`, r.cover && !r.over && r.right <= w, r); await shot(p, `s7-bar-${w}${u.slice(-1)}`); }
  await p.browserContext().close();
}
for (const [n, ua] of [['카카오톡 인앱(iOS)', IOS.replace(/Version.*/, 'Mobile/15E148 KAKAOTALK 11.0.0')], ['카카오톡 인앱(Android)', 'Mozilla/5.0 (Linux; Android 15; SM-S921N Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36;KAKAOTALK 2611000'], ['Android Chrome', 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36']]) {
  const p = await mobile(390, 700, ua); await p.evaluateOnNewDocument(() => { delete Navigator.prototype.share; }); await go(p, '/car/?id=showcar00000'); ck(`${n} UA 상세`, /3,490/.test(await body(p)) && await p.$eval('.gal__item img', i => i.naturalWidth > 0)); await click(p, '#share'); await wait(400); ck(`${n} 공유는 링크 복사로 대체`, /복사/.test(await txt(p, '#toast'))); await p.browserContext().close();
}
{ const p = await br.newPage(); watch(p, 'PC'); await p.setViewport({ width: 1440, height: 900 }); await go(p, '/cars/'); await shot(p, 's8-pc-list'); ck('PC 목록은 3열', await p.$eval('.cars', e => getComputedStyle(e).gridTemplateColumns.split(' ').length) === 3); await go(p, '/car/?id=showcar00000'); await shot(p, 's8-pc-car'); await shot(p, 's8-pc-car-full', true); await p.focus('.gal__track'); await p.keyboard.press('ArrowRight'); await wait(900); ck('PC 키보드로 사진 이동', await txt(p, '.gal__count b') === '2'); await p.evaluate(() => scrollTo({ top: 1400, behavior: 'instant' })); await wait(200); ck('PC 정보 영역 고정', await p.$eval('.info', e => e.getBoundingClientRect().top) >= 0); await p.close(); }

console.log('\n[관리자 연동]');
const A = await br.newPage(); await A.setViewport({ width: 1500, height: 950 }); watch(A, '관리자'); await A.goto(BASE + '/admin/', { waitUntil: 'networkidle0' });
await A.waitForSelector('#lf'); await A.$eval('#lf', f => { f.email.value = 'admin@partners.test'; f.pw.value = 'test-pass-1'; f.requestSubmit(); }); await wait(2500);
const ahash = async h => { await A.evaluate(x => { location.hash = x; }, h); await wait(300); await A.waitForSelector('.page .view', { timeout: 12000 }); await wait(700); };
const fill = (k, v) => A.$eval(`[data-k="${k}"]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const saved = async () => { await click(A, '#save'); for (let i = 0; i < 40; i++) { if (/저장했습니다/.test(await txt(A, '#toast') || '')) return true; await wait(200); } return txt(A, '#toast'); };
await ahash('#/vehicles/showcar00002'); await A.click('#t-sale'); await wait(600); await fill('dealerNote', '관리자에서 쓴 추천 이유'); await click(A, '[data-purpose=premium]'); await A.select('#reladd', 'showcar00004'); await wait(300); await shot(A, 's9-admin-sale');
await A.click('#t-photo'); await fill('videoUrl', 'https://www.youtube.com/shorts/bbbbbbbbbbb'); await fill('videoTitle', '모델 소개'); await fill('videoKind', 'model'); await shot(A, 's9-admin-photo');
{ const PV = await (async () => { const t = new Promise(r => A.once('popup', r)); await A.click('#pvbtn'); return t; })(); await wait(4500); const fr = PV.frames().find(f => f.url().includes('preview=1')); ck('미리보기에 실제 상세 컴포넌트', !!fr && /관리자에서 쓴 추천 이유/.test(await fr.evaluate(() => document.body.innerText)) && await fr.$$eval('.rel', e => e[0]?.dataset.car) === 'showcar00004'); await PV.close(); await A.bringToFront(); }
await A.click('#t-basic'); await fill('price', '3790'); ck('저장', await saved() === true, await txt(A, '#toast')); await wait(500); await A.click('#t-sale'); ck('가격을 내리면 표시 여부를 고를 수 있음(기본 꺼짐)', /3,890 → 3,790만원/.test(await txt(A, '#dropBox')) && !(await A.$eval('[data-k=showDrop]', e => e.checked)), await txt(A, '#dropBox'));
D = await mobile(); await go(D, '/car/?id=showcar00002'); t = await body(D); ck('고객 화면 반영: 가격, 추천 이유, 관련 차량', /3,790/.test(t) && !/3,890/.test(t) && /관리자에서 쓴 추천 이유/.test(t) && await D.$$eval('.rel', e => e[0].dataset.car) === 'showcar00004'); ck('모델 소개 영상임을 구분하고 세로 비율', /이 차량을 촬영한 것이 아닙니다/.test(t) && !!(await D.$('.vid__box--tall')));
await A.$eval('label:has([data-k=showDrop])', e => e.click()); await wait(200); ck('인하 표시 켜고 저장', await saved() === true); await wait(400); await go(D, '/cars/?purpose=premium'); ck('목적 태그와 인하 표시 반영', await cnt(D, '.car') === 2 && /가격 인하/.test(await txt(D, '[data-car=showcar00002]')));
await go(D, '/'); ck('HOME 카드는 기존 그대로', await cnt(D, '#cards .card') === 5 && !(await D.$('.car'))); await shot(D, 's10-home');

ck('자바스크립트 오류 없음', !errs.length, errs);
console.log(`\n통과 ${pass}, 실패 ${fail}`);
await br.close(); process.exit(fail ? 1 : 0);
