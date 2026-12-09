// PHOTO STUDIO의 사진 처리: 스타일 저장소, 원본 불러오기, 결과 만들기(순서대로 한 장씩), 실패 다시 시도.
// 결과 사진은 새 사진 번호로 바꿔 넣고(화면용 3종), 원본(originals/)은 그대로 둔다. 다시 보정할 때는 항상 원본에서 시작한다.
import { uid, clone } from '../../js/core/util.js';
import { mediaPath } from '../../js/core/firebase.js';
import { SHOTS } from '../../js/core/shots.js';
import * as api from './api.js';
import * as S_ from './suite.js';
import { decode, sizesFrom, localUrls } from './image.js';
import { addTone, newEd, logEd, analyze, autoTone, sceneOf, quality, render } from './develop.js';
import { TEMPLATES, slim, full, resolve } from './studio-text.js';

/* ---------- 스타일 ---------- */
// 기본 제공 스타일은 지우거나 고칠 수 없고 복제해서 쓴다. 'none'은 보정 없이 크기만 맞춘다
// cat: ext 외관 | int 실내 | special 특수 | promo 홍보. ip: 실내 사진에 대신 쓸 실내 스타일(자동 적용 때)
// 채도·색온도는 엔진에서 ±30으로 묶인다. 매물 사진은 자연스러운 계열을 우선하고, 시네마틱은 홍보용으로만 표시한다
export const CATS = { ext: '외관', int: '실내', special: '특수 환경', promo: '홍보용' };
// 화면 이름은 한글(name), 영문(en)은 참고용. 예전 사진에 남은 영문 사본 이름도 한글로 보여 준다
export const styleName = st => (st && BUILTIN.find(s => s.id === (ALIAS[st.id] || st.id))?.name) || st?.name || '';
export const BUILTIN = [
  { id: 'natural', en: 'Natural', cat: 'ext', name: '자연스러운', desc: '실제 색 그대로, 밝기만 고르게', v: {}, ip: 'int-natural' },
  { id: 'clean', en: 'Clean', cat: 'ext', name: '깔끔한', desc: '밝고 깨끗한 이미지', v: { brightness: 16, contrast: 6, highlights: -18, shadows: 22, saturation: -6, sharp: 15 }, ip: 'int-bright' },
  { id: 'premium', en: 'Premium', cat: 'ext', name: '고급스러운', desc: '깊은 명암과 고급스러운 색감', v: { exposure: -10, contrast: 30, highlights: -30, shadows: -10, saturation: 10, temp: -4, sharp: 28 }, ip: 'int-detail' },
  { id: 'studio', en: 'Studio', cat: 'ext', name: '스튜디오', desc: '고른 빛, 균형 잡힌 스튜디오 톤', v: { contrast: 8, highlights: -40, shadows: 30, saturation: -8, temp: -5, sharp: 18 }, ip: 'int-natural' },
  { id: 'crisp', en: 'Crisp Detail', cat: 'ext', name: '선명한', desc: '차체 윤곽과 휠 디테일 강조', v: { contrast: 16, highlights: -14, shadows: 8, saturation: 4, sharp: 85 }, ip: 'int-detail' },
  { id: 'cloudy', en: 'Cloudy Recovery', cat: 'ext', name: '흐린 날 보정', desc: '흐린 날 사진의 노출·대비 회복', v: { exposure: 30, contrast: 24, highlights: -16, shadows: 20, saturation: 14, temp: 8, sharp: 22 }, ip: 'int-bright' },
  { id: 'int-natural', en: 'Interior Natural', cat: 'int', name: '자연스러운 실내', desc: '실내 색과 소재를 자연스럽게', v: { highlights: -20, shadows: 22, sharp: 10 } },
  { id: 'int-bright', en: 'Interior Bright', cat: 'int', name: '밝은 실내', desc: '어두운 실내를 밝게', v: { exposure: 24, brightness: 16, contrast: -6, highlights: -28, shadows: 40, sharp: 12 } },
  { id: 'int-detail', en: 'Interior Detail', cat: 'int', name: '실내 디테일', desc: '디스플레이와 소재 질감 강조', v: { contrast: 18, highlights: -34, shadows: 26, saturation: 6, sharp: 60 } },
  { id: 'int-low', en: 'Interior Low Light', cat: 'int', name: '어두운 실내 보정', desc: '아주 어두운 실내 + 노이즈 감소', v: { exposure: 45, brightness: 12, highlights: -36, shadows: 55, noise: 45, sharp: 8 } },
  { id: 'night', en: 'Night Clarity', cat: 'special', name: '야간 보정', desc: '야간 사진 노출·노이즈 개선', v: { exposure: 38, contrast: 12, highlights: -55, shadows: 45, temp: -6, noise: 65, sharp: 10 } },
  { id: 'cinematic', en: 'Cinematic', cat: 'promo', name: '시네마틱', desc: '홍보용 영화 같은 분위기(매물 기본 사진 비권장)', v: { exposure: -14, contrast: 30, highlights: -34, shadows: -14, saturation: -14, temp: 6, split: 24, sharp: 15 }, promo: true },
  { id: 'none', en: 'Original', cat: 'ext', name: '원본', desc: '촬영한 그대로, 크기만 맞춤', v: {}, auto: false },
].map(s => ({ auto: true, ...s, builtin: true }));
// 예전 이름: 'interior'는 Interior Bright로 이어 쓴다
const ALIAS = { interior: 'int-bright' };
const FIRST = 'natural';
let stylesP = null;
export const loadStyles = (fresh) => (!fresh && stylesP) || (stylesP = S_.read('appSettings', 'photoStyles').catch(() => null).then(d => ({ def: d?.def || FIRST, fav: d?.fav || [], list: (d?.list || []).map(s => ({ ...s, v: addTone(s.v) })) })));
export async function saveStyles(st) { await S_.write(['appSettings', 'photoStyles'], { def: st.def, fav: (st.fav || []).filter(id => findStyle(st, id)), list: st.list.map(s => ({ id: s.id, name: s.name, v: addTone(s.v), auto: s.auto !== false, cat: s.cat || 'ext', thumb: s.thumb || '', at: s.at || Date.now() })) }); stylesP = Promise.resolve(st); }
export const allStyles = st => [...BUILTIN, ...st.list];
export const findStyle = (st, id) => allStyles(st).find(s => s.id === (ALIAS[id] || id)) || null;
const BI = id => BUILTIN.find(s => s.id === id);

