// 휴대폰 기기별 화면 점검(예시 미리보기, 에뮬레이터 불필요).
// 기기·브라우저마다 실제로 보이는 화면 크기(주소창·툴바 제외)로 고객 화면과 업무앱을 열어
// 가로 넘침, 화면 밖으로 잘린 요소, 하단 탭에 가려진 버튼, 탭 경계에 반쯤 걸린 글자(화면 단위 넘김 화면), 잘린 글자를 찾고 화면을 저장한다.
//   node tests/serve.cjs  (다른 창)
//   SITE=http://localhost:5520 OUT=저장폴더 [ONLY=home,cars] [DEV=se,a] [FB=firebase 설치 폴더] node tests/device-matrix.cjs
// PRETENDARD: cdn.jsdelivr에 접속할 수 없는 환경이면 npm pretendard@1.3.9 폴더.
// FB: gstatic에 접속할 수 없는 환경이면 npm firebase@13.4.0 폴더(node_modules/firebase)를 주면 그 파일로 대신한다.
// 결과: 문제 0건이면 종료 코드 0. OUT에 기기별 화면과 report.json.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.SITE || 'http://localhost:5520', OUT = process.env.OUT || '', FB = process.env.FB || '', PRETENDARD = process.env.PRETENDARD || '';
const pick = (v, list) => v ? list.filter(x => v.split(',').includes(x.id)) : list;

// 화면 크기 = 기기 화면 - 상태표시줄·주소창·하단 툴바(대략값). 가장 좁고 낮은 조합을 꼭 포함한다.
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 14; SM-A155N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DEVICES = pick(process.env.DEV, [
  { id: 'min',     name: '최소 기준 320×640',            w: 320, h: 568, dpr: 2, ua: AND },
  { id: 'se',      name: 'iPhone SE · Safari',          w: 375, h: 553, dpr: 2, ua: IOS },
  { id: 'se-kakao',name: 'iPhone SE · 카카오톡',          w: 375, h: 520, dpr: 2, ua: IOS + ' KAKAOTALK 10.8.0' },
  { id: 'a',       name: '갤럭시 A(보급형) · 삼성 인터넷', w: 360, h: 660, dpr: 3, ua: AND.replace('Chrome/131.0.0.0 Mobile', 'SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile') },
  { id: 'i15',     name: 'iPhone 15 · Safari',          w: 393, h: 659, dpr: 3, ua: IOS },
  { id: 's24u',    name: '갤럭시 S24 Ultra · Chrome',    w: 384, h: 710, dpr: 3.75, ua: AND },
  { id: 'max',     name: 'iPhone 15 Pro Max · Safari',  w: 430, h: 739, dpr: 3, ua: IOS },
  { id: 'pro-app', name: 'iPhone 16 Pro · 홈 화면 앱',   w: 402, h: 874, dpr: 3, ua: IOS },
  { id: 'i15-app', name: 'iPhone 15 · 홈 화면 앱',       w: 393, h: 852, dpr: 3, ua: IOS },
  { id: 'max-full',name: 'iPhone Pro Max · 홈 화면 앱',  w: 430, h: 932, dpr: 3, ua: IOS },
]);

