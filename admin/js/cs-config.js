// CONTENT STUDIO 중앙 설정값(v4.68). 화면 곳곳에 흩지 않고 여기서만 고친다. 예산 등급 상한은 SETTINGS(appSettings/contentStudio)가 덮어쓴다.
// 플랫폼 규격(FMT)은 공식 문서에서 확인한 값만 넣고 출처와 확인일을 적는다(v4.71 PHASE 04).

// 소재 분류(사용자 계획 §7)
export const CATS = [
  ['tesla_news', 'TESLA NEWS', '테슬라 주요 뉴스'], ['tesla_tech', 'TESLA TECH', '배터리·FSD·기술'], ['tesla_life', 'TESLA LIFE', '오너 생활'], ['tesla_guide', 'TESLA GUIDE', '활용·구매·관리법'],
  ['auto_news', 'AUTO NEWS', '자동차 산업·신차'], ['auto_tech', 'AUTO TECH', '자동차 기술'], ['auto_culture', 'AUTO CULTURE', '역사·문화'], ['auto_know', 'AUTO KNOWLEDGE', '자동차 상식'],
  ['compare', 'COMPARISON', '차량·기술 비교'], ['fun', 'ENTERTAINMENT', '퀴즈·재미·흥미'], ['market', 'MARKET', '시세·유지비·감가'], ['future', 'FUTURE', '미래 모빌리티'],
  ['partners', 'PARTNERS', '매물·대표 추천·고객 사례'],
];
// 플랫폼과 콘텐츠 유형(§8). kind: video 영상, image 이미지, text 글
export const PLATFORMS = [
  { k: 'yt', label: 'YouTube', items: [['yt_shorts', 'Shorts', 'video'], ['yt_video', '일반 영상', 'video'], ['yt_post', 'Community', 'text'], ['yt_thumb', 'Thumbnail', 'image']] },
  { k: 'ig', label: 'Instagram', items: [['ig_reels', 'Reels', 'video'], ['ig_feed', 'Feed', 'image'], ['ig_carousel', 'Carousel', 'image'], ['ig_story', 'Story', 'image']] },
];
export const OUT = Object.fromEntries(PLATFORMS.flatMap(p => p.items.map(([k, l, kind]) => [k, { label: `${p.label} ${l}`, short: l, kind, p: p.k }])));
// 제작 스타일(§9). 스타일별 연출 프리셋은 아래 STYLE_SET(v4.71)
export const STYLES = [
  ['cinematic', 'CINEMATIC', '영화·자동차 광고'], ['documentary', 'DOCUMENTARY', '전문 다큐멘터리'], ['viral', 'VIRAL', '호기심·빠른 전개'], ['news', 'NEWS', '뉴스 전달'], ['infographic', 'INFOGRAPHIC', '시각적 정보 전달'],
  ['magazine', 'MAGAZINE', '프리미엄 매거진'], ['story', 'STORYTELLING', '이야기 중심'], ['humor', 'HUMOR', '재미와 공감'], ['minimal', 'MINIMAL', '절제된 디자인'], ['ceo', 'CEO', '실제 대표 전문성'],
];
// 예산 등급(§10). 금액은 UI 가안의 '상한'이며 실제 API 가격이 아니다. PHASE 05에서 모델 단가로 예상 비용을 계산한다
export const TIERS = [
  ['basic', 'BASIC', 500, '기존 자료·템플릿 중심'], ['standard', 'STANDARD', 2000, '이미지·모션 그래픽'], ['premium', 'PREMIUM', 2500, '고품질 이미지·영상'],
  ['signature', 'CINEMA', 3000, '시네마 연출 · 하루 한도 전부'] /* v4.84: 하루 한도 3,000원 안으로. 내부 키는 signature 그대로 */, ['custom', 'CUSTOM', null, '직접 상한 입력'],
];
// 진행 상태(§6). archived는 LIBRARY 보관함
export const STAGES = [
  ['idea', '아이디어'], ['planning', '기획 중'], ['ready', '제작 대기'], ['producing', '제작 중'], ['review', '검수 대기'],
  ['revising', '수정 중'], ['scheduled', '예약 게시'], ['published', '게시 완료'], ['failed', '실패'],
];
export const STAGE = Object.fromEntries([...STAGES, ['archived', '보관']]);
// v5.70 완성 기준: LIBRARY = 완성본만(최종 검토 승인·예약·게시, 촬영 영상은 편집본 완성). 나머지는 AI CREATE '만드는 중'에서 이어서 끝낸다
export const isDone = p => !!p && p.stage !== 'archived' && (!!p.approved?.at || ['scheduled', 'published'].includes(p.stage) || (p.kind === 'cut' && (p.stage === 'review' || !!p.cut?.gone)));
export const openOf = p => p.kind === 'cut' ? `#/cs/cut?id=${p.id}` : p.studio && !p.plan ? `#/cs/studio?id=${p.id}` : `#/cs/create?id=${p.id}`;
// CREATE 단계(§5). on: 이번 단계에서 연결됨. 나머지는 해당 PHASE에서 연결하며 화면에서 누를 수 없다
export const STEPS = [
  ['topic', '아이디어', 1], ['format', '플랫폼·유형', 1], ['style', '스타일', 1], ['budget', '예산', 1], ['plan', '제작 계획', 1],
  ['make', 'AI 제작', 0, 'PHASE 06~07'], ['edit', '미리보기·수정', 0, 'PHASE 08'], ['final', '최종 승인', 0, 'PHASE 08'], ['publish', '게시', 0, 'PHASE 09'],
];
export const DEFAULTS = { monthWon: null, dayWon: null, mode: 'oneclick', imgModel: null, aiVideo: false, vidModel: null, vidRes: '720p', tier: 'standard', tiers: Object.fromEntries(TIERS.filter(t => t[2]).map(t => [t[0], t[2]])) };
export const catOf = k => CATS.find(c => c[0] === k);
export const styleOf = k => STYLES.find(s => s[0] === k);
export const tierOf = k => TIERS.find(t => t[0] === k);
// 등급별 AI 이미지 장수(v4.91): 실제 매물 유형은 항상 0(오인 방지). BASIC 0장, STANDARD 유형 기본, PREMIUM 6장 이상, CINEMA 8장 이상
export const tierAi = (tier, type) => { const T = TYPES[type] || TYPES.guide; if (T.vis.includes('real')) return 0; return tier === 'basic' ? 0 : tier === 'premium' ? Math.max(T.ai, 6) : tier === 'signature' ? Math.max(T.ai, 8) : T.ai; };
export const TIER_HINT = { basic: '글자·그래픽·실제 사진만', standard: 'AI 이미지 조금', premium: 'AI 이미지 넉넉히', signature: 'AI 이미지 최대 + AI 영상(설정에서 켠 경우)' };
// 프로젝트의 예산 상한(원). CUSTOM은 입력값
export const capOf = (b, set = DEFAULTS) => !b?.tier ? null : b.tier === 'custom' ? (+b.capWon > 0 ? +b.capWon : null) : (set.tiers?.[b.tier] ?? tierOf(b.tier)?.[2] ?? null);

