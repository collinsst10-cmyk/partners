// AI CENTER 정책(v5.30): 운영 등급, 업무별 설정, 자동화 수준, 설정 정리. 설정 원본은 appSettings/aiCenter 한 문서(서버 함수만 쓴다).
// 기본값은 '기존 그대로': 모든 업무가 수동(manual, 기존 모델 설정)이고 통합 한도·작업별 최대 비용은 비어 있다 → 저장하기 전에는 동작이 바뀌지 않는다.
import { GROUPS, modelOf } from './catalog.js';

// 운영 등급. models = 자동 선택 후보(앞이 우선), review = 검수 횟수, img = 콘텐츠 이미지 수, res = 영상 해상도, secs = 영상 길이 상한, regen = 재생성 허용
export const TIERS = {
  ECO: { label: 'ECO', note: '비용 최소화', models: ['claude-haiku-5-5', 'claude-sonnet-5-5'], review: 0, img: 1, res: '720p', secs: 15, regen: 0 },
  BALANCED: { label: 'BALANCED', note: '비용·품질 균형', models: ['claude-sonnet-5-5', 'claude-haiku-5-5'], review: 0, img: 2, res: '720p', secs: 30, regen: 1 },
  PRO: { label: 'PRO', note: '고품질·적극 검수', models: ['claude-sonnet-5-5', 'claude-opus-5-5'], review: 1, img: 3, res: '1080p', secs: 45, regen: 2 },
  SIGNATURE: { label: 'SIGNATURE', note: '복수 시안·다중 검수', models: ['claude-opus-5-5', 'gpt-6.3-astra', 'claude-sonnet-5-5'], review: 2, img: 4, res: '1080p', secs: 60, regen: 3 },
};
export const TIER_KEYS = Object.keys(TIERS);
// 사실 검증·개인정보·보안 기준은 등급과 상관없이 같다(서버 tasks.js의 check·filter가 그대로 적용)
export const MODES = { manual: '수동(기존 설정)', auto: 'AUTO', fixed: '모델 지정' };

// 자동화 수준과 대상. wired = 이 화면의 값이 실제 기능을 바꾸는지. 아직 연결 안 된 항목은 현재 동작(now)만 보여 준다(작동하는 것처럼 보이지 않게)
export const LEVELS = { off: 'OFF', suggest: '추천', approve: '승인 후 실행', auto: '자동 실행' };
export const AUTOMATION = [
  { k: 'extract', label: '매물 정보 추출(서류·화면 사진)', group: 'verify', tasks: ['docs'], now: 'approve', nowText: '대표가 값을 골라야 입력칸에 들어감' },
  { k: 'photo', label: '사진 분석·구도·문구', group: 'photo', tasks: ['photos', 'optart', 'caption'], now: 'auto', nowText: '업로드할 때 자동 분류·문구(직접 고친 문구는 유지)' },
  { k: 'describe', label: '차량 설명 작성', group: 'listing', tasks: ['story', 'copy'], now: 'approve', nowText: "초안 → '소개글에 반영'을 눌러야 적용" },
  { k: 'price', label: '적정 가격 분석', group: 'market', now: 'suggest', nowText: '시세 화면 규칙 계산(AI 미사용)', rule: true },
  { k: 'stock', label: '재고 장기화 분석', group: 'market', now: 'suggest', nowText: '재고 경쟁력 규칙 계산(AI 미사용)', rule: true },
  { k: 'match', label: '고객 맞춤 추천', group: 'recommend', tasks: ['recommend'], now: 'auto', nowText: '규칙이 고르고 AI는 설명만(고객 AI 켜짐일 때)' },
  { k: 'answer', label: '상담 답변', group: 'consult', tasks: ['ask', 'askg'], now: 'auto', nowText: 'ASK 자유 질문(고객 AI·ASK 켜짐일 때)' },
  { k: 'follow', label: '후속 연락', group: 'assist', tasks: ['leadnote'], now: 'suggest', nowText: '연락 대상만 추천, 발송은 대표', send: true },
  { k: 'collect', label: '콘텐츠 소재 수집', group: 'content', now: 'auto', nowText: '매일 08:20 수집(AI 미사용)' },
  { k: 'make', label: '기획·대본·이미지·음성·영상', group: 'content', tasks: ['cs_ideas', 'cs_plan', 'cs_scene', 'cs_meta', 'cs_cut', 'cs_direct'], now: 'approve', nowText: '예상 비용 확인 후 제작' },
  { k: 'publish', label: '게시', group: 'content', now: 'approve', nowText: '수동 게시 기록(자동 게시 미연결)', send: true },
  { k: 'stats', label: '성과 분석', group: 'content', now: 'auto', nowText: '규칙 집계(AI 미사용)', rule: true },
];
// OFF는 서버가 실제로 막는다(그 항목의 AI 작업 거절 → 각 화면은 기존 규칙 기능으로 동작). 추천·승인·자동은 각 기능의 현재 동작(now)을 그대로 쓰고 값만 저장한다
export const autoOff = (c, task) => AUTOMATION.some(a => c.auto?.[a.k] === 'off' && (a.tasks || []).includes(task));
// 차량 공개·가격 변경·고객 발송·외부 게시·고비용 제작은 '자동 실행'으로 올릴 수 없다(대표 승인 고정)
export const LOCKED_AUTO = new Set(['follow', 'publish', 'make']);

