// 업무앱 업데이트 사항(v3.96): CHANGELOG.md를 읽어 버전 목록을 만든다. 실행: node tests/updates.test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parse, cmp, plain } from '../biz/js/updates-data.js';

assert.ok(cmp('3.70.3', '3.71') < 0 && cmp('3.100', '3.99') > 0 && cmp('3.70', '3.70.0') === 0);
assert.equal(plain('`admin/js/api.js` `watchUser(cb)`: 바로 열고 **권한** 확인'), '바로 열고 권한 확인');
assert.equal(plain('서버 함수(`notifyConsultMsg` 새로) → 사이트'), '서버 함수 → 사이트');
const L = parse(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'));
assert.ok(L.length > 50, '버전 항목을 읽지 못함');
for (let i = 1; i < L.length; i++) assert.ok(cmp(L[i - 1].v, L[i].v) >= 0, '새 버전부터 정렬');
assert.equal(new Set(L.map(e => e.key)).size, L.length, '같은 번호도 key는 달라야 함');
// 앞으로 배포하는 버전은 대표가 읽을 쉬운 설명('> ' 줄)이 있어야 한다(v3.70 이후)
const miss = L.filter(e => cmp(e.v, '3.70') >= 0 && !e.easy.length).map(e => `v${e.v}`);
assert.deepEqual(miss, [], `쉬운 설명('> ' 줄)이 없는 버전: ${miss.join(', ')}`);
console.log(`updates: ${L.length}개 버전, 최신 v${L[0].v} OK`);
