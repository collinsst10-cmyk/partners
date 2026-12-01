import { $, set, html } from '../core/util.js';
import { leadForm } from '../core/leadform.js';
export default function (root, ctx) {
  set(root, html`<section class="pg pg--form"><div class="pg__head"><h1>내 차 판매</h1><p class="lead-p">테슬라만 다루는 담당자가 배터리와 옵션까지 보고 가격을 제안합니다.</p></div>
    <ol class="steps steps--sm"><li><h3>차량 등록</h3><p>모델과 연식, 주행거리를 알려주세요</p></li><li><h3>방문 진단</h3><p>배터리와 옵션, 외관을 확인합니다</p></li><li><h3>가격 제안</h3><p>진단 결과를 근거로 가격을 드립니다</p></li><li><h3>명의 이전</h3><p>대금 지급과 이전 서류를 처리합니다</p></li></ol>
    <h2 class="pg__sub">매입 견적 요청</h2><div id="lf"></div></section>`);
  leadForm($('#lf'), 'sell', ctx);
}
