// CONTENT STUDIO 제작 계획 계산(v4.71 PHASE 04). 화면 없이 쓰는 순수 함수: 보드 묶기·장면 시간·리소스·준비 상태. tests/cs-plan.test.mjs
import * as C from './cs-config.js';

export const VIDEO = k => k === 'vert' || k === 'long';
export const chars = t => (t || '').replace(/\s/g, '').length;
export const sec = s => s >= 60 ? `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}` : `${s}초`;
const uid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');

// AI 아이디어의 길이 문구(예: 45초, 8분, 카드 7장)를 보드 길이 기본값으로
export function lensFrom(P) {
  const t = P.idea?.len || '', s = /(\d+)\s*분/.exec(t), c = /(\d+)\s*초/.exec(t), p = /(\d+)\s*장/.exec(t), o = {};
  const secs = (s ? +s[1] * 60 : 0) + (c ? +c[1] : 0);
  for (const b of C.boardsOf(P.outs)) {
    if (b.unit === 's' && secs) o[b.k] = Math.min(b.max || 1e9, Math.max(b.k === 'long' ? 60 : 10, b.k === 'vert' && secs > b.rec[1] * 3 ? b.rec[1] : secs));
    if (b.unit === 'p' && p && b.max > 1) o[b.k] = Math.min(b.max, +p[1]);
  }
  return o;
}
export const boardsOf = P => C.boardsOf(P.outs, { ...lensFrom(P), ...(P.lens || {}) });

// 장면 시간 다시 계산(순서·길이를 바꾸면 시작·끝이 따라온다)
export function retime(b) { let t = 0; for (const s of b.scenes || []) { s.dur = Math.max(1, Math.round(+s.dur || 1)); s.s = t; t += s.dur; s.e = t; } return t; }
// 제작 리소스(PHASE 05 비용 계산 입력)
export function resources(plan) {
  const r = { vis: {}, secs: {}, scenes: 0, pages: 0, sayChars: 0, imgPrompts: 0, vidPrompts: 0, ceo: 0, text: 0 };
  for (const b of plan?.boards || []) {
    for (const s of b.scenes || []) { r.scenes++; r.vis[s.vis] = (r.vis[s.vis] || 0) + 1; r.secs[s.vis] = (r.secs[s.vis] || 0) + (+s.dur || 0); r.sayChars += chars(s.say); if (s.imgP) r.imgPrompts++; if (s.vidP) r.vidPrompts++; if (s.vis === 'ceo') r.ceo++; }
    for (const p of b.pages || []) { r.pages++; r.vis[p.vis] = (r.vis[p.vis] || 0) + 1; if (p.imgP) r.imgPrompts++; if (p.vis === 'ceo') r.ceo++; }
    if (b.text) r.text += chars(b.text);
  }
  return r;
}
// AI 결과 → 저장 형태(id, 시간, 사실 확인 상태)
export function normItem(x) { return { ...x, id: x.id || uid(8), fact: typeof x.fact === 'string' ? x.fact : x.fact ? 'need' : 'none', edited: false }; }
export function fromAi(o, src, cost) {
  const plan = { v: C.PLAN_V, at: Date.now(), title: o.title, goal: o.goal, message: o.message, hook: o.hook, script: o.script, ending: o.ending, cta: o.cta, music: o.music,
    src, refs: o.refs || [], cast: o.cast || [], checks: (o.checks || []).map(t => ({ t, ok: false })), cost, log: [{ t: 'plan', won: cost.actual || 0, cached: !!cost.cached, at: Date.now() }],
    boards: (o.boards || []).map(b => ({ k: b.k, outs: b.outs, len: b.len, scenes: (b.scenes || []).map(normItem), pages: (b.pages || []).map(normItem), text: b.text || '' })) };
  plan.boards.forEach(retime); plan.res = resources(plan); return plan;
}
// AI 없이 직접 짜는 빈 계획
export function blank(P) {
  const plan = { v: C.PLAN_V, at: Date.now(), title: P.title, goal: '', message: '', hook: P.idea?.hook || '', script: '', ending: '', cta: '', music: '', src: P.idea?.sources || [], refs: [], checks: (P.idea?.checks || []).map(t => ({ t, ok: false })), cost: null, log: [], manual: true,
    boards: boardsOf(P).map(b => ({ k: b.k, outs: b.outs, len: b.len, text: '',
      scenes: VIDEO(b.k) ? [['hook', 3], ['body', Math.max(1, b.len - 6)], ['ending', 3]].map(([role, dur]) => normItem({ role, dur, vis: 'typo', shot: '', say: '', sub: '', fx: '', sfx: '', imgP: '', vidP: '', refs: [] })) : [],
      pages: VIDEO(b.k) ? [] : Array.from({ length: b.k === 'post' ? 0 : b.len }, (_, i) => normItem({ role: b.len === 1 ? 'single' : i ? i === b.len - 1 ? 'ending' : 'info' : 'cover', head: '', sub: '', layout: '', img: '', imgP: '', vis: 'typo', refs: [] })) })) };
  plan.boards.forEach(retime); plan.res = resources(plan); return plan;
}

