// CINEMA ENGINE 샘플·성능 측정(무료, 로컬 렌더): 서로 다른 연출 5종을 실제로 그려 MP4와 스틸 모음, 렌더 시간·메모리를 남긴다.
// 실행: node tests/cinema-sample.mjs [출력 폴더] [A,B,C,D,E]   (functions 의존성 필요, 음성 없음)
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
const R = await import('../functions/lib/motion-render.js'), { timeline } = await import('../functions/lib/content-motion.js'), { createCanvas, loadImage } = await import('../functions/node_modules/@napi-rs/canvas/index.js');
const dir = resolve(process.argv[2] || '/tmp/cinema'), only = (process.argv[3] || 'A,B,C,D,E').split(','); mkdirSync(dir, { recursive: true });
const ff = await R.ffmpegPath(), pic = resolve('assets/hero/hero-car-1710.webp'), own = { src: 'asset', path: pic }, list = { src: 'listing', path: pic };
const s = (id, role, dur, vis, sub, x = {}) => ({ id, role, dur, vis, sub, say: '', ...x });
const SET = {
  A: { name: '자동차 상식 Shorts', P: { type: 'guide', style: 'viral', plan: { cta: '팔로우하고 더 보기' } }, scenes: [s('a', 'hook', 3, 'typo', '주유구 화살표의 비밀, 알고 있나요?'), s('b', 'body', 3, 'typo', "계기판 '▶' 표시가 주유구 방향", { kick: '01 계기판' }), s('c', 'body', 3, 'typo', '전 세계 차의 90%가 같은 규칙'), s('d', 'proof', 3, 'typo', '렌터카를 빌려도 3초면 확인'), s('e', 'ending', 2, 'typo', '')] },
  B: { name: '테슬라 기술 다큐', P: { type: 'guide', style: 'documentary', plan: { cta: 'PARTNERS에서 더 보기' } }, scenes: [s('a', 'hook', 3, 'typo', '테슬라 배터리, 10년 뒤엔 몇 %가 남을까?'), s('b', 'body', 4, 'real', '처음 2년은 조금 빠르게 줄고', { asset: own }), s('c', 'proof', 4, 'motion', '32만 km 주행 뒤에도 평균 88%'), s('d', 'body', 4, 'real', '그 뒤로는 아주 천천히 줄어듭니다', { asset: own }), s('e', 'ending', 2, 'typo', '')] },
  C: { name: '비교 인포그래픽', P: { type: 'guide', style: 'infographic', plan: { cta: '저장해 두고 비교하기' } }, scenes: [s('a', 'hook', 3, 'typo', '겨울 주행거리, 실제로 얼마나 줄까?'), s('b', 'body', 4, 'motion', '여름 480km vs 겨울 384km'), s('c', 'proof', 4, 'motion', '기온별 주행 가능 거리', { data: [{ l: '25도', v: 480, t: '480km' }, { l: '10도', v: 440, t: '440km' }, { l: '0도', v: 400, t: '400km' }, { l: '영하 10도', v: 360, t: '360km' }] }), s('d', 'body', 3, 'motion', '히트펌프가 있으면 손실 20% 안팎'), s('e', 'ending', 2, 'typo', '')] },
  D: { name: '시네마틱 광고', P: { type: 'brand', style: 'cinematic', plan: { cta: 'PARTNERS' } }, scenes: [s('a', 'hook', 3, 'typo', '조용히, 가장 멀리'), s('b', 'body', 4, 'real', '소리 없이 시작되는 가속', { asset: own }), s('c', 'body', 4, 'real', '한 번의 충전, 480km', { asset: own }), s('d', 'body', 3, 'typo', '테슬라를 가장 잘 아는 곳'), s('e', 'ending', 3, 'typo', '')] },
  E: { name: '실제 매물 홍보', P: { type: 'price_drop', vid: 'v1', style: 'minimal', car: { facts: ['주행 4만 2천km', '배터리 건강도 96%', '완충 주행가능거리 480km', '색상 펄 화이트'], price: 3890, priceWas: 4030 }, plan: {} }, scenes: [s('a', 'hook', 3, 'real', '140만원 내렸어요', { asset: list }), s('b', 'proof', 4, 'real', '2022년식 Model 3 Long Range', { asset: list }), s('c', 'body', 3, 'real', '완충하면 480km', { asset: list }), s('d', 'ending', 3, 'typo', '')] },
};
const report = [];
for (const k of only) {
  const S = SET[k]; if (!S) continue; const tl = timeline(S.P, { k: 'vert', scenes: S.scenes }), T = tl[0].preset.trans, files = [], t0 = Date.now(); let peak = 0;
  for (const [i, sc] of tl.entries()) { const out = join(dir, `${k}-${sc.id}.mp4`), tail = i < tl.length - 1 ? T.sec : 0; const r = await R.renderScene({ ...sc, dur: sc.dur + tail }, out, { bg: sc.bg?.path || null }); files.push(out); peak = Math.max(peak, process.memoryUsage().rss); if (r.clipped) console.log(`  ${k}-${sc.id} 글자 잘림`); }
  const out = join(dir, `sample-${k}.mp4`); await R.concat(files, tl.map(x => x.dur), T, out); const q = await R.probe(out), ms = Date.now() - t0;
  // 스틸 8장(장면 가운데 위주) → 모음 한 장
  const n = 8, shots = []; for (let i = 0; i < n; i++) { const f = join(dir, `${k}-still${i}.jpg`); spawnSync(ff, ['-v', 'error', '-y', '-ss', String((q.dur * (i + .5)) / n), '-i', out, '-frames:v', '1', '-vf', 'scale=270:480', f]); if (existsSync(f)) shots.push(f); }
  const c = createCanvas(270 * n, 480), x = c.getContext('2d'); for (const [i, f] of shots.entries()) x.drawImage(await loadImage(f), i * 270, 0); writeFileSync(join(dir, `sheet-${k}.jpg`), c.toBuffer('image/jpeg', 88));
  report.push({ k, name: S.name, style: S.P.style, kinds: tl.map(x => x.kind).join('·'), dur: +q.dur.toFixed(1), ok: q.ok, renderSec: +(ms / 1000).toFixed(1), perSec: +(ms / 1000 / q.dur).toFixed(2), rssMB: Math.round(peak / 1048576) });
  console.log(JSON.stringify(report.at(-1)));
}
writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 1));
