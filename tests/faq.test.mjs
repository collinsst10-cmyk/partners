// 많이 묻는 질문 집계(js/core/faq.js). 에뮬레이터 불필요: node tests/faq.test.mjs
import assert from 'node:assert';
import { leadQuestions, collect, topicOf, applyGroups, aiInput, sigOf } from '../js/core/faq.js';
let n = 0, bad = 0; const t = (name, fn) => { try { fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.message); } };
const NOW = Date.UTC(2026, 11, 14), day = 86400e3;
const L = [
  { createdAt: NOW - day, vehicleId: 'v1', message: '[질문] 아이 둘 태우고 장거리 괜찮을까요', detail: { summary: '결제: 할부 · ASK 질문: 배터리 상태는 괜찮나요? → 배터리 건강도 93%예요. / 예상 구매비용은 얼마인가요? → 약 4,771만원이에요. / 아이 둘 태우고 장거리 괜찮을까요' } },
  { createdAt: NOW - 2 * day, vehicleId: 'v1', message: '배터리 상태 괜찮나요?? 010-1234-5678', detail: {} },
  { createdAt: NOW - 3 * day, message: '안녕하세요. ASK PARTNERS에서 남긴 질문입니다.\n할부 월 얼마 정도 나올까요' },
  { createdAt: NOW - 4 * day, message: '선수금 30%, 60개월(연 5.9%) 조건으로 상담 원해요.' },
  { createdAt: NOW - 200 * day, message: '시승 가능한가요' },
];
t('ASK 기록·[질문]·상담문의 ASK·직접 쓴 문의를 꺼내고 자동 문구는 뺌', () => {
  assert.deepEqual(leadQuestions(L[0]).map(x => x.q), ['배터리 상태는 괜찮나요', '예상 구매비용은 얼마인가요', '아이 둘 태우고 장거리 괜찮을까요']);
  assert.deepEqual(leadQuestions(L[2]).map(x => x.q), ['할부 월 얼마 정도 나올까요']);
  assert.equal(leadQuestions(L[3]).length, 0);
});
t('전화번호는 지움', () => assert.ok(!/1234/.test(leadQuestions(L[1])[0].q)));
t('주제 분류', () => { assert.equal(topicOf('배터리 SOH 몇 %예요'), 'battery'); assert.equal(topicOf('할부 월 얼마'), 'loan'); assert.equal(topicOf('사고 이력 있나요'), 'history'); assert.equal(topicOf('FSD 되나요'), 'options'); assert.equal(topicOf('안녕'), 'other'); });
t('기간 안에서 세고 주제는 많이 물은 순서, 기타는 마지막', () => {
  const R = collect(L, [{ q: '배터리 상태는 괜찮나요?', n: 3, car: 'v2', at: NOW - day }], { days: 90, now: NOW, cars: { v1: 'Model Y' } });
  assert.equal(R.total, 8); assert.equal(R.nLead, 3); assert.equal(R.nAsk, 3);
  assert.equal(R.topics[0].id, 'battery'); assert.equal(R.topics[0].n, 5);
  assert.equal(R.qs[0].q, '배터리 상태는 괜찮나요'); assert.equal(R.qs[0].n, 4);
  assert.deepEqual(R.topics[0].cars.map(c => c.id), ['v2', 'v1']);
  assert.ok(!R.qs.some(x => x.q.includes('시승')));
  assert.equal(collect(L, [], { days: 0, now: NOW }).qs.some(x => x.q.includes('시승')), true);
});
t('AI 묶음은 지금 질문 횟수로 다시 셈, 없는 질문은 버림', () => {
  const R = collect(L, [], { days: 90, now: NOW });
  const G = applyGroups([{ t: '배터리', qs: ['배터리 상태는 괜찮나요', '배터리 상태 괜찮나요', '없는 질문'] }, { t: '빈 묶음', qs: ['x'] }], R.qs);
  assert.equal(G.length, 1); assert.equal(G[0].n, 2);
});
t('같은 질문 목록이면 같은 서명', () => { const R = collect(L, [], { days: 90, now: NOW }), a = aiInput(R.qs); assert.equal(sigOf(a), sigOf([...a].reverse())); assert.ok(a.length <= 80); });
console.log(`\n${n}건 통과, ${bad}건 실패`); process.exit(bad ? 1 : 0);
