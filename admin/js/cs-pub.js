// CONTENT STUDIO PUBLISH(v4.76 PHASE 09) 순수 계산: 플랫폼별 게시 글 초안·한도 검사·출처 링크·내려받기 묶음. 화면은 cs-pubui.js.
// 플랫폼 한도는 서버 content-publish.js PLATFORMS와 같게 둔다.
import { VIDEO } from './cs-board.js';

export const SITE = 'https://collinsst10-cmyk.github.io/partners/';
export const PF = {
  youtube: { name: 'YouTube', short: '유튜브', outs: ['yt_shorts', 'yt_video'], title: 100, text: 5000, tags: 15 },
  instagram: { name: 'Instagram', short: '인스타그램', outs: ['ig_reels', 'ig_carousel', 'ig_feed'], title: 0, text: 2200, tags: 30 },
};
export const platformsOf = P => Object.keys(PF).filter(k => PF[k].outs.some(o => (P.outs || []).includes(o)));
export const PSTATE = { scheduled: '예약됨', queued: '올리는 중', posting: '올리는 중', posted: '게시 완료', failed: '실패', unknown: '확인 필요', canceled: '취소', held: '멈춤 · 다시 승인 필요' };
const tag = t => String(t || '').replace(/^#/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 30);
export const tagsOf = (v, n) => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[\s,#]+/)).map(tag).filter(Boolean))].slice(0, n);

// 콘텐츠마다 다른 출처 표시가 붙은 PARTNERS 링크 → 기존 유입 분석(visits·상담의 src.content)으로 콘텐츠별 방문·상담을 잰다
export function linkOf(P, platform, base = SITE) {
  const path = P.vid ? `car/?id=${encodeURIComponent(P.vid)}&` : '?';
  return `${base}${path}utm_source=${platform}&utm_medium=content&utm_campaign=cs&utm_content=${encodeURIComponent(String(P.id || '').slice(0, 40))}`;
}
// AI 없이 만드는 초안(무료): 계획의 제목·핵심 메시지·첫 문장에서. 대표가 고치거나 'AI로 쓰기'로 바꾼다
const BASE_TAGS = ['테슬라', '테슬라중고차', '전기차', 'PARTNERS'];
const TYPE_TAGS = { guide: ['테슬라구매', '중고차구매팁'], care: ['테슬라관리', '전기차관리'], brand: ['테슬라전문'], listing_new: ['테슬라매물', '중고테슬라'], price_drop: ['테슬라매물', '가격인하'], news: ['테슬라뉴스'], market: ['중고차시세'] };
export function metaDraft(P, platform) {
  const pl = P.plan || {}, b = (pl.boards || []).find(z => VIDEO(z.k)) || (pl.boards || [])[0], says = (b?.scenes || []).map(s => s.say).filter(Boolean);
  const title = String(pl.title || P.title || '').slice(0, platform === 'youtube' ? 60 : 0), body = [pl.message, says.slice(1, 3).join(' ')].filter(Boolean).join('\n');
  const words = String(pl.title || '').split(/[\s,·?!]+/).map(tag).filter(w => w.length >= 2 && w.length <= 10).slice(0, 4);
  return { title, text: (platform === 'instagram' ? [pl.hook || pl.title, body].filter(Boolean).join('\n\n') : body).slice(0, 1200), tags: tagsOf([...words, ...(TYPE_TAGS[P.type] || []), ...BASE_TAGS], platform === 'youtube' ? 10 : 15) };
}
// 한도·필수 검사 → 문제 목록(빈 배열이면 게시 가능)
export function checkMeta(platform, m, link = '') {
  const F = PF[platform], out = [], tags = tagsOf(m?.tags, 99), text = String(m?.text || '').trim(), title = String(m?.title || '').trim();
  if (F.title && !title) out.push('제목이 비어 있어요');
  if (F.title && title.length > F.title) out.push(`제목이 ${F.title}자를 넘어요`);
  if (!text) out.push('글이 비어 있어요');
  const full = platform === 'instagram' ? text.length + tags.reduce((a, t) => a + t.length + 2, 0) : text.length + (link ? link.length + 2 : 0);
  if (full > F.text) out.push(`글이 ${num(F.text)}자를 넘어요`);
  if (tags.length > F.tags) out.push(`태그는 ${F.tags}개까지예요`);
  if (/(마감\s*임박|단\s*하루|선착순|100%\s*보장)/.test(`${title} ${text}`)) out.push('확인되지 않은 희소성·보장 표현이 있어요');
  return out;
}
const num = n => Number(n).toLocaleString('ko-KR');
// 플랫폼에 그대로 붙여 넣는 글(직접 올리기용). Instagram은 본문에 링크가 눌리지 않아 프로필 링크 안내를 따로 둔다
export function postText(platform, m, link) {
  const tags = tagsOf(m.tags, PF[platform].tags).map(t => `#${t}`).join(' ');
  return platform === 'youtube' ? [m.text, link, tags].filter(Boolean).join('\n\n') : [m.text, tags].filter(Boolean).join('\n\n');
}
// 내려받기 묶음 목록: 영상·썸네일·자막·글. path는 Storage 경로(화면이 주소로 바꾼다)
export function packageOf(P, platform, m, link) {
  const v = P.video?.vert || P.video?.long, name = String(P.plan?.title || P.title || 'partners').replace(/[\\/:*?"<>|]/g, '').slice(0, 24) || 'partners', out = [];
  if (v?.path || v?.url) out.push({ k: 'video', label: '영상 MP4', path: v.path, url: v.url || '', file: `${name}.mp4` });
  if (v?.thumb) out.push({ k: 'thumb', label: '썸네일', path: v.thumb, file: `${name}-thumb.jpg` });
  if (v?.srt && platform === 'youtube') out.push({ k: 'srt', label: '자막 SRT', path: v.srt, file: `${name}.srt` });
  out.push({ k: 'text', label: '제목·글·태그', text: [PF[platform].title ? `[제목]\n${m.title}` : '', `[글]\n${postText(platform, m, link)}`, platform === 'instagram' ? `[프로필 링크에 넣을 주소]\n${link}` : ''].filter(Boolean).join('\n\n'), file: `${name}-${platform}.txt` });
  return out;
}
// 썸네일 후보: 영상 대표 화면 + 장면 이미지(실제 사진·AI 이미지). 첫 번째가 기본
export function thumbsOf(P) {
  const v = P.video?.vert || P.video?.long, out = [];
  if (v?.thumb) out.push({ id: 'video', label: '영상 첫 화면', path: v.thumb });
  for (const b of P.plan?.boards || []) for (const [i, x] of [...(b.scenes || []), ...(b.pages || [])].entries()) if ((x.asset?.path || x.asset?.url) && out.length < 6 && !out.some(o => o.path === x.asset.path && o.url === x.asset.url)) out.push({ id: x.id, label: `${i + 1}번 ${x.asset.src === 'ai' ? 'AI 이미지' : '사진'}`, path: x.asset.path || '', url: x.asset.url || '' });
  return out;
}