// 준비 상태 점검(하단). 반환: [ok, 문구]
export function readiness(plan) {
  const out = [];
  for (const b of plan?.boards || []) {
    const name = C.BOARDS[b.k]?.[0] || b.k;
    if (VIDEO(b.k)) {
      const tot = retime(b), fast = b.scenes.filter(s => chars(s.say) > s.dur * C.SAY_CPS[1]).length, emp = b.scenes.filter(s => !s.say && !s.sub && !s.shot).length;
      out.push([Math.abs(tot - b.len) <= 1, `${name} 길이 ${sec(tot)} / 목표 ${sec(b.len)}`]);
      out.push([!fast, fast ? `${name} 내레이션이 장면 길이보다 긴 장면 ${fast}개` : `${name} 내레이션 분량 적정`]);
      if (emp) out.push([false, `${name} 내용이 빈 장면 ${emp}개`]);
    } else if (b.k === 'post') out.push([!!b.text, b.text ? '커뮤니티 글 작성됨' : '커뮤니티 글이 비어 있음']);
    else { const n = b.pages.length, f = C.FMT[b.outs?.[0]], emp = b.pages.filter(p => !p.head).length; out.push([n >= 1 && (!f?.max || n <= f.max), `${name} ${n}장${f?.max ? ` (최대 ${f.max}장)` : ''}`]); if (emp) out.push([false, `${name} 핵심 문구가 빈 장 ${emp}개`]); }
  }
  const need = (plan?.boards || []).flatMap(b => [...b.scenes, ...b.pages]).filter(x => x.fact === 'need').length + (plan?.checks || []).filter(c => !c.ok).length;
  out.push([!need, need ? `사실 확인 남음 ${need}건` : '사실 확인 완료']);
  return out;
}


/* ---------- v4.72 자동 결정·사진 배정 ---------- */
// 콘텐츠 종류 → 형식·스타일·길이·쓸 수 있는 제작 방식. AI 아이디어가 고른 형식·스타일이 있으면 그것을 쓴다
export function autoSetup({ type, idea } = {}) {
  const T = C.TYPES[type] || C.TYPES.guide, outs = idea?.outs?.length ? idea.outs : T.outs;
  return { type: C.TYPES[type] ? type : 'guide', outs, style: idea?.style || T.style, vis: T.vis, aiMax: T.ai };
}
export const typeOf = P => P.type || C.TYPE_OF_CAT[P.cat] || 'guide';
// 장면·장마다 시각 자료 출처를 정한다(무료 먼저). 1 실제 매물 사진 2 보관함 3 글자·그래픽 4 사용 허가 자료(아직 연결 전 → 그래픽+표시) 5 AI 이미지
// 매물 콘텐츠는 AI 이미지를 쓰지 않는다(실제 매물로 오인 방지). 이미 정해진 출처(asset)는 유지
export function pickSources(plan, { photos = [], assets = [], listing = false, aiMax = 0, keep = true } = {}) {
  let p = 0, ai = 0; const out = [];
  for (const b of plan?.boards || []) for (const x of [...(b.scenes || []), ...(b.pages || [])]) {
    if (keep && x.asset?.src && x.asset.src !== 'ai') { if (x.asset.src === 'listing') p++; out.push([b, x, x.asset]); continue; }
    if (keep && x.asset?.src === 'ai' && x.asset.path) { ai++; out.push([b, x, x.asset]); continue; }
    let a;
    if (['real', 'ceo', 'licensed'].includes(x.vis) || (listing && ['ai_img', 'img_anim', 'ai_vid'].includes(x.vis))) {
      if (photos.length && (x.vis === 'real' || listing)) a = { src: 'listing', url: photos[p++ % photos.length].url, mid: photos[(p - 1) % photos.length].id };
      else { const r = assets.find(z => z.reusable && z.ratio === C.RATIO_OF[b.k] && !out.some(o => o[2]?.assetId === z.id)); a = r ? { src: 'asset', assetId: r.id, path: r.path } : { src: 'graphic', need: { ceo: '대표 촬영 필요', licensed: '사용 허가 자료 필요', real: '실제 사진 필요' }[x.vis] || '' }; }
    } else if (['ai_img', 'img_anim', 'ai_vid'].includes(x.vis) && ai < aiMax) { ai++; a = { src: 'ai', ratio: C.RATIO_OF[b.k] }; }
    else a = { src: 'graphic' };
    out.push([b, x, a]);
  }
  return out;
}
// AI 이미지 예상 비용(원). price: 1장 USD, fx: 원/달러
export const imgWon = (n, model, fx) => Math.ceil(n * (C.IMG_PRICE[model] || C.IMG_PRICE[C.IMG_DEFAULT]) * (fx || 1450));
