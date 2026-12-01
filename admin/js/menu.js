// 관리용 메뉴와 화면 연결. 메뉴를 추가하려면 이 파일에 한 줄을 더하고 화면 모듈을 만든다.
// [표시 이름, 주소, 화면 모듈, 화면에 넘길 값]
export const MENU = [
  { label: 'HOME', icon: 'M4 11l8-7 8 7v9H4z', items: [['사업 대시보드', '', 'dashboard']] },
  { label: '차량 관리', icon: 'M3 15l2-6h14l2 6v4H3zM7 19v2M17 19v2', items: [['보유 차량', 'vehicles', 'vehicles'], ['신규 차량 등록', 'vehicles/new', 'editor'], ['판매 관리', 'vehicles/sales', 'sales'], ['매입 관리', 'vehicles/purchase', 'purchase'], ['판매 완료 차량', 'vehicles?f=sold', 'vehicles']] },
  { label: '고객 관리', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.500-6 8-6s8 2 8 6', items: [['구매 상담', 'customers/buy', 'customers', { type: 'buy' }], ['판매 상담', 'customers/sell', 'customers', { type: 'sell' }], ['방문 예약', 'customers/visit', 'customers', { type: 'visit' }], ['희망 매물', 'customers/want', 'customers', { type: 'want' }], ['고객 이력', 'customers/history', 'history']] },
  { label: '수요분석', icon: 'M4 20V10M10 20V4M16 20v-7M21 20H3', items: [['수요분석 개요', 'demand', 'demand', { tab: 'overview' }], ['고객층 분석', 'demand/segments', 'demand', { tab: 'segments' }], ['구매 심리 분석', 'demand/psychology', 'demand', { tab: 'psychology' }], ['모델별 수요', 'demand/models', 'demand', { tab: 'models' }], ['구매 전환 분석', 'demand/funnel', 'demand', { tab: 'funnel' }]] },
  { label: '중고차 시장분석', icon: 'M3 17l6-6 4 4 8-9M15 6h6v6', items: [['시장 매물 현황', 'market', 'market', { tab: 'listings' }], ['테슬라 시세 분석', 'market/prices', 'market', { tab: 'prices' }], ['가격 변동 추이', 'market/trend', 'market', { tab: 'trend' }], ['매입 전략', 'market/buying', 'market', { tab: 'buying' }]] },
  { label: '매출 및 손익', icon: 'M4 5h16v14H4zM4 10h16M9 15h6', items: [['매출 현황', 'finance', 'finance', { tab: 'sales' }], ['차량별 수익', 'finance/vehicles', 'finance', { tab: 'vehicles' }], ['재고 회전율', 'finance/turnover', 'finance', { tab: 'turnover' }], ['비용 관리', 'finance/costs', 'finance', { tab: 'costs' }]] },
  { label: '마케팅 분석', icon: 'M4 10v4h4l7 5V5l-7 5zM19 9v6', items: [['유튜브 분석', 'marketing/youtube', 'marketing', { tab: 'youtube' }], ['홈페이지 유입 분석', 'marketing/traffic', 'marketing', { tab: 'traffic' }], ['콘텐츠별 성과', 'marketing/content', 'marketing', { tab: 'content' }], ['마케팅 전략', 'marketing/strategy', 'demand', { tab: 'strategy' }]] },
  { label: '홈페이지 관리', icon: 'M4 5h16v14H4zM4 9h16M9 9v10', items: [['HOME 화면 관리', 'home', 'home', { part: 'main' }], ['메뉴 관리', 'site/menus', 'sitemenus'], ['배너 관리', 'site/banners', 'home', { part: 'banner' }], ['차량 노출 관리', 'featured', 'featured'], ['업체 및 대표 소개 관리', 'site/about', 'dealer', { groups: [0, 2] }], ['PARTNERS 이야기 관리', 'site/story', 'contents', { type: 'story' }], ['테슬라 가이드 관리', 'site/guide', 'contents', { type: 'guide' }], ['유튜브 콘텐츠 관리', 'site/youtube', 'contents', { type: 'youtube' }], ['고객 후기 관리', 'site/reviews', 'contents', { type: 'review' }], ['상담 설정', 'site/consult', 'home', { part: 'consult' }], ['홈페이지 미리보기', 'site/preview', 'preview']] },
  { label: '사업 설정', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2 1-2 4-2-.5-2 1.500-.5 2h-5l-.5-2-2-1.500-2 .5-2-4 2-1v-2l-2-1 2-4 2 .5 2-1.500.5-2h5l.5 2 2 1.500 2-.5 2 4-2 1z', items: [['업체 기본 정보', 'settings/company', 'dealer', { groups: [3] }], ['관리자 계정 및 권한', 'settings/accounts', 'accounts'], ['상담 채널 설정', 'settings/channels', 'dealer', { groups: [1] }], ['데이터 연동 설정', 'settings/data', 'integrations'], ['시스템 설정', 'settings', 'settings']] },
];
// 메뉴에는 없지만 열 수 있는 화면
const EXTRA = [['딜러 정보 관리', 'dealer', 'dealer', {}], ['홈페이지 미리보기', 'preview', 'preview', {}]];
const all = MENU.flatMap(g => g.items.map(i => ({ group: g.label, label: i[0], path: i[1], mod: i[2], p: i[3] || {} })));
export const ROUTES = [...all, ...EXTRA.map(i => ({ group: '사업 설정', label: i[0], path: i[1], mod: i[2], p: i[3] }))];
export function resolve(hash) {
  const full = (hash || '#/').slice(2), [path, qs] = full.split('?'), q = new URLSearchParams(qs || '');
  const r = ROUTES.find(x => x.path === full) || ROUTES.find(x => x.path === path);
  if (r) return { ...r, q, id: null };
  const m = path.match(/^vehicles\/([a-z0-9]+)$/);
  if (m) return { group: '차량 관리', label: '차량 수정', path: 'vehicles', mod: 'editor', p: {}, q, id: m[1] };
  return { ...ROUTES[0], q, id: null };
}
