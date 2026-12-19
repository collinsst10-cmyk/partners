// CONTENT STUDIO 3.0 QUALITY GATE(v5.140, PHASE 13). 기존 검수(cs2/qc.js inspect)를 네 묶음으로 나눈다:
// 1 기술(측정값) · 2 연출(규칙 + 사람/AI 평가) · 3 사실(사람 확인 + 실제 매물 데이터 대조) · 4 콘텐츠(사람/AI 평가)
// 누가 판단했는지(by: tech 측정 · rule 규칙 · ai AI 평가 · owner 대표)를 항목마다 적고, 검사하지 못한 항목은 '미검증'(manual)이다.
// 최종 상태: fix(수정 필요: 실패 1개 이상) · review(검토 필요: 미검증·주의 남음) · ready(게시 가능: 전부 통과, 대표 승인 전) · approved(대표 승인 완료)
// 점수가 높아도 실패가 하나라도 있으면 게시 가능이 아니다. 대표 승인 전 게시 금지는 기존 그대로(contentPublish).
export const GROUPS = { tech: '기술 검사', direct: '연출 검사', fact: '사실 검사', content: '콘텐츠 검사' };
export const STATES = { fix: '수정 필요', review: '검토 필요', ready: '게시 가능', approved: '대표 승인 완료' };
// 사람·AI가 채우는 항목(기본 manual)
export const ITEMS = {
  direct: { motion: '부자연스러운 움직임', car: '차량 외형 변형', link: '장면 연결 오류', repeat: '반복 연출·과도한 정지 장면', voice: '부자연스러운 음성' },
  fact: { spec: '모델명·연식·성능·가격', fresh: '최신 정보·출처', listing: '실제 매물 데이터 일치', claim: '과장·오인 가능성', rights: '저작권·음원·초상권' },
  content: { hook: '첫 3초 흡입력', value: '시청자가 얻는 가치', brand: '브랜드 적합성', cta: '자연스러운 CTA' },
};
// qc: inspect() 결과({ items: [{k,label,by,state,note}] }), marks: { 'group.k': { state, by, note } }(사람·AI 기록), rules: 규칙 점검(directorpro.review 등), approved: 대표 승인 여부
export function gate(qc = {}, marks = {}, { rules = {}, approved = false, listing = false } = {}) {
  const out = { tech: [], direct: [], fact: [], content: [] };
  // 기존 검수 항목: 측정(tech)은 기술 묶음, 사실·오탈자(대표 확인)는 사실 묶음으로
  for (const it of qc.items || []) (it.by === 'tech' && it.k !== 'facts' ? out.tech : out.fact).push({ k: `qc_${it.k}`, label: it.label, by: it.by, state: it.state, note: it.note || '' });
  for (const [g, L] of Object.entries(ITEMS)) for (const [k, label] of Object.entries(L)) {
    if (k === 'listing' && !listing) continue;
    const m = marks[`${g}.${k}`];
    out[g].push({ k, label, by: m?.by || '', state: m?.state && ['pass', 'warn', 'fail', 'manual'].includes(m.state) ? m.state : 'manual', note: m?.note || '' });
  }
  // 규칙으로 확실히 잡히는 것은 실패로(반복 확대·축소, 사진 나열, 길이 초과)
  if (rules.zoom || rules.slides) { const r = out.direct.find(x => x.k === 'repeat'); Object.assign(r, { state: 'fail', by: 'rule', note: rules.slides || '확대·축소 반복' }); }
  if (rules.carFail) { const r = out.direct.find(x => x.k === 'car'); Object.assign(r, { state: 'fail', by: r.by || 'owner', note: rules.carFail }); }
  const all = Object.values(out).flat(), fail = all.filter(x => x.state === 'fail').length, manual = all.filter(x => x.state === 'manual').length, warn = all.filter(x => x.state === 'warn').length;
  const state = fail ? 'fix' : manual || warn ? 'review' : approved ? 'approved' : 'ready';
  return { groups: out, state, label: STATES[state], fail, warn, manual, checked: all.length - manual, total: all.length };
}
// 사람·AI 기록 한 줄(by: owner | ai | admin). AI 평가는 'AI 평가'로만 표시되고 대표 평가를 대신하지 않는다
export function markOf(g, k, { state, note = '', by = 'admin' } = {}) {
  if (!ITEMS[g]?.[k] || !['pass', 'warn', 'fail', 'manual'].includes(state)) return null;
  return { [`${g}.${k}`]: { state, note: String(note).slice(0, 160), by: ['owner', 'ai', 'admin'].includes(by) ? by : 'admin' } };
}
