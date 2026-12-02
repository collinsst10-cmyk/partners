// HOME 장면 전환 테스트. 어떤 데이터에서도 동작한다. 실행: BASE=주소 node e2e-scenes.mjs
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://localhost:5520', EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const wait = ms => new Promise(r => setTimeout(r, ms)), errs = [];
const br = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--no-first-run'] });
const open = async (w, h, m, o = {}) => { const c = await br.createBrowserContext(), p = await c.newPage(); await p.setViewport({ width: w, height: h, isMobile: !!m, hasTouch: !!m, deviceScaleFactor: 1 }); if (o.reduce) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + (o.path || '/'), { waitUntil: 'networkidle2' }); await wait(2000); return p; };
const st = p => p.evaluate(() => { const S = [...document.querySelectorAll('.sc')], c = S.findIndex(e => { const r = e.getBoundingClientRect(); return r.top <= innerHeight / 2 && r.bottom > innerHeight / 2; }); const m = [...document.querySelectorAll('.msg')].filter(e => getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > .05); return { n: S.length, c, top: Math.round(S[c]?.getBoundingClientRect().top ?? 9999), y: scrollY, max: document.documentElement.scrollHeight - innerHeight, msgs: m.map(e => e.innerText.replace(/\s+/g, ' ')), op: m.map(e => +getComputedStyle(e).opacity), sw: document.documentElement.scrollWidth, rig: document.querySelector('#heroRig').getBoundingClientRect().width }; });