/* ---------- 사진 유형과 추천 스타일 ---------- */
// 구도(촬영할 때 고른 것)를 먼저 따르고, 없으면 밝기로 외관·실내를 짐작한다(추정 표시)
export const TYPES = { ext: '외관', int: '실내', wheel: '휠', display: '디스플레이', func: '수납·기능', cond: '차량 상태' };
// ed.ty: 자동 분류가 틀렸을 때 직접 고른 유형
export function typeOf(m) {
  if (TYPES[m.ed?.ty]) return { t: m.ed.ty, guess: false, set: true };
  const sh = m.shot, g = SHOTS[sh]?.g;
  if (sh === 'wheel' || sh === 'wheeldmg') return { t: 'wheel', guess: false };
  if (sh === 'display' || sh === 'battery') return { t: 'display', guess: false };
  if (g) return { t: g, guess: false };
  const c = m.category || ''; if (/휠/.test(c)) return { t: 'wheel', guess: false }; if (/디스플레이/.test(c)) return { t: 'display', guess: false };
  return { t: m.ed?.scene === 'int' ? 'int' : 'ext', guess: true };
}
// 사진 유형과 밝기로 고르는 추천 스타일(차량 상태 사진은 있는 그대로 Natural)
export function recommend(m) {
  const { t } = typeOf(m), sm = m.ed?.sm || {}, dark = sm.p50 != null && sm.p50 < .2, flat = sm.rng != null && sm.rng < .55;
  if (t === 'cond') return BI('natural');
  if (t === 'wheel') return BI('crisp');
  if (t === 'display') return BI('int-detail');
  if (t === 'int' || t === 'func') return BI(dark ? 'int-low' : sm.p50 != null && sm.p50 < .34 ? 'int-bright' : 'int-natural');
  if (dark && (sm.hi || 0) > .004) return BI('night');
  if (flat && (sm.sat ?? 1) < .16) return BI('cloudy');
  return BI('natural');
}
// 실내 사진에 외관용 기본 스타일이 걸리면 짝이 되는 실내 스타일로(사진 유형에 맞춘 자동 최적화)
export const fitStyle = (s, scene) => scene === 'int' && s?.ip ? BI(s.ip) || s : s;
// 전체 자동 편집: 유형별 추천을 따르되, 보통의 외관·실내 사진에는 이 차량(또는 전체) 기본 스타일과 그 실내 짝을 쓴다. 홍보용 스타일은 자동으로 쓰지 않는다
export function autoPick(m, vs) {
  const r = recommend(m), base = vs && !vs.promo && vs.cat !== 'promo' && vs.id !== 'none' ? vs : BI('natural');
  if (r.id === 'natural' && typeOf(m).t !== 'cond') return base.cat === 'int' ? BI('natural') : base;
  if (r.id === 'int-natural') return base.cat === 'int' ? base : fitStyle(base, 'int');
  return r;
}
const brief = st => ({ p50: st.p50, rng: Math.round((st.p98 - st.p02) * 1000) / 1000, sat: st.sat, hi: st.hi });

