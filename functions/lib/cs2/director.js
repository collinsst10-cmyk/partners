// CONTENT STUDIO 2.0 AI DIRECTOR → 구조화 스토리보드(v5.70). AI CENTER cs_direct 결과(storyboard.js)를 받아
// 장면마다 연출(Shot·카메라·렌즈·빛·색·구도·움직임·물리·전환·소리·타이밍)과 '제작 방식·추천 AI·추천 이유'를 붙여 저장 가능한 모양으로 만든다.
// 대표는 전체 또는 장면별로 고칠 수 있고, 고친 장면만 다시 만든다(storyboard.js 편집 함수 재사용).
import { recommend } from './router.js';
import { LENS, TRANS, GEN } from '../aicenter/storyboard.js';
export { add, remove, move, lock, dup, regenSet, total } from '../aicenter/storyboard.js';

const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const KIND_OF = { ai_video: 'video', image: 'image', real: null, motion: null };
// 장면 유형(평가 기록을 묶는 단위): 장면 연출에서 규칙으로 정한다(AI 점수 아님)
export function sceneType(s) {
  if (s.gen === 'real') return 'real';
  if (/drive|주행|road|도로|tracking/i.test(`${s.cam} ${s.move} ${s.motion}`)) return 'driving';
  if (['close', 'detail'].includes(s.cam)) return 'detail';
  if (/battle|배틀|clash|race/i.test(`${s.action} ${s.motion}`)) return 'action';
  return 'scenic';
}
const EDIT = ['goal', 'genWhy', 'title', 'secs', 'say', 'prompt', 'emotion', 'action', 'cam', 'move', 'lens', 'light', 'color', 'composition', 'motion', 'physics', 'fx', 'transition', 'sound', 'gen', 'model'];
export function normScene(x = {}, i = 0) {
  return { id: str(x.id, 40) || `s${i + 1}`, title: str(x.title, 60), secs: Math.min(Math.max(Math.round(+x.secs || 4), 1), 30), beat: str(x.beat, 2), emotion: str(x.emotion, 20), action: str(x.action, 200),
    cam: str(x.cam, 20), move: str(x.move, 20), lens: LENS.includes(x.lens) ? x.lens : '', light: str(x.light, 80), color: str(x.color, 80), composition: str(x.composition, 80), motion: str(x.motion, 120), physics: str(x.physics, 120),
    fx: str(x.fx, 80), transition: TRANS.includes(x.transition) ? x.transition : 'cut', sound: str(x.sound, 80), say: str(x.say, 200), gen: GEN.includes(x.gen) ? x.gen : 'motion', prompt: str(x.prompt, 900),
    model: str(x.model, 80), why: str(x.why, 160), goal: str(x.goal, 120), genWhy: str(x.genWhy, 160), ...(x.carCheck && typeof x.carCheck === 'object' ? { carCheck: x.carCheck } : {}), ...(x.subject && Number.isFinite(+x.subject.x) ? { subject: { x: Math.min(Math.max(+x.subject.x, 0), 1), w: Math.min(Math.max(+x.subject.w || 0.3, 0.05), 1) } } : {}), lock: x.lock === true, state: ['todo', 'run', 'done', 'failed'].includes(x.state) ? x.state : 'todo', est: +x.est || 0, won: +x.won || 0, ver: +x.ver || 0, take: str(x.take, 80) };
}
// 감독 결과 + 브리프 → 스토리보드. models: registry view 목록(라우터 입력)
export function boardOf(dir, brief, models, { fx = 1450 } = {}) {
  const ratio = brief.ratio || '9:16', listing = brief.kind === 'listing';
  const scenes = (dir.scenes || []).map((x, i) => {
    const s = normScene({ ...x, gen: listing && x.gen === 'ai_video' ? 'real' : x.gen }, i), k = KIND_OF[s.gen];
    if (!k) return { ...s, model: '', why: s.gen === 'real' ? '실촬영 영상 사용' : '그래픽으로 제작(AI 생성 없음)' };
    const r = recommend({ kind: k, res: brief.mode === 'SIGNATURE' ? '4k' : '1080p', ratio, secs: s.secs, refs: Object.keys(brief.lock?.refs || {}).length, type: sceneType(s) }, models, { mode: brief.mode || 'AUTO', kind: brief.kind, fx });
    return { ...s, model: r.pick || '', why: r.reason, est: r.alts[0]?.cost?.won || 0, unverified: !!r.alts[0]?.unverified };
  });
  return { v: 2, viewer: str(dir.viewer, 80), value: str(dir.value, 120), twist: str(dir.twist, 120), ...(['LITE', 'PRO', 'ULTRA'].includes(brief.tierP) ? { tier: brief.tierP } : {}), concept: str(dir.concept, 120), hook: str(dir.hook, 80), story: (dir.story || []).slice(0, 4).map(s => str(s, 120)), emotion: (dir.scenes || []).map(s => str(s.emotion, 20)).filter(Boolean).slice(0, 12), cta: str(dir.cta, 80), fantasy: !!dir.fantasy, ratio, mode: brief.mode || 'AUTO', scenes };
}
// 대표 수정: 잠긴 장면은 바꾸지 않는다. 연출을 고치면 그 장면만 다시 만들 상태(todo)
export const editScene = (b, id, patch) => b.map(s => s.id !== id || s.lock ? s : { ...s, ...Object.fromEntries(Object.entries(patch).filter(([k]) => EDIT.includes(k)).map(([k, v]) => [k, k === 'secs' ? Math.min(Math.max(Math.round(+v || 1), 1), 30) : str(String(v), 900)])), state: 'todo' });
export const editAll = (b, patch) => b.map(s => editScene([s], s.id, patch)[0]);
