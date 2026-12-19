// 촬영 영상 AI 편집(v4.99) FFmpeg 작업. 화면은 잘라 붙이고 크기만 맞춘다(색·형태 필터 없음). HDR 촬영본만 일반 색 범위로 옮긴다(안 하면 색이 바래 보임).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import fsp from 'node:fs/promises';

const FONT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
let FF = null;
const bin = async () => FF ||= (await import('ffmpeg-static')).default;
function run(args, onErr) {
  return bin().then(b => new Promise((res, rej) => { const p = spawn(b, args); let e = ''; p.stderr.on('data', d => { e = (e + d).slice(-4000); onErr?.(String(d)); }); p.on('close', (c, sig) => c === 0 ? res() : rej(new Error(`ffmpeg ${c ?? sig} ${e.slice(-300)}`))); }));
}
const esc = p => p.replace(/\\/g, '/').replace(/([:'\[\],;])/g, '\\$1');

// 원본 정보: 휴대폰 세로 촬영은 회전 정보(displaymatrix)가 있어 보이는 방향으로 가로·세로를 바꾼다
export async function probe(file) {
  let info = ''; await run(['-hide_banner', '-i', file], s => { info += s; }).catch(() => {});
  const inp = info.split(/Output #0/)[0], v = inp.match(/Stream #0:\d+[^\n]*Video: (\w+)[^\n]*?(\d{3,5})x(\d{3,5})[^\n]*/), d = inp.match(/Duration: (\d+):(\d+):([\d.]+)/), au = inp.match(/Audio: (\w+)/);
  if (!v || !d) return { ok: false };
  const rot = /rotation of -?(90|270)/.test(inp), w = +v[2], h = +v[3], fps = +(v[0].match(/([\d.]+) fps/)?.[1] || 30);
  return { ok: true, codec: v[1], w: rot ? h : w, h: rot ? w : h, fps, dur: +d[1] * 3600 + +d[2] * 60 + +d[3], acodec: au?.[1] || null, hdr: /arib-std-b67|smpte2084/.test(v[0]) };
}
// 결과 크기: 세로는 1080×1920, 가로는 1920×1080 안에 비율 그대로(짝수). 원본보다 키우지 않는다
export function fit({ w, h }) {
  const vert = h >= w, mw = vert ? 1080 : 1920, mh = vert ? 1920 : 1080, s = Math.min(1, mw / w, mh / h), ev = n => Math.max(2, Math.round(n * s / 2) * 2);
  return { w: ev(w), h: ev(h) };
}
export const audio = (src, out) => run(['-v', 'error', '-y', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'flac', out]);
export const slice = (src, out, a, b) => run(['-v', 'error', '-y', '-ss', String(a), '-t', String(b - a), '-i', src, '-c:a', 'flac', out]);
export const read = f => fsp.readFile(f);
export const thumb = (file, out, at = 0.5) => run(['-v', 'error', '-y', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out]);
// 무음 구간 [[s,e]] (0.45초 이상, -34dB 아래)
export async function silences(file, { db = -34, min = 0.45 } = {}) {
  let info = ''; await run(['-hide_banner', '-i', file, '-af', `silencedetect=noise=${db}dB:d=${min}`, '-f', 'null', '-'], s => { info += s; });
  const S = [...info.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => Math.max(0, +m[1])), E = [...info.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  return S.map((s, i) => [Math.round(s * 100) / 100, Math.round((E[i] ?? s) * 100) / 100]).filter(([s, e]) => e > s);
}
// 남길 구간만 이어 붙이고(한 번 디코드) 자막·문구(ASS)를 입혀 H.264 MP4로. 소리는 구간 경계에서 튀지 않게 그대로 이어 붙인 뒤 음량만 맞춘다
export async function cut({ src, out, ranges, ass, size, hasAudio = true, hdr = false, tmp }) {
  const sel = ranges.map(([a, b]) => `between(t,${a},${b})`).join('+'), assF = tmp('cap.ass'), script = tmp('fc.txt');
  await fsp.writeFile(assF, ass);
  const tone = hdr ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
  const v = `[0:v]fps=30,select='${sel}',setpts=N/30/TB,${tone}scale=${size.w}:${size.h}:flags=lanczos,format=yuv420p,ass=filename=${esc(assF)}:fontsdir=${esc(FONT_DIR)}[v]`;
  const a = hasAudio ? `;[0:a]aresample=48000,aselect='${sel}',asetpts=N/SR/TB,loudnorm=I=-14:TP=-1.5:LRA=11[a]` : '';
  await fsp.writeFile(script, v + a);
  await run(['-v', 'error', '-y', '-i', src, '-/filter_complex', script, '-map', '[v]', ...(hasAudio ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', '30', '-movflags', '+faststart', out]);
}
