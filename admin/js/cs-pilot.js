// CONTENT STUDIO AUTO PILOT(v4.79 PHASE 12) 화면용 기본값·계산. 서버 functions/lib/content-pilot.js의 TOPICS·PDEF와 같게 둔다
export const TOPICS = { listing: '실제 매물', guide: '구매 가이드', care: '차량 관리법', tesla_news: '테슬라 뉴스', brand: '브랜드', market: '시세 분석' };
export const PDEF = { on: false, paused: false, direction: '', monthGoal: 8, monthWon: 20000, perWon: 2000, days: [1, 3, 5], platforms: ['yt_shorts', 'ig_reels'], topics: { listing: 30, guide: 30, care: 20, tesla_news: 10, brand: 10, market: 0 } };
export const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
export const norm = s => ({ ...PDEF, ...(s || {}), topics: { ...PDEF.topics, ...(s?.topics || {}) } });
// 다음 제작일(오늘 포함 7일 안)
export function nextDay(s, now = Date.now()) { for (let i = 0; i < 7; i++) { const d = new Date(now + i * 864e5); if ((s.days || []).includes(d.getDay())) return i === 0 ? '오늘' : i === 1 ? '내일' : `${DAYS[d.getDay()]}요일`; } return ''; }
