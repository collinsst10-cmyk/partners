// 차량 사진 탭(사진 작업공간): 작업 현황(업로드 → 정리 → 편집 → 미리보기), 업로드, 분류별 사진 목록, 대표 사진, 권장 촬영 구도, 차량 상태 공개
// S 는 편집기와 함께 쓰는 상태 { media, removed, adding, pending }. media 의 순서가 곧 고객 화면의 순서이고 첫 장이 대표 사진이다
import { $, $$, html, set, raw, uid, toast } from '../../js/core/util.js';
import { PHOTO_CATS } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import { ytId } from '../../js/core/public-api.js';
import { SHOTS, SHOT_GROUPS, shotOf, isFlaw, unsorted, photoLabel, recommended, groupOf } from '../../js/core/shots.js';
import * as api from './api.js';
import { fileHash, localUrls } from './image.js';
import { freshPhoto, loadStyles, vehicleStyle, mediaKit, allStyles, findStyle, withStyle, edCopy } from './studio-media.js';
import { QUALITY, logEd } from './develop.js';
import { modal, confirmBox, sortable } from './ui.js';
import { art } from './shotart.js';
import { photoAi, aiNote, unseen } from './photo-ai.js';

const I = {
  star: '<path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  rot: '<path d="M19 12a7 7 0 1 1-2.200-5.100M19 4v4h-4"/>', del: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/>',
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  up: '<path d="M12 16V5M7.500 9.500L12 5l4.500 4.500M5 16v3h14v-3"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/>',
};
const MAIN = ['ext', 'int', 'func'];
const icon = k => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`);
const isImg = f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

export function photoPanel({ box, vid, S, mark, changed, retry, save, title, vars }) {
  const el = s => $(s, box), idOf = t => t.closest('[data-id]')?.dataset.id, byId = id => S.media.find(m => m.id === id);
  const sel = new Set(); let group = 'ext', preset = '', styleName = '', styleList = [], filter = '';
  S.look ??= { style: '' };
  // 분류별 보기: '' 전체, 'none' 기타·미분류
  const inFilter = m => !filter || (filter === 'none' ? !groupOf(m) : groupOf(m) === filter);
  // 보정 결과는 순서대로 한 장씩 만든다. 끝날 때마다 목록을 다시 그린다
  const kit = mediaKit({ vid, S, vars, onChange: st => { sync(); const p = el('#prog'); if (p && st.busy) p.textContent = `사진 보정 중 ${Math.min(st.done + 1, st.total)} / ${st.total}`; else if (p && /보정 중/.test(p.textContent)) p.textContent = st.failed ? `보정하지 못한 사진 ${st.failed}장` : ''; if (!st.busy) draw(); studio?.refresh(); } });
  let studio = null;
  const openStudio = async (m, tool) => { if (studio) return; const mod = await import('./studio-ui.js'); studio = mod.openStudio({ vid, S, kit, vars, title: title?.() || '', at: m ? kit.key(m) : '', tool, mark: () => mark(), save, onClose: () => { studio = null; draw(); } }); };
  loadStyles().then(st => { styleName = vehicleStyle(st, S.look).name; styleList = allStyles(st); if (el('#photos')) { summary(); if (!S.media.length) grid(); } }).catch(() => {});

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
      <section class="pst" id="pst" aria-label="사진 작업 현황"></section>
      <div class="pht__body"><div class="pht__main"><div class="upl" id="upl"></div>
        <section aria-label="전체 사진"><div class="phead"><b id="pcount"></b><p class="muted" id="prog" role="status"></p><div class="phead__b" id="ptools"></div></div>
          <div class="pcats" id="pcats" role="group" aria-label="분류별 보기"></div><div class="selbar" id="selbar" hidden></div><div class="photos" id="photos"></div></section></div>
        <aside class="pht__side"><section class="cov" id="cov" aria-label="대표 사진"></section><section class="gd" id="gd" aria-label="권장 촬영 구도"></section><section class="flw" id="flw" aria-label="차량 상태 공개"></section></aside></div></div>`);
    el('#files').onchange = el('#cam').onchange = e => { addFiles([...e.target.files], preset); preset = ''; e.target.value = ''; };
    const pht = el('#pht'), hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
    let deep = 0; const over = on => { pht.classList.toggle('is-over', on); if (!on) { deep = 0; $$('.is-target', pht).forEach(x => x.classList.remove('is-target')); } };
    pht.ondragenter = e => { if (hasFiles(e)) { e.preventDefault(); deep++; over(true); } };
    pht.ondragleave = e => { if (hasFiles(e) && --deep <= 0) over(false); };
    pht.ondragover = e => { if (!hasFiles(e)) return; e.preventDefault(); const t = e.target.closest('[data-shot]'); $$('.is-target', pht).forEach(x => x !== t && x.classList.remove('is-target')); t?.classList.add('is-target'); };
    pht.ondrop = e => { if (!hasFiles(e)) return; e.preventDefault(); const t = e.target.closest('[data-shot]'); over(false); addFiles([...e.dataTransfer.files], t?.dataset.shot); };
    // 분류별로 보고 있으면 보이는 사진끼리만 자리를 바꾼다(다른 분류 사진의 위치는 그대로)
    sortable(el('#photos'), '.ph-i', '.ph-i__drag', ids => {
      const before = S.media.map(m => m.id).join(), vis = ids.map(byId).filter(Boolean);
      if (filter) { const slots = S.media.flatMap((m, i) => inFilter(m) ? [i] : []), next = [...S.media]; slots.forEach((s, j) => { if (vis[j]) next[s] = vis[j]; }); S.media = next; } else S.media = vis;
      if (S.media.map(m => m.id).join() !== before) mark(); draw();
    }, '.ph-i__zoom');
    bind(el('#p-photo')); draw();
  }
  function cover() {
    const m = S.media[0], r = m && m.w && m.h ? m.w / m.h : 0;
    if (!m) return set(el('#cov'), html`<h3>대표 사진</h3><button type="button" class="cov__none" data-shot="f45">${icon('star')}<span><b>첫 번째 사진이 대표가 됩니다</b><small>차량 전체가 보이는 전면 45도를 권장합니다. 눌러서 추가</small></span></button>`);
    const tips = [!m.actual && '예시 이미지는 대표 사진으로 공개할 수 없습니다.', r && r < 1.1 && '세로 사진은 목록에서 차량이 잘립니다. 가로 사진을 권장합니다.', r > 1.62 && '가로로 긴 사진이라 목록에서 양옆이 잘립니다. 4:3 사진을 권장합니다.', m.w && Math.max(m.w, m.h) < 1400 && '해상도가 낮아 크게 보면 흐릴 수 있습니다.', m.shot !== 'f45' && !unsorted(m) && '차량 전체가 보이는 전면 45도 사진을 권장합니다.'].filter(Boolean);
    set(el('#cov'), html`<h3>대표 사진 <small>${photoLabel(m) || '분류 전'}</small></h3><div class="cov__img" data-id="${m.id}"><button type="button" data-pa="zoom" aria-label="대표 사진 확대"><img ${src(m, 'm')} alt=""></button><b class="ph-i__cover">대표</b></div>
      <div class="cov__b"><button class="btn" type="button" data-change>대표 사진 변경</button>
        <div class="cov__crops" aria-label="고객 화면에서 보이는 모양"><figure><span style="aspect-ratio:16/10"><img ${src(m, 's')} alt=""></span><figcaption>차량 목록</figcaption></figure><figure><span style="aspect-ratio:4/3" class="${r && (r < 1 || r > 1.55) ? 'is-fit' : ''}"><img ${src(m, 's')} alt=""></span><figcaption>상세 페이지</figcaption></figure></div></div>
      ${tips.length ? html`<ul class="cov__tips">${tips.slice(0, 2).map(t => html`<li>${t}</li>`)}</ul>` : ''}`);
    fill(el('#cov'));
  }
  // 구도 카드: 누르면 그 구도로 사진 추가가 시작된다. 칸마다 등록한 장수를 보인다
  const by = k => S.media.filter(m => m.shot === k), of = g => Object.keys(SHOTS).filter(k => SHOTS[k].g === g), filled = g => of(g).filter(k => by(k).length).length;
  function guide() {
    set(el('#gd'), html`<div class="gd__h"><h3>권장 촬영 구도</h3><div class="seg" role="group" aria-label="구도 분류">${MAIN.map(g => html`<button type="button" data-gd="${g}" aria-pressed="${g === group}">${SHOT_GROUPS[g]} <small>${filled(g)}/${of(g).length}</small></button>`)}</div></div>
      <div class="gd__g">${of(group).map(k => { const p = by(k); return html`<button type="button" class="gd__i ${p.length ? 'is-done' : ''}" data-shot="${k}" aria-label="${SHOTS[k].label} 사진 추가${p.length ? `, 등록 ${p.length}장` : ''}"><span class="gd__p">${p.length ? html`<img ${src(p[0], 's')} alt=""><i>${icon('ok')}</i>` : raw(art(k))}<b class="gd__add">+</b></span><span class="gd__t">${SHOTS[k].label}<small>${p.length ? `${p.length}장` : '없음'}</small></span></button>`; })}</div>
      <p class="muted">모두 찍지 않아도 됩니다. 카드를 누르거나 사진을 끌어다 놓으면 그 구도로 추가됩니다.</p>`);
    fill(el('#gd'));
  }
  // 차량 상태: 좋은 부분만이 아니라 실제 상태를 공개하는 사진. 따로 강조한다
  function flaws() {
    const all = S.media.filter(isFlaw), noNote = all.filter(m => !String(m.note || '').trim()).length;
    set(el('#flw'), html`<div class="flw__h"><h3>차량 상태 공개</h3><b class="pbadge ${all.length ? 'is-good' : ''}">${all.length ? `${all.length}장 공개` : '등록 없음'}</b></div>
      <p class="muted">흠집·손상도 있는 그대로 보여 주면 신뢰가 높아집니다. 사진이 없어도 ‘하자 없음’으로 표시되지 않습니다.</p>
      <ul class="flw__l">${of('cond').map(k => { const n = by(k).length; return html`<li><button type="button" class="flw__i ${n ? 'is-done' : ''}" data-shot="${k}" aria-label="${SHOTS[k].label} 사진 추가${n ? `, 등록 ${n}장` : ''}"><span class="flw__a">${raw(art(k))}</span><span class="flw__t">${SHOTS[k].label}</span><em>${n ? `${n}장` : ''}</em><i>추가</i></button></li>`; })}</ul>
      ${all.length ? html`<button type="button" class="btn btn--text" data-filter="cond">차량 상태 사진 보기${noNote ? html` <b class="warn">설명 없음 ${noNote}장</b>` : ''}</button>` : ''}`);
  }
  function upload() {
    const n = S.media.length;
    set(el('#upl'), html`<button type="button" class="upl__drop ${n ? 'is-slim' : ''}" id="drop" data-add>${icon('up')}<span><b>사진을 끌어다 놓거나 눌러서 선택</b><small>여러 장을 한 번에 올릴 수 있습니다 · 첫 장이 대표 사진${n ? '' : '(전면 45도 권장)'}</small></span></button><button class="btn cam upl__cam" type="button" data-cam>카메라로 촬영</button>`);
  }
  function cats() {
    const n = S.media.length, c = g => S.media.filter(m => groupOf(m) === g).length, none = c('');
    if (filter === 'none' && !none) filter = '';
    set(el('#pcats'), n ? html`${[['', '전체', n], ...Object.entries(SHOT_GROUPS).map(([g, l]) => [g, l, c(g)]), ...(none ? [['none', '기타·미분류', none]] : [])].map(([k, l, x]) => html`<button type="button" data-filter="${k}" aria-pressed="${filter === k}" class="${k === 'cond' ? 'is-cond' : k === 'none' && S.media.some(unsorted) ? 'is-warn' : ''}">${l} <small>${x}</small></button>`)}` : '');
  }
  function tools() {
    const n = S.media.length, left = S.media.filter(unsorted).length;
    el('#pcount').textContent = filter ? `${filter === 'none' ? '기타·미분류' : SHOT_GROUPS[filter]} ${S.media.filter(inFilter).length}장 / 전체 ${n}장` : `사진 ${n}장`;
    set(el('#ptools'), html`${n ? html`<button class="btn" type="button" id="chkall" ${S.media.every(m => m.checked) ? raw('hidden') : ''}>번호판·얼굴 모두 확인함</button>
      <button class="btn" type="button" id="psort" ${left || n < 3 ? raw('disabled') : ''} title="${left ? '모든 사진을 분류하면 사용할 수 있습니다' : '대표, 외관, 실내, 주요 기능, 수납, 휠, 차량 상태 순서'}">권장 순서로 정렬</button>
      <button class="btn btn--studio" type="button" data-studio>사진 편집기 열기</button>${S.media.some(m => m.devErr) ? html`<button class="btn" type="button" data-devretry>보정 실패 다시 시도</button>` : ''}` : ''}`);
  }
  function selbar() {
    for (const i of [...sel]) if (!byId(i)) sel.delete(i);
    const b = el('#selbar'); b.hidden = !sel.size; el('#photos').classList.toggle('is-picking', sel.size > 0);
    if (sel.size) set(b, html`<b>${sel.size}장 선택</b>${cls(null, 'id="selcls"')}
      <span class="selbar__st"><select id="selst" aria-label="일괄 보정 스타일">${styleList.map(s => html`<option value="${s.id}" ${s.name === styleName ? raw('selected') : ''}>${s.name}</option>`)}</select><button class="btn" type="button" data-sel="look">보정 적용</button></span>
      <button class="btn" type="button" data-sel="check">번호판·얼굴 확인함</button><button class="btn btn--bad" type="button" data-sel="del">선택 삭제</button><button class="btn btn--text" type="button" data-sel="all">모두 선택</button><button class="btn btn--text" type="button" data-sel="none">선택 해제</button>`);
  }
  /* 작업 현황: 단계별 상태와 지금 할 일 하나 */
  const vInput = () => ($('[data-k=videoUrl]', box)?.value || '').trim();
  function nextTodo() {
    const n = S.media.length, left = S.media.filter(unsorted).length, unchecked = S.media.filter(m => !m.checked).length, flawN = S.media.filter(isFlaw), extGap = of('ext').length - filled('ext');
    const f45 = S.media.find(m => m.shot === 'f45');
    if (!n) return ['사진을 올려 주세요. 전면 45도 사진부터 올리면 대표 사진이 됩니다.', 'add', '사진 추가'];
    if (S.adding) return ['사진을 준비하고 있습니다. 끝나면 정리를 시작하세요.', '', ''];
    if (left) return [`분류하지 않은 사진 ${left}장이 있습니다. 분류하면 고객 화면에서 찾기 쉬워집니다.`, 'f:none', '미분류 보기'];
    if (unchecked) return [`번호판·얼굴 확인이 남은 사진 ${unchecked}장. 공개 전에 필요합니다.`, 'studio', '사진 편집기에서 가리기'];
    if (f45 && S.media[0] !== f45) return ['전면 45도 사진을 대표로 지정하면 목록에서 더 눈에 띕니다.', 'f45', '전면 45도를 대표로'];
    if (!flawN.length) return ['흠집·손상 사진과 설명을 공개하면 신뢰가 높아집니다.', 'flw', '차량 상태 보기'];
    if (flawN.some(m => !String(m.note || '').trim())) return ['차량 상태 사진에 설명을 적어 주세요. 고객에게 그대로 표시됩니다.', 'f:cond', '차량 상태 사진 보기'];
    if (extGap > 2) return [`외관 구도 ${extGap}곳이 비어 있습니다. 필요한 구도만 더 찍으세요.`, 'gd', '구도 보기'];
    if (!vInput()) return ['유튜브 영상 링크를 더하면 차량 소개가 완성됩니다.', 'video', '영상 입력'];
    return ['고객 화면에서 사진 순서와 첫인상을 확인하세요.', 'pv', '미리보기'];
  }
  function summary() {
    const p = el('#pst'); if (!p) return;
    const n = S.media.length, left = S.media.filter(unsorted).length, unchecked = S.media.filter(m => !m.checked).length, cov = S.media[0], flawN = S.media.filter(isFlaw).length;
    const vu = vInput(), vOk = !!ytId(vu), sorted = n - left;
    const steps = [['up', '업로드', n ? `사진 ${n}장` : '사진 없음', n > 0], ['sort', '정리', n ? (left ? `분류 ${sorted}/${n}` : '분류 완료') : '대기', n > 0 && !left], ['edit', '편집', n ? (unchecked ? `개인정보 확인 ${n - unchecked}/${n}` : '확인 완료') : '대기', n > 0 && !unchecked], ['pv', '미리보기', '고객 화면 확인', false]];
    const cur = steps.findIndex(s => !s[3]), [say, go, label] = nextTodo();
    const badge = (t, on, warn) => html`<span class="pbadge ${on ? 'is-good' : warn ? 'is-warn' : ''}">${t}</span>`;
    set(p, html`<ol class="pst__flow">${steps.map(([k, l, s, ok], i) => html`<li class="${ok ? 'is-done' : i === cur ? 'is-now' : ''}"><button type="button" data-flow="${k}"><i>${ok ? icon('ok') : i + 1}</i><span><b>${l}</b><small>${s}</small></span></button></li>`)}</ol>
      <div class="pst__b">${badge(cov ? (cov.shot === 'f45' ? '대표 · 전면 45도' : '대표 지정됨') : '대표 없음', !!cov, !cov)}${MAIN.map(g => badge(`${SHOT_GROUPS[g]} 구도 ${filled(g)}/${of(g).length}`, filled(g) === of(g).length))}${badge(`차량 상태 ${flawN}장`, flawN > 0)}${badge(vOk ? '영상 등록' : vu ? '영상 링크 확인 필요' : '영상 없음', vOk, !!vu && !vOk)}${styleName ? badge(`자동 보정 ${styleName}`) : ''}</div>
      <p class="pst__next"><span>${say}</span>${go ? html`<button class="btn ${go === 'add' ? 'btn--main' : ''}" type="button" data-todo="${go}">${label}</button>` : ''}</p>`);
    const vs = $('#vstat', box); if (vs) { vs.textContent = vOk ? '링크 확인됨' : vu ? '유튜브 링크 형식이 아닙니다' : '선택'; vs.className = `pbadge ${vOk ? 'is-good' : vu ? 'is-warn' : ''}`; }
  }
  // 바로가기: 단계·할 일 버튼
  function goTo(k) {
    if (k === 'add' || k === 'up') return pickFiles();
    if (k === 'studio' || k === 'edit') return S.media.length ? openStudio(S.media.find(m => !m.checked) || S.media[0], k === 'studio' ? 'mask' : '') : pickFiles();
    if (k === 'pv') return $('#pvbtn', box)?.click();
    if (k === 'f45') { setCover(S.media.find(m => m.shot === 'f45')); return toast('전면 45도 사진을 대표로 지정했습니다'); }
    if (k.startsWith('f:') || k === 'sort') { filter = k === 'sort' ? (S.media.some(unsorted) ? 'none' : '') : k.slice(2); draw(); return el('#pcats').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    const t = { flw: '#flw', gd: '#gd', video: '#p-video' }[k]; if (t) { const x = $(t, box); x?.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (k === 'video') $('[data-k=videoUrl]', box)?.focus({ preventScroll: true }); }
  }
  const item = (m, i) => html`<figure class="ph-i ${m.checked ? '' : 'is-unchecked'} ${sel.has(m.id) ? 'is-sel' : ''} ${m.up === 'fail' ? 'is-fail' : ''} ${isFlaw(m) ? 'is-flaw' : ''}" data-id="${m.id}">
      <div class="ph-i__img"><button type="button" class="ph-i__zoom" data-pa="zoom" aria-label="사진 ${i + 1} 확대${photoLabel(m) ? `, ${photoLabel(m)}` : ''}"><img ${src(m, 's')} alt="" draggable="false" loading="lazy"></button>${qtag(m)}
        ${i === 0 ? html`<b class="ph-i__cover">대표</b>` : html`<b class="ph-i__no">${i + 1}</b>`}${m.actual ? '' : html`<b class="ph-i__ex">예시</b>`}
        <label class="ph-i__pick" title="선택"><input type="checkbox" data-pick ${sel.has(m.id) ? raw('checked') : ''} aria-label="사진 ${i + 1} 선택"></label>
        <div class="ph-i__acts"><button type="button" class="ph-i__drag" data-pa="drag" aria-label="끌어서 순서 변경. 방향키로도 옮길 수 있습니다" title="끌어서 순서 변경">${icon('grip')}</button>
          ${i ? html`<button type="button" data-pa="cover" aria-label="대표 사진으로 지정" title="대표 사진으로 지정">${icon('star')}</button>` : ''}<button type="button" data-pa="edit" aria-label="사진 편집기로 편집" title="사진 편집">${icon('edit')}</button><button type="button" data-pa="rotate" aria-label="오른쪽으로 회전" title="회전">${icon('rot')}</button><button type="button" data-pa="del" aria-label="삭제" title="삭제">${icon('del')}</button></div>
        <div class="ph-i__up">${up(m)}</div></div>
      <figcaption>${cls(m, 'data-mk="class"')}${isFlaw(m) ? html`<input data-mn value="${m.note || ''}" maxlength="200" placeholder="설명 (고객에게 표시)" aria-label="흠집 설명">` : ''}
        <label class="chk"><input type="checkbox" data-mk="checked" ${m.checked ? raw('checked') : ''}> 번호판·얼굴 확인함</label></figcaption></figure>`;
  const qtag = m => m.devErr ? html`<b class="ph-i__q is-bad" title="${m.devErr}">보정 실패</b>` : m.ed?.q?.length ? html`<b class="ph-i__q" title="${m.ed.q.map(k => QUALITY[k][1]).join(' / ')}">${QUALITY[m.ed.q[0]][0]}${m.ed.q.length > 1 ? ` 외 ${m.ed.q.length - 1}` : ''}</b>` : '';
  const up = m => m.up === 'up' ? html`<progress max="1" value="${m.prog || 0}" aria-label="올리는 중"></progress>` : m.up === 'fail' ? html`<p>올리지 못했습니다</p>${S.saving ? '' : html`<button type="button" class="btn" data-retryup>다시 시도</button>`}` : '';
  const pend = p => html`<figure class="ph-i ph-p" data-pid="${p.id}"><div class="ph-i__img">${p.err ? html`<p>${p.err}</p><div><button type="button" class="btn" data-pp="retry">다시 시도</button><button type="button" class="btn btn--text" data-pp="drop">제외</button></div>` : html`<p>${p.file.name}<br>준비 중</p><progress></progress>`}</div></figure>`;
  function grid() {
    const vis = S.media.map((m, i) => [m, i]).filter(([m]) => inFilter(m));
    set(el('#photos'), S.media.length || S.pending.length ? html`${vis.map(([m, i]) => item(m, i))}${S.pending.map(pend)}${S.media.length && !vis.length ? html`<p class="muted">이 분류에 사진이 없습니다.</p>` : ''}`
      : html`<div class="pempty"><b>이 순서로 올리면 빠릅니다</b><ol>${MAIN.map(g => html`<li>${SHOT_GROUPS[g]} <small>${of(g).slice(0, 3).map(k => SHOTS[k].label).join(' · ')}</small></li>`)}<li class="is-cond">차량 상태 <small>흠집 · 휠 손상 · 실내 사용 흔적</small></li></ol>
        <p class="muted">올린 사진에는 ‘${styleName || '자연스러운'}’ 보정이 자동 적용됩니다. 흠집을 지우거나 차량 색을 바꾸는 보정은 하지 않으며 원본은 따로 보관합니다.</p></div>`);
    fill(el('#photos'));
  }
  // 초점을 잃지 않도록 다시 그린 뒤 같은 사진의 같은 조작 요소로 되돌린다
  function draw() {
    const a = document.activeElement, key = a && box.contains(a) && ['mk', 'pa', 'mn', 'pick'].map(k => k in a.dataset && `[data-${k}${a.dataset[k] ? `="${a.dataset[k]}"` : ''}]`).find(Boolean), id = key && a.closest('#photos') && idOf(a);
    upload(); cover(); guide(); flaws(); cats(); tools(); selbar(); grid(); summary(); changed();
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
  // AI 자동 처리(v4.67, 업무앱과 같은 처리): 구도·잘림 영역·번호판 가림·개인정보 확인. 도는 동안은 저장을 막는다(S.adding)
  const aiUrl = async m => m.local ? m.local.s : URL.createObjectURL(await (await fetch(await api.adminUrl(mediaPath(vid, m.id, 's')))).blob());
  let aiChain = Promise.resolve();
  const autoAi = (items, fresh) => (aiChain = aiChain.then(async () => {
    items = items.filter(m => S.media.includes(m)); if (!items.length) return;
    S.adding++; sync(); draw();
    let R = null;
    try { R = await photoAi(items, { vid, url: aiUrl, kit, step: t => { const p = el('#prog'); if (p && t) p.textContent = t; } }); }
    finally { S.adding--; sync(); }
    if (R?.done) {
      // 새로 올린 사진에 전면 45도가 생기면 대표로, 나머지는 권장 순서로(업무앱과 같음)
      if (fresh && R.n) { const f45 = S.media.find(m => m.shot === 'f45'); if (f45 && S.media[0] !== f45 && items.includes(S.media[0])) { S.media.splice(S.media.indexOf(f45), 1); S.media.unshift(f45); } if (!S.media.some(unsorted)) S.media = recommended(S.media); }
      if (R.n || R.mask || R.ok) mark();
    }
    draw(); const t = aiNote(R); if (t) toast(`AI 자동 처리: ${t}`, 'good');
    if (R?.err) toast(`AI 사진 처리를 하지 못했습니다: ${api.errText(R.err)}`, 'bad');
  }));
  // 저장된 사진 중 개인정보 확인이 안 됐고 가림도 없는 사진(PC에서 올린 예전 사진)은 화면을 열 때 한 번
  setTimeout(() => autoAi(unseen(S.media.filter(m => !m.local && !m.checked && !m.ed?.masks?.length && m.type !== 'video')), false), 800);
  function run(ps) {
    let ok = 0; const dup = [], added = []; const styleP = loadStyles().then(st => vehicleStyle(st, S.look)).catch(() => null);
    ps.forEach((p, i) => {
      chain = chain.then(async () => {
        el('#prog').textContent = `사진 준비 중 ${i + 1} / ${ps.length}`;
        try {
          const hash = await fileHash(p.file);
          // 같은 파일은 다시 넣지 않는다
          if (hash && S.media.some(m => m.hash === hash)) dup.push(p.file.name);
          else {
            // 이 차량(없으면 전체 기본) 스타일과 사진별 자동 보정을 적용한다. 원본 파일은 그대로 보관된다
            const r = await freshPhoto(p.file, await styleP, p.shot), m = { id: uid(), category: '기타', shot: '', note: '', actual: true, checked: false, w: r.w, h: r.h, hash, orig: uid(), file: p.file, blobs: r.blobs, local: localUrls(r.blobs), ed: r.ed };
            if (p.shot) setValue(m, 's:' + p.shot);
            S.media.push(m); added.push(m); ok++; mark();
          }
          S.pending = S.pending.filter(x => x !== p);
        } catch (e) { console.error(e); p.err = e.message || '사진을 열지 못했습니다'; }
        S.adding--; sync(); draw();
        if (i === ps.length - 1 && added.length) autoAi(added, true);
        if (i === ps.length - 1) { el('#prog').textContent = ok ? `${ok}장을 추가하고 ${(await styleP)?.name || '기본'} 스타일을 적용했습니다. 저장할 때 서버에 올라갑니다.` : ''; if (dup.length) toast(`이미 등록된 사진 ${dup.length}장은 제외했습니다 (${dup.slice(0, 3).join(', ')}${dup.length > 3 ? ' 외' : ''})`, 'bad'); }
      });
    });
  }

  /* ---------- 조작 ---------- */
  const drop1 = m => { S.media = S.media.filter(x => x !== m); sel.delete(m.id); if (!m.blobs) S.removed.push({ id: m.id, orig: m.orig || '' }); };
  // 회전은 편집 기록에 더하고 원본에서 다시 만든다. 분류와 원본은 이어진다
  function turn(m) { const ed = kit.edit(m); ed.rot = ((ed.rot || 0) + 90) % 360; logEd(ed, '회전'); kit.queue(m); mark(); return m; }
  const setCover = m => { const i = S.media.indexOf(m); if (i > 0) { S.media.splice(i, 1); S.media.unshift(m); done(); } };
  async function removeMany(list) {
    if (!list.length || !await confirmBox('사진 삭제', `${list.length > 1 ? `선택한 사진 ${list.length}장을` : '이 사진을'} 삭제할까요? 저장할 때 서버에서도 지워집니다.`, '삭제', true)) return false;
    list.forEach(drop1); done(); return true;
  }
  // 일괄 보정: 고른 스타일을 각 사진의 원본에서 다시 적용한다(밝기·대비·색감 범위 안에서만, 개별 편집한 사진은 제외)
  async function lookMany(list, sid) {
    const s = findStyle(await loadStyles(), sid); if (!s || !list.length) return;
    const own = list.filter(m => m.ed?.own).length, l = list.filter(m => !m.ed?.own);
    if (!l.length) return toast('개별 편집한 사진은 일괄 보정에서 제외됩니다', 'bad');
    if (!await confirmBox('보정 일괄 적용', `‘${s.name}’ 보정을 ${l.length}장에 적용할까요? 각 사진의 원본에서 다시 만듭니다.${own ? ` 개별 편집한 ${own}장은 제외합니다.` : ''} 흠집을 지우거나 색을 바꾸지 않습니다.`, '적용')) return;
    let n = 0; l.forEach(m => { const before = edCopy(m.ed), ed = kit.edit(m); withStyle(ed, s, '일괄'); if (kit.differs(before, ed)) { kit.queue(m); n++; } });
    if (n) mark(); sel.clear(); draw(); toast(n ? `${n}장에 ‘${s.name}’ 보정을 적용합니다` : '이미 같은 보정이 적용되어 있습니다');
  }
  async function act(a, m) {
    if (a === 'zoom') return zoom(m);
    if (a === 'edit') return openStudio(m);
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
        <div class="pz__b">${i ? html`<button class="btn" type="button" data-e="cover">대표로 지정</button>` : ''}<button class="btn" type="button" data-e="studio">보정</button><button class="btn" type="button" data-e="rotate">회전</button><button class="btn" type="button" data-e="mask">번호판·얼굴 가리기</button><button class="btn" type="button" data-e="orig" ${m.file || m.orig ? '' : raw('hidden')}>원본 보기</button><button class="btn btn--bad" type="button" data-e="del">삭제</button></div>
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
      if (k === 'rotate') { turn(m); toast('회전했습니다. 원본에서 다시 만드는 중입니다'); }
      if (k === 'mask' || k === 'studio') { d.close(); openStudio(m, k === 'mask' ? 'mask' : ''); }
      if (k === 'orig') { try { const u = m.file ? URL.createObjectURL(m.file) : await api.adminUrl(api.originalPath(vid, m.orig)); window.open(u, '_blank', 'noopener'); } catch { toast('보관된 원본이 없습니다', 'bad'); } }
      if (k === 'del' && await removeMany([m])) { m = S.media[Math.min(i, S.media.length - 1)]; m ? show() : d.close(); }
    });
    d.addEventListener('close', draw);
    show();
  }
  function changeCover() {
    const d = modal(html`<div class="modal__in"><h2>대표 사진 변경</h2><div class="cpick">${S.media.map((m, i) => html`<button type="button" data-id="${m.id}" aria-pressed="${i === 0}"><img ${src(m, 's')} alt="${photoLabel(m) || `사진 ${i + 1}`}"></button>`)}</div><div class="modal__btns"><button class="btn" type="button" data-new>새 사진 추가</button><button class="btn" type="button" data-close>닫기</button></div></div>`, 'modal--lg');
    fill(d);
    d.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { setCover(byId(b.dataset.id)); d.close(); } if (e.target.closest('[data-new]')) { d.close(); pickFiles(); } });
  }
  let bound = false;
  function bind(root) {
  if (bound) return; bound = true;
  // 차량 영상 입력(같은 단계 아래)이 바뀌면 작업 현황도 바꾼다
  box.addEventListener('input', e => { if (/^video/.test(e.target.dataset?.k || '')) summary(); });
  root.addEventListener('click', async e => {
    const t = e.target, q = s => t.closest(s);
    if (q('[data-add]')) return pickFiles();
    if (q('[data-cam]')) { preset = ''; return el('#cam').click(); }
    if (q('[data-change]')) return changeCover();
    if (q('[data-gd]')) { group = q('[data-gd]').dataset.gd; return guide(); }
    if (q('[data-shot]')) return pickFiles(q('[data-shot]').dataset.shot);
    if (q('[data-flow]')) return goTo(q('[data-flow]').dataset.flow);
    if (q('[data-todo]')) return goTo(q('[data-todo]').dataset.todo);
    if (q('[data-filter]')) { filter = q('[data-filter]').dataset.filter; draw(); if (!q('#pcats')) el('#pcats').scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (q('[data-retryup]')) return retry();
    if (q('[data-studio]')) return openStudio(byId(idOf(q('[data-studio]'))) || S.media[0]);
    if (q('[data-devretry]')) return kit.retryFailed();
    if (q('[data-pp]')) { const p = S.pending.find(x => x.id === q('[data-pid]').dataset.pid); if (q('[data-pp]').dataset.pp === 'drop') { S.pending = S.pending.filter(x => x !== p); return draw(); } p.err = ''; S.adding++; sync(); draw(); return run([p]); }
    if (q('#chkall')) { if (await confirmBox('개인정보 확인', '모든 사진에서 번호판, 타인의 얼굴 등 개인정보를 확인하거나 가렸나요?', '모두 확인함')) { S.media.forEach(m => { m.checked = true; }); done(); } return; }
    if (q('#psort')) { S.media = recommended(S.media); done(); return toast('권장 순서로 정렬했습니다. 끌어서 다시 바꿀 수 있습니다.', 'good'); }
    if (q('[data-sel]')) {
      const k = q('[data-sel]').dataset.sel, list = S.media.filter(m => sel.has(m.id));
      if (k === 'all') S.media.filter(inFilter).forEach(m => sel.add(m.id)); if (k === 'none') sel.clear();
      if (k === 'look') return lookMany(list, el('#selst').value);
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
    // 분류별로 보고 있으면 같은 분류의 이웃 사진 자리로 옮긴다
    e.preventDefault(); const m = byId(idOf(h)), vis = S.media.filter(inFilter), o = vis[vis.indexOf(m) + n]; if (!o) return;
    const j = S.media.indexOf(o); S.media.splice(S.media.indexOf(m), 1); S.media.splice(j, 0, m); done(); $(`.ph-i[data-id="${m.id}"] .ph-i__drag`, box)?.focus();
  });
  }
  return {
    draw: shell, sum: summary, refresh: () => { el('#prog').textContent = ''; draw(); }, studio: () => openStudio(S.media[0]),
    // 차량 정보가 바뀌어 글자를 넣은 사진을 다시 만들어야 하면 끝날 때까지 기다린다
    syncText: async () => { const n = kit.syncText(); if (n) await kit.idle(); return n; },
    // 저장 중 사진별 진행 상태
    progress: (n, total, m, p) => { m.prog = p; const f = $(`.ph-i[data-id="${m.id}"]`, box); if (f) { f.classList.toggle('is-fail', m.up === 'fail'); set($('.ph-i__up', f), up(m)); } el('#prog').textContent = n < total ? `사진 올리는 중 ${n} / ${total}` : ''; },
  };
}