// AI 아이디어(v4.69 PHASE 03). 서버 functions/lib/ai/tasks.js의 CS와 같은 키를 쓴다
export const DIRS = [
  ['auto', 'AI AUTO', '종합 추천'], ['trending', 'TRENDING', '최신 트렌드'], ['viral', 'VIRAL', '대중성·공유'], ['interesting', 'INTERESTING', '흥미로운 이야기'],
  ['knowledge', 'KNOWLEDGE', '전문 지식·정보'], ['evergreen', 'EVERGREEN', '오래 볼 콘텐츠'], ['partners', 'PARTNERS', '매물·브랜드'], ['custom', 'CUSTOM', '직접 주제 입력'],
];
export const AUD = [['all', '일반 대중'], ['owner', '테슬라 오너'], ['buyer', '구매 고려자'], ['fan', '자동차 마니아']];
// 평가 항목(1~5). 조회수 예측이 아니라 AI의 기획 의견
export const SCORES = [['pop', '대중성'], ['cur', '호기심'], ['share', '공유 가능성'], ['time', '시의성'], ['ever', '지속성'], ['diff', '차별성'], ['eff', '제작 효율'], ['brand', '브랜드 적합성']];
export const KINDS = { news: '뉴스', trend: '검색 트렌드', video: '인기 영상', listing: 'PARTNERS 매물' };
// 수집 출처 이름(서버 functions/lib/content-sources.js FEEDS 키)
export const FEEDS = { auto: '자동차 뉴스', tech: '자동차 기술', ev: '전기차·미래', used: '중고차 시장', global: '해외 자동차', teslaGlobal: 'Electrek(테슬라)', season: '계절 관리', trends: '구글 트렌드', videos: 'YouTube 인기 영상', teslaNews: '회원 테슬라 소식', listings: 'PARTNERS 매물' };
export const IDEA_MAX_OUT = 6000; // 서버 cs_ideas maxOut과 같게(예상 비용 계산)
export const dirOf = k => DIRS.find(d => d[0] === k);

