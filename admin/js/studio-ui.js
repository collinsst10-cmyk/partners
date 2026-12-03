// PHOTO STUDIO 편집 화면. 차량 등록·수정 화면의 사진(S.media)을 그대로 편집하고, 저장은 그 화면의 저장을 쓴다.
// 왼쪽 사진 목록, 가운데 큰 사진(원본 비교·원본 보기·자르기·가리기·글자 직접 편집), 오른쪽 스타일·보정·TEXT·사진 정보. 모든 결과는 원본에서 다시 만든다.
import { $, $$, html, set, raw, toast, uid, clone } from '../../js/core/util.js';
import { mediaPath } from '../../js/core/firebase.js';
import { photoLabel } from '../../js/core/shots.js';
import * as api from './api.js';
import { modal, confirmBox, sortable } from './ui.js';
import { decode } from './image.js';
import { TONE, BASIC, DETAIL, SHOW, toneOf, toneText, addTone, applyTone, render, QUALITY, logEd, suggestFrame, subjectOf, rotDims, dims, newEd } from './develop.js';
import { loadStyles, saveStyles, allStyles, findStyle, defStyle, vehicleStyle, withStyle, edCopy, snap, CATS, TYPES, typeOf, recommend, autoPick, styleName, loadTpls, saveTpls, allTpls, findTpl } from './studio-media.js';
import { FONTS, WEIGHTS, PALETTE, VAR_KEYS, KINDS, PRESET, drawLayers, boxOf, overlap, label as layerName, fresh, full, usesVars } from './studio-text.js';