const num = (v, max) => Number.isFinite(+v) && v !== null && v !== '' && +v > 0 ? Math.min(+v, max) : null;
// 서버가 받은 설정을 정리한다(모르는 키는 버린다)
export function normalizeCenter(raw = {}) {
  const r = raw || {}, route = {}, auto = {}, maxWon = {};
  for (const g of Object.keys(GROUPS)) {
    const x = r.route?.[g] || {};
    const mode = Object.hasOwn(MODES, x.mode) ? x.mode : 'manual', tier = TIER_KEYS.includes(x.tier) ? x.tier : '';
    const model = modelOf(x.model)?.kind === 'text' ? x.model : '', fb = modelOf(x.fallback)?.kind === 'text' && x.fallback !== model ? x.fallback : '';
    route[g] = { mode: mode === 'fixed' && !model ? 'manual' : mode, tier, model, fallback: fb, off: x.off === true };
    const mw = num(r.maxWon?.[g], 100000); if (mw) maxWon[g] = mw;
  }
  for (const a of AUTOMATION) { const v = r.auto?.[a.k]; if (Object.hasOwn(LEVELS, v)) auto[a.k] = LOCKED_AUTO.has(a.k) && v === 'auto' ? 'approve' : v; }
  const alerts = Array.isArray(r.alerts) ? r.alerts.map(Number).filter(x => [50, 80, 100].includes(x)) : [50, 80, 100];
  return {
    tier: TIER_KEYS.includes(r.tier) ? r.tier : 'BALANCED', route, auto, maxWon,
    totalMonthWon: num(r.totalMonthWon, 1e7), alerts: [...new Set(alerts)].sort((a, b) => a - b),
    stop: r.stop === true, stopAt: r.stop === true ? +r.stopAt || 0 : 0, stopBy: r.stop === true ? String(r.stopBy || '').slice(0, 80) : '',
    off: Array.isArray(r.off) ? r.off.filter(id => !!modelOf(id)).slice(0, 40) : [],
    retries: [0, 1].includes(r.retries) ? r.retries : 1, // 공급자 5xx 재시도(기존 1회, 0이면 안 함)
  };
}
// 업무의 실제 등급: 업무별 지정이 있으면 그것. 없으면 전체 품질을 '업무별 추천 등급에서 몇 단계 위·아래'로 쓴다
// (전체 BALANCED = 업무마다 추천 등급 그대로, ECO = 한 단계 아래, PRO = 한 단계 위, SIGNATURE = 두 단계 위). 고객 예산 업무는 BALANCED까지만(고객 예산 보호)
export function tierOf(c, g) {
  const set = c.route?.[g]?.tier; if (set) return set;
  const rec = TIER_KEYS.indexOf(GROUPS[g]?.tier || 'BALANCED'), shift = TIER_KEYS.indexOf(c.tier || 'BALANCED') - 1;
  const max = GROUPS[g]?.budget === 'customer' ? 1 : 3;
  return TIER_KEYS[Math.min(Math.max(rec + shift, 0), max)];
}
export const TIER_KO = { ECO: '절약', BALANCED: '기본', PRO: '고품질', SIGNATURE: '최고급' };
// 대표만 바꾸는 값(예산·중지 해제). 개발자 계정은 모델·등급·자동화만
export const OWNER_KEYS = ['totalMonthWon', 'maxWon', 'alerts'];
