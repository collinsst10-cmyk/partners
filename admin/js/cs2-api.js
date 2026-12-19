// CONTENT STUDIO 2.0 화면 ↔ 서버 함수 studio(v5.70). 키·유료 호출은 모두 서버에서. 브라우저는 결과만 받는다.
// 예시 미리보기(?demo=1)에서는 서버를 부르지 않고 아래 예시 자료로만 흐름을 보여 준다(시험 모델 Mock, 비용 0, 실제 기록 아님).
import { SDK, getApp, demo, emulator } from '../../js/core/firebase.js';
import * as api from './api.js';

let P = null;
export async function call(action, args = {}) {
  if (demo) return DEMO(action, args);
  P ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'studio', { timeout: 300000 }); })().catch(e => { P = null; throw e; });
  return (await (await P)({ action, ...args })).data;
}
export const isDemo = demo;

/* ---------- 예시 미리보기 자료(지어낸 예시. 실제 모델 기록·비용 아님) ---------- */
const M = (key, label, provider, kind, o = {}) => ({ key, label, provider, kind, tasks: [o.task || kind], api: o.api ?? key.split(':')[1], res: o.res || [], secs: o.secs || null, refs: { images: o.refs || 0 }, frames: o.frames || null, audio: !!o.audio, price: o.price || null, priceSrc: o.src || '', commercial: o.com || 'unchecked', state: o.state || 'inactive', usable: !!o.usable, why: o.why || '비활성(관리자가 켜야 함)', verified: !!o.verified, stats: o.stats || null, candidate: !!o.cand, mock: !!o.mock, lowQuality: !!o.low, existing: !!o.ex, note: o.note || '' });
const DM = () => [...DM0().filter(m => !m.mock), ...DM0().filter(m => m.mock)];
const DM0 = () => [
  M('mock:video-a', '시험 모델 A', 'mock', 'video', { res: ['720p'], secs: { min: 2, max: 10 }, refs: 1, price: { unit: 'sec', usd: { '720p': 0.05 } }, state: 'test', usable: true, why: '시험 모드', mock: true, com: 'ok' }),
  M('mock:video-b', '시험 모델 B', 'mock', 'video', { res: ['720p', '1080p'], secs: { min: 2, max: 10 }, refs: 2, frames: { start: true }, price: { unit: 'sec', usd: { '720p': 0.1, '1080p': 0.2 } }, state: 'test', usable: true, why: '시험 모드', mock: true, com: 'ok', stats: { all: { n: 5, adopt: 4, ok: 5, fail: 0 } }, verified: true }),
  M('mock:video-c', '시험 모델 C', 'mock', 'video', { res: ['720p', '1080p', '4k'], secs: { min: 2, max: 10 }, refs: 3, frames: { start: true, last: true }, audio: true, price: { unit: 'sec', usd: { '720p': 0.15, '1080p': 0.3, '4k': 0.6 } }, state: 'test', usable: true, why: '시험 모드', mock: true, com: 'ok' }),
  M('google:veo-3.1-generate-001', 'Veo 3.1', 'google', 'video', { res: ['720p', '1080p'], secs: { min: 4, max: 8 }, refs: 3, price: { unit: 'sec', usd: { '720p': 0.2, '1080p': 0.2 } }, src: 'Vertex AI Veo 요금표(2026-12-18 확인)', ex: true }),
  M('fal:seedance-2.5-r2v', 'Seedance 2.5 참고 이미지 영상', 'fal', 'video', { res: ['480p', '720p', '1080p', '4k'], secs: { min: 4, max: 30 }, refs: 30, frames: { last: true }, audio: true, price: { unit: 'sec', usd: { '480p': 0.2205, '720p': 0.473, '1080p': 1.164, '4k': 1.84 } }, src: 'https://fal.ai/models/bytedance/seedance-2.5/reference-to-video/llms.txt', why: 'fal.ai 키 미등록' }),
  M('fal:kling-v3-4k-i2v', 'Kling v3 4K 이미지→영상', 'fal', 'video', { res: ['4k'], secs: { min: 3, max: 15 }, refs: 4, frames: { start: true, end: true }, audio: true, price: { unit: 'sec', usd: { '4k': 0.42 } }, src: 'https://fal.ai/models/fal-ai/kling-video/v3/4k/image-to-video', why: 'fal.ai 키 미등록' }),
  M('higgsfield:soul-v2-standard', 'Higgsfield Soul v2 이미지', 'higgsfield', 'image', { why: '단가 미확인(비용 계산 불가)' }),
  M('cand:runway', 'Runway', 'fal', 'video', { api: '', cand: true, why: '공식 API ID 미확인' }),
  M('typecast:ssfm-v30', 'Typecast ssfm-v30', 'typecast', 'voice', { price: { unit: 'kchar', usd: { any: 0.09 } }, com: 'plan', ex: true, state: 'active', usable: true, why: '활성' }),
  M('elevenlabs:multilingual-v2', 'ElevenLabs Multilingual v2', 'elevenlabs', 'voice', { price: { unit: 'kchar', usd: { any: 0.08 } }, src: 'https://elevenlabs.io/pricing/api', why: 'ElevenLabs 키 미등록' }),
  M('elevenlabs:v3', 'ElevenLabs v3', 'elevenlabs', 'voice', { price: { unit: 'kchar', usd: { any: 0.08 } }, src: 'https://elevenlabs.io/pricing/api', why: 'ElevenLabs 키 미등록' }),
  M('google:google-tts', 'Google Cloud TTS (Neural2·Wavenet)', 'google', 'voice', { price: { unit: 'kchar', usd: { any: 0.016 } }, low: true, ex: true, note: '사용자 평가: 품질 낮음' }),
  M('elevenlabs:sfx', 'ElevenLabs 효과음', 'elevenlabs', 'sfx', { price: { unit: 'min', usd: { any: 0.12 } }, why: '연결 코드 준비 전' }),
  M('elevenlabs:music', 'ElevenLabs 음악', 'elevenlabs', 'music', { price: { unit: 'min', usd: { any: 0.15 } }, com: 'plan', why: '연결 코드 준비 전' }),
  M('anthropic:claude-opus-5-5', 'Claude Opus 5.5', 'anthropic', 'text', { task: 'plan', price: { unit: 'mtok', usd: { in: 5, out: 25 } }, ex: true, state: 'active', usable: true, why: '활성', verified: true }),
];
const MODES = { AUTO: { label: 'AI가 알아서', hint: '콘텐츠 종류에 맞춰 아래 모드 중 하나를 고름' }, ECO: { label: '절약', hint: '720p 이상, 비용 낮은 순', pool: 'standard' }, STANDARD: { label: '기본', hint: '1080p 이상, 실제 기록 좋은 순', pool: 'standard' }, CINEMATIC: { label: '시네마틱', hint: '1080p 이상 + 차량 모습 고정(참고 이미지) 필수', pool: 'premium' }, SIGNATURE: { label: '시그니처', hint: '4K 가능 모델 우선, 최소 1080p', pool: 'premium' }, CUSTOM: { label: '직접 지정', hint: '관리자가 작업별 모델을 정함', pool: 'premium' } };
const DICT = [['FSD', '에프에스디'], ['OTA', '오티에이'], ['HW4', '하드웨어 포'], ['SOH', '에스오에이치'], ['kWh', '킬로와트시'], ['Model Y', '모델 와이'], ['Model 3', '모델 쓰리'], ['Supercharger', '슈퍼차저']];
const PV = [['anthropic', 'Anthropic', true, true], ['openai', 'OpenAI', true, false], ['google', 'Google Cloud(Vertex·TTS·STT)', false, null], ['typecast', 'Typecast', true, true], ['higgsfield', 'Higgsfield', true, false], ['elevenlabs', 'ElevenLabs', true, false], ['fal', 'fal.ai', true, false], ['replicate', 'Replicate', true, false], ['mock', '시험용(Mock)', false, null]];
const S = { settings: { mock: true, mode: 'AUTO', fixed: {}, premium: { on: false, monthWon: 0, projectWon: 0, sceneWon: 0, provider: {} }, dict: DICT, presets: { guide: { model: 'typecast:ssfm-v30', voice: 'tc_demo01', name: '차분한 남성', speed: 1 }, battle: {}, news: {}, brand: {}, listing: {} }, radarAt: 0 }, boards: {}, arenas: {}, n: 0 };
const fx = 1450, est = (m, res, secs) => Math.max(1, Math.ceil((m.price?.usd?.[res] || 0) * secs * fx));
const SC = [
  ['첫 눈 오는 새벽, 두 대의 테슬라', 6, 'ai_video', 'wide', 'push', '24mm', '기대', 'Two original electric SUVs facing each other on a snowy mountain road at dawn, cinematic'],
  ['겨울 주행거리, 무엇이 다를까', 5, 'motion', 'medium', 'static', '35mm', '궁금함', ''],
  ['히트펌프가 켜지는 순간', 6, 'ai_video', 'detail', 'orbit', 'macro', '놀람', 'Macro shot of glowing heat pump energy flow inside an electric car, blue light, frost'],
  ['실제 차량 배터리 확인', 5, 'real', 'close', 'handheld', '50mm', '신뢰', ''],
  ['결승선, 남은 주행거리', 6, 'ai_video', 'tracking', 'whip', '35mm', '쾌감', 'Tracking shot of two cars crossing a snowy finish line, snow spray, dramatic backlight'],
  ['PARTNERS에서 확인하세요', 4, 'motion', 'medium', 'pull', '50mm', '안심', ''],
];
function board(mode) {
  const L = DM(), pick = res => L.filter(m => m.usable && m.kind === 'video' && m.res.includes(res));
  return { v: 2, concept: '겨울 주행거리 배틀: 같은 조건, 다른 결과', hook: '영하 10도, 두 테슬라 중 누가 더 멀리 갈까?', story: ['눈길 출발', '주행거리 차이의 이유', '히트펌프와 예열', '결승과 정리'], cta: '실제 차량 배터리 상태는 PARTNERS에서 확인하세요', ratio: '9:16', mode,
    scenes: SC.map(([title, secs, gen, cam, move, lens, emotion, prompt], i) => { const c = gen === 'ai_video' ? pick('1080p') : []; const top = c.find(m => m.stats) || c[0];
      return { id: `s${i + 1}`, title, secs, gen, cam, move, lens, emotion, prompt, say: ['영하 10도, 같은 출발선.', '겨울엔 주행거리가 줄어듭니다. 차이는 어디서 날까요?', '비밀은 히트펌프와 배터리 예열.', '실제 차의 배터리 상태(SOH)를 직접 보여 드려요.', '먼저 들어온 차는 남은 주행거리가 18km 더 많았습니다.', 'PARTNERS에서 확인하세요.'][i], light: i % 2 ? 'soft overcast' : 'cold dawn backlight', color: 'teal-silver, low saturation', composition: 'center, leading lines', motion: gen === 'ai_video' ? 'cars move forward, snow spray' : '', physics: gen === 'ai_video' ? 'snow particles, breath of cold air' : '', transition: ['cut', 'whip', 'light', 'cut', 'whip', 'fade'][i], sound: ['wind', 'beat in', 'hum', 'room tone', 'whoosh', 'logo hit'][i], fx: '',
        model: top?.key || '', why: gen === 'real' ? '실촬영 영상 사용' : gen === 'motion' ? '그래픽으로 제작(AI 생성 없음)' : top?.stats ? '실제 평가 5회 · 채택 80%' : '검증 자료 없음(미검증) · 조건을 지원하는 모델 중 비용 순', est: top ? est(top, '1080p', secs) : 0, unverified: !top?.stats, lock: false, state: 'todo', take: '' }; }) };
}
async function DEMO(a, x) {
  await new Promise(r => setTimeout(r, 120));
  const pv = PV.map(([id, name, secret, has]) => ({ id, name, secret, has: secret ? has : null, doc: id === 'mock' ? '' : `https://docs.example/${id}`, checked: '2026-12-19', signup: secret ? '#' : '', keyForm: id === 'higgsfield' ? 'id:secret' : '', existing: ['anthropic', 'openai', 'google', 'typecast'].includes(id) }));
  if (a === 'state') return { owner: true, providers: pv, models: DM(), modes: MODES, settings: S.settings, premiumMonth: 0, radar: [{ id: 'el_eleven_flash_v3', provider: 'elevenlabs', api: 'eleven_flash_v3', name: 'Eleven Flash v3(예시)', kind: 'new', at: null }], states: { active: '활성', inactive: '비활성', test: '테스트', retired: '지원 종료' }, commercial: { ok: '상업 이용 확인', plan: '유료 플랜에서 상업 이용', unchecked: '상업 이용 조건 미확인', no: '상업 이용 불가' } };
  if (a === 'settings') { Object.assign(S.settings, x); return S.settings; }
  if (a === 'direct') { S.boards[x.pid] = { ...board(x.brief?.mode || 'AUTO'), brief: x.brief }; return { board: S.boards[x.pid], won: 0 }; }
  if (a === 'route') { const b = S.boards[x.pid]; if (b) b.mode = x.mode || b.mode; return { scenes: b?.scenes || [], mode: b?.mode, recs: {} }; }
  if (a === 'edit') { const b = S.boards[x.pid]; b.scenes = b.scenes.map(s => s.id !== x.id ? s : x.op === 'lock' ? { ...s, lock: !s.lock } : s.lock ? s : { ...s, ...x.patch, state: 'todo' }); return { scenes: b.scenes }; }
  if (a === 'quote') { const b = S.boards[x.pid], sc = b.scenes.find(s => s.id === x.scene), L = DM(); const items = [], skipped = [];
    for (const k of x.models) { const m = L.find(y => y.key === k); if (!m?.usable) { skipped.push({ key: k, why: m?.why || '-' }); continue; } if (!m.res.includes(x.res)) { skipped.push({ key: k, why: `해상도 ${x.res} 미지원(낮춰서 비교하지 않음)` }); continue; } items.push({ key: k, label: m.label, provider: m.provider, res: x.res, est: 0, regen: 0, sim: est(m, x.res, sc.secs), mock: true, unverified: !m.verified }); }
    const id = `ar${++S.n}`, total = items.reduce((s, i) => s + i.est, 0); S.arenas[id] = { pid: x.pid, scene: x.scene, items, n: 0 }; return { id, items, skipped, total, regenMax: total, token: 't', pool: 'mock' }; }
  if (a === 'approve') { const r = S.arenas[x.id]; r.jobs = r.items.map(i => ({ id: `${x.id}_${i.key}`, model: i.key, provider: 'mock', state: 'running', mock: true, est: i.est })); return { state: 'running', jobs: r.jobs }; }
  if (a === 'poll') { const r = S.arenas[x.id]; r.n++; if (r.n > 1) r.jobs = r.jobs.map((j, k) => ({ ...j, state: 'done', won: 0, ms: 41000 + k * 17000 })); return { jobs: r.jobs, scene: r.scene, pid: r.pid }; }
  if (a === 'rate') { for (const r of Object.values(S.arenas)) { const j = (r.jobs || []).find(j => j.id === x.job); if (j) { j.verdict = x.verdict; if (['adopt', 'lock'].includes(x.verdict)) { const b = S.boards[r.pid]; b.scenes = b.scenes.map(s => s.id === r.scene ? { ...s, take: x.job, model: j.model, state: 'done', lock: x.verdict === 'lock' || s.lock } : s); } } } return { ok: true }; }
  if (a === 'qc') return { items: [['freeze', '정지 화면 과다', 'tech', 'pass', '1.2초 정지'], ['black', '검은 화면', 'tech', 'pass', '0.0초'], ['loud', '음량', 'tech', 'pass', '-14.6 LUFS(목표 -14)'], ['clip', '클리핑', 'tech', 'pass', '최대 -1.8 dBFS'], ['silence', '무음 구간', 'tech', 'pass', '0.4초'], ['length', '계획 대비 길이', 'tech', 'warn', '36.8초 / 계획 32초'], ['capcut', '자막 잘림', 'tech', 'pass', ''], ['typo', '자막 오탈자', 'owner', x.owner?.typo ? 'pass' : 'manual', '자동 판정 불가'], ['dup', '중복 장면', 'tech', 'pass', ''], ['sync', '음성·영상 싱크(장면 길이)', 'tech', 'pass', '입 모양 싱크는 수동 확인'], ['look', '차량 외형 변형·일관성', 'owner', x.owner?.look ? 'pass' : 'manual', '대표 확인 필요'], ['motion', '비정상 움직임', 'owner', x.owner?.motion ? 'pass' : 'manual', '대표 확인 필요'], ['facts', '사실 정보', 'tech', 'pass', '수치가 자료와 일치'], ['disclose', '필수 고지(AI 생성 연출 표시)', 'tech', 'pass', '표시됨']].map(([k, label, by, state, note]) => ({ k, label, by, state, note })), coverage: 71, score: 95, approved: !!x.owner?.ok, publishable: !!x.owner?.ok, manual: 3, cons: [] };
  if (a === 'cost') return { held: 0, spent: 0, failed: 0, canceled: 0, discarded: 0, unknown: 0, adopted: 0, adoptedN: 0, perAdopted: null, n: 0 };
  if (a === 'perf') return { cost: 0, views: null, retention: null, clicks: null, carViews: null, consults: null, visits: null, contracts: null, perConsult: null, perContract: null };
  if (a === 'radar') return { found: [], manual: PV.filter(p => p[2] && p[0] !== 'elevenlabs').map(([provider, name]) => ({ provider, name, doc: '#', why: '공식 모델 목록 API 미확인 → 관리자 수동 갱신' })) };
  if (a === 'voiceQuote') return { items: DM().filter(m => m.kind === 'voice' && x.models.includes(m.key)).map(m => ({ key: m.key, label: m.label, usable: m.usable, why: m.why, cost: { won: Math.ceil((m.price?.usd?.any || 0) * x.text.length / 1000 * fx) }, lowQuality: m.lowQuality })), dict: DICT.length };
  if (['key', 'removeKey', 'model'].includes(a)) throw new Error('예시 미리보기에서는 키·모델 설정을 바꾸지 않아요');
  return {};
}
export const demoBoard = pid => S.boards[pid] || null;
