// 차량별 관심도 집계와 배지 판정(에뮬레이터 불필요): node tests/interest.test.mjs
const { aggregate, hotOf, RULE } = await import('../admin/js/interest-calc.js');
let fail = 0; const t = (n, c) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n}`); if (!c) fail++; };
const now = Date.UTC(2026, 11, 2), D = 864e5, at = d => ({ toMillis: () => now - d * D });
const E = (t, who, d, v = 'car1') => ({ t, vid: who, v, at: at(d) });

let A = aggregate([E('view', 'a', 1), E('view', 'b', 10), E('view', 'c', 40)], now).get('car1');
t('조회: 전체·7일·30일', A.view === 3 && A.view7 === 1 && A.view30 === 2);

A = aggregate([E('wish', 'a', 5), E('wish', 'a', 4), E('unwish', 'a', 3), E('wish', 'a', 2), E('wish', 'b', 1), E('unwish', 'c', 1)], now).get('car1');
t('관심: 해제 없는 중복 등록은 한 번', A.adds.length === 3);
t('관심: 현재 인원은 기기별 마지막 상태', A.now === 2);

A = aggregate([E('wish', 'a', 1, 'x'), E('wish', 'b', 2, 'x'), E('wish', 'c', 3, 'x')], now).get('x');
t('관심 증가: 최근 7일 3명, 직전 0명', hotOf(A) === 'rising');
A = aggregate([E('wish', 'a', 1, 'x'), E('wish', 'b', 2, 'x')], now).get('x');
t('자료 부족이면 배지 없음', hotOf(A) === '');
A = aggregate([E('wish', 'a', 1, 'x'), E('wish', 'b', 8, 'x'), E('wish', 'c', 15, 'x')], now).get('x');
t('꾸준한 관심: 3주 연속, 현재 3명', hotOf(A) === 'steady' && RULE.steady === 3);
A = aggregate([E('wish', 'a', 1, 'x'), E('wish', 'b', 8, 'x'), E('wish', 'c', 15, 'x'), E('unwish', 'c', 0.5, 'x')], now).get('x');
t('꾸준한 관심: 해제로 현재 인원 부족하면 없음', hotOf(A) === '');
A = aggregate([{ t: 'wish', sid: 's1', v: 'y', at: at(1) }, { t: 'wish', sid: 's1', v: 'y', at: at(1) }], now).get('y');
t('예전 기록(기기 번호 없음)은 세션으로 구분', A.adds.length === 1 && A.now === 1);
process.exit(fail ? 1 : 0);
