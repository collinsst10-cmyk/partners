// CONTENT STUDIO 3.0 BRAND KIT(v5.140, PHASE 06). PARTNERS 브랜드 자산을 한곳(appSettings/studio2.brand)에 모은다.
// 중복 입력 금지: 상담 전화·카카오·유튜브·인스타그램·대표 이름은 기존 업체 정보(dealerProfiles/main)에서 읽기만 한다.
// 자산(로고·워터마크·캐릭터·인트로·아웃트로·효과음·썸네일 틀)은 Storage 경로 + 권리(출처·소유·사용 범위)를 함께 저장한다. 권리 미확인 자산은 자동 사용 안 함.
// 프로젝트를 만들 때 그때의 브랜드 버전(v)을 프로젝트에 남긴다(나중에 브랜드를 바꿔도 지난 영상 기준이 남음).
const s = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
export const ASSETS = { logo: '공식 로고', watermark: '워터마크', character: '대표 캐릭터', intro: '인트로', outro: '아웃트로', sfx: '시그니처 효과음', thumb: '썸네일 템플릿' };
export const SCOPES = { all: '모든 채널', youtube: '유튜브만', instagram: '인스타그램만', web: '홈페이지만', internal: '내부 시안만' };
const HEX = /^#[0-9a-f]{6}$/i;
// 기본 방향(대표 지시): 블랙·화이트·차콜, 절제된 포인트 컬러, 과한 로고·효과·홍보 문구 지양
export const DEFAULT = { colors: { primary: '#111111', paper: '#ffffff', charcoal: '#2b2b2b', accent: '#c8a75a' }, fonts: { title: 'Pretendard', label: 'Montserrat' },
  caption: { size: 60, pos: 'lower', box: 'none', weight: 700, maxChars: 18 }, logo: { pos: 'tr', size: 7, opacity: 0.8, when: 'end' }, voice: '', tone: '테슬라 전문가가 차분하게 설명하는 말투', cta: { youtube: '', instagram: '', web: '', kakao: '' }, assets: [], v: 0 };
export function assetOf(a = {}) {
  const r = a.rights || {};
  return { id: /^[\w-]{2,40}$/.test(a.id || '') ? a.id : '', kind: Object.hasOwn(ASSETS, a.kind) ? a.kind : 'logo', name: s(a.name, 60), path: /^[\w./-]{3,300}$/.test(a.path || '') ? a.path : '',
    rights: { owner: s(r.owner, 60), src: s(r.src, 160), scope: Object.hasOwn(SCOPES, r.scope) ? r.scope : 'internal', until: /^\d{4}-\d{2}-\d{2}$/.test(r.until || '') ? r.until : '', ok: r.ok === true && !!s(r.src, 160) } };
}
export function brandOf(x = {}) {
  const b = { ...DEFAULT, ...(x || {}) }, c = { ...DEFAULT.colors, ...(b.colors || {}) }, cap = { ...DEFAULT.caption, ...(b.caption || {}) }, lg = { ...DEFAULT.logo, ...(b.logo || {}) };
  const n = (v, lo, hi, d) => Number.isFinite(+v) ? Math.min(Math.max(+v, lo), hi) : d;
  return { colors: Object.fromEntries(Object.entries(c).filter(([k]) => Object.hasOwn(DEFAULT.colors, k)).map(([k, v]) => [k, HEX.test(v) ? v.toLowerCase() : DEFAULT.colors[k]])),
    fonts: { title: s(b.fonts?.title, 40) || DEFAULT.fonts.title, label: s(b.fonts?.label, 40) || DEFAULT.fonts.label },
    caption: { size: n(cap.size, 36, 96, 60), pos: ['lower', 'middle', 'upper'].includes(cap.pos) ? cap.pos : 'lower', box: ['none', 'shadow', 'bar'].includes(cap.box) ? cap.box : 'none', weight: [500, 600, 700, 800].includes(+cap.weight) ? +cap.weight : 700, maxChars: n(cap.maxChars, 10, 30, 18) },
    logo: { pos: ['tl', 'tr', 'bl', 'br'].includes(lg.pos) ? lg.pos : 'tr', size: n(lg.size, 3, 15, 7), opacity: n(lg.opacity, 0.2, 1, 0.8), when: ['end', 'always', 'none'].includes(lg.when) ? lg.when : 'end' },
    voice: /^[\w:.~-]{0,80}$/.test(b.voice || '') ? b.voice || '' : '', tone: s(b.tone, 80), cta: Object.fromEntries(['youtube', 'instagram', 'web', 'kakao'].map(k => [k, s(b.cta?.[k], 80)])),
    assets: (Array.isArray(b.assets) ? b.assets : []).map(assetOf).filter(a => a.id && a.path).slice(0, 40), v: Math.max(0, Math.round(+b.v || 0)) };
}
// 업체 정보에서 읽어 오는 연결 정보(입력 칸 없음)
export const linksOf = d => ({ name: s(d?.name, 30), phone: s(d?.phone, 30), kakao: s(d?.kakao, 200), youtube: s(d?.youtube, 200), instagram: s(d?.instagram, 200), site: 'https://collinsst10-cmyk.github.io/partners/' });
// 자동으로 쓸 수 있는 자산: 권리 확인(ok) + 채널 범위 + 기간
export const usableAssets = (b, channel = 'youtube', today = new Date().toISOString().slice(0, 10)) => b.assets.filter(a => a.rights.ok && (a.rights.scope === 'all' || a.rights.scope === channel) && (!a.rights.until || a.rights.until >= today));
// 프로젝트에 남길 브랜드 기준(버전·색·자막·로고 규칙만. 자산은 경로만)
export const stampOf = b => ({ v: b.v, colors: b.colors, caption: b.caption, logo: b.logo, tone: b.tone, voice: b.voice });
