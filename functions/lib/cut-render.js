// 촬영 영상 AI 편집(v5.2) FFmpeg 작업. 화면은 잘라 붙이고 크기만 맞춘다(색·형태 필터 없음). HDR 촬영본만 일반 색 범위로 옮긴다(안 하면 색이 바래 보임).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join as pjoin } from 'node:path';
import fsp from 'node:fs/promises';

const FONT_DIR = pjoin(dirname(fileURLToPath(import.meta.url)), '..', 'fonts');
let FF = null;
const bin = async () => FF ||= (await import('ffmpeg-static')).default;
function run(args, onErr) {
  return bin().then(b => new Promise((res, rej) => { const p = spawn(b, args); let e = ''; p.stderr.on('data', d => { e = (e + d).slice(-4000); onErr?.(String(d)); }); p.on('close', (c, sig) => c === 0 ? res() : rej(new Error(`ffmpeg ${c ?? sig} ${e.slice(-300)}`))); }));
}
const esc = p => p.replace(/\\/g, '/').replace(/([:'\[\],;])/g, '\\$1');

// 원본은 내려받지 않고 Storage 주소에서 바로 읽는다(큰 파일을 메모리에 두지 않음). src: 파일 경로 또는 { url, headers }
const inp = (src, pre = []) => typeof src === 'string' ? [...pre, '-i', src] : ['-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '10', ...(src.headers ? ['-headers', Object.entries(src.headers).map(([k, v]) => `${k}: ${v}\r\n`).join('')] : []), ...pre, '-i', src.url];

// 원본 정보: 휴대폰 세로 촬영은 회전 정보(displaymatrix)가 있어 보이는 방향으로 가로·세로를 바꾼다
export async function probe(src) {
  let info = ''; await run(['-hide_banner', ...inp(src)], s => { info += s; }).catch(() => {});
  const head = info.split(/Output #0/)[0], v = head.match(/Stream #0:\d+[^\n]*Video: (\w+)[^\n]*?(\d{3,5})x(\d{3,5})[^\n]*/), d = head.match(/Duration: (\d+):(\d+):([\d.]+)/), au = head.match(/Audio: (\w+)/);
  if (!v || !d) return { ok: false };
  const rot = /rotation of -?(90|270)/.test(head), w = +v[2], h = +v[3], fps = +(v[0].match(/([\d.]+) fps/)?.[1] || 30);
  return { ok: true, codec: v[1], w: rot ? h : w, h: rot ? w : h, fps, dur: +d[1] * 3600 + +d[2] * 60 + +d[3], acodec: au?.[1] || null, hdr: /arib-std-b67|smpte2084/.test(v[0]) };
}
// 결과 크기: 원본 비율 그대로, 긴 변 최대 3840(4K)·짧은 변 최대 2160. 원본보다 키우지 않는다(짝수)
export function fit({ w, h }) {
  const vert = h >= w, mw = vert ? 2160 : 3840, mh = vert ? 3840 : 2160, s = Math.min(1, mw / w, mh / h), ev = n => Math.max(2, Math.round(n * s / 2) * 2);
  return { w: ev(w), h: ev(h) };
}
// 결과 프레임 수: 원본을 따르되 24·25·30·50·60 중 가까운 값(60 초과는 60)
export const fpsOf = f => [24, 25, 30, 50, 60].reduce((a, b) => Math.abs(b - f) < Math.abs(a - f) ? b : a, 30);
// 화질: CRF 20(눈으로 구분하기 어려운 수준) + 크기별 최대 전송률(파일이 지나치게 커지지 않게)
export const rateOf = ({ w, h }, fps) => Math.round((w * h > 2560 * 1440 ? 32 : w * h > 1920 * 1080 ? 18 : 10) * (fps > 30 ? 1.4 : 1));
export const audio = (src, out) => run(['-v', 'error', '-y', ...inp(src), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'flac', out]);
export const slice = (src, out, a, b) => run(['-v', 'error', '-y', '-ss', String(a), '-t', String(b - a), '-i', src, '-c:a', 'flac', out]);
export const read = f => fsp.readFile(f);
export const thumb = (file, out, at = 0.5) => run(['-v', 'error', '-y', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out]);
// 무음 구간 [[s,e]] (0.45초 이상, -34dB 아래)
export async function silences(file, { db = -34, min = 0.45 } = {}) {
  let info = ''; await run(['-hide_banner', '-i', file, '-af', `silencedetect=noise=${db}dB:d=${min}`, '-f', 'null', '-'], s => { info += s; });
  const S = [...info.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => Math.max(0, +m[1])), E = [...info.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  return S.map((s, i) => [Math.round(s * 100) / 100, Math.round((E[i] ?? s) * 100) / 100]).filter(([s, e]) => e > s);
}
const sel = (ranges, ss = 0) => ranges.map(([a, b]) => `between(t,${(a - ss).toFixed(3)},${(b - ss).toFixed(3)})`).join('+');
// 조각 하나: 원본의 ss 지점부터 읽어 남길 구간만 이어 붙이고 자막(ASS)을 입힌다. 프레임 수를 정확히 frames로 맞춘다(조각을 이어도 소리와 어긋나지 않게)
export async function part({ src, out, ss = 0, to, ranges, frames, ass, size, fps = 30, hdr = false, rate = 10, tmp, tag = '' }) {
  const assF = tmp(`cap${tag}.ass`), script = tmp(`fc${tag}.txt`);
  await fsp.writeFile(assF, ass);
  const tone = hdr ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
  await fsp.writeFile(script, `[0:v]fps=${fps},select='${sel(ranges, ss)}',setpts=N/${fps}/TB,${tone}scale=${size.w}:${size.h}:flags=lanczos,format=yuv420p,tpad=stop_mode=clone:stop_duration=2,ass=filename=${esc(assF)}:fontsdir=${esc(FONT_DIR)}[v]`);
  await run(['-v', 'error', '-y', ...inp(src, ['-ss', String(ss), ...(to ? ['-t', String(to - ss)] : [])]), '-/filter_complex', script, '-map', '[v]', '-an', '-frames:v', String(frames),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', `${rate}M`, '-bufsize', `${rate * 2}M`, '-r', String(fps), '-g', String(fps * 2), out]);
}
// 소리: 남길 구간만 이어 붙이고 음량을 맞춘다(-14 LUFS). 화면과 따로 한 번에 처리해 조각 경계에서 음량이 바뀌지 않는다
export async function audioCut({ src, out, ranges, tmp }) {
  const script = tmp('fa.txt'); await fsp.writeFile(script, `[0:a]aresample=48000,aselect='${sel(ranges)}',asetpts=N/SR/TB,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]`);
  await run(['-v', 'error', '-y', ...inp(src), '-vn', '-/filter_complex', script, '-map', '[a]', '-c:a', 'aac', '-b:a', '192k', out]);
}
// 조각들을 다시 인코딩하지 않고 잇고 소리를 붙인다
export async function join({ parts, audio = null, out, tmp }) {
  const list = tmp('list.txt'); await fsp.writeFile(list, parts.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
  await run(['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, ...(audio ? ['-i', audio, '-map', '0:v', '-map', '1:a', '-c:a', 'copy', '-shortest'] : []), '-c:v', 'copy', '-movflags', '+faststart', out]);
}
