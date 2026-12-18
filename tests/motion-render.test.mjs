// MOTION ENGINE 렌더러(v4.73): 실제로 장면을 그려 MP4 규격을 확인한다(1080×1920·30fps·H.264·yuv420p·길이·전환 뒤 전체 길이·한글 줄바꿈).
// functions 의존성(@napi-rs/canvas, ffmpeg-static)이 설치돼 있을 때만 돈다: cd functions && npm i
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
if (!existsSync(new URL('../functions/node_modules/@napi-rs/canvas', import.meta.url)) || !existsSync(new URL('../functions/node_modules/ffmpeg-static/ffmpeg', import.meta.url))) { console.log('motion-render: 건너뜀(functions 의존성 없음)'); process.exit(0); }
const R = await import('../functions/lib/motion-render.js'), { timeline } = await import('../functions/lib/content-motion.js'), { createCanvas } = await import('../functions/node_modules/@napi-rs/canvas/index.js');
const dir = mkdtempSync(join(tmpdir(), 'mvt-'));
// 한글 줄바꿈: 안전 폭 안에 들어가고, 너무 길면 글자를 줄인다
const x = createCanvas(1080, 1920).getContext('2d'); await R.ffmpegPath();
const w = R.wrap(x, '10년 탄 테슬라, 배터리는 몇 퍼센트가 남았을까요 정말 궁금합니다', '800', 92, 866, 4, 40);
assert.ok(w.lines.length <= 4 && !w.clipped); x.font = `800 ${w.size}px Pretendard`; assert.ok(w.lines.every(l => x.measureText(l).width <= 866));
assert.ok(x.measureText('가격').width > 20); // 한글 글꼴이 실제로 실림(네모로 깨지지 않음)
assert.ok(R.SAFE['9:16'].b >= 400 && R.SAFE['9:16'].r >= 120); // 세로 영상 아래·오른쪽 안전 영역

const P = { type: 'price_drop', vid: 'v', style: 'minimal', car: { facts: ['주행 4만km', '배터리 건강도 96%'], price: 3890, priceWas: 4030 }, plan: {} };
const tl = timeline(P, { k: 'vert', scenes: [{ id: 'a', role: 'hook', dur: 1, vis: 'typo', sub: '140만원 내렸어요' }, { id: 'b', role: 'ending', dur: 1, vis: 'typo', sub: '지금 확인하세요' }] });
const files = [], T = tl[0].preset.trans;
for (const [i, sc] of tl.entries()) { const out = join(dir, `${sc.id}.mp4`), tail = i ? 0 : T.sec; await R.renderScene({ ...sc, dur: sc.dur + tail }, out); files.push(out);
  const q = await R.probe(out); assert.deepEqual([q.ok, q.codec, q.pix, q.w, q.h, q.fps], [true, 'h264', 'yuv420p', 1080, 1920, 30]); assert.ok(Math.abs(q.dur - (sc.dur + tail)) < 0.1); assert.equal(q.black.length, 0); }
const out = join(dir, 'final.mp4'); await R.concat(files, tl.map(s => s.dur), T, out);
const q = await R.probe(out); assert.ok(q.ok && Math.abs(q.dur - 2) < 0.15, `전체 길이 ${q.dur}`); assert.deepEqual([q.w, q.h, q.fps, q.codec], [1080, 1920, 30, 'h264']);
await R.thumb(out, join(dir, 't.jpg'), 0.5); assert.ok(existsSync(join(dir, 't.jpg')));
assert.equal((await R.probe(join(dir, 'nope.mp4'))).ok, false);
console.log('motion-render: 1080×1920·30fps·H.264·길이·전환·한글 OK');
