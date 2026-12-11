// 차량 상세 보조: 판매 완료 안내의 '비슷한 차량' 버튼, 가격 비교(시세) 표시
import { $, html, num, man } from './util.js';
import { to } from './site.js';


export function enhance(root, { vehicle: v }) {
  if (v?.status === 'sold') sold(root, v);
}
function sold(root, v) {
  const b = $('.soldbox', root); if (!b || $('[data-want]', b)) return;
  b.insertAdjacentHTML('beforeend', String(html`<p class="soldbox__want"><a class="btn btn--line" data-want href="${to(`contact/?type=want&model=${encodeURIComponent(v.model)}&trim=${encodeURIComponent(v.trim)}`)}">비슷한 차량 추천 요청</a></p>`));
}

export function valueBox(v, x) {
  const lo = Math.min(x.lo, v.price), hi = Math.max(x.hi, v.price), p = k => hi > lo ? Math.round((k - lo) / (hi - lo) * 100) : 50;
  const kind = x.kind === 'deal' ? '실거래가' : '판매 희망가(호가)';
  return html`<section class="sec val"><h2>가격 비교</h2>
    <div class="val__bar" role="img" aria-label="비교 매물 ${num(x.lo)}만원부터 ${num(x.hi)}만원, 이 차량 ${num(v.price)}만원"><i style="left:${p(x.lo)}%;right:${100 - p(x.hi)}%"></i><b style="left:${p(v.price)}%"></b></div>
    <dl class="rows"><div><dt>이 차량</dt><dd><b>${man(v.price)}</b></dd></div><div><dt>비교 범위</dt><dd>${num(x.lo)}~${num(x.hi)}만원</dd></div><div><dt>중앙값 / 평균</dt><dd>${num(Math.round(x.med))}만원 / ${num(Math.round(x.avg))}만원</dd></div><div><dt>비교 자료</dt><dd>${x.n}건, ${kind}</dd></div><div><dt>기준일</dt><dd>${x.asOf}</dd></div><div><dt>출처</dt><dd>${x.sources}</dd></div><div><dt>비교 조건</dt><dd>${x.cond}</dd></div></dl>
    <p class="muted">${x.kind === 'deal' ? '확인된 거래 가격이며' : '판매 희망 가격이라 실제 거래 가격과 다를 수 있으며'}, 차량 상태와 옵션에 따라 차이가 납니다.</p></section>`;
}
