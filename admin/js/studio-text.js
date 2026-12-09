// PHOTO STUDIO 글자(TEXT) 레이어: 글꼴, 차량 정보 변수, 배치 계산, 그리기, 기본 디자인 템플릿.
// 레이어 좌표는 결과 사진 기준 0~1 비율(x·y는 상자 가운데), 크기 단위는 '사진 가로 1000px일 때 px'라서 해상도와 관계없이 같은 모습이 된다.
// 차량 정보가 없는 변수가 든 줄은 통째로 빼고 그린다(값을 지어내지 않는다). 위쪽 함수는 화면 없이도 동작한다(tests/studio.test.mjs).
import { num, uid } from '../../js/core/util.js';

/* ---------- 글꼴 ---------- */
export const FONTS = {
  sans: ['기본 고딕', '"Pretendard Variable",Pretendard,"Malgun Gothic","Apple SD Gothic Neo",sans-serif'],
  tesla: ['영문 Montserrat + 한글 고딕', '"Montserrat","Pretendard Variable",Pretendard,"Malgun Gothic","Apple SD Gothic Neo",sans-serif'],
  gothic: ['맑은 고딕', '"Malgun Gothic","Apple SD Gothic Neo",sans-serif'],
  serif: ['명조', '"Noto Serif KR","Nanum Myeongjo",Batang,"AppleMyungjo",serif'],
  en: ['영문 산세리프', '"Segoe UI","Helvetica Neue",Arial,sans-serif'],
  black: ['굵은 강조', '"Arial Black","Segoe UI Black",Impact,sans-serif'],
  mono: ['고정폭', 'Consolas,"D2Coding",Menlo,monospace'],
};
export const WEIGHTS = { 300: '가늘게', 400: '보통', 600: '굵게', 800: '아주 굵게' };
export const PALETTE = ['#FFFFFF', '#F2F3F5', '#111316', '#1F3B6E', '#D5101F', '#E06B70', '#D8B67A', '#F5C451', '#00C98B', '#4DA3FF', '#8A9099'];

