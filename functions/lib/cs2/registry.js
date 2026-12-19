// CONTENT STUDIO 2.0 MODEL REGISTRY(v5.70). 공급자와 모델을 따로 관리하고, 같은 모델의 여러 공급 경로(route)를 둔다.
// 원칙: 공식 문서에서 확인한 API ID·단가만 적는다. 확인 못 한 값은 비워 두고(null) '미확인'으로 보인다.
// 어떤 모델도 기본으로 켜지지 않는다(state 'inactive'). 켜기·테스트는 관리자 설정, 자동 활성화·자동 유료 테스트 없음.
// 기존 AI CENTER 카탈로그(글·이미지·Veo·Google 음성·타입캐스트·STT)는 다시 적지 않고 변환해서 합친다.
import { catalog } from '../aicenter/catalog.js';
import { NEW3, PROVIDERS3, GEN_OF } from '../cs3/catalog.js';

// 공급자. secret = Secret Manager 이름 ai-<secret>-key(브라우저·Firestore에 키 없음). auth = 공식 문서의 인증 방식
export const PROVIDERS = {
  anthropic: { name: 'Anthropic', secret: 'claude', doc: 'https://docs.anthropic.com', checked: '2026-11', auth: 'x-api-key', existing: true },
  openai: { name: 'OpenAI', secret: 'openai', doc: 'https://platform.openai.com/docs', checked: '2026-12-19', auth: 'Bearer', existing: true },
  google: { name: 'Google Cloud(Vertex·TTS·STT)', secret: null, doc: 'https://cloud.google.com/vertex-ai/generative-ai/docs/video/overview', checked: '2026-12-18', auth: '서비스 계정', existing: true },
  typecast: { name: 'Typecast', secret: 'typecast', doc: 'https://typecast.ai/docs', checked: '2026-12-19', auth: 'X-API-KEY', existing: true },
  // 아래는 v5.70 새 연결(키 등록 전에는 OFF)
  higgsfield: { name: 'Higgsfield', secret: 'higgsfield', doc: 'https://docs.higgsfield.ai/docs/quickstart', checked: '2026-12-19', auth: 'Authorization: Key {id}:{secret}', keyForm: 'id:secret', base: 'https://api.higgsfield.ai', signup: 'https://higgsfield.ai' },
  elevenlabs: { name: 'ElevenLabs', secret: 'elevenlabs', doc: 'https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps', checked: '2026-12-19', auth: 'xi-api-key', base: 'https://api.elevenlabs.io', signup: 'https://elevenlabs.io/app/settings/api-keys', price: 'https://elevenlabs.io/pricing/api' },
  fal: { name: 'fal.ai', secret: 'fal', doc: 'https://fal.ai/docs/model-endpoints/queue', checked: '2026-12-19', auth: 'Authorization: Key {key}', base: 'https://queue.fal.run', signup: 'https://fal.ai/dashboard/keys' },
  replicate: { name: 'Replicate', secret: 'replicate', doc: 'https://replicate.com/docs/topics/predictions/create-a-prediction', checked: '2026-12-19', auth: 'Bearer', base: 'https://api.replicate.com', signup: 'https://replicate.com/account/api-tokens' },
  ...PROVIDERS3, // v5.140 CONTENT STUDIO 3.0 재조사로 더한 공급자(키 등록 전 OFF, 연결 코드 없는 모델은 비교만)
  mock: { name: '시험용(Mock)', secret: null, doc: '', checked: '', auth: '-', mock: true },
};
export const STATES = { active: '활성', inactive: '비활성', test: '테스트', retired: '지원 종료' };
export const COMMERCIAL = { ok: '상업 이용 확인', plan: '유료 플랜에서 상업 이용', unchecked: '상업 이용 조건 미확인', no: '상업 이용 불가' };
export const TASKS = { plan: '기획', review: '검수', image: '이미지', video: '영상', voice: '음성', sfx: '효과음', music: '음악', edit: '편집' };

