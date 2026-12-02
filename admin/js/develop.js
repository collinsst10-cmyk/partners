// PHOTO STUDIO 보정 엔진. 브라우저 캔버스만 쓰고 외부 서비스로 사진을 보내지 않는다.
// 신뢰 원칙: 자동 보정은 밝기·대비만 맞추고 색은 바꾸지 않는다. 색을 바꾸는 값(채도·색온도)은 좁은 범위로 제한한다.
// 흠집·찍힘을 지우거나 배경을 바꾸는 기능은 없다. 위쪽 함수는 화면 없이도 동작한다(tests/studio.test.mjs).
import { drawLayers } from './studio-text.js';

/* ---------- 보정값 ---------- */
// [이름, 최소, 최대]. 노출 100 = 1스톱
export const TONE = {
  exposure: ['노출', -100, 100], brightness: ['밝기', -100, 100], contrast: ['대비', -100, 100],
  saturation: ['채도', -30, 30], temp: ['색온도', -30, 30],
  highlights: ['하이라이트', -100, 100], shadows: ['그림자', -100, 100], sharp: ['선명도', 0, 100],
  noise: ['노이즈 감소', 0, 100], split: ['분리 톤', 0, 30],
};
export const BASIC = ['exposure', 'brightness', 'contrast', 'saturation', 'temp'], DETAIL = ['highlights', 'shadows', 'sharp', 'noise'];
// 화면에 늘 보여 주는 보정 수치(분리 톤은 홍보용 스타일에서만 쓴다)
export const SHOW = ['brightness', 'exposure', 'contrast', 'saturation', 'temp', 'highlights', 'shadows', 'sharp', 'noise'];
const lim = (k, x) => Math.max(TONE[k][1], Math.min(TONE[k][2], Math.round(x)));
// 여러 보정값을 더한다(스타일 + 사진별 자동 + 수동). 범위를 넘으면 자른다
export const addTone = (...list) => { const o = {}; for (const k in TONE) { const s = list.reduce((a, t) => a + (+t?.[k] || 0), 0); if (s && lim(k, s)) o[k] = lim(k, s); } return o; };
export const isFlat = v => !Object.keys(addTone(v)).length;
// 효과 강도(0~100%): 스타일 값만 줄인다. 자동 보정·수동 조정은 그대로
export const scaleTone = (v, k = 100) => { const o = {}, f = Math.max(0, Math.min(100, k ?? 100)) / 100; for (const x in v || {}) o[x] = (+v[x] || 0) * f; return o; };
// 사진 한 장에 실제로 적용되는 값: 스타일 사본(강도 반영) + (자동 보정을 켰으면) 사진별 자동값 + 수동 조정
export const toneOf = ed => addTone(scaleTone(ed?.st?.v, ed?.k ?? 100), ed?.ao ? ed.au : null, ed?.mn);
export const toneText = v => Object.entries(addTone(v)).map(([k, x]) => `${TONE[k][0]} ${x > 0 ? '+' : ''}${x}`).join(', ');

