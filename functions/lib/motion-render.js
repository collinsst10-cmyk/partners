// CONTENT STUDIO MOTION ENGINE 렌더러(v4.73 PHASE 06). 장면 하나를 프레임 단위로 그려(@napi-rs/canvas) FFmpeg로 H.264 MP4를 만든다.
// 모션 그래픽(글자·숫자·가격·그래프·제원·비교·CTA·브랜드)과 사진 움직임(확대·축소·패닝)을 같은 코드로 그린다. 한글·가격·숫자는 모두 코드로 합성.
// 실제 매물 사진은 잘라 맞추고 움직이기만 한다(색·형태·흠집을 바꾸는 필터 없음).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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
  const head = sc.head ? wrap(x, sc.head, '800', (sc.kind === 'kinetic' ? 92 : 72) * u, tw, sc.kind === 'kinetic' ? 4 : 3, 40 * u) : null;
  const sub = sc.sub ? wrap(x, sc.sub, '600', 54 * u, tw, 3, 30 * u) : null;
  for (const w of [head, sub]) if (w?.clipped) clipped = true;

  for (let f = 0; f < n; f++) {
    const t = f / fps, p = n > 1 ? f / (n - 1) : 1;
    // 1 배경
    if (video) { const fr = await nextVideoFrame(); if (fr) x.putImageData(new k.ImageData(new Uint8ClampedArray(fr.buffer, fr.byteOffset, fr.length), W, H), 0, 0); else { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); } }
    else if (img) drawPhoto(x, img, W, H, sc.move, E.inOut(p), P);
    else drawGraphicBg(x, W, H, P, t);
    // 2 읽기용 그림자(아래쪽)
    if (img || video) { const g = x.createLinearGradient(0, H * .45, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${P.shade})`); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    // 3 장면 종류별 연출
    const a = k2 => clamp((t - k2) / P.inSec);
    if (sc.brand === 'intro' && t < 1.6) brandMark(x, W, S.t * u - 40 * u, u, clamp(t / .5) * clamp((1.6 - t) / .4));
    if (sc.kind === 'count' && sc.num) count(x, W, H, S, u, sc.num, E.out(clamp(t / Math.min(1.4, sc.dur * .6))), P);
    if (sc.kind === 'price' && sc.price) price(x, W, H, S, u, sc.price, t, P);
    if (sc.kind === 'chart' && sc.data?.length) chart(x, W, H, S, u, sc.data, E.out(clamp(t / 1.2)), P);
    if (sc.kind === 'specs' && sc.facts?.length) specs(x, W, H, S, u, sc.facts, t, P);
    if (sc.kind === 'compare' && sc.cmp) compare(x, W, H, S, u, sc.cmp, E.out(clamp(t / 1)), P);
    if (sc.kind === 'cta') cta(x, W, H, S, u, sc.cta, t, P);
    // 4 제목·자막(안전 영역 안)
    if (head) lines(x, head, S, u, W, H, sc.kind === 'kinetic' ? 'center' : 'bottom', a(.05), P, '800', sub ? sub.lines.length * sub.size * 1.35 + 24 * u : 0, sc.kind === 'kinetic' && P.words);
    if (sub) lines(x, sub, S, u, W, H, 'sub', a(.25), P, '600', 0);
    if (sc.tag) { x.font = `600 ${24 * u}px Pretendard`; x.fillStyle = 'rgba(255,255,255,.75)'; x.textAlign = 'left'; x.fillText(sc.tag, S.l * u, S.t * u); }
    // 5 끝부분 살짝 어둡게(다음 장면과 이어지게)
    await write(c.data());
  }
  if (vproc) vproc.kill('SIGKILL');
  enc.stdin.end(); await done;
  return { frames: n, clipped, notes };
}

function cover(iw, ih, W, H) { const s = Math.max(W / iw, H / ih); return { w: iw * s, h: ih * s }; }
// 사진 움직임: 원본 비율 유지, 확대 최대 1.12배. 색·모양을 바꾸지 않는다
function drawPhoto(x, img, W, H, move = 'in', p, P) {
  const b = cover(img.width, img.height, W, H), z0 = 1, z1 = 1 + P.zoom;
  let z = z1, dx = 0;
  if (move === 'in') z = z0 + (z1 - z0) * p; else if (move === 'out') z = z1 - (z1 - z0) * p;
  else { z = z1; const room = (b.w * z - W) / 2; dx = (move === 'left' ? 1 - 2 * p : 2 * p - 1) * Math.min(room, W * .06); }
  const w = b.w * z, h = b.h * z;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  x.drawImage(img, (W - w) / 2 + dx, (H - h) / 2, w, h);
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
export async function concat(files, durs, trans, out, { fps = 30 } = {}) {
  const k = await kit(); const T = trans.sec;
  const args = ['-v', 'error', '-y']; files.forEach(f => args.push('-i', f));
  let fl = '', prev = '[0:v]', off = 0;
  for (let i = 1; i < files.length; i++) { off += durs[i - 1]; const o = `[v${i}]`; fl += `${prev}[${i}:v]xfade=transition=${trans.kind[i % trans.kind.length]}:duration=${T}:offset=${off.toFixed(3)}${o};`; prev = o; }
  if (files.length === 1) args.push('-c', 'copy', '-movflags', '+faststart', out);
  else args.push('-filter_complex', fl.replace(/;$/, ''), '-map', prev, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', out);
  await run(k.ffmpeg, args);
}
// 자동 품질 검사: 재생(전체 디코드)·해상도·프레임·길이·빈 화면. 영상 품질·사실성은 대표 검토로 남긴다
export async function probe(file) {
  const k = await kit(); let info = '';
  await run(k.ffmpeg, ['-hide_banner', '-i', file, '-vf', 'blackdetect=d=0.8:pix_th=0.06', '-f', 'null', '-'], s => { info += s; }).catch(e => { info += `\nERR ${e.message}`; });
  const inp = info.split(/Output #0/)[0];
  const m = inp.match(/Stream #0:0.*Video: (\w+).*?, (\w+)\(.*?, (\d+)x(\d+).*?, ([\d.]+) fps/s) || inp.match(/Video: (\w+).*?(yuv\w+).*?(\d{3,4})x(\d{3,4}).*?([\d.]+) fps/s);
  const d = info.match(/Duration: (\d+):(\d+):([\d.]+)/), black = [...info.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map(z => [+z[1], +z[2]]);
  return { ok: !/ERR|Invalid data|corrupt/i.test(info) && !!m, codec: m?.[1], pix: m?.[2], w: +m?.[3] || 0, h: +m?.[4] || 0, fps: +m?.[5] || 0, dur: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0, black };
}
// 미리보기 썸네일(JPEG 1장)
export async function thumb(file, out, at = 0.5) { const k = await kit(); await run(k.ffmpeg, ['-v', 'error', '-y', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out]); }
function run(bin, args, onErr) {
  return new Promise((res, rej) => { const p = spawn(bin, args); let e = ''; p.stderr.on('data', d => { e += d; onErr?.(String(d)); }); p.on('close', c => c === 0 ? res() : rej(new Error(`ffmpeg ${c} ${e.slice(-300)}`))); });
}
