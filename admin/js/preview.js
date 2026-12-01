// 고객 화면 미리보기: 실제 고객용 홈페이지를 관리자 화면 안에서 그대로 둘러본다
import { $, $$, html, set } from '../../js/core/util.js';
import { SITE_MENU } from '../../js/core/model.js';

export default async function (box) {
  box.classList.add('view--pv');
  set(box, html`<div class="ph cust__top"><div><h1>홈페이지 미리보기</h1><p class="muted">지금 고객에게 공개된 화면입니다. 비공개 차량은 나오지 않습니다.</p></div>
    <div class="ph__btns"><div class="seg" role="group" aria-label="미리보기 크기"><button type="button" data-m="phone" aria-pressed="true">스마트폰</button><button type="button" data-m="pc" aria-pressed="false">PC</button></div>
      <select id="pvp" aria-label="화면 선택" style="width:auto"><option value="">HOME</option>${SITE_MENU.map(m => html`<option value="${m.path}">${m.label}</option>`)}</select><button class="btn" type="button" id="cre">새로고침</button><a class="btn" href="../?view=customer" target="_blank" rel="noopener">새 창으로 열기</a></div></div>
    <div class="cust"><div class="pv pv--phone"><iframe title="고객 화면" src="../"></iframe></div></div>`);
  const pv = $('.pv', box), fr = $('iframe', box);
  const fit = () => {
    if (!pv.classList.contains('pv--pc')) { fr.style.cssText = ''; return; }
    const k = Math.min(1, pv.clientWidth / 1280); fr.style.transform = `scale(${k})`; fr.style.height = `${pv.clientHeight / k}px`;
  };
  new ResizeObserver(fit).observe(pv);
  $$('[data-m]', box).forEach(b => { b.onclick = () => { $$('[data-m]', box).forEach(x => x.setAttribute('aria-pressed', x === b)); pv.className = `pv pv--${b.dataset.m}`; fit(); }; });
  $('#pvp', box).onchange = e => { fr.src = '../' + e.target.value; };
  $('#cre', box).onclick = () => { try { fr.contentWindow.location.reload(); } catch { fr.src = '../'; } };
}
