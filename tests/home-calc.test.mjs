// PC HOME 운영 대시보드(v5.150) 화면 계산 시험: 수집 전 기간, 비교 불가, SNS 증감, 유입 경로, 인기 매물. 실행: node tests/home-calc.test.mjs
import assert from 'node:assert';
import * as C from '../admin/js/home-calc.js';
let n = 0, bad = 0; const t = (name, fn) => { try { fn(); n++; console.log('  통과', name); } catch (e) { bad++; console.log('  실패', name, e.stack?.split('\n').slice(0, 2).join(' ')); } };
const day = (uv, x = {}) => ({ uv, nv: uv, rv: 0, hn: Array(24).fill(0).map((_, h) => h === 10 ? uv : 0), views: 0, wish: 0, lead: 0, consult: 0, visit: 0, src: {}, cars: {}, ...x });
const T = '2026-12-19';
const sum = { since: '2026-12-10', at: Date.parse('2026-12-19T11:00:00+09:00'), days: { '2026-12-18': day(10, { src: { youtube: 3, direct: 5, other: 2 }, cars: { a: [8, 2], b: [3, 0], z: [50, 9] } }), '2026-12-19': day(4, { cars: { a: [1, 1] } }), '2026-12-12': day(6) },
  sns: { youtube_main: { days: { '2026-12-12': { f: 100, v: 1000 }, '2026-12-18': { f: 110, v: 1300 }, '2026-12-19': { f: 112, v: 1400 } }, recent: [] } } };
t('수집 시작 전 날짜는 null, 앞 기간이 수집 전이면 비교 불가', () => {
  const w = C.web(sum, 30, T); assert.equal(w.P.partial, true); assert.equal(w.P.prevOk, false); assert.equal(w.change, null);
  assert.equal(w.line.find(p => p.d === '2026-12-01').v, null); assert.equal(w.line.find(p => p.d === '2026-12-11').v, 0);
  const w7 = C.web(sum, 7, T); assert.equal(w7.uv, 14);
});
t('오늘의 방문자: 어제 같은 시각까지와 비교', () => { const v = C.todayVisit(sum, T); assert.deepEqual([v.n, v.y, v.change], [4, 10, -6]); });
t('SNS: 증감은 기간 시작 전날 스냅숏이 있을 때만, 조회 추이는 하루 차이', () => {
  const s = C.sns(sum, 'youtube_main', 7, T); assert.equal(s.fd, 12); assert.equal(s.followers, 112);
  assert.deepEqual(s.line.slice(-2).map(x => x.v), [null, 100]); assert.equal(s.site, 3);
  assert.equal(C.sns(sum, 'instagram_main', 7, T).has, false);
});
t('유입 경로: 직접·기타는 한 줄, 확인된 출처만', () => { const f = C.inflow(sum, 7, T), r = f.rows.find(x => x.k === 'rest'); assert.deepEqual([r.n, r.direct, r.other, f.total], [7, 5, 2, 10]); });
t('인기 매물: 시험·삭제·판매 완료 제외, 조회순', () => {
  const vs = [{ id: 'a', model: 'Model Y', status: 'available' }, { id: 'b', model: 'Model 3', status: 'sold' }, { id: 'z', model: 'Model S', isTest: true }];
  const I = C.interest(sum, 7, T, vs); assert.deepEqual(I.top.map(r => r.id), ['a']); assert.equal(I.models.find(m => m.k === 'Model Y').n, 3);
  assert.equal(C.interest(sum, 7, T, vs, 'views').models.find(m => m.k === 'Model 3').n, 3);
});
console.log(bad ? `실패 ${bad}건` : `모두 통과 ${n}건`); if (bad) process.exit(1);
