// 차량 링크 미리보기 HTML 단위 테스트: node tests/share.test.mjs (에뮬레이터 불필요)
import assert from 'node:assert/strict';
import { sharePage, summary, listed } from '../functions/lib/share.js';

const site = 'https://example.test/partners/', self = 'https://fn.test/share?id=abc123';
const v = { make: 'Tesla', model: 'Model Y', trim: 'Long Range', published: true, status: 'available', price: 4350, year: 2022, km: 32000, ev: { soh: 95, range: 480 }, condition: { accident: { v: 'none' } } };
const og = (h, p) => h.match(new RegExp(`property="og:${p}" content="([^"]*)"`))[1];

let h = sharePage({ id: 'abc123', v, site, self, img: 'https://img.test/c.jpg' });
assert.equal(og(h, 'title'), 'Model Y Long Range | PARTNERS');
assert.equal(og(h, 'description'), '4,350만원 · 2022년식 · 3.2만km · 완충 480km · 배터리 95% · 무사고');
assert.equal(og(h, 'image'), 'https://img.test/c.jpg');
assert.equal(og(h, 'url'), self);
assert.ok(h.includes('location.replace("https://example.test/partners/car/?id=abc123")'));
assert.ok(h.includes('noindex'));

// 확인하지 않은 값은 넣지 않는다
assert.equal(summary({ price: 0, ev: { soh: null }, condition: { accident: { v: 'unknown' } } }), '');
// 비공개·판매 완료·없는 차량은 사이트 기본 미리보기, 차량 정보 없음
for (const x of [{ ...v, published: false }, { ...v, status: 'sold' }, null]) {
  h = sharePage({ id: 'abc123', v: x, site, self, img: 'https://img.test/c.jpg' });
  assert.equal(og(h, 'image'), site + 'assets/og.png'); assert.ok(!h.includes('4,350'));
}
assert.ok(sharePage({ id: '', v: null, site, self }).includes(`location.replace("${site}")`));
// 이스케이프
h = sharePage({ id: 'abc123', v: { ...v, trim: '"><script>x</script>' }, site, self });
assert.ok(!h.includes('<script>x')); assert.equal(listed({ ...v, deletedAt: 1 }), false);
console.log('share: ok');
