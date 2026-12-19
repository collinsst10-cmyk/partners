// CONTENT STUDIO MOTION ENGINE 렌더러(v4.73 PHASE 06). 장면 하나를 프레임 단위로 그려(@napi-rs/canvas) FFmpeg로 H.264 MP4를 만든다.
// 모션 그래픽(글자·숫자·가격·그래프·제원·비교·CTA·브랜드)과 사진 움직임(확대·축소·패닝)을 같은 코드로 그린다. 한글·가격·숫자는 모두 코드로 합성.
// 실제 매물 사진은 잘라 맞추고 움직이기만 한다(색·형태·흠집을 바꾸는 필터 없음).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import fsp from 'node:fs/promises';

import * as C from './cinema.js';
const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
let K = null; // 지연 로드(다른 함수의 시작 속도를 늦추지 않게)
async function kit() {
  if (K) return K;
  const [{ createCanvas, loadImage, GlobalFonts, ImageData }, ff] = await Promise.all([import('@napi-rs/canvas'), import('ffmpeg-static')]);
  for (const w of ['Regular', 'SemiBold', 'ExtraBold']) GlobalFonts.registerFromPath(join(FONT_DIR, `Pretendard-${w}.otf`), 'Pretendard');
  K = { createCanvas, loadImage, ImageData, ffmpeg: ff.default };
  return K;
}
export const ffmpegPath = async () => (await kit()).ffmpeg;

// 플랫폼 안전 영역(가안): 9:16은 위 상태바·아래 설명·오른쪽 버튼을 피한다. 16:9는 가장자리 여백만
export const SAFE = { '9:16': { t: 250, b: 440, l: 64, r: 150 }, '16:9': { t: 70, b: 90, l: 110, r: 110 }, '1:1': { t: 60, b: 60, l: 60, r: 60 }, '4:5': { t: 70, b: 90, l: 70, r: 70 } };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const E = { out: t => 1 - (1 - t) ** 3, inOut: t => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), lin: t => t, back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2 };
const fmt = n => Math.round(n).toLocaleString('ko-KR');

// 한글 줄바꿈(글자 단위, 띄어쓰기 우선). 줄이 안전 폭을 넘으면 글자 크기를 줄인다 → 잘림 검사 결과도 돌려준다
export function wrap(ctx, text, font, size, maxW, maxLines, minSize = 28) {
  let s = size;
  for (; s >= minSize; s -= 4) {
    ctx.font = `${font} ${s}px Pretendard`;
    const lines = [], words = String(text || '').split(/\s+/).filter(Boolean); let cur = '';
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width <= maxW) { cur = t; continue; }
      if (cur) lines.push(cur);
      if (ctx.measureText(w).width <= maxW) { cur = w; continue; }
      cur = ''; for (const ch of w) { if (ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; } else cur += ch; }
    }
    if (cur) lines.push(cur);
    if (lines.length <= maxLines) return { lines, size: s, clipped: false };
  }
  ctx.font = `${font} ${minSize}px Pretendard`;
  return { lines: [String(text || '').slice(0, 40)], size: minSize, clipped: true };
}

