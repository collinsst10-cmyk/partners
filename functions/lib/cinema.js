// CINEMA ENGINE(v4.81) 그리기 계층: 색감 프로필(C04)·움직이는 배경·키네틱 타이포·진행 표시·마감(비네트·필름 그레인·빛 스윕).
// motion-render.js의 Canvas 위에서만 동작한다(새 렌더 엔진 없음). 실제 매물 사진의 색·모양은 바꾸지 않는다(그레이드는 매물 사진에 적용하지 않음).
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const out3 = t => 1 - (1 - t) ** 3, out5 = t => 1 - (1 - t) ** 5, inOut = t => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };

// 색감 프로필 7종. bg: 배경 그라데이션, bgKind: 배경 움직임, ink: 글자색, accent: 강조색, type: 글자 배치, grade: 비매물 사진 보정(겹침 색·세기)
export const LOOKS = {
  tesla_minimal: { bg: ['#0A0A0B', '#17181A', '#232528'], bgKind: 'glow', ink: '#FFFFFF', accent: '#FFFFFF', dim: 'rgba(255,255,255,.55)', type: 'center', grain: .035, vig: .5, grade: ['#0B0D10', .12] },
  luxury_black: { bg: ['#050505', '#0F0E0C', '#2A241B'], bgKind: 'beams', ink: '#F6F1E7', accent: '#D8B97A', dim: 'rgba(246,241,231,.55)', type: 'center', grain: .05, vig: .7, grade: ['#1A1206', .2] },
  cinematic_night: { bg: ['#03060C', '#0A1424', '#16304F'], bgKind: 'horizon', ink: '#EAF2FF', accent: '#7FC4FF', dim: 'rgba(234,242,255,.55)', type: 'center', grain: .06, vig: .75, grade: ['#04122A', .24] },
  magazine: { bg: ['#1B1815', '#27221C', '#3A3228'], bgKind: 'paper', ink: '#F3EADB', accent: '#E0523F', dim: 'rgba(243,234,219,.6)', type: 'left', grain: .05, vig: .45, grade: ['#2A1C0C', .16] },
  documentary: { bg: ['#101214', '#1D2125', '#2E3338'], bgKind: 'glow', ink: '#F2F2EE', accent: '#E8C46A', dim: 'rgba(242,242,238,.6)', type: 'left', grain: .07, vig: .6, grade: ['#1A1710', .16] },
  technology: { bg: ['#05080D', '#0A1320', '#0F2233'], bgKind: 'grid', ink: '#EAF6FF', accent: '#5CE1FF', dim: 'rgba(234,246,255,.55)', type: 'left', grain: .03, vig: .55, grade: ['#031826', .2] },
  warm_lifestyle: { bg: ['#1E1611', '#3A2A1E', '#6B4A30'], bgKind: 'bokeh', ink: '#FFF6EA', accent: '#FFC98A', dim: 'rgba(255,246,234,.6)', type: 'center', grain: .04, vig: .5, grade: ['#3A2208', .16] },
  // 빠른 쇼츠·유머·뉴스용(프로필 7종의 변형): 굵은 색면이 움직인다
  bold_red: { bg: ['#0C0C0C', '#151515', '#1E1E1E'], bgKind: 'slab', ink: '#FFFFFF', accent: '#FF3B30', dim: 'rgba(255,255,255,.6)', type: 'center', grain: .03, vig: .35, grade: ['#000000', .1] },
  pop_yellow: { bg: ['#101010', '#181818', '#222214'], bgKind: 'slab', ink: '#FFFFFF', accent: '#FFE14D', dim: 'rgba(255,255,255,.6)', type: 'center', grain: .03, vig: .3, grade: ['#000000', .08] },
  news_navy: { bg: ['#07101F', '#0D1B33', '#142A4D'], bgKind: 'grid', ink: '#FFFFFF', accent: '#FF5A47', dim: 'rgba(255,255,255,.6)', type: 'left', grain: .03, vig: .45, grade: ['#06122A', .16] },
};
export const STYLE_LOOK = { cinematic: 'luxury_black', documentary: 'documentary', viral: 'bold_red', news: 'news_navy', infographic: 'technology', magazine: 'magazine', story: 'warm_lifestyle', humor: 'pop_yellow', minimal: 'tesla_minimal', ceo: 'tesla_minimal' };
export const lookOf = (style, name) => LOOKS[name] || LOOKS[STYLE_LOOK[style]] || LOOKS.tesla_minimal;

