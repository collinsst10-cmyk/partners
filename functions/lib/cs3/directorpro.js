// CONTENT STUDIO 3.0 AI DIRECTOR PRO(v5.140, PHASE 08). AI 감독 결과(스토리보드)를 규칙으로 점검한다(무료, AI 호출 없음).
// - 기획: 목표 시청자·시청자가 얻는 가치·첫 1~3초 Hook·긴장/반전/보상·마지막 행동 유도가 있는지
// - 연출: 장면마다 연출 목적(goal)과 생성 방식을 고른 이유(genWhy)가 있는지, 단순 확대·축소 반복, 불필요한 AI 생성 장면
// - 자동차 특화 검수 항목: 생성 영상 장면마다 사람이 확인할 목록(자동 판정 아님 → '미검증'에서 시작)
export const CAR_CHECK = {
  gen: '차량 세대·모델 구분(구형/신형 Model 3·Y 등)', lamp: '헤드라이트·테일램프 형태', wheel: '휠 디자인·회전 방향', body: '차량 비율·도어 구조', paint: '차체 색상',
  grip: '도로와 타이어 접지', drive: '가속·제동·코너링 자연스러움', light: '반사·그림자·광원 방향', keep: '장면 간 차량 외형 유지',
};
const ZOOM = new Set(['push', 'pull']), STILL = new Set(['image', 'motion']);
export function review(board = {}, { tier = 'LITE' } = {}) {
  const sc = board.scenes || [], W = [], push = (lv, k, msg, id = '') => W.push({ lv, k, msg, id });
  if (!board.viewer) push('warn', 'viewer', '목표 시청자가 비어 있어요.');
  if (!board.value) push('warn', 'value', '시청자가 얻는 가치가 비어 있어요.');
  if (!board.hook) push('fail', 'hook', '첫 1~3초 Hook 문장이 없어요.');
  if (sc[0] && +sc[0].secs > 3) push('warn', 'hook', `첫 장면이 ${sc[0].secs}초예요. Hook은 3초 안에 보여 주는 게 좋아요.`, sc[0].id);
  if (!board.twist) push(tier === 'LITE' ? 'info' : 'warn', 'twist', '긴장·반전·보상 구간이 정리되지 않았어요.');
  if (!board.cta) push('warn', 'cta', '마지막 참여·행동 유도가 없어요.');
  for (const x of sc) {
    if (!x.goal) push(tier === 'LITE' ? 'info' : 'warn', 'goal', '연출 목적이 없어요.', x.id);
    if (['ai_video', 'image'].includes(x.gen) && !x.genWhy) push(tier === 'LITE' ? 'info' : 'warn', 'genWhy', '이 장면을 AI로 만드는 이유가 없어요.', x.id);
    if (x.gen === 'ai_video' && tier !== 'LITE' && !(x.cam && x.move && x.lens && x.light)) push('warn', 'cam', '카메라·움직임·렌즈·조명 중 비어 있는 값이 있어요.', x.id);
    if (x.gen === 'ai_video' && /(설명|자막|표|목록|숫자|list|chart|table|text)/i.test(`${x.goal} ${x.action}`)) push('warn', 'needless', '정보 전달 장면은 그래픽·실자료가 더 정확하고 저렴해요(AI 생성 줄이기).', x.id);
  }
  // 단순 확대·축소 반복: 그래픽·사진 장면이 push/pull로 2번 넘게 이어짐
  let run = 0; for (const x of sc) { run = STILL.has(x.gen) && ZOOM.has(x.move) ? run + 1 : 0; if (run === 3) push('fail', 'zoom', '사진 확대·축소만 3장면 넘게 이어져요. 움직임이나 장면 구성을 바꿔 주세요.', x.id); }
  const still = sc.filter(x => STILL.has(x.gen)).reduce((a, x) => a + (+x.secs || 0), 0), tot = sc.reduce((a, x) => a + (+x.secs || 0), 0);
  if (tier !== 'LITE' && tot && still / tot > 0.5) push('fail', 'slides', `정지 이미지·그래픽 장면이 ${Math.round(still / tot * 100)}%예요. PRO·ULTRA는 사진 나열을 기본으로 쓰지 않아요.`);
  const ai = sc.filter(x => x.gen === 'ai_video'), car = ai.map(x => ({ id: x.id, items: Object.entries(CAR_CHECK).map(([k, l]) => ({ k, label: l, state: x.carCheck?.[k] || 'manual' })) }));
  return { warns: W, fails: W.filter(w => w.lv === 'fail').length, car, aiShare: tot ? Math.round(ai.reduce((a, x) => a + (+x.secs || 0), 0) / tot * 100) : 0 };
}
// 자동차 검수 기록(사람이 본 결과만): state pass | fail | manual
export const carMark = (scene, k, state) => Object.hasOwn(CAR_CHECK, k) && ['pass', 'fail', 'manual'].includes(state) ? { ...scene, carCheck: { ...(scene.carCheck || {}), [k]: state } } : scene;