// 장면 하나 렌더. sc = content-motion.js의 timeline 항목, out = mp4 경로. 반환: 품질 검사용 정보
export async function renderScene(sc, out, { bg = null, video = null, fps = 30 } = {}) {
  const k = await kit(), W = sc.w, H = sc.h, S = SAFE[sc.ratio] || SAFE['9:16'], P = sc.preset, n = Math.max(1, Math.round(sc.dur * fps));
  const c = k.createCanvas(W, H), x = c.getContext('2d'), u = W / 1080; // 1080 폭 기준 비율
  const img = bg ? await k.loadImage(bg) : null;
  const L = C.lookOf(sc.style, sc.look), grain = C.makeGrain(k.createCanvas), onPhoto = !!(img || video), listingPic = sc.bg?.src === 'listing'; // CINEMA ENGINE(v4.81): 색감 프로필·배경·마감
  const notes = []; let clipped = false;
  // 영상 배경(AI 영상·재사용 영상): FFmpeg로 W×H 원시 프레임을 받는다
  let vproc = null, vbuf = Buffer.alloc(0), vlast = null; const fsz = W * H * 4;
  if (video) {
    vproc = spawn(k.ffmpeg, ['-v', 'error', '-i', video, '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${fps}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
    vproc.stdout.on('data', d => { vbuf = Buffer.concat([vbuf, d]); });
  }
  const nextVideoFrame = async () => {
    for (let i = 0; i < 400 && vbuf.length < fsz && vproc.exitCode == null; i++) await new Promise(r => setTimeout(r, 5));
    if (vbuf.length >= fsz) { vlast = vbuf.subarray(0, fsz); vbuf = vbuf.subarray(fsz); }
    return vlast;
  };
  const enc = spawn(k.ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', 'pipe:0',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', out]);
  let err = ''; enc.stderr.on('data', d => { err += d; });
  const done = new Promise((res, rej) => enc.on('close', code => code === 0 ? res() : rej(new Error(`ffmpeg ${code} ${err.slice(0, 200)}`))));
  const write = b => new Promise(r => { if (!enc.stdin.write(b)) enc.stdin.once('drain', r); else r(); });

  // 정적 요소는 미리 줄바꿈(매 프레임 측정하지 않게)
  const tw = W - (S.l + S.r) * u;
  const headT = sc.head || (sc.kind === 'kinetic' && ((!bg && !video) || (sc.caps?.length && CAPS[sc.capStyle])) ? sc.sub : ''); // 그래픽 장면은 글을 가운데 큰 글자로(아래 작은 글자만 두지 않는다) // 음성 자막이 아래에 깔리면 화면 글자는 가운데 큰 글자로
  const info = !bg && !video && ['count', 'compare', 'chart', 'steps'].includes(sc.kind); // 그래픽 정보 장면: 글(sub)을 위쪽 제목으로 올리고 가운데를 그래픽으로 채운다
  const head = headT ? wrap(x, headT, '800', (sc.kind === 'kinetic' ? 112 : 72) * u, tw, sc.kind === 'kinetic' ? 4 : 3, 40 * u) : null;
  const title = info && sc.sub ? wrap(x, sc.sub, '700', 62 * u, tw, 2, 36 * u) : null;
  const sub = sc.sub && !title && headT !== sc.sub ? wrap(x, sc.sub, '600', 54 * u, tw, 3, 30 * u) : null;
  for (const w of [head, sub, title]) if (w?.clipped) clipped = true;
  // 자막(v4.74): 실제 음성 타이밍 조각. 있으면 고정 자막(sub) 대신 시간에 맞춰 그린다
  const capS = CAPS[sc.capStyle] || null, caps = capS ? (sc.caps || []).map(c => ({ ...c, L: capLayout(x, c, capS, tw, u) })) : [];
  for (const c of caps) if (c.L.clipped) clipped = true;
  const lead = sc.lead || 0;

  for (let f = 0; f < n; f++) {
    const t = f / fps, p = n > 1 ? f / (n - 1) : 1;
    // 1 배경
    if (video) { const fr = await nextVideoFrame(); if (fr) x.putImageData(new k.ImageData(new Uint8ClampedArray(fr.buffer, fr.byteOffset, fr.length), W, H), 0, 0); else { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); } }
    else if (img) drawPhoto(x, img, W, H, sc.move, P.words ? 1 - (1 - p) ** 4 : E.inOut(p), P); // 빠른 스타일은 치고 들어가 멈추고, 나머지는 부드럽게
    else C.drawBg(x, W, H, L, t, sc.i || 0, { low: info });
    if (img && !listingPic) C.gradePhoto(x, W, H, L); // 실제 매물 사진은 색을 건드리지 않는다
    // 2 읽기용 그림자(아래쪽)
    if (img || video) { const g = x.createLinearGradient(0, H * .45, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${P.shade})`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    if (!listingPic) C.finish(x, W, H, L, t, grain, { photo: onPhoto }); // 매물 사진은 비네트·그레인 없이 원본 그대로
    C.progress(x, W, u, S, L, sc.i || 0, sc.n || 0, p, onPhoto);
    // 3 장면 종류별 연출
    const a = k2 => clamp((t - k2) / P.inSec);
    // 그래픽 장면은 글자가 다 나온 뒤에도 화면이 멈춰 보이지 않게 아주 천천히 다가간다(v4.92, 3%)
    const drift = !onPhoto && sc.kind !== 'cta'; if (drift) { const z = 1 + .03 * clamp(t / Math.max(1, sc.dur)); x.save(); x.translate(W / 2, H * .45); x.scale(z, z); x.translate(-W / 2, -H * .45); }
    if (sc.brand === 'intro' && t < 1.6) brandMark(x, W, S.t * u - 40 * u, u, clamp(t / .5) * clamp((1.6 - t) / .4));
    if (sc.kind === 'count' && sc.num) C.stat(x, { W, H, u, L, n: sc.num, p: E.out(clamp(t / Math.min(1.4, sc.dur * .6))), onPhoto });
    if (sc.kind === 'price' && sc.price) price(x, W, H, S, u, sc.price, t, P);
    if (sc.kind === 'chart' && sc.data?.length) C.bars(x, { W, H, u, S, L, data: sc.data, p: clamp((t - .2) / 1.4), onPhoto });
    if (sc.kind === 'specs' && sc.facts?.length) specs(x, W, H, S, u, sc.facts, t, P);
    if (sc.kind === 'compare' && sc.cmp) C.versus(x, { W, H, u, S, L, cm: sc.cmp, p: clamp((t - .15) / 1.1), onPhoto });
    if (sc.kind === 'steps' && sc.steps?.length) C.steps(x, { W, H, u, S, L, items: sc.steps, p: clamp(t / Math.max(1, sc.dur - .6)), onPhoto });
    if (sc.kind === 'cta') { if (onPhoto) cta(x, W, H, S, u, sc.cta, t, P); else C.outro(x, { W, H, u, S, L, text: sc.cta, t }); }
    if (title) C.hero(x, title, { W, u, S, L, t: t - .05, inSec: .45, where: L.type, y0: H * .2, weight: '700' });
    // 4 제목·자막(안전 영역 안)
    if (head) {
      const below = caps.length ? 200 * u : sub ? sub.lines.length * sub.size * 1.35 + 24 * u : 0, lh = head.size * 1.2, center = sc.kind === 'kinetic';
      const where = center && !onPhoto ? L.type : center ? 'center' : 'left';
      const y0 = center ? H * (where === 'left' ? .43 : .45) - (head.lines.length * lh) / 2 + head.size * .8 : H - S.b * u - below - (head.lines.length - 1) * lh;
      C.hero(x, head, { W, u, S, L, t: t - .05, inSec: Math.max(.3, Math.min(.6, P.inSec)), where, y0, onPhoto, stagger: P.words ? .07 : .11, tail: center });
    }
    if (caps.length) { const c = caps.find(z => t - lead >= z.s && t - lead < z.e); if (c) drawCap(x, c, capS, S, u, W, H, t - lead - c.s, P); }
    else if (sub && sc.capStyle !== 'none') lines(x, sub, S, u, W, H, 'sub', a(.25), P, '600', 0);
    if (sc.tag) { x.font = `600 ${24 * u}px Pretendard`; x.fillStyle = 'rgba(255,255,255,.75)'; x.textAlign = 'left'; x.fillText(sc.tag, S.l * u, S.t * u); }
    else if (sc.kicker) C.kicker(x, sc.kicker, { W, u, S, L, t, where: onPhoto ? 'left' : L.type, y: S.t * u + 6 * u, onPhoto });
    if (drift) x.restore();
    await write(c.data());
  }
  if (vproc) vproc.kill('SIGKILL');
  enc.stdin.end(); await done;
  return { frames: n, clipped, notes };
}

// 자막 스타일 7종: 크기·굵기·줄 수·강조(숫자·핵심어 색)·배경 띠·등장 방식
export const CAPS = {
  STANDARD: { size: 62, weight: '600', lines: 2, em: false, pop: 0 },
  DOCUMENTARY: { size: 56, weight: '400', lines: 2, em: false, pop: 0, fade: 0.25 },
  NEWS: { size: 58, weight: '600', lines: 2, em: true, pop: 0, bar: true },
  KEYWORD: { size: 64, weight: '600', lines: 2, em: true, pop: 0 },
  NUMBER: { size: 64, weight: '600', lines: 2, em: true, pop: 0, emScale: 1.18 },
  KINETIC: { size: 70, weight: '800', lines: 2, em: true, pop: 0.16, center: true },
  VIRAL: { size: 80, weight: '800', lines: 2, em: true, pop: 0.12, center: true, stroke: true },
};
// 낱말 단위 배치(강조 낱말만 색을 다르게). 안전 폭을 넘으면 글자를 줄이고, 그래도 넘치면 clipped
function capLayout(x, c, st, maxW, u) {
  const em = w => (c.em || []).some(e => w.replace(/[.,!?]/g, '').includes(e.replace(/\s/g, '')) || e.replace(/\s/g, '').includes(w.replace(/[.,!?]/g, '')) && /\d/.test(w));
  for (let size = st.size * u; size >= 30 * u; size -= 4 * u) {
    x.font = `${st.weight} ${size}px Pretendard`; const sp = x.measureText(' ').width, rows = [[]]; let w = 0, over = false;
    for (const word of String(c.t).split(/\s+/).filter(Boolean)) {
      const e = st.em && em(word), ww = x.measureText(word).width * (e && st.emScale ? st.emScale : 1);
      if (ww > maxW) over = true;
      if (w && w + sp + ww > maxW) { rows.push([]); w = 0; }
      rows[rows.length - 1].push({ t: word, w: ww, em: e, x: w ? w + sp : 0 }); w = (w ? w + sp : 0) + ww; rows[rows.length - 1].w = w;
    }
    if (rows.length <= st.lines && !over) return { rows, size, clipped: false };
  }
  x.font = `${st.weight} ${30 * u}px Pretendard`; return { rows: [Object.assign([{ t: String(c.t).slice(0, 24), w: x.measureText(String(c.t).slice(0, 24)).width, x: 0 }], { w: x.measureText(String(c.t).slice(0, 24)).width })], size: 30 * u, clipped: true };
}
function drawCap(x, c, st, S, u, W, H, tt, P) {
  const L = c.L, lh = L.size * 1.3, n = L.rows.length, yB = H - S.b * u, a = st.fade ? clamp(tt / st.fade) * clamp((c.e - c.s - tt) / st.fade) : clamp(tt / 0.08);
  const sc = st.pop ? 1 + 0.12 * (1 - E.out(clamp(tt / st.pop))) : 1;
  x.save(); x.globalAlpha = a; x.textAlign = 'left';
  if (st.bar) { const h = n * lh + 36 * u; x.fillStyle = 'rgba(0,0,0,.72)'; x.fillRect(0, yB - h + 20 * u, W, h); x.fillStyle = P.accent; x.fillRect(0, yB - h + 20 * u, 10 * u, h); }
  L.rows.forEach((row, i) => {
    const x0 = st.center ? (W - row.w) / 2 : S.l * u, y = yB - (n - 1 - i) * lh;
    for (const w of row) {
      const size = L.size * (w.em && st.emScale ? st.emScale : 1); x.font = `${st.weight} ${size}px Pretendard`;
      x.save(); if (sc !== 1) { x.translate(W / 2, y); x.scale(sc, sc); x.translate(-W / 2, -y); }
      if (st.stroke) { x.lineWidth = 10 * u; x.strokeStyle = '#000'; x.lineJoin = 'round'; x.strokeText(w.t, x0 + w.x, y); } else { x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 16 * u; }
      x.fillStyle = w.em ? P.accent === '#FFFFFF' ? '#FFE27A' : P.accent : '#fff'; x.fillText(w.t, x0 + w.x, y); x.restore();
    }
  });
  x.restore();
}

function cover(iw, ih, W, H) { const s = Math.max(W / iw, H / ih); return { w: iw * s, h: ih * s }; }
// 사진 움직임: 원본 비율 유지, 확대 최대 1.12배. 색·모양을 바꾸지 않는다
function drawPhoto(x, img, W, H, move = 'in', p, P) {
  // 카메라(C04): 다가감·물러남·옆으로·위아래. 원본 비율 유지, 확대 최대 1.12배. 평면 사진의 이동·확대일 뿐 입체 카메라가 아니다
  const b = cover(img.width, img.height, W, H), z1 = 1 + P.zoom, pan = move === 'left' || move === 'right', tilt = move === 'up' || move === 'down';
  const z = move === 'in' ? 1 + P.zoom * p : move === 'out' ? z1 - P.zoom * p : z1, w = b.w * z, h = b.h * z, d = move === 'left' || move === 'up' ? 1 - 2 * p : 2 * p - 1;
  const dx = pan ? d * Math.min((w - W) / 2, W * .16) : 0, dy = tilt ? d * Math.min((h - H) / 2, H * .05) : 0;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  x.drawImage(img, (W - w) / 2 + dx, (H - h) / 2 + dy, w, h);
}
function drawGraphicBg(x, W, H, P, t) {
  const g = x.createLinearGradient(0, 0, W * .4, H); P.bg.forEach((c, i) => g.addColorStop(i / (P.bg.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // 아주 느리게 움직이는 빛(절제된 배경 움직임)
  const r = x.createRadialGradient(W * (.3 + .1 * Math.sin(t * .4)), H * .35, 0, W * .3, H * .35, W * .9); r.addColorStop(0, 'rgba(255,255,255,.07)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H);
}
function lines(x, w, S, u, W, H, where, a, P, weight, below, words) {
  const lh = w.size * 1.28; let y;
  if (where === 'center') y = H / 2 - (w.lines.length * lh) / 2 + w.size * .8;
  else if (where === 'sub') y = H - S.b * u - (w.lines.length - 1) * lh;
  else y = H - S.b * u - below - (w.lines.length - 1) * lh;
  x.font = `${weight} ${w.size}px Pretendard`; x.textAlign = where === 'center' ? 'center' : 'left';
  const X = where === 'center' ? W / 2 : S.l * u;
  w.lines.forEach((l, i) => {
    const ai = words ? clamp(a * (w.lines.length + 1) - i) : a;
    x.globalAlpha = E.out(ai); x.fillStyle = where === 'sub' ? 'rgba(255,255,255,.9)' : '#fff';
    x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 18 * u;
    x.fillText(l, X, y + i * lh + (1 - E.out(ai)) * P.rise * u);
  });
  x.globalAlpha = 1; x.shadowBlur = 0;
}
function brandMark(x, W, y, u, a) { x.globalAlpha = a; x.font = `800 ${30 * u}px Pretendard`; x.textAlign = 'center'; x.fillStyle = '#fff'; x.letterSpacing = `${10 * u}px`; x.fillText('PARTNERS', W / 2, y); x.letterSpacing = '0px'; x.globalAlpha = 1; }
function count(x, W, H, S, u, n, p, P) {
  const v = n.from + (n.to - n.from) * p, txt = `${n.pre || ''}${Number.isInteger(n.to) ? fmt(v) : v.toFixed(1)}${n.suf || ''}`;
  x.font = `800 ${200 * u}px Pretendard`; x.textAlign = 'center'; x.fillStyle = P.accent; x.fillText(txt, W / 2, H * .42);
}
function price(x, W, H, S, u, pr, t, P) {
  const y = S.t * u + 150 * u, a = E.out(clamp(t / .6)), b = E.back(clamp((t - .7) / .6));
  x.textAlign = 'right'; const X = W - S.r * u;
  x.globalAlpha = a * (1 - .45 * clamp((t - .7) / .4)); x.font = `600 ${44 * u}px Pretendard`; x.fillStyle = '#fff';
  const was = `${fmt(pr.was)}만원`; x.fillText(was, X, y); const ww = x.measureText(was).width;
  x.fillRect(X - ww * clamp((t - .5) / .4), y - 15 * u, ww * clamp((t - .5) / .4), 4 * u);
  x.globalAlpha = clamp(b); x.font = `800 ${96 * u}px Pretendard`; x.fillStyle = P.accent;
  x.save(); x.translate(X, y + 110 * u); x.scale(.9 + .1 * b, .9 + .1 * b); x.fillText(`${fmt(pr.now)}만원`, 0, 0); x.restore();
  x.globalAlpha = 1;
}
function chart(x, W, H, S, u, data, p, P) {
  const L = S.l * u, R = W - S.r * u, T = H * .28, B = H * .58, max = Math.max(...data.map(d => +d.v || 0)) || 1, bw = (R - L) / data.length;
  data.forEach((d, i) => {
    const h = (B - T) * ((+d.v || 0) / max) * clamp(p * 1.3 - i * .08);
    x.fillStyle = i === data.length - 1 ? P.accent : 'rgba(255,255,255,.35)'; x.fillRect(L + i * bw + bw * .18, B - h, bw * .64, h);
    x.font = `600 ${26 * u}px Pretendard`; x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.8)'; x.fillText(String(d.l).slice(0, 8), L + i * bw + bw / 2, B + 40 * u);
    if (p > .9) { x.font = `800 ${30 * u}px Pretendard`; x.fillStyle = '#fff'; x.fillText(String(d.t ?? d.v), L + i * bw + bw / 2, B - h - 16 * u); }
  });
}
function specs(x, W, H, S, u, facts, t, P) {
  const L = S.l * u, y0 = S.t * u + 120 * u, lh = 86 * u;
  facts.slice(0, 5).forEach((f, i) => {
    const a = E.out(clamp((t - .2 - i * .18) / .5)); x.globalAlpha = a;
    x.fillStyle = 'rgba(0,0,0,.42)'; x.fillRect(L - 18 * u + (1 - a) * -40 * u, y0 + i * lh - 54 * u, W - (S.l + S.r) * u + 36 * u, 70 * u);
    x.fillStyle = P.accent; x.fillRect(L - 18 * u, y0 + i * lh - 54 * u, 6 * u, 70 * u);
    x.font = `600 ${38 * u}px Pretendard`; x.textAlign = 'left'; x.fillStyle = '#fff'; x.fillText(f, L + 6 * u, y0 + i * lh - 6 * u);
  });
  x.globalAlpha = 1;
}
function compare(x, W, H, S, u, cm, p, P) {
  const cx = [W * .3, W * .7];
  cm.forEach((s, i) => {
    x.globalAlpha = clamp(p * 1.4 - i * .3); x.textAlign = 'center';
    x.font = `600 ${34 * u}px Pretendard`; x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText(s.l, cx[i], H * .3);
    x.font = `800 ${110 * u}px Pretendard`; x.fillStyle = i ? P.accent : '#fff'; x.fillText(s.v, cx[i], H * .3 + 130 * u);
  });
  x.globalAlpha = clamp(p); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(W / 2 - 1 * u, H * .25, 2 * u, 200 * u); x.globalAlpha = 1;
}
function cta(x, W, H, S, u, text, t, P) {
  const a = E.out(clamp((t - .3) / .6)), y = H * .38;
  brandMark(x, W, y - 120 * u, u, a);
  if (!text) return;
  x.font = `700 ${40 * u}px Pretendard`; const w = Math.min(x.measureText(text).width + 90 * u, W - (S.l + S.r) * u), h = 92 * u;
  x.globalAlpha = a; x.fillStyle = '#fff'; const X = (W - w) / 2, Y = y - h / 2 + (1 - a) * 30 * u;
  x.beginPath(); x.roundRect(X, Y, w, h, h / 2); x.fill();
  x.fillStyle = '#111'; x.textAlign = 'center'; x.fillText(text.slice(0, 22), W / 2, Y + h / 2 + 14 * u);
  x.globalAlpha = 1;
}

// 장면들을 전환 효과로 잇는다(xfade). 각 장면 파일은 '길이 + 전환' 만큼 렌더되어 있어 전체 길이는 스토리보드 합계와 같다
// 장면 잇기(v4.86): 예전에는 모든 장면을 한 번의 ffmpeg에 넣어 xfade로 이었는데, 뒤 장면 프레임이 메모리에 쌓여 11장면에서 2GB를 넘었다.
// 이제 '몸통'과 '전환 구간'을 조각으로 따로 인코딩(입력 최대 2개)한 뒤 다시 인코딩하지 않고 붙인다. 메모리는 장면 수와 무관하다
export async function concat(files, durs, trans, out, { fps = 30 } = {}) {
  const k = await kit(), T = trans.sec, n = files.length;
  if (n === 1) { await run(k.ffmpeg, ['-v', 'error', '-y', '-i', files[0], '-c', 'copy', '-movflags', '+faststart', out]); return; }
  const enc = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(fps)]; // 조각은 mp4(같은 인코더 설정). 이 ffmpeg 빌드는 ts 조각을 mp4로 복사할 때 죽는다
  const parts = [], seg = i => `${out}.p${String(i).padStart(3, '0')}.mp4`, cut = (a, b) => `trim=start_frame=${a}${b == null ? '' : `:end_frame=${b}`},setpts=PTS-STARTPTS,fps=${fps}`;
  // 프레임 단위로 자른다(반올림 오차가 쌓여 음성과 어긋나지 않게). B[i] = i번 장면이 시작하는 전체 프레임
  const Tf = Math.max(1, Math.round(T * fps)), B = [0]; for (let i = 0; i < n; i++) B.push(Math.round(durs.slice(0, i + 1).reduce((a, b) => a + b, 0) * fps));
  try {
    for (let i = 0; i < n; i++) {
      const a = i === 0 ? 0 : Tf, d = B[i + 1] - B[i], last = i === n - 1; // 몸통: 앞 전환이 끝난 뒤부터 다음 전환이 시작하기 전까지(마지막 장면은 끝까지)
      if (last || d > a) { const body = seg(parts.length); await run(k.ffmpeg, ['-v', 'error', '-y', '-i', files[i], '-vf', cut(a, last ? null : d), ...enc, body]); parts.push(body); }
      if (!last) { // 전환: 이 장면의 마지막 Tf프레임과 다음 장면의 첫 Tf프레임을 겹친다
        const tr = seg(parts.length), s0 = Math.max(a, d);
        await run(k.ffmpeg, ['-v', 'error', '-y', '-i', files[i], '-i', files[i + 1], '-filter_complex', `[0:v]${cut(s0, s0 + Tf)}[a];[1:v]${cut(0, Tf)}[b];[a][b]xfade=transition=${trans.kind[(i + 1) % trans.kind.length]}:duration=${(Tf / fps).toFixed(4)}:offset=0[v]`, '-map', '[v]', '-frames:v', String(Tf), ...enc, tr]);
        parts.push(tr);
      }
    }
    const list = `${out}.list.txt`; await fsp.writeFile(list, parts.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
    parts.push(list);
    await run(k.ffmpeg, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]);
  } finally { await Promise.all(parts.map(f => fsp.unlink(f).catch(() => {}))); }
}
// 자동 품질 검사: 재생(전체 디코드)·해상도·프레임·길이·빈 화면. 영상 품질·사실성은 대표 검토로 남긴다
export async function probe(file) {
  const k = await kit(); let info = '';
  await run(k.ffmpeg, ['-hide_banner', '-i', file, '-vf', 'blackdetect=d=0.8:pix_th=0.06', '-f', 'null', '-'], s => { info += s; }).catch(e => { info += `\nERR ${e.message}`; });
  const inp = info.split(/Output #0/)[0];
  const m = inp.match(/Stream #0:0.*Video: (\w+).*?, (\w+)\(.*?, (\d+)x(\d+).*?, ([\d.]+) fps/s) || inp.match(/Video: (\w+).*?(yuv\w+).*?(\d{3,4})x(\d{3,4}).*?([\d.]+) fps/s);
  const d = info.match(/Duration: (\d+):(\d+):([\d.]+)/), black = [...info.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map(z => [+z[1], +z[2]]);
  const au = inp.match(/Audio: (\w+)[^\n]*?(\d+) Hz/);
  return { ok: !/ERR|Invalid data|corrupt/i.test(info) && !!m, acodec: au?.[1] || null, arate: +au?.[2] || 0, codec: m?.[1], pix: m?.[2], w: +m?.[3] || 0, h: +m?.[4] || 0, fps: +m?.[5] || 0, dur: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0, black };
}
// 미리보기 썸네일(JPEG 1장)
export async function thumb(file, out, at = 0.5) { const k = await kit(); await run(k.ffmpeg, ['-v', 'error', '-y', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out]); }
function run(bin, args, onErr) {
  return new Promise((res, rej) => { const p = spawn(bin, args); let e = ''; p.stderr.on('data', d => { e += d; onErr?.(String(d)); }); p.on("close", (c, sig) => c === 0 ? res() : rej(new Error(`ffmpeg ${c ?? sig} ${e.slice(-300)} :: ${args.slice(-14).join(" ").slice(0, 300)}`))); });
}

/* ---------- 오디오(v4.74) ---------- */
// 음성 파일 길이(초). 재생할 수 없으면 0
export async function audioDur(file) { const k = await kit(); let info = ''; await run(k.ffmpeg, ['-hide_banner', '-i', file, '-f', 'null', '-'], s => { info += s; }).catch(() => {}); const m = [...info.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop(); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; }
// 끝의 불필요한 무음만 자른다(앞은 그대로 → 음성 타이밍 표시가 그대로 맞는다). 48kHz 모노 WAV로 통일
export async function trimVoice(src, out) { const k = await kit(); await run(k.ffmpeg, ['-v', 'error', '-y', '-i', src, '-af', 'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse', '-ar', '48000', '-ac', '1', out]); }
// PARTNERS 자체 효과음(코드로 합성 → 저작권 문제 없음). 절제된 짧은 소리 4종
const SFX = {
  whoosh: 'anoisesrc=d=0.45:c=pink:a=0.6,highpass=f=500,lowpass=f=5000,afade=t=in:d=0.28,afade=t=out:st=0.28:d=0.17',
  tick: 'sine=f=1600:d=0.06,afade=t=out:st=0.01:d=0.05',
  pop: 'sine=f=480:d=0.14,afade=t=out:st=0.02:d=0.12',
  impact: 'sine=f=62:d=0.7,afade=t=out:st=0.04:d=0.66',
};
export const SFX_KINDS = Object.keys(SFX);
// PARTNERS 자체 배경음(코드로 합성 → 저작권 문제 없음). 등록 음원이 없을 때 고를 수 있는 낮은 화음. 음악이 아니라 '분위기 소리'다
const CH = { minor: [110, 164.81, 220, 261.63], major: [130.81, 196, 261.63, 329.63], open: [98, 146.83, 196, 293.66] };
const BEDS = { ambient: ['open', 0], calm: ['major', 0], warm: ['major', 0], lofi: ['minor', 0], news: ['open', 2], light: ['major', 2], beat: ['minor', 2], fun: ['major', 2] };
export const BED_MOODS = Object.keys(BEDS);
export async function bed(mood, dur, out) {
  const k = await kit(), [ch, bps] = BEDS[mood] || BEDS.ambient, f = CH[ch], D = (dur + 0.5).toFixed(2);
  const tone = f.map((hz, i) => `${[0.2, 0.13, 0.1, 0.06][i]}*sin(2*PI*${hz}*t)*(0.62+0.38*sin(2*PI*${[0.05, 0.11, 0.07, 0.09][i]}*t+${i}))`).join('+');
  const pulse = bps ? `+0.16*sin(2*PI*${f[0] / 2}*t)*exp(-7*mod(t\\,${(1 / bps).toFixed(3)}))` : '';
  await run(k.ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc=${tone}${pulse}:s=48000:d=${D},lowpass=f=1600,aecho=0.8:0.6:140|260:0.3|0.2`, '-ar', '48000', '-ac', '2', out]);
}
export async function sfx(kind, out) { const k = await kit(); if (!SFX[kind]) throw new Error('sfx'); await run(k.ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', SFX[kind], '-ar', '48000', '-ac', '2', out]); }
// 최종 믹스: 내레이션(장면 시작 + 앞 여유) + 효과음 + 배경음악(반복·페이드·내레이션에 맞춰 자동으로 줄임) → 음량 정규화·피크 제한 → AAC. 영상은 다시 인코딩하지 않는다
export async function mix({ video, out, dur, narr = [], fx = [], music = null, lufs = -14, peak = -1.5 }) {
  const k = await kit(), args = ['-v', 'error', '-y', '-i', video], f = [], D = dur.toFixed(3); let n = 1; const voice = [], extra = [];
  for (const a of narr) { args.push('-i', a.file); f.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(a.at * 1000)}:all=1,volume=${a.vol ?? 1}[n${n}]`); voice.push(`[n${n}]`); n++; }
  for (const a of fx) { args.push('-i', a.file); f.push(`[${n}:a]adelay=${Math.round(a.at * 1000)}:all=1,volume=${a.vol ?? 0.4}[x${n}]`); extra.push(`[x${n}]`); n++; }
  f.push(`anullsrc=r=48000:cl=stereo,atrim=0:${D}[base]`);
  f.push(voice.length ? `[base]${voice.join('')}amix=inputs=${voice.length + 1}:normalize=0:duration=first,asplit=2[vo][key]` : '[base]asplit=2[vo][key]');
  if (music) {
    args.push('-stream_loop', '-1', '-i', music.file);
    f.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${D},afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, dur - 1.6).toFixed(2)}:d=1.6,volume=${music.vol ?? 0.2}[mu]`);
    f.push(voice.length ? '[mu][key]sidechaincompress=threshold=0.02:ratio=10:attack=25:release=450[bed]' : '[mu]anull[bed];[key]anullsink'); extra.push('[bed]'); n++;
  } else f.push('[key]anullsink');
  f.push(`[vo]${extra.join('')}amix=inputs=${extra.length + 1}:normalize=0:duration=first,loudnorm=I=${voice.length || music ? lufs : -24}:TP=${peak}:LRA=11,alimiter=limit=0.8:level=false,aresample=48000,atrim=0:${D}[a]`);
  args.push('-filter_complex', f.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', D, '-movflags', '+faststart', out);
  await run(k.ffmpeg, args);
}
// 오디오 품질 수치: 최대·평균 음량(dB), 1.5초 넘는 무음 구간
export async function audioStats(file) {
  const k = await kit(); let info = '';
  await run(k.ffmpeg, ['-hide_banner', '-i', file, '-vn', '-af', 'volumedetect,silencedetect=noise=-50dB:d=1.5', '-f', 'null', '-'], s => { info += s; }).catch(() => {});
  const g = re => { const m = info.match(re); return m ? +m[1] : null; };
  return { max: g(/max_volume: (-?[\d.]+) dB/), mean: g(/mean_volume: (-?[\d.]+) dB/), silent: [...info.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map(z => [+z[1], +z[2]]) };
}
