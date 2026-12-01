// 고객 화면 미리보기: 실제 고객용 홈페이지를 관리자 화면 안에서 그대로 둘러본다
import { $, $$, html, set } from '../../js/core/util.js';
import { SITE_MENU } from '../../js/core/model.js';
import { deviceFrame, deviceSeg } from './ui.js';
import { demo } from '../../js/core/demo-flag.js';

export default async function (box) {
  box.classList.add('view--pv');
  set(box, html`<div class="ph cust__top"><div><h1>홈페이지 미리보기</h1><p class="muted" id="pvt"></p></div>
    <div class="ph__btns">${demo ? '' : html`<div class="seg" role="group" aria-label="보여 줄 자료"><button type="button" data-dm="0" aria-pressed="true">실제 자료</button><button type="button" data-dm="1" aria-pressed="false">예시 자료</button></div>`}${deviceSeg()}
      <select id="pvp" aria-label="화면 선택" style="width:auto"><option value="">HOME</option>${SITE_MENU.map(m => html`<option value="${m.path}">${m.label}</option>`)}</select><button class="btn" type="button" id="cre">새로고침</button><a class="btn" id="cnew" href="../?view=customer" target="_blank" rel="noopener">새 창으로 열기</a></div></div>
    <div class="cust"></div>`);
  const fr = deviceFrame($('.cust', box), $('.seg--dv', box), '../'); let dm = demo ? '1' : '0';
  const open = () => { fr.src = `../${$('#pvp', box).value}?demo=${dm}`; };
  const say = () => { $('#pvt', box).textContent = dm === '1' ? '차량과 후기 등을 등록했을 때의 예시입니다. 실제 판매 차량이 아니며 고객에게는 나오지 않습니다.' : '지금 고객에게 공개된 화면입니다. 비공개 차량은 나오지 않습니다.'; $$('[data-dm]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.dm === dm)); $('#cnew', box).href = `../?view=customer&demo=${dm}`; };
  $$('[data-dm]', box).forEach(b => { b.onclick = () => { dm = b.dataset.dm; say(); open(); }; }); say();
  $('#pvp', box).onchange = open;
  $('#cre', box).onclick = () => { try { fr.contentWindow.location.reload(); } catch { fr.src = '../'; } };
}
