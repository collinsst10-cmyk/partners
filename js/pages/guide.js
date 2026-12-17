import { set, html } from '../core/util.js';
import * as api from '../core/public-api.js';
import { GUIDE_CATS, FAQ_CATS } from '../core/model.js';
import { article } from '../core/blocks.js';
import { ctaButtons, to } from '../core/site.js';
// 홈에서 이미 확정한 확인 기준. 등록한 글이 없어도 항상 보여준다
const CHECK = [['배터리 잔존 용량', '출고 시 대비 현재 사용 가능한 용량을 봅니다. 같은 연식, 같은 주행거리라도 충전 습관에 따라 남은 용량은 다릅니다.'], ['급속 충전 비율', '슈퍼차저와 완속 충전 사용 이력을 확인합니다.'], ['하드웨어와 옵션', 'HW3·HW4, EAP·FSD 적용 여부, 제조 공장을 차량에서 직접 확인합니다.'], ['사고와 하부 상태', '보험 이력과 배터리 팩 하부 손상을 확인합니다.']];
export default async function (root, { home, dealer }) {
  let list = [], faq = [], failed = false; try { [list, faq] = await Promise.all([api.getContents('guide'), api.getContents('faq').catch(() => [])]); } catch (e) { console.error(e); failed = true; }
  const cats = GUIDE_CATS.filter(c => list.some(x => x.category === c)), rest = list.filter(x => !GUIDE_CATS.includes(x.category));
  set(root, html`<section class="pg"><div class="fp"><div class="pg__head"><h1>테슬라 가이드</h1></div>
    <section class="gsec"><h2>중고 테슬라, 먼저 볼 네 가지</h2><dl class="checks">${CHECK.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></section>
    ${cats.length > 1 ? html`<nav class="chips" aria-label="가이드 주제">${cats.map((c, i) => html`<a href="#g${i}">${c}</a>`)}</nav>` : ''}</div>
    ${cats.map((c, i) => html`<section class="gsec fp" id="g${i}"><h2>${c}</h2>${list.filter(x => x.category === c).map(article)}</section>`)}
    ${rest.length ? html`<section class="gsec fp">${rest.map(article)}</section>` : ''}
    ${faq.length ? html`<section class="gsec fp" id="faq"><h2>자주 묻는 질문</h2>${FAQ_CATS.filter(c => faq.some(x => x.category === c)).map(c => html`<h3 class="pg__sub">${c}</h3>${faq.filter(x => x.category === c).map(article)}`)}</section>` : ''}
    ${failed ? html`<p class="muted">가이드 글을 불러오지 못했습니다.</p>` : ''}
    <aside class="wantbox fp-end"><div><h2>더 궁금한 점이 있나요</h2><p>테슬라 전문 담당자가 직접 답합니다.</p></div><div class="ctas">${ctaButtons(dealer, home)}<a class="btn btn--line" href="${to('find/')}">나에게 맞는 차 찾기</a><a class="btn btn--line" href="${to('cars/')}">판매 차량 보기</a></div></aside></section>`);
}
