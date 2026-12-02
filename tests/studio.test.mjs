// PHOTO STUDIO 보정 엔진 단위 테스트(에뮬레이터·브라우저 불필요). 실행: node tests/studio.test.mjs
import { TONE, addTone, toneOf, applyTone, curve, stats, autoTone, sceneOf, quality, frameSuggest, newEd, coverScale } from '../admin/js/develop.js';
let pass = 0, fail = 0; const ck = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(ok ? '  통과' : '  실패', n, ok ? '' : JSON.stringify(x)); };
// 시험 사진: 회색 바탕 가운데 윤곽이 많은 '차량' 상자
function img(w, h, bg, box = null, noise = 0, seed = 1) {
  const d = new Uint8ClampedArray(w * h * 4); let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * w + x) * 4, inB = box && x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
    const v = inB ? ((x >> 2) + (y >> 2)) % 2 ? 200 : 40 : bg; const n = noise ? (rnd() - .5) * noise : 0;
    d[p] = v + n; d[p + 1] = v + n; d[p + 2] = v + n; d[p + 3] = 255;
  }
  return d;
}
console.log('[보정값]');
ck('범위 제한: 채도·색온도 ±30', addTone({ saturation: 80, temp: -90 }).saturation === 30 && addTone({ temp: -90 }).temp === -30);
ck('스타일 + 자동 + 수동 합산', JSON.stringify(toneOf({ st: { v: { contrast: 10 } }, ao: true, au: { exposure: 20 }, mn: { contrast: 5 } })) === JSON.stringify({ exposure: 20, contrast: 15 }));
ck('자동 보정을 끄면 자동값 제외', !toneOf({ st: { v: {} }, ao: false, au: { exposure: 30 } }).exposure);
ck('0은 남기지 않음', Object.keys(addTone({ exposure: 0, contrast: 0 })).length === 0);
ck('모든 항목에 이름', Object.values(TONE).every(t => t[0]));
console.log('[계조]');
const c0 = curve({}); ck('보정 없으면 그대로', [0, 64, 128, 255].every(i => Math.abs(c0[i] * 255 - i) < .6));
const ce = curve({ exposure: 50 }); ck('노출 +는 밝게, 흰색은 넘지 않음', ce[100] > c0[100] && ce[255] <= 1 && ce[250] < 1.0001);
const cc = curve({ contrast: 60 }); ck('대비 +는 어두운 곳 더 어둡게, 밝은 곳 더 밝게', cc[60] < c0[60] && cc[200] > c0[200]);
const cs = curve({ shadows: 60 }); ck('그림자 +는 어두운 곳만 크게 밝힘', cs[30] - c0[30] > cs[200] - c0[200]);
const ch = curve({ highlights: -60 }); ck('하이라이트 -는 밝은 곳만 낮춤', ch[240] < c0[240] && Math.abs(ch[40] - c0[40]) < .01);
for (let i = 1; i < 256; i++) if (ce[i] < ce[i - 1] || cc[i] < cc[i - 1]) { ck('곡선이 뒤집히지 않음', false, i); break; }
console.log('[색 보존]');
const px = new Uint8ClampedArray([200, 40, 40, 255, 90, 90, 90, 255]); applyTone(px, 2, 1, { exposure: 40, contrast: 20 });
ck('밝기·대비만 바꾸면 회색은 회색', px[4] === px[5] && px[5] === px[6]);
ck('빨간색은 빨간색으로 남음(색상 유지)', px[0] > px[1] * 2.5 && px[1] === px[2]);
const t2 = new Uint8ClampedArray([128, 128, 128, 255]); applyTone(t2, 1, 1, { temp: 30 }); ck('색온도 최대치도 작은 변화(±5% 이내)', t2[0] - t2[2] > 0 && t2[0] - t2[2] < 14, [...t2]);
console.log('[분석·자동 보정]');
const dark = stats(img(320, 240, 35, [80, 60, 240, 180]), 320, 240), bright = stats(img(320, 240, 252, [80, 60, 240, 180]), 320, 240), mid = stats(img(320, 240, 118, [80, 60, 240, 180]), 320, 240);
const ad = autoTone(dark, 'int'), ab = autoTone(bright, 'ext'), am = autoTone(mid, 'ext');
ck('어두운 실내는 밝게(노출·그림자 +)', ad.exposure > 0 && ad.shadows > 0, ad);
ck('날아간 야외는 하이라이트를 낮춤', ab.highlights < 0 && !(ab.exposure > 0), ab);
ck('알맞은 사진은 거의 그대로', Math.abs(am.exposure || 0) <= 25, am);
ck('자동 보정은 색을 바꾸지 않음', [ad, ab, am].every(a => !a.saturation && !a.temp));
ck('실내 구도는 실내', sceneOf('int', mid) === 'int' && sceneOf('ext', dark) === 'ext' && sceneOf('', dark) === 'int' && sceneOf('', mid) === 'ext');
// 서로 다른 밝기 사진에 같은 스타일 + 자동 보정을 하면 밝기가 가까워진다
const meanOf = (d, v) => { applyTone(d, 320, 240, v); return stats(d, 320, 240).p50; };
const A = img(320, 240, 70, [80, 60, 240, 180]), B = img(320, 240, 165, [80, 60, 240, 180]);
const before = Math.abs(stats(A, 320, 240).p50 - stats(B, 320, 240).p50), sA = stats(A, 320, 240), sB = stats(B, 320, 240);
const after = Math.abs(meanOf(A, addTone({ contrast: 10 }, autoTone(sA, 'ext'))) - meanOf(B, addTone({ contrast: 10 }, autoTone(sB, 'ext'))));
ck('일괄 보정 후 사진 간 밝기 차이가 줄어듦', after < before * .6, { before, after });
console.log('[품질 검사]');
const sharp = stats(img(480, 360, 120, [100, 80, 380, 280], 6), 480, 360), flat = stats(img(480, 360, 120, null, 2), 480, 360);
ck('윤곽이 뚜렷하면 흔들림 아님', !quality(sharp, 3000, 2000).includes('blur'), sharp.sharp);
ck('윤곽이 없으면 흔들림 의심', quality(flat, 3000, 2000).includes('blur'), flat.sharp);
ck('저해상도 감지', quality(sharp, 1200, 900).includes('low'));
ck('과노출 감지', quality(stats(img(320, 240, 255), 320, 240), 3000, 2000).includes('over'));
console.log('[자동 구도]');
const fr = frameSuggest(img(400, 300, 128, [40, 170, 200, 270]), 400, 300);
ck('한쪽에 치우친 차량을 가운데로', fr && fr.x < .15 && fr.y > .2 && Math.abs(fr.w * 400 / (fr.h * 300) - 4 / 3) < .02, fr);
ck('이미 꽉 찬 사진은 제안하지 않음', frameSuggest(img(400, 300, 128, [10, 10, 390, 290]), 400, 300) === null);
console.log('[편집 기록]');
const e = newEd(); ck('새 기록은 원본에서 시작, 가리기 없음', e.base === 'orig' && e.masks.length === 0 && e.crop === null);
ck('수평 보정 확대 비율', coverScale(400, 300, 0) === 1 && coverScale(400, 300, 5 * Math.PI / 180) > 1.05);
console.log(`\n통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
