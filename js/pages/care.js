// 사후 관리: 주제를 2열 카드로 고르고, 누르면 그 주제의 할 일을 본다(주소 #주제, 뒤로 가기로 목록).
// 테슬라 보증·점검 주기·충전 권장값은 모델·연식·배터리·계약마다 다르다. 숫자를 적지 않고 확인하는 곳을 안내한다
import { $, set, html, raw } from '../core/util.js';
import * as api from '../core/public-api.js';
import { menuOn } from '../core/model.js';
import { article } from '../core/blocks.js';
import { ctaButtons, to } from '../core/site.js';

const I = {
  first: '<path d="M9 5h10M9 12h10M9 19h10"/><path d="M4 5l1 1 2-2M4 12l1 1 2-2M4 19l1 1 2-2"/>',
  owner: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 18.5h3"/><circle cx="12" cy="10" r="2.5"/>',
  warranty: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  fsd: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3.5v6M5 15.5l5-2.5M19 15.5l-5-2.5"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10.5v3M6.5 10v4M10 10v4"/>',
  charge: '<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>',
  service: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5"/><path d="M14.5 6.5L17 4l3 3-2.5 2.5"/>',
  ota: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
};
// [주소, 제목, 한 줄 설명, 할 일 [제목, 설명][], 확인하는 곳]
const TOPICS = [
  ['first', '첫 주 체크리스트', '키·센트리·내 설정', [
    ['폰 키·키 카드 등록', '내 휴대폰과 키 카드를 등록하고, 차량 화면 [잠금] 메뉴의 키 목록에 이전 소유자 키가 남아 있지 않은지 확인합니다.'],
    ['운전자 프로필', '시트·미러·핸들 위치를 내 프로필로 저장합니다.'],
    ['센트리 모드·대시캠', '녹화용 USB 저장장치가 꽂혀 있는지, 센트리 모드를 쓸지 정합니다.'],
    ['PIN 주행', '필요하면 [안전] 메뉴에서 PIN 주행을 켜 둡니다.'],
    ['타이어 공기압', '차량 화면에 표시되는 공기압이 권장값 안인지 봅니다.'],
  ], '처음 일주일 안에 해 두면 좋습니다. 막히는 곳이 있으면 바로 물어보세요.'],
  ['owner', '명의·앱 이전', '계정에 내 차 추가', [
    ['자동차 등록증 명의', '이전 등록이 끝나면 등록증과 보험의 명의가 내 이름인지 확인합니다.'],
    ['테슬라 계정에 차량 추가', '테슬라 계정에서 소유권 이전을 요청하고 안내하는 서류를 올리면, 확인 후 앱에 차가 보입니다.'],
    ['이전 소유자 연결 정리', '이전 소유자 계정과 키가 남아 있으면 앱과 차량 화면에서 정리합니다.'],
  ], '필요 서류와 절차는 테슬라 고객지원 안내를 따릅니다.'],
  ['warranty', '보증 확인', '남은 기간·범위', [
    ['기본·배터리 보증', '기본 보증과 배터리·구동장치 보증은 차량마다 남은 기간과 거리가 다릅니다. 차대번호로 테슬라 서비스에 확인합니다.'],
    ['구매 서류 보관', '차량 리포트와 확인 값, 계약 서류는 보관해 두세요. 정비나 보증 상담 때 필요합니다.'],
  ], '테슬라 앱 [서비스] 또는 테슬라 서비스센터에서 확인합니다.'],
  ['fsd', 'FSD·옵션 확인', '옵션 그대로인지', [
    ['소프트웨어 옵션', '구매 때 확인한 FSD·EAP 등 옵션이 내 계정에서도 그대로인지 차량 화면 [소프트웨어] → [추가 차량 정보]에서 봅니다.'],
    ['앱 업그레이드 메뉴', '앱 [업그레이드]에서 이미 포함된 기능과 구매 가능한 기능을 비교합니다.'],
    ['다르면 바로 연락', '차량 리포트와 다르면 화면을 찍어 바로 알려 주세요.'],
  ], '옵션 표시는 소유권 이전 뒤 계정에 반영된 상태로 확인합니다.'],
  ['battery', '배터리·충전 습관', '오래 쓰는 충전 방법', [
    ['충전 한도', '배터리 종류에 따라 권장 충전 한도가 다릅니다. 차량 충전 화면에 나오는 권장 구간을 따릅니다.'],
    ['일상은 완속 위주', '급속 충전은 필요할 때, 평소에는 집·회사 완속 충전이 편하고 배터리에도 무리가 적습니다.'],
    ['오래 세워 둘 때', '오래 세워 둘 때는 충전기를 꽂아 두거나 적당한 잔량을 남겨 둡니다.'],
  ], '배터리 상태가 궁금하면 테슬라 서비스에 진단을 요청할 수 있습니다.'],
  ['charge', '충전', '집 충전기·슈퍼차저', [
    ['집 충전기', '아파트는 관리사무소에 설치 가능 여부와 전기 용량을 먼저 확인합니다.'],
    ['슈퍼차저', '테슬라 앱에서 위치·혼잡도·요금을 보고, 결제 수단을 등록해 둡니다.'],
    ['다른 충전기', '외부 급속 충전기는 내 차 충전구 형식에 맞는지 확인합니다. 필요한 어댑터는 테슬라에 문의합니다.'],
  ], '요금과 충전소 정보는 앱에서 최신으로 확인합니다.'],
  ['service', '정비·소모품', '앱으로 서비스 예약', [
    ['서비스 예약', '테슬라 앱 [서비스]에서 증상과 사진을 남기고 예약합니다. 간단한 정비는 찾아오는 서비스가 가능한 경우도 있습니다.'],
    ['소모품', '타이어 위치 교환·마모, 실내 공기 필터, 와이퍼, 브레이크액 점검을 챙깁니다.'],
  ], '점검 주기는 테슬라 앱 또는 차량 설명서의 기준을 따릅니다.'],
  ['ota', '보험·리콜·업데이트', '놓치기 쉬운 것들', [
    ['보험', '명의와 운전자 범위가 맞는지, 긴급 출동 연락처를 저장해 둡니다.'],
    ['리콜', '자동차리콜센터(car.go.kr)에서 차대번호로 내 차 리콜 여부를 조회할 수 있습니다.'],
    ['소프트웨어 업데이트', '집 Wi-Fi에 연결해 두면 업데이트를 받기 쉽습니다. 업데이트 알림이 오면 주차 중에 설치합니다.'],
  ], '리콜 조치는 테슬라 서비스센터에서 받습니다.'],
];
const STEPS = [
  ['고장·경고가 뜨면', '테슬라 앱 [서비스]에서 증상과 사진을 남기고 예약합니다. 보증 대상이면 테슬라 서비스에서 처리합니다.'],
  ['어디로 가야 할지 모르겠으면', '먼저 저희에게 물어보세요. 구매한 차량 정보를 알고 있어 빠르게 안내합니다.'],
  ['사고·긴급 상황', '안전한 곳으로 이동한 뒤 보험사 긴급 출동과 테슬라 앱 [로드사이드 지원]을 이용합니다.'],
];
const dl = rows => html`<dl class="checks">${rows.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`;
const ico = k => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`);
const arrow = raw('<svg class="topic__go" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>');

export default async function (root, { home, dealer }) {
  const faq = await api.getContents('faq').catch(e => { console.error(e); return []; });
  const qa = faq.filter(x => ['출고 이후 문의', '보증'].includes(x.category));
  const chat = menuOn(home, 'chat');
  const help = html`<aside class="wantbox"><div><h2>구매 고객 사후 상담</h2><p>차량 번호나 구매한 차를 알려 주시면 더 빠르게 안내합니다.</p></div><div class="ctas">${chat ? html`<a class="btn btn--light" href="${to('chat/')}">대표와 상담하기</a>` : ''}${ctaButtons(dealer, home)}<a class="btn btn--line" href="${to('contact/')}">문의 남기기</a></div></aside>`;
  const list = () => html`<section class="pg"><div class="pg__head"><h1>사후 관리</h1><p class="lead-p">차를 받은 뒤 필요한 것을 골라 보세요. 궁금한 점은 언제든 먼저 물어보세요.</p></div>
    <nav class="topics" aria-label="사후 관리 주제">${TOPICS.map(([k, t, s], i) => html`<a href="#${k}" class="topic${i ? '' : ' is-key'}"><span class="topic__ic">${ico(k)}</span><b>${t}</b><small>${s}</small>${arrow}</a>`)}</nav>
    <section class="gsec"><h2>문제가 생기면</h2>${dl(STEPS)}</section>
    ${qa.length ? html`<section class="gsec" id="faq"><h2>자주 묻는 질문</h2>${qa.map(article)}</section>` : ''}${help}</section>`;
  const detail = i => { const [k, t, s, rows, where] = TOPICS[i], next = TOPICS[(i + 1) % TOPICS.length];
    return html`<section class="pg topic-d"><a class="topic-d__back" href="#">‹ 사후 관리</a><div class="topic-d__head"><span class="topic__ic">${ico(k)}</span><div><h1>${t}</h1><p>${s}</p></div></div>
      ${dl(rows)}<p class="topic-d__where">${where}</p>
      <a class="topic-d__next" href="#${next[0]}"><small>다음 주제</small><b>${next[1]}</b>${arrow}</a>${help}</section>`; };
  let y = 0;
  const draw = () => {
    const i = TOPICS.findIndex(x => x[0] === location.hash.slice(1));
    if (i < 0) { set(root, list()); scrollTo({ top: y, behavior: 'instant' }); }
    else { if (!$('.topic-d', root)) y = scrollY; set(root, detail(i)); scrollTo({ top: 0, behavior: 'instant' }); }
    document.title = (i < 0 ? '사후 관리' : TOPICS[i][1] + ' · 사후 관리') + ' | PARTNERS';
  };
  // 목록으로: 주제에서 들어왔으면 뒤로 가기, 바로 열었으면 주소만 비운다
  root.addEventListener('click', e => { if (e.target.closest('.topic-d__back')) { e.preventDefault(); if (history.state?.care) history.back(); else { history.replaceState(null, '', location.pathname + location.search); draw(); } } });
  root.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]:not(.topic-d__back)'); if (!a) return; e.preventDefault(); if (!$('.topic-d', root)) y = scrollY; history.pushState({ care: 1 }, '', a.getAttribute('href')); draw(); });
  addEventListener('popstate', draw);
  draw();
}
