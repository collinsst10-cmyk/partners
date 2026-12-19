// AI CENTER MODEL HUB(v5.30): 모델 등록 구조. 단가는 이미 쓰고 있는 각 엔진의 표를 그대로 가져온다(중복 단가표 없음).
// 원칙: 공식 문서·실제 호출로 확인한 모델만 id를 적는다. 후보(Kling·Seedance·Gemini Omni)는 id 없이 '미등록'으로만 둔다.
// 상태는 저장하지 않고 매번 계산한다: 키 등록 여부(Secret Manager) + 실제 호출 기록(aiUsageLogs·검증 기록) + 사용 중지 설정.
import { PRICES } from '../ai/budget.js';
import { IMG_MODELS } from '../content-visual.js';
import { VID_MODELS } from '../content-motion.js';
import { TTS_VOICES, TYPECAST } from '../content-audio.js';
import { STT_USD_MIN } from '../content-cut.js';

// 공급자: key = 비밀 저장소 이름(ai-<key>-key). google = 서버 서비스 계정 권한으로 부르므로 키가 없다
export const PROVIDERS = {
  claude: { name: 'Anthropic', key: 'claude' },
  openai: { name: 'OpenAI', key: 'openai' },
  google: { name: 'Google Cloud', key: null },
  typecast: { name: 'Typecast', key: 'typecast' },
  kling: { name: 'Kling', key: null, candidate: true },
  seedance: { name: 'Seedance', key: null, candidate: true },
};
// 업무 묶음(기존 AI 작업 이름 → 업무). 화면·등급·자동화·지식이 모두 이 묶음을 기준으로 한다
export const GROUPS = {
  consult: { label: '고객 일반 상담', tasks: ['ask', 'askg'], tier: 'ECO', budget: 'customer' },
  recommend: { label: '차량 추천', tasks: ['recommend'], tier: 'BALANCED', budget: 'customer' },
  listing: { label: '매물 등록·판매 문구', tasks: ['story', 'copy', 'checksum', 'checkparse'], tier: 'BALANCED', budget: 'admin' },
  verify: { label: '차량 정보 검증(서류 읽기)', tasks: ['docs'], tier: 'PRO', budget: 'admin' },
  photo: { label: '매물 사진', tasks: ['photos', 'optart', 'caption'], tier: 'PRO', budget: 'admin' },
  assist: { label: '상담 지원·질문 분석', tasks: ['talk', 'reply', 'leadnote', 'qa', 'faq'], tier: 'BALANCED', budget: 'admin' },
  market: { label: '수요·시장 분석', tasks: ['demand'], tier: 'BALANCED', budget: 'admin' },
  research: { label: '월간 수요 조사(웹 검색)', tasks: ['dresearch'], tier: 'PRO', budget: 'admin' },
  brief: { label: 'HOME 운영 브리핑', tasks: ['homebrief'], tier: 'ECO', budget: 'admin' },
  news: { label: '뉴스 수집', tasks: ['tnews'], tier: 'ECO', budget: 'admin' },
  member: { label: '회원 화면 촬영 읽기', tasks: ['mscan'], tier: 'BALANCED', budget: 'admin' },
  content: { label: '콘텐츠 기획', tasks: ['cs_ideas', 'cs_plan', 'cs_scene', 'cs_meta', 'cs_cut', 'cs_direct'], tier: 'PRO', budget: 'admin' },
  system: { label: '연결 확인', tasks: ['ping', 'ac_compare'], tier: 'ECO', budget: 'admin', hidden: true },
};
export const groupOf = task => Object.keys(GROUPS).find(g => GROUPS[g].tasks.includes(task)) || 'system';