// 새로 등록하는 모델(공식 페이지에서 확인한 값만). price.usd = 과금 단위당 USD, unit: sec(생성 1초) | kchar(1,000자) | min(1분) | image(1장)
const NEW = [
  { key: 'fal:seedance-2.5-r2v', family: 'seedance-2.5', provider: 'fal', api: 'bytedance/seedance-2.5/reference-to-video', version: '2.5', label: 'Seedance 2.5 참고 이미지 영상', kind: 'video', tasks: ['video'],
    inputs: ['text', 'image', 'video', 'audio'], res: ['480p', '720p', '1080p', '4k'], ratios: ['9:16', '16:9', '1:1', '4:3', '3:4', '21:9'], secs: { min: 4, max: 30 }, refs: { images: 30, form: 'tokens' }, frames: { start: false, end: false, last: true }, audio: true,
    price: { unit: 'sec', usd: { '480p': 0.2205, '720p': 0.473, '1080p': 1.164, '4k': 1.84 }, note: '참고 영상을 넣으면 토큰 과금(입력 영상 길이 포함)으로 바뀜' }, priceSrc: 'https://fal.ai/models/bytedance/seedance-2.5/reference-to-video/llms.txt', commercial: 'unchecked' },
  { key: 'fal:kling-v3-4k-i2v', family: 'kling-v3', provider: 'fal', api: 'fal-ai/kling-video/v3/4k/image-to-video', version: 'v3 4K', label: 'Kling v3 4K 이미지→영상', kind: 'video', tasks: ['video'],
    inputs: ['text', 'image'], res: ['4k'], ratios: ['image'], secs: { min: 3, max: 15 }, refs: { images: 4, form: 'elements' }, frames: { start: true, end: true, last: false }, audio: true,
    price: { unit: 'sec', usd: { '4k': 0.42 } }, priceSrc: 'https://fal.ai/models/fal-ai/kling-video/v3/4k/image-to-video', commercial: 'unchecked', note: '비율은 시작 이미지를 따른다' },
  { key: 'higgsfield:soul-v2-standard', family: 'higgsfield-soul-v2', provider: 'higgsfield', api: 'higgsfield-ai/soul/v2/standard', version: 'v2', label: 'Higgsfield Soul v2 이미지', kind: 'image', tasks: ['image'],
    inputs: ['text'], res: [], ratios: [], secs: null, refs: { images: 0 }, frames: null, audio: false, price: null, priceSrc: '', commercial: 'unchecked', note: '단가 미확인 → 비용을 미리 계산할 수 없어 실행 불가' },
  { key: 'elevenlabs:multilingual-v2', family: 'eleven-multilingual-v2', provider: 'elevenlabs', api: 'eleven_multilingual_v2', version: 'v2', label: 'ElevenLabs Multilingual v2', kind: 'voice', tasks: ['voice'],
    inputs: ['text'], timing: 'char', dict: true, controls: ['stability', 'similarity_boost', 'style', 'speed'], price: { unit: 'kchar', usd: { any: 0.08 } }, priceSrc: 'https://elevenlabs.io/pricing/api', commercial: 'unchecked' },
  { key: 'elevenlabs:v3', family: 'eleven-v3', provider: 'elevenlabs', api: 'eleven_v3', version: 'v3', label: 'ElevenLabs v3', kind: 'voice', tasks: ['voice'],
    inputs: ['text'], timing: 'char', dict: true, controls: ['stability', 'similarity_boost', 'style', 'speed'], price: { unit: 'kchar', usd: { any: 0.08 } }, priceSrc: 'https://elevenlabs.io/pricing/api', commercial: 'unchecked', note: 'API ID(eleven_v3)는 공식 모델 목록으로 연결 시 확인' },
  { key: 'elevenlabs:sfx', family: 'eleven-sfx', provider: 'elevenlabs', api: 'sound-generation', version: '', label: 'ElevenLabs 효과음', kind: 'sfx', tasks: ['sfx'], inputs: ['text'],
    price: { unit: 'min', usd: { any: 0.12 } }, priceSrc: 'https://elevenlabs.io/pricing/api', commercial: 'unchecked', note: '공식 가격표: Royalty-free. 연결 코드는 요청 형식 확인 뒤', noAdapter: true },
  { key: 'elevenlabs:music', family: 'eleven-music', provider: 'elevenlabs', api: 'music', version: '', label: 'ElevenLabs 음악', kind: 'music', tasks: ['music'], inputs: ['text'],
    price: { unit: 'min', usd: { any: 0.15 } }, priceSrc: 'https://elevenlabs.io/pricing/api', commercial: 'plan', note: '공식 가격표: Starter 이상 상업 이용. 연결 코드는 요청 형식 확인 뒤', noAdapter: true },
  // 후보: API ID·단가 미확인 → 등록만, 실행 불가
  ...['Runway', 'Hailuo', 'Wan(Higgsfield)', 'Seedance(Higgsfield)', 'Seedream', 'FLUX'].map(n => ({ key: `cand:${n.toLowerCase().replace(/\W+/g, '-')}`, family: n, provider: /Higgsfield/.test(n) ? 'higgsfield' : 'fal', api: '', label: n, kind: /Seedream|FLUX/.test(n) ? 'image' : 'video', tasks: [/Seedream|FLUX/.test(n) ? 'image' : 'video'], candidate: true, price: null, commercial: 'unchecked', note: '공식 API ID·단가 확인 전' })),
];
// 시험용 모델(Mock): 화면·흐름 검증 전용. 실제 공급자 호출 없음, 비용 0. 시험 모드에서만 보인다
export const MOCKS = ['A', 'B', 'C'].map((x, i) => ({ key: `mock:video-${x.toLowerCase()}`, family: `mock-${x}`, provider: 'mock', api: `mock-video-${x}`, version: 'mock', label: `시험 모델 ${x}`, kind: 'video', tasks: ['video'],
  inputs: ['text', 'image'], res: ['720p', '1080p', '4k'].slice(0, i + 1), ratios: ['9:16', '16:9', '1:1'], secs: { min: 2, max: 10 }, refs: { images: i + 1, form: 'list' }, frames: { start: i > 0, end: false, last: i === 2 }, audio: i === 2,
  price: { unit: 'sec', usd: { '720p': 0.05 * (i + 1), '1080p': 0.1 * (i + 1), '4k': 0.2 * (i + 1) } }, priceSrc: 'mock', commercial: 'ok', mock: true }));

