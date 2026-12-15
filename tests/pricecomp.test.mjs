import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, diffText, gauge, tierOf, PRICE_EVAL, PRICE_TIER_PCT } from '../js/core/pricecomp.js';

const now = Date.parse('2026-12-12T12:00:00+09:00');
const range = { lo: 3400, med: 4000, hi: 4400, n: PRICE_EVAL.minComps, asOf: '2026-12-12', kind: 'ask' };
const quote = amount => diffText(evaluate(amount, range, now));

test('uses the exact inclusive ±1% band for the market comparison', () => {
  assert.equal(quote(3959).k, 'lo');
  assert.equal(quote(3960).k, 'mid');
  assert.equal(quote(4040).k, 'mid');
  assert.equal(quote(4041).k, 'hi');
  assert.equal(quote(3800).text, '유사 매물 중앙값보다 200만원 낮아요.');
  assert.equal(quote(4000).text, '유사 매물 중앙값과 비슷한 가격이에요.');
  assert.equal(quote(4200).text, '유사 매물 중앙값보다 200만원 높아요.');
  assert.equal(quote(4200).detail, '중앙값 대비 +200만원 (+5%)');
});

test('puts the median at the visual center and supports tied prices', () => {
  const chart = String(gauge(4100, evaluate(4100, range, now)));
  assert.match(chart, /pc-gauge__tick--1" style="left:50%/);
  assert.match(chart, /pc-gauge__car" style="left:62.5%/);
  assert.match(chart, /pc-gauge__gap" style="left:50%;width:12.5%/);
  assert.match(chart, /최저 호가/);
  assert.match(chart, /최고 호가/);
  const outside = String(gauge(4600, evaluate(4600, range, now)));
  assert.match(outside, /pc-gauge__car" style="left:100%/);
  const tied = { ...range, lo: 4000, hi: 4000 };
  assert.match(String(gauge(4000, evaluate(4000, tied, now))), /pc-gauge__car" style="left:50%/);
});

test('omits unverified data without synthesizing a range', () => {
  assert.equal(evaluate(4000, null, now).level, 'none');
  assert.equal(evaluate(4000, { ...range, n: 1 }, now).level, 'none');
  assert.equal(evaluate(4000, { ...range, asOf: '2026-08-01' }, now).level, 'none');
  assert.equal(gauge(4000, evaluate(4000, { ...range, lo: null }, now)), '');
  assert.equal(evaluate(Infinity, range, now).level, 'none');
});

test('PREMIUM / BALANCED / SMART use the ±PRICE_TIER_PCT band around the median', () => {
  assert.equal(PRICE_TIER_PCT, 3);
  const t = p => tierOf(evaluate(p, range, now));
  assert.equal(t(4121), 'premium');
  assert.equal(t(4120), 'balanced');
  assert.equal(t(3880), 'balanced');
  assert.equal(t(3879), 'smart');
  assert.equal(tierOf(evaluate(4000, null, now)), '');
});

test('price outside the market range widens the axis and is labelled', () => {
  const below = String(gauge(3000, evaluate(3000, range, now)));
  assert.match(below, /pc-gauge__car" style="left:0%/);
  assert.match(below, /pc-gauge__tick--0" style="left:12%/);
  assert.match(below, /최저가보다 낮음/);
  assert.match(String(gauge(4600, evaluate(4600, range, now))), /최고가보다 높음/);
});