const PAGES = pick(process.env.ONLY, [
  { id: 'home', u: '/?view=customer', one: true }, { id: 'cars', u: '/cars/', one: true },
  { id: 'wish', u: '/cars/?wish=1' }, { id: 'car', u: '/car/?id=demo0car00', one: true }, { id: 'car-sold', u: '/car/?id=demo0car08' },
  { id: 'contact', u: '/contact/', snap: true }, { id: 'contact-visit', u: '/contact/?type=visit&v=demo0car00' }, { id: 'contact-buy', u: '/contact/?type=buy&v=demo0car00' },
  { id: 'sell', u: '/sell/', one: true }, { id: 'sell-s1', u: '/sell/#s1', one: true }, { id: 'sell-my', u: '/sell/#my', one: true }, { id: 'club', u: '/club/' }, { id: 'club-login', u: '/club/#login', guest: true },
  ...['care/tire', 'care/battery', 'care/maint', 'care/extra', 'benefits', 'my', 'my/settings', 'my/records'].map(h => ({ id: 'club-' + h.replace('/', '-'), u: '/club/#/' + h })), { id: 'care', u: '/care/' }, { id: 'chat', u: '/chat/' },
  { id: 'report', u: '/report/?id=demo0car00' }, { id: 'compare', u: '/compare/?ids=demo0car00,demo0car01,demo0car04' },
  { id: 'cost', u: '/cost/?id=demo0car00' }, { id: 'find', u: '/find/' }, { id: 'reviews', u: '/reviews/' }, { id: 'guide', u: '/guide/' },
  { id: 'story', u: '/story/' }, { id: 'for', u: '/for/?p=demo0proposal0001' }, { id: 'privacy', u: '/privacy/' },
  ...['today', 'reg', 'cars', 'talk', 'talk/c/demochat0001', 'stats', 'ops', 'ops/updates', 'ops/updates/4.0'].map(h => ({ id: 'biz-' + (h.startsWith('ops/') ? h.replace(/\//g, '-').replace(/\./g, '') : h.split('/')[0] + (h.includes('/c/') ? '-chat' : '')), u: '/biz/#/' + h, biz: true })),
]);

// 화면 안에서 실행: 문제 목록을 돌려준다
function inspect([one, snap]) {
  const W = innerWidth, H = innerHeight, out = [];
  const name = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + (el.textContent ? ` "${el.textContent.trim().replace(/\s+/g, ' ').slice(0, 24)}"` : '');
  const shown = el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05; };
  // 가로로 스크롤되거나 잘라 보여주는 조상이 있으면(가로 슬라이드·말줄임) 넘침이 아니다
  const clippedX = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX)) return true; } return false; };
  const sw = document.documentElement.scrollWidth;
  if (sw > W + 1) out.push({ k: '가로 넘침', d: `문서 폭 ${sw}px > 화면 ${W}px` });
  const all = [...document.body.querySelectorAll('*')].filter(e => !e.closest('svg,partners-loading,[hidden],dialog:not([open]),[aria-hidden="true"],[inert]'));
  let n = 0;
  for (const el of all) {
    if (n > 8) break; const r = el.getBoundingClientRect();
    if (!r.width || !r.height || !shown(el)) continue;
    if ((r.right > W + 1 || r.left < -1) && r.width < W * 3 && !clippedX(el) && getComputedStyle(el).position !== 'fixed') { out.push({ k: '화면 밖', d: `${name(el)} ${Math.round(r.left)}~${Math.round(r.right)}` }); n++; }
  }
  // 하단 탭(고정)에 가려진 버튼·링크: 탭 위로 겹치는 조작 요소. 문서 끝까지 내렸을 때도 확인한다.
  const bar = document.querySelector('.mnav, .tabbar, .tab-dock');
  const barTop = bar && (() => { const b = bar.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 4, b.bottom - 20); return t && bar.contains(t); })();
  if (bar && shown(bar) && barTop) {
    const b = bar.getBoundingClientRect(), top = Math.min(b.top, ...[...bar.querySelectorAll('*')].map(x => x.getBoundingClientRect().top).filter(t => t > 0));
    for (const el of document.querySelectorAll('a,button,input,select,textarea,[role=button]')) {
      if (bar.contains(el) || el.closest('[hidden],dialog:not([open]),.sheet:not(.open),[inert]') || !shown(el)) continue;
      const fixed = (() => { for (let p = el; p; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return true; return false; })();
      const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.top >= H || r.bottom <= 0 || r.right <= 0 || r.left >= W) continue;
      // 안쪽에서 세로로 스크롤되는 상자(업무앱 페이지 등)는 끝까지 내리기 전이면 이어지는 내용이다
      const inner = (() => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 2) return p.scrollTop + p.clientHeight < p.scrollHeight - 2; } return false; })();
      if (inner) continue;
      // 고정 요소(시트·고정 버튼)는 탭과 겹치면 늘 가려진다. 흐르는 요소는 끝까지 내린 상태에서만 판단한다.
      const atEnd = Math.ceil(scrollY + H) >= document.documentElement.scrollHeight - 2;
      if (r.bottom > top + 2 && r.top < b.bottom && (fixed || atEnd || one)) out.push({ k: '하단 탭에 가림', d: `${name(el)} 아래끝 ${Math.round(r.bottom)} > 탭 ${Math.round(top)}` });
    }
  }
  // 탭 경계에 반쯤 걸린 글자·버튼(화면 단위 넘김·한 화면 화면): 일부는 보이고 일부는 탭·가운데 솟은 버튼에 덮인 것.
  // 탭 양옆(솟은 버튼 높이)과 가운데 파인 곳으로 비쳐 보이는 다음 화면 글자도 여기서 잡힌다.
  if (bar && shown(bar) && barTop && (one || snap)) {
    const top = Math.min(bar.getBoundingClientRect().top, ...[...bar.querySelectorAll('*')].map(x => x.getBoundingClientRect().top).filter(t => t > 0));
    let k = 0;
    for (const el of document.querySelectorAll('h1,h2,h3,p,a,button,label,li,strong,b,span,small,em,dd,dt,input,output')) {
      if (k > 4) break;
      if (bar.contains(el) || !shown(el) || el.closest('svg,[hidden],dialog:not([open]),.sheet:not(.open),[aria-hidden="true"],[inert]')) continue;
      if (!el.textContent.trim() && !/^(INPUT|BUTTON|A)$/.test(el.tagName)) continue;
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom <= top + 1 || r.top >= H - 1) continue;
      let seen = false, hid = false;
      for (let y = Math.max(r.top, top) + 1; y < Math.min(r.bottom, H) - 1; y += 4) for (let x = Math.max(r.left, 0) + 1; x < Math.min(r.right, W) - 1; x += 6) {
        const t = document.elementFromPoint(x, y); if (!t) continue;
        if (bar.contains(t)) hid = true; else if (t === el || el.contains(t)) seen = true;
      }
      if (seen && hid) { out.push({ k: '탭 경계에 걸림', d: `${name(el)} ${Math.round(r.top)}~${Math.round(r.bottom)}, 탭 ${Math.round(top)}` }); k++; }
    }
  }
  // 말줄임 없이 잘린 글자(한 줄 강제 + 숨김)
  let m = 0;
  for (const el of all) {
    if (m > 5) break; if (!el.childNodes.length || ![...el.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) continue;
    const s = getComputedStyle(el); if (!/hidden|clip/.test(s.overflowX) || s.textOverflow === 'ellipsis' || !shown(el)) continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 2) { out.push({ k: '글자 잘림', d: `${name(el)} ${el.scrollWidth}/${el.clientWidth}` }); m++; }
  }
  // 세로로 잘린 글자·버튼: 높이가 고정되고 넘침을 숨기는 상자(한 화면 섹션 등) 아래로 밀려난 내용
  let v = 0;
  for (const el of document.querySelectorAll('h1,h2,h3,p,a,button,label,li,strong,b,span,small,em,dd,dt')) {
    if (v > 5) break; if (!el.textContent.trim() || !shown(el) || el.closest('svg,[hidden],dialog:not([open]),[aria-hidden="true"],[inert]')) continue;
    const r = el.getBoundingClientRect(); if (r.height < 4 || r.width < 4) continue;
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p); if (!/hidden|clip/.test(s.overflowY) || p.scrollHeight <= p.clientHeight + 1) continue;
      const q = p.getBoundingClientRect(); if (q.height < 40) break;
      if (r.top < q.bottom - 1 && r.bottom > q.bottom + 2) { out.push({ k: '세로 잘림', d: `${name(el)} 아래끝 ${Math.round(r.bottom)} > 상자 ${Math.round(q.bottom)}` }); v++; }
      break;
    }
  }
  // 겹침: 높이가 정해진 상자(넘침 보임)의 내용이 아래쪽 다음 상자 위로 올라감(예: 첫 화면 섹션 아래로 다음 차 카드가 겹침)
  let ov = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (ov > 3) break; const s = getComputedStyle(el); if (s.overflowY !== 'visible' || s.position === 'fixed' || !/block|flex|grid/.test(s.display) || el.clientHeight < 100 || el.scrollHeight <= el.clientHeight + 4) continue;
    const nx = el.nextElementSibling; if (!nx || !shown(nx) || el.closest('svg,[hidden],dialog:not([open])')) continue;
    const r = el.getBoundingClientRect(), q = nx.getBoundingClientRect(); if (q.height < 4 || q.top < r.bottom - 2) continue;
    // 장식용 절대 위치 요소는 빼고, 흐름 안의 자식이 실제로 다음 상자까지 내려왔는지 본다
    const flow = (e, n) => Math.max(e.getBoundingClientRect().bottom, ...(n && getComputedStyle(e).overflowY === 'visible' ? [...e.children].filter(c => !/absolute|fixed/.test(getComputedStyle(c).position) && shown(c)).map(c => flow(c, n - 1)) : []));
    const bot = Math.max(0, ...[...el.children].filter(c => !/absolute|fixed/.test(getComputedStyle(c).position) && shown(c)).map(c => flow(c, 4)));
    if (bot > q.top + 2) { out.push({ k: '겹침', d: `${name(el)} 내용 아래끝 ${Math.round(bot)} > 다음 ${name(nx)} ${Math.round(q.top)}` }); ov++; }
  }
  // 글자가 너무 작은지(본문 11px 미만)
  const tiny = all.filter(e => [...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim().length > 1) && shown(e) && parseFloat(getComputedStyle(e).fontSize) < 10 && e.getBoundingClientRect().width);
  if (tiny.length) out.push({ k: '작은 글자', d: tiny.slice(0, 3).map(name).join(', ') + (tiny.length > 3 ? ` 외 ${tiny.length - 3}` : '') });
  return out;
}

