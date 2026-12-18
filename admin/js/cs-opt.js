// CONTENT STUDIO AI OPTIMIZATION(v4.78 PHASE 11) 순수 계산: 실제 성과(cs-stats.js rowsOf 결과)에서 다음 기획에 쓸 점을 뽑는다.
// 원칙: 측정된 콘텐츠가 묶음마다 MIN개 이상일 때만 비교를 말한다. 예측·점수를 만들지 않고 "지금까지 이랬다"만 적는다.
import { groups } from './cs-stats.js';

export const MIN = 3; // 비교를 말하기 위한 최소 콘텐츠 수(묶음별). 적으면 우연일 수 있어 말하지 않는다
const avg = L => L.length ? Math.round(L.reduce((a, r) => a + r.views, 0) / L.length) : null;
const med = L => { const s = [...L].sort((a, b) => a - b); const h = s.length >> 1; return !s.length ? null : s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const ratio = (a, b) => a != null && b > 0 ? a / b : null;
const x = r => r >= 2 ? `${r.toFixed(1)}배` : `${Math.round((r - 1) * 100)}% 높음`;
const LEN = [[20, '20초 이하'], [40, '21~40초'], [60, '41~60초'], [Infinity, '60초 넘음']];
export const lenOf = s => LEN.find(([m]) => s <= m)[1];

// 성과 비교 결과(구조화). W: 조회수를 받은 콘텐츠
export function insights(R, { min = MIN } = {}) {
  const W = R.filter(r => r.views != null), out = { n: R.length, measured: W.length, enough: W.length >= min * 2, type: null, style: null, hook: null, len: null, value: null, top: [], low: [] };
  if (!W.length) return out;
  const all = avg(W), pick = (key, gmin = min) => { const G = groups(W, key).filter(g => g.m >= gmin); return G.length >= 2 ? { best: G[0], worst: G[G.length - 1], r: ratio(G[0].avg, G[G.length - 1].avg), all: G } : null; };
  out.type = pick('type'); out.style = pick('style');
  // 첫 장면: 질문·숫자로 시작한 것과 아닌 것
  const V = W.filter(r => r.hook), q = V.filter(r => r.hookQ || r.hookN), nq = V.filter(r => !r.hookQ && !r.hookN);
  if (q.length >= min && nq.length >= min) out.hook = { with: avg(q), without: avg(nq), r: ratio(avg(q), avg(nq)), n: [q.length, nq.length], ex: [...q].sort((a, b) => b.views - a.views).slice(0, 2).map(r => r.hook) };
  const L = pick(r => r.len ? lenOf(r.len) : []); if (L) { const keep = groups(W.filter(r => r.avgViewSec != null && r.len), r => lenOf(r.len)).map(g => g.k); out.len = { ...L, keep }; }
  // 예산 대비: 1,000원당 조회가 가장 높은 스타일
  const E = groups(W.filter(r => r.cost > 0), 'style').filter(g => g.m >= min && g.per1000 != null).sort((a, b) => b.per1000 - a.per1000); if (E.length >= 2) out.value = { best: E[0], worst: E[E.length - 1] };
  const m = med(W.map(r => r.views));
  out.top = [...W].sort((a, b) => b.views - a.views).filter(r => W.length >= min && r.views >= Math.max(1, m) * 1.5).slice(0, 3);
  out.low = W.length >= min ? [...W].sort((a, b) => a.views - b.views).filter(r => r.views <= m * 0.5).slice(0, 3).map(r => ({ ...r, fix: fixOf(r, out, all) })) : [];
  out.avg = all; out.median = m;
  return out;
}
// 저성과 콘텐츠 개선 제안: 잘 된 쪽과 다른 점만 적는다
function fixOf(r, I, all) {
  const f = [];
  if (r.hook && !r.hookQ && !r.hookN && I.hook?.r > 1.15) f.push('첫 장면을 질문이나 숫자로 시작하기');
  if (r.hook && r.hook.replace(/\s/g, '').length > 16) f.push('첫 화면 글자를 16자 안으로 줄이기');
  if (I.len?.best && r.len && lenOf(r.len) !== I.len.best.k && I.len.r > 1.15) f.push(`길이를 ${I.len.best.k}로 맞추기`);
  if (I.style?.best && r.style !== I.style.best.k && I.style.r > 1.15) f.push('반응이 좋았던 스타일로 다시 만들기');
  if (r.avgViewSec != null && r.len && r.avgViewSec < r.len * 0.35) f.push(`평균 ${r.avgViewSec}초만 보고 나가요. 앞부분을 짧게`);
  return f.slice(0, 3);
}
// 사람이 읽는 한 줄 조언(성과 화면·HOME). name: 키 → 이름
export function advise(R, name = {}) {
  const I = insights(R), out = [], nm = (k, v) => (name[k] || (z => z))(v);
  if (!I.measured) return out;
  if (I.type?.r > 1.15) out.push({ t: `'${nm('type', I.type.best.k)}' 주제가 가장 많이 봤어요`, why: `평균 조회 ${I.type.best.avg.toLocaleString()}회(${I.type.best.m}개) · 가장 낮은 '${nm('type', I.type.worst.k)}'보다 ${x(I.type.r)}` });
  if (I.style?.r > 1.15) out.push({ t: `'${nm('style', I.style.best.k)}' 스타일 반응이 좋아요`, why: `평균 조회 ${I.style.best.avg.toLocaleString()}회(${I.style.best.m}개) · '${nm('style', I.style.worst.k)}'보다 ${x(I.style.r)}` });
  if (I.hook && Math.abs(I.hook.r - 1) > 0.15) out.push(I.hook.r > 1 ? { t: '질문·숫자로 시작한 영상을 더 많이 봤어요', why: `평균 ${I.hook.with.toLocaleString()}회 대 ${I.hook.without.toLocaleString()}회(${I.hook.n[0]}개 대 ${I.hook.n[1]}개)` } : { t: '질문·숫자 없이 시작한 영상을 더 많이 봤어요', why: `평균 ${I.hook.without.toLocaleString()}회 대 ${I.hook.with.toLocaleString()}회(${I.hook.n[1]}개 대 ${I.hook.n[0]}개)` });
  if (I.len?.r > 1.15) out.push({ t: `${I.len.best.k} 영상이 가장 많이 봤어요`, why: `평균 조회 ${I.len.best.avg.toLocaleString()}회(${I.len.best.m}개)` });
  if (I.value && I.value.best.k !== I.value.worst.k) out.push({ t: `같은 비용이면 '${nm('style', I.value.best.k)}' 스타일이 유리했어요`, why: `1,000원당 조회 ${I.value.best.per1000.toLocaleString()}회 · '${nm('style', I.value.worst.k)}'는 ${I.value.worst.per1000.toLocaleString()}회` });
  for (const r of I.low) if (r.fix.length) out.push({ t: `'${r.title}' 다시 살리기`, why: r.fix.join(' · '), pid: r.id });
  return out.slice(0, 6);
}
// 후속 콘텐츠 추천(HOME 오늘의 추천): 잘 된 콘텐츠의 후속편. 이미 후속을 만든 것은 뺀다
export function followUps(R, projects = []) {
  const I = insights(R), done = new Set(projects.filter(p => p.follow && p.stage !== 'archived').map(p => p.follow));
  return I.top.filter(r => !done.has(r.id)).slice(0, 2).map(r => ({ k: `follow:${r.id}`, type: r.type || 'guide', follow: r.id, style: r.style, title: `${r.title} 후속편`, why: `조회 ${r.views.toLocaleString()}회로 평균의 ${(r.views / Math.max(1, I.median)).toFixed(1)}배였어요`, base: { title: r.title, hook: r.hook } }));
}
// AI IDEA ENGINE에 넘기는 성과 요약(짧게). 측정이 부족하면 null → 서버는 성과 없이 기획한다
export function perfBrief(R, name = {}) {
  const I = insights(R); if (!I.enough) return null;
  const row = r => ({ title: String(r.title).slice(0, 60), type: r.type, style: r.style, views: r.views, len: r.len || 0, hook: String(r.hook || '').slice(0, 40) });
  return { n: I.measured, avg: I.avg, best: I.top.map(row), weak: I.low.map(row), notes: advise(R, name).filter(a => !a.pid).map(a => `${a.t} (${a.why})`.slice(0, 140)).slice(0, 5) };
}