/* ---------- 계조 ---------- */
const lin = x => Math.pow(x, 2.2), gam = x => Math.pow(Math.max(0, x), 1 / 2.2);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 0~255 입력에 대한 0~1 출력 곡선
export function curve(v) {
  const e = (v.exposure || 0) / 100, b = (v.brightness || 0) / 100, c = (v.contrast || 0) / 100, h = (v.highlights || 0) / 100, s = (v.shadows || 0) / 100, out = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    let y = i / 255;
    if (e) { let l = lin(y) * 2 ** e; if (l > .8) l = .8 + .2 * (1 - Math.exp(-(l - .8) / .2)); y = gam(l); } // 밝은 부분은 부드럽게 눌러 하얗게 날리지 않는다
    if (b) y = Math.pow(y, 2 ** (-b * .7));
    if (h) { const w = ss(.45, 1, y); y += h * .3 * w * (h > 0 ? 1 - y : y - .35); }
    if (s) { const w = 1 - ss(0, .55, y); y += s * .35 * w * (s > 0 ? .55 - y : y); }
    if (c > 0) y += c * .8 * (y * y * (3 - 2 * y) - y); else if (c < 0) y += -c * .5 * (.5 - y);
    out[i] = Math.max(0, Math.min(1, y));
  }
  return out;
}
// RGBA 배열을 그 자리에서 보정한다
export function applyTone(d, w, h, v) {
  const t = addTone(v); if (isFlat(t)) return d;
  const cv = curve(t), k = (t.temp || 0) / 100 * .12, sp = (t.split || 0) / 100 * .16, sat = 1 + (t.saturation || 0) / 100, R = new Float32Array(256), G = new Float32Array(256), B = new Float32Array(256);
  // 분리 톤(홍보용): 어두운 곳은 푸르게, 밝은 곳은 따뜻하게
  for (let i = 0; i < 256; i++) { const kk = k + sp * (cv[i] - .5) * 2; R[i] = cv[i] * 255 * (1 + kk); G[i] = cv[i] * 255; B[i] = cv[i] * 255 * (1 - kk); }
  for (let p = 0; p < d.length; p += 4) {
    let r = R[d[p]], g = G[d[p + 1]], b = B[d[p + 2]];
    if (sat !== 1) { const y = .2126 * r + .7152 * g + .0722 * b; r = y + (r - y) * sat; g = y + (g - y) * sat; b = y + (b - y) * sat; }
    d[p] = r; d[p + 1] = g; d[p + 2] = b;
  }
  if (t.noise) denoise(d, w, h, t.noise / 100);
  if (t.sharp) sharpen(d, w, h, t.sharp / 100);
  return d;
}
// 노이즈 감소: 주변과 차이가 작은 잔물결만 편다. 윤곽(큰 차이)은 그대로 두어 흠집·상태가 지워지지 않는다
function denoise(d, w, h, amt) {
  const n = w * h, r = Math.max(1, Math.round(Math.max(w, h) / 1100)), C = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0, p = 0; i < n; i++, p += 4) { C[0][i] = d[p]; C[1][i] = d[p + 1]; C[2][i] = d[p + 2]; }
  const B = C.map(c => boxBlur(c, w, h, r)), thr = 6 + amt * 14;
  for (let i = 0, p = 0; i < n; i++, p += 4) for (let c = 0; c < 3; c++) { const x = B[c][i] - C[c][i], a = Math.abs(x); if (a < thr) d[p + c] = C[c][i] + x * amt * (1 - a / thr); }
}
// 밝기 성분만 또렷하게(언샤프 마스크). 색은 그대로 둔다
function sharpen(d, w, h, amt) {
  const n = w * h, Y = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) Y[i] = .2126 * d[p] + .7152 * d[p + 1] + .0722 * d[p + 2];
  const bl = boxBlur(Y, w, h, Math.max(1, Math.round(Math.max(w, h) / 900))), k = amt * 1.1;
  for (let i = 0, p = 0; i < n; i++, p += 4) { const x = (Y[i] - bl[i]) * k; d[p] += x; d[p + 1] += x; d[p + 2] += x; }
}
function boxBlur(src, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w; let s = 0;
    for (let i = -r; i <= r; i++) s += src[row + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) { t[row + x] = s / n; s += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += t[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
  }
  return o;
}

/* ---------- 분석 ---------- */
// 밝기 분포, 날아간 부분, 흔들림(라플라시안 분산). 분석용으로 줄인 사진(긴 변 960px 안팎)을 넣는다
export function stats(d, w, h) {
  const hist = new Uint32Array(256), n = w * h, g = new Float32Array(n); let sat = 0;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = d[p], gg = d[p + 1], b = d[p + 2], y = .2126 * r + .7152 * gg + .0722 * b, mx = Math.max(r, gg, b);
    g[i] = y; hist[Math.min(255, y | 0)]++; if (mx) sat += (mx - Math.min(r, gg, b)) / mx;
  }
  const pct = q => { let a = 0; const t = q * n; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= t) return i / 255; } return 1; };
  let hi = 0, lo = 0, sum = 0; for (let i = 0; i < 256; i++) { sum += hist[i] * i; if (i >= 250) hi += hist[i]; if (i <= 6) lo += hist[i]; }
  let m1 = 0, m2 = 0, c = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; m1 += l; m2 += l * l; c++; }
  const r3 = x => Math.round(x * 1000) / 1000;
  return { mean: r3(sum / n / 255), p02: pct(.02), p10: pct(.1), p50: pct(.5), p90: pct(.9), p98: pct(.98), hi: r3(hi / n), lo: r3(lo / n), sat: r3(sat / n), sharp: c ? Math.round(m2 / c - (m1 / c) ** 2) : 0 };
}
// 외관·실내. 구도를 정했으면 그것을 따르고, 아니면 밝기로 짐작한다
export const sceneOf = (group, st) => group === 'int' ? 'int' : group === 'ext' ? 'ext' : st && st.mean < .34 && st.p98 < .9 ? 'int' : 'ext';
// 사진별 자동 보정: 노출·하이라이트·그림자·대비만. 색(채도·색온도)은 건드리지 않는다
export function autoTone(st, scene) {
  const int = scene === 'int', o = {};
  let ev = Math.log2(lin(int ? .42 : .47) / lin(Math.max(.02, st.p50))) * .75;
  ev = Math.max(int ? -.6 : -.8, Math.min(int ? 1 : .8, ev));
  if (st.hi > .03 && ev > 0) ev *= .5;
  if (Math.abs(ev) >= .05) o.exposure = ev * 100;
  if (st.hi > .015) o.highlights = -Math.min(60, 15 + st.hi * 600);
  const need = int ? .16 : .08;
  if (st.p10 < need) o.shadows = Math.min(int ? 45 : 30, (need - st.p10) * 300 + (int ? 10 : 0));
  const range = st.p98 - st.p02;
  if (range < .72) o.contrast = Math.min(25, (.72 - range) * 70);
  return addTone(o);
}
export const QUALITY = { blur: ['흔들림 의심', '초점이 맞은 사진으로 다시 찍는 것을 권장합니다'], low: ['해상도 낮음', '크게 보면 흐릴 수 있습니다. 원본 해상도로 올려 주세요'], over: ['밝은 부분 날아감', '하이라이트를 낮추거나 그늘에서 다시 찍어 주세요'], under: ['너무 어두움', '조명을 켜거나 밝은 곳에서 다시 찍어 주세요'] };
export function quality(st, w, h) {
  const q = [];
  if (st.sharp < 40) q.push('blur');
  if (Math.max(w, h) < 1400) q.push('low');
  if (st.hi > .08) q.push('over');
  if (st.p50 < .16 && st.lo > .2) q.push('under');
  return q;
}
// 윤곽이 몰린 곳(차량으로 본다)의 범위. 0~1 비율. 윤곽이 없으면 null. 글자 위치 안내에도 쓴다
export function subjectBox(d, w, h) {
  const r = edgeSpan(d, w, h); return r && { x: r[0] / w, y: r[2] / h, w: (r[1] - r[0]) / w, h: (r[3] - r[2]) / h };
}
// 자동 구도(제안): 윤곽이 몰린 곳을 차량으로 보고 둘레에 여백을 둔 4:3 구도를 만든다. 거의 그대로면 null
export function frameSuggest(d, w, h, aspect = 4 / 3) {
  const sp = edgeSpan(d, w, h); if (!sp) return null;
  const [x0, x1, y0, y1] = sp;
  let cw = (x1 - x0) * 1.24, ch = (y1 - y0) * 1.3;
  if (cw / ch < aspect) cw = ch * aspect; else ch = cw / aspect;
  cw = Math.max(cw, w * .6); ch = cw / aspect;
  if (ch > h) { ch = h; cw = ch * aspect; } if (cw > w) { cw = w; ch = cw / aspect; }
  const cx = Math.min(w - cw, Math.max(0, (x0 + x1) / 2 - cw / 2)), cy = Math.min(h - ch, Math.max(0, (y0 + y1) / 2 - ch / 2));
  if (cw * ch > w * h * .9) return null;
  const r = x => Math.round(x * 10000) / 10000;
  return { x: r(cx / w), y: r(cy / h), w: r(cw / w), h: r(ch / h) };
}
function edgeSpan(d, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0, p = 0; i < w * h; i++, p += 4) g[i] = .2126 * d[p] + .7152 * d[p + 1] + .0722 * d[p + 2];
  const col = new Float64Array(w), row = new Float64Array(h), bx = Math.round(w * .02), by = Math.round(h * .02); let tot = 0;
  for (let y = Math.max(1, by); y < h - Math.max(1, by); y++) for (let x = Math.max(1, bx); x < w - Math.max(1, bx); x++) {
    const i = y * w + x, e = Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + w] - g[i - w]);
    if (e > 24) { col[x] += e; row[y] += e; tot += e; }
  }
  if (tot <= 0) return null;
  const span = a => { let s = 0, lo = 0, hi = a.length - 1; for (let i = 0; i < a.length; i++) { s += a[i]; if (s >= tot * .06) { lo = i; break; } } s = 0; for (let i = a.length - 1; i >= 0; i--) { s += a[i]; if (s >= tot * .06) { hi = i; break; } } return [lo, hi]; };
  return [...span(col), ...span(row)];
}

