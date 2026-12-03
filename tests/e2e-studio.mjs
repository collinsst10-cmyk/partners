// PHOTO STUDIO 통합 테스트(스타일 저장·기본 지정·신규 자동 적용·한 번 클릭 적용·마우스 미리보기·스타일 비교·일괄·자동 편집·개별·보정값 복사·결과 보기·가리기·회전·되돌리기·원본 복원·실패 재시도·저장·화면 크기·20장 이상·모바일).
// 에뮬레이터의 테스트 데이터를 초기화한다. 실행: tests/README.md. 사이트는 이 스크립트가 직접 띄운다(SITE, 포트 FS AU ST).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
const SITE = path.resolve(process.env.SITE || '..'), OUT = path.resolve(process.env.OUT || '.'), FS = process.env.FS || 8080, AU = process.env.AU || 9099, ST = process.env.ST || 9199, PORT = +(process.env.PORT || 5547);
const BROWSER = process.env.BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe', BASE = `http://localhost:${PORT}`;
const DOCS = `http://127.0.0.1:${FS}/v1/projects/demo-partners/databases/(default)/documents`, OWN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
http.createServer((q, r) => { let p = path.join(SITE, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } let b = d; if (p.endsWith('.js')) b = d.toString().replace(/'127\.0\.0\.1', 8080/g, `'127.0.0.1', ${FS}`).replace(/127\.0\.0\.1:9099/g, `127.0.0.1:${AU}`).replace(/'127\.0\.0\.1', 9199/g, `'127.0.0.1', ${ST}`).replace(/127\.0\.0\.1:9199/g, `127.0.0.1:${ST}`); r.writeHead(200, { 'Content-Type': (T[path.extname(p)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' }); r.end(b); }); }).listen(PORT, '127.0.0.1');

let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x).slice(0, 400)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: v } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } } : { stringValue: v };
const put = (p, d) => fetch(`${DOCS}/${p}`, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: val(d).mapValue.fields }) });
const plain = v => 'mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain) : 'integerValue' in v ? +v.integerValue : Object.values(v)[0];
const doc = async (p, h = OWN) => { const r = await fetch(`${DOCS}/${p}`, { headers: h }); return r.ok ? plain({ mapValue: await r.json() }) : { status: r.status }; };
const stFile = async p => (await fetch(`http://127.0.0.1:${ST}/v0/b/demo-partners.appspot.com/o/${encodeURIComponent(p)}?alt=media`, { headers: { Authorization: 'Bearer owner' } })).status;

