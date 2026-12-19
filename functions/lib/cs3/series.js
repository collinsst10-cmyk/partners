// CONTENT STUDIO 3.0 SERIES MANAGEMENT(v5.140, PHASE 07). 반복 제작 시리즈의 기본값(길이·비율·성우·스타일·등급·예산·CTA·채널)을 저장하고
// 이전 편을 바탕으로 다음 편 기획 입력(brief)을 만든다. 소재·대본 중복은 글자 3개 묶음 겹침(Jaccard)으로 찾는다(AI 판단 아님, 무료).
// 매물 시리즈(PARTNERS PICK·CHECK PARTNERS)는 AI 이미지·영상 생성이 서버에서 막힌다(listing → 실촬영만).
const s = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
export const DEFAULTS = [
  { id: 'battle', name: 'TESLA BATTLE', desc: '차량 대결·애니메이션', goal: '신규 유입·구독', kind: 'battle', secs: 30, ratio: '9:16', tier: 'PRO', style: 'battle' },
  { id: 'news', name: 'TESLA NEWS', desc: '테슬라 뉴스·기술 동향', goal: '반복 방문', kind: 'news', secs: 45, ratio: '9:16', tier: 'LITE', style: 'documentary' },
  { id: 'guide', name: 'TESLA GUIDE', desc: '구매 요령·관리법·옵션 설명', goal: '전문성·상담 유도', kind: 'guide', secs: 45, ratio: '9:16', tier: 'PRO', style: 'cinematic' },
  { id: 'check', name: 'CHECK PARTNERS', desc: '대표 직접 점검·실촬영', goal: '신뢰 형성', kind: 'listing', secs: 60, ratio: '9:16', tier: 'LITE', style: 'documentary', real: true },
  { id: 'story', name: 'TESLA STORY', desc: '흥미로운 테슬라 이야기', goal: '시청 지속·구독', kind: 'brand', secs: 60, ratio: '16:9', tier: 'ULTRA', style: 'cinematic' },
  { id: 'pick', name: 'PARTNERS PICK', desc: '실제 추천 매물', goal: '매물 조회·상담 전환', kind: 'listing', secs: 30, ratio: '9:16', tier: 'LITE', style: 'cinematic', real: true },
];
const KINDS = ['battle', 'news', 'guide', 'listing', 'brand', 'stock'], TIERS = ['LITE', 'PRO', 'ULTRA'], CH = ['youtube', 'shorts', 'reels', 'igcard', 'web', 'kakao'];
export function seriesOf(x = {}) {
  const n = (v, lo, hi, d) => Number.isFinite(+v) ? Math.min(Math.max(Math.round(+v), lo), hi) : d, kind = KINDS.includes(x.kind) ? x.kind : 'guide';
  return { id: /^[a-z0-9_-]{2,30}$/.test(x.id || '') ? x.id : '', name: s(x.name, 40), desc: s(x.desc, 120), goal: s(x.goal, 60), audience: s(x.audience, 80), kind, real: kind === 'listing' || x.real === true,
    secs: n(x.secs, 10, 180, 30), ratio: ['9:16', '16:9', '1:1', '4:5'].includes(x.ratio) ? x.ratio : '9:16', tier: TIERS.includes(x.tier) ? x.tier : 'LITE', capWon: n(x.capWon, 0, 1e6, 0),
    voice: s(x.voice, 80), tone: s(x.tone, 60), style: s(x.style, 20), character: s(x.character, 200), world: s(x.world, 200), models: Array.isArray(x.models) ? x.models.filter(k => /^[\w:.~-]{3,80}$/.test(k)).slice(0, 6) : [],
    caption: s(x.caption, 40), music: s(x.music, 60), sfx: s(x.sfx, 60), intro: s(x.intro, 120), outro: s(x.outro, 120), thumb: s(x.thumb, 120), cta: s(x.cta, 80), channels: (Array.isArray(x.channels) ? x.channels : []).filter(c => CH.includes(c)), preset: s(x.preset, 40) };
}
// 글자 3개 묶음(공백·문장부호 제거, 소문자)
const grams = t => { const x = String(t || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ''), g = new Set(); for (let i = 0; i + 3 <= x.length; i++) g.add(x.slice(i, i + 3)); return g; };
export function similarity(a, b) { const A = grams(a), B = grams(b); if (!A.size || !B.size) return 0; let n = 0; for (const g of A) if (B.has(g)) n++; return +(n / (A.size + B.size - n)).toFixed(2); }
// 새 소재·대본이 이전 편과 겹치는지: 제목 0.5 이상, 대본 0.45 이상이면 경고(대표가 판단). 장면 반복 = 같은 카메라+움직임+프롬프트 앞부분
export function dupCheck(next = {}, episodes = []) {
  const out = [];
  for (const e of episodes) {
    const t = similarity(next.title, e.title), sc = next.script && e.script ? similarity(next.script, e.script) : 0;
    if (t >= 0.5) out.push({ id: e.id, kind: 'topic', score: t, title: e.title });
    else if (sc >= 0.45) out.push({ id: e.id, kind: 'script', score: sc, title: e.title });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}
export function repeatScenes(scenes = []) {
  const seen = new Map(), out = [];
  for (const x of scenes) { const k = `${x.cam}|${x.move}|${String(x.prompt || '').slice(0, 40).toLowerCase()}`; if (seen.has(k)) out.push({ id: x.id, same: seen.get(k) }); else seen.set(k, x.id); }
  return out;
}
// 다음 편 기획 입력: 시리즈 기본값 + 이전 편(최근 3편 제목·Hook)을 '피할 것'으로 넘긴다. 캐릭터·세계관은 그대로 유지
export function nextBrief(se, episodes = [], topic = '') {
  const last = episodes.slice(0, 3);
  return { topic: s(topic, 120) || `${se.name} ${episodes.length + 1}편`, kind: se.kind, secs: se.secs, ratio: se.ratio, style: se.style || 'cinematic', audience: se.audience || se.goal, mood: se.tone,
    seriesNote: [`시리즈 ${se.name}(${se.desc}) ${episodes.length + 1}편`, se.character && `캐릭터 유지: ${se.character}`, se.world && `세계관 유지: ${se.world}`, se.cta && `마지막 행동 유도: ${se.cta}`, last.length && `이전 편과 다른 소재·Hook: ${last.map(e => `${e.title}${e.hook ? `(${e.hook})` : ''}`).join(' / ')}`].filter(Boolean).join('. ').slice(0, 400),
    tierP: se.tier, listing: se.real };
}
