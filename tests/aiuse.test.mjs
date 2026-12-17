// 차량 1대당 AI 비용(v4.41): node tests/aiuse.test.mjs
import assert from 'node:assert/strict';
import { perCar, carsPerDay } from '../biz/js/aiuse-calc.js';
const L = [{ vid: 'a', won: 10, ms: 2000 }, { vid: 'a', won: 20, ms: 4000 }, { vid: 'b', won: 30, ms: 3000 }, { won: 5, ms: 1000 }, { vid: 'c', budget: 'customer', won: 9 }];
assert.deepEqual(perCar(L), { cars: 2, won: 30, calls: 1.5, sec: 2.5 });
assert.deepEqual(perCar([]), { cars: 0, sec: null });
assert.equal(carsPerDay(30, 23), 1); assert.equal(carsPerDay(30, 0), null);
console.log('aiuse: 4건 통과');
