// PHOTO STUDIO 보정 엔진 단위 테스트(에뮬레이터·브라우저 불필요). 실행: node tests/studio.test.mjs
import { TONE, addTone, toneOf, applyTone, curve, stats, autoTone, sceneOf, quality, frameSuggest, subjectBox, newEd, coverScale, scaleTone } from '../admin/js/develop.js';
import { autoCaption, setCaption, capOf } from '../admin/js/caption.js';
import { resolve, varsOf, TEMPLATES, fresh, slim, full, LAYER, usesVars } from '../admin/js/studio-text.js';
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
console.log('[효과 강도·노이즈]');
ck('강도 50%는 스타일 값만 절반', JSON.stringify(toneOf({ st: { v: { contrast: 20, shadows: 10 } }, k: 50, ao: true, au: { exposure: 10 }, mn: { contrast: 4 } })) === JSON.stringify({ exposure: 10, contrast: 14, shadows: 5 }));
ck('강도 0%는 스타일 없음과 같음', JSON.stringify(toneOf({ st: { v: { contrast: 20 } }, k: 0 })) === '{}' && scaleTone({ a: 10 }, 0).a === 0);
ck('강도 기록이 없는 예전 사진은 100%', toneOf({ st: { v: { contrast: 20 } } }).contrast === 20 && newEd().k === 100);
const nz = img(80, 60, 120, [30, 20, 50, 40], 18, 7), nz0 = Uint8ClampedArray.from(nz); applyTone(nz, 80, 60, { noise: 80 });
const dev = d => { let s = 0, s2 = 0, n = 0; for (let y = 2; y < 18; y++) for (let x = 2; x < 28; x++) { const v = d[(y * 80 + x) * 4]; s += v; s2 += v * v; n++; } return Math.sqrt(s2 / n - (s / n) ** 2); };
ck('노이즈 감소: 평평한 곳의 잔물결이 줄어듦', dev(nz) < dev(nz0) * .8, [dev(nz0), dev(nz)]);
const edge = d => Math.abs(d[(30 * 80 + 33) * 4] - d[(30 * 80 + 36) * 4]) + Math.abs(d[(25 * 80 + 40) * 4] - d[(29 * 80 + 40) * 4]);
ck('노이즈 감소: 윤곽(흠집 같은 큰 차이)은 남음', edge(nz) > edge(nz0) * .8, [edge(nz0), edge(nz)]);
const sb = subjectBox(img(400, 300, 128, [100, 90, 300, 210]), 400, 300);
ck('차량 영역 찾기', sb && Math.abs(sb.x - .25) < .05 && Math.abs(sb.x + sb.w - .75) < .05 && Math.abs(sb.y - .3) < .05, sb);
console.log('[TEXT 변수]');
const V = varsOf({ make: 'Tesla', model: 'Model Y', trim: 'Long Range', drive: '사륜(AWD)', year: 2023, firstReg: '2023-04-12', km: 21000, price: 4380 });
ck('차량 정보로 변수 값', V.모델명 === 'Model Y' && V.연식 === '2023년식' && V.주행거리 === '21,000km' && V.판매가격 === '4,380만원' && V.최초등록일 === '2023.04.12' && V.구동방식 === '사륜(AWD)', V);
ck('변수 바꾸기', resolve('{모델명} {세부등급}', V) === 'Model Y Long Range');
const V2 = varsOf({ model: 'Model 3', trim: '', km: null, price: null, year: 2022 }), T2 = '{모델명}\n주행 {주행거리}\n{판매가격}\n{연식}';
ck('없는 정보가 든 줄은 빼고 지어내지 않음', resolve(T2, V2) === 'Model 3\n2022년식', resolve(T2, V2));
ck('가격 0은 표시하지 않음, 주행 0km는 표시', varsOf({ price: 0, km: 0 }).판매가격 === '' && varsOf({ km: 0 }).주행거리 === '0km');
ck('모르는 이름은 그대로(자리 표시)', resolve('{모델명} {없는이름}', {}) === '{모델명} {없는이름}' && usesVars('가격 {판매가격}') && !usesVars('PARTNERS'));
console.log('[TEXT 템플릿]');
ck('기본 템플릿 11종', TEMPLATES.length === 11 && TEMPLATES.map(t => t.name).join() === 'Minimal,Editorial,Highlight,Campaign,Luxury,Technical,Sporty,Dark Premium,Clean Information,Price Highlight,Vehicle Specification');
const tf = fresh(TEMPLATES.find(t => t.id === 'campaign').layers);
ck('템플릿을 넣으면 새 번호·새 그룹, 기본값 채움', tf.every(L => L.id && L.size > 0 && 'lock' in L) && tf[0].g && tf[0].g === tf[1].g && tf[0].g !== 'a');
ck('저장용으로 줄였다가 되살리면 같음', JSON.stringify(full(slim(tf))) === JSON.stringify(tf) && Object.keys(slim(tf)[0]).length < Object.keys(LAYER).length);
ck('템플릿 위치는 사진 안(0~1)', TEMPLATES.every(t => t.layers.every(L => (L.x ?? .5) >= 0 && (L.x ?? .5) <= 1 && (L.y ?? .5) >= 0 && (L.y ?? .5) <= 1)));

// 사진 문구(하단 캡션): 등록한 정보만, 기타 사진은 없음, 저장·복원 후에도 문구로 읽힘
const cpv = { model: 'Model Y', trim: 'Long Range', year: 2023, km: 41200, tesla: { ap: 'fsd', applied: 'unknown', hw: 'unknown' }, ev: { soh: null } };
ck('외관 문구는 대표 사진에만 차량명 한 줄', autoCaption({ shot: 'f45' }, cpv, true) === 'Model Y Long Range' && autoCaption({ shot: 'rear' }, cpv) === '');
ck('FSD는 적용 확인 전에는 쓰지 않고, 구도 이름만 되풀이하지 않음', autoCaption({ shot: 'display' }, cpv) === '' && autoCaption({ shot: 'seatf' }, cpv) === '', autoCaption({ shot: 'display' }, cpv));
ck('FSD 적용 확인이면 씀', autoCaption({ shot: 'display' }, { ...cpv, tesla: { ap: 'fsd', applied: 'yes', hw: 'HW4' } }) === 'FSD 적용 차량');
ck('기타 사진은 자동 문구 없음', autoCaption({ shot: '' }, cpv) === '' && autoCaption({ shot: 'misc' }, cpv) === '');
ck('흠집 사진은 입력한 설명', autoCaption({ shot: 'scratch', category: '차량 상태 및 흠집', note: '뒤 범퍼 스크래치' }, cpv) === '뒤 범퍼 스크래치');
const cpe = { tx: [{ ...LAYER, id: 'x', text: '다른 글자' }] }; setCaption(cpe, 'V14 Lite 자동운전\n둘째 줄\n셋째 줄', false);
ck('문구는 두 줄까지, 다른 글자 레이어는 그대로', cpe.tx.length === 4 && cpe.tx[0].text === '다른 글자' && capOf({ tx: full(slim(cpe.tx)) }).text === 'V14 Lite 자동운전\n둘째 줄');
setCaption(cpe, '  ', false); ck('비우면 문구 레이어만 빠짐', cpe.tx.length === 1 && !capOf(cpe).has);
console.log(`\n통과 ${pass}, 실패 ${fail}`); process.exit(fail ? 1 : 0);
