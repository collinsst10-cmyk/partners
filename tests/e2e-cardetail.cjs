// 차량 상세 v3(예시 모드, 에뮬레이터 불필요): 해상도별로 모든 주제 화면이 잘리지 않고 하단 버튼 뒤로 숨지 않는지 확인. over·below가 0이어야 한다
const { chromium } = require('playwright');
const sizes = (process.argv[3] || '360x640,375x667,390x844,393x852,430x932').split(',').map(s => s.split('x').map(Number));
const id = process.argv[2] || 'demo0car00'; // 사용: node tests/serve.cjs 실행 후 node tests/e2e-cardetail.cjs [차량ID] [360x640,...]
(async () => {
  const b = await chromium.launch(); const out = [];
  for (const [w, h] of sizes) {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/gstatic|jsdelivr|net::/.test(m.text()) && errs.push(m.text()));
    await p.goto(`${process.env.SITE || 'http://localhost:5520'}/car/?demo=1&id=${id}`); await p.waitForSelector('.cd', { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(600);
    const n = await p.$$eval('.sx', x => x.length);
    for (let i = 0; i < n; i++) {
      await p.evaluate(i => document.querySelector('#root')._go(i, 'jump'), i); await p.waitForTimeout(250);
      const r = await p.evaluate(i => { const s = document.querySelectorAll('.sx')[i], b = s.querySelector('.sx__b'), cta = document.querySelector('.cta').getBoundingClientRect().top; const bad = [...s.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.height && !e.closest('[hidden]') && e.offsetParent && r.bottom > cta + 1 && !e.closest('.gal__track'); }).length; return { k: s.dataset.k, over: b ? b.scrollHeight - b.clientHeight : 0, below: bad, tight: s.classList.contains('is-tight') }; }, i);
      out.push(`${w}x${h} ${i + 1} ${JSON.stringify(r)}`);
      if (process.env.SHOT) await p.screenshot({ path: `/tmp/sh/${w}x${h}-${i + 1}.png` });
    }
    if (errs.length) out.push('ERR ' + errs.join(' | '));
    await p.close();
  }
  console.log(out.join('\n')); await b.close();
})();
