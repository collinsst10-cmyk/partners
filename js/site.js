// 고객용 하위 화면의 진입점
import { $, set, html } from './core/util.js';
import { boot } from './core/site.js';
import { menuOn } from './core/model.js';

const page = document.body.dataset.page, root = $('#root');
(async () => {
  try {
    const ctx = await boot(page);
    document.title = document.title.replaceAll('PARTNERS', ctx.home.brandName);
    if (!menuOn(ctx.home, page)) return set(root, html`<section class="pg"><div class="empty"><b>준비 중인 화면입니다</b><a class="btn btn--light" href="../">홈으로</a></div></section>`);
    await (await import(`./pages/${page}.js`)).default(root, ctx);
  } catch (e) { console.error(e); set(root, html`<section class="pg"><div class="empty" role="alert"><b>화면을 불러오지 못했습니다</b><button type="button" onclick="location.reload()">다시 시도</button></div></section>`); }
})();
