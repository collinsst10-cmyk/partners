// 공개 전 확인 규칙(v4.40): node tests/review.test.mjs (에뮬레이터·AI 불필요)
import assert from 'node:assert/strict';
import { review, readVals, missingShots } from '../biz/js/review-calc.js';
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  통과', name); };
const car = o => ({ model: 'Model 3', year: 2022, km: 41000, firstReg: '2022-03-10', ev: { soh: 92, range: 480 }, legal: { inspectionNo: 'A1' }, condition: { accident: { v: 'none', note: '' }, flood: { v: 'none', note: '' } }, ...o });
const read = { insp: { items: [{ field: 'km', value: '40,800' }, { field: 'firstReg', value: '2022.03.10' }, { field: 'accident', value: '없음' }, { field: 'inspectionNo', value: 'A1' }] }, soft: { items: [{ field: 'model', value: 'Model 3' }, { field: 'km', value: '41,000km' }] } };
t('같은 값이면 확인할 것 없음, AI가 넣은 값 표시', () => { const r = review(car(), { plate: '12가3456', aiRead: read }, []); assert.equal(r.need.length, 0); assert.ok(r.filled.some(x => x.key === 'firstReg' && x.src === '점검기록부')); });
t('최초 등록일이 다르면 확인 필요', () => { const r = review(car({ firstReg: '2022-04-01' }), { aiRead: read }, []); assert.equal(r.need[0].key, 'firstReg'); assert.match(r.need[0].d, /입력 2022-04-01 · 점검기록부 2022-03-10/); });
t('입력 주행거리가 읽은 값보다 적으면 확인 필요', () => { const r = review(car({ km: 30000 }), { aiRead: read }, []); assert.ok(r.need.some(x => x.key === 'km')); });
t('기록부는 사고 있음, 입력은 없음 → 확인 필요', () => { const r = review(car(), { aiRead: { insp: { items: [{ field: 'accident', value: '있음' }] } } }, []); assert.ok(r.need.some(x => x.key === 'condition.accident.v')); });
t('사고 있음인데 내용이 비면 확인 필요', () => { const c = car(); c.condition.accident = { v: 'yes', note: '' }; assert.ok(review(c, {}, []).need.some(x => /내용/.test(x.t))); });
t('차대번호 모델이 다르면 확인 필요(연식은 대조 안 함)', () => { const r = review(car(), { aiRead: { soft: { items: [{ field: 'vin', value: '5YJYGDEE1MF000001' }] } } }, []); assert.ok(r.need.some(x => x.key === 'model')); assert.deepEqual(readVals({ soft: { items: [{ field: 'vin', value: '5YJ3E1EA1MF000001' }] } }).map(x => x.key), ['model']); });
t('SOH·주행거리 없으면 알림', () => { const r = review(car({ ev: { soh: null, range: null } }), {}, []); assert.deepEqual(r.warn.map(x => x.key), ['ev.soh', 'ev.range']); });
t('빠진 사진 구도·흔들린 사진', () => { const m = [{ shot: 'f45', ed: { q: ['blur'] } }, { shot: 'rear' }, { shot: 'left' }, { shot: 'dash' }]; assert.deepEqual(missingShots(m), ['뒷좌석', '화면']); const r = review(car(), {}, m); assert.ok(r.warn.some(x => x.key === 'quality' && /흔들림/.test(x.d))); });
t('사진이 없으면 구도 알림 없음', () => assert.deepEqual(missingShots([]), []));
console.log(`${n}건 통과`);