/* ---------- 글자 디자인 템플릿 ---------- */
// 기본 제공 11종 + 직접 만든 템플릿(appSettings/textTemplates: def 기본, fav 즐겨찾기, list)
let tplP = null;
export const loadTpls = (fresh) => (!fresh && tplP) || (tplP = S_.read('appSettings', 'textTemplates').catch(() => null).then(d => ({ def: d?.def || '', fav: d?.fav || [], list: (d?.list || []).map(t => ({ ...t, layers: full(t.layers) })) })));
export async function saveTpls(st) { await S_.write(['appSettings', 'textTemplates'], { def: findTpl(st, st.def) ? st.def : '', fav: (st.fav || []).filter(id => findTpl(st, id)), list: st.list.map(t => ({ id: t.id, name: t.name, layers: slim(t.layers).map(({ id, ...L }) => L), at: t.at || Date.now() })) }); tplP = Promise.resolve(st); }
export const allTpls = st => [...TEMPLATES, ...st.list];
export const findTpl = (st, id) => allTpls(st).find(t => t.id === id) || null;
// 결과 사진에 들어간 글자(차량 정보를 넣은 뒤). 차량 정보가 바뀌면 달라진다
export const txSig = (ed, vars) => ed?.tx?.length ? JSON.stringify(ed.tx.map(L => [L, L.hide ? '' : resolve(L.text, vars || {})])) : '';
// 지워진 스타일을 가리키면 처음 기본값으로
export const defStyle = st => findStyle(st, st.def) || findStyle(st, FIRST);
export const vehicleStyle = (st, look) => (look?.style && findStyle(st, look.style)) || defStyle(st);
// 사진에는 스타일의 사본을 남긴다
export const snap = s => s && s.id !== 'none' ? { id: s.id, name: s.name, v: addTone(s.v), ...(s.promo || s.cat === 'promo' ? { promo: true } : {}) } : null;
export function withStyle(ed, s, by = '', k = 100) {
  ed.st = snap(s); ed.ao = !!s && s.id !== 'none' && s.auto !== false; ed.mn = {}; ed.k = k;
  return logEd(ed, `${s ? s.name : '보정 없음'} 스타일 적용${by ? ` (${by})` : ''}`);
}

