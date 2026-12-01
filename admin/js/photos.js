// 차량 사진 탭: 대표 사진, 권장 촬영 구도, 전체 사진 관리
// S 는 편집기와 함께 쓰는 상태 { media, removed, adding, pending }. media 의 순서가 곧 고객 화면의 순서이고 첫 장이 대표 사진이다
import { $, $$, html, set, raw, uid, toast } from '../../js/core/util.js';
import { PHOTO_CATS } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import { SHOTS, SHOT_GROUPS, FLAW, shotOf, isFlaw, unsorted, photoLabel, recommended } from '../../js/core/shots.js';
import * as api from './api.js';
import { sizesFrom, localUrls, decode, rotate, fileHash, draw as drawTo } from './image.js';
import { modal, confirmBox, sortable } from './ui.js';
import { art } from './shotart.js';

const I = {
  star: '<path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  rot: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/>', del: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  up: '<path d="M12 16V5M7.500 9.500L12 5l4.500 4.500M5 16v3h14v-3"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
};
const icon = k => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`);
const isImg = f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

export function photoPanel({ box, vid, S, mark, changed, retry }) {
  const el = s => $(s, box), idOf = t => t.closest('[data-id]')?.dataset.id, byId = id => S.media.find(m => m.id === id);
  const sel = new Set(); let group = 'ext', preset = '';

  /* 주소: 새 사진은 이 기기의 파일, 저장한 사진은 관리자용 주소(한 번 받은 주소는 다시 쓴다) */
  const U = new Map();
  const src = (m, z) => { if (m.local) return html`src="${m.local[z]}"`; const p = mediaPath(vid, m.id, z); return U.has(p) ? html`src="${U.get(p)}"` : html`data-up="${p}"`; };
  const fill = r => $$('img[data-up]', r).forEach(async i => { const p = i.dataset.up; i.removeAttribute('data-up'); try { const u = await api.adminUrl(p); U.set(p, u); i.src = u; } catch { i.classList.add('is-missing'); } });

  /* 분류: 구도를 고르면 고객 화면의 분류도 함께 정해진다 */
  const value = m => shotOf(m) ? 's:' + m.shot : unsorted(m) ? '' : 'c:' + m.category;
  const setValue = (m, v) => { const s = SHOTS[v.slice(2)]; if (v.startsWith('s:') && s) { m.shot = v.slice(2); m.category = s.cat; } else { m.shot = ''; m.category = v.startsWith('c:') ? v.slice(2) : '기타'; } };
  const cls = (m, attrs) => { const v = m ? value(m) : '', o = (k, l) => html`<option value="${k}" ${k === v ? raw('selected') : ''}>${l}</option>`; return html`<select ${raw(attrs)} aria-label="사진 분류">${o('', m ? '분류 선택' : '선택한 사진 분류')}
    ${Object.entries(SHOT_GROUPS).map(([g, n]) => html`<optgroup label="${n}">${Object.entries(SHOTS).filter(([, s]) => s.g === g).map(([k, s]) => o('s:' + k, s.label))}</optgroup>`)}
    <optgroup label="구도 없이 분류">${PHOTO_CATS.filter(c => c !== '기타').map(c => o('c:' + c, c))}${o('s:misc', SHOTS.misc.label)}</optgroup></select>`; };
  const pickFiles = k => { preset = k || ''; el('#files').click(); };

  /* ---------- 그리기 ---------- */
  function shell() {
    set(el('#p-photo'), html`<div class="pht" id="pht">
      <input type="file" id="files" accept="image/*" multiple class="sr" tabindex="-1" aria-label="사진 선택"><input type="file" id="cam" accept="image/*" capture="environment" class="sr" tabindex="-1" aria-label="카메라">
      <div class="pht__top"><section class="cov" id="cov" aria-label="대표 사진"></section><section class="gd" id="gd" aria-label="권장 촬영 구도"></section></div>
      <section aria-label="전체 사진"><div class="phead"><b id="pcount"></b><p class="muted" id="prog" role="status"></p><div class="phead__b" id="ptools"></div></div>
        <div class="selbar" id="selbar" hidden></div><div class="photos" id="photos"></div></section></div>`);
    el('#files').onchange = el('#cam').onchange = e => { addFiles([...e.target.files], preset); preset = ''; e.target.value = ''; };
    const pht = el('#pht'), hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    let deep = 0; const over = on => { pht.classList.toggle('is-over', on); if (!on) { deep = 0; $$('.is-target', pht).forEach(x => x.classList.remove('is-target')); } };
    pht.ondragenter = e => { if (hasFiles(e)) { e.preventDefault(); deep++; over(true); } };
    pht.ondragleave = e => { if (hasFiles(e) && --deep <= 0) over(false); };
    pht.ondragover = e => { if (!hasFiles(e)) return; e.preventDefault(); const t = e.target.closest('[data-shot]'); $$('.is-target', pht).forEach(x => x !== t && x.classList.remove('is-target')); t?.classList.add('is-target'); };
    pht.ondrop = e => { if (!hasFiles(e)) return; e.preventDefault(); const t = e.target.closest('[data-shot]'); over(false); addFiles([...e.dataTransfer.files], t?.dataset.shot); };
    sortable(el('#photos'), '.ph-i', '.ph-i__drag', ids => { const before = S.media.map(m => m.id).join(); S.media = ids.map(byId); if (ids.join() !== before) mark(); draw(); }, '.ph-i__zoom');
    bind(el('#p-photo')); draw();
  }
  function cover() {
    const m = S.media[0], r = m && m.w && m.h ? m.w / m.h : 0;
    if (!m) return set(el('#cov'), html`<button type="button" class="drop" id="drop" data-add>${icon('up')}<b>사진을 끌어다 놓거나 눌러서 선택</b><span>대표 사진은 차량 전체가 보이는 전면 45도 사진을 권장합니다</span></button><div class="cov__b"><button class="btn cam" type="button" data-cam>카메라로 촬영</button></div>`);
    const tips = [!m.actual && '예시 이미지는 대표 사진으로 공개할 수 없습니다.', r && r < 1.1 && '세로 사진은 목록에서 차량이 잘립니다. 가로 사진을 권장합니다.', r > 1.62 && '가로로 긴 사진이라 목록에서 양옆이 잘립니다. 4:3 사진을 권장합니다.', m.w && Math.max(m.w, m.h) < 1400 && '해상도가 낮아 크게 보면 흐릴 수 있습니다.', m.shot !== 'f45' && !unsorted(m) && '차량 전체가 보이는 전면 45도 사진을 권장합니다.'].filter(Boolean);
    set(el('#cov'), html`<div class="cov__img" data-id="${m.id}"><button type="button" data-pa="zoom" aria-label="대표 사진 확대"><img ${src(m, 'm')} alt=""></button><b class="ph-i__cover">대표</b></div>
      <div class="cov__b"><button class="btn" type="button" data-change>대표 사진 변경</button>
        <div class="cov__crops" aria-label="고객 화면에서 보이는 모양"><figure><span style="aspect-ratio:16/10"><img ${src(m, 's')} alt=""></span><figcaption>차량 목록</figcaption></figure><figure><span style="aspect-ratio:4/3" class="${r && (r < 1 || r > 1.55) ? 'is-fit' : ''}"><img ${src(m, 's')} alt=""></span><figcaption>상세 페이지</figcaption></figure></div></div>
      ${tips.length ? html`<ul class="cov__tips">${tips.slice(0, 2).map(t => html`<li>${t}</li>`)}</ul>` : ''}`);
    fill(el('#cov'));
  }
  function guide() {
    const by = k => S.media.filter(m => m.shot === k), of = g => Object.keys(SHOTS).filter(k => SHOTS[k].g === g), done = g => of(g).filter(k => by(k).length).length;
    set(el('#gd'), html`<div class="gd__h"><h3>권장 촬영 구도</h3><div class="seg" role="group" aria-label="구도 분류">${Object.entries(SHOT_GROUPS).map(([g, n]) => html`<button type="button" data-gd="${g}" aria-pressed="${g === group}">${n} <small>${g === 'cond' ? S.media.filter(isFlaw).length || '' : `${done(g)}/${of(g).length}`}</small></button>`)}</div></div>
      <div class="gd__g">${of(group).map(k => { const p = by(k); return html`<button type="button" class="gd__i ${p.length ? 'is-done' : ''}" data-shot="${k}" aria-label="${SHOTS[k].label} ${p.length ? `등록됨 ${p.length}장` : '사진 추가'}"><span class="gd__p">${p.length ? html`<img ${src(p[0], 's')} alt=""><i>${icon('ok')}</i>${p.length > 1 ? html`<em>${p.length}</em>` : ''}` : raw(art(k))}</span><span>${SHOTS[k].label}</span></button>`; })}</div>
      <p class="muted">${group === 'cond' ? '확인한 부분만 등록하고 설명을 적어 주세요. 사진이 없어도 ‘하자 없음’으로 표시되지 않습니다.' : '모두 찍지 않아도 됩니다. 빈 칸을 누르면 그 구도로 사진을 추가합니다.'}</p>`);
    fill(el('#gd'));
  }
  function tools() {
    const n = S.media.length, left = S.media.filter(unsorted).length;
    el('#pcount').textContent = `사진 ${n}장`;
    set(el('#ptools'), html`${n ? html`${left ? html`<span class="muted">분류 안 됨 ${left}장</span>` : ''}<button class="btn" type="button" id="chkall" ${S.media.every(m => m.checked) ? raw('hidden') : ''}>번호판·얼굴 모두 확인함</button>
      <button class="btn" type="button" id="psort" ${left || n < 3 ? raw('disabled') : ''} title="${left ? '모든 사진을 분류하면 사용할 수 있습니다' : '대표, 외관, 실내, 주요 기능, 수납, 휠, 차량 상태 순서'}">권장 순서로 정렬</button>` : ''}
      ${n ? html`<button class="btn cam" type="button" data-cam>카메라</button><button class="btn btn--main" type="button" data-add>사진 추가</button>` : ''}`);
  }
  function selbar() {
    for (const i of [...sel]) if (!byId(i)) sel.delete(i);
    const b = el('#selbar'); b.hidden = !sel.size; el('#photos').classList.toggle('is-picking', sel.size > 0);
    if (sel.size) set(b, html`<b>${sel.size}장 선택</b>${cls(null, 'id="selcls"')}<button class="btn" type="button" data-sel="check">번호판·얼굴 확인함</button><button class="btn btn--bad" type="button" data-sel="del">선택 삭제</button><button class="btn btn--text" type="button" data-sel="all">모두 선택</button><button class="btn btn--text" type="button" data-sel="none">선택 해제</button>`);
  }
  const item = (m, i) => html`<figure class="ph-i ${m.checked ? '' : 'is-unchecked'} ${sel.has(m.id) ? 'is-sel' : ''} ${m.up === 'fail' ? 'is-fail' : ''}" data-id="${m.id}">
      <div class="ph-i__img"><button type="button" class="ph-i__zoom" data-pa="zoom" aria-label="사진 ${i + 1} 확대${photoLabel(m) ? `, ${photoLabel(m)}` : ''}"><img ${src(m, 's')} alt="" draggable="false" loading="lazy"></button>
        ${i === 0 ? html`<b class="ph-i__cover">대표</b>` : html`<b class="ph-i__no">${i + 1}</b>`}${m.actual ? '' : html`<b class="ph-i__ex">예시</b>`}
        <label class="ph-i__pick" title="선택"><input type="checkbox" data-pick ${sel.has(m.id) ? raw('checked') : ''} aria-label="사진 ${i + 1} 선택"></label>
        <div class="ph-i__acts"><button type="button" class="ph-i__drag" data-pa="drag" aria-label="끌어서 순서 변경. 방향키로도 옮길 수 있습니다" title="끌어서 순서 변경">${icon('grip')}</button>
          ${i ? html`<button type="button" data-pa="cover" aria-label="대표 사진으로 지정" title="대표 사진으로 지정">${icon('star')}</button>` : ''}<button type="button" data-pa="rotate" aria-label="오른쪽으로 회전" title="회전">${icon('rot')}</button><button type="button" data-pa="del" aria-label="삭제" title="삭제">${icon('del')}</button></div>
        <div class="ph-i__up">${up(m)}</div></div>
      <figcaption>${cls(m, 'data-mk="class"')}${isFlaw(m) ? html`<input data-mn value="${m.note || ''}" maxlength="200" placeholder="설명 (고객에게 표시)" aria-label="흠집 설명">` : ''}
        <label class="chk"><input type="checkbox" data-mk="checked" ${m.checked ? raw('checked') : ''}> 번호판·얼굴 확인함</label></figcaption></figure>`;
  const up = m => m.up === 'up' ? html`<progress max="1" value="${m.prog || 0}" aria-label="올리는 중"></progress>` : m.up === 'fail' ? html`<p>올리지 못했습니다</p>${S.saving ? '' : html`<button type="button" class="btn" data-retryup>다시 시도</button>`}` : '';
  const pend = p => html`<figure class="ph-i ph-p" data-pid="${p.id}"><div class="ph-i__img">${p.err ? html`<p>${p.err}</p><div><button type="button" class="btn" data-pp="retry">다시 시도</button><button type="button" class="btn btn--text" data-pp="drop">제외</button></div>` : html`<p>${p.file.name}<br>준비 중</p><progress></progress>`}</div></figure>`;
  function grid() {
    set(el('#photos'), S.media.length || S.pending.length ? html`${S.media.map(item)}${S.pending.map(pend)}` : html`<p class="muted">등록된 사진이 없습니다. 색이나 흠집을 바꾸는 보정은 하지 않고 크기만 최적화합니다.</p>`);
    fill(el('#photos'));
  }
  // 초점을 잃지 않도록 다시 그린 뒤 같은 사진의 같은 조작 요소로 되돌린다
  function draw() {
    const a = document.activeElement, key = a && box.contains(a) && ['mk', 'pa', 'mn', 'pick'].map(k => k in a.dataset && `[data-${k}${a.dataset[k] ? `="${a.dataset[k]}"` : ''}]`).find(Boolean), id = key && a.closest('#photos') && idOf(a);
    cover(); guide(); tools(); selbar(); grid(); changed();
    if (id) $(`.ph-i[data-id="${id}"] ${key}`, box)?.focus({ preventScroll: true });
  }
  const done = () => { draw(); mark(); };

  /* ---------- 추가 ---------- */
  let chain = Promise.resolve();
  function addFiles(files, shot = '') {
    const list = files.filter(isImg); if (files.length && !list.length) return toast('사진 파일만 추가할 수 있습니다', 'bad'); if (!list.length) return;
    const ps = list.map(file => ({ id: uid(), file, shot, err: '' }));
    S.pending.push(...ps); S.adding += ps.length; sync(); draw(); run(ps);
  }
  const sync = () => { $$('#save,#draft', box).forEach(b => { b.disabled = S.adding > 0; }); };
  function run(ps) {
    let ok = 0; const dup = [];
    ps.forEach((p, i) => {
      chain = chain.then(async () => {
        el('#prog').textContent = `사진 준비 중 ${i + 1} / ${ps.length}`;
        try {
          const hash = await fileHash(p.file);
          // 같은 파일은 다시 넣지 않는다
          if (hash && S.media.some(m => m.hash === hash)) dup.push(p.file.name);
          else {
            const r = await sizesFrom(p.file), m = { id: uid(), category: '기타', shot: '', note: '', actual: true, checked: false, w: r.w, h: r.h, hash, orig: uid(), file: p.file, blobs: r.blobs, local: localUrls(r.blobs) };
            if (p.shot) setValue(m, 's:' + p.shot);
            S.media.push(m); ok++; mark();
          }
          S.pending = S.pending.filter(x => x !== p);
        } catch (e) { console.error(e); p.err = e.message || '사진을 열지 못했습니다'; }
        S.adding--; sync(); draw();
        if (i === ps.length - 1) { el('#prog').textContent = ok ? `${ok}장을 추가했습니다. 저장할 때 서버에 올라갑니다.` : ''; if (dup.length) toast(`이미 등록된 사진 ${dup.length}장은 제외했습니다 (${dup.slice(0, 3).join(', ')}${dup.length > 3 ? ' 외' : ''})`, 'bad'); }
      });
    });
  }

  /* ---------- 조작 ---------- */
  const drop1 = m => { S.media = S.media.filter(x => x !== m); sel.delete(m.id); if (!m.blobs) S.removed.push({ id: m.id, orig: m.orig || '' }); };
  const bitmap = async m => decode(m.blobs ? m.blobs.l : await (await fetch(await api.adminUrl(mediaPath(vid, m.id, 'l')))).blob());
  // 회전·가리기는 새 사진으로 바꿔 넣는다. 분류와 원본은 이어진다
  async function replace(m, canvas) {
    const r = await sizesFrom(canvas), n = { ...m, id: uid(), blobs: r.blobs, local: localUrls(r.blobs), w: r.w, h: r.h, sent: undefined, up: '' }, i = S.media.indexOf(m);
    if (i < 0) return m; const was = sel.has(m.id); drop1(m); S.media.splice(i, 0, n); if (was) sel.add(n.id); done(); return n;
  }
  const loadFail = e => { console.error(e); toast('저장된 사진을 편집용으로 불러오지 못했습니다. 원본 사진을 다시 추가한 뒤 편집해 주세요.', 'bad'); };
  async function turn(m) { try { return await replace(m, rotate(await bitmap(m))); } catch (e) { loadFail(e); return m; } }
  const setCover = m => { const i = S.media.indexOf(m); if (i > 0) { S.media.splice(i, 1); S.media.unshift(m); done(); } };
  async function removeMany(list) {
    if (!list.length || !await confirmBox('사진 삭제', `${list.length > 1 ? `선택한 사진 ${list.length}장을` : '이 사진을'} 삭제할까요? 저장할 때 서버에서도 지워집니다.`, '삭제', true)) return false;
    list.forEach(drop1); done(); return true;
  }
  async function act(a, m) {
    if (a === 'zoom') return zoom(m);
    if (a === 'cover') { setCover(m); toast('대표 사진으로 지정했습니다'); }
    if (a === 'rotate') await turn(m);
    if (a === 'del') removeMany([m]);
  }
  function zoom(m) {
    const d = modal(html`<div class="pz__l"><img alt=""><button type="button" class="pz__n pz__n--p" data-z="-1" aria-label="이전 사진">‹</button><button type="button" class="pz__n pz__n--n" data-z="1" aria-label="다음 사진">›</button></div><div class="pz__r"></div>`, 'pz');
    const show = () => {
      const i = S.media.indexOf(m), img = $('.pz__l img', d); $$('[data-z]', d).forEach(b => { b.hidden = !S.media[i + +b.dataset.z]; });
      if (m.local) img.src = m.local.l; else { const k = m; img.removeAttribute('src'); api.adminUrl(mediaPath(vid, m.id, 'l')).then(u => { if (k === m) img.src = u; }).catch(() => {}); }
      set($('.pz__r', d), html`<div class="pz__h"><b>${i + 1} / ${S.media.length}</b>${i ? '' : html`<span class="tag">대표</span>`}<button type="button" class="icon" data-close aria-label="닫기">✕</button></div>
        <label class="f"><span>사진 분류</span>${cls(m, 'data-e="class"')}</label>${isFlaw(m) ? html`<label class="f"><span>설명 (고객에게 표시)</span><textarea data-e="note" rows="3" maxlength="200">${m.note || ''}</textarea></label>` : ''}
        <label class="f"><span>사진 구분</span><select data-e="actual"><option value="true">실제 차량</option><option value="false" ${m.actual ? '' : raw('selected')}>예시·홍보 이미지</option></select></label>
        <label class="chk"><input type="checkbox" data-e="checked" ${m.checked ? raw('checked') : ''}> 번호판·얼굴 확인함</label>
        <div class="pz__b">${i ? html`<button class="btn" type="button" data-e="cover">대표로 지정</button>` : ''}<button class="btn" type="button" data-e="rotate">회전</button><button class="btn" type="button" data-e="mask">가리기</button><button class="btn" type="button" data-e="orig" ${m.file || m.orig ? '' : raw('hidden')}>원본 보기</button><button class="btn btn--bad" type="button" data-e="del">삭제</button></div>
        <p class="muted">${m.w && m.h ? `${m.w} x ${m.h}px` : ''}</p>`);
    };
    const step = n => { const x = S.media[S.media.indexOf(m) + n]; if (x) { m = x; show(); } };
    d.addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
    d.addEventListener('change', e => { const k = e.target.dataset.e; if (k === 'class') setValue(m, e.target.value); else if (k === 'actual') m.actual = e.target.value === 'true'; else if (k === 'checked') m.checked = e.target.checked; else return; done(); if (k === 'class') show(); });
    d.addEventListener('input', e => { if (e.target.dataset.e === 'note') { m.note = e.target.value; mark(); } });
    d.addEventListener('click', async e => {
      const z = e.target.closest('[data-z]'); if (z) return step(+z.dataset.z);
      const b = e.target.closest('button[data-e]'); if (!b) return; const k = b.dataset.e, i = S.media.indexOf(m);
      if (k === 'cover') { setCover(m); show(); }
      if (k === 'rotate') { b.disabled = true; m = await turn(m); show(); }
      if (k === 'mask') mask(m, n => { m = n; show(); });
      if (k === 'orig') { try { const u = m.file ? URL.createObjectURL(m.file) : await api.adminUrl(api.originalPath(vid, m.orig)); window.open(u, '_blank', 'noopener'); } catch { toast('보관된 원본이 없습니다', 'bad'); } }
      if (k === 'del' && await removeMany([m])) { m = S.media[Math.min(i, S.media.length - 1)]; m ? show() : d.close(); }
    });
    d.addEventListener('close', draw);
    show();
  }
  // 번호판·얼굴 가리기: 영역을 끌어 지정하면 단색으로 덮은 새 사진을 만든다
  async function mask(m, then) {
    let img; try { img = await bitmap(m); } catch (e) { return loadFail(e); }
    const c = drawTo(img, 2048), base = drawTo(img, 2048), x = c.getContext('2d'); let rects = [], cur = null;
    const d = modal(html`<div class="mask"><p>가릴 부분을 끌어서 지정하세요.</p><div class="mask__c"></div><div class="modal__btns"><button class="btn" type="button" data-u>되돌리기</button><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" data-ok>적용</button></div></div>`, 'modal--lg');
    $('.mask__c', d).append(c);
    const paint = () => { x.drawImage(base, 0, 0); x.fillStyle = '#202225'; for (const r of cur ? [...rects, cur] : rects) x.fillRect(Math.min(r.x, r.x + r.w), Math.min(r.y, r.y + r.h), Math.abs(r.w), Math.abs(r.h)); };
    const pos = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height]; };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); const [px, py] = pos(e); cur = { x: px, y: py, w: 0, h: 0 }; };
    c.onpointermove = e => { if (!cur) return; const [px, py] = pos(e); cur.w = px - cur.x; cur.h = py - cur.y; paint(); };
    c.onpointerup = c.onpointercancel = () => { if (cur && Math.abs(cur.w) > 4 && Math.abs(cur.h) > 4) rects.push(cur); cur = null; paint(); };
    $('[data-u]', d).onclick = () => { rects.pop(); paint(); };
    $('[data-ok]', d).onclick = async () => { if (!rects.length) return d.close(); const n = await replace(m, c); d.close(); then?.(n); };
  }
  function changeCover() {
    const d = modal(html`<div class="modal__in"><h2>대표 사진 변경</h2><div class="cpick">${S.media.map((m, i) => html`<button type="button" data-id="${m.id}" aria-pressed="${i === 0}"><img ${src(m, 's')} alt="${photoLabel(m) || `사진 ${i + 1}`}"></button>`)}</div><div class="modal__btns"><button class="btn" type="button" data-new>새 사진 추가</button><button class="btn" type="button" data-close>닫기</button></div></div>`, 'modal--lg');
    fill(d);
    d.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { setCover(byId(b.dataset.id)); d.close(); } if (e.target.closest('[data-new]')) { d.close(); pickFiles(); } });
  }
  let bound = false;
  function bind(root) {
  if (bound) return; bound = true;
  root.addEventListener('click', async e => {
    const t = e.target, q = s => t.closest(s);
    if (q('[data-add]')) return pickFiles();
    if (q('[data-cam]')) { preset = ''; return el('#cam').click(); }
    if (q('[data-change]')) return changeCover();
    if (q('[data-gd]')) { group = q('[data-gd]').dataset.gd; return guide(); }
    if (q('[data-shot]')) { const k = q('[data-shot]').dataset.shot, m = S.media.find(x => x.shot === k); return m && SHOTS[k].cat !== FLAW ? zoom(m) : pickFiles(k); }
    if (q('[data-retryup]')) return retry();
    if (q('[data-pp]')) { const p = S.pending.find(x => x.id === q('[data-pid]').dataset.pid); if (q('[data-pp]').dataset.pp === 'drop') { S.pending = S.pending.filter(x => x !== p); return draw(); } p.err = ''; S.adding++; sync(); draw(); return run([p]); }
    if (q('#chkall')) { if (await confirmBox('개인정보 확인', '모든 사진에서 번호판, 타인의 얼굴 등 개인정보를 확인하거나 가렸나요?', '모두 확인함')) { S.media.forEach(m => { m.checked = true; }); done(); } return; }
    if (q('#psort')) { S.media = recommended(S.media); done(); return toast('권장 순서로 정렬했습니다. 끌어서 다시 바꿀 수 있습니다.', 'good'); }
    if (q('[data-sel]')) {
      const k = q('[data-sel]').dataset.sel, list = S.media.filter(m => sel.has(m.id));
      if (k === 'all') S.media.forEach(m => sel.add(m.id)); if (k === 'none') sel.clear();
      if (k === 'check') { list.forEach(m => { m.checked = true; }); return done(); }
      if (k === 'del') return removeMany(list);
      return draw();
    }
    const pa = q('[data-pa]'); if (pa) { const m = byId(idOf(pa)); if (m && pa.dataset.pa !== 'drag') act(pa.dataset.pa, m); }
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'selcls' && t.value) { S.media.filter(m => sel.has(m.id)).forEach(m => setValue(m, t.value)); sel.clear(); return done(); }
    if ('pick' in t.dataset) { t.checked ? sel.add(idOf(t)) : sel.delete(idOf(t)); t.closest('.ph-i').classList.toggle('is-sel', t.checked); return selbar(); }
    const k = t.dataset.mk; if (!k) return; const m = byId(idOf(t));
    if (k === 'class') setValue(m, t.value); if (k === 'checked') m.checked = t.checked;
    done();
  });
  root.addEventListener('input', e => { if ('mn' in e.target.dataset) { byId(idOf(e.target)).note = e.target.value; mark(); } });
  root.addEventListener('keydown', e => {
    const h = e.target.closest('.ph-i__drag'), n = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (!h || !n) return;
    e.preventDefault(); const m = byId(idOf(h)), i = S.media.indexOf(m), j = i + n; if (j < 0 || j >= S.media.length) return;
    S.media.splice(i, 1); S.media.splice(j, 0, m); done(); $(`.ph-i[data-id="${m.id}"] .ph-i__drag`, box)?.focus();
  });
  }
  return {
    draw: shell, refresh: () => { el('#prog').textContent = ''; draw(); },
    // 저장 중 사진별 진행 상태
    progress: (n, total, m, p) => { m.prog = p; const f = $(`.ph-i[data-id="${m.id}"]`, box); if (f) { f.classList.toggle('is-fail', m.up === 'fail'); set($('.ph-i__up', f), up(m)); } el('#prog').textContent = n < total ? `사진 올리는 중 ${n} / ${total}` : ''; },
  };
}
