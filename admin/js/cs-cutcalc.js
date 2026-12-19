// 촬영 영상 AI 편집(v4.99) 순수 계산. 서버 functions/lib/content-cut.js의 rangesOf·lenOf·mapSpan과 같은 결과여야 한다(tests/content-cut.test.mjs가 대조).
const r2 = v => Math.round(v * 100) / 100;
export const MIN_PIECE = 0.25;
// 남길 구간: 꺼진 단위는 빼고(상태 설명은 빼지 않음), 남은 단위 사이의 긴 쉼은 0.3초로 줄인다
export function rangesOf(units, dur, { pad = 0.12, rest = 0.3, trimRest = true } = {}) {
  const keep = units.filter(u => u.keep !== false || u.protect).sort((a, b) => a.s - b.s);
  if (!keep.length) return [];
  const R = [];
  for (const u of keep) {
    const s = Math.max(0, u.s - pad), e = Math.min(dur, u.e + pad), last = R[R.length - 1];
    if (last && s - last[1] <= (trimRest ? rest : Infinity)) last[1] = Math.max(last[1], e);
    else if (last && !trimRest) last[1] = Math.max(last[1], e);
    else R.push([s, e]);
  }
  return R.map(([s, e], i) => [r2(i ? Math.max(R[i - 1][1], s - rest / 2) : s), r2(e)]).filter(([s, e]) => e - s >= MIN_PIECE);
}
export const lenOf = R => r2(R.reduce((a, [s, e]) => a + e - s, 0));
export function mapSpan(R, s, e) {
  let off = 0; const out = [];
  for (const [a, b] of R) { const x = Math.max(a, s), y = Math.min(b, e); if (y - x > 0.05) out.push([r2(off + x - a), r2(off + y - a)]); off += b - a; }
  return out.length ? [out[0][0], out[out.length - 1][1]] : null;
}
// AI 편집안(cs_cut 결과)을 단위에 입힌다. 상태 설명 단위는 끄지 않는다. 대표가 이미 손댄 단위(touched)는 건드리지 않는다
export function applyAi(units, ai) {
  const U = units.map(u => ({ ...u })), by = i => U.find(u => u.i === i);
  for (const d of ai?.drops || []) { const u = by(d.i); if (u && !u.protect && !u.touched) { u.keep = false; u.why = d.why || '반복'; } }
  for (const c of ai?.caps || []) { const u = by(c.i); if (u && !u.touched && c.t) u.cap = c.t; }
  const texts = (ai?.texts || []).filter(t => by(t.i)).map(t => ({ i: t.i, t: t.t }));
  return { units: U, texts, title: ai?.title || '' };
}
// 서버에 보낼 편집 내용: 남길 구간 + 자막(원본 시각) + 핵심 문구(그 단위 시작부터 2.6초)
export function payload(units, texts, dur, opt = {}) {
  const ranges = rangesOf(units, dur, { trimRest: opt.rest !== false }), live = units.filter(u => u.keep !== false || u.protect);
  return { ranges, style: opt.style === 'bold' ? 'bold' : 'clean',
    caps: opt.cap === false ? [] : live.map(u => ({ s: u.s, e: u.e, t: (u.cap ?? u.t).trim() })).filter(c => c.t),
    texts: texts.map(x => { const u = live.find(z => z.i === x.i); return u && x.t.trim() ? { s: u.s, e: Math.min(dur, u.s + 2.6), t: x.t.trim() } : null; }).filter(Boolean) };
}
export const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
