// 구매 준비 외부 조회: 주소 검증·고객 노출 필터·조건 저장 (에뮬레이터 불필요) — node --test tests/extsvc.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = {}; globalThis.sessionStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
const X = await import('../js/core/extsvc.js');

test('HTTPS + 승인 도메인만 통과', () => {
  assert.ok(X.okUrl('https://direct.samsungfire.com/m/promotion/direct_car.html'));
  assert.ok(X.okUrl('https://m.kbcapital.co.kr/x'));
  assert.equal(X.okUrl('http://direct.samsungfire.com/'), '');
  assert.equal(X.okUrl('https://samsungfire.com.evil.io/'), '');
  assert.equal(X.okUrl('https://evilhi.co.kr/'), '');
  assert.equal(X.okUrl('javascript:alert(1)'), '');
  assert.equal(X.okUrl('https://user@direct.hi.co.kr/'), '');
});
test('로고는 사이트 파일·공식 도메인·Firebase 저장소만', () => {
  assert.ok(X.okLogo('../assets/logo/x.svg'));
  assert.ok(X.okLogo('https://firebasestorage.googleapis.com/v0/b/x/o/a.png'));
  assert.equal(X.okLogo('https://cdn.example.com/a.png'), '');
});
test('기본값: 접속 확인한 보험 2곳만 노출, 대출은 숨김', () => {
  assert.deepEqual(X.liveSvcs(null, 'ins').map(s => s.id), ['samsung', 'hyundai']);
  assert.equal(X.liveSvcs(null, 'loan').length, 0);
});
test('저장 문서: 켜짐·주소·순서', () => {
  const doc = { items: [{ id: 'b', kind: 'loan', name: 'KB캐피탈', url: 'https://m.kbcapital.co.kr/a', on: true, order: 2 }, { id: 'a', kind: 'loan', name: '신한카드', url: 'https://mycar.shinhancard.com/a', on: true, order: 1 }, { id: 'c', kind: 'loan', name: '가짜', url: 'https://bad.example/', on: true, order: 0 }] };
  assert.deepEqual(X.liveSvcs(doc, 'loan').map(s => s.id), ['a', 'b']);
});
test('조건 저장·복원(개인정보 없음)', () => {
  X.savePlan({ v: 'car1', tab: 'loan', pay: 'loan', down: 30, months: 48, rate: 6.5 });
  const p = X.readPlan('car1'); assert.equal(p.out, 1); assert.equal(p.months, 48);
  assert.equal(X.readPlan('car2'), null);
  X.donePlan(); assert.equal(X.readPlan('car1').out, undefined);
});