/* ---------- 사진별 편집 기록 ---------- */
// st: 적용한 스타일의 사본(스타일을 고치거나 지워도 이 사진은 바뀌지 않는다), k: 스타일 효과 강도(0~100), au: 사진별 자동값, ao: 자동 보정 사용, mn: 수동 조정
// tx: 글자 레이어(studio-text.js). txv: 마지막으로 만든 결과에 들어간 차량 정보(바뀌면 다시 만든다). sm: 사진 유형 판단용 밝기 요약
// rot·tilt·crop·masks: 모양. crop·masks는 회전·수평을 맞춘 사진 기준 0~1 비율. own: 일괄 적용에서 제외. base: 'orig'(원본에서 시작) | 'screen'(원본이 없어 화면용에서 시작)
export const newEd = (o = {}) => ({ v: 1, st: null, k: 100, au: null, ao: true, mn: {}, tx: [], rot: 0, tilt: 0, crop: null, masks: [], scene: 'ext', sceneSet: false, own: false, base: 'orig', q: [], log: [], ...o });
export const logEd = (ed, t) => { ed.log = [...(ed.log || []), { at: Date.now(), t }].slice(-12); return ed; };
export const coverScale = (W, H, a) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return Math.max((W * c + H * s) / W, (W * s + H * c) / H); };
export const rotDims = (w, h, rot) => rot % 180 ? [h, w] : [w, h];