// 필름 그레인 타일(한 번 만들어 프레임마다 위치만 바꿔 덮는다)
export function makeGrain(createCanvas, size = 256) {
  const c = createCanvas(size, size), x = c.getContext('2d'), d = x.createImageData(size, size); let s = 1234567;
  for (let i = 0; i < d.data.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = s % 256; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return c;
}
const rnd = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/* ---------- 배경: 색감 프로필별 움직임(절제된 속도, 반복 느낌이 나지 않게 장면 번호로 위치를 바꾼다) ---------- */
export function drawBg(x, W, H, L, t, seed = 0, { low = false } = {}) {
  const g = x.createLinearGradient(0, 0, W * .35, H); L.bg.forEach((c, i) => g.addColorStop(i / (L.bg.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const u = W / 1080, k = L.bgKind, ph = seed * 1.7;
  if (k === 'glow' || k === 'paper') {
    for (let i = 0; i < 2; i++) { const cx = W * (.25 + .5 * i + .12 * Math.sin(t * .22 + ph + i * 2)), cy = H * (.28 + .4 * i + .05 * Math.cos(t * .18 + ph)); const r = x.createRadialGradient(cx, cy, 0, cx, cy, W * .95); r.addColorStop(0, 'rgba(255,255,255,.08)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H); }
    if (k === 'paper') { x.strokeStyle = rgba(L.ink, .18); x.lineWidth = 2 * u; x.strokeRect(36 * u, 36 * u, W - 72 * u, H - 72 * u); x.fillStyle = rgba(L.accent, .9); x.fillRect(36 * u, 36 * u, 140 * u * clamp(t / .6), 10 * u); }
  } else if (k === 'grid') {
    const step = 90 * u, off = (t * 14 * u + ph * 40) % step; x.lineWidth = 1 * u;
    for (let X = -step + off; X < W + step; X += step) { x.strokeStyle = rgba(L.accent, .07); x.beginPath(); x.moveTo(X, 0); x.lineTo(X, H); x.stroke(); }
    for (let Y = -step + off; Y < H + step; Y += step) { x.strokeStyle = rgba(L.accent, .05); x.beginPath(); x.moveTo(0, Y); x.lineTo(W, Y); x.stroke(); }
    const sy = ((t * .12 + rnd(seed)) % 1) * H, sg = x.createLinearGradient(0, sy - 220 * u, 0, sy + 220 * u); sg.addColorStop(0, rgba(L.accent, 0)); sg.addColorStop(.5, rgba(L.accent, .07)); sg.addColorStop(1, rgba(L.accent, 0)); x.fillStyle = sg; x.fillRect(0, sy - 220 * u, W, 440 * u);
    const r = x.createRadialGradient(W * .5, H * .4, 0, W * .5, H * .4, W); r.addColorStop(0, rgba(L.accent, .1)); r.addColorStop(1, rgba(L.accent, 0)); x.fillStyle = r; x.fillRect(0, 0, W, H);
    // HUD 모서리 눈금
    x.strokeStyle = rgba(L.accent, .35); x.lineWidth = 2 * u; const m = 48 * u, l = 44 * u;
    for (const [cx, cy, sx, sy2] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) { x.beginPath(); x.moveTo(cx + sx * l, cy); x.lineTo(cx, cy); x.lineTo(cx, cy + sy2 * l); x.stroke(); }
  } else if (k === 'beams') {
    x.save(); x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) { const bx = W * (-.3 + ((t * .035 + rnd(seed + i) + i * .37) % 1.6)), bw = W * (.1 + .08 * rnd(i + 3)); const bg = x.createLinearGradient(bx, 0, bx + bw, 0); bg.addColorStop(0, rgba(L.accent, 0)); bg.addColorStop(.5, rgba(L.accent, .09)); bg.addColorStop(1, rgba(L.accent, 0)); x.fillStyle = bg; x.beginPath(); x.moveTo(bx, 0); x.lineTo(bx + bw, 0); x.lineTo(bx + bw - H * .28, H); x.lineTo(bx - H * .28, H); x.fill(); }
    x.restore();
    const r = x.createRadialGradient(W * .5, H * 1.05, 0, W * .5, H * 1.05, H * .7); r.addColorStop(0, rgba(L.accent, .16)); r.addColorStop(1, rgba(L.accent, 0)); x.fillStyle = r; x.fillRect(0, 0, W, H);
  } else if (k === 'horizon') {
    const hy = H * (.6 + .01 * Math.sin(t * .3 + ph)); x.save(); x.translate(W / 2, hy); x.scale(1, .22);
    const r = x.createRadialGradient(0, 0, 0, 0, 0, W * .9); r.addColorStop(0, rgba(L.accent, .42)); r.addColorStop(.4, rgba(L.accent, .1)); r.addColorStop(1, rgba(L.accent, 0)); x.fillStyle = r; x.fillRect(-W, -W * 2, W * 2, W * 4); x.restore();
    const lg = x.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, rgba(L.accent, 0)); lg.addColorStop(.5, rgba(L.accent, .7)); lg.addColorStop(1, rgba(L.accent, 0)); x.fillStyle = lg; x.fillRect(0, hy - 1 * u, W, 2 * u);
    for (let i = 0; i < 26; i++) { const sx = rnd(i + seed * 9) * W, sy = rnd(i * 3 + 1) * hy * .9, a = .15 + .35 * (.5 + .5 * Math.sin(t * 1.3 + i)); x.fillStyle = `rgba(255,255,255,${a * .5})`; x.fillRect(sx, sy, 2 * u, 2 * u); }
  } else if (k === 'bokeh') {
    x.save(); x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) { const cx = W * ((rnd(i + seed) + t * .012 * (i % 2 ? 1 : -1) + 1) % 1), cy = H * ((rnd(i * 7 + 2) + t * .008) % 1), R = W * (.06 + .12 * rnd(i * 5)); const r = x.createRadialGradient(cx, cy, 0, cx, cy, R); r.addColorStop(0, rgba(L.accent, .1)); r.addColorStop(.7, rgba(L.accent, .05)); r.addColorStop(1, rgba(L.accent, 0)); x.fillStyle = r; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); }
    x.restore();
  } else if (k === 'slab') {
    // 굵은 색면이 대각선으로 밀려 들어온다(장면마다 위·아래를 바꾼다)
    const e = out5(clamp(t / .45)), top = !low && seed % 2 === 0, hgt = H * (.3 + .06 * (seed % 3)) * e;
    x.fillStyle = L.accent; x.beginPath();
    if (top) { x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, hgt * .55); x.lineTo(0, hgt); } else { x.moveTo(0, H); x.lineTo(W, H); x.lineTo(W, H - hgt); x.lineTo(0, H - hgt * .55); }
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 2 * u; for (let i = -6; i < 16; i++) { const X = i * 120 * u + ((t * 30 * u) % (120 * u)); x.beginPath(); x.moveTo(X, 0); x.lineTo(X - H * .35, H); x.stroke(); }
  }
}

/* ---------- 사진 그레이드(비매물 사진만): 색 겹침 + 아래 그림자. 매물 사진에는 부르지 않는다 ---------- */
export function gradePhoto(x, W, H, L) { x.save(); x.globalCompositeOperation = 'soft-light'; x.fillStyle = rgba(L.grade[0], Math.min(.5, L.grade[1] * 2)); x.fillRect(0, 0, W, H); x.restore(); }

/* ---------- 마감: 비네트 → 빛 스윕(장면 시작 한 번) → 그레인 ---------- */
export function finish(x, W, H, L, t, grain, { sweep = true, photo = false } = {}) {
  if (L.vig > 0) { const v = x.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${L.vig * (photo ? .55 : 1)})`); x.fillStyle = v; x.fillRect(0, 0, W, H); }
  if (sweep && t < 1.1) { const p = inOut(clamp(t / 1.1)), sx = -W * .6 + p * W * 2.2; x.save(); x.globalCompositeOperation = 'lighter'; const g = x.createLinearGradient(sx, 0, sx + W * .45, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, `rgba(255,255,255,${.07 * Math.sin(Math.PI * p)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.transform(1, 0, -.3, 1, 0, 0); x.fillRect(sx, 0, W * .45, H); x.restore(); }
  if (grain && L.grain > 0) { x.save(); x.globalAlpha = L.grain; x.globalCompositeOperation = 'overlay'; const ox = Math.floor(rnd(t * 60) * 200), oy = Math.floor(rnd(t * 60 + 9) * 200); for (let Y = -oy; Y < H; Y += grain.height) for (let X = -ox; X < W; X += grain.width) x.drawImage(grain, X, Y); x.restore(); }
}

/* ---------- 진행 표시(위쪽 가는 막대): 몇 번째 장면인지 보여 끝까지 보게 한다 ---------- */
export function progress(x, W, u, S, L, i, n, p, onPhoto) {
  if (!(n > 1)) return; const X0 = S.l * u, w = W - (S.l + S.r) * u, gap = 8 * u, sw = (w - gap * (n - 1)) / n, y = S.t * u - 96 * u, ink = onPhoto ? '#FFFFFF' : L.ink;
  for (let k = 0; k < n; k++) { x.fillStyle = rgba(ink, .22); x.fillRect(X0 + k * (sw + gap), y, sw, 5 * u); const f = k < i ? 1 : k === i ? clamp(p) : 0; if (f) { x.fillStyle = k === i && !onPhoto ? L.accent : ink; x.fillRect(X0 + k * (sw + gap), y, sw * f, 5 * u); } }
}

/* ---------- 키네틱 타이포: 줄마다 마스크에서 올라오고, 숫자·따옴표 낱말은 강조색 + 밑줄 스윕 ---------- */
const KEY = /(\d[\d,.]*\s*(?:만\s*km|km|%|만원|억|원|년|개월|일|시간|kWh|kW|분|초|배|가지|개|번|위|대)?|'[^']+'|"[^"]+"|‘[^’]+’|“[^”]+”)/g;
export const segments = line => { const out = []; let last = 0; for (const m of line.matchAll(KEY)) { if (!m[0].trim()) continue; if (m.index > last) out.push({ t: line.slice(last, m.index), k: 0 }); out.push({ t: m[0], k: 1 }); last = m.index + m[0].length; } if (last < line.length) out.push({ t: line.slice(last), k: 0 }); return out.length ? out : [{ t: line, k: 0 }]; };

// w: wrap() 결과({lines,size}), where: 'center'|'left', y0: 첫 줄 기준선. onPhoto면 그림자를 넣고 흰 글자
export function hero(x, w, { W, u, S, L, t, inSec = .5, where = 'center', y0, weight = '800', onPhoto = false, stagger = .09, tail = false }) {
  const lh = w.size * 1.2, ink = onPhoto ? '#FFFFFF' : L.ink, acc = onPhoto && L.accent === L.ink ? '#FFFFFF' : L.accent, X0 = where === 'center' ? W / 2 : S.l * u;
  x.font = `${weight} ${w.size}px Pretendard`; x.textBaseline = 'alphabetic';
  const anyKey = w.lines.some(l => segments(l).some(z => z.k)), tailOn = tail && !anyKey && w.lines.length > 1; // 강조할 숫자가 없으면 마지막 줄을 강조한다
  w.lines.forEach((line, i) => {
    const e = out5(clamp((t - i * stagger) / inSec)); if (e <= 0) return;
    const y = y0 + i * lh, segs = tailOn && i === w.lines.length - 1 ? [{ t: line, k: 1 }] : segments(line), widths = segs.map(s => x.measureText(s.t).width), total = widths.reduce((a, b) => a + b, 0);
    let cx = where === 'center' ? X0 - total / 2 : X0;
    x.save(); x.beginPath(); x.rect(0, y - w.size * 1.02, W, w.size * 1.3); x.clip(); x.textAlign = 'left';
    if (onPhoto) { x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 22 * u; }
    segs.forEach((s, j) => { x.fillStyle = s.k ? acc : ink; x.fillText(s.t, cx, y + (1 - e) * w.size * 1.05); cx += widths[j]; });
    x.restore();
    // 강조 낱말 밑줄: 글자가 올라온 뒤 왼쪽에서 그어진다
    const ue = out3(clamp((t - i * stagger - inSec * .8) / .35)); if (ue > 0 && !tailOn) { let ux = where === 'center' ? X0 - total / 2 : X0; segs.forEach((s, j) => { if (s.k && acc !== ink) { x.fillStyle = rgba(acc.length === 7 ? acc : '#FFFFFF', .9); x.fillRect(ux, y + w.size * .14, widths[j] * ue, Math.max(3, w.size * .045)); } ux += widths[j]; }); }
  });
}

// 작은 머리말(번호·분류): '01 — 캠프 모드' 같은 한 줄. 왼쪽 정렬형에서는 세로 막대와 함께
export function kicker(x, text, { W, u, S, L, t, where = 'center', y, onPhoto = false }) {
  if (!text) return; const e = out3(clamp(t / .4)), ink = onPhoto ? '#FFFFFF' : L.ink; x.save(); x.globalAlpha = e;
  x.font = `700 ${30 * u}px Pretendard`; x.letterSpacing = `${4 * u}px`; x.textAlign = where === 'center' ? 'center' : 'left'; x.fillStyle = onPhoto ? 'rgba(255,255,255,.85)' : L.accent === L.ink ? rgba(ink, .6) : L.accent;
  const X = where === 'center' ? W / 2 : S.l * u + 22 * u; x.fillText(text, X - (1 - e) * 20 * u, y);
  if (where !== 'center') { x.fillStyle = onPhoto ? '#FFFFFF' : L.accent; x.fillRect(S.l * u, y - 28 * u, 6 * u, 34 * u * e); }
  x.letterSpacing = '0px'; x.restore();
}

// 큰 숫자(카운트업) + 둥근 게이지(%일 때) + 설명 한 줄
export function stat(x, { W, H, u, L, n, p, label = '', onPhoto = false }) {
  const v = n.from + (n.to - n.from) * p, num = `${n.pre || ''}${Number.isInteger(n.to) ? Math.round(v).toLocaleString('ko-KR') : v.toFixed(1)}`, cy = H * .5, ink = onPhoto ? '#FFFFFF' : L.ink, acc = L.accent === L.ink ? ink : L.accent;
  if (n.suf === '%' && n.to <= 100) { const R = 250 * u; x.lineWidth = 14 * u; x.lineCap = 'round'; x.strokeStyle = rgba(ink, .14); x.beginPath(); x.arc(W / 2, cy - 60 * u, R, 0, Math.PI * 2); x.stroke(); x.strokeStyle = acc; x.beginPath(); x.arc(W / 2, cy - 60 * u, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (v / 100)); x.stroke(); x.lineCap = 'butt'; }
  x.textAlign = 'left'; x.font = `800 ${220 * u}px Pretendard`; const nw = x.measureText(num).width; x.font = `700 ${84 * u}px Pretendard`; const sw = x.measureText(n.suf || '').width, X = W / 2 - (nw + sw + 10 * u) / 2;
  if (onPhoto) { x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 24 * u; }
  x.font = `800 ${220 * u}px Pretendard`; x.fillStyle = acc; x.fillText(num, X, cy + 18 * u); x.font = `700 ${84 * u}px Pretendard`; x.fillStyle = ink; x.fillText(n.suf || '', X + nw + 10 * u, cy + 18 * u); x.shadowBlur = 0;
  if (label) { x.globalAlpha = clamp(p * 2); x.font = `600 ${40 * u}px Pretendard`; x.textAlign = 'center'; x.fillStyle = rgba(ink, .7); x.fillText(label.slice(0, 22), W / 2, cy + (n.suf === '%' && n.to <= 100 ? 300 : 110) * u); x.globalAlpha = 1; }
}

// 비교(세로 화면용 위·아래 두 줄): 이름 + 큰 값 + 값에 비례하는 막대. 둘째 줄이 강조색
export function versus(x, { W, H, u, S, L, cm, p, onPhoto = false }) {
  const ink = onPhoto ? '#FFFFFF' : L.ink, acc = L.accent === L.ink ? ink : L.accent, X = S.l * u, w = W - (S.l + S.r) * u, nums = cm.map(c => parseFloat(String(c.v).replace(/,/g, '')) || 0), max = Math.max(...nums, 1);
  cm.slice(0, 2).forEach((c, i) => {
    const e = out5(clamp(p * 1.5 - i * .35)), y = H * (.4 + i * .17); if (e <= 0) return; x.globalAlpha = e; x.textAlign = 'left';
    x.font = `600 ${40 * u}px Pretendard`; x.fillStyle = rgba(ink, .65); x.fillText(c.l || (i ? 'B' : 'A'), X, y - 150 * u);
    x.font = `800 ${150 * u}px Pretendard`; x.fillStyle = i ? acc : ink; x.fillText(String(c.v), X - (1 - e) * 40 * u, y);
    x.fillStyle = rgba(ink, .14); x.fillRect(X, y + 34 * u, w, 14 * u); x.fillStyle = i ? acc : rgba(ink, .75); x.fillRect(X, y + 34 * u, w * (nums[i] / max) * e, 14 * u);
  });
  x.globalAlpha = 1;
}
// 막대 도표: 둥근 막대가 차례로 자라고 값이 따라 올라간다. 가장 큰 변화를 보여 주는 마지막 막대가 강조색
export function bars(x, { W, H, u, S, L, data, p, onPhoto = false }) {
  const ink = onPhoto ? '#FFFFFF' : L.ink, acc = L.accent === L.ink ? ink : L.accent, X0 = S.l * u, R = W - S.r * u, T = H * .36, B = H * .66, max = Math.max(...data.map(d => +d.v || 0)) || 1, bw = (R - X0) / data.length;
  x.fillStyle = rgba(ink, .25); x.fillRect(X0, B, R - X0, 2 * u);
  data.forEach((d, i) => {
    const e = out5(clamp(p * 1.6 - i * .14)), h = (B - T) * ((+d.v || 0) / max) * e, bx = X0 + i * bw + bw * .16, w = bw * .68, last = i === data.length - 1;
    x.fillStyle = last ? acc : rgba(ink, .32); x.beginPath(); x.roundRect(bx, B - h, w, h, [10 * u, 10 * u, 0, 0]); x.fill();
    x.textAlign = 'center'; x.font = `600 ${30 * u}px Pretendard`; x.fillStyle = rgba(ink, .75); x.fillText(String(d.l).slice(0, 8), bx + w / 2, B + 48 * u);
    if (e > .5) { x.globalAlpha = clamp((e - .5) * 2); x.font = `800 ${36 * u}px Pretendard`; x.fillStyle = last ? acc : ink; x.fillText(String(d.t ?? d.v), bx + w / 2, B - h - 18 * u); x.globalAlpha = 1; }
  });
}
// 단계·목록: 항목이 하나씩 나타나고 지금 말하는 항목만 밝게. 긴 장면에서 같은 글자가 멈춰 있지 않게 한다
export function steps(x, { W, H, u, S, L, items, p, onPhoto = false }) {
  const ink = onPhoto ? '#FFFFFF' : L.ink, acc = L.accent === L.ink ? ink : L.accent, n = items.length, X0 = S.l * u, R = W - S.r * u;
  const rh = Math.min(180 * u, (H * .42) / n), top = H * .3, cur = Math.min(n - 1, Math.floor(clamp(p) * n * .999)), fs = Math.min(76, 38 + 180 / n) * u;
  items.forEach((t, i) => {
    const a = out5(clamp((p * n - i) * 2.2 + (i === 0 ? 1 : 0))); if (a <= 0) return;
    const on = i === cur, y = top + i * rh + (1 - a) * 26 * u; x.save(); x.globalAlpha = a * (on ? 1 : .42);
    x.fillStyle = on ? acc : rgba(ink, .5); x.fillRect(X0, y - rh * .36, 6 * u, rh * .72);
    x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `800 ${fs * .6}px Pretendard`; x.fillStyle = on ? acc : ink; x.fillText(String(i + 1).padStart(2, '0'), X0 + 30 * u, y);
    x.font = `${on ? 800 : 600} ${fs}px Pretendard`; x.fillStyle = ink; let s = String(t); while (s.length > 2 && x.measureText(s).width > R - X0 - 120 * u) s = s.slice(0, -1);
    x.fillText(s, X0 + 120 * u, y); x.restore();
  });
  x.textBaseline = 'alphabetic';
}
// 마무리: 브랜드 글자가 자간을 좁히며 자리 잡고, 가는 선이 그어진 뒤 버튼이 올라온다
export function outro(x, { W, H, u, S, L, text, t }) {
  const a = out5(clamp((t - .15) / .7)), cy = H * .44; x.save(); x.globalAlpha = a; x.textAlign = 'center'; x.fillStyle = L.ink; x.font = `800 ${64 * u}px Pretendard`; x.letterSpacing = `${(18 + (1 - a) * 30) * u}px`; x.fillText('PARTNERS', W / 2 + 9 * u, cy); x.letterSpacing = '0px';
  const lw = 220 * u * out3(clamp((t - .5) / .5)); x.fillStyle = L.accent; x.fillRect(W / 2 - lw / 2, cy + 36 * u, lw, 4 * u); x.restore();
  if (!text || /^PARTNERS$/i.test(text.trim())) return;
  const b = out5(clamp((t - .7) / .5)); x.save(); x.globalAlpha = b; const mw = W - (S.l + S.r) * u, tx = String(text).slice(0, 40); let fs = 42 * u; x.font = `700 ${fs}px Pretendard`; while (fs > 28 * u && x.measureText(tx).width + 100 * u > mw) { fs -= 2 * u; x.font = `700 ${fs}px Pretendard`; } // 글자가 길면 줄여서 버튼 안에 다 넣는다
  const w = Math.min(x.measureText(tx).width + 100 * u, mw), h = 100 * u, X = (W - w) / 2, Y = cy + 100 * u + (1 - b) * 30 * u;
  x.fillStyle = L.ink; x.beginPath(); x.roundRect(X, Y, w, h, h / 2); x.fill(); x.fillStyle = L.bg[0]; x.textAlign = 'center'; let s = tx; while (s.length > 4 && x.measureText(s).width > w - 60 * u) s = s.slice(0, -1); x.fillText(s === tx ? s : `${s.slice(0, -1)}…`, W / 2, Y + h / 2 + fs * .36); x.restore();
}