console.log('\n[PC: 휠 한 번에 한 장면]');
{
  const p = await open(1440, 900), a = await st(p); await p.mouse.move(700, 480); ck('첫 장면은 HOME', a.c === 0 && a.y === 0 && /YOUR|두 번째/.test(a.msgs.join()), a);
  let ok = true, seen = []; for (let i = 1; i < a.n; i++) { await p.mouse.wheel({ deltaY: 100 }); await wait(450); if (i === 1) { const mid = await st(p); ck('전환 중 차량과 메시지가 이어서 변함', mid.y > 0 && mid.y < 900 && mid.rig !== a.rig, mid); } await wait(1700); const s = await st(p); seen.push(s.msgs.join('|')); if (s.c !== i || Math.abs(s.top) > 3 || s.msgs.length !== 1 || s.op[0] < .99 || s.sw > 1440) { ok = false; console.log(i, s); } }
  ck(`휠 ${a.n - 1}번으로 마지막 장면까지 차례로`, ok); ck('장면마다 다른 메시지 하나', new Set(seen).size === seen.length, seen);
  await p.mouse.wheel({ deltaY: 100 }); await wait(1800); ck('마지막 다음은 하단 정보', Math.abs((await st(p)).max - (await st(p)).y) < 4, await st(p));
  for (let i = 0; i < 2; i++) { await p.mouse.wheel({ deltaY: -100 }); await wait(2100); } ck('위로 되돌아감', (await st(p)).c === a.n - 2, await st(p));
  await p.keyboard.press('PageUp'); await wait(2000); ck('키보드 이동', (await st(p)).c === a.n - 3, await st(p));
  await p.click('.dots button'); await wait(2000); ck('위치 표시를 누르면 바로 이동', (await st(p)).y === 0);
  for (let i = 0; i < 8; i++) { await p.mouse.wheel({ deltaY: 40 }); await wait(25); } await wait(2300); ck('트랙패드 연속 입력도 한 장면만', (await st(p)).c === 1, await st(p));
  await p.evaluate(() => scrollTo({ top: 1250, behavior: 'instant' })); await wait(2000); ck('장면 사이에 멈추면 맞춰짐', Math.abs((await st(p)).top) < 4, await st(p));
  await p.evaluate(() => document.querySelector('[data-calc]')?.click()); await wait(1800); if (await p.$('[data-calc]')) ck('할부 계산 버튼이 할부 장면으로', Math.abs(await p.$eval('#finance', e => e.getBoundingClientRect().top)) < 6, await st(p));
  await p.setViewport({ width: 1100, height: 760 }); await wait(1200); const r = await st(p); ck('창 크기 변경 뒤에도 정상', r.sw <= 1100 && r.msgs.length <= 1, r); await p.browserContext().close();
}
console.log('\n[스마트폰: 밀기 한 번에 다음 장면]');
for (const [w, h] of [[390, 664], [360, 560], [430, 800]]) {
  const p = await open(w, h, 1), cdp = await p.createCDPSession(); const swipe = async dy => { const x = w / 2, y0 = dy > 0 ? h * .72 : h * .3; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 - dy * i / 8 }] }); await wait(14); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(2400); };
  const a = await st(p); ck(`${w}x${h} 처음에 HOME`, a.y === 0 && a.c === 0, a); const seen = [0]; let over = false;
  for (let i = 0; i < a.n * 2 + 3; i++) { await swipe(h * .3); const s = await st(p); if (s.c >= 0 && s.c !== seen.at(-1)) seen.push(s.c); if (s.sw > w) over = true; if (s.y >= s.max - 3) break; }
  ck(`${w}x${h} 건너뛰지 않고 끝까지`, seen.join() === [...Array(a.n).keys()].join() && !over, { seen, n: a.n, now: await st(p) });
  for (let i = 0; i < 5; i++) await swipe(-h * .35); ck(`${w}x${h} 위로 되돌아감`, (await st(p)).c < a.n - 1, await st(p)); await p.browserContext().close();
}
{ const p = await open(390, 664, 1), cdp = await p.createCDPSession(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 480 }] }); for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y: 480 - i * 14 }] }); await wait(60); } await wait(250); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(1800); const s = await st(p); ck('천천히 끌어도 다음 장면', s.c === 1 && Math.abs(s.top) < 4, s); await p.browserContext().close(); }
console.log('\n[첫 화면: 글자와 차량이 겹치지 않음]');
{ const over = [], gap = p => p.evaluate(() => { const b = document.querySelector('.hero__body').getBoundingClientRect(), e = document.querySelector('#heroSub').getBoundingClientRect(), c = document.querySelector('.hero__cta').getBoundingClientRect(); return { gap: Math.round(b.top + b.height * .015 - e.bottom), w: Math.round(b.width), cta: c.bottom <= innerHeight + 1 }; });
  for (const [w, h, m] of [[1280, 620], [1366, 657], [1440, 900], [1536, 730], [1707, 830], [1920, 957], [1920, 1080], [2560, 1300], [1100, 1300], [1024, 768], [768, 1024, 1], [360, 560, 1], [375, 667, 1], [390, 664, 1], [412, 800, 1], [430, 932, 1]]) { const p = await open(w, h, m), a = await gap(p); if (a.gap < 6 || !a.cta || (a.gap > 60 && a.w < (w > 980 ? w * .65 : w))) over.push([w, h, a]); await p.evaluate(() => { document.documentElement.classList.remove('scenes'); document.querySelector('#heroTitle').textContent = '아주 긴 제목을 넣어도 차량이 글자를 덮지 않아야 합니다 두 줄'; document.querySelector('#heroSub').textContent = '보조 문구도 길게 넣어서 두 줄이 되는 상황을 확인합니다 그래도 보여야 합니다'; }); await wait(500); const b = await gap(p); if (b.gap < 6) over.push([w, h, '긴 문구', b]); await p.browserContext().close(); }
  ck('16개 화면 크기와 긴 문구', !over.length, over); }
console.log('\n[예외]');
{ const p = await open(390, 664, 1, { reduce: true }); ck('모션 감소 설정이면 일반 화면', await p.evaluate(() => !document.documentElement.classList.contains('scenes') && [...document.querySelectorAll('#secs h2')].every(h => getComputedStyle(h).opacity === '1'))); await p.browserContext().close(); }
{ const p = await open(740, 360, 1); ck('눕힌 화면이면 일반 화면', await p.evaluate(() => !document.documentElement.classList.contains('scenes'))); await p.setViewport({ width: 390, height: 700, isMobile: true, hasTouch: true }); await wait(1200); ck('다시 세우면 오류 없음', (await st(p)).sw <= 390); await p.browserContext().close(); }
{ const p = await open(390, 664, 1, { path: '/#find' }); ck('주소의 영역으로 바로 이동', Math.abs(await p.$eval('#find', e => e.getBoundingClientRect().top)) < 6, await st(p)); await p.browserContext().close(); }
ck('브라우저 오류 없음', !errs.length, errs);
console.log(`\n통과 ${pass}, 실패 ${fail}`); await br.close(); process.exit(fail ? 1 : 0);