/* ---------- PHASE 04 AI CREATIVE DIRECTOR (v4.71) ---------- */
// 플랫폼 규격. max·limit은 공식 문서 값(확인 2026-12-18), rec는 PARTNERS 제작 가안(공식 값 아님).
// 출처: YouTube Shorts 3분 support.google.com/youtube/answer/15424877 · 썸네일 support.google.com/youtube/answer/72431
//       Instagram 게시 API developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media (이미지 4:5~1.91:1·가로 최대 1440px, 캐러셀 최대 10개, 릴스 3초~15분, 스토리 영상 3~60초)
// board: 같은 board의 유형은 하나의 스토리보드·페이지 기획을 같이 쓴다(공통 자원 재사용)
export const FMT = {
  yt_shorts: { board: 'vert', ratio: '9:16', px: '1080×1920', rec: [30, 60], max: 180, unit: 's', level: '보통', fit: '한 가지 사실을 빠른 Hook으로', limit: '최대 3분(세로·정사각형)' },
  ig_reels: { board: 'vert', ratio: '9:16', px: '1080×1920', rec: [15, 60], max: 900, unit: 's', level: '보통', fit: '짧은 반전·비교·팁', limit: '3초~15분(게시 API)' },
  yt_video: { board: 'long', ratio: '16:9', px: '1920×1080', rec: [300, 600], max: null, unit: 's', level: '어려움', fit: '깊은 설명·비교·다큐', limit: '길이 제한은 계정 상태에 따름' },
  yt_post: { board: 'post', ratio: '1:1', px: '1080×1080', rec: [1, 1], max: null, unit: 'p', level: '쉬움', fit: '질문·투표·짧은 소식', limit: '글 + 이미지(선택)' },
  yt_thumb: { board: 'thumb', ratio: '16:9', px: '1920×1080', rec: [1, 1], max: 1, unit: 'p', level: '쉬움', fit: '한 문장 + 강한 이미지', limit: '16:9, 가로 640px 이상, 50MB 이하' },
  ig_feed: { board: 'feed', ratio: '4:5', px: '1080×1350', rec: [1, 1], max: 1, unit: 'p', level: '쉬움', fit: '한 장으로 끝나는 정보·사진', limit: '비율 4:5~1.91:1, 가로 최대 1440px' },
  ig_carousel: { board: 'carousel', ratio: '4:5', px: '1080×1350', rec: [5, 8], max: 10, unit: 'p', level: '보통', fit: '단계별 정보·비교·체크리스트', limit: '게시 API 최대 10장' },
  ig_story: { board: 'story', ratio: '9:16', px: '1080×1920', rec: [3, 5], max: 10, unit: 'p', level: '쉬움', fit: '짧은 소식·투표·링크 안내', limit: '9:16 권장, 영상 컷 3~60초' },
};
export const BOARDS = { vert: ['세로 영상', 'video'], long: ['가로 영상', 'video'], carousel: ['캐러셀', 'image'], feed: ['피드 이미지', 'image'], story: ['스토리', 'image'], thumb: ['썸네일', 'image'], post: ['커뮤니티 글', 'text'] };
// 선택한 유형을 board로 묶는다. len: 영상은 초, 이미지는 장 수(rec 상한)
export function boardsOf(outs = [], lens = {}) {
  const by = {};
  for (const k of outs) { const f = FMT[k]; if (!f) continue; (by[f.board] ||= { k: f.board, outs: [], kind: BOARDS[f.board][1], ratio: f.ratio, rec: [...f.rec], max: f.max, unit: f.unit }).outs.push(k);
    const b = by[f.board]; b.rec = [Math.max(b.rec[0], f.rec[0]), Math.min(b.rec[1], f.rec[1])]; if (b.rec[0] > b.rec[1]) b.rec = [f.rec[0], f.rec[1]]; b.max = b.max == null ? f.max : f.max == null ? b.max : Math.min(b.max, f.max); }
  return Object.values(by).map(b => ({ ...b, label: BOARDS[b.k][0], len: +lens[b.k] > 0 ? Math.min(+lens[b.k], b.max || Infinity) : b.rec[1] }));
}
// 스타일 연출 프리셋. 브랜드 디자인(검정·골드 등)과 분리해 콘텐츠마다 고른다
export const STYLE_SET = {
  cinematic: { look: '와이드 화면, 느린 카메라 이동, 실루엣과 빛', color: '깊은 대비, 따뜻한 하이라이트', type: '얇은 대문자 영문 + 짧은 한글', sub: '최소 자막, 핵심 단어만', trans: '디졸브·매치 컷', pace: '느림', narr: '낮고 차분한 내레이션', music: '앰비언트·오케스트라', fit: '신차·디자인·감성', vis: ['real', 'licensed', 'ai_img', 'img_anim'] },
  documentary: { look: '자료 화면 + 인터뷰형 구성', color: '자연스러운 색', type: '정돈된 고딕', sub: '전체 자막', trans: '컷·자료 전환', pace: '보통', narr: '설명형 내레이션', music: '잔잔한 피아노·현악', fit: '역사·기술·산업 이야기', vis: ['licensed', 'real', 'motion', 'typo'] },
  viral: { look: '큰 글자, 확대·흔들림, 화면 가득', color: '선명한 원색 포인트', type: '굵은 고딕', sub: '단어 단위 강조 자막', trans: '빠른 컷·줌', pace: '빠름', narr: '빠르고 짧은 말투', music: '비트 강한 트렌드 음악', fit: '반전·비교·의외의 사실', vis: ['typo', 'motion', 'real', 'ai_img'] },
  news: { look: '앵커형 화면, 하단 정보 바', color: '흰색·남색·빨강 포인트', type: '뉴스 고딕', sub: '요약 자막 바', trans: '와이프·컷', pace: '보통', narr: '또박또박 전달', music: '짧은 뉴스 효과음', fit: '최신 소식·발표', vis: ['typo', 'motion', 'licensed', 'real'] },
  infographic: { look: '도표·아이콘·숫자 강조', color: '단색 바탕 + 강조색 1개', type: '숫자 큰 고딕', sub: '핵심 숫자 자막', trans: '도형 모핑·슬라이드', pace: '보통', narr: '명확한 설명', music: '가벼운 일렉트로닉', fit: '비교·수치·구조 설명', vis: ['motion', 'typo'] },
  magazine: { look: '여백 많은 편집 디자인, 큰 사진', color: '절제된 중성색', type: '세리프 제목 + 고딕 본문', sub: '짧은 캡션', trans: '페이지 넘김·슬라이드', pace: '느림', narr: '에세이형', music: '재즈·로파이', fit: '라이프스타일·디자인', vis: ['real', 'licensed', 'ai_img', 'typo'] },
  story: { look: '인물·상황 중심 장면', color: '따뜻한 색', type: '부드러운 고딕', sub: '대사형 자막', trans: '시간 흐름 컷', pace: '보통', narr: '이야기하듯', music: '감성 어쿠스틱', fit: '오너 이야기·역사 일화', vis: ['real', 'ai_img', 'img_anim', 'ceo'] },
  humor: { look: '과장된 표정·밈 구성', color: '밝고 선명', type: '둥근 굵은 글꼴', sub: '말풍선·효과 자막', trans: '점프 컷', pace: '빠름', narr: '친근한 구어체', music: '코믹 효과음', fit: '공감·오해와 진실', vis: ['typo', 'motion', 'ai_img'] },
  minimal: { look: '여백, 한 화면 한 메시지', color: '흑백 + 포인트 1색', type: '가는 고딕', sub: '한 줄 자막', trans: '페이드', pace: '느림', narr: '짧은 문장 또는 없음', music: '미니멀 앰비언트', fit: '한 가지 메시지·팁', vis: ['typo', 'real', 'motion'] },
  ceo: { look: '대표 실제 촬영 + 차량 실물', color: '자연스러운 실내·야외 색', type: '정돈된 고딕', sub: '전체 자막', trans: '컷', pace: '보통', narr: '대표 본인 목소리', music: '배경음 작게', fit: '전문가 설명·구매 팁·신뢰', vis: ['ceo', 'real', 'typo'] },
};
export const STYLE_KEYS = [['look', '시각 연출'], ['color', '색상'], ['type', '타이포그래피'], ['sub', '자막'], ['trans', '장면 전환'], ['pace', '편집 속도'], ['narr', '내레이션'], ['music', '음악 분위기'], ['fit', '어울리는 소재']];
// 장면·페이지 시각 자료 제작 방식. cost: 0 무료(브라우저·보유 자료) 1 저비용 2 고비용. 실제 단가는 PHASE 05
export const VIS = [
  ['typo', 'TYPOGRAPHY', '글자 중심 화면', 0], ['motion', 'MOTION GRAPHIC', '도형·도표 움직임', 0], ['real', 'REAL ASSET', '실제 차량 사진·보유 자료', 0], ['licensed', 'LICENSED ASSET', '사용 허가된 외부 자료', 1],
  ['ai_img', 'AI IMAGE', 'AI 이미지 생성', 1], ['img_anim', 'IMAGE ANIMATION', '이미지에 움직임', 1], ['ai_vid', 'AI VIDEO', 'AI 영상 생성', 2], ['ceo', 'CEO RECORDING', '대표 직접 촬영', 0],
];
export const visOf = k => VIS.find(v => v[0] === k);
// 예산 등급별로 쓸 수 있는 제작 방식(가안). AI가 계획을 짤 때 이 안에서 고른다
export const TIER_VIS = { basic: ['typo', 'motion', 'real', 'ceo'], standard: ['typo', 'motion', 'real', 'ceo', 'licensed', 'ai_img', 'img_anim'], premium: ['typo', 'motion', 'real', 'ceo', 'licensed', 'ai_img', 'img_anim', 'ai_vid'], signature: VIS.map(v => v[0]), custom: VIS.map(v => v[0]) };
export const ROLES = { hook: 'Hook', intro: '도입', body: '전개', turn: '반전', proof: '근거', ending: '마무리', cta: '행동 안내', cover: '표지', info: '정보', single: '단일' };
export const PLAN_V = 1; // contentProjects.plan 스키마 버전
export const PLAN_MAX_OUT = 9000, SCENE_MAX_OUT = 900; // 서버 cs_plan·cs_scene maxOut과 같게
export const SAY_CPS = [3, 7]; // 내레이션 적정 속도(초당 글자, 공백 제외) 가안

