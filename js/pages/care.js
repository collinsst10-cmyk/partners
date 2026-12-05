// 사후 관리: 출고 뒤 확인할 것, 보증 확인 방법, 정기 관리, 문제가 생겼을 때 연락 순서. 관리자가 등록한 '출고 이후 문의'·'보증' 자주 묻는 질문을 함께 보여준다
import { set, html } from '../core/util.js';
import * as api from '../core/public-api.js';
import { menuOn } from '../core/model.js';
import { article } from '../core/blocks.js';
import { ctaButtons, to } from '../core/site.js';

// 테슬라 공식 보증·점검 주기는 모델·연식·계약마다 다르다. 이 화면에는 숫자를 적지 않고 확인하는 곳을 안내한다
const FIRST = [
  ['테슬라 앱에 내 차 추가', '소유자 변경이 끝나면 테슬라 계정에 차량이 보이는지 확인합니다. 안 보이면 구매 서류를 준비해 상담해 주세요.'],
  ['키 등록', '폰 키와 키 카드를 내 계정으로 등록하고, 이전 소유자 키가 남아 있지 않은지 차량 화면 잠금 메뉴에서 확인합니다.'],
  ['보험과 명의', '보험 가입과 자동차 등록증의 명의가 내 이름인지 확인합니다.'],
  ['소프트웨어와 충전 설정', '최신 소프트웨어인지, 충전 한도와 예약 충전이 생활에 맞게 설정되어 있는지 봅니다.'],
];
const ROUTINE = [
  ['타이어', '공기압은 자주, 위치 교환과 마모 상태는 주기적으로 확인합니다.'],
  ['실내 공기 필터·에어컨', '교체 주기는 모델과 연식마다 다릅니다.'],
  ['브레이크', '회생 제동으로 패드는 덜 닳지만 브레이크액 점검은 필요합니다.'],
  ['충전 습관', '일상은 완속 충전, 충전 한도는 생활에 맞게. 배터리 상태 관리에 도움이 됩니다.'],
];
const STEPS = [
  ['고장·경고가 뜨면', '테슬라 앱 [서비스]에서 증상과 사진을 남기고 예약합니다. 보증 대상이면 테슬라 서비스에서 처리합니다.'],
  ['어디로 가야 할지 모르겠으면', '먼저 저희에게 물어보세요. 구매한 차량 정보를 알고 있어 빠르게 안내합니다.'],
  ['사고·긴급 상황', '안전한 곳으로 이동한 뒤 보험사 긴급 출동과 테슬라 앱 [로드사이드 지원]을 이용합니다.'],
];
const dl = rows => html`<dl class="checks">${rows.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`;

export default async function (root, { home, dealer }) {
  const faq = await api.getContents('faq').catch(e => { console.error(e); return []; });
  const qa = faq.filter(x => ['출고 이후 문의', '보증'].includes(x.category));
  const chat = menuOn(home, 'chat');
  set(root, html`<section class="pg"><div class="pg__head"><h1>사후 관리</h1><p class="lead-p">차를 받은 뒤에도 함께합니다. 궁금한 점이나 문제가 생기면 언제든 먼저 물어보세요.</p></div>
    <nav class="chips" aria-label="사후 관리 주제"><a href="#c1">출고 직후</a><a href="#c2">보증 확인</a><a href="#c3">정기 관리</a><a href="#c4">문제가 생기면</a></nav>
    <section class="gsec" id="c1"><h2>출고 직후 확인할 것</h2>${dl(FIRST)}</section>
    <section class="gsec" id="c2"><h2>보증 확인</h2>${dl([['남은 보증 기간', '테슬라 기본 보증과 배터리·구동장치 보증은 차량마다 남은 기간과 거리가 다릅니다. 테슬라 앱 또는 테슬라 서비스센터에서 차대번호로 확인할 수 있습니다.'], ['구매 때 받은 정보', '차량 리포트에 적힌 확인 값과 서류는 보관해 두세요. 정비나 보증 상담 때 필요합니다.']])}</section>
    <section class="gsec" id="c3"><h2>정기 관리</h2>${dl(ROUTINE)}<p class="muted">점검 주기는 테슬라 앱 또는 차량 설명서의 기준을 따릅니다.</p></section>
    <section class="gsec" id="c4"><h2>문제가 생기면</h2>${dl(STEPS)}</section>
    ${qa.length ? html`<section class="gsec" id="faq"><h2>자주 묻는 질문</h2>${qa.map(article)}</section>` : ''}
    <aside class="wantbox"><div><h2>구매 고객 사후 상담</h2><p>차량 번호나 구매한 차를 알려 주시면 더 빠르게 안내합니다.</p></div><div class="ctas">${chat ? html`<a class="btn btn--light" href="${to('chat/')}">대표와 상담하기</a>` : ''}${ctaButtons(dealer, home)}<a class="btn btn--line" href="${to('contact/')}">문의 남기기</a></div></aside></section>`);
}
