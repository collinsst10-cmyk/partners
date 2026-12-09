// 고객용 하위 화면의 진입점
import { $, set, html } from './core/util.js';
import { boot, enter, life, tabCurrent } from './core/site.js';
import { menuOn } from './core/model.js';

let page = document.body.dataset.page, root = $('#root'), seq = 0, path = location.pathname;
const ready = boot(page);
const fail = () => set(root, html`<section class="pg"><div class="empty" role="alert"><b>화면을 불러오지 못했습니다</b><button type="button" onclick="location.reload()">다시 시도</button></div></section>`);

// 화면 하나를 root에 그린다. 그리는 사이 다른 화면으로 넘어갔으면(my !== seq) 손대지 않는다
async function show(pg, box, my) {
  try {
    const mod = await import(`./pages/${pg}.js`); if (my !== seq) return;
    // 공통 설정이 필요 없는 화면은 기다리지 않고 바로 그린다
    const body = mod.alone ? mod.default(box) : null; body?.catch(() => {});
    const ctx = await ready; if (my !== seq) return;
    document.title = document.title.replaceAll('PARTNERS', ctx.home.brandName);
    if (!menuOn(ctx.home, pg)) set(box, html`<section class="pg"><div class="empty"><b>준비 중인 화면입니다</b><a class="btn btn--light" href="../">홈으로</a></div></section>`);
    else await (body || mod.default(box, ctx));
  } catch (e) { console.error(e); if (my === seq) fail(); }
  if (my === seq) box.classList.add('is-ready'); // 내용이 다 그려진 뒤 한 번에 나타난다(pages.css)
}
show(page, root, seq);

/* 하단 메뉴 사이 이동: 화면을 통째로 다시 받지 않고 내용만 갈아끼운다(상단·하단 메뉴는 그대로, 내용만 사라졌다 나타남).
   틀이 같고 정리(life)를 확인한 화면끼리만 한다. 그 밖의 화면(HOME, 차량 상세 등)은 평소처럼 이동한다 */
const SOFT = ['buy', 'contact', 'sell'];
const docs = new Map();
const peek = u => { const k = u.pathname; if (!docs.has(k)) docs.set(k, fetch(k).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(t => new DOMParser().parseFromString(t, 'text/html')).catch(() => { docs.delete(k); return null; })); return docs.get(k); };
const sheets = () => [...document.querySelectorAll('link[rel=stylesheet]')];
// 새 화면의 스타일을 미리 받아 둔다(적용은 바꾸는 순간에). 3초 안에 안 오면 기다리지 않는다
const loadCss = hrefs => Promise.all(hrefs.filter(h => !sheets().some(l => l.href === h)).map(h => new Promise(done => {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; l.media = 'not all'; l.dataset.soft = '';
  l.onload = l.onerror = done; setTimeout(done, 3000); document.head.append(l);
})));
const hard = u => { document.documentElement.classList.add('is-leaving'); location.href = u.href; };

async function go(u) {
  const my = ++seq, old = root; old.classList.add('is-out');
  const doc = await peek(u); if (my !== seq) return;
  const pg = doc?.body.dataset.page;
  if (!doc || !SOFT.includes(pg) || !doc.body.classList.contains('sub')) return hard(u);
  const need = [...doc.querySelectorAll('link[rel=stylesheet]')].map(l => new URL(l.getAttribute('href'), u).href);
  await Promise.all([loadCss(need), import(`./pages/${pg}.js`).catch(() => {}), new Promise(r => setTimeout(r, 110))]);
  if (my !== seq) return;
  life.next(); // 이전 화면이 걸어 둔 것 정리
  document.documentElement.style.overflow = document.body.style.overflow = '';
  history.pushState({ soft: 1 }, '', u.href); path = location.pathname;
  document.body.dataset.page = page = pg; document.title = doc.title;
  for (const l of sheets()) { const on = need.includes(l.href); l.disabled = !on; if (on && l.media === 'not all') l.media = 'all'; }
  root = old.cloneNode(false); root.className = ''; old.replaceWith(root); // 새 상자에 그린다. 이전 화면이 늦게 그려도 섞이지 않는다
  scrollTo({ top: 0, behavior: 'instant' });
  enter(pg, await ready); if (my !== seq) return;
  show(pg, root, my);
}

if (SOFT.includes(page)) {
  document.addEventListener('click', e => {
    const a = e.target.closest?.('.tabbar a, #navLinks a'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    const u = new URL(a.href, location.href); if (u.origin !== location.origin || u.pathname === location.pathname || u.hash) return; // 같은 화면 안(매물조회↔관심차량)은 그 화면이 처리
    if (!SOFT.includes(page)) return;
    e.preventDefault(); e.stopPropagation();
    if (a.closest('.tabbar')) tabCurrent(a.className.replace('tabbar__', '')); else $('#nav')?.classList.remove('is-open');
    go(u);
  }, true);
  // 뒤로·앞으로 가기는 그 주소를 새로 연다(화면마다 상태를 되살리는 것보다 확실하다)
  addEventListener('popstate', () => { if (location.pathname !== path) location.reload(); });
  // 하단 메뉴 화면의 틀을 한가할 때 미리 읽어 둔다
  (window.requestIdleCallback || (f => setTimeout(f, 800)))(() => document.querySelectorAll('.tabbar a').forEach(a => { const u = new URL(a.href, location.href); if (u.pathname !== location.pathname) peek(u); }));
}
