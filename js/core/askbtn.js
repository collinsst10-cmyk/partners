// ASK 버튼(공통): 무광 차콜 캡슐 + 시그니처 스파클(곡선 네 꼭지 별 3개) + 'ASK'. 스타일은 css/askbtn.css
import { html, raw } from './util.js';

// 곡선형 네 꼭지 별: 중심(x,y), 반지름 r. 꼭지 사이를 안쪽으로 휘게 그린다
const star = (x, y, r, c, cls) => {
  const k = r * 0.16, p = (a, b) => `${+(x + a).toFixed(2)} ${+(y + b).toFixed(2)}`;
  return `<path class="${cls}" fill="${c}" d="M${p(0, -r)}C${p(k, -k)} ${p(k, -k)} ${p(r, 0)}C${p(k, k)} ${p(k, k)} ${p(0, r)}C${p(-k, k)} ${p(-k, k)} ${p(-r, 0)}C${p(-k, -k)} ${p(-k, -k)} ${p(0, -r)}Z"/>`;
};
export const SPARKLE = raw(`<svg class="askb__ic" viewBox="0 0 24 24" aria-hidden="true">${star(10, 13.5, 8.5, '#D8BF87', 'askb__s1')}${star(19, 5.5, 3.6, '#F1DCAB', 'askb__s2')}${star(19.8, 18.6, 2.2, '#A88B59', 'askb__s3')}</svg>`);

// small: 낮은 헤더 줄(차량 첫 화면 브랜드 줄)용. 누르는 영역은 어느 크기든 44px 이상
export const askBtn = ({ small = false, attrs = 'data-askgo', label = 'ASK PARTNERS 질문하기' } = {}) =>
  html`<button type="button" class="askb${small ? ' askb--s' : ''}" ${raw(attrs)} aria-label="${label}">${SPARKLE}<span class="askb__t">ASK</span></button>`;