(async () => {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const br = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const report = [], errs = [];
  for (const d of DEVICES) {
    const ctx = await br.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: d.ua, locale: 'ko-KR' });
    if (FB) await ctx.route(/gstatic\.com\/firebasejs\/[\d.]+\/(.+)$/, r => { const f = path.join(FB, r.request().url().split('/').pop()); fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'text/javascript' }) : r.abort(); });
    // 글꼴: 실제와 같은 글자 폭으로 재야 한다. cdn.jsdelivr에 접속할 수 없으면 PRETENDARD=npm pretendard 폴더를 주면 그 파일로 대신한다
    if (PRETENDARD) await ctx.route(/cdn\.jsdelivr\.net\/gh\/orioncactus\/pretendard@[^/]+\/(.+)$/, r => { const f = path.join(PRETENDARD, r.request().url().split(/pretendard@[^/]+\//)[1].replace('.min.css', '.css')); fs.existsSync(f) ? r.fulfill({ path: f, contentType: f.endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.abort(); });
    await ctx.route(/^https?:\/\/[^/]*(youtube\.com|ytimg\.com|googletagmanager|google-analytics)/, r => r.abort());
    // 예시 미리보기 띠는 고객에게 보이지 않으므로 빼고 잰다(실제 고객 화면 높이)
    // 관심차량은 3대 담긴 상태로 잰다(빈 화면만 보면 하단 탭 걸림을 놓친다)
    // 앱 설치 안내는 닫아 둔다(화면을 덮어 아래 글자가 가려졌는지 잴 수 없다)
    await ctx.addInitScript(() => { try { localStorage.setItem('partners-install', 'off'); } catch {} });
    await ctx.addInitScript(() => { try { if (!localStorage.getItem('demo-wish')) localStorage.setItem('demo-wish', '["demo0car00","demo0car01","demo0car02"]'); } catch {} });
    await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.adminbar--demo{display:none!important}.has-adminbar{--bar:0px!important}'; document.head.append(st); }));
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(`${d.id} ${p.url()} ${e.message}`));
    await p.goto(BASE + '/?demo=1', { waitUntil: 'load' });
    for (const pg of PAGES) {
      try {
        await p.goto(BASE + pg.u, { waitUntil: 'load' });
        // 예시 회원으로 열리는 /club/을 비회원(로그인 화면)으로 보기
        if (pg.guest) { await p.evaluate(() => sessionStorage.setItem('demo-member', 'guest')); await p.reload({ waitUntil: 'load' }); }
        if (pg.biz) await p.evaluate(() => dispatchEvent(new HashChangeEvent('hashchange')));
        await p.waitForTimeout(pg.biz ? 1800 : 1400);
        const issues = (await p.evaluate(inspect, [!!pg.one, !!pg.snap])).map(x => ({ ...x, at: '첫 화면' }));
        if (OUT) await p.screenshot({ path: `${OUT}/${d.id}--${pg.id}.png` });
        // 끝까지 내려서 다시 확인(스냅 화면은 마지막 화면)
        await p.evaluate(() => { const s = document.scrollingElement; s.scrollTop = s.scrollHeight; document.querySelectorAll('*').forEach(e => { if (e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > innerHeight * 0.6) e.scrollTop = e.scrollHeight; }); });
        await p.waitForTimeout(700);
        for (const x of await p.evaluate(inspect, [false, !!pg.snap])) if (!issues.some(y => y.d === x.d)) issues.push({ ...x, at: '맨 아래' });
        if (OUT && issues.some(x => x.at === '맨 아래')) await p.screenshot({ path: `${OUT}/${d.id}--${pg.id}--end.png` });
        report.push({ device: d.id, page: pg.id, issues });
        if (pg.guest) await p.evaluate(() => sessionStorage.removeItem('demo-member'));
        if (issues.length) console.log(`${issues.some(x => x.k !== '작은 글자') ? 'NG' : '참고'} ${d.name} ${pg.id}\n   ` + issues.map(x => `[${x.k}·${x.at}] ${x.d}`).join('\n   '));
      } catch (e) { report.push({ device: d.id, page: pg.id, issues: [{ k: '열기 실패', d: e.message.slice(0, 120) }] }); console.log(`NG ${d.name} ${pg.id} 열기 실패 ${e.message.slice(0, 80)}`); }
    }
    await ctx.close();
  }
  await br.close();
  // 작은 글자는 의도한 장식 글씨(영문 라벨 등)일 수 있어 참고로만 알리고 실패로 치지 않는다
  const bad = report.filter(r => r.issues.some(x => x.k !== '작은 글자')).length;
  console.log(`\n${DEVICES.length}개 기기 × ${PAGES.length}개 화면 = ${report.length}건, 문제 있는 화면 ${bad}건, 스크립트 오류 ${errs.length}건`);
  errs.slice(0, 10).forEach(e => console.log('  오류', e.slice(0, 200)));
  if (OUT) fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ devices: DEVICES, report, errs }, null, 1));
  process.exit(bad || errs.length ? 1 : 0);
})();