const I = {
  undo: '<path d="M9 7L4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-3"/>', redo: '<path d="M15 7l4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h3"/>',
  rot: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/>', crop: '<path d="M7 3v14h14M3 7h14v14"/>', mask: '<rect x="4" y="9" width="16" height="7" rx="1.500"/><path d="M7 12.500h2M11 12.500h2M15 12.500h2"/>',
  frame: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M8 14l2.500-3 2 2 1.500-2L17 14z"/>', star: '<path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>', lock: '<rect x="6" y="11" width="12" height="9" rx="1.500"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', off: '<path d="M4 4l16 16M10 6a9 9 0 0 1 2-.5c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.700 3.300M6.500 7.500A17 17 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 4-.9"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7"/>', more: '<circle cx="5" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="19" cy="12" r="1.600"/>', warn: '<path d="M12 4L2.500 20h19zM12 10v4.500M12 17.200v.01"/>', bad: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.500v.01"/>', tx: '<path d="M5 6V4.500h14V6M12 4.500v15M9 19.500h6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', open: '<path d="M8 11V8a4 4 0 0 1 7.500-2"/><rect x="6" y="11" width="12" height="9" rx="1.500"/>',
};
const ic = k => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`);
// 등록 완성도에 쓰는 핵심 구도(좌·우 측면은 하나로 본다)
const KEY = [['f45', '전면 45도'], ['r45', '후면 45도'], ['left', '측면'], ['dash', '운전석'], ['seatf', '앞좌석'], ['display', '디스플레이']];
const ASPECT = { free: '자유', '4:3': '4:3', '16:10': '16:10', orig: '원래 비율' };
// 스타일 분류(접기·펼치기). 지금 사진 유형에 맞는 분류를 먼저 펼친다
const GROUPS = { fav: '즐겨찾기', ext: CATS.ext, int: CATS.int, special: CATS.special, promo: CATS.promo, mine: '내 스타일' };
const catFor = t => ['int', 'func', 'display'].includes(t) ? 'int' : 'ext';
// 스타일을 입힌 사본(미리보기용). 기록은 바꾸지 않는다
const styled = (ed, s) => withStyle(edCopy(ed), s, '', s.k ?? 100);
const r4 = x => Math.round(x * 10000) / 10000, rect4 = r => ({ x: r4(r.x), y: r4(r.y), w: r4(r.w), h: r4(r.h) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sgn = v => `${v > 0 ? '+' : ''}${v}`;
// 시계 방향 90도 회전에 맞춰 비율 좌표를 옮긴다(자르기·가리기가 같은 자리에 남도록)
const turnRect = r => r && { ...r, x: r4(1 - r.y - r.h), y: r4(r.x), w: r.h, h: r.w };
const isPromo = e => !!(e?.st?.promo || e?.tx?.some(L => !L.hide));

export function openStudio({ vid, S, kit, vars = () => ({}), title, at, tool, mark, save, onClose }) {
  S.media.forEach(m => kit.key(m));
  const byK = k => S.media.find(m => m.k === k), cm = () => byK(cur) || S.media[0];
  let cur = at || S.media[0]?.k, styles = { def: 'natural', fav: [], list: [] }, tpls = { def: '', fav: [], list: [] }, tpick = '', tab = 'style', mode = tool || 'view', cmp = false, orig = false, split = 50, tf = 'base';
  // hov: 마우스를 올린 스타일(가운데 사진 임시 미리보기). duo: 스타일 비교(A 지금 스타일, B duoB). opened: 펼친 분류. clip: 복사한 보정값
  let hov = '', hT = 0, duo = false, duoB = '', opened = null, clip = null, doneOpen = false, gridD = null, miniKey = '';
  const mc = new Map();
  let maskKind = 'mosaic', aspect = 'free', cr = null, live = null, geo = { GW: 1, GH: 1 }, drag = null, mini = null, base = null, sub = null, fsz = { w: 1, h: 1 }, guide = true;
  const sel = new Set(), tsel = new Set(), hist = [], fut = [], U = new Map();
  const d = modal(html`<div class="sto" id="sto">
    <header class="sto__top"><div class="sto__t"><b>사진 편집기</b><span>${title}</span></div>
      <div class="sto__acts"><button class="btn btn--icon" type="button" data-x="undo" aria-label="실행 취소" title="실행 취소 (Ctrl+Z)">${ic('undo')}</button><button class="btn btn--icon" type="button" data-x="redo" aria-label="다시 실행" title="다시 실행 (Ctrl+Y)">${ic('redo')}</button>
        <span class="sto__div"></span>
        <button class="btn" type="button" data-x="cmp" aria-pressed="false" title="원본과 보정 결과를 경계선을 끌어 비교">원본 비교</button><button class="btn" type="button" data-x="orig" aria-pressed="false" title="원본과 보정본을 바로 전환 (스페이스)">원본 보기</button>
        <button class="btn" type="button" data-x="dl" title="글자까지 넣은 지금 사진을 홍보용 이미지로 내려받기">${ic('dl')}내려받기</button>
        <span class="sto__div"></span><button class="btn" type="button" data-close title="닫기(편집 내용은 차량 화면에 남고, 차량을 저장해야 고객 화면에 반영됩니다)">닫기</button></div></header>
    <aside class="sto__list" aria-label="차량 사진"><div class="sto__lh" id="slh"></div><ol class="sto__li" id="sli"></ol></aside>
    <section class="sto__stage" aria-label="사진 편집"><div class="sto__view" id="sv"><div class="sto__frame" id="sf"></div><p class="sto__msg" id="smsg"></p></div><div class="sto__tools" id="stl"></div></section>
    <aside class="sto__side" aria-label="스타일과 보정"><div class="seg sto__tabs" role="tablist">${[['style', '스타일'], ['tone', '보정'], ['text', 'TEXT'], ['info', '사진 정보']].map(([k, l]) => html`<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`)}</div><div class="sto__panel" id="sp"></div></aside>
    <footer class="sto__foot"><span class="sto__st" id="sst" role="status"></span><span class="sto__sp"></span>
      <button class="btn" type="button" data-x="auto" title="사진 유형(외관·실내·휠·디스플레이)마다 맞는 스타일을 적용">자동 편집</button><button class="btn" type="button" data-x="applysel">선택 사진 적용</button><button class="btn" type="button" data-x="applyall">전체 적용</button>
      <button class="btn" type="button" data-x="grid" title="모든 사진의 편집 결과를 한눈에">결과 보기</button><button class="btn btn--main" type="button" data-x="save" title="편집 결과를 차량에 저장 (Ctrl+S)">저장</button></footer>
    <div class="stm" id="stm" role="menu" hidden></div>
  </div>`, 'sto-dlg');
  const q = s => $(s, d);
  const ov = document.createElement('div'); ov.className = 'sto__ov';
  const tov = document.createElement('div'); tov.className = 'stx-ov';

  /* ---------- 사진 주소 ---------- */
  const src = (m, z = 's') => { if (m.local) return html`src="${m.local[z]}"`; const p = mediaPath(vid, m.id, z); return U.has(p) ? html`src="${U.get(p)}"` : html`data-up="${p}"`; };
  const fill = r => $$('img[data-up]', r).forEach(async i => { const p = i.dataset.up; i.removeAttribute('data-up'); try { const u = await api.adminUrl(p); U.set(p, u); i.src = u; } catch { i.classList.add('is-missing'); } });

  /* ---------- 편집 기록과 실행 취소 ---------- */
  // fn이 사진의 편집 기록을 바꾸면 원본에서 다시 만들고, 바뀐 것만 실행 취소 목록에 넣는다
  function change(list, fn, label) {
    if (live) settle('보정');
    const items = [];
    for (const m of list) { const b = edCopy(kit.edit(m)); fn(m.ed, m); if (!same(b, m.ed)) { items.push({ k: m.k, b, a: edCopy(m.ed) }); if (kit.differs(b, m.ed) || m.devErr) kit.queue(m); } }
    if (!items.length) return 0;
    hist.push({ items, label }); if (hist.length > 60) hist.shift(); fut.length = 0; mark(); redraw(); return items.length;
  }
  function step(from, to, undo) {
    if (live) settle('보정');
    const e = from.pop(); if (!e) return;
    for (const it of e.items) { const m = byK(it.k); if (m) { const was = m.ed; m.ed = edCopy(undo ? it.b : it.a); if (kit.differs(was, m.ed)) kit.queue(m); } }
    const ids = new Set((cm()?.ed?.tx || []).map(L => L.id)); [...tsel].forEach(i => ids.has(i) || tsel.delete(i));
    to.push(e); mark(); redraw(); toast(`${undo ? '실행 취소' : '다시 실행'}: ${e.label}`);
  }
  // 슬라이더·글자 입력·끌기는 움직이는 동안 미리보기만 바꾸고, 손을 떼면 기록한다
  function slide(m, fn, textOnly) { if (!live || live.k !== m.k) live = { k: m.k, b: edCopy(kit.edit(m)) }; fn(m.ed); textOnly ? drawText() : paintSoon(); }
  function settle(label) {
    if (!live) return; const m = byK(live.k), b = live.b; live = null; if (!m || same(b, m.ed)) return;
    hist.push({ items: [{ k: m.k, b, a: edCopy(m.ed) }], label }); fut.length = 0; kit.queue(m); mark(); redraw();
  }

  /* ---------- 그리기 ---------- */
  function redraw() { list(); tools(); panel(); top(); paintSoon(); }
  function top() {
    q('[data-x=undo]').disabled = !hist.length; q('[data-x=redo]').disabled = !fut.length;
    $$('[data-x=cmp]', d).forEach(b => { b.setAttribute('aria-pressed', cmp); b.disabled = mode !== 'view'; });
    q('[data-x=orig]').setAttribute('aria-pressed', orig); q('[data-x=orig]').disabled = mode !== 'view';
    const s = kit.state(); set(q('#sst'), s.busy ? html`<i class="spin"></i>보정 중 ${Math.min(s.done + 1, s.total)} / ${s.total}` : s.failed ? html`<b class="bad">실패 ${s.failed}장</b> <button class="btn btn--text" type="button" data-x="retry">실패한 사진만 다시 시도</button>` : hist.length ? '모든 사진에 반영됨 · 저장하면 고객 화면에 반영' : '');
    q('[data-x=save]').disabled = s.busy;
    const e = cm()?.ed, nm = `‘${styleName(e?.st) || '원본'}’${e?.st && (e.k ?? 100) !== 100 ? ` ${e.k}%` : ''}`, n = S.media.length;
    const a = q('[data-x=applysel]'); a.textContent = sel.size ? `선택 ${sel.size}장 적용` : '선택 사진 적용'; a.disabled = !sel.size || !e; a.title = sel.size ? `지금 사진의 스타일 ${nm}을 선택한 사진에 적용` : '왼쪽 목록에서 사진을 선택하세요';
    const b = q('[data-x=applyall]'); b.textContent = `전체 ${n}장 적용`; b.disabled = !n || !e; b.title = `지금 사진의 스타일 ${nm}을 모든 사진에 적용`;
    q('[data-x=auto]').textContent = sel.size ? `선택 ${sel.size}장 자동 편집` : '자동 편집'; q('[data-x=auto]').disabled = !n;
    if (gridD?.open) gridDraw();
  }
  function list() {
    const n = S.media.length, has = k => S.media.some(m => m.shot === k || (k === 'left' && m.shot === 'right')), got = KEY.filter(([k]) => has(k));
    const bad = S.media.filter(m => m.ed?.q?.length).length, unchecked = S.media.filter(m => !m.checked).length;
    const score = n ? Math.round(got.length / KEY.length * 60 + (1 - bad / n) * 20 + (1 - unchecked / n) * 20) : 0;
    set(q('#slh'), html`<details class="sto__done" ${doneOpen ? raw('open') : ''}><summary><b>완성도 ${score}%</b><i><em style="width:${score}%"></em></i></summary>
      <p class="muted">${got.length}/${KEY.length} 핵심 구도${bad ? ` · 품질 확인 ${bad}장` : ''}${unchecked ? ` · 번호판 확인 전 ${unchecked}장` : ''}</p>
      ${got.length < KEY.length ? html`<p class="sto__miss">${KEY.filter(x => !got.includes(x)).map(([, l]) => html`<span>${l}</span>`)}</p>` : ''}</details>
      <div class="sto__selb"><label class="chk"><input type="checkbox" data-x="selall" ${sel.size && sel.size === n ? raw('checked') : ''}> ${sel.size ? `${sel.size}장` : '전체 선택'}</label>${sel.size ? html`<button class="btn btn--text" type="button" data-x="selnone">해제</button>` : ''}</div>`);
    const busyAll = kit.state().busy;
    set(q('#sli'), html`${S.media.map((m, i) => { const e = m.ed, busy = busyAll && e && !m.local, st = stateOf(m, busy); return html`<li class="sti ${m.k === cur ? 'is-cur' : ''} ${sel.has(m.k) ? 'is-sel' : ''}" data-id="${m.k}" data-st="${e?.st ? `${styleName(e.st)}${(e.k ?? 100) !== 100 ? ` ${e.k}%` : ''}` : e ? '스타일 없음' : '보정 전'}" title="${tipOf(m, i, st)}">
      <label class="sti__pick"><input type="checkbox" data-pick ${sel.has(m.k) ? raw('checked') : ''} aria-label="사진 ${i + 1} 선택"></label>
      <button type="button" class="sti__img" data-go aria-label="사진 ${i + 1} 편집" aria-current="${m.k === cur}"><img ${src(m)} alt="" draggable="false" loading="lazy"><b>${i + 1}</b></button>
      <span class="sti__ic">${i ? '' : html`<i class="is-cover" title="대표 사진">${ic('star')}</i>`}${st.fail ? html`<i class="is-bad" title="보정 실패">${ic('bad')}</i>` : busy ? html`<i class="spin" title="보정 중"></i>` : st.done ? html`<i class="is-done" title="보정 완료">${ic('check')}</i>` : ''}${e?.q?.length ? html`<i class="is-warn" title="품질 확인">${ic('warn')}</i>` : ''}${e?.tx?.length ? html`<i class="is-tx" title="글자 있음(홍보용)">${ic('tx')}</i>` : ''}${e?.own ? html`<i title="개별 편집(일괄 적용 제외)">${ic('lock')}</i>` : ''}</span>
      <button type="button" class="sti__drag" aria-label="끌어서 순서 변경" title="끌어서 순서 변경">${ic('grip')}</button></li>`; })}`);
    q('#sli').classList.toggle('has-sel', sel.size > 0); fill(q('#sli'));
  }
  // 사진 목록 아이콘과 마우스를 올렸을 때 보이는 상세
  function stateOf(m, busy) { const e = m.ed; return { fail: !!m.devErr, done: !busy && !m.devErr && !!e && !!(e.st || Object.keys(e.mn || {}).length || e.crop || e.rot || e.tilt || e.masks?.length || e.tx?.length) }; }
  function tipOf(m, i, st) {
    const e = m.ed, ty = typeOf(m);
    return [i ? `사진 ${i + 1}` : '대표 사진', photoLabel(m) || `${TYPES[ty.t]}${ty.guess ? '(추정)' : ''}`, e?.st ? `${styleName(e.st)}${(e.k ?? 100) !== 100 ? ` ${e.k}%` : ''}` : e ? '스타일 없음' : '보정 전',
      st.fail ? `보정 실패: ${m.devErr}` : '', e?.q?.length ? `품질: ${e.q.map(k => QUALITY[k][0]).join(', ')}` : '', e?.masks?.length ? `가림 ${e.masks.length}` : '', e?.tx?.length ? `TEXT ${e.tx.length}` : '', isPromo(e) ? '홍보용' : '', e?.own ? '개별 편집' : '', m.checked ? '' : '번호판 확인 전'].filter(Boolean).join(' · ');
  }
  function tools() {
    const m = cm(), e = m?.ed || newEd();
    if (!m) return set(q('#stl'), '');
    if (mode === 'crop') return set(q('#stl'), html`<div class="seg" role="group" aria-label="자르기 비율">${Object.entries(ASPECT).map(([k, l]) => html`<button type="button" data-aspect="${k}" aria-pressed="${k === aspect}">${l}</button>`)}</div>
      <span class="sto__sp"></span><button class="btn" type="button" data-t="uncrop">자르기 해제</button><button class="btn" type="button" data-t="cancel">취소</button><button class="btn btn--main" type="button" data-t="crop-ok">자르기 적용</button>`);
    if (mode === 'mask') return set(q('#stl'), html`<div class="seg" role="group" aria-label="가리는 방식">${[['mosaic', '모자이크'], ['fill', '단색']].map(([k, l]) => html`<button type="button" data-mk="${k}" aria-pressed="${k === maskKind}">${l}</button>`)}</div>
      <p class="muted">번호판·얼굴 등 가릴 부분을 끌어서 지정하세요. 원본에는 남고 고객용 사진에서만 가려집니다.</p><span class="sto__sp"></span><button class="btn btn--main" type="button" data-t="cancel">가리기 완료</button>`);
    set(q('#stl'), html`<button class="btn" type="button" data-t="rot">${ic('rot')}회전</button>
      <label class="sto__tilt"><span>수평</span><input type="range" min="-10" max="10" step="0.5" value="${e.tilt || 0}" data-tilt aria-label="수평 맞추기"><output>${sgn(e.tilt || 0)}°</output></label>
      <button class="btn" type="button" data-t="crop" aria-pressed="${!!e.crop}">${ic('crop')}자르기</button><button class="btn" type="button" data-t="frame" title="차량이 가운데 오도록 구도를 제안합니다">${ic('frame')}자동 구도</button>
      <button class="btn" type="button" data-t="mask">${ic('mask')}번호판·얼굴 가리기${e.masks?.length ? ` ${e.masks.length}` : ''}</button>
      ${S.media.indexOf(m) ? html`<button class="btn" type="button" data-t="cover">${ic('star')}대표로 지정</button>` : ''}`);
  }

  /* ---------- 오른쪽 패널 ---------- */
  const valsBox = t => html`<dl class="sto__vals" aria-label="적용된 보정 수치">${SHOW.map(k => { const v = t[k] || 0, w = Math.min(50, Math.abs(v) / Math.max(Math.abs(TONE[k][1]), TONE[k][2]) * 50); return html`<div class="${v ? '' : 'is-zero'}"><dt>${TONE[k][0]}</dt><dd><i><em class="${v < 0 ? 'is-neg' : ''}" style="width:${w}%"></em></i><b>${sgn(v)}</b></dd></div>`; })}</dl>`;
  const strength = e => html`<label class="sto__sl sto__k"><span>효과 강도 <small>원본에 가깝게 ↔ 스타일 강조</small><output>${e.st ? (e.k ?? 100) : 0}%</output></span><input type="range" min="0" max="100" step="5" value="${e.k ?? 100}" data-k ${e.st ? '' : raw('disabled')} aria-label="효과 강도"></label>`;
  const curStyle = e => findStyle(styles, e?.st?.id || 'none') || (e?.st ? { ...e.st, builtin: false } : findStyle(styles, 'none'));
  // 분류별 카드. 지금 사진 유형에 맞는 분류를 먼저, 나머지는 접어 둔다(펼친 상태는 사진을 바꿀 때까지 유지)
  function groupsOf(m) {
    const fav = new Set(styles.fav || []), all = allStyles(styles), first = catFor(typeOf(m).t), none = all.filter(s => s.id === 'none');
    const list = { fav: all.filter(s => fav.has(s.id)), ext: [...none, ...all.filter(s => s.builtin && s.cat === 'ext' && s.id !== 'none')], int: [...none, ...all.filter(s => s.builtin && s.cat === 'int')], special: all.filter(s => s.builtin && s.cat === 'special'), promo: all.filter(s => s.builtin && s.cat === 'promo'), mine: styles.list };
    const order = ['fav', first, ...['ext', 'int', 'special', 'promo', 'mine'].filter(k => k !== first)];
    if (!opened) { const cs = curStyle(m.ed); opened = new Set(['fav', first]); if (cs && !cs.builtin) opened.add('mine'); else if (cs && cs.id !== 'none') opened.add(cs.cat); }
    return order.map(k => [k, list[k]]).filter(([k, l]) => l.length || k === 'mine');
  }
  const card = (s, on, rec, fav) => html`<div class="stw ${on ? 'is-on' : ''}"><button type="button" class="stc ${on ? 'is-on' : ''}" data-style="${s.id}" role="option" aria-selected="${on}" title="${s.name}${s.en ? ` (${s.en})` : ''} · ${s.desc || toneText(s.v) || '보정값 없음'}${s.id === defStyle(styles).id ? ' · 전체 기본' : ''}${S.look.style && s.id === vehicleStyle(styles, S.look).id ? ' · 이 차량 기본' : ''}">
      <span class="stc__img"><canvas data-sp="${s.id}" width="1" height="1"></canvas>${s.thumb ? html`<img src="${s.thumb}" alt="">` : ''}${on ? html`<i class="stc__ok">${ic('check')}</i>` : ''}${rec ? html`<i class="stc__rec">추천</i>` : ''}</span><b>${s.name}</b></button>
      <button type="button" class="stc__fav ${fav ? 'is-on' : ''}" data-fav="${s.id}" aria-pressed="${fav}" aria-label="${s.name} 즐겨찾기">${ic('star')}</button><button type="button" class="stc__more" data-menu="${s.id}" aria-label="${s.name} 관리" title="스타일 관리">${ic('more')}</button></div>`;
  function panel() {
    $$('[data-tab]', d).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    const m = cm(); if (!m) return set(q('#sp'), html`<p class="muted">사진이 없습니다.</p>`);
    const e = m.ed || newEd({ ao: false });
    if (tab === 'style') {
      const fav = new Set(styles.fav || []), rec = recommend(m), ty = typeOf(m), cs = curStyle(e), on = duo && duoB ? duoB : cs?.id, bS = duoB && findStyle(styles, duoB);
      set(q('#sp'), html`
      <div class="sto__fx">
        <div class="sto__cur"><b>${styleName(e.st) || '원본'}</b>${cs?.cat === 'promo' ? html`<i class="is-p">홍보용</i>` : ''}<output>${e.st ? (e.k ?? 100) : 0}%</output></div>
        <p class="sto__desc">${e.st ? cs?.desc || toneText(e.st.v) || '보정값 없음' : '촬영한 그대로입니다. 스타일을 누르면 바로 적용됩니다.'}</p>
        <input class="sto__kr" type="range" min="0" max="100" step="5" value="${e.k ?? 100}" data-k ${e.st ? '' : raw('disabled')} aria-label="효과 강도">
        <div class="sto__cmpb"><button class="btn" type="button" data-x="cmp" aria-pressed="${cmp}" title="경계선을 끌어 원본과 비교">원본 비교</button><button class="btn" type="button" data-x="duo" aria-pressed="${duo}" title="지금 스타일(A)과 다른 스타일(B)을 나란히 비교">스타일 비교</button></div>
        ${duo ? html`<p class="sto__duo">${bS ? html`<span>A <b>${styleName(e.st) || '원본'}</b> ↔ B <b>${bS.name}</b></span><button class="btn btn--main" type="button" data-x="duoapply">B 적용</button>` : html`<span>비교할 스타일(B)을 누르세요. 적용되지 않습니다.</span>`}</p>` : ''}
      </div>
      <p class="sto__rec"><label>유형 <select data-ty aria-label="사진 유형">${ty.set ? '' : html`<option value="">${TYPES[ty.t]}${ty.guess ? '(추정)' : ''}</option>`}${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}" ${ty.set && ty.t === k ? raw('selected') : ''}>${l}</option>`)}</select></label><span>추천 <b>${rec.name}</b></span></p>
      <div class="stg" role="listbox" aria-label="스타일">${groupsOf(m).map(([k, l]) => html`<details class="stg__g" data-cat="${k}" ${opened.has(k) ? raw('open') : ''}><summary>${GROUPS[k]} <small>${l.length}</small></summary>
        ${l.length ? html`<div class="stcs">${l.map(s => card(s, s.id === on, s.id === rec.id, fav.has(s.id)))}</div>` : html`<p class="muted">보정한 뒤 아래 ‘지금 보정을 새 스타일로 저장’을 누르면 여기에 모입니다.</p>`}</details>`)}</div>
      ${cs?.cat === 'promo' ? html`<p class="sto__warn">‘${cs.name}’은 홍보용입니다. 실제 차량 상태를 보여 주는 매물 사진에는 자연스러운 계열을 권장합니다.</p>` : ''}
      <button class="btn sto__new" type="button" data-s="new">＋ 지금 보정을 새 스타일로 저장</button>
      <details class="sto__mg"><summary>새 사진 자동 적용</summary>
        <label class="f"><span>이 차량의 스타일</span><select id="vstyle"><option value="">전체 기본 따름 (${defStyle(styles).name})</option>${allStyles(styles).map(s => html`<option value="${s.id}" ${findStyle(styles, S.look.style)?.id === s.id ? raw('selected') : ''}>${s.name}</option>`)}</select><small class="hint">새로 올리는 사진에 자동 적용. 실내 사진에는 짝이 되는 실내 스타일을 씁니다. 전체 기본·즐겨찾기·이름 변경·복제·삭제는 스타일의 ⋯ 메뉴(또는 오른쪽 클릭)에서 합니다.</small></label></details>
      <p class="muted sto__note">스타일은 사진마다 사본으로 기록되어, 스타일을 고치거나 지워도 이미 적용한 사진은 바뀌지 않습니다. 모든 보정은 원본에서 다시 만들고, 차량을 저장하기 전에는 고객 화면이 바뀌지 않습니다.</p>`);
      return minis();
    }
    if (tab === 'tone') {
      const t = toneOf(e), row = k => html`<label class="sto__sl"><span>${TONE[k][0]}<output>${sgn(e.mn?.[k] || 0)}</output></span><input type="range" min="${TONE[k][1]}" max="${TONE[k][2]}" value="${e.mn?.[k] || 0}" data-tone="${k}"><small>${t[k] ? `합계 ${sgn(t[k])}` : ''}</small></label>`;
      return set(q('#sp'), html`<p class="sto__now">적용 중: <b>${e.st?.name || '스타일 없음'}</b>${e.ao ? ' + 사진별 자동 보정' : ''}</p>
        <button class="btn btn--main sto__auto" type="button" data-v="auto">자동 보정</button>
        <label class="chk"><input type="checkbox" data-v="ao" ${e.ao ? raw('checked') : ''}> 사진별 자동 보정 (밝기·대비만, 색은 그대로)</label>
        <div class="seg" role="group" aria-label="사진 종류"><button type="button" data-scene="ext" aria-pressed="${e.scene !== 'int'}">외관·야외</button><button type="button" data-scene="int" aria-pressed="${e.scene === 'int'}">실내</button></div>
        <small class="hint">${e.sceneSet ? '직접 고른 종류입니다' : '사진의 구도와 밝기로 자동 구분했습니다'}. 실내는 그림자를 더 밝게 맞춥니다.</small>
        ${strength(e)}${valsBox(toneOf(e))}
        <h4>기본 보정 <small>스타일과 자동 보정 위에 더해집니다</small></h4>${BASIC.map(row)}
        <details ${DETAIL.some(k => e.mn?.[k]) ? raw('open') : ''}><summary>세부 조정</summary>${DETAIL.map(row)}</details>
        <p class="muted">채도·색온도는 실제 차량 색이 달라 보이지 않도록 ±30까지만 바꿀 수 있습니다. 노이즈 감소는 잔물결만 펴고 흠집 같은 윤곽은 남깁니다.</p>
        <div class="sto__do"><button class="btn" type="button" data-v="copy" title="스타일·강도·자동 보정·수동 조정을 복사 (Ctrl+C). 글자·자르기·가리기는 빼고 복사합니다">보정값 복사</button><button class="btn" type="button" data-v="paste" ${clip ? '' : raw('disabled')} title="선택한 사진(없으면 지금 사진)에 붙여넣기 (Ctrl+V)">${sel.size ? `선택 ${sel.size}장에 붙여넣기` : '붙여넣기'}</button><button class="btn" type="button" data-v="mnreset">수동 조정 초기화</button><button class="btn btn--bad" type="button" data-v="restore">원본 복원</button></div>
        <label class="chk sto__own"><input type="checkbox" data-v="own" ${e.own ? raw('checked') : ''}> 개별 편집 유지 (전체·선택 적용에서 제외)</label>`);
    }
    if (tab === 'text') return textPanel(m, e);
    const lg = [...(e.log || [])].reverse(), ty = typeOf(m);
    set(q('#sp'), html`<dl class="sto__info"><dt>분류</dt><dd>${photoLabel(m) || '분류 전'}</dd><dt>사진 유형</dt><dd>${TYPES[ty.t]}${ty.guess ? ' (밝기로 추정)' : ''}</dd><dt>크기</dt><dd>${m.w && m.h ? `${m.w} x ${m.h}px` : '-'}</dd>
        <dt>원본</dt><dd>${m.file || (m.orig && e.base !== 'screen') ? '보관됨. 보정은 항상 원본에서 다시 만듭니다' : '없음. 화면용 사진에서 보정합니다'}</dd>
        <dt>구분</dt><dd>${isPromo(e) ? '홍보용(글자 또는 홍보용 스타일 포함)' : '실제 촬영 사진'}</dd></dl>
      <h4>품질 검사</h4>${e.q?.length ? html`<ul class="sto__q">${e.q.map(k => html`<li><b>${QUALITY[k][0]}</b> ${QUALITY[k][1]}</li>`)}</ul>` : html`<p class="muted">${m.ed?.au ? '문제를 찾지 못했습니다.' : '보정하면 검사합니다.'}</p>`}
      <label class="chk"><input type="checkbox" data-v="checked" ${m.checked ? raw('checked') : ''}> 번호판·얼굴 확인함</label>
      <h4>적용 이력</h4>${lg.length ? html`<ol class="sto__log">${lg.map(x => html`<li><time>${new Date(x.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>${x.t}</li>`)}</ol>` : html`<p class="muted">기록이 없습니다.</p>`}`);
  }
  // 스타일 카드: 지금 사진에 각 스타일을 적용한 모습
  function minis() {
    if (!mini) return; const m = cm();
    $$('canvas[data-sp]', d).forEach(c => {
      const s = findStyle(styles, c.dataset.sp); if (!s) return;
      const au = s.auto !== false ? m?.ed?.au : null, ck = `${miniKey}|${s.id}|${JSON.stringify(s.v)}|${JSON.stringify(au || null)}`;
      let t = mc.get(ck);
      if (!t) {
        t = document.createElement('canvas'); t.width = mini.width; t.height = mini.height; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(mini, 0, 0);
        if (s.id !== 'none') { const im = x.getImageData(0, 0, t.width, t.height); applyTone(im.data, t.width, t.height, addTone(s.v, au)); x.putImageData(im, 0, 0); }
        mc.set(ck, t); if (mc.size > 160) mc.delete(mc.keys().next().value);
      }
      c.width = t.width; c.height = t.height; c.getContext('2d').drawImage(t, 0, 0);
    });
    $$('canvas[data-tp]', d).forEach(c => { const t = findTpl(tpls, c.dataset.tp); if (!t) return; c.width = mini.width; c.height = mini.height; const x = c.getContext('2d'); x.drawImage(mini, 0, 0); drawLayers(x, full(t.layers), c.width, c.height, vars()); });
  }

  /* ---------- TEXT 패널 ---------- */
  const txOf = () => cm()?.ed?.tx || [];
  const selL = () => txOf().filter(L => tsel.has(L.id));
  function textPanel(m, e) {
    const tx = e.tx || [], one = selL().length === 1 ? selL()[0] : null, fav = new Set(tpls.fav || []), vtpl = findTpl(tpls, S.look.tpl), dtpl = findTpl(tpls, tpls.def), qt = vtpl || dtpl;
    const shownT = allTpls(tpls).filter(t => tf === 'base' ? t.builtin : tf === 'mine' ? !t.builtin : fav.has(t.id)), pt = findTpl(tpls, tpick);
    const hits = tx.filter(L => !L.hide && L.kind !== 'box' && overlap(boxOf(L, fsz.w, fsz.h, vars()), fsz.w, fsz.h, sub) > .25).length, vv = vars(), missing = VAR_KEYS.filter(k => !vv[k]);
    set(q('#sp'), html`
      <div class="stx-add" role="group" aria-label="글자 넣기">${Object.keys(PRESET).map(k => html`<button class="btn" type="button" data-tadd="${k}">+ ${KINDS[k]}</button>`)}${qt ? html`<button class="btn btn--main" type="button" data-tq title="${vtpl ? '이 차량' : '기본'} 템플릿 넣기">${qt.name} 넣기</button>` : ''}</div>
      <h4>디자인 템플릿 <small>누르면 지금 사진에 바로 적용</small></h4>
      <div class="seg stf" role="group" aria-label="템플릿 분류">${[['base', '기본 제공'], ['mine', '내 템플릿'], ['fav', '즐겨찾기']].map(([k, l]) => html`<button type="button" data-tf="${k}" aria-pressed="${k === tf}">${l}</button>`)}</div>
      <div class="stcs tpcs">${shownT.length ? shownT.map(t => html`<div class="stw"><button type="button" class="stc ${t.id === tpick ? 'is-on' : ''}" data-tpl="${t.id}"><span class="stc__img"><canvas data-tp="${t.id}" width="1" height="1"></canvas></span><b>${t.name}</b><small>${t.desc || `레이어 ${t.layers.length}개`}</small>
        <span class="stc__tags">${t.id === tpls.def ? html`<i>기본</i>` : ''}${t.id === S.look.tpl ? html`<i class="is-v">이 차량</i>` : ''}</span></button><button type="button" class="stc__fav ${fav.has(t.id) ? 'is-on' : ''}" data-tfav="${t.id}" aria-pressed="${fav.has(t.id)}" aria-label="${t.name} 즐겨찾기">${ic('star')}</button></div>`)
        : html`<p class="muted">${tf === 'mine' ? '글자를 꾸민 뒤 ‘지금 디자인을 템플릿으로 저장’을 누르면 다른 차량에서도 쓸 수 있습니다.' : '별을 눌러 자주 쓰는 템플릿을 모아 두세요.'}</p>`}</div>
      <div class="sto__do">${pt && sel.size ? html`<button class="btn" type="button" data-tt="many">‘${pt.name}’ 선택한 ${sel.size}장에 적용</button>` : ''}<button class="btn" type="button" data-tt="save" ${tx.length ? '' : raw('disabled')}>지금 디자인을 템플릿으로 저장</button></div>
      ${pt ? html`<details class="sto__mg"><summary>‘${pt.name}’ 템플릿 관리</summary><div class="sto__mgb">
        ${pt.id !== tpls.def ? html`<button class="btn" type="button" data-tt="def">기본 템플릿으로</button>` : html`<button class="btn" type="button" data-tt="undef">기본 지정 해제</button>`}
        ${pt.id !== S.look.tpl ? html`<button class="btn" type="button" data-tt="veh">이 차량 템플릿으로</button>` : html`<button class="btn" type="button" data-tt="unveh">이 차량 지정 해제</button>`}
        <button class="btn" type="button" data-tt="dup">복제</button>
        ${pt.builtin ? html`<p class="muted">기본 제공 템플릿은 복제해서 고칠 수 있습니다.</p>` : html`<button class="btn" type="button" data-tt="rename">이름 변경</button><button class="btn" type="button" data-tt="update" ${tx.length ? '' : raw('disabled')}>지금 디자인으로 수정</button><button class="btn btn--bad" type="button" data-tt="del">삭제</button>`}</div></details>` : ''}
      ${missing.length && tx.some(L => usesVars(L.text)) ? html`<p class="muted stx-miss">입력하지 않은 차량 정보(${missing.join(', ')})가 든 줄은 사진에 넣지 않습니다.</p>` : ''}
      <h4>레이어 ${tx.length}개 <small>위쪽이 맨 앞</small><label class="chk stx-gd"><input type="checkbox" data-x="guide" ${guide ? raw('checked') : ''}> 차량 영역 안내</label></h4>
      ${hits ? html`<p class="sto__warn">차량을 가리는 글자 ${hits}개. 차량 외관·상태가 보이도록 옮겨 주세요.</p>` : ''}
      ${tx.length ? html`<ol class="stx-ls">${[...tx].reverse().map(L => html`<li class="${tsel.has(L.id) ? 'is-sel' : ''} ${L.hide ? 'is-hide' : ''}" data-lid="${L.id}"><button type="button" class="stx-ls__n" data-lsel>${L.g ? html`<i class="stx-g" title="그룹">G</i>` : ''}<span>${layerName(L)}</span><small>${KINDS[L.kind]}</small></button>
        <button type="button" class="btn btn--icon" data-lo="hide" aria-pressed="${!!L.hide}" aria-label="${L.hide ? '보이기' : '숨기기'}" title="${L.hide ? '보이기' : '숨기기'}">${ic(L.hide ? 'off' : 'eye')}</button><button type="button" class="btn btn--icon" data-lo="lock" aria-pressed="${!!L.lock}" aria-label="${L.lock ? '잠금 해제' : '잠금'}" title="${L.lock ? '잠금 해제' : '잠금(실수로 옮기지 않게)'}">${ic(L.lock ? 'lock' : 'open')}</button><button type="button" class="btn btn--icon" data-lo="fwd" aria-label="앞으로" title="앞으로">${ic('up')}</button><button type="button" class="btn btn--icon" data-lo="back" aria-label="뒤로" title="뒤로">${ic('down')}</button></li>`)}</ol>
        <div class="stx-bar"><button class="btn" type="button" data-tl="dup" ${tsel.size ? '' : raw('disabled')}>복제</button><button class="btn" type="button" data-tl="group" ${tsel.size > 1 ? '' : raw('disabled')}>그룹</button><button class="btn" type="button" data-tl="ungroup" ${selL().some(L => L.g) ? '' : raw('disabled')}>그룹 해제</button><button class="btn btn--bad" type="button" data-tl="del" ${tsel.size ? '' : raw('disabled')}>삭제</button><button class="btn btn--text" type="button" data-tl="clear">모두 지우기</button></div>`
        : html`<p class="muted">위 버튼이나 템플릿으로 글자를 넣으세요. 글자는 대표 사진·홍보용 사진에만 직접 골라 넣습니다.</p>`}
      ${one ? props(one) : tsel.size > 1 ? html`<p class="muted">${tsel.size}개를 함께 선택했습니다. 사진 위에서 끌면 함께 움직입니다. 하나만 고르면 세부 설정이 열립니다.</p>` : tx.length ? html`<p class="muted">사진 위의 글자나 목록을 눌러 고르세요. Shift를 누른 채 누르면 여러 개를 고릅니다.</p>` : ''}`);
    minis();
  }
  const rng = (k, l, v, mn, mx, st = 1, out = v) => html`<label class="sto__sl"><span>${l}<output>${out}</output></span><input type="range" min="${mn}" max="${mx}" step="${st}" value="${v}" data-lp="${k}"></label>`;
  const colorRow = (k, l, v) => html`<div class="stx-col"><span>${l}</span><div class="stx-pal">${PALETTE.map(c => html`<button type="button" data-lc="${k}" data-c="${c}" style="background:${c}" aria-label="${c}" aria-pressed="${(v || '').toUpperCase() === c}"></button>`)}</div><input type="color" data-lp="${k}" value="${/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'}" aria-label="${l} 직접 고르기"><input class="stx-hex" data-lhex="${k}" value="${v}" maxlength="7" aria-label="${l} HEX" spellcheck="false"></div>`;
  function props(L) {
    const lock = L.lock, box = L.kind === 'box';
    return html`<section class="stx-p ${lock ? 'is-lock' : ''}" aria-label="선택한 글자 설정"><h4>${box ? '도형' : '선택한 글자'} <small>${KINDS[L.kind]}${lock ? ' · 잠금' : ''}</small></h4>
      ${lock ? html`<p class="muted">잠금 상태입니다. 목록의 자물쇠를 눌러 풀면 고칠 수 있습니다.</p>` : html`
      ${box ? '' : html`<label class="f"><span>문구</span><textarea rows="3" data-lp="text" id="stxt">${L.text}</textarea></label>
      <div class="stx-vars" role="group" aria-label="차량 정보 넣기">${VAR_KEYS.map(k => html`<button type="button" data-var="${k}" title="${vars()[k] || '입력하지 않음'}" class="${vars()[k] ? '' : 'is-empty'}">${k}</button>`)}</div>
      <div class="stx-row"><label class="f"><span>글꼴</span><select data-lp="font">${Object.entries(FONTS).map(([k, [n]]) => html`<option value="${k}" ${k === L.font ? raw('selected') : ''}>${n}</option>`)}</select></label><label class="f"><span>굵기</span><select data-lp="weight">${Object.entries(WEIGHTS).map(([k, n]) => html`<option value="${k}" ${+k === +L.weight ? raw('selected') : ''}>${n}</option>`)}</select></label></div>
      <div class="stx-row"><label class="f stx-size"><span>크기</span><span class="stx-num"><button type="button" class="btn" data-lstep="size:-4" aria-label="작게">−</button><input type="number" min="6" max="400" data-lp="size" value="${Math.round(L.size)}" aria-label="글자 크기"><button type="button" class="btn" data-lstep="size:4" aria-label="크게">+</button></span></label>
        <label class="chk stx-it"><input type="checkbox" data-lp="italic" ${L.italic ? raw('checked') : ''}> 기울임</label></div>
      <div class="seg" role="group" aria-label="정렬">${[['left', '좌측'], ['center', '중앙'], ['right', '우측']].map(([k, l]) => html`<button type="button" data-lal="${k}" aria-pressed="${L.align === k}">${l}</button>`)}</div>
      ${colorRow('color', '글자색', L.color)}
      ${rng('ls', '자간', L.ls, -10, 80, 1, L.ls)}${rng('lh', '행간', L.lh, .8, 2.5, .05, L.lh)}`}
      <details ${box || L.bgA > 0 ? raw('open') : ''}><summary>${box ? '색과 모양' : '배경'}</summary>${colorRow('bg', '배경색', L.bg)}${rng('bgA', '배경 투명도', L.bgA, 0, 1, .05, `${Math.round(L.bgA * 100)}%`)}${box ? '' : rng('pad', '내부 여백', L.pad, 0, 80, 1, L.pad)}${rng('rad', '모서리', L.rad, 0, 60, 1, L.rad)}
        ${box ? html`${rng('w', '너비', L.w, .01, 1, .01, `${Math.round(L.w * 100)}%`)}${rng('hh', '높이', L.hh, .002, 1, .002, `${(L.hh * 100).toFixed(1)}%`)}<label class="chk"><input type="checkbox" data-lp="grad" ${L.grad ? raw('checked') : ''}> 아래로 갈수록 짙게</label>` : rng('w', '글상자 너비', L.w, 0, 1, .01, L.w ? `${Math.round(L.w * 100)}%` : '자동')}</details>
      ${box ? '' : html`<details ${L.sw || L.shadow || L.glow ? raw('open') : ''}><summary>외곽 효과</summary>${colorRow('stroke', '테두리 색', L.stroke)}${rng('sw', '테두리 두께', L.sw, 0, 12, .5, L.sw)}${rng('shadow', '그림자', L.shadow, 0, 40, 1, L.shadow)}${rng('glow', '글로우', L.glow, 0, 40, 1, L.glow)}${colorRow('glowC', '글로우 색', L.glowC)}</details>`}
      <details open><summary>위치·회전·투명도</summary>
        <div class="stx-pos"><div class="stx-9" role="group" aria-label="빠른 위치">${[[.12, .1], [.5, .1], [.88, .1], [.12, .5], [.5, .5], [.88, .5], [.12, .9], [.5, .9], [.88, .9]].map(([x, y], i) => html`<button type="button" data-lpos="${x},${y}" aria-label="${['왼쪽 위', '위', '오른쪽 위', '왼쪽', '가운데', '오른쪽', '왼쪽 아래', '아래', '오른쪽 아래'][i]}"></button>`)}</div>
          <div class="stx-nudge" role="group" aria-label="조금씩 옮기기"><button type="button" class="btn btn--icon" data-ln="0,-1" aria-label="위로">↑</button><button type="button" class="btn btn--icon" data-ln="-1,0" aria-label="왼쪽으로">←</button><button type="button" class="btn btn--icon" data-ln="1,0" aria-label="오른쪽으로">→</button><button type="button" class="btn btn--icon" data-ln="0,1" aria-label="아래로">↓</button></div>
          <div class="stx-xy"><label>가로 <input type="number" step="0.5" data-lp="x" value="${(L.x * 100).toFixed(1)}">%</label><label>세로 <input type="number" step="0.5" data-lp="y" value="${(L.y * 100).toFixed(1)}">%</label></div></div>
        ${rng('rot', '회전', L.rot, -180, 180, 1, `${L.rot}°`)}${box ? '' : rng('op', '글자 투명도', L.op, 0, 1, .05, `${Math.round(L.op * 100)}%`)}</details>`}
      </section>`;
  }

  /* ---------- 큰 사진 ---------- */
  let tok = 0, rq = 0;
  const paintSoon = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; paint(); }); };
  async function paint() {
    const m = cm(), my = ++tok, f = q('#sf'); if (!m) { set(f, html`<p class="muted">사진이 없습니다</p>`); return; }
    let p; try { const had = !!m.ed?.au; await kit.ensure(m); p = await kit.preview(m); if (!had && my === tok) { panel(); list(); } } catch (e) { console.error(e); if (my === tok) q('#smsg').textContent = '사진을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'; return; }
    if (my !== tok || !d.open) return;
    const b = q('#sv').getBoundingClientRect(), ed0 = m.ed, full = mode !== 'view', [sw, sh] = dims(p.img), [GW, GH] = rotDims(sw, sh, ed0.rot || 0), c = (!full && ed0.crop) || { x: 0, y: 0, w: 1, h: 1 };
    const hs = !full && !orig && !cmp && (hov || (duo && duoB)) ? findStyle(styles, hov || duoB) : null, ed = hs ? styled(ed0, hs) : ed0, two = duo && hs && !full && !orig && !cmp, fast = !!(hov || live);
    geo = { GW, GH };
    const W = c.w * GW, H = c.h * GH, z = Math.min((b.width - 24) / W, (b.height - 24) / H), fw = Math.max(60, W * z), fh = Math.max(45, H * z), max = Math.min(fast ? 900 : 1600, Math.ceil(Math.max(fw, fh) * (devicePixelRatio || 1)));
    // 글자만 바뀌었으면 사진은 다시 만들지 않는다
    const key = JSON.stringify([m.k, m.orig, p.base, orig ? 'o' : toneOf(ed), ed.rot, ed.tilt, ed.crop, orig ? 0 : ed.masks, full, max, cmp, two && toneOf(ed0), Math.round(fw), Math.round(fh)]);
    if (!base || base.key !== key) {
      const pic = orig ? render(p.img, { ...ed, masks: [] }, { max, noCrop: full, plain: true, noMask: true }) : render(p.img, ed, { max, noCrop: full }); pic.className = 'sto__pic';
      const tc = document.createElement('canvas'); tc.className = 'sto__txt'; tc.width = pic.width; tc.height = pic.height;
      const o = cmp && !full && !orig ? render(p.img, { ...ed, masks: [] }, { max, plain: true, noMask: true }) : two ? render(p.img, ed0, { max }) : null; if (o) o.className = 'sto__org';
      base = { key, pic, tc, o };
      try { sub = subjectOf(p.img, ed); } catch { sub = null; }
    }
    fsz = { w: fw, h: fh }; f.style.width = fw + 'px'; f.style.height = fh + 'px';
    const kids = [base.pic, base.tc];
    const lab = t => String(html`<span>${t}</span>`);
    if (base.o) kids.push(base.o, Object.assign(document.createElement('div'), { className: 'sto__split', innerHTML: two ? lab(`A ${styleName(ed0.st) || '원본'}`) + lab(`B ${hs.name}`) : lab('원본') + lab('보정') }));
    if (full) kids.push(ov); else kids.push(tov);
    if (orig) kids.push(Object.assign(document.createElement('span'), { className: 'sto__tag', textContent: '원본' }));
    else if (hs && !two) kids.push(Object.assign(document.createElement('span'), { className: 'sto__tag is-pv', textContent: `미리보기: ${hs.name}` }));
    f.replaceChildren(...kids); if (base.o) splitAt(split); if (full) overlay(); drawText();
    q('#smsg').textContent = p.base === 'screen' ? '원본이 없어 화면용 사진에서 보정합니다' : '';
    // 카드용 작은 사진은 사진·회전·자르기가 바뀔 때만 다시 만든다
    const mk = JSON.stringify([m.k, m.orig, p.base, ed0.rot, ed0.tilt, ed0.crop, ed0.masks]);
    if (mk !== miniKey || !mini) { miniKey = mk; mini = render(p.img, { ...ed0, st: null, ao: false, mn: {}, tx: [] }, { max: 220, plain: true }); if (tab === 'style' || tab === 'text') minis(); }
  }
  function splitAt(x) { split = Math.max(0, Math.min(100, x)); const o = q('.sto__org'), s = q('.sto__split'); if (o) o.style.clipPath = `inset(0 ${100 - split}% 0 0)`; if (s) s.style.left = split + '%'; }
  // 글자: 사진 위 캔버스에 그리고, TEXT 탭에서는 선택 상자와 조절 핸들을 겹친다
  function drawText() {
    const m = cm(), c = base?.tc; if (!m || !c) return;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    if (mode === 'view' && !orig) drawLayers(x, m.ed?.tx, c.width, c.height, vars());
    const on = tab === 'text' && mode === 'view' && !orig && !cmp; tov.hidden = !on; if (!on) return;
    const W = fsz.w, H = fsz.h, vv = vars(), one = selL().length === 1;
    tov.innerHTML = (guide && sub ? `<div class="stx-guide" style="${box(sub)}"><span>차량 영역</span></div>` : '') + (m.ed?.tx || []).map(L => {
      if (L.hide) return ''; const b = boxOf(L, W, H, vv); if (!b) return '';
      const hit = guide && L.kind !== 'box' && overlap(b, W, H, sub) > .25, s = tsel.has(L.id);
      return `<div class="stx ${s ? 'is-sel' : ''} ${L.lock ? 'is-lock' : ''} ${hit ? 'is-hit' : ''}" data-l="${L.id}" style="left:${b.cx - b.w / 2}px;top:${b.cy - b.h / 2}px;width:${b.w}px;height:${b.h}px;transform:rotate(${b.rot}deg)">${s && one && !L.lock ? '<i data-h="se" title="크기"></i><i data-h="e" title="글상자 너비"></i><i data-h="r" title="회전"></i>' : ''}</div>`;
    }).join('');
  }
  // 자르기·가리기 겹침 화면
  const pct = v => `${(v * 100).toFixed(3)}%`, box = r => `left:${pct(r.x)};top:${pct(r.y)};width:${pct(r.w)};height:${pct(r.h)}`;
  function overlay() {
    const m = cm(), e = m?.ed; if (!e) return;
    if (mode === 'crop') { cr ??= { ...(e.crop || { x: 0, y: 0, w: 1, h: 1 }) }; ov.className = 'sto__ov is-crop'; ov.innerHTML = `<div class="sto__crop" style="${box(cr)}"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i><span class="sto__g"></span></div>`; }
    if (mode === 'mask') { ov.className = 'sto__ov is-mask'; ov.innerHTML = (e.masks || []).map((r, i) => `<div class="sto__mk" style="${box(r)}"><button type="button" data-unmask="${i}" aria-label="가린 부분 ${i + 1} 지우기">✕</button></div>`).join('') + (drag?.r ? `<div class="sto__mk is-new" style="${box(drag.r)}"></div>` : ''); }
  }
  const ratio = () => { const A = { '4:3': 4 / 3, '16:10': 1.6, orig: geo.GW / geo.GH }[aspect]; return A ? A * geo.GH / geo.GW : 0; };
  function fit(ax, ay, px, py) {
    let w = Math.abs(px - ax), h = Math.abs(py - ay) || 1e-6; const sx = px < ax ? -1 : 1, sy = py < ay ? -1 : 1, A = ratio();
    if (A) { if (w / h > A) h = w / A; else w = h * A; const mw = sx < 0 ? ax : 1 - ax, mh = sy < 0 ? ay : 1 - ay; if (w > mw) { w = mw; h = w / A; } if (h > mh) { h = mh; w = h * A; } }
    return { x: sx < 0 ? ax - w : ax, y: sy < 0 ? ay - h : ay, w, h };
  }
  function centered() { const A = ratio(); if (!A) return { x: 0, y: 0, w: 1, h: 1 }; let w = 1, h = w / A; if (h > 1) { h = 1; w = A; } return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }; }
  ov.addEventListener('pointerdown', e => {
    if (e.target.closest('[data-unmask]') || e.button > 0) return;
    e.preventDefault(); const R = ov.getBoundingClientRect(), pt = v => [Math.max(0, Math.min(1, (v.clientX - R.left) / R.width)), Math.max(0, Math.min(1, (v.clientY - R.top) / R.height))];
    const [x0, y0] = pt(e); ov.setPointerCapture(e.pointerId);
    if (mode === 'mask') drag = { kind: 'new', x0, y0, r: { x: x0, y: y0, w: 0, h: 0 } };
    else { const h = e.target.dataset.h, s = { ...cr }, inside = x0 > s.x && x0 < s.x + s.w && y0 > s.y && y0 < s.y + s.h; drag = { kind: h || (inside ? 'move' : 'new'), x0, y0, s }; }
    const move = v => {
      const [x, y] = pt(v);
      if (mode === 'mask') { drag.r = { x: Math.min(x0, x), y: Math.min(y0, y), w: Math.abs(x - x0), h: Math.abs(y - y0) }; return overlay(); }
      const s = drag.s;
      if (drag.kind === 'move') cr = { ...s, x: Math.max(0, Math.min(1 - s.w, s.x + x - x0)), y: Math.max(0, Math.min(1 - s.h, s.y + y - y0)) };
      else if (drag.kind === 'new') cr = fit(x0, y0, x, y);
      else { const ax = drag.kind.includes('w') ? s.x + s.w : s.x, ay = drag.kind.includes('n') ? s.y + s.h : s.y; cr = fit(ax, ay, x, y); }
      overlay();
    };
    const up = () => {
      ov.removeEventListener('pointermove', move); ov.removeEventListener('pointerup', up); ov.removeEventListener('pointercancel', up);
      if (mode === 'mask') { const r = drag.r; drag = null; if (r.w > .01 && r.h > .006) change([cm()], ed => { ed.masks = [...(ed.masks || []), { ...rect4(r), k: maskKind }]; logEd(ed, '번호판·얼굴 가리기'); }, '가리기'); else overlay(); return; }
      if (cr.w < .08 || cr.h < .08) cr = drag.s; drag = null; overlay();
    };
    ov.addEventListener('pointermove', move); ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', up);
  });
  // 글자 직접 편집: 누르면 선택(Shift: 여러 개), 끌면 이동, 핸들로 크기·너비·회전
  const mates = L => L.g ? txOf().filter(x => x.g === L.g) : [L];
  tov.addEventListener('pointerdown', e => {
    if (e.button > 0) return; if (live) settle('글자 수정');
    const t = e.target.closest('.stx'), m = cm(); if (!m) return;
    if (!t) { if (tsel.size) { tsel.clear(); panel(); drawText(); } return; }
    e.preventDefault(); const L = txOf().find(x => x.id === t.dataset.l); if (!L) return;
    const h = e.target.dataset.h;
    if (!h) { if (e.shiftKey) { const on = tsel.has(L.id); mates(L).forEach(x => on ? tsel.delete(x.id) : tsel.add(x.id)); } else if (!tsel.has(L.id)) { tsel.clear(); mates(L).forEach(x => tsel.add(x.id)); } panel(); drawText(); }
    const R = tov.getBoundingClientRect(), W = R.width, H = R.height, px = v => [(v.clientX - R.left), (v.clientY - R.top)], [sx, sy] = px(e);
    const moving = selL().filter(x => !x.lock); if (!moving.length && !h) return;
    const start = moving.map(x => ({ id: x.id, x: x.x, y: x.y })), s0 = { ...L }, cx = L.x * W, cy = L.y * H; let moved = false;
    tov.setPointerCapture(e.pointerId);
    const mv = v => {
      const [x, y] = px(v); if (!moved && Math.hypot(x - sx, y - sy) < 3) return; moved = true;
      slide(m, ed => {
        const find = id => ed.tx.find(z => z.id === id);
        if (!h) { for (const st of start) { const z = find(st.id); if (z) { z.x = r4(Math.max(0, Math.min(1, st.x + (x - sx) / W))); z.y = r4(Math.max(0, Math.min(1, st.y + (y - sy) / H))); } } return; }
        const z = find(L.id); if (!z) return;
        if (h === 'se') { const k = Math.hypot(x - cx, y - cy) / Math.max(4, Math.hypot(sx - cx, sy - cy)); z.size = Math.max(6, Math.min(400, Math.round(s0.size * k))); if (s0.kind === 'box' || s0.w) z.w = r4(Math.max(.02, Math.min(1, s0.w * k))); if (s0.kind === 'box') z.hh = r4(Math.max(.002, Math.min(1, s0.hh * k))); }
        if (h === 'e') { const a = -(s0.rot || 0) * Math.PI / 180, dx = x - cx, dy = y - cy, along = dx * Math.cos(a) - dy * Math.sin(a); z.w = r4(Math.max(.04, Math.min(1, Math.abs(along) * 2 / W))); }
        if (h === 'r') { let deg = Math.round(Math.atan2(y - cy, x - cx) * 180 / Math.PI + 90); if (deg > 180) deg -= 360; for (const sn of [-180, -90, 0, 90, 180]) if (Math.abs(deg - sn) < 4) deg = sn; z.rot = deg; }
      }, true);
    };
    const up = () => { tov.removeEventListener('pointermove', mv); tov.removeEventListener('pointerup', up); tov.removeEventListener('pointercancel', up); if (moved) settle(h === 'r' ? '글자 회전' : h ? '글자 크기' : '글자 이동'); };
    tov.addEventListener('pointermove', mv); tov.addEventListener('pointerup', up); tov.addEventListener('pointercancel', up);
  });
  tov.addEventListener('dblclick', e => { if (e.target.closest('.stx')) q('#stxt')?.focus(); });

  /* ---------- 조작 ---------- */
  const go = k => { if (!byK(k) || k === cur) return; settle('보정'); cur = k; tsel.clear(); base = null; opened = null; hov = ''; duoB = ''; if (mode !== 'view') setMode('view'); else redraw(); };
  const move = n => { const i = S.media.findIndex(m => m.k === cur), x = S.media[i + n]; if (x) go(x.k); };
  function setMode(m2) { mode = m2; cr = null; drag = null; if (m2 !== 'view') { cmp = false; orig = false; } redraw(); }
  const one = () => [cm()].filter(Boolean);
  const targets = () => sel.size ? S.media.filter(m => sel.has(m.k)) : S.media;
  // 여러 장에 적용하기 전에 결과를 썸네일로 보여 준다(앞 8장). plan: 사진별 { s 스타일, k 강도 }. 개별 편집 사진은 덮어쓸지 묻는다
  async function preview(plan, title, note, own = 0) {
    const l = [...plan.keys()].map(byK).filter(Boolean), nm = p => `${p.s.name}${p.k !== 100 ? ` ${p.k}%` : ''}`, dm = modal(html`<div class="modal__in"><h2>${title}</h2><p>${note}</p>
      <ul class="sto-bp">${l.slice(0, 8).map(m => html`<li><span class="sto-bp__i"><img ${src(m)} alt=""><canvas data-bp="${m.k}" width="1" height="1"></canvas></span><small>${nm(plan.get(m.k))}${m.ed?.own ? ' · 개별 편집' : ''}</small></li>`)}</ul>${l.length > 8 ? html`<p class="muted">외 ${l.length - 8}장</p>` : ''}
      ${own ? html`<label class="chk sto-bp__own"><input type="checkbox" data-over> 개별 편집한 사진 ${own}장도 덮어쓰기 <small class="muted">(체크하지 않으면 그대로 둡니다)</small></label>` : ''}
      <div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-ok>적용</button></div></div>`, 'modal--sm sto-bpd');
    fill(dm);
    (async () => { for (const m of l.slice(0, 8)) { try { await kit.ensure(m); const p = await kit.preview(m), pl = plan.get(m.k), ed = withStyle(edCopy(m.ed), pl.s, '', pl.k), c = render(p.img, { ...ed, tx: [] }, { max: 260 }), t = $(`canvas[data-bp="${m.k}"]`, dm); if (!t || !dm.open) return; t.width = c.width; t.height = c.height; t.getContext('2d').drawImage(c, 0, 0); t.classList.add('is-on'); } catch (e) { console.error(e); } } })();
    return new Promise(r => { let ok = false; $('[data-ok]', dm).onclick = () => { ok = true; dm.close(); }; dm.addEventListener('close', () => r(ok ? { over: !!$('[data-over]', dm)?.checked } : null)); });
  }
  async function batch(list, plan, title, note, label) {
    if (!list.length) return;
    const own = list.filter(m => m.ed?.own).length, r = await preview(plan, title, note, own); if (!r) return;
    const l = r.over ? list : list.filter(m => !m.ed?.own); if (!l.length) return toast('개별 편집 사진만 있어 바꾸지 않았습니다');
    const n = change(l, (ed, m) => { const p = plan.get(m.k); withStyle(ed, p.s, label, p.k); if (r.over) ed.own = false; }, label);
    toast(n ? `${n}장에 적용합니다. 원본에서 다시 만듭니다` : '이미 같은 스타일이 적용되어 있습니다');
  }
  // 하단 '선택 사진 적용'·'전체 적용': 지금 사진의 스타일과 강도를 그대로
  function applyCur(all) {
    const m = cm(); if (!m) return; const s = curStyle(m.ed), k = m.ed?.st ? m.ed.k ?? 100 : 100, l = (all ? S.media : S.media.filter(x => sel.has(x.k))).filter(x => x !== m);
    if (!l.length) return toast(all ? '다른 사진이 없습니다' : '왼쪽 목록에서 적용할 사진을 선택하세요');
    return batch(l, new Map(l.map(x => [x.k, { s, k }])), `‘${s.name}’${k !== 100 ? ` ${k}%` : ''} ${all ? '전체' : '선택'} 적용`, `사진 ${l.length}장에 지금 사진과 같은 스타일을 적용합니다. 각 사진의 원본에서 다시 만들고, 사진별 밝기 차이는 자동으로 맞춥니다. 글자·자르기·가리기는 그대로 둡니다.`, all ? '전체 적용' : '선택 적용');
  }
  // 하단 '자동 편집': 사진 유형별 스타일(외관·실내는 이 차량 기본 스타일과 그 실내 짝)
  async function applyAuto() {
    const l = targets(); if (!l.length) return; const b = q('[data-x=auto]'); b.disabled = true; b.textContent = '사진 분석 중';
    try { for (const m of l) await kit.ensure(m).catch(() => {}); } finally { top(); }
    const vs = vehicleStyle(styles, S.look), plan = new Map(l.map(m => [m.k, { s: autoPick(m, vs), k: 100 }])), cnt = {};
    for (const m of l) { const t = `${TYPES[typeOf(m).t]} → ${plan.get(m.k).s.name}`; cnt[t] = (cnt[t] || 0) + 1; }
    return batch(l, plan, `${sel.size ? '선택' : '전체'} 자동 편집`, `${Object.entries(cnt).map(([k, n]) => `${k} ${n}장`).join(', ')}. 유형이 틀린 사진은 스타일 탭의 ‘유형’에서 바로잡을 수 있습니다.`, '자동 편집');
  }
  // 스타일 카드를 누르면 지금 사진에 바로 적용(다른 스타일을 누르면 바꿔 끼움). 스타일 비교 중에는 B로만 고른다
  function pickStyle(id) {
    const s = findStyle(styles, id), m = cm(); if (!s || !m) return;
    clearTimeout(hT); hov = '';
    if (duo) { duoB = s.id === curStyle(m.ed)?.id ? '' : s.id; return redraw(); }
    if (change([m], ed => { withStyle(ed, s, '', s.k ?? 100); }, `${s.name} 적용`) === 0) paintSoon();
  }
  // 스타일 관리 메뉴(⋯ 또는 오른쪽 클릭)
  function openMenu(id, x, y) {
    const s = findStyle(styles, id), mn = q('#stm'); if (!s) return;
    const fav = (styles.fav || []).includes(s.id), isDef = s.id === defStyle(styles).id, isVeh = S.look.style && findStyle(styles, S.look.style)?.id === s.id;
    set(mn, html`<p class="stm__h"><b>${s.name}</b>${s.en ? html`<small>${s.en}</small>` : ''}</p>
      <button type="button" role="menuitem" data-s="fav" data-id="${s.id}">${fav ? '즐겨찾기 해제' : '즐겨찾기'}</button>
      ${isDef ? html`<p class="stm__n">전체 기본 스타일</p>` : html`<button type="button" role="menuitem" data-s="def" data-id="${s.id}">전체 기본 스타일로 지정</button>`}
      <button type="button" role="menuitem" data-s="${isVeh ? 'unveh' : 'veh'}" data-id="${s.id}">${isVeh ? '이 차량 기본 지정 해제' : '이 차량 기본 스타일로'}</button>
      <button type="button" role="menuitem" data-s="dup" data-id="${s.id}">복제</button>
      ${s.builtin ? html`<p class="stm__n">기본 제공 스타일은 복제해서 고칩니다</p>` : html`<button type="button" role="menuitem" data-s="rename" data-id="${s.id}">이름 변경</button><button type="button" role="menuitem" data-s="update" data-id="${s.id}" title="지금 사진의 스타일(강도 반영)과 수동 조정을 합쳐 이 스타일의 값으로 저장">지금 보정값으로 수정</button><button type="button" role="menuitem" data-s="thumb" data-id="${s.id}">대표 이미지로 지금 사진</button><button type="button" role="menuitem" class="is-bad" data-s="del" data-id="${s.id}">삭제</button>`}`);
    mn.hidden = false; const r = mn.getBoundingClientRect();
    mn.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`; mn.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
    $('button', mn)?.focus();
  }
  const closeMenu = () => { const mn = q('#stm'); if (mn && !mn.hidden) { mn.hidden = true; return true; } return false; };
  const ask = (title, text, def = '') => new Promise(r => {
    const m = modal(html`<form class="modal__in" method="dialog"><h2>${title}</h2><label class="f"><span>${text}</span><input name="v" maxlength="24" required value="${def}"></label><div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">확인</button></div></form>`, 'modal--sm');
    let v = null; $('form', m).onsubmit = e => { e.preventDefault(); v = e.target.v.value.trim(); m.close(); }; m.addEventListener('close', () => r(v || null)); setTimeout(() => $('input', m).select());
  });
  const thumbOf = async m => { const p = await kit.preview(m); return render(p.img, { ...m.ed, tx: [] }, { max: 240 }).toDataURL('image/jpeg', .72); };
  async function store(msg) { try { await saveStyles(styles); toast(msg, 'good'); } catch (e) { console.error(e); toast(api.errText(e), 'bad'); styles = await loadStyles(true); } redraw(); }
  async function storeT(msg) { try { await saveTpls(tpls); toast(msg, 'good'); } catch (e) { console.error(e); toast(api.errText(e), 'bad'); tpls = await loadTpls(true); } redraw(); }
  // 스타일로 저장할 값: 강도를 반영한 스타일 값 + 수동 조정
  const baked = e => addTone(Object.fromEntries(Object.entries(e?.st?.v || {}).map(([k, v]) => [k, v * (e.k ?? 100) / 100])), e?.mn);
  async function styleAct(k, id) {
    const m = cm(), ps = findStyle(styles, id) || curStyle(m?.ed);
    if (k === 'fav') { const f = new Set(styles.fav || []); f.has(ps.id) ? f.delete(ps.id) : f.add(ps.id); styles.fav = [...f]; return store(f.has(ps.id) ? `‘${ps.name}’ 즐겨찾기에 넣었습니다` : `‘${ps.name}’ 즐겨찾기에서 뺐습니다`); }
    if (k === 'veh') return vehicleStyleChange(ps.id);
    if (k === 'unveh') return vehicleStyleChange('');
    if (k === 'def') { styles.def = ps.id; return store(`전체 기본 스타일을 ‘${ps.name}’(으)로 바꿨습니다. 이미 올린 사진은 바뀌지 않습니다.`); }
    if (k === 'dup') { const n = await ask('스타일 복제', '새 스타일 이름', `${ps.name} 복사`); if (!n) return; const s = { id: 'u' + uid(8), name: n, v: addTone(ps.v), auto: ps.id !== 'none' && ps.auto !== false, cat: ps.cat || 'ext', thumb: ps.thumb || '', at: Date.now() }; styles.list.push(s); opened?.add('mine'); return store('스타일을 복제했습니다. 내 스타일에서 고칠 수 있습니다.'); }
    if (k === 'new') {
      if (!m) return; const n = await ask('새 스타일 저장', '스타일 이름', ''); if (!n) return;
      const s = { id: 'u' + uid(8), name: n, v: baked(m.ed), auto: !!m.ed?.ao, cat: m.ed?.scene === 'int' ? 'int' : 'ext', thumb: await thumbOf(m).catch(() => ''), at: Date.now() };
      styles.list.push(s); opened?.add('mine');
      // 지금 사진은 새 스타일을 쓰는 것으로 기록한다(보이는 모습은 같다)
      const ed = kit.edit(m); ed.st = snap(s); ed.mn = {}; ed.k = 100; logEd(ed, `${n} 스타일로 저장`);
      return store(`‘${n}’ 스타일을 저장했습니다. 다른 사진에도 적용할 수 있습니다.`);
    }
    if (ps.builtin) return;
    if (k === 'rename') { const n = await ask('이름 변경', '스타일 이름', ps.name); if (!n) return; ps.name = n; return store('이름을 바꿨습니다. 이미 적용한 사진의 기록은 그대로입니다.'); }
    if (k === 'update' && m) { ps.v = baked(m.ed); ps.auto = !!m.ed?.ao; return store(`‘${ps.name}’ 스타일을 고쳤습니다. 이미 적용한 사진은 바뀌지 않으며, 다시 적용해야 반영됩니다.`); }
    if (k === 'thumb' && m) { ps.thumb = await thumbOf(m).catch(() => ''); return store('대표 이미지를 바꿨습니다'); }
    if (k === 'del') {
      if (!await confirmBox('스타일 삭제', `‘${ps.name}’ 스타일을 삭제할까요? 이 스타일을 적용한 사진은 그대로 유지됩니다.`, '삭제', true)) return;
      styles.list = styles.list.filter(s => s !== ps); styles.fav = (styles.fav || []).filter(i => i !== ps.id); if (styles.def === ps.id) styles.def = 'natural'; if (S.look.style === ps.id) { S.look.style = ''; mark(); }
      return store('스타일을 삭제했습니다');
    }
  }
  // 차량 스타일을 바꾸면 기존 사진에 적용할지 묻는다(묻지 않고 소급하지 않는다)
  async function vehicleStyleChange(v) {
    S.look.style = v; mark(); const s = vehicleStyle(styles, S.look), [l, skip] = [S.media.filter(m => !m.ed?.own), S.media.filter(m => m.ed?.own).length];
    redraw(); if (!l.length) return toast(`새로 올리는 사진에 ‘${s.name}’ 스타일을 적용합니다`);
    const m = modal(html`<div class="modal__in"><h2>이 차량 스타일: ${s.name}</h2><p>새로 올리는 사진에 적용됩니다. 이미 올린 사진 ${l.length}장에도 적용할까요?${skip ? ` 개별 편집 사진 ${skip}장은 제외합니다.` : ''}</p><div class="modal__btns"><button class="btn" type="button" data-close>새 사진부터</button><button class="btn btn--main" type="button" data-ok>기존 사진에도 적용</button></div></div>`, 'modal--sm');
    $('[data-ok]', m).onclick = () => { m.close(); change(l, ed => { withStyle(ed, s, '차량 스타일'); }, `${s.name} 적용`); };
  }
  function toneAct(k, el) {
    const m = cm(); if (!m) return;
    if (k === 'auto') return change([m], ed => { ed.au = null; ed.sceneSet = false; ed.ao = true; logEd(ed, '자동 보정'); }, '자동 보정');
    if (k === 'ao') return change([m], ed => { ed.ao = el.checked; }, '자동 보정');
    if (k === 'own') return change([m], ed => { ed.own = el.checked; }, '개별 편집');
    if (k === 'mnreset') return change([m], ed => { ed.mn = {}; logEd(ed, '수동 조정 초기화'); }, '수동 조정 초기화');
    if (k === 'copy') return copyTone();
    if (k === 'paste') return pasteTone();
    if (k === 'checked') { m.checked = el.checked; mark(); return list(); }
    if (k === 'restore') return confirmBox('원본 복원', '스타일·보정·회전·자르기·글자를 모두 지우고 원본 그대로 되돌립니다. 번호판 가리기는 그대로 둡니다.', '원본 복원').then(ok => ok && change([m], ed => { const keep = { masks: ed.masks, au: ed.au, scene: ed.scene, sceneSet: ed.sceneSet, q: ed.q, sm: ed.sm, base: ed.base, log: ed.log }; Object.assign(ed, newEd({ ao: false }), keep); logEd(ed, '원본 복원'); }, '원본 복원'));
  }
  // 보정값 복사·붙여넣기: 스타일·강도·자동 보정·수동 조정만(글자·자르기·회전·가리기는 사진마다 다르므로 뺀다)
  function copyTone() { const e = cm()?.ed; if (!e) return; clip = { st: e.st && { ...e.st }, k: e.k ?? 100, ao: !!e.ao, mn: { ...(e.mn || {}) } }; toast(`보정값을 복사했습니다(${styleName(e.st) || '원본'}). 글자·자르기·가리기는 복사하지 않습니다`); if (tab === 'tone') panel(); }
  function pasteTone() {
    if (!clip) return toast('먼저 보정값을 복사하세요 (Ctrl+C)');
    const l = sel.size ? S.media.filter(x => sel.has(x.k)) : one();
    const n = change(l, ed => { ed.st = clip.st && { ...clip.st }; ed.k = clip.k; ed.ao = clip.ao; ed.mn = { ...clip.mn }; logEd(ed, '보정값 붙여넣기'); }, '보정값 붙여넣기');
    toast(n ? `${n}장에 보정값을 붙여 넣었습니다` : '이미 같은 보정입니다');
  }
  async function toolAct(k) {
    const m = cm(); if (!m) return;
    if (k === 'rot') return change([m], ed => { ed.rot = ((ed.rot || 0) + 90) % 360; ed.crop = turnRect(ed.crop); ed.masks = (ed.masks || []).map(turnRect); logEd(ed, '회전'); }, '회전');
    if (k === 'crop' || k === 'mask') return setMode(k);
    if (k === 'cancel') return setMode('view');
    if (k === 'uncrop') { cr = { x: 0, y: 0, w: 1, h: 1 }; return overlay(); }
    if (k === 'crop-ok') { const r = cr; setMode('view'); const full = r.x < .002 && r.y < .002 && r.w > .996 && r.h > .996; return change([m], ed => { ed.crop = full ? null : rect4(r); logEd(ed, full ? '자르기 해제' : '자르기'); }, '자르기'); }
    if (k === 'frame') { try { const p = await kit.preview(m), f = suggestFrame(p.img, m.ed); if (!f) return toast('지금 구도가 적당합니다'); setMode('crop'); cr = f; aspect = '4:3'; tools(); overlay(); toast('차량이 가운데 오도록 구도를 제안했습니다. 확인 후 ‘자르기 적용’을 누르세요'); } catch (e) { console.error(e); } return; }
    if (k === 'cover') { const i = S.media.indexOf(m); if (i > 0) { S.media.splice(i, 1); S.media.unshift(m); mark(); redraw(); toast('대표 사진으로 지정했습니다'); } }
  }
  /* 글자 조작 */
  function textAdd(kind) {
    const L = PRESET[kind](), m = cm(); if (!m) return;
    // 같은 자리에 겹치지 않게 조금씩 비켜 놓는다
    const n = (m.ed?.tx || []).filter(x => Math.abs(x.x - L.x) < .02 && Math.abs(x.y - L.y) < .02).length; L.y = r4(Math.min(.95, L.y + n * .06));
    change([m], ed => { ed.tx = [...(ed.tx || []), L]; logEd(ed, `${KINDS[kind]} 넣기`); }, `${KINDS[kind]} 넣기`);
    tsel.clear(); tsel.add(L.id); panel(); drawText(); if (kind !== 'mark') setTimeout(() => { const t = q('#stxt'); if (t) { t.focus(); t.select(); } });
  }
  function tplApply(t, list) {
    if (!t) return 0;
    const n = change(list, ed => { ed.tx = fresh(t.layers); logEd(ed, `${t.name} 템플릿`); }, `${t.name} 템플릿`);
    tsel.clear(); panel(); drawText(); return n;
  }
  async function tplAct(k) {
    const m = cm(), pt = findTpl(tpls, tpick), tx = m?.ed?.tx || [];
    const strip = l => clone(l).map(({ id, ...L }) => L);
    if (k === 'many' && pt) { const l = S.media.filter(x => sel.has(x.k)); if (!await confirmBox('템플릿 적용', `‘${pt.name}’ 디자인을 선택한 ${l.length}장에 넣을까요? 지금 들어 있는 글자는 바뀝니다. 차량 정보는 각 사진에 같게 들어갑니다.`, '적용')) return; const n = tplApply(pt, l); return toast(`${n}장에 ‘${pt.name}’ 디자인을 넣었습니다`); }
    if (k === 'save') { if (!tx.length) return; const n = await ask('템플릿 저장', '템플릿 이름', ''); if (!n) return; const t = { id: 't' + uid(8), name: n, layers: full(strip(tx)), at: Date.now() }; tpls.list.push(t); tpick = t.id; tf = 'mine'; return storeT(`‘${n}’ 템플릿을 저장했습니다. 다른 차량에서도 쓸 수 있습니다.`); }
    if (!pt) return;
    if (k === 'def') { tpls.def = pt.id; return storeT(`기본 템플릿을 ‘${pt.name}’(으)로 정했습니다. 자동으로 넣지는 않고 ‘넣기’ 버튼에 나옵니다.`); }
    if (k === 'undef') { tpls.def = ''; return storeT('기본 템플릿 지정을 해제했습니다'); }
    if (k === 'veh') { S.look.tpl = pt.id; mark(); redraw(); return toast(`이 차량 템플릿을 ‘${pt.name}’(으)로 정했습니다. 차량을 저장하면 기록됩니다.`); }
    if (k === 'unveh') { S.look.tpl = ''; mark(); return redraw(); }
    if (k === 'dup') { const n = await ask('템플릿 복제', '새 템플릿 이름', `${pt.name} 복사`); if (!n) return; const t = { id: 't' + uid(8), name: n, layers: full(clone(pt.layers)), at: Date.now() }; tpls.list.push(t); tpick = t.id; tf = 'mine'; return storeT('템플릿을 복제했습니다'); }
    if (pt.builtin) return;
    if (k === 'rename') { const n = await ask('이름 변경', '템플릿 이름', pt.name); if (!n) return; pt.name = n; return storeT('이름을 바꿨습니다'); }
    if (k === 'update' && tx.length) { pt.layers = full(strip(tx)); return storeT(`‘${pt.name}’ 템플릿을 지금 디자인으로 고쳤습니다. 이미 넣은 사진은 그대로입니다.`); }
    if (k === 'del') { if (!await confirmBox('템플릿 삭제', `‘${pt.name}’ 템플릿을 삭제할까요? 이미 넣은 사진의 글자는 그대로입니다.`, '삭제', true)) return; tpls.list = tpls.list.filter(t => t !== pt); if (tpls.def === pt.id) tpls.def = ''; if (S.look.tpl === pt.id) { S.look.tpl = ''; mark(); } tpick = ''; return storeT('템플릿을 삭제했습니다'); }
  }
  function layerAct(k, id) {
    const m = cm(); if (!m) return;
    const ids = id ? new Set([id]) : new Set(tsel);
    if (k === 'hide' || k === 'lock') return change([m], ed => { ed.tx = ed.tx.map(L => ids.has(L.id) ? { ...L, [k]: !L[k] } : L); }, k === 'hide' ? '숨기기' : '잠금');
    if (k === 'fwd' || k === 'back') return change([m], ed => { const a = [...ed.tx], i = a.findIndex(L => L.id === id), j = i + (k === 'fwd' ? 1 : -1); if (i < 0 || j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; ed.tx = a; }, '레이어 순서');
    if (k === 'dup') { const nw = []; change([m], ed => { const gm = {}; ed.tx = [...ed.tx, ...ed.tx.filter(L => ids.has(L.id)).map(L => { const c = { ...L, id: uid(8), x: r4(Math.min(.98, L.x + .03)), y: r4(Math.min(.98, L.y + .03)), lock: false, g: L.g ? (gm[L.g] ??= uid(6)) : '' }; nw.push(c.id); return c; })]; }, '복제'); tsel.clear(); nw.forEach(i => tsel.add(i)); return panel(), drawText(); }
    if (k === 'del') { change([m], ed => { ed.tx = ed.tx.filter(L => !ids.has(L.id)); }, '글자 삭제'); tsel.clear(); return panel(), drawText(); }
    if (k === 'group') { const g = uid(6); return change([m], ed => { ed.tx = ed.tx.map(L => ids.has(L.id) ? { ...L, g } : L); }, '그룹'); }
    if (k === 'ungroup') return change([m], ed => { ed.tx = ed.tx.map(L => ids.has(L.id) ? { ...L, g: '' } : L); }, '그룹 해제');
    if (k === 'clear') return confirmBox('글자 모두 지우기', '이 사진의 글자를 모두 지울까요? 실행 취소로 되돌릴 수 있습니다.', '지우기', true).then(ok => { if (!ok) return; change([m], ed => { ed.tx = []; logEd(ed, '글자 모두 지움'); }, '글자 모두 지움'); tsel.clear(); panel(); });
  }
  // 선택한 글자 하나의 값 바꾸기(live: 미리보기만, 손을 떼면 기록)
  const setL = (fn, now) => { const m = cm(), L = selL()[0]; if (!m || !L || L.lock) return; slide(m, ed => { const z = ed.tx.find(x => x.id === L.id); if (z) fn(z); }, true); if (now) settle('글자 수정'); };
  const lpVal = (k, el) => el.type === 'checkbox' ? el.checked : ['x', 'y'].includes(k) ? r4(Math.max(0, Math.min(100, +el.value || 0)) / 100) : ['size', 'weight', 'ls', 'lh', 'bgA', 'pad', 'rad', 'sw', 'shadow', 'glow', 'rot', 'op', 'w', 'hh'].includes(k) ? +el.value : el.value;
  function insertVar(k) {
    const t = q('#stxt'); if (!t) return; const s = t.selectionStart ?? t.value.length, e = t.selectionEnd ?? s, v = `{${k}}`;
    t.value = t.value.slice(0, s) + v + t.value.slice(e); setL(z => { z.text = t.value; if (z.kind === 'text') z.kind = 'var'; }, true);
    setTimeout(() => { const n = q('#stxt'); if (n) { n.focus(); n.setSelectionRange(s + v.length, s + v.length); } });
  }
  async function download() {
    const m = cm(); if (!m) return; const b = q('[data-x=dl]'); b.disabled = true;
    try {
      await kit.ensure(m); const s = await kit.sourceBlob(m), img = await decode(s.blob); let c; try { c = render(img, m.ed, { vars: vars(), max: 2400 }); } finally { img.close?.(); }
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `PARTNERS_${(title || 'photo').replace(/[\\/:*?"<>|\s]+/g, '_')}_${S.media.indexOf(m) + 1}.jpg`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('지금 사진을 내려받았습니다. 위치 정보 등 촬영 정보는 들어 있지 않습니다.');
    } catch (e) { console.error(e); toast('사진을 내려받지 못했습니다', 'bad'); } finally { b.disabled = false; }
  }

  /* ---------- 이벤트 ---------- */
  const doSave = async () => { settle('보정'); closeMenu(); const b = q('[data-x=save]'); if (b.disabled) return; b.disabled = true; b.textContent = '보정 마무리 중'; await kit.idle(); gridD?.close(); d.close(); return save?.(); };
  d.addEventListener('click', async e => {
    const t = e.target, c = s => t.closest(s);
    if (!c('#stm') && !c('[data-menu]')) closeMenu();
    const x = c('[data-x]')?.dataset.x;
    if (x === 'undo') return step(hist, fut, true);
    if (x === 'redo') return step(fut, hist, false);
    if (x === 'cmp') { cmp = !cmp; orig = false; if (cmp) duo = false; return redraw(); }
    if (x === 'duo') { duo = !duo; duoB = ''; if (duo) cmp = false; return redraw(); }
    if (x === 'duoapply') { const b = duoB; duo = false; duoB = ''; return pickStyle(b); }
    if (x === 'auto') return applyAuto();
    if (x === 'applysel') return applyCur(false);
    if (x === 'applyall') return applyCur(true);
    if (x === 'grid') return openGrid();
    if (x === 'orig') { orig = !orig; cmp = false; return redraw(); }
    if (x === 'dl') return download();
    if (x === 'retry') return kit.retryFailed();
    if (x === 'selnone') { sel.clear(); return redraw(); }
    if (x === 'save') return doSave();
    if (c('[data-tab]')) { settle('보정'); tab = c('[data-tab]').dataset.tab; panel(); return drawText(); }
    if (c('[data-go]')) return go(c('[data-id]').dataset.id);
    if (c('[data-fav]')) return styleAct('fav', c('[data-fav]').dataset.fav);
    if (c('[data-menu]')) { const b = c('[data-menu]'), r = b.getBoundingClientRect(); if (!q('#stm').hidden && q('#stm').dataset.for === b.dataset.menu) return closeMenu(); q('#stm').dataset.for = b.dataset.menu; return openMenu(b.dataset.menu, r.right - 200, r.bottom + 4); }
    if (c('[data-style]')) return pickStyle(c('[data-style]').dataset.style);
    if (c('[data-s]')) { const b = c('[data-s]'); closeMenu(); return styleAct(b.dataset.s, b.dataset.id); }
    if (c('button[data-v]')) return toneAct(c('button[data-v]').dataset.v);
    if (c('[data-scene]')) { const v = c('[data-scene]').dataset.scene; return change(one(), ed => { ed.scene = v; ed.sceneSet = true; ed.au = null; logEd(ed, v === 'int' ? '실내 사진으로 보정' : '외관 사진으로 보정'); }, '사진 종류'); }
    if (c('[data-t]')) return toolAct(c('[data-t]').dataset.t);
    if (c('[data-aspect]')) { aspect = c('[data-aspect]').dataset.aspect; cr = centered(); tools(); return overlay(); }
    if (c('[data-mk]')) { maskKind = c('[data-mk]').dataset.mk; return tools(); }
    if (c('[data-unmask]')) { const i = +c('[data-unmask]').dataset.unmask; return change(one(), ed => { ed.masks = ed.masks.filter((_, j) => j !== i); logEd(ed, '가리기 지움'); }, '가리기 지움'); }
    /* TEXT */
    if (c('[data-tadd]')) return textAdd(c('[data-tadd]').dataset.tadd);
    if (c('[data-tq]')) { const t2 = findTpl(tpls, S.look.tpl) || findTpl(tpls, tpls.def); tpick = t2?.id || ''; return tplApply(t2, one()); }
    if (c('[data-tf]')) { tf = c('[data-tf]').dataset.tf; return panel(); }
    if (c('[data-tfav]')) { const id = c('[data-tfav]').dataset.tfav, f = new Set(tpls.fav || []); f.has(id) ? f.delete(id) : f.add(id); tpls.fav = [...f]; return storeT(f.has(id) ? '즐겨찾기에 넣었습니다' : '즐겨찾기에서 뺐습니다'); }
    if (c('[data-tpl]')) { tpick = c('[data-tpl]').dataset.tpl; const t2 = findTpl(tpls, tpick); if (tplApply(t2, one())) toast(`‘${t2.name}’ 디자인을 넣었습니다. 실행 취소로 되돌릴 수 있습니다`); return; }
    if (c('[data-tt]')) return tplAct(c('[data-tt]').dataset.tt);
    if (c('[data-lo]')) return layerAct(c('[data-lo]').dataset.lo, c('[data-lid]').dataset.lid);
    if (c('[data-lsel]')) { const id = c('[data-lid]').dataset.lid, L = txOf().find(z => z.id === id); if (!L) return; if (e.shiftKey) { const on = tsel.has(id); mates(L).forEach(z => on ? tsel.delete(z.id) : tsel.add(z.id)); } else { tsel.clear(); mates(L).forEach(z => tsel.add(z.id)); } panel(); return drawText(); }
    if (c('[data-tl]')) return layerAct(c('[data-tl]').dataset.tl);
    if (c('[data-var]')) return insertVar(c('[data-var]').dataset.var);
    if (c('[data-lc]')) { const b = c('[data-lc]'); setL(z => { z[b.dataset.lc] = b.dataset.c; if (b.dataset.lc === 'bg' && !z.bgA) z.bgA = .8; if (b.dataset.lc === 'stroke' && !z.sw) z.sw = 2; if (b.dataset.lc === 'glowC' && !z.glow) z.glow = 12; }, true); return; }
    if (c('[data-lal]')) return setL(z => { z.align = c('[data-lal]').dataset.lal; }, true);
    if (c('[data-lstep]')) { const [k, v] = c('[data-lstep]').dataset.lstep.split(':'); return setL(z => { z[k] = Math.max(6, Math.min(400, Math.round(z[k] + +v))); }, true); }
    if (c('[data-lpos]')) { const [px, py] = c('[data-lpos]').dataset.lpos.split(',').map(Number); return setL(z => { z.x = px; z.y = py; z.align = px < .3 ? 'left' : px > .7 ? 'right' : 'center'; if (z.align !== 'center' && !z.w) { const b = boxOf(z, fsz.w, fsz.h, vars()); if (b) z.x = r4(px < .3 ? .04 + b.w / 2 / fsz.w : .96 - b.w / 2 / fsz.w); } }, true); }
    if (c('[data-ln]')) { const [dx, dy] = c('[data-ln]').dataset.ln.split(',').map(Number), m = cm(); if (!m) return; slide(m, ed => { for (const L of ed.tx) if (tsel.has(L.id) && !L.lock) { L.x = r4(Math.max(0, Math.min(1, L.x + dx * .005))); L.y = r4(Math.max(0, Math.min(1, L.y + dy * .005))); } }, true); return settle('글자 이동'); }
  });
  d.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'vstyle') return vehicleStyleChange(t.value);
    if ('ty' in t.dataset) { const v = t.value; if (!v) return; return change(one(), ed => { ed.ty = v; const sc = ['int', 'func', 'display'].includes(v) ? 'int' : 'ext'; if (ed.scene !== sc) { ed.scene = sc; ed.sceneSet = true; ed.au = null; } logEd(ed, `사진 유형: ${TYPES[v]}`); }, '사진 유형'); }
    if ('pick' in t.dataset) { const k = t.closest('[data-id]').dataset.id; t.checked ? sel.add(k) : sel.delete(k); return redraw(); }
    if (t.dataset.x === 'selall') { if (t.checked) S.media.forEach(m => sel.add(m.k)); else sel.clear(); return redraw(); }
    if (t.dataset.x === 'guide') { guide = t.checked; panel(); return drawText(); }
    if (t.matches('input[type=checkbox][data-v]')) return toneAct(t.dataset.v, t);
    if (t.dataset.lhex) { const v = t.value.trim(), h = /^#?[0-9a-f]{6}$/i.test(v) ? (v[0] === '#' ? v : '#' + v).toUpperCase() : null; if (!h) { toast('색은 #RRGGBB 형식으로 입력해 주세요', 'bad'); return panel(); } return setL(z => { z[t.dataset.lhex] = h; }, true); }
    if (t.dataset.lp) { if (t.type === 'checkbox' || t.tagName === 'SELECT' || t.type === 'number') setL(z => { z[t.dataset.lp] = lpVal(t.dataset.lp, t); }); return settle('글자 수정'); }
    if (t.dataset.tone || 'tilt' in t.dataset || 'k' in t.dataset) settle(t.dataset.tone ? TONE[t.dataset.tone][0] : 'k' in t.dataset ? '효과 강도' : '수평');
  });
  d.addEventListener('input', e => {
    const t = e.target, m = cm(); if (!m) return;
    if (t.dataset.tone) { const k = t.dataset.tone, v = +t.value; slide(m, ed => { ed.mn = { ...ed.mn, [k]: v }; if (!v) delete ed.mn[k]; }); t.previousElementSibling.querySelector('output').textContent = sgn(v); }
    if ('tilt' in t.dataset) { const v = +t.value; slide(m, ed => { ed.tilt = v; }); t.nextElementSibling.textContent = `${sgn(v)}°`; }
    if ('k' in t.dataset) { const v = +t.value; slide(m, ed => { ed.k = v; }); $$('.sto__k output, .sto__cur output', d).forEach(o => { o.textContent = `${v}%`; }); const vb = q('.sto__vals'); if (vb) vb.outerHTML = String(valsBox(toneOf(m.ed))); }
    if (t.dataset.lp && !(t.type === 'checkbox' || t.tagName === 'SELECT')) {
      if (t.type === 'number' && t.value === '') return;
      const k = t.dataset.lp, v = lpVal(k, t); setL(z => { z[k] = v; if (k === 'text' && z.kind === 'text' && usesVars(v)) z.kind = 'var'; });
      const o = t.previousElementSibling?.querySelector?.('output'); if (o && t.type === 'range') o.textContent = { bgA: `${Math.round(v * 100)}%`, op: `${Math.round(v * 100)}%`, rot: `${v}°`, w: v ? `${Math.round(v * 100)}%` : '자동', hh: `${(v * 100).toFixed(1)}%` }[k] ?? v;
    }
  });
  // 원본 비교 경계선 끌기
  q('#sf').addEventListener('pointerdown', e => {
    if (!cmp || mode !== 'view') return; const f = q('#sf'), R = f.getBoundingClientRect(), at2 = v => splitAt((v.clientX - R.left) / R.width * 100);
    at2(e); f.setPointerCapture(e.pointerId); const mv = v => at2(v), up = () => { f.removeEventListener('pointermove', mv); f.removeEventListener('pointerup', up); }; f.addEventListener('pointermove', mv); f.addEventListener('pointerup', up);
  });
  // 단축키는 편집 화면 어디서든(다른 창이 위에 떠 있으면 그 창이 먼저)
  const onKey = e => {
    if (!d.open || (e.target.closest?.('dialog') && !d.contains(e.target)) || document.querySelector('dialog.modal[open]:not(.sto-dlg)')) return;
    const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox', mod = e.ctrlKey || e.metaKey;
    if (mod && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? step(fut, hist, false) : step(hist, fut, true); }
    if (mod && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); return step(fut, hist, false); }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); return doSave(); }
    if (mod && !typing && !e.shiftKey && !e.altKey && !(tab === 'text' && tsel.size) && !String(getSelection?.() || '')) {
      if (e.key.toLowerCase() === 'c') { e.preventDefault(); return copyTone(); }
      if (e.key.toLowerCase() === 'v') { e.preventDefault(); return pasteTone(); }
    }
    if (e.key === 'Escape' && closeMenu()) { e.preventDefault(); return; }
    if (typing || e.target.type === 'range') return;
    // TEXT 탭에서 글자를 골랐으면 화살표로 옮기고 Delete로 지운다
    if (tab === 'text' && tsel.size && mode === 'view') {
      const dv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (dv) { e.preventDefault(); const m = cm(), k = e.shiftKey ? .02 : .004; slide(m, ed => { for (const L of ed.tx) if (tsel.has(L.id) && !L.lock) { L.x = r4(Math.max(0, Math.min(1, L.x + dv[0] * k))); L.y = r4(Math.max(0, Math.min(1, L.y + dv[1] * k))); } }, true); clearTimeout(nT); nT = setTimeout(() => settle('글자 이동'), 500); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return layerAct('del'); }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); return layerAct('dup'); }
      if (e.key === 'Escape') { e.preventDefault(); tsel.clear(); panel(); return drawText(); }
    }
    if (e.key === ' ' && mode === 'view' && !e.target.closest('button')) { e.preventDefault(); orig = !orig; cmp = false; return redraw(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { if (e.target.closest('.sti__drag')) return; e.preventDefault(); move(1); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { if (e.target.closest('.sti__drag')) return; e.preventDefault(); move(-1); }
  };
  document.addEventListener('keydown', onKey);
  let nT = 0;
  d.addEventListener('cancel', e => { if (!q('#stm').hidden) { e.preventDefault(); closeMenu(); } else if (duo) { e.preventDefault(); duo = false; duoB = ''; redraw(); } else if (mode !== 'view') { e.preventDefault(); setMode('view'); } else if (tab === 'text' && tsel.size) { e.preventDefault(); tsel.clear(); panel(); drawText(); } });
  d.addEventListener('pointerover', e => {
    const c = e.target.closest?.('[data-style]'); if (!c || e.pointerType === 'touch' || mode !== 'view' || orig || cmp) return;
    const id = c.dataset.style; clearTimeout(hT); if (hov === id) return; hT = setTimeout(() => { hov = id; paintSoon(); }, 60);
  });
  d.addEventListener('pointerout', e => {
    const c = e.target.closest?.('[data-style]'); if (!c || c.contains(e.relatedTarget)) return;
    clearTimeout(hT); hT = setTimeout(() => { if (hov) { hov = ''; paintSoon(); } }, 80);
  });
  d.addEventListener('contextmenu', e => { const c = e.target.closest('[data-style]'); if (!c || !e.target.closest('.sto__panel')) return; e.preventDefault(); q('#stm').dataset.for = c.dataset.style; openMenu(c.dataset.style, e.clientX, e.clientY); });
  // 접고 펼친 상태 기억(완성도·스타일 분류)
  d.addEventListener('toggle', e => { const t = e.target; if (t.classList?.contains('sto__done')) doneOpen = t.open; if (t.dataset?.cat && opened) { t.open ? opened.add(t.dataset.cat) : opened.delete(t.dataset.cat); if (t.open) minis(); } }, true);
  q('#sp').addEventListener('scroll', () => closeMenu());
  sortable(q('#sli'), '.sti', '.sti__drag', ks => { const before = S.media.map(m => m.k).join(); S.media = ks.map(byK).filter(Boolean); if (ks.join() !== before) mark(); redraw(); }, '.sti__img');
  const onResize = () => paintSoon(); addEventListener('resize', onResize);
  d.addEventListener('close', () => { clearTimeout(hT); gridD?.close(); settle('보정'); removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey); tok++; onClose?.(); });

  // 차량 정보가 바뀌어 글자가 옛 값인 사진은 열 때 다시 만든다
  if (kit.syncText()) toast('바뀐 차량 정보를 글자에 반영합니다');
  Promise.all([loadStyles(), loadTpls().catch(() => tpls)]).then(([s, t]) => { styles = s; tpls = t; redraw(); }).catch(() => redraw());
  redraw();
  return { refresh: () => { if (d.open) { list(); top(); } } };

  /* ---------- 편집 결과 한눈에 보기 ---------- */
  // 모든 사진을 격자로: 진행률, 문제 사진 고르기, 마우스를 올리면 원본, 누르면 그 사진 편집
  function openGrid() {
    if (gridD?.open) return;
    gridD = modal(html`<div class="modal__in sto-gr"><div class="sto-gr__h"><h2>편집 결과</h2><span class="sto-gr__st" id="ggs"></span><span class="sto__sp"></span>
      <button class="btn" type="button" data-gx="bad">문제 사진만 선택</button><button class="btn" type="button" data-gx="none">선택 해제</button><button class="btn" type="button" data-close>닫기</button></div>
      <ul class="sto-gr__l" id="ggl"></ul><p class="muted">마우스를 올리면 원본을 보여 줍니다. 사진을 누르면 그 사진을 편집합니다. 고른 사진은 하단 ‘선택 사진 적용’·‘자동 편집’의 대상이 됩니다.</p></div>`, 'sto-grd');
    gridD.addEventListener('click', e => {
      const g = e.target.closest('[data-gx]')?.dataset.gx;
      if (g === 'bad') { sel.clear(); S.media.filter(m => m.devErr || m.ed?.q?.length).forEach(m => sel.add(m.k)); redraw(); return gridDraw(); }
      if (g === 'none') { sel.clear(); redraw(); return gridDraw(); }
      if (g === 'retry') return kit.retryFailed();
      const it = e.target.closest('[data-gk]'); if (it && !e.target.closest('label')) { gridD.close(); go(it.dataset.gk); }
    });
    gridD.addEventListener('change', e => { const k = e.target.closest('[data-gk]')?.dataset.gk; if (!k) return; e.target.checked ? sel.add(k) : sel.delete(k); redraw(); });
    gridD.addEventListener('pointerover', async e => {
      const it = e.target.closest('[data-gk]'); if (!it || it.dataset.o) return; it.dataset.o = '1'; const m = byK(it.dataset.gk); if (!m) return;
      try { const p = await kit.preview(m), c = render(p.img, { ...(m.ed || newEd()), masks: [], tx: [] }, { max: 300, plain: true, noMask: true }); c.className = 'sto-gr__o'; $('.sto-gr__i', it)?.append(c); } catch (err) { console.error(err); }
    });
    gridD.addEventListener('close', () => { gridD = null; });
    gridDraw();
  }
  function gridDraw() {
    if (!gridD?.open) return; const s = kit.state(), busyAll = s.busy;
    set($('#ggs', gridD), html`${s.busy ? html`<i class="spin"></i>보정 중 ${Math.min(s.done + 1, s.total)} / ${s.total} <i class="sto-gr__bar"><em style="width:${s.total ? Math.round(s.done / s.total * 100) : 0}%"></em></i>` : `${S.media.length}장`}${s.failed ? html` · <b class="bad">실패 ${s.failed}장</b> <button class="btn btn--text" type="button" data-gx="retry">실패한 사진만 다시 시도</button>` : ''}${sel.size ? ` · ${sel.size}장 선택` : ''}`);
    const l = $('#ggl', gridD), keep = new Map($$('[data-gk]', l).map(li => [li.dataset.gk + '|' + li.dataset.id, $('.sto-gr__o', li)]));
    set(l, html`${S.media.map((m, i) => { const e = m.ed, busy = busyAll && e && !m.local, st = stateOf(m, busy); return html`<li class="${m.k === cur ? 'is-cur' : ''} ${sel.has(m.k) ? 'is-sel' : ''} ${st.fail || e?.q?.length ? 'is-bad' : ''}" data-gk="${m.k}" data-id="${m.id}" title="${tipOf(m, i, st)}">
      <span class="sto-gr__i"><img ${src(m)} alt=""><b>${i + 1}</b></span><label class="chk"><input type="checkbox" ${sel.has(m.k) ? raw('checked') : ''} aria-label="사진 ${i + 1} 선택"><span>${styleName(e?.st) || (e ? '원본' : '보정 전')}${e?.st && (e.k ?? 100) !== 100 ? ` ${e.k}%` : ''}</span></label>
      <span class="sti__ic">${st.fail ? html`<i class="is-bad" title="보정 실패">${ic('bad')}</i>` : busy ? html`<i class="spin"></i>` : st.done ? html`<i class="is-done">${ic('check')}</i>` : ''}${e?.q?.length ? html`<i class="is-warn" title="${e.q.map(k => QUALITY[k][0]).join(', ')}">${ic('warn')}</i>` : ''}${e?.tx?.length ? html`<i class="is-tx">${ic('tx')}</i>` : ''}</span></li>`; })}`);
    $$('[data-gk]', l).forEach(li => { const o = keep.get(li.dataset.gk + '|' + li.dataset.id); if (o) { li.dataset.o = '1'; $('.sto-gr__i', li).append(o); } });
    fill(l);
  }
}
