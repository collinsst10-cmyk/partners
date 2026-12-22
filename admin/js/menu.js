// 관리용 메뉴와 화면 연결(v4.70). 왼쪽 검정 아이콘 바 = 그룹, 옆 흰 판 = 그룹의 하위 메뉴(아이콘 타일), 화면 위 탭 = 타일 안의 세부 화면.
// 타일: [표시 이름, 주소, 화면 모듈, 화면에 넘길 값, 아이콘] 또는 { t: 이름, i: 아이콘, boss, kids: [[이름, 주소, 모듈, 값], ...] }(kids는 화면 위 탭).
// 값의 boss:1은 대표에게만 보인다. hide:1 그룹은 메뉴에 없고 주소로만 열린다(값의 tile = 선택 표시할 타일 이름).
export const ICON = {
  home: 'M4 11l8-7 8 7v9H4z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
  buy: 'M12 3v12M7 10l5 5 5-5M4 21h16', doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6', photo: 'M3 6h18v13H3zM3 16l5-5 4 4 3-3 6 6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.500-6 8-6s8 2 8 6', inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
  cal: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4', chat: 'M4 5h16v11H9l-5 4z', card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  trend: 'M3 17l6-6 4 4 8-9M15 6h6v6', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  staff: 'M4 4h16v16H4zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM7.500 17c.5-2 2.200-3 4.500-3s4 1 4.500 3', people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 .5 3 2 3 5', bars: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  inflow: 'M14 4h6v16h-6M3 12h11M10 8l4 4-4 4', won: 'M4 7l3 10 3-10 3 10 3-10M3 11h18', site: 'M4 5h16v14H4zM4 9h16M9 9v10',
  pages: 'M5 4h14v16H5zM9 8h6M9 12h6M9 16h4', screen: 'M3 4h18v12H3zM8 20h8M12 16v4', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2 1-2 4-2-.5-2 1.500-.5 2h-5l-.5-2-2-1.500-2 .5-2-4 2-1v-2l-2-1 2-4 2 .5 2-1.500.5-2h5l.5 2 2 1.500 2-.5 2 4-2 1z', video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3', plus: 'M12 5v14M5 12h14', lib: 'M4 4h5v16H4zM11 4h4v16h-4zM17 5l3 .8-3.6 14.5-3-.8z', send: 'M12 19V5M5 12l7-7 7 7',
};
// 아이콘 바 전용 그림(v4.90): 매물관리 = 차, 회원관리 = 여러 회원, 콘텐츠 = 유튜브 + 인스타그램 로고(채움 모양이라 path 하나로는 못 그린다)
ICON.car = 'M3.5 16.5H3a1 1 0 0 1-1-1v-2.6a1.5 1.5 0 0 1 1.1-1.4L6 10.6l2.6-3a2 2 0 0 1 1.5-.6h4.6a2 2 0 0 1 1.5.7l2.3 2.9 2.4.6a1.5 1.5 0 0 1 1.1 1.4v3.5a1 1 0 0 1-1 1h-.5M9.5 16.5h5M6 10.6h14M7 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z';
ICON.members = 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5.5 20c0-3.300 2.900-5.500 6.500-5.500s6.500 2.200 6.500 5.500M5.500 11.500a2.500 2.500 0 1 1 1.500-4.500M2 18c0-2.200 1.300-3.700 3.300-4.200M18.500 11.500a2.500 2.500 0 1 0-1.500-4.500M22 18c0-2.200-1.300-3.700-3.300-4.200';
// v5.4 매물관리 하위 메뉴: 판매 = 계약서에 완료 체크(가격·상태·판매 완료), 매입 = 지폐(사용자 지정), 옵션 사진 = 사진 여러 장
ICON.deal = 'M6 3h9l4 4v14H6zM14 3v5h5M9 14l2 2 4-4.500M9 18.500h3';
ICON.money = 'M2 6h20v12H2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM5.500 12h.01M18.500 12h.01';
ICON.gallery = 'M7 7h14v12H7zM4 16V4h13M7 16l4-4 3 3 2-2 5 5M16.500 10.500h.01';
// v5.30 AUTOMATION: 순환 화살표 + 번개(자동 실행)
ICON.auto = 'M20 12a8 8 0 0 1-14.5 4.7M4 12a8 8 0 0 1 14.5-4.7M18.500 3v4.300h-4.300M5.500 21v-4.300h4.300M12.500 8l-2.500 4h4l-2.500 4';
// v5.60 AI AGENT: 사람 + 완료 체크(놓친 연락 없이 처리)
ICON.agent = 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5 1.500 0 2.900.400 4 1.200M15 17l2 2 4-4.500';
ICON.spark = 'M10 3c.6 3.9 2.1 5.4 6 6-3.9.6-5.4 2.1-6 6-.6-3.9-2.1-5.4-6-6 3.9-.6 5.4-2.1 6-6zM18 14c.3 1.8 1 2.5 2.8 2.8-1.8.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.3 2.5-1 2.8-2.8z';
// v5.4 톱니바퀴를 더 정교한 모양으로(사용자 요청)
ICON.gear = 'M12.220 2h-.440a2 2 0 0 0-2 2v.180a2 2 0 0 1-1 1.730l-.430.250a2 2 0 0 1-2 0l-.150-.080a2 2 0 0 0-2.730.730l-.220.380a2 2 0 0 0 .730 2.730l.150.100a2 2 0 0 1 1 1.720v.510a2 2 0 0 1-1 1.740l-.150.090a2 2 0 0 0-.730 2.730l.220.380a2 2 0 0 0 2.730.730l.150-.080a2 2 0 0 1 2 0l.430.250a2 2 0 0 1 1 1.730V20a2 2 0 0 0 2 2h.440a2 2 0 0 0 2-2v-.180a2 2 0 0 1 1-1.730l.430-.250a2 2 0 0 1 2 0l.150.080a2 2 0 0 0 2.730-.730l.220-.390a2 2 0 0 0-.730-2.730l-.150-.080a2 2 0 0 1-1-1.740v-.500a2 2 0 0 1 1-1.740l.150-.090a2 2 0 0 0 .730-2.730l-.220-.380a2 2 0 0 0-2.730-.730l-.150.080a2 2 0 0 1-2 0l-.430-.250a2 2 0 0 1-1-1.730V4a2 2 0 0 0-2-2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z';
// v5.4 회원관리 = 회원증(사람 + 정보 줄): 회원 명단을 관리하는 느낌
ICON.memcard = 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8.500 12a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400zM5 16.500c.400-1.700 1.800-2.700 3.500-2.700s3.100 1 3.500 2.700M14.500 9.500h4.500M14.500 12.500h4.500M14.500 15.500h3';
// v5.17 CONTENT STUDIO 하위 메뉴: HOME = 네모 4개(밖 HOME과 구분), AI CREATE = AI 별, 영상 편집 = 가위, LIBRARY = 영상 여러 개 겹침
ICON.cshome = 'M5 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM15 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM15 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z';
ICON.scissors = 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4L8.100 15.900M14.500 14.500L20 20M8.100 8.100L12 12';
ICON.media = 'M10 3h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM6 7v10a1 1 0 0 0 1 1h10M3 10v10a1 1 0 0 0 1 1h10M13.500 6.500v5l4-2.500z';
ICON.channel = 'M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5zM10 8.5v5l4.300-2.500zM8 21h8'; // v5.130 CHANNEL
ICON.send = 'M21 3 3 10.5l7 2.5 2.5 7zM10 13l11-10'; // v5.100 PUBLISH
ICON.chart = 'M4 20V10M10 20V4M16 20v-7M22 20H2'; // v5.100 ANALYTICS
export const SVG = {
  // v5.4 사용자: 상담 접수 = 테슬라 T 로고(업무앱 하단 탭과 같은 그림, 관리자 전용)
  tesla: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M2.6 4.6C8.2 2.3 15.8 2.3 21.4 4.6L20.9 5.6C15.5 3.6 8.5 3.6 3.1 5.6ZM3.3 6.5C5.6 5.7 8.2 5.3 10.4 5.3L12 8.1 13.6 5.3C15.8 5.3 18.4 5.7 20.7 6.5 19.6 6.9 18.6 7.7 18 8.7 16.8 8.1 15.4 7.9 14.2 8L12 21.6 9.8 8C8.6 7.9 7.2 8.1 6 8.7 5.4 7.7 4.4 6.9 3.3 6.5Z"/></svg>',
  memcard: `<svg viewBox="1.200 4.200 21.600 15.600" aria-hidden="true"><path d="${ICON.memcard}"/></svg>`,
  car: `<svg viewBox="1 4.500 22 15.500" aria-hidden="true"><path d="${ICON.car}"/></svg>`,
  social: '<svg class="ico-social" viewBox="0 0 46 24" aria-hidden="true"><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M2.600 5.300C3.300 4.600 4.200 4.500 12 4.500s8.700.1 9.400.8c.6.6.9 1.900.9 6.700s-.3 6.100-.9 6.700c-.7.7-1.600.8-9.400.8s-8.700-.1-9.400-.8C2 18.100 1.700 16.800 1.700 12s.3-6.100.9-6.700zM9.800 8.600v6.800l5.800-3.400z"/><rect x="26" y="3" width="18" height="18" rx="5.200"/><circle cx="35" cy="12" r="4.200"/><circle cx="39.700" cy="7.300" r=".6" fill="currentColor"/></svg>',
};
export const MENU = [
  { label: 'HOME', icon: ICON.home, items: [['HOME', '', 'dashboard']] },
  { label: '매물관리', short: '매물관리', icon: 'car', items: [['보유 차량', 'vehicles', 'vehicles', {}, 'car'], ['판매 관리', 'vehicles/sales', 'sales', {}, 'deal'], ['매입 관리', 'vehicles/purchase', 'purchase', {}, 'money'], ['옵션 사진', 'vehicles/optart', 'optart', {}, 'gallery']] },
  // v5.3 상담문의(업무앱 탭 이름과 같게): 회원관리에서 상담 접수·방문 예약·채팅을 뺐다(주소는 그대로)
  { label: '상담문의', short: '상담문의', icon: 'tesla', items: [{ t: '상담 접수', i: 'tesla', kids: [['구매 상담', 'customers/buy', 'customers', { type: 'buy' }], ['판매 상담', 'customers/sell', 'customers', { type: 'sell' }], ['희망 매물', 'customers/want', 'customers', { type: 'want' }]] },
    ['방문 예약', 'booking', 'booking', {}, 'cal'], ['채팅', 'customers/chat', 'consult', { boss: 1 }, 'chat']] },
  { label: '회원관리', short: '회원관리', icon: 'memcard', items: [['고객 관리', 'crm', 'crm', {}, 'user'],
    { t: 'MEMBERS', i: 'card', kids: [['회원 인증', 'customers/members', 'members'], ['회원 요청', 'customers/member-req', 'members', { tab: 'req' }], ['상품·혜택', 'customers/member-cat', 'members', { tab: 'cat' }], ['지인 추천', 'customers/member-ref', 'members', { tab: 'ref' }], ['회원 분석', 'customers/member-stat', 'members', { tab: 'stat' }]] },
    ['직원 관리', 'customers/staff', 'accounts', { boss: 1 }, 'staff']] },
  { label: '데이터 분석', short: '데이터분석', icon: ICON.bars, items: [['매물 성과', 'vehicles/perf', 'perf', { tab: 'list' }, 'trend'], ['관심도', 'vehicles/interest', 'interest', {}, 'eye'],
    { t: '수요', i: 'people', kids: [['개요', 'demand', 'demand', { tab: 'overview' }], ['모델별 수요', 'demand/models', 'demand', { tab: 'models' }], ['구매 전환', 'demand/funnel', 'demand', { tab: 'funnel' }]] },
    { t: '시장', i: 'bars', kids: [['시장 현황', 'market', 'mkt', { tab: 'overview' }], ['시세', 'market/prices', 'mkt', { tab: 'prices' }], ['경쟁 매물', 'market/rivals', 'mkt', { tab: 'rivals' }], ['재고 경쟁력', 'market/stock', 'mkt', { tab: 'stock' }]] },
    { t: '유입', i: 'inflow', kids: [['홈페이지', 'marketing/traffic', 'marketing', { tab: 'traffic' }], ['유튜브', 'marketing/youtube', 'marketing', { tab: 'youtube' }]] },
    { t: '매출', i: 'won', boss: 1, kids: [['매출 현황', 'finance', 'finance', { tab: 'sales', boss: 1 }], ['차량별 수익', 'finance/vehicles', 'finance', { tab: 'vehicles', boss: 1 }]] }] },
  // CONTENT STUDIO(v4.68, docs/CONTENT_STUDIO.md): 모듈 cs에 tab 값을 넘긴다. v4.66 매물 세로 영상은 도구로 남는다
  // v4.72: 대표용 3개(HOME·CREATE·LIBRARY). 게시·성과·설정·매물 세로 영상은 화면 오른쪽 위 설정 아이콘 안에서 연다(주소 유지)
  { label: 'CONTENT STUDIO', short: '콘텐츠', icon: 'social', items: [['HOME', 'cs', 'cs', { tab: 'home' }, 'cshome'], ['AI CREATE', 'cs/create', 'cs', { tab: 'create' }, 'spark'], ['영상 편집', 'cs/cut', 'cs', { tab: 'cut' }, 'scissors'], ['LIBRARY', 'cs/library', 'cs', { tab: 'library' }, 'media'], ['CHANNEL', 'cs/channel', 'cs', { tab: 'channel' }, 'channel'], ['PUBLISH', 'cs/publish', 'cs', { tab: 'publish' }, 'send'], ['ANALYTICS', 'cs/analytics', 'cs', { tab: 'analytics' }, 'chart']] },
  { hide: 1, label: 'CONTENT STUDIO', icon: '', items: [['채널 연결', 'cs/channels', 'cs', { tab: 'channels', tile: 'HOME' }], ['SETTINGS', 'cs/settings', 'cs', { tab: 'settings', tile: 'HOME' }], ['AI 설정', 'cs/ai', 'cs', { tab: 'ai', tile: 'HOME' }], ['장면 스튜디오', 'cs/studio', 'cs', { tab: 'studio', tile: 'AI CREATE' }], ['시리즈', 'cs/series', 'cs', { tab: 'series', tile: 'AI CREATE' }], ['레퍼런스', 'cs/refs', 'cs', { tab: 'refs', tile: 'AI CREATE' }], ['브랜드 킷', 'cs/brand', 'cs', { tab: 'brand', tile: 'HOME' }], ['매물 세로 영상', 'video', 'video', { tile: 'AI CREATE' }]] },
  // v5.30 AI CENTER(docs/AI_CENTER.md): 기존 'AI 설정' 자리 그대로. 예전 주소 settings/ai는 MODELS › 연결·키로 남는다
  { label: 'AI 센터', short: 'AI 센터', icon: ICON.spark, items: [['한눈에 보기', 'ai', 'aicenter', { tab: 'overview' }, 'home'],
    // v5.60 AI AGENT(docs/AI_AGENT.md): 상위 메뉴 8개·기존 주소 그대로, AI CENTER 안 타일 하나
    { t: 'AI 에이전트', i: 'agent', kids: [['업무', 'ai/agent', 'agent', { tab: 'work' }], ['검토 대기', 'ai/agent/review', 'agent', { tab: 'review' }], ['활동 기록', 'ai/agent/log', 'agent', { tab: 'log' }], ['설정', 'ai/agent/settings', 'agent', { tab: 'settings' }]] },
    { t: '품질·지식', i: 'spark', kids: [['업무별 품질', 'ai/intel', 'aicenter', { tab: 'intel' }], ['우리 회사 지식', 'ai/knowledge', 'aicenter', { tab: 'knowledge' }], ['혼합 실행', 'ai/multi', 'aicenter', { tab: 'multi' }]] },
    { t: 'AI 모델', i: 'list', kids: [['모델 목록', 'ai/models', 'aicenter', { tab: 'models' }], ['비교 시험', 'ai/compare', 'aicenter', { tab: 'compare' }], ['연결·키', 'settings/ai', 'ai', { tab: 'settings' }]] },
    ['자동화', 'ai/auto', 'aicenter', { tab: 'auto' }, 'auto'], ['예산', 'ai/budget', 'aicenter', { tab: 'budget' }, 'won'], ['성과', 'ai/perf', 'aicenter', { tab: 'perf' }, 'trend']] },
  { label: '운영 관리', short: '운영관리', icon: ICON.gear, items: [
    { t: '홈페이지', i: 'site', kids: [['HOME 화면', 'home', 'home', { part: 'main' }], ['배너', 'site/banners', 'home', { part: 'banner' }], ['메뉴', 'site/menus', 'sitemenus'], ['차량 노출', 'featured', 'featured'], ['상담 설정', 'site/consult', 'home', { part: 'consult' }]] },
    { t: '콘텐츠', i: 'pages', kids: [['대표 소개', 'site/about', 'dealer', { groups: [0, 2] }], ['유튜브', 'site/youtube', 'contents', { type: 'youtube' }], ['고객 후기', 'site/reviews', 'contents', { type: 'review' }], ['자주 묻는 질문', 'site/faq', 'contents', { type: 'faq' }]] },
    ['미리보기', 'site/preview', 'preview', {}, 'screen'],
    { t: '설정', i: 'gear', kids: [['업체 정보', 'settings/company', 'dealer', { groups: [3] }], ['상담 채널', 'settings/channels', 'dealer', { groups: [1] }], ['할부·비용', 'settings/loan', 'loanset'], ['데이터 연동', 'settings/data', 'integrations'], ['개인정보', 'settings/privacy', 'status', { tab: 'privacy' }], ['시스템', 'settings/status', 'status', { tab: 'status' }], ['시스템 설정', 'settings', 'settings']] }] },
  // v4.70 메뉴에서 뺀 화면(지우지 않음, 주소로는 열림)
  { hide: 1, label: '매물관리', icon: '', items: [['PARTNERS REPORT', 'report', 'report', { tile: '보유 차량' }], ['신규 차량 등록', 'vehicles/new', 'editor', { tile: '보유 차량' }], ['판매 완료 차량', 'vehicles?f=sold', 'vehicles', { tile: '보유 차량' }], ['판매 문구 만들기', 'vehicles/copy', 'ai', { tab: 'copy' }]] },
  { hide: 1, label: '회원관리', icon: '', items: [['고객 맞춤 추천', 'proposals', 'proposals', { tile: '고객 관리' }], ['상담 지원', 'customers/assist', 'ai', { tab: 'talk' }], ['고객 이력', 'customers/history', 'history', { tile: '고객 관리' }], ['계정·권한', 'settings/accounts', 'accounts', { tile: '직원 관리', boss: 1 }]] },
// 메뉴에서 숨긴 화면(v4.66, 지우지 않음): 주소로는 그대로 열린다. 다시 보이려면 hide를 지우거나 위 그룹으로 옮긴다
  { hide: 1, label: '사진 편집', icon: 'M3 6h18v13H3zM3 16l5-5 4 4 3-3 6 6M15.5 10a1.5 1.5 0 1 0 0-.01', items: [['사진 편집', 'vehicles/studio', 'studio']] },
  { hide: 1, label: '매입 레이더', icon: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l7-7', items: [['전체 분석 매물', 'radar', 'radar', { tab: 'all' }], ['추천 매물', 'radar/picks', 'radar', { tab: 'picks' }], ['마감 임박 매물', 'radar/closing', 'radar', { tab: 'closing' }], ['관심 매물', 'radar/watch', 'radar', { tab: 'watch' }], ['매입 전략', 'radar/strategy', 'radar', { tab: 'strategy' }], ['매입 결과 비교', 'radar/results', 'radar', { tab: 'results' }], ['분석 제외 매물', 'radar/excluded', 'radar', { tab: 'excluded' }], ['데이터 출처 관리', 'radar/sources', 'radar', { tab: 'sources' }]] },
  { hide: 1, label: '데이터 분석', icon: '', items: [['재고 회전율', 'finance/turnover', 'finance', { tab: 'turnover', boss: 1 }], ['비용 관리', 'finance/costs', 'finance', { tab: 'costs', boss: 1 }], ['고객층 분석', 'demand/segments', 'demand', { tab: 'segments' }], ['구매 심리 분석', 'demand/psychology', 'demand', { tab: 'psychology' }], ['자체 고객 수요', 'demand/own', 'perf', { tab: 'fit' }], ['영업 전략 제안', 'demand/advice', 'perf', { tab: 'strategy' }], ['직접 입력 자료', 'market/manual', 'market', { tab: 'listings' }], ['직접 입력 시세', 'market/manual-prices', 'market', { tab: 'prices' }], ['가격 변동 추이', 'market/trend', 'market', { tab: 'trend' }], ['매입 전략', 'market/buying', 'market', { tab: 'buying' }], ['API 연동 관리', 'market/api', 'mkt', { tab: 'api' }], ['콘텐츠별 성과', 'marketing/content', 'marketing', { tab: 'content' }], ['마케팅 전략', 'marketing/strategy', 'demand', { tab: 'strategy' }]] },
  { hide: 1, label: '운영 관리', icon: '', items: [['PARTNERS 이야기 관리', 'site/story', 'contents', { type: 'story' }], ['테슬라 가이드 관리', 'site/guide', 'contents', { type: 'guide' }], ['판매 사례 관리', 'site/cases', 'contents', { type: 'case' }]] },
];
// 직원 권한(v5.3, api.PERMS): 그룹 이름 → 권한 키. 없는 그룹(HOME)은 누구나
export const PERM_OF = { '매물관리': 'cars', '사진 편집': 'cars', '매입 레이더': 'cars', '상담문의': 'talk', '회원관리': 'talk', '데이터 분석': 'data', 'CONTENT STUDIO': 'cs', '운영 관리': 'ops' };
// 메뉴에는 없지만 열 수 있는 화면
// 예전 '오늘의 업무' 주소는 통합된 HOME으로 연결한다
const HOME_ALIAS = [['HOME', 'today', 'dashboard', {}]];
const EXTRA = [['방문 예약 접수', 'customers/visit', 'customers', { type: 'visit' }], ['딜러 정보 관리', 'dealer', 'dealer', {}], ['홈페이지 미리보기', 'preview', 'preview', {}]];
// 타일 → 화면 목록. 탭이 있는 타일은 kids가 같은 탭 줄을 공유한다
export const tileOf = i => Array.isArray(i) ? { t: i[0], i: i[4], boss: i[3]?.boss, kids: null, to: i[1] } : { ...i, to: i.kids[0][1] };
const all = MENU.flatMap(g => g.items.filter(i => !Array.isArray(i) || i[1] != null).flatMap(i => {
  const T = tileOf(i), list = T.kids || [i];
  return list.map(k => ({ group: g.label, tile: k[3]?.tile || T.t, kids: T.kids, label: k[0], path: k[1], mod: k[2], p: k[3] || {} }));
}));
export const ROUTES = [...all, ...HOME_ALIAS.map(i => ({ group: 'HOME', label: i[0], path: i[1], mod: i[2], p: i[3], home: true })), ...EXTRA.map(i => ({ group: i[2] === 'customers' ? '상담문의' : '운영 관리', tile: '', label: i[0], path: i[1], mod: i[2], p: i[3] }))];
export function resolve(hash) {
  const full = (hash || '#/').slice(2), [path, qs] = full.split('?'), q = new URLSearchParams(qs || '');
  const r = ROUTES.find(x => x.path === full) || ROUTES.find(x => x.path === path);
  if (r) return { ...r, q, id: null };
  const m = path.match(/^vehicles\/([a-z0-9]+)$/);
  if (m) return { group: '매물관리', tile: '보유 차량', label: '차량 수정', path: 'vehicles', mod: 'editor', p: {}, q, id: m[1] };
  return { ...ROUTES[0], q, id: null };
}
