// 고객용 하위 화면의 진입점
import { $, set, html } from './core/util.js';
import { boot } from './core/site.js';
import { menuOn } from './core/model.js';
import { heal } from './core/page-loading.js';

window.__pOK = 1; // 부품 연결 성공 표시(page-loading.js가 확인)

const page = document.body.dataset.page, root = $('#root');
(async () => {
  try {
    const ready = boot(page), mod = await import(`./pages/${page}.js`);
    // 공통 설정이 필요 없는 화면은 기다리지 않고 바로 그린다
    const body = mod.alone ? mod.default(root) : null; body?.catch(() => {});
    const ctx = await ready;
    document.title = document.title.replaceAll('PARTNERS', ctx.home.brandName);
    if (!menuOn(ctx.home, page)) return set(root, html`<section class="pg"><div class="empty"><b>준비 중인 화면입니다</b><a class="btn btn--light" href="../">홈으로</a></div></section>`);
    await (body || mod.default(root, ctx));
  } catch (e) { console.error(e); if ((e instanceof SyntaxError || /module|import/i.test(e?.message)) && await heal()) return; set(root, html`<section class="pg"><div class="empty" role="alert"><b>화면을 불러오지 못했습니다</b><button type="button" onclick="location.reload()">다시 시도</button></div></section>`); }
})();
