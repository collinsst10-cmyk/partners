// 관리용 메뉴와 화면 연결. 메뉴를 추가하려면 이 파일에 한 줄을 더하고 화면 모듈을 만든다.
// [표시 이름, 주소, 화면 모듈, 화면에 넘길 값]. ['#글자']는 펼친 메뉴 안의 작은 구분 제목, 값의 boss:1은 대표에게만 보인다. hide:1 그룹은 사이드바에 없다
export const MENU = [
  { label: 'HOME', icon: 'M4 11l8-7 8 7v9H4z', items: [['HOME', '', 'dashboard']] },
  { label: '매물관리', icon: 'M3 15l2-6h14l2 6v4H3zM7 19v2M17 19v2', items: [['보유 차량', 'vehicles', 'vehicles'], ['신규 차량 등록', 'vehicles/new', 'editor'], ['판매 관리', 'vehicles/sales', 'sales'], ['매입 관리', 'vehicles/purchase', 'purchase'], ['판매 완료 차량', 'vehicles?f=sold', 'vehicles'], ['PARTNERS REPORT', 'report', 'report'], ['옵션 공통 사진', 'vehicles/optart', 'optart'], ['판매 문구 만들기', 'vehicles/copy', 'ai', { tab: 'copy' }]] },
  { label: '회원관리', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.500-6 8-6s8 2 8 6', items: [['#고객 상담'], ['고객 관리', 'crm', 'crm'], ['대표와 상담하기', 'customers/chat', 'consult'], ['구매 상담', 'customers/buy', 'customers', { type: 'buy' }], ['판매 상담', 'customers/sell', 'customers', { type: 'sell' }], ['방문·시승 예약', 'booking', 'booking'], ['희망 매물', 'customers/want', 'customers', { type: 'want' }], ['고객 맞춤 추천', 'proposals', 'proposals'], ['상담 지원', 'customers/assist', 'ai', { tab: 'talk' }], ['고객 이력', 'customers/history', 'history'],
    ['#MEMBERS'], ['회원 인증 (MEMBERS)', 'customers/members', 'members'], ['회원 요청 (견적·예약)', 'customers/member-req', 'members', { tab: 'req' }], ['회원 상품·혜택', 'customers/member-cat', 'members', { tab: 'cat' }], ['지인 추천', 'customers/member-ref', 'members', { tab: 'ref' }], ['회원 사업 분석', 'customers/member-stat', 'members', { tab: 'stat' }]] },
  { label: '데이터 분석', icon: 'M4 20V10M10 20V4M16 20v-7M21 20H3', items: [['#매물·매출'], ['매물별 성과', 'vehicles/perf', 'perf', { tab: 'list' }], ['차량별 관심도', 'vehicles/interest', 'interest'], ['매출 현황', 'finance', 'finance', { tab: 'sales', boss: 1 }], ['차량별 수익', 'finance/vehicles', 'finance', { tab: 'vehicles', boss: 1 }],
    ['#수요'], ['수요분석 개요', 'demand', 'demand', { tab: 'overview' }], ['모델별 수요', 'demand/models', 'demand', { tab: 'models' }], ['구매 전환 분석', 'demand/funnel', 'demand', { tab: 'funnel' }],
    ['#시장'], ['시장 현황', 'market', 'mkt', { tab: 'overview' }], ['시세 분석', 'market/prices', 'mkt', { tab: 'prices' }], ['경쟁 매물', 'market/rivals', 'mkt', { tab: 'rivals' }], ['재고 경쟁력', 'market/stock', 'mkt', { tab: 'stock' }],
    ['#유입'], ['홈페이지 유입 분석', 'marketing/traffic', 'marketing', { tab: 'traffic' }], ['유튜브 분석', 'marketing/youtube', 'marketing', { tab: 'youtube' }]] },
  // CONTENT STUDIO(v4.68): '영상 제작' 자리를 대체한다(메뉴 6개 유지). 계획 docs/CONTENT_STUDIO.md. v4.66 영상 제작 화면은 '매물 사진 영상' 도구로 남는다
  { label: 'CONTENT STUDIO', icon: 'M3 6h13v12H3zM16 10l5-3v10l-5-3', items: [['HOME', 'cs', 'cs', { tab: 'home' }], ['CREATE', 'cs/create', 'cs', { tab: 'create' }], ['LIBRARY', 'cs/library', 'cs', { tab: 'library' }], ['PUBLISH', 'cs/publish', 'cs', { tab: 'publish' }], ['ANALYTICS', 'cs/analytics', 'cs', { tab: 'analytics' }], ['SETTINGS', 'cs/settings', 'cs', { tab: 'settings' }],
    ['#도구'], ['매물 사진 영상', 'video', 'video']] },
  { label: '운영 관리', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2 1-2 4-2-.5-2 1.500-.5 2h-5l-.5-2-2-1.500-2 .5-2-4 2-1v-2l-2-1 2-4 2 .5 2-1.500.5-2h5l.5 2 2 1.500 2-.5 2 4-2 1z', items: [['#홈페이지'], ['HOME 화면 관리', 'home', 'home', { part: 'main' }], ['메뉴 관리', 'site/menus', 'sitemenus'], ['배너 관리', 'site/banners', 'home', { part: 'banner' }], ['차량 노출 관리', 'featured', 'featured'], ['업체 및 대표 소개 관리', 'site/about', 'dealer', { groups: [0, 2] }], ['유튜브 콘텐츠 관리', 'site/youtube', 'contents', { type: 'youtube' }], ['고객 후기 관리', 'site/reviews', 'contents', { type: 'review' }], ['자주 묻는 질문', 'site/faq', 'contents', { type: 'faq' }], ['상담 설정', 'site/consult', 'home', { part: 'consult' }], ['홈페이지 미리보기', 'site/preview', 'preview'],
    ['#설정'], ['업체 기본 정보', 'settings/company', 'dealer', { groups: [3] }], ['관리자 계정 및 권한', 'settings/accounts', 'accounts'], ['상담 채널 설정', 'settings/channels', 'dealer', { groups: [1] }], ['데이터 연동 설정', 'settings/data', 'integrations'], ['할부·구매 비용 기준', 'settings/loan', 'loanset'], ['AI 서비스 설정', 'settings/ai', 'ai', { tab: 'settings' }], ['개인정보 관리', 'settings/privacy', 'status', { tab: 'privacy' }], ['시스템 상태', 'settings/status', 'status', { tab: 'status' }], ['시스템 설정', 'settings', 'settings']] },
  // 메뉴에서 숨긴 화면(v4.66, 지우지 않음): 주소로는 그대로 열린다. 다시 보이려면 hide를 지우거나 위 그룹으로 옮긴다
  { hide: 1, label: '사진 편집', icon: 'M3 6h18v13H3zM3 16l5-5 4 4 3-3 6 6M15.5 10a1.5 1.5 0 1 0 0-.01', items: [['사진 편집', 'vehicles/studio', 'studio']] },
  { hide: 1, label: '매입 레이더', icon: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l7-7', items: [['전체 분석 매물', 'radar', 'radar', { tab: 'all' }], ['추천 매물', 'radar/picks', 'radar', { tab: 'picks' }], ['마감 임박 매물', 'radar/closing', 'radar', { tab: 'closing' }], ['관심 매물', 'radar/watch', 'radar', { tab: 'watch' }], ['매입 전략', 'radar/strategy', 'radar', { tab: 'strategy' }], ['매입 결과 비교', 'radar/results', 'radar', { tab: 'results' }], ['분석 제외 매물', 'radar/excluded', 'radar', { tab: 'excluded' }], ['데이터 출처 관리', 'radar/sources', 'radar', { tab: 'sources' }]] },
  { hide: 1, label: '데이터 분석', icon: '', items: [['재고 회전율', 'finance/turnover', 'finance', { tab: 'turnover', boss: 1 }], ['비용 관리', 'finance/costs', 'finance', { tab: 'costs', boss: 1 }], ['고객층 분석', 'demand/segments', 'demand', { tab: 'segments' }], ['구매 심리 분석', 'demand/psychology', 'demand', { tab: 'psychology' }], ['자체 고객 수요', 'demand/own', 'perf', { tab: 'fit' }], ['영업 전략 제안', 'demand/advice', 'perf', { tab: 'strategy' }], ['가격 변동 추이', 'market/trend', 'market', { tab: 'trend' }], ['매입 전략', 'market/buying', 'market', { tab: 'buying' }], ['API 연동 관리', 'market/api', 'mkt', { tab: 'api' }], ['콘텐츠별 성과', 'marketing/content', 'marketing', { tab: 'content' }], ['마케팅 전략', 'marketing/strategy', 'demand', { tab: 'strategy' }]] },
  { hide: 1, label: '운영 관리', icon: '', items: [['PARTNERS 이야기 관리', 'site/story', 'contents', { type: 'story' }], ['테슬라 가이드 관리', 'site/guide', 'contents', { type: 'guide' }], ['판매 사례 관리', 'site/cases', 'contents', { type: 'case' }]] },
];
// 메뉴에는 없지만 열 수 있는 화면
// 예전 '오늘의 업무' 주소는 통합된 HOME으로 연결한다
const HOME_ALIAS = [['HOME', 'today', 'dashboard', {}]];
const EXTRA = [['방문 예약 접수', 'customers/visit', 'customers', { type: 'visit' }], ['딜러 정보 관리', 'dealer', 'dealer', {}], ['홈페이지 미리보기', 'preview', 'preview', {}]];
const all = MENU.flatMap(g => g.items.filter(i => i[1] != null).map(i => ({ group: g.label, label: i[0], path: i[1], mod: i[2], p: i[3] || {} })));
export const ROUTES = [...all, ...HOME_ALIAS.map(i => ({ group: 'HOME', label: i[0], path: i[1], mod: i[2], p: i[3], home: true })), ...EXTRA.map(i => ({ group: '운영 관리', label: i[0], path: i[1], mod: i[2], p: i[3] }))];
export function resolve(hash) {
  const full = (hash || '#/').slice(2), [path, qs] = full.split('?'), q = new URLSearchParams(qs || '');
  const r = ROUTES.find(x => x.path === full) || ROUTES.find(x => x.path === path);
  if (r) return { ...r, q, id: null };
  const m = path.match(/^vehicles\/([a-z0-9]+)$/);
  if (m) return { group: '매물관리', label: '차량 수정', path: 'vehicles', mod: 'editor', p: {}, q, id: m[1] };
  return { ...ROUTES[0], q, id: null };
}