await fetch(`http://127.0.0.1:${FS}/emulator/v1/projects/demo-partners/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`http://127.0.0.1:${AU}/emulator/v1/projects/demo-partners/accounts`, { method: 'DELETE' });
const su = await (await fetch(`http://127.0.0.1:${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@partners.test', password: 'test-pass-1', returnSecureToken: true }) })).json();
await put(`users/${su.localId}`, { role: 'admin', active: true, name: '테스트' });

const br = await puppeteer.launch({ executablePath: BROWSER, headless: true, args: ['--no-first-run', '--window-size=1600,1000'] });
const errs = []; const A = await br.newPage(); await A.setViewport({ width: 1600, height: 1000 });
A.on('pageerror', e => errs.push(e.message)); A.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_FAILED|40[034]|net::|원본 사진을 불러오지/.test(m.text())) errs.push(m.text()); });
const shot = n => A.screenshot({ path: path.join(OUT, n + '.png') });
const txt = s => A.$eval(s, e => e.textContent.trim()).catch(() => null);
const toast = async re => { for (let i = 0; i < 60; i++) { const t = await txt('#toast'); if (t && re.test(t)) return true; await wait(150); } return false; };
const fire = (sel, v) => A.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
const ok = async () => { await A.waitForSelector('dialog.modal--sm [data-ok]'); await A.$$eval('dialog.modal--sm [data-ok]', b => b.at(-1).click()); await wait(250); };
const answer = async v => { await A.waitForSelector('dialog.modal--sm input[name=v]'); await A.$$eval('dialog.modal--sm input[name=v]', (i, v) => { const x = i.at(-1); x.value = v; x.form.requestSubmit(); }, v); await wait(300); };
const ready = n => A.waitForFunction(n => document.querySelectorAll('#photos .ph-i[data-id]').length === n && !document.querySelector('#save').disabled, { timeout: 90000 }, n);
const idle = () => A.waitForFunction(() => { const b = document.querySelector('.sto [data-x=save]'); return b && !b.disabled && !/보정 중/.test(document.querySelector('#sst')?.textContent || ''); }, { timeout: 90000 });
const names = () => A.$$eval('.sti', e => e.map(x => x.dataset.st));
const tip = i => A.$eval(`.sti:nth-child(${i})`, e => e.title);
const card = id => A.click(`.stg__g[open] [data-style=${id}]`);
const pv = () => txt('.sto__tag.is-pv');
const go = async i => { await A.click(`.sti:nth-child(${i}) [data-go]`); await wait(400); };
const tab = async k => { await A.click(`.sto [data-tab=${k}]`); await wait(150); };
const openStudio = async () => { await A.click('[data-studio]'); await A.waitForSelector('.sto'); await idle(); await wait(600); };
// 사진의 평균 밝기·가로 변화량(글자가 있으면 큼). r: 비율 영역
const measure = (sel, r) => A.$eval(sel, async (img, r) => { await img.decode().catch(() => {}); const c = document.createElement('canvas'), w = c.width = img.naturalWidth, h = c.height = img.naturalHeight, x = c.getContext('2d'); x.drawImage(img, 0, 0); const X = r ? Math.round(r[0] * w) : 0, Y = r ? Math.round(r[1] * h) : 0, W = r ? Math.round(r[2] * w) : w, H = r ? Math.round(r[3] * h) : h, d = x.getImageData(X, Y, W, H).data; let s = 0, g = 0; for (let i = 0; i < d.length; i += 4) { const l = .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; s += l; if ((i / 4) % W) g += Math.abs(l - (.2126 * d[i - 4] + .7152 * d[i - 3] + .0722 * d[i - 2])); } return { mean: s / (d.length / 4), grad: g / (d.length / 4), w, h }; }, r);

/* 테스트 사진(실제 차량이 아닌 시험용 그림) */
await A.goto(BASE + '/cars/'); const files = [];
const PLATE = [1000 / 2400, 1300 / 1800, 440 / 2400, 110 / 1800];
for (const [i, kind] of [[1, 'ext'], [2, 'dark'], [3, 'plate'], [4, 'blur'], [5, 'ext'], [6, 'ext']]) {
  const b = await A.evaluate(async (i, kind) => {
    const im = new Image(); im.src = '/assets/hero/hero-car-1710.webp'; await im.decode().catch(() => {}); const w = 2400, h = 1800, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.fillStyle = kind === 'dark' ? '#18191c' : ['#8fa0ae', '#7a8794', '#6b7884', '#7d8b96', '#94a3b0', '#8a96a3'][i - 1]; x.fillRect(0, 0, w, h);
    if (kind === 'blur') x.filter = 'blur(26px)'; if (kind === 'dark') x.globalAlpha = .32;
    if (im.naturalWidth) { const k = w * .9 / im.naturalWidth; x.drawImage(im, w * .05, (h - im.naturalHeight * k) / 2, w * .9, im.naturalHeight * k); }
    x.globalAlpha = 1; x.filter = 'none';
    if (kind === 'plate') { x.fillStyle = '#fff'; x.fillRect(1000, 1300, 440, 110); x.fillStyle = '#000'; x.font = '700 84px sans-serif'; x.fillText('12가 3456', 1018, 1385); }
    if (kind !== 'blur') { x.fillStyle = '#fff'; x.font = '600 90px sans-serif'; x.fillText('TEST ' + i, 60, 140); }
    return c.toDataURL('image/jpeg', .92).split(',')[1];
  }, i, kind);
  const f = path.resolve(OUT, `st${i}.jpg`); fs.writeFileSync(f, Buffer.from(b, 'base64')); files.push(f);
}

await A.goto(BASE + '/admin/#/vehicles/new'); await A.waitForSelector('#lf'); await A.$eval('#lf', f => { f.email.value = 'admin@partners.test'; f.pw.value = 'test-pass-1'; f.requestSubmit(); });
await A.waitForSelector('#t-basic', { timeout: 20000 }); await wait(400);
await fire('#model', 'Model Y'); await fire('#trim', 'Long Range AWD'); for (const [k, v] of [['year', '2023'], ['km', '21000'], ['price', '4380']]) await fire(`[data-k=${k}]`, v);
await A.click('#t-photo'); await wait(300);

console.log('\n[메뉴와 신규 사진 자동 적용]');
ck('사이드바 첫 단에 사진 편집 메뉴', await A.$$eval('#side nav > a.side__g', a => a.some(x => /사진 편집/.test(x.textContent) && /vehicles\/studio/.test(x.getAttribute('href')))));
ck('빈 사진 영역에 자동 적용 안내', /‘자연스러운’ 보정이 자동 적용/.test(await txt('#photos')));
await (await A.$('#files')).uploadFile(...files.slice(0, 4)); await ready(4);
ck('올린 사진에 기본 스타일 적용 안내', /4장을 추가하고 자연스러운 스타일을 적용/.test(await txt('#prog')), await txt('#prog'));
ck('흐린 사진에 품질 표시', /흔들림 의심/.test(await A.$$eval('.ph-i__q', e => e.map(x => x.textContent).join())), await A.$$eval('.ph-i__q', e => e.map(x => x.textContent)));
const darkSrc = await measure('#photos .ph-i:nth-child(2) img');
// 원본(같은 그림)의 밝기와 비교: 결과가 더 밝아야 한다
const origDark = await A.evaluate(async b64 => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = 240; c.height = 180; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 240, 180); const d = x.getImageData(0, 0, 240, 180).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += .2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2]; return s / (d.length / 4); }, fs.readFileSync(files[1]).toString('base64'));
ck('어두운 실내 사진은 자동으로 밝아짐(색은 그대로)', darkSrc.mean > origDark * 1.25, { after: darkSrc.mean, before: origDark });

console.log('\n[편집 화면]');
await openStudio(); await shot('studio-pc');
ck('좌측 목록·중앙 사진·우측 패널(스타일·보정·TEXT·정보)·상단 도구·하단 작업 버튼', !!(await A.$('.sto__list .sti')) && !!(await A.$('.sto__frame canvas.sto__pic')) && !!(await A.$('.sto__side .stc')) && !!(await A.$('.sto__top [data-x=undo]')) && !!(await A.$('.sto__top [data-x=cmp]')) && !!(await A.$('.sto__top [data-close]')) && (await A.$$eval('.sto__foot .btn', b => b.map(x => x.dataset.x).join())) === 'auto,applysel,applyall,grid,save' && (await A.$$eval('.sto__tabs [data-tab]', b => b.map(x => x.dataset.tab).join())) === 'style,tone,text,info');
let nm0 = await names();
ck('새 사진에 자연스러운, 어두운 실내 사진은 짝이 되는 자연스러운 실내(자동 최적화)', nm0[1] === '자연스러운 실내' && [0, 2, 3].every(i => nm0[i] === '자연스러운'), nm0);
ck('기본 제공 스타일 12종 + 원본(한글 이름)', [...new Set(await A.$$eval('.stg .stc b', e => e.map(x => x.textContent)))].sort().join() === ['원본', '자연스러운', '깔끔한', '고급스러운', '스튜디오', '선명한', '흐린 날 보정', '자연스러운 실내', '밝은 실내', '실내 디테일', '어두운 실내 보정', '야간 보정', '시네마틱'].sort().join(), await A.$$eval('.stg .stc b', e => e.map(x => x.textContent)));
ck('카드는 썸네일과 짧은 이름만(긴 설명·개별 적용 버튼 없음)', !(await A.$('.stg .stc small')) && !(await A.$('[data-s=one]')) && !(await A.$('[data-s=many]')));
ck('카드 3열', await A.$eval('.stg__g[open] .stcs', e => getComputedStyle(e).gridTemplateColumns.split(' ').length) === 3);
await wait(500);
const sig = await A.$$eval('canvas[data-sp]', cs => Object.values(Object.fromEntries(cs.filter(c => c.dataset.sp !== 'none').map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, r = 0, b = 0; for (let i = 0; i < d.length; i += 16) { s += d[i] + d[i + 1] + d[i + 2]; r += d[i]; b += d[i + 2]; } const n = d.length / 16; return [c.dataset.sp, [Math.round(s / n), Math.round((r - b) / n * 4)].join()]; }))));
ck('스타일 카드마다 지금 사진에 서로 다른 보정 결과(접힌 분류 포함)', sig.length === 12 && new Set(sig).size >= 11, sig);
ck('분류 접기·펼치기: 외관 사진은 외관만 펼침', (await A.$$eval('.stg__g', g => g.map(x => x.dataset.cat + (x.open ? '+' : '-')).join())) === 'ext+,int-,special-,promo-,mine-', await A.$$eval('.stg__g', g => g.map(x => x.dataset.cat + (x.open ? '+' : '-')).join()));
await go(2); ck('실내 사진은 실내 분류를 먼저 펼침', (await A.$$eval('.stg__g', g => g.map(x => x.dataset.cat + (x.open ? '+' : '-')).join())).startsWith('int+,ext-'));
await go(1); await A.click('.stg__g[data-cat=special] summary'); await wait(150); ck('분류를 눌러 펼침', await A.$eval('.stg__g[data-cat=special]', e => e.open));
await card('studio'); await idle(); await A.click('[data-fav=studio]'); await toast(/즐겨찾기/); ck('즐겨찾기 저장(별)', ((await doc('appSettings/photoStyles')).fav || []).includes('studio') && (await A.$$eval('.stg__g', g => g.map(x => x.dataset.cat))).includes('fav'));
await A.click('[data-menu=clean]'); await wait(150); ck('⋯ 스타일 관리 메뉴(기본·즐겨찾기·이 차량·복제)', /즐겨찾기/.test(await txt('#stm')) && /전체 기본 스타일로/.test(await txt('#stm')) && /복제/.test(await txt('#stm')) && !(await A.$eval('#stm', e => e.hidden)));
await A.keyboard.press('Escape'); await wait(100); ck('Esc로 메뉴 닫기', await A.$eval('#stm', e => e.hidden));
await tab('tone'); ck('적용된 보정 수치는 보정 탭에(밝기·노출·대비·채도·색온도·하이라이트·그림자·선명도)', /밝기.*노출.*대비.*채도.*색온도.*하이라이트.*그림자.*선명도/.test(await txt('.sto__vals'))); await tab('style');
console.log('\n[한 번 클릭 적용·마우스 미리보기·스타일 비교]');
await A.hover('.stg__g[open] [data-style=premium]'); await A.waitForSelector('.sto__tag.is-pv', { timeout: 5000 }).catch(() => {});
ck('마우스를 올리면 가운데 사진에 임시 미리보기', /미리보기: 고급스러운/.test(await pv() || ''), await pv());
ck('미리보기만으로는 적용되지 않음', (await names())[0] === '스튜디오');
await A.hover('.sto__frame'); await wait(500); ck('마우스를 떼면 원래 상태', !(await A.$('.sto__tag.is-pv')));
const t0c = Date.now(); await card('premium'); await idle(); await wait(300);
ck('스타일을 누르면 바로 적용(적용 버튼 없이)', (await names())[0] === '고급스러운' && /고급스러운/.test(await txt('.sto__cur')) && !!(await A.$('.stg [data-style=premium].is-on .stc__ok')), { names: await names(), ms: Date.now() - t0c });
await card('clean'); await idle(); ck('다른 스타일을 누르면 바꿔 끼움', (await names())[0] === '깔끔한');
await A.click('.sto__fx [data-x=duo]'); await card('premium'); await wait(900);
ck('스타일 비교: A 지금 스타일 ↔ B 고른 스타일(적용 안 됨)', /A 깔끔한/.test(await txt('.sto__split')) && /B 고급스러운/.test(await txt('.sto__split')) && (await names())[0] === '깔끔한', await txt('.sto__split')); await shot('studio-duo');
await A.click('[data-x=duoapply]'); await idle(); ck('B 적용', (await names())[0] === '고급스러운' && !(await A.$('.sto__split')));
console.log('\n[자동 편집·일괄 미리보기]');
await A.click('.sto__foot [data-x=auto]'); await A.waitForSelector('dialog.sto-bpd .sto-bp li'); await wait(1500);
ck('적용 전 결과 썸네일 미리보기', (await A.$$('dialog.sto-bpd .sto-bp li')).length === 4 && (await A.$$('dialog.sto-bpd canvas.is-on')).length >= 1 && /외관 →/.test(await txt('dialog.sto-bpd'))); await shot('studio-batch-preview');
await ok(); await idle(); nm0 = await names();
ck('자동 편집: 사진 유형별 스타일(실내는 실내 계열, 외관은 기본 스타일)', /실내/.test(nm0[1]) && nm0[0] === '자연스러운', nm0);
await A.click('[data-x=undo]'); await idle(); ck('자동 편집도 한 번에 실행 취소', (await names()).join() === '고급스러운,자연스러운 실내,자연스러운,자연스러운', await names());
console.log('\n[효과 강도·원본 보기]');
await go(1);
const mean = () => A.$eval('.sto__frame canvas.sto__pic', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { const l = d[i] * .3 + d[i + 1] * .6 + d[i + 2] * .1; s += l; s2 += l * l; } const n = d.length / 4; return Math.sqrt(s2 / n - (s / n) ** 2); });
ck('효과 강도는 스크롤 없이 위쪽에 고정', await A.$eval('.sto__fx [data-k]', e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }) && await A.$eval('.sto__fx', e => getComputedStyle(e).position) === 'sticky');
const c100 = await mean(); await fire('.sto__fx [data-k]', '0'); await wait(500); const c0 = await mean(); await fire('.sto__fx [data-k]', '60'); await idle(); await wait(400);
ck('강도 슬라이더가 중앙 사진에 바로 반영(0%는 대비가 약함)', c0 < c100, { c0, c100 });
ck('강도가 목록·상단 영역에 표시', (await names())[0] === '고급스러운 60%' && /60%/.test(await txt('.sto__cur output')), await names());
await A.click('[data-x=orig]'); await wait(500); ck('원본 보기 전환', !!(await A.$('.sto__tag')) && /원본/.test(await txt('.sto__tag')));
await A.click('[data-x=orig]'); await wait(300); ck('보정본으로 돌아옴', !(await A.$('.sto__tag')));
await card('natural'); await idle();
await A.click('.sto__done summary'); await wait(100);
ck('등록 완성도는 접어 두고 펼칠 수 있음', /완성도 \d+%/.test(await txt('#slh')) && await A.$eval('.sto__done', e => e.open) && /없음/.test(await A.$eval('.sto__miss', e => getComputedStyle(e.firstElementChild, '::after').content).catch(() => '')));
await A.click('.sto__done summary');
ck('사진 목록 아이콘: 대표 별·보정 완료 체크·품질 경고, 상세는 마우스를 올리면', !!(await A.$('.sti:nth-child(1) .is-cover')) && !!(await A.$('.sti:nth-child(1) .is-done')) && !!(await A.$('.sti:nth-child(4) .is-warn')) && /흔들림/.test(await tip(4)) && !(await A.$('.sti__m')), await tip(4));
await A.keyboard.press('ArrowRight'); await wait(300); ck('→ 다음 사진', await A.$eval('.sti:nth-child(2)', e => e.classList.contains('is-cur')));
await A.keyboard.press('ArrowLeft'); await wait(300); ck('← 이전 사진', await A.$eval('.sti:nth-child(1)', e => e.classList.contains('is-cur')));

await go(1); await tab('tone');
await fire('[data-tone=contrast]', '30'); await fire('[data-tone=saturation]', '8'); await idle();
ck('수동 조정 반영(합계 표시)', await A.$eval('[data-tone=contrast]', e => e.value) === '30' && /합계 \+\d+/.test(await txt('#sp')));
await tab('style'); await A.click('[data-s=new]'); await answer('테스트 스타일'); await toast(/스타일을 저장했습니다/);
let ps = await doc('appSettings/photoStyles');
const myId = ps.list?.[0]?.id;
ck('보정한 사진을 스타일로 저장(이름·값·대표 이미지)', ps.list?.[0]?.name === '테스트 스타일' && ps.list[0].v.contrast === 30 && ps.list[0].v.saturation === 8 && /^data:image\/jpeg/.test(ps.list[0].thumb), ps.list?.[0]);
await A.click(`.stg__g[data-cat=mine] [data-menu=${myId}]`); await wait(150); await A.click('#stm [data-s=def]'); await toast(/전체 기본 스타일/);
ps = await doc('appSettings/photoStyles'); ck('기본 스타일 지정(관리 메뉴)', ps.def === myId);
ck('카드에 기본 표시(마우스를 올리면)', /전체 기본/.test(await A.$eval(`.stg__g[data-cat=mine] [data-style=${myId}]`, e => e.title)));
ck('스타일 카드에 적용 결과 미리보기', await A.$$eval('canvas[data-sp]', c => c.every(x => x.width > 50)));

console.log('\n[기본 스타일 변경은 소급하지 않음]');
await A.click('.sto [data-close]'); await wait(300);
await (await A.$('#files')).uploadFile(files[4]); await ready(5);
await openStudio(); let nm = await names();
ck('새 사진에만 새 기본 스타일', nm[4] === '테스트 스타일' && nm[1] === '자연스러운 실내' && nm.slice(2, 4).every(n => n === '자연스러운'), nm);

console.log('\n[번호판 가리기]');
await go(3); const before = await measure('.sti:nth-child(3) img', PLATE);
await A.click('[data-t=mask]'); await A.waitForSelector('.sto__ov.is-mask');
const ob = await A.$eval('.sto__ov', e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
await A.mouse.move(ob[0] + ob[2] * (PLATE[0] - .01), ob[1] + ob[3] * (PLATE[1] - .01)); await A.mouse.down(); await A.mouse.move(ob[0] + ob[2] * (PLATE[0] + PLATE[2] + .01), ob[1] + ob[3] * (PLATE[1] + PLATE[3] + .01), { steps: 6 }); await A.mouse.up();
await wait(300); await A.click('[data-t=cancel]'); await idle(); await wait(300);
const after = await measure('.sti:nth-child(3) img', PLATE);
ck('가린 영역이 목록에 표시(마우스를 올리면)', /가림 1/.test(await tip(3)));
ck('번호판 글자가 모자이크로 사라짐', after.grad < before.grad * .35, { before, after });

console.log('\n[회전·자르기·되돌리기]');
await go(1); let s1 = await measure('.sti:nth-child(1) img');
await A.click('[data-t=rot]'); await idle(); await wait(300); let s2 = await measure('.sti:nth-child(1) img');
ck('회전하면 세로 사진', s1.w > s1.h && s2.h > s2.w, { s1, s2 });
await A.click('[data-x=undo]'); await idle(); await wait(300); let s3 = await measure('.sti:nth-child(1) img');
ck('실행 취소', s3.w > s3.h);
await A.click('[data-x=redo]'); await idle(); await wait(300); ck('다시 실행', (await measure('.sti:nth-child(1) img')).h > s3.h);
await A.click('[data-x=undo]'); await idle();
await A.click('[data-t=crop]'); await A.waitForSelector('.sto__ov.is-crop'); await A.click('[data-aspect="4:3"]');
const cb = await A.$eval('.sto__crop i[data-h=se]', e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await A.mouse.move(cb[0], cb[1]); await A.mouse.down(); await A.mouse.move(cb[0] - 200, cb[1] - 150, { steps: 5 }); await A.mouse.up();
await A.click('[data-t=crop-ok]'); await idle(); await tab('info');
const size = (await txt('.sto__info')).match(/(\d+) x (\d+)px/);
ck('자르기(4:3 유지)', size && +size[1] < 2048 && Math.abs(size[1] / size[2] - 4 / 3) < .02, size?.[0]);
await A.click('[data-x=cmp]'); await wait(700);
ck('원본 비교(나란히)', !!(await A.$('.sto__org')) && !!(await A.$('.sto__split'))); await shot('studio-compare'); await A.click('[data-x=cmp]');

console.log('\n[TEXT]');
await go(1); await tab('text'); await wait(500);
ck('TEXT 탭: 넣기 5종·기본 템플릿 11종', (await A.$$eval('[data-tadd]', b => b.map(x => x.dataset.tadd).join())) === 'text,var,badge,mark,promo' && (await A.$$('[data-tpl]')).length === 11);
const tpSig = await A.$$eval('canvas[data-tp]', cs => cs.map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 12) s += d[i] * (i % 7 + 1); return s; }));
ck('템플릿 카드마다 실제 디자인 미리보기', new Set(tpSig).size === 11);
const R0 = [.6, .7, .38, .28], t0 = await measure('.sti:nth-child(1) img', R0);
await A.click('[data-tpl=price]'); await idle(); await wait(400);
ck('템플릿을 누르면 바로 적용(레이어 2개, 선택 상자)', (await A.$$('.stx')).length === 2 && /TEXT 2/.test(await tip(1)) && /홍보용/.test(await tip(1)) && !!(await A.$('.sti:nth-child(1) .is-tx')));
const t1 = await measure('.sti:nth-child(1) img', R0);
ck('결과 사진에 글자가 들어감(가격 배지)', Math.abs(t1.mean - t0.mean) > 4 || t1.grad > t0.grad * 1.2, { t0, t1 });
await A.click('[data-tadd=var]'); await wait(300);
ck('차량 정보 넣기(선택 상태로 추가)', (await A.$$('.stx')).length === 3 && !!(await A.$('.stx.is-sel')) && !!(await A.$('#stxt')));
await fire('#stxt', '최초 등록 {최초등록일}'); await wait(300);
ck('입력하지 않은 차량 정보가 든 줄은 넣지 않음', (await A.$$('.stx')).length === 2 && /최초등록일/.test(await txt('.stx-miss')));
await fire('#stxt', '{모델명} · 주행 {주행거리}'); await wait(300); ck('값이 있으면 다시 보임', (await A.$$('.stx')).length === 3);
const xb = await A.$eval('[data-lp=x]', e => +e.value), sb2 = await A.$eval('.stx.is-sel', e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await A.mouse.move(sb2[0], sb2[1]); await A.mouse.down(); await A.mouse.move(sb2[0] - 120, sb2[1] - 60, { steps: 6 }); await A.mouse.up(); await wait(300);
const xa = await A.$eval('[data-lp=x]', e => +e.value); ck('사진 위에서 끌어 옮기기', xa < xb - 3, { xb, xa });
const sz = await A.$eval('[data-lp=size]', e => +e.value), hd = await A.$eval('.stx.is-sel i[data-h=se]', e => { const r = e.getBoundingClientRect(); return [r.left + 7, r.top + 7]; });
await A.mouse.move(hd[0], hd[1]); await A.mouse.down(); await A.mouse.move(hd[0] + 60, hd[1] + 30, { steps: 5 }); await A.mouse.up(); await wait(300);
ck('핸들로 크기 조절', (await A.$eval('[data-lp=size]', e => +e.value)) > sz);
await fire('[data-lp=rot]', '12'); await wait(200); ck('회전', /rotate\(12deg\)/.test(await A.$eval('.stx.is-sel', e => e.style.transform)));
await A.click('[data-lc=color][data-c="#F5C451"]'); await wait(200); ck('색상 팔레트', (await A.$eval('[data-lhex=color]', e => e.value)) === '#F5C451');
await A.$eval('[data-lhex=color]', e => { e.value = '#00c98b'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(200); ck('HEX 입력', (await A.$eval('[data-lhex=color]', e => e.value)) === '#00C98B');
await A.click('.stx-ls li.is-sel [data-lo=lock]'); await wait(200);
const sb3 = await A.$eval('.stx.is-sel', e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), xl = await A.$eval('.stx.is-sel', e => e.style.left);
await A.mouse.move(sb3[0], sb3[1]); await A.mouse.down(); await A.mouse.move(sb3[0] + 80, sb3[1], { steps: 4 }); await A.mouse.up(); await wait(200);
ck('잠금하면 움직이지 않음', (await A.$eval('.stx.is-sel', e => e.style.left)) === xl && /잠금 상태/.test(await txt('.stx-p')));
await A.click('.stx-ls li.is-sel [data-lo=lock]'); await wait(200);
const order0 = await A.$$eval('.stx-ls li', l => l.map(x => x.dataset.lid).join());
await A.click('.stx-ls li:nth-child(1) [data-lo=back]'); await wait(200); ck('레이어 순서 변경', (await A.$$eval('.stx-ls li', l => l.map(x => x.dataset.lid).join())) !== order0);
await A.click('.stx-ls li:nth-child(1) [data-lsel]'); await A.keyboard.down('Shift'); await A.click('.stx-ls li:nth-child(2) [data-lsel]'); await A.keyboard.up('Shift'); await wait(150);
await A.click('[data-tl=group]'); await wait(200); ck('그룹', (await A.$$('.stx-ls .stx-g')).length === 2);
await A.click('[data-tl=dup]'); await wait(200); ck('복제', (await A.$$('.stx-ls li')).length === 5);
await A.click('[data-tl=del]'); await wait(200); ck('삭제', (await A.$$('.stx-ls li')).length === 3);
await A.click('.stx-ls li:nth-child(1) [data-lo=hide]'); await wait(200); ck('숨기기', (await A.$$('.stx')).length === 2); await A.click('.stx-ls li:nth-child(1) [data-lo=hide]'); await wait(200);
await A.click('[data-tt=save]'); await answer('내 가격 디자인'); await toast(/템플릿을 저장/);
const tp = await doc('appSettings/textTemplates'), myT = tp.list?.[0]?.id;
ck('지금 디자인을 템플릿으로 저장(설정값 보존)', tp.list?.[0]?.name === '내 가격 디자인' && tp.list[0].layers.length === 3 && tp.list[0].layers.some(L => L.color === '#00C98B' && L.rot === 12), tp.list?.[0]);
await A.click('.sto__mg summary'); await A.click('[data-tt=veh]'); await wait(200); ck('차량별 템플릿 지정', /이 차량/.test(await txt(`[data-tpl=${myT}]`)));
await idle(); await go(4); await tab('text'); await A.click('[data-tf=mine]'); await wait(200);
ck('다른 사진·차량에서 재사용: ‘넣기’ 버튼', /내 가격 디자인 넣기/.test(await txt('[data-tq]')));
await A.click(`[data-tpl=${myT}]`); await idle(); ck('내 템플릿 적용', /TEXT 3/.test(await tip(4)));
await A.click('[data-x=undo]'); await idle(); ck('템플릿 적용 실행 취소', !/TEXT/.test(await tip(4)));
await shot('studio-text'); await go(1); await tab('style');

console.log('\n[일괄·개별·차량 스타일]');
for (const i of [4, 5]) { await go(i); await tab('tone'); await A.click('[data-v=own]'); await wait(200); }
ck('개별 편집 표시', (await A.$$eval('.sti', e => e.filter(x => /개별 편집/.test(x.title)).length)) === 2);
await idle(); await go(1); await tab('style'); await card('clean'); await idle();
for (const i of [2, 3]) await A.$eval(`.sti:nth-child(${i}) [data-pick]`, e => e.click());
ck('선택 사진 수가 버튼에 표시', (await txt('[data-x=applysel]')) === '선택 2장 적용' && (await txt('[data-x=applyall]')) === '전체 5장 적용', [await txt('[data-x=applysel]'), await txt('[data-x=applyall]')]);
await A.click('[data-x=applysel]'); await ok(); await idle();
nm = await names(); ck('선택한 2장에 지금 사진의 스타일 적용', nm[1] === '깔끔한' && nm[2] === '깔끔한' && nm[0] === '깔끔한' && nm[3] === '자연스러운', nm);
await A.click('[data-x=selnone]'); await card('premium'); await idle(); await A.click('[data-x=applyall]'); await A.waitForSelector('dialog.sto-bpd [data-over]');
ck('일괄 적용 전 개별 편집 사진 덮어쓰기 확인', /개별 편집한 사진 2장도 덮어쓰기/.test(await txt('dialog.sto-bpd'))); await ok(); await idle();
nm = await names(); ck('덮어쓰기를 고르지 않으면 개별 편집 사진 제외', nm.slice(0, 3).every(n => n === '고급스러운') && nm[3] === '자연스러운' && nm[4] === '테스트 스타일', nm);
console.log('\n[보정값 복사·붙여넣기·결과 보기]');
await go(1); await A.click('.sto__frame'); await A.keyboard.down('Control'); await A.keyboard.press('KeyC'); await A.keyboard.up('Control'); await toast(/보정값을 복사/);
await go(4); await A.keyboard.down('Control'); await A.keyboard.press('KeyV'); await A.keyboard.up('Control'); await idle();
ck('Ctrl+C·Ctrl+V 보정값 복사(글자는 복사하지 않음)', (await names())[3] === '고급스러운' && !/TEXT/.test(await tip(4)) && /TEXT/.test(await tip(1)), [await names(), await tip(4)]);
await A.keyboard.down('Control'); await A.keyboard.press('KeyZ'); await A.keyboard.up('Control'); await idle(); ck('Ctrl+Z 실행 취소', (await names())[3] === '자연스러운');
await A.keyboard.down('Control'); await A.keyboard.down('Shift'); await A.keyboard.press('KeyZ'); await A.keyboard.up('Shift'); await A.keyboard.up('Control'); await idle(); ck('Ctrl+Shift+Z 다시 실행', (await names())[3] === '고급스러운');
await A.click('[data-x=undo]'); await idle();
await A.click('[data-x=grid]'); await A.waitForSelector('dialog.sto-grd .sto-gr__l li'); await wait(400);
ck('결과 보기: 모든 사진 격자', (await A.$$('dialog.sto-grd .sto-gr__l li')).length === 5);
await A.click('dialog.sto-grd [data-gx=bad]'); await wait(200); ck('문제 사진만 선택(품질 경고·실패)', (await A.$$('dialog.sto-grd li.is-sel')).length === 1 && !!(await A.$('dialog.sto-grd li:nth-child(4).is-sel')) && (await txt('[data-x=applysel]')).startsWith('선택'));
await A.hover('dialog.sto-grd li:nth-child(2) .sto-gr__i'); await wait(1200); ck('마우스를 올리면 원본', !!(await A.$('dialog.sto-grd li:nth-child(2) canvas.sto-gr__o'))); await shot('studio-grid');
await A.click('dialog.sto-grd [data-gx=none]'); await A.click('dialog.sto-grd li:nth-child(3) .sto-gr__i'); await wait(400);
ck('누르면 그 사진 편집', !(await A.$('dialog.sto-grd')) && await A.$eval('.sti:nth-child(3)', e => e.classList.contains('is-cur')));
ck('일괄 적용 후 가린 부분 유지', (await measure('.sti:nth-child(3) img', PLATE)).grad < before.grad * .35);
await fire('#vstyle', 'int-bright'); await A.waitForSelector('dialog.modal--sm [data-ok]'); await A.$$eval('dialog.modal--sm [data-close]', b => b.at(-1).click()); await wait(300);
ck('차량 스타일을 바꿔도 묻고 소급하지 않음', (await names()).slice(0, 3).every(n => n === '고급스러운'));
await A.click('.sto [data-close]'); await wait(300);
await (await A.$('#files')).uploadFile(files[5]); await ready(6); await openStudio();
ck('차량 스타일이 새 사진에 우선 적용', (await names())[5] === '밝은 실내', await names());

console.log('\n[원본 복원]');
await go(1); await tab('tone'); await A.click('[data-v=restore]'); await ok(); await idle();
ck('원본 복원(스타일 없음, 회전·자르기 해제)', (await names())[0] === '스타일 없음' && /적용 중: 스타일 없음/.test(await txt('#sp')), await A.$eval('#sp', e => e.innerHTML.slice(0, 300)));
await tab('info'); ck('적용 이력 기록', /원본 복원/.test(await txt('.sto__log')) && /자르기/.test(await txt('.sto__log')));

console.log('\n[저장]');
await A.click('.sto [data-close]'); await wait(200);
await A.click('#chkall'); await ok();
await A.click('#t-photo'); await openStudio();
await go(2); await tab('text'); await A.click('[data-tf=base]'); await A.click('[data-tpl=price]'); await idle(); await A.click('.sto [data-close]'); await wait(200);
await fire('[data-k=price]', '4280'); await openStudio();
await idle(); await A.keyboard.down('Control'); await A.keyboard.press('KeyS'); await A.keyboard.up('Control');
await A.waitForFunction(() => /^#\/vehicles\/[a-z0-9]{12}$/.test(location.hash), { timeout: 60000 }); await A.waitForSelector('#t-basic', { timeout: 20000 }); await wait(800);
const vid = await A.evaluate(() => location.hash.split('/').pop());
const media = ((await (await fetch(`${DOCS}/vehicles/${vid}/vehicleMedia`, { headers: OWN })).json()).documents || []).map(d => ({ id: d.name.split('/').pop(), ...plain({ mapValue: d }) })).sort((a, b) => a.order - b.order);
const pp = await doc(`vehicles/${vid}/private/photos`);
ck('사진 6장 저장', media.length === 6, media.length);
ck('보정 기록은 관리자 전용 문서에', Object.keys(pp.ed || {}).sort().join() === media.map(m => m.id).sort().join() && pp.style === 'int-bright', pp.style);
ck('스타일은 사본으로 기록(Ctrl+S 저장)', pp.ed[media[1].id].st.name === '고급스러운' && pp.ed[media[1].id].st.v.contrast === 30 && pp.ed[media[4].id].st.v.contrast === 30);
ck('가리기 기록 보존', pp.ed[media[2].id].masks.length === 1 && pp.ed[media[2].id].masks[0].k === 'mosaic');
ck('원본 보관(originals/)', (await Promise.all(media.map(m => stFile(`originals/${vid}/${m.orig}`)))).every(s => s === 200));
ck('차량 정보를 고치면 글자도 최신 정보로 다시 만듦(4,280만원)', String(pp.ed[media[1].id].txv || '').includes('4,280만원') && !String(pp.ed[media[1].id].txv).includes('4,380'), pp.ed[media[1].id].txv);
ck('글자 레이어·차량 템플릿은 관리자 전용 문서에 저장', pp.ed[media[1].id].tx.length === 2 && pp.tpl === myT, pp.tpl);
ck('고객은 보정 기록을 볼 수 없음', (await doc(`vehicles/${vid}/private/photos`, {})).status === 403);

console.log('\n[스타일 삭제는 기존 사진에 영향 없음]');
await A.goto(BASE + '/admin/#/vehicles/studio'); await A.waitForSelector('.stu'); await wait(600); await shot('studio-menu');
ck('메뉴 화면: 차량·스타일(분류별·즐겨찾기)·TEXT 템플릿', (await A.$$('.stu__v a')).length === 1 && (await A.$$('#sty .stc')).length === 15 && (await A.$$('#tpl .stc')).length === 12 && /즐겨찾기/.test(await txt('#sty')), [(await A.$$('#sty .stc')).length, (await A.$$('#tpl .stc')).length]);
await A.$eval(`.stc[data-id=${myId}] [data-a=del]`, b => b.click()); await ok(); await toast(/삭제/);
ps = await doc('appSettings/photoStyles'); ck('삭제하면 기본은 Natural로', ps.def === 'natural' && !(ps.list || []).length);
await A.click('.stu__v a'); await A.waitForSelector('.sto', { timeout: 20000 }); await idle(); await wait(500);
ck('차량 선택 시 편집 화면 바로 열림, 지운 스타일의 사진은 그대로', (await names())[4] === '테스트 스타일', await names());

console.log('\n[원본에서 다시 보정·실패 재시도]');
await go(3); await tab('tone'); await fire('[data-tone=exposure]', '20'); await idle(); await wait(300);
ck('저장된 사진도 원본에서 다시 만들고 가리기 유지', (await measure('.sti:nth-child(3) img', PLATE)).grad < before.grad * .35);
await tab('info'); ck('번호판 확인 유지(가리기 기록이 있으므로)', await A.$eval('[data-v=checked]', e => e.checked));
await A.setRequestInterception(true); const block = q => (/originals%2F.*alt=media/.test(q.url()) ? q.abort() : q.continue()); A.on('request', block);
await go(2); await tab('tone'); await fire('[data-tone=exposure]', '15'); await idle(); await wait(300);
ck('원본을 못 받으면 실패로 표시', /실패 1장/.test(await txt('#sst')) && /보정 실패/.test(await tip(2)) && !!(await A.$('.sti:nth-child(2) .is-bad')), await txt('#sst'));
A.off('request', block); await A.setRequestInterception(false);
await A.click('[data-x=retry]'); await idle(); await wait(300);
ck('실패한 사진만 다시 시도', !/실패/.test(await txt('#sst')) && !/보정 실패/.test(await tip(2)));

console.log('\n[화면 크기: 스크롤 없이 작업]');
const fits = () => A.evaluate(() => { const v = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return !!r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; }, dl = document.querySelector('.sto-dlg'); return { page: dl.scrollHeight - dl.clientHeight, wide: dl.scrollWidth - dl.clientWidth, save: v('.sto__foot [data-x=save]'), all: v('.sto__foot [data-x=applyall]'), auto: v('.sto__foot [data-x=auto]'), k: v('.sto__fx [data-k]'), undo: v('.sto__top [data-x=undo]'), close: v('.sto__top [data-close]'), pic: v('.sto__frame'), cols: [...document.querySelectorAll('.sto__list,.sto__stage,.sto__side')].map(e => Math.round(e.getBoundingClientRect().width)) }; });
for (const [w, h] of [[1366, 768], [1920, 1080]]) {
  await A.setViewport({ width: w, height: h }); await tab('style'); await wait(900); const f = await fits();
  ck(`${w}×${h}: 페이지 스크롤·가로 넘침 없음, 저장·전체 적용·자동 편집·강도·실행 취소·닫기가 화면 안`, f.page <= 1 && f.wide <= 1 && f.save && f.all && f.auto && f.k && f.undo && f.close && f.pic, f);
  await A.$eval('#sp', e => { e.scrollTop = e.scrollHeight; }); await wait(200);
  ck(`${w}×${h}: 오른쪽 목록을 끝까지 내려도 강도·하단 버튼 유지`, (await fits()).k && (await fits()).save); await A.$eval('#sp', e => { e.scrollTop = 0; });
  await shot(`studio-${w}`);
}
await A.setViewport({ width: 1600, height: 1000 }); await wait(400);

console.log('\n[20장 이상 일괄 편집]');
await A.click('.sto [data-close]'); await wait(300);
const many = []; for (let i = 0; i < 16; i++) { const f2 = path.resolve(OUT, `stm${i}.jpg`); fs.copyFileSync(files[i % 6], f2); fs.appendFileSync(f2, Buffer.from([0, i])); many.push(f2); }
const tUp = Date.now(); await (await A.$('#files')).uploadFile(...many); await ready(22); const upMs = Date.now() - tUp;
await openStudio(); ck('사진 22장', (await A.$$('.sti')).length === 22);
const hv = await A.evaluate(async () => { const c = document.querySelector('.stg__g[open] [data-style=clean]'), t = performance.now(); c.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); for (let i = 0; i < 200; i++) { if (document.querySelector('.sto__tag.is-pv')) return performance.now() - t; await new Promise(r => setTimeout(r, 10)); } return -1; });
ck('마우스 미리보기 반응 1초 이내', hv > 0 && hv < 1000, Math.round(hv));
await A.evaluate(() => document.querySelector('.stg__g[open] [data-style=clean]').dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' })));
await card('crisp'); await idle(); const heap0 = await A.evaluate(() => performance.memory?.usedJSHeapSize || 0);
const tB = Date.now(); await A.click('[data-x=applyall]'); await ok(); await idle(); const batchMs = Date.now() - tB, heap1 = await A.evaluate(() => performance.memory?.usedJSHeapSize || 0);
nm = await names(); ck('22장 전체 적용(개별 편집 제외)', nm.filter(n => n === '선명한').length === 20, nm);
ck('22장 일괄 처리 시간·메모리', batchMs < 120000 && heap1 < 900e6, { upMs, batchMs, heapMB: [Math.round(heap0 / 1e6), Math.round(heap1 / 1e6)] });
console.log('    처리 시간', { 올리기: upMs, 전체적용: batchMs, 메모리MB: [Math.round(heap0 / 1e6), Math.round(heap1 / 1e6)] });
const tN = Date.now(); for (let i = 0; i < 6; i++) { await A.keyboard.press('ArrowRight'); } await wait(200); await A.waitForFunction(() => document.querySelector('.sto__frame canvas.sto__pic'), { timeout: 20000 });
ck('사진 전환이 막히지 않음', Date.now() - tN < 15000 && await A.$eval('.sti:nth-child(7)', e => e.classList.contains('is-cur')), Date.now() - tN);

console.log('\n[모바일]');
await A.setViewport({ width: 390, height: 844 }); await wait(800);
const ov = await A.$eval('.sto-dlg', d => d.scrollWidth - d.clientWidth);
ck('390px 가로 넘침 없음', ov <= 1, ov); await shot('studio-mobile');
ck('모바일에서도 사진·도구·목록·패널', await A.$eval('.sto__view', e => e.getBoundingClientRect().height > 200) && !!(await A.$('.sto__tools [data-t=rot]')) && !!(await A.$('.sto__tabs')) && !(await A.$eval('#sli', e => e.textContent.includes(','))));
await A.setViewport({ width: 1600, height: 1000 });

ck('화면 오류 없음', !errs.length, errs);
console.log(`\n통과 ${pass}, 실패 ${fail}`);
await br.close(); process.exit(fail ? 1 : 0);
