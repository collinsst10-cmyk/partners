// 교체·재구매 연락 시점(biz/js/switch.js) 계산 확인: node tests/switch.test.mjs
import assert from 'node:assert/strict';
import * as SW from '../biz/js/switch.js';

const DAY = 864e5, now = new Date('2026-12-17T03:00:00Z').getTime();
const d = days => new Date(now - days * DAY).toISOString().slice(0, 10);
const car = (x = {}) => ({ id: 'c1', name: 'Model Y Long Range AWD', model: 'Model Y', trim: 'Long Range AWD', km: 30000, ...x });
const mem = (x = {}) => ({ id: 'm1', name: '홍길동', phone: '01012345678', status: 'verified', ...x });
const V = [{ id: 'v1', status: 'available' }, { id: 'v2', status: 'sold' }];

// 이유가 없으면 목록에 없다(최근 구매·보증 넉넉·관심 활동 없음)
assert.equal(SW.due([mem({ cars: [car({ firstReg: d(400), purchasedAt: d(100) })] })], V, now).length, 0);
// 기본 보증 6개월 안에 끝남 + 보유 3년
let x = SW.due([mem({ cars: [car({ firstReg: d(365 * 3.7), purchasedAt: d(365 * 3.2) })] })], V, now)[0];
assert.deepEqual(x.r.map(r => r.k), ['basic', 'hold']);
assert.match(SW.line(x), /기본 보증 \d+개월 남음 · 보유 3년/);
assert.match(SW.smsText(x), /타고 계신 Model Y Long Range AWD, 기본 보증이 \d+개월 남았어요\./);
assert.doesNotMatch(SW.smsText(x), /만원|시세|혜택/); // 가격·혜택을 지어내지 않는다
// 주행거리: 회원이 넣은 값이 우선, 7.2만km 넘으면 보증 8만km 앞
x = SW.due([mem({ cars: [car({ firstReg: d(700) })], odo: { c1: { km: 75400 } } })], V, now)[0];
assert.equal(x.r[0].k, 'km8'); assert.match(x.r[0].t, /7\.5만km/);
// 회원 촬영 값(scan.odo)도 쓴다, 10만km 넘음
x = SW.due([mem({ cars: [car()], scan: { c1: { odo: 103000, at: now } } })], V, now)[0];
assert.equal(x.r[0].k, 'km');
// 관심 활동: 판매 중인 차만 센다
x = SW.due([mem({ cars: [car()], wish: [{ i: 'v1' }, { i: 'v2' }], want: ['Model 3'] })], V, now)[0];
assert.equal(SW.line(x), '관심차 1대 담음 · 입고 알림 Model 3');
// 직원·개발자 ID, 미인증, 최근 90일 안에 연락한 회원은 뺀다
const hot = { cars: [car()], wish: [{ i: 'v1' }] };
assert.equal(SW.due([mem({ ...hot, loginId: 'dev01' }), mem({ ...hot, status: 'member' }), mem({ ...hot, sw: { at: now - 10 * DAY } })], V, now).length, 0);
assert.equal(SW.due([mem({ ...hot, sw: { at: now - 100 * DAY } })], V, now).length, 1);
// 기록 없음: 최초 등록일·구매일 모르면 보증·보유 이유를 만들지 않는다
assert.equal(SW.due([mem({ cars: [car({ km: 0 })] })], V, now).length, 0);
// 점수 순: 이유가 많은 회원이 위
const list = SW.due([mem({ id: 'a', ...hot }), mem({ id: 'b', cars: [car({ firstReg: d(365 * 3.7), purchasedAt: d(365 * 3.2) })], wish: [{ i: 'v1' }] })], V, now);
assert.deepEqual(list.map(y => y.m.id), ['b', 'a']);
// 연락 기록: 때·횟수·방법·이유 키만
const p = SW.logPatch(list[0], 'sms', now);
assert.deepEqual(p, { sw: { at: now, n: 1, how: 'sms', why: ['basic', 'wish', 'hold'] } });
console.log('switch.test ok');
