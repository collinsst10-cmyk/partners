// 사진 편집(PHOTO STUDIO) 메뉴: 차량을 골라 사진 편집 화면을 열고, 저장한 스타일과 TEXT 템플릿을 관리한다.
// 사진 편집은 차량 등록·수정 화면의 사진 단계에서 열리므로 사진 관리가 한곳에만 있다.
import { html, set, toast, uid, raw, clone } from '../../js/core/util.js';
import { fullName, STATUS } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { head, sec, empty } from './kit.js';
import { confirmBox, hydrate, modal } from './ui.js';
import { loadStyles, saveStyles, allStyles, defStyle, findStyle, CATS, loadTpls, saveTpls, allTpls, findTpl } from './studio-media.js';
import { toneText, addTone, applyTone } from './develop.js';
import { drawLayers, full } from './studio-text.js';

const SAMPLE = '../assets/hero/hero-car-900.webp';
const star = raw('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/></svg>');

export default async function (box) {
  const [vs, styles, tpls] = await Promise.all([api.listVehicles(), loadStyles(true), loadTpls(true)]);
  const cars = vs.filter(v => !v.deletedAt && !v.isTest).sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  let sample = null;
  draw();

  function draw() {
    const def = defStyle(styles), fav = new Set(styles.fav || []), tfav = new Set(tpls.fav || []);
    const group = (title, list) => list.length ? html`<h4 class="stu__h">${title}</h4><div class="stcs stcs--page">${list.map(card)}</div>` : '';
    const card = s => html`<div class="stc ${s.id === def.id ? 'is-on' : ''}" data-id="${s.id}"><span class="stc__img"><canvas data-sp="${s.id}" width="1" height="1"></canvas>${s.thumb ? html`<img src="${s.thumb}" alt="" title="대표 이미지">` : ''}</span>
          <b>${s.name}</b><small>${s.desc || toneText(s.v) || '보정값 없음'}</small><span class="stc__tags">${s.id === def.id ? html`<i>기본</i>` : ''}${s.builtin ? html`<i class="is-b">기본 제공</i>` : ''}${s.cat === 'promo' ? html`<i class="is-p">홍보용</i>` : ''}</span>
          <button type="button" class="stc__fav ${fav.has(s.id) ? 'is-on' : ''}" data-a="fav" aria-pressed="${fav.has(s.id)}" aria-label="${s.name} 즐겨찾기">${star}</button>
          <span class="stc__b">${s.id === def.id ? '' : html`<button class="btn btn--text" type="button" data-a="def">기본으로</button>`}<button class="btn btn--text" type="button" data-a="dup">복제</button>${s.builtin ? '' : html`<button class="btn btn--text" type="button" data-a="ren">이름</button><button class="btn btn--text btn--bad" type="button" data-a="del">삭제</button>`}</span></div>`;
    const all = allStyles(styles);
    set(box, html`${head('사진 편집', '차량 사진의 밝기·색 보정, 번호판 가리기, 홍보 글자 넣기를 하는 편집 프로그램(PHOTO STUDIO)입니다. 아래에서 차량을 고르면 편집 화면이 열립니다. 새로 올리는 사진에는 기본 스타일이 자동으로 적용되고, 원본은 따로 보관됩니다.', html`<a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a>`)}
      <div class="stu">
      ${sec('차량 선택', cars.length ? html`<ul class="stu__v">${cars.map(v => html`<li><a href="#/vehicles/${v.id}?studio=1"><span class="stu__img">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : html`<i>사진 없음</i>`}</span>
          <b>${fullName(v) || '이름 없는 차량'}</b><small>${v.stockNo || ''} · ${STATUS[v.status] || ''} · 사진 ${v.photoCount || 0}장${v.photoCount && !v.photosChecked ? ' · 번호판 확인 필요' : ''}</small></a></li>`)}</ul>`
        : empty('등록한 차량이 없습니다', '차량을 등록하면서 사진을 올리면 기본 스타일이 자동으로 적용됩니다.', html`<a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a>`))}
      <div>
      ${sec('스타일', html`<p class="muted">전체 기본 스타일: <b>${def.name}</b>. 바꿔도 이미 올린 사진은 바뀌지 않습니다. 실내 사진에는 짝이 되는 실내 스타일이 자동으로 쓰입니다. 새 스타일은 사진 편집 화면에서 보정한 뒤 ‘새 스타일로 저장’으로 만듭니다.</p>
        <div id="sty">${group('즐겨찾기', all.filter(s => fav.has(s.id)))}${Object.entries(CATS).map(([k, l]) => group(l, all.filter(s => s.builtin && s.cat === k && s.id !== 'none')))}${group('내 스타일', styles.list)}${group('보정 없음', all.filter(s => s.id === 'none'))}</div>
        <p class="muted">같은 예시 사진에 각 스타일을 적용한 모습입니다. 실제 결과는 사진마다 밝기를 자동으로 맞추므로 조금씩 다릅니다.</p>`)}
      ${sec('TEXT 템플릿', html`<p class="muted">대표 사진·홍보용 사진에 넣는 글자 디자인입니다. 자동으로 넣지 않고, 편집 화면 TEXT 탭에서 골라 넣습니다. {모델명}·{판매가격} 같은 자리는 차량 정보로 바뀌고, 입력하지 않은 정보가 든 줄은 빠집니다.</p>
        <div class="stcs stcs--page" id="tpl">${allTpls(tpls).map(t => html`<div class="stc ${t.id === tpls.def ? 'is-on' : ''}" data-tid="${t.id}"><span class="stc__img"><canvas data-tp="${t.id}" width="1" height="1"></canvas></span><b>${t.name}</b><small>${t.desc || `레이어 ${t.layers.length}개`}</small>
          <span class="stc__tags">${t.id === tpls.def ? html`<i>기본</i>` : ''}${t.builtin ? html`<i class="is-b">기본 제공</i>` : ''}</span>
          <button type="button" class="stc__fav ${tfav.has(t.id) ? 'is-on' : ''}" data-ta="fav" aria-pressed="${tfav.has(t.id)}" aria-label="${t.name} 즐겨찾기">${star}</button>
          <span class="stc__b">${t.id === tpls.def ? html`<button class="btn btn--text" type="button" data-ta="undef">기본 해제</button>` : html`<button class="btn btn--text" type="button" data-ta="def">기본으로</button>`}<button class="btn btn--text" type="button" data-ta="dup">복제</button>${t.builtin ? '' : html`<button class="btn btn--text" type="button" data-ta="ren">이름</button><button class="btn btn--text btn--bad" type="button" data-ta="del">삭제</button>`}</span></div>`)}</div>`)}
      </div></div>`);
    hydrate(box); paintSamples();
  }
  // 스타일·템플릿별 적용 결과 미리보기(예시 차량 사진)
  async function paintSamples() {
    try { if (!sample) { const i = new Image(); i.src = SAMPLE; await i.decode(); const c = document.createElement('canvas'), k = 320 / i.naturalWidth; c.width = 320; c.height = Math.round(i.naturalHeight * k); const x = c.getContext('2d'); x.fillStyle = '#6f7880'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); sample = c; } } catch { return; }
    box.querySelectorAll('canvas[data-sp]').forEach(c => { const s = findStyle(styles, c.dataset.sp); if (!s) return; c.width = sample.width; c.height = sample.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(sample, 0, 0); if (s.id === 'none') return; const im = x.getImageData(0, 0, c.width, c.height); applyTone(im.data, c.width, c.height, addTone(s.v)); x.putImageData(im, 0, 0); });
    // 예시 사진에는 차량 정보가 없으므로 {모델명} 같은 자리 표시가 그대로 보인다
    box.querySelectorAll('canvas[data-tp]').forEach(c => { const t = findTpl(tpls, c.dataset.tp); if (!t) return; c.width = sample.width; c.height = sample.height; const x = c.getContext('2d'); x.drawImage(sample, 0, 0); drawLayers(x, full(t.layers), c.width, c.height, {}); });
  }
  const ask = (title, def) => new Promise(r => {
    const m = modal(html`<form class="modal__in"><h2>${title}</h2><label class="f"><span>이름</span><input name="v" maxlength="24" required value="${def}"></label><div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">확인</button></div></form>`, 'modal--sm');
    let v = null; m.querySelector('form').onsubmit = e => { e.preventDefault(); v = e.target.v.value.trim(); m.close(); }; m.addEventListener('close', () => r(v || null));
  });
  async function store(msg) { try { await saveStyles(styles); toast(msg, 'good'); } catch (e) { console.error(e); toast(api.errText(e), 'bad'); Object.assign(styles, await loadStyles(true)); } draw(); }
  async function storeT(msg) { try { await saveTpls(tpls); toast(msg, 'good'); } catch (e) { console.error(e); toast(api.errText(e), 'bad'); Object.assign(tpls, await loadTpls(true)); } draw(); }
  box.addEventListener('click', async e => {
    const tb = e.target.closest('[data-ta]');
    if (tb) {
      const t = findTpl(tpls, tb.closest('[data-tid]').dataset.tid); if (!t) return;
      if (tb.dataset.ta === 'fav') { const f = new Set(tpls.fav || []); f.has(t.id) ? f.delete(t.id) : f.add(t.id); tpls.fav = [...f]; return storeT(f.has(t.id) ? '즐겨찾기에 넣었습니다' : '즐겨찾기에서 뺐습니다'); }
      if (tb.dataset.ta === 'def') { tpls.def = t.id; return storeT(`기본 템플릿을 ‘${t.name}’(으)로 정했습니다`); }
      if (tb.dataset.ta === 'undef') { tpls.def = ''; return storeT('기본 템플릿 지정을 해제했습니다'); }
      if (tb.dataset.ta === 'dup') { const n = await ask('템플릿 복제', `${t.name} 복사`); if (!n) return; tpls.list.push({ id: 't' + uid(8), name: n, layers: full(clone(t.layers)), at: Date.now() }); return storeT('템플릿을 복제했습니다'); }
      if (t.builtin) return;
      if (tb.dataset.ta === 'ren') { const n = await ask('이름 변경', t.name); if (!n) return; t.name = n; return storeT('이름을 바꿨습니다'); }
      if (tb.dataset.ta === 'del' && await confirmBox('템플릿 삭제', `‘${t.name}’ 템플릿을 삭제할까요? 이미 넣은 사진의 글자는 그대로입니다.`, '삭제', true)) { tpls.list = tpls.list.filter(x => x !== t); tpls.fav = (tpls.fav || []).filter(i => i !== t.id); if (tpls.def === t.id) tpls.def = ''; return storeT('템플릿을 삭제했습니다'); }
      return;
    }
    const b = e.target.closest('[data-a]'); if (!b) return; const s = findStyle(styles, b.closest('[data-id]').dataset.id); if (!s) return;
    if (b.dataset.a === 'fav') { const f = new Set(styles.fav || []); f.has(s.id) ? f.delete(s.id) : f.add(s.id); styles.fav = [...f]; return store(f.has(s.id) ? '즐겨찾기에 넣었습니다' : '즐겨찾기에서 뺐습니다'); }
    if (b.dataset.a === 'def') { styles.def = s.id; return store(`전체 기본 스타일을 ‘${s.name}’(으)로 바꿨습니다. 새로 올리는 사진부터 적용됩니다.`); }
    if (b.dataset.a === 'dup') { const n = await ask('스타일 복제', `${s.name} 복사`); if (!n) return; styles.list.push({ id: 'u' + uid(8), name: n, v: addTone(s.v), auto: s.id !== 'none' && s.auto !== false, cat: s.cat || 'ext', thumb: s.thumb || '', at: Date.now() }); return store('스타일을 복제했습니다'); }
    if (s.builtin) return;
    if (b.dataset.a === 'ren') { const n = await ask('이름 변경', s.name); if (!n) return; s.name = n; return store('이름을 바꿨습니다'); }
    if (b.dataset.a === 'del' && await confirmBox('스타일 삭제', `‘${s.name}’ 스타일을 삭제할까요? 이 스타일을 적용한 사진은 그대로 유지됩니다.`, '삭제', true)) { styles.list = styles.list.filter(x => x !== s); styles.fav = (styles.fav || []).filter(i => i !== s.id); if (styles.def === s.id) styles.def = 'natural'; return store('스타일을 삭제했습니다'); }
  });
}