/* ---------- v4.72 AI 마케팅 직원: 자동 결정·VISUAL ENGINE ---------- */
// 자동화 수준. auto(자동 제작 후 검토 대기)는 제작 엔진 완성과 대표의 예산·자동화 승인 뒤에 연다
export const AUTO = [['manual', '수동 제작', '단계마다 직접 고릅니다', 1], ['oneclick', '추천 후 원클릭 제작', 'AI가 모두 정하고, 비용 확인 한 번으로 만듭니다', 1], ['auto', '자동 제작 후 검토 대기', '제작 엔진 완성·대표 승인 뒤 열립니다', 0]];
// 콘텐츠 종류별 기본값(사용자 표 2026-12-18). vis = AI가 쓸 수 있는 제작 방식, ai = AI 이미지 최대 장 수
export const TYPES = {
  listing_new: { label: '신규 매물 소개', vis: ['real', 'typo', 'motion'], style: 'minimal', outs: ['yt_shorts', 'ig_reels', 'ig_carousel'], ai: 0, why: '새로 들어온 매물' },
  price_drop: { label: '가격 인하 홍보', vis: ['real', 'typo', 'motion'], style: 'news', outs: ['yt_shorts', 'ig_reels', 'ig_feed'], ai: 0, why: '가격을 내린 매물', price: 1 },
  long_stock: { label: '매물 다시 소개', vis: ['real', 'typo', 'motion'], style: 'story', outs: ['yt_shorts', 'ig_reels', 'ig_carousel'], ai: 0, why: '오래 머문 매물을 새 관점으로' },
  tesla_news: { label: '테슬라 뉴스', vis: ['licensed', 'motion', 'typo'], style: 'news', outs: ['yt_shorts', 'ig_reels', 'ig_carousel'], ai: 0, why: '주요 소식' },
  guide: { label: '가이드·상식', vis: ['ai_img', 'motion', 'typo'], style: 'infographic', outs: ['yt_shorts', 'ig_reels', 'ig_carousel'], ai: 4, why: '구매자가 자주 묻는 내용' },
  care: { label: '차량 관리법', vis: ['ai_img', 'typo', 'motion'], style: 'minimal', outs: ['yt_shorts', 'ig_reels', 'ig_carousel'], ai: 4, why: '오너에게 도움 되는 관리 정보' },
  market: { label: '시세 분석', vis: ['motion', 'typo'], style: 'infographic', outs: ['yt_shorts', 'ig_carousel'], ai: 0, why: '실제 데이터 차트' },
  brand: { label: '브랜드 콘텐츠', vis: ['ai_img', 'img_anim', 'typo'], style: 'cinematic', outs: ['yt_shorts', 'ig_reels', 'ig_feed'], ai: 6, why: '자동차 이야기로 브랜드 알리기' },
  battle: { label: '차 배틀 애니메이션', vis: ['ai_vid'], style: 'cinematic', outs: ['yt_shorts', 'ig_reels'], ai: 0, why: '차의 실제 특징으로 겨루는 애니메이션', anime: 1 }, // v4.98: 설정에서 애니메이션 제작을 켠 경우에만 보인다. 모든 장면 AI 영상(최상위 모델)
  review: { label: '판매 후기', vis: ['real', 'typo'], style: 'story', outs: ['ig_carousel', 'ig_story'], ai: 0, why: '동의받은 실제 사진만' },
};
export const TYPE_OF_CAT = { tesla_news: 'tesla_news', auto_news: 'tesla_news', tesla_tech: 'guide', auto_tech: 'guide', tesla_guide: 'guide', auto_know: 'guide', compare: 'guide', tesla_life: 'care', market: 'market', partners: 'listing_new', auto_culture: 'brand', fun: 'brand', future: 'brand' };
// 이미지 모델 1장 단가(USD, 서버 functions/lib/content-visual.js IMG_MODELS와 같게). 화면 예상 비용용
export const IMG_PRICE = { 'gemini-2.5-flash-image': 0.039, 'gemini-3.1-flash-lite-image': 0.034, 'gemini-3.1-flash-image': 0.067, 'gpt-image-2.5-flare': 0.20 }; // gpt-image: OpenAI(ChatGPT 계열), 1장 단가는 추정(실제는 쓴 만큼)
export const IMG_DEFAULT = 'gemini-2.5-flash-image';
// v4.73 MOTION ENGINE: AI 영상(Vertex Veo 3.1, 1초당 USD, 소리 없이 · 공식 요금표 확인 2026-12-18). 서버 VID_MODELS와 같게. 기본은 꺼짐(설정 aiVideo)
export const VID_PRICE = { 'veo-3.1-lite-generate-001': ['Veo 3.1 Lite', 0.03, 0.05], 'veo-3.1-fast-generate-001': ['Veo 3.1 Fast', 0.08, 0.10], 'veo-3.1-generate-001': ['Veo 3.1', 0.20, 0.20] };
export const VID_DEFAULT = 'veo-3.1-lite-generate-001';
export const ANIME = { model: 'veo-3.1-generate-001', usd: 0.20, scenes: 8, secs: 8, takes: 1 }; // 서버 content-motion.js ANIME와 같게. 1초 $0.20(소리 없이, 공식 요금표 확인 2026-12-18)
export const VID_PER = { guide: 1, care: 1, brand: 3 }; // 유형별 AI 영상 장면 최대(나머지는 코드 연출). 매물·뉴스·시세는 0
export const RENDER_WON = 10; // 영상 1개 렌더(서버 계산) 예상 상한
export const IMG_LIMITS = { dayWon: 3000, monthWon: 30000 }; // 서버 LIMITS 기본값과 같게(설정이 덮어씀)
export const RATIO_OF = { vert: '9:16', long: '16:9', carousel: '4:5', feed: '4:5', story: '9:16', thumb: '16:9', post: '1:1' };
// 사업 이벤트 → 자동 제작 계기(연결 구조만, v4.72). on: 지금 HOME 추천에 쓰는 것(무료 계산). 자동 유료 제작은 켜지 않는다
export const TRIGGERS = [
  ['listing_new', '신규 매물 등록', 1], ['price_drop', '매물 가격 인하', 1], ['long_stock', '장기 미판매(60일)', 1], ['rare', '희소 매물 입고', 0], ['sold', '판매 완료', 0],
  ['tesla_news', '주요 테슬라 뉴스', 0], ['season', '계절 변화', 0], ['faq', '반복 고객 문의', 0],
];