const SRC = {
  claude: 'Anthropic 공식 가격표(2026-11 확인, ai/budget.js)', astra: 'OpenAI 공식 모델 문서(2026-12-19 확인, ai/budget.js)',
  vertexImg: 'Vertex AI 요금표(2026-12-18 확인, content-visual.js)', vertexVid: 'Vertex AI Veo 요금표(2026-12-18 확인, content-motion.js)',
  tts: 'Cloud Text-to-Speech 요금(content-audio.js)', typecast: 'Typecast API 요금(2026-12-19 확인, content-audio.js)', stt: 'Speech-to-Text V2 요금(content-cut.js)',
};
// unit: 과금 단위. price: 화면 표시용 USD. io: 입력→출력. tasks: 지원 업무(GROUPS 키). alt: 대체 가능 모델
const text = (id, label, p, src, extra = {}) => ({ id, label, kind: 'text', provider: /^gpt-/.test(id) ? 'openai' : 'claude', io: '글·이미지 → 글', unit: '100만 토큰', price: { in: p[0], out: p[1] }, src, ...extra });
// 순환 import(content-visual → policy → catalog) 때문에 처음 쓸 때 만든다
let C;
export const catalog = () => C ??= [
  text('claude-haiku-5-5', 'Claude Haiku 5.5', PRICES['claude-haiku-5-5'], SRC.claude, { tasks: ['consult', 'recommend', 'news', 'assist', 'member', 'system'], alt: ['claude-sonnet-5-5'] }),
  text('claude-sonnet-5-5', 'Claude Sonnet 5.5', PRICES['claude-sonnet-5-5'], SRC.claude, { tasks: Object.keys(GROUPS), alt: ['claude-opus-5-5', 'claude-haiku-5-5'] }),
  text('claude-opus-5-5', 'Claude Opus 5.5', PRICES['claude-opus-5-5'], SRC.claude, { tasks: ['listing', 'verify', 'photo', 'content', 'market', 'research', 'system'], alt: ['claude-sonnet-5-5'] }),
  // Astra: 영상 이해(검수·총괄 감독)는 공식 지원 여부를 확인하지 못해 글 기획에만 둔다(미검증 상태 유지)
  text('gpt-6.3-astra', 'GPT-6.3 Astra', PRICES['gpt-6.3-astra'], SRC.astra, { tasks: ['content', 'system'], alt: ['claude-opus-5-5', 'claude-sonnet-5-5'], note: '영상 이해 지원 미확인' }),
  ...Object.entries(IMG_MODELS).map(([id, m]) => ({ id, label: id, kind: 'image', provider: m.by === 'openai' ? 'openai' : 'google', io: '글·이미지 → 이미지', unit: '이미지 1장', price: { each: m.usd }, est: !!m.est, retire: m.retire || '', src: m.by === 'openai' ? SRC.astra + ', 1장 단가 추정' : SRC.vertexImg, tasks: ['content', 'photo'], via: 'contentVisual' })),
  ...Object.entries(VID_MODELS).map(([id, m]) => ({ id, label: m.label, kind: 'video', provider: 'google', io: '글·이미지 → 영상', unit: '생성 1초', price: { each: m.usd['720p'], hi: m.usd['1080p'] }, src: SRC.vertexVid, tasks: ['content'], via: 'contentMotion' })),
  { id: 'google-tts', label: 'Google Cloud TTS (Neural2·Wavenet)', kind: 'voice', provider: 'google', io: '글 → 음성', unit: '100만 글자', price: { each: Math.max(...Object.values(TTS_VOICES).map(v => v.usd)) }, src: SRC.tts, tasks: ['content'], via: 'contentMotion', note: '사용자 평가: 품질 낮음(2026-12-19)' },
  { id: TYPECAST.model, label: `Typecast ${TYPECAST.model}`, kind: 'voice', provider: 'typecast', io: '글 → 음성', unit: '100만 글자', price: { each: TYPECAST.usd }, src: SRC.typecast, tasks: ['content'], via: 'contentMotion' },
  { id: 'chirp_2', label: 'Google Speech-to-Text (chirp_2)', kind: 'stt', provider: 'google', io: '음성 → 글·시각', unit: '1분', price: { each: STT_USD_MIN }, src: SRC.stt, tasks: ['content'], via: 'contentCut' },
  // 후보: 공식 API·상업 이용 조건·계정 접근을 확인하기 전에는 id·단가를 적지 않고 활성화하지 않는다
  { id: '', label: 'Gemini Omni', kind: 'video', provider: 'google', candidate: true, io: '-', unit: '-', price: null, src: '미확인', tasks: [] },
  { id: '', label: 'Kling', kind: 'video', provider: 'kling', candidate: true, io: '-', unit: '-', price: null, src: '미확인', tasks: [] },
  { id: '', label: 'Seedance', kind: 'video', provider: 'seedance', candidate: true, io: '-', unit: '-', price: null, src: '미확인', tasks: [] },
];
export const modelOf = id => id ? catalog().find(m => m.id === id) || null : null;
export const textModels = () => catalog().filter(m => m.kind === 'text');

// 상태(8단계): 미등록 / 키 등록 / 설정 필요 / 미검증 / 검증 완료 / 사용 중 / 오류 / 사용 중지
// hasKey: 공급자 키 등록 여부(google은 키가 없어 true), use: 최근 30일 실제 기록 { ok, err, lastOk, lastErr }, rec: 검증 기록 { ok, at }, off: 사용 중지 설정, active: 현재 설정에서 쓰는 모델, ready: 단가·환율 준비
export const STATES = ['미등록', '키 등록', '설정 필요', '미검증', '검증 완료', '사용 중', '오류', '사용 중지'];
export function statusOf(m, { hasKey = false, use = null, rec = null, off = false, active = false, ready = true } = {}) {
  if (m.candidate || !m.id) return '미등록';
  if (off) return '사용 중지';
  const p = PROVIDERS[m.provider];
  if (p?.key && !hasKey) return '미등록';
  const okAt = Math.max(use?.lastOk || 0, rec?.ok ? rec.at || 0 : 0), errAt = Math.max(use?.lastErr || 0, rec && !rec.ok ? rec.at || 0 : 0);
  if (errAt && errAt > okAt) return '오류';
  if (okAt) return active ? '사용 중' : '검증 완료';
  if (!ready) return '설정 필요';
  return p?.key ? (active ? '미검증' : '키 등록') : '미검증';
}
// 자동 선택은 실제 성공 기록이 있는 모델만
export const verified = st => st === '검증 완료' || st === '사용 중';
