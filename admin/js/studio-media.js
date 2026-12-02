// PHOTO STUDIO의 사진 처리: 스타일 저장소, 원본 불러오기, 결과 만들기(순서대로 한 장씩), 실패 다시 시도.
// 결과 사진은 새 사진 번호로 바꿔 넣고(화면용 3종), 원본(originals/)은 그대로 둔다. 다시 보정할 때는 항상 원본에서 시작한다.
import { uid, clone } from '../../js/core/util.js';
import { mediaPath } from '../../js/core/firebase.js';
import { SHOTS } from '../../js/core/shots.js';
import * as api from './api.js';
import * as S_ from './suite.js';
import { decode, sizesFrom, localUrls } from './image.js';
import { addTone, newEd, logEd, analyze, autoTone, sceneOf, quality, render } from './develop.js';

/* ---------- 스타일 ---------- */
// 기본 제공 스타일은 지우거나 고칠 수 없고 복제해서 쓴다. 'none'은 보정 없이 크기만 맞춘다
export const BUILTIN = [
  { id: 'natural', name: 'Natural', desc: '색은 그대로, 사진마다 밝기만 고르게', v: {}, auto: true },
  { id: 'premium', name: 'Premium', desc: '깊은 대비와 또렷한 윤곽', v: { contrast: 14, highlights: -18, shadows: 8, saturation: 6, sharp: 25 }, auto: true },
  { id: 'clean', name: 'Clean', desc: '밝고 깨끗한 톤', v: { brightness: 10, contrast: 4, highlights: -12, shadows: 14, sharp: 15 }, auto: true },
  { id: 'interior', name: 'Interior', desc: '어두운 실내를 밝고 선명하게', v: { brightness: 8, contrast: -4, highlights: -22, shadows: 28, sharp: 12 }, auto: true },
  { id: 'none', name: '보정 안 함', desc: '촬영한 그대로, 크기만 맞춤', v: {}, auto: false },
].map(s => ({ ...s, builtin: true }));
const FIRST = 'natural';
let stylesP = null;
export const loadStyles = (fresh) => (!fresh && stylesP) || (stylesP = S_.read('appSettings', 'photoStyles').catch(() => null).then(d => ({ def: d?.def || FIRST, list: (d?.list || []).map(s => ({ ...s, v: addTone(s.v) })) })));
export async function saveStyles(st) { await S_.write(['appSettings', 'photoStyles'], { def: st.def, list: st.list.map(s => ({ id: s.id, name: s.name, v: addTone(s.v), auto: s.auto !== false, thumb: s.thumb || '', at: s.at || Date.now() })) }); stylesP = Promise.resolve(st); }
export const allStyles = st => [...BUILTIN, ...st.list];
export const findStyle = (st, id) => allStyles(st).find(s => s.id === id) || null;
// 지워진 스타일을 가리키면 처음 기본값으로
export const defStyle = st => findStyle(st, st.def) || findStyle(st, FIRST);
export const vehicleStyle = (st, look) => (look?.style && findStyle(st, look.style)) || defStyle(st);
// 사진에는 스타일의 사본을 남긴다
export const snap = s => s && s.id !== 'none' ? { id: s.id, name: s.name, v: addTone(s.v) } : null;
export function withStyle(ed, s, by = '') {
  ed.st = snap(s); ed.ao = !!s && s.id !== 'none' && s.auto !== false; ed.mn = {};
  return logEd(ed, `${s ? s.name : '보정 없음'} 스타일 적용${by ? ` (${by})` : ''}`);
}

/* ---------- 사진 ---------- */
const groupOf = m => SHOTS[m.shot]?.g || '';
// 새로 올린 사진: 분석 → 스타일과 자동 보정 → 결과 3종. 원본 파일(file)은 그대로 저장소에 보관된다
export async function freshPhoto(file, style, shot = '') {
  const img = await decode(file);
  try {
    const { st, w, h } = analyze(img), scene = sceneOf(SHOTS[shot]?.g || '', st), ed = newEd({ scene, q: quality(st, w, h) });
    ed.au = autoTone(st, scene); withStyle(ed, style, '자동');
    const r = await sizesFrom(render(img, ed));
    return { ...r, ed };
  } finally { img.close?.(); }
}

export function mediaKit({ vid, S, onChange = () => {} }) {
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
    ed.au = autoTone(st, ed.scene); ed.q = quality(st, m.w || w, m.h || h); ed.base = base;
    if (base !== 'orig') delete m.recheck;
    return ed;
  }
  // 편집 기록이 없는 예전 사진은 보정 없이 시작한다. 기록 없이 원본에서 다시 만들면 예전에 가린 부분을 알 수 없으므로 번호판 확인을 다시 받는다
  function edit(m) { if (!m.ed) { m.ed = newEd({ ao: false }); if (!m.file) m.recheck = true; } return m.ed; }

  /* 결과 만들기: 바뀐 사진을 한 장씩 원본에서 다시 만든다 */
  const want = new Map(); let running = false, total = 0, done = 0;
  const state = () => ({ busy: running || want.size > 0, total, done, failed: S.media.filter(m => m.devErr).length });
  // 결과 사진에 영향을 주는 값만 비교한다(개별 편집 표시·이력은 다시 만들 필요 없음)
  const sig = ed => JSON.stringify(ed ? [ed.st?.v, ed.ao && ed.au, ed.mn, ed.rot, ed.tilt, ed.crop, ed.masks] : null);
  const differs = (a, b) => sig(a) !== sig(b);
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
          let r; try { m.ed.base = src.base; r = await sizesFrom(render(img, m.ed)); } finally { img.close?.(); }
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
  return { key, edit, differs, preview, ensure, queue, state, idle, retryFailed, sourceBlob };
}

// 바꿔 넣기: 저장된 사진이면 저장할 때 서버에서 지우도록 남긴다. 분류·원본·순서는 이어진다
export function swap(S, m, n) {
  const i = S.media.indexOf(m); if (i < 0) return false;
  S.media[i] = n; if (!m.blobs) S.removed.push({ id: m.id, orig: m.orig || '' });
  else if (m.local) setTimeout(() => Object.values(m.local).forEach(u => URL.revokeObjectURL(u)), 8000);
  return true;
}
export const edCopy = ed => ed ? clone(ed) : null;