/* ---------- 차량 정보 변수 ---------- */
export const VAR_KEYS = ['모델명', '세부등급', '구동방식', '연식', '최초등록일', '주행거리', '판매가격'];
const has = v => v !== null && v !== undefined && v !== '';
// 차량 등록 정보(vehicle)에서 변수 값을 만든다. 입력하지 않은 항목은 빈 값
export function varsOf(F = {}) {
  const d = String(F.firstReg || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return {
    모델명: [F.make && F.make !== 'Tesla' ? F.make : '', F.model].filter(Boolean).join(' '),
    세부등급: F.trim || '', 구동방식: F.drive || '',
    연식: has(F.year) ? `${F.year}년식` : '', 최초등록일: d ? `${d[1]}.${d[2]}.${d[3]}` : '',
    주행거리: has(F.km) ? `${num(F.km)}km` : '', 판매가격: has(F.price) && +F.price > 0 ? `${num(F.price)}만원` : '',
  };
}
// {변수}를 바꾼다. 값이 없는 변수가 든 줄은 뺀다. 모르는 이름은 글자 그대로 둔다(미리보기에서 자리 표시)
export function resolve(text, vars = {}) {
  return String(text ?? '').split('\n').map(line => {
    let miss = false;
    const out = line.replace(/\{([^{}\n]{1,12})\}/g, (all, k) => { k = k.trim(); if (!(k in vars)) return all; if (!has(vars[k])) { miss = true; return ''; } return vars[k]; });
    return miss ? null : out;
  }).filter(l => l !== null).join('\n');
}
export const usesVars = t => /\{(모델명|세부등급|구동방식|연식|최초등록일|주행거리|판매가격)\}/.test(t || '');

/* ---------- 레이어 ---------- */
// kind: text 일반 | var 차량 정보 | badge 강조 배지 | mark 워터마크 | promo 홍보 문구 | box 도형(배경 띠·선)
// size·pad·sw·shadow·glow·rad: 사진 가로 1000px 기준 px. ls: 자간(글자 크기의 %), lh: 행간(배수), w: 글상자 너비(0=글자에 맞춤), hh: 도형 높이(사진 높이 비율)
// op: 글자 투명도, bgA: 배경 투명도, grad: 배경을 아래로 갈수록 짙게, g: 그룹 번호
export const LAYER = { kind: 'text', text: '', x: .5, y: .5, w: 0, hh: 0, size: 44, font: 'sans', weight: 600, italic: false, color: '#FFFFFF', align: 'center', ls: 0, lh: 1.25, bg: '#111316', bgA: 0, pad: 14, rad: 6, grad: false, stroke: '#111316', sw: 0, shadow: 0, glow: 0, glowC: '#FFFFFF', rot: 0, op: 1, lock: false, hide: false, g: '' };
export const KINDS = { text: '일반 텍스트', var: '차량 정보', badge: '강조 배지', mark: '워터마크', promo: '홍보 문구', box: '도형' };
export const layer = (o = {}) => ({ ...LAYER, ...o, id: o.id || uid(8) });
// 새로 넣는 레이어의 첫 모습
export const PRESET = {
  text: () => layer({ kind: 'text', text: '텍스트를 입력하세요', size: 46, shadow: 8 }),
  var: () => layer({ kind: 'var', text: '{모델명} {세부등급}\n{연식} · {주행거리}', x: .3, y: .84, size: 34, align: 'left', shadow: 10 }),
  badge: () => layer({ kind: 'badge', text: '추천 매물', x: .14, y: .1, size: 26, weight: 800, bg: '#D5101F', bgA: 1, pad: 14, rad: 40 }),
  mark: () => layer({ kind: 'mark', text: 'PARTNERS', x: .86, y: .93, size: 20, font: 'en', weight: 600, ls: 40, op: .6, shadow: 4 }),
  promo: () => layer({ kind: 'promo', text: '지금 바로 상담하세요', y: .14, size: 58, weight: 800, sw: 3, shadow: 14 }),
};
export const fontOf = (L, f) => `${L.italic ? 'italic ' : ''}${L.weight || 400} ${Math.max(1, (L.size || 40) * f)}px ${(FONTS[L.font] || FONTS.sans)[1]}`;
const spacing = (ctx, px) => { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`; };
// 줄 나누기: 글상자 너비가 있으면 단어(없으면 글자) 단위로 접는다
function wrap(ctx, text, max) {
  const out = [];
  for (const para of text.split('\n')) {
    if (!isFinite(max) || ctx.measureText(para).width <= max) { out.push(para); continue; }
    let cur = '';
    for (const tok of para.split(/(\s+)/)) {
      if (!tok) continue;
      if (ctx.measureText(cur + tok).width <= max) { cur += tok; continue; }
      if (cur.trim()) out.push(cur.trimEnd());
      cur = tok.trimStart();
      while (cur.length > 1 && ctx.measureText(cur).width > max) { let i = cur.length - 1; while (i > 1 && ctx.measureText(cur.slice(0, i)).width > max) i--; out.push(cur.slice(0, i)); cur = cur.slice(i); }
    }
    if (cur.trim()) out.push(cur.trimEnd());
  }
  return out;
}
// 상자 크기와 줄(사진 px). 그릴 글자가 없으면 null
export function layout(ctx, L, W, H, vars) {
  const f = W / 1000, pad = (L.bgA > 0 || L.kind === 'badge' ? L.pad || 0 : 0) * f, cx = L.x * W, cy = L.y * H;
  if (L.kind === 'box') return { lines: [], bw: Math.max(2, (L.w || .3) * W), bh: Math.max(1, (L.hh || .02) * H), cx, cy, f, pad: 0, lh: 0 };
  const txt = resolve(L.text, vars || {}); if (!txt.trim()) return null;
  ctx.save(); ctx.font = fontOf(L, f); spacing(ctx, (L.ls || 0) / 100 * L.size * f);
  const fs = L.size * f, lh = fs * (L.lh || 1.25), lines = wrap(ctx, txt, L.w ? L.w * W - pad * 2 : Infinity), tw = Math.max(...lines.map(l => ctx.measureText(l).width));
  ctx.restore();
  return { lines, bw: L.w ? L.w * W : tw + pad * 2, bh: lines.length * lh + pad * 2, cx, cy, f, pad, lh };
}
function round(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
export function drawLayer(ctx, L, W, H, vars) {
  if (L.hide) return; const b = layout(ctx, L, W, H, vars); if (!b) return;
  const f = b.f, x0 = -b.bw / 2, y0 = -b.bh / 2;
  ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate((L.rot || 0) * Math.PI / 180);
  if (L.bgA > 0) {
    ctx.globalAlpha = Math.min(1, L.bgA);
    if (L.grad) { const g = ctx.createLinearGradient(0, y0, 0, y0 + b.bh); g.addColorStop(0, hexA(L.bg, 0)); g.addColorStop(1, hexA(L.bg, 1)); ctx.fillStyle = g; } else ctx.fillStyle = L.bg;
    round(ctx, x0, y0, b.bw, b.bh, (L.rad || 0) * f); ctx.fill();
  }
  if (b.lines.length) {
    ctx.globalAlpha = Math.max(0, Math.min(1, L.op ?? 1)); ctx.font = fontOf(L, f); spacing(ctx, (L.ls || 0) / 100 * L.size * f);
    ctx.textBaseline = 'middle'; ctx.textAlign = L.align || 'center'; ctx.lineJoin = 'round';
    const tx = L.align === 'left' ? x0 + b.pad : L.align === 'right' ? x0 + b.bw - b.pad : 0;
    b.lines.forEach((ln, i) => {
      const y = y0 + b.pad + b.lh * (i + .5);
      if (L.glow) { ctx.shadowColor = L.glowC || '#fff'; ctx.shadowBlur = L.glow * f; ctx.shadowOffsetY = 0; ctx.fillStyle = L.glowC || L.color; ctx.fillText(ln, tx, y); }
      ctx.shadowColor = L.shadow ? 'rgba(0,0,0,.55)' : 'transparent'; ctx.shadowBlur = (L.shadow || 0) * f; ctx.shadowOffsetY = (L.shadow || 0) * f * .2;
      if (L.sw > 0) { ctx.lineWidth = L.sw * f * 2; ctx.strokeStyle = L.stroke || '#000'; ctx.strokeText(ln, tx, y); ctx.shadowColor = 'transparent'; }
      ctx.fillStyle = L.color || '#fff'; ctx.fillText(ln, tx, y);
    });
  }
  ctx.restore();
}
const hexA = (h, a) => { const m = String(h || '#000').replace('#', ''), v = m.length === 3 ? m.split('').map(c => c + c).join('') : m.padEnd(6, '0'); return `rgba(${parseInt(v.slice(0, 2), 16)},${parseInt(v.slice(2, 4), 16)},${parseInt(v.slice(4, 6), 16)},${a})`; };
// 아래 레이어부터 그린다(목록의 첫 항목이 맨 아래)
export function drawLayers(ctx, layers, W, H, vars) { for (const L of layers || []) drawLayer(ctx, L, W, H, vars); }
// 선택 상자용: 사진 표시 크기(W·H px) 기준 상자. 브라우저에서만
let mctx = null;
export function boxOf(L, W, H, vars) { mctx ??= document.createElement('canvas').getContext('2d'); const b = layout(mctx, L, W, H, vars); return b && { cx: b.cx, cy: b.cy, w: b.bw, h: b.bh, rot: L.rot || 0 }; }
// 상자가 차량 영역(0~1)을 얼마나 덮는지(상자 넓이 대비). 회전은 무시하고 대략으로 본다
export function overlap(b, W, H, sub) {
  if (!b || !sub) return 0;
  const x0 = Math.max(b.cx - b.w / 2, sub.x * W), x1 = Math.min(b.cx + b.w / 2, (sub.x + sub.w) * W), y0 = Math.max(b.cy - b.h / 2, sub.y * H), y1 = Math.min(b.cy + b.h / 2, (sub.y + sub.h) * H);
  return x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) / Math.max(1, b.w * b.h) : 0;
}
export const label = L => L.kind === 'box' ? '도형' : (L.text || '').split('\n')[0].slice(0, 22) || KINDS[L.kind];
// 템플릿을 사진에 넣을 때: 새 번호와 새 그룹 번호
export function fresh(layers) { const gm = {}; return (layers || []).map(L => layer({ ...L, id: '', g: L.g ? (gm[L.g] ??= uid(6)) : '' })); }
// 저장용: 기본값과 같은 항목은 빼서 작게
export const slim = layers => (layers || []).map(L => Object.fromEntries(Object.entries(L).filter(([k, v]) => k === 'id' || k === 'kind' || JSON.stringify(v) !== JSON.stringify(LAYER[k]))));
export const full = layers => (layers || []).map(L => ({ ...LAYER, ...L }));

/* ---------- 기본 디자인 템플릿 ---------- */
// 사실 확인이 필요한 문구(무사고 등)는 넣지 않는다. 배지·홍보 문구는 직접 고쳐 쓰는 자리
const L = o => ({ ...o });
export const TEMPLATES = [
  { id: 'minimal', name: 'Minimal', desc: '왼쪽 아래 차량명만 깔끔하게', layers: [L({ kind: 'var', text: '{모델명} {세부등급}', x: .3, y: .86, w: .52, size: 36, align: 'left', shadow: 10 }), L({ kind: 'var', text: '{연식} · {주행거리}', x: .3, y: .92, w: .52, size: 22, weight: 400, align: 'left', op: .9, shadow: 8 })] },
  { id: 'editorial', name: 'Editorial', desc: '잡지 표지처럼 명조 제목', layers: [L({ kind: 'var', text: '{모델명}', x: .3, y: .12, w: .52, size: 70, font: 'serif', weight: 600, italic: true, align: 'left', shadow: 12 }), L({ kind: 'box', x: .1, y: .2, w: .12, hh: .004, bg: '#FFFFFF', bgA: .9 }), L({ kind: 'var', text: '{세부등급}', x: .3, y: .25, w: .52, size: 22, font: 'en', weight: 400, ls: 24, align: 'left', shadow: 8 })] },
  { id: 'highlight', name: 'Highlight', desc: '노란 배지로 핵심 한 줄', layers: [L({ kind: 'badge', text: '추천 매물', x: .13, y: .1, size: 26, weight: 800, color: '#111316', bg: '#F5C451', bgA: 1, pad: 14, rad: 6 }), L({ kind: 'var', text: '{모델명} {세부등급}', x: .5, y: .9, size: 34, bg: '#111316', bgA: .72, pad: 16, rad: 4 })] },
  { id: 'campaign', name: 'Campaign', desc: '굵은 홍보 문구와 상담 안내', layers: [L({ kind: 'promo', text: 'TESLA SPECIAL', y: .13, size: 76, font: 'black', weight: 800, ls: 4, shadow: 16, g: 'a' }), L({ kind: 'var', text: '{모델명} · {연식}', y: .23, size: 28, weight: 600, shadow: 10, g: 'a' }), L({ kind: 'badge', text: '상담 문의 PARTNERS', y: .9, size: 24, weight: 600, bg: '#D5101F', bgA: 1, pad: 16, rad: 40 })] },
  { id: 'luxury', name: 'Luxury', desc: '금색 명조와 넓은 자간', layers: [L({ kind: 'box', x: .5, y: .82, w: .3, hh: .003, bg: '#D8B67A', bgA: .95 }), L({ kind: 'var', text: '{모델명}', y: .88, size: 40, font: 'serif', weight: 400, ls: 30, color: '#D8B67A', shadow: 10 }), L({ kind: 'mark', text: 'PARTNERS', y: .94, size: 16, font: 'en', weight: 400, ls: 60, color: '#F2F3F5', op: .8 })] },
  { id: 'technical', name: 'Technical', desc: '고정폭 글꼴로 제원 목록', layers: [L({ kind: 'var', text: 'MODEL   {모델명}\nTRIM    {세부등급}\nDRIVE   {구동방식}\nYEAR    {연식}\nMILEAGE {주행거리}', x: .2, y: .78, size: 20, font: 'mono', weight: 400, align: 'left', lh: 1.5, bg: '#111316', bgA: .7, pad: 16, rad: 4 })] },
  { id: 'sporty', name: 'Sporty', desc: '기울인 굵은 글자와 빨간 띠', layers: [L({ kind: 'box', x: .2, y: .9, w: .4, hh: .012, bg: '#D5101F', bgA: 1, rot: -4 }), L({ kind: 'var', text: '{모델명}', x: .26, y: .83, size: 66, font: 'black', weight: 800, italic: true, align: 'left', w: .5, rot: -4, shadow: 12 })] },
  { id: 'darkpremium', name: 'Dark Premium', desc: '아래를 어둡게 덮고 정보 정리', layers: [L({ kind: 'box', x: .5, y: .83, w: 1, hh: .34, bg: '#000000', bgA: .85, grad: true, rad: 0 }), L({ kind: 'var', text: '{모델명} {세부등급}', x: .32, y: .85, w: .56, size: 36, align: 'left' }), L({ kind: 'var', text: '{연식} · {주행거리} · {판매가격}', x: .32, y: .92, w: .56, size: 22, weight: 400, align: 'left', color: '#C9CDD3' }), L({ kind: 'mark', text: 'PARTNERS', x: .88, y: .07, size: 18, font: 'en', ls: 40, op: .7 })] },
  { id: 'cleaninfo', name: 'Clean Information', desc: '흰 카드에 차량 정보', layers: [L({ kind: 'var', text: '{모델명} {세부등급}\n{연식} · {주행거리}\n{판매가격}', x: .8, y: .84, size: 24, weight: 600, align: 'left', color: '#111316', lh: 1.45, bg: '#FFFFFF', bgA: .92, pad: 18, rad: 8 })] },
  { id: 'price', name: 'Price Highlight', desc: '판매 가격을 크게', layers: [L({ kind: 'var', text: '{모델명} {세부등급}', x: .8, y: .79, size: 24, shadow: 10 }), L({ kind: 'var', text: '{판매가격}', x: .8, y: .88, size: 48, weight: 800, bg: '#D5101F', bgA: 1, pad: 14, rad: 6 })] },
  { id: 'spec', name: 'Vehicle Specification', desc: '아래 띠에 연식·주행·구동·가격', layers: [L({ kind: 'box', x: .5, y: .935, w: 1, hh: .13, bg: '#111316', bgA: .78, rad: 0 }), L({ kind: 'var', text: '연식 {연식}', x: .14, y: .935, size: 22 }), L({ kind: 'var', text: '주행 {주행거리}', x: .38, y: .935, size: 22 }), L({ kind: 'var', text: '구동 {구동방식}', x: .62, y: .935, size: 22 }), L({ kind: 'var', text: '가격 {판매가격}', x: .86, y: .935, size: 22, color: '#F5C451' })] },
].map(t => ({ ...t, builtin: true }));
