// CONTENT STUDIO 중앙 설정값(v4.68). 화면 곳곳에 흩지 않고 여기서만 고친다. 예산 등급 상한은 SETTINGS(appSettings/contentStudio)가 덮어쓴다.
// 플랫폼 규격·길이 제한은 공식 문서를 확인한 뒤(PHASE 04) 설정값으로 넣는다. 여기에는 숫자를 두지 않는다.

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
// 제작 스타일(§9). 스타일별 길이·장면·색감 등 자동 구성은 PHASE 04에서 이 표에 더한다
export const STYLES = [
  ['cinematic', 'CINEMATIC', '영화·자동차 광고'], ['documentary', 'DOCUMENTARY', '전문 다큐멘터리'], ['viral', 'VIRAL', '호기심·빠른 전개'], ['news', 'NEWS', '뉴스 전달'], ['infographic', 'INFOGRAPHIC', '시각적 정보 전달'],
  ['magazine', 'MAGAZINE', '프리미엄 매거진'], ['story', 'STORYTELLING', '이야기 중심'], ['humor', 'HUMOR', '재미와 공감'], ['minimal', 'MINIMAL', '절제된 디자인'], ['ceo', 'CEO', '실제 대표 전문성'],
];
// 예산 등급(§10). 금액은 UI 가안의 '상한'이며 실제 API 가격이 아니다. PHASE 05에서 모델 단가로 예상 비용을 계산한다
export const TIERS = [
  ['basic', 'BASIC', 500, '기존 자료·템플릿 중심'], ['standard', 'STANDARD', 2000, '이미지·모션 그래픽'], ['premium', 'PREMIUM', 5000, '고품질 이미지·영상'],
  ['signature', 'SIGNATURE', 15000, '프리미엄 영상 제작'], ['custom', 'CUSTOM', null, '직접 상한 입력'],
];
// 진행 상태(§6). archived는 LIBRARY 보관함
export const STAGES = [
  ['idea', '아이디어'], ['planning', '기획 중'], ['ready', '제작 대기'], ['producing', '제작 중'], ['review', '검수 대기'],
  ['revising', '수정 중'], ['scheduled', '예약 게시'], ['published', '게시 완료'], ['failed', '실패'],
];
export const STAGE = Object.fromEntries([...STAGES, ['archived', '보관']]);
// CREATE 단계(§5). on: 이번 단계에서 연결됨. 나머지는 해당 PHASE에서 연결하며 화면에서 누를 수 없다
export const STEPS = [
  ['topic', '아이디어', 1], ['format', '플랫폼·유형', 1], ['style', '스타일', 1], ['budget', '예산', 1], ['plan', '제작 계획', 1],
  ['make', 'AI 제작', 0, 'PHASE 06~07'], ['edit', '미리보기·수정', 0, 'PHASE 08'], ['final', '최종 승인', 0, 'PHASE 08'], ['publish', '게시', 0, 'PHASE 09'],
];
export const DEFAULTS = { monthWon: null, tier: 'standard', tiers: Object.fromEntries(TIERS.filter(t => t[2]).map(t => [t[0], t[2]])) };
export const catOf = k => CATS.find(c => c[0] === k);
export const styleOf = k => STYLES.find(s => s[0] === k);
export const tierOf = k => TIERS.find(t => t[0] === k);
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
export const IDEA_MAX_OUT = 4200; // 서버 cs_ideas maxOut과 같게(예상 비용 계산)
export const dirOf = k => DIRS.find(d => d[0] === k);
