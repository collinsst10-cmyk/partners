// CONTENT STUDIO 3.0 제작 등급(v5.140, PHASE 04). PRO / ULTRA / LITE 이름·상한·서버 차단은 그대로(cs-pick.js HQ, studio approve capWon).
// 가격·해상도만이 아니라 '제작 과정'을 다르게 한다: 등급마다 어떤 단계를 반드시 거치는지(steps)와 검수 기준(gate)을 정한다.
// 4K는 최고 품질의 기준이 아니다: ULTRA도 고품질 FHD(1080p)를 고를 수 있다.
export const STEP = {
  idea: '아이디어·연출 검증', plan: '기획', cross: 'AI 기획 교차 검수', variants: '복수 기획안·연출안 비교', recScene: '장면별 최적 AI 추천', arena2: '주요 장면 복수 AI 비교 생성',
  voice: '전용 성우', voiceEmo: '감정·호흡 단위 음성 연출', lock: 'STYLE LOCK(차량·캐릭터 일관성)', sfx: '장면별 효과음', soundDesign: '정밀 사운드 디자인',
  grade: '색감 통일', gradeScene: '장면별 색보정', camPro: '정밀 카메라·조명·물리 연출', qc1: '완성도 검수', qcMulti: '다중 품질 검수', edit: '기본 편집·음성',
};
export const TIERS = {
  LITE: { label: 'LITE', goal: '아이디어·연출 검증용 저비용 시안', pool: 'standard', res: ['720p', '1080p'], steps: ['idea', 'plan', 'edit'], gate: { passes: 1, voiceLow: true, needLock: false }, arena: 1, plans: 1 },
  PRO: { label: 'PRO', goal: '정규 게시용 고품질 콘텐츠', pool: 'premium', res: ['1080p', '4k'], steps: ['plan', 'cross', 'recScene', 'voice', 'lock', 'sfx', 'grade', 'qc1'], gate: { passes: 1, voiceLow: false, needLock: true }, arena: 1, plans: 1 },
  ULTRA: { label: 'ULTRA', goal: '대표 콘텐츠·브랜드 필름', pool: 'premium', res: ['1080p', '4k'], steps: ['plan', 'variants', 'cross', 'recScene', 'arena2', 'camPro', 'lock', 'voice', 'voiceEmo', 'soundDesign', 'gradeScene', 'qcMulti'], gate: { passes: 2, voiceLow: false, needLock: true }, arena: 2, plans: 3 },
};
// 기존 고르기 카드 → 등급(pro1·pro2 = PRO, mas1·mas2 = ULTRA, LITE 등급들 = LITE). ULTRA FHD는 새 선택지(mas0)
export const HQ_TIER = { pro1: 'PRO', pro2: 'PRO', mas0: 'ULTRA', mas1: 'ULTRA', mas2: 'ULTRA' };
// 2026-12-19 대표 결정: MASTER → ULTRA(이름만 바뀜). 예전 기록(MASTER, mas*)과 새 고르기 카드 키(ult*)도 같은 등급으로 읽는다
export const tierOf = studio => { const t = studio?.tier === 'MASTER' ? 'ULTRA' : studio?.tier, h = String(studio?.hq || ''); return TIERS[t] ? t : HQ_TIER[h] || (/^(mas|ult)/.test(h) ? 'ULTRA' : /^pro/.test(h) ? 'PRO' : studio?.capWon ? 'PRO' : 'LITE'); };
// 등급 과정 점검: 스토리보드·음성·STYLE LOCK·검수 상태 → 단계별 { k, label, state: done|todo|na, note }
export function processOf(studio = {}, P = {}) {
  const t = TIERS[tierOf(studio)], sc = studio.scenes || [], v = studio.voice || {};
  const st = {
    idea: !!(P.idea || P.plan || studio.brief), plan: !!sc.length, cross: !!studio.review?.at, variants: (studio.variants || []).length >= 2, recScene: sc.some(s => s.model) || !sc.some(s => ['ai_video', 'image'].includes(s.gen)),
    arena2: sc.filter(s => s.gen === 'ai_video').every(s => (s.compared || 0) >= 2) && sc.some(s => s.gen === 'ai_video'), voice: !!v.locked && !v.low, voiceEmo: !!v.locked && sc.filter(s => s.say).every(s => s.emo || s.emotion),
    lock: !!(studio.brief?.lock || (studio.assets || []).some(a => a.ok)), sfx: sc.some(s => s.sound), soundDesign: !!studio.mix?.at, grade: !!studio.grade?.on, gradeScene: !!studio.grade?.perScene, camPro: sc.every(s => s.gen !== 'ai_video' || (s.cam && s.move && s.lens && s.light)),
    qc1: !!studio.gate?.at, qcMulti: (studio.gate?.passes || 0) >= 2, edit: !!P.motion?.final || !!P.final?.path,
  };
  return { tier: tierOf(studio), ...t, items: t.steps.map(k => ({ k, label: STEP[k], state: st[k] ? 'done' : 'todo' })) };
}