/* ---------- 사진 ---------- */
const groupOf = m => SHOTS[m.shot]?.g || '';
// 새로 올린 사진: 분석 → 스타일과 자동 보정 → (prep: 글자 넣기 등) → 결과 3종. 원본 파일(file)은 그대로 저장소에 보관된다
export async function freshPhoto(file, style, shot = '', prep = null, vars = {}) {
  const img = await decode(file);
  try {
    const { st, w, h } = analyze(img), scene = sceneOf(SHOTS[shot]?.g || '', st), ed = newEd({ scene, q: quality(st, w, h), sm: brief(st) });
    // 실내로 확실할 때만(실내 구도를 골랐거나 아주 어두운 사진) 실내 스타일로 바꾼다
    const s = SHOTS[shot]?.g === 'int' || (!SHOTS[shot]?.g && scene === 'int' && st.mean < .25) ? fitStyle(style, 'int') : style;
    ed.au = autoTone(st, scene); withStyle(ed, s, s !== style ? `자동, 실내 사진이라 ${style.name} 대신` : '자동');
    prep?.(ed);
    const tx = ed.tx?.length > 0, r = await sizesFrom(render(img, ed, tx ? { vars } : {}));
    if (tx) ed.txv = txSig(ed, vars);
    return { ...r, ed };
  } finally { img.close?.(); }
}

