// AI 서비스 공통 계층. 호출·한도·비용 정산은 서버 함수(ai)가 한다. 비밀 키는 브라우저에 두지 않는다
// 서버가 꺼져 있거나 한도를 넘으면 오류를 돌려주고, 화면은 기존 문구 틀 기능을 그대로 쓴다
import { SDK, getApp, liveApp, demo, emulator, fs, clearCache } from '../../js/core/firebase.js';
import * as api from './api.js';
import * as S from './suite.js';

// 금액은 사업주 확정 전 임시값(서버 functions/lib/ai/budget.js DEFAULTS와 같게)
// Claude 공식 단가(USD/100만 토큰). 서버 functions/lib/ai/budget.js PRICES와 같게. 표의 모델은 단가 입력이 필요 없다
export const MODELS = { 'claude-haiku-5-5': [0.10, 0.50, 'Claude Haiku 5.5 · 가장 저렴, 고객 추천 설명용'], 'claude-sonnet-5-5': [2, 10, 'Claude Sonnet 5.5 · 서류 분석·문구·분석 권장'], 'claude-opus-5-5': [4, 20, 'Claude Opus 5.5 · 고성능, 비쌈'], 'gpt-6.3-astra': [8, 40, 'GPT-6.3 Astra · OpenAI 최상위, 콘텐츠 기획용'] };
export const DEFAULT_AI = { enabled: false, provider: 'claude', model: '', effort: '', priceIn: null, priceOut: null, usdKrw: null, fxAuto: true,
  admin: { day: 30, monthWon: 10000, userDay: 30 }, customer: { enabled: false, model: '', day: 300, monthWon: 20000, sessionDay: 10, appCheck: false } };
// 예시 미리보기: 이 기기의 업무앱 로그인으로 실제 AI를 부른다(시연용). 로그인 안 한 기기는 AI 꺼짐
const liveAuth = async () => { const [a, m] = await Promise.all([liveApp(), import(SDK + 'firebase-auth.js')]); const au = m.getAuth(a); await au.authStateReady(); return au; };
const DEMO_AI = { enabled: true, model: 'claude-sonnet-5-5', fxAuto: true };
export async function settings() {
  if (demo) { const on = await liveAuth().then(au => !!au.currentUser).catch(() => false); return { ...DEFAULT_AI, ...(on ? DEMO_AI : {}), admin: { ...DEFAULT_AI.admin }, customer: { ...DEFAULT_AI.customer } }; }
  const r = await S.read('appSettings', 'ai') || {}, admin = { ...DEFAULT_AI.admin, ...(r.admin || {}) };
  if (!r.admin) { if (r.dailyLimit != null) admin.day = r.dailyLimit; if (r.monthlyWon != null) admin.monthWon = r.monthlyWon; }
  return { ...DEFAULT_AI, ...r, admin, customer: { ...DEFAULT_AI.customer, ...(r.customer || {}) } };
}
// 화면에서 AI 버튼을 보일지(키 등록 여부는 서버가 확인)
export const ready = s => s.enabled === true && !!s.model && (Object.hasOwn(MODELS, s.model) || (+s.priceIn > 0 && +s.priceOut > 0)) && (s.fxAuto === true || +s.usdKrw > 0)
  && (!s.customer?.model || Object.hasOwn(MODELS, s.customer.model) || (+s.priceIn > 0 && +s.priceOut > 0));

let fnP;
const fn = () => fnP ??= (async () => {
  if (demo) { const au = await liveAuth(); if (!au.currentUser) throw new Error('이 기기에서 업무앱에 로그인해야 예시 미리보기에서 AI를 쓸 수 있어요'); }
  const [a, m] = await Promise.all([demo ? liveApp() : getApp(), import(SDK + 'firebase-functions.js'), demo ? null : api.auth()]);
  const f = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(f, '127.0.0.1', 5001);
  return m.httpsCallable(f, 'ai', { timeout: 185000 }); // 서버 ai 함수 180초(긴 콘텐츠 기획)
})().catch(e => { fnP = null; throw e; });
export async function call(action, args = {}) {
  // 키 등록·삭제 등은 서버가 설정을 고치므로 읽기 저장본을 비운다(글 생성·상태 확인은 그대로)
  if (demo) { if (action !== 'run' && action !== 'status') throw new Error('예시 미리보기에서는 AI 설정을 바꿀 수 없어요'); args = { ...args }; delete args.vid; } // 예시 차량 번호는 실제 AI 기록에 남기지 않는다
  try { const r = (await (await fn())({ action, ...args })).data; if (!['run', 'status'].includes(action)) clearCache(); return r; }
  catch (e) { throw new Error(e?.code === 'functions/internal' || !e?.message ? 'AI 서버에서 처리하지 못했습니다' : e.message); }
}
// 취소하면 화면에서만 기다리지 않는다(서버 비용은 정산된다)
export async function ask({ task, data, signal, vid }) {
  const p = call('run', { task, data, ...(vid ? { vid } : {}) });
  const r = signal ? await Promise.race([p, new Promise((_, no) => signal.addEventListener('abort', () => no(Object.assign(new Error('취소'), { name: 'AbortError' })), { once: true }))]) : await p;
  if (typeof r?.text !== 'string') throw new Error('AI 응답 형식이 바르지 않습니다'); return r.text;
}
export const status = () => call('status');
export const setKey = (provider, key) => call('setKey', { provider, key });
export const removeKey = provider => call('removeKey', { provider });
export const test = () => call('test');
// 이번 달 기록(서버가 쓴 aiUsageLogs)
export async function usage() { const f = await fs(), m = new Date(); m.setDate(1); m.setHours(0, 0, 0, 0); return (await f.getDocs(f.query(f.collection(f.db, 'aiUsageLogs'), f.where('at', '>=', m)))).docs.map(d => d.data()); }
// 외부로 보낼 때 개인정보를 지운다
export const scrub = t => String(t || '').replace(/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, '[전화번호]').replace(/\d{6}[-\s]?[1-4]\d{6}/g, '[주민번호]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[이메일]').replace(/\d{2,3}[가-힣]\s?\d{4}/g, '[차량번호]');
