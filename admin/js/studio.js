// 차량 관리 > PHOTO STUDIO: 차량을 골라 사진 편집 화면을 열고, 저장한 스타일을 관리한다.
// 사진 편집은 차량 등록·수정 화면의 사진 단계에서 열리므로 사진 관리가 한곳에만 있다.
import { html, set, toast, uid } from '../../js/core/util.js';
import { fullName, STATUS } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { head, sec, empty } from './kit.js';
import { confirmBox, hydrate, modal } from './ui.js';
import { loadStyles, saveStyles, allStyles, defStyle, findStyle } from './studio-media.js';
import { toneText, addTone, applyTone } from './develop.js';

const SAMPLE = '../assets/hero/hero-car-900.webp';

export default async function (box) {
  const [vs, styles] = await Promise.all([api.listVehicles(), loadStyles(true)]);
  const cars = vs.filter(v => !v.deletedAt && !v.isTest).sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  let sample = null;
  draw();

  function draw() {
    const def = defStyle(styles);
    set(box, html`${head('PHOTO STUDIO', '차량을 고르면 사진 편집 화면이 열립니다. 새로 올리는 사진에는 기본 스타일이 자동으로 적용되고, 원본은 따로 보관됩니다.', html`<a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a>`)}
      <div class="stu">
      ${sec('차량 선택', cars.length ? html`<ul class="stu__v">${cars.map(v => html`<li><a href="#/vehicles/${v.id}?studio=1"><span class="stu__img">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : html`<i>사진 없음</i>`}</span>
          <b>${fullName(v) || '이름 없는 차량'}</b><small>${v.stockNo || ''} · ${STATUS[v.status] || ''} · 사진 ${v.photoCount || 0}장${v.photoCount && !v.photosChecked ? ' · 번호판 확인 필요' : ''}</small></a></li>`)}</ul>`
        : empty('등록한 차량이 없습니다', '차량을 등록하면서 사진을 올리면 기본 스타일이 자동으로 적용됩니다.', html`<a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a>`))}
      ${sec('스타일', html`<p class="muted">전체 기본 스타일: <b>${def.name}</b>. 바꿔도 이미 올린 사진은 바뀌지 않습니다. 새 스타일은 사진 편집 화면에서 보정한 뒤 ‘새 스타일로 저장’으로 만듭니다.</p>
        <div class="stcs stcs--page">${allStyles(styles).map(s => html`<div class="stc ${s.id === def.id ? 'is-on' : ''}" data-id="${s.id}"><span class="stc__img"><canvas data-sp="${s.id}" width="1" height="1"></canvas>${s.thumb ? html`<img src="${s.thumb}" alt="" title="대표 이미지">` : ''}</span>
          <b>${s.name}</b><small>${s.desc || toneText(s.v) || '보정값 없음'}${s.auto === false || s.id === 'none' ? '' : ' · 자동 밝기'}</small><span class="stc__tags">${s.id === def.id ? html`<i>기본</i>` : ''}${s.builtin ? html`<i class="is-b">기본 제공</i>` : ''}</span>
          <span class="stc__b">${s.id === def.id ? '' : html`<button class="btn btn--text" type="button" data-a="def">기본으로</button>`}<button class="btn btn--text" type="button" data-a="dup">복제</button>${s.builtin ? '' : html`<button class="btn btn--text" type="button" data-a="ren">이름</button><button class="btn btn--text btn--bad" type="button" data-a="del">삭제</button>`}</span></div>`)}</div>
        <p class="muted">예시 사진에 적용한 모습입니다. 실제 결과는 사진마다 밝기를 자동으로 맞추므로 조금씩 다릅니다.</p>`)}
      </div>`);
    hydrate(box); paintSamples();
  }
  // 스타일별 적용 결과 미리보기(예시 차량 사진)
  async function paintSamples() {
    try { if (!sample) { const i = new Image(); i.src = SAMPLE; await i.decode(); const c = document.createElement('canvas'), k = 260 / i.naturalWidth; c.width = 260; c.height = Math.round(i.naturalHeight * k); const x = c.getContext('2d'); x.fillStyle = '#6f7880'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); sample = c; } } catch { return; }
    box.querySelectorAll('canvas[data-sp]').forEach(c => { const s = findStyle(styles, c.dataset.sp); if (!s) return; c.width = sample.width; c.height = sample.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(sample, 0, 0); if (s.id === 'none') return; const im = x.getImageData(0, 0, c.width, c.height); applyTone(im.data, c.width, c.height, addTone(s.v)); x.putImageData(im, 0, 0); });
  }
  const ask = (title, def) => new Promise(r => {
    const m = modal(html`<form class="modal__in"><h2>${title}</h2><label class="f"><span>스타일 이름</span><input name="v" maxlength="24" required value="${def}"></label><div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">확인</button></div></form>`, 'modal--sm');
    let v = null; m.querySelector('form').onsubmit = e => { e.preventDefault(); v = e.target.v.value.trim(); m.close(); }; m.addEventListener('close', () => r(v || null));
  });
  async function store(msg) { try { await saveStyles(styles); toast(msg, 'good'); } catch (e) { console.error(e); toast(api.errText(e), 'bad'); Object.assign(styles, await loadStyles(true)); } draw(); }
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const s = findStyle(styles, b.closest('[data-id]').dataset.id); if (!s) return;
    if (b.dataset.a === 'def') { styles.def = s.id; return store(`전체 기본 스타일을 ‘${s.name}’(으)로 바꿨습니다. 새로 올리는 사진부터 적용됩니다.`); }
    if (b.dataset.a === 'dup') { const n = await ask('스타일 복제', `${s.name} 복사`); if (!n) return; styles.list.push({ id: 'u' + uid(8), name: n, v: addTone(s.v), auto: s.id !== 'none' && s.auto !== false, thumb: s.thumb || '', at: Date.now() }); return store('스타일을 복제했습니다'); }
    if (s.builtin) return;
    if (b.dataset.a === 'ren') { const n = await ask('이름 변경', s.name); if (!n) return; s.name = n; return store('이름을 바꿨습니다'); }
    if (b.dataset.a === 'del' && await confirmBox('스타일 삭제', `‘${s.name}’ 스타일을 삭제할까요? 이 스타일을 적용한 사진은 그대로 유지됩니다.`, '삭제', true)) { styles.list = styles.list.filter(x => x !== s); if (styles.def === s.id) styles.def = 'natural'; return store('스타일을 삭제했습니다'); }
  });
}