// vars: 지금 차량 정보로 만든 글자 변수(studio-text.js varsOf). 글자 레이어가 있는 사진에 쓴다
export function mediaKit({ vid, S, onChange = () => {}, vars = () => ({}) }) {
  const blobs = new Map(), previews = new Map();
  const keep = (map, k, v, n) => { map.delete(k); map.set(k, v); while (map.size > n) { const [ok, ov] = map.entries().next().value; map.delete(ok); ov?.then?.(b => b?.close?.()).catch(() => {}); } return v; };
  const key = m => (m.k ??= uid(8));
  // 원본 파일 > 보관한 원본 > 화면용 큰 사진 순서로 찾는다
  async function sourceBlob(m) {
    const k = key(m) + (m.orig || '');
    if (blobs.has(k)) return blobs.get(k);
    const p = (async () => {
      if (m.file) return { blob: m.file, base: 'orig' };
      // 보관한 원본이 실제로 없을 때만 화면용으로 넘어간다. 연결 오류는 실패로 남겨 다시 시도하게 한다
      if (m.orig) {
        let u = null; try { u = await api.adminUrl(api.originalPath(vid, m.orig)); } catch (e) { if (e.code !== 'storage/object-not-found') throw new Error('원본 사진을 불러오지 못했습니다'); }
        if (u) { const r = await fetch(u).catch(() => null); if (r?.ok) return { blob: await r.blob(), base: 'orig' }; if (r?.status !== 404) throw new Error('원본 사진을 불러오지 못했습니다'); }
      }
      // 원본이 없으면 처음 불러온 화면용 사진을 기준으로 삼는다(보정한 결과에 다시 보정이 겹치지 않도록)
      if (!m.screenSrc) {
        if (m.blobs) m.screenSrc = m.blobs.l;
        else { const r = await fetch(await api.adminUrl(mediaPath(vid, m.id, 'l'))); if (!r.ok) throw new Error('사진을 불러오지 못했습니다'); m.screenSrc = await r.blob(); }
      }
      return { blob: m.screenSrc, base: 'screen' };
    })();
    keep(blobs, k, p, 6); p.catch(() => blobs.delete(k));
    return p;
  }
  // 화면에서 바로 보여 줄 작은 사진(긴 변 1600px)
  function preview(m) {
    const k = key(m) + (m.orig || '');
    if (previews.has(k)) return previews.get(k);
    const p = sourceBlob(m).then(async s => { const i = await decode(s.blob), w = i.naturalWidth || i.width, h = i.naturalHeight || i.height, z = Math.min(1, 1600 / Math.max(w, h)); if (z === 1 || !i.close) return { img: i, base: s.base }; const b = await createImageBitmap(i, { resizeWidth: Math.round(w * z), resizeHeight: Math.round(h * z), resizeQuality: 'high' }); i.close(); return { img: b, base: s.base }; });
    keep(previews, k, p, 8); p.catch(() => previews.delete(k));
    return p;
  }
  // 아직 분석하지 않은 예전 사진은 원본을 분석해 자동값을 만든다
  async function ensure(m) {
    if (m.ed?.au) return m.ed;
    const { img, base } = await preview(m), { st, w, h } = analyze(img), ed = edit(m);
    if (!ed.sceneSet) ed.scene = sceneOf(groupOf(m), st);
    ed.au = autoTone(st, ed.scene); ed.q = quality(st, m.w || w, m.h || h); ed.base = base; ed.sm = brief(st);
    if (base !== 'orig') delete m.recheck;
    return ed;
  }
  // 편집 기록이 없는 예전 사진은 보정 없이 시작한다. 기록 없이 원본에서 다시 만들면 예전에 가린 부분을 알 수 없으므로 번호판 확인을 다시 받는다
  function edit(m) { if (!m.ed) { m.ed = newEd({ ao: false }); if (!m.file) m.recheck = true; } return m.ed; }

  /* 결과 만들기: 바뀐 사진을 한 장씩 원본에서 다시 만든다 */
  const want = new Map(); let running = false, total = 0, done = 0;
  const state = () => ({ busy: running || want.size > 0, total, done, failed: S.media.filter(m => m.devErr).length });
  // 결과 사진에 영향을 주는 값만 비교한다(개별 편집 표시·이력은 다시 만들 필요 없음)
  const sig = ed => JSON.stringify(ed ? [ed.st?.v, ed.k ?? 100, ed.ao && ed.au, ed.mn, ed.rot, ed.tilt, ed.crop, ed.masks, txSig(ed, vars())] : null);
  const differs = (a, b) => sig(a) !== sig(b);
  // 차량 정보가 바뀌어 결과 사진의 글자가 옛 값이면 다시 만든다. 다시 만들 사진 수를 돌려준다
  const syncText = () => { const l = S.media.filter(m => m.ed?.tx?.length && (m.ed.txv ?? '') !== txSig(m.ed, vars())); l.forEach(queue); return l.length; };
  function queue(m) { const k = key(m); if (!want.has(k)) { want.set(k, true); total++; S.adding++; } delete m.devErr; onChange(state()); run(); }
  async function run() {
    if (running) return; running = true;
    try {
      while (want.size) {
        const [k] = want.keys(); let m = S.media.find(x => x.k === k);
        if (!m) { want.delete(k); S.adding--; done++; continue; }
        const s = sig(m.ed);
        try {
          await ensure(m);
          const src = await sourceBlob(m), img = await decode(src.blob);
          const vv = vars();
          let r; try { m.ed.base = src.base; r = await sizesFrom(render(img, m.ed, { vars: vv })); m.ed.txv = txSig(m.ed, vv); } finally { img.close?.(); }
          m = S.media.find(x => x.k === k);
          if (m) {
            const n = { ...m, id: uid(), blobs: r.blobs, local: localUrls(r.blobs), w: r.w, h: r.h, sent: undefined, up: '', devErr: '' };
            if (m.recheck) { n.checked = false; delete n.recheck; }
            swap(S, m, n);
            // 만드는 동안 또 고쳤으면 한 번 더
            if (sig(n.ed) !== s) { done++; total++; onChange(state()); continue; }
          }
        } catch (e) { console.error(e); if (m) m.devErr = e.message || '보정하지 못했습니다'; }
        want.delete(k); S.adding--; done++; onChange(state());
      }
    } finally { running = false; if (!want.size) { total = done = 0; } onChange(state()); }
  }
  const idle = () => new Promise(r => { const t = () => (running || want.size ? setTimeout(t, 120) : r()); t(); });
  const retryFailed = () => S.media.filter(m => m.devErr).forEach(queue);
  return { key, edit, differs, preview, ensure, queue, state, idle, retryFailed, sourceBlob, syncText, vars };
}

// 바꿔 넣기: 저장된 사진이면 저장할 때 서버에서 지우도록 남긴다. 분류·원본·순서는 이어진다
export function swap(S, m, n) {
  const i = S.media.indexOf(m); if (i < 0) return false;
  S.media[i] = n; if (!m.blobs) S.removed.push({ id: m.id, orig: m.orig || '' });
  else if (m.local) setTimeout(() => Object.values(m.local).forEach(u => URL.revokeObjectURL(u)), 8000);
  return true;
}
export const edCopy = ed => ed ? clone(ed) : null;
