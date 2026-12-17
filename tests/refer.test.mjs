// 지인 소개 성과 계산(biz/js/refer.js) 확인: node tests/refer.test.mjs
import assert from 'node:assert/strict';
import { referrals, referStats } from '../biz/js/refer.js';
const R = c => ({ source: 'referral', medium: 'member', content: c });
const M = [{ id: 'm1', name: '가', phone: '01011112222', status: 'verified', refCode: 'AAA111' }, { id: 'm2', name: '나', phone: '01033334444', status: 'verified', refCode: 'BBB222' }, { id: 'm3', phone: '01077778888', status: 'verified', refCode: 'CCC333' }];
const L = [
  { id: 'l1', name: '친구1', phone: '010-5555-6666', type: 'buy', status: 'new', src: R('AAA111'), createdAt: 1 },
  { id: 'l2', name: '친구1', phone: '01055556666', type: 'visit', status: 'confirm', src: R('AAA111'), createdAt: 2 }, // 같은 분: 방문으로 올라감
  { id: 'l3', name: '친구2', phone: '01077778888', type: 'buy', status: 'talk', src: R('AAA111'), createdAt: 3 }, // 구매 인증 회원이 됨 → 구매
  { id: 'l4', name: '본인', phone: '01033334444', type: 'buy', status: 'new', src: R('BBB222'), createdAt: 4 }, // 본인 링크 → 제외
  { id: 'l5', name: '친구3', phone: '01099990000', type: 'buy', status: 'contract', referPaid: 5, src: R('BBB222'), createdAt: 5 },
  { id: 'l6', name: '일반', phone: '01012121212', type: 'buy', status: 'done', src: { source: 'kakao' }, createdAt: 6 },
  { id: 'l7', name: '테스트', phone: '01013131313', type: 'buy', status: 'done', isTest: true, src: R('BBB222'), createdAt: 7 },
];
const g = referrals(L, M);
assert.equal(g.length, 2);
const a = g.find(x => x.code === 'AAA111');
assert.equal(a.n, 2); assert.equal(a.bought, 1); assert.equal(a.member.id, 'm1');
assert.equal(a.people.find(p => p.name === '친구1').stage, 'visit');
assert.equal(a.people[0].stage, 'buy'); // 구매가 먼저
const b = g.find(x => x.code === 'BBB222');
assert.equal(b.n, 1); assert.equal(b.paid, 1); assert.equal(b.bought, 1);
assert.deepEqual(referStats(L, M), { members: 2, people: 3, bought: 2, paid: 1 });
assert.deepEqual(referStats(L, M, 3), { members: 2, people: 2, bought: 2, paid: 1 });
console.log('refer.test ok');
