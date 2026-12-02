// PHOTO STUDIO 편집 화면. 차량 등록·수정 화면의 사진(S.media)을 그대로 편집하고, 저장은 그 화면의 저장을 쓴다.
// 왼쪽 사진 목록, 가운데 큰 사진(원본 비교·자르기·가리기), 오른쪽 스타일·보정·사진 정보. 모든 결과는 원본에서 다시 만든다.
import { $, $$, html, set, raw, toast, uid } from '../../js/core/util.js';
import { mediaPath } from '../../js/core/firebase.js';
import { SHOTS, photoLabel } from '../../js/core/shots.js';
import * as api from './api.js';
import { modal, confirmBox, sortable } from './ui.js';
import { TONE, BASIC, DETAIL, toneOf, toneText, addTone, applyTone, render, QUALITY, logEd, suggestFrame, rotDims, dims, newEd } from './develop.js';
import { loadStyles, saveStyles, allStyles, findStyle, defStyle, vehicleStyle, withStyle, edCopy, snap } from './studio-media.js';

const I = {
  undo: '<path d="M9 7L4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-3"/>', redo: '<path d="M15 7l4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h3"/>',
  rot: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/>', crop: '<path d="M7 3v14h14M3 7h14v14"/>', mask: '<rect x="4" y="9" width="16" height="7" rx="1.500"/><path d="M7 12.500h2M11 12.500h2M15 12.500h2"/>',
  frame: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M8 14l2.500-3 2 2 1.500-2L17 14z"/>', star: '<path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>', lock: '<rect x="6" y="11" width="12" height="9" rx="1.500"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
};
const ic = k => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`);
// 등록 완성도에 쓰는 핵심 구도(좌·우 측면은 하나로 본다)
const KEY = [['f45', '전면 45도'], ['r45', '후면 45도'], ['left', '측면'], ['dash', '운전석'], ['seatf', '앞좌석'], ['display', '디스플레이']];
const ASPECT = { free: '자유', '4:3': '4:3', '16:10': '16:10', orig: '원래 비율' };
const r4 = x => Math.round(x * 10000) / 10000, rect4 = r => ({ x: r4(r.x), y: r4(r.y), w: r4(r.w), h: r4(r.h) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 시계 방향 90도 회전에 맞춰 비율 좌표를 옮긴다(자르기·가리기가 같은 자리에 남도록)
const turnRect = r => r && { ...r, x: r4(1 - r.y - r.h), y: r4(r.x), w: r.h, h: r.w };

export function openStudio({ vid, S, kit, title, at, tool, mark, save, onClose }) {
  S.media.forEach(m => kit.key(m));
  const byK = k => S.media.find(m => m.k === k), cm = () => byK(cur) || S.media[0];
  let cur = at || S.media[0]?.k, styles = { def: 'natural', list: [] }, pick = '', tab = 'style', mode = tool || 'view', cmp = false, split = 50;
  let maskKind = 'mosaic', aspect = 'free', cr = null, live = null, geo = { GW: 1, GH: 1 }, drag = null, mini = null;
  const sel = new Set(), hist = [], fut = [], U = new Map();
  const d = modal(html`<div class="sto" id="sto">
    <header class="sto__top"><div class="sto__t"><b>PHOTO STUDIO</b><span>${title}</span></div>
      <div class="sto__acts"><button class="btn btn--icon" type="button" data-x="undo" aria-label="실행 취소" title="실행 취소 (Ctrl+Z)">${ic('undo')}</button><button class="btn btn--icon" type="button" data-x="redo" aria-label="다시 실행" title="다시 실행 (Ctrl+Y)">${ic('redo')}</button>
        <button class="btn" type="button" data-x="cmp" aria-pressed="false" title="원본과 보정 결과를 나란히 비교">원본 비교</button><button class="btn" type="button" data-x="all" title="고른 스타일을 개별 편집 사진을 뺀 모든 사진에 적용">전체 적용</button>
        <span class="sto__st" id="sst" role="status"></span><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" data-x="save">저장</button></div></header>
    <aside class="sto__list" aria-label="차량 사진"><div class="sto__lh" id="slh"></div><ol class="sto__li" id="sli"></ol></aside>
    <section class="sto__stage" aria-label="사진 편집"><div class="sto__view" id="sv"><div class="sto__frame" id="sf"></div><p class="sto__msg" id="smsg"></p></div><div class="sto__tools" id="stl"></div></section>
    <aside class="sto__side" aria-label="스타일과 보정"><div class="seg sto__tabs" role="tablist">${[['style', '스타일'], ['tone', '보정'], ['info', '사진 정보']].map(([k, l]) => html`<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`)}</div><div class="sto__panel" id="sp"></div></aside>
  </div>`, 'sto-dlg');
  const q = s => $(s, d);
  const ov = document.createElement('div'); ov.className = 'sto__ov';

  /* ---------- 사진 주소 ---------- */
  const src = (m, z = 's') => { if (m.local) return html`src="${m.local[z]}"`; const p = mediaPath(vid, m.id, z); return U.has(p) ? html`src="${U.get(p)}"` : html`data-up="${p}"`; };
  const fill = r => $$('img[data-up]', r).forEach(async i => { const p = i.dataset.up; i.removeAttribute('data-up'); try { const u = await api.adminUrl(p); U.set(p, u); i.src = u; } catch { i.classList.add('is-missing'); } });

  /* ---------- 편집 기록과 실행 취소 ---------- */
  // fn이 사진의 편집 기록을 바꾸면 원본에서 다시 만들고, 바뀐 것만 실행 취소 목록에 넣는다
  function change(list, fn, label) {
    const items = [];
    for (const m of list) { const b = edCopy(kit.edit(m)); fn(m.ed, m); if (!same(b, m.ed)) { items.push({ k: m.k, b, a: edCopy(m.ed) }); if (kit.differs(b, m.ed) || m.devErr) kit.queue(m); } }
    if (!items.length) return 0;
    hist.push({ items, label }); if (hist.length > 60) hist.shift(); fut.length = 0; mark(); redraw(); return items.length;
  }
  function step(from, to, undo) {
    const e = from.pop(); if (!e) return;
    for (const it of e.items) { const m = byK(it.k); if (m) { const was = m.ed; m.ed = edCopy(undo ? it.b : it.a); if (kit.differs(was, m.ed)) kit.queue(m); } }
    to.push(e); mark(); redraw(); toast(`${undo ? '실행 취소' : '다시 실행'}: ${e.label}`);
  }
  // 슬라이더는 움직이는 동안 미리보기만 바꾸고, 손을 떼면 기록한다
  function slide(m, fn) { if (!live || live.k !== m.k) live = { k: m.k, b: edCopy(kit.edit(m)) }; fn(m.ed); paintSoon(); }
  function settle(label) {
    if (!live) return; const m = byK(live.k), b = live.b; live = null; if (!m || same(b, m.ed)) return;
    hist.push({ items: [{ k: m.k, b, a: edCopy(m.ed) }], label }); fut.length = 0; kit.queue(m); mark(); redraw();
  }

  /* ---------- 그리기 ---------- */
  function redraw() { list(); tools(); panel(); top(); paintSoon(); }
  function top() {
    q('[data-x=undo]').disabled = !hist.length; q('[data-x=redo]').disabled = !fut.length;
    q('[data-x=cmp]').setAttribute('aria-pressed', cmp); q('[data-x=cmp]').disabled = mode !== 'view';
    const s = kit.state(); set(q('#sst'), s.busy ? html`<i class="spin"></i>보정 중 ${Math.min(s.done + 1, s.total)} / ${s.total}` : s.failed ? html`<b class="bad">실패 ${s.failed}장</b> <button class="btn btn--text" type="button" data-x="retry">실패한 사진만 다시 시도</button>` : hist.length ? '모든 사진에 반영됨' : '');
    q('[data-x=save]').disabled = s.busy;
  }
  function list() {
    const n = S.media.length, has = k => S.media.some(m => m.shot === k || (k === 'left' && m.shot === 'right')), got = KEY.filter(([k]) => has(k));
    const bad = S.media.filter(m => m.ed?.q?.length).length, unchecked = S.media.filter(m => !m.checked).length;
    const score = n ? Math.round(got.length / KEY.length * 60 + (1 - bad / n) * 20 + (1 - unchecked / n) * 20) : 0;
    set(q('#slh'), html`<div class="sto__done"><b>등록 완성도 ${score}%</b><i><em style="width:${score}%"></em></i></div>
      <p class="muted">${got.length}/${KEY.length} 핵심 구도${bad ? ` · 품질 확인 ${bad}장` : ''}${unchecked ? ` · 번호판 확인 전 ${unchecked}장` : ''}</p>
      ${got.length < KEY.length ? html`<p class="sto__miss">${KEY.filter(x => !got.includes(x)).map(([, l]) => html`<span>${l}</span>`)}</p>` : ''}
      <div class="sto__selb"><label class="chk"><input type="checkbox" data-x="selall" ${sel.size && sel.size === n ? raw('checked') : ''}> ${sel.size ? `${sel.size}장 선택` : '여러 장 선택'}</label>${sel.size ? html`<button class="btn btn--text" type="button" data-x="selnone">해제</button>` : ''}</div>`);
    set(q('#sli'), html`${S.media.map((m, i) => { const e = m.ed, busy = kit.state().busy && e && !m.local; return html`<li class="sti ${m.k === cur ? 'is-cur' : ''} ${sel.has(m.k) ? 'is-sel' : ''}" data-id="${m.k}">
      <label class="sti__pick"><input type="checkbox" data-pick ${sel.has(m.k) ? raw('checked') : ''} aria-label="사진 ${i + 1} 선택"></label>
      <button type="button" class="sti__img" data-go aria-label="사진 ${i + 1} 편집" aria-current="${m.k === cur}"><img ${src(m)} alt="" draggable="false" loading="lazy"><b>${i ? i + 1 : '대표'}</b></button>
      <span class="sti__m"><b>${e?.st?.name || (e ? '스타일 없음' : '보정 전')}</b><small>${photoLabel(m) || '분류 전'}</small>
        <span>${m.devErr ? html`<em class="is-bad" title="${m.devErr}">보정 실패</em>` : busy ? html`<em>보정 중</em>` : ''}${e?.q?.length ? html`<em class="is-warn" title="${e.q.map(k => QUALITY[k][0]).join(', ')}">${QUALITY[e.q[0]][0]}</em>` : ''}${e?.own ? html`<em title="일괄 적용에서 제외">${ic('lock')}개별</em>` : ''}${e?.masks?.length ? html`<em>가림 ${e.masks.length}</em>` : ''}</span></span>
      <button type="button" class="sti__drag" aria-label="끌어서 순서 변경" title="끌어서 순서 변경">${ic('grip')}</button></li>`; })}`);
    fill(q('#sli'));
  }
  function tools() {
    const m = cm(), e = m?.ed || newEd();
    if (!m) return set(q('#stl'), '');
    if (mode === 'crop') return set(q('#stl'), html`<div class="seg" role="group" aria-label="자르기 비율">${Object.entries(ASPECT).map(([k, l]) => html`<button type="button" data-aspect="${k}" aria-pressed="${k === aspect}">${l}</button>`)}</div>
      <span class="sto__sp"></span><button class="btn" type="button" data-t="uncrop">자르기 해제</button><button class="btn" type="button" data-t="cancel">취소</button><button class="btn btn--main" type="button" data-t="crop-ok">자르기 적용</button>`);
    if (mode === 'mask') return set(q('#stl'), html`<div class="seg" role="group" aria-label="가리는 방식">${[['mosaic', '모자이크'], ['fill', '단색']].map(([k, l]) => html`<button type="button" data-mk="${k}" aria-pressed="${k === maskKind}">${l}</button>`)}</div>
      <p class="muted">번호판·얼굴 등 가릴 부분을 끌어서 지정하세요. 원본에는 남고 고객용 사진에서만 가려집니다.</p><span class="sto__sp"></span><button class="btn btn--main" type="button" data-t="cancel">가리기 완료</button>`);
    set(q('#stl'), html`<button class="btn" type="button" data-t="rot">${ic('rot')}회전</button>
      <label class="sto__tilt"><span>수평</span><input type="range" min="-10" max="10" step="0.5" value="${e.tilt || 0}" data-tilt aria-label="수평 맞추기"><output>${(e.tilt || 0) > 0 ? '+' : ''}${e.tilt || 0}°</output></label>
      <button class="btn" type="button" data-t="crop" aria-pressed="${!!e.crop}">${ic('crop')}자르기</button><button class="btn" type="button" data-t="frame" title="차량이 가운데 오도록 구도를 제안합니다">${ic('frame')}자동 구도</button>
      <button class="btn" type="button" data-t="mask">${ic('mask')}번호판·얼굴 가리기${e.masks?.length ? ` ${e.masks.length}` : ''}</button>
      ${S.media.indexOf(m) ? html`<button class="btn" type="button" data-t="cover">${ic('star')}대표로 지정</button>` : ''}`);
  }

  /* ---------- 오른쪽 패널 ---------- */
  function panel() {
    $$('[data-tab]', d).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    const m = cm(); if (!m) return set(q('#sp'), html`<p class="muted">사진이 없습니다.</p>`);
    const e = m.ed || newEd({ ao: false }), vs = vehicleStyle(styles, S.look), ps = findStyle(styles, pick) || vs, targets = sel.size ? S.media.filter(x => sel.has(x.k)) : S.media;
    if (tab === 'style') return set(q('#sp'), html`
      <label class="f"><span>이 차량의 스타일</span><select id="vstyle"><option value="">전체 기본 따름 (${defStyle(styles).name})</option>${allStyles(styles).map(s => html`<option value="${s.id}" ${S.look.style === s.id ? raw('selected') : ''}>${s.name}</option>`)}</select><small class="hint">새로 올리는 사진에 자동으로 적용됩니다.</small></label>
      <div class="stcs" role="listbox" aria-label="스타일">${allStyles(styles).map(s => html`<button type="button" class="stc ${s.id === ps.id ? 'is-on' : ''}" data-style="${s.id}" role="option" aria-selected="${s.id === ps.id}">
        <span class="stc__img"><canvas data-sp="${s.id}" width="1" height="1"></canvas>${s.thumb ? html`<img src="${s.thumb}" alt="" title="대표 이미지">` : ''}</span>
        <b>${s.name}</b><small>${s.desc || toneText(s.v) || '보정값 없음'}${s.auto === false || s.id === 'none' ? '' : ' · 자동 밝기'}</small>
        <span class="stc__tags">${s.id === defStyle(styles).id ? html`<i>기본</i>` : ''}${s.id === vs.id && S.look.style ? html`<i class="is-v">이 차량</i>` : ''}${e.st?.id === s.id ? html`<i class="is-cur">적용 중</i>` : ''}</span></button>`)}</div>
      <div class="sto__do"><button class="btn btn--main" type="button" data-s="one">이 사진에 적용</button><button class="btn" type="button" data-s="many">${sel.size ? `선택한 ${sel.size}장에 적용` : `전체 ${S.media.length}장에 적용`}</button></div>
      <details class="sto__mg"><summary>‘${ps.name}’ 스타일 관리</summary><div class="sto__mgb">
        ${ps.id !== defStyle(styles).id ? html`<button class="btn" type="button" data-s="def">전체 기본 스타일로 지정</button>` : html`<p class="muted">전체 기본 스타일입니다. 바꿔도 이미 올린 사진은 그대로입니다.</p>`}
        <button class="btn" type="button" data-s="dup">복제</button>
        ${ps.builtin ? html`<p class="muted">기본 제공 스타일은 복제해서 고칠 수 있습니다.</p>` : html`<button class="btn" type="button" data-s="rename">이름 변경</button><button class="btn" type="button" data-s="update" title="지금 사진의 스타일과 수동 조정을 합쳐 이 스타일의 값으로 저장">지금 보정값으로 수정</button><button class="btn" type="button" data-s="thumb">대표 이미지로 지금 사진</button><button class="btn btn--bad" type="button" data-s="del">삭제</button>`}</div></details>
      <button class="btn sto__new" type="button" data-s="new">지금 보정을 새 스타일로 저장</button>
      <p class="muted sto__note">스타일은 사진마다 사본으로 기록되어, 스타일을 고치거나 지워도 이미 적용한 사진은 바뀌지 않습니다. 개별 편집 사진은 일괄 적용에서 빠집니다${targets.some(x => x.ed?.own) ? `(지금 ${targets.filter(x => x.ed?.own).length}장)` : ''}.</p>`) && minis();
    if (tab === 'tone') {
      const t = toneOf(e), row = k => html`<label class="sto__sl"><span>${TONE[k][0]}<output>${(e.mn?.[k] || 0) > 0 ? '+' : ''}${e.mn?.[k] || 0}</output></span><input type="range" min="${TONE[k][1]}" max="${TONE[k][2]}" value="${e.mn?.[k] || 0}" data-tone="${k}"><small>${t[k] ? `합계 ${t[k] > 0 ? '+' : ''}${t[k]}` : ''}</small></label>`;
      return set(q('#sp'), html`<p class="sto__now">적용 중: <b>${e.st?.name || '스타일 없음'}</b>${e.ao ? ' + 사진별 자동 보정' : ''}</p>
        <button class="btn btn--main sto__auto" type="button" data-v="auto">자동 보정</button>
        <label class="chk"><input type="checkbox" data-v="ao" ${e.ao ? raw('checked') : ''}> 사진별 자동 보정 (밝기·대비만, 색은 그대로)</label>
        <div class="seg" role="group" aria-label="사진 종류"><button type="button" data-scene="ext" aria-pressed="${e.scene !== 'int'}">외관·야외</button><button type="button" data-scene="int" aria-pressed="${e.scene === 'int'}">실내</button></div>
        <small class="hint">${e.sceneSet ? '직접 고른 종류입니다' : '사진의 구도와 밝기로 자동 구분했습니다'}. 실내는 그림자를 더 밝게 맞춥니다.</small>
        <h4>기본 보정 <small>스타일과 자동 보정 위에 더해집니다</small></h4>${BASIC.map(row)}
        <details ${DETAIL.some(k => e.mn?.[k]) ? raw('open') : ''}><summary>세부 조정</summary>${DETAIL.map(row)}</details>
        <p class="muted">채도·색온도는 실제 차량 색이 달라 보이지 않도록 ±30까지만 바꿀 수 있습니다.</p>
        <div class="sto__do">${sel.size > 1 || (sel.size === 1 && !sel.has(m.k)) ? html`<button class="btn" type="button" data-v="copy">이 보정을 선택한 ${[...sel].filter(k => k !== m.k).length}장에 복사</button>` : ''}<button class="btn" type="button" data-v="mnreset">수동 조정 초기화</button><button class="btn btn--bad" type="button" data-v="restore">원본 복원</button></div>
        <label class="chk sto__own"><input type="checkbox" data-v="own" ${e.own ? raw('checked') : ''}> 개별 편집 유지 (전체·선택 적용에서 제외)</label>`);
    }
    const lg = [...(e.log || [])].reverse();
    set(q('#sp'), html`<dl class="sto__info"><dt>분류</dt><dd>${photoLabel(m) || '분류 전'}</dd><dt>크기</dt><dd>${m.w && m.h ? `${m.w} x ${m.h}px` : '-'}</dd>
        <dt>원본</dt><dd>${m.file || (m.orig && e.base !== 'screen') ? '보관됨. 보정은 항상 원본에서 다시 만듭니다' : '없음. 화면용 사진에서 보정합니다'}</dd></dl>
      <h4>품질 검사</h4>${e.q?.length ? html`<ul class="sto__q">${e.q.map(k => html`<li><b>${QUALITY[k][0]}</b> ${QUALITY[k][1]}</li>`)}</ul>` : html`<p class="muted">${m.ed?.au ? '문제를 찾지 못했습니다.' : '보정하면 검사합니다.'}</p>`}
      <label class="chk"><input type="checkbox" data-v="checked" ${m.checked ? raw('checked') : ''}> 번호판·얼굴 확인함</label>
      <h4>적용 이력</h4>${lg.length ? html`<ol class="sto__log">${lg.map(x => html`<li><time>${new Date(x.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>${x.t}</li>`)}</ol>` : html`<p class="muted">기록이 없습니다.</p>`}`);
  }
  // 스타일 카드: 지금 사진에 각 스타일을 적용한 모습
  function minis() {
    if (!mini) return; const m = cm();
    $$('canvas[data-sp]', d).forEach(c => { const s = findStyle(styles, c.dataset.sp); if (!s) return; c.width = mini.width; c.height = mini.height; const x = c.getContext('2d'); x.drawImage(mini, 0, 0); if (s.id === 'none') return; const im = x.getImageData(0, 0, c.width, c.height); applyTone(im.data, c.width, c.height, addTone(s.v, s.auto !== false ? m?.ed?.au : null)); x.putImageData(im, 0, 0); });
  }

  /* ---------- 큰 사진 ---------- */
  let tok = 0, rq = 0;
  const paintSoon = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; paint(); }); };
  async function paint() {
    const m = cm(), my = ++tok, f = q('#sf'); if (!m) { set(f, html`<p class="muted">사진이 없습니다</p>`); return; }
    let p; try { const had = !!m.ed?.au; await kit.ensure(m); p = await kit.preview(m); if (!had && my === tok) { panel(); list(); } } catch (e) { console.error(e); if (my === tok) q('#smsg').textContent = '사진을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'; return; }
    if (my !== tok || !d.open) return;
    const b = q('#sv').getBoundingClientRect(), ed = m.ed, full = mode !== 'view', [sw, sh] = dims(p.img), [GW, GH] = rotDims(sw, sh, ed.rot || 0), c = (!full && ed.crop) || { x: 0, y: 0, w: 1, h: 1 };
    geo = { GW, GH };
    const W = c.w * GW, H = c.h * GH, z = Math.min((b.width - 24) / W, (b.height - 24) / H), fw = Math.max(60, W * z), fh = Math.max(45, H * z), max = Math.min(1600, Math.ceil(Math.max(fw, fh) * (devicePixelRatio || 1)));
    const pic = render(p.img, ed, { max, noCrop: full }); pic.className = 'sto__pic';
    f.style.width = fw + 'px'; f.style.height = fh + 'px';
    const kids = [pic];
    if (cmp && !full) { const o = render(p.img, { ...ed, masks: [] }, { max, plain: true, noMask: true }); o.className = 'sto__org'; kids.push(o, Object.assign(document.createElement('div'), { className: 'sto__split', innerHTML: '<span>원본</span><span>보정</span>' })); }
    if (full) kids.push(ov);
    f.replaceChildren(...kids); if (cmp) splitAt(split); if (full) overlay();
    q('#smsg').textContent = p.base === 'screen' ? '원본이 없어 화면용 사진에서 보정합니다' : '';
    mini = render(p.img, { ...ed, st: null, ao: false, mn: {} }, { max: 240, plain: true }); if (tab === 'style') minis();
  }
  function splitAt(x) { split = Math.max(0, Math.min(100, x)); const o = q('.sto__org'), s = q('.sto__split'); if (o) o.style.clipPath = `inset(0 ${100 - split}% 0 0)`; if (s) s.style.left = split + '%'; }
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

  /* ---------- 조작 ---------- */
  const go = k => { if (!byK(k) || k === cur) return; settle('보정'); cur = k; if (mode !== 'view') setMode('view'); else redraw(); };
  const move = n => { const i = S.media.findIndex(m => m.k === cur), x = S.media[i + n]; if (x) go(x.k); };
  function setMode(m2) { mode = m2; cr = null; drag = null; if (m2 !== 'view') cmp = false; redraw(); }
  const one = () => [cm()].filter(Boolean);
  const many = () => { const l = sel.size ? S.media.filter(m => sel.has(m.k)) : S.media; return [l.filter(m => !m.ed?.own), l.filter(m => m.ed?.own).length]; };
  async function applyStyle(s, list, skipped = 0) {
    if (!s) return;
    if (list.length > 1 && !await confirmBox('스타일 적용', `‘${s.name}’ 스타일을 사진 ${list.length}장에 적용할까요? 각 사진의 원본에서 다시 만들고 사진별 밝기 차이는 자동으로 맞춥니다.${skipped ? ` 개별 편집 사진 ${skipped}장은 제외합니다.` : ''}`, '적용')) return;
    const n = change(list, ed => { withStyle(ed, s, list.length > 1 ? '일괄' : ''); }, `${s.name} 적용`);
    toast(n ? `${n}장에 ‘${s.name}’ 스타일을 적용합니다` : '이미 같은 스타일이 적용되어 있습니다');
  }
  const ask = (title, text, def = '') => new Promise(r => {
    const m = modal(html`<form class="modal__in" method="dialog"><h2>${title}</h2><label class="f"><span>${text}</span><input name="v" maxlength="24" required value="${def}"></label><div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">확인</button></div></form>`, 'modal--sm');
    let v = null; $('form', m).onsubmit = e => { e.preventDefault(); v = e.target.v.value.trim(); m.close(); }; m.addEventListener('close', () => r(v || null)); setTimeout(() => $('input', m).select());
  });
  const thumbOf = async m => { const p = await kit.preview(m); return render(p.img, m.ed, { max: 240 }).toDataURL('image/jpeg', .72); };
  async function store(msg) { try { await saveStyles(styles); toast(msg, 'good'); } catch (e) { console.error(e); toast(api.errText(e), 'bad'); styles = await loadStyles(true); } redraw(); }
  async function styleAct(k) {
    const m = cm(), ps = findStyle(styles, pick) || vehicleStyle(styles, S.look);
    if (k === 'one') return applyStyle(ps, one());
    if (k === 'many') { const [l, skip] = many(); return applyStyle(ps, l, skip); }
    if (k === 'def') { styles.def = ps.id; return store(`전체 기본 스타일을 ‘${ps.name}’(으)로 바꿨습니다. 이미 올린 사진은 바뀌지 않습니다.`); }
    if (k === 'dup') { const n = await ask('스타일 복제', '새 스타일 이름', `${ps.name} 복사`); if (!n) return; const s = { id: 'u' + uid(8), name: n, v: addTone(ps.v), auto: ps.id !== 'none' && ps.auto !== false, thumb: ps.thumb || '', at: Date.now() }; styles.list.push(s); pick = s.id; return store('스타일을 복제했습니다'); }
    if (k === 'new') {
      if (!m) return; const n = await ask('새 스타일 저장', '스타일 이름', ''); if (!n) return;
      const s = { id: 'u' + uid(8), name: n, v: addTone(m.ed?.st?.v, m.ed?.mn), auto: !!m.ed?.ao, thumb: await thumbOf(m).catch(() => ''), at: Date.now() };
      styles.list.push(s); pick = s.id;
      // 지금 사진은 새 스타일을 쓰는 것으로 기록한다(보이는 모습은 같다)
      const ed = kit.edit(m); ed.st = snap(s); ed.mn = {}; logEd(ed, `${n} 스타일로 저장`);
      return store(`‘${n}’ 스타일을 저장했습니다. 다른 사진에도 적용할 수 있습니다.`);
    }
    if (ps.builtin) return;
    if (k === 'rename') { const n = await ask('이름 변경', '스타일 이름', ps.name); if (!n) return; ps.name = n; return store('이름을 바꿨습니다. 이미 적용한 사진의 기록은 그대로입니다.'); }
    if (k === 'update' && m) { ps.v = addTone(m.ed?.st?.v, m.ed?.mn); ps.auto = !!m.ed?.ao; return store(`‘${ps.name}’ 스타일을 고쳤습니다. 이미 적용한 사진은 바뀌지 않으며, 다시 적용해야 반영됩니다.`); }
    if (k === 'thumb' && m) { ps.thumb = await thumbOf(m).catch(() => ''); return store('대표 이미지를 바꿨습니다'); }
    if (k === 'del') {
      if (!await confirmBox('스타일 삭제', `‘${ps.name}’ 스타일을 삭제할까요? 이 스타일을 적용한 사진은 그대로 유지됩니다.`, '삭제', true)) return;
      styles.list = styles.list.filter(s => s !== ps); if (styles.def === ps.id) styles.def = 'natural'; if (S.look.style === ps.id) { S.look.style = ''; mark(); } pick = '';
      return store('스타일을 삭제했습니다');
    }
  }
  // 차량 스타일을 바꾸면 기존 사진에 적용할지 묻는다(묻지 않고 소급하지 않는다)
  async function vehicleStyleChange(v) {
    S.look.style = v; mark(); const s = vehicleStyle(styles, S.look), [l, skip] = [S.media.filter(m => !m.ed?.own), S.media.filter(m => m.ed?.own).length];
    pick = s.id; redraw(); if (!l.length) return toast(`새로 올리는 사진에 ‘${s.name}’ 스타일을 적용합니다`);
    const m = modal(html`<div class="modal__in"><h2>이 차량 스타일: ${s.name}</h2><p>새로 올리는 사진에 적용됩니다. 이미 올린 사진 ${l.length}장에도 적용할까요?${skip ? ` 개별 편집 사진 ${skip}장은 제외합니다.` : ''}</p><div class="modal__btns"><button class="btn" type="button" data-close>새 사진부터</button><button class="btn btn--main" type="button" data-ok>기존 사진에도 적용</button></div></div>`, 'modal--sm');
    $('[data-ok]', m).onclick = () => { m.close(); change(l, ed => { withStyle(ed, s, '차량 스타일'); }, `${s.name} 적용`); };
  }
  function toneAct(k, el) {
    const m = cm(); if (!m) return;
    if (k === 'auto') return change([m], ed => { ed.au = null; ed.sceneSet = false; ed.ao = true; logEd(ed, '자동 보정'); }, '자동 보정');
    if (k === 'ao') return change([m], ed => { ed.ao = el.checked; }, '자동 보정');
    if (k === 'own') return change([m], ed => { ed.own = el.checked; }, '개별 편집');
    if (k === 'mnreset') return change([m], ed => { ed.mn = {}; logEd(ed, '수동 조정 초기화'); }, '수동 조정 초기화');
    if (k === 'copy') { const src0 = m.ed, l = S.media.filter(x => sel.has(x.k) && x !== m); return change(l, ed => { ed.st = src0.st && { ...src0.st }; ed.ao = src0.ao; ed.mn = { ...src0.mn }; logEd(ed, '다른 사진의 보정 복사'); }, '보정 복사') && toast(`${l.length}장에 같은 보정을 적용합니다`); }
    if (k === 'checked') { m.checked = el.checked; mark(); return list(); }
    if (k === 'restore') return confirmBox('원본 복원', '스타일·보정·회전·자르기를 모두 지우고 원본 그대로 되돌립니다. 번호판 가리기는 그대로 둡니다.', '원본 복원').then(ok => ok && change([m], ed => { const keep = { masks: ed.masks, au: ed.au, scene: ed.scene, sceneSet: ed.sceneSet, q: ed.q, base: ed.base, log: ed.log }; Object.assign(ed, newEd({ ao: false }), keep); logEd(ed, '원본 복원'); }, '원본 복원'));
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

  /* ---------- 이벤트 ---------- */
  d.addEventListener('click', async e => {
    const t = e.target, c = s => t.closest(s);
    const x = c('[data-x]')?.dataset.x;
    if (x === 'undo') return step(hist, fut, true);
    if (x === 'redo') return step(fut, hist, false);
    if (x === 'cmp') { cmp = !cmp; return redraw(); }
    if (x === 'all') { const s = findStyle(styles, pick) || vehicleStyle(styles, S.look), l = S.media.filter(m => !m.ed?.own); return applyStyle(s, l, S.media.length - l.length); }
    if (x === 'retry') return kit.retryFailed();
    if (x === 'selnone') { sel.clear(); return redraw(); }
    if (x === 'save') { settle('보정'); const b = q('[data-x=save]'); b.disabled = true; b.textContent = '보정 마무리 중'; await kit.idle(); d.close(); return save?.(); }
    if (c('[data-tab]')) { tab = c('[data-tab]').dataset.tab; return panel(); }
    if (c('[data-go]')) return go(c('[data-id]').dataset.id);
    if (c('[data-style]')) { pick = c('[data-style]').dataset.style; return panel(); }
    if (c('[data-s]')) return styleAct(c('[data-s]').dataset.s);
    if (c('button[data-v]')) return toneAct(c('button[data-v]').dataset.v);
    if (c('[data-scene]')) { const v = c('[data-scene]').dataset.scene; return change(one(), ed => { ed.scene = v; ed.sceneSet = true; ed.au = null; logEd(ed, v === 'int' ? '실내 사진으로 보정' : '외관 사진으로 보정'); }, '사진 종류'); }
    if (c('[data-t]')) return toolAct(c('[data-t]').dataset.t);
    if (c('[data-aspect]')) { aspect = c('[data-aspect]').dataset.aspect; cr = centered(); tools(); return overlay(); }
    if (c('[data-mk]')) { maskKind = c('[data-mk]').dataset.mk; return tools(); }
    if (c('[data-unmask]')) { const i = +c('[data-unmask]').dataset.unmask; return change(one(), ed => { ed.masks = ed.masks.filter((_, j) => j !== i); logEd(ed, '가리기 지움'); }, '가리기 지움'); }
  });
  d.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'vstyle') return vehicleStyleChange(t.value);
    if ('pick' in t.dataset) { const k = t.closest('[data-id]').dataset.id; t.checked ? sel.add(k) : sel.delete(k); return redraw(); }
    if (t.dataset.x === 'selall') { if (t.checked) S.media.forEach(m => sel.add(m.k)); else sel.clear(); return redraw(); }
    if (t.matches('input[type=checkbox][data-v]')) return toneAct(t.dataset.v, t);
    if (t.dataset.tone || 'tilt' in t.dataset) settle(t.dataset.tone ? TONE[t.dataset.tone][0] : '수평');
  });
  d.addEventListener('input', e => {
    const t = e.target, m = cm(); if (!m) return;
    if (t.dataset.tone) { const k = t.dataset.tone, v = +t.value; slide(m, ed => { ed.mn = { ...ed.mn, [k]: v }; if (!v) delete ed.mn[k]; }); t.previousElementSibling.querySelector('output').textContent = `${v > 0 ? '+' : ''}${v}`; }
    if ('tilt' in t.dataset) { const v = +t.value; slide(m, ed => { ed.tilt = v; }); t.nextElementSibling.textContent = `${v > 0 ? '+' : ''}${v}°`; }
  });
  // 원본 비교 경계선 끌기
  q('#sf').addEventListener('pointerdown', e => {
    if (!cmp || mode !== 'view') return; const f = q('#sf'), R = f.getBoundingClientRect(), at2 = v => splitAt((v.clientX - R.left) / R.width * 100);
    at2(e); f.setPointerCapture(e.pointerId); const mv = v => at2(v), up = () => { f.removeEventListener('pointermove', mv); f.removeEventListener('pointerup', up); }; f.addEventListener('pointermove', mv); f.addEventListener('pointerup', up);
  });
  d.addEventListener('keydown', e => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox', mod = e.ctrlKey || e.metaKey;
    if (mod && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? step(fut, hist, false) : step(hist, fut, true); }
    if (mod && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); return step(fut, hist, false); }
    if (typing || e.target.type === 'range') return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { if (e.target.closest('.sti__drag')) return; e.preventDefault(); move(1); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { if (e.target.closest('.sti__drag')) return; e.preventDefault(); move(-1); }
  });
  d.addEventListener('cancel', e => { if (mode !== 'view') { e.preventDefault(); setMode('view'); } });
  sortable(q('#sli'), '.sti', '.sti__drag', ks => { const before = S.media.map(m => m.k).join(); S.media = ks.map(byK).filter(Boolean); if (ks.join() !== before) mark(); redraw(); });
  const onResize = () => paintSoon(); addEventListener('resize', onResize);
  d.addEventListener('close', () => { settle('보정'); removeEventListener('resize', onResize); tok++; onClose?.(); });

  loadStyles().then(s => { styles = s; pick = vehicleStyle(styles, S.look).id; redraw(); }).catch(() => redraw());
  redraw();
  return { refresh: () => { if (d.open) { list(); top(); } } };
}
