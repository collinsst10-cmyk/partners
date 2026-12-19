// CONTENT STUDIO 2.0 STYLE LOCK(v5.70). 프로젝트별 기준 자료(차량·캐릭터 기준 이미지, 고정 묘사)를 모델마다 받는 방식으로 바꿔 넣는다.
// 기존 storyboard.js의 lockOf·lockText(외형·색·휠·라이트·비율·배경·조명·세계관)를 그대로 쓰고, 여기서는 '모델별 변환'과 '장면 잇기', '잠금·검수 기록'을 더한다.
import { lockOf, lockText } from '../aicenter/storyboard.js';
import { capabilities } from './adapters.js';
export { lockOf, lockText };

export const ASSET_KINDS = { car: '차량 기준', character: '캐릭터 기준', bg: '배경', look: '색감·스타일' };
// 프로젝트 기준 자료 목록 정리(Storage 경로만, 외부 주소 금지)
export function assetsOf(list) {
  return (Array.isArray(list) ? list : []).filter(a => /^[\w./-]{3,300}$/.test(a?.path || '') && !/\.\./.test(a.path)).slice(0, 30)
    .map(a => ({ path: a.path, kind: Object.hasOwn(ASSET_KINDS, a.kind) ? a.kind : 'car', name: String(a.name || '').slice(0, 40), angle: String(a.angle || '').slice(0, 12), ok: a.ok === true }));
}
// 모델별 참고 이미지 넣는 방식. refs: [{ url|bytes, mime, name }] (대표가 승인한 자료만), prev: 이전 장면 마지막 프레임
// 돌려줌: { input 조각, note(사람이 읽는 설명), dropped(못 넣은 수) }
export function refsFor(m, refs = [], { prev = null, prompt = '' } = {}) {
  const c = capabilities(m), ok = refs.slice(0, c.refs), dropped = Math.max(0, refs.length - ok.length);
  if (!c.refs && !c.start) return { input: { prompt }, note: '이 모델은 참고 이미지를 받지 않음(묘사 고정만)', dropped: refs.length };
  if (c.refForm === 'tokens') { // Seedance: @Image1… 로 프롬프트에서 부른다
    const tag = ok.map((r, i) => `@Image${i + 1}${r.name ? ` (${r.name})` : ''}`).join(', ');
    return { input: { prompt: ok.length ? `${prompt} Keep the exact look of ${tag}.` : prompt, refs: ok }, note: `참고 이미지 ${ok.length}장(@Image 지정)`, dropped };
  }
  if (c.refForm === 'elements') { // Kling: 시작 프레임(필수) + elements
    const start = prev || ok[0] || null;
    return { input: { prompt: ok.length ? `${prompt} Keep @Element1 identical.` : prompt, start, refs: ok }, note: prev ? '이전 장면 마지막 프레임에서 시작 + 기준 이미지' : '첫 기준 이미지를 시작 프레임으로', dropped };
  }
  return { input: { prompt, refs: ok, ...(prev && c.start ? { start: prev } : {}) }, note: `참고 이미지 ${ok.length}장${prev && c.start ? ' + 이전 장면 마지막 프레임' : ''}`, dropped };
}
// 장면 잇기: 마지막 프레임을 돌려주는 모델이면 다음 장면 시작으로 쓴다
export const chainable = m => !!capabilities(m).lastFrame;
// 일관성 검사: 자동으로 확인할 수 있는 것(기준 자료 사용 여부·묘사 고정)만 판정하고, 외형 일치는 대표 검수(manual)로 남긴다
export function consistency(scene, lock) {
  const out = [];
  out.push({ k: 'refs', label: '기준 이미지 사용', state: scene.refsUsed > 0 ? 'pass' : lock?.refs && Object.keys(lock.refs).length ? 'warn' : 'manual' });
  out.push({ k: 'lockText', label: '고정 묘사 포함', state: !lock ? 'manual' : scene.prompt?.includes(lockText(lock)) ? 'pass' : 'warn' });
  out.push({ k: 'look', label: '외형·색·휠 일치', state: 'manual', note: '자동 판정 불가 → 대표 확인' });
  return out;
}