/* ---------- 그리기(브라우저) ---------- */
export const dims = i => [i.naturalWidth || i.width, i.naturalHeight || i.height];
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
// 원본에서 결과를 만든다: 회전 → 수평 → 자르기 → 크기 → 보정 → 가리기 → 글자(vars를 넘긴 경우만)
export function render(src, ed = {}, { max = 2048, noCrop = false, plain = false, noMask = false, vars = null } = {}) {
  const [sw, sh] = dims(src), rot = ((ed.rot || 0) % 360 + 360) % 360, [GW, GH] = rotDims(sw, sh, rot);
  const cr = (!noCrop && ed.crop) || { x: 0, y: 0, w: 1, h: 1 }, cw = cr.w * GW, ch = cr.h * GH, k = Math.min(1, max / Math.max(cw, ch));
  const c = canvas(cw * k, ch * k), x = c.getContext('2d', { willReadFrequently: true }), a = (ed.tilt || 0) * Math.PI / 180, s = coverScale(GW, GH, a);
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  x.setTransform(k, 0, 0, k, -cr.x * GW * k, -cr.y * GH * k); x.translate(GW / 2, GH / 2); x.rotate(a); x.scale(s, s); x.rotate(rot * Math.PI / 180);
  x.drawImage(src, -sw / 2, -sh / 2); x.setTransform(1, 0, 0, 1, 0, 0);
  if (!plain) { const t = toneOf(ed); if (!isFlat(t)) { const im = x.getImageData(0, 0, c.width, c.height); applyTone(im.data, c.width, c.height, t); x.putImageData(im, 0, 0); } }
  if (!noMask) for (const m of ed.masks || []) cover(c, x, { x: (m.x - cr.x) * GW * k, y: (m.y - cr.y) * GH * k, w: m.w * GW * k, h: m.h * GH * k }, m.k);
  // 글자 레이어는 자른 결과 기준 좌표. 자르기 화면(noCrop)에서는 그리지 않는다
  if (vars && ed.tx?.length && !noCrop) drawLayers(x, ed.tx, c.width, c.height, vars);
  return c;
}
// 가리기: 모자이크는 글자를 읽을 수 없을 만큼 큰 칸으로, 단색은 짙은 회색으로 덮는다
function cover(c, x, r, kind) {
  const X = Math.max(0, Math.floor(r.x)), Y = Math.max(0, Math.floor(r.y)), W = Math.min(c.width, Math.ceil(r.x + r.w)) - X, H = Math.min(c.height, Math.ceil(r.y + r.h)) - Y;
  if (W < 1 || H < 1) return;
  if (kind === 'fill') { x.fillStyle = '#202225'; x.fillRect(X, Y, W, H); return; }
  const b = Math.max(5, Math.ceil(Math.min(W, H) / 2.5)), t = canvas(Math.ceil(W / b), Math.ceil(H / b)), tx = t.getContext('2d');
  tx.imageSmoothingQuality = 'high'; tx.drawImage(c, X, Y, W, H, 0, 0, t.width, t.height);
  x.save(); x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, t.width, t.height, X, Y, t.width * b, t.height * b); x.restore();
}
// 자른 결과에서 차량이 있는 범위(글자 위치 안내)
export function subjectOf(src, ed) { const c = render(src, { ...ed, masks: [], tx: [] }, { max: 360, plain: true }), x = c.getContext('2d', { willReadFrequently: true }); return subjectBox(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); }
// 분석용으로 줄여 그린다
export function pixels(src, max = 960) { const [w, h] = dims(src), k = Math.min(1, max / Math.max(w, h)), c = canvas(w * k, h * k), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height); return { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; }
export function analyze(src) { const [w, h] = dims(src), p = pixels(src); return { st: stats(p.d, p.w, p.h), w, h }; }
// 회전·수평을 맞춘 사진에서 자동 구도를 찾는다
export function suggestFrame(src, ed) { const c = render(src, { ...ed, crop: null, masks: [] }, { max: 480, plain: true }), x = c.getContext('2d', { willReadFrequently: true }); return frameSuggest(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); }
