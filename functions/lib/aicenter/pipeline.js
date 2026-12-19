// MULTI AI(v5.30, PHASE 06): 작업을 단계로 나눠 실행한다. 단일·순차·병렬(서로 의존 없는 단계)·교차 검증·복수 결과 비교.
// 단계 결과(상태·비용·출력·오류)를 저장하고, 끝난 단계는 다시 쓰며, 실패하거나 고친 단계와 그 뒤 단계만 다시 실행한다.
// 모델끼리 의견이 같다는 이유만으로 사실을 확정하지 않는다: 'compare' 단계는 결과를 나란히 두고, 확정은 원본 대조(rule) 또는 대표(human) 단계가 한다.

// 권장 구성(초기). task = 기존 AI 작업, rule = 프로그램 처리(AI 없음), human = 대표 확인에서 멈춤
export const TEMPLATES = {
  listing: { label: '매물 등록', steps: [
    { id: 'read', label: '이미지·문서 분석', task: 'docs' },
    { id: 'struct', label: '정보 구조화', rule: 'struct', deps: ['read'] },
    { id: 'match', label: '원본 대조', rule: 'match', deps: ['struct'] },
    { id: 'copy', label: '추천 문구', task: 'story', deps: ['match'] },
    { id: 'ok', label: '대표 승인', human: true, deps: ['copy'] }] },
  content: { label: '콘텐츠', steps: [
    { id: 'plan', label: '기획(Astra 우선)', task: 'cs_plan' },
    { id: 'review', label: '논리 검토(Claude)', task: 'cs_plan', mode: 'cross', deps: ['plan'] },
    { id: 'image', label: '이미지 생성', media: 'contentVisual', deps: ['review'] },
    { id: 'video', label: '음성·영상 제작', media: 'contentMotion', deps: ['image'] },
    { id: 'qc', label: '품질 검수', rule: 'quality', deps: ['video'] }] },
  consult: { label: '고객 상담', steps: [
    { id: 'db', label: '기존 DB 조회', rule: 'lookup' },
    { id: 'level', label: '난이도 판단', rule: 'level', deps: ['db'] },
    { id: 'answer', label: '경량·고성능 모델 답변', task: 'ask', deps: ['level'] },
    { id: 'ground', label: '근거 확인', rule: 'ground', deps: ['answer'] },
    { id: 'handoff', label: '상담 연결', human: true, deps: ['ground'] }] },
};

const keyOf = v => JSON.stringify(v ?? null);
// run: { steps: [{ id, deps, ... }], state: { [id]: { status, input, out, won, err, at } } }
// 다시 실행할 단계: 끝나지 않은 단계 + changed(고친 단계) + 그 뒤에 이어지는 단계 전부
export function stale(steps, state = {}, changed = []) {
  const out = new Set(changed), dep = id => steps.find(s => s.id === id)?.deps || [];
  for (const s of steps) if (state[s.id]?.status !== 'done') out.add(s.id);
  let grew = true; while (grew) { grew = false; for (const s of steps) if (!out.has(s.id) && dep(s.id).some(d => out.has(d))) { out.add(s.id); grew = true; } }
  return steps.filter(s => out.has(s.id)).map(s => s.id);
}
// 실행: 의존이 끝난 단계를 한 번에 병렬로. human 단계에서 멈춘다(wait). 실패하면 뒤 단계는 blocked
// exec(step, inputs) → { out, won }. inputs = 앞 단계 결과. maxWon: 전체 상한(넘을 단계는 시작하지 않음). est(step) → 예상 비용
export async function execute(steps, state = {}, { exec, est = () => 0, maxWon = Infinity, changed = [], save = async () => {}, now = Date.now } = {}) {
  const st = structuredClone(state), todo = new Set(stale(steps, st, changed));
  for (const id of todo) st[id] = { ...(st[id] || {}), status: 'todo', err: '' };
  let spent = Object.values(st).reduce((a, x) => a + (x.status === 'done' ? +x.won || 0 : 0), 0);
  for (;;) {
    const ready = steps.filter(s => st[s.id].status === 'todo' && (s.deps || []).every(d => st[d]?.status === 'done'));
    if (!ready.length) break;
    const go = [];
    for (const s of ready) {
      if (s.human) { st[s.id] = { ...st[s.id], status: 'wait' }; continue; }
      const e = +est(s) || 0; if (spent + e > maxWon) { st[s.id] = { ...st[s.id], status: 'over', err: '최대 비용을 넘어 멈춤' }; continue; }
      spent += e; go.push(s);
    }
    if (!go.length) break;
    await Promise.all(go.map(async s => {
      const inputs = Object.fromEntries((s.deps || []).map(d => [d, st[d].out]));
      try { const r = await exec(s, inputs); spent += (+r.won || 0) - (+est(s) || 0); st[s.id] = { status: 'done', out: r.out, won: +r.won || 0, in: keyOf(inputs).length, at: now(), err: '' }; }
      catch (e) { spent -= +est(s) || 0; st[s.id] = { status: 'failed', err: String(e?.message || e).slice(0, 160), won: +e?.won || 0, at: now() }; }
    }));
    await save(st);
  }
  for (const s of steps) if (st[s.id].status === 'todo' && (s.deps || []).some(d => ['failed', 'over', 'blocked'].includes(st[d]?.status))) st[s.id] = { ...st[s.id], status: 'blocked' };
  return { state: st, spent, done: steps.every(s => st[s.id].status === 'done'), waiting: steps.filter(s => st[s.id].status === 'wait').map(s => s.id) };
}
// 교차 검증·복수 결과 비교: 같은 입력을 여러 모델로 돌려 나란히 둔다(합의 여부만 표시, 사실 확정은 하지 않음)
export function agree(outs, keys) {
  const vals = k => outs.map(o => keyOf(o?.[k]));
  return Object.fromEntries(keys.map(k => [k, new Set(vals(k)).size === 1 ? 'same' : 'differ']));
}