// v4.74 AUDIO ENGINE: 서버 content-audio.js와 같게. 기본은 모두 AI 자동, 바꿀 때만 결과 화면의 접힌 영역에서 고른다
export const TTS_WON_TC = 220; // 타입캐스트(v4.97): 1,000자당 $0.09(추가 사용 단가, 공식 요금표 2026-12-19). 1분 분량(약 300자) 약 40원, 긴 대본 여유 포함 상한
export const TTS_WON = 40; // 영상 1개 음성(Google Cloud TTS Neural2, 100만 자 $16 · 공식 요금표 2026-12-18) 예상 상한. 1분 분량 약 20원
export const VOICES = [['auto', 'AI 자동'], ['ko-KR-Neural2-A', '목소리 A'], ['ko-KR-Neural2-B', '목소리 B'], ['ko-KR-Neural2-C', '목소리 C'], ['ko-KR-Wavenet-D', '목소리 D(저비용)'], ['none', '음성 없음']];
export const CAPS = [['auto', 'AI 자동'], ['STANDARD', '기본'], ['KINETIC', '움직이는 글자'], ['KEYWORD', '핵심 단어 강조'], ['NUMBER', '숫자 강조'], ['DOCUMENTARY', '다큐'], ['VIRAL', '큰 글자'], ['NEWS', '뉴스'], ['none', '자막 없음']];
export const VOLS = [[0.5, '작게'], [1, '보통'], [1.6, '크게']];
export const MOODS = [['', '분위기 자동'], ['ambient', '잔잔한 공간감'], ['calm', '차분함'], ['beat', '빠른 비트'], ['news', '뉴스'], ['light', '가벼움'], ['lofi', '로파이'], ['warm', '따뜻함'], ['fun', '유쾌함']];