// 기존 카탈로그 → 같은 모양
const PMAP = { claude: 'anthropic', openai: 'openai', google: 'google', typecast: 'typecast' };
function fromCatalog(m) {
  const provider = PMAP[m.provider] || m.provider, base = { key: `${provider}:${m.id}`, family: m.id, provider, api: m.id, version: '', label: m.label, existing: true, commercial: provider === 'typecast' ? 'plan' : 'unchecked', priceSrc: m.src, note: m.note || '' };
  if (m.kind === 'text') return { ...base, kind: 'text', tasks: ['plan', 'review'], inputs: ['text', 'image'], price: { unit: 'mtok', usd: { in: m.price.in, out: m.price.out } } };
  if (m.kind === 'image') return { ...base, kind: 'image', tasks: ['image'], inputs: ['text', 'image'], price: { unit: 'image', usd: { any: m.price.each } }, est: m.est };
  if (m.kind === 'video') return { ...base, kind: 'video', tasks: ['video'], inputs: ['text', 'image'], res: ['720p', '1080p'], ratios: ['9:16', '16:9'], secs: { min: 4, max: 8, steps: [4, 6, 8] }, refs: { images: 3, form: 'asset' }, frames: { start: false, end: false, last: false }, audio: false, price: { unit: 'sec', usd: { '720p': m.price.each, '1080p': m.price.hi } }, adapter: 'veo' };
  if (m.kind === 'voice') return { ...base, kind: 'voice', tasks: ['voice'], inputs: ['text'], timing: provider === 'google' ? 'mark' : 'ratio', price: { unit: 'kchar', usd: { any: m.price.each / 1000 } }, lowQuality: provider === 'google' };
  if (m.kind === 'stt') return { ...base, kind: 'stt', tasks: ['edit'], inputs: ['audio'], price: { unit: 'min', usd: { any: m.price.each } } };
  return null;
}
let R;
// v5.140: 재조사 모델(NEW3)을 더하고, 공식 API ID가 확인돼 실제 모델로 들어온 후보(Wan·Seedance Higgsfield)는 뺀다
const CAND_DONE = new Set(['cand:wan-higgsfield-', 'cand:seedance-higgsfield-']);
export const registry = () => R ??= [...catalog().filter(m => m.id && !m.candidate).map(fromCatalog).filter(Boolean), ...NEW.filter(m => !CAND_DONE.has(m.key)), ...NEW3, ...MOCKS]
  .map(m => ({ ...m, gen: m.gen || GEN_OF[m.key] || (m.kind === 'video' ? (m.adapter === 'veo' ? 't2v' : '?') : ''), family: m.adapter === 'veo' && /veo-3\.1-generate/.test(m.api) ? 'veo-3.1' : m.family }));
export const modelByKey = k => registry().find(m => m.key === k) || null;
export const routesOf = family => registry().filter(m => m.family === family);

// 실행 가능 여부: 공식 문서 확인 + API ID + 단가 + 공급자 키 + 관리자 상태(active·test). 이유를 함께 돌려준다
// over = studioModels 문서(관리자 상태·검증 기록), keys = { 공급자: 키 등록 여부 }, mock = 시험 모드
export function usable(m, { over = {}, keys = {}, mock = false } = {}) {
  if (!m) return { ok: false, why: '모델 없음' };
  if (m.mock) return mock ? { ok: true, why: '시험 모드' } : { ok: false, why: '시험 모드에서만' };
  if (m.candidate || !m.api) return { ok: false, why: '공식 API ID 미확인' };
  if (m.noAdapter) return { ok: false, why: '연결 코드 준비 전' };
  const st = over.state || 'inactive';
  if (st === 'retired') return { ok: false, why: '지원 종료' };
  if (st === 'inactive') return { ok: false, why: '비활성(관리자가 켜야 함)' };
  if (!m.price) return { ok: false, why: '단가 미확인(비용 계산 불가)' };
  const p = PROVIDERS[m.provider]; if (p?.secret && !keys[m.provider]) return { ok: false, why: `${p.name} 키 미등록` };
  return { ok: true, why: st === 'test' ? '테스트 상태' : '활성' };
}
// 화면 표시 상태. 실제 호출 기록이 없으면 '미검증'(사용 가능과 구분)
export function view(m, ctx = {}) {
  const u = usable(m, ctx), o = ctx.over || {};
  return { ...m, state: m.mock ? 'test' : o.state || 'inactive', usable: u.ok, why: u.why, verified: !!o.okAt && (!o.errAt || o.okAt > o.errAt), stats: o.stats || null, commercial: o.commercial || m.commercial, priceOver: o.price || null };
}
